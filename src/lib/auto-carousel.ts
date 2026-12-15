/**
 * GPU-composited paged carousel controller.
 *
 * Uses `transform: translate3d()` inside an `overflow: hidden` viewport instead
 * of native `overflow-x: auto` momentum scrolling so every swipe, drag, or
 * trackpad scroll gesture advances strictly one slide — never skipping photos
 * on fast/hard flicks.
 *
 *   [data-auto-carousel] > [data-ac-viewport] > [data-ac-track] (slides)
 *                        > [data-ac-dots data-label="…"] (dots built here)
 */

const DWELL_MS = 4500;
const RESUME_MS = 6000;
const SLIDE_TRANSITION = 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)';
const WHEEL_THRESHOLD = 4;
const WHEEL_IDLE_MS = 90;
const WHEEL_RAMP_MS = 140;
const WHEEL_SPIKE_MIN = 14;
const bound = new WeakSet<HTMLElement>();

export function initAutoCarousels(signal: AbortSignal): void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  for (const root of document.querySelectorAll<HTMLElement>('[data-auto-carousel]')) {
    if (bound.has(root)) continue;
    bound.add(root);
    const track = root.querySelector<HTMLElement>('[data-ac-track]');
    const viewport = root.querySelector<HTMLElement>('[data-ac-viewport]') ?? track?.parentElement;
    const dotsWrap = root.querySelector<HTMLElement>('[data-ac-dots]');
    if (!track || !viewport || !dotsWrap) continue;
    const slides = Array.from(track.children) as HTMLElement[];
    if (slides.length < 2) continue;

    const worm = document.createElement('span');
    worm.className = 'ac-dots__worm';
    worm.setAttribute('aria-hidden', 'true');

    let stops: number[] = [];
    let slideStride = 300;
    let dots: HTMLButtonElement[] = [];
    let active = 0;
    let timer = 0;
    let pausedUntil = 0;
    let visible = false;
    let hovering = false;
    let dragging = false;
    let pointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let dragX = 0;
    let dragAxis: 'x' | 'y' | null = null;
    let suppressClickUntil = 0;
    let wheelActive = false;
    let wheelDir = 0;
    let wheelIdleTimer = 0;
    let wheelRampUntil = 0;
    let wheelPrevAbs = 0;
    let wheelMinAfterDecay = Infinity;
    let wheelDecaying = false;

    const measure = () => {
      const style = getComputedStyle(viewport);
      const innerWidth =
        viewport.clientWidth -
        (Number.parseFloat(style.paddingLeft) || 0) -
        (Number.parseFloat(style.paddingRight) || 0);
      const max = Math.round(track.scrollWidth - innerWidth);
      if (max < 2) return [];
      const baseLeft = slides[0]!.offsetLeft;
      const positions = slides.map((slide) =>
        Math.min(max, Math.max(0, Math.round(slide.offsetLeft - baseLeft))),
      );
      const unique = positions.filter((pos, i) => i === 0 || pos - positions[i - 1]! > 2);
      if (unique.length >= 2) slideStride = Math.max(120, unique[1]! - unique[0]!);
      return unique;
    };

    const placeWorm = (from: number, to: number) => {
      const step = dots[1] ? dots[1].offsetLeft - dots[0]!.offsetLeft : 0;
      const forward = to >= from;
      worm.style.setProperty('--lead', forward ? '0ms' : '120ms');
      worm.style.setProperty('--trail', forward ? '120ms' : '0ms');
      worm.style.left = `${to * step}px`;
      worm.style.right = `${(dots.length - 1 - to) * step}px`;
    };

    const applyOffset = (px: number, animate: boolean) => {
      track.style.transition = animate && !reduced.matches ? SLIDE_TRANSITION : 'none';
      track.style.transform = px === 0 && stops.length < 2 ? '' : `translate3d(${-px}px, 0, 0)`;
    };

    const setActive = (index: number) => {
      const prev = active;
      active = index;
      if (dots.length > 0) {
        placeWorm(prev, index);
        dots.forEach((dot, i) => {
          if (i === index) dot.setAttribute('aria-current', 'true');
          else dot.removeAttribute('aria-current');
        });
      }
    };

    const pauseForVisitor = () => {
      pausedUntil = Date.now() + RESUME_MS;
      window.clearTimeout(timer);
    };

    const goTo = (index: number, animate = true) => {
      if (stops.length < 2) {
        applyOffset(0, false);
        return;
      }
      const clamped = Math.max(0, Math.min(stops.length - 1, index));
      setActive(clamped);
      applyOffset(stops[clamped]!, animate);
    };

    const stepBy = (delta: 1 | -1) => {
      if (stops.length < 2) return;
      const next = Math.max(0, Math.min(stops.length - 1, active + delta));
      goTo(next, true);
    };

    const canPlay = () =>
      !reduced.matches &&
      stops.length > 1 &&
      visible &&
      !hovering &&
      !dragging &&
      !wheelActive &&
      !document.hidden &&
      !root.querySelector(':focus-visible');

    const tick = () => {
      if (!canPlay()) return;
      const wait = pausedUntil - Date.now();
      if (wait > 0) {
        timer = window.setTimeout(tick, wait);
        return;
      }
      goTo((active + 1) % stops.length, true);
      kick();
    };

    function kick() {
      window.clearTimeout(timer);
      if (canPlay()) timer = window.setTimeout(tick, Math.max(DWELL_MS, pausedUntil - Date.now()));
    }

    const build = () => {
      const next = measure();
      const changed = next.length !== stops.length;
      stops = next;
      dotsWrap.hidden = stops.length < 2;
      if (stops.length < 2) {
        active = 0;
        track.style.transition = '';
        track.style.transform = '';
        return;
      }
      if (changed) {
        const label = dotsWrap.dataset.label ?? '';
        dots = stops.map((_, i) => {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = 'ac-dots__dot';
          dot.setAttribute('aria-label', `${label} ${i + 1} / ${stops.length}`.trim());
          dot.addEventListener('click', () => {
            pauseForVisitor();
            goTo(i, true);
            kick();
          });
          return dot;
        });
        dotsWrap.replaceChildren(...dots, worm);
      }
      const clamped = Math.max(0, Math.min(stops.length - 1, active));
      setActive(clamped);
      applyOffset(stops[clamped]!, false);
    };

    viewport.addEventListener(
      'pointerdown',
      (event) => {
        if (stops.length < 2) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        pointerId = event.pointerId;
        startX = event.clientX;
        startY = event.clientY;
        startTime = performance.now();
        dragX = 0;
        dragAxis = null;
        dragging = true;
        pauseForVisitor();
      },
      { passive: true, signal },
    );

    viewport.addEventListener(
      'pointermove',
      (event) => {
        if (pointerId === null || event.pointerId !== pointerId || stops.length < 2) return;
        const dx = event.clientX - startX;
        const dy = event.clientY - startY;
        if (dragAxis === null) {
          if (Math.hypot(dx, dy) < 6) return;
          if (Math.abs(dx) > Math.abs(dy)) {
            dragAxis = 'x';
            try {
              viewport.setPointerCapture(pointerId);
            } catch {}
          } else {
            dragAxis = 'y';
            dragging = false;
            pointerId = null;
            return;
          }
        }
        if (dragAxis !== 'x') return;

        dragX = dx;
        const atStart = active === 0 && dx > 0;
        const atEnd = active === stops.length - 1 && dx < 0;
        const clampedDx = Math.max(-slideStride, Math.min(slideStride, dx));
        const visualDx = atStart || atEnd ? clampedDx * 0.28 : clampedDx;
        applyOffset(stops[active]! - visualDx, false);
      },
      { passive: true, signal },
    );

    const finishDrag = (event: PointerEvent) => {
      if (pointerId === null || event.pointerId !== pointerId) return;
      const wasHorizontal = dragAxis === 'x';
      const moved = dragX;
      const elapsed = Math.max(1, performance.now() - startTime);
      pointerId = null;
      dragAxis = null;
      dragX = 0;
      dragging = false;
      try {
        if (viewport.hasPointerCapture(event.pointerId)) {
          viewport.releasePointerCapture(event.pointerId);
        }
      } catch {}

      if (wasHorizontal) {
        if (Math.abs(moved) > 8) suppressClickUntil = performance.now() + 300;
        const velocity = Math.abs(moved) / elapsed;
        const shouldAdvance =
          Math.abs(moved) > slideStride * 0.16 || (Math.abs(moved) > 20 && velocity > 0.25);
        if (shouldAdvance) {
          stepBy(moved < 0 ? 1 : -1);
        } else {
          goTo(active, true);
        }
      }
      kick();
    };

    viewport.addEventListener('pointerup', finishDrag, { passive: true, signal });
    viewport.addEventListener('pointercancel', finishDrag, { passive: true, signal });

    viewport.addEventListener(
      'touchmove',
      (event) => {
        if (dragAxis === 'x') event.preventDefault();
      },
      { passive: false, signal },
    );

    viewport.addEventListener(
      'click',
      (event) => {
        if (performance.now() < suppressClickUntil) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      { capture: true, signal },
    );

    viewport.addEventListener(
      'dragstart',
      (event) => {
        if (stops.length > 1) event.preventDefault();
      },
      { signal },
    );

    viewport.addEventListener(
      'wheel',
      (event) => {
        if (stops.length < 2) return;
        const absX = Math.abs(event.deltaX);
        const absY = Math.abs(event.deltaY);
        if (absX <= absY || absX < WHEEL_THRESHOLD) return;

        event.preventDefault();
        pauseForVisitor();

        const now = Date.now();
        const dir = event.deltaX > 0 ? 1 : -1;
        window.clearTimeout(wheelIdleTimer);
        wheelIdleTimer = window.setTimeout(() => {
          wheelActive = false;
          wheelDir = 0;
          wheelDecaying = false;
          wheelPrevAbs = 0;
          wheelMinAfterDecay = Infinity;
          kick();
        }, WHEEL_IDLE_MS);

        const triggerWheelStep = () => {
          wheelActive = true;
          wheelDir = dir;
          wheelRampUntil = now + WHEEL_RAMP_MS;
          wheelPrevAbs = absX;
          wheelMinAfterDecay = Infinity;
          wheelDecaying = false;
          stepBy(dir);
        };

        if (!wheelActive) {
          triggerWheelStep();
          return;
        }

        if (dir !== wheelDir && absX >= WHEEL_THRESHOLD * 2) {
          triggerWheelStep();
          return;
        }

        if (now < wheelRampUntil) {
          if (absX > wheelPrevAbs) wheelPrevAbs = absX;
          return;
        }

        if (absX < wheelPrevAbs * 0.85) {
          wheelDecaying = true;
          wheelMinAfterDecay = Math.min(wheelMinAfterDecay, absX);
          wheelPrevAbs = absX;
          return;
        }

        if (wheelDecaying && absX >= WHEEL_SPIKE_MIN && absX > wheelMinAfterDecay * 1.45) {
          triggerWheelStep();
          return;
        }

        wheelPrevAbs = absX;
      },
      { passive: false, signal },
    );

    root.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          pauseForVisitor();
          stepBy(1);
          kick();
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          pauseForVisitor();
          stepBy(-1);
          kick();
        }
      },
      { signal },
    );

    root.addEventListener('mouseenter', () => ((hovering = true), kick()), { signal });
    root.addEventListener('mouseleave', () => ((hovering = false), kick()), { signal });
    root.addEventListener('focusout', () => requestAnimationFrame(kick), { signal });
    root.addEventListener('focusin', kick, { signal });
    document.addEventListener('visibilitychange', kick, { signal });
    reduced.addEventListener('change', kick, { signal });

    const seen = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(entry?.isIntersecting);
        kick();
      },
      { threshold: 0.5 },
    );
    seen.observe(viewport);

    const resized = new ResizeObserver(() => {
      build();
      kick();
    });
    resized.observe(viewport);

    signal.addEventListener('abort', () => {
      bound.delete(root);
      window.clearTimeout(timer);
      window.clearTimeout(wheelIdleTimer);
      seen.disconnect();
      resized.disconnect();
    });

    build();
  }
}
