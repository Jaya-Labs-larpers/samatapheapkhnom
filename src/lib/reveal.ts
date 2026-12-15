/**
 * Subtle, unhurried content arrival on both desktop and mobile, once per box.
 *
 * Only boxes below the initial viewport are queued, so nothing already visible
 * ever flashes out. Skips automatically under reduced motion, low-end devices
 * (data-lite), slow/save-data connections, or without IntersectionObserver.
 */

/** Must match --reveal-move in global.css. */
export const REVEAL_MS = 480;
/** Boxes arriving together stagger softly, up to STAGGER_CAP of them. */
export const STAGGER_MS = 70;
const STAGGER_CAP = 4;
const TARGETS = '.reveal';

interface Options {
  root?: ParentNode;
  viewportHeight?: number;
  reducedMotion?: boolean;
  lite?: boolean;
}

export function revealOnEntry({
  root = document,
  viewportHeight = window.innerHeight,
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  lite = document.documentElement?.hasAttribute?.('data-lite') ||
    document.documentElement?.dataset?.connection === 'slow' ||
    document.documentElement?.dataset?.connection === 'save-data',
}: Options = {}): void {
  if (reducedMotion || lite || typeof IntersectionObserver !== 'function') return;

  const boxes = Array.from(root.querySelectorAll<HTMLElement>(TARGETS)).filter(
    (box) => !box.parentElement?.closest(TARGETS),
  );
  if (boxes.length === 0) return;

  const arrival = new IntersectionObserver(
    (entries) => {
      const arriving = entries.filter((entry) => entry.isIntersecting);
      arriving.forEach((entry, index) => {
        const box = entry.target as HTMLElement;
        arrival.unobserve(box);
        const explicit = Number(box.dataset.revealDelay);
        const delay =
          Number.isFinite(explicit) && box.dataset.revealDelay
            ? explicit
            : Math.min(index, STAGGER_CAP) * STAGGER_MS;
        const length = Number(box.dataset.revealMs) || REVEAL_MS;
        box.style.setProperty('--reveal-delay', `${delay}ms`);
        box.dataset.reveal = 'shown';
        // Hand the box back to its own styles afterwards, so a card's hover
        // transitions are not overridden by the reveal's.
        setTimeout(
          () => {
            delete box.dataset.reveal;
            box.style.removeProperty('--reveal-delay');
          },
          delay + length + 50,
        );
      });
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0 },
  );

  for (const box of boxes) {
    if (box.getBoundingClientRect().top <= viewportHeight) continue;
    box.dataset.reveal = 'pending';
    arrival.observe(box);
  }
}
