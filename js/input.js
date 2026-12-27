// 키보드(한글 입력 상태에서도 동작), 게임패드, 터치
const B = ['u', 'd', 'l', 'r', 'p', 'k', 'g', 't', 's'];
export const KEYS = {
  solo: { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', KeyS: 'p', KeyD: 'k', KeyA: 'g', KeyF: 't', Space: 's', KeyG: 's' },
  p1: { KeyW: 'u', KeyS: 'd', KeyA: 'l', KeyD: 'r', KeyF: 'p', KeyG: 'k', KeyH: 'g', KeyT: 't', KeyY: 's' },
  p2: { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', Comma: 'p', Period: 'k', Slash: 'g', Semicolon: 't', Quote: 's', Numpad1: 'p', Numpad2: 'k', Numpad3: 'g', Numpad4: 't', Numpad5: 's' },
};
export class Input {
  constructor() {
    this.down = new Set(); this.hit = new Set(); this.touch = {}; this.thit = {}; this.onKey = null; this.active = false; this.rot = false;
    addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (this.onKey && this.onKey(e)) { e.preventDefault(); return; } if (/^(Arrow|Space|Slash|Quote)/.test(e.code) && this.active) e.preventDefault(); if (!e.repeat) { this.down.add(e.code); this.hit.add(e.code); } });
    addEventListener('keyup', e => this.down.delete(e.code)); addEventListener('blur', () => this.clear());
  }
  clear() { this.down.clear(); this.hit.clear(); this.touch = {}; this.thit = {}; }
  read(two) {
    const mk = map => { const o = {}; for (const c in map) if (this.down.has(c) || this.hit.has(c)) o[map[c]] = 1; return o; };
    const out = two ? [mk(KEYS.p1), mk(KEYS.p2)] : [mk(KEYS.solo), {}]; for (const b of B) if (this.touch[b] || this.thit[b]) out[0][b] = 1;
    let gi = 0; try { for (const g of navigator.getGamepads?.() || []) { if (!g || !g.connected || gi > 1) continue; const o = out[two ? gi : 0], b = i => g.buttons[i]?.pressed, [x, y] = g.axes; if (b(12) || y < -.5) o.u = 1; if (b(13) || y > .5) o.d = 1; if (b(14) || x < -.5) o.l = 1; if (b(15) || x > .5) o.r = 1; if (b(2)) o.p = 1; if (b(0)) o.k = 1; if (b(5) || b(7)) o.g = 1; if (b(1)) o.t = 1; if (b(3)) o.s = 1; gi++; } } catch { /* 막힌 환경 */ }
    this.hit.clear(); this.thit = {}; return out;
  }
  bindTouch(stick, knob, btns) {
    let id = null, cx = 0, cy = 0; const set = (sx, sy) => { const x = this.rot ? sy : sx, y = this.rot ? -sx : sy, d = Math.hypot(x, y), m = 46, k = d > m ? m / d : 1; knob.style.transform = `translate(${x * k}px,${y * k}px)`; const t = this.touch, p = { ...t }; t.u = t.d = t.l = t.r = 0; if (d > 14) { const a = Math.atan2(-y, x) / Math.PI * 180, w = c => Math.abs(((a - c + 540) % 360) - 180) < 67; if (w(0)) t.r = 1; if (w(180)) t.l = 1; if (w(90)) t.u = 1; if (w(-90)) t.d = 1; } for (const b of ['u', 'd', 'l', 'r']) if (t[b] && !p[b]) this.thit[b] = 1; };
    stick.addEventListener('pointerdown', e => { e.preventDefault(); if (id !== null) return; id = e.pointerId; try { stick.setPointerCapture(id); } catch { /* 무시 */ } const r = knob.parentElement.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; set(e.clientX - cx, e.clientY - cy); });
    stick.addEventListener('pointermove', e => { if (e.pointerId === id) set(e.clientX - cx, e.clientY - cy); }); const up = e => { if (e.pointerId === id) { id = null; set(0, 0); } }; stick.addEventListener('pointerup', up); stick.addEventListener('pointercancel', up);
    for (const el of btns) { const ks = el.dataset.b.split(''), on = e => { e.preventDefault(); ks.forEach(k => { this.touch[k] = 1; this.thit[k] = 1; }); el.classList.add('on'); try { navigator.vibrate?.(8); } catch { /* 무시 */ } }, off = () => { ks.forEach(k => { this.touch[k] = 0; }); el.classList.remove('on'); }; el.addEventListener('pointerdown', on); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(n, off); el.addEventListener('contextmenu', e => e.preventDefault()); }
  }
}
