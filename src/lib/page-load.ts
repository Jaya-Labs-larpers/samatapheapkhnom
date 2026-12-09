export function onPageLoad(init: (signal: AbortSignal) => void): void {
  const controller = new AbortController();
  const run = () => init(controller.signal);
  // Persisted pagehide enters bfcache rather than unloading; aborting there would leave restored pages dead.
  window.addEventListener(
    'pagehide',
    (event) => {
      if (!event.persisted) controller.abort();
    },
    { signal: controller.signal },
  );
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
  } else {
    run();
  }
}
