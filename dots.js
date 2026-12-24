// A small particle engine. Every dot has a home, a spring that pulls it there,
// and a visitor who keeps knocking it away. Physics runs on the GPU (WebGL2 transform feedback).

const SIM = `#version 300 es
precision highp float;
layout(location=0) in vec4 aPos;   // xyz in CSS px from the anchor, current size
layout(location=1) in vec4 aVel;   // velocity, current ink
layout(location=2) in vec4 aT;     // home xyz, ink + 2*group
layout(location=3) in vec4 aN;     // normal, weight
uniform float uDt,uTime,uScale,uLit,uCull,uInv,uK,uWave,uBase,uSnap,uBirds,uSea,uCam,uWind,uSpan;
uniform vec3 uShift; uniform mat3 uR; uniform vec4 uM; uniform vec2 uMV; uniform vec4 uS[3]; uniform vec4 uG[8];
uniform sampler2D uV,uP; uniform vec2 uLev;
out vec4 oPos; out vec4 oVel;
float h(float n){return fract(sin(mod(n,6211.)*12.9898+n*.00013)*43758.5453);}
vec3 flow(vec3 p,float t){return vec3(sin(p.y*1.7+t)+cos(p.z*2.3-t*.7),sin(p.z*1.9-t*.8)+cos(p.x*2.1+t*.6),sin(p.x*1.5+t*.9)+cos(p.y*2.7-t));}
float lum(sampler2D s,vec2 u){return clamp((dot(texture(s,u).rgb,vec3(.3,.59,.11))-uLev.x)*uLev.y+.5,0.,1.);}
void main(){
  float id=float(gl_VertexID), s1=h(id), s2=h(id+91.7);
  vec3 t=aT.xyz, n=aN.xyz; float ink=mod(aT.w,2.), w=aN.w; vec3 kick=vec3(0.);
  if(uBirds>.5){
    int g=int(floor(aT.w/2.+.01)); ink=0.;
    if(g>0){ vec4 b=uG[g-1]; float f=b.w; vec3 up=vec3(aN.x*sign(b.z+1e-4),aN.y,0.);
      up.y+=aN.z*sin(uTime*19.+float(g)*2.)*.16; t=mix(t,uPerch(g)+up,f)+vec3(b.xy,0.); }
    n=vec3(0.,0.,1.);
  }
  if(uCam>.5){
    vec2 uv=vec2(.5-t.x*.375,.5-t.y*.5); float l=lum(uV,uv), q=lum(uP,uv), m=smoothstep(.07,.3,abs(l-q));
    ink=step(l,.5); w=l>.5?.25+pow((l-.5)*2.,.8):.25+pow((.5-l)*2.,.8); t.z=(l-.45)*.3; w*=aN.w;
    kick=vec3(s1-.5,s2-.5,.7)*m*5200.;
  }
  if(uWave>0.){float a=t.x*2.4+t.y*.8+uTime*1.5; t.z+=sin(a)*.022*uWave; n=normalize(n-vec3(cos(a)*.34,cos(a)*.11,0.)*uWave);}
  if(uSea>0.&&ink<.5){t.y+=sin(t.x*2.2+uTime*.45+t.z*3.)*.022*(1.2-t.z);}
  t=uR*t*uScale; n=uR*n;
  vec3 p=aPos.xyz+uShift, v=aVel.xyz; vec3 d=t-p; float far=clamp(length(d)/uSpan,0.,1.);
  float k=uK*(.55+s1*.9), c=2.*sqrt(k)*.62;
  vec3 f=d*k-v*c+kick;
  f+=flow(p*.0045,uTime*.9)*30.+flow(p*.0055+s2*.6,uTime*.9)*far*2100.;
  f.y+=uWind*(.4+s2);
  // the visitor
  vec2 r=p.xy-uM.xy; float l=length(r)+.001, q=max(0.,1.-l/uM.z);
  q*=q; f+=vec3(r/l,.0)*q*uM.w*9000.; f+=vec3(-r.y,r.x,0.)/l*q*uM.w*2600.*(s2-.25); f.z+=q*uM.w*5200.*(s1-.2); v.xy+=uMV*q*.16*uM.w;
  for(int i=0;i<3;i++){ if(uS[i].w<=0.)continue; vec2 e=p.xy-uS[i].xy; float el=length(e)+.001, ring=uS[i].z*1500., b=exp(-pow((el-ring)/90.,2.))*exp(-uS[i].z*2.4);
    f+=vec3(e/el*(.6+s1),(s2-.3)*1.6)*b*uS[i].w*52000.; }
  v+=f*uDt; float sp=length(v); if(sp>5200.)v*=5200./sp; p+=v*uDt;
  if(uSnap>.5){p=t;v=vec3(0.);}
  float face=mix(1.,smoothstep(-.06,.22,n.z),uCull), light=.5+.5*dot(n,normalize(vec3(-.45,.62,.65)));
  float shade=mix(1.,mix(mix(.3,1.16,light),mix(1.16,.42,light),uInv),uLit);
  float size=uBase*w*shade*face*(1.+far*.25);
  float e=uSnap>.5?1.:1.-exp(-uDt*7.);
  oPos=vec4(p,mix(aPos.w,size,e)); oVel=vec4(v,mix(aVel.w,ink,e));
}`;
const DRAW = `#version 300 es
precision highp float;
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aVel;
uniform vec2 uRes,uAnchor; uniform float uDpr; out float vI; out float vS;
void main(){ float D=1500., q=D/max(200.,D-aPos.z); vec2 s=(uAnchor+aPos.xy*q)/uRes*2.; float z=aPos.w*q*uDpr;
  vI=aVel.w; vS=min(z+1.,40.); gl_PointSize=vS; gl_Position=z<.25?vec4(9.,9.,9.,1.):vec4(s,0.,1.); }`;
const FRAG = `#version 300 es
precision mediump float;
in float vI; in float vS; uniform vec3 uA,uB; uniform float uAlpha; out vec4 o;
void main(){ float r=length(gl_PointCoord-.5)*vS, a=clamp((vS-1.)*.5-r+.5,0.,1.)*uAlpha; if(a<.01)discard; o=vec4(mix(uA,uB,vI)*a,a); }`;

export function createDots(canvas, { count, still = false, perch }) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const perchSrc = `vec3 uPerch(int g){${perch.map((p, i) => `if(g==${i + 1})return vec3(${p[0].toFixed(3)},${p[1].toFixed(3)},0.);`).join('')}return vec3(0.);}\n`;
  const build = (vs, fs, out) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    if (out) gl.transformFeedbackVaryings(p, out, gl.SEPARATE_ATTRIBS);
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  let sim, draw;
  try { sim = build(SIM.replace('void main(){', perchSrc + 'void main(){'), '#version 300 es\nprecision mediump float;void main(){}', ['oPos', 'oVel']); draw = build(DRAW, FRAG); }
  catch (e) { console.warn('dots:', e.message); return null; }

  const N = count, buf = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_COPY); return b; };
  const start = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const a = Math.random() * 6.283, r = 500 + Math.random() * 1100; start.set([Math.cos(a) * r, Math.sin(a) * r, (Math.random() - .5) * 900, 0], i * 4); }
  const P = [buf(start), buf(start)], V = [buf(new Float32Array(N * 4)), buf(new Float32Array(N * 4))], T = buf(new Float32Array(N * 4)), Q = buf(new Float32Array(N * 4));
  const attr = (i, b) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0); };
  const vaoS = [0, 1].map(i => { const a = gl.createVertexArray(); gl.bindVertexArray(a); attr(0, P[i]); attr(1, V[i]); attr(2, T); attr(3, Q); return a; });
  const vaoD = [0, 1].map(i => { const a = gl.createVertexArray(); gl.bindVertexArray(a); attr(0, P[i]); attr(1, V[i]); return a; });
  const tf = [0, 1].map(i => { const t = gl.createTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, t); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, P[1 - i]); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, V[1 - i]); return t; });
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
  const tex = [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; });

  let cur = 0, shape = null, W = 1, H = 1, dpr = 1, live = N, anchor = [0, 0], scale = 1, shock = [], si = 0, yaw = 0, pitch = 0, spin = 0, wind = 0, lost = false, lev = [.5, 1.3];
  const birds = perch.map(() => [0, 0, 1, 0]), A = [1, 1, 1], B = [0, 0, 0], tA = [1, 1, 1], tB = [0, 0, 0]; let inv = 0;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; document.documentElement.classList.add('nogl'); });

  let calm = still; // true: every dot sits exactly in place, nothing moves
  const api = {
    get calm() { return calm; }, set calm(v) { calm = v; },
    N, birds, get live() { return live; }, set live(v) { live = Math.max(4000, Math.min(N, v | 0)); },
    get shape() { return shape; },
    resize() { W = innerWidth; H = canvas.clientHeight || innerHeight; dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); },
    set(s, hard) { if (s === shape) return; shape = s; gl.bindBuffer(gl.ARRAY_BUFFER, T); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.pos); gl.bindBuffer(gl.ARRAY_BUFFER, Q); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.nrm); gl.bindBuffer(gl.ARRAY_BUFFER, null); if (hard) spin = 0; },
    inks(a, b, dark, now) { for (let i = 0; i < 3; i++) { tA[i] = a[i]; tB[i] = b[i]; if (now) { A[i] = a[i]; B[i] = b[i]; } } inv = dark ? 1 : 0; },
    shock(x, y, amp = 1) { shock[si++ % 3] = { x, y, t: 0, amp }; }, wind(v) { wind = v; },
    video(cv, lo, gain) { tex.reverse(); gl.bindTexture(gl.TEXTURE_2D, tex[0]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); lev = [lo, gain]; },
    // rect: where the shape should sit, in px from the top left of the window
    frame(dt, time, rect, mouse, reach, push) {
      if (lost || !shape) return; dt = Math.min(dt, .1); const steps = calm ? 1 : Math.min(5, Math.ceil(dt / .02)); // slow computer: same motion, fewer pictures
      const s = shape, ax = rect.x + rect.w / 2 - W / 2, ay = H / 2 - (rect.y + rect.h / 2), sc = s.px ? 1 : Math[s.cover ? 'max' : 'min'](rect.w / 2 / s.hx, rect.h / 2 / s.hy);
      const shift = [anchor[0] - ax, anchor[1] - ay]; const jump = Math.hypot(shift[0], shift[1]) > 70 || rect.fresh; anchor = [ax, ay]; scale = sc;
      const mx = mouse.x - W / 2, my = H / 2 - mouse.y, e = 1 - Math.exp(-dt * 6);
      if (s.spin) spin += dt * s.spin; else { spin -= Math.round(spin / 6.28319) * 6.28319; spin -= spin * (1 - Math.exp(-dt * 5)); } const sway = calm ? 0 : Math.sin(time * .55) * .09;
      const ty = s.yaw + (mouse.on ? Math.max(-1, Math.min(1, (mx - ax) / (W * .55))) * .55 * s.follow : 0) + sway * (s.follow > 0 ? 1 : 0), tp = s.pitch - (mouse.on ? Math.max(-1, Math.min(1, (my - ay) / (H * .6))) * .4 * s.follow : 0);
      yaw += (ty - yaw) * e; pitch += (tp - pitch) * e;
      const a = yaw + spin, ca = Math.cos(a), sa = Math.sin(a), cp = Math.cos(pitch), sp = Math.sin(pitch);
      for (let i = 0; i < 3; i++) { const q = 1 - Math.exp(-dt * 5); A[i] += (tA[i] - A[i]) * q; B[i] += (tB[i] - B[i]) * q; }
      const u = sim.u; gl.useProgram(sim.p);
      const f = (n, v) => u[n] && gl.uniform1f(u[n], v);
      f('uDt', dt / steps); f('uSpan', Math.max(120, Math.min(rect.w, rect.h) * .42)); f('uTime', calm ? 0 : time); f('uScale', sc); f('uLit', s.lit); f('uCull', s.cull); f('uInv', inv); f('uK', s.k); f('uWave', calm ? 0 : s.wave || 0); f('uSnap', calm ? 1 : 0); f('uBirds', s.birds ? 1 : 0); f('uSea', !calm && s.sea ? 1 : 0); f('uCam', s.cam ? 1 : 0); f('uWind', calm ? 0 : wind);
      f('uBase', Math.max(1.15, s.gap * sc * 1.12) * Math.sqrt(N / live));
      gl.uniform3f(u.uShift, jump ? shift[0] : 0, jump ? shift[1] : 0, 0);
      gl.uniformMatrix3fv(u.uR, false, [ca, sa * sp, -sa * cp, 0, cp, sp, sa, -ca * sp, ca * cp]);
      gl.uniform4f(u.uM, mx - ax, my - ay, reach, mouse.on && !calm ? push : 0); gl.uniform2f(u.uMV, mouse.vx, -mouse.vy);
      const S = []; for (let i = 0; i < 3; i++) { const q = shock[i]; if (q && q.t < 2 && !calm) { S.push(q.x - W / 2 - ax, H / 2 - q.y - ay, q.t, q.amp); q.t += dt; } else S.push(0, 0, 0, 0); } gl.uniform4fv(u.uS, S);
      if (u.uG) { const g = []; for (let i = 0; i < 8; i++) g.push(...(birds[i] || [0, 0, 1, 0])); gl.uniform4fv(u.uG, g); }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[0]); gl.uniform1i(u.uV, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[1]); gl.uniform1i(u.uP, 1); gl.activeTexture(gl.TEXTURE0); gl.uniform2f(u.uLev, lev[0], lev[1]);
      gl.enable(gl.RASTERIZER_DISCARD);
      for (let i = 0; i < steps; i++) {
        if (i === 1) { gl.uniform3f(u.uShift, 0, 0, 0); gl.uniform2f(u.uMV, 0, 0); }
        gl.bindVertexArray(vaoS[cur]); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf[cur]); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, live); gl.endTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
        cur = 1 - cur;
      }
      gl.disable(gl.RASTERIZER_DISCARD);
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(draw.p); gl.uniform2f(draw.u.uRes, W, H); gl.uniform2f(draw.u.uAnchor, ax, ay); gl.uniform1f(draw.u.uDpr, dpr); gl.uniform1f(draw.u.uAlpha, 1); gl.uniform3fv(draw.u.uA, A); gl.uniform3fv(draw.u.uB, B);
      gl.bindVertexArray(vaoD[cur]); gl.drawArrays(gl.POINTS, 0, live); gl.bindVertexArray(null);
    },
    get scale() { return scale; }, get yaw() { return yaw + spin; }, get pitch() { return pitch; }, get anchor() { return [anchor[0] + W / 2, H / 2 - anchor[1]]; }
  };
  api.resize(); return api;
}
