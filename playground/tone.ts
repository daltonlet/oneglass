// Tone study: glass that follows its backdrop's tone (`LensOptions.tone`, `onTone`). A fixed bar
// and a sticky lens travel over light and dark bands; a chip in each band is a flowing lens that
// should settle on the band's tone (`data-expect`); a swatch flips between white and black under
// its lens. Content over the glass switches color in CSS from `data-glass-tone`. Flags:
// ?worker=off, ?dist, ?tone=off (the same lenses without following the tone, to compare cost).
// ?scheme=backdrop makes the same lenses Apple's `regular` glass that turns light or dark with its
// backdrop, ink included, instead of only reporting the tone (`&page=dark` on a dark page).
// ?scheme=default is the same with no material at all: `regular`, which does so by itself.
// `window.__tone` has the engine, the lenses and `log`, every `onTone` call.
import { createGlassEngine, type BackdropTone, type GlassMaterial } from 'oneglass';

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

const bare = flags.get('scheme') === 'default',
  backdrop = bare || flags.get('scheme') === 'backdrop';
if (flags.get('page') === 'dark') document.documentElement.style.colorScheme = 'dark';
const glass: GlassMaterial = bare ? {} : backdrop ? { preset: 'regular', scheme: 'backdrop' } : { preset: 'clear' };
const options = (name: string) =>
  off ? {} : backdrop ? { onScheme: (dark: boolean) => log.push({ name, tone: dark ? 'dark' : 'light', luminance: NaN, at: performance.now() }) } : { onTone: follow(name) };
const bar = scene.attachLens(document.getElementById('bar')!, glass, options('bar'));
const sticky = scene.attachLens(document.getElementById('sticky')!, glass, options('sticky'));
const chips = [...document.querySelectorAll<HTMLElement>('.band .chip')].map((chip, i) =>
  scene.attachLens(chip, glass, options(`chip${i}`)),
);
const swatch = scene.attachLens(document.getElementById('swatch-chip')!, glass, options('swatch'));
document.getElementById('flip')!.addEventListener('click', () => {
  const el = document.getElementById('swatch')!;
  el.style.background = el.style.background === 'rgb(16, 18, 22)' ? '#fafafa' : '#101216';
});

Object.assign(window, { __tone: { engine, scene, bar, sticky, chips, swatch, log, ready: true } });
