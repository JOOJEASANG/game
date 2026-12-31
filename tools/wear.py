"""캐릭터마다 무엇을 입는지."""
import numpy as np
from sew import *
from human import *

def buzz(s, x, w):
    """머리카락이 나는 두피. 양수면 안쪽"""
    e = s.J['eye']; h = s.J['head']; y = x[:, 1] - e[1]; X = x[:, 0] - e[0]; z = np.abs(x[:, 2])
    front = y - (.062 - .01 * ss(.02, .05, z)); side = np.minimum(y - (.012 - .06 * ss(-.07, -.12, X)), -.052 - X); return np.maximum(np.minimum(front, 1), side)
def ears(s, x): e = s.J['eye']; return np.minimum(1, np.maximum(np.abs(x[:, 1] - e[1] + .005) - .034, np.maximum(np.abs(x[:, 0] - e[0] + .095) - .03, .068 - np.abs(x[:, 2]))))
def beard(s, x, w):
    J = s.J; m = (J['lipU'][1] + J['lipD'][1]) / 2; y = x[:, 1] - m; X = x[:, 0] - J['eye'][0]; z = np.abs(x[:, 2]); hh = abs(J['lipU'][1] - J['lipD'][1]) / 2 + .006
    cheek = .012 + .03 * ss(.0, -.075, X) - y; lip = (np.hypot(y / hh, z / .029) - 1) * .012; stache = np.where(z < .034, .021 - y, 1); neck = y + .085; jaw = X + .105; return np.minimum.reduce([np.where(z < .034, 1, cheek), lip, stache, neck, jaw])

def taeo(s):
    J = s.J; yw = J['hipL'][1] + .1; an = J['ankL'][1]; k = J['kneeL'][1]
    s.trousers('pants', 'suit', yw + .02, an - .03, lambda x, a: .014 + .02 * ss(J['hipL'][1], k, x[:, 1]) + .022 * ss(k, an, x[:, 1]), .008, loose=lambda x, w: .15 + .85 * ss(k + .1, an, x[:, 1]), long=.065)
    s.coat('coat', 'suit', lambda x, a: np.where(s.aw(a['w']) > .4, .015 + .03 * ss(.4, 1.8, s.arm(x, a['w'])), .016 + .008 * ss(J['chest'][1], yw, x[:, 1])), yw - .01, 1.78, s.vneck(.15, .44), .007, loose=lambda x, w: np.where(s.aw(w) > .4, .1 + .8 * ss(1, 1.8, s.arm(x, w)), .12), collar=('trim', .034, .005))
    s.skirt('skirt', 'suit', yw + .012, yw - .2, ['pants', 'coat'], .022); s.belt('belt', 'belt', yw + .008, .042, ['coat', 'skirt'], tails=.27)
    wraps(s, lo=1.62); s.skin(tone=(.97, .93, .9))
def wraps(s, mat='wrap', lo=1.45):
    """손목에서 손가락 뿌리까지 감은 붕대"""
    m = (s.W(s.w, 'haL', 'haR', 'fbL', 'fbR') > .4); fa = lambda x, w: (s.arm(x, w) - lo) * .25; c = tailor(s.body, m[s.tri].all(1), lambda x, a: np.full(len(x), .004), .003, 1, None, div=0, wsm=0, re=0); c = c.cut(fa(c.v, c.a['w'])); tip = lambda x, w: np.where(s.W(w, 'haL', 'haR') > .5, .072 - np.min([np.linalg.norm(x - s.J['wr' + S], axis=1) for S in 'LR'], 0), 1); c = c.cut(tip(c.v, c.a['w'])); s.add('wrap', mat, c); s.cover(fa, tip, lambda x, w: s.aw(w) - .5, m=.006)
def headband(s, name, mat, up=.066, width=.02, tail=.26, tw=.018, thick=.006, tiltx=.3):
    J = s.J; e = J['eye']; hr = s.parts.get('hair'); P, w = (np.concatenate([s.v, hr[1]['v']]), np.concatenate([s.w, hr[1]['w']])) if hr else (s.v, s.w); m = (P[:, 1] > e[1]) & (P[:, 1] < e[1] + .13); r = ring(P[m], w[m], np.array([e[0] - .085, e[1] + up, 0]), np.array([tiltx, 1, 0.]), np.array([1., 0, 0]), width, .002, thick); hw = np.zeros(len(r.a['w'][0])); hw[5] = 1; r.a['w'][:] = hw; b = r.v[r.v[:, 0].argmin()]
    for sg in (-1, 1): t = np.linspace(0, 1, 11); r = r + ribbon(np.stack([b[0] - .004 - .05 * np.sin(t * 2), b[1] - t * tail * (1 if sg < 0 else .82), sg * (.006 + t * .035)], 1), np.array([0, 0, tw]), hw, .004)
    s.add(name, mat, r); s.parts[name][1].a['loose'] = r.a['loose']
def placket(s, name, mat, src, y0, y1, n=26, width=.009, thick=.004, z=0., frogs=0):
    """앞 여밈선. frogs 면 매듭 단추도 단다"""
    P, w = s.cloud(src); ys = np.linspace(y0, y1, n); m = np.abs(P[:, 2] - z) < .022; f = np.array([P[m & (np.abs(P[:, 1] - y) < .02)][:, 0].max() for y in ys]); f = np.convolve(np.pad(f, 2, 'edge'), np.ones(5) / 5, 'valid'); pw = nearw(P, w, np.stack([f, ys, ys * 0 + z], 1)); c = ribbon(np.stack([f + .003, ys, ys * 0 + z], 1), np.array([0, 0, width]), pw[0], thick); c.a['w'] = nearw(P, w, c.v); c.a['loose'][:] = .1
    for i in range(2, n, frogs) if frogs else []:
        for sg in (-1, 1): r = ribbon(np.stack([np.full(5, f[i] + .005) - np.linspace(0, 1, 5) ** 2 * .009, np.full(5, ys[i]), z + sg * np.linspace(.002, .046, 5)], 1), np.array([0, .009, 0]), pw[i], .007); r.a['loose'][:] = .1; r.a['w'] = nearw(P, w, r.v); c = c + r
        b = blob(np.zeros((0, 3)), .01, [((f[i] + .009, ys[i], z), .0095)], .002, .003); b.a['w'] = nearw(P, w, b.v); b.a['loose'] = np.full(len(b.v), .1); c = c + b
    s.parts[name] = (mat, c)

def mujin(s):
    """검은 비단 장삼, 금빛 단, 주황 허리띠, 땋은 머리"""
    J = s.J; yw = J['hipL'][1] + .1; an = J['ankL'][1]; k = J['kneeL'][1]; n = J['neck']
    s.trousers('pants', 'pants', yw + .02, an, lambda x, a: .013 + .034 * ss(J['hipL'][1], k, x[:, 1]) - .024 * ss(k - .15, an + .03, x[:, 1]), .009, loose=lambda x, w: .15 + .6 * np.exp(-((x[:, 1] - k + .12) / .16) ** 2))
    neck = lambda x, w: n[1] + .066 - .022 * ss(-.05, .06, x[:, 0]) - x[:, 1]; slv = 1.72
    c = s.coat('coat', 'suit', lambda x, a: np.where(s.aw(a['w']) > .4, .014 + .036 * ss(.3, 1.7, s.arm(x, a['w'])), .018 + .006 * ss(J['chest'][1], yw, x[:, 1])), yw - .01, slv, neck, .007, it=60, loose=lambda x, w: np.where(s.aw(w) > .4, .1 + .9 * ss(1, 1.7, s.arm(x, w)), .1), collar=('trim', .036, .005))
    f = lambda x, w: np.where(s.aw(w) > .4, (s.arm(x, w) - slv + .1) * .25, -1); cu = c.cut(f(c.v, c.a['w'])); cu.v = cu.v + cu.nrm() * .004; s.add('cuff', 'trim', cu.rim(.006), lambda x, w: .1 + .9 * ss(1, 1.7, s.arm(x, w)))
    sk = s.skirt('skirt', 'suit', yw + .012, yw - .36, ['pants', 'coat'], .05, fold=.006); e = sk.cut(yw - .36 + .03 - sk.v[:, 1]); e.v = e.v + e.nrm() * .003; s.parts['skirtT'] = ('trim', e)
    s.belt('belt', 'belt', yw + .02, .085, ['coat', 'skirt'], tails=.5, tailw=.062, side=.07, thick=.01, knot=.034); placket(s, 'frog', 'trim', 'coat', yw + .08, n[1] + .012, frogs=6)
    b = J['head'] + np.array([-.115, .015, 0]); t = np.linspace(0, 1, 15); path = np.stack([b[0] - .035 * np.sin(t * 3.1) - .012 * t, b[1] - t * .5, 0 * t], 1); hw = np.zeros((1, len(s.w[0]))); hw[0, 5] = 1; hc = hw.copy(); hc[0, 5] = .45; hc[0, 3] = .55; B = None
    for i, q in enumerate(path):
        r = .0195 * (1 - .4 * t[i]); z = blob(np.zeros((0, 3)), .01, [(tuple(q + [0, 0, (-1) ** i * r * .42]), r), (tuple(q + [0, .016, -(-1) ** i * r * .42]), r * .92)], .003, .0042); z.a['w'] = np.repeat(hw * (1 - t[i]) + hc * t[i], len(z.v), 0); z.a['loose'] = np.full(len(z.v), .2 + 1.3 * t[i]); B = z if B is None else B + z
    s.parts['braid'] = ('braid', B); m, q, lo = s.parts['hair']; keep = q['v'][:, 1] > J['head'][1] - .012; q['i'] = q['i'][keep[q['i']].all(1)]; s.parts['hair'] = (m, q, lo * 0)
    s.boots('shoe', 'shoe', 'sole', an + .035, .007); s.skin(tone=(1.0, .94, .88))

def dam(s):
    """흰 저고리에 짙은 쾌자, 붉은 띠, 행전"""
    J = s.J; yw = J['hipL'][1] + .11; an = J['ankL'][1]; k = J['kneeL'][1]; n = J['neck']; ch = J['chest']; hem = k - .1
    s.trousers('pants', 'suit', yw + .02, hem, lambda x, a: .015 + .05 * ss(J['hipL'][1], k + .05, x[:, 1]) - .045 * ss(k, hem + .02, x[:, 1]), .01, it=40, loose=lambda x, w: .15 + .9 * np.exp(-((x[:, 1] - k - .03) / .15) ** 2)); s.trousers('gaiter', 'over', hem + .025, an + .01, lambda x, a: np.full(len(x), .009), .003, .005, 6, loose=0., seed=4)
    for y, nm in ((hem + .008, 'tieA'), (hem - .1, 'tieB')): s.band(nm, 'belt', 'ank', 'knee', (y - an) / (k - an), .016, .005, src=['gaiter', 'pants'])
    s.coat('coat', 'suit', lambda x, a: np.where(s.aw(a['w']) > .4, .013 + .034 * ss(.3, 1.4, s.arm(x, a['w'])) - .03 * ss(1.4, 1.75, s.arm(x, a['w'])), .015 + .006 * ss(ch[1], yw, x[:, 1])), yw - .01, 1.72, s.vneck(.1, .55), .007, it=60, loose=lambda x, w: np.where(s.aw(w) > .4, .1 + .8 * np.exp(-((s.arm(x, w) - 1.35) / .3) ** 2), .1), collar=('trim', .03, .005))
    neckf = s.vneck(.27, .62, .03); armf = lambda x, w: (J['shR'][2] + .012 - np.abs(x[:, 2])) + np.where(x[:, 1] < ch[1] - .06, .1, 0); m = (s.W(s.w, 'waist', 'ribs', 'chest', 'clL', 'clR', 'neck', 'pelvis') > .35) & (s.v[:, 1] > yw - .06); c = tailor(s.body, m[s.tri].all(1), lambda x, a: np.full(len(x), .032), .028, 60, s.folds(.004, 3), div=1); fs = [lambda x, w: x[:, 1] - yw + .01, neckf, armf]
    for f in fs: c = c.cut(f(c.v, c.a['w']))
    s.add('vest', 'over', c.rim(.007)); t = c.cut(.02 - np.minimum(neckf(c.v, 0), armf(c.v, 0))); t.v = t.v + t.nrm() * .002; s.add('edge', 'edge', t.rim(.005))
    sk = s.skirt('skirt', 'over', yw + .012, yw - .4, ['pants', 'vest'], .055, fold=.007); e = sk.cut(yw - .4 + .022 - sk.v[:, 1]); e.v = e.v + e.nrm() * .003; s.parts['skirtT'] = ('edge', e); s.belt('belt', 'belt', yw + .03, .062, ['vest', 'skirt'], tails=.46, tailw=.045, side=-.05, thick=.009)
    headband(s, 'band', 'belt', .064, .026, .34, .024); s.boots('shoe', 'shoe', 'sole', an + .03, .007); s.skin(tone=(.98, .93, .89))

def leon(s):
    """검정과 흰색 라이더 재킷, 머리띠, 부츠"""
    J = s.J; yw = J['hipL'][1] + .1; an = J['ankL'][1]; k = J['kneeL'][1]; n = J['neck']; ch = J['chest']; hip = J['hipL'][1]; slv = 1.8
    s.trousers('pants', 'pants', yw + .02, an + .02, lambda x, a: .008 + .014 * ss(hip, k, x[:, 1]) + .006 * ss(k, an, x[:, 1]), .006, loose=lambda x, w: .1 * ss(k, an, x[:, 1])); m, c = s.parts['pants']
    side = lambda x, w: np.minimum(np.abs(x[:, 2]) - (J['hipL'][2] * -1 if J['hipL'][2] < 0 else J['hipL'][2]) - .028 - .02 * ss(k + .1, hip, x[:, 1]), np.minimum(hip - .02 - x[:, 1], x[:, 1] - k + .2)); q = c.cut(side(c.v, 0)); q.v = q.v + q.nrm() * .0035; s.add('panel', 'trim', q.rim(.004))
    pad = c.cut(.095 - np.min([np.linalg.norm((c.v - J['knee' + S] - [.05, .0, 0]) * [1, .75, 1], axis=1) for S in 'LR'], 0)); pad.v = pad.v + pad.nrm() * .008; s.add('knee', 'jacket', pad.rim(.008))
    m = (s.W(s.w, 'waist', 'ribs', 'chest', 'neck', 'clL', 'clR', 'pelvis') > .5) & (s.v[:, 1] > yw - .05); t = tailor(s.body, m[s.tri].all(1), lambda x, a: np.full(len(x), .008), .006, 20, None, div=0); t = t.cut(s.vneck(.07, .9, .03)(t.v, 0)); s.add('tee', 'tee', t.rim(.004))
    neck0 = s.vneck(.17, .4, .06); body = lambda x, a: np.where(s.aw(a['w']) > .4, .017 + .016 * ss(.5, 1.7, s.arm(x, a['w'])), .026); c = s.coat('coat', 'jacket', body, yw + .035, slv, neck0, .008, it=26, loose=lambda x, w: np.where(s.aw(w) > .4, .05, .04), collar=('trim', .026, .008))
    A = lambda lo, hi: (lambda x, w: np.where(s.aw(w) > .35, np.minimum(s.arm(x, w) - lo, hi - s.arm(x, w)) * .25, -1))
    for i, (lo, hi, mt, up) in enumerate(((1.45, 1.8, 'trim', .006), (.5, .62, 'trim', .004), (.68, .72, 'accent', .004))): q = c.cut(A(lo, hi)(c.v, c.a['w'])); q.v = q.v + q.nrm() * up; s.add(f'arm{i}', mt, q.rim(.006), .04)
    q = c.cut(np.where(s.aw(c.a['w']) > .3, -1, np.minimum(np.minimum(np.abs(c.v[:, 2]) - .07, c.v[:, 1] - ch[1] - .0), np.where(c.v[:, 0] > ch[0], ch[1] + .07 - c.v[:, 1], ch[1] + .1 - c.v[:, 1])))); q.v = q.v + q.nrm() * .003; s.add('yoke', 'trim', q.rim(.004))
    q = c.cut(np.where(s.aw(c.a['w']) > .3, -1, yw + .085 - c.v[:, 1])); q.v = q.v + q.nrm() * .004; s.add('hem', 'trim', q.rim(.005)); placket(s, 'zip', 'zip', 'coat', yw + .06, n[1] - .13, width=.012)
    P, w = s.cloud('coat'); col = ring(P, w, n + [-.012, .035, 0], np.array([.32, 1, 0.]), np.array([1., 0, 0]), .062, -.012, .012, hull=True, near=.02); col = col.cut(np.where(col.v[:, 0] > n[0] + .035, np.abs(col.v[:, 2]) - .034, 1)); s.add('collar', 'jacket', col)
    s.belt('belt', 'trim', yw + .0, .042, ['pants', 'tee'], tails=0, thick=.007); wraps(s, 'jacket', 1.72); headband(s, 'band', 'jacket', .07, .018, .36, .014); s.boots('boot', 'jacket', 'sole', an + .14, .011); s.band('strap', 'trim', 'ank', 'knee', .2, .02, src=['boot']); s.skin(tone=(1.02, .95, .9))
def max_(s):
    J = s.J; yw = J['hipL'][1] + .1; k = J['kneeL'][1]; hip = J['hipL'][1]; hem = k + .075
    s.trousers('pants', 'suit', yw, hem, lambda x, a: .01 + .045 * ss(hip + .04, hem, x[:, 1]), .009, it=40, loose=lambda x, w: ss(hip, hem, x[:, 1])); s.belt('band', 'trim', yw - .024, .062, ['pants'], tails=0, thick=.004, lift=.002)
    trim(s, 'pants', hem, .022); s.gloves('glove', 'glove', 'cuff'); s.boots('boot', 'boot', 'sole', J['ankL'][1] + .13); s.band('sock', 'trim', 'ank', 'knee', .24, .03, src=['boot'])
    s.shell('buzz', 'fur', lambda x, w: np.minimum(buzz(s, x, w), ears(s, x)), .006, 5)
    s.shell('beard', 'fur2', lambda x, w: np.minimum(beard(s, x, w), (.045 - np.abs(x[:, 2]))), .004, 4)
    def paint(s): h = np.clip(np.minimum(buzz(s, s.v, s.w), ears(s, s.v)) / .012 + .4, 0, 1); return [((22, 16, 14), s.uvmask(h, 2048) * .82)]
    s.skin(paint, tone=(1.12, 1.08, 1.05))
def trim(s, src, hem, w, mat='trim'):
    m, c = s.parts[src]; k = c.cut(hem + w - c.v[:, 1]); k.v = k.v + k.nrm() * .003; s.parts[src + 'T'] = (mat, k)
def tawan(s):
    J = s.J; yw = J['hipL'][1] + .1; k = J['kneeL'][1]; hip = J['hipL'][1]; hem = k + .17
    s.trousers('pants', 'suit', yw, hem, lambda x, a: .01 + .06 * ss(hip + .05, hem, x[:, 1]), .009, it=40, loose=lambda x, w: 1.2 * ss(hip, hem, x[:, 1])); s.belt('band', 'trim', yw - .03, .075, ['pants'], tails=0, thick=.004, lift=.002); trim(s, 'pants', hem, .03)
    # 손목 붕대, 발목 보호대, 팔 띠, 몽콘
    wraps(s)
    s.trousers('ankle', 'wrap2', J['ankL'][1] + .1, J['ankL'][1] - .03, lambda x, a: np.full(len(x), .004), 0, .003, 1, div=0, cover=False)
    s.band('arm', 'cord', 'sh', 'el', .42, .022, .008); P = np.concatenate([s.v, s.parts['hair'][1]['v']]); w = np.concatenate([s.w, s.parts['hair'][1]['w']]); e = J['eye']; m = P[:, 1] > e[1]; r = ring(P[m], w[m], np.array([e[0] - .085, e[1] + .066, 0]), np.array([.3, 1, 0.]), np.array([1., 0, 0]), .018, .002, .01); hw = np.zeros(len(r.a['w'][0])); hw[5] = 1; r.a['w'][:] = hw
    b = r.v[r.v[:, 0].argmin()]; 
    for sg in (-1, 1): t = np.linspace(0, 1, 9); r = r + ribbon(np.stack([b[0] - .004 - .03 * np.sin(t * 2), b[1] - t * .24, sg * (.006 + t * .03)], 1), np.array([0, 0, .016]), hw, .005)
    s.add('mongkol', 'cord', r); s.parts['mongkol'][1].a['loose'] = r.a['loose']
    def paint(s): return [((46, 34, 40), bands(s))]
    s.skin(paint, tone=(1.06, .98, .9))
def bands(s):
    """어깨와 종아리의 기하 문신"""
    t = s.arm(s.v, s.w); R = s.v[:, 2] > 0; a = s.aw(s.w) * R; m = s.uvmask(np.where(a > .2, t + 1, 0), 2048); ang = s.uvmask(np.where(a > .2, np.arctan2(s.v[:, 0] - .0, s.v[:, 1] - s.J['shR'][1] + (s.v[:, 2] - s.J['shR'][2]) * 1.1) + 5, 0), 2048); q = m - 1; z = np.abs(((ang * 2.2) % 1) - .5) * .12; o = np.zeros_like(m)
    for lo, hi in ((.52, .555), (.6, .72), (.765, .8)): e = z if hi - lo > .1 else 0; o = np.maximum(o, ((q > lo + e) & (q < hi + e * .6)) * (m > 0) * 1.)
    return np.asarray(Image.fromarray((o * 255).astype('u1')).filter(ImageFilter.GaussianBlur(1.6))) / 255 * .72
from PIL import Image, ImageFilter
def volkan(s):
    J = s.J; k = J['kneeL'][1]; hip = J['hipL'][1]; hem = k + .16; n = J['neck']; ch = J['chest']
    def neckf(x, w):
        f = x[:, 0] > ch[0]; hw = np.where(f, .088, .08); c = np.where(f, ch[1] + .045, ch[1] + .03) + hw; y = x[:, 1] - c; z = np.abs(x[:, 2]); return np.where(y > 0, z - hw, np.hypot(z, y) - hw)
    def armf(x, w): z = np.abs(x[:, 2]); y = x[:, 1]; edge = J['shR'][2] - .035 + .045 * ss(ch[1] + .02, ch[1] - .16, y); under = ss(ch[1] - .02, ch[1] - .07, y); return np.maximum(edge - z, (under - .5) * .2)
    m = (s.W(s.w, 'pelvis', 'waist', 'ribs', 'chest', 'clL', 'clR', 'thL', 'thR', 'tkL', 'tkR', 'neck') > .4) & (s.v[:, 1] > hem - .05); c = tailor(s.body, m[s.tri].all(1), lambda x, a: np.full(len(x), .005), .0035, 3, None, div=1, wsm=3, re=2)
    fs = [lambda x, w: x[:, 1] - hem, neckf, armf]
    for f in fs: c = c.cut(f(c.v, c.a['w']))
    s.cover(*fs, lambda x, w: .5 - s.aw(w), m=.012); s.add('singlet', 'suit', c.rim(.005)); t = c.cut(.014 - np.minimum(neckf(c.v, 0), armf(c.v, 0))); t.v = t.v + t.nrm() * .0025; s.add('edge', 'trim', t.rim(.005)); trim(s, 'singlet', hem, .02)
    s.boots('boot', 'boot', 'sole', J['ankL'][1] + .17); s.band('lace', 'trim', 'ank', 'knee', .33, .022, src=['boot']); s.band('wrist', 'trim', 'el', 'wr', .86, .06, .004)
    s.shell('beard', 'fur', lambda x, w: beard(s, x, w), lambda x: .012 + .022 * ss(-.01, -.05, x[:, 1] - J['lipD'][1]) * ss(.075, .02, np.abs(x[:, 2])), 8); s.shell('buzz', 'fur2', lambda x, w: np.minimum(buzz(s, x, w), ears(s, x)), .005, 4)
    def paint(s): h = np.clip(np.minimum(buzz(s, s.v, s.w), ears(s, s.v)) / .014 + .4, 0, 1); b = np.clip(beard(s, s.v, s.w) / .01 + .3, 0, 1); return [((52, 38, 30), s.uvmask(h, 2048) * .62), ((48, 32, 24), s.uvmask(b, 2048) * .8)]
    s.skin(paint, tone=(1.03, .95, .9))
def luna(s):
    J = s.J; yw = J['hipL'][1] + .075; an = J['ankL'][1]; k = J['kneeL'][1]; n = J['neck']; ch = J['chest']; hip = J['hipL'][1]
    s.trousers('pants', 'suit', yw, an - .035, lambda x, a: .006 + .012 * ss(hip, k, x[:, 1]) + .03 * ss(k, an, x[:, 1]), .007, loose=lambda x, w: .1 + .9 * ss(k + .05, an, x[:, 1]), long=.07); hem = J['ribs'][1] - .035
    neckf = s.vneck(.075, .9, .02)
    def armf(x, w): z = np.abs(x[:, 2]); y = x[:, 1]; edge = J['shR'][2] - .012 + .02 * ss(ch[1] + .04, ch[1] - .1, y); under = ss(ch[1] + .0, ch[1] - .04, y); return np.maximum(edge - z, (under - .5) * .2)
    m = (s.W(s.w, 'waist', 'ribs', 'chest', 'clL', 'clR', 'neck', 'pelvis') > .4) & (s.v[:, 1] > hem - .05); c = tailor(s.body, m[s.tri].all(1), lambda x, a: np.full(len(x), .013), .009, 90, s.folds(.002, 3), div=1, wsm=3, re=8); fs = [lambda x, w: x[:, 1] - hem, neckf, armf]
    for f in fs: c = c.cut(f(c.v, c.a['w']))
    s.cover(*fs, lambda x, w: .5 - s.aw(w), m=.012); s.add('top', 'top', c.rim(.006)); t = c.cut(.012 - np.minimum(np.minimum(neckf(c.v, 0), armf(c.v, 0)), c.v[:, 1] - hem)); t.v = t.v + t.nrm() * .002; s.add('edge', 'trim', t.rim(.005))
    s.belt('cord', 'cord', yw - .012, .026, ['pants'], tails=.36, tailw=.02, thick=.012, side=.09); s.band('wrist', 'trim', 'el', 'wr', .86, .045, .004); s.band('ank', 'trim', 'ank', 'knee', .1, .02, .004, src=['pants']) if False else None; s.band('arm', 'cord', 'sh', 'el', .5, .016, .007)
    s.skin(tone=(1.04, .98, .95))
WEAR = dict(taeo=taeo, dam=dam, mujin=mujin, leon=leon, max=max_, tawan=tawan, volkan=volkan, luna=luna)
