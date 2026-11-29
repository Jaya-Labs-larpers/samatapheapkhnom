# Impact page body — text/photo pairing and alignment (short design)

## Intent

On `/impact/` (and `/km/impact/`), the CMS body under "Results at a glance" looks out of place. The 4 intro paragraphs sit in a narrow left column with empty space beside them, the 2 photos under "Our family support programme" are stacked about 650px tall each on the left, and the text sizes and left edges don't line up with the rest of the page. The fix pairs the intro text with the photos and puts every heading and paragraph on one grid and one type scale.

- **Goals:** intro paragraphs and the 2 photos read as one spread; one left edge for all headings and text; one section-heading size; one body size plus one lead size.
- **Non-goals:** changing CMS copy or order in Sanity; redesigning the HALI/TFCF/RCMD sections beyond alignment and size; the homepage.
- **Anti-goals:** empty half-page beside text; photos larger than the text they sit next to; Khmer wrapping badly in the narrower text column.

## Constraints

- CMS copy stays as is. The duplicated 4th intro paragraph is flagged for the owner and not removed.
- Bilingual: same layout for `/km/impact/`, with clean `:lang(km)` line-height.
- Site rules: justified body copy from 40rem up (keep it, my call); no heading scroll animations (removed 2026-11-28); photos may keep their unfold.
- `npm run check` and `npm test` pass; visual check at 1440px and 390px, in English and Khmer.

## Approaches

1. **Pair text with photos (chosen).** Intro paragraphs on the left, photos on the right. Reads like a story and fills the width.
2. Keep the CMS order and fill the width: centred text, then the photos side by side under their heading. Simpler, but the text and photos stay unrelated.

Heading placement (user picked option 1): "Our family support programme" leads the pair, with the paragraphs left and the photos right beneath it.

## Design

- **Spread (≥ 64rem):**
  - The "Our family support programme" heading comes first.
  - Below it, a two-column grid: the intro paragraphs (`about-lead`) on the left, about 7/12; the 2 photos on the right, about 5/12, stacked with a small gap and top-aligned with the first paragraph.
  - The photos keep their own aspect ratios and are capped so the photo column is never taller than the text column by more than one photo's height.
- **Under 64rem:** heading, then the paragraphs, then the photos side by side (2-up). Under 30rem the photos stack.
- **Trigger:** `SectionedBody` gets an opt-in prop (`pairLeadWithPhotos`). When the section right after the lead contains only images, it renders that section's heading, then the lead and that section's images as the spread. Without the prop, other pages render as before. Only `Impact.astro` passes the prop.
- **Alignment:** "Results at a glance" moves onto the same left edge as the page title and the body sections (currently x=112 vs x=148 at 1440px). The builder finds and fixes the cause of the 36px offset.
- **Type scale on this page:**
  - All section headings use `--text-h2`: drop the 1.6× override on `.pg-section--results .pg-h2`.
  - The lead paragraph is about 21px (`--text-lead`, or a step below its current 24px); the other intro paragraphs and the programme text use the body size (18px).
- **Files:** `src/components/content/SectionedBody.astro`, `src/page-templates/sko/Impact.astro`, `src/styles/pages.css`.

## Left to the builder

- Exact column ratio, gap, photo max size and corner radius, chosen to balance against the text height in both languages.
- Whether the lead's first paragraph alone gets the lead size, or all 4 do at body size with the first one larger.
- Tests for the "photo-only section after the lead" detection in `~/lib/content/sections` if the logic lives there.
