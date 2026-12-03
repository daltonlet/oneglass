import { readHostStyle, type HostStyle } from './host-style';
import { mixResolved, resolveMaterial, type GlassMaterial, type ResolvedMaterial } from './material';
import { animator, reducedMotion, Spring, type SpringSpec } from './motion';

/**
 * How a material change reaches the glass: `true` springs to it on the default spring, `false`
 * jumps, and a spring (damping ratio and response in seconds) springs on that one.
 */
export type MaterialTransition = boolean | Partial<SpringSpec>;
/** Options for a lens's `update` and `set`. */
export interface MaterialChangeOptions {
  /** @default true: critically damped, 0.35 s response */
  transition?: MaterialTransition;
}

/**
 * The default material spring: critically damped (no overshoot, which would push refraction or
 * blur past either end), with Rida's 0.35 s response for a control settling.
 */
export const materialSpring: SpringSpec = { dampingRatio: 1, response: 0.35 };

/**
 * A lens's material as written (preset, scheme and overrides) and as drawn: resolved against its
 * element's border-radius and color scheme, and the reduced-transparency preference. Shared by
 * both kinds of lens.
 *
 * Changes the author makes (`update`, `set`) spring from what is on screen to the new material,
 * so a hover or a held state eases in rather than jumping; `onFrame` is called on each step, and
 * the lens draws `current`. Changes that come from the element (its radius, its color scheme)
 * apply at once, in step with the page around them.
 */
export function lensMaterial(
  host: HTMLElement,
  initial: GlassMaterial,
  /** Whether reduced transparency applies now (the preference, unless the engine ignores it). */
  reduce: () => boolean,
  /** Called when the element's color scheme changes. */
  onScheme?: (dark: boolean) => void,
  /** Called on every step of a transition, after `current` moved. */
  onFrame?: () => void,
) {
  let spec: GlassMaterial = { ...initial },
    style: HostStyle = readHostStyle(host),
    target = resolve(),
    key = JSON.stringify(target),
    // What is drawn, and where a transition started from.
    shown = target,
    from = target;
  /**
   * The material's frost, for the CSS fallback (`--glass-blur`, read by `oneglass/fallback.css`)
   * while the glass isn't drawing. Written for the material as written, not each step of a
   * transition, so a springing change doesn't rewrite the host's style every frame.
   */
  const writeBlur = () => {
    const value = `${Math.round(target.blur * 100) / 100}px`;
    if (host.style.getPropertyValue('--glass-blur') !== value) host.style.setProperty('--glass-blur', value);
  };
  writeBlur();
  const progress = new Spring(1, materialSpring, { displacement: 1e-3, speed: 1e-2 });
  const drive = animator((dt) => {
    const moving = progress.step(dt);
    shown = moving ? mixResolved(from, target, progress.value) : target;
    onFrame?.();
    return moving;
  });
  function resolve(): ResolvedMaterial {
    return resolveMaterial(spec, {
      dark: style.dark,
      radius: style.radius,
      size: style.size,
      reduceTransparency: reduce(),
    });
  }
  /** Re-resolve; true when what is drawn changed. */
  function refresh(transition: MaterialTransition) {
    const next = resolve(),
      nextKey = JSON.stringify(next);
    if (nextKey === key) return false;
    key = nextKey;
    target = next;
    writeBlur();
    if (transition === false || reducedMotion()) {
      progress.snap(1);
      drive.dispose();
      shown = target;
      return true;
    }
    // Start from what is on screen, mid-transition included, so a quick hover out and back in
    // reverses smoothly instead of restarting from either end.
    from = shown;
    progress.spec = transition === true ? materialSpring : { ...materialSpring, ...transition };
    progress.snap(0);
    progress.to(1);
    drive.wake();
    return false;
  }
  return {
    /** The material to draw now. */
    get current() {
      return shown;
    },
    /** Whether a transition is under way. */
    get moving() {
      return drive.running;
    },
    get dark() {
      return style.dark;
    },
    /** Re-read the element's style (after a resize, a class change, a theme switch). */
    restyle() {
      const previous = style;
      style = readHostStyle(host);
      if (style.dark !== previous.dark) onScheme?.(style.dark);
      return refresh(false);
    },
    /** Merge fields into the material as written. Returns true when `current` changed now. */
    update(material: GlassMaterial, options?: MaterialChangeOptions) {
      spec = { ...spec, ...material };
      return refresh(options?.transition ?? true);
    },
    /** Replace the material as written. Returns true when `current` changed now. */
    set(material: GlassMaterial, options?: MaterialChangeOptions) {
      spec = { ...material };
      return refresh(options?.transition ?? true);
    },
    dispose() {
      drive.dispose();
    },
  };
}
export type LensMaterial = ReturnType<typeof lensMaterial>;
