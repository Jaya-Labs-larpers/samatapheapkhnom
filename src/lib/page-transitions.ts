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

document.addEventListener('astro:before-preparation', startProgress);
document.addEventListener('astro:after-swap', () => {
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
