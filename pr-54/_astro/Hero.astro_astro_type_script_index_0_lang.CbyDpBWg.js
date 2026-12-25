var e=()=>{let e=document.createElement(`canvas`);e.width=80,e.height=16;let t=e.getContext(`2d`);return t.fillRect(0,0,e.width,e.height),t.fillStyle=`#fff`,t.font=`20px VT323, monospace`,t.textAlign=`center`,t.textBaseline=`middle`,Array.from(` .:-=+*#%@`).forEach((e,n)=>t.fillText(e,n*8+4,8)),e},t=6,n=.2,r=(e,t)=>e+Math.random()*(t-e),i=(e,t)=>{let n=r(1,6),i=n+r(e,t);return a=>{(a>i||a<n-12)&&(n=a+r(3,10),i=n+r(e,t));let o=Math.min(Math.max(Math.min(a-n,i-a)/.4,0),1);return o*o*(3-2*o)}},a=async(r,a,o=[],s=!1)=>{let c=r.getContext(`webgl`,{alpha:!0,antialias:!1});if(!c)return;r.addEventListener(`webglcontextlost`,()=>{r.hidden=!0});try{await Promise.all([a.decode(),document.fonts.load(`20px VT323`)])}catch{return}if(c.isContextLost())return;let l=c.createProgram();for(let[e,t]of[[c.VERTEX_SHADER,`
attribute vec2 position;
varying vec2 point;
void main() {
  point = vec2(position.x, -position.y) * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}`],[c.FRAGMENT_SHADER,`
precision highp float;
#define GLYPHS 10.0
varying vec2 point;
uniform sampler2D image;
uniform sampler2D glyphs;
uniform vec2 pointer;
uniform vec2 size;
uniform vec2 crop;
uniform float focus;
uniform float cut;
uniform float time;
// How much each one moves, from 0 to 1: jaw, hand with the microphone, smile, fingers
uniform vec4 moves;

float random(vec2 seed) {
  vec3 p = fract(vec3(seed.xyx) * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

// The point of the image that is shown at a point of it, when the band moves, and how much
// light is left of it. The places are in pixels of the front page image, which is 2560 x 922.
vec3 alive(vec2 at) {
  vec2 p = at * vec2(2560.0, 922.0);
  float light = 1.0;

  // The jaw drops. Between the corners of the mouth the lower teeth go down as they are and
  // leave a dark gap below the upper ones. Beside the mouth the skin stretches instead.
  float jaw = 1.0 - smoothstep(0.5, 1.0, length((p - vec2(468.0, 400.0)) / vec2(120.0, 95.0)));
  float teeth = smoothstep(420.0, 440.0, p.x) * (1.0 - smoothstep(492.0, 512.0, p.x));
  // Where the upper and the lower teeth meet
  float bite = 358.0 + (p.x - 450.0) * 0.1;
  float from = p.y - moves.x * 7.0 * jaw * mix(smoothstep(345.0, 375.0, p.y), 1.0, teeth);
  if (p.y > bite) {
    light -= 0.88 * teeth * clamp(bite - from + 0.5, 0.0, 1.0);
    p.y = mix(from, max(from, bite), teeth);
  } else {
    p.y = mix(from, p.y, teeth);
  }

  // The fist and the microphone sway, up to the edge of the picture of the one in the middle
  if (p.x <= 1634.0) {
    float hand = 1.0 - smoothstep(60.0, 210.0, length(p - vec2(1490.0, 440.0)));
    p -= moves.y * hand * vec2(sin(time * 2.3) * 7.0, cos(time * 3.1) * 16.0);
    p.x = min(p.x, 1634.0);
  }

  // The corners of the mouth rise and move apart
  vec2 mouth = p - vec2(2080.0, 405.0);
  vec2 corner = vec2((abs(mouth.x) - 58.0) / 34.0, mouth.y / 38.0);
  p -= moves.z * exp(-dot(corner, corner)) * vec2(sign(mouth.x) * 8.0, -16.0);

  // A wave goes through the fingers on the keys, most at their tips
  float fingers = smoothstep(1760.0, 1780.0, p.x) * (1.0 - smoothstep(1870.0, 1890.0, p.x));
  fingers *= smoothstep(650.0, 740.0, p.y) * (1.0 - smoothstep(750.0, 780.0, p.y));
  p.y -= moves.w * fingers * 10.0 * sin(time * 11.0 + p.x * 0.09);

  return vec3(p / vec2(2560.0, 922.0), light);
}

float brightness(vec2 at) {
  // Same crop as object-fit: cover, around the face that is shown
  vec3 moved = alive((at - 0.5) * crop + vec2(focus, 0.5));
  vec3 color = texture2D(image, moved.xy).rgb * moved.z;
  return (dot(color, vec3(0.3, 0.6, 0.1)) - 0.5) * 1.3 + 0.5;
}

void main() {
  float frame = floor(time * 24.0);
  float line = floor(point.y * size.y / 2.0);
  vec2 at = point;

  // A short loss of signal every few seconds
  float loss = max(cut, step(0.86, random(vec2(floor(time * 2.5), 7.0))));
  // A band of interference that moves slowly down
  float gap = abs(point.y - fract(time * 0.11) * 1.3 + 0.15);
  float band = smoothstep(0.09, 0.0, gap);

  at.x += (random(vec2(line, frame)) - 0.5) * (0.004 + 0.012 * loss + 0.05 * band);
  at.x += sin(point.y * 11.0 + time * 1.7) * 0.0025;
  at.x += band * 0.03;
  // Blocks of lines slip sideways
  float block = random(vec2(floor(point.y * 14.0), floor(frame / 3.0)));
  at.x += loss * step(0.6, block) * (block - 0.8) * 0.5;

  // Colours separate where the signal is weakest
  float split = 0.0015 + 0.012 * loss + 0.01 * band;
  vec3 color = vec3(brightness(at - vec2(split, 0.0)), brightness(at), brightness(at + vec2(split, 0.0)));

  float snow = random(floor(point * size / 2.0) + frame * 17.0);
  color = mix(color, vec3(snow), 0.24 + 0.2 * loss + 0.4 * band);
  // White streaks
  float streak = random(vec2(floor(point.x * size.x / 18.0) + frame * 3.0, line));
  color += step(0.9965 - 0.012 * loss - 0.03 * band, streak) * 0.7;

  // ASCII graphics in characters of 8 x 16 pixels
  vec2 character = vec2(8.0, 16.0);
  vec2 cell = floor(point * size / character);
  vec2 center = (cell + 0.5) * character;
  vec2 tile = floor(center / vec2(128.0, 96.0));
  float ascii = step(0.92 - 0.35 * loss, random(tile + floor(time * 0.9) * 5.0));
  ascii = max(ascii, step(length(center - pointer), 140.0));
  float shade = floor(clamp(brightness(center / size), 0.0, 0.99) * GLYPHS);
  vec2 inside = fract(point * size / character);
  float glyph = texture2D(glyphs, vec2((shade + inside.x) / GLYPHS, inside.y)).r;
  // The bright ANSI colours when the signal is lost
  vec3 ansi = 0.35 + 0.65 * step(0.5, vec3(random(tile + 1.0), random(tile + 2.0), random(tile + 3.0)));
  color = mix(color, glyph * mix(vec3(0.95), ansi, loss), ascii);

  color *= 0.86 + 0.14 * sin(point.y * size.y * 1.5708);
  color *= smoothstep(1.0, 0.88, point.y);
  gl_FragColor = vec4(color, 1.0);
}`]]){let n=c.createShader(e);c.shaderSource(n,t),c.compileShader(n),c.attachShader(l,n)}if(c.linkProgram(l),!c.getProgramParameter(l,c.LINK_STATUS))return;c.useProgram(l),c.bindBuffer(c.ARRAY_BUFFER,c.createBuffer()),c.bufferData(c.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),c.STATIC_DRAW);let u=c.getAttribLocation(l,`position`);c.enableVertexAttribArray(u),c.vertexAttribPointer(u,2,c.FLOAT,!1,0,0),[a,e()].forEach((e,t)=>{c.activeTexture(c.TEXTURE0+t),c.bindTexture(c.TEXTURE_2D,c.createTexture()),c.texParameteri(c.TEXTURE_2D,c.TEXTURE_WRAP_S,c.CLAMP_TO_EDGE),c.texParameteri(c.TEXTURE_2D,c.TEXTURE_WRAP_T,c.CLAMP_TO_EDGE),c.texParameteri(c.TEXTURE_2D,c.TEXTURE_MIN_FILTER,c.LINEAR),c.texImage2D(c.TEXTURE_2D,0,c.RGB,c.RGB,c.UNSIGNED_BYTE,e)});let d=e=>c.getUniformLocation(l,e),[f,p,m]=[d(`size`),d(`crop`),d(`time`)],[h,g,_]=[d(`focus`),d(`cut`),d(`moves`)],v=[i(1.5,3),i(3,6),i(3,6)],y=o.reduce((e,t,n)=>Math.abs(t-.5)<Math.abs(o[e]-.5)?n:e,0);c.uniform1i(d(`glyphs`),1);let b=d(`pointer`),x=(e,t)=>c.uniform2f(b,e,t);x(-999,-999),r.addEventListener(`pointermove`,({offsetX:e,offsetY:t})=>x(e,t)),r.addEventListener(`pointerleave`,()=>x(-999,-999));let S=matchMedia(`(prefers-reduced-motion: reduce)`),C=!0,w=0,T=0,E=e=>{let{clientWidth:i,clientHeight:l}=r;(r.width!==i||r.height!==l)&&(r.width=i,r.height=l,c.viewport(0,0,i,l));let u=i/l/(a.naturalWidth/a.naturalHeight);c.uniform2f(f,i,l);let d=Math.min(u,1),b=e/1e3%600,x=o.length>1&&d<.5&&!S.matches,C=x?(y+Math.floor(b/t))%o.length:void 0,w=C===void 0?.5:Math.min(1-d/2,Math.max(d/2,o[C])),T=b%t;c.uniform2f(p,d,Math.min(1/u,1)),c.uniform1f(h,w),c.uniform1f(g,x&&(T<n||T>5.8)?1:0),C===void 0?delete r.dataset.face:r.dataset.face=String(C);let[E,D,O]=s?v.map(t=>t(e/1e3)):[0,0,0];c.uniform4f(_,E*(.5-.5*Math.cos(e*.019)),D,O,O);let k=[E,D,O].flatMap((e,t)=>e>0?[t]:[]);k.length?r.dataset.moving=k.join(` `):delete r.dataset.moving,c.uniform1f(m,b),c.drawArrays(c.TRIANGLES,0,3)},D=e=>{e-T>40&&(T=e,E(e)),w=requestAnimationFrame(D)},O=()=>{cancelAnimationFrame(w),c.isContextLost()||(S.matches?E(0):C&&(w=requestAnimationFrame(D)))};S.addEventListener(`change`,O),r.addEventListener(`webglcontextlost`,O),new ResizeObserver(O).observe(r),new IntersectionObserver(([e])=>{C=e.isIntersecting,O()}).observe(r)},o=document.querySelector(`.screen`),s=o.dataset.faces.split(` `).filter(Boolean).map(Number);a(o.querySelector(`canvas`),o.querySelector(`img`),s,`alive`in o.dataset);