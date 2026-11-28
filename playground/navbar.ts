import { createGlassEngine, presets } from '../src/lib/liquid-glass/index';
import { navbarPreset } from './publication.mjs';
import { attachTuner } from './tuner';
const query = new URLSearchParams(location.search);
const preset = presets[query.get('preset') ?? ''] ? query.get('preset')! : navbarPreset;
const navbarMaterial = { ...presets[preset].material, radius: 999 };
const latency = query.has('latency') ? Number(query.get('latency')) : 0;
export const engine = createGlassEngine({
  worker: query.get('worker') !== 'off',
  scrollPrediction: query.get('prediction') !== 'off',
  scrollLatency: latency,
});
const scene = engine.createScene({ root: document.body });
export const lens = scene.attachLens(document.getElementById('navbar')!, navbarMaterial);
if (query.get('tuner') !== 'off') attachTuner(engine, lens, navbarMaterial, latency, preset);
const toggle = document.getElementById('alignment')!;
toggle.onclick = () => {
  const inspection = toggle.getAttribute('aria-pressed') !== 'true';
  toggle.setAttribute('aria-pressed', String(inspection));
  lens.update({ inspection });
};
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) engine.dispose();
});
