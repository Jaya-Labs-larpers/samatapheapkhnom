const active = new WeakSet<Element>();

function fit(text: HTMLElement): void {
  let height = 0;
  for (let i = 0; i < 8; i++) {
    text.style.setProperty('--v-h', `${height}px`);
    const next = text.getBoundingClientRect().height;
    if (Math.abs(next - height) < 1) break;
    height = next;
  }
}

export function initVText(signal?: AbortSignal): void {
  const texts = Array.from(document.querySelectorAll<HTMLElement>('[data-v-text]')).filter(
    (el) => !active.has(el),
  );
  if (texts.length === 0) return;

  const widths = new WeakMap<Element, number>();
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const next = Math.round(entry.contentRect.width);
      if (next === widths.get(entry.target)) continue;
      widths.set(entry.target, next);
      fit(entry.target as HTMLElement);
    }
  });

  texts.forEach((text) => {
    active.add(text);
    fit(text);
    observer.observe(text);
  });
  void document.fonts.ready.then(() => {
    if (!signal?.aborted) texts.forEach(fit);
  });
  signal?.addEventListener(
    'abort',
    () => {
      observer.disconnect();
      texts.forEach((text) => active.delete(text));
    },
    { once: true },
  );
}
