"use client";

import { LensControls } from "@/components/demo/LensControls";
import { LensHandle } from "@/components/demo/LensHandle";
import {
  DemoContentLayer,
  DemoScene,
  useIsIOS,
} from "@/components/demo/DemoScene";
import {
  DEMO_LENS,
  DEMO_LENS_B,
  DEMO_LENS_C,
} from "@/components/demo/demoLens";
import { lensDisplScale } from "@/components/demo/useDraggableLens";
import AaveGlass, { General } from "@/lib/aave-glass";
import type { LensParams, MultiLensEntry } from "@/lib/aave-glass";
import { useMotionValue } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const LENS_IDS = ["a", "b", "c"] as const;
type ActiveLensId = (typeof LENS_IDS)[number];

const LENS_COLORS: Record<ActiveLensId, string> = {
  a: "rgba(120, 200, 255, 0.95)",
  b: "rgba(255, 180, 120, 0.95)",
  c: "rgba(180, 255, 140, 0.95)",
};

function useMultiLensMotion(
  initialX: number,
  initialY: number,
  lens: LensParams,
) {
  const x = useMotionValue(initialX);
  const y = useMotionValue(initialY);
  const regionScale = useMotionValue(1);
  const regionOriginX = useMotionValue(NaN);
  const regionOriginY = useMotionValue(NaN);
  const displScale = useMotionValue(lensDisplScale(lens));

  useEffect(() => {
    displScale.set(lensDisplScale(lens));
  }, [lens, displScale]);

  return {
    x,
    y,
    regionScale,
    regionOriginX,
    regionOriginY,
    displScale,
  };
}

export default function MultiLensPage() {
  const isIOS = useIsIOS();
  const [filterResolution, setFilterResolution] = useState(1);
  useEffect(() => {
    if (isIOS) setFilterResolution(2);
  }, [isIOS]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragging = useRef<ActiveLensId | null>(null);

  const [activeId, setActiveId] = useState<ActiveLensId>("a");
  const [lensesConfig, setLensesConfig] = useState<
    Record<ActiveLensId, LensParams>
  >({
    a: DEMO_LENS,
    b: DEMO_LENS_B,
    c: DEMO_LENS_C,
  });

  const motionA = useMultiLensMotion(0.28, 0.32, lensesConfig.a);
  const motionB = useMultiLensMotion(0.68, 0.48, lensesConfig.b);
  const motionC = useMultiLensMotion(0.48, 0.72, lensesConfig.c);

  const motions = useMemo(
    () => ({ a: motionA, b: motionB, c: motionC }),
    [motionA, motionB, motionC],
  );

  const lenses: MultiLensEntry[] = useMemo(
    () =>
      LENS_IDS.map((id) => {
        const cfg = lensesConfig[id];
        const m = motions[id];
        return {
          id,
          lensW: cfg.lensW ?? 90,
          lensH: cfg.lensH ?? 60,
          lens: cfg,
          x: m.x,
          y: m.y,
          regionScale: m.regionScale,
          regionOriginX: m.regionOriginX,
          regionOriginY: m.regionOriginY,
          displScale: m.displScale,
          maxDisplScale: lensDisplScale(cfg),
        };
      }),
    [lensesConfig, motions],
  );

  const updatePointer = useCallback(
    (clientX: number, clientY: number) => {
      const id = dragging.current;
      if (!id) return;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const mv = motions[id];
      mv.x.set(
        Math.max(0.06, Math.min(0.94, (clientX - rect.left) / rect.width)),
      );
      mv.y.set(
        Math.max(0.06, Math.min(0.94, (clientY - rect.top) / rect.height)),
      );
    },
    [motions],
  );

  const startDrag = useCallback(
    (id: ActiveLensId, clientX: number, clientY: number) => {
      dragging.current = id;
      setActiveId(id);
      updatePointer(clientX, clientY);
    },
    [updatePointer],
  );

  const endDrag = useCallback(() => {
    dragging.current = null;
    if (typeof document !== "undefined") {
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    }
  }, []);

  return (
    <DemoScene
      containerRef={containerRef}
      title="Multi-Lens Pool"
      hint="Drag any lens handle. Each refracts the image independently through the shared filter pool."
      sidebar={
        <>
          <div style={{ display: "flex", gap: 6 }}>
            {LENS_IDS.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveId(id)}
                style={{
                  flex: 1,
                  padding: "8px 0",
                  borderRadius: 8,
                  border: `1px solid ${activeId === id ? LENS_COLORS[id] : "rgba(255,255,255,0.15)"}`,
                  background:
                    activeId === id
                      ? "rgba(255,255,255,0.12)"
                      : "rgba(0,0,0,0.3)",
                  color: "var(--fg-1)",
                  cursor: "pointer",
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                Lens {id.toUpperCase()}
              </button>
            ))}
          </div>
          <LensControls
            lens={lensesConfig[activeId]}
            onChange={(next) =>
              setLensesConfig((prev) => ({ ...prev, [activeId]: next }))
            }
            filterResolution={filterResolution}
            onFilterResolutionChange={setFilterResolution}
            showBlur={false}
            blurDisabledNote="Blur uses a backdrop-filter masked to a single lens, so it is unavailable in multi-lens (pooled refraction) mode."
          />
        </>
      }
    >
      <General.Provider>
        <AaveGlass
          lenses={lenses}
          lens={lensesConfig.a}
          filterResolution={filterResolution}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
          }}
        >
          <General.RefractionTarget
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
            }}
          >
            <DemoContentLayer />
          </General.RefractionTarget>
        </AaveGlass>
      </General.Provider>

      {LENS_IDS.map((id) => {
        const cfg = lensesConfig[id];
        const m = motions[id];
        return (
          <LensHandle
            key={id}
            x={m.x}
            y={m.y}
            lensW={cfg.lensW ?? 90}
            lensH={cfg.lensH ?? 60}
            borderRadius={cfg.borderRadius ?? 28}
            label={`Lens ${id.toUpperCase()}`}
            active={activeId === id}
            color={LENS_COLORS[id]}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              if (typeof document !== "undefined") {
                document.body.style.userSelect = "none";
                document.body.style.cursor = "grabbing";
              }
              startDrag(id, e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (dragging.current !== id) return;
              e.stopPropagation();
              updatePointer(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              endDrag();
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              endDrag();
            }}
          />
        );
      })}
    </DemoScene>
  );
}
