'use client';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  createGlassEngine,
  type GlassEngine,
  type GlassMaterial,
  type GlassScene as Scene,
  type Lens,
} from './index';
import { bindNavigation, bindSlider, bindSwitch, thumbRest } from './controls';

const EngineContext = createContext<GlassEngine | null>(null);
const SceneContext = createContext<Scene | null>(null);
export function GlassProvider({ children, worker = true }: { children: ReactNode; worker?: boolean }) {
  const [engine, setEngine] = useState<GlassEngine | null>(null);
  useEffect(() => {
    const e = createGlassEngine({ worker });
    setEngine(e);
    return () => e.dispose();
  }, [worker]);
  return <EngineContext.Provider value={engine}>{children}</EngineContext.Provider>;
}
export function GlassScene({
  root,
  children,
}: {
  root?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const engine = useContext(EngineContext),
    [scene, setScene] = useState<Scene | null>(null);
  useLayoutEffect(() => {
    if (!engine) return;
    const next = engine.createScene({ root: root?.current ?? document });
    setScene(next);
    return () => next.dispose();
  }, [engine, root]);
  return <SceneContext.Provider value={scene}>{children}</SceneContext.Provider>;
}
export function useGlassEngine() {
  return useContext(EngineContext);
}
export function useGlassScene() {
  return useContext(SceneContext);
}
export function GlassLens({
  material,
  className,
  children,
  style,
  label,
  tabIndex,
  lensRef,
}: {
  label?: string;
  tabIndex?: number;
  /** Receives the attached lens, for controllers that drive its material. */
  lensRef?: { current: Lens | null };
  material?: GlassMaterial;
  className?: string;
  children?: ReactNode;
  style?: CSSProperties;
}) {
  const host = useRef<HTMLDivElement>(null),
    handle = useRef<ReturnType<Scene['attachLens']> | null>(null);
  const scene = useGlassScene(),
    latest = useRef(material);
  latest.current = material;
  useLayoutEffect(() => {
    if (!scene || !host.current) return;
    const h = scene.attachLens(host.current, latest.current);
    handle.current = h;
    if (lensRef) lensRef.current = h;
    return () => {
      h.dispose();
      handle.current = null;
      if (lensRef) lensRef.current = null;
    };
  }, [scene]);
  useLayoutEffect(() => {
    if (material) handle.current?.update(material);
  }, [material]);
  return (
    <div ref={host} aria-label={label} tabIndex={tabIndex} className={className} style={style}>
      <span className="lg-foreground">{children}</span>
    </div>
  );
}
export function GlassSwitch({
  label,
  defaultChecked = false,
  onChange,
}: {
  label: string;
  defaultChecked?: boolean;
  onChange?: (value: boolean) => void;
}) {
  const button = useRef<HTMLButtonElement>(null),
    thumb = useRef<HTMLSpanElement>(null),
    lens = useRef<Lens | null>(null),
    initial = useRef(defaultChecked);
  const callback = useRef(onChange);
  callback.current = onChange;
  useLayoutEffect(() => {
    const c = bindSwitch(button.current!, thumb.current!, initial.current, (v) => callback.current?.(v), {
      lens: () => lens.current,
    });
    return c.dispose;
  }, []);
  return (
    <button
      className="lg-switch"
      type="button"
      aria-label={label}
      role="switch"
      aria-checked={initial.current}
      ref={button}
    >
      <span data-glass-exclude className="lg-switch-thumb" ref={thumb}>
        <GlassLens className="lg-thumb-surface" material={thumbRest} lensRef={lens} />
      </span>
    </button>
  );
}
export function GlassSlider({
  label,
  min = 0,
  max = 100,
  step = 1,
  defaultValue = 50,
  onChange,
}: {
  label: string;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
}) {
  const input = useRef<HTMLInputElement>(null),
    thumb = useRef<HTMLSpanElement>(null),
    lens = useRef<Lens | null>(null),
    callback = useRef(onChange);
  callback.current = onChange;
  useLayoutEffect(() => {
    const c = bindSlider(input.current!, thumb.current!, (v) => callback.current?.(v), {
      lens: () => lens.current,
    });
    return c.dispose;
  }, [min, max, step]);
  return (
    <span className="lg-slider">
      <span className="lg-slider-track" />
      <span data-glass-exclude ref={thumb} className="lg-slider-thumb">
        <GlassLens className="lg-thumb-surface" material={thumbRest} lensRef={lens} />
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
export function GlassNavigation({
  label,
  items,
}: {
  label: string;
  items: { label: string; href: string }[];
}) {
  const id = useId(),
    button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const c = bindNavigation(button.current!, panel.current!);
    return c.dispose;
  }, []);
  return (
    <div className="lg-nav">
      <button type="button" ref={button} aria-controls={id} aria-expanded="false">
        <GlassLens className="lg-nav-glass" />
        <span data-glass-exclude>{label}</span>
        <i className="lg-progress" data-glass-exclude aria-hidden="true" />
      </button>
      <nav hidden id={id} aria-label={label} ref={panel}>
        <GlassLens className="lg-nav-glass" />
        {items.map((item) => (
          <a data-glass-exclude key={item.href} href={item.href}>
            {item.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
