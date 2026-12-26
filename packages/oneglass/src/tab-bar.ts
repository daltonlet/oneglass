import { absorbing } from './absorb';
import { inkFade } from './adaptive';
import type { GlassScene, Lens } from './index';
import { mixMaterial, normalize, parseColor, type GlassMaterial } from './material';
import { isPageRoot } from './scene-reader';
import {
  animator,
  bounces,
  deform,
  liftMachine,
  reducedMotion,
  refreshBoost,
  rubberBand,
  Spring,
  tabLift,
  type SpringSpec,
} from './motion';
import { scrollSampler } from './scroll-sampler';

/** 24 × 24 icon paths, drawn stroked for the outline glyph and filled for the selected one. */
export const tabIcons = {
  home: 'M3.5 10.6 12 3.5l8.5 7.1V19.5a1 1 0 0 1-1 1h-4.6v-5.8H9.1v5.8H4.5a1 1 0 0 1-1-1z',
  messages: 'M4.5 4.5h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9.2L5 20v-3.5h-.5a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z',
  bell: 'M6 16.5v-5.3a6 6 0 0 1 12 0v5.3l1.8 1.8H4.2zM9.8 20.2a2.3 2.3 0 0 0 4.4 0z',
  person: 'M12 12.2a4.1 4.1 0 1 0 0-8.2 4.1 4.1 0 0 0 0 8.2zM4.2 20.8a7.8 7.8 0 0 1 15.6 0z',
  layers: 'M12 3.5 21 8.2l-9 4.7-9-4.7zM4.6 12 12 15.9l7.4-3.9 1.6.9-9 4.7-9-4.7z',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.4 15.4 20 20',
} as const;

export interface TabItem {
  label: string;
  /** A name from `tabIcons` or any 24 × 24 SVG path. */
  icon: keyof typeof tabIcons | string;
}
export interface TabBarOptions {
  items: TabItem[];
  selected?: number;
  onChange?: (index: number) => void;
  label?: string;
  /**
   * The bar's glass. Defaults to `{ preset: 'regular' }`, Apple's regular glass, which turns light
   * or dark with what's behind it (`scheme: 'auto'`: with the bar's `color-scheme`). Its radius defaults to a capsule.
   */
  material?: GlassMaterial;
  /** The lifted lens. Defaults to `{ preset: 'magnifier' }`, Rida's magnifier. */
  lens?: GlassMaterial;
  /** Glyph and label color. Defaults to the bar's CSS `color`. */
  ink?: string;
  /** The selected tab's color. Defaults to the bar's CSS `accent-color`, else `ink`. */
  selectedInk?: string;
  /** Selected-tab platter: CSS color and opacity. Defaults to a faint black, or white when dark. */
  pill?: string;
  /** Room around the bar for the lens to rise into. Read once, when the bar is created. */
  overflow?: number;
}
/** What `TabBar.update` can change after the bar is created. */
export type TabBarUpdate = Partial<Omit<TabBarOptions, 'selected' | 'overflow'>>;

// Rida's tab bar, measured on a 66-point bar.
const BAR = 66;
const SIDE_PAD = 4.67,
  PILL = 57,
  PILL_PER_SLOT = 1.102,
  LENS_HELD = 1.5,
  PRESS_SHARE = 0.18,
  ICON = 25,
  ICON_Y = 26.3,
  LABEL = 10.5,
  LABEL_Y = 48;
const tap: SpringSpec = { dampingRatio: 0.8, response: 0.45, clamp: true },
  snap: SpringSpec = { dampingRatio: 1, response: 0.3, clamp: true },
  follow: SpringSpec = { dampingRatio: 0.75, response: 0.3 };

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const svg = (d: string) =>
  `<svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>`;

/**
 * A glass tab bar after Rida's: the bar is the engine's fixed document lens, the selected tab sits
 * on a platter, and pressing lifts a magnifying lens that refracts the bar, platter, and glyphs.
 * Dragging slides the lens between tabs and snaps to the nearest on release. The tabs remain
 * real buttons with tab semantics and arrow-key navigation.
 */
export function createTabBar(scene: GlassScene, host: HTMLElement, initial: TabBarOptions) {
  let options = { ...initial },
    items = options.items;
  const overflow = options.overflow ?? 28;
  const barMaterial = (): GlassMaterial => ({ radius: 999, ...(options.material ?? { preset: 'regular' }) });
  let held: GlassMaterial, rest: GlassMaterial;
  function lensMaterials() {
    held = { radius: 999, ...(options.lens ?? { preset: 'magnifier' }) };
    rest = mixMaterial(held, { ...held, refraction: 0, magnify: 1, magnifyY: 0, dispersion: 0, rimLine: 0 }, 1);
  }
  lensMaterials();
  // Ink and platter colors: the options, else the bar's own CSS and color scheme.
  let ink: [number, number, number] = [0, 0, 0],
    selectedInk = ink,
    pillColor: [number, number, number, number] = [0, 0, 0, 0.075];
  // A flip with the backdrop eases the drawn colors with the glass; `inkFrom` is where they started.
  let inkFrom: { ink: typeof ink; selectedInk: typeof ink; pillColor: typeof pillColor } | undefined;
  const inkProgress = new Spring(1, { dampingRatio: 1, ...inkFade }, { displacement: 1e-3, speed: 1e-2 });
  const inkDrive = animator((dt) => {
    const moving = inkProgress.step(dt);
    if (!moving) inkFrom = undefined;
    paint(true);
    return moving;
  });
  const eased = <T extends number[]>(from: T | undefined, to: T) =>
    from ? (to.map((v, i) => from[i] + (v - from[i]) * inkProgress.value) as T) : to;
  const colorsNow = () => ({
    ink: eased(inkFrom?.ink, ink),
    selectedInk: eased(inkFrom?.selectedInk, selectedInk),
    pillColor: eased(inkFrom?.pillColor, pillColor),
  });
  function readColors() {
    const style = getComputedStyle(host),
      dark = lens.scheme() === 'dark';
    const accent = style.accentColor && style.accentColor !== 'auto' ? style.accentColor : undefined;
    ink = parseColor(options.ink ?? style.color);
    selectedInk = parseColor(options.selectedInk ?? accent ?? options.ink ?? style.color);
    const probe = options.pill ?? (dark ? 'rgb(255 255 255 / 0.12)' : 'rgb(0 0 0 / 0.075)');
    const m = /\/\s*([\d.]+)\s*\)|,\s*([\d.]+)\s*\)$/.exec(probe);
    const alpha = m ? Number(m[1] ?? m[2]) : 1;
    pillColor = [...parseColor(probe), alpha];
  }

  // Accessible tabs, which also show until the glass presents.
  const list = document.createElement('div');
  list.className = 'lg-tabs';
  list.setAttribute('role', 'tablist');
  let buttons: HTMLButtonElement[] = [];
  function buildTabs() {
    if (options.label) list.setAttribute('aria-label', options.label);
    else list.removeAttribute('aria-label');
    buttons = items.map((item, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lg-tab';
      button.setAttribute('role', 'tab');
      const path = item.icon in tabIcons ? tabIcons[item.icon as keyof typeof tabIcons] : item.icon;
      button.innerHTML = svg(path) + `<span>${item.label.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'))}</span>`;
      button.addEventListener('click', (e) => {
        // Pointer taps are handled by the press machine; this covers keyboard activation.
        if (e.detail === 0) select(i, true, true);
      });
      return button;
    });
    list.replaceChildren(...buttons);
  }
  buildTabs();
  host.append(list);
  /*
   * A transparent native scroller over the bar. Touch drags scroll it, so the browser supplies
   * momentum, snapping, and scroll offsets at the display's rate (120 Hz on ProMotion), which
   * pointer events do not. One snap stop per tab pitch.
   */
  const scroller = document.createElement('div');
  scroller.className = 'lg-tab-scroller';
  scroller.setAttribute('aria-hidden', 'true');
  const track = document.createElement('div');
  track.className = 'lg-tab-track';
  scroller.append(track);
  host.append(scroller);

  // A bar beside its scene's scroller (outside it, as an app shell's tab bar sits below its main
  // scroller) stays put while the content scrolls, as a viewport-fixed bar does: it gets the fixed
  // lens and its layered surface, also when the whole frame moves with the page.
  const root = scene.root;
  const beside = !isPageRoot(root) && !(root as HTMLElement).contains(host);
  const lens: Lens = scene.attachLens(host, barMaterial(), {
    fixed: beside || undefined,
    overflow,
    onScheme() {
      const flip = host.hasAttribute('data-glass-scheme') && host.hasAttribute('data-glass-settled') && !reducedMotion();
      const from = flip ? colorsNow() : undefined;
      // The ink's CSS transition has only begun: read the color it ends on.
      const transition = host.style.transition;
      if (flip) host.style.transition = 'none';
      readColors();
      if (flip) host.style.transition = transition;
      drawGlyphs();
      inkFrom = from;
      if (from) {
        inkProgress.snap(0);
        inkProgress.to(1);
        inkDrive.wake();
      }
      paint(true);
    },
  });
  if (!lens.layers || !lens.glyphs)
    console.warn(
      'createTabBar: the host must be position: fixed (without a transformed ancestor), or sit beside the element scroller its scene follows.',
    );
  readColors();

  // Geometry in host-local CSS pixels.
  let width = 0,
    height = 0,
    unit = 1,
    pitch = 0,
    face = 0,
    pillHeight = 0;
  const slotLeft = (i: number) => SIDE_PAD * unit + i * pitch;
  const indexAt = (x: number) => Math.max(0, Math.min(items.length - 1, Math.round((x - face / 2 - slotLeft(0)) / pitch)));

  let selected = Math.max(0, Math.min(items.length - 1, options.selected ?? 0)),
    pointer: number | null = null,
    startX = 0,
    pressedIndex = 0,
    dragging = false;
  const x = new Spring(0, tap),
    lift = liftMachine(tabLift),
    squash = deform();
  const pixels =
    typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');

  function layout() {
    width = host.clientWidth;
    height = host.clientHeight;
    unit = height / BAR;
    pitch = (width - 2 * SIDE_PAD * unit) / (items.length - 1 + PILL_PER_SLOT);
    face = pitch * PILL_PER_SLOT;
    pillHeight = PILL * unit;
    buttons.forEach((b, i) => {
      b.style.left = `${slotLeft(i) + (face - pitch) / 2}px`;
      b.style.width = `${pitch}px`;
    });
    // Stops either side of a central base, so a drag from any tab can travel the whole bar.
    const stops = items.length * 4 + 1;
    if (track.childElementCount !== stops) {
      track.replaceChildren(
        ...Array.from({ length: stops }, () => Object.assign(document.createElement('i'), { className: 'lg-tab-stop' })),
      );
    }
    for (const stop of track.children) (stop as HTMLElement).style.width = `${pitch}px`;
    track.style.paddingRight = `${Math.max(0, width - pitch)}px`;
    recenter();
    drawGlyphs();
    x.snap(slotLeft(selected));
    paint(true);
  }
  /*
   * Where the scroller rests: two bar widths in, as the browser rounded it (Safari to whole pixels).
   * Compared with the exact offset instead, the rounding read as a swipe at some widths, which
   * settled back on the old tab just after a press had chosen a new one.
   */
  let base = 0;
  function recenter() {
    scroller.scrollLeft = items.length * 2 * pitch;
    base = scroller.scrollLeft;
    gesture = null;
  }

  // Red holds outline glyphs and labels; green holds the filled versions.
  function drawGlyphs() {
    if (!lens.glyphs || !width || !height) return;
    const scale = Math.min(4, (devicePixelRatio || 1) * LENS_HELD);
    pixels.width = Math.ceil(width * scale);
    pixels.height = Math.ceil(height * scale);
    const ctx = pixels.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const family = getComputedStyle(host).fontFamily || 'system-ui, sans-serif';
    for (const [channel, filled] of [
      ['rgb(255,0,0)', false],
      ['rgb(0,255,0)', true],
    ] as const) {
      ctx.fillStyle = ctx.strokeStyle = channel;
      items.forEach((item, i) => {
        const cx = slotLeft(i) + face / 2;
        const path = new Path2D(item.icon in tabIcons ? tabIcons[item.icon as keyof typeof tabIcons] : item.icon);
        const size = ICON * unit;
        ctx.save();
        ctx.translate(cx - size / 2, ICON_Y * unit - size / 2);
        ctx.scale(size / 24, size / 24);
        ctx.lineWidth = 1.7;
        ctx.lineJoin = ctx.lineCap = 'round';
        if (filled) ctx.fill(path);
        ctx.stroke(path);
        ctx.restore();
        ctx.font = `${filled ? 700 : 600} ${LABEL * unit}px ${family}`;
        ctx.fillText(item.label, cx, LABEL_Y * unit);
      });
    }
    lens.glyphs(pixels);
  }

  let painted = '',
    paintedAt = 0;
  function paint(force = false) {
    if (!lens.layers || !width) return;
    const l = lift.value;
    // Present only real changes, and no faster than a 120 Hz display can show them.
    const key = [x.value.toFixed(2), l.toFixed(3), squash.shape.toFixed(3), pointer !== null].join();
    const now = performance.now();
    if (!force && (key === painted || now - paintedAt < 7)) return;
    painted = key;
    paintedAt = now;
    const grow = 1 + (LENS_HELD - 1) * ((1 - PRESS_SHARE) * l + PRESS_SHARE * (pointer !== null ? 1 : 0) * Math.min(1, l * 4));
    const bend = Math.max(0, Math.min(1, (grow - 1) / 0.41));
    const s = squash.shape;
    const lensWidth = face * grow * (1 + s),
      lensHeight = (pillHeight * grow) / (1 + s);
    // Element-local coordinates; the renderer places them on its larger canvas.
    const centerX = x.value + face / 2,
      centerY = height / 2;
    const pillAlpha = Math.max(0, Math.min(1, 1 - l / 0.5));
    const colors = colorsNow();
    lens.layers({
      glyphRect: { x: 0, y: 0, width, height },
      outlineInk: colors.ink,
      filledInk: colors.selectedInk,
      pill: {
        x: x.value,
        y: (height - pillHeight) / 2,
        width: face,
        height: pillHeight,
        radius: pillHeight / 2,
        color: [colors.pillColor[0], colors.pillColor[1], colors.pillColor[2], colors.pillColor[3] * pillAlpha],
      },
      lens: {
        x: centerX - lensWidth / 2,
        y: centerY - lensHeight / 2,
        width: lensWidth,
        height: lensHeight,
        presence: smoothstep(0, 0.12, l),
        material: normalize(mixMaterial(rest, held, bend)),
        shadow: [0.08 * bend, 9, 6],
      },
    });
  }

  /*
   * A scroll gesture: started by a touch or by a horizontal wheel. The lens follows
   * `slotLeft(origin) + (from − scrollLeft)`; when the scroller settles, the tab under the lens
   * is selected and the scroller returns to its base without visible change.
   */
  let gesture: { origin: number; from: number; moved: boolean; settledAt: number; last: number } | null = null,
    touching = false,
    lastTick = performance.now();
  // Past the first or last tab the lens follows on a rubber band, unless the bar has
  // `overscroll-behavior-x: none` (read when a gesture starts).
  let stretches = true;
  const edge = (raw: number, clamped: number) => clamped + (stretches ? rubberBand(raw - clamped, 5 * unit, 0.12) : 0);
  function scrollTarget(g: NonNullable<typeof gesture>) {
    const lo = slotLeft(0),
      hi = slotLeft(items.length - 1);
    const raw = slotLeft(g.origin) + (g.from - scroller.scrollLeft);
    return edge(raw, Math.max(lo, Math.min(hi, raw)));
  }
  // Runs on the phase-locked sampler: animation frames plus sub-frame timers.
  function tick() {
    const now = performance.now(),
      dt = Math.min(Math.max((now - lastTick) / 1000, 1 / 480), 1 / 30);
    lastTick = now;
    const offset = scroller.scrollLeft;
    // More than a pixel: snapping can round the same resting place the other way later.
    if (!gesture && Math.abs(offset - base) > 1 && pitch > 0) {
      gesture = { origin: selected, from: base, moved: true, settledAt: now, last: offset };
      stretches = bounces(host, 'x');
    }
    if (gesture) {
      if (offset !== gesture.last) {
        gesture.last = offset;
        gesture.settledAt = now;
        if (Math.abs(offset - gesture.from) > 0.5) gesture.moved = true;
      }
      if (gesture.moved) x.to(scrollTarget(gesture), follow);
      // Settled: no touch and no scroll movement for a moment.
      if (!touching && gesture.moved && now - gesture.settledAt > 90) {
        const index = Math.max(0, Math.min(items.length - 1, gesture.origin + Math.round((gesture.from - offset) / pitch)));
        recenter();
        select(index, true);
        x.to(slotLeft(index), snap);
      }
    }
    const moving = x.step(dt);
    squash.track(x.value);
    const lifting = lift.step(dt);
    const squashing = squash.step(dt);
    const active = moving || lifting || squashing || touching || pointer !== null || gesture !== null;
    // One forced paint when motion ends lands the exact resting state.
    paint(!active && wasActive);
    wasActive = active;
    if (active) boost.on();
    else boost.off();
    return active;
  }
  const boost = refreshBoost();
  let wasActive = false;
  const loop = scrollSampler(tick);
  const drive = { wake: loop.wake, dispose: loop.dispose };

  function select(i: number, emit: boolean, animate = true) {
    const changed = i !== selected;
    selected = i;
    buttons.forEach((b, k) => {
      b.setAttribute('aria-selected', String(k === i));
      b.tabIndex = k === i ? 0 : -1;
    });
    if (animate && !reducedMotion()) x.to(slotLeft(i), tap);
    else x.snap(slotLeft(i));
    drive.wake();
    if (emit && changed) options.onChange?.(i);
  }

  const events = new AbortController(),
    on = { signal: events.signal },
    passive = { signal: events.signal, passive: true };
  const localX = (clientX: number) => clientX - host.getBoundingClientRect().left;

  // Touch: native scrolling drives the drag; touch events keep flowing while it scrolls.
  scroller.addEventListener(
    'touchstart',
    (e) => {
      // (A tap that only closes a menu isn't a press here.)
      if (e.touches.length !== 1 || absorbing()) return;
      touching = true;
      if (gesture && gesture.moved) {
        // Catching a fling: continue from where the lens is.
        gesture.from = scroller.scrollLeft;
        gesture.origin = indexAt(x.value + face / 2);
      } else {
        const origin = indexAt(localX(e.touches[0].clientX));
        gesture = { origin, from: scroller.scrollLeft, moved: false, settledAt: performance.now(), last: scroller.scrollLeft };
        stretches = bounces(host, 'x');
        if (!reducedMotion()) x.to(slotLeft(origin), tap);
      }
      if (!reducedMotion()) lift.press();
      drive.wake();
    },
    passive,
  );
  const touchEnd = (e: TouchEvent) => {
    if (!touching || e.touches.length) return;
    touching = false;
    lift.release();
    if (gesture && !gesture.moved) {
      const index = gesture.origin;
      recenter();
      select(index, true);
    }
    drive.wake();
  };
  scroller.addEventListener('touchend', touchEnd, passive);
  scroller.addEventListener('touchcancel', touchEnd, passive);
  scroller.addEventListener('scroll', drive.wake, passive);

  // Mouse and pen: pointer events, since a mouse cannot drag a scroller.
  host.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch' || !e.isPrimary || e.button !== 0) return;
      // A press ends a wheel's scroll, which would otherwise settle on its own tab afterwards.
      if (gesture) recenter();
      pointer = e.pointerId;
      startX = e.clientX;
      dragging = false;
      stretches = bounces(host, 'x');
      pressedIndex = indexAt(localX(e.clientX));
      host.setPointerCapture(pointer);
      if (!reducedMotion()) {
        x.to(slotLeft(pressedIndex), tap);
        lift.press();
      }
      drive.wake();
    },
    on,
  );
  host.addEventListener(
    'pointermove',
    (e) => {
      if (pointer !== e.pointerId) return;
      if (Math.abs(e.clientX - startX) > 6) dragging = true;
      if (!dragging) return;
      const lo = slotLeft(0),
        hi = slotLeft(items.length - 1);
      const raw = localX(e.clientX) - face / 2;
      const clamped = Math.max(lo, Math.min(hi, raw));
      x.to(edge(raw, clamped), follow);
      drive.wake();
    },
    on,
  );
  const release = (e: PointerEvent) => {
    if (pointer !== e.pointerId) return;
    pointer = null;
    lift.release();
    if (e.type === 'pointercancel') {
      select(selected, false);
      return;
    }
    const index = dragging ? indexAt(x.value + face / 2) : pressedIndex;
    select(index, true, true);
    if (dragging) x.to(slotLeft(index), snap);
  };
  host.addEventListener('pointerup', release, on);
  host.addEventListener('pointercancel', release, on);
  list.addEventListener(
    'keydown',
    (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      const jump = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1;
      if (!step && jump < 0) return;
      e.preventDefault();
      const next = jump >= 0 ? jump : (selected + step + items.length) % items.length;
      select(next, true);
      buttons[next].focus();
    },
    on,
  );
  const resize = new ResizeObserver(layout);
  resize.observe(host);
  document.fonts?.ready.then(() => drawGlyphs());
  select(selected, false, false);
  layout();

  return {
    lens,
    get selected() {
      return selected;
    },
    select: (i: number) => select(Math.max(0, Math.min(items.length - 1, i)), false),
    /**
     * Change items, label, materials, colors or `onChange` in place. The selection is kept
     * (clamped to the new items). Only `overflow` needs a new bar.
     */
    update(next: TabBarUpdate) {
      options = { ...options, ...next };
      if (next.items) {
        items = next.items;
        buildTabs();
        selected = Math.max(0, Math.min(items.length - 1, selected));
        select(selected, false, false);
      } else if ('label' in next) buildTabs(), select(selected, false, false);
      if ('material' in next) lens.set(barMaterial());
      if ('lens' in next) lensMaterials();
      readColors();
      layout();
    },
    dispose() {
      events.abort();
      resize.disconnect();
      drive.dispose();
      inkDrive.dispose();
      boost.off();
      lens.dispose();
      list.remove();
    },
  };
}
