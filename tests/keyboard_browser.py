"""Menus and selects with a search field, and a phone's keyboard (playground/search.html).

    python tests/keyboard_browser.py --url http://127.0.0.1:4183 [--browsers webkit chromium] [--channel chrome] [--only part]

A phone's keyboard doesn't resize the window, only the visual viewport, so a list open under a search
field stayed as tall as before with its last rows behind the keyboard. No desktop browser shows one, so
here the visual viewport's numbers are set by hand, as recorded on iOS 27.2 in the Simulator. (Check by
touch there too: only a real keyboard scrolls the page to the field.)

- fits: with the keyboard up, the whole panel is on what's left of the screen, whichever way it opened
  and in a sheet, its field and at least four rows showing; when the keyboard goes, it's back at its
  button;
- pans: the same when the screen is panned, in Chrome's coordinates and in iOS Safari's, where the
  offset of the visual viewport isn't where elements are measured from;
- late: iOS may scroll the page for the field after it has told of the keyboard, and the panel is still on
  screen whole; the person's own scrolling, later, carries it along with the page as ever;
- typing: letters, Home and End stay in the field, rows that don't match are gone, the field doesn't
  move as the list under it shrinks, and the arrows lead from it into the rows that are left;
- pinch: zooming the page in moves nothing;
- held: over a page that scrolls itself, a sheet with a field in use stays where it is on the screen, and
  so does the list open from it: a phone moves its view over what's fixed first, by the keyboard's
  height, and took them along. It goes along with the browser's own scroll to the field, and back to its
  place once the keyboard is gone;
- own: a field low in the sheet comes out from under the keyboard, over a page that is moving too.
"""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
parser.add_argument('--channel')
parser.add_argument('--only', nargs='+', help='fits pans late typing pinch held own')
args = parser.parse_args()

WIDTH, HEIGHT, KEYBOARD, INSET = 440, 796, 322, 16
# The visual viewport as a phone reports it; `null` hands back the browser's own.
VIEW = """view => {
  const vv = visualViewport;
  for (const key of ['height', 'offsetTop', 'pageTop', 'scale'])
    if (view && key in view) Object.defineProperty(vv, key, {value: view[key], configurable: true}); else delete vv[key];
  vv.dispatchEvent(new Event('resize'));
}"""
STATE = """id => {
  const box = el => { const r = el.getBoundingClientRect(); return {top: r.top, bottom: r.bottom, height: r.height}; };
  // (Without its own scale: it shrinks as it hands over to the panel.)
  const resting = el => { const r = box(el), middle = (r.top + r.bottom) / 2; return {top: middle - el.offsetHeight / 2, bottom: middle + el.offsetHeight / 2}; };
  const panel = document.getElementById(id + '-panel'), list = box(panel.querySelector('.lg-menu-content'));
  const rows = [...panel.querySelectorAll('[data-value]')].filter(row => row.offsetHeight);
  return {panel: box(panel), field: box(document.getElementById(id + '-search')), button: resting(document.getElementById(id)),
    side: panel.dataset.side, open: !panel.hidden, typed: document.getElementById(id + '-search').value,
    focus: document.activeElement.id || document.activeElement.dataset.value || document.activeElement.tagName,
    rows: rows.map(row => row.dataset.value),
    showing: rows.filter(row => { const r = box(row); return r.top >= list.top - 1 && r.bottom <= list.bottom + 1; }).length};
}"""
IDS = ['top', 'middle', 'end', 'inner']


def frames(page, n=3):
    page.evaluate('async n => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); }', n)


def state(page, id):
    frames(page)
    return page.evaluate(STATE, id)


def opened(page, id):
    """Open one, by its button, and put the cursor in its field."""
    if id == 'inner':
        page.click('#open')
        page.wait_for_function("document.querySelector('#sheet .lg-dialog-panel').getAnimations().length === 0")
    page.locator(f'#{id}').scroll_into_view_if_needed()
    page.click(f'#{id}')
    page.wait_for_function(f"document.getElementById('{id}-panel').getAnimations().length === 0")
    page.click(f'#{id}-search')
    return state(page, id)


def closed(page, id):
    page.evaluate(VIEW, None)
    page.evaluate(f"__selects['{id}'].set(false)")
    page.wait_for_function(f"document.getElementById('{id}-panel').hidden")
    if id == 'inner':
        page.evaluate('__sheet.set(false)')
        page.wait_for_function("!document.getElementById('sheet').open")


def on_screen(now, top, bottom, label):
    """All of the panel between two heights, in client coordinates, with its field and first rows."""
    panel = now['panel']
    said = f"{label}: panel {panel['top']:.0f} to {panel['bottom']:.0f} of {top} to {bottom}, {now['showing']} rows"
    print('  ' + said)
    assert panel['top'] >= top + INSET - 1 and panel['bottom'] <= bottom - INSET + 1, said
    assert now['field']['top'] >= panel['top'] and now['field']['bottom'] <= panel['bottom'], said
    assert now['showing'] >= min(4, len(now['rows'])), said


def beside(now, label):
    """Back over its button, at the edge it opened from."""
    edge = 'top' if now['side'] == 'below' else 'bottom'
    off = now['panel'][edge] - now['button'][edge]
    assert abs(off) <= 1.5, f'{label}: {off:.1f} px from its button'


def fits(page, name):
    sides = set()
    for id in IDS:
        before = opened(page, id)
        beside(before, f'{id} as it opened')
        sides.add(before['side'])
        page.evaluate(VIEW, {'height': HEIGHT - KEYBOARD})
        now = state(page, id)
        assert now['side'] == before['side'], f'{id}: went from {before["side"]} to {now["side"]}'
        on_screen(now, 0, HEIGHT - KEYBOARD, f'{name}: {id} ({now["side"]})')
        # The keyboard goes as the field loses focus, and iOS says so half a second later.
        page.evaluate("document.activeElement.blur()")
        page.evaluate(VIEW, None)
        after = state(page, id)
        assert abs(after['panel']['height'] - before['panel']['height']) <= 1, f"{id}: {after['panel']} after, {before['panel']} before"
        beside(after, f'{id} after the keyboard')
        closed(page, id)
    assert sides == {'below', 'above'}, f'only opened {sides}'


def pans(page, name):
    # Chrome: the visual viewport moves over the layout viewport, which elements are measured from.
    opened(page, 'middle')
    at = page.evaluate('scrollY')
    page.evaluate(VIEW, {'height': HEIGHT - KEYBOARD, 'offsetTop': 200, 'pageTop': at + 200})
    on_screen(state(page, 'middle'), 200, 200 + HEIGHT - KEYBOARD, f'{name}: panned')
    closed(page, 'middle')
    opened(page, 'inner')
    at = page.evaluate('scrollY')
    page.evaluate(VIEW, {'height': HEIGHT - KEYBOARD, 'offsetTop': 240, 'pageTop': at + 240})
    on_screen(state(page, 'inner'), 240, 240 + HEIGHT - KEYBOARD, f'{name}: panned, in a sheet')
    closed(page, 'inner')
    # iOS Safari: elements are measured from the visual one, wherever it is.
    page.evaluate('scrollTo(0, 0)')
    opened(page, 'middle')
    page.evaluate('scrollTo(0, 205)')
    page.evaluate(VIEW, {'height': HEIGHT - KEYBOARD, 'offsetTop': 205, 'pageTop': 205})
    on_screen(state(page, 'middle'), 0, HEIGHT - KEYBOARD, f"{name}: panned, as iOS counts")
    closed(page, 'middle')


def late(page, name):
    for id, by in (('end', -90), ('middle', 90)):
        opened(page, id)
        page.evaluate(VIEW, {'height': HEIGHT - KEYBOARD})
        # (Once the panel has changed its size, which places it again by itself.)
        frames(page, 6)
        page.evaluate('by => scrollBy(0, by)', by)
        now = state(page, id)
        on_screen(now, 0, HEIGHT - KEYBOARD, f'{name}: {id}, the page scrolled {by} px late')
        page.wait_for_timeout(600)
        page.evaluate('by => scrollBy(0, by)', -by / 2)
        after = state(page, id)
        assert abs(after['panel']['top'] - now['panel']['top'] - by / 2) <= 1, f"{id}: {now['panel']} to {after['panel']} as the page scrolled {-by / 2}"
        closed(page, id)
    # Chrome pans only the visual viewport.
    opened(page, 'middle')
    at = page.evaluate('scrollY')
    page.evaluate(VIEW, {'height': HEIGHT - KEYBOARD})
    frames(page, 6)
    page.evaluate("""at => { for (const [key, value] of [['offsetTop', 250], ['pageTop', at + 250]])
      Object.defineProperty(visualViewport, key, {value, configurable: true});
      visualViewport.dispatchEvent(new Event('scroll')); }""", at)
    on_screen(state(page, 'middle'), 250, 250 + HEIGHT - KEYBOARD, f'{name}: panned late')
    closed(page, 'middle')


def typing(page, name):
    for id, word, left in (('middle', 'as', ['Ash', 'Aspen']), ('end', 'ch', ['Beech', 'Birch', 'Cherry', 'Chestnut', 'Larch'])):
        opened(page, id)
        page.evaluate(VIEW, {'height': HEIGHT - KEYBOARD})
        full = state(page, id)
        for n, letter in enumerate(word, 1):
            page.keyboard.type(letter)
            now = state(page, id)
            assert now['typed'] == word[:n] and now['focus'] == f'{id}-search', f"{id}: typed {word[:n]!r}, the field has {now['typed']!r} and focus is on {now['focus']}"
            assert abs(now['field']['top'] - full['field']['top']) <= 1, f"{id}: the field moved from {full['field']['top']} to {now['field']['top']}"
        assert now['rows'] == left, f"{id}: {now['rows']} for {word!r}"
        assert now['panel']['height'] < full['panel']['height'], f'{id}: as tall as before'
        # (Where Home and End put the cursor is the system's business; the list used to take them.)
        page.evaluate("window.__taken || (window.__taken = [], document.addEventListener('keydown', e => __taken.push(e.defaultPrevented)))")
        page.evaluate('__taken.length = 0')
        page.keyboard.press('Home')
        page.keyboard.press('End')
        taken = page.evaluate('__taken')
        assert taken == [False, False] and state(page, id)['focus'] == f'{id}-search', f'{id}: Home and End went to the list'
        page.keyboard.press('ArrowDown')
        page.keyboard.press('ArrowDown')
        now = state(page, id)
        assert now['focus'] == left[1], f"{id}: two arrows down are on {now['focus']}"
        page.keyboard.press('Enter')
        page.wait_for_function(f"document.getElementById('{id}-panel').hidden")
        value = page.evaluate(f"document.querySelector('#{id} [data-select-value]').textContent")
        assert value == left[1], f'{id}: picked {value}'
        page.evaluate(VIEW, None)
        print(f'  {name}: {id}: {word!r} left {left}, the field stayed at {full["field"]["top"]:.0f}')


def pinch(page, name):
    opened(page, 'top')
    page.evaluate('document.activeElement.blur()')
    before = state(page, 'top')
    page.evaluate(VIEW, {'height': HEIGHT / 2, 'offsetTop': 150, 'pageTop': 150, 'scale': 2})
    after = state(page, 'top')
    assert after['panel'] == before['panel'], f"{after['panel']} after a pinch, {before['panel']} before"
    closed(page, 'top')


# Move the page `by` px as a phone with its keyboard up does: the view over the page first, `most` px at
# most, and then the page. Where things are on the screen at each step, a frame after.
MOVE = """async ({by, steps, height, most, ids}) => {
  const vv = visualViewport, from = {view: vv.offsetTop, page: scrollY}, seen = [];
  for (let i = 1; i <= steps; i++) {
    const at = from.view + from.page + by * i / steps, view = Math.min(most, Math.max(0, at - from.page));
    scrollTo(0, at - view);
    for (const [key, value] of [['height', height], ['offsetTop', view], ['pageTop', scrollY + view]])
      Object.defineProperty(vv, key, {value, configurable: true});
    vv.dispatchEvent(new Event('scroll'));
    await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
    seen.push(ids.map(id => Math.round((document.querySelector(id).getBoundingClientRect().top - view) * 10) / 10));
  }
  return seen;
}"""
PLACE = "document.querySelector('#sheet .lg-dialog-place')"
UP = {'height': HEIGHT - KEYBOARD, 'offsetTop': 0}


def landed(page, name, rest):
    """The keyboard goes, and the sheet is back, fixed to the screen."""
    page.evaluate('document.activeElement.blur()')
    page.evaluate(VIEW, None)
    page.wait_for_function(f"getComputedStyle({PLACE}).position === 'fixed'", timeout=4000)
    now = page.evaluate("document.querySelector('#sheet .lg-dialog-panel').getBoundingClientRect().top")
    print(f'  {name}: with the keyboard gone the sheet is back at {now:.0f}')
    assert abs(now - rest) <= 1, f'the sheet is at {now}, not back at {rest}'


def held(page, name):
    ids = ['#sheet .lg-dialog-panel', '#inner-panel']
    page.evaluate('scrollTo(0, 100)')
    opened(page, 'inner')
    rest = page.evaluate("document.querySelector('#sheet .lg-dialog-panel').getBoundingClientRect().top")
    page.wait_for_timeout(300)
    page.evaluate(VIEW, UP | {'pageTop': page.evaluate('scrollY')})
    # The browser's own scroll to the field: everything on the screen goes up with it.
    own = page.evaluate(MOVE, {'by': 50, 'steps': 1, 'height': HEIGHT - KEYBOARD, 'most': KEYBOARD, 'ids': ids})[-1]
    assert abs(own[0] - (rest - 50)) <= 1, f"the sheet is at {own[0]} after the browser's own scroll by 50 px from {rest}"
    page.wait_for_timeout(700)
    seen = [own]
    for by in (700, -640):
        seen += page.evaluate(MOVE, {'by': by, 'steps': 40, 'height': HEIGHT - KEYBOARD, 'most': KEYBOARD, 'ids': ids})
    # (The list may fit itself to the screen again as the first of them comes.)
    for i, what in enumerate(('sheet', 'list')):
        tops = [at[i] for at in seen[1:]]
        print(f'  {name}: the {what} over the moving page: {min(tops):.1f} to {max(tops):.1f}')
        assert max(tops) - min(tops) <= 1, f'the {what} moved with the page: {tops}'
    assert abs(seen[1][0] - own[0]) <= 1, f'the sheet jumped from {own[0]} to {seen[1][0]} as the page began to move'
    landed(page, name, rest)
    closed(page, 'inner')


def own(page, name):
    page.click('#open')
    page.wait_for_function("document.querySelector('#sheet .lg-dialog-panel').getAnimations().length === 0")
    page.wait_for_timeout(300)
    rest, bottom = page.evaluate("[document.querySelector('#sheet .lg-dialog-panel'), document.querySelector('#own')].map((el, i) => el.getBoundingClientRect()[i ? 'bottom' : 'top'])")
    assert bottom > HEIGHT - KEYBOARD, f'the field ends at {bottom}, which no keyboard covers'
    page.evaluate("window.__moving = true; (function move(n) { if (!__moving) return; scrollTo(0, 200 + 150 * Math.sin(n / 20)); requestAnimationFrame(() => move(n + 1)); })(0)")
    page.wait_for_timeout(300)
    page.evaluate("document.querySelector('#own').focus({preventScroll: true})")
    page.evaluate(VIEW, {'height': HEIGHT - KEYBOARD})
    page.wait_for_timeout(1200)
    field = page.evaluate("(r => [r.top, r.bottom])(document.querySelector('#own').getBoundingClientRect())")
    print(f'  {name}: a field that ended at {bottom:.0f} is at {field[0]:.0f} to {field[1]:.0f} of {HEIGHT - KEYBOARD}')
    assert field[0] >= 0 and field[1] <= HEIGHT - KEYBOARD - 10, f'the keyboard covers the field: {field}'
    page.evaluate('window.__moving = false')
    landed(page, name, rest)
    page.evaluate('__sheet.set(false)')


with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch(**({'channel': args.channel} if args.channel and name == 'chromium' else {}))
        failures = []
        for part in (fits, pans, late, typing, pinch, held, own):
            if args.only and part.__name__ not in args.only:
                continue
            page = browser.new_page(viewport={'width': WIDTH, 'height': HEIGHT}, device_scale_factor=2)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            # (A panel that changes its own size as it's told of a change says so only here.)
            page.add_init_script("window.__loops = []; addEventListener('error', e => __loops.push(e.message))")
            page.goto(args.url.rstrip('/') + '/playground/search.html')
            page.wait_for_function("window.__selects && ['#top', '#middle'].every(s => document.querySelector(s).dataset.glass === 'live')", timeout=10000)
            page.wait_for_timeout(300)
            try:
                part(page, name)
                assert not page.evaluate('__loops'), page.evaluate('__loops')
            except AssertionError as failure:
                failures.append(f'{part.__name__}: {failure}')
                print('  FAILED', failures[-1])
            assert not errors, f'{name}: page errors {errors}'
            page.close()
        browser.close()
        assert not failures, f'{len(failures)} failed'
print('keyboard: all passed')
