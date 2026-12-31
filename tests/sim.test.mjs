// 실행: node --test tests/
import test from 'node:test'; import assert from 'node:assert/strict';
import { ROSTER, moveList } from '../js/data.js'; import { Sim } from '../js/sim.js'; import { AI } from '../js/ai.js'; import { CLIP_NAMES, POSES, STRIKE, clipFor, THROWS, throwFor } from '../js/clips.js'; import { solve, makeRig } from '../js/anim.js';
const ready = s => { while (s.phase === 'ready') s.step([{}, {}]); s.events.length = 0; };
const run = (s, n, a = {}, b = {}) => { const ev = []; for (let i = 0; i < n; i++) { s.step([a, b]); ev.push(...s.events); s.events.length = 0; } return ev; };

test('캐릭터 8명, 기술마다 동작과 연계가 실제로 있다', () => {
  assert.equal(ROSTER.length, 8);
  for (const c of ROSTER) {
    const names = new Set(moveList(c).map(m => m.id)); assert.ok(names.size >= 24, c.name);
    for (const id in c.moves) { const m = c.moves[id]; assert.ok(CLIP_NAMES.includes(m.c), `${c.name} ${id}`); assert.ok(STRIKE[m.c], m.c); assert.ok(names.has(id), `${c.name} ${id} 는 쓸 방법이 없음`); for (const k in m.n || {}) assert.ok(c.moves[m.n[k]]); }
    for (const s of c.ult.s) assert.ok(CLIP_NAMES.includes(s.c) && POSES[s.v]);
    assert.ok(c.ult.s[c.ult.s.length - 1].end); for (const t of c.throws) assert.ok(THROWS[t]);
  }
});
test('모든 동작의 뼈대 계산이 정상이다', () => {
  const r = makeRig();
  for (const c of ROSTER) { for (const n of CLIP_NAMES) for (const k of clipFor(n, c.stance)) { solve(k.p, r); for (const b in r.pos) assert.ok(Number.isFinite(r.pos[b].x + r.pos[b].y + r.q[b].w), n); } for (const t in THROWS) for (const s of ['a', 'v']) for (const k of throwFor(t, c.stance, s)) solve(k.p, r); }
});
test('모든 기술이 가까이에서 맞고 제대로 끝난다', () => {
  for (const c of ROSTER) for (const id in c.moves) {
    if (id === 'jp' || id === 'jk') continue; const s = new Sim(c, ROSTER[0], {}); ready(s); s.f[0].gauge = 200; s.f[0].x = -.5; s.f[1].x = .5;
    s.step([{ rel: 1, want: id }, {}]); const ev = run(s, 260); assert.ok(ev.some(e => e.t === 'hit'), `${c.name} ${id} ${c.moves[id].nm} 헛침`); assert.ok(s.f[0].free, `${c.name} ${id} 멈춤 ${s.f[0].state}`); assert.ok(s.f[1].hp < s.f[1].c.hp); assert.ok(s.f[1].free, `${c.name} ${id} 상대 멈춤 ${s.f[1].state}`);
  }
});
test('손 버튼 연타만으로 연속기가 된다', () => {
  for (const c of ROSTER) { const s = new Sim(c, ROSTER[5], {}); ready(s); s.f[0].x = -.45; s.f[1].x = .45; let best = 0; for (let i = 0; i < 90; i++) { s.step([{ p: i % 6 < 3 }, {}]); best = Math.max(best, s.f[1].combo); } assert.ok(best >= 3, `${c.name} ${best}`); }
});
test('초필살기와 잡기가 끝까지 이어진다', () => {
  for (const c of ROSTER) for (const o of [ROSTER[6], ROSTER[1]]) {
    for (const [ctl, g] of [[{ s: 1 }, 200], [{ t: 1 }, 0], [{ rel: 1, dx: 1, t: 1 }, 0]]) { const s = new Sim(c, o, {}); ready(s); s.f[0].gauge = g; s.f[0].x = -.42; s.f[1].x = .42; s.step([ctl, {}]); run(s, 520); assert.ok(s.f[1].hp < o.hp - 20, `${c.name} ${JSON.stringify(ctl)} ${s.f[1].hp}`); assert.equal(s.script, null); assert.ok(s.f[0].free && s.f[1].free, `${s.f[0].state} ${s.f[1].state}`); }
  }
});
test('가드, 저스트 가드, 하단 판정', () => {
  const go = (id, b, at) => { const s = new Sim(ROSTER[0], ROSTER[5], {}); ready(s); s.f[0].x = -.5; s.f[1].x = .5; const ev = []; for (let i = 0; i < 40; i++) { s.step([i === 0 ? { rel: 1, want: id } : {}, i >= at ? b : {}]); ev.push(...s.events); s.events.length = 0; } return ev.map(e => e.t); };
  assert.ok(go('4k', { g: 1 }, 0).includes('block')); assert.ok(go('4k', { g: 1 }, 11).includes('parry')); assert.ok(go('2k', { g: 1 }, 0).includes('hit')); assert.ok(go('2k', { g: 1, d: 1 }, 0).includes('block')); assert.ok(go('3k', { d: 1, g: 1 }, 0).includes('hit')); assert.ok(!go('5p', { d: 1 }, 0).includes('hit'));
});
test('커맨드 입력: 아래, 앞대각, 앞 + 손', () => {
  const s = new Sim(ROSTER[1], ROSTER[0], {}); ready(s); run(s, 3, { d: 1 }); run(s, 3, { d: 1, r: 1 }); run(s, 2, { r: 1 }); s.step([{ r: 1, p: 1 }, {}]); run(s, 2, { r: 1 }); assert.equal(s.f[0].move?.id, '236p');
});
test('컴퓨터끼리 모든 조합으로 경기가 끝난다', () => {
  let ko = 0, time = 0;
  for (const a of ROSTER) for (const b of ROSTER) { const s = new Sim(a, b, { need: 1 }), A = new AI(2), B = new AI(2); let i = 0; for (; i < 60 * 90 && s.phase !== 'over'; i++) { s.step([A.think(s, s.f[0]), B.think(s, s.f[1])]); for (const e of s.events) if (e.t === 'ko') e.why === 'ko' ? ko++ : time++; s.events.length = 0; for (const f of s.f) assert.ok(Number.isFinite(f.x + f.y + f.z + f.hp) && Math.hypot(f.x, f.z) < 7); } assert.equal(s.phase, 'over', `${a.name} ${b.name} ${s.f[0].state} ${s.f[1].state}`); }
  assert.ok(ko > time, `ko ${ko} time ${time}`);
});
test('동시에 때리면 난타전이 벌어지고, 더 두드린 쪽이 마지막 한 방을 넣는다', () => {
  for (const c of ROSTER) for (const o of ROSTER) { const s = new Sim(c, o, {}); ready(s); s.brawlAt = 0; s.f[0].x = -.5; s.f[1].x = .5; const ev = []; for (let i = 0; i < 500; i++) { s.step([{ p: i === 0 || i % 4 === 0 && s.script }, { p: i === 0 }]); ev.push(...s.events); s.events.length = 0; if (i > 30 && !s.script) break; }
    assert.ok(ev.some(e => e.t === 'brawl'), `${c.name} ${o.name}`); assert.equal(ev.find(e => e.t === 'brawlEnd')?.i, 0); assert.equal(s.script, null); assert.ok(s.f[1].state === 'air', s.f[1].state); run(s, 200); assert.ok(s.f[0].free && s.f[1].free); }
});
