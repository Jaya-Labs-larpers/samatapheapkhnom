export function accordionStorageKey(pathname: string, index: number): string {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  return `sko-acc:${cleanPath}:${index}`;
}

export function initAccordions(signal: AbortSignal): void {
  const roots = Array.from(document.querySelectorAll<HTMLElement>('[data-accordion]'));

  roots.forEach((root, accIndex) => {
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-acc-item]'));
    if (items.length === 0) return;
    const key = accordionStorageKey(window.location.pathname, accIndex);

    const setOpen = (item: HTMLElement, open: boolean) => {
      item.dataset.open = open ? 'true' : 'false';
      const trigger = item.querySelector<HTMLButtonElement>('[data-acc-trigger]');
      const panel = item.querySelector<HTMLElement>('[data-acc-panel]');
      if (trigger) trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (panel) {
        if (open) panel.removeAttribute('aria-hidden');
        else panel.setAttribute('aria-hidden', 'true');
      }
    };

    const persist = () => {
      try {
        const openItem = items.find((item) => item.dataset.open === 'true');
        if (openItem) {
          const itemKey = openItem.dataset.accKey || openItem.id;
          if (itemKey) window.sessionStorage.setItem(key, itemKey);
        } else {
          window.sessionStorage.removeItem(key);
        }
      } catch {}
    };

    const openOnly = (target: HTMLElement | null) => {
      for (const item of items) {
        setOpen(item, item === target);
      }
    };

    const syncFromHash = () => {
      const hash = window.location.hash.slice(1);
      if (!hash) return false;
      const target = items.find((item) => item.id === hash);
      if (!target) return false;
      openOnly(target);
      persist();
      return true;
    };

    if (!syncFromHash()) {
      try {
        const saved = window.sessionStorage.getItem(key);
        const target = saved
          ? (items.find((item) => (item.dataset.accKey || item.id) === saved) ?? null)
          : null;
        if (target) openOnly(target);
      } catch {}
    }

    for (const item of items) {
      const trigger = item.querySelector<HTMLButtonElement>('[data-acc-trigger]');
      if (!trigger) continue;
      trigger.addEventListener(
        'click',
        () => {
          const isOpen = item.dataset.open === 'true';
          openOnly(isOpen ? null : item);
          persist();
        },
        { signal },
      );
    }

    window.addEventListener('hashchange', syncFromHash, { signal });
  });
}
