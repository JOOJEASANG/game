import * as T from '../vendor/three.module.min.js';
import { ROSTER, ELEMENT, moveList } from './data.js';
import { Sim } from './sim.js';
import { AI, LEVELS } from './ai.js';
import { FighterView } from './view.js';
import { loadHuman } from './human.js';
import { FX } from './fx.js';
import { STRIKE } from './clips.js';
import { Stage, STAGES } from './stage.js';
import { Sound } from './audio.js';
import { Input } from './input.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], V = T.Vector3, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches; if (touch) document.body.classList.add('touch');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('gjt.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('gjt.' + k, JSON.stringify(v)); } catch { /* 저장 안 됨 */ } } };

const canvas = $('#view'), gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.toneMapping = T.NoToneMapping;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(36, 1, .1, 260), fx = new FX(scene), snd = new Sound(), inp = new Input();
const NR = ROSTER.length, human = {}, views = new Map(), face = {}; let stage = null, stageI = -1, sim = null, vs = [], ai = [null, null], mode = 'demo', acc = 0, screen = 'load', paused = false, shake = 0, zoom = 0, roll = 0, dpr = Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.6 : 2), diff = store.get('diff', 1), mute = store.get('mute', false), toon = store.get('toon', 1), dummy = 0, arcade = null, sel = null, cine = null, snap = 1, tempo = 1, ca = Math.PI / 2, cd = 5, ct = new V(0, 1, 0), time = 0;

const screen_ = globalThis.screen, app = $('#app'), scr = { w: innerWidth, h: innerHeight };
function size() {
  const W = innerWidth, H = innerHeight, rot = touch && H > W; inp.rot = rot; app.classList.toggle('rot', rot); scr.w = rot ? H : W; scr.h = rot ? W : H; app.style.cssText = rot ? `width:${H}px;height:${W}px;transform:translateX(${W}px) rotate(90deg)` : ''; // 휴대폰은 언제나 가로 화면
  gl.setPixelRatio(dpr); gl.setSize(scr.w, scr.h, false); cam.aspect = scr.w / scr.h; cam.fov = scr.w < scr.h ? 50 : 36; cam.updateProjectionMatrix();
}
addEventListener('resize', size);
function view(c, alt, slot) { const k = c.id + alt + slot; let v = views.get(k); if (!v) views.set(k, v = new FighterView(c, alt, human[c.id], toon)); return v; }
let env = null; function look3d() { // 그림체: 만화풍은 색을 그대로, 실사풍은 영화처럼 눌러서
  gl.toneMapping = toon ? T.NoToneMapping : T.ACESFilmicToneMapping; gl.toneMappingExposure = .92; if (!toon && !env) { const e = new T.Scene(), add = (x, y, z, w, h, c, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); }; e.add(new T.Mesh(new T.BoxGeometry(12, 8, 12), new T.MeshBasicMaterial({ color: '#3b414e', side: T.BackSide }))); add(0, 3.9, 0, 5, 5, '#fff2dd', 7); add(-5.9, 1, 0, 3, 4, '#7fb4ff', 5); add(5.9, 1, 2, 2, 4, '#ffb27a', 4); const g = new T.PMREMGenerator(gl); env = g.fromScene(e, .04).texture; g.dispose(); } scene.environment = toon ? null : env; scene.environmentIntensity = .5;
}
function setStage(i) { if (stageI === i) { stage.reset(); return; } stage?.dispose(); stage = new Stage(scene, i, fx); stageI = i; }
function setFight(a, b, o) {
  vs.forEach(v => scene.remove(v.group)); sim = new Sim(a, b, o); vs = [view(a, 0, 0), view(b, a === b ? 1 : 0, 1)]; vs.forEach((v, i) => { scene.add(v.group); v.group.visible = true; v.reset(i ? Math.PI : 0); }); fx.setPair(a, b); acc = 0; tempo = 1; ca = Math.PI / 2; cine = null; snap = 1; fx.clear(); stage?.reset(); gl.compile(scene, cam);
}
function music(i) { const s = i === undefined ? null : STAGES[i]; snd.music(...(s ? [s.bpm, s.root, s.mood] : [104, 45, 4])); }

// ---- 화면 전환
let shownAt = 0, busy = false; const show = n => { screen = n; shownAt = time; if (n !== 'fight') $('#say').innerHTML = ''; $$('.scr').forEach(s => s.classList.toggle('on', s.id === n)); $('#hud').classList.toggle('on', n === 'fight' || n === 'pause' || n === 'moves' && mode !== 'demo'); $('#pad').classList.toggle('on', n === 'fight'); inp.active = n === 'fight'; inp.clear(); cur(null); if (!touch && n !== 'fight') setTimeout(() => cur($$(`#${n} .nav, #${n} #grid button`).find(vis)), 0); };
const vis = e => e.offsetParent !== null; let curEl = null; function cur(e) { curEl?.classList.remove('cur'); curEl = e || null; if (curEl) { curEl.classList.add('cur'); curEl.focus({ preventScroll: true }); } }
function toTitle(keep) { mode = 'demo'; busy = false; paused = false; const r = () => ROSTER[Math.random() * NR | 0]; const a = r(); let b = r(); if (b === a) b = ROSTER[(ROSTER.indexOf(a) + 1 + (Math.random() * (NR - 1) | 0)) % NR]; setStage(Math.random() * 4 | 0); setFight(a, b, { need: 9 }); ai = [new AI(2), new AI(2)]; if (keep !== true) { show('title'); music(); } }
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
const labels = () => { $('#btnLook').textContent = toon ? '그림체 만화풍' : '그림체 실사풍'; $('#btnDiff').textContent = '난이도 ' + LEVELS[diff].n; for (const b of ['#btnSnd', '#pSnd']) $(b).textContent = mute ? '소리 끔' : '소리 켬'; snd.vol = mute ? { sfx: 0, music: 0 } : { sfx: .8, music: .5 }; snd.apply(); $('#pDummy').textContent = '상대 행동: ' + ['가만히', '가드', '컴퓨터'][dummy]; };
$('#btnDiff').onclick = () => { diff = (diff + 1) % 4; store.set('diff', diff); labels(); }; $('#btnSnd').onclick = $('#pSnd').onclick = () => { mute = !mute; store.set('mute', mute); labels(); };
$('#btnLook').onclick = () => { toon = toon ? 0 : 1; store.set('toon', toon); labels(); restyle(); };
$('#btnHow').onclick = () => show('how'); $('#howBack').onclick = () => show('title');

// ---- 캐릭터 고르기
const stat = ['힘', '속도', '기교']; function info(el, c, alt, who) { el.style.setProperty('--c', alt ? c.alt : c.color); el.innerHTML = `<p>${who}</p><h3>${c.name}</h3><p>${c.style}</p><p>${c.tag}</p><div class="st">${c.stat.map((v, i) => `<div style="--v:${v}">${stat[i]}<i></i></div>`).join('')}<div>기술 ${moveList(c).length + 3}개</div></div>`; }
function openSelect(m) { mode = m; sel = { step: 0, a: store.get('last', 0) % NR, b: 0 }; sel.b = (sel.a + 1 + (Math.random() * (NR - 1) | 0)) % NR; setStage(stageI < 0 ? 0 : stageI); preview(); show('select'); stepSel(); }
function preview() { const a = ROSTER[sel.a], b = ROSTER[sel.b]; const w = sim && sim.preview && sim.f[0].c === a && sim.f[1].c === b; if (!w) { setFight(a, b, {}); sim.preview = 1; sim.phase = 'preview'; sim.events.length = 0; } vs[1].group.visible = sel.step > 0; }
function stepSel() {
  const s = sel.step, two = mode === 'two'; $('#selttl').textContent = s === 2 ? '무대 선택' : s === 1 ? (two ? '2P 캐릭터 선택' : '상대 선택') : (two ? '1P 캐릭터 선택' : '캐릭터 선택'); $('#grid').style.display = s === 2 ? 'none' : ''; $('#stages').style.display = s === 2 ? 'grid' : ''; $('#infR').style.display = s ? '' : 'none';
  info($('#infL'), ROSTER[sel.a], 0, two ? '1P' : '나'); info($('#infR'), ROSTER[sel.b], sel.a === sel.b, two ? '2P' : '상대'); preview(); if (!touch) cur(s === 2 ? $('#stages .nav') : $$('#grid button')[s ? sel.b : sel.a]); else { cur(null); $$('#grid button').forEach((b, i) => b.classList.toggle('cur', i === (s ? sel.b : sel.a))); }
}
function hover(i) { if (sel.step > 1) return; const k = sel.step ? 'b' : 'a'; if (sel[k] === i) return; sel[k] = i; info(sel.step ? $('#infR') : $('#infL'), ROSTER[i], sel.step && sel.a === sel.b, mode === 'two' ? (sel.step ? '2P' : '1P') : sel.step ? '상대' : '나'); preview(); if (touch) $$('#grid button').forEach((b, j) => b.classList.toggle('cur', j === i)); }
function choose(i) {
  if (busy) return;
  if (touch && (sel.step ? sel.b : sel.a) !== i) { hover(i); snd.play('move'); return; } hover(i); snd.play('grab'); const f = sim.f[sel.step]; f.set('win'); fx.burst(f.x, 1, f.z, f.c.el, .5);
  if (!sel.step) { store.set('last', sel.a); if (mode === 'arcade') { arcade = { me: sel.a, n: 0, order: ROSTER.map((_, j) => j).filter(j => j !== sel.a).sort(() => Math.random() - .5) }; busy = true; setTimeout(nextArcade, 650); return; } } sel.step++; if (sel.step === 2 && mode === 'train') { busy = true; setTimeout(() => begin(ROSTER[sel.a], ROSTER[sel.b], stageI), 500); return; } stepSel();
}
$('#select .back').onclick = () => { if (busy) return; if (sel.step) { sel.step--; sim.f.forEach(f => f.set('idle')); stepSel(); } else toTitle(); };
function begin(a, b, st) {
  busy = true; wipe(() => { busy = false; setStage(st); setFight(a, b, { need: 2, time: 60, train: mode === 'train' }); ai = [null, mode === 'cpu' ? new AI(diff) : mode === 'arcade' ? new AI(Math.min(3, diff + (arcade.n > 2 ? 1 : 0))) : null]; hudInit(); paused = false; show('fight'); music(st); $('#tip').textContent = mode === 'two' ? '1P 이동 WASD, F 손, G 발, H 가드, T 잡기, Y 필살    2P 이동 방향키, , 손, . 발, / 가드, ; 잡기, \' 필살' : '← → 이동   S 손   D 발   A 가드   F 잡기   Space 필살   Esc 기술표'; });
}
function nextArcade() { begin(ROSTER[arcade.me], ROSTER[arcade.order[arcade.n]], arcade.n % 4); }
function wipe(f) { const w = $('#wipe'); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); setTimeout(f, 290); }

// ---- 멈춤, 기술표
function pause(on) { if (on && screen !== 'fight') return; paused = on; if (on) { $('#pDummy').style.display = mode === 'train' ? '' : 'none'; $('#pSel').style.display = mode === 'arcade' ? 'none' : ''; show('pause'); } else show('fight'); }
$('#clock').onclick = () => pause(true); $('#pGo').onclick = () => pause(false); $('#pHome').onclick = () => toTitle(); $('#pSel').onclick = () => openSelect(mode); $('#pDummy').onclick = () => { dummy = (dummy + 1) % 3; ai[1] = dummy === 2 ? new AI(diff) : null; labels(); };
$('#pMoves').onclick = () => { const c = sim.f[0].c; $('#mvttl').textContent = `${c.name} 기술표`; const lv = { H: '상단', M: '중단', L: '하단', T: '잡기' }, li = (a, b, d, k = '') => `<div class="${k}"><b>${a}</b><span>${b}</span><small>${d}</small></div>`; $('#mvlist').innerHTML = li('필살 (기 2칸)', c.ult.n, '초필살기', 'hot') + li('↓필살 (기 1칸)', c.moves.sp1.nm, lv[c.moves.sp1.lv] + ' ' + c.moves.sp1.d, 'hot') + li('잡기', c.tn[0], '잡기') + li('→잡기', c.tn[1], '잡기') + moveList(c).filter(m => m.id !== 'sp1').map(m => li(m.cmd, m.m.nm, `${m.m.pj ? '원거리' : lv[m.m.lv]} ${m.m.d}`, m.sub ? 'sub' : '')).join(''); show('moves'); $('#mvlist').scrollTop = 0; }; $('#mvBack').onclick = () => show('pause');

// ---- 대전 표시
const H = ['L', 'R'].map(s => { const e = $('.side.' + s); return { e, img: e.querySelector('img'), nm: e.querySelector('b'), pips: e.querySelector('.pips'), hp: e.querySelector('.hp'), now: e.querySelector('.now'), lag: e.querySelector('.lag'), ki: e.querySelector('.ki'), kis: e.querySelectorAll('.ki i'), call: e.querySelector('.call'), combo: $('.combo.' + s), cb: $('.combo.' + s + ' b'), cs: $('.combo.' + s + ' span'), cd: $('.combo.' + s + ' small'), n: 0, off: 0 }; });
function hudInit() { sim.f.forEach((f, i) => { const h = H[i]; h.e.style.setProperty('--c', f.alt ? f.c.alt : f.c.color); h.img.src = face[f.c.id]; h.nm.textContent = f.c.name; h.combo.classList.remove('on'); h.n = 0; h.v = {}; }); $('#say').innerHTML = ''; }
function hud() {
  sim.f.forEach((f, i) => { const h = H[i], v = h.v, p = Math.max(0, f.hp / f.c.hp).toFixed(3); if (v.p !== p) { v.p = p; h.now.style.transform = h.lag.style.transform = `scaleX(${p})`; h.hp.classList.toggle('low', p < .25); } const g = Math.round(f.gauge); if (v.g !== g) { v.g = g; h.kis[0].style.setProperty('--f', clamp(g, 0, 100) + '%'); h.kis[1].style.setProperty('--f', clamp(g - 100, 0, 100) + '%'); h.ki.className = 'ki ' + (g >= 200 ? 'f2' : g >= 100 ? 'f1' : ''); } if (v.w !== f.wins) { v.w = f.wins; h.pips.innerHTML = Array.from({ length: sim.o.need }, (_, k) => `<i class="${k < f.wins ? 'w' : ''}"></i>`).join(''); }
    const o = sim.f[1 - i]; if (o.combo > 1 && o.combo !== h.n) { h.n = o.combo; h.cb.textContent = o.combo; h.cs.textContent = '연타'; h.cd.textContent = `피해 ${Math.round(o.comboDmg)}`; h.combo.classList.add('on'); h.combo.classList.remove('pop'); void h.combo.offsetWidth; h.combo.classList.add('pop'); h.off = time + 1.3; } if (o.combo === 0) h.n = 0; if (h.off && time > h.off && h.n === 0) { h.off = 0; h.combo.classList.remove('on'); } });
  const s = sim.o.train ? '∞' : Math.ceil(sim.clock / 60); if (hud.s !== s) { hud.s = s; $('#clock b').textContent = s; $('#clock').classList.toggle('hot', s <= 10); }
}
function call(i, t) { if (mode === 'demo') return; const e = H[i].call; e.textContent = t; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
function say(t, k = '', d = 1.1) { if (mode === 'demo') return; $('#say').innerHTML = `<b class="${k}" style="--d:${d}s"></b>`; $('#say b').textContent = t; }
function flash(a, c = '#fff', ms = 160) { if (calm) return; $('#flash').animate([{ opacity: a, background: c }, { opacity: 0, background: c }], { duration: ms, easing: 'ease-out' }); }
const bump = v => { shake = Math.max(shake, calm ? v * .25 : v); };

// ---- 전투 사건 -> 이펙트와 소리
function on(e) {
  const f = e.i !== undefined && e.i >= 0 ? sim.f[e.i] : null, quiet = mode === 'demo', P = (n, k) => { if (!quiet) snd.play(n, k); };
  switch (e.t) {
    case 'round': cine = null; snap = 1; if (sim.round > 1) { ca = Math.PI / 2; zoom = shake = roll = 0; fx.clear(); vs.forEach((v, i) => v.reset(i ? Math.PI : 0)); stage.reset(); } say(sim.f[0].wins === sim.o.need - 1 && sim.f[1].wins === sim.o.need - 1 ? '마지막 라운드' : sim.o.train ? '연습' : `라운드 ${e.n}`, '', 1.05); P('round'); break;
    case 'fight': say('시작!', '', .7); P('bell'); break;
    case 'hit': fx.hit(e); P(e.big ? 'big' : 'hit'); bump(e.big ? .2 : .06); if (e.big && !calm) roll = (Math.random() < .5 ? -1 : 1) * (e.counter ? .085 : .05); vs[e.i].flash = e.big ? .55 : .35; if (e.counter) { call(1 - e.i, '카운터!'); } if (e.big) { stage.hype = 1.6; zoom = Math.max(zoom, .5); } if (e.sp) flash(.35, ELEMENT[e.el][0]); break;
    case 'block': fx.block(e); P('block'); bump(e.big ? .07 : .02); break;
    case 'parry': fx.parry(e); P('parry'); call(e.i, '저스트 가드!'); flash(.45, '#ffe9a8', 220); zoom = 1; bump(.1); stage.hype = 1.5; break;
    case 'armor': fx.block({ ...e, big: 1 }); P('block'); vs[e.i].flash = .6; break;
    case 'swing': P('whoosh', e.big ? 1.6 : 1); break;
    case 'name': call(e.i, e.n); break;
    case 'super': fx.burst(f.x, 1, f.z, f.c.el, .8); P('super'); flash(.4, ELEMENT[f.c.el][0]); zoom = 1; break;
    case 'ult': P('ult'); cine = { k: 'intro', i: e.i, t: 0 }; if (!quiet) { const c = $('#cut'); c.className = ''; c.style.setProperty('--c', f.alt ? f.c.alt : f.c.color); c.querySelector('img').src = face[f.c.id]; c.querySelector('small').textContent = f.c.line; c.querySelector('b').textContent = e.n; void c.offsetWidth; c.className = 'on' + (e.i ? ' R' : ''); setTimeout(() => { c.className = ''; }, 960); } break;
    case 'ultHit': flash(.55); stage.hype = 6; P('big'); break;
    case 'final': if (e.beam) fx.p({ x: f.x, y: 1, z: f.z, life: .5, s0: 4, s1: .4, cell: 0, color: ELEMENT[f.c.el][1] }); P('super'); break;
    case 'finalHit': { const u = sim.f[e.i], b = u.c.ult.s[u.c.ult.s.length - 1].beam; if (b) { fx.shootBeam(u.x + u.fx * .6, e.y * .5 + .6, u.z + u.fz * .6, u.fx, u.fz, u.c.el, .42, .6); P('beam'); } fx.burst(e.x, e.y, e.z, u.c.el, 1.4); P('big'); flash(.6); bump(.42); break; }
    case 'burst': fx.burst(e.x, e.y, e.z, f.c.el, .9); P('super'); call(e.i, '탈출!'); flash(.4); bump(.18); break;
    case 'shoot': { const m = f.move; if (e.k === 'beam') { fx.shootBeam(f.x + f.fx * .3, 1.28 * f.c.scale, f.z + f.fz * .3, f.fx, f.fz, f.c.el); P('beam'); bump(.12); } else P('shoot'); break; }
    case 'quake': fx.quake(e.x, e.z, e.big); P('quake'); bump(e.big ? .26 : .13); if (stage.smash(e.x, e.z, e.big ? 1.9 : 1.2)) P('smash'); break;
    case 'pillar': fx.pillar(e.x, e.z, f.c.el); P('beam'); break;
    case 'splat': fx.quake(e.x, e.z, 0); fx.debris(e.x, e.y, e.z, 9, '#8a8494', .11); P('quake'); bump(.24); if (stage.smash(e.x, e.z, 1.5)) P('smash'); call(1 - e.i, '벽 꽝!'); stage.hype = 1.6; break;
    case 'bound': fx.quake(e.x, e.z, 0); P('quake'); bump(.14); break;
    case 'slam': fx.dust(e.x, e.z, 10, 1.3); P('land'); bump(.05); if (stage.smash(e.x, e.z, .9)) P('smash'); break;
    case 'launch': fx.ring(e.x, e.z, '#fff', 2, .35); fx.dust(e.x, e.z, 7, 1.2); break;
    case 'land': case 'jump': fx.dust(e.x, e.z, 4, .8); P('land'); break; case 'step': fx.dust(e.x, e.z, 3, .7); P('step'); break;
    case 'tech': fx.dust(e.x, e.z, 7); call(e.i, '낙법!'); break; case 'grab': fx.block(e); P('grab'); break; case 'break': fx.parry(e); P('block'); say('잡기 풀기', 'mid', .7); break;
    case 'whirl': fx.dust(e.x, e.z, 2, 1); P('whoosh', 1.4); break; case 'vanish': for (let i = 0; i < 12; i++) fx.p({ nor: i % 2, x: e.x, y: Math.random() * 1.7, z: e.z, vx: Math.random() - .5, vy: Math.random(), vz: Math.random() - .5, life: .5, s0: .5, s1: 1, cell: 3, color: i % 2 ? '#1a0a30' : '#7a24ff', a: .8 }); P('vanish'); break;
    case 'ko': cine = null; if (e.why === 'ko') { P('ko'); flash(.7, '#fff', 260); { const S = sim; setTimeout(() => { if (sim === S && screen === 'fight') say('결정타!', 'ko'); }, 650); } bump(.4); if (e.w >= 0) cine = { k: 'ko', i: e.w, t: 0 }; } else { say('시간 종료', '', 1.4); P('bell', 2); } stage.hype = 5; P('cheer', 1); break;
    case 'roundEnd': if (e.w >= 0) { cine = { k: 'win', i: e.w, t: 0 }; } else say('무승부', '', 1.6); break;
    case 'match': if (mode !== 'demo') result(e.w); else toTitle(true); break;
  }
}
function result(w) {
  const f = sim.f[w], me = w === 0, r = $('#rbtn'), btn = (t, fn) => { const b = document.createElement('button'); b.className = 'nav sm'; b.textContent = t; b.onclick = fn; r.append(b); }; r.innerHTML = ''; $('#rimg').src = face[f.c.id]; $('#result').style.setProperty('--c', f.alt ? f.c.alt : f.c.color); $('#rline').textContent = f.c.line; $('#rttl').textContent = `${f.c.name} 승리`;
  if (mode === 'arcade') { if (me) { arcade.n++; if (arcade.n >= NR - 1) { $('#rttl').textContent = '전원 격파!'; $('#rsub').textContent = `난이도 ${LEVELS[diff].n}, ${f.c.name}`; const d = store.get('clear', {}); d[f.c.id] = Math.max(d[f.c.id] || 0, diff + 1); store.set('clear', d); } else { $('#rsub').textContent = `${arcade.n}명 격파, ${NR - 1 - arcade.n}명 남음`; btn(`다음 상대: ${ROSTER[arcade.order[arcade.n]].name}`, nextArcade); } } else { $('#rsub').textContent = `${arcade.n}명 격파`; btn('이어서 다시 도전', nextArcade); } } else { $('#rsub').textContent = mode === 'two' ? `${w + 1}P 승리` : me ? '이겼습니다' : '아깝게 졌습니다'; btn('한 판 더', () => begin(sim.f[0].c, sim.f[1].c, stageI)); btn('캐릭터 다시 고르기', () => openSelect(mode)); } btn('처음으로', () => toTitle()); show('result');
}

// ---- 카메라
const cv = new V(), lv = new V(), damp = (p, t, v, st, dt) => { const w = 2 / st, x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x); for (const k of ['x', 'y', 'z']) { const d = p[k] - t[k], q = (v[k] + w * d) * dt; v[k] = (v[k] - w * q) * e; p[k] = t[k] + (d + q) * e; } }; // 출발과 멈춤이 부드러운 카메라
const cp = new V(), look = new V(), tp = new V();
function camera(dt) {
  const [a, b] = sim.f, pa = vs[0].pos, pb = vs[1].pos, mx = (pa.x + pb.x) / 2, mz = (pa.z + pb.z) / 2, sep = Math.hypot(pa.x - pb.x, pa.z - pb.z); let fov = scr.w < scr.h ? 50 : 36, cut = 0; const tv = Math.tan(fov * Math.PI / 360), th = tv * cam.aspect;
  const dx = (pb.x - pa.x) / (sep || 1), dz = (pb.z - pa.z) / (sep || 1); let nx = -dz, nz = dx; if (nx * Math.cos(ca) + nz * Math.sin(ca) < 0) { nx = -nx; nz = -nz; }
  if (sep > .25) { let d = Math.atan2(nz, nx) - ca; d = Math.atan2(Math.sin(d), Math.cos(d)); ca += d * Math.min(1, dt * 3.6); } sim.camF = { x: Math.cos(ca), z: Math.sin(ca) }; sim.camR = { x: Math.sin(ca), z: -Math.cos(ca) };
  if (screen === 'select') { const w = cam.aspect < 1.1, c = sel.step > 0; tp.set(0, w ? 1.75 : 1.28, w ? 7.2 : 5.1); look.set(c ? 0 : w ? -1.1 : -.55, w ? .35 : .62, 0); if (!c) tp.x = w ? -.7 : -.2; if (snap) { cp.copy(tp); ct.copy(look); snap = 0; } damp(cp, tp, cv, .3, dt); damp(ct, look, lv, .3, dt); cam.position.copy(cp); cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(ct); return; }
  if (cine && /win|ko/.test(cine.k) && sim.phase !== 'ko' && sim.phase !== 'over') { cine = null; snap = 1; } // 이긴 장면의 카메라가 다음 라운드까지 남지 않게
  if (snap) cut = 1;
  const S = sim.script, side = { x: Math.cos(ca), z: Math.sin(ca) };
  if (S && S.kind === 'ult') { // 초필살기: 장면마다 카메라가 바뀐다
    const st = S.u.s[S.n]; if (cine?.s !== st) { cine = { k: 'ult', s: st, t: 0 }; cut = 1; } cine.t += dt; const [az, el, d] = st.cam, A = (az + cine.t * 14) * Math.PI / 180, D = d * (st.end ? 1.12 - Math.min(.2, cine.t * .12) : 1) * (cam.aspect < 1 ? 2.1 : 1.32), E = el * Math.PI / 180; const sx = -S.fz, sz = S.fx, sg = sx * side.x + sz * side.z < 0 ? -1 : 1, o = vs[b === S.d ? 1 : 0].pos, me = vs[a === S.a ? 0 : 1].pos; look.set((o.x + me.x) / 2, Math.max(.85, (o.y + me.y) / 2 + .95), (o.z + me.z) / 2); tp.set(look.x + (-S.fx * Math.cos(A) + sx * sg * Math.sin(A)) * D * Math.cos(E), Math.max(.22, look.y + D * Math.sin(E)), look.z + (-S.fz * Math.cos(A) + sz * sg * Math.sin(A)) * D * Math.cos(E));
  } else if (cine?.k === 'intro' && sim.freeze > 0) { cine.t += dt; const f = sim.f[cine.i], p = vs[cine.i].pos, q = 1.9 - cine.t * .5; if (cine.t < dt * 1.5) cut = 1; look.set(p.x, 1.32 * f.c.scale, p.z); tp.set(p.x + f.fx * q + side.x * 1.35, 1.0 + cine.t * .35, p.z + f.fz * q + side.z * 1.35); if (cam.aspect < 1) tp.sub(look).multiplyScalar(1.6).add(look); }
  else if (cine?.k === 'win') { cine.t += dt; const f = sim.f[cine.i], p = vs[cine.i].pos, A = Math.min(1, cine.t * .6) * .8; if (cine.t < dt * 1.5) cut = 1; const D = 2.7 * (cam.aspect < 1 ? 1.7 : 1); look.set(p.x, 1.05 * f.c.scale, p.z); tp.set(p.x + (f.fx * (1 - A * .5) + side.x * (.55 + A * .3)) * D, .7 + A * .5, p.z + (f.fz * (1 - A * .5) + side.z * (.55 + A * .3)) * D); }
  else {
    if (cine && cine.k !== 'ko') { cine = null; cut = 1; } const h = Math.max(pa.y, pb.y), half = sep / 2 + 1, sc = S ? .86 : 1; let D = clamp(half / th, 4.75, cam.aspect < 1 ? 26 : 13) * sc + h * .6 - zoom * .7; if (cine?.k === 'ko') { cine.t += dt; D *= .78; } cd = cut ? D : lerp(cd, D, 1 - Math.exp(-dt * (S ? 6 : D > cd ? 9 : 2.5))); let A = ca; if (cine?.k === 'ko') A += Math.min(.7, cine.t * .35); if (mode === 'demo') A += Math.sin(time * .16) * .5; look.set(mx, 1.13 + h * .5, mz); if (mode === 'demo' && cam.aspect > 1.1) { look.x -= Math.sin(A) * 1.35; look.z += Math.cos(A) * 1.35; } tp.set(look.x + Math.cos(A) * cd, Math.max(.4, .82 + cd * .06 - h * .2 - (sim.slow < .9 ? .3 : 0)), look.z + Math.sin(A) * cd);
  }
  const free = !cine || cine.k === 'ko'; if (free) keepIn(tp, look, pa, pb, th, 1.25);
  snap = 0; if (cut) { cp.copy(tp); ct.copy(look); cv.set(0, 0, 0); lv.set(0, 0, 0); } else { const k = cine ? .17 : .13; damp(cp, tp, cv, k, dt); damp(ct, look, lv, k * .9, dt); }
  if (free) keepIn(cp, ct, pa, pb, th, .55);
  cam.position.copy(cp); if (shake > .002) { const q = time * 71, n = (a, b) => Math.sin(q * a) * .5 + Math.sin(q * b + 1.7) * .5; cam.position.x += n(1, 1.63) * shake * .5; cam.position.y += n(1.21, 1.87) * shake * .5; cam.position.z += n(.87, 1.49) * shake * .5; shake *= Math.exp(-dt * 8); } zoom *= Math.exp(-dt * 5); cam.fov = fov - zoom * 2.5; cam.updateProjectionMatrix(); cam.position.y = Math.max(.15, cam.position.y); cam.lookAt(ct); roll *= Math.exp(-dt * (sim.slow < .9 ? 1.6 : 5)); cam.rotateZ(roll); cam.updateMatrixWorld();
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
let last = 0, slowN = 0, avg = .0167, half = 0, odd = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = Math.min(.05, (now - last) / 1000 || .016); last = now; tick(raw); if (half) gl.shadowMap.needsUpdate = (odd ^= 1) === 1 || screen !== 'fight'; gl.render(scene, cam);
  if (screen === 'fight' && !paused && document.visibilityState === 'visible') { avg += (raw - avg) * (1 - Math.exp(-raw / .5)); if ((slowN += raw) > 1.1 && avg > .0195) { slowN = 0; avg = .0167; if (!half && dpr <= 1.3) { half = 1; gl.shadowMap.autoUpdate = false; } else if (dpr > .8) { dpr = Math.max(.75, dpr * .84); size(); } } } // 느린 기기는 화질을 낮춰서라도 부드러움을 지킨다
}
function tick(raw) {
  time += raw; const live = !paused && screen !== 'load', dt = live ? raw : 0; let al = 1;
  if (live) {
    if (sim.preview) { sim.f.forEach(f => { f.t += raw * 60; }); sim.tick++; }
    else {
      tempo = lerp(tempo, sim.slow, 1 - Math.exp(-raw * (sim.slow < tempo ? 26 : 7))); sim.tempo = tempo; acc += raw * 60 * tempo; let n = 0; // 느려졌다 빨라지는 것도 부드럽게
      while (acc >= 1 && n++ < 5) { acc--; const c = screen === 'fight' && mode !== 'demo' ? inp.read(mode === 'two') : [{}, {}]; for (const i of [0, 1]) if (ai[i]) c[i] = ai[i].think(sim, sim.f[i]); if (mode === 'train' && dummy === 1) c[1] = { rel: 1, g: 1, dy: sim.f[0].move?.lv === 'L' ? -1 : 0 }; if (sim.phase !== 'over') { sim.step(c); if (sim.phase === 'ko' && sim.pt === 243 && !sim.f.some(f => f.wins >= sim.o.need) && mode !== 'demo') wipe(() => {}); } const q = sim.events; sim.events = []; const S = sim; for (const e of q) { on(e); if (sim !== S) return; } }
      if (n >= 5) acc = 0; al = clamp(acc, 0, 1);
    }
  }
  sim.f.forEach((f, i) => { const v = vs[i]; v.update(f, al, dt, sim); if (sel && screen === 'select' && i && !sel.step) v.group.visible = false; if (!live) return;
    const m = f.state === 'script' && f.role === 'ua' && f.sc ? { c: f.sc.c, u: 1 } : f.state === 'move' ? f.move : null, ph = m ? (m.u ? (f.scT < f.sc.f[0] * .6 ? 0 : f.scT < f.sc.f[0] + f.sc.f[1] + 2 ? 1.2 : 3) : f.phase) : 0; if (m && ph > .5 && ph < 2.04 && sim.hitstop === 0) { const use = STRIKE[m.c]?.[0] || [m.limb || 'rh']; use.forEach((k, q) => { const T1 = v.tips[k]; if (T1) fx.trails[i * 2 + q].add(T1, tp.copy(T1).lerp(hub.copy(v.pos).setY(v.pos.y + (k[1] === 'f' || k[1] === 'k' ? .95 : 1.3) * f.c.scale), .5)); }); }
    if (m && v.spun !== f.anim && ph > .8 && f.state === 'move') { v.spun = f.anim; const big = m.d > 14, ft = v.tips.lf; if (SPIN.has(m.c)) fx.swirl(f.x, f.z, ELEMENT[f.c.el][0], big ? 16 : 9, .55); else if (big) fx.kick(ft.x, ft.z, f.fx, f.fz, 1); }
    if (m && (m.id === 'sp1' || m.ult || m.u) && Math.random() < .8) fx.aura(f.x, f.y, f.z, f.c.el, 2); if (sim.freeze > 20 && cine?.i === i) fx.charge(f.x, 1, f.z, f.c.el); if (f.rage && Math.random() < .25) fx.aura(f.x, f.y, f.z, 'fire', 1); if (m?.pj && f.t < m.f[0] && f.t > 4) fx.charge(f.x + f.fx * .5, 1.15, f.z + f.fz * .5, f.c.el);
  });
  if (live) for (const p of sim.proj) fx.projectile(p, sim.f[p.i].c.el, dt); fx.update(dt * (sim.freeze > 0 ? .8 : tempo), dt * tempo); stage.update(dt, cam.position, (sim.f[0].x + sim.f[1].x) / 2, (sim.f[0].z + sim.f[1].z) / 2); if (raw > 0) camera(raw * (paused ? 0 : 1) || .0001); if (screen !== 'title' && screen !== 'select') hudSafe();
}
const hudSafe = () => { if (mode !== 'demo' && !sim.preview && H[0].v) hud(); };
const hub = new V();
const SPIN = new Set(['tornado', 'k540', 'armad', 'comp', 'butter', 'hookK', 'helic', 'sweep', 'selb', 'bfist', 'lariat', 'cart', 'back', 'thigh', 'demR', 'demL']);

// ---- 시작
function portraits() { // 얼굴 사진은 3D 모델을 직접 찍어서 만든다
  const s = new T.Scene(), c = new T.PerspectiveCamera(20, 1, .1, 20), out = document.createElement('canvas'); out.width = out.height = 300; const x = out.getContext('2d'); s.environment = scene.environment; s.environmentIntensity = .5; s.add(new T.HemisphereLight('#fff4e8', '#6a4a6a', toon ? 1.2 : .5)); const k = new T.DirectionalLight('#fff4e4', 3.2); k.position.set(3, 3.4, 1.2); s.add(k); const b = new T.DirectionalLight('#8fc0ff', 2.6); b.position.set(-3, 2, -2); s.add(b);
  return i => { gl.setPixelRatio(1); gl.setSize(300, 300, false); gl.setClearColor(0, 0); const ch = ROSTER[i], v = view(ch, 0, 0); s.add(v.group); const f = { state: 'face', t: 0, anim: 0, x: 0, y: 0, z: 0, fx: 1, fz: 0, c: ch }; v.anim = 0; v.p1 = null; v.head = 0; v.bt = 99; v.flow.fresh = 1; v.flow0 = 0; v.m.reset(); v.update(f, 1, .016, { hitstop: 0, freeze: 0, slow: 1, tick: -1 }); const h = v.rig.pos.head.clone().multiplyScalar(ch.scale), q = ch.scale; c.position.set(h.x + 1.55 * q, h.y + .1 * q, h.z + .97 * q); c.lookAt(h.x + .03, h.y + .02 * q, h.z); gl.render(s, c); x.clearRect(0, 0, 300, 300); x.drawImage(canvas, 0, 0, 300, 300); face[ch.id] = out.toDataURL('image/png'); s.remove(v.group); };
}
function restyle() { // 그림체를 바꾸면 모델과 얼굴 사진을 다시 만든다
  vs.forEach(v => scene.remove(v.group)); views.forEach(v => v.dispose()); views.clear(); look3d(); const snap = portraits(); for (let i = 0; i < NR; i++) snap(i); size(); $$('#grid img').forEach((e, i) => { e.src = face[ROSTER[i].id]; }); const f = sim.f; vs = [view(f[0].c, 0, 0), view(f[1].c, f[1].alt ? 1 : 0, 1)]; vs.forEach(v => { scene.add(v.group); v.reset(v === vs[1] ? Math.PI : 0); });
}
async function boot() {
  const bar = p => { $('#loadbar').style.width = p + '%'; }, wait = () => new Promise(r => setTimeout(r, 0)); bar(8);
  try { await Promise.race([Promise.all([document.fonts.load('80px "Black Han Sans"', '결정타야간격투노래방국밥무도관찜질철물점끝까지간다한!버텨라내'), document.fonts.load('700 16px "Gothic A1"', '가')]), new Promise(r => setTimeout(r, 2500))]); } catch { /* 글꼴 없이 진행 */ }
  bar(14); let got = 0; await Promise.all(ROSTER.map(async c => { human[c.id] = await loadHuman(c.id); bar(14 + ++got * 9); })); look3d(); await wait(); const snap = portraits(); for (let i = 0; i < NR; i++) { snap(i); bar(68 + (i + 1) * 4); await wait(); } size();
  $('#grid').innerHTML = ROSTER.map((c, i) => `<button data-i="${i}" style="--c:${c.color}" aria-label="${c.name}, ${c.style}"><img src="${face[c.id]}" alt=""><b>${c.name}</b></button>`).join(''); $$('#grid button').forEach((b, i) => { b.onclick = () => choose(i); b.addEventListener('hover', () => hover(i)); if (!touch) b.onpointerenter = () => { cur(b); hover(i); }; });
  $('#stages').innerHTML = STAGES.map((s, i) => `<button class="nav" data-i="${i}"><b>${s.name}</b><small>${s.sub}</small></button>`).join(''); $$('#stages .nav').forEach((b, i) => { b.onclick = () => begin(ROSTER[sel.a], ROSTER[sel.b], i); const h = () => { if (stageI !== i) setStage(i); }; b.addEventListener('hover', h); if (!touch) b.onpointerenter = () => { cur(b); h(); }; });
  if (touch && document.fullscreenEnabled) { const b = $('#btnFull'); b.hidden = false; b.onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); await screen_.orientation?.lock?.('landscape'); } } catch { /* 막힌 환경에서는 돌려 그린 화면을 그대로 쓴다 */ } }; }
  inp.bindTouch($('#stick'), $('#stick i'), $$('#btns button')); labels(); bar(96); await wait(); toTitle(); requestAnimationFrame(frame);
}
boot().catch(e => { console.error(e); $('#loadmsg').textContent = '화면을 띄우지 못했습니다. 3D(WebGL)를 지원하는 브라우저에서 열어 주세요.'; });
if (location.hash === '#debug') window.__v = () => vs, window.__g = { get sim() { return sim; }, tick, gl, cam, scene, render: () => gl.render(scene, cam), begin, setMode: m => { mode = m; }, ROSTER, show, openSelect, get stage() { return stage; }, fx, get ai() { return ai; }, setAI: (i, l) => { ai[i] = l === null ? null : new AI(l); } };
