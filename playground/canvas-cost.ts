// An experiment for the iPhone: does WebKit copy every canvas a worker owns whenever that worker
// draws one, or the page scrolls? Moerat's Liquid Glass is built around that claim (it keeps its
// canvases few and small). One small canvas draws every frame in a worker while others, large and
// idle, sit on screen: owned by the same worker, by another one, or by the page. If idle canvases
// are copied, frame times rise with their number and size only when a worker owns them.
//
// On the iPhone, turn off Safari's "Prefer Page Rendering Updates near 60fps" flag first: while it's
// on, page frames stop at 60 a second and a cost under 16 ms can't show.
import { copyLegacy } from './meter';

const worker = () =>
  new Worker(
    URL.createObjectURL(
      new Blob(
        [
          `let active;
          const paint = (canvas, t) => {
            const gl = canvas.gl ??= canvas.getContext('webgl2', { alpha: true, antialias: false });
            gl.clearColor(0.5 + 0.5 * Math.sin(t / 200), 0.4, 0.8, 0.5);
            gl.clear(gl.COLOR_BUFFER_BIT);
          };
          onmessage = ({ data }) => {
            if (data.canvas) { paint(data.canvas, 0); if (data.active) active = data.canvas; }
            else if (active) paint(active, data.t);
          };`,
        ],
        { type: 'text/javascript' },
      ),
    ),
  );
type Owner = 'none' | 'same worker' | 'other worker' | 'page';
const cases: { owner: Owner; idle: number; scroll: boolean }[] = [];
for (const scroll of [false, true])
  for (const [owner, idle] of [
    ['none', 0],
    ['same worker', 4],
    ['same worker', 12],
    ['other worker', 12],
    ['page', 12],
  ] as [Owner, number][])
    cases.push({ owner, idle, scroll });

const stage = document.getElementById('stage')!,
  out = document.getElementById('out')!,
  seconds = Number(new URLSearchParams(location.search).get('seconds')) || 2;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function measure({ owner, idle, scroll }: (typeof cases)[number]) {
  stage.replaceChildren();
  const drawing = worker(),
    other = worker();
  const scale = Math.min(3, devicePixelRatio),
    add = (width: number, height: number) => {
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      canvas.style.cssText = `width: ${width}px; height: ${height}px`;
      stage.append(canvas);
      return canvas;
    };
  for (let i = 0; i < idle; i++) {
    const canvas = add(Math.min(innerWidth, 440), 300);
    if (owner === 'page') {
      const gl = canvas.getContext('webgl2')!;
      gl.clearColor(0.2, 0.6, 0.4, 0.04);
      gl.clear(gl.COLOR_BUFFER_BIT);
    } else {
      const offscreen = canvas.transferControlToOffscreen();
      (owner === 'same worker' ? drawing : other).postMessage({ canvas: offscreen }, [offscreen]);
    }
  }
  const active = add(200, 60).transferControlToOffscreen();
  drawing.postMessage({ canvas: active, active: true }, [active]);
  await wait(700);
  const gaps: number[] = [];
  // How long the page's thread stays busy after a frame's own callback: layout, painting, copies.
  const tails: number[] = [];
  const channel = new MessageChannel();
  let framed = 0;
  channel.port1.onmessage = () => tails.push(performance.now() - framed);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    let last = start;
    const frame = (now: number) => {
      framed = performance.now();
      gaps.push(now - last);
      last = now;
      drawing.postMessage({ t: now });
      if (scroll) scrollTo(0, 1500 + 1200 * Math.sin((now - start) / 500));
      channel.port2.postMessage(0);
      if (now - start < seconds * 1000) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
  drawing.terminate();
  other.terminate();
  channel.port1.close();
  for (const canvas of stage.querySelectorAll('canvas')) canvas.remove();
  const at = (list: number[], share: number) =>
    [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))] ?? NaN;
  gaps.splice(0, 2);
  return {
    fps: (1000 * gaps.length) / gaps.reduce((a, b) => a + b, 0),
    p95: at(gaps, 0.95),
    tail: at(tails, 0.5),
    tail95: at(tails, 0.95),
  };
}

async function run() {
  // Twice, the second time in reverse, so warming up or heating doesn't favor either end.
  const order = [...cases, ...[...cases].reverse()],
    results = new Map<(typeof cases)[number], Awaited<ReturnType<typeof measure>>[]>();
  for (const [i, each] of order.entries()) {
    out.textContent = `${i + 1} / ${order.length}: ${each.idle} idle, ${each.owner}${each.scroll ? ', scrolling' : ''}`;
    results.set(each, [...(results.get(each) ?? []), await measure(each)]);
  }
  scrollTo(0, 0);
  const pair = (values: number[]) => values.map((v) => v.toFixed(1).padStart(5)).join(' ');
  const lines = [
    `OneGlass canvas cost · ${innerWidth}x${innerHeight} @${devicePixelRatio}`,
    navigator.userAgent,
    'Two runs each: fps | p95 frame ms | page busy after a frame, median ms | p95 ms',
  ];
  for (const each of cases) {
    const r = results.get(each)!;
    lines.push(
      `${each.scroll ? 'scroll' : 'still '} ${String(each.idle).padStart(2)} idle ${each.owner.padEnd(12)} ` +
        [
          pair(r.map((x) => x.fps)),
          pair(r.map((x) => x.p95)),
          pair(r.map((x) => x.tail)),
          pair(r.map((x) => x.tail95)),
        ].join(' | '),
    );
  }
  out.textContent = lines.join('\n');
  document.getElementById('copy')!.hidden = false;
  return out.textContent;
}
document.getElementById('run')!.onclick = () => void run();
document.getElementById('copy')!.onclick = () => {
  const text = out.textContent!;
  if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => copyLegacy(text));
  else copyLegacy(text);
};
Object.assign(window, { __canvasCost: run });
