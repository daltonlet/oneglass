"use client";

import {
  useMotionValue,
  useSpring,
  type MotionValue,
  type SpringOptions,
} from "framer-motion";
import { useCallback, useRef } from "react";

const SPRING: SpringOptions = {
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

/** Stop the browser from selecting/highlighting page text mid-drag. */
function setDragLock(locked: boolean) {
  if (typeof document === "undefined") return;
  document.body.style.userSelect = locked ? "none" : "";
  (document.body.style as CSSStyleDeclaration & {
    webkitUserSelect?: string;
  }).webkitUserSelect = locked ? "none" : "";
  document.body.style.cursor = locked ? "grabbing" : "";
}

export interface DraggableLensResult {
  x: MotionValue<number>;
  y: MotionValue<number>;
  springX: MotionValue<number>;
  springY: MotionValue<number>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  isDragging: React.RefObject<boolean>;
  updateFromPointer: (clientX: number, clientY: number) => void;
  dragHandlers: Pick<
    React.HTMLAttributes<HTMLDivElement>,
    "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel"
  >;
  handleDragHandlers: (
    onSelect?: () => void,
  ) => Pick<
    React.HTMLAttributes<HTMLDivElement>,
    "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel"
  >;
}

export function useDraggableLens(
  initialX = 0.4,
  initialY = 0.5,
): DraggableLensResult {
  const x = useMotionValue(initialX);
  const y = useMotionValue(initialY);
  const springX = useSpring(x, SPRING);
  const springY = useSpring(y, SPRING);
  const dragging = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const updateFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = (clientX - rect.left) / rect.width;
      const ny = (clientY - rect.top) / rect.height;
      x.set(Math.max(0.04, Math.min(0.96, nx)));
      y.set(Math.max(0.04, Math.min(0.96, ny)));
    },
    [x, y],
  );

  const dragHandlers = {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      dragging.current = true;
      setDragLock(true);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      updateFromPointer(e.clientX, e.clientY);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!dragging.current) return;
      updateFromPointer(e.clientX, e.clientY);
    },
    onPointerUp: () => {
      dragging.current = false;
      setDragLock(false);
    },
    onPointerCancel: () => {
      dragging.current = false;
      setDragLock(false);
    },
  };

  const handleDragHandlers = useCallback(
    (onSelect?: () => void) => ({
      onPointerDown: (e: React.PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onSelect?.();
        dragging.current = true;
        setDragLock(true);
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        updateFromPointer(e.clientX, e.clientY);
      },
      onPointerMove: (e: React.PointerEvent) => {
        if (!dragging.current) return;
        e.stopPropagation();
        updateFromPointer(e.clientX, e.clientY);
      },
      onPointerUp: (e: React.PointerEvent) => {
        e.stopPropagation();
        dragging.current = false;
        setDragLock(false);
      },
      onPointerCancel: (e: React.PointerEvent) => {
        e.stopPropagation();
        dragging.current = false;
        setDragLock(false);
      },
    }),
    [updateFromPointer],
  );

  return {
    x,
    y,
    springX,
    springY,
    containerRef,
    isDragging: dragging,
    updateFromPointer,
    dragHandlers,
    handleDragHandlers,
  };
}

export function lensDisplScale(lens: {
  scaleX?: number;
  scaleY?: number;
}): number {
  return Math.max(lens.scaleX ?? 0.1, lens.scaleY ?? 0.1);
}
