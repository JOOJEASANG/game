// 뼈대, 자세 보간, 역운동학(IK). 화면과 무관해서 Node 테스트에서도 그대로 쓴다.
// 좌표: +x 앞, +y 위, +z 오른쪽. 각도는 도 단위, yaw + 는 오른쪽으로 돌기.
import { Vector3 as V, Quaternion as Q } from '../vendor/three.module.min.js';

export const SK = { H0: .93, hipY: -.04, hipZ: .095, th: .44, sh: .42, ank: .07, shZ: .195, ua: .3, fa: .28 };
export const BONES = ['pelvis', 'belly', 'chest', 'head', 'uaL', 'faL', 'haL', 'uaR', 'faR', 'haR', 'thL', 'shL', 'ftL', 'thR', 'shR', 'ftR'];
const NUM = ['x', 'y', 'z', 'yaw', 'pit', 'rol', 'ben', 'sid', 'tw', 'hp', 'hy', 'lk'];
const OFF = { lh: 12, rh: 15, lf: 18, rf: 21, le: 24, re: 27 };
export const N = 30;
const D = Math.PI / 180, AX = new V(1, 0, 0), AY = new V(0, 1, 0), AZ = new V(0, 0, 1);
const qa = new Q(), qb = new Q(), qc = new Q();

function rootQ(yaw, pit, rol, out) {
  return out.setFromAxisAngle(AY, -yaw * D).multiply(qa.setFromAxisAngle(AZ, -pit * D)).multiply(qb.setFromAxisAngle(AX, rol * D));
}
function chestQ(root, tw, ben, sid, out) {
  return out.copy(root).multiply(qa.setFromAxisAngle(AY, -tw * D)).multiply(qb.setFromAxisAngle(AZ, -ben * D)).multiply(qc.setFromAxisAngle(AX, sid * D));
}

export const STANCE = {
  x: 0, y: -.07, z: 0, yaw: 38, pit: 0, rol: 0, ben: 9, sid: 0, tw: 0, hp: 0, hy: 0, lk: 1,
  lh: [.44, 1.27, -.1], rh: [.24, 1.22, .14], lf: [.25, 0, -.12], rf: [-.27, 0, .16], le: [-.35, -1, -.5], re: [-.35, -1, .5],
};

// 드문드문 적은 자세를 숫자 배열로 바꾼다. 소문자 손발은 바닥 기준 위치, 대문자는 골반 기준 위치.
export function compile(sp, base = STANCE) {
  const o = { ...base, ...sp }, a = new Float32Array(N);
  NUM.forEach((k, i) => { a[i] = o[k]; });
  const q = rootQ(o.yaw, o.pit, o.rol, new Q()), qi = q.clone().invert(), pel = new V(o.x, SK.H0 + o.y, o.z);
  const off = d => Math.abs(d - 360 * Math.round(d / 360)), flipped = off(o.pit) > 30 || off(o.rol) > 30;
  const bq = rootQ(base.yaw, base.pit, base.rol, new Q()), bqi = bq.clone().invert(), bp = new V(base.x, SK.H0 + base.y, base.z);
  for (const k of ['lh', 'rh', 'lf', 'rf']) {
    const up = k.toUpperCase(); let v;
    if (sp[up]) v = new V(...sp[up]);
    else if (sp[k]) v = new V(...sp[k]).sub(pel).applyQuaternion(qi);
    else if (k[1] === 'h') {
      const c0 = chestQ(new Q(), base.tw, base.ben, base.sid, new Q()).invert(), c1 = chestQ(new Q(), o.tw, o.ben, o.sid, new Q());
      v = new V(...base[k]).sub(bp).applyQuaternion(bqi).applyQuaternion(c0).applyQuaternion(c1);
    } else if (flipped) v = new V(...base[k]).sub(bp).applyQuaternion(bqi);
    else v = new V(...base[k]).sub(pel).applyQuaternion(qi);
    v.toArray(a, OFF[k]);
  }
  a.set(o.le, OFF.le); a.set(o.re, OFF.re);
  return a;
}

const wa = new V(), wb = new V(), wq = new Q(), wp = new V();
export function footWorld(p, i, out) { return out.set(p[i], p[i + 1], p[i + 2]).applyQuaternion(rootQ(p[3], p[4], p[5], wq)).add(wp.set(p[0], SK.H0 + p[1], p[2])); }
// 두 자세를 섞는다. 양쪽 모두 땅을 딛는 발은 바닥에서 미끄러지지 않게 한다.
export function lerpPose(a, b, t, out, t2 = t) {
  const pl = [0, 0], w = [null, null];
  for (let k = 0; k < 2; k++) { const i = 18 + k * 3; if (Math.abs(a[4] - b[4]) + Math.abs(a[5] - b[5]) > 200) break; footWorld(a, i, wa); footWorld(b, i, wb); if (wa.y < .07 && wb.y < .07 && wa.y > -.12 && wb.y > -.12) { pl[k] = 1; w[k] = [wa.x + (wb.x - wa.x) * t2, wa.y + (wb.y - wa.y) * t2 + (Math.hypot(wa.x - wb.x, wa.z - wb.z) > .12 ? Math.sin(Math.PI * t2) * .05 : 0), wa.z + (wb.z - wa.z) * t2]; } }
  for (let i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * (i < 9 ? t : t2);
  PL[0] = pl[0]; PL[1] = pl[1]; if (pl[0] || pl[1]) { rootQ(out[3], out[4], out[5], wq).invert(); for (let k = 0; k < 2; k++) if (pl[k]) { const i = 18 + k * 3; wa.set(w[k][0] - out[0], w[k][1] - SK.H0 - out[1], w[k][2] - out[2]).applyQuaternion(wq); out[i] = wa.x; out[i + 1] = wa.y; out[i + 2] = wa.z; } }
  return out;
}

// 여러 자세를 한 줄기 곡선으로 잇는다. 자세마다 멈추지 않고 속도를 이어 가며 지나간다.
// e 가 'in' 인 자세(맞는 순간)는 골반이 먼저 나가고 손발이 채찍처럼 뒤따라 가장 빠를 때 닿는다.
const hm = (a, b) => (a * b <= 0 ? 0 : 2 * a * b / (a + b)), her = (u, m0, m1) => { const v = u * u, w = v * u; return (w - 2 * v + u) * m0 + 3 * v - 2 * w + (w - v) * m1; };
export function spline(K, t, out) {
  const L = K.length - 1; if (t <= K[0].t || !L) return lerpPose(K[0].p, K[0].p, 0, out); if (t >= K[L].t) return lerpPose(K[L].p, K[L].p, 0, out);
  let i = 1; while (K[i].t < t) i++; const A = K[i - 1], B = K[i], P = K[i - 2], Q = K[i + 1], h = B.t - A.t, u = (t - A.t) / h, hit = B.e === 'in', aft = A.e === 'in', a = A.p, b = B.p;
  lerpPose(a, b, u, out, hit ? her(u, .3, 2.2) : u * u * (3 - 2 * u)); const f0 = PL[0], f1 = PL[1], pv = SAVE; pv.set(out);
  for (let c = 0; c < N; c++) {
    const s = (b[c] - a[c]) / h; if (!s) { out[c] = a[c]; continue; } const s0 = P ? (a[c] - P.p[c]) / (A.t - P.t) : 0, s2 = Q ? (Q.p[c] - b[c]) / (Q.t - B.t) : 0; let m0 = hm(s0, s) / s, m1 = hm(s, s2) / s;
    if (aft) m0 = s0 * s > 0 ? Math.min(Math.abs(s0 / s) * 1.6, 2.6) : 0; if (hit) { m0 *= c < 9 ? 1 : .4; m1 = c < 9 ? 1.5 : 2.4; }
    out[c] = a[c] + (b[c] - a[c]) * her(u, m0, m1);
  }
  // 두 자세 모두 딛고 있는 발은 바닥 기준으로 옮긴다
  if (f0 || f1) { footWorldAll(pv); for (let k = 0; k < 2; k++) if (k ? f1 : f0) setFoot(out, 18 + k * 3, FW[k].x, FW[k].y, FW[k].z); }
  return out;
}
const SAVE = new Float32Array(N), FW = [new V(), new V()], PL = [0, 0];
function footWorldAll(p) { footWorld(p, 18, FW[0]); footWorld(p, 21, FW[1]); }
export function setFoot(o, i, x, y, z) { wa.set(x - o[0], y - SK.H0 - o[1], z - o[2]).applyQuaternion(rootQ(o[3], o[4], o[5], wq).invert()); o[i] = wa.x; o[i + 1] = wa.y; o[i + 2] = wa.z; }

const wr = new Float32Array(N);
// keys: [{t, p, e}], from: 시작 자세, end: 끝나고 돌아갈 자세
export function sample(keys, t, from, end, endT, out) {
  const K = keys[0].t > 0 ? [{ t: 0, p: from }, ...keys] : keys.slice(), z = K[K.length - 1];
  if (end) { wr.set(end); for (const j of [3, 4, 5]) wr[j] += 360 * Math.round((z.p[j] - end[j]) / 360); K.push({ t: Math.max(endT, z.t + .01), p: wr }); } // 회전기술은 돈 만큼 이어서 돌아온다
  return spline(K, t, out);
}

// 몸의 관성: 목표 자세를 무게 있는 용수철로 따라간다. 동작이 바뀌어도 속도가 이어지고, 멈출 때는 살짝 지나쳤다 돌아온다.
const FW0 = [36, 36, 36, 42, 36, 36, 29, 29, 29, 25, 25, 22], FZ0 = [1, .95, 1, .92, .92, .92, .72, .72, .72, .66, .66, 1];
const WF = Float32Array.from({ length: N }, (_, i) => (i < 12 ? FW0[i] : i < 18 ? 42 : i < 24 ? 50 : 30)), ZF = Float32Array.from({ length: N }, (_, i) => (i < 12 ? FZ0[i] : i < 18 ? .78 : i < 24 ? .9 : 1));
export class Flow {
  constructor() { this.s = new Float32Array(N); this.v = new Float32Array(N); this.p = new Float32Array(N); this.fresh = 1; }
  shift(j, d) { this.s[j] += d; this.p[j] += d; }
  step(o, dt, stiff, rdt) {
    const { s, v, p } = this; if (this.fresh) { s.set(o); p.set(o); v.fill(0); this.fresh = 0; return s; } if (dt <= 0) return s;
    for (const j of [3, 4, 5]) { const d = o[j] - p[j]; if (Math.abs(d) > 270) this.shift(j, 360 * Math.round(d / 360)); }
    const n = Math.max(1, Math.ceil(dt * 300)), h = dt / n, q = Math.max(dt, rdt);
    for (let i = 0; i < N; i++) { const w = WF[i] * stiff, z = 2 * ZF[i] * w, d = o[i] - p[i], tv = d / q; let S = s[i], U = v[i]; for (let k = 1; k <= n; k++) { U += (w * w * (p[i] + d * k / n - S) + z * (tv - U)) * h; S += U * h; } s[i] = S; v[i] = U; p[i] = o[i]; }
    return s;
  }
}

export function makeRig() {
  const r = { pos: {}, q: {} };
  for (const b of BONES) { r.pos[b] = new V(); r.q[b] = new Q(); }
  r.tip = { lh: new V(), rh: new V(), lf: new V(), rf: new V(), hd: new V(), lk: new V(), rk: new V(), le: new V(), re: new V() };
  return r;
}

const t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), t5 = new V(), nn = new V(), xx = new V(), yy = new V(), rq = new Q(), cq = new Q(), hq = new Q();
const M = { a: new V(), b: new V(), c: new V() };
function basis(y, z, out) { // y축과 z축으로 회전 만들기
  xx.crossVectors(y, z).normalize(); yy.copy(y).normalize(); nn.crossVectors(xx, yy);
  const m = [xx.x, yy.x, nn.x, xx.y, yy.y, nn.y, xx.z, yy.z, nn.z], tr = m[0] + m[4] + m[8];
  let s;
  if (tr > 0) { s = .5 / Math.sqrt(tr + 1); out.set((m[7] - m[5]) * s, (m[2] - m[6]) * s, (m[3] - m[1]) * s, .25 / s); }
  else if (m[0] > m[4] && m[0] > m[8]) { s = 2 * Math.sqrt(1 + m[0] - m[4] - m[8]); out.set(.25 * s, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s); }
  else if (m[4] > m[8]) { s = 2 * Math.sqrt(1 + m[4] - m[0] - m[8]); out.set((m[1] + m[3]) / s, .25 * s, (m[5] + m[7]) / s, (m[2] - m[6]) / s); }
  else { s = 2 * Math.sqrt(1 + m[8] - m[0] - m[4]); out.set((m[2] + m[6]) / s, (m[5] + m[7]) / s, .25 * s, (m[3] - m[1]) / s); }
  return out.normalize();
}
function limb(root, target, pole, l1, l2, sgn, r, A, B) {
  const d = t1.subVectors(target, root); let len = d.length() || 1e-4; const dir = t2.copy(d).divideScalar(len);
  len = Math.min(l1 + l2 - .004, Math.max(Math.abs(l1 - l2) + .06, len));
  const pp = t3.copy(pole).addScaledVector(dir, -pole.dot(dir)); if (pp.lengthSq() < 1e-5) pp.set(0, 1, 0).addScaledVector(dir, -dir.y); pp.normalize();
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const mid = M.a.copy(root).addScaledVector(dir, a).addScaledVector(pp, h), end = M.b.copy(root).addScaledVector(dir, len);
  const z = M.c.crossVectors(pp, t4.copy(dir).negate()).multiplyScalar(sgn).normalize();
  r.pos[A].copy(root); basis(t4.subVectors(root, mid), z, r.q[A]);
  r.pos[B].copy(mid); basis(t4.subVectors(mid, end), z, r.q[B]);
  return end;
}

export function solve(p, r, floor = 0) {
  const pel = r.pos.pelvis.set(p[0], SK.H0 + p[1], p[2]); rootQ(p[3], p[4], p[5], rq); r.q.pelvis.copy(rq);
  chestQ(rq, p[8], p[6], p[7], cq); r.q.chest.copy(cq); r.q.belly.copy(rq).slerp(cq, .5);
  r.pos.belly.copy(pel).add(t5.set(0, .1, 0).applyQuaternion(rq));
  r.pos.chest.copy(r.pos.belly).add(t5.set(0, .12, 0).applyQuaternion(r.q.belly));
  // 머리는 상대를 바라보려 한다
  hq.copy(cq); const look = p[11] * .8 * Math.max(0, Math.min(1, 2 - hq.angleTo(qa.identity()) / 1.3)); hq.slerp(qa.identity(), look);
  hq.multiply(qa.setFromAxisAngle(AY, -p[10] * D)).multiply(qb.setFromAxisAngle(AZ, -p[9] * D)); r.q.head.copy(hq);
  r.pos.head.copy(r.pos.chest).add(t5.set(0, .3, 0).applyQuaternion(cq));
  r.tip.hd.copy(r.pos.head).add(t5.set(.08, .14, 0).applyQuaternion(hq));
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? -1 : 1, h = OFF[s === 'L' ? 'lh' : 'rh'], e = OFF[s === 'L' ? 'le' : 're'], f = OFF[s === 'L' ? 'lf' : 'rf'], lo = s.toLowerCase();
    const sh = new V(0, .2, sg * SK.shZ).applyQuaternion(cq).add(r.pos.chest);
    const tg = new V(p[h], p[h + 1], p[h + 2]).applyQuaternion(rq).add(pel);
    const end = limb(sh, tg, new V(p[e], p[e + 1], p[e + 2]).applyQuaternion(cq), SK.ua, SK.fa, -1, r, 'ua' + s, 'fa' + s);
    r.pos['ha' + s].copy(end); r.q['ha' + s].copy(r.q['fa' + s]);
    r.tip[lo + 'h'].copy(end).add(t5.set(0, -.1, 0).applyQuaternion(r.q['fa' + s])); r.tip[lo + 'e'].copy(r.pos['fa' + s]);
    const hip = new V(0, SK.hipY, sg * SK.hipZ).applyQuaternion(rq).add(pel);
    const bt = new V(p[f], p[f + 1], p[f + 2]), ft = bt.clone().applyQuaternion(rq).add(pel);
    ft.y = Math.max(ft.y, floor) + SK.ank;
    const db = bt.set(p[f], p[f + 1] - SK.hipY, p[f + 2] - sg * SK.hipZ).normalize(), pl = new V(-db.y, db.x, 0), w = 1 - Math.min(1, pl.length() * 1.6);
    pl.x += .5 * w; pl.y += .8 * w; pl.z += sg * .16;
    const an = limb(hip, ft, pl.applyQuaternion(rq), SK.th, SK.sh, 1, r, 'th' + s, 'sh' + s);
    r.pos['ft' + s].copy(an); r.tip[lo + 'k'].copy(r.pos['sh' + s]);
    // 발: 땅에 닿으면 평평하게, 뜨면 정강이를 따라간다
    const g = Math.min(1, Math.max(0, (an.y - floor - SK.ank - .02) / .18)), fq = r.q['ft' + s];
    fq.setFromAxisAngle(AY, -(p[3] * .6 + sg * 12) * D); hq.copy(r.q['sh' + s]).multiply(qa.setFromAxisAngle(AZ, -.45)); fq.slerp(hq, g);
    r.tip[lo + 'f'].copy(an).add(t5.set(.09, -.03, 0).applyQuaternion(fq));
  }
  return r;
}
