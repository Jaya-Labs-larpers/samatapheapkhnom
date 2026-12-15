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

function makeEl(id = '', initialAttrs = {}) {
  const attrs = new Map(Object.entries(initialAttrs));
  const listeners = new Map();
  let focused = false;
  return {
    id,
    tabIndex: 0,
    scrollLeft: 0,
    dataset: {},
    get focused() {
      return focused;
    },
    focus() {
      focused = true;
    },
    getBoundingClientRect() {
      return { left: 0, right: 100 };
    },
    getAttribute(name) {
      return attrs.has(name) ? attrs.get(name) : null;
    },
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    removeAttribute(name) {
      attrs.delete(name);
    },
    addEventListener(type, fn) {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    dispatch(type, event = {}) {
      for (const fn of listeners.get(type) ?? []) {
        fn({ preventDefault() {}, ...event });
      }
    },
  };
}

test('initTeamTabs switches panels, handles keyboard navigation, and syncs mobile/desktop ARIA', async () => {
  const tabList = makeEl('tablist');
  const tabs = [
    makeEl('ts-tab-0', { 'aria-selected': 'true' }),
    makeEl('ts-tab-1', { 'aria-selected': 'false' }),
    makeEl('ts-tab-2', { 'aria-selected': 'false' }),
    makeEl('ts-tab-3', { 'aria-selected': 'false' }),
  ];
  const panels = [
    makeEl('ts-panel-0'),
    makeEl('ts-panel-1'),
    makeEl('ts-panel-2'),
    makeEl('ts-panel-3'),
  ];

  const root = {
    querySelector(selector) {
      if (selector === '[data-ts-tablist]') return tabList;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === '[data-ts-tab]') return tabs;
      if (selector === '[data-ts-panel]') return panels;
      return [];
    },
  };

  let isMobile = true;
  const mqlListeners = [];
  const win = {
    matchMedia() {
      return {
        get matches() {
          return isMobile;
        },
        addEventListener(type, fn) {
          if (type === 'change') mqlListeners.push(fn);
        },
      };
    },
  };
  const doc = {
    querySelectorAll(selector) {
      return selector === '[data-team-tabs]' ? [root] : [];
    },
  };

  const { initTeamTabs } = await loadModule('../src/lib/team-tabs.ts', {
    window: win,
    document: doc,
  });

  const controller = new AbortController();
  initTeamTabs(controller.signal);

  assert.equal(panels[0].dataset.active, 'true');
  assert.equal(panels[0].getAttribute('role'), 'tabpanel');
  assert.equal(panels[0].getAttribute('aria-hidden'), null);
  assert.equal(panels[1].dataset.active, 'false');
  assert.equal(panels[1].getAttribute('aria-hidden'), 'true');

  tabs[3].dispatch('click');
  assert.equal(tabs[3].getAttribute('aria-selected'), 'true');
  assert.equal(tabs[0].getAttribute('aria-selected'), 'false');
  assert.equal(panels[3].dataset.active, 'true');
  assert.equal(panels[3].getAttribute('aria-hidden'), null);
  assert.equal(panels[0].dataset.active, 'false');
  assert.equal(panels[0].getAttribute('aria-hidden'), 'true');

  tabList.dispatch('keydown', { key: 'ArrowRight' });
  assert.equal(panels[0].dataset.active, 'true');
  assert.equal(tabs[0].focused, true);

  tabList.dispatch('keydown', { key: 'End' });
  assert.equal(panels[3].dataset.active, 'true');

  tabList.dispatch('keydown', { key: 'Home' });
  assert.equal(panels[0].dataset.active, 'true');

  isMobile = false;
  for (const fn of mqlListeners) fn();
  for (const panel of panels) {
    assert.equal(panel.getAttribute('role'), null);
    assert.equal(panel.getAttribute('aria-labelledby'), null);
    assert.equal(panel.getAttribute('aria-hidden'), null);
  }
});

test('TeamStructure keeps equal-height grid stack and deduplicates vacancies into one CTA', async () => {
  const [component, css] = await Promise.all([
    readFile(new URL('../src/components/content/TeamStructure.astro', import.meta.url), 'utf8'),
    readFile(new URL('../src/styles/pages.css', import.meta.url), 'utf8'),
  ]);
  assert.match(css, /grid-area:\s*1\s*\/\s*1/);
  assert.match(component, /filter\(\(member\)\s*=>\s*!member\.vacancy\)/);
  assert.match(component, /localizePath\('\/contact\?topic=volunteer', lang\)/);
});
