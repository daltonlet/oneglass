"""Run against the vanilla playground: python tests/tabbar_browser.py [--url URL] [--browsers webkit chromium]."""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4173/playground/tabbar.html?tuner=off')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
args = parser.parse_args()

with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:
            mobile = {'has_touch': True, 'is_mobile': True} if name == 'chromium' else {}
            page = browser.new_page(viewport={'width': 430, 'height': 860}, device_scale_factor=2, **mobile)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(args.url)
            # Two fixed lenses in one engine: the title bar and the tab bar.
            page.wait_for_function("document.getElementById('tabbar').dataset.glass==='live' && document.getElementById('topbar').dataset.glass==='live'", timeout=10000)
            surface = page.evaluate("""()=>{const h=document.getElementById('tabbar'),s=h.querySelector('[data-glass-surface]');
              const a=h.getBoundingClientRect(),b=s.getBoundingClientRect();return {over:a.top-b.top, clear:innerHeight-b.bottom, presentation:s.querySelector('canvas').dataset.presentation}}""")
            assert surface['over'] > 0, ('the canvas should extend beyond the bar for the lens', surface)
            # iOS Safari reserves a strip under its toolbar when a fixed element ends within ~3 px of
            # the viewport's bottom; the renderer keeps its canvas at least 8 px clear.
            assert surface['clear'] >= 8, ('the canvas must stay clear of the viewport bottom', surface)
            selected = lambda: page.evaluate("[...document.querySelectorAll('.lg-tab')].findIndex(b=>b.getAttribute('aria-selected')==='true')")
            assert selected() == 0
            box = page.locator('#tabbar').bounding_box()
            y, slot = box['y'] + box['height'] / 2, box['width'] / 4
            # Press the second tab, drag one slot right, release: the third tab is selected.
            page.mouse.move(box['x'] + slot * 1.5, y)
            page.mouse.down()
            page.wait_for_timeout(300)
            for i in range(1, 11):
                page.mouse.move(box['x'] + slot * 1.5 + i * slot / 10, y)
                page.wait_for_timeout(16)
            page.mouse.up()
            page.wait_for_function("document.getElementById('section-title').textContent==='Activity'")
            assert selected() == 2
            # A tap selects directly.
            page.mouse.click(box['x'] + slot * 0.5, y)
            page.wait_for_function("document.getElementById('section-title').textContent==='Home'")
            # Arrow keys move selection and focus; End jumps to the last tab.
            page.locator('.lg-tab').nth(0).focus()
            page.keyboard.press('ArrowRight')
            assert selected() == 1 and page.evaluate("document.activeElement.textContent") == 'Messages'
            page.keyboard.press('End')
            assert selected() == 3
            stats = page.evaluate("import('/playground/tabbar.ts').then(m=>m.engine.stats())")
            assert stats['presented'] > 10, stats
            if name == 'chromium':
                # Touch drives the native scroller: a two-slot drag left from the last tab.
                cdp = page.context.new_cdp_session(page)
                touch = lambda kind, x: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': x, 'y': y}]})
                # Scrolling the tab bar's own controller must not invalidate the page: a small
                # drag that stays on the same tab reads the scene zero times.
                page.wait_for_timeout(1500)  # let the previous tab's content finish painting
                before = page.evaluate("import('/playground/tabbar.ts').then(m=>m.engine.stats().sceneReads)")
                start = box['x'] + slot * 3.5
                touch('touchStart', start)
                for i in range(1, 9):
                    touch('touchMove', start - i * slot * 0.03)
                    page.wait_for_timeout(16)
                page.wait_for_timeout(250)
                touch('touchEnd', start)
                page.wait_for_timeout(600)
                reads = page.evaluate("import('/playground/tabbar.ts').then(m=>m.engine.stats().sceneReads)") - before
                assert reads == 0 and selected() == 3, ('controller scroll invalidated the scene', reads, selected())
                touch('touchStart', start)
                page.wait_for_timeout(200)
                for i in range(1, 25):
                    touch('touchMove', start - i * slot * 2 / 24)
                    page.wait_for_timeout(16)
                # Hold still before lifting, so native momentum does not fling past the target.
                touch('touchMove', start - slot * 2)
                page.wait_for_timeout(250)
                touch('touchEnd', start - slot * 2)
                page.wait_for_function("document.getElementById('section-title').textContent==='Messages'")
                assert selected() == 1
            assert not errors, errors
            print(name, 'tab bar passed', surface['presentation'], stats['presented'], 'frames', flush=True)
        finally:
            browser.close()
