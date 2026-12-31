// 사람 골격 풀이: 자세 숫자(anim.js)를 진짜 뼈 30개의 위치와 회전으로 바꾼다.
import { Vector3 as V, Quaternion as Q, Matrix4 as M4 } from '../vendor/three.module.min.js';
import { SK } from './anim.js';
const D = Math.PI / 180, AX = new V(1, 0, 0), AY = new V(0, 1, 0), AZ = new V(0, 0, 1), I = new Q(), cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const m4 = new M4(), vx = new V(), vy = new V(), vz = new V();
function frame(y, z, out) { vy.copy(y).normalize(); vx.crossVectors(vy, z).normalize(); vz.crossVectors(vx, vy); return out.setFromRotationMatrix(m4.makeBasis(vx, vy, vz)); }
const q0 = new Q(), q1 = new Q(), q2 = new Q(), q3 = new Q(), t0 = new V(), t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), t5 = new V(), pel = new V(), rq = new Q(), cq = new Q(), hq = new Q();

const c0 = new Q(), c1 = new V(), c2 = new V(), c3 = new V(), c4 = new V(), c5 = new V(), c6 = new V();

export class Rig {
  constructor(names, joints) {
    this.names = names; const J = this.J = {}; for (const k in joints) J[k] = new V(...joints[k]); this.pos = {}; this.q = {}; this.bp = {}; this.bq = {}; for (const b of names) { this.pos[b] = new V(); this.q[b] = new Q(); this.bp[b] = new V(); this.bq[b] = new Q(); }
    const P = this.P0 = new V(0, J.hipL.y + .04, 0), B = this.bp; B.pelvis.copy(P); B.waist.copy(J.waist); B.ribs.copy(J.ribs); B.chest.copy(J.chest); B.neck.copy(J.neck); B.head.copy(J.head);
    this.off = { waist: J.waist.clone().sub(P), ribs: J.ribs.clone().sub(J.waist), chest: J.chest.clone().sub(J.ribs), neck: J.neck.clone().sub(J.chest), head: J.head.clone().sub(J.neck) }; this.ank = J.ankL.y; this.H0 = this.ank + .86; this.lim = {};
    this.tip = {}; for (const k of ['lh', 'rh', 'lf', 'rf', 'hd', 'lk', 'rk', 'le', 're']) this.tip[k] = new V();
    for (const s of ['L', 'R']) {
      const g = s === 'L' ? -1 : 1, L = this.lim[s] = {}, sh = J['sh' + s], el = J['el' + s], wr = J['wr' + s], hip = J['hip' + s], kn = J['knee' + s], an = J['ank' + s];
      for (const [r, m, e, A, sg, rest] of [[sh, el, wr, ['ua', 'ub', 'fa', 'fb', 'ha'], -1, new V(-1, -.2, 0)], [hip, kn, an, ['th', 'tk', 'sh', 'sk'], 1, new V(1, 0, 0)]]) {
        const dir = e.clone().sub(r).normalize(), pole = m.clone().sub(r); pole.addScaledVector(dir, -pole.dot(dir)); if (pole.length() < .012 || A[0] === 'th') pole.copy(rest).addScaledVector(dir, -rest.dot(dir)); pole.normalize(); const z = new V().crossVectors(pole, dir.clone().negate()).multiplyScalar(sg);
        for (const b of A.slice(0, 2)) { this.bp[b + s].copy(r); frame(r.clone().sub(m), z, this.bq[b + s]); } for (const b of A.slice(2, 4)) { this.bp[b + s].copy(m); frame(m.clone().sub(e), z, this.bq[b + s]); }
        if (A[4]) { this.bp['ha' + s].copy(e); this.bq['ha' + s].copy(this.bq['fa' + s]); L.arm = { l1: r.distanceTo(m), l2: m.distanceTo(e), off: r.clone().sub(J.chest), dir: m.clone().sub(r).normalize() }; const th = J['th' + s].clone().sub(J['kn' + s]).add(J['kn' + s].clone().sub(wr).multiplyScalar(.2)).applyQuaternion(this.bq['fa' + s].clone().invert()); L.psi = Math.atan2(th.z, th.x); const f = pole.clone().negate().applyQuaternion(this.bq['fa' + s].clone().invert()); L.flex = Math.atan2(f.z, f.x); const pr = new V().crossVectors(f, new V(0, -1, 0)).multiplyScalar(g); let d = Math.atan2(pr.z, pr.x) - L.flex; L.pr = Math.sign(Math.atan2(Math.sin(d), Math.cos(d))); }
        else L.leg = { l1: r.distanceTo(m), l2: m.distanceTo(e), off: r.clone().sub(P), dir: m.clone().sub(r).normalize() };
      }
      this.bp['cl' + s].copy(J['cla' + s]); L.cla = J['cla' + s].clone().sub(J.chest); L.clv = sh.clone().sub(J['cla' + s]).normalize(); const toe = J['toe' + s].clone().sub(an), yaw = Math.atan2(-toe.z, toe.x); this.bp['ft' + s].copy(an); this.bq['ft' + s].setFromAxisAngle(AY, yaw); this.bp['to' + s].copy(J['toe' + s]); this.bq['to' + s].setFromAxisAngle(AY, yaw); L.toe = toe.clone().applyAxisAngle(AY, -yaw); L.hand = J['kn' + s].distanceTo(wr);
    }
  }
  limb(root, tgt, pole, L, sg, s, A) {
    const d = t1.subVectors(tgt, root), full = L.l1 + L.l2; let len = d.length() || 1e-4; const dir = t2.copy(d).divideScalar(len), want = len / full; len = cl(len, Math.abs(L.l1 - L.l2) + .07, full - .003); const pp = t3.copy(pole).addScaledVector(dir, -pole.dot(dir)); if (pp.lengthSq() < 1e-6) pp.set(0, 1, 0).addScaledVector(dir, -dir.y); pp.normalize();
    const a = (L.l1 * L.l1 - L.l2 * L.l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, L.l1 * L.l1 - a * a)), mid = this.mid = (this.mid || new V()).copy(root).addScaledVector(dir, a).addScaledVector(pp, h), end = this.end = (this.end || new V()).copy(root).addScaledVector(dir, len), z = t4.crossVectors(pp, t5.copy(dir).negate()).multiplyScalar(sg);
    const [A1, A2, B1, B2] = A.map(b => b + s); this.pos[A1].copy(root); this.pos[A2].copy(root); this.pos[B1].copy(mid); this.pos[B2].copy(mid); frame(t5.subVectors(root, mid), z, this.q[A2]); frame(t5.subVectors(mid, end), z, this.q[B1]); return want;
  }
  // 팔꿈치가 가슴을 뚫고 들어가면, 어깨와 손을 잇는 축을 따라 몸 바깥으로 돌려 뺀다
  clear(root, tgt, pole, L, cq, g) {
    const dir = c1.subVectors(tgt, root), full = L.l1 + L.l2, len = cl(dir.length() || 1e-4, Math.abs(L.l1 - L.l2) + .07, full - .003); dir.normalize(); const pp = c2.copy(pole).addScaledVector(dir, -pole.dot(dir)); if (pp.lengthSq() < 1e-6) return pole; pp.normalize();
    const a = (L.l1 * L.l1 - L.l2 * L.l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, L.l1 * L.l1 - a * a)), iq = c0.copy(cq).invert(), S = c3.subVectors(root, this.pos.chest).applyQuaternion(iq), D0 = c4.copy(dir).applyQuaternion(iq), P0 = c5.copy(pp).applyQuaternion(iq), N = c6.crossVectors(D0, P0), sg = N.z * g - N.y * .7 > 0 ? 1 : -1;
    const out = t => { const c = Math.cos(t) * h, s = Math.sin(t) * h * sg, x = D0.x * a + P0.x * c + N.x * s, z = D0.z * a + P0.z * c + N.z * s; let m = 9; for (const k of [.55, 1]) { const X = (S.x + x * k - .02) / (.125 + .035 * k), Z = (S.z + z * k) * g / (.155 + .03 * k); m = Math.min(m, Z > 0 || k < 1 ? X * X + Z * Z : X * X); } return m; };
    if (out(0) >= 1) return pole; let lo = 0, hi = -1; for (let t = .16; t < 2.6; t += .16) if (out(t) >= 1) { hi = t; break; } else lo = t; if (hi < 0) { let b = -1; for (let t = 0; t < 2.6; t += .16) { const q = out(t); if (q > b) { b = q; hi = t; } } lo = hi; } for (let i = 0; i < 5 && hi > lo; i++) { const m = (lo + hi) / 2; if (out(m) >= 1) hi = m; else lo = m; }
    return pole.copy(pp).applyAxisAngle(dir, hi * sg);
  }
  swing(b, base, dirBind, a, b2, k) { // 비틀림 없는 회전과 섞어 어깨, 고관절이 꼬이지 않게
    t5.subVectors(b, a).normalize().applyQuaternion(q3.copy(base).invert()); q0.setFromUnitVectors(dirBind, t5); this.q[b2].copy(base).multiply(q0).multiply(this.bq[b2]); this.q[b2].slerp(this.q[k[0]], k[1]);
  }
  solve(p, floor = 0, o = {}) {
    const R = this.q, X = this.pos; X.pelvis.set(p[0], this.H0 + p[1], p[2]); pel.set(p[0], SK.H0 + p[1], p[2]); rq.setFromAxisAngle(AY, -p[3] * D).multiply(q0.setFromAxisAngle(AZ, -p[4] * D)).multiply(q1.setFromAxisAngle(AX, p[5] * D)); R.pelvis.copy(rq);
    cq.copy(rq).multiply(q0.setFromAxisAngle(AY, -p[8] * D)).multiply(q1.setFromAxisAngle(AZ, -p[6] * D)).multiply(q2.setFromAxisAngle(AX, p[7] * D)); R.chest.copy(cq); R.waist.copy(rq).slerp(cq, .34); R.ribs.copy(rq).slerp(cq, .7); const O = this.off, add = (b, a, q, v) => X[b].copy(v).applyQuaternion(q).add(X[a]); add('waist', 'pelvis', rq, O.waist); add('ribs', 'waist', R.waist, O.ribs); add('chest', 'ribs', R.ribs, O.chest);
    hq.copy(cq); const look = p[11] * .8 * cl(2 - hq.angleTo(I) / 1.3); hq.slerp(I, look); hq.multiply(q0.setFromAxisAngle(AY, -p[10] * D)).multiply(q1.setFromAxisAngle(AZ, -p[9] * D)); const an = cq.angleTo(hq); if (an > 1.25) { q2.copy(cq).slerp(hq, 1.25 / an); hq.copy(q2); } R.head.copy(hq); R.neck.copy(cq).slerp(hq, .5); add('neck', 'chest', cq, O.neck); add('head', 'neck', R.neck, O.head); this.tip.hd.set(.06, .1, 0).applyQuaternion(hq).add(X.head);
    for (const s of ['L', 'R']) {
      const g = s === 'L' ? -1 : 1, l = s === 'L', h = l ? 12 : 15, f = l ? 18 : 21, e = l ? 24 : 27, L = this.lim[s], lo = l ? 'l' : 'r';
      // 팔: 뻗을수록 어깨가 따라 나간다
      const sh = this.sh = (this.sh || new V()).copy(L.arm.off).applyQuaternion(cq).add(X.chest), tg = this.tg = (this.tg || new V()).set(p[h], p[h + 1] + .015, p[h + 2]).applyQuaternion(rq).add(X.pelvis), d = t0.subVectors(tg, sh), r = d.length() / (L.arm.l1 + L.arm.l2); d.normalize(); const ld = t1.copy(d).applyQuaternion(q0.copy(cq).invert()), k = ss(.62, 1.12, r) * .062; ld.multiplyScalar(k); ld.y += .05 * cl(t2.copy(d).applyQuaternion(q0).y) + .0; ld.z -= g * .01 * ss(.8, 1.1, r); sh.add(ld.applyQuaternion(cq)); X['cl' + s].copy(L.cla).applyQuaternion(cq).add(X.chest);
      t5.subVectors(sh, X['cl' + s]).normalize().applyQuaternion(q0.copy(cq).invert()); R['cl' + s].copy(cq).multiply(q1.setFromUnitVectors(L.clv, t5));
      const w = this.limb(sh, tg, this.clear(sh, tg, t0.set(p[e], p[e + 1], p[e + 2]).applyQuaternion(cq), L.arm, cq, g), L.arm, -1, s, ['ua', 'ub', 'fa', 'fb']); this.swing(X['fa' + s], cq, L.arm.dir, sh, 'ua' + s, ['ub' + s, .4]);
      const hv = o['h' + lo], ext = hv && hv.tw !== undefined ? hv.tw : ss(.84, 1, w) * 82, a = L.psi - (L.flex + L.pr * ext * D); let tw = Math.atan2(Math.sin(a), Math.cos(a)); const fa = R['fa' + s]; R['fb' + s].copy(fa).multiply(q0.setFromAxisAngle(AY, tw * .55)); const ha = R['ha' + s].copy(fa).multiply(q0.setFromAxisAngle(AY, tw)); X['ha' + s].copy(this.end);
      if (hv && hv.bend) { const c = Math.cos(-L.psi), sn = Math.sin(-L.psi); ha.multiply(q0.setFromAxisAngle(t5.set(c, 0, -sn), hv.bend * D * g)); }
      this.tip[lo + 'h'].set(0, -L.hand, 0).applyQuaternion(ha).add(this.end); this.tip[lo + 'e'].copy(X['fa' + s]);
      // 다리
      const hip = this.hp = (this.hp || new V()).copy(L.leg.off).applyQuaternion(rq).add(X.pelvis), ft = this.ft = (this.ft || new V()).set(p[f], p[f + 1], p[f + 2]).applyQuaternion(rq).add(pel); const fy = Math.max(ft.y, floor); ft.y = fy + this.ank; const px = p[f], py = p[f + 1] - SK.hipY, pz = p[f + 2] - g * SK.hipZ, n = Math.hypot(px, py, pz) || 1, bx = px / n, by = py / n; let lx = -by, ly = bx, ww = 1 - Math.min(1, Math.hypot(lx, ly) * 1.6); lx += .5 * ww; ly += .8 * ww; const kn = o['k' + lo]; t0.set(lx, ly, g * .16); if (kn) t0.set(...kn); if (o.lift === undefined && fy - floor < .02) { const c = Math.hypot(hip.x - ft.x, hip.z - ft.z); }
      this.limb(hip, ft, t0.applyQuaternion(rq), L.leg, 1, s, ['th', 'tk', 'sh', 'sk']); const sk = R['sk' + s].copy(R['sh' + s]); this.swing(X['sh' + s], rq, L.leg.dir, hip, 'th' + s, ['tk' + s, .45]); const an = X['ft' + s].copy(this.end); this.tip[lo + 'k'].copy(X['sh' + s]);
      // 발: 땅에서는 뒤꿈치만 들리고, 차는 발은 발등을 편다(또는 뒤꿈치로 찬다)
      const up = an.y - floor - this.ank, air = ss(.12, .24, up), flex = o['f' + lo] ?? -48, yaw = p[3] * .62 + g * 13 + (o['y' + lo] || 0), F = R['ft' + s], heel = Math.asin(cl(up / .17, 0, .86)); F.setFromAxisAngle(AY, -yaw * D).multiply(q0.setFromAxisAngle(AZ, -heel)); q1.copy(sk).multiply(q0.setFromAxisAngle(AZ, flex * D)); F.slerp(q1, air); X['to' + s].copy(L.toe).applyQuaternion(F).add(an); R['to' + s].copy(F).multiply(q0.setFromAxisAngle(AZ, heel * (1 - air) + air * (flex > 0 ? .5 : -.1)));
      this.tip[lo + 'f'].set(flex > 0 && air > .5 ? -.02 : .13, -.05, 0).applyQuaternion(F).add(an);
    }
    return this;
  }
}
