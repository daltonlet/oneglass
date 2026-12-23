// Do the positions the glass draws between page frames reach the screen? A page to film at 240 fps.
//
// A dot runs up and down ten lamps, one lamp per 120 Hz tick. Even ticks fall on a page frame and
// light blue lamps; odd ticks fall halfway to the next and light orange ones. The dot turns around at
// the ends, so a lamp always has the same color. With page frames held at 60 (iOS Safari's default):
// - the page's own strip can only ever light blue lamps;
// - the glass is given every tick. If the screen shows them all, the dot steps one lamp at a time,
//   two video frames each at 240 fps, through both colors. If the screen runs at 60, it jumps two
//   lamps at a time. Count the steps, not the colors: timing wobble can mix both colors at 60.
// The glass is an ordinary fixed lens, with its optics off, over a scroller whose offset is the tick.
//
// `?pacer=off` starts without the hidden scroller that takes the display to 120 Hz (see
// `touchDisplayBoost`, which runs it around touches); touching the page still starts the engine's own.
import { createGlassEngine } from '../packages/oneglass/src/index';

const LAMPS = 10,
  ROW = 28;
const $ = (id: string) => document.getElementById(id)!;
const row = (lit: number) => {
  const el = document.createElement('div');
  el.className = 'row';
  for (let i = 0; i < LAMPS; i++) {
    const lamp = document.createElement('span');
    lamp.className = `lamp${i === lit ? ' on' : ''}${i % 2 ? ' between' : ''}`;
    lamp.style.left = `${i * 10}%`;
    lamp.textContent = String(i);
    el.append(lamp);
  }
  return el;
};

// The clock: ticks count from the latest page frame, half a frame each.
let frame = 0,
  frameAt = performance.now(),
  interval = 1000 / 60;
function tick() {
  // At 120 Hz page frames each frame is a tick, and both strips light both colors.
  if (interval < 12) return frame;
  // The engine reads about a millisecond before each half frame, and WebKit rounds times to one.
  const since = (performance.now() - frameAt) / (interval / 2);
  return frame * 2 + Math.max(0, Math.min(2, Math.floor(since + 0.35)));
}
/** Up and down the lamps, so a tick's parity is its lamp's. */
function lampAt(t: number) {
  const turn = 2 * (LAMPS - 1),
    at = t % turn;
  return at < LAMPS ? at : turn - at;
}

const strip = row(-1),
  lamps = [...strip.children];
$('page').append(strip);
let lit: Element | undefined;
const seen = { page: new Set<number>(), glass: new Set<number>() };
function onFrame(now: number) {
  const dt = now - frameAt;
  if (dt > 0) {
    if (dt >= 6 && dt <= 34) interval += (dt - interval) * 0.1;
    frame += Math.max(1, Math.round(dt / interval));
    frameAt = now;
  }
  lit?.classList.remove('on');
  const lamp = lampAt(interval < 12 ? frame : frame * 2);
  lit = lamps[lamp];
  lit.classList.add('on');
  seen.page.add(lamp);
  requestAnimationFrame(onFrame);
}
requestAnimationFrame(onFrame);

// Reading the scroller's offset first scrolls it to the tick, so the content is where the offset says.
const scroller = $('scroller'),
  native = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')!;
for (let i = 0; i < LAMPS; i++) $('ladder').append(row(i));
Object.defineProperty(scroller, 'scrollTop', {
  configurable: true,
  get: () => {
    const lamp = lampAt(tick());
    seen.glass.add(lamp);
    native.set!.call(scroller, lamp * ROW);
    return lamp * ROW;
  },
});

const engine = createGlassEngine();
engine.measureFrames(true);
engine.createScene({ root: scroller }).attachLens(
  $('glass'),
  // prettier-ignore
  {
    blur: 0, refraction: 0, dispersion: 0, magnify: 1, bevel: 1, radius: 0, tint: 0, saturation: 1, gain: 1,
    lift: 0, curve: 0, specular: 0, sheen: 0, glow: 0, rimLine: 0, innerShadow: 0,
  },
  { fixed: true, tone: false },
);
// The sampler sleeps when nothing moves; a wheel over the scroller wakes it.
setInterval(() => scroller.dispatchEvent(new WheelEvent('wheel')), 100);

const pacer = document.createElement('div');
pacer.setAttribute('aria-hidden', 'true');
pacer.style.cssText =
  'position:fixed;left:0;top:0;width:2px;height:2px;overflow:scroll;opacity:.01;pointer-events:none;' +
  'scrollbar-width:none;contain:strict;';
pacer.append(Object.assign(document.createElement('div'), { style: 'height:400px' }));
document.body.append(pacer);
let pacing = new URLSearchParams(location.search).get('pacer') !== 'off',
  down = false;
setInterval(() => {
  if (pacing) pacer.scrollTo({ top: (down = !down) ? 200 : 0, behavior: 'smooth' });
}, 250);
const label = () => ($('pacer').textContent = `Hidden scroller: ${pacing ? 'on' : 'off'}`);
$('pacer').addEventListener('click', () => ((pacing = !pacing), label()));
label();

let last = engine.stats().lenses[0],
  lastAt = performance.now();
setInterval(() => {
  const now = engine.stats().lenses[0],
    at = performance.now();
  if (now && last)
    $('readout').textContent =
      `page frames ${Math.round(1000 / interval)}/s\n` +
      `glass positions drawn ${Math.round(((now.positions - last.positions) * 1000) / (at - lastAt))}/s` +
      (interval < 12 ? '\nPage frames aren’t held at 60: turn Safari’s 60 fps flag on.' : '');
  last = now;
  lastAt = at;
}, 1000);

declare global {
  interface Window {
    __slowmo: { engine: typeof engine; seen: typeof seen };
  }
}
window.__slowmo = { engine, seen };
