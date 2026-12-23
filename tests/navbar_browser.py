"""Run against the vanilla playground. Include --browsers safari for installed macOS Safari."""
import argparse
import base64
import json
import math
from pathlib import Path
import socket
import subprocess
from statistics import median
import time
import urllib.error
import urllib.request
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from contextlib import contextmanager

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4173/')
parser.add_argument('--motion', action='store_true', help='Measure glass/body scroll alignment in composited screenshots')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium', 'firefox'])
args = parser.parse_args()
scroll_benchmark = Path(__file__).with_name('navbar_scroll.js').read_text().strip().removesuffix(';')
ready = """async () => {
  const header=document.querySelector('#navbar');
  const deadline=performance.now()+10000;
  while (header.querySelector('canvas')?.style.visibility!=='visible') {
    if(performance.now()>deadline)throw Error('Navbar did not present');
    await new Promise(r=>setTimeout(r,20));
  }
  const b=header.getBoundingClientRect();
  if(getComputedStyle(header).position!=='fixed' || b.top<0 || b.width<document.documentElement.clientWidth*.5)
    throw Error('Navbar is not a fixed bar across the viewport');
}"""


@contextmanager
def native_safari():
    """Use the WebDriver protocol without changing Safari's Remote Automation setting."""
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    base = 'http://127.0.0.1:'+str(port)
    driver = subprocess.Popen(['/usr/bin/safaridriver', '-p', str(port)])

    def request(path, data=None, method=None):
        req=urllib.request.Request(base+path, data=None if data is None else json.dumps(data).encode(),
                                   headers={'Content-Type':'application/json'},method=method)
        try:
            with urllib.request.urlopen(req,timeout=45) as response:
                return json.load(response)['value']
        except urllib.error.HTTPError as exc:
            raise RuntimeError(exc.read().decode()[:700]) from exc

    sid=None
    try:
        for attempt in range(40):
            try:
                request('/status')
                break
            except OSError:
                time.sleep(.2)
        session=request('/session', {'capabilities':{'alwaysMatch':{'browserName':'safari'}}})
        sid='/session/'+session['sessionId']
        request(sid+'/window/rect',{'width':1280,'height':960})
        print('Safari',session['capabilities'].get('browserVersion'),flush=True)

        def evaluate(fn,arg=None):
            js='const [arg,done]=arguments;Promise.resolve().then(()=>('+fn+')(arg)).then(value=>done({value:value??null}),e=>done({error:String(e)}));'
            result=request(sid+'/execute/async',{'script':js,'args':[arg]})
            if 'error' in result:
                raise AssertionError(result['error'])
            return result['value']

        yield lambda url:request(sid+'/url',{'url':url}),evaluate,lambda:request(sid+'/screenshot')
    finally:
        try:
            if sid:
                request(sid,method='DELETE')
        finally:
            driver.terminate()
            driver.wait(timeout=4)


@contextmanager
def playwright_browser(name):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as playwright:
        browser=getattr(playwright,name).launch()
        try:
            page=browser.new_page(viewport={'width':1280,'height':820},device_scale_factor=2)
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            if name=='chromium':
                # Capture the visible surface directly. A document-space clip can move during smooth scrolling.
                session=page.context.new_cdp_session(page)
                screenshot=lambda:session.send('Page.captureScreenshot',{'format':'png','captureBeyondViewport':False})['data']
            else:
                screenshot=lambda:base64.b64encode(page.screenshot(caret='initial')).decode()
            yield page.goto,page.evaluate,screenshot
            assert not errors,errors
        finally:
            browser.close()


def compare_body(evaluate,screenshot,region,expect_stripes=False,expect_optics=False):
    # Compare browser-composited pixels, including the transferred canvas placeholder.
    with_glass=screenshot()
    evaluate("""async ()=>{
      document.querySelector('#navbar').style.opacity='0';
      await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
    }""")
    try:
        without_glass=screenshot()
    finally:
        evaluate("""async ()=>{
          document.querySelector('#navbar').style.removeProperty('opacity');
          await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
        }""")
    result=evaluate("""async ({a,b,region})=>{
      const sample=async data=>{
        const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
        const canvas=document.createElement('canvas');canvas.width=region.width;canvas.height=region.height;
        const ctx=canvas.getContext('2d'),scale=img.naturalWidth/innerWidth;
        ctx.drawImage(img,region.x*scale,region.y*scale,region.width*scale,region.height*scale,0,0,region.width,region.height);
        return ctx.getImageData(0,0,canvas.width,canvas.height).data;
      };
      const [got,want]=await Promise.all([sample(a),sample(b)]);
      let bad=0,delta=0,lo=255,hi=0;
      for(let i=0;i<got.length;i+=4){
        const d=Math.max(...[0,1,2].map(c=>Math.abs(got[i+c]-want[i+c])));
        if(d>15)bad++;delta+=d;lo=Math.min(lo,want[i]);hi=Math.max(hi,want[i]);
      }
      const transitions=Array.from({length:region.height-1},(_,y)=>
        Math.abs(want[(y+1)*region.width*4]-want[y*region.width*4])).reduce((a,b)=>a+b,0);
      return {different:bad/(got.length/4),mean:delta/(got.length/4),nativeRange:hi-lo,
        edgeError:transitions?delta/(region.width*transitions):null,
        ...(bad ? {edge:[got,want].map(p=>Array.from({length:16},(_,y)=>p[y*region.width*4])),
          origin:document.querySelector('.plate-rules').getBoundingClientRect().y+scrollY} : {})};
    }""",{'a':with_glass,'b':without_glass,'region':region})
    if expect_stripes:
        assert result['nativeRange']>80,('expected contrasting body artwork',result)
    if expect_optics:
        assert result['mean']>8, ('expected visible refraction and tint',result)
    elif expect_stripes:
        # At 2x scale engines can snap the native gradient to different half-pixel boundaries.
        assert result['edgeError'] is not None and result['edgeError']<.65,('rule-edge error in CSS pixels',result)
    else:
        # Canvas text and native text can differ by half a pixel of antialiasing at glyph edges.
        assert result['different']<.1 and result['mean']<5,('navbar alignment',result)
    return result


def motion_probe(evaluate,screenshot):
    # Encode document Y as a color phase. Both readings come from a single real screenshot:
    # one inside the glass, one in the native body immediately below it.
    point=evaluate("""async ()=>{
      const c=document.createElement('canvas');c.width=1;c.height=Math.ceil(document.body.scrollHeight);
      const ctx=c.getContext('2d'),img=ctx.createImageData(1,c.height);
      const stride=Math.ceil(c.height/235),period=256;
      for(let y=0;y<c.height;y++){
        const a=2*Math.PI*y/period;
        img.data.set([128+116*Math.cos(a),128+116*Math.sin(a),8+Math.floor(y/stride),255],y*4);
      }
      ctx.putImageData(img,0,0);
      const tape=new Image();tape.src=c.toDataURL();await tape.decode();tape.id='motion-probe';
      Object.assign(tape.style,{position:'absolute',left:'43vw',top:'0',width:'16px',height:c.height+'px',maxWidth:'none',zIndex:'4',pointerEvents:'none'});
      document.body.append(tape);
      // Independent control. This is a still image translated only by the browser's root scroll timeline.
      const wrap=document.createElement('div'),control=tape.cloneNode(),style=document.createElement('style');
      wrap.id='timeline-probe';wrap.setAttribute('data-glass-exclude','');control.removeAttribute('id');
      Object.assign(wrap.style,{position:'fixed',zIndex:'999',left:'46vw',top:'0',width:'16px',height:'64px',overflow:'hidden'});
      const range=document.scrollingElement.scrollHeight-document.documentElement.clientHeight;
      style.textContent='@keyframes scrollControl {to {transform: translateY(-'+range+'px)}}';
      Object.assign(control.style,{left:'0',animation:'scrollControl linear both',animationTimeline:'scroll(root y)',willChange:'transform'});
      wrap.append(style,control);document.body.append(wrap);scrollTo(0,180);
      await new Promise(r=>setTimeout(r,450));
      const rect=tape.getBoundingClientRect(),nav=document.querySelector('#navbar').getBoundingClientRect();
      Object.assign(wrap.style,{top:nav.top+'px',height:nav.height+'px'});control.style.top=-nav.top+'px';
      return {x:rect.left+8,control:wrap.getBoundingClientRect().left+8,inside:nav.top+nav.height/2,body:nav.bottom+44,
              stride,period,hasTimeline:CSS.supports('animation-timeline:scroll(root y)')};
    }""")
    def error():
        return evaluate("""async ({data,x,control,inside,body,stride,period,hasTimeline})=>{
          const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
          const scale=img.naturalWidth/innerWidth;
          const c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d');
          const phase=(at,y,optional=false)=>{
            ctx.drawImage(img,Math.floor(at*scale),Math.floor((y+.5)*scale),1,1,0,0,1,1);
            const [r,g,b]=ctx.getImageData(0,0,1,1).data;
            if(Math.abs(Math.hypot(r-128,g-128)-116)>5){
              if(optional)return null;
              throw Error('Missing motion strip at '+[at,y]+', RGB '+[r,g,b]+', scroll '+scrollY);
            }
            const fine=Math.atan2(g-128,r-128)*period/(2*Math.PI);
            return fine + period*Math.round(((b-8+.5)*stride-fine)/period);
          };
          const bodyY=phase(x,body),ground=bodyY-(body-inside);
          const reference=hasTimeline?phase(control,inside,true):null;
          return [ground-phase(x,inside),reference===null?null:ground-reference,bodyY];
        }""",{'data':screenshot(),**point})
    stationary=error()
    assert abs(stationary[0])<2 and abs(stationary[2]-180-point['body'])<2, ('stationary phase',stationary)
    evaluate("""()=>{
      let goal=1080,raf;
      const go=()=>scrollTo({top:goal,behavior:'smooth'});
      function watch(){
        if(Math.abs(scrollY-goal)<1){goal=goal===1080?180:1080;go();}
        raf=requestAnimationFrame(watch);
      }
      go();raf=requestAnimationFrame(watch);
      window.endMotionProbe=()=>{cancelAnimationFrame(raf);scrollTo({top:scrollY,behavior:'instant'});document.querySelector('#motion-probe').remove();document.querySelector('#timeline-probe').remove();};
    }""")
    try:
        readings=[error() for _ in range(24)]
        def distribution(index):
            offsets=sorted(abs(r[index]) for r in readings if r[index] is not None)
            return {'readable':len(offsets),'medianAbsPx':round(median(offsets),1),
                    'p95AbsPx':round(offsets[math.ceil(len(offsets)*.95)-1],1),
                    'maxAbsPx':round(offsets[-1],1)} if offsets else {'readable':0}
        return {'screenshots':len(readings),'stationaryPx':round(stationary[0],2),
                'glass':distribution(0),'nativeTimeline':distribution(1) if stationary[1] is not None and abs(stationary[1])<2 else None,
                'nativeBodyRange':[round(min(r[2] for r in readings)),round(max(r[2] for r in readings))]}
    finally:
        evaluate('()=>endMotionProbe()')


def run(name,commands):
    goto,evaluate,screenshot=commands
    for worker in [True,False]:
        url=urlsplit(args.url)
        query=dict(parse_qsl(url.query))
        if not worker:
            query['worker']='off'
        goto(urlunsplit(url._replace(query=urlencode(query))))
        evaluate(ready)
        bench=evaluate(scroll_benchmark,{'slowUpload':24 if worker else 0})
        print(name,'+24ms upload' if worker else 'main',json.dumps(bench),flush=True)
        assert bench['path']==('worker-direct' if worker else 'main-direct'),bench
        assert bench['observedScrollChanges']>130 and bench['hiddenSamples']==0,bench
        # Rasters count 128 CSS pixel tiles painted ahead of travel, not whole-band captures.
        assert bench['reads']<10 and bench['rasters']<48 and bench['presented']>55,bench
        # Place several complete black/green rules under the glass so a stale crop cannot pass.
        region=evaluate("""async () => {
          document.querySelector('#alignment').click();
          const b=document.querySelector('.plate-rules').getBoundingClientRect();
          const nav=document.querySelector('#navbar').getBoundingClientRect();
          scrollTo(0,Math.round(scrollY+b.top+80));
          await new Promise(r=>setTimeout(r,350));
          return {x:Math.floor(b.left+b.width*.1),y:Math.round(nav.top+nav.height/2-20),width:40,height:40};
        }""")
        evaluate(ready)
        print(name,'stripe comparison',compare_body(evaluate,screenshot,region,True),flush=True)
        evaluate("async()=>{document.querySelector('#alignment').click();await new Promise(r=>setTimeout(r,160));}")
        print(name,'optical comparison',compare_body(evaluate,screenshot,region,True,True),flush=True)
        evaluate("async()=>{document.querySelector('#alignment').click();await new Promise(r=>setTimeout(r,120));}")
        smooth=evaluate("""async ()=>{
          const start=scrollY, goal=start+620;
          scrollTo({top:goal,behavior:'smooth'});
          let changes=0,hidden=0,previous=start,settled=0;const deadline=performance.now()+4000;
          while(performance.now()<deadline && settled<8){
            await new Promise(requestAnimationFrame);
            if(previous!==scrollY)changes++;previous=scrollY;
            if(document.querySelector('#navbar canvas').style.visibility==='hidden')hidden++;
            settled=Math.abs(scrollY-goal)<=1?settled+1:0;
          }
          return {changes,hidden,finished:Math.abs(scrollY-goal)<=1};
        }""")
        assert smooth['finished'] and smooth['hidden']==0,smooth
        print(name,'native smooth scroll',smooth,flush=True)
        if worker:
            # Safari's smooth scroll crosses a long page in a few steps of thousands of pixels, far
            # past the resident tiles. The glass stays through it: no flash of the fallback.
            crossing=evaluate("""async ()=>{
              const host=document.querySelector('#navbar'),seen=[],start=scrollY,far=document.body.scrollHeight-innerHeight;
              const watch=new MutationObserver(()=>seen.push(host.dataset.glass));
              watch.observe(host,{attributes:true,attributeFilter:['data-glass']});
              const frame=()=>new Promise(requestAnimationFrame);let farthest=0;
              for(const to of [far,0])for(let i=1;i<=6;i++){
                const from=scrollY;scrollTo({top:to===far?far*i/6:far*(1-i/6),behavior:'instant'});
                farthest=Math.max(farthest,Math.abs(scrollY-from));await frame();await frame();
              }
              // A page that keeps its thread busy as it lands, longer than the glass waits for tiles.
              const busy=ms=>{const end=performance.now()+ms;while(performance.now()<end);};
              for(const to of [far,start]){
                scrollTo({top:to,behavior:'instant'});await frame();busy(400);
                await new Promise(r=>setTimeout(r));busy(120);await new Promise(r=>setTimeout(r,350));
              }
              watch.disconnect();
              return {seen,farthest,now:host.dataset.glass};
            }""")
            assert crossing['farthest']>500 and crossing['seen']==[] and crossing['now']=='live',crossing
            print(name,'crossed the page in big steps',crossing,flush=True)
            # Where the new tiles take too long, the place it left is hidden after all, then replaced.
            late=evaluate("""async ()=>{
              const host=document.querySelector('#navbar'),seen=[],start=scrollY,post=Worker.prototype.postMessage,held=[];
              let holding=true;
              Worker.prototype.postMessage=function(m,...rest){
                if(holding && m?.kind==='tile')held.push([this,m,rest]);else post.call(this,m,...rest);
              };
              const t0=performance.now(),watch=new MutationObserver(()=>seen.push([host.dataset.glass,Math.round(performance.now()-t0)]));
              watch.observe(host,{attributes:true,attributeFilter:['data-glass']});
              scrollTo({top:document.body.scrollHeight,behavior:'instant'});
              await new Promise(r=>setTimeout(r,700));
              holding=false;for(const [w,m,rest] of held)post.call(w,m,...rest);
              await new Promise(r=>setTimeout(r,400));
              Worker.prototype.postMessage=post;watch.disconnect();
              scrollTo({top:start,behavior:'instant'});await new Promise(r=>setTimeout(r,400));
              return seen;
            }""")
            assert [s for s,_ in late]==['pending','live'] and 250<=late[0][1]<=600 and late[1][1]>=690,late
            print(name,'late tiles',late,flush=True)
            # Jump to a distant restoration position outside the resident tiles: it must be painted.
            result=evaluate("""async ()=>{
              const {engine}=await import('/playground/navbar.ts');
              const before=engine.stats().rasterizations;
              scrollTo({top:document.body.scrollHeight,behavior:'instant'});
              window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
              await new Promise(r=>setTimeout(r,450));
              const root=document.scrollingElement;
              return {refilled:engine.stats().rasterizations>before,atDestination:Math.abs(scrollY-(root.scrollHeight-root.clientHeight))<=1};
            }""")
            assert result=={'refilled':True,'atDestination':True},result
            evaluate(ready)
            compare_body(evaluate,screenshot,region)
            if args.motion:
                print(name,'moving glass/body phase',motion_probe(evaluate,screenshot),flush=True)
            # Real page reload exercises scroll restoration and a brand-new worker/context.
            goto(args.url)
            evaluate(ready)
            old=evaluate("""async ()=>{
              const top=Math.round(document.querySelector('.plate-rules').getBoundingClientRect().y+scrollY+80);
              scrollTo({top,behavior:'instant'});await new Promise(r=>setTimeout(r,200));
              const origin=performance.timeOrigin;setTimeout(()=>location.reload(),40);return {top,origin};
            }""")
            time.sleep(.35)
            evaluate("""async ({origin,top})=>{
              const until=performance.now()+6000;
              while(performance.timeOrigin===origin || Math.abs(scrollY-top)>1){
                if(performance.now()>until)throw Error('Page did not restore to '+top+'; got '+scrollY);
                await new Promise(r=>setTimeout(r,30));
              }
            }""",old)
            evaluate(ready)
            evaluate("async()=>{document.querySelector('#alignment').click();await new Promise(r=>setTimeout(r,180));}")
            print(name,'reloaded body',compare_body(evaluate,screenshot,region,True),flush=True)


if __name__=='__main__':
    for browser_name in args.browsers:
        with (native_safari() if browser_name=='safari' else playwright_browser(browser_name)) as driver:
            run(browser_name,driver)
