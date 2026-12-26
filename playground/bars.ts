/**
 * Glass among the bars of an app shell: a sticky header, a fixed wrapper that paints nothing around
 * a glass bar, buttons that scroll under both, a sheet with glass fields and selects in it, and a
 * menu that opens from the header, over it.
 * Modeled on a real page where scrolling, and the sheet over a moving page, lagged
 * (docs/performance.md, "Bars and panels"). `?worker=off`, `?debug`; `?inline` puts a select and a
 * menu in the page's third band, to scroll with it under both bars; `?search` puts a list with a glass
 * search field in the sheet; `?long` makes the form too long for the sheet, and adds the same form in a sheet
 * of the app's own (press "Two"; `?long=self` has that sheet itself scroll, not a box in it) and a row of glass
 * chips over a picture. tests/bars_browser.py runs on this page.
 */
import {
  bindDialog,
  bindInput,
  bindMenu,
  bindPopover,
  bindSelect,
  createGlassEngine,
  type Lens,
  type PresetName,
} from 'oneglass';

const params = new URLSearchParams(location.search);
document.getElementById('bands')!.innerHTML = Array.from(
  { length: 14 },
  (_, i) => `<section class="band" style="--h:${i * 47}">
    <b>Band ${i + 1}</b><span>Copy that runs under the header, the bar and the sheet as the page scrolls.</span>
    <button class="lg-button" data-lens="field">Button ${i + 1}</button>
  </section>`,
).join('');

// Two selects, built as `GlassSelect` renders them: their panels open over the sheet's own glass.
const SELECTS = {
  size: ['Size', 'm', { s: 'Small', m: 'Medium', l: 'Large' }],
  color: [
    'Color',
    'green',
    { red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', teal: 'Teal', blue: 'Blue', purple: 'Purple' },
  ],
} as const;
const mark = (path: string, size: string, name: string) =>
  `<svg class="${name}" viewBox="0 0 ${size}" fill="none"><path d="${path}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>`;
const select = ([id, [label, , options]]: [
  string,
  readonly [string, string, Record<string, string>],
]) => `<div class="field"><span>${label}</span><div class="lg-select">
      <button class="lg-button" id="${id}" type="button" aria-label="${label}" data-lens="field"><span><span class="lg-select-face">
        <span class="lg-select-value" data-select-value></span>
        ${mark('M1.6 5 5 1.6 8.4 5M1.6 9 5 12.4 8.4 9', '10 14', 'lg-select-chevrons')}
      </span></span></button>
      <div class="lg-menu-panel" id="${id}-options" aria-label="${label}" hidden>
        <span class="lg-menu-glass" id="${id}-glass" data-lens="menu"></span>
        <div class="lg-menu-content" data-glass-exclude>${Object.entries(options)
          .map(
            ([value, text]) =>
              `<button class="lg-menu-item" type="button" data-value="${value}">${mark('m2 7.6 3.3 3.6L12 2.8', '14 14', 'lg-menu-check')}<span class="lg-menu-item-label">${text}</span></button>`,
          )
          .join('')}</div>
      </div>
    </div></div>`;
document.getElementById('selects')!.innerHTML = Object.entries(SELECTS).map(select).join('');
// A list with a search field, as an app builds one from `GlassPopover` and `GlassSearchField`: the field is glass
// on the list's glass, which is on the sheet's.
const search = params.has('search');
if (search)
  document.getElementById('selects')!.insertAdjacentHTML(
    'beforeend',
    `<div class="field"><span>Owner</span><div class="lg-select">
      <span class="lg-trigger"><button class="lg-button" id="owner" type="button" data-lens="field"><span><span class="lg-select-face">
        <span class="lg-select-value">Dot Swan</span>${mark('M1.6 5 5 1.6 8.4 5M1.6 9 5 12.4 8.4 9', '10 14', 'lg-select-chevrons')}
      </span></span></button></span>
      <div class="lg-panel lg-popover finder" id="owner-panel" aria-label="Owner" data-glass-exclude hidden>
        <span class="lg-panel-glass" id="owner-glass" data-lens="menu"></span>
        <div class="lg-panel-content">
          <label class="lg-input" id="owner-field" data-lens="field"><input id="owner-search" type="search" placeholder="Search" aria-label="Search" /></label>
          <div class="results">${['Ann Hale', 'Ben Ito', 'Cora Lund', 'Dot Swan', 'Eli Marsh', 'Fay Quinn', 'Gus Rowe']
            .map(
              (name) =>
                `<button class="lg-menu-item" type="button" data-popover-close><span class="lg-menu-item-label">${name}</span></button>`,
            )
            .join('')}</div>
        </div>
      </div>
    </div></div>`,
  );
const inline = params.has('inline');
if (inline)
  document.querySelector('.band:nth-child(3)')!.insertAdjacentHTML(
    'beforeend',
    `${select(['fruit', ['Fruit', 'fig', { apple: 'Apple', fig: 'Fig', pear: 'Pear', plum: 'Plum' }]])}
    <div class="lg-menu"><button class="lg-menu-button" id="act" aria-label="Actions">
      <span class="lg-menu-glass" data-lens="backdrop"></span><span data-glass-exclude>⋯</span></button>
      <div class="lg-menu-panel" id="act-panel" hidden><span class="lg-menu-glass" id="act-glass" data-lens="backdrop"></span>
        <div class="lg-menu-content" data-glass-exclude>${['Open', 'Share', 'Delete']
          .map((text) => `<button class="lg-menu-item" type="button">${text}</button>`)
          .join('')}</div></div></div>`,
  );

const long = params.has('long');
if (long) {
  const rows = (id: string) =>
    Array.from(
      { length: 12 },
      (_, i) => `<div class="field"><span>Row ${i + 1}</span>
        <button class="lg-button" id="${id}${i + 1}" type="button" data-lens="field">Choice ${i + 1}</button></div>`,
    ).join('');
  document.getElementById('note')!.insertAdjacentHTML('afterend', rows('row'));
  document.querySelector('#plain .fields')!.innerHTML = rows('own');
  document.getElementById('plain')!.classList.toggle('self', params.get('long') === 'self');
  document
    .querySelector('.band')!
    .insertAdjacentHTML(
      'beforeend',
      `<div class="chips">${Array.from({ length: 9 }, (_, i) => `<button class="lg-button" id="chip${i + 1}" data-lens="field">Chip ${i + 1}</button>`).join('')}</div>`,
    );
}

const engine = createGlassEngine({ worker: params.get('worker') !== 'off', debug: params.has('debug') }),
  scene = engine.createScene({ root: document });
const lenses: Record<string, Lens> = {};
for (const host of document.querySelectorAll<HTMLElement>('[data-lens]')) {
  const look = host.dataset.lens!;
  lenses[host.id || look + Object.keys(lenses).length] =
    look === 'backdrop'
      ? scene.attachLens(host, { preset: 'regular', scheme: 'light' }, { fixed: false })
      : look === 'menu'
        ? scene.attachLens(host, { preset: 'regular', scheme: 'backdrop', radius: 33 }, { fixed: false })
        : // As `GlassButton` and `GlassSelect` have theirs: a press moves the button on every frame.
          scene.attachLens(host, { preset: look as PresetName, scheme: 'light' }, { interactive: true });
}
lenses.tabs = scene.attachLens(document.getElementById('tabs')!, { preset: 'regular', scheme: 'light' });
const sheet = bindDialog(document.getElementById('sheet') as HTMLDialogElement, { presentation: 'sheet' });
const menu = bindMenu(document.getElementById('more') as HTMLButtonElement, document.getElementById('more-panel')!);
const selects = Object.fromEntries(
  Object.entries(SELECTS).map(([id, [, value]]) => [
    id,
    bindSelect(document.getElementById(id) as HTMLButtonElement, document.getElementById(`${id}-options`)!, { value }),
  ]),
);
if (inline) {
  selects.fruit = bindSelect(
    document.getElementById('fruit') as HTMLButtonElement,
    document.getElementById('fruit-options')!,
    { value: 'fig' },
  );
  bindMenu(document.getElementById('act') as HTMLButtonElement, document.getElementById('act-panel')!);
}

const finder =
  search && bindPopover(document.getElementById('owner')!, document.getElementById('owner-panel')!, { align: 'start' });
if (finder)
  bindInput(document.getElementById('owner-field')!, document.getElementById('owner-search') as HTMLInputElement);

for (const button of document.querySelectorAll('.band > .lg-button'))
  button.addEventListener('click', () => sheet.set(true));
const plain = document.getElementById('plain')!;
if (long) document.getElementById('two')!.addEventListener('click', () => (sheet.set(false), (plain.hidden = false)));
// "One" sets the page moving under the open sheet, to and fro, until pressed again.
let from: number | undefined;
document.getElementById('one')!.addEventListener('click', () => {
  if (from !== undefined) return void (from = undefined);
  const top = scrollY,
    started = (from = performance.now());
  (function move() {
    if (from !== started) return;
    scrollTo(0, top + 420 * (1 - Math.cos((performance.now() - started) / 1100)));
    requestAnimationFrame(move);
  })();
});

Object.assign(window, {
  __engine: engine,
  __scene: scene,
  __sheet: sheet,
  __menu: menu,
  __selects: selects,
  __finder: finder,
  __lenses: lenses,
  __plain: plain,
});
