// 컴퓨터 상대. 사람과 같은 방향·버튼으로만 움직인다.
const R = Math.random;
export const LEVELS = [
  { n: '쉬움', react: 26, block: .22, parry: 0, combo: .3, aggr: .35, punish: .2 },
  { n: '보통', react: 17, block: .5, parry: .06, combo: .65, aggr: .55, punish: .5 },
  { n: '어려움', react: 11, block: .74, parry: .16, combo: .9, aggr: .72, punish: .85 },
  { n: '결정타', react: 7, block: .88, parry: .3, combo: 1, aggr: .85, punish: 1 },
];
export class AI {
  constructor(level = 1) { this.lv = LEVELS[level]; this.t = 0; this.plan = null; this.hold = {}; this.seen = null; this.route = []; }
  pickRoute(f, air) { // 공중 연계 순서
    const m = f.c.moves, ids = Object.keys(m);
    if (air) { const bd = ids.filter(i => m[i].bd && m[i].f[0] < 20 && /^[56]|^23|^21/.test(i)); return ['5p', '5p', bd[0] || '6k', '5p', '66' + (R() < .5 ? 'p' : 'k')]; }
    return [];
  }
  think(sim, f) {
    const o = sim.other(f), d = sim.dist(), L = this.lv, c = { rel: 1, dx: 0, dy: 0 }; this.t--;
    if (sim.phase !== 'fight') return c;
    // 맞는 중: 기가 있으면 탈출
    if ((f.state === 'hit' || f.state === 'air') && f.gauge >= 100 && f.combo > 3 && R() < .02 * L.punish) { c.s = 1; return c; }
    if (f.state === 'air' && f.vy < -.08 && f.y < .5) { c.g = R() < .3 * L.block; return c; }
    if (f.state === 'script') { if (f.role === 'v' && R() < .05 * L.punish) c.t = 1; return c; }
    // 상대 공격에 반응
    const inc = o.state === 'move' && o.phase < 2 && d < (o.move.reach || 1) + .9, pr = sim.proj.find(p => p.i !== f.i && !p.done && Math.hypot(p.x - f.x, p.z - f.z) < 1.8);
    if (inc && this.seen !== o.anim) { this.seen = o.anim; this.def = R() < L.block ? 1 : 0; this.wait = Math.round(L.react * (.5 + R() * .6)); this.par = this.def && R() < L.parry; }
    if ((inc || pr) && (f.free || f.state === 'bstun')) {
      if (this.wait > 0) this.wait--; else if (pr && !inc) { if (R() < L.block) c.g = 1; return c; }
      else if (this.par) { const left = o.move.f[0] - o.t; if (left <= 5 && left > 0) c.g = 1; return c; }
      else if (this.def) { c.g = 1; if (o.move.lv === 'L') c.dy = -1; return c; }
    }
    // 연계 이어가기
    if (f.state === 'move') {
      const m = f.move; if (f.contact && f.t >= m.f[0] + 2) {
        if (f.gauge >= 200 && o.combo > 1 && o.hp < 90 && !o.air && R() < .1 * L.combo) { c.s = 1; return c; }
        if (m.n && R() < .22 * L.combo && !(o.state === 'bstun' && R() < .5)) { const k = Object.values(m.n); c.want = k[Math.floor(R() * k.length)]; return c; }
      } return c;
    }
    if (!f.free) return c;
    if (o.state === 'air' && o.y > .25 && d < 2.6) {
      if (!this.route.length || o.combo <= 1) { if (o.combo <= 1) this.route = this.pickRoute(f, 1); }
      if (R() < L.combo * .5) { if (d > 1.35) { c.dx = 1; if (d > 1.9 && this.route.length < 2) { c.want = this.route.shift(); } return c; } const w = this.route.shift(); if (w) { c.want = w; return c; } } return c;
    }
    // 빈틈 응징
    const lag = o.state === 'move' && o.phase >= 2 ? (1 - (o.phase - 2)) * o.move.f[2] : 0;
    if (lag > 12 && d < 1.6 && R() < L.punish * .5) { c.want = R() < .5 ? '3k' : '3p'; return c; }
    if (o.state === 'hit' && o.react === 'stag' && d < 1.5) { c.want = '3k'; return c; }
    if (this.t > 0) { Object.assign(c, this.hold); return c; }
    // 새 행동 고르기
    this.hold = {}; const r = R(), far = d > 2.6, mid = d > 1.35, pj = Object.keys(f.c.moves).find(k => f.c.moves[k].pj && k.length === 4);
    if (o.state === 'down' || o.state === 'getup') { this.hold = d < 1.5 ? { dx: -1 } : {}; this.t = 14; if (d < 1.2 && R() < .3 * L.aggr) c.want = R() < .5 ? '2k' : '6k'; return c; }
    if (f.gauge >= 200 && d < 2.2 && R() < .25 * L.aggr) { c.s = 1; this.t = 20; return c; }
    if (f.gauge >= 100 && d < 1.4 && R() < .06 * L.aggr) { c.want = 'sp1'; this.t = 20; return c; }
    if (far) { if (pj && r < .2) { c.want = pj; this.t = 34; } else if (r < .35 + L.aggr * .3) { c.want = R() < .4 ? '66p' : null; if (!c.want) { this.hold = { dx: 1 }; } this.t = 16 + R() * 18; } else { this.hold = { dx: r < .85 ? 1 : 0 }; this.t = 18 + R() * 20; } return c; }
    if (mid) {
      if (r < L.aggr * .55) { const z = ['66p', '66k', '236k', '6k', '5k', '3k', '2k', '4k'].filter(k => f.c.moves[k]); c.want = z[Math.floor(R() * z.length)]; this.t = 14; }
      else if (r < .72) { this.hold = { dx: 1 }; this.t = 8 + R() * 10; } else if (r < .86) { this.hold = { dx: -1 }; this.t = 10 + R() * 12; } else { c.dy = R() < .5 ? 1 : -1; this.t = 6; } return c;
    }
    if (r < L.aggr) {
      const z = ['5p', '5p', '5p', '5k', '5k', '6p', '2k', '2p', '4p', '3p', '3k', '6k', 't', 't', '236p', '214p', 'pk'], k = z[Math.floor(R() * z.length)];
      if (k === 't') { c.t = 1; c.dx = R() < .5 ? 1 : 0; } else c.want = f.c.moves[k] && !(f.c.moves[k].pj) ? k : '5p'; this.t = 8 + L.react * R();
    } else if (r < L.aggr + .14) { this.hold = { dx: -1 }; this.t = 12 + R() * 14; } else { this.hold = R() < .5 ? { g: 1 } : {}; this.t = 8 + R() * 14; }
    return c;
  }
}
