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
