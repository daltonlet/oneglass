import { touchDisplayBoost } from '../packages/oneglass/src/motion';
import { scrollSampler } from '../packages/oneglass/src/scroll-sampler';
import { copyLegacy } from './meter';

/**
 * Scroll read probe: how often the page's script sees a new scroll position while the page
 * scrolls, with the same reader the glass uses (two phase-locked reads per frame plus an
 * animation-frame loop). `?mode=element` scrolls a full-screen element instead of the document,
 * the case Rida measured at 120 distinct reads a second; `?boost=off` drops the touch display
 * boost. No glass on this page, so its own frame cost is negligible.
 */
const query = new URLSearchParams(location.search);
const mode = query.get('mode') === 'element' ? 'element' : 'document';
const boost = query.get('boost') !== 'off';

const scroller = mode === 'element' ? document.body.appendChild(document.createElement('div')) : null;
if (scroller) scroller.id = 'scroller';
const host = scroller ?? document.body;
const hues = [14, 40, 200, 260, 320, 160];
for (let i = 0; i < 160; i++) {
  const block = document.createElement('section');
  block.className = 'probe-block';
  block.innerHTML = `<strong>Block ${i + 1}</strong><div>Scroll up and down with flicks, slow drags, and reversals.</div><b style="background:linear-gradient(135deg,hsl(${hues[i % 6]} 80% 60%),hsl(${(hues[i % 6] + 40) % 360} 80% 45%))"></b>`;
  host.append(block);
}
if (boost) touchDisplayBoost();

const read = () => (scroller ? scroller.scrollTop : window.scrollY);
let latest = read(),
  reads = 0,
  changes = 0;
const sampler = scrollSampler(() => {
  reads++;
  const value = read();
  if (value === latest) return false;
  latest = value;
  changes++;
  return true;
});
const target: EventTarget = scroller ?? window;
target.addEventListener('scroll', () => sampler.wake(), { passive: true });
for (const type of ['touchstart', 'touchmove', 'wheel'])
  window.addEventListener(type, () => sampler.wake(), { passive: true });

// Touch input while the page scrolls natively: how often a passive touchmove brings a new finger
// position. While a finger is down iOS moves the page with it, so a fresh touchmove could stand
// in for a stale scroll read during drags.
let fingers = 0,
  touchMoves = 0,
  fingerY = NaN,
  fingerFresh = false;
const touches = (event: TouchEvent) => (fingers = event.touches.length);
window.addEventListener('touchstart', touches, { passive: true });
window.addEventListener('touchend', touches, { passive: true });
window.addEventListener('touchcancel', touches, { passive: true });
window.addEventListener(
  'touchmove',
  (event) => {
    touchMoves++;
    const y = event.touches[0]?.clientY;
    if (y !== undefined && y !== fingerY) {
      fingerY = y;
      fingerFresh = true;
    }
  },
  { passive: true },
);

// Per display frame while scrolling: did the reader have a new position since the last frame?
type Counts = {
  frames: number;
  fresh: number;
  stale: number;
  subPixel: number;
  throttled: number;
  dropped: number;
  ms: number;
  changes: number;
  reads: number;
  fractional: boolean;
  dragFrames: number;
  dragMs: number;
  dragFresh: number;
  dragStale: number;
  fingerFresh: number;
  touchMoves: number;
  momentumFresh: number;
  momentumStale: number;
};
const zero = (): Counts => ({
  frames: 0,
  fresh: 0,
  stale: 0,
  subPixel: 0,
  throttled: 0,
  dropped: 0,
  ms: 0,
  changes: 0,
  reads: 0,
  fractional: false,
  dragFrames: 0,
  dragMs: 0,
  dragFresh: 0,
  dragStale: 0,
  fingerFresh: 0,
  touchMoves: 0,
  momentumFresh: 0,
  momentumStale: 0,
});
let counts = zero();
let previous = 0,
  frameValue = latest,
  movedAt = -1e9,
  held = 0,
  heldDown = 0,
  changesAt = 0,
  readsAt = 0;
const recent: number[] = [];
let interval = 1000 / 60;
const tick = (now: number) => {
  const value = latest;
  const moved = value !== frameValue;
  if (previous) {
    const dt = now - previous;
    recent.push(dt);
    if (recent.length > 64) recent.shift();
    const sorted = [...recent].sort((a, b) => a - b);
    interval = Math.max(1000 / 125, sorted[sorted.length >> 1]);
    if (moved || now - movedAt < 150) {
      counts.frames++;
      counts.ms += dt;
      if (dt > interval * 1.5) counts.dropped += Math.round(dt / interval) - 1;
      const down = fingers > 0;
      if (down) {
        counts.dragFrames++;
        counts.dragMs += dt;
        if (fingerFresh) counts.fingerFresh++;
      }
      if (moved) {
        counts.fresh++;
        if (down) counts.dragFresh++;
        else counts.momentumFresh++;
        // Stale only as far as the page had a device pixel to move in each held frame.
        const pixels = Math.floor(Math.abs(value - frameValue) * devicePixelRatio + 1e-6);
        const missed = held && held <= 12 ? Math.max(0, Math.min(held + 1, pixels) - 1) : 0;
        if (missed) {
          const down = Math.round((heldDown * missed) / held);
          counts.stale += missed;
          counts.dragStale += down;
          counts.momentumStale += missed - down;
          if (Math.abs(value - frameValue) / (held + 1) < 1.5) counts.subPixel += missed;
          else counts.throttled += missed;
        }
        held = heldDown = 0;
        if (value % 1) counts.fractional = true;
      } else {
        held++;
        if (down) heldDown++;
      }
    } else held = heldDown = 0;
  }
  if (moved) {
    movedAt = now;
    frameValue = value;
  }
  fingerFresh = false;
  counts.touchMoves += touchMoves;
  touchMoves = 0;
  counts.changes += changes - changesAt;
  counts.reads += reads - readsAt;
  changesAt = changes;
  readsAt = reads;
  previous = now;
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);

const panel = document.getElementById('panel')!;
const buttons = document.createElement('div');
const text = document.createElement('div');
panel.append(buttons, text);
const button = (label: string, action: () => void) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
  b.addEventListener('click', action);
  buttons.append(b);
  return b;
};
const percent = (part: number, whole: number) => (whole ? `${Math.round((100 * part) / whole)}%` : '–');
function report() {
  const c = counts,
    seconds = c.ms / 1000,
    vv = window.visualViewport;
  return [
    `Scroll read probe · ${new Date().toISOString()}`,
    `page ${location.pathname}${location.search}`,
    `agent ${navigator.userAgent}`,
    `screen ${screen.width}×${screen.height} @${devicePixelRatio}x · viewport ${innerWidth}×${innerHeight}` +
      (vv ? ` · visual ${Math.round(vv.width)}×${vv.height.toFixed(1)} · scale ${vv.scale.toFixed(2)}` : ''),
    '',
    `mode ${mode} · boost ${boost ? 'on' : 'off'} · display ${Math.round(1000 / interval)} Hz`,
    `scrolling ${seconds.toFixed(1)} s · ${c.frames} frames · page frames dropped ${percent(c.dropped, c.frames + c.dropped)}`,
    `fresh position on ${percent(c.fresh, c.fresh + c.stale)} of frames (${c.fresh} fresh, ${c.stale} stale)`,
    `stale: ${c.subPixel} sub-pixel (rounding) · ${c.throttled} throttled`,
    `finger down ${(c.dragMs / 1000).toFixed(1)} s: scroll fresh on ${percent(c.dragFresh, c.dragFresh + c.dragStale)} of frames · new touchmove position on ${percent(c.fingerFresh, c.dragFrames)} · touchmove ${c.dragMs ? Math.round(c.touchMoves / (c.dragMs / 1000)) : 0}/s`,
    `momentum: scroll fresh on ${percent(c.momentumFresh, c.momentumFresh + c.momentumStale)} of frames`,
    `distinct positions ${seconds ? Math.round(c.changes / seconds) : 0}/s · reads ${seconds ? Math.round(c.reads / seconds) : 0}/s · position ${c.fractional ? 'fractional' : 'whole pixels only'}`,
  ].join('\n');
}
button(`Switch to ${mode === 'element' ? 'document' : 'element'}`, () => {
  query.set('mode', mode === 'element' ? 'document' : 'element');
  location.search = query.toString();
});
button('Reset', () => (counts = zero()));
const copy = button('Copy', () => {
  const ok = copyLegacy(report());
  copy.textContent = ok ? 'Copied' : 'Copy failed';
  setTimeout(() => (copy.textContent = 'Copy'), 1500);
});
setInterval(() => (text.textContent = report().split('\n').slice(5).join('\n')), 250);
