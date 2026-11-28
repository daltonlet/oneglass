(function(){let e=/* @__PURE__ */ new Map,t=()=>{let e=globalThis.fonts;if(!e)throw Error(`The page snapshot needs a FontFaceSet in this worker to draw web fonts`);return e},n=t=>{let n=e.get(t);if(n)return n;let r={settled:!1,landed:Promise.resolve(),land:()=>{}};return r.landed=new Promise(e=>{r.land=()=>{r.settled=!0,e()}}),e.set(t,r),r},r=e=>{for(let{face:r,data:i}of e){let e=n(r.source);if(!i){e.land();continue}let a=new FontFace(r.family,i,{weight:r.weight,style:r.style,unicodeRange:r.unicodeRange});t().add(a),a.load().then(e.land,e.land)}},i=e=>{let t=e.map(e=>n(e.source)).filter(e=>!e.settled);return t.length>0?Promise.all(t.map(e=>e.landed)):null},a=e=>e.startsWith(`raster:`),o=/* @__PURE__ */ new Map,s=e=>{let t=o.get(e);if(t)return t;let n={settled:!1,bitmap:null,landed:Promise.resolve(null),land:()=>{}};return n.landed=new Promise(e=>{n.land=t=>{n.settled=!0,n.bitmap=t,e(t)}}),o.set(e,n),n},c=e=>{for(let{url:t,bitmap:n}of e){let e=s(t);e.settled?n?.close():e.land(n)}},l=async e=>{let t=s(e),n=t.settled?t.bitmap:await t.landed;if(!n)throw Error(`The page snapshot raster ${e} was not delivered`);return createImageBitmap(n)},u=(e,t)=>{let n=e.length,r=new Float64Array(n),i=new Float64Array(n);for(let e=0,i=-1/0;e<n;e+=1)i=Math.max(i,t[e]??i),r[e]=i;for(let t=n-1,r=1/0;t>=0;--t)r=Math.min(r,e[t]??r),i[t]=r;return{risingBottom:r,fallingTop:i}},d=(e,t)=>{let n={low:0,high:e};for(;n.low<n.high;){let e=n.low+n.high>>1;t(e)?n.high=e:n.low=e+1}return n.low},f=({risingBottom:e,fallingTop:t},n,r)=>{let i=e.length,a=d(i,t=>(e[t]??0)>n),o=d(i,e=>(t[e]??0)>=r);return{first:a,count:Math.max(0,o-a)}},p=({revision:e,glyphs:t,scale:n,faces:r,agent:i})=>JSON.stringify({revision:e,glyphs:t,scale:n,agent:i,faces:r.map(({family:e,source:t,weight:n,style:r,unicodeRange:i})=>[e,t,n,r,i].join(`|`)).toSorted()}),m=(e,t,n)=>{let r=new Uint8Array(t*n);for(let t=0;t<r.length;t+=1)r[t]=e[t*4+3]??0;return r},h=(e,t,n)=>{let r=new Uint8ClampedArray(t*n*4),i=Math.min(e.length,t*n);for(let t=0;t<i;t+=1){let n=e[t]??0;if(n===0)continue;let i=t*4;r[i]=255,r[i+1]=255,r[i+2]=255,r[i+3]=n}return r},g=(e,t)=>{let n=Math.min(e,t);return Array.from({length:n},(e,r)=>Math.floor((r+.5)*t/n))},_=e=>new Promise((t,n)=>{e.addEventListener(`success`,()=>t(e.result),{once:!0}),e.addEventListener(`error`,()=>n(e.error??/* @__PURE__ */ Error(`The glyph atlas store request failed`)),{once:!0})}),v=(e,t)=>{let n={database:null},r=()=>{if(n.database)return n.database;let r=t.open(e.database,e.revision);return r.addEventListener(`upgradeneeded`,()=>{let t=r.result;for(let e of t.objectStoreNames)t.deleteObjectStore(e);t.createObjectStore(e.store)}),n.database=_(r),n.database};return{read:async t=>{try{let n=await r();return await _(n.transaction(e.store,`readonly`).objectStore(e.store).get(t))||null}catch{return null}},write:async(t,i)=>{try{let n=await r();await _(n.transaction(e.store,`readwrite`).objectStore(e.store).put(i,t))}catch{n.database=null}}}},y=(e,t)=>{let n=Math.max(e.x,t.x),r=Math.max(e.y,t.y),i=Math.min(e.x+e.width,t.x+t.width),a=Math.min(e.y+e.height,t.y+t.height);return i>n&&a>r?{x:n,y:r,width:i-n,height:a-r}:null},b=e=>({x:e.x,y:e.top,width:e.width,height:e.bottom-e.top}),x=(e,t)=>{let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},S=e=>e.kind===`text`?e.lines.map(b).reduce((e,t)=>e?x(e,t):t,null):e.kind===`underline`?b(e.line):e.box,C=(e,t)=>{let n=e[t];return n?n.pan===-1&&(n.parent===-1||C(e,n.parent)):!1},ee=({clips:e,frames:t},n,r)=>{if(n.pan===-1){let e=S(n);return e!==null&&y(e,r)!==null}let i=e[n.clip];return!i||!C(t,n.clip)||y(i,r)!==null},w=({style:e,weight:t,size:n,family:r},i=1)=>`${e} ${t} ${n*i}px ${r}`,T=(e,t={})=>{let n=e.getContext(`2d`,t);if(!n)throw Error(`The glyph atlas needs a 2D context to rasterise glyphs`);return n},E=(e,t,n,r,i)=>{e.font=t,e.fillStyle=`#ffffff`,e.fillText(n,r,i)},te=(e,t,n=null)=>{let r={canvas:new OffscreenCanvas(e.atlasWidth,n?.height??e.atlasHeight),version:0,wholeSince:0,drawn:[],restoredAlpha:n?n.alpha:null},i=n?{...n.shelf}:{x:e.gap,y:e.gap,height:0},a={context:T(r.canvas,{willReadFrequently:!0})},o=T(new OffscreenCanvas(1,1)),s=new Map((n?.glyphs??[]).map(e=>[e.key,e])),c=new Map(n?.pairs??[]),l=new Map(n?.metrics??[]),u=(e,t)=>{let n=`${e}|${t}`,r=c.get(n);if(r!==void 0)return r;o.font=e;let i=o.measureText(t).width;return c.set(n,i),i},d=t=>{let n=w(t),r=l.get(n);if(r)return r;o.font=w({...t,size:e.metricSize});let i=o.measureText(`x`),a={ascentShare:i.fontBoundingBoxAscent/(i.fontBoundingBoxAscent+i.fontBoundingBoxDescent)};return l.set(n,a),a},f=(e,t)=>{let n=w(e),r=[];return t.reduce((i,a,o)=>{let s=t[o-1],c=s===void 0?0:i+u(n,s+a)-u(n,a)+e.letterSpacing;return r.push(c),c},0),{positions:r,width:t.length===0?0:(r.at(-1)??0)+u(n,t.at(-1)??``)+e.letterSpacing}},p=t=>{let n=new OffscreenCanvas(e.atlasWidth,Math.max(r.canvas.height*2,t)),i=T(n,{willReadFrequently:!0});i.drawImage(r.canvas,0,0),r.canvas=n,a.context=i,r.wholeSince=r.version+1,r.drawn=[]},_=(t,n)=>{i.x+t+e.gap>e.atlasWidth&&(i.y+=i.height+e.gap,i.x=e.gap,i.height=0),i.y+n+e.gap>r.canvas.height&&p(i.y+n+e.gap);let a={x:i.x,y:i.y};return i.x+=t+e.gap,i.height=Math.max(i.height,n),a},v=(t,n,r,i)=>{t.font=n;let a=t.measureText(r),o=i/e.subpixelSteps,s=e.padding+Math.ceil(a.actualBoundingBoxLeft),c=e.padding+Math.ceil(a.actualBoundingBoxAscent);return{shift:o,originX:s,originY:c,width:Math.max(1,s+Math.ceil(a.actualBoundingBoxRight+o)+e.padding),height:Math.max(1,c+Math.ceil(a.actualBoundingBoxDescent)+e.padding)}},y=()=>{let{restoredAlpha:e}=r;if(!e||!n)return;let t=h(e,n.width,n.height);a.context.putImageData(new ImageData(t,n.width,n.height),0,0),r.restoredAlpha=null},b=(n,i,o)=>{let c=`${w(n)}|${i}|${o}`,l=s.get(c);if(l)return l.cell;y();let u=w(n,t),{shift:d,originX:f,originY:p,width:m,height:h}=v(a.context,u,i,o),g=_(m,h);E(a.context,u,i,g.x+f+d,g.y+p);let b={u0:g.x,v0:g.y,u1:g.x+m,v1:g.y+h,width:m,height:h,originX:f,originY:p};return s.set(c,{key:c,paint:u,character:i,step:o,cell:b}),r.version+=1,r.drawn.push({version:r.version,top:Math.max(0,g.y-e.gap),bottom:Math.min(r.canvas.height,g.y+h+e.gap)}),b},x=()=>Math.min(r.canvas.height,i.y+i.height+e.gap),S=({paint:e,character:t,step:n,cell:r},i,a)=>{let o=T(new OffscreenCanvas(r.width,r.height),{willReadFrequently:!0}),s=v(o,e,t,n);if(s.width!==r.width||s.height!==r.height||s.originX!==r.originX||s.originY!==r.originY)return!1;E(o,e,t,s.originX+s.shift,s.originY);let c=o.getImageData(0,0,r.width,r.height).data;for(let e=0;e<r.height;e+=1)for(let t=0;t<r.width;t+=1)if(c[(e*r.width+t)*4+3]!==(i[(r.v0+e)*a+r.u0+t]??0))return!1;return!0},C=(e,t)=>{let n=e.indexOf(`|`);return o.font=e.slice(0,n),o.measureText(e.slice(n+1)).width===t};return{width:e.atlasWidth,glyph:b,pens:f,metricsOf:d,image:()=>r.restoredAlpha&&n?{kind:`alpha`,width:n.width,height:n.height,rows:n.rows,data:r.restoredAlpha}:{kind:`canvas`,canvas:r.canvas},isCurrent:e=>{let{restoredAlpha:t}=r;if(!t||!n)return!0;let i=[...c];return g(e,n.glyphs.length).every(e=>{let r=n.glyphs[e];return r!==void 0&&S(r,t,n.width)})&&g(e,i.length).every(e=>{let t=i[e];return t!==void 0&&C(t[0],t[1])})},capture:()=>{let t=x(),n=e.atlasWidth,o=r.restoredAlpha?r.restoredAlpha.slice(0,n*t):m(a.context.getImageData(0,0,n,t).data,n,t);return{width:n,height:r.canvas.height,rows:t,alpha:o,glyphs:[...s.values()],pairs:[...c],metrics:[...l],shelf:{...i}}},held:()=>s.size+c.size+l.size,version:()=>r.version,changedRows:e=>{if(e<r.wholeSince||r.restoredAlpha)return null;let t=1/0,n=0;for(let i of r.drawn)i.version<=e||(i.top<t&&(t=i.top),i.bottom>n&&(n=i.bottom));return Number.isFinite(t)?{top:t,rows:n-t}:{top:0,rows:0}},rowsOf:({top:t,rows:n})=>a.context.getImageData(0,t,e.atlasWidth,n).data}},D={fill:0,glyph:1,picture:2,stripes:3,pattern:4},ne=[`rect`,`source`,`tint`,`clip`,`shape`],O=`#version 300 es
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
  float grow = shape.x == ${D.fill}.0 ? 1.0 / scale : 0.0;
  vec2 origin = rect.xy - grow;
  vec2 span = rect.zw + grow * 2.0;
  page = origin + corner * span;
  vec2 lookup = mix(source.xy, source.zw, (page - rect.xy) / max(rect.zw, vec2(1e-6)));
  coord = shape.x == ${D.glyph}.0 ? lookup / vec2(textureSize(ink, 0)) : shape.x == ${D.pattern}.0 ? (page - source.xy) / max(source.zw, vec2(1e-6)) : lookup;
  paint = tint;
  bounds = clip;
  box = rect;
  form = shape;
  bool outside = origin.x >= window.x + window.z || origin.y >= window.y + window.w || origin.x + span.x <= window.x || origin.y + span.y <= window.y;
  vec2 placed = (page - window.xy) / window.zw * 2.0 - 1.0;
  gl_Position = outside ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(placed, 0.0, 1.0);
}`,re=`#version 300 es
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
  if (form.x == ${D.glyph}.0) {
    float alpha = texture(ink, coord).a;
    color = paint * (inkGamma == 1.0 ? alpha : pow(alpha, inkGamma));
    return;
  }
  if (form.x == ${D.pattern}.0) {
    color = texture(ink, coord) * paint.a;
    return;
  }
  if (form.x == ${D.stripes}.0) {
    float along = mod(form.w == 0.0 ? page.x - box.x : page.y - box.y, form.y);
    float pixel = 0.5 / scale;
    float first = clamp((min(form.z, along + pixel) - max(0.0, along - pixel)) * scale, 0.0, 1.0);
    float wrapped = clamp((min(form.y + form.z, along + pixel) - max(form.y, along - pixel)) * scale, 0.0, 1.0);
    color = paint * min(1.0, first + wrapped);
    return;
  }
  if (form.x == ${D.picture}.0) {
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
}`,ie={x:0,y:0},ae={x:0,y:0,width:0,height:0},k=(e,t)=>({...e,x:e.x+t.x,y:e.y+t.y}),A=(e,t)=>t===-1?ie:e.deltas[t]??ie,j=({pans:e,frames:t,clips:n},r)=>{let i=[];e.forEach((e,t)=>{let n=r[t]??e.scroll,a=e.parent===-1?ie:i[e.parent]??ie;i.push({x:a.x+(e.scroll.x-n.x)*e.scale,y:a.y+(e.scroll.y-n.y)*e.scale})});let a={deltas:i,clips:[]};return t.forEach((e,t)=>{let r=n[t]??ae;if(e.parent===-1){a.clips.push(r);return}let i=a.clips[e.parent]??ae;a.clips.push(y(i,k(e.area,A(a,e.pan)))??ae)}),a},oe=(e,t,n)=>{let r=n=>e.pens(t,[...n]).width,i=(n,r,i)=>{let a=[...n];return{characters:a,positions:e.pens(t,a).positions,x:r,line:i}};if(n.flow===`placed`){let[e]=n.lines;return e?[i(n.text,n.align===`start`?e.x:e.x-r(n.text),e)]:[]}let a=n.text.split(`
`).filter(e=>e.length>0);return n.lines.flatMap((e,t)=>{let n=a[t];return n===void 0?[]:[i(n,e.x,e)]})},M=e=>{let t=new Uint8Array(e.length/4);for(let n=0;n<t.length;n+=1)t[n]=e[n*4+4-1]??0;return t},N={width:1,height:1},P={x:0,y:0,width:0,height:0},F=async e=>{if(a(e))return l(e);let t=await fetch(e);if(!t.ok)throw Error(`The page snapshot could not load ${e}`);return createImageBitmap(await t.blob(),{premultiplyAlpha:`premultiply`})},se=(e,t,n)=>{let r={u0:0,v0:0,u1:1,v1:1};if(e===`fill`)return{rect:t,...r};let i=Math.max(t.width/n.width,t.height/n.height),a=Math.min(t.width/n.width,t.height/n.height),o=e===`cover`?i:e===`contain`?a:e===`none`?1:Math.min(1,a),s={width:n.width*o,height:n.height*o},c={x:t.x+(t.width-s.width)/2,y:t.y+(t.height-s.height)/2,...s},l=y(c,t)??t;return{rect:l,u0:(l.x-c.x)/s.width,v0:(l.y-c.y)/s.height,u1:(l.x+l.width-c.x)/s.width,v1:(l.y+l.height-c.y)/s.height}},ce=([e,t,n,r],i)=>{let a=r*i;return[e*a,t*a,n*a,a]},le=(e,t)=>{if(!e)return t;if(!t)return e;let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},ue=(e,t,n,r)=>{let i=t.fonts[r];if(!i)throw Error(`The page snapshot has no font ${r}`);return{font:i,baseline:n.top+(n.bottom-n.top)*e.metricsOf(i).ascentShare}},de=(e,t)=>e!==void 0&&t!==void 0&&e.x===t.x&&e.y===t.y&&e.width===t.width&&e.height===t.height,fe=(e,t)=>t.x>=e.x&&t.y>=e.y&&t.x+t.width<=e.x+e.width&&t.y+t.height<=e.y+e.height,pe=({page:e,texel:t},n)=>{if(!n)return t;let r=y(n,e);if(!r)return null;let i=t.width/e.width,a=t.height/e.height,o=Math.max(t.x,Math.floor(t.x+(r.x-e.x)*i)),s=Math.max(t.y,Math.floor(t.y+(r.y-e.y)*a)),c=Math.min(t.x+t.width,Math.ceil(t.x+(r.x+r.width-e.x)*i)),l=Math.min(t.y+t.height,Math.ceil(t.y+(r.y+r.height-e.y)*a));return c>o&&l>s?{x:o,y:s,width:c-o,height:l-s}:null},me=/* @__PURE__ */ new WeakMap,he=e=>{let t=me.get(e);if(t)return t.refs+=1,t;let n=(t,n)=>{let r=e.createShader(t);if(!r)throw Error(`The page snapshot shader could not be created`);if(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw Error(String(e.getShaderInfoLog(r)));return r},r=e.createProgram(),i=n(e.VERTEX_SHADER,O),a=n(e.FRAGMENT_SHADER,re);if(e.attachShader(r,i),e.attachShader(r,a),e.linkProgram(r),e.deleteShader(i),e.deleteShader(a),!e.getProgramParameter(r,e.LINK_STATUS))throw Error(String(e.getProgramInfoLog(r)));let o={refs:1,program:r,uniforms:{window:e.getUniformLocation(r,`window`),scale:e.getUniformLocation(r,`scale`),inkGamma:e.getUniformLocation(r,`inkGamma`),ink:e.getUniformLocation(r,`ink`)},attributes:ne.map(t=>e.getAttribLocation(r,t)),atlases:/* @__PURE__ */ new Map,textures:/* @__PURE__ */ new Set};return me.set(e,o),o},ge=(e,{spec:t,target:n,loadImage:r,invalidated:a,awaited:o,isIdle:s})=>{let c=he(e),{program:l,uniforms:d,attributes:m}=c,h=e.createVertexArray(),g=e.createFramebuffer(),_=()=>{e.disable(e.BLEND),e.disable(e.SCISSOR_TEST),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.bindVertexArray(null),n().resume()},b=n=>{let r=e.createTexture();return e.activeTexture(e.TEXTURE0+t.textureUnit),e.bindTexture(e.TEXTURE_2D,r),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,n),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,N.width,N.height,0,e.RGBA,e.UNSIGNED_BYTE,null),r},x=(n,r)=>{e.activeTexture(e.TEXTURE0+t.textureUnit),e.bindTexture(e.TEXTURE_2D,n),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,r)},S=(n,r)=>{e.activeTexture(e.TEXTURE0+t.textureUnit),e.bindTexture(e.TEXTURE_2D,n),e.pixelStorei(e.UNPACK_ALIGNMENT,1),r.kind===`canvas`?e.texImage2D(e.TEXTURE_2D,0,e.ALPHA,e.ALPHA,e.UNSIGNED_BYTE,r.canvas):r.rows>=r.height?e.texImage2D(e.TEXTURE_2D,0,e.ALPHA,r.width,r.height,0,e.ALPHA,e.UNSIGNED_BYTE,r.data):(e.texImage2D(e.TEXTURE_2D,0,e.ALPHA,r.width,r.height,0,e.ALPHA,e.UNSIGNED_BYTE,null),r.rows>0&&e.texSubImage2D(e.TEXTURE_2D,0,0,0,r.width,r.rows,e.ALPHA,e.UNSIGNED_BYTE,r.data)),e.pixelStorei(e.UNPACK_ALIGNMENT,4)},C=e=>`${e}|${t.glyphs.padding}|${t.glyphs.gap}|${t.glyphs.subpixelSteps}|${t.glyphs.metricSize}`,w=/* @__PURE__ */ new Map,T={layout:null,scale:1,atlasEntry:null,parts:[],generation:0,reach:null},E=t.glyphs.cache,ne=E&&typeof indexedDB<`u`?v(E,indexedDB):null,O={seeds:/* @__PURE__ */ new Map,reads:/* @__PURE__ */ new Map,saved:/* @__PURE__ */ new Map,timer:0},re=(e,n)=>{let{cache:r,...i}=t.glyphs;return p({revision:r?.revision??0,glyphs:i,scale:e,faces:n,agent:navigator.userAgent})},ie=(e,n)=>{let r=c.atlases.get(C(e));if(!ne||!E||r&&r.width>=t.glyphs.atlasWidth)return null;let i=re(e,n),a=O.reads.get(i);if(a)return a.settled?null:a.read;let o=ne.read(i).then(n=>{n&&!(c.atlases.get(C(e))?.width??0>=t.glyphs.atlasWidth)&&O.seeds.set(e,n)}),s={settled:!1,read:Promise.resolve()};return s.read=Promise.race([o,new Promise(e=>setTimeout(e,E.restoreBudgetMs))]).then(()=>{s.settled=!0}),O.reads.set(i,s),s.read},ae=e=>{let n=O.seeds.get(e);if(O.seeds.delete(e),!n||!E)return null;let r=te(t.glyphs,e,n);return r.isCurrent(E.probes)?(O.saved.set(r,r.held()),r):null},F=n=>{let r=C(n),i=c.atlases.get(r);if(i&&i.width>=t.glyphs.atlasWidth)return i;let a=ae(n)??te(t.glyphs,n),o=b(e.CLAMP_TO_EDGE);c.textures.add(o);let s={atlas:a,texture:o,uploadedVersion:-1,width:a.width};return c.atlases.set(r,s),s},ge=(e,n)=>{let{layout:r}=T;if(!ne||!E||!r||e.width!==t.glyphs.atlasWidth||O.saved.get(e)===e.held())return;clearTimeout(O.timer);let i=()=>{let t=T.layout;t&&O.saved.get(e)!==e.held()&&(s()?(O.saved.set(e,e.held()),ne.write(re(n,t.faces),e.capture())):O.timer=setTimeout(i,E.idleRetryMs))};O.timer=setTimeout(i,E.saveDelayMs)},_e=()=>{if(!T.atlasEntry)throw Error(`The page snapshot drew glyphs before choosing an atlas`);return T.atlasEntry.texture},I=([e=0,t=0,...n],r)=>[e+r.x,t+r.y,...n],ve=(e,t)=>({rect:k(t.rect,A(e.shift,t.pan)),clip:e.shift.clips[t.clip]??e.shift.clips[0]??P}),ye=(e,t,n)=>{let{tint:r,kind:i,radius:a,extra:o}=n,{rect:s,clip:c}=ve(e,n),l=i===D.pattern?I(n.source,A(e.shift,n.pan)):n.source;e.entries[t]=n,e.reaches=null;let u=t*20,d=e.instances;d[u]=s.x,d[u+1]=s.y,d[u+2]=s.width,d[u+3]=s.height,d[u+4]=l[0]??0,d[u+5]=l[1]??0,d[u+6]=l[2]??0,d[u+7]=l[3]??0,d[u+8]=r[0],d[u+9]=r[1],d[u+10]=r[2],d[u+11]=r[3],d[u+12]=c.x,d[u+13]=c.y,d[u+14]=c.x+c.width,d[u+15]=c.y+c.height,d[u+16]=i,d[u+17]=a,d[u+18]=o[0],d[u+19]=o[1]},be=e=>e.entries.reduce((t,n)=>{let{rect:r,clip:i}=ve(e,n);return le(t,y(r,i))},null),xe=(e,t)=>{let n=t.ready?e.alpha:0,r=[n,n,n,n];if(e.fill.kind===`pattern`){let{tile:n}=e.fill,i={width:n.width>0?n.width:t.size.width,height:n.height>0?n.height:t.size.height};return{rect:e.box,source:[n.x,n.y,i.width,i.height],tint:r,clip:e.clip,pan:e.pan,kind:D.pattern,radius:0,extra:[0,0]}}let i=t.ready?se(e.fill.fit,e.box,t.size):null;return{rect:i?.rect??e.box,source:i?[i.u0,i.v0,i.u1,i.v1]:[0,0,1,1],tint:r,clip:e.clip,pan:e.pan,kind:D.picture,radius:e.radius,extra:[0,0]}},Se=(t,n)=>{ye(t.scene,t.index,xe(t,n));let r=t.index*20;e.bindBuffer(e.ARRAY_BUFFER,t.scene.buffer),e.bufferSubData(e.ARRAY_BUFFER,r*4,t.scene.instances,r,20)},Ce=(t,n)=>{let i=`${n.kind}|${t}`,o=w.get(i);if(o)return o;let s={texture:b(n.kind===`pattern`?e.REPEAT:e.CLAMP_TO_EDGE),size:N,ready:!1,uses:[]};return w.set(i,s),r(t).then(e=>{s.size={width:e.width,height:e.height},s.ready=!0,x(s.texture,e),e.close(),s.uses.forEach(e=>Se(e,s)),_(),s.uses.forEach(e=>a(e.box))},()=>{}),s},we=(n,r,i,a)=>{let o=[],s=t.glyphs.subpixelSteps,c={source:[0,0,0,0],extra:[0,0],texture:_e,breaks:!1},l=[];w.forEach(e=>e.uses=e.uses.filter(e=>e.scene!==n));let{reach:u}=T;for(let e of n.part.items){if(u&&!ee(n.part,e,u))continue;let{clip:a,pan:d}=e;if(e.kind===`fill`){o.push({...c,rect:e.box,tint:ce(e.color,e.alpha),clip:a,pan:d,kind:D.fill,radius:e.radius});continue}if(e.kind===`stripes`){o.push({...c,rect:e.box,tint:ce(e.color,e.alpha),clip:a,pan:d,kind:D.stripes,radius:e.period,extra:[e.thickness,e.axis===`x`?0:1]});continue}if(e.kind===`underline`){let{font:s,baseline:l}=ue(r,n.part,e.line,e.font),u={x:e.line.x,y:l+s.size*t.underlineOffset,width:e.line.width,height:Math.max(1/i,s.size*t.underlineWidth)};o.push({...c,rect:u,tint:ce(e.color,e.alpha),clip:a,pan:d,kind:D.fill,radius:0});continue}if(e.kind===`text`){let t=n.part.fonts[e.font];if(!t)throw Error(`The page snapshot has no font ${e.font}`);let l=ce(e.color,e.alpha);for(let{characters:u,positions:f,x:p,line:m}of oe(r,t,e)){let h=Math.round(ue(r,n.part,m,e.font).baseline*i);u.forEach((e,n)=>{if(e.trim()===``)return;let u=(p+(f[n]??0))*i,m=Math.floor(u),g=Math.round((u-m)*s),_=g===s?m+1:m,v=r.glyph(t,e,g===s?0:g),y={x:(_-v.originX)/i,y:(h-v.originY)/i,width:v.width/i,height:v.height/i};o.push({...c,rect:y,source:[v.u0,v.v0,v.u1,v.v1],tint:l,clip:a,pan:d,kind:D.glyph,radius:0})})}continue}let f=e.kind===`pattern`?{kind:`pattern`,tile:e.tile}:{kind:`picture`,fit:e.fit},p=Ce(e.url,f),m={scene:n,index:o.length,box:e.box,clip:a,pan:d,alpha:e.alpha,radius:e.kind===`image`?e.radius:0,fill:f};l.push({picture:p,use:m}),o.push({...xe(m,p),texture:()=>p.texture,breaks:!0})}l.forEach(({picture:e,use:t})=>e.uses.push(t)),n.instances=new Float32Array(o.length*20),n.entries=[],n.shift=a;let d=[];o.forEach((e,t)=>{ye(n,t,e);let r=d.at(-1);r&&!e.breaks&&r.texture===e.texture?r.count+=1:d.push({start:t,count:1,texture:e.texture})}),n.segments=d,n.bounds=be(n),e.bindBuffer(e.ARRAY_BUFFER,n.buffer),e.bufferData(e.ARRAY_BUFFER,n.instances,e.STATIC_DRAW)},Te=(n,r)=>{r.rows<=0||(e.activeTexture(e.TEXTURE0+t.textureUnit),e.bindTexture(e.TEXTURE_2D,n.texture),e.pixelStorei(e.UNPACK_ALIGNMENT,1),e.texSubImage2D(e.TEXTURE_2D,0,0,r.top,n.width,r.rows,e.ALPHA,e.UNSIGNED_BYTE,M(n.atlas.rowsOf(r))),e.pixelStorei(e.UNPACK_ALIGNMENT,4))},Ee=e=>{let{atlas:t}=e;if(ge(t,T.scale),e.uploadedVersion===t.version())return;let n=e.uploadedVersion>=0?t.changedRows(e.uploadedVersion):null;n?Te(e,n):S(e.texture,t.image()),e.uploadedVersion=t.version()},L=(t,n)=>({id:t,part:n,buffer:e.createBuffer(),instances:/* @__PURE__ */ new Float32Array,segments:[],reaches:null,bounds:null,entries:[],shift:j(n,[])}),R=()=>{T.parts.forEach(t=>e.deleteBuffer(t.buffer)),w.forEach(e=>e.uses=[]),T.parts=[]},z=(t,n,r)=>{let i=F(n);T.layout=t,T.scale=n,T.atlasEntry=i,T.reach=r,R(),T.parts=[L(0,t),...t.layers.map(e=>L(e.id,e))],e.bindVertexArray(h),T.parts.forEach(e=>we(e,i.atlas,n,j(e.part,[]))),Ee(i),_()},De=(e,t)=>{ie(t,e)},Oe=(e,t,n)=>{let r=T.generation+=1,a=i(e.faces),s=ie(t,e.faces);return!a&&!s?(o(),z(e,t,n),!0):Promise.all([a,s]).then(()=>(o(),r===T.generation&&(z(e,t,n),!0)))},ke=()=>{let{atlasEntry:t}=T;t&&T.reach&&(T.reach=null,e.bindVertexArray(h),T.parts.forEach(e=>we(e,t.atlas,T.scale,e.shift)),Ee(t),_())},Ae=t=>{let{atlasEntry:n,reach:r}=T;if(!n||!r)return;let i=r;for(let{page:e}of t)i=le(i,{x:e.x,y:e.y-600,width:e.width,height:e.height+1200})??i;T.reach=i,e.bindVertexArray(h),T.parts.forEach(e=>we(e,n.atlas,T.scale,e.shift)),Ee(n),_()},je=t=>{let{atlasEntry:n}=T;if(!n)return null;let r=T.parts.find(e=>e.id===t.id),i=r??L(t.id,t);r||T.parts.push(i);let a=i.bounds;return i.part=t,e.bindVertexArray(h),we(i,n.atlas,T.scale,j(i.part,[])),Ee(n),_(),le(a,i.bounds)},B=e=>{let{layout:t}=T;if(!t)return null;let n=T.generation,r=i(t.faces);return r?r.then(()=>n===T.generation?je(e):null):je(e)},V=(t,n)=>{let r=T.parts.find(e=>e.id===t);if(!r)return null;let i=r.shift,a=j(r.part,n);r.shift=a;let o=r.entries.length,s=-1,c=null;for(let e=0;e<r.entries.length;e+=1){let t=r.entries[e];if(!t)continue;let n=A(i,t.pan),l=A(a,t.pan),u=n.x!==l.x||n.y!==l.y,d=i.clips[t.clip]??i.clips[0]??P,f=a.clips[t.clip]??a.clips[0]??P,p=!de(d,f);(u||p)&&(c=le(c,y(k(t.rect,n),d)),ye(r,e,t),c=le(c,y(k(t.rect,l),f)),e<o&&(o=e),s=e)}if(s<o)return null;r.bounds=be(r);let l=o*20,u=(s-o+1)*20;return e.bindBuffer(e.ARRAY_BUFFER,r.buffer),e.bufferSubData(e.ARRAY_BUFFER,l*4,r.instances,l,u),c},H=e=>{let{layout:t}=T;t&&e!==T.scale&&z({...t,layers:T.parts.flatMap(e=>e.id===0?[]:[{...e.part,id:e.id}])},e,null)},U=e=>(e.reaches??=e.segments.map(({start:t,count:n})=>{let r=new Float64Array(n),i=new Float64Array(n);for(let a=0;a<n;a+=1){let n=(t+a)*20,o=e.instances[n+1]??0;r[a]=o,i[a]=o+(e.instances[n+3]??0)}return u(r,i)}),e.reaches),W=(t,n,r)=>{let i=U(t);e.bindBuffer(e.ARRAY_BUFFER,t.buffer),t.segments.forEach((t,a)=>{let o=i[a],{first:s,count:c}=o?f(o,n,r):{first:0,count:t.count};c!==0&&(m.forEach((n,r)=>{n<0||(e.enableVertexAttribArray(n),e.vertexAttribPointer(n,4,e.FLOAT,!1,80,((t.start+s)*20+r*4)*4),e.vertexAttribDivisor(n,1))}),e.bindTexture(e.TEXTURE_2D,t.texture()),e.drawArraysInstanced(e.TRIANGLE_STRIP,0,4,c))})},Me=(n,r)=>{let i=T.layout,a=pe(n,r);if(!i||!a)return[];let{page:o,texel:s}=n,c=s.height/o.height;e.viewport(s.x,s.y,s.width,s.height),e.scissor(a.x,a.y,a.width,a.height);let[l,u,f,p]=i.ground;e.disable(e.BLEND),e.clearColor(l*p,u*p,f*p,p),e.clear(e.COLOR_BUFFER_BIT),e.enable(e.BLEND),e.uniform4f(d.window,o.x,o.y,o.width,o.height),e.uniform1f(d.scale,c);let m=t.cullTexels/c,h=o.y+(a.y-s.y)/c-m,g=o.y+(a.y+a.height-s.y)/c+m;return T.parts.forEach(e=>W(e,h,g)),[a]};return{prepare:De,load:Oe,extend:ke,patch:B,pan:V,rescale:H,paint:(r,i=null)=>{if(!T.layout)return[];let{reach:a}=T;a&&!r.every(({page:e})=>fe(a,e))&&Ae(r),e.bindFramebuffer(e.FRAMEBUFFER,g),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,n().texture,0),e.useProgram(l),e.uniform1f(d.inkGamma,t.inkGamma),e.uniform1i(d.ink,t.textureUnit),e.activeTexture(e.TEXTURE0+t.textureUnit),e.bindVertexArray(h),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),e.enable(e.SCISSOR_TEST);let o=r.flatMap(e=>Me(e,i));return _(),o},dispose:()=>{w.forEach(t=>e.deleteTexture(t.texture)),clearTimeout(O.timer),R(),e.deleteFramebuffer(g),e.deleteVertexArray(h),--c.refs,c.refs<=0&&(c.textures.forEach(t=>e.deleteTexture(t)),c.textures.clear(),c.atlases.clear(),e.deleteProgram(l),me.delete(e))}}},_e=({width:e,height:t})=>e<=0||t<=0,I=(e,t)=>{let n=Math.max(e.x,t.x),r=Math.max(e.y,t.y),i=Math.min(e.x+e.width,t.x+t.width),a=Math.min(e.y+e.height,t.y+t.height);return i>n&&a>r?{x:n,y:r,width:i-n,height:a-r}:null},ve=(e,t)=>t.x>=e.x&&t.y>=e.y&&t.x+t.width<=e.x+e.width&&t.y+t.height<=e.y+e.height,ye=(e,t,n)=>({x:e.x-t,y:e.y-n,width:e.width+t*2,height:e.height+n*2}),be=e=>{let[t,...n]=e;return t?n.reduce((e,t)=>{let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},t):null},xe=(e,t)=>{let n=I(e,t);if(!n)return[e];let r=e.y+e.height,i=n.y+n.height;return[{x:e.x,y:e.y,width:e.width,height:n.y-e.y},{x:e.x,y:i,width:e.width,height:r-i},{x:e.x,y:n.y,width:n.x-e.x,height:n.height},{x:n.x+n.width,y:n.y,width:e.x+e.width-(n.x+n.width),height:n.height}].filter(e=>!_e(e))},Se=e=>{let t=[];for(let n of e){if(_e(n))continue;let e={rect:n};for(let n=t.findIndex(t=>I(t,e.rect));n!==-1;n=t.findIndex(t=>I(t,e.rect))){let[r]=t.splice(n,1);r&&(e.rect=be([e.rect,r])??e.rect)}t.push(e.rect)}return t},Ce=e=>{let t={rects:[]},n=()=>{if(t.rects.length<=e)return;let n=be(t.rects);t.rects=n?[n]:[]},r=e=>{_e(e)||t.rects.some(t=>ve(t,e))||(t.rects=t.rects.filter(t=>!ve(e,t)),t.rects.push(e),n())},i=()=>{let e=t.rects;return t.rects=[],e},a=e=>{let r=[],i=[];for(let n of t.rects){let t=I(n,e);t?(r.push(t),i.push(...xe(n,e))):i.push(n)}return t.rects=i,n(),r};return{add:r,take:i,takeWithin:a,takeSampled:e=>e?e.flatMap(a):i(),touches:e=>e?t.rects.some(t=>e.some(e=>I(t,e)!==null)):t.rects.length>0,clear:()=>{t.rects=[]},isClean:()=>t.rects.length===0,rects:()=>t.rects}},we=({msPerSecond:e,displayHz:t,samplesPerFrame:n})=>{let r=e/t;return r-r/n/2},Te=({msPerSecond:e,displayHz:t})=>Math.floor(e/t),Ee=(e,t)=>{let n=new OffscreenCanvas(1,1).getContext(`2d`,{willReadFrequently:!0});if(!n)throw Error(`Reading a colour needs a 2D canvas context`);return n.fillStyle=e,n.fillRect(0,0,1,1),Array.from(n.getImageData(0,0,1,1).data.subarray(0,3),e=>e/t)},L=(()=>{let e={enabled:!1,counts:/* @__PURE__ */ new Map},t=/* @__PURE__ */ new Set,n=(n,r=0)=>{if(!e.enabled)return;t.forEach(e=>e(n,r));let i=e.counts.get(n);i?(i.count+=1,i.ms+=r):e.counts.set(n,{count:1,ms:r})};return{tick:n,time:(t,r)=>{if(!e.enabled)return r();let i=performance.now(),a=r();return n(t,performance.now()-i),a},take:()=>{let t=Object.fromEntries(e.counts);return e.counts=/* @__PURE__ */ new Map,t},merge:t=>{if(e.enabled)for(let[n,{count:r,ms:i}]of Object.entries(t)){let t=e.counts.get(n);t?(t.count+=r,t.ms+=i):e.counts.set(n,{count:r,ms:i})}},enable:t=>{e.enabled=t,e.counts=/* @__PURE__ */ new Map},listen:e=>(t.add(e),()=>t.delete(e)),isEnabled:()=>e.enabled}})(),R={stream:`flight-trace`,environmentStream:`flight-environment`,eventLimit:12e3,keepaliveLimit:32e3,timeDecimals:1,valueDecimals:2,noteLimit:240,displaySteps:{query:`trace-display`,pollMs:1,lingerMs:4e3},stalls:{everyMs:4,fromMs:10,lingerMs:4e3},tasks:{query:`trace-tasks`,off:`off`,fromMs:1,labelLimit:72,taskPrefix:`task `,sendPrefix:`send `,censusPrefix:`ran `,sendLabel:`message sends`,idleAfterMs:5e3,ownFrames:[`task-profiler`],unknownSite:`unknown`,anonymous:`anonymous`},skips:{query:`trace-skip`,layoutQuery:`trace-layout`,parts:[`fields`,`plane`,`graph`,`capture`,`pans`,`range`,`grid`],gridStyle:`.demo-plane-grid::before { animation: none !important; }`,smallRange:3},workerReport:{type:`flight`,everyMs:250},scrollBench:{mode:null,afterMs:4e3,everyMs:4,touchIdentifier:9001,sectionSelector:`[data-demo]`},placement:{query:`trace-under`,shareQuery:`trace-share`,viewportShare:.12,afterMs:2500,defaultShare:.5},names:{frame:`page frame`,touchStart:`touch start`,touchMove:`touch move`,touchEnd:`touch end`,displayStep:`display step`,stall:`page stall`,frameWork:`page frame work`,frameLayout:`page frame layout`,neededRows:`glass needed rows`,visibility:`page visibility`,resize:`viewport resize`,error:`page error`,rejection:`page rejection`,workerError:`worker error`,contextLost:`context lost`,contextRestored:`context restored`,surface:`surface`,issued:`issued`,dropped:`dropped`,captured:`captured`,arrived:`arrived`,shown:`shown`,posted:`posted`,received:`received`,deferred:`deferred`,throttled:`throttled`,drawn:`drawn`,settled:`settled`,gpuFrame:`gpu frame`,repaintTexels:`repaint kilotexels`,repaintGpu:`repaint gpu`,frostRefresh:`glass frost refresh`,groundFill:`glass ground fill`,bufferRows:`glass buffer rows`,previewPresent:`snapshot preview present`,previewGpuFrame:`snapshot preview gpu frame`,previewShow:`snapshot preview show`,previewGlassOnly:`snapshot preview glass only`,surfaceResize:`glass surface resize`,playheadPresent:`playhead present`,sendFailed:`trace send failed`,benchStart:`bench start`,benchSection:`bench section`,benchScroll:`bench scroll`,benchDone:`bench done`}},z=(e,t)=>`${e} ${t}`,De=(e,t)=>{let n=10**t;return Math.round(e*n)/n},Oe=({now:e,isEnabled:t,limit:n,timeDecimals:r,valueDecimals:i,noteLimit:a})=>{let o={events:[],dropped:0},s=e=>{o.events.length>=n?o.dropped+=1:o.events.push(e)},c=(n,r=0,i=null)=>{t()&&s({at:e(),name:n,value:r,note:i===null?null:i.slice(0,a)})};return{mark:c,take:()=>{let{events:e,dropped:t}=o;o.events=[],o.dropped=0;let n=e[0]?.at??0,a=[...new Set(e.map(({name:e})=>e))],s=new Map(a.map((e,t)=>[e,t]));return{base:n,names:a,dropped:t,events:e.map(({at:e,name:t,value:a,note:o})=>{let c=[De(e-n,r),s.get(t)??0,De(a,i)];return o===null?[...c]:[...c,o]})}},merge:({base:e,names:n,events:r,dropped:i})=>{if(t()){o.dropped+=i;for(let[t,i,a,o]of r)s({at:e+t,name:n[i]??``,value:a,note:o??null})}},follow:e=>e.listen((e,t)=>c(e,t))}},ke=()=>performance.timeOrigin+performance.now(),{eventLimit:Ae,timeDecimals:je,valueDecimals:B,noteLimit:V}=R,H=Oe({now:ke,isEnabled:L.isEnabled,limit:Ae,timeDecimals:je,valueDecimals:B,noteLimit:V});H.follow(L);let U=(e,t)=>(e%t+t)%t,W=(e,t)=>{let n=Math.floor(e.x/t),r=Math.floor(e.y/t);return{x:n,y:r,width:Math.ceil((e.x+e.width)/t)-n,height:Math.ceil((e.y+e.height)/t)-r}},Me=(e,t,n)=>{if(t<=1)return[...e];if(n<=0)return[];let r=[];for(let i of e){if(_e(i))continue;let e=Math.max(0,i.y),a=Math.min(n,i.y+i.height);if(a<=e)continue;let o=Math.floor(e/t)*t,s=Math.min(n,Math.ceil(a/t)*t);r.push({x:i.x,y:o,width:i.width,height:s-o})}return Se(r)},Ne=(e,t,n)=>{if(n<=0)return[];let r=[];for(let i of e){if(_e(i))continue;if(i.height>=n){r.push({x:i.x,y:0,width:i.width,height:n});continue}let e=U(i.y+t,n),a=Math.min(i.height,n-e),o=i.height-a;r.push({x:i.x,y:e,width:i.width,height:a}),o>0&&r.push({x:i.x,y:0,width:i.width,height:o})}return r},Pe=(e,t)=>{let n={grid:{columns:0,rows:0,taps:0},ringRow:0},r={source:Ce(e),across:Ce(e),blurred:Ce(e)},i=()=>({x:0,y:0,width:n.grid.columns,height:n.grid.rows}),a=()=>t?.wrap??n.ringRow>0,o=e=>I(e,i()),s=e=>{let t=Math.max(0,e.x),r=Math.min(n.grid.columns,e.x+e.width);return r>t&&e.height>0?{x:t,y:e.y,width:r-t,height:e.height}:null},c=e=>{if(!a()){let t=o(e);return t?[t]:[]}let t=s(e);return t?Ne([t],0,n.grid.rows):[]},l=(e,t,n)=>c(ye(e,t,n)),u=e=>{if(e)for(let t of c(e))r.source.add(t);else{let e=i();_e(e)||r.source.add(e)}},d=e=>{n.grid=e,n.ringRow=0,r.source.clear(),r.across.clear(),r.blurred.clear(),u(null)},f=e=>{let{columns:a,rows:o,taps:s}=n.grid;if(o<=0||a<=0||e===0)return;let c=n.ringRow,l=U(c+e,o);if(n.ringRow=l,Math.abs(e)>=o){r.source.add(i());return}let u=e>0?c:l,d=Math.abs(e);for(let e of Ne([{x:0,y:u,width:a,height:d}],0,o))r.source.add(e);if(t?.wrap===void 0&&c===0!=(l===0)&&s>0){let e=Math.min(s,o);r.blurred.add({x:0,y:0,width:a,height:e}),r.blurred.add({x:0,y:o-e,width:a,height:e})}},p=(e,t)=>t.flatMap(t=>e.takeWithin(t));return{resize:d,invalidate:u,shiftRows:f,plan:e=>{let{taps:t}=n.grid,i=p(r.source,e.flatMap(e=>l(e,t,t)));for(let e of i)for(let n of l(e,t,0))r.across.add(n);let a=p(r.across,e.flatMap(e=>l(e,0,t)));for(let e of a)for(let n of l(e,0,t))r.blurred.add(n);return{source:i,across:a,blurred:p(r.blurred,e.flatMap(c))}},grid:()=>n.grid,ringRow:()=>n.ringRow}},Fe={origin:{x:0,y:0},size:{width:0,height:0},texels:{width:0,height:0}},Ie=(e,t)=>({origin:{x:e.x,y:e.y},size:{width:e.width,height:e.height},texels:{width:Math.ceil(e.width/t),height:Math.ceil(e.height/t)}}),Le=(e,t)=>e.texels.width!==t.texels.width||e.texels.height!==t.texels.height,Re=(e,t)=>e.origin.x!==t.origin.x||e.origin.y!==t.origin.y||Le(e,t),ze=(e,t,n,r)=>ye(W({...t,x:t.x-e.origin.x,y:t.y-e.origin.y},n),r,r),Be=(e,t,n,r)=>Re(e,t)?null:ze(e,n,r,0),Ve=(e,t,n,r,i)=>{let a=I(ze(e,t,n,r),{x:0,y:0,width:e.texels.width,height:e.texels.height});return a?Ne([a],i,e.texels.height):[]},He=(e,t)=>{if(t<=0)return null;let n=e/t,r=Math.round(n);return Math.abs(n-r)<1e-6?r:null},G=({shapes:e,margin:t},n)=>{if(e.length===0)return null;let r=Math.min(...e.map(e=>e.x-e.width/2))-t,i=Math.max(...e.map(e=>e.x+e.width/2))+t,a=Math.max(n.top,Math.min(...e.map(e=>e.y-e.height/2))-t),o=Math.min(n.height,Math.max(...e.map(e=>e.y+e.height/2))+t);return{x:r,y:a,width:i-r,height:o-a}},Ue=(e,{pixels:t,scale:n})=>({x:Math.floor(e.x*n),y:t.height-Math.ceil((e.y+e.height)*n),width:Math.max(0,Math.ceil(e.width*n)+1),height:Math.ceil(e.height*n)+1}),We=e=>{let t=[];for(let n of e)t.push(...t.reduce((e,t)=>e.flatMap(e=>xe(e,t)),[n]));return t},Ge=(e,t)=>{let n={x:0,y:0,width:t.pixels.width,height:t.pixels.height},r=e.flatMap(e=>{let r=G(e,t.view),i=r&&I(Ue(r,t),n);return i&&!_e(i)?[i]:[]});return We(r)},Ke=(e,t,n)=>e.flatMap(e=>{let r=G(e,t);return r&&!_e(r)?[ye(r,n,n)]:[]}),qe=(e,t)=>{if(e.length===0)return null;let n=t-Math.max(...e.map(e=>e.y+e.height));return{top:n,rows:t-Math.min(...e.map(e=>e.y))-n}},Je=(e,t,n)=>Math.min(n,Math.ceil(e*t)),Ye=(e,t)=>t.top>=e.top&&t.top+t.rows<=e.top+e.rows,Xe=(e,t,n)=>{if(!e)return n;let r=t.findIndex(t=>Ye(t,e));return r<0?t.length-1:r},Ze=(e,t,{top:n,rows:r})=>e.map(e=>({...e,y:e.y-(t-n-r)})),Qe=(e,t)=>{if(t>32)throw RangeError(`Gaussian blur requires ${t} taps, exceeding shader limit 32`);let n=Math.max(0,t),r=Array.from({length:n+1},(t,n)=>n===0?1:Math.exp(-.5*n*n/(e*e))),i=(r[0]??1)+2*r.slice(1).reduce((e,t)=>e+t,0),a=r.map(e=>e/i),o=[],s=[];for(let e=1;e<=n;e+=2){let t=a[e]??0,r=e+1<=n?a[e+1]??0:0,i=t+r;o.push(i>0?e+r/i:e),s.push(i)}return{centerWeight:a[0]??1,offsets:o,weights:s}},$e=`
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
`,K=`
uniform vec2 articlePan;
${$e}
vec3 scene(vec2 p) {
  vec4 ink = articleInk(p + articlePan);
  return mix(sceneGround, ink.rgb, ink.a);
}
`,et=`#version 300 es
precision highp float;
out vec4 outColor;
uniform vec2 passOrigin;
uniform vec2 passSize;
uniform vec2 passTexels;
uniform int passSamples;
uniform vec4 passPhase;
uniform float blurGamma;
uniform vec2 passPan;
uniform float passRing;
${$e}
void main() {
  vec2 cell = passSize / passTexels;
  vec2 cellIndex = floor(gl_FragCoord.xy);
  vec2 phase = fract(vec2(dot(cellIndex, passPhase.xy), dot(cellIndex, passPhase.zw)));
  float physCenter = passTexels.y - gl_FragCoord.y;
  float logRow = (passRing > 0.0 ? mod(physCenter - passRing * passTexels.y, passTexels.y) : physCenter) - 0.5;
  vec2 corner = passOrigin + vec2(gl_FragCoord.x - 0.5, logRow) * cell;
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
}`,tt=`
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
`,nt=`
uniform float swirlAmount;
uniform float mergeRadius;
uniform vec2 dockTouch;
uniform float dockGlow;
uniform float buttonGlow;
uniform float dockLit;
uniform float buttonLit;
uniform vec2 buttonTouch;
uniform float buttonSpot;
uniform float swirlShare;
uniform float barEdgeScale;
uniform float barEdgeFalloff;
uniform float barBezel;
uniform float barAberration;
uniform float barFringe;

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
uniform int trackFrostLive;
uniform float trackFrostShare;
uniform vec2 trackCenter;
uniform vec2 trackSize;
uniform float trackCorner;
uniform float trackAlpha;
uniform vec3 trackLift;
uniform float trackGain;
uniform float trackCurve;
uniform float trackSaturation;
uniform float trackSoftness;
uniform float trackRefraction;
uniform float trackEdgeScale;
uniform int trackSharesFrost;
uniform float trackAberration;
uniform float trackFringe;
uniform vec3 trackShadow;
uniform vec3 trackDissolve;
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
uniform vec2 materialScale;

float inkShown() {
#ifdef GROUND_FILL
  return materialScale.x < 1.0 ? 0.0 : 1.0;
#else
  return 1.0;
#endif
}

const float uncornered = 1e9;

float segmentDistance(vec2 p, vec2 a, vec2 b) {
  vec2 along = b - a;
  return length(p - a - along * clamp(dot(p - a, along) / dot(along, along), 0.0, 1.0));
}

float bevelGleam(vec2 normal, float tilt, vec3 light) {
  vec3 surface = vec3(normal * sin(tilt), cos(tilt));
  return pow(max(dot(surface, light), 0.0), glassShinePower);
}

void glassFinishAffine(vec2 normal, float within, float amount, out float mul, out float add) {
  mul = 1.0;
  add = 0.0;
  if (amount <= 0.0) return;
  float reach = max(max(glassShadeEnd, glassSideShadeEnd), max(glassBevel, glassSheenDepth));
  if (within >= reach) {
    if (glassLight.z > 0.0) {
      add = (glassShine + glassGlint) * pow(glassLight.z, glassShinePower) * amount;
    }
    return;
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
    mul *= 1.0 - clamp(amount * darken, 0.0, 1.0);
  }
  if (within < glassSheenDepth) {
    float entry = facing > 0.0 ? pow(facing, glassShinePower) : 0.0;
    float exit = facing < 0.0 ? pow(-facing, glassShinePower) : 0.0;
    float carried = pow(1.0 - clamp(within / max(glassSheenDepth, 0.001), 0.0, 1.0), glassSheenFalloff);
    float sheen = (glassSheen * entry + glassExitSheen * exit) * carried;
    float s = clamp(sheen * amount, 0.0, 1.0);
    mul *= (1.0 - s);
    add = add * (1.0 - s) + s;
  }
  float gleam = 0.0;
  if (within < glassBevel) {
    float tilt = pow(1.0 - clamp(within / max(glassBevel, 0.001), 0.0, 1.0), glassBevelCurve) * 1.5707963;
    gleam = glassShine * bevelGleam(normal, tilt, glassLight) + glassGlint * bevelGleam(normal, tilt, vec3(-glassLight.xy, glassLight.z));
  } else if (glassLight.z > 0.0) {
    gleam = (glassShine + glassGlint) * pow(glassLight.z, glassShinePower);
  }
  add += gleam * amount;
}

vec3 glassFinish(vec3 seen, vec2 normal, float within, float amount) {
  if (amount <= 0.0) return seen;
  float mul;
  float add;
  glassFinishAffine(normal, within, amount, mul, add);
  return min(seen * mul + add, vec3(1.0));
}

float glassHairline(vec2 normal, float outside) {
  if (inkShown() <= 0.0 || outside <= -0.5 || outside >= max(glassEdgeWidth, 0.001)) return 0.0;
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
  return (1.0 - max(trackDissolve.y, appearDissolve.y)) * trackRefraction;
}

vec2 barLens() {
  return vec2(barEdgeScale, barAberration);
}

vec2 trackLens() {
  return vec2(trackEdgeScale, trackAberration);
}

vec3 boundedFringe(vec3 split, vec3 middle, float limit) {
  return middle + clamp(split - middle, -limit, limit);
}

void glassRefraction(vec2 p, vec2 normal, float within, float radius, float bend, vec2 lens, out vec2 shiftGreen, out float spread, out float edge) {
  float band = clamp(barBezel, 1.0, radius);
  edge = 1.0 - clamp(within / band, 0.0, 1.0);
  shiftGreen = vec2(0.0);
  spread = 0.0;
  if (edge > 0.0 && bend > 0.0) {
    float curve = pow(edge, barEdgeFalloff);
    float pull = radius * (lens.x - 1.0) * curve * bend;
    spread = lens.y * curve * bend;
    vec2 tangent = vec2(-normal.y, normal.x);
    float swirl = swirlAmount != 0.0 ? swirlAmount * sin(dot(p, tangent) / max(radius, 1.0) * 3.14159) * curve : 0.0;
    shiftGreen = normal * pull + tangent * swirl * pull * swirlShare;
  }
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
  return clamp(0.5 - d, 0.0, 1.0) * alertGlyph.x * inkShown();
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
`,rt=e=>`#version 300 es
${e}
precision highp float;
out vec4 outColor;
${tt}
${K}
${nt}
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
uniform float fringeReach;
uniform vec2 plainGrow;
uniform float dockBarLift;
uniform vec4 pressLight;
uniform float pressSpot;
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
uniform float barCenterScale;
uniform int frostLive;
uniform float frostShare;
uniform sampler2D frostTexture;
uniform vec2 frostOrigin;
uniform vec2 frostSize;
uniform float frostRing;
uniform sampler2D trackFrostTexture;
uniform vec2 trackFrostOrigin;
uniform vec2 trackFrostSize;
uniform vec4 trackGroove;
uniform float trackFillEnd;
uniform vec4 trackFill;
uniform vec4 trackGrooveColor;
uniform float appearAlpha;

const int barMaterial = 0;
const int trackMaterial = 1;

vec4 surfaceAt(vec2 at) {
  return vec4(scene(at / scale), 1.0);
}

vec3 frostedBehind(vec2 base, vec2 shiftRed, vec2 shiftGreen, vec2 shiftBlue, float spread, float fringe, int material) {
  bool isTrack = material == trackMaterial && trackSharesFrost == 0;
  vec2 origin = isTrack ? trackFrostOrigin : frostOrigin;
  vec2 span = isTrack ? trackFrostSize : frostSize;
  float ring = isTrack ? 0.0 : frostRing;
  if (spread > 0.0) {
    vec2 pR = ((base + shiftRed) / scale - origin) / span;
    vec2 pG = ((base + shiftGreen) / scale - origin) / span;
    vec2 pB = ((base + shiftBlue) / scale - origin) / span;
    float vR = ring > 0.0 ? fract(1.0 - (pR.y + ring)) : 1.0 - pR.y;
    float vG = ring > 0.0 ? fract(1.0 - (pG.y + ring)) : 1.0 - pG.y;
    float vB = ring > 0.0 ? fract(1.0 - (pB.y + ring)) : 1.0 - pB.y;
    if (isTrack) {
      vec3 middle = texture(trackFrostTexture, vec2(pG.x, vG)).rgb;
      return boundedFringe(vec3(texture(trackFrostTexture, vec2(pR.x, vR)).r, middle.g, texture(trackFrostTexture, vec2(pB.x, vB)).b), middle, fringe);
    }
    vec3 middle = texture(frostTexture, vec2(pG.x, vG)).rgb;
    return boundedFringe(vec3(texture(frostTexture, vec2(pR.x, vR)).r, middle.g, texture(frostTexture, vec2(pB.x, vB)).b), middle, fringe);
  }
  vec2 pG = ((base + shiftGreen) / scale - origin) / span;
  float vG = ring > 0.0 ? fract(1.0 - (pG.y + ring)) : 1.0 - pG.y;
  return isTrack ? texture(trackFrostTexture, vec2(pG.x, vG)).rgb : texture(frostTexture, vec2(pG.x, vG)).rgb;
}

vec3 softenedBehind(vec2 base, vec2 shiftRed, vec2 shiftGreen, vec2 shiftBlue, float spread, float fringe, float softness) {
  bool sharp = softness == 0.0;
  int taps = sharp ? 1 : 4;
  int channels = spread > 0.0 ? 3 : 1;
  vec3 seen = vec3(0.0);
  for (int tap = 0; tap < taps; tap += 1) {
    vec2 nudge = vec2(tap < 2 ? -softness : softness, tap == 0 || tap == 2 ? -softness : softness);
    vec3 tapped = vec3(0.0);
    vec3 middle = vec3(0.0);
    for (int channel = 0; channel < channels; channel += 1) {
      vec2 shift = channels == 1 || channel == 1 ? shiftGreen : channel == 0 ? shiftRed : shiftBlue;
      vec2 at = base + shift;
      if (!sharp) at += nudge;
      vec3 sampled = scene(at / scale);
      if (channels == 1 || channel == 1) middle = sampled;
      if (channels == 1) tapped = sampled;
      else tapped[channel] = sampled[channel];
    }
    tapped = boundedFringe(tapped, middle, fringe);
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

vec2 lensOf(int material) {
  if (material == trackMaterial) return trackLens();
  return barLens();
}

float fringeOf(int material) {
  if (material == trackMaterial) return trackFringe;
  return barFringe;
}

float frostShareOf(int material) {
  if (material == trackMaterial && trackSharesFrost == 0) return trackFrostShare;
  return frostShare;
}

bool isFrostLive(int material) {
  if (material == trackMaterial && trackSharesFrost == 0) return trackFrostLive == 1;
  return frostLive == 1;
}

vec3 glassBody(vec2 at, vec2 shapeCenter, vec2 normal, float d, float radius, vec2 touch, float glow, float lit, float spot, float barLiftShare, float finish, float bend, int material) {
  vec2 p = at - shapeCenter;
  float within = max(-d, 0.0);
  vec2 inner = barCenterScale == 1.0 || bend == 0.0 ? p : p + normal * (radius - within) * (1.0 / barCenterScale - 1.0) * bend;
  vec2 shiftGreen;
  float spread;
  float edge;
  glassRefraction(p, normal, within, radius, bend, lensOf(material), shiftGreen, spread, edge);
  vec2 shiftRed = spread > 0.0 ? shiftGreen * (1.0 - spread) : vec2(0.0);
  vec2 shiftBlue = spread > 0.0 ? shiftGreen * (1.0 + spread) : vec2(0.0);
  vec2 base = shapeCenter + inner;
  float softness = material == trackMaterial ? trackSoftness + trackSoftening() * trackDissolve.z : barSoftness + appearDissolve.x * appearDissolve.z;
  float fringe = fringeOf(material);
  vec3 seen = isFrostLive(material) ? frostedBehind(base, shiftRed, shiftGreen, shiftBlue, spread, fringe, material) : softenedBehind(base, shiftRed, shiftGreen, shiftBlue, spread, fringe, softness);
  float frostedShare = frostShareOf(material);
  if (frostedShare < 1.0 && isFrostLive(material)) {
    seen = mix(softenedBehind(base, shiftRed, shiftGreen, shiftBlue, spread, fringe, softness), seen, frostedShare);
  }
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
  return (filled + grooved * (1.0 - filled.a)) * inkShown();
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

#ifdef GROUND_READ
uniform sampler2D groundTexture;

vec4 overTrackInk(vec4 ground, vec2 here) {
  if (trackSize.x <= 0.0) return ground;
  vec2 trackNormal;
  float trackDistance = shapeDistance(here - trackCenter, trackSize * 0.5, trackCorner, trackNormal);
  float softening = trackSoftening();
  float cover = insetCover(trackDistance, softening) * trackAlpha;
  if (cover <= 0.0) return ground;
  vec4 ink = trackInkAt(here, softening) * cover;
  return vec4(ink.rgb + ground.rgb * (1.0 - ink.a), ground.a);
}

vec4 overAlertGlyph(vec4 ground, vec2 here) {
  if (!hasAlert() || alertGlyph.x <= 0.0) return ground;
  float glyph = alertGlyphCover(here);
  if (glyph <= 0.0) return ground;
  NavShape shape = navShapeAt(here);
  float fade = mix(alertFade.x, 1.0, shape.navShare);
  float softening = appearDissolve.x + alertFade.y * (1.0 - shape.navShare);
  float cover = insetCover(shape.d, softening) * fade;
  return vec4(mix(ground.rgb, alertInk, glyph * cover), ground.a);
}

float navRimAt(vec2 here, float nearest) {
  float reach = glassEdgeWidth + mergeRadius + 1.0;
  if (nearest <= -reach || nearest >= reach) return 0.0;
  NavShape shape = navShapeAt(here);
  float fade = mix(alertFade.x, 1.0, shape.navShare);
  float softening = appearDissolve.x + alertFade.y * (1.0 - shape.navShare);
  return glassHairline(shape.normal, shape.d) * (glassEdgeWidth / (glassEdgeWidth + softening)) * fade;
}

float trackRimAt(vec2 here) {
  if (trackSize.x <= 0.0) return 0.0;
  vec2 trackNormal;
  float trackDistance = shapeDistance(here - trackCenter, trackSize * 0.5, trackCorner, trackNormal);
  return glassHairline(trackNormal, trackDistance) * trackAlpha * (glassEdgeWidth / (glassEdgeWidth + trackSoftening()));
}

vec4 overRims(vec4 ground, vec2 here, float dockDistance, float buttonDistance) {
  float nearest = min(dockDistance, buttonDistance);
  if (hasAlert()) {
    vec2 alertNormal;
    nearest = min(nearest, alertDistance(here, alertNormal));
  }
  float rim = navRimAt(here, nearest) + trackRimAt(here);
  if (rim <= 0.0) return ground;
  if (ground.a >= 0.999) return vec4(max(ground.rgb - rim, vec3(0.0)), 1.0);
  vec3 under = scene(here / scale);
  vec3 seen = max(under * (1.0 - ground.a) + ground.rgb - rim * appearAlpha, vec3(0.0));
  vec3 gone = (under - seen) / max(under, vec3(0.004));
  return vec4(0.0, 0.0, 0.0, clamp(max(gone.r, max(gone.g, gone.b)), 0.0, 1.0));
}

void main() {
  vec2 here = vec2(gl_FragCoord.x, view.y * scale - gl_FragCoord.y);
  vec2 dockHalf = dockSize * 0.5;
  vec2 buttonHalf = buttonSize * 0.5;
  float dockDistance = capsule(here - dockCenter, dockHalf, min(min(dockHalf.x, dockHalf.y), dockCorner));
  float buttonDistance = capsule(here - buttonCenter, buttonHalf, min(buttonHalf.x, buttonHalf.y));
  vec4 material = texture(groundTexture, gl_FragCoord.xy * materialScale / vec2(textureSize(groundTexture, 0)));
  vec4 inked = materialScale.x < 1.0 ? overRims(overAlertGlyph(overTrackInk(material, here), here), here, dockDistance, buttonDistance) : material;
  vec4 ground = overPill(inked, here);
  if (min(dockDistance, buttonDistance) >= 1.0) {
    outColor = ground;
    return;
  }
  vec4 icons = iconsAt(here, pillCoverage(here), dockDistance, buttonDistance);
  outColor = icons + ground * (1.0 - icons.a);
}
#else
void main() {
#ifdef GROUND_FILL
  vec2 fragment = gl_FragCoord.xy / materialScale;
#else
  vec2 fragment = gl_FragCoord.xy;
#endif
  vec2 p = vec2(fragment.x / scale, view.y - fragment.y / scale);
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
}
#endif`,it=rt(``),at=rt(`#define NO_LENS`),ot=rt(`#define GROUND_FILL`),st=rt(`#define NO_LENS
#define GROUND_READ`),ct=`#version 300 es
precision highp float;
layout(location = 0) out vec4 outOptics;
layout(location = 1) out vec4 outMul;
layout(location = 2) out vec4 outAdd;
uniform vec2 bakeOrigin;
uniform float bakeHeight;
uniform float bakeShadow;
uniform float bakeHollowTrack;
${tt}
${nt}

void main() {
  vec2 here = vec2(bakeOrigin.x + gl_FragCoord.x, bakeOrigin.y + bakeHeight - gl_FragCoord.y);
  NavShape shape = navShapeAt(here);
  float fade = mix(alertFade.x, 1.0, shape.navShare);
  float navSoftening = appearDissolve.x + alertFade.y * (1.0 - shape.navShare);
  float navShown = insetCover(shape.d, navSoftening) * fade;
  float navRimScale = glassEdgeWidth / (glassEdgeWidth + navSoftening);
  float navRim = glassHairline(shape.normal, shape.d) * navRimScale * fade;

  vec2 trackNormal = vec2(0.0, 1.0);
  float trackDistance = 1.0;
  float trackCover = 0.0;
  float trackRim = 0.0;
  float trackShade = 0.0;
  float trackRadius = 0.0;
  float trackRimScale = 1.0;
  if (trackSize.x > 0.0) {
    vec2 trackHalf = trackSize * 0.5;
    trackRadius = min(min(trackHalf.x, trackHalf.y), trackCorner);
    trackDistance = shapeDistance(here - trackCenter, trackHalf, trackCorner, trackNormal);
    float tSoftening = trackSoftening();
    trackRimScale = glassEdgeWidth / (glassEdgeWidth + tSoftening);
    trackCover = insetCover(trackDistance, tSoftening) * trackAlpha;
    trackRim = glassHairline(trackNormal, trackDistance) * trackAlpha * trackRimScale;
    if (bakeShadow > 0.5) {
      float resting = clamp(0.5 - trackDistance, 0.0, 1.0);
      float castD = capsule(here - trackCenter - vec2(0.0, trackShadow.z), trackHalf, trackRadius);
      trackShade = trackShadow.x * trackAlpha * (1.0 - gaussianEdge(castD / max(trackShadow.y, 0.001))) * (1.0 - resting);
    }
  }
  float barShade = bakeShadow > 0.5 ? barCast(here) : 0.0;

  if (navShown > 0.0) {
    float within = max(-shape.d, 0.0);
    vec2 shiftGreen;
    float spread;
    float edge;
    glassRefraction(here - shape.center, shape.normal, within, shape.radius, 1.0 - appearDissolve.y, barLens(), shiftGreen, spread, edge);
    float mul;
    float finishAdd;
    glassFinishAffine(shape.normal, within, navRimScale, mul, finishAdd);
    vec3 addFinal = vec3(finishAdd);
    if (alertGlyph.x > 0.0) {
      float glyph = alertGlyphCover(here);
      if (glyph > 0.0) {
        mul *= (1.0 - glyph);
        addFinal = addFinal * (1.0 - glyph) + alertInk * glyph;
      }
    }
    vec4 pill = pillAt(here);
    if (pill.a > 0.0) {
      mul *= (1.0 - pill.a);
      addFinal = pill.rgb + addFinal * (1.0 - pill.a);
    }
    vec4 icon = shape.d < 1.0 ? iconsAt(here, pillCoverage(here), shape.dockDistance, shape.buttonDistance) : vec4(0.0);
    if (icon.a > 0.0) {
      mul *= (1.0 - icon.a);
      addFinal = icon.rgb + addFinal * (1.0 - icon.a);
    }
    float shadowAlpha = bakeShadow > 0.5 ? clamp(1.0 - (1.0 - barShade * (1.0 - navShown)) * (1.0 - trackShade), 0.0, 1.0) : 0.0;
    outOptics = vec4(shiftGreen / scale, spread, navShown);
    outMul = vec4(mul, navShown < 1.0 ? navRim : 0.0, shadowAlpha, 0.25);
    outAdd = vec4(clamp(addFinal, 0.0, 1.0), shadowAlpha);
    return;
  }

  if (trackCover > 0.0) {
    float trackWithin = max(-trackDistance, 0.0);
    vec2 shiftGreen;
    float spread;
    float edge;
    glassRefraction(here - trackCenter, trackNormal, trackWithin, trackRadius, trackBend(), trackLens(), shiftGreen, spread, edge);
    float reach = max(max(glassShadeEnd, glassSideShadeEnd), max(glassBevel, glassSheenDepth));
    bool hollow = bakeHollowTrack > 0.5
      && trackFrostLive == 0
      && trackSharesFrost == 0
      && trackCover >= 1.0
      && edge <= 0.0
      && trackWithin >= reach
      && glassLight.z <= 0.0
      && trackSoftness == 0.0
      && trackGain == 1.0
      && trackCurve == 0.0
      && trackSaturation == 1.0
      && dot(trackLift, trackLift) == 0.0;
    if (hollow) {
      outOptics = vec4(0.0);
      outMul = vec4(0.0, 0.0, barShade, 0.0);
      outAdd = vec4(0.0, 0.0, 0.0, barShade);
      return;
    }
    float mul;
    float finishAdd;
    glassFinishAffine(trackNormal, trackWithin, trackRimScale, mul, finishAdd);
    float bodyShade = 1.0 - barShade;
    mul *= bodyShade;
    vec3 addFinal = vec3(finishAdd * bodyShade);
    float shadowAlpha = clamp(1.0 - (1.0 - trackShade) * (1.0 - barShade), 0.0, 1.0);
    outOptics = vec4(shiftGreen / scale, spread, trackCover);
    outMul = vec4(mul, trackCover < 1.0 ? trackRim : 0.0, shadowAlpha, 0.5);
    outAdd = vec4(clamp(addFinal, 0.0, 1.0), shadowAlpha);
    return;
  }

  float shadowAlpha = clamp(1.0 - (1.0 - trackShade) * (1.0 - barShade), 0.0, 1.0);
  float totalRim = clamp(navRim + trackRim, 0.0, 1.0);
  if (totalRim > 0.0) {
    outOptics = vec4(0.0, 0.0, totalRim, 0.0);
    outMul = vec4(0.0, totalRim, shadowAlpha, 0.75);
    outAdd = vec4(0.0, 0.0, 0.0, shadowAlpha);
    return;
  }

  outOptics = vec4(0.0);
  outMul = vec4(0.0, 0.0, shadowAlpha, 0.0);
  outAdd = vec4(0.0, 0.0, 0.0, shadowAlpha);
}`,lt=`#version 300 es
precision highp float;
out vec4 outColor;
uniform sampler2D restingOptics;
uniform sampler2D restingMul;
uniform sampler2D restingAdd;
uniform vec2 bakeOrigin;
uniform float bakeHeight;
uniform vec2 restingOffset;
uniform float scale;
${K}
uniform sampler2D frostTexture;
uniform vec2 frostOrigin;
uniform vec2 frostSize;
uniform float frostRing;
uniform vec3 barLift;
uniform float barGain;
uniform float barCurve;
uniform float barSaturation;
uniform vec3 trackLift;
uniform float trackGain;
uniform float trackCurve;
uniform float trackSaturation;
uniform int trackSharesFrost;
uniform float frostShare;
uniform sampler2D trackFrostTexture;
uniform vec2 trackFrostOrigin;
uniform vec2 trackFrostSize;
uniform int trackFrostLive;
uniform float trackFrostShare;
uniform float barFringe;
uniform float trackFringe;

vec3 boundedFringe(vec3 split, vec3 middle, float limit) {
  return middle + clamp(split - middle, -limit, limit);
}

vec3 toneWith(vec3 seen, vec3 lift, float gain, float curve, float saturation) {
  vec3 weights = vec3(0.2126, 0.7152, 0.0722);
  float luma = dot(seen, weights);
  vec3 toned = seen + lift + luma * (gain - curve * luma) - luma;
  float tonedLuma = dot(toned, weights);
  return clamp(vec3(tonedLuma) + (toned - vec3(tonedLuma)) * saturation, 0.0, 1.0);
}

float frostV(float py) {
  return frostRing > 0.0 ? fract(1.0 - (py + frostRing)) : 1.0 - py;
}

vec3 unfrosted(vec2 p, vec2 shiftG, float spread, float fringe) {
  vec3 middle = scene(p + shiftG);
  if (spread <= 0.0) return middle;
  return boundedFringe(vec3(scene(p + shiftG * (1.0 - spread)).r, middle.g, scene(p + shiftG * (1.0 + spread)).b), middle, fringe);
}

vec3 wholeFrost(vec2 p, vec2 shiftG, float spread, float fringe) {
  vec2 pG = (p + shiftG - frostOrigin) / frostSize;
  vec3 middle = texture(frostTexture, vec2(pG.x, frostV(pG.y))).rgb;
  if (spread <= 0.0) return middle;
  vec2 pR = (p + shiftG * (1.0 - spread) - frostOrigin) / frostSize;
  vec2 pB = (p + shiftG * (1.0 + spread) - frostOrigin) / frostSize;
  return boundedFringe(vec3(texture(frostTexture, vec2(pR.x, frostV(pR.y))).r, middle.g, texture(frostTexture, vec2(pB.x, frostV(pB.y))).b), middle, fringe);
}

vec3 frosted(vec2 p, vec2 shiftG, float spread, float fringe) {
  vec3 whole = wholeFrost(p, shiftG, spread, fringe);
  if (frostShare >= 1.0) return whole;
  return mix(unfrosted(p, shiftG, spread, fringe), whole, frostShare);
}

vec3 trackFrostAt(vec2 at) {
  vec2 placed = (at - trackFrostOrigin) / trackFrostSize;
  return texture(trackFrostTexture, vec2(placed.x, 1.0 - placed.y)).rgb;
}

vec3 trackFrosted(vec2 p, vec2 shiftG, float spread, float fringe) {
  vec3 whole = trackFrostAt(p + shiftG);
  if (spread > 0.0) {
    whole = boundedFringe(vec3(trackFrostAt(p + shiftG * (1.0 - spread)).r, whole.g, trackFrostAt(p + shiftG * (1.0 + spread)).b), whole, fringe);
  }
  if (trackFrostShare >= 1.0) return whole;
  return mix(unfrosted(p, shiftG, spread, fringe), whole, trackFrostShare);
}

void main() {
  ivec2 coord = ivec2(gl_FragCoord.x + restingOffset.x, gl_FragCoord.y - restingOffset.y);
  vec4 m = texelFetch(restingMul, coord, 0);
  if (m.a < 0.125) {
    outColor = vec4(0.0, 0.0, 0.0, m.b);
    return;
  }
  vec2 p = vec2(bakeOrigin.x + gl_FragCoord.x, bakeOrigin.y + bakeHeight - gl_FragCoord.y) / scale;
  if (m.a > 0.625) {
    vec3 under = scene(p);
    vec3 shaded = max(under * (1.0 - m.b) - m.g, vec3(0.0));
    vec3 gone = (under - shaded) / max(under, vec3(0.004));
    outColor = vec4(0.0, 0.0, 0.0, clamp(max(gone.r, max(gone.g, gone.b)), 0.0, 1.0));
    return;
  }
  vec4 opt = texelFetch(restingOptics, coord, 0);
  vec4 a = texelFetch(restingAdd, coord, 0);
  vec2 shiftG = opt.xy;
  float spread = opt.z;
  vec3 seen;
  if (m.a < 0.375) {
    seen = toneWith(frosted(p, shiftG, spread, barFringe), barLift, barGain, barCurve, barSaturation);
  } else if (trackSharesFrost == 1) {
    seen = toneWith(frosted(p, shiftG, spread, trackFringe), trackLift, trackGain, trackCurve, trackSaturation);
  } else if (trackFrostLive == 1) {
    seen = toneWith(trackFrosted(p, shiftG, spread, trackFringe), trackLift, trackGain, trackCurve, trackSaturation);
  } else {
    seen = unfrosted(p, shiftG, spread, trackFringe);
    if (trackGain != 1.0 || trackCurve != 0.0 || trackSaturation != 1.0 || dot(trackLift, trackLift) > 0.0) {
      seen = toneWith(seen, trackLift, trackGain, trackCurve, trackSaturation);
    }
  }
  vec3 body = min(seen * m.r + a.rgb, vec3(1.0));
  float cover = opt.w;
  if (cover >= 1.0) {
    outColor = vec4(body, 1.0);
    return;
  }
  float darken = m.b;
  if (m.g > 0.0) {
    vec3 under = scene(p);
    vec3 shaded = max(under * (1.0 - darken) - m.g, vec3(0.0));
    vec3 gone = (under - shaded) / max(under, vec3(0.004));
    darken = clamp(max(gone.r, max(gone.g, gone.b)), 0.0, 1.0);
  }
  outColor = vec4(body * cover, cover + darken * (1.0 - cover));
}`,ut=(e,t,n)=>{let r=e.angle*Math.PI/t.halfTurnDegrees,i=e.elevation*Math.PI/t.halfTurnDegrees;return[[`glassLightAxis`,Math.sin(r),-Math.cos(r)],[`glassLight`,Math.sin(r)*Math.cos(i),-Math.cos(r)*Math.cos(i),Math.sin(i)],[`glassBevel`,e.bevelWidth*n],[`glassBevelCurve`,e.bevelCurve],[`glassShine`,e.shine],[`glassShinePower`,e.shinePower],[`glassGlint`,e.glint],[`glassEdge`,e.edge],[`glassEdgeCap`,e.edgeCap],[`glassEdgeWidth`,e.edgeWidth*n],[`glassEdgeFocus`,e.edgeFocus],[`glassShade`,e.shade],[`glassShadeStart`,e.shadeStart*n],[`glassShadePeak`,e.shadePeak*n],[`glassShadeEnd`,e.shadeEnd*n],[`glassSideShade`,e.sideShade],[`glassSideShadeStart`,e.sideShadeStart*n],[`glassSideShadeEnd`,e.sideShadeEnd*n],[`glassSheen`,e.sheen],[`glassExitSheen`,e.exitSheen],[`glassSheenDepth`,e.sheenDepth*n],[`glassSheenFalloff`,e.sheenFalloff]]},dt=`#version 300 es
precision highp float;
out vec4 outColor;
${tt}
${nt}
const int switchLimit = 2;
uniform int switchCount;
uniform vec3 switchGround;
uniform vec4 switchTrack[switchLimit];
uniform vec4 switchTint[switchLimit];
uniform vec4 switchThumb[switchLimit];
uniform vec4 switchLens[switchLimit];
uniform vec4 switchShadow[switchLimit];
uniform vec3 thumbColor;
uniform vec2 lensCenterScale;
uniform float lensFlare;
uniform float lensFinish;
uniform vec2 lensRimPull;
uniform vec2 lensSpecular;
uniform float lensWash;
uniform float lensHairline;
uniform vec2 lensEdgeShade;

vec4 trackInk(int index, vec2 at) {
  vec2 halfSize = switchTrack[index].zw * 0.5;
  float cover = clamp(0.5 - capsule(at - switchTrack[index].xy, halfSize, halfSize.y), 0.0, 1.0);
  return switchTint[index] * cover;
}

vec3 sceneAt(vec2 at) {
  vec3 seen = switchGround;
  for (int index = 0; index < switchCount; index += 1) {
    vec4 ink = trackInk(index, at);
    seen = ink.rgb + seen * (1.0 - ink.a);
  }
  return seen;
}

vec4 switchLayer(int index, vec2 here) {
  vec4 layer = trackInk(index, here);
  vec2 halfSize = switchThumb[index].zw * 0.5;
  float radius = min(halfSize.x, halfSize.y);
  vec2 p = here - switchThumb[index].xy;
  vec2 normal;
  float d = shapeDistance(p, halfSize, radius, normal);
  float coverage = clamp(0.5 - d, 0.0, 1.0);
  vec3 shadow = switchShadow[index].xyz;
  float dropDistance = capsule(p - vec2(0.0, shadow.z), halfSize, radius);
  float shade = shadow.x * (1.0 - gaussianEdge(dropDistance / max(shadow.y, 0.001))) * (1.0 - coverage);
  layer = vec4(layer.rgb * (1.0 - shade), layer.a + (1.0 - layer.a) * shade);
  if (coverage <= 0.0) return layer;
  float clear = switchLens[index].x;
  float bend = switchLens[index].y;
  float within = max(-d, 0.0);
  vec2 inner = p * mix(vec2(1.0), 1.0 / lensCenterScale, bend * smoothstep(0.0, lensFlare, within));
  float rimShare = 1.0 - clamp(within / max(lensRimPull.y, 1.0), 0.0, 1.0);
  vec3 seen = sceneAt(switchThumb[index].xy + inner - normal * lensRimPull.x * rimShare * rimShare * bend);
  seen += (1.0 - seen) * lensWash * clear;
  seen *= 1.0 - lensEdgeShade.x * abs(normal.x) * (1.0 - smoothstep(0.0, lensEdgeShade.y, within)) * clear;
  vec3 lens = glassFinish(seen, normal, within, clear * lensFinish);
  float glint = smoothstep(scale * 0.5, scale * 1.5, within) * (1.0 - smoothstep(scale * 1.5, lensSpecular.y, within));
  lens += (1.0 - lens) * lensSpecular.x * glint * abs(normal.y) * clear;
  lens *= 1.0 - lensHairline * (1.0 - smoothstep(0.0, scale, within)) * clear;
  vec3 body = mix(thumbColor, lens, clear);
  return mix(layer, vec4(body, 1.0), coverage);
}

void main() {
  vec2 here = vec2(gl_FragCoord.x, view.y * scale - gl_FragCoord.y);
  vec4 color = vec4(0.0);
  for (int index = 0; index < switchCount; index += 1) {
    vec4 layer = switchLayer(index, here);
    color = layer + color * (1.0 - layer.a);
  }
  outColor = color;
}`,ft=(e,t)=>{let n=e.createTexture(),r=e.createFramebuffer(),i={size:{width:0,height:0}};return{buffer:r,reserve:({width:a,height:o})=>{(i.size.width!==a||i.size.height!==o)&&(i.size={width:a,height:o},e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,a,o,0,e.RGBA,e.UNSIGNED_BYTE,null),e.bindFramebuffer(e.FRAMEBUFFER,r),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,n,0),e.bindFramebuffer(e.FRAMEBUFFER,null))},dispose:()=>{e.deleteFramebuffer(r),e.deleteTexture(n)}}},pt=e=>{let t=/* @__PURE__ */ new Map,n={changed:!0,filled:!1},r=(e,n)=>{let r=t.get(e);return r!==void 0&&r.length===n.length&&r.every((e,t)=>e===n[t])};return{note:(i,a)=>{e.has(i)||r(i,a)||(t.set(i,[...a]),n.changed=!0)},invalidate:()=>{n.changed=!0},settle:()=>{let e=!n.changed;return n.changed=!1,e||(n.filled=!1),{steady:e,filled:n.filled}},fill:()=>{n.filled=!0}}},mt=(e,t,n)=>{e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE)},ht=(e,t)=>{let n=Math.max(1,e.height),r=Math.max(1,e.width);if(!t||t.width<=0||t.height<=0)return{size:{width:r,height:n},button:{stage:e,packed:{x:0,y:0,width:r,height:n}},track:null};let i=Math.max(1,t.width),a=Math.max(1,t.height);return{size:{width:r+i,height:Math.max(n,a)},button:{stage:e,packed:{x:0,y:0,width:r,height:n}},track:{stage:t,packed:{x:r,y:0,width:i,height:a}}}},gt=(e,t)=>{if(!e.getExtension(`EXT_color_buffer_float`))return null;let n=e.createTexture(),r=e.createTexture(),i=e.createTexture(),a=e.createFramebuffer(),o={size:{width:0,height:0}};return{reserve:({width:s,height:c})=>{(o.size.width!==s||o.size.height!==c)&&(o.size={width:s,height:c},mt(e,t.optics,n),e.texImage2D(e.TEXTURE_2D,0,e.RGBA16F,s,c,0,e.RGBA,e.HALF_FLOAT,null),mt(e,t.mul,r),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,s,c,0,e.RGBA,e.UNSIGNED_BYTE,null),mt(e,t.add,i),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,s,c,0,e.RGBA,e.UNSIGNED_BYTE,null),e.bindFramebuffer(e.FRAMEBUFFER,a),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,n,0),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT1,e.TEXTURE_2D,r,0),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT2,e.TEXTURE_2D,i,0),e.bindFramebuffer(e.FRAMEBUFFER,null))},bindForBake:()=>{e.bindFramebuffer(e.FRAMEBUFFER,a),e.drawBuffers([e.COLOR_ATTACHMENT0,e.COLOR_ATTACHMENT1,e.COLOR_ATTACHMENT2])},finishBake:()=>{e.drawBuffers([e.COLOR_ATTACHMENT0]),e.bindFramebuffer(e.FRAMEBUFFER,null)},dispose:()=>{e.deleteFramebuffer(a),e.deleteTexture(n),e.deleteTexture(r),e.deleteTexture(i)},units:t}},_t={plain:[`glass`,`bar`,`frostSource`,`frostBlur`],layered:[`bar`,`frostSource`,`frostBlur`,`groundFill`,`groundRead`,`restingBake`,`restingScroll`],switches:[`switches`]},vt={plain:!0,layered:!1,switches:!1},yt=(e,t)=>e.length===t.length&&e.every((e,n)=>e===t[n]),bt=()=>{let e=/* @__PURE__ */ new Map,t={version:0};return{write:(n,r,i)=>{let a=e.get(n);return a&&a.kind===r&&yt(a.values,i)?!1:(t.version+=1,e.set(n,{version:t.version,kind:r,values:[...i]}),!0)},follow:n=>{let r={version:0};return()=>{for(let[t,i]of e){if(i.version<=r.version)continue;let e=n.locate(t);e&&n.upload(e,i.kind,i.values)}r.version=t.version}}}},q=(e,t,n)=>Math.min(n,Math.max(t,e)),J={underlay:0,restingOptics:1,labels:2,restingMul:3,restingAdd:4,frost:6,frostSource:7,trackFrost:8,trackFrostSource:9,frostAcross:11,trackFrostAcross:12,ground:14},xt={name:`position`,location:0},St={x:0,y:0,width:1,height:1},Ct=/* @__PURE__ */ new Set(/* @__PURE__ */ `contentScroll.contentBounds.contentRest.contentPlace.contentFlex.contentFlexFrom.iconOrigin.iconTexel.pillCenter.pillSize.pillRadius.pillRim.pillAlpha.pillColor.pillRimColor.pillGradient.center.size.strength.presence.shadow.shadowRadius.shadowOffset.shadowBand.passOrigin.passSize.passTexels.passPan.passSamples.passPhase.blurTexture.blurAxis.blurGamma.blurCenterWeight.blurPairCount.blurOffsets[0].blurWeights[0].passRing.blurInvGamma.blurWrapY.frostRing.bakeOrigin.bakeHeight.bakeShadow.bakeHollowTrack.restingOffset.restingOptics.restingMul.restingAdd`.split(`.`)),wt={antialias:!1,alpha:!0,premultipliedAlpha:!0,preserveDrawingBuffer:!1,depth:!1,stencil:!1,powerPreference:`high-performance`},Tt={alpha:1,blur:0,blurShare:0,tapShare:0},Et={bar:{texture:`frostTexture`,origin:`frostOrigin`,size:`frostSize`,gamma:`frostGamma`},track:{texture:`trackFrostTexture`,origin:`trackFrostOrigin`,size:`trackFrostSize`,gamma:`trackFrostGamma`}},Dt=.2,Ot=e=>t=>t.getContext(`webgl2`,{...wt,desynchronized:e}),kt={glass:it,bar:at,frostSource:et,frostBlur:`#version 300 es
precision highp float;
out vec4 outColor;
uniform vec2 passTexels;
uniform sampler2D blurTexture;
uniform vec2 blurAxis;
uniform float blurCenterWeight;
uniform int blurPairCount;
uniform float blurOffsets[16];
uniform float blurWeights[16];
uniform float blurInvGamma;
uniform float blurWrapY;

vec2 blurUv(vec2 uv) {
  return blurWrapY > 0.5 ? vec2(uv.x, fract(uv.y)) : uv;
}

void main() {
  vec2 texel = 1.0 / passTexels;
  vec2 uv = gl_FragCoord.xy * texel;
  vec2 stepUv = blurAxis * texel;
  vec3 sum = texture(blurTexture, uv).rgb * blurCenterWeight;
  for (int index = 0; index < blurPairCount; index += 1) {
    vec2 delta = stepUv * blurOffsets[index];
    sum += (texture(blurTexture, blurUv(uv + delta)).rgb + texture(blurTexture, blurUv(uv - delta)).rgb) * blurWeights[index];
  }
  vec3 outRgb = blurInvGamma <= 0.0 || blurInvGamma == 1.0 ? sum : pow(max(sum, vec3(0.0)), vec3(blurInvGamma));
  outColor = vec4(outRgb, 1.0);
}`,groundFill:ot,groundRead:st,restingBake:ct,restingScroll:lt,switches:dt},At=(e,t)=>{let n=[e.VERTEX_SHADER,e.FRAGMENT_SHADER].map(n=>{let r=e.createShader(n);if(!r)throw Error(`The glass shader could not be created`);return e.shaderSource(r,n===e.VERTEX_SHADER?`#version 300 es
in vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }`:t),e.compileShader(r),r}),r=e.createProgram();return n.forEach(t=>e.attachShader(r,t)),e.bindAttribLocation(r,xt.location,xt.name),e.linkProgram(r),()=>{if(e.getProgramParameter(r,e.LINK_STATUS))return r;let t=n.find(t=>!e.getShaderParameter(t,e.COMPILE_STATUS));throw Error(String(t?e.getShaderInfoLog(t):e.getProgramInfoLog(r)))}},jt=/* @__PURE__ */ new WeakMap,Mt=(e,t)=>{let n=jt.get(e)??/* @__PURE__ */ new Map;jt.set(e,n);let r=n.get(t);if(r)return r;let i=At(e,kt[t]);return n.set(t,i),i},Nt=(e,t)=>_t[t].forEach(t=>Mt(e,t)),Pt=(e,t)=>Mt(e,t)(),Ft=(e,t)=>Math.max(Math.abs(e.x-t.x)-(e.width+t.width)/2,Math.abs(e.y-t.y)-(e.height+t.height)/2),It=(e,t,n,r,i,a,o)=>{let{scale:s,width:c,height:l,pixels:u,strip:d,extent:f,count:p,bar:m,platterHeight:h,rowY:g,searchRect:_,firstSlot:v}=r,y=r.restBand??null,b={track:o,dockCorner:1e9},x=n.guards,S={...n.barShadow};e.width=u.width,e.height=u.height;let C={rows:u.height,top:0,needed:0,band:`whole`},ee=t(e);if(!ee)throw Error(`The glass needs a WebGL2 context`);let w=ee,T=Pt(w,`bar`);w.useProgram(T),w.bindBuffer(w.ARRAY_BUFFER,w.createBuffer()),w.bufferData(w.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),w.STATIC_DRAW),w.enableVertexAttribArray(xt.location),w.vertexAttribPointer(xt.location,2,w.FLOAT,!1,0,0),w.viewport(0,0,e.width,e.height);let E=(e,t,n)=>{let[r=0,i=0,a=0,o=0]=n;t===`int`?w.uniform1i(e,r):t===`floats`?w.uniform1fv(e,n):t===`vec4s`?w.uniform4fv(e,n):n.length===1?w.uniform1f(e,r):n.length===2?w.uniform2f(e,r,i):n.length===3?w.uniform3f(e,r,i,a):w.uniform4f(e,r,i,a,o)},te=bt(),D=e=>{let t=/* @__PURE__ */ new Map,n=te.follow({locate:n=>{let r=t.get(n);if(r!==void 0)return r;let i=w.getUniformLocation(e,n);return t.set(n,i),i},upload:E});return()=>{w.useProgram(e),n()}},ne=D(T),O=null,re=()=>{O??=D(Pt(w,`glass`)),O()},ie=D(Pt(w,`frostSource`)),ae=D(Pt(w,`frostBlur`)),k=null,A=()=>{k??=D(Pt(w,`restingBake`)),k()},j=null,oe=()=>{j??=D(Pt(w,`restingScroll`)),j()},M=pt(Ct),N=(e,...t)=>{te.write(e,`float`,t)&&M.note(e,t)},P=(e,t)=>{te.write(e,`int`,[t])&&M.note(e,[t])},F=(e,t)=>{te.write(e,`floats`,t)&&M.note(e,t)},se=(e,t,n,r,i)=>{w.pixelStorei(w.UNPACK_PREMULTIPLY_ALPHA_WEBGL,r),w.activeTexture(w.TEXTURE0+e),w.bindTexture(w.TEXTURE_2D,t),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_MIN_FILTER,i?w.LINEAR_MIPMAP_LINEAR:w.LINEAR),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_MAG_FILTER,w.LINEAR),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_WRAP_S,w.CLAMP_TO_EDGE),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_WRAP_T,w.CLAMP_TO_EDGE),w.texImage2D(w.TEXTURE_2D,0,w.RGBA,w.RGBA,w.UNSIGNED_BYTE,n),i&&w.generateMipmap(w.TEXTURE_2D),w.pixelStorei(w.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1)},ce=(e,t)=>{w.pixelStorei(w.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),w.activeTexture(w.TEXTURE0+J.labels),w.bindTexture(w.TEXTURE_2D,e),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_MIN_FILTER,w.LINEAR_MIPMAP_LINEAR),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_MAG_FILTER,w.LINEAR),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_WRAP_S,w.CLAMP_TO_EDGE),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_WRAP_T,w.CLAMP_TO_EDGE),w.texImage2D(w.TEXTURE_2D,0,w.RG8,w.RG,w.UNSIGNED_BYTE,t),w.generateMipmap(w.TEXTURE_2D),w.pixelStorei(w.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1)},le=e=>{let t=w.createTexture();return ce(t,e),t},ue=(e,t,n,r)=>{let i=w.createTexture();return se(e,i,t,n,r),i},de=()=>{N(`view`,c,(C.top+C.rows)/s),N(`scale`,s),N(`dockCorner`,b.dockCorner*s)},fe=()=>{let{scene:e}=n;de(),N(`articlePan`,0,0),N(`articleWrap`,n.underlay.spacing,n.underlay.spacing),N(`articleBand`,0,0,0),N(`articleRing`,0),N(`contentLayers`,0,0,0,0),N(`contentScroll`,0,0),N(`contentBounds`,0,0,0,0),N(`contentRest`,0,0),N(`contentPlace`,0,0,1,0),N(`contentFlex`,0,0,1,1),N(`contentFlexFrom`,0,0),N(`opaqueGround`,+(a===`stage`)),N(`materialScale`,1,1),N(`sceneGround`,...Ee(e.ground,x.channelMax)),N(`articleSize`,c,l),P(`frostLive`,+!!B),P(`trackFrostLive`,Number(V?.isLive()??!1)),N(`trackFrostShare`,je.share),N(`frostRing`,0),P(`article`,J.underlay),P(`labelTexture`,J.labels),P(`groundTexture`,J.ground),P(`restingOptics`,J.restingOptics),P(`restingMul`,J.restingMul),P(`restingAdd`,J.restingAdd)},pe=e=>{let t=n.optics,r=e.lift,i=e.thumbX;N(`iconOrigin`,0,d.top*s),N(`iconTexel`,1/d.pixelWidth,1/d.pixelHeight),N(`center`,e.lensX*s,e.lensY*s);let a=e.strength*e.lensAlpha,o=1+(t.glyphLift-1)*Math.min(a,q(r,0,1));N(`lensRest`,i*s,g*s),N(`lensGrow`,o*(1+(1/Math.max(x.minScale,t.centerScale.x)-1)*a),o*(1+(1/Math.max(x.minScale,t.centerScale.y)-1)*a)),N(`slots`,v*s,f*s,p),N(`swirlAmount`,t.swirl),N(`swirlShare`,Dt),N(`fringeReach`,t.fringeReach*s);let c=1+Math.max(0,e.lensHeight/h-1)*t.glyphFollow;N(`plainGrow`,c,c),N(`size`,e.lensWidth*s,e.lensHeight*s),N(`strength`,a),N(`centerScale`,Math.max(x.minScale,t.centerScale.x),Math.max(x.minScale,t.centerScale.y)),N(`edgeScale`,Math.max(x.minScale,t.edgeScale)),N(`centerFade`,Math.max(0,t.centerFade)*s),N(`edgeFalloff`,Math.max(x.minFalloff,t.edgeFalloff)),N(`bezel`,t.bezelWidth*s),N(`aberration`,t.chromaticAberration*Math.max(0,t.refractiveIndex-1)/x.aberrationBase),N(`rim`,t.rimIntensity),N(`pixel`,s),N(`underlay`,1),N(`dark`,+!!t.dark),N(`tint`,t.glassTint),N(`highlight`,t.topHighlight),N(`shadow`,t.dropOpacity*e.lensAlpha),N(`shadowRadius`,t.dropRadius*t.dropSigmaPerRadius*s),N(`shadowOffset`,t.dropOffset*s),N(`shadowBand`,Math.min(t.bezelWidth,Math.min(e.lensWidth,e.lensHeight)/2*x.shadowBandShare)*s),N(`presence`,e.lensAlpha),N(`shade`,t.rimShade),N(`blur`,t.rimBlur*s);let l=e.barShown,u=l.width/m.width,y=l.height/m.height,b=e.pill;N(`pillCenter`,b.x*s,b.y*s),N(`pillSize`,b.width*s,b.height*s),N(`pillRadius`,Math.min(b.width,b.height)/2*s),N(`pillRim`,n.pill.rimWidth*s),N(`pillAlpha`,q(e.pillAlpha,0,1));let[C,ee,w,T]=n.pill.color;N(`pillColor`,C/x.channelMax*T,ee/x.channelMax*T,w/x.channelMax*T,T);let[E,te,D,ne]=n.pill.rimColor;N(`pillRimColor`,E/x.channelMax*ne,te/x.channelMax*ne,D/x.channelMax*ne,ne),N(`dockCenter`,l.x*s,l.y*s),N(`dockSize`,l.width*s,l.height*s),N(`barGrow`,u,y),N(`dockRest`,(m.x+m.width/2)*s,(m.y+m.height/2)*s);let O=e.searchShown,re=Math.abs(O.x-l.x)-(O.width+l.width)/2,ie=Math.abs(O.y-l.y)-(O.height+l.height)/2,ae=Math.max(re,ie),k=q((n.merge.startGap-ae)/Math.max(x.minMergeSpan,n.merge.startGap-n.merge.endGap),0,1);N(`mergeRadius`,n.merge.maxRadius*k*k*(3-2*k)*s),N(`buttonCenter`,O.x*s,O.y*s),N(`buttonSize`,O.width*s,O.height*s),N(`buttonGrow`,Math.max(x.minGrow,O.width/_.width),Math.max(x.minGrow,O.height/_.height)),N(`buttonRest`,(_.x+_.width/2)*s,(_.y+_.height/2)*s);let A=re>=ie,j=Math.sign((A?O.x-l.x:O.y-l.y)||1),oe=A?(l.x+O.x+j*(l.width-O.width)/2)/2:(l.y+O.y+j*(l.height-O.height)/2)/2;N(`iconSplit`,A?j:0,A?0:j,j*oe*s),N(`glowFalloff`,n.barGlow.falloff),N(`glowReach`,n.barGlow.reach*s),N(`dockGain`,n.dock.gain),N(`dockTouch`,q(e.touchX,m.x,m.x+m.width)*s,l.y*s);let M=q(e.barLight,0,1);N(`dockGlow`,(n.barGlow.gain-1)*M),N(`dockBarLift`,n.dock.barLift*M);let P=q(e.searchLight,0,1);N(`buttonGlow`,(n.barGlow.gain-1)*P),N(`dockLit`,M),N(`buttonLit`,P),N(`buttonSpot`,q(e.searchSpot,0,1)),N(`buttonTouch`,e.searchTouch.x*s,e.searchTouch.y*s),N(`pressLight`,n.pressLight.radius*s,n.pressLight.tintDrop,n.pressLight.rim,n.pressLight.lift),N(`pressSpot`,n.pressLight.spot),N(`pressRimWidth`,n.pressLight.rimWidth*s),N(`dockPress`,n.dock.pressGain[0]-1,n.dock.pressGain[1]-1,n.dock.pressGain[2]-1),N(`dockProgress`,e.barLight),N(`dockFalloff`,n.dock.pressFalloff),N(`dockReach`,n.dock.pressReach*s);let F=n.barLens;N(`barLift`,F.lift[0]/x.channelMax,F.lift[1]/x.channelMax,F.lift[2]/x.channelMax),N(`barGain`,F.gain),N(`barCurve`,F.curve),N(`barSaturation`,F.saturation),N(`barSoftness`,F.frost.softness*s),N(`frostShare`,q(F.frost.share,0,1)),N(`barCenterScale`,Math.max(x.minScale,F.centerScale)),N(`barEdgeScale`,Math.max(x.minScale,F.edgeScale)),N(`barEdgeFalloff`,Math.max(x.minFalloff,F.edgeFalloff)),N(`barBezel`,F.bezelWidth*s),N(`barAberration`,be(F)),N(`barFringe`,xe(F)),ut(n.glass,x,s).forEach(([e,...t])=>N(e,...t)),N(`pillGradient`,n.pill.gradient),N(`barShadow`,S.opacity),N(`barShadowRadius`,S.radius*s),N(`barShadowOffset`,S.offset*s)},me={top:0},he={view:{width:c,height:l,top:me.top},pixels:u,scale:s},ge=()=>Object.assign(he,{view:{width:c,height:l,top:me.top},pixels:u,scale:s}),_e=e=>{e!==me.top&&(me.top=e,ge())},I=e=>{let t=Math.max(n.glassMargin,S.offset+S.radius*3),r=[e.barShown,e.searchShown];e.lensAlpha>0&&r.push({x:e.lensX,y:e.lensY,width:e.lensWidth,height:e.lensHeight});let i=[{shapes:r,margin:t}];return U&&i.push({shapes:Xt(e)?[U.shape,e.searchShown,e.barShown]:[U.shape],margin:t}),i},ve=()=>{if(W.alpha<=0)return[];let e=Math.max(n.glassMargin,S.offset+S.radius*3,b.track?b.track.shadow.offset+b.track.shadow.radius*3:0);return[{shapes:[W.shape],margin:e}]},ye=()=>b.track?.sharesBarFrost?ve():[],be=e=>e.chromaticAberration*Math.max(0,n.barLens.refractiveIndex-1)/x.aberrationBase,xe=e=>Math.max(0,e.fringeLevels)/x.channelMax,Se=()=>[n.barLens,b.track?.lens].filter(e=>e!==void 0),Ce=e=>{let t=Math.max(x.minScale,e.edgeScale)-1,r=1+be(e);return Math.max(0,t)*r+Math.abs(t)*r*Dt*Math.abs(n.optics.swirl)},we=()=>Math.min(c,l)/2*(Math.max(0,1/Math.max(x.minScale,n.barLens.centerScale)-1)+Math.max(...Se().map(Ce))),Te=()=>Object.values(Et).forEach(({texture:e})=>P(e,J.underlay)),z={pan:{x:0,y:0},underlay:{width:c,height:l},bands:{count:1,height:l},ringRow:0,ground:null,alpha:1,appearBlur:0,dockAlpha:0,buttonAlpha:0,hasContentLayers:!1,split:null},De={share:1},Oe=e=>{let t=w.createTexture(),n=w.createFramebuffer(),r=w.CLAMP_TO_EDGE;return{buffer:n,unitIndex:e,resize:i=>{w.activeTexture(w.TEXTURE0+e),w.bindTexture(w.TEXTURE_2D,t),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_MIN_FILTER,w.LINEAR),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_MAG_FILTER,w.LINEAR),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_WRAP_S,w.CLAMP_TO_EDGE),r=w.CLAMP_TO_EDGE,w.texParameteri(w.TEXTURE_2D,w.TEXTURE_WRAP_T,r),w.texImage2D(w.TEXTURE_2D,0,w.RGBA,i.width,i.height,0,w.RGBA,w.UNSIGNED_BYTE,null),w.bindFramebuffer(w.FRAMEBUFFER,n),w.framebufferTexture2D(w.FRAMEBUFFER,w.COLOR_ATTACHMENT0,w.TEXTURE_2D,t,0),w.bindFramebuffer(w.FRAMEBUFFER,null)},setWrapY:n=>{let i=n?w.REPEAT:w.CLAMP_TO_EDGE;i!==r&&(r=i,w.activeTexture(w.TEXTURE0+e),w.bindTexture(w.TEXTURE_2D,t),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_WRAP_T,i))}}},ke=(e,t,r,i,a)=>{let o=Math.max(e.sigma,e.maxSigma??0);if(o<=0)return null;let s=t=>Math.ceil(t/e.cell*e.reachSigmas),c=t=>Qe(t/e.cell,s(t)),l=s(o),u={sigma:o,kernel:c(o)},d=(l+1)*e.cell,f=e.anchor===`underlay`,p=f?e.slabCells??0:0,m=Pe(n.dirtyRegions.limit),h={source:Oe(r.source),across:Oe(r.across),blurred:Oe(r.blurred)},g={placed:Fe,needsColumnPreblur:!0};N(i.gamma,e.gamma);let _=()=>{let n=t(),r=o*e.reachSigmas+we(),i={x:n.x-r,width:n.width+r*2};return f?{x:i.x+z.pan.x,width:i.width,y:-d,height:z.underlay.height+d*2}:{...i,y:n.y-r,height:n.height+r*2}},v=e=>{let t=m.ringRow(),n=t>0;Object.values(h).forEach(e=>e.setWrapY(n));let r=n&&e.texels.height>0?t/e.texels.height:0;return a&&N(`frostRing`,r),r},y=()=>{let t=Ie(_(),e.cell);return Re(g.placed,t)?(Le(g.placed,t)&&Object.values(h).forEach(e=>e.resize(t.texels)),g.placed=t,g.needsColumnPreblur=!0,m.resize({columns:t.texels.width,rows:t.texels.height,taps:l}),v(t),t):g.placed},b=()=>f?z.pan:{x:0,y:0},x=(e,t,n,r,i,a,o,s)=>{if(s.length!==0){w.bindFramebuffer(w.FRAMEBUFFER,n),P(`blurTexture`,r),N(`blurAxis`,i.x,i.y),N(`blurInvGamma`,a),N(`blurWrapY`,o),t();for(let t of s)w.scissor(t.x,e.texels.height-t.y-t.height,t.width,t.height),w.drawArrays(w.TRIANGLE_STRIP,0,4)}},S=(t,n=!1)=>{if(t.length===0||u.sigma<=0)return!1;let r=y(),{x:a,y:o}=b();f||m.invalidate(null),N(i.origin,r.origin.x-a,r.origin.y-o),N(i.size,r.size.width,r.size.height);let s=m.ringRow(),c=v(r),l=t.map(t=>ze(r,{...t,x:t.x+a,y:t.y+o},e.cell,1)),d;if(f&&n&&g.needsColumnPreblur&&r.texels.height>0)g.needsColumnPreblur=!1,d=l.map(e=>({x:e.x,y:0,width:e.width,height:r.texels.height}));else{let t=p>1?Me(l,p,r.texels.height):l;d=s>0?t.flatMap(t=>Ve(r,{x:r.origin.x+t.x*e.cell,y:r.origin.y+t.y*e.cell,width:t.width*e.cell,height:t.height*e.cell},e.cell,0,s)):t}let _=m.plan(d);if(_.source.length+_.across.length+_.blurred.length===0)return!1;Te(),w.viewport(0,0,r.texels.width,r.texels.height),w.enable(w.SCISSOR_TEST),N(`passOrigin`,r.origin.x,r.origin.y),N(`passSize`,r.size.width,r.size.height),N(`passTexels`,r.texels.width,r.texels.height),N(`passPan`,f?0:z.pan.x,f?0:z.pan.y),N(`passRing`,c),N(`blurGamma`,e.gamma);let{kernel:S}=u,C=u.sigma>=e.cell?e.coarseSamples:Math.round(e.cell*e.samplesPerPoint);return P(`passSamples`,Math.max(1,Math.min(C,Math.round(e.cell*e.samplesPerPoint)))),N(`passPhase`,e.phase.across.x,e.phase.across.y,e.phase.down.x,e.phase.down.y),N(`blurCenterWeight`,S.centerWeight),P(`blurPairCount`,S.offsets.length),F(`blurOffsets[0]`,S.offsets),F(`blurWeights[0]`,S.weights),x(r,ie,h.source.buffer,J.underlay,{x:0,y:0},1,0,_.source),x(r,ae,h.across.buffer,h.source.unitIndex,{x:1,y:0},1,0,_.across),x(r,ae,h.blurred.buffer,h.across.unitIndex,{x:0,y:1},1/e.gamma,+(s>0),_.blurred),w.disable(w.SCISSOR_TEST),!0},C=t=>{if(!f)return;if(!t)return g.needsColumnPreblur=!0,m.invalidate(null);let n=Be(g.placed,Ie(_(),e.cell),t,e.cell);if(!n)return g.needsColumnPreblur=!0,m.invalidate(null);let r=m.ringRow();if(r===0)return m.invalidate(n);for(let n of Ve(g.placed,t,e.cell,0,r))m.invalidate(n)},ee=t=>{if(!f)return;g.needsColumnPreblur=!0;let n=g.placed;if(n.texels.height<=0||Re(n,Ie(_(),e.cell)))return m.invalidate(null);let r=He(t,e.cell);if(r===null||r===0){r===null&&m.invalidate(null);return}let i=m.ringRow();m.shiftRows(r);let a=m.ringRow(),o=l+1,s=n.texels.height,c=(e,t)=>{let r=(e%s+s)%s,i=Math.min(t,s-r);m.invalidate({x:0,y:r,width:n.texels.width,height:i}),t>i&&m.invalidate({x:0,y:0,width:n.texels.width,height:t-i})};c(i-o,o*2),c(a-o,o*2),v(n)},T=e=>e!==u.sigma&&(u.sigma=e,e>0&&(u.kernel=c(e)),g.needsColumnPreblur=!0,m.invalidate(null),!0);return T(e.sigma),{refresh:S,bind:()=>P(i.texture,h.blurred.unitIndex),damage:C,shift:ee,tune:T,isLive:()=>u.sigma>0}},Ae=(t,n,r=!1)=>{let i=B?B.refresh(t,r):!1,a=V?V.refresh(n):!1;(i||a)&&(H.mark(R.names.frostRefresh),M.invalidate(),w.bindFramebuffer(w.FRAMEBUFFER,null),P(`blurTexture`,J.underlay),B?.bind(),V?.bind(),w.viewport(0,0,e.width,e.height))},je={share:q(o?.frost.share??1,0,1)},B=ke(n.barLens.frost,()=>({x:0,y:0,width:c,height:l}),{source:J.frostSource,across:J.frostAcross,blurred:J.frost},Et.bar,!0),V=o?ke(o.frost,()=>(b.track??o).rest,{source:J.trackFrostSource,across:J.trackFrostAcross,blurred:J.trackFrost},Et.track,!1):null;[B,V].forEach(e=>e?.bind());let U=null,W={shape:{x:0,y:0,width:0,height:0},alpha:0,blur:0,blurShare:0,groove:{x:0,y:0,width:0,height:0},fillEnd:0},Ne=ue(J.underlay,i.underlay,!1,!1),G={width:0,height:0},Ue=({content:e,revealed:t})=>{te.write(`contentTint[0]`,`vec4s`,e.flat()),te.write(`revealedTint[0]`,`vec4s`,t.flat())},We=le(i.labels.coverage);Ue(i.labels.tint),fe();let Ye=ft(w,J.ground),$e=a===`glass`?gt(w,{optics:J.restingOptics,mul:J.restingMul,add:J.restingAdd}):null,K={pack:null,key:``,dirty:!0},et=e=>{w.enable(w.SCISSOR_TEST);for(let t of e)w.scissor(t.x,t.y,t.width,t.height),w.drawArrays(w.TRIANGLE_STRIP,0,4);w.disable(w.SCISSOR_TEST)},tt=()=>({width:Math.max(1,Math.ceil(u.width*De.share)),height:Math.max(1,Math.ceil(C.rows*De.share))}),nt=(e,t)=>{let n=t.width/u.width,r=t.height/C.rows,i=Math.floor(e.x*n),a=Math.floor(e.y*r);return{x:i,y:a,width:Math.ceil((e.x+e.width)*n)-i,height:Math.ceil((e.y+e.height)*r)-a}},rt=(e,t)=>{let n=tt();Ye.reserve(n),N(`materialScale`,n.width/u.width,n.height/C.rows),w.bindFramebuffer(w.FRAMEBUFFER,Ye.buffer),w.viewport(0,0,n.width,n.height),t(),et(e.map(e=>nt(e,n))),w.bindFramebuffer(w.FRAMEBUFFER,null),w.viewport(0,0,u.width,C.rows),M.fill()},it=()=>{(e.width!==u.width||e.height!==C.rows)&&L.tick(R.names.surfaceResize),e.width!==u.width&&(e.width=u.width),e.height!==C.rows&&(e.height=C.rows),w.viewport(0,0,u.width,C.rows)},at=({top:e,rows:t},n)=>{C.band=n,(t!==C.rows||e!==C.top)&&(C.rows=t,C.top=e,H.mark(R.names.bufferRows,t,n),de())},ot=(e,t)=>[...y?[{name:`pills`,band:y}]:[],...!t&&e>0?[{name:`resting`,band:{top:0,rows:Je(e,s,u.height)}}]:[],{name:`whole`,band:{top:0,rows:u.height}}],st=(e,t)=>{let r=n.bufferFit;if(!r)return e;let i=t>m.height+r.expandedSlop,a=qe(e,u.height),o=a?a.top+a.rows:0;o!==C.needed&&H.mark(R.names.neededRows,o,a?`from ${a.top}`:void 0),C.needed=o;let s=ot(r.restHeight,i),c=Math.max(0,s.findIndex(({name:e})=>e===C.band)),l=s[Xe(a,s.map(e=>e.band),c)];return l&&at(l.band,l.name),Ze(e,u.height,C)},ct=(e,t)=>{w.bindFramebuffer(w.FRAMEBUFFER,e),t(),et([St]),w.enable(w.SCISSOR_TEST),w.scissor(St.x,St.y,St.width,St.height),w.clearColor(0,0,0,0),w.clear(w.COLOR_BUFFER_BIT),w.disable(w.SCISSOR_TEST)},lt=()=>{let e={useFill:D(Pt(w,`groundFill`)),useRead:D(Pt(w,`groundRead`))};return Ye.reserve({width:u.width,height:C.rows}),ct(Ye.buffer,e.useFill),ct(null,e.useRead),e},dt=()=>ct(null,re),mt=e=>e.lensAlpha<=0&&z.alpha>=1,_t=e=>{De.share=e,K.dirty=!0,M.invalidate()},vt=(e,t)=>{let n=Math.max(0,Math.floor((e.x-e.width/2-t)*s)),r=Math.max(0,Math.floor((e.y-e.height/2-t)*s)),i=Math.min(u.width,Math.ceil((e.x+e.width/2+t)*s)),a=Math.min(u.height,Math.ceil((e.y+e.height/2+t)*s));return{x:n,y:r,width:Math.max(0,i-n),height:Math.max(0,a-r)}},yt=(e,t)=>V?.isLive()?Ke(e,he.view,t):[],wt=e=>{let t=n.bufferFit;return!$e||!t?.pillMargin||a!==`glass`||!z.hasContentLayers||n.barLens.centerScale!==1||De.share<1||e.lensAlpha>0||e.pillAlpha>0||e.barLight>0||e.searchLight>0||e.searchSpot>0||z.alpha<1||z.appearBlur>0||z.dockAlpha>0||z.buttonAlpha<1||U!==null||W.blur>0||W.alpha>0&&W.alpha<1?!1:e.barShown.height<=e.searchShown.height+.5&&e.barShown.width<=e.searchShown.width+.5},Ot=e=>{if(!$e)return;$e.reserve(e.size),$e.bindForBake(),w.viewport(0,0,e.size.width,e.size.height),w.disable(w.SCISSOR_TEST),w.clearColor(0,0,0,0),w.clear(w.COLOR_BUFFER_BIT),N(`bakeShadow`,0),N(`bakeHollowTrack`,0),w.enable(w.SCISSOR_TEST);let t=e.track?[e.button,e.track]:[e.button];for(let e of t)N(`bakeOrigin`,e.stage.x-e.packed.x,e.stage.y),N(`bakeHeight`,e.packed.height),A(),w.scissor(e.packed.x,e.packed.y,e.packed.width,e.packed.height),w.drawArrays(w.TRIANGLE_STRIP,0,4);w.disable(w.SCISSOR_TEST),$e.finishBake()},kt=(e,t)=>{let n=t.height-e.packed.height;N(`bakeOrigin`,e.stage.x-e.packed.x,e.stage.y),N(`bakeHeight`,t.height),N(`restingOffset`,0,n-e.packed.y),oe(),w.scissor(e.packed.x,n,e.packed.width,e.packed.height),w.drawArrays(w.TRIANGLE_STRIP,0,4)},At=e=>{w.bindFramebuffer(w.FRAMEBUFFER,null),w.viewport(0,0,e.size.width,e.size.height),w.enable(w.SCISSOR_TEST),kt(e.button,e.size),e.track&&kt(e.track,e.size),w.disable(w.SCISSOR_TEST)},jt=(t,r,i)=>{let a=n.bufferFit?.pillMargin??2,o=vt(t.searchShown,a),s=W.alpha>0?vt(W.shape,a):null,c=ht(o,s),l=`${o.x},${o.y},${o.width},${o.height}|${s?`${s.x},${s.y},${s.width},${s.height}`:`none`}|${t.searchShown.x},${t.searchShown.y},${t.searchShown.width},${t.searchShown.height}|${t.barShown.x},${t.barShown.y},${t.barShown.width},${t.barShown.height}|${W.shape.x},${W.shape.y},${W.shape.width},${W.shape.height}`;(K.dirty||K.key!==l)&&(Ot(c),K.pack=c,K.key=l,K.dirty=!1),C.band=`split`;let u=c.size;if((e.width!==u.width||e.height!==u.height)&&(L.tick(R.names.surfaceResize),e.width=u.width,e.height=u.height),r.button){let e={shapes:[t.searchShown],margin:a};Ae(Ke([e],he.view,we()),[],!0),At(c),i?.(`button`)}r.track&&c.track&&(Ae(Ke(ye(),he.view,we()),yt(ve(),we()),!0),At(c),i?.(`track`)),z.split={size:u,button:r.button?c.button:null,track:r.track&&c.track?c.track:null}},Mt=(e,t=null,n)=>{if(pe(e),en(),Zt(e),t&&wt(e)){if(!t.button&&!t.track){z.split={size:{width:0,height:0},button:null,track:null};return}return jt(e,t,n)}let r=C.band===`split`;z.split=null;let i=I(e),o=ve(),s=[...i,...o],c=a===`stage`?[{x:0,y:0,width:u.width,height:u.height}]:st(Ge(s,he),e.barShown.height);it(),r&&(w.disable(w.SCISSOR_TEST),w.clearColor(0,0,0,0),w.clear(w.COLOR_BUFFER_BIT));let l=we();Ae(Ke([...i,...ye()],he.view,l),yt(o,l));let{steady:d,filled:f}=M.settle(),p=De.share<1;if(!z.ground||!mt(e)||!d&&!p)return e.lensAlpha>0?re():ne(),et(c);f||H.mark(R.names.groundFill),f||rt(c,z.ground.useFill),z.ground.useRead(),et(c)},Nt=e=>{z.pan={x:e.x,y:e.y},N(`articlePan`,e.x,e.y)},It=({size:e,bandHeight:t,bandCount:n})=>{let r=t>0;z.bands={count:r?Math.max(1,n):1,height:r?t:e.height},z.underlay={width:e.width,height:z.bands.count*z.bands.height},[B,V].forEach(e=>e?.damage(null)),M.invalidate()},Lt=e=>{let t=G.width/z.bands.count,n=Math.floor(e.x/t),r=Math.floor((e.x+e.width-1)/t)!==n,i=z.bands.count===1&&G.height>0?((e.y-z.ringRow)%G.height+G.height)%G.height:e.y,a=z.bands.count===1&&i+e.height>G.height,o=t/z.underlay.width,s=G.height/z.bands.height,c={x:(e.x-n*t-1)/o,y:n*z.bands.height+(i-1)/s,width:(e.width+2)/o,height:(e.height+2)/s};[B,V].forEach(e=>e?.damage(r||a?null:c)),M.invalidate()},Rt=e=>{z.ringRow=e,N(`articleRing`,z.bands.count===1&&G.height>0?e/G.height*z.bands.height:0),w.activeTexture(w.TEXTURE0+J.underlay),w.bindTexture(w.TEXTURE_2D,Ne),w.texParameteri(w.TEXTURE_2D,w.TEXTURE_WRAP_T,e>0&&z.bands.count===1?w.REPEAT:w.CLAMP_TO_EDGE),M.invalidate()},zt=(e,t)=>{let{size:n,bandHeight:r,bandCount:i,edgeInset:a}=t;se(J.underlay,Ne,e,!1,!1),G.width=`width`in e?e.width:0,G.height=`height`in e?e.height:0,It(t),Rt(0),N(`articleSize`,n.width,n.height),N(`articleWrap`,0,0),N(`articleBand`,r,i,a)},Bt=(e,t)=>{let{size:n,bandHeight:r,bandCount:i,edgeInset:a}=t;It(t),(e.width!==G.width||e.height!==G.height)&&(w.activeTexture(w.TEXTURE0+J.underlay),w.bindTexture(w.TEXTURE_2D,Ne),w.texImage2D(w.TEXTURE_2D,0,w.RGBA8,e.width,e.height,0,w.RGBA,w.UNSIGNED_BYTE,null),G.width=e.width,G.height=e.height),N(`articleSize`,n.width,n.height),N(`articleWrap`,0,0),N(`articleBand`,r,i,a)},Vt=(e,t,n)=>{let{size:r,bandHeight:i,bandCount:a,edgeInset:o}=e,s=i>0;z.bands={count:s?Math.max(1,a):1,height:s?i:r.height},z.underlay={width:r.width,height:z.bands.count*z.bands.height},N(`articleSize`,r.width,r.height),N(`articleWrap`,0,0),N(`articleBand`,i,a,o),Rt(t),[B,V].forEach(e=>e?.shift(n))},Ht=e=>Object.assign(S,e),Ut=e=>Object.assign(W,e),Wt=({sigma:e,share:t})=>{je.share=q(t,0,1),N(`trackFrostShare`,je.share),V?.tune(Math.max(0,e))&&(P(`trackFrostLive`,Number(V.isLive())),K.dirty=!0,M.invalidate())},Gt=e=>[...e.tone.lift,e.tone.gain,e.tone.curve,e.tone.saturation,e.refraction,e.lens.edgeScale,e.lens.chromaticAberration,e.lens.fringeLevels,Number(e.sharesBarFrost)].join(),Kt=e=>{b.track&&Gt(e)!==Gt(b.track)&&(b.track={...b.track,...e},K.dirty=!0,M.invalidate())},qt=e=>{U=e&&e.alpha>0?e:null},Jt=e=>{let t=q((n.merge.startGap-e)/Math.max(x.minMergeSpan,n.merge.startGap-n.merge.endGap),0,1);return n.merge.maxRadius*t*t*(3-2*t)},Yt=(e,t)=>Jt(Math.min(Ft(e.shape,t.searchShown),Ft(e.shape,t.barShown))),Xt=e=>U!==null&&Yt(U,e)>0,Zt=e=>{if(!U)return N(`alertSize`,0,0);let{shape:t,corner:r,alpha:i,blur:a,light:o,spot:c,touch:l,glyph:u}=U;N(`alertCenter`,t.x*s,t.y*s),N(`alertSize`,t.width*s,t.height*s),N(`alertCorner`,r*s),N(`alertMerge`,Yt(U,e)*s),N(`alertFade`,q(i,0,1),Math.max(0,a)*s),N(`alertLit`,q(o,0,1)),N(`alertSpot`,q(c,0,1)),N(`alertTouch`,l.x*s,l.y*s),N(`alertGlow`,(n.barGlow.gain-1)*q(o,0,1)),N(`alertGlyph`,q(u.alpha,0,1),u.stroke*s,u.coreHalfSide*s,u.triangleLift*s),N(`alertInk`,...u.tint),N(`alertMark`,u.bar.from*s,u.bar.to*s,u.dot.y*s,u.dot.radius*s)},Qt=({alpha:e,blur:t,blurShare:n,tapShare:r})=>{let i=Math.max(0,t)*s;z.alpha=q(e,0,1),z.appearBlur=i,N(`appearAlpha`,z.alpha),N(`appearDissolve`,i,q(n,0,1),r,Math.log2(Math.max(1,i*2)))};Qt(Tt);let $t=([e,t,n,r])=>[e/x.channelMax*r,t/x.channelMax*r,n/x.channelMax*r,r],en=()=>{let{shape:e,alpha:t,blur:n,blurShare:r,groove:i,fillEnd:a}=W,o=b.track;if(!o||t<=0)return N(`trackSize`,0,0);N(`trackCenter`,e.x*s,e.y*s),N(`trackSize`,e.width*s,e.height*s),N(`trackCorner`,o.cornerRadius*(e.height/o.rest.height)*s),N(`trackAlpha`,q(t,0,1)),N(`trackDissolve`,Math.max(0,n)*s,q(r,0,1),o.blur.tapShare),N(`trackShadow`,o.shadow.opacity,o.shadow.radius*s,o.shadow.offset*s),N(`trackGroove`,i.x*s,i.y*s,i.width/2*s,i.height/2*s),N(`trackFillEnd`,a*s),N(`trackFill`,...$t(o.fill)),N(`trackGrooveColor`,...$t(o.groove)),N(`trackLift`,o.tone.lift[0]/x.channelMax,o.tone.lift[1]/x.channelMax,o.tone.lift[2]/x.channelMax),N(`trackGain`,o.tone.gain),N(`trackCurve`,o.tone.curve),N(`trackSaturation`,o.tone.saturation),N(`trackSoftness`,o.frost.softness*s),N(`trackRefraction`,o.refraction),N(`trackEdgeScale`,Math.max(x.minScale,o.lens.edgeScale)),N(`trackAberration`,be(o.lens)),N(`trackFringe`,xe(o.lens)),P(`trackSharesFrost`,Number(o.sharesBarFrost))},tn=e=>{b.dockCorner=e,N(`dockCorner`,e*s)},nn=(e,t,n)=>{w.pixelStorei(w.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),w.activeTexture(w.TEXTURE0+J.labels),w.bindTexture(w.TEXTURE_2D,We),w.texSubImage2D(w.TEXTURE_2D,0,e,t,w.RG,w.UNSIGNED_BYTE,n),w.generateMipmap(w.TEXTURE_2D),w.pixelStorei(w.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),K.dirty=!0},rn=e=>{ce(We,e.coverage),Ue(e.tint),K.dirty=!0};return{render:Mt,primeLens:dt,scaleMaterial:_t,showFrom:_e,panUnderlay:Nt,bandUnderlay:zt,reserveUnderlay:Bt,shiftUnderlay:Vt,wrapUnderlay:Rt,roundDock:tn,reshape:(e,t,n)=>{({scale:s,width:c,height:l,pixels:u,strip:d,extent:f,count:p,bar:m,platterHeight:h,rowY:g,searchRect:_,firstSlot:v}=e),y=e.restBand??null,b.track=n,K.dirty=!0,Object.assign(C,{rows:u.height,top:0,band:`whole`}),it(),ge(),de(),t&&rn(t),[B,V].forEach(e=>e?.damage(null)),M.invalidate()},relabel:rn,patchLabels:nn,shadeBar:Ht,placeTrack:Ut,frostTrack:Wt,materialTrack:Kt,placeAlert:qt,appear:Qt,layerContent:({dockAlpha:e,buttonAlpha:t,edgeFade:n,scroll:r,bounds:i,place:a})=>{z.ground??=lt(),z.hasContentLayers=!0,z.dockAlpha=q(e,0,1),z.buttonAlpha=q(t,0,1),N(`contentLayers`,1,z.dockAlpha,z.buttonAlpha,n*s),N(`contentScroll`,r.x*s,r.y*s),N(`contentRest`,a.rest.x*s,a.rest.y*s),N(`contentPlace`,a.anchor.x*s,a.anchor.y*s,Math.max(x.minScale,a.scale),Math.log2(Math.max(1,a.blur*s*2))),N(`contentBounds`,i.x*s,i.y*s,(i.x+i.width)*s,(i.y+i.height)*s),N(`contentFlex`,a.flex.to.x*s,a.flex.to.y*s,a.flex.scale.x,a.flex.scale.y),N(`contentFlexFrom`,a.flex.from.x*s,a.flex.from.y*s)},dispose:()=>{Ye.dispose(),$e?.dispose(),w.getExtension(`WEBGL_lose_context`)?.loseContext()},underlay:{context:w,texture:Ne,size:G,resume:()=>{M.invalidate(),w.bindFramebuffer(w.FRAMEBUFFER,null),w.disable(w.BLEND),w.useProgram(T),w.viewport(0,0,e.width,e.height)},damaged:Lt},surface:w.canvas,band:()=>C.band,splitResult:()=>z.split}},Lt=(e,t)=>{let n=[],r={handle:null,dueAt:1/0},i=t=>e.getSyncParameter(t,e.SYNC_STATUS)===e.SIGNALED,a=()=>{r.handle!==null&&clearTimeout(r.handle),r.handle=null,r.dueAt=1/0},o=e=>{let t=performance.now()+e;r.handle!==null&&r.dueAt<=t||(a(),r.dueAt=t,r.handle=setTimeout(c,e))},s=()=>{let t=[];for(;n[0]&&i(n[0].sync);){let r=n.shift();if(!r)break;e.deleteSync(r.sync),t.push(r.settle)}n.length===0&&a();for(let e of t)e()},c=()=>{r.handle=null,r.dueAt=1/0,s(),n.length>0&&r.handle===null&&o(t)};return{fence:(r,i=t)=>{let a=e.fenceSync(e.SYNC_GPU_COMMANDS_COMPLETE,0);if(!a)return r();e.flush(),n.push({sync:a,settle:r}),o(i)},reap:s,expedite:(e=t)=>{n.length>0&&o(e)},inFlight:()=>n.length,dispose:()=>{a(),n.splice(0).forEach(({sync:t})=>e.deleteSync(t))}}},Rt=()=>performance.timeOrigin+performance.now(),zt=()=>({should:0,actual:0,dropped:0,maxLatencyMs:0}),Bt=(()=>{let e={enabled:!1,stats:/* @__PURE__ */ new Map},t=t=>{let n=e.stats.get(t);if(n)return n;let r=zt();return e.stats.set(t,r),r};return{changed:n=>{H.mark(z(n,R.names.issued)),e.enabled&&(t(n).should+=1)},dropped:n=>{H.mark(z(n,R.names.dropped)),e.enabled&&(t(n).dropped+=1)},presented:({name:n,changedAt:r},i)=>{if(H.mark(z(n,R.names.shown),i-r),!e.enabled)return;let a=t(n);a.actual+=1,a.maxLatencyMs=Math.max(a.maxLatencyMs,i-r)},merge:n=>{if(e.enabled)for(let[e,{should:r,actual:i,dropped:a,maxLatencyMs:o}]of Object.entries(n)){let n=t(e);n.should+=r,n.actual+=i,n.dropped+=a,n.maxLatencyMs=Math.max(n.maxLatencyMs,o)}},take:()=>{let t=Object.fromEntries(e.stats);return e.stats=/* @__PURE__ */ new Map,t},enable:t=>{e.enabled=t,e.stats=/* @__PURE__ */ new Map},isEnabled:()=>e.enabled}})(),Vt=e=>{let t=/* @__PURE__ */ new Map,n=({name:n,changedAt:r})=>{e.isEnabled()&&(t.has(n)&&e.dropped(n),t.set(n,r))},r=()=>{let e=[...t].map(([e,t])=>({name:e,changedAt:t}));return t.clear(),e};return{note:n,drain:r,present:t=>r().forEach(n=>e.presented(n,t))}},Ht=e=>Math.round(e*10)/10,Ut=(e=>{let t={busy:/* @__PURE__ */ new Map,waits:/* @__PURE__ */ new Map,open:/* @__PURE__ */ new Map};e.listen((e,n)=>{let r=t.busy.get(e);r?(r.count+=1,r.ms+=n):t.busy.set(e,{count:1,ms:n})});let n=(e,n)=>t.waits.set(e,(t.waits.get(e)??0)+n);return{begin:(n,r=performance.now())=>{e.isEnabled()&&!t.open.has(n)&&t.open.set(n,r)},end:(e,r=performance.now())=>{let i=t.open.get(e);i!==void 0&&(t.open.delete(e),n(e,r-i))},take:(e=performance.now())=>{t.open.forEach((r,i)=>{n(i,e-r),t.open.set(i,e)});let r=Object.fromEntries([...t.busy].map(([e,{count:t,ms:n}])=>[e,{count:t,ms:Ht(n)}])),i=Object.fromEntries([...t.waits].map(([e,t])=>[e,Ht(t)]));return t.busy=/* @__PURE__ */ new Map,t.waits=/* @__PURE__ */ new Map,{busy:r,waits:i,pending:[...t.open.keys()]}},clear:()=>{t.busy=/* @__PURE__ */ new Map,t.waits=/* @__PURE__ */ new Map}}})(L),Wt={workerDetailAfterMs:12,stallIntervals:2,cadenceWindow:24,minimumCadenceMs:1e3/120,recordLimit:64},Gt={resizeQuality:`medium`,videoSmoothing:`medium`,stackSmoothing:`medium`,videoReadyState:2,portMessage:`refraction`,restRedrawMs:1e3/120,lazyFramesInFlight:2,eagerFramesInFlight:2},Kt=(e,t)=>({crop:e,size:t,sheet:t,offset:{x:0,y:0}}),qt=({size:e,sheet:t})=>e.width===t.width&&e.height===t.height,Jt=({crop:e,size:t,sheet:n,offset:r})=>{let i=e.width*n.width/t.width,a=e.height*n.height/t.height;return Kt({x:e.x-r.x/n.width*i,y:e.y-r.y/n.height*a,width:i,height:a},n)},Yt=(e,t)=>e.size.width===t.size.width&&e.size.height===t.size.height&&e.sheet.width===t.sheet.width&&e.sheet.height===t.sheet.height&&e.offset.x===t.offset.x&&e.offset.y===t.offset.y&&e.crop.x===t.crop.x&&e.crop.y===t.crop.y&&e.crop.width===t.crop.width&&e.crop.height===t.crop.height,Xt=({offset:e,size:t})=>({left:e.x,top:e.y,right:e.x+t.width,bottom:e.y+t.height}),Zt=(e,{left:t,top:n,right:r,bottom:i})=>({crop:{x:e.crop.x+(t-e.offset.x)/e.size.width*e.crop.width,y:e.crop.y+(n-e.offset.y)/e.size.height*e.crop.height,width:(r-t)/e.size.width*e.crop.width,height:(i-n)/e.size.height*e.crop.height},size:{width:r-t,height:i-n},sheet:e.sheet,offset:{x:t,y:n}}),Qt=(e,t)=>{let{crop:n,size:r,offset:i}=e,a=e=>Math.min(r.width,Math.max(0,(e-n.x)/n.width*r.width)),o=e=>Math.min(r.height,Math.max(0,(e-n.y)/n.height*r.height)),s=Math.floor(a(t.x)),c=Math.floor(o(t.y)),l=Math.ceil(a(t.x+t.width)),u=Math.ceil(o(t.y+t.height));return l<=s||u<=c?null:Zt(e,{left:i.x+s,top:i.y+c,right:i.x+l,bottom:i.y+u})},$t=(e,t)=>{if(e.sheet.width!==t.sheet.width||e.sheet.height!==t.sheet.height)return e;let n=Xt(e),r=Xt(t),i=r.left<=n.left&&r.right>=n.right,a=r.top<=n.top&&r.bottom>=n.bottom;return i&&a?null:i&&r.top<=n.top&&r.bottom>n.top?Zt(e,{...n,top:r.bottom}):i&&r.bottom>=n.bottom&&r.top<n.bottom?Zt(e,{...n,bottom:r.top}):a&&r.left<=n.left&&r.right>n.left?Zt(e,{...n,left:r.right}):a&&r.right>=n.right&&r.left<n.right?Zt(e,{...n,right:r.left}):e},en=e=>`displayWidth`in e?{width:e.displayWidth,height:e.displayHeight}:{width:e.width,height:e.height},tn=e=>e.forEach(e=>e.bitmap.close()),nn=({capture:e,send:t,input:n})=>{let r={demand:null,credits:0,dirty:!1,capturing:!1,changedAt:0,sentSheet:!1,staleBeyondWindow:!1},i=()=>{if(!r.demand||r.credits<=0||!r.dirty||r.capturing)return;let n=r.sentSheet?r.demand:Jt(r.demand),a=e(n);if(!a)return;r.dirty=!1,--r.credits,r.capturing=!0,r.sentSheet=!0,r.staleBeyondWindow=!qt(n);let{changedAt:o}=r;a.then(e=>{r.capturing=!1,r.demand?t({tiles:e,demand:n,changedAt:o}):tn(e),i()},()=>{r.capturing=!1,r.credits=Math.min(Gt.lazyFramesInFlight,r.credits+1)})};return{demand:e=>{r.demand=e,r.credits=e===null?0:Gt.lazyFramesInFlight,r.dirty=e!==null,r.sentSheet=!1,i()},retarget:e=>{r.demand&&(r.demand=e,r.staleBeyondWindow&&(r.dirty=!0,i()))},ready:()=>{r.credits=Math.min(Gt.lazyFramesInFlight,r.credits+1),i()},changed:()=>{Bt.changed(n),r.dirty&&Bt.dropped(n),r.dirty=!0,r.changedAt=Rt(),i()},isWanted:()=>r.demand!==null}},rn=(e,t)=>{if(!e||!t)return null;let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},an={lazy:nn,eager:({capture:e,send:t,redraw:n,input:r,framesInFlight:i=Gt.eagerFramesInFlight})=>{let a={demand:null,credits:0,missed:!1,sent:Promise.resolve(),sentSheet:!1,staleBeyondWindow:!1,damage:null,restTimer:0},o=()=>{clearTimeout(a.restTimer),a.restTimer=setTimeout(n,Gt.restRedrawMs)};return{demand:e=>{clearTimeout(a.restTimer),a.demand=e,a.credits=e===null?0:i,a.missed=!1,a.sentSheet=!1},retarget:e=>{a.demand&&(a.demand=e,a.staleBeyondWindow&&(a.missed=!0,a.damage=null,a.credits>0&&o()))},ready:()=>{a.credits=Math.min(i,a.credits+1),a.missed&&o()},changed:(n=null)=>{if(clearTimeout(a.restTimer),!a.demand)return;a.damage=a.missed?rn(a.damage,n):n;let o=a.sentSheet?a.demand:Jt(a.demand);if(Bt.changed(r),a.credits<=0){Bt.dropped(r),a.missed=!0;return}let s=a.sentSheet&&a.damage?Qt(o,a.damage):o;if(a.missed=!1,!s)return;let c=Rt(),l=e(s);if(!l)return;--a.credits,a.sentSheet=!0,a.staleBeyondWindow=!qt(o);let u=a.sent;a.sent=l.then(async e=>{if(await u,a.demand)return t({tiles:e,demand:s,changedAt:c});tn(e)},()=>{a.demand&&(a.credits=Math.min(i,a.credits+1))})},isWanted:()=>a.demand!==null}},pulled:({capture:e,send:t,input:n,wholeSheet:r=!1})=>{let i={demand:null,shown:null,dirty:!1,changedAt:0,sentSheet:!1,staleBeyondWindow:!1},a=(e,t)=>i.dirty||!i.shown?r||!i.sentSheet?Jt(e):e:!t||!i.staleBeyondWindow?null:$t(e,i.shown);return{demand:e=>{i.demand=e,i.shown=null,i.dirty=e!==null,i.sentSheet=!1},retarget:n=>{if(!i.demand)return;let r=!Yt(i.demand,n);if(i.demand=n,!i.dirty&&!r)return;let o=a(n,r);if(!o)return;let s=e(o);if(!s){r&&i.staleBeyondWindow&&(i.dirty=!0);return}let c=i.dirty||!i.shown;i.dirty=!1,i.sentSheet=!0,i.shown=c?o:n,i.staleBeyondWindow=!qt(i.shown);let{changedAt:l}=i;s.then(e=>{if(i.demand)return t({tiles:e,demand:o,changedAt:l});tn(e)},()=>{i.dirty=!0})},ready:()=>{},changed:()=>{Bt.changed(n),i.dirty&&Bt.dropped(n),i.dirty=!0,i.changedAt=Rt()},isWanted:()=>i.demand!==null}}},on=(e,t=`lazy`)=>an[t](e),sn={x:0,y:0,width:1,height:1},cn=(e,t)=>({x:Math.round(e.x*t.width),y:Math.round(e.y*t.height),width:Math.max(1,Math.round(e.width*t.width)),height:Math.max(1,Math.round(e.height*t.height))}),ln=(e,t,n)=>{let r=cn(t,e);return r.width===n.width&&r.height===n.height?createImageBitmap(e,r.x,r.y,r.width,r.height):createImageBitmap(e,r.x,r.y,r.width,r.height,{resizeWidth:n.width,resizeHeight:n.height,resizeQuality:Gt.resizeQuality})},un=e=>e.width===0||e.height===0,dn=e=>{let t=performance.now();return L.time(`live capture call`,e).then(e=>(L.tick(`live capture resolved`,performance.now()-t),H.mark(`live capture kilopixels`,e.width*e.height/1e3,`${e.width}x${e.height}`),[{bitmap:e,place:sn}]))},fn=(e,{crop:t,size:n})=>un(e)||n.width<=0||n.height<=0?null:dn(()=>ln(e,t,n)),pn=e=>`live ${e}`,mn=(e,t=`lazy`,n=()=>{},r=!1)=>{let i=/* @__PURE__ */ new Map;return{connect:({key:a,port:o,demand:s})=>{let c=on({capture:e,redraw:n,input:pn(a),wholeSheet:r,send:e=>{let t={kind:`frame`,frame:e};L.time(`live send`,()=>o.postMessage(t,e.tiles.map(e=>e.bitmap)))}},t);o.addEventListener(`message`,e=>{e.data.kind===`ready`?c.ready():c.retarget(e.data.demand)}),o.start(),i.set(a,{feed:c,port:o}),c.demand(s),t===`eager`&&n()},disconnect:e=>{let t=i.get(e);t&&(i.delete(e),t.feed.demand(null),t.port.close())},changed:(e=null)=>i.forEach(({feed:t})=>t.changed(e)),retarget:(e,t)=>i.get(e)?.feed.retarget(t),isWanted:()=>i.size>0}},hn=(e,t,n=`lazy`,r=()=>{})=>{let i=mn(t,n,r);return e.addEventListener(`message`,e=>{let t=e.data;t.kind===`connect`?i.connect(t.sink):i.disconnect(t.key)}),e.start(),i},gn=(e,t,n=`lazy`,r=()=>{})=>hn(e,e=>{let n=t();return n&&fn(n,e)},n,r),_n=(e,t,n)=>n<=0?0:((e+t)%n+n)%n,vn=(e,t,n)=>{if(t===0||e.length!==1||n<=0)return e;let[r]=e;if(!r)return e;let i=n-t,a=r.page.height*i/n,o=r.page.height-a;return[{page:{x:r.page.x,y:r.page.y,width:r.page.width,height:a},texel:{x:r.texel.x,y:t,width:r.texel.width,height:i}},{page:{x:r.page.x,y:r.page.y+a,width:r.page.width,height:o},texel:{x:r.texel.x,y:0,width:r.texel.width,height:t}}]},yn=(e,t,n)=>{if(t===0||n<=0)return[e];let r=(e.y+t)%n;if(r+e.height<=n)return[{...e,y:r}];let i=n-r;return[{...e,y:r,height:i},{...e,y:0,height:e.height-i}]},bn=(e,t,n)=>{if(t===0||n<=0)return[e];let r=(e.texel.y+t)%n;if(r+e.texel.height<=n)return[{texel:{...e.texel,y:r},uv:e.uv}];let i=n-r,a=i/e.texel.height;return[{texel:{...e.texel,y:r,height:i},uv:{...e.uv,height:e.uv.height*a}},{texel:{...e.texel,y:0,height:e.texel.height-i},uv:{...e.uv,y:e.uv.y+e.uv.height*a,height:e.uv.height*(1-a)}}]},xn=(e,t,n)=>t===0||n<=0?e:{generation:e.generation,clusters:e.clusters.map(e=>({pieces:e.pieces.flatMap(e=>yn(e,t,n)),members:e.members.map(e=>({...e,pieces:e.pieces.flatMap(e=>bn(e,t,n))}))}))},Sn=(e,t)=>{let[n,r]=e?.placements??[],[i,a]=t.placements;if(!e||!n||!i||r||a||e.scale!==t.scale||e.pixels.width!==t.pixels.width||e.pixels.height!==t.pixels.height)return null;let o=n.texel.x===i.texel.x&&n.texel.y===i.texel.y&&n.texel.width===i.texel.width&&n.texel.height===i.texel.height,s=n.page.x===i.page.x&&n.page.width===i.page.width&&n.page.height===i.page.height;if(!o||!s)return null;let c=i.texel.height/i.page.height,l=(i.page.y-n.page.y)*c,u=Math.round(l);if(Math.abs(l-u)>1e-6||u===0||Math.abs(u)>=i.texel.height)return null;let d=Math.abs(u)/c,f=u>0?i.page.y+i.page.height-d:i.page.y;return{rows:u,exposed:{x:i.page.x,y:f,width:i.page.width,height:d}}},Cn={x:0,y:0,width:1,height:1},wn=({texel:e,uv:t},n,r)=>{let i=I(t,n);if(!i)return null;let a=Math.floor(e.x+(i.x-t.x)/t.width*e.width),o=Math.floor(e.y+(i.y-t.y)/t.height*e.height),s=Math.ceil(e.x+(i.x+i.width-t.x)/t.width*e.width),c=Math.ceil(e.y+(i.y+i.height-t.y)/t.height*e.height),l=Math.ceil(e.width/(t.width*r.width)*1),u=Math.ceil(e.height/(t.height*r.height)*1);return I(ye({x:a,y:o,width:s-a,height:c-o},l,u),e)},Tn=(e,{size:t,offset:n,sheet:r})=>wn(e,{x:n.x/r.width,y:n.y/r.height,width:t.width/r.width,height:t.height/r.height},r),En=(e,t)=>t?t.flatMap(t=>I(e,t)??[]):[e],Dn=(e,t,n)=>n===null?[]:n.reduce((e,t)=>e.flatMap(e=>xe(e,t)),En(e,t)),On=(e,t)=>t!==void 0&&e.x===t.x&&e.y===t.y&&e.width===t.width&&e.height===t.height,kn=(e,t)=>e===t||e!==null&&t!==null&&e.length===t.length&&e.every((e,n)=>On(e,t[n])),An=({x:e,y:t,width:n,height:r})=>({x:e,y:1-t,width:n,height:-r}),jn=({place:{x:e,y:t,width:n,height:r}})=>e===0&&t===0&&n===1&&r===1,Mn=(e,t)=>({x:t.x+e.x*t.width,y:t.y+e.y*t.height,width:e.width*t.width,height:e.height*t.height}),Nn=(e,t,n)=>({texture:e,size:t,isOwned:!0,source:n}),Pn=({context:e,texture:t,size:n,resume:r,damaged:i},a,o)=>{let s=(t,n)=>{let r=e.createShader(t);if(!r)throw Error(`The live composite shader could not be created`);if(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw Error(String(e.getShaderInfoLog(r)));return r},c=e.createProgram();if(e.attachShader(c,s(e.VERTEX_SHADER,`#version 300 es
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
}`)),e.linkProgram(c),!e.getProgramParameter(c,e.LINK_STATUS))throw Error(String(e.getProgramInfoLog(c)));let l=e.getUniformLocation(c,`target`),u=e.getUniformLocation(c,`source`),d=e.getUniformLocation(c,`image`),f=e.getUniformLocation(c,`alpha`),p=e.createVertexArray();e.bindVertexArray(p),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW);let m=e.getAttribLocation(c,`corner`);e.enableVertexAttribArray(m),e.vertexAttribPointer(m,2,e.FLOAT,!1,0,0),e.bindVertexArray(null);let h=e.createFramebuffer(),g={generation:-1,clusters:[],memberTextures:/* @__PURE__ */ new Map,memberOf:/* @__PURE__ */ new Map,scratches:[],lit:[],isCovered:!1},_=()=>{let t=e.createTexture();return e.activeTexture(e.TEXTURE0+a),e.bindTexture(e.TEXTURE_2D,t),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),t},v=()=>{e.bindFramebuffer(e.FRAMEBUFFER,h),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,t,0)},y=()=>{g.clusters.forEach(({backgrounds:t})=>t.forEach(({texture:t})=>e.deleteTexture(t))),g.clusters=[],g.memberOf.clear()},b=()=>{g.scratches.forEach(({texture:t})=>e.deleteTexture(t)),g.scratches=[]},x=()=>{y(),b(),g.memberTextures.forEach(({texture:t,isOwned:n})=>n?e.deleteTexture(t):void 0),g.memberTextures.clear()},S=({members:e})=>e.some(e=>g.memberTextures.has(e.source)),C=t=>{v(),g.clusters=t.map(t=>{let n=t.pieces.map(t=>{let n=_();return e.copyTexImage2D(e.TEXTURE_2D,0,e.RGBA,t.x,t.y,t.width,t.height,0),{piece:t,texture:n}}),r=Ce(o);return S(t)&&t.pieces.forEach(r.add),{cluster:t,backgrounds:n,dirty:r}}),g.clusters.forEach(e=>e.cluster.members.forEach(t=>g.memberOf.set(t.source,e))),r()},ee=({generation:t,clusters:n})=>{g.isCovered&&M(),y(),b();let r=new Set(n.flatMap(e=>e.members.map(e=>e.source)));return g.memberTextures.forEach(({texture:t,isOwned:n},i)=>{r.has(i)||(n&&e.deleteTexture(t),g.memberTextures.delete(i))}),g.generation=t,C(n),[...g.memberTextures.keys()]},w=t=>{v(),e.activeTexture(e.TEXTURE0+a);for(let n of g.clusters){let r=S(n.cluster);for(let{piece:i,texture:a}of n.backgrounds)for(let o of t){let t=I(i,o);t&&(e.bindTexture(e.TEXTURE_2D,a),e.copyTexSubImage2D(e.TEXTURE_2D,0,t.x-i.x,t.y-i.y,t.x,t.y,t.width,t.height),r&&n.dirty.add(t))}}r()},T=(t,{width:n,height:r})=>{e.activeTexture(e.TEXTURE0+a),e.bindTexture(e.TEXTURE_2D,t),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,n,r,0,e.RGBA,e.UNSIGNED_BYTE,null)},E=(e,t,n,r)=>{let i=g.memberTextures.get(e);if(i?.isOwned&&i.size.width===t.width&&i.size.height===t.height)return i.source=r,{texture:i.texture,fresh:!1};let a=i?.isOwned?i.texture:_();return n&&T(a,t),g.memberTextures.set(e,Nn(a,t,r)),{texture:a,fresh:!0}},te=(t,n,{x:r,y:i},o)=>{e.activeTexture(e.TEXTURE0+a),e.bindTexture(e.TEXTURE_2D,t),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),o?e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,n):e.texSubImage2D(e.TEXTURE_2D,0,r,i,e.RGBA,e.UNSIGNED_BYTE,n),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1)},D=(t,n)=>{let r=en(n),i=g.scratches[t],o=i!==void 0&&i.size.width===r.width&&i.size.height===r.height,s=i?.texture??_();e.activeTexture(e.TEXTURE0+a),e.bindTexture(e.TEXTURE_2D,s),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),o?e.texSubImage2D(e.TEXTURE_2D,0,0,0,e.RGBA,e.UNSIGNED_BYTE,n):e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,n),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),g.scratches[t]=Nn(s,r,void 0)},ne=(t,n,{size:r,offset:i})=>{e.bindFramebuffer(e.FRAMEBUFFER,h),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,t,0),e.viewport(i.x,i.y,r.width,r.height),e.enable(e.SCISSOR_TEST),e.scissor(i.x,i.y,r.width,r.height),e.clearColor(0,0,0,0),e.clear(e.COLOR_BUFFER_BIT),e.disable(e.SCISSOR_TEST),e.useProgram(c),e.bindVertexArray(p),e.uniform1i(d,a),e.uniform1f(f,1),e.enable(e.BLEND),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),n.forEach((t,n)=>{D(n,t.bitmap);let r=t.place.x*2-1,i=t.place.y*2-1,a=t.source??Cn;e.uniform4f(l,r,i,r+t.place.width*2,i+t.place.height*2),e.uniform4f(u,a.x,a.y,a.x+a.width,a.y+a.height),e.drawArrays(e.TRIANGLE_STRIP,0,4)}),e.bindVertexArray(null)},O=(e,t,n)=>{let i=g.memberOf.get(e);if(!i)return!1;let[a]=t,o=t.length===1&&a!==void 0&&jn(a),s=o&&n.offset.x===0&&n.offset.y===0&&(a.source!==void 0||en(a.bitmap).width===n.sheet.width&&en(a.bitmap).height===n.sheet.height),c=s?en(a.bitmap):n.sheet,{texture:l,fresh:u}=E(e,c,!s,s?a.source:void 0);o&&(s||a.source===void 0)?te(l,a.bitmap,n.offset,s):ne(l,t,n);for(let t of i.cluster.members.find(t=>t.source===e)?.pieces??[]){let e=u||s?t.texel:Tn(t,n);e&&i.dirty.add(e)}return r(),!0},re=(t,r,i)=>{e.bindTexture(e.TEXTURE_2D,t);let a=r.x/n.width*2-1,o=r.y/n.height*2-1,s=(r.x+r.width)/n.width*2-1,c=(r.y+r.height)/n.height*2-1;e.uniform4f(l,a,o,s,c),e.uniform4f(u,i.x,i.y,i.x+i.width,i.y+i.height),e.drawArrays(e.TRIANGLE_STRIP,0,4)},ie=()=>{let t=g.clusters.filter(e=>!e.dirty.isClean());if(t.length!==0){v(),e.viewport(0,0,n.width,n.height),e.useProgram(c),e.bindVertexArray(p),e.activeTexture(e.TEXTURE0+a),e.uniform1i(d,a),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),e.enable(e.SCISSOR_TEST);for(let n of t)for(let t of Se(n.dirty.take())){e.scissor(t.x,t.y,t.width,t.height),e.disable(e.BLEND),e.uniform1f(f,1),n.backgrounds.forEach(({piece:e,texture:t})=>re(t,e,Cn)),e.enable(e.BLEND);for(let t of n.cluster.members){let n=g.memberTextures.get(t.source);n&&(e.uniform1f(f,t.alpha),t.pieces.forEach(({texel:e,uv:t})=>re(n.texture,e,n.isOwned?n.source?Mn(t,n.source):t:An(t))))}i(t)}e.disable(e.SCISSOR_TEST),e.bindVertexArray(null),g.isCovered=!0,r()}},ae=(e,t)=>e.cluster.members.find(e=>e.source===t)?.pieces??[],k=(t,n,r,i=null)=>{let a=g.memberOf.get(t);if(!a)return!1;let o=g.memberTextures.get(t),s=!o||o.isOwned||o.texture!==n||o.size.width!==r.width||o.size.height!==r.height;o?.isOwned&&e.deleteTexture(o.texture),g.memberTextures.set(t,{texture:n,size:r,isOwned:!1,source:void 0});for(let e of ae(a,t)){let t=s||i===null?e.texel:wn(e,i,r);t&&En(t,g.lit).forEach(a.dirty.add)}return!0},A=e=>{let t=g.lit;kn(t,e)||(g.lit=e,g.memberTextures.forEach(({isOwned:n},r)=>{let i=g.memberOf.get(r);if(!n&&i)for(let{texel:n}of ae(i,r))Dn(n,e,t).forEach(i.dirty.add)}))},j=e=>{let t=g.memberOf.get(e);g.memberTextures.get(e)?.isOwned===!1&&(g.memberTextures.delete(e),t&&ae(t,e).forEach(({texel:e})=>t.dirty.add(e)))},oe=(e,t,n=null)=>{let r=g.memberOf.get(e),i=g.memberTextures.get(e);return!r||!i?!1:ae(r,e).some(e=>{let r=n===null?e.texel:wn(e,n,i.size);return r!==null&&En(r,t).length>0})},M=()=>{g.isCovered=!1,g.clusters.length!==0&&(v(),e.viewport(0,0,n.width,n.height),e.useProgram(c),e.bindVertexArray(p),e.activeTexture(e.TEXTURE0+a),e.uniform1i(d,a),e.uniform1f(f,1),e.disable(e.SCISSOR_TEST),e.disable(e.BLEND),g.clusters.forEach(({backgrounds:e})=>e.forEach(({piece:e,texture:t})=>re(t,e,Cn))),e.bindVertexArray(null))};return{arrange:ee,rebase:w,show:O,adopt:k,relight:A,forget:j,isLit:oe,flush:ie,uncover:()=>{g.clusters.length!==0&&(M(),g.lit=[])},repainted:()=>{g.isCovered=!1},generation:()=>g.generation,dispose:()=>{x(),e.deleteFramebuffer(h),e.deleteProgram(c)}}},Fn={boot:`contents-boot`,mount:`contents-mount`,staged:`contents-staged`,fontsReady:`contents-fonts-ready`,workerEvaluated:`glass-worker-evaluated`,workerWarmed:`glass-worker-warmed`,workerStarted:`glass-worker-started`,appear:`contents-appear`,firstVisible:`glass-first-visible`},In=/* @__PURE__ */ new Set,Ln=()=>performance.timeOrigin+performance.now(),Rn=e=>!In.has(e)&&(In.add(e),!0),{names:zn}=R,Bn=e=>e instanceof Error?`${e.name}: ${e.message}`:String(e),Vn=()=>{addEventListener(`error`,e=>H.mark(zn.error,0,`${e.message} at ${e.filename}:${e.lineno}`)),addEventListener(`unhandledrejection`,e=>H.mark(zn.rejection,0,Bn(e.reason)))},Hn=e=>{let t=e.getExtension(`WEBGL_debug_renderer_info`),n=t?e.getParameter(t.UNMASKED_RENDERER_WEBGL):e.getParameter(e.RENDERER),r=e.getContextAttributes();return`${e.drawingBufferWidth}x${e.drawingBufferHeight} ${String(n)}${r?.desynchronized?` desynchronized`:``}`},Un=(e,t)=>{e.addEventListener(`webglcontextlost`,()=>t(R.names.contextLost)),e.addEventListener(`webglcontextrestored`,()=>t(R.names.contextRestored))},Wn=/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/,Gn=/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/,Kn=/^#([\da-f]{3,8})$/i,qn=e=>{let t=e.length<=4?[...e].map(e=>e+e).join(``):e,n=e=>Number.parseInt(t.slice(e*2,e*2+2),16)/255;return[n(0),n(1),n(2),t.length===8?n(3):1]},Jn=e=>e===void 0?1:e.endsWith(`%`)?Number.parseFloat(e)/100:Number.parseFloat(e),Yn=e=>{if(e===`transparent`)return[0,0,0,0];let t=Kn.exec(e)?.[1];if(t)return qn(t);let n=Wn.exec(e);if(n)return[Number(n[1])/255,Number(n[2])/255,Number(n[3])/255,Jn(n[4])];let r=Gn.exec(e);if(r)return[Number(r[1]),Number(r[2]),Number(r[3]),Jn(r[4])];throw Error(`The page snapshot cannot read the colour ${e}`)},Xn=new Float32Array([-1,-1,1,-1,-1,1,1,1]),Zn=([e,t,n,r])=>[e*r,t*r,n*r,r],Qn=(e,t,n)=>e+(t-e)*n,$n=e=>e*e*(3-2*e),er=(e,t,n,r)=>{let{scale:i,pixels:a,tracks:o}=r,{material:s,lens:c,thumb:l}=n,{guards:u}=s,d={off:Zn(Yn(n.track.off)),on:Zn(Yn(n.track.on))};e.width=a.width,e.height=a.height;let f=Pt(t,`switches`),p=t.createBuffer();t.useProgram(f),t.bindBuffer(t.ARRAY_BUFFER,p),t.bufferData(t.ARRAY_BUFFER,Xn,t.STATIC_DRAW),t.enableVertexAttribArray(xt.location),t.vertexAttribPointer(xt.location,2,t.FLOAT,!1,0,0),t.viewport(0,0,a.width,a.height),t.disable(t.BLEND);let m=bt(),h=/* @__PURE__ */ new Map,g=m.follow({locate:e=>{let n=h.get(e);if(n!==void 0)return n;let r=t.getUniformLocation(f,e);return h.set(e,r),r},upload:(e,n,r)=>{let[i=0,a=0,o=0]=r;if(n===`int`)return t.uniform1i(e,i);if(n===`vec4s`)return t.uniform4fv(e,r);if(r.length===1)return t.uniform1f(e,i);if(r.length===2)return t.uniform2f(e,i,a);t.uniform3f(e,i,a,o)}}),_=(e,...t)=>void m.write(e,`float`,t),v=(e,t)=>void m.write(e,`vec4s`,t.flat()),[y,b,x]=Yn(r.ground),[S,C,ee]=Yn(l.color);m.write(`switchCount`,`int`,[o.length]),_(`view`,r.width,r.height),_(`scale`,i),_(`switchGround`,y,b,x),v(`switchTrack`,o.map(e=>[(e.x+e.width/2)*i,(e.y+e.height/2)*i,e.width*i,e.height*i])),_(`thumbColor`,S,C,ee),_(`lensCenterScale`,Math.max(u.minScale,c.centerScale.x),Math.max(u.minScale,c.centerScale.y)),_(`lensFlare`,c.flare*i),_(`lensFinish`,c.finish),_(`lensRimPull`,c.rimPull*i,c.rimBand*i),_(`lensSpecular`,c.specular,c.specularReach*i),_(`lensWash`,c.wash),_(`lensHairline`,c.hairline),_(`lensEdgeShade`,c.edgeShade,c.edgeShadeReach*i),ut(s.glass,u,i).forEach(([e,...t])=>_(e,...t));let w=({tint:e})=>d.off.map((t,n)=>Qn(t,d.on[n]??t,q(e,0,1))),T=({lift:e})=>[$n(q((e-c.clearFrom)/(c.clearBy-c.clearFrom),0,1)),Math.max(0,e),0,0],E=({lift:e})=>{let t=q(e,0,1);return[Qn(l.restShadow.opacity,l.heldShadow.opacity,t),Qn(l.restShadow.radius,l.heldShadow.radius,t)*i,Qn(l.restShadow.offset,l.heldShadow.offset,t)*i,0]};return{render:e=>{v(`switchTint`,e.map(w)),v(`switchThumb`,e.map(({thumb:e})=>[e.x*i,e.y*i,e.width*i,e.height*i])),v(`switchLens`,e.map(T)),v(`switchShadow`,e.map(E)),g(),t.drawArrays(t.TRIANGLE_STRIP,0,4)},dispose:()=>t.deleteBuffer(p)}},tr=({canvas:e,gl:t,emit:n,closed:r})=>{let i={running:null,pending:null,shown:null,source:null},a=()=>{let{running:e,pending:t}=i;if(e&&t){if(e.fences.reap(),e.fences.inFlight()>=e.framesInFlight)return e.fences.expedite(e.pollMs);i.pending=null,i.shown=t.frames,e.renderer.render(t.frames),i.source?.changed(),e.fences.fence(()=>{n({type:`presented`,sequence:t.sequence}),a()},e.pollMs)}},o=()=>{i.running&&i.shown&&(i.running.renderer.render(i.shown),i.source?.changed())};return{handle:n=>{if(n.type===`start`){let{loop:r,presentFences:o}=n.config.material;return i.running={renderer:er(e,t,n.config,n.scene),fences:Lt(t,o.pollMs),framesInFlight:r.framesInFlight,pollMs:o.pollMs},a()}if(n.type===`frame`)return i.pending={frames:n.frames,sequence:n.sequence},a();n.type===`source`?i.source=gn(n.port,()=>e,`eager`,o):(i.running?.fences.dispose(),i.running?.renderer.dispose(),i.running=null,r())}}},nr=({axes:[e,t,n,r],lift:i,centre:a,focus:o},s,c)=>{let l=s.x-o.x,u=s.y-o.y;return{x:a.x+e*l+n*u,y:a.y+t*l+r*u-c*i}},rr=[{x:-1,y:-1},{x:1,y:-1},{x:1,y:1},{x:-1,y:1}],ir=(e,t)=>{let n=Math.max(0,Math.min(t,e.width/2,e.height/2)),r={x:e.width/2-n+n*Math.SQRT1_2,y:e.height/2-n+n*Math.SQRT1_2},i={x:e.x+e.width/2,y:e.y+e.height/2};return rr.map(e=>({x:i.x+e.x*r.x,y:i.y+e.y*r.y}))},ar=(e,t,n)=>{let r=Math.round(Math.min(e.y,t.y));return{x:Math.round(e.x-n/2),y:r,width:n,height:Math.round(Math.max(e.y,t.y))-r}},or=e=>{let t=e.map(e=>e.x),n=e.map(e=>e.y),r=Math.min(...t),i=Math.min(...n);return{x:r,y:i,width:Math.max(...t)-r,height:Math.max(...n)-i}},sr=(e,t)=>{if(!e)return t;let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},cr=(e,{x:t,y:n,width:r,height:i},a)=>or([{x:t,y:n},{x:t+r,y:n},{x:t,y:n+i},{x:t+r,y:n+i}].map(t=>nr(e,t,a))),lr=(e,t,n)=>({x:e.x+t.x/n.width*e.width,y:e.y+t.y/n.height*e.height,width:t.width/n.width*e.width,height:t.height/n.height*e.height}),ur=({x:e,y:t,width:n,height:r},i,a)=>{let o=Math.max(0,Math.floor(e-i)),s=Math.max(0,Math.floor(t-i)),c=Math.min(a.width,Math.ceil(e+n+i)),l=Math.min(a.height,Math.ceil(t+r+i));return c>o&&l>s?{x:o,y:s,width:c-o,height:l-s}:null},dr=({area:e,lens:t})=>{let n=t?Math.max(0,(t.edgeScale-1)*t.bezel):0;return n>0?{x:e.x-n,y:e.y-n,width:e.width+n*2,height:e.height+n*2}:e},fr=({camera:e,canvas:t,layers:n,visible:r,changed:i,margin:a})=>{let o=n.flatMap(e=>{if(e.source.kind!==`echo`)return[];let n=y(e.area,r),a=n&&y(lr(e.area,i,t),n);return a?[{area:a,whole:e.area,elevation:e.elevation}]:[]});if(o.length===0)return null;let s=n.filter(e=>e.source.kind===`stack`&&o.some(({area:t})=>y(dr(e),t))),c=[...o.map(({area:t,elevation:n})=>cr(e,t,n)),...s.map(t=>cr(e,t.area,t.elevation))].reduce(sr,null);return c&&ur(c,a,t)},pr=(e,t)=>{let n=[],r=[],i=/* @__PURE__ */ new Set,a={framebuffer:e.createFramebuffer(),colour:e.createRenderbuffer(),size:{width:0,height:0}},o=()=>{let t={buffer:e.createBuffer(),bytes:0,pixels:/* @__PURE__ */ new Uint8ClampedArray};return r.push(t),t},s=t=>{let r=n.pop()??o();return r.bytes<t&&(e.bindBuffer(e.PIXEL_PACK_BUFFER,r.buffer),e.bufferData(e.PIXEL_PACK_BUFFER,t,e.STREAM_READ),r.bytes=t,r.pixels=new Uint8ClampedArray(t)),r},c=({width:t,height:n})=>{e.bindFramebuffer(e.DRAW_FRAMEBUFFER,a.framebuffer),a.size.width>=t&&a.size.height>=n||(a.size={width:Math.max(a.size.width,t),height:Math.max(a.size.height,n)},e.bindRenderbuffer(e.RENDERBUFFER,a.colour),e.renderbufferStorage(e.RENDERBUFFER,e.RGBA8,a.size.width,a.size.height),e.framebufferRenderbuffer(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.RENDERBUFFER,a.colour),e.bindRenderbuffer(e.RENDERBUFFER,null))},l=(t,r)=>{let i=t.pixels.subarray(0,r.width*r.height*4);e.bindBuffer(e.PIXEL_PACK_BUFFER,t.buffer),e.getBufferSubData(e.PIXEL_PACK_BUFFER,0,i),e.bindBuffer(e.PIXEL_PACK_BUFFER,null);let a=createImageBitmap(new ImageData(i,r.width,r.height)),o=()=>n.push(t);return a.then(o,o),a};return{read:({crop:n,size:r})=>{let o={width:e.drawingBufferWidth,height:e.drawingBufferHeight};if(o.width===0||o.height===0||r.width<=0||r.height<=0)return null;let u=cn(n,o),d=Math.max(0,Math.min(o.width-1,u.x)),f=Math.max(0,Math.min(o.height-1,u.y)),p=Math.min(o.width-d,u.width),m=Math.min(o.height-f,u.height),h=s(r.width*r.height*4),g=o.height-f-m;return e.bindFramebuffer(e.READ_FRAMEBUFFER,null),c(r),e.blitFramebuffer(d,g,d+p,g+m,0,r.height,r.width,0,e.COLOR_BUFFER_BIT,e.LINEAR),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),e.bindFramebuffer(e.READ_FRAMEBUFFER,a.framebuffer),e.bindBuffer(e.PIXEL_PACK_BUFFER,h.buffer),e.readPixels(0,0,r.width,r.height,e.RGBA,e.UNSIGNED_BYTE,0),e.bindBuffer(e.PIXEL_PACK_BUFFER,null),e.bindFramebuffer(e.READ_FRAMEBUFFER,null),dn(()=>new Promise((e,n)=>{i.add(n),t.fence(()=>{i.delete(n),l(h,r).then(e,n)})}))},dispose:()=>{i.forEach(e=>e(/* @__PURE__ */ Error(`The snapshot frame readback was disposed`))),i.clear(),r.splice(0).forEach(({buffer:t})=>e.deleteBuffer(t)),e.deleteFramebuffer(a.framebuffer),e.deleteRenderbuffer(a.colour),n.length=0}}},mr=(e,t)=>{if(!e)return t;let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},hr=(e,{x:t,y:n})=>({...e,x:e.x+t,y:e.y+n}),gr=(e,t,n)=>{let r=cr(e,n.area,n.elevation),i=n.dropLine[3]>0?mr(r,cr(e,n.area,0)):r;return n.hasShadow?mr(i,hr(r,t.shadow.offset)):i},_r=({x:e,y:t,width:n,height:r},i,a)=>{let o=Math.max(0,Math.floor(e-i)),s=Math.max(0,Math.floor(t-i)),c=Math.min(a.width,Math.ceil(e+n+i)),l=Math.min(a.height,Math.ceil(t+r+i));return c>o&&l>s?{x:o,y:s,width:c-o,height:l-s}:null},vr=({camera:e,canvas:t,scene:n,visible:r})=>{let i=n.layers.reduce((t,i)=>{let a=y(i.area,r);return a?mr(t,gr(e,n,{...i,area:a})):t},null);return i&&_r(i,n.outlineWidth+n.dropLineWidth+2,t)},yr=(e,t)=>mr(e,t),br=(e,{camera:t,canvas:n,scene:r,visible:i})=>{let a={changed:e,damage:e,levels:r.echoLevels};for(;a.levels>0;){let e=fr({camera:t,canvas:n,layers:r.layers,visible:i,changed:a.changed,margin:r.echoMargin});if(!e)break;a.damage=mr(a.damage,e),a.changed=e,--a.levels}return a.damage},xr=({camera:e,canvas:t,scene:n,visible:r,before:i})=>{let a=[...i,...n.glass].map(t=>gr(e,n,t)).reduce(mr,null),o=n.echoMargin+n.outlineWidth+n.dropLineWidth,s=a&&_r(a,o,t);return s&&br(s,{camera:e,canvas:t,scene:n,visible:r})},Sr=({camera:e,canvas:t,scene:n,visible:r,sources:i})=>{let a=n.layers.reduce((t,a)=>{if(a.source.kind!==`live`||!i.has(a.source.id))return t;let o=y(a.area,r);return o?mr(t,gr(e,n,{...a,area:o})):t},null),o=n.echoMargin+n.outlineWidth+n.dropLineWidth,s=a&&_r(a,o,t);return s&&br(s,{camera:e,canvas:t,scene:n,visible:r})},Cr=({x:e,y:t,width:n,height:r},i)=>({x:e/i.width,y:t/i.height,width:n/i.width,height:r/i.height}),wr=({top:e,height:t,viewportHeight:n},r)=>{let i=t-n;return i<=0?1:q((r-e)/i,0,1)},Tr={source:{device:`iPhone 17 Pro simulator`,system:`iOS 27.0 (24A434)`,screen:{width:402,height:874,scale:3},subjects:[`SwiftUI glassEffect(.regular) circle 48, capsules 48x100 and 200x48`,`Safari bottom toolbar buttons and address pill`],crossCheck:`Safari toolbar glass reads the same body values as glassEffect(.regular) to within 2 levels`,method:`probe/ in the repository root: controlled backgrounds, simctl screenshots, numpy analysis`},light:{tone:{liftChannel:132.5,gain:.474,curve:0,appliedTo:`luminance`,saturation:.9,greyResidualLevels:1.2},blur:{wideSigma:16,sharpShare:.33,sharpSigma:.47,wideBlurGamma:1.4},rim:{lightAxis:`vertical`,entryPeakLevels:31,exitPeakLevels:31,width:1.2,angularPower:3,blend:`additive`},bodySheen:{startLevels:10,depth:6,falloff:`linear`,blend:`screen`,onBothLitArcs:!0},innerShade:{amount:.019,top:{peak:7,end:18},sides:{fullUntil:5,end:17},bottom:0},hairline:{sideLevels:78,topAndBottomLevels:24,width:.67,placement:`outside the edge`,blend:`subtractive`},shadow:{opacity:.012,sigma:2.2,offset:7,goneBy:10.5},dispersionLevels:2},dark:{tone:{liftChannel:32,gain:.99,curve:.395,appliedTo:`luminance`,saturation:1.2,greyResidualLevels:1},blur:{wideSigma:16,sharpShare:.25,sharpSigma:.48,wideBlurGamma:.8},rim:{lightAxis:`vertical`,entryPeakLevels:44,exitPeakLevels:44,width:1.2,angularPower:3,blend:`additive`},bodySheen:{startLevels:12,depth:5.5,falloff:`linear`,blend:`screen`,onBothLitArcs:!0},innerShade:{amount:.017,top:{peak:7,end:18},sides:{fullUntil:5,end:17},bottom:0},hairline:{sideLevels:77,topAndBottomLevels:0,width:.67,placement:`outside the edge`,blend:`subtractive`},shadow:{opacity:.012,sigma:2.2,offset:7,goneBy:10.5},dispersionLevels:2},refraction:{startsInsideEdge:11,peakOffsetAtEdge:10,foldsOverAtRim:!0,fittedBezel:15,fittedEdgeScale:.5,fittedFalloff:2.5},thickPanel:{size:{width:250,height:160},light:{black:136,white:254},dark:{black:32,white:122},sharpSigma:6.7,wideSigma:21.7},fitError:{unit:`mean absolute 8-bit levels against native, circle and both capsules`,light:{solids:{body:1.06,rim:1.75,shadow:.2},allBackgrounds:{body:2.54,rim:4.72,shadow:.18},before:{body:57.08,rim:55.56,shadow:.53}},dark:{solids:{body:.91,rim:2.14,shadow:.29},allBackgrounds:{body:2.65,rim:5.11,shadow:.24},before:{body:75.37,rim:72.32,shadow:.49}}}},{motion:Y,sizes:X,type:Er,light:Dr,dark:Or}={source:{device:`iPhone 17 Pro simulator`,system:`iOS 27.0 (24A434)`,screen:{width:402,height:874,scale:3,safeTop:62,safeBottom:34},reference:`Safari tab overview filter menu`,instrumentedTwin:`SwiftUI toolbar Menu sampled in process on every display link tick`,tokens:`control.glass is the 48 pt glassEffect(.regular) circle probed in native-glass-spec, and space is the iOS 8 pt layout grid: compact 8, regular 16`},motion:{open:{dampingRatio:.75,response:.35},close:{dampingRatio:.8,response:.49},progressPeak:1.028,progressTrough:-.015,panel:{seedSide:{shortPanel:18,tallPanel:12},seedAspect:1,growsFrom:`buttonCentre`,widthFollows:`progress`,heightFollows:`widthShareTimesAspectProgress`},button:{endScale:.25,travelTowardPanelCentre:.25,opacityFollows:`oneMinusProgress`,blurAtEnd:4},content:{opacityFollows:`progress`,blurAtStart:4,anchor:{x:.5,y:0},openScale:{from:1.305,to:1,spring:{dampingRatio:.75,response:.61}},firstLegibleAt:{seconds:.147,scale:1.14},settledAt:{seconds:.33,scale:1},closeScalePerProgressLost:3,closeGoneBelowProgress:.8},kick:{axis:`vertical`,direction:`towardPanel`,open:{panel:{velocityPerDistance:7,dampingRatio:.64,response:.38}},close:{panel:{velocityPerDistance:11.2,dampingRatio:.81,response:.335},button:{velocityPerDistance:-2.05,dampingRatio:.68,response:.585}},peakShareOfDistance:{open:.2,closePanel:.25,closeButton:-.09}},lensing:{blur:{velocity:114,dampingRatio:.77,response:.34,peak:2.7},displacementPeak:{shortPanel:-13.3,tallPanel:-35}},rowHighlight:{delaySeconds:.16,delayWhileMovingSeconds:.074,fadeIn:{dampingRatio:1,response:.28},rowChange:`instant`,rowChangeFrames:1,releaseFade:`instant`,lens:!1},flex:{drivenBy:`fingerTravelSinceTouchDown`,fixedEdge:`outer`,awayFromButton:{far:{perTravel:.0224,limit:23.1},near:{perTravel:.0102,limit:13.6},inner:{perTravel:.0174,limit:3.44}},towardButton:{far:{perTravel:.0485,limit:1.24},near:{perTravel:.0104,limit:12.3},inner:{perTravel:0,limit:0}},release:{dampingRatio:.5,response:.59},fingerOutsidePanelPullsHarder:!0},overscroll:{rubberBand:{coefficient:.55,dimension:`scrollViewHeight`,scrollViewHeight:`screen`,panSlop:14},webkitRubberBand:{coefficient:.55,dimension:`elementHeight`,panSlop:10},release:{dampingRatio:1,response:.4},containerStretchesWithOverscroll:!1,glassParametersChange:!1},contextMenu:{open:{dampingRatio:.79,response:.3},liftSeconds:.53,liftScale:1.037}},sizes:{space:{compact:8,regular:16},control:{glass:48},button:{diameter:44,hitSide:36},panel:{width:250,cornerRadius:32,cornerSmoothing:{radius:38,exponent:2.5},paddingBlock:10,maxHeight:520,maxHeightShareOfViewport:.595,maxHeightShareOfSafeArea:.668},row:{height:42,heightWithSubtitle:60,labelInset:28,labelInsetWithIcon:64,trailingInset:28,iconCentre:40.2,iconSide:21,subtitleGap:2.67},separator:{thickness:1,inset:24,gapBefore:10,gapAfter:10},highlight:{inset:10,radius:21},glow:{diameter:160,slidingDiameter:320}},type:{native:{title:{family:`SF Pro`,face:`.SFUI-Regular`,size:17,weight:400,opticalSize:17,lineHeight:20.287,labelHeight:20.333,tracking:0,xHeight:8.948,capHeight:11.978,ascender:16.187,descender:4.101},subtitle:{family:`SF Pro`,face:`.SFUI-Regular`,size:13,weight:400,lineHeight:15.514,labelHeight:15.667,tracking:0}},web:{title:{family:`"Allo", system-ui, -apple-system, "Segoe UI", sans-serif`,size:16.4,weight:400,opticalSize:16,lineHeight:20.33,letterSpacing:.17,letterSpacingEm:.0104},subtitle:{family:`"Allo", system-ui, -apple-system, "Segoe UI", sans-serif`,size:12.54,weight:400,opticalSize:12.54,lineHeight:15.67,letterSpacing:.13,letterSpacingEm:.0104},sizeShare:.9647,matched:{xHeightSize:16.39,capHeightSize:16.46,advanceErrorPerGlyph:0}}},light:{text:[0,0,0,.96],secondaryText:[60,60,67,.6],icon:[0,0,0,.96],separator:[0,0,0,.08],accent:[0,136,255,1],highlightLayer:[118,118,128,.12],highlightSeen:[0,0,0,.11],glowSeen:[255,255,255,0],material:{tintColor:[253,253,253],tintAmount:.535,saturation:1.2,blurSigma:12,seenOverBlack:[136,136,136],seenOverWhite:[254,254,254],seenOverMidGrey:[201,209,198],shadow:{opacity:.12,radius:24,offset:8,seenAtEdge:.075,reach:50},rim:{width:.67,darkenOverLight:.37,topHighlight:.17,bottomHighlight:.28,highlightDepth:1.3},dimming:0}},dark:{text:[255,255,255,.96],secondaryText:null,icon:[255,255,255,.96],separator:[255,255,255,.08],accent:null,highlightLayer:null,highlightSeen:[255,255,255,.12],glowSeen:[255,255,255,.1],material:{tintColor:[49,49,49],tintAmount:.651,saturation:1.3,blurSigma:8.4,seenOverBlack:[32,32,32],seenOverWhite:[121,121,121],seenOverMidGrey:[110,113,108],shadow:{opacity:.18,radius:24,offset:8,seenAtEdge:.12,reach:50},rim:{width:.67,darkenOverLight:0,topHighlight:.21,bottomHighlight:.23,highlightDepth:1.3},dimming:0}},glassFilter:{shared:{blurRadius:5,backdropScale:.25,blurFillRadius:8,bleedRadius:87.5,innerRefraction:{height:20,amount:-60},outerRefraction:{height:50,amount:62.5},refractionOpacity:.6,shadowRadius:24,shadowOffset:8,shadowFillAlpha:.3,ringShadow:{blur:5,stroke:4,offset:8,opacity:.06},keyFillHighlight:{amount:.4,height:.533,angle:1.5708},contentVibrancy:[1.1202,-.1894,-.019,0,.1471,-.0563,.9871,-.0191,0,.1471,-.0563,-.1893,1.1574,0,.1471,0,0,0,1,0]},light:{faceSaturation:1.2,faceWhite:1.03,faceBlack:.4,faceFill:[255,255,255,.2],bleedOpacity:.5,bleedSaturation:1.2,lightenOpacity:.9,darkenOpacity:0,shadowOpacity:.4,highlightSpread:1.6755},dark:{faceSaturation:1.3,faceWhite:1.125,faceBlack:.125,faceFill:[0,0,0,0],bleedOpacity:.8,bleedSaturation:1,lightenOpacity:0,darkenOpacity:.9,shadowOpacity:.6,highlightSpread:1.309},button:{innerRefraction:{height:11,amount:-22},outerRefraction:{height:16,amount:16},shadowRadius:4,shadowOpacity:.04,bleedRadius:0}},fit:{open:{progressRmse:3e-4,runs:9,videoResponse:.341,videoDampingRatio:.758,videoRmse:.012},close:{progressRmse:3e-4,runs:9,videoResponse:.486,videoDampingRatio:.847,videoRmse:.024},geometryRmse:.05,contentScaleRmse:.0065,contentScaleStep:.01,kickRmse:.9,overscroll:{contentRmse:.86,webkitContentRmse:.26,flexRmse:.18,contentReleaseRmse:3.6,flexReleaseRmse:.09}}},kr=Er.web.title,Ar=({opacity:e,sigma:t,offset:n})=>({opacity:e,radius:t,offset:n}),jr={lift:[0,0,0],gain:1,curve:0,saturation:1},Mr={diameter:56,icon:26,stroke:1.9,grooveInset:22},Nr={diameter:X.control.glass,lensScale:X.control.glass/Mr.diameter,iconShare:Mr.icon/Mr.diameter,strokeShare:Mr.stroke/Mr.diameter,grooveInsetShare:Mr.grooveInset/Mr.diameter},Pr=({opacity:e,radius:t,offset:n})=>({opacity:e,radius:t,offset:n}),Fr={button:{stretch:{gain:2,widenShare:.5,shiftShare:.84,reboundGain:2,release:{dampingRatio:.36,response:.3625}},diameter:Nr.diameter,lensScale:Nr.lensScale,edgeInset:X.space.regular,topInset:X.space.compact,iconSize:Nr.diameter*Nr.iconShare,iconStroke:Nr.diameter*Nr.strokeShare,pressScale:1.164,openScale:Y.button.endScale,travel:{share:Y.button.travelTowardPanelCentre,open:{dampingRatio:1,response:.2},close:Y.close},rise:{dampingRatio:1,response:.113},fall:{dampingRatio:.36,response:.3625},fallsIfPeakedOnRelease:!1,holdToOpenSeconds:Y.rowHighlight.delaySeconds,touchLight:{lift:.1,spot:.5,radius:70,glowGain:1,band:{reach:1,resistance:.55},rise:{dampingRatio:1,response:.06},fall:{dampingRatio:1,shareOfButtonSettle:.75,settleTolerance:.01,settleStepSeconds:.001}}},panel:{width:264,cornerRadius:X.panel.cornerRadius,paddingBlock:X.panel.paddingBlock,paddingInline:X.highlight.inset,maxHeightShare:X.panel.maxHeightShareOfViewport,viewportInset:16,offsetInline:0,offsetBlock:0,edgeFade:6,seedSide:Y.panel.seedSide.shortPanel},row:{minHeight:X.row.height,paddingInline:X.row.labelInset-X.highlight.inset,paddingBlock:(X.row.height-kr.lineHeight)/2,paddingInlineWithIcon:X.row.labelInsetWithIcon-X.highlight.inset,iconCentre:X.row.iconCentre-X.highlight.inset,iconSide:X.row.iconSide,nestedIndent:16,fontSize:kr.size,lineHeight:kr.lineHeight,fontWeight:kr.weight,letterSpacing:kr.letterSpacing,fontFamily:kr.family,lineClamp:1,overflowMark:`…`},separator:{thickness:X.separator.thickness,inset:X.separator.inset-X.highlight.inset,gapBefore:X.separator.gapBefore,gapAfter:X.separator.gapAfter,color:{light:Dr.separator,dark:Or.separator}},overscroll:{rubberBand:{coefficient:Y.overscroll.rubberBand.coefficient,nativeHeightShareOfViewport:1,heldShareOfList:.99},flex:{gain:6,axisShare:{x:.25,y:1},translate:{perTravel:.1,limit:.5},velocity:{boostPerSpeed:375e-6,maxBoost:2,travelPerBoost:80,windowMs:80,historyCapacity:32,msPerSecond:1e3,decay:{dampingRatio:1,response:.35}},awayFromButton:{stretch:{edge:`far`,...Y.flex.awayFromButton.far},inner:Y.flex.awayFromButton.inner},towardButton:{stretch:{edge:`near`,...Y.flex.towardButton.near},inner:Y.flex.towardButton.inner},release:Y.flex.release},release:{spring:Y.overscroll.release,velocityWindowSeconds:.05}},holdScroll:{speed:{edgeBand:X.row.height,least:120,most:800,exponent:1},revealInset:X.panel.paddingBlock,ramp:{dampingRatio:1,response:.12},reveal:{dampingRatio:1,response:.3}},highlight:{light:Dr.highlightSeen,dark:Or.highlightSeen,gradient:0},motion:{open:Y.open,close:Y.close,kick:{open:Y.kick.open.panel,close:{dampingRatio:Y.kick.close.panel.dampingRatio,response:Y.kick.close.panel.response}},rowHighlight:Y.rowHighlight,pill:{fadeIn:Y.rowHighlight.fadeIn,slide:{dampingRatio:.9,response:.15}},content:Y.content},lens:{chromaticAberration:.44},progress:{articleSelector:`article`,buttonGap:8,cornerRadius:Nr.diameter/2,minimumFill:.01,widthShare:.5,frost:{intensity:0,mostSigmaShare:1,sharpBelowSigma:2,cell:1,samplesPerPoint:2,softness:0},refraction:.9375,buttonRefraction:1,lens:{chromaticAberration:.22,edgeScale:2/3},tint:{hue:215,saturation:0,strength:0},groove:{inline:Nr.diameter*Nr.grooveInsetShare,height:6},fill:{light:[14,14,14,.9],dark:[250,250,250,.9]},track:{light:[120,120,128,.2],dark:[235,235,245,.2]},tone:{light:jr,dark:jr},shadow:{light:Ar(Tr.light.shadow),dark:Ar(Tr.dark.shadow)},dissolve:{blur:{startsAtOpen:0,fullAtOpen:.6,radius:3,tapShare:.5},fade:{startsAtOpen:.15,goneAtOpen:.9}}},appear:{spring:{dampingRatio:1,response:.6}},shadow:{closed:{light:Ar(Tr.light.shadow),dark:Ar(Tr.dark.shadow)},open:{light:Pr(Dr.material.shadow),dark:Pr(Or.material.shadow)},reach:Math.max(Dr.material.shadow.reach,Or.material.shadow.reach)}};Fr.button.fall,Fr.progress.frost.intensity;let Ir=(e,t,n)=>({...e,width:e.width*Math.max(n,t)}),Lr={sheets:{vertex:`#version 300 es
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
}`,fragment:`#version 300 es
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
}`},lines:{vertex:`#version 300 es
in vec3 pixel;
uniform vec2 canvas;
uniform float reach;
void main() {
  gl_Position = vec4(pixel.x / canvas.x * 2.0 - 1.0, 1.0 - pixel.y / canvas.y * 2.0, clamp(-pixel.z / reach, -1.0, 1.0), 1.0);
}`,fragment:`#version 300 es
precision mediump float;
uniform vec4 tint;
out vec4 color;
void main() {
  color = tint;
}`}},Rr=/* @__PURE__ */ new WeakMap,zr=(e,{vertex:t,fragment:n})=>{let r=[e.VERTEX_SHADER,e.FRAGMENT_SHADER].map(r=>{let i=e.createShader(r);if(!i)throw Error(`The snapshot sheet shader could not be created`);return e.shaderSource(i,r===e.VERTEX_SHADER?t:n),e.compileShader(i),i}),i=e.createProgram();return r.forEach(t=>e.attachShader(i,t)),e.linkProgram(i),{program:i,shaders:r}},Br=(e,t)=>{let n=Rr.get(e)??/* @__PURE__ */ new Map;Rr.set(e,n);let r=n.get(t);if(r)return r;let i=zr(e,Lr[t]);return n.set(t,i),i},Vr=e=>{for(let t of Object.keys(Lr))Br(e,t)},Hr=(e,t)=>{let n=Rr.get(e)?.get(t);n&&!e.isProgram(n.program)&&Rr.get(e)?.delete(t);let{program:r,shaders:i}=Br(e,t);if(e.getProgramParameter(r,e.LINK_STATUS))return r;let a=i.find(t=>!e.getShaderParameter(t,e.COMPILE_STATUS));throw Error(String(a?e.getShaderInfoLog(a):e.getProgramInfoLog(r)))},Ur=(e,t)=>t-e,Wr=[`depth`,`area`,`bounds`,`extent`,`lens`,`focus`,`axes`,`centre`,`canvas`,`image`,`window`,`ground`,`line`,`fill`,`tint`,`lineWidth`,`radius`,`inked`,`flipped`],Gr=[`canvas`,`tint`,`reach`],Kr={x:0,y:0,width:1,height:1},qr=({placements:e})=>{if(e.length===0)return null;let t=Math.min(...e.map(({page:e})=>e.x)),n=Math.min(...e.map(({page:e})=>e.y)),r=Math.max(...e.map(({page:e})=>e.x+e.width)),i=Math.max(...e.map(({page:e})=>e.y+e.height));return{x:t,y:n,width:r-t,height:i-n}},Jr=(e,t)=>{if(!e)return t;let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},Yr=(e,t,n,r,i)=>{let a=cr(e,n,r.elevation),o=Math.ceil(t.outlineWidth)+2,s={x:a.x-o,y:a.y-o,width:a.width+o*2,height:a.height+o*2};if(y(s,i))return!0;if(!r.hasShadow)return!1;let c={x:s.x+t.shadow.offset.x,y:s.y+t.shadow.offset.y,width:s.width,height:s.height};return y(c,i)!==null},Xr=(e,t,n)=>{if(!t||e.length===0)return[...e];let r=Ur(t.depth,n),i=t.article?wr(t.article,r):0,a=t.groove?Ir(t.groove,i,t.minimumFill):null;return e.map(e=>{let t=e.source.kind===`tint`&&a?a:e.area;return{...e,area:{...t,y:t.y+r}}})},Zr=e=>{let{imageUnit:t}=e,n=[0,0,0,0],i={surface:null,painted:/* @__PURE__ */ new Map,live:/* @__PURE__ */ new Map,drawn:/* @__PURE__ */ new Map,echo:null,staged:null,scene:null,view:null,refracted:null,samples:0,fences:null,readback:null,presentedGlass:[],isWholeDamaged:!0,clip:null,fenceSpec:null,scheduled:!1,isStale:!1,isShown:!0,isGlassDamaged:!1,damagedLive:/* @__PURE__ */ new Set,waiting:null},{emit:a}=e,o=()=>{if(!i.staged)return;let e=Xr(i.staged.glass,i.staged.glassTrack,i.view?.focus.y??0);i.scene={...i.staged,glass:e,layers:[...i.staged.layers,...e]}},s=e=>{i.staged=e,o()},l=([e,t,n,r])=>[e*r,t*r,n*r,r],u=(e,t,n)=>{let r=Hr(e,t),i=Object.fromEntries(n.map(t=>[t,e.getUniformLocation(r,t)]));return{program:r,vertices:e.createVertexArray(),uniforms:i}},d=(e,{program:t,vertices:n},r,i,a)=>{let o=e.createBuffer();e.bindVertexArray(n),e.bindBuffer(e.ARRAY_BUFFER,o),i&&e.bufferData(e.ARRAY_BUFFER,i,e.STATIC_DRAW);let s=e.getAttribLocation(t,r);return e.enableVertexAttribArray(s),e.vertexAttribPointer(s,a,e.FLOAT,!1,0,0),e.bindVertexArray(null),o},f=(e,t)=>({framebuffer:e.createFramebuffer(),colour:e.createRenderbuffer(),depth:e.createRenderbuffer(),samples:Math.min(t,e.getParameter(e.MAX_SAMPLES)),size:{width:0,height:0}}),p=({stage:e})=>e.samples===0,m=e=>p(e)?e.target:e.stage.framebuffer,h=e=>{let{gl:t,size:n,stage:r}=e;t.bindFramebuffer(t.FRAMEBUFFER,m(e)),p(e)||(r.size.width!==n.width||r.size.height!==n.height)&&(t.bindRenderbuffer(t.RENDERBUFFER,r.colour),t.renderbufferStorageMultisample(t.RENDERBUFFER,r.samples,t.RGB8,n.width,n.height),t.framebufferRenderbuffer(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.RENDERBUFFER,r.colour),t.bindRenderbuffer(t.RENDERBUFFER,r.depth),t.renderbufferStorageMultisample(t.RENDERBUFFER,r.samples,t.DEPTH_COMPONENT24,n.width,n.height),t.framebufferRenderbuffer(t.FRAMEBUFFER,t.DEPTH_ATTACHMENT,t.RENDERBUFFER,r.depth),r.size={width:n.width,height:n.height})},g=(e,t=null)=>{let{gl:n,size:r,stage:i,target:a}=e;if(p(e))return n.invalidateFramebuffer(n.FRAMEBUFFER,[a===null?n.DEPTH:n.DEPTH_ATTACHMENT]),n.bindFramebuffer(n.FRAMEBUFFER,a);let{x:o,y:s,width:c,height:l}=t?M(r,t):{x:0,y:0,width:r.width,height:r.height};n.bindFramebuffer(n.READ_FRAMEBUFFER,i.framebuffer),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,a),n.blitFramebuffer(o,s,o+c,s+l,o,s,o+c,s+l,n.COLOR_BUFFER_BIT,n.NEAREST),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[n.COLOR_ATTACHMENT0,n.DEPTH_ATTACHMENT]),n.bindFramebuffer(n.FRAMEBUFFER,a)},_=e=>{let t=e.getExtension(`EXT_texture_filter_anisotropic`);return t?{extension:t,most:e.getParameter(t.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}:null},v=(t,n)=>{let r=e.open(t,n===0),{gl:i}=r,a=u(i,`sheets`,Wr);d(i,a,`corner`,new Float32Array([0,0,1,0,0,1,1,1]),2);let o=u(i,`lines`,Gr);return{...r,sheets:a,lines:{...o,buffer:d(i,o,`pixel`,null,3)},anisotropic:_(i),stage:f(i,n),mipBuffers:{read:i.createFramebuffer(),draw:i.createFramebuffer()}}},b=({gl:e})=>{let n=e.createTexture();return e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),n},x=e=>({texture:b(e),size:{width:0,height:0},snapshot:null,window:null,ground:n,isMipped:!1,dirtyMip:null}),S=(e,t)=>{let n=i.painted.get(t);if(n)return n;let r=x(e);return i.painted.set(t,r),r},C=({gl:e},n,r)=>{let{texture:i,size:a}=n;(r.width!==a.width||r.height!==a.height)&&(e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,i),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,r.width,r.height,0,e.RGBA,e.UNSIGNED_BYTE,null),a.width=r.width,a.height=r.height,n.isMipped=!1,n.dirtyMip=null)},ee=({gl:e,mipBuffers:t},n,r,i,a,o)=>{o&&e.disable(e.SCISSOR_TEST);let s=r.width,c=r.height,l=Math.max(0,Math.floor(i.x)-1),u=Math.max(0,Math.floor(i.y)-1),d=Math.min(s,Math.ceil(i.x+i.width)+1),f=Math.min(c,Math.ceil(i.y+i.height)+1),p=1;for(;s>1||c>1;){let r=Math.max(1,s>>1),i=Math.max(1,c>>1),a=Math.max(0,Math.floor(l/2)),o=Math.max(0,Math.floor(u/2)),m=Math.min(r,Math.max(a+1,Math.ceil(d/2))),h=Math.min(i,Math.max(o+1,Math.ceil(f/2))),g=a*2,_=o*2,v=Math.min(s,m*2),y=Math.min(c,h*2);e.bindFramebuffer(e.READ_FRAMEBUFFER,t.read),e.framebufferTexture2D(e.READ_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,n,p-1),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,t.draw),e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,n,p),e.blitFramebuffer(g,_,v,y,a,o,m,h,e.COLOR_BUFFER_BIT,e.LINEAR),s=r,c=i,l=a,u=o,d=m,f=h,p+=1}e.bindFramebuffer(e.READ_FRAMEBUFFER,t.read),e.framebufferTexture2D(e.READ_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,null,0),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,t.draw),e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,null,0),e.bindFramebuffer(e.FRAMEBUFFER,a),o&&e.enable(e.SCISSOR_TEST)},w=(e,n,r,i)=>{let{gl:a,anisotropic:o}=e;n.isMipped&&n.dirtyMip&&n.size&&(ee(e,n.texture,n.size,n.dirtyMip,m(e),i),n.dirtyMip=null),a.activeTexture(a.TEXTURE0+t),a.bindTexture(a.TEXTURE_2D,n.texture),n.isMipped||(o&&a.texParameterf(a.TEXTURE_2D,o.extension.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(r,o.most)),a.generateMipmap(a.TEXTURE_2D),n.isMipped=!0,n.dirtyMip=null)},T=(e,{source:t,area:n,alpha:r},a,o)=>{if(t.kind===`tint`||t.kind===`stack`)return{page:n,alpha:0,isFlipped:!1};if(t.kind===`echo`)return i.echo?.isFilled?(w(e,i.echo,a,o),{page:n,alpha:r,isFlipped:!0}):null;if(t.kind===`image`){let s=i.drawn.get(t.name);return s?(w(e,s,a,o),{page:n,alpha:r,isFlipped:!1}):null}if(t.kind===`live`){let s=i.live.get(t.id);if(!s?.isFilled)return{page:n,alpha:0,isFlipped:!1};w(e,s,a,o);let c={x:n.x+s.place.x*n.width,y:n.y+s.place.y*n.height,width:s.place.width*n.width,height:s.place.height*n.height};return{page:{x:c.x-s.source.x/s.source.width*c.width,y:c.y-s.source.y/s.source.height*c.height,width:c.width/s.source.width,height:c.height/s.source.height},alpha:r,isFlipped:!1}}let s=i.painted.get(t.name),[c]=s?.window?.placements??[];return!s||!c?null:(w(e,s,a,o),{page:c.page,alpha:r,isFlipped:!1})},E=({x:e,y:t,width:n,height:r},i)=>i.x>=e&&i.y>=t&&i.x<=e+n&&i.y<=t+r,te=(e,t,n,r)=>(nr(t,n,0).y-t.centre.y)*e.depthSlope+r*t.lift/e.depthSlope,D=({x:e,y:t,width:n,height:r},i,a)=>[e,t,i,e+n,t,i,e,t+r,a,e,t+r,a,e+n,t,i,e+n,t+r,a],ne=(e,t,n)=>{let r=/* @__PURE__ */ new Map;for(let{area:i,radius:a,elevation:o,dropLine:s}of e.layers){if(s[3]<=0||o<=0)continue;let c=r.get(s)??{tint:s,vertices:[]};r.set(s,c);for(let r of ir(i,a).filter(e=>E(n,e))){let n=ar(nr(t,r,o),nr(t,r,0),e.dropLineWidth);c.vertices.push(...D(n,te(e,t,r,o),te(e,t,r,0)))}}return[...r.values()]},O=({gl:e,lines:t},n,r,i)=>{let a=ne(n,r,i),o=a.reduce((e,t)=>e+t.vertices.length,0);if(o===0)return[];let s=new Float32Array(o),c=[],l=0;for(let{tint:e,vertices:t}of a)t.length!==0&&(s.set(t,l),c.push({tint:e,start:l/3,count:t.length/3}),l+=t.length);return e.bindBuffer(e.ARRAY_BUFFER,t.buffer),e.bufferData(e.ARRAY_BUFFER,s,e.DYNAMIC_DRAW),c},re=({gl:e,lines:t,size:n},r,i)=>{if(i.length!==0){e.depthFunc(e.LEQUAL),e.depthMask(!1),e.useProgram(t.program),e.bindVertexArray(t.vertices),e.uniform2f(t.uniforms.canvas,n.width,n.height),e.uniform1f(t.uniforms.reach,r.depthReach);for(let{tint:n,start:r,count:a}of i)e.uniform4f(t.uniforms.tint,...l(n)),e.drawArrays(e.TRIANGLES,r,a);e.depthMask(!0),e.depthFunc(e.ALWAYS)}},ie=({gl:e,sheets:t},{centre:n},r,i,a,o)=>{e.depthMask(o),e.uniform2f(t.uniforms.centre,n.x+i.x,n.y+i.y-r),e.uniform4f(t.uniforms.fill,...l(a)),e.drawArrays(e.TRIANGLE_STRIP,0,4)},ae=(e,n,r)=>{let{gl:i,sheets:a}=e,{uniforms:o}=a;i.useProgram(a.program),i.bindVertexArray(a.vertices),i.uniform1i(o.image,t),i.uniform2f(o.canvas,e.size.width,e.size.height),i.uniform2f(o.focus,r.focus.x,r.focus.y),i.uniformMatrix2fv(o.axes,!1,r.axes),i.uniform1f(o.lineWidth,n.outlineWidth)},k=(e,t,r,{image:i,shown:a,bounds:o,extent:s,lens:c,radius:u,elevation:d,fill:f,outline:p,tint:m,hasShadow:h})=>{let{gl:g,sheets:_}=e,{uniforms:v}=_;g.uniform1f(v.radius,u),g.uniform1f(v.inked,i.alpha),g.uniform1f(v.flipped,+!!i.isFlipped),g.uniform4f(v.window,i.page.x,i.page.y,i.page.width,i.page.height),g.uniform4f(v.area,a.x,a.y,a.width,a.height),g.uniform4f(v.bounds,o.x,o.y,o.width,o.height),g.uniform4f(v.extent,s.x,s.y,s.width,s.height),g.uniform4f(v.lens,c?.bezel??0,c?.edgeScale??1,c?.edgeFalloff??1,t.mipBias+(c?.blurLevels??0)),g.uniform4f(v.ground,...l(f)),g.uniform4f(v.line,...l(p)),g.uniform4f(v.tint,...l(m));let y=d*r.lift;g.uniform3f(v.depth,t.depthSlope,y/t.depthSlope,t.depthReach),h&&ie(e,r,y,t.shadow.offset,t.shadow.color,!1),ie(e,r,y,{x:0,y:0},n,f[3]>0)},A=(e,t,r,i,a,o,s)=>{for(let c of o){if(!y(c.area,i))continue;let o=T(e,c,t.anisotropy,s);!o||o.alpha<=0||k(e,t,r,{image:o,shown:i,bounds:a.area,extent:c.area,lens:a.lens,radius:a.radius,elevation:a.elevation,fill:c.fill,outline:n,tint:n,hasShadow:!1})}},j=(e,t,r,i,a,o,s,c)=>{let l=y(o.area,i);if(!l||!Yr(r,t,l,o,a))return;o.isBacked&&A(e,t,r,l,o,s,c);let u=T(e,o,t.anisotropy,c);if(!u)return;let d={image:u,shown:l,bounds:o.area,extent:o.area,lens:null,radius:o.radius,elevation:o.elevation,fill:o.fill,outline:o.outline,tint:o.tint,hasShadow:o.hasShadow};if(o.source.kind!==`stack`)return k(e,t,r,d);k(e,t,r,{...d,outline:n,tint:n}),A(e,t,r,l,o,s,c),k(e,t,r,{...d,fill:n})},oe=(e,n)=>{let{gl:r,size:a}=e;i.echo??={texture:b(e),framebuffer:r.createFramebuffer(),size:{width:0,height:0},isFilled:!1,isMipped:!1,dirtyMip:null};let o=i.echo,s={width:Math.ceil(a.width/n),height:Math.ceil(a.height/n)};return o.size.width===s.width&&o.size.height===s.height||(r.activeTexture(r.TEXTURE0+t),r.bindTexture(r.TEXTURE_2D,o.texture),r.texImage2D(r.TEXTURE_2D,0,r.RGB8,s.width,s.height,0,r.RGB,r.UNSIGNED_BYTE,null),r.bindFramebuffer(r.FRAMEBUFFER,o.framebuffer),r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,o.texture,0),o.size=s,o.isFilled=!1,o.isMipped=!1,o.dirtyMip=null),o},M=(e,{x:t,y:n,width:r,height:i})=>({x:t,y:e.height-n-i,width:r,height:i}),N=(e,t)=>{let{gl:n,size:r,stage:i,target:a}=e;if(p(e))return;let{x:o,y:s,width:c,height:l}=M(r,t);n.bindFramebuffer(n.READ_FRAMEBUFFER,i.framebuffer),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,a),n.blitFramebuffer(o,s,o+c,s+l,o,s,o+c,s+l,n.COLOR_BUFFER_BIT,n.NEAREST),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,[n.COLOR_ATTACHMENT0,n.DEPTH_ATTACHMENT])},P=({gl:e,size:t,target:n},r,i,a)=>{let{x:o,y:s,width:c,height:l}=M(t,i),u=Math.floor(o/a),d=Math.floor(s/a),f=Math.ceil((o+c)/a),p=Math.ceil((s+l)/a);e.bindFramebuffer(e.READ_FRAMEBUFFER,n),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,r.framebuffer),e.blitFramebuffer(u*a,d*a,Math.min(t.width,f*a),Math.min(t.height,p*a),u,d,f,p,e.COLOR_BUFFER_BIT,e.LINEAR),r.isFilled=!0;let m={x:u,y:d,width:f-u,height:p-d},h=r.size.width*r.size.height;r.isMipped&&h>0&&m.width*m.height*4<h?r.dirtyMip=Jr(r.dirtyMip,m):(r.isMipped=!1,r.dirtyMip=null)},se=(e,t,r,a,o,s,c)=>{let{gl:u}=e;u.clearColor(...l(i.painted.get(`snapshot`)?.ground??n)),u.clearDepth(1),u.clear(u.COLOR_BUFFER_BIT|u.DEPTH_BUFFER_BIT),u.enable(u.BLEND),u.blendFunc(u.ONE,u.ONE_MINUS_SRC_ALPHA),u.enable(u.DEPTH_TEST),u.depthFunc(u.ALWAYS),ae(e,t,r),t.layers.forEach((n,i)=>j(e,t,r,a,o,n,t.layers.slice(0,i),c)),re(e,t,s),u.disable(u.DEPTH_TEST),u.depthMask(!0),u.disable(u.BLEND),u.bindVertexArray(null)},ce=(e,t,n,r,i,a=null)=>{let{gl:o,size:s}=e,c={changed:a??{x:0,y:0,width:s.width,height:s.height},levels:t.echoLevels};for(;c.levels>0;){let a=fr({camera:n,canvas:s,layers:t.layers,visible:r,changed:c.changed,margin:t.echoMargin});if(!a)break;P(e,oe(e,t.echoShrink),c.changed,t.echoShrink),o.bindFramebuffer(o.FRAMEBUFFER,m(e)),o.enable(o.SCISSOR_TEST),o.scissor(a.x,s.height-a.y-a.height,a.width,a.height),se(e,t,n,r,a,i,!0),o.disable(o.SCISSOR_TEST),N(e,a),c.changed=a,--c.levels}o.bindFramebuffer(o.FRAMEBUFFER,e.target)},le=(e,t,r,a)=>{let{size:o}=e,s=i.clip,c=t.clipsToSheets&&e.keepsFrames?vr({camera:r,canvas:o,scene:t,visible:a}):null,l=[o.width,o.height,...i.painted.get(`snapshot`)?.ground??n].join();return i.clip=c&&{key:l,reach:c},c&&s?.key===l?yr(s.reach,c):null},ue=()=>{let{surface:t,scene:r,view:a}=i;if(!i.isShown){i.isStale=!0;return}if(!t)return;let{fences:o,fenceSpec:s}=i;if(i.isStale=!1,o?.reap(),i.isStale=o!==null&&s!==null&&o.inFlight()>=s.framesInFlight,i.isStale){o?.expedite();return}let{gl:c,size:u}=t;if(h(t),c.disable(c.SCISSOR_TEST),c.viewport(0,0,u.width,u.height),!r||!a)return c.clearColor(...l(i.painted.get(`snapshot`)?.ground??n)),c.clear(c.COLOR_BUFFER_BIT),i.clip=null,g(t),e.presented(t,null,null),e.settle();let d={axes:r.axes,lift:r.lift,centre:{x:u.width/2+r.centreOffset.x,y:u.height/2+r.centreOffset.y},focus:a.focus},f=i.damagedLive.size>0?new Set(i.damagedLive):null;i.damagedLive.clear();let p=!i.isWholeDamaged&&t.keepsFrames&&i.presentedGlass.length>0,m=i.isGlassDamaged;i.isGlassDamaged=!1;let _=null;if(p){if(m||!f){let e=xr({camera:d,canvas:u,scene:r,visible:a.visible,before:i.presentedGlass});e&&(_=Jr(_,e))}if(f){let e=Sr({camera:d,canvas:u,scene:r,visible:a.visible,sources:f});e&&(_=Jr(_,e))}if(!_)return i.presentedGlass=r.glass,e.settle()}let v=performance.now(),y=O(t,r,d,a.visible),b=_??le(t,r,d,a.visible);_&&m&&!f&&L.tick(R.names.previewGlassOnly),_&&i.clip&&(i.clip={...i.clip,reach:yr(i.clip.reach,_)}),b&&(c.enable(c.SCISSOR_TEST),c.scissor(b.x,u.height-b.y-b.height,b.width,b.height)),se(t,r,d,a.visible,b??{x:0,y:0,width:u.width,height:u.height},y,b!==null),c.disable(c.SCISSOR_TEST),g(t,b),ce(t,r,d,a.visible,y,_),L.tick(R.names.previewPresent,performance.now()-v);let x=i.isWholeDamaged?null:_??xr({camera:d,canvas:u,scene:r,visible:a.visible,before:i.presentedGlass});i.isWholeDamaged=!1,i.presentedGlass=r.glass;let S=x&&Cr(x,u);i.refracted?.changed(S),e.presented(t,S,_??b),o?.fence(()=>{H.mark(R.names.previewGpuFrame,performance.now()-v),de()},s?.idlePollMs??16),e.settle()},de=()=>{i.isStale&&ue()},fe=(e=!0)=>{e&&(i.isWholeDamaged=!0),i.isStale=!0,i.scheduled||(i.scheduled=!0,setTimeout(()=>{i.scheduled=!1,i.isStale&&ue()},0))},pe=({gl:e,stage:t})=>{e.deleteRenderbuffer(t.colour),e.deleteRenderbuffer(t.depth),t.colour=e.createRenderbuffer(),t.depth=e.createRenderbuffer(),t.size={width:0,height:0},i.echo&&(e.deleteTexture(i.echo.texture),e.deleteFramebuffer(i.echo.framebuffer)),i.echo=null},me=(t,n)=>{if(i.isShown=n,i.isWholeDamaged=!0,i.clip=null,e.visibilityChanged?.(n),!n)return pe(t);i.isStale&&ue()},he=(e,t)=>{let{window:n,snapshot:r}=e;if(!n||!r)return;let i=r.paint(n.placements,t);if(e.isMipped&&t!==null){let t=i.reduce(Jr,e.dirtyMip),n=e.size.width*e.size.height;t&&n>0&&t.width*t.height*4<n?e.dirtyMip=t:(e.isMipped=!1,e.dirtyMip=null)}else e.isMipped=!1,e.dirtyMip=null;fe()},_e=(t,n,r)=>(n.snapshot??=ge(t.gl,{spec:r,target:()=>({texture:n.texture,size:n.size,resume:e.settle}),loadImage:F,invalidated:()=>he(n,null),awaited:()=>{},isIdle:e.isIdle}),n.snapshot),I=(e,t,n,r)=>{t.window=r,C(e,t,r.pixels),n.rescale(r.scale),n.paint(r.placements),t.isMipped=!1,t.dirtyMip=null},ve=(t,n,r,a,o)=>{if(o.kind===`window`){a.snapshot&&I(t,a,a.snapshot,o.window);return}let{layout:s,window:c,spec:l}=o,u=_e(t,a,l),d=o=>{if(!o)return;a.ground=s.ground,i.echo&&(i.echo.isFilled=!1),I(t,a,u,c);let d=r=>{setTimeout(()=>{if(a.snapshot===u){if(!e.isIdle())return d(l.nearFirst.idleRetryMs);!i.isShown&&!a.isMipped&&(w(t,a,n.anisotropy,!1),e.settle()),u.extend()}},r)};d(l.nearFirst.extendDelayMs+n.extendStaggerMs[r])},f=u.load(s,c.scale,qr(c));return typeof f==`boolean`?d(f):f.then(d)},ye=(e,t)=>{let n=e.snapshot?.patch(t)??null;if(n instanceof Promise)return n.then(t=>t?he(e,t):void 0);n&&he(e,n)},be=(e,t)=>{for(let{layer:n,scrolls:r}of t){let t=e.snapshot?.pan(n,r)??null;t&&he(e,t)}},xe=({place:e})=>e.x===0&&e.y===0&&e.width===1&&e.height===1,Se=(e,t,{tiles:n,demand:r})=>{let[i]=n;if(n.length===1&&i&&r.offset.x===0&&r.offset.y===0&&(xe(i)||i.source!==void 0)){let n=en(i.bitmap);t.sheet.width===n.width&&t.sheet.height===n.height?e.texSubImage2D(e.TEXTURE_2D,0,0,0,e.RGBA,e.UNSIGNED_BYTE,i.bitmap):(e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,i.bitmap),t.sheet=n),t.place=i.place,t.source=i.source??Kr}else{t.place=Kr,t.source=Kr,(t.sheet.width!==r.sheet.width||t.sheet.height!==r.sheet.height)&&(e.texImage2D(e.TEXTURE_2D,0,e.RGBA,r.sheet.width,r.sheet.height,0,e.RGBA,e.UNSIGNED_BYTE,null),t.sheet=r.sheet);for(let{bitmap:i,place:a}of n){let n=en(i),o=r.offset.x+Math.round(a.x*r.size.width),s=r.offset.y+Math.round(a.y*r.size.height);o+n.width<=t.sheet.width&&s+n.height<=t.sheet.height&&e.texSubImage2D(e.TEXTURE_2D,0,o,s,e.RGBA,e.UNSIGNED_BYTE,i)}}},Ce=({gl:n},r,a,o,s)=>{n.activeTexture(n.TEXTURE0+t),n.bindTexture(n.TEXTURE_2D,a.texture),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),Se(n,a,s),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),s.tiles.forEach(e=>e.bitmap.close()),a.isFilled=!0,a.isMipped=!1,o.postMessage({kind:`ready`}),e.settle(),i.damagedLive.add(r),fe(!1)},we=(n,r,a)=>{let{gl:o}=n,s=i.drawn.get(r)??{texture:b(n),isMipped:!1};i.drawn.set(r,s),o.activeTexture(o.TEXTURE0+t),o.bindTexture(o.TEXTURE_2D,s.texture),o.pixelStorei(o.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),o.texImage2D(o.TEXTURE_2D,0,o.RGBA,o.RGBA,o.UNSIGNED_BYTE,a),o.pixelStorei(o.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),a.close(),s.isMipped=!1,e.settle(),fe()},Te=e=>{let t=i.live.get(e);t?.port?.close(),t&&(t.port=null)},Ee=({gl:e},t)=>{let n=i.live.get(t);n&&(Te(t),e.deleteTexture(n.texture),i.live.delete(t))},z=(e,t,n)=>{Te(t);let r=i.live.get(t);if(!r){let t=b(e);e.gl.texParameteri(e.gl.TEXTURE_2D,e.gl.TEXTURE_MAX_LEVEL,2),r={texture:t,port:null,sheet:{width:0,height:0},place:Kr,source:Kr,isFilled:!1,isMipped:!1}}r.port=n,i.live.set(t,r),n.addEventListener(`message`,({data:a})=>{a.kind===`frame`&&i.live.get(t)===r&&r.port===n?Ce(e,t,r,n,a.frame):a.kind===`frame`&&a.frame.tiles.forEach(e=>e.bitmap.close())}),n.start()},De=t=>{i.painted.clear(),i.echo=null,i.isWholeDamaged=!0,i.clip=null,i.live.forEach(({port:e})=>e?.close()),i.live.clear(),i.drawn.clear(),i.surface=v(t,i.samples),i.fences=i.fenceSpec&&Lt(i.surface.gl,i.fenceSpec.pollMs),i.readback?.dispose(),i.readback=i.fences&&e.readsBack?pr(i.surface.gl,i.fences):null,a({type:`contextrestored`})},Oe=t=>e.watchContext(t,()=>a({type:`contextlost`}),()=>De(t)),ke=({gl:t,sheets:n,lines:r,stage:a,mipBuffers:o})=>{i.painted.forEach(({snapshot:e,texture:n})=>{e?.dispose(),t.deleteTexture(n)}),i.painted.clear(),i.live.forEach(({port:e,texture:n})=>{e?.close(),t.deleteTexture(n)}),i.live.clear(),i.drawn.forEach(({texture:e})=>t.deleteTexture(e)),i.drawn.clear(),i.echo&&(t.deleteTexture(i.echo.texture),t.deleteFramebuffer(i.echo.framebuffer)),i.echo=null,i.readback?.dispose(),i.fences?.dispose(),t.deleteRenderbuffer(a.colour),t.deleteRenderbuffer(a.depth),t.deleteFramebuffer(a.framebuffer),t.deleteFramebuffer(o.read),t.deleteFramebuffer(o.draw),[n,r].forEach(({vertices:e})=>t.deleteVertexArray(e)),t.deleteBuffer(r.buffer),i.surface=null,e.settle()},Ae=e=>console.error(`The snapshot preview dropped a command`,e),je=t=>{if(t.type===`start`){i.samples=t.samples,i.surface=v(t.canvas,t.samples),i.fenceSpec=t.fences,i.fences=Lt(i.surface.gl,t.fences.pollMs),i.readback=e.readsBack?pr(i.surface.gl,i.fences):null,s(t.scene),Oe(t.canvas);return}let{surface:n}=i;if(!n)throw Error(`The snapshot preview worker received a command before it started`);if(t.type===`resize`)return n.resize(t.pixels),i.isWholeDamaged=!0,i.clip=null,ue();if(t.type===`visibility`)return me(n,t.isShown);if(t.type===`refract`)i.refracted=e.refract(t.port,e=>i.readback?.read(e)??null,ue);else{if(t.type===`image`)return we(n,t.name,t.bitmap);if(t.type===`scene`)return s(t.scene),fe();if(t.type===`glass`){if(!i.staged)return;let e=t.glassTrack===void 0?i.staged.glassTrack??null:t.glassTrack;return s({...i.staged,glass:t.layers,glassTrack:e}),i.isGlassDamaged=!0,fe(!1)}if(t.type===`view`){if(i.view={focus:t.focus,visible:t.visible},o(),i.isWholeDamaged=!0,!i.isShown){i.isStale=!0;return}return ue()}if(t.type===`fonts`)return r(t.fonts);if(t.type===`rasters`)return c(t.rasters);if(t.type===`underlay`){if(!i.staged)throw Error(`The snapshot preview was given an underlay before its scene`);let e=ve(n,i.staged,t.source,S(n,t.source),t.underlay);return e instanceof Promise?e.then(()=>fe()):fe()}if(t.type===`layer`)return ye(S(n,t.source),t.layer);if(t.type===`pans`)return be(S(n,t.source),t.pans);if(t.type===`sink`)return z(n,t.source,t.port);if(t.type===`unsink`)return Te(t.source);if(t.type===`forget`)return Ee(n,t.source);ke(n),e.close()}},B=e=>{let t=(i.waiting??Promise.resolve()).then(e).catch(Ae);i.waiting=t,t.then(()=>{i.waiting===t&&(i.waiting=null)})},V=e=>{try{return je(e)}catch(e){Ae(e)}},U=e=>{if(i.waiting)return B(()=>je(e));let t=V(e);t instanceof Promise&&B(()=>t)};return{handle:e=>{if(e.type===`fonts`)return r(e.fonts);if(e.type===`rasters`)return c(e.rasters);U(e)}}},Qr=({gl:e,imageUnit:t,drawn:n,adopt:r,redraw:i,isIdle:a,resume:o,emit:s,visibilityChanged:c,closed:l})=>{let u={texture:e.createTexture(),depth:null,needsDepth:!1,target:e.createFramebuffer(),size:{width:0,height:0},display:null,hasFrame:!1},d=/* @__PURE__ */ new Set,f=({width:n,height:r})=>{u.size.width=n,u.size.height=r,u.hasFrame=!1,e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,u.texture),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texImage2D(e.TEXTURE_2D,0,e.RGB8,n,r,0,e.RGB,e.UNSIGNED_BYTE,null),e.bindFramebuffer(e.FRAMEBUFFER,u.target),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,u.texture,0),u.needsDepth&&(u.depth??=e.createRenderbuffer(),e.bindRenderbuffer(e.RENDERBUFFER,u.depth),e.renderbufferStorage(e.RENDERBUFFER,e.DEPTH_COMPONENT24,n,r),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.DEPTH_ATTACHMENT,e.RENDERBUFFER,u.depth)),o()},p=(t=null)=>{let{display:r,size:i}=u,a=n();if(!r||i.width<=0||i.height<=0||a.width<=0||a.height<=0)return;r.canvas.width!==i.width&&(r.canvas.width=i.width),r.canvas.height!==i.height&&(r.canvas.height=i.height);let o=t??{x:0,y:0,width:i.width,height:i.height},s=Math.max(0,Math.floor(o.x)),c=Math.max(0,Math.floor(o.y)),l=Math.min(i.width,Math.ceil(o.x+o.width)),d=Math.min(i.height,Math.ceil(o.y+o.height));if(!(l<=s||d<=c)){e.bindFramebuffer(e.READ_FRAMEBUFFER,u.target),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),e.disable(e.SCISSOR_TEST);for(let t=c;t<d;t+=a.height){let n=Math.min(a.height,d-t),o=i.height-t-n,c=a.height-n;for(let i=s;i<l;i+=a.width){let s=Math.min(a.width,l-i);e.blitFramebuffer(i,o,i+s,o+n,0,c,s,a.height,e.COLOR_BUFFER_BIT,e.NEAREST),r.drawImage(a,0,0,s,n,i,t,s,n)}}e.clearColor(0,0,0,0),e.clear(e.COLOR_BUFFER_BIT),e.bindFramebuffer(e.FRAMEBUFFER,null)}};return Zr({imageUnit:t,readsBack:!1,open:(t,n)=>{if(u.display=t.getContext(`2d`,{alpha:!1}),!u.display)throw Error(`The hosted snapshot preview needs a 2d canvas`);return u.needsDepth=n,f(t),{gl:e,target:u.target,size:u.size,keepsFrames:!0,resize:f}},emit:s,refract:e=>(e.addEventListener(`message`,({data:e})=>{if(e.kind===`disconnect`)return void d.delete(e.key);d.add(e.sink.key),e.sink.port.close(),u.hasFrame&&r(e.sink.key,u.texture,u.size,null),i()}),e.start(),{changed:()=>{}}),presented:(e,t,n)=>{let a=!u.hasFrame;u.hasFrame=!0,L.time(R.names.previewShow,()=>p(a?null:n)),[...d].map(e=>r(e,u.texture,u.size,a?null:t)).some(Boolean)&&i()},...c?{visibilityChanged:c}:{},settle:o,isIdle:a,watchContext:(e,t)=>n().addEventListener(`webglcontextlost`,t),close:()=>{l([...d]),e.deleteTexture(u.texture),u.depth&&e.deleteRenderbuffer(u.depth),e.deleteFramebuffer(u.target)}})},$r={visitors:{scriptSource:`https://cdn.visitors.now/v.js`,token:`6f985b53-9021-4ef4-9941-ff701e80693c`},googleAnalytics:{loaderSource:`https://www.googletagmanager.com/gtag/js`,measurementId:`G-P93BX55QZ1`},readDepth:{articleSelector:`article`,percentages:[25,50,75,100],reachedMargin:`1000000px 0px 0px 0px`,ratioTolerance:.005},demoInteraction:{triggers:[`pointerdown`,`keydown`]},outboundClick:{triggers:[`click`,`auxclick`],maximumTextLength:100},share:{contentType:`post`},events:{readDepth:`read_depth`,demoInteraction:`demo_interaction`,outboundClick:`outbound_click`,share:`share`,refreshVerdict:`refresh_verdict`,refreshWarningShown:`refresh_warning_shown`,refreshWarningOpened:`refresh_warning_opened`,refreshWarningHidden:`refresh_warning_hidden`,refreshWarningLatched:`refresh_warning_latched`,glassScaledDown:`glass_scaled_down`,scrollTrackerToggled:`scroll_tracker_toggled`,scrollTrackerState:`scroll_tracker_state`,fieldPerformance:`field_performance`,clientError:`client_error`,contextLost:`webgl_context_lost`},faults:{channelPrefix:`site-faults:`,workerNameSeparator:`|`,maximumMessageLength:100,contextLostMessage:`context lost`,pageSource:`page`,unknownSource:`unknown`},fieldPerformance:{secondMs:1e3,partialSecondMs:500,longestCountedStepMs:1e3,longMainFrameMs:50,longGlassGapCadences:2.5,shortestCadenceMs:1e3/120,cadenceSmoothing:.125,fullRateFps:110,highestCountedFps:160,lowPercentile:.1,demosMaximumLength:100,demosSeparator:`,`,unknownVerdict:`unknown`,hideEvents:{document:`visibilitychange`,window:`pagehide`},transport:`beacon`,device:{platforms:[{name:`ios`,userAgent:`iPhone|iPad|iPod`},{name:`ios`,userAgent:`Macintosh`,minTouchPoints:2},{name:`android`,userAgent:`Android`},{name:`macos`,userAgent:`Macintosh`},{name:`windows`,userAgent:`Windows`},{name:`linux`,userAgent:`Linux|CrOS`}],browsers:[{name:`edge`,version:`(?:Edg|EdgA|EdgiOS)/(\\d+)`},{name:`samsung`,version:`SamsungBrowser/(\\d+)`},{name:`opera`,version:`(?:OPR|OPiOS|OPT)/(\\d+)`},{name:`firefox`,version:`(?:Firefox|FxiOS)/(\\d+)`},{name:`chrome`,version:`(?:Chrome|CriOS)/(\\d+)`},{name:`safari`,version:`Version/(\\d+(?:\\.\\d+)?) .*Safari/`},{name:`ios-webview`,version:`OS (\\d+_\\d+) like Mac OS X`}],other:`other`}},devLogLabel:`analytics`},ei=/-[\w]{6,}$/,ti=/\.(?:[mc]?[jt]sx?)$/,ni=(e,t)=>{if(!e)return t;let n=e.split(/[?#]/)[0]??``;return n.slice(n.lastIndexOf(`/`)+1).replace(ti,``).replace(ei,``)||t},ri=(e,{maximumMessageLength:t})=>e.replace(/\s+/g,` `).trim().slice(0,t),ii=e=>e instanceof Error?`${e.name}: ${e.message}`:typeof e==`string`?e:Object.prototype.toString.call(e),ai=({message:e,filename:t,error:n},r,i,a)=>({kind:`error`,message:ri(e||ii(n),a),source:ni(t,i),context:r}),oi=(e,t,n,r)=>({kind:`rejection`,message:ri(ii(e),r),source:n,context:t}),si=(e,t,n,r)=>({kind:`contextlost`,message:ri(e||r.contextLostMessage,r),source:n,context:t}),ci=({workerNameSeparator:e},t)=>{let n=t.indexOf(e);return n<0?null:{label:t.slice(0,n),channel:t.slice(n+e.length)}},{faults:li}=$r,ui={channel:null,label:li.unknownSource},di=()=>{if(ui.channel)return ui.channel;let{name:e}=globalThis,t=typeof e==`string`?ci(li,e):null;if(!t)throw Error(`A worker that relays faults must be named with faultRelayName`);return ui.label=t.label,ui.channel=new BroadcastChannel(t.channel),ui.channel},fi=e=>di().postMessage(e),pi=()=>{di(),addEventListener(`error`,e=>fi(ai(e,`worker`,ui.label,li))),addEventListener(`unhandledrejection`,e=>fi(oi(e.reason,`worker`,ui.label,li)))},mi=e=>{di(),e.addEventListener(`webglcontextlost`,e=>fi(si(`statusMessage`in e&&typeof e.statusMessage==`string`?e.statusMessage:``,`worker`,ui.label,li)))},hi=()=>{},gi=(e,t=globalThis)=>{let n={handle:null},r=()=>{n.handle!==null&&(t.clearInterval(n.handle),n.handle=null)},i=()=>{n.handle===null&&(n.handle=t.setInterval(hi,e))};return{set:e=>e?i():r(),isAwake:()=>n.handle!==null}},_i=e=>typeof e==`object`&&!!e&&e.type===`worker-wake`,vi={intervalMs:100};pi(),(()=>{let e=gi(vi.intervalMs);addEventListener(`message`,t=>{_i(t.data)&&(t.stopImmediatePropagation(),e.set(t.data.isAwake))})})();let Z={surface:null,display:null,preview:null,previewShown:!1,switches:null,renderer:null,composite:null,fences:null,traceFences:null,framesInFlight:0,pollMs:1,idlePollMs:28,isolatedFrameGapMs:100,idleAfterMs:null,deferred:!1,snapshot:null,window:null,ringRow:0,state:null,sequence:0,sinks:/* @__PURE__ */ new Map,scheduled:!1,renderTimer:0,scheduledAt:1/0,waiting:null,stale:null,lastDrawAt:-1/0,label:``,source:null,drawGap:0,updateGap:0,timerSlack:0,rescheduleTolerance:0,frostedUploadGap:0,awaitedAt:0,presentedAt:-1/0,lens:{isPrimeDue:!1,hasPresented:!1}},yi=Vt(Bt),bi=R.names,xi=(e,t=0,n=null)=>H.mark(z(Z.label,e),t,n);Vn();let Si=e=>postMessage(e),Ci=e=>{Rn(e)&&Si({type:`mark`,name:e,at:Ln()})};Ci(Fn.workerEvaluated);let wi=e=>{e.forEach(e=>Z.renderer?.underlay.damaged(e)),Z.composite?.rebase(e)},Ti=()=>Z.state?.sampled??null,Ei=()=>Z.stale?.touches(Ti())??!1,Di=e=>vn(e.placements,Z.ringRow,e.pixels.height),Oi=()=>{let{window:e,snapshot:t}=Z,n=Se(Z.stale?.takeSampled(Ti())??[]);if(n.length===0||!e||!t)return;let r=performance.now(),i=Di(e),a=L.time(`${Z.label} underlay repaint`,()=>n.flatMap(e=>t.paint(i,e)));xi(bi.repaintTexels,a.reduce((e,{width:t,height:n})=>e+t*n,0)/1e3),Z.traceFences?.fence(()=>xi(bi.repaintGpu,performance.now()-r)),wi(a)},ki=()=>{let{renderer:e,state:t,composite:n,fences:r}=Z;if(!e||!t||!r)return;if(r.reap(),Z.deferred=r.inFlight()>=Z.framesInFlight,Z.deferred)return r.expedite(Z.pollMs),xi(bi.deferred,Z.sequence);let i=performance.now(),a=i-Z.lastDrawAt;Z.lastDrawAt=i,L.time(`${Z.label} present`,()=>Fi(e,t,n)),ji(e,t);let{sequence:o,lastDrawAt:s}=Z;xi(bi.drawn,o);let c=Pi(Z.lastDrawAt),l=L.isEnabled()||Number.isFinite(a)&&a>=20&&a<Z.isolatedFrameGapMs,u=(!Number.isFinite(a)||a>=Z.isolatedFrameGapMs)&&!l?Z.idlePollMs:Z.pollMs;r.fence(()=>Ni(o,c,s,l),u),r.inFlight()>=Z.framesInFlight&&r.expedite(Z.pollMs)},Ai=e=>{let{display:t,surface:n}=Z;if(!t||!n)return;let r=e===`button`?t.buttonPill:t.trackPill;r&&(r.transferFromImageBitmap(n.canvas.transferToImageBitmap()),e===`button`?t.hasButton=!0:t.hasTrack=!0)},ji=(e,t)=>{let{display:n,surface:r}=Z;if(!n||!r)return;let i=e.splitResult();if(i){if(n.shown!==null&&n.shown!==`split`){let e=n[n.shown];e&&Mi(e)}!i.track&&t.track&&t.track.alpha<=0&&n.hasTrack&&n.trackPill&&(Mi(n.trackPill),n.hasTrack=!1),n.shown=`split`;return}let a=e.band(),o=a===`split`?`pills`:a;if(n[o]?.transferFromImageBitmap(r.canvas.transferToImageBitmap()),n.shown===`split`)n.hasButton&&n.buttonPill&&Mi(n.buttonPill),n.hasTrack&&n.trackPill&&Mi(n.trackPill),n.hasButton=!1,n.hasTrack=!1;else if(n.shown!==null&&n.shown!==o){let e=n[n.shown];e&&Mi(e)}n.shown=o},Mi=e=>{let t=new OffscreenCanvas(1,1);if(!t.getContext(`2d`))throw Error(`The glass display could not be cleared`);e.transferFromImageBitmap(t.transferToImageBitmap())},Ni=(e,t,n,r)=>{let i=r?performance.now()-n:0;if(xi(bi.settled,e),xi(bi.gpuFrame,i),Si({type:`presented`,sequence:e,at:Ln(),detail:t,gpuMs:i}),Z.deferred)return ki();Z.lens.isPrimeDue&&!Z.lens.hasPresented&&(Z.lens.hasPresented=!0,Q(0))},Pi=e=>{if(!L.isEnabled())return null;let t=e-Z.presentedAt;Z.presentedAt=e;let n=Ut.take(e);return t>=Wt.workerDetailAfterMs?{gapMs:Math.round(t*10)/10,...n}:null},Fi=(e,t,n)=>{ta(),Oi(),n?.relight(aa()),n?.flush(),e.showFrom(t.shownFrom),t.pan&&e.panUnderlay(t.pan),t.layers&&e.layerContent(t.layers),t.shadow&&e.shadeBar(t.shadow),t.track&&e.placeTrack(t.track),t.trackMaterial&&e.materialTrack(t.trackMaterial),t.trackFrost&&e.frostTrack(t.trackFrost),e.placeAlert(t.alert),t.appearance&&e.appear(t.appearance),Z.lens.isPrimeDue&&Z.lens.hasPresented&&(Z.lens.isPrimeDue=!1,e.primeLens());let r=!Z.previewShown&&t.pills&&Z.display?.buttonPill?t.pills:null;e.render(t.lens,r,r?Ai:void 0),t.appearance&&t.appearance.alpha>0&&Ci(Fn.firstVisible),yi.present(Rt()),Z.source?.changed()},Ii=()=>{Z.scheduled&&(clearTimeout(Z.renderTimer),Z.renderTimer=0,Z.scheduled=!1,Z.scheduledAt=1/0)},Q=e=>{let t=performance.now(),n=Math.max(e,Z.lastDrawAt+Z.updateGap-t),r=t+n;Z.scheduled&&r>=Z.scheduledAt-Z.rescheduleTolerance||(Ii(),Z.scheduled=!0,Z.scheduledAt=r,n>0&&xi(bi.throttled,n),Z.renderTimer=setTimeout(()=>{if(Z.scheduled){if(Z.renderTimer=0,Z.scheduled=!1,Z.scheduledAt=1/0,Z.lastDrawAt+Z.updateGap-performance.now()>Z.timerSlack)return Q(0);ki()}},n))},Li=()=>{if(performance.now()-Z.lastDrawAt<Z.drawGap)return Q(0);Ii(),ki()},Ri=e=>{e&&Z.stale?.add(e)},zi=e=>{e&&(Ri(e),Ei()&&($(),Q(0)))},Bi=e=>{let{snapshot:t}=Z;if(t)for(let{layer:n,scrolls:r}of e)Ri(L.time(`${Z.label} layer pan`,()=>t.pan(n,r)))},Vi=e=>{let t=Z.snapshot?.patch(e)??null;if(t instanceof Promise)return t.then(zi);Ri(t)},Hi=()=>{Z.window&&Z.snapshot&&(Z.stale?.clear(),wi(Z.snapshot.paint(Di(Z.window))),$(),Q(0))},Ui=()=>{if(!Z.renderer)throw Error(`The page snapshot was painted before the glass started`);return Z.renderer.underlay},Wi=()=>Z.idleAfterMs!==null&&performance.now()-Z.lastDrawAt>=Z.idleAfterMs,Gi=(e,t)=>{setTimeout(()=>{if(Z.renderer&&!Z.preview){if(!Number.isFinite(Z.lastDrawAt)||!Wi())return Gi(e,t);Vr(e)}},t)},Ki=(e,t)=>(Z.snapshot??=ge(e,{spec:t,target:Ui,loadImage:F,invalidated:Hi,awaited:()=>Z.awaitedAt=Ln(),isIdle:Wi}),Z.snapshot),qi=e=>{let t=e.getContext(`bitmaprenderer`);if(!t)throw Error(`The glass display canvas needs a bitmap renderer`);return t},Ji=(e,t,n,r,i,a,o,s)=>{let c=t?new OffscreenCanvas(e.width,e.height):e,l=Ot(a)(c);if(!l)return Si({type:`unsupported`}),close();Z.surface={canvas:c,desynchronized:a,context:l},Z.display=t?{resting:qi(e),whole:qi(t),pills:n&&qi(n),buttonPill:r&&qi(r),trackPill:i&&qi(i),hasButton:!1,hasTrack:!1,shown:null}:null,Nt(l,o),Z.lens.isPrimeDue=vt[o],o===`layered`&&Pt(l,`bar`),s&&Ki(l,s.spec).prepare(s.faces,s.scale),Ci(Fn.workerWarmed)},$=()=>{Z.state?.pills&&(Z.state.pills={button:!0,track:!0})},Yi=({placements:e})=>{let t=Math.min(...e.map(({page:e})=>e.x)),n=Math.min(...e.map(({page:e})=>e.y)),r=Math.max(...e.map(({page:e})=>e.x+e.width)),i=Math.max(...e.map(({page:e})=>e.y+e.height));return{x:t,y:n,width:r-t,height:i-n}},Xi=(e,t,n,r)=>{let i=Z.window,a=r?Sn(i,n):null;if(Z.window=n,a&&i){Z.composite?.uncover(),Z.ringRow=_n(Z.ringRow,a.rows,n.pixels.height);let r=(n.placements[0]?.page.y??0)-(i.placements[0]?.page.y??0);e.shiftUnderlay(n.bands,Z.ringRow,r),t.paint(Di(n),a.exposed).forEach(t=>e.underlay.damaged(t))}else e.reserveUnderlay(n.pixels,n.bands),Z.ringRow=0,Z.composite?.repainted(),e.wrapUnderlay(0),Z.stale?.clear(),t.rescale(n.scale),t.paint(n.placements)},Zi=(e,t)=>{if(t.kind===`bitmap`){e.bandUnderlay(t.bitmap,t.bands),Z.composite?.repainted(),t.bitmap.close();return}if(t.kind===`window`){Z.snapshot&&Xi(e,Z.snapshot,t.window,!0);return}let{layout:n,window:r,spec:i}=t,a=Ki(e.underlay.context,i),o=Ln(),s=e=>{setTimeout(()=>{if(Z.snapshot===a){if(!Wi())return s(i.nearFirst.idleRetryMs);ha(()=>L.time(`${Z.label} underlay extend`,a.extend),`underlay extend`)}},e)},c=t=>{let n=Ln();t&&Xi(e,a,r,!1),Si({type:`underlaid`,timing:{receivedAt:o,awaitedAt:Math.max(o,Z.awaitedAt),committedAt:n,paintedAt:Ln()}}),s(i.nearFirst.extendDelayMs)},l=a.load(n,r.scale,Yi(r));return typeof l==`boolean`?c(l):l.then(c)},Qi=(e,t)=>{let n=Z.window?xn(t,Z.ringRow,Z.window.pixels.height):t,r=new Set(e.arrange(n));Z.sinks.forEach(e=>{e.primed=r.has(e.source),e.primed&&Si({type:`primed`,generation:t.generation,source:e.source})})},$i=e=>e.tiles.forEach(e=>e.bitmap.close()),ea=(e,t)=>{if(!e||!t)return null;let n=Math.min(e.x,t.x),r=Math.min(e.y,t.y);return{x:n,y:r,width:Math.max(e.x+e.width,t.x+t.width)-n,height:Math.max(e.y+e.height,t.y+t.height)-r}},ta=()=>{let{composite:e}=Z,t=performance.now(),n=1/0;Z.sinks.forEach((r,i)=>{let a=r.deferredAdopt;if(a){let o=Math.max(Z.frostedUploadGap,33);r.frosted&&r.primed&&t-r.lastUploadedAt<o?n=Math.min(n,r.lastUploadedAt+o-t):(r.deferredAdopt=null,r.lastUploadedAt=t,e?.adopt(r.source,a.texture,a.size,a.damage)&&($(),Bt.changed(pn(i)),yi.note({name:pn(i),changedAt:Rt()})))}let o=r.pending;if(!o)return;if(r.frosted&&r.primed&&t-r.lastUploadedAt<Z.frostedUploadGap){n=Math.min(n,r.lastUploadedAt+Z.frostedUploadGap-t);return}r.pending=null,r.lastUploadedAt=t;let s=e!==null&&L.time(`${Z.label} live upload`,()=>e.show(r.source,o.tiles,o.demand));$i(o),r.port.postMessage({kind:`ready`}),s&&Z.composite&&(r.primed||(r.primed=!0,Si({type:`primed`,generation:Z.composite.generation(),source:r.source})))}),Number.isFinite(n)&&Q(n)},na=(e,t)=>{let n=Z.sinks.get(e);if(!n)return $i(t);yi.note({name:pn(e),changedAt:t.changedAt}),H.mark(z(pn(e),bi.arrived),Rt()-t.changedAt),n.pending&&($i(n.pending),n.port.postMessage({kind:`ready`})),n.pending=t,$();let r=n.frosted&&n.primed?Math.max(0,n.lastUploadedAt+Z.frostedUploadGap-performance.now()):0;Q(r)},ra=(e,t,n,r)=>{Z.sinks.set(t,{source:e,port:n,primed:!1,frosted:r,lastUploadedAt:-1/0,pending:null,deferredAdopt:null}),n.addEventListener(`message`,e=>na(t,e.data.frame)),n.start()},ia=e=>{e.disable(e.DEPTH_TEST),e.disable(e.SCISSOR_TEST),e.disable(e.BLEND),e.depthMask(!0),e.clearColor(0,0,0,0),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.bindVertexArray(null),Z.renderer?Z.renderer.underlay.resume():e.bindFramebuffer(e.FRAMEBUFFER,null)},aa=()=>{let e=Ti(),{window:t}=Z;if(!e||!t)return null;let n=Di(t);return e.flatMap(e=>n.flatMap(({page:t,texel:n})=>{let r=I(e,t);if(!r)return[];let i=n.width/t.width,a=n.height/t.height,o=Math.floor(n.x+(r.x-t.x)*i),s=Math.floor(n.y+(r.y-t.y)*a);return[{x:o,y:s,width:Math.ceil(n.x+(r.x+r.width-t.x)*i)-o,height:Math.ceil(n.y+(r.y+r.height-t.y)*a)-s}]}))},oa=(e,t,n,r)=>{let i=Z.sinks.get(e),{composite:a}=Z;if(!i||!a)return!1;let o=performance.now(),s=Math.max(Z.frostedUploadGap,33);if(i.frosted&&i.primed&&o-i.lastUploadedAt<s){if(!a.isLit(i.source,aa(),r))return!1;let e=i.deferredAdopt;return i.deferredAdopt={texture:t,size:n,damage:e?ea(e.damage,r):r},Q(Math.max(0,i.lastUploadedAt+s-o)),!1}if(i.deferredAdopt=null,!a.adopt(i.source,t,n,r))return!1;i.lastUploadedAt=o;let c=!i.primed;return c&&(i.primed=!0,Si({type:`primed`,generation:a.generation(),source:i.source})),a.isLit(i.source,aa(),c?null:r)?($(),Bt.changed(pn(e)),yi.note({name:pn(e),changedAt:Rt()}),!0):!1},sa=({canvas:e,context:t})=>(Z.preview??=Qr({gl:t,imageUnit:15,drawn:()=>e,adopt:oa,redraw:()=>{$(),Q(0)},isIdle:Wi,resume:()=>ia(t),emit:e=>Si({type:`preview`,event:e}),visibilityChanged:e=>{Z.previewShown=e},closed:e=>{Z.preview=null,Z.previewShown=!1,e.forEach(e=>{let t=Z.sinks.get(e);t&&Z.composite?.forget(t.source)}),$(),Q(0)}}),Z.preview),ca=({canvas:e,context:t})=>(Z.switches??=tr({canvas:e,gl:t,emit:e=>Si({type:`switches`,event:e}),closed:close}),Z.switches),la=(e,t)=>{let n=Z.sinks.get(e)?.port,r={kind:`retarget`,demand:t};n?.postMessage(r)},ua=e=>{let t=Z.sinks.get(e);t?.pending&&$i(t.pending),t?.port.close(),Z.sinks.delete(e)},da=e=>{L.enable(!0),Bt.enable(!0),setInterval(()=>Si({type:`rates`,counts:L.take(),inputs:Bt.take(),trace:H.take()}),e)},fa=e=>{if(e.type===`fonts`)return r(e.fonts);if(e.type===`rasters`)return c(e.rasters);if(e.type===`warm`)return Ji(e.canvas,e.tall,e.pills,e.buttonPill,e.trackPill,e.desynchronized,e.programs,e.underlay);if(e.type===`start`){let{config:t,geometry:n,textures:r,coverage:i,track:a,label:o,ratesReportMs:s}=e,{surface:c}=Z;if(!c)throw Error(`The glass worker was started before it was given a canvas`);Z.label=o,s!==null&&da(s),Z.renderer=It(c.canvas,Ot(c.desynchronized),t,n,r,i,a),r.underlay.close(),r.labels.coverage.close(),Z.composite=Pn(Z.renderer.underlay,5,t.dirtyRegions.limit),Z.fences=Lt(Z.renderer.underlay.context,t.presentFences.pollMs),Z.traceFences=s===null?null:Lt(Z.renderer.underlay.context,t.presentFences.pollMs),Z.framesInFlight=t.loop.framesInFlight,Z.pollMs=t.presentFences.pollMs,Z.idlePollMs=t.presentFences.idlePollMs,Z.isolatedFrameGapMs=t.presentFences.isolatedFrameGapMs,Z.idleAfterMs=t.idle.afterDrawMs,Z.stale=Ce(t.dirtyRegions.limit),Z.drawGap=we(t.loop),Z.updateGap=Te(t.loop),Z.timerSlack=t.loop.timerSlackMs,Z.rescheduleTolerance=t.loop.rescheduleToleranceMs,Z.frostedUploadGap=t.loop.frostedUploadGapMs,xi(bi.surface,0,Hn(c.context)),Un(c.canvas,e=>xi(e)),mi(c.canvas),Ci(Fn.workerStarted),Z.display&&Gi(c.context,t.idle.afterDrawMs);return}if(e.type===`preview`){if(!Z.surface)throw Error(`The glass worker was given a snapshot preview before it was given a canvas`);if(!Z.display)throw Error(`The glass worker hosts a snapshot preview only on a surface it presents through its own displays`);return sa(Z.surface).handle(e.command)}if(e.type===`switches`){if(!Z.surface)throw Error(`The glass worker was given switches before it was given a canvas`);return ca(Z.surface).handle(e.command)}let{renderer:t}=Z;if(!t)throw Error(`The glass worker received a command before it started`);if(e.type===`frame`)return L.tick(`${Z.label} frame command`),Z.state=e.state,Z.sequence=e.sequence,xi(bi.received,e.sequence),e.state.inputs.forEach(yi.note),Bi(e.state.pans),Li();if(e.type===`roundDock`)return t.roundDock(e.radius);if(e.type===`materialScale`)return t.scaleMaterial(e.share),$(),Q(0);if(e.type===`reshape`){let{geometry:n,labels:r,track:i}=e;return t.reshape(n,r,i),r?.coverage.close(),$(),ki()}if(e.type===`labelPatch`)return t.patchLabels(e.x,e.y,e.coverage),e.coverage.close(),$(),Q(0);if(e.type===`labels`)return t.relabel(e.labels),e.labels.coverage.close(),$(),Q(0);if(e.type===`underlay`){let n=L.time(`${Z.label} underlay ${e.underlay.kind}`,()=>Zi(t,e.underlay));return $(),n instanceof Promise?n.then(()=>Q(0)):Q(0)}if(e.type===`layer`)return L.time(`${Z.label} layer patch`,()=>Vi(e.layer));if(e.type===`pans`)Bi(e.pans),Ei()&&($(),Q(0));else if(e.type===`live`)Z.composite&&Qi(Z.composite,e.layout);else{if(e.type===`sink`)return ra(e.source,e.key,e.port,e.frosted);if(e.type===`retarget`)return la(e.key,e.demand);if(e.type===`unsink`)return ua(e.key);e.type===`source`?Z.source=gn(e.port,()=>t.surface instanceof OffscreenCanvas?t.surface:null,`eager`,ki):(Z.preview?.handle({type:`dispose`}),Z.sinks.forEach((e,t)=>ua(t)),Z.composite?.dispose(),Z.snapshot?.dispose(),Z.fences?.dispose(),Z.traceFences?.dispose(),t.dispose(),close())}},pa=e=>{let t=(Z.waiting??Promise.resolve()).then(e);Z.waiting=t,t.then(()=>{Z.waiting===t&&(Z.waiting=null)})},ma=(e,t)=>()=>{let n=e();if(!(n instanceof Promise))return n;let r=`await ${t}`;return Ut.begin(r),n.finally(()=>Ut.end(r))},ha=(e,t)=>{let n=ma(e,t);if(Z.waiting)return pa(n);let r=n();r instanceof Promise&&pa(()=>r)},ga=e=>e.type===`underlay`?`underlay ${e.underlay.kind}`:e.type;addEventListener(`message`,({data:e})=>{if(e.type===`fonts`)return r(e.fonts);if(e.type===`rasters`)return c(e.rasters);ha(()=>fa(e),ga(e))})})();