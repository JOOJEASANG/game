// 타격 불꽃, 연기, 궤적, 충격파, 파편
import * as T from '../vendor/three.module.min.js';
import { ELEMENT } from './data.js';
const V = T.Vector3, R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), C = new T.Color();
const GLOW = 0, STAR = 1, RING = 2, SMOKE = 3, LINE = 4, SPARK = 5, PETAL = 6, ARC = 7;
export const CELL = { GLOW, STAR, RING, SMOKE, LINE, SPARK, PETAL, ARC };
function atlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), S = 256;
  const cell = (i, f) => { x.save(); x.translate((i % 4) * S + S / 2, (i >> 2) * S + S / 2); f(); x.restore(); };
  const rg = (r, st) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); st.forEach(([a, b]) => g.addColorStop(a, `rgba(255,255,255,${b})`)); return g; };
  cell(0, () => { x.fillStyle = rg(124, [[0, 1], [.2, .75], [.5, .22], [1, 0]]); x.fillRect(-126, -126, 252, 252); });
  cell(1, () => { x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, r = i % 2 ? 34 : 74 + (i * 37 % 48); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); });
  cell(2, () => { x.strokeStyle = rg(124, [[0, 0], [.7, 0], [.9, 1], [1, 0]]); x.lineWidth = 40; x.beginPath(); x.arc(0, 0, 104, 0, 7); x.stroke(); });
  cell(3, () => { for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 48 : 0; x.save(); x.translate(Math.cos(a) * r, Math.sin(a) * r); x.fillStyle = rg(62, [[0, .5], [.6, .35], [1, 0]]); x.fillRect(-64, -64, 128, 128); x.restore(); } });
  cell(4, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-120, 0); x.quadraticCurveTo(40, -22, 120, 0); x.quadraticCurveTo(40, 22, -120, 0); x.fill(); });
  cell(5, () => { x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, r = i % 2 ? 16 : 118; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); x.fillStyle = rg(60, [[0, .9], [1, 0]]); x.fillRect(-60, -60, 120, 120); });
  cell(6, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-90, 0); x.bezierCurveTo(-40, -80, 60, -70, 92, -8); x.lineTo(72, 0); x.lineTo(92, 10); x.bezierCurveTo(60, 70, -40, 80, -90, 0); x.fill(); });
  cell(7, () => { x.fillStyle = '#fff'; x.beginPath(); x.arc(-20, 0, 112, -1.25, 1.25); x.arc(-58, 0, 112, .95, -.95, true); x.fill(); });
  const t = new T.CanvasTexture(c); return t;
}
class Pool {
  constructor(n, add, tex) {
    this.n = n; this.list = []; const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const mk = (k, s) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.a = mk('iP', 3); this.d = mk('iD', 4); this.v = mk('iV', 3); this.c = mk('iC', 4); g.instanceCount = 0; this.g = g;
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, uniforms: { t: { value: tex } }, vertexShader: 'attribute vec3 iP,iV;attribute vec4 iD,iC;varying vec2 u;varying vec4 c;void main(){vec4 m=viewMatrix*vec4(iP,1.);vec2 q=position.xy;float r=iD.y;vec2 ax=vec2(cos(r),sin(r));if(iD.w>0.){vec2 d=(viewMatrix*vec4(iV,0.)).xy;ax=length(d)>1e-5?normalize(d):vec2(1.,0.);q.x*=iD.w;}m.xy+=(ax*q.x+vec2(-ax.y,ax.x)*q.y)*iD.x;m.z+=.12;gl_Position=projectionMatrix*m;float k=iD.z;u=(uv*.98+.01+vec2(mod(k,4.),1.-floor(k/4.)))*vec2(.25,.5);c=iC;}', fragmentShader: 'uniform sampler2D t;varying vec2 u;varying vec4 c;void main(){float a=texture2D(t,u).a*c.a;if(a<.004)discard;gl_FragColor=vec4(c.rgb,a);\n#include <colorspace_fragment>\n}' });
    this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 9 : 8;
  }
  put(p) { if (this.list.length < this.n) this.list.push(p); }
  update(dt) {
    const L = this.list; let j = 0;
    for (const p of L) {
      p.t += dt; if (p.t > p.life) continue; if (p.del > 0) { p.del -= dt; p.t = 0; }
      const k = Math.exp(-(p.drag || 0) * dt); p.vx *= k; p.vy = p.vy * k - (p.g || 0) * dt; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.floor && p.y < .03) { p.y = .03; p.vy *= -.3; p.vx *= .6; p.vz *= .6; } p.r += (p.vr || 0) * dt; L[j++] = p;
    }
    L.length = j;
    for (let i = 0; i < j; i++) { const p = L[i], u = Math.min(1, p.t / p.life), e = 1 - (1 - u) * (1 - u), s = p.del > 0 ? 0 : p.s0 + (p.s1 - p.s0) * e; this.a.setXYZ(i, p.x, p.y, p.z); this.d.setXYZW(i, s, p.r, p.cell, p.str || 0); this.v.setXYZ(i, p.vx, p.vy, p.vz); this.c.setXYZW(i, p.c.r, p.c.g, p.c.b, p.a * (p.hold ? (u < p.hold ? 1 : 1 - (u - p.hold) / (1 - p.hold)) : 1 - u * u)); }
    this.g.instanceCount = j; for (const a of [this.a, this.d, this.v, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, j * a.itemSize); a.needsUpdate = true; }
  }
}
const TN = 22, TS = 4, TR = (TN - 1) * TS + 1, LIFE = .34;
class Trail { // 손발이 지나간 자리를 부드러운 곡선으로 잇고, 여러 가닥의 빛줄기로 칠한다
  constructor(c1, c2) {
    this.pts = []; const g = this.g = new T.BufferGeometry(); this.P = new T.BufferAttribute(new Float32Array(TR * 6), 3); this.U = new T.BufferAttribute(new Float32Array(TR * 4), 2); this.P.setUsage(T.DynamicDrawUsage); this.U.setUsage(T.DynamicDrawUsage); g.setAttribute('position', this.P); g.setAttribute('uv', this.U); const ix = []; for (let i = 0; i < TR - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix);
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { a: { value: new T.Color(c1) }, b: { value: new T.Color(c2) }, sd: { value: 0 }, hd: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform vec3 a,b;uniform float sd,hd;varying vec2 u;float h(float n){return fract(sin(n*91.7+sd)*437.5);}void main(){float g=u.x,v=u.y,q=1.-g;float edge=smoothstep(.13*q+.012,0.,v)*smoothstep(1.,.55,g);float s=0.;for(int i=0;i<7;i++){float k=float(i),c=pow(h(k),1.4)*.95+.03*sin(g*5.+k*2.),w=(.012+.03*h(k+9.))*(1.-g*.7),l=.45+.55*h(k+20.);s=max(s,smoothstep(w,w*.25,abs(v-c))*smoothstep(l,l*.25,g)*(.55+.45*h(k+40.)));}float body=(1.-v)*q*q*.34;float al=clamp(edge+s*.8+body,0.,1.)*smoothstep(0.,.02+hd,g-.35*hd*v+.02);if(al<.01)discard;vec3 c=mix(b,a,clamp(s+edge,0.,1.));c=mix(c,vec3(1.),edge*.95*smoothstep(.75,.1,g)+s*.3*q);gl_FragColor=vec4(c*al,al*.55);\n#include <colorspace_fragment>\n}' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.gap = 9;
  }
  add(a, b) { if (this.gap > .07) { this.pts.length = 0; this.mesh.material.uniforms.sd.value = R(9); } this.gap = 0; this.pts.unshift({ a: a.clone(), b: b.clone(), t: 0 }); if (this.pts.length > TN) this.pts.pop(); }
  update(dt) {
    this.gap += dt; this.mesh.material.uniforms.hd.value = Math.min(.6, Math.max(0, this.gap - .02) * 4); const L = this.pts; for (const p of L) p.t += dt; while (L.length && L[L.length - 1].t > LIFE) L.pop(); const n = L.length; this.mesh.visible = n > 2; if (n < 3) return;
    let r = 0; const put = (p0, p1, p2, p3, f) => { const t = p1.t + (p2.t - p1.t) * f, u = Math.min(1, t / LIFE); crv(p0.a, p1.a, p2.a, p3.a, f, ta); crv(p0.b, p1.b, p2.b, p3.b, f, tb); tb.lerp(ta, u * .55); this.P.setXYZ(r * 2, ta.x, ta.y, ta.z); this.P.setXYZ(r * 2 + 1, tb.x, tb.y, tb.z); this.U.setXY(r * 2, u, 0); this.U.setXY(r * 2 + 1, u, 1); r++; };
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < TS; k++) put(L[Math.max(0, i - 1)], L[i], L[i + 1], L[Math.min(n - 1, i + 2)], k / TS); put(L[n - 1], L[n - 1], L[n - 1], L[n - 1], 0);
    this.g.setDrawRange(0, (r - 1) * 6); this.P.needsUpdate = this.U.needsUpdate = true;
  }
}
const ta = new V(), tb = new V(), crv = (a, b, c, d, t, o) => { for (const k of ['x', 'y', 'z']) o[k] = .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); return o; };
export class FX {
  constructor(scene) {
    this.group = new T.Group(); scene.add(this.group); const tex = atlas(); this.add = new Pool(520, true, tex); this.nor = new Pool(200, false, tex); this.group.add(this.nor.mesh, this.add.mesh); this.trails = []; this.time = 0;
    this.rings = Array.from({ length: 8 }, () => { const m = new T.Mesh(new T.RingGeometry(.82, 1, 48), new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); m.rotation.x = -Math.PI / 2; m.visible = false; m.t = 9; this.group.add(m); return m; });
    const cr = document.createElement('canvas'); cr.width = cr.height = 256; const x = cr.getContext('2d'); x.translate(128, 128); x.strokeStyle = 'rgba(0,0,0,.85)'; for (let i = 0; i < 13; i++) { let a = i / 13 * 6.28 + R(.3), r = 6; x.lineWidth = R(3, 7); x.beginPath(); x.moveTo(0, 0); while (r < R(80, 124)) { r += R(14, 26); a += R(-.3, .3); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); x.lineWidth *= .8; } x.stroke(); } const ct = new T.CanvasTexture(cr);
    this.cracks = Array.from({ length: 5 }, () => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.rotation.x = -Math.PI / 2; m.position.y = .012; m.visible = false; m.t = 99; this.group.add(m); return m; }); this.ci = 0;
    this.deb = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), 110); this.deb.castShadow = true; this.deb.frustumCulled = false; this.db = []; this.group.add(this.deb); this.deb.count = 0;
    this.beam = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 18, 1, true), new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); this.beam2 = new T.Mesh(this.beam.geometry, new T.MeshBasicMaterial({ color: '#fff' })); this.beam.add(this.beam2); this.beam2.scale.set(.45, 1, .45); this.beam.visible = false; this.group.add(this.beam); this.beamT = 0;
  }
  setPair(a, b) { this.trails.forEach(t => { this.group.remove(t.mesh); t.g.dispose(); t.mesh.material.dispose(); }); this.trails = [a, a, b, b].map(c => { const t = new Trail(...ELEMENT[c.el]); this.group.add(t.mesh); return t; }); this.clear(); }
  clear() { this.add.list.length = 0; this.nor.list.length = 0; this.db.length = 0; this.deb.count = 0; this.cracks.forEach(c => { c.visible = false; c.t = 99; }); }
  p(o) { (o.nor ? this.nor : this.add).put({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: .4, s0: .2, s1: 0, r: R(6.28), cell: GLOW, a: 1, ...o, c: new T.Color(o.color || '#fff') }); }
  ring(x, z, color, size = 2.4, dur = .45) { const m = this.rings.reduce((a, b) => a.t / (a.d || 1) > b.t / (b.d || 1) ? a : b); m.t = 0; m.d = dur; m.s = size; m.position.set(x, .03, z); m.material.color.set(color); m.visible = true; }
  crack(x, z, s = 2) { const m = this.cracks[this.ci++ % 5]; m.t = 0; m.visible = true; m.scale.setScalar(s); m.rotation.z = R(6); m.position.set(x, .012 + this.ci % 5 * .001, z); }
  dust(x, z, n = 6, k = 1, color = '#cfc4b8') { for (let i = 0; i < n; i++) { const a = R(6.28), v = R(.6, 1.7) * k; this.p({ nor: 1, x: x + Math.cos(a) * .15, y: .08, z: z + Math.sin(a) * .15, vx: Math.cos(a) * v, vy: R(.2, .8) * k, vz: Math.sin(a) * v, drag: 3.5, life: R(.35, .7), s0: .18 * k, s1: .7 * k, cell: SMOKE, a: .5, color, vr: R(-2, 2) }); } }
  swirl(x, z, color, n = 10, r = .7) { // 회전기술이 일으키는 바닥 바람
    const s = R() < .5 ? 1 : -1, o = R(6.28); for (let i = 0; i < n; i++) { const a = o + i / n * 5, v = R(2.4, 4.2), c = Math.cos(a), q = Math.sin(a); this.p({ nor: i % 3 ? 1 : 0, x: x + c * r, y: R(.04, .25), z: z + q * r, vx: -q * v * s + c * .8, vy: R(.1, .9), vz: c * v * s + q * .8, drag: 3.4, life: R(.35, .75), s0: i % 3 ? .2 : .1, s1: i % 3 ? .75 : .02, cell: i % 3 ? SMOKE : PETAL, a: i % 3 ? .34 : .9, color: i % 3 ? '#d8cfc4' : color, vr: R(-6, 6) }); }
  }
  kick(x, z, fx, fz, k = 1) { // 땅을 박차는 흙먼지
    for (let i = 0; i < 7; i++) { const v = R(1, 3.4) * k; this.p({ nor: 1, x, y: .06, z, vx: -fx * v + R(-.7, .7), vy: R(.2, 1.3), vz: -fz * v + R(-.7, .7), drag: 4, life: R(.3, .6), s0: .14, s1: .6 * k, cell: SMOKE, a: .5, color: '#cfc4b8', vr: R(-2, 2) }); } for (let i = 0; i < 4; i++) this.p({ nor: 1, x, y: .05, z, vx: -fx * R(1, 4) + R(-1, 1), vy: R(1, 3.4), vz: -fz * R(1, 4) + R(-1, 1), g: 12, life: .5, s0: R(.03, .07), s1: .03, cell: STAR, color: '#6b5a50', floor: 1 });
  }
  hit(e) {
    const [c1, c2] = ELEMENT[e.el], k = e.big ? 1.6 : 1, { x, y, z } = e, d = e.dir;
    this.p({ x, y, z, life: .09, s0: .34 * k, s1: .62 * k, cell: STAR, color: '#fff' }); this.p({ x, y, z, life: .15 * k, s0: .3 * k, s1: .95 * k, cell: STAR, color: c1, a: .7 }); this.p({ x, y, z, life: .22 * k, s0: .5 * k, s1: 1.5 * k, cell: GLOW, color: c2, a: .5 }); this.p({ x, y, z, life: .26 * k, s0: .3, s1: 1.5 * k, cell: RING, color: c1, a: .7 });
    for (let i = 0; i < (e.big ? 9 : 3); i++) { const v = R(5, 13) * k; this.p({ x, y, z, vx: d.x * v + R(-2.4, 2.4), vy: R(-1.6, 2.6) * k, vz: d.z * v + R(-2.4, 2.4), drag: 7, life: R(.16, .34), s0: .12 * k, s1: .02, cell: LINE, str: R(8, 15), color: i % 3 ? '#fff' : c1 }); }
    for (let i = 0; i < (e.big ? 20 : 9); i++) { const a = R(6.28), u = R(-1, 1), v = R(2.5, 7) * k; this.p({ x, y, z, vx: Math.cos(a) * v * .7 + d.x * v * .6, vy: u * v * .8 + 1, vz: Math.sin(a) * v * .7 + d.z * v * .6, drag: 4, g: 7, life: R(.18, .45), s0: R(.05, .1) * k, s1: .015, cell: LINE, str: R(4, 9), color: i % 3 ? c1 : '#fff' }); }
    this.elem(e.el, x, y, z, e.big ? 12 : 4, c1, c2); if (e.counter) this.p({ x, y, z, life: .32, s0: .4, s1: 2.6, cell: SPARK, color: '#ff4030', a: .9 });
    if (e.big) { this.p({ x, y, z, life: .16, s0: 1, s1: 3.6, cell: SPARK, color: c1, a: .75, r: R(.8) }); }
  }
  elem(el, x, y, z, n, c1, c2) {
    for (let i = 0; i < n; i++) {
      const a = R(6.28), v = R(.5, 2.4), b = { x: x + R(-.15, .15), y: y + R(-.15, .15), z: z + R(-.15, .15), vx: Math.cos(a) * v, vy: R(-.5, 2), vz: Math.sin(a) * v, drag: 2 };
      if (el === 'fire') this.p({ ...b, g: -3, life: R(.3, .6), s0: R(.25, .5), s1: .05, cell: SMOKE, color: i % 2 ? '#ff6a1a' : '#ffc23a' }); else if (el === 'water') this.p({ ...b, g: 8, vy: R(1, 3.5), life: R(.4, .7), s0: R(.06, .14), s1: .03, cell: GLOW, color: c1, floor: 1 });
      else if (el === 'earth') this.p({ ...b, nor: 1, g: 12, vy: R(1.5, 4), life: .7, s0: R(.06, .14), s1: .05, cell: STAR, color: i % 2 ? '#7a4a30' : '#ffb27a', floor: 1 }); else if (el === 'neon') this.p({ ...b, life: R(.4, .7), s0: R(.12, .24), s1: 0, cell: SPARK, vr: 4, color: ['#ff3d9a', '#27d3e6', '#ffd83a'][i % 3] });
      else this.p({ ...b, life: R(.3, .55), s0: R(.1, .22), s1: 0, cell: el === 'gold' ? SPARK : ARC, vr: 5, color: c1 });
    }
  }
  bolt(a, b, color, w = .07) { let p = { ...a }; const n = 5; for (let i = 1; i <= n; i++) { const u = i / n, q = { x: a.x + (b.x - a.x) * u + R(-.12, .12), y: a.y + (b.y - a.y) * u + R(-.12, .12), z: a.z + (b.z - a.z) * u + R(-.12, .12) }, d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); this.p({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2, vx: (q.x - p.x) * .01, vy: (q.y - p.y) * .01, vz: (q.z - p.z) * .01, life: R(.08, .2), s0: w, s1: w * .4, str: d / w * 1.2, cell: LINE, color }); p = q; } }
  block(e) { const { x, y, z } = e; this.p({ x, y, z, life: .16, s0: .3, s1: 1.1, cell: RING, color: '#8fc4ff' }); this.p({ x, y, z, life: .1, s0: .6, s1: .9, cell: GLOW, color: '#bfe0ff' }); for (let i = 0; i < 7; i++) this.p({ x, y, z, vx: R(-3, 3), vy: R(-1, 3), vz: R(-3, 3), g: 8, drag: 3, life: .25, s0: .05, s1: .01, str: 5, cell: LINE, color: '#dff0ff' }); }
  parry(e) { const { x, y, z } = e; this.p({ x, y, z, life: .5, s0: .5, s1: 4.6, cell: RING, color: '#ffe27a' }); this.p({ x, y, z, life: .3, s0: 3, s1: .2, cell: SPARK, color: '#fff', r: .4 }); this.p({ x, y, z, life: .35, s0: 1, s1: 3, cell: GLOW, color: '#ffb52e', a: .8 }); for (let i = 0; i < 22; i++) { const a = R(6.28), v = R(3, 8); this.p({ x, y, z, vx: Math.cos(a) * v, vy: R(-2, 4), vz: Math.sin(a) * v, drag: 4, life: R(.3, .5), s0: .07, s1: .01, str: 7, cell: LINE, color: '#ffe9a0' }); } }
  quake(x, z, big, color = '#ffb27a') { this.crack(x, z, big ? 3.2 : 1.8); this.ring(x, z, color, big ? 4 : 2.4); this.dust(x, z, big ? 18 : 9, big ? 1.8 : 1.2); this.debris(x, .1, z, big ? 14 : 6, '#6a6470', .12); }
  debris(x, y, z, n, color, s = .16) { for (let i = 0; i < n; i++) { if (this.db.length >= 110) this.db.shift(); const a = R(6.28), v = R(1, 4); this.db.push({ x, y: y + R(.3), z, vx: Math.cos(a) * v, vy: R(2, 6.5), vz: Math.sin(a) * v, rx: R(6), ry: R(6), w: R(-12, 12), s: [s * R(.5, 1.5), s * R(.4, 1), s * R(.5, 1.6)], c: color, t: 0 }); } }
  aura(x, y, z, el, n = 2) { const [c1, c2] = ELEMENT[el]; for (let i = 0; i < n; i++) { const a = R(6.28), r = R(.15, .5); this.p({ x: x + Math.cos(a) * r, y: y + R(1.3), z: z + Math.sin(a) * r, vy: R(1, 3), life: R(.25, .5), s0: R(.1, .3), s1: .02, cell: GLOW, color: i % 2 ? c1 : c2, a: .8 }); } }
  charge(x, y, z, el) { const [c1] = ELEMENT[el]; for (let i = 0; i < 3; i++) { const a = R(6.28), b = R(-1, 1), r = R(1, 1.9); this.p({ x: x + Math.cos(a) * r, y: y + b * r * .7, z: z + Math.sin(a) * r, vx: -Math.cos(a) * r * 3.4, vy: -b * r * 2.4, vz: -Math.sin(a) * r * 3.4, life: .28, s0: .06, s1: .03, str: 8, cell: LINE, color: c1 }); } }
  burst(x, y, z, el, k = 1) { const [c1, c2] = ELEMENT[el]; this.p({ x, y, z, life: .5, s0: .5, s1: 6 * k, cell: RING, color: c1 }); this.p({ x, y, z, life: .4, s0: 1.6 * k, s1: 3.4 * k, cell: GLOW, color: c2, a: .7 }); this.p({ x, y, z, life: .22, s0: 2.4 * k, s1: .6, cell: SPARK, color: '#fff' }); this.ring(x, z, c1, 4 * k, .6); this.dust(x, z, 12, 1.7); for (let i = 0; i < 30; i++) { const a = R(6.28), v = R(3, 10) * k; this.p({ x, y, z, vx: Math.cos(a) * v, vy: R(-1, 7), vz: Math.sin(a) * v, drag: 3, g: 5, life: R(.3, .8), s0: .1, s1: .02, str: 5, cell: LINE, color: i % 2 ? c1 : '#fff' }); } this.elem(el, x, y, z, 16, c1, c2); }
  pillar(x, z, el) { const [c1, c2] = ELEMENT[el]; for (let i = 0; i < 46; i++) this.p({ x: x + R(-.35, .35), y: R(.2), z: z + R(-.35, .35), vy: R(3, 9), vx: R(-.5, .5), vz: R(-.5, .5), del: R(.18), drag: 1, life: R(.35, .8), s0: R(.5, 1), s1: .1, cell: SMOKE, color: i % 3 ? c2 : c1 }); }
  shootBeam(x, y, z, fx, fz, el, w = .24, dur = .35) { const [c1, c2] = ELEMENT[el], L = 9; this.beam.visible = true; this.beam.position.set(x + fx * L / 2, y, z + fz * L / 2); this.beam.quaternion.setFromUnitVectors(new V(0, 1, 0), new V(fx, 0, fz)); this.beam.scale.set(w, L, w); this.beam.w = w; this.beam.material.color.set(c2); this.beam2.material.color.set(c1).lerp(C.set('#fff'), .6); this.beamT = this.beamD = dur; for (let i = 0; i < 24; i++) { const u = R(6); this.p({ x: x + fx * u, y, z: z + fz * u, vx: fx * 5 + R(-1.5, 1.5), vy: R(-1.5, 1.5), vz: fz * 5 + R(-1.5, 1.5), drag: 2, life: R(.3, .7), s0: R(.1, .4), s1: 0, cell: GLOW, color: i % 2 ? c1 : c2 }); } }
  projectile(p, el, dt) {
    const [c1, c2] = ELEMENT[el], q = { x: p.x, y: p.y, z: p.z, life: .034, vx: p.vx * 9, vz: p.vz * 9 }; if (p.k === 'beam') return;
    if (p.k === 'shuriken') { this.p({ ...q, s0: .34, s1: .34, r: p.t * .9, cell: SPARK, color: '#fff', vx: 0, vz: 0 }); this.p({ ...q, s0: .5, s1: .5, cell: GLOW, color: c2, vx: 0, vz: 0 }); this.p({ ...q, vx: p.fx * .2, vz: p.fz * .2, life: .16, s0: .06, s1: .01, str: 8, cell: LINE, color: c1 }); }
    else if (p.k === 'slash') { this.p({ ...q, s0: 1.5, s1: 1.5, r: p.fx > 0 ? 0 : Math.PI, cell: ARC, color: '#fff', str: .8 }); this.p({ ...q, life: .18, s0: 1.5, s1: 1.2, cell: ARC, color: c2, str: .8, a: .6 }); }
    else if (p.k === 'wave') { this.p({ ...q, life: .3, s0: .4 + Math.sin(p.t * .7) * .1, s1: 1.1, cell: RING, color: ['#ff3d9a', '#27d3e6', '#ffd83a'][p.t % 3], vx: 0, vz: 0 }); this.p({ ...q, s0: .8, s1: .8, cell: GLOW, color: c2 }); }
    else if (p.k === 'rocket') { this.p({ ...q, s0: .42, s1: .42, cell: STAR, color: '#e6ebf2', r: 0, vx: 0, vz: 0 }); this.p({ ...q, s0: .8, s1: .8, cell: GLOW, color: c2 }); this.p({ x: p.x - p.fx * .2, y: p.y, z: p.z - p.fz * .2, vx: -p.fx * 2, vz: -p.fz * 2, vy: R(-.4, .4), life: .3, s0: .35, s1: .05, cell: SMOKE, color: '#ff9a3a' }); }
    else { this.p({ ...q, s0: .62, s1: .62, cell: GLOW, color: '#fff' }); this.p({ ...q, s0: 1.3, s1: 1.3, cell: GLOW, color: c2 }); this.p({ ...q, life: .25, s0: .7, s1: .2, r: p.t, cell: RING, color: c1, vx: 0, vz: 0 }); }
  }
  update(dt, raw) {
    this.time += dt; this.add.update(dt); this.nor.update(dt); this.trails.forEach(t => t.update(raw));
    for (const m of this.rings) if (m.visible) { m.t += dt; const u = m.t / m.d; if (u >= 1) m.visible = false; else { m.scale.setScalar(.2 + m.s * (1 - (1 - u) ** 3)); m.material.opacity = 1 - u; } }
    for (const m of this.cracks) if (m.visible) { m.t += dt; if (m.t > 5) m.visible = false; m.material.opacity = Math.min(1, 5 - m.t); }
    if (this.beam.visible) { this.beamT -= dt; const u = this.beamT / this.beamD; if (u <= 0) this.beam.visible = false; else { const w = this.beam.w * Math.min(1, u * 3) * (1 + .15 * Math.sin(this.time * 70)); this.beam.scale.x = this.beam.scale.z = w; this.beam.material.opacity = .8; } }
    const D = this.deb; this.db = this.db.filter(b => (b.t += dt) < 3.4); this.db.forEach((b, i) => { b.vy -= 13 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const h = b.s[1] / 2; if (b.y < h) { b.y = h; b.vy = Math.abs(b.vy) > 1 ? b.vy * -.35 : 0; b.vx *= .6; b.vz *= .6; b.w *= .5; } b.rx += b.w * dt; b.ry += b.w * .7 * dt; const k = Math.min(1, (3.4 - b.t) * 2); mt.compose(pv.set(b.x, b.y, b.z), qt.setFromEuler(eu.set(b.rx, b.ry, 0)), sv.set(b.s[0] * k, b.s[1] * k, b.s[2] * k)); D.setMatrixAt(i, mt); D.setColorAt(i, C.set(b.c)); }); D.count = this.db.length; D.instanceMatrix.needsUpdate = true; if (D.instanceColor) D.instanceColor.needsUpdate = true;
  }
}
const mt = new T.Matrix4(), pv = new V(), sv = new V(), qt = new T.Quaternion(), eu = new T.Euler();
