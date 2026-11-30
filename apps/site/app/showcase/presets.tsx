'use client';
import { presetNames, presets, type PresetName } from 'oneglass';
import { Glass } from 'oneglass/react';

/** One line each, for the gallery; `presets[name].description` has the long form. */
const blurbs: Record<PresetName, string> = {
  liquid: 'iOS glass. Milky and legible over anything; turns dark with the page.',
  liquidDark: 'iOS glass, dark, whatever the page’s scheme.',
  clear: 'No frost, no tint: a light rolled rim.',
  magnifier: 'Magnifies 1.1×, with a rim that hugs the edge.',
  aaveSwitch: 'A strong fold in a thin rim, with a corner glow.',
  aaveDome: 'A gentle dome with a bright hairline border.',
  studio: 'Content bends in before it arrives.',
  frosted: 'Heavy satin frost, lifted and saturated.',
  smoked: 'Dark tinted glass, for light text.',
  bubble: 'A soap bubble: outward bend, strong fringe.',
  crystal: 'Thick cut crystal: deep fold, wide dispersion.',
};

/** Every preset, each over the same small backdrop so they compare side by side. */
export function PresetGallery({ onOpen }: { onOpen: (name: PresetName) => void }) {
  return (
    <div className="preset-grid">
      {presetNames.map((name) => (
        <button key={name} type="button" className="preset-tile" onClick={() => onOpen(name)}>
          <span className="preset-frame">
            <Swatch />
            <Glass as="span" className="preset-lens" preset={name} />
          </span>
          <span className="preset-meta">
            <b>{presets[name].label}</b>
            <code>{name}</code>
          </span>
          <span className="preset-blurb">{blurbs[name]}</span>
        </button>
      ))}
      {/* No preset: a material of your own, tuned in the lab. */}
      <button type="button" className="preset-tile" onClick={() => onOpen('clear')}>
        <span className="preset-frame">
          <Swatch />
          <Glass as="span" className="preset-lens" material={OWN} />
        </span>
        <span className="preset-meta">
          <b>Your own</b>
          <code>material</code>
        </span>
        <span className="preset-blurb">Any mix of parameters. Open the lab to build one.</span>
      </button>
    </div>
  );
}

const OWN = { bevel: 18, refraction: -16, blur: 3, tint: 0.3, tintColor: '#7aa7ff', dispersion: 2 };

/** The backdrop each preset is shown over: type, a colour field and fine stripes. */
function Swatch() {
  return (
    <span className="swatch" aria-hidden="true">
      <span className="swatch-blob" />
      <span className="swatch-stripes" />
      <span className="swatch-word">Aa</span>
    </span>
  );
}
