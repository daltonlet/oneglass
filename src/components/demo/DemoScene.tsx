"use client";

import type { MotionValue } from "framer-motion";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";

const DEMO_IMAGE =
  "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=1600&q=80";

interface DemoSceneProps {
  children: ReactNode;
  /** Settings / controls rendered in the right sidebar (never overlaps the glass). */
  sidebar?: ReactNode;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  dragHandlers?: Pick<
    React.HTMLAttributes<HTMLDivElement>,
    "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel"
  >;
  title?: string;
  hint?: string;
}

export function DemoScene({
  children,
  sidebar,
  containerRef,
  dragHandlers,
  title = "Aave Glass",
  hint = "Drag anywhere to move the glass lens",
}: DemoSceneProps) {
  const isIOS = useIsIOS();

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        overflow: "hidden",
        background: "var(--body-bg, #0a0a12)",
      }}
    >
      {/* Draggable stage — the only interactive glass surface */}
      <div
        ref={containerRef}
        {...dragHandlers}
        style={{
          position: "relative",
          flex: 1,
          minWidth: 0,
          height: "100%",
          overflow: "hidden",
          touchAction: dragHandlers ? "none" : undefined,
          cursor: dragHandlers ? "grab" : "default",
          userSelect: "none",
          WebkitUserSelect: "none",
        }}
      >
        {children}

        <div
          style={{
            position: "absolute",
            top: 16,
            left: 16,
            zIndex: 40,
            display: "flex",
            flexDirection: "column",
            gap: 6,
            pointerEvents: "none",
            userSelect: "none",
          }}
        >
          <a
            href="/"
            style={{
              pointerEvents: "auto",
              fontSize: 13,
              fontWeight: 600,
              opacity: 0.85,
              textDecoration: "none",
              width: "fit-content",
            }}
          >
            ← Back
          </a>
          <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
          <span style={{ fontSize: 12, color: "var(--fg-3)", maxWidth: 360 }}>
            {hint}
          </span>
          {isIOS && (
            <span style={{ fontSize: 11, color: "#f5a623" }}>
              iOS detected — filterResolution scaling active
            </span>
          )}
        </div>
      </div>

      {/* Settings pane — a fixed-width sidebar, fully separated from the glass */}
      {sidebar && (
        <aside
          style={{
            width: 340,
            flexShrink: 0,
            height: "100%",
            overflowY: "auto",
            background: "rgba(12, 12, 18, 0.92)",
            borderLeft: "1px solid rgba(255,255,255,0.08)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
            padding: 18,
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          {sidebar}
        </aside>
      )}
    </div>
  );
}

export function DemoContentLayer() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={DEMO_IMAGE}
      alt="Mountain landscape demo background"
      draggable={false}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        objectFit: "cover",
        display: "block",
        userSelect: "none",
      }}
    />
  );
}

export function useIsIOS() {
  const [isIOS, setIsIOS] = useState(false);
  useEffect(() => {
    setIsIOS(
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    );
  }, []);
  return isIOS;
}

export function useFilterResolution() {
  const isIOS = useIsIOS();
  return isIOS ? 2 : 1;
}

export type { MotionValue };
