import { isLocale } from './i18n/config';

export const LANG_COOKIE = 'sko-lang';
const ONE_YEAR_S = 31_536_000;

let initialized = false;
let pendingScroll: { x: number; y: number } | null = null;

export function hasPendingLanguageScroll(): boolean {
  return pendingScroll !== null;
}

export function consumeLanguageScroll(): { x: number; y: number } | null {
  const saved = pendingScroll;
  pendingScroll = null;
  return saved;
}

export function applyCurrentLocation(link: HTMLAnchorElement): void {
  const raw = link.getAttribute('href');
  if (!raw) return;
  const basePath = raw.split(/[?#]/)[0] ?? raw;
  const next = `${basePath}${location.search}${location.hash}`;
  if (raw !== next) link.setAttribute('href', next);
}

export function syncLanguageLinks(): void {
  if (!location.search && !location.hash) return;
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-lang-link]')) {
    applyCurrentLocation(link);
  }
}

export function initLanguageMemory(): void {
  if (initialized) return;
  initialized = true;

  const remember = (event: Event) => {
    const target = event.target as Element | null;
    const link = target?.closest?.<HTMLAnchorElement>('[data-lang-link]');
    if (!link) return;
    applyCurrentLocation(link);
    const lang = link.getAttribute('hreflang') ?? '';
    if (!isLocale(lang)) return;
    if (event.type === 'click' && typeof window !== 'undefined') {
      pendingScroll = { x: window.scrollX, y: window.scrollY };
    }
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${LANG_COOKIE}=${lang}; Max-Age=${ONE_YEAR_S}; path=/; SameSite=Lax${secure}`;
  };

  document.addEventListener('click', remember, true);
  document.addEventListener('auxclick', remember, true);
}
