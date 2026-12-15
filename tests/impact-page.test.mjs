import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const page = await read('src/page-templates/sko/Impact.astro');
const body = await read('src/components/content/SectionedBody.astro');
const css = await read('src/styles/pages.css');

test('the impact page leads with the Phnom Penh map and lists coverage once', () => {
  assert.match(page, /\/maps\/phnom-penh-sko\.svg/);
  assert.doesNotMatch(page, /cambodia-phnom-penh|pg-results|data-scrub/);
  assert.doesNotMatch(css, /\.pg-results/);
  assert.equal(page.match(/PHNOM_PENH_DISTRICTS\.map/g).length, 1);
});

test('district commune counts add up to the communes figure', async () => {
  const data = await read('src/data/phnom-penh-coverage.ts');
  const counts = [...data.matchAll(/communeCount: (\d+)/g)].map((match) => Number(match[1]));
  assert.equal(counts.length, 5);
  assert.equal(counts.reduce((sum, count) => sum + count, 0), 25);
});

test('the figures read as sentences above the district list', () => {
  assert.match(page, /impact__story[\s\S]*since\.value[\s\S]*familyCount[\s\S]*communes\.value[\s\S]*class="coverage"/);
});

test('the impact page has the same title band as the other pages', async () => {
  const header = await read('src/components/layout/Header.astro');
  assert.match(page, /<PageSolo[\s\S]*title=\{heading\}[\s\S]*slot="aside"[\s\S]*<\/PageSolo>/);
  assert.doesNotMatch(header, /data-map-hero/);
  assert.match(css, /\.impact__map \{[^}]*height: calc\(100svh - var\(--header-h\) - 13rem\)/);
});

test('impact pairs the intro text with the family-support photos', () => {
  assert.match(page, /<SectionedBody[^>]*pairLeadWithPhotos/);
  assert.match(body, /pairLeadWithImages\(split, hasImage\)/);
  assert.match(body, /class="about-pair__text"[\s\S]*class="about-pair__photos"/);
});

test('the paired spread is two columns from 64rem and never an accordion', () => {
  const pairCss = body.slice(body.indexOf('.about-pair'));
  assert.match(
    pairCss,
    /@media \(min-width: 64rem\)[\s\S]*grid-template-columns:\s*minmax\(0,\s*7fr\)\s+minmax\(0,\s*5fr\)/,
  );
  assert.doesNotMatch(body, /class="about-pair[^"]*"[^>]*data-mobile-accordion/);
});
