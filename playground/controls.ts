// Apple's glasses and controls, built through the engine API alone (no framework).
import {
  bindInput,
  bindPress,
  bindSegmented,
  bindSlider,
  bindStepper,
  bindSwitch,
  createGlassEngine,
  thumbRest,
} from 'oneglass';

const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const query = new URLSearchParams(location.search);
const root = document.documentElement;
if (query.get('theme') === 'dark') root.dataset.theme = 'dark';
const dark = element<HTMLInputElement>('dark'),
  calm = element<HTMLInputElement>('calm');
dark.checked = root.dataset.theme === 'dark';
dark.onchange = () => (root.dataset.theme = dark.checked ? 'dark' : 'light');
const showCalm = () => {
  for (const id of ['glass-stage', 'button-stage', 'field-stage'])
    element(id).toggleAttribute('data-calm', calm.checked);
};
calm.checked = query.has('calm');
calm.onchange = showCalm;
showCalm();

const engine = createGlassEngine({ worker: query.get('worker') !== 'off' });
const scene = engine.createScene();

// Glass: Apple's names, each answering a press.
const lenses = {
  regular: scene.attachLens(element('regular'), { variant: 'regular' }, { interactive: true }),
  clear: scene.attachLens(element('clear'), { variant: 'clear' }, { interactive: true }),
  field: scene.attachLens(element('field'), { preset: 'field' }, { interactive: true }),
  tinted: scene.attachLens(element('tinted'), { variant: 'regular', tint: 'rgb(0 136 255)' }, { interactive: true }),
  // Default: a lens with no material is `regular`.
};

// Switches and the slider.
const switchLens = scene.attachLens(element('switch-glass'), thumbRest);
const switchOnLens = scene.attachLens(element('switch-on-glass'), thumbRest);
const sliderLens = scene.attachLens(element('slider-glass'), thumbRest);
const wifi = bindSwitch(element<HTMLButtonElement>('switch'), element('switch-glass').parentElement!, false, () => {}, {
  lens: switchLens,
});
const bluetooth = bindSwitch(
  element<HTMLButtonElement>('switch-on'),
  element('switch-on-glass').parentElement!,
  true,
  () => {},
  {
    lens: switchOnLens,
  },
);
const volume = bindSlider(element<HTMLInputElement>('range'), element('slider-glass').parentElement!, () => {}, {
  lens: sliderLens,
});

// Segmented control.
// The control is the track's lens; the selection's lens is inside it.
scene.attachLens(element('segmented'), { preset: 'field' });
const segmentLens = scene.attachLens(element('segment-glass'), thumbRest);
const output = element('segmented-value');
const segmented = bindSegmented(
  element('segmented'),
  element('segment-glass').parentElement!,
  1,
  (i) => (output.textContent = ['Day', 'Week', 'Month'][i]),
  { lens: segmentLens, field: element<HTMLInputElement>('segmented-field') },
);
output.textContent = 'Week';

// Buttons: glass ones are interactive lenses; filled ones bind the press alone.
const buttons = [
  scene.attachLens(element('button-glass'), { preset: 'field' }, { interactive: true }),
  scene.attachLens(element('button-link'), { preset: 'field' }, { interactive: true }),
  scene.attachLens(element('button-icon'), { preset: 'field' }, { interactive: true }),
  scene.attachLens(element('button-loading'), { preset: 'field' }, { interactive: true }),
];
const presses = [bindPress(element('button-filled')), bindPress(element('button-destructive'))];
element('button-loading').onclick = () => {
  const button = element('button-loading');
  button.toggleAttribute('data-loading');
};

// Choices, stepper.
element<HTMLInputElement>('mixed').indeterminate = true;
const stepperLens = scene.attachLens(element('stepper'), { preset: 'field' }, { interactive: true });
const count = element('stepper-value');
const stepper = bindStepper(element('stepper'), {
  value: 2,
  min: 0,
  max: 5,
  onChange: (v) => (count.textContent = String(v)),
});

// Fields.
const fields = [
  scene.attachLens(element('input'), { preset: 'field' }),
  scene.attachLens(element('search'), { preset: 'field' }),
];
const inputs = [
  bindInput(element('input'), element<HTMLInputElement>('input-box')),
  bindInput(element('search'), element<HTMLInputElement>('search-box'), { clearOnEscape: true }),
];

// For tests and the console.
Object.assign(window, {
  __engine: engine,
  __scene: scene,
  __controls: { lenses, wifi, bluetooth, volume, segmented, stepper, buttons, presses, stepperLens, fields, inputs },
});
