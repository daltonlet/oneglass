import { aided, aidFade, aidMoved, aidOver, installSchemeCss, SCHEME_HOLD_MS, schemeFade, schemeOver, type Aid } from './adaptive';
import { readHostStyle, usesDarkScheme, type HostStyle } from './host-style';
import {
  adaptsByDefault,
  mixResolved,
  resolveMaterial,
  veilsByDefault,
  type GlassMaterial,
  type ResolvedMaterial,
} from './material';
import { animator, reducedMotion, Spring, type SpringSpec } from './motion';
import { neighbors, type Neighbor } from './neighbors';
import type { BackdropReading } from './types';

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
 * Whether glass can follow its backdrop without being asked to. It has to hold its content, since
 * that is the text it can turn: glass laid behind a label beside it would go dark under dark text.
 * And glass inside other glass takes that one's side, through `color-scheme`.
 */
function holdsContent(host: HTMLElement) {
  if (host.parentElement?.closest('[data-glass]')) return false;
  for (const node of host.childNodes)
    if (node instanceof Element ? !node.hasAttribute('data-glass-canvas') : node instanceof Text && node.data.trim())
      return true;
  return false;
}

/**
 * A lens's material as written (preset, scheme and overrides) and as drawn: resolved against its
 * element's border-radius and color scheme, and the reduced-transparency preference. Shared by
 * both kinds of lens.
 *
 * Changes the author makes (`update`, `set`) spring from what is on screen to the new material,
 * so a hover or a held state eases in rather than jumping; `onFrame` is called on each step, and
 * the lens draws `current`. Changes that come from the element (its radius, its color scheme)
 * apply at once, in step with the page around them.
 *
 * The lens also feeds this what's behind it. With `scheme: 'backdrop'` (the default for `regular`
 * glass) the material and the element turn light or dark with it, together with the glass around it; `clear` glass veils and
 * frosts itself just enough to stay readable (see `adaptive.ts`).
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
  /** Measure the backdrop: the material began to follow it. */
  measure?: () => void,
  /** What a fixed lens stays put over: fixed glass in one row over the same page adapts together. */
  fixedOver?: object,
) {
  let spec: GlassMaterial = { ...initial },
    style: HostStyle = readHostStyle(host),
    holds = holdsContent(host),
    // Following the backdrop: whether the glass is dark for it (unset until the first reading), the
    // page's own scheme, the last luminance, and a change of side waiting out its hold.
    behind: boolean | undefined,
    pageDark = style.dark,
    reading: BackdropReading | undefined,
    hold = 0,
    // Extra veil and frost that keep clear glass readable, and the material without them.
    aid: Aid = { veil: 0, frost: 0 },
    plain: ResolvedMaterial,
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
  /** Whether the glass follows its backdrop. Nearly opaque glass has none to follow. */
  function follows() {
    return (spec.scheme === 'backdrop' || (holds && adaptsByDefault(spec))) && !reduce();
  }
  function isDark() {
    return follows() && behind !== undefined ? behind : style.dark;
  }
  function readPage() {
    pageDark = host.parentElement ? usesDarkScheme(getComputedStyle(host.parentElement)) : style.dark;
  }
  /** Take a side (or none: back to the element's own scheme), and tell the page. */
  function side(dark: boolean | undefined, transition: MaterialTransition) {
    clearTimeout(hold);
    hold = 0;
    const before = isDark();
    behind = dark;
    if (dark === undefined) {
      host.removeAttribute('data-glass-scheme');
      host.removeAttribute('data-glass-flipped');
      style = readHostStyle(host);
    } else {
      installSchemeCss();
      host.setAttribute('data-glass-scheme', dark ? 'dark' : 'light');
      host.toggleAttribute('data-glass-flipped', dark !== pageDark);
    }
    if (reading) aid = needed(reading);
    if (refresh(transition)) onFrame?.();
    if (isDark() !== before) onScheme?.(isDark());
  }
  /** Whether clear glass keeps itself readable. A strong tint of the author's already does. */
  function veils() {
    return holds && veilsByDefault(spec) && plain.tint < 0.45 && !reduce();
  }
  const reads = () => follows() || veils();
  const needed = (now: BackdropReading): Aid => (veils() ? aidOver(now, isDark()) : { veil: 0, frost: 0 });
  const tinted = () => typeof spec.tint === 'string' || spec.tintColor !== undefined;
  /** This glass among the glass around it, which takes a side together (see `neighbors.ts`). */
  const neighbor: Neighbor = {
    host,
    fixedOver,
    get size() {
      return style.size;
    },
    get luminance() {
      return follows() ? reading?.luminance : undefined;
    },
    get side() {
      return tinted() ? undefined : behind;
    },
    settle,
  };
  function weigh() {
    if (!reading) return;
    if (follows()) neighbors.settle(neighbor);
    const next = needed(reading);
    if (!aidMoved(aid, next)) return;
    aid = next;
    if (refresh(host.hasAttribute('data-glass-settled') && aidFade)) onFrame?.();
  }
  /** Take the side for this luminance; `now` is the side the glass around it shows. */
  function settle(luminance: number, now: boolean | undefined) {
    const next = schemeOver(luminance, now ?? behind ?? pageDark, pageDark, { ...plain, ownTint: tinted() });
    if (behind === undefined) {
      // The first reading, at once: with the glass's own fade in, or eased when it's on screen.
      side(next, host.hasAttribute('data-glass-settled') && schemeFade);
    } else if (next === behind) {
      clearTimeout(hold);
      hold = 0;
    } else hold ||= window.setTimeout(() => side(next, schemeFade), SCHEME_HOLD_MS);
  }
  /** The material as written, or what it reads, changed: start or stop following the backdrop. */
  function follow() {
    if (!follows() && behind !== undefined) side(undefined, true);
    if (!reads()) {
      reading = undefined;
      if (aid.veil || aid.frost) {
        aid = { veil: 0, frost: 0 };
        refresh(true);
      }
    } else if (!reading) {
      readPage();
      measure?.();
    } else weigh();
  }
  function resolve(): ResolvedMaterial {
    plain = resolveMaterial(spec, {
      dark: isDark(),
      corners: style.corners,
      size: style.size,
      reduceTransparency: reduce(),
    });
    return aided(plain, aid, isDark());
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
  neighbors.add(neighbor);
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
      return isDark();
    },
    /** Whether readings of the backdrop are wanted (`backdrop`). */
    get reads() {
      return reads();
    },
    /** What is behind the glass, as measured. */
    backdrop(value: BackdropReading) {
      // Glass around this one may have attached after it.
      if (!reading) holds = holdsContent(host);
      if (!reads()) return;
      if (!reading) readPage();
      reading = value;
      weigh();
    },
    /** Re-read the element's style (after a resize, a class change, a theme switch). */
    restyle() {
      const before = isDark();
      style = readHostStyle(host);
      holds = holdsContent(host);
      if (behind !== undefined) {
        // The page may have switched its own scheme around the glass.
        const page = pageDark;
        readPage();
        if (page !== pageDark) host.toggleAttribute('data-glass-flipped', behind !== pageDark);
        follow();
      } else if (reading) follow();
      if (isDark() !== before) onScheme?.(isDark());
      return refresh(false);
    },
    /** Merge fields into the material as written. Returns true when `current` changed now. */
    update(material: GlassMaterial, options?: MaterialChangeOptions) {
      spec = { ...spec, ...material };
      const changed = refresh(options?.transition ?? true);
      if (reading || reads()) follow();
      return changed;
    },
    /** Replace the material as written. Returns true when `current` changed now. */
    set(material: GlassMaterial, options?: MaterialChangeOptions) {
      spec = { ...material };
      const changed = refresh(options?.transition ?? true);
      if (reading || reads()) follow();
      return changed;
    },
    dispose() {
      neighbors.delete(neighbor);
      clearTimeout(hold);
      host.removeAttribute('data-glass-scheme');
      host.removeAttribute('data-glass-flipped');
      drive.dispose();
    },
  };
}
export type LensMaterial = ReturnType<typeof lensMaterial>;
