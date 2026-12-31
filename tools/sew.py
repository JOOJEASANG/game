"""옷 재단: 몸 표면에서 천을 떠내 부풀리고, 주름을 넣고, 깃과 밑단을 정확히 잘라낸다."""
import numpy as np
from scipy import sparse
from scipy.spatial import cKDTree, ConvexHull
from human import normals

def noise3(p, seed=0):
    rng = np.random.default_rng(seed); P = rng.permutation(256); P = np.concatenate([P, P, P]); G = rng.normal(size=(256, 3)); G /= np.linalg.norm(G, axis=1, keepdims=True)
    i = np.floor(p).astype(int); f = p - i; u = f * f * f * (f * (f * 6 - 15) + 10); i &= 255; r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                g = G[P[P[P[i[:, 0] + a] + i[:, 1] + b] + i[:, 2] + c] & 255]; d = f - [a, b, c]
                r = r + (g * d).sum(1) * np.where(a, u[:, 0], 1 - u[:, 0]) * np.where(b, u[:, 1], 1 - u[:, 1]) * np.where(c, u[:, 2], 1 - u[:, 2])
    return r * 1.6

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

class Cloth:
    """v 위치, t 삼각형, a 속성(보간됨: 스킨 가중치, 몸 위치 등)"""
    def __init__(s, v, t, **a): s.v, s.t, s.a = v, t, a
    def pick(s, mask):
        t = s.t[mask]; u, inv = np.unique(t, return_inverse=True); return Cloth(s.v[u], inv.reshape(-1, 3), **{k: x[u] for k, x in s.a.items()})
    def divide(s):
        e = np.sort(np.concatenate([s.t[:, [0, 1]], s.t[:, [1, 2]], s.t[:, [2, 0]]]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel(); n = len(s.v); m = len(s.t); a, b, c = s.t.T; x, y, z = n + inv[:m], n + inv[m:2 * m], n + inv[2 * m:]
        mid = lambda q: np.concatenate([q, (q[u[:, 0]] + q[u[:, 1]]) / 2]); return Cloth(mid(s.v), np.concatenate([np.stack(k, 1) for k in ((a, x, z), (x, b, y), (z, y, c), (x, y, z))]), **{k: mid(q) for k, q in s.a.items()})
    def lap(s):
        e = np.concatenate([s.t[:, [0, 1]], s.t[:, [1, 2]], s.t[:, [2, 0]]]); key, cnt = np.unique(np.sort(e, 1), axis=0, return_counts=True); bd = key[cnt == 1]; n = len(s.v); isb = np.zeros(n, bool); isb[bd.ravel()] = True
        inner = key[~(isb[key[:, 0]] & isb[key[:, 1]])]; I = np.concatenate([inner[:, 0], inner[:, 1], bd[:, 0], bd[:, 1]]); J = np.concatenate([inner[:, 1], inner[:, 0], bd[:, 1], bd[:, 0]]); keep = ~isb[I]; keep[len(inner) * 2:] = True
        M = sparse.csr_matrix((np.ones(keep.sum()), (I[keep], J[keep])), (n, n)); d = np.asarray(M.sum(1)).ravel(); d[d == 0] = 1; s.bd = bd; return sparse.diags(1 / d) @ M
    def smooth(s, x, it, k=.6):
        L = s.lap()
        for _ in range(it): x = x + (L @ x - x) * k
        return x
    def nrm(s): return normals(s.v, s.t)
    def cut(s, f):
        """f>0 인 쪽만 남기고 경계를 매끈하게 자른다."""
        f = np.where(np.abs(f) < 1e-6, 1e-6, f); T, new, key = [], [], {}; n = len(s.v)
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in key: key[k] = n + len(new); new.append((a, b, f[a] / (f[a] - f[b])))
            return key[k]
        g = f[s.t] > 0; c = g.sum(1); T += s.t[c == 3].tolist()
        for t, q in zip(s.t[(c > 0) & (c < 3)], g[(c > 0) & (c < 3)]):
            if q.sum() == 1: i = int(np.argmax(q)); a, b, d = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; T.append([a, mid(a, b), mid(a, d)])
            else: i = int(np.argmin(q)); a, b, d = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; x, y = mid(a, b), mid(a, d); T += [[x, b, d], [x, d, y]]
        if new: a, b, w = np.array([x[0] for x in new]), np.array([x[1] for x in new]), np.array([x[2] for x in new]); ip = lambda q: np.concatenate([q, q[a] + (q[b] - q[a]) * w.reshape(-1, *[1] * (q.ndim - 1))])
        else: ip = lambda q: q
        T = np.array(T, int).reshape(-1, 3); r = Cloth(ip(s.v), T, **{k: ip(q) for k, q in s.a.items()}); return r.pick(np.ones(len(T), bool))
    def rim(s, depth=.008):
        """가장자리에 천 두께를 준다."""
        s.lap(); bd = s.bd; n = s.nrm(); u, inv = np.unique(bd, return_inverse=True); inv = inv.reshape(-1, 2); m = len(s.v); e = {tuple(x) for x in np.concatenate([s.t[:, [0, 1]], s.t[:, [1, 2]], s.t[:, [2, 0]]]).tolist()}
        T = []; k = len(u)
        for (a, b), (i, j) in zip(bd.tolist(), inv.tolist()):
            if (a, b) not in e: a, b, i, j = b, a, j, i
            T += [[m + j, m + i, m + k + i], [m + j, m + k + i, m + k + j]]
        q = s.v[u]; return Cloth(np.concatenate([s.v, q, q - n[u] * depth]), np.concatenate([s.t, np.array(T, int).reshape(-1, 3)]), **{k: np.concatenate([q, q[u], q[u]]) for k, q in s.a.items()})
    def __add__(s, o): return Cloth(np.concatenate([s.v, o.v]), np.concatenate([s.t, o.t + len(s.v)]), **{k: np.concatenate([q, o.a[k]]) for k, q in s.a.items()})

def tailor(body, mask, off, minc=.004, it=20, fold=None, amp=0, div=1, wsm=12, re=6):
    """body: Cloth(몸). mask: 삼각형 선택. off: 정점마다 띄울 거리."""
    c = body.pick(mask); c.a['off'] = c.a['off_'] if 'off_' in c.a else np.zeros(len(c.v))
    for _ in range(div): c = c.divide()
    B = c.v.copy(); N = c.nrm(); N = c.smooth(N, 3); N /= np.linalg.norm(N, axis=1, keepdims=True); o = off(B, c.a); S = c.smooth(B, it); c.v = S; n = c.nrm(); c.v = S + n * o[:, None]
    lim = np.minimum(minc, o); L = c.lap()
    for _ in range(4):  # 몸에 파묻힌 곳은 둘레까지 넓게 함께 밀어내 굴곡이 비치지 않게 한다
        need = np.maximum(0, lim - ((c.v - B) * N).sum(1))
        if re:
            for _ in range(re): need = np.maximum(need, (L @ need) * 1.02)
            need = c.smooth(need, re)
        c.v = c.v + N * need[:, None]; c.v = c.smooth(c.v, re, .5)
    if fold is not None: c.v = c.v + c.nrm() * fold(c.v, c.a)[:, None]
    c.a['w'] = np.maximum(0, c.smooth(c.a['w'], wsm)); c.a['w'] /= c.a['w'].sum(1, keepdims=True); c.a['B'] = B
    return c

def ring(pts, wts, center, axis, front, width, lift=.003, thick=.006, near=.009, seg=56, hull=True, rows=3, tilt=None, smooth=2):
    """허리띠, 완장, 머리띠처럼 몸을 감는 띠."""
    axis = axis / np.linalg.norm(axis); fr = front - axis * (front @ axis); fr /= np.linalg.norm(fr); sd = np.cross(axis, fr); th = np.arange(seg) / seg * 2 * np.pi; dirs = np.cos(th)[:, None] * fr + np.sin(th)[:, None] * sd
    prof = []
    for r in range(rows):
        h = (r / (rows - 1) - .5) * width; d = pts - center - axis * h; m = np.abs(d @ axis) < near; q = d[m]; x, y = q @ fr, q @ sd; P = np.stack([x, y], 1)
        if hull:
            H = ConvexHull(P); P2 = P[H.vertices]; rad = np.zeros(seg)
            for i, a in enumerate(th):
                u = np.array([np.cos(a), np.sin(a)]); k = H.equations[:, :2] @ u; t = np.where(k > 1e-9, -H.equations[:, 2] / np.maximum(k, 1e-9), 9); rad[i] = t.min()
        else:
            ang = np.arctan2(y, x); R = np.hypot(x, y); rad = np.array([np.max(R[np.abs(np.angle(np.exp(1j * (ang - a)))) < .16], initial=0) for a in th])
        md = np.median([np.roll(rad, k) for k in range(-6, 7)], 0); bad = (rad > md * 1.45) | (rad < md * .55); rad = np.where(bad, md, rad)  # 튀는 값 하나가 가시처럼 솟지 않게
        for _ in range(smooth): rad = (np.roll(rad, 1) + rad * 2 + np.roll(rad, -1)) / 4
        prof.append(rad)
    V, g = [], []
    out = [(r, lift + thick * (1 if 0 < r < rows - 1 or rows < 3 else .72)) for r in range(rows)] + [(r, lift - .012) for r in (rows - 1, 0)]
    for r, l in out:
        h = (r / (rows - 1) - .5) * width; V.append(center + axis * h + dirs * (prof[r] + l)[:, None])
    V = np.concatenate(V); k = len(out); T = []
    for i in range(k):
        j = (i + 1) % k
        for a in range(seg): b = (a + 1) % seg; T += [[i * seg + a, i * seg + b, j * seg + b], [i * seg + a, j * seg + b, j * seg + a]]
    c = Cloth(V, np.array(T)); c.a['w'] = nearw(pts, wts, V); c.a['loose'] = np.zeros(len(V))
    if (np.cross(V[T[0][1]] - V[T[0][0]], V[T[0][2]] - V[T[0][0]]) @ dirs[0]) < 0: c.t = c.t[:, ::-1]
    return c

def nearw(pts, wts, q, k=8):
    d, i = cKDTree(pts).query(q, k); w = 1 / (d + .004) ** 2; w /= w.sum(1, keepdims=True); return (wts[i] * w[:, :, None]).sum(1)

def ribbon(path, widthv, w, thick=.004, loose=None, seg=None):
    """매듭 끈처럼 늘어지는 납작한 띠. path: Nx3, widthv: 폭 방향 벡터"""
    path = np.array(path, float); n = len(path); tan = np.gradient(path, axis=0); nn = np.cross(tan, widthv); nn /= np.linalg.norm(nn, axis=1, keepdims=True); V = []
    for a, b in ((-.5, -1), (.5, -1), (.5, 1), (-.5, 1)): V.append(path + np.asarray(widthv) * a + nn * b * thick / 2)
    V = np.stack(V, 1).reshape(-1, 3); T = []
    for i in range(n - 1):
        for k in range(4): a, b = i * 4 + k, i * 4 + (k + 1) % 4; T += [[a, b, b + 4], [a, b + 4, a + 4]]
    T += [[0, 2, 1], [0, 3, 2], [4 * n - 4, 4 * n - 3, 4 * n - 2], [4 * n - 4, 4 * n - 2, 4 * n - 1]]; c = Cloth(V, np.array(T)); c.a['w'] = np.repeat(w[None], len(V), 0); c.a['loose'] = np.repeat(np.linspace(0, 1, n) if loose is None else loose, 4); return fixout(c)

def blob(pts, r, extra=(), blur=.006, h=.0055, flat=None, iso=0.):
    """점과 구를 부드럽게 녹여 붙인 덩어리(글러브, 신발, 매듭)."""
    from skimage.measure import marching_cubes, label
    from scipy.ndimage import gaussian_filter
    E = np.array([[*c, q] for c, q in extra]).reshape(-1, 4); allp = np.concatenate([pts, E[:, :3] - E[:, 3:], E[:, :3] + E[:, 3:]]) if len(E) else pts; lo, hi = allp.min(0) - r - .03, allp.max(0) + r + .03; n = np.ceil((hi - lo) / h).astype(int); ax = [lo[k] + np.arange(n[k]) * h for k in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    F = r - cKDTree(pts).query(G)[0] if len(pts) else np.full(len(G), -1.)
    for x, y, z, q in E: F = np.maximum(F, q - np.linalg.norm(G - [x, y, z], axis=1))
    F = F.reshape(n); out = label(F < 0, connectivity=1); o = out == out[0, 0, 0]; F = np.where(o, F, np.maximum(F, .01)); F = np.clip(F, -.02, .02); F = gaussian_filter(F, blur / h)
    if flat is not None: Y = ax[1][None, :, None]; F = np.minimum(F, Y - flat)
    v, t, _, _ = marching_cubes(F, iso); return fixout(Cloth(v * h + lo, t.astype(int)))

def fixout(c):
    vol = (c.v[c.t[:, 0]] * np.cross(c.v[c.t[:, 1]], c.v[c.t[:, 2]])).sum()
    if vol < 0: c.t = c.t[:, ::-1]
    return c
def skin_like(c, pts, wts, loose=0, k=8): c.a['w'] = nearw(pts, wts, c.v, k); c.a['loose'] = np.full(len(c.v), float(loose)); return c
