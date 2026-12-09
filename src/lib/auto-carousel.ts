/**
 * Scroll-snap carousels that advance on their own: each slide holds for
 * DWELL_MS, then the track glides to the next and wraps to the first. Any
 * touch, wheel, key or dot press hands control to the visitor; play resumes
 * RESUME_MS after they stop. Only tracks that overflow play or show dots, so a
 * desktop row that fits stays still.
 *
 *   [data-auto-carousel] > [data-ac-track] (slides as children)
 *                        > [data-ac-dots data-label="…"] (dots built here)
 */

const DWELL_MS = 3000;
const RESUME_MS = 3000;
const bound = new WeakSet<HTMLElement>();
const hasScrollEnd = typeof window !== 'undefined' && 'onscrollend' in window;

export function initAutoCarousels(signal: AbortSignal): void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  for (const root of document.querySelectorAll<HTMLElement>('[data-auto-carousel]')) {
    // Each component that holds a carousel loads this script; bind once.
    if (bound.has(root)) continue;
    bound.add(root);
    const track = root.querySelector<HTMLElement>('[data-ac-track]');
    const dotsWrap = root.querySelector<HTMLElement>('[data-ac-dots]');
    if (!track || !dotsWrap) continue;
    const slides = Array.from(track.children) as HTMLElement[];
    if (slides.length < 2) continue;

    const worm = document.createElement('span');
    worm.className = 'ac-dots__worm';
    worm.setAttribute('aria-hidden', 'true');

    let stops: number[] = [];
    let dots: HTMLButtonElement[] = [];
    let active = -1;
    let timer = 0;
    let pausedUntil = 0;
    let visible = false;
    let hovering = false;

    const measure = () => {
      const max = track.scrollWidth - track.clientWidth;
      if (max < 2) return [];
      // Slides snap to the scroll padding, not the track's edge.
      const pad = Number.parseFloat(getComputedStyle(track).scrollPaddingLeft) || 0;
      const origin = track.getBoundingClientRect().left - track.scrollLeft + pad;
      const positions = slides.map((slide) =>
        Math.min(max, Math.max(0, Math.round(slide.getBoundingClientRect().left - origin))),
      );
      return positions.filter((pos, i) => i === 0 || pos - positions[i - 1]! > 2);
    };

    const placeWorm = (from: number, to: number) => {
      const step = dots[1] ? dots[1].offsetLeft - dots[0]!.offsetLeft : 0;
      const forward = to >= from;
      // The leading edge moves first and the trailing one follows, so the lit
      // dot stretches across to its neighbour before letting go.
      worm.style.setProperty('--lead', forward ? '0ms' : '120ms');
      worm.style.setProperty('--trail', forward ? '120ms' : '0ms');
      worm.style.left = `${to * step}px`;
      worm.style.right = `${(dots.length - 1 - to) * step}px`;
    };

    const setActive = (index: number) => {
      if (index === active) return;
      placeWorm(active < 0 ? index : active, index);
      active = index;
      dots.forEach((dot, i) => {
        if (i === index) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      });
    };

    const pauseForVisitor = () => {
      pausedUntil = Date.now() + RESUME_MS;
      window.clearTimeout(timer);
    };

    const goTo = (index: number) => {
      track.scrollTo({ left: stops[index], behavior: reduced.matches ? 'auto' : 'smooth' });
      setActive(index);
    };

    const build = () => {
      const next = measure();
      const changed = next.length !== stops.length;
      stops = next;
      dotsWrap.hidden = stops.length < 2;
      if (!changed) return;
      const label = dotsWrap.dataset.label ?? '';
      dots = stops.map((_, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'ac-dots__dot';
        dot.setAttribute('aria-label', `${label} ${i + 1} / ${stops.length}`.trim());
        dot.addEventListener('click', () => {
          pauseForVisitor();
          goTo(i);
          kick();
        });
        return dot;
      });
      dotsWrap.replaceChildren(...dots, worm);
      active = -1;
      sync();
    };

    const sync = () => {
      if (stops.length < 2) return;
      const left = track.scrollLeft;
      const nearest = stops.reduce(
        (best, pos, i) => (Math.abs(pos - left) < Math.abs(stops[best]! - left) ? i : best),
        0,
      );
      setActive(nearest);
    };

    const canPlay = () =>
      !reduced.matches &&
      stops.length > 1 &&
      visible &&
      !hovering &&
      !document.hidden &&
      !root.querySelector(':focus-visible');

    const tick = () => {
      if (!canPlay()) return;
      const wait = pausedUntil - Date.now();
      if (wait > 0) {
        timer = window.setTimeout(tick, wait);
        return;
      }
      goTo((active + 1) % stops.length);
    };

    function kick() {
      window.clearTimeout(timer);
      if (canPlay()) timer = window.setTimeout(tick, Math.max(DWELL_MS, pausedUntil - Date.now()));
    }

    let raf = 0;
    let settle = 0;
    const onSettled = () => {
      sync();
      kick();
    };
    track.addEventListener(
      'scroll',
      () => {
        if (!raf)
          raf = requestAnimationFrame(() => {
            raf = 0;
            sync();
          });
        if (!hasScrollEnd) {
          window.clearTimeout(settle);
          settle = window.setTimeout(onSettled, 150);
        }
      },
      { passive: true, signal },
    );
    track.addEventListener('scrollend', onSettled, { signal });

    for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const)
      track.addEventListener(type, pauseForVisitor, { passive: true, signal });
    root.addEventListener('mouseenter', () => ((hovering = true), kick()), { signal });
    root.addEventListener('mouseleave', () => ((hovering = false), kick()), { signal });
    root.addEventListener('focusout', () => requestAnimationFrame(kick), { signal });
    root.addEventListener('focusin', kick, { signal });
    document.addEventListener('visibilitychange', kick, { signal });
    reduced.addEventListener('change', kick, { signal });

    const seen = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(entry?.isIntersecting);
        kick();
      },
      { threshold: 0.5 },
    );
    seen.observe(track);
    const resized = new ResizeObserver(() => {
      build();
      kick();
    });
    resized.observe(track);
    signal.addEventListener('abort', () => {
      bound.delete(root);
      window.clearTimeout(timer);
      seen.disconnect();
      resized.disconnect();
    });

    build();
  }
}
