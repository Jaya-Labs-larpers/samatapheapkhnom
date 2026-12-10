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

function makeNode(initialAttrs = {}) {
  const attrs = new Map(Object.entries(initialAttrs));
  const listeners = new Map();
  return {
    getAttribute: (name) => (attrs.has(name) ? attrs.get(name) : null),
    setAttribute: (name, value) => attrs.set(name, String(value)),
    removeAttribute: (name) => attrs.delete(name),
    addEventListener(type, fn) {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    click() {
      for (const fn of listeners.get('click') ?? []) fn();
    },
  };
}

function makeAccItem(id) {
  const trigger = makeNode({ 'aria-expanded': 'false' });
  const panel = makeNode({ 'aria-hidden': 'true' });
  return {
    id,
    dataset: { accKey: id, open: 'false' },
    trigger,
    panel,
    querySelector(selector) {
      if (selector === '[data-acc-trigger]') return trigger;
      if (selector === '[data-acc-panel]') return panel;
      return null;
    },
  };
}

function createEnv({ pathname = '/about/', hash = '', storageData = {} } = {}) {
  const store = new Map(Object.entries(storageData));
  const items = [makeAccItem('q1'), makeAccItem('q2'), makeAccItem('q3')];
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

test('initAccordions starts all closed on first visit, toggles exclusively, and persists to sessionStorage', async () => {
  const { items, store, win, doc } = createEnv();
  const { initAccordions, accordionStorageKey } = await loadModule('../src/lib/accordion.ts', {
    window: win,
    document: doc,
  });

  initAccordions(new AbortController().signal);
  assert.deepEqual(
    items.map((d) => d.dataset.open),
    ['false', 'false', 'false'],
  );

  const key = accordionStorageKey('/about/', 0);
  items[0].trigger.click();
  assert.deepEqual(
    items.map((d) => d.dataset.open),
    ['true', 'false', 'false'],
  );
  assert.equal(items[0].trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(items[0].panel.getAttribute('aria-hidden'), null);
  assert.equal(store.get(key), 'q1');

  items[1].trigger.click();
  assert.deepEqual(
    items.map((d) => d.dataset.open),
    ['false', 'true', 'false'],
  );
  assert.equal(items[0].trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(items[0].panel.getAttribute('aria-hidden'), 'true');
  assert.equal(store.get(key), 'q2');

  items[1].trigger.click();
  assert.deepEqual(
    items.map((d) => d.dataset.open),
    ['false', 'false', 'false'],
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
    items.map((d) => d.dataset.open),
    ['false', 'true', 'false'],
  );
  assert.equal(items[1].trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(items[1].panel.getAttribute('aria-hidden'), null);
});

test('SectionedBody renders all sections open without mobile toggles and Q&A uses smooth grid transitions', async () => {
  const [sectioned, css] = await Promise.all([
    readFile(new URL('../src/components/content/SectionedBody.astro', import.meta.url), 'utf8'),
    readFile(new URL('../src/styles/pages.css', import.meta.url), 'utf8'),
  ]);
  assert.equal(sectioned.includes('data-mobile-accordion'), false);
  assert.equal(sectioned.includes('about-section__toggle'), false);
  assert.match(css, /\.pg-acc__panel\s*\{[\s\S]*grid-template-rows:\s*0fr/);
});
