/**
 * Selects with a search field over their options: near the top of the page, halfway down and low in a
 * sheet (short lists, which open below their buttons), and at the page's end. On a phone the field brings up the
 * keyboard, and the panel has to fit what's left of the screen. The sheet has a field of its own too, low enough
 * for the keyboard to cover it. `?worker=off`, `?debug`.
 * tests/keyboard_browser.py runs on this page.
 */
import { bindDialog, bindSelect, createGlassEngine, type PresetName } from 'oneglass';

const params = new URLSearchParams(location.search);
const TREES =
  'Alder Ash Aspen Beech Birch Cedar Cherry Chestnut Cypress Elm Fir Hawthorn Hazel Hickory Holly Juniper Larch Linden Maple Oak Pine Poplar Rowan Spruce Walnut Willow Yew'.split(
    ' ',
  );
const select = (id: string, trees = TREES) => `<div class="lg-select">
    <button class="lg-button" id="${id}" type="button" data-lens="field"><span class="lg-select-face"><span class="lg-select-value" data-select-value>Tree</span></span></button>
    <div class="lg-menu-panel" id="${id}-panel" aria-label="Tree" hidden>
      <span class="lg-menu-glass" id="${id}-glass" data-lens="menu"></span>
      <input class="search" id="${id}-search" type="text" placeholder="Search" aria-label="Search" autocomplete="off" autocorrect="off" spellcheck="false" />
      <div class="lg-menu-content" data-glass-exclude>${trees
        .map(
          (tree) =>
            `<button class="lg-menu-item" type="button" data-value="${tree}"><span class="lg-menu-item-label">${tree}</span></button>`,
        )
        .join('')}</div>
    </div>
  </div>`;
const words = '<p>Copy that the panels lie over, so there is something to see through their glass as they move.</p>';
document.getElementById('page')!.innerHTML =
  `<div class="place">${select('top')}<button class="lg-button" id="open" data-lens="field">Sheet</button></div>${words.repeat(5)}` +
  `<div class="place">${select('middle', TREES.slice(0, 6))}</div>${words.repeat(14)}<div class="place">${select('end')}</div>${words}`;
document.getElementById('form')!.innerHTML =
  `${select('inner', TREES.slice(0, 6))}<input class="search" id="own" type="text" placeholder="Notes" aria-label="Notes" />`;

const engine = createGlassEngine({ worker: params.get('worker') !== 'off', debug: params.has('debug') }),
  scene = engine.createScene({ root: document });
for (const host of document.querySelectorAll<HTMLElement>('[data-lens]')) {
  const look = host.dataset.lens!;
  if (look === 'field') scene.attachLens(host, { preset: look as PresetName }, { interactive: true });
  else
    scene.attachLens(
      host,
      { preset: 'regular', scheme: 'backdrop', radius: look === 'menu' ? 33 : undefined },
      { fixed: false },
    );
}
const sheet = bindDialog(document.getElementById('sheet') as HTMLDialogElement, { presentation: 'sheet' });
document.getElementById('open')!.addEventListener('click', () => sheet.set(true));
const selects = Object.fromEntries(
  ['top', 'middle', 'end', 'inner'].map((id) => {
    const panel = document.getElementById(`${id}-panel`)!,
      search = document.getElementById(`${id}-search`) as HTMLInputElement;
    const rows = Array.from(panel.querySelectorAll<HTMLElement>('[data-value]'));
    const filter = () => {
      for (const row of rows)
        row.hidden = !row.dataset.value!.toLowerCase().includes(search.value.trim().toLowerCase());
    };
    search.addEventListener('input', filter);
    const onOpenChange = (open: boolean) => {
      if (!open) return;
      search.value = '';
      filter();
    };
    return [id, bindSelect(document.getElementById(id) as HTMLButtonElement, panel, { onOpenChange })];
  }),
);

Object.assign(window, { __engine: engine, __scene: scene, __sheet: sheet, __selects: selects });
