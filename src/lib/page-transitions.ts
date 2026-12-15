import { consumeLanguageScroll, hasPendingLanguageScroll } from './lang-choice';
import { readCachedLanguageHtml } from './lang-prefetch';

/**
 * Coordinates Astro's <ClientRouter /> + built-in prefetch with connection awareness
 * and a subtle top progress bar (shown only when navigation takes >120ms).
 */
const SHOW_AFTER_MS = 120;
const COMPLETE_MS = 250;

let showTimer: number | undefined;
let hideTimer: number | undefined;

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

syncConnection();
getConnection()?.addEventListener?.('change', syncConnection);

type BeforePreparationEvent = Event & {
  to: URL;
  formData?: FormData;
  newDocument: Document;
  loader: () => Promise<void>;
};

let domParser: DOMParser | undefined;

document.addEventListener('astro:before-preparation', (rawEvent) => {
  startProgress();
  const event = rawEvent as BeforePreparationEvent;
  if (event.formData || !event.to) return;
  const cached = readCachedLanguageHtml(event.to.href);
  if (!cached) return;
  const originalLoader = event.loader;
  event.loader = async () => {
    const html = await cached;
    if (!html) return originalLoader();
    domParser ??= new DOMParser();
    const doc = domParser.parseFromString(html, 'text/html');
    doc.querySelectorAll('noscript').forEach((el) => el.remove());
    if (!doc.querySelector('[name="astro-view-transitions-enabled"]')) {
      return originalLoader();
    }
    event.newDocument = doc;
  };
});
document.addEventListener('astro:before-swap', (rawEvent) => {
  const event = rawEvent as Event & { newDocument?: Document };
  const incomingHeader = event.newDocument?.querySelector<HTMLElement>('[data-header]');
  if (!incomingHeader) return;
  incomingHeader.setAttribute('data-skip-intro', '');
  if (hasPendingLanguageScroll()) {
    const currentHeader = document.querySelector<HTMLElement>('[data-header]');
    if (currentHeader) {
      incomingHeader.toggleAttribute('data-solid', currentHeader.hasAttribute('data-solid'));
      incomingHeader.toggleAttribute('data-hidden', currentHeader.hasAttribute('data-hidden'));
    }
  }
});

document.addEventListener('astro:after-swap', () => {
  const savedScroll = consumeLanguageScroll();
  if (savedScroll) {
    window.scrollTo({ left: savedScroll.x, top: savedScroll.y, behavior: 'instant' });
  }
  syncConnection();
  finishProgress();
});
document.addEventListener('astro:page-load', finishProgress);

window.addEventListener('pageswap', (event) => {
  if (event.viewTransition && syncConnection()) event.viewTransition.skipTransition();
});

window.addEventListener('pagereveal', (event) => {
  const vt = (event as Event & { viewTransition?: ViewTransition | null }).viewTransition;
  if (vt && syncConnection()) vt.skipTransition();
  finishProgress();
});

window.addEventListener('pageshow', finishProgress);
