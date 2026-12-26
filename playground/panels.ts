/**
 * Everything that opens over the page, built from the engine alone: dialog, sheet, action sheet,
 * popover, menu and select, with a toolbar and a page control. `?scheme=dark|light`, `?photo` (a
 * gradient behind it all), `?long` (a sheet whose content scrolls), `?field` (a field in the alert), `?through` (a press
 * outside a popover or menu also presses what it lands on). tests/panels_browser.py runs on this page.
 */
import {
  bindDialog,
  bindMenu,
  bindPageControl,
  bindPopover,
  bindPress,
  bindSelect,
  bindSlider,
  bindToolbar,
  createGlassEngine,
  thumbRest,
  type Lens,
  type PresetName,
} from 'oneglass';

const params = new URLSearchParams(location.search),
  root = document.documentElement;
if (params.get('scheme')) root.dataset.scheme = params.get('scheme')!;
if (params.has('photo')) root.dataset.photo = '';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
if (params.has('long')) $('long').innerHTML = '<p>One more paragraph to scroll through.</p>'.repeat(30);

// A field in the alert, as an alert that asks for something has.
if (params.has('field')) $('reason').hidden = false;

const engine = createGlassEngine({ debug: params.has('debug') }),
  scene = engine.createScene({ root: document });
const lenses = new Map<Element, Lens>();
for (const host of document.querySelectorAll<HTMLElement>('[data-lens]')) {
  const look = host.dataset.lens!;
  lenses.set(
    host,
    look === 'backdrop'
      ? scene.attachLens(host, { preset: 'regular', scheme: 'backdrop' }, { fixed: false })
      : scene.attachLens(host, { preset: look as PresetName }, { interactive: host.matches('button, a') }),
  );
}
const toolbar = scene.attachLens($('toolbar'), { preset: 'regular' });

const level = scene.attachLens($('level-glass'), thumbRest);
lenses.set($('level-glass'), level);

const log = $('log');
const say = (what: string) => (log.textContent = what);
const absorb = !params.has('through');
const opens = (name: string) => ({
  absorb,
  onOpenChange: (open: boolean) => say(`${name} ${open ? 'open' : 'closed'}`),
});
const panels = {
  alert: bindDialog($<HTMLDialogElement>('alert'), opens('alert')),
  sheet: bindDialog($<HTMLDialogElement>('sheet'), { presentation: 'sheet', ...opens('sheet') }),
  actions: bindPopover($('act'), $('actions'), { cover: true, side: 'above', align: 'center', ...opens('actions') }),
  popover: bindPopover($('pop'), $('popover'), { align: 'center', ...opens('popover') }),
  menu: bindMenu($<HTMLButtonElement>('menu-button'), $('menu'), opens('menu')),
  select: bindSelect($<HTMLButtonElement>('select-button'), $('select'), {
    absorb,
    value: 'm',
    field: $<HTMLInputElement>('size'),
    onChange: (value) => say(`size ${value}`),
  }),
};
bindSlider($('level').querySelector('input')!, $('level').querySelector<HTMLElement>('.lg-slider-thumb')!, () => {}, {
  lens: () => level,
});
$('ask').addEventListener('click', () => panels.alert.set(true));
$('slide').addEventListener('click', () => panels.sheet.set(true));
bindPress($('slide'));
bindToolbar($('toolbar'));
const pages = bindPageControl($('pages'), { onChange: (page) => say(`page ${page + 1}`) });

Object.assign(window, {
  __engine: engine,
  __scene: scene,
  __panels: panels,
  __pages: pages,
  __lenses: lenses,
  __bar: toolbar,
});
