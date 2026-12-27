// 캐릭터 3D 모델. 그림 파일 없이 코드로 빚는다.
import * as T from '../vendor/three.module.min.js';
import { BONES } from './anim.js';
const V = T.Vector3;
export const BIND = { pelvis: [0, .93, 0], belly: [0, 1.03, 0], chest: [0, 1.15, 0], head: [0, 1.45, 0] };
for (const [s, g] of [['L', -1], ['R', 1]]) Object.assign(BIND, { ['ua' + s]: [0, 1.35, g * .195], ['fa' + s]: [0, 1.05, g * .195], ['ha' + s]: [0, .77, g * .195], ['th' + s]: [0, .89, g * .095], ['sh' + s]: [0, .45, g * .095], ['ft' + s]: [0, .03, g * .095] });
const BI = Object.fromEntries(BONES.map((b, i) => [b, i])), ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.si = []; this.sw = []; this.ix = []; this.uv = []; }
  // geo 를 뼈에 붙인다. w: 뼈 이름 또는 (x,y,z)=>[[뼈,무게],...]
  add(geo, color, w, m) {
    const g = geo.clone(); if (m) g.applyMatrix4(m); if (!g.attributes.normal) g.computeVertexNormals();
    const base = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, c = new T.Color(color), at = typeof w === 'string' ? BIND[w] : null;
    for (let i = 0; i < P.count; i++) {
      let x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (at) { x += at[0]; y += at[1]; z += at[2]; }
      this.p.push(x, y, z); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(c.r, c.g, c.b); this.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      const ws = at ? [[w, 1]] : w(x, y, z); this.si.push(BI[ws[0][0]], ws[1] ? BI[ws[1][0]] : 0, 0, 0); this.sw.push(ws[0][1], ws[1] ? ws[1][1] : 0, 0, 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.ix.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.ix.push(base + i);
    return this;
  }
  geo() {
    const g = new T.BufferGeometry(), f = (a, n) => new T.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('uv', f(this.uv, 2));
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', f(this.sw, 4)); g.setIndex(this.ix); return g;
  }
}
function loft(rings, seg = 14, cap = true) { // rings: [y, 앞뒤 반지름, 좌우 반지름, x중심, z중심]
  const p = [], ix = [], n = rings.length;
  for (const [y, rx, rz, cx = 0, cz = 0] of rings) for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; p.push(cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz); }
  const up = rings[0][0] < rings[n - 1][0];
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; up ? ix.push(a, b, a + 1, b, b + 1, a + 1) : ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  const N = g.attributes.normal; for (let j = 0; j < n; j++) { const a = j * (seg + 1), b = a + seg, v = new V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
const mat = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new V(sx, sy, sz));
const SPH = new T.SphereGeometry(1, 16, 12), SPL = new T.SphereGeometry(1, 10, 8), BOX = new T.BoxGeometry(1, 1, 1, 1, 1, 1);
function rbox(w, h, d, r = .3) { // 모서리가 둥근 상자
  const g = new T.BoxGeometry(w, h, d, 4, 4, 4), P = g.attributes.position, N = g.attributes.normal, k = Math.min(w, h, d) * r, v = new V(), q = new V();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); q.set(T.MathUtils.clamp(v.x, -w / 2 + k, w / 2 - k), T.MathUtils.clamp(v.y, -h / 2 + k, h / 2 - k), T.MathUtils.clamp(v.z, -d / 2 + k, d / 2 - k)); v.sub(q); if (v.lengthSq() > 0) { v.normalize(); N.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(k); } v.add(q); P.setXYZ(i, v.x, v.y, v.z); } return g;
}

const ARM = [[0, .06], [.18, .066], [.45, .06], [.85, .043], [1, .044], [1.25, .051], [1.6, .042], [2, .033]];
const LEG = [[-.05, .1], [.2, .1], [.55, .084], [.9, .06], [1, .06], [1.25, .066], [1.6, .05], [2, .038]];
const TORSO = [[.8, .085, .125], [.87, .108, .148], [.95, .104, .142], [1.03, .094, .128], [1.12, .1, .142], [1.22, .116, .175], [1.31, .114, .19], [1.37, .092, .165], [1.42, .066, .1], [1.46, .05, .056], [1.52, .05, .052]];
const torsoW = (x, y) => y < .93 ? [['pelvis', 1]] : y < 1.05 ? [['pelvis', 1 - ss(.93, 1.05, y)], ['belly', ss(.93, 1.05, y)]] : y < 1.18 ? [['belly', 1 - ss(1.05, 1.18, y)], ['chest', ss(1.05, 1.18, y)]] : y < 1.44 ? [['chest', 1]] : [['chest', 1 - ss(1.44, 1.54, y) * .7], ['head', ss(1.44, 1.54, y) * .7]];
const at = (pr, u) => { let i = 0; while (i < pr.length - 2 && pr[i + 1][0] < u) i++; const [a, b] = [pr[i], pr[i + 1]], t = Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0]))); return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t); };

class Body {
  constructor(o) { this.o = o; this.b = new Builder(); this.g = new Builder(); this.ropes = []; }
  tube(kind, side, u0, u1, k, color, o = {}) { // k: 두께 배율 또는 [[u,배율],...]
    const arm = kind === 'arm', pr = arm ? ARM : LEG, l1 = arm ? .3 : .44, l2 = arm ? .28 : .42, a = arm ? 'ua' : 'th', b = arm ? 'fa' : 'sh', top = BIND[a + side], n = Math.max(3, Math.round((u1 - u0) * 9)), rings = [], bulk = this.o[arm ? 'arm' : 'leg'] || 1;
    for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n, y = top[1] - (u < 1 ? u * l1 : l1 + (u - 1) * l2), r = at(pr, u)[0] * bulk * (typeof k === 'number' ? k : at(k, u)[0]) + (o.add || 0); rings.push([y, r, r * (o.flat || 1), 0, top[2]]); }
    if (!o.open) { const e = rings[n], s = rings[0]; rings.push([e[0] - .004, .004, .004, 0, top[2]]); rings.unshift([s[0] + .004, .004, .004, 0, top[2]]); }
    const jy = top[1] - l1; (o.glow ? this.g : this.b).add(loft(rings, 12), color, (x, y) => { const w = ss(jy + .07, jy - .07, y); return [[a + side, 1 - w], [b + side, w]]; }); return this;
  }
  both(kind, ...r) { this.tube(kind, 'L', ...r); return this.tube(kind, 'R', ...r); }
  torso(y0, y1, k, color, o = {}) {
    const n = Math.max(3, Math.round((y1 - y0) / .04)), rings = [], bw = this.o.wide || 1, bd = this.o.deep || 1;
    for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n, [rx, rz] = at(TORSO, y), m = typeof k === 'number' ? k : at(k, y)[0]; rings.push([y, rx * bd * m + (o.add || 0), rz * bw * m + (o.add || 0)]); }
    if (!o.open) { rings.push([y1 + .003, .004, .004]); rings.unshift([y0 - .003, .004, .004]); }
    (o.glow ? this.g : this.b).add(loft(rings, 18), color, torsoW); return this;
  }
  on(bone, geo, color, m, glow) { (glow ? this.g : this.b).add(geo, color, bone, m); return this; }
  pair(bone, geo, color, f, glow) { for (const [s, g] of [['L', -1], ['R', 1]]) this.on(bone + s, geo, color, f(g), glow); return this; }
  shoulders(color, r = .078) { const k = this.o.arm || 1; return this.pair('ua', SPH, color, g => mat(0, -.012, g * -.012, r * k, r * k, r * k)); }
  fists(color, k = 1) { return this.pair('ha', rbox(.085, .095, .075, .42), color, g => mat(.004, -.058 * k, 0, k)).pair('ha', SPL, color, g => mat(.036 * k, -.045 * k, g * -.026 * k, .018 * k, .032 * k, .018 * k)); }
  feet(color, sole, k = 1) {
    const g = new T.SphereGeometry(1, 14, 10), P = g.attributes.position; for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); P.setXYZ(i, x * .125 + .045, Math.max(y * .062 - .018 - Math.max(0, x) * .014 * (y > 0 ? 1 : 0), -.052), z * (.05 + .008 * x)); } g.computeVertexNormals();
    this.pair('ft', g, color, () => mat(0, 0, 0, k)); if (sole) this.pair('ft', rbox(.25, .026, .11, .45), sole, () => mat(.046 * k, -.056, 0, k, 1, k)); return this;
  }
  head(skin, o = {}) {
    const g = headGeo(o); this.b.add(g, skin, 'head'); this.pair2(SPL, skin, s => mat(-.005, .165, s * .152, .022, .036, .016)); this.on('head', SPL, skin, mat(.155, .138, 0, .013, .013, .011)); return this;
  }
  pair2(geo, color, f, glow) { for (const g of [-1, 1]) this.on('head', geo, color, f(g), glow); return this; }
  cap(color, k = 1.07, line = .36, back = -.6) { // 머리카락 바탕
    const g = new T.SphereGeometry(1, 20, 14), P = g.attributes.position; for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const lim = x > -.1 ? line - (.4 * Math.abs(z)) * (x < .55 ? 1 : 0) : back + (x + 1) * .1, hide = y < lim ? .8 : 1; P.setXYZ(i, x * .158 * k * hide - .006, .18 + (y < lim ? Math.max(y, -.5) : y) * .172 * k * hide, z * .153 * k * hide); } g.computeVertexNormals(); return this.on('head', g, color);
  }
  spike(p, d, len, r, color, bend = 0) { // 뾰족한 머리 가닥
    const g = new T.ConeGeometry(1, 1, 6, 4); g.translate(0, .5, 0); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); P.setX(i, P.getX(i) + bend * y * y / r * len); } g.computeVertexNormals();
    const q = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), new V(...d).normalize()); return this.on('head', g, color, new T.Matrix4().compose(new V(...p), q, new V(r, len, r)));
  }
  rope(o) { this.ropes.push(o); return this; }
}
function deform(P, k = 1) { for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const t = Math.max(0, -y), j = 1 - .42 * t * t; P.setXYZ(i, (x * .158 * (1 - .22 * t * t) + (x > 0 ? .012 * t : 0)) * k, .175 + y * .178 * k, z * .15 * j * k); } }
function headGeo() { const g = new T.SphereGeometry(1, 22, 16); deform(g.attributes.position); g.computeVertexNormals(); return g; }
function faceGeo(k = 1.012) { const a = 1.05, g = new T.SphereGeometry(1, 18, 14, Math.PI - a, 2 * a, 1.02, 1.5); deform(g.attributes.position, k); g.computeVertexNormals(); return g; }

function faceTex(o) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 288; const x = c.getContext('2d'); x.lineCap = 'round'; x.lineJoin = 'round';
  const ink = o.ink || '#1c1420';
  if (o.under) o.under(x);
  for (const s of [-1, 1]) {
    const cx = 192 + s * 66, cy = 104, w = o.ew || 34, h = o.eh || 25, tl = (o.tilt || 5);
    x.save(); x.translate(cx, cy); x.scale(s, 1);
    x.beginPath(); x.moveTo(-w, 3 + tl * .4); x.quadraticCurveTo(-w * .2, -h - 4, w, -h * .35 - tl); x.quadraticCurveTo(w * .8, h * .7, -w * .1, h * .72); x.quadraticCurveTo(-w * .8, h * .5, -w, 3 + tl * .4); x.fillStyle = o.white || '#fff'; x.fill(); x.save(); x.clip();
    const g = x.createLinearGradient(0, -h, 0, h); g.addColorStop(0, o.eye2 || '#1a1a2a'); g.addColorStop(1, o.eye || '#3a6fd8'); x.fillStyle = g; x.beginPath(); x.ellipse(-1, -2, w * .5, h * .92, 0, 0, 7); x.fill(); x.fillStyle = '#0c0a12'; x.beginPath(); x.ellipse(-1, -3, w * .22, h * .46, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(-w, -h - 6, w * 2, h * .62); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(-s * 6 - 1, -9, 5.5, 6.5, 0, 0, 7); x.fill(); x.restore();
    x.strokeStyle = ink; x.lineWidth = o.lash || 7; x.beginPath(); x.moveTo(-w - 1, 3 + tl * .4); x.quadraticCurveTo(-w * .2, -h - 5, w + 3, -h * .35 - tl); x.stroke(); if (o.wing) { x.lineWidth = 5; x.beginPath(); x.moveTo(w, -h * .35 - tl); x.lineTo(w + 11, -h * .5 - tl - 7); x.stroke(); } x.lineWidth = 2.5; x.beginPath(); x.moveTo(w * .7, h * .5); x.quadraticCurveTo(0, h * .86, -w * .5, h * .6); x.stroke();
    x.strokeStyle = o.brow || ink; x.lineWidth = o.bw || 9; const by = -h - (o.bh || 17); x.beginPath(); x.moveTo(-w * .95, by + (o.ang ?? 10)); x.quadraticCurveTo(0, by - 5, w * 1.05, by - (o.ang ?? 10) * .5); x.stroke(); x.restore();
  }
  x.strokeStyle = o.mouthC || '#5a2028'; x.lineWidth = 5; x.beginPath(); const my = 216;
  if (o.mouth === 'grin') { x.fillStyle = '#fff'; x.moveTo(162, my - 6); x.quadraticCurveTo(196, my + 22, 230, my - 10); x.closePath(); x.fill(); x.stroke(); } else if (o.mouth === 'smile') { x.moveTo(170, my - 3); x.quadraticCurveTo(194, my + 10, 218, my - 6); x.stroke(); } else if (o.mouth !== 'none') { x.moveTo(172, my + 1); x.quadraticCurveTo(192, my - 4, 212, my + 1); x.stroke(); }
  if (o.over) o.over(x);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ---- 캐릭터별 옷차림. main: 대표색(같은 캐릭터끼리 붙으면 바뀐다)
const LOOK = {
  taeo(main) {
    const S = '#f2bd96', W = '#f4f6fb', H = '#1d1b2b', b = new Body({ skin: S, arm: 1.02, leg: 1.02 });
    b.torso(.8, 1.52, 1, S).both('arm', 0, 2, 1, S).both('leg', 0, 2, 1, S).shoulders(W, .088).fists(S).feet(S).head(S);
    b.torso(.76, 1.385, [[.76, 1.45], [.9, 1.2], [1.0, 1.12], [1.2, 1.12], [1.385, 1.14]], W).both('arm', 0, 1.35, [[0, 1.35], [.6, 1.5], [1.35, 2.05]], W).both('leg', 0, 1.82, [[0, 1.16], [.8, 1.6], [1.82, 2.6]], W);
    b.both('arm', 1.27, 1.38, 2.1, main).both('leg', 1.72, 1.85, 2.62, main).torso(.985, 1.045, 1.2, '#16161c'); // 띠
    b.on('chest', rbox(.02, .3, .05), main, mat(.112, .05, .045, 1, 1, 1, .42)).on('chest', rbox(.02, .3, .05), main, mat(.112, .05, -.045, 1, 1, 1, -.42)).on('chest', rbox(.02, .12, .07), S, mat(.108, .165, 0)).on('belly', rbox(.05, .06, .08), '#16161c', mat(.115, -.01, 0));
    b.cap(H, 1.08, .42); for (const [y, z, l, dx] of [[.32, 0, .17, -.2], [.31, .07, .16, -.15], [.31, -.07, .16, -.1], [.27, .12, .14, -.3], [.27, -.12, .14, -.3], [.25, .05, .16, -1], [.25, -.05, .16, -1], [.17, .08, .13, -1.2], [.17, -.08, .13, -1.2]]) b.spike([dx < -.8 ? -.1 : -.01, y - .03, z], [dx, .8, z * 6], l, .062, H, -.03); for (const z of [-.08, -.03, .03, .085]) b.spike([.1, .315, z], [.75, -.42 + Math.abs(z), z * 3], .12, .036, H, -.02);
    b.on('head', new T.TorusGeometry(.163, .02, 6, 24), main, mat(-.004, .236, 0, 1, 1, 1.4, Math.PI / 2, 0, 0)); for (const z of [-.025, .025]) b.rope({ bone: 'head', at: [-.165, .236, z], n: 7, len: .062, w: .034, color: main, wind: 1 }); for (const z of [-.03, .03]) b.rope({ bone: 'pelvis', at: [.125, .1, z], n: 5, len: .055, w: .036, color: '#16161c' });
    b.face = { eye: '#3a7bff', bw: 12, ang: 13, mouth: 'line' }; return b;
  },
  mirae(main) {
    const S = '#f8cfae', H = '#1a1422', G = '#f0c04a', W = '#fbf7ec', b = new Body({ skin: S, arm: .82, leg: .92, wide: .88, deep: .9 });
    b.torso(.8, 1.52, 1, S).both('arm', 0, 2, 1, S).both('leg', 0, 2, 1, S).fists(S, .86).feet('#23202e', G, .94).head(S);
    b.both('leg', 0, 1.86, [[0, 1.12], [1, 1.75], [1.7, 2.35], [1.86, 1.5]], W).both('leg', 1.82, 1.95, 1.7, G);
    b.torso(.72, 1.42, [[.72, 1.62], [.86, 1.24], [1.0, 1.1], [1.2, 1.1], [1.42, 1.14]], main).torso(1.4, 1.475, 1.2, G).torso(.7, .735, 1.66, G).torso(.975, 1.05, 1.18, '#20302e').torso(.99, 1.034, 1.21, G);
    b.shoulders(main, .086).both('arm', 0, 1.62, [[0, 1.4], [.8, 1.6], [1.62, 3.3]], main).both('arm', 1.55, 1.68, 3.35, G).both('arm', 1.0, 1.86, 1.12, W);
    b.on('chest', rbox(.018, .3, .024), G, mat(.108, .06, .03, 1, 1, 1, .25)); for (const y of [.15, .06, -.03]) b.on('chest', SPL, G, mat(.118, y, .035 - (y - .05) * .2, .014)); b.on('pelvis', rbox(.02, .34, .16), main, mat(.15, -.18, 0, 1, 1, 1, 0, 0, .1)).on('pelvis', rbox(.022, .03, .165), G, mat(.166, -.34, 0, 1, 1, 1, 0, 0, .1));
    b.cap(H, 1.08, .4, -.55); for (const [z, l] of [[-.1, .13], [-.05, .1], [.02, .1], [.08, .12]]) b.spike([.095, .32, z], [.7, -.7, z * 2.5], l, .04, H, -.02); for (const s of [-1, 1]) b.spike([.05, .25, s * .148], [.12, -1, 0], .22, .026, H).on('head', SPH, H, mat(-.06, .35, s * .085, .06)).on('head', new T.TorusGeometry(.044, .012, 6, 14), G, mat(-.055, .325, s * .08, 1, 1, 1, Math.PI / 2 - s * .3, 0, 0));
    b.rope({ bone: 'head', at: [-.165, .16, 0], n: 9, len: .068, w: .046, color: H, tube: 1, tip: G }); for (const z of [-.02, .03]) b.rope({ bone: 'pelvis', at: [-.12, .08, z], n: 6, len: .06, w: .04, color: G, wind: .5 });
    b.face = { eye: '#1aa58f', eh: 28, ew: 35, lash: 8, wing: 1, bw: 6, bh: 19, ang: 6, mouth: 'smile', mouthC: '#c03848', over: x => { x.fillStyle = '#d8344c'; x.beginPath(); x.ellipse(192, 40, 6, 9, 0, 0, 7); x.fill(); } }; return b;
  },
  max(main) {
    const S = '#8a5434', H = '#17120f', R = '#d3202c', W = '#f5f2ea', b = new Body({ skin: S, arm: 1.28, leg: 1.1, wide: 1.13, deep: 1.1 });
    b.torso(.8, 1.52, 1, S).both('arm', 0, 2, 1, S).both('leg', 0, 2, 1, S).shoulders(S, .083).head(S);
    muscles(b, S, 1); b.torso(.74, 1.03, [[.74, 1.42], [.9, 1.12], [1.03, 1.06]], main).both('leg', 0, .72, [[0, 1.16], [.72, 1.62]], main).both('leg', .64, .74, 1.65, W).torso(.965, 1.04, 1.1, W); b.pair('th', rbox(.03, .3, .035), W, g => mat(0, -.15, g * .148));
    b.pair('ha', SPH, R, () => mat(.012, -.078, 0, .105, .115, .098)).pair('ha', SPH, R, g => mat(.075, -.05, g * -.045, .042, .06, .042)).both('arm', 1.68, 2, 1.62, R).both('arm', 1.62, 1.73, 1.7, W);
    b.both('leg', 1.45, 2, 1.28, W).both('leg', 1.44, 1.52, 1.36, R).feet(W, R, 1.06); b.cap(H, 1.035, .5, -.35); b.on('head', rbox(.05, .02, .012), '#f5d9c0', mat(.148, .24, -.06, 1, 1, 1, 0, .5, 0));
    b.face = { eye: '#9a5a1a', bw: 13, ang: 11, eh: 21, mouth: 'grin', ink: '#0f0a08', over: x => { x.strokeStyle = 'rgba(15,10,8,.55)'; x.lineWidth = 9; x.beginPath(); x.moveTo(168, 252); x.quadraticCurveTo(192, 266, 216, 252); x.stroke(); } }; return b;
  },
  tawan(main) {
    const S = '#b8754a', H = '#141016', G = '#ffd042', R = '#e9e2cf', b = new Body({ skin: S, arm: 1.1, leg: 1.1, wide: 1.04 });
    b.torso(.8, 1.52, 1, S).both('arm', 0, 2, 1, S).both('leg', 0, 2, 1, S).shoulders(S, .078).head(S).feet(S); muscles(b, S, .9);
    b.torso(.72, 1.02, [[.72, 1.55], [.9, 1.14], [1.02, 1.06]], main).both('leg', 0, .6, [[0, 1.2], [.6, 1.75]], main).both('leg', .52, .62, 1.78, G).torso(.955, 1.03, 1.1, G); b.on('pelvis', rbox(.02, .16, .12), G, mat(.15, -.09, 0, 1, 1, 1, 0, 0, .14));
    b.fists(R, 1.12).both('arm', 1.45, 2, 1.2, R).both('leg', 1.62, 2, 1.15, R); b.both('arm', .38, .5, 1.16, main); for (const s of ['L', 'R']) b.rope({ bone: 'ua' + s, at: [0, -.13, s === 'L' ? -.07 : .07], n: 4, len: .05, w: .022, color: G });
    b.cap(H, 1.05, .4, -.45); for (const [x, z] of [[-.02, 0], [-.06, .06], [-.06, -.06], [.05, .04], [.05, -.04], [-.1, 0]]) b.spike([x, .33, z], [-.5 + x, 1, z * 5], .085, .045, H);
    b.on('head', new T.TorusGeometry(.164, .021, 6, 24), G, mat(-.004, .25, 0, 1, 1, 1, Math.PI / 2, 0, 0)).on('head', new T.TorusGeometry(.167, .009, 6, 24), '#d8322a', mat(-.004, .25, 0, 1, 1, 1, Math.PI / 2, 0, 0)); b.rope({ bone: 'head', at: [-.168, .25, 0], n: 6, len: .06, w: .03, color: G, wind: 1 });
    b.on('chest', new T.TorusGeometry(.1, .012, 6, 20), '#d8322a', mat(.02, .22, 0, 1, 1, 1, Math.PI / 2, .35, 0));
    b.face = { eye: '#e07a1a', bw: 11, ang: 15, eh: 22, mouth: 'line', over: x => { x.strokeStyle = '#e8b070'; x.lineWidth = 4; x.beginPath(); x.moveTo(272, 50); x.lineTo(290, 78); x.stroke(); } }; return b;
  },
  volkan(main) {
    const S = '#d99a70', K = '#17141c', F = '#ffb12e', b = new Body({ skin: S, arm: 1.6, leg: 1.38, wide: 1.36, deep: 1.42 });
    b.torso(.8, 1.52, 1, S).both('arm', 0, 2, 1, S).both('leg', 0, 2, 1, S).shoulders(S, .086).head(main); muscles(b, S, 1.25);
    b.torso(.78, 1.16, [[.78, 1.08], [1.16, 1.05]], K).both('leg', 0, 1.5, 1.07, K).both('leg', 1.3, 2, 1.26, main).both('leg', 1.28, 1.36, 1.36, F).feet(main, K, 1.22); for (const g of [-1, 1]) b.on('chest', rbox(.03, .34, .05), K, mat(.135, .06, g * .1, 1, 1, 1, g * .12)).on('chest', rbox(.03, .34, .05), K, mat(-.14, .06, g * .1, 1, 1, 1, g * .12));
    b.torso(.95, 1.05, 1.13, F).on('belly', rbox(.05, .11, .19), F, mat(.15, -.03, 0)).on('belly', SPH, main, mat(.172, -.03, 0, .02, .035, .045)); b.fists(S, 1.5).both('arm', 1.42, 2, 1.12, main).both('arm', 1.4, 1.48, 1.22, F).pair('th', new T.ConeGeometry(.07, .2, 4), F, g => mat(.02, -.24, g * .115, 1, 1, .3, Math.PI, 0, 0));
    b.on('head', headGeo(), main, mat(0, -.005, 0, 1.05, 1.03, 1.05)); for (const [y, l] of [[.36, .12], [.33, .14], [.26, .13], [.18, .1]]) b.spike([y > .34 ? .02 : -.1, y - .02, 0], [y > .34 ? -.3 : -1, y > .3 ? 1 : .35, 0], l, .045, F); for (const g of [-1, 1]) b.spike([.06, .33, g * .1], [.2, 1, g * .8], .13, .034, F); b.on('head', SPH, S, mat(.095, .07, 0, .075, .06, .085));
    for (let i = 0; i < 9; i++) { const a = (i - 4) * .3; b.spike([.1 * Math.cos(a) + .035, .035, .1 * Math.sin(a)], [Math.cos(a) * .4, -1, Math.sin(a) * .25], .11, .034, '#3a1c12'); }
    b.face = { k: 1.075, eye: '#ff9a1a', eye2: '#7a1a08', white: '#fff6e0', bw: 1, brow: 'rgba(0,0,0,0)', eh: 19, ink: '#1a0a08', mouth: 'grin', under: x => { x.fillStyle = '#ffb12e'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(192 + s * 16, 122); x.quadraticCurveTo(192 + s * 50, 46, 192 + s * 150, 20); x.quadraticCurveTo(192 + s * 132, 130, 192 + s * 70, 152); x.closePath(); x.fill(); x.fillStyle = '#17141c'; x.beginPath(); x.ellipse(192 + s * 66, 102, 48, 38, s * -.2, 0, 7); x.fill(); x.fillStyle = '#ffb12e'; } } }; return b;
  },
  sino(main) {
    const S = '#efc3a0', K = '#23243a', D = '#15151f', M = '#8f96ad', H = '#dfe4f2', b = new Body({ skin: S, arm: .92, leg: .96, wide: .94 });
    b.torso(.8, 1.52, 1.03, K).both('arm', 0, 2, 1.03, K).both('leg', 0, 2, 1.03, K).shoulders(K, .078).head(S).fists(D, .95).feet(D, '#3a3c52');
    b.torso(.74, 1.36, [[.74, 1.42], [.92, 1.14], [1.2, 1.14], [1.36, 1.12]], '#2f3150').torso(.96, 1.05, 1.22, main).torso(1.08, 1.12, 1.18, D); b.pair('ua', rbox(.13, .05, .12, .45), M, g => mat(0, .04, g * .025, 1, 1, 1, g * -.3)).pair('ua', rbox(.125, .05, .11, .45), D, g => mat(0, -.005, g * .035, 1, 1, 1, g * -.3));
    b.both('arm', 1.2, 1.88, 1.3, M).both('arm', 1.32, 1.42, 1.4, D).both('arm', 1.62, 1.72, 1.42, D).both('leg', 1.12, 1.85, 1.24, M).both('leg', 1.28, 1.36, 1.32, D).both('leg', 1.6, 1.68, 1.36, D).both('leg', .5, .62, 1.1, main);
    b.on('chest', rbox(.022, .72, .032, .3), D, mat(-.16, .02, 0, 1, 1, 1, .72)).on('chest', rbox(.034, .2, .034, .3), main, mat(-.16, .33, .275, 1, 1, 1, .72));
    const mk = headGeo(), P = mk.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) > .155) P.setXYZ(i, P.getX(i) * .8, .155, P.getZ(i) * .8); mk.computeVertexNormals(); b.on('head', mk, D, mat(.002, -.004, 0, 1.06, 1.02, 1.06));
    b.cap(H, 1.08, .38, -.35); for (const [x, y, z, dx, dy, dz, l] of [[0, .33, 0, -.8, 1, 0, .18], [-.05, .32, .07, -1, .8, .5, .18], [-.05, .32, -.07, -1, .8, -.5, .18], [-.1, .25, .05, -1, .2, .3, .2], [-.1, .25, -.05, -1, .2, -.3, .2], [-.1, .17, 0, -1, -.3, 0, .17], [.02, .28, .12, -.3, .4, 1, .12], [.02, .28, -.12, -.3, .4, -1, .12]]) b.spike([x, y, z], [dx, dy, dz], l, .056, H, -.02); for (const [z, l] of [[-.09, .15], [-.04, .12], [.03, .17], [.09, .13]]) b.spike([.1, .31, z], [.62, -.7, z], l, .036, H, -.02);
    b.torso(1.4, 1.5, 1.55, main); for (const z of [-.05, .05]) b.rope({ bone: 'chest', at: [-.09, .29, z], n: 12, len: .078, w: .085, color: main, wind: 1.4 });
    b.face = { eye: '#a35bff', eye2: '#3a1070', eh: 20, ew: 36, tilt: 9, bw: 8, ang: 14, brow: '#b9c0d6', mouth: 'none' }; return b;
  },
  luna(main) {
    const S = '#e8ae84', C = '#27d3e6', Y = '#ffd83a', W = '#fdf6fb', K = '#221a34', b = new Body({ skin: S, arm: .84, leg: .94, wide: .88, deep: .9 });
    b.torso(.8, 1.52, 1, S).both('arm', 0, 2, 1, S).both('leg', 0, 2, 1, S).fists(S, .86).head(S);
    b.torso(.86, 1.42, [[.86, 1.36], [.95, 1.42], [1.2, 1.24], [1.42, 1.22]], main).torso(.85, .905, 1.36, W).shoulders(main, .09).both('arm', 0, 1.72, [[0, 1.5], [.8, 1.75], [1.72, 2.3]], main).both('arm', 1.66, 1.8, 2.1, W).on('chest', SPH, main, mat(-.13, .22, 0, .1, .08, .13)); b.on('chest', rbox(.02, .11, .2), W, mat(.13, .06, 0)).on('chest', rbox(.024, .03, .15), C, mat(.133, .075, 0)).on('chest', rbox(.024, .03, .1), Y, mat(.133, .035, .02));
    b.torso(.78, .9, 1.14, K).both('leg', 0, 1.72, [[0, 1.2], [.7, 1.7], [1.3, 2.05], [1.72, 1.6]], K).both('leg', 1.66, 1.78, 1.75, Y); b.pair('th', rbox(.11, .12, .03), Y, g => mat(0, -.3, g * .13)).feet(W, C, 1.12).pair('ft', rbox(.1, .02, .1), main, () => mat(.09, .03, 0, 1, 1, 1, 0, 0, -.2));
    b.cap(C, 1.08, .4, -.4); for (const [z, l] of [[-.1, .16], [-.05, .13], [0, .11], [.05, .13], [.1, .16]]) b.spike([.1, .31, z], [.6, -.75, z * 1.6], l, .038, C, -.02); for (const s of [-1, 1]) { b.on('head', SPH, Y, mat(-.06, .3, s * .15, .036)).rope({ bone: 'head', at: [-.07, .3, s * .175], n: 8, len: .066, w: .075, color: C, tube: 1, taper: 1 }).on('head', new T.CylinderGeometry(.05, .05, .034, 16), K, mat(0, .175, s * .168, 1, 1, 1, Math.PI / 2, 0, 0)).on('head', new T.TorusGeometry(.036, .008, 6, 18), main, mat(0, .175, s * .188), 1); } b.on('head', new T.TorusGeometry(.176, .014, 6, 20, Math.PI), K, mat(0, .175, 0, 1, 1.04, 1, 0, Math.PI / 2, 0));
    b.face = { eye: '#ff3d9a', eye2: '#5a1050', eh: 29, ew: 35, lash: 8, wing: 1, bw: 7, bh: 18, ang: 5, brow: '#1597a8', mouth: 'grin', over: x => { x.fillStyle = 'rgba(255,90,130,.35)'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(192 + s * 98, 158, 22, 12, 0, 0, 7); x.fill(); } } }; return b;
  },
  zero(main) {
    const W = '#e6ebf2', D = '#2b303d', G = '#8d98aa', b = new Body({ skin: D, arm: 1.12, leg: 1.1, wide: 1.1, deep: 1.05 });
    b.torso(.8, 1.52, 1, D).both('arm', 0, 2, 1, D).both('leg', 0, 2, 1, D);
    b.torso(1.14, 1.4, [[1.14, 1.12], [1.3, 1.16], [1.4, 1.05]], W).torso(.8, .97, 1.13, W).torso(1.12, 1.15, 1.16, main, { glow: 1 }).on('chest', new T.CylinderGeometry(.05, .058, .04, 18), D, mat(.128, .08, 0, 1, 1, 1, 0, 0, Math.PI / 2)).on('chest', SPH, main, mat(.14, .08, 0, .018, .04, .04), 1); for (const g of [-1, 1]) b.on('chest', rbox(.05, .13, .13), W, mat(.105, .11, g * .11, 1, 1, 1, 0, g * -.25, 0)).on('chest', rbox(.09, .24, .1), G, mat(-.14, .08, g * .08)).on('chest', new T.CylinderGeometry(.03, .04, .06, 12), D, mat(-.15, -.07, g * .08)).on('chest', SPL, main, mat(-.15, -.1, g * .08, .024), 1);
    b.pair('ua', rbox(.18, .16, .16, .42), W, g => mat(0, .005, g * .02)).pair('ua', rbox(.12, .02, .17), main, g => mat(0, -.03, g * .022), 1).both('arm', 1.12, 1.95, [[1.12, 1.25], [1.6, 1.75], [1.95, 1.9]], W).both('arm', 1.5, 1.56, 1.86, main, { glow: 1 }).both('arm', .9, 1.1, 1.3, G).fists(D, 1.3);
    b.both('leg', .12, .74, [[.12, 1.12], [.74, 1.24]], W).pair('sh', rbox(.1, .11, .12, .45), G, () => mat(.035, 0, 0)).both('leg', 1.14, 1.95, [[1.14, 1.2], [1.4, 1.55], [1.95, 2.05]], W).both('leg', 1.62, 1.68, 1.9, main, { glow: 1 }).feet(W, D, 1.26);
    b.on('head', headGeo(), W, mat(0, .0, 0, 1.02, 1.0, 1.02)).on('head', rbox(.09, .09, .25, .45), D, mat(.115, .185, 0)).on('head', rbox(.02, .034, .22, .45), main, mat(.158, .19, 0), 1).on('head', rbox(.08, .07, .13, .4), G, mat(.105, .05, 0)); for (const g of [-1, 1]) b.on('head', new T.CylinderGeometry(.045, .05, .04, 14), G, mat(-.01, .17, g * .16, 1, 1, 1, Math.PI / 2, 0, 0)).on('head', rbox(.03, .2, .016), W, mat(-.04, .3, g * .165, 1, 1, 1, 0, 0, .35)).on('head', SPL, main, mat(-.01, .17, g * .182, .018), 1); b.spike([-.02, .33, 0], [-.9, .5, 0], .22, .035, main);
    b.face = null; return b;
  },
};
function muscles(b, S, k) { // 드러난 상체의 근육
  const sh = '#' + new T.Color(S).multiplyScalar(.93).getHexString(), w = b.o.wide, d = b.o.deep || 1;
  for (const g of [-1, 1]) { b.on('chest', SPH, S, mat(.07 * d, .1, g * .078 * w, .062 * d, .066, .088 * w)); for (const y of [.0, -.062]) b.on('chest', SPL, sh, mat(.082 * d, y - .03, g * .036 * w, .028, .03, .036 * w)); b.on('ua' + (g < 0 ? 'L' : 'R'), SPL, S, mat(.022 * k, -.15, 0, .044 * k, .075, .046 * k)); }
}

const grad = () => { const t = new T.DataTexture(new Uint8Array([95, 165, 235, 255]), 4, 1, T.RedFormat); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; };
let GM; const toonGrad = () => (GM ||= grad());
export function toon(o, uni) { // 만화풍 재질 + 테두리 빛
  const m = new T.MeshToonMaterial({ gradientMap: toonGrad(), ...o }); if (uni) m.onBeforeCompile = s => { Object.assign(s.uniforms, uni); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform vec4 uFlash;').replace('#include <opaque_fragment>', 'float rimK=1.-abs(dot(normalize(normal),normalize(vViewPosition))); outgoingLight+=uRim*smoothstep(.55,.95,rimK); outgoingLight=mix(outgoingLight,uFlash.rgb,uFlash.a);\n#include <opaque_fragment>'); };
  return m;
}
function outline(k) { const m = new T.MeshBasicMaterial({ color: '#0d0a14', side: T.BackSide }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position+normalize(normal)*${k};`); }; return m; }

class Rope { // 머리띠 끈, 땋은 머리, 스카프
  constructor(o, uni) {
    this.o = o; const n = o.n; this.p = Array.from({ length: n }, () => new V()); this.q = this.p.map(v => v.clone()); this.first = true;
    this.seg = o.tube ? 6 : 1; const g = this.geo = new T.BufferGeometry(), row = o.tube ? 7 : 2, ix = []; this.row = row; this.arr = new Float32Array(n * row * 3); g.setAttribute('position', new T.BufferAttribute(this.arr, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * row * 3), 3).setUsage(T.DynamicDrawUsage));
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < row - 1; j++) { const a = i * row + j, b = a + row; ix.push(a, b, a + 1, b, b + 1, a + 1); } g.setIndex(ix); this.mesh = new T.Mesh(g, toon({ color: o.color, side: T.DoubleSide }, uni)); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    if (o.tip) { this.tip = new T.Mesh(SPL, toon({ color: o.tip }, uni)); this.tip.scale.setScalar(.04); this.mesh.add(this.tip); }
  }
  step(a, back, floor, time) {
    const { p, q, o } = this, L = o.len * this.k; if (this.first || p[0].distanceTo(a) > 1.5) { p.forEach((v, i) => { v.copy(a).addScaledVector(back, i * L * .5); v.y -= i * L * .8; q[i].copy(v); }); this.first = false; }
    p[0].copy(a); const wd = o.wind || 0;
    for (let i = 1; i < p.length; i++) { const v = p[i], pr = q[i], x = v.x, y = v.y, z = v.z; v.x += (x - pr.x) * .93 + back.x * .0012 * (1 + wd * 2.2) + Math.sin(time * 5 + i * .8) * .0009 * wd; v.y += (y - pr.y) * .93 - .0052 * (1 - wd * .42) + Math.sin(time * 7 + i) * .0007 * wd; v.z += (z - pr.z) * .93 + back.z * .0012 * (1 + wd * 2.2) + Math.cos(time * 4 + i * .7) * .0011 * wd; pr.set(x, y, z); }
    for (let k = 0; k < 4; k++) for (let i = 1; i < p.length; i++) { const d = tv.subVectors(p[i], p[i - 1]), l = d.length() || 1e-5; d.multiplyScalar((l - L) / l); if (i === 1) p[i].sub(d); else { p[i].addScaledVector(d, -.5); p[i - 1].addScaledVector(d, .5); } if (p[i].y < floor + .02) p[i].y = floor + .02; }
  }
  draw(side) {
    const { p, o, arr, row } = this, n = p.length, k = this.k;
    for (let i = 0; i < n; i++) { const d = tv.subVectors(p[Math.min(n - 1, i + 1)], p[Math.max(0, i - 1)]).normalize(), s = tu.crossVectors(d, side); if (s.lengthSq() < .01) s.set(0, 0, 1); s.normalize(); const u = i / (n - 1), w = o.w * .5 * k * (o.tube ? (o.taper ? .55 + Math.sin(Math.min(1, u * 1.5) * Math.PI * .62) * .7 - u * .75 : 1 + .18 * Math.sin(i * 3) - u * .45) : 1 + u * .5);
      if (o.tube) { const t = tw.crossVectors(d, s); for (let j = 0; j < row; j++) { const a = j / 6 * Math.PI * 2, c = Math.cos(a) * Math.max(.004, w), e = Math.sin(a) * Math.max(.004, w); arr.set([p[i].x + s.x * c + t.x * e, p[i].y + s.y * c + t.y * e, p[i].z + s.z * c + t.z * e], (i * row + j) * 3); } } else { arr.set([p[i].x + s.x * w, p[i].y + s.y * w, p[i].z + s.z * w, p[i].x - s.x * w, p[i].y - s.y * w, p[i].z - s.z * w], i * 6); } }
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals(); if (this.tip) this.tip.position.copy(p[n - 1]);
  }
}
const tv = new V(), tu = new V(), tw = new V();

export function buildCharacter(c, alt) {
  const main = alt ? c.alt : c.color, body = LOOK[c.id](main), uni = { uRim: { value: new T.Color(.25, .28, .4) }, uFlash: { value: new T.Vector4(1, 1, 1, 0) } };
  const root = new T.Group(), bones = BONES.map(b => { const o = new T.Bone(); o.position.set(...BIND[b]); root.add(o); return o; }), inv = BONES.map(b => new T.Matrix4().makeTranslation(-BIND[b][0], -BIND[b][1], -BIND[b][2]));
  const sk = new T.Skeleton(bones, inv), I = new T.Matrix4(), mk = (g, m, sh) => { const s = new T.SkinnedMesh(g, m); s.bind(sk, I); s.frustumCulled = false; s.castShadow = !!sh; root.add(s); return s; };
  const g = body.b.geo(); const mesh = mk(g, toon({ vertexColors: true }, uni), true); mesh.receiveShadow = true; const line = mk(g, outline(.0085));
  let glow = null; if (body.g.p.length) glow = mk(body.g.geo(), new T.MeshBasicMaterial({ vertexColors: true }));
  if (body.face) { const f = new Builder(); f.add(faceGeo(body.face.k), '#fff', 'head'); const m = toon({ map: faceTex(body.face), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }, uni); mk(f.geo(), m).renderOrder = 2; }
  const ropes = body.ropes.map(o => { const r = new Rope(o, uni); r.k = c.scale; r.bone = BONES.indexOf(o.bone); r.at = new V(...o.at); return r; });
  const free = new T.Group(); ropes.forEach(r => free.add(r.mesh));
  return { root, bones, uni, ropes, free, line, glow, main };
}
