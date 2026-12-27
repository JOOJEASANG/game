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
    s.skin(tone=(.97, .93, .9))
def mirae(s):
    J = s.J; yw = J['hipL'][1] + .11; an = J['ankL'][1]; k = J['kneeL'][1]; n = J['neck']
    s.trousers('pants', 'pants', yw + .02, an + .0, lambda x, a: .012 + .03 * ss(J['hipL'][1], k, x[:, 1]) - .022 * ss(k - .15, an + .03, x[:, 1]), .008, loose=lambda x, w: .15 + .6 * np.exp(-((x[:, 1] - k + .12) / .16) ** 2))
    s.coat('coat', 'suit', lambda x, a: np.where(s.aw(a['w']) > .4, .012 + .03 * ss(.3, 1.6, s.arm(x, a['w'])), .017 + .006 * ss(J['chest'][1], yw, x[:, 1])), yw - .01, 1.8, lambda x, w: n[1] + .06 - .022 * ss(-.05, .06, x[:, 0]) - x[:, 1], .005, it=90, loose=lambda x, w: np.where(s.aw(w) > .4, .1 + .8 * ss(1, 1.8, s.arm(x, w)), .1), collar=('trim', .03, .004))
    s.skirt('skirt', 'suit', yw + .012, yw - .24, ['pants', 'coat'], .02, fold=.003); s.belt('belt', 'belt', yw + .008, .06, ['coat', 'skirt'], tails=.42, tailw=.05, side=-.06)
    # 가운데 여밈선과 매듭 단추
    P, w = s.cloud('coat'); ys = np.linspace(yw + .06, n[1] + .012, 26); m = np.abs(P[:, 2]) < .022; f = np.array([P[m & (np.abs(P[:, 1] - y) < .02)][:, 0].max() for y in ys]); f = np.convolve(np.pad(f, 2, 'edge'), np.ones(5) / 5, 'valid'); pw = nearw(P, w, np.stack([f, ys, ys * 0], 1)); path = np.stack([f + .003, ys, ys * 0], 1); c = ribbon(path, np.array([0, 0, .009]), pw[0], .004); c.a['w'] = nearw(P, w, c.v); c.a['loose'][:] = .1
    for i in range(2, 26, 5):
        for sg in (-1, 1): r = ribbon(np.stack([np.full(5, f[i] + .005) - np.linspace(0, 1, 5) ** 2 * .009, np.full(5, ys[i]), sg * np.linspace(.002, .042, 5)], 1), np.array([0, .007, 0]), pw[i], .006); r.a['loose'][:] = .1; r.a['w'] = nearw(P, w, r.v); c = c + r
        b = blob(np.zeros((0, 3)), .01, [((f[i] + .009, ys[i], 0), .0085)], .002, .003); b.a['w'] = nearw(P, w, b.v); b.a['loose'] = np.full(len(b.v), .1); c = c + b
    s.parts['frog'] = ('trim', c)
    s.boots('shoe', 'shoe', 'sole', an + .035, .007); s.skin(tone=(.97, .93, .9))
def max_(s):
    J = s.J; yw = J['hipL'][1] + .1; k = J['kneeL'][1]; hip = J['hipL'][1]; hem = k + .075
    s.trousers('pants', 'suit', yw, hem, lambda x, a: .01 + .045 * ss(hip + .04, hem, x[:, 1]), .009, it=40, loose=lambda x, w: ss(hip, hem, x[:, 1])); s.belt('band', 'trim', yw - .024, .062, ['pants'], tails=0, thick=.004, lift=.002)
    trim(s, 'pants', hem, .022); s.gloves('glove', 'glove', 'cuff'); s.boots('boot', 'boot', 'sole', J['ankL'][1] + .13); s.band('sock', 'trim', 'ank', 'knee', .24, .03, src=['boot'])
    s.shell('buzz', 'fur', lambda x, w: np.minimum(buzz(s, x, w), ears(s, x)), .006, 5)
    s.shell('beard', 'fur2', lambda x, w: np.minimum(beard(s, x, w), (.045 - np.abs(x[:, 2]))), .004, 4)
    def paint(s): h = np.clip(np.minimum(buzz(s, s.v, s.w), ears(s, s.v)) / .012 + .4, 0, 1); return [((22, 16, 14), s.uvmask(h) * .82)]
    s.skin(paint, tone=(1.12, 1.08, 1.05))
def trim(s, src, hem, w, mat='trim'):
    m, c = s.parts[src]; k = c.cut(hem + w - c.v[:, 1]); k.v = k.v + k.nrm() * .003; s.parts[src + 'T'] = (mat, k)
def tawan(s):
    J = s.J; yw = J['hipL'][1] + .1; k = J['kneeL'][1]; hip = J['hipL'][1]; hem = k + .17
    s.trousers('pants', 'suit', yw, hem, lambda x, a: .01 + .06 * ss(hip + .05, hem, x[:, 1]), .009, it=40, loose=lambda x, w: 1.2 * ss(hip, hem, x[:, 1])); s.belt('band', 'trim', yw - .03, .075, ['pants'], tails=0, thick=.004, lift=.002); trim(s, 'pants', hem, .03)
    # 손목 붕대, 발목 보호대, 팔 띠, 몽콘
    m = (s.W(s.w, 'haL', 'haR', 'fbL', 'fbR') > .4); fa = lambda x, w: (s.arm(x, w) - 1.45) * .25; hw = s.W(s.w, 'haL', 'haR')
    c = tailor(s.body, m[s.tri].all(1), lambda x, a: np.full(len(x), .004), .003, 1, None, div=0, wsm=0, re=0); c = c.cut(fa(c.v, c.a['w'])); tip = lambda x, w: np.where(s.W(w, 'haL', 'haR') > .5, .072 - np.min([np.linalg.norm(x - s.J['wr' + S], axis=1) for S in 'LR'], 0), 1); c = c.cut(tip(c.v, c.a['w'])); s.add('wrap', 'wrap', c); s.cover(fa, tip, lambda x, w: s.aw(w) - .5, m=.006)
    s.trousers('ankle', 'wrap2', J['ankL'][1] + .1, J['ankL'][1] - .03, lambda x, a: np.full(len(x), .004), 0, .003, 1, div=0, cover=False)
    s.band('arm', 'cord', 'sh', 'el', .42, .022, .008); P = np.concatenate([s.v, s.parts['hair'][1]['v']]); w = np.concatenate([s.w, s.parts['hair'][1]['w']]); e = J['eye']; m = P[:, 1] > e[1]; r = ring(P[m], w[m], np.array([e[0] - .085, e[1] + .066, 0]), np.array([.3, 1, 0.]), np.array([1., 0, 0]), .018, .002, .01); hw = np.zeros(len(r.a['w'][0])); hw[5] = 1; r.a['w'][:] = hw
    b = r.v[r.v[:, 0].argmin()]; 
    for sg in (-1, 1): t = np.linspace(0, 1, 9); r = r + ribbon(np.stack([b[0] - .004 - .03 * np.sin(t * 2), b[1] - t * .24, sg * (.006 + t * .03)], 1), np.array([0, 0, .016]), hw, .005)
    s.add('mongkol', 'cord', r); s.parts['mongkol'][1].a['loose'] = r.a['loose']
    def paint(s): return [((46, 34, 40), bands(s))]
    s.skin(paint, tone=(1.06, .98, .9))
def bands(s):
    """어깨와 종아리의 기하 문신"""
    t = s.arm(s.v, s.w); R = s.v[:, 2] > 0; a = s.aw(s.w) * R; m = s.uvmask(np.where(a > .2, t + 1, 0), 1024); ang = s.uvmask(np.where(a > .2, np.arctan2(s.v[:, 0] - .0, s.v[:, 1] - s.J['shR'][1] + (s.v[:, 2] - s.J['shR'][2]) * 1.1) + 5, 0), 1024); q = m - 1; z = np.abs(((ang * 2.2) % 1) - .5) * .12; o = np.zeros_like(m)
    for lo, hi in ((.52, .555), (.6, .72), (.765, .8)): e = z if hi - lo > .1 else 0; o = np.maximum(o, ((q > lo + e) & (q < hi + e * .6)) * (m > 0) * 1.)
    return np.asarray(Image.fromarray((o * 255).astype('u1')).filter(ImageFilter.GaussianBlur(.8))) / 255 * .72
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
    def paint(s): h = np.clip(np.minimum(buzz(s, s.v, s.w), ears(s, s.v)) / .014 + .4, 0, 1); b = np.clip(beard(s, s.v, s.w) / .01 + .3, 0, 1); return [((52, 38, 30), s.uvmask(h) * .62), ((48, 32, 24), s.uvmask(b) * .8)]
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
WEAR = dict(taeo=taeo, mirae=mirae, max=max_, tawan=tawan, volkan=volkan, luna=luna)
