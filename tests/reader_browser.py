"""Scene reader fidelity: python tests/reader_browser.py --url http://127.0.0.1:4183 [--browsers webkit chromium].

playground/reader.html puts one CSS feature in each tile (box shadows, inset shadows, conic
gradients, url() backgrounds, positioned pseudo-elements, filters, text shadows and spacing, 2D transforms) under a lens in inspection mode
with every optical effect off, so the lens shows the page the engine rebuilt, 1:1. Each tile is
screenshotted with the lens and again with its canvas hidden (the browser's own drawing), and the
two are compared. Where the canvas has no `filter` (WebKit), the reader applies filters to the
layer's pixels itself; those tiles are required everywhere.
"""
import argparse
import io
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
args = parser.parse_args()

TILES = ['shadow', 'inset', 'conic', 'repeating-conic', 'image', 'cover', 'pseudo', 'filter', 'filters', 'blur', 'text-shadow', 'rotated-shadow', 'spacing', 'rotate', 'scale', 'skew', 'nested']
NEEDS_CANVAS_FILTER = {'filter', 'filters', 'blur'}


def compare(a: Image.Image, b: Image.Image):
    diff = ImageChops.difference(a.convert('RGB'), b.convert('RGB')).convert('L')
    pixels = diff.width * diff.height
    values = diff.tobytes()
    mean = sum(values) / pixels
    off = sum(1 for v in values if v > 40) / pixels
    return mean, off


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
                ok = mean < 4 and off < 0.02
                print(f"{name:8s} {tile:16s} mean diff {mean:5.2f} · {off * 100:5.2f}% off {'ok' if ok else 'FAIL'}" + ('' if has_filter or tile not in NEEDS_CANVAS_FILTER else ' (filter applied to pixels)'))
                if not ok and required:
                    failed.append(f'{name} {tile}')
        finally:
            browser.close()
    assert not failed, f'reader fidelity failed: {failed}'
    print('reader passed')
