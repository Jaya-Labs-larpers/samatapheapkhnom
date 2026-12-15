# 17. Scroll motion

Native scrolling, plus three ways content can respond to scroll. All of it lives in `src/lib/` and is started
once from `BaseLayout.astro` by `initScrollMotion()`. The first step to a page is always the finished,
static page: no script, reduced motion, or a failed load leaves everything readable.

Demo: `/lab#scroll-motion`.

## Scrolling

Native everywhere, the same on desktop and phones. Lenis wheel smoothing was removed on 2026-12-08: its
eased lag felt slow. Same-page `#anchor` links glide via CSS `scroll-behavior: smooth` (off for reduced
motion), offset by `scroll-padding-top`.

## Reveal — `reveal.ts` (easehealth.com's motion)

Plays once. Nothing on screen at load is hidden by script; phones (<62rem) animate only what carries
`data-reveal-mobile="true"`. Reduced motion: nothing moves.

| Hook                       | Look                                                                    |
| -------------------------- | ----------------------------------------------------------------------- |
| `.reveal`, every `main h2` | fade 1s `ease` + rise 30px over 1s `cubic-bezier(0,0,0,1)`              |
| `data-reveal-delay="450"`  | explicit delay in ms; otherwise boxes arriving together stagger by 90ms |

## Header — `header-motion.ts`

Desktop (≥75rem): slides down from above on load (1000ms `cubic-bezier(0,0,0,1)`), hides while scrolling down
past its height, returns on any upward scroll (6px threshold, frame-rate independent lerp 0.1), stays shown
while a drop-down or the phone menu is open. Phones and reduced motion: a still bar.

## Scrub — `scrub.ts`

`[data-scrub]` elements get `--p`, from 0 to 1, while they scroll through the window.

| Attribute          | Default     | Meaning                                      |
| ------------------ | ----------- | -------------------------------------------- |
| `data-scrub-start` | `top 100%`  | `<element edge> <window %>` where `--p` is 0 |
| `data-scrub-end`   | `bottom 0%` | `<element edge> <window %>` where `--p` is 1 |

The script only writes the number. What it does is CSS: `translate: 0 calc(var(--p, 1) * -40px)`. Always
write `var(--p, 1)` so that without the script the element sits in its finished state.

## Steps — `scroll-steps.ts`

```html
<div data-scroll-steps>
  <div data-panel="0">…</div>
  <div data-panel="1">…</div>
  <section data-step>…</section>
  <section data-step>…</section>
</div>
```

The step crossing the middle of the window gets `data-active`; the container gets `data-active-step="<n>"`
and fires a `scrollstep` event (`detail: { index, step }`). Show and hide panels in CSS
(`[data-active-step='1'] [data-panel='1']`). Every panel and step stays in the HTML so search, screen readers
and Ctrl+F find all of it; with no `data-active-step` (no JS) show them all.

## Budgets

JS budget in `scripts/check-performance.mjs` is 13,000 B gzipped (was 12,000 before the Ease header: motion,
menu and drop-down photo scripts); CSS 17,000 B. Tests: `tests/scrub.test.mjs`, `smooth-scroll.test.mjs`,
, `reveal.test.mjs`, `header-motion.test.mjs`, `menu.test.mjs`,
`nav-image-swap.test.mjs`.
