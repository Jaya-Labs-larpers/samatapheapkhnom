# Home hero scale & reference alignment — design

## Intent

Scale the home hero headline to ~2× its current desktop size (~`53px` → `~100–106px`) while synchronizing the supporting right-side elements (CTA button and MoI registration note) so the hero feels balanced, editorial, and faithful to the `radiatinghope-clone` hero ([Hero.tsx](file:///Users/kimchhun/Sites/radiatinghope-clone/src/components/landing/sections/Hero.tsx)) and `design-taste-frontend` display craft rules.

## Goals

- Home H1 hits ~2× current desktop scale (`~100–104px` at `1440px`) without wrapping past 3 lines or obscuring the people in `home-hero-community`.
- The supporting row (primary CTA + MoI registration note) scales proportionally in type, spacing, and button footprint so it reads as a deliberate counterpart to the monumental headline.
- Both English (`/`) and Khmer (`/km/`) render cleanly across desktop (`1440px`), tablet (`768px`), and mobile (`390px`), plus short-landscape and dual-screen viewports.
- Zero copy changes and zero regressions to non-home `SkHero` instances.

## Non-goals / anti-goals

- No changes to headline text, registration text, CTA destination, or hero photography.
- No new dependencies, fonts, or changes to sections below the hero.
- No heavy/blocky display weight (`600`+ at `100px`) or `text-shadow` muddy edges; contrast comes from a clean neutral bottom scrim.

## Approaches considered

1. **Option A — Monumental 2-column split:** Keep side-by-side layout and scale both columns. Rejected because sharing width caps the H1 around `~92px` before wrapping to 4–5 lines.
2. **Option B — Full-width H1 + synchronized bottom bar (chosen):** Matches `radiatinghope-clone`'s full-width H1 (`max-w-[1281px]`) so the title reaches true ~2× (`100–104px`) in 2–3 lines, with a synchronized bottom bar holding the CTA on the left and the MoI registration note on the right.
3. **Option C — Near full-bleed 2-column split:** Rejected because breaking out of `--container-page` misaligns the hero edges from the footer and page grid.

## Design details

### Structure ([SkHero.astro](file:///users/kimchhun/sites/NGO-website/src/components/skeleton/SkHero.astro))
- Keep `.sk-hero--home` full-viewport (`min-height: 100svh`), bottom-aligned, aligned to `--container-page` edges.
- **Top block (`.sk-hero__main`):** Full-width H1 (`<h1 class="sk-h1">`).
  - *Proposal (my call):* Keep the `"Phnom Penh, Cambodia Since 2007"` eyebrow **removed/omitted** on the home hero to match both `radiatinghope-clone` (no eyebrow above H1) and `design-taste-frontend`'s no-eyebrow rule — the "2007" founding proof already lives right below in the MoI registration note (`20 April 2007`) and in the Impact section. (Easy to keep if you prefer.)
- **Bottom bar (`.sk-hero__bar`):** Sits directly beneath the H1 with `clamp(24px, 3vw, 40px)` top gap:
  - **Left:** Primary CTA (`"Our work →"`), matching `radiatinghope-clone`'s pill CTA placement directly under the headline.
  - **Right:** MoI registration note (`✓ Registered with the Ministry of Interior · Permit No. 457 (សជណ) · 20 April 2007`), right-aligned on desktop (`>= 64rem`), left-aligned and stacked cleanly on smaller screens.

### Typography & proportional scaling ([skeleton.css](file:///users/kimchhun/sites/NGO-website/src/styles/skeleton.css))
- **EN H1:** `font-size: clamp(2.625rem, 1rem + 5.6vw, 6.5rem)` (`42px` mobile → `~97px` at `1440px` → `104px` max), `font-weight: 500`, `line-height: 0.98`, `letter-spacing: -0.035em`, `max-width: 15ch` / full container width with `text-wrap: balance`, optical left nudge `margin-left: -0.03em`.
- **KM H1:** `font-size: clamp(2.125rem, 0.9rem + 3.8vw, 4.75rem)` (`34px` mobile → `~69px` at `1440px` → `76px` max), `font-weight: 600`, `line-height: 1.32`, `letter-spacing: normal` — scaled ~1.6× so Khmer stacked vowels/subscripts stay clear and bounded to 2–3 lines.
- **Synchronized CTA button:** `min-height: 3.5rem` (`56px`), `padding: 1rem 2rem`, `font-size: clamp(1rem, 0.95rem + 0.25vw, 1.125rem)` (`16–18px`).
- **Synchronized right-side note:** `font-size: clamp(1rem, 0.92rem + 0.3vw, 1.1875rem)` (`16–19px`), `line-height: 1.45`, `max-width: 34ch`, `color: rgb(255 255 255 / 0.92)`, aligned to the vertical center/bottom of the CTA button on desktop.
- **Scrim & clean type:** Remove `text-shadow` from `.sk-hero--home` display type; slightly deepen the bottom-edge neutral gradient (`0.82` at bottom fading to `0` by `62%`) so white text keeps strong contrast over the photo without muddy shadows.

### Verification
- Build and inspect both `/` (EN) and `/km/` (KM) in a real browser at `1440×900`, `768×1024`, and `390×844` (plus `design-taste-frontend` inspector/screenshots) to verify line counts, contrast, photo framing, and right-side visual balance.
