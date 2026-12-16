/**
 * Warm the other language's copy of this page so the toggle is a cache hit.
 *
 * The site is a native multi-page app: switching language is a full navigation
 * enhanced by @view-transition and Speculation Rules, with <link rel="prefetch">
 * and font warming ensuring the alternate document and Khmer glyphs are ready.
 */

const warmed = new Set<string>();
let warmedKhmerFont = false;

function canWarm(): boolean {
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  if (connection?.saveData) return false;
  return !connection?.effectiveType || !/^(slow-)?2g$/.test(connection.effectiveType);
}

function warmFont(hreflang: string | null): void {
  if (warmedKhmerFont || hreflang !== 'km' || !canWarm()) return;
  warmedKhmerFont = true;
  void document.fonts?.load?.('400 1rem "Noto Sans Khmer"').catch(() => {});
  void document.fonts?.load?.('700 1rem "Noto Sans Khmer"').catch(() => {});
}

function warm(url: string, hreflang: string | null = null): void {
  if (!url || !canWarm()) return;
  warmFont(hreflang);
  if (warmed.has(url)) return;
  warmed.add(url);
  const link = document.createElement('link');
  link.rel = 'prefetch';
  link.href = url;
  link.as = 'document';
  document.head.append(link);
}

export function initLanguagePrefetch(): void {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-lang-link]'));
  if (links.length === 0) return;

  for (const link of links) {
    const warmLink = () => warm(link.href, link.getAttribute('hreflang'));
    link.addEventListener('pointerenter', warmLink, { once: true, passive: true });
    link.addEventListener('focus', warmLink, { once: true });
    link.addEventListener('touchstart', warmLink, { once: true, passive: true });
    link.addEventListener('mousedown', warmLink, { once: true });
  }

  const warmAll = () => links.forEach((link) => warm(link.href, link.getAttribute('hreflang')));
  if (window.requestIdleCallback) window.requestIdleCallback(warmAll, { timeout: 3000 });
  else window.setTimeout(warmAll, 1500);
}
