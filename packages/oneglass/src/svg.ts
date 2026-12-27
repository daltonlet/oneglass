import type { PaintContext } from './scene-reader';
import type { Rect } from './types';

/**
 * Inline SVG (icons, logos, device frames), drawn on the canvas itself: each path or basic shape as a
 * `Path2D`, placed by its screen transform (viewBox, `<g transform>` and CSS transforms included), with its
 * computed fill and stroke, so `currentColor` and CSS classes apply. Drawing the SVG as an image instead can
 * taint the canvas in WebKit, and a tainted canvas can't reach WebGL.
 *
 * Gradients, clip paths, masks, `<use>` and `<image>` are drawn. Text, patterns, markers and filters aren't.
 */
interface Shape {
  kind: 'shape';
  path: Path2D;
  m: DOMMatrix;
  fill?: Paint;
  fillAlpha: number;
  rule: CanvasFillRule;
  stroke?: Paint;
  strokeAlpha: number;
  width: number;
  cap: CanvasLineCap;
  join: CanvasLineJoin;
  miter: number;
  dash: number[];
  dashFrom: number;
}
interface Picture {
  kind: 'image';
  m: DOMMatrix;
  image: HTMLImageElement;
  box: Rect;
  at: Rect;
  alpha: number;
}
/** Shapes cut off or faded together. */
interface Group {
  kind: 'group';
  clips: Clip[];
  mask?: { items: Item[]; alpha: boolean };
  items: Item[];
}
type Item = Shape | Picture | Group;
/** What's kept is inside `path`, or outside it for a hole. */
interface Clip {
  path: Path2D;
  rule: CanvasFillRule;
}
/** A color, or a gradient: its stops, and how to make it in the shape's own space. */
type Paint = string | Gradient;
interface Gradient {
  stops: { at: number; color: string; alpha: number }[];
  make(ctx: PaintContext): CanvasGradient;
  /** An elliptical one is a round one in this space. */
  space?: DOMMatrix;
}
/** How shapes are painted: as they look, or what a mask made of them takes away and then lets through. */
type Ink = 'color' | 'erase' | 'light' | 'alpha';

const SKIP =
  /^(defs|clippath|mask|symbol|marker|pattern|lineargradient|radialgradient|filter|style|script|title|desc|metadata|text|foreignobject|switch)$/;
const HUGE = 1e5;
const number = (value: string | null | undefined, otherwise = 1) => {
  const n = parseFloat(value ?? '');
  return Number.isFinite(n) ? (/%\s*$/.test(value!) ? n / 100 : n) : otherwise;
};
const finite = (m: DOMMatrix) => [m.a, m.b, m.c, m.d, m.e, m.f].every(Number.isFinite);
/** The element that `url("#id")` or `#id` names. */
const named = (el: Element, value: string | null | undefined): Element | null => {
  const id = /#([^"')]+)/.exec(value ?? '')?.[1];
  if (!id) return null;
  const root = el.getRootNode() as Document | ShadowRoot;
  return root.getElementById?.(decodeURIComponent(id)) ?? null;
};
const shows = (color: string) =>
  !!color && color !== 'none' && color !== 'transparent' && !/^rgba\(.*, 0\)$|\/ 0\)$/.test(color);

/** Red, green, blue (0 to 1) and alpha of a computed color, or undefined in another notation. */
function channels(color: string) {
  const [r, g, b, a = 1] = /^rgba?\(/.test(color)
    ? (color.match(/[\d.]+/g) ?? []).map((v, i) => (i < 3 ? +v / 255 : +v))
    : /^color\(srgb /.test(color)
      ? (color.slice(11).match(/[\d.]+/g) ?? []).map(Number)
      : [];
  return b === undefined ? undefined : { r, g, b, a };
}
/** `color` as `ink` lays it, at `alpha`. */
function inked(color: string, alpha: number, ink: Ink) {
  if (ink === 'color' && alpha >= 1) return color;
  const c = channels(color);
  if (!c)
    return ink === 'color' ? `color-mix(in srgb, ${color} ${alpha * 100}%, transparent)` : `rgb(0 0 0 / ${alpha})`;
  const light = ink === 'light' ? 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b : 1;
  const [r, g, b] = ink === 'color' ? [c.r, c.g, c.b].map((v) => v * 255) : [0, 0, 0];
  return `rgba(${r}, ${g}, ${b}, ${c.a * alpha * light})`;
}

/** A basic SVG shape as a canvas path, in its own user units; undefined for anything else. */
function shapePath(el: SVGElement, tag: string): Path2D | undefined {
  const path = new Path2D();
  const len = (v: SVGAnimatedLength) => v.baseVal.value;
  if (tag === 'path') return new Path2D(el.getAttribute('d') ?? '');
  if (tag === 'rect') {
    const r = el as SVGRectElement;
    const x = len(r.x),
      y = len(r.y),
      w = len(r.width),
      h = len(r.height);
    let rx = len(r.rx),
      ry = len(r.ry);
    // An unset radius takes the other's value.
    if (!r.hasAttribute('rx') && !getComputedStyle(r).rx?.match(/\d/)) rx = ry;
    if (!r.hasAttribute('ry') && !getComputedStyle(r).ry?.match(/\d/)) ry = rx;
    rx = Math.min(rx, w / 2);
    ry = Math.min(ry, h / 2);
    if (w <= 0 || h <= 0) return undefined;
    if (!rx || !ry) path.rect(x, y, w, h);
    else {
      path.moveTo(x + rx, y);
      path.lineTo(x + w - rx, y);
      path.ellipse(x + w - rx, y + ry, rx, ry, 0, -Math.PI / 2, 0);
      path.lineTo(x + w, y + h - ry);
      path.ellipse(x + w - rx, y + h - ry, rx, ry, 0, 0, Math.PI / 2);
      path.lineTo(x + rx, y + h);
      path.ellipse(x + rx, y + h - ry, rx, ry, 0, Math.PI / 2, Math.PI);
      path.lineTo(x, y + ry);
      path.ellipse(x + rx, y + ry, rx, ry, 0, Math.PI, (Math.PI * 3) / 2);
      path.closePath();
    }
    return path;
  }
  if (tag === 'circle') {
    const c = el as SVGCircleElement;
    path.arc(len(c.cx), len(c.cy), len(c.r), 0, Math.PI * 2);
    return path;
  }
  if (tag === 'ellipse') {
    const e = el as SVGEllipseElement;
    path.ellipse(len(e.cx), len(e.cy), len(e.rx), len(e.ry), 0, 0, Math.PI * 2);
    return path;
  }
  if (tag === 'line') {
    const l = el as SVGLineElement;
    path.moveTo(len(l.x1), len(l.y1));
    path.lineTo(len(l.x2), len(l.y2));
    return path;
  }
  if (tag === 'polyline' || tag === 'polygon') {
    const points = (el as SVGPolylineElement).points;
    for (let i = 0; i < points.numberOfItems; i++) {
      const p = points.getItem(i);
      if (i) path.lineTo(p.x, p.y);
      else path.moveTo(p.x, p.y);
    }
    if (tag === 'polygon') path.closePath();
    return path;
  }
  return undefined;
}

/** Its dashes and where they start (a ring filled in part), scaled where it says how long it is itself. */
function dashes(shape: Element, cs: CSSStyleDeclaration) {
  const dash =
    cs.strokeDasharray && cs.strokeDasharray !== 'none'
      ? cs.strokeDasharray
          .split(/[\s,]+/)
          .map(parseFloat)
          .filter(Number.isFinite)
      : [];
  if (!dash.length) return { dash, dashFrom: 0 };
  const own = parseFloat(shape.getAttribute('pathLength') ?? ''),
    k = own > 0 ? (shape as SVGGeometryElement).getTotalLength() / own : 1;
  return { dash: dash.map((d) => d * k), dashFrom: (parseFloat(cs.strokeDashoffset) || 0) * k };
}
/**
 * A painter for `svg`, or undefined when nothing of it shows. `place` turns a screen transform into one of
 * the scene. `picture` finds an image by its address, once it has loaded. `reach` is how far strokes go past
 * the box.
 */
export function svgPainter(
  svg: SVGSVGElement,
  place: (screen: DOMMatrix) => DOMMatrix,
  picture: (url: string) => HTMLImageElement | undefined,
): { paint(ctx: PaintContext, layer: LayerMaker): void; reach: number } | undefined {
  let reach = 0;
  const gradients = new Map<Element, (Omit<Gradient, 'make' | 'space'> & { chain: Element[] }) | null>();

  /** A gradient's own stops and attributes, or those of the one it refers to. */
  function gradientOf(el: Element) {
    let known = gradients.get(el);
    if (known !== undefined) return known;
    const chain: Element[] = [];
    for (
      let at: Element | null = el;
      at && !chain.includes(at);
      at = named(at, at.getAttribute('href') ?? at.getAttribute('xlink:href'))
    )
      chain.push(at);
    const holder = chain.find((at) => at.querySelector('stop'));
    let last = 0;
    const stops = [...(holder?.querySelectorAll('stop') ?? [])].map((stop) => {
      const cs = getComputedStyle(stop);
      last = Math.max(last, Math.min(1, Math.max(0, number(stop.getAttribute('offset'), 0))));
      return { at: last, color: cs.stopColor || 'rgb(0, 0, 0)', alpha: number(cs.stopOpacity) };
    });
    known = stops.length ? { stops, chain } : null;
    gradients.set(el, known);
    return known;
  }
  /** `fill` or `stroke` as computed: a color, a gradient, or undefined for nothing (or a pattern). */
  function paintOf(value: string, el: Element): Paint | undefined {
    if (!value || value === 'none') return undefined;
    if (!value.startsWith('url(')) return shows(value) ? value : undefined;
    const server = named(el, value),
      tag = server?.tagName.toLowerCase();
    const fallback = value.replace(/^url\((?:"[^"]*"|'[^']*'|[^)]*)\)\s*/, '');
    const gradient = server && /^(linear|radial)gradient$/.test(tag!) ? gradientOf(server) : null;
    if (!gradient) return shows(fallback) ? fallback : undefined;
    const { chain, stops } = gradient;
    const attribute = (name: string) => chain.find((at) => at.hasAttribute(name))?.getAttribute(name) ?? undefined;
    const own = attribute('gradientUnits') === 'userSpaceOnUse' ? undefined : boxOf(el);
    if (own && (!own.width || !own.height)) return undefined;
    // In the shape's space: percentages there are of the nearest viewport.
    const port = own ? { width: 1, height: 1 } : viewportOf(el);
    const length = (name: string, otherwise: string, span: number) => {
      const text = attribute(name) ?? otherwise;
      return text.trim().endsWith('%') ? (parseFloat(text) / 100) * span : number(text, 0);
    };
    let space = own ? new DOMMatrix([own.width, 0, 0, own.height, own.x, own.y]) : new DOMMatrix();
    const turned = (
      chain.find((at) => at.hasAttribute('gradientTransform')) as SVGGradientElement | undefined
    )?.gradientTransform.baseVal.consolidate()?.matrix;
    if (turned) space = space.multiply(DOMMatrix.fromMatrix(turned));
    if (!finite(space) || !(space.a * space.d - space.b * space.c)) return undefined;
    if (tag === 'lineargradient') {
      const x1 = length('x1', '0%', port.width),
        y1 = length('y1', '0%', port.height),
        dx = length('x2', '100%', port.width) - x1,
        dy = length('y2', '0%', port.height) - y1;
      const from = space.transformPoint({ x: x1, y: y1 });
      // Its lines of one color stay straight as it's stretched, but no longer at a right angle to it.
      const lx = -dy * space.a + dx * space.c,
        ly = -dy * space.b + dx * space.d,
        ex = dx * space.a + dy * space.c,
        ey = dx * space.b + dy * space.d,
        along = (ex * ly - ey * lx) / (lx * lx + ly * ly || 1);
      if (!lx && !ly)
        return stops.length ? inked(stops[stops.length - 1].color, stops[stops.length - 1].alpha, 'color') : undefined;
      return {
        stops,
        make: (ctx) => ctx.createLinearGradient(from.x, from.y, from.x + ly * along, from.y - lx * along),
      };
    }
    const diagonal = Math.hypot(port.width, port.height) / Math.SQRT2;
    const cx = length('cx', '50%', port.width),
      cy = length('cy', '50%', port.height),
      r = length('r', '50%', diagonal),
      fx = attribute('fx') === undefined ? cx : length('fx', '50%', port.width),
      fy = attribute('fy') === undefined ? cy : length('fy', '50%', port.height),
      fr = length('fr', '0%', diagonal);
    return {
      stops,
      space: space.isIdentity ? undefined : space,
      make: (ctx) => ctx.createRadialGradient(fx, fy, fr, cx, cy, r),
    };
  }
  const boxOf = (el: Element): Rect | undefined => {
    try {
      const { x, y, width, height } = (el as SVGGraphicsElement).getBBox();
      return { x, y, width, height };
    } catch {
      return undefined;
    }
  };
  const viewportOf = (el: Element) => {
    const holder = (el as SVGElement).ownerSVGElement ?? svg,
      { width, height } = holder.viewBox.baseVal ?? { width: 0, height: 0 };
    return width && height ? { width, height } : { width: holder.clientWidth, height: holder.clientHeight };
  };
  /** An element's own `transform`, for one that isn't drawn where it stands. */
  const ownTransform = (el: Element) => {
    const matrix = (el as SVGGraphicsElement).transform?.baseVal.consolidate()?.matrix;
    return matrix ? DOMMatrix.fromMatrix(matrix) : new DOMMatrix();
  };
  /** The property `name` of `el`, which a `<use>` shows: what isn't set in there comes from the `<use>`. */
  const styled = (el: Element, cs: CSSStyleDeclaration, name: string, use: Element | undefined): string => {
    const own = cs.getPropertyValue(name);
    if (!use) return own;
    for (let at: Element | null = el; at; at = at.parentElement) {
      const set = (at as SVGElement).style?.getPropertyValue(name) || at.getAttribute(name);
      if (set) return /currentcolor/i.test(set) ? getComputedStyle(use).color : own;
      if (at.tagName.toLowerCase() === 'symbol' || at === svg) break;
    }
    return el.hasAttribute('class') ? own : getComputedStyle(use).getPropertyValue(name);
  };

  /** What cuts off or masks `el`, whose own space `m` is. */
  function limits(
    el: Element,
    cs: CSSStyleDeclaration,
    m: () => DOMMatrix | undefined,
  ): Pick<Group, 'clips' | 'mask'> | undefined | 'nothing' {
    const clipper = named(el, cs.clipPath?.startsWith('url(') ? cs.clipPath : el.getAttribute('clip-path')),
      masked = cs.maskImage || (cs as unknown as { webkitMaskImage?: string }).webkitMaskImage,
      masker = named(el, masked?.startsWith('url(') ? masked : el.getAttribute('mask'));
    const clip = clipper?.tagName.toLowerCase() === 'clippath' ? clipper : null,
      mask = masker?.tagName.toLowerCase() === 'mask' ? masker : null;
    if (!clip && !mask) return undefined;
    const base = m();
    if (!base) return undefined;
    const inside = (units: string | null) => {
      const box = units === 'objectBoundingBox' ? boxOf(el) : undefined;
      return box ? base.multiply(new DOMMatrix([box.width, 0, 0, box.height, box.x, box.y])) : base;
    };
    const clips: Clip[] = [];
    if (clip) {
      const path = new Path2D();
      let rule: CanvasFillRule = 'nonzero',
        any = false;
      const space = inside(clip.getAttribute('clipPathUnits')).multiply(ownTransform(clip));
      for (const child of clip.children) {
        const at =
          child.tagName.toLowerCase() === 'use'
            ? named(child, child.getAttribute('href') ?? child.getAttribute('xlink:href'))
            : child;
        if (!at || getComputedStyle(child).display === 'none') continue;
        const shape = shapePath(at as SVGElement, at.tagName.toLowerCase());
        if (!shape) continue;
        if (getComputedStyle(at).clipRule === 'evenodd') rule = 'evenodd';
        path.addPath(
          shape,
          space.multiply(ownTransform(child)).multiply(at === child ? new DOMMatrix() : ownTransform(at)),
        );
        any = true;
      }
      if (!any) return 'nothing';
      clips.push({ path, rule });
    }
    if (!mask) return { clips };
    const items: Item[] = [];
    gather(mask, 1, items, inside(mask.getAttribute('maskContentUnits')));
    const alpha = (getComputedStyle(mask) as CSSStyleDeclaration & { maskType?: string }).maskType === 'alpha';
    const cut = cutout(items, alpha);
    return cut ? { clips: [...clips, ...cut] } : { clips, mask: { items, alpha } };
  }
  /**
   * A mask of plain white shapes with black ones over them, as clips: what design tools export for a frame
   * with a hole in it. No canvas of its own then.
   */
  function cutout(items: Item[], alpha: boolean): Clip[] | undefined {
    const shown = new Path2D(),
      holes: Clip[] = [];
    let shapes = 0;
    for (const item of items) {
      if (item.kind !== 'shape' || item.stroke || typeof item.fill !== 'string' || item.fillAlpha < 1) return undefined;
      const c = channels(item.fill);
      if (!c || c.a < 1) return undefined;
      const light = alpha ? 1 : 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      if (light > 0.999 && !holes.length && (item.rule === 'nonzero' || items.length === 1))
        shown.addPath(item.path, item.m);
      else if (light < 0.001) {
        const path = new Path2D();
        path.rect(-HUGE, -HUGE, 2 * HUGE, 2 * HUGE);
        path.addPath(item.path, item.m);
        holes.push({ path, rule: 'evenodd' });
        continue;
      } else return undefined;
      shapes++;
    }
    const rule = items.length === 1 && items[0].kind === 'shape' ? items[0].rule : 'nonzero';
    return [{ path: shapes ? shown : new Path2D(), rule }, ...holes];
  }

  /**
   * Collect what's in `node`. `space` is its own space on the scene for what isn't drawn where it stands (in
   * a mask, or shown by a `<use>`); anything else is asked where it is.
   */
  function gather(node: Element, alpha: number, into: Item[], space?: DOMMatrix, use?: Element, depth = 0) {
    for (const child of node.children) if (child instanceof SVGElement) one(child, alpha, into, space, use, depth);
  }
  function one(
    child: SVGElement,
    alpha: number,
    into: Item[],
    space: DOMMatrix | undefined,
    use: Element | undefined,
    depth: number,
  ) {
    const tag = child.tagName.toLowerCase();
    if (SKIP.test(tag) || depth > 16) return;
    const cs = getComputedStyle(child);
    if (cs.display === 'none') return;
    const a = alpha * number(cs.opacity);
    if (a <= 0) return;
    let known: DOMMatrix | undefined;
    const m = () => {
      if (known) return known;
      if (space) return (known = space.multiply(ownTransform(child)));
      const screen = (child as SVGGraphicsElement).getScreenCTM?.();
      const at = screen && place(DOMMatrix.fromMatrix(screen));
      return (known = at && finite(at) ? at : undefined);
    };
    const limited = limits(child, cs, m);
    if (limited === 'nothing') return;
    let out = into;
    if (limited) {
      out = [];
      into.push({ kind: 'group', ...limited, items: out });
    }
    if (tag === 'g' || tag === 'a' || tag === 'svg') return gather(child, a, out, space && m(), use, depth + 1);
    if (tag === 'use') {
      const target = named(child, child.getAttribute('href') ?? child.getAttribute('xlink:href')),
        used = child as SVGUseElement;
      const parent = space ?? parentSpace(child);
      if (!target || !parent || target.contains(child)) return;
      const at = parent.multiply(ownTransform(child)).translate(used.x.baseVal.value, used.y.baseVal.value);
      if (!/^(symbol|svg)$/i.test(target.tagName)) return one(target as SVGElement, a, out, at, child, depth + 1);
      return gather(target, a, out, at.multiply(fitted(target as SVGSymbolElement, used)), child, depth + 1);
    }
    if (cs.visibility === 'hidden') return;
    if (tag === 'image') {
      const { x, y, width, height } = child as SVGImageElement,
        image = picture(
          new URL(child.getAttribute('href') ?? child.getAttribute('xlink:href') ?? '', document.baseURI).href,
        ),
        at = m();
      if (!image || !at) return;
      const box = {
        x: x.baseVal.value,
        y: y.baseVal.value,
        width: width.baseVal.value || image.naturalWidth,
        height: height.baseVal.value || image.naturalHeight,
      };
      out.push({
        kind: 'image',
        m: at,
        image,
        alpha: a,
        box,
        at: fit(box, image.naturalWidth, image.naturalHeight, child.getAttribute('preserveAspectRatio')),
      });
      return;
    }
    const width = number(styled(child, cs, 'stroke-width', use), 0),
      fill = paintOf(styled(child, cs, 'fill', use), child),
      stroke = width > 0 ? paintOf(styled(child, cs, 'stroke', use), child) : undefined;
    if (!fill && !stroke) return;
    const path = shapePath(child, tag),
      at = path && m();
    if (!path || !at) return;
    const join = styled(child, cs, 'stroke-linejoin', use);
    if (stroke) reach = Math.max(reach, (width * Math.hypot(at.a, at.b)) / 2);
    out.push({
      kind: 'shape',
      path,
      m: at,
      fill,
      fillAlpha: a * number(cs.fillOpacity),
      rule: cs.fillRule === 'evenodd' ? 'evenodd' : 'nonzero',
      stroke,
      strokeAlpha: a * number(cs.strokeOpacity),
      width,
      cap: (styled(child, cs, 'stroke-linecap', use) as CanvasLineCap) || 'butt',
      join: join === 'round' || join === 'bevel' ? join : 'miter',
      miter: number(cs.strokeMiterlimit, 4),
      ...dashes(child, cs),
    });
  }
  /** The space that `el`, drawn where it stands, is placed in. */
  const parentSpace = (el: Element) => {
    const screen = (el.parentElement as unknown as SVGGraphicsElement | null)?.getScreenCTM?.();
    const at = screen && place(DOMMatrix.fromMatrix(screen));
    return at && finite(at) ? at : undefined;
  };
  /** A symbol's drawing fitted into the size its `<use>` gives it. */
  const fitted = (symbol: SVGSymbolElement, use: SVGUseElement) => {
    const { x, y, width, height } = symbol.viewBox.baseVal ?? { x: 0, y: 0, width: 0, height: 0 };
    if (!width || !height) return new DOMMatrix();
    const port = viewportOf(use),
      size = (given: SVGAnimatedLength, whole: number) => (given.baseVal.value > 0 ? given.baseVal.value : whole);
    const at = fit(
      { x: 0, y: 0, width: size(use.width, port.width), height: size(use.height, port.height) },
      width,
      height,
      symbol.getAttribute('preserveAspectRatio'),
    );
    return new DOMMatrix()
      .translate(at.x, at.y)
      .scale(at.width / width, at.height / height)
      .translate(-x, -y);
  };

  const items: Item[] = [];
  gather(svg, number(getComputedStyle(svg).opacity), items);
  if (!items.length) return undefined;
  return { reach, paint: (ctx, layer) => paintItems(ctx, items, 'color', layer) };
}

/** `width` by `height` in `box`, as `preserveAspectRatio` has it. */
function fit(box: Rect, width: number, height: number, how: string | null): Rect {
  if (how?.trim().startsWith('none') || !width || !height) return box;
  const pick = /slice/.test(how ?? '') ? Math.max : Math.min,
    scale = pick(box.width / width, box.height / height);
  const share = (axis: string) =>
    new RegExp(`${axis}Min`, 'i').test(how ?? '') ? 0 : new RegExp(`${axis}Max`, 'i').test(how ?? '') ? 1 : 0.5;
  const w = width * scale,
    h = height * scale;
  return { x: box.x + (box.width - w) * share('x'), y: box.y + (box.height - h) * share('y'), width: w, height: h };
}

/** Paint on a clear canvas like the one `ctx` is on, then lay that on `ctx`. */
export type LayerMaker = (
  ctx: PaintContext,
  paint: (layer: PaintContext) => void,
  how?: GlobalCompositeOperation,
) => void;

function paintItems(ctx: PaintContext, items: Item[], ink: Ink, layer: LayerMaker) {
  for (const item of items) {
    if (item.kind === 'group') {
      ctx.save();
      for (const { path, rule } of item.clips) ctx.clip(path, rule);
      const { mask } = item;
      if (!mask) paintItems(ctx, item.items, ink, layer);
      else
        layer(ctx, (content) => {
          paintItems(content, item.items, ink, layer);
          layer(
            content,
            (through) => {
              if (mask.alpha) return paintItems(through, mask.items, 'alpha', layer);
              // Shape by shape, how much light there is: each covers what's there, then adds its own.
              for (const shape of mask.items) {
                through.save();
                through.globalCompositeOperation = 'destination-out';
                paintItems(through, [shape], 'erase', layer);
                through.globalCompositeOperation = 'lighter';
                paintItems(through, [shape], 'light', layer);
                through.restore();
              }
            },
            'destination-in',
          );
        });
      ctx.restore();
      continue;
    }
    ctx.save();
    ctx.transform(item.m.a, item.m.b, item.m.c, item.m.d, item.m.e, item.m.f);
    if (item.kind === 'image') {
      ctx.globalAlpha *= item.alpha;
      try {
        // (Larger than its box with `slice`.)
        ctx.beginPath();
        ctx.rect(item.box.x, item.box.y, item.box.width, item.box.height);
        ctx.clip();
        ctx.drawImage(item.image, item.at.x, item.at.y, item.at.width, item.at.height);
      } catch {
        // (Broken: left out.)
      }
      ctx.restore();
      continue;
    }
    const { fill, stroke, path } = item;
    if (fill) {
      const space = typeof fill === 'string' ? undefined : fill.space;
      ctx.fillStyle = styleOf(ctx, fill, item.fillAlpha, ink);
      if (space) {
        // (The gradient is stretched, so the shape is shrunk by as much before.)
        const own = new Path2D();
        own.addPath(path, space.inverse());
        ctx.save();
        ctx.transform(space.a, space.b, space.c, space.d, space.e, space.f);
        ctx.fill(own, item.rule);
        ctx.restore();
      } else ctx.fill(path, item.rule);
    }
    if (stroke) {
      ctx.strokeStyle = styleOf(ctx, stroke, item.strokeAlpha, ink);
      ctx.lineWidth = item.width;
      ctx.lineCap = item.cap;
      ctx.lineJoin = item.join;
      ctx.miterLimit = item.miter;
      ctx.setLineDash(item.dash);
      ctx.lineDashOffset = item.dashFrom;
      ctx.stroke(path);
    }
    ctx.restore();
  }
}
function styleOf(ctx: PaintContext, paint: Paint, alpha: number, ink: Ink) {
  if (typeof paint === 'string') return inked(paint, alpha, ink);
  const gradient = paint.make(ctx);
  for (const stop of paint.stops) gradient.addColorStop(stop.at, inked(stop.color, stop.alpha * alpha, ink));
  return gradient;
}
