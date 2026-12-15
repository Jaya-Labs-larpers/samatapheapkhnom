import { whenSettled } from './lazy';
import type { MapRenderer } from './map-gl';
import { parseLine, scrubProgress } from './scrub';

/**
 * The homepage map flies from Cambodia to Phnom Penh to the SKO office as the
 * visitor scrolls through its pinned section ([data-zoom-track], read with
 * data-scrub-start / data-scrub-end). [data-map-zoom] holds the media
 * query under which this runs and data-src the layered map (public/maps/
 * sko-zoom.svg, which carries the office and Phnom Penh as data-sko / data-pp
 * in its own units). Its layers (z-base, z-pp, z-city, z-street) are drawn
 * with WebGL (~/lib/map-gl) and crossfade by zoom depth; each frame the GPU
 * redraws the vector map under the new camera, so the zoom stays sharp and
 * smooth on any device and never waits on rasterizing. Without WebGL the
 * static map stays and the office card is shown on it.
 *
 * The label, pin and card are HTML on top, faded in through --city, --osm,
 * --pin and --street on the stage. The opening frame is wherever CSS lays out
 * the static map; --anchor-x / --anchor-y (shares of the window) place the
 * office, and --min-city-k / --min-street-k (pixels per map unit) keep street
 * names legible on narrow screens.
 *
 * While the map holds the window, the site header is pushed off the top by the
 * map's top edge (--hdr-tuck, 0 to 1, on the header) and slides back as the
 * map's bottom edge leaves. --map-exit (0 to 1) fades the map's foot into the
 * page only once the map is on its way out.
 */

/** Scroll progress at which each move starts and ends. */
const TO_CITY = [0.08, 0.38] as const;
const TO_STREET = [0.5, 0.8] as const;
/** Map units across the whole window at the city and street stops. */
const CITY_SPAN = 70;
const STREET_SPAN = 3.6;
/** Pixels of scrolling over which the map's foot fades in as it leaves. */
const EXIT_RAMP = 120;
const MAP = { width: 1000, height: 896 };
const DEFAULT_SKO: [number, number] = [485.2968, 581.3227];
const FALLBACK_CITY_SCALE = 2.6;
const FALLBACK_STREET_SCALE = 4.8;
const LAYERS = ['base', 'pp', 'city', 'street'] as const;
type LayerName = (typeof LAYERS)[number];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const between = (v: number, from: number, to: number) => smooth((v - from) / (to - from));

interface Frame {
  width: number;
  height: number;
  headerHeight: number;
  /** Opening frame: pixels per map unit, and the map point at the window's top-left. */
  k0: number;
  x0: number;
  y0: number;
  stillCenterX: number;
  stillCenterY: number;
  anchorX: number;
  anchorY: number;
  kCity: number;
  kStreet: number;
}

/** Opacity of each layer at a zoom depth (0 at the opening frame, 1 at the street stop). */
function opacity(name: LayerName, depth: number, cityDepth: number): number {
  switch (name) {
    case 'base':
      return 1 - between(depth, 0.6 * cityDepth, cityDepth);
    case 'pp':
      return 1 - between(depth, 0.5 * cityDepth, 0.9 * cityDepth);
    case 'city':
      return between(depth, 0.4 * cityDepth, 0.85 * cityDepth);
    case 'street':
      return between(depth, cityDepth + 0.35 * (1 - cityDepth), cityDepth + 0.8 * (1 - cityDepth));
  }
}

export function initMapZoom(signal?: AbortSignal): void {
  const box = document.querySelector<HTMLElement>('[data-map-zoom]');
  const track = box?.closest<HTMLElement>('[data-zoom-track]');
  const src = box?.dataset.src;
  if (!box || !track || !src) return;
  // The fades go on the stage, so the heading and office card see them too.
  const host = box.closest<HTMLElement>('.proof__stage') ?? box.parentElement ?? box;
  const header = document.querySelector<HTMLElement>('[data-header]');
  const query = window.matchMedia(box.dataset.mapZoom ?? 'not all');
  const cssOnly = window.matchMedia('(pointer: coarse), (max-width: 63.99rem)');
  const start = parseLine(track.dataset.scrubStart, ['top', 0] as const);
  const end = parseLine(track.dataset.scrubEnd, ['bottom', 1] as const);
  // Low-end devices (set in BaseLayout's head) draw at one pixel per CSS pixel.
  const lite = document.documentElement.hasAttribute('data-lite');

  let renderer: MapRenderer | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let geometry: Frame | null = null;
  let sko: [number, number] = [...DEFAULT_SKO];
  let loading = false;
  let failed = false;
  let lostCount = 0;
  let raf = 0;
  let drawn = '';
  let fallbackTransform = '';
  let warmed = false;
  let wasActive = false;
  const stillImg = box.querySelector<HTMLImageElement>('img');
  const written = new Map<string, string>();
  // Every write to the stage restyles all of it, so unchanged values are skipped.
  const setVar = (name: string, value: string) => {
    if (written.get(name) === value) return;
    written.set(name, value);
    host.style.setProperty(name, value);
  };
  const ratio = () => Math.min(window.devicePixelRatio || 1, lite ? 1 : 2);

  const clearFallback = () => {
    delete box.dataset.fallback;
    if (stillImg && fallbackTransform) {
      stillImg.style.transform = '';
      fallbackTransform = '';
    }
  };

  const dropCanvas = () => {
    delete box.dataset.ready;
    renderer?.destroy();
    canvas?.remove();
    renderer = null;
    canvas = null;
    geometry = null;
    drawn = '';
    warmed = false;
  };

  const giveUp = () => {
    dropCanvas();
    failed = true;
    schedule();
  };

  const handleContextLost = () => {
    dropCanvas();
    lostCount += 1;
    if (lostCount > 1) {
      giveUp();
      return;
    }
    if (!document.hidden && query.matches && !signal?.aborted) void load();
  };

  const load = async () => {
    if (renderer || loading || failed || cssOnly.matches) return;
    loading = true;
    try {
      const response = await fetch(src);
      if (!response.ok) return;
      const parsed = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
      const root = parsed.documentElement;
      if (!(root instanceof SVGSVGElement) || signal?.aborted) return;
      const [x, y] = (root.getAttribute('data-sko') ?? '').split(' ').map(Number);
      sko = [Number.isFinite(x) ? x! : DEFAULT_SKO[0], Number.isFinite(y) ? y! : DEFAULT_SKO[1]];
      const surface = document.createElement('canvas');
      surface.className = 'map-zoom__gl';
      surface.setAttribute('aria-hidden', 'true');
      const { createMapRenderer } = await import('./map-gl');
      const made = await createMapRenderer(surface, root, LAYERS, sko, {
        antialias: !lite,
        lite,
        onLost: handleContextLost,
      });
      if (signal?.aborted) {
        made?.destroy();
        return;
      }
      if (!made) {
        giveUp();
        return;
      }
      renderer = made;
      canvas = surface;
      box.prepend(surface);
      geometry = null;
      warmed = false;
      schedule();
      const streetK = Math.max(
        window.innerWidth / STREET_SPAN,
        Number.parseFloat(getComputedStyle(box).getPropertyValue('--min-street-k')) || 0,
      );
      void made.labels(streetK * ratio()).then(() => {
        if (renderer !== made || signal?.aborted) return;
        warmed = false;
        drawn = '';
        schedule();
      });
    } catch {
      giveUp();
    } finally {
      loading = false;
    }
  };

  // Read once per resize, never per frame: the static map's box is the opening frame.
  const measure = () => {
    geometry = null;
    const width = box.clientWidth;
    const height = box.clientHeight;
    if (!width || !height || !stillImg) return;
    if (fallbackTransform) stillImg.style.transform = '';
    const still = stillImg.getBoundingClientRect();
    if (fallbackTransform) stillImg.style.transform = fallbackTransform;
    if (!still.width) return;
    const outer = box.getBoundingClientRect();
    const css = getComputedStyle(box);
    const read = (name: string, fallback: number) => {
      const value = Number.parseFloat(css.getPropertyValue(name));
      return Number.isFinite(value) ? value : fallback;
    };
    const k0 = still.width / MAP.width;
    geometry = {
      width,
      height,
      headerHeight: header?.offsetHeight ?? 0,
      k0,
      x0: (outer.left - still.left) / k0,
      y0: (outer.top - still.top) / k0,
      stillCenterX: still.left - outer.left + still.width / 2,
      stillCenterY: still.top - outer.top + still.height / 2,
      anchorX: read('--anchor-x', 0.68) * width,
      anchorY: read('--anchor-y', 0.5) * height,
      kCity: Math.max(width / CITY_SPAN, read('--min-city-k', 0)),
      kStreet: Math.max(width / STREET_SPAN, read('--min-street-k', 0)),
    };
    renderer?.resize(width, height, ratio());
    drawn = '';
  };

  const update = () => {
    raf = 0;
    const active = query.matches;
    if (!active) {
      if (wasActive) {
        wasActive = false;
        header?.style.removeProperty('--hdr-tuck');
        header?.removeAttribute('data-tucked');
        setVar('--map-exit', '0.000');
        setVar('--where-y', '0.00%');
        host.removeAttribute('data-office');
        clearFallback();
      }
      return;
    }
    wasActive = true;
    // Reads first, then writes, so a frame never forces a layout.
    if (!geometry) measure();
    const viewport = window.innerHeight;
    const hostTop = host.getBoundingClientRect().top;
    const boxHeight = geometry?.height ?? box.offsetHeight;
    const tall = geometry?.headerHeight ?? header?.offsetHeight ?? 0;
    const trackBox = track.getBoundingClientRect();

    let hidden = 0;
    if (tall) hidden = clamp(Math.min(tall - hostTop, hostTop + boxHeight) / tall);
    const exit = clamp((viewport - hostTop - boxHeight) / EXIT_RAMP);
    const enter = between(viewport - hostTop, viewport * 0.35, viewport * 0.92);
    const leave = between(viewport - hostTop - boxHeight, 0, 180);
    const whereY = (1 - enter) * 115 - leave * 115;

    if (header) {
      const value = hidden.toFixed(3);
      if (header.style.getPropertyValue('--hdr-tuck') !== value)
        header.style.setProperty('--hdr-tuck', value);
      header.toggleAttribute('data-tucked', hidden > 0.98);
    }
    setVar('--map-exit', exit.toFixed(3));
    setVar('--where-y', `${whereY.toFixed(2)}%`);

    if (!geometry) return;
    const { k0, x0, y0, stillCenterX, stillCenterY, anchorX, anchorY, kCity, kStreet } = geometry;
    const progress = scrubProgress(trackBox, viewport, start, end);
    const toCity = between(progress, ...TO_CITY);
    const toStreet = between(progress, ...TO_STREET);
    const logK =
      Math.log(k0) +
      toCity * (Math.log(kCity) - Math.log(k0)) +
      toStreet * (Math.log(kStreet) - Math.log(kCity));
    const k = Math.exp(logK);
    const startX = (sko[0] - x0) * k0;
    const startY = (sko[1] - y0) * k0;
    const screenX = startX + (anchorX - startX) * toCity;
    const screenY = startY + (anchorY - startY) * toCity;
    const span = Math.log(kStreet) - Math.log(k0);
    const depth = (logK - Math.log(k0)) / span;
    const cityDepth = (Math.log(kCity) - Math.log(k0)) / span;

    const fades: Record<string, number> = {};
    for (const name of LAYERS) fades[name] = opacity(name, depth, cityDepth);
    if (renderer) {
      const dpr = ratio();
      const view = { k: k * dpr, x: sko[0] - screenX / k, y: sko[1] - screenY / k };
      if (!warmed) {
        warmed = true;
        if (!lite) renderer.warm(view);
        drawn = '';
      }
      // Off screen, the map is neither drawn nor its labels faded.
      if (hostTop > viewport || hostTop + boxHeight < 0) return;
      const key = `${view.k} ${view.x} ${view.y} ${LAYERS.map((n) => fades[n]).join(' ')}`;
      if (key !== drawn) {
        drawn = key;
        renderer.draw(view, fades);
        if (!('ready' in box.dataset)) {
          box.dataset.ready = '';
          clearFallback();
        }
      }
    } else {
      if (hostTop > viewport || hostTop + boxHeight < 0) return;
      if (stillImg) {
        const scale = Math.exp(
          toCity * Math.log(FALLBACK_CITY_SCALE) +
            toStreet * Math.log(FALLBACK_STREET_SCALE / FALLBACK_CITY_SCALE),
        );
        const dx = (sko[0] - MAP.width / 2) * k0;
        const dy = (sko[1] - MAP.height / 2) * k0;
        const tx = screenX - (stillCenterX + dx * scale);
        const ty = screenY - (stillCenterY + dy * scale);
        const nextTransform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        if (nextTransform !== fallbackTransform) {
          fallbackTransform = nextTransform;
          if (!('fallback' in box.dataset)) box.dataset.fallback = '';
          stillImg.style.transform = nextTransform;
        }
      }
    }

    const label =
      between(depth, 0.85 * cityDepth, cityDepth) *
      (1 - between(depth, cityDepth + 0.1, cityDepth + 0.35));
    setVar('--city', label.toFixed(3));
    setVar('--osm', (renderer ? (fades.city ?? 0) : 0).toFixed(3));
    setVar('--pin', between(progress, TO_CITY[1] - 0.04, TO_CITY[1]).toFixed(3));
    setVar('--street', between(progress, TO_STREET[1] - 0.06, TO_STREET[1]).toFixed(3));
    host.toggleAttribute('data-office', progress >= TO_STREET[1] - 0.06);
  };

  function schedule() {
    if (!query.matches && !wasActive) return;
    if (!raf) raf = requestAnimationFrame(update);
  }

  const near = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting) && query.matches) void load();
    },
    { rootMargin: '100% 0px' },
  );
  near.observe(track);
  signal?.addEventListener('abort', () => near.disconnect());
  // Building the map takes a slow phone a moment, so it happens once the page
  // has settled rather than mid-scroll; on Save-Data it waits until near.
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (!connection?.saveData)
    whenSettled(() => {
      if (query.matches && !signal?.aborted) void load();
    });

  const resized = new ResizeObserver(() => {
    geometry = null;
    schedule();
  });
  resized.observe(box);
  if (stillImg) {
    resized.observe(stillImg);
    stillImg.addEventListener(
      'load',
      () => {
        geometry = null;
        schedule();
      },
      { signal },
    );
  }
  const recover = () => {
    if (document.hidden || signal?.aborted) return;
    geometry = null;
    drawn = '';
    if (!renderer && !failed && query.matches) void load();
    schedule();
  };
  document.addEventListener('visibilitychange', recover, { signal });
  window.addEventListener(
    'pageshow',
    (event) => {
      if (event.persisted) recover();
    },
    { signal },
  );
  signal?.addEventListener('abort', () => {
    resized.disconnect();
    cancelAnimationFrame(raf);
    clearFallback();
    dropCanvas();
    header?.style.removeProperty('--hdr-tuck');
    header?.removeAttribute('data-tucked');
  });
  schedule();

  window.addEventListener('scroll', schedule, { passive: true, signal });
  const onViewportMode = () => {
    if ((!query.matches || cssOnly.matches) && renderer) dropCanvas();
    else if (query.matches && !cssOnly.matches) void load();
    geometry = null;
    schedule();
  };
  query.addEventListener('change', onViewportMode, { signal });
  cssOnly.addEventListener('change', onViewportMode, { signal });
}
