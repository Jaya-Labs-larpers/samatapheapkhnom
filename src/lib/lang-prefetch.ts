/**
 * Warm the other language's copy of this page so the toggle is a cache hit.
 *
 * The site is a multi-page app: switching language is a full navigation, and
 * the only way to make it instant without a client router is to have the
 * document, its fonts and its scripts already in the HTTP cache. Hovering or
 * focusing the toggle starts the fetch; a visitor who never touches it pays
 * nothing until the page is idle. Slow connections and data-saver mode are
 * left alone — a prefetch there costs the visitor real money and delays the
 * page they are actually reading.
 */

const CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 6;

const warmed = new Set<string>();
const htmlCache = new Map<string, { html: string; at: number }>();
const inflight = new Map<string, Promise<string | null>>();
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

function keyFor(url: string): string | null {
  try {
    const parsed = new URL(url, location.origin);
    if (parsed.origin !== location.origin) return null;
    return parsed.pathname + parsed.search;
  } catch {
    return null;
  }
}

function storeHtml(key: string, html: string): void {
  if (htmlCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = htmlCache.keys().next().value;
    if (oldest) htmlCache.delete(oldest);
  }
  htmlCache.set(key, { html, at: Date.now() });
}

export function readCachedLanguageHtml(url: string): Promise<string | null> | null {
  const key = keyFor(url);
  if (!key) return null;
  const cached = htmlCache.get(key);
  if (cached) {
    if (Date.now() - cached.at <= CACHE_TTL_MS) return Promise.resolve(cached.html);
    htmlCache.delete(key);
  }
  return inflight.get(key) ?? null;
}

function fetchWarm(url: string): void {
  const key = keyFor(url);
  if (!key || htmlCache.has(key) || inflight.has(key)) return;
  const req = fetch(key, { credentials: 'same-origin' })
    .then(async (res) => {
      if (!res.ok || res.redirected) return null;
      const type = res.headers.get('content-type') ?? '';
      if (!type.includes('text/html')) return null;
      const html = await res.text();
      storeHtml(key, html);
      return html;
    })
    .catch(() => null)
    .finally(() => inflight.delete(key));
  inflight.set(key, req);
}

function warm(url: string, hreflang: string | null = null): void {
  if (!url || !canWarm()) return;
  warmFont(hreflang);
  fetchWarm(url);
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
