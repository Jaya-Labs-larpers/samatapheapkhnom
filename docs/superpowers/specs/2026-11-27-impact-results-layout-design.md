# Impact page results layout — design

## Intent

Redesign the `#results` ("Results at a glance") section on `/impact/` and `/km/impact/` to synchronize with SKO's white-canvas, hairline-led design system (`docs/06-design-system.md`). Remove both the `.pg-mapbox` split box and the separate `.pg-stat-bar` card underneath, uniting all 4 impact figures in a 2×2 editorial hairline grid on the left and floating the Cambodia map framelessly on the right.

- **Goals:** zero boxes, borders-around-cards, or tinted panels around stats or map; all 4 stats grouped evenly on the left in CMS `order`; frameless Cambodia map balanced on the right; clean alignment in both English and Khmer; count-up animation for eligible numeric stats.
- **Non-goals:** editing CMS copy, redesigning other sections on `/impact/` (`PageSolo`, `SectionedBody`, `#programs`, story quote, `BandCta`), or modifying the homepage `ImpactBand`.
- **Anti-goals:** keeping any card box/shadow/tint around the numbers or map; hardcoding the old 3-vs-1 `mapIds` split; inventing new untranslated map captions or copy.

## Constraints

- **Content stays:** reuse `getImpactStats()` and existing strings (`resultsAtAGlance`, `seeReports`).
- **Bilingual:** `src/pages/impact.astro` and `src/pages/km/impact.astro` share `src/page-templates/sko/Impact.astro`; Khmer `:lang(km)` line-height and wrapping must stay clean with no awkward breaks.
- **Design tokens & AA contrast:** use existing tokens from `src/styles/theme.css` (`--color-blue-700`, `--color-ink-900`, `--color-ink-600`, `--color-ink-400`, `--color-line`), tabular numerals, and WCAG 1.4.4 fluid type bounds (`clamp()` max ≤ 2.5× min).
- **Verification:** `npm run check` and `npm test` must pass, plus visual verification on `/impact/` and `/km/impact/`.

## Approaches

1. **Editorial 2×2 Hairline Grid + Frameless Map (chosen).** Two-column spread on desktop: 4 stats in a 2×2 grid on the left—each anchored by a `1px` top hairline—paired with the frameless Cambodia SVG on the right. Matches SKO's "hairlines, not fills" system, gives equal visual weight to all 4 figures, and adapts cleanly to Khmer.
2. **Hero Metric + 3-Up Strip.** Leads with `~2000` full-width above a 3-column strip (`2007`, `14`, `105`). Trade-off: 3 narrow columns crowd Khmer labels at tablet widths and split equal-level CMS stats asymmetrically.
3. **Ruled Vertical Ledger.** Four stacked horizontal rows beside the map. Trade-off: taller vertical footprint and reads more like a data table than an overview.

## Design

- **Desktop (≥ 64rem):** Asymmetric two-column grid (`.pg-results`, `minmax(0, 1.15fr) minmax(0, 0.85fr)`), `align-items: center`, generous column gap (`clamp(2rem, 4vw, 4.5rem)`).
  - **Left column (`.pg-results__stats`):** `<ul class="pg-results__grid">` in 2×2 (`repeat(2, minmax(0, 1fr))`), generous row/column gaps. Each `<li class="pg-results__stat">` has `border-block-start: 1px solid var(--color-line)` and `padding-block-start: 1.25rem`.
    - **Value line:** optional `prefix` (e.g. `Nearly`) styled cleanly inline/above the numeral, large bold tabular numeral (`--color-blue-700`, fluid `clamp(2rem, 1.35rem + 2.4vw, 3.5rem)`, `font-variant-numeric: tabular-nums`), wired with `data-count-to` when `countsUp(stat)` is true, plus optional `suffix`.
    - **Label & context:** primary label in `--color-ink-900` (medium weight), secondary context line in `--color-ink-400`.
  - **Right column (`.pg-results__map`):** `/maps/cambodia-phnom-penh.svg` placed directly on the white canvas (`display: block`, `aspect-ratio: 1000 / 896`, `inline-size: 100%`, `max-inline-size: 27rem`, `block-size: auto`, `margin-inline: auto`). Its built-in radial mask fades smoothly into white with no box.
  - **Action link:** `See our reports →` sits directly below the stats column (aligned left under the 2×2 grid) on desktop and below the spread on smaller viewports.
- **Tablet & mobile (< 64rem):** Single-column stack: stats grid first, frameless map centered below (`max-inline-size: 22rem`), then `See our reports →`. Stats stay 2×2 down to `30rem` and stack to 1 column on narrow phones (`< 30rem`) so long Khmer labels never cramp.
- **Files:**
  - `src/page-templates/sko/Impact.astro` — sort all `stats` by CMS `order` (removing the `mapIds` / `otherStats` split), render `.pg-results` markup, and wire `countUpOnEntry()` via `<script>`.
  - `src/styles/pages.css` — replace `.pg-mapbox*`, `.pg-stat-bar*`, `.pg-stat-grid`, `.pg-stat-card` (all unused elsewhere) with `.pg-results*` rules.

## Left to the builder

- Fine-tuning grid gaps, map max-size, and top hairline accent details (e.g. subtle short blue tick vs full `1px` `--color-line` rule) so the left/right visual weight balances naturally on screen.
- Subtle reveal classes matching `SectionHead` and reduced-motion compliance.
