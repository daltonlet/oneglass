"""Apple's glasses and the controls built to Glisse's specs, on the engine alone
(`playground/controls.html`) and, with --react, in the showcase.

    python tests/controls_browser.py --url http://127.0.0.1:4183 [--react http://127.0.0.1:4174] [--browsers webkit chromium]

It checks:
- materials: a lens with no material is `regular` (σ16 frost), `variant` names Apple's glasses,
  a color `tint` takes the preset's own strength, and `regular`/`clear` size their rim to the glass;
- the switch: 63 x 28 with a 37 x 24 thumb 2 px in, growing to about 58 x 38 while held;
  a drag past half its travel flips it, a shorter one doesn't; Space toggles it;
- the slider: 40 px tall, a 37 x 24 thumb growing to about 57 x 37 while held;
- the segmented control: click, arrow keys, a drag of the selection onto another segment, and its
  form field;
- the stepper's limits (its buttons disable at min and max), checkbox and radio keyboards, and the
  text and search fields' clear button and Escape;
- a link in a button's clothes: it looks and presses the same, isn't dragged away by its address, and
  Enter follows it;
- interactive glass: a press grows the element (CSS `scale`), marks it pressed and thickens its
  veil (`pressed`), and lets go after release; pressing, hovering and typing cost the scene no invalidation.
`--react` runs the showcase's controls: segmented, stepper, a filled button's loading state, the
search field, an interactive card, and a button that is a router's link.
"""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--react')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
args = parser.parse_args()

BOX = "s => { const r = document.querySelector(s).getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height}; }"
INVALIDATIONS = """() => { const s = (window.__engine || window.__glassEngine).stats();
  return Object.values(s.invalidations).reduce((a, b) => a + b, 0); }"""
CAUSES = """() => JSON.stringify((window.__engine || window.__glassEngine).stats().invalidations)"""
# Mean luminance of the middle of a lens's canvas, 0..255.
LUMA = """s => { const c = document.querySelector(s + ' > canvas[data-glass-canvas]');
  const x = c.getContext('2d'), w = c.width, h = c.height;
  const d = x.getImageData(w * 0.3 | 0, h * 0.3 | 0, w * 0.4 | 0, h * 0.4 | 0).data;
  let sum = 0; for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  return sum / (d.length / 4); }"""


def near(a, b, tolerance, label):
    assert abs(a - b) <= tolerance, f'{label}: {a:.2f}, expected {b:.2f} ± {tolerance}'


def live(page, selector):
    page.locator(selector).scroll_into_view_if_needed()
    page.wait_for_function(f"document.querySelector({selector!r}).dataset.glass === 'live'", timeout=8000)


def center(page, selector):
    b = page.evaluate(BOX, selector)
    return b['x'] + b['w'] / 2, b['y'] + b['h'] / 2


def materials(page, name):
    out = page.evaluate("""async () => {
      const m = await import('oneglass');
      const size = {width: 132, height: 79};
      const blur = id => getComputedStyle(document.getElementById(id)).getPropertyValue('--glass-blur');
      return {
        bare: m.resolveMaterial({}, {dark: false}),
        large: m.resolveMaterial({}, {dark: false, size: {width: 300, height: 200}}),
        middle: m.resolveMaterial({}, {dark: false, size: {width: 300, height: 100}}),
        largeOwn: m.resolveMaterial({blur: 3}, {dark: false, size: {width: 300, height: 200}}),
        layered: m.resolveMaterial({variant: 'regular', blur: 20, clarity: 0.2}, {dark: true, size}),
        blurred: m.resolveMaterial({variant: 'regular', blur: 20}, {dark: true, size}),
        tinted: m.resolveMaterial({variant: 'regular', tint: 'rgb(0 136 255)'}, {dark: false}),
        clearDark: m.resolveMaterial({variant: 'clear'}, {dark: true, size}),
        pressed: m.resolveMaterial({variant: 'regular', pressed: true}, {dark: false}),
        own: m.resolveMaterial({variant: 'regular', bevel: 5}, {dark: false, size}),
        round: m.resolveMaterial({}, {dark: false, radius: 20}),
        cut: m.resolveMaterial({}, {dark: false, corners: [20, 20, 8, 8]}),
        even: m.resolveMaterial({}, {dark: false, corners: [9, 9, 9, 9]}),
        set: m.resolveMaterial({radius: 5}, {dark: false, corners: [20, 20, 8, 8]}),
        blurs: [blur('regular'), blur('clear'), blur('field')],
      };
    }""")
    bare, large, dark = out['bare'], out['large'], out['clearDark']
    assert (bare['blur'], bare['lift'], bare['tint']) == (14.3, 0.518, 0), f'{name}: bare material isn\'t regular {bare}'
    assert bare['dome'] == 1 and bare['clarity'] == 0.32 and bare['dispersion'] == 0, f'{name}: regular rim {bare}'
    # The element's radius, as one number or corner by corner; the material's own comes first.
    shapes = {k: (out[k]['radius'], out[k].get('corners')) for k in ('round', 'cut', 'even', 'set')}
    assert shapes == {'round': (20, None), 'cut': (20, [20, 20, 8, 8]), 'even': (9, None), 'set': (5, None)}, f'{name}: corners {shapes}'
    # Regular glass becomes frostier as it grows; what the material sets itself stays.
    # A blur of your own is the blur of everything: Apple's sharp layer would leave text legible over it.
    assert out['blurred']['blur'] == 20 and out['blurred']['clarity'] == 0, f"{name}: its own blur {out['blurred']}"
    assert out['layered']['clarity'] == 0.2, f"{name}: a sharp layer asked for {out['layered']}"
    assert large['blur'] == 18.5 and large['clarityBlur'] == 5 and large['gain'] == 0.59, f'{name}: large regular {large}'
    assert out['largeOwn']['blur'] == 3, f'{name}: a set blur should win over the large glass\'s'
    near(out['middle']['blur'], 16.4, 0.01, f'{name}: regular halfway between small and large')
    assert (large['bevel'], large['refraction']) == (20, -60), f'{name}: the rim stops growing {large}'
    assert out['tinted']['tint'] == 1 and out['tinted']['tintRGB'][2] > 0.99, f'{name}: color tint {out["tinted"]}'
    assert out['tinted']['tintShade'] == 0.4, f'{name}: a color tint keeps the backdrop\'s light'
    near(dark['bevel'], 20, 0.01, f'{name}: clear bevel sized to the glass')
    near(dark['refraction'], -0.6 * 79, 0.01, f'{name}: clear refraction sized to the glass')
    assert out['pressed']['tint'] == 0.4, f'{name}: pressed regular {out["pressed"]["tint"]}'
    assert out['own']['bevel'] == 5, f'{name}: a set bevel should win over the sized rim'
    assert out['blurs'] == ['16.98px', '1.3px', '14.3px'], f'{name}: written blurs {out["blurs"]}'
    print(f'  {name}: materials ok')


def switch(page, name):
    live(page, '#switch-on-glass')
    track = page.evaluate(BOX, '#switch-on')
    thumb = page.evaluate(BOX, '#switch .lg-switch-thumb')
    base = page.evaluate(BOX, '#switch')
    near(track['w'], 63, 0.1, f'{name}: switch width')
    near(track['h'], 28, 0.1, f'{name}: switch height')
    near(thumb['w'], 37, 0.1, f'{name}: thumb width')
    near(thumb['h'], 24, 0.1, f'{name}: thumb height')
    near(thumb['x'] - base['x'], 2, 0.1, f'{name}: thumb inset')
    # Held: it grows evenly to about 58 x 38.
    x, y = center(page, '#switch .lg-switch-thumb')
    page.mouse.move(x, y)
    page.mouse.down()
    page.wait_for_timeout(450)
    held = page.evaluate(BOX, '#switch .lg-switch-thumb')
    near(held['w'], 58, 0.8, f'{name}: held thumb width')
    near(held['h'], 38.3, 0.8, f'{name}: held thumb height')
    # 8 px is short of half the 22 px travel: it stays off.
    page.mouse.move(x + 8, y, steps=4)
    page.mouse.up()
    page.wait_for_timeout(500)
    assert page.get_attribute('#switch', 'aria-checked') == 'false', f'{name}: an 8 px drag flipped the switch'
    # 15 px is past half: it flips.
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 15, y, steps=6)
    page.mouse.up()
    page.wait_for_timeout(500)
    assert page.get_attribute('#switch', 'aria-checked') == 'true', f'{name}: a 15 px drag didn\'t flip the switch'
    page.focus('#switch')
    page.keyboard.press('Space')
    page.wait_for_timeout(300)
    assert page.get_attribute('#switch', 'aria-checked') == 'false', f'{name}: Space didn\'t toggle'
    print(f'  {name}: switch ok')


def slider(page, name):
    live(page, '#slider-glass')
    root = page.evaluate(BOX, '#slider-root')
    thumb = page.evaluate(BOX, '#slider-root .lg-slider-thumb')
    near(root['h'], 40, 0.1, f'{name}: slider height')
    near(thumb['w'], 37, 0.1, f'{name}: slider thumb width')
    near(thumb['h'], 24, 0.1, f'{name}: slider thumb height')
    x, y = center(page, '#slider-root .lg-slider-thumb')
    page.mouse.move(x, y)
    page.mouse.down()
    page.wait_for_timeout(450)
    held = page.evaluate(BOX, '#slider-root .lg-slider-thumb')
    near(held['w'], 57.4, 1, f'{name}: held slider thumb width')
    near(held['h'], 37.2, 1, f'{name}: held slider thumb height')
    page.mouse.up()
    print(f'  {name}: slider ok')


def segmented(page, name):
    live(page, '#segment-glass')
    checked = "() => document.querySelector('#segmented [aria-checked=true]').textContent"
    page.click('#segmented [data-value=month]')
    page.wait_for_timeout(300)
    assert page.evaluate(checked) == 'Month', f'{name}: click didn\'t select Month'
    assert page.input_value('#segmented-field') == 'month', f'{name}: form field {page.input_value("#segmented-field")}'
    page.keyboard.press('ArrowLeft')
    page.wait_for_timeout(300)
    assert page.evaluate(checked) == 'Week', f'{name}: ArrowLeft didn\'t select Week'
    # Press the selection (Week) and drag it onto Day.
    wx, wy = center(page, '#segmented [data-value=week]')
    dx, _ = center(page, '#segmented [data-value=day]')
    page.mouse.move(wx, wy)
    page.mouse.down()
    page.mouse.move(dx, wy, steps=10)
    page.wait_for_timeout(250)
    page.mouse.up()
    page.wait_for_timeout(500)
    assert page.evaluate(checked) == 'Day', f'{name}: dragging the selection didn\'t land on Day'
    assert page.text_content('#segmented-value') == 'Day', f'{name}: change wasn\'t called'
    thumb = page.evaluate(BOX, '#segmented .lg-segmented-thumb')
    day = page.evaluate(BOX, '#segmented [data-value=day]')
    near(thumb['x'], day['x'] + 2, 0.6, f'{name}: selection settled under Day')
    print(f'  {name}: segmented ok')


def stepper(page, name):
    up, down = '#stepper [data-step=up]', '#stepper [data-step=down]'
    for _ in range(3):
        page.click(up)
    assert page.text_content('#stepper-value') == '5', f'{name}: stepper value {page.text_content("#stepper-value")}'
    assert page.is_disabled(up), f'{name}: + should disable at max'
    for _ in range(6):
        if not page.is_disabled(down):
            page.click(down)
    assert page.text_content('#stepper-value') == '0', f'{name}: stepper value {page.text_content("#stepper-value")}'
    assert page.is_disabled(down), f'{name}: − should disable at min'
    print(f'  {name}: stepper ok')


def choices(page, name):
    page.focus('#check')
    page.keyboard.press('Space')
    assert not page.is_checked('#check'), f'{name}: Space didn\'t uncheck'
    page.focus('input[name=size][value=s]')
    page.keyboard.press('ArrowRight')
    assert page.is_checked('input[name=size][value=l]'), f'{name}: ArrowRight didn\'t move the radio'
    print(f'  {name}: choices ok')


def fields(page, name):
    live(page, '#input')
    before = page.evaluate(INVALIDATIONS)
    page.click('#input-box')
    page.keyboard.type('Glass')
    assert page.get_attribute('#input', 'data-filled') == '', f'{name}: field not marked filled'
    page.click('#input .lg-input-clear')
    assert page.input_value('#input-box') == '', f'{name}: clear button left text'
    assert page.evaluate("document.activeElement.id") == 'input-box', f'{name}: focus left the field'
    assert page.get_attribute('#input', 'data-filled') is None, f'{name}: still marked filled'
    page.click('#search-box')
    page.keyboard.type('lens')
    page.keyboard.press('Escape')
    assert page.input_value('#search-box') == '', f'{name}: Escape didn\'t clear the search'
    page.wait_for_timeout(200)
    after = page.evaluate(INVALIDATIONS)
    assert after == before, f'{name}: typing invalidated the scene ({after - before})'
    print(f'  {name}: fields ok')


def interactive(page, name, selector='#regular', canvas=True):
    live(page, selector)
    page.wait_for_timeout(400)
    rest = page.evaluate(LUMA, selector) if canvas else 0
    before = page.evaluate(INVALIDATIONS)
    causes = page.evaluate(CAUSES)
    x, y = center(page, selector)
    page.mouse.move(x - 30, y - 20)
    page.mouse.move(x, y, steps=4)
    page.mouse.down()
    page.wait_for_timeout(650)
    scale = page.evaluate(f"getComputedStyle(document.querySelector({selector!r})).scale")
    sx = float(scale.split()[0]) if scale not in ('none', '') else 1
    assert sx > 1.01, f'{name}: press didn\'t grow it (scale {scale})'
    assert page.get_attribute(selector, 'data-pressed') == '', f'{name}: not marked pressed'
    if canvas:
        pressed = page.evaluate(LUMA, selector)
        # Pressed, the veil thickens toward a light gray: lighter over a dark backdrop, a touch
        # darker over a white one.
        assert abs(pressed - rest) > 1.5, f'{name}: pressed veil didn\'t change ({rest:.1f} → {pressed:.1f})'
    page.mouse.up()
    page.wait_for_timeout(1200)
    scale = page.evaluate(f"getComputedStyle(document.querySelector({selector!r})).scale")
    assert scale in ('none', ''), f'{name}: still scaled after release ({scale})'
    assert page.get_attribute(selector, 'data-pressed') is None, f'{name}: still marked pressed'
    after = page.evaluate(INVALIDATIONS)
    assert after == before, f'{name}: pressing and hovering invalidated the scene ({causes} → {page.evaluate(CAUSES)})'
    print(f'  {name}: interactive ok')


LOOK = """s => { const at = document.querySelector(s), c = getComputedStyle(at), r = at.getBoundingClientRect();
  return [Math.round(r.height), c.color, c.fontSize, c.lineHeight, c.borderRadius, c.textDecorationLine, c.boxShadow, c.cursor]; }"""


def link(page, name):
    live(page, '#button-link')
    # A page that underlines its links under the pointer.
    page.add_style_tag(content='a:hover { text-decoration: underline }')
    page.hover('#button-link')
    a, b = page.evaluate(LOOK, '#button-link'), page.evaluate(LOOK, '#button-glass')
    assert a == b, f'{name}: a link looks different from a button: {a} {b}'
    interactive(page, f'{name} link', '#button-link', canvas=False)
    assert page.evaluate('location.hash') == '#button-stage', f'{name}: the link wasn\'t followed'
    page.evaluate("location.hash = ''")
    # Pulled about, a link would be dragged by its address, which cancels the press.
    x, y = center(page, '#button-link')
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 12, y + 6, steps=8)
    page.wait_for_timeout(200)
    assert page.get_attribute('#button-link', 'data-pressed') == '', f'{name}: dragging a link let go of it'
    page.mouse.move(x, y, steps=4)
    page.mouse.up()
    page.evaluate("location.hash = ''")
    page.focus('#button-link')
    page.keyboard.press('Enter')
    page.wait_for_function("location.hash === '#button-stage'", timeout=2000)
    page.mouse.move(5, 5)
    print(f'  {name}: a link as a button ok')


def guarded(page, name):
    """Turbopack compiles light-dark() away, and the controls' colors with it, outside an @supports that asks for it."""
    loose = page.evaluate("""() => {
      const loose = [], walk = (rules, safe) => { for (const r of rules) {
        if (r.cssRules?.length) walk(r.cssRules, safe || (r instanceof CSSSupportsRule && r.conditionText.includes('light-dark(')));
        if (!safe && r.style?.cssText.includes('light-dark(')) loose.push(r.selectorText);
      } };
      const sheets = [...document.styleSheets].filter((s) => s.href?.includes('controls.css') || s.ownerNode.id === 'oneglass-fallback');
      sheets.forEach((s) => walk(s.cssRules, false));
      return { sheets: sheets.length, loose };
    }""")
    assert loose == {'sheets': 2, 'loose': []}, f'{name}: light-dark() outside @supports: {loose}'
    print(f'  {name}: light and dark colors survive bundlers ok')


def vanilla(browser, name):
    page = browser.new_page(viewport={'width': 1100, 'height': 900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(args.url.rstrip('/') + '/playground/controls.html')
    page.wait_for_function("window.__controls", timeout=8000)
    guarded(page, name)
    materials(page, name)
    switch(page, name)
    slider(page, name)
    segmented(page, name)
    stepper(page, name)
    choices(page, name)
    fields(page, name)
    interactive(page, name)
    link(page, name)
    assert not errors, f'{name}: page errors {errors}'
    page.close()


def react(browser, name):
    page = browser.new_page(viewport={'width': 1200, 'height': 900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(args.react.rstrip('/') + '/showcase')
    # The press first: the other controls change layout for a while after (a saving button's width
    # springs back), which can invalidate the scene during the press's window.
    page.wait_for_selector('.press-card')
    page.locator('.press-card').first.scroll_into_view_if_needed()
    page.evaluate("document.querySelector('.press-card').id = 'press-card'")
    interactive(page, f'{name} react', '#press-card')
    page.wait_for_selector('.lg-segmented')
    page.locator('.lg-segmented').scroll_into_view_if_needed()
    page.wait_for_function("document.querySelector('.lg-segmented').dataset.glass === 'live'", timeout=8000)
    page.click('.lg-segmented [data-value=Month]')
    page.wait_for_function("[...document.querySelectorAll('.part-caption')].some(e => e.textContent === 'Showing month')", timeout=3000)
    up = '.lg-stepper [data-step=up]'
    page.locator(up).scroll_into_view_if_needed()
    page.click(up)
    page.wait_for_function("[...document.querySelectorAll('.part-caption')].some(e => e.textContent.trim() === '3 guests')", timeout=3000)
    save = page.locator('.lg-button[data-variant=filled]', has_text='Save')
    save.scroll_into_view_if_needed()
    save.click()
    page.wait_for_selector('.lg-button[data-loading]', timeout=2000)
    search = page.locator('.lg-input input[type=search]')
    search.scroll_into_view_if_needed()
    search.click()
    page.keyboard.type('glass')
    page.wait_for_selector('.lg-input[data-filled]', timeout=2000)
    page.click('.lg-input[data-filled] .lg-input-clear')
    assert search.input_value() == '', f'{name} react: clear left text'
    # Last: a button that is Next's Link, which goes without loading the page again.
    away = page.locator('a.lg-button[href="/sandbox"]')
    away.scroll_into_view_if_needed()
    page.wait_for_function("document.querySelector('a.lg-button[href=\"/sandbox\"]').dataset.glass === 'live'", timeout=8000)
    assert away.get_attribute('type') is None, f'{name} react: a link with a type'
    page.evaluate('window.__same = true')
    away.click()
    page.wait_for_url('**/sandbox', timeout=20000)
    assert page.evaluate('window.__same'), f'{name} react: the link loaded the page again'
    assert not [e for e in errors if 'Load cannot follow' not in e and 'cancelled' not in e], f'{name} react: page errors {errors}'
    print(f'  {name} react: ok')
    page.close()


with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        print(name)
        vanilla(browser, name)
        if args.react:
            react(browser, name)
        browser.close()
print('controls: all passed')
