// A landing page's usual decoration under a sticky glass header; see tests/landing_browser.py.
// ?blur=off leaves out the `blur(0px)` its logos were left with, ?promote=off repaints instead of
// drawing what moves as layers, ?worker=off draws the glass on the page.
import { createGlassEngine } from 'oneglass';

const flags = new URLSearchParams(location.search);
const logos = document.querySelector('.logos')!;
for (const name of ['Alder', 'Birch', 'Cedar', 'Elm', 'Hazel', 'Rowan']) {
  const cell = document.createElement('div');
  cell.textContent = name;
  // As Motion leaves an element whose entrance animated `filter`.
  if (flags.get('blur') !== 'off') cell.style.filter = 'blur(0px)';
  logos.append(cell);
}
const track = document.querySelector('.track')!;
for (let i = 0; i < 16; i++) {
  const quote = document.createElement('p');
  quote.textContent = `${(i % 8) + 1}. They shipped the thing we had been putting off for two years, and it has not needed a phone call since.`;
  track.append(quote);
}
const engine = createGlassEngine({ promote: flags.get('promote') !== 'off', worker: flags.get('worker') !== 'off' });
const scene = engine.createScene({ root: document });
scene.attachLens(document.querySelector<HTMLElement>('.pill')!, { preset: 'liquid', ambient: 1.5 });
Object.assign(window, { __landing: { engine, scene } });
