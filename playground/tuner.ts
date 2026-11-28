import { presets, type GlassMaterial, type Lens, type GlassEngine } from '../src/lib/liquid-glass/index';
import { parameters, type ParameterSpec } from '../src/lib/liquid-glass/material';
import { createMeter, type MeterOptions } from './meter';

const groups = ['Shape', 'Refraction', 'Frost', 'Tone', 'Light'] as const;

/**
 * A fixed panel for adjusting every material parameter and the scroll lead on a real device.
 * Sliders cover a comfortable range; the number field beside each accepts anything up to the
 * renderer's limit.
 */
export function attachTuner(
  engine: GlassEngine,
  /** One lens or several; every change applies to all of them. */
  target: Lens | Lens[],
  material: GlassMaterial,
  latency: number,
  preset?: string,
  /** The frame meter's options, or false to leave it out (when the page shows its own). */
  meter: MeterOptions | false = {},
) {
  const panel = document.createElement('details');
  panel.className = 'glass-tuner';
  panel.setAttribute('data-glass-exclude', '');
  panel.open = matchMedia('(min-width: 900px)').matches;
  const summary = document.createElement('summary');
  summary.textContent = 'Glass';
  panel.append(summary);
  const body = document.createElement('div');
  body.className = 'tuner-body';
  panel.append(body);

  let state: GlassMaterial = { ...material };
  const setters = new Map<string, (value: number | string) => void>();
  const lenses = Array.isArray(target) ? target : [target];
  const apply = (next: GlassMaterial) => {
    state = { ...state, ...next };
    for (const lens of lenses) lens.update(next);
  };

  // Presets
  const presetRow = document.createElement('label');
  presetRow.className = 'tuner-preset';
  const select = document.createElement('select');
  select.append(new Option('Custom', ''));
  for (const [id, preset] of Object.entries(presets)) select.append(new Option(preset.label, id));
  select.onchange = () => {
    const preset = presets[select.value];
    if (!preset) return;
    // A preset is a complete material: unspecified parameters return to their defaults.
    const full: GlassMaterial = { tintColor: '#ffffff' };
    for (const p of parameters) (full as Record<string, unknown>)[p.key] = p.default;
    // The radius belongs to the element, not the glass type.
    Object.assign(full, preset.material, {
      inspection: state.inspection,
      radius: state.radius ?? full.radius,
    });
    apply(full);
    for (const [key, set] of setters) set((full as Record<string, number | string>)[key]);
    description.textContent = preset.description;
  };
  presetRow.append('Preset', select);
  const description = document.createElement('p');
  description.className = 'tuner-description';
  body.append(presetRow, description);

  if (preset && presets[preset]) {
    select.value = preset;
    description.textContent = presets[preset].description;
  }
  const custom = () => {
    select.value = '';
    description.textContent = '';
  };
  const row = (spec: ParameterSpec) => {
    const label = document.createElement('label');
    label.className = 'tuner-row';
    const value = (state[spec.key] as number | undefined) ?? spec.default;
    const range = Object.assign(document.createElement('input'), {
      type: 'range',
      min: String(spec.min),
      max: String(spec.max),
      step: String(spec.step),
      value: String(value),
    });
    const number = Object.assign(document.createElement('input'), {
      type: 'number',
      min: String(spec.limit[0]),
      max: String(spec.limit[1]),
      step: String(spec.step),
      value: String(value),
    });
    const set = (v: number | string) => {
      range.value = String(v);
      number.value = String(v);
    };
    setters.set(spec.key, set);
    range.oninput = () => {
      number.value = range.value;
      apply({ [spec.key]: +range.value });
      custom();
    };
    number.onchange = () => {
      const v = Math.max(spec.limit[0], Math.min(spec.limit[1], +number.value || 0));
      number.value = String(v);
      range.value = String(v);
      apply({ [spec.key]: v });
      custom();
    };
    label.append(spec.label + (spec.unit ? ` (${spec.unit})` : ''), range, number);
    return label;
  };
  for (const group of groups) {
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = group;
    fieldset.append(legend);
    for (const spec of parameters.filter((p) => p.group === group)) fieldset.append(row(spec));
    if (group === 'Tone') {
      const label = document.createElement('label');
      label.className = 'tuner-row';
      const color = Object.assign(document.createElement('input'), {
        type: 'color',
        value: state.tintColor ?? '#ffffff',
      });
      color.oninput = () => {
        apply({ tintColor: color.value });
        custom();
      };
      setters.set('tintColor', (v) => (color.value = String(v)));
      label.append('Tint color', color);
      fieldset.append(label);
    }
    body.append(fieldset);
  }

  // Scroll prediction
  const motion = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = 'Scroll';
  motion.append(legend);
  const leadRow = document.createElement('label');
  leadRow.className = 'tuner-row';
  const lead = Object.assign(document.createElement('input'), {
    type: 'range',
    min: '0',
    max: '60',
    step: '1',
    value: String(latency),
  });
  const leadOut = Object.assign(document.createElement('input'), { type: 'number', value: String(latency) });
  leadOut.readOnly = true;
  lead.oninput = () => {
    leadOut.value = lead.value;
    engine.tune({ scrollLatency: +lead.value });
  };
  leadRow.append('Lead (ms)', lead, leadOut);
  const predictionRow = document.createElement('label');
  predictionRow.className = 'tuner-row';
  const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: true });
  box.onchange = () => engine.tune({ scrollPrediction: box.checked });
  predictionRow.append('Prediction', box);
  const resolutionRow = document.createElement('label');
  resolutionRow.className = 'tuner-row';
  const resolution = document.createElement('select');
  for (const [value, text] of [
    ['3', 'Device (≤3×)'],
    ['2', '2×'],
    ['1.5', '1.5×'],
    ['1', '1×'],
  ])
    resolution.append(new Option(text, value));
  resolution.onchange = () => engine.tune({ maxOutputScale: +resolution.value });
  resolutionRow.append('Resolution', resolution);
  resolution.style.gridColumn = '2 / 4';
  motion.append(leadRow, predictionRow, resolutionRow);
  body.append(motion);

  // Actions and readout
  const actions = document.createElement('div');
  actions.className = 'tuner-actions';
  const copy = Object.assign(document.createElement('button'), {
    type: 'button',
    textContent: 'Copy material',
  });
  copy.onclick = async () => {
    const { inspection: _, ...shown } = state;
    try {
      await navigator.clipboard.writeText(JSON.stringify(shown, null, 2));
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Copy failed';
    }
    setTimeout(() => (copy.textContent = 'Copy material'), 1200);
  };
  const reset = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Reset' });
  reset.onclick = () => {
    const full: GlassMaterial = { ...material, tintColor: material.tintColor ?? '#ffffff' };
    for (const p of parameters) (full as Record<string, unknown>)[p.key] ??= p.default;
    apply({ ...full, inspection: state.inspection });
    for (const [key, set] of setters) set((full as Record<string, number | string>)[key]);
    custom();
  };
  actions.append(copy, reset);
  body.append(actions);
  document.body.append(panel);
  const frames = meter
    ? createMeter(engine, { ...meter, summary: (text) => (summary.textContent = text) })
    : undefined;
  if (frames) {
    // First in the panel: the verdict should be readable without scrolling past the sliders.
    frames.element.classList.add('readout');
    body.prepend(frames.element);
  }
  return () => {
    frames?.dispose();
    panel.remove();
  };
}
