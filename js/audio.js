// 소리도 전부 합성한다. 파일을 내려받지 않는다.
export class Sound {
  constructor() { this.vol = { sfx: .8, music: .5 }; this.ok = false; }
  start() {
    if (this.ok) { this.c.resume?.(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { const c = this.c = new AC(), cp = c.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 6; cp.connect(c.destination); this.s = c.createGain(); this.m = c.createGain(); this.s.connect(cp); this.m.connect(cp); const n = c.sampleRate, b = this.nb = c.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const sh = this.shape = c.createWaveShaper(), cu = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; cu[i] = Math.tanh(x * 3.2); } sh.curve = cu; sh.connect(this.s); this.ok = true; this.apply(); if (this.want) this.music(...this.want); } catch { this.ok = false; }
  }
  apply() { if (!this.ok) return; this.s.gain.value = this.vol.sfx; this.m.gain.value = this.vol.music * .55; }
  noise(dur, type, f0, f1, g, q = 1, at = 0, out) { const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.nb; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(a).connect(out || this.s); s.start(t, Math.random() * .8); s.stop(t + dur + .02); }
  tone(type, f0, f1, dur, g, at = 0, out, atk = 0) { const c = this.c, t = c.currentTime + at, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); if (atk) { a.gain.setValueAtTime(.001, t); a.gain.exponentialRampToValueAtTime(g, t + atk); } else a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(a).connect(out || this.s); o.start(t); o.stop(t + dur + .02); }
  play(n, k = 1) {
    if (!this.ok || !this.vol.sfx) return; const N = (...a) => this.noise(...a), O = (...a) => this.tone(...a), r = .92 + Math.random() * .16, sh = this.shape;
    switch (n) {
      case 'hit': N(.05, 'highpass', 2600 * r, 900, .5); N(.11, 'bandpass', 900 * r, 240, .9, 1.2, 0, sh); O('sine', 190 * r, 52, .15, .8); break;
      case 'big': N(.07, 'highpass', 3200 * r, 800, .7); N(.26, 'lowpass', 1800, 120, 1, 1, 0, sh); O('sine', 150 * r, 34, .4, 1.1); O('triangle', 260 * r, 46, .2, .6, 0, sh); N(.5, 'lowpass', 500, 60, .35, 1, .04); break;
      case 'whoosh': N(.15 * k, 'bandpass', 500 * r, 1900 * r, .17 * k, 1.6); break;
      case 'block': N(.06, 'bandpass', 1800 * r, 700, .55, 2); O('square', 330 * r, 150, .07, .16); O('sine', 120, 60, .1, .5); break;
      case 'parry': for (const [f, g] of [[1240, .22], [1864, .18], [2790, .13], [3720, .08]]) O('sine', f, f * .995, .75, g); N(.08, 'highpass', 5000, 3000, .5); O('sine', 160, 50, .25, .7); break;
      case 'quake': N(.7, 'lowpass', 420, 40, 1, 1, 0, sh); O('sine', 92, 26, .6, 1.1); break;
      case 'smash': for (let i = 0; i < 5; i++) N(.07, 'bandpass', 1200 + Math.random() * 1800, 500, .4, 3, i * .03 + Math.random() * .03); N(.25, 'lowpass', 1500, 200, .6); break;
      case 'step': N(.05, 'lowpass', 700, 200, .13); break; case 'land': N(.12, 'lowpass', 500, 90, .4); O('sine', 90, 45, .1, .35); break;
      case 'grab': N(.1, 'bandpass', 700, 1500, .4, 2); O('sine', 200, 90, .1, .4); break; case 'shoot': O('sawtooth', 260, 900, .2, .12); N(.3, 'bandpass', 700, 2600, .35, 1.4); break;
      case 'super': N(.7, 'bandpass', 250, 4200, .5, 1.3); O('sawtooth', 90, 640, .6, .14); O('sine', 70, 36, .6, .8); for (const f of [523, 784, 1046]) O('triangle', f, f, .7, .08, .1); break;
      case 'ult': N(1, 'bandpass', 180, 5200, .6, 1.1); O('sawtooth', 55, 440, .85, .2, 0, sh); O('sine', 60, 30, .9, 1); for (const [f, t] of [[392, 0], [523, .1], [659, .2], [1046, .32]]) O('square', f, f, .5, .06, t); break;
      case 'beam': N(.7, 'bandpass', 3000, 700, .6, .8); O('sawtooth', 700, 90, .6, .2, 0, sh); O('sine', 90, 40, .7, .9); break;
      case 'ko': O('sine', 130, 28, 1.5, 1.2); N(1.3, 'lowpass', 2600, 60, .9, 1, 0, sh); for (const f of [196, 293, 392, 587]) O('triangle', f, f * .99, 2, .13, .02); break;
      case 'bell': for (const [f, g] of [[880, .3], [1318, .16], [2217, .1], [2960, .06]]) for (const t of k > 1 ? [0, .22, .44] : [0]) O('sine', f, f, 1, g, t); N(.03, 'highpass', 4000, 3000, .3); break;
      case 'move': O('square', 620, 620, .04, .05); break; case 'ok': O('square', 520, 520, .05, .07); O('square', 1040, 1040, .12, .07, .05); N(.12, 'bandpass', 1200, 3000, .2); break; case 'back': O('square', 420, 260, .08, .06); break;
      case 'vanish': N(.28, 'bandpass', 2400, 300, .4, 2); O('sine', 900, 120, .2, .15); break; case 'round': N(.35, 'bandpass', 400, 2600, .4, 1); O('sine', 80, 40, .5, .9); for (const f of [294, 440, 587]) O('sawtooth', f, f, .5, .05); break;
      case 'cheer': if (k) { N(1.8, 'bandpass', 700, 1100, .22, .6); N(1.5, 'bandpass', 1500, 1200, .12, .8, .1); } break;
    }
  }
  music(bpm, root, mood) { // 16분음표 순서기
    this.want = [bpm, root, mood]; if (!this.ok) return; this.stop(true); const c = this.c, st = 60 / bpm / 4, f = n => 440 * 2 ** ((n - 69) / 12); let i = 0, next = c.currentTime + .08;
    const SC = [[0, 3, 5, 7, 10], [0, 2, 5, 7, 9], [0, 3, 5, 6, 10], [0, 1, 5, 7, 8], [0, 3, 5, 7, 10]][mood], PR = [[0, 0, -4, -2], [0, -3, 5, -5], [0, 0, 3, -2], [0, 1, 0, -2], [0, -4, -2, 3]][mood], K = ['x..x..x.x..x..x.', 'x.....x.x..x....', 'x..x.x..x.x..x.x', 'x.x...x.x.x..x..', 'x...x...x...x...'][mood], S = '....x.......x..x'; let seed = 7 + mood * 13; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, mel = Array.from({ length: 64 }, (_, k) => rnd() < (k % 4 === 0 ? .72 : .36) ? SC[rnd() * 5 | 0] + (rnd() < .3 ? 12 : 0) : null);
    const v = (type, n, len, g, cut, t, det = 0) => { const o = c.createOscillator(), F = c.createBiquadFilter(), a = c.createGain(); o.type = type; o.frequency.value = f(n); o.detune.value = det; F.type = 'lowpass'; F.frequency.setValueAtTime(cut, t); F.frequency.exponentialRampToValueAtTime(cut * .35, t + len); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(F).connect(a).connect(this.m); o.start(t); o.stop(t + len + .02); };
    const tick = () => { if (c.state !== 'running') { next = c.currentTime + .1; return; } while (next < c.currentTime + .14) { const at = next - c.currentTime, s = i % 16, bar = (i / 16 | 0), ch = PR[(bar / 2 | 0) % 4], full = mood < 4 && bar % 16 >= 4;
        if (K[s] === 'x') { this.tone('sine', 150, 42, .2, .95, at, this.m); } if (S[s] === 'x' && mood < 4) { this.noise(.15, 'bandpass', 1900, 900, .5, .8, at, this.m); this.tone('triangle', 220, 120, .09, .3, at, this.m); } if (s % 2 === 0) this.noise(.035, 'highpass', 8000, 7000, s % 4 === 2 ? .2 : .09, 1, at, this.m); if (mood === 1 && s % 8 === 6) this.tone('sine', 420, 200, .12, .3, at, this.m);
        if (s % 2 === 0 || rnd() < .2) v('sawtooth', root + ch - 12 + (s % 8 === 6 ? 12 : 0), st * 1.7, .32, 900, next); if (s === 0 && bar % 2 === 0) for (const d of [0, 7, 12]) { v('sawtooth', root + 12 + ch + d, st * 28, .05, 1500, next, -8); v('sawtooth', root + 12 + ch + d, st * 28, .05, 1500, next, 8); }
        const m = mel[i % 64]; if (m !== null && (full || mood === 4)) v(mood === 1 ? 'triangle' : 'square', root + 24 + ch + m, st * (mood === 1 ? 3.4 : 1.9), mood === 1 ? .2 : .075, 2800, next); next += st; i++; } }; this.iv = setInterval(tick, 40);
  }
  stop(keep) { clearInterval(this.iv); this.iv = 0; if (!keep) this.want = null; }
}
