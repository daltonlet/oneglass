"""Run with both local playgrounds running and Python Playwright browsers installed."""
import argparse
import re
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument("--vanilla", default="http://127.0.0.1:4173")
parser.add_argument("--react", default="http://127.0.0.1:4174")
parser.add_argument("--browsers", nargs="+", default=["chromium", "webkit", "firefox"])
args = parser.parse_args()


def test_scene(page, worker):
    page.route("**/test-fixture", lambda route: route.fulfill(
        content_type="text/html", body="""<!doctype html><style>*{box-sizing:border-box}body{margin:0}
        #panel{position:absolute;top:50px;left:50px;width:320px;height:150px;overflow:auto}
        .band{height:140px;background:#1862b0;color:white;font:18px Arial;padding:4px}
        .red{background:#b32235}#lens{position:absolute;left:120px;top:84px;width:90px;height:50px}
        </style><div id="panel"><div class="band">Reference text</div><div class="band red">Second region</div>
        <div class="band">Third region</div></div><div id="lens"></div>"""))
    page.goto(args.vanilla + "/test-fixture")
    page.evaluate("""async worker => {
      const {createGlassEngine} = await import('/packages/oneglass/src/index.ts');
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...args){
        const ctx=original.call(this,kind,...args);if(kind==='webgl2'&&!window.testGL)window.testGL=ctx;return ctx;};
      const engine=createGlassEngine({worker}),panel=document.querySelector('#panel'),host=document.querySelector('#lens');
      const scene=engine.createScene({root:panel});
      const lens=scene.attachLens(host,{inspection:true,radius:0});
      window.fixture={engine,scene,lens,panel,host};
      // Read through a copy, which works whatever kind of context the canvas holds.
      window.pixel=()=>{const c=host.querySelector('canvas'),t=document.createElement('canvas');t.width=c.width;t.height=c.height;
        const x=t.getContext('2d');x.drawImage(c,0,0);
        return Array.from(x.getImageData(c.width/2,c.height/2,1,1).data).join(',');};
    }""", worker)
    try:
        page.wait_for_function("pixel()==='24,98,176,255'", timeout=8000)
    except Exception:
        print("Initial frame", page.evaluate("""async () => {
          let opticsError='';
          try{const {makeOptics}=await import('/packages/oneglass/src/optics');makeOptics(document.createElement('canvas'));}
          catch(error){opticsError=String(error);}
          return [fixture.engine.stats(),pixel(),opticsError,fixture.host.innerHTML];
        }"""), flush=True)
        raise
    page.evaluate("async () => {await document.fonts.ready; for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);}")
    initial = page.evaluate("fixture.engine.stats()")
    page.evaluate("fixture.host.style.transform='translateX(24px)'")
    page.wait_for_function("(n)=>fixture.engine.stats().presented>n", arg=initial["presented"])
    after = page.evaluate("fixture.engine.stats()")
    assert initial["textMeasurements"] > 0
    assert initial["textMeasurements"] == after["textMeasurements"], (initial, after)
    page.evaluate("fixture.panel.scrollTop=145")
    page.wait_for_function("pixel()==='179,34,53,255'")
    page.evaluate("""() => {fixture.panel.children[1].style.backgroundColor='rgb(18, 99, 47)'}""")
    page.wait_for_function("pixel()==='18,99,47,255'")
    page.evaluate("""() => {
      const c=document.createElement('canvas');c.width=220;c.height=120;
      Object.assign(c.style,{position:'absolute',top:'145px',left:'30px'});
      fixture.panel.append(c);const source=fixture.scene.registerSource(c);
      window.liveColor=(color)=>{const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,220,120);source.invalidate();};
      liveColor('#ee5533');
    }""")
    page.wait_for_function("pixel()==='238,85,51,255'")
    reads=page.evaluate("fixture.engine.stats().textMeasurements")
    page.evaluate("liveColor('#ffcc11')")
    page.wait_for_function("pixel()==='255,204,17,255'")
    assert reads == page.evaluate("fixture.engine.stats().textMeasurements")
    page.evaluate("fixture.lens.update({inspection:false,tint:.5})")
    page.wait_for_function("pixel()!=='255,204,17,255' && pixel()!=='0,0,0,0'")
    if not worker:
        page.evaluate("window.loss=testGL.getExtension('WEBGL_lose_context');loss.loseContext()")
        page.wait_for_function("fixture.engine.stats().backend==='unavailable'")
        page.evaluate("loss.restoreContext()")
        page.wait_for_function("fixture.engine.stats().backend==='main' && fixture.host.querySelector('canvas').style.visibility==='visible'")
    page.evaluate("""() => {
      fixture.lens.update({inspection:true});fixture.panel.scrollTop=0;
      Object.assign(fixture.host.style,{left:'50px',top:'50px',width:'180px',transform:'none'});
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    }""")
    page.wait_for_function("fixture.host.querySelector('canvas').width===180 && pixel()==='24,98,176,255'")
    # Compare the reconstructed text and actual DOM text at identical viewport coordinates.
    import base64
    canvas=page.locator('#lens canvas')
    clip={"x":50,"y":50,"width":180,"height":46}
    reconstructed=page.screenshot(clip=clip)
    canvas.evaluate("el=>el.style.opacity='0'")
    native=page.screenshot(clip=clip)
    boxes=page.evaluate("""async images=>Promise.all(images.map(async data=>{
       const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
       const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
       const ctx=c.getContext('2d');ctx.drawImage(img,0,0);const {data:p}=ctx.getImageData(0,0,c.width,c.height);
       let l=c.width,t=c.height,r=-1,b=-1;
       for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
         if(p[(y*c.width+x)*4]>200){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);}
       }
       return [l,t,r,b];
    }))""", [base64.b64encode(image).decode() for image in (reconstructed,native)])
    assert boxes[0][2]>boxes[0][0] and max(abs(a-b) for a,b in zip(*boxes))<=2, boxes
    if worker and after["backend"]=="worker":
        # A lens that moved in the last 300 ms renders on the page thread; let it settle so the
        # next frame goes through the worker.
        page.wait_for_timeout(400)
        # Hold a texture upload, move to a different scroll region, then release the obsolete frame.
        page.evaluate("""() => {
          const capture=window.createImageBitmap.bind(window);
          window.createImageBitmap=async (...args)=>{
            window.createImageBitmap=capture;
            const image=await capture(...args);await new Promise(resolve=>window.releaseUpload=resolve);return image;
          };
          fixture.panel.children[0].style.backgroundColor='#c52626';
        }""")
        page.wait_for_function("typeof releaseUpload==='function'")
        before=page.evaluate("fixture.engine.stats().discarded")
        page.evaluate("""() => {fixture.panel.scrollTop=270;window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})); releaseUpload();}""")
        page.wait_for_function("(n)=>fixture.engine.stats().discarded>n",arg=before)
        # The new region, not the obsolete frame: the lens's centre column (inspection) matches
        # the page's own pixels beneath it, text included. (A single hard-coded pixel landed on a
        # line of text in the band, depending on timing.)
        page.wait_for_timeout(600)
        lens_column=page.evaluate("""() => {const c=fixture.host.querySelector('canvas'),t=document.createElement('canvas');
          t.width=c.width;t.height=c.height;const x=t.getContext('2d');x.drawImage(c,0,0);const out=[];
          for(let i=0;i<10;i++)out.push(Array.from(x.getImageData(c.width/2,Math.floor((i+.5)*c.height/10),1,1).data).slice(0,3));return out;}""")
        box=page.evaluate("(() => {const r=fixture.host.getBoundingClientRect();return [r.left,r.top,r.width,r.height];})()")
        page.locator('#lens canvas').evaluate("el=>el.style.opacity='0'")
        shot=page.screenshot(clip={'x':box[0]+box[2]/2,'y':box[1],'width':1,'height':box[3]})
        page_column=page.evaluate("""async d=>{const img=new Image();img.src='data:image/png;base64,'+d;await img.decode();
          const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d');x.drawImage(img,0,0);
          const out=[];for(let i=0;i<10;i++)out.push(Array.from(x.getImageData(0,Math.floor((i+.5)*c.height/10),1,1).data).slice(0,3));return out;}""",
          base64.b64encode(shot).decode())
        page.locator('#lens canvas').evaluate("el=>el.style.opacity=''")
        assert max(abs(a-b) for p,q in zip(lens_column,page_column) for a,b in zip(p,q))<=4, (lens_column,page_column)
    page.evaluate("fixture.engine.dispose();fixture.engine.dispose()")
    assert page.locator("#lens canvas").count() == 0
    return after["backend"]


def test_primary(page, url, studies):
    # A freshly restored document needs its scroll extent before the compositor starts.
    assert 'class="plate-rules"' in page.request.get(url).text()
    page.goto(url)
    canvas=page.locator('#navbar canvas')
    expect(canvas).to_have_attribute('data-presentation','worker-direct')
    expect(canvas).to_be_visible()
    page.get_by_role('link',name='Plates',exact=True).click()
    assert page.url.endswith('#plates')
    toggle=page.get_by_role('button',name='Alignment view')
    toggle.click()
    expect(toggle).to_have_attribute('aria-pressed','true')
    assert page.locator('#navbar').evaluate("""el=>{
      const b=el.getBoundingClientRect();
      // A fixed pill spanning the viewport, inset from its edges.
      return getComputedStyle(el).position==='fixed' && b.top>=0 && b.width>document.documentElement.clientWidth*.5;
    }""")
    page.goto(studies)
    page.goto(url)
    expect(canvas).to_be_visible()
    page.evaluate("""async ()=>{
      scrollTo({top:672,behavior:'instant'});
      // WebKit records the restorable position a few hundred milliseconds after scrolling.
      await new Promise(r=>setTimeout(r,500));
    }""")
    assert abs(page.evaluate('scrollY')-672)<=1
    page.reload()
    page.wait_for_function('Math.abs(scrollY-672)<=1')
    expect(canvas).to_be_visible()
    page.evaluate("async()=>{for(let i=0;i<12;i++)await new Promise(requestAnimationFrame)}")
    page.goto(studies)
    page.go_back()
    page.wait_for_function('Math.abs(scrollY-672)<=1')
    expect(canvas).to_be_visible()


with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:
            page = browser.new_page(viewport={"width":1024,"height":780})
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            print(name, "main", test_scene(page, False), flush=True)
            print(name, "preferred", test_scene(page, True), flush=True)
            studies=args.vanilla.rstrip("/")+"/playground/studies.html"
            test_primary(page,args.vanilla,studies)
            test_primary(page,args.react.rstrip("/")+"/navbar",args.react.rstrip("/")+"/studies")
            for url in [studies,args.react.rstrip("/")+"/studies"]:
                page.goto(url)
                expect(page.locator("output")).to_contain_text(re.compile(r"[1-9]\d* frames"))
                inspect=page.get_by_role("button", name="Alignment view")
                inspect.click()
                expect(inspect).to_have_attribute("aria-pressed","true")
                switch=page.get_by_role("switch",name="Animate print")
                switch.click()
                expect(switch).to_have_attribute("aria-checked","true")
                switch.focus()
                page.keyboard.press("Space")
                expect(switch).to_have_attribute("aria-checked","false")
                box=switch.bounding_box()
                page.mouse.move(box["x"]+10,box["y"]+box["height"]/2)
                page.mouse.down()
                page.mouse.move(box["x"]+box["width"]-5,box["y"]+box["height"]/2,steps=5)
                page.mouse.up()
                expect(switch).to_have_attribute("aria-checked","true")
                slider=page.get_by_role("slider")
                slider.focus()
                page.keyboard.press("ArrowRight")
                expect(slider).to_have_value("12")
                navigation=page.get_by_role("button",name="Sections")
                navigation.click()
                expect(page.get_by_role("navigation",name="Sections")).to_be_visible()
                page.keyboard.press("Escape")
                expect(navigation).to_have_attribute("aria-expanded","false")
                box=navigation.bounding_box()
                page.mouse.move(box["x"]+box["width"]/2,box["y"]+box["height"]/2)
                page.mouse.down()
                expect(navigation).to_have_attribute("aria-expanded","true")
                page.mouse.up()
                page.get_by_role("link",name="Scroll panel").click()
                expect(navigation).to_have_attribute("aria-expanded","false")
                assert page.url.endswith("#panel")
            page.add_init_script("window.Worker=class {constructor(){throw Error('simulated disabled worker')}}")
            page.goto(studies)
            expect(page.locator('output')).to_contain_text(re.compile(r"main.*[1-9]\d* frames"))
            page.goto(args.vanilla)
            fixed=page.locator('#navbar canvas')
            expect(fixed).to_have_attribute('data-presentation','main-direct')
            expect(fixed).to_be_visible()
            page.evaluate("""()=>{
              const surface=document.querySelector('#navbar canvas');
              window.contextLoss=surface.getContext('webgl2').getExtension('WEBGL_lose_context');
              contextLoss.loseContext();
            }""")
            expect(fixed).to_be_hidden()
            page.evaluate('contextLoss.restoreContext()')
            expect(fixed).to_be_visible()
            # WebKit reports a load that a navigation cancels as a page error: module workers still
            # loading when test_primary moves on at once, and Next.js link prefetches. A worker that
            # really failed would also fail the worker-direct presentation checks above.
            if name == "webkit":
                errors = [e for e in errors if e != "Importing a module script failed." and not e.endswith("due to access control checks.")]
            assert not errors, errors
            print(name,"playgrounds and controls passed",flush=True)
        finally:
            browser.close()
