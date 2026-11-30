"""Damage tracking against full repaints: python tests/damage_browser.py --url http://127.0.0.1:4183 [--browsers webkit chromium].

On the benchmark page, ticks a live counter (each tick is confined to the counter's box, so the
engine repaints only the glass over it), then forces a full invalidation and checks that every
flowing panel's pixels, and the fixed bar's, are what the damage path left. Each check also
asserts that the glass over the counter changed, so a counter no lens sees can't pass it.

Then the same for a scroller nested in the page: its scrolling is confined to its box. The fixed
bar is checked with the scroller under it, and again after a scroll that brings tiles the bar
deferred (damaged away from the lens, still settling) under it.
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
# A scroller of coloured, numbered rows in the field, under some of the panels.
NEST = """() => { const s = document.createElement('div'); s.id = 'nest';
  Object.assign(s.style, { position: 'absolute', zIndex: '1', left: '24px', right: '24px', top: '900px', height: '260px', overflow: 'auto', borderRadius: '18px', background: '#222' });
  for (let i = 0; i < 40; i++) { const r = document.createElement('div');
    Object.assign(r.style, { height: '46px', margin: '6px', borderRadius: '12px', background: `hsl(${i * 37 % 360} 85% 60%)`, font: '600 20px system-ui', padding: '10px 16px' });
    r.textContent = 'Row ' + (i + 1); s.append(r); }
  document.querySelector('.bench-field').prepend(s); }"""
SCROLL_NEST = """async (by) => { const s = document.getElementById('nest');
  for (let i = 0; i < 12; i++) { s.scrollTop += by / 12; await new Promise(r => requestAnimationFrame(r)); } }"""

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
            print(f'{name} damage passed: {len(full)} panels ({", ".join(changed)} over the counter) and the fixed bar match full repaints, also over a nested scroller')
        finally:
            browser.close()
