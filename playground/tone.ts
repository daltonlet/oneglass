// Tone study: glass that follows its backdrop's tone (`LensOptions.tone`, `onTone`). A fixed bar
// and a sticky lens travel over light and dark bands; a chip in each band is a flowing lens that
// should settle on the band's tone (`data-expect`); a swatch flips between white and black under
// its lens. Content over the glass switches color in CSS from `data-glass-tone`. Flags:
// ?worker=off, ?dist, ?tone=off (the same lenses without following the tone, to compare cost).
// `window.__tone` has the engine, the lenses and `log`, every `onTone` call.
import { createGlassEngine, type BackdropTone } from 'oneglass';

const flags = new URLSearchParams(location.search);
const engine = createGlassEngine({ worker: flags.get('worker') !== 'off' });
const scene = engine.createScene();
const log: { name: string; tone: string; luminance: number; at: number }[] = [];
const readout = document.getElementById('log')!;
const off = flags.get('tone') === 'off';
const follow = (name: string) => (tone: BackdropTone) => {
  log.push({ name, ...tone, at: performance.now() });
  readout.textContent = `${name}: ${tone.tone} (${tone.luminance.toFixed(3)})`;
  if (name === 'bar') document.getElementById('bar-tone')!.textContent = tone.tone;
};

const options = (name: string) => (off ? {} : { onTone: follow(name) });
const bar = scene.attachLens(document.getElementById('bar')!, { preset: 'clear' }, options('bar'));
const sticky = scene.attachLens(document.getElementById('sticky')!, { preset: 'clear' }, options('sticky'));
const chips = [...document.querySelectorAll<HTMLElement>('.band .chip')].map((chip, i) =>
  scene.attachLens(chip, { preset: 'clear' }, options(`chip${i}`)),
);
const swatch = scene.attachLens(document.getElementById('swatch-chip')!, { preset: 'clear' }, options('swatch'));
document.getElementById('flip')!.addEventListener('click', () => {
  const el = document.getElementById('swatch')!;
  el.style.background = el.style.background === 'rgb(16, 18, 22)' ? '#fafafa' : '#101216';
});

Object.assign(window, { __tone: { engine, scene, bar, sticky, chips, swatch, log, ready: true } });
