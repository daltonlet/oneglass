"use client";

import type { MotionValue } from "framer-motion";
import { useEffect, type MutableRefObject } from "react";

export function useDragSquish({
  value,
  squish,
  holdRef,
  kickRef,
}: {
  value: MotionValue<number>;
  squish: MotionValue<number>;
  holdRef: MutableRefObject<number>;
  kickRef?: MutableRefObject<() => void>;
}) {
  useEffect(() => {
    let vel = 0;
    let acc = 0;
    let last = value.get();
    let running = false;
    let raf = 0;
    let lastT = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastT) / 1000, 0.033);
      lastT = now;
      const cur = value.get();
      const speed = (cur - last) / Math.min(Math.max(dt, 0.008), 0.03);
      last = cur;
      const target = Math.min(
        0.35,
        Math.max(
          Math.min(0.35, 0.012 * Math.pow(Math.abs(speed), 0.75)),
          holdRef.current,
        ),
      );
      const force = -180 * (vel - target) - 14 * acc;
      acc += force * dt;
      vel += acc * dt;
      squish.set(vel);

      if (
        Math.abs(vel) < 5e-4 &&
        Math.abs(acc) < 0.005 &&
        Math.abs(speed) < 0.005 &&
        holdRef.current === 0
      ) {
        running = false;
        squish.set(0);
        return;
      }

      raf = requestAnimationFrame(tick);
    };

    const kick = () => {
      if (running) return;
      running = true;
      lastT = performance.now();
      last = value.get();
      raf = requestAnimationFrame(tick);
    };

    if (kickRef) kickRef.current = kick;
    const unsubscribe = value.on("change", kick);
    return () => {
      unsubscribe();
      cancelAnimationFrame(raf);
      if (kickRef) kickRef.current = () => { };
    };
  }, [holdRef, kickRef, squish, value]);
}
