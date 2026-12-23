"""Several lenses in motion at once: they share one canvas on the page thread (`drawFlowing`).

Three flowing lenses of different sizes beside a scrolling panel must show, while it scrolls, the
same pixels as when it has come to rest and the worker draws them; and glass inside a nested
scroller must be followed when only that scroller moves. Run it after any change to `drawFlowing`,
`Optics.draw` or when page lenses are measured (`placed`).
"""
import argparse
from playwright.sync_api import sync_playwright

SETUP = """async () => {
  const { createGlassEngine } = await import('/packages/oneglass/src/index.ts');
  document.body.innerHTML = `<style>
    body { margin: 0; background: #fff } .row { height: 30px; font: 600 15px/30px sans-serif }
    .frame { position: relative; width: 600px; height: 320px } .panel { height: 320px; overflow: auto }
    .lens { position: absolute; border-radius: 20px } .inner { position: relative; width: 160px; height: 60px; margin: 120px 40px; border-radius: 20px }
  </style><div class="frame"><div class="panel" id="panel"></div>
    <div class="lens" id="a" style="left:20px;top:20px;width:420px;height:50px"></div>
    <div class="lens" id="b" style="left:60px;top:120px;width:90px;height:90px"></div>
    <div class="lens" id="c" style="left:300px;top:200px;width:160px;height:44px"></div></div>
    <div class="panel" id="nested" style="width:600px;margin-top:20px"><div id="long"></div></div>`;
  const rows = (n) => Array.from({ length: n }, (_, i) =>
    `<div class="row" style="background:hsl(${i * 47} 80% 60%)">Row ${i} of the panel, with some words in it</div>`).join('');
  document.getElementById('panel').innerHTML = rows(80);
  document.getElementById('long').innerHTML = '<div style="position:absolute" class="under">' + rows(80) + '</div><div class="inner" id="in"></div><div style="height:2000px"></div>';
  document.getElementById('nested').style.position = 'relative';
  const engine = (window.engine = createGlassEngine());
  const material = { preset: 'regular', scheme: 'auto', blur: 3, tint: 0.1 };
  const beside = engine.createScene({ root: document.getElementById('panel') });
  for (const id of ['a', 'b', 'c']) beside.attachLens(document.getElementById(id), material);
  engine.createScene({ root: document.body }).attachLens(document.getElementById('in'), material);
}"""
PIXELS = """window.pixels = (id) => {
  const from = document.querySelector('#' + id + ' [data-glass-canvas]'), c = document.createElement('canvas');
  c.width = from.width; c.height = from.height; const x = c.getContext('2d'); x.drawImage(from, 0, 0);
  return x.getImageData(0, 0, c.width, c.height).data;
};
window.apart = (p, q) => { if (p.length !== q.length) return 999; let worst = 0; for (let i = 0; i < p.length; i++) worst = Math.max(worst, Math.abs(p[i] - q[i])); return worst; };
window.frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));"""

parser = argparse.ArgumentParser()
parser.add_argument("--url", default="http://127.0.0.1:4183")
parser.add_argument("--browsers", nargs="+", default=["webkit", "chromium"])
args = parser.parse_args()
with sync_playwright() as p:
    for name in args.browsers:
        browser = getattr(p, name).launch()
        page = browser.new_page(viewport={"width": 700, "height": 720}, device_scale_factor=2)
        page.goto(args.url.rstrip("/") + "/playground/frost.html")
        page.evaluate(SETUP)
        page.evaluate(PIXELS)
        page.wait_for_function("document.querySelectorAll('.lens[data-glass=live], .inner[data-glass=live]').length === 4")
        page.wait_for_timeout(500)
        moving = page.evaluate("""async () => {
          const panel = document.getElementById('panel'), s0 = engine.stats();
          for (let y = 0; y <= 600; y += 25) { panel.scrollTop = y; await frame(); }
          window.kept = ['a', 'b', 'c'].map(pixels);
          const s = engine.stats();
          return { moved: s.movingFrames - s0.movingFrames, onTime: s.movingOnTime - s0.movingOnTime };
        }""")
        assert moving["moved"] >= 60 and moving["onTime"] >= moving["moved"] * 0.95, (name, moving)
        page.wait_for_timeout(600)
        rest = page.evaluate("""async () => {
          // At rest the worker draws: ask for a fresh frame of the same place.
          const before = ['a', 'b', 'c'].map(pixels);
          document.querySelectorAll('.row')[0].style.color = '#111'; await frame(); await new Promise((r) => setTimeout(r, 400));
          const blank = before.map((p) => p.every((v) => v === 0));
          return { blank, worst: ['a', 'b', 'c'].map((id, i) => apart(kept[i], pixels(id))) };
        }""")
        assert not any(rest["blank"]) and max(rest["worst"]) <= 3, (name, rest)
        # Only the nested panel moves: its glass moves along with the rows beneath it and keeps its
        # pixels. Drawn from where it was before the scroll, it would show another row.
        nested = page.evaluate("""async () => {
          const first = pixels('in'), s0 = engine.stats(), panel = document.getElementById('nested');
          for (let y = 0; y <= 40; y += 8) { panel.scrollTop = y; await frame(); }
          await new Promise((r) => setTimeout(r, 500));
          const s = engine.stats();
          return { apart: apart(first, pixels('in')), drawn: s.flowingPresented - s0.flowingPresented };
        }""")
        assert nested["drawn"] and nested["apart"] <= 3, (name, nested)
        # Fixed glass on a host with no position of its own, in a positioned row, stays in its host.
        inside = page.evaluate("""async () => {
          document.querySelector('.frame').insertAdjacentHTML('beforeend',
            '<div id="row" style="position:absolute;left:10px;bottom:10px;display:flex;gap:10px"><b id="p" style="width:80px;height:40px"></b><b id="q" style="width:80px;height:40px"></b></div>');
          const scene = engine.createScene({ root: document.getElementById('panel') });
          const lens = ['p', 'q'].map((id) => scene.attachLens(document.getElementById(id), { preset: 'regular' }, { fixed: true }));
          await new Promise((r) => setTimeout(r, 800));
          const fits = ['p', 'q'].map((id) => {
            const host = document.getElementById(id), a = host.getBoundingClientRect(), b = host.querySelector('canvas').getBoundingClientRect();
            return Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2) < 1 && b.width < a.width + 40;
          });
          lens.forEach((l) => l.dispose());
          return { fits, restored: document.getElementById('p').style.position };
        }""")
        assert inside == {"fits": [True, True], "restored": ""}, (name, inside)
        print(f"{name}: ok, {moving['onTime']} of {moving['moved']} moving frames on time, "
              f"within {max(rest['worst'])} levels of rest, nested glass followed")
        browser.close()
