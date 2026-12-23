import type { BackdropReading } from './types';

/** Whether the backdrop behind a lens is light or dark (`LensOptions.tone`, `onTone`). */
export interface BackdropTone {
  /** `light`: the backdrop is light, so dark content reads best over it. `dark`: light content does. */
  tone: 'light' | 'dark';
  /**
   * The backdrop's mean relative luminance under the lens, from 0 (black) to 1 (white), as WCAG
   * defines it (linear light; mid gray `#808080` is about 0.22).
   */
  luminance: number;
}
export interface ToneOptions {
  /**
   * The relative luminance from which the backdrop counts as light. At the default, black text
   * starts to contrast better than white; raise it to keep light content over brighter backdrops.
   * @default 0.18
   */
  threshold?: number;
}

/** The shortest time between two measurements while the glass keeps redrawing. */
export const TONE_MS = 150;
/** How far past the threshold the luminance has to go to change the tone back. */
const BAND = 0.15;

/**
 * Follows the tone of a lens's backdrop: the host's `data-glass-tone`, and `onTone` when it
 * changes. The renderer measures the backdrop it samples (`Optics.tone`); this decides when to,
 * at most every `TONE_MS` while the glass redraws and once after it stops, and what the
 * luminance means, with a band around the threshold so a backdrop near it doesn't flicker.
 */
export function toneWatch(
  host: HTMLElement,
  options: boolean | ToneOptions | undefined,
  onTone: ((tone: BackdropTone) => void) | undefined,
  /** Measure now, out of turn: the last measurement was too recent when the glass last drew. */
  later: () => void,
  /** The tone changed: the host's style may depend on it. */
  changed: () => void,
  /** The lens's material, which may follow the backdrop too (`scheme`). */
  look: () => { readonly reads: boolean; backdrop(reading: BackdropReading): void },
) {
  const marks = !!(options || onTone);
  const threshold = (typeof options === 'object' ? options.threshold : undefined) ?? 0.18;
  let current: BackdropTone | undefined,
    at = -Infinity,
    timer = 0;
  return {
    current: () => current,
    /** Whether anything follows the backdrop at all. */
    get wanted() {
      return marks || look().reads;
    },
    /** The glass is drawing: whether to measure with this draw. Too soon, and it measures later. */
    due() {
      if (!marks && !look().reads) return false;
      const now = performance.now();
      if (now - at >= TONE_MS) {
        clearTimeout(timer);
        timer = 0;
        at = now;
        return true;
      }
      timer ||= window.setTimeout(() => {
        timer = 0;
        at = performance.now();
        later();
      }, at + TONE_MS - now);
      return false;
    },
    feed(reading: BackdropReading | undefined) {
      if (!reading || !Number.isFinite(reading.luminance)) return;
      look().backdrop(reading);
      if (!marks) return;
      const { luminance } = reading;
      const before = current?.tone;
      const edge = threshold * (before === 'light' ? 1 - BAND : before === 'dark' ? 1 + BAND : 1);
      const tone = luminance >= edge ? 'light' : 'dark';
      current = { tone, luminance };
      if (tone === before) return;
      host.setAttribute('data-glass-tone', tone);
      changed();
      onTone?.(current);
    },
    dispose() {
      clearTimeout(timer);
      if (marks) host.removeAttribute('data-glass-tone');
    },
  };
}
export type ToneWatch = ReturnType<typeof toneWatch>;
