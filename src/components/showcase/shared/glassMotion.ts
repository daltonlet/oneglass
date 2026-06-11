import { animate, type MotionValue } from "framer-motion";

/** Reference ease curve from modules 2267 / 94743. */
export const GLASS_EASE = [0.22, 1.15, 0.36, 1.06] as const;

export const TOGGLE_SPRING = { ease: GLASS_EASE, duration: 0.6 };
export const EXPAND_ANIM = { ease: GLASS_EASE, duration: 0.32 };
export const COLLAPSE_ANIM = { ease: GLASS_EASE, duration: 0.52 };

/** Rubber-band overshoot (module 2267 `w`). */
export function rubberOffset(
  dist: number,
  max: number,
  dampening: number,
): number {
  return max * (1 - Math.pow(1 - Math.min(1, dist / dampening), 3));
}

export function animateGlassExpand(opts: {
  lensW: MotionValue<number>;
  lensH: MotionValue<number>;
  borderRadius: MotionValue<number>;
  tintOpacity: MotionValue<number>;
  tintBlur: MotionValue<number>;
  scaleX: MotionValue<number>;
  scaleY: MotionValue<number>;
  shadowOpacity: MotionValue<number>;
  baseLensW: number;
  baseLensH: number;
  baseRadius: number;
  storedTintBlur: number;
  anim?: typeof EXPAND_ANIM;
}) {
  const a = opts.anim ?? EXPAND_ANIM;
  animate(opts.lensW, 1.5 * opts.baseLensW, a);
  animate(opts.lensH, 1.5 * opts.baseLensH, a);
  animate(opts.borderRadius, 1.5 * opts.baseRadius, a);
  animate(opts.tintOpacity, 0, a);
  animate(opts.tintBlur, 0, a);
  animate(opts.scaleX, 0.95, a);
  animate(opts.scaleY, 0.975, a);
  animate(opts.shadowOpacity, 1, a);
}

export function animateGlassCollapse(opts: {
  lensW: MotionValue<number>;
  lensH: MotionValue<number>;
  borderRadius: MotionValue<number>;
  tintOpacity: MotionValue<number>;
  tintBlur: MotionValue<number>;
  scaleX: MotionValue<number>;
  scaleY: MotionValue<number>;
  shadowOpacity: MotionValue<number>;
  baseLensW: number;
  baseLensH: number;
  baseRadius: number;
  storedTintBlur: number;
  anim?: typeof COLLAPSE_ANIM;
}) {
  const a = opts.anim ?? COLLAPSE_ANIM;
  animate(opts.lensW, opts.baseLensW, a);
  animate(opts.lensH, opts.baseLensH, a);
  animate(opts.borderRadius, opts.baseRadius, a);
  animate(opts.tintOpacity, 1, a);
  animate(opts.tintBlur, opts.storedTintBlur, a);
  animate(opts.scaleX, 0.85, a);
  animate(opts.scaleY, 0.525, a);
  animate(opts.shadowOpacity, 0, a);
}
