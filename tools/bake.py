"""캐릭터 8명을 구워 assets/ 에 저장한다.  python3 tools/bake.py [이름 ...]
재료: MakeHuman 기본 인체와 변형값, ara3d-data 묶음(피부, 머리, 눈). 모두 CC0. 자세한 출처는 assets/CREDITS.txt"""
import base64
import sys, shutil, warnings
warnings.filterwarnings('ignore')
from human import *; from sew import *
from PIL import Image, ImageFilter
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')
BN = ['pelvis', 'waist', 'ribs', 'chest', 'neck', 'head'] + [b + s for s in 'LR' for b in ('cl', 'ua', 'ub', 'fa', 'fb', 'ha')] + [b + s for s in 'LR' for b in ('th', 'tk', 'sh', 'sk', 'ft', 'to')]
ID = {b: i for i, b in enumerate(BN)}
def bone_of(b):
    n, _, s = b.partition('.')
    m = {'root': 'pelvis', 'pelvis': 'pelvis', 'spine05': 'pelvis', 'spine04': 'waist', 'spine03': 'ribs', 'spine02': 'chest', 'spine01': 'chest', 'breast': 'chest', 'neck01': 'neck', 'neck02': 'neck', 'neck03': 'head'}
    if n in m: return m[n]
    k = {'clavicle': 'cl', 'shoulder01': 'cl', 'upperarm01': 'ua', 'upperarm02': 'ub', 'lowerarm01': 'fa', 'lowerarm02': 'fb', 'wrist': 'ha', 'upperleg01': 'th', 'upperleg02': 'tk', 'lowerleg01': 'sh', 'lowerleg02': 'sk', 'foot': 'ft'}
    if n in k: return k[n] + s
    if n.startswith(('metacarpal', 'finger')): return 'ha' + s
    if n.startswith('toe'): return 'to' + s
    return 'head'

MALE = [('head/head-fat-decr', .4), ('chin/chin-width-incr', .35), ('chin/chin-jaw-drop-decr', .15), ('eyebrows/eyebrows-angle-down', .6), ('expression/units/caucasian/eyebrows-left-down', .35), ('expression/units/caucasian/eyebrows-right-down', .35), ('torso/torso-vshape-incr', .5), ('head/head-scale-vert-decr', .12), ('head/head-scale-horiz-decr', .12)]
FEM = [('eyebrows/eyebrows-angle-down', .45), ('expression/units/caucasian/eyebrows-left-down', .2), ('expression/units/caucasian/eyebrows-right-down', .2), ('head/head-fat-decr', .3), ('breast/breast-volume-vert-down', .8), ('breast/breast-point-decr', 1)]
C = {
 'taeo': dict(sex='male', race={'asian': .8, 'caucasian': .2}, mus=.86, wt=.4, ht=.62, ex=MALE + [('armslegs/{lr}-upperleg-muscle-incr', .5), ('nose/nose-width2-decr', .3)], hair='hair_culturalibre_hair_05', brow='eyebrows_eyebrow009', skin={'young_asian_male': 1}, eye='darkbrown', curl=(72, 98, 62)),
 'dam': dict(sex='female', race={'asian': 1}, mus=.76, wt=.38, ht=.62, ex=FEM + [('head/head-oval', .3)], hair='hair_ponytail01', brow='eyebrows_eyebrow009', skin={'young_asian_female': 1}, eye='darkbrown', curl=(26, 34, 24), thumb=(20, 25, 25)),
 'mujin': dict(sex='male', race={'asian': .85, 'caucasian': .15}, mus=.94, wt=.45, ht=.68, ex=MALE + [('chin/chin-prominent-incr', .35), ('nose/nose-scale-vert-incr', .15), ('head/head-rectangular', .3)], hair='hair_ponytail01', brow='eyebrows_eyebrow009', skin={'middleage_asian_male': .45, 'young_asian_male': .55}, eye='darkbrown', curl=(30, 40, 28), thumb=(25, 25, 30)),
 'leon': dict(sex='male', race={'caucasian': .9, 'asian': .1}, mus=.9, wt=.4, ht=.7, ex=MALE + [('chin/chin-prominent-incr', .3), ('cheek/{lr}-cheek-bones-incr', .5)], hair='hair_short04', brow='eyebrows_eyebrow009', skin={'young_caucasian_male': 1}, eye='grey', curl=(72, 98, 62)),
 'max': dict(sex='male', race={'african': 1}, mus=1, wt=.55, ht=.68, ex=MALE + [('armslegs/{lr}-upperarm-shoulder-muscle-incr', .8), ('armslegs/{lr}-upperarm-muscle-incr', .5), ('torso/torso-muscle-pectoral-incr', .4)], hair=None, brow='eyebrows_eyebrow004', skin={'young_african_male': 1}, eye='brown', curl=(72, 98, 62)),
 'tawan': dict(sex='male', race={'asian': .75, 'african': .25}, mus=.92, wt=.34, ht=.5, ex=MALE + [('armslegs/{lr}-lowerleg-muscle-incr', .5)], hair='hair_culturalibre_hair_02', brow='eyebrows_eyebrow009', skin={'young_asian_male': .62, 'young_african_male': .38}, eye='darkbrown', curl=(72, 98, 62)),
 'volkan': dict(sex='male', race={'caucasian': 1}, mus=1, wt=.82, ht=.8, ex=MALE + [('neck/neck-scale-horiz-incr', .8), ('neck/neck-scale-depth-incr', .5), ('armslegs/{lr}-upperarm-shoulder-muscle-incr', .7), ('armslegs/{lr}-lowerarm-muscle-incr', .8), ('torso/torso-scale-depth-incr', .4)], hair=None, brow='eyebrows_eyebrow001', skin={'young_caucasian_male': .8, 'young_african_male': .2}, eye='grey', curl=(34, 40, 28), thumb=(15, 20, 20)),
 'luna': dict(sex='female', race={'african': .55, 'caucasian': .45}, mus=.8, wt=.42, ht=.6, ex=FEM, hair='hair_afro01', brow='eyebrows_eyebrow004', skin={'young_african_female': .5, 'young_caucasian_female': .5}, eye='brownlight', curl=(26, 34, 24), thumb=(15, 20, 20)),
}
B = Base(); BB = [ID[bone_of(b)] for b in B.bn]; W0 = np.zeros((len(B.v), len(BN)))
for i, b in enumerate(BB): W0[:, b] += B.w[:, i]

class Man:
    def __init__(s, n, c):
        s.n, s.c = n, c; v = shape(B, c['sex'], c['race'], c['mus'], c['wt'], c['ht'], .85, c['ex']); s.raw = v
        v = pose_hands(B, v, c['curl'], c.get('thumb', (35, 30, 40))); sh = v.copy()
        for t, k in [('mouth-open', .75), ('eyebrows-left-down', .6), ('eyebrows-right-down', .6), ('eye-left-slit', .5), ('eye-right-slit', .5), ('nose-left-elevation', .6), ('nose-right-elevation', .6), ('mouth-corner-puller', .2)]:
            i, d = B.target('expression/units/caucasian/' + t); sh[i] += d * k
        g = to_game(v); j = lambda b, e='head': to_game(B.joint(v, B.bones[b][e])[None])[0]
        fl = g[:13380, 1].min(); hip, ank = j('upperleg01.L'), j('foot.L'); s.k = .845 / (hip[1] - ank[1]); s.up = -fl; s.T = lambda q: (to_game(q) + [0, s.up, 0]) * s.k; J = lambda b, e='head': s.T(B.joint(v, B.bones[b][e])[None])[0]
        s.J = {'hipL': J('upperleg01.L'), 'kneeL': J('lowerleg01.L'), 'ankL': J('foot.L'), 'toeL': J('toe3-1.L'), 'cla': J('clavicle.L'), 'shL': J('upperarm01.L'), 'elL': J('lowerarm01.L'), 'wrL': J('wrist.L'), 'knL': J('finger3-1.L'), 'thL': J('finger1-2.L'), 'inL': J('finger2-1.L'), 'piL': J('finger5-1.L'), 'chest': J('spine02'), 'neck': J('neck01'), 'head': J('head'), 'ribs': J('spine03'), 'waist': J('spine04'), 'eye': J('eye.L'), 'lipU': J('oris05'), 'lipD': J('oris01')}
        for k in list(s.J):
            if k.endswith('L'): s.J[k[:-1] + 'R'] = s.J[k] * [1, 1, -1]
        s.J['claL'] = s.J.pop('cla'); s.J['claR'] = s.J['claL'] * [1, 1, -1]
        # 자세 기준은 발목 x=0
        dx = s.J['hipL'][0]; s.dx = dx; T0 = s.T; s.T = lambda q: T0(q) - [dx, 0, 0]
        for k in s.J: s.J[k] = s.J[k] - [dx, 0, 0]
        meta, A = load_pack('proxies/body_%s.pack' % ('female_muscle_13442' if c['sex'] == 'female' else 'male_muscle_13290')); p, r, w = fit(meta, A, v); p2, _, _ = fit(meta, A, sh); s.f, s.ft = quads(A); s.vt = A['uvs'].reshape(-1, 2).astype(float)
        s.v = s.T(p); s.dm = s.T(p2) - s.v; s.w = (W0[r] * w[:, :, None]).sum(1); s.w = np.maximum(s.w, 0); s.w /= s.w.sum(1, keepdims=True); s.base = v; s.parts = {}; s.hide = np.zeros(len(s.v), bool)
        s.tri = np.concatenate([s.f[:, [0, 1, 2]], s.f[:, [0, 2, 3]]]); s.body = Cloth(s.v, s.tri, w=s.w); s.height = s.v[:, 1].max(); print(n, '키', round(s.height, 3), 'm, 정점', len(s.v))
    def W(s, w, *b): return w[:, [ID[x] for x in b]].sum(1)
    def arm(s, x, w):
        """팔 방향 좌표: 0 어깨, 1 팔꿈치, 2 손목. 팔이 아니면 -1"""
        z = np.abs(x[:, 2]); q = np.stack([x[:, 0], x[:, 1], z], 1); f = lambda k: s.J[k] * [1, 1, -1]; a, b, c = f('shL'), f('elL'), f('wrL'); t1 = ((q - a) @ (b - a)) / ((b - a) @ (b - a)); t2 = ((q - b) @ (c - b)) / ((c - b) @ (c - b)); return np.where(t1 < 1, t1, 1 + np.maximum(t2, 0))
    def aw(s, w): return s.W(w, *[b + k for k in 'LR' for b in ('ua', 'ub', 'fa', 'fb', 'ha')])
    def lw(s, w): return s.W(w, *[b + k for k in 'LR' for b in ('th', 'tk', 'sh', 'sk', 'ft', 'to')])
    def add(s, name, mat, c, loose=None):
        if loose is not None: c.a['loose'] = loose(c.v, c.a['w']) if callable(loose) else np.full(len(c.v), float(loose))
        c.a.setdefault('loose', np.zeros(len(c.v))); s.parts[name] = (mat, Cloth(c.v, c.t, w=c.a['w'], loose=c.a['loose']))
    def cover(s, *fs, m=.018):
        k = np.min([f(s.v, s.w) for f in fs], 0); s.hide |= k > m
    def folds(s, amp, seed=0, joints=('el', 'knee')):
        """관절 근처일수록 깊고, 팔다리를 비스듬히 감는 주름"""
        def f(x, w):
            q = x.copy(); n = noise3(q * 5, seed + 9) * .5; a = noise3(np.stack([q[:, 0] * 7 + n * 2, q[:, 1] * 24 + q[:, 2] * 13 * np.sign(x[:, 2]) + n * 3, q[:, 2] * 8], 1), seed); r = 1 - np.abs(a) * 2.4; b = noise3(np.stack([q[:, 0] * 12 + n, q[:, 1] * 5, q[:, 2] * 15 + n], 1), seed + 3); r2 = 1 - np.abs(b) * 2.4; d = np.full(len(x), 9.)
            for j in joints:
                for S in 'LR': d = np.minimum(d, np.linalg.norm(x - s.J[j + S], axis=1))
            k = np.exp(-(d / .13) ** 2); return amp * (np.clip(r, -.6, 1) * (.45 + .9 * k) + np.clip(r2, -.6, 1) * .5 * (1 - k) - .35)
        return f

    # ---- 자주 쓰는 옷본
    def trousers(s, name, mat, top, bot, off, fold=.007, minc=.006, it=30, loose=None, seed=1, div=1, cover=True, long=0):
        m = ((s.lw(s.w) > .02) | (s.W(s.w, 'pelvis', 'waist') > .3)) & (s.v[:, 1] < top + .05) & (s.v[:, 1] > bot - .05) & (s.aw(s.w) < .3) & (s.W(s.w, 'ftL', 'ftR', 'toL', 'toR') < .75); c = tailor(s.body, m[s.tri].all(1), off, minc, it, s.folds(fold, seed) if fold else None, div=div)
        if long: k = s.J['kneeL'][1]; lo = bot + long; y = c.v[:, 1]; c = c.cut(c.v[:, 1] - lo); y = c.v[:, 1]; c.v[:, 1] = np.where(y < k, bot + (y - lo) * (k - bot) / (k - lo), y)
        ft, fb = (lambda x, w: top - x[:, 1]), (lambda x, w: x[:, 1] - bot); c = c.cut(ft(c.v, 0)); c = c if long else c.cut(fb(c.v, 0)); s.cover(ft, fb, lambda x, w: .5 - s.aw(w)) if cover else None; s.add(name, mat, c.rim(), loose); return c
    def coat(s, name, mat, off, hem, sleeve, neck, fold=.006, minc=.006, it=22, loose=None, seed=5, div=1, collar=None):
        y0 = s.J['neck'][1] + .08; m = (s.W(s.w, 'waist', 'ribs', 'chest', 'neck', 'clL', 'clR', 'pelvis') + s.aw(s.w) > .5) & (s.v[:, 1] > hem - .05) & (s.v[:, 1] < y0) & (s.W(s.w, 'haL', 'haR') < .6) & (s.lw(s.w) < .6); c = tailor(s.body, m[s.tri].all(1), off, minc, it, s.folds(fold, seed) if fold else None, div=div)
        fs = [lambda x, w: np.where(s.aw(w) > .3, 1, x[:, 1] - hem), lambda x, w: np.where(s.aw(w) > .25, (sleeve - s.arm(x, w)) * .25, 1), neck]
        for f in fs: c = c.cut(f(c.v, c.a['w']))
        s.cover(*fs, lambda x, w: .5 - s.W(w, 'haL', 'haR')); s.add(name, mat, c.rim(), loose)
        if collar:
            cm, cw, lift = collar; k = c.cut(cw - neck(c.v, c.a['w'])); k.v = k.v + k.nrm() * lift; s.add(name + 'C', cm, k.rim(lift + .003))
        return c
    def vneck(s, depth, slope=.42, back=.045, wide=0):
        n = s.J['neck']; top = lambda x: n[1] + back - .05 * ss(-.05, .07, x[:, 0]) - wide * np.minimum(1, np.abs(x[:, 2]) / .06) * 0; yv = n[1] - depth
        def f(x, w): p = top(x) - x[:, 1]; v = np.where(x[:, 0] > .0, (np.abs(x[:, 2]) - (x[:, 1] - yv) * slope) * .92, 1); return np.minimum(p, v)
        return f
    def cloud(s, *names):
        P, w = np.concatenate([s.parts[n][1].v for n in names]), np.concatenate([s.parts[n][1].a['w'] for n in names]); k = s.aw(w) < .25; return P[k], w[k]
    def skirt(s, name, mat, y1, y2, src, flare, split=.8, rows=9, seg=72, loose=None, fold=.004, seed=8):
        P, _ = s.cloud(*src); ys = np.linspace(y1, y2, rows); th = np.arange(seg) / seg * 2 * np.pi; V = []; prev = None
        for i, y in enumerate(ys):
            m = np.abs(P[:, 1] - y) < .012; q = P[m][:, [0, 2]]; H = ConvexHull(q); u = np.stack([np.cos(th), np.sin(th)], 1); k = H.equations[:, :2] @ u.T; t = np.where(k > 1e-9, -H.equations[:, 2][:, None] / np.maximum(k, 1e-9), 9).min(0)
            for _ in range(4): t = (np.roll(t, 1) + 2 * t + np.roll(t, -1)) / 4
            if prev is not None: t = np.maximum(t, prev * .985)
            prev = t; e = i / (rows - 1); r = t + .004 + flare * e; r = r + fold * e * np.sin(th * 9 + np.sin(th * 4) * 2) * 1.6; V.append(np.stack([r * np.cos(th), np.full(seg, y) - .01 * e * np.cos(th * 2), r * np.sin(th)], 1))
        V = np.concatenate(V); T = []
        for i in range(rows - 1):
            for a in range(seg): b = (a + 1) % seg; T += [[i * seg + a, i * seg + b, (i + 1) * seg + b], [i * seg + a, (i + 1) * seg + b, (i + 1) * seg + a]]
        T = np.array(T); e = np.repeat(np.linspace(0, 1, rows), seg); k = np.minimum(1, e * 1.3) * split; z = V[:, 2]; R = ss(-.07, .07, z); w = np.zeros((len(V), len(BN))); w[:, 0] = 1 - k; w[:, ID['thL']] = k * (1 - R); w[:, ID['thR']] = k * R; c = Cloth(V, T, w=w)
        n = np.cross(V[T[0][1]] - V[T[0][0]], V[T[0][2]] - V[T[0][0]])
        if n @ [V[0][0], 0, V[0][2]] < 0: c.t = c.t[:, ::-1]
        c = c.divide(); c.a['loose'] = np.clip((y1 - c.v[:, 1]) / (y1 - y2), 0, 1) * .8; s.parts[name] = (mat, c.rim()); return c
    def belt(s, name, mat, y, width, src, thick=.007, lift=.004, tails=.3, tailw=.04, knot=.026, tilt=0, side=0):
        P, w = s.cloud(*src); ax = np.array([tilt, 1, 0.]); c = ring(P, w, np.array([0, y, 0.]), ax, np.array([1., 0, 0]), width, lift, thick); 
        x = c.v[(np.abs(c.v[:, 2] - side) < .03) & (c.v[:, 0] > 0)][:, 0].max()
        if tails:
            wp = nearw(P, w, np.array([[x, y, side]]))[0]; k = blob(np.zeros((0, 3)), .01, [((x + .008, y, side - .012), knot * .62), ((x + .008, y, side + .012), knot * .62), ((x + .012, y - .012, side), knot * .55)], .006, .004); c = c + Cloth(k.v, k.t, w=np.repeat(wp[None], len(k.v), 0), loose=np.zeros(len(k.v)))
            for sg in (-1, 1): t = np.linspace(0, 1, 9); p = np.stack([x + .012 + .012 * np.sin(t * 3) + t * .012, y - .012 - t * tails * (1 if sg < 0 else .88), side + sg * (.012 + t * .055)], 1); wt = wp.copy(); c = c + ribbon(p, np.array([0, 0, tailw]), wt, .005)
        s.add(name, mat, c, None); s.parts[name][1].a['loose'] = c.a['loose']; return c
    def band(s, name, mat, a, b, t, width, thick=.005, src=None, lift=.001):
        """팔다리에 두르는 띠: a, b 관절 사이 t 지점"""
        c = None
        for S in 'LR':
            p, q = s.J[a + S], s.J[b + S]; o = p + (q - p) * t; ax = q - p; L = np.linalg.norm(ax); ax = ax / L; P, w = (s.v, s.w) if src is None else s.cloud(*src); m = np.linalg.norm(P - o, axis=1) < .13; r = ring(P[m], w[m], o, ax, np.array([1., 0, 0]) if abs(ax[0]) < .9 else np.array([0, 1., 0]), width, lift, thick, near=.014, seg=36); c = r if c is None else c + r
        s.add(name, mat, c); return c
    def gloves(s, name, mat, cuff, bulk=1.):
        g = q = None
        for S in 'LR':
            aw = s.W(s.w, 'ha' + S); m = aw > .75; H = s.v[m]; wr, kn, th = s.J['wr' + S], s.J['kn' + S], s.J['th' + S]; d = kn - wr; d /= np.linalg.norm(d); C0 = H.mean(0); idx = s.J['in' + S] - s.J['pi' + S]; idx /= np.linalg.norm(idx); pal = np.cross(d, idx); pal *= np.sign((C0 - (wr + kn) / 2) @ pal); fk = C0 + d * .02 + pal * .004
            ex = [(tuple(fk + d * .018 - pal * .008), .066 * bulk), (tuple(fk - idx * .022 + d * .012), .056 * bulk), (tuple(fk + idx * .022 + d * .012), .058 * bulk), (tuple(fk - d * .035), .052 * bulk)] + [(tuple(fk + idx * .052 + d * (.012 - .022 * i) + pal * (.03 - i * .004)), .026 * bulk) for i in range(3)]
            fa = s.J['wr' + S] - s.J['el' + S]; fa /= np.linalg.norm(fa); ex += [(tuple(wr - fa * t), .041 + .10 * max(0, t - .03) * .28) for t in np.linspace(-.03, .085, 8)]
            c = blob(H, .012, ex, .008, .0075); c = skin_like(c, s.v, s.w); near = (c.v - wr) @ fa; ww = np.zeros_like(c.a['w']); k = ss(-.03, .02, near); ww[:, ID['ha' + S]] = k; ww[:, ID['fb' + S]] = 1 - k; c.a['w'] = ww; cu = c.cut(-(near + .012)); cu.v = cu.v + cu.nrm() * .002; g2 = c.cut(near + .012); g = g2 if g is None else g + g2; q = cu if q is None else q + cu; s.hide |= s.W(s.w, 'ha' + S) + s.W(s.w, 'fb' + S) * (((s.v - wr) @ fa) > -.06) > .9
        s.add(name, mat, g); s.add(name + 'C', cuff, q)
    def boots(s, name, mat, sole, top, r=.011, lace=None):
        g = q = None; y1 = top
        for S in 'LR':
            m = (s.W(s.w, *[b + S for b in ('sh', 'sk', 'ft', 'to')]) > .6) & (s.v[:, 1] < y1 + .04); H = s.v[m]; toe = s.J['toe' + S]; d = toe - s.J['ank' + S]; d[1] = 0; d /= np.linalg.norm(d); foot = H[H[:, 1] < .07]; tip = foot[np.argmax(foot @ d)]
            ex = [(tuple(np.array([toe[0], .031, toe[2]]) + d * (.01 + i * .016)), .029 - i * .002) for i in range(4)]; sg = -1 if S == 'L' else 1; ex += [(tuple(np.array([toe[0], .028, toe[2]]) + np.array([0, 0, o])), .026) for o in (-.024, .024)]
            T_ = s.tri[m[s.tri].all(1)]; A_, B_, C_ = s.v[T_[:, 0]], s.v[T_[:, 1]], s.v[T_[:, 2]]; HH = np.concatenate([H] + [A_ * (1 - i / 6 - j / 6) + B_ * i / 6 + C_ * j / 6 for i in range(7) for j in range(7 - i)])  # 살갗 위를 촘촘히 채워 신발에 구멍이 없게
            c = blob(HH, r, ex, .008, .0082, flat=-.004); c.v = c.smooth(c.v, 4, .5); c = skin_like(c, s.v, s.w, k=16); ya = s.J['ank' + S][1]; kk = ss(ya - .03, ya + .05, c.v[:, 1]); tt = ss(-.03, .02, (c.v - toe) @ d); ww = np.zeros_like(c.a['w']); ww[:, ID['sk' + S]] = kk; ww[:, ID['ft' + S]] = (1 - kk) * (1 - tt); ww[:, ID['to' + S]] = (1 - kk) * tt; c.a['w'] = ww; k = c.cut(y1 - c.v[:, 1]).cut(c.v[:, 1] * 0 + 1 if False else np.ones(len(c.cut(y1 - c.v[:, 1]).v))); so = k.cut(.016 - k.v[:, 1]); so.v[:, 0] += 0; so.v = so.v + so.nrm() * [.004, 0, .004]; up = k.cut(k.v[:, 1] - .016).rim(.008); g = up if g is None else g + up; q = so if q is None else q + so
        s.hide |= (s.lw(s.w) > .9) & (s.v[:, 1] < y1 - .02); s.add(name, mat, g); s.add(name + 'S', sole, q)
    def shell(s, name, mat, f, h, n, seed=0):
        """털(수염, 짧은 머리): 얇은 껍질 여러 겹. loose 값에 층 높이를 담는다."""
        k = f(s.v, s.w); m = (k > -.012)[s.tri].any(1) & (s.W(s.w, 'head', 'neck')[s.tri].min(1) > .3); c = s.body.pick(m); d = f(c.v, c.a['w']); nn = c.smooth(c.nrm(), 2); nn /= np.linalg.norm(nn, axis=1, keepdims=True); P = None
        for i in range(n): e = (i + .5) / n; H = h(c.v) if callable(h) else h; q = Cloth(c.v + nn * (np.clip(d / .02, 0, 1) * H * e)[:, None] + [0, 0, 0], c.t, w=c.a['w'], loose=np.full(len(c.v), e) * 1., d=np.clip(d / .02, 0, 1)); q.a['loose'] = np.clip(.08 + .92 * e + np.clip((.011 - d) / .018, 0, 1), 0, 2); P = q if P is None else P + q
        s.parts[name] = (mat, P)

    # ---- 피부 그림
    def uvmask(s, val, size=1024):
        im = np.zeros((size, size)); U = s.vt * [size, -size] + [0, size]; T = np.concatenate([s.f[:, [0, 1, 2]], s.f[:, [0, 2, 3]]]); K = np.concatenate([s.ft[:, [0, 1, 2]], s.ft[:, [0, 2, 3]]]); vv = val[T]; pick = (vv != 0).any(1)
        for t, k in zip(vv[pick], K[pick]):
            p = U[k]; lo = np.floor(p.min(0) - 1).astype(int); hi = np.ceil(p.max(0) + 1).astype(int); lo = np.maximum(lo, 0); hi = np.minimum(hi, size - 1)
            if (hi < lo).any() or (hi - lo).max() > 600: continue
            X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1) + .5, np.arange(lo[1], hi[1] + 1) + .5); a, b, c = p; D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(D) < 1e-9: continue
            l1 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / D; l2 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / D; l3 = 1 - l1 - l2; o = .6 / max(1, np.sqrt(abs(D))) + .02; ok = (l1 > -o) & (l2 > -o) & (l3 > -o); z = l1 * t[0] + l2 * t[1] + l3 * t[2]; sub = im[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1]; sub[ok] = z[ok]
        return im
    def skin(s, paint=None, tone=(1, 1, 1), size=2048):
        im = 0
        for n, k in s.c['skin'].items(): im = im + np.asarray(Image.open(f'{ARA}/textures/skin_{n}_bare.jpg').convert('RGB').resize((size, size), Image.LANCZOS)).astype(float) * k
        # 근육 골은 어둡게, 솟은 곳은 밝게
        n = normals(s.v, s.tri); L = Cloth(s.v, s.tri).lap(); cv = 0; x = s.v; nn = n
        for it, g in ((3, 26), (12, 10)):
            y = s.v
            for _ in range(it): y = L @ y
            cv = cv + np.clip(((s.v - y) * n).sum(1) * g * 4, -.5, .5)
        bodyw = 1 - s.W(s.w, 'head') * .8; bodyw *= 1 - s.W(s.w, 'haL', 'haR') * .6; m = s.uvmask(np.where(np.abs(cv * bodyw) < 1e-4, 1e-4, cv * bodyw), size); m = np.asarray(Image.fromarray((m * 100 + 128).clip(0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(4))).astype(float) - 128; m /= 100
        im = im * (1 + np.clip(m, -.34, .22)[:, :, None] * [.9, 1.1, 1.15]) * tone
        for col, a in (paint(s) if paint else []): a = a[:, :, None]; im = im * (1 - a) + np.array(col) * a
        Image.fromarray(im.clip(0, 255).astype('u1')).save(f'{OUT}/{s.n}_skin.jpg', quality=82)
    def head_parts(s):
        c = s.c
        for nm, key, mat in ((c['hair'], 'hair', 'hair'), (c['brow'], 'brow', 'brow'), ('eyelashes_eyelashes02' if c['sex'] == 'female' else 'eyelashes_eyelashes01', 'lash', 'lash'), ('eyes_high-poly', 'eye', 'eye')):
            if not nm: continue
            meta, A = load_pack(f'proxies/{nm}.pack'); p, r, w = fit(meta, A, s.base); F, U = quads(A); v = s.T(p); hw = np.zeros((len(v), len(BN))); hw[:, ID['head']] = 1; m = mesh(v, F, U, A['uvs'].reshape(-1, 2).astype(float), hw); lo = np.zeros(len(m['v']))
            if nm == 'hair_afro01': hc = s.J['head'] + [.0, .075, 0]; dd = m['v'] - hc; dist = cKDTree(s.v).query(m['v'])[0]; m['v'] = m['v'] + dd * (.42 * ss(.002, .03, dist))[:, None]
            if key == 'hair': lo = np.clip((s.J['head'][1] + .02 - m['v'][:, 1]) / .2, 0, 1) * (m['v'][:, 0] < s.J['head'][0]) if 'pony' in nm else lo
            s.parts[key] = (mat, m, lo)
            if key != 'eye' and not os.path.exists(f'{OUT}/{nm}.png'):
                src = f'{ARA}/textures/{nm}.png'; src = src if os.path.exists(src) else src[:-3] + 'jpg'; im = Image.open(src); im = im.convert('RGBA' if im.mode in ('RGBA', 'P', 'LA') else 'RGB'); sz = 1024 if key == 'hair' and im.width > 600 else min(im.width, 256); im = im.resize((sz, sz), Image.LANCZOS); im.save(f'{OUT}/{nm}.png', optimize=True)
        e = f"{OUT}/eye_{c['eye']}.png"
        if not os.path.exists(e): Image.open(f"{ARA}/textures/eyes_{c['eye']}.png").convert('RGBA').resize((256, 256), Image.LANCZOS).save(e, optimize=True)
    def save(s):
        keep = ~s.hide[s.f].all(1); used = np.unique(s.f[keep]); n = normals(s.v, s.tri); m = mesh(s.v, s.f[keep], s.ft[keep], s.vt, s.w); m['n'] = n[m['src']]; m['dm'] = s.dm[m['src']]; P = [('skin', 'skin', m, None)]
        for k, x in s.parts.items():
            if len(x) == 3: P.append((k, x[0], x[1], x[2]))
            else: c = x[1]; P.append((k, x[0], dict(v=c.v, n=c.nrm(), i=c.t, w=c.a['w'], uv=None), c.a['loose']))
        buf = b''; head = {'joints': {k: np.round(v, 5).tolist() for k, v in s.J.items()}, 'bones': BN, 'height': round(float(s.height), 4), 'hair': s.c['hair'], 'brow': s.c['brow'], 'eye': s.c['eye'], 'female': s.c['sex'] == 'female', 'parts': []}; tri = 0
        def put(a):
            nonlocal buf
            while len(buf) % 4: buf += b'\0'
            o = len(buf); buf += a.tobytes(); return [o, len(a.ravel())]
        for k, mat, m, lo in P:
            w = m['w']; o = np.argsort(-w, 1)[:, :4]; q = np.take_along_axis(w, o, 1); q /= q.sum(1, keepdims=True); q8 = np.round(q * 255).astype(int); q8[:, 0] += 255 - q8.sum(1); d = dict(name=k, mat=mat, v=put(np.round(m['v'] * 12000).astype('<i2')), n=put(np.round(m['n'] * 127).astype('i1')), si=put(o.astype('u1')), sw=put(q8.astype('u1')))
            if m.get('uv') is not None: d['uv'] = put(np.round(np.clip(m['uv'], 0, 1) * 65535).astype('<u2'))
            if lo is not None and np.any(lo): d['lo'] = put(np.round(np.clip(lo, 0, 2) * 100).astype('u1'))
            if 'dm' in m: d['dm'] = put(np.round(m['dm'] * 12000).astype('<i2'))
            assert len(m['v']) < 65536; d['i'] = put(m['i'].astype('<u2')); head['parts'].append(d); tri += len(m['i'])
        h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); raw = struct.pack('<I', len(h)) + h + buf; open(f'{OUT}/{s.n}.js', 'w').write('export default "' + base64.b64encode(raw).decode() + '";\n'); print('  ', s.n, '삼각형', tri, '크기', len(raw) // 1024, 'KB', {p[0]: len(p[2]['i']) for p in P})

from wear import WEAR
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); from concurrent.futures import ProcessPoolExecutor
    def one(n): m = Man(n, C[n]); m.head_parts(); WEAR[n](m); m.save()
    names = sys.argv[1:] or list(C)
    import multiprocessing as mp
    with ProcessPoolExecutor(min(3, len(names)), mp_context=mp.get_context('fork')) as ex: list(ex.map(one, names))
