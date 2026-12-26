"""Glass among an app shell's bars (playground/bars.html): what doesn't change costs nothing.

    python tests/bars_browser.py --url http://127.0.0.1:4183 [--browsers webkit chromium] [--channel chrome] [--only part]

A page scrolled its buttons under a sticky header and a fixed, transparent wrapper, and each repainted
on every frame; a sheet over it repainted whole at every scroll position; and two glass fields in the
sheet woke each other for as long as it was open. So:

- still: a sheet with glass in it does nothing once it's open;
- scroll: buttons passing under the bars don't repaint, and the page isn't read again for them;
- drift: while the page moves under the sheet, the sheet's backdrop repaints only as it runs out, and
  glass in the sheet uploads nothing;
- same: after all of it, every glass shows what a full repaint shows (within a few levels), with the
  page still and in the middle of a scroll;
- select: a select opened from the sheet doesn't repaint the sheet around it, does nothing once it's
  open, follows the page and the sheet's own scrolling without repainting as the page moves, and shows
  what a full repaint shows;
- search: a list with a glass search field (glass on the list's glass on the sheet's), opened from the
  sheet by touch, repaints neither the sheet nor itself as it grows, does nothing once it's open, and
  shows what a full repaint shows, the field too, also as the page moves under all three;
- late: a list whose first frame takes 120 ms longer starts to grow only after it, shows its glass at its
  full size from that frame on (not a small picture scaled up, which is a circle), and draws it once;
- tap: by touch, with the button springing under the finger on every frame, that's still so for the
  select and for the fields around it, and nothing is compiled in the first openings: the page did
  that while it was idle;
- back: a button that a menu opened over has its own glass again when the menu closes, also when something
  had its glass measured while the menu held it small;
- carried: scrolling a form in a sheet draws at most half of its fields a frame, none of them far from where
  it is, and paints nothing but those that come into view, which show the sheet as soon as they're in it and
  not the page beside it; in a sheet with a background of its own it draws only those that come into view,
  also when the sheet itself is what scrolls, and they show that background, not the page behind it;
  chips scrolling over a picture still follow it on every frame; and all of them show what a full repaint
  shows once they rest;
- order: a bar behind the glass still shows in it (the sheet's, over the header), and one that covers
  it doesn't;
- menu: a menu opened from a bar shows that bar, as it does with the bar painted into the page (no
  `z-index`), and so does a sheet over a bar with something fixed in it;
- ride: a menu opened from the header stays with it as the page scrolls, without a script putting it
  back (which on iOS came a frame or two late: it trembled), also from before the header is stuck to
  after; and a list in the page keeps its height as the page carries it and a phone's toolbars slide.
"""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
parser.add_argument('--channel')
parser.add_argument('--only', nargs='+', help='still scroll drift same select search late tap changes order menu ride back carried')
parser.add_argument('--verbose', action='store_true')
args = parser.parse_args()

# Counts of the engine's work over an act: uploads for flowing glass (not the tab bar's own tiles), and
# how often a glass that was showing was hidden.
WORK = """async (act) => {
  const pick = s => ({uploads: s.uploads - s.tilesFirst - s.tilesAgain, MB: s.uploadBytes / 1e6, reads: s.sceneReads, frames: s.flowingPresented, hidden: 0});
  const before = pick(__engine.stats());
  let hidden = 0;
  const watch = new MutationObserver(records => { for (const r of records) if (r.target.matches('[data-glass-canvas]') && r.oldValue.includes('visibility: visible')) hidden++; });
  watch.observe(document.body, {subtree: true, attributes: true, attributeFilter: ['style'], attributeOldValue: true});
  const frames = await eval(act)();
  watch.disconnect();
  const after = pick(__engine.stats());
  for (const k in after) after[k] = Math.round((after[k] - before[k]) * 10) / 10;
  return {...after, hidden, page: frames};
}"""
WAIT = "(async () => { const end = performance.now() + 1200; let n = 0; while (performance.now() < end) { await new Promise(r => requestAnimationFrame(r)); n++; } return n; })"
SCROLL = "(async () => { const from = scrollY; for (let i = 1; i <= 90; i++) { scrollTo(0, from + i * %d); await new Promise(r => requestAnimationFrame(r)); } return 90; })"
# Keep a glass's own pixels, on white, under a name; and how far apart two kept ones are.
KEEP = """([id, name]) => {
  const c = document.querySelector(id).querySelector('canvas');
  const copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height;
  const ctx = copy.getContext('2d', {willReadFrequently: true}); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(c, 0, 0);
  (window.__kept ??= {})[name] = ctx.getImageData(0, 0, c.width, c.height);
}"""
APART = """([a, b]) => {
  const p = __kept[a], q = __kept[b];
  if (p.width !== q.width || p.height !== q.height) return {size: [p.width, p.height, q.width, q.height]};
  const counts = new Uint32Array(256); let sum = 0;
  for (let i = 0; i < p.data.length; i++) { const gap = Math.abs(p.data[i] - q.data[i]); counts[gap]++; sum += gap; }
  let most = 255, left = p.data.length * .001;
  while (most > 0 && (left -= counts[most]) > 0) most--;
  return {mean: sum / p.data.length, most};
}"""
GLASS = {'sheet': '#sheet .lg-panel-glass', 'one': '#one', 'two': '#two', 'three': '#three'}


def opened(page):
    page.evaluate("__sheet.set(true)")
    page.wait_for_function("['#sheet .lg-panel-glass', '#one', '#two', '#three'].every(s => document.querySelector(s).dataset.glass === 'live')", timeout=8000)
    page.wait_for_timeout(900)


def closed(page):
    page.evaluate("__sheet.set(false)")
    page.wait_for_function("!document.querySelector('#sheet').open", timeout=4000)
    page.evaluate('scrollTo(0, 0)')
    page.wait_for_timeout(400)


def difference(page, a, b, what):
    gap = page.evaluate(APART, [a, b])
    assert 'size' not in gap, f'{what} changed size: {gap}'
    return gap['mean'], gap['most']


def matches(page, name, when, glass=GLASS):
    """Every glass in the sheet is as a full repaint would have it."""
    for k, s in glass.items():
        page.evaluate(KEEP, [s, k])
    page.evaluate("__scene.invalidate()")
    page.wait_for_timeout(700)
    for k, s in glass.items():
        page.evaluate(KEEP, [s, k + ' again'])
        mean, most = difference(page, k, k + ' again', f'{name} {k}')
        print(f'  {name}: {k} {when}, against a full repaint: mean {mean:.2f}, 99.9% within {most}')
        assert mean < 1.5 and most <= 24, f'{name}: {k} shows something else {when} ({mean:.2f}, {most})'


def still(page, name):
    opened(page)
    work = page.evaluate(WORK, WAIT)
    print(f'  {name}: sheet open and still: {work}')
    assert work['uploads'] <= 8 and work['frames'] <= 8, f'{name}: glass in a still sheet keeps drawing: {work}'
    closed(page)


def scroll(page, name):
    page.evaluate('scrollTo(0, 100)')
    page.wait_for_timeout(500)
    work = page.evaluate(WORK, SCROLL % 10)
    print(f'  {name}: 90 frames of page scroll: {work}')
    assert work['reads'] <= 8, f'{name}: the page was read again for the bars: {work}'
    assert work['uploads'] <= 12, f'{name}: buttons repainted as they passed under the bars: {work}'
    page.evaluate('scrollTo(0, 0)')
    page.wait_for_timeout(400)


def drift(page, name):
    opened(page)
    work = page.evaluate(WORK, SCROLL % 6)
    print(f'  {name}: 90 frames of the page moving under the sheet: {work}')
    assert work['MB'] <= 40, f'{name}: the sheet repainted as the page moved: {work}'
    assert work['frames'] >= 60, f'{name}: the glass should follow the page: {work}'
    assert not work['hidden'], f'{name}: glass was hidden while the page moved: {work}'
    closed(page)


def same(page, name):
    opened(page)
    page.evaluate(WORK, SCROLL % 7)
    page.wait_for_timeout(500)
    matches(page, name, 'after a scroll')
    closed(page)


def select(page, name):
    menu = {'select': '#color-glass'}
    opened(page)
    # (The first opening also starts what every later one uses.)
    for value in ('true', 'false'):
        page.evaluate(f'__selects.color.set({value})')
        page.wait_for_timeout(900)
    work = page.evaluate(WORK, f'(async () => {{ __selects.color.set(true); return await {WAIT}(); }})')
    print(f'  {name}: a select opens in the sheet: {work}')
    assert work['MB'] <= 30, f'{name}: the sheet repainted as a select opened: {work}'
    work = page.evaluate(WORK, WAIT)
    print(f'  {name}: the select open and still: {work}')
    assert work['uploads'] <= 2 and work['frames'] <= 4, f'{name}: an open select keeps drawing: {work}'
    page.evaluate(KEEP, [menu['select'], 'before'])
    work = page.evaluate(WORK, SCROLL % 6)
    print(f'  {name}: 90 frames of the page moving under both: {work}')
    assert work['MB'] <= 40, f'{name}: the select repainted as the page moved: {work}'
    assert work['frames'] >= 60, f'{name}: the glass should follow the page: {work}'
    page.wait_for_timeout(500)
    matches(page, name, 'after the page moved', menu)
    mean, _ = difference(page, 'before', 'select', name)
    print(f'  {name}: the page moved the glass by {mean:.2f}')
    assert mean > .3, f'{name}: the select kept the page as it was'
    page.evaluate("document.querySelector('#note').style.background = '#0060ff'")
    page.wait_for_timeout(500)
    page.evaluate(KEEP, [menu['select'], 'note'])
    mean, _ = difference(page, 'select', 'note', name)
    print(f'  {name}: the note under the select changed color: its glass moved by {mean:.2f}')
    assert mean > .5, f'{name}: the select kept the old note'
    matches(page, name, 'after the note changed', menu)
    page.evaluate('__selects.color.set(false)')
    page.wait_for_timeout(900)
    matches(page, name, 'after the select closed')
    closed(page)
    # A sheet too long for the screen, scrolled under its open select.
    page.set_viewport_size({'width': 440, 'height': 440})
    page.wait_for_timeout(400)
    opened(page)
    page.evaluate('__selects.size.set(true)')
    page.wait_for_timeout(900)
    page.evaluate(KEEP, ['#size-glass', 'before'])
    moved = page.evaluate("""async () => { const s = document.querySelector('#sheet .lg-sheet-content');
      for (let i = 1; i <= 10; i++) { s.scrollTop = i * 4; await new Promise(r => requestAnimationFrame(r)); } return s.scrollTop; }""")
    page.wait_for_timeout(500)
    assert moved == 40 and page.evaluate('__selects.size.open'), f'{name}: the sheet should scroll ({moved}) with the select open'
    matches(page, name, 'after the sheet scrolled under it', {'select': '#size-glass'})
    closed(page)


# A finger down for 70 ms, then the click it makes, watched for 800 ms.
TAP = """(async () => { const el = document.querySelector('%s'), b = el.getBoundingClientRect();
  const at = {bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2};
  el.dispatchEvent(new PointerEvent('pointerdown', {...at, buttons: 1})); await new Promise(r => setTimeout(r, 70));
  el.dispatchEvent(new PointerEvent('pointerup', at)); el.dispatchEvent(new MouseEvent('click', {...at, detail: 1}));
  await new Promise(r => setTimeout(r, 800)); return 0; })"""


def search(page, name):
    glass = {'list': '#owner-glass', 'field': '#owner-field'}
    # (A made-up finger can't be captured.)
    page.add_init_script("Element.prototype.setPointerCapture = () => {};")
    page.goto(args.url.rstrip('/') + '/playground/bars.html?search')
    page.wait_for_function("window.__finder && document.querySelector('#back').dataset.glass === 'live'", timeout=10000)
    page.wait_for_timeout(2500)
    opened(page)
    for when in ('first', 'second'):
        work = page.evaluate(WORK, TAP % '#owner')
        print(f'  {name}: a {when} tap on a list with a search field: {work}')
        assert page.evaluate('__finder.open'), f'{name}: the tap should open the list'
        assert work['MB'] <= 20, f'{name}: glass repainted as the list opened: {work}'
        page.wait_for_timeout(600)
        if when == 'first':
            page.evaluate('__finder.set(false)')
            page.wait_for_timeout(900)
    work = page.evaluate(WORK, WAIT)
    print(f'  {name}: the list open and still: {work}')
    assert work['uploads'] <= 2 and work['frames'] <= 4, f'{name}: an open list keeps drawing: {work}'
    matches(page, name, 'once open', glass)
    work = page.evaluate(WORK, SCROLL % 6)
    print(f'  {name}: 90 frames of the page moving under all of it: {work}')
    assert work['MB'] <= 60, f'{name}: the list repainted as the page moved: {work}'
    page.wait_for_timeout(500)
    matches(page, name, 'after the page moved', glass)
    page.evaluate('__finder.set(false)')
    page.wait_for_timeout(900)
    matches(page, name, 'after the list closed')
    closed(page)


LATE = """(async () => {
  // The page is busy for 120 ms in the frame that opens the list, as a phone's was for longer.
  const list = document.querySelector('.finder'), seen = [], drawn = { glass: 0, field: 0 };
  const canvas = (id) => document.querySelector(id + ' canvas'), copy = (c) => {
    const to = Object.assign(document.createElement('canvas'), { width: 85, height: 90 });
    to.getContext('2d', { willReadFrequently: true }).drawImage(c, 0, 0, 85, 90);
    return [...to.getContext('2d').getImageData(0, 0, 85, 90).data]; };
  const draw = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (...a) {
    if (this.canvas === canvas('#owner-glass')) drawn.glass++;
    if (this.canvas === canvas('#owner-field')) drawn.field++;
    return draw.apply(this, a); };
  document.querySelector('#owner').click();
  requestAnimationFrame(() => { const until = performance.now() + 120; while (performance.now() < until); });
  let early, frames = 0;
  await new Promise((done) => { const look = () => {
    if (++frames > 1) seen.push(+(list.getBoundingClientRect().width / list.offsetWidth).toFixed(3));
    if (frames === 2) early = { width: canvas('#owner-glass').width, pixels: copy(canvas('#owner-glass')) };
    list.getAnimations().length && frames < 200 ? requestAnimationFrame(look) : done(); }; requestAnimationFrame(look); });
  CanvasRenderingContext2D.prototype.drawImage = draw;
  await new Promise((r) => setTimeout(r, 700));
  const rest = canvas('#owner-glass'), after = copy(rest);
  return { seen: seen.slice(0, 6), early: early.width, rest: rest.width, drawn,
    off: early.pixels.reduce((sum, v, i) => sum + Math.abs(v - after[i]), 0) / after.length }; })()"""


def late(page, name):
    page.goto(args.url.rstrip('/') + '/playground/bars.html?search')
    page.wait_for_function("window.__finder && document.querySelector('#back').dataset.glass === 'live'", timeout=10000)
    page.wait_for_timeout(2500)
    opened(page)
    for when in ('first', 'second'):
        run = page.evaluate(LATE)
        print(f'  {name}: a list whose {when} opening starts late: {run}')
        assert run['seen'][0] < 0.12, f'{name}: the list was already part open when first seen: {run}'
        # (The first time, its glass may still be on its way.)
        if when == 'second':
            assert run['early'] >= 0.95 * run['rest'], f'{name}: the browser scales up a small picture of the glass: {run}'
            assert run['off'] <= 6, f'{name}: the first glass does not look like the glass at rest: {run}'
            assert max(run['drawn'].values()) <= 4, f'{name}: glass drawn again while the list grew late: {run}'
        matches(page, name, f'after a late {when} opening', {'list': '#owner-glass', 'field': '#owner-field'})
        page.evaluate('__finder.set(false)')
        page.wait_for_timeout(900)
    closed(page)


def tap(page, name):
    page.add_init_script("""window.__compiled = 0; const compile = WebGL2RenderingContext.prototype.compileShader;
      WebGL2RenderingContext.prototype.compileShader = function (shader) { window.__compiled++; return compile.call(this, shader); };
      // (A made-up finger can't be captured.)
      Element.prototype.setPointerCapture = () => {};""")
    page.reload()
    page.wait_for_function("window.__sheet && document.querySelector('#back').dataset.glass === 'live'", timeout=10000)
    page.wait_for_timeout(2500)
    idle = page.evaluate('__compiled')
    page.evaluate(WORK, TAP % '.band .lg-button')
    page.wait_for_timeout(900)
    work = page.evaluate(WORK, TAP % '#color')
    late = page.evaluate('__compiled') - idle
    print(f'  {name}: a first tap on a select: {work}; shaders compiled while idle {idle}, since {late}')
    assert page.evaluate('__selects.color.open'), f'{name}: the tap should open the select'
    assert idle and not late, f'{name}: {late} shaders were compiled as the sheet and the select opened'
    assert work['MB'] <= 40, f'{name}: the sheet or the select repainted as the button sprang back: {work}'
    matches(page, name, 'after a tap', {'select': '#color-glass'})
    page.evaluate('__selects.color.set(false)')
    page.wait_for_timeout(900)
    matches(page, name, 'after the tapped select closed')
    work = page.evaluate(WORK, TAP % '#one')
    print(f'  {name}: a tap on a button in the sheet: {work}')
    assert work['MB'] <= 12, f'{name}: glass around a pressed button repainted: {work}'
    page.evaluate('__engine && document.querySelector("#one").click()')
    page.wait_for_timeout(500)
    # A button that grows for good moves what's around it, and that does repaint.
    page.evaluate("document.querySelector('#one').style.height = '72px'")
    page.wait_for_timeout(500)
    matches(page, name, 'after a button grew')
    closed(page)


def changes(page, name):
    """What changes in a bar repaints that bar; what changes around glass in a sheet, that glass."""
    opened(page)
    for k, s in GLASS.items():
        page.evaluate(KEEP, [s, k + ' before'])
    work = page.evaluate(WORK, "(async () => { document.querySelector('header').style.background = '#ff3b00'; await new Promise(r => setTimeout(r, 500)); return 0; })")
    page.evaluate(KEEP, [GLASS['sheet'], 'header'])
    mean, _ = difference(page, 'sheet before', 'header', name)
    print(f'  {name}: the header changed color: {work}, the glass over it moved by {mean:.2f}')
    # (The bar itself, for the sheet's glass and for the button in it.)
    assert work['uploads'] <= 2, f'{name}: sheets repainted for a change inside a bar: {work}'
    assert mean > .05, f'{name}: the sheet kept the old header'
    page.evaluate("document.querySelector('#note').style.background = '#0060ff'")
    page.wait_for_timeout(500)
    page.evaluate(KEEP, [GLASS['three'], 'note'])
    mean, _ = difference(page, 'three before', 'note', name)
    print(f'  {name}: the note under a button changed color: its glass moved by {mean:.2f}')
    assert mean > 3, f'{name}: glass in the sheet kept the old note'
    matches(page, name, 'after both changes')
    closed(page)


def order(page, name):
    # The header is orange over a white page: the sheet's glass shows it where it lies over it.
    page.evaluate("document.querySelector('header').style.background = '#ff3b00'")
    page.add_style_tag(content='#sheet .lg-dialog-panel { height: calc(100dvh - 24px) !important; max-height: none !important; }')
    opened(page)
    page.evaluate(WORK, SCROLL % 5)
    page.wait_for_timeout(400)
    tint = page.evaluate("""() => { const c = document.querySelector('#sheet .lg-panel-glass canvas'), r = c.getBoundingClientRect();
      const copy = document.createElement('canvas'); copy.width = copy.height = 1; const x = copy.getContext('2d');
      const at = (y) => { x.clearRect(0, 0, 1, 1); x.drawImage(c, c.width / 2, y * c.height, 1, 1, 0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
      return {top: at((34 - r.top) / r.height), panel: r.top}; }""")
    print(f'  {name}: the sheet over the header: {tint}')
    r, g, b, _ = tint['top']
    assert r - b > 40, f'{name}: the sheet should show the header behind it: {tint}'
    closed(page)
    # A button half under the header: the header covers it, and isn't in its glass.
    at = page.evaluate("""() => { const b = document.querySelectorAll('.band .lg-button')[1]; scrollTo(0, b.getBoundingClientRect().top + scrollY - 46); return new Promise(r => setTimeout(() => {
      const c = b.querySelector('canvas'), copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height;
      const x = copy.getContext('2d'); x.drawImage(c, 0, 0); r([...x.getImageData(c.width / 4 | 0, 6, 1, 1).data]); }, 500)); }""")
    print(f'  {name}: a button half under the header: {at}')
    page.evaluate("document.querySelector('header').style.visibility = 'hidden'")
    page.wait_for_timeout(500)
    bare = page.evaluate("""() => { const c = document.querySelectorAll('.band .lg-button')[1].querySelector('canvas'), copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height;
      const x = copy.getContext('2d'); x.drawImage(c, 0, 0); return [...x.getImageData(c.width / 4 | 0, 6, 1, 1).data]; }""")
    assert max(abs(p - q) for p, q in zip(at, bare)) <= 6, f'{name}: a bar that covers the glass shows in it: {at}, without it {bare}'


def menu(page, name):
    glass = {'menu': '#more-glass'}

    def flat(what, selector):
        """The glass is as it is over the same bar without a `z-index`, which is read with the page."""
        page.evaluate(KEEP, [selector, 'apart'])
        page.evaluate("document.querySelector('header').style.zIndex = 'auto'; __scene.invalidate()")
        page.wait_for_timeout(600)
        page.evaluate(KEEP, [selector, 'flat'])
        page.evaluate("document.querySelector('header').style.zIndex = ''; __scene.invalidate()")
        page.wait_for_timeout(600)
        mean, most = difference(page, 'apart', 'flat', name)
        print(f'  {name}: {what}, against the bar painted into the page: mean {mean:.2f}, 99.9% within {most}')
        assert mean < 1.5 and most <= 24, f'{name}: {what} lost the bar behind it ({mean:.2f}, {most})'

    def toggle(open):
        page.evaluate(f'__menu.set({str(open).lower()})')
        page.wait_for_timeout(900)

    toggle(True)
    flat('a menu opened from the header', glass['menu'])
    work = page.evaluate(WORK, WAIT)
    print(f'  {name}: the menu open and still: {work}')
    assert work['uploads'] <= 2 and work['frames'] <= 4, f'{name}: an open menu keeps drawing: {work}'
    work = page.evaluate(WORK, SCROLL % 6)
    print(f'  {name}: 90 frames of the page moving under the menu: {work}')
    page.wait_for_timeout(500)
    matches(page, name, 'after the page moved', glass)
    toggle(False)
    page.evaluate('scrollTo(0, 0)')
    # The header as the sheet showed it has the button in it, which the menu then opens over.
    opened(page)
    page.evaluate(KEEP, [GLASS['sheet'], 'sheet'])
    closed(page)
    toggle(True)
    matches(page, name, 'after a sheet showed the header', glass)
    toggle(False)
    page.evaluate("""() => { const dot = document.createElement('i');
      dot.style.cssText = 'position: fixed; top: 20px; left: 180px; width: 20px; height: 20px; background: #0060ff';
      document.querySelector('header').append(dot); }""")
    page.add_style_tag(content='#sheet .lg-dialog-panel { height: calc(100dvh - 24px) !important; max-height: none !important; }')
    opened(page)
    flat('a sheet over a header with something fixed in it', GLASS['sheet'])
    closed(page)


# Scroll the page, and where the panel is from the header right away, before any script of the engine's
# has run, and two frames later.
RIDE = """async (y) => {
  const top = (id) => document.querySelector(id).getBoundingClientRect().top, apart = () => top('#more-panel') - top('header');
  scrollTo(0, y); const now = apart();
  for (let i = 0; i < 3; i++) await new Promise(r => requestAnimationFrame(r));
  return [now, apart(), top('header')];
}"""
# The visual viewport as a phone's toolbars leave it, sliding.
TOOLBARS = """async (height) => {
  Object.defineProperty(visualViewport, 'height', {value: height, configurable: true});
  visualViewport.dispatchEvent(new Event('resize'));
  for (let i = 0; i < 3; i++) await new Promise(r => requestAnimationFrame(r));
  return document.querySelector('#fruit-options').offsetHeight;
}"""


def ride(page, name):
    def through(stops, when, late=()):
        page.evaluate('__menu.set(true)')
        page.wait_for_timeout(900)
        at = page.evaluate(RIDE, page.evaluate('scrollY'))[1]
        for y in stops:
            now, then, header = page.evaluate(RIDE, y)
            assert abs(then - at) <= 1, f'{name}: {when}, scrolled to {y}: {then:.0f} px from the header, not {at:.0f}'
            assert y in late or abs(now - at) <= 1, f'{name}: {when}, scrolled to {y}: a script had to bring the menu back from {now - at:.0f} px away'
        page.evaluate('__menu.set(false)')
        page.wait_for_timeout(700)
        page.evaluate('scrollTo(0, 0)')
        print(f'  {name}: {when}, the menu stays {at:.0f} px from the header')

    page.evaluate('scrollTo(0, 0)')
    through([40, 300, 260, 900, 880, 0], 'the header stuck')
    page.evaluate("""() => { const note = document.createElement('div'); note.id = 'above'; note.style.height = '80px';
      document.body.prepend(note); scrollTo(0, 0); }""")
    # (Once each as it becomes stuck and comes loose, it can only follow.)
    through([30, 60, 400, 700, 660, 40, 10], 'a header with something above it', late=(400, 40))
    page.evaluate("document.querySelector('#above').remove()")

    page.goto(f'{args.url}/playground/bars.html?inline')
    page.wait_for_function('window.__selects?.fruit && document.querySelector("#fruit").dataset.glass === "live"')
    # (Short enough that the list opens upward.)
    page.set_viewport_size({'width': 440, 'height': 760})
    page.wait_for_timeout(300)
    page.evaluate('__selects.fruit.set(true)')
    page.wait_for_timeout(900)
    high = page.viewport_size['height']
    side, tall = page.evaluate("(p => [p.dataset.side, p.offsetHeight])(document.querySelector('#fruit-options'))")
    assert side == 'above', f'{name}: the list opened {side}'
    page.evaluate("scrollBy(0, document.querySelector('#fruit').getBoundingClientRect().top - 20)")
    after = [page.evaluate(TOOLBARS, high + by) for by in (30, 74, 20, 0)]
    print(f'  {name}: a list carried to the top of the screen, as toolbars slide: {tall} px tall, then {after}')
    assert set(after) == {tall}, f'{name}: the list was cut from {tall} px to {after}'


def back(page, name):
    page.goto(args.url.rstrip('/') + '/playground/bars.html?inline')
    page.wait_for_function("document.querySelector('#act [data-glass-lens]')?.dataset.glass === 'live'", timeout=10000)
    page.wait_for_timeout(700)
    for what, during in (('left alone', ''), ('measured while it was small', "document.querySelector('#act').parentElement.classList.toggle('seen')")):
        page.evaluate(KEEP, ['#act', 'before'])
        page.evaluate("document.querySelector('#act').click()")
        page.wait_for_timeout(700)
        page.evaluate(during)
        page.wait_for_timeout(300)
        page.keyboard.press('Escape')
        page.wait_for_timeout(900)
        page.evaluate(KEEP, ['#act', 'after'])
        mean, most = difference(page, 'before', 'after', name)
        print(f'  {name}: a button {what}, after its menu closed: mean {mean:.2f}, 99.9% within {most}')
        assert mean < 0.5 and most <= 8, f'{name}: a button {what} came back with other glass ({mean:.2f}, {most})'


# Scroll an element on for 100 frames, then say how far each glass showing in it was from where it was drawn, at worst.
CARRY = """(async () => {
  const s = document.querySelector('%s'), across = %s, at = () => across ? s.scrollLeft : s.scrollTop;
  const drawn = new Map(), port = s.getBoundingClientRect(), far = [], hosts = [...s.querySelectorAll('[data-glass-lens]')];
  for (const [kind, name] of [[CanvasRenderingContext2D, 'drawImage'], [ImageBitmapRenderingContext, 'transferFromImageBitmap']]) {
    const was = kind.prototype[name];
    kind.prototype[name] = function (...a) { const host = this.canvas.closest?.('[data-glass-lens]'); if (host) drawn.set(host, at()); return was.apply(this, a); };
  }
  for (const host of hosts) drawn.set(host, at());
  for (let i = 0; i < 100; i++) {
    if (across) s.scrollLeft += %d; else s.scrollTop += %d;
    await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
    for (const host of hosts) { const b = host.getBoundingClientRect(); if (b.bottom < port.bottom && b.top > port.top && b.left >= port.left && b.right <= port.right) far.push(Math.abs(at() - drawn.get(host))); }
  }
  far.sort((a, b) => a - b); window.__far = far[Math.floor(far.length * .98)];
  return 100; })"""
SHOWN = """([s, stem]) => { const port = document.querySelector(s).getBoundingClientRect();
  return [...document.querySelectorAll(s + ' [data-glass-lens]')].filter(h => { const b = h.getBoundingClientRect(); return h.id.startsWith(stem) && b.top > port.top && b.bottom < port.bottom && b.left >= port.left && b.right <= port.right; }).map(h => h.id); }"""


# How colorful a kept picture is: how far apart its red, green and blue are, on average.
TINT = """(name) => { const d = __kept[name].data; let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
  return +(sum / (d.length / 4)).toFixed(1); }"""


def carried(page, name):
    page.goto(args.url.rstrip('/') + '/playground/bars.html?long')
    page.wait_for_function("window.__sheet && ['#back', '#tabs', '#chip1'].every(s => document.querySelector(s).dataset.glass === 'live')", timeout=10000)
    page.wait_for_timeout(700)

    def rest(where, stem, what):
        shown = page.evaluate(SHOWN, [where, stem])
        assert len(shown) >= 2, f'{name}: {what}: only {shown} in view'
        matches(page, f'{name}, {what}', 'at rest', {id: '#' + id for id in shown})

    chips = page.evaluate(WORK, CARRY % ('.chips', 'true', 5, 0))
    print(f'  {name}: chips scrolled over a picture for 100 frames: {chips}, {page.evaluate("__far"):.0f} px behind')
    assert chips['frames'] >= 100 and page.evaluate('__far') <= 10, f'{name}: chips no longer show the picture they pass over: {chips}'
    page.wait_for_timeout(400)
    rest('.chips', 'chip', 'chips')

    opened(page)
    page.wait_for_timeout(300)
    form = page.evaluate(WORK, CARRY % ('#sheet .lg-sheet-content', 'false', 0, 5))
    far = page.evaluate('__far')
    print(f'  {name}: the form in the sheet scrolled for 100 frames: {form}, {far:.0f} px behind')
    assert form['uploads'] <= 12 and form['reads'] <= 2, f'{name}: scrolling the sheet read and painted it again: {form}'
    assert form['frames'] <= 550, f'{name}: every field was drawn on every frame: {form}'
    assert far <= 35, f'{name}: a field was drawn {far} px from where it is'
    page.wait_for_timeout(400)
    rest('#sheet .lg-sheet-content', 'row', 'the form')
    # A field is drawn half out of the sheet, over the bare page, and a frame later it's in.
    for id in ('row4', 'row5', 'row6', 'row7'):
        page.evaluate("""async (id) => {
          const s = document.querySelector('#sheet .lg-sheet-content'), frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r)));
          const below = () => document.getElementById(id).getBoundingClientRect().bottom - s.getBoundingClientRect().bottom;
          s.scrollTop += below() - 60; await new Promise(r => setTimeout(r, 300));
          for (const to of [20, 18, 16, -20]) { s.scrollTop += below() - to; await frame(); }
        }""", id)
        page.evaluate(KEEP, ['#' + id, id + ' in'])
        page.wait_for_timeout(400)
        page.evaluate(KEEP, ['#' + id, id])
        mean, most = difference(page, id + ' in', id, f'{name} {id}')
        print(f'  {name}: {id} just in from the edge, against at rest: mean {mean:.2f}, 99.9% within {most}')
        assert mean < 3 and most < 40, f'{name}: {id} still showed the page beside the sheet ({mean:.2f}, {most})'
    closed(page)

    page.evaluate('__plain.hidden = false')
    page.wait_for_function("document.querySelector('#own1').dataset.glass === 'live'", timeout=4000)
    page.wait_for_timeout(900)
    own = page.evaluate(WORK, CARRY % ('#plain .fields', 'false', 0, 5))
    print(f"  {name}: the form in an app's own sheet scrolled for 100 frames: {own}")
    assert own['frames'] <= 30 and own['MB'] <= 50, f'{name}: glass that a scroller carries was drawn again: {own}'
    # As it was carried, before it has rested: already right.
    shown = page.evaluate(SHOWN, ['#plain .fields', 'own'])
    for id in shown:
        page.evaluate(KEEP, ['#' + id, id + ' carried'])
    page.wait_for_timeout(500)
    rest('#plain .fields', 'own', "an app's own sheet")
    for id in shown:
        mean, most = difference(page, id + ' carried', id, f'{name} {id}')
        print(f'  {name}: {id} as it was carried, against at rest: mean {mean:.2f}, 99.9% within {most}')
        assert mean < 1.5, f'{name}: {id} was wrong while it was carried ({mean:.2f}, {most})'

    # The same sheet, scrolling itself instead of a box in it: its fields aren't fixed glass, over the page.
    page.goto(args.url.rstrip('/') + '/playground/bars.html?long=self')
    page.wait_for_function("window.__sheet && document.querySelector('#back').dataset.glass === 'live'", timeout=10000)
    page.evaluate('__plain.hidden = false')
    page.wait_for_function("document.querySelector('#own1').dataset.glass === 'live'", timeout=4000)
    page.wait_for_timeout(900)
    own = page.evaluate(WORK, CARRY % ('#plain', 'false', 0, 5))
    page.wait_for_timeout(400)
    tints = {}
    for id in page.evaluate(SHOWN, ['#plain', 'own']):
        page.evaluate(KEEP, ['#' + id, id])
        tints[id] = page.evaluate(TINT, id)
    print(f"  {name}: the same in a sheet that scrolls itself: {own}, colors in the white sheet's fields {tints}")
    assert len(tints) >= 2 and max(tints.values()) < 12, f"{name}: fields in a sheet that scrolls itself show the page behind it: {tints}"
    # Closed, and opened again under half the screen, where it counts as a bar; twice.
    for time in ('second', 'third'):
        page.evaluate("__plain.hidden = true; __plain.style.top = '460px'; __plain.scrollTop = 0")
        page.wait_for_timeout(500)
        page.evaluate('__plain.hidden = false')
        page.wait_for_timeout(900)
        tints = {}
        for id in page.evaluate(SHOWN, ['#plain', 'own']):
            page.evaluate(KEEP, ['#' + id, id])
            tints[id] = page.evaluate(TINT, id)
        print(f'  {name}: that sheet open a {time} time, lower: colors {tints}')
        assert len(tints) >= 2 and max(tints.values()) < 12, f'{name}: the sheet is missing from its fields the {time} time: {tints}'
    assert own['frames'] <= 30 and own['MB'] <= 50, f'{name}: glass that a scroller carries was drawn again: {own}'


with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch(**({'channel': args.channel} if args.channel and name == 'chromium' else {}))
        failures = []
        for part in (still, scroll, drift, same, select, search, late, tap, changes, order, menu, ride, back, carried):
            if args.only and part.__name__ not in args.only:
                continue
            page = browser.new_page(viewport={'width': 440, 'height': 860}, device_scale_factor=2)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(args.url.rstrip('/') + '/playground/bars.html')
            page.wait_for_function("window.__sheet && ['#back', '#tabs', '.band .lg-button'].every(s => document.querySelector(s).dataset.glass === 'live')", timeout=10000)
            page.wait_for_timeout(700)
            try:
                part(page, name)
            except AssertionError as failure:
                failures.append(str(failure))
                print('  FAILED', failure)
            assert not errors, f'{name}: page errors {errors}'
            page.close()
        browser.close()
        assert not failures, f'{len(failures)} failed'
print('bars: all passed')
