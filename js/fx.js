// 피, 땀, 먼지, 불똥, 파편. 핏방울은 실제로 날아가 바닥에 떨어진 자리에 남는다.
import * as T from '../vendor/three.module.min.js';
const V = T.Vector3, R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const GLOW = 0, DROP = 1, RING = 2, SMOKE = 3, LINE = 4, CHIP = 5, MIST = 6, FLAT = 7;
export const CELL = { GLOW, DROP, RING, SMOKE, LINE, CHIP, MIST, FLAT };
function atlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), S = 256;
  const cell = (i, f) => { x.save(); x.beginPath(); x.rect((i % 4) * S, (i >> 2) * S, S, S); x.clip(); x.translate((i % 4) * S + S / 2, (i >> 2) * S + S / 2); f(); x.restore(); };
  const rg = (r, st) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); st.forEach(([a, b]) => g.addColorStop(a, `rgba(255,255,255,${b})`)); return g; }, puff = (n, r0, r1, a) => { for (let i = 0; i < n; i++) { const t = R(6.28), d = Math.sqrt(R()) * r0, r = R(r1 * .4, r1); x.save(); x.translate(Math.cos(t) * d, Math.sin(t) * d); x.fillStyle = rg(r, [[0, a], [.5, a * .5], [1, 0]]); x.fillRect(-r, -r, r * 2, r * 2); x.restore(); } };
  cell(0, () => { x.fillStyle = rg(124, [[0, 1], [.15, .7], [.45, .18], [1, 0]]); x.fillRect(-126, -126, 252, 252); });
  cell(1, () => { x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283, r = 84 + Math.sin(a * 3 + 1) * 14 + Math.sin(a * 5) * 9; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); });
  cell(2, () => { x.strokeStyle = rg(124, [[0, 0], [.78, 0], [.92, 1], [1, 0]]); x.lineWidth = 34; x.beginPath(); x.arc(0, 0, 108, 0, 7); x.stroke(); });
  cell(3, () => puff(46, 66, 52, .16)); cell(4, () => { const g = x.createLinearGradient(-120, 0, 120, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.7, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(-120, 0); x.quadraticCurveTo(50, -24, 120, 0); x.quadraticCurveTo(50, 24, -120, 0); x.fill(); });
  cell(5, () => { x.fillStyle = '#fff'; x.beginPath(); [[-80, -30], [-10, -88], [70, -40], [92, 30], [10, 78], [-60, 50]].forEach(p => x.lineTo(...p)); x.fill(); });
  cell(6, () => { puff(22, 50, 40, .14); for (let i = 0; i < 90; i++) { const a = R(6.28), d = R() ** .7 * 112; x.fillStyle = `rgba(255,255,255,${R(.3, 1)})`; x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d, R(1, 5) * (1 - d / 150), 0, 7); x.fill(); } });
  cell(7, () => { x.strokeStyle = '#fff'; x.lineCap = 'round'; for (let i = 0; i < 26; i++) { const a = R(6.28), l = R(50, 122); x.lineWidth = R(1.5, 5); x.globalAlpha = R(.3, 1); x.beginPath(); x.moveTo(Math.cos(a) * R(14, 40), Math.sin(a) * R(14, 40)); x.lineTo(Math.cos(a) * l, Math.sin(a) * l); x.stroke(); } x.globalAlpha = 1; });
  return new T.CanvasTexture(c);
}
class Pool {
  constructor(n, add, tex, land) {
    this.n = n; this.land = land; this.list = []; const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const mk = (k, s) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.a = mk('iP', 3); this.d = mk('iD', 4); this.v = mk('iV', 3); this.c = mk('iC', 4); g.instanceCount = 0; this.g = g;
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, uniforms: { t: { value: tex } }, vertexShader: 'attribute vec3 iP,iV;attribute vec4 iD,iC;varying vec2 u;varying vec4 c;varying vec2 q0;varying float w;void main(){vec4 m=viewMatrix*vec4(iP,1.);vec2 q=position.xy;q0=q;float r=iD.y;vec2 ax=vec2(cos(r),sin(r));if(iD.w>0.){vec2 d=(viewMatrix*vec4(iV,0.)).xy;float l=length(d);ax=l>1e-5?d/l:vec2(1.,0.);q.x*=1.+min(iD.w,l*iD.w*.12+iD.w*.1);}m.xy+=(ax*q.x+vec2(-ax.y,ax.x)*q.y)*iD.x;gl_Position=projectionMatrix*m;float k=iD.z;w=k;u=(uv*.98+.01+vec2(mod(k,4.),1.-floor(k/4.)))*vec2(.25,.5);c=iC;}', fragmentShader: `uniform sampler2D t;varying vec2 u;varying vec4 c;varying vec2 q0;varying float w;void main(){float a=texture2D(t,u).a*c.a;if(a<.01)discard;vec3 k=c.rgb;${add ? '' : 'if(w>.5&&w<1.5){k*=.7+.5*q0.y;k+=vec3(.9,.8,.8)*smoothstep(.16,.02,length(q0-vec2(-.12,.17)))*.35;}'}gl_FragColor=vec4(k,a);}` });
    this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 9 : 8;
  }
  put(p) { if (this.list.length < this.n) this.list.push(p); }
  update(dt) {
    const L = this.list; let j = 0;
    for (const p of L) {
      p.t += dt; if (p.t > p.life) continue; if (p.del > 0) { p.del -= dt; p.t = 0; }
      const k = Math.exp(-(p.drag || 0) * dt); p.vx *= k; p.vy = p.vy * k - (p.g || 0) * dt; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .015 && p.vy < 0) { if (p.wet) { this.land(p); continue; } if (p.floor) { p.y = .015; p.vy *= -.3; p.vx *= .6; p.vz *= .6; } } p.r += (p.vr || 0) * dt; L[j++] = p;
    }
    L.length = j;
    for (let i = 0; i < j; i++) { const p = L[i], u = Math.min(1, p.t / p.life), e = 1 - (1 - u) * (1 - u), s = p.del > 0 ? 0 : p.s0 + (p.s1 - p.s0) * e; this.a.setXYZ(i, p.x, p.y, p.z); this.d.setXYZW(i, s, p.r, p.cell, p.str || 0); this.v.setXYZ(i, p.vx, p.vy, p.vz); this.c.setXYZW(i, p.c[0], p.c[1], p.c[2], p.a * (p.hold ? (u < p.hold ? 1 : 1 - (u - p.hold) / (1 - p.hold)) : 1 - u * u)); }
    this.g.instanceCount = j; for (const a of [this.a, this.d, this.v, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, j * a.itemSize); a.needsUpdate = true; }
  }
}
const TN = 14, TS = 4, TR = (TN - 1) * TS + 1, LIFE = .15;
class Trail { // 손발이 지나간 자리의 옅은 잔상
  constructor() {
    this.pts = []; const g = this.g = new T.BufferGeometry(); this.P = new T.BufferAttribute(new Float32Array(TR * 6), 3); this.U = new T.BufferAttribute(new Float32Array(TR * 4), 2); this.P.setUsage(T.DynamicDrawUsage); this.U.setUsage(T.DynamicDrawUsage); g.setAttribute('position', this.P); g.setAttribute('uv', this.U); const ix = []; for (let i = 0; i < TR - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix);
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Vector3(.75, .8, .9) }, sd: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;uniform float sd;varying vec2 u;float h(float n){return fract(sin(n*91.7+sd)*437.5);}void main(){float g=u.x,v=u.y;float n=floor(v*17.),s=.35+.65*h(n);float a=(1.-g)*(1.-g)*smoothstep(1.,.35,v)*smoothstep(0.,.05,v)*s*.17;gl_FragColor=vec4(c,a);}' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; this.gap = 9;
  }
  add(a, b) { if (this.gap > .07) { this.pts.length = 0; this.mesh.material.uniforms.sd.value = R(9); } this.gap = 0; this.pts.unshift({ a: a.clone(), b: b.clone(), t: 0 }); if (this.pts.length > TN) this.pts.pop(); }
  update(dt) {
    this.gap += dt; const L = this.pts; for (const p of L) p.t += dt; while (L.length && L[L.length - 1].t > LIFE) L.pop(); const n = L.length; this.mesh.visible = n > 2; if (n < 3) return;
    let r = 0; const put = (p0, p1, p2, p3, f) => { const t = p1.t + (p2.t - p1.t) * f, u = Math.min(1, t / LIFE); crv(p0.a, p1.a, p2.a, p3.a, f, ta); crv(p0.b, p1.b, p2.b, p3.b, f, tb); this.P.setXYZ(r * 2, ta.x, ta.y, ta.z); this.P.setXYZ(r * 2 + 1, tb.x, tb.y, tb.z); this.U.setXY(r * 2, u, 0); this.U.setXY(r * 2 + 1, u, 1); r++; };
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < TS; k++) put(L[Math.max(0, i - 1)], L[i], L[i + 1], L[Math.min(n - 1, i + 2)], k / TS); put(L[n - 1], L[n - 1], L[n - 1], L[n - 1], 0);
    this.g.setDrawRange(0, (r - 1) * 6); this.P.needsUpdate = this.U.needsUpdate = true;
  }
}
const ta = new V(), tb = new V(), crv = (a, b, c, d, t, o) => { for (const k of ['x', 'y', 'z']) o[k] = .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); return o; };
const mt = new T.Matrix4(), pv = new V(), qt = new T.Quaternion(), eu = new T.Euler(), sv = new V(), BLOOD = [.46, .010, .009], SWEAT = [1, 1.1, 1.25];
export class FX {
  constructor(scene) {
    this.group = new T.Group(); scene.add(this.group); (scene.userData.noMirror ||= []).push(this.group); const tex = atlas(); this.stage = null; this.gore = 1; this.lit = [1, 1, 1]; this.add = new Pool(420, true, tex, () => {}); this.nor = new Pool(620, false, tex, p => { this.stage?.gore.drop(p.x, p.z, p.s0 * R(.35, .6), p.vx * .5, p.vz * .5); }); this.group.add(this.nor.mesh, this.add.mesh); this.trails = Array.from({ length: 4 }, () => { const t = new Trail(); this.group.add(t.mesh); return t; });
    this.deb = new T.InstancedMesh(new T.DodecahedronGeometry(.55, 0), new T.MeshStandardMaterial({ roughness: .9 }), 90); this.deb.castShadow = true; this.deb.frustumCulled = false; this.db = []; this.group.add(this.deb); this.deb.count = 0; const c = new T.Color('#5a544c'); for (let i = 0; i < 90; i++) this.deb.setColorAt(i, c);
  }
  setStage(s) { this.stage = s; const a = new T.Color(s.def.amb[0]).lerp(new T.Color(s.def.key[0]), .55); this.lit = [a.r * .5, a.g * .5, a.b * .5]; }
  clear() { this.add.list.length = 0; this.nor.list.length = 0; this.db.length = 0; this.deb.count = 0; this.trails.forEach(t => { t.pts.length = 0; }); }
  p(o) { (o.nor ? this.nor : this.add).put({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: .4, s0: .2, s1: 0, r: R(6.28), cell: GLOW, a: 1, ...o, c: o.c || [1, 1, 1] }); }
  blood(x, y, z, dx, dz, k = 1) { // 핏방울 + 안개. k 세기
    if (!this.gore) { this.sweat(x, y, z, dx, dz, k); return; } const n = Math.round(12 + 40 * k); const B = BLOOD.map((v, i) => v * (.55 + this.lit[i] * 1.1));
    for (let i = 0; i < n; i++) { const s = R() ** 2, v = R(1.2, 5.6) * (.6 + k * .5), a = R(-.75, .75); const c = Math.cos(a), q = Math.sin(a); this.p({ nor: 1, wet: 1, x: x + R(-.04, .04), y: y + R(-.04, .04), z: z + R(-.04, .04), vx: (dx * c - dz * q) * v, vy: R(-.6, 3) * (.6 + k * .4), vz: (dz * c + dx * q) * v, g: 9.8, drag: .7, life: 2.2, hold: .95, s0: .013 + s * .046 * (.7 + k * .5), s1: .012 + s * .04, cell: DROP, str: R(1.5, 5), c: B }); }
    for (let i = 0; i < 3 + k * 5; i++) this.p({ nor: 1, x, y, z, vx: dx * R(.4, 2.6), vy: R(-.2, .8), vz: dz * R(.4, 2.6), drag: 5, g: 1.4, life: R(.2, .42), s0: .12, s1: .34 + k * .36, cell: MIST, a: .8, c: B, vr: R(-1, 1) });
  }
  drip(x, y, z) { if (this.gore) this.p({ nor: 1, wet: 1, x, y, z, vx: R(-.2, .2), vy: 0, vz: R(-.2, .2), g: 9.8, life: 2, hold: .95, s0: .02, s1: .02, cell: DROP, str: 2, c: BLOOD.map((v, i) => v * (.55 + this.lit[i])) }); }
  sweat(x, y, z, dx, dz, k = 1) { for (let i = 0; i < 8 + 12 * k; i++) { const v = R(1, 5) * (.6 + k * .5); this.p({ x, y, z, vx: dx * v + R(-1.4, 1.4), vy: R(-.4, 3), vz: dz * v + R(-1.4, 1.4), g: 9, drag: 1.2, life: R(.25, .6), s0: R(.006, .016), s1: .005, cell: GLOW, str: R(2, 6), a: .7, c: SWEAT }); } }
  dust(x, z, n = 6, k = 1) { const wet = this.stage?.def.air === 'rain'; for (let i = 0; i < n; i++) { const a = R(6.28), v = R(.5, 1.7) * k; if (wet) { this.p({ x: x + Math.cos(a) * .12, y: .03, z: z + Math.sin(a) * .12, vx: Math.cos(a) * v * 1.2, vy: R(.6, 2.4) * k, vz: Math.sin(a) * v * 1.2, g: 9.8, life: R(.2, .5), s0: R(.012, .03), s1: .01, str: 3, cell: GLOW, a: .5, c: [.7, .85, 1.2] }); if (i % 3 === 0) this.p({ x, y: .05, z, vx: Math.cos(a) * v, vy: .3, vz: Math.sin(a) * v, drag: 4, life: .3, s0: .15, s1: .5 * k, cell: MIST, a: .16, c: [.6, .75, 1] }); continue; }
    const C = this.stage?.def.air === 'snow' ? [.75, .82, 1] : [.62, .54, .46]; this.p({ nor: 1, x: x + Math.cos(a) * .15, y: .06, z: z + Math.sin(a) * .15, vx: Math.cos(a) * v, vy: R(.1, .6) * k, vz: Math.sin(a) * v, drag: 3.2, life: R(.5, 1.1), s0: .18 * k, s1: .85 * k, cell: SMOKE, a: .3, c: C.map((q, j) => q * this.lit[j] * 1.3), vr: R(-1, 1) }); } }
  swirl(x, z, n = 9, r = .7) { const s = R() < .5 ? 1 : -1, o = R(6.28); for (let i = 0; i < n; i++) { const a = o + i / n * 5, c = Math.cos(a), q = Math.sin(a); this.dust(x + c * r + q * s * .1, z + q * r - c * s * .1, 1, .8); } }
  kick(x, z, fx, fz, k = 1) { this.dust(x - fx * .1, z - fz * .1, 5, .9 * k); }
  hit(e) { // 맞는 순간: 짧은 섬광 + 땀 + 피
    const k = e.big ? 1 : .45, { x, y, z, dir: d } = e; this.p({ x, y, z, life: .05, s0: .12 + k * .18, s1: .3 + k * .35, cell: GLOW, a: .55, c: [1.6, 1.35, 1.1] }); if (e.big) this.p({ x, y, z, life: .08, s0: .4, s1: .95, cell: FLAT, a: .5, c: [1.5, 1.3, 1.1] });
    this.sweat(x, y, z, d.x, d.z, k * .9); if (e.dust) this.p({ nor: 1, x, y, z, vx: d.x, vy: .3, vz: d.z, drag: 4, life: .5, s0: .12, s1: .5, cell: SMOKE, a: .22, c: this.lit.map(v => v * .8) });
  }
  block(e) { const { x, y, z } = e; this.p({ x, y, z, life: .06, s0: .15, s1: .35, cell: GLOW, a: .4, c: [1.2, 1.2, 1.3] }); this.p({ nor: 1, x, y, z, vy: .2, drag: 3, life: .4, s0: .1, s1: .42, cell: SMOKE, a: .2, c: this.lit.map(v => v * .8) }); this.sweat(x, y, z, 0, 0, .25); }
  parry(e) { const { x, y, z } = e; this.p({ x, y, z, life: .1, s0: .3, s1: 1.2, cell: FLAT, a: .8, c: [2.2, 1.7, .9] }); this.p({ x, y, z, life: .12, s0: .5, s1: .9, cell: GLOW, a: .6, c: [1.8, 1.3, .6] }); this.sparks(x, y, z, 16); }
  sparks(x, y, z, n = 14) { for (let i = 0; i < n; i++) { const a = R(6.28), v = R(1, 6); this.p({ x, y, z, vx: Math.cos(a) * v, vy: R(-1, 4), vz: Math.sin(a) * v, g: 9, drag: 1.4, life: R(.2, .7), s0: .012, s1: .006, str: 9, cell: GLOW, c: [6, 2.6, .8], floor: 1 }); } }
  quake(x, z, big) { this.dust(x, z, big ? 20 : 11, big ? 1.7 : 1.15); this.debris(x, .08, z, big ? 10 : 4, big ? .06 : .04); }
  debris(x, y, z, n, s = .05) { for (let i = 0; i < n; i++) { if (this.db.length >= 90) this.db.shift(); const a = R(6.28), v = R(.6, 3); this.db.push({ x, y: y + R(.1), z, vx: Math.cos(a) * v, vy: R(1.4, 4.6), vz: Math.sin(a) * v, rx: R(6), ry: R(6), w: R(-14, 14), s: [s * R(.4, 1.4), s * R(.3, .9), s * R(.4, 1.4)], t: 0 }); } }
  breath(x, y, z, fx, fz) { this.p({ x: x + fx * .1, y, z: z + fz * .1, vx: fx * .5, vy: .12, vz: fz * .5, drag: 1.6, life: 1.1, s0: .05, s1: .34, cell: SMOKE, a: .1, c: [.8, .9, 1.1] }); }
  update(dt, raw) {
    this.add.update(dt); this.nor.update(dt); this.trails.forEach(t => t.update(raw)); const D = this.deb; this.db = this.db.filter(b => (b.t += dt) < 3);
    this.db.forEach((b, i) => { b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const h = b.s[1] / 2; if (b.y < h) { b.y = h; b.vy = Math.abs(b.vy) > .6 ? b.vy * -.32 : 0; b.vx *= .6; b.vz *= .6; b.w *= .5; } b.rx += b.w * dt; b.ry += b.w * .7 * dt; const k = Math.min(1, (3 - b.t) * 2); mt.compose(pv.set(b.x, b.y, b.z), qt.setFromEuler(eu.set(b.rx, b.ry, 0)), sv.set(b.s[0] * k, b.s[1] * k, b.s[2] * k)); D.setMatrixAt(i, mt); }); D.count = this.db.length; D.instanceMatrix.needsUpdate = true;
  }
}
