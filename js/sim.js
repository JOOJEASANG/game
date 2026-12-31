// 대전 규칙. 1초에 60번 step() 을 부른다. 화면·소리는 events 를 읽어서 처리한다.
import { solve, makeRig, sample } from './anim.js';
import { clipFor, THROWS, STRIKE } from './clips.js';

export const ARENA = 6.2, GRAV = .009;
const SCALE = [1, 1, .8, .7, .6, .52, .46, .4, .36, .32, .3], rig = makeRig(), tmp = new Float32Array(30);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 기술이 실제로 닿는 거리와 높이는 동작에서 직접 계산한다. 그래서 보이는 대로 맞는다.
const LIMB = ['lh', 'rh', 'lf', 'rf', 'lk', 'rk', 'le', 're', 'hd'];
export function measure(c) {
  for (const id in c.moves) {
    const m = c.moves[id]; if (m.reach) continue;
    const keys = clipFor(m.c, c.stance), st = keys[0].p, [use, add, hy] = STRIKE[m.c] || [LIMB, 0]; let best = -9, bh = 1, bl = 'rh';
    for (let t = 1; t <= 2; t += .125) {
      sample(keys, t, st, null, 3, tmp); solve(tmp, rig, -9);
      for (const l of use) if (rig.tip[l].x > best) { best = rig.tip[l].x; bh = rig.tip[l].y; bl = l; }
    }
    m.reach = m.rg || (best + add) * c.scale + .3; m.hy = (hy ?? bh) * c.scale; m.limb = bl;
  }
}

class Fighter {
  constructor(c, i, alt) { Object.assign(this, { c, i, alt, wins: 0, gauge: 0 }); this.reset(); }
  reset() {
    const s = this.i ? 1 : -1;
    Object.assign(this, { x: s * 1.3, z: 0, y: 0, vx: 0, vy: 0, vz: 0, fx: -s, fz: 0, state: 'idle', t: 0, dur: 0, move: null, hits: 0, hp: this.c.hp, stun: 0, combo: 0, comboDmg: 0, lastCombo: 0, bound: 0, splat: 0, otg: 0,
      buf: null, bufT: 0, dirs: [], parryT: 0, parryCd: 0, guard: 0, low: 0, inv: 0, upT: -1, dnT: -1, armor: 0, react: 'hitH', prev: {}, dx: 0, dy: 0, contact: 0, shake: 0, runT: 0, fwdT: -99, bkT: -99, anim: 0, jumpDir: 0, grabT: 0, sx: 0, sz: 0, landed: 0, flash: 0 });
  }
  set(state, dur = 0) { this.state = state; this.t = 0; this.dur = dur; this.anim++; if (state !== 'move') this.move = null; }
  get free() { return this.state === 'idle' || this.state === 'walk' || this.state === 'crouch' || this.state === 'guard' || this.state === 'run' || (this.state === 'parry' && this.t > 6) || (this.state === 'step' && this.t > 11) || (this.state === 'dash' && this.t > 5); }
  get air() { return this.y > .02 || this.state === 'air'; }
  get phase() { const m = this.move; if (!m) return 0; const [s, a, r] = m.f, t = this.t; return t < s ? t / s : t < s + a ? 1 + (t - s) / a : 2 + Math.min(1, (t - s - a) / r); }
  get rage() { return this.hp > 0 && this.hp < this.c.hp * .25; }
}

export class Sim {
  constructor(a, b, o = {}) {
    measure(a); measure(b);
    this.o = { need: 2, time: 60, train: false, ...o };
    this.f = [new Fighter(a, 0, 0), new Fighter(b, 1, a === b ? 1 : 0)];
    this.camR = { x: 1, z: 0 }; this.camF = { x: 0, z: 1 }; // 화면 오른쪽, 카메라 쪽
    this.events = []; this.round = 0; this.tick = 0; this.nextRound();
  }
  ev(t, d) { this.events.push({ t, ...d }); }
  nextRound() {
    this.round++; this.f.forEach(f => f.reset()); this.hitstop = 0; this.slow = 1; this.slowT = 0; this.script = null; this.freeze = 0; this.brawlAt = 240;
    this.phase = 'ready'; this.pt = 0; this.clock = this.o.time * 60; this.ev('round', { n: this.round });
  }
  other(f) { return this.f[1 - f.i]; }
  dist() { const [a, b] = this.f; return Math.hypot(a.x - b.x, a.z - b.z); }

  step(ctl) {
    this.tick++; this.pt++;
    if (this.slowT > 0 && --this.slowT === 0) this.slow = 1;
    if (this.phase === 'ready') { if (this.pt === 70) this.ev('fight'); if (this.pt >= 96) { this.phase = 'fight'; this.pt = 0; } }
    this.f.forEach((f, i) => this.input(f, ctl[i] || {}));
    if (this.freeze > 0) { this.freeze--; return; } // 초필살기 발동 순간
    if (this.hitstop > 0) { this.hitstop--; return; }
    if (this.script) { this.runScript(); this.f.forEach(f => this.wall(f, true)); }
    else { this.f.forEach(f => this.act(f)); this.f.forEach(f => this.move(f)); this.push(); this.f.forEach(f => this.attack(f)); }
    if (this.phase === 'fight' && !this.o.train && !this.script) {
      if (--this.clock <= 0) this.finish('time');
    }
    if (this.phase === 'ko') {
      if (this.pt === 130) { const w = this.winner; if (w && w.hp > 0 && !w.air) w.set('win'); this.ev('roundEnd', { w: w ? w.i : -1 }); }
      if (this.pt > 260) { const w = this.f.find(f => f.wins >= this.o.need); if (w) { if (this.phase !== 'over') { this.phase = 'over'; this.ev('match', { w: w.i }); } } else this.nextRound(); }
    }
    if (this.o.train) for (const f of this.f) if (f.free && f.t > 40 || f.state === 'down') { if (f.i === 1) f.hp = Math.min(f.c.hp, f.hp + 3); if (f.i === 0) { f.gauge = Math.min(200, f.gauge + 2); f.hp = Math.min(f.c.hp, f.hp + 2); } }
  }
  finish(why) {
    const [a, b] = this.f; let w = null;
    const pa = a.hp / a.c.hp, pb = b.hp / b.c.hp; if (Math.abs(pa - pb) > .0001) w = pa > pb ? a : b;
    this.winner = w; if (w) w.wins++; else { a.wins++; b.wins++; if (a.wins >= this.o.need && b.wins >= this.o.need) { a.wins--; b.wins--; } }
    this.phase = 'ko'; this.pt = why === 'time' ? 40 : 0; this.ev('ko', { why, w: w ? w.i : -1, perfect: !!w && w.hp >= w.c.hp });
    if (why !== 'time') { this.slow = .28; this.slowT = 46; }
  }

  // ---- 입력
  input(f, c) {
    if (this.phase !== 'fight') c = {};
    const o = this.other(f), p = f.prev, screen = Math.sign(f.fx * this.camR.x + f.fz * this.camR.z) || 1;
    f.dx = c.rel ? c.dx || 0 : ((c.r ? 1 : 0) - (c.l ? 1 : 0)) * screen; f.dy = c.rel ? c.dy || 0 : (c.u ? 1 : 0) - (c.d ? 1 : 0);
    const num = 5 + f.dx + f.dy * 3, last = f.dirs[f.dirs.length - 1];
    if (!last || last.n !== num) { f.dirs.push({ n: num, t: this.tick }); if (f.dirs.length > 12) f.dirs.shift(); }
    const edge = k => c[k] && !p[k];
    for (const k of ['p', 'k', 't', 's']) if (edge(k)) { f.buf = { b: k, n: num, t: this.tick, cmd: this.command(f, num) }; f.pair = (k === 'p' && this.tick - (f.kT || -9) < 5) || (k === 'k' && this.tick - (f.pT || -9) < 5); if (k === 'p') f.pT = this.tick; if (k === 'k') f.kT = this.tick; if (k === 't') f.grabT = this.tick; }
    if (c.want) f.buf = { want: c.want, t: this.tick };
    if (edge('g')) { if (this.tick > f.parryCd) f.parryT = this.tick + 9; f.parryCd = this.tick + 26; f.gT = this.tick; }
    f.gHeld = !!c.g;
    if (f.dx === 1 && p.dx !== 1) { f.dash = this.tick - f.fwdT < 14; f.fwdT = this.tick; }
    if (f.dx === -1 && p.dx !== -1) { f.bdash = this.tick - f.bkT < 14; f.bkT = this.tick; }
    if (f.dy === 1 && p.dy !== 1) f.upT = this.tick; if (f.dy === -1 && p.dy !== -1) f.dnT = this.tick;
    f.tapU = !f.dx && f.dy !== 1 && p.dy === 1 && this.tick - f.upT < 7; f.tapD = !f.dx && f.dy !== -1 && p.dy === -1 && this.tick - f.dnT < 7;
    f.prev = { ...c, dx: f.dx, dy: f.dy };
    if (f.buf && this.tick - f.buf.t > 11) f.buf = null;
    // 탈출기: 맞는 도중에도 쓸 수 있다
    if (f.buf && f.buf.b === 's' && f.gauge >= 100 && !this.script && this.phase === 'fight' && (f.state === 'hit' || f.state === 'air' || f.state === 'splat')) {
      f.gauge -= 100; f.buf = null; f.set('burst', 34); f.vx = f.vz = 0; f.vy = 0; f.inv = 40; f.combo = 0; f.comboDmg = 0; this.hitstop = 0; this.freeze = 10;
      this.ev('burst', { i: f.i, x: f.x, y: f.y + 1, z: f.z });
      if (this.dist() < 2.4) { o.move = null; this.knock(o, { kb: .16, vy: .1 }, f); o.combo = 0; }
    }
  }
  command(f, num) {
    const seq = f.dirs.filter(d => this.tick - d.t < 24).map(d => d.n), has = (a, b, c) => { const i = seq.indexOf(a); if (i < 0) return false; const j = seq.indexOf(b, i + 1); return j > 0 && (c === undefined || seq.indexOf(c, j + 1) > 0); };
    if ((num === 6 || num === 5) && (has(2, 3, 6) || (num === 6 && has(2, 6)))) return '236';
    if ((num === 4 || num === 5) && (has(2, 1, 4) || (num === 4 && has(2, 4)))) return '214';
    if (num === 6 && this.tick - f.fwdT < 20 && f.dash) return '66';
    return '';
  }
  pick(f, cancel) { // 버퍼에 든 버튼을 기술 이름으로
    const b = f.buf; if (!b) return null; const mv = f.c.moves;
    if (b.want) return b.want;
    if (b.b === 't') return b.n === 6 ? 'throw2' : 'throw1';
    if (b.b === 's') { if (b.n <= 3 && f.gauge >= 100) return 'sp1'; if (f.gauge >= 200) return 'ult'; if (f.gauge >= 100) return 'sp1'; return null; }
    if (f.pair && mv.pk && !cancel) return 'pk';
    if (b.cmd && mv[b.cmd + b.b]) return b.cmd + b.b;
    if (f.state === 'run' || f.state === 'dash') if (mv['66' + b.b]) return '66' + b.b;
    if (cancel) return null;
    const n = b.n > 6 ? 5 + (b.n - 8) : b.n, id = (n === 1 ? 2 : n) + b.b; return mv[id] ? id : '5' + b.b;
  }

  start(f, id) {
    const o = this.other(f); f.buf = null; this.face(f);
    if (id === 'ult') {
      f.gauge -= 200; const h = f.c.moves[Object.keys(f.c.moves).find(k => f.c.moves[k].c === f.c.ult.hit)];
      f.set('move'); f.move = { ...h, id: 'ult', nm: f.c.ult.n, f: [16, 7, 34], lv: 'M', st: .16, reach: h.reach + .25, ult: 1, d: 8, pc: 1, ba: -20, mh: null, n: null }; f.inv = 24; this.freeze = 52;
      this.ev('ult', { i: f.i, n: f.c.ult.n }); f.hits = 0; f.contact = 0; f.armor = 1; return;
    }
    if (id === 'throw1' || id === 'throw2') { f.set('move'); f.move = { id, nm: '잡기', c: 'grab', lv: 'T', d: 0, f: [11, 3, 24], reach: .98 * f.c.scale + .1, th: f.c.throws[id === 'throw2' ? 1 : 0], hy: 1.2, limb: 'rh', kb: 0, ha: 0, ba: 0 }; f.hits = 0; f.contact = 0; return; }
    const m = f.c.moves[id]; if (!m) return;
    if (id === 'sp1') { f.gauge -= 100; this.freeze = 12; this.ev('super', { i: f.i, n: m.nm, x: f.x, y: 1, z: f.z }); }
    f.set('move'); f.move = m; f.hits = 0; f.contact = 0; f.armor = m.pc || 0;
    this.ev('swing', { i: f.i, m, big: m.d > 16 });
    if (id.length >= 3 || id === 'pk') this.ev('name', { i: f.i, n: m.nm });
  }
  face(f) { const o = this.other(f), d = Math.hypot(o.x - f.x, o.z - f.z) || 1; f.fx = (o.x - f.x) / d; f.fz = (o.z - f.z) / d; }

  // ---- 상태 진행
  act(f) {
    f.t++; if (f.inv > 0) f.inv--; if (f.flash > 0) f.flash--;
    const o = this.other(f), sp = f.c.spd; f.guard = 0;
    if (f.free) {
      if (f.combo) { f.lastCombo = f.combo; f.combo = 0; f.comboDmg = 0; f.bound = 0; f.splat = 0; }
      this.face(f); f.vx = f.vz = 0;
      const id = this.pick(f); if (id && (id !== 'ult' || f.gauge >= 200)) { this.start(f, id); return; }
      if (f.tapU || f.tapD) { const away = f.tapU ? -1 : 1, r = { x: -f.fz, z: f.fx }; f.side = Math.sign(r.x * this.camF.x + r.z * this.camF.z) * away || 1; f.set('step', 18); this.ev('step', { x: f.x, z: f.z }); return; }
      if (f.dy === 1 && this.tick - f.upT >= 6) { f.jumpDir = f.dx; f.set('jump'); return; }
      if (f.dash && f.dx === 1 && f.state !== 'run' && f.state !== 'dash') { f.dash = false; f.set('dash', 14); this.ev('step', { x: f.x, z: f.z }); return; }
      if (f.bdash && f.dx === -1) { f.bdash = false; f.set('bdash', 20); f.inv = 5; this.ev('step', { x: f.x, z: f.z }); return; }
      f.low = f.dy === -1 ? 1 : 0;
      const want = f.gHeld ? 'guard' : f.low ? 'crouch' : f.state === 'dash' || f.state === 'step' || f.state === 'parry' ? f.state : f.state === 'run' && f.dx === 1 ? 'run' : f.dx ? 'walk' : 'idle';
      if (want !== f.state) f.set(want);
      if (f.gHeld || f.dx === -1) f.guard = 1;
      if (f.state === 'walk') { const v = (f.dx > 0 ? .032 : -.026) * sp; f.vx = f.fx * v; f.vz = f.fz * v; }
      if (f.state === 'run') { f.vx = f.fx * .085 * sp; f.vz = f.fz * .085 * sp; if (f.t % 14 === 1) this.ev('step', { x: f.x, z: f.z }); if (this.dist() < 1.1) f.set('idle'); }
    }
    switch (f.state) {
      case 'dash': { const v = .1 * sp * (1 - f.t / 22); f.vx = f.fx * v; f.vz = f.fz * v; if (f.t >= f.dur) f.set(f.dx === 1 ? 'run' : 'idle'); break; }
      case 'bdash': { const v = -.1 * sp * Math.max(0, 1 - f.t / 18); f.vx = f.fx * v; f.vz = f.fz * v; if (f.t >= f.dur) f.set('idle'); break; }
      case 'step': { const v = .085 * f.side * Math.max(0, 1 - f.t / 17); f.vx = -f.fz * v; f.vz = f.fx * v; if (f.t >= f.dur) f.set('idle'); break; }
      case 'jump':
        if (f.t === 5) { f.vy = .158; f.vx = f.fx * f.jumpDir * .05 * sp; f.vz = f.fz * f.jumpDir * .05 * sp; f.y = .03; this.ev('jump', { x: f.x, z: f.z }); }
        if (f.t < 5) f.vx = f.vz = 0;
        if (f.t > 6 && f.buf && f.y > .15) { const k = f.buf.b === 'k' || f.buf.want === 'jk' ? 'jk' : 'jp'; if (f.buf.b === 'p' || f.buf.b === 'k' || f.buf.want) { const vx = f.vx, vz = f.vz; this.start(f, k); f.vx = vx; f.vz = vz; } }
        break;
      case 'land': f.vx = f.vz = 0; if (f.t >= f.dur) f.set('idle'); break;
      case 'move': this.runMove(f, o); break;
      case 'parry': f.vx = f.vz = 0; if (f.t >= 20) f.set('idle'); break;
      case 'hit': case 'bstun': f.vx *= .86; f.vz *= .86; if (f.state === 'bstun' ) f.guard = 1; if (f.t >= f.dur) { if (f.state === 'hit' && f.react === 'crum' && f.dur > 60) this.toDown(f); else { f.set(f.low && f.dy === -1 ? 'crouch' : 'idle'); } } break;
      case 'splat': f.vx = f.vz = 0; f.y = Math.max(0, f.y - .02); if (f.t >= f.dur) { f.y = Math.max(f.y, .05); f.set('air'); f.vy = .02; f.spin = f.flip = 0; f.vx = f.fx * .02; f.vz = f.fz * .02; } break;
      case 'down': f.vx *= .85; f.vz *= .85; if (f.hp > 0 && f.t >= f.dur) { f.set('getup', 28); f.inv = 34; this.face(f); if (f.dx) { f.roll = f.dx; } else f.roll = 0; } break;
      case 'getup': { const v = f.roll * .05 * Math.max(0, 1 - f.t / 26); f.vx = f.fx * v; f.vz = f.fz * v; if (f.t >= f.dur) f.set('idle'); break; }
      case 'tech': { const v = .07 * f.side * Math.max(0, 1 - f.t / 24); f.vx = -f.fz * v; f.vz = f.fx * v; if (f.t >= 24) f.set('idle'); break; }
      case 'burst': f.vx = f.vz = 0; f.y = Math.max(0, f.y - .03); if (f.t >= f.dur) f.set('idle'); break;
      case 'win': f.vx = f.vz = 0; break;
    }
  }
  runMove(f, o) {
    const m = f.move, [s, a, r] = m.f, end = s + a + r, inAir = f.y > .02;
    if (!inAir) {
      let v = 0; if (m.st && f.t > s * .25 && f.t < s + a) v = m.st * f.c.spd; else if (!m.st && f.t > s * .4 && f.t < s) v = .018; if (m.bk && f.t < s * .8) v = -.045;
      if (this.dist() < .8 && v > 0) v *= .3;
      f.vx = f.fx * v; f.vz = f.fz * v;
      if (f.t < s * (m.tr ? .95 : .35)) this.face(f);
    }
    if (f.t === s && m.sh) this.ev('quake', { x: f.x + f.fx * m.reach * .6, z: f.z + f.fz * m.reach * .6, big: m.d > 25 });
    // 손+발 동시 입력
    if (f.t <= 4 && f.pair && f.buf && !inAir && f.c.moves.pk && m.id !== 'pk' && !m.th && ['5p', '5k', '6p', '6k', '2p', '2k'].includes(m.id)) { f.pair = false; this.start(f, 'pk'); return; }
    // 연계와 캔슬
    if (f.buf && f.t >= s + 2 && !m.ult) {
      const b = f.buf;
      if (b.want ? f.c.moves[b.want] && (Object.values(m.n || {}).includes(b.want) || (f.contact && /^(236|214|sp1)/.test(b.want))) : true) {
        let nx = b.want || null;
        if (!nx && m.n) nx = m.n[(b.n === 1 || b.n === 3 ? 2 : b.n) + b.b] || m.n[b.b];
        if (!b.want && f.contact) { const c = this.pick(f, true); if (c && c !== '66p' && c !== '66k' && !c.startsWith('throw') && c !== m.id) nx = c; }
        if (nx && f.t >= s + Math.min(a, 6) + (f.contact ? 0 : 3) - (m.mh ? 0 : 1) && (!m.mh || f.t >= s + a)) { this.start(f, nx); return; }
      }
    }
    if (inAir) return;
    if (f.t >= end) f.set(m.cr && f.dy === -1 ? 'crouch' : 'idle');
  }
  move(f) {
    if (f.state === 'splat') return;
    f.x += f.vx; f.z += f.vz;
    if (f.y > 0 || f.vy > 0 || f.state === 'air') {
      f.vy -= GRAV * (f.state === 'air' ? 1 + Math.min(.7, f.combo * .055) : 1); f.y += f.vy;
      if (f.y <= 0) this.land(f);
    }
    this.wall(f);
  }
  land(f) {
    const v = -f.vy; f.y = 0; f.vy = 0;
    if (f.state === 'jump' || f.state === 'move') { f.vx = f.vz = 0; const hard = f.state === 'move' && f.t < f.move.f[0] + f.move.f[1]; f.set('land', f.state === 'move' ? (hard ? 9 : 6) : 4); this.ev('land', { x: f.x, z: f.z }); return; }
    if (f.state === 'air') {
      if (f.toBound) { f.toBound = 0; f.vy = f.v0 = .128; f.spin = f.flip = 0; f.y = .02; f.vx *= .3; f.vz *= .3; f.t = 0; f.anim++; f.react = 'bound'; this.ev('bound', { x: f.x, z: f.z }); return; }
      this.ev('slam', { x: f.x, z: f.z, v });
      if (f.hp > 0 && this.tick - (f.gT || -99) < 12 && f.combo < 99) { f.set('tech'); f.side = Math.random() < .5 ? 1 : -1; f.inv = 26; this.ev('tech', { i: f.i, x: f.x, z: f.z }); return; }
      this.toDown(f);
    }
  }
  toDown(f) { f.set('down', 30); f.otg = 0; f.react = 'down'; }
  wall(f, quiet) {
    const d = Math.hypot(f.x, f.z), R = ARENA - .3; if (d <= R) return;
    const nx = f.x / d, nz = f.z / d, out = f.vx * nx + f.vz * nz; f.x = nx * R; f.z = nz * R;
    if (quiet) return;
    if (f.state === 'air' && out > .055 && !f.splat && f.y > .02) {
      f.splat = 1; f.fx = -nx; f.fz = -nz; f.vy = 0; f.set('splat', 40); f.vx = f.vz = 0; f.y = Math.min(f.y, .5); if (f.hp > 0) f.hp = Math.max(1, f.hp - 4); this.hitstop = 7;
      this.ev('splat', { i: f.i, x: f.x + nx * .3, y: f.y + 1, z: f.z + nz * .3, nx, nz });
    } else if (f.state === 'air') { f.vx -= nx * out * 1.2; f.vz -= nz * out * 1.2; }
  }
  push() {
    const [a, b] = this.f; if (Math.abs(a.y - b.y) > .8) return; if (a.state === 'down' || b.state === 'down') return;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || .001, m = .3 * (a.c.scale + b.c.scale); if (d >= m) return;
    const k = (m - d) / 2, ux = d < .01 ? 1 : dx / d, uz = d < .01 ? 0 : dz / d; a.x -= ux * k; a.z -= uz * k; b.x += ux * k; b.z += uz * k; this.wall(a, 1); this.wall(b, 1);
  }

  // ---- 공격 판정
  attack(f) {
    const m = f.move; if (f.state !== 'move' || !m) return;
    const [s, a] = m.f, o = this.other(f), t = f.t; const times = m.mh || [0]; const h = f.hits; if (h >= times.length) return;
    const at = s + Math.floor(times[h] * (a - 1)), until = h + 1 < times.length ? s + Math.floor(times[h + 1] * (a - 1)) : s + a;
    if (t >= until && t > at) { f.hits++; return; }
    if (t < at || t >= Math.max(until, at + 1)) return;
    const dx = o.x - f.x, dz = o.z - f.z, fwd = dx * f.fx + dz * f.fz, lat = Math.abs(-dx * f.fz + dz * f.fx);
    const w = m.sh ? 1.4 : m.tr ? .75 : .42; if (fwd < -.25 || fwd > m.reach + .24 * o.c.scale || lat > w) return;
    if (o.inv > 0 || o.state === 'win') return;
    const top = f.y + m.hy;
    if (o.state === 'down') { if (o.otg || !(m.lv === 'L' || m.bd || m.sh) || m.th) return; }
    else if (o.air) { if (m.th || o.y > top + .55 || (m.lv === 'L' && o.y > .35)) return; }
    else {
      const crouch = o.state === 'crouch' || (o.low && (o.state === 'guard' || o.state === 'bstun')) || (o.state === 'move' && o.t < o.move.f[0] + o.move.f[1] && (o.move.hc || o.move.cr));
      if ((m.lv === 'H' || m.lv === 'T') && crouch) return;
      if (m.lv === 'L' && o.state === 'move' && o.move.lc && o.t > o.move.f[0] * .4 && o.t < o.move.f[0] + o.move.f[1]) return;
    }
    // 서로 동시에 때리면 물러서지 않고 주고받는다
    const q = o.state === 'move' && o.move; if (q && !q.th && !m.th && !q.ult && !m.ult && !o.air && !f.air && this.phase === 'fight' && this.tick > this.brawlAt && fwd < 1.55 && o.t > q.f[0] * .45 && o.t < q.f[0] + q.f[1] + 3 && !/^(sp1|pk|236|214)/.test(m.id) && f.hp > 14 && o.hp > 14) { this.startBrawl(f, o); return; }
    f.hits++;
    if (m.th) { this.tryThrow(f, o, m); return; }
    this.connect(f, o, m, { x: f.x + f.fx * Math.min(fwd, m.reach), y: clamp(m.lv === 'L' ? .25 : top, o.y + .15, o.y + 1.65), z: f.z + f.fz * Math.min(fwd, m.reach) });
  }
  canGuard(o, lv, f) {
    if (o.air || !o.guard) return false; const front = o.fx * (f.x - o.x) + o.fz * (f.z - o.z) > 0; if (!front) return false;
    return lv === 'L' ? o.low : !(o.low && lv === 'M');
  }
  connect(f, o, m, p) {
    const multi = m.mh ? m.mh.length : 1; let d = m.d / multi * f.c.pow * (f.rage ? 1.15 : 1);
    f.contact = 1;
    // 저스트 가드
    if (this.tick <= o.parryT && (o.free || o.state === 'bstun') && !o.air && !m.ult) {
      o.parryT = 0; o.set('parry', 20); this.face(o); o.inv = 12; o.gauge = Math.min(200, o.gauge + 30); this.hitstop = 10; this.slowmo(.5, 12); this.ev('parry', { i: o.i, ...p });
      f.set('hit', 46); f.react = 'stag'; f.vx = -f.fx * .05; f.vz = -f.fz * .05; return;
    }
    if (this.canGuard(o, m.lv, f)) {
      const left = Math.max(0, m.f[0] + m.f[1] + m.f[2] - f.t); o.set('bstun', clamp(left + m.ba, 8, 40)); const k = .05 + m.kb * .25; o.vx = f.fx * k; o.vz = f.fz * k;
      if (m.id === 'sp1' || m.ult || m.id.length > 3) o.hp = Math.max(1, o.hp - d * .12); o.gauge = Math.min(200, o.gauge + d * .5); f.gauge = Math.min(200, f.gauge + d * .5);
      this.hitstop = m.d > 18 ? 6 : 4; this.ev('block', { i: o.i, big: m.d > 18, ...p }); return;
    }
    // 버티기 기술은 맞아도 멈추지 않는다
    if (o.state === 'move' && o.armor && o.t < o.move.f[0] + o.move.f[1] && m.lv !== 'L' && !m.ult) { o.hp = Math.max(1, o.hp - d * .5); o.flash = 8; this.hitstop = 6; this.ev('armor', { i: o.i, ...p }); this.ev('hurt', { i: o.i, d: d * .5 }); return; }
    const counter = o.state === 'move' && o.t <= o.move.f[0] + o.move.f[1]; if (counter) d *= 1.2;
    const wasAir = o.air || o.state === 'splat', down = o.state === 'down';
    d *= down ? .5 : SCALE[Math.min(SCALE.length - 1, o.combo)];
    if (this.phase !== 'fight') d = 0;
    o.combo++; o.comboDmg += d; const dead = this.phase === 'fight' && o.hp - d <= 0; o.hp = Math.max(0, o.hp - d); if (this.o.train && o.hp <= 0) o.hp = 1;
    f.gauge = Math.min(200, f.gauge + d * 1.25); o.gauge = Math.min(200, o.gauge + d * .9);
    const last = f.hits >= multi, big = m.d / multi > 15 || (last && m.d > 22);
    this.hitstop = dead && !this.o.train ? 15 : big ? 9 : multi > 1 ? 3 : m.d > 10 ? 6 : 4;
    this.ev('hit', { i: o.i, d, big, counter, lv: m.lv, limb: m.limb, combo: o.combo, dir: { x: f.fx, z: f.fz }, sp: m.id === 'sp1', ...p }); this.ev('hurt', { i: o.i, d });
    if (m.ult) { this.startUlt(f, o); return; }
    if (last && !dead && (counter && big || m.id === 'sp1')) this.slowmo(.3, 11);
    if (dead && !this.o.train) { this.knock(o, { kb: Math.max(.13, m.kb), vy: m.la ? m.la : .13 }, f); this.finish('ko'); return; }
    if (down) { o.otg = 1; o.t = 0; o.dur = 26; o.vx = f.fx * .04; o.vz = f.fz * .04; return; }
    if (wasAir) {
      const heavy = last && (m.wb || (m.kd && !m.bd)) && m.kb > .11, n = o.combo;
      if (m.bd && last && !o.bound) { o.bound = 1; o.toBound = 1; o.set('air'); o.react = 'slamdn'; o.spin = o.flip = 0; o.vy = -.2; o.vx = f.fx * .02; o.vz = f.fz * .02; o.y = Math.max(o.y, .3); return; }
      this.knock(o, { kb: heavy ? m.kb : multi > 1 && !last ? .02 : .045, vy: m.la && last ? m.la * .62 : heavy ? .1 : Math.max(.055, .112 - n * .005) }, f); o.y = Math.max(o.y, .12); return;
    }
    if (m.la && last) { this.knock(o, { kb: .028, vy: m.la * (counter ? 1.06 : 1) }, f); this.ev('launch', { x: o.x, z: o.z }); return; }
    if (m.kd && last) {
      if (m.bd) { o.bound = 1; o.toBound = 1; o.set('air'); o.react = 'slamdn'; o.spin = o.flip = 0; o.y = .35; o.vy = -.14; o.vx = f.fx * .02; o.vz = f.fz * .02; } else this.knock(o, { kb: m.kb, vy: m.lv === 'L' ? .075 : .1 }, f, m.lv === 'L'); return;
    }
    const left = m.f[0] + m.f[1] + m.f[2] - f.t; const stun = multi > 1 && !last ? Math.max(18, m.f[1] / multi + 14) : Math.max(12, left + m.ha + (counter ? 6 : 0));
    o.set('hit', stun); o.react = m.re || (m.lv === 'L' ? 'hitL' : m.hy < 1.24 ? 'hitM' : (f.limbFlip = !f.limbFlip) ? 'hitH' : 'hitH2'); o.low = 0; o.vx = f.fx * m.kb * (counter ? 1.4 : 1); o.vz = f.fz * m.kb * (counter ? 1.4 : 1); if (m.lv !== 'L') this.face(o);
  }
  knock(o, k, f) { o.set('air'); o.react = 'air'; o.toBound = 0; o.vy = k.vy; o.y = Math.max(o.y, .03); o.vx = f.fx * k.kb; o.vz = f.fz * k.kb; if (o.i !== f.i) this.face(o); o.v0 = Math.max(.06, k.vy); o.spin = k.kb > .11 ? 1 : 0; o.flip = k.vy > .15 ? 1 : 0; }
  slowmo(k, n) { if (this.slowT > 0 && this.slow < k) return; this.slow = k; this.slowT = n; } // 결정적인 순간만 느리게

  // ---- 잡기와 초필살기 연출
  tryThrow(f, o, m) {
    if (!(o.free || o.state === 'move' || o.state === 'bstun') || o.air || o.state === 'dash' && o.t < 4) return;
    this.face(f); this.face(o); f.contact = 1;
    const T = THROWS[m.th]; this.script = { kind: 'throw', a: f, d: o, T, name: m.th, t: 0, h: 0, x: f.x, z: f.z, fx: f.fx, fz: f.fz, bonus: m.d };
    f.set('script'); o.set('script'); f.role = 'a'; o.role = 'v'; f.sname = o.sname = m.th; this.ev('grab', { x: (f.x + o.x) / 2, y: 1.2, z: (f.z + o.z) / 2, i: f.i }); if (!m.d) this.ev('name', { i: f.i, n: f.c.tn[f.c.throws.indexOf(m.th)] || f.c.tn[0] });
  }
  hurt(o, f, d, big, p) { // 연출 중 피해
    if (this.phase === 'fight') o.hp = Math.max(this.o.train ? 1 : 0, o.hp - d); o.combo++; o.comboDmg += d;
    this.ev('hit', { i: o.i, d, big, counter: 0, lv: 'M', combo: o.combo, dir: { x: f.fx, z: f.fz }, cine: 1, ...p }); this.ev('hurt', { i: o.i, d });
  }
  runScript() {
    const S = this.script, { a, d } = S; S.t++; a.t = d.t = S.t; if (S.kind === 'brawl') { this.runBrawl(S); return; }
    if (S.kind === 'throw') {
      const T = S.T, sc = a.c.scale;
      if (S.t < 12 && this.tick - d.grabT < 9 && !S.bonus && S.t > 1) { this.script = null; for (const f of [a, d]) { f.set('hit', 20); f.react = 'stag'; } a.vx = -S.fx * .09; a.vz = -S.fz * .09; d.vx = S.fx * .09; d.vz = S.fz * .09; this.ev('break', { x: a.x, y: 1.2, z: a.z }); return; }
      const path = (K, t, g) => { let i = 0; while (i < K.length - 1 && K[i + 1][0] <= t) i++; const p = K[i], q = K[Math.min(i + 1, K.length - 1)], u = q[0] === p[0] ? 0 : (t - p[0]) / (q[0] - p[0]); return lerp(g(p), g(q), u * u * (3 - 2 * u)); };
      let px = path(T.v, S.t, k => k[1].px) * sc; d.y = path(T.v, S.t, k => k[1].py) * sc; if (S.t < 8) px = lerp(this.dist(), px, S.t / 8);
      let an = 0; if (T.spin) an = path([[T.spin[0], 0], [T.spin[1], T.spin[2]]].map(k => k), clamp(S.t, T.spin[0], T.spin[1]), k => k[1]) * Math.PI / 180;
      const c = Math.cos(an), s = Math.sin(an), fx = S.fx * c - S.fz * s, fz = S.fz * c + S.fx * s;
      const ap = T.ap ? path(T.ap, S.t, k => k[1]) * sc : 0; a.x = S.x + fx * ap; a.z = S.z + fz * ap; a.fx = fx; a.fz = fz; d.fx = -fx; d.fz = -fz; d.x = S.x + fx * px; d.z = S.z + fz * px;
      if (T.spin && S.t > T.spin[0] && S.t < T.spin[1] && S.t % 9 === 0) this.ev('whirl', { x: d.x, y: d.y + .3, z: d.z });
      const h = T.hits[S.h]; if (h && S.t >= h[0]) { S.h++; const last = S.h === T.hits.length; this.hurt(d, a, (h[1] + (last ? S.bonus * .4 : 0)) * a.c.pow * (h[2] === 'hit' ? 1 : .92), h[2] !== 'hit', { x: d.x, y: Math.max(.2, d.y + (h[2] === 'slam' ? .1 : 1)), z: d.z }); this.hitstop = h[2] === 'hit' ? 4 : 9; if (h[2] === 'slam') this.ev('quake', { x: d.x, z: d.z, big: 1 }); }
      if (S.t >= T.dur) { this.script = null; this.wall(a, 1); this.wall(d, 1); d.y = 0; d.vx = d.vz = d.vy = 0; a.vx = a.vz = 0; this.toDown(d); a.set('idle'); this.face(a); d.combo = 1; if (d.hp <= 0) this.finish('ko'); }
      return;
    }
    // 초필살기
    const st = S.u.s[S.n], [s, ac, r] = st.f, sc = a.c.scale, an = (st.ang || 0) * Math.PI / 180, dx = S.fx * Math.cos(an) - S.fz * Math.sin(an), dz = S.fz * Math.cos(an) + S.fx * Math.sin(an);
    const tx = S.x - dx * st.r * sc, tz = S.z - dz * st.r * sc, q = clamp(S.st / Math.max(3, s * .5), 0, 1), e = 1 - (1 - q) ** 3;
    if (S.st === 0) { S.px = a.x; S.pz = a.z; S.py = a.y; S.vy0 = d.y; a.fx = dx; a.fz = dz; a.sc = st; a.scT = 0; a.anim++; this.ev('swing', { i: a.i, m: { d: 20 }, big: st.end }); if (st.end) this.ev('final', { i: a.i }); }
    S.st++; a.scT = S.st; a.x = lerp(S.px, tx, e); a.z = lerp(S.pz, tz, e); a.y = lerp(S.py, (st.ay || 0), e); d.x = S.x; d.z = S.z;
    const n = st.mh || 1, hitAt = i => s + Math.floor(i * (ac - 1) / Math.max(1, n));
    if (S.h < n && S.st >= hitAt(S.h)) {
      S.h++; d.sv = st.v; d.svT = S.st; d.anim++; d.react = st.v; const big = st.end || st.vy !== undefined;
      this.hurt(d, a, st.d / n * a.c.pow, big, { x: d.x - dx * .15, y: d.y + (st.v === 'hitM' ? 1 : st.v === 'hitL' ? .4 : 1.35), z: d.z - dz * .15 }); this.hitstop = st.end ? 11 : n > 1 ? 1 : 3;
      if (st.sh) this.ev('quake', { x: d.x, z: d.z, big: 1 }); if (st.end && S.h === n) { this.slow = .35; this.slowT = 34; this.ev('finalHit', { i: a.i, x: d.x, y: d.y + 1, z: d.z }); }
      if (st.end && S.h === n) { S.rel = 1; const slam = st.v === 'slam'; d.set('air'); d.react = 'air'; d.y = Math.max(d.y, .1); d.vy = slam ? .1 : .13; d.vx = dx * (slam ? .05 : .2); d.vz = dz * (slam ? .05 : .2); d.spin = 1; d.flip = 0; d.v0 = d.vy; if (d.hp <= 0) this.finish('ko'); }
    }
    if (S.rel) { this.move(d); d.t = S.st; if (d.state === 'splat') { d.t = 0; } }
    else { const goal = st.vy !== undefined && S.h > 0 ? st.vy : st.end && S.st > s * .35 ? Math.min(S.vy0, st.ay || .3) : S.vy0; // 마지막 한 방은 떨어지는 상대를 주먹 높이에서 받아친다
      d.y = lerp(d.y, goal, .14); }
    if (S.st >= s + ac + r) {
      if (S.n + 1 >= S.u.s.length) { this.script = null; a.vx = a.vz = 0; a.sc = null; d.sv = null; if (a.y > 0) { a.set('jump'); a.t = 10; a.vy = 0; } else a.set('idle'); d.inv = 0; if (!S.rel) this.toDown(d); return; }
      S.n++; S.st = 0; S.h = 0;
    }
  }
  // ---- 난타전: 정해진 합 없이 서로 때리고 막다가, 버튼을 더 많이 두드린 쪽이 마지막 한 방을 넣는다
  startBrawl(f, o) {
    this.face(f); this.face(o); const B = [], n = 6 + (Math.random() * 3 | 0); let w = Math.random() < .5 ? 0 : 1, run = 0;
    for (let i = 0; i < n; i++) { const c = (w ? o : f).c, u = Math.random(), z = c.br[(i + (Math.random() * 2 | 0)) % c.br.length]; B.push({ w, c: z, f: [i ? 8 + (Math.random() * 3 | 0) : 6, 3, 2 + (Math.random() * 3 | 0)], v: u < .3 ? 'blockHit' : /low|ttan/.test(z) ? 'hitL' : /body|knee|mid|palm|side/.test(z) ? 'hitM' : u < .65 ? 'hitH' : 'hitH2', d: u < .3 ? .5 : 3.4 }); if (Math.random() < .72 || run) { w = 1 - w; run = 0; } else run = 1; }
    this.script = { kind: 'brawl', a: f, d: o, B, n: 0, st: 0, t: 0, tap: [0, 0], x: (f.x + o.x) / 2, z: (f.z + o.z) / 2, fx: f.fx, fz: f.fz, gap: this.dist() };
    for (const k of [f, o]) { k.set('script'); k.y = k.vx = k.vz = 0; k.sv = 'block'; k.sc = null; k.role = 'uv'; k.combo = 0; } this.brawlAt = this.tick + 900; this.hitstop = 5; this.ev('brawl', { x: this.script.x, y: 1.3, z: this.script.z });
  }
  runBrawl(S) {
    const P = [S.a, S.d]; P.forEach((k, i) => { if (k.buf && k.buf.t !== S['b' + i]) { S['b' + i] = k.buf.t; S.tap[i]++; } });
    const b = S.B[S.n], z = P[b.w], y = P[1 - b.w], [s, a, r] = b.f, R = .5 * (z.c.scale + y.c.scale) * (/mid|side|low|hook|mart|cres|jjae|armad|ttan|k540|tornado|dubal|fknee/.test(b.c) ? 1.06 : .9), an = Math.sin(S.t * .021) * .5 + S.t * .0035;
    if (S.st === 0) { z.role = 'ua'; z.sc = b; z.scT = 0; z.anim++; y.role = 'uv'; y.sv = b.fin ? 'stag' : 'block'; y.anim++; this.ev('swing', { i: z.i, m: { d: 14 }, big: b.fin }); if (b.fin) { this.slow = .55; this.slowT = 20; } }
    S.st++; z.scT = S.st; S.gap = lerp(S.gap, R, .16); const c = Math.cos(an), q = Math.sin(an), fx = S.fx * c - S.fz * q, fz = S.fz * c + S.fx * q, push = b.w ? -1 : 1; if (S.st > s && S.st < s + 5) { S.x += fx * push * .02; S.z += fz * push * .02; } const D = Math.hypot(S.x, S.z); if (D > ARENA - 1.4) { S.x *= (ARENA - 1.4) / D; S.z *= (ARENA - 1.4) / D; }
    const [f, o] = P; f.x = S.x - fx * S.gap / 2; f.z = S.z - fz * S.gap / 2; o.x = S.x + fx * S.gap / 2; o.z = S.z + fz * S.gap / 2; f.fx = fx; f.fz = fz; o.fx = -fx; o.fz = -fz;
    if (S.st === s) {
      const p = { x: y.x + z.fx * -.12, y: y.c.scale * (b.v === 'hitL' ? .3 : b.v === 'hitM' ? 1.05 : 1.45), z: y.z + z.fz * -.12 }; y.sv = b.v; y.anim++; y.react = b.v;
      if (b.v === 'blockHit') { this.ev('block', { i: y.i, big: 0, ...p }); this.hitstop = 3; y.hp = Math.max(1, y.hp - b.d); }
      else { const d = Math.min(b.d * z.c.pow, Math.max(0, y.hp - 1)); if (b.fin) { this.hurt(y, z, b.d * z.c.pow, true, { ...p, fin: 1 }); this.hitstop = 13; this.script = null; z.sc = y.sv = null; z.set('idle'); z.combo = 0; this.knock(y, { kb: .2, vy: .12 }, z); y.x += z.fx * .02; if (y.hp <= 0) this.finish('ko'); else this.slowmo(.3, 26); return; } this.hurt(y, z, d, false, p); y.combo = 1; this.hitstop = 5; }
    }
    if (S.st >= s + a + r) { S.st = 0; S.n++; if (S.n === S.B.length) { const [u, v] = S.tap, w = u === v ? (Math.random() < .5 ? 0 : 1) : u > v ? 0 : 1; S.B.push({ w, c: P[w].c.fin, f: [17, 5, 14], v: 'hitH', d: 16, fin: 1 }); this.ev('brawlEnd', { i: P[w].i }); } }
  }
  startUlt(f, o) {
    this.face(f); this.face(o); this.script = { kind: 'ult', a: f, d: o, u: f.c.ult, n: 0, st: 0, h: 0, t: 0, x: o.x, z: o.z, fx: f.fx, fz: f.fz };
    f.set('script'); o.set('script'); f.role = 'ua'; o.role = 'uv'; o.sv = 'stag'; o.svT = 0; f.y = 0; o.y = 0; o.vx = o.vz = 0; if (o.hp <= 0) o.hp = 1; this.ev('ultHit', { i: f.i });
  }
}
