// Images study: glass over a page dense with photos, modeled on a real site that was slow in
// WebKit. A sticky header with a glass pill, two endless rows of photos each with a blurred copy
// behind it, a static grid, and long copy. Flags for A/B: ?sticky=off (a fixed header instead),
// ?blur=off, ?anim=off, ?worker=off, ?promote=off (repaint under the glass instead of drawing the
// moving rows as layers of their own). `window.__images` has the engine and `run(seconds, speed)`,
// which scrolls by script (or, at speed 0, parks the rows under the glass) and reports frame
// pacing and the engine's counters. Once the glass is live, a readout shows how long it took
// (?startup=off hides it).
import { startupReadout } from './startup';
import { createGlassEngine } from 'oneglass';

const flags = new URLSearchParams(location.search);
if (flags.get('sticky') === 'off') document.body.classList.add('fixed-header');
if (flags.get('blur') === 'off') document.body.classList.add('no-blur');
if (flags.get('anim') === 'off') document.body.classList.add('no-anim');

// Photos: drawn here as JPEG blobs, so they're same-origin images of a realistic size.
async function photo(i: number) {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 400;
  const ctx = c.getContext('2d')!;
  const hue = (i * 47) % 360;
  const g = ctx.createLinearGradient(0, 0, 640, 400);
  g.addColorStop(0, `hsl(${hue} 70% 55%)`);
  g.addColorStop(1, `hsl(${(hue + 80) % 360} 60% 35%)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 640, 400);
  for (let k = 0; k < 14; k++) {
    ctx.fillStyle = `hsl(${(hue + k * 23) % 360} 80% ${40 + (k % 4) * 12}% / 0.8)`;
    ctx.beginPath();
    ctx.arc((k * 97 + i * 31) % 640, (k * 53 + i * 17) % 400, 20 + ((k * 13 + i) % 60), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgb(255 255 255 / 0.9)';
  ctx.font = '700 64px Georgia, serif';
  ctx.fillText(`No. ${i + 1}`, 32, 360);
  const blob = await new Promise<Blob>((done) => c.toBlob((b) => done(b!), 'image/jpeg', 0.82));
  return URL.createObjectURL(blob);
}
const urls = await Promise.all(Array.from({ length: 20 }, (_, i) => photo(i)));

// Two rows of 20 photos, each row repeated once so it can loop, each photo with a blurred copy.
const mosaic = document.getElementById('mosaic')!;
for (const side of ['left', 'right']) {
  const row = document.createElement('div');
  row.className = `row ${side}`;
  for (let copy = 0; copy < 2; copy++)
    for (let i = 0; i < 20; i++) {
      const tile = document.createElement('div');
      tile.className = 'tile';
      const src = urls[(i + (side === 'right' ? 7 : 0)) % 20];
      tile.innerHTML = `<img class="glow" alt="" src="${src}"><img alt="Photo ${i + 1}" src="${src}">`;
      row.append(tile);
    }
  mosaic.append(row);
}
const grid = document.getElementById('grid')!;
for (let i = 0; i < 24; i++) {
  const img = document.createElement('img');
  img.alt = `Photo ${i + 1}`;
  img.src = urls[i % 20];
  grid.append(img);
}
const words = 'Glass refracts whatever scrolls beneath it, photos included, in every browser.';
for (const id of ['copy', 'tail'])
  document.getElementById(id)!.innerHTML = Array.from({ length: 12 }, () => `<p>${words} ${words}</p>`).join('');
await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)));

const engine = createGlassEngine({ worker: flags.get('worker') !== 'off', promote: flags.get('promote') !== 'off' });
const scene = engine.createScene();
scene.attachLens(document.getElementById('pill')!, { preset: 'liquid', bevel: -30 });
if (flags.get('startup') !== 'off') startupReadout(engine);

/**
 * Scroll by script for `seconds` at `speed` px a frame, down then back; frame pacing and counters.
 * With `speed` 0 the page is parked with the photo rows under the glass, which is where a real
 * site lost most of its frames: the rows move under the bar on every frame.
 */
async function run(seconds = 6, speed = 6) {
  const max = document.documentElement.scrollHeight - innerHeight;
  const parked = speed === 0;
  if (parked) {
    const pill = document.getElementById('pill')!.getBoundingClientRect();
    window.scrollTo(0, scrollY + mosaic.getBoundingClientRect().top + 24 - pill.top);
    await new Promise((done) => setTimeout(done, 600));
  } else window.scrollTo(0, 0);
  const before = JSON.parse(JSON.stringify(engine.stats()));
  const dts: number[] = [];
  let last = performance.now(),
    y = scrollY,
    dir = 1;
  const t0 = last;
  await new Promise<void>((done) => {
    const tick = (now: number) => {
      dts.push(now - last);
      last = now;
      if (!parked) {
        y = Math.max(0, Math.min(max, y + speed * dir));
        if (y >= max) dir = -1;
        window.scrollTo(0, y);
      }
      if (now - t0 < seconds * 1000) requestAnimationFrame(tick);
      else done();
    };
    requestAnimationFrame(tick);
  });
  const after = engine.stats(),
    s = (performance.now() - t0) / 1000;
  const sorted = [...dts].sort((a, b) => a - b);
  const delta = (k: string) => +(((after as any)[k] ?? 0) - ((before as any)[k] ?? 0)).toFixed(1);
  return {
    fps: +(dts.length / s).toFixed(1),
    p50: +sorted[sorted.length >> 1].toFixed(1),
    p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1),
    longFrames: dts.filter((d) => d > 33).length,
    lens: after.attached,
    flowingMsPerS: +(delta('flowingMs') / s).toFixed(1),
    flowingRasterMsPerS: +(delta('flowingRasterMs') / s).toFixed(1),
    tileMsPerS: +(delta('rasterMs') / s).toFixed(1),
    readMsPerS: +(delta('readMs') / s).toFixed(1),
    movingFrames: delta('movingFrames'),
    rasterizations: delta('rasterizations'),
    uploadsMB: +(delta('uploadBytes') / 1e6).toFixed(0),
    animatedFrames: delta('animatedFrames'),
    layers: after.layers,
    layerChunks: delta('layerChunks'),
    layerMsPerS: +(delta('layerMs') / s).toFixed(1),
    demotions: after.demotions,
  };
}
Object.assign(window, { __images: { engine, scene, run, ready: true } });
