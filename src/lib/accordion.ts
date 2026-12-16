export function accordionStorageKey(pathname: string, index: number): string {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  return `sko-acc:${cleanPath}:${index}`;
}

const supportsDetailsName = (): boolean =>
  typeof HTMLDetailsElement !== 'undefined' && Object.hasOwn(HTMLDetailsElement.prototype, 'name');

export function initAccordions(signal: AbortSignal): void {
  const roots = Array.from(document.querySelectorAll<HTMLElement>('[data-accordion]'));
  const needsExclusiveFallback = !supportsDetailsName();

  roots.forEach((root, accIndex) => {
    const items = Array.from(root.querySelectorAll<HTMLDetailsElement>('[data-acc-item]'));
    if (items.length === 0) return;
    const key = accordionStorageKey(window.location.pathname, accIndex);

    const persist = () => {
      try {
        const openItem = items.find((item) => item.open);
        if (openItem) {
          const itemKey = openItem.dataset.accKey || openItem.id;
          if (itemKey) window.sessionStorage.setItem(key, itemKey);
        } else {
          window.sessionStorage.removeItem(key);
        }
      } catch {}
    };

    const openOnly = (target: HTMLDetailsElement | null) => {
      for (const item of items) {
        item.open = item === target;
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
      item.addEventListener(
        'toggle',
        () => {
          if (item.open && needsExclusiveFallback) {
            for (const other of items) {
              if (other !== item && other.open) other.open = false;
            }
          }
          persist();
        },
        { signal },
      );
    }

    window.addEventListener('hashchange', syncFromHash, { signal });
  });
}
