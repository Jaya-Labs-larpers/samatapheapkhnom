import { loadDeferredImage, whenSettled } from './lazy';

const DEFAULT_INTERVAL_MS = 3000;
const FADE_MS = 1000;

function slideImage(slide: HTMLElement | undefined): HTMLImageElement | null {
  return slide?.querySelector('img') ?? null;
}

function waitForImage(img: HTMLImageElement | null): Promise<void> {
  if (!img) return Promise.resolve();
  loadDeferredImage(img);
  const decode = () =>
    typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
  if (img.complete && img.naturalWidth > 0) return decode();
  return new Promise((resolve) => {
    const done = () => {
      img.removeEventListener('load', done);
      img.removeEventListener('error', done);
      void decode().then(resolve);
    };
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  });
}

export function initHeroSlideshow(signal?: AbortSignal): void {
  if (signal?.aborted) return;
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
    return;

  document.querySelectorAll<HTMLElement>('[data-hero-slideshow]').forEach((container) => {
    const slides = Array.from(container.querySelectorAll<HTMLElement>('[data-hero-slide]'));
    if (slides.length < 2) return;

    const intervalMs = Math.max(500, Number(container.dataset.interval) || DEFAULT_INTERVAL_MS);
    let current = Math.max(
      0,
      slides.findIndex((slide) => slide.classList.contains('is-active')),
    );
    let visible = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cleanupTimer: ReturnType<typeof setTimeout> | undefined;
    let generation = 0;

    const readyPromises = new Map<number, Promise<void>>();
    const prepare = (index: number): Promise<void> => {
      const existing = readyPromises.get(index);
      if (existing) return existing;
      const promise = waitForImage(slideImage(slides[index]));
      readyPromises.set(index, promise);
      return promise;
    };

    const clearPrevious = () => {
      clearTimeout(cleanupTimer);
      cleanupTimer = undefined;
      for (const slide of slides) slide.classList.remove('is-previous');
    };

    const stopTimers = () => {
      generation += 1;
      clearTimeout(timer);
      timer = undefined;
    };

    const show = (next: number) => {
      const outgoing = slides[current];
      const incoming = slides[next];
      if (!outgoing || !incoming) return;

      clearPrevious();
      outgoing.classList.remove('is-active');
      outgoing.classList.add('is-previous');
      outgoing.setAttribute('aria-hidden', 'true');

      incoming.classList.remove('is-previous');
      incoming.classList.add('is-active');
      incoming.removeAttribute('aria-hidden');
      current = next;

      cleanupTimer = setTimeout(() => {
        outgoing.classList.remove('is-previous');
        cleanupTimer = undefined;
      }, FADE_MS + 60);

      void prepare((current + 1) % slides.length);
    };

    const schedule = () => {
      stopTimers();
      if (signal?.aborted || !visible || document.hidden) return;
      timer = setTimeout(advance, intervalMs);
    };

    const advance = () => {
      timer = undefined;
      if (signal?.aborted || !visible || document.hidden) return;

      const next = (current + 1) % slides.length;
      const run = ++generation;
      void prepare(next).then(() => {
        if (run !== generation || signal?.aborted || !visible || document.hidden) return;
        show(next);
        schedule();
      });
    };

    whenSettled(() => {
      if (signal?.aborted) return;
      void prepare((current + 1) % slides.length);
    });

    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) stopTimers();
        else schedule();
      },
      { signal },
    );

    if (typeof IntersectionObserver === 'function') {
      const observer = new IntersectionObserver(
        (entries) => {
          visible = entries.some((entry) => entry.isIntersecting);
          if (visible) schedule();
          else stopTimers();
        },
        { threshold: 0 },
      );
      observer.observe(container);
      signal?.addEventListener('abort', () => observer.disconnect(), { once: true });
    }

    signal?.addEventListener(
      'abort',
      () => {
        stopTimers();
        clearPrevious();
      },
      { once: true },
    );
    schedule();
  });
}
