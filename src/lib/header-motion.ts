const HIDE_ZONES = '.sk-proof, footer';

export function initHeaderMotion(signal?: AbortSignal): void {
  const header = document.querySelector<HTMLElement>('[data-header]');
  if (!header) return;
  const hero = document.querySelector<HTMLElement>('[data-home-hero], [data-page-hero]');
  const hideZones = Array.from(document.querySelectorAll?.<HTMLElement>(HIDE_ZONES) ?? []);
  const finishIntro = () => header.setAttribute('data-skip-intro', '');

  let hidden = false;
  const setHidden = (next: boolean) => {
    if (next === hidden) return;
    hidden = next;
    header.toggleAttribute('data-hidden', next);
  };

  header.addEventListener('pointerdown', finishIntro, { once: true });
  header.addEventListener('focusin', () => {
    finishIntro();
    setHidden(false);
  });
  window.addEventListener('scroll', finishIntro, { once: true, passive: true, signal });
  window.addEventListener(
    'pageshow',
    (event) => {
      if (event.persisted) finishIntro();
      sync();
    },
    { signal },
  );

  let solid: boolean | null = null;
  const sync = () => {
    const headerHeight = header.offsetHeight;
    if (!hero) {
      if (solid !== true) {
        solid = true;
        header.toggleAttribute('data-solid', true);
      }
    } else {
      const nextSolid = hero.getBoundingClientRect().bottom <= headerHeight;
      if (nextSolid !== solid) {
        solid = nextSolid;
        header.toggleAttribute('data-solid', nextSolid);
      }
    }

    if (document.documentElement?.hasAttribute?.('data-menu-open')) {
      setHidden(false);
      return;
    }

    const viewportHeight = window.innerHeight || 0;
    const inQuietZone = hideZones.some((zone) => {
      const rect = zone.getBoundingClientRect();
      if (rect.height <= 0) return false;
      if (zone.tagName === 'FOOTER') {
        return rect.top <= Math.max(headerHeight, viewportHeight * 0.45) && rect.bottom > 0;
      }
      return rect.top <= headerHeight && rect.bottom > headerHeight;
    });
    setHidden(inQuietZone);
  };

  window.addEventListener('scroll', sync, { passive: true, signal });
  window.addEventListener('resize', sync, { passive: true, signal });
  sync();
}
