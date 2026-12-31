import * as T from '../vendor/three.module.min.js';
import { ROSTER, moveList } from './data.js';
import { Sim } from './sim.js';
import { AI, LEVELS } from './ai.js';
import { FighterView } from './view.js';
import { loadHuman, setAniso } from './human.js';
import { FX } from './fx.js';
import { STRIKE } from './clips.js';
import { Stage, STAGES, loadStage } from './stage.js';
import { Post } from './post.js';
import { Sound } from './audio.js';
import { Input } from './input.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], V = T.Vector3, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches; if (touch) document.body.classList.add('touch');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('hyt.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('hyt.' + k, JSON.stringify(v)); } catch { /* 저장 안 됨 */ } } };

const canvas = $('#view'), gl = new T.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' }); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.toneMapping = T.NoToneMapping; setAniso(Math.min(8, gl.capabilities.getMaxAnisotropy()));
// 화질 단계: 느리면 스스로 내려간다
const TIER = [{ refl: 0, dof: 0, msaa: 2, bloom: 3, shadow: 1024, dpr: 1, gore: 1024 }, { refl: 384, dof: 0, msaa: 4, bloom: 4, shadow: 1024, dpr: 1.35, gore: 1024 }, { refl: 640, dof: 1, msaa: 4, bloom: 5, shadow: 2048, dpr: 2, gore: 1024 }];
let tier = store.get('tier', touch ? 1 : 2), Q = TIER[tier];
const scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 1, .12, 160), post = new Post(gl), fx = new FX(scene), snd = new Sound(), inp = new Input();
const NR = ROSTER.length, human = {}, views = new Map(), face = Object.fromEntries(ROSTER.map(c => [c.id, `assets/face/${c.id}.webp`])); let stage = null, stageI = -1, sim = null, vs = [], ai = [null, null], mode = 'demo', acc = 0, screen = 'load', paused = false, shake = 0, zoom = 0, roll = 0, dpr = Math.min(devicePixelRatio || 1, Q.dpr), diff = store.get('diff', 1), mute = store.get('mute', false), gore = store.get('gore', 1), dummy = 0, arcade = null, sel = null, cine = null, snap = 1, tempo = 1, ca = Math.PI / 2, cd = 5, ct = new V(0, 1, 0), time = 0, focus = 5, beat = 0;

const screen_ = globalThis.screen, app = $('#app'), scr = { w: innerWidth, h: innerHeight };
function size() {
  const W = innerWidth, H = innerHeight, rot = touch && H > W; inp.rot = rot; app.classList.toggle('rot', rot); scr.w = rot ? H : W; scr.h = rot ? W : H; app.style.cssText = rot ? `width:${H}px;height:${W}px;transform:translateX(${W}px) rotate(90deg)` : ''; // 휴대폰은 언제나 가로 화면
  gl.setPixelRatio(dpr); gl.setSize(scr.w, scr.h, false); post.size(canvas.width, canvas.height, Q); cam.aspect = scr.w / scr.h; cam.fov = scr.w < scr.h ? 50 : 34; cam.updateProjectionMatrix();
}
addEventListener('resize', size);
const need = c => human[c.id] ? Promise.resolve() : loadHuman(c.id).then(h => { human[c.id] = h; });
function view(c, alt, slot, busy) { // 최근에 쓴 몸 여섯 벌만 들고 있는다
  const k = c.id + alt + slot; let v = views.get(k); if (v) views.delete(k); else { if (views.size > 5) for (const [q, o] of views) if (o !== busy && !vs.includes(o)) { o.dispose(); views.delete(q); break; } v = new FighterView(c, alt, human[c.id]); } views.set(k, v); return v;
}
async function setStage(i) { // 무대를 불러오고, 그 무대의 빛이 캐릭터에 비치게 한다
  const parts = await loadStage(i); if (stageI === i) { stage.reset(); return; } stage?.dispose(); stage = new Stage(scene, i, parts, Q); stageI = i; fx.setStage(stage); stage.gore.on = gore; const D = stage.def;
  const e = new T.Scene(), g = new T.PMREMGenerator(gl), hid = [stage.air, stage.rip, stage.ground].filter(Boolean); hid.forEach(o => { o.visible = false; }); stage.near.cam.value.set(0, 1.2, 0); stage.near.mid.value.set(0, 1.2, 0); e.background = new T.Color(D.amb[1]).multiplyScalar(.35); scene.remove(stage.group); stage.group.position.y = -1.2; e.add(stage.group); scene.environment?.dispose?.(); envT?.dispose(); envT = g.fromScene(e, .02, .05, 80); scene.environment = envT.texture; scene.environmentIntensity = D.env; g.dispose(); e.remove(stage.group); stage.group.position.y = 0; scene.add(stage.group); hid.forEach(o => { o.visible = true; });
}
let envT = null, lowK = 0;
function setFight(a, b, o) {
  vs.forEach(v => scene.remove(v.group)); sim = new Sim(a, b, o); const va = view(a, 0, 0); vs = [va, view(b, a === b ? 1 : 0, 1, va)]; vs.forEach((v, i) => { scene.add(v.group); v.group.visible = true; v.reset(i ? Math.PI : 0); v.m.heal(); v.m.uni.uGore.value = gore; v.rim = stage.def.rim[0]; }); acc = 0; tempo = 1; ca = Math.PI / 2; cine = null; snap = 1; fx.clear(); stage?.reset();
}
function music(i) { const s = i === undefined ? null : STAGES[i]; snd.music(...(s ? [s.bpm, s.root, s.mood] : [104, 45, 4])); }

// ---- 화면 전환
let shownAt = 0, busy = false; const show = n => { screen = n; shownAt = time; if (n !== 'fight') $('#say').innerHTML = ''; $$('.scr').forEach(s => s.classList.toggle('on', s.id === n)); $('#hud').classList.toggle('on', n === 'fight' || n === 'pause' || n === 'moves' && mode !== 'demo'); $('#pad').classList.toggle('on', n === 'fight'); inp.active = n === 'fight'; inp.clear(); cur(null); if (!touch && n !== 'fight') setTimeout(() => cur($$(`#${n} .nav, #${n} #grid button`).find(vis)), 0); };
const vis = e => e.offsetParent !== null; let curEl = null; function cur(e) { curEl?.classList.remove('cur'); curEl = e || null; if (curEl) { curEl.classList.add('cur'); curEl.focus({ preventScroll: true }); } }
function toTitle(keep) { mode = 'demo'; busy = false; paused = false; const pool = ROSTER.filter(c => human[c.id]); const a = pool[Math.random() * pool.length | 0]; const rest = pool.filter(c => c !== a); const b = rest[Math.random() * rest.length | 0] || a; setFight(a, b, { need: 9 }); ai = [new AI(2), new AI(2)]; if (keep !== true) { show('title'); music(); } }
inp.onKey = e => {
  snd.start(); if (screen === 'fight') { if (e.code === 'Escape' || e.code === 'KeyP') { pause(true); return true; } return false; }
  const list = $$(`#${screen} button`).filter(vis), d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
  if (d && list.length) { const a = (curEl && vis(curEl) ? curEl : list[0]).getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, bs = 1e9; for (const x of list) { if (x === curEl) continue; const r = x.getBoundingClientRect(), dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay, f = dx * d[0] + dy * d[1], s = Math.abs(dx * d[1]) + Math.abs(dy * d[0]); if (f < 6) continue; const k = f + s * 2.2; if (k < bs) { bs = k; best = x; } } if (best || !curEl) { cur(best || list[0]); snd.play('move'); curEl.dispatchEvent(new Event('hover')); } return true; }
  if (['Enter', 'Space', 'KeyS'].includes(e.code) && !e.repeat) { if (screen === 'result' && time - shownAt < .8) return true; (curEl && vis(curEl) ? curEl : list[0])?.click(); return true; } if (e.code === 'Escape') { $(`#${screen} .back, #${screen} #mvBack, #${screen} #howBack, #${screen} #pGo`)?.click(); return true; } return false;
};
addEventListener('pointerdown', () => snd.start(), true);
document.addEventListener('click', e => { if (e.target.closest('.nav')) snd.play('ok'); }); document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'fight') pause(true); });

// ---- 첫 화면
$$('#menu [data-mode]').forEach(b => b.onclick = () => openSelect(b.dataset.mode));
const labels = () => { for (const b of ['#btnGore', '#pGore']) $(b).textContent = gore ? '피 표현 켬' : '피 표현 끔'; $('#btnDiff').textContent = '난이도 ' + LEVELS[diff].n; for (const b of ['#btnSnd', '#pSnd']) $(b).textContent = mute ? '소리 끔' : '소리 켬'; snd.vol = mute ? { sfx: 0, music: 0 } : { sfx: .8, music: .5 }; snd.apply(); $('#pDummy').textContent = '상대 행동: ' + ['가만히', '가드', '컴퓨터'][dummy]; };
$('#btnDiff').onclick = () => { diff = (diff + 1) % 4; store.set('diff', diff); labels(); }; $('#btnSnd').onclick = $('#pSnd').onclick = () => { mute = !mute; store.set('mute', mute); labels(); };
$('#btnGore').onclick = $('#pGore').onclick = () => { gore = gore ? 0 : 1; store.set('gore', gore); fx.gore = gore; if (stage) { stage.gore.on = gore; if (!gore) stage.gore.clear(); } vs.forEach(v => { v.m.uni.uGore.value = gore; }); labels(); };
$('#btnHow').onclick = () => show('how'); $('#howBack').onclick = () => show('title');

// ---- 캐릭터 고르기
const stat = ['힘', '속도', '기교']; function info(el, c, alt, who) { el.style.setProperty('--c', alt ? c.alt : c.color); el.innerHTML = `<p>${who}</p><h3>${c.name}</h3><p>${c.style}</p><p>${c.tag}</p><div class="st">${c.stat.map((v, i) => `<div style="--v:${v}">${stat[i]}<i></i></div>`).join('')}<div>기술 ${moveList(c).length + 3}개</div></div>`; }
function openSelect(m) { mode = m; sel = { step: 0, a: store.get('last', 0) % NR, b: 0 }; sel.b = (sel.a + 1 + (Math.random() * (NR - 1) | 0)) % NR; preview(); show('select'); stepSel(); }
let pvN = 0; async function preview() { const n = ++pvN, a = ROSTER[sel.a], b = ROSTER[sel.b]; if (!human[a.id] || !human[b.id]) { $('#select').classList.add('wait'); await Promise.all([need(a), sel.step > 0 ? need(b) : 0]); if (n !== pvN || screen !== 'select') return; } $('#select').classList.remove('wait'); const q = human[b.id] ? b : a, w = sim && sim.preview && sim.f[0].c === a && sim.f[1].c === q; if (!w) { setFight(a, q, {}); sim.preview = 1; sim.phase = 'preview'; sim.events.length = 0; ai = [null, null]; } vs[1].group.visible = sel.step > 0; }
function stepSel() {
  const s = sel.step, two = mode === 'two'; $('#selttl').textContent = s === 2 ? '무대 선택' : s === 1 ? (two ? '2P 캐릭터 선택' : '상대 선택') : (two ? '1P 캐릭터 선택' : '캐릭터 선택'); $('#grid').style.display = s === 2 ? 'none' : ''; $('#stages').style.display = s === 2 ? 'grid' : ''; $('#infR').style.display = s ? '' : 'none';
  info($('#infL'), ROSTER[sel.a], 0, two ? '1P' : '나'); info($('#infR'), ROSTER[sel.b], sel.a === sel.b, two ? '2P' : '상대'); preview(); if (!touch) cur(s === 2 ? $('#stages .nav') : $$('#grid button')[s ? sel.b : sel.a]); else { cur(null); $$('#grid button').forEach((b, i) => b.classList.toggle('cur', i === (s ? sel.b : sel.a))); }
}
function hover(i) { if (sel.step > 1) return; const k = sel.step ? 'b' : 'a'; if (sel[k] === i) return; sel[k] = i; info(sel.step ? $('#infR') : $('#infL'), ROSTER[i], sel.step && sel.a === sel.b, mode === 'two' ? (sel.step ? '2P' : '1P') : sel.step ? '상대' : '나'); preview(); if (touch) $$('#grid button').forEach((b, j) => b.classList.toggle('cur', j === i)); }
function choose(i) {
  if (busy || sel.step > 1) return;
  if (touch && (sel.step ? sel.b : sel.a) !== i) { hover(i); snd.play('move'); return; } hover(i); snd.play('big'); const f = sim.f[sel.step]; if (f.c === ROSTER[sel.step ? sel.b : sel.a]) f.set('win'); shake = .06;
  if (!sel.step) { store.set('last', sel.a); if (mode === 'arcade') { arcade = { me: sel.a, n: 0, order: ROSTER.map((_, j) => j).filter(j => j !== sel.a).sort(() => Math.random() - .5) }; busy = true; setTimeout(nextArcade, 650); return; } } sel.step++; if (sel.step === 2 && mode === 'train') { busy = true; setTimeout(() => begin(ROSTER[sel.a], ROSTER[sel.b], stageI), 500); return; } stepSel();
}
$('#select .back').onclick = () => { if (busy) return; if (sel.step) { sel.step--; sim.f.forEach(f => f.set('idle')); stepSel(); } else toTitle(); };
function begin(a, b, st) {
  busy = true; const got = Promise.all([need(a), need(b), loadStage(st)]); wipe(async () => { try { await got; await setStage(st); } catch { busy = false; unwipe(); toTitle(); say('다시 시도해 주세요', 'mid', 2.4); return; } unwipe(); busy = false; setFight(a, b, { need: 2, time: 60, train: mode === 'train' }); ai = [null, mode === 'cpu' ? new AI(diff) : mode === 'arcade' ? new AI(Math.min(3, diff + (arcade.n > 2 ? 1 : 0))) : null]; hudInit(); paused = false; show('fight'); music(st); $('#tip').textContent = mode === 'two' ? '1P 이동 WASD, F 손, G 발, H 가드, T 잡기, Y 필살    2P 이동 방향키, , 손, . 발, / 가드, ; 잡기, \' 필살' : '← → 이동   S 손   D 발   A 가드   F 잡기   Space 필살   Esc 기술표'; });
}
function nextArcade() { begin(ROSTER[arcade.me], ROSTER[arcade.order[arcade.n]], arcade.n % 4); }
function wipe(f) { const w = $('#wipe'); w.className = 'in'; setTimeout(f, 330); }
function unwipe() { requestAnimationFrame(() => requestAnimationFrame(() => { $('#wipe').className = 'out'; })); }

// ---- 멈춤, 기술표
function pause(on) { if (on && screen !== 'fight') return; paused = on; if (on) { $('#pDummy').style.display = mode === 'train' ? '' : 'none'; $('#pSel').style.display = mode === 'arcade' ? 'none' : ''; show('pause'); } else show('fight'); }
$('#clock').onclick = () => pause(true); $('#pGo').onclick = () => pause(false); $('#pHome').onclick = () => toTitle(); $('#pSel').onclick = () => openSelect(mode); $('#pDummy').onclick = () => { dummy = (dummy + 1) % 3; ai[1] = dummy === 2 ? new AI(diff) : null; labels(); };
$('#pMoves').onclick = () => { const c = sim.f[0].c; $('#mvttl').textContent = `${c.name} 기술표`; const lv = { H: '상단', M: '중단', L: '하단', T: '잡기' }, li = (a, b, d, k = '') => `<div class="${k}"><b>${a}</b><span>${b}</span><small>${d}</small></div>`; $('#mvlist').innerHTML = li('필살 (기 2칸)', c.ult.n, '초필살기', 'hot') + li('↓필살 (기 1칸)', c.moves.sp1.nm, lv[c.moves.sp1.lv] + ' ' + c.moves.sp1.d, 'hot') + li('잡기', c.tn[0], '잡기') + li('→잡기', c.tn[1], '잡기') + moveList(c).filter(m => m.id !== 'sp1').map(m => li(m.cmd, m.m.nm, `${lv[m.m.lv]} ${m.m.d}`, m.sub ? 'sub' : '')).join(''); show('moves'); $('#mvlist').scrollTop = 0; }; $('#mvBack').onclick = () => show('pause');

// ---- 대전 표시
const H = ['L', 'R'].map(s => { const e = $('.side.' + s); return { e, img: e.querySelector('img'), nm: e.querySelector('b'), pips: e.querySelector('.pips'), hp: e.querySelector('.hp'), now: e.querySelector('.now'), lag: e.querySelector('.lag'), ki: e.querySelector('.ki'), kis: e.querySelectorAll('.ki i'), call: e.querySelector('.call'), combo: $('.combo.' + s), cb: $('.combo.' + s + ' b'), cs: $('.combo.' + s + ' span'), cd: $('.combo.' + s + ' small'), n: 0, off: 0 }; });
function hudInit() { sim.f.forEach((f, i) => { const h = H[i]; h.e.style.setProperty('--c', f.alt ? f.c.alt : f.c.color); h.img.src = face[f.c.id]; h.nm.textContent = f.c.name; h.combo.classList.remove('on'); h.n = 0; h.v = {}; }); $('#say').innerHTML = ''; }
function hud() {
  sim.f.forEach((f, i) => { const h = H[i], v = h.v, p = Math.max(0, f.hp / f.c.hp).toFixed(3); if (v.p !== p) { v.p = p; h.now.style.transform = h.lag.style.transform = `scaleX(${p})`; h.hp.classList.toggle('low', p < .25); } const g = Math.round(f.gauge); if (v.g !== g) { v.g = g; h.kis[0].style.setProperty('--f', clamp(g, 0, 100) + '%'); h.kis[1].style.setProperty('--f', clamp(g - 100, 0, 100) + '%'); h.ki.className = 'ki ' + (g >= 200 ? 'f2' : g >= 100 ? 'f1' : ''); } if (v.w !== f.wins) { v.w = f.wins; h.pips.innerHTML = Array.from({ length: sim.o.need }, (_, k) => `<i class="${k < f.wins ? 'w' : ''}"></i>`).join(''); }
    const o = sim.f[1 - i]; if (o.combo > 1 && o.combo !== h.n) { h.n = o.combo; h.cb.textContent = o.combo; h.cs.textContent = '연타'; h.cd.textContent = `피해 ${Math.round(o.comboDmg)}`; h.combo.classList.add('on'); h.combo.classList.remove('pop'); void h.combo.offsetWidth; h.combo.classList.add('pop'); h.off = time + 1.3; } if (o.combo === 0) h.n = 0; if (h.off && time > h.off && h.n === 0) { h.off = 0; h.combo.classList.remove('on'); } });
  const s = sim.o.train ? '∞' : Math.ceil(sim.clock / 60); if (hud.s !== s) { hud.s = s; $('#clock b').textContent = s; $('#clock').classList.toggle('hot', s <= 10); }
}
function call(i, t) { if (mode === 'demo') return; const e = H[i].call; e.textContent = t; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
function say(t, k = '', d = 1.1) { if (mode === 'demo' && !/다시/.test(t)) return; $('#say').innerHTML = `<b class="${k}" style="--d:${d}s"></b>`; $('#say b').textContent = t; }
function flash(a, c = '#fff', ms = 160) { if (calm) return; $('#flash').animate([{ opacity: a, background: c }, { opacity: 0, background: c }], { duration: ms, easing: 'ease-out' }); }
const bump = v => { shake = Math.max(shake, calm ? v * .25 : v); };

// ---- 전투 사건 -> 피, 소리, 화면
const pv2 = new V(), at = (x, y, z) => { pv2.set(x, y, z).project(cam); return [clamp(pv2.x * .5 + .5, 0, 1), clamp(pv2.y * .5 + .5, 0, 1)]; }, buzz = n => { if (touch && !calm && mode !== 'demo') navigator.vibrate?.(n); };
function on(e) {
  const f = e.i !== undefined && e.i >= 0 ? sim.f[e.i] : null, quiet = mode === 'demo', P = (n, k) => { if (!quiet) snd.play(n, k); };
  switch (e.t) {
    case 'round': cine = null; snap = 1; if (sim.round > 1) { ca = Math.PI / 2; zoom = shake = roll = 0; vs.forEach((v, i) => v.reset(i ? Math.PI : 0)); } say(sim.f[0].wins === sim.o.need - 1 && sim.f[1].wins === sim.o.need - 1 ? '마지막 판' : sim.o.train ? '연습' : `${e.n}판`, '', 1.05); P('round'); break;
    case 'fight': say('싸워라', '', .7); P('bell'); break;
    case 'hit': { const v = vs[e.i], o = sim.f[e.i], head = e.y - o.y > 1.27 * o.c.scale, low = e.lv === 'L', k = clamp(e.d / 22, .1, 1) * (e.big ? 1 : .7), hurt = 1 - o.hp / o.c.hp; fx.hit(e); P(e.big ? 'big' : 'hit', head ? 1 : 0); if (e.big && (e.counter || e.fin || e.d > 18)) P('bone'); if (Math.random() < .5 || e.big) P('grunt', o.c.id === 'dam' || o.c.id === 'luna' ? 1 : 0);
      if (!low && (head ? e.big || hurt > .22 || Math.random() < .3 : e.big && hurt > .3)) { fx.blood(e.x, e.y, e.z, e.dir.x, e.dir.z, k * (head ? 1 : .6) * (e.fin || e.counter ? 1.5 : 1)); if (head) v.m.wound('head', k); if (e.big || Math.random() < .3) v.m.wound('body', k * .7); if (Math.random() < .35) vs[1 - e.i].m.wound('body', .2); if (e.big && head) stage.gore.splat(e.x + e.dir.x * .7, e.z + e.dir.z * .7, .1 + k * .16); }
      v.jolt(e, head, k); stage.pop(e.x, e.y, e.z, '#ffe0bc', e.big ? 9 : 3.5); bump(e.big ? .15 : .045); if (!calm) { if (e.big) { roll = (Math.random() < .5 ? -1 : 1) * (e.counter ? .075 : .045); post.punch(...at(e.x, e.y, e.z), e.counter || e.fin ? 1 : .6); } else if (e.d > 7) post.punch(...at(e.x, e.y, e.z), .16); } v.flash = e.big ? .3 : .16; if (e.counter) call(1 - e.i, '받아치기'); if (e.big) { stage.hype = 1.6; zoom = Math.max(zoom, .55); P('cheer', stageI === 1 ? .5 : 0); buzz(35); } else buzz(10); break; }
    case 'block': fx.block(e); P('block'); bump(e.big ? .06 : .02); if (e.i >= 0) vs[e.i].jolt({ dir: { x: -sim.f[e.i].fx, z: -sim.f[e.i].fz } }, 0, .25); break;
    case 'parry': fx.parry(e); P('parry'); call(e.i, '흘려 막기'); post.punch(...at(e.x, e.y, e.z), .5); zoom = 1; bump(.06); stage.hype = 1.5; stage.pop(e.x, e.y, e.z, '#ffd890', 12); break;
    case 'armor': fx.hit({ ...e, dir: { x: 0, z: 0 } }); P('hit'); vs[e.i].flash = .3; break;
    case 'swing': P('whoosh', e.big ? 1.6 : 1); if (e.big && Math.random() < .6) P('kiai', f.c.id === 'dam' || f.c.id === 'luna' ? 1 : 0); break;
    case 'name': call(e.i, e.n); break;
    case 'super': P('kiai', f.c.id === 'dam' || f.c.id === 'luna' ? 1 : 0); P('boom'); fx.dust(f.x, f.z, 14, 1.5); zoom = 1; break;
    case 'brawl': P('boom'); P('parry'); fx.parry(e); post.punch(...at(e.x, e.y, e.z), .7); stage.hype = 6; say('난타전', 'mid', .8); $('#mash').classList.toggle('on', !quiet); cine = { k: 'brawl', t: 0, n: -1 }; break;
    case 'brawlEnd': $('#mash').classList.remove('on'); break;
    case 'ult': P('ult'); P('kiai', f.c.id === 'dam' || f.c.id === 'luna' ? 1 : 0); cine = { k: 'intro', i: e.i, t: 0 }; if (!quiet) { const c = $('#cut'); c.className = ''; c.style.setProperty('--c', f.alt ? f.c.alt : f.c.color); c.querySelector('img').src = face[f.c.id]; c.querySelector('small').textContent = f.c.line; c.querySelector('b').textContent = e.n; void c.offsetWidth; c.className = 'on' + (e.i ? ' R' : ''); setTimeout(() => { c.className = ''; }, 960); } break;
    case 'ultHit': stage.hype = 6; P('big'); bump(.12); break;
    case 'final': P('whoosh', 2); break;
    case 'finalHit': { const u = sim.f[e.i]; fx.blood(e.x, e.y, e.z, u.fx, u.fz, 1.8); stage.gore.splat(e.x + u.fx * .8, e.z + u.fz * .8, .34); P('big', 1); P('bone'); P('boom'); post.punch(...at(e.x, e.y, e.z), 1); bump(.3); buzz(80); break; }
    case 'burst': fx.dust(e.x, e.z, 14, 1.6); P('kiai', 0); P('boom'); call(e.i, '밀쳐 내기'); bump(.14); break;
    case 'quake': fx.quake(e.x, e.z, e.big); P('quake'); bump(e.big ? .2 : .1); break;
    case 'splat': fx.dust(e.x, e.z, 10, 1.2); fx.debris(e.x, e.y, e.z, 6, .05); fx.blood(e.x, e.y + .3, e.z, -e.nx, -e.nz, .6); vs[e.i].m.wound('body', .8); P('quake'); if (stageI === 1) P('fence'); bump(.2); call(1 - e.i, '벽에 처박기'); stage.hype = 1.6; break;
    case 'bound': fx.quake(e.x, e.z, 0); P('quake'); bump(.11); break;
    case 'slam': { fx.dust(e.x, e.z, 11, 1.2); P('fall'); bump(.05); const v = vs.reduce((a, b) => Math.hypot(a.pos.x - e.x, a.pos.z - e.z) < Math.hypot(b.pos.x - e.x, b.pos.z - e.z) ? a : b), g = sim.f[vs.indexOf(v)], u = v.m.uni.uDirt; u.value = Math.min(1, u.value + .22); if (gore && g.hp < g.c.hp * .55) { stage.gore.splat(e.x - g.fx * .75, e.z - g.fz * .75, .1 + .2 * (1 - g.hp / g.c.hp)); } break; }
    case 'launch': fx.dust(e.x, e.z, 7, 1.2); break;
    case 'land': case 'jump': fx.dust(e.x, e.z, 4, .8); P('land'); break; case 'step': fx.dust(e.x, e.z, 3, .7); P('step'); break;
    case 'tech': fx.dust(e.x, e.z, 7); call(e.i, '낙법'); break; case 'grab': fx.block(e); P('grab'); break; case 'break': fx.block(e); P('block'); say('풀었다', 'mid', .7); break;
    case 'whirl': fx.dust(e.x, e.z, 2, 1); P('whoosh', 1.4); break;
    case 'ko': cine = null; $('#mash').classList.remove('on'); if (e.why === 'ko') { P('ko'); P('bone'); post.punch(.5, .5, 1); bump(.3); buzz([60, 40, 120]); const L = sim.f.find(q => q.i !== e.w); if (L) { fx.blood(L.x, L.y + 1.45, L.z, -L.fx, -L.fz, 1.9); vs[L.i].m.wound('head', 1); } { const S = sim; setTimeout(() => { if (sim === S && screen === 'fight') say('쓰러졌다', 'ko'); }, 1150); } if (e.w >= 0) cine = { k: 'ko', i: e.w, t: 0, l: L?.i }; } else { say('시간 끝', '', 1.4); P('bell', 2); } stage.hype = 6; P('cheer', 1); break;
    case 'roundEnd': if (e.w >= 0) { cine = { k: 'win', i: e.w, t: 0 }; } else say('무승부', '', 1.6); break;
    case 'match': if (mode !== 'demo') result(e.w); else toTitle(true); break;
  }
}
function result(w) {
  const f = sim.f[w], me = w === 0, r = $('#rbtn'), btn = (t, fn) => { const b = document.createElement('button'); b.className = 'nav sm'; b.textContent = t; b.onclick = fn; r.append(b); }; r.innerHTML = ''; $('#rimg').src = face[f.c.id]; $('#result').style.setProperty('--c', f.alt ? f.c.alt : f.c.color); $('#rline').textContent = f.c.line; $('#rttl').textContent = `${f.c.name} 승리`;
  if (mode === 'arcade') { if (me) { arcade.n++; if (arcade.n >= NR - 1) { $('#rttl').textContent = '전원 격파'; $('#rsub').textContent = `난이도 ${LEVELS[diff].n}, ${f.c.name}`; const d = store.get('clear', {}); d[f.c.id] = Math.max(d[f.c.id] || 0, diff + 1); store.set('clear', d); } else { $('#rsub').textContent = `${arcade.n}명 격파, ${NR - 1 - arcade.n}명 남음`; btn(`다음 상대: ${ROSTER[arcade.order[arcade.n]].name}`, nextArcade); } } else { $('#rsub').textContent = `${arcade.n}명 격파`; btn('이어서 다시 도전', nextArcade); } } else { $('#rsub').textContent = mode === 'two' ? `${w + 1}P 승리` : me ? '이겼습니다' : '아깝게 졌습니다'; btn('한 판 더', () => begin(sim.f[0].c, sim.f[1].c, stageI)); btn('캐릭터 다시 고르기', () => openSelect(mode)); } btn('처음으로', () => toTitle()); show('result');
}

// ---- 카메라
const cv = new V(), lv = new V(), damp = (p, t, v, st, dt) => { const w = 2 / st, x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x); for (const k of ['x', 'y', 'z']) { const d = p[k] - t[k], q = (v[k] + w * d) * dt; v[k] = (v[k] - w * q) * e; p[k] = t[k] + (d + q) * e; } }; // 출발과 멈춤이 부드러운 카메라
const cp = new V(), look = new V(), tp = new V();
function camera(dt) {
  const S0 = sim.script; const [a, b] = sim.f, pa = vs[0].pos, pb = vs[1].pos, mx = (pa.x + pb.x) / 2, mz = (pa.z + pb.z) / 2, sep = Math.hypot(pa.x - pb.x, pa.z - pb.z); let fov = scr.w < scr.h ? 50 : 34, cut = 0; const tv = Math.tan(fov * Math.PI / 360), th = tv * cam.aspect;
  const dx = (pb.x - pa.x) / (sep || 1), dz = (pb.z - pa.z) / (sep || 1); let nx = -dz, nz = dx; if (nx * Math.cos(ca) + nz * Math.sin(ca) < 0) { nx = -nx; nz = -nz; }
  if (sep > .25) { let d = Math.atan2(nz, nx) - ca; d = Math.atan2(Math.sin(d), Math.cos(d)); ca += d * Math.min(1, dt * 3.6); } sim.camF = { x: Math.cos(ca), z: Math.sin(ca) }; sim.camR = { x: Math.sin(ca), z: -Math.cos(ca) };
  if (screen === 'select') { const w = cam.aspect < 1.1, c = sel.step > 0; tp.set(0, w ? 1.75 : 1.28, w ? 7.2 : 5.1); look.set(c ? 0 : w ? -1.1 : -.55, w ? .35 : .62, 0); if (!c) tp.x = w ? -.7 : -.2; if (snap) { cp.copy(tp); ct.copy(look); snap = 0; } damp(cp, tp, cv, .3, dt); damp(ct, look, lv, .3, dt); cam.position.copy(cp); cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(ct); focus = cam.position.distanceTo(hub.set(0, 1, 0)); return; }
  if (cine?.k === 'brawl' && !(S0 && S0.kind === 'brawl')) cine = null;
  if (cine && /win|ko/.test(cine.k) && sim.phase !== 'ko' && sim.phase !== 'over') { cine = null; snap = 1; } // 이긴 장면의 카메라가 다음 라운드까지 남지 않게
  if (snap) cut = 1;
  const S = sim.script, side = { x: Math.cos(ca), z: Math.sin(ca) };
  if (S && S.kind === 'ult') { // 초필살기: 장면마다 카메라가 바뀐다
    const st = S.u.s[S.n]; if (cine?.s !== st) { cine = { k: 'ult', s: st, t: 0 }; cut = 1; } cine.t += dt; const [az, el, d] = st.cam, A = (az + cine.t * 14) * Math.PI / 180, D = d * (st.end ? 1.12 - Math.min(.2, cine.t * .12) : 1) * (cam.aspect < 1 ? 2.1 : 1.32), E = el * Math.PI / 180; const sx = -S.fz, sz = S.fx, sg = sx * side.x + sz * side.z < 0 ? -1 : 1, o = vs[b === S.d ? 1 : 0].pos, me = vs[a === S.a ? 0 : 1].pos; look.set((o.x + me.x) / 2, Math.max(.85, (o.y + me.y) / 2 + .95), (o.z + me.z) / 2); tp.set(look.x + (-S.fx * Math.cos(A) + sx * sg * Math.sin(A)) * D * Math.cos(E), Math.max(.22, look.y + D * Math.sin(E)), look.z + (-S.fz * Math.cos(A) + sz * sg * Math.sin(A)) * D * Math.cos(E));
  } else if (S && S.kind === 'brawl' && cine?.k === 'brawl') { // 난타전: 가까이에서 돌며, 몇 합마다 반대쪽으로 끊는다
    cine.t += dt; const seg = S.B[S.n]?.fin ? 9 : S.n / 2 | 0; if (cine.n !== seg) { cine.n = seg; cine.t = 0; cut = 1; cine.a = [[.15, 1.35, 2.7], [-.62, 1.05, 2.5], [.62, 1.62, 2.5], [-.2, .72, 2.7], [.4, 1.3, 2.4]][seg % 5]; if (seg === 9) cine.a = [-.5, .6, 2.6]; } const [o, h, d] = cine.a, A = ca + o + cine.t * .22, D = d * (cam.aspect < 1.2 ? 1.5 : 1); look.set(mx, 1.22, mz); tp.set(mx + Math.cos(A) * D, h, mz + Math.sin(A) * D);
  } else if (cine?.k === 'ko' && cine.l !== undefined && sim.pt < 125) { // 마지막 한 방: 느린 화면으로 낮게 훑는다
    cine.t += dt; const L = vs[cine.l], W = vs[cine.i], seg = sim.pt < 26 ? 0 : 1; if (cine.n !== seg) { cine.n = seg; cut = 1; cine.t = 0; } const D = cam.aspect < 1.2 ? 1.6 : 1; if (!seg) { const A = ca + .32 + cine.t * .16; look.set(mx, 1.1 + L.pos.y * .5, mz); tp.set(mx + Math.cos(A) * (2.5 + sep * .45) * D, .55, mz + Math.sin(A) * (2.5 + sep * .45) * D); } else { const A = ca - .55 - cine.t * .12, q = .25; look.set(L.pos.x + (W.pos.x - L.pos.x) * q, .62 + L.pos.y * .6, L.pos.z + (W.pos.z - L.pos.z) * q); tp.set(look.x + Math.cos(A) * 3.1 * D, .36, look.z + Math.sin(A) * 3.1 * D); }
  } else if (cine?.k === 'intro' && sim.freeze > 0) { cine.t += dt; const f = sim.f[cine.i], p = vs[cine.i].pos, q = 1.9 - cine.t * .5; if (cine.t < dt * 1.5) cut = 1; look.set(p.x, 1.32 * f.c.scale, p.z); tp.set(p.x + f.fx * q + side.x * 1.35, 1.0 + cine.t * .35, p.z + f.fz * q + side.z * 1.35); if (cam.aspect < 1) tp.sub(look).multiplyScalar(1.6).add(look); }
  else if (cine?.k === 'win') { cine.t += dt; const f = sim.f[cine.i], p = vs[cine.i].pos, A = Math.min(1, cine.t * .6) * .8; if (cine.t < dt * 1.5) cut = 1; const D = 2.7 * (cam.aspect < 1 ? 1.7 : 1); look.set(p.x, 1.05 * f.c.scale, p.z); tp.set(p.x + (f.fx * (1 - A * .5) + side.x * (.55 + A * .3)) * D, .7 + A * .5, p.z + (f.fz * (1 - A * .5) + side.z * (.55 + A * .3)) * D); }
  else {
    if (cine && cine.k !== 'ko') { cine = null; cut = 1; } const h = Math.max(pa.y, pb.y), half = sep / 2 + .82, sc = S ? .86 : 1; let D = clamp(half / th, 3.75, cam.aspect < 1 ? 26 : 13) * sc + h * .6 - zoom * .7; if (cine?.k === 'ko') { cine.t += dt; D *= .78; } cd = cut ? D : lerp(cd, D, 1 - Math.exp(-dt * (S ? 6 : D > cd ? 9 : 2.5))); let A = ca; if (cine?.k === 'ko') A += Math.min(.7, cine.t * .35); if (mode === 'demo') A += Math.sin(time * .16) * .5; { const low = [a, b].some(f => f.state === 'down' || f.state === 'getup') || (S && S.kind === 'throw' && S.t > 18); lowK += ((low ? 1 : 0) - lowK) * Math.min(1, dt * 5); } look.set(mx, 1.04 + h * (.5 - lowK * .3) - lowK * .3, mz); if (mode === 'demo' && cam.aspect > 1.1) { look.x -= Math.sin(A) * 1.35; look.z += Math.cos(A) * 1.35; } tp.set(look.x + Math.cos(A) * cd, Math.max(.36, .7 + cd * .07 - h * .2 - (sim.slow < .9 ? .3 : 0)), look.z + Math.sin(A) * cd);
  }
  if (cine && stage.net) { // 철망 무대: 연출 카메라가 철망 밖이나 바로 앞에 놓이지 않게 안쪽으로 돌린다
    const R = 5.6, dx = tp.x - look.x, dz = tp.z - look.z, at = q => { const c = Math.cos(q), s = Math.sin(q); return [look.x + dx * c - dz * s, look.z + dx * s + dz * c]; };
    if (cut || cine.off === undefined) { let best = 0, br = 1e9; for (let i = 0; i <= 24; i++) { const q = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .26, r = Math.hypot(...at(q)); if (r < br - .01) { br = r; best = q; } if (r <= R) break; } cine.off = best; }
    [tp.x, tp.z] = at(cine.off); const r = Math.hypot(tp.x, tp.z); if (r > R) { tp.x *= R / r; tp.z *= R / r; }
  }
  const free = !cine; if (free) keepIn(tp, look, pa, pb, th, 1.05);
  snap = 0; if (cut) { cp.copy(tp); ct.copy(look); cv.set(0, 0, 0); lv.set(0, 0, 0); } else { const k = cine ? .17 : .13; damp(cp, tp, cv, k, dt); damp(ct, look, lv, k * .9, dt); }
  if (free) keepIn(cp, ct, pa, pb, th, .5);
  cam.position.copy(cp); { const h = calm ? 0 : .012 + (S ? .012 : 0), q = time; cam.position.x += (Math.sin(q * 1.7) + Math.sin(q * 2.9 + 1) * .6) * h; cam.position.y += (Math.sin(q * 2.1 + 2) + Math.sin(q * 3.7) * .5) * h; } if (shake > .002) { const q = time * 71, n = (a, b) => Math.sin(q * a) * .5 + Math.sin(q * b + 1.7) * .5; cam.position.x += n(1, 1.63) * shake * .5; cam.position.y += n(1.21, 1.87) * shake * .5; cam.position.z += n(.87, 1.49) * shake * .5; shake *= Math.exp(-dt * 8); } zoom *= Math.exp(-dt * 5); cam.fov = fov - zoom * 3; cam.updateProjectionMatrix(); cam.position.y = Math.max(.15, cam.position.y); cam.lookAt(ct); roll *= Math.exp(-dt * (sim.slow < .9 ? 1.6 : 5)); cam.rotateZ(roll + (calm ? 0 : Math.sin(time * .9) * .0035)); cam.updateMatrixWorld(); focus = Math.max(cam.position.distanceTo(hub.copy(pa).setY(1)), cam.position.distanceTo(hub.copy(pb).setY(1))); if (cine?.k === 'win' || cine?.k === 'intro') focus = cam.position.distanceTo(hub.copy(vs[cine.i].pos).setY(1));
}

// 두 선수가 언제나 화면 안에 있도록 중심을 옮기고, 모자라면 뒤로 물러난다
const kf = new V(), kr = new V(), kd = new V();
function keepIn(cp, ct, pa, pb, th, m) {
  kf.subVectors(ct, cp).normalize(); kr.set(-kf.z, 0, kf.x).normalize(); const x = [], z = []; for (const p of [pa, pb]) { kd.subVectors(p, cp); x.push(kd.dot(kr)); z.push(Math.max(.5, kd.x * kf.x + kd.z * kf.z)); }
  const lo = x[0] < x[1] ? 0 : 1, hi = 1 - lo, L = -z[lo] * th + m - x[lo], R = x[hi] - (z[hi] * th - m); // 왼쪽, 오른쪽으로 벗어난 양
  if (L <= 0 && R <= 0) return; const over = Math.max(0, (L + R) / 2), sh = L > 0 && R > 0 ? (R - L) / 2 : R > 0 ? Math.min(R, Math.max((R - L) / 2, 0)) : -Math.min(L, Math.max((L - R) / 2, 0));
  cp.addScaledVector(kr, sh); ct.addScaledVector(kr, sh); if (over > 0) { kf.y = 0; cp.addScaledVector(kf.normalize(), -over / th); }
}

// ---- 매 프레임
let last = 0, slowN = 0, avg = .0167;
function draw(raw) {
  stage.mirror(gl, cam, scene); const me = sim.f[0], low = screen === 'fight' && mode !== 'demo' && me.hp > 0 && me.hp < me.c.hp * .25 && sim.phase === 'fight' ? .55 + .45 * Math.sin(time * 5) : 0, D = stage.def;
  post.render(scene, cam, raw, { ex: D.ex, tint: D.tint, focus, range: screen === 'select' ? 1.1 : cine ? 1.3 : 2.2, time, low, mono: sim.phase === 'ko' && sim.slow < .5 ? .5 : 0 });
}
function frame(now) {
  requestAnimationFrame(frame); const raw = Math.min(.05, (now - last) / 1000 || .016); last = now; tick(raw); draw(raw);
  if (screen === 'fight' && !paused && document.visibilityState === 'visible') { avg += (raw - avg) * (1 - Math.exp(-raw / .5)); if ((slowN += raw) > 1.2 && avg > .0205) { slowN = 0; avg = .0167; if (dpr > 1.05) dpr = Math.max(1, dpr * .82); else if (tier > 0) { tier--; store.set('tier', tier); Q = TIER[tier]; if (!Q.refl) { stage.rt?.dispose(); stage.rt = null; stage.fu.hasR.value = 0; } } else if (dpr > .7) dpr *= .85; size(); } } // 느린 기기는 화질을 낮춰서라도 부드러움을 지킨다
}
function tick(raw) {
  time += raw; const live = !paused && screen !== 'load', dt = live ? raw : 0; let al = 1;
  if (live) {
    if (sim.preview) { sim.f.forEach(f => { f.t += raw * 60; }); sim.tick++; }
    else {
      tempo = lerp(tempo, sim.slow, 1 - Math.exp(-raw * (sim.slow < tempo ? 26 : 7))); sim.tempo = tempo; acc += raw * 60 * tempo; let n = 0; // 느려졌다 빨라지는 것도 부드럽게
      while (acc >= 1 && n++ < 5) { acc--; const c = screen === 'fight' && mode !== 'demo' ? inp.read(mode === 'two') : [{}, {}]; for (const i of [0, 1]) if (ai[i]) c[i] = ai[i].think(sim, sim.f[i]); if (mode === 'train' && dummy === 1) c[1] = { rel: 1, g: 1, dy: sim.f[0].move?.lv === 'L' ? -1 : 0 }; if (sim.phase !== 'over') { sim.step(c); if (sim.phase === 'ko' && sim.pt === 240 && !sim.f.some(f => f.wins >= sim.o.need) && mode !== 'demo') wipe(unwipe); } const q = sim.events; sim.events = []; const S = sim; for (const e of q) { on(e); if (sim !== S) return; } }
      if (n >= 5) acc = 0; al = clamp(acc, 0, 1);
    }
  }
  sim.f.forEach((f, i) => { const v = vs[i]; v.update(f, al, dt, sim); if (sel && screen === 'select' && i && !sel.step) v.group.visible = false; if (!live) return;
    const m = f.state === 'script' && f.role === 'ua' && f.sc ? { c: f.sc.c, u: 1 } : f.state === 'move' ? f.move : null, ph = m ? (m.u ? (f.scT < f.sc.f[0] * .6 ? 0 : f.scT < f.sc.f[0] + f.sc.f[1] + 2 ? 1.2 : 3) : f.phase) : 0; if (m && ph > .5 && ph < 2.04 && sim.hitstop === 0) { const use = STRIKE[m.c]?.[0] || [m.limb || 'rh']; use.forEach((k, q) => { const T1 = v.tips[k]; if (T1) fx.trails[i * 2 + q].add(T1, tp.copy(T1).lerp(hub.copy(v.pos).setY(v.pos.y + (k[1] === 'f' || k[1] === 'k' ? .95 : 1.3) * f.c.scale), .5)); }); }
    if (m && v.spun !== f.anim && ph > .8 && f.state === 'move') { v.spun = f.anim; const big = m.d > 14, ft = v.tips.lf; if (SPIN.has(m.c)) fx.swirl(f.x, f.z, big ? 9 : 5, .55); else if (big) fx.kick(ft.x, ft.z, f.fx, f.fz, 1); }
    const hp = f.hp / f.c.hp, sw = v.m.uni.uSweat; sw.value += (Math.min(1, .25 + (1 - hp) * .8 + (stage.def.air === 'rain' ? .35 : 0)) - sw.value) * Math.min(1, dt * .25); v.m.bleed(dt * tempo); if ((v.dripT = (v.dripT || 0) - dt * tempo) < 0) { v.dripT = .35 + Math.random() * 1.1; if (hp < .45 && !sim.preview && v.m.wounds[0]) fx.drip(v.tips.hd.x, v.tips.hd.y - .05, v.tips.hd.z); } if ((v.brT = (v.brT || 1) - dt) < 0) { v.brT = 1.1 + hp * 1.6; if (/palace|alley/.test(stage.def.id) && f.state !== 'down') fx.breath(v.tips.hd.x, v.tips.hd.y - .02, v.tips.hd.z, f.fx, f.fz); }
  });
  fx.update(dt * (sim.freeze > 0 ? .5 : tempo), dt * tempo); stage.update(dt * (sim.freeze > 0 ? .4 : Math.max(.35, tempo)), cam.position, (sim.f[0].x + sim.f[1].x) / 2, (sim.f[0].z + sim.f[1].z) / 2); if (raw > 0) camera(raw * (paused ? 0 : 1) || .0001); if (screen !== 'title' && screen !== 'select') hudSafe();
}
const hudSafe = () => { if (mode !== 'demo' && !sim.preview && H[0].v) hud(); };
const hub = new V();
const SPIN = new Set(['tornado', 'k540', 'armad', 'comp', 'butter', 'hookK', 'helic', 'sweep', 'selb', 'bfist', 'lariat', 'cart', 'ttan']);

// ---- 시작
async function shot(i, px = 384) { // 얼굴 사진 만들기(tools/faces.cjs 가 쓴다)
  const ch = ROSTER[i]; await need(ch); const s = new T.Scene(), c = new T.PerspectiveCamera(20, 1, .1, 20); s.environment = scene.environment; s.environmentIntensity = .55; const L = (col, k, x, y, z) => { const l = new T.DirectionalLight(col, k); l.position.set(x, y, z); s.add(l); }; L('#ffdcb8', 3.6, 3, 3.6, 2.2); L('#ff5a48', 5, -2.4, 1.6, -3); L('#6fa4ff', 4.5, -1.5, 2.4, 3.4);
  const v = new FighterView(ch, 0, human[ch.id]); s.add(v.group); const f = { state: 'face', t: 0, anim: 0, x: 0, y: 0, z: 0, fx: 1, fz: 0, c: ch, hp: 1 }; v.reset(0); v.m.uni.uSweat.value = .25; v.update(f, 1, .016, { hitstop: 0, freeze: 0, slow: 1, tick: -1 }); v.update(f, 1, .016, { hitstop: 0, freeze: 0, slow: 1, tick: -1 }); const p = [...v.cur]; p[3] = 14; p[4] = 4; p[5] = 0; p[6] = 4; p[7] = 0; p[8] = 8; p[9] = -2; p[10] = -10; p[12] = .02; p[13] = -.2; p[14] = -.36; p[15] = .02; p[16] = -.2; p[17] = .36; p[24] = -1; p[25] = 0; p[26] = -.4; p[27] = -1; p[28] = 0; p[29] = .4; v.m.rig.solve(p); v.m.apply(); v.m.reset(); v.m.lag(1);
  const h = v.m.rig.tip.hd.clone().applyMatrix4(v.m.root.matrixWorld), q = ch.scale; c.fov = ch.id === 'luna' ? 13.4 : 11; c.updateProjectionMatrix(); c.position.set(h.x + 1.75 * q, h.y - .02, h.z + .85 * q); c.lookAt(h.x - .06, h.y - .05 * q, h.z); px *= 3;
  gl.setPixelRatio(1); gl.setSize(px, px, false); gl.setRenderTarget(null); gl.setClearColor(0, 0); gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = .95; gl.render(s, c); const k = document.createElement('canvas'); k.width = k.height = px / 3; const x = k.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(canvas, 0, 0, px / 3, px / 3); const u = k.toDataURL('image/webp', .88); gl.toneMapping = T.NoToneMapping; v.dispose(); size(); return u;
}
async function boot() {
  const bar = p => { $('#loadbar').style.width = p + '%'; }; bar(6); fx.gore = gore; size();
  try { await Promise.race([Promise.all([document.fonts.load('80px "Hyeoltu Brush"', '혈투'), document.fonts.load('20px "Black Han Sans"', '가')]), new Promise(r => setTimeout(r, 2500))]); } catch { /* 글꼴 없이 진행 */ }
  bar(12); const i0 = +(/debug:(\d)/.exec(location.hash)?.[1] ?? Math.random() * 4 | 0), a = Math.random() * NR | 0, b = (a + 1 + (Math.random() * (NR - 1) | 0)) % NR; let got = 0; const up = () => bar(12 + ++got * 26); await Promise.all([setStage(i0).then(up), need(ROSTER[a]).then(up), need(ROSTER[b]).then(up)]);
  $('#grid').innerHTML = ROSTER.map((c, i) => `<button data-i="${i}" style="--c:${c.color}" aria-label="${c.name}, ${c.style}"><img src="${face[c.id]}" alt=""><b>${c.name}</b><small>${c.style}</small></button>`).join(''); $$('#grid button').forEach((b, i) => { b.onclick = () => choose(i); b.addEventListener('hover', () => hover(i)); if (!touch) b.onpointerenter = () => { cur(b); hover(i); }; });
  $('#stages').innerHTML = STAGES.map((s, i) => `<button class="nav" data-i="${i}"><img src="assets/stage/${s.id}_thumb.webp" alt=""><b>${s.name}</b><small>${s.sub}</small></button>`).join(''); $$('#stages .nav').forEach((b, i) => { b.onclick = () => { if (!busy) begin(ROSTER[sel.a], ROSTER[sel.b], i); }; if (!touch) b.onpointerenter = () => cur(b); });
  if (touch && document.fullscreenEnabled) { const b = $('#btnFull'); b.hidden = false; b.onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); await screen_.orientation?.lock?.('landscape'); } } catch { /* 막힌 환경에서는 돌려 그린 화면을 그대로 쓴다 */ } }; }
  inp.bindTouch($('#stick'), $('#stick i'), $$('#btns button')); labels(); bar(98); toTitle(); requestAnimationFrame(frame);
  if (!/debug/.test(location.hash)) for (const c of ROSTER) await need(c); // 첫 화면을 보는 동안 나머지를 미리 받아 둔다
}
boot().catch(e => { console.error(e); $('#loadmsg').textContent = '화면을 띄우지 못했습니다. 3D(WebGL)를 지원하는 브라우저에서 열어 주세요.'; });
if (/^#debug/.test(location.hash)) window.__g = { get sim() { return sim; }, get vs() { return vs; }, get stage() { return stage; }, get ai() { return ai; }, tick, draw, gl, cam, scene, post, fx, begin, setStage, setFight, shot, need, show, openSelect, ROSTER, on, setMode: m => { mode = m; }, setAI: (i, l) => { ai[i] = l === null ? null : new AI(l); }, size, set tier(t) { tier = t; Q = TIER[t]; size(); } };
