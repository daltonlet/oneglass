import { createGlassEngine } from '../src/lib/liquid-glass/index';
import { bindNavigation, bindSlider, bindSwitch, thumbRest } from '../src/lib/liquid-glass/controls';
import { attachPrint } from './live-print';
import { dragLens, names } from './interaction';
const element = (id: string) => document.getElementById(id)!;
for (const container of document.querySelectorAll('.rows')) {
  for (const [i, name] of names.entries()) {
    const row = document.createElement('div');
    row.className = 'note-row';
    const index = document.createElement('span');
    index.className = 'note-number';
    index.textContent = String(i + 1).padStart(2, '0');
    const label = document.createElement('span');
    label.className = 'note-name';
    label.textContent = name;
    row.append(index, label);
    container.append(row);
  }
}
const engine = createGlassEngine({ worker: new URLSearchParams(location.search).get('worker') !== 'off' });
const doc = engine.createScene(),
  panel = engine.createScene({ root: element('scroller') });
const movable = doc.attachLens(element('free-lens'), { radius: 38 });
const fixed = doc.attachLens(element('fixed-lens'), { radius: 32 });
const scoped = panel.attachLens(element('panel-lens'), { radius: 34 });
const drag = dragLens(element('free-lens'), movable.invalidate);
const live = element('live-print') as HTMLCanvasElement;
let releasePrint = attachPrint(doc, live, false);
// Thumbs start as opaque white and clear into lenses as they lift.
const switchLens = doc.attachLens(element('switch-glass'), thumbRest);
const sliderLens = doc.attachLens(element('slider-glass'), thumbRest);
const toggle = bindSwitch(
  element('switch') as HTMLButtonElement,
  element('switch-glass').parentElement!,
  false,
  (playing) => {
    releasePrint();
    releasePrint = attachPrint(doc, live, playing);
  },
  { lens: switchLens },
);
const slider = bindSlider(
  element('range') as HTMLInputElement,
  element('slider-glass').parentElement!,
  (refraction) => {
    for (const lens of [movable, fixed, scoped]) lens.update({ refraction });
  },
  { lens: sliderLens },
);
const nav = bindNavigation(element('sections') as HTMLButtonElement, element('links'));
for (const id of ['nav-glass', 'menu-glass']) doc.attachLens(element(id), { radius: 15 });
let inspection = false;
element('inspect').onclick = () => {
  inspection = !inspection;
  element('inspect').setAttribute('aria-pressed', String(inspection));
  for (const lens of [movable, fixed, scoped]) lens.update({ inspection });
};
element('reset').onclick = drag.reset;
function stats() {
  const s = engine.stats();
  const message = s.backend + ' · ' + s.textMeasurements + ' text measurements · ' + s.presented + ' frames';
  if (element('status').textContent !== message) element('status').textContent = message;
}
const timer = setInterval(stats, 350);
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) {
    clearInterval(timer);
    drag.dispose();
    toggle.dispose();
    slider.dispose();
    nav.dispose();
    releasePrint();
    engine.dispose();
  }
});
