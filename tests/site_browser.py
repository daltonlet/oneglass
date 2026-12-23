"""Run against the Next.js site (npm run dev -w site): python tests/site_browser.py [--url URL] [--browsers webkit chromium].

Navigates every demo through client-side links, so the root layout's GlassProvider persists, and
checks that the server markup hydrates cleanly, each lens goes live, and the scroller demo's glass
follows its element.
"""
import argparse
import base64
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4174')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
args = parser.parse_args()

LIVE = "ids=>ids.every(id=>{const c=document.getElementById(id)?.querySelector('canvas');return c&&(c.style.visibility==='visible'||document.getElementById(id).dataset.glass==='live')})"
# The same by CSS selector: every match on screen has a presented canvas (lenses draw once visible).
LIVE_ALL = "sel=>{const els=[...document.querySelectorAll(sel)].filter(e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight});return els.length>0&&els.every(e=>{const c=e.querySelector('canvas');return c&&(c.style.visibility==='visible'||e.dataset.glass==='live')})}"
# Glass over an element scroller samples the scroller's content: the tab bar's canvas matches the
# page once the scroller moves. Compares composited pixels with and without the bar's glass.
COMPARE = """async ({a,b,r})=>{
  const sample=async d=>{const img=new Image();img.src='data:image/png;base64,'+d;await img.decode();
    const c=document.createElement('canvas');c.width=r.width;c.height=r.height;const x=c.getContext('2d'),s=img.naturalWidth/innerWidth;
    x.drawImage(img,r.x*s,r.y*s,r.width*s,r.height*s,0,0,r.width,r.height);return x.getImageData(0,0,r.width,r.height).data;};
  const [g,w]=await Promise.all([sample(a),sample(b)]);let sum=0;
  for(let i=0;i<g.length;i+=4)sum+=Math.max(...[0,1,2].map(k=>Math.abs(g[i+k]-w[i+k])));
  return sum/(g.length/4);}"""

with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:
            page = browser.new_page(viewport={'width': 430, 'height': 860}, device_scale_factor=2)
            errors, warnings = [], []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: (errors if m.type == 'error' else warnings).append(m.text) if m.type in ('error', 'warning') else None)
            page.goto(args.url + '/')
            page.wait_for_selector('text=OneGlass')
            # A marker on window survives client-side navigations but not full reloads.
            page.evaluate('window.__spa = true')

            # The home page's cards are glass, rendered from a server component.
            page.wait_for_function(LIVE_ALL, arg='.site-home li', timeout=15000)

            page.click('a[href="/showcase"]')
            page.wait_for_function(LIVE_ALL, arg='.sc-nav, .sc-tabs', timeout=15000)
            # The hero's switch shows what its lenses sampled (inspection) and back.
            page.locator('.sc-stage').scroll_into_view_if_needed()
            page.wait_for_function(LIVE_ALL, arg='.sc-stage [data-glass-lens]', timeout=15000)
            page.get_by_role('radio', name='What it sees').click()
            page.wait_for_selector(".sc-stage[data-view='sees']")
            page.get_by_role('radio', name='Glass', exact=True).click()
            # Lenses in the page draw once they are on screen.
            page.locator('#how .scroll-frame >> nth=0').scroll_into_view_if_needed()
            page.wait_for_function(LIVE_ALL, arg='.scroll-lens', timeout=10000)
            page.locator('#presets').scroll_into_view_if_needed()
            page.wait_for_function(LIVE_ALL, arg='.preset-lens', timeout=15000)
            # A tile per preset, plus one with a material of its own.
            assert page.locator('.preset-tile').count() >= 12
            # Tapping a tab scrolls to its section (Lab is the fourth of six).
            tabs = page.locator('.sc-tabs').bounding_box()
            page.mouse.click(tabs['x'] + tabs['width'] * 3.5 / 6, tabs['y'] + tabs['height'] / 2)
            page.wait_for_function("Math.abs(document.getElementById('lab').getBoundingClientRect().top - 40) < 40", timeout=5000)
            # The material lab's sliders drive the lens and the code sample.
            page.wait_for_function(LIVE_ALL, arg='.lab-lens', timeout=10000)
            before = page.locator('.lab-panel .code code').inner_text()
            page.locator('.lab-row', has_text='Refraction').locator('input').fill('-40')
            page.wait_for_function("document.querySelector('.lab-panel .code code').textContent.includes('refraction: -40')")
            assert before != page.locator('.lab-panel .code code').inner_text()
            # The theme toggle switches the page and its glass to dark. (Dispatched: Next's draggable
            # development badge may be parked over it.)
            page.get_by_role('radio', name='Dark theme').dispatch_event('click')
            page.wait_for_function("document.querySelector('.sc').dataset.theme==='dark' && getComputedStyle(document.querySelector('.sc')).colorScheme==='dark'")
            page.get_by_role('radio', name='System theme').dispatch_event('click')
            # Controls respond: a controlled switch, and a menu whose pick changes its label.
            page.locator('#components').scroll_into_view_if_needed()
            switch = page.get_by_role('switch', name='Notifications')
            assert switch.get_attribute('aria-checked') == 'true'
            switch.click()
            page.wait_for_function("document.querySelector('[aria-label=\"Notifications\"]').getAttribute('aria-checked')==='false'")
            # A named switch keeps its form checkbox in step.
            page.wait_for_function("document.querySelector('input[name=notifications]').checked===false")
            page.get_by_role('button', name='Sort: Newest').click()
            page.get_by_role('menuitemcheckbox', name='Oldest').click()
            page.wait_for_selector('text=Sort: Oldest')
            # Canvas and video demos, and the tab bar beside the phone demo's scroller.
            page.locator('.sources').scroll_into_view_if_needed()
            page.wait_for_function(LIVE_ALL, arg='.live-lens, .video-lens, .video-bar', timeout=10000)
            page.locator('.phone').scroll_into_view_if_needed()
            page.wait_for_function(LIVE_ALL, arg='.phone-tabs', timeout=10000)
            # The visibility grid's lenses draw, and every lens host reports a state.
            page.locator('.see-grid').scroll_into_view_if_needed()
            page.wait_for_function(LIVE_ALL, arg='.see-lens', timeout=10000)
            states = page.evaluate("[...new Set([...document.querySelectorAll('[data-glass-lens]')].map(e => e.dataset.glass))]")
            assert set(states) <= {'pending', 'live'}, states

            # The fixed tab bar covers the footer's links, so click the link itself.
            page.locator('footer a[href="/sandbox"]').dispatch_event('click')
            page.wait_for_url('**/sandbox')
            page.wait_for_function(LIVE_ALL, arg='header[data-glass-lens], main [data-glass-lens]', timeout=15000)
            page.go_back()
            page.wait_for_selector('.sc')
            page.click('a.sc-brand[href="/"]')
            page.wait_for_selector('text=Engine demos')

            page.click('a[href="/tab-bar"]')
            page.wait_for_function(LIVE, arg=['topbar', 'tabbar'], timeout=15000)
            box = page.locator('#tabbar').bounding_box()
            page.mouse.click(box['x'] + box['width'] * 2.5 / 4, box['y'] + box['height'] / 2)
            page.wait_for_function("document.getElementById('section-title').textContent==='Activity'")

            page.click('a[href="/tab-bar?scroller"]')
            page.wait_for_selector('.app-scroller')
            page.wait_for_function(LIVE, arg=['topbar', 'tabbar'], timeout=15000)
            page.wait_for_timeout(600)
            region = page.evaluate("()=>{const t=document.getElementById('tabbar').getBoundingClientRect();return {x:Math.round(t.x+30),y:Math.round(t.y+6),width:Math.round(t.width-60),height:Math.round(t.height-12)}}")
            means = []
            for top in (0, 1400):
                page.evaluate('t=>{document.querySelector(".app-scroller").scrollTop=t}', top)
                page.wait_for_timeout(500)
                shot = lambda: base64.b64encode(page.screenshot()).decode()
                a = shot()
                page.evaluate("async()=>{document.getElementById('tabbar').style.opacity='0';await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)}")
                b = shot()
                page.evaluate("async()=>{document.getElementById('tabbar').style.removeProperty('opacity');await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)}")
                means.append(round(page.evaluate(COMPARE, {'a': a, 'b': b, 'r': region}), 1))
            # The bar's own platter, icons and refraction differ from the bare page, by a similar
            # amount at any offset; glass left on the first offset's content would differ far more.
            assert means[1] < max(40, means[0] * 2), ('glass did not follow the scroller', means)

            page.click('a[href="/"]')
            page.wait_for_selector('text=OneGlass')
            page.click('a[href="/studies"]')
            page.wait_for_selector('.sample-lens canvas', state='attached', timeout=15000)
            page.click('a[href="/navbar"]')
            page.wait_for_function(LIVE, arg=['navbar'], timeout=15000)
            assert page.evaluate('window.__spa === true'), 'a link reloaded the page instead of navigating'
            hydration = [w for w in warnings + errors if 'ydrat' in w or 'did not match' in w]
            assert not hydration, hydration
            assert not errors, errors
            print(name, 'site passed; tab bar difference at two scroller offsets', means, flush=True)
        finally:
            browser.close()
