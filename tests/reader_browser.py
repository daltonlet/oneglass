"""Scene reader fidelity: python tests/reader_browser.py --url http://127.0.0.1:4183 [--browsers webkit chromium].

playground/reader.html puts one CSS feature in each tile (box shadows, inset shadows, conic
gradients, url() backgrounds, positioned pseudo-elements, filters, text shadows and spacing, 2D transforms,
Tailwind's calc()/percent translate and scale, inline SVG, gradient text, and a paused animation) under a lens in inspection mode
with every optical effect off, so the lens shows the page the engine rebuilt, 1:1. Each tile is
screenshotted with the lens and again with its canvas hidden (the browser's own drawing), and the
two are compared. Where the canvas has no `filter` (WebKit), the reader applies filters to the
layer's pixels itself; those tiles are required everywhere.
"""
import argparse
import io
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops, ImageFilter

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
args = parser.parse_args()

TILES = ['shadow', 'inset', 'conic', 'repeating-conic', 'image', 'cover', 'pseudo', 'filter', 'filters', 'dots', 'idle-filter', 'blur', 'filter-scaled', 'filter-inside', 'text-shadow', 'rotated-shadow', 'spacing', 'rotate', 'scale', 'skew', 'nested', 'tw-translate', 'svg-icons', 'svg-paint', 'svg-mask', 'svg-use', 'svg-dash', 'wrapped', 'borders', 'filter-faint', 'mask-fade', 'mask-ring', 'gradient-text', 'image-filter', 'spin']
NEEDS_CANVAS_FILTER = {'filter', 'filters', 'blur', 'filter-scaled', 'filter-inside', 'image-filter'}


def compare(a: Image.Image, b: Image.Image):
    diff = ImageChops.difference(a.convert('RGB'), b.convert('RGB')).convert('L')
    pixels = diff.width * diff.height
    values = diff.tobytes()
    mean = sum(values) / pixels
    off = sum(1 for v in values if v > 40) / pixels
    return mean, off


def bumps(a: Image.Image, b: Image.Image):
    """The most the difference between them changes over 20 pixels, noise evened out: blocks in what should be smooth."""
    even = lambda image: image.convert('RGB').filter(ImageFilter.BoxBlur(3))
    a, b = even(a), even(b)
    most = 0
    for one, other in zip(a.split(), b.split()):
        d = ImageChops.subtract(one, other, 1, 128)
        inner = lambda x, y: d.crop((30 + x, 30 + y, d.width - 50 + x, d.height - 50 + y))
        most = max(most, *(ImageChops.difference(inner(0, 0), inner(x, y)).getextrema()[1] for x, y in ((20, 0), (0, 20))))
    return most


with sync_playwright() as playwright:
    failed = []
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:
            page = browser.new_page(viewport={'width': 900, 'height': 900}, device_scale_factor=2)
            page.goto(f'{args.url}/playground/reader.html')
            page.wait_for_function('window.__reader', timeout=15000)
            has_filter = page.evaluate("'filter' in document.createElement('canvas').getContext('2d')")
            # The engine sets its canvas's visibility as it presents, so hide it with a rule it can't undo.
            page.add_style_tag(content='.hide-glass canvas { visibility: hidden !important; }')
            for tile in TILES:
                lens = page.locator(f'#{tile} .lens')
                lens.scroll_into_view_if_needed()
                # Lenses draw only on screen.
                page.wait_for_function(f"document.querySelector('#{tile} .lens').dataset.glass === 'live'", timeout=15000)
                page.wait_for_timeout(700)
                clip = lens.bounding_box()
                rebuilt = Image.open(io.BytesIO(page.screenshot(clip=clip)))
                page.evaluate(f"document.querySelector('#{tile} .lens').classList.add('hide-glass')")
                page.wait_for_timeout(100)
                native = Image.open(io.BytesIO(page.screenshot(clip=clip)))
                page.evaluate(f"document.querySelector('#{tile} .lens').classList.remove('hide-glass')")
                mean, off = compare(rebuilt, native)
                required = True
                uneven = bumps(rebuilt, native) if tile == 'filter-faint' else 0
                ok = mean < 4 and off < 0.02 and uneven <= 3
                print(f"{name:8s} {tile:16s} mean diff {mean:5.2f} · {off * 100:5.2f}% off{f' · uneven by {uneven}' if uneven else ''} {'ok' if ok else 'FAIL'}" + ('' if has_filter or tile not in NEEDS_CANVAS_FILTER else ' (filter applied to pixels)'))
                if not ok and required:
                    failed.append(f'{name} {tile}')
            # Animated content: the glass follows a running animation, and ends on its final state.
            shot = lambda tile, hide=False: Image.open(io.BytesIO(page.screenshot(clip=page.locator(f'#{tile} .lens').bounding_box())))
            page.locator('#spin .lens').scroll_into_view_if_needed()
            page.evaluate("document.querySelector('#spin .card').style.animationPlayState = 'running'")
            page.wait_for_timeout(400)
            frames = []
            for _ in range(3):
                frames.append(shot('spin'))
                page.wait_for_timeout(250)
            moving = min(compare(frames[i], frames[i + 1])[0] for i in range(2))
            page.evaluate("document.querySelector('#spin .card').style.animationPlayState = 'paused'")
            page.wait_for_timeout(700)
            rebuilt = shot('spin')
            page.evaluate("document.querySelector('#spin .lens').classList.add('hide-glass')")
            page.wait_for_timeout(100)
            native = shot('spin')
            page.evaluate("document.querySelector('#spin .lens').classList.remove('hide-glass')")
            mean, off = compare(rebuilt, native)
            ok = moving > 1 and mean < 4 and off < 0.02
            print(f"{name:8s} {'spin running':16s} glass changed between frames by {moving:5.2f}; paused: mean diff {mean:5.2f} · {off * 100:5.2f}% off {'ok' if ok else 'FAIL'}")
            if not ok:
                failed.append(f'{name} spin running')
            # A transform transition, as Tailwind's transition-transform with a hover scale.
            page.locator('#rotate .lens').scroll_into_view_if_needed()
            page.evaluate("const c = document.querySelector('#rotate .card'); c.style.transition = 'transform 0.6s ease'; c.getBoundingClientRect(); c.style.transform = 'rotate(-20deg) scale(1.2)'")
            page.wait_for_timeout(100)
            # No screenshot in this window: Playwright adds a style to the page for each one, a
            # real change that invalidates the scene.
            started = page.evaluate('window.__reader.engine.stats()')
            page.wait_for_timeout(250)
            stats = page.evaluate('window.__reader.engine.stats()')
            during = {k: v - started['invalidations'].get(k, 0) for k, v in stats['invalidations'].items() if v != started['invalidations'].get(k, 0)}
            followedFrames = stats['animatedFrames'] - started['animatedFrames']
            middle = shot('rotate')
            page.wait_for_timeout(900)
            rebuilt = shot('rotate')
            page.evaluate("document.querySelector('#rotate .lens').classList.add('hide-glass')")
            page.wait_for_timeout(100)
            native = shot('rotate')
            page.evaluate("document.querySelector('#rotate .lens').classList.remove('hide-glass')")
            mean, off = compare(rebuilt, native)
            followed = compare(middle, rebuilt)[0]
            # Following it is damage, not invalidation.
            ok = followed > 1 and mean < 4 and off < 0.02 and followedFrames > 0 and not during
            print(f"{name:8s} {'transition':16s} mid-way differed by {followed:5.2f}; ended: mean diff {mean:5.2f} · {off * 100:5.2f}% off · {followedFrames} frames followed in 250 ms{' · invalidated ' + str(during) if during else ''} {'ok' if ok else 'FAIL'}")
            if not ok:
                failed.append(f'{name} transition')
        finally:
            browser.close()
    assert not failed, f'reader fidelity failed: {failed}'
    print('reader passed')
