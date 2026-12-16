import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

async function loadModule(relPath, extraContext = {}) {
  const source = await readFile(new URL(relPath, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  }).outputText;
  const context = {
    exports: {},
    AbortController,
    ...extraContext,
  };
  vm.runInNewContext(compiled, context);
  return context.exports;
}

function makeDetailsItem(id) {
  const listeners = new Map();
  let isOpen = false;
  const item = {
    id,
    dataset: { accKey: id },
    get open() {
      return isOpen;
    },
    set open(value) {
      isOpen = Boolean(value);
    },
    addEventListener(type, fn) {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    toggleTo(nextOpen) {
      isOpen = nextOpen;
      for (const fn of listeners.get('toggle') ?? []) fn();
    },
  };
  return item;
}

function createEnv({ pathname = '/about/', hash = '', storageData = {} } = {}) {
  const store = new Map(Object.entries(storageData));
  const items = [makeDetailsItem('q1'), makeDetailsItem('q2'), makeDetailsItem('q3')];
  const root = {
    querySelectorAll(selector) {
      return selector === '[data-acc-item]' ? items : [];
    },
  };
  const win = {
    location: { pathname, hash },
    sessionStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    addEventListener() {},
  };
  const doc = {
    querySelectorAll(selector) {
      return selector === '[data-accordion]' ? [root] : [];
    },
  };
  return { items, store, win, doc };
}

test('initAccordions starts all closed on first visit, enforces exclusivity fallback, and persists to sessionStorage', async () => {
  const { items, store, win, doc } = createEnv();
  const { initAccordions, accordionStorageKey } = await loadModule('../src/lib/accordion.ts', {
    window: win,
    document: doc,
  });

  initAccordions(new AbortController().signal);
  assert.deepEqual(
    items.map((d) => d.open),
    [false, false, false],
  );

  const key = accordionStorageKey('/about/', 0);
  items[0].toggleTo(true);
  assert.deepEqual(
    items.map((d) => d.open),
    [true, false, false],
  );
  assert.equal(store.get(key), 'q1');

  items[1].toggleTo(true);
  assert.deepEqual(
    items.map((d) => d.open),
    [false, true, false],
  );
  assert.equal(store.get(key), 'q2');

  items[1].toggleTo(false);
  assert.deepEqual(
    items.map((d) => d.open),
    [false, false, false],
  );
  assert.equal(store.has(key), false);
});

test('initAccordions restores the previously open item after a page refresh', async () => {
  const { items, win, doc } = createEnv({
    pathname: '/about/',
    storageData: { 'sko-acc:/about:0': 'q2' },
  });
  const { initAccordions } = await loadModule('../src/lib/accordion.ts', {
    window: win,
    document: doc,
  });

  initAccordions(new AbortController().signal);
  assert.deepEqual(
    items.map((d) => d.open),
    [false, true, false],
  );
});

test('SectionedBody renders all sections open without mobile toggles and Q&A uses native details with details-content transitions', async () => {
  const [sectioned, accordion, globalCss] = await Promise.all([
    readFile(new URL('../src/components/content/SectionedBody.astro', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/page/Accordion.astro', import.meta.url), 'utf8'),
    readFile(new URL('../src/styles/global.css', import.meta.url), 'utf8'),
  ]);
  assert.equal(sectioned.includes('data-mobile-accordion'), false);
  assert.equal(sectioned.includes('about-section__toggle'), false);
  assert.match(accordion, /<details\b[^>]*name=/);
  assert.match(globalCss, /details::details-content\s*\{[\s\S]*contain:\s*layout/);
});
