'use client';
import { useEffect, useState } from 'react';
import { isPresetName, presets, type GlassEngineOptions, type PresetName } from 'oneglass';
import { Glass, GlassProvider, useGlassEngine, type Lens } from 'oneglass/react';
import { navbarPreset } from '../../../../playground/publication.mjs';
import { attachTuner } from '../../../../playground/tuner';

interface Setup {
  options: GlassEngineOptions;
  preset: PresetName;
  latency: number;
  tuner: boolean;
}
/** Query flags for device checks: ?worker=off, ?prediction=off, ?latency=N, ?preset=name, ?tuner=off. */
function readSetup(): Setup {
  const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
  const latency = query.has('latency') ? Number(query.get('latency')) : 0;
  return {
    options: {
      worker: query.get('worker') !== 'off',
      scrollPrediction: query.get('prediction') !== 'off',
      scrollLatency: latency,
    },
    preset: [query.get('preset'), navbarPreset].find(isPresetName) ?? 'studio',
    latency,
    tuner: query.get('tuner') !== 'off',
  };
}

export function DocumentNavbar() {
  // Read in the browser only; the options never change the markup, so hydration matches.
  const [setup] = useState(readSetup);
  return (
    <GlassProvider {...setup.options}>
      <Navbar setup={setup} />
    </GlassProvider>
  );
}

function Navbar({ setup }: { setup: Setup }) {
  const [inspection, setInspection] = useState(false);
  const [material] = useState(() => ({ ...presets[setup.preset].material, radius: 999 }));
  const [lens, setLens] = useState<Lens | null>(null);
  const engine = useGlassEngine();
  useEffect(() => {
    if (!engine || !lens || !setup.tuner) return;
    return attachTuner(engine, lens, material, setup.latency, setup.preset);
  }, [engine, lens, material, setup]);
  return (
    <Glass
      as="header"
      id="navbar"
      className="document-nav"
      material={{ ...material, inspection }}
      lensRef={setLens}
    >
      <nav aria-label="Main navigation">
        <a className="nav-title" href="#document">
          <i aria-hidden="true" />
          <span>Glass studies</span>
        </a>
        <a href="#plates">Plates</a>
        <a href="#register">Register</a>
        <button id="alignment" type="button" aria-pressed={inspection} onClick={() => setInspection((v) => !v)}>
          Alignment view
        </button>
      </nav>
    </Glass>
  );
}
