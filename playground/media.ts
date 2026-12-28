import { createGlassEngine, type GlassMaterial } from 'oneglass';

/*
 * What a page puts under glass besides its DOM, with nothing told to the engine. ?fixed: a background that
 * stays while the page scrolls over it.
 */
const query = new URLSearchParams(location.search);
const section = (id: string, inside: string) =>
  document.body.insertAdjacentHTML('beforeend', `<section id="${id}">${inside}<div class="card"></div></section>`);
const state = { hue: 0, running: true, dot: true };

if (query.has('fixed')) {
  document.body.insertAdjacentHTML('beforeend', '<div class="behind"><i></i></div>');
  for (let i = 0; i < 4; i++) {
    section(`clear${i}`, '<p>A page over a background that stays where it is</p>');
    document.querySelector(`#clear${i}`)!.classList.add('clear');
    section(`solid${i}`, '<p>One of its own color</p>');
    document.querySelector(`#solid${i}`)!.classList.add('solid');
  }
  if (query.has('grain')) document.body.insertAdjacentHTML('beforeend', '<div class="grain"></div>');
} else {
  // (The same server by another name is another origin, and it sends no CORS headers.)
  const elsewhere = `${location.protocol}//${location.hostname === 'localhost' ? '127.0.0.1' : 'localhost'}:${location.port}`;
  section(
    'video',
    '<video src="/media/glass-loop.mp4" poster="/media/glass-loop.jpg" muted autoplay loop playsinline></video><div class="over">Words over a background video</div><div class="over">And a card</div>',
  );
  section('paint', '<canvas width="1200" height="640"></canvas>');
  section('still', '<canvas width="1200" height="640"></canvas>');
  section('gl', '<canvas width="600" height="320"></canvas>');
  section('away', `<video src="${elsewhere}/media/glass-loop.mp4" muted autoplay loop playsinline></video>`);
  section('end', '');
  const canvas = (id: string) => document.querySelector<HTMLCanvasElement>(`#${id} canvas`)!;
  const paint = canvas('paint').getContext('2d')!,
    still = canvas('still').getContext('2d')!,
    gl = canvas('gl').getContext('webgl')!;
  still.fillStyle = '#4d7cff';
  still.fillRect(0, 0, 1200, 640);
  still.fillStyle = '#ffd38a';
  still.fillRect(500, 0, 200, 640);
  const frame = () => {
    requestAnimationFrame(frame);
    if (state.running) state.hue += 2;
    paint.fillStyle = '#10202c';
    paint.fillRect(0, 0, 1200, 640);
    paint.fillStyle = `hsl(${state.hue} 90% 50%)`;
    // (Something small, as particles are.)
    for (let i = 0; i < 60; i++) paint.fillRect((i * 97 + state.hue) % 1200, (i * 53) % 640, 6, 6);
    if (!state.running && state.hue !== 7) return;
    const t = state.hue / 40;
    gl.clearColor(0.5 + 0.5 * Math.sin(t), 0.5 + 0.5 * Math.sin(t + 2), 0.5 + 0.5 * Math.sin(t + 4), 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };
  frame();
}
const engine = createGlassEngine({ worker: query.get('worker') !== 'off' });
const scene = engine.createScene();
// Flat, so that the glass shows the page as the engine rebuilt it. ?glass for how it looks.
// prettier-ignore
const flat: GlassMaterial = {
  inspection: true, bevel: 0, refraction: 0, magnify: 1, dispersion: 0, blur: 0, lift: 0, gain: 1, curve: 0, saturation: 1, tint: 0, scheme: 'light',
};
const material: GlassMaterial = query.has('glass') ? { preset: 'clear', scheme: 'light', blur: 0 } : flat;
scene.attachLens(document.querySelector('.bar')!, material);
for (const card of document.querySelectorAll<HTMLElement>('.card')) scene.attachLens(card, material);
Object.assign(window, { __media: { engine, scene, state } });
