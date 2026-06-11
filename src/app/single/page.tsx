"use client";

import { LensControls } from "@/components/demo/LensControls";
import { LensHandle } from "@/components/demo/LensHandle";
import {
  DemoContentLayer,
  DemoScene,
  useIsIOS,
} from "@/components/demo/DemoScene";
import { DEMO_LENS } from "@/components/demo/demoLens";
import { useDraggableLens } from "@/components/demo/useDraggableLens";
import AaveGlass from "@/lib/aave-glass";
import type { LensParams } from "@/lib/aave-glass";
import { useEffect, useMemo, useState } from "react";

export default function SingleLensPage() {
  const { springX, springY, containerRef, dragHandlers, handleDragHandlers } =
    useDraggableLens(0.45, 0.5);
  const [lens, setLens] = useState<LensParams>(DEMO_LENS);
  const isIOS = useIsIOS();
  const [filterResolution, setFilterResolution] = useState(1);
  useEffect(() => {
    if (isIOS) setFilterResolution(2);
  }, [isIOS]);

  const exportJson = useMemo(
    () =>
      JSON.stringify(
        {
          lens,
          filterResolution,
        },
        null,
        2,
      ),
    [filterResolution, lens],
  );

  return (
    <DemoScene
      containerRef={containerRef}
      dragHandlers={dragHandlers}
      title="Single Lens"
      hint="Drag the lens handle (or anywhere on the stage) to move the glass."
      sidebar={
        <>
          <LensControls
            lens={lens}
            onChange={setLens}
            filterResolution={filterResolution}
            onFilterResolutionChange={setFilterResolution}
          />
          <section
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              paddingTop: 2,
            }}
          >
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "var(--fg-4, #7a7a88)",
              }}
            >
              Export JSON
            </span>
            <pre
              style={{
                margin: 0,
                padding: 12,
                maxHeight: 320,
                overflow: "auto",
                border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 10,
                background: "rgba(0,0,0,0.28)",
                color: "rgba(240, 240, 245, 0.9)",
                fontSize: 11,
                lineHeight: 1.55,
                tabSize: 2,
                userSelect: "text",
                whiteSpace: "pre-wrap",
              }}
            >
              {exportJson}
            </pre>
          </section>
        </>
      }
    >
      <AaveGlass
        x={springX}
        y={springY}
        lens={lens}
        filterResolution={filterResolution}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          userSelect: "none",
        }}
      >
        <DemoContentLayer />
      </AaveGlass>

      <LensHandle
        x={springX}
        y={springY}
        lensW={lens.lensW ?? 90}
        lensH={lens.lensH ?? 60}
        borderRadius={lens.borderRadius ?? 28}
        label="Lens"
        active
        {...handleDragHandlers()}
      />
    </DemoScene>
  );
}
