'use client';
import { useEffect, useRef, useState } from 'react';
import { createGlassEngine, presets, type Lens } from '@/lib/liquid-glass';
import { navbarPreset } from '../../../playground/publication.mjs';
import { attachTuner } from '../../../playground/tuner';
export function DocumentNavbar() {
  const host = useRef<HTMLElement>(null),
    lens = useRef<Lens | null>(null);
  const [inspection, setInspection] = useState(false);
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const preset = presets[query.get('preset') ?? ''] ? query.get('preset')! : navbarPreset;
    const navbarMaterial = { ...presets[preset].material, radius: 999 };
    const latency = query.has('latency') ? Number(query.get('latency')) : 0;
    const engine = createGlassEngine({
      worker: query.get('worker') !== 'off',
      scrollPrediction: query.get('prediction') !== 'off',
      scrollLatency: latency,
    });
    const attached = engine.createScene({ root: document.body }).attachLens(host.current!, navbarMaterial);
    lens.current = attached;
    const detachTuner =
      query.get('tuner') !== 'off' ? attachTuner(engine, attached, navbarMaterial, latency, preset) : undefined;
    return () => {
      detachTuner?.();
      lens.current = null;
      engine.dispose();
    };
  }, []);
  useEffect(() => {
    lens.current?.update({ inspection });
  }, [inspection]);
  return (
    <header id="navbar" ref={host} className="document-nav">
      <nav aria-label="Main navigation">
        <a className="nav-title" href="#document">
          <i aria-hidden="true" />
          <span>Glass studies</span>
        </a>
        <a href="#plates">Plates</a>
        <a href="#register">Register</a>
        <button
          id="alignment"
          type="button"
          aria-pressed={inspection}
          onClick={() => setInspection((v) => !v)}
        >
          Alignment view
        </button>
      </nav>
    </header>
  );
}
