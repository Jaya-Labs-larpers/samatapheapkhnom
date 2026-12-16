const supportsAnchorPositioning = (): boolean =>
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('position-area: block-end');

function tetherPopover(trigger: HTMLElement, panel: HTMLElement, minWidthPx = 256): void {
  if (typeof window === 'undefined' || typeof trigger.getBoundingClientRect !== 'function') return;
  const rect = trigger.getBoundingClientRect();
  const gap = 4;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(Math.max(rect.width, minWidthPx), vw - 16);
  const left = Math.max(8, Math.min(rect.left, vw - width - 8));
  const estHeight = Math.min(panel.offsetHeight || 296, 320);
  const spaceBelow = vh - rect.bottom - gap;
  const top =
    spaceBelow >= estHeight || spaceBelow >= rect.top
      ? rect.bottom + gap
      : Math.max(8, rect.top - estHeight - gap);
  panel.dataset.anchored = '';
  panel.style.left = `${Math.round(left)}px`;
  panel.style.top = `${Math.round(top)}px`;
  panel.style.width = `${Math.round(width)}px`;
}

interface DialController {
  setByCountry(code: string, dial: string): void;
  close(restoreFocus?: boolean): void;
  reset(): void;
}

function initDialPicker(
  dialPicker: HTMLElement,
  countryOptions: HTMLButtonElement[],
  countryDivider: HTMLElement | null,
  form: HTMLFormElement,
  signal?: AbortSignal,
): DialController | null {
  const trigger = dialPicker.querySelector<HTMLButtonElement>('[data-dial-trigger]');
  const codeLabel = dialPicker.querySelector<HTMLElement>('[data-phone-code]');
  const panel = dialPicker.querySelector<HTMLElement>('[data-dial-panel]');
  const searchInput = dialPicker.querySelector<HTMLInputElement>('[data-dial-search]');
  const list = dialPicker.querySelector<HTMLElement>('[data-dial-list]');
  const emptyState = dialPicker.querySelector<HTMLElement>('[data-dial-empty]');
  const phoneInput = form.querySelector<HTMLInputElement>('input[name="phone"]');

  if (!trigger || !codeLabel || !panel || !searchInput || !list) return null;

  const defaultCode = dialPicker.dataset.defaultCode ?? 'KH';
  const defaultDial = dialPicker.dataset.defaultDial ?? '+855';

  list.querySelectorAll('[data-dial-option], [data-dial-divider]').forEach((node) => node.remove());

  const dividerBefore = countryDivider?.nextElementSibling ?? null;
  let divider: HTMLDivElement | null = null;
  const options: HTMLButtonElement[] = [];

  for (const source of countryOptions) {
    if (dividerBefore && source === dividerBefore) {
      divider = document.createElement('div');
      divider.className = 'country-picker__divider';
      divider.setAttribute('role', 'separator');
      divider.dataset.dialDivider = '';
      list.insertBefore(divider, emptyState);
    }

    const code = source.dataset.code ?? '';
    const label = source.dataset.label ?? source.textContent?.trim() ?? '';
    const dial = source.dataset.dial ?? '';
    const search = source.dataset.search ?? '';

    const option = document.createElement('button');
    option.type = 'button';
    option.setAttribute('role', 'option');
    option.className = 'country-picker__option';
    option.setAttribute('aria-selected', code === defaultCode ? 'true' : 'false');
    option.dataset.dialOption = '';
    option.dataset.code = code;
    option.dataset.dial = dial;
    option.dataset.search = `${search} ${dial} ${dial.slice(1)}`.trim().toLowerCase();

    const nameSpan = document.createElement('span');
    nameSpan.className = 'country-picker__name';
    nameSpan.textContent = label;

    const dialSpan = document.createElement('span');
    dialSpan.className = 'country-picker__dial';
    dialSpan.textContent = dial;

    option.append(nameSpan, dialSpan);
    list.insertBefore(option, emptyState);
    options.push(option);
  }

  let activeIndex = -1;

  const visibleOptions = () => options.filter((opt) => !opt.hidden);

  const setActive = (nextIndex: number) => {
    const visible = visibleOptions();
    options.forEach((opt) => opt.classList.remove('is-active'));
    if (visible.length === 0 || nextIndex < 0) {
      activeIndex = -1;
      return;
    }
    activeIndex = (nextIndex + visible.length) % visible.length;
    const current = visible[activeIndex];
    if (!current) return;
    current.classList.add('is-active');
    current.scrollIntoView({ block: 'nearest' });
  };

  const filter = (query: string) => {
    const needle = query.trim().toLowerCase();
    let matches = 0;
    for (const opt of options) {
      const haystack = opt.dataset.search ?? '';
      const matched = !needle || haystack.includes(needle);
      opt.hidden = !matched;
      if (matched) matches += 1;
    }
    if (divider) divider.hidden = Boolean(needle);
    if (emptyState) emptyState.hidden = matches > 0;
    setActive(needle && matches > 0 ? 0 : -1);
  };

  const usePopover =
    typeof panel.showPopover === 'function' && panel.getAttribute('popover') !== null;
  if (!usePopover) panel.hidden = true;

  const isOpen = () => (usePopover ? panel.matches(':popover-open') : !panel.hidden);

  const needsJsTether = usePopover && !supportsAnchorPositioning();
  const syncTether = () => {
    if (needsJsTether && isOpen()) tetherPopover(trigger, panel, 288);
  };

  const onOpened = () => {
    syncTether();
    trigger.setAttribute('aria-expanded', 'true');
    searchInput.value = '';
    filter('');
    const selected = options.find((opt) => opt.getAttribute('aria-selected') === 'true');
    if (selected) selected.scrollIntoView({ block: 'nearest' });
    searchInput.focus();
  };

  const onClosed = (restoreFocus = false) => {
    trigger.setAttribute('aria-expanded', 'false');
    setActive(-1);
    if (restoreFocus) trigger.focus();
  };

  const open = () => {
    if (isOpen()) return;
    if (usePopover) {
      panel.showPopover();
    } else {
      panel.hidden = false;
      onOpened();
    }
  };

  const close = (restoreFocus = false) => {
    if (!isOpen()) return;
    if (usePopover) {
      panel.hidePopover();
      if (restoreFocus) trigger.focus();
    } else {
      panel.hidden = true;
      onClosed(restoreFocus);
    }
  };

  if (usePopover) {
    panel.addEventListener(
      'toggle',
      (event) => {
        if ((event as ToggleEvent).newState === 'open') onOpened();
        else onClosed(false);
      },
      { signal },
    );
    if (needsJsTether && typeof window !== 'undefined') {
      window.addEventListener('resize', syncTether, { passive: true, signal });
      window.addEventListener('scroll', syncTether, { passive: true, capture: true, signal });
    }
  }

  const applySelection = (code: string, dial: string) => {
    codeLabel.textContent = dial || defaultDial;
    options.forEach((opt) =>
      opt.setAttribute('aria-selected', opt.dataset.code === code ? 'true' : 'false'),
    );
  };

  const select = (option: HTMLButtonElement) => {
    applySelection(option.dataset.code ?? '', option.dataset.dial ?? defaultDial);
    close(false);
    (phoneInput ?? trigger).focus();
  };

  const reset = () => {
    applySelection(defaultCode, defaultDial);
    searchInput.value = '';
    filter('');
    close(false);
  };

  trigger.addEventListener(
    'click',
    () => {
      if (!isOpen()) open();
      else close(false);
    },
    { signal },
  );

  trigger.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        open();
      }
    },
    { signal },
  );

  searchInput.addEventListener('input', () => filter(searchInput.value), { signal });

  panel.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActive(activeIndex + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActive(activeIndex <= 0 ? visibleOptions().length - 1 : activeIndex - 1);
      } else if (event.key === 'Enter') {
        const visible = visibleOptions();
        const target = activeIndex >= 0 ? visible[activeIndex] : visible[0];
        if (target) {
          event.preventDefault();
          select(target);
        }
      } else if (event.key === 'Tab') {
        close(false);
      }
    },
    { signal },
  );

  panel.addEventListener(
    'click',
    (event) => {
      const option = (event.target as Element | null)?.closest<HTMLButtonElement>(
        '[data-dial-option]',
      );
      if (option) select(option);
    },
    { signal },
  );

  if (!usePopover) {
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (!panel.hidden && !dialPicker.contains(event.target as Node)) close(false);
      },
      { signal },
    );
  }

  return {
    setByCountry: applySelection,
    close,
    reset,
  };
}

export function initCountryPicker(
  picker: HTMLElement,
  form: HTMLFormElement,
  signal?: AbortSignal,
): void {
  const trigger = picker.querySelector<HTMLButtonElement>('[data-country-trigger]');
  const label = picker.querySelector<HTMLElement>('[data-country-label]');
  const hiddenInput = picker.querySelector<HTMLInputElement>('[data-country-value]');
  const panel = picker.querySelector<HTMLElement>('[data-country-panel]');
  const searchInput = picker.querySelector<HTMLInputElement>('[data-country-search]');
  const emptyState = picker.querySelector<HTMLElement>('[data-country-empty]');
  const divider = picker.querySelector<HTMLElement>('[data-country-divider]');
  const options = Array.from(picker.querySelectorAll<HTMLButtonElement>('[data-country-option]'));
  const dialPickerEl = form.querySelector<HTMLElement>('[data-dial-picker]');

  if (!trigger || !label || !hiddenInput || !panel || !searchInput) return;

  const dialController = dialPickerEl
    ? initDialPicker(dialPickerEl, options, divider, form, signal)
    : null;

  const placeholder = trigger.dataset.placeholder ?? '';
  let activeIndex = -1;

  const visibleOptions = () => options.filter((opt) => !opt.hidden);

  const setActive = (nextIndex: number) => {
    const visible = visibleOptions();
    options.forEach((opt) => opt.classList.remove('is-active'));
    if (visible.length === 0 || nextIndex < 0) {
      activeIndex = -1;
      return;
    }
    activeIndex = (nextIndex + visible.length) % visible.length;
    const current = visible[activeIndex];
    if (!current) return;
    current.classList.add('is-active');
    current.scrollIntoView({ block: 'nearest' });
  };

  const filter = (query: string) => {
    const needle = query.trim().toLowerCase();
    let matches = 0;
    for (const opt of options) {
      const haystack = opt.dataset.search ?? '';
      const matched = !needle || haystack.includes(needle);
      opt.hidden = !matched;
      if (matched) matches += 1;
    }
    if (divider) divider.hidden = Boolean(needle);
    if (emptyState) emptyState.hidden = matches > 0;
    setActive(needle && matches > 0 ? 0 : -1);
  };

  const usePopover =
    typeof panel.showPopover === 'function' && panel.getAttribute('popover') !== null;
  if (!usePopover) panel.hidden = true;

  const isOpen = () => (usePopover ? panel.matches(':popover-open') : !panel.hidden);

  const needsJsTether = usePopover && !supportsAnchorPositioning();
  const syncTether = () => {
    if (needsJsTether && isOpen()) tetherPopover(trigger, panel, 288);
  };

  const onOpened = () => {
    syncTether();
    trigger.setAttribute('aria-expanded', 'true');
    searchInput.value = '';
    filter('');
    const selected = options.find((opt) => opt.getAttribute('aria-selected') === 'true');
    if (selected) selected.scrollIntoView({ block: 'nearest' });
    searchInput.focus();
  };

  const onClosed = (restoreFocus = false) => {
    trigger.setAttribute('aria-expanded', 'false');
    setActive(-1);
    if (restoreFocus) trigger.focus();
  };

  const open = () => {
    if (isOpen()) return;
    dialController?.close(false);
    if (usePopover) {
      panel.showPopover();
    } else {
      panel.hidden = false;
      onOpened();
    }
  };

  const close = (restoreFocus = false) => {
    if (!isOpen()) return;
    if (usePopover) {
      panel.hidePopover();
      if (restoreFocus) trigger.focus();
    } else {
      panel.hidden = true;
      onClosed(restoreFocus);
    }
  };

  if (usePopover) {
    panel.addEventListener(
      'toggle',
      (event) => {
        if ((event as ToggleEvent).newState === 'open') onOpened();
        else onClosed(false);
      },
      { signal },
    );
    if (needsJsTether && typeof window !== 'undefined') {
      window.addEventListener('resize', syncTether, { passive: true, signal });
      window.addEventListener('scroll', syncTether, { passive: true, capture: true, signal });
    }
  }

  const select = (option: HTMLButtonElement) => {
    hiddenInput.value = option.dataset.value ?? '';
    label.textContent = option.dataset.label ?? option.textContent?.trim() ?? '';
    label.classList.remove('is-placeholder');
    dialController?.setByCountry(option.dataset.code ?? '', option.dataset.dial ?? '');
    options.forEach((opt) => opt.setAttribute('aria-selected', opt === option ? 'true' : 'false'));
    close(true);
  };

  const reset = () => {
    hiddenInput.value = '';
    label.textContent = placeholder;
    label.classList.add('is-placeholder');
    dialController?.reset();
    options.forEach((opt) => opt.setAttribute('aria-selected', 'false'));
    searchInput.value = '';
    filter('');
    close(false);
  };

  trigger.addEventListener(
    'click',
    () => {
      if (!isOpen()) open();
      else close(false);
    },
    { signal },
  );

  trigger.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        open();
      }
    },
    { signal },
  );

  searchInput.addEventListener('input', () => filter(searchInput.value), { signal });

  panel.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActive(activeIndex + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActive(activeIndex <= 0 ? visibleOptions().length - 1 : activeIndex - 1);
      } else if (event.key === 'Enter') {
        const visible = visibleOptions();
        const target = activeIndex >= 0 ? visible[activeIndex] : visible[0];
        if (target) {
          event.preventDefault();
          select(target);
        }
      } else if (event.key === 'Tab') {
        close(false);
      }
    },
    { signal },
  );

  panel.addEventListener(
    'click',
    (event) => {
      const option = (event.target as Element | null)?.closest<HTMLButtonElement>(
        '[data-country-option]',
      );
      if (option) select(option);
    },
    { signal },
  );

  if (!usePopover) {
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (!panel.hidden && !picker.contains(event.target as Node)) close(false);
      },
      { signal },
    );
  }

  form.addEventListener('reset', reset, { signal });
}
