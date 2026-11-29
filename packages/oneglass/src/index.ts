import { Backend } from './backend';
import { fixedDocumentLens, isViewportFixed } from './fixed-document';
import { geometry, isPageRoot, raster, readScene, type DisplayList } from './scene-reader';
import {
  contains,
  expand,
  intersects,
  normalize,
  type GlassMaterial,
  type LayerState,
  type Rect,
  type SceneRoot,
  type SourceElement,
} from './types';
export type { GlassMaterial, LayerState, SceneRoot, SourceElement } from './types';
export type { FrameReport } from './frame-meter';
export {
  mixMaterial,
  parameters,
  presets,
  presetNames,
  isPresetName,
  defaults as materialDefaults,
  type ParameterSpec,
  type GlassPreset,
  type PresetName,
} from './material';
export { createTabBar, tabIcons, type TabBarOptions, type TabItem } from './tab-bar';
export { bindMenu, bindSlider, bindSwitch, thumbHeld, thumbRest, type MenuOptions, type ThumbOptions } from './controls';
export type { ScrollSource } from './scroll-source';
export {
  Spring,
  animator,
  deform,
  lensDeform,
  liftMachine,
  rubberBand,
  softLimit,
  switchLift,
  tabLift,
  scrollKeepalive,
  touchDisplayBoost,
  type DisplayBoostOptions,
  type DeformSpec,
  type LiftSpec,
  type SpringSpec,
} from './motion';
import { opticalReach } from './material';
import { scrollKeepalive as holdScrollKeepalive, touchDisplayBoost as holdDisplayBoost } from './motion';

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
}
export interface Lens {
  update(material: GlassMaterial): void;
  invalidate(): void;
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
}
export interface GlassScene {
  attachLens(element: HTMLElement, material?: GlassMaterial, options?: LensOptions): Lens;
  registerSource(element: SourceElement): { invalidate(): void; dispose(): void };
  invalidate(): void;
  dispose(): void;
}
const equalRect = (a: Rect, b: Rect) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
const ignored = (target: Node) =>
  (target instanceof Element ? target : target.parentElement)?.closest(
    '[data-glass-lens],[data-glass-exclude]',
  );
const viewport = (): Rect => ({
  x: window.visualViewport?.offsetLeft ?? 0,
  y: window.visualViewport?.offsetTop ?? 0,
  width: window.visualViewport?.width ?? window.innerWidth,
  height: window.visualViewport?.height ?? window.innerHeight,
});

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
   * While a viewport-fixed lens exists on iOS, keep ProMotion at full rate from each touch until
   * a second after the page stops scrolling, so the glass gets a fresh scroll offset every frame
   * (default true). See `touchDisplayBoost` in motion.ts.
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
}: GlassEngineOptions = {}) {
  let nextId = 0,
    raf = 0,
    running = false,
    again = false,
    disposed = false;
  const frames = new Set<() => Promise<void>>(),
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
  };
  function wake() {
    if (disposed || document.hidden || !frames.size) return;
    if (running) {
      again = true;
      return;
    }
    if (!raf)
      raf = requestAnimationFrame(async () => {
        raf = 0;
        running = true;
        try {
          for (const draw of [...frames]) await draw();
        } finally {
          running = false;
          if (again) {
            again = false;
            wake();
          }
        }
      });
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
  let shared: Backend | undefined;
  // Every viewport-fixed document lens has its own surface and resident tiles.
  const fixedLenses = new Set<ReturnType<typeof fixedDocumentLens>>();
  let releaseBoost: (() => void) | undefined;
  const fixedChanged = () => {
    if (fixedLenses.size) {
      if (displayBoost) releaseBoost ??= holdDisplayBoost();
    } else releaseFixedHelpers();
  };
  function releaseFixedHelpers() {
    releaseBoost?.();
    releaseBoost = undefined;
  }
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
    const sources = new Set<SourceElement>(),
      sourceStops = new Map<SourceElement, () => void>();
    const lenses = new Map<
      HTMLElement,
      { handle: Lens; hide(): void; scroll(): void; invalidate?(): void; live(source: SourceElement): void }
    >();
    let version = 0,
      dead = false;
    // Fixed lenses share one document display list per content version.
    let documentCache: { version: number; area: Rect; list: DisplayList } | undefined;
    function documentList(area: Rect) {
      if (documentCache && documentCache.version === version && contains(documentCache.area, area))
        return { list: documentCache.list, read: false };
      const prior = documentCache?.version === version ? documentCache.area : undefined;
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
      const list = readScene(root, union, sources, { skipFixed: true });
      documentCache = { version, area: union, list };
      return { list, read: true };
    }
    function invalidate() {
      version++;
      for (const lens of lenses.values()) lens.invalidate?.();
      wake();
    }
    let rootWidth = element.clientWidth,
      rootHeight = element.clientHeight;
    const resize = new ResizeObserver(() => {
      const w = element.clientWidth,
        h = element.clientHeight;
      if (w !== rootWidth || h !== rootHeight) {
        rootWidth = w;
        rootHeight = h;
        invalidate();
      }
    });
    resize.observe(element);
    const mutations = new MutationObserver((records) => {
      if (
        records.some(
          (record) =>
            !ignored(record.target) &&
            (record.type !== 'childList' ||
              [...record.addedNodes, ...record.removedNodes].some((n) => !ignored(n))),
        )
      )
        invalidate();
      else wake();
    });
    mutations.observe(element, { subtree: true, attributes: true, childList: true, characterData: true });
    function syncScroll(event: Event) {
      if (
        event.target === root ||
        (isPageRoot(root) &&
          (event.target === document ||
            event.target === window ||
            event.target === document.scrollingElement))
      ) {
        for (const lens of lenses.values()) lens.scroll();
      } else if (event.target instanceof Node && element.contains(event.target) && !ignored(event.target)) {
        // A nested scroller moved its content. Scrolling inside a lens or excluded content (a
        // control's own native scroller, for example) changes nothing the glass samples.
        invalidate();
      }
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
    window.visualViewport?.addEventListener('scroll', wake, { signal });
    function resync() {
      for (const lens of lenses.values()) lens.hide();
      invalidate();
    }
    window.addEventListener('pageshow', resync, { signal });
    window.addEventListener('pagehide', resync, { signal });
    document.addEventListener('visibilitychange', resync, { signal });
    document.fonts?.addEventListener('loadingdone', invalidate, { signal });
    element.addEventListener('load', invalidate, { capture: true, signal });
    const scene: GlassScene = {
      invalidate,
      registerSource(source) {
        if (dead || sources.has(source)) throw Error('Source unavailable or already registered');
        sources.add(source);
        const events = new AbortController();
        const changed = () => {
          for (const lens of lenses.values()) lens.live(source);
        };
        let videoFrame = 0;
        if (source instanceof HTMLVideoElement) {
          if (typeof source.requestVideoFrameCallback === 'function') {
            const tick = () => {
              changed();
              videoFrame = source.requestVideoFrameCallback(tick);
            };
            videoFrame = source.requestVideoFrameCallback(tick);
          }
          for (const name of ['timeupdate', 'seeked', 'loadeddata', 'resize'])
            source.addEventListener(name, changed, { signal: events.signal });
        }
        function stop() {
          if (!sources.delete(source)) return;
          events.abort();
          if (videoFrame && source instanceof HTMLVideoElement) source.cancelVideoFrameCallback(videoFrame);
          sourceStops.delete(source);
          invalidate();
        }
        sourceStops.set(source, stop);
        invalidate();
        return { invalidate: changed, dispose: stop };
      },
      attachLens(host, initial = {}, lensOptions = {}) {
        if (dead || host.hasAttribute('data-glass-lens')) throw Error('Lens unavailable or already attached');
        // A lens that stays put while the root, the page or an element, scrolls beneath it.
        if (lensOptions.fixed ?? isViewportFixed(host)) {
          // Per lens and reference-counted per scroller: scenes on different roots each keep
          // their own scroller fresh.
          const releaseKeepalive = scrollKeepalive
            ? holdScrollKeepalive(isPageRoot(root) ? null : root)
            : undefined;
          const fixed = fixedDocumentLens(
            root,
            host,
            initial,
            sources,
            fixedOptions,
            counters,
            () => {
              releaseKeepalive?.();
              lenses.delete(host);
              fixedLenses.delete(fixed);
              fixedChanged();
              invalidate();
            },
            Math.max(0, lensOptions.overflow ?? 0),
            documentList,
          );
          fixedLenses.add(fixed);
          fixedChanged();
          lenses.set(host, fixed);
          return fixed.handle;
        }
        const backend = sharedBackend();
        const id = ++nextId,
          canvas = document.createElement('canvas'),
          sheet = document.createElement('canvas');
        const isolation = host.style.isolation;
        host.style.isolation = 'isolate';
        const position = host.style.position,
          needsPosition = getComputedStyle(host).position === 'static';
        host.setAttribute('data-glass-lens', '');
        if (needsPosition) host.style.position = 'relative';
        canvas.setAttribute('aria-hidden', 'true');
        canvas.style.cssText =
          'position:absolute;z-index:-1;inset:0;width:100%;height:100%;pointer-events:none;border-radius:inherit;visibility:hidden;';
        host.prepend(canvas);
        const ctx = canvas.getContext('2d')!;
        let material = normalize(initial),
          materialVersion = 0,
          alive = true,
          readVersion = -1,
          texture = 0,
          last = '',
          dirtyPixels = true;
        let area: Rect | undefined,
          list: DisplayList | undefined,
          scale = 0;
        let lastScrollX = NaN,
          lastScrollY = NaN;
        const lensResize = new ResizeObserver(wake);
        lensResize.observe(host);
        // A sibling overlay can move independently of its scene's observed subtree.
        const placement = new MutationObserver(wake);
        for (let ancestor: HTMLElement | null = host; ancestor; ancestor = ancestor.parentElement)
          placement.observe(ancestor, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
        const hide = () => {
          if (canvas.style.visibility !== 'hidden') canvas.style.visibility = 'hidden';
          last = '';
        };
        function measure() {
          const world = geometry(root),
            b = canvas.getBoundingClientRect();
          return {
            bounds: b,
            lens: { x: b.left - world.x, y: b.top - world.y, width: b.width, height: b.height },
            clip: { ...world.clip, x: world.clip.x - world.x, y: world.clip.y - world.y },
            world,
          };
        }
        async function draw() {
          if (!alive || dead || document.hidden) return;
          const { bounds, lens, clip, world } = measure();
          if (!bounds.width || !bounds.height || !intersects(bounds, viewport()) || !intersects(lens, clip)) {
            hide();
            return;
          }
          const padding = opticalReach(material, lens);
          const need = expand(lens, padding);
          const nextScale = Math.min(
            window.devicePixelRatio || 1,
            2,
            4096 / (Math.max(need.width, need.height) + 160),
          );
          const changedScroll = lastScrollX !== world.x || lastScrollY !== world.y;
          lastScrollX = world.x;
          lastScrollY = world.y;
          if (
            !area ||
            !list ||
            readVersion !== version ||
            scale !== nextScale ||
            !contains(area, need) ||
            (changedScroll && list.scrollSensitive)
          ) {
            area = expand(need, 80);
            scale = nextScale;
            list = readScene(root, area, sources);
            readVersion = version;
            counters.sceneReads++;
            dirtyPixels = true;
          }
          if (dirtyPixels) {
            // Text is measured lazily while painting.
            const measured = list.measurements;
            raster(sheet, area, scale, list);
            counters.textMeasurements += list.measurements - measured;
            texture++;
            dirtyPixels = false;
            counters.rasterizations++;
          }
          const key = [
            texture,
            materialVersion,
            lens.x,
            lens.y,
            lens.width,
            lens.height,
            clip.x,
            clip.y,
            clip.width,
            clip.height,
          ].join('/');
          if (last === key) return;
          const ticket = version,
            styleTicket = materialVersion;
          let frame: CanvasImageSource | undefined;
          try {
            frame = await backend.render(
              { id, revision: texture, sheet: area, lens, clip, scale, material },
              sheet,
            );
            if (!alive || dead) return;
            if (!frame) {
              hide();
              return;
            }
            const current = measure();
            if (
              document.hidden ||
              ticket !== version ||
              styleTicket !== materialVersion ||
              !equalRect(lens, current.lens) ||
              !equalRect(clip, current.clip)
            ) {
              counters.discarded++;
              last = '';
              wake();
              return;
            }
            const w = Math.max(1, Math.round(lens.width * scale)),
              h = Math.max(1, Math.round(lens.height * scale));
            if (canvas.width !== w) canvas.width = w;
            if (canvas.height !== h) canvas.height = h;
            ctx.globalCompositeOperation = 'copy';
            ctx.drawImage(frame, 0, 0, w, h);
            if (canvas.style.visibility !== 'visible') canvas.style.visibility = 'visible';
            last = key;
            counters.presented++;
          } catch {
            hide();
          } finally {
            if (typeof ImageBitmap !== 'undefined' && frame instanceof ImageBitmap) frame.close();
            if (!alive) backend.drop(id);
          }
        }
        const handle: Lens = {
          update(next) {
            material = normalize({ ...material, ...next });
            materialVersion++;
            wake();
          },
          invalidate: wake,
          dispose() {
            if (!alive) return;
            alive = false;
            frames.delete(draw);
            lenses.delete(host);
            lensResize.disconnect();
            placement.disconnect();
            backend.drop(id);
            canvas.remove();
            host.removeAttribute('data-glass-lens');
            if (needsPosition && host.style.position === 'relative') host.style.position = position;
            if (host.style.isolation === 'isolate') host.style.isolation = isolation;
            sheet.width = 1;
            sheet.height = 1;
            list = undefined;
            invalidate();
          },
        };
        lenses.set(host, {
          handle,
          hide,
          scroll() {
            if (area && !contains(area, expand(measure().lens, opticalReach(material, measure().lens))))
              hide();
            wake();
          },
          live(source) {
            if (list?.live.has(source)) {
              dirtyPixels = true;
              wake();
            }
          },
        });
        frames.add(draw);
        invalidate();
        return handle;
      },
      dispose() {
        if (dead) return;
        dead = true;
        abort.abort();
        mutations.disconnect();
        resize.disconnect();
        for (const entry of lenses.values()) entry.handle.dispose();
        for (const stop of sourceStops.values()) stop();
        scenes.delete(scene);
      },
    };
    scenes.add(scene);
    return scene;
  }
  return {
    createScene,
    stats: () => ({
      ...counters,
      backend: fixedLenses.values().next().value?.mode() ?? shared?.mode ?? 'pending',
      /**
       * Per fixed lens while `measureFrames(true)`: cumulative draws, display frames that carried
       * new glass, and frames skipped during motion. `presented` above counts draws across all
       * lenses, which can exceed the display rate several times over.
       */
      lenses: [...fixedLenses].flatMap((lens) => lens.frames() ?? []),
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
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      for (const scene of scenes) scene.dispose();
      shared?.dispose();
      releaseFixedHelpers();
    },
  };
}
export type GlassEngine = ReturnType<typeof createGlassEngine>;
