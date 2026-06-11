"use client";

import type { Ref } from "react";

export interface ShadowLayersProps {
  ref?: Ref<HTMLDivElement>;
  boxShadow?: string;
  insetShadow?: string;
}

export function ShadowLayers({
  ref: e,
  boxShadow: r,
  insetShadow: n,
}: ShadowLayersProps) {
  return r || n
    ? (
        <div
          ref={e}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            pointerEvents: "none",
            willChange: "transform",
            boxSizing: "border-box",
            boxShadow: [r, n ? `inset ${n}` : null]
              .filter(Boolean)
              .join(", "),
          }}
        />
      )
    : null;
}
