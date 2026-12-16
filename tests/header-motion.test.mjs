import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/header-motion.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
  },
}).outputText;

function fakeHeader() {
  const attrs = new Map();
  const listeners = {};
  return {
    attrs,
    listeners,
    offsetHeight: 90,
    addEventListener: (type, fn) => (listeners[type] = fn),
    setAttribute: (name, value) => attrs.set(name, value),
    toggleAttribute: (name, on) => (on ? attrs.set(name, '') : attrs.delete(name)),
  };
}

function load({
  y = 0,
  heroHeight = 800,
  selector: heroSelector = '[data-home-hero]',
  zones = [],
} = {}) {
  const header = fakeHeader();
  const listeners = {};
  const context = {
    exports: {},
    window: {
      scrollY: y,
      innerHeight: 800,
      addEventListener: (type, fn, options) => {
        (listeners[type] ??= new Map()).set(fn, options);
      },
    },
    document: {
      querySelector: (selector) => {
        if (selector === '[data-header]') return header;
        const parts = selector.split(',').map((part) => part.trim());
        if (!parts.includes(heroSelector) || !heroHeight) return null;
        return {
          getBoundingClientRect: () => ({ bottom: heroHeight - context.window.scrollY }),
        };
      },
      querySelectorAll: () =>
        zones.map((zone) => ({
          tagName: zone.tagName ?? 'SECTION',
          getBoundingClientRect: () => ({
            top: zone.top - context.window.scrollY,
            bottom: zone.top + zone.height - context.window.scrollY,
            height: zone.height,
          }),
        })),
    },
  };
  vm.runInNewContext(compiled, context);

  const fire = (type, event) => {
    listeners[type]?.forEach((options, fn) => {
      fn(event);
      if (options?.once) listeners[type].delete(fn);
    });
  };
  const scrollTo = (y) => {
    context.window.scrollY = y;
    fire('scroll');
  };
  return { motion: context.exports, context, header, fire, scrollTo };
}

test('turns solid only once the bar has passed the home photo', () => {
  const { motion, header, scrollTo } = load();
  motion.initHeaderMotion();
  assert.equal(header.attrs.has('data-solid'), false);
  scrollTo(400);
  assert.equal(header.attrs.has('data-solid'), false);
  scrollTo(709);
  assert.equal(header.attrs.has('data-solid'), false);
  scrollTo(710);
  assert.equal(header.attrs.has('data-solid'), true);
  scrollTo(2000);
  assert.equal(header.attrs.has('data-solid'), true);
  scrollTo(0);
  assert.equal(header.attrs.has('data-solid'), false);
});

test('a page loaded below the photo starts solid', () => {
  const { motion, header } = load({ y: 900 });
  motion.initHeaderMotion();
  assert.equal(header.attrs.has('data-solid'), true);
});

test('a page without the home photo is solid', () => {
  const { motion, header } = load({ heroHeight: 0 });
  motion.initHeaderMotion();
  assert.equal(header.attrs.has('data-solid'), true);
});

test('resizing re-checks where the photo ends', () => {
  const { motion, header, fire, context } = load();
  motion.initHeaderMotion();
  context.window.scrollY = 750;
  fire('resize');
  assert.equal(header.attrs.has('data-solid'), true);
});

test('the intro ends on keyboard focus', () => {
  const { motion, header } = load();
  motion.initHeaderMotion();
  assert.equal(header.attrs.has('data-skip-intro'), false);
  header.listeners.focusin();
  assert.equal(header.attrs.has('data-skip-intro'), true);
});

test('reset on pageshow from the back/forward cache', () => {
  const { motion, header, fire } = load();
  motion.initHeaderMotion();
  fire('pageshow', { persisted: true });
  assert.equal(header.attrs.has('data-skip-intro'), true);
});

test('a navy subpage hero does not make the bar see-through', () => {
  const { motion, header } = load({ heroHeight: 500, selector: '#main > [data-hero-dark]' });
  motion.initHeaderMotion();
  assert.equal(header.attrs.has('data-solid'), true);
});

test('stays sticky across all sections including map and hides only when hitting the footer', () => {
  const { motion, header, scrollTo } = load({
    zones: [
      { tagName: 'SECTION', top: 1200, height: 600 },
      { tagName: 'FOOTER', top: 2400, height: 500 },
    ],
  });
  motion.initHeaderMotion();
  scrollTo(500);
  assert.equal(header.attrs.has('data-hidden'), false);
  scrollTo(1150);
  assert.equal(header.attrs.has('data-hidden'), false);
  scrollTo(1850);
  assert.equal(header.attrs.has('data-hidden'), false);
  scrollTo(2309);
  assert.equal(header.attrs.has('data-hidden'), false);
  scrollTo(2310);
  assert.equal(header.attrs.has('data-hidden'), true);
  header.listeners.focusin();
  assert.equal(header.attrs.has('data-hidden'), false);
});
