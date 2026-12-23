import {
  Fragment,
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  version,
  type CSSProperties,
  type ComponentPropsWithoutRef,
  type ElementType,
  type ForwardedRef,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  bindDrag,
  bindMenu,
  bindSlider,
  bindSwitch,
  createTabBar,
  fallbackCss,
  resolveMaterial,
  thumbRest,
  type DragOptions,
  type BackdropTone,
  type MaterialTransition,
  type PressOptions,
  type ToneOptions,
  type GlassEngine,
  type GlassEngineOptions,
  type GlassMaterial,
  type GlassScene,
  type Lens,
  type PresetName,
  type SourceElement,
  type TabBarOptions,
} from 'oneglass';
import { defaultRuntime, GlassRuntime } from './runtime';

// React 19 hoists a `<style>` with `href` and `precedence` into the head, once however many
// components render it, on the server too. React 18 would render it in place, once per lens, so
// there the engine's own copy (added when it starts) is the fallback.
const hoistsStyles = Number(version.split('.')[0]) >= 19;

export type {
  BackdropTone,
  GlassEngine,
  GlassEngineOptions,
  GlassMaterial,
  Lens,
  LensState,
  PresetName,
  ToneOptions,
} from 'oneglass';
export { GlassRuntime } from './runtime';

// Layout effects attach lenses before the browser paints; on the server neither kind runs.
const useClientLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const RuntimeContext = createContext<GlassRuntime | null>(null);
// The nearest GlassScroller's element, through a ref so it is known as soon as it mounts.
const ScrollerContext = createContext<RefObject<HTMLElement | null> | null>(null);
const useRuntime = () => useContext(RuntimeContext) ?? defaultRuntime();

/**
 * Engine options for the glass inside a `GlassProvider`. All are optional; see each for its
 * default. They are read once, when the first lens starts the engine.
 */
export interface GlassProviderProps extends GlassEngineOptions {
  children?: ReactNode;
}
/**
 * Optional: sets engine options for the glass inside it. Put it in a root layout so it outlives
 * client-side navigations. Without one, glass shares an engine with default options.
 * The engine starts with the first lens in the browser; options are read then.
 */
export function GlassProvider({ children, ...options }: GlassProviderProps) {
  const [runtime] = useState(() => new GlassRuntime(options));
  return <RuntimeContext.Provider value={runtime}>{children}</RuntimeContext.Provider>;
}

/**
 * Hold a scene on the scroller a component's glass follows: an explicit ref, else the nearest
 * `GlassScroller`, else the primary scroller, else the page. `use` runs with each scene and
 * returns its cleanup; the returned function stops it.
 *
 * It starts in a microtask at the end of the commit, by which time every scroller in that commit
 * has mounted and registered, whatever order the tree puts them in; still before the paint. A
 * lens following the primary scroller moves to a new one when it registers.
 */
function bindScene(
  runtime: GlassRuntime,
  scoped: RefObject<HTMLElement | null> | null,
  scroller: RefObject<HTMLElement | null> | undefined,
  use: (scene: GlassScene) => () => void,
) {
  let alive = true,
    current: { root: HTMLElement | null; stop: () => void } | undefined;
  const follow = () => {
    if (!alive) return;
    const root = scroller?.current ?? scoped?.current ?? runtime.primary();
    if (current && current.root === root) return;
    current?.stop();
    current = undefined;
    // A scroller in context that hasn't mounted yet: wait for it.
    if (scoped && !scoped.current && !scroller?.current) return;
    const [scene, release] = runtime.scene(root);
    const stopUse = use(scene);
    current = {
      root,
      stop: () => {
        stopUse();
        release();
      },
    };
  };
  queueMicrotask(follow);
  const unsubscribe = scroller || scoped ? undefined : runtime.subscribe(follow);
  return () => {
    alive = false;
    unsubscribe?.();
    current?.stop();
  };
}

/** `bindScene` for as long as the component is mounted, for hooks that don't own an element. */
function useSceneEffect(
  scroller: RefObject<HTMLElement | null> | undefined,
  use: (scene: GlassScene) => () => void,
  deps: unknown[],
) {
  const runtime = useRuntime();
  const scoped = useContext(ScrollerContext);
  const latest = useRef(use);
  latest.current = use;
  useClientLayoutEffect(
    () => bindScene(runtime, scoped, scroller, (scene) => latest.current(scene)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [runtime, scoped, scroller, ...deps],
  );
}

/** The scene a component's glass belongs to, once mounted in the browser. */
export function useGlassScene(scroller?: RefObject<HTMLElement | null>): GlassScene | null {
  const [scene, setScene] = useState<GlassScene | null>(null);
  useSceneEffect(
    scroller,
    (next) => {
      setScene(next);
      return () => setScene(null);
    },
    [],
  );
  return scene;
}

/**
 * The engine once glass on the page has started it (`null` before, and on the server): for
 * `stats()`, `tune()` and `measureFrames()`. It reads the engine without holding it.
 */
export function useGlassEngine(): GlassEngine | null {
  const runtime = useRuntime();
  return useSyncExternalStore(runtime.subscribeEngine, runtime.current, serverEngine);
}
const serverEngine = () => null;

/** How a lens looks and what it follows. Shared by `Glass`, `useLens` and the controls. */
export interface LensConfig {
  /**
   * A named starting material; `material` overrides any of its values. Shorthand for
   * `material={{ preset }}`. With neither, the glass is Apple's `regular`.
   *
   * Apple's: `regular` (frosted, for anything with content on it) · `clear` (for over pictures and
   * video) · `field` (the glass of buttons and text fields). OneGlass's own: `liquid` (refraction
   * you can see) · `magnifier` · `aaveSwitch` · `aaveDome` · `studio` · `frosted` · `smoked` ·
   * `bubble` · `crystal`. Each turns dark with the element's `color-scheme` where it has a dark
   * version. See `presets` for each one's description and values.
   * @example preset="liquid"
   */
  preset?: PresetName;
  /**
   * Apple's name for its two glasses, as SwiftUI's `glassEffect(.regular)`: the same as
   * `preset="regular"` or `preset="clear"`.
   * @example variant="clear"
   */
  variant?: 'regular' | 'clear';
  /**
   * Tint the glass: a CSS color at the glass's own strength (as SwiftUI's `.tint(_:)`), or a
   * number for how far to mix toward `material.tintColor`.
   * @example tint="rgb(0 136 255)"
   */
  tint?: string | number;
  /**
   * Light or dark glass. `backdrop` follows what's behind it, as iOS 26 does, and turns its text
   * with it; `auto` follows the element's CSS `color-scheme`; `light` and `dark` pin one. `regular`
   * glass with content in it defaults to `backdrop`, everything else to `auto`.
   * @example scheme="auto"
   */
  scheme?: GlassMaterial['scheme'];
  /**
   * Answer a press as iOS 26 glass does: grow under the pointer, stretch toward a drag, light up
   * where it's touched and brighten its veil. Changing it reattaches the lens.
   * @example interactive
   * @example interactive={{ grow: 10 }}
   */
  interactive?: boolean | Omit<PressOptions, 'lens'>;
  /**
   * Material parameters, over the preset when there is one, else over the defaults. Changes
   * apply in place, so the object needn't be memoized. The glass takes the element's CSS
   * `border-radius` unless you set `radius`.
   * @example material={{ blur: 6, tint: 0.2 }}
   */
  material?: GlassMaterial;
  /**
   * Draw as a fixed lens: glass that stays put while content scrolls beneath it, redrawn every
   * display frame from a sampled scroll position. Detected automatically for `position: fixed`
   * elements; set it for a lens positioned beside an element scroller (inside a fixed frame, for
   * example). Changing it reattaches the lens.
   * @default true for position: fixed elements, false otherwise
   */
  fixed?: boolean;
  /**
   * CSS pixels a fixed lens's glass may extend past its element, for effects that rise out of
   * it. Changing it reattaches the lens.
   * @default 0
   */
  overflow?: number;
  /**
   * The scroll container to follow, instead of the nearest `GlassScroller` (or the provider's
   * primary one) or the page. Pass the ref of an element with `overflow: auto`.
   */
  scroller?: RefObject<HTMLElement | null>;
  /**
   * How material changes reach the glass. By default the glass springs from what it shows to the
   * new material (critically damped, 0.35 s), so state-driven changes such as a hover ease in.
   * `false` jumps; a spring such as `{ response: 0.6 }` sets the pace.
   * @default true
   */
  transition?: MaterialTransition;
  /**
   * Follow the tone of what's behind the glass, so its content can stay legible as iOS 26's does:
   * the element is marked `data-glass-tone="light"` or `"dark"` (style it in CSS:
   * `[data-glass-tone='dark'] { color: white }`). The glass measures the backdrop it already
   * samples, on the GPU, at most every 150 ms while it redraws. `{ threshold }` sets the relative
   * luminance from which the backdrop counts as light (default 0.18, where black text starts to
   * contrast better than white). Changing it reattaches the lens.
   * @example tone
   */
  tone?: boolean | ToneOptions;
  /**
   * Called when the backdrop's tone changes, and once when it's first measured, with `tone`
   * (`'light'` or `'dark'`) and its `luminance` (0–1). Turns on `tone`; it needn't be memoized.
   * @example onToneChange={({ tone }) => setInverted(tone === 'dark')}
   */
  onToneChange?: (tone: BackdropTone) => void;
}

// The material as written; the engine resolves the preset, scheme and radius. `material` overrides
// the shorthands.
const materialOf = ({ preset, variant, tint, scheme, material }: LensConfig): GlassMaterial => {
  const out: GlassMaterial = {};
  if (preset) out.preset = preset;
  if (variant) out.variant = variant;
  if (tint !== undefined) out.tint = tint;
  if (scheme) out.scheme = scheme;
  return { ...out, ...material };
};
// Lens options from the config; `interactive` as a key, so an inline object doesn't reattach.
const pressKey = (interactive: LensConfig['interactive']) =>
  interactive ? JSON.stringify(interactive === true ? {} : interactive) : '';
const pressOf = (key: string) => (key ? (JSON.parse(key) as Omit<PressOptions, 'lens'>) : undefined);
// `tone` as a key too, and the handler through a ref, so neither an inline object nor an inline
// function reattaches the lens.
const toneKey = ({ tone, onToneChange }: LensConfig) =>
  tone || onToneChange ? JSON.stringify(typeof tone === 'object' ? tone : {}) : '';
const toneOf = (key: string, handler: RefObject<LensConfig['onToneChange']>) =>
  key ? { tone: JSON.parse(key) as ToneOptions, onTone: (tone: BackdropTone) => handler.current?.(tone) } : {};
const useLatest = <T,>(value: T) => {
  const ref = useRef(value);
  ref.current = value;
  return ref;
};

/**
 * Attach glass to an element you render. Returns a ref to the lens, set while it is attached.
 * Material changes apply in place; changing `fixed`, `overflow` or the scroller reattaches.
 */
export function useLens(
  host: RefObject<HTMLElement | null>,
  config: LensConfig = {},
  /** Also receives the lens while it is attached: a ref, or a function called with it and with null. */
  lensRef?: LensRef,
) {
  const lens = useRef<Lens | null>(null);
  const exposed = useRef(lensRef);
  exposed.current = lensRef;
  const latest = useMaterial(lens, config);
  const { fixed, overflow } = config;
  const press = pressKey(config.interactive);
  const tone = toneKey(config);
  const onTone = useLatest(config.onToneChange);
  useSceneEffect(
    config.scroller,
    (scene) => {
      const element = host.current;
      if (!element) return () => {};
      const attached = scene.attachLens(element, latest.current, {
        fixed,
        overflow,
        interactive: pressOf(press),
        ...toneOf(tone, onTone),
      });
      lens.current = attached;
      const target = exposed.current;
      setLensRef(target, attached);
      return () => {
        lens.current = null;
        setLensRef(target, null);
        attached.dispose();
      };
    },
    [host, fixed, overflow, press, tone],
  );
  return lens;
}

/**
 * The material as written, kept current for attaching, and applied in place when it changes: the
 * one effect a lens needs, and it runs only for a new material (a JSON key), not every render.
 */
function useMaterial(lens: RefObject<Lens | null>, config: LensConfig) {
  const material = materialOf(config);
  const key = JSON.stringify(material);
  const latest = useRef(material);
  latest.current = material;
  const transition = useRef(config.transition);
  transition.current = config.transition;
  const applied = useRef(key);
  useClientLayoutEffect(() => {
    if (applied.current === key) return;
    applied.current = key;
    lens.current?.set(latest.current, { transition: transition.current ?? true });
  }, [key]);
  return latest;
}

/**
 * Keep the glass in step with a canvas or video whose pixels change without DOM changes. Returns
 * a function to call after drawing a canvas; video frames are followed on their own.
 */
export function useGlassSource(source: RefObject<SourceElement | null>, scroller?: RefObject<HTMLElement | null>) {
  const handle = useRef<{ invalidate(): void } | null>(null);
  useSceneEffect(
    scroller,
    (scene) => {
      const element = source.current;
      if (!element) return () => {};
      const registered = scene.registerSource(element);
      handle.current = registered;
      return () => {
        handle.current = null;
        registered.dispose();
      };
    },
    [source],
  );
  return useCallback(() => handle.current?.invalidate(), []);
}

/** `bindDrag`'s options, with `bounds` as a ref (or `'parent'`, or `null` for none). */
export interface GlassDragOptions extends Omit<DragOptions, 'bounds'> {
  /**
   * The box the element stays in: `'parent'`, a ref to another element, or `null` for none.
   * @default 'parent'
   */
  bounds?: 'parent' | RefObject<HTMLElement | null> | null;
}

/**
 * Let a pointer, a finger or the arrow keys move an element (`bindDrag`). Pass `true` or options;
 * `false` or nothing leaves it in place. Callbacks needn't be memoized.
 */
export function useGlassDrag(host: RefObject<HTMLElement | null>, drag: boolean | GlassDragOptions | undefined) {
  const options = typeof drag === 'object' ? drag : {};
  const latest = useRef(options);
  latest.current = options;
  const enabled = !!drag;
  const { bounds, momentum, keyboard, focusRing } = options;
  useClientLayoutEffect(() => {
    const element = host.current;
    if (!enabled || !element) return;
    const binding = bindDrag(element, {
      bounds: bounds === undefined || bounds === null || bounds === 'parent' ? bounds : () => bounds.current,
      momentum,
      keyboard,
      focusRing,
      onMove: (x, y) => latest.current.onMove?.(x, y),
      onHold: (held) => latest.current.onHold?.(held),
    });
    return () => binding.dispose();
  }, [host, enabled, bounds, momentum, keyboard, focusRing]);
}

/** Where to hand an attached lens: a ref object, or a function called with it and with null. */
export type LensRef = RefObject<Lens | null> | ((lens: Lens | null) => void);
function setLensRef(target: LensRef | undefined, lens: Lens | null) {
  if (typeof target === 'function') target(lens);
  else if (target) (target as { current: Lens | null }).current = lens;
}

function assignRef<T>(ref: ForwardedRef<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value);
  else if (ref) ref.current = value;
}

type GlassOwnProps<T extends ElementType> = LensConfig & {
  /**
   * The element to render: any intrinsic element (`header`, `nav`, `button`, `li`…) or a
   * component that forwards its ref to a DOM element.
   * @default 'div'
   */
  as?: T;
  /**
   * Receives the lens while it is attached, and `null` after: a ref object, or a function. Use it
   * to call `lens.update()` imperatively or hand the lens to a controller.
   */
  lensRef?: LensRef;
  /**
   * Let a pointer, a finger or the arrow keys move it, kept inside its parent unless `bounds`
   * says otherwise. The engine draws glass in motion in the frame that moved it.
   * @example drag
   * @example drag={{ bounds: stageRef, onMove: (x, y) => … }}
   */
  drag?: boolean | GlassDragOptions;
  /**
   * Open the engine's debug panel while this element is mounted: how long the glass took to
   * appear, frame rates, main-thread time and what made it repaint, with a Copy button for a
   * report. The panel covers every lens on the engine. `?glass-debug` in the page's URL opens it
   * without any code; see the engine option `debug`.
   */
  debug?: boolean;
};
export type GlassProps<T extends ElementType = 'div'> = GlassOwnProps<T> &
  Omit<ComponentPropsWithoutRef<T>, keyof GlassOwnProps<T>>;

/**
 * An element with liquid glass behind its content. It renders the same markup on the server and
 * in the browser, marked `data-glass="pending"` with the material's blur in `--glass-blur`, and
 * (React 19) the fallback rules: frosted CSS glass from the first paint, before any script runs.
 * The glass attaches after hydration; when it first draws, the engine moves the mark to `live`
 * and the frost fades out as the glass fades in (see `oneglass/fallback.css`).
 *
 * ```tsx
 * <Glass as="nav" preset="liquid" className="navbar">…</Glass>
 * ```
 */
export const Glass = forwardRef(function Glass(
  {
    as,
    preset,
    variant,
    tint,
    scheme,
    interactive,
    material,
    fixed,
    overflow,
    scroller,
    transition,
    lensRef,
    drag,
    debug,
    tone: toneOption,
    onToneChange,
    ...rest
  }: GlassProps<ElementType>,
  ref: ForwardedRef<HTMLElement>,
) {
  const Element = (as ?? 'div') as ElementType;
  const host = useRef<HTMLElement | null>(null);
  const lens = useRef<Lens | null>(null);
  const exposed = useRef(lensRef);
  exposed.current = lensRef;
  const latest = useMaterial(lens, { preset, variant, tint, scheme, material, transition });
  const press = pressKey(interactive);
  const tone = toneKey({ tone: toneOption, onToneChange });
  const onTone = useLatest(onToneChange);
  useGlassDrag(host, drag);
  const runtime = useRuntime();
  useClientLayoutEffect(() => (debug ? runtime.holdDebug() : undefined), [debug, runtime]);
  const scoped = useContext(ScrollerContext);
  // The lens attaches as the element mounts, from its ref callback, not from an effect.
  //
  // React calls a new callback whenever its identity changes (a new `fixed`, `overflow`, scroller,
  // or forwarded ref, which may be an inline function that changes every render), cleaning up the
  // old one first. Detaching waits a microtask, so a call for the same element and settings keeps
  // the lens it has; anything else reattaches.
  const binding = useRef<{
    element: HTMLElement;
    settings: unknown[];
    detach: () => void;
    leaving: boolean;
  } | null>(null);
  const setHost = useCallback(
    (element: HTMLElement | null) => {
      const settings = [runtime, scoped, scroller, fixed, overflow, press, tone];
      const leave = () => {
        const held = binding.current;
        if (!held || held.leaving) return;
        held.leaving = true;
        queueMicrotask(() => {
          if (binding.current !== held || !held.leaving) return;
          binding.current = null;
          held.detach();
        });
      };
      // React 18 detaches by calling the ref with null; React 19 calls the returned cleanup.
      if (!element) {
        assignRef(ref, null);
        host.current = null;
        leave();
        return;
      }
      host.current = element;
      assignRef(ref, element);
      const held = binding.current;
      if (held && held.element === element && held.settings.every((v, i) => v === settings[i])) held.leaving = false;
      else {
        if (held) {
          binding.current = null;
          held.detach();
        }
        const stop = bindScene(runtime, scoped, scroller, (scene) => {
          const handle = scene.attachLens(element, latest.current, {
            fixed,
            overflow,
            interactive: pressOf(press),
            ...toneOf(tone, onTone),
          });
          lens.current = handle;
          const target = exposed.current;
          setLensRef(target, handle);
          return () => {
            if (lens.current === handle) lens.current = null;
            setLensRef(target, null);
            handle.dispose();
          };
        });
        binding.current = { element, settings, detach: stop, leaving: false };
      }
      return () => {
        assignRef(ref, null);
        if (host.current === element) host.current = null;
        leave();
      };
    },
    // `latest`, `exposed` and `onTone` are refs, read when the scene arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [runtime, scoped, scroller, fixed, overflow, press, tone, ref],
  );
  // The frost the CSS fallback shows until the glass draws: the material's blur, in light.
  const blur = resolveMaterial(materialOf({ preset, variant, tint, scheme, material }), { dark: false }).blur;
  const style = {
    '--glass-blur': `${Math.round(blur * 100) / 100}px`,
    ...(rest as { style?: CSSProperties }).style,
  } as CSSProperties;
  return (
    <>
      {hoistsStyles && (
        <style href="oneglass-fallback" precedence="oneglass">
          {fallbackCss}
        </style>
      )}
      <Element data-glass="pending" ref={setHost} {...rest} style={style} />
    </>
  );
}) as <T extends ElementType = 'div'>(props: GlassProps<T> & { ref?: ForwardedRef<HTMLElement> }) => ReactNode;

export type GlassScrollerProps<T extends ElementType = 'div'> = {
  as?: T;
  /**
   * Lenses anywhere in the provider follow this scroller, not only those inside it: an app
   * shell's main scroller with a fixed tab bar beside it. Default true; set false for a panel
   * whose glass lives inside it.
   */
  primary?: boolean;
} & Omit<ComponentPropsWithoutRef<T>, 'as'>;

/**
 * A scroll container for glass to follow, for an app shell that scrolls its content in an element
 * rather than the page. On iOS, Safari reports an element's scroll offset to the page on more
 * frames than the document's, so fixed glass over it moves more smoothly. Give it a size and
 * `overflow: auto` in CSS.
 */
export const GlassScroller = forwardRef(function GlassScroller(
  { as, primary = true, children, ...rest }: GlassScrollerProps<ElementType>,
  ref: ForwardedRef<HTMLElement>,
) {
  const Element = (as ?? 'div') as ElementType;
  const runtime = useRuntime();
  const element = useRef<HTMLElement | null>(null);
  // Registered as it mounts, before any lens in the same commit attaches.
  const setHost = useCallback(
    (next: HTMLElement | null) => {
      const previous = element.current;
      element.current = next;
      assignRef(ref, next);
      if (!primary) return;
      if (next) runtime.setPrimary(next);
      else if (previous && runtime.primary() === previous) runtime.setPrimary(null);
    },
    [ref, runtime, primary],
  );
  return (
    <Element ref={setHost} {...rest}>
      <ScrollerContext.Provider value={element}>{children}</ScrollerContext.Provider>
    </Element>
  );
}) as <T extends ElementType = 'div'>(props: GlassScrollerProps<T> & { ref?: ForwardedRef<HTMLElement> }) => ReactNode;

export interface GlassTabBarProps extends Omit<TabBarOptions, 'onChange' | 'selected'> {
  /** The selected tab. Controlled when set with `onChange`; otherwise the bar keeps its own. */
  selected?: number;
  onChange?: (index: number) => void;
  id?: string;
  className?: string;
  style?: ComponentPropsWithoutRef<'nav'>['style'];
  scroller?: RefObject<HTMLElement | null>;
}
/**
 * A floating tab bar with a lens that lifts and follows the finger between tabs. Position it
 * with CSS (usually `position: fixed` along the bottom). Items, colors and materials update in
 * place; ink defaults to the bar's CSS `color` and the glass follows its `color-scheme`.
 */
export function GlassTabBar({
  selected,
  onChange,
  id,
  className,
  style,
  scroller,
  overflow,
  ...options
}: GlassTabBarProps) {
  const host = useRef<HTMLElement>(null);
  const scene = useGlassScene(scroller);
  const bar = useRef<ReturnType<typeof createTabBar> | null>(null);
  const change = useRef(onChange);
  change.current = onChange;
  const initial = useRef(selected);
  const config = useRef(options);
  config.current = options;
  const key = JSON.stringify(options);
  useClientLayoutEffect(() => {
    if (!scene || !host.current) return;
    const created = createTabBar(scene, host.current, {
      ...config.current,
      overflow,
      selected: bar.current?.selected ?? initial.current,
      onChange: (index) => change.current?.(index),
    });
    bar.current = created;
    applied.current = key;
    return () => {
      created.dispose();
      bar.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, overflow]);
  const applied = useRef(key);
  useClientLayoutEffect(() => {
    if (applied.current === key) return;
    applied.current = key;
    bar.current?.update(config.current);
  }, [key]);
  useClientLayoutEffect(() => {
    if (selected !== undefined && bar.current && bar.current.selected !== selected) bar.current.select(selected);
  }, [selected]);
  return <nav data-glass="pending" ref={host} id={id} className={className} style={style} />;
}

/** Props for `GlassSwitch`. */
export interface GlassSwitchProps {
  /** Accessible name, read by screen readers; the switch shows no text of its own. */
  label: string;
  /** Controlled state. Pair with `onChange`; omit to let the switch keep its own state. */
  checked?: boolean;
  /**
   * Initial state when uncontrolled.
   * @default false
   */
  defaultChecked?: boolean;
  /** Called with the new state when the user toggles it (tap, drag, Space or Enter). */
  onChange?: (checked: boolean) => void;
  /** Submit with forms under this name: a hidden checkbox follows the switch. */
  name?: string;
  /**
   * The value submitted when on, with `name`.
   * @default 'on'
   */
  value?: string;
  'aria-describedby'?: string;
  className?: string;
  id?: string;
  disabled?: boolean;
}

/**
 * An iOS 26 switch: a 64 × 28 track whose 37 × 24 thumb lifts into a magnifying glass lens while
 * held, squashes with speed, and can be dragged across. Needs `oneglass/controls.css`. Colors
 * follow the page's `color-scheme`; override them with `--lg-switch-on`, `--lg-switch-off`.
 *
 * @example
 * <GlassSwitch label="Notifications" checked={on} onChange={setOn} />
 */
export function GlassSwitch({
  label,
  checked,
  defaultChecked = false,
  onChange,
  name,
  value,
  'aria-describedby': describedBy,
  className,
  id,
  disabled,
}: GlassSwitchProps) {
  const button = useRef<HTMLButtonElement>(null),
    field = useRef<HTMLInputElement>(null),
    thumb = useRef<HTMLSpanElement>(null),
    lens = useRef<Lens | null>(null),
    control = useRef<ReturnType<typeof bindSwitch> | null>(null),
    initial = useRef(checked ?? defaultChecked),
    change = useRef(onChange);
  change.current = onChange;
  useClientLayoutEffect(() => {
    const bound = bindSwitch(button.current!, thumb.current!, initial.current, (v) => change.current?.(v), {
      lens: () => lens.current,
      field: () => field.current,
    });
    control.current = bound;
    return () => {
      bound.dispose();
      control.current = null;
    };
  }, []);
  useClientLayoutEffect(() => {
    if (checked !== undefined) control.current?.set(checked);
  }, [checked]);
  return (
    <>
      <button
        id={id}
        className={className ? `lg-switch ${className}` : 'lg-switch'}
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={initial.current}
        aria-describedby={describedBy}
        disabled={disabled}
        ref={button}
      >
        <span data-glass-exclude className="lg-switch-thumb" ref={thumb}>
          <Glass as="span" className="lg-thumb-surface" material={thumbRest} lensRef={lens} />
        </span>
      </button>
      {name && (
        <input
          ref={field}
          type="checkbox"
          name={name}
          value={value}
          defaultChecked={initial.current}
          disabled={disabled}
          hidden
          tabIndex={-1}
          aria-hidden="true"
        />
      )}
    </>
  );
}

/** Props for `GlassSlider`. */
export interface GlassSliderProps {
  /** Accessible name, read by screen readers. */
  label: string;
  /** @default 0 */
  min?: number;
  /** @default 100 */
  max?: number;
  /** @default 1 */
  step?: number;
  /** Controlled value. Pair with `onChange`; omit to let the slider keep its own value. */
  value?: number;
  /**
   * Initial value when uncontrolled.
   * @default 50
   */
  defaultValue?: number;
  /** Called with the new value as the user drags or uses the keyboard. */
  onChange?: (value: number) => void;
  /** Submit with forms under this name. */
  name?: string;
  'aria-describedby'?: string;
  /** Sets the width (the default is 200 px) and any other layout. */
  className?: string;
  id?: string;
  disabled?: boolean;
}

/**
 * A slider with a 6 px groove, an accent fill and the switch's glass thumb, built on a native
 * `input type="range"` (so keyboard and assistive technology work as usual). Keyboard changes
 * glide; a held thumb lifts into a lens and follows the finger, rubber-banding past the ends.
 * Needs `oneglass/controls.css`. Override colors with `--lg-accent` and `--lg-slider-track`.
 *
 * @example
 * <GlassSlider label="Volume" value={volume} onChange={setVolume} />
 */
export function GlassSlider({
  label,
  min = 0,
  max = 100,
  step = 1,
  value,
  defaultValue = 50,
  onChange,
  name,
  'aria-describedby': describedBy,
  className,
  id,
  disabled,
}: GlassSliderProps) {
  const input = useRef<HTMLInputElement>(null),
    thumb = useRef<HTMLSpanElement>(null),
    lens = useRef<Lens | null>(null),
    control = useRef<ReturnType<typeof bindSlider> | null>(null),
    change = useRef(onChange);
  change.current = onChange;
  useClientLayoutEffect(() => {
    const bound = bindSlider(input.current!, thumb.current!, (v) => change.current?.(v), {
      lens: () => lens.current,
    });
    control.current = bound;
    return () => {
      bound.dispose();
      control.current = null;
    };
  }, [min, max, step]);
  useClientLayoutEffect(() => {
    if (value !== undefined && input.current && input.current.valueAsNumber !== value) control.current?.set(value);
  }, [value]);
  // The input's starting value, fixed at mount. React keeps a changing `defaultValue` in the value
  // attribute, which moves an untouched range input by itself, so the effect above saw no change
  // and the thumb stayed where it was.
  const [initial] = useState(() => value ?? defaultValue);
  return (
    <span className={className ? `lg-slider ${className}` : 'lg-slider'}>
      <span className="lg-slider-track" />
      <span className="lg-slider-fill" />
      <span data-glass-exclude ref={thumb} className="lg-slider-thumb">
        <Glass as="span" className="lg-thumb-surface" material={thumbRest} lensRef={lens} />
      </span>
      <input
        ref={input}
        id={id}
        type="range"
        name={name}
        aria-label={label}
        aria-describedby={describedBy}
        min={min}
        max={max}
        step={step}
        defaultValue={initial}
        disabled={disabled}
      />
    </span>
  );
}

/** An entry in a `GlassMenu`: a link (`href`) or an action (`onSelect`). */
export interface GlassMenuItem {
  /** The item's text. */
  label: string;
  /** Makes the item a link. */
  href?: string;
  /** Called when the item is picked (click, Enter, or release after press-and-drag). */
  onSelect?: () => void;
  /** Draw a separator line above this item. */
  separator?: boolean;
  /** Shown but not pickable. */
  disabled?: boolean;
  /** An icon before the label: any element, sized 20 × 20 by `.lg-menu-item-icon`. */
  icon?: ReactNode;
}

/** Props for `GlassMenu`. */
export interface GlassMenuProps {
  /** The button's content: text, an icon, or both. */
  label: ReactNode;
  /** Accessible name for the button and panel, when `label` isn't plain text. */
  'aria-label'?: string;
  items: GlassMenuItem[];
  /** Controlled open state. Pair with `onOpenChange`; omit to let the menu open itself. */
  open?: boolean;
  /** Called when the menu opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /**
   * Glass for the button and the panel: Apple's `regular` (which turns light or dark with what's
   * behind it) by default; `liquid` shows more refraction.
   * @default 'regular'
   */
  preset?: PresetName;
  /** Parameters over the preset, for both button and panel. */
  material?: GlassMaterial;
  /**
   * The side the panel opens on when it fits there; chosen once per opening, never flipped while
   * open.
   * @default 'below'
   */
  side?: 'below' | 'above';
  /** Which edges of the button and panel line up. @default 'auto' (the panel opens inward) */
  align?: 'start' | 'end' | 'center' | 'auto';
  className?: string;
}

/**
 * A glass button that opens a glass menu, after the iOS 26 contents menu: a 48 px capsule and a
 * 264 px panel (32 px corners, 42 px rows) that grows from the button. The panel opens in the
 * browser's top layer, so containers with `overflow: hidden` can't clip it, on a side chosen once
 * when it opens, and the page carries it with the button as it scrolls (see `bindMenu`).
 *
 * Click to toggle, or press and drag to an item and release to pick it. Arrow keys, Home and End
 * move between items, typing jumps to one; Escape closes. Needs `oneglass/controls.css`.
 *
 * @example
 * <GlassMenu label="Sort" items={[{ label: 'Newest', onSelect: () => sort('new') }, { label: 'Help', href: '/help' }]} />
 */
export function GlassMenu({
  label,
  'aria-label': ariaLabel,
  items,
  open,
  onOpenChange,
  preset = 'regular',
  material,
  side,
  align,
  className,
}: GlassMenuProps) {
  const id = useId(),
    button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null),
    control = useRef<ReturnType<typeof bindMenu> | null>(null),
    change = useRef(onOpenChange),
    latest = useRef(items);
  change.current = onOpenChange;
  latest.current = items;
  useClientLayoutEffect(() => {
    const bound = bindMenu(button.current!, panel.current!, {
      side,
      align,
      onOpenChange: (next) => change.current?.(next),
    });
    control.current = bound;
    return () => {
      bound.dispose();
      control.current = null;
    };
  }, [side, align]);
  useClientLayoutEffect(() => {
    if (open !== undefined && control.current && control.current.open !== open) control.current.set(open);
  }, [open]);
  const name = ariaLabel ?? (typeof label === 'string' ? label : undefined);
  // The glass lies behind its label, so it has to be asked; controls.css turns what lies over it.
  const scheme = preset === 'regular' ? 'backdrop' : undefined;
  return (
    <div className={className ? `lg-menu ${className}` : 'lg-menu'}>
      <button type="button" className="lg-menu-button" ref={button} aria-label={ariaLabel}>
        <Glass as="span" className="lg-menu-glass" preset={preset} scheme={scheme} material={{ radius: 24, ...material }} />
        <span data-glass-exclude>{label}</span>
      </button>
      <div id={id} className="lg-menu-panel" role="menu" aria-label={name} ref={panel} hidden>
        <Glass as="span" className="lg-menu-glass" preset={preset} scheme={scheme} material={{ radius: 32, ...material }} />
        <div className="lg-menu-content" data-glass-exclude>
          {items.map((item, i) => (
            <Fragment key={`${item.label}-${i}`}>
              {item.separator && <hr className="lg-menu-separator" />}
              {item.href ? (
                // A disabled link loses its href, so it can't be focused or followed.
                <a
                  className="lg-menu-item"
                  href={item.disabled ? undefined : item.href}
                  aria-disabled={item.disabled || undefined}
                  onClick={() => latest.current[i]?.onSelect?.()}
                >
                  {item.icon && <span className="lg-menu-item-icon">{item.icon}</span>}
                  {item.label}
                </a>
              ) : (
                <button
                  type="button"
                  className="lg-menu-item"
                  disabled={item.disabled}
                  onClick={() => latest.current[i]?.onSelect?.()}
                >
                  {item.icon && <span className="lg-menu-item-icon">{item.icon}</span>}
                  {item.label}
                </button>
              )}
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}

export {
  GlassButton,
  GlassCheckbox,
  GlassInput,
  GlassProgress,
  GlassRadioGroup,
  GlassSearchField,
  GlassSegmentedControl,
  GlassSpinner,
  GlassStepper,
  type GlassButtonProps,
  type GlassCheckboxProps,
  type GlassInputProps,
  type GlassProgressProps,
  type GlassRadioGroupProps,
  type GlassRadioItem,
  type GlassSegment,
  type GlassSegmentedControlProps,
  type GlassSpinnerProps,
  type GlassStepperProps,
} from './controls';
