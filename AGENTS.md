# Agent instructions

## Comments

Default to no comments. Well-named code should explain itself.

Only add a comment when it captures something the code can't: a non-obvious
reason, a workaround for a specific bug, a constraint that would surprise a
reader. Never comment what the code already says.

## Deployments

- Automatic preview deployments are paused until the user explicitly resumes them. Keep edits and checks local unless the user requests a preview deployment.
- When requested, publish dev/preview updates to the single preview link (`https://website-redesigned-sko-website.kimchhun.workers.dev/`) using `npx wrangler preview --name website-redesigned` (after building with `npm run check` / `npm run build`).
- Never deploy to production (`www.samatapheapkhnom.org` / `npm run deploy:production`) unless the user explicitly asks to publish to the main website.

## Motion, Loading & Navigation Standard

Follow the Antigravity-grade baseline across every page and component:

- **Page switching**: Native `@view-transition { navigation: auto; }` with a crisp `140ms ease-out` crossfade, rock-solid header, `120ms`-delayed top progress bar that completes to 100% on arrival, Speculation Rules on Chromium, and `<link rel="prefetch" as="document">` fallback on `touchstart`/`pointerenter`/`focusin` for Safari/Firefox.
- **Connection & device awareness**: Tag `html[data-connection="fast" | "slow" | "save-data"]` and `data-lite` in the `<head>` bootstrap; automatically disable view transitions, prefetching, and non-essential motion on slow connections, `data-lite` devices, or `prefers-reduced-motion: reduce`.
- **Subtle premium loading**: Never delay LCP (`<h1>` and hero images paint immediately at `opacity: 1`). Use GPU-only `opacity` + small `translate` (`8px`–`12px`) for above-the-fold supporting settle, scroll reveals (`70ms` stagger), and progressive fade-in for lazy images.
- **Mobile navigation**: Keep the navbar always sticky at the top on both mobile and desktop (never retracting mid-page, hiding only when hitting the footer), with a crisp `160ms` dropdown sheet anchored below the header (`contain: layout style`, `overscroll-behavior: contain`) that closes immediately on navigation with no full-screen curtain hijack.
- **Mobile performance**: Never run heavy WebGL or scroll-pinned zoom animations on mobile viewports (`< 64rem`); serve lightweight static vector/image equivalents instead.

## Browser Support Policy

Target **Baseline Widely Available** features without fallbacks. Allow **Baseline Newly Available** and progressive-enhancement features (such as Invoker Commands, `<dialog closedby>`, Popover API, CSS Anchor Positioning, CSS Scroll-Driven Animations, and `field-sizing: content`) when guarded with lightweight feature detection (`@supports` / `CSS.supports` / prototype checks) and no heavy runtime polyfills.
