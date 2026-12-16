const HIDE_ZONES = 'footer';

export function initHeaderMotion(signal?: AbortSignal): void {
  const header = document.querySelector<HTMLElement>('[data-header]');
  if (!header) return;
  const hero = document.querySelector<HTMLElement>('[data-home-hero], [data-page-hero]');
  const footers = Array.from(document.querySelectorAll?.<HTMLElement>(HIDE_ZONES) ?? []);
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

    const hitFooter = footers.some((footer) => {
      if (footer.tagName !== 'FOOTER') return false;
      const rect = footer.getBoundingClientRect();
      return rect.height > 0 && rect.top <= headerHeight && rect.bottom > 0;
    });
    setHidden(hitFooter);
  };

  if (typeof IntersectionObserver === 'function') {
    let observers: IntersectionObserver[] = [];

    const connectObservers = () => {
      for (const observer of observers) observer.disconnect();
      observers = [];
      const headerHeight = header.offsetHeight;

      if (hero) {
        const heroObserver = new IntersectionObserver(() => sync(), {
          rootMargin: `-${headerHeight}px 0px 0px 0px`,
          threshold: [0, 1],
        });
        heroObserver.observe(hero);
        observers.push(heroObserver);
      }

      if (footers.length > 0) {
        const bottomInset = Math.max(0, (window.innerHeight || 0) - headerHeight);
        const footerObserver = new IntersectionObserver(() => sync(), {
          rootMargin: `0px 0px -${bottomInset}px 0px`,
          threshold: 0,
        });
        for (const footer of footers) footerObserver.observe(footer);
        observers.push(footerObserver);
      }
    };

    connectObservers();
    window.addEventListener(
      'resize',
      () => {
        connectObservers();
        sync();
      },
      { passive: true, signal },
    );
    signal?.addEventListener(
      'abort',
      () => {
        for (const observer of observers) observer.disconnect();
      },
      { once: true },
    );
  } else {
    window.addEventListener('scroll', sync, { passive: true, signal });
    window.addEventListener('resize', sync, { passive: true, signal });
  }
  sync();
}
