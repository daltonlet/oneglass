'use client';
import { presetGroups, presets, type PresetName } from 'oneglass';
import { Glass } from 'oneglass/react';

/** One line each, for the gallery; `presets[name].description` has the long form. */
const blurbs: Record<PresetName, string> = {
  regular: 'Apple’s regular glass: frosted under a white veil, for anything with content on it.',
  regularDark: 'Regular glass, dark, whatever the page’s scheme.',
  clear: 'Apple’s clear glass: barely frosted, for over pictures and video.',
  clearDark: 'Clear glass, dark, whatever the page’s scheme.',
  field: 'The glass of Apple’s buttons and text fields, lit along its top and bottom.',
  fieldDark: 'Field glass, dark, whatever the page’s scheme.',
  liquid: 'Refraction you can see: a rolled rim under light frost. Turns dark with the page.',
  liquidDark: 'Liquid, dark, whatever the page’s scheme.',
  magnifier: 'Magnifies 1.1×, with a rim that hugs the edge.',
  aaveSwitch: 'A strong fold in a thin rim, with a corner glow.',
  aaveDome: 'A gentle dome with a bright hairline border.',
  studio: 'Content bends in before it arrives.',
  frosted: 'Heavy satin frost, lifted and saturated.',
  smoked: 'Dark tinted glass, for light text.',
  bubble: 'A soap bubble: outward bend, strong fringe.',
  crystal: 'Thick cut crystal: deep fold, wide dispersion.',
};

/**
 * Every preset, each over the same small backdrop so they compare side by side: Apple's system
 * glasses first, then OneGlass's own. Dark variants follow the page's theme, so they aren't shown.
 */
export function PresetGallery({ onOpen }: { onOpen: (name: PresetName) => void }) {
  return (
    <div className="preset-groups">
      {presetGroups.map((group) => (
        <div key={group.name} className="preset-group">
          <h3 className="preset-group-title">
            {group.name === 'apple' ? 'Apple’s glass' : 'OneGlass presets'}
            <span>
              {group.name === 'apple'
                ? 'As SwiftUI names them: variant="regular" or "clear"'
                : 'Looks beyond Apple’s, from the same engine'}
            </span>
          </h3>
          <div className="preset-grid">
            {group.presets.map((name) => (
              <Tile key={name} name={name} onOpen={onOpen} />
            ))}
            {group.name === 'oneglass' && <Own onOpen={onOpen} />}
          </div>
        </div>
      ))}
    </div>
  );
}

function Tile({ name, onOpen }: { name: PresetName; onOpen: (name: PresetName) => void }) {
  return (
    <button type="button" className="preset-tile" onClick={() => onOpen(name)}>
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
  );
}

/** No preset: a material of your own, tuned in the lab. */
function Own({ onOpen }: { onOpen: (name: PresetName) => void }) {
  return (
    <button type="button" className="preset-tile" onClick={() => onOpen('regular')}>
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
  );
}

const OWN = { bevel: 18, refraction: -16, blur: 3, tint: 0.3, tintColor: '#7aa7ff', dispersion: 2 };

/** The backdrop each preset is shown over: type, a color field and fine stripes. */
function Swatch() {
  return (
    <span className="swatch" aria-hidden="true">
      <span className="swatch-blob" />
      <span className="swatch-stripes" />
      <span className="swatch-word">Aa</span>
    </span>
  );
}
