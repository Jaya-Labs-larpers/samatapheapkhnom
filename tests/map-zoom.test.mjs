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

test('onPageLoad keeps listeners alive across bfcache pagehide and aborts on unload', async () => {
  const listeners = new Map();
  const win = {
    addEventListener(type, fn, opts) {
      listeners.set(type, { fn, opts });
    },
  };
  const doc = { readyState: 'complete', addEventListener() {} };
  const { onPageLoad } = await loadModule('../src/lib/page-load.ts', {
    window: win,
    document: doc,
  });

  let signal;
  onPageLoad((s) => {
    signal = s;
  });
  assert.equal(signal.aborted, false);

  listeners.get('pagehide').fn({ persisted: true });
  assert.equal(signal.aborted, false);

  listeners.get('pagehide').fn({ persisted: false });
  assert.equal(signal.aborted, true);
});

test('map-gl avoids blob: URLs, verifies stencil/FBO, and keeps fast buffer swaps', async () => {
  const source = await readFile(new URL('../src/lib/map-gl.ts', import.meta.url), 'utf8');
  assert.equal(source.includes('URL.createObjectURL'), false);
  assert.equal(source.includes('preserveDrawingBuffer'), false);
  assert.match(source, /data:image\/svg\+xml;charset=utf-8,/);
  assert.match(source, /STENCIL_BITS/);
  assert.match(source, /checkFramebufferStatus/);
  assert.match(source, /options\.onLost\?\.\(\)/);
});

test('map-zoom clears data-ready on teardown and recovers on image load and pageshow', async () => {
  const source = await readFile(new URL('../src/lib/map-zoom.ts', import.meta.url), 'utf8');
  assert.match(source, /delete box\.dataset\.ready/);
  assert.match(source, /onLost:\s*handleContextLost/);
  assert.match(source, /stillImg\.addEventListener\(\s*'load'/);
  assert.match(source, /'pageshow'/);
  assert.match(source, /'visibilitychange'/);
});

test('map-zoom and map-gl optimize for low-end devices and keep a CSS fallback zoom', async () => {
  const zoomSource = await readFile(new URL('../src/lib/map-zoom.ts', import.meta.url), 'utf8');
  const glSource = await readFile(new URL('../src/lib/map-gl.ts', import.meta.url), 'utf8');
  assert.match(zoomSource, /antialias:\s*!lite/);
  assert.match(zoomSource, /translate3d\(/);
  assert.match(zoomSource, /box\.dataset\.fallback/);
  assert.match(glSource, /options\.lite \|\| offscreenFailed/);
  assert.match(glSource, /options\.lite \? 1024 : ATLAS_WIDTH/);
});

test('home uses a static Phnom Penh map at all widths and only Contact embeds Google Maps', async () => {
  const component = await readFile(
    new URL('../src/components/skeleton/SkMapProof.astro', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(component, /OfficeMap|<iframe/);
  assert.doesNotMatch(component, /initMapZoom|data-zoom-track|data-map-zoom|position: sticky/);
  const contact = await readFile(new URL('../src/page-templates/sko/Contact.astro', import.meta.url), 'utf8');
  const embed = await readFile(new URL('../src/components/OfficeMap.astro', import.meta.url), 'utf8');
  assert.match(contact, /<OfficeMap title=/);
  assert.ok(embed.includes('https://www.google.com/maps/embed?pb='));
  assert.ok(embed.includes('0x3109514d50069089%3A0xa8e37f0fb3457f28'));
  assert.match(embed, /loading="lazy"/);
  assert.match(embed, /referrerpolicy="strict-origin-when-cross-origin"/);
  assert.match(component, /phnom-penh-sko\.svg/);
  assert.doesNotMatch(component, /proof__pin|viewOnGoogleMaps|data-copy-map/);
  assert.match(component, /mapCoverageTitle/);
  const staticSvg = await readFile(
    new URL('../public/maps/phnom-penh-sko.svg', import.meta.url),
    'utf8',
  );
  assert.match(staticSvg, /<svg\b[^>]*viewBox=/);
  assert.match(staticSvg, /OpenStreetMap/);
  assert.match(staticSvg, /7 Makara/);
});
