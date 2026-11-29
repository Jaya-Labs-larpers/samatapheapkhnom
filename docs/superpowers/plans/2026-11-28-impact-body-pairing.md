# Impact Body Pairing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On `/impact/`, pair the CMS intro paragraphs with the 2 photos under "Our family support programme", and put every heading and paragraph on one left edge and one type scale.

**Architecture:** A pure helper in `src/lib/content/sections.ts` detects the shape "lead text, followed by a section that holds only images". `SectionedBody` gets an opt-in prop that renders that shape as one spread: the heading, then the lead on the left and the images on the right. `Impact.astro` opts in. The results section loses its wider container and its oversized heading.

**Tech Stack:** Astro 5, TypeScript, plain CSS in `@layer components`, `node --test` with `.mjs` tests (TS loaded through `ts.transpileModule`, as `tests/sections.test.mjs` already does).

**Spec:** `docs/superpowers/specs/2026-11-28-impact-body-pairing-design.md`

## Global Constraints

- No CMS copy edits. The duplicated 4th intro paragraph stays.
- Only `Impact.astro` opts in; About and the programme pages render exactly as before.
- Body copy stays justified from 40rem up (existing `.prose` rule).
- No heading scroll animations. Photos keep any existing unfold.
- Khmer: `:lang(km)` line-height must stay ≥ 1.6 for the paragraphs in the pair.
- Comments only for non-obvious reasons (AGENTS.md).
- Done means `npm run check` passes, plus a visual check of `/impact/` and `/km/impact/` at 1440px and 390px.

## Review Focus

- **Khmer body falls back to English:** the pair must still render, with `lang="en"` on the spread.
- **The section after the lead has text as well as images:** no pairing; it renders as before.
- **Lead present but no sections at all:** no pairing, no crash.
- **Image blocks without an uploaded asset:** `renderImage` drops them; if all of them are dropped, the photo column is empty. Render the lead alone and don't leave an empty column (Task 1 test covers this through `hasImage`).
- **Phone accordion:** the paired section must not get `data-mobile-accordion`, or the photos hide behind a toggle.

---

### Task 1: Detect the pairable shape

**Files:**

- Modify: `src/lib/content/sections.ts` (add after `splitBody`)
- Test: `tests/sections.test.mjs`

**Interfaces:**

- Produces: `export function pairLeadWithImages(split: SplitBody, hasAsset: (block: PortableBlock) => boolean): { heading: string; images: PortableBlock[] } | null`. It returns the first section's heading and its image blocks when `split.lead` is non-empty and `split.sections[0]` contains only `_type === 'image'` blocks, at least one of which passes `hasAsset`. Otherwise it returns `null`. `hasAsset` is injected so the vm-loaded test needs no Sanity import; the real caller passes `hasImage` from `~/lib/sanity/image`.

- [ ] **Step 1: Write the failing tests** in `tests/sections.test.mjs`, using the file's `blocks()` helper plus a local `img = (key) => ({ _type: "image", _key: key, asset: { _ref: key } })`:

```js
test('a lead followed by a photo-only section pairs with those photos', () => {
  const body = [
    ...blocks(['Para one.', 'Para two.', '## Our family support programme']),
    img('p1'),
    img('p2'),
  ];
  const pair = sections.pairLeadWithImages(sections.splitBody(body), (b) => Boolean(b.asset));
  assert.equal(pair.heading, 'Our family support programme');
  assert.deepEqual(plain(pair.images.map((b) => b._key)), ['p1', 'p2']);
});

test('no pairing when the section after the lead also has text', () => {
  const body = [...blocks(['Para one.', '## Heading', 'Some text.']), img('p1')];
  assert.equal(
    sections.pairLeadWithImages(sections.splitBody(body), () => true),
    null,
  );
});

test('no pairing without a lead, without sections, or without an uploaded photo', () => {
  const noLead = [...blocks(['## Heading']), img('p1')];
  assert.equal(
    sections.pairLeadWithImages(sections.splitBody(noLead), () => true),
    null,
  );
  assert.equal(
    sections.pairLeadWithImages(sections.splitBody(blocks(['Para.'])), () => true),
    null,
  );
  const noAsset = [...blocks(['Para.', '## Heading']), img('p1')];
  assert.equal(
    sections.pairLeadWithImages(sections.splitBody(noAsset), () => false),
    null,
  );
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `node --test tests/sections.test.mjs`
Expected: FAIL with `sections.pairLeadWithImages is not a function`

- [ ] **Step 3: Implement `pairLeadWithImages`** with the signature above in `src/lib/content/sections.ts`.

- [ ] **Step 4: Run to verify they pass**

Run: `node --test tests/sections.test.mjs`
Expected: all pass

- [ ] **Step 5: Commit**

```bash
git add src/lib/content/sections.ts tests/sections.test.mjs
git commit -m "Detect a lead followed by a photo-only section"
```

### Task 2: Render the pair in SectionedBody and opt Impact in

**Files:**

- Modify: `src/components/content/SectionedBody.astro` (props, lead block at lines ~84-92, sections map, `<style>`)
- Modify: `src/page-templates/sko/Impact.astro` (`<SectionedBody … />` line)
- Test: `tests/impact-page.test.mjs`

**Interfaces:**

- Consumes: `pairLeadWithImages(split, hasImage)` from Task 1.
- Produces: `SectionedBody` prop `pairLeadWithPhotos?: boolean` (default `false`). Markup classes: `.about-pair` (section), `.about-pair__text`, `.about-pair__photos`.

- [ ] **Step 1: Write the failing tests** in `tests/impact-page.test.mjs` (source-regex style, like the file's existing tests; read `SectionedBody.astro` alongside `page`):

```js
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
```

- [ ] **Step 2: Run to verify they fail**

Run: `node --test tests/impact-page.test.mjs`
Expected: FAIL on both new tests

- [ ] **Step 3: Implement in `SectionedBody.astro`**
  - Compute `const pair = pairLeadWithPhotos ? pairLeadWithImages(split, hasImage) : null;`, only when the lead is shown (`lead.length > 0`).
  - When `pair` is set:
    - Render it in place of the plain lead `<section>`: `<section class="about-section about-pair" lang={fallbackLang}>`, a `.wrap`, an `<h2 class="about-section__title">{pair.heading}</h2>`, then a grid holding `<div class="about-pair__text">` (`RichText` of the lead, class `about-lead`) and `<div class="about-pair__photos">` (`RichText` of `pair.images`).
    - Skip `sections[0]` in the map. Keep the tint alternation keyed to the original index, so HALI etc. keep their current colours.
  - CSS in the component's `<style is:global>` `@layer components`:
    - `.about-pair .about-section__body`-equivalent top margin on the grid: `clamp(1.75rem, 1.25rem + 1.5vw, 3rem)`.
    - Grid gap `clamp(2rem, 1.5rem + 2vw, 4rem)`. Under 64rem: one column, with the photos as a 2-up grid (`repeat(2, minmax(0, 1fr))`) that drops to 1 column under 30rem.
    - From 64rem: `grid-template-columns: minmax(0, 7fr) minmax(0, 5fr)`, `align-items: start`.
    - `.about-pair__photos figure { margin: 0 }`, with a gap of about 1rem between the photos.
    - `.about-pair .about-lead p`: `font-size: var(--text-body)`. `.about-pair .about-lead p:first-child`: `font-size: clamp(1.125rem, 1rem + 0.4vw, 1.3125rem)` (21px max).
    - `.about-pair .about-lead:lang(km) p { line-height: 1.9 }`.
- [ ] **Step 4: Opt in:** pass `pairLeadWithPhotos` on the `<SectionedBody>` in `Impact.astro`.

- [ ] **Step 5: Run to verify they pass**

Run: `node --test tests/impact-page.test.mjs tests/sections.test.mjs`
Expected: all pass

- [ ] **Step 6: Commit**

```bash
git add src/components/content/SectionedBody.astro src/page-templates/sko/Impact.astro tests/impact-page.test.mjs
git commit -m "Pair the impact intro with its family-support photos"
```

### Task 3: One left edge and one heading size for Results

**Files:**

- Modify: `src/styles/pages.css:1184-1193` (`.pg-section--results .pg-wrap` and `.pg-h2` overrides), and the matching override near line 1455
- Test: `tests/impact-page.test.mjs` (the "Cambodia map" test currently asserts the 1.6× size)

**Interfaces:**

- Consumes: nothing.
- Produces: nothing new.

- [ ] **Step 1: Update the test.** In "the Cambodia map sits outside any box…", replace the `calc(var(--text-h2) * 1.6)` assertion with:

```js
assert.doesNotMatch(block, /font-size:\s*calc\(var\(--text-h2\)\s*\*\s*1\.6\)/);
assert.doesNotMatch(block, /\.pg-section--results \.pg-wrap \{\s*max-width:\s*82rem/);
```

Re-point the `block` slice start, since `.pg-section--results .pg-wrap {` is being removed: use `css.indexOf('.pg-section--results .pg-head {')`.

- [ ] **Step 2: Run to verify it fails**

Run: `node --test tests/impact-page.test.mjs`
Expected: FAIL on the 1.6× assertion

- [ ] **Step 3: Implement.** Delete the `max-width: 82rem` wrap override (the cause of the x=112 vs x=148 offset) and both `.pg-section--results .pg-h2` font-size overrides, so the heading uses the base `.pg-h2` (`--text-h2`).

- [ ] **Step 4: Run the full suite**

Run: `npm run check`
Expected: tests, typecheck and build all pass

- [ ] **Step 5: Visual check.** Run `node <scratchpad>/measure.mjs impact/` and screenshot `/impact/` and `/km/impact/` at 1440px and 390px against the dev server on `localhost:4321`.
      Expected:
  - The `h1`, `#results .pg-h2`, the pair heading and `.about-section__title` all start at the same x.
  - `#results .pg-h2` is 44px.
  - At 1440px the photos sit to the right of the paragraphs.
  - At 390px the order is text first, then the photos 2-up.
  - Khmer text doesn't clip.

- [ ] **Step 6: Commit**

```bash
git add src/styles/pages.css tests/impact-page.test.mjs
git commit -m "Align Results with the page grid and standard heading size"
```

After all tasks, run `graphify update .` (repo convention).
