'use client';
import { useMemo, useState } from 'react';
import { parameters, presetGroups, presets, type GlassMaterial, type ParameterSpec, type PresetName } from 'oneglass';
import { Glass, GlassSlider } from 'oneglass/react';
import { Art, type ArtKind } from './art';
import { Code } from './code';

const groups = ['Shape', 'Refraction', 'Frost', 'Tone', 'Light'] as const;
const shapes = {
  circle: { label: 'Circle', width: 240, height: 240, material: { radius: 120, bevel: 34, refraction: -26 } },
  pill: { label: 'Pill', width: 340, height: 96, material: { radius: 48, bevel: 22, refraction: -18 } },
  card: { label: 'Card', width: 320, height: 200, material: { radius: 32, bevel: 26, refraction: -20 } },
} satisfies Record<string, { label: string; width: number; height: number; material: GlassMaterial }>;
type Shape = keyof typeof shapes;
const backdrops: { kind: ArtKind; label: string }[] = [
  { kind: 'type', label: 'Type' },
  { kind: 'stripes', label: 'Stripes' },
  { kind: 'aurora', label: 'Color' },
];

/** The JSX for the current lens: the preset, and only the parameters that differ from it. */
function snippet(preset: PresetName, material: GlassMaterial) {
  const base: GlassMaterial = presets[preset].material;
  const changed = parameters.filter(
    (p) => material[p.key] !== undefined && material[p.key] !== (base[p.key] ?? p.default),
  );
  const props = changed.map((p) => `${p.key}: ${material[p.key]}`).join(', ');
  // Apple's two glasses read best by their SwiftUI name.
  const named = preset === 'regular' || preset === 'clear' ? `variant="${preset}"` : `preset="${preset}"`;
  return `<Glass\n  ${named}${props ? `\n  material={{ ${props} }}` : ''}\n/>`;
}

/**
 * Every `GlassMaterial` parameter as a slider, generated from the exported `parameters` table, on
 * a lens over a choice of backdrops. The code under the panel is the JSX for what you see.
 */
export function MaterialLab({ preset, onPreset }: { preset: PresetName; onPreset: (preset: PresetName) => void }) {
  const [shape, setShape] = useState<Shape>('circle');
  const [backdrop, setBackdrop] = useState<ArtKind>('type');
  const [overrides, setOverrides] = useState<GlassMaterial>({});
  const [inspection, setInspection] = useState(false);
  const material = useMemo(() => ({ ...shapes[shape].material, ...overrides }), [shape, overrides]);
  const shown = useMemo<GlassMaterial>(() => ({ ...presets[preset].material, ...material }), [preset, material]);
  const value = (p: ParameterSpec) => (shown[p.key] as number | undefined) ?? p.default;
  const { width, height } = shapes[shape];

  return (
    <div className="lab">
      <div className="lab-stage">
        <Art kind={backdrop} word="Light" />
        <Glass
          className="lab-lens"
          style={{ width, height }}
          preset={preset}
          material={{ ...material, inspection }}
          // Quick enough to follow a slider, smooth enough to morph between presets and shapes.
          transition={{ response: 0.18 }}
          drag
          tabIndex={0}
          aria-label="Lens. Drag it, or use the arrow keys."
        />
        <Glass className="lab-stage-bar" preset="liquid">
          <Segmented
            label="Backdrop"
            options={backdrops.map((b) => [b.kind, b.label])}
            value={backdrop}
            onChange={setBackdrop}
          />
          <Segmented
            label="Shape"
            options={(Object.keys(shapes) as Shape[]).map((key) => [key, shapes[key].label])}
            value={shape}
            onChange={(next) => {
              setShape(next);
              setOverrides({});
            }}
          />
        </Glass>
      </div>

      <div className="lab-panel">
        <div className="lab-panel-head">
          <label className="field">
            <span>Preset</span>
            <select value={preset} onChange={(e) => (onPreset(e.target.value as PresetName), setOverrides({}))}>
              {presetGroups.map((group) => (
                <optgroup key={group.name} label={group.label}>
                  {group.presets.map((name) => (
                    <option key={name} value={name}>
                      {presets[name].label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={inspection} onChange={(e) => setInspection(e.target.checked)} />
            Inspection
          </label>
          <button type="button" className="button-quiet" onClick={() => setOverrides({})}>
            Reset
          </button>
        </div>
        <p className="lab-note">{presets[preset].description}</p>
        <div className="lab-groups">
          {groups.map((group) => (
            <details key={group} open={group === 'Shape' || group === 'Refraction'}>
              <summary>{group}</summary>
              {parameters
                .filter((p) => p.group === group)
                .map((p) => (
                  <div key={p.key} className="lab-row">
                    <span aria-hidden="true">{p.label}</span>
                    <GlassSlider
                      label={p.label}
                      className="lab-slider"
                      min={p.min}
                      max={p.max}
                      step={p.step}
                      value={value(p)}
                      onChange={(next) => setOverrides((m) => ({ ...m, [p.key]: next }))}
                    />
                    <output>
                      {+value(p).toFixed(2)}
                      {p.unit === '°' ? '°' : ''}
                    </output>
                  </div>
                ))}
            </details>
          ))}
        </div>
        <Code>{snippet(preset, material)}</Code>
      </div>
    </div>
  );
}

/** A small segmented control. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [T, string][];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} type="button" role="radio" aria-checked={value === key} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  );
}
