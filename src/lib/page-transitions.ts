/**
 * The page crossfade itself is pure CSS (global.css). This covers the two
 * moments CSS cannot see: a click whose page is slow to arrive, and a visitor
 * on a connection where the extra frames are not worth it.
 */
const SHOW_AFTER_MS = 120;
const MODIFIERS = ['metaKey', 'ctrlKey', 'shiftKey', 'altKey'] as const;

let timer: number | undefined;

const bar = (): HTMLElement => {
  let element = document.querySelector<HTMLElement>('.nav-progress');
  if (!element) {
    element = document.createElement('div');
    element.className = 'nav-progress';
    element.setAttribute('aria-hidden', 'true');
    document.body.append(element);
  }
  return element;
};

function reset(): void {
  clearTimeout(timer);
  document.querySelector('.nav-progress')?.removeAttribute('data-state');
}

function isPageLink(event: MouseEvent): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (MODIFIERS.some((key) => event[key])) return false;
  const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]');
  if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) {
    return false;
  }
  if (link.origin !== location.origin) return false;
  return link.pathname !== location.pathname || link.search !== location.search;
}

const slowConnection = (): boolean => {
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  return Boolean(connection?.saveData) || /^(slow-)?2g$/.test(connection?.effectiveType ?? '');
};

document.addEventListener('click', (event) => {
  if (!isPageLink(event)) return;
  reset();
  // A prerendered page swaps in before this fires, so the bar only ever
  // appears when the visitor is genuinely waiting.
  timer = window.setTimeout(() => bar().setAttribute('data-state', 'loading'), SHOW_AFTER_MS);
});

window.addEventListener('pageswap', (event) => {
  if (event.viewTransition && slowConnection()) event.viewTransition.skipTransition();
});

window.addEventListener('pageshow', reset);
