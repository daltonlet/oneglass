// Static fixture markup shared by the vanilla and server-rendered React pages.
export const names = [
  'Prism',
  'Aperture',
  'Parallax',
  'Focus',
  'Transmission',
  'Reflection',
  'Diffusion',
  'Spectrum',
  'Refraction',
  'Light field',
  'Projection',
  'Caustic',
];
/** The fixtures start from a named preset; a radius above half the height makes a pill. */
export const navbarPreset = 'studio';

const cards = [
  ['Index of refraction', 'Crown glass bends light by a factor of about 1.52. The bevel decides where that bend is concentrated.', 'card-sunrise'],
  ['Chromatic dispersion', 'Shorter wavelengths bend further. At the rim, red and blue separate by a fraction of a pixel.', 'card-lagoon'],
  ['Frosted transmission', 'A small disc blur softens fine type without losing the shapes that make the motion legible.', 'card-orchid'],
];
const swatches = ['#ff5f45', '#ffb340', '#ffe45c', '#5fd38d', '#38b6ff', '#5b5bff', '#c85bff', '#192d35'];

/** @param {string} studiesHref */
export function publication(studiesHref) {
  const rows = names
    .map(
      (name, i) =>
        `<div class="register-row"><span>${String(i + 1).padStart(2, '0')}</span><h3>${name}</h3><i aria-hidden="true"></i></div>`,
    )
    .join('');
  const cardMarkup = cards
    .map(
      ([title, body, tone], i) =>
        `<article class="study-card"><div class="card-art ${tone}" aria-hidden="true"><b>${String(i + 1).padStart(2, '0')}</b></div><h3>${title}</h3><p>${body}</p><a href="#register">Read the note →</a></article>`,
    )
    .join('');
  const swatchMarkup = swatches.map((c) => `<span style="background-color:${c}"></span>`).join('');
  return `<section class="publication-intro">
      <p class="kicker"><span class="chip chip-coral">Field notes</span><span class="chip chip-sky">WebGL&nbsp;2</span><span class="chip chip-lime">Worker rendered</span></p>
      <h1>Light in <em>transit</em><span>.</span></h1>
      <p class="lede">Scroll the page underneath the glass pill. Type, rules, and colour fields bend into its rim before they reach it. Use alignment view to compare the reconstructed page with the original.</p>
    </section>
    <section class="spectrum" aria-label="Spectrum field"><div class="spectrum-bars" aria-hidden="true"></div><h2>Every vertical edge bends at the rim.</h2></section>
    <section id="plates" aria-label="Registration plates">
      <figure class="optical-plate indigo"><div class="plate-rules" aria-hidden="true"></div><figcaption>Refraction</figcaption></figure>
      <div class="plate-caption"><span>Plate 01</span><span>Horizontal ruled field</span></div>
      <figure class="optical-plate dusk"><div class="plate-sun" aria-hidden="true"></div><div class="plate-grid" aria-hidden="true"></div><figcaption>Horizon</figcaption></figure>
      <div class="plate-caption"><span>Plate 02</span><span>Linear and radial gradients</span></div>
    </section>
    <section class="studies" aria-label="Studies"><h2>Three properties of glass</h2><div class="card-grid">${cardMarkup}</div></section>
    <section class="essay">
      <h2>Why a fixed bar is hard</h2>
      <p>The compositor scrolls the page on its own thread. JavaScript learns the new offset a little later, and a canvas frame drawn from that offset reaches the screen later still. A glass surface that samples the page has to close that gap, or the print underneath appears to <a href="#plates">swim</a> against the page around it.</p>
      <blockquote>The trick is not to draw faster. It is to keep everything off the path between a scroll reading and a frame.</blockquote>
      <p>This renderer keeps a ring of document tiles resident on the GPU. Ordinary scrolling sends four numbers to a worker, which draws straight into the visible canvas. Tiles are painted ahead of the direction of travel, one at a time, between scroll readings.</p>
      <pre class="code"><code>const engine = createGlassEngine();
const scene = engine.createScene({ root: document.body });
scene.attachLens(navbar, { radius: 999, refraction: 20 });</code></pre>
      <p>Prediction extends the newest reading by the measured velocity over the presentation delay. It resets on reversal, eases out when the page settles, and never leads past either end of the document.</p>
    </section>
    <section class="swatches" aria-label="Colour swatches">${swatchMarkup}</section>
    <section id="register" class="print-register"><h2>Type register</h2>${rows}</section>
    <footer><a href="${studiesHref}">Lens and control studies ↗</a><span>Glass studies · Document navbar</span></footer>`;
}
