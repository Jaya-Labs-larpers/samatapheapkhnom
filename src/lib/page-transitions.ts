import { consumeLanguageScroll } from './lang-choice';

/**
 * Coordinates native MPA @view-transition + Speculation Rules with connection awareness,
 * <link rel="prefetch"> fallback for non-Speculation-Rules browsers, language scroll
 * restoration, and a subtle top progress bar (shown only when navigation takes >120ms).
 */
const SHOW_AFTER_MS = 120;
const COMPLETE_MS = 250;

let showTimer: number | undefined;
let hideTimer: number | undefined;
const prefetched = new Set<string>();

type Connection = {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  addEventListener?: (type: string, fn: () => void) => void;
};

const getConnection = (): Connection | undefined =>
  (navigator as Navigator & { connection?: Connection }).connection;

const connectionState = (): 'fast' | 'slow' | 'save-data' => {
  const conn = getConnection();
  if (!conn) return 'fast';
  if (conn.saveData) return 'save-data';
  if (typeof conn.rtt === 'number' && conn.rtt === 0) return 'fast';
  const type = conn.effectiveType;
  if (
    type === 'slow-2g' ||
    type === '2g' ||
    type === '3g' ||
    (!type && typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 1.5)
  ) {
    return 'slow';
  }
  return 'fast';
};

const syncConnection = (): boolean => {
  const state = connectionState();
  document.documentElement.dataset.connection = state;
  return state !== 'fast';
};

const bar = (): HTMLElement => {
  let element = document.querySelector<HTMLElement>('.nav-progress');
  if (!element) {
    element = document.createElement('div');
    element.className = 'nav-progress';
    element.setAttribute('role', 'progressbar');
    element.setAttribute('aria-hidden', 'true');
    document.body.append(element);
  }
  return element;
};

function startProgress(): void {
  clearTimeout(showTimer);
  clearTimeout(hideTimer);
  showTimer = window.setTimeout(() => {
    bar().setAttribute('data-state', 'loading');
  }, SHOW_AFTER_MS);
}

function finishProgress(): void {
  clearTimeout(showTimer);
  clearTimeout(hideTimer);
  const el = document.querySelector<HTMLElement>('.nav-progress');
  if (!el) return;
  if (el.getAttribute('data-state') === 'loading') {
    el.setAttribute('data-state', 'complete');
    hideTimer = window.setTimeout(() => el.removeAttribute('data-state'), COMPLETE_MS);
  } else {
    el.removeAttribute('data-state');
  }
}

function isInternalPageLink(anchor: HTMLAnchorElement | null): anchor is HTMLAnchorElement {
  if (!anchor || !anchor.href) return false;
  if (anchor.hasAttribute('download')) return false;
  if (anchor.target && anchor.target !== '_self') return false;
  try {
    const url = new URL(anchor.href, location.origin);
    if (url.origin !== location.origin) return false;
    if (url.pathname.startsWith('/api/')) return false;
    if (url.pathname === location.pathname && url.search === location.search && url.hash) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function prefetchDocument(anchor: HTMLAnchorElement): void {
  if (syncConnection() || document.documentElement.hasAttribute('data-lite')) return;
  if (HTMLScriptElement.supports?.('speculationrules')) return;
  const href = anchor.href;
  if (prefetched.has(href)) return;
  prefetched.add(href);
  const link = document.createElement('link');
  link.rel = 'prefetch';
  link.as = 'document';
  link.href = href;
  document.head.append(link);
}

syncConnection();
getConnection()?.addEventListener?.('change', syncConnection);

const savedScroll = consumeLanguageScroll();
if (savedScroll) {
  window.scrollTo({ left: savedScroll.x, top: savedScroll.y, behavior: 'instant' });
}

document.addEventListener('click', (event) => {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  const anchor = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]') ?? null;
  if (!isInternalPageLink(anchor)) return;
  if (anchor.pathname === location.pathname && anchor.search === location.search) return;
  startProgress();
});

const warmOnIntent = (event: Event) => {
  const anchor = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]') ?? null;
  if (isInternalPageLink(anchor)) prefetchDocument(anchor);
};

document.addEventListener('pointerenter', warmOnIntent, { capture: true, passive: true });
document.addEventListener('touchstart', warmOnIntent, { capture: true, passive: true });
document.addEventListener('focusin', warmOnIntent, { capture: true });

window.addEventListener('pageswap', (event) => {
  if (event.viewTransition && syncConnection()) event.viewTransition.skipTransition();
  finishProgress();
});

window.addEventListener('pagereveal', (event) => {
  const vt = (event as Event & { viewTransition?: ViewTransition | null }).viewTransition;
  if (vt && syncConnection()) vt.skipTransition();
  finishProgress();
});

window.addEventListener('pageshow', finishProgress);
