'use client';
import { useCallback, useEffect, useState } from 'react';
import { presets, type GlassMaterial } from 'oneglass';
import { GlassPopover, GlassSlider } from 'oneglass/react';
import { Segmented } from './material-lab';

const choices = [
  ['liquid', 'Liquid'],
  ['regular', 'Regular'],
  ['clear', 'Clear'],
  ['frosted', 'Frosted'],
  ['crystal', 'Crystal'],
] as const;
type BarPreset = (typeof choices)[number][0];

/** The glass of the page's fixed bars: a preset, and three of its parameters. */
export interface BarGlass {
  preset: BarPreset;
  blur: number;
  refraction: number;
  dispersion: number;
}
const from = (preset: BarPreset): BarGlass => {
  const m: GlassMaterial = presets[preset].material;
  return { preset, blur: m.blur ?? 0, refraction: m.refraction ?? 0, dispersion: m.dispersion ?? 0 };
};
const KEY = 'oneglass-showcase-bars';

/** The bars' glass, remembered across visits like the theme. */
export function useBarGlass() {
  const [glass, setGlass] = useState<BarGlass>(() => from('liquid'));
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as BarGlass | null;
      if (saved && choices.some(([key]) => key === saved.preset)) setGlass({ ...from(saved.preset), ...saved });
    } catch {}
  }, []);
  const set = useCallback((next: BarGlass) => {
    setGlass(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  }, []);
  // Only what differs from the preset: left alone, a preset sizes its own rim and keeps its own frost.
  const { preset } = glass,
    own = from(preset);
  const material: GlassMaterial = {};
  for (const key of ['blur', 'refraction', 'dispersion'] as const)
    if (glass[key] !== own[key]) material[key] = glass[key];
  return { glass, set, preset, material };
}

/**
 * A button for the navbar that opens the bar settings: the glass of the navbar and the tab bar.
 */
export function BarSettings({ glass, onChange }: { glass: BarGlass; onChange: (next: BarGlass) => void }) {
  const row = (key: 'blur' | 'refraction' | 'dispersion', label: string, min: number, max: number, step: number) => (
    <div className="bar-setting">
      <span>
        {label} <output>{+glass[key].toFixed(1)}</output>
      </span>
      <GlassSlider
        label={label}
        className="bar-slider"
        min={min}
        max={max}
        step={step}
        value={glass[key]}
        onChange={(value) => onChange({ ...glass, [key]: value })}
      />
    </div>
  );
  return (
    <GlassPopover
      aria-label="Bar glass"
      align="end"
      className="bar-settings"
      trigger={
        <button type="button" className="bar-settings-button" aria-label="Bar glass settings">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7.5h8.5M16.5 7.5H20M4 16.5h3.5M11.5 16.5H20M14.5 5v5M9.5 14v5" />
          </svg>
        </button>
      }
    >
      <div className="bar-settings-head">
        <b>Bar glass</b>
        <button type="button" className="button-quiet" onClick={() => onChange(from(glass.preset))}>
          Reset
        </button>
      </div>
      <p>The navbar and the tab bar, live.</p>
      <Segmented
        label="Bar preset"
        options={choices.map(([key, text]) => [key, text])}
        value={glass.preset}
        onChange={(preset) => onChange(from(preset))}
      />
      {row('blur', 'Blur', 0, 20, 0.5)}
      {row('refraction', 'Refraction', -40, 20, 1)}
      {row('dispersion', 'Color fringe', 0, 8, 0.1)}
    </GlassPopover>
  );
}
