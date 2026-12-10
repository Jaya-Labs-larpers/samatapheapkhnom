/** Full-screen phone menu under the bar: menu button toggles, Esc closes, focus stays inside. */
const FOCUSABLE = 'a[href], button:not([disabled])';
const DESKTOP = '(min-width: 64rem) and (pointer: fine), (min-width: 87.5rem)';
const CLOSE_MS = 500;
export const MENU_RETURN_KEY = 'sko-menu-return';
const MODIFIERS = ['metaKey', 'ctrlKey', 'shiftKey', 'altKey'] as const;

function isNavigationLink(event: MouseEvent, anchor: HTMLAnchorElement): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (MODIFIERS.some((key) => event[key])) return false;
  if ((anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return false;
  if (anchor.origin && anchor.origin !== window.location.origin) return false;
  return anchor.pathname !== window.location.pathname || anchor.search !== window.location.search;
}

function isSamePageLink(event: MouseEvent, anchor: HTMLAnchorElement): boolean {
  if (event.button !== 0 || MODIFIERS.some((key) => event[key])) return false;
  if ((anchor.target && anchor.target !== '_self') || anchor.hash) return false;
  if (anchor.origin !== window.location.origin) return false;
  return anchor.pathname === window.location.pathname && anchor.search === window.location.search;
}

function markMenuReturn(): void {
  try {
    sessionStorage.setItem(MENU_RETURN_KEY, String(Date.now()));
  } catch {}
}

function clearMenuReturn(): void {
  try {
    sessionStorage.removeItem(MENU_RETURN_KEY);
  } catch {}
}

export function initMenus(signal?: AbortSignal): void {
  const mobileOpen = document.querySelector<HTMLButtonElement>('[data-mobile-open]');
  const mobilePanel = document.querySelector<HTMLElement>('[data-mobile-panel]');
  if (!mobileOpen || !mobilePanel) return;
  const header = document.querySelector<HTMLElement>('[data-header]');
  const desktop = window.matchMedia(DESKTOP);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const isOpen = () => mobileOpen.getAttribute('aria-expanded') === 'true';

  let closeTimer = 0;
  const setMobile = (open: boolean, restoreFocus = true) => {
    if (open === isOpen()) return;
    window.clearTimeout(closeTimer);
    mobileOpen.setAttribute('aria-expanded', String(open));
    const label = open ? mobileOpen.dataset.labelClose : mobileOpen.dataset.labelOpen;
    if (label) mobileOpen.setAttribute('aria-label', label);
    document.documentElement.toggleAttribute('data-menu-open', open);
    if (open) {
      delete mobilePanel.dataset.transitionCurtain;
      mobilePanel.inert = false;
      mobilePanel.hidden = false;
      void mobilePanel.offsetWidth;
      mobilePanel.dataset.state = 'open';
      mobilePanel.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
    } else {
      if (restoreFocus) mobileOpen.focus({ preventScroll: true });
      mobilePanel.inert = true;
      delete mobilePanel.dataset.state;
      delete mobilePanel.dataset.transitionCurtain;
      closeTimer = window.setTimeout(
        () => {
          mobilePanel.hidden = true;
        },
        reduceMotion.matches ? 0 : CLOSE_MS,
      );
    }
  };

  mobileOpen.addEventListener('click', () => setMobile(!isOpen()));

  const handleLinkClick = (event: MouseEvent) => {
    const anchor = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
    if (!anchor) {
      if (event.target === mobilePanel) setMobile(false);
      return;
    }
    if (!isOpen()) return;
    if (isNavigationLink(event, anchor)) {
      if (!reduceMotion.matches) markMenuReturn();
      return;
    }
    // A reload would drop the menu at once; let it roll up instead.
    if (isSamePageLink(event, anchor)) {
      event.preventDefault();
      window.scrollTo({ top: 0 });
    }
    setMobile(false, false);
  };

  mobilePanel.addEventListener('click', handleLinkClick);
  header?.addEventListener('click', (event) => {
    if (mobilePanel.contains(event.target as Node)) return;
    handleLinkClick(event);
  });

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') {
        setMobile(false);
        return;
      }
      if (event.key !== 'Tab' || mobilePanel.inert) return;
      const items = [
        ...Array.from(document.querySelectorAll<HTMLElement>('[data-menu-extra] a[href]')),
        mobileOpen,
        ...Array.from(mobilePanel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
          (el) => el.tabIndex >= 0,
        ),
      ];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    },
    { signal },
  );

  const closeImmediately = () => {
    window.clearTimeout(closeTimer);
    mobileOpen.setAttribute('aria-expanded', 'false');
    if (mobileOpen.dataset.labelOpen)
      mobileOpen.setAttribute('aria-label', mobileOpen.dataset.labelOpen);
    document.documentElement.removeAttribute('data-menu-open');
    mobilePanel.inert = true;
    delete mobilePanel.dataset.state;
    delete mobilePanel.dataset.transitionCurtain;
    mobilePanel.hidden = true;
  };

  desktop.addEventListener('change', () => setMobile(false, false), { signal });

  // When leaving from an open full-screen menu, keep it captured as its own
  // transition layer so the new page reveals as the menu glides back up.
  window.addEventListener(
    'pageswap',
    (event) => {
      const vt = (event as Event & { viewTransition?: ViewTransition | null }).viewTransition;
      if (isOpen() && !reduceMotion.matches) {
        markMenuReturn();
        if (vt) mobilePanel.dataset.transitionCurtain = '';
        return;
      }
      clearMenuReturn();
      closeImmediately();
    },
    { signal },
  );

  window.addEventListener(
    'pageshow',
    (event) => {
      if ((event as PageTransitionEvent).persisted) closeImmediately();
    },
    { signal },
  );
}
