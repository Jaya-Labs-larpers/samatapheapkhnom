/**
 * Draws the layered zoom map (public/maps/sko-zoom.svg) with WebGL, so every
 * frame of the zoom is the vector map itself, redrawn by the GPU under one
 * transform: no bitmap is ever rasterized or scaled while scrolling.
 *
 * Only what the map uses is read: paths made of M/L/H/V/Z (absolute or
 * relative), rect and circle; fill, stroke, stroke-width, vector-effect
 * (non-scaling-stroke), opacity and a group clip-path. Fills follow SVG's
 * nonzero rule through the stencil buffer; strokes are quads with round joins
 * and caps. Text (street names on their paths, route shields) is rasterized
 * once from SVG into a texture atlas and drawn as quads.
 */

type RGBA = readonly [number, number, number, number];
type Box = [number, number, number, number];

export interface MapView {
  /** Device pixels per map unit. */
  k: number;
  /** The map point at the canvas's top-left. */
  x: number;
  y: number;
}

export interface MapRenderer {
  readonly layers: readonly string[];
  resize(width: number, height: number, dpr: number): void;
  /** Draws the map; opacity per layer name, layers at 0 are skipped. */
  draw(view: MapView, opacity: Readonly<Record<string, number>>): void;
  /**
   * Draws every kind of pass once, whole and fading, so the GPU compiles its
   * pipelines now rather than on the frame a pass is first needed.
   */
  warm(view: MapView): void;
  /** Rasterizes the labels; resolves once they are drawn with the map. */
  labels(scale: number): Promise<void>;
  destroy(): void;
}

interface Inherited {
  fill: RGBA | null;
  stroke: RGBA | null;
  width: number;
  clipped: boolean;
  text: Record<string, string>;
}

type Item =
  | { kind: 'fill'; color: RGBA; first: number; count: number; cover: number; box: Box }
  | {
      kind: 'stroke';
      color: RGBA;
      width: number;
      screen: boolean;
      clipped: boolean;
      seg: [number, number];
      disc: [number, number];
    }
  | { kind: 'clip'; first: number; count: number; cover: number }
  | { kind: 'unclip' }
  | { kind: 'label'; index: number };

interface Layer {
  name: string;
  items: Item[];
  /** Soft edge, as an ellipse in map units: centre x, y and radii. */
  fade: [number, number, number, number] | null;
}

interface Label {
  markup: string;
  box: Box;
  fontSize: number;
  /** Quad in the sprite buffer, once the atlas is drawn. */
  first: number;
}

const TEXT_ATTRS = [
  'fill',
  'stroke',
  'stroke-width',
  'font-family',
  'font-size',
  'font-weight',
  'text-anchor',
  'paint-order',
] as const;
const TOKENS = /[MmLlHhVvZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
const CIRCLE_STEPS = 64;
/** Largest font, in device pixels, a label is rasterized at. */
const LABEL_FONT_PX = 64;
const ATLAS_WIDTH = 2048;
/** Work done before the main thread is handed back while building. */
const SLICE_MS = 8;

class Floats {
  data = new Float32Array(4096);
  length = 0;
  reserve(n: number) {
    if (this.length + n <= this.data.length) return;
    let size = this.data.length * 2;
    while (size < this.length + n) size *= 2;
    const next = new Float32Array(size);
    next.set(this.data.subarray(0, this.length));
    this.data = next;
  }
  push(...values: number[]) {
    this.reserve(values.length);
    for (const v of values) this.data[this.length++] = v;
  }
  view() {
    return this.data.subarray(0, this.length);
  }
}

function parseColor(value: string | null, alpha: number): RGBA | null | undefined {
  if (value === null) return undefined;
  const v = value.trim().toLowerCase();
  if (v === 'none' || v === 'transparent') return null;
  let hex = v.startsWith('#') ? v.slice(1) : v === 'white' ? 'fff' : '000';
  if (hex.length === 3)
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('');
  const n = Number.parseInt(hex.slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, alpha];
}

const premultiply = (c: RGBA, opacity: number): RGBA => {
  const a = c[3] * opacity;
  return [c[0] * a, c[1] * a, c[2] * a, a];
};

/** Subpaths of a path, as flat x, y lists relative to the origin. */
function parsePath(d: string, ox: number, oy: number): { pts: number[]; closed: boolean }[] {
  const out: { pts: number[]; closed: boolean }[] = [];
  const tokens = d.match(TOKENS) ?? [];
  let cmd = '';
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let current: { pts: number[]; closed: boolean } | null = null;
  const add = () => {
    if (!current) {
      current = { pts: [sx - ox, sy - oy], closed: false };
      out.push(current);
      if (x === sx && y === sy) return;
    }
    current.pts.push(x - ox, y - oy);
  };
  let i = 0;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    const t = tokens[i]!;
    if (/[a-z]/i.test(t)) {
      cmd = t;
      i++;
      if (cmd === 'z' || cmd === 'Z') {
        if (current) current.closed = true;
        current = null;
        x = sx;
        y = sy;
      }
      continue;
    }
    switch (cmd) {
      case 'M':
      case 'm':
        x = cmd === 'M' ? num() : x + num();
        y = cmd === 'M' ? num() : y + num();
        sx = x;
        sy = y;
        current = { pts: [x - ox, y - oy], closed: false };
        out.push(current);
        cmd = cmd === 'M' ? 'L' : 'l';
        break;
      case 'L':
        x = num();
        y = num();
        add();
        break;
      case 'l':
        x += num();
        y += num();
        add();
        break;
      case 'H':
        x = num();
        add();
        break;
      case 'h':
        x += num();
        add();
        break;
      case 'V':
        y = num();
        add();
        break;
      case 'v':
        y += num();
        add();
        break;
      default:
        i++;
    }
  }
  return out;
}

function pathBox(d: string): Box | null {
  const subpaths = parsePath(d, 0, 0);
  let box: Box | null = null;
  for (const { pts } of subpaths)
    for (let i = 0; i < pts.length; i += 2) box = grow(box, pts[i]!, pts[i + 1]!);
  return box;
}

const grow = (box: Box | null, x: number, y: number): Box =>
  box
    ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)]
    : [x, y, x, y];

const pad = (box: Box, by: number): Box => [box[0] - by, box[1] - by, box[2] + by, box[3] + by];

const VS_FILL = `
precision highp float;
attribute vec2 a_pos;
uniform float u_k; uniform vec2 u_off; uniform vec2 u_size; uniform vec4 u_fade;
varying vec2 v_q;
void main() {
  vec2 p = a_pos * u_k + u_off;
  v_q = (a_pos - u_fade.xy) / u_fade.zw;
  gl_Position = vec4(p.x / u_size.x * 2.0 - 1.0, 1.0 - p.y / u_size.y * 2.0, 0.0, 1.0);
}`;

const VS_STROKE = `
precision highp float;
attribute vec2 a_a; attribute vec2 a_b; attribute vec2 a_st;
uniform float u_k; uniform vec2 u_off; uniform vec2 u_size; uniform vec4 u_fade; uniform float u_half;
varying vec2 v_q; varying float v_d;
void main() {
  vec2 pa = a_a * u_k + u_off;
  vec2 pb = a_b * u_k + u_off;
  vec2 dir = pb - pa;
  float len = length(dir);
  vec2 n = len > 1e-6 ? vec2(-dir.y, dir.x) / len : vec2(0.0);
  float h = u_half + 1.0;
  vec2 p = mix(pa, pb, a_st.y) + n * a_st.x * h;
  v_d = a_st.x * h;
  v_q = ((p - u_off) / u_k - u_fade.xy) / u_fade.zw;
  gl_Position = vec4(p.x / u_size.x * 2.0 - 1.0, 1.0 - p.y / u_size.y * 2.0, 0.0, 1.0);
}`;

const VS_DISC = `
precision highp float;
attribute vec2 a_c; attribute vec2 a_o;
uniform float u_k; uniform vec2 u_off; uniform vec2 u_size; uniform vec4 u_fade; uniform float u_half;
varying vec2 v_q; varying vec2 v_o;
void main() {
  float h = u_half + 1.0;
  vec2 p = a_c * u_k + u_off + a_o * h;
  v_o = a_o * h;
  v_q = ((p - u_off) / u_k - u_fade.xy) / u_fade.zw;
  gl_Position = vec4(p.x / u_size.x * 2.0 - 1.0, 1.0 - p.y / u_size.y * 2.0, 0.0, 1.0);
}`;

const VS_SPRITE = `
precision highp float;
attribute vec2 a_pos; attribute vec2 a_uv;
uniform float u_k; uniform vec2 u_off; uniform vec2 u_size; uniform vec4 u_fade;
varying vec2 v_q; varying vec2 v_uv;
void main() {
  vec2 p = a_pos * u_k + u_off;
  v_q = (a_pos - u_fade.xy) / u_fade.zw;
  v_uv = a_uv;
  gl_Position = vec4(p.x / u_size.x * 2.0 - 1.0, 1.0 - p.y / u_size.y * 2.0, 0.0, 1.0);
}`;

const VS_SCREEN = `
precision highp float;
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FS_HEAD = `
precision mediump float;
uniform float u_fadeOn;
varying vec2 v_q;
float edge() {
  if (u_fadeOn < 0.5) return 1.0;
  return 1.0 - clamp((length(v_q) - 0.72) / 0.28, 0.0, 1.0);
}`;

const FS_FILL = `${FS_HEAD}
uniform vec4 u_color;
void main() { gl_FragColor = u_color * edge(); }`;

const FS_STROKE = `${FS_HEAD}
uniform vec4 u_color; uniform float u_radius; uniform float u_cover;
varying float v_d;
void main() {
  float a = clamp(u_radius + 0.5 - abs(v_d), 0.0, 1.0) * u_cover;
  gl_FragColor = u_color * a * edge();
}`;

const FS_DISC = `${FS_HEAD}
uniform vec4 u_color; uniform float u_radius; uniform float u_cover;
varying vec2 v_o;
void main() {
  float a = clamp(u_radius + 0.5 - length(v_o), 0.0, 1.0) * u_cover;
  gl_FragColor = u_color * a * edge();
}`;

const FS_SPRITE = `${FS_HEAD}
uniform sampler2D u_tex;
varying vec2 v_uv;
void main() { gl_FragColor = texture2D(u_tex, v_uv) * edge(); }`;

const FS_SCREEN = `
precision mediump float;
uniform sampler2D u_tex; uniform float u_alpha;
varying vec2 v_uv;
void main() { gl_FragColor = texture2D(u_tex, v_uv) * u_alpha; }`;

const slice = () => new Promise<void>((resolve) => setTimeout(resolve));

/** Reads the layers of the map and builds their geometry, yielding between slices. */
async function build(root: SVGSVGElement, names: readonly string[], ox: number, oy: number) {
  const fills = new Floats();
  const covers = new Floats();
  const segs = new Floats();
  const discs = new Floats();
  const labels: Label[] = [];
  const layers: Layer[] = [];
  let started = performance.now();
  const breathe = async () => {
    if (performance.now() - started < SLICE_MS) return;
    await slice();
    started = performance.now();
  };

  /** Fan triangles for the stencil pass; the cover quad goes in covers, 6 vertices. */
  const fillShape = (subpaths: { pts: number[] }[]) => {
    const first = fills.length / 2;
    let box: Box | null = null;
    for (const { pts } of subpaths) {
      const n = pts.length / 2;
      for (let i = 0; i < pts.length; i += 2) box = grow(box, pts[i]!, pts[i + 1]!);
      if (n < 3) continue;
      fills.reserve((n - 2) * 6);
      for (let i = 1; i < n - 1; i++)
        fills.push(
          pts[0]!,
          pts[1]!,
          pts[i * 2]!,
          pts[i * 2 + 1]!,
          pts[i * 2 + 2]!,
          pts[i * 2 + 3]!,
        );
    }
    return { first, count: fills.length / 2 - first, box };
  };
  const coverQuad = (box: Box) => {
    const [x0, y0, x1, y1] = pad(box, 1e-3);
    const at = covers.length / 2;
    covers.push(x0, y0, x1, y0, x0, y1, x0, y1, x1, y0, x1, y1);
    return at;
  };

  const strokeShape = (subpaths: { pts: number[]; closed: boolean }[]) => {
    const seg0 = segs.length / 6;
    const disc0 = discs.length / 4;
    for (const { pts, closed } of subpaths) {
      const n = pts.length / 2;
      const ends = closed && n > 2 ? n : n - 1;
      segs.reserve(ends * 36);
      for (let i = 0; i < ends; i++) {
        const ax = pts[i * 2]!;
        const ay = pts[i * 2 + 1]!;
        const bx = pts[((i + 1) % n) * 2]!;
        const by = pts[((i + 1) % n) * 2 + 1]!;
        if (ax === bx && ay === by) continue;
        segs.push(ax, ay, bx, by, -1, 0, ax, ay, bx, by, 1, 0, ax, ay, bx, by, -1, 1);
        segs.push(ax, ay, bx, by, -1, 1, ax, ay, bx, by, 1, 0, ax, ay, bx, by, 1, 1);
      }
      discs.reserve(n * 24);
      for (let i = 0; i < n; i++) {
        const cx = pts[i * 2]!;
        const cy = pts[i * 2 + 1]!;
        discs.push(cx, cy, -1, -1, cx, cy, 1, -1, cx, cy, -1, 1);
        discs.push(cx, cy, -1, 1, cx, cy, 1, -1, cx, cy, 1, 1);
      }
    }
    return {
      seg: [seg0, segs.length / 6 - seg0] as [number, number],
      disc: [disc0, discs.length / 4 - disc0] as [number, number],
    };
  };

  for (const name of names) {
    const group = root.querySelector(`:scope > .z-${name}`);
    if (!group) continue;
    const items: Item[] = [];
    const defs = [...group.querySelectorAll(':scope > defs')]
      .map((el) => new XMLSerializer().serializeToString(el))
      .join('');
    const edge = group.getAttribute('data-fade')?.split(' ').map(Number);
    const layer: Layer = {
      name,
      items,
      fade:
        edge?.length === 4
          ? [edge[0]! + edge[2]! / 2 - ox, edge[1]! + edge[3]! / 2 - oy, edge[2]! / 2, edge[3]! / 2]
          : null,
    };

    const shapesOf = (el: Element): { pts: number[]; closed: boolean }[] => {
      const num = (name: string) => Number(el.getAttribute(name) ?? 0);
      if (el.tagName === 'path') return parsePath(el.getAttribute('d') ?? '', ox, oy);
      if (el.tagName === 'rect') {
        const [x, y, w, h] = [num('x') - ox, num('y') - oy, num('width'), num('height')];
        return [{ pts: [x, y, x + w, y, x + w, y + h, x, y + h], closed: true }];
      }
      if (el.tagName === 'circle') {
        const [cx, cy, r] = [num('cx') - ox, num('cy') - oy, num('r')];
        const pts: number[] = [];
        for (let i = 0; i < CIRCLE_STEPS; i++) {
          const a = (i / CIRCLE_STEPS) * Math.PI * 2;
          pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        return [{ pts, closed: true }];
      }
      return [];
    };

    const addLabel = (el: Element, style: Inherited, box: Box) => {
      const attrs = Object.entries(style.text)
        .map(([k, v]) => `${k}="${v.replace(/"/g, '&quot;')}"`)
        .join(' ');
      const index = labels.length;
      labels.push({
        markup: `${defs}<g ${attrs}>${new XMLSerializer().serializeToString(el)}</g>`,
        box,
        fontSize: Number.parseFloat(style.text['font-size'] ?? '1') || 1,
        first: -1,
      });
      items.push({ kind: 'label', index });
    };

    const pushStroke = (shape: { pts: number[]; closed: boolean }[], el: Element, s: Inherited) => {
      if (!s.stroke) return;
      const screen = el.getAttribute('vector-effect') === 'non-scaling-stroke';
      const opacity = Number(el.getAttribute('opacity') ?? 1);
      const color = premultiply(s.stroke, opacity);
      const { seg, disc } = strokeShape(shape);
      const last = items[items.length - 1];
      if (
        last?.kind === 'stroke' &&
        last.width === s.width &&
        last.screen === screen &&
        last.clipped === s.clipped &&
        last.color.every((c, i) => c === color[i]) &&
        last.seg[0] + last.seg[1] === seg[0] &&
        last.disc[0] + last.disc[1] === disc[0]
      ) {
        last.seg[1] += seg[1];
        last.disc[1] += disc[1];
        return;
      }
      items.push({ kind: 'stroke', color, width: s.width, screen, clipped: s.clipped, seg, disc });
    };

    const pushFill = (shape: { pts: number[] }[], el: Element, s: Inherited) => {
      if (!s.fill) return;
      const opacity = Number(el.getAttribute('opacity') ?? 1);
      const color = premultiply(s.fill, opacity);
      const { first, count, box } = fillShape(shape);
      if (!box || !count) return;
      const last = items[items.length - 1];
      if (
        last?.kind === 'fill' &&
        last.color.every((c, i) => c === color[i]) &&
        last.first + last.count === first &&
        last.cover * 2 + 12 === covers.length
      ) {
        // Same paint straight after: one nonzero shape, as before the map's paths were tiled.
        last.count += count;
        last.box = [
          Math.min(last.box[0], box[0]),
          Math.min(last.box[1], box[1]),
          Math.max(last.box[2], box[2]),
          Math.max(last.box[3], box[3]),
        ];
        covers.length -= 12;
        coverQuad(last.box);
        return;
      }
      items.push({ kind: 'fill', color, first, count, cover: coverQuad(box), box });
    };

    const walk = async (el: Element, inherited: Inherited) => {
      const tag = el.tagName;
      if (tag === 'defs' || tag === 'clipPath') return;
      const fill = parseColor(el.getAttribute('fill'), 1);
      const stroke = parseColor(el.getAttribute('stroke'), 1);
      const width = el.getAttribute('stroke-width');
      const text = { ...inherited.text };
      for (const name of TEXT_ATTRS) {
        const value = el.getAttribute(name);
        if (value !== null) text[name] = value;
      }
      const s: Inherited = {
        fill: fill === undefined ? inherited.fill : fill,
        stroke: stroke === undefined ? inherited.stroke : stroke,
        width: width === null ? inherited.width : Number(width),
        clipped: inherited.clipped,
        text,
      };

      if (tag === 'text') {
        const ref = el.querySelector('textPath')?.getAttribute('href')?.slice(1);
        const path = ref ? group.querySelector(`[id="${ref}"]`)?.getAttribute('d') : null;
        const box = path ? pathBox(path) : null;
        const size = Number.parseFloat(text['font-size'] ?? '1') || 1;
        if (box) addLabel(el, s, pad(box, size * 1.2));
        return;
      }
      const translate = /^translate\(\s*([-\d.e]+)[\s,]+([-\d.e]+)\s*\)$/.exec(
        el.getAttribute('transform') ?? '',
      );
      if (tag === 'g' && translate && el.querySelector('text')) {
        const [x, y] = [Number(translate[1]), Number(translate[2])];
        const r = Math.max(
          Number(el.querySelector('circle')?.getAttribute('r') ?? 0),
          Number.parseFloat(text['font-size'] ?? '1') || 1,
        );
        addLabel(el, s, pad([x, y, x, y], r * 1.4));
        return;
      }

      if (tag === 'g') {
        const clip = /url\(#([^)]+)\)/.exec(el.getAttribute('clip-path') ?? '')?.[1];
        const clipEl = clip ? group.querySelector(`[id="${clip}"]`) : null;
        if (clipEl) {
          const shape = [...clipEl.children].flatMap(shapesOf);
          const { first, count, box } = fillShape(shape);
          if (box) items.push({ kind: 'clip', first, count, cover: coverQuad(box) });
          s.clipped = true;
        }
        for (const child of el.children) await walk(child, s);
        if (clipEl) items.push({ kind: 'unclip' });
        return;
      }
      const shape = shapesOf(el);
      if (!shape.length) return;
      pushFill(shape, el, s);
      pushStroke(shape, el, s);
      await breathe();
    };

    group.removeAttribute('opacity');
    await walk(group, {
      fill: [0, 0, 0, 1],
      stroke: null,
      width: 1,
      clipped: false,
      text: {},
    });
    layers.push(layer);
  }
  return { fills, covers, segs, discs, labels, layers };
}

function compile(gl: WebGLRenderingContext, vs: string, fs: string, attributes: string[]) {
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
    gl.attachShader(program, shader);
  }
  attributes.forEach((name, i) => gl.bindAttribLocation(program, i, name));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? 'program');
  const uniforms = new Map<string, WebGLUniformLocation | null>();
  const u = (name: string) => {
    if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program, name));
    return uniforms.get(name) ?? null;
  };
  return { program, u, attributes: attributes.length };
}

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });

/** Null when WebGL is unavailable; the caller keeps the still map. */
export async function createMapRenderer(
  canvas: HTMLCanvasElement,
  root: SVGSVGElement,
  layerNames: readonly string[],
  origin: readonly [number, number],
  options: { antialias: boolean; lite?: boolean; onLost?: () => void },
): Promise<MapRenderer | null> {
  const gl = canvas.getContext('webgl', {
    antialias: options.antialias,
    stencil: true,
    alpha: true,
    premultipliedAlpha: true,
    powerPreference: 'default',
  });
  if (!gl) return null;
  // Nonzero fills, clip bit (0x80) and stroke once-bit (0x40) require an 8-bit stencil buffer.
  if (!gl.getContextAttributes()?.stencil || gl.getParameter(gl.STENCIL_BITS) < 8) return null;
  const [ox, oy] = origin;
  const geo = await build(root, layerNames, ox, oy);

  let fill: ReturnType<typeof compile>;
  let stroke: ReturnType<typeof compile>;
  let disc: ReturnType<typeof compile>;
  let sprite: ReturnType<typeof compile>;
  let screen: ReturnType<typeof compile>;
  try {
    fill = compile(gl, VS_FILL, FS_FILL, ['a_pos']);
    stroke = compile(gl, VS_STROKE, FS_STROKE, ['a_a', 'a_b', 'a_st']);
    disc = compile(gl, VS_DISC, FS_DISC, ['a_c', 'a_o']);
    sprite = compile(gl, VS_SPRITE, FS_SPRITE, ['a_pos', 'a_uv']);
    screen = compile(gl, VS_SCREEN, FS_SCREEN, ['a_pos']);
  } catch {
    return null;
  }

  const upload = (data: Float32Array) => {
    const buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  };
  const fillBuf = upload(geo.fills.view());
  const coverBuf = upload(geo.covers.view());
  const segBuf = upload(geo.segs.view());
  const discBuf = upload(geo.discs.view());
  const quadBuf = upload(new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]));
  let spriteBuf: WebGLBuffer | null = null;
  let atlas: WebGLTexture | null = null;

  let width = 1;
  let height = 1;
  let target: { fb: WebGLFramebuffer; tex: WebGLTexture; rb: WebGLRenderbuffer } | null = null;
  let offscreenFailed = false;

  const bindAttribs = (buffer: WebGLBuffer, sizes: number[]) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = sizes.reduce((a, b) => a + b, 0) * 4;
    let offset = 0;
    for (let i = 0; i < 4; i++) {
      if (i < sizes.length) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, sizes[i]!, gl.FLOAT, false, stride, offset);
        offset += sizes[i]! * 4;
      } else gl.disableVertexAttribArray(i);
    }
  };

  const offscreen = () => {
    if (options.lite || offscreenFailed) return null;
    if (target) return target;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const rb = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_STENCIL, width, height);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, rb);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(tex);
      gl.deleteRenderbuffer(rb);
      offscreenFailed = true;
      return null;
    }
    target = { fb, tex, rb };
    return target;
  };

  const dropOffscreen = () => {
    offscreenFailed = false;
    if (!target) return;
    gl.deleteFramebuffer(target.fb);
    gl.deleteTexture(target.tex);
    gl.deleteRenderbuffer(target.rb);
    target = null;
  };

  const drawLayer = (layer: Layer, view: MapView, dpr: number, layerAlpha = 1) => {
    const off: [number, number] = [-(view.x - ox) * view.k, -(view.y - oy) * view.k];
    const fade = layer.fade ?? [0, 0, 1, 1];
    const scaleColor = (c: RGBA): RGBA =>
      layerAlpha >= 1 ? c : [c[0] * layerAlpha, c[1] * layerAlpha, c[2] * layerAlpha, c[3] * layerAlpha];
    const common = (p: ReturnType<typeof compile>) => {
      gl.useProgram(p.program);
      gl.uniform1f(p.u('u_k'), view.k);
      gl.uniform2f(p.u('u_off'), off[0], off[1]);
      gl.uniform2f(p.u('u_size'), width, height);
      gl.uniform4f(p.u('u_fade'), fade[0], fade[1], fade[2], fade[3]);
      gl.uniform1f(p.u('u_fadeOn'), layer.fade ? 1 : 0);
    };
    const stencilFill = (first: number, count: number) => {
      common(fill);
      bindAttribs(fillBuf, [2]);
      gl.enable(gl.STENCIL_TEST);
      gl.colorMask(false, false, false, false);
      gl.stencilMask(0x7f);
      gl.stencilFunc(gl.ALWAYS, 0, 0xff);
      gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP);
      gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP);
      gl.drawArrays(gl.TRIANGLES, first, count);
      gl.colorMask(true, true, true, true);
      bindAttribs(coverBuf, [2]);
    };
    for (const item of layer.items) {
      switch (item.kind) {
        case 'fill': {
          stencilFill(item.first, item.count);
          gl.uniform4fv(fill.u('u_color'), scaleColor(item.color));
          gl.stencilFunc(gl.NOTEQUAL, 0, 0x7f);
          gl.stencilOp(gl.KEEP, gl.KEEP, gl.ZERO);
          gl.drawArrays(gl.TRIANGLES, item.cover, 6);
          gl.disable(gl.STENCIL_TEST);
          break;
        }
        case 'clip': {
          stencilFill(item.first, item.count);
          gl.colorMask(false, false, false, false);
          gl.stencilMask(0xff);
          gl.stencilFunc(gl.NOTEQUAL, 0x80, 0x7f);
          gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
          gl.drawArrays(gl.TRIANGLES, item.cover, 6);
          gl.colorMask(true, true, true, true);
          gl.disable(gl.STENCIL_TEST);
          break;
        }
        case 'unclip':
          gl.stencilMask(0xff);
          gl.clear(gl.STENCIL_BUFFER_BIT);
          break;
        case 'stroke': {
          const px = (item.width / 2) * (item.screen ? dpr : view.k);
          const half = Math.max(px, 0.5);
          const cover = Math.min(1, px * 2);
          // A see-through stroke covers each pixel once, so its joints don't darken.
          const once = item.color[3] < 1 && !item.clipped;
          if (item.clipped) {
            gl.enable(gl.STENCIL_TEST);
            gl.stencilMask(0);
            gl.stencilFunc(gl.EQUAL, 0x80, 0x80);
            gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
          } else if (once) {
            gl.enable(gl.STENCIL_TEST);
            gl.stencilMask(0x40);
            gl.stencilFunc(gl.NOTEQUAL, 0x40, 0x40);
            gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
          }
          for (const [p, buf, sizes, range] of [
            [stroke, segBuf, [2, 2, 2], item.seg],
            [disc, discBuf, [2, 2], item.disc],
          ] as const) {
            if (!range[1]) continue;
            common(p);
            bindAttribs(buf, [...sizes]);
            gl.uniform4fv(p.u('u_color'), scaleColor(item.color));
            gl.uniform1f(p.u('u_half'), half);
            gl.uniform1f(p.u('u_radius'), half);
            gl.uniform1f(p.u('u_cover'), cover);
            gl.drawArrays(gl.TRIANGLES, range[0], range[1]);
          }
          if (once) {
            gl.stencilMask(0xff);
            gl.clear(gl.STENCIL_BUFFER_BIT);
          }
          if (item.clipped || once) gl.disable(gl.STENCIL_TEST);
          break;
        }
        case 'label': {
          const label = geo.labels[item.index];
          if (!label || label.first < 0 || !atlas || !spriteBuf || layerAlpha < 0.25) break;
          common(sprite);
          bindAttribs(spriteBuf, [2, 2]);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, atlas);
          gl.uniform1i(sprite.u('u_tex'), 0);
          gl.drawArrays(gl.TRIANGLES, label.first, 6);
          break;
        }
      }
    }
  };

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);

  let lost = false;
  const onLost = (event: Event) => {
    event.preventDefault();
    if (lost) return;
    lost = true;
    options.onLost?.();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  let dpr = 1;

  const draw = (view: MapView, opacity: Readonly<Record<string, number>>) => {
    if (lost || gl.isContextLost()) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.stencilMask(0xff);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    for (const layer of geo.layers) {
      const alpha = opacity[layer.name] ?? 0;
      if (alpha <= 0) continue;
      if (alpha >= 1) {
        drawLayer(layer, view, dpr);
        continue;
      }
      // A fading layer is drawn whole first, so its own overlaps don't show through.
      const t = offscreen();
      if (!t) {
        drawLayer(layer, view, dpr, alpha);
        continue;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      gl.stencilMask(0xff);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      drawLayer(layer, view, dpr);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(screen.program);
      bindAttribs(quadBuf, [2]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.uniform1i(screen.u('u_tex'), 0);
      gl.uniform1f(screen.u('u_alpha'), alpha);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  };

  return {
    layers: geo.layers.map((layer) => layer.name),
    resize(w, h, ratio) {
      dpr = ratio;
      const pw = Math.max(1, Math.round(w * ratio));
      const ph = Math.max(1, Math.round(h * ratio));
      if (pw === width && ph === height) return;
      width = pw;
      height = ph;
      canvas.width = pw;
      canvas.height = ph;
      dropOffscreen();
    },
    draw,
    warm(view) {
      if (lost || gl.isContextLost()) return;
      const all = (value: number) =>
        Object.fromEntries(geo.layers.map((layer) => [layer.name, value]));
      if (!options.lite) draw(view, all(0.5));
      draw(view, all(1));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    },
    async labels(scale) {
      if (lost || gl.isContextLost()) return;
      const maxSize = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
      const atlasWidth = Math.min(maxSize, options.lite ? 1024 : ATLAS_WIDTH);
      const labelFontPx = options.lite ? 36 : LABEL_FONT_PX;
      const placed: { label: Label; img: HTMLImageElement; x: number; y: number }[] = [];
      let x = 0;
      let y = 0;
      let row = 0;
      for (const label of geo.labels) {
        const [x0, y0, x1, y1] = label.box;
        const s = Math.min(
          scale,
          labelFontPx / label.fontSize,
          1000 / (x1 - x0),
          1000 / (y1 - y0),
        );
        const w = Math.ceil((x1 - x0) * s);
        const h = Math.ceil((y1 - y0) * s);
        const svg =
          `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" ` +
          `viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" preserveAspectRatio="none">${label.markup}</svg>`;
        // Data URI rather than blob: so the production CSP (img-src 'self' data:) allows it.
        const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        try {
          const img = await loadImage(url);
          if (x + w > atlasWidth) {
            x = 0;
            y += row + 4;
            row = 0;
          }
          placed.push({ label, img, x, y });
          x += w + 4;
          row = Math.max(row, h);
        } catch {
          // A label that fails to rasterize is left out.
        }
        await slice();
      }
      let atlasHeight = 1;
      while (atlasHeight < y + row) atlasHeight *= 2;
      if (lost || gl.isContextLost() || !placed.length || atlasHeight > maxSize) return;
      const sheet = document.createElement('canvas');
      sheet.width = atlasWidth;
      sheet.height = atlasHeight;
      const ctx = sheet.getContext('2d');
      if (!ctx) return;
      const quads = new Floats();
      for (const { label, img, x: px, y: py } of placed) {
        ctx.drawImage(img, px, py, img.width, img.height);
        const [x0, y0, x1, y1] = label.box.map((v, i) => v - (i % 2 ? oy : ox)) as Box;
        const u0 = px / atlasWidth;
        const v0 = py / atlasHeight;
        const u1 = (px + img.width) / atlasWidth;
        const v1 = (py + img.height) / atlasHeight;
        label.first = quads.length / 4;
        quads.push(x0, y0, u0, v0, x1, y0, u1, v0, x0, y1, u0, v1);
        quads.push(x0, y1, u0, v1, x1, y0, u1, v0, x1, y1, u1, v1);
      }
      atlas = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, atlas);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (options.lite) {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      } else {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      spriteBuf = upload(quads.view());
    },
    destroy() {
      canvas.removeEventListener('webglcontextlost', onLost);
      if (lost || gl.isContextLost()) return;
      dropOffscreen();
      for (const b of [fillBuf, coverBuf, segBuf, discBuf, quadBuf, spriteBuf])
        if (b) gl.deleteBuffer(b);
      if (atlas) gl.deleteTexture(atlas);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
