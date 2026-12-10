import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/menu.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;

class El {
  constructor(name = 'el') {
    this.name = name;
    this.attrs = new Map();
    this.listeners = {};
    this.dataset = {};
    this.hidden = false;
    this.inert = false;
    this.children = [];
    this.tabIndex = 0;
    this.found = {};
    this.foundAll = {};
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  fire(type, event = {}) {
    for (const fn of this.listeners[type] ?? [])
      fn({ target: this, preventDefault() {}, ...event });
  }
  setAttribute(name, value) {
    this.attrs.set(name, String(value));
  }
  getAttribute(name) {
    return this.attrs.has(name) ? this.attrs.get(name) : null;
  }
  hasAttribute(name) {
    return this.attrs.has(name);
  }
  removeAttribute(name) {
    this.attrs.delete(name);
  }
  toggleAttribute(name, on) {
    if (on) this.attrs.set(name, '');
    else this.attrs.delete(name);
  }
  querySelector(selector) {
    return this.found[selector] ?? null;
  }
  querySelectorAll(selector) {
    return this.foundAll[selector] ?? [];
  }
  contains(other) {
    return other === this || this.children.includes(other);
  }
  focus() {
    context.document.activeElement = this;
    this.fire('focusin');
  }
  get offsetWidth() {
    return 1;
  }
}

let context;

function load({ desktop = false, reduced = false, pathname = '/', search = '' } = {}) {
  const timers = [];
  const store = new Map();
  const html = new El('html');
  const doc = new El('document');
  const header = new El('header');
  const burger = new El('burger');
  burger.dataset = { labelOpen: 'Open menu', labelClose: 'Close menu' };
  burger.setAttribute('aria-expanded', 'false');
  const panel = new El('panel');
  panel.hidden = true;
  panel.inert = true;
  const link = new El('panel-link');
  panel.foundAll['a[href], button:not([disabled])'] = [link];

  doc.documentElement = html;
  doc.found['[data-header]'] = header;
  doc.found['[data-mobile-open]'] = burger;
  doc.found['[data-mobile-panel]'] = panel;

  const winListeners = {};
  context = {
    exports: {},
    document: doc,
    sessionStorage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    window: {
      location: { origin: 'https://sko.test', pathname, search },
      addEventListener: (type, fn) => (winListeners[type] ??= []).push(fn),
      matchMedia: (query) => ({
        matches: query.includes('reduce') ? reduced : desktop,
        addEventListener() {},
      }),
      scrollTo: (options) => (context.scrolledTo = options.top),
      setTimeout: (fn, ms) => timers.push({ fn, ms }),
      clearTimeout() {},
    },
  };
  vm.runInNewContext(compiled, context);
  const fireWindow = (type, event = {}) => (winListeners[type] ?? []).forEach((fn) => fn(event));
  return { menu: context.exports, header, burger, panel, html, doc, timers, store, fireWindow };
}

test("the bar's menu button opens the phone menu and turns into its close button", () => {
  const { menu, burger, panel, html } = load();
  menu.initMenus();
  burger.fire('click');
  assert.equal(burger.getAttribute('aria-expanded'), 'true');
  assert.equal(burger.getAttribute('aria-label'), 'Close menu');
  assert.equal(panel.hidden, false);
  assert.equal(panel.dataset.state, 'open');
  assert.ok(html.hasAttribute('data-menu-open'));
});

test('pressing the menu button again closes the menu after the 500ms collapse', () => {
  const { menu, burger, panel, html, timers } = load();
  menu.initMenus();
  burger.fire('click');
  burger.fire('click');
  assert.equal(burger.getAttribute('aria-expanded'), 'false');
  assert.equal(burger.getAttribute('aria-label'), 'Open menu');
  assert.equal(html.hasAttribute('data-menu-open'), false);
  const close = timers.at(-1);
  assert.equal(close.ms, 500);
  close.fn();
  assert.equal(panel.hidden, true);
});

test('Escape closes the phone menu', () => {
  const { menu, burger, doc } = load();
  menu.initMenus();
  burger.fire('click');
  doc.fire('keydown', { key: 'Escape' });
  assert.equal(burger.getAttribute('aria-expanded'), 'false');
});

test('clicking a link to another page keeps the full-screen menu up for the curtain-up transition', () => {
  const { menu, burger, panel, store } = load({ pathname: '/' });
  menu.initMenus();
  burger.fire('click');
  const anchor = {
    origin: 'https://sko.test',
    pathname: '/about/',
    search: '',
    target: '',
    hasAttribute: () => false,
    closest: () => anchor,
  };
  panel.fire('click', { button: 0, target: anchor });
  assert.equal(burger.getAttribute('aria-expanded'), 'true');
  assert.equal(panel.hidden, false);
  assert.ok(store.has(menu.MENU_RETURN_KEY));
});

test('clicking a link to the current page closes the menu smoothly', () => {
  const { menu, burger, panel, store } = load({ pathname: '/about/' });
  menu.initMenus();
  burger.fire('click');
  const anchor = {
    origin: 'https://sko.test',
    pathname: '/about/',
    search: '',
    target: '',
    hasAttribute: () => false,
    closest: () => anchor,
  };
  let prevented = false;
  panel.fire('click', { button: 0, target: anchor, preventDefault: () => (prevented = true) });
  assert.equal(burger.getAttribute('aria-expanded'), 'false');
  assert.equal(store.has(menu.MENU_RETURN_KEY), false);
  assert.equal(prevented, true);
  assert.equal(context.scrolledTo, 0);
});

test('pageswap with a view transition marks the open menu as the rising curtain', () => {
  const { menu, burger, panel, store, fireWindow } = load();
  menu.initMenus();
  burger.fire('click');
  fireWindow('pageswap', { viewTransition: {} });
  assert.equal(panel.hidden, false);
  assert.equal(panel.dataset.transitionCurtain, '');
  assert.ok(store.has(menu.MENU_RETURN_KEY));
});

test('pageswap closes the menu immediately when reduced motion is preferred', () => {
  const { menu, burger, panel, html, store, fireWindow } = load({ reduced: true });
  menu.initMenus();
  burger.fire('click');
  fireWindow('pageswap', { viewTransition: {} });
  assert.equal(panel.hidden, true);
  assert.equal(html.hasAttribute('data-menu-open'), false);
  assert.equal(burger.getAttribute('aria-expanded'), 'false');
  assert.equal(store.has(menu.MENU_RETURN_KEY), false);
});

test('restoring from bfcache closes the menu immediately', () => {
  const { menu, burger, panel, html, fireWindow } = load();
  menu.initMenus();
  burger.fire('click');
  fireWindow('pageshow', { persisted: true });
  assert.equal(panel.hidden, true);
  assert.equal(html.hasAttribute('data-menu-open'), false);
  assert.equal(burger.getAttribute('aria-expanded'), 'false');
});
