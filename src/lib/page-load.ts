export function onPageLoad(init: (signal: AbortSignal) => void): void {
  let controller: AbortController | null = null;
  const teardown = () => {
    controller?.abort();
    controller = null;
  };
  const run = () => {
    if (controller) return;
    controller = new AbortController();
    init(controller.signal);
  };
  // Persisted pagehide enters bfcache rather than unloading; aborting there would leave restored pages dead.
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) teardown();
  });
  document.addEventListener('astro:before-swap', teardown);
  document.addEventListener('astro:page-load', run);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
  } else {
    run();
  }
}
