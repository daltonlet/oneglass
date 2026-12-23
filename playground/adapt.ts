// Glass that adapts, for looking at and for tests/adapt_browser.py: clear glass keeping its label
// readable over plain, bright, dark and busy backdrops; small glass side by side taking one side
// together; and color beside the glass lighting its rim. `?aid=off` leaves the clear glass alone
// (`scheme: 'auto'`), `?ambient=0` the rim, to compare.
import { createGlassEngine, type GlassMaterial, type Lens } from 'oneglass';

const query = new URLSearchParams(location.search);
const engine = createGlassEngine({ worker: query.get('worker') !== 'off' });
const scene = engine.createScene({ root: document.body });
const text =
  'The quick brown fox jumps over the lazy dog while the glass scrolls over running text, again and again. '.repeat(4);
const lenses: Record<string, Lens> = {};
const el = (parent: Element, className: string, content = '') => {
  const node = document.createElement('div');
  node.className = className;
  node.textContent = content;
  parent.append(node);
  return node;
};
const attach = (name: string, host: HTMLElement, material: GlassMaterial) => {
  host.dataset.name = name;
  lenses[name] = scene.attachLens(host, material);
};

for (const scheme of ['light', 'dark']) {
  const section = document.body.appendChild(document.createElement('section'));
  section.className = scheme;
  section.append(Object.assign(document.createElement('h2'), { textContent: `Clear glass, ${scheme} page` }));
  const cells = el(section, 'cells');
  for (const kind of ['white', 'black', 'gray', 'photo', 'night', 'white text', 'black text', 'photo text']) {
    const cell = el(cells, `cell ${kind.split(' ')[0]}`, kind.endsWith('text') ? text : '');
    attach(`${scheme} ${kind}`, el(cell, 'lens', 'Readable'), {
      preset: 'clear',
      scheme: query.get('aid') === 'off' ? 'auto' : undefined,
    });
  }
}

// Three pills 12 px apart across a hard edge, black under the first; and three 60 px apart.
const rows = document.body.appendChild(document.createElement('section'));
rows.className = 'light';
for (const [name, gap] of [
  ['near', 12],
  ['apart', 60],
] as const) {
  const row = el(rows, 'row split');
  row.style.width = '640px';
  row.style.gap = `${gap}px`;
  for (const i of [0, 1, 2]) attach(`${name} ${i}`, el(row, 'pill', `Pill ${i + 1}`), {});
}

// Color beside a bar.
const ambient = query.get('ambient');
for (const color of ['#ff3b30', '#22ff66', '#ffffff', '#22242a']) {
  const row = el(rows, 'row swatches');
  el(row, 'swatch').style.background = color;
  attach(`rim ${color}`, el(row, 'bar'), { preset: 'regularDark', ...(ambient ? { ambient: +ambient } : {}) });
  attach(`clear rim ${color}`, Object.assign(el(row, 'bar'), { style: 'margin-left: 14px; width: 200px' }), {
    preset: 'clearDark',
    ...(ambient ? { ambient: +ambient } : {}),
  });
}
Object.assign(window, { __adapt: { engine, scene, lenses } });
