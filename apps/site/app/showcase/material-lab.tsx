'use client';
import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react';
import {
  parameters,
  presetGroups,
  presets,
  resolveMaterial,
  type GlassMaterial,
  type ParameterSpec,
  type PresetName,
} from 'oneglass';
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

/** One parameter. Memoized: a drag re-renders the row it moves, not all of them. */
const Row = memo(function Row({
  spec,
  value,
  onChange,
}: {
  spec: ParameterSpec;
  value: number;
  onChange: (key: ParameterSpec['key'], value: number) => void;
}) {
  return (
    <div className="lab-row">
      <span aria-hidden="true">{spec.label}</span>
      <GlassSlider
        label={spec.label}
        className="lab-slider"
        min={spec.min}
        max={spec.max}
        step={spec.step}
        value={value}
        onChange={(next) => onChange(spec.key, next)}
      />
      <output>
        {+value.toFixed(2)}
        {spec.unit === '°' ? '°' : ''}
      </output>
    </div>
  );
});

/** The code sample, rendered after the lens and the slider when a drag changes it every frame. */
const Sample = memo(function Sample({ preset, material }: { preset: PresetName; material: GlassMaterial }) {
  return <Code>{snippet(preset, material)}</Code>;
});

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
  // What the glass makes of it: a blur of your own, for one, leaves out Apple's sharp second layer.
  const shown = useMemo(() => resolveMaterial({ preset, ...material }, { dark: false }), [preset, material]);
  const value = (p: ParameterSpec) => shown[p.key] as number;
  const { width, height } = shapes[shape];
  const sampled = useDeferredValue(material);
  const change = useCallback(
    (key: ParameterSpec['key'], next: number) => setOverrides((m) => ({ ...m, [key]: next })),
    [],
  );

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
                  <Row key={p.key} spec={p} value={value(p)} onChange={change} />
                ))}
            </details>
          ))}
        </div>
        <Sample preset={preset} material={sampled} />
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
