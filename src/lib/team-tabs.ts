const MOBILE_QUERY = '(max-width: 39.999rem)';

export function initTeamTabs(signal: AbortSignal): void {
  const mobile = window.matchMedia(MOBILE_QUERY);

  for (const root of document.querySelectorAll<HTMLElement>('[data-team-tabs]')) {
    const tabList = root.querySelector<HTMLElement>('[data-ts-tablist]');
    const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-ts-tab]'));
    const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-ts-panel]'));
    if (!tabList || tabs.length < 2 || tabs.length !== panels.length) continue;

    let active = Math.max(
      0,
      tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true'),
    );

    const revealTab = (tab: HTMLButtonElement) => {
      const listRect = tabList.getBoundingClientRect();
      const tabRect = tab.getBoundingClientRect();
      if (tabRect.left < listRect.left) {
        tabList.scrollLeft += tabRect.left - listRect.left - 8;
      } else if (tabRect.right > listRect.right) {
        tabList.scrollLeft += tabRect.right - listRect.right + 8;
      }
    };

    const sync = () => {
      const isMobile = mobile.matches;
      tabs.forEach((tab, i) => {
        const selected = i === active;
        tab.setAttribute('aria-selected', selected ? 'true' : 'false');
        tab.tabIndex = selected ? 0 : -1;
      });
      panels.forEach((panel, i) => {
        const selected = i === active;
        panel.dataset.active = selected ? 'true' : 'false';
        if (isMobile) {
          panel.setAttribute('role', 'tabpanel');
          const tabId = tabs[i]?.id;
          if (tabId) panel.setAttribute('aria-labelledby', tabId);
          if (selected) panel.removeAttribute('aria-hidden');
          else panel.setAttribute('aria-hidden', 'true');
        } else {
          panel.removeAttribute('role');
          panel.removeAttribute('aria-labelledby');
          panel.removeAttribute('aria-hidden');
        }
      });
    };

    const select = (index: number, focus = false) => {
      active = (index + tabs.length) % tabs.length;
      sync();
      const target = tabs[active];
      if (!target) return;
      revealTab(target);
      if (focus) target.focus({ preventScroll: true });
    };

    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(i), { signal });
    });

    tabList.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          select(active + 1, true);
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          select(active - 1, true);
        } else if (event.key === 'Home') {
          event.preventDefault();
          select(0, true);
        } else if (event.key === 'End') {
          event.preventDefault();
          select(tabs.length - 1, true);
        }
      },
      { signal },
    );

    mobile.addEventListener('change', sync, { signal });
    sync();
  }
}
