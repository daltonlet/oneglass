import { Backend } from './backend';
import { backdropDetail, makeOptics, startOptics, type ComposeLayer, type Optics } from './optics';
import { fixedDocumentLens, isViewportFixed } from './fixed-document';
import { promotedLayers, type PromotedLayers } from './promoted';
import { barLayers, laidPicture, paintsOver, type Picture } from './bars';
import { coveredIn } from './carried';
import { touched, touchedAll } from './kept';
import { onPicture, PICTURE_WAIT_MS, picturesArrived, picturesMissed } from './pictures';
import { rasterLive, type Around } from './around';
import { beneath, compact, overlay, geometry, isPageRoot, onImageLoad, raster, readScene, strata, type DisplayList, type Extent, frameChanged, takeFrame } from './scene-reader';
import { onMediaChange, prefersReducedTransparency } from './host-style';
import { lensMaterial, type MaterialChangeOptions } from './lens-material';
import { chromeElastic } from './scroll-elastic';
import { elementScroll } from './scroll-source';
import { onLateLayout, visibleArea } from './viewport';
import {
  contains,
  expand,
  intersects,
  type GlassMaterial,
  type LayerState,
  type LensStartup,
  type Rect,
  type RenderJob,
  type SceneRoot,
  type SourceElement,
  type BackdropReading,
} from './types';
export type { GlassMaterial, LayerState, LensStartup, SceneRoot, SourceElement } from './types';
export type { FrameReport } from './frame-meter';
export type { BackdropTone, ToneOptions } from './tone';
export {
  mixMaterial,
  parameters,
  presets,
  presetNames,
  presetGroups,
  isPresetName,
  resolveMaterial,
  defaults as materialDefaults,
  type MaterialContext,
  type ParameterSpec,
  type GlassPreset,
  type PresetName,
} from './material';
export { fallbackCss } from './fallback-css';
export { createTabBar, tabIcons, type TabBarOptions, type TabBarUpdate, type TabItem } from './tab-bar';
export {
  bindDrag,
  bindPress,
  bindSlider,
  bindSwitch,
  glassThumb,
  thumbHeld,
  thumbRest,
  sliderThumbHeld,
  type DragOptions,
  type GlassDrag,
  type GlassPress,
  type MaterialTarget,
  type PressOptions,
  type SwitchOptions,
  type ThumbOptions,
} from './controls';
export { bindMenu, bindSelect, type MenuOptions, type SelectOptions } from './menu';
export { bindPageControl, bindToolbar, type PageControlOptions } from './toolbar';
export { alertSpring, bindDialog, sheetSpring, type DialogOptions, type GlassDialogBinding } from './dialog';
export {
  bindSegmented,
  segmentLift,
  segmentThumbHeld,
  type GlassSegmented,
  type SegmentedOptions,
} from './segmented';
export {
  bindInput,
  bindStepper,
  type GlassInput,
  type GlassStepper,
  type InputOptions,
  type StepperOptions,
} from './fields';
export {
  anchorPopover,
  bindPopover,
  popoverOpen,
  popoverClose,
  type AnchoredPopover,
  type PopoverBindingOptions,
  type PopoverOptions,
  type PopoverSide,
} from './popover';
export {
  listNavigation,
  pressDragSelect,
  LIST_ITEMS,
  type ListNavigation,
  type ListNavigationOptions,
  type PressDragOptions,
} from './list-navigation';
export type { ScrollSource } from './scroll-source';
export { materialSpring, type MaterialChangeOptions, type MaterialTransition } from './lens-material';
export {
  Spring,
  animator,
  deform,
  lensDeform,
  liftMachine,
  rubberBand,
  bounces,
  softLimit,
  switchLift,
  controlLift,
  selectionLift,
  tabLift,
  lensFlex,
  scrollKeepalive,
  springEasing,
  springTransform,
  touchDisplayBoost,
  type DisplayBoostOptions,
  type SpringEasing,
  type DeformSpec,
  type LiftSpec,
  type SpringSpec,
} from './motion';
import { opticalReach, resolveMaterial, type PresetName } from './material';
import { fixedBackgrounds } from './behind';
import { foundSources, type Sources } from './found';
import { fallbackCss, installFallback, settleWhenLive } from './fallback-css';
import {
  afterMotion,
  covered,
  scrollKeepalive as holdScrollKeepalive,
  touchDisplayBoost as holdDisplayBoost,
} from './motion';
import { bindPress, type PressOptions } from './controls';
import { debugPanel, debugRequested, describe, type DebugPanel, type GlassChange } from './debug';
import { toneWatch, type BackdropTone, type ToneOptions } from './tone';
export type { GlassChange } from './debug';

interface Stats {
  sceneReads: number;
  textMeasurements: number;
  rasterizations: number;
  presented: number;
  discarded: number;
  /** Fixed-lens frames skipped because the tiles under the lens had not arrived. */
  starved: number;
  /** Main-thread milliseconds spent painting fixed-lens tiles. */
  rasterMs: number;
  /** The fixed lens's current scroll lead, in CSS pixels. */
  lead: number;
  /** Smoothed worker milliseconds per fixed-lens draw (CPU side). */
  drawMs: number;
  /** Canvas pixels per CSS pixel of the fixed lenses. */
  outputScale: number;
  /** Times a fixed lens dropped to `transitionScale` for a toolbar transition. */
  reducedScales: number;
  /** Smoothed distance from the touch estimate to each fresh scroll read, in CSS pixels. */
  touchError: number;
  /** The same for the momentum estimate. */
  momentumError: number;
  /** Samples answered from each estimate. */
  touchFrames: number;
  momentumFrames: number;
  /** Backdrop pixels handed to the GPU: flowing lenses' sheets and fixed lenses' tiles. */
  uploads: number;
  uploadBytes: number;
  /** Main-thread milliseconds flowing lenses spent measuring, reading, painting and presenting. */
  flowingMs: number;
  /** Frames flowing lenses presented; `presented` also counts fixed lenses' frames. */
  flowingPresented: number;
  /** Main-thread milliseconds spent reading the DOM into display lists, for every lens. */
  readMs: number;
  /** Main-thread milliseconds flowing lenses spent painting their backdrop sheets (part of `flowingMs`). */
  flowingRasterMs: number;
  /** Full invalidations, by cause: every lens repaints after one. */
  invalidations: Record<string, number>;
  /** Changes confined to a region: only lenses over it repaint. */
  damages: number;
  /** Scroll events from scrollers nested in a scene, each confined to the scroller's box. */
  nestedScrolls: number;
  /** Frames in which a running transition or animation on or near the screen was followed (damaged). */
  animatedFrames: number;
  /** Times a fixed lens planned its tile strip afresh, which repaints every tile. */
  stripPlans: number;
  /** Frames in which an on-screen flowing lens had moved, and of those, frames whose glass for
   * the new place was presented in the same task, so the browser shows glass and element together. */
  movingFrames: number;
  movingOnTime: number;
  /** Fixed-lens tiles painted for the first time under their strip, and painted again (evicted from the ring and back, or stale). */
  tilesFirst: number;
  tilesAgain: number;
  /** Of the tiles painted, those painted only where something kept changing. */
  tileParts: number;
  /** The last 24 repeat tile paints, with why each tile wasn't resident: for device diagnosis. */
  tileTrace: string[];
  /** Times a fixed lens's prefetch switched direction. */
  prefetchFlips: number;
  /** The last planned fixed-lens ring: tile slots, texture pixels per CSS pixel, and the GPU's texture size limit. */
  ringSlots: number;
  ringScale: number;
  maxTextureSize: number;
  /**
   * Promoted layers (engine option `promote`): content moved by a long-running transform animation,
   * drawn apart under fixed glass. `layers` is how many there are now; `promotions` and `demotions`
   * (by cause) count changes, and `refusals` (by cause) animated elements that weren't promoted
   * after a look at their ancestors, content and what the page paints over them; `layerChunks` and
   * `layerMs` count their chunks painted and the main-thread time it took.
   */
  layers: number;
  promotions: number;
  demotions: Record<string, number>;
  refusals: Record<string, number>;
  layerChunks: number;
  layerMs: number;
  /** Main-thread time fixed lenses spent handing painted tiles and chunks to their renderers. */
  handoverMs: number;
  /** Changes that arrived while a full invalidation was still waiting for its read, which covers them. */
  coalesced: number;
  /** The latest fixed-lens tiles that took over 12 ms to paint: where (scene y, height) and when. */
  slowTiles: { ms: number; y: number; height: number; at: number }[];
}
export interface Lens {
  /**
   * Merge fields into the material: `lens.update({ blur: 6 })` keeps everything else. The glass
   * springs from what it shows to the new material; pass `{ transition: false }` to jump (for a
   * material you drive every frame yourself) or a spring (`{ transition: { response: 0.6 } }`).
   */
  update(material: GlassMaterial, options?: MaterialChangeOptions): void;
  /** Replace the material: fields it leaves out return to the preset's or the defaults. Springs as `update` does. */
  set(material: GlassMaterial, options?: MaterialChangeOptions): void;
  /** Re-measure after the element moves in a way observers can't see (a CSS animation). */
  invalidate(): void;
  /** The element's color scheme as the lens last read it. */
  scheme(): 'light' | 'dark';
  /**
   * The backdrop's tone as last measured, when the lens follows it (`LensOptions.tone` or
   * `onTone`); undefined before the first measurement and otherwise.
   */
  tone(): BackdropTone | undefined;
  dispose(): void;
  /** Layered content over a viewport-fixed document lens; absent on other lenses. */
  layers?(state: Omit<LayerState, 'inset'> | null): void;
  glyphs?(source: HTMLCanvasElement | OffscreenCanvas): void;
}
export interface LensOptions {
  /** Let the canvas extend beyond the element by this many CSS pixels (fixed document lens only). */
  overflow?: number;
  /**
   * The lens stays put while the scene's root scrolls beneath it, so it can follow the scroll on
   * the display's schedule from resident tiles. Detected for `position: fixed` hosts; set it for a
   * lens beside an element scroller, such as an app shell's tab bar positioned in a fixed frame.
   */
  fixed?: boolean;
  /** Called when the element's color scheme changes, for content drawn to match it. */
  onScheme?: (dark: boolean) => void;
  /**
   * Follow the tone of what's behind the glass, as iOS 26 glass does to keep its content legible:
   * the lens measures the backdrop it samples and marks its element `data-glass-tone="light"` or
   * `"dark"`, so CSS can switch the content (`[data-glass-tone='dark'] { color: white }`), and
   * calls `onTone` when it changes. The measurement is a tiny read-back on the renderer's thread
   * (the worker's, where there is one), at most every 150 ms while the glass redraws and once
   * after it settles. `onTone` turns it on by itself.
   * @example scene.attachLens(navbar, { preset: 'liquid' }, { tone: true })
   */
  tone?: boolean | ToneOptions;
  /**
   * Called when the backdrop's tone changes (and once when it's first measured), with its
   * luminance. Turns on `tone`.
   * @example { onTone: ({ tone }) => navbar.classList.toggle('on-dark', tone === 'dark') }
   */
  onTone?: (tone: BackdropTone) => void;
  /**
   * Answer a press as iOS 26 glass does (`bindPress`): grow, stretch toward a drag, light up under
   * the pointer and show the material's pressed state. Released with the lens.
   * @example scene.attachLens(button, { variant: 'regular' }, { interactive: true })
   */
  interactive?: boolean | Omit<PressOptions, 'lens'>;
}

/** A lens that answers presses, when its options ask for it; `dispose` lets go of both. */
function pressable(lens: Lens, host: HTMLElement, options: LensOptions): Lens {
  if (!options.interactive) return lens;
  const press = bindPress(host, { ...(options.interactive === true ? {} : options.interactive), lens });
  const dispose = lens.dispose;
  lens.dispose = () => {
    press.dispose();
    dispose.call(lens);
  };
  return lens;
}
/**
 * The engine's progress on a lens, in its host's `data-glass` attribute: `pending` until the first
 * frame, `live` while glass draws, `unavailable` without WebGL 2. Style the states for a fallback
 * (`oneglass/fallback.css` does), and render `data-glass="pending"` in server markup so it applies
 * before the script runs.
 */
export type LensState = 'pending' | 'live' | 'unavailable';
export interface GlassScene {
  /** What the scene reads and scrolls with: the document, or an element scroller. */
  readonly root: SceneRoot;
  attachLens(element: HTMLElement, material?: GlassMaterial, options?: LensOptions): Lens;
  /**
   * Say yourself when a canvas has been drawn, by calling `invalidate`. One that isn't registered is found by
   * itself, looked at now and then, and followed while it changes; videos are followed frame by frame.
   */
  registerSource(element: SourceElement): { invalidate(): void; dispose(): void };
  invalidate(): void;
  dispose(): void;
}
/** A sheet the renderer starts from: its name there, its pixels, and where it is in the scene. */
interface Base {
  id: number;
  canvas: HTMLCanvasElement;
  sheet: Rect;
  revision: number;
}
/**
 * Glass in a panel as other glass needs it. For a panel's own: the sheet it's drawn from, what is laid
 * over that (bars, or all of the panel it opened from), and the glass itself, once it has been drawn.
 * For a field in the panel, that last only, for a menu that opens over it.
 */
interface PanelGlass {
  host: Element;
  base?(): Base | undefined;
  bars: Picture[];
  drawn?: Picture;
  /** The last frame in which a menu over it laid it: its pixels are kept on the GPU then. */
  shownIn: number;
}
/** A flowing lens's frame after `prepare`: render it, check it is still current, then present it. */
/** A change confined to a region of the scene. */
interface Damage {
  version: number;
  rect: Rect;
  /** The bar it stays inside. */
  bar?: Element;
  /** The scroller whose scrolling it is. */
  scroller?: Element;
  /** What slides and holds all that changed; null when that's known to be in nothing that slides. */
  slider?: Element | null;
  /** That it slid is all that changed. */
  slid?: boolean;
}
interface FlowJob {
  /** The lens moved since its last frame (dragged or animated), as opposed to new content. */
  moved: boolean;
  /**
   * For a lens in motion: draw now, on the page, `top` pixels down the canvas such lenses share,
   * so the glass is presented in the same frame as the move. False when it couldn't, and
   * undefined when that path is off or unavailable; `render` is used then.
   */
  renderSync?(top: number): boolean;
  /** The frame's size in pixels. */
  width: number;
  height: number;
  render(): Promise<CanvasImageSource | undefined>;
  check(): boolean;
  /** Present the frame, from `top` pixels down it when it holds several lenses. */
  finish(frame: CanvasImageSource | undefined, current: boolean, top?: number): void;
}
/** A flowing lens, as each frame asks it. */
interface Flow {
  prepare(): FlowJob | undefined;
  /** How much other glass it lies on. */
  lies(): number;
  /** When its last picture was drawn. */
  drawnAt(): number;
}
/** The tallest canvas lenses in motion are drawn on together, in pixels; more take turns. */
const MOVER_HEIGHT = 4096;
/**
 * Lenses that have never been drawn wait for the next frame past this many in one, or this long into
 * it. (Handing a sheet to the worker costs an iPhone about a millisecond on top of painting it.)
 */
const FIRST_PAINTS = 4,
  FIRST_PAINT_MS = 6;
/** Glass up to this area (CSS px) is a control's: a thumb, a selection, a button. */
const SMALL_LENS = 12_000;
/** A popover's glass is drawn as it will be at rest while it's under this share of its full size... */
const GROWING_FROM = 1 / 4;
/** ...and for as long as it moves once two of its frames were this far apart, in ms. */
const GROWING_LATE_MS = 40;
// How long a scroll-driven animation holds still, away from the glass, before it's repainted there.
const SCROLLED_REST_MS = 100;
// How often new animations are looked for while one near the screen is being followed.
const NEWCOMER_MS = 50;
// Elements in a box that overflows, up to which each is asked where it is now (`damageRegion`).
const SPREAD_MAX = 40;
/**
 * Glass that a scroller carries along, over a ground of its own, is drawn again once the scroller has
 * been still for this long, in ms, and as often while it comes in from behind the scroller's edge.
 */
const CARRIED_REST_MS = 100;
/**
 * ...and on a panel's glass, where the page shows through, about this often, in ms: a fifth of the panel's
 * fields on each frame at 120 Hz, and never more than half of them, however late the frames are.
 */
const CARRIED_LATE_MS = 40;
/** How near the scroller's edge a field shows what's beyond the panel, in CSS px. */
const CARRIED_EDGE = 12;
// Glass on something an animation moves goes along with its sheet until the page behind is this far off.
const SLID_MOST = 0.5;
// What's under a lens is costly when its upload waits longer than this for it to be painted. If it's
// animated, it's painted again only this often.
const COSTLY_MS = 4;
const COSTLY_GAP_MS = 1000 / 30;
// How long until such a thing is tried again as a picture of its own, once something was in the way.
const FLOAT_RETRY_MS = 4000;
/** Give or take the pixel that Safari rounds the box of something transformed by, as it moves. */
const sameSize = (a: Rect, b: Rect) => Math.abs(a.width - b.width) < 1.05 && Math.abs(a.height - b.height) < 1.05;
const equalRect = (a: Rect, b: Rect) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
const ignored = (target: Node) => {
  const el = target instanceof Element ? target : target.parentElement;
  if (covered.size) for (const button of covered) if (button.contains(el)) return button;
  return el?.closest('[data-glass-lens],[data-glass-exclude]');
};
/**
 * The attribute and text records in a batch that left their attribute or text as they found it:
 * the value before the batch's first change to it equals the value now. React 19 clears an
 * input's `name` and sets it back, and sets `type` again, every time the input re-renders, and
 * frameworks often write an attribute or text that hasn't changed. On the showcase those writes
 * fully invalidated the scene about ten times per scroll through it, and each full invalidation
 * repainted and uploaded every resident tile of the fixed bars (about 2 GB per round trip at the
 * iPhone's layout, a hitch each time on the phone).
 */
// A style without its scroll timeline's name, which draws nothing: `scrollKeepalive` sets one on a
// scroller as fixed glass over it starts, and the page's own glass read the panel again for it.
const drawn = (style: string | null | undefined) =>
  (style ?? '').replace(/(^|;)\s*scroll-timeline(-name|-axis)?\s*:[^;]*/g, '').replace(/^[\s;]+|[\s;]+$/g, '');
// A style without what only moves the element, or tells a control's CSS how far its thumb is lifted.
const looks = (style: string | null | undefined) =>
  (style ?? '').replace(/(^|;)\s*(transform|translate|rotate|scale|--lift|--lg-corner)\s*:[^;]*/g, '').replace(/^[\s;]+|[\s;]+$/g, '');
// ...and what fades it.
const stays = (style: string | null | undefined) =>
  looks((style ?? '').replace(/(^|;)\s*(opacity|will-change)\s*:[^;]*/g, ''));
function unchanged(records: MutationRecord[]): Set<MutationRecord> {
  const before = new Map<Node, Map<string, string | null>>(),
    same = new Set<MutationRecord>();
  for (const record of records) {
    if (record.type === 'childList') continue;
    const key = record.attributeName ?? '#text';
    let values = before.get(record.target);
    if (!values) before.set(record.target, (values = new Map()));
    if (!values.has(key)) values.set(key, record.oldValue);
  }
  for (const record of records) {
    if (record.type === 'childList') continue;
    const target = record.target,
      now =
        record.type === 'attributes'
          ? (target as Element).getAttributeNS(record.attributeNamespace, record.attributeName!)
          : target.nodeValue;
    const old = before.get(target)!.get(record.attributeName ?? '#text');
    if (old === now || (record.attributeName === 'style' && drawn(old) === drawn(now))) same.add(record);
  }
  return same;
}
/** Within one phase of a flowing frame, every lens shares one read of the viewport and scroll. */
// When the current flowing frame started: time-based state (a rubber band's animation) is read at
// this instant, so a lens's prepare and its later check agree on where it is.
let frameStarted = 0;
// Lenses drawn for the first time in this frame.
let firstPaints = 0;
/**
 * Lenses that a scroller has carried on since they were drawn, and those whose turn it is in this frame, the
 * longest waiting first. (Safari takes as long to copy each lens out of the canvas they share as that canvas
 * is large, so five fields in a frame cost it twenty-five times what one does.)
 */
const carriedOff = new Set<Flow>();
let turns: Flow[] = [];
let frame = 0,
  // The last frame in which something costly was painted under a lens.
  costlyIn = -Infinity,
  // True while a flowing frame's prepare or check phase runs; outside it, reads are fresh.
  phasing = false,
  viewportAt = -1,
  viewportRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
const frameViewport = (): Rect => {
  if (!phasing || viewportAt !== frame) {
    viewportAt = frame;
    viewportRect = visibleArea();
  }
  return viewportRect;
};
/**
 * Elements a time-based animation is moving now (Web Animations, CSS animations and transitions;
 * not scroll-driven or endless ones), read at most once per flowing frame.
 */
let animatedAt = -1,
  animatedTargets: Element[] = [];
// Properties whose animation can't move or resize anything, so a lens under it stays put: the
// fallback's own fade (background color and backdrop filter on a host going live) counted as
// motion and rendered every lens on the page thread for 0.3 s after its first frame.
const STILL = /^(opacity|visibility|color|background|backdrop-filter|-webkit-backdrop-filter|filter|box-shadow|text-shadow|outline|border-color|border-(top|right|bottom|left)-color|fill|stroke|caret-color|accent-color|text-decoration|--)/;
// Looked up on every frame an animation runs, and reading keyframes builds them anew each time; a
// quarter second is soon enough to notice `setKeyframes`.
const knownProperties = new WeakMap<KeyframeEffect, { properties: string[]; until: number }>();
const animatedProperties = (animation: Animation, effect: KeyframeEffect) => {
  const now = performance.now(),
    known = knownProperties.get(effect);
  if (known && now < known.until) return known.properties;
  const properties = readProperties(animation, effect);
  knownProperties.set(effect, { properties, until: now + 250 });
  return properties;
};
const readProperties = (animation: Animation, effect: KeyframeEffect) => {
  const transition = (animation as Animation & { transitionProperty?: string }).transitionProperty;
  return transition
    ? [transition]
    : effect
        .getKeyframes()
        .flatMap((frame) => Object.keys(frame))
        .filter((key) => !['offset', 'computedOffset', 'easing', 'composite'].includes(key))
        .map((key) => key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()));
};
const movesAnything = (animation: Animation, effect: KeyframeEffect) =>
  animatedProperties(animation, effect).some((property) => !STILL.test(property));
// These move their own element but nothing around it.
const OWN = /^(transform|translate|rotate|scale)$/;
/** Whether `el` can be seen at all, as far as its and its ancestors' styles go. */
const shows = (el: Element | null) =>
  !el ||
  typeof el.checkVisibility !== 'function' ||
  // Both spellings: older browsers know only the first pair.
  el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true });
/** How much of `target` its running animations change, for pictures of it and what's around it (`kept.ts`). */
const animatedReach = (target: Element) =>
  target
    .getAnimations()
    .every(
      (a) =>
        a.playState !== 'running' ||
        (a.effect instanceof KeyframeEffect &&
          animatedProperties(a, a.effect).every((property) => OWN.test(property) || property === 'opacity' || property === 'filter')),
    )
    ? 'moved'
    : 'inside';
/** Whether the running animations of `target` do nothing but move it (as far as their properties say). */
const slidesOnly = (target: Element) =>
  target
    .getAnimations()
    .every(
      (a) =>
        a.playState !== 'running' ||
        (a.effect instanceof KeyframeEffect && animatedProperties(a, a.effect).every((property) => /^(transform|translate)$/.test(property))),
    );
/** Whether the running animations of `target` can change the layout around it. */
const animatesLayout = (target: Element) =>
  target
    .getAnimations()
    .some(
      (a) =>
        a.playState === 'running' &&
        !(
          a.effect instanceof KeyframeEffect &&
          animatedProperties(a, a.effect).every((property) => STILL.test(property) || OWN.test(property))
        ),
    );
const frameAnimated = (): Element[] => {
  if (phasing && animatedAt === frame) return animatedTargets;
  animatedAt = frame;
  animatedTargets = [];
  if (typeof document.getAnimations !== 'function') return animatedTargets;
  for (const animation of document.getAnimations()) {
    const effect = animation.effect;
    if (
      animation.playState === 'running' &&
      animation.timeline === document.timeline &&
      effect instanceof KeyframeEffect &&
      effect.target &&
      Number.isFinite(Number(effect.getComputedTiming().endTime)) &&
      movesAnything(animation, effect)
    )
      animatedTargets.push(effect.target);
  }
  return animatedTargets;
};
export interface GlassEngineOptions {
  /**
   * Render in a worker through a transferred canvas when the browser supports it.
   * @default true
   */
  worker?: boolean;
  /**
   * Extrapolate the sampled scroll offset for the fixed document lens.
   * @default true
   */
  scrollPrediction?: boolean;
  /**
   * Delay between reading the page's scroll offset and the glass frame reaching the display, in
   * milliseconds. Prediction leads the backdrop by the measured scroll velocity times this delay.
   * The default, 0, presents the sampled offset as is; in macOS Safari the worker-presented frame
   * already tracks the page closely. Raise it only after checking on the target device.
   * @default 0
   */
  scrollLatency?: number;
  /**
   * Byte ceiling for the fixed lens's resident document texture.
   * @default 50331648 (48 MB)
   */
  textureBudget?: number;
  /**
   * Highest canvas pixels per CSS pixel for fixed lenses. 3 follows a 3× phone exactly; 2 draws
   * 44% of the pixels there, which suits frosted glass.
   * @default 3
   */
  maxOutputScale?: number;
  /**
   * While a viewport-fixed lens exists, hold a scroll-driven CSS animation that keeps iOS
   * Safari delivering fresh scroll offsets to the main thread during toolbar transitions.
   * See `scrollKeepalive` in motion.ts.
   * @default true
   */
  scrollKeepalive?: boolean;
  /**
   * Canvas pixels per CSS pixel for fixed lenses while an iOS toolbar transition moves the
   * viewport or the lens, or false (the default) to keep `maxOutputScale` throughout. The scale
   * drops once per transition and returns once the page is still.
   * @default false
   */
  transitionScale?: number | false;
  /**
   * While any glass exists on iOS, keep ProMotion at full rate from each touch until a second after
   * the page stops scrolling, so the glass gets a fresh scroll offset every frame, and controls and
   * dragged glass move at the display's rate (default true). See `touchDisplayBoost` in motion.ts.
   * @default true
   */
  displayBoost?: boolean;
  /**
   * During slow scrolling, recover fixed lenses' backdrop position between whole-pixel scroll
   * reads (WebKit rounds `scrollY` to CSS pixels), within half a pixel of the read (default true).
   * @default true
   */
  subpixelScroll?: boolean;
  /**
   * While one finger drags the page, move fixed lenses' backdrops with the finger between stale
   * scroll reads; iOS moves the page one-to-one with it (default true). See `scrollAssist`.
   * @default true
   */
  touchAssist?: boolean;
  /**
   * After a touch release, carry fixed lenses' backdrops one frame on at the latest read speed
   * when a scroll read is stale (default true). See `scrollAssist`.
   * @default true
   */
  momentumAssist?: boolean;
  /**
   * Honor the system's reduced-transparency setting (`prefers-reduced-transparency: reduce`):
   * glass turns nearly opaque in the scheme's background color, as on iOS.
   * @default true
   */
  reducedTransparency?: boolean;
  /**
   * Add the fallback rules (`oneglass/fallback.css`) to the page: frosted CSS glass, at the
   * material's blur, until each lens draws and wherever WebGL 2 is missing, fading out as the glass
   * fades in. Set false to style the `data-glass` states yourself.
   * @default true
   */
  fallback?: boolean;
  /**
   * Draw content that a long-running transform animation moves (an endless marquee, a carousel)
   * as a layer of its own under fixed glass, as a browser's compositor does: painted once, then
   * moved by its transform on each frame the glass draws. Without it, the glass repaints and
   * uploads the tiles under it on every frame of the animation. See `promotedLayers`.
   * @default true
   */
  promote?: boolean;
  /**
   * Show the debug panel: how long the glass took to appear, the page's and the glass's frame
   * rates, the glass's main-thread time, and which changes to the page made it repaint, with a
   * Copy button for a plain-text report. Left unset, the panel opens when the page's URL has
   * `?glass-debug` (or localStorage has `oneglass-debug` set to `1`); false keeps it closed even
   * then. `engine.debug()` and `__oneglass.debug()` in the console open it at any time.
   */
  debug?: boolean;
}
export function createGlassEngine({
  worker = true,
  scrollPrediction = true,
  scrollLatency = 0,
  textureBudget = 48 * 1024 * 1024,
  maxOutputScale = 3,
  scrollKeepalive = true,
  transitionScale = false,
  displayBoost = true,
  subpixelScroll = true,
  touchAssist = true,
  momentumAssist = true,
  reducedTransparency = true,
  fallback = true,
  promote = true,
  debug,
}: GlassEngineOptions = {}) {
  if (fallback) installFallback();
  let nextId = 0,
    queued = false,
    running = false,
    again = false,
    disposed = false;
  const frames = new Set<Flow>(),
    scenes = new Set<GlassScene>();
  const counters: Stats = {
    sceneReads: 0,
    textMeasurements: 0,
    rasterizations: 0,
    presented: 0,
    discarded: 0,
    starved: 0,
    rasterMs: 0,
    lead: 0,
    drawMs: 0,
    outputScale: 0,
    reducedScales: 0,
    touchError: 0,
    momentumError: 0,
    touchFrames: 0,
    momentumFrames: 0,
    uploads: 0,
    uploadBytes: 0,
    flowingMs: 0,
    flowingPresented: 0,
    readMs: 0,
    flowingRasterMs: 0,
    invalidations: {},
    damages: 0,
    nestedScrolls: 0,
    animatedFrames: 0,
    stripPlans: 0,
    movingFrames: 0,
    movingOnTime: 0,
    tilesFirst: 0,
    tilesAgain: 0,
    tileParts: 0,
    tileTrace: [],
    prefetchFlips: 0,
    ringSlots: 0,
    ringScale: 0,
    maxTextureSize: 0,
    layers: 0,
    promotions: 0,
    demotions: {},
    refusals: {},
    layerChunks: 0,
    layerMs: 0,
    handoverMs: 0,
    coalesced: 0,
    slowTiles: [],
  };
  const sceneLayers = new Set<PromotedLayers>();
  // What made the glass repaint, kept only while the debug panel is open.
  const changes: GlassChange[] = [];
  let panel: DebugPanel | undefined;
  // Full repaints and region repaints are kept apart, so a stream of one doesn't hide the other.
  const fullChanges: GlassChange[] = [];
  const note = (kind: GlassChange['kind'], reason: string, detail?: string) => {
    if (!panel) return;
    const log = kind === 'full' ? fullChanges : changes;
    log.push({ at: performance.now(), kind, reason, detail });
    if (log.length > 48) log.shift();
  };
  // Every attached lens, for `stats().attached`.
  const hosts = new Map<HTMLElement, { kind: 'fixed' | 'flowing'; startup: LensStartup }>();
  const lensName = (host: HTMLElement) =>
    host.id || host.getAttribute('aria-label') || host.className.split(' ')[0] || host.tagName.toLowerCase();
  function wake() {
    if (disposed || document.hidden || !frames.size) return;
    if (running) {
      again = true;
      return;
    }
    if (!queued) {
      queued = true;
      // After the controls have moved in this frame, so a thumb's glass is drawn where it is now.
      afterMotion(async () => {
        queued = false;
        if (disposed) return;
        running = true;
        try {
          await drawFlowing();
        } finally {
          running = false;
          // While a lens is in motion, draw every frame: waiting for its next style change to ask
          // for a frame lands a frame late, so the glass would only catch up on every other one.
          if (again || performance.now() < motionUntil) {
            again = false;
            wake();
          }
        }
      });
    }
  }
  /**
   * One frame of every flowing lens, in phases, so layout is read in batches rather than between
   * one lens's canvas writes and the next lens's reads: every lens measures, reads and paints;
   * then each renders in turn (the renderer serializes); then every lens checks its frame is
   * still current (reads); then every lens presents (writes). On the main-thread renderer each
   * frame is the shared canvas, so it is presented before the next render reuses it.
   */
  async function drawFlowing() {
    frame++;
    let started = performance.now();
    const share = Math.min(1 / 2, Math.max(1 / 5, (started - frameStarted) / CARRIED_LATE_MS));
    frameStarted = started;
    firstPaints = 0;
    turns = [...carriedOff].sort((a, b) => a.drawnAt() - b.drawnAt()).slice(0, Math.ceil(carriedOff.size * share));
    carriedOff.clear();
    const jobs: FlowJob[] = [];
    phasing = true;
    try {
      // Glass that lies on other glass after it: it shows what that draws in this frame.
      for (const flow of [...frames].sort((a, b) => a.lies() - b.lies())) {
        const job = flow.prepare();
        if (job) jobs.push(job);
      }
    } finally {
      phasing = false;
    }
    // Glass presented before the frame's first macrotask yield shows with the element's move.
    let synchronous = true;
    setTimeout(() => (synchronous = false));
    const presentMoved = (job: FlowJob, frame: CanvasImageSource | undefined, current: boolean, top?: number) => {
      job.finish(frame, current, top);
      if (job.moved && frame && current && synchronous) counters.movingOnTime++;
    };
    counters.movingFrames += jobs.filter((job) => job.moved).length;
    // Lenses in motion first, synchronously: their glass reaches the screen with their move. All of
    // them are drawn on one canvas, one below the other, before any is copied to its own: a WebGL
    // draw after a copy waits for the GPU to finish the copy, so drawing and copying in turn cost
    // Safari 5 ms a frame for three small lenses, and this costs it 0.2. (Nothing runs in between
    // that could move a lens, so there is nothing to check before presenting.)
    const waiting = jobs.filter((job) => !job.renderSync);
    let moving = jobs.filter((job) => job.renderSync);
    while (moving.length) {
      const page = moverRenderer();
      if (!page) {
        waiting.push(...moving);
        break;
      }
      let width = 0,
        height = 0,
        count = 0;
      const tops: number[] = [];
      for (const job of moving) {
        if (count && height + job.height > MOVER_HEIGHT) break;
        tops.push(height);
        width = Math.max(width, job.width);
        height += job.height;
        count++;
      }
      sizeMover(page.canvas, width, height);
      const batch = moving.slice(0, count);
      moving = moving.slice(count);
      const drawn = batch.map((job, i) => job.renderSync!(tops[i]));
      batch.forEach((job, i) => {
        if (drawn[i]) presentMoved(job, page.canvas, true, tops[i]);
        else waiting.push(job);
      });
    }
    const settled: { job: FlowJob; frame: CanvasImageSource | undefined }[] = [];
    for (const job of waiting) {
      const onPage = shared?.mode === 'main';
      if (!onPage) counters.flowingMs += performance.now() - started;
      const frame = await job.render();
      if (!onPage) started = performance.now();
      if (frame && !(typeof ImageBitmap !== 'undefined' && frame instanceof ImageBitmap))
        presentMoved(job, frame, job.check());
      else settled.push({ job, frame });
    }
    // The checks read where each lens is now, after the renders; not the frame's first reads.
    frame++;
    phasing = true;
    let current: boolean[];
    try {
      current = settled.map(({ job, frame }) => !!frame && job.check());
    } finally {
      phasing = false;
    }
    settled.forEach(({ job, frame }, i) => presentMoved(job, frame, current[i]));
    counters.flowingMs += performance.now() - started;
  }
  // Shared by reference with the fixed document lens so `tune` applies immediately.
  const fixedOptions = {
    worker,
    prediction: scrollPrediction,
    latency: scrollLatency,
    textureBudget,
    maxOutputScale,
    transitionScale: transitionScale as number | false,
    measureFrames: false,
    subpixel: subpixelScroll,
    touch: touchAssist,
    momentum: momentumAssist,
  };
  const reduce = () => reducedTransparency && prefersReducedTransparency();
  const engineEvents = new AbortController();
  // A system scheme or transparency change re-resolves every lens's material.
  onMediaChange(() => {
    for (const scene of scenes) scene.invalidate();
  }, engineEvents.signal);
  // A CSS background image the reader asked for has arrived: paint it in.
  const stopImages = onImageLoad(() => {
    for (const scene of scenes) scene.invalidate();
  });
  engineEvents.signal.addEventListener('abort', stopImages);
  let shared: Backend | undefined;
  // Until when a flowing lens counts as in motion (300 ms after its last move).
  let motionUntil = -Infinity;
  /**
   * The page-thread renderer for lenses in motion (dragged or animated). A worker frame arrives a
   * frame or more after the move that asked for it, so moving glass trailed its element; drawn
   * here, from the lens's resident sheet, it is presented in the frame that moved it. Created on
   * first use; null once unavailable (no WebGL 2, or its context was lost).
   */
  let mover:
    | {
        canvas: HTMLCanvasElement;
        optics: ReturnType<typeof makeOptics>;
        uploaded: Map<number, number>;
        /** The revision of each picture it holds (`Picture`: a bar, or glass that other glass lies on). */
        pictures: Map<string, number>;
      }
    | null
    | undefined;
  // Its context and programs, compiling ahead of it.
  let moverStart: { canvas: HTMLCanvasElement; optics: ReturnType<typeof startOptics> } | undefined;
  const startMover = () => {
    if (moverStart) return moverStart;
    const canvas = document.createElement('canvas');
    return (moverStart = { canvas, optics: startOptics(canvas) });
  };
  function moverRenderer() {
    if (mover !== undefined) return mover;
    try {
      const { canvas, optics: started } = startMover();
      const optics = makeOptics(canvas, true, started);
      canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        mover = null;
        // Only it lays bars over a sheet: without it they're painted into the sheet again.
        for (const scene of scenes) scene.invalidate();
      });
      mover = { canvas, optics, uploaded: new Map(), pictures: new Map() };
    } catch {
      mover = null;
    }
    return mover;
  }
  /**
   * Room for a batch of lenses, in steps, so a lens that grows (a menu opening) seldom resizes it. It
   * shrinks at once when it's far too large: copying a lens out of it costs Safari by the whole canvas.
   */
  function sizeMover(canvas: HTMLCanvasElement, width: number, height: number) {
    const wasteful = canvas.width * canvas.height > 8 * width * height;
    if (canvas.width >= width && canvas.height >= height && !wasteful) return;
    const room = (now: number, need: number) => Math.max(wasteful ? 0 : now, Math.ceil(need / 64) * 64);
    const w = room(canvas.width, width),
      h = room(canvas.height, height);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
  }
  /**
   * Build the page-thread renderer while the page is idle, before a lens needs it: built in the
   * first frame that moves a lens (a menu growing open, a drag starting), its context and shaders
   * cost 58 ms in headless WebKit and about 200 ms in Chromium, and a menu's first opening showed
   * no glass (the CSS fallback) until they were ready. One tiny draw makes the driver compile the
   * lens and frost shaders too.
   *
   * With glass in a dialog or popover (`panels`), it then rehearses what an opening panel draws
   * with: layers over a sheet, the second frost, a copy of the glass for the glass on it, and the
   * tone. A page's first select opened with a frame of 100 ms in Safari, and its second didn't. A
   * step at a time, and each only once what it needs has compiled: a step that returns false is
   * tried again, for up to 5 s.
   */
  const warmed = { renderer: false, panels: false };
  const warming: (() => boolean | void)[] = [];
  let warmingSince = 0;
  function warm() {
    const step = warming[0];
    if (disposed || mover === null || !step) return;
    // (Never in a frame that's busy with glass on the move.)
    if (performance.now() > motionUntil) {
      warmingSince ||= performance.now();
      let again = false;
      try {
        again = step() === false && performance.now() - warmingSince < 5000;
      } catch {
        // Built again on first use.
      }
      if (!again) {
        warming.shift();
        warmingSince = 0;
      }
    }
    if (warming.length) window.setTimeout(whenIdle, 60);
  }
  // (Safari has no `requestIdleCallback`.)
  const idle = (window as Partial<Pick<Window, 'requestIdleCallback'>>).requestIdleCallback;
  const whenIdle = () => (idle ? idle.call(window, warm, { timeout: 2000 }) : warm());
  function warmMover(panels: boolean) {
    const steps: typeof warming = [];
    // About a menu panel's size, so the drawing and frost buffers are allocated too.
    const box = { x: 20, y: 20, width: 264, height: 300 },
      sheet = { x: 0, y: 0, width: 320, height: 400 };
    const job = (preset: PresetName): RenderJob => ({
      id: -1,
      revision: 0,
      sheet,
      lens: box,
      clip: box,
      scale: Math.min(window.devicePixelRatio || 1, 2),
      material: { ...resolveMaterial({ preset }, { dark: false, size: box }), ...(preset === 'liquid' && { blur: 2 }) },
    });
    const seed = () => Object.assign(document.createElement('canvas'), { width: sheet.width, height: sheet.height });
    if (!warmed.renderer && mover === undefined)
      steps.push(
        () => mover !== undefined || startMover().optics.done(),
        () => {
          moverRenderer()?.optics.draw(job('liquid'), seed());
          mover?.optics.drop(-1);
        },
      );
    warmed.renderer = true;
    if (panels && !warmed.panels) {
      warmed.panels = true;
      steps.push(
        () => moverRenderer()?.optics.start(),
        () => {
          const page = moverRenderer();
          if (!page) return;
          const { optics, canvas } = page;
          optics.chunk('warm', seed());
          const layer: ComposeLayer = {
            matrix: [1, 0, 0, 1, 0, 0],
            clip: sheet,
            alpha: 1,
            chunks: [{ key: 'warm', rect: sheet }],
          };
          const need = { x: 10, y: 10, width: 300, height: 380 };
          const drawn = optics.draw({ ...job('regular'), laid: { need, layers: [layer] } }, seed(), 0);
          optics.capture('warm', box.width, box.height, 0);
          optics.tone(drawn, () => {});
          seed().getContext('2d')?.drawImage(canvas, 0, 0);
          optics.dropChunk('warm');
          optics.drop(-1);
        },
      );
    }
    if (!steps.length) return;
    warming.push(...steps);
    if (warming.length === steps.length) window.setTimeout(whenIdle, idle ? 0 : 300);
  }
  // Every viewport-fixed document lens has its own surface and resident tiles.
  const fixedLenses = new Set<ReturnType<typeof fixedDocumentLens>>();
  let releaseBoost: (() => void) | undefined;
  /** Held for controls and panels too: a thumb under a finger is drawn once per frame of the page. */
  const lensesChanged = () => {
    if (hosts.size && !disposed) {
      if (displayBoost) releaseBoost ??= holdDisplayBoost();
      return;
    }
    releaseBoost?.();
    releaseBoost = undefined;
  };
  function sharedBackend() {
    return (shared ??= new Backend(worker, () => {
      for (const scene of scenes) scene.invalidate();
      wake();
    }));
  }
  function createScene({ root = document }: { root?: SceneRoot } = {}): GlassScene {
    if (disposed) throw Error('Glass engine has been disposed');
    const element = root instanceof Document ? root.documentElement : root;
    const abort = new AbortController(),
      { signal } = abort;
    const sources: Sources = new Set<SourceElement>(),
      sourceStops = new Map<SourceElement, () => void>();
    const lenses = new Map<
      HTMLElement,
      {
        handle: Lens;
        hide(): void;
        scroll(): void;
        invalidate?(): void;
        damage?(rect: Rect, reason?: string, elements?: Map<Element, Extent | undefined>): void;
        live(source: SourceElement): void;
        /** This scroller around the lens moved it within its scene. */
        moved?(scroller: Element): void;
        /** Whether a flowing lens on screen painted from `rect`. */
        shows?(rect: Rect): boolean;
        /** Whether its host is where the layout had it when it was last drawn. */
        kept?(): boolean;
      }
    >();
    /**
     * Lenses showing what is around them inside other glass (see `beneath`), or a panel under theirs, called with whatever
     * changes in there, which is otherwise no change to the scene. Only while they show it: a
     * control's thumb at rest is opaque.
     */
    const insiders = new Set<(changed: Node, how?: { glassAt?: Rect; scrolled?: boolean; within?: Element }) => void>();
    /** The glass a change stays inside of: nothing around it can have moved. */
    const staysWithin = (changed: Node) => {
      const glass = (changed instanceof Element ? changed : changed.parentElement)?.closest<HTMLElement>('[data-glass-lens]');
      return glass && lenses.get(glass)?.kept?.() ? glass : undefined;
    };
    let version = 0,
      // The version since which page lenses are known to be where they were measured.
      placedSince = 0,
      dead = false;
    // This scene's fixed lenses, and its promoted layers (see `promotedLayers`).
    const sceneFixed = new Set<ReturnType<typeof fixedDocumentLens>>();
    let layersVersion = 0;
    const layers = promotedLayers(
      root,
      sources,
      counters,
      (elements) => {
        layersVersion++;
        // Where they painted in the tiles; what's around them is measured without them from now on, or
        // with them again.
        const were = new Map(elements.map((el) => [el, placeIn(el, false)]));
        for (const el of elements) forgetEmpty(el, false);
        for (const fixed of sceneFixed) fixed.relayer(were);
      },
      () => extents(documentExtents),
    );
    sceneLayers.add(layers);
    let geometryAt = -1,
      geometryValue: ReturnType<typeof geometry> | undefined;
    /** The scene's scroll and port, read once per phase of a flowing frame. */
    const frameGeometry = () => {
      if (!phasing || geometryAt !== frame || !geometryValue) {
        geometryAt = frame;
        geometryValue = geometry(root);
      }
      return geometryValue;
    };
    /**
     * Where each subtree paints, from the reads so far (one map per kind of read): a later read
     * skips subtrees outside its area. A full invalidation starts them afresh; damage drops only
     * the subtrees it touches (and so their ancestors, whose extents contain theirs), so content
     * animating in one place doesn't make every read walk the whole page again.
     */
    let extentsFull = -1;
    const flowExtents = new Map<Element, Extent>(),
      documentExtents = new Map<Element, Extent>();
    // What the document's reads last said of an element whose extent was dropped since: where the
    // tiles that haven't been painted since still show it. (Weak: a page that swaps logos for hours
    // removes thousands of elements.)
    let formerExtents = new WeakMap<Element, Extent>(),
      // The same for the flowing glass's reads.
      formerFlow = new WeakMap<Element, Extent>();
    const extents = (map: Map<Element, Extent>) => {
      if (extentsFull !== fullAt) {
        flowExtents.clear();
        documentExtents.clear();
        formerExtents = new WeakMap();
        formerFlow = new WeakMap();
        extentsFull = fullAt;
      }
      return map;
    };
    const dropExtent = (map: Map<Element, Extent>, el: Element) => {
      const extent = map.get(el);
      if (extent === undefined) return;
      if (map === flowExtents) formerFlow.set(el, extent);
      else if (sceneFixed.size) formerExtents.set(el, extent);
      map.delete(el);
    };
    const forgetExtents = (rect: Rect) => {
      for (const map of [flowExtents, documentExtents])
        for (const [el, extent] of map) if (extent && intersects(extent, rect)) dropExtent(map, el);
    };
    /**
     * Where `el` painted when the document was last read, or paints now (`fresh`): its own extent, or
     * that of the nearest element around it that has one, which holds it (one just added has none).
     */
    const placeIn = (el: Element, fresh: boolean): Extent | undefined => {
      const known = extents(documentExtents);
      if (fresh && !el.isConnected) return false;
      for (let at: Element | null = el; at; at = at.parentElement) {
        const extent = known.get(at) ?? (fresh ? undefined : formerExtents.get(at));
        if (extent !== undefined) return extent;
      }
      return undefined;
    };
    /**
     * Where `el` was painted with everything in it, by the last reads that came by; undefined where that
     * can't be told. (The recorded boxes don't say: reads of single tiles leave them as they were.)
     */
    const paintedIn = (el: Element): Rect[] | undefined => {
      const places = [
        extents(documentExtents).get(el) ?? formerExtents.get(el),
        extents(flowExtents).get(el) ?? formerFlow.get(el),
      ];
      // (Something no read came by isn't in any glass.)
      return places.includes(null) ? undefined : places.filter((place): place is Rect => !!place);
    };
    /**
     * Where `el` was painted and where it is now, after a script changed nothing but its transform or its
     * opacity: that moves nothing around it. What hangs out of it (a shadow, a label) comes along. Undefined
     * where that isn't known. Told as a change to what's around it, one chip that Motion moves on every
     * frame had the whole section repainted under the glass.
     */
    const movedPlace = (el: Element, faded: boolean, world: { x: number; y: number }): Rect | false | undefined => {
      const places = [
        extents(documentExtents).get(el) ?? formerExtents.get(el),
        extents(flowExtents).get(el) ?? formerFlow.get(el),
      ].filter((place) => place !== undefined);
      if (!places.length) return undefined;
      let region: Rect | false = false;
      for (const place of places) {
        if (place === false && !faded) continue; // (Transparent, and it still is.)
        if (!place || !place.box) return undefined;
        const { box } = place,
          r = el.getBoundingClientRect();
        const hangs = Math.max(0, box.x - place.x, box.y - place.y, place.x + place.width - box.x - box.width, place.y + place.height - box.y - box.height),
          grown = Math.max(1, box.width ? r.width / box.width : 1, box.height ? r.height / box.height : 1);
        const now = expand({ x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height }, hangs * grown + 2);
        region = unite(region || undefined, unite(now, place));
      }
      return region;
    };
    /**
     * What painted nothing has no place a region could meet: hidden, or transparent. After a change to
     * `el` it may paint, and so may what holds it; after one that restyles what's in it too (`inside`),
     * so may that. Without this, a sheet opened by an attribute was never read: fields in it showed the
     * page behind it.
     */
    const forgetEmpty = (el: Element, inside: boolean) => {
      for (const map of [flowExtents, documentExtents]) {
        for (let at: Element | null = el; at; at = at.parentElement) dropExtent(map, at);
        if (inside) for (const [other, extent] of map) if (extent === false && el.contains(other)) dropExtent(map, other);
      }
    };
    // Fixed lenses share one document display list per content version.
    let documentCache: { version: number; layers: number; area: Rect; list: DisplayList } | undefined;
    // Headers and tab bars, painted apart from the page behind flowing glass.
    const bars = barLayers(root, sources, counters, { version: () => version, affected, wake });
    const dropPictures = (keys: string[]) => {
      for (const key of keys) {
        mover?.optics.dropChunk(key);
        mover?.pictures.delete(key);
      }
    };
    // The glass of open panels, for the glass in them.
    const panelGlass = new Map<Element, PanelGlass>();
    /**
     * Popovers growing open or closing (`anchorPopover`): where each is now and will be at rest, on the
     * screen, and whether its glass is drawn as it will be there (`whole`).
     *
     * Glass is drawn for the size it has now, so its corners and rim keep their size as a panel grows.
     * But the browser goes on scaling the panel when the page is late, and with it the last picture. On an
     * iPhone a list opened with a frame of 160 ms, and its glass was the first picture, a circle of 18 px,
     * blown up to 340. Drawn at its full size, a picture is right at any scale but for its corners. So
     * that's what a panel starts with, and what it keeps once the page has fallen behind; nothing has
     * to be drawn again then either.
     */
    const growths = new WeakMap<Element, { frame: number; at: number; now: Rect; box: Rect; late: boolean; whole: boolean }>();
    // Backgrounds that stay while the page scrolls over them, for this scene's fixed glass.
    const fixedBehind = isPageRoot(root) ? fixedBackgrounds(root, sources) : undefined;
    let behindTimer = 0;
    function lookBehind(delay = 100) {
      behindTimer ||= window.setTimeout(() => {
        behindTimer = 0;
        if (!dead && fixedBehind?.look()) invalidate('behind');
      }, delay);
    }
    /** Something changed there: tell the glass that shows what's behind the page, if it's part of that. */
    function stirred(elements: Iterable<Element>) {
      if (fixedBehind?.size() && fixedBehind.touches(elements)) for (const fixed of sceneFixed) fixed.behind();
    }
    function documentList(area: Rect, tile = false) {
      if (tile) {
        // One tile's area, read afresh: subtrees the scene knows paint elsewhere are skipped, as in
        // full reads. Walking every element's style for each tile cost about a millisecond a tile
        // on a 1,500-element page, twice a frame under an animation.
        const started = performance.now();
        const list = readScene(root, area, sources, {
          skipFixed: true,
          fixed: fixedBehind,
          extents: extents(documentExtents),
          promoted: layers.skip,
        });
        counters.readMs += performance.now() - started;
        // A layer that just joined is checked against what the page paints over it here, since
        // joining no longer reads the whole page.
        layers.fromRead(list, area);
        return { list, read: true };
      }
      const fresh = documentCache?.version === version && documentCache.layers === layersVersion;
      if (fresh && contains(documentCache!.area, area)) return { list: documentCache!.list, read: false };
      const prior = fresh ? documentCache!.area : undefined;
      const union = prior
        ? (() => {
            const x = Math.min(prior.x, area.x),
              y = Math.min(prior.y, area.y);
            return {
              x,
              y,
              width: Math.max(prior.x + prior.width, area.x + area.width) - x,
              height: Math.max(prior.y + prior.height, area.y + area.height) - y,
            };
          })()
        : area;
      const started = performance.now();
      const list = readScene(root, union, sources, {
        skipFixed: true,
        fixed: fixedBehind,
        boxes,
        extents: extents(documentExtents),
        promoted: layers.skip,
      });
      counters.readMs += performance.now() - started;
      readDone(union);
      if (fixedBehind?.met.size) lookBehind(0);
      documentCache = { version, layers: layersVersion, area: union, list };
      layers.fromRead(list);
      return { list, read: true };
    }
    /**
     * Flowing lenses share one display list per content version: the first lens to need one reads
     * the viewport with a margin (and its own area), and the rest paint from it. A list that holds
     * fixed or sticky content depends on the scroll position, so it is read again when that moves.
     */
    let flowingCache: { version: number; area: Rect; list: DisplayList; x: number; y: number } | undefined;
    /**
     * Whether glass over a video or canvas may be painted again, once that has held the page up: Safari has
     * it wait while its graphics process converts a frame. Together they get a quarter of the time, and the
     * one that has waited longest goes first.
     */
    const liveQueue = new Map<number, number>();
    let liveAfter = 0;
    function liveTurn(id: number) {
      const now = performance.now();
      // (One that has stopped asking is off the screen, or gone.)
      for (const [other, asked] of liveQueue) if (now - asked > 250) liveQueue.delete(other);
      const next = liveQueue.keys().next().value;
      if (now >= liveAfter && (next === undefined || next === id)) return liveQueue.delete(id), true;
      liveQueue.set(id, now);
      return false;
    }
    function flowingList(need: Rect, sheet: Rect, world: { x: number; y: number; clip: Rect }, steady = false) {
      const c = flowingCache;
      // Still good for a lens when nothing has changed under its sheet since: with a spinner turning
      // elsewhere on the page, every lens scrolling into view otherwise read the page again.
      if (
        c &&
        !affected(c.version, sheet, c.list.bars) &&
        contains(c.area, need) &&
        !(c.list.scrollSensitive && (c.x !== world.x || c.y !== world.y))
      )
        return c.list;
      // Only animations have changed the page since that read, some under this sheet: read what the
      // sheet shows and keep the shared list for the rest. A button beside a spinner otherwise read
      // three screens of page on every frame. So does content that changes frame after frame under
      // one lens (`steady`), a slider's fill under its thumb.
      if (
        c &&
        (animatedOnly(c.version) || (steady && !unread && fullAt <= c.version)) &&
        contains(c.area, sheet) &&
        !c.list.scrollSensitive
      ) {
        const started = performance.now();
        const list = readScene(root, sheet, sources, { boxes, extents: extents(flowExtents), apart: mover !== null });
        counters.readMs += performance.now() - started;
        counters.sceneReads++;
        leftOut(list);
        return list;
      }
      // A screen ahead each way: lenses coming into view as the page scrolls share the read.
      const ahead = Math.max(256, world.clip.height);
      const view = {
        x: world.clip.x - world.x - 256,
        y: world.clip.y - world.y - ahead,
        width: world.clip.width + 512,
        height: world.clip.height + ahead * 2,
      };
      const x = Math.min(view.x, need.x),
        y = Math.min(view.y, need.y);
      const area = {
        x,
        y,
        width: Math.max(view.x + view.width, need.x + need.width) - x,
        height: Math.max(view.y + view.height, need.y + need.height) - y,
      };
      const started = performance.now();
      const list = readScene(root, area, sources, { boxes, extents: extents(flowExtents), apart: mover !== null });
      counters.readMs += performance.now() - started;
      counters.sceneReads++;
      readDone(area);
      leftOut(list);
      flowingCache = { version, area, list, x: world.x, y: world.y };
      dropPictures(bars.sweep(started));
      return list;
    }
    /**
     * Damage tracking. Every content change bumps `version`. A change the engine can confine to a
     * region is logged with it, and lenses outside every region since they last painted skip
     * repainting; anything else is a full invalidation, which every lens repaints for.
     */
    const boxes = new Map<Element, Rect>();
    const damages: Damage[] = [];
    let fullAt = 0,
      // Versions at or before this have fallen out of the log: treat them as full.
      loggedFrom = 0;
    /**
     * A full invalidation that no read has followed yet. Every lens reads the page afresh after
     * one, so a content change before that read adds nothing. Without this, a script writing a
     * style on every frame (motion's entrance animations) invalidated the scene on every frame:
     * the first invalidation cleared the recorded boxes, so the next write found none to confine it
     * to. On a page with a few of them, that was 160 full repaints in its first two seconds.
     */
    let unread = false;
    /**
     * How far down the reads since the last full invalidation reached, in scene space. Nothing
     * below it has been painted from, so a change wholly below it (a lazy image loading ahead of
     * the scroll, content appended to a feed) can't have moved anything a lens shows.
     */
    let readBottom = -Infinity;
    function readDone(area: Rect) {
      unread = false;
      readBottom = Math.max(readBottom, area.y + area.height);
    }
    /**
     * Log damage at the current version. It replaces earlier damage it covers: anyone who hasn't
     * painted since that hasn't painted since this either. A spinner damages the same box on every
     * frame, and one entry a frame pushed everything else out of the log within a second, so
     * every lens took the whole page as changed.
     */
    function logDamage(rect: Rect, bar?: Element, scroller?: Element, slider?: Element | null, slid = false) {
      for (let i = damages.length - 1; i >= 0; i--) {
        const d = damages[i];
        const alike = d.bar === bar && d.scroller === scroller && d.slider === slider && d.slid === slid;
        if (((!bar && !scroller && slider === undefined) || alike) && contains(rect, d.rect)) damages.splice(i, 1);
      }
      damages.push({ version, rect, bar, scroller, slider, slid });
      if (damages.length > 128) loggedFrom = damages.shift()!.version;
    }
    /** Whether a scroller is in something fixed, which fixed glass leaves out of the page it reads. */
    const heldFixed = (scroller: Element) => {
      for (let el: Element | null = scroller; el && el !== element; el = el.parentElement)
        if (getComputedStyle(el).position === 'fixed') return true;
      return false;
    };
    // The last change that was more than an animation repainting where it is.
    let changedAt = 0;
    const animatedOnly = (since: number) => changedAt <= since && fullAt <= since && loggedFrom <= since;
    /**
     * Whether content inside `area` may have changed since `since`, besides what's in `apart`, what only
     * scrolled in a scroller that doesn't count (`skip`), and what else doesn't (`besides`).
     */
    function affected(
      since: number,
      area: Rect,
      apart?: Element[],
      skip?: (scroller: Element) => boolean,
      besides?: (damage: Damage) => boolean,
    ) {
      if (since >= version) return false;
      if (fullAt > since || loggedFrom > since) return true;
      return damages.some(
        (d) =>
          d.version > since &&
          intersects(d.rect, area) &&
          !(d.bar && apart?.includes(d.bar)) &&
          !besides?.(d) &&
          !(d.scroller && skip?.(d.scroller)),
      );
    }
    /**
     * The bars that flowing glass leaves out of its sheets, with the `z-index` each had. What changes
     * inside one (a header condensing as the page scrolls) repaints that bar, not the sheets.
     */
    const barLevels = new WeakMap<Element, string>();
    const leftOut = (list: DisplayList) => {
      for (const bar of list.bars) if (!barLevels.has(bar)) barLevels.set(bar, getComputedStyle(bar).zIndex);
    };
    /** The bar a change to `target` stays inside, if it does: an in-flow one that resizes moves the page. */
    function barAround(target: Node) {
      let bar: Element | undefined;
      for (let at: Node | null = target; at; at = at.parentNode) if (barLevels.has(at as Element)) bar = at as Element;
      if (!bar?.isConnected) return undefined;
      const { position, zIndex } = getComputedStyle(bar);
      if (zIndex !== barLevels.get(bar)) return void barLevels.delete(bar);
      const box = boxes.get(bar),
        now = bar.getBoundingClientRect();
      if (!compact(now)) return undefined;
      if (position === 'fixed') return bar;
      const same = box && Math.abs(box.width - now.width) < 0.01 && Math.abs(box.height - now.height) < 0.01;
      return position === 'sticky' && same ? bar : undefined;
    }
    /** Everything a bar paints and has painted. */
    function barRegion(bar: Element) {
      const world = geometry(root);
      let region: Rect | undefined;
      for (const [el, box] of boxes) if (bar.contains(el)) region = unite(region, box);
      for (const el of [bar, ...bar.getElementsByTagName('*')]) {
        const r = el.getBoundingClientRect();
        if (r.width && r.height) region = unite(region, { x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height });
      }
      return region && expand(region, 2);
    }
    /** Everything may have changed; every lens repaints. `reason` is counted in `stats()`. */
    function invalidate(reason: string, detail?: string) {
      touchedAll();
      if (unread && (reason === 'mutation' || reason === 'load' || reason === 'fonts')) {
        counters.coalesced++;
        return wake();
      }
      unread = true;
      readBottom = -Infinity;
      counters.invalidations[reason] = (counters.invalidations[reason] ?? 0) + 1;
      note('full', reason, detail);
      version++;
      placedSince = fullAt = version;
      boxes.clear();
      for (const lens of lenses.values()) lens.invalidate?.();
      // Layout or content may have moved: promoted layers are read again.
      if (layers.size()) layers.refresh();
      wake();
    }
    /** Lenses `nearScreen` holds back, for the scene's own disposal. */
    const parked = new Set<Lens>();
    /**
     * A fixed lens that runs only while its host is within a screen of the viewport. Away from it, the
     * host keeps its place as a pending lens (left out of what other glass reads, showing the
     * fallback), and the handle keeps what it was told for the next start.
     */
    function nearScreen(host: HTMLElement, initial: GlassMaterial, start: (material: GlassMaterial) => Lens): Lens {
      let material = initial,
        running: Lens | undefined,
        disposed = false,
        parking = 0,
        lastScheme: 'light' | 'dark' = 'light',
        layered: Parameters<NonNullable<Lens['layers']>>[0] | undefined,
        glyphs: HTMLCanvasElement | OffscreenCanvas | undefined;
      const startup: LensStartup = { attached: performance.now() };
      const run = () => {
        clearTimeout(parking);
        parking = 0;
        if (running || disposed) return;
        parked.delete(handle);
        hosts.delete(host);
        running = start(material);
        if (glyphs) running.glyphs?.(glyphs);
        if (layered !== undefined) running.layers?.(layered);
      };
      const park = () => {
        parking = 0;
        if (disposed) return;
        if (running) {
          lastScheme = running.scheme();
          const lens = running;
          running = undefined;
          lens.dispose();
        }
        // In the same task as the disposal, so the scene around the host sees no change.
        host.setAttribute('data-glass-lens', '');
        host.setAttribute('data-glass', 'pending');
        hosts.set(host, { kind: 'fixed', startup });
        parked.add(handle);
      };
      const watch =
        typeof IntersectionObserver === 'function'
          ? new IntersectionObserver(
              (entries) => {
                if (entries[entries.length - 1].isIntersecting) run();
                // Not at once: a scroll that turns back would start it again.
                else if (running && !parking) parking = window.setTimeout(park, 3000);
              },
              { rootMargin: '100% 0px' },
            )
          : undefined;
      const handle: Lens = {
        update(next, options) {
          material = { ...material, ...next };
          running?.update(next, options);
        },
        set(next, options) {
          material = next;
          running?.set(next, options);
        },
        invalidate: () => running?.invalidate(),
        scheme: () => running?.scheme() ?? lastScheme,
        tone: () => running?.tone(),
        layers(state) {
          layered = state;
          running?.layers?.(state);
        },
        glyphs(source) {
          glyphs = source;
          running?.glyphs?.(source);
        },
        dispose() {
          if (disposed) return;
          disposed = true;
          clearTimeout(parking);
          watch?.disconnect();
          parked.delete(handle);
          if (running) return running.dispose();
          hosts.delete(host);
          host.removeAttribute('data-glass-lens');
          host.removeAttribute('data-glass');
        },
      };
      const r = host.getBoundingClientRect(),
        height = window.innerHeight;
      if (!watch || (r.bottom >= -height && r.top <= height * 2)) run();
      else park();
      watch?.observe(host);
      return handle;
    }
    /**
     * Wake the flowing lenses for damage. An animation that moves none of them matters only to
     * those that show it: a spinner anywhere on the page otherwise had every lens look at itself on
     * every frame. (The rest find it in the log when they next draw.)
     */
    function wakeFor(rect: Rect, animation: boolean) {
      if (!animation || [...lenses.values()].some((lens) => lens.shows?.(rect))) wake();
    }
    /** Content changed inside `rect`. `still`: nothing outside it can have moved, nor any lens in it. */
    function damage(
      rect: Rect,
      reason = 'mutation',
      detail?: string,
      still = reason === 'scroll',
      {
        bar,
        scroller,
        slider,
        slid,
        elements,
      }: Partial<Pick<Damage, 'bar' | 'scroller' | 'slider' | 'slid'>> & { /** What holds all that changed. */ elements?: Iterable<Element> } = {},
    ) {
      counters.damages++;
      note('region', reason, detail);
      version++;
      if (!still) placedSince = version;
      if (!still || reason !== 'animation') changedAt = version;
      if (fixedBehind?.met.size && !still && reason !== 'animation') {
        lookBehind();
        stirred(elements ?? fixedBehind.met);
      }
      // (Asked before their extents are dropped.)
      const were = elements && sceneFixed.size ? new Map([...elements].map((el) => [el, placeIn(el, false)])) : undefined;
      forgetExtents(rect);
      logDamage(rect, bar, scroller, slider, slid);
      // (Fixed glass reads the page without its fixed elements, so not what scrolls inside one.)
      if (!scroller || !heldFixed(scroller)) for (const lens of lenses.values()) (lens.damage ?? lens.invalidate)?.call(lens, rect, reason, were);
      wakeFor(rect, still && reason !== 'scroll');
    }
    /** Damage for flowing lenses only: a promoted layer moved, which fixed glass draws by itself. */
    function damageFlowing(rect: Rect, reason = 'layer', detail?: string, still = false, bar?: Element, slider?: Element | null, slid?: boolean) {
      if (lenses.size === sceneFixed.size) return;
      counters.damages++;
      note('region', reason, detail);
      version++;
      if (!still) changedAt = placedSince = version;
      forgetExtents(rect);
      logDamage(rect, bar, undefined, slider, slid);
      for (const lens of lenses.values())
        if (!sceneFixed.has(lens as never)) (lens.damage ?? lens.invalidate)?.call(lens, rect);
      wakeFor(rect, still);
    }
    const unite = (a: Rect | undefined, b: Rect): Rect => {
      if (!a) return b;
      const x = Math.min(a.x, b.x),
        y = Math.min(a.y, b.y);
      return {
        x,
        y,
        width: Math.max(a.x + a.width, b.x + b.width) - x,
        height: Math.max(a.y + a.height, b.y + b.height) - y,
      };
    };
    /**
     * The region a batch of changes can have repainted, or undefined when they may have moved
     * anything else. For each change, the nearest block box around it that the reader saw (an
     * inline box can reflow its line without changing its bounds) that is still in the same place
     * at the same size and doesn't overflow, so nothing outside it moved: boxes that moved, resized
     * or overflow are passed on the way up (a script animating an element's transform, a lazy
     * image growing its card). The region covers that box and every box the reader saw inside it
     * (the old paint), plus the changed and added elements as they are now (the new paint), which
     * catches positioned content outside it.
     *
     * A change that reaches the top that way is still confined when everything it touched, before
     * and after, lies below every read since the last full invalidation: from there down, nothing
     * a lens shows was read, so the region is everything below its top.
     */
    // Why the last `damageRegion` couldn't confine its changes, for the debug panel.
    let unconfined = '';
    // The boxes it confined them to, or undefined when it named only a region.
    let confinedTo: Set<Element> | undefined;
    function damageRegion(
      records: readonly { target: Node; addedNodes: Iterable<Node>; removedNodes: Iterable<Node> }[],
    ): Rect | undefined {
      confinedTo = undefined;
      const fail = (target: Node | null, why: string) => {
        if (panel) unconfined = `${describe(target)}: ${why}`;
        return undefined;
      };
      const world = geometry(root);
      const now = (el: Element): Rect => {
        const r = el.getBoundingClientRect();
        return { x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height };
      };
      const near = (a: Rect, b: Rect) =>
        Math.abs(a.x - b.x) < 0.01 &&
        Math.abs(a.y - b.y) < 0.01 &&
        Math.abs(a.width - b.width) < 0.01 &&
        Math.abs(a.height - b.height) < 0.01;
      const recorded = (from: Element | null) => {
        let box = from;
        while (box && !(boxes.has(box) && !/^(inline|contents)$/.test(getComputedStyle(box).display)))
          box = box.parentElement;
        return box;
      };
      const top = (box: Element | null) =>
        !box || box === element || box === document.body || box === document.documentElement;
      const containers = new Set<Element>(),
        spread = new Map<Element, Rect[]>(),
        gone = new Set<Node>(),
        changed = new Set<Element>();
      // Changes that reached the top below every read: everything from here down.
      let below = Infinity;
      for (const record of records) {
        if (ignored(record.target)) continue;
        const target = record.target instanceof Element ? record.target : record.target.parentElement;
        if (!target) return fail(record.target, 'detached');
        changed.add(target);
        for (const node of record.addedNodes) if (node instanceof Element) changed.add(node);
        for (const node of record.removedNodes) gone.add(node);
        // The highest point the change reached, old or new.
        let reach = target.isConnected ? now(target).y : -Infinity;
        let box = recorded(target),
          why = 'no box around it that the glass has read';
        while (!top(box)) {
          const old = boxes.get(box!)!,
            current = now(box!);
          if (!near(old, current)) why = `${describe(box)} moved or resized`;
          else {
            const style = getComputedStyle(box!);
            if (
              !(style.overflowX === 'visible' && box!.scrollWidth > box!.clientWidth + 1) &&
              !(style.overflowY === 'visible' && box!.scrollHeight > box!.clientHeight + 1)
            )
              break;
            // What's in it hangs out of it (a logo sliding in), and it's still where it was. With little
            // in there, where all of that was painted and where it is now say how far it reaches.
            const were = box!.getElementsByTagName('*').length <= SPREAD_MAX ? paintedIn(box!) : undefined;
            if (were) {
              spread.set(box!, were);
              break;
            }
            why = `${describe(box)} overflows`;
          }
          reach = Math.min(reach, old.y, current.y);
          box = recorded(box!.parentElement);
        }
        if (!top(box)) containers.add(box!);
        else if (reach >= readBottom) below = Math.min(below, reach);
        else return fail(target, why);
      }
      let region: Rect | undefined;
      for (const [el, box] of boxes) {
        const removed = [...gone].some((node) => node === el || node.contains(el));
        if (removed) boxes.delete(el);
        if (removed || [...containers].some((c) => c === el || c.contains(el))) region = unite(region, box);
      }
      for (const container of below < Infinity ? [element] : containers) forgetEmpty(container, true);
      for (const el of changed) {
        if (!el.isConnected) continue;
        const inside = el.getElementsByTagName('*');
        if (inside.length > 300) return fail(el, 'over 300 elements changed');
        region = unite(region, now(el));
        for (const child of inside) region = unite(region, now(child));
      }
      for (const [box, were] of spread) {
        for (const rect of were) region = unite(region, rect);
        const { x, y, width, height } = now(box);
        // (Text has no box of its own. Centered, it hangs out on both sides.)
        const w = Math.max(0, box.scrollWidth - box.clientWidth),
          h = Math.max(0, box.scrollHeight - box.clientHeight);
        region = unite(region, { x: x - w, y: y - h, width: width + 2 * w, height: height + 2 * h });
        for (const child of box.getElementsByTagName('*')) region = unite(region, now(child));
      }
      if (below < Infinity) region = unite(region, { x: -1e7, y: below, width: 2e7, height: 1e9 });
      else confinedTo = containers;
      return region && expand(region, 2);
    }
    /**
     * One frame's damage, joined where one box costs no more than two: a spinner's eight fading spokes were
     * eight changes a frame, each one read, logged and told to every lens.
     */
    function gather() {
      const hurts: (Omit<Damage, 'version' | 'scroller'> & { flowingOnly: boolean; still: boolean; targets: Element[] })[] = [];
      const size = (r: Rect) => r.width * r.height;
      const hurt = (box: Rect, flowingOnly: boolean, still: boolean, targets: Element[], bar?: Element, slider?: Element | null, slid = false): void => {
        // Whole pixels, outward: scrolled by fractions, a box that stays put measures a hair apart.
        const x = Math.floor(box.x),
          y = Math.floor(box.y);
        const rect = { x, y, width: Math.ceil(box.x + box.width) - x, height: Math.ceil(box.y + box.height) - y };
        for (let i = 0; i < hurts.length; i++) {
          const other = hurts[i],
            both = unite(other.rect, rect);
          if (other.flowingOnly !== flowingOnly || other.bar !== bar || other.slider !== slider || other.slid !== slid) continue;
          if (size(both) > size(other.rect) + size(rect)) continue;
          hurts.splice(i, 1);
          return hurt(both, flowingOnly, still && other.still, [...other.targets, ...targets], bar, slider, slid);
        }
        hurts.push({ rect, flowingOnly, still, targets, bar, slider, slid });
      };
      return { hurts, hurt };
    }
    let rootWidth = element.clientWidth,
      rootHeight = element.clientHeight;
    const resize = new ResizeObserver(() => {
      const w = element.clientWidth,
        h = element.clientHeight;
      if (w !== rootWidth || h !== rootHeight) {
        rootWidth = w;
        rootHeight = h;
        invalidate('root-resize');
      }
    });
    resize.observe(element);
    const barsChanged = new Set<Element>();
    const mutations = new MutationObserver((records) => {
      const same = unchanged(records);
      if (insiders.size) {
        const told = new Set<Node>();
        for (const record of records)
          // (`data-glass-settled` paints nothing: it comes a second after glass goes live.)
          // (Nor does a glass canvas changing size: that glass is drawing, and says so itself.)
          if (
            !same.has(record) &&
            !told.has(record.target) &&
            record.attributeName !== 'data-glass-settled' &&
            !(/^(width|height)$/.test(record.attributeName ?? '') && (record.target as Element).hasAttribute('data-glass-canvas')) &&
            ignored(record.target)
          ) {
            told.add(record.target);
            const within = staysWithin(record.target);
            for (const tell of insiders) tell(record.target, { within });
          }
      }
      // What moves by its inline style: a layer follows that by itself, and what isn't one yet may be.
      const followed = new Set<Node>(),
        styled = new Set<Node>();
      if (sceneFixed.size)
        for (const record of records) {
          const { target } = record;
          if (record.attributeName !== 'style' || same.has(record) || styled.has(target) || ignored(target)) continue;
          styled.add(target);
          if (layers.restyled(target as Element)) followed.add(target);
          if (!animated.has(target as Element) && (followed.has(target) || layers.animated(target as Element))) follow(target);
        }
      const relevant = records.filter(
        (record) =>
          !same.has(record) &&
          !ignored(record.target) &&
          !(record.attributeName === 'style' && followed.has(record.target)) &&
          (record.type !== 'childList' ||
            [...record.addedNodes, ...record.removedNodes].some((n) => !ignored(n))),
      );
      // Content that comes in usually moves, from this frame or one of the next.
      if (sceneFixed.size && relevant.some((record) => [...record.addedNodes].some((node) => node instanceof Element))) lookSoon();
      if (!relevant.length) return wake();
      for (const { target, type, attributeName, oldValue } of relevant) {
        const el = target as Element;
        if (type === 'characterData') touched(target.parentElement, 'content');
        else if (attributeName === 'style') touched(el, stays(oldValue) === stays(el.getAttribute('style')) ? 'moved' : 'inside');
        // (A class may restyle what comes after its element too.)
        else if (type === 'attributes' && !(el instanceof SVGElement && attributeName !== 'class')) touched(el.parentElement, 'inside');
        else touched(el, 'inside');
      }
      // A change inside a promoted layer demotes it; one above it reads its clip again.
      layers.touched(relevant.map((record) => record.target));
      // A full repaint is already waiting for its read, which will see this too.
      if (unread) {
        counters.coalesced++;
        return wake();
      }
      const elsewhere = relevant.filter((record) => {
        const bar = barAround(record.target);
        if (bar) barsChanged.add(bar);
        return !bar;
      });
      for (const bar of barsChanged) {
        const region = barRegion(bar);
        forgetEmpty(bar, true);
        if (region) damage(region, 'mutation', panel && describe(bar), false, { bar });
      }
      barsChanged.clear();
      if (!elsewhere.length) return wake();
      // Elements only moved by their style are told one by one.
      const world = geometry(root),
        moves = new Map<Node, Rect | false>(),
        others = new Set<Node>();
      for (const { target, type, attributeName, oldValue } of elsewhere) {
        if (moves.has(target) || others.has(target)) continue;
        const style = type === 'attributes' && attributeName === 'style' ? (target as Element).getAttribute('style') : undefined;
        const place = style !== undefined && stays(oldValue) === stays(style) ? movedPlace(target as Element, looks(oldValue) !== looks(style), world) : undefined;
        if (place === undefined) others.add(target);
        else moves.set(target, place);
      }
      for (const { target } of elsewhere) if (others.has(target)) moves.delete(target);
      const gathered = gather();
      for (const [target, place] of moves) {
        if (!place) continue;
        const el = target as Element,
          still = !el.firstElementChild || ![...lenses.keys()].some((host) => el.contains(host));
        gathered.hurt(place, false, still, [el], undefined, sliderHolding(el));
      }
      for (const h of gathered.hurts) damage(h.rect, 'mutation', panel && describe(h.targets[0]), h.still, { elements: h.targets });
      const rest = moves.size ? elsewhere.filter((record) => others.has(record.target)) : elsewhere;
      if (!rest.length) return wake();
      const region = damageRegion(rest);
      if (region) damage(region, 'mutation', panel && describe(rest[0].target), false, { elements: confinedTo });
      else invalidate('mutation', panel && unconfined);
    });
    mutations.observe(element, {
      subtree: true,
      attributes: true,
      attributeOldValue: true,
      childList: true,
      characterData: true,
      characterDataOldValue: true,
    });
    // What the content inherits from outside the root: a theme is often a class or an attribute on
    // <html>, or on a wrapper around a scroller, and restyles everything in it.
    const above = new MutationObserver((records) => {
      const same = unchanged(records);
      const cause = records.find(
        ({ attributeName, oldValue, target }, i) =>
          !same.has(records[i]) &&
          !/^(aria|data-glass|data-lg)/.test(attributeName!) &&
          (attributeName !== 'style' || looks(oldValue) !== looks((target as Element).getAttribute('style'))) &&
          // Glass marks itself as it's pressed and lit.
          !(target as Element).hasAttribute('data-glass-lens'),
      );
      if (cause) invalidate('mutation', panel && describe(cause.target));
    });
    for (let el = element.parentElement; el; el = el.parentElement)
      above.observe(el, { attributes: true, attributeOldValue: true });
    /**
     * Animated content. A transition or a CSS or Web animation changes what's under the glass
     * without a DOM mutation, so the glass kept whichever frame it last read (a hover scale stuck
     * part-way, a spinner frozen). Each running one on or near the screen is followed frame by
     * frame: where its element was and where it is now are damaged, so glass over it repaints
     * (fixed tiles away from the lens wait, as for a video), and once more when it ends, for its
     * final state. Found through `transitionrun` and `animationstart`, a scan at start, on pointer
     * moves between elements and four times a second (for `element.animate()` and resumed ones).
     * Scroll-driven ones are followed apart (`followScrolled`); content inside glass or
     * `data-glass-exclude` is skipped. An endless animation under glass repaints it as a playing
     * video does. `stats().animatedFrames` counts frames that followed one.
     */
    const animated = new Map<
      Element,
      {
        rect?: Rect;
        farUntil: number;
        still?: boolean;
        reach?: 'moved' | 'inside';
        /** Its animations only move it about, and it holds a lens. */
        slides?: boolean;
        stillUntil: number;
      }
    >();
    let animationFrame = 0;
    /** The nearest thing around `host` that an animation is moving about, if that's all it does to it. */
    const sliderAround = (host: Element) => {
      if (animated.size)
        for (let el = host.parentElement; el; el = el.parentElement) {
          const state = animated.get(el);
          if (state) return state.slides ? el : undefined;
        }
      return undefined;
    };
    /** What slides (and has glass on it) around `el`, all of which goes along; null for nothing. */
    const sliderHolding = (el: Element) => {
      for (let at = animated.size ? el.parentElement : null; at; at = at.parentElement) if (animated.get(at)?.slides) return at;
      return null;
    };
    // Running, or paused so lately that it still moves on for a frame: a pause takes hold on the next one.
    const timeBased = (animation: Animation) =>
      (animation.playState === 'running' || (animation.playState === 'paused' && animation.pending)) &&
      animation.timeline === document.timeline;
    // Whether the animation leaves every lens where it was: it changes no layout, and holds no lens.
    const leavesLenses = (target: Element, state: { still?: boolean; reach?: 'moved' | 'inside'; slides?: boolean; stillUntil: number }) => {
      const now = performance.now();
      if (state.still === undefined || now >= state.stillUntil) {
        state.stillUntil = now + 250;
        state.reach = animatedReach(target);
        const holds = !!target.firstElementChild && [...lenses.keys()].some((host) => target.contains(host));
        state.still = !animatesLayout(target) && !holds;
        state.slides = holds && slidesOnly(target);
      }
      return state.still;
    };
    /** Where `el` is on the scene, with a little room. */
    const placeOf = (el: Element, world: { x: number; y: number }): Rect => {
      const r = el.getBoundingClientRect();
      return expand({ x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height }, 8);
    };
    /**
     * Scroll-driven animations (`animation-timeline: view()` or `scroll()`). They run on no clock, so
     * what follows running animations never sees them: tiles painted ahead of a fixed bar while a
     * section below was still transparent kept it that way, and the section was missing from the
     * glass when it got there. So their progress is compared as the page scrolls. One that changed
     * under a fixed lens damages it on that frame, as a running animation does. Anywhere else it
     * waits until it has finished, or has held still for `SCROLLED_REST_MS`, and repaints once: most
     * sections are revealed at the bottom of the screen, far from the bar they'll pass under.
     */
    interface Scrolled {
      target: Element;
      progress: number | null;
      /** Where it was when last looked at, and all it has covered since it was last told. */
      at: Rect;
      covered?: Rect;
      changedAt: number;
      /** In something fixed, which fixed glass doesn't show (a reading progress bar). */
      held: boolean;
      still?: boolean;
      reach?: 'moved' | 'inside';
      stillUntil: number;
    }
    const scrolled = new Map<Animation, Scrolled>();
    let scrolledFrame = 0;
    const scrollDriven = (animation: Animation) =>
      !!animation.timeline && !(typeof DocumentTimeline === 'function' && animation.timeline instanceof DocumentTimeline);
    const progressOf = (animation: Animation) => animation.effect?.getComputedTiming().progress ?? null;
    /** `started`: it began just now, so what the glass read may be from before. */
    const followScroll = (animation: Animation, started = false) => {
      const effect = animation.effect;
      if (dead || scrolled.has(animation) || !(effect instanceof KeyframeEffect) || effect.pseudoElement) return;
      const { target } = effect;
      if (!target || target === element || !element.contains(target) || ignored(target)) return;
      const at = placeOf(target, geometry(root));
      scrolled.set(animation, {
        target,
        at,
        progress: started ? NaN : progressOf(animation),
        changedAt: 0,
        held: heldFixed(target),
        stillUntil: 0,
      });
    };
    const lookScrolled = () => {
      if (scrolled.size && !scrolledFrame && !document.hidden) scrolledFrame = requestAnimationFrame(followScrolled);
    };
    function followScrolled() {
      scrolledFrame = 0;
      if (dead || document.hidden) return;
      const now = performance.now();
      let world: ReturnType<typeof geometry> | undefined,
        waiting = false;
      for (const [animation, state] of scrolled) {
        const { target } = state;
        if (!target.isConnected || animation.playState === 'idle') {
          scrolled.delete(animation);
          continue;
        }
        const progress = progressOf(animation),
          changed = progress !== state.progress;
        if (!changed && !state.covered) continue;
        if (changed) {
          state.progress = progress;
          state.changedAt = now;
          const at = placeOf(target, (world ??= geometry(root)));
          state.covered = unite(unite(state.covered, state.at), at);
          state.at = at;
        }
        const covered = state.covered!,
          still = leavesLenses(target, state);
        touched(target, state.reach!);
        if (state.held) {
          state.covered = undefined;
          forgetEmpty(target, false);
          damageFlowing(covered, 'animation', panel && describe(target), still, barAround(target));
          continue;
        }
        const rests = progress === null || progress <= 0 || progress >= 1 || now - state.changedAt >= SCROLLED_REST_MS;
        const under = !rests && [...sceneFixed].some((fixed) => fixed.near(covered));
        if (rests || under) {
          state.covered = undefined;
          forgetEmpty(target, false);
          damage(covered, 'animation', panel && describe(target), still, {
            bar: barAround(target),
            elements: still ? [target] : undefined,
          });
          continue;
        }
        waiting = true;
        if (!changed || lenses.size === sceneFixed.size) continue;
        // Flowing glass on the screen follows it frame by frame.
        const { clip, x, y } = (world ??= geometry(root));
        if (!intersects(covered, { ...clip, x: clip.x - x, y: clip.y - y })) continue;
        forgetEmpty(target, false);
        damageFlowing(covered, 'animation', panel && describe(target), still);
      }
      if (waiting) lookScrolled();
    }
    const follow = (target: EventTarget | null | undefined) => {
      if (dead || !(target instanceof Element) || !element.contains(target) || ignored(target)) return;
      const state = animated.get(target);
      if (state) state.stillUntil = 0;
      else animated.set(target, { farUntil: 0, stillUntil: 0 });
      if (!animationFrame && !document.hidden) animationFrame = requestAnimationFrame(followAnimations);
    };
    let scannedAt = 0;
    function followAnimations() {
      animationFrame = 0;
      if (dead || document.hidden) return;
      const world = geometry(root),
        now = performance.now();
      const port = { x: world.clip.x - world.x, y: world.clip.y - world.y, width: world.clip.width, height: world.clip.height };
      const near = expand(port, Math.max(256, port.height));
      let followed = false,
        layersMoved = false;
      const { hurts, hurt: join } = gather();
      const hurt = (box: Rect, flowingOnly: boolean, still: boolean, targets: Element[], slid = false) =>
        join(box, flowingOnly, still, targets, barAround(targets[0]), slid ? targets[0] : sliderHolding(targets[0]), slid);
      for (const [target, state] of animated) {
        const runs = target.isConnected && target.getAnimations().some(timeBased);
        let running = runs || (target.isConnected && layers.driven(target));
        // A promoted layer: fixed glass moves it by its transform instead of repainting under it.
        let promoted = layers.has(target);
        if (promoted) {
          if (!target.isConnected || !layers.animated(target)) {
            animated.delete(target);
            layers.ended(target);
            // (The tiles are told already.)
            if (state.rect && target.isConnected && lenses.size !== sceneFixed.size) {
              forgetEmpty(target, false);
              const r = target.getBoundingClientRect();
              hurt(
                unite(state.rect, expand({ x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height }, 8)),
                true,
                state.still ?? false,
                [target],
              );
            }
            continue;
          }
          if (!running) {
            // Paused: held where it is, and looked at again by the scan when it resumes.
            layers.measure(target, false);
            animated.delete(target);
            layersMoved = true;
            continue;
          }
          promoted = layers.measure(target, true);
          layersMoved ||= promoted;
        } else if (running) {
          if (now < state.farUntil) continue;
          const r = target.getBoundingClientRect();
          const rect = expand({ x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height }, 8);
          if (!intersects(rect, near) && !(state.rect && intersects(state.rect, near))) {
            // Far from the screen: look again in a quarter second. (Before considering it for a
            // layer: each try reads the page.)
            state.farUntil = now + 250;
            state.rect = undefined;
            continue;
          }
          // Inside something hidden or fully transparent (a button's spinner while it isn't
          // loading): nothing to see until that changes, which is a change of its own.
          if (!shows(target.parentElement)) {
            state.farUntil = now + 250;
            state.rect = undefined;
            continue;
          }
          // Each try reads the page twice; the rest get theirs on later frames.
          if (
            promote &&
            sceneFixed.size &&
            performance.now() - now < 4 &&
            layers.consider(target, [...sceneFixed].some((fixed) => fixed.near(rect)))
          ) {
            promoted = layers.measure(target, true);
            layersMoved ||= promoted;
          }
          // Moved by a script, whose every change is told by itself.
          if (!promoted && !runs) running = false;
        }
        // Flowing glass still repaints under it.
        if (promoted && lenses.size === sceneFixed.size) {
          state.rect = undefined;
          continue;
        }
        if (!running) {
          animated.delete(target);
          touched(target, state.reach ?? 'inside');
          // Its final state.
          if (state.rect && target.isConnected) {
            forgetEmpty(target, false);
            const r = target.getBoundingClientRect();
            hurt(
              unite(state.rect, expand({ x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height }, 8)),
              promoted,
              state.still ?? false,
              [target],
            );
          }
          continue;
        }
        const r = target.getBoundingClientRect();
        const rect = expand({ x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height }, 8);
        if (promoted && !intersects(rect, near) && !(state.rect && intersects(state.rect, near))) {
          state.rect = undefined;
          continue;
        }
        forgetEmpty(target, false);
        const still = leavesLenses(target, state);
        touched(target, state.reach!);
        const slid = !!state.slides && !!state.rect && sameSize(rect, state.rect);
        hurt(unite(state.rect, rect), promoted, still, [target], slid);
        state.rect = rect;
        followed = true;
      }
      if (fixedBehind?.size()) stirred(hurts.flatMap((h) => h.targets));
      for (const h of hurts)
        if (h.flowingOnly) damageFlowing(h.rect, 'animation', panel && describe(h.targets[0]), h.still, undefined, h.slider, h.slid);
        else
          damage(h.rect, 'animation', panel && describe(h.targets[0]), h.still, {
            bar: h.bar,
            slider: h.slider,
            slid: h.slid,
            elements: h.still ? h.targets : undefined,
          });
      if (followed) counters.animatedFrames++;
      if (layersMoved) for (const fixed of sceneFixed) fixed.layersMoved();
      if (animated.size) animationFrame = requestAnimationFrame(followAnimations);
      // `element.animate()` fires no event. The poll below finds it, but up to a quarter second late, and
      // tiles repainted only where a neighbor changes would show that: look more often meanwhile.
      if ((followed || layersMoved) && now - scannedAt >= NEWCOMER_MS) lookForNew();
    }
    function lookForNew() {
      scannedAt = performance.now();
      if (typeof document.getAnimations !== 'function') return;
      for (const animation of document.getAnimations())
        if (timeBased(animation) && animation.effect instanceof KeyframeEffect) {
          const { target } = animation.effect;
          if (target && !animated.has(target)) follow(target);
        }
    }
    // Looks on each frame for a tenth of a second.
    let lookUntil = 0,
      looking = 0;
    const lookSoon = () => {
      lookUntil = performance.now() + 100;
      looking ||= requestAnimationFrame(look);
    };
    function look() {
      looking = 0;
      if (dead || document.hidden) return;
      lookForNew();
      if (performance.now() < lookUntil) looking = requestAnimationFrame(look);
    }
    const scanAnimations = () => {
      if (document.hidden || typeof document.getAnimations !== 'function') return;
      for (const animation of document.getAnimations())
        if (timeBased(animation) && animation.effect instanceof KeyframeEffect) follow(animation.effect.target);
        else if (scrollDriven(animation)) followScroll(animation);
      // Layout moves them along their timelines too.
      lookScrolled();
      // A paused layer whose animation was then canceled.
      for (const el of layers.elements()) if (!animated.has(el) && !layers.animated(el)) layers.ended(el);
    };
    for (const type of ['transitionrun', 'animationstart'])
      element.addEventListener(
        type,
        (event) => {
          const { target } = event;
          const driven = target instanceof Element ? target.getAnimations().filter(scrollDriven) : [];
          for (const animation of driven) followScroll(animation, true);
          if (driven.length) lookScrolled();
          follow(target);
        },
        { capture: true, signal },
      );
    // Resuming a paused animation fires no event (a marquee paused on hover, as with Tailwind's
    // `group-hover:[animation-play-state:paused]`), so the pointer moving between elements, and a
    // poll four times a second, look again.
    let pointerScan = 0;
    for (const type of ['pointerover', 'pointerout'])
      element.addEventListener(
        type,
        ({ target }) => {
          // (`:hover` may have restyled it, with no change to the page to tell.)
          if (target instanceof Element) touched(target, 'content');
          if (!pointerScan)
            pointerScan = requestAnimationFrame(() => {
              pointerScan = 0;
              scanAnimations();
            });
        },
        { capture: true, passive: true, signal },
      );
    queueMicrotask(scanAnimations);
    const animationPoll = window.setInterval(scanAnimations, 250);
    signal.addEventListener('abort', () => {
      clearInterval(animationPoll);
      cancelAnimationFrame(animationFrame);
      cancelAnimationFrame(scrolledFrame);
      cancelAnimationFrame(pointerScan);
      cancelAnimationFrame(looking);
    });
    function syncScroll(event: Event) {
      if (
        event.target === root ||
        (isPageRoot(root) &&
          (event.target === document ||
            event.target === window ||
            event.target === document.scrollingElement))
      ) {
        for (const lens of lenses.values()) lens.scroll();
      } else if (event.target instanceof Element && element.contains(event.target) && !ignored(event.target)) {
        // A nested scroller moved its content, which stays inside its box (a scroll container
        // clips), and the box itself didn't move: only the glass over that box repaints. (Scrolling
        // inside a lens or excluded content, such as a control's own native scroller, changes
        // nothing the glass samples.) Invalidating the scene instead repainted every lens and
        // fixed tile on the page on every frame the panel scrolled.
        const world = geometry(root),
          r = event.target.getBoundingClientRect();
        touched(event.target, 'content');
        damage(
          { x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height },
          'scroll',
          panel && describe(event.target),
          true,
          { scroller: event.target },
        );
        counters.nestedScrolls++;
      } else if (event.target instanceof Element) for (const tell of insiders) tell(event.target, { scrolled: true });
      // It moved the lenses inside it, and no others.
      if (event.target instanceof Element && event.target !== root)
        for (const [host, lens] of lenses) if (event.target.contains(host)) lens.moved?.(event.target);
      lookScrolled();
      wake();
    }
    document.addEventListener('scroll', syncScroll, { capture: true, passive: true, signal });
    // Viewport resizes (iOS toolbars collapsing, pinch zoom) move lenses but rarely change the
    // document; the ResizeObserver on the root catches real layout changes.
    const reposition = () => {
      for (const lens of lenses.values()) lens.handle.invalidate();
      wake();
    };
    window.addEventListener('resize', reposition, { signal });
    window.visualViewport?.addEventListener('resize', reposition, { signal });
    // Bars that moved only now were read, and their glass measured, where they had been.
    onLateLayout(() => invalidate('late-layout'), signal);
    window.visualViewport?.addEventListener('scroll', wake, { signal });
    // Chrome on macOS rubber-bands an element scroller in the compositor: its scrollTop stays at
    // the edge and nothing in layout moves, so a lens beside it would show the content standing
    // still while it bounces. Rerun Chrome's model (fixed lenses do the same for their scroller);
    // it stays out where the scroller has `overscroll-behavior: none`.
    const elastic = isPageRoot(root) ? undefined : chromeElastic(elementScroll(root as HTMLElement), signal);
    if (elastic) window.addEventListener('wheel', () => wake(), { passive: true, signal });
    function resync() {
      for (const lens of lenses.values()) lens.hide();
      invalidate('visibility');
    }
    // `pageshow` also fires on every ordinary load, just after it; only a page restored from the
    // back-forward cache needs reading again.
    window.addEventListener('pageshow', (event) => event.persisted && resync(), { signal });
    window.addEventListener('pagehide', resync, { signal });
    document.addEventListener('visibilitychange', resync, { signal });
    document.fonts?.addEventListener('loadingdone', () => invalidate('fonts'), { signal });
    /**
     * Something in the scene finished loading. An image is confined like any other change: on a
     * page of lazy images (a gallery, a marquee bringing photos into view), each one that arrived
     * repainted every lens and every fixed tile, about 48 MB of uploads for a full-width bar. An
     * image inside a promoted layer reads that layer again instead. A stylesheet may change
     * anything; scripts and frames change nothing the glass reads.
     */
    function loaded({ target }: { target: EventTarget | null }) {
      if (!(target instanceof Element) || ignored(target) || /^(SCRIPT|IFRAME)$/i.test(target.tagName)) return;
      if (!(target instanceof HTMLImageElement || target instanceof SVGImageElement || target instanceof HTMLVideoElement))
        return invalidate('load', panel && describe(target));
      if (unread) {
        counters.coalesced++;
        return wake();
      }
      touched(target, 'content');
      if (layers.refreshInside(target)) return wake();
      const region = damageRegion([{ target, addedNodes: [], removedNodes: [] }]);
      if (region) damage(region, 'load', panel && describe(target), false, { elements: confinedTo });
      else invalidate('load', panel && unconfined);
    }
    element.addEventListener('load', loaded, { capture: true, signal });
    // A large picture is there at last: as if it had only loaded now. (One without an element in the
    // page is a CSS background's, which could be anywhere.)
    const stopPictures = onPicture((waiting) => {
      for (const target of waiting)
        if (!target.isConnected) return invalidate('load', panel && 'a background picture');
      for (const target of waiting) if (element.contains(target)) loaded({ target });
    });
    signal.addEventListener('abort', stopPictures);
    /** Draw a video or canvas, and repaint the glass over it when it changes. */
    function followSource(source: SourceElement, stopped?: () => void) {
      sources.add(source);
      const events = new AbortController();
      const changed = () => {
        if (sources.has(source)) for (const lens of lenses.values()) lens.live(source);
      };
      let videoFrame = 0;
      if (source instanceof HTMLVideoElement) {
        if (typeof source.requestVideoFrameCallback === 'function') {
          const tick = (_: number, { presentedFrames }: VideoFrameCallbackMetadata) => {
            takeFrame(source, presentedFrames, changed);
            videoFrame = source.requestVideoFrameCallback(tick);
          };
          videoFrame = source.requestVideoFrameCallback(tick);
        }
        // Frame callbacks cover playback; `timeupdate` only where they don't exist, or it repainted
        // every lens over the video four extra times a second.
        const names = ['seeked', 'loadeddata', 'resize', 'pause'];
        if (typeof source.requestVideoFrameCallback !== 'function') names.push('timeupdate');
        const other = () => {
          frameChanged(source);
          changed();
        };
        for (const name of names) source.addEventListener(name, other, { signal: events.signal });
      }
      return {
        invalidate: changed,
        dispose() {
          if (!sources.delete(source)) return;
          events.abort();
          if (videoFrame && source instanceof HTMLVideoElement) source.cancelVideoFrameCallback(videoFrame);
          stopped?.();
        },
      };
    }
    const found = foundSources({
      sources,
      follow: (source) => followSource(source),
      ready: (source) => loaded({ target: source }),
      *glass() {
        for (const host of lenses.keys()) if (host.isConnected) yield host.getBoundingClientRect();
      },
    });
    const scene: GlassScene = {
      root,
      invalidate: () => invalidate('api'),
      registerSource(source) {
        found.release(source);
        if (dead || sources.has(source)) throw Error('Source unavailable or already registered');
        const followed = followSource(source, () => {
          sourceStops.delete(source);
          invalidate('source');
        });
        sourceStops.set(source, followed.dispose);
        invalidate('source');
        return followed;
      },
      attachLens(host, initial = {}, lensOptions = {}) {
        if (dead || host.hasAttribute('data-glass-lens')) throw Error('Lens unavailable or already attached');
        // A lens that stays put while the root, the page or an element, scrolls beneath it.
        if (lensOptions.fixed ?? isViewportFixed(host)) {
          const start = (material: GlassMaterial) => {
            // Per lens and reference-counted per scroller: scenes on different roots each keep
            // their own scroller fresh.
            const releaseKeepalive = scrollKeepalive
              ? holdScrollKeepalive(isPageRoot(root) ? null : root)
              : undefined;
            const fixed = fixedDocumentLens(
              root,
              host,
              material,
              sources,
              fixedOptions,
              counters,
              () => {
                releaseKeepalive?.();
                hosts.delete(host);
                lenses.delete(host);
                fixedLenses.delete(fixed);
                sceneFixed.delete(fixed);
                lensesChanged();
                invalidate('lens');
              },
              Math.max(0, lensOptions.overflow ?? 0),
              documentList,
              reduce,
              lensOptions.onScheme,
              layers,
              lensOptions,
              (el) => placeIn(el, true),
              fixedBehind,
            );
            fixedLenses.add(fixed);
            sceneFixed.add(fixed);
            fixed.relayer();
            hosts.set(host, { kind: 'fixed', startup: fixed.startup });
            lensesChanged();
            lenses.set(host, fixed);
            return fixed.handle;
          };
          // Glass that stays on screen starts now. Fixed glass that scrolls away with the page (over a
          // scroll panel) runs only near the screen: each has a worker, a WebGL context and a sampler,
          // and six of them idle, far off screen, cost an iPhone a tenth of its frames.
          const handle = isViewportFixed(host) ? start(initial) : nearScreen(host, initial, start);
          return pressable(handle, host, lensOptions);
        }
        const backend = sharedBackend();
        const id = ++nextId,
          sheet = document.createElement('canvas');
        const canvas = document.createElement('canvas');
        const isolation = host.style.isolation;
        host.style.isolation = 'isolate';
        const position = host.style.position,
          needsPosition = getComputedStyle(host).position === 'static';
        host.setAttribute('data-glass-lens', '');
        const startup: LensStartup = { attached: performance.now() };
        hosts.set(host, { kind: 'flowing', startup });
        lensesChanged();
        const setState = (state: LensState) => {
          if (host.getAttribute('data-glass') !== state) host.setAttribute('data-glass', state);
        };
        setState('pending');
        if (needsPosition) host.style.position = 'relative';
        canvas.setAttribute('aria-hidden', 'true');
        canvas.setAttribute('data-glass-canvas', '');
        canvas.style.cssText =
          'position:absolute;z-index:-1;inset:0;width:100%;height:100%;pointer-events:none;visibility:hidden;';
        host.prepend(canvas);
        // Frames are copied into a 2D canvas. A `bitmaprenderer` context would take the worker's
        // ImageBitmap without the copy, but measured no main-thread gain, and Chromium can't read
        // such a canvas back (drawImage gives transparent pixels), which breaks page capture.
        const ctx = canvas.getContext('2d')!;
        function present(frame: CanvasImageSource, w: number, h: number, top?: number) {
          if (canvas.width !== w) canvas.width = w;
          if (canvas.height !== h) canvas.height = h;
          ctx.globalCompositeOperation = 'copy';
          if (top === undefined) ctx.drawImage(frame, 0, 0, w, h);
          else ctx.drawImage(frame, 0, top, w, h, 0, 0, w, h);
        }
        // A material transition steps here, and the lens redraws with each step.
        const look = lensMaterial(host, initial, reduce, lensOptions.onScheme, () => {
          if (!alive) return;
          restyled();
          wake();
        }, () => measureBackdrop());
        let material = look.current,
          materialVersion = 0,
          // The host's style may have changed: re-read its radius and color scheme before drawing.
          styleDirty = false,
          alive = true,
          readVersion = -1,
          texture = 0,
          last = '',
          dirtyPixels = true,
          // Pictures arrived when the first sheet was last held back for some that hadn't.
          pictureHold = -1,
          // The pending repaint is only for a live source (a video or canvas) changing under it.
          liveOnly = false;
        let live: Around | undefined,
          // How long painting only that has taken lately.
          liveMs = 0,
          liveTimer = 0;
        let area: Rect | undefined,
          list: DisplayList | undefined,
          scale = 0,
          // The area the lens sampled when its sheet was last painted, and whether content
          // changed in the sheet's margin since.
          paintedNeed: Rect | undefined,
          marginStale = false,
          paintedX = NaN,
          paintedY = NaN,
          // What the lens slides along with and where that was when it was last painted, and where the lens
          // itself was then, when last looked at and when last drawn.
          slid: { by: Element; box: Rect; from: Rect; at: Rect; drawn: Rect } | undefined,
          // A picture of that alone, laid over the page behind it, and where it was painted.
          float: { canvas: HTMLCanvasElement; key: string; revision: number; area: Rect; list: DisplayList } | undefined,
          // Not before this: the page paints something over it, or cuts it off.
          floatAfter = 0,
          // When what's under the lens was last painted, how long that and its upload take, and whether a
          // change by an animation is waiting for its turn.
          paintedAt = -Infinity,
          paintMs = 0,
          owed = false,
          // Where the lens was when its glass was last presented.
          presentedLens: Rect | undefined,
          drawnMaterial = -1,
          drawnAt = -Infinity,
          // When the lens last moved (relative to the scene), for `inMotion`.
          movedAt = -Infinity,
          // When the lens last went across the page, and when up or down it.
          acrossAt = -Infinity,
          downAt = -Infinity,
          // When its size last changed.
          sizedAt = -Infinity,
          // When content under the lens last made its sheet repaint, to tell a steady change.
          changedAtFrame = -Infinity,
          changedIn = -Infinity,
          // Whether the lens may move relative to the page: a positioned or transformed host (moved
          // by script or animation) from the start, an in-flow one once it has left its sheet.
          roamed = false,
          // The bars its list left out, and which of them lie behind it.
          barsOf: Element[] | undefined,
          behind: Element[] = [];
        const wanders = !needsPosition || getComputedStyle(host).transform !== 'none';
        let inView = false;
        const restyle = () => {
          styleDirty = true;
          placed = undefined;
          carriedAt = -1;
          wake();
        };
        // What the lens sits on inside other glass, looked up as it paints (the glass around it may
        // attach after it does), and whether that has changed since.
        let around: ReturnType<typeof beneath>,
          aroundDirty = false,
          // Whether the dialog or popover it's in was closed when last looked at.
          shut = true;
        // Where it was on the screen when last measured, and how far past that it samples.
        let seen: Rect | undefined,
          reach = 0;
        // The dialog or popover this lens is the glass of (or lies in), and how many it's in.
        let over: Element | undefined,
          depth = 0;
        // The panel's glass, when the renderer lays it under this one.
        let laidOn: PanelGlass | undefined,
          // Where the content on that glass was when read, by the element around the lens, and that
          // element's size in the layout.
          contentAt: (Rect & { layout: string }) | undefined,
          contentPaints = false,
          // For a menu over a panel: the panel's content around the glass in it (see `strata`), and that
          // glass, laid between.
          parts: { canvas: HTMLCanvasElement; key: string; paints: boolean; revision: number }[] = [],
          fields: NonNullable<DisplayList['glass']> = [],
          // Laying it failed: this lens reads and paints all that's under it instead.
          alone = false,
          drawings = 0,
          // A re-read put off (`later`).
          pending: ReturnType<typeof setTimeout> | undefined,
          /**
           * The scroller that carried it away from where it was drawn, when that last scrolled, and
           * whether what's beneath its content is hidden there (`coveredIn`), looked up when needed.
           */
          ride: { scroller: Element; at: number; covered?: boolean } | undefined,
          // Where on the screen it was drawn.
          drawnSeen: Rect | undefined;
        const onTop = new Map<Element, { since: number; over: boolean }>();
        /** Whether a scroller lies over this lens, which then never shows what scrolls in it: a sheet's, over the page's glass. */
        const liesOver = (scroller: Element) => {
          let known = onTop.get(scroller);
          if (!known || known.since !== placedSince) {
            const over = !overlay(host) && !scroller.contains(host) && !host.contains(scroller) && paintsOver(scroller, host);
            onTop.set(scroller, (known = { since: placedSince, over }));
          }
          return known.over;
        };
        const sized = (a: Rect, b: Rect) => a.width === b.width && a.height === b.height;
        /**
         * Read what's under this glass again, but not yet. A menu reads all of the panel it's over at once.
         * Beside it, the button that opened it springs back for half a second, and doing that on each of
         * those frames painted the whole sheet 55 times as a list opened: 124 MB of uploads. So changes
         * that stay inside other glass wait until the menu has opened, and then come four times a second.
         */
        const later = () => {
          pending ??= setTimeout(() => {
            pending = undefined;
            if (!alive) return;
            if (performance.now() - movedAt < 300) return later();
            aroundDirty = true;
            wake();
          }, 250);
        };
        /**
         * Something in there changed: content, or (`glassAt`, its place on the screen) other glass,
         * which drew again. That counts only where this lens shows it. Two fields in a sheet otherwise
         * drew for each other for as long as it was open, at 140 MB of uploads a second. `scrolled`: it's
         * a scroller whose content moved, which matters to a menu over it; glass in it moves along. `within`: the change stays inside
         * that glass (a pressed button growing, on every frame), which only a menu over it shows.
         */
        const insider: Parameters<typeof insiders.add>[0] = (changed, { glassAt: at, scrolled, within } = {}) => {
          if (aroundDirty) return;
          const layer = (changed instanceof Element ? changed : changed.parentElement)?.closest('[popover],dialog');
          if (around) {
            if (scrolled || !around.top.contains(changed) || around.holder.contains(changed)) return;
            // A menu opening from the panel lies over all of it.
            if (layer && layer !== around.top && around.top.contains(layer) && !layer.contains(host)) return;
            if (at && !around.through.has(changed as Element)) return;
            if (within && !around.through.has(within) && !within.contains(host)) return;
          } else if (!over || !layer || layer === over || !layer.contains(over)) return;
          if (at && !(seen && intersects(at, expand(seen, reach)))) return;
          // (The button a menu opened over isn't read, though it springs back and draws on under the menu.)
          for (const button of covered) if (button.contains(changed)) return;
          // Glass laid under this one is laid as it is: only the rest is read again.
          const laid = at && laidOn && (changed === laidOn.host || (!around && fields.some((field) => field.host === changed)));
          if (!laid && !around && (at || within)) return later();
          if (!laid) aroundDirty = true;
          wake();
        };
        /** The nearest element around `el` that has a box: a popover's trigger is in a `display: contents`. */
        const boxAround = (el: Element) => {
          let box = el.parentElement!;
          while (!box.getClientRects().length && box.parentElement) box = box.parentElement;
          return box;
        };
        const placeOf = (el: Element, world: { x: number; y: number }): Rect => {
          const r = el.getBoundingClientRect();
          return { x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height };
        };
        /**
         * Where the popover this glass is in will be once it has grown open: its box without its own
         * transform. All of what it will lie on is painted at once then, and no more than that.
         */
        const openBox = (world: { x: number; y: number }): Rect | undefined => {
          if (!(over instanceof HTMLElement) || !over.hasAttribute('popover')) return undefined;
          const { offsetWidth: width, offsetHeight: height } = over,
            now = placeOf(over, world),
            [ox, oy] = getComputedStyle(over).transformOrigin.split(' ').map(parseFloat);
          const box = { x: now.x - ox * (1 - now.width / width), y: now.y - oy * (1 - now.height / height), width, height };
          return Number.isFinite(box.x + box.y) ? box : undefined;
        };
        /**
         * While the popover this glass is in grows and its glass is drawn as it will be at rest
         * (`growths`): where a place in the popover, in scene coordinates, will be then. That's `known`,
         * where it was last worked out to be, if it hasn't changed.
         */
        const atRest = (world: { x: number; y: number }): ((rect: Rect, known?: Rect) => Rect) | undefined => {
          if (!over) return undefined;
          const was = growths.get(over);
          if (was?.frame !== frame) {
            const now = animated && placeOf(over, { x: 0, y: 0 }),
              box = now && openBox({ x: 0, y: 0 });
            if (!now || !box) return void growths.delete(over);
            // (The browser's own time for the frame: ours starts after whatever else the page does in it.)
            const at = Number(document.timeline?.currentTime ?? frameStarted),
              late = !!was && (was.late || at - was.at > GROWING_LATE_MS),
              small = now.width * now.height < GROWING_FROM ** 2 * box.width * box.height;
            growths.set(over, { frame, at, now, box, late, whole: late || small });
          }
          const { now, box, whole } = growths.get(over)!;
          if (!whole || !now.width || !now.height) return undefined;
          const kx = box.width / now.width,
            ky = box.height / now.height;
          return (rect, known) => {
            const x = box.x - world.x + (rect.x + world.x - now.x) * kx,
              y = box.y - world.y + (rect.y + world.y - now.y) * ky,
              width = rect.width * kx,
              height = rect.height * ky;
            // Worked out from a scaled box, it wobbles by a fraction of a pixel, and each time the glass
            // would be drawn again.
            const same =
              known &&
              Math.max(Math.abs(known.x - x), Math.abs(known.y - y), Math.abs(known.width - width), Math.abs(known.height - height)) < 1;
            return same ? { x: known.x, y: known.y, width: known.width, height: known.height } : { x, y, width, height };
          };
        };
        /** The panel's own glass under this one, once drawn; only the page's renderer can lay it. */
        const panelUnder = () => {
          if (!mover || alone) return undefined;
          if (!around || aroundDirty) around = beneath(host);
          if (around)
            for (const el of around.through) {
              const glass = panelGlass.get(el);
              if (glass?.drawn && glass.base?.()) return glass;
            }
          // A panel opened from another: a select in a sheet.
          const lower = !around && over?.parentElement?.closest('[popover],dialog');
          if (lower)
            for (const glass of panelGlass.values()) if (glass.drawn && glass.base?.() && overlay(glass.host) === lower) return glass;
          return undefined;
        };
        /** What other glass needs of this one, kept while it's in a panel. */
        const record = () => {
          let mine = panelGlass.get(host);
          if (!mine) panelGlass.set(host, (mine = { host, bars: [], shownIn: -1 }));
          return mine;
        };
        /** Whether the panel this is the glass of has other glass in it. */
        const holdsGlass = () => [...lenses.keys()].some((other) => other !== host && over!.contains(other));
        const isBehind = (bar: Element) => bar.contains(host) || !paintsOver(bar, host);
        /** Nothing behind the lens shows: an opaque thumb at rest. It reads, paints and follows nothing. */
        const opaque = () =>
          material.tint >= 1 && !material.tintShade && !material.adaptive && !material.ambient && !material.inspection;
        let blank = false;
        // Measured with a frame the lens renders anyway, at most every 150 ms; after a burst of
        // frames, once more with a frame of its own (`toneNext`).
        let toneNext = false;
        function measureBackdrop() {
          toneNext = true;
          last = '';
          wake();
        }
        const tone = toneWatch(host, lensOptions.tone, lensOptions.onTone, measureBackdrop, restyle, () => look);
        const feedTone = (reading: BackdropReading | undefined) => alive && tone.feed(reading);
        const measureTone = (optics: Optics, job: RenderJob) => {
          try {
            optics.tone(job, feedTone);
          } catch {
            /* The glass is drawn; the tone waits for the next measurement. */
          }
        };
        const sizeOf = (el: Element) => `${(el as HTMLElement).offsetWidth}/${(el as HTMLElement).offsetHeight}`;
        // Where the layout has the host, whatever its own transform.
        const layoutOf = () => `${host.offsetLeft}/${host.offsetTop}/${sizeOf(host)}`;
        let layout = '';
        /**
         * A page lens's place in scene space, measured once per content version (but for versions
         * that only scrolled a panel it isn't in). Scrolling the page can't move it, and anything else that can (layout and content changes, a resize,
         * its own or an ancestor's attributes, `invalidate()`) clears this, so scroll frames read
         * no layout at all: on a phone, measuring 48 lenses every frame cost more than drawing.
         * A lens under a fixed or sticky ancestor moves with the scroll and is measured each time.
         *
         * `held`: measured while a menu held the button it's in small. The menu lets go without a word, so
         * the button grew back with the picture it had at that size.
         */
        let placed: { version: number; lens: Rect; held: boolean } | undefined,
          pinned = false,
          // Whether an animation is moving it.
          animated = false,
          // Whether it's under a fixed or sticky ancestor, and the version that was looked up at.
          carried = false,
          carriedAt = -1;
        const scrollsWithViewport = (el: HTMLElement | null) => {
          for (; el; el = el.parentElement) if (/^(fixed|sticky)$/.test(getComputedStyle(el).position)) return true;
          return false;
        };
        const lensResize = new ResizeObserver(restyle);
        lensResize.observe(host);
        // A sibling overlay can move independently of its scene's observed subtree.
        const placement = new MutationObserver((records) => {
          if (records.some((record) => record.attributeName === 'data-lifted')) aroundDirty = !!around;
          // Moving it changes where it is, not how it looks: a dragged thumb read its style again on
          // every frame.
          if (
            records.some(
              ({ attributeName, oldValue, target }) =>
                attributeName !== 'data-lifted' &&
                (attributeName !== 'style' || looks(oldValue) !== looks((target as Element).getAttribute('style'))),
            )
          )
            return restyle();
          placed = undefined;
          wake();
        });
        let watched: HTMLElement[] = [];
        /**
         * Watch everything the lens is in. What that is can change after it attached: `bindDialog` puts
         * a holder around its panel and pins it to the screen once the sheet has settled. A lens that
         * didn't hear of it kept the page as it was when the sheet opened, however far that scrolled.
         */
        const watchAncestors = () => {
          let known = 0;
          for (let at: HTMLElement | null = host; at; at = at.parentElement) if (watched[known++] !== at) known = Infinity;
          if (known === watched.length) return;
          watched = [];
          depth = 0;
          placement.disconnect();
          for (let ancestor: HTMLElement | null = host; ancestor; ancestor = ancestor.parentElement) {
            watched.push(ancestor);
            if (ancestor.matches('[popover],dialog')) depth++;
            placement.observe(ancestor, {
              attributes: true,
              attributeOldValue: true,
              attributeFilter: ['style', 'class', 'hidden', 'open', 'data-glass-scheme', 'data-lifted'],
            });
          }
          carriedAt = -1;
        };
        watchAncestors();
        const hide = () => {
          if (canvas.style.visibility !== 'hidden') canvas.style.visibility = 'hidden';
          panelGlass.delete(host);
          last = '';
        };
        const pageScene = isPageRoot(root);
        const beside = !pageScene && !(root as HTMLElement).contains(host);
        /**
         * The part of the lens its scroller shows. The viewport hides nothing a page lens needs hiding
         * (off-screen canvas pixels are never seen), so a page lens is never cut: its drawing doesn't
         * depend on the scroll position, and scrolling doesn't redraw it.
         */
        function shownPart(lens: Rect, world: { x: number; y: number; clip: Rect }): Rect {
          if (pageScene) return lens;
          const port = { ...world.clip, x: world.clip.x - world.x, y: world.clip.y - world.y };
          const x = Math.max(lens.x, port.x),
            y = Math.max(lens.y, port.y);
          return {
            x,
            y,
            width: Math.min(lens.x + lens.width, port.x + port.width) - x,
            height: Math.min(lens.y + lens.height, port.y + port.height) - y,
          };
        }
        function measure() {
          let world = frameGeometry();
          // Beside an element scroller (not inside it, where it moves with the content), the lens
          // samples the content where Chrome's rubber band has it.
          const stretch = beside ? (elastic?.offset(phasing ? frameStarted : performance.now()) ?? 0) : 0;
          if (stretch) world = { ...world, y: world.y - stretch };
          let lens: Rect, b: Rect;
          const animates = () => frameAnimated().some((target) => target.contains(host));
          if (pageScene && !pinned && placed && placed.version >= placedSince && !(placed.held && animates())) {
            lens = placed.lens;
            animated = false;
            b = { x: lens.x + world.x, y: lens.y + world.y, width: lens.width, height: lens.height };
          } else {
            watchAncestors();
            const r = canvas.getBoundingClientRect();
            b = { x: r.left, y: r.top, width: r.width, height: r.height };
            lens = { x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height };
            // An animation on the lens or an ancestor (a popover growing open, a card sliding in)
            // moves it without touching the DOM: measure it every frame, and keep frames coming,
            // until the animation ends. (Starting one should change a style or class, as
            // `anchorPopover` does, so the lens looks again.)
            animated = animates();
            if (animated) {
              motionUntil = Math.max(motionUntil, performance.now() + 100);
              // In motion from its first frame, so it renders on the page thread in the frame that
              // shows it: a menu's first opening otherwise waited on the worker for a few frames,
              // showing no glass (or the CSS fallback), then the glass popped in.
              movedAt = performance.now();
            }
            if (pageScene) {
              if (carriedAt < placedSince) {
                carried = scrollsWithViewport(host);
                carriedAt = version;
              }
              pinned = animated || carried;
              placed = pinned ? undefined : { version, lens, held: [...covered].some((button) => button.contains(host)) };
            }
          }
          return { bounds: b, lens, clip: shownPart(lens, world), world };
        }
        function restyled() {
          material = look.current;
          materialVersion++;
        }
        /** Measure, read and paint; returns the frame to render, or nothing when it's current. */
        function prepare(): FlowJob | undefined {
          if (!alive || dead || document.hidden) return;
          const measured = measure(),
            { bounds, world } = measured;
          let { lens, clip } = measured;
          if (!bounds.width || !bounds.height || clip.width <= 0 || clip.height <= 0) {
            if (over) growths.delete(over);
            inView = false;
            shut = true;
            hide();
            return;
          }
          // Off screen: nothing to draw, and the last frame stays for when it scrolls back in.
          // (Before restyling: an off-screen lens never catches up with the content version, so
          // checking its style first re-read it on every frame.)
          inView = intersects(bounds, frameViewport());
          if (!inView) return;
          if (depth) layout = layoutOf();
          const slider = depth ? undefined : sliderAround(host);
          // The host's style (radius, color scheme) is read again only when something could have
          // changed it: its own or an ancestor's attributes, or content changes over it (a theme
          // attribute on a container, say). Changes elsewhere on the page don't touch it.
          if (styleDirty || (readVersion !== version && affected(readVersion, expand(lens, 1), undefined, () => true, (d) => !!d.slid && d.slider === slider))) {
            styleDirty = false;
            if (look.restyle()) restyled();
          }
          const plain = opaque() && !tone.wanted;
          if (plain && !blank) {
            // One clear pixel in place of the sheet, until something shows through again.
            blank = true;
            insiders.delete(insider);
            around = undefined;
            sheet.width = sheet.height = 1;
            texture++;
          } else if (!plain && blank) {
            blank = false;
            area = undefined;
          }
          if (blank) {
            area = lens;
            list = undefined;
            dirtyPixels = false;
          }
          // A dialog or popover opening reads what it lies on afresh: other glass there may have changed
          // unheard, since only this lens reads it.
          over = overlay(host);
          if (over && shut) aroundDirty = true;
          shut = false;
          const rested = blank ? undefined : atRest(world);
          if (rested) {
            lens = rested(lens, presentedLens);
            clip = shownPart(lens, world);
            // One picture serves until the panel is at rest, unless the material changes. What it lies on
            // changes meanwhile (the button that opened it springs back beside it), but drawing the panel
            // and the glass in it for that took a phone all the time it had.
            if (last && drawnMaterial === materialVersion && presentedLens && equalRect(lens, presentedLens)) return void wake();
          }
          const padding = blank ? 0 : opticalReach(material, lens);
          const need = expand(lens, padding);
          seen = bounds;
          reach = padding;
          // Carried by a scroller, its canvas goes along and so does all that's around it. Drawing each
          // field of a sheet on every frame of a scroll, and on some sheets reading and painting what's
          // under it first, took a phone's frames for pictures that look the same.
          let ridden = false;
          if (
            ride?.scroller.contains(host) &&
            presentedLens &&
            sized(lens, presentedLens) &&
            (last || toneNext) &&
            drawnMaterial === materialVersion &&
            fullAt <= readVersion &&
            !(blank || rested || dirtyPixels)
          ) {
            const moved = !equalRect(lens, presentedLens),
              rests = performance.now() - ride.at > CARRIED_REST_MS;
            if (around || (ride.covered ??= coveredIn(ride.scroller, host))) {
              const port = placeOf(ride.scroller, { x: 0, y: 0 });
              // A menu over it lays its picture where it is now.
              const mine = panelGlass.get(host);
              if (mine?.drawn && moved) mine.drawn = { ...mine.drawn, rect: lens };
              // Nothing of it shows: it's drawn as it comes back.
              if (moved && !intersects(bounds, port)) return;
              // With a ground of its own it's right as it is, unless it was cut off by the scroller's edge
              // when it was drawn (it shows what's beyond that), or something else in there has changed.
              const whole = !!drawnSeen && contains(port, around ? expand(drawnSeen, CARRIED_EDGE) : drawnSeen),
                right = !around && whole && !affected(readVersion, need, list?.bars, () => true);
              if (!rests && (right || (!around && !contains(port, bounds) && performance.now() - drawnAt < CARRIED_REST_MS)))
                return void wake();
              if (!moved) {
                ride = undefined;
                if (right) {
                  readVersion = version;
                  marginStale = true;
                  return;
                }
              } else {
                // On a panel's glass the page shows through, so it's drawn as often as its turn comes, and at
                // once after it was drawn at the edge, where it shows the bare page beside the panel.
                if (whole && !turns.includes(flow)) {
                  carriedOff.add(flow);
                  return void wake();
                }
                ridden = true;
              }
            }
          }
          // Two pixels to a CSS pixel are plenty for a card's frost, but a control's small clear lens
          // stands in for the text and lines under it, and has to be as sharp as they are.
          const small = lens.width * lens.height <= SMALL_LENS;
          const output = Math.min(
            window.devicePixelRatio || 1,
            small ? 3 : 2,
            4096 / (Math.max(need.width, need.height) + 160),
          );
          const nextScale = Math.min(output, backdropDetail(material));
          // Within one content version a re-read (to cover more of the page) holds the same
          // content, so the sheet is repainted only for new content, a new area or scale, or a
          // list whose fixed or sticky content moved with the scroll.
          // In motion: moved within the last 300 ms (a drag or an animation, not new content).
          const stamp = performance.now();
          if (presentedLens && !ridden && !equalRect(presentedLens, lens)) {
            movedAt = stamp;
            if (Math.abs(lens.width - presentedLens.width) + Math.abs(lens.height - presentedLens.height) > 0.1)
              sizedAt = stamp;
            // Which way it's going: a thumb on a rail needs room beside it, not above.
            if (Math.abs(lens.x + lens.width / 2 - presentedLens.x - presentedLens.width / 2) > 0.5) acrossAt = stamp;
            if (Math.abs(lens.y + lens.height / 2 - presentedLens.y - presentedLens.height / 2) > 0.5) downAt = stamp;
          }
          const inMotion = stamp - movedAt < 300;
          if (inMotion) motionUntil = Math.max(motionUntil, movedAt + 300);
          // Glass in a list that is growing open (a search field) grows with it, its last picture too, and
          // is drawn again only now and then. On every frame, it was half of what the opening dropped:
          // Safari pays for each lens copied out of the shared canvas.
          if (
            presentedLens &&
            stamp - sizedAt < 100 &&
            stamp - drawnAt < 100 &&
            lens.width < 1.3 * presentedLens.width &&
            over?.hasAttribute('popover') &&
            (around ??= beneath(host))
          )
            return void wake();
          // The frame's size: exact, but in steps while a panel's changes on every frame (a menu
          // growing), so its canvas and the one it's drawn on are seldom reallocated. A thumb's stays
          // exact: its hairline would soften.
          const pixels = (length: number) =>
            Math.max(1, !small && stamp - sizedAt < 100 ? Math.ceil((length * output) / 32) * 32 : Math.round(length * output));
          const size = { width: pixels(lens.width), height: pixels(lens.height) };
          // First paints share a frame up to a point, then wait for the next: a panel of twenty
          // sliders scrolling into view was painted whole in one frame, 60 to 100 ms on an iPhone.
          // The fallback shows meanwhile, as it does until any lens is live.
          const crowded = () => {
            if (presentedLens || inMotion) return false;
            if (firstPaints >= FIRST_PAINTS || performance.now() - frameStarted > FIRST_PAINT_MS) {
              wake();
              return true;
            }
            firstPaints++;
            return false;
          };
          // The bars behind the lens, or the panel's glass under it: laid over its sheet by the renderer.
          let laid: Picture[] = [];
          let on = over && !blank ? panelUnder() : undefined;
          // (A menu reaching past what the panel under it has painted reads all of it for itself.)
          if (on && !around && !contains(on.base!()!.sheet, need)) on = undefined;
          if (!on !== !laidOn) {
            area = contentAt = list = undefined;
            dirtyPixels = true;
          }
          laidOn = on;
          const base = on?.base!();
          if (on && base) {
            // The content on that glass moves with the element around the lens, seldom under it; under a
            // menu, with the panel.
            const carrier = around ? boxAround(around.holder) : on.host,
              place = placeOf(carrier, world),
              at = { ...(around && rested ? rested(place, contentAt) : place), layout: sizeOf(carrier) };
            // While a panel grows open (`transform`), what's in it grows along, so the last picture does
            // too. (Read again on each frame, a search field in a list cost 1.2 MB a frame.) It's read
            // again before it gets soft, and once the panel is at rest.
            const was = contentAt,
              grown = !!was && Math.abs(at.width - was.width) + Math.abs(at.height - was.height) >= 0.5,
              soft = !!was && Math.max(at.width / was.width, at.height / was.height) >= 2;
            const still = was?.layout === at.layout && (!grown || (inMotion && !soft));
            if (still && grown) wake();
            /** A place in the picture, where that is now (1), or the other way around (-1). */
            const shift = (rect: Rect, by: 1 | -1): Rect => {
              const [from, to] = by > 0 ? [contentAt!, at] : [at, contentAt!],
                x = from.width ? to.width / from.width : 1,
                y = from.height ? to.height / from.height : 1;
              return {
                x: to.x + (rect.x - from.x) * x,
                y: to.y + (rect.y - from.y) * y,
                width: rect.width * x,
                height: rect.height * y,
              };
            };
            // (`dirtyPixels`: a video in there has a new frame. A full invalidation: a font, a theme.)
            const stale = aroundDirty || dirtyPixels || !still || fullAt > readVersion;
            if (stale || scale < nextScale || !area || !contains(area, shift(need, -1))) {
              if (crowded()) return;
              const started = performance.now();
              contentAt = at;
              scale = nextScale;
              const paints = ({ ops }: DisplayList) => ops.some((op) => op.kind === 'draw' || op.kind === 'text');
              if (around) {
                area = expand(need, 16);
                list = readScene(root, area, sources, { only: around.top, through: around.through, below: around.holder, on: on.host });
                counters.readMs += performance.now() - started;
                contentPaints = paints(list);
                if (contentPaints) paintSheet(area, list, small);
              } else {
                // All that the menu will lie on, at once.
                area = unite(expand(need, 16), expand(openBox(world) ?? at, padding + 16));
                list = readScene(root, area, sources, {
                  only: overlay(on.host),
                  over,
                  below: over,
                  on: on.host,
                  laid: (field) => !!panelGlass.get(field)?.drawn,
                });
                fields = (list.glass ?? []).filter((field) => field.host !== on.host);
                counters.readMs += performance.now() - started;
                parts = strata(list, on.host).map((part, i) => {
                  const layer = parts[i] ?? { canvas: document.createElement('canvas'), key: `part${i}/${id}`, paints: false, revision: 0 };
                  layer.paints = paints(part);
                  if (layer.paints) {
                    paintInto(layer.canvas, area!, part, true);
                    layer.revision++;
                  }
                  return layer;
                });
              }
            }
            aroundDirty = dirtyPixels = liveOnly = false;
            readVersion = version;
            insiders.add(insider);
            on.shownIn = frame;
            if (around) {
              laid = [...on.bars, on.drawn!];
              if (contentPaints) laid.push({ key: `on${id}`, canvas: sheet, revision: texture, rect: shift(area, 1) });
            } else {
              const rect = shift(area, 1),
                [under, content, top] = parts.map(({ canvas, key, revision, paints }) => (paints ? [{ key, canvas, revision, rect }] : []));
              const between = fields.flatMap(({ host, clip }) => {
                const field = panelGlass.get(host);
                if (!field?.drawn || !intersects(field.drawn.rect, need)) return [];
                field.shownIn = frame;
                return [clip ? { ...field.drawn, clip: shift(clip, 1) } : field.drawn];
              });
              laid = [...on.bars, ...under, on.drawn!, ...content, ...between, ...top];
            }
            const mine = record();
            // A panel on a panel, with glass of its own in it: all of this lies under that.
            mine.base = around || !holdsGlass() ? undefined : on.base;
            mine.bars = laid;
            return frameJob({ measured, lens, clip, need, size, inMotion, laid, on: base, mine });
          }
          // Glass on something that floats (a card over a phone that bobs up and down) moves with all that's
          // in there, so that's painted once, apart, and laid over the page behind it where it is now. Painted
          // and uploaded again on every frame, two such cards took Safari 610 ms a second.
          const box = slider && placeOf(slider, world);
          let along = false,
            off = false,
            drifted = 0;
          if (slid) {
            // (Measured by the lens: the box is rounded apart from it. That tells of anything else, though:
            // the lens moving in there, or all of it growing or turning.)
            const { box: was, from, at, drawn } = slid,
              x = lens.x - from.x,
              y = lens.y - from.y;
            drifted = Math.max(Math.abs(lens.x - drawn.x), Math.abs(lens.y - drawn.y));
            along =
              slid.by === slider &&
              Math.abs(lens.width - from.width) + Math.abs(lens.height - from.height) < 0.05 &&
              sameSize(box!, was) &&
              Math.max(Math.abs(box!.x - was.x - x), Math.abs(box!.y - was.y - y)) < 1.05;
            if (!float) {
              // In one picture with the page: it goes along whole, until the page is too far off in it.
              along &&= drifted <= SLID_MOST;
              off = !along && !equalRect(at, from);
              if (along) {
                const go = (r: Rect | undefined) => r && { ...r, x: r.x + lens.x - at.x, y: r.y + lens.y - at.y };
                area = go(area);
                paintedNeed = go(paintedNeed);
              }
            } else if (slid.by !== slider || mover === null) {
              // It came to rest: in one picture again.
              dropPictures([float.key]);
              float = undefined;
              off = true;
            }
            slid.at = lens;
          }
          const goesAlong = (d: Damage) => !!slid && d.slider === slider && (float ? !!d.slider : along && !!d.slid);
          let floatStale =
            !!float &&
            (!along ||
              dirtyPixels ||
              scale < nextScale ||
              affected(readVersion, need, undefined, liesOver, (d) => d.slider === null || (d.slider === slider && !!d.slid)));
          // A sheet finer than the glass needs now serves until it repaints anyway.
          const moved = !area || scale < nextScale || !contains(area, need);
          // Damage under what the lens samples repaints now. Damage only in the sheet's margin
          // is remembered, and repaints if the lens moves within the sheet before then.
          const fresh = readVersion !== version;
          let changed = aroundDirty || off || (fresh && affected(readVersion, need, list?.bars, liesOver, goesAlong));
          if (fresh && !changed && area && affected(readVersion, area, list?.bars, liesOver, goesAlong)) marginStale = true;
          const shifted = marginStale && !!paintedNeed && !equalRect(need, paintedNeed);
          // Something animated under it that is costly to paint (a phone with a shadow, its screen sliding): 30
          // times a second, one lens a frame. (WebGL waits for the painting: 10 ms for each of two cards.)
          if ((changed || floatStale) && !(moved || off || shifted || dirtyPixels) && (!float || along) && last && animatedOnly(readVersion)) {
            if (paintMs > COSTLY_MS && (stamp - paintedAt < COSTLY_GAP_MS || costlyIn >= frame - 1)) {
              owed = true;
              changed = floatStale = false;
              wake();
            }
          } else if (owed && !changed && !floatStale && stamp - paintedAt >= COSTLY_GAP_MS && costlyIn < frame - 1) {
            if (float) floatStale = true;
            else changed = true;
          }
          if (owed && !changed && !floatStale) wake();
          // Fixed and sticky content was painted where the scroll position had it. What of it has passed
          // under the glass since repaints the sheet; what is only in the margin, or was beyond it,
          // doesn't. (A menu held open over a scrolling page repainted on every frame for a bar 100 px
          // away.) A sticky element is anywhere between where it was and where a fixed one would be.
          const slidX = paintedX - world.x,
            slidY = paintedY - world.y;
          const scrolled =
            (slidX !== 0 || slidY !== 0) &&
            !!list?.stuck.some((b) =>
              intersects(
                {
                  x: b.x + Math.min(0, slidX),
                  y: b.y + Math.min(0, slidY),
                  width: b.width + Math.abs(slidX),
                  height: b.height + Math.abs(slidY),
                },
                need,
              ),
            );
          // A lens over a playing source repaints on every frame of it, so the wide margin (which only
          // saves repaints when the lens moves) is pure cost: over the showcase's video it made each
          // sheet about 2.5 times the area the lens samples, rasterized and uploaded 30 times a
          // second. Such a repaint shrinks the sheet to the in-flow margin; moving widens it again.
          // Kept as it is, only that source is painted again (`around.ts`).
          let sameScene = false;
          if (dirtyPixels && liveOnly && !inMotion && !(moved || changed || shifted || scrolled)) {
            const tight = expand(need, 16);
            if (area && area.width * area.height > tight.width * tight.height * 1.2) area = tight;
            else sameScene = !!list && !!area && !float && !marginStale && !aroundDirty;
          }
          liveOnly = false;
          let steady = false;
          if (!blank && (moved || changed || shifted || scrolled)) {
            // The sheet's margin saves repainting when the lens moves a little. An in-flow lens moves
            // only with layout, which repaints anyway, so it starts with a small margin; a positioned
            // or transformed one may move, but most never do, so it starts with a modest one. (80 px
            // around each slider thumb of a settings panel painted 29 times what the glass showed.)
            // Either gets the wide one once it has left its sheet.
            if (area && !contains(area, need)) roamed = true;
            // Content that changes on every frame (a slider's fill, following its thumb) repaints
            // the sheet anyway, so a margin buys nothing: with the wide one, a dragged slider painted
            // and uploaded 2 MB a frame for a 60 x 40 thumb.
            // (Counted in frames too: judged by time alone, frames slowed by such repaints no longer
            // counted, and the wide margin made them slower still.)
            const since = stamp - changedAtFrame;
            steady = (changed || scrolled) && (since < 50 || (since < 200 && frame - changedIn <= 2));
            if (changed || scrolled) {
              changedAtFrame = stamp;
              changedIn = frame;
            }
            // A lens in motion gets a wide margin, so it leaves its sheet (and repaints) less often.
            if (moved || steady) {
              const beside = steady || ridden ? 16 : slider ? (stamp < floatAfter ? 16 : 32) : roamed && !inMotion ? 80 : wanders ? 32 : 16;
              const roams = inMotion && !steady && !slider,
                mx = roams && stamp - acrossAt < 300 ? 160 : beside,
                my = roams && stamp - downAt < 300 ? 160 : beside;
              const box = inMotion && !steady ? openBox(world) : undefined;
              area = box
                ? unite(expand(need, 16), expand(box, padding + 16))
                : { x: need.x - mx, y: need.y - my, width: need.width + 2 * mx, height: need.height + 2 * my };
            }
            scale = nextScale;
            dirtyPixels = true;
          }
          readVersion = version;
          // The page behind it a fraction of a pixel off doesn't show.
          if (
            float &&
            along &&
            pageScene &&
            !(dirtyPixels || floatStale || toneNext || list?.bars.length) &&
            last &&
            drawnMaterial === materialVersion &&
            drifted <= SLID_MOST
          ) {
            presentedLens = lens;
            return;
          }
          if (dirtyPixels && sameScene && liveMs > COSTLY_MS && last && drawnMaterial === materialVersion && !toneNext && !liveTurn(id)) {
            liveOnly = true;
            clearTimeout(liveTimer);
            liveTimer = window.setTimeout(wake, Math.max(8, liveAfter - performance.now()));
            return;
          }
          if (dirtyPixels && crowded()) return;
          // The shared list is read only for a lens that repaints.
          if (dirtyPixels && !sameScene) {
            const reading = performance.now();
            around = beneath(host);
            const page = slider && !over && !around ? withoutFloat(slider, need) : undefined;
            if (page) list = page;
            else if (over && !around) {
              list = readScene(root, area!, sources, { over, apart: mover !== null });
              leftOut(list);
              counters.readMs += performance.now() - reading;
              counters.sceneReads++;
            } else {
              list = flowingList(need, area!, world, steady);
              // A control on glass in a bar (tabs in a header) has the bar under that glass, so it's
              // painted into the sheet after all.
              if (around && !over && list.bars.some(isBehind)) {
                list = readScene(root, area!, sources, { boxes, extents: extents(flowExtents) });
                counters.sceneReads++;
              }
            }
            aroundDirty = false;
            if (around) {
              // The glass and content it sits on, over the page.
              const started = performance.now();
              const { top, through, holder } = around;
              const inner = readScene(root, area!, sources, { only: top, through, below: holder });
              counters.readMs += performance.now() - started;
              list = { ...list, ops: [...list.ops, ...inner.ops] };
              insiders.add(insider);
            } else if (depth > 1) insiders.add(insider);
            else insiders.delete(insider);
            paintedX = world.x;
            paintedY = world.y;
          }
          if (!area || (!list && !blank)) return;
          if (floatStale || dirtyPixels) {
            owed = false;
            paintedAt = stamp;
            if (paintMs > COSTLY_MS) costlyIn = frame;
          }
          if (float && (floatStale || dirtyPixels)) {
            const reading = performance.now();
            float.area = expand(need, 2);
            float.list = readScene(root, float.area, sources, { only: slider });
            counters.readMs += performance.now() - reading;
            paintInto(float.canvas, float.area, float.list, small);
            float.revision++;
            slid = { by: slider!, box: box!, from: lens, at: lens, drawn: lens };
          }
          if (float && slid) {
            const { area } = float;
            laid.push({ ...float, rect: { ...area, x: area.x + lens.x - slid.from.x, y: area.y + lens.y - slid.from.y } });
          }
          // The bars behind the lens, each where it is now, laid over the sheet as it's drawn.
          if (list?.bars.length) {
            if (barsOf !== list.bars) {
              barsOf = list.bars;
              behind = barsOf.filter((bar) => over || isBehind(bar)).sort((a, b) => (paintsOver(a, b) ? 1 : -1));
            }
            // (On other glass, that glass covers them.)
            for (const element of around ? [] : behind) {
              const bar = bars.at(element, placeOf(element, world), need, nextScale, over, stamp);
              if (bar) laid.push({ ...bar });
            }
          }
          if (dirtyPixels && list) {
            const first = startup.live === undefined && performance.now() - startup.attached < PICTURE_WAIT_MS;
            if (first && pictureHold === picturesArrived()) return;
            const missed = picturesMissed();
            const painting = performance.now();
            paintSheet(area, list, small, sameScene);
            if (sameScene) {
              const now = performance.now();
              liveMs += 0.3 * (now - painting - liveMs);
              if (now - painting > COSTLY_MS) liveAfter = now + 3 * (now - painting);
            }
            // Glass that hasn't shown yet waits a little for the large pictures under it.
            if (first && picturesMissed() !== missed) {
              pictureHold = picturesArrived();
              setTimeout(wake, PICTURE_WAIT_MS);
              return;
            }
            dirtyPixels = false;
            marginStale = false;
            paintedNeed = need;
            slid = slider && { by: slider, box: box!, from: lens, at: lens, drawn: lens };
          }
          // A panel's own glass: the glass in it lies on this.
          let mine: PanelGlass | undefined;
          if (over && !around && !blank && holdsGlass()) {
            mine = record();
            mine.base = () => area && { id, canvas: sheet, sheet: area, revision: texture };
            mine.bars = laid;
          }
          return frameJob({ measured, lens, clip, need, size, inMotion, laid, mine });
        }
        /** The page without `slider`, when that can be laid over it: nothing covers it or cuts it off here. */
        function withoutFloat(slider: Element, need: Rect) {
          const now = performance.now();
          if (now >= floatAfter && mover !== null) {
            const page = readScene(root, area!, sources, { apart: true, promoted: new Set([slider]) }),
              info = page.promoted?.get(slider);
            counters.readMs += performance.now() - now;
            counters.sceneReads++;
            if (info?.ok && !info.grouped && contains(info.clip, need) && !info.above.some((r) => intersects(r, area!))) {
              leftOut(page);
              float ??= { canvas: document.createElement('canvas'), key: `float${id}`, revision: 0, area: need, list: page };
              return page;
            }
            floatAfter = now + FLOAT_RETRY_MS;
          }
          if (float) dropPictures([float.key]);
          float = undefined;
          return undefined;
        }
        /** Paint what the lens reads into its sheet. */
        function paintSheet(area: Rect, list: DisplayList, small: boolean, onlyLive = false) {
          paintInto(sheet, area, list, small, onlyLive);
          texture++;
        }
        function paintInto(sheet: HTMLCanvasElement, area: Rect, list: DisplayList, inMemory: boolean, into?: boolean) {
          // Text is measured lazily while painting.
          const measured = list.measurements,
            painting = performance.now();
          // The first call decides where the canvas lives. In memory, WebKit hands one to WebGL without
          // waiting for the GPU: 0.2 ms instead of 1 ms on every frame of a dragged thumb, and 1 ms
          // instead of 4 for each layer under a menu. Large ones paint better on the GPU, and those of
          // a lens's own go to the worker anyway.
          if (inMemory) sheet.getContext('2d', { willReadFrequently: true });
          if (into === undefined || ![...list.liveBoxes.values()].some((box) => intersects(box, area))) raster(sheet, area, scale, list);
          else {
            const size = { width: Math.max(1, Math.round(area.width * scale)), height: Math.max(1, Math.round(area.height * scale)) };
            live = rasterLive(sheet, area, scale, list, size, into ? live : undefined);
          }
          counters.flowingRasterMs += performance.now() - painting;
          counters.uploads++;
          counters.uploadBytes += sheet.width * sheet.height * 4;
          counters.textMeasurements += list.measurements - measured;
          counters.rasterizations++;
        }
        /** The frame to render, or nothing when the last one is still right. */
        function frameJob({
          measured,
          lens,
          clip,
          need,
          size,
          inMotion,
          laid,
          on,
          mine,
        }: {
          /** Where it is; `lens` and `clip` may be where it will be at rest. */
          measured: { bounds: Rect; lens: Rect; clip: Rect };
          lens: Rect;
          clip: Rect;
          need: Rect;
          size: { width: number; height: number };
          inMotion: boolean;
          /** Laid over the sheet before the glass samples it. */
          laid: Picture[];
          /** The panel's glass it lies on, whose sheet stands in for its own. */
          on?: Base;
          /** The record of this glass, for the glass that lies on it. */
          mine?: PanelGlass;
        }): FlowJob | undefined {
          // Where on its sheet the glass is: when they move together, it stays as it is. (An opaque thumb
          // looks the same wherever it is.)
          if (slid) slid.drawn = lens;
          const riding = slid && !float && !on && !blank ? area! : undefined,
            fromX = riding ? riding.x : blank ? lens.x : 0,
            fromY = riding ? riding.y : blank ? lens.y : 0,
            at = (n: number) => (riding ? n.toFixed(2) : n);
          const key = [
            texture,
            materialVersion,
            at(lens.x - fromX),
            at(lens.y - fromY),
            lens.width,
            lens.height,
            size.width,
            size.height,
            at(clip.x - fromX),
            at(clip.y - fromY),
            clip.width,
            clip.height,
            ...laid.map(({ key, revision, rect }) => `${key}@${revision}:${(rect.x - lens.x).toFixed(3)},${(rect.y - lens.y).toFixed(3)}`),
          ].join('/');
          if (last === key) {
            if (riding) presentedLens = lens;
            // Its first glass since it was drawn: lay the frame on screen.
            if (mine && !mine.drawn && presentedLens)
              mine.drawn = { key: `glass${id}`, canvas, revision: ++drawings, rect: presentedLens };
            return;
          }
          const movedNow = !!presentedLens && !equalRect(presentedLens, lens);
          const toneNow = toneNext || tone.due();
          toneNext = false;
          const source = on ?? { id, canvas: sheet, sheet: area!, revision: texture };
          const job: RenderJob = {
            id,
            revision: texture,
            sheet: source.sheet,
            lens,
            clip,
            scale,
            pixels: size,
            material,
            tone: toneNow,
            laid: laid.length ? { need, layers: laid.map(laidPicture), base: source } : undefined,
          };
          const now = (inMotion || laid.length > 0) && backend.mode !== 'unavailable';
          const picture: Picture = { key: `glass${id}`, canvas, revision: ++drawings, rect: lens };
          if (mine && now) mine.drawn = picture;
          const drawnIn = frame,
            drawnWith = materialVersion;
          return {
            moved: movedNow,
            ...size,
            renderSync:
              now
                ? (top) => {
                    const page = moverRenderer();
                    if (!page) return false;
                    try {
                      const uploading = performance.now();
                      let uploads = 0;
                      for (const { key, revision, canvas } of laid)
                        if (page.pictures.get(key) !== revision) {
                          page.optics.chunk(key, canvas);
                          page.pictures.set(key, revision);
                          uploads++;
                        }
                      if (page.uploaded.get(source.id) !== source.revision) {
                        page.optics.hold(source.id, source.canvas);
                        page.uploaded.set(source.id, source.revision);
                        uploads++;
                      }
                      // (The first ones wait for everything else on a page that's starting, too.)
                      if (uploads) paintMs += 0.3 * (performance.now() - uploading - paintMs);
                      const drawn = page.optics.draw(job, undefined, top);
                      // (Known by now: the glass that lies on it was prepared in this frame too.)
                      if (mine && (mine.base || mine.shownIn === drawnIn)) {
                        page.optics.capture(picture.key, size.width, size.height, top);
                        page.pictures.set(picture.key, picture.revision);
                      }
                      if (toneNow) measureTone(page.optics, drawn);
                      return true;
                    } catch {
                      for (const { key } of laid) page.pictures.delete(key);
                      page.uploaded.delete(source.id);
                      return false;
                    }
                  }
                : undefined,
            async render() {
              if (on) {
                alone = true;
                wake();
                return undefined;
              }
              try {
                return await backend.render(job, sheet, feedTone);
              } catch {
                return undefined;
              }
            },
            // A frame is kept unless the lens moved while it rendered. Newer content or material
            // redraws on the next frame anyway (the key changes); discarding for that starved
            // lenses whose page changes faster than a batch renders.
            check() {
              if (!alive || dead || document.hidden) return false;
              const at = measure();
              if (equalRect(measured.lens, at.lens) && equalRect(measured.clip, at.clip)) return true;
              // (A scroller that carried it on meanwhile carried its picture too.)
              return (
                !!ride && sized(measured.lens, at.lens) && (!!around || (ride.covered ??= coveredIn(ride.scroller, host)))
              );
            },
            finish(frame, current, top) {
              try {
                if (!alive || dead) return;
                if (!frame) {
                  if (backend.mode === 'unavailable') setState('unavailable');
                  hide();
                  return;
                }
                if (!current) {
                  // The lens moved while rendering: draw again where it is now.
                  counters.discarded++;
                  last = '';
                  wake();
                  return;
                }
                present(frame, size.width, size.height, top);
                if (canvas.style.visibility !== 'visible') canvas.style.visibility = 'visible';
                setState('live');
                startup.live ??= performance.now();
                settleWhenLive(host);
                last = key;
                drawnMaterial = drawnWith;
                presentedLens = lens;
                drawnSeen = measured.bounds;
                drawnAt = performance.now();
                if (mine && !now) mine.drawn = picture;
                // Glass inside this glass shows it.
                if (insiders.size) for (const tell of insiders) tell(host, { glassAt: measured.bounds });
                counters.presented++;
                counters.flowingPresented++;
              } catch {
                hide();
              } finally {
                if (typeof ImageBitmap !== 'undefined' && frame instanceof ImageBitmap) frame.close();
                if (!alive) backend.drop(id);
              }
            },
          };
        }
        const flow: Flow = { prepare, lies: () => 2 * depth + Number(!!around), drawnAt: () => drawnAt };
        const handle: Lens = {
          update(next, options) {
            if (look.update(next, options)) restyled();
            wake();
          },
          set(next, options) {
            if (look.set(next, options)) restyled();
            wake();
          },
          invalidate: restyle,
          scheme: () => (look.dark ? 'dark' : 'light'),
          tone: () => tone.current(),
          dispose() {
            if (!alive) return;
            alive = false;
            look.dispose();
            tone.dispose();
            clearTimeout(pending);
            insiders.delete(insider);
            frames.delete(flow);
            carriedOff.delete(flow);
            lenses.delete(host);
            hosts.delete(host);
            lensesChanged();
            mover?.optics.drop(id);
            mover?.uploaded.delete(id);
            panelGlass.delete(host);
            dropPictures([`glass${id}`, `on${id}`, `float${id}`, ...parts.map(({ key }) => key)]);
            lensResize.disconnect();
            placement.disconnect();
            backend.drop(id);
            canvas.remove();
            host.removeAttribute('data-glass-lens');
            host.removeAttribute('data-glass');
            host.removeAttribute('data-glass-settled');
            if (needsPosition && host.style.position === 'relative') host.style.position = position;
            if (host.style.isolation === 'isolate') host.style.isolation = isolation;
            sheet.width = 1;
            sheet.height = 1;
            list = undefined;
            invalidate('lens');
          },
        };
        lenses.set(host, {
          handle,
          hide,
          moved(scroller) {
            placed = undefined;
            // (A list opened from in there is in the top layer, and stays where it is.)
            const layer = overlay(host);
            if (layer && scroller.contains(layer)) return;
            const at = performance.now();
            if (ride?.scroller === scroller && at - ride.at <= CARRIED_REST_MS) ride.at = at;
            else ride = { scroller, at };
          },
          shows: (rect) => inView && !blank && !!area && intersects(area, rect),
          kept: () => inView && layout === layoutOf(),
          scroll() {
            // Moving glass is drawn again in the frame that shows the scroll. Without the page's own
            // renderer it waits for the worker, so glass that left its sheet is hidden until then.
            // (An opaque thumb samples nothing, so it has no sheet to leave.)
            if (mover === null && area && !blank) {
              const { lens } = measure();
              if (!contains(area, expand(lens, opticalReach(material, lens)))) hide();
            }
            wake();
          },
          live(source) {
            // The shared list holds every live source in view; repaint only if this sheet covers it.
            const box = list?.liveBoxes.get(source) ?? float?.list.liveBoxes.get(source);
            if (box && area && intersects(box, area)) {
              if (!dirtyPixels) liveOnly = true;
              dirtyPixels = true;
              wake();
            }
          },
        });
        frames.add(flow);
        warmMover(depth > 0);
        invalidate('lens');
        return pressable(handle, host, lensOptions);
      },
      dispose() {
        if (dead) return;
        dead = true;
        abort.abort();
        layers.dispose();
        dropPictures(bars.dispose());
        sceneLayers.delete(layers);
        mutations.disconnect();
        above.disconnect();
        resize.disconnect();
        for (const lens of [...parked]) lens.dispose();
        for (const entry of lenses.values()) entry.handle.dispose();
        found.dispose();
        clearTimeout(behindTimer);
        for (const stop of sourceStops.values()) stop();
        scenes.delete(scene);
      },
    };
    scenes.add(scene);
    return scene;
  }
  const engine = {
    createScene,
    stats: () => ({
      ...counters,
      invalidations: { ...counters.invalidations },
      demotions: { ...counters.demotions },
      refusals: { ...counters.refusals },
      layers: [...sceneLayers].reduce((n, l) => n + l.size(), 0),
      tileTrace: [...counters.tileTrace],
      slowTiles: [...counters.slowTiles],
      backend: fixedLenses.values().next().value?.mode() ?? shared?.mode ?? 'pending',
      /**
       * Per fixed lens while `measureFrames(true)`: cumulative draws, display frames that carried
       * new glass, and frames skipped during motion. `presented` above counts draws across all
       * lenses, which can exceed the display rate several times over. `positions` counts on a
       * clock of about 120 Hz, for pages whose own frames are held at 60 (iOS Safari's default).
       */
      lenses: [...fixedLenses].flatMap((lens) => lens.frames() ?? []),
      /**
       * Every attached lens: its name (id, aria-label or first class), kind, `data-glass` state,
       * and `startup`, when it attached and went live (see `LensStartup`).
       */
      attached: [...hosts].map(([host, { kind, startup }]) => ({
        lens: lensName(host),
        kind,
        state: (host.getAttribute('data-glass') ?? 'pending') as LensState,
        startup: { ...startup },
      })),
    }),
    /**
     * Count each fixed lens's fresh display frames on the thread that presents it. For tuning
     * panels and device checks; it costs a frame callback per lens while drawing.
     */
    measureFrames(on: boolean) {
      fixedOptions.measureFrames = on;
      for (const lens of fixedLenses) lens.measure(on);
    },
    /** Adjust scroll prediction at run time, for example from a device calibration. */
    tune(
      next: Pick<
        GlassEngineOptions,
        'scrollPrediction' | 'scrollLatency' | 'maxOutputScale' | 'transitionScale'
      >,
    ) {
      if (next.transitionScale !== undefined)
        fixedOptions.transitionScale =
          next.transitionScale && Number.isFinite(next.transitionScale)
            ? Math.max(0.5, Math.min(4, next.transitionScale))
            : false;
      if (next.maxOutputScale !== undefined && Number.isFinite(next.maxOutputScale)) {
        fixedOptions.maxOutputScale = Math.max(0.5, Math.min(4, next.maxOutputScale));
        for (const lens of fixedLenses) lens.handle.invalidate();
      }
      if (next.scrollPrediction !== undefined) fixedOptions.prediction = next.scrollPrediction;
      if (next.scrollLatency !== undefined && Number.isFinite(next.scrollLatency))
        fixedOptions.latency = Math.max(0, Math.min(100, next.scrollLatency));
    },
    /**
     * Open (true, the default) or close (false) the debug panel; see the engine option `debug`.
     * Returns whether it is open.
     */
    debug(on = true) {
      if (on && !panel && !disposed && typeof document !== 'undefined') {
        changes.length = fullChanges.length = 0;
        panel = debugPanel(debugSource, () => {
          panel = undefined;
          changes.length = fullChanges.length = 0;
        });
      } else if (!on) panel?.dispose();
      return !!panel;
    },
    /** The debug panel's plain-text report (what its Copy button copies), or undefined while it is closed. */
    debugReport: () => panel?.report(),
    dispose() {
      if (disposed) return;
      disposed = true;
      panel?.dispose();
      unhook();
      engineEvents.abort();
      if (mover) mover.optics.dispose();
      else moverStart?.optics.gl.getExtension('WEBGL_lose_context')?.loseContext();
      mover = null;
      for (const scene of scenes) scene.dispose();
      shared?.dispose();
      lensesChanged();
    },
  };
  const debugSource = {
    stats: () => engine.stats(),
    measureFrames: (on: boolean) => engine.measureFrames(on),
    changes: () => [...fullChanges, ...changes].sort((a, b) => a.at - b.at),
  };
  const unhook = hookEngine(engine);
  if (debug ?? debugRequested()) engine.debug();
  return engine;
}
export type GlassEngine = ReturnType<typeof createGlassEngine>;

/**
 * `window.__oneglass`: the page's engines, for the console. `__oneglass.debug()` opens the debug
 * panel (of every engine), `__oneglass.debug(false)` closes it, and `__oneglass.report()` returns
 * the report its Copy button copies.
 */
export interface OneGlassHook {
  engines: GlassEngine[];
  debug(on?: boolean): void;
  report(): string;
}
function hookEngine(engine: GlassEngine) {
  if (typeof window === 'undefined') return () => {};
  const w = window as unknown as { __oneglass?: OneGlassHook };
  const hook = (w.__oneglass ??= {
    engines: [],
    debug(on = true) {
      for (const e of this.engines) e.debug(on);
    },
    report() {
      return this.engines
        .map((e) => e.debugReport() ?? 'The debug panel is closed: call __oneglass.debug() first.')
        .join('\n\n');
    },
  });
  hook.engines.push(engine);
  return () => {
    const i = hook.engines.indexOf(engine);
    if (i >= 0) hook.engines.splice(i, 1);
  };
}

