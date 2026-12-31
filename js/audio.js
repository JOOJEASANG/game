// 소리도 전부 합성한다. 파일을 내려받지 않는다. 타격음은 살 부딪는 소리, 몸통 울림, 뼈 소리를 겹쳐 만들고 공간 울림을 얹는다.
const LOUD = { hit: 1.7, bone: 5, whoosh: 5, block: 2.2, parry: 1.2, step: 5, land: 3, grab: 3, fall: 1.6, fence: 1.6, ult: .8, ko: .72, move: 8, back: 6, ok: 1.4, cheer: 1.3 };
export class Sound {
  constructor() { this.vol = { sfx: .85, music: .5 }; this.ok = false; this.last = {}; }
  start(ctx) {
    if (this.ok) { if (this.c.state === 'suspended') this.c.resume?.(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC && !ctx) return;
    try {
      const c = this.c = ctx || new AC(), cp = c.createDynamicsCompressor(); cp.threshold.value = -13; cp.ratio.value = 5; cp.attack.value = .002; cp.release.value = .14; cp.connect(c.destination); this.s = c.createGain(); this.m = c.createGain(); this.s.connect(cp); this.m.connect(cp);
      const n = c.sampleRate, b = this.nb = c.createBuffer(1, n * 2, n), d = b.getChannelData(0); for (let i = 0; i < n * 2; i++) d[i] = Math.random() * 2 - 1;
      const ir = c.createBuffer(2, n * 1.5 | 0, n); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); let lp = 0; for (let i = 0; i < q.length; i++) { const u = i / q.length; lp += ((Math.random() * 2 - 1) - lp) * (.5 - .42 * u); q[i] = lp * (1 - u) ** 3.2 * (i < n * .012 ? .2 : 1); } } const cv = this.rev = c.createConvolver(); cv.buffer = ir; const rg = c.createGain(); rg.gain.value = .55; cv.connect(rg); rg.connect(this.s); const mr = this.mrev = c.createConvolver(); mr.buffer = ir; const mg = c.createGain(); mg.gain.value = .5; mr.connect(mg); mg.connect(this.m);
      const sh = this.shape = c.createWaveShaper(), cu = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 256 - 1; cu[i] = Math.tanh(x * 2.6); } sh.curve = cu; const wet = c.createGain(); wet.gain.value = .4; sh.connect(this.s); sh.connect(wet); wet.connect(cv); this.ok = true; this.apply(); if (this.want) this.music(...this.want);
    } catch { this.ok = false; }
  }
  apply() { if (!this.ok) return; this.s.gain.value = this.vol.sfx; this.m.gain.value = this.vol.music * .6; }
  noise(dur, type, f0, f1, g, q = 1, at = 0, out, atk = 0) { const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.nb; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); if (atk) { a.gain.setValueAtTime(.0005, t); a.gain.exponentialRampToValueAtTime(g, t + atk); } else a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(f).connect(a).connect(out || this.s); s.start(t, Math.random() * 1.7); s.stop(t + dur + .02); }
  tone(type, f0, f1, dur, g, at = 0, out, atk = 0) { const c = this.c, t = c.currentTime + at, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); if (atk) { a.gain.setValueAtTime(.001, t); a.gain.exponentialRampToValueAtTime(g, t + atk); } else a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(a).connect(out || this.s); o.start(t); o.stop(t + dur + .02); }
  voice(f, dur, g, vow, at = 0) { // 짧은 기합과 신음: 거친 숨에 목청 울림을 섞는다
    const c = this.c, t = c.currentTime + at, src = c.createGain(), o = c.createOscillator(), a = c.createGain(), nz = c.createBufferSource(), ng = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * .86, t); o.frequency.linearRampToValueAtTime(f * 1.12, t + dur * .22); o.frequency.exponentialRampToValueAtTime(f * .6, t + dur); nz.buffer = this.nb; nz.loop = true; ng.gain.value = .55; o.connect(src); nz.connect(ng).connect(src);
    a.gain.setValueAtTime(.001, t); a.gain.exponentialRampToValueAtTime(g, t + .025); a.gain.setValueAtTime(g, t + dur * .3); a.gain.exponentialRampToValueAtTime(.001, t + dur); for (const [q, w, k] of vow) { const b = c.createBiquadFilter(), m = c.createGain(); b.type = 'bandpass'; b.frequency.value = q; b.Q.value = w; m.gain.value = k; src.connect(b).connect(m).connect(a); } a.connect(this.shape); o.start(t); nz.start(t, Math.random()); o.stop(t + dur + .02); nz.stop(t + dur + .02);
  }
  play(n, k = 1) {
    if (!this.ok || !this.vol.sfx) return; const now = this.c.currentTime; if (now - (this.last[n] ?? -9) < (/cheer/.test(n) ? .6 : /grunt|kiai/.test(n) ? .22 : .028)) return; this.last[n] = now; const G = LOUD[n] || 1, N = (d, t, a, b, g, ...z) => this.noise(d, t, a, b, g * G, ...z), O = (t, a, b, d, g, ...z) => this.tone(t, a, b, d, g * G, ...z), r = .9 + Math.random() * .2, sh = this.shape;
    switch (n) {
      case 'hit': N(.035, 'highpass', 2400 * r, 1200, .55); N(.09, 'bandpass', (k ? 1250 : 720) * r, 260, 1, .9, 0, sh); O('sine', 170 * r, 48, .16, .85); O('triangle', 320 * r, 90, .05, .4); break;
      case 'big': N(.03, 'highpass', 3000 * r, 1500, .9); N(.16, 'bandpass', (k ? 1500 : 820) * r, 180, 1.5, .7, 0, sh); N(.34, 'lowpass', 900, 70, 1.2, .8, .008, sh); O('sine', 128 * r, 30, .48, 1.25); O('triangle', 240 * r, 44, .16, .8, 0, sh); break;
      case 'bone': for (let i = 0; i < 4; i++) N(.018 + i * .006, 'bandpass', (2600 - i * 380) * r, 1300, .75 - i * .12, 4, .012 + i * .017 * r); O('square', 640 * r, 140, .035, .22, .01); break;
      case 'whoosh': N(.15 + .06 * k, 'bandpass', 380 * r, 1500 * r, .16 * k, 1.1, 0, null, .05); break;
      case 'block': N(.05, 'bandpass', 1500 * r, 600, .6, 1.4); N(.1, 'lowpass', 700, 140, .8, 1, 0, sh); O('sine', 130, 58, .12, .6); break;
      case 'parry': N(.05, 'highpass', 4200, 2600, .5); N(.12, 'bandpass', 2100, 700, .7, 1.2, 0, sh); O('sine', 150, 44, .34, .9); for (const [f, g] of [[1480, .09], [2230, .06], [3350, .035]]) O('sine', f, f * .99, .7, g, 0, this.rev); break;
      case 'boom': O('sine', 72, 26, 1.1, 1.2); N(.6, 'lowpass', 300, 40, .9, .8, 0, sh); break;
      case 'quake': N(.6, 'lowpass', 520, 40, 1.2, .8, 0, sh); O('sine', 88, 26, .55, 1.1); N(.25, 'bandpass', 1500, 500, .2, .7, .05); break;
      case 'fence': for (let i = 0; i < 9; i++) { const f = 1700 + Math.random() * 3400; O('sine', f, f * .98, .12 + Math.random() * .3, .05, Math.random() * .12); } N(.4, 'bandpass', 3400, 1800, .3, 2); break;
      case 'fall': N(.16, 'lowpass', 700, 70, 1, .8, 0, sh); O('sine', 105, 36, .24, .9); N(.3, 'bandpass', 1300, 380, .18, .7, .04); break;
      case 'grunt': this.voice((k ? 250 : 128) * r, .19 + Math.random() * .1, .5, k ? [[760, 5, 1], [1500, 7, .5], [2900, 8, .25]] : [[560, 5, 1], [1080, 7, .5], [2450, 8, .2]]); break;
      case 'kiai': this.voice((k ? 370 : 205) * r, .34, .5, k ? [[900, 5, 1], [1450, 6, .8], [3000, 8, .4]] : [[740, 5, 1], [1180, 6, .8], [2600, 8, .35]]); break;
      case 'step': N(.05, 'lowpass', 900, 200, .12); break; case 'land': N(.12, 'lowpass', 560, 90, .45); O('sine', 90, 45, .1, .4); break;
      case 'grab': N(.12, 'bandpass', 600, 1400, .45, 1.4); O('sine', 160, 70, .12, .5); break;
      case 'ult': N(1.1, 'bandpass', 200, 2600, .6, .8, 0, sh, .7); O('sine', 40, 78, 1, .9, 0, null, .6); break;
      case 'ko': O('sine', 118, 24, 1.8, 1.4); N(1.5, 'lowpass', 1800, 50, 1.1, .8, 0, sh); for (const f of [98, 147, 196]) O('sawtooth', f, f * .985, 2.2, .06, .02, this.rev); break;
      case 'bell': for (const t of k > 1 ? [0, .24, .48] : [0]) { for (const [f, g] of [[612, .32], [1236, .2], [1868, .13], [2790, .07], [3904, .04]]) O('sine', f, f * .999, 1.5, g, t); N(.02, 'highpass', 4000, 3000, .4, 1, t); } break;
      case 'round': O('sine', 82, 34, .8, 1.1); N(.2, 'lowpass', 700, 90, .8, 1, 0, sh); break;
      case 'cheer': { const g = .12 + k * .24, d = 1.1 + k * 1.6; N(d, 'bandpass', 620, 900, g, .7, 0, null, .18); N(d * .9, 'bandpass', 1300, 1050, g * .7, .9, .05, null, .2); N(d * .7, 'bandpass', 2500, 2100, g * .25, 1.2, .1, null, .2); if (k > .4) for (let i = 0; i < 4; i++) this.voice(170 + Math.random() * 190, .5 + Math.random() * .5, .05, [[700, 4, 1], [1200, 5, .7]], .1 + Math.random() * .5); break; }
      case 'move': N(.025, 'bandpass', 1500, 900, .22, 2); break; case 'ok': O('sine', 150, 48, .2, .8); N(.08, 'bandpass', 1300, 400, .5, 1, 0, sh); break; case 'back': N(.09, 'bandpass', 900, 300, .3, 1.5); break;
    }
  }
  bed(kind) { // 장소의 공기: 빗소리, 관중 웅성거림, 바람
    this.bedN?.forEach(x => { try { x.stop(); } catch { /* 이미 멈춤 */ } }); this.bedN = []; if (kind > 3) return; const c = this.c, L = [[[2600, .5, .11, 0], [700, .5, .05, 0], [6500, .8, .05, 0]], [[480, .9, .13, .5], [950, 1.1, .07, .8]], [[420, .8, .1, .13], [1100, 1.6, .03, .21]], [[330, .7, .1, .1], [1900, 1, .015, .17]]][kind];
    for (const [f, q, g, w] of L) { const s = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.nb; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; a.gain.value = g; s.connect(b).connect(a).connect(this.s); s.start(0, Math.random()); this.bedN.push(s); if (w) { const o = c.createOscillator(), og = c.createGain(); o.frequency.value = w; og.gain.value = g * .55; o.connect(og).connect(a.gain); const of = c.createGain(); of.gain.value = f * .25; o.connect(of).connect(b.frequency); o.start(); this.bedN.push(o); } }
  }
  music(bpm, root, mood) { // 큰북이 끌고 가는 싸움 음악. 16분음표 순서기
    this.want = [bpm, root, mood]; if (!this.ok) return; this.stop(true); this.bed(mood); const c = this.c, st = 60 / bpm / 4, f = n => 440 * 2 ** ((n - 69) / 12); let i = 0, next = c.currentTime + .08;
    const SC = [[0, 3, 5, 7, 10], [0, 1, 5, 7, 8], [0, 2, 5, 7, 9], [0, 3, 5, 7, 10], [0, 3, 5, 7, 10]][mood], PR = [[0, 0, -4, -2], [0, 0, 1, -2], [0, -3, 5, -5], [0, -4, 3, -2], [0, -4, -2, 0]][mood];
    const D = ['X..x..x.X.x...xx', 'X.xxX..xX.x.X.xx', 'X.....x.X..x....', 'X..xX...X..xX.x.', 'X.........x.....'][mood], R = ['....x.......x...', '..x...x...x..x.x', '..........x.....', '....x..x....x...', ''][mood]; let seed = 7 + mood * 13; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, mel = Array.from({ length: 64 }, (_, k) => rnd() < (k % 8 === 0 ? .7 : k % 2 ? .1 : .26) ? SC[rnd() * 5 | 0] + (rnd() < .3 ? 12 : 0) : null);
    const v = (type, n, len, g, cut, t, det = 0, atk = 0, wet = 0) => { const o = c.createOscillator(), F = c.createBiquadFilter(), a = c.createGain(); o.type = type; o.frequency.value = f(n); o.detune.value = det; F.type = 'lowpass'; F.frequency.setValueAtTime(cut, t); F.frequency.exponentialRampToValueAtTime(cut * .4, t + len); if (atk) { a.gain.setValueAtTime(.0005, t); a.gain.exponentialRampToValueAtTime(g, t + atk); } else a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(F).connect(a); a.connect(this.m); if (wet) a.connect(this.mrev); o.start(t); o.stop(t + len + .02); };
    const taiko = (at, g) => { this.tone('sine', 118, 44, .42, g, at, this.m); this.tone('triangle', 210, 70, .07, g * .4, at, this.m); this.noise(.09, 'lowpass', 900, 160, g * .45, 1, at, this.mrev); };
    const tick = () => { if (c.state !== 'running') { next = c.currentTime + .1; return; } if (next < c.currentTime - .5) next = c.currentTime + .05; while (next < c.currentTime + .14) { const at = Math.max(0, next - c.currentTime), s = i % 16, bar = i / 16 | 0, ch = PR[(bar / 2 | 0) % 4], full = bar % 12 >= 4, d = D[s];
        if (d === 'X') taiko(at, .95); else if (d === 'x' && (full || mood === 4)) taiko(at, .45); if (R[s] === 'x' && full) this.noise(.05, 'bandpass', 2300, 1500, .28, 1.6, at, this.mrev);
        if (mood !== 4 && mood !== 2 && s % 2 === 0) v('sawtooth', root + ch - 12 + (s === 14 && full ? 7 : 0), st * 1.5, .24, 420 + (full ? 380 : 0), next);
        if (s === 0 && bar % 2 === 0) for (const q of [0, 7, 12]) for (const e of [-7, 7]) v('sawtooth', root + ch + q, st * 31, .05, 620 + (full ? 400 : 0), next, e, st * 6, 1);
        const m = mel[i % 64]; if (m !== null && (full || mood === 4 || mood === 2)) v('triangle', root + 24 + ch + m, st * (mood === 2 || mood === 4 ? 7 : 3), .15, 2200, next, 0, 0, 1); if (s === 0 && bar % 12 === 4) { this.noise(1.4, 'bandpass', 5200, 3000, .16, .6, at, this.mrev); taiko(at, 1); } next += st; i++; } }; this.iv = setInterval(tick, 40);
  }
  stop(keep) { clearInterval(this.iv); this.iv = 0; this.bedN?.forEach(x => { try { x.stop(); } catch { /* 이미 멈춤 */ } }); this.bedN = []; if (!keep) this.want = null; }
}
