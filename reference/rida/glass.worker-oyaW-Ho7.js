(function(){let e=/* @__PURE__ */ new Map,t=()=>{let e=globalThis.fonts;if(!e)throw Error(`The page snapshot needs a FontFaceSet in this worker to draw web fonts`);return e},n=t=>{let n=e.get(t);if(n)return n;let r={settled:!1,landed:Promise.resolve(),land:()=>{}};return r.landed=new Promise(e=>{r.land=()=>{r.settled=!0,e()}}),e.set(t,r),r},r=e=>{for(let{face:r,data:i}of e){let e=n(r.source);if(!i){e.land();continue}let a=new FontFace(r.family,i,{weight:r.weight,style:r.style,unicodeRange:r.unicodeRange});t().add(a),a.load().then(e.land,e.land)}},i=e=>{let t=e.map(e=>n(e.source)).filter(e=>!e.settled);return t.length>0?Promise.all(t.map(e=>e.landed)):null},a=(e,t)=>{let n=e.length,r=new Float64Array(n),i=new Float64Array(n);for(let e=0,i=-1/0;e<n;e+=1)i=Math.max(i,t[e]??i),r[e]=i;for(let t=n-1,r=1/0;t>=0;--t)r=Math.min(r,e[t]??r),i[t]=r;return{risingBottom:r,fallingTop:i}},o=(e,t)=>{let n={low:0,high:e};for(;n.low<n.high;){let e=n.low+n.high>>1;t(e)?n.high=e:n.low=e+1}return n.low},s=({risingBottom:e,fallingTop:t},n,r)=>{let i=e.length,a=o(i,t=>(e[t]??0)>n),s=o(i,e=>(t[e]??0)>=r);return{first:a,count:Math.max(0,s-a)}},c=({revision:e,glyphs:t,scale:n,faces:r,agent:i})=>JSON.stringify({revision:e,glyphs:t,scale:n,agent:i,faces:r.map(({family:e,source:t,weight:n,style:r,unicodeRange:i})=>[e,t,n,r,i].join(`|`)).toSorted()}),l=(e,t,n)=>{let r=new Uint8Array(t*n);for(let t=0;t<r.length;t+=1)r[t]=e[t*4+3]??0;return r},u=(e,t,n)=>{let r=new Uint8ClampedArray(t*n*4),i=Math.min(e.length,t*n);for(let t=0;t<i;t+=1){let n=e[t]??0;if(n===0)continue;let i=t*4;r[i]=255,r[i+1]=255,r[i+2]=255,r[i+3]=n}return r},d=(e,t)=>{let n=Math.min(e,t);return Array.from({length:n},(e,r)=>Math.floor((r+.5)*t/n))},f=e=>new Promise((t,n)=>{e.addEventListener(`success`,()=>t(e.result),{once:!0}),e.addEventListener(`error`,()=>n(e.error??/* @__PURE__ */ Error(`The glyph atlas store request failed`)),{once:!0})}),p=(e,t)=>{let n={database:null},r=()=>{if(n.database)return n.database;let r=t.open(e.database,e.revision);return r.addEventListener(`upgradeneeded`,()=>{let t=r.result;for(let e of t.objectStoreNames)t.deleteObjectStore(e);t.createObjectStore(e.store)}),n.database=f(r),n.database};return{read:async t=>{try{let n=await r();return await f(n.transaction(e.store,`readonly`).objectStore(e.store).get(t))||null}catch{return null}},write:async(t,i)=>{try{let n=await r();await f(n.transaction(e.store,`readwrite`).objectStore(e.store).put(i,t))}catch{n.database=null}}}},m=(e,t)=>{let n=Math.max(e.x,t.x),r=Math.max(e.y,t.y),i=Math.min(e.x+e.width,t.x+t.width),a=Math.min(e.y+e.height,t.y+t.height);return i>n&&a>r?{x:n,y:r,width:i-n,height:a-r}:null},h=e=>({x:e.x,y:e.top,width:e.width,height:e.bottom-e.top}),g=(e,t)=>{let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},_=e=>e.kind===`text`?e.lines.map(h).reduce((e,t)=>e?g(e,t):t,null):e.kind===`underline`?h(e.line):e.box,v=(e,t)=>{let n=e[t];return n?n.pan===-1&&(n.parent===-1||v(e,n.parent)):!1},y=({clips:e,frames:t},n,r)=>{if(n.pan===-1){let e=_(n);return e!==null&&m(e,r)!==null}let i=e[n.clip];return!i||!v(t,n.clip)||m(i,r)!==null},b=({style:e,weight:t,size:n,family:r},i=1)=>`${e} ${t} ${n*i}px ${r}`,x=(e,t={})=>{let n=e.getContext(`2d`,t);if(!n)throw Error(`The glyph atlas needs a 2D context to rasterise glyphs`);return n},S=(e,t,n,r,i)=>{e.font=t,e.fillStyle=`#ffffff`,e.fillText(n,r,i)},C=(e,t,n=null)=>{let r={canvas:new OffscreenCanvas(e.atlasWidth,n?.height??e.atlasHeight),version:0,wholeSince:0,drawn:[],restored:n?u(n.alpha,n.width,n.height):null},i=n?{...n.shelf}:{x:e.gap,y:e.gap,height:0},a={context:x(r.canvas)},o=x(new OffscreenCanvas(1,1)),s=new Map((n?.glyphs??[]).map(e=>[e.key,e])),c=new Map(n?.pairs??[]),f=new Map(n?.metrics??[]),p=(e,t)=>{let n=`${e}|${t}`,r=c.get(n);if(r!==void 0)return r;o.font=e;let i=o.measureText(t).width;return c.set(n,i),i},m=t=>{let n=b(t),r=f.get(n);if(r)return r;o.font=b({...t,size:e.metricSize});let i=o.measureText(`x`),a={ascentShare:i.fontBoundingBoxAscent/(i.fontBoundingBoxAscent+i.fontBoundingBoxDescent)};return f.set(n,a),a},h=(e,t)=>{let n=b(e),r=[];return t.reduce((i,a,o)=>{let s=t[o-1],c=s===void 0?0:i+p(n,s+a)-p(n,a)+e.letterSpacing;return r.push(c),c},0),{positions:r,width:t.length===0?0:(r.at(-1)??0)+p(n,t.at(-1)??``)+e.letterSpacing}},g=t=>{let n=new OffscreenCanvas(e.atlasWidth,Math.max(r.canvas.height*2,t)),i=x(n);i.drawImage(r.canvas,0,0),r.canvas=n,a.context=i,r.wholeSince=r.version+1,r.drawn=[]},_=(t,n)=>{i.x+t+e.gap>e.atlasWidth&&(i.y+=i.height+e.gap,i.x=e.gap,i.height=0),i.y+n+e.gap>r.canvas.height&&g(i.y+n+e.gap);let a={x:i.x,y:i.y};return i.x+=t+e.gap,i.height=Math.max(i.height,n),a},v=(t,n,r,i)=>{t.font=n;let a=t.measureText(r),o=i/e.subpixelSteps,s=e.padding+Math.ceil(a.actualBoundingBoxLeft),c=e.padding+Math.ceil(a.actualBoundingBoxAscent);return{shift:o,originX:s,originY:c,width:Math.max(1,s+Math.ceil(a.actualBoundingBoxRight+o)+e.padding),height:Math.max(1,c+Math.ceil(a.actualBoundingBoxDescent)+e.padding)}},y=()=>{let{restored:e}=r;e&&n&&(a.context.putImageData(new ImageData(e,n.width,n.height),0,0),r.restored=null)},C=(n,i,o)=>{let c=`${b(n)}|${i}|${o}`,l=s.get(c);if(l)return l.cell;y();let u=b(n,t),{shift:d,originX:f,originY:p,width:m,height:h}=v(a.context,u,i,o),g=_(m,h);S(a.context,u,i,g.x+f+d,g.y+p);let x={u0:g.x,v0:g.y,u1:g.x+m,v1:g.y+h,width:m,height:h,originX:f,originY:p};return s.set(c,{key:c,paint:u,character:i,step:o,cell:x}),r.version+=1,r.drawn.push({version:r.version,top:Math.max(0,g.y-e.gap),bottom:Math.min(r.canvas.height,g.y+h+e.gap)}),x},w=()=>Math.min(r.canvas.height,i.y+i.height+e.gap),T=({paint:e,character:t,step:n,cell:r},i,a)=>{let o=x(new OffscreenCanvas(r.width,r.height),{willReadFrequently:!0}),s=v(o,e,t,n);if(s.width!==r.width||s.height!==r.height||s.originX!==r.originX||s.originY!==r.originY)return!1;S(o,e,t,s.originX+s.shift,s.originY);let c=o.getImageData(0,0,r.width,r.height).data;for(let e=0;e<r.height;e+=1)for(let t=0;t<r.width;t+=1)if(c[(e*r.width+t)*4+3]!==i[((r.v0+e)*a+r.u0+t)*4+3])return!1;return!0},ee=(e,t)=>{let n=e.indexOf(`|`);return o.font=e.slice(0,n),o.measureText(e.slice(n+1)).width===t};return{glyph:C,pens:h,metricsOf:m,image:()=>r.restored&&n?{kind:`pixels`,width:n.width,height:n.height,data:r.restored}:{kind:`canvas`,canvas:r.canvas},isCurrent:e=>{let{restored:t}=r;if(!t||!n)return!0;let i=[...c];return d(e,n.glyphs.length).every(e=>{let r=n.glyphs[e];return r!==void 0&&T(r,t,n.width)})&&d(e,i.length).every(e=>{let t=i[e];return t!==void 0&&ee(t[0],t[1])})},capture:()=>{let t=w(),n=e.atlasWidth,o=r.restored?r.restored.subarray(0,n*t*4):a.context.getImageData(0,0,n,t).data;return{width:n,height:r.canvas.height,rows:t,alpha:l(o,n,t),glyphs:[...s.values()],pairs:[...c],metrics:[...f],shelf:{...i}}},held:()=>s.size+c.size+f.size,version:()=>r.version,changedRows:e=>{if(e<r.wholeSince||r.restored)return null;let t=r.drawn.filter(({version:t})=>t>e);if(t.length===0)return{top:0,rows:0};let n=Math.min(...t.map(e=>e.top));return{top:n,rows:Math.max(...t.map(e=>e.bottom))-n}},rowsOf:({top:t,rows:n})=>a.context.getImageData(0,t,e.atlasWidth,n).data}},w={fill:0,glyph:1,picture:2,stripes:3,pattern:4},T=[`rect`,`source`,`tint`,`clip`,`shape`],ee=`#version 300 es
in vec4 rect;
in vec4 source;
in vec4 tint;
in vec4 clip;
in vec4 shape;
uniform vec4 window;
uniform float scale;
uniform sampler2D ink;
out vec2 page;
out vec2 coord;
flat out vec4 paint;
flat out vec4 bounds;
flat out vec4 box;
flat out vec4 form;

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  float grow = shape.x == ${w.fill}.0 ? 1.0 / scale : 0.0;
  vec2 origin = rect.xy - grow;
  vec2 span = rect.zw + grow * 2.0;
  page = origin + corner * span;
  vec2 lookup = mix(source.xy, source.zw, (page - rect.xy) / max(rect.zw, vec2(1e-6)));
  coord = shape.x == ${w.glyph}.0 ? lookup / vec2(textureSize(ink, 0)) : shape.x == ${w.pattern}.0 ? (page - source.xy) / max(source.zw, vec2(1e-6)) : lookup;
  paint = tint;
  bounds = clip;
  box = rect;
  form = shape;
  bool outside = origin.x >= window.x + window.z || origin.y >= window.y + window.w || origin.x + span.x <= window.x || origin.y + span.y <= window.y;
  vec2 placed = (page - window.xy) / window.zw * 2.0 - 1.0;
  gl_Position = outside ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(placed, 0.0, 1.0);
}`,te=`#version 300 es
precision highp float;
in vec2 page;
in vec2 coord;
flat in vec4 paint;
flat in vec4 bounds;
flat in vec4 box;
flat in vec4 form;
uniform float scale;
uniform float inkGamma;
uniform sampler2D ink;
out vec4 color;

float roundedBox(vec2 point, vec2 extent, float radius) {
  vec2 reach = abs(point) - extent + radius;
  return length(max(reach, 0.0)) + min(max(reach.x, reach.y), 0.0) - radius;
}

void main() {
  if (page.x < bounds.x || page.y < bounds.y || page.x >= bounds.z || page.y >= bounds.w) discard;
  if (form.x == ${w.glyph}.0) {
    float alpha = texture(ink, coord).a;
    color = paint * (inkGamma == 1.0 ? alpha : pow(alpha, inkGamma));
    return;
  }
  if (form.x == ${w.pattern}.0) {
    color = texture(ink, coord) * paint.a;
    return;
  }
  if (form.x == ${w.stripes}.0) {
    float along = mod(form.w == 0.0 ? page.x - box.x : page.y - box.y, form.y);
    float pixel = 0.5 / scale;
    float first = clamp((min(form.z, along + pixel) - max(0.0, along - pixel)) * scale, 0.0, 1.0);
    float wrapped = clamp((min(form.y + form.z, along + pixel) - max(form.y, along - pixel)) * scale, 0.0, 1.0);
    color = paint * min(1.0, first + wrapped);
    return;
  }
  if (form.x == ${w.picture}.0) {
    vec4 texel = texture(ink, coord) * paint.a;
    if (form.y <= 0.0) {
      color = texel;
      return;
    }
    float radius = min(form.y, min(box.z, box.w) * 0.5);
    float edge = clamp(0.5 - roundedBox(page - box.xy - box.zw * 0.5, box.zw * 0.5, radius) * scale, 0.0, 1.0);
    color = texel * edge;
    return;
  }
  float radius = min(form.y, min(box.z, box.w) * 0.5);
  float edge = clamp(0.5 - roundedBox(page - box.xy - box.zw * 0.5, box.zw * 0.5, radius) * scale, 0.0, 1.0);
  color = paint * edge;
}`,E={x:0,y:0},D={x:0,y:0,width:0,height:0},ne=(e,t)=>({...e,x:e.x+t.x,y:e.y+t.y}),O=(e,t)=>t===-1?E:e.deltas[t]??E,k=({pans:e,frames:t,clips:n},r)=>{let i=[];e.forEach((e,t)=>{let n=r[t]??e.scroll,a=e.parent===-1?E:i[e.parent]??E;i.push({x:a.x+(e.scroll.x-n.x)*e.scale,y:a.y+(e.scroll.y-n.y)*e.scale})});let a={deltas:i,clips:[]};return t.forEach((e,t)=>{let r=n[t]??D;if(e.parent===-1){a.clips.push(r);return}let i=a.clips[e.parent]??D;a.clips.push(m(i,ne(e.area,O(a,e.pan)))??D)}),a},re=(e,t,n)=>{let r=n=>e.pens(t,[...n]).width,i=(n,r,i)=>{let a=[...n];return{characters:a,positions:e.pens(t,a).positions,x:r,line:i}};if(n.flow===`placed`){let[e]=n.lines;return e?[i(n.text,n.align===`start`?e.x:e.x-r(n.text),e)]:[]}let a=n.text.split(`
`).filter(e=>e.length>0);return n.lines.flatMap((e,t)=>{let n=a[t];return n===void 0?[]:[i(n,e.x,e)]})},A=e=>{let t=new Uint8Array(e.length/4);for(let n=0;n<t.length;n+=1)t[n]=e[n*4+4-1]??0;return t},j={width:1,height:1},M={x:0,y:0,width:0,height:0},N=async e=>{let t=await fetch(e);if(!t.ok)throw Error(`The page snapshot could not load ${e}`);return createImageBitmap(await t.blob(),{premultiplyAlpha:`premultiply`})},ie=(e,t,n)=>{let r={u0:0,v0:0,u1:1,v1:1};if(e===`fill`)return{rect:t,...r};let i=Math.max(t.width/n.width,t.height/n.height),a=Math.min(t.width/n.width,t.height/n.height),o=e===`cover`?i:e===`contain`?a:e===`none`?1:Math.min(1,a),s={width:n.width*o,height:n.height*o},c={x:t.x+(t.width-s.width)/2,y:t.y+(t.height-s.height)/2,...s},l=m(c,t)??t;return{rect:l,u0:(l.x-c.x)/s.width,v0:(l.y-c.y)/s.height,u1:(l.x+l.width-c.x)/s.width,v1:(l.y+l.height-c.y)/s.height}},P=([e,t,n,r],i)=>{let a=r*i;return[e*a,t*a,n*a,a]},ae=(e,t)=>{if(!e)return t;if(!t)return e;let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},oe=(e,t,n,r)=>{let i=t.fonts[r];if(!i)throw Error(`The page snapshot has no font ${r}`);return{font:i,baseline:n.top+(n.bottom-n.top)*e.metricsOf(i).ascentShare}},F=(e,t)=>e!==void 0&&t!==void 0&&e.x===t.x&&e.y===t.y&&e.width===t.width&&e.height===t.height,I=(e,t)=>t.x>=e.x&&t.y>=e.y&&t.x+t.width<=e.x+e.width&&t.y+t.height<=e.y+e.height,se=({page:e,texel:t},n)=>{if(!n)return t;let r=m(n,e);if(!r)return null;let i=t.width/e.width,a=t.height/e.height,o=Math.max(t.x,Math.floor(t.x+(r.x-e.x)*i)),s=Math.max(t.y,Math.floor(t.y+(r.y-e.y)*a)),c=Math.min(t.x+t.width,Math.ceil(t.x+(r.x+r.width-e.x)*i)),l=Math.min(t.y+t.height,Math.ceil(t.y+(r.y+r.height-e.y)*a));return c>o&&l>s?{x:o,y:s,width:c-o,height:l-s}:null},L=(e,{spec:t,target:n,loadImage:r,invalidated:o,awaited:l,isIdle:u})=>{let d=(t,n)=>{let r=e.createShader(t);if(!r)throw Error(`The page snapshot shader could not be created`);if(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw Error(String(e.getShaderInfoLog(r)));return r},f=e.createProgram();if(e.attachShader(f,d(e.VERTEX_SHADER,ee)),e.attachShader(f,d(e.FRAGMENT_SHADER,te)),e.linkProgram(f),!e.getProgramParameter(f,e.LINK_STATUS))throw Error(String(e.getProgramInfoLog(f)));let h={window:e.getUniformLocation(f,`window`),scale:e.getUniformLocation(f,`scale`),inkGamma:e.getUniformLocation(f,`inkGamma`),ink:e.getUniformLocation(f,`ink`)},g=T.map(t=>e.getAttribLocation(f,t)),_=e.createVertexArray(),v=e.createFramebuffer(),b=()=>{e.disable(e.BLEND),e.disable(e.SCISSOR_TEST),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.bindVertexArray(null),n().resume()},x=n=>{let r=e.createTexture();return e.activeTexture(e.TEXTURE0+t.textureUnit),e.bindTexture(e.TEXTURE_2D,r),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,n),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,j.width,j.height,0,e.RGBA,e.UNSIGNED_BYTE,null),r},S=(n,r)=>{e.activeTexture(e.TEXTURE0+t.textureUnit),e.bindTexture(e.TEXTURE_2D,n),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,r)},E=(n,r)=>{e.activeTexture(e.TEXTURE0+t.textureUnit),e.bindTexture(e.TEXTURE_2D,n),e.pixelStorei(e.UNPACK_ALIGNMENT,1),r.kind===`canvas`?e.texImage2D(e.TEXTURE_2D,0,e.ALPHA,e.ALPHA,e.UNSIGNED_BYTE,r.canvas):e.texImage2D(e.TEXTURE_2D,0,e.ALPHA,r.width,r.height,0,e.ALPHA,e.UNSIGNED_BYTE,A(r.data)),e.pixelStorei(e.UNPACK_ALIGNMENT,4)},D=/* @__PURE__ */ new Map,N=x(e.CLAMP_TO_EDGE),L=/* @__PURE__ */ new Map,R={layout:null,scale:1,atlas:null,uploaded:null,atlasVersion:-1,parts:[],generation:0,reach:null},z=t.glyphs.cache,B=z&&typeof indexedDB<`u`?p(z,indexedDB):null,V={seeds:/* @__PURE__ */ new Map,reads:/* @__PURE__ */ new Map,saved:/* @__PURE__ */ new Map,timer:0},ce=(e,n)=>{let{cache:r,...i}=t.glyphs;return c({revision:r?.revision??0,glyphs:i,scale:e,faces:n,agent:navigator.userAgent})},H=(e,t)=>{if(!B||!z||D.has(e))return null;let n=ce(e,t),r=V.reads.get(n);if(r)return r.settled?null:r.read;let i=B.read(n).then(t=>{t&&!D.has(e)&&V.seeds.set(e,t)}),a={settled:!1,read:Promise.resolve()};return a.read=Promise.race([i,new Promise(e=>setTimeout(e,z.restoreBudgetMs))]).then(()=>{a.settled=!0}),V.reads.set(n,a),a.read},le=e=>{let n=V.seeds.get(e);if(V.seeds.delete(e),!n||!z)return null;let r=C(t.glyphs,e,n);return r.isCurrent(z.probes)?(V.saved.set(r,r.held()),r):null},ue=e=>{let n=D.get(e);if(n)return n;let r=le(e)??C(t.glyphs,e);return D.set(e,r),r},U=(e,t)=>{let{layout:n}=R;if(!B||!z||!n||V.saved.get(e)===e.held())return;clearTimeout(V.timer);let r=()=>{let n=R.layout;n&&V.saved.get(e)!==e.held()&&(u()?(V.saved.set(e,e.held()),B.write(ce(t,n.faces),e.capture())):V.timer=setTimeout(r,z.idleRetryMs))};V.timer=setTimeout(r,z.saveDelayMs)},de=()=>N,fe=([e=0,t=0,...n],r)=>[e+r.x,t+r.y,...n],W=(e,t)=>({rect:ne(t.rect,O(e.shift,t.pan)),clip:e.shift.clips[t.clip]??e.shift.clips[0]??M}),G=(e,t,n)=>{let{tint:r,kind:i,radius:a,extra:o}=n,{rect:s,clip:c}=W(e,n),l=i===w.pattern?fe(n.source,O(e.shift,n.pan)):n.source;e.entries[t]=n,e.reaches=null;let u=t*20,d=e.instances;d[u]=s.x,d[u+1]=s.y,d[u+2]=s.width,d[u+3]=s.height,d[u+4]=l[0]??0,d[u+5]=l[1]??0,d[u+6]=l[2]??0,d[u+7]=l[3]??0,d[u+8]=r[0],d[u+9]=r[1],d[u+10]=r[2],d[u+11]=r[3],d[u+12]=c.x,d[u+13]=c.y,d[u+14]=c.x+c.width,d[u+15]=c.y+c.height,d[u+16]=i,d[u+17]=a,d[u+18]=o[0],d[u+19]=o[1]},pe=e=>e.entries.reduce((t,n)=>{let{rect:r,clip:i}=W(e,n);return ae(t,m(r,i))},null),me=(e,t)=>{let n=t.ready?e.alpha:0,r=[n,n,n,n];if(e.fill.kind===`pattern`){let{tile:n}=e.fill,i={width:n.width>0?n.width:t.size.width,height:n.height>0?n.height:t.size.height};return{rect:e.box,source:[n.x,n.y,i.width,i.height],tint:r,clip:e.clip,pan:e.pan,kind:w.pattern,radius:0,extra:[0,0]}}let i=t.ready?ie(e.fill.fit,e.box,t.size):null;return{rect:i?.rect??e.box,source:i?[i.u0,i.v0,i.u1,i.v1]:[0,0,1,1],tint:r,clip:e.clip,pan:e.pan,kind:w.picture,radius:e.radius,extra:[0,0]}},he=(t,n)=>{G(t.scene,t.index,me(t,n));let r=t.index*20;e.bindBuffer(e.ARRAY_BUFFER,t.scene.buffer),e.bufferSubData(e.ARRAY_BUFFER,r*4,t.scene.instances,r,20)},ge=(t,n)=>{let i=`${n.kind}|${t}`,a=L.get(i);if(a)return a;let s={texture:x(n.kind===`pattern`?e.REPEAT:e.CLAMP_TO_EDGE),size:j,ready:!1,uses:[]};return L.set(i,s),r(t).then(e=>{s.size={width:e.width,height:e.height},s.ready=!0,S(s.texture,e),e.close(),s.uses.forEach(e=>he(e,s)),b(),s.uses.forEach(e=>o(e.box))},()=>{}),s},K=(n,r,i,a)=>{let o=[],s=t.glyphs.subpixelSteps,c={source:[0,0,0,0],extra:[0,0],texture:de,breaks:!1},l=[];L.forEach(e=>e.uses=e.uses.filter(e=>e.scene!==n));let{reach:u}=R;for(let e of n.part.items){if(u&&!y(n.part,e,u))continue;let{clip:a,pan:d}=e;if(e.kind===`fill`){o.push({...c,rect:e.box,tint:P(e.color,e.alpha),clip:a,pan:d,kind:w.fill,radius:e.radius});continue}if(e.kind===`stripes`){o.push({...c,rect:e.box,tint:P(e.color,e.alpha),clip:a,pan:d,kind:w.stripes,radius:e.period,extra:[e.thickness,e.axis===`x`?0:1]});continue}if(e.kind===`underline`){let{font:s,baseline:l}=oe(r,n.part,e.line,e.font),u={x:e.line.x,y:l+s.size*t.underlineOffset,width:e.line.width,height:Math.max(1/i,s.size*t.underlineWidth)};o.push({...c,rect:u,tint:P(e.color,e.alpha),clip:a,pan:d,kind:w.fill,radius:0});continue}if(e.kind===`text`){let t=n.part.fonts[e.font];if(!t)throw Error(`The page snapshot has no font ${e.font}`);let l=P(e.color,e.alpha);for(let{characters:u,positions:f,x:p,line:m}of re(r,t,e)){let h=Math.round(oe(r,n.part,m,e.font).baseline*i);u.forEach((e,n)=>{if(e.trim()===``)return;let u=(p+(f[n]??0))*i,m=Math.floor(u),g=Math.round((u-m)*s),_=g===s?m+1:m,v=r.glyph(t,e,g===s?0:g),y={x:(_-v.originX)/i,y:(h-v.originY)/i,width:v.width/i,height:v.height/i};o.push({...c,rect:y,source:[v.u0,v.v0,v.u1,v.v1],tint:l,clip:a,pan:d,kind:w.glyph,radius:0})})}continue}let f=e.kind===`pattern`?{kind:`pattern`,tile:e.tile}:{kind:`picture`,fit:e.fit},p=ge(e.url,f),m={scene:n,index:o.length,box:e.box,clip:a,pan:d,alpha:e.alpha,radius:e.kind===`image`?e.radius:0,fill:f};l.push({picture:p,use:m}),o.push({...me(m,p),texture:()=>p.texture,breaks:!0})}l.forEach(({picture:e,use:t})=>e.uses.push(t)),n.instances=new Float32Array(o.length*20),n.entries=[],n.shift=a;let d=[];o.forEach((e,t)=>{G(n,t,e);let r=d.at(-1);r&&!e.breaks&&r.texture===e.texture?r.count+=1:d.push({start:t,count:1,texture:e.texture})}),n.segments=d,n.bounds=pe(n),e.bindBuffer(e.ARRAY_BUFFER,n.buffer),e.bufferData(e.ARRAY_BUFFER,n.instances,e.STATIC_DRAW)},_e=(n,r)=>{r.rows<=0||(e.activeTexture(e.TEXTURE0+t.textureUnit),e.bindTexture(e.TEXTURE_2D,N),e.pixelStorei(e.UNPACK_ALIGNMENT,1),e.texSubImage2D(e.TEXTURE_2D,0,0,r.top,t.glyphs.atlasWidth,r.rows,e.ALPHA,e.UNSIGNED_BYTE,A(n.rowsOf(r))),e.pixelStorei(e.UNPACK_ALIGNMENT,4))},ve=e=>{if(U(e,R.scale),R.uploaded===e&&R.atlasVersion===e.version())return;let t=R.uploaded===e?e.changedRows(R.atlasVersion):null;t?_e(e,t):E(N,e.image()),R.uploaded=e,R.atlasVersion=e.version()},q=(t,n)=>({id:t,part:n,buffer:e.createBuffer(),instances:/* @__PURE__ */ new Float32Array,segments:[],reaches:null,bounds:null,entries:[],shift:k(n,[])}),J=()=>{R.parts.forEach(t=>e.deleteBuffer(t.buffer)),L.forEach(e=>e.uses=[]),R.parts=[]},ye=(t,n,r)=>{let i=ue(n);R.layout=t,R.scale=n,R.atlas=i,R.reach=r,J(),R.parts=[q(0,t),...t.layers.map(e=>q(e.id,e))],e.bindVertexArray(_),R.parts.forEach(e=>K(e,i,n,k(e.part,[]))),ve(i),b()},be=(e,t)=>{H(t,e)},xe=(e,t,n)=>{let r=R.generation+=1,a=i(e.faces),o=H(t,e.faces);return!a&&!o?(l(),ye(e,t,n),!0):Promise.all([a,o]).then(()=>(l(),r===R.generation&&(ye(e,t,n),!0)))},Se=()=>{let{atlas:t}=R;t&&R.reach&&(R.reach=null,e.bindVertexArray(_),R.parts.forEach(e=>K(e,t,R.scale,e.shift)),ve(t),b())},Ce=t=>{let{atlas:n}=R;if(!n)return null;let r=R.parts.find(e=>e.id===t.id),i=r??q(t.id,t);r||R.parts.push(i);let a=i.bounds;return i.part=t,e.bindVertexArray(_),K(i,n,R.scale,k(i.part,[])),ve(n),b(),ae(a,i.bounds)},we=e=>{let{layout:t}=R;if(!t)return null;let n=R.generation,r=i(t.faces);return r?r.then(()=>n===R.generation?Ce(e):null):Ce(e)},Te=(t,n)=>{let r=R.parts.find(e=>e.id===t);if(!r)return null;let i=r.shift,a=k(r.part,n);r.shift=a;let o=r.entries.length,s=-1,c=null;for(let e=0;e<r.entries.length;e+=1){let t=r.entries[e];if(!t)continue;let n=O(i,t.pan),l=O(a,t.pan),u=n.x!==l.x||n.y!==l.y,d=i.clips[t.clip]??i.clips[0]??M,f=a.clips[t.clip]??a.clips[0]??M,p=!F(d,f);(u||p)&&(c=ae(c,m(ne(t.rect,n),d)),G(r,e,t),c=ae(c,m(ne(t.rect,l),f)),e<o&&(o=e),s=e)}if(s<o)return null;r.bounds=pe(r);let l=o*20,u=(s-o+1)*20;return e.bindBuffer(e.ARRAY_BUFFER,r.buffer),e.bufferSubData(e.ARRAY_BUFFER,l*4,r.instances,l,u),c},Ee=e=>{let{layout:t}=R;t&&e!==R.scale&&ye({...t,layers:R.parts.flatMap(e=>e.id===0?[]:[{...e.part,id:e.id}])},e,null)},De=e=>(e.reaches??=e.segments.map(({start:t,count:n})=>{let r=Array.from({length:n},(n,r)=>e.instances[(t+r)*20+1]??0),i=r.map((n,r)=>n+(e.instances[(t+r)*20+3]??0));return a(r,i)}),e.reaches),Oe=(t,n,r)=>{let i=De(t);e.bindBuffer(e.ARRAY_BUFFER,t.buffer),t.segments.forEach((t,a)=>{let o=i[a],{first:c,count:l}=o?s(o,n,r):{first:0,count:t.count};l!==0&&(g.forEach((n,r)=>{n<0||(e.enableVertexAttribArray(n),e.vertexAttribPointer(n,4,e.FLOAT,!1,80,((t.start+c)*20+r*4)*4),e.vertexAttribDivisor(n,1))}),e.bindTexture(e.TEXTURE_2D,t.texture()),e.drawArraysInstanced(e.TRIANGLE_STRIP,0,4,l))})},ke=(n,r)=>{let i=R.layout,a=se(n,r);if(!i||!a)return[];let{page:o,texel:s}=n,c=s.height/o.height;e.viewport(s.x,s.y,s.width,s.height),e.scissor(a.x,a.y,a.width,a.height);let[l,u,d,f]=i.ground;e.disable(e.BLEND),e.clearColor(l*f,u*f,d*f,f),e.clear(e.COLOR_BUFFER_BIT),e.enable(e.BLEND),e.uniform4f(h.window,o.x,o.y,o.width,o.height),e.uniform1f(h.scale,c);let p=t.cullTexels/c,m=o.y+(a.y-s.y)/c-p,g=o.y+(a.y+a.height-s.y)/c+p;return R.parts.forEach(e=>Oe(e,m,g)),[a]};return{prepare:be,load:xe,extend:Se,patch:we,pan:Te,rescale:Ee,paint:(r,i=null)=>{if(!R.layout)return[];let{reach:a}=R;a&&!r.every(({page:e})=>I(a,e))&&Se(),e.bindFramebuffer(e.FRAMEBUFFER,v),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,n().texture,0),e.useProgram(f),e.uniform1f(h.inkGamma,t.inkGamma),e.uniform1i(h.ink,t.textureUnit),e.activeTexture(e.TEXTURE0+t.textureUnit),e.bindVertexArray(_),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),e.enable(e.SCISSOR_TEST);let o=r.flatMap(e=>ke(e,i));return b(),o},dispose:()=>{L.forEach(t=>e.deleteTexture(t.texture)),e.deleteTexture(N),clearTimeout(V.timer),J(),e.deleteFramebuffer(v),e.deleteVertexArray(_),e.deleteProgram(f)}}},R=({width:e,height:t})=>e<=0||t<=0,z=(e,t)=>{let n=Math.max(e.x,t.x),r=Math.max(e.y,t.y),i=Math.min(e.x+e.width,t.x+t.width),a=Math.min(e.y+e.height,t.y+t.height);return i>n&&a>r?{x:n,y:r,width:i-n,height:a-r}:null},B=(e,t)=>t.x>=e.x&&t.y>=e.y&&t.x+t.width<=e.x+e.width&&t.y+t.height<=e.y+e.height,V=(e,t,n)=>({x:e.x-t,y:e.y-n,width:e.width+t*2,height:e.height+n*2}),ce=e=>{let[t,...n]=e;return t?n.reduce((e,t)=>{let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},t):null},H=(e,t)=>{let n=z(e,t);if(!n)return[e];let r=e.y+e.height,i=n.y+n.height;return[{x:e.x,y:e.y,width:e.width,height:n.y-e.y},{x:e.x,y:i,width:e.width,height:r-i},{x:e.x,y:n.y,width:n.x-e.x,height:n.height},{x:n.x+n.width,y:n.y,width:e.x+e.width-(n.x+n.width),height:n.height}].filter(e=>!R(e))},le=e=>{let t=[];for(let n of e){if(R(n))continue;let e={rect:n};for(let n=t.findIndex(t=>z(t,e.rect));n!==-1;n=t.findIndex(t=>z(t,e.rect))){let[r]=t.splice(n,1);r&&(e.rect=ce([e.rect,r])??e.rect)}t.push(e.rect)}return t},ue=e=>{let t={rects:[]},n=()=>{if(t.rects.length<=e)return;let n=ce(t.rects);t.rects=n?[n]:[]},r=e=>{R(e)||t.rects.some(t=>B(t,e))||(t.rects=t.rects.filter(t=>!B(e,t)),t.rects.push(e),n())},i=()=>{let e=t.rects;return t.rects=[],e},a=e=>{let r=[],i=[];for(let n of t.rects){let t=z(n,e);t?(r.push(t),i.push(...H(n,e))):i.push(n)}return t.rects=i,n(),r};return{add:r,take:i,takeWithin:a,takeSampled:e=>e?e.flatMap(a):i(),touches:e=>e?t.rects.some(t=>e.some(e=>z(t,e)!==null)):t.rects.length>0,clear:()=>{t.rects=[]},isClean:()=>t.rects.length===0,rects:()=>t.rects}},U=({msPerSecond:e,displayHz:t,samplesPerFrame:n})=>{let r=e/t;return r-r/n/2},de=({msPerSecond:e,displayHz:t})=>Math.floor(e/t),fe=(e,t)=>{let n=new OffscreenCanvas(1,1).getContext(`2d`,{willReadFrequently:!0});if(!n)throw Error(`Reading a colour needs a 2D canvas context`);return n.fillStyle=e,n.fillRect(0,0,1,1),Array.from(n.getImageData(0,0,1,1).data.subarray(0,3),e=>e/t)},W=(()=>{let e={enabled:!1,counts:/* @__PURE__ */ new Map},t=/* @__PURE__ */ new Set,n=(n,r=0)=>{if(!e.enabled)return;t.forEach(e=>e(n,r));let i=e.counts.get(n);i?(i.count+=1,i.ms+=r):e.counts.set(n,{count:1,ms:r})};return{tick:n,time:(t,r)=>{if(!e.enabled)return r();let i=performance.now(),a=r();return n(t,performance.now()-i),a},take:()=>{let t=Object.fromEntries(e.counts);return e.counts=/* @__PURE__ */ new Map,t},merge:t=>{if(e.enabled)for(let[n,{count:r,ms:i}]of Object.entries(t)){let t=e.counts.get(n);t?(t.count+=r,t.ms+=i):e.counts.set(n,{count:r,ms:i})}},enable:t=>{e.enabled=t,e.counts=/* @__PURE__ */ new Map},listen:e=>(t.add(e),()=>t.delete(e)),isEnabled:()=>e.enabled}})(),G={stream:`flight-trace`,environmentStream:`flight-environment`,eventLimit:12e3,keepaliveLimit:32e3,timeDecimals:1,valueDecimals:2,noteLimit:240,displaySteps:{query:`trace-display`,pollMs:1,lingerMs:4e3},stalls:{everyMs:4,fromMs:10,lingerMs:4e3},tasks:{query:`trace-tasks`,off:`off`,fromMs:1,labelLimit:72,taskPrefix:`task `,sendPrefix:`send `,censusPrefix:`ran `,sendLabel:`message sends`,idleAfterMs:5e3,ownFrames:[`task-profiler`],unknownSite:`unknown`,anonymous:`anonymous`},skips:{query:`trace-skip`,layoutQuery:`trace-layout`,parts:[`fields`,`plane`,`graph`,`capture`,`pans`,`range`,`grid`],gridStyle:`.demo-plane-grid::before { animation: none !important; }`,smallRange:3},workerReport:{type:`flight`,everyMs:250},scrollBench:{mode:null,afterMs:4e3,everyMs:4,touchIdentifier:9001,sectionSelector:`[data-demo]`},placement:{query:`trace-under`,shareQuery:`trace-share`,viewportShare:.12,afterMs:2500,defaultShare:.5},names:{frame:`page frame`,touchStart:`touch start`,touchMove:`touch move`,touchEnd:`touch end`,displayStep:`display step`,stall:`page stall`,frameWork:`page frame work`,frameLayout:`page frame layout`,neededRows:`glass needed rows`,visibility:`page visibility`,resize:`viewport resize`,error:`page error`,rejection:`page rejection`,workerError:`worker error`,contextLost:`context lost`,contextRestored:`context restored`,surface:`surface`,issued:`issued`,dropped:`dropped`,captured:`captured`,arrived:`arrived`,shown:`shown`,posted:`posted`,received:`received`,deferred:`deferred`,throttled:`throttled`,drawn:`drawn`,settled:`settled`,gpuFrame:`gpu frame`,repaintTexels:`repaint kilotexels`,repaintGpu:`repaint gpu`,frostRefresh:`glass frost refresh`,groundFill:`glass ground fill`,bufferRows:`glass buffer rows`,previewPresent:`snapshot preview present`,previewGpuFrame:`snapshot preview gpu frame`,previewShow:`snapshot preview show`,previewGlassOnly:`snapshot preview glass only`,surfaceResize:`glass surface resize`,playheadPresent:`playhead present`,sendFailed:`trace send failed`,benchStart:`bench start`,benchSection:`bench section`,benchScroll:`bench scroll`,benchDone:`bench done`}},pe=(e,t)=>`${e} ${t}`,me=(e,t)=>{let n=10**t;return Math.round(e*n)/n},he=({now:e,isEnabled:t,limit:n,timeDecimals:r,valueDecimals:i,noteLimit:a})=>{let o={events:[],dropped:0},s=e=>{o.events.length>=n?o.dropped+=1:o.events.push(e)},c=(n,r=0,i=null)=>{t()&&s({at:e(),name:n,value:r,note:i===null?null:i.slice(0,a)})};return{mark:c,take:()=>{let{events:e,dropped:t}=o;o.events=[],o.dropped=0;let n=e[0]?.at??0,a=[...new Set(e.map(({name:e})=>e))],s=new Map(a.map((e,t)=>[e,t]));return{base:n,names:a,dropped:t,events:e.map(({at:e,name:t,value:a,note:o})=>{let c=[me(e-n,r),s.get(t)??0,me(a,i)];return o===null?[...c]:[...c,o]})}},merge:({base:e,names:n,events:r,dropped:i})=>{if(t()){o.dropped+=i;for(let[t,i,a,o]of r)s({at:e+t,name:n[i]??``,value:a,note:o??null})}},follow:e=>e.listen((e,t)=>c(e,t))}},ge=()=>performance.timeOrigin+performance.now(),{eventLimit:K,timeDecimals:_e,valueDecimals:ve,noteLimit:q}=G,J=he({now:ge,isEnabled:W.isEnabled,limit:K,timeDecimals:_e,valueDecimals:ve,noteLimit:q});J.follow(W);let ye=(e,t)=>{let n=Math.floor(e.x/t),r=Math.floor(e.y/t);return{x:n,y:r,width:Math.ceil((e.x+e.width)/t)-n,height:Math.ceil((e.y+e.height)/t)-r}},be=e=>{let t={grid:{columns:0,rows:0,taps:0}},n={source:ue(e),across:ue(e),blurred:ue(e)},r=()=>({x:0,y:0,width:t.grid.columns,height:t.grid.rows}),i=e=>z(e,r()),a=(e,t,n)=>i(V(e,t,n)),o=e=>{let t=e?i(e):r();t&&n.source.add(t)},s=e=>{t.grid=e,n.source.clear(),n.across.clear(),n.blurred.clear(),o(null)},c=(e,t)=>t.flatMap(t=>t?e.takeWithin(t):[]);return{resize:s,invalidate:o,plan:e=>{let{taps:r}=t.grid,o=c(n.source,e.map(e=>a(e,r,r)));for(let e of o){let t=a(e,r,0);t&&n.across.add(t)}let s=c(n.across,e.map(e=>a(e,0,r)));for(let e of s){let t=a(e,0,r);t&&n.blurred.add(t)}return{source:o,across:s,blurred:c(n.blurred,e.map(i))}},grid:()=>t.grid}},xe={origin:{x:0,y:0},size:{width:0,height:0},texels:{width:0,height:0}},Se=(e,t)=>({origin:{x:e.x,y:e.y},size:{width:e.width,height:e.height},texels:{width:Math.ceil(e.width/t),height:Math.ceil(e.height/t)}}),Ce=(e,t)=>e.texels.width!==t.texels.width||e.texels.height!==t.texels.height,we=(e,t)=>e.origin.x!==t.origin.x||e.origin.y!==t.origin.y||Ce(e,t),Te=(e,t,n,r)=>V(ye({...t,x:t.x-e.origin.x,y:t.y-e.origin.y},n),r,r),Ee=(e,t,n,r)=>we(e,t)?null:Te(e,n,r,0),De=({shapes:e,margin:t},n)=>{if(e.length===0)return null;let r=Math.min(...e.map(e=>e.x-e.width/2))-t,i=Math.max(...e.map(e=>e.x+e.width/2))+t,a=Math.max(n.top,Math.min(...e.map(e=>e.y-e.height/2))-t),o=Math.min(n.height,Math.max(...e.map(e=>e.y+e.height/2))+t);return{x:r,y:a,width:i-r,height:o-a}},Oe=(e,{pixels:t,scale:n})=>({x:Math.floor(e.x*n),y:t.height-Math.ceil((e.y+e.height)*n),width:Math.max(0,Math.ceil(e.width*n)+1),height:Math.ceil(e.height*n)+1}),ke=e=>{let t=[];for(let n of e)t.push(...t.reduce((e,t)=>e.flatMap(e=>H(e,t)),[n]));return t},Ae=(e,t)=>{let n={x:0,y:0,width:t.pixels.width,height:t.pixels.height},r=e.flatMap(e=>{let r=De(e,t.view),i=r&&z(Oe(r,t),n);return i&&!R(i)?[i]:[]});return ke(r)},je=(e,t,n)=>e.flatMap(e=>{let r=De(e,t);return r&&!R(r)?[V(r,n,n)]:[]}),Me=(e,t)=>{if(e.length===0)return null;let n=t-Math.max(...e.map(e=>e.y+e.height));return{top:n,rows:t-Math.min(...e.map(e=>e.y))-n}},Ne=(e,t,n)=>Math.min(n,Math.ceil(e*t)),Pe=(e,t)=>t.top>=e.top&&t.top+t.rows<=e.top+e.rows,Fe=(e,t,n)=>{if(!e)return n;let r=t.findIndex(t=>Pe(t,e));return r<0?t.length-1:r},Ie=(e,t,{top:n,rows:r})=>e.map(e=>({...e,y:e.y-(t-n-r)})),Le=(e,t)=>{if(t>32)throw RangeError(`Gaussian blur requires ${t} taps, exceeding shader limit 32`);let n=Math.max(0,t),r=Array.from({length:n+1},(t,n)=>n===0?1:Math.exp(-.5*n*n/(e*e))),i=(r[0]??1)+2*r.slice(1).reduce((e,t)=>e+t,0),a=r.map(e=>e/i),o=[],s=[];for(let e=1;e<=n;e+=2){let t=a[e]??0,r=e+1<=n?a[e+1]??0:0,i=t+r;o.push(i>0?e+r/i:e),s.push(i)}return{centerWeight:a[0]??1,offsets:o,weights:s}},Re=`
uniform vec2 articleWrap;
uniform vec3 articleBand;
uniform float articleRing;
uniform vec2 articleSize;
uniform vec3 sceneGround;
uniform sampler2D article;

vec4 articleInk(vec2 panned) {
  if (articleBand.x <= 0.0) {
    vec2 uv = (panned - articleWrap * step(articleSize, panned)) / articleSize;
    if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) return texture(article, uv);
    return vec4(0.0);
  }
  float band = floor(panned.y / articleBand.x);
  if (panned.x < 0.0 || panned.x >= articleSize.x || band < 0.0 || band >= articleBand.y) return vec4(0.0);
  float across = clamp(panned.x, articleBand.z, articleSize.x - articleBand.z);
  float down = clamp(panned.y - band * articleBand.x, articleBand.z, articleBand.x - articleBand.z);
  float wrapped = articleRing > 0.0 ? mod(down + articleRing, articleBand.x) : down;
  return texture(article, vec2((across + band * articleSize.x) / (articleSize.x * articleBand.y), wrapped / articleBand.x));
}
`,ze=`
uniform vec2 articlePan;
${Re}
vec3 scene(vec2 p) {
  vec4 ink = articleInk(p + articlePan);
  return mix(sceneGround, ink.rgb, ink.a);
}
`,Be=`#version 300 es
precision highp float;
out vec4 outColor;
uniform vec2 passOrigin;
uniform vec2 passSize;
uniform vec2 passTexels;
uniform int passSamples;
uniform vec4 passPhase;
uniform float blurGamma;
uniform vec2 passPan;
${Re}
void main() {
  vec2 cell = passSize / passTexels;
  vec2 cellIndex = floor(gl_FragCoord.xy);
  vec2 phase = fract(vec2(dot(cellIndex, passPhase.xy), dot(cellIndex, passPhase.zw)));
  vec2 corner = passOrigin + vec2(gl_FragCoord.x - 0.5, passTexels.y - gl_FragCoord.y - 0.5) * cell;
  vec3 sum = vec3(0.0);
  float invSamples = 1.0 / float(passSamples);
  vec3 gamma = vec3(blurGamma);
  for (int column = 0; column < passSamples; column += 1) {
    for (int row = 0; row < passSamples; row += 1) {
      vec2 sampleAt = corner + (vec2(float(column), float(row)) + phase) * invSamples * cell;
      vec4 ink = articleInk(sampleAt + passPan);
      sum += pow(mix(sceneGround, ink.rgb, ink.a), gamma);
    }
  }
  outColor = vec4(sum * (invSamples * invSamples), 1.0);
}`,Ve=`
uniform vec2 view;
uniform float scale;
uniform float dockCorner;
uniform vec4 contentLayers;
uniform vec2 contentScroll;
uniform vec4 contentBounds;
uniform vec2 contentRest;
uniform vec4 contentPlace;
uniform vec4 contentFlex;
uniform vec2 contentFlexFrom;
uniform sampler2D labelTexture;
uniform vec4 contentTint[2];
uniform vec4 revealedTint[2];
uniform vec2 iconOrigin;
uniform vec2 iconTexel;
uniform vec2 pillCenter;
uniform vec2 pillSize;
uniform float pillRadius;
uniform float pillRim;
uniform float pillAlpha;
uniform vec4 pillColor;
uniform vec4 pillRimColor;
uniform float pillGradient;
uniform vec2 dockCenter;
uniform vec2 dockSize;
uniform vec2 buttonCenter;
uniform vec2 buttonSize;
uniform vec2 barGrow;
uniform vec2 buttonGrow;
uniform vec3 iconSplit;
uniform vec2 dockRest;
uniform vec2 buttonRest;
uniform vec4 appearDissolve;

vec4 contentAt(vec2 uv) {
  vec2 c = textureLod(labelTexture, uv, 0.0).rg;
  return contentTint[0] * c.r + contentTint[1] * c.g;
}

vec4 revealedAt(vec2 uv) {
  vec2 c = textureLod(labelTexture, uv, 0.0).rg;
  return revealedTint[0] * c.r + revealedTint[1] * c.g;
}

vec4 softContentAt(vec2 uv, float level) {
  vec2 c = textureLod(labelTexture, uv, level).rg;
  return contentTint[0] * c.r + contentTint[1] * c.g;
}

vec4 softLayerAt(vec2 uv, float level, float inside) {
  vec2 c = textureLod(labelTexture, uv, level).rg;
  return mix(contentTint[0] * c.r + contentTint[1] * c.g, revealedTint[0] * c.r + revealedTint[1] * c.g, inside);
}

float insetCover(float d, float feather) {
  return clamp((0.5 - d) / (1.0 + feather), 0.0, 1.0);
}

float capsule(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - (halfSize - radius);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

float dockInset(vec2 at) {
  vec2 halfSize = dockSize * 0.5;
  return -capsule(at - dockCenter, halfSize, min(min(halfSize.x, halfSize.y), dockCorner));
}

float dockCover(vec2 at) {
  return clamp(0.5 + dockInset(at), 0.0, 1.0);
}

vec4 dockLayerAt(vec2 at, float inside, float inset) {
  if (inset <= 0.0) return vec4(0.0);
  vec2 unflexed = contentFlexFrom + (at - contentFlex.xy) / contentFlex.zw;
  vec2 scrolled = contentRest + (unflexed - contentPlace.xy) / contentPlace.z + contentScroll;
  if (scrolled.x < contentBounds.x || scrolled.y < contentBounds.y || scrolled.x > contentBounds.z || scrolled.y > contentBounds.w) return vec4(0.0);
  vec2 coordinate = (scrolled - iconOrigin) * iconTexel;
  vec4 layer = softLayerAt(coordinate, contentPlace.w, clamp(inside, 0.0, 1.0));
  return layer * contentLayers.y * smoothstep(0.0, max(contentLayers.w, 0.001), inset);
}

vec4 dockLayerAt(vec2 at, float inside) {
  return dockLayerAt(at, inside, dockInset(at));
}

vec4 buttonLayerAt(vec2 at, float buttonDistance) {
  float cover = insetCover(buttonDistance, appearDissolve.x);
  if (cover <= 0.0) return vec4(0.0);
  vec2 coordinate = (buttonRest + (at - buttonCenter) / buttonGrow - iconOrigin) * iconTexel;
  return softContentAt(coordinate, appearDissolve.w) * contentLayers.z * cover;
}

vec4 iconsAt(vec2 at, float inside, float dockDistance, float buttonDistance) {
  if (contentLayers.x > 0.5) {
    vec4 dockLayer = dockLayerAt(at, inside, -dockDistance);
    return dockLayer + buttonLayerAt(at, buttonDistance) * (1.0 - dockLayer.a);
  }
  bool beside = dot(at, iconSplit.xy) > iconSplit.z;
  vec2 anchor = beside ? buttonCenter : dockCenter;
  vec2 grown = beside ? buttonGrow : barGrow;
  vec2 rest = beside ? buttonRest : dockRest;
  vec2 coordinate = (rest + (at - anchor) / grown - iconOrigin) * iconTexel;
  vec4 base = contentAt(coordinate);
  if (inside <= 0.0) return base;
  return mix(base, revealedAt(coordinate), inside);
}

float pillCoverage(vec2 at) {
  if (pillSize.x <= 0.0) return 0.0;
  vec2 halfSize = pillSize * 0.5;
  float radius = min(pillRadius, min(halfSize.x, halfSize.y));
  return clamp(0.5 - capsule(at - pillCenter, halfSize, radius), 0.0, 1.0);
}

vec4 pillAt(vec2 at) {
  if (pillAlpha <= 0.0) return vec4(0.0);
  float clip = contentLayers.x > 0.5 ? dockCover(at) : 1.0;
  if (clip <= 0.0) return vec4(0.0);
  vec2 halfSize = pillSize * 0.5;
  float radius = min(pillRadius, min(halfSize.x, halfSize.y));
  float d = capsule(at - pillCenter, halfSize, radius);
  float outer = clamp(0.5 - d, 0.0, 1.0);
  if (outer <= 0.0) return vec4(0.0);
  float inner = pillRim > 0.0 ? clamp(0.5 - (d + pillRim), 0.0, 1.0) : outer;
  float lift = 1.0 + pillGradient * clamp(-(at.y - pillCenter.y) / max(halfSize.y, 1.0), -1.0, 1.0);
  return (pillColor * inner * lift + pillRimColor * (outer - inner)) * pillAlpha * clip;
}

vec4 overPill(vec4 ground, vec2 at) {
  vec4 pill = pillAt(at);
  return pill + ground * (1.0 - pill.a);
}
`,He=`#version 300 es
precision highp float;
out vec4 outColor;
uniform sampler2D groundTexture;
${Ve}

void main() {
  vec2 here = vec2(gl_FragCoord.x, view.y * scale - gl_FragCoord.y);
  vec4 ground = overPill(texelFetch(groundTexture, ivec2(gl_FragCoord.xy), 0), here);
  vec2 dockHalf = dockSize * 0.5;
  vec2 buttonHalf = buttonSize * 0.5;
  float dockDistance = capsule(here - dockCenter, dockHalf, min(min(dockHalf.x, dockHalf.y), dockCorner));
  float buttonDistance = capsule(here - buttonCenter, buttonHalf, min(buttonHalf.x, buttonHalf.y));
  vec4 icons = iconsAt(here, pillCoverage(here), dockDistance, buttonDistance);
  if (icons == vec4(0.0)) {
    outColor = ground;
    return;
  }
  outColor = vec4(icons.rgb + ground.rgb * (1.0 - icons.a), 1.0);
}`,Ue=e=>`#version 300 es
${e}
precision highp float;
out vec4 outColor;
${Ve}
${ze}
uniform float opaqueGround;
uniform vec2 center;
uniform vec2 size;
uniform float strength;
uniform vec2 centerScale;
uniform float edgeScale;
uniform float centerFade;
uniform float edgeFalloff;
uniform float bezel;
uniform float aberration;
uniform float rim;
uniform float pixel;
uniform float underlay;
uniform float dark;
uniform float tint;
uniform float highlight;
uniform float shadow;
uniform float shadowRadius;
uniform float shadowBand;
uniform float shadowOffset;
uniform float presence;
uniform float shade;
uniform float blur;
uniform vec2 lensRest;
uniform vec2 lensGrow;
uniform vec3 slots;
uniform float swirlAmount;
uniform float fringeReach;
uniform vec2 plainGrow;
uniform float mergeRadius;
uniform vec2 dockTouch;
uniform float dockGlow;
uniform float dockBarLift;
uniform float buttonGlow;
uniform float dockLit;
uniform float buttonLit;
uniform vec4 pressLight;
uniform float pressSpot;
uniform vec2 buttonTouch;
uniform float buttonSpot;
uniform float pressRimWidth;
uniform float glowFalloff;
uniform float glowReach;
uniform float dockGain;
uniform vec3 dockPress;
uniform float dockProgress;
uniform float dockFalloff;
uniform float dockReach;
uniform vec3 barLift;
uniform float barGain;
uniform float barCurve;
uniform float barSaturation;
uniform float barSoftness;
uniform float swirlShare;
uniform float barCenterScale;
uniform float barEdgeScale;
uniform float barEdgeFalloff;
uniform float barBezel;
uniform float barAberration;

uniform vec3 glassLight;
uniform vec2 glassLightAxis;
uniform float glassBevel;
uniform float glassBevelCurve;
uniform float glassShine;
uniform float glassShinePower;
uniform float glassGlint;
uniform float glassEdge;
uniform float glassEdgeCap;
uniform float glassEdgeWidth;
uniform float glassEdgeFocus;
uniform float glassShade;
uniform float glassShadeStart;
uniform float glassShadePeak;
uniform float glassShadeEnd;
uniform float glassSideShade;
uniform float glassSideShadeStart;
uniform float glassSideShadeEnd;
uniform float glassSheen;
uniform float glassExitSheen;
uniform float glassSheenDepth;
uniform float glassSheenFalloff;
uniform float barShadow;
uniform float barShadowRadius;
uniform float barShadowOffset;
uniform int frostLive;
uniform sampler2D frostTexture;
uniform vec2 frostOrigin;
uniform vec2 frostSize;
uniform float frostGamma;
uniform int trackFrostLive;
uniform sampler2D trackFrostTexture;
uniform vec2 trackFrostOrigin;
uniform vec2 trackFrostSize;
uniform float trackFrostGamma;
uniform vec2 trackCenter;
uniform vec2 trackSize;
uniform float trackCorner;
uniform float trackAlpha;
uniform vec4 trackGroove;
uniform float trackFillEnd;
uniform vec4 trackFill;
uniform vec3 trackLift;
uniform float trackGain;
uniform float trackCurve;
uniform float trackSaturation;
uniform float trackSoftness;
uniform vec4 trackGrooveColor;
uniform vec3 trackShadow;
uniform vec3 trackDissolve;
uniform float appearAlpha;
uniform vec2 alertCenter;
uniform vec2 alertSize;
uniform float alertCorner;
uniform float alertMerge;
uniform vec2 alertFade;
uniform float alertLit;
uniform float alertSpot;
uniform vec2 alertTouch;
uniform float alertGlow;
uniform vec4 alertGlyph;
uniform vec4 alertMark;
uniform vec3 alertInk;

const int barMaterial = 0;
const int trackMaterial = 1;
const float uncornered = 1e9;

float segmentDistance(vec2 p, vec2 a, vec2 b) {
  vec2 along = b - a;
  return length(p - a - along * clamp(dot(p - a, along) / dot(along, along), 0.0, 1.0));
}

float bevelGleam(vec2 normal, float tilt, vec3 light) {
  vec3 surface = vec3(normal * sin(tilt), cos(tilt));
  return pow(max(dot(surface, light), 0.0), glassShinePower);
}

vec3 glassFinish(vec3 seen, vec2 normal, float within, float amount) {
  if (amount <= 0.0) return seen;
  float reach = max(max(glassShadeEnd, glassSideShadeEnd), max(glassBevel, glassSheenDepth));
  if (within >= reach) {
    if (glassLight.z <= 0.0) return seen;
    float flatGleam = (glassShine + glassGlint) * pow(glassLight.z, glassShinePower);
    return min(seen + flatGleam * amount, vec3(1.0));
  }
  float facing = dot(normal, glassLightAxis);
  float darken = 0.0;
  if (within < glassShadeEnd && facing > 0.0) {
    float bump = smoothstep(glassShadeStart, glassShadePeak, within) * (1.0 - smoothstep(glassShadePeak, glassShadeEnd, within));
    darken += glassShade * facing * bump;
  }
  if (within < glassSideShadeEnd) {
    float flank = 1.0 - abs(facing);
    float flankBand = 1.0 - smoothstep(glassSideShadeStart, glassSideShadeEnd, within);
    darken += glassSideShade * flank * flankBand;
  }
  if (darken > 0.0) {
    seen *= 1.0 - clamp(amount * darken, 0.0, 1.0);
  }
  if (within < glassSheenDepth) {
    float entry = facing > 0.0 ? pow(facing, glassShinePower) : 0.0;
    float exit = facing < 0.0 ? pow(-facing, glassShinePower) : 0.0;
    float carried = pow(1.0 - clamp(within / max(glassSheenDepth, 0.001), 0.0, 1.0), glassSheenFalloff);
    float sheen = (glassSheen * entry + glassExitSheen * exit) * carried;
    seen += (1.0 - seen) * clamp(sheen * amount, 0.0, 1.0);
  }
  float gleam = 0.0;
  if (within < glassBevel) {
    float tilt = pow(1.0 - clamp(within / max(glassBevel, 0.001), 0.0, 1.0), glassBevelCurve) * 1.5707963;
    gleam = glassShine * bevelGleam(normal, tilt, glassLight) + glassGlint * bevelGleam(normal, tilt, vec3(-glassLight.xy, glassLight.z));
  } else if (glassLight.z > 0.0) {
    gleam = (glassShine + glassGlint) * pow(glassLight.z, glassShinePower);
  }
  return gleam > 0.0 ? min(seen + gleam * amount, vec3(1.0)) : seen;
}

float glassHairline(vec2 normal, float outside) {
  if (outside <= -0.5 || outside >= max(glassEdgeWidth, 0.001)) return 0.0;
  float flank = 1.0 - abs(dot(normal, glassLightAxis));
  float band = clamp(outside + 0.5, 0.0, 1.0) * (1.0 - smoothstep(0.0, max(glassEdgeWidth, 0.001), outside));
  return clamp(glassEdge * mix(glassEdgeCap, 1.0, pow(flank, glassEdgeFocus)) * band, 0.0, 1.0);
}

float gaussianEdge(float x) {
  float a = abs(x) * 0.70710678;
  float t = 1.0 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108)));
  float e = 1.0 - 1.0 / (t * t * t * t);
  return 0.5 * (1.0 + sign(x) * e);
}

float blurredCover(float d, float halfThickness, float sigma) {
  if (sigma <= 0.0) return clamp(0.5 - d, 0.0, 1.0);
  float spread = sqrt(sigma * sigma + 0.083);
  return clamp(gaussianEdge(-d / spread) + gaussianEdge((2.0 * halfThickness + d) / spread) - 1.0, 0.0, 1.0);
}

struct NavShape {
  float d;
  vec2 normal;
  vec2 center;
  vec2 halfSize;
  vec2 touch;
  float glow;
  float radius;
  float lit;
  float spot;
  float share;
  float navShare;
  float dockDistance;
  float buttonDistance;
};

vec4 surfaceAt(vec2 at) {
  return vec4(scene(at / scale), 1.0);
}

vec3 frostedBehind(vec2 base, vec2 shiftRed, vec2 shiftGreen, vec2 shiftBlue, float spread, int material) {
  bool isTrack = material == trackMaterial;
  vec2 origin = isTrack ? trackFrostOrigin : frostOrigin;
  vec2 span = isTrack ? trackFrostSize : frostSize;
  float invGamma = 1.0 / (isTrack ? trackFrostGamma : frostGamma);
  if (spread > 0.0) {
    vec2 pR = ((base + shiftRed) / scale - origin) / span;
    vec2 pG = ((base + shiftGreen) / scale - origin) / span;
    vec2 pB = ((base + shiftBlue) / scale - origin) / span;
    vec3 raw = isTrack
      ? vec3(texture(trackFrostTexture, vec2(pR.x, 1.0 - pR.y)).r, texture(trackFrostTexture, vec2(pG.x, 1.0 - pG.y)).g, texture(trackFrostTexture, vec2(pB.x, 1.0 - pB.y)).b)
      : vec3(texture(frostTexture, vec2(pR.x, 1.0 - pR.y)).r, texture(frostTexture, vec2(pG.x, 1.0 - pG.y)).g, texture(frostTexture, vec2(pB.x, 1.0 - pB.y)).b);
    return pow(raw, vec3(invGamma));
  }
  vec2 pG = ((base + shiftGreen) / scale - origin) / span;
  vec3 raw = isTrack ? texture(trackFrostTexture, vec2(pG.x, 1.0 - pG.y)).rgb : texture(frostTexture, vec2(pG.x, 1.0 - pG.y)).rgb;
  return pow(raw, vec3(invGamma));
}

vec3 softenedBehind(vec2 base, vec2 shiftRed, vec2 shiftGreen, vec2 shiftBlue, float spread, float softness) {
  bool sharp = softness == 0.0;
  int taps = sharp ? 1 : 4;
  int channels = spread > 0.0 ? 3 : 1;
  vec3 seen = vec3(0.0);
  for (int tap = 0; tap < taps; tap += 1) {
    vec2 nudge = vec2(tap < 2 ? -softness : softness, tap == 0 || tap == 2 ? -softness : softness);
    vec3 tapped = vec3(0.0);
    for (int channel = 0; channel < channels; channel += 1) {
      vec2 shift = channels == 1 || channel == 1 ? shiftGreen : channel == 0 ? shiftRed : shiftBlue;
      vec2 at = base + shift;
      if (!sharp) at += nudge;
      vec3 sampled = scene(at / scale);
      if (channels == 1) tapped = sampled;
      else tapped[channel] = sampled[channel];
    }
    if (sharp) return tapped;
    seen += tapped;
  }
  return seen * 0.25;
}

vec3 bodyTone(vec3 seen, float lifted, int material) {
  bool clear = material == trackMaterial;
  vec3 lift = clear ? trackLift : barLift;
  float gain = clear ? trackGain : barGain;
  float curve = clear ? trackCurve : barCurve;
  float saturation = clear ? trackSaturation : barSaturation;
  vec3 weights = vec3(0.2126, 0.7152, 0.0722);
  float luma = dot(seen, weights);
  vec3 toned = seen + lift * lifted + luma * (gain - curve * luma) - luma;
  float tonedLuma = dot(toned, weights);
  return clamp(vec3(tonedLuma) + (toned - vec3(tonedLuma)) * saturation, 0.0, 1.0);
}

float shapeDistance(vec2 p, vec2 halfSize, float corner, out vec2 normal) {
  float radius = min(min(halfSize.x, halfSize.y), corner);
  vec2 q = abs(p) - (halfSize - radius);
  vec2 spine = max(q, 0.0);
  normal = vec2(0.0, 1.0);
  if (length(spine) > 0.0001) {
    normal = normalize(spine) * sign(p + vec2(0.00001));
  } else if (q.x > q.y) {
    normal = vec2(sign(p.x + 0.00001), 0.0);
  } else {
    normal = vec2(0.0, sign(p.y + 0.00001));
  }
  return length(spine) + min(max(q.x, q.y), 0.0) - radius;
}

float trackSoftening() {
  return max(trackDissolve.x, appearDissolve.x);
}

float trackBend() {
  return 1.0 - max(trackDissolve.y, appearDissolve.y);
}

bool isFrostLive(int material) {
  return material == trackMaterial ? trackFrostLive == 1 : frostLive == 1;
}

vec3 glassBody(vec2 at, vec2 shapeCenter, vec2 normal, float d, float radius, vec2 touch, float glow, float lit, float spot, float barLiftShare, float finish, float bend, int material) {
  vec2 p = at - shapeCenter;
  float within = max(-d, 0.0);
  float band = clamp(barBezel, 1.0, radius);
  float edge = 1.0 - clamp(within / band, 0.0, 1.0);
  vec2 inner = barCenterScale == 1.0 || bend == 0.0 ? p : p + normal * (radius - within) * (1.0 / barCenterScale - 1.0) * bend;
  vec2 shiftRed = vec2(0.0);
  vec2 shiftGreen = vec2(0.0);
  vec2 shiftBlue = vec2(0.0);
  float spread = 0.0;
  if (edge > 0.0 && bend > 0.0) {
    float curve = pow(edge, barEdgeFalloff);
    float pull = radius * (barEdgeScale - 1.0) * curve * bend;
    spread = barAberration * curve * bend;
    vec2 tangent = vec2(-normal.y, normal.x);
    float swirl = swirlAmount != 0.0 ? swirlAmount * sin(dot(p, tangent) / max(radius, 1.0) * 3.14159) * curve : 0.0;
    shiftGreen = normal * pull + tangent * swirl * pull * swirlShare;
    if (spread > 0.0) {
      shiftRed = shiftGreen * (1.0 - spread);
      shiftBlue = shiftGreen * (1.0 + spread);
    }
  }
  vec2 base = shapeCenter + inner;
  float softness = material == trackMaterial ? trackSoftness + trackSoftening() * trackDissolve.z : barSoftness + appearDissolve.x * appearDissolve.z;
  vec3 seen = isFrostLive(material) ? frostedBehind(base, shiftRed, shiftGreen, shiftBlue, spread, material) : softenedBehind(base, shiftRed, shiftGreen, shiftBlue, spread, softness);
  seen = bodyTone(seen, 1.0 - pressLight.y * lit, material);
  if (glow > 0.0) {
    float away = clamp(length(at - touch) / max(glowReach, 1.0), 0.0, 1.0);
    seen = min(seen * (1.0 + glow * (1.0 - glowFalloff * away)), vec3(1.0));
  }
  if (dockBarLift * barLiftShare > 0.0) {
    seen = min(seen + dockBarLift * barLiftShare, vec3(1.0));
  }
  seen = glassFinish(seen, normal, within, finish);
  if (lit > 0.0 || spot > 0.0) {
    seen += (1.0 - seen) * min(lit * max(pressLight.w, pressLight.z * (1.0 - smoothstep(0.0, max(pressRimWidth, 1.0), within))) + spot * pressSpot, 1.0);
  }
  return seen;
}

bool hasAlert() {
  return alertSize.x > 0.0;
}

float alertDistance(vec2 at, out vec2 normal) {
  return shapeDistance(at - alertCenter, alertSize * 0.5, alertCorner, normal);
}

float alertJoin(float alertD, float d) {
  return clamp(0.5 + 0.5 * (alertD - d) / max(alertMerge, 0.001), 0.0, 1.0);
}

float joinedWithAlert(float alertD, float d, float share) {
  return mix(alertD, d, share) - alertMerge * share * (1.0 - share);
}

float equilateralDistance(vec2 p, float r) {
  const float k = 1.7320508;
  p.x = abs(p.x) - r;
  p.y = p.y + r / k;
  if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
  p.x -= clamp(p.x, -2.0 * r, 0.0);
  return -length(p) * sign(p.y);
}

float alertGlyphCover(vec2 at) {
  float stroke = alertGlyph.y;
  if (alertGlyph.x <= 0.0 || alertGlyph.z <= 0.0) return 0.0;
  vec2 p = vec2(at.x - alertCenter.x, alertCenter.y - at.y);
  float outline = abs(equilateralDistance(p + vec2(0.0, alertGlyph.w), alertGlyph.z) - stroke) - stroke * 0.5;
  float bar = segmentDistance(p, vec2(0.0, alertMark.x), vec2(0.0, alertMark.y)) - stroke * 0.5;
  float point = length(p - vec2(0.0, alertMark.z)) - alertMark.w;
  float d = min(outline, min(bar, point));
  return clamp(0.5 - d, 0.0, 1.0) * alertGlyph.x;
}

vec4 trackInkAt(vec2 at, float sigma) {
  vec2 grooveHalf = trackGroove.zw;
  if (grooveHalf.x <= 0.0 || grooveHalf.y <= 0.0) return vec4(0.0);
  vec2 grooveCenter = trackGroove.xy;
  float grooveRadius = min(grooveHalf.x, grooveHalf.y);
  float groove = capsule(at - grooveCenter, grooveHalf, grooveRadius);
  float leading = grooveCenter.x - grooveHalf.x - grooveRadius * 2.0;
  vec2 fillHalf = vec2(max(trackFillEnd - leading, 0.0) * 0.5, grooveHalf.y);
  float fill = fillHalf.x > 0.0 ? max(groove, capsule(at - vec2(leading + fillHalf.x, grooveCenter.y), fillHalf, min(fillHalf.x, fillHalf.y))) : 1.0;
  vec4 filled = trackFill * blurredCover(fill, grooveHalf.y, sigma);
  vec4 grooved = trackGrooveColor * blurredCover(groove, grooveHalf.y, sigma);
  return filled + grooved * (1.0 - filled.a);
}

vec4 trackLayerWithShape(vec2 at, float trackDistance, vec2 trackNormal, bool hasUnder, vec3 under) {
  vec2 trackHalf = trackSize * 0.5;
  float trackRadius = min(min(trackHalf.x, trackHalf.y), trackCorner);
  float softening = trackSoftening();
  float rim = glassEdgeWidth / (glassEdgeWidth + softening);
  float cover = insetCover(trackDistance, softening) * trackAlpha;
  if (cover >= 1.0) {
    vec3 body = glassBody(at, trackCenter, trackNormal, trackDistance, trackRadius, trackCenter, 0.0, 0.0, 0.0, 0.0, rim, trackBend(), trackMaterial);
    vec4 ink = trackInkAt(at, softening);
    return vec4(ink.rgb + body * (1.0 - ink.a), 1.0);
  }
  float resting = clamp(0.5 - trackDistance, 0.0, 1.0);
  float castDistance = capsule(at - trackCenter - vec2(0.0, trackShadow.z), trackHalf, trackRadius);
  float shade = trackShadow.x * trackAlpha * (1.0 - gaussianEdge(castDistance / max(trackShadow.y, 0.001))) * (1.0 - resting);
  float trackRim = glassHairline(trackNormal, trackDistance) * trackAlpha * rim;
  float darken = shade;
  if (trackRim > 0.0) {
    vec3 behind = hasUnder ? under : scene(at / scale);
    vec3 hairline = min(vec3(trackRim), behind) / max(behind, vec3(0.004));
    darken = 1.0 - (1.0 - shade) * (1.0 - clamp(max(hairline.r, max(hairline.g, hairline.b)), 0.0, 1.0));
  }
  vec4 layer = vec4(0.0, 0.0, 0.0, darken);
  if (cover <= 0.0) return layer;
  vec3 body = glassBody(at, trackCenter, trackNormal, trackDistance, trackRadius, trackCenter, 0.0, 0.0, 0.0, 0.0, rim, trackBend(), trackMaterial);
  vec4 ink = trackInkAt(at, softening);
  body = ink.rgb + body * (1.0 - ink.a);
  return vec4(body * cover, cover) + layer * (1.0 - cover);
}

vec4 trackLayer(vec2 at, vec3 under) {
  if (trackSize.x <= 0.0) return vec4(0.0);
  vec2 trackNormal;
  float trackDistance = shapeDistance(at - trackCenter, trackSize * 0.5, trackCorner, trackNormal);
  return trackLayerWithShape(at, trackDistance, trackNormal, true, under);
}

float barCast(vec2 at) {
  if (barShadow <= 0.0) return 0.0;
  vec2 dockHalf = dockSize * 0.5;
  vec2 buttonHalf = buttonSize * 0.5;
  vec2 lift = vec2(0.0, barShadowOffset);
  float dockCast = capsule(at - dockCenter - lift, dockHalf, min(min(dockHalf.x, dockHalf.y), dockCorner));
  float buttonCast = capsule(at - buttonCenter - lift, buttonHalf, min(buttonHalf.x, buttonHalf.y));
  float castShare = buttonSize.x > 0.0 ? clamp(0.5 + 0.5 * (buttonCast - dockCast) / max(mergeRadius, 0.001), 0.0, 1.0) : 1.0;
  float castDistance = mix(buttonCast, dockCast, castShare) - mergeRadius * castShare * (1.0 - castShare);
  float shade = barShadow * (1.0 - gaussianEdge(castDistance / max(barShadowRadius, 0.001)));
  if (!hasAlert()) return shade;
  vec2 alertHalf = alertSize * 0.5;
  float alertCast = capsule(at - alertCenter - lift, alertHalf, min(min(alertHalf.x, alertHalf.y), alertCorner));
  return max(shade, barShadow * alertFade.x * (1.0 - gaussianEdge(alertCast / max(barShadowRadius, 0.001))));
}

NavShape navShapeAt(vec2 at) {
  vec2 dockHalf = dockSize * 0.5;
  vec2 buttonHalf = buttonSize * 0.5;
  vec2 dockNormal;
  vec2 buttonNormal;
  float dockDistance = shapeDistance(at - dockCenter, dockHalf, dockCorner, dockNormal);
  float buttonDistance = shapeDistance(at - buttonCenter, buttonHalf, uncornered, buttonNormal);
  float reach = max(mergeRadius, 0.001);
  float share = buttonSize.x > 0.0 ? clamp(0.5 + 0.5 * (buttonDistance - dockDistance) / reach, 0.0, 1.0) : 1.0;
  float d = mix(buttonDistance, dockDistance, share) - mergeRadius * share * (1.0 - share);
  vec2 blended = mix(buttonNormal, dockNormal, share);
  vec2 shapeCenter = mix(buttonCenter, dockCenter, share);
  vec2 halfSize = mix(buttonHalf, dockHalf, share);
  vec2 touch = mix(buttonTouch, dockTouch, share);
  float glow = mix(buttonGlow, dockGlow, share);
  float radius = min(min(halfSize.x, halfSize.y), mix(min(buttonHalf.x, buttonHalf.y), dockCorner, share));
  float litShare = mix(buttonLit, dockLit, share);
  float spotShare = buttonSpot * (1.0 - share);
  float navShare = 1.0;
  if (hasAlert()) {
    vec2 alertNormal;
    float alertD = alertDistance(at, alertNormal);
    vec2 alertHalf = alertSize * 0.5;
    navShare = alertJoin(alertD, d);
    d = joinedWithAlert(alertD, d, navShare);
    blended = mix(alertNormal, blended, navShare);
    shapeCenter = mix(alertCenter, shapeCenter, navShare);
    halfSize = mix(alertHalf, halfSize, navShare);
    touch = mix(alertTouch, touch, navShare);
    glow = mix(alertGlow, glow, navShare);
    radius = mix(min(min(alertHalf.x, alertHalf.y), alertCorner), radius, navShare);
    litShare = mix(alertLit, litShare, navShare);
    spotShare = mix(alertSpot, spotShare, navShare);
    share *= navShare;
  }
  vec2 normal = length(blended) > 0.0001 ? normalize(blended) : dockNormal;
  return NavShape(d, normal, shapeCenter, halfSize, touch, glow, radius, litShare, spotShare, share, navShare, dockDistance, buttonDistance);
}

vec4 barGround(vec2 at, NavShape shape) {
  float d = shape.d;
  vec2 normal = shape.normal;
  vec2 touch = shape.touch;
  float navShare = shape.navShare;
  float fade = mix(alertFade.x, 1.0, navShare);
  float softening = appearDissolve.x + alertFade.y * (1.0 - navShare);
  float cover = insetCover(d, softening) * fade;
  float rim = glassEdgeWidth / (glassEdgeWidth + softening);
  vec4 behind = vec4(0.0, 0.0, 0.0, 1.0);
  if (cover < 1.0) {
    behind = surfaceAt(at);
    vec4 track = trackLayer(at, behind.rgb);
    behind.rgb = behind.rgb * (1.0 - track.a) + track.rgb;
    behind.rgb *= 1.0 - barCast(at) * (1.0 - cover);
    behind.rgb = max(behind.rgb - glassHairline(normal, d) * rim * fade, vec3(0.0));
  }
  if (cover <= 0.0) {
    return behind;
  }
  vec2 fromTouch = (at - touch) / max(pressLight.x, 1.0);
  float spot = shape.spot > 0.0 ? shape.spot * exp(-0.5 * dot(fromTouch, fromTouch)) : 0.0;
  vec3 seen = glassBody(at, shape.center, normal, d, shape.radius, touch, shape.glow, shape.lit, spot, shape.share, rim, 1.0 - appearDissolve.y, barMaterial);
  if (alertGlyph.x > 0.0) seen = mix(seen, alertInk, alertGlyphCover(at));
  return vec4(cover < 1.0 ? mix(behind.rgb, seen, cover) : seen, 1.0);
}

vec4 barGround(vec2 at) {
  return barGround(at, navShapeAt(at));
}

#if !defined(GROUND_FILL) && !defined(NO_LENS)
vec4 lensGlow(vec4 ground, vec2 at) {
  if (dockProgress <= 0.0) return ground;
  float cover = dockCover(at);
  if (cover <= 0.0) return ground;
  float away = clamp(length(at - center) / max(dockReach, 1.0), 0.0, 1.0);
  vec3 lift = clamp(dockPress * dockProgress * (1.0 - dockFalloff * away) + (dockGain - 1.0) * dockProgress, 0.0, 1.0);
  vec3 shown = ground.rgb + (1.0 - ground.rgb) * lift;
  return vec4(mix(ground.rgb, shown, cover), ground.a);
}

vec4 softSurface(vec2 at, vec2 along, vec2 across, float spread) {
  int taps = spread < 0.5 ? 1 : 5;
  vec4 sum = vec4(0.0);
  for (int tap = 0; tap < taps; tap += 1) {
    vec2 axis = tap < 3 ? along : across;
    vec2 tapAt = tap == 0 ? at : tap == 1 || tap == 3 ? at + axis * spread : at - axis * spread;
    vec4 sampled = barGround(tapAt);
    if (taps == 1) return sampled;
    sum += tap == 0 ? sampled * 2.0 : sampled;
  }
  return sum / 6.0;
}

vec4 filledAt(vec2 at) {
  if (contentLayers.x > 0.5) return dockLayerAt(at, 1.0);
  bool beside = dot(at, iconSplit.xy) > iconSplit.z;
  vec2 anchor = beside ? buttonCenter : dockCenter;
  vec2 grown = beside ? buttonGrow : barGrow;
  vec2 rest = beside ? buttonRest : dockRest;
  vec2 spot = rest + (at - anchor) / grown;
  if (beside) {
    return revealedAt((spot - iconOrigin) * iconTexel);
  }
  float nearest = floor((spot.x - slots.x) / slots.y);
  vec4 result = vec4(0.0);
  for (int step = 0; step < 2; step += 1) {
    float index = nearest + float(step);
    if (index < 0.0 || index > slots.z - 1.0) {
      continue;
    }
    vec2 item = vec2(slots.x + index * slots.y, rest.y);
    vec2 local = (spot - item) / plainGrow;
    if (abs(local.x) > slots.y * 0.5) {
      continue;
    }
    vec4 glyph = revealedAt((item + local - iconOrigin) * iconTexel);
    result = glyph + result * (1.0 - glyph.a);
  }
  return result;
}

vec4 lensSource(vec2 at, vec2 glyphAt, vec2 along, vec2 across, float spread) {
  vec4 ground = overPill(lensGlow(softSurface(at, along, across, spread), at), at);
  vec4 filled = filledAt(glyphAt);
  return vec4(filled.rgb + ground.rgb * (1.0 - filled.a), 1.0);
}

float lensShadowAt(vec2 here) {
  if (shadow <= 0.0) return 0.0;
  vec2 halfSize = size * 0.5;
  float radius = min(halfSize.x, halfSize.y);
  if (radius <= 0.0) return 0.0;
  vec2 p = here - center;
  vec2 dropped = abs(p - vec2(0.0, shadowOffset)) - (halfSize - radius);
  float dropDistance = length(max(dropped, 0.0)) + min(max(dropped.x, dropped.y), 0.0) - radius;
  float sigma = max(shadowRadius, 0.001);
  float ring = gaussianEdge((dropDistance + shadowBand) / sigma) - gaussianEdge(dropDistance / sigma);
  return shadow * ring;
}
#endif

vec3 navColor(vec2 here, NavShape shape) {
#ifdef GROUND_FILL
  return barGround(here, shape).rgb;
#elif defined(NO_LENS)
  vec4 plainGround = overPill(barGround(here, shape), here);
  vec4 plainIcons = shape.d < 1.0 ? iconsAt(here, pillCoverage(here), shape.dockDistance, shape.buttonDistance) : vec4(0.0);
  return plainIcons.rgb + plainGround.rgb * (1.0 - plainIcons.a);
#else
  vec2 halfSize = size * 0.5;
  vec2 p = here - center;
  float radius = min(halfSize.x, halfSize.y);
  vec2 q = abs(p) - (halfSize - radius);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
  float coverage = radius > 0.0 ? clamp(0.5 - d, 0.0, 1.0) : 0.0;
  bool lensFull = presence > 0.0 && coverage >= 1.0;
  vec3 shaded = vec3(0.0);
  if (!lensFull) {
    vec4 plainGround = overPill(barGround(here, shape), here);
    vec4 plainIcons = shape.d < 1.0 ? iconsAt(here, pillCoverage(here), shape.dockDistance, shape.buttonDistance) * (1.0 - (presence > 0.0 ? coverage : 0.0)) : vec4(0.0);
    vec3 plain = plainIcons.rgb + plainGround.rgb * (1.0 - plainIcons.a);
    shaded = plain;
    if (radius > 0.0 && shadow > 0.0) {
      vec2 dropped = abs(p - vec2(0.0, shadowOffset)) - (halfSize - radius);
      float dropDistance = length(max(dropped, 0.0)) + min(max(dropped.x, dropped.y), 0.0) - radius;
      float sigma = max(shadowRadius, 0.001);
      float ring = gaussianEdge((dropDistance + shadowBand) / sigma) - gaussianEdge(dropDistance / sigma);
      shaded = plain * (1.0 - shadow * ring * (1.0 - coverage));
    }
    if (presence <= 0.0 || coverage <= 0.0) {
      return shaded;
    }
  }
  float bend = strength;
  float within = max(-d, 0.0);
  vec2 spine = max(q, 0.0);
  vec2 normal = vec2(0.0, 1.0);
  if (length(spine) > 0.0001) {
    normal = normalize(spine) * sign(p + vec2(0.00001));
  } else if (q.x > q.y) {
    normal = vec2(sign(p.x + 0.00001), 0.0);
  } else {
    normal = vec2(0.0, sign(p.y + 0.00001));
  }
  float band = clamp(bezel, 1.0, radius);
  float edge = 1.0 - clamp(within / band, 0.0, 1.0);
  float curve = edge > 0.0 ? pow(edge, edgeFalloff) : 0.0;
  float fade = centerFade > 0.0 ? smoothstep(0.0, max(centerFade, 0.001), within) : 1.0;
  vec2 inner = p * mix(vec2(1.0), mix(vec2(1.0), 1.0 / centerScale, bend), fade);
  vec2 glyphInner = p;
  float pull = band * (edgeScale - 1.0) * curve * bend;
  float split = aberration * fringeReach * curve * bend;
  vec2 tangent = vec2(-normal.y, normal.x);
  float swirl = swirlAmount != 0.0 ? swirlAmount * sin(dot(p, tangent) / max(radius, 1.0) * 3.14159) * curve * bend : 0.0;
  vec2 shiftGreen = normal * pull + tangent * swirl * pull * swirlShare;
  vec2 shiftRed = shiftGreen - normal * split;
  vec2 shiftBlue = shiftGreen + normal * split;
  float soften = blur * curve * bend;
  vec3 ground = vec3(0.0);
  int channels = split > 0.0 ? 3 : 1;
  for (int channel = 0; channel < channels; channel += 1) {
    vec2 shift = channels == 1 || channel == 1 ? shiftGreen : channel == 0 ? shiftRed : shiftBlue;
    vec3 sampled = lensSource(center + inner + shift, center + glyphInner + shift, normal, tangent, soften).rgb;
    if (channels == 1) ground = sampled;
    else ground[channel] = sampled[channel];
  }
  ground *= underlay;
  vec3 seen = ground;
  float lineAlpha = (1.0 - smoothstep(0.0, pixel * 0.9, within)) * 0.45 * rim * smoothstep(0.0, 0.35, bend);
  vec3 edgeColor = mix(vec3(0.7, 0.7, 0.72), vec3(0.75, 0.75, 0.78), dark);
  float glassy = presence;
  vec3 tintColor = mix(vec3(0.97, 0.97, 0.98), vec3(0.62, 0.62, 0.64), dark);
  float tintAlpha = clamp(tint * glassy, 0.0, 1.0);
  seen = seen * (1.0 - tintAlpha) + tintColor * tintAlpha;
  float bent = pow(1.0 - clamp(within / max(radius * 0.45, 1.0), 0.0, 1.0), 2.0);
  float darken = clamp(shade * glassy * bent, 0.0, 1.0);
  seen = seen * (1.0 - darken);
  float top = smoothstep(0.1, 1.0, -p.y / max(halfSize.y, 1.0));
  float sheen = clamp(highlight * glassy * top * (1.0 - smoothstep(0.0, radius * 0.7, within)), 0.0, 1.0);
  seen = seen * (1.0 - sheen) + sheen;
  vec3 lens = glassFinish(seen, normal, within, smoothstep(0.0, 0.35, bend));
  lens = lens * (1.0 - lineAlpha) + edgeColor * lineAlpha;
  return lensFull ? lens : mix(shaded, lens, coverage);
#endif
}

float navCover(vec2 here, NavShape shape) {
  float joined = shape.d;
#if defined(GROUND_FILL) || defined(NO_LENS)
  return clamp(0.5 - joined, 0.0, 1.0);
#else
  vec2 lensHalf = size * 0.5;
  float lensDistance = presence > 0.0 ? capsule(here - center, lensHalf, min(lensHalf.x, lensHalf.y)) : 1.0;
  return max(clamp(0.5 - joined, 0.0, 1.0), clamp(0.5 - lensDistance, 0.0, 1.0));
#endif
}

void main() {
  vec2 p = vec2(gl_FragCoord.x / scale, view.y - gl_FragCoord.y / scale);
  vec2 here = p * scale;
  NavShape shape = navShapeAt(here);
  float navShown = navCover(here, shape);
  vec2 trackNormal = vec2(0.0, 1.0);
  float trackDistance = 1.0;
  float trackShown = 0.0;
  if (trackSize.x > 0.0) {
    trackDistance = shapeDistance(here - trackCenter, trackSize * 0.5, trackCorner, trackNormal);
    trackShown = insetCover(trackDistance, trackSoftening()) * trackAlpha;
  }
  if (opaqueGround < 0.5 && navShown <= 0.0 && trackShown > 0.0) {
    vec4 track = trackLayerWithShape(here, trackDistance, trackNormal, false, vec3(0.0));
    float castShade = barCast(here);
    outColor = vec4(track.rgb * (1.0 - castShade), 1.0 - (1.0 - track.a) * (1.0 - castShade)) * appearAlpha;
    return;
  }
  if (opaqueGround < 0.5 && navShown <= 0.0 && trackShown <= 0.0 && (contentLayers.x > 0.5 || pillAlpha <= 0.0)) {
    float trackShade = 0.0;
    float trackRim = 0.0;
    if (trackSize.x > 0.0) {
      vec2 trackHalf = trackSize * 0.5;
      float trackRadius = min(min(trackHalf.x, trackHalf.y), trackCorner);
      float softening = trackSoftening();
      float tRim = glassEdgeWidth / (glassEdgeWidth + softening);
      float castD = capsule(here - trackCenter - vec2(0.0, trackShadow.z), trackHalf, trackRadius);
      trackShade = trackShadow.x * trackAlpha * (1.0 - gaussianEdge(castD / max(trackShadow.y, 0.001)));
      trackRim = glassHairline(trackNormal, trackDistance) * trackAlpha * tRim;
    }
    float barShade = barCast(here);
    float fade = mix(alertFade.x, 1.0, shape.navShare);
    float navSoftening = appearDissolve.x + alertFade.y * (1.0 - shape.navShare);
    float navRim = glassHairline(shape.normal, shape.d) * (glassEdgeWidth / (glassEdgeWidth + navSoftening)) * fade;
    float lensShade = 0.0;
#if !defined(GROUND_FILL) && !defined(NO_LENS)
    lensShade = lensShadowAt(here);
#endif
    if (trackRim <= 0.0 && navRim <= 0.0) {
      float alpha = 1.0 - (1.0 - trackShade) * (1.0 - barShade) * (1.0 - lensShade);
      outColor = vec4(0.0, 0.0, 0.0, clamp(alpha, 0.0, 1.0)) * appearAlpha;
      return;
    }
    vec3 under = scene(p);
    vec3 tHair = trackRim > 0.0 ? min(vec3(trackRim), under) / max(under, vec3(0.004)) : vec3(0.0);
    float trackDark = 1.0 - (1.0 - trackShade) * (1.0 - clamp(max(tHair.r, max(tHair.g, tHair.b)), 0.0, 1.0));
    vec3 shaded = max(under * (1.0 - trackDark) * (1.0 - barShade) - navRim, vec3(0.0)) * (1.0 - lensShade);
    vec3 gone = (under - shaded) / max(under, vec3(0.004));
    outColor = vec4(0.0, 0.0, 0.0, clamp(max(gone.r, max(gone.g, gone.b)), 0.0, 1.0)) * appearAlpha;
    return;
  }
  vec3 color = navColor(here, shape);
  if (max(navShown, trackShown) <= 0.0) {
    if (opaqueGround > 0.5) {
      outColor = vec4(color, 1.0) * appearAlpha;
      return;
    }
    vec3 under = scene(p);
    vec3 gone = (under - color) / max(under, vec3(0.004));
    outColor = vec4(0.0, 0.0, 0.0, clamp(max(gone.r, max(gone.g, gone.b)), 0.0, 1.0)) * appearAlpha;
    return;
  }
  outColor = vec4(color, 1.0) * appearAlpha;
}`,We=Ue(``),Ge=Ue(`#define NO_LENS`),Ke=Ue(`#define GROUND_FILL`),qe=(e,t)=>{let n=e.createTexture(),r=e.createFramebuffer(),i={size:{width:0,height:0}};return{buffer:r,reserve:({width:a,height:o})=>{(i.size.width!==a||i.size.height!==o)&&(i.size={width:a,height:o},e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,a,o,0,e.RGBA,e.UNSIGNED_BYTE,null),e.bindFramebuffer(e.FRAMEBUFFER,r),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,n,0),e.bindFramebuffer(e.FRAMEBUFFER,null))},dispose:()=>{e.deleteFramebuffer(r),e.deleteTexture(n)}}},Je=e=>{let t=/* @__PURE__ */ new Map,n={changed:!0,filled:!1},r=(e,n)=>{let r=t.get(e);return r!==void 0&&r.length===n.length&&r.every((e,t)=>e===n[t])};return{note:(i,a)=>{e.has(i)||r(i,a)||(t.set(i,[...a]),n.changed=!0)},invalidate:()=>{n.changed=!0},settle:()=>{let e=!n.changed;return n.changed=!1,e||(n.filled=!1),{steady:e,filled:n.filled}},fill:()=>{n.filled=!0}}},Ye={plain:[`glass`,`bar`,`frostSource`,`frostBlur`],layered:[`bar`,`frostSource`,`frostBlur`,`groundFill`,`groundRead`]},Xe=(e,t)=>e.length===t.length&&e.every((e,n)=>e===t[n]),Ze=()=>{let e=/* @__PURE__ */ new Map,t={version:0};return{write:(n,r,i)=>{let a=e.get(n);return a&&a.kind===r&&Xe(a.values,i)?!1:(t.version+=1,e.set(n,{version:t.version,kind:r,values:[...i]}),!0)},follow:n=>{let r={version:0};return()=>{for(let[t,i]of e){if(i.version<=r.version)continue;let e=n.locate(t);e&&n.upload(e,i.kind,i.values)}r.version=t.version}}}},Y=(e,t,n)=>Math.min(n,Math.max(t,e)),X={underlay:0,labels:2,frost:6,frostSource:7,trackFrost:8,trackFrostSource:9,frostAcross:11,trackFrostAcross:12,ground:14},Qe={name:`position`,location:0},$e={x:0,y:0,width:1,height:1},et=/* @__PURE__ */ new Set(/* @__PURE__ */ `contentScroll.contentBounds.contentRest.contentPlace.contentFlex.contentFlexFrom.iconOrigin.iconTexel.pillCenter.pillSize.pillRadius.pillRim.pillAlpha.pillColor.pillRimColor.pillGradient.center.size.strength.presence.shadow.shadowRadius.shadowOffset.shadowBand.passOrigin.passSize.passTexels.passPan.passSamples.passPhase.blurTexture.blurAxis.blurGamma.blurCenterWeight.blurPairCount.blurOffsets[0].blurWeights[0]`.split(`.`)),tt={antialias:!1,alpha:!0,premultipliedAlpha:!0,preserveDrawingBuffer:!1,powerPreference:`high-performance`},nt={alpha:1,blur:0,blurShare:0,tapShare:0},rt={bar:{texture:`frostTexture`,origin:`frostOrigin`,size:`frostSize`,gamma:`frostGamma`},track:{texture:`trackFrostTexture`,origin:`trackFrostOrigin`,size:`trackFrostSize`,gamma:`trackFrostGamma`}},it=.2,at=e=>t=>t.getContext(`webgl2`,{...tt,desynchronized:e}),ot={glass:We,bar:Ge,frostSource:Be,frostBlur:`#version 300 es
precision highp float;
out vec4 outColor;
uniform vec2 passTexels;
uniform sampler2D blurTexture;
uniform vec2 blurAxis;
uniform float blurCenterWeight;
uniform int blurPairCount;
uniform float blurOffsets[16];
uniform float blurWeights[16];

void main() {
  vec2 texel = 1.0 / passTexels;
  vec2 uv = gl_FragCoord.xy * texel;
  vec2 stepUv = blurAxis * texel;
  vec3 sum = texture(blurTexture, uv).rgb * blurCenterWeight;
  for (int index = 0; index < blurPairCount; index += 1) {
    vec2 delta = stepUv * blurOffsets[index];
    sum += (texture(blurTexture, uv + delta).rgb + texture(blurTexture, uv - delta).rgb) * blurWeights[index];
  }
  outColor = vec4(sum, 1.0);
}`,groundFill:Ke,groundRead:He},st=(e,t)=>{let n=[e.VERTEX_SHADER,e.FRAGMENT_SHADER].map(n=>{let r=e.createShader(n);if(!r)throw Error(`The glass shader could not be created`);return e.shaderSource(r,n===e.VERTEX_SHADER?`#version 300 es
in vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }`:t),e.compileShader(r),r}),r=e.createProgram();return n.forEach(t=>e.attachShader(r,t)),e.bindAttribLocation(r,Qe.location,Qe.name),e.linkProgram(r),()=>{if(e.getProgramParameter(r,e.LINK_STATUS))return r;let t=n.find(t=>!e.getShaderParameter(t,e.COMPILE_STATUS));throw Error(String(t?e.getShaderInfoLog(t):e.getProgramInfoLog(r)))}},ct=/* @__PURE__ */ new WeakMap,lt=(e,t)=>{let n=ct.get(e)??/* @__PURE__ */ new Map;ct.set(e,n);let r=n.get(t);if(r)return r;let i=st(e,ot[t]);return n.set(t,i),i},ut=(e,t)=>Ye[t].forEach(t=>lt(e,t)),dt=(e,t)=>lt(e,t)(),ft=(e,t)=>Math.max(Math.abs(e.x-t.x)-(e.width+t.width)/2,Math.abs(e.y-t.y)-(e.height+t.height)/2),pt=(e,t,n,r,i,a,o)=>{let{scale:s,width:c,height:l,pixels:u,strip:d,extent:f,count:p,bar:m,platterHeight:h,rowY:g,searchRect:_,firstSlot:v}=r,y=r.restBand??null,b={track:o,dockCorner:1e9},x=n.guards,S={...n.barShadow};e.width=u.width,e.height=u.height;let C={rows:u.height,top:0,needed:0,band:`whole`},w=t(e);if(!w)throw Error(`The glass needs a WebGL2 context`);let T=w,ee=dt(T,`bar`);T.useProgram(ee),T.bindBuffer(T.ARRAY_BUFFER,T.createBuffer()),T.bufferData(T.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),T.STATIC_DRAW),T.enableVertexAttribArray(Qe.location),T.vertexAttribPointer(Qe.location,2,T.FLOAT,!1,0,0),T.viewport(0,0,e.width,e.height);let te=(e,t,n)=>{let[r=0,i=0,a=0,o=0]=n;t===`int`?T.uniform1i(e,r):t===`floats`?T.uniform1fv(e,n):t===`vec4s`?T.uniform4fv(e,n):n.length===1?T.uniform1f(e,r):n.length===2?T.uniform2f(e,r,i):n.length===3?T.uniform3f(e,r,i,a):T.uniform4f(e,r,i,a,o)},E=Ze(),D=e=>{let t=/* @__PURE__ */ new Map,n=E.follow({locate:n=>{let r=t.get(n);if(r!==void 0)return r;let i=T.getUniformLocation(e,n);return t.set(n,i),i},upload:te});return()=>{T.useProgram(e),n()}},ne=D(ee),O=null,k=()=>{O??=D(dt(T,`glass`)),O()},re=D(dt(T,`frostSource`)),A=D(dt(T,`frostBlur`)),j=Je(et),M=(e,...t)=>{E.write(e,`float`,t)&&j.note(e,t)},N=(e,t)=>{E.write(e,`int`,[t])&&j.note(e,[t])},ie=(e,t)=>{E.write(e,`floats`,t)&&j.note(e,t)},P=(e,t,n,r,i)=>{T.pixelStorei(T.UNPACK_PREMULTIPLY_ALPHA_WEBGL,r),T.activeTexture(T.TEXTURE0+e),T.bindTexture(T.TEXTURE_2D,t),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_MIN_FILTER,i?T.LINEAR_MIPMAP_LINEAR:T.LINEAR),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_MAG_FILTER,T.LINEAR),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_WRAP_S,T.CLAMP_TO_EDGE),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_WRAP_T,T.CLAMP_TO_EDGE),T.texImage2D(T.TEXTURE_2D,0,T.RGBA,T.RGBA,T.UNSIGNED_BYTE,n),i&&T.generateMipmap(T.TEXTURE_2D),T.pixelStorei(T.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1)},ae=(e,t)=>{T.pixelStorei(T.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),T.activeTexture(T.TEXTURE0+X.labels),T.bindTexture(T.TEXTURE_2D,e),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_MIN_FILTER,T.LINEAR_MIPMAP_LINEAR),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_MAG_FILTER,T.LINEAR),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_WRAP_S,T.CLAMP_TO_EDGE),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_WRAP_T,T.CLAMP_TO_EDGE),T.texImage2D(T.TEXTURE_2D,0,T.RG8,T.RG,T.UNSIGNED_BYTE,t),T.generateMipmap(T.TEXTURE_2D),T.pixelStorei(T.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1)},oe=e=>{let t=T.createTexture();return ae(t,e),t},F=(e,t,n,r)=>{let i=T.createTexture();return P(e,i,t,n,r),i},I=()=>{M(`view`,c,(C.top+C.rows)/s),M(`scale`,s),M(`dockCorner`,b.dockCorner*s)},se=()=>{let{scene:e}=n;I(),M(`articlePan`,0,0),M(`articleWrap`,n.underlay.spacing,n.underlay.spacing),M(`articleBand`,0,0,0),M(`articleRing`,0),M(`contentLayers`,0,0,0,0),M(`contentScroll`,0,0),M(`contentBounds`,0,0,0,0),M(`contentRest`,0,0),M(`contentPlace`,0,0,1,0),M(`contentFlex`,0,0,1,1),M(`contentFlexFrom`,0,0),M(`opaqueGround`,+(a===`stage`)),M(`sceneGround`,...fe(e.ground,x.channelMax)),M(`articleSize`,c,l),N(`frostLive`,+!!he),N(`trackFrostLive`,+!!ge),N(`article`,X.underlay),N(`labelTexture`,X.labels),N(`groundTexture`,X.ground)},L=e=>{let t=n.optics,r=e.lift,i=e.thumbX;M(`iconOrigin`,0,d.top*s),M(`iconTexel`,1/d.pixelWidth,1/d.pixelHeight),M(`center`,e.lensX*s,e.lensY*s);let a=e.strength*e.lensAlpha,o=1+(t.glyphLift-1)*Math.min(a,Y(r,0,1));M(`lensRest`,i*s,g*s),M(`lensGrow`,o*(1+(1/Math.max(x.minScale,t.centerScale.x)-1)*a),o*(1+(1/Math.max(x.minScale,t.centerScale.y)-1)*a)),M(`slots`,v*s,f*s,p),M(`swirlAmount`,t.swirl),M(`swirlShare`,it),M(`fringeReach`,t.fringeReach*s);let c=1+Math.max(0,e.lensHeight/h-1)*t.glyphFollow;M(`plainGrow`,c,c),M(`size`,e.lensWidth*s,e.lensHeight*s),M(`strength`,a),M(`centerScale`,Math.max(x.minScale,t.centerScale.x),Math.max(x.minScale,t.centerScale.y)),M(`edgeScale`,Math.max(x.minScale,t.edgeScale)),M(`centerFade`,Math.max(0,t.centerFade)*s),M(`edgeFalloff`,Math.max(x.minFalloff,t.edgeFalloff)),M(`bezel`,t.bezelWidth*s),M(`aberration`,t.chromaticAberration*Math.max(0,t.refractiveIndex-1)/x.aberrationBase),M(`rim`,t.rimIntensity),M(`pixel`,s),M(`underlay`,1),M(`dark`,+!!t.dark),M(`tint`,t.glassTint),M(`highlight`,t.topHighlight),M(`shadow`,t.dropOpacity*e.lensAlpha),M(`shadowRadius`,t.dropRadius*t.dropSigmaPerRadius*s),M(`shadowOffset`,t.dropOffset*s),M(`shadowBand`,Math.min(t.bezelWidth,Math.min(e.lensWidth,e.lensHeight)/2*x.shadowBandShare)*s),M(`presence`,e.lensAlpha),M(`shade`,t.rimShade),M(`blur`,t.rimBlur*s);let l=e.barShown,u=l.width/m.width,y=l.height/m.height,b=e.pill;M(`pillCenter`,b.x*s,b.y*s),M(`pillSize`,b.width*s,b.height*s),M(`pillRadius`,Math.min(b.width,b.height)/2*s),M(`pillRim`,n.pill.rimWidth*s),M(`pillAlpha`,Y(e.pillAlpha,0,1));let[C,w,T,ee]=n.pill.color;M(`pillColor`,C/x.channelMax*ee,w/x.channelMax*ee,T/x.channelMax*ee,ee);let[te,E,D,ne]=n.pill.rimColor;M(`pillRimColor`,te/x.channelMax*ne,E/x.channelMax*ne,D/x.channelMax*ne,ne),M(`dockCenter`,l.x*s,l.y*s),M(`dockSize`,l.width*s,l.height*s),M(`barGrow`,u,y),M(`dockRest`,(m.x+m.width/2)*s,(m.y+m.height/2)*s);let O=e.searchShown,k=Math.abs(O.x-l.x)-(O.width+l.width)/2,re=Math.abs(O.y-l.y)-(O.height+l.height)/2,A=Math.max(k,re),j=Y((n.merge.startGap-A)/Math.max(x.minMergeSpan,n.merge.startGap-n.merge.endGap),0,1);M(`mergeRadius`,n.merge.maxRadius*j*j*(3-2*j)*s),M(`buttonCenter`,O.x*s,O.y*s),M(`buttonSize`,O.width*s,O.height*s),M(`buttonGrow`,Math.max(x.minGrow,O.width/_.width),Math.max(x.minGrow,O.height/_.height)),M(`buttonRest`,(_.x+_.width/2)*s,(_.y+_.height/2)*s);let N=k>=re,ie=Math.sign((N?O.x-l.x:O.y-l.y)||1),P=N?(l.x+O.x+ie*(l.width-O.width)/2)/2:(l.y+O.y+ie*(l.height-O.height)/2)/2;M(`iconSplit`,N?ie:0,N?0:ie,ie*P*s),M(`glowFalloff`,n.barGlow.falloff),M(`glowReach`,n.barGlow.reach*s),M(`dockGain`,n.dock.gain),M(`dockTouch`,Y(e.touchX,m.x,m.x+m.width)*s,l.y*s);let ae=Y(e.barLight,0,1);M(`dockGlow`,(n.barGlow.gain-1)*ae),M(`dockBarLift`,n.dock.barLift*ae);let oe=Y(e.searchLight,0,1);M(`buttonGlow`,(n.barGlow.gain-1)*oe),M(`dockLit`,ae),M(`buttonLit`,oe),M(`buttonSpot`,Y(e.searchSpot,0,1)),M(`buttonTouch`,e.searchTouch.x*s,e.searchTouch.y*s),M(`pressLight`,n.pressLight.radius*s,n.pressLight.tintDrop,n.pressLight.rim,n.pressLight.lift),M(`pressSpot`,n.pressLight.spot),M(`pressRimWidth`,n.pressLight.rimWidth*s),M(`dockPress`,n.dock.pressGain[0]-1,n.dock.pressGain[1]-1,n.dock.pressGain[2]-1),M(`dockProgress`,e.barLight),M(`dockFalloff`,n.dock.pressFalloff),M(`dockReach`,n.dock.pressReach*s);let F=n.barLens;M(`barLift`,F.lift[0]/x.channelMax,F.lift[1]/x.channelMax,F.lift[2]/x.channelMax),M(`barGain`,F.gain),M(`barCurve`,F.curve),M(`barSaturation`,F.saturation),M(`barSoftness`,F.frost.softness*s),M(`barCenterScale`,Math.max(x.minScale,F.centerScale)),M(`barEdgeScale`,Math.max(x.minScale,F.edgeScale)),M(`barEdgeFalloff`,Math.max(x.minFalloff,F.edgeFalloff)),M(`barBezel`,F.bezelWidth*s),M(`barAberration`,H());let I=n.glass,se=I.angle*Math.PI/x.halfTurnDegrees,L=I.elevation*Math.PI/x.halfTurnDegrees;M(`glassLightAxis`,Math.sin(se),-Math.cos(se)),M(`glassLight`,Math.sin(se)*Math.cos(L),-Math.cos(se)*Math.cos(L),Math.sin(L)),M(`glassBevel`,I.bevelWidth*s),M(`glassBevelCurve`,I.bevelCurve),M(`glassShine`,I.shine),M(`glassShinePower`,I.shinePower),M(`glassGlint`,I.glint),M(`glassEdge`,I.edge),M(`glassEdgeCap`,I.edgeCap),M(`glassEdgeWidth`,I.edgeWidth*s),M(`glassEdgeFocus`,I.edgeFocus),M(`glassShade`,I.shade),M(`glassShadeStart`,I.shadeStart*s),M(`glassShadePeak`,I.shadePeak*s),M(`glassShadeEnd`,I.shadeEnd*s),M(`glassSideShade`,I.sideShade),M(`glassSideShadeStart`,I.sideShadeStart*s),M(`glassSideShadeEnd`,I.sideShadeEnd*s),M(`glassSheen`,I.sheen),M(`glassExitSheen`,I.exitSheen),M(`glassSheenDepth`,I.sheenDepth*s),M(`glassSheenFalloff`,I.sheenFalloff),M(`pillGradient`,n.pill.gradient),M(`barShadow`,S.opacity),M(`barShadowRadius`,S.radius*s),M(`barShadowOffset`,S.offset*s)},R={top:0},z={view:{width:c,height:l,top:R.top},pixels:u,scale:s},B=()=>Object.assign(z,{view:{width:c,height:l,top:R.top},pixels:u,scale:s}),V=e=>{e!==R.top&&(R.top=e,B())},ce=e=>{let t=Math.max(n.glassMargin,S.offset+S.radius*3),r=[e.barShown,e.searchShown];e.lensAlpha>0&&r.push({x:e.lensX,y:e.lensY,width:e.lensWidth,height:e.lensHeight});let i=[{shapes:r,margin:t}];return K&&i.push({shapes:mt(e)?[K.shape,e.searchShown,e.barShown]:[K.shape],margin:t}),_e.alpha>0&&i.push({shapes:[_e.shape],margin:Math.max(t,b.track?b.track.shadow.offset+b.track.shadow.radius*3:0)}),i},H=()=>n.barLens.chromaticAberration*Math.max(0,n.barLens.refractiveIndex-1)/x.aberrationBase,le=()=>{let e=n.barLens,t=Math.min(c,l)/2,r=Math.abs(Math.max(x.minScale,e.edgeScale)-1)*(1+H());return t*(Math.max(0,Math.max(x.minScale,e.edgeScale)-1)*(1+H())+Math.max(0,1/Math.max(x.minScale,e.centerScale)-1)+r*it*Math.abs(n.optics.swirl))},ue=()=>Object.values(rt).forEach(({texture:e})=>N(e,X.underlay)),U={pan:{x:0,y:0},underlay:{width:c,height:l},bands:{count:1,height:l},ringRow:0,ground:null,alpha:1},de=e=>{let t=T.createTexture(),n=T.createFramebuffer();return{buffer:n,unitIndex:e,resize:r=>{T.activeTexture(T.TEXTURE0+e),T.bindTexture(T.TEXTURE_2D,t),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_MIN_FILTER,T.LINEAR),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_MAG_FILTER,T.LINEAR),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_WRAP_S,T.CLAMP_TO_EDGE),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_WRAP_T,T.CLAMP_TO_EDGE),T.texImage2D(T.TEXTURE_2D,0,T.RGBA,r.width,r.height,0,T.RGBA,T.UNSIGNED_BYTE,null),T.bindFramebuffer(T.FRAMEBUFFER,n),T.framebufferTexture2D(T.FRAMEBUFFER,T.COLOR_ATTACHMENT0,T.TEXTURE_2D,t,0),T.bindFramebuffer(T.FRAMEBUFFER,null)}}},pe=(e,t,r,i)=>{if(e.sigma<=0)return null;let a=e.sigma/e.cell,o=Math.ceil(a*e.reachSigmas),s=Le(a,o),c=(o+1)*e.cell,l=e.anchor===`underlay`,u=be(n.dirtyRegions.limit),d={source:de(r.source),across:de(r.across),blurred:de(r.blurred)},f={placed:xe};M(i.gamma,e.gamma);let p=()=>{let n=t(),r=e.sigma*e.reachSigmas+le(),i={x:n.x-r,width:n.width+r*2};return l?{x:i.x+U.pan.x,width:i.width,y:-c,height:U.underlay.height+c*2}:{...i,y:n.y-r,height:n.height+r*2}},m=()=>{let t=Se(p(),e.cell);return we(f.placed,t)?(Ce(f.placed,t)&&Object.values(d).forEach(e=>e.resize(t.texels)),f.placed=t,u.resize({columns:t.texels.width,rows:t.texels.height,taps:o}),t):f.placed},h=()=>l?U.pan:{x:0,y:0},g=(e,t,n,r,i,a)=>{if(a.length!==0){T.bindFramebuffer(T.FRAMEBUFFER,n),N(`blurTexture`,r),M(`blurAxis`,i.x,i.y),t();for(let t of a)T.scissor(t.x,e.texels.height-t.y-t.height,t.width,t.height),T.drawArrays(T.TRIANGLE_STRIP,0,4)}};return{refresh:t=>{let n=m(),{x:r,y:a}=h();l||u.invalidate(null),M(i.origin,n.origin.x-r,n.origin.y-a),M(i.size,n.size.width,n.size.height);let o=u.plan(t.map(t=>Te(n,{...t,x:t.x+r,y:t.y+a},e.cell,1)));if(o.source.length+o.across.length+o.blurred.length===0)return!1;ue(),T.viewport(0,0,n.texels.width,n.texels.height),T.enable(T.SCISSOR_TEST),M(`passOrigin`,n.origin.x,n.origin.y),M(`passSize`,n.size.width,n.size.height),M(`passTexels`,n.texels.width,n.texels.height),M(`passPan`,l?0:U.pan.x,l?0:U.pan.y),M(`blurGamma`,e.gamma);let c=e.sigma>=e.cell?e.coarseSamples:Math.round(e.cell*e.samplesPerPoint);return N(`passSamples`,Math.max(1,Math.min(c,Math.round(e.cell*e.samplesPerPoint)))),M(`passPhase`,e.phase.across.x,e.phase.across.y,e.phase.down.x,e.phase.down.y),M(`blurCenterWeight`,s.centerWeight),N(`blurPairCount`,s.offsets.length),ie(`blurOffsets[0]`,s.offsets),ie(`blurWeights[0]`,s.weights),g(n,re,d.source.buffer,X.underlay,{x:0,y:0},o.source),g(n,A,d.across.buffer,d.source.unitIndex,{x:1,y:0},o.across),g(n,A,d.blurred.buffer,d.across.unitIndex,{x:0,y:1},o.blurred),T.disable(T.SCISSOR_TEST),!0},bind:()=>N(i.texture,d.blurred.unitIndex),damage:t=>{l&&u.invalidate(t?Ee(f.placed,Se(p(),e.cell),t,e.cell):null)}}},me=t=>{let n=[he,ge].filter(e=>e!==null);n.map(e=>e.refresh(t)).some(Boolean)&&(J.mark(G.names.frostRefresh),j.invalidate(),T.bindFramebuffer(T.FRAMEBUFFER,null),N(`blurTexture`,X.underlay),n.forEach(e=>e.bind()),T.viewport(0,0,e.width,e.height))},he=pe(n.barLens.frost,()=>({x:0,y:0,width:c,height:l}),{source:X.frostSource,across:X.frostAcross,blurred:X.frost},rt.bar),ge=o?pe(o.frost,()=>(b.track??o).rest,{source:X.trackFrostSource,across:X.trackFrostAcross,blurred:X.trackFrost},rt.track):null;[he,ge].forEach(e=>e?.bind());let K=null,_e={shape:{x:0,y:0,width:0,height:0},alpha:0,blur:0,blurShare:0,groove:{x:0,y:0,width:0,height:0},fillEnd:0},ve=F(X.underlay,i.underlay,!1,!1),q={width:0,height:0},ye=({content:e,revealed:t})=>{E.write(`contentTint[0]`,`vec4s`,e.flat()),E.write(`revealedTint[0]`,`vec4s`,t.flat())},De=oe(i.labels.coverage);ye(i.labels.tint),se();let Oe=qe(T,X.ground),ke=e=>{T.enable(T.SCISSOR_TEST);for(let t of e)T.scissor(t.x,t.y,t.width,t.height),T.drawArrays(T.TRIANGLE_STRIP,0,4);T.disable(T.SCISSOR_TEST)},Pe=(e,t)=>{Oe.reserve({width:u.width,height:C.rows}),T.bindFramebuffer(T.FRAMEBUFFER,Oe.buffer),t(),ke(e),T.bindFramebuffer(T.FRAMEBUFFER,null),j.fill()},Re=()=>{(e.width!==u.width||e.height!==C.rows)&&W.tick(G.names.surfaceResize),e.width!==u.width&&(e.width=u.width),e.height!==C.rows&&(e.height=C.rows),T.viewport(0,0,u.width,C.rows)},ze=({top:e,rows:t},n)=>{C.band=n,(t!==C.rows||e!==C.top)&&(C.rows=t,C.top=e,J.mark(G.names.bufferRows,t,n),I())},Be=(e,t)=>[...y?[{name:`pills`,band:y}]:[],...!t&&e>0?[{name:`resting`,band:{top:0,rows:Ne(e,s,u.height)}}]:[],{name:`whole`,band:{top:0,rows:u.height}}],Ve=(e,t)=>{let r=n.bufferFit;if(!r)return e;let i=t>m.height+r.expandedSlop,a=Me(e,u.height),o=a?a.top+a.rows:0;o!==C.needed&&J.mark(G.names.neededRows,o,a?`from ${a.top}`:void 0),C.needed=o;let s=Be(r.restHeight,i),c=Math.max(0,s.findIndex(({name:e})=>e===C.band)),l=s[Fe(a,s.map(e=>e.band),c)];return l&&ze(l.band,l.name),Ie(e,u.height,C)},He=(e,t)=>{T.bindFramebuffer(T.FRAMEBUFFER,e),t(),ke([$e]),T.enable(T.SCISSOR_TEST),T.scissor($e.x,$e.y,$e.width,$e.height),T.clearColor(0,0,0,0),T.clear(T.COLOR_BUFFER_BIT),T.disable(T.SCISSOR_TEST)},Ue=()=>{let e={useFill:D(dt(T,`groundFill`)),useRead:D(dt(T,`groundRead`))};return Oe.reserve({width:u.width,height:C.rows}),He(Oe.buffer,e.useFill),He(null,e.useRead),e},We=e=>e.lensAlpha<=0&&U.alpha>=1,Ge=e=>{L(e),_t(),ht(e);let t=ce(e),n=a===`stage`?[{x:0,y:0,width:u.width,height:u.height}]:Ve(Ae(t,z),e.barShown.height);Re(),me(je(t,z.view,le()));let{steady:r,filled:i}=j.settle();if(!U.ground||!We(e)||!r)return e.lensAlpha>0?k():ne(),ke(n);i||J.mark(G.names.groundFill),i||Pe(n,U.ground.useFill),U.ground.useRead(),ke(n)},Ke=e=>{U.pan={x:e.x,y:e.y},M(`articlePan`,e.x,e.y)},Ye=({size:e,bandHeight:t,bandCount:n})=>{let r=t>0;U.bands={count:r?Math.max(1,n):1,height:r?t:e.height},U.underlay={width:e.width,height:U.bands.count*U.bands.height},[he,ge].forEach(e=>e?.damage(null)),j.invalidate()},Xe=e=>{let t=q.width/U.bands.count,n=Math.floor(e.x/t),r=Math.floor((e.x+e.width-1)/t)!==n,i=U.bands.count===1&&q.height>0?((e.y-U.ringRow)%q.height+q.height)%q.height:e.y,a=U.bands.count===1&&i+e.height>q.height,o=t/U.underlay.width,s=q.height/U.bands.height,c={x:(e.x-n*t-1)/o,y:n*U.bands.height+(i-1)/s,width:(e.width+2)/o,height:(e.height+2)/s};[he,ge].forEach(e=>e?.damage(r||a?null:c)),j.invalidate()},tt=e=>{U.ringRow=e,M(`articleRing`,U.bands.count===1&&q.height>0?e/q.height*U.bands.height:0),T.activeTexture(T.TEXTURE0+X.underlay),T.bindTexture(T.TEXTURE_2D,ve),T.texParameteri(T.TEXTURE_2D,T.TEXTURE_WRAP_T,e>0&&U.bands.count===1?T.REPEAT:T.CLAMP_TO_EDGE),j.invalidate()},at=(e,t)=>{let{size:n,bandHeight:r,bandCount:i,edgeInset:a}=t;P(X.underlay,ve,e,!1,!1),q.width=`width`in e?e.width:0,q.height=`height`in e?e.height:0,Ye(t),tt(0),M(`articleSize`,n.width,n.height),M(`articleWrap`,0,0),M(`articleBand`,r,i,a)},ot=(e,t)=>{let{size:n,bandHeight:r,bandCount:i,edgeInset:a}=t;Ye(t),(e.width!==q.width||e.height!==q.height)&&(T.activeTexture(T.TEXTURE0+X.underlay),T.bindTexture(T.TEXTURE_2D,ve),T.texImage2D(T.TEXTURE_2D,0,T.RGBA8,e.width,e.height,0,T.RGBA,T.UNSIGNED_BYTE,null),q.width=e.width,q.height=e.height),M(`articleSize`,n.width,n.height),M(`articleWrap`,0,0),M(`articleBand`,r,i,a)},st=e=>Object.assign(S,e),ct=e=>Object.assign(_e,e),lt=e=>{K=e&&e.alpha>0?e:null},ut=e=>{let t=Y((n.merge.startGap-e)/Math.max(x.minMergeSpan,n.merge.startGap-n.merge.endGap),0,1);return n.merge.maxRadius*t*t*(3-2*t)},pt=(e,t)=>ut(Math.min(ft(e.shape,t.searchShown),ft(e.shape,t.barShown))),mt=e=>K!==null&&pt(K,e)>0,ht=e=>{if(!K)return M(`alertSize`,0,0);let{shape:t,corner:r,alpha:i,blur:a,light:o,spot:c,touch:l,glyph:u}=K;M(`alertCenter`,t.x*s,t.y*s),M(`alertSize`,t.width*s,t.height*s),M(`alertCorner`,r*s),M(`alertMerge`,pt(K,e)*s),M(`alertFade`,Y(i,0,1),Math.max(0,a)*s),M(`alertLit`,Y(o,0,1)),M(`alertSpot`,Y(c,0,1)),M(`alertTouch`,l.x*s,l.y*s),M(`alertGlow`,(n.barGlow.gain-1)*Y(o,0,1)),M(`alertGlyph`,Y(u.alpha,0,1),u.stroke*s,u.coreHalfSide*s,u.triangleLift*s),M(`alertInk`,...u.tint),M(`alertMark`,u.bar.from*s,u.bar.to*s,u.dot.y*s,u.dot.radius*s)},gt=({alpha:e,blur:t,blurShare:n,tapShare:r})=>{let i=Math.max(0,t)*s;U.alpha=Y(e,0,1),M(`appearAlpha`,U.alpha),M(`appearDissolve`,i,Y(n,0,1),r,Math.log2(Math.max(1,i*2)))};gt(nt);let Z=([e,t,n,r])=>[e/x.channelMax*r,t/x.channelMax*r,n/x.channelMax*r,r],_t=()=>{let{shape:e,alpha:t,blur:n,blurShare:r,groove:i,fillEnd:a}=_e,o=b.track;if(!o||t<=0)return M(`trackSize`,0,0);M(`trackCenter`,e.x*s,e.y*s),M(`trackSize`,e.width*s,e.height*s),M(`trackCorner`,o.cornerRadius*(e.height/o.rest.height)*s),M(`trackAlpha`,Y(t,0,1)),M(`trackDissolve`,Math.max(0,n)*s,Y(r,0,1),o.blur.tapShare),M(`trackShadow`,o.shadow.opacity,o.shadow.radius*s,o.shadow.offset*s),M(`trackGroove`,i.x*s,i.y*s,i.width/2*s,i.height/2*s),M(`trackFillEnd`,a*s),M(`trackFill`,...Z(o.fill)),M(`trackGrooveColor`,...Z(o.groove)),M(`trackLift`,o.tone.lift[0]/x.channelMax,o.tone.lift[1]/x.channelMax,o.tone.lift[2]/x.channelMax),M(`trackGain`,o.tone.gain),M(`trackCurve`,o.tone.curve),M(`trackSaturation`,o.tone.saturation),M(`trackSoftness`,o.frost.softness*s)},vt=e=>{b.dockCorner=e,M(`dockCorner`,e*s)},yt=(e,t,n)=>{T.pixelStorei(T.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),T.activeTexture(T.TEXTURE0+X.labels),T.bindTexture(T.TEXTURE_2D,De),T.texSubImage2D(T.TEXTURE_2D,0,e,t,T.RG,T.UNSIGNED_BYTE,n),T.generateMipmap(T.TEXTURE_2D),T.pixelStorei(T.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1)},bt=e=>{ae(De,e.coverage),ye(e.tint)};return{render:Ge,showFrom:V,panUnderlay:Ke,bandUnderlay:at,reserveUnderlay:ot,wrapUnderlay:tt,roundDock:vt,reshape:(e,t,n)=>{({scale:s,width:c,height:l,pixels:u,strip:d,extent:f,count:p,bar:m,platterHeight:h,rowY:g,searchRect:_,firstSlot:v}=e),y=e.restBand??null,b.track=n,Object.assign(C,{rows:u.height,top:0,band:`whole`}),Re(),B(),I(),t&&bt(t),[he,ge].forEach(e=>e?.damage(null)),j.invalidate()},relabel:bt,patchLabels:yt,shadeBar:st,placeTrack:ct,placeAlert:lt,appear:gt,layerContent:({dockAlpha:e,buttonAlpha:t,edgeFade:n,scroll:r,bounds:i,place:a})=>{U.ground??=Ue(),M(`contentLayers`,1,Y(e,0,1),Y(t,0,1),n*s),M(`contentScroll`,r.x*s,r.y*s),M(`contentRest`,a.rest.x*s,a.rest.y*s),M(`contentPlace`,a.anchor.x*s,a.anchor.y*s,Math.max(x.minScale,a.scale),Math.log2(Math.max(1,a.blur*s*2))),M(`contentBounds`,i.x*s,i.y*s,(i.x+i.width)*s,(i.y+i.height)*s),M(`contentFlex`,a.flex.to.x*s,a.flex.to.y*s,a.flex.scale.x,a.flex.scale.y),M(`contentFlexFrom`,a.flex.from.x*s,a.flex.from.y*s)},dispose:()=>{Oe.dispose(),T.getExtension(`WEBGL_lose_context`)?.loseContext()},underlay:{context:T,texture:ve,size:q,resume:()=>{j.invalidate(),T.bindFramebuffer(T.FRAMEBUFFER,null),T.disable(T.BLEND),T.useProgram(ee),T.viewport(0,0,e.width,e.height)},damaged:Xe},surface:T.canvas,band:()=>C.band}},mt=(e,t)=>{let n=[],r={armed:!1},i=t=>e.getSyncParameter(t,e.SYNC_STATUS)===e.SIGNALED,a=()=>{for(r.armed=!1;n[0]&&i(n[0].sync);){let t=n.shift();if(!t)break;e.deleteSync(t.sync),t.settle()}n.length>0&&o()},o=()=>{r.armed||(r.armed=!0,setTimeout(a,t))};return{fence:t=>{let r=e.fenceSync(e.SYNC_GPU_COMMANDS_COMPLETE,0);if(!r)return t();e.flush(),n.push({sync:r,settle:t}),o()},inFlight:()=>n.length,dispose:()=>{n.splice(0).forEach(({sync:t})=>e.deleteSync(t))}}},ht=()=>performance.timeOrigin+performance.now(),gt=()=>({should:0,actual:0,dropped:0,maxLatencyMs:0}),Z=(()=>{let e={enabled:!1,stats:/* @__PURE__ */ new Map},t=t=>{let n=e.stats.get(t);if(n)return n;let r=gt();return e.stats.set(t,r),r};return{changed:n=>{J.mark(pe(n,G.names.issued)),e.enabled&&(t(n).should+=1)},dropped:n=>{J.mark(pe(n,G.names.dropped)),e.enabled&&(t(n).dropped+=1)},presented:({name:n,changedAt:r},i)=>{if(J.mark(pe(n,G.names.shown),i-r),!e.enabled)return;let a=t(n);a.actual+=1,a.maxLatencyMs=Math.max(a.maxLatencyMs,i-r)},merge:n=>{if(e.enabled)for(let[e,{should:r,actual:i,dropped:a,maxLatencyMs:o}]of Object.entries(n)){let n=t(e);n.should+=r,n.actual+=i,n.dropped+=a,n.maxLatencyMs=Math.max(n.maxLatencyMs,o)}},take:()=>{let t=Object.fromEntries(e.stats);return e.stats=/* @__PURE__ */ new Map,t},enable:t=>{e.enabled=t,e.stats=/* @__PURE__ */ new Map},isEnabled:()=>e.enabled}})(),_t=e=>{let t=/* @__PURE__ */ new Map,n=({name:n,changedAt:r})=>{e.isEnabled()&&(t.has(n)&&e.dropped(n),t.set(n,r))},r=()=>{let e=[...t].map(([e,t])=>({name:e,changedAt:t}));return t.clear(),e};return{note:n,drain:r,present:t=>r().forEach(n=>e.presented(n,t))}},vt=e=>Math.round(e*10)/10,yt=(e=>{let t={busy:/* @__PURE__ */ new Map,waits:/* @__PURE__ */ new Map,open:/* @__PURE__ */ new Map};e.listen((e,n)=>{let r=t.busy.get(e);r?(r.count+=1,r.ms+=n):t.busy.set(e,{count:1,ms:n})});let n=(e,n)=>t.waits.set(e,(t.waits.get(e)??0)+n);return{begin:(n,r=performance.now())=>{e.isEnabled()&&!t.open.has(n)&&t.open.set(n,r)},end:(e,r=performance.now())=>{let i=t.open.get(e);i!==void 0&&(t.open.delete(e),n(e,r-i))},take:(e=performance.now())=>{t.open.forEach((r,i)=>{n(i,e-r),t.open.set(i,e)});let r=Object.fromEntries([...t.busy].map(([e,{count:t,ms:n}])=>[e,{count:t,ms:vt(n)}])),i=Object.fromEntries([...t.waits].map(([e,t])=>[e,vt(t)]));return t.busy=/* @__PURE__ */ new Map,t.waits=/* @__PURE__ */ new Map,{busy:r,waits:i,pending:[...t.open.keys()]}},clear:()=>{t.busy=/* @__PURE__ */ new Map,t.waits=/* @__PURE__ */ new Map}}})(W),bt={workerDetailAfterMs:12,stallIntervals:2,cadenceWindow:24,minimumCadenceMs:1e3/120,recordLimit:64},xt={resizeQuality:`medium`,videoSmoothing:`medium`,stackSmoothing:`medium`,videoReadyState:2,portMessage:`refraction`,restRedrawMs:1e3/120,lazyFramesInFlight:2,eagerFramesInFlight:2},St=(e,t)=>({crop:e,size:t,sheet:t,offset:{x:0,y:0}}),Ct=({size:e,sheet:t})=>e.width===t.width&&e.height===t.height,wt=({crop:e,size:t,sheet:n,offset:r})=>{let i=e.width*n.width/t.width,a=e.height*n.height/t.height;return St({x:e.x-r.x/n.width*i,y:e.y-r.y/n.height*a,width:i,height:a},n)},Tt=(e,t)=>e.size.width===t.size.width&&e.size.height===t.size.height&&e.sheet.width===t.sheet.width&&e.sheet.height===t.sheet.height&&e.offset.x===t.offset.x&&e.offset.y===t.offset.y&&e.crop.x===t.crop.x&&e.crop.y===t.crop.y&&e.crop.width===t.crop.width&&e.crop.height===t.crop.height,Et=({offset:e,size:t})=>({left:e.x,top:e.y,right:e.x+t.width,bottom:e.y+t.height}),Dt=(e,{left:t,top:n,right:r,bottom:i})=>({crop:{x:e.crop.x+(t-e.offset.x)/e.size.width*e.crop.width,y:e.crop.y+(n-e.offset.y)/e.size.height*e.crop.height,width:(r-t)/e.size.width*e.crop.width,height:(i-n)/e.size.height*e.crop.height},size:{width:r-t,height:i-n},sheet:e.sheet,offset:{x:t,y:n}}),Ot=(e,t)=>{let{crop:n,size:r,offset:i}=e,a=e=>Math.min(r.width,Math.max(0,(e-n.x)/n.width*r.width)),o=e=>Math.min(r.height,Math.max(0,(e-n.y)/n.height*r.height)),s=Math.floor(a(t.x)),c=Math.floor(o(t.y)),l=Math.ceil(a(t.x+t.width)),u=Math.ceil(o(t.y+t.height));return l<=s||u<=c?null:Dt(e,{left:i.x+s,top:i.y+c,right:i.x+l,bottom:i.y+u})},kt=(e,t)=>{if(e.sheet.width!==t.sheet.width||e.sheet.height!==t.sheet.height)return e;let n=Et(e),r=Et(t),i=r.left<=n.left&&r.right>=n.right,a=r.top<=n.top&&r.bottom>=n.bottom;return i&&a?null:i&&r.top<=n.top&&r.bottom>n.top?Dt(e,{...n,top:r.bottom}):i&&r.bottom>=n.bottom&&r.top<n.bottom?Dt(e,{...n,bottom:r.top}):a&&r.left<=n.left&&r.right>n.left?Dt(e,{...n,left:r.right}):a&&r.right>=n.right&&r.left<n.right?Dt(e,{...n,right:r.left}):e},At=e=>`displayWidth`in e?{width:e.displayWidth,height:e.displayHeight}:{width:e.width,height:e.height},jt=e=>e.forEach(e=>e.bitmap.close()),Mt=({capture:e,send:t,input:n})=>{let r={demand:null,credits:0,dirty:!1,capturing:!1,changedAt:0,sentSheet:!1,staleBeyondWindow:!1},i=()=>{if(!r.demand||r.credits<=0||!r.dirty||r.capturing)return;let n=r.sentSheet?r.demand:wt(r.demand),a=e(n);if(!a)return;r.dirty=!1,--r.credits,r.capturing=!0,r.sentSheet=!0,r.staleBeyondWindow=!Ct(n);let{changedAt:o}=r;a.then(e=>{r.capturing=!1,r.demand?t({tiles:e,demand:n,changedAt:o}):jt(e),i()},()=>{r.capturing=!1,r.credits=Math.min(xt.lazyFramesInFlight,r.credits+1)})};return{demand:e=>{r.demand=e,r.credits=e===null?0:xt.lazyFramesInFlight,r.dirty=e!==null,r.sentSheet=!1,i()},retarget:e=>{r.demand&&(r.demand=e,r.staleBeyondWindow&&(r.dirty=!0,i()))},ready:()=>{r.credits=Math.min(xt.lazyFramesInFlight,r.credits+1),i()},changed:()=>{Z.changed(n),r.dirty&&Z.dropped(n),r.dirty=!0,r.changedAt=ht(),i()},isWanted:()=>r.demand!==null}},Nt=(e,t)=>{if(!e||!t)return null;let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},Pt={lazy:Mt,eager:({capture:e,send:t,redraw:n,input:r,framesInFlight:i=xt.eagerFramesInFlight})=>{let a={demand:null,credits:0,missed:!1,sent:Promise.resolve(),sentSheet:!1,staleBeyondWindow:!1,damage:null,restTimer:0},o=()=>{clearTimeout(a.restTimer),a.restTimer=setTimeout(n,xt.restRedrawMs)};return{demand:e=>{clearTimeout(a.restTimer),a.demand=e,a.credits=e===null?0:i,a.missed=!1,a.sentSheet=!1},retarget:e=>{a.demand&&(a.demand=e,a.staleBeyondWindow&&(a.missed=!0,a.damage=null,a.credits>0&&o()))},ready:()=>{a.credits=Math.min(i,a.credits+1),a.missed&&o()},changed:(n=null)=>{if(clearTimeout(a.restTimer),!a.demand)return;a.damage=a.missed?Nt(a.damage,n):n;let o=a.sentSheet?a.demand:wt(a.demand);if(Z.changed(r),a.credits<=0){Z.dropped(r),a.missed=!0;return}let s=a.sentSheet&&a.damage?Ot(o,a.damage):o;if(a.missed=!1,!s)return;let c=ht(),l=e(s);if(!l)return;--a.credits,a.sentSheet=!0,a.staleBeyondWindow=!Ct(o);let u=a.sent;a.sent=l.then(async e=>{if(await u,a.demand)return t({tiles:e,demand:s,changedAt:c});jt(e)},()=>{a.demand&&(a.credits=Math.min(i,a.credits+1))})},isWanted:()=>a.demand!==null}},pulled:({capture:e,send:t,input:n,wholeSheet:r=!1})=>{let i={demand:null,shown:null,dirty:!1,changedAt:0,sentSheet:!1,staleBeyondWindow:!1},a=(e,t)=>i.dirty||!i.shown?r||!i.sentSheet?wt(e):e:!t||!i.staleBeyondWindow?null:kt(e,i.shown);return{demand:e=>{i.demand=e,i.shown=null,i.dirty=e!==null,i.sentSheet=!1},retarget:n=>{if(!i.demand)return;let r=!Tt(i.demand,n);if(i.demand=n,!i.dirty&&!r)return;let o=a(n,r);if(!o)return;let s=e(o);if(!s){r&&i.staleBeyondWindow&&(i.dirty=!0);return}let c=i.dirty||!i.shown;i.dirty=!1,i.sentSheet=!0,i.shown=c?o:n,i.staleBeyondWindow=!Ct(i.shown);let{changedAt:l}=i;s.then(e=>{if(i.demand)return t({tiles:e,demand:o,changedAt:l});jt(e)},()=>{i.dirty=!0})},ready:()=>{},changed:()=>{Z.changed(n),i.dirty&&Z.dropped(n),i.dirty=!0,i.changedAt=ht()},isWanted:()=>i.demand!==null}}},Ft=(e,t=`lazy`)=>Pt[t](e),It={x:0,y:0,width:1,height:1},Lt=(e,t)=>({x:Math.round(e.x*t.width),y:Math.round(e.y*t.height),width:Math.max(1,Math.round(e.width*t.width)),height:Math.max(1,Math.round(e.height*t.height))}),Rt=(e,t,n)=>{let r=Lt(t,e);return r.width===n.width&&r.height===n.height?createImageBitmap(e,r.x,r.y,r.width,r.height):createImageBitmap(e,r.x,r.y,r.width,r.height,{resizeWidth:n.width,resizeHeight:n.height,resizeQuality:xt.resizeQuality})},zt=e=>e.width===0||e.height===0,Bt=e=>{let t=performance.now();return W.time(`live capture call`,e).then(e=>(W.tick(`live capture resolved`,performance.now()-t),J.mark(`live capture kilopixels`,e.width*e.height/1e3,`${e.width}x${e.height}`),[{bitmap:e,place:It}]))},Vt=(e,{crop:t,size:n})=>zt(e)||n.width<=0||n.height<=0?null:Bt(()=>Rt(e,t,n)),Ht=e=>`live ${e}`,Ut=(e,t=`lazy`,n=()=>{},r=!1)=>{let i=/* @__PURE__ */ new Map;return{connect:({key:a,port:o,demand:s})=>{let c=Ft({capture:e,redraw:n,input:Ht(a),wholeSheet:r,send:e=>{let t={kind:`frame`,frame:e};W.time(`live send`,()=>o.postMessage(t,e.tiles.map(e=>e.bitmap)))}},t);o.addEventListener(`message`,e=>{e.data.kind===`ready`?c.ready():c.retarget(e.data.demand)}),o.start(),i.set(a,{feed:c,port:o}),c.demand(s),t===`eager`&&n()},disconnect:e=>{let t=i.get(e);t&&(i.delete(e),t.feed.demand(null),t.port.close())},changed:(e=null)=>i.forEach(({feed:t})=>t.changed(e)),retarget:(e,t)=>i.get(e)?.feed.retarget(t),isWanted:()=>i.size>0}},Wt=(e,t,n=`lazy`,r=()=>{})=>{let i=Ut(t,n,r);return e.addEventListener(`message`,e=>{let t=e.data;t.kind===`connect`?i.connect(t.sink):i.disconnect(t.key)}),e.start(),i},Gt=(e,t,n=`lazy`,r=()=>{})=>Wt(e,e=>{let n=t();return n&&Vt(n,e)},n,r),Kt=(e,t,n)=>n<=0?0:((e+t)%n+n)%n,qt=(e,t,n)=>{if(t===0||e.length!==1||n<=0)return e;let[r]=e;if(!r)return e;let i=n-t,a=r.page.height*i/n,o=r.page.height-a;return[{page:{x:r.page.x,y:r.page.y,width:r.page.width,height:a},texel:{x:r.texel.x,y:t,width:r.texel.width,height:i}},{page:{x:r.page.x,y:r.page.y+a,width:r.page.width,height:o},texel:{x:r.texel.x,y:0,width:r.texel.width,height:t}}]},Jt=(e,t,n)=>{if(t===0||n<=0)return[e];let r=(e.y+t)%n;if(r+e.height<=n)return[{...e,y:r}];let i=n-r;return[{...e,y:r,height:i},{...e,y:0,height:e.height-i}]},Yt=(e,t,n)=>{if(t===0||n<=0)return[e];let r=(e.texel.y+t)%n;if(r+e.texel.height<=n)return[{texel:{...e.texel,y:r},uv:e.uv}];let i=n-r,a=i/e.texel.height;return[{texel:{...e.texel,y:r,height:i},uv:{...e.uv,height:e.uv.height*a}},{texel:{...e.texel,y:0,height:e.texel.height-i},uv:{...e.uv,y:e.uv.y+e.uv.height*a,height:e.uv.height*(1-a)}}]},Xt=(e,t,n)=>t===0||n<=0?e:{generation:e.generation,clusters:e.clusters.map(e=>({pieces:e.pieces.flatMap(e=>Jt(e,t,n)),members:e.members.map(e=>({...e,pieces:e.pieces.flatMap(e=>Yt(e,t,n))}))}))},Zt=(e,t)=>{let[n,r]=e?.placements??[],[i,a]=t.placements;if(!e||!n||!i||r||a||e.scale!==t.scale||e.pixels.width!==t.pixels.width||e.pixels.height!==t.pixels.height)return null;let o=n.texel.x===i.texel.x&&n.texel.y===i.texel.y&&n.texel.width===i.texel.width&&n.texel.height===i.texel.height,s=n.page.x===i.page.x&&n.page.width===i.page.width&&n.page.height===i.page.height;if(!o||!s)return null;let c=i.texel.height/i.page.height,l=(i.page.y-n.page.y)*c,u=Math.round(l);if(Math.abs(l-u)>1e-6||u===0||Math.abs(u)>=i.texel.height)return null;let d=Math.abs(u)/c,f=u>0?i.page.y+i.page.height-d:i.page.y;return{rows:u,exposed:{x:i.page.x,y:f,width:i.page.width,height:d}}},Qt={x:0,y:0,width:1,height:1},$t=({texel:e,uv:t},n,r)=>{let i=z(t,n);if(!i)return null;let a=Math.floor(e.x+(i.x-t.x)/t.width*e.width),o=Math.floor(e.y+(i.y-t.y)/t.height*e.height),s=Math.ceil(e.x+(i.x+i.width-t.x)/t.width*e.width),c=Math.ceil(e.y+(i.y+i.height-t.y)/t.height*e.height),l=Math.ceil(e.width/(t.width*r.width)*1),u=Math.ceil(e.height/(t.height*r.height)*1);return z(V({x:a,y:o,width:s-a,height:c-o},l,u),e)},en=(e,{size:t,offset:n,sheet:r})=>$t(e,{x:n.x/r.width,y:n.y/r.height,width:t.width/r.width,height:t.height/r.height},r),tn=(e,t)=>t?t.flatMap(t=>z(e,t)??[]):[e],nn=(e,t,n)=>n===null?[]:n.reduce((e,t)=>e.flatMap(e=>H(e,t)),tn(e,t)),rn=(e,t)=>t!==void 0&&e.x===t.x&&e.y===t.y&&e.width===t.width&&e.height===t.height,an=(e,t)=>e===t||e!==null&&t!==null&&e.length===t.length&&e.every((e,n)=>rn(e,t[n])),on=({x:e,y:t,width:n,height:r})=>({x:e,y:1-t,width:n,height:-r}),sn=({place:{x:e,y:t,width:n,height:r}})=>e===0&&t===0&&n===1&&r===1,cn=(e,t)=>({x:t.x+e.x*t.width,y:t.y+e.y*t.height,width:e.width*t.width,height:e.height*t.height}),ln=(e,t,n)=>({texture:e,size:t,isOwned:!0,source:n}),un=({context:e,texture:t,size:n,resume:r,damaged:i},a,o)=>{let s=(t,n)=>{let r=e.createShader(t);if(!r)throw Error(`The live composite shader could not be created`);if(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw Error(String(e.getShaderInfoLog(r)));return r},c=e.createProgram();if(e.attachShader(c,s(e.VERTEX_SHADER,`#version 300 es
in vec2 corner;
uniform vec4 target;
uniform vec4 source;
out vec2 uv;
void main() {
  vec2 unit = corner * 0.5 + 0.5;
  gl_Position = vec4(mix(target.xy, target.zw, unit), 0.0, 1.0);
  uv = mix(source.xy, source.zw, unit);
}`)),e.attachShader(c,s(e.FRAGMENT_SHADER,`#version 300 es
precision mediump float;
in vec2 uv;
uniform sampler2D image;
uniform float alpha;
out vec4 color;
void main() {
  color = texture(image, uv) * alpha;
}`)),e.linkProgram(c),!e.getProgramParameter(c,e.LINK_STATUS))throw Error(String(e.getProgramInfoLog(c)));let l=e.getUniformLocation(c,`target`),u=e.getUniformLocation(c,`source`),d=e.getUniformLocation(c,`image`),f=e.getUniformLocation(c,`alpha`),p=e.createVertexArray();e.bindVertexArray(p),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW);let m=e.getAttribLocation(c,`corner`);e.enableVertexAttribArray(m),e.vertexAttribPointer(m,2,e.FLOAT,!1,0,0),e.bindVertexArray(null);let h=e.createFramebuffer(),g={generation:-1,clusters:[],memberTextures:/* @__PURE__ */ new Map,memberOf:/* @__PURE__ */ new Map,scratches:[],lit:[],isCovered:!1},_=()=>{let t=e.createTexture();return e.activeTexture(e.TEXTURE0+a),e.bindTexture(e.TEXTURE_2D,t),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),t},v=()=>{e.bindFramebuffer(e.FRAMEBUFFER,h),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,t,0)},y=()=>{g.clusters.forEach(({backgrounds:t})=>t.forEach(({texture:t})=>e.deleteTexture(t))),g.clusters=[],g.memberOf.clear()},b=()=>{g.scratches.forEach(({texture:t})=>e.deleteTexture(t)),g.scratches=[]},x=()=>{y(),b(),g.memberTextures.forEach(({texture:t,isOwned:n})=>n?e.deleteTexture(t):void 0),g.memberTextures.clear()},S=({members:e})=>e.some(e=>g.memberTextures.has(e.source)),C=t=>{v(),g.clusters=t.map(t=>{let n=t.pieces.map(t=>{let n=_();return e.copyTexImage2D(e.TEXTURE_2D,0,e.RGBA,t.x,t.y,t.width,t.height,0),{piece:t,texture:n}}),r=ue(o);return S(t)&&t.pieces.forEach(r.add),{cluster:t,backgrounds:n,dirty:r}}),g.clusters.forEach(e=>e.cluster.members.forEach(t=>g.memberOf.set(t.source,e))),r()},w=({generation:t,clusters:n})=>{g.isCovered&&P(),y(),b();let r=new Set(n.flatMap(e=>e.members.map(e=>e.source)));return g.memberTextures.forEach(({texture:t,isOwned:n},i)=>{r.has(i)||(n&&e.deleteTexture(t),g.memberTextures.delete(i))}),g.generation=t,C(n),[...g.memberTextures.keys()]},T=t=>{v(),e.activeTexture(e.TEXTURE0+a);for(let n of g.clusters){let r=S(n.cluster);for(let{piece:i,texture:a}of n.backgrounds)for(let o of t){let t=z(i,o);t&&(e.bindTexture(e.TEXTURE_2D,a),e.copyTexSubImage2D(e.TEXTURE_2D,0,t.x-i.x,t.y-i.y,t.x,t.y,t.width,t.height),r&&n.dirty.add(t))}}r()},ee=(t,{width:n,height:r})=>{e.activeTexture(e.TEXTURE0+a),e.bindTexture(e.TEXTURE_2D,t),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,n,r,0,e.RGBA,e.UNSIGNED_BYTE,null)},te=(e,t,n,r)=>{let i=g.memberTextures.get(e);if(i?.isOwned&&i.size.width===t.width&&i.size.height===t.height)return i.source=r,{texture:i.texture,fresh:!1};let a=i?.isOwned?i.texture:_();return n&&ee(a,t),g.memberTextures.set(e,ln(a,t,r)),{texture:a,fresh:!0}},E=(t,n,{x:r,y:i},o,s)=>{e.activeTexture(e.TEXTURE0+a),e.bindTexture(e.TEXTURE_2D,t),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0);let c=At(n);s||r===0&&i===0&&c.width===o.width&&c.height===o.height?e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,n):e.texSubImage2D(e.TEXTURE_2D,0,r,i,e.RGBA,e.UNSIGNED_BYTE,n),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1)},D=(t,n)=>{let r=At(n),i=g.scratches[t],o=i!==void 0&&i.size.width===r.width&&i.size.height===r.height,s=i?.texture??_();e.activeTexture(e.TEXTURE0+a),e.bindTexture(e.TEXTURE_2D,s),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),o?e.texSubImage2D(e.TEXTURE_2D,0,0,0,e.RGBA,e.UNSIGNED_BYTE,n):e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,n),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),g.scratches[t]=ln(s,r,void 0)},ne=(t,n,{size:r,offset:i})=>{e.bindFramebuffer(e.FRAMEBUFFER,h),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,t,0),e.viewport(i.x,i.y,r.width,r.height),e.enable(e.SCISSOR_TEST),e.scissor(i.x,i.y,r.width,r.height),e.clearColor(0,0,0,0),e.clear(e.COLOR_BUFFER_BIT),e.disable(e.SCISSOR_TEST),e.useProgram(c),e.bindVertexArray(p),e.uniform1i(d,a),e.uniform1f(f,1),e.enable(e.BLEND),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),n.forEach((t,n)=>{D(n,t.bitmap);let r=t.place.x*2-1,i=t.place.y*2-1,a=t.source??Qt;e.uniform4f(l,r,i,r+t.place.width*2,i+t.place.height*2),e.uniform4f(u,a.x,a.y,a.x+a.width,a.y+a.height),e.drawArrays(e.TRIANGLE_STRIP,0,4)}),e.bindVertexArray(null)},O=(e,t,n)=>{let i=g.memberOf.get(e);if(!i)return!1;let[a]=t,o=t.length===1&&a!==void 0&&sn(a),s=o&&n.offset.x===0&&n.offset.y===0&&(a.source!==void 0||At(a.bitmap).width===n.sheet.width&&At(a.bitmap).height===n.sheet.height),c=s?At(a.bitmap):n.sheet,{texture:l,fresh:u}=te(e,c,!s,s?a.source:void 0);o&&(s||a.source===void 0)?E(l,a.bitmap,n.offset,c,s):ne(l,t,n);for(let t of i.cluster.members.find(t=>t.source===e)?.pieces??[]){let e=u||s?t.texel:en(t,n);e&&i.dirty.add(e)}return r(),!0},k=(t,r,i)=>{e.bindTexture(e.TEXTURE_2D,t);let a=r.x/n.width*2-1,o=r.y/n.height*2-1,s=(r.x+r.width)/n.width*2-1,c=(r.y+r.height)/n.height*2-1;e.uniform4f(l,a,o,s,c),e.uniform4f(u,i.x,i.y,i.x+i.width,i.y+i.height),e.drawArrays(e.TRIANGLE_STRIP,0,4)},re=()=>{let t=g.clusters.filter(e=>!e.dirty.isClean());if(t.length!==0){v(),e.viewport(0,0,n.width,n.height),e.useProgram(c),e.bindVertexArray(p),e.activeTexture(e.TEXTURE0+a),e.uniform1i(d,a),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),e.enable(e.SCISSOR_TEST);for(let n of t)for(let t of le(n.dirty.take())){e.scissor(t.x,t.y,t.width,t.height),e.disable(e.BLEND),e.uniform1f(f,1),n.backgrounds.forEach(({piece:e,texture:t})=>k(t,e,Qt)),e.enable(e.BLEND);for(let t of n.cluster.members){let n=g.memberTextures.get(t.source);n&&(e.uniform1f(f,t.alpha),t.pieces.forEach(({texel:e,uv:t})=>k(n.texture,e,n.isOwned?n.source?cn(t,n.source):t:on(t))))}i(t)}e.disable(e.SCISSOR_TEST),e.bindVertexArray(null),g.isCovered=!0,r()}},A=(e,t)=>e.cluster.members.find(e=>e.source===t)?.pieces??[],j=(t,n,r,i=null)=>{let a=g.memberOf.get(t);if(!a)return!1;let o=g.memberTextures.get(t),s=!o||o.isOwned||o.texture!==n||o.size.width!==r.width||o.size.height!==r.height;o?.isOwned&&e.deleteTexture(o.texture),g.memberTextures.set(t,{texture:n,size:r,isOwned:!1,source:void 0});for(let e of A(a,t)){let t=s||i===null?e.texel:$t(e,i,r);t&&tn(t,g.lit).forEach(a.dirty.add)}return!0},M=e=>{let t=g.lit;an(t,e)||(g.lit=e,g.memberTextures.forEach(({isOwned:n},r)=>{let i=g.memberOf.get(r);if(!n&&i)for(let{texel:n}of A(i,r))nn(n,e,t).forEach(i.dirty.add)}))},N=e=>{let t=g.memberOf.get(e);g.memberTextures.get(e)?.isOwned===!1&&(g.memberTextures.delete(e),t&&A(t,e).forEach(({texel:e})=>t.dirty.add(e)))},ie=(e,t,n=null)=>{let r=g.memberOf.get(e),i=g.memberTextures.get(e);return!r||!i?!1:A(r,e).some(e=>{let r=n===null?e.texel:$t(e,n,i.size);return r!==null&&tn(r,t).length>0})},P=()=>{g.isCovered=!1,g.clusters.length!==0&&(v(),e.viewport(0,0,n.width,n.height),e.useProgram(c),e.bindVertexArray(p),e.activeTexture(e.TEXTURE0+a),e.uniform1i(d,a),e.uniform1f(f,1),e.disable(e.SCISSOR_TEST),e.disable(e.BLEND),g.clusters.forEach(({backgrounds:e})=>e.forEach(({piece:e,texture:t})=>k(t,e,Qt))),e.bindVertexArray(null))};return{arrange:w,rebase:T,show:O,adopt:j,relight:M,forget:N,isLit:ie,flush:re,uncover:()=>{g.clusters.length!==0&&(P(),g.lit=[])},repainted:()=>{g.isCovered=!1},generation:()=>g.generation,dispose:()=>{x(),e.deleteFramebuffer(h),e.deleteProgram(c)}}},dn={boot:`contents-boot`,mount:`contents-mount`,staged:`contents-staged`,fontsReady:`contents-fonts-ready`,workerEvaluated:`glass-worker-evaluated`,workerWarmed:`glass-worker-warmed`,workerStarted:`glass-worker-started`,appear:`contents-appear`,firstVisible:`glass-first-visible`},fn=/* @__PURE__ */ new Set,pn=()=>performance.timeOrigin+performance.now(),mn=e=>!fn.has(e)&&(fn.add(e),!0),{names:hn}=G,gn=e=>e instanceof Error?`${e.name}: ${e.message}`:String(e),_n=()=>{addEventListener(`error`,e=>J.mark(hn.error,0,`${e.message} at ${e.filename}:${e.lineno}`)),addEventListener(`unhandledrejection`,e=>J.mark(hn.rejection,0,gn(e.reason)))},vn=e=>{let t=e.getExtension(`WEBGL_debug_renderer_info`),n=t?e.getParameter(t.UNMASKED_RENDERER_WEBGL):e.getParameter(e.RENDERER),r=e.getContextAttributes();return`${e.drawingBufferWidth}x${e.drawingBufferHeight} ${String(n)}${r?.desynchronized?` desynchronized`:``}`},yn=(e,t)=>{e.addEventListener(`webglcontextlost`,()=>t(G.names.contextLost)),e.addEventListener(`webglcontextrestored`,()=>t(G.names.contextRestored))},bn=({axes:[e,t,n,r],lift:i,centre:a,focus:o},s,c)=>{let l=s.x-o.x,u=s.y-o.y;return{x:a.x+e*l+n*u,y:a.y+t*l+r*u-c*i}},xn=[{x:-1,y:-1},{x:1,y:-1},{x:1,y:1},{x:-1,y:1}],Sn=(e,t)=>{let n=Math.max(0,Math.min(t,e.width/2,e.height/2)),r={x:e.width/2-n+n*Math.SQRT1_2,y:e.height/2-n+n*Math.SQRT1_2},i={x:e.x+e.width/2,y:e.y+e.height/2};return xn.map(e=>({x:i.x+e.x*r.x,y:i.y+e.y*r.y}))},Cn=(e,t,n)=>{let r=Math.round(Math.min(e.y,t.y));return{x:Math.round(e.x-n/2),y:r,width:n,height:Math.round(Math.max(e.y,t.y))-r}},wn=e=>{let t=e.map(e=>e.x),n=e.map(e=>e.y),r=Math.min(...t),i=Math.min(...n);return{x:r,y:i,width:Math.max(...t)-r,height:Math.max(...n)-i}},Tn=(e,t)=>{if(!e)return t;let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},En=(e,{x:t,y:n,width:r,height:i},a)=>wn([{x:t,y:n},{x:t+r,y:n},{x:t,y:n+i},{x:t+r,y:n+i}].map(t=>bn(e,t,a))),Dn=(e,t,n)=>({x:e.x+t.x/n.width*e.width,y:e.y+t.y/n.height*e.height,width:t.width/n.width*e.width,height:t.height/n.height*e.height}),On=({x:e,y:t,width:n,height:r},i,a)=>{let o=Math.max(0,Math.floor(e-i)),s=Math.max(0,Math.floor(t-i)),c=Math.min(a.width,Math.ceil(e+n+i)),l=Math.min(a.height,Math.ceil(t+r+i));return c>o&&l>s?{x:o,y:s,width:c-o,height:l-s}:null},kn=({area:e,lens:t})=>{let n=t?Math.max(0,(t.edgeScale-1)*t.bezel):0;return n>0?{x:e.x-n,y:e.y-n,width:e.width+n*2,height:e.height+n*2}:e},An=({camera:e,canvas:t,layers:n,visible:r,changed:i,margin:a})=>{let o=n.flatMap(e=>{if(e.source.kind!==`echo`)return[];let n=m(e.area,r),a=n&&m(Dn(e.area,i,t),n);return a?[{area:a,whole:e.area,elevation:e.elevation}]:[]});if(o.length===0)return null;let s=n.filter(e=>e.source.kind===`stack`&&o.some(({area:t})=>m(kn(e),t))),c=[...o.map(({area:t,elevation:n})=>En(e,t,n)),...s.map(t=>En(e,t.area,t.elevation))].reduce(Tn,null);return c&&On(c,a,t)},jn=(e,t)=>{let n=[],r=[],i=/* @__PURE__ */ new Set,a={framebuffer:e.createFramebuffer(),colour:e.createRenderbuffer(),size:{width:0,height:0}},o=()=>{let t={buffer:e.createBuffer(),bytes:0,pixels:/* @__PURE__ */ new Uint8ClampedArray};return r.push(t),t},s=t=>{let r=n.pop()??o();return r.bytes<t&&(e.bindBuffer(e.PIXEL_PACK_BUFFER,r.buffer),e.bufferData(e.PIXEL_PACK_BUFFER,t,e.STREAM_READ),r.bytes=t,r.pixels=new Uint8ClampedArray(t)),r},c=({width:t,height:n})=>{e.bindFramebuffer(e.DRAW_FRAMEBUFFER,a.framebuffer),a.size.width>=t&&a.size.height>=n||(a.size={width:Math.max(a.size.width,t),height:Math.max(a.size.height,n)},e.bindRenderbuffer(e.RENDERBUFFER,a.colour),e.renderbufferStorage(e.RENDERBUFFER,e.RGBA8,a.size.width,a.size.height),e.framebufferRenderbuffer(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.RENDERBUFFER,a.colour),e.bindRenderbuffer(e.RENDERBUFFER,null))},l=(t,r)=>{let i=t.pixels.subarray(0,r.width*r.height*4);e.bindBuffer(e.PIXEL_PACK_BUFFER,t.buffer),e.getBufferSubData(e.PIXEL_PACK_BUFFER,0,i),e.bindBuffer(e.PIXEL_PACK_BUFFER,null);let a=createImageBitmap(new ImageData(i,r.width,r.height)),o=()=>n.push(t);return a.then(o,o),a};return{read:({crop:n,size:r})=>{let o={width:e.drawingBufferWidth,height:e.drawingBufferHeight};if(o.width===0||o.height===0||r.width<=0||r.height<=0)return null;let u=Lt(n,o),d=Math.max(0,Math.min(o.width-1,u.x)),f=Math.max(0,Math.min(o.height-1,u.y)),p=Math.min(o.width-d,u.width),m=Math.min(o.height-f,u.height),h=s(r.width*r.height*4),g=o.height-f-m;return e.bindFramebuffer(e.READ_FRAMEBUFFER,null),c(r),e.blitFramebuffer(d,g,d+p,g+m,0,r.height,r.width,0,e.COLOR_BUFFER_BIT,e.LINEAR),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),e.bindFramebuffer(e.READ_FRAMEBUFFER,a.framebuffer),e.bindBuffer(e.PIXEL_PACK_BUFFER,h.buffer),e.readPixels(0,0,r.width,r.height,e.RGBA,e.UNSIGNED_BYTE,0),e.bindBuffer(e.PIXEL_PACK_BUFFER,null),e.bindFramebuffer(e.READ_FRAMEBUFFER,null),Bt(()=>new Promise((e,n)=>{i.add(n),t.fence(()=>{i.delete(n),l(h,r).then(e,n)})}))},dispose:()=>{i.forEach(e=>e(/* @__PURE__ */ Error(`The snapshot frame readback was disposed`))),i.clear(),r.splice(0).forEach(({buffer:t})=>e.deleteBuffer(t)),e.deleteFramebuffer(a.framebuffer),e.deleteRenderbuffer(a.colour),n.length=0}}},Mn=(e,t)=>{if(!e)return t;let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},Nn=(e,{x:t,y:n})=>({...e,x:e.x+t,y:e.y+n}),Pn=(e,t,n)=>{let r=En(e,n.area,n.elevation),i=n.dropLine[3]>0?Mn(r,En(e,n.area,0)):r;return n.hasShadow?Mn(i,Nn(r,t.shadow.offset)):i},Fn=({x:e,y:t,width:n,height:r},i,a)=>{let o=Math.max(0,Math.floor(e-i)),s=Math.max(0,Math.floor(t-i)),c=Math.min(a.width,Math.ceil(e+n+i)),l=Math.min(a.height,Math.ceil(t+r+i));return c>o&&l>s?{x:o,y:s,width:c-o,height:l-s}:null},In=({camera:e,canvas:t,scene:n,visible:r})=>{let i=n.layers.reduce((t,i)=>{let a=m(i.area,r);return a?Mn(t,Pn(e,n,{...i,area:a})):t},null);return i&&Fn(i,n.outlineWidth+n.dropLineWidth+2,t)},Ln=(e,t)=>Mn(e,t),Rn=({camera:e,canvas:t,scene:n,visible:r,before:i})=>{let a=[...i,...n.glass].map(t=>Pn(e,n,t)).reduce(Mn,null),o=n.echoMargin+n.outlineWidth+n.dropLineWidth,s=a&&Fn(a,o,t);if(!s)return null;let c={changed:s,damage:s,levels:n.echoLevels};for(;c.levels>0;){let i=An({camera:e,canvas:t,layers:n.layers,visible:r,changed:c.changed,margin:n.echoMargin});if(!i)break;c.damage=Mn(c.damage,i),c.changed=i,--c.levels}return c.damage},zn=({x:e,y:t,width:n,height:r},i)=>({x:e/i.width,y:t/i.height,width:n/i.width,height:r/i.height}),Bn=[`depth`,`area`,`bounds`,`extent`,`lens`,`focus`,`axes`,`centre`,`canvas`,`image`,`window`,`ground`,`line`,`fill`,`tint`,`lineWidth`,`radius`,`inked`,`flipped`],Vn=[`canvas`,`tint`,`reach`],Hn={x:0,y:0,width:1,height:1},Un=({placements:e})=>{if(e.length===0)return null;let t=Math.min(...e.map(({page:e})=>e.x)),n=Math.min(...e.map(({page:e})=>e.y)),r=Math.max(...e.map(({page:e})=>e.x+e.width)),i=Math.max(...e.map(({page:e})=>e.y+e.height));return{x:t,y:n,width:r-t,height:i-n}},Wn=(e,t)=>{if(!e)return t;let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},Gn=(e,t,n,r,i)=>{let a=En(e,n,r.elevation),o=Math.ceil(t.outlineWidth)+2,s={x:a.x-o,y:a.y-o,width:a.width+o*2,height:a.height+o*2};if(m(s,i))return!0;if(!r.hasShadow)return!1;let c={x:s.x+t.shadow.offset.x,y:s.y+t.shadow.offset.y,width:s.width,height:s.height};return m(c,i)!==null},Kn=e=>{let{imageUnit:t}=e,n=[0,0,0,0],i={surface:null,painted:/* @__PURE__ */ new Map,live:/* @__PURE__ */ new Map,drawn:/* @__PURE__ */ new Map,echo:null,staged:null,scene:null,view:null,refracted:null,samples:0,fences:null,readback:null,presentedGlass:[],isWholeDamaged:!0,clip:null,fenceSpec:null,scheduled:!1,isStale:!1,isShown:!0,waiting:null},{emit:a}=e,o=e=>{i.staged=e,i.scene={...e,layers:[...e.layers,...e.glass]}},s=([e,t,n,r])=>[e*r,t*r,n*r,r],c=(e,t,n)=>{let r=e.createShader(t);if(!r)throw Error(`The snapshot sheet shader could not be created`);if(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw Error(String(e.getShaderInfoLog(r)));return r},l=(e,t,n,r)=>{let i=e.createProgram();if(e.attachShader(i,c(e,e.VERTEX_SHADER,t)),e.attachShader(i,c(e,e.FRAGMENT_SHADER,n)),e.linkProgram(i),!e.getProgramParameter(i,e.LINK_STATUS))throw Error(String(e.getProgramInfoLog(i)));let a=Object.fromEntries(r.map(t=>[t,e.getUniformLocation(i,t)]));return{program:i,vertices:e.createVertexArray(),uniforms:a}},u=(e,{program:t,vertices:n},r,i,a)=>{let o=e.createBuffer();e.bindVertexArray(n),e.bindBuffer(e.ARRAY_BUFFER,o),i&&e.bufferData(e.ARRAY_BUFFER,i,e.STATIC_DRAW);let s=e.getAttribLocation(t,r);return e.enableVertexAttribArray(s),e.vertexAttribPointer(s,a,e.FLOAT,!1,0,0),e.bindVertexArray(null),o},d=(e,t)=>({framebuffer:e.createFramebuffer(),colour:e.createRenderbuffer(),depth:e.createRenderbuffer(),samples:Math.min(t,e.getParameter(e.MAX_SAMPLES)),size:{width:0,height:0}}),f=({stage:e})=>e.samples===0,p=e=>f(e)?e.target:e.stage.framebuffer,h=e=>{let{gl:t,size:n,stage:r}=e;t.bindFramebuffer(t.FRAMEBUFFER,p(e)),f(e)||(r.size.width!==n.width||r.size.height!==n.height)&&(t.bindRenderbuffer(t.RENDERBUFFER,r.colour),t.renderbufferStorageMultisample(t.RENDERBUFFER,r.samples,t.RGB8,n.width,n.height),t.framebufferRenderbuffer(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.RENDERBUFFER,r.colour),t.bindRenderbuffer(t.RENDERBUFFER,r.depth),t.renderbufferStorageMultisample(t.RENDERBUFFER,r.samples,t.DEPTH_COMPONENT24,n.width,n.height),t.framebufferRenderbuffer(t.FRAMEBUFFER,t.DEPTH_ATTACHMENT,t.RENDERBUFFER,r.depth),r.size={width:n.width,height:n.height})},g=(e,t=null)=>{let{gl:n,size:r,stage:i,target:a}=e;if(f(e))return n.invalidateFramebuffer(n.FRAMEBUFFER,[a===null?n.DEPTH:n.DEPTH_ATTACHMENT]),n.bindFramebuffer(n.FRAMEBUFFER,a);let{x:o,y:s,width:c,height:l}=t?P(r,t):{x:0,y:0,width:r.width,height:r.height};n.bindFramebuffer(n.READ_FRAMEBUFFER,i.framebuffer),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,a),n.blitFramebuffer(o,s,o+c,s+l,o,s,o+c,s+l,n.COLOR_BUFFER_BIT,n.NEAREST),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[n.COLOR_ATTACHMENT0,n.DEPTH_ATTACHMENT]),n.bindFramebuffer(n.FRAMEBUFFER,a)},_=e=>{let t=e.getExtension(`EXT_texture_filter_anisotropic`);return t?{extension:t,most:e.getParameter(t.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}:null},v=(t,n)=>{let r=e.open(t,n===0),{gl:i}=r,a=l(i,`#version 300 es
in vec2 corner;
uniform vec4 area;
uniform vec2 focus;
uniform mat2 axes;
uniform vec2 centre;
uniform vec2 canvas;
uniform vec3 depth;
out vec2 local;
void main() {
  local = corner * area.zw;
  vec2 offset = axes * (area.xy + local - focus);
  vec2 pixel = centre + offset;
  float nearness = offset.y * depth.x + depth.y;
  gl_Position = vec4(pixel.x / canvas.x * 2.0 - 1.0, 1.0 - pixel.y / canvas.y * 2.0, clamp(-nearness / depth.z, -1.0, 1.0), 1.0);
}`,`#version 300 es
precision highp float;
in vec2 local;
uniform sampler2D image;
uniform vec4 area;
uniform vec4 bounds;
uniform vec4 extent;
uniform vec4 lens;
uniform vec4 window;
uniform vec4 ground;
uniform vec4 line;
uniform vec4 fill;
uniform vec4 tint;
uniform float lineWidth;
uniform float radius;
uniform float inked;
uniform float flipped;
out vec4 color;

float roundedBox(vec2 point, vec2 extent, float corner) {
  vec2 reach = abs(point) - extent + corner;
  return length(max(reach, 0.0)) + min(max(reach.x, reach.y), 0.0) - corner;
}

vec2 edgeNormal(vec2 point, vec2 spine, vec2 reach) {
  if (length(spine) > 0.0001) return normalize(spine) * sign(point + vec2(0.00001));
  if (reach.x > reach.y) return vec2(sign(point.x + 0.00001), 0.0);
  return vec2(0.0, sign(point.y + 0.00001));
}

void main() {
  vec2 pagePoint = area.xy + local;
  vec2 point = pagePoint - bounds.xy - bounds.zw * 0.5;
  float corner = min(radius, min(bounds.z, bounds.w) * 0.5);
  float reach = roundedBox(point, bounds.zw * 0.5, corner);
  vec2 sampled = pagePoint;
  if (lens.x > 0.0) {
    vec2 cornerReach = abs(point) - (bounds.zw * 0.5 - corner);
    float band = clamp(lens.x, 1.0, max(corner, 1.0));
    float curve = pow(1.0 - clamp(max(-reach, 0.0) / band, 0.0, 1.0), lens.z);
    sampled += edgeNormal(point, max(cornerReach, 0.0), cornerReach) * band * (lens.y - 1.0) * curve;
  }
  vec2 upright = (sampled - window.xy) / window.zw;
  vec2 uv = vec2(upright.x, mix(upright.y, 1.0 - upright.y, flipped));
  bool within = sampled.x >= extent.x && sampled.y >= extent.y && sampled.x <= extent.x + extent.z && sampled.y <= extent.y + extent.w;
  bool inside = inked > 0.0 && within && uv.x >= 0.0 && uv.y >= 0.0 && uv.x <= 1.0 && uv.y <= 1.0;
  vec4 ink = inside ? texture(image, uv, lens.w) * inked : vec4(0.0);
  vec4 plain = within ? ink + ground * (1.0 - ink.a) : vec4(0.0);
  vec4 page = tint + plain * (1.0 - tint.a);
  float edge = -reach / max(length(vec2(dFdx(reach), dFdy(reach))), 1e-6);
  if (edge + 0.5 <= 0.0) discard;
  float outlined = 1.0 - smoothstep(lineWidth - 0.5, lineWidth + 0.5, edge);
  vec4 sheet = mix(page, line, outlined * line.a);
  color = (fill.a > 0.0 ? fill : sheet) * clamp(edge + 0.5, 0.0, 1.0);
}`,Bn);u(i,a,`corner`,new Float32Array([0,0,1,0,0,1,1,1]),2);let o=l(i,`#version 300 es
in vec3 pixel;
uniform vec2 canvas;
uniform float reach;
void main() {
  gl_Position = vec4(pixel.x / canvas.x * 2.0 - 1.0, 1.0 - pixel.y / canvas.y * 2.0, clamp(-pixel.z / reach, -1.0, 1.0), 1.0);
}`,`#version 300 es
precision mediump float;
uniform vec4 tint;
out vec4 color;
void main() {
  color = tint;
}`,Vn);return{...r,sheets:a,lines:{...o,buffer:u(i,o,`pixel`,null,3)},anisotropic:_(i),stage:d(i,n),mipBuffers:{read:i.createFramebuffer(),draw:i.createFramebuffer()}}},y=({gl:e})=>{let n=e.createTexture();return e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),n},b=e=>({texture:y(e),size:{width:0,height:0},snapshot:null,window:null,ground:n,isMipped:!1,dirtyMip:null}),x=(e,t)=>{let n=i.painted.get(t);if(n)return n;let r=b(e);return i.painted.set(t,r),r},S=({gl:e},n,r)=>{let{texture:i,size:a}=n;(r.width!==a.width||r.height!==a.height)&&(e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,i),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,r.width,r.height,0,e.RGBA,e.UNSIGNED_BYTE,null),a.width=r.width,a.height=r.height,n.isMipped=!1,n.dirtyMip=null)},C=({gl:e,mipBuffers:t},n,r,i,a,o)=>{o&&e.disable(e.SCISSOR_TEST);let s=r.width,c=r.height,l=Math.max(0,Math.floor(i.x)-1),u=Math.max(0,Math.floor(i.y)-1),d=Math.min(s,Math.ceil(i.x+i.width)+1),f=Math.min(c,Math.ceil(i.y+i.height)+1),p=1;for(;s>1||c>1;){let r=Math.max(1,s>>1),i=Math.max(1,c>>1),a=Math.max(0,Math.floor(l/2)),o=Math.max(0,Math.floor(u/2)),m=Math.min(r,Math.max(a+1,Math.ceil(d/2))),h=Math.min(i,Math.max(o+1,Math.ceil(f/2))),g=a*2,_=o*2,v=Math.min(s,m*2),y=Math.min(c,h*2);e.bindFramebuffer(e.READ_FRAMEBUFFER,t.read),e.framebufferTexture2D(e.READ_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,n,p-1),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,t.draw),e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,n,p),e.blitFramebuffer(g,_,v,y,a,o,m,h,e.COLOR_BUFFER_BIT,e.LINEAR),s=r,c=i,l=a,u=o,d=m,f=h,p+=1}e.bindFramebuffer(e.READ_FRAMEBUFFER,t.read),e.framebufferTexture2D(e.READ_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,null,0),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,t.draw),e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,null,0),e.bindFramebuffer(e.FRAMEBUFFER,a),o&&e.enable(e.SCISSOR_TEST)},w=(e,n,r,i)=>{let{gl:a,anisotropic:o}=e;n.isMipped&&n.dirtyMip&&n.size&&(C(e,n.texture,n.size,n.dirtyMip,p(e),i),n.dirtyMip=null),a.activeTexture(a.TEXTURE0+t),a.bindTexture(a.TEXTURE_2D,n.texture),n.isMipped||(o&&a.texParameterf(a.TEXTURE_2D,o.extension.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(r,o.most)),a.generateMipmap(a.TEXTURE_2D),n.isMipped=!0,n.dirtyMip=null)},T=(e,{source:t,area:n,alpha:r},a,o)=>{if(t.kind===`tint`||t.kind===`stack`)return{page:n,alpha:0,isFlipped:!1};if(t.kind===`echo`)return i.echo?.isFilled?(w(e,i.echo,a,o),{page:n,alpha:r,isFlipped:!0}):null;if(t.kind===`image`){let s=i.drawn.get(t.name);return s?(w(e,s,a,o),{page:n,alpha:r,isFlipped:!1}):null}if(t.kind===`live`){let s=i.live.get(t.id);if(!s?.isFilled)return{page:n,alpha:0,isFlipped:!1};w(e,s,a,o);let c={x:n.x+s.place.x*n.width,y:n.y+s.place.y*n.height,width:s.place.width*n.width,height:s.place.height*n.height};return{page:{x:c.x-s.source.x/s.source.width*c.width,y:c.y-s.source.y/s.source.height*c.height,width:c.width/s.source.width,height:c.height/s.source.height},alpha:r,isFlipped:!1}}let s=i.painted.get(t.name),[c]=s?.window?.placements??[];return!s||!c?null:(w(e,s,a,o),{page:c.page,alpha:r,isFlipped:!1})},ee=({x:e,y:t,width:n,height:r},i)=>i.x>=e&&i.y>=t&&i.x<=e+n&&i.y<=t+r,te=(e,t,n,r)=>(bn(t,n,0).y-t.centre.y)*e.depthSlope+r*t.lift/e.depthSlope,E=({x:e,y:t,width:n,height:r},i,a)=>[e,t,i,e+n,t,i,e,t+r,a,e,t+r,a,e+n,t,i,e+n,t+r,a],D=(e,t,n)=>{let r=/* @__PURE__ */ new Map;for(let{area:i,radius:a,elevation:o,dropLine:s}of e.layers){if(s[3]<=0||o<=0)continue;let c=r.get(s)??{tint:s,vertices:[]};r.set(s,c);for(let r of Sn(i,a).filter(e=>ee(n,e))){let n=Cn(bn(t,r,o),bn(t,r,0),e.dropLineWidth);c.vertices.push(...E(n,te(e,t,r,o),te(e,t,r,0)))}}return[...r.values()]},ne=({gl:e,lines:t},n,r,i)=>{let a=D(n,r,i),o=a.reduce((e,t)=>e+t.vertices.length,0);if(o===0)return[];let s=new Float32Array(o),c=[],l=0;for(let{tint:e,vertices:t}of a)t.length!==0&&(s.set(t,l),c.push({tint:e,start:l/3,count:t.length/3}),l+=t.length);return e.bindBuffer(e.ARRAY_BUFFER,t.buffer),e.bufferData(e.ARRAY_BUFFER,s,e.DYNAMIC_DRAW),c},O=({gl:e,lines:t,size:n},r,i)=>{if(i.length!==0){e.depthFunc(e.LEQUAL),e.depthMask(!1),e.useProgram(t.program),e.bindVertexArray(t.vertices),e.uniform2f(t.uniforms.canvas,n.width,n.height),e.uniform1f(t.uniforms.reach,r.depthReach);for(let{tint:n,start:r,count:a}of i)e.uniform4f(t.uniforms.tint,...s(n)),e.drawArrays(e.TRIANGLES,r,a);e.depthMask(!0),e.depthFunc(e.ALWAYS)}},k=({gl:e,sheets:t},{centre:n},r,i,a,o)=>{e.depthMask(o),e.uniform2f(t.uniforms.centre,n.x+i.x,n.y+i.y-r),e.uniform4f(t.uniforms.fill,...s(a)),e.drawArrays(e.TRIANGLE_STRIP,0,4)},re=(e,n,r)=>{let{gl:i,sheets:a}=e,{uniforms:o}=a;i.useProgram(a.program),i.bindVertexArray(a.vertices),i.uniform1i(o.image,t),i.uniform2f(o.canvas,e.size.width,e.size.height),i.uniform2f(o.focus,r.focus.x,r.focus.y),i.uniformMatrix2fv(o.axes,!1,r.axes),i.uniform1f(o.lineWidth,n.outlineWidth)},A=(e,t,r,{image:i,shown:a,bounds:o,extent:c,lens:l,radius:u,elevation:d,fill:f,outline:p,tint:m,hasShadow:h})=>{let{gl:g,sheets:_}=e,{uniforms:v}=_;g.uniform1f(v.radius,u),g.uniform1f(v.inked,i.alpha),g.uniform1f(v.flipped,+!!i.isFlipped),g.uniform4f(v.window,i.page.x,i.page.y,i.page.width,i.page.height),g.uniform4f(v.area,a.x,a.y,a.width,a.height),g.uniform4f(v.bounds,o.x,o.y,o.width,o.height),g.uniform4f(v.extent,c.x,c.y,c.width,c.height),g.uniform4f(v.lens,l?.bezel??0,l?.edgeScale??1,l?.edgeFalloff??1,t.mipBias+(l?.blurLevels??0)),g.uniform4f(v.ground,...s(f)),g.uniform4f(v.line,...s(p)),g.uniform4f(v.tint,...s(m));let y=d*r.lift;g.uniform3f(v.depth,t.depthSlope,y/t.depthSlope,t.depthReach),h&&k(e,r,y,t.shadow.offset,t.shadow.color,!1),k(e,r,y,{x:0,y:0},n,f[3]>0)},j=(e,t,r,i,a,o,s)=>{for(let c of o){if(!m(c.area,i))continue;let o=T(e,c,t.anisotropy,s);!o||o.alpha<=0||A(e,t,r,{image:o,shown:i,bounds:a.area,extent:c.area,lens:a.lens,radius:a.radius,elevation:a.elevation,fill:c.fill,outline:n,tint:n,hasShadow:!1})}},M=(e,t,r,i,a,o,s,c)=>{let l=m(o.area,i);if(!l||!Gn(r,t,l,o,a))return;o.isBacked&&j(e,t,r,l,o,s,c);let u=T(e,o,t.anisotropy,c);if(!u)return;let d={image:u,shown:l,bounds:o.area,extent:o.area,lens:null,radius:o.radius,elevation:o.elevation,fill:o.fill,outline:o.outline,tint:o.tint,hasShadow:o.hasShadow};if(o.source.kind!==`stack`)return A(e,t,r,d);A(e,t,r,{...d,outline:n,tint:n}),j(e,t,r,l,o,s,c),A(e,t,r,{...d,fill:n})},ie=(e,n)=>{let{gl:r,size:a}=e;i.echo??={texture:y(e),framebuffer:r.createFramebuffer(),size:{width:0,height:0},isFilled:!1,isMipped:!1,dirtyMip:null};let o=i.echo,s={width:Math.ceil(a.width/n),height:Math.ceil(a.height/n)};return o.size.width===s.width&&o.size.height===s.height||(r.activeTexture(r.TEXTURE0+t),r.bindTexture(r.TEXTURE_2D,o.texture),r.texImage2D(r.TEXTURE_2D,0,r.RGB8,s.width,s.height,0,r.RGB,r.UNSIGNED_BYTE,null),r.bindFramebuffer(r.FRAMEBUFFER,o.framebuffer),r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,o.texture,0),o.size=s,o.isFilled=!1,o.isMipped=!1,o.dirtyMip=null),o},P=(e,{x:t,y:n,width:r,height:i})=>({x:t,y:e.height-n-i,width:r,height:i}),ae=(e,t)=>{let{gl:n,size:r,stage:i,target:a}=e;if(f(e))return;let{x:o,y:s,width:c,height:l}=P(r,t);n.bindFramebuffer(n.READ_FRAMEBUFFER,i.framebuffer),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,a),n.blitFramebuffer(o,s,o+c,s+l,o,s,o+c,s+l,n.COLOR_BUFFER_BIT,n.NEAREST),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[n.COLOR_ATTACHMENT0,n.DEPTH_ATTACHMENT])},oe=({gl:e,size:t,target:n},r,i,a)=>{let{x:o,y:s,width:c,height:l}=P(t,i),u=Math.floor(o/a),d=Math.floor(s/a),f=Math.ceil((o+c)/a),p=Math.ceil((s+l)/a);e.bindFramebuffer(e.READ_FRAMEBUFFER,n),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,r.framebuffer),e.blitFramebuffer(u*a,d*a,Math.min(t.width,f*a),Math.min(t.height,p*a),u,d,f,p,e.COLOR_BUFFER_BIT,e.LINEAR),r.isFilled=!0;let m={x:u,y:d,width:f-u,height:p-d},h=r.size.width*r.size.height;r.isMipped&&h>0&&m.width*m.height*4<h?r.dirtyMip=Wn(r.dirtyMip,m):(r.isMipped=!1,r.dirtyMip=null)},F=(e,t,r,a,o,c,l)=>{let{gl:u}=e;u.clearColor(...s(i.painted.get(`snapshot`)?.ground??n)),u.clearDepth(1),u.clear(u.COLOR_BUFFER_BIT|u.DEPTH_BUFFER_BIT),u.enable(u.BLEND),u.blendFunc(u.ONE,u.ONE_MINUS_SRC_ALPHA),u.enable(u.DEPTH_TEST),u.depthFunc(u.ALWAYS),re(e,t,r),t.layers.forEach((n,i)=>M(e,t,r,a,o,n,t.layers.slice(0,i),l)),O(e,t,c),u.disable(u.DEPTH_TEST),u.depthMask(!0),u.disable(u.BLEND),u.bindVertexArray(null)},I=(e,t,n,r,i,a=null)=>{let{gl:o,size:s}=e,c={changed:a??{x:0,y:0,width:s.width,height:s.height},levels:t.echoLevels};for(;c.levels>0;){let a=An({camera:n,canvas:s,layers:t.layers,visible:r,changed:c.changed,margin:t.echoMargin});if(!a)break;oe(e,ie(e,t.echoShrink),c.changed,t.echoShrink),o.bindFramebuffer(o.FRAMEBUFFER,p(e)),o.enable(o.SCISSOR_TEST),o.scissor(a.x,s.height-a.y-a.height,a.width,a.height),F(e,t,n,r,a,i,!0),o.disable(o.SCISSOR_TEST),ae(e,a),c.changed=a,--c.levels}o.bindFramebuffer(o.FRAMEBUFFER,e.target)},se=(e,t,r,a)=>{let{size:o}=e,s=i.clip,c=t.clipsToSheets&&e.keepsFrames?In({camera:r,canvas:o,scene:t,visible:a}):null,l=[o.width,o.height,...i.painted.get(`snapshot`)?.ground??n].join();return i.clip=c&&{key:l,reach:c},c&&s?.key===l?Ln(s.reach,c):null},R=()=>{let{surface:t,scene:r,view:a}=i;if(!i.isShown){i.isStale=!0;return}if(!t)return;let{fences:o,fenceSpec:c}=i;if(i.isStale=o!==null&&c!==null&&o.inFlight()>=c.framesInFlight,i.isStale)return;let{gl:l,size:u}=t;if(h(t),l.disable(l.SCISSOR_TEST),l.viewport(0,0,u.width,u.height),!r||!a)return l.clearColor(...s(i.painted.get(`snapshot`)?.ground??n)),l.clear(l.COLOR_BUFFER_BIT),i.clip=null,g(t),e.presented(t,null,null),e.settle();let d={axes:r.axes,lift:r.lift,centre:{x:u.width/2+r.centreOffset.x,y:u.height/2+r.centreOffset.y},focus:a.focus},f=!i.isWholeDamaged&&t.keepsFrames&&i.presentedGlass.length>0,p=f?Rn({camera:d,canvas:u,scene:r,visible:a.visible,before:i.presentedGlass}):null;if(f&&!p)return i.presentedGlass=r.glass,e.settle();let m=performance.now(),_=ne(t,r,d,a.visible),v=p??se(t,r,d,a.visible);p&&W.tick(G.names.previewGlassOnly),p&&i.clip&&(i.clip={...i.clip,reach:Ln(i.clip.reach,p)}),v&&(l.enable(l.SCISSOR_TEST),l.scissor(v.x,u.height-v.y-v.height,v.width,v.height)),F(t,r,d,a.visible,v??{x:0,y:0,width:u.width,height:u.height},_,v!==null),l.disable(l.SCISSOR_TEST),g(t,v),I(t,r,d,a.visible,_,p),W.tick(G.names.previewPresent,performance.now()-m);let y=i.isWholeDamaged?null:p??Rn({camera:d,canvas:u,scene:r,visible:a.visible,before:i.presentedGlass});i.isWholeDamaged=!1,i.presentedGlass=r.glass;let b=y&&zn(y,u);i.refracted?.changed(b),e.presented(t,b,p),o?.fence(()=>{J.mark(G.names.previewGpuFrame,performance.now()-m),z()}),e.settle()},z=()=>{i.isStale&&R()},B=(e=!0)=>{e&&(i.isWholeDamaged=!0),i.isStale=!0,i.scheduled||(i.scheduled=!0,setTimeout(()=>{i.scheduled=!1,i.isStale&&R()},0))},V=({gl:e,stage:t})=>{e.deleteRenderbuffer(t.colour),e.deleteRenderbuffer(t.depth),t.colour=e.createRenderbuffer(),t.depth=e.createRenderbuffer(),t.size={width:0,height:0},i.echo&&(e.deleteTexture(i.echo.texture),e.deleteFramebuffer(i.echo.framebuffer)),i.echo=null},ce=(e,t)=>{if(i.isShown=t,i.isWholeDamaged=!0,i.clip=null,!t)return V(e);i.isStale&&R()},H=(e,t)=>{let{window:n,snapshot:r}=e;if(!n||!r)return;let i=r.paint(n.placements,t);if(e.isMipped&&t!==null){let t=i.reduce(Wn,e.dirtyMip),n=e.size.width*e.size.height;t&&n>0&&t.width*t.height*4<n?e.dirtyMip=t:(e.isMipped=!1,e.dirtyMip=null)}else e.isMipped=!1,e.dirtyMip=null;B()},le=(t,n,r)=>(n.snapshot??=L(t.gl,{spec:r,target:()=>({texture:n.texture,size:n.size,resume:e.settle}),loadImage:N,invalidated:()=>H(n,null),awaited:()=>{},isIdle:e.isIdle}),n.snapshot),ue=(e,t,n,r)=>{t.window=r,S(e,t,r.pixels),n.rescale(r.scale),n.paint(r.placements),t.isMipped=!1,t.dirtyMip=null},U=(t,n,r,a,o)=>{if(o.kind===`window`){a.snapshot&&ue(t,a,a.snapshot,o.window);return}let{layout:s,window:c,spec:l}=o,u=le(t,a,l),d=o=>{if(!o)return;a.ground=s.ground,i.echo&&(i.echo.isFilled=!1),ue(t,a,u,c),i.isShown||w(t,a,n.anisotropy,!1);let d=t=>{setTimeout(()=>{if(a.snapshot===u){if(!e.isIdle())return d(l.nearFirst.idleRetryMs);u.extend()}},t)};d(l.nearFirst.extendDelayMs+n.extendStaggerMs[r])},f=u.load(s,c.scale,Un(c));return typeof f==`boolean`?d(f):f.then(d)},de=(e,t)=>{let n=e.snapshot?.patch(t)??null;if(n instanceof Promise)return n.then(t=>t?H(e,t):void 0);n&&H(e,n)},fe=(e,t)=>{for(let{layer:n,scrolls:r}of t){let t=e.snapshot?.pan(n,r)??null;t&&H(e,t)}},pe=({place:e})=>e.x===0&&e.y===0&&e.width===1&&e.height===1,me=(e,t,{tiles:n,demand:r})=>{let[i]=n;if(n.length===1&&i&&r.offset.x===0&&r.offset.y===0&&(pe(i)||i.source!==void 0))e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,i.bitmap),t.sheet=At(i.bitmap),t.place=i.place,t.source=i.source??Hn;else{t.place=Hn,t.source=Hn,(t.sheet.width!==r.sheet.width||t.sheet.height!==r.sheet.height)&&(e.texImage2D(e.TEXTURE_2D,0,e.RGBA,r.sheet.width,r.sheet.height,0,e.RGBA,e.UNSIGNED_BYTE,null),t.sheet=r.sheet);for(let{bitmap:i,place:a}of n){let n=At(i),o=r.offset.x+Math.round(a.x*r.size.width),s=r.offset.y+Math.round(a.y*r.size.height);o+n.width<=t.sheet.width&&s+n.height<=t.sheet.height&&e.texSubImage2D(e.TEXTURE_2D,0,o,s,e.RGBA,e.UNSIGNED_BYTE,i)}}},he=({gl:n},r,i,a)=>{n.activeTexture(n.TEXTURE0+t),n.bindTexture(n.TEXTURE_2D,r.texture),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),me(n,r,a),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),a.tiles.forEach(e=>e.bitmap.close()),r.isFilled=!0,r.isMipped=!1,i.postMessage({kind:`ready`}),e.settle(),B()},ge=(n,r,a)=>{let{gl:o}=n,s=i.drawn.get(r)??{texture:y(n),isMipped:!1};i.drawn.set(r,s),o.activeTexture(o.TEXTURE0+t),o.bindTexture(o.TEXTURE_2D,s.texture),o.pixelStorei(o.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),o.texImage2D(o.TEXTURE_2D,0,o.RGBA,o.RGBA,o.UNSIGNED_BYTE,a),o.pixelStorei(o.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),a.close(),s.isMipped=!1,e.settle(),B()},K=e=>{let t=i.live.get(e);t?.port?.close(),t&&(t.port=null)},_e=({gl:e},t)=>{let n=i.live.get(t);n&&(K(t),e.deleteTexture(n.texture),i.live.delete(t))},ve=(e,t,n)=>{K(t);let r=i.live.get(t)??{texture:y(e),port:null,sheet:{width:0,height:0},place:Hn,source:Hn,isFilled:!1,isMipped:!1};r.port=n,i.live.set(t,r),n.addEventListener(`message`,({data:a})=>{a.kind===`frame`&&i.live.get(t)===r&&r.port===n?he(e,r,n,a.frame):a.kind===`frame`&&a.frame.tiles.forEach(e=>e.bitmap.close())}),n.start()},q=t=>{i.painted.clear(),i.echo=null,i.isWholeDamaged=!0,i.clip=null,i.live.forEach(({port:e})=>e?.close()),i.live.clear(),i.drawn.clear(),i.surface=v(t,i.samples),i.fences=i.fenceSpec&&mt(i.surface.gl,i.fenceSpec.pollMs),i.readback?.dispose(),i.readback=i.fences&&e.readsBack?jn(i.surface.gl,i.fences):null,a({type:`contextrestored`})},ye=t=>e.watchContext(t,()=>a({type:`contextlost`}),()=>q(t)),be=({gl:t,sheets:n,lines:r,stage:a,mipBuffers:o})=>{i.painted.forEach(({snapshot:e,texture:n})=>{e?.dispose(),t.deleteTexture(n)}),i.painted.clear(),i.live.forEach(({port:e,texture:n})=>{e?.close(),t.deleteTexture(n)}),i.live.clear(),i.drawn.forEach(({texture:e})=>t.deleteTexture(e)),i.drawn.clear(),i.echo&&(t.deleteTexture(i.echo.texture),t.deleteFramebuffer(i.echo.framebuffer)),i.echo=null,i.readback?.dispose(),i.fences?.dispose(),t.deleteRenderbuffer(a.colour),t.deleteRenderbuffer(a.depth),t.deleteFramebuffer(a.framebuffer),t.deleteFramebuffer(o.read),t.deleteFramebuffer(o.draw),[n,r].forEach(({program:e,vertices:n})=>{t.deleteProgram(e),t.deleteVertexArray(n)}),t.deleteBuffer(r.buffer),i.surface=null,e.settle()},xe=e=>console.error(`The snapshot preview dropped a command`,e),Se=t=>{if(t.type===`start`){i.samples=t.samples,i.surface=v(t.canvas,t.samples),i.fenceSpec=t.fences,i.fences=mt(i.surface.gl,t.fences.pollMs),i.readback=e.readsBack?jn(i.surface.gl,i.fences):null,o(t.scene),ye(t.canvas);return}let{surface:n}=i;if(!n)throw Error(`The snapshot preview worker received a command before it started`);if(t.type===`resize`)return n.resize(t.pixels),i.isWholeDamaged=!0,i.clip=null,R();if(t.type===`visibility`)return ce(n,t.isShown);if(t.type===`refract`)i.refracted=e.refract(t.port,e=>i.readback?.read(e)??null,R);else{if(t.type===`image`)return ge(n,t.name,t.bitmap);if(t.type===`scene`)return o(t.scene),B();if(t.type===`glass`)return i.staged?(o({...i.staged,glass:t.layers}),B(!1)):void 0;if(t.type===`view`)return i.view={focus:t.focus,visible:t.visible},i.isWholeDamaged=!0,R();if(t.type===`fonts`)return r(t.fonts);if(t.type===`underlay`){if(!i.staged)throw Error(`The snapshot preview was given an underlay before its scene`);let e=U(n,i.staged,t.source,x(n,t.source),t.underlay);return e instanceof Promise?e.then(()=>B()):B()}if(t.type===`layer`)return de(x(n,t.source),t.layer);if(t.type===`pans`)return fe(x(n,t.source),t.pans);if(t.type===`sink`)return ve(n,t.source,t.port);if(t.type===`unsink`)return K(t.source);if(t.type===`forget`)return _e(n,t.source);be(n),e.close()}},Ce=e=>{let t=(i.waiting??Promise.resolve()).then(e).catch(xe);i.waiting=t,t.then(()=>{i.waiting===t&&(i.waiting=null)})},we=e=>{try{return Se(e)}catch(e){xe(e)}},Te=e=>{if(i.waiting)return Ce(()=>Se(e));let t=we(e);t instanceof Promise&&Ce(()=>t)};return{handle:e=>{if(e.type===`fonts`)return r(e.fonts);Te(e)}}},qn=({gl:e,imageUnit:t,drawn:n,adopt:r,redraw:i,isIdle:a,resume:o,emit:s,closed:c})=>{let l={texture:e.createTexture(),depth:null,needsDepth:!1,target:e.createFramebuffer(),size:{width:0,height:0},display:null,hasFrame:!1},u=/* @__PURE__ */ new Set,d=({width:n,height:r})=>{l.size.width=n,l.size.height=r,l.hasFrame=!1,e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,l.texture),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texImage2D(e.TEXTURE_2D,0,e.RGB8,n,r,0,e.RGB,e.UNSIGNED_BYTE,null),e.bindFramebuffer(e.FRAMEBUFFER,l.target),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,l.texture,0),l.needsDepth&&(l.depth??=e.createRenderbuffer(),e.bindRenderbuffer(e.RENDERBUFFER,l.depth),e.renderbufferStorage(e.RENDERBUFFER,e.DEPTH_COMPONENT24,n,r),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.DEPTH_ATTACHMENT,e.RENDERBUFFER,l.depth)),o()},f=(t=null)=>{let{display:r,size:i}=l,a=n();if(!r||i.width<=0||i.height<=0||a.width<=0||a.height<=0)return;r.canvas.width!==i.width&&(r.canvas.width=i.width),r.canvas.height!==i.height&&(r.canvas.height=i.height);let o=t??{x:0,y:0,width:i.width,height:i.height},s=Math.max(0,Math.floor(o.x)),c=Math.max(0,Math.floor(o.y)),u=Math.min(i.width,Math.ceil(o.x+o.width)),d=Math.min(i.height,Math.ceil(o.y+o.height));if(!(u<=s||d<=c)){e.bindFramebuffer(e.READ_FRAMEBUFFER,l.target),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),e.disable(e.SCISSOR_TEST);for(let t=c;t<d;t+=a.height){let n=Math.min(a.height,d-t),o=i.height-t-n,c=a.height-n;for(let i=s;i<u;i+=a.width){let s=Math.min(a.width,u-i);e.blitFramebuffer(i,o,i+s,o+n,0,c,s,a.height,e.COLOR_BUFFER_BIT,e.NEAREST),r.drawImage(a,0,0,s,n,i,t,s,n)}}e.clearColor(0,0,0,0),e.clear(e.COLOR_BUFFER_BIT),e.bindFramebuffer(e.FRAMEBUFFER,null)}};return Kn({imageUnit:t,readsBack:!1,open:(t,n)=>{if(l.display=t.getContext(`2d`,{alpha:!1}),!l.display)throw Error(`The hosted snapshot preview needs a 2d canvas`);return l.needsDepth=n,d(t),{gl:e,target:l.target,size:l.size,keepsFrames:!0,resize:d}},emit:s,refract:e=>(e.addEventListener(`message`,({data:e})=>{if(e.kind===`disconnect`)return void u.delete(e.key);u.add(e.sink.key),e.sink.port.close(),l.hasFrame&&r(e.sink.key,l.texture,l.size,null),i()}),e.start(),{changed:()=>{}}),presented:(e,t,n)=>{let a=!l.hasFrame;l.hasFrame=!0,W.time(G.names.previewShow,()=>f(a?null:n)),[...u].map(e=>r(e,l.texture,l.size,a?null:t)).some(Boolean)&&i()},settle:o,isIdle:a,watchContext:(e,t)=>n().addEventListener(`webglcontextlost`,t),close:()=>{c([...u]),e.deleteTexture(l.texture),l.depth&&e.deleteRenderbuffer(l.depth),e.deleteFramebuffer(l.target)}})},Jn={visitors:{scriptSource:`https://cdn.visitors.now/v.js`,token:`6f985b53-9021-4ef4-9941-ff701e80693c`},googleAnalytics:{loaderSource:`https://www.googletagmanager.com/gtag/js`,measurementId:`G-P93BX55QZ1`},readDepth:{articleSelector:`article`,percentages:[25,50,75,100],reachedMargin:`1000000px 0px 0px 0px`,ratioTolerance:.005},demoInteraction:{triggers:[`pointerdown`,`keydown`]},outboundClick:{triggers:[`click`,`auxclick`],maximumTextLength:100},share:{contentType:`post`},events:{readDepth:`read_depth`,demoInteraction:`demo_interaction`,outboundClick:`outbound_click`,share:`share`,refreshVerdict:`refresh_verdict`,refreshWarningShown:`refresh_warning_shown`,refreshWarningOpened:`refresh_warning_opened`,refreshWarningHidden:`refresh_warning_hidden`,refreshWarningLatched:`refresh_warning_latched`,fieldPerformance:`field_performance`,clientError:`client_error`,contextLost:`webgl_context_lost`},faults:{channelPrefix:`site-faults:`,workerNameSeparator:`|`,maximumMessageLength:100,contextLostMessage:`context lost`,pageSource:`page`,unknownSource:`unknown`},fieldPerformance:{secondMs:1e3,partialSecondMs:500,longestCountedStepMs:1e3,longMainFrameMs:50,longGlassGapCadences:2.5,shortestCadenceMs:1e3/120,cadenceSmoothing:.125,fullRateFps:110,highestCountedFps:160,lowPercentile:.1,demosMaximumLength:100,demosSeparator:`,`,unknownVerdict:`unknown`,hideEvents:{document:`visibilitychange`,window:`pagehide`},transport:`beacon`,device:{platforms:[{name:`ios`,userAgent:`iPhone|iPad|iPod`},{name:`ios`,userAgent:`Macintosh`,minTouchPoints:2},{name:`android`,userAgent:`Android`},{name:`macos`,userAgent:`Macintosh`},{name:`windows`,userAgent:`Windows`},{name:`linux`,userAgent:`Linux|CrOS`}],browsers:[{name:`edge`,version:`(?:Edg|EdgA|EdgiOS)/(\\d+)`},{name:`samsung`,version:`SamsungBrowser/(\\d+)`},{name:`opera`,version:`(?:OPR|OPiOS|OPT)/(\\d+)`},{name:`firefox`,version:`(?:Firefox|FxiOS)/(\\d+)`},{name:`chrome`,version:`(?:Chrome|CriOS)/(\\d+)`},{name:`safari`,version:`Version/(\\d+(?:\\.\\d+)?) .*Safari/`},{name:`ios-webview`,version:`OS (\\d+_\\d+) like Mac OS X`}],other:`other`}},devLogLabel:`analytics`},Yn=/-[\w]{6,}$/,Xn=/\.(?:[mc]?[jt]sx?)$/,Zn=(e,t)=>{if(!e)return t;let n=e.split(/[?#]/)[0]??``;return n.slice(n.lastIndexOf(`/`)+1).replace(Xn,``).replace(Yn,``)||t},Qn=(e,{maximumMessageLength:t})=>e.replace(/\s+/g,` `).trim().slice(0,t),$n=e=>e instanceof Error?`${e.name}: ${e.message}`:typeof e==`string`?e:Object.prototype.toString.call(e),er=({message:e,filename:t,error:n},r,i,a)=>({kind:`error`,message:Qn(e||$n(n),a),source:Zn(t,i),context:r}),tr=(e,t,n,r)=>({kind:`rejection`,message:Qn($n(e),r),source:n,context:t}),nr=(e,t,n,r)=>({kind:`contextlost`,message:Qn(e||r.contextLostMessage,r),source:n,context:t}),rr=({workerNameSeparator:e},t)=>{let n=t.indexOf(e);return n<0?null:{label:t.slice(0,n),channel:t.slice(n+e.length)}},{faults:ir}=Jn,ar={channel:null,label:ir.unknownSource},or=()=>{if(ar.channel)return ar.channel;let{name:e}=globalThis,t=typeof e==`string`?rr(ir,e):null;if(!t)throw Error(`A worker that relays faults must be named with faultRelayName`);return ar.label=t.label,ar.channel=new BroadcastChannel(t.channel),ar.channel},sr=e=>or().postMessage(e),cr=()=>{or(),addEventListener(`error`,e=>sr(er(e,`worker`,ar.label,ir))),addEventListener(`unhandledrejection`,e=>sr(tr(e.reason,`worker`,ar.label,ir)))},lr=e=>{or(),e.addEventListener(`webglcontextlost`,e=>sr(nr(`statusMessage`in e&&typeof e.statusMessage==`string`?e.statusMessage:``,`worker`,ar.label,ir)))};cr();let Q={surface:null,display:null,preview:null,renderer:null,composite:null,fences:null,traceFences:null,framesInFlight:0,idleAfterMs:null,deferred:!1,snapshot:null,window:null,ringRow:0,state:null,sequence:0,sinks:/* @__PURE__ */ new Map,scheduled:!1,renderTimer:0,scheduledAt:1/0,waiting:null,stale:null,lastDrawAt:-1/0,label:``,source:null,drawGap:0,updateGap:0,timerSlack:0,rescheduleTolerance:0,frostedUploadGap:0,awaitedAt:0,presentedAt:-1/0},ur=_t(Z),dr=G.names,fr=(e,t=0,n=null)=>J.mark(pe(Q.label,e),t,n);_n();let pr=e=>postMessage(e),mr=e=>{mn(e)&&pr({type:`mark`,name:e,at:pn()})};mr(dn.workerEvaluated);let hr=e=>{e.forEach(e=>Q.renderer?.underlay.damaged(e)),Q.composite?.rebase(e)},gr=()=>Q.state?.sampled??null,_r=()=>Q.stale?.touches(gr())??!1,vr=e=>qt(e.placements,Q.ringRow,e.pixels.height),yr=()=>{let{window:e,snapshot:t}=Q,n=le(Q.stale?.takeSampled(gr())??[]);if(n.length===0||!e||!t)return;let r=performance.now(),i=vr(e),a=W.time(`${Q.label} underlay repaint`,()=>n.flatMap(e=>t.paint(i,e)));fr(dr.repaintTexels,a.reduce((e,{width:t,height:n})=>e+t*n,0)/1e3),Q.traceFences?.fence(()=>fr(dr.repaintGpu,performance.now()-r)),hr(a)},br=()=>{let{renderer:e,state:t,composite:n,fences:r}=Q;if(!e||!t||!r)return;if(Q.deferred=r.inFlight()>=Q.framesInFlight,Q.deferred)return fr(dr.deferred,Q.sequence);Q.lastDrawAt=performance.now(),W.time(`${Q.label} present`,()=>Tr(e,t,n)),xr(e);let{sequence:i,lastDrawAt:a}=Q;fr(dr.drawn,i);let o=wr(Q.lastDrawAt);r.fence(()=>Cr(i,o,a))},xr=e=>{let{display:t,surface:n}=Q;if(!t||!n)return;let r=e.band();t[r]?.transferFromImageBitmap(n.canvas.transferToImageBitmap());let i=t.shown===null||t.shown===r?null:t[t.shown];i&&Sr(i),t.shown=r},Sr=e=>{let t=new OffscreenCanvas(1,1);if(!t.getContext(`2d`))throw Error(`The glass display could not be cleared`);e.transferFromImageBitmap(t.transferToImageBitmap())},Cr=(e,t,n)=>{fr(dr.settled,e),fr(dr.gpuFrame,performance.now()-n),pr({type:`presented`,sequence:e,at:pn(),detail:t}),Q.deferred&&br()},wr=e=>{if(!W.isEnabled())return null;let t=e-Q.presentedAt;Q.presentedAt=e;let n=yt.take(e);return t>=bt.workerDetailAfterMs?{gapMs:Math.round(t*10)/10,...n}:null},Tr=(e,t,n)=>{Ur(),yr(),n?.relight(qr()),n?.flush(),e.showFrom(t.shownFrom),t.pan&&e.panUnderlay(t.pan),t.layers&&e.layerContent(t.layers),t.shadow&&e.shadeBar(t.shadow),t.track&&e.placeTrack(t.track),e.placeAlert(t.alert),t.appearance&&e.appear(t.appearance),e.render(t.lens),t.appearance&&t.appearance.alpha>0&&mr(dn.firstVisible),ur.present(ht()),Q.source?.changed()},Er=()=>{Q.scheduled&&(clearTimeout(Q.renderTimer),Q.renderTimer=0,Q.scheduled=!1,Q.scheduledAt=1/0)},$=e=>{let t=performance.now(),n=Math.max(e,Q.lastDrawAt+Q.updateGap-t),r=t+n;Q.scheduled&&r>=Q.scheduledAt-Q.rescheduleTolerance||(Er(),Q.scheduled=!0,Q.scheduledAt=r,n>0&&fr(dr.throttled,n),Q.renderTimer=setTimeout(()=>{if(Q.scheduled){if(Q.renderTimer=0,Q.scheduled=!1,Q.scheduledAt=1/0,Q.lastDrawAt+Q.updateGap-performance.now()>Q.timerSlack)return $(0);br()}},n))},Dr=()=>{if(performance.now()-Q.lastDrawAt<Q.drawGap)return $(0);Er(),br()},Or=e=>{e&&Q.stale?.add(e)},kr=e=>{e&&(Or(e),_r()&&$(0))},Ar=e=>{let{snapshot:t}=Q;if(t)for(let{layer:n,scrolls:r}of e)Or(W.time(`${Q.label} layer pan`,()=>t.pan(n,r)))},jr=e=>{let t=Q.snapshot?.patch(e)??null;if(t instanceof Promise)return t.then(kr);Or(t)},Mr=()=>{Q.window&&Q.snapshot&&(Q.stale?.clear(),hr(Q.snapshot.paint(vr(Q.window))),$(0))},Nr=()=>{if(!Q.renderer)throw Error(`The page snapshot was painted before the glass started`);return Q.renderer.underlay},Pr=()=>Q.idleAfterMs!==null&&performance.now()-Q.lastDrawAt>=Q.idleAfterMs,Fr=(e,t)=>(Q.snapshot??=L(e,{spec:t,target:Nr,loadImage:N,invalidated:Mr,awaited:()=>Q.awaitedAt=pn(),isIdle:Pr}),Q.snapshot),Ir=e=>{let t=e.getContext(`bitmaprenderer`);if(!t)throw Error(`The glass display canvas needs a bitmap renderer`);return t},Lr=(e,t,n,r,i,a)=>{let o=t?new OffscreenCanvas(e.width,e.height):e,s=at(r)(o);if(!s)throw Error(`The glass needs a WebGL2 context`);Q.surface={canvas:o,desynchronized:r,context:s},Q.display=t?{resting:Ir(e),whole:Ir(t),pills:n&&Ir(n),shown:null}:null,ut(s,i),dt(s,i===`layered`?`bar`:`glass`),a&&Fr(s,a.spec).prepare(a.faces,a.scale),mr(dn.workerWarmed)},Rr=({placements:e})=>{let t=Math.min(...e.map(({page:e})=>e.x)),n=Math.min(...e.map(({page:e})=>e.y)),r=Math.max(...e.map(({page:e})=>e.x+e.width)),i=Math.max(...e.map(({page:e})=>e.y+e.height));return{x:t,y:n,width:r-t,height:i-n}},zr=(e,t,n,r)=>{let i=r?Zt(Q.window,n):null;Q.window=n,e.reserveUnderlay(n.pixels,n.bands),i?(Q.composite?.uncover(),Q.ringRow=Kt(Q.ringRow,i.rows,n.pixels.height),e.wrapUnderlay(Q.ringRow),t.paint(vr(n),i.exposed)):(Q.ringRow=0,Q.composite?.repainted(),e.wrapUnderlay(0),Q.stale?.clear(),t.rescale(n.scale),t.paint(n.placements))},Br=(e,t)=>{if(t.kind===`bitmap`){e.bandUnderlay(t.bitmap,t.bands),Q.composite?.repainted(),t.bitmap.close();return}if(t.kind===`window`){Q.snapshot&&zr(e,Q.snapshot,t.window,!0);return}let{layout:n,window:r,spec:i}=t,a=Fr(e.underlay.context,i),o=pn(),s=e=>{setTimeout(()=>{if(Q.snapshot===a){if(!Pr())return s(i.nearFirst.idleRetryMs);ni(()=>W.time(`${Q.label} underlay extend`,a.extend),`underlay extend`)}},e)},c=t=>{let n=pn();t&&zr(e,a,r,!1),pr({type:`underlaid`,timing:{receivedAt:o,awaitedAt:Math.max(o,Q.awaitedAt),committedAt:n,paintedAt:pn()}}),s(i.nearFirst.extendDelayMs)},l=a.load(n,r.scale,Rr(r));return typeof l==`boolean`?c(l):l.then(c)},Vr=(e,t)=>{let n=Q.window?Xt(t,Q.ringRow,Q.window.pixels.height):t,r=new Set(e.arrange(n));Q.sinks.forEach(e=>{e.primed=r.has(e.source),e.primed&&pr({type:`primed`,generation:t.generation,source:e.source})})},Hr=e=>e.tiles.forEach(e=>e.bitmap.close()),Ur=()=>{let{composite:e}=Q,t=performance.now(),n=1/0;Q.sinks.forEach(r=>{let i=r.pending;if(!i)return;if(r.frosted&&r.primed&&t-r.lastUploadedAt<Q.frostedUploadGap){n=Math.min(n,r.lastUploadedAt+Q.frostedUploadGap-t);return}r.pending=null,r.lastUploadedAt=t;let a=e!==null&&W.time(`${Q.label} live upload`,()=>e.show(r.source,i.tiles,i.demand));Hr(i),r.port.postMessage({kind:`ready`}),a&&Q.composite&&(r.primed||(r.primed=!0,pr({type:`primed`,generation:Q.composite.generation(),source:r.source})))}),Number.isFinite(n)&&$(n)},Wr=(e,t)=>{let n=Q.sinks.get(e);if(!n)return Hr(t);ur.note({name:Ht(e),changedAt:t.changedAt}),J.mark(pe(Ht(e),dr.arrived),ht()-t.changedAt),n.pending&&(Hr(n.pending),n.port.postMessage({kind:`ready`})),n.pending=t;let r=n.frosted&&n.primed?Math.max(0,n.lastUploadedAt+Q.frostedUploadGap-performance.now()):0;$(r)},Gr=(e,t,n,r)=>{Q.sinks.set(t,{source:e,port:n,primed:!1,frosted:r,lastUploadedAt:-1/0,pending:null}),n.addEventListener(`message`,e=>Wr(t,e.data.frame)),n.start()},Kr=e=>{e.disable(e.DEPTH_TEST),e.disable(e.SCISSOR_TEST),e.disable(e.BLEND),e.depthMask(!0),e.clearColor(0,0,0,0),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.bindVertexArray(null),Q.renderer?Q.renderer.underlay.resume():e.bindFramebuffer(e.FRAMEBUFFER,null)},qr=()=>{let e=gr(),{window:t}=Q;if(!e||!t)return null;let n=vr(t);return e.flatMap(e=>n.flatMap(({page:t,texel:n})=>{let r=z(e,t);if(!r)return[];let i=n.width/t.width,a=n.height/t.height,o=Math.floor(n.x+(r.x-t.x)*i),s=Math.floor(n.y+(r.y-t.y)*a);return[{x:o,y:s,width:Math.ceil(n.x+(r.x+r.width-t.x)*i)-o,height:Math.ceil(n.y+(r.y+r.height-t.y)*a)-s}]}))},Jr=(e,t,n,r)=>{let i=Q.sinks.get(e),{composite:a}=Q;if(!i||!a||!a.adopt(i.source,t,n,r))return!1;let o=!i.primed;return o&&(i.primed=!0,pr({type:`primed`,generation:a.generation(),source:i.source})),a.isLit(i.source,qr(),o?null:r)?(Z.changed(Ht(e)),ur.note({name:Ht(e),changedAt:ht()}),!0):!1},Yr=({canvas:e,context:t})=>(Q.preview??=qn({gl:t,imageUnit:15,drawn:()=>e,adopt:Jr,redraw:()=>$(0),isIdle:Pr,resume:()=>Kr(t),emit:e=>pr({type:`preview`,event:e}),closed:e=>{Q.preview=null,e.forEach(e=>{let t=Q.sinks.get(e);t&&Q.composite?.forget(t.source)}),$(0)}}),Q.preview),Xr=(e,t)=>{let n=Q.sinks.get(e)?.port,r={kind:`retarget`,demand:t};n?.postMessage(r)},Zr=e=>{let t=Q.sinks.get(e);t?.pending&&Hr(t.pending),t?.port.close(),Q.sinks.delete(e)},Qr=e=>{W.enable(!0),Z.enable(!0),setInterval(()=>pr({type:`rates`,counts:W.take(),inputs:Z.take(),trace:J.take()}),e)},$r=e=>{if(e.type===`fonts`)return r(e.fonts);if(e.type===`warm`)return Lr(e.canvas,e.tall,e.pills,e.desynchronized,e.programs,e.underlay);if(e.type===`start`){let{config:t,geometry:n,textures:r,coverage:i,track:a,label:o,ratesReportMs:s}=e,{surface:c}=Q;if(!c)throw Error(`The glass worker was started before it was given a canvas`);Q.label=o,s!==null&&Qr(s),Q.renderer=pt(c.canvas,at(c.desynchronized),t,n,r,i,a),r.underlay.close(),r.labels.coverage.close(),Q.composite=un(Q.renderer.underlay,5,t.dirtyRegions.limit),Q.fences=mt(Q.renderer.underlay.context,t.presentFences.pollMs),Q.traceFences=s===null?null:mt(Q.renderer.underlay.context,t.presentFences.pollMs),Q.framesInFlight=t.loop.framesInFlight,Q.idleAfterMs=t.idle.afterDrawMs,Q.stale=ue(t.dirtyRegions.limit),Q.drawGap=U(t.loop),Q.updateGap=de(t.loop),Q.timerSlack=t.loop.timerSlackMs,Q.rescheduleTolerance=t.loop.rescheduleToleranceMs,Q.frostedUploadGap=t.loop.frostedUploadGapMs,fr(dr.surface,0,vn(c.context)),yn(c.canvas,e=>fr(e)),lr(c.canvas),mr(dn.workerStarted);return}if(e.type===`preview`){if(!Q.surface)throw Error(`The glass worker was given a snapshot preview before it was given a canvas`);if(!Q.display)throw Error(`The glass worker hosts a snapshot preview only on a surface it presents through its own displays`);return Yr(Q.surface).handle(e.command)}let{renderer:t}=Q;if(!t)throw Error(`The glass worker received a command before it started`);if(e.type===`frame`)return W.tick(`${Q.label} frame command`),Q.state=e.state,Q.sequence=e.sequence,fr(dr.received,e.sequence),e.state.inputs.forEach(ur.note),Ar(e.state.pans),Dr();if(e.type===`roundDock`)return t.roundDock(e.radius);if(e.type===`reshape`){let{geometry:n,labels:r,track:i}=e;return t.reshape(n,r,i),r?.coverage.close(),br()}if(e.type===`labelPatch`)return t.patchLabels(e.x,e.y,e.coverage),e.coverage.close(),$(0);if(e.type===`labels`)return t.relabel(e.labels),e.labels.coverage.close(),$(0);if(e.type===`underlay`){let n=W.time(`${Q.label} underlay ${e.underlay.kind}`,()=>Br(t,e.underlay));return n instanceof Promise?n.then(()=>$(0)):$(0)}if(e.type===`layer`)return W.time(`${Q.label} layer patch`,()=>jr(e.layer));if(e.type===`pans`)Ar(e.pans),_r()&&$(0);else if(e.type===`live`)Q.composite&&Vr(Q.composite,e.layout);else{if(e.type===`sink`)return Gr(e.source,e.key,e.port,e.frosted);if(e.type===`retarget`)return Xr(e.key,e.demand);if(e.type===`unsink`)return Zr(e.key);e.type===`source`?Q.source=Gt(e.port,()=>t.surface instanceof OffscreenCanvas?t.surface:null,`eager`,br):(Q.preview?.handle({type:`dispose`}),Q.sinks.forEach((e,t)=>Zr(t)),Q.composite?.dispose(),Q.snapshot?.dispose(),Q.fences?.dispose(),Q.traceFences?.dispose(),t.dispose(),close())}},ei=e=>{let t=(Q.waiting??Promise.resolve()).then(e);Q.waiting=t,t.then(()=>{Q.waiting===t&&(Q.waiting=null)})},ti=(e,t)=>()=>{let n=e();if(!(n instanceof Promise))return n;let r=`await ${t}`;return yt.begin(r),n.finally(()=>yt.end(r))},ni=(e,t)=>{let n=ti(e,t);if(Q.waiting)return ei(n);let r=n();r instanceof Promise&&ei(()=>r)},ri=e=>e.type===`underlay`?`underlay ${e.underlay.kind}`:e.type;addEventListener(`message`,({data:e})=>{if(e.type===`fonts`)return r(e.fonts);ni(()=>$r(e),ri(e))})})();