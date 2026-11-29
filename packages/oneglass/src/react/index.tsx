import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ElementType,
  type ForwardedRef,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  bindNavigation,
  bindSlider,
  bindSwitch,
  createTabBar,
  presets,
  thumbRest,
  type GlassEngine,
  type GlassEngineOptions,
  type GlassMaterial,
  type GlassScene,
  type Lens,
  type SourceElement,
  type TabBarOptions,
} from 'oneglass';
import { defaultRuntime, GlassRuntime } from './runtime';

export type { GlassEngine, GlassEngineOptions, GlassMaterial, Lens } from 'oneglass';
export { GlassRuntime } from './runtime';

// Layout effects attach lenses before the browser paints; on the server neither kind runs.
const useClientLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const RuntimeContext = createContext<GlassRuntime | null>(null);
// The nearest GlassScroller's element, through a ref so it is known as soon as it mounts.
const ScrollerContext = createContext<RefObject<HTMLElement | null> | null>(null);
const useRuntime = () => useContext(RuntimeContext) ?? defaultRuntime();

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
 * Hold a scene for as long as the component is mounted, on the scroller it follows: an explicit
 * ref, else the nearest `GlassScroller`, else the primary scroller, else the page. `use` runs with
 * each scene and returns its cleanup.
 *
 * It starts in a microtask at the end of the commit, by which time every scroller in that commit
 * has mounted and registered, whatever order the tree puts them in; still before the paint. A
 * lens following the primary scroller moves to a new one when it registers.
 */
function useSceneEffect(
  scroller: RefObject<HTMLElement | null> | undefined,
  use: (scene: GlassScene) => () => void,
  deps: unknown[],
) {
  const runtime = useRuntime();
  const scoped = useContext(ScrollerContext);
  const latest = useRef(use);
  latest.current = use;
  useClientLayoutEffect(() => {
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
      const stopUse = latest.current(scene);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime, scoped, scroller, ...deps]);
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

/** The engine, once mounted in the browser: for `stats()`, `tune()` and `measureFrames()`. */
export function useGlassEngine(): GlassEngine | null {
  const runtime = useRuntime();
  const [engine, setEngine] = useState<GlassEngine | null>(null);
  useEffect(() => {
    const [next, release] = runtime.acquire();
    setEngine(next);
    return () => {
      release();
      setEngine(null);
    };
  }, [runtime]);
  return engine;
}

export interface LensConfig {
  /** A named starting point from `presets`; `material` overrides its values. */
  preset?: keyof typeof presets;
  material?: GlassMaterial;
  /**
   * The lens stays put while its scroller moves beneath it. Detected for `position: fixed`
   * elements; set it for a lens positioned beside an element scroller.
   */
  fixed?: boolean;
  /** Room, in CSS pixels, for a fixed lens's effects to extend past its element. */
  overflow?: number;
  /** Follow this scroller instead of the nearest `GlassScroller` or the page. */
  scroller?: RefObject<HTMLElement | null>;
}

const materialOf = ({ preset, material }: LensConfig): GlassMaterial | undefined =>
  preset ? { ...presets[preset]?.material, ...material } : material;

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
  const material = materialOf(config);
  const key = JSON.stringify(material ?? null);
  const latest = useRef(material);
  latest.current = material;
  const { fixed, overflow } = config;
  useSceneEffect(
    config.scroller,
    (scene) => {
      const element = host.current;
      if (!element) return () => {};
      const attached = scene.attachLens(element, latest.current, { fixed, overflow });
      lens.current = attached;
      const target = exposed.current;
      setLensRef(target, attached);
      return () => {
        lens.current = null;
        setLensRef(target, null);
        attached.dispose();
      };
    },
    [host, fixed, overflow],
  );
  const applied = useRef(key);
  useClientLayoutEffect(() => {
    if (applied.current === key) return;
    applied.current = key;
    if (latest.current) lens.current?.update(latest.current);
  }, [key]);
  return lens;
}

/**
 * Keep the glass in step with a canvas or video whose pixels change without DOM changes. Returns
 * a function to call after drawing a canvas; video frames are followed on their own.
 */
export function useGlassSource(source: RefObject<SourceElement | null>, scroller?: RefObject<HTMLElement | null>) {
  const scene = useGlassScene(scroller);
  const handle = useRef<{ invalidate(): void } | null>(null);
  useEffect(() => {
    if (!scene || !source.current) return;
    const registered = scene.registerSource(source.current);
    handle.current = registered;
    return () => {
      handle.current = null;
      registered.dispose();
    };
  }, [scene, source]);
  return useCallback(() => handle.current?.invalidate(), []);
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
  /** The element to render; a `div` by default. */
  as?: T;
  /** Receives the lens while it is attached: a ref, or a function called with it and with null. */
  lensRef?: LensRef;
};
export type GlassProps<T extends ElementType = 'div'> = GlassOwnProps<T> &
  Omit<ComponentPropsWithoutRef<T>, keyof GlassOwnProps<T>>;

/**
 * An element with liquid glass behind its content. It renders the same markup on the server and
 * in the browser; the glass attaches after hydration.
 *
 * ```tsx
 * <Glass as="nav" preset="clear" material={{ radius: 999 }} className="navbar">…</Glass>
 * ```
 */
export const Glass = forwardRef(function Glass(
  { as, preset, material, fixed, overflow, scroller, lensRef, ...rest }: GlassProps<ElementType>,
  ref: ForwardedRef<HTMLElement>,
) {
  const Element = (as ?? 'div') as ElementType;
  const host = useRef<HTMLElement | null>(null);
  useLens(host, { preset, material, fixed, overflow, scroller }, lensRef);
  const setHost = useCallback(
    (element: HTMLElement | null) => {
      host.current = element;
      assignRef(ref, element);
    },
    [ref],
  );
  return <Element ref={setHost} {...rest} />;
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
 * with CSS (usually `position: fixed` along the bottom). Its items, colors and materials are read
 * when it mounts; `selected` can change afterwards.
 */
export function GlassTabBar({ selected, onChange, id, className, style, scroller, ...options }: GlassTabBarProps) {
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
      selected: bar.current?.selected ?? initial.current,
      onChange: (index) => change.current?.(index),
    });
    bar.current = created;
    return () => {
      created.dispose();
      bar.current = null;
    };
  }, [scene, key]);
  useClientLayoutEffect(() => {
    if (selected !== undefined && bar.current && bar.current.selected !== selected) bar.current.select(selected);
  }, [selected]);
  return <nav ref={host} id={id} className={className} style={style} />;
}

/** A switch whose thumb turns to glass while held. Needs `oneglass/controls.css`. */
export function GlassSwitch({
  label,
  defaultChecked = false,
  onChange,
  className,
}: {
  label: string;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  className?: string;
}) {
  const button = useRef<HTMLButtonElement>(null),
    thumb = useRef<HTMLSpanElement>(null),
    lens = useRef<Lens | null>(null),
    initial = useRef(defaultChecked),
    change = useRef(onChange);
  change.current = onChange;
  useClientLayoutEffect(() => {
    const control = bindSwitch(button.current!, thumb.current!, initial.current, (v) => change.current?.(v), {
      lens: () => lens.current,
    });
    return control.dispose;
  }, []);
  return (
    <button
      className={className ? `lg-switch ${className}` : 'lg-switch'}
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={initial.current}
      ref={button}
    >
      <span data-glass-exclude className="lg-switch-thumb" ref={thumb}>
        <Glass as="span" className="lg-thumb-surface" material={thumbRest} lensRef={lens} />
      </span>
    </button>
  );
}

/** A range slider whose thumb turns to glass while held. Needs `oneglass/controls.css`. */
export function GlassSlider({
  label,
  min = 0,
  max = 100,
  step = 1,
  defaultValue = 50,
  onChange,
  className,
}: {
  label: string;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null),
    thumb = useRef<HTMLSpanElement>(null),
    lens = useRef<Lens | null>(null),
    change = useRef(onChange);
  change.current = onChange;
  useClientLayoutEffect(() => {
    const control = bindSlider(input.current!, thumb.current!, (v) => change.current?.(v), {
      lens: () => lens.current,
    });
    return control.dispose;
  }, [min, max, step]);
  return (
    <span className={className ? `lg-slider ${className}` : 'lg-slider'}>
      <span className="lg-slider-track" />
      <span data-glass-exclude ref={thumb} className="lg-slider-thumb">
        <Glass as="span" className="lg-thumb-surface" material={thumbRest} lensRef={lens} />
      </span>
      <input
        ref={input}
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        defaultValue={defaultValue}
      />
    </span>
  );
}

/** A glass menu button that opens a glass panel of links. Needs `oneglass/controls.css`. */
export function GlassMenu({
  label,
  items,
  onOpenChange,
}: {
  label: string;
  items: { label: string; href: string }[];
  onOpenChange?: (open: boolean) => void;
}) {
  const id = useId(),
    button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLElement>(null),
    change = useRef(onOpenChange);
  change.current = onOpenChange;
  useClientLayoutEffect(() => {
    const control = bindNavigation(button.current!, panel.current!, (open) => change.current?.(open));
    return control.dispose;
  }, []);
  return (
    <div className="lg-nav">
      <button type="button" ref={button} aria-controls={id} aria-expanded="false">
        <Glass as="span" className="lg-nav-glass" />
        <span data-glass-exclude>{label}</span>
        <i className="lg-progress" data-glass-exclude aria-hidden="true" />
      </button>
      <nav hidden id={id} aria-label={label} ref={panel}>
        <Glass as="span" className="lg-nav-glass" />
        {items.map((item) => (
          <a data-glass-exclude key={item.href} href={item.href}>
            {item.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
