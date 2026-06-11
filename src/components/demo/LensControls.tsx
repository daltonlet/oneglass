"use client";

import type { LensParams } from "@/lib/aave-glass";
import type { ReactNode } from "react";

interface LensControlsProps {
  lens: LensParams;
  onChange: (next: LensParams) => void;
  /** Render scale of the filter (AaveGlass `filterResolution`). Lower = faster. */
  filterResolution?: number;
  onFilterResolutionChange?: (v: number) => void;
  /** Blur relies on backdrop-filter and is unsupported in multi-lens mode. */
  showBlur?: boolean;
  blurDisabledNote?: string;
}

function Field({
  label,
  value,
  min,
  max,
  step,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <label
      style={{
        display: "grid",
        gridTemplateColumns: "92px 1fr 44px",
        gap: 10,
        alignItems: "center",
        fontSize: 12,
        color: disabled ? "var(--fg-4, #555)" : "var(--fg-3)",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={{ width: "100%", accentColor: "#5b8def" }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
        {value.toFixed(step < 0.01 ? 3 : step < 1 ? 2 : 0)}
      </span>
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <span
        style={{
          fontSize: 10.5,
          fontWeight: 700,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "var(--fg-4, #7a7a88)",
        }}
      >
        {title}
      </span>
      {children}
    </div>
  );
}

export function LensControls({
  lens,
  onChange,
  filterResolution,
  onFilterResolutionChange,
  showBlur = true,
  blurDisabledNote,
}: LensControlsProps) {
  const set = (key: keyof LensParams, value: number | boolean | string) => {
    onChange({ ...lens, [key]: value });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <Section title="Geometry">
        <Field label="Width" value={lens.lensW ?? 90} min={20} max={160} step={1} onChange={(v) => set("lensW", v)} />
        <Field label="Height" value={lens.lensH ?? 60} min={20} max={120} step={1} onChange={(v) => set("lensH", v)} />
        <Field label="Radius" value={lens.borderRadius ?? 0} min={0} max={80} step={1} onChange={(v) => set("borderRadius", v)} />
      </Section>

      <Section title="Refraction">
        <Field
          label="Scale"
          value={lens.scaleX ?? 0}
          min={0}
          max={0.3}
          step={0.005}
          onChange={(v) => onChange({ ...lens, scaleX: v, scaleY: v })}
        />
        <Field label="Depth" value={lens.depth ?? 0} min={0} max={30} step={0.5} onChange={(v) => set("depth", v)} />
        <Field label="Curvature" value={lens.domeDepth ?? 0} min={0} max={60} step={1} onChange={(v) => set("domeDepth", v)} />
        <Field label="Splay" value={lens.splayAmount ?? 0} min={0} max={1} step={0.05} onChange={(v) => set("splayAmount", v)} />
        <Field label="Chroma" value={lens.chromaAmount ?? 0} min={0} max={1} step={0.05} onChange={(v) => set("chromaAmount", v)} />
        <Field
          label="Blur"
          value={lens.blurAmount ?? 0}
          min={0}
          max={24}
          step={0.5}
          disabled={!showBlur}
          onChange={(v) => set("blurAmount", v)}
        />
        {!showBlur && blurDisabledNote && (
          <span style={{ fontSize: 10.5, color: "#f5a623", lineHeight: 1.4 }}>
            {blurDisabledNote}
          </span>
        )}
      </Section>

      <Section title="Border">
        <label
          style={{
            display: "grid",
            gridTemplateColumns: "92px 1fr",
            gap: 10,
            alignItems: "center",
            fontSize: 12,
            color: "var(--fg-3)",
          }}
        >
          <span>Color</span>
          <input
            type="color"
            value={
              (lens.borderColor ?? "rgba(255, 255, 255, 0.45)").startsWith("#")
                ? (lens.borderColor ?? "#ffffff")
                : "#ffffff"
            }
            style={{
              width: "100%",
              height: 28,
              padding: 0,
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 6,
              background: "transparent",
              cursor: "pointer",
            }}
            onChange={(e) =>
              onChange({ ...lens, borderColor: e.target.value })
            }
          />
        </label>
        <Field
          label="Width"
          value={lens.borderWidth ?? 1}
          min={0}
          max={4}
          step={0.5}
          onChange={(v) => set("borderWidth", v)}
        />
        <Field
          label="Opacity"
          value={lens.borderOpacity ?? 1}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => set("borderOpacity", v)}
        />
      </Section>

      <Section title="Lighting">
        <Field label="Brightness" value={lens.brightness ?? 0} min={-0.3} max={0.3} step={0.01} onChange={(v) => set("brightness", v)} />
        <Field label="Glow" value={lens.glowStrength ?? 0} min={0} max={1} step={0.05} onChange={(v) => set("glowStrength", v)} />
        <Field label="Edge HL" value={lens.edgeStrength ?? 0} min={0} max={1} step={0.05} onChange={(v) => set("edgeStrength", v)} />
        <Field label="Edge W" value={lens.edgeWidth ?? 0} min={0} max={6} step={0.5} onChange={(v) => set("edgeWidth", v)} />
        <Field label="Specular" value={lens.specularStrength ?? 1} min={0} max={3} step={0.1} onChange={(v) => set("specularStrength", v)} />
        <Field label="Spec °" value={lens.specularRotation ?? 45} min={0} max={90} step={1} onChange={(v) => set("specularRotation", v)} />
      </Section>

      <Section title="Performance / Quality">
        <Field
          label="Map size"
          value={lens.mapSize ?? 256}
          min={64}
          max={512}
          step={64}
          onChange={(v) => set("mapSize", v)}
        />
        {onFilterResolutionChange && (
          <Field
            label="Render"
            value={filterResolution ?? 1}
            min={0.5}
            max={2}
            step={0.25}
            onChange={onFilterResolutionChange}
          />
        )}
        <span style={{ fontSize: 10.5, color: "var(--fg-4, #7a7a88)", lineHeight: 1.4 }}>
          Lower map size & render scale boost frame rate while dragging at the
          cost of sharpness.
        </span>
      </Section>
    </div>
  );
}
