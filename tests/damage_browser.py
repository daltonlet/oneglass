"""Damage tracking against full repaints: python tests/damage_browser.py --url http://127.0.0.1:4183 [--browsers webkit chromium].

On the benchmark page, ticks a live counter (each tick is confined to the counter's box, so the
engine repaints only the glass over it), then forces a full invalidation and checks that every
flowing panel's pixels, and the fixed bar's, are what the damage path left. Each check also
asserts that the glass over the counter changed, so a counter no lens sees can't pass it.

Then the same for a scroller nested in the page: its scrolling is confined to its box. The fixed
bar is checked with the scroller under it, and again after a scroll that brings tiles the bar
deferred (damaged away from the lens, still settling) under it.

Last, writes that leave the DOM as they found it cost nothing: React 19 clears an input's `name`
and sets it back, and sets `type` again, on every render (on the showcase that fully invalidated
the scene about ten times per scroll through it); a class or text set to what it was is the same.
A real change in the same place is still seen.

A theme set around a scroller (a class or an attribute on its wrapper) reaches the glass in it, and
moving that wrapper reads nothing.

Things that painted nothing and now do (hidden and then shown, faded in from nothing, then both once
more) show in the glass over them, though nothing around them changed.

And re-reads while scrolling: the flowing glass reads the page again as lenses come into view,
skipping subtrees whose extent (recorded by the last read of the same content) misses the area.
After scrolling through the page, every on-screen panel must match a full repaint.
"""
import argparse
import hashlib
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
args = parser.parse_args()

# A hash of every on-screen panel's canvas, read through a copy.
PANELS = """() => Object.fromEntries([...document.querySelectorAll('.bench-card')]
  .filter(c => { const r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })
  .map(c => { const v = c.querySelector('canvas'), t = document.createElement('canvas'); t.width = v.width; t.height = v.height;
    const x = t.getContext('2d'); x.drawImage(v, 0, 0); const d = x.getImageData(0, 0, t.width, t.height).data;
    let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7) >>> 0;
    return [c.textContent, h]; }))"""
TICK = """async () => { const c = document.querySelector('.bench-clock');
  for (let i = 0; i < 15; i++) { c.textContent = '00:1' + (i % 10) + '.' + (i % 7); await new Promise(r => setTimeout(r, 60)); }
  await new Promise(r => setTimeout(r, 1200)); }"""
FULL = "async () => { __bench.scene.invalidate(); await new Promise(r => setTimeout(r, 1800)); }"
# A scroller of colored, numbered rows in the field, under some of the panels.
NEST = """() => { const s = document.createElement('div'); s.id = 'nest';
  Object.assign(s.style, { position: 'absolute', zIndex: '1', left: '24px', right: '24px', top: '900px', height: '260px', overflow: 'auto', borderRadius: '18px', background: '#222' });
  for (let i = 0; i < 40; i++) { const r = document.createElement('div');
    Object.assign(r.style, { height: '46px', margin: '6px', borderRadius: '12px', background: `hsl(${i * 37 % 360} 85% 60%)`, font: '600 20px system-ui', padding: '10px 16px' });
    r.textContent = 'Row ' + (i + 1); s.append(r); }
  document.querySelector('.bench-field').prepend(s); }"""
SCROLL_NEST = """async (by) => { const s = document.getElementById('nest');
  for (let i = 0; i < 12; i++) { s.scrollTop += by / 12; await new Promise(r => requestAnimationFrame(r)); } }"""
# One box that isn't displayed and one that's transparent, side by side over the bands: under the bar, and read by the panels there.
UNSEEN = """() => { const h = document.createElement('div');
  h.innerHTML = `<div id="gone" hidden style="position:absolute;left:0;width:50%;top:900px;height:420px;background:#e11"></div>
    <div id="clear" style="position:absolute;left:50%;width:50%;top:900px;height:420px;background:#11e;opacity:0;transition:opacity .25s"></div>`;
  document.querySelector('.bench-field').append(h); }"""
SEEN = "(on) => { document.getElementById('gone').hidden = !on; document.getElementById('clear').style.opacity = on ? 1 : 0; }"
# Every glass on screen kept under a name, and the most any of its values differs from another's. What fades is a
# layer meanwhile, and the bar's tiles are painted in part as it joins and leaves them: a gradient painted into a
# smaller canvas rounds the odd pixel the other way.
KEEP = """(name) => { (window.__kept ??= {})[name] = Object.fromEntries([...document.querySelectorAll('.bench-card canvas, #bench-bar canvas')]
  .filter((v) => { const r = v.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })
  .map((v) => { const t = document.createElement('canvas'); t.width = v.width; t.height = v.height; const x = t.getContext('2d'); x.drawImage(v, 0, 0);
    return [v.closest('#bench-bar') ? 'bar' : v.parentElement.textContent, x.getImageData(0, 0, t.width, t.height).data]; })); }"""
APART = """([a, b]) => Object.fromEntries(Object.entries(__kept[a]).map(([k, d]) => { const e = __kept[b][k];
  let max = e?.length === d.length ? 0 : 255; for (let i = 0; i < d.length && max < 255; i++) max = Math.max(max, Math.abs(d[i] - e[i])); return [k, max]; }))"""
# A scroller with a scene of its own, whose colors come from a theme attribute on its wrapper.
THEMED = """() => { const t = document.createElement('div'); t.id = 'themed'; t.dataset.theme = 'light';
  // The page's own glass leaves it out, so what's counted is the scroller's.
  t.dataset.glassExclude = '';
  t.innerHTML = `<style>#themed { position: fixed; z-index: 9; inset: 100px auto auto 40px; --ground: #fff; } #themed[data-theme=dark] { --ground: #111; }
    #themed-scroller { position: relative; width: 300px; height: 200px; overflow: auto; background: var(--ground); }
    #themed-lens { position: absolute; left: 50px; top: 50px; width: 200px; height: 80px; border-radius: 20px; }</style>
    <div id="themed-scroller"><div style="height:600px;background:var(--ground)"></div><div id="themed-lens"></div></div>`;
  document.body.append(t);
  const plain = { preset: 'magnifier', refraction: 0, tint: 0, saturation: 1 };
  __bench.engine.createScene({ root: document.querySelector('#themed-scroller') }).attachLens(document.querySelector('#themed-lens'), plain); }"""
SHADE = """() => { const v = document.querySelector('#themed-lens canvas'), t = document.createElement('canvas'); t.width = t.height = 1;
  const x = t.getContext('2d'); x.drawImage(v, v.width / 2 - 4, v.height / 2 - 4, 8, 8, 0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data[1]; }"""

with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:
            # Flowing panels, desktop layout: the counter sits under the second panel of row two.
            page = browser.new_page(viewport={'width': 1280, 'height': 860}, device_scale_factor=2)
            page.goto(f'{args.url}/playground/bench.html?n=48')
            page.wait_for_function('window.__bench')
            page.evaluate('__bench.ready()')
            initial = page.evaluate(PANELS)
            page.evaluate(TICK)
            damaged = page.evaluate(PANELS)
            page.evaluate(FULL)
            full = page.evaluate(PANELS)
            changed = [k for k in damaged if initial.get(k) != damaged[k]]
            differing = [k for k in full if damaged.get(k) != full[k]]
            assert changed, 'no panel saw the counter change'
            assert not differing, f'panels differ from a full repaint: {differing}'
            page.close()

            # The fixed bar, phone layout, with the counter scrolled under it.
            page = browser.new_page(viewport={'width': 440, 'height': 796}, device_scale_factor=3)
            page.goto(f'{args.url}/playground/bench.html?n=48')
            page.wait_for_function('window.__bench')
            page.evaluate('__bench.ready()')
            page.evaluate("() => { const r = document.querySelector('.bench-clock').getBoundingClientRect(); scrollBy(0, r.top - 24); }")
            page.wait_for_timeout(1500)
            bar = lambda: hashlib.sha1(page.locator('#bench-bar').screenshot()).hexdigest()
            before = bar()
            page.evaluate(TICK)
            after = bar()
            page.evaluate(FULL)
            repainted = bar()
            assert before != after, 'the bar did not see the counter change'
            assert after == repainted, 'the bar differs from a full repaint'
            page.close()

            # A nested scroller: flowing panels over it and the fixed bar, against full repaints.
            page = browser.new_page(viewport={'width': 440, 'height': 796}, device_scale_factor=3)
            page.goto(f'{args.url}/playground/bench.html?n=12')
            page.wait_for_function('window.__bench')
            page.evaluate(NEST)
            page.evaluate('__bench.ready()')
            page.evaluate("() => { const r = document.getElementById('nest').getBoundingClientRect(); scrollBy(0, r.top - 20); }")
            page.wait_for_timeout(1500)
            before = bar()
            page.evaluate(SCROLL_NEST, 160)
            page.wait_for_timeout(900)
            after = bar()
            page.evaluate(FULL)
            assert before != after, 'the bar did not see the nested scroller move'
            assert after == bar(), 'the bar differs from a full repaint after the nested scroller moved'
            # Damage below the bar (deferred tiles), then bring them under it before they settle.
            page.evaluate("scrollBy(0, -400)")
            page.wait_for_timeout(1200)
            page.evaluate(SCROLL_NEST, 200)
            page.evaluate("scrollBy(0, 400)")
            page.wait_for_timeout(900)
            deferred = bar()
            nested_panels = page.evaluate(PANELS)
            page.evaluate(FULL)
            assert deferred == bar(), 'the bar differs from a full repaint over tiles it deferred'
            assert nested_panels == page.evaluate(PANELS), 'panels over the nested scroller differ from a full repaint'
            stats = page.evaluate("__bench.engine.stats()")
            assert stats['nestedScrolls'] > 0 and not stats['invalidations'].get('nested-scroll'), stats['invalidations']
            page.close()

            # Re-reads that skip subtrees outside their area draw what a full read draws.
            page = browser.new_page(viewport={'width': 440, 'height': 796}, device_scale_factor=3)
            page.goto(f'{args.url}/playground/bench.html?n=48')
            page.wait_for_function('window.__bench')
            page.evaluate('__bench.ready()')
            reads = page.evaluate("__bench.engine.stats().sceneReads")
            page.evaluate("async () => { for (let i = 0; i < 60; i++) { scrollBy(0, 60); await new Promise(r => requestAnimationFrame(r)); } }")
            page.wait_for_timeout(1200)
            assert page.evaluate("__bench.engine.stats().sceneReads") > reads, 'scrolling never re-read the page'
            scrolled = page.evaluate(PANELS)
            page.evaluate(FULL)
            assert scrolled and scrolled == page.evaluate(PANELS), 'panels painted from skipping re-reads differ from a full repaint'
            page.close()

            # What was hidden or transparent when the glass last read it, and isn't now.
            page = browser.new_page(viewport={'width': 440, 'height': 796}, device_scale_factor=3)
            page.goto(f'{args.url}/playground/bench.html?n=12')
            page.wait_for_function('window.__bench')
            page.evaluate(UNSEEN)
            page.evaluate('__bench.ready()')
            page.evaluate("() => scrollBy(0, document.getElementById('clear').getBoundingClientRect().top - 20)")
            page.wait_for_timeout(1500)
            full_reads = lambda: page.evaluate("__bench.engine.stats().invalidations.mutation ?? 0")
            before = full_reads()
            page.evaluate(KEEP, 'without')
            for time in ('first', 'second'):
                page.evaluate(SEEN, True)
                page.wait_for_timeout(1200)
                page.evaluate(KEEP, 'shown')
                seen = page.evaluate(APART, ['without', 'shown'])
                assert full_reads() == before, 'showing them repainted everything, so this tests nothing'
                assert seen['bar'] > 60 and max(v for k, v in seen.items() if k != 'bar') > 60, f'the glass did not see hidden content appear ({time} time): {seen}'
                if time == 'first':
                    page.evaluate(SEEN, False)
                    page.wait_for_timeout(1200)
                    page.evaluate(KEEP, 'hidden')
                    left = page.evaluate(APART, ['without', 'hidden'])
                    assert max(left.values()) <= 2, f'the glass still shows what is hidden again: {left}'
            page.evaluate(FULL)
            page.evaluate(KEEP, 'full')
            apart = page.evaluate(APART, ['shown', 'full'])
            assert max(apart.values()) <= 2, f'the glass over what appeared differs from a full repaint: {apart}'
            page.close()

            # Writes that change nothing: no damage, no invalidation, no scene read.
            page = browser.new_page(viewport={'width': 440, 'height': 796}, device_scale_factor=3)
            page.goto(f'{args.url}/playground/bench.html?n=12')
            page.wait_for_function('window.__bench')
            page.evaluate('__bench.ready()')
            page.evaluate("""() => { const c = document.querySelector('.bench-clock'), i = document.createElement('input');
              i.type = 'range'; i.name = 'level'; i.id = 'noop-input'; c.after(i); scrollBy(0, c.getBoundingClientRect().top - 24); }""")
            page.wait_for_timeout(1200)
            counts = """() => { const s = __bench.engine.stats();
              return [Object.values(s.invalidations).reduce((a, b) => a + b, 0), s.damages, s.sceneReads]; }"""
            start = page.evaluate(counts)
            page.evaluate("""async () => { const i = document.getElementById('noop-input'), c = document.querySelector('.bench-clock');
              for (let k = 0; k < 10; k++) {
                i.name = ''; i.type = 'range'; i.name = 'level';
                c.className = c.className; c.firstChild.nodeValue = c.firstChild.nodeValue;
                await new Promise(r => setTimeout(r, 50)); } }""")
            page.wait_for_timeout(600)
            assert page.evaluate(counts) == start, f'no-op writes cost {start} -> {page.evaluate(counts)}'
            page.evaluate("() => document.getElementById('noop-input').name = 'other'")
            page.wait_for_timeout(600)
            seen = page.evaluate(counts)
            assert seen[0] > start[0] or seen[1] > start[1], 'a real attribute change went unseen'
            page.close()
            # A scroller's glass follows a theme set on an element around the scroller.
            page = browser.new_page(viewport={'width': 1280, 'height': 860}, device_scale_factor=2)
            page.goto(f'{args.url}/playground/bench.html?n=4')
            page.wait_for_function('window.__bench')
            page.evaluate('__bench.ready()')
            page.evaluate(THEMED)
            page.wait_for_function("document.querySelector('#themed-lens').dataset.glass === 'live'")
            page.wait_for_timeout(400)
            light = page.evaluate(SHADE)
            page.evaluate("document.querySelector('#themed').dataset.theme = 'dark'")
            page.wait_for_timeout(700)
            dark = page.evaluate(SHADE)
            assert light > 220 and dark < 40, f'glass in a scroller kept the old theme: {light} then {dark}'
            reads = lambda: sum(page.evaluate('__bench.engine.stats().invalidations').values())
            before = reads()
            page.evaluate("""async () => { const t = document.querySelector('#themed');
              for (let i = 0; i < 10; i++) { t.style.transform = `translateY(${i}px)`; t.dataset.theme = 'dark'; await new Promise(r => requestAnimationFrame(r)); } }""")
            page.wait_for_timeout(200)
            assert reads() == before, f'moving a scroller read its content again {reads() - before} times'
            page.close()
            print(f'{name} damage passed: {len(full)} panels ({", ".join(changed)} over the counter) and the fixed bar match full repaints, also over a nested scroller; re-reads while scrolling match; no-op writes cost nothing')
        finally:
            browser.close()
