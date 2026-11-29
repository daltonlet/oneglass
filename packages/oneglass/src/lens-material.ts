import { readHostStyle, type HostStyle } from './host-style';
import { resolveMaterial, type GlassMaterial, type ResolvedMaterial } from './material';

/**
 * A lens's material as written (preset, scheme and overrides) and as drawn: resolved against its
 * element's border-radius and color scheme, and the reduced-transparency preference. Shared by
 * both kinds of lens.
 */
export function lensMaterial(
  host: HTMLElement,
  initial: GlassMaterial,
  /** Whether reduced transparency applies now (the preference, unless the engine ignores it). */
  reduce: () => boolean,
  /** Called when the element's color scheme changes. */
  onScheme?: (dark: boolean) => void,
) {
  let spec: GlassMaterial = { ...initial },
    style: HostStyle = readHostStyle(host),
    resolved = resolve(),
    key = JSON.stringify(resolved);
  function resolve(): ResolvedMaterial {
    return resolveMaterial(spec, { dark: style.dark, radius: style.radius, reduceTransparency: reduce() });
  }
  /** Re-resolve; true when what is drawn changed. */
  function refresh() {
    const next = resolve(),
      nextKey = JSON.stringify(next);
    if (nextKey === key) return false;
    resolved = next;
    key = nextKey;
    return true;
  }
  return {
    get current() {
      return resolved;
    },
    get dark() {
      return style.dark;
    },
    /** Re-read the element's style (after a resize, a class change, a theme switch). */
    restyle() {
      const previous = style;
      style = readHostStyle(host);
      if (style.dark !== previous.dark) onScheme?.(style.dark);
      return refresh();
    },
    /** Merge fields into the material as written. */
    update(material: GlassMaterial) {
      spec = { ...spec, ...material };
      return refresh();
    },
    /** Replace the material as written. */
    set(material: GlassMaterial) {
      spec = { ...material };
      return refresh();
    },
  };
}
export type LensMaterial = ReturnType<typeof lensMaterial>;
