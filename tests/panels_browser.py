"""What opens over the page (playground/panels.html): bindDialog's alert and sheet, bindPopover's
popover and action sheet, bindSelect, and the toolbar and page control beside them.

    python tests/panels_browser.py --url http://127.0.0.1:4183 [--react http://127.0.0.1:4174] [--browsers webkit chromium]

For each panel: its glass is live within a few frames of opening, moves with it on the compositor
(only `transform` and `opacity` animate), shows the page's other glass under it, and opening costs
no full invalidation and a handful of sheets. Nothing in it makes iOS Safari cut the page off at its
toolbars (a backdrop, or something fixed crossing the bottom edge). Then the rules of each: focus goes in and comes back,
Escape, a press outside, the page behind stays put, a sheet follows a drag and leaves on a flick or
past halfway but not when a slider in it is dragged, the action sheet opens over its button, and the select keeps its form field, its
checkmark and its keys in step. The press that closes a popover, menu, select or action sheet does nothing to what it
lands on (`absorb`), while a script's click, the keyboard and a swipe still get through. At the bottom of a phone's
screen a sheet's lower corners run alongside the screen's, in its CSS and in its glass, and only there (`corners`). When what's fixed moves
some time after the screen has changed width, as when an iPhone Duo folds, its glass and menus go along (`fold`).
`--react` runs the showcase's own panels.
"""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--react')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
parser.add_argument('--only', nargs='+', help='opening edges alert sheet anchored select bars absorb inside touch corners fold')
parser.add_argument('--verbose', action='store_true')
args = parser.parse_args()

HOSTS = {'alert': '#alert .lg-dialog-panel', 'sheet': '#sheet .lg-dialog-panel', 'actions': '#actions',
         'popover': '#popover', 'menu': '#menu', 'select': '#select'}
BOX = "s => { const r = document.querySelector(s).getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right}; }"
# Open one and watch it: frames until its glass is live, what animates, and the engine's work.
OPEN = """async ([name, selector]) => {
  const panel = document.querySelector(selector), glass = panel.querySelector('[data-lens]');
  const full = s => Object.values(s.invalidations).reduce((n, v) => n + v, 0);
  const before = JSON.parse(JSON.stringify(__engine.stats()));
  __panels[name].set(true);
  const props = new Set();
  for (const a of panel.getAnimations()) for (const k of a.effect.getKeyframes()) for (const p in k)
    if (!['offset', 'easing', 'composite', 'computedOffset'].includes(p)) props.add(p);
  let live = 0, frames = 0;
  const end = performance.now() + 700;
  while (performance.now() < end) {
    await new Promise(r => requestAnimationFrame(r));
    frames++;
    const c = glass.querySelector('canvas');
    if (!live && glass.dataset.glass === 'live' && c && c.style.visibility !== 'hidden') live = frames;
  }
  const after = __engine.stats(), c = glass.querySelector('canvas').getBoundingClientRect(), p = panel.getBoundingClientRect();
  return {props: [...props], live, uploads: after.uploads - before.uploads, invalidations: full(after) - full(before),
    off: Math.max(Math.abs(c.x - p.x), Math.abs(c.y - p.y), Math.abs(c.width - p.width), Math.abs(c.height - p.height))};
}"""


def near(value, expected, slack, what):
    assert abs(value - expected) <= slack, f'{what}: {value:.2f}, expected {expected} ± {slack}'


def closed(page, name):
    page.evaluate('name => __panels[name].set(false)', name)
    gone(page, name)


def gone(page, name):
    page.wait_for_function("([name, s]) => !__panels[name].open && !document.querySelector(s).getBoundingClientRect().width",
                           arg=[name, HOSTS[name]], timeout=3000)


def log(page, text):
    page.wait_for_function("t => document.getElementById('log').textContent === t", arg=text, timeout=3000)


def opening(page, name):
    for panel, selector in HOSTS.items():
        for again in (False, True):
            run = page.evaluate(OPEN, [panel, selector])
            what = f'{name} {panel}{" again" if again else ""}'
            assert set(run['props']) <= {'transform', 'opacity'} and run['props'], f'{what}: animates {run}'
            assert 0 < run['live'] <= 8, f'{what}: glass late {run}'
            assert run['off'] < 1, f'{what}: glass off its panel {run}'
            assert run['invalidations'] == 0, f'{what}: opening invalidated the scene {run}'
            assert run['uploads'] <= 12, f'{what}: opening repainted too much {run}'
            closed(page, panel)
    print(f'  {name}: every panel opens with its glass, on the compositor, and repaints little')


# What iOS Safari looks for before it cuts the page off at its toolbars: something fixed at the middle
# of the bottom edge (looking up from what's there), or a backdrop over the whole screen.
EDGES = """async ([name, selector]) => {
  const panel = document.querySelector(selector), top = panel.closest('dialog,[popover]') ?? panel, y = scrollY;
  __panels[name].set(true);
  const eased = panel.getAnimations().flatMap(a => [a.effect.getTiming().easing, ...a.effect.getKeyframes().map(k => k.easing)]);
  const fixed = new Set();
  const end = performance.now() + 900;
  while (performance.now() < end) {
    for (const hit of document.elementsFromPoint(innerWidth / 2, innerHeight - 3))
      if (top.contains(hit)) for (let e = hit; e && e !== document.body; e = e.parentElement)
        if (getComputedStyle(e).position === 'fixed') fixed.add(e.className || e.id);
    await new Promise(r => requestAnimationFrame(r));
  }
  return {backdrop: getComputedStyle(top, '::backdrop').display, linear: eased.filter(e => e.includes('linear(')).length,
    fixed: [...fixed], scrolled: scrollY - y, held: getComputedStyle(panel.parentElement).position};
}"""


def edges(page, name):
    for panel, selector in HOSTS.items():
        run = page.evaluate(EDGES, [panel, selector])
        assert run['backdrop'] == 'none', f'{name} {panel}: its backdrop covers the screen, and iOS Safari cuts the page off {run}'
        assert not run['fixed'], f'{name} {panel}: something fixed crosses the bottom edge {run}'
        # Safari runs `linear()` easings on the main thread, at the page's rate.
        assert not run['linear'], f'{name} {panel}: an easing the compositor cannot run in Safari {run}'
        assert run['scrolled'] == 0, f'{name} {panel}: opening scrolled the page {run}'
        if panel == 'sheet':
            assert run['held'] == 'fixed', f'{name}: a sheet at rest is fixed to the screen {run}'
        closed(page, panel)
    print(f'  {name}: the page keeps the whole screen, and Safari can run every motion on the compositor')


def alert(page, name):
    page.click('#ask')
    log(page, 'alert open')
    page.wait_for_timeout(500)
    box, view = page.evaluate(BOX, HOSTS['alert']), page.viewport_size
    near(box['w'], 320, 0.5, f'{name}: alert width')
    near(box['x'] + box['w'] / 2, view['width'] / 2, 1, f'{name}: alert centered')
    near(box['y'] + box['h'] / 2, view['height'] / 2, 1, f'{name}: alert centered')
    # Pressed open, the panel has focus, so no button is ringed as if it had been chosen.
    assert page.evaluate("document.activeElement.matches('#alert .lg-dialog-panel')"), f'{name}: a pressed alert focuses its panel'
    assert page.get_attribute('#alert', 'role') == 'alertdialog', f'{name}: an alert that has to be answered'
    # It has to be answered: a press outside does nothing, and the page behind doesn't scroll.
    top = page.evaluate('scrollY')
    page.mouse.move(20, 200)
    page.mouse.wheel(0, 300)
    page.mouse.click(20, 200)
    page.wait_for_timeout(250)
    assert page.evaluate('__panels.alert.open'), f'{name}: a press outside closed the alert'
    assert page.evaluate('scrollY') == top, f'{name}: the page scrolled behind the alert'
    # Escape presses Cancel.
    page.evaluate("document.querySelector('#alert [data-role=cancel]').addEventListener('click', () => window.__canceled = true)")
    page.keyboard.press('Escape')
    log(page, 'alert closed')
    gone(page, 'alert')
    assert page.evaluate('window.__canceled'), f'{name}: Escape should press Cancel'
    page.focus('#ask')
    page.keyboard.press('Enter')
    log(page, 'alert open')
    assert page.evaluate("document.activeElement.matches('#alert .lg-action')"), f'{name}: from the keyboard, a button has focus'
    page.click('#alert [data-role=destructive]')
    gone(page, 'alert')
    assert page.evaluate("document.activeElement.id") == 'ask', f'{name}: focus should return to the button'
    print(f'  {name}: alert ok')


def sheet(page, name):
    def grab():
        box = page.evaluate(BOX, '#sheet .lg-sheet-grabber')
        return box['x'] + box['w'] / 2, box['y'] + box['h'] / 2

    def opened():
        page.click('#slide')
        log(page, 'sheet open')
        page.wait_for_timeout(700)
        return page.evaluate(BOX, HOSTS['sheet'])

    rest = opened()
    near(page.viewport_size['height'] - rest['b'], 8, 0.5, f'{name}: sheet inset')
    # Out of sight, it's gone: until then the page under it takes no taps.
    late = page.evaluate("""() => new Promise(done => { const d = document.getElementById('sheet'), p = d.querySelector('.lg-dialog-panel'); let out;
      __panels.sheet.set(false);
      const look = () => { const now = performance.now(), top = p.getBoundingClientRect().top;
        if (!d.open) return done(out ? now - out : 0);
        if (top > innerHeight - 2) out ??= now; requestAnimationFrame(look); }; look(); })""")
    assert late < 100, f'{name}: the page was blocked {late:.0f} ms after the sheet had left'
    opened()
    x, y = grab()
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x, y + 90, steps=6)
    page.wait_for_timeout(120)
    held = page.evaluate(BOX, HOSTS['sheet'])
    near(held['y'] - rest['y'], 90, 1.5, f'{name}: sheet follows the drag')
    page.wait_for_timeout(150)
    page.mouse.up()
    page.wait_for_timeout(600)
    near(page.evaluate(BOX, HOSTS['sheet'])['y'], rest['y'], 0.5, f'{name}: a short drag springs back')
    # Up, it only stretches.
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x, y - 120, steps=6)
    page.wait_for_timeout(100)
    up = rest['y'] - page.evaluate(BOX, HOSTS['sheet'])['y']
    assert 5 < up < 60, f'{name}: pulled up by {up:.1f}'
    page.mouse.move(x, y, steps=2)
    # Past halfway it leaves.
    page.mouse.move(x, y + rest['h'] * 0.65, steps=8)
    page.wait_for_timeout(150)
    page.mouse.up()
    log(page, 'sheet closed')
    gone(page, 'sheet')
    # A flick is enough.
    opened()
    x, y = grab()
    page.mouse.move(x, y)
    page.mouse.down()
    for i in range(1, 6):
        page.mouse.move(x, y + 24 * i)
        page.wait_for_timeout(8)
    page.mouse.up()
    log(page, 'sheet closed')
    gone(page, 'sheet')
    # A press outside, and Escape.
    opened()
    page.mouse.click(20, 60)
    gone(page, 'sheet')
    opened()
    page.keyboard.press('Escape')
    gone(page, 'sheet')
    # Reversed halfway, it carries on from where it was.
    page.evaluate('__panels.sheet.set(true)')
    page.wait_for_timeout(120)
    jump = page.evaluate("""s => { const p = document.querySelector(s), y = p.getBoundingClientRect().y;
      __panels.sheet.set(false); return Math.abs(p.getBoundingClientRect().y - y); }""", HOSTS['sheet'])
    assert jump < 3, f'{name}: reversing jumped {jump:.1f} px'
    gone(page, 'sheet')
    print(f'  {name}: sheet ok')


# The sharpest step between neighboring pixels in a band of a lens's own drawing.
SHARPEST = """([s, top, tall]) => { const c = document.querySelector(s + ' canvas'), o = document.createElement('canvas');
  o.width = c.width; o.height = c.height; const x = o.getContext('2d'); x.drawImage(c, 0, 0);
  const w = Math.round(c.width * .6), h = Math.round(c.height * tall), d = x.getImageData(c.width * .2, c.height * top, w, h).data;
  let most = 0; for (let y = 0; y < h; y++) for (let i = 1; i < w; i++) most = Math.max(most, Math.abs(d[(y * w + i) * 4 + 1] - d[(y * w + i - 1) * 4 + 1]));
  return most; }"""


def inside(browser, name):
    """Glass among a panel's content sits on the panel's glass, not on the sharp page under it."""
    page = browser.new_page(viewport={'width': 440, 'height': 900}, device_scale_factor=2)
    page.goto(args.url.rstrip('/') + '/playground/panels.html?scheme=light&field')
    page.wait_for_function("window.__panels && document.querySelector('#ask').dataset.glass === 'live'", timeout=8000)
    page.wait_for_timeout(500)
    for panel, lens, box in (('alert', '#field', '#field'), ('sheet', '#level-glass', '#level .lg-slider-thumb')):
        page.evaluate('name => __panels[name].set(true)', panel)
        page.wait_for_timeout(700)
        if panel == 'sheet':
            assert page.evaluate("document.activeElement.matches('.lg-dialog-panel')"), f'{name}: a sheet focuses its panel, not its first control'
        # Bring the page's text under it, then hold it if it's a thumb.
        page.evaluate("""([box, at]) => { const b = document.querySelector(box).getBoundingClientRect(), t = document.querySelector('main p').getBoundingClientRect();
          document.querySelector('main').style.translate = `${b.x + b.width / 2 - 200}px ${b.y + b.height * at - t.y - 11}px`; }""", [box, 0.1 if panel == 'sheet' else 0.5])
        page.wait_for_timeout(400)
        if panel == 'sheet':
            at = page.evaluate(BOX, box)
            page.mouse.move(at['x'] + at['w'] / 2, at['y'] + at['h'] / 2)
            page.mouse.down()
        else:
            # A field frosts what it lies on: look at what it reads instead.
            page.evaluate("s => __lenses.get(document.querySelector(s)).update({inspection: 1}, {transition: false})", lens)
        page.wait_for_timeout(500)
        # The thumb's own track runs through its middle, so look above it.
        step = page.evaluate(SHARPEST, [lens, 0.2, 0.16] if panel == 'sheet' else [lens, 0.3, 0.4])
        if args.verbose:
            print(f'    {panel}: sharpest step {step}')
        assert step < 30, f'{name}: glass in the {panel} shows the page sharp ({step})'
        page.mouse.up()
        page.evaluate("document.querySelector('main').style.translate = ''")
        closed(page, panel)
    page.close()
    print(f'  {name}: glass inside a panel sits on its glass')


# The radii of the sheet, its glass and its content, clockwise from the top left. And how far in from each
# corner of the panel the glass begins, along the diagonal, read from its canvas.
CORNERS = """() => {
  const panel = document.querySelector('#sheet .lg-dialog-panel'), glass = panel.querySelector('[data-lens]');
  const radii = el => { const s = getComputedStyle(el);
    return ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(c => parseFloat(s[`border${c}Radius`])); };
  const canvas = glass.querySelector('canvas'), c = canvas.getBoundingClientRect(), p = panel.getBoundingClientRect();
  const copy = document.createElement('canvas'), k = canvas.width / c.width;
  copy.width = canvas.width; copy.height = canvas.height;
  const context = copy.getContext('2d', {willReadFrequently: true});
  context.drawImage(canvas, 0, 0);
  const alpha = (x, y) => context.getImageData(Math.round((x - c.x) * k), Math.round((y - c.y) * k), 1, 1).data[3];
  const starts = [[p.x, p.y, 1, 1], [p.right, p.y, -1, 1], [p.right, p.bottom, -1, -1], [p.x, p.bottom, 1, -1]]
    .map(([x, y, dx, dy]) => { for (let i = 0.5; i < 60; i += 0.25) if (alpha(x + dx * i, y + dy * i) > 127) return i; });
  return {panel: radii(panel), glass: radii(glass), content: radii(panel.querySelector('.lg-sheet-content')).slice(2), starts};
}"""


def corners(browser, name):
    # width, height of the screen and the viewport, `navigator.standalone` (None: not iOS), a style, the lower corners
    cases = {'home screen app': (440, 956, 956, True, '', (54, 54)),
             'home screen app below the status bar': (440, 956, 894, True, '', (54, 54)),
             'full-screen web view': (440, 956, 956, False, '', (54, 54)),
             'Safari': (440, 956, 796, False, '', (38, 38)),
             'not a phone': (440, 956, 956, None, '', (38, 38)),
             'a phone nobody has heard of': (444, 961, 961, True, '', (38, 38)),
             'mini': (375, 812, 812, True, '', (33.5, 33.5)),
             'square screen': (375, 667, 667, True, '', (20, 20)),
             'Duo': (466, 678, 678, True, '', (51, 8)),
             'a radius of its own': (440, 956, 956, True, '--lg-sheet-bottom-radius: 12px', (12, 12)),
             'further in': (440, 956, 956, True, '--lg-sheet-width: 400px', (42, 42))}

    def check(page, where, right, left):
        now, want = page.evaluate(CORNERS), [38, 38, right, left]
        for part in ('panel', 'glass'):
            assert now[part] == want, f'{name} {where}: the {part}\'s corners are {now[part]}, not {want}'
        assert now['content'] == want[2:], f'{name} {where}: the content\'s are {now["content"]}, not {want[2:]}'
        # The smooth corner cuts the diagonal where a round one does. The glass gives up 0.83 px to its outline.
        for start, radius in zip(now['starts'], want):
            near(start, radius * (1 - 0.5 ** 0.5) + 0.6, 1, f'{name} {where}: the glass of a corner of {radius} begins at')

    # Four at a time, side by side: it's mostly loading and waiting for the spring.
    for first in range(0, len(cases), 4):
        pages = {}
        for what, (width, height, tall, alone, style, _) in list(cases.items())[first:first + 4]:
            context = browser.new_context(viewport={'width': width, 'height': tall}, screen={'width': width, 'height': height},
                                          device_scale_factor=2)
            if alone is not None:
                context.add_init_script("Object.defineProperty(Navigator.prototype, 'standalone', {configurable: true, "
                                        f"get: () => {'true' if alone else 'false'}}})")
            pages[what] = page = context.new_page()
            page.goto(args.url.rstrip('/') + '/playground/panels.html?photo&scheme=light', wait_until='commit')
        for what, page in pages.items():
            page.wait_for_function("window.__panels && document.querySelector('#ask').dataset.glass === 'live'", timeout=15000)
            page.evaluate("s => { document.documentElement.style.cssText += s; __panels.sheet.set(true); }", cases[what][4])
        page.wait_for_timeout(1100)
        for what, page in pages.items():
            check(page, what, *cases[what][5])
            if what == 'Duo':
                # Unfolded with the sheet up, and folded again. (Its `screen` stays what it was.)
                page.evaluate("Object.defineProperty(Screen.prototype, 'width', {get: () => 466}); "
                              "Object.defineProperty(Screen.prototype, 'height', {get: () => 678})")
                for where, size, lower in (('unfolded', (951, 669), (38, 38)), ('folded again', (466, 678), (51, 8))):
                    page.set_viewport_size({'width': size[0], 'height': size[1]})
                    page.wait_for_timeout(700)
                    check(page, f'Duo, {where}', *lower)
            page.context.close()
    print(f'  {name}: the corners of a sheet run alongside the screen\'s ok')


# A screen that changes width as an iPhone Duo's does when it folds: the page is told and laid out at once, but what's
# fixed keeps its old width a while longer. (A stylesheet marked like this one goes unseen by the glass.)
HOLD = """([width, css]) => {
  const style = document.createElement('style');
  style.id = 'hold';
  style.setAttribute('data-glass-exclude', '');
  style.textContent = `body > [style*="fixed"][style*="100%"] { width: ${width}px !important } ` + css;
  document.head.append(style);
}"""
# How much of the toolbar's middle its glass covers, and the colors there.
COVER = """() => {
  const canvas = document.querySelector('#toolbar canvas'), copy = document.createElement('canvas');
  copy.width = canvas.width; copy.height = canvas.height;
  const context = copy.getContext('2d', {willReadFrequently: true});
  context.drawImage(canvas, 0, 0);
  const row = [...context.getImageData(0, copy.height >> 1, copy.width, 1).data];
  return {share: row.filter((v, i) => i % 4 === 3 && v > 200).length / copy.width, row};
}"""
LEFT = "() => [...document.body.children].filter(e => e.style.position === 'fixed' && e.style.width === '100%').length"


def fold(browser, name):
    wide, narrow = {'width': 951, 'height': 669}, {'width': 466, 'height': 678}

    def late(page, before, after, css):
        """Go from one size to the other, with what's fixed following 250 ms later."""
        page.evaluate(HOLD, [before['width'], css])
        page.set_viewport_size(after)
        page.wait_for_timeout(250)
        page.evaluate("document.getElementById('hold').remove()")
        page.wait_for_timeout(500)

    page = browser.new_page(viewport=wide, device_scale_factor=2)
    page.goto(args.url.rstrip('/') + '/playground/panels.html?photo&scheme=light')
    page.wait_for_function("window.__panels && document.querySelector('#toolbar').dataset.glass === 'live'", timeout=15000)
    page.wait_for_timeout(500)
    full = page.evaluate(COVER)['share']
    assert full > 0.97, f'{name}: the toolbar\'s glass covers {full:.0%} of it before anything folds'
    for what, before, after in (('folded', wide, narrow), ('unfolded', narrow, wide)):
        late(page, before, after, f'.bar {{ width: {before["width"] - 28}px !important; right: auto !important }}')
        now = page.evaluate(COVER)
        assert now['share'] > 0.97, f'{name} {what}: the toolbar\'s glass covers {now["share"]:.0%} of it'
        page.evaluate('__bar.invalidate()')
        page.wait_for_timeout(300)
        again = page.evaluate(COVER)['row']
        apart = sum(abs(a - b) for a, b in zip(now['row'], again)) / len(again)
        assert len(again) == len(now['row']) and apart < 1, f'{name} {what}: the glass shows another part of the page ({apart:.1f} levels off)'
        assert page.evaluate(LEFT) == 0, f'{name} {what}: something was left on the page'
    # Elsewhere what's fixed is in place by `resize`: nothing to wait for, and nothing done twice.
    page.set_viewport_size(narrow)
    page.wait_for_timeout(300)
    counts = page.evaluate('__engine.stats().invalidations')
    assert counts.get('late-layout', 0) == 2 and page.evaluate(LEFT) == 0, f'{name}: an ordinary resize was waited on ({counts})'
    page.close()

    # A menu open from a bar goes along with it. (Unfolding: on the way in, the edge of the screen puts it right anyway.)
    page = browser.new_page(viewport=narrow, device_scale_factor=2)
    page.goto(args.url.rstrip('/') + '/playground/bars.html')
    page.wait_for_function("window.__menu && document.querySelector('#more [data-lens]').dataset.glass === 'live'", timeout=15000)
    page.evaluate('__menu.set(true)')
    page.wait_for_timeout(700)
    late(page, narrow, wide, f'header {{ width: {narrow["width"]}px !important; box-sizing: border-box !important }}')
    box = page.evaluate(BOX, '#more-panel')
    page.evaluate("dispatchEvent(new Event('resize'))")
    page.wait_for_timeout(100)
    again = page.evaluate(BOX, '#more-panel')
    assert box == again and box['x'] > narrow['width'], f'{name}: the menu stayed where its bar was ({box}, then {again})'
    page.close()
    print(f'  {name}: glass and menus of a bar that moves after a fold go with it ok')


def anchored(page, name):
    button = page.evaluate(BOX, '#act')
    page.click('#act')
    log(page, 'actions open')
    page.wait_for_timeout(600)
    box = page.evaluate(BOX, HOSTS['actions'])
    near(box['b'], button['b'], 1, f'{name}: the action sheet opens over its button')
    near(box['x'] + box['w'] / 2, button['x'] + button['w'] / 2, 1.5, f'{name}: centered on it')
    near(box['w'], 240, 0.5, f'{name}: action sheet width')
    assert float(page.evaluate("getComputedStyle(document.getElementById('act')).opacity")) < 0.05, f'{name}: the button should have melted'
    page.click('#actions .lg-action >> nth=1')
    gone(page, 'actions')
    page.wait_for_timeout(500)
    assert page.evaluate("getComputedStyle(document.getElementById('act')).opacity") == '1', f'{name}: the button came back'
    page.click('#act')
    log(page, 'actions open')
    page.keyboard.press('Escape')
    gone(page, 'actions')
    assert page.evaluate('document.activeElement.id') == 'act', f'{name}: focus back on the button'
    button = page.evaluate(BOX, '#pop')
    page.click('#pop')
    log(page, 'popover open')
    page.wait_for_timeout(600)
    box = page.evaluate(BOX, HOSTS['popover'])
    assert box['y'] >= button['b'], f'{name}: the popover opens beside its button {box} {button}'
    assert page.get_attribute('#pop', 'aria-expanded') == 'true'
    page.mouse.click(20, 200)
    gone(page, 'popover')
    assert page.get_attribute('#pop', 'aria-expanded') == 'false'
    print(f'  {name}: action sheet and popover ok')


def select(page, name):
    state = """() => ({field: document.getElementById('size').value, face: document.querySelector('[data-select-value]').textContent,
      on: [...document.querySelectorAll('#select [aria-selected=true]')].map(e => e.dataset.value), focus: document.activeElement.dataset.value})"""
    assert page.evaluate(state)['field'] == 'm', f'{name}: field starts empty'
    page.focus('#select-button')
    page.keyboard.press('Enter')
    page.wait_for_function("__panels.select.open && document.activeElement.dataset.value === 'm'", timeout=3000)
    page.keyboard.press('ArrowDown')
    assert page.evaluate(state)['focus'] == 'l', f'{name}: arrows start at the chosen option'
    page.keyboard.press('Enter')
    log(page, 'size l')
    gone(page, 'select')
    after = page.evaluate(state)
    assert (after['field'], after['face'], after['on']) == ('l', 'Large', ['l']), f'{name}: {after}'
    page.click('#select-button')
    page.wait_for_timeout(500)
    page.click('#select [data-value=s]')
    log(page, 'size s')
    gone(page, 'select')
    page.evaluate("__panels.select.choose('m')")
    assert page.evaluate(state)['field'] == 'm', f'{name}: choose() keeps the field in step'
    assert page.text_content('#log') == 'size s', f'{name}: choose() shouldn\'t call onChange'
    print(f'  {name}: select ok')


# Every event the button under a press hears of, and whether it ever looked pressed.
HEARS = """id => {
  const at = document.getElementById(id), heard = (window.__heard = []);
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'focus'])
    at.addEventListener(type, () => heard.push(type));
  new MutationObserver(() => 'pressed' in at.dataset && heard.push('pressed')).observe(at, { attributes: true, attributeFilter: ['data-pressed'] });
}"""


def absorb(page, name):
    """The press that closes a panel doesn't press what it lands on; the next one does."""
    middle = lambda selector: page.evaluate("s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }", selector)
    page.evaluate(HEARS, 'ask')
    page.evaluate(HEARS.replace('__heard', '__link'), 'link')
    page.evaluate("location.hash = ''")
    for panel in ('menu', 'popover', 'actions', 'select'):
        for target in ('ask', 'link'):
            page.evaluate('name => __panels[name].set(true)', panel)
            page.wait_for_timeout(450)
            x, y = middle(f'#{target}')
            if page.evaluate('([x, y, id]) => document.elementFromPoint(x, y)?.closest("button, a")?.id !== id', [x, y, target]):
                closed(page, panel)  # The panel lies over it.
                continue
            page.mouse.move(x, y)
            page.mouse.down()
            page.wait_for_timeout(700 if panel == 'menu' else 60)
            page.mouse.up()
            gone(page, panel)
            what = f'{name}: the press that closed the {panel}'
            assert page.evaluate('[__heard, __link].flat()') == [], f'{what} reached #{target}: {page.evaluate("[__heard, __link]")}'
            assert not page.evaluate('__panels.alert.open') and page.evaluate('location.hash') == '', f'{what} pressed #{target}'
    # The next press is a press again, however soon.
    page.evaluate('__panels.menu.set(true)')
    page.wait_for_timeout(450)
    x, y = middle('#ask')
    page.mouse.click(x, y)
    page.mouse.click(x, y)
    page.wait_for_function('__panels.alert.open', timeout=2000)
    assert 'pressed' in page.evaluate('__heard'), f'{name}: {page.evaluate("__heard")}'
    closed(page, 'alert')
    # A script's click isn't the user's press, nor is a key's.
    page.evaluate('__panels.popover.set(true)')
    page.wait_for_timeout(300)
    page.evaluate("document.getElementById('ask').click()")
    page.wait_for_function('__panels.alert.open', timeout=2000)
    closed(page, 'alert')
    closed(page, 'popover')
    # `absorb: false` lets it through.
    page.goto(args.url.rstrip('/') + '/playground/panels.html?photo&scheme=light&through')
    page.wait_for_function("window.__panels && document.querySelector('#ask').dataset.glass === 'live'", timeout=8000)
    page.evaluate('__panels.menu.set(true)')
    page.wait_for_timeout(450)
    page.mouse.click(*middle('#ask'))
    page.wait_for_function('__panels.alert.open && !__panels.menu.open', timeout=2000)
    print(f'  {name}: a press that closes a panel is absorbed')


def absorb_touch(browser, name):
    """By touch: a tap outside only closes, a swipe scrolls with the panel open, and the tab bar keeps its tab."""
    context = browser.new_context(viewport={'width': 440, 'height': 900}, device_scale_factor=2, has_touch=True, is_mobile=True)
    page = context.new_page()
    page.goto(args.url.rstrip('/') + '/playground/panels.html?scheme=light')
    page.wait_for_function("window.__panels && document.querySelector('#ask').dataset.glass === 'live'", timeout=8000)
    page.evaluate(HEARS, 'ask')
    page.evaluate('__panels.menu.set(true)')
    page.wait_for_timeout(500)
    fingers = context.new_cdp_session(page)
    send = lambda type, *at: fingers.send('Input.dispatchTouchEvent', {'type': type, 'touchPoints': [{'x': x, 'y': y} for x, y in at]})
    middle = lambda selector: page.evaluate("s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }", selector)
    x, y = middle('#ask')
    send('touchStart', (x, y))
    for i in range(1, 13):
        send('touchMove', (x, y - 8 * i))
        page.wait_for_timeout(16)
    send('touchEnd')
    page.wait_for_timeout(300)
    assert page.evaluate('scrollY') > 40, f'{name}: a swipe from a button beside an open menu should scroll, not {page.evaluate("scrollY")}'
    assert page.evaluate('__panels.menu.open'), f'{name}: scrolling closed the menu'
    page.evaluate('scrollTo(0, 0)')
    page.wait_for_timeout(300)
    page.touchscreen.tap(*middle('#ask'))
    gone(page, 'menu')
    page.wait_for_timeout(200)
    heard = page.evaluate('__heard')
    assert heard == [] and not page.evaluate('__panels.alert.open'), f'{name}: the tap that closed the menu reached the button: {heard}'
    page.touchscreen.tap(*middle('#ask'))
    page.wait_for_function('__panels.alert.open', timeout=2000)
    # The tab bar listens to touches themselves.
    page.goto(args.url.rstrip('/') + '/playground/tabbar.html?tuner=off')
    page.wait_for_selector('[role=tab]')
    page.wait_for_timeout(900)
    page.evaluate("""async () => {
      const { anchorPopover } = await import('oneglass');
      const button = document.body.appendChild(document.createElement('button')), panel = document.body.appendChild(document.createElement('div'));
      button.style.cssText = 'position: fixed; left: 20px; top: 200px';
      panel.style.cssText = 'width: 120px; height: 80px';
      window.__note = anchorPopover(button, panel);
      __note.set(true);
    }""")
    page.wait_for_timeout(500)
    chosen = "[...document.querySelectorAll('[role=tab]')].findIndex(t => t.getAttribute('aria-selected') === 'true')"
    before = page.evaluate(chosen)
    other = page.evaluate(f"(() => {{ const r = document.querySelectorAll('[role=tab]')[{(before + 1) % 2}].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }})()")
    page.touchscreen.tap(*other)
    page.wait_for_timeout(500)
    assert not page.evaluate('__note.open'), f'{name}: a tap on the tab bar should close the panel'
    assert page.evaluate(chosen) == before, f'{name}: the tap that closed a panel changed the tab'
    page.touchscreen.tap(*other)
    page.wait_for_timeout(500)
    assert page.evaluate(chosen) != before, f'{name}: the next tap should change the tab'
    context.close()
    print(f'  {name}: a tap that closes a panel is absorbed, a swipe scrolls')


def bars(page, name):
    page.wait_for_timeout(400)
    page.focus('#toolbar button >> nth=0')
    page.keyboard.press('ArrowRight')
    page.keyboard.press('End')
    focus = "document.activeElement.textContent"
    assert page.evaluate(focus) == 'Share', f'{name}: toolbar End'
    page.keyboard.press('ArrowRight')
    assert page.evaluate(focus) == 'Back', f'{name}: toolbar arrows wrap'
    assert page.evaluate("[...document.querySelectorAll('#toolbar button')].filter(b => b.tabIndex === 0).length") == 1, f'{name}: one tab stop'
    dots = [page.evaluate(BOX, f'#pages :nth-child({i} of .lg-page-dot)') for i in (3, 5)]
    page.mouse.move(dots[0]['x'] + 3, dots[0]['y'] + 3)
    page.mouse.down()
    log(page, 'page 3')
    page.mouse.move(dots[1]['x'] + 30, dots[1]['y'], steps=4)
    page.mouse.up()
    log(page, 'page 5')
    page.focus('#pages')
    page.keyboard.press('ArrowLeft')
    log(page, 'page 4')
    assert page.get_attribute('#pages', 'aria-valuetext') == 'Page 4 of 5'
    print(f'  {name}: toolbar and page control ok')


def touch(browser, name):
    """By touch, a sheet leaves what is dragged itself alone, and anything moving sideways."""
    context = browser.new_context(viewport={'width': 440, 'height': 900}, device_scale_factor=2, has_touch=True, is_mobile=True)
    page = context.new_page()
    page.goto(args.url.rstrip('/') + '/playground/panels.html?scheme=light&long')
    page.wait_for_function("window.__panels && document.querySelector('#ask').dataset.glass === 'live'", timeout=8000)
    fingers = context.new_cdp_session(page)
    send = lambda type, *at: fingers.send('Input.dispatchTouchEvent', {'type': type, 'touchPoints': [{'x': x, 'y': y} for x, y in at]})
    page.evaluate('__panels.sheet.set(true)')
    page.wait_for_timeout(900)
    top = lambda: page.evaluate(BOX, HOSTS['sheet'])['y']
    level = lambda: float(page.evaluate("document.querySelector('#level input').value"))
    # What the browser is left to do with a touch, and whether the sheet left the bottom edge to move.
    page.evaluate("""() => {
      window.__moves = [];
      addEventListener('touchmove', (e) => __moves.push(e.defaultPrevented));
      const place = document.querySelector('#sheet .lg-dialog-place');
      window.__loose = false;
      new MutationObserver(() => (window.__loose ||= place.style.position === 'absolute')).observe(place, { attributes: true });
    }""")

    def drag(selector, dx, dy, steps=15):
        box, rest, most = page.evaluate(BOX, selector), top(), 0
        page.evaluate('() => { __moves = []; __loose = false; }')
        x, y = box['x'] + box['w'] / 2, box['y'] + box['h'] / 2
        send('touchStart', (x, y))
        for i in range(1, steps + 1):
            send('touchMove', (x + dx * i, y + dy * i))
            page.wait_for_timeout(16)
            most = max(most, top() - rest)
        send('touchEnd')
        page.wait_for_timeout(600)
        return most

    before = level()
    moved = drag('#level .lg-slider-thumb', 5, 2)
    assert moved < 0.5, f'{name}: a slider dragged its sheet by {moved:.1f}'
    assert level() > before + 20, f'{name}: the slider in a sheet went from {before} to {level()}'
    # Safari takes a touch back once it drifts down, unless the control holds on to it.
    held = page.evaluate('__moves')
    assert held and all(held[1:]), f'{name}: a slider let go of a sideways drag {held}'
    moved = drag('#level .lg-slider-thumb', 0, 5)
    assert moved < 0.5, f'{name}: pulling down on a slider dragged its sheet by {moved:.1f}'
    moved = drag('#sheet p', 6, 2)
    assert moved < 0.5, f'{name}: a sideways swipe dragged the sheet by {moved:.1f}'
    moved = drag('#sheet p', 1, 6, 11)
    assert moved > 30, f'{name}: pulling down on its text should drag the sheet, not {moved:.1f}'
    # The slider still has focus, but nothing is being typed.
    assert page.evaluate('__loose'), f'{name}: a sheet dragged after its slider stayed fixed'
    assert page.evaluate('__panels.sheet.open'), f'{name}: a short pull springs back'
    context.close()
    print(f'  {name}: a slider in a sheet moves without it')


def touch_over(browser, name):
    """By touch, a sheet leaves what opens over it alone, and stays on the screen while a script scrolls the page."""
    context = browser.new_context(viewport={'width': 440, 'height': 900}, device_scale_factor=2, has_touch=True, is_mobile=True)
    page = context.new_page()
    page.goto(args.url.rstrip('/') + '/playground/bars.html')
    page.wait_for_function("window.__sheet && document.querySelector('#tabs').dataset.glass === 'live'", timeout=8000)
    fingers = context.new_cdp_session(page)
    send = lambda type, *at: fingers.send('Input.dispatchTouchEvent', {'type': type, 'touchPoints': [{'x': x, 'y': y} for x, y in at]})
    page.evaluate('__sheet.set(true)')
    page.wait_for_timeout(900)
    # Every frame: how far the sheet is from where it rests, and where the page is.
    page.evaluate("""() => {
      const panel = document.querySelector('#sheet .lg-dialog-panel'), rest = panel.getBoundingClientRect().top;
      window.__seen = [];
      (function look() {
        __seen.push([panel.getBoundingClientRect().top - rest, scrollY]);
        requestAnimationFrame(look);
      })();
    }""")

    def drag(selector, dx, dy, steps, hold=0):
        """Drag and hold; the sheet's offsets and the page's positions while the finger is down (then while it holds)."""
        box = page.evaluate(BOX, selector)
        x, y = box['x'] + box['w'] / 2, box['y'] + box['h'] / 2
        page.evaluate('() => { __seen = []; }')
        send('touchStart', (x, y))
        for i in range(1, steps + 1):
            send('touchMove', (x + dx * i, y + dy * i))
            page.wait_for_timeout(16)
        page.wait_for_timeout(50)
        moving = page.evaluate('__seen.splice(0)')
        page.wait_for_timeout(hold)
        holding = page.evaluate('__seen.splice(0)')
        send('touchEnd')
        page.wait_for_timeout(700)
        return moving, holding

    off = lambda seen: max(abs(at) for at, _ in seen)
    went = lambda seen: max(y for _, y in seen) - min(y for _, y in seen)
    for moves in (False, True):
        what = f'{name}{", the page moving" if moves else ""}'
        if moves:
            page.evaluate("document.querySelector('#one').click()")
            page.wait_for_timeout(300)
        for gesture, by in (('a drag down', (0, 6, 14)), ('a drag up', (0, -6, 14)), ('a long press', (0, 1, 6))):
            page.evaluate("__selects.color.set(true)")
            page.wait_for_timeout(600)
            assert page.evaluate("document.querySelector('#color-options').matches(':popover-open')"), f'{what}: no list'
            moving, holding = drag('#color-options [role=option]:nth-of-type(3)', *by, hold=500)
            assert off(moving + holding) < 1, f'{what}: {gesture} on an option moved the sheet by {off(moving + holding):.1f}'
            if moves:
                assert went(holding) > 20, f'{what}: the page should be moving, not by {went(holding):.0f}'
            else:
                assert went(moving + holding) < 1, f'{what}: {gesture} on an option scrolled the page by {went(moving + holding):.0f}'
            page.evaluate("__selects.color.set(false)")
            page.wait_for_timeout(500)
        # The sheet itself still drags, and keeps to the finger whatever the page does.
        moving, holding = drag('#sheet .lg-panel-title', 0, 6, 11, hold=500)
        offsets = [at for at, _ in holding]
        assert min(offsets) > 30, f'{what}: the sheet should follow a pull on its title, not {min(offsets):.1f}'
        assert max(offsets) - min(offsets) < 12, f'{what}: a held sheet moved by {max(offsets) - min(offsets):.1f} under a still finger'
        assert off(page.evaluate('__seen.slice(-5)')) < 1, f'{what}: a short pull springs back'
    context.close()
    print(f'  {name}: a sheet leaves a list over it alone, and stays put over a moving page')


def react(browser, name):
    page = browser.new_page(viewport={'width': 440, 'height': 796})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(args.react.rstrip('/') + '/showcase')
    page.wait_for_function('!!window.__glassEngine', timeout=15000)

    def press(label):
        button = page.locator(f'#panels button:has-text("{label}")').first
        button.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        button.dispatch_event('click')

    press('Delete')
    dialog = page.locator('dialog[open]')
    dialog.wait_for(timeout=3000)
    page.wait_for_function("document.querySelector('dialog[open] .lg-panel-glass').dataset.glass === 'live'", timeout=3000)
    dialog.locator('.lg-action').last.click()
    page.wait_for_function("!document.querySelector('dialog[open]')", timeout=3000)
    press('Sheet')
    page.locator('dialog[open][data-presentation=sheet]').wait_for(timeout=3000)
    page.wait_for_timeout(500)
    page.keyboard.press('Escape')
    page.wait_for_function("!document.querySelector('dialog[open]')", timeout=3000)
    press('Actions')
    sheet = page.locator('.lg-action-sheet:popover-open')
    sheet.wait_for(timeout=3000)
    sheet.locator('.lg-action').first.click()
    page.wait_for_function("!document.querySelector('.lg-action-sheet:popover-open')", timeout=3000)
    assert not [e for e in errors if 'Load cannot follow' not in e and 'cancelled' not in e], errors
    page.close()
    print(f'  {name} react: ok')


with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        print(name)
        page = browser.new_page(viewport={'width': 440, 'height': 900}, device_scale_factor=2)
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(args.url.rstrip('/') + '/playground/panels.html?photo&scheme=light')
        page.wait_for_function("window.__panels && document.querySelector('#ask').dataset.glass === 'live'", timeout=8000)
        page.wait_for_timeout(900)
        for part in (opening, edges, alert, sheet, anchored, select, bars, absorb):
            if not args.only or part.__name__ in args.only:
                part(page, name)
        assert not errors, f'{name}: page errors {errors}'
        page.close()
        if not args.only or 'inside' in args.only:
            inside(browser, name)
        if not args.only or 'corners' in args.only:
            corners(browser, name)
        if not args.only or 'fold' in args.only:
            fold(browser, name)
        # Only Chromium takes touches from a test.
        if name == 'chromium' and (not args.only or 'touch' in args.only):
            touch(browser, name)
            touch_over(browser, name)
        if name == 'chromium' and (not args.only or 'absorb' in args.only):
            absorb_touch(browser, name)
        if args.react:
            react(browser, name)
        browser.close()
print('panels: all passed')
