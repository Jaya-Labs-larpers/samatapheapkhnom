export function initHeaderMotion(signal?: AbortSignal): void {
  const header = document.querySelector<HTMLElement>('[data-header]');
  if (!header) return;
  const hero = document.querySelector<HTMLElement>('[data-home-hero], [data-page-hero]');
  const finishIntro = () => header.setAttribute('data-skip-intro', '');

  header.addEventListener('pointerdown', finishIntro, { once: true });
  header.addEventListener('focusin', finishIntro);
  window.addEventListener('scroll', finishIntro, { once: true, passive: true, signal });
  window.addEventListener(
    'pageshow',
    (event) => {
      if (event.persisted) finishIntro();
    },
    { signal },
  );

  // Without a photo to sit over, the bar is simply solid: nothing to watch.
  if (!hero) {
    header.toggleAttribute('data-solid', true);
    return;
  }

  let solid: boolean | null = null;
  const sync = () => {
    const next = hero.getBoundingClientRect().bottom <= header.offsetHeight;
    if (next === solid) return;
    solid = next;
    header.toggleAttribute('data-solid', next);
  };
  window.addEventListener('scroll', sync, { passive: true, signal });
  window.addEventListener('resize', sync, { passive: true, signal });
  window.addEventListener('pageshow', sync, { signal });
  sync();
}
