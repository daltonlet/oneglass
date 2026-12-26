"""The menu (bindMenu and GlassMenu) and the primitives under it: anchorPopover, listNavigation,
pressDragSelect.

    python tests/menu_browser.py --url http://127.0.0.1:4183 [--react http://127.0.0.1:4174] [--browsers webkit chromium]

At the iPhone's layout (440 x 796 @3) it checks that the panel:
- picks its side once, at open, and keeps it while the page scrolls past the point where the
  other side would fit and while the viewport shrinks (an iOS toolbar);
- stays the same distance from its button on every frame of a scroll, and the scroll costs the
  glass engine nothing (no invalidations, no flowing redraws);
- keeps its alignment too: opened from a button on the screen's midline while the button is
  still scaled from its press, it lines up with the button's unscaled edge, and stays there when
  the button shifts a pixel across the midline and the viewport resizes (on iOS the panel jumped
  sideways when a toolbar resize re-placed it);
- grows from the button and back on the compositor, with its glass live at full size after;
- answers the keyboard (arrows, Home, End, typeahead, one highlight, Escape back to the button),
  press-drag-select (press the button, drag to an item, release) and a press outside.
`--react` runs the showcase's GlassMenu through a pick and the same scroll check.
"""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--react')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
args = parser.parse_args()

# Per animation frame while the page scrolls by `dy` (up first, so the button moves down, then
# reversing every 20 frames): the panel's side and its offset from the button, and the engine's
# counters over the run.
TRACK = """async ({btn, frames, dy}) => {
  const b = document.querySelector(btn);
  const panel = document.getElementById(b.getAttribute('aria-controls'));
  const engine = window.__engine || window.__glassEngine;
  const s0 = JSON.parse(JSON.stringify(engine.stats()));
  const rows = [];
  for (let i = 0; i < frames; i++) {
    await new Promise(r => requestAnimationFrame(r));
    const br = b.getBoundingClientRect(), pr = panel.getBoundingClientRect();
    rows.push({side: panel.dataset.side, dx: pr.left - br.left, dy: pr.top - br.top});
    if (dy) window.scrollBy(0, (Math.floor(i / 20) % 2 ? 1 : -1) * dy);
  }
  const s1 = engine.stats();
  const invalidations = Object.entries(s1.invalidations).reduce((n, [k, v]) => n + v - (s0.invalidations[k] || 0), 0);
  const span = key => Math.max(...rows.map(r => r[key])) - Math.min(...rows.map(r => r[key]));
  return {sides: [...new Set(rows.map(r => r.side))], dx: span('dx'), dy: span('dy'),
    invalidations, flowing: s1.flowingPresented - s0.flowingPresented, damages: s1.damages - s0.damages};
}"""

PANEL = "btn => document.getElementById(document.querySelector(btn).getAttribute('aria-controls'))"
SETTLED = f"""btn => {{ const p = ({PANEL})(btn);
  return p.getAnimations().length === 0 && (p.hidden || p.querySelector('canvas')?.style.visibility === 'visible'); }}"""


def scroll_button_to(page, btn, y):
    page.evaluate("([btn, y]) => window.scrollBy(0, document.querySelector(btn).getBoundingClientRect().top - y)", [btn, y])
    page.wait_for_timeout(300)


def stability(page, btn, label, bars=False):
    """Open near the bottom of the viewport (the panel just fits below), then scroll and shrink."""
    height = page.viewport_size['height']
    page.click(btn)
    page.wait_for_function(SETTLED, arg=btn, timeout=5000)
    panel_height = page.evaluate(f"btn => ({PANEL})(btn).offsetHeight", btn)
    page.keyboard.press('Escape')
    page.wait_for_function(SETTLED, arg=btn, timeout=5000)
    # The button's bottom so the panel fits below with 30 px to spare.
    button_height = page.evaluate("btn => document.querySelector(btn).offsetHeight", btn)
    scroll_button_to(page, btn, height - 16 - 8 - panel_height - button_height - 30)
    page.click(btn)
    page.wait_for_function(SETTLED, arg=btn, timeout=5000)
    side = page.evaluate(f"btn => ({PANEL})(btn).dataset.side", btn)
    assert side == 'below', f'{label}: opened {side}'
    # The opening's last draws (sharp at rest, then the tone's reading) come up to 0.3 s after it ends.
    page.wait_for_timeout(500)
    # The button moves 120 px down (past where 'below' would no longer fit) and back, twice.
    run = page.evaluate(TRACK, {'btn': btn, 'frames': 120, 'dy': 6})
    assert run['sides'] == ['below'], f'{label}: side flipped while scrolling {run}'
    assert run['dx'] < 0.6 and run['dy'] < 0.6, f'{label}: panel drifted from its button {run}'
    assert run['invalidations'] == 0, f'{label}: scrolling invalidated the scene {run}'
    if bars:
        assert run['flowing'] > 10, f'{label}: the panel did not follow the bar under it {run}'
    else:
        assert run['flowing'] <= 2, f'{label}: scrolling redrew flowing glass {run}'
    # An iOS toolbar sliding in: the viewport shrinks by 90 px, so the panel no longer fits below.
    page.set_viewport_size({'width': 440, 'height': height - 90})
    page.wait_for_timeout(250)
    run = page.evaluate(TRACK, {'btn': btn, 'frames': 10, 'dy': 0})
    assert run['sides'] == ['below'], f'{label}: side flipped on a viewport resize {run}'
    page.set_viewport_size({'width': 440, 'height': height})
    page.wait_for_timeout(250)
    print(f'  {label}: side kept, offset steady, no invalidations or redraws while scrolling')
    page.keyboard.press('Escape')
    page.wait_for_function(SETTLED, arg=btn, timeout=5000)


LAYOUT_LEFT = f"""btn => {{ const b = document.querySelector(btn), r = b.getBoundingClientRect();
  return {{panel: parseFloat(({PANEL})(btn).style.left), button: r.left + r.width / 2 - b.offsetWidth / 2 + scrollX}}; }}"""


def alignment(page, btn, label):
    """Open from a centered, still-pressed button; shift it across the midline and resize."""
    width, height = page.viewport_size['width'], page.viewport_size['height']
    scroll_button_to(page, btn, 250)
    # The button's center half a pixel left of the midline.
    center = """([btn, x]) => { const b = document.querySelector(btn), m = b.closest('.lg-menu');
      m.style.left = '0px'; const r = b.getBoundingClientRect(); m.style.left = (x - (r.left + r.width / 2)) + 'px'; }"""
    page.evaluate(center, [btn, width / 2 - 0.5])
    # Narrow enough that neither alignment runs into the screen's edge inset.
    page.evaluate(f"btn => ({PANEL})(btn).style.width = '200px'", btn)
    box = page.locator(btn).bounding_box()
    page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    page.mouse.down()
    page.wait_for_timeout(110)  # scaled up from the press, short of the 160 ms hold
    page.mouse.up()
    page.wait_for_function(f"btn => !({PANEL})(btn).hidden", arg=btn)
    first = page.evaluate(LAYOUT_LEFT, btn)
    assert abs(first['panel'] - round(first['button'])) <= 1, f'{label}: placed from the pressed scale {first}'
    page.wait_for_function(SETTLED, arg=btn, timeout=5000)
    page.evaluate(center, [btn, width / 2 + 0.5])
    page.set_viewport_size({'width': width, 'height': height - 40})
    page.wait_for_timeout(250)
    after = page.evaluate(LAYOUT_LEFT, btn)
    assert abs(after['panel'] - round(after['button'])) <= 1, f'{label}: alignment flipped on a re-place {first} {after}'
    page.set_viewport_size({'width': width, 'height': height})
    page.keyboard.press('Escape')
    page.wait_for_function(SETTLED, arg=btn, timeout=5000)
    page.evaluate(f"btn => {{ document.querySelector(btn).closest('.lg-menu').style.left = ''; ({PANEL})(btn).style.width = ''; }}", btn)
    print(f'  {label}: alignment chosen at open, from the unscaled button, and kept')


with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:
            page = browser.new_page(viewport={'width': 440, 'height': 796}, device_scale_factor=3)
            # Safari with threaded animations misses a change of start time, and shows the first step until the end.
            page.add_init_script("""{ const time = Object.getOwnPropertyDescriptor(Animation.prototype, 'startTime'); window.__moved = 0;
              Object.defineProperty(Animation.prototype, 'startTime', { ...time, set(to) { window.__moved++; time.set.call(this, to); } }); }""")
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            print(name)

            # ---- bindMenu in the vanilla playground ----
            btn = '#sections'
            page.goto(args.url + '/playground/studies.html')
            page.wait_for_function("document.getElementById('nav-glass').dataset.glass === 'live'", timeout=15000)
            assert page.get_attribute(btn, 'aria-haspopup') == 'menu'
            stability(page, btn, 'bindMenu')
            alignment(page, btn, 'bindMenu')

            # Grows from the button on the compositor, then its glass is live at full size.
            scroll_button_to(page, btn, 200)
            page.click(btn)
            early = page.evaluate(f"""btn => {{ const p = ({PANEL})(btn);
              return {{animations: p.getAnimations().map(a => a.effect.getKeyframes().map(k => Object.keys(k).filter(n => !['offset','easing','composite','computedOffset'].includes(n))).flat()),
                width: p.getBoundingClientRect().width, full: p.offsetWidth, exclude: p.hasAttribute('data-glass-exclude')}}; }}""", btn)
            props = set(sum(early['animations'], []))
            assert props and props <= {'transform', 'opacity'}, early
            assert early['width'] < early['full'], f'not growing from the button: {early}'
            assert early['exclude'], 'the panel should be left out of the scene'
            # Its rows come in with it, not after: it never opens empty. (Growth starts two frames in.)
            rows = page.evaluate(f"""async btn => {{ const p = ({PANEL})(btn), c = p.querySelector('.lg-menu-content'), out = [];
              for (let i = 0; i < 3; i++) await new Promise(r => requestAnimationFrame(r));
              const all = [p, c].flatMap(e => e.getAnimations());
              for (const at of [0, 30, 60, 90]) {{ for (const a of all) {{ a.pause(); a.currentTime = at; }} out.push([+getComputedStyle(p).opacity, +getComputedStyle(c).opacity]); }}
              for (const a of all) a.play(); return out; }}""", btn)
            assert all(row == 1 for _, row in rows) and rows[-1][0] == 1, f'the panel opens without its rows: {rows}'
            page.wait_for_function(SETTLED, arg=btn, timeout=5000)
            glass = page.evaluate("() => { const c = document.querySelector('#menu-glass canvas'), r = c.getBoundingClientRect(), p = document.getElementById('links').getBoundingClientRect(); return [r.width, p.width, document.getElementById('menu-glass').dataset.glass]; }")
            assert abs(glass[0] - glass[1]) < 1 and glass[2] == 'live', glass
            # A press outside closes it.
            page.mouse.click(5, 5)
            page.wait_for_function("document.getElementById('links').hidden", timeout=3000)

            # Keyboard: ArrowDown opens onto the first item; one highlight follows focus.
            page.focus(btn)
            page.keyboard.press('ArrowDown')
            active = "() => [document.activeElement.textContent.trim(), [...document.querySelectorAll('#links [data-active]')].map(e => e.textContent.trim())]"
            page.wait_for_function("document.activeElement?.textContent.trim() === 'Print'")
            assert page.evaluate(active) == ['Print', ['Print']], page.evaluate(active)
            page.keyboard.press('ArrowDown')
            assert page.evaluate(active) == ['Scroll panel', ['Scroll panel']], page.evaluate(active)
            page.keyboard.press('End')
            assert page.evaluate(active)[0] == 'Document'
            page.keyboard.press('Home')
            assert page.evaluate(active)[0] == 'Print'
            page.keyboard.press('d')
            assert page.evaluate(active) == ['Document', ['Document']], page.evaluate(active)
            page.keyboard.press('ArrowDown')
            assert page.evaluate(active)[0] == 'Print', 'arrows should wrap'
            page.keyboard.press('Escape')
            page.wait_for_function(f"document.activeElement === document.querySelector('{btn}')")
            page.wait_for_function("document.getElementById('links').hidden", timeout=3000)
            assert page.get_attribute(btn, 'aria-expanded') == 'false'

            # Press the button, drag to an item, release: it's picked and the menu closes.
            page.evaluate("history.replaceState(null, '', location.pathname)")
            box = page.locator(btn).bounding_box()
            page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
            page.mouse.down()
            page.mouse.move(box['x'] + box['width'] / 2 + 4, box['y'] + box['height'] / 2 + 12, steps=3)
            page.wait_for_function("!document.getElementById('links').hidden")
            page.wait_for_function(SETTLED, arg=btn, timeout=5000)
            item = page.locator('#links a', has_text='Scroll panel').bounding_box()
            page.mouse.move(item['x'] + item['width'] / 2, item['y'] + item['height'] / 2, steps=6)
            hovered = page.evaluate("[...document.querySelectorAll('#links [data-active]')].map(e => e.textContent.trim())")
            assert hovered == ['Scroll panel'], hovered
            page.mouse.up()
            page.wait_for_function("location.hash === '#panel'", timeout=3000)
            page.wait_for_function("document.getElementById('links').hidden", timeout=3000)
            assert not page.evaluate('__moved'), 'the start time of an animation was changed'
            print('  bindMenu: grows on the compositor, keyboard, typeahead, press-drag-select, dismissal')

            # ---- GlassMenu on the showcase ----
            if args.react:
                page.goto(args.react + '/showcase')
                page.wait_for_function("!!window.__glassEngine")
                menu = page.locator('.lg-menu-button', has_text='Sort:')
                menu.scroll_into_view_if_needed()
                page.wait_for_function("document.querySelector('.lg-menu-button .lg-menu-glass')?.dataset.glass === 'live'", timeout=15000)
                rbtn = '#sort-menu-test'
                menu.evaluate("(el, id) => el.id = id", rbtn[1:])
                # The panel shows the glass under it, so over the fixed tab bar it follows the bar;
                # away from any fixed glass (here, with the bars gone) scrolling redraws nothing.
                stability(page, rbtn, 'GlassMenu', bars=True)
                page.keyboard.press('Escape')
                page.wait_for_function(SETTLED, arg=rbtn, timeout=5000)
                page.evaluate("document.querySelectorAll('.sc-nav, .sc-tabs').forEach(e => e.style.visibility = 'hidden')")
                page.wait_for_timeout(500)
                stability(page, rbtn, 'GlassMenu')
                alignment(page, rbtn, 'GlassMenu')
                page.click(rbtn)
                page.get_by_role('menuitemcheckbox', name='Oldest').click()
                page.wait_for_selector('text=Sort: Oldest')
                assert not page.evaluate('__moved'), 'the start time of an animation was changed'
                print('  GlassMenu: picks, and the same placement checks')
            assert not errors, errors
        finally:
            browser.close()
print('menu: all passed')
