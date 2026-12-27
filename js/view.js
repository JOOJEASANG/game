// 전투 상태를 보고 캐릭터의 자세를 고르고 화면에 옮긴다.
import * as T from '../vendor/three.module.min.js';
import { BONES, N, compile, lerpPose, sample, solve, makeRig, SK } from './anim.js';
import { clipFor, poseFor, winFor, throwFor } from './clips.js';
import { buildCharacter } from './model.js';
const V = T.Vector3, F = 18, ss = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const BLEND = { hit: 3, bstun: 3, air: 4, move: 1, splat: 3, down: 6, parry: 4, script: 1, step: 5, dash: 4, bdash: 4, jump: 4, land: 3, guard: 4 };

export class FighterView {
  constructor(c, alt) {
    this.c = c; this.st = compile({}, c.stance); this.m = buildCharacter(c, alt); this.rig = makeRig(); this.cur = Float32Array.from(this.st); this.from = Float32Array.from(this.st); this.out = new Float32Array(N); this.anim = -1; this.bt = 9; this.head = 0; this.walk = 0;
    this.pos = new V(); this.prev = new V(); this.tips = {}; for (const k in this.rig.tip) this.tips[k] = new V(); this.back = new V(); this.time = Math.random() * 9; this.flash = 0; this.group = new T.Group(); this.group.add(this.m.root, this.m.free); this.lastState = '';
  }
  P(n) { return poseFor(n, this.c.stance); }
  bob(o, dy, dx = 0) { o[1] += dy; o[F + 1] -= dy; o[F + 4] -= dy; if (dx) { const y = o[3] * Math.PI / 180; o[0] += dx; for (const i of [F, F + 3]) { o[i] -= dx * Math.cos(y); o[i + 2] += dx * Math.sin(y); } } }
  stride(o, ph, amp, lift, lat) { // 발 구르기
    const y = o[3] * Math.PI / 180, cx = lat ? Math.sin(y) : Math.cos(y), cz = lat ? Math.cos(y) : -Math.sin(y);
    for (const [i, s] of [[F, 0], [F + 3, Math.PI]]) { const a = Math.sin(ph + s) * amp, u = Math.max(0, Math.cos(ph + s)) * lift; o[i] += cx * a; o[i + 1] += u; o[i + 2] += cz * a; }
  }
  pose(f, t, o) { // 상태 -> 자세
    const st = this.st, P = n => this.P(n), k = this.time;
    switch (f.state) {
      case 'walk': o.set(st); this.stride(o, this.walk * 7.5, .13, .07); this.bob(o, Math.abs(Math.sin(this.walk * 7.5)) * .015 - .015); break;
      case 'run': o.set(P('dash')); this.stride(o, this.walk * 5.2, .34, .2); this.bob(o, Math.abs(Math.sin(this.walk * 5.2)) * .06 - .02); break;
      case 'dash': o.set(P('dash')); this.stride(o, this.walk * 6, .22, .12); break;
      case 'bdash': o.set(P('back')); this.bob(o, Math.sin(cl(t / 14) * Math.PI) * .09); this.stride(o, -t * .35, .14, .06); break;
      case 'step': o.set(st); this.bob(o, -.05 + Math.sin(cl(t / 16) * Math.PI) * .05); this.stride(o, t * .4 * f.side, .15, .08, 1); o[7] += Math.sin(cl(t / 16) * Math.PI) * 10 * f.side; break;
      case 'crouch': o.set(P('crouch')); this.bob(o, Math.sin(k * 4) * .006); break;
      case 'guard': o.set(P(f.low ? 'blockL' : 'block')); break;
      case 'bstun': lerpPose(P(f.low ? 'blockLHit' : 'blockHit'), P(f.low ? 'blockL' : 'block'), ss(t / f.dur), o); break;
      case 'parry': lerpPose(P('parry'), st, ss((t - 8) / 12), o); break;
      case 'jump': if (t < 5 && f.y < .02) o.set(P('squat')); else lerpPose(P('jumpU'), P('jumpD'), ss(.5 - f.vy * 5), o); break;
      case 'land': o.set(P('squat')); break;
      case 'move': { const m = f.move, [s, a, r] = m.f, ph = t < s ? t / s : t < s + a ? 1 + (t - s) / a : 2 + Math.min(1, (t - s - a) / r); sample(clipFor(m.c, this.c.stance), ph, this.from, m.cr ? P('crouch') : f.y > .02 ? P('jumpD') : st, 3, o); return true; }
      case 'hit': { const h = P(f.react), e = f.react === 'crum' ? .75 : .45; lerpPose(h, st, ss((t / f.dur - e) / (1 - e)), o); if (f.react === 'stag') { o[7] += Math.sin(t * .3) * 6; } break; }
      case 'splat': lerpPose(P('splat'), P('splat2'), ss((t - 18) / 20), o); break;
      case 'air': { if (f.react === 'slamdn') o.set(P('slam')); else { const v = f.vy; lerpPose(v > .02 ? P('air0') : P('air1'), v > .02 ? P('air1') : P('air2'), v > .02 ? ss(1 - (v - .02) / .14) : ss(-v / .14), o); if (f.spin) o[5] += Math.max(0, f.y) > .05 ? t * 17 : 0; } o[1] = -.79 + .55 * cl(f.y / .9); break; }
      case 'down': o.set(P('down')); if (t < 5) o[1] += .05 * Math.sin(t / 5 * Math.PI); break;
      case 'getup': { const u = t / f.dur; if (u < .5) lerpPose(P('down'), P('rise1'), ss(u * 2), o); else if (u < .75) lerpPose(P('rise1'), P('squat'), ss(u * 4 - 2), o); else lerpPose(P('squat'), st, ss(u * 4 - 3), o); if (f.roll) this.stride(o, t * .3, .06, .04); break; }
      case 'tech': { const u = cl(t / 20); lerpPose(P('down'), P('squat'), ss(u * 1.6), o); o[5] += (1 - u) * 180 * f.side; o[1] = Math.max(o[1], -.62); break; }
      case 'burst': if (t < 5) o.set(P('charge')); else { lerpPose(winFor('roar', this.c.stance)[0], st, ss((t - 20) / 14), o); } break;
      case 'win': { const w = winFor(this.c.win, this.c.stance), n = w.length; if (n === 1) o.set(w[0]); else { const q = this.c.win === 'bow' ? Math.sin(cl((t - 20) / 50) * Math.PI) : this.c.win === 'roar' ? cl(t / 40) : .5 + .5 * Math.sin(t * .11); lerpPose(w[0], w[1], ss(q), o); } this.bob(o, Math.sin(k * 3) * .006); break; }
      case 'script':
        if (f.role === 'a' || f.role === 'v') { const K = throwFor(f.sname, this.c.stance, f.role); let i = 0; while (i < K.length - 1 && K[i + 1].t <= t) i++; const a = K[i], b = K[Math.min(i + 1, K.length - 1)], end = f.role === 'a' && i === K.length - 1; if (end) { lerpPose(a.p, st, ss((t - a.t) / 14), o); for (const j of [3, 4, 5]) o[j] = a.p[j] + ((st[j] + 360 * Math.round((a.p[j] - st[j]) / 360)) - a.p[j]) * ss((t - a.t) / 14); } else lerpPose(a.p, b.p, b.t > a.t ? ss((t - a.t) / (b.t - a.t)) : 0, o); }
        else if (f.role === 'ua' && f.sc) { const [s, a, r] = f.sc.f, q = Math.max(0, f.scT - 1 + this.al), ph = q < s ? q / s : q < s + a ? 1 + (q - s) / a : 2 + Math.min(1, (q - s - a) / r); sample(clipFor(f.sc.c, this.c.stance), ph, this.from, st, 3, o); return true; }
        else { o.set(P(f.sv || 'stag')); if (/air|slam/.test(f.sv || '')) o[1] = -.79 + .55 * cl(f.y / .9); }
        break;
      default: o.set(st); this.bob(o, Math.sin(k * 5.2) * .013 - .008, Math.sin(k * 2.6) * .012); o[13] += Math.sin(k * 5.2 + 1) * .012; o[16] += Math.sin(k * 5.2) * .012;
    }
    return false;
  }
  update(f, al, dt, sim) {
    const o = this.out; this.al = al; this.time += dt; const stop = sim.hitstop > 0 || sim.freeze > 0, t = Math.max(0, f.t - 1 + (stop ? 1 : al));
    const px = this.prev.x, pz = this.prev.z; if (this.tk !== sim.tick) { this.p0 = this.p1 || { x: f.x, y: f.y, z: f.z }; this.p1 = { x: f.x, y: f.y, z: f.z }; this.tk = sim.tick; }
    const a = stop ? 1 : al, A = this.p0, B = this.p1, far = Math.hypot(A.x - B.x, A.z - B.z) > .7, x = far ? B.x : A.x + (B.x - A.x) * a, y = A.y + (B.y - A.y) * a, z = far ? B.z : A.z + (B.z - A.z) * a;
    const mv = (x - px) * f.fx + (z - pz) * f.fz; if (Math.abs(mv) < .3) this.walk += mv; this.prev.set(x, y, z);
    // 방향이 갑자기 바뀌면 몸의 방향은 유지한 채 자세로 풀어준다
    const hd = Math.atan2(-f.fz, f.fx); let dh = hd - this.head; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    if (this.anim !== f.anim) { this.from.set(this.cur); this.anim = f.anim; this.bt = 0; this.bd = BLEND[f.state] || 8; }
    if (Math.abs(dh) > .6 && !(f.state === 'script' && f.sname === 'swing')) { for (const p of [this.from, this.cur]) { const c = Math.cos(dh), s = Math.sin(dh), qx = p[0], qz = p[2]; p[3] += dh * 180 / Math.PI; p[0] = qx * c - qz * s; p[2] = qz * c + qx * s; } this.head = hd; this.bt = Math.min(this.bt, 0); } else this.head += dh * (f.state === 'script' || f.state === 'move' ? 1 : Math.min(1, dt * 14));
    for (const j of [3, 4, 5]) { const w = Math.round((this.from[j] - this.st[j]) / 360) * 360; if (w && this.bt === 0) this.from[j] -= w; }
    const own = this.pose(f, t, o); if (!stop) this.bt += dt * 60 * sim.slow;
    if (!own && this.bt < this.bd) { const u = ss(this.bt / this.bd), fr = this.from; for (const j of [3, 4, 5]) { const d = o[j] - fr[j]; if (Math.abs(d) > 200) o[j] -= 360 * Math.round(d / 360); } lerpPose(fr, o, u, o); }
    this.cur.set(o); solve(o, this.rig, -y / this.c.scale);
    const r = this.m.root, sh = stop && sim.hitstop > 0 && (f.state === 'hit' || f.state === 'air' || f.state === 'splat' || f.role && f.state === 'script' && f.role !== 'ua' && f.role !== 'a') ? .028 : 0; r.position.set(x + (Math.random() - .5) * sh * 2, y, z + (Math.random() - .5) * sh * 2); r.rotation.y = this.head; r.scale.setScalar(this.c.scale); this.pos.copy(r.position);
    BONES.forEach((b, i) => { this.m.bones[i].position.copy(this.rig.pos[b]); this.m.bones[i].quaternion.copy(this.rig.q[b]); }); r.updateMatrixWorld(true);
    for (const k in this.rig.tip) this.tips[k].copy(this.rig.tip[k]).applyMatrix4(r.matrixWorld);
    this.back.set(-f.fx, 0, -f.fz); if (dt > 0) { this.acc = Math.min(.05, (this.acc || 0) + dt * (stop ? .15 : sim.slow)); const go = this.acc >= 1 / 60; for (const rp of this.m.ropes) { const an = tmp.copy(rp.at).applyMatrix4(this.m.bones[rp.bone].matrixWorld); if (go) { let q = this.acc; while (q >= 1 / 60) { rp.step(an, this.back, 0, this.time); q -= 1 / 60; } } else rp.p[0].copy(an); rp.draw(side.set(0, 1, 0).applyQuaternion(this.m.bones[rp.bone].quaternion)); } if (go) this.acc %= 1 / 60; }
    const u = this.m.uni; this.flash = Math.max(0, this.flash - dt * 7); u.uFlash.value.w = this.flash; const rg = f.rage ? .5 + .5 * Math.sin(this.time * 14) : 0; u.uRim.value.setRGB(.22 + rg * 1.1, .26 + rg * .08, .4 - rg * .2);
    if (f.armor && f.state === 'move' && f.phase < 2) { u.uRim.value.setRGB(1, .8, .3); } this.group.visible = !(f.state === 'move' && f.move && f.move.tp && f.t > f.move.f[0] * .38 && f.t < f.move.f[0] * .5);
  }
  dispose() { this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); }
}
const tmp = new V(), side = new V();
