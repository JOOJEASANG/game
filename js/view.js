// 전투 상태를 보고 캐릭터의 자세를 고르고 화면에 옮긴다.
import * as T from '../vendor/three.module.min.js';
import { N, compile, lerpPose, sample, spline, Flow, footWorld, setFoot } from './anim.js';
import { clipFor, poseFor, winFor, throwFor, FEEL } from './clips.js';
import { buildHuman } from './human.js';
import { WEAR } from './wear.js';
const V = T.Vector3, F = 18, ss = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const BLEND = { hit: 4, bstun: 4, air: 5, move: 1, splat: 4, down: 8, parry: 4, script: 1, step: 7, dash: 6, bdash: 6, jump: 5, land: 5, guard: 6, idle: 13, walk: 10, crouch: 8 };
const PLANT = new Set(['idle', 'walk', 'run', 'dash', 'bdash', 'step', 'crouch', 'guard', 'bstun', 'move', 'hit', 'parry', 'land', 'win', 'burst']), fw = new V();

export class FighterView {
  constructor(c, alt, human) {
    this.c = c; this.st = compile({}, c.stance); this.m = buildHuman(human, WEAR[c.id][alt]); this.rig = this.m.rig; this.op = {}; this.feel = null; this.mouth = 0; this.flow = new Flow(); this.cur = this.flow.s; this.root = { x: 0, z: 0, vx: 0, vz: 0, px: 0, pz: 0 }; this.foot = [0, 1].map(() => ({ on: 0, x: 0, z: 0, ox: 0, oz: 0, ax: 0, az: 0, t: 1 })); this.from = Float32Array.from(this.st); this.out = new Float32Array(N); this.anim = -1; this.bt = 9; this.head = 0; this.walk = 0; this.cork = 0;
    this.pos = new V(); this.prev = new V(); this.tips = {}; for (const k in this.rig.tip) this.tips[k] = new V(); this.back = new V(); this.time = Math.random() * 9; this.flash = 0; this.group = new T.Group(); this.group.add(this.m.root); this.lastState = '';
  }
  idle(o, k) { // 무술마다 다른 기본 움직임
    const st = this.st; o.set(st); const id = this.c.idle;
    if (id === 'ginga') { const a = k * 4.1, u = Math.sin(a), A = this.P('gM'), B = this.P(u > 0 ? 'gA' : 'gB'), q = Math.abs(u) ** .75; lerpPose(A, B, q, o); return; }
    if (id === 'hop' || id === 'box') { const w = id === 'box' ? 8.2 : 7.4, s = Math.abs(Math.sin(k * w * .5)), h = id === 'box' ? .022 : .04; this.bob(o, s * h - .02, Math.sin(k * w * .25) * .035); o[F + 1] += Math.max(0, s - .35) * h * 1.1; o[F + 4] += Math.max(0, s - .25) * h * 1.3; o[7] += Math.sin(k * w * .25) * (id === 'box' ? 5 : 2); o[3] += Math.sin(k * w * .25 + 1) * 4; o[13] += Math.sin(k * w * .5) * .016; o[16] += Math.cos(k * w * .5) * .016; return; }
    if (id === 'ram') { const a = k * 4.4, u = Math.max(0, Math.sin(a)); this.bob(o, Math.sin(a * 2) * .008 - .008, Math.sin(a) * -.035); o[F + 1] += u * u * .1; o[13] += Math.sin(a * 2) * .02; o[16] -= Math.sin(a * 2) * .02; return; }
    if (id === 'flow') { const a = k * 1.7; this.bob(o, Math.sin(a) * .018 - .012, Math.cos(a) * .03); o[12] += Math.cos(a) * .06; o[13] += Math.sin(a) * .07; o[15] -= Math.cos(a) * .05; o[16] -= Math.sin(a) * .06; o[3] += Math.sin(a) * 6; return; }
    if (id === 'pum') { // 품밟기: 굼실거리며 세모꼴로 발을 옮긴다
      const a = k * 3.3, u = Math.sin(a), w = Math.sin(a * 2), l = Math.max(0, Math.sin(a + 1.2)), m = Math.max(0, -Math.sin(a + 1.2)); this.bob(o, -.045 + Math.abs(u) * .07, u * .07); o[F] += u * .12; o[F + 1] += l * l * .07; o[F + 3] -= u * .12; o[F + 4] += m * m * .07; o[3] += u * 16; o[7] += u * 9; o[8] -= u * 14; o[12] += u * .1; o[13] += .12 * w; o[14] -= .1 * u; o[15] -= u * .1; o[16] -= .12 * w; o[17] += .1 * u; return; }
    const a = k * 2.5; this.bob(o, Math.sin(a * 2) * .012 - .01, Math.sin(a) * .03); o[7] += Math.sin(a) * 5; o[6] += Math.sin(a * 2) * 2; o[12] += Math.sin(a) * .05; o[15] -= Math.sin(a) * .05; o[13] += Math.cos(a) * .04; o[16] -= Math.cos(a) * .04;
  }
  reset(head) { this.anim = -1; this.p1 = null; this.head = head; this.cork = 0; this.from.set(this.st); this.flow.fresh = 1; this.flow0 = 0; this.flash = 0; this.m.reset(); }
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
      case 'land': o.set(P('squat')); break; case 'face': o.set(P('face')); break;
      case 'move': { const m = f.move, [s, a, r] = m.f, ph = t < s ? t / s : t < s + a ? 1 + (t - s) / a : 2 + Math.min(1, (t - s - a) / r); sample(clipFor(m.c, this.c.stance), ph, this.from, m.cr ? P('crouch') : f.y > .02 ? P('jumpD') : st, 3, o); return true; }
      case 'hit': { const h = P(f.react), e = f.react === 'crum' ? .75 : .45; lerpPose(h, st, ss((t / f.dur - e) / (1 - e)), o); if (f.react === 'stag') { o[7] += Math.sin(t * .3) * 6; } break; }
      case 'splat': lerpPose(P('splat'), P('splat2'), ss((t - 18) / 20), o); break;
      case 'air': { if (f.react === 'slamdn') o.set(P('slam')); else { const v = f.vy; spline([{ t: 0, p: P('air0') }, { t: 1, p: P('air1') }, { t: 2, p: P('air2') }], v > .02 ? cl(1 - (v - .02) / .14) : 1 + cl(-v / .14), o); const u = cl((f.v0 - v) / (2 * f.v0)); if (f.flip) o[4] = -40 - 410 * ss(u * 1.04); else if (f.spin) { this.ck = 360 * (1 - (1 - u) ** 1.6); o[7] += Math.sin(u * 6.28) * 14; } } o[1] = -.79 + .55 * cl(f.y / .9); break; }
      case 'down': o.set(P('down')); if (t < 5) o[1] += .05 * Math.sin(t / 5 * Math.PI); break;
      case 'getup': { const u = t / f.dur; spline([{ t: 0, p: P('down') }, { t: .48, p: P('rise1') }, { t: .74, p: P('squat') }, { t: 1, p: st }], u, o); if (f.roll) this.stride(o, t * .3, .06, .04); break; }
      case 'tech': { const u = cl(t / 20); lerpPose(P('down'), P('squat'), ss(u * 1.6), o); o[5] += (1 - u) * 180 * f.side; o[1] = Math.max(o[1], -.62); break; }
      case 'burst': if (t < 5) o.set(P('charge')); else { lerpPose(winFor('roar', this.c.stance)[0], st, ss((t - 20) / 14), o); } break;
      case 'win': { const w = winFor(this.c.win, this.c.stance), n = w.length; if (n === 1) o.set(w[0]); else { const q = this.c.win === 'bow' ? Math.sin(cl((t - 20) / 50) * Math.PI) : this.c.win === 'roar' ? cl(t / 40) : .5 + .5 * Math.sin(t * .11); lerpPose(w[0], w[1], ss(q), o); } this.bob(o, Math.sin(k * 3) * .006); break; }
      case 'script':
        if (f.role === 'a' || f.role === 'v') { const K = throwFor(f.sname, this.c.stance, f.role); const z = K[K.length - 1]; if (f.role === 'a') { const e = Float32Array.from(st); for (const j of [3, 4, 5]) e[j] += 360 * Math.round((z.p[j] - st[j]) / 360); spline([...K, { t: z.t + 16, p: e }], t, o); } else spline(K, t, o); }
        else if (f.role === 'ua' && f.sc) { const [s, a, r] = f.sc.f, q = Math.max(0, f.scT - 1 + this.al), ph = q < s ? q / s : q < s + a ? 1 + (q - s) / a : 2 + Math.min(1, (q - s - a) / r); sample(clipFor(f.sc.c, this.c.stance), ph, this.from, st, 3, o); return true; }
        else { o.set(P(f.sv || 'stag')); if (/air|slam/.test(f.sv || '')) o[1] = -.79 + .55 * cl(f.y / .9); }
        break;
      default: this.idle(o, k);
    }
    return false;
  }
  update(f, al, dt, sim) {
    const o = this.out, slow = sim.tempo ?? sim.slow; this.al = al; this.time += dt; const stop = sim.hitstop > 0 || sim.freeze > 0, t = Math.max(0, f.t - 1 + (stop ? 1 : al));
    const px = this.prev.x, pz = this.prev.z; if (!this.p1 || this.tk !== sim.tick) { this.p0 = this.p1 || { x: f.x, y: f.y, z: f.z }; this.p1 = { x: f.x, y: f.y, z: f.z }; this.tk = sim.tick; }
    const a = stop ? 1 : al, A = this.p0, B = this.p1, far = Math.hypot(A.x - B.x, A.z - B.z) > .7, x = far ? B.x : A.x + (B.x - A.x) * a, y = A.y + (B.y - A.y) * a, z = far ? B.z : A.z + (B.z - A.z) * a;
    const mv = (x - px) * f.fx + (z - pz) * f.fz; if (Math.abs(mv) < .3) this.walk += mv; this.prev.set(x, y, z);
    // 방향이 갑자기 바뀌면 몸의 방향은 유지한 채 자세로 풀어준다
    const hd = Math.atan2(-f.fz, f.fx); let dh = hd - this.head; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    if (this.anim !== f.anim) { this.from.set(this.flow.fresh ? this.st : this.cur); this.anim = f.anim; this.bt = 0; if (/hit|air|splat|script/.test(f.state) && f.role !== 'a' && f.role !== 'ua') { const v = this.flow.v, q = Math.random() - .5; v[6] -= 210; v[8] += q * 420; v[7] += q * 260; v[9] -= 420; v[10] += q * 700; } this.bd = BLEND[f.state] || 8; }
    if (Math.abs(dh) > .6 && !(f.state === 'script' && f.sname === 'swing')) { for (const p of [this.from, this.cur, this.flow.p]) { const c = Math.cos(dh), s = Math.sin(dh), qx = p[0], qz = p[2]; p[3] += dh * 180 / Math.PI; p[0] = qx * c - qz * s; p[2] = qz * c + qx * s; } this.head = hd; this.bt = Math.min(this.bt, 0); } else this.head += dh * (f.state === 'script' || f.state === 'move' ? 1 : Math.min(1, dt * 14));
    for (const j of [3, 4, 5]) { const w = Math.round((this.from[j] - this.st[j]) / 360) * 360; if (w && this.bt === 0) { this.from[j] -= w; this.flow.shift(j, -w); } }
    this.ck = null; const own = this.pose(f, t, o); if (this.ck !== null) this.cork = this.ck; else if (this.cork) { if (this.cork > 180) this.cork -= 360; this.cork *= Math.exp(-dt * 16); if (Math.abs(this.cork) < 1) this.cork = 0; } if (!stop) this.bt += dt * 60 * slow;
    if (!own && this.bt < this.bd) { const u = ss(this.bt / this.bd), fr = this.from; for (const j of [3, 4, 5]) { const d = o[j] - fr[j]; if (Math.abs(d) > 200) o[j] -= 360 * Math.round(d / 360); } lerpPose(fr, o, u, o); }
    if (f.state === 'move' && f.y < .3) { const q = sim.f[1 - f.i]; if (q && q.y < .5 && q.state !== 'down') { const far = (q.x - f.x) * f.fx + (q.z - f.z) * f.fz, mx = Math.max(.04, far - .52 * (this.c.scale + q.c.scale) * .5 - .1) / this.c.scale; if (far > 0 && o[0] > mx) o[0] = mx + (o[0] - mx) * .15; } } // 몸이 상대를 뚫고 나가지 않게
    const act = f.state === 'move' || f.state === 'script', fd = dt * (stop ? .3 : slow); o.set(this.flow.step(o, fd, act ? 1.7 : /hit|air|splat|bstun/.test(f.state) ? 1.35 : 1, dt)); const [rx, rz] = this.glide(x, z, far, fd);
    this.plant(o, rx, rz, fd, y < .02 && PLANT.has(f.state) && !far, f.state === 'move' ? .2 : .15); if (this.cork) twirl(o, this.cork); this.rig.solve(o, -y / this.c.scale, this.limbs(f, sim));
    const r = this.m.root, sh = stop && sim.hitstop > 0 && (f.state === 'hit' || f.state === 'air' || f.state === 'splat' || f.role && f.state === 'script' && f.role !== 'ua' && f.role !== 'a') ? .011 : 0, jt = Math.sin(this.time * 190) * sh; r.position.set(rx + jt * f.fx, y, rz + jt * f.fz); r.rotation.y = this.head; r.scale.setScalar(this.c.scale); this.pos.copy(r.position);
    this.m.apply();
    for (const k in this.rig.tip) this.tips[k].copy(this.rig.tip[k]).applyMatrix4(r.matrixWorld);
    if (dt > 0) this.m.lag(dt * (stop ? .3 : slow)); const yell = f.state === 'move' && f.phase > .7 && f.phase < 2.2 && f.move.d > 12 || /hit|air|splat/.test(f.state) || f.state === 'burst' || f.state === 'script' && f.role !== 'v' ? 1 : f.state === 'win' && this.c.win === 'roar' ? 1 : 0; this.mouth += (yell - this.mouth) * Math.min(1, dt * 18); this.m.shout(this.mouth);
    const u = this.m.uni; this.flash = Math.max(0, this.flash - dt * 7); u.uFlash.value.w = this.flash; u.uTime.value = this.time; u.uRim.value.copy(RC.set(this.rim || '#6a7aa0')).multiplyScalar(.22);
  }
  jolt(e, head, k) { // 맞은 방향으로 머리와 몸통이 튕긴다
    const v = this.flow.v, c = Math.cos(this.head), s = Math.sin(this.head), fx = e.dir.x * c - e.dir.z * s, fz = e.dir.z * c + e.dir.x * s, q = Math.random() - .5; v[6] += fx * (head ? 260 : -340) * k; v[7] += fz * 300 * k + q * 160 * k; v[8] += q * 700 * k; v[9] += fx * (head ? 900 : -500) * k * -1 * (fx < 0 ? -1 : 1); v[10] += q * 1500 * k * (head ? 1 : .3); v[3] += q * 260 * k; v[1] -= .9 * k; }
  glide(x, z, far, dt) { // 몸 전체의 위치도 속도가 이어지게
    const r = this.root; if (far || this.flow0 !== 1) { this.flow0 = 1; r.x = r.px = x; r.z = r.pz = z; r.vx = r.vz = 0; for (const L of this.foot) { L.on = 0; L.ox = L.oz = 0; L.t = 1; } return [x, z]; }
    if (dt > 0) { const n = Math.max(1, Math.ceil(dt * 300)), h = dt / n, w = 40; for (const [k, t] of [['x', x], ['z', z]]) { const p = r['p' + k], d = t - p, tv = d / dt; for (let i = 1; i <= n; i++) { r['v' + k] += (w * w * (p + d * i / n - r[k]) + 2 * w * (tv - r['v' + k])) * h; r[k] += r['v' + k] * h; } r['p' + k] = t; } }
    return [r.x, r.z];
  }
  plant(o, x, z, dt, on, max) { // 디딘 발은 바닥에 붙어 있고, 몸이 멀어지면 한 발씩 옮겨 딛는다
    const c = Math.cos(this.head), s = Math.sin(this.head), S = this.c.scale;
    this.foot.forEach((L, k) => {
      const i = F + k * 3; footWorld(o, i, fw); const lx = fw.x, ly = fw.y, lz = fw.z, nx = x + (c * lx + s * lz) * S, nz = z + (c * lz - s * lx) * S; let up = 0;
      if (!on || ly > .05) { L.on = 0; L.t = 1; const q = Math.exp(-dt * 16); L.ox *= q; L.oz *= q; }
      else if (L.t < 1) { L.t = Math.min(1, L.t + dt / .15); const q = 1 - ss(L.t); L.ox = L.ax * q; L.oz = L.az * q; up = Math.sin(L.t * Math.PI) * .05; if (L.t >= 1) L.on = 0; }
      else { if (!L.on) { L.on = 1; L.x = nx + L.ox; L.z = nz + L.oz; } L.ox = L.x - nx; L.oz = L.z - nz; const d = Math.hypot(L.ox, L.oz); if (d > max * 2) { L.ox *= max * 2 / d; L.oz *= max * 2 / d; } if (d > max && (this.foot[1 - k].t >= 1 || d > max * 1.7)) { L.ax = L.ox; L.az = L.oz; L.t = 0; L.on = 0; } }
      if (L.ox || L.oz || up) setFoot(o, i, lx + (c * L.ox - s * L.oz) / S, ly + up, lz + (s * L.ox + c * L.oz) / S);
    });
  }
  limbs(f) { // 기술마다 발목과 손목 모양: 발등을 펴거나(-) 뒤꿈치로 민다(+)
    const T = this.op, nm = f.state === 'move' ? f.move.c : f.state === 'script' && f.role === 'ua' && f.sc ? f.sc.c : null, g = nm && FEEL[nm]; T.fl = g && g.fl !== undefined ? g.fl : f.state === 'down' || f.state === 'air' ? -30 : -48; T.fr = g && g.fr !== undefined ? g.fr : f.state === 'down' || f.state === 'air' ? -30 : -48; T.kl = g?.kl; T.kr = g?.kr;
    const base = this.c.hands || {}; T.hl = g?.hl || (nm ? undefined : base.l); T.hr = g?.hr || (nm ? undefined : base.r); return T;
  }
  dispose() { this.m.dispose(); }
}
// 몸의 긴 축을 따라 팽이처럼 돌린다
const RC = new T.Color(), te = new T.Euler(), tq = new T.Quaternion(), tw = new T.Quaternion(), UP = new V(0, 1, 0), RD = Math.PI / 180;
function twirl(o, deg) { tq.setFromEuler(te.set(o[5] * RD, -o[3] * RD, -o[4] * RD, 'YZX')).multiply(tw.setFromAxisAngle(UP, deg * RD)); te.setFromQuaternion(tq, 'YZX'); o[3] = -te.y / RD; o[4] = -te.z / RD; o[5] = te.x / RD; }
