"""MakeHuman(CC0) 기본 인체에서 캐릭터 몸을 빚는다. 좌표: +x 앞, +y 위, +z 오른쪽(캐릭터 기준), 단위 m."""
import gzip, json, os, struct
import numpy as np

MH = os.environ.get('MH_DATA', '/home/user/makehumancommunity/makehuman/makehuman/data')
ARA = os.environ.get('ARA_DATA', '/tmp/claude-0/s/667372463820/scratchpad/dl/ara3d-data/package/assets')

def load_pack(f):
    b = gzip.open(f'{ARA}/{f}').read(); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); base = 8 + n
    T = {'Uint32Array': '<u4', 'Uint8Array': 'u1', 'Float32Array': '<f4', 'Uint16Array': '<u2', 'Int16Array': '<i2'}
    base += (4 - base % 4) % 4
    return h['meta'], {a['name']: np.frombuffer(b, T[a['type']], a['length'], base + a['offset']) for a in h['arrays']}

class Base:
    def __init__(s):
        V, VT, F, FT, G = [], [], [], [], []; g = ''
        for l in open(f'{MH}/3dobjs/base.obj'):
            p = l.split()
            if not p: continue
            if p[0] == 'v': V.append([float(x) for x in p[1:4]])
            elif p[0] == 'vt': VT.append([float(x) for x in p[1:3]])
            elif p[0] == 'g': g = p[1]
            elif p[0] == 'f':
                q = [x.split('/') for x in p[1:]]
                if len(q) == 3: q.append(q[2])
                F.append([int(x[0]) - 1 for x in q]); FT.append([int(x[1]) - 1 for x in q]); G.append(g)
        s.v, s.vt, s.f, s.ft, s.g = np.array(V), np.array(VT), np.array(F), np.array(FT), np.array(G)
        s.body = s.g == 'body'
        sk = json.load(open(f'{MH}/rigs/default.mhskel')); s.joints, s.bones = sk['joints'], sk['bones']
        w = json.load(open(f'{MH}/rigs/default_weights.mhw'))['weights']; s.bn = list(s.bones); s.w = np.zeros((len(V), len(s.bn)))
        for i, b in enumerate(s.bn):
            for vi, x in w.get(b, []): s.w[vi, i] = x
        s.w[s.w.sum(1) == 0, s.bn.index('root')] = 1; s.w /= s.w.sum(1, keepdims=True); s.cache = {}
    def target(s, name):
        if name not in s.cache:
            rows = [l.split()[:4] for l in open(f'{MH}/targets/{name}.target') if l.strip() and l[0] != '#']; a = np.array(rows, float).reshape(-1, 4); s.cache[name] = (a[:, 0].astype(int), a[:, 1:4])
        return s.cache[name]
    def joint(s, v, n): return v[s.joints[n]].mean(0)

def shape(B, sex, race, muscle, weight, height=.5, ideal=.7, extra=()):
    """race: {asian:.., african:.., caucasian:..}. 0~1 값은 MakeHuman 슬라이더와 같다."""
    v = B.v.copy()
    def add(n, k):
        if k: i, d = B.target(n); v[i] += d * k
    def tri(x, lo, mid, hi): return [(lo, max(0, 1 - 2 * x)), (mid, 1 - abs(2 * x - 1)), (hi, max(0, 2 * x - 1))]
    for r, k in race.items(): add(f'macrodetails/{r}-{sex}-young', k)
    for mn, mk in tri(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle'):
        for wn, wk in tri(weight, 'minweight', 'averageweight', 'maxweight'):
            k = mk * wk
            if not k: continue
            add(f'macrodetails/universal-{sex}-young-{mn}-{wn}', k)
            if height != .5: add(f'macrodetails/height/{sex}-young-{mn}-{wn}-{"max" if height > .5 else "min"}height', k * abs(height - .5) * 2)
            if ideal: add(f'macrodetails/proportions/{sex}-young-{mn}-{wn}-idealproportions', k * ideal)
    for n, k in extra:
        if '{lr}' in n:
            for c in 'lr': add(n.replace('{lr}', c), k)
        else: add(n, k)
    return v

def rot(axis, a):
    x, y, z = axis / np.linalg.norm(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])

def pose_hands(B, v, curl, thumb=(35, 30, 40), spread=0):
    """curl: 손가락 세 마디를 굽히는 각도(도)."""
    out = v.copy()
    for S in 'LR':
        J = lambda n: B.joint(v, n)
        hd = lambda b: J(B.bones[b + '.' + S]['head']); tl = lambda b: J(B.bones[b + '.' + S]['tail'])
        wr = hd('wrist'); across = hd('finger5-1') - hd('finger2-1'); along = hd('finger3-1') - wr
        n = np.cross(along, across); n /= np.linalg.norm(n); sg = 1 if S == 'L' else -1
        M = {}; e1 = tl('finger3-1') - hd('finger3-1'); e3 = tl('finger3-3') - hd('finger3-3'); bend = np.sign(np.cross(e1, e3) @ across)
        n = np.cross(across, along) * bend; n /= np.linalg.norm(n)  # 손바닥 쪽
        for f in '2345':
            axis = hd('finger5-1') - hd('finger2-1'); T = np.eye(4); fan = (float(f) - 3.5) * spread
            for k in '123':
                b = f'finger{f}-{k}'; p = hd(b); a = np.radians(curl[int(k) - 1])
                R = rot(axis, a * bend)
                if k == '1' and fan: R = R @ rot(n, np.radians(fan) * sg)
                L = np.eye(4); L[:3, :3] = R; L[:3, 3] = p - R @ p; T = T @ L; M[b] = T
        T = np.eye(4); d1 = tl('finger1-1') - hd('finger1-1'); ax = across / np.linalg.norm(across)
        fw = along / np.linalg.norm(along)
        for k, a in zip('123', thumb):
            b = f'finger1-{k}'; p = hd(b); d = tl(b) - hd(b)
            # 엄지는 손바닥을 가로질러 접힌다
            axis = np.cross(d / np.linalg.norm(d), across / np.linalg.norm(across) * .85 + n * .5); R = rot(axis, np.radians(a)); L = np.eye(4); L[:3, :3] = R; L[:3, 3] = p - R @ p; T = T @ L; M[b] = T
        acc = np.zeros_like(v); tot = np.zeros(len(v))
        for b, T in M.items():
            w = B.w[:, B.bn.index(b + '.' + S)]; i = w > 0; acc[i] += w[i, None] * (v[i] @ T[:3, :3].T + T[:3, 3]); tot += w
        i = tot > 0; out[i] = acc[i] + v[i] * (1 - tot[i])[:, None]
    return out
SG = {'L': 1, 'R': 1}

def to_game(v): return np.stack([v[:, 2], v[:, 1], -v[:, 0]], 1) * .1

def fit(meta, A, v):
    """옷, 머리, 눈썹처럼 몸에 붙는 메시를 바뀐 몸에 맞춘다."""
    r = A['refs'].reshape(-1, 3); w = A['weights'].reshape(-1, 3); o = A['offsets'].reshape(-1, 3)
    s = np.array([abs(v[a, k] - v[b, k]) / d for k, (a, b, d) in enumerate(meta['scale'])])
    return (v[r] * w[:, :, None]).sum(1) + o * s, r, w

def quads(A):
    n = A['faceSizes'].astype(int); fv, ft = A['faceVerts'].astype(int), A['faceUVs'].astype(int); F, T, i = [], [], 0
    if len(fv) == 4 * len(n) and (n == 4).all(): return fv.reshape(-1, 4), ft.reshape(-1, 4)
    for k in n:
        a, b = fv[i:i + k].tolist(), ft[i:i + k].tolist(); i += k
        for q in range(1, k - 1, 2): F.append([a[0], a[q], a[q + 1], a[min(q + 2, k - 1)]]); T.append([b[0], b[q], b[q + 1], b[min(q + 2, k - 1)]])
    return np.array(F), np.array(T)

def mesh(v, f, ft, vt, w=None):
    """사각형 면 -> UV 이음새에서 나눈 삼각형 메시. 법선은 이음새와 무관하게 부드럽다."""
    tri = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); tt = np.concatenate([ft[:, [0, 1, 2]], ft[:, [0, 2, 3]]])
    ok = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2]); tri, tt = tri[ok], tt[ok]
    n = normals(v, tri); key = tri.astype(np.int64) * (len(vt) + 1) + tt; u, inv = np.unique(key.ravel(), return_inverse=True)
    vi, ti = u // (len(vt) + 1), u % (len(vt) + 1)
    return dict(v=v[vi], n=n[vi], uv=vt[ti], i=inv.reshape(-1, 3), src=vi, w=None if w is None else w[vi])

def normals(v, tri):
    fn = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]); n = np.zeros_like(v)
    for k in range(3): np.add.at(n, tri[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
