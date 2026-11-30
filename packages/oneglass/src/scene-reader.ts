import { intersects, type Rect, type SceneRoot, type SourceElement } from './types';

export type PaintContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Painter = (ctx: PaintContext) => void;

/**
 * A display list item. Leaf items carry a vertical extent in scene coordinates so a tile
 * renderer can cull them. Group items (`push`/`pop`) always run to keep save/restore balanced.
 * Text is measured lazily, the first time a tile that intersects its block is rasterized.
 */
export type Op =
  | { kind: 'draw'; top: number; bottom: number; paint: Painter }
  | { kind: 'text'; top: number; bottom: number; expand(): Op[]; ops?: Op[] }
  | { kind: 'push'; paint: Painter }
  | { kind: 'pop' };

export interface DisplayList {
  ops: Op[];
  measurements: number;
  /** A visible fixed or sticky element moves relative to the scene while it scrolls. */
  scrollSensitive: boolean;
  live: Set<SourceElement>;
  /** Scene-space boxes of registered live sources, used for partial invalidation. */
  liveBoxes: Map<SourceElement, Rect>;
}
export interface ReadOptions {
  /** Omit `position: fixed` subtrees. A resident document texture cannot represent them. */
  skipFixed?: boolean;
  /** Records the scene-space box of every element the read visits, for damage tracking. */
  boxes?: Map<Element, Rect>;
}

export function isPageRoot(root: SceneRoot): root is Document | HTMLBodyElement | HTMLHtmlElement {
  return root instanceof Document || root === document.body || root === document.documentElement;
}
export function geometry(root: SceneRoot) {
  if (isPageRoot(root))
    return {
      x: -window.scrollX,
      y: -window.scrollY,
      clip: { x: 0, y: 0, width: document.documentElement.clientWidth, height: window.innerHeight },
    };
  const rect = root.getBoundingClientRect(),
    x = rect.left + root.clientLeft,
    y = rect.top + root.clientTop;
  return {
    x: x - root.scrollLeft,
    y: y - root.scrollTop,
    clip: { x, y, width: root.clientWidth, height: root.clientHeight },
  };
}
type Corners = { x: number; y: number }[];
/**
 * Resolve the four corner radii (top-left, top-right, bottom-right, bottom-left) of a border box.
 * Percentages refer to the box's width horizontally and its height vertically, so
 * `border-radius: 50%` is an ellipse. Overlapping radii are scaled down together, as in CSS.
 */
function cornerRadii(s: CSSStyleDeclaration, b: Rect): Corners | undefined {
  const values = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius];
  if (values.every((v) => !v || parseFloat(v) === 0)) return;
  const corners = values.map((v) => {
    const [h, w = h] = (v || '0').trim().split(/\s+/);
    return { x: Math.max(0, length(h, b.width) || 0), y: Math.max(0, length(w, b.height) || 0) };
  });
  const [tl, tr, br, bl] = corners;
  const fit = (span: number, a: number, c: number) => (a + c > span ? span / (a + c) : 1);
  const f = Math.min(
    fit(b.width, tl.x, tr.x),
    fit(b.width, bl.x, br.x),
    fit(b.height, tl.y, bl.y),
    fit(b.height, tr.y, br.y),
  );
  return corners.map((c) => ({ x: c.x * f, y: c.y * f }));
}
function inset(corners: Corners | undefined, d: number): Corners | undefined {
  return corners?.map((c) => ({ x: Math.max(0, c.x - d), y: Math.max(0, c.y - d) }));
}
function rounded(ctx: PaintContext, b: Rect, corners: Corners | undefined) {
  ctx.beginPath();
  if (corners) ctx.roundRect(b.x, b.y, b.width, b.height, corners);
  else ctx.rect(b.x, b.y, b.width, b.height);
}
function opaqueColor(color: string) {
  return !!color && color !== 'transparent' && color !== 'rgba(0, 0, 0, 0)';
}

/** Split on a separator that is not nested inside parentheses. */
function splitTop(value: string, separator = ',') {
  const parts: string[] = [];
  let depth = 0,
    start = 0;
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === separator && depth === 0) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts.filter(Boolean);
}
function length(token: string, basis: number) {
  const n = parseFloat(token);
  if (!Number.isFinite(n)) return NaN;
  if (token.endsWith('%')) return (n / 100) * basis;
  return n;
}
interface Stop {
  color: string;
  at?: number;
}
function parseStops(args: string[], basis: number): Stop[] {
  const stops: Stop[] = [];
  for (const arg of args) {
    let color: string, rest: string;
    const call = /^[a-z-]+\(/i.exec(arg);
    if (call) {
      let depth = 0,
        end = 0;
      for (let i = 0; i < arg.length; i++) {
        if (arg[i] === '(') depth++;
        else if (arg[i] === ')' && --depth === 0) {
          end = i + 1;
          break;
        }
      }
      color = arg.slice(0, end);
      rest = arg.slice(end);
    } else {
      const [first, ...others] = arg.split(/\s+/);
      color = first;
      rest = others.join(' ');
    }
    // A bare length is a color-transition hint; ignore it.
    if (/^-?[\d.]/.test(color)) continue;
    const positions = rest.trim() ? rest.trim().split(/\s+/).map((t) => length(t, basis)) : [];
    if (!positions.length) stops.push({ color });
    for (const at of positions) stops.push({ color, at });
  }
  if (!stops.length) return stops;
  stops[0].at ??= 0;
  stops[stops.length - 1].at ??= basis;
  // Distribute unpositioned stops and keep positions monotonic, as CSS does.
  for (let i = 1; i < stops.length; i++) {
    if (stops[i].at === undefined) {
      let j = i;
      while (stops[j].at === undefined) j++;
      const from = stops[i - 1].at!,
        to = stops[j].at!;
      for (let k = i; k < j; k++) stops[k].at = from + ((to - from) * (k - i + 1)) / (j - i + 1);
    }
    stops[i].at = Math.max(stops[i].at!, stops[i - 1].at!);
  }
  return clearStops(stops);
}
const channels = (color: string) => {
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(color);
  if (!m) return;
  const alpha = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  return { rgb: `${m[1]}, ${m[2]}, ${m[3]}`, alpha };
};
/**
 * CSS interpolates gradients in premultiplied colour, so a fade to `transparent` (computed as
 * rgba(0, 0, 0, 0)) keeps its hue all the way out. Canvas gradients don't: they pass through grey.
 * Give each fully transparent stop its neighbours' colour at zero alpha, split in two where the
 * neighbours differ.
 */
function clearStops(stops: Stop[]): Stop[] {
  const out: Stop[] = [];
  const visible = (i: number, step: number) => {
    for (let j = i + step; j >= 0 && j < stops.length; j += step) {
      const c = channels(stops[j].color);
      if (c && c.alpha > 0) return c.rgb;
    }
  };
  stops.forEach((stop, i) => {
    const c = channels(stop.color);
    if (!c || c.alpha > 0) return out.push(stop);
    const before = visible(i, -1),
      after = visible(i, 1);
    if (before) out.push({ color: `rgba(${before}, 0)`, at: stop.at });
    if (after && after !== before) out.push({ color: `rgba(${after}, 0)`, at: stop.at });
    if (!before && !after) out.push(stop);
  });
  return out;
}
function applyStops(gradient: CanvasGradient, stops: Stop[], basis: number, repeating: boolean) {
  if (!repeating || stops.length < 2) {
    for (const s of stops) gradient.addColorStop(Math.max(0, Math.min(1, s.at! / basis)), s.color);
    return;
  }
  const first = stops[0].at!,
    period = stops[stops.length - 1].at! - first;
  if (period <= 0.5) return applyStops(gradient, stops, basis, false);
  const startCycle = Math.floor(-first / period) - 1;
  let added = 0;
  for (let cycle = startCycle; added < 512; cycle++) {
    const offset = cycle * period;
    if (first + offset > basis) break;
    for (const s of stops) {
      const at = s.at! + offset;
      if (at >= -period && at <= basis + period) {
        gradient.addColorStop(Math.max(0, Math.min(1, at / basis)), s.color);
        added++;
      }
    }
  }
}
function linearGradient(ctx: PaintContext, inner: string, b: Rect, repeating: boolean) {
  const args = splitTop(inner);
  let angle = Math.PI;
  const head = args[0];
  const unit = /^(-?[\d.]+)(deg|rad|turn|grad)$/.exec(head);
  if (unit) {
    const n = +unit[1];
    angle =
      unit[2] === 'deg'
        ? (n * Math.PI) / 180
        : unit[2] === 'turn'
          ? n * 2 * Math.PI
          : unit[2] === 'grad'
            ? (n * Math.PI) / 200
            : n;
    args.shift();
  } else if (head.startsWith('to ')) {
    const words = head.slice(3).split(/\s+/);
    const sx = words.includes('right') ? 1 : words.includes('left') ? -1 : 0;
    const sy = words.includes('bottom') ? 1 : words.includes('top') ? -1 : 0;
    angle =
      sx && sy
        ? Math.atan2(sx * b.height, -sy * b.width)
        : sx
          ? (sx * Math.PI) / 2
          : sy < 0
            ? 0
            : Math.PI;
    args.shift();
  }
  const dx = Math.sin(angle),
    dy = -Math.cos(angle);
  const span = Math.abs(b.width * dx) + Math.abs(b.height * dy);
  if (span <= 0) return;
  const cx = b.x + b.width / 2,
    cy = b.y + b.height / 2;
  const stops = parseStops(args, span);
  if (stops.length < 1) return;
  const gradient = ctx.createLinearGradient(
    cx - (dx * span) / 2,
    cy - (dy * span) / 2,
    cx + (dx * span) / 2,
    cy + (dy * span) / 2,
  );
  applyStops(gradient, stops, span, repeating);
  ctx.fillStyle = gradient;
  ctx.fillRect(b.x, b.y, b.width, b.height);
}
function radialGradient(ctx: PaintContext, inner: string, b: Rect, repeating: boolean) {
  const args = splitTop(inner);
  let shape = 'ellipse',
    size = 'farthest-corner',
    explicit: number[] = [],
    cx = b.width / 2,
    cy = b.height / 2;
  if (/^(circle|ellipse|closest|farthest|at\s|-?[\d.]+(px|%|em))/.test(args[0])) {
    const prelude = args.shift()!;
    const [shapePart, at] = prelude.split(/\s*\bat\b\s*/);
    for (const token of shapePart.split(/\s+/).filter(Boolean)) {
      if (token === 'circle' || token === 'ellipse') shape = token;
      else if (/^(closest|farthest)-/.test(token)) size = token;
      else explicit.push(length(token, explicit.length ? b.height : b.width));
    }
    if (explicit.length === 1 && !/ellipse/.test(shapePart)) shape = 'circle';
    if (at) {
      const words = at.split(/\s+/).filter(Boolean);
      const place = (word: string, span: number) =>
        word === 'left' || word === 'top'
          ? 0
          : word === 'right' || word === 'bottom'
            ? span
            : word === 'center'
              ? span / 2
              : length(word, span);
      let [first, second] = words;
      if (first === 'top' || first === 'bottom') [first, second] = [second ?? 'center', first];
      cx = place(first ?? 'center', b.width);
      cy = place(second ?? 'center', b.height);
    }
  }
  const sideX = [cx, b.width - cx].map(Math.abs),
    sideY = [cy, b.height - cy].map(Math.abs);
  let rx: number, ry: number;
  if (explicit.length) {
    rx = explicit[0];
    ry = explicit[1] ?? explicit[0];
  } else if (shape === 'circle') {
    const corners = [
      Math.hypot(cx, cy),
      Math.hypot(b.width - cx, cy),
      Math.hypot(cx, b.height - cy),
      Math.hypot(b.width - cx, b.height - cy),
    ];
    const r =
      size === 'closest-side'
        ? Math.min(...sideX, ...sideY)
        : size === 'farthest-side'
          ? Math.max(...sideX, ...sideY)
          : size === 'closest-corner'
            ? Math.min(...corners)
            : Math.max(...corners);
    rx = ry = r;
  } else {
    const closest = size.startsWith('closest');
    rx = closest ? Math.min(...sideX) : Math.max(...sideX);
    ry = closest ? Math.min(...sideY) : Math.max(...sideY);
    if (size.endsWith('corner')) {
      rx *= Math.SQRT2;
      ry *= Math.SQRT2;
    }
  }
  if (!(rx > 0) || !(ry > 0)) return;
  const stops = parseStops(args, rx);
  if (!stops.length) return;
  ctx.save();
  ctx.translate(b.x + cx, b.y + cy);
  ctx.scale(1, ry / rx);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  applyStops(gradient, stops, rx, repeating);
  ctx.fillStyle = gradient;
  const k = rx / ry;
  ctx.fillRect(-cx, -cy * k, b.width, b.height * k);
  ctx.restore();
}
// A tiled, axis-aligned hard stop with a transparent tail (a ruled pattern).
function stripeLayer(layer: string, size: number[] | undefined, b: Rect): Painter | undefined {
  const m =
    /^linear-gradient\((?:(to (?:right|bottom)|90deg|180deg),\s*)?(rgba?\([^)]*\)|#[\da-f]+)\s+([\d.]+)px,\s*(?:transparent|rgba\(0, 0, 0, 0\))\s+([\d.]+)px\)$/i.exec(
      layer,
    );
  if (!m || !size) return;
  const [, direction, color, thickness, end] = m,
    horizontal = direction === 'to right' || direction === '90deg';
  const period = size[horizontal ? 0 : 1] ?? size[0];
  if (!Number.isFinite(period) || period < 1 || +thickness !== +end) return;
  return (ctx) => {
    ctx.fillStyle = color;
    for (let pos = 0; pos < (horizontal ? b.width : b.height); pos += period) {
      if (horizontal) ctx.fillRect(Math.round(b.x) + pos, b.y, Math.min(+thickness, b.width - pos), b.height);
      else ctx.fillRect(b.x, Math.round(b.y) + pos, b.width, Math.min(+thickness, b.height - pos));
    }
  };
}
/** A length-percentage as CSS computes it (`10px`, `50%`, `calc(100% - 10px)`), against `span`. */
function lengthPercentage(value: string | undefined, span: number) {
  if (!value) return 0;
  let total = 0;
  for (const [, sign, number, unit] of value.matchAll(/([+-]?)\s*(-?[\d.]+)(%|px)/g))
    total += (sign === '-' ? -1 : 1) * (unit === '%' ? (+number / 100) * span : +number);
  return total;
}
interface LayerTiling {
  /** One tile, in page coordinates: where the layer's image is first drawn. */
  tile: Rect;
  repeatX: boolean;
  repeatY: boolean;
}
/**
 * Where a gradient layer is drawn: `background-size`, `-position` and `-repeat` for layer `i`. A
 * gradient has no intrinsic size, so `auto`, `cover` and `contain` fill the box.
 */
function layerTiling(style: CSSStyleDeclaration, i: number, b: Rect): LayerTiling {
  const pick = (list: string[]) => list[i % list.length];
  const size = pick(splitTop(style.backgroundSize || 'auto')).split(/\s+/);
  const sized = (token: string | undefined, span: number) =>
    !token || token === 'auto' || token === 'cover' || token === 'contain' ? span : lengthPercentage(token, span);
  const width = Math.max(0, sized(size[0], b.width)),
    height = Math.max(0, sized(size[1], b.height));
  const x = lengthPercentage(pick(splitTop(style.backgroundPositionX || '0%')), b.width - width),
    y = lengthPercentage(pick(splitTop(style.backgroundPositionY || '0%')), b.height - height);
  const repeat = pick(splitTop(style.backgroundRepeat || 'repeat')).split(/\s+/);
  const [rx, ry] =
    repeat[0] === 'repeat-x'
      ? ['repeat', 'no-repeat']
      : repeat[0] === 'repeat-y'
        ? ['no-repeat', 'repeat']
        : [repeat[0], repeat[1] ?? repeat[0]];
  return {
    tile: { x: b.x + x, y: b.y + y, width, height },
    // `space` and `round` adjust the spacing or size of repeats; drawn as plain repeats.
    repeatX: rx !== 'no-repeat',
    repeatY: ry !== 'no-repeat',
  };
}
/** Call `paint` for every tile of a layer that falls in the box. The caller clips to the box. */
function eachTile({ tile, repeatX, repeatY }: LayerTiling, b: Rect, paint: (rect: Rect) => void) {
  const { width: w, height: h } = tile;
  if (w < 0.5 || h < 0.5) return;
  const x0 = repeatX ? tile.x - Math.ceil((tile.x - b.x) / w) * w : tile.x,
    y0 = repeatY ? tile.y - Math.ceil((tile.y - b.y) / h) * h : tile.y;
  const x1 = repeatX ? b.x + b.width : x0 + w,
    y1 = repeatY ? b.y + b.height : y0 + h;
  // Tiny tiles over a large box: past this many, the layer is drawn once rather than stall a frame.
  if (((x1 - x0) / w) * ((y1 - y0) / h) > 4096) return paint(tile);
  for (let y = y0; y < y1; y += h)
    for (let x = x0; x < x1; x += w)
      if (x + w > b.x && y + h > b.y && x < b.x + b.width && y < b.y + b.height) paint({ x, y, width: w, height: h });
}
function imagePainter(style: CSSStyleDeclaration, b: Rect): Painter | undefined {
  const image = style.backgroundImage;
  if (!image || image === 'none') return;
  const layers = splitTop(image);
  const sizes = splitTop(style.backgroundSize).map((s) => s.split(/\s+/).map(parseFloat));
  const painters: Painter[] = [];
  layers.forEach((layer, i) => {
    const tiling = layerTiling(style, i, b);
    const whole =
      tiling.tile.x === b.x && tiling.tile.y === b.y && tiling.tile.width === b.width && tiling.tile.height === b.height;
    // The ruled-pattern fast path tiles from the box's origin.
    const stripe = tiling.tile.x === b.x && tiling.tile.y === b.y ? stripeLayer(layer, sizes[i] ?? sizes[0], b) : undefined;
    if (stripe) {
      painters.push(stripe);
      return;
    }
    const m = /^(repeating-)?(linear|radial)-gradient\(([\s\S]*)\)$/.exec(layer);
    if (!m) return;
    const [, repeating, type, inner] = m;
    const paint = (rect: Rect) => (ctx: PaintContext) => {
      if (type === 'linear') linearGradient(ctx, inner, rect, !!repeating);
      else radialGradient(ctx, inner, rect, !!repeating);
    };
    painters.push((ctx) => {
      try {
        if (whole) paint(b)(ctx);
        else eachTile(tiling, b, (rect) => paint(rect)(ctx));
      } catch {
        /* An unparseable color stops this layer only. */
      }
    });
  });
  if (!painters.length) return;
  // CSS paints the first layer on top.
  return (ctx) => {
    for (let i = painters.length - 1; i >= 0; i--) painters[i](ctx);
  };
}
function drawMedia(
  ctx: PaintContext,
  element: HTMLImageElement | SourceElement,
  b: Rect,
  fit: string,
  position: string,
) {
  const w =
    element instanceof HTMLImageElement
      ? element.naturalWidth
      : element instanceof HTMLVideoElement
        ? element.videoWidth
        : element.width;
  const h =
    element instanceof HTMLImageElement
      ? element.naturalHeight
      : element instanceof HTMLVideoElement
        ? element.videoHeight
        : element.height;
  if (!w || !h || (element instanceof HTMLVideoElement && element.readyState < 2)) return;
  // Canvas drawing follows the same origin rules as the subsequent WebGL upload.
  const url = element instanceof HTMLCanvasElement ? '' : element.currentSrc;
  if (
    url &&
    !url.startsWith('data:') &&
    !url.startsWith('blob:') &&
    new URL(url, location.href).origin !== location.origin &&
    !(element as HTMLImageElement | HTMLVideoElement).crossOrigin
  )
    return;
  if (/\.svg(\?|#|$)/i.test(url) || url.startsWith('data:image/svg')) return; // can taint in WebKit
  const ratio = fit === 'cover' ? Math.max(b.width / w, b.height / h) : Math.min(b.width / w, b.height / h);
  const scale = fit === 'none' ? 1 : fit === 'scale-down' ? Math.min(1, ratio) : ratio;
  const dw = fit === 'fill' ? b.width : w * scale,
    dh = fit === 'fill' ? b.height : h * scale;
  const parts = position.split(' ');
  const offset = (s: string, space: number) =>
    s.endsWith('%') ? (parseFloat(s) / 100) * space : parseFloat(s) || 0;
  ctx.drawImage(
    element,
    b.x + offset(parts[0] || '50%', b.width - dw),
    b.y + offset(parts[1] || '50%', b.height - dh),
    dw,
    dh,
  );
}

export function readScene(
  root: SceneRoot,
  area: Rect,
  registered: ReadonlySet<SourceElement>,
  options: ReadOptions = {},
): DisplayList {
  const origin = geometry(root),
    range = document.createRange();
  const list: DisplayList = {
    ops: [],
    measurements: 0,
    scrollSensitive: false,
    live: new Set(),
    liveBoxes: new Map(),
  };
  const ops = list.ops;
  const local = (b: DOMRect, o: { x: number; y: number } = origin): Rect => ({
    x: b.left - o.x,
    y: b.top - o.y,
    width: b.width,
    height: b.height,
  });
  const draw = (b: Rect, paint: Painter) =>
    ops.push({ kind: 'draw', top: b.y, bottom: b.y + b.height, paint });

  function text(node: Text, style: CSSStyleDeclaration, block: Rect) {
    const value = node.data;
    if (!/\S/.test(value)) return;
    const size = parseFloat(style.fontSize) || 16;
    const font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ');
    const color = style.color,
      spacing = style.letterSpacing,
      transform = style.textTransform,
      collapse = !/^pre/.test(style.whiteSpace),
      justify = style.textAlign === 'justify',
      decoration = style.textDecorationLine;
    // Text drawn with a background-clip fill has a transparent fill color; leave it out.
    const fill = style.webkitTextFillColor || color;
    if (!opaqueColor(fill)) return;
    const word = (start: number, end: number, out: Op[], o: { x: number; y: number }, split: boolean) => {
      range.setStart(node, start);
      range.setEnd(node, end);
      list.measurements++;
      const rects = range.getClientRects();
      if (!rects.length) return false;
      if (rects.length > 1 && split) return false;
      const b = local(rects[0], o);
      if (!b.width) return true;
      let content = value.slice(start, end);
      if (collapse) content = content.replace(/\s+/g, ' ');
      if (transform === 'uppercase') content = content.toUpperCase();
      else if (transform === 'lowercase') content = content.toLowerCase();
      out.push({
        kind: 'draw',
        top: b.y,
        bottom: b.y + b.height,
        paint: (ctx) => {
          ctx.font = font;
          ctx.fillStyle = fill;
          if ('letterSpacing' in ctx) ctx.letterSpacing = spacing === 'normal' ? '0px' : spacing;
          const metrics = ctx.measureText(content);
          const ascent = metrics.fontBoundingBoxAscent ?? size * 0.8;
          const descent = metrics.fontBoundingBoxDescent ?? size * 0.2;
          const baseline = b.y + (b.height + ascent - descent) / 2;
          // Fit to the browser's measured advance so fallback fonts and kerning stay registered.
          const ratio = metrics.width > 0 ? b.width / metrics.width : 1;
          if (Math.abs(ratio - 1) > 0.01 && ratio > 0.8 && ratio < 1.25) {
            ctx.save();
            ctx.translate(b.x, 0);
            ctx.scale(ratio, 1);
            ctx.fillText(content, 0, baseline);
            ctx.restore();
          } else ctx.fillText(content, b.x, baseline);
          if (decoration.includes('underline')) ctx.fillRect(b.x, baseline + size * 0.08, b.width, Math.max(1, size / 16));
          if (decoration.includes('line-through')) ctx.fillRect(b.x, baseline - size * 0.3, b.width, Math.max(1, size / 16));
        },
      });
      return true;
    };
    const margin = size;
    ops.push({
      kind: 'text',
      top: block.y - margin,
      bottom: block.y + block.height + margin,
      expand() {
        // Measure against the current scroll offset; layout may have been read earlier.
        const o = geometry(root);
        const out: Op[] = [];
        const first = value.search(/\S/),
          last = value.length - (value.length - value.trimEnd().length);
        // One measurement covers a node that sits on a single line.
        if (justify || !word(first, last, out, o, true))
          for (const match of value.matchAll(/\S+/gu)) {
            const start = match.index!,
              end = start + match[0].length;
            if (!word(start, end, out, o, true)) {
              let index = start;
              for (const char of match[0]) {
                word(index, index + char.length, out, o, false);
                index += char.length;
              }
            }
          }
        return out;
      },
    });
  }

  function walk(el: Element) {
    if (
      el.hasAttribute('data-glass-lens') ||
      el.hasAttribute('data-glass-exclude') ||
      /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|HEAD|IFRAME|svg)$/i.test(el.tagName)
    )
      return;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return;
    // An element scroller may itself be fixed (a full-screen app shell); only its fixed
    // descendants stay put while its content scrolls.
    if (options.skipFixed && s.position === 'fixed' && el !== element) return;
    if (s.display === 'contents') {
      for (const child of el.childNodes) if (child instanceof Element) walk(child);
      return;
    }
    const b = local(el.getBoundingClientRect()),
      visible = intersects(b, area);
    options.boxes?.set(el, b);
    const clips =
      el !== root &&
      el !== document.documentElement &&
      el !== document.body &&
      (s.overflowX !== 'visible' || s.overflowY !== 'visible');
    if (!visible && clips) return;
    if (visible && (s.position === 'fixed' || s.position === 'sticky')) list.scrollSensitive = true;
    const r = cornerRadii(s, b),
      alpha = Number(s.opacity);
    if (alpha !== 1)
      ops.push({
        kind: 'push',
        paint: (ctx) => {
          ctx.save();
          ctx.globalAlpha *= alpha;
        },
      });
    // An element scroller's own box sits at its current scroll offset in content coordinates, so
    // it can't go into tiles that outlive that offset. Its background is the ground instead.
    if (visible && (el !== element || isPageRoot(root))) {
      const bg = s.backgroundColor,
        image = imagePainter(s, b);
      if (opaqueColor(bg) || image)
        draw(b, (ctx) => {
          ctx.save();
          rounded(ctx, b, r);
          ctx.clip();
          if (opaqueColor(bg)) {
            ctx.fillStyle = bg;
            ctx.fillRect(b.x, b.y, b.width, b.height);
          }
          image?.(ctx);
          ctx.restore();
        });
      const sides = (['top', 'right', 'bottom', 'left'] as const).map((side) => ({
        side,
        w: s.getPropertyValue('border-' + side + '-style') === 'none' ? 0 : parseFloat(s.getPropertyValue('border-' + side + '-width')) || 0,
        color: s.getPropertyValue('border-' + side + '-color'),
      }));
      const uniform = sides.every((e) => e.w === sides[0].w && e.color === sides[0].color);
      if (r && uniform && sides[0].w > 0 && opaqueColor(sides[0].color)) {
        const { w, color } = sides[0];
        draw(b, (ctx) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = w;
          rounded(ctx, { x: b.x + w / 2, y: b.y + w / 2, width: b.width - w, height: b.height - w }, inset(r, w / 2));
          ctx.stroke();
        });
      } else
        for (const { side, w, color } of sides)
          if (w > 0 && opaqueColor(color))
            draw(b, (ctx) => {
              ctx.fillStyle = color;
              const horizontal = side === 'top' || side === 'bottom';
              ctx.fillRect(
                b.x + (side === 'right' ? b.width - w : 0),
                b.y + (side === 'bottom' ? b.height - w : 0),
                horizontal ? b.width : w,
                horizontal ? w : b.height,
              );
            });
    }
    if (clips)
      ops.push({
        kind: 'push',
        paint: (ctx) => {
          ctx.save();
          rounded(ctx, b, r);
          ctx.clip();
        },
      });
    if (el instanceof HTMLImageElement || el instanceof HTMLVideoElement || el instanceof HTMLCanvasElement) {
      if (visible && (el instanceof HTMLImageElement || registered.has(el))) {
        if (!(el instanceof HTMLImageElement)) {
          list.live.add(el);
          list.liveBoxes.set(el, b);
        }
        const fit = s.objectFit,
          position = s.objectPosition;
        draw(b, (ctx) => {
          ctx.save();
          rounded(ctx, b, r);
          ctx.clip();
          drawMedia(ctx, el, b, fit, position);
          ctx.restore();
        });
      }
    } else {
      // A closed <details> shows only its summary. Browsers hide the rest without giving it
      // display: none, so its text would otherwise be painted where it would sit when open.
      const closed = el instanceof HTMLDetailsElement && !el.open;
      for (const child of el.childNodes) {
        if (closed && !(child instanceof HTMLElement && child.tagName === 'SUMMARY')) continue;
        if (child instanceof Element) walk(child);
        else if (visible && child instanceof Text) text(child, s, b);
      }
    }
    if (clips) ops.push({ kind: 'pop' });
    if (alpha !== 1) ops.push({ kind: 'pop' });
  }
  const element = root instanceof Document ? root.documentElement : root;
  // The root's background covers its scrolling port at every offset.
  // A transparent element scroller shows whatever is behind it: the nearest opaque background
  // up the tree, then the page's, as the page itself shows through a transparent body.
  const behind: Element[] = [];
  if (!isPageRoot(root))
    for (let el: Element | null = element; el && el !== document.body && el !== document.documentElement; el = el.parentElement)
      behind.push(el);
  behind.push(document.documentElement, document.body);
  const ground = behind.map((el) => getComputedStyle(el).backgroundColor).find(opaqueColor) ?? 'white';
  ops.push({
    kind: 'push',
    paint: (ctx) => {
      ctx.save();
      ctx.fillStyle = ground;
      ctx.fillRect(area.x, area.y, area.width, area.height);
      ctx.restore();
    },
  });
  walk(element);
  return list;
}

/** Paint the part of a display list that intersects `area` into a canvas at `scale`. */
export function raster(
  sheet: HTMLCanvasElement | OffscreenCanvas,
  area: Rect,
  scale: number,
  list: DisplayList,
  pixelSize?: { width: number; height: number },
) {
  const width = pixelSize?.width ?? Math.max(1, Math.round(area.width * scale)),
    height = pixelSize?.height ?? Math.max(1, Math.round(area.height * scale));
  if (sheet.width !== width) sheet.width = width;
  if (sheet.height !== height) sheet.height = height;
  const ctx = sheet.getContext('2d') as PaintContext;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const sx = width / area.width,
    sy = height / area.height;
  ctx.setTransform(sx, 0, 0, sy, -area.x * sx, -area.y * sy);
  const top = area.y,
    bottom = area.y + area.height;
  const run = (items: Op[]) => {
    for (const op of items) {
      if (op.kind === 'push') op.paint(ctx);
      else if (op.kind === 'pop') ctx.restore();
      else if (op.bottom < top || op.top > bottom) continue;
      else if (op.kind === 'draw') op.paint(ctx);
      else {
        op.ops ??= op.expand();
        run(op.ops);
      }
    }
  };
  ctx.save();
  run(list.ops);
  ctx.restore();
}
