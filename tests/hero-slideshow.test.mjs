import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const lazySource = await readFile(new URL('../src/lib/lazy.ts', import.meta.url), 'utf8');
const lazyJs = ts.transpileModule(lazySource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const lazyUrl = `data:text/javascript;base64,${Buffer.from(lazyJs).toString('base64')}`;

const source = await readFile(new URL('../src/lib/hero-slideshow.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { initHeroSlideshow } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled.replace(/from ['"]\.\/lazy['"]/, `from '${lazyUrl}'`)).toString('base64')}`
);

const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

class FakeNode {
  constructor(classes = []) {
    this.classes = new Set(classes);
    this.dataset = {};
    this.attributes = {};
    this.listeners = new Map();
    this.img = null;
    this.complete = true;
    this.naturalWidth = 1200;
    this.src = '';
    this.srcset = '';
    this.decoded = false;
    this.decodePromise = null;
    this.resolveDecode = null;
    this.classList = {
      add: (c) => this.classes.add(c),
      remove: (c) => this.classes.delete(c),
      contains: (c) => this.classes.has(c),
    };
  }
  decode() {
    this.decoded = true;
    if (this.decodePromise) return this.decodePromise;
    return Promise.resolve();
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  removeAttribute(name) {
    delete this.attributes[name];
  }
  getAttribute(name) {
    return this.attributes[name] ?? null;
  }
  querySelector(selector) {
    if (selector === 'img') return this.img;
    return null;
  }
  addEventListener(type, fn, opts) {
    const list = this.listeners.get(type) ?? [];
    list.push({ fn, once: Boolean(opts?.once) });
    this.listeners.set(type, list);
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type);
    if (!list) return;
    this.listeners.set(
      type,
      list.filter((item) => item.fn !== fn),
    );
  }
  dispatch(type) {
    const list = [...(this.listeners.get(type) ?? [])];
    for (const item of list) {
      if (item.once) this.removeEventListener(type, item.fn);
      item.fn();
    }
  }
}

function setup({
  reducedMotion = false,
  deferred = false,
  holdDecode = false,
  interval = '3000',
} = {}) {
  const slides = [0, 1, 2].map((i) => {
    const slide = new FakeNode(i === 0 ? ['sk-hero__slide', 'is-active'] : ['sk-hero__slide']);
    if (i > 0) slide.setAttribute('aria-hidden', 'true');
    const img = new FakeNode();
    if (holdDecode && i === 1) {
      img.decodePromise = new Promise((resolve) => {
        img.resolveDecode = resolve;
      });
    }
    if (deferred && i > 0) {
      img.dataset.lazy = 'idle';
      img.dataset.lazySrc = `/images/slide-${i}-1200.webp`;
      img.dataset.lazySrcset = `/images/slide-${i}-400.webp 400w`;
      img.complete = false;
      img.naturalWidth = 0;
    } else {
      img.src = `/images/slide-${i}-1200.webp`;
    }
    slide.img = img;
    return slide;
  });

  const container = {
    dataset: { interval },
    querySelectorAll: (sel) => (sel === '[data-hero-slide]' ? slides : []),
  };

  const docListeners = new Map();
  let hidden = false;
  globalThis.window = {
    matchMedia: () => ({ matches: reducedMotion }),
    addEventListener: () => {},
  };
  globalThis.IntersectionObserver = undefined;
  globalThis.document = {
    readyState: 'loading',
    get hidden() {
      return hidden;
    },
    set hidden(val) {
      hidden = val;
    },
    querySelectorAll: (sel) => (sel === '[data-hero-slideshow]' ? [container] : []),
    addEventListener(type, fn, opts) {
      const list = docListeners.get(type) ?? [];
      list.push(fn);
      docListeners.set(type, list);
      opts?.signal?.addEventListener('abort', () => {
        docListeners.set(
          type,
          (docListeners.get(type) ?? []).filter((item) => item !== fn),
        );
      });
    },
    dispatch(type) {
      for (const fn of docListeners.get(type) ?? []) fn();
    },
  };

  return { slides };
}

test('rotates through all three hero slides every 3 seconds and clears previous after fade', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { slides } = setup();
  const controller = new AbortController();
  initHeroSlideshow(controller.signal);

  const activeIndex = () => slides.findIndex((s) => s.classList.contains('is-active'));
  assert.equal(activeIndex(), 0);

  t.mock.timers.tick(2999);
  await flushMicrotasks();
  assert.equal(activeIndex(), 0);

  t.mock.timers.tick(1);
  await flushMicrotasks();
  assert.equal(activeIndex(), 1);
  assert.equal(slides[0].classList.contains('is-previous'), true);
  assert.equal(slides[0].getAttribute('aria-hidden'), 'true');
  assert.equal(slides[1].getAttribute('aria-hidden'), null);
  assert.equal(slides[1].img.decoded, true);

  t.mock.timers.tick(1060);
  assert.equal(slides[0].classList.contains('is-previous'), false);

  t.mock.timers.tick(1940);
  await flushMicrotasks();
  assert.equal(activeIndex(), 2);
  assert.equal(slides[1].classList.contains('is-previous'), true);

  t.mock.timers.tick(3000);
  await flushMicrotasks();
  assert.equal(activeIndex(), 0);
  assert.equal(slides[2].classList.contains('is-previous'), true);

  controller.abort();
  t.mock.timers.tick(9000);
  await flushMicrotasks();
  assert.equal(activeIndex(), 0);
});

test('loads and decodes deferred slide images before fading in', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { slides } = setup({ deferred: true, holdDecode: true });
  const controller = new AbortController();
  initHeroSlideshow(controller.signal);

  t.mock.timers.tick(3000);
  await flushMicrotasks();
  assert.equal(slides[1].img.src, '/images/slide-1-1200.webp');
  assert.equal(slides[1].classList.contains('is-active'), false);

  slides[1].img.complete = true;
  slides[1].img.naturalWidth = 1200;
  slides[1].img.dispatch('load');
  await flushMicrotasks();
  assert.equal(slides[1].img.decoded, true);
  assert.equal(slides[1].classList.contains('is-active'), false);

  slides[1].img.resolveDecode();
  await flushMicrotasks();
  assert.equal(slides[1].classList.contains('is-active'), true);
  assert.equal(slides[2].img.src, '/images/slide-2-1200.webp');

  controller.abort();
});

test('does not auto-rotate when reduced motion is preferred', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { slides } = setup({ reducedMotion: true });
  initHeroSlideshow();

  t.mock.timers.tick(12000);
  await flushMicrotasks();
  assert.equal(slides[0].classList.contains('is-active'), true);
  assert.equal(slides[1].classList.contains('is-active'), false);
});

test('pauses when the tab is hidden and resumes when visible again', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { slides } = setup();
  const controller = new AbortController();
  initHeroSlideshow(controller.signal);

  globalThis.document.hidden = true;
  globalThis.document.dispatch('visibilitychange');
  t.mock.timers.tick(9000);
  await flushMicrotasks();
  assert.equal(slides[0].classList.contains('is-active'), true);

  globalThis.document.hidden = false;
  globalThis.document.dispatch('visibilitychange');
  t.mock.timers.tick(3000);
  await flushMicrotasks();
  assert.equal(slides[1].classList.contains('is-active'), true);

  controller.abort();
});

test('home page wires all three hero photos into the 5s slideshow', async () => {
  const home = await readFile(
    new URL('../src/page-templates/skeleton/SkeletonHome.astro', import.meta.url),
    'utf8',
  );
  const hero = await readFile(
    new URL('../src/components/skeleton/SkHero.astro', import.meta.url),
    'utf8',
  );
  for (const id of ['home-hero-community', 'home-hero-drawings', 'home-hero-supplies']) {
    assert.ok(home.includes(`'${id}'`), `${id} missing from SkeletonHome.astro`);
  }
  assert.match(hero, /intervalMs = 5000/);
  assert.match(hero, /data-hero-slideshow/);
});
