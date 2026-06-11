"use client";

import {
  forwardRef,
  useContext,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { AAVE_GLASS_SELECTOR } from "../../constants";
import { GlassContext } from "../../context/GlassContext";
import { RefractionGroupContext } from "../../context/RefractionGroupContext";

export interface RefractionTargetProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  allowBleed?: boolean;
}

export const RefractionTarget = forwardRef<HTMLDivElement, RefractionTargetProps>(
  function RefractionTarget({
    children,
    className,
    style,
    allowBleed = true,
  }, forwardedRef) {
    const ref = useRef<HTMLDivElement>(null);
    const glass = useContext(GlassContext);
    const { inGroup, gap } = useContext(RefractionGroupContext);
    const bleedPadding = useRef(0);
    const originalInlineStyle = useRef<{
      padding: string;
      margin: string;
      boxSizing: string;
    } | null>(null);

    useImperativeHandle(forwardedRef, () => ref.current as HTMLDivElement, []);

    useLayoutEffect(() => {
      const el = ref.current;
      if (!el || !glass) return;

      const nested = (() => {
        if (inGroup) return true;
        let parent = el.parentElement;
        while (parent) {
          if (parent.dataset.refractionTarget !== undefined) return true;
          parent = parent.parentElement;
        }
        return false;
      })();

      const halfGap = nested && gap > 0 ? gap / 2 : 0;
      const applyBleed = (bleed: number) => {
        if (!originalInlineStyle.current) {
          originalInlineStyle.current = {
            padding: el.style.padding,
            margin: el.style.margin,
            boxSizing: el.style.boxSizing,
          };
        }

        if (bleed > 0) {
          el.style.padding = `${bleed}px`;
          el.style.margin = `${-bleed}px`;
          el.style.boxSizing = "content-box";
        } else if (originalInlineStyle.current) {
          el.style.padding = originalInlineStyle.current.padding;
          el.style.margin = originalInlineStyle.current.margin;
          el.style.boxSizing = originalInlineStyle.current.boxSizing;
        }
        bleedPadding.current = bleed;
      };

      if (halfGap > 0) applyBleed(halfGap);

      const container = el.closest(AAVE_GLASS_SELECTOR.container);

      const getRect = () => {
        const containerRect = container?.getBoundingClientRect() ?? {
          left: 0,
          top: 0,
        };
        const elRect = el.getBoundingClientRect();
        const pad = bleedPadding.current;
        return {
          el,
          left: elRect.left - containerRect.left + pad,
          top: elRect.top - containerRect.top + pad,
          width: elRect.width - 2 * pad,
          height: elRect.height - 2 * pad,
          nested,
          bleed: pad,
          allowBleed,
        };
      };

      const syncBleed = () => {
        if (nested || !allowBleed) return false;
        const bleed = glass.bleedRef.current;
        if (bleed !== bleedPadding.current) {
          applyBleed(bleed);
          glass.upsertTarget(el, getRect());
          return true;
        }
        return false;
      };

      syncBleed() || glass.upsertTarget(el, getRect());

      const resizeObserver = new ResizeObserver(() => {
        syncBleed() || glass.upsertTarget(el, getRect());
      });
      resizeObserver.observe(el);

      const intersectionObserver = new IntersectionObserver(
        () => {
          syncBleed() || glass.upsertTarget(el, getRect());
        },
        {
          root: container,
          threshold: [0, 0.1, 0.25, 0.5, 0.75, 1],
        },
      );
      intersectionObserver.observe(el);

      return () => {
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        if (originalInlineStyle.current) {
          el.style.padding = originalInlineStyle.current.padding;
          el.style.margin = originalInlineStyle.current.margin;
          el.style.boxSizing = originalInlineStyle.current.boxSizing;
          originalInlineStyle.current = null;
        }
        glass.deregisterTarget(el);
      };
    }, [allowBleed, glass, gap, inGroup]);

    return (
      <div
        ref={ref}
        className={className}
        data-refraction-target=""
        style={style}
      >
        {children}
      </div>
    );
  });
