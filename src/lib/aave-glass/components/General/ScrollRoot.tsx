"use client";

import {
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type HTMLAttributes,
} from "react";
import { GlassContext } from "../../context/GlassContext";

export type ScrollRootProps = HTMLAttributes<HTMLDivElement>;

export const ScrollRoot = forwardRef<HTMLDivElement, ScrollRootProps>(
  function ScrollRoot({ children, ...rest }, forwardedRef) {
    const localRef = useRef<HTMLDivElement | null>(null);
    const glass = useContext(GlassContext);

    const setRef = useCallback(
      (node: HTMLDivElement | null) => {
        localRef.current = node;
        if (typeof forwardedRef === "function") forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
      },
      [forwardedRef],
    );

    useEffect(() => {
      const el = localRef.current;
      if (!el || !glass) return;

      let raf = 0;
      let ranThisFrame = false;
      let trailing = false;
      // Leading-edge invalidation: run synchronously on the first event of
      // each frame so filter coordinates update with minimal latency during
      // scrolling, coalescing any extra events into a trailing run.
      const invalidate = () => {
        if (ranThisFrame) {
          trailing = true;
          return;
        }
        ranThisFrame = true;
        glass.invalidateTargets();
        raf = requestAnimationFrame(() => {
          raf = 0;
          ranThisFrame = false;
          if (trailing) {
            trailing = false;
            invalidate();
          }
        });
      };

      invalidate();
      el.addEventListener("scroll", invalidate, { passive: true });
      window.addEventListener("resize", invalidate);
      window.visualViewport?.addEventListener("scroll", invalidate);
      window.visualViewport?.addEventListener("resize", invalidate);

      return () => {
        if (raf !== 0) cancelAnimationFrame(raf);
        el.removeEventListener("scroll", invalidate);
        window.removeEventListener("resize", invalidate);
        window.visualViewport?.removeEventListener("scroll", invalidate);
        window.visualViewport?.removeEventListener("resize", invalidate);
      };
    }, [glass]);

    return (
      <div ref={setRef} {...rest}>
        {children}
      </div>
    );
  },
);
