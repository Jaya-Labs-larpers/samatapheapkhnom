import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const css = await readFile(new URL('../src/styles/global.css', import.meta.url), 'utf8');

const rule = (selector) => {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `${selector} rule missing`);
  return css.slice(start, css.indexOf('}', start));
};

// `animation: none` on a group also resets its fill mode, and the old/new
// snapshots inherit it. Without their own fill they snap back to full opacity
// on the last frame before the transition is torn down: the previous page's
// header flashed over the new one.
test('header snapshots hold their end state until the transition ends', () => {
  const pair = rule('::view-transition-old(site-header),\n::view-transition-new(site-header)');
  assert.match(pair, /animation-fill-mode:\s*both/);
});

test('page transitions pair Astro ClientRouter + prefetch with a crisp 140ms crossfade and progress bar', async () => {
  assert.match(css, /--page-fade:\s*140ms/);
  assert.match(css, /html\[data-connection='slow'\]\s+::view-transition-group\(\*\)/);
  assert.match(css, /\.nav-progress\[data-state='complete'\]/);
  const transitions = await readFile(
    new URL('../src/lib/page-transitions.ts', import.meta.url),
    'utf8',
  );
  assert.match(transitions, /'astro:before-preparation'/);
  assert.match(transitions, /'astro:after-swap'/);
  const layout = await readFile(
    new URL('../src/layouts/BaseLayout.astro', import.meta.url),
    'utf8',
  );
  assert.match(layout, /ClientRouter/);
  const config = await readFile(new URL('../astro.config.mjs', import.meta.url), 'utf8');
  assert.match(config, /prefetchAll:\s*true/);
});

// The home header's slide-down intro is for landing on the site. Arriving at
// home from another page of the site, it made the bar vanish and drop back in
// during the page switch.
const header = await readFile(
  new URL('../src/components/layout/Header.astro', import.meta.url),
  'utf8',
);
const intro = header.match(/<script is:inline>([\s\S]*?)<\/script>/)[1];

function runIntro({ referrer = '', seen = false } = {}) {
  const attrs = new Set(['data-home']);
  const bar = {
    hasAttribute: (n) => attrs.has(n),
    setAttribute: (n) => attrs.add(n),
  };
  const store = new Map(seen ? [['sko-header-intro', '1']] : []);
  const context = {
    URL,
    location: { origin: 'https://sko.test' },
    document: { currentScript: { parentElement: bar }, referrer },
    sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
  };
  vm.runInNewContext(intro, context);
  return attrs.has('data-skip-intro');
}

test('the home header intro plays on a first landing from outside the site', () => {
  assert.equal(runIntro({ referrer: 'https://www.google.com/' }), false);
  assert.equal(runIntro(), false);
});

test('arriving at home from another page of the site skips the header intro', () => {
  assert.equal(runIntro({ referrer: 'https://sko.test/programs/' }), true);
});

test('the intro plays once per visit', () => {
  assert.equal(runIntro({ seen: true }), true);
});

test('language switcher preserves query string and hash and records the cookie', async () => {
  const source = await readFile(new URL('../src/lib/lang-choice.ts', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;

  const listeners = {};
  const attrs = new Map([
    ['href', '/km/contact/'],
    ['hreflang', 'km'],
  ]);
  const link = {
    getAttribute: (n) => attrs.get(n) ?? null,
    setAttribute: (n, v) => attrs.set(n, v),
    closest: (s) => (s === '[data-lang-link]' ? link : null),
  };
  const doc = {
    cookie: '',
    addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
    querySelectorAll: () => [link],
  };
  const context = {
    exports: {},
    require: () => ({ isLocale: (v) => v === 'en' || v === 'km' }),
    document: doc,
    location: { protocol: 'https:', search: '?topic=volunteer', hash: '#form' },
  };
  vm.runInNewContext(compiled, context);
  context.exports.syncLanguageLinks();
  assert.equal(attrs.get('href'), '/km/contact/?topic=volunteer#form');

  context.exports.initLanguageMemory();
  context.location.hash = '#details';
  listeners.click[0]({ target: link });
  assert.equal(attrs.get('href'), '/km/contact/?topic=volunteer#details');
  assert.match(doc.cookie, /sko-lang=km/);
  assert.match(doc.cookie, /; Secure$/);
});
