"use client";

import { useEffect, useState, type RefObject } from "react";

export function useOffscreenPause(
  ref: RefObject<HTMLElement | null>,
  { margin, enabled }: { margin: string; enabled: boolean },
): boolean {
  const [isIntersecting, setIsIntersecting] = useState(true);

  useEffect(() => {
    if (!enabled) return;
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsIntersecting(entry.isIntersecting),
      { rootMargin: margin },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, margin, enabled]);

  return !enabled || isIntersecting;
}
