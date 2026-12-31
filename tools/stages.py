"""무대를 Blender(Cycles)로 짓고 조명을 미리 계산해 굽는다.
  python3 tools/stages.py <alley|pit|palace|roof> preview <그림.png>   빠른 미리보기
  python3 tools/stages.py <이름> bake                                  assets/stage/ 에 저장
재질은 모두 절차적으로 만든다. 좌표: Blender (x, y, z위) -> 게임 (x, z, -y)."""
import bpy, sys, os, math, random, json, struct, base64
import numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('STAGE_OUT') or os.path.join(HERE, '..', 'assets', 'stage'); FONT = os.environ.get('KFONT', '')
R = random.Random(7); PI = math.pi

# ---------- 재질
def mat(name, build):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes.get('Principled BSDF'); build(N(nt), b); return m
class N:
    def __init__(s, nt): s.nt = nt; s.co = None
    def n(s, t, **k):
        x = s.nt.nodes.new(t)
        for a, v in k.items():
            if a.startswith('i_'):
                key = a[2:].replace('_', ' '); tgt = next((i for i in x.inputs if i.name == key or i.identifier == key), x.inputs[0])
                if hasattr(v, 'links') or isinstance(v, bpy.types.NodeSocket): s.nt.links.new(v, tgt)
                else: tgt.default_value = v
            else: setattr(x, a, v)
        return x
    def pos(s, sx=1, sy=1, sz=1):
        g = s.n('ShaderNodeNewGeometry'); m = s.n('ShaderNodeMapping', i_Vector=g.outputs['Position']); m.inputs['Scale'].default_value = (sx, sy, sz); return m.outputs[0]
    def wall(s):  # 벽면 좌표: 가로 = 벽을 따라, 세로 = 높이
        g = s.n('ShaderNodeNewGeometry'); a = s.n('ShaderNodeSeparateXYZ', i_Vector=g.outputs['Position']); b = s.n('ShaderNodeSeparateXYZ', i_Vector=g.outputs['Normal'])
        ab = s.n('ShaderNodeMath', operation='ABSOLUTE'); s.nt.links.new(b.outputs[0], ab.inputs[0]); gt = s.n('ShaderNodeMath', operation='GREATER_THAN'); s.nt.links.new(ab.outputs[0], gt.inputs[0]); gt.inputs[1].default_value = .6
        mx = s.n('ShaderNodeMix'); s.nt.links.new(gt.outputs[0], mx.inputs[0]); s.nt.links.new(a.outputs[0], mx.inputs[2]); s.nt.links.new(a.outputs[1], mx.inputs[3]); c = s.n('ShaderNodeCombineXYZ'); s.nt.links.new(mx.outputs[0], c.inputs[0]); s.nt.links.new(a.outputs[2], c.inputs[1]); return c.outputs[0]
    def noise(s, scale, detail=6, rough=.6, v=None, dist=0): return s.n('ShaderNodeTexNoise', i_Scale=scale, i_Detail=detail, i_Roughness=rough, i_Distortion=dist, i_Vector=v if v is not None else s.pos()).outputs[0]
    def ramp(s, f, *st):
        r = s.n('ShaderNodeValToRGB', i_Fac=f); e = r.color_ramp.elements
        while len(e) < len(st): e.new(.5)
        for x, (p, c) in zip(e, st): x.position = p; x.color = (*c, 1) if len(c) == 3 else c
        return r.outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        m = s.n('ShaderNodeMix', data_type='RGBA', blend_type=mode)
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, bpy.types.NodeSocket): s.nt.links.new(v, m.inputs[i])
            else: m.inputs[i].default_value = v if i == 0 else (*v, 1)
        return m.outputs[2]
    def up(s, b, col=None, rough=None, h=None, hs=.3, hd=.03, **k):
        if col is not None: s.set(b, 'Base Color', col)
        if rough is not None: s.set(b, 'Roughness', rough)
        if h is not None: s.set(b, 'Normal', s.n('ShaderNodeBump', i_Strength=hs, i_Distance=hd, i_Height=h).outputs[0])
        for a, v in k.items(): s.set(b, a, v)
    def set(s, b, name, v):
        if isinstance(v, bpy.types.NodeSocket): s.nt.links.new(v, b.inputs[name])
        else: b.inputs[name].default_value = (*v, 1) if isinstance(v, tuple) and len(v) == 3 else v

def grime(n, base, dark, sc=.9, lo=.35, hi=.7): return n.mix(n.ramp(n.noise(sc, 9, .68), (lo, (0, 0, 0)), (hi, (1, 1, 1))), dark, base)
def brick(c1=(.19, .075, .05), c2=(.10, .045, .035), mortar=(.12, .11, .10)):
    def f(n, b):
        t = n.n('ShaderNodeTexBrick', i_Vector=n.wall(), i_Color1=(*c1, 1), i_Color2=(*c2, 1), i_Mortar=(*mortar, 1), i_Scale=1, i_Mortar_Size=.008, i_Mortar_Smooth=.3); t.inputs['Brick Width'].default_value = .24; t.inputs['Row Height'].default_value = .078
        c = grime(n, t.outputs[0], (.02, .018, .017), .7, .3, .75); c = n.mix(n.ramp(n.noise(6, 8, .7), (.55, (0, 0, 0)), (.8, (.35, .35, .35))), c, (.22, .19, .17)); n.up(b, c, .85, t.outputs[1], -.5, .02)
    return f
def concrete(c=(.21, .2, .185), d=(.05, .048, .045), sc=.6, wet=None):
    def f(n, b):
        h = n.noise(9, 10, .7); col = grime(n, c, d, sc, .28, .72); col = n.mix(.35, col, n.ramp(h, (.3, (.0, .0, .0)), (.7, (1, 1, 1))), 'OVERLAY'); v = n.noise(1, 10, .75, n.pos(3.2, 3.2, .16)); col = n.mix(n.ramp(v, (.52, (0, 0, 0)), (.72, (.7, .7, .7))), col, tuple(x * .22 for x in c))
        n.up(b, col, .82 if wet is None else wet, h, .35, .02)
    return f
def paint(c, rust=.55, rough=.55):
    def f(n, b):
        k = n.ramp(n.noise(2.2, 10, .72), (rust, (0, 0, 0)), (rust + .08, (1, 1, 1))); r = n.ramp(n.noise(14, 8, .7), (.3, (.06, .022, .012)), (.7, (.24, .085, .03))); col = n.mix(k, grime(n, c, tuple(x * .35 for x in c), 1.2), r); n.up(b, col, rough, k, .3, .01)
    return f
def wood(c=(.11, .055, .028), d=(.03, .015, .009), ax='x'):
    def f(n, b): v = n.pos(*{'x': (1.2, 14, 14), 'y': (14, 1.2, 14), 'z': (14, 14, 1.2)}[ax]); g = n.noise(1.6, 9, .65, v, 1.2); n.up(b, grime(n, n.ramp(g, (.3, d), (.7, c)), tuple(x * .4 for x in c), .8, .2, .6), .7, g, .3, .015)
    return f
def emit(c, k): return lambda n, b: n.up(b, (0, 0, 0), 1., **{'Emission Color': c, 'Emission Strength': k})
def plain(c, r=.8, m=0): return lambda n, b: n.up(b, grime(n, c, tuple(x * .45 for x in c), 1.5), r, Metallic=m)

# ---------- 모양
OBJ = []
def fin(o, m, grp='env', dens=1.): o.data.materials.clear(); o.data.materials.append(m); o['grp'] = grp; o['dens'] = dens; OBJ.append(o); return o
def rawmesh(vs, fs, m, **k):
    me = bpy.data.meshes.new('m'); me.from_pydata(vs, [], fs); me.update(); o = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(o); return fin(o, m, **k)
def box(x, y, z, w, d, h, m, rz=0, bevel=0, **k):
    """z: 바닥 높이"""
    c, s = math.cos(rz), math.sin(rz); V = []
    for zz in (z, z + h):
        for a, b in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)): V.append((x + a * c - b * s, y + a * s + b * c, zz))
    F = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(3, 2, 1, 0)] if z > .02 else [])
    o = rawmesh(V, F, m, **k)
    if bevel: q = o.modifiers.new('b', 'BEVEL'); q.width = bevel; q.segments = 2
    return o
def cyl(p, q, r, m, n=14, r2=None, cap=True, smooth=True, **k):
    p, q = Vector(p), Vector(q); d = (q - p).normalized(); a = d.orthogonal().normalized(); b = d.cross(a); r2 = r if r2 is None else r2; V = []
    for c, rr in ((p, r), (q, r2)): V += [tuple(c + (a * math.cos(t) + b * math.sin(t)) * rr) for t in [i / n * 2 * PI for i in range(n)]]
    F = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + ([tuple(range(n))[::-1], tuple(range(n, 2 * n))] if cap else []); o = rawmesh(V, F, m, **k)
    if smooth:
        for f in o.data.polygons: f.use_smooth = len(f.vertices) == 4
    return o
def wire(p, q, sag, r, m, n=10):
    p, q = Vector(p), Vector(q); P = [p.lerp(q, i / n) - Vector((0, 0, sag * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)]
    for a, b in zip(P, P[1:]): cyl(a, b, r, m, 5, cap=False, dens=.3)
def text(s, x, y, z, rz, size, m, ext=.03, vertical=False, **k):
    c = bpy.data.curves.new('t', 'FONT'); c.body = '\n'.join(s) if vertical else s; c.font = bpy.data.fonts.load(FONT, check_existing=True) if FONT else c.font; c.size = size; c.extrude = ext; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.space_line = .92; c.resolution_u = 3
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = (PI / 2, 0, rz); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o); me.transform(o.matrix_world); bpy.data.objects.remove(o); q = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(q); return fin(q, m, **k)
def ring_at(a, r): return r * math.cos(a), r * math.sin(a)
def area(x, y, z, sx, sy, power, col, look=(0, 0, 0), spread=None):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = power; l.color = col; o = bpy.data.objects.new('a', l); o.location = (x, y, z); o.rotation_euler = (Vector(look) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
    if spread: l.spread = spread
def point(x, y, z, power, col, r=.08): l = bpy.data.lights.new('p', 'POINT'); l.energy = power; l.color = col; l.shadow_soft_size = r; o = bpy.data.objects.new('p', l); o.location = (x, y, z); bpy.context.collection.objects.link(o)
def spot(x, y, z, look, power, col, ang=60, blend=.5, r=.15): l = bpy.data.lights.new('s', 'SPOT'); l.energy = power; l.color = col; l.spot_size = math.radians(ang); l.spot_blend = blend; l.shadow_soft_size = r; o = bpy.data.objects.new('s', l); o.location = (x, y, z); o.rotation_euler = (Vector(look) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
def floor(m, r=13.5, n=1):
    s = r; return rawmesh([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [(0, 1, 2, 3)], m, grp='floor')
def world(c, k): w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (*c, 1); w.node_tree.nodes['Background'].inputs[1].default_value = k
def thin(q, f, g):
    """구경꾼 몸을 가볍게 줄인다. 면마다 옷 종류(0 윗옷, 1 바지, 2 살, 3 머리)를 남긴다"""
    H_ = g[:, 1].max(); F = [t for t in (tuple(dict.fromkeys(t))[::-1] for t in f.tolist()) if len(t) > 2]; me = bpy.data.meshes.new('t'); me.from_pydata([tuple(x) for x in q], [], F); o = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(o)
    for m in range(4): me.materials.append(None)
    for p in me.polygons: y = g[list(p.vertices), 1].mean() / H_; x = g[list(p.vertices), 0].mean(); z = abs(g[list(p.vertices), 2].mean()); p.material_index = 3 if y > .945 or (y > .87 and x < .0) else 2 if y > .845 or (z > .62) else 0 if y > .52 else 1
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, 1500 / sum(len(t) - 2 for t in F)); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; R = np.array([v.co[:] for v in e.vertices]), [tuple(p.vertices) for p in e.polygons], [p.material_index for p in e.polygons]; bpy.data.objects.remove(o); return R
def crowd(rings, seed=3):
    """구경꾼: MakeHuman 저해상도 몸에 어두운 옷 색을 입힌다"""
    sys.path.insert(0, HERE); import human as H
    rr = random.Random(seed); B = H.Base(); bodies = []
    for sex, hh in (('male', .6), ('male', .45), ('female', .5)):
        v = H.shape(B, sex, {'asian': 1}, .5, .5, hh, .5); meta, A = H.load_pack(f'proxies/body_{sex}_generic.pack'); p, rf, rw = H.fit(meta, A, v); f, _ = H.quads(A); g = H.to_game(p); g[:, 1] -= g[:, 1].min(); up, lo = [[i for i, b in enumerate(B.bn) if b.endswith('.' + S) and b.startswith(t)] for S in 'LR' for t in (('shoulder', 'upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal'),)], [[i for i, b in enumerate(B.bn) if b.endswith('.' + S) and b.startswith(('lowerarm', 'wrist', 'finger', 'metacarpal'))] for S in 'LR']; WT = (B.w[rf] * rw[:, :, None]).sum(1); j = lambda n: H.to_game(B.joint(v, B.bones[n]['head'])[None])[0]
        for pose in ((58, 100), (62, 14), (-85, 25), (50, 125)):
            q = g.copy()
            for sd in (-1, 1):  # 팔 내리기(어깨), 굽히기(팔꿈치)
                S = 'R' if sd > 0 else 'L'; sh, el = (j(b + S) - [0, H.to_game(p)[:, 1].min(), 0] for b in ('upperarm01.', 'lowerarm01.')); a1, a2 = pose; a2 = a2 if sd > 0 or pose[0] > 0 else 40; ax = (el - sh) / np.linalg.norm(el - sh); k = np.clip(WT[:, up['LR'.index(S)]].sum(1), 0, 1); k2 = np.clip(WT[:, lo['LR'.index(S)]].sum(1), 0, 1)
                e2 = q - el; c, s = math.cos(math.radians(a2)), math.sin(math.radians(a2)); d = e2 @ ax; fw = np.array([1., 0, 0]); d2 = e2 @ fw; r = q + ((c - 1) * d - s * d2)[:, None] * ax + ((c - 1) * d2 + s * d)[:, None] * fw; q = q * (1 - k2[:, None]) + r * k2[:, None]
                ang = math.radians(a1 * .72) * (1 if sd > 0 else -1); e = q - sh; c, s = math.cos(ang), math.sin(ang); r = np.stack([e[:, 0], e[:, 1] * c - e[:, 2] * s, e[:, 1] * s + e[:, 2] * c], 1) + sh; q = q * (1 - k[:, None]) + r * k[:, None]
            bodies.append(thin(q, f, g))
    cols = [(.035, .037, .045), (.05, .03, .028), (.028, .036, .034), (.075, .07, .062), (.02, .02, .024), (.09, .028, .022), (.03, .04, .07)]; mats = [mat(f'cloth{i}', plain(c, .9)) for i, c in enumerate(cols)]; sk = mat('crowdskin', plain((.5, .29, .2), .6)); hr = mat('crowdhair', plain((.012, .01, .009), .5))
    for r0, n, h in rings:
        for i in range(n):
            a = (i + rr.uniform(-.25, .25)) / n * 2 * PI; r = r0 + rr.uniform(-.2, .3); q, F, mi = rr.choice(bodies); hd = a + PI + rr.uniform(-.25, .25); c, s = math.cos(hd), math.sin(hd); k = rr.uniform(.95, 1.05); V = [(r * math.cos(a) + (x * c + z * s) * k, r * math.sin(a) + (x * s - z * c) * k, y * k + h) for x, y, z in q]
            o = rawmesh(V, F, mats[0], grp='crowd'); o.data.materials.clear(); [o.data.materials.append(m) for m in (rr.choice(mats), rr.choice(mats[:5]), sk, hr)]; o.data.attributes.new('pid', 'FLOAT', 'POINT').data.foreach_set('value', np.full(len(V), rr.random(), 'f')); o.data.polygons.foreach_set('material_index', mi); o.data.polygons.foreach_set('use_smooth', [True] * len(F))

def dome(sky):
    V = []; F = []; nu, nv = 48, 14
    for j in range(nv + 1):
        for i in range(nu): e = -.25 + j / nv * 1.75; x, y = ring_at(i / nu * 2 * PI, 130 * math.cos(e)); V.append((x, y, 130 * math.sin(e)))
    for j in range(nv):
        for i in range(nu): F.append((j * nu + i, (j + 1) * nu + i, (j + 1) * nu + (i + 1) % nu, j * nu + (i + 1) % nu))
    o = rawmesh(V, F, mat('sky', sky), grp='sky'); [setattr(p, 'use_smooth', True) for p in o.data.polygons]; o.visible_shadow = False; o.visible_diffuse = False
def night(n, b):  # 달밤: 산 능선, 구름, 별
    g = n.n('ShaderNodeNewGeometry'); nm = n.n('ShaderNodeVectorMath', operation='NORMALIZE'); n.nt.links.new(g.outputs['Position'], nm.inputs[0]); s = n.n('ShaderNodeSeparateXYZ', i_Vector=nm.outputs[0]); dp = n.n('ShaderNodeVectorMath', operation='DOT_PRODUCT'); n.nt.links.new(nm.outputs[0], dp.inputs[0]); dp.inputs[1].default_value = (.42, .8, .43)
    c = n.ramp(s.outputs[2], (.0, (.05, .085, .16)), (.25, (.018, .034, .085)), (.8, (.006, .011, .032))); cl = n.ramp(n.noise(1, 10, .62, n.pos(.02, .02, .07), .5), (.48, (0, 0, 0)), (.75, (1, 1, 1))); halo = n.ramp(dp.outputs[1], (.8, (0, 0, 0)), (.995, (.16, .2, .28))); moon = n.ramp(dp.outputs[1], (.9975, (0, 0, 0)), (.9979, (1.7, 1.6, 1.35))); c = n.mix(n.mix(.6, (0, 0, 0), cl), c, (.07, .1, .17)); c = n.mix(1., c, halo, 'ADD'); c = n.mix(1., c, moon, 'ADD'); st = n.ramp(n.noise(1, 0, .5, n.pos(.55, .55, .55)), (.80, (0, 0, 0)), (.86, (.7, .8, 1))); c = n.mix(1., c, st, 'ADD')
    m = n.nt.nodes.new('ShaderNodeMath'); m.operation = 'SUBTRACT'; n.nt.links.new(s.outputs[2], m.inputs[0]); h = n.nt.nodes.new('ShaderNodeMath'); h.operation = 'MULTIPLY'; n.nt.links.new(n.noise(1, 7, .55, n.pos(.022, .022, .0)), h.inputs[0]); h.inputs[1].default_value = .42; n.nt.links.new(h.outputs[0], m.inputs[1]); k = n.ramp(m.outputs[0], (0, (0, 0, 0)), (.012, (1, 1, 1))); c = n.mix(k, (.012, .022, .042), c); n.up(b, (0, 0, 0), 1., **{'Emission Color': c, 'Emission Strength': 1.})

# ---------- 무대
def alley():
    world((.02, .035, .07), .55); br, br2 = mat('brick', brick()), mat('brick2', brick((.13, .12, .115), (.075, .07, .07), (.05, .05, .05))); con = mat('con', concrete()); dk = mat('dark', plain((.02, .02, .022), .6)); steel = mat('steel', paint((.16, .17, .18), .6)); green = mat('green', paint((.03, .10, .075), .5)); shut = mat('shut', paint((.12, .135, .14), .56)); red = mat('redp', paint((.28, .03, .025), .55)); win = mat('win', emit((1., .5, .16), .55)); wint = mat('wint', emit((.2, .5, 1.), .3)); glass = mat('glass', plain((.012, .016, .022), .2))
    def asphalt(n, b): h = n.noise(38, 6, .8); p = n.ramp(n.noise(.42, 5, .5), (.42, (0, 0, 0)), (.55, (1, 1, 1))); c = n.mix(p, n.ramp(h, (.3, (.022, .023, .026)), (.75, (.085, .085, .09))), (.016, .018, .022)); k = n.ramp(n.noise(2.2, 12, .8, None, .8), (.495, (0, 0, 0)), (.5, (1, 1, 1)), (.505, (0, 0, 0))); n.up(b, n.mix(k, c, (.004, .004, .004)), .7, h, .4, .01)
    floor(mat('asph', asphalt)); W = 10.2
    for i, (a, m) in enumerate(((0, br), (PI / 2, br2), (PI, br), (-PI / 2, br))):  # 네 면의 건물
        c, s = math.cos(a), math.sin(a); P = lambda u, d: (c * (W + d) - s * u, s * (W + d) + c * u)
        for u0, w, h, d in ((-7.6, 6.2, R.uniform(8, 11), 0), (-1, 7, R.uniform(9, 13), .35), (6.4, 7.8, R.uniform(7.5, 10), -.1)):
            x, y = P(u0, d + 1); box(x, y, 0, 2, w, h, m if (u0 != -1) else mat('con2', concrete((.17, .165, .16))), a); x, y = P(u0, d - .05); box(x, y, h, .3, w + .1, .25, con, a); x, y = P(u0, d - .04); box(x, y, 0, .2, w, .35, con, a)
            for fl in range(1, 4):
                for k in range(3):
                    u = u0 + (k - 1) * w * .3; z = 1.2 + fl * 2.6
                    if z + 1.4 > h: continue
                    x, y = P(u, d - .02); box(x, y, z, .12, 1.12, 1.42, steel, a, dens=.7); x, y = P(u, d - .05); r = R.random(); box(x, y, z + .06, .12, 1., 1.3, win if r < .28 else wint if r < .38 else glass, a, dens=.6)
                    if R.random() < .4: x, y = P(u + .2, d - .38); box(x, y, z - .62, .5, .85, .55, mat('ac', paint((.36, .36, .34), .62)), a); x, y = P(u + .2, d - .64); cyl((x, y, z - .35), (x - c * .02, y - s * .02, z - .35), .2, dk)
            x, y = P(u0 + w * .46, d - .1); cyl((x, y, 0), (x, y, h), .06, steel, 8)
        for u, col in ((-5.2, shut), (.2, shut), (4.8, green)):  # 셔터
            x, y = P(u, -.02); box(x, y, 0, .2, 2.7, 2.75, dk, a)
            for q in range(22): x, y = P(u, -.12); box(x, y, .05 + q * .115, .06, 2.45, .085, col, a, dens=.8)
            x, y = P(u, -.35); box(x, y, 2.75, .8, 2.9, .12, steel, a)
        x, y = P(-2.6, -.03); box(x, y, 0, .16, 1.05, 2.2, red if i % 2 else green, a); x, y = P(-2.6, -.13); cyl((x, y, 1.05), (x - c * .05, y - s * .05, 1.05), .035, steel)
    sg = lambda s_, a, u, z, sz, col, k, v=False, d=-.6: (lambda x, y: (box(x + math.cos(a) * .09, y + math.sin(a) * .09, z - (len(s_) * sz * .49 if v else sz * .68), .1, sz * 1.35 if v else sz * len(s_) * 1.0 + .3, sz * len(s_) * .98 if v else sz * 1.36, dk, a), text(s_, x, y, z, a + PI / 2 + PI, sz, mat('neon' + s_, emit(col, k)), .02, v, grp='glow'), area(x - math.cos(a) * .15, y - math.sin(a) * .15, z, sz * (1.2 if v else len(s_)), sz * (len(s_) if v else 1.2), 170 * k / 6, col, (x - math.cos(a) * 3, y - math.sin(a) * 3, z - 1.2))))(math.cos(a) * (W + d) - math.sin(a) * u, math.sin(a) * (W + d) + math.cos(a) * u)
    sg('노래방', PI / 2, -4.2, 4.3, .82, (1, .06, .32), 7, True); sg('심야식당', PI / 2, 1.6, 3.55, .6, (1, .42, .08), 6); sg('국밥', PI, 3.6, 3.5, .85, (1, .16, .05), 6); sg('당구장', PI, -4, 4.6, .78, (.05, .75, 1), 6, True); sg('전당포', -PI / 2, 3.4, 3.6, .72, (.1, 1, .45), 5); sg('여인숙', -PI / 2, -4.2, 4.4, .8, (.62, .16, 1), 7, True); sg('호프', 0, -3.4, 3.5, .8, (1, .5, .06), 6); sg('PC방', 0, 3.8, 3.7, .7, (.08, .45, 1), 6)
    for a, u, z in ((.55, 8.2, 0), (2.4, 8.3, 0), (-2.2, 8.4, 0), (4.95, 8.5, 0)):  # 쓰레기통, 상자, 봉투
        x, y = ring_at(a, u); box(x, y, .12, 1.9, 1.05, 1.05, green, a + PI / 2, .03); box(x, y, 1.17, 1.96, 1.1, .1, mat('lid', paint((.05, .05, .055), .6)), a + PI / 2 + .04, .02)
        for k in range(5):
            x, y = ring_at(a + .17 + k * .055, u + R.uniform(-.5, .3)); s = R.uniform(.3, .55)
            if k % 2: box(x, y, 0, s, s * .9, s * .8, mat('card', plain((.21, .13, .07), .9)), R.random() * 3)
            else:
                bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=s * .62, location=(x, y, s * .4)); o = bpy.context.object; o.scale = (1, .9, .78); [setattr(p, 'use_smooth', True) for p in o.data.polygons]; t = bpy.data.textures.new('c', 'CLOUDS'); t.noise_scale = .22; dm = o.modifiers.new('d', 'DISPLACE'); dm.texture = t; dm.strength = .16; fin(o, mat('bag', plain((.012, .012, .014), .3)))
    for a in (1.15, 3.6, 5.6):
        x, y = ring_at(a, 8.9); cyl((x, y, 0), (x, y, 7.5), .13, con, 12); point(x * .93, y * .93, 5.6, 620, (1, .62, .3), .12); box(x * .95, y * .95, 5.7, .5, .22, .12, dk, a); x2, y2 = ring_at(a + 2.2, 9.6)
        for k in range(4): wire((x, y, 7.2 - k * .22), (x2, y2, 7.4 - k * .3), .5 + k * .12, .016, dk)
    area(0, 0, 10, 9, 9, 760, (.36, .55, 1)); area(-6, -7, 7.5, 3, 3, 700, (.4, .65, 1), (0, 0, 0))

def pit():
    world((.01, .012, .016), .5); con, con2 = mat('con', concrete((.2, .19, .175))), mat('con2', concrete((.13, .125, .118), sc=.4)); st = mat('st', paint((.1, .11, .12), .5)); ye = mat('ye', paint((.42, .24, .025), .52)); wd = mat('wd', wood((.17, .1, .055), (.05, .03, .017))); dk = mat('dk', plain((.015, .015, .017), .5)); red = mat('rd', paint((.3, .035, .02), .5)); bl = mat('bl', paint((.03, .08, .14), .5))
    def slab(n, b):
        h = n.noise(11, 10, .72); c = grime(n, (.19, .175, .155), (.045, .04, .036), .5, .3, .7); k = n.ramp(n.noise(1.6, 12, .82, None, 1), (.494, (0, 0, 0)), (.5, (1, 1, 1)), (.506, (0, 0, 0))); c = n.mix(k, c, (.01, .009, .008))
        g = n.n('ShaderNodeNewGeometry'); L = n.n('ShaderNodeVectorMath', operation='LENGTH'); n.nt.links.new(g.outputs['Position'], L.inputs[0]); dv = n.nt.nodes.new('ShaderNodeMath'); dv.operation = 'DIVIDE'; n.nt.links.new(L.outputs[1], dv.inputs[0]); dv.inputs[1].default_value = 10; ring = n.ramp(dv.outputs[0], (.60, (0, 0, 0)), (.604, (1, 1, 1)), (.622, (1, 1, 1)), (.626, (0, 0, 0))); wear = n.ramp(n.noise(5, 9, .75), (.42, (0, 0, 0)), (.56, (1, 1, 1))); c = n.mix(n.mix(1., ring, wear, 'MULTIPLY'), c, (.42, .07, .03)); s = n.ramp(n.noise(.9, 7, .6), (.56, (0, 0, 0)), (.66, (.8, .8, .8))); c = n.mix(s, c, (.05, .014, .01)); n.up(b, c, .75, h, .3, .012)
    floor(mat('slab', slab), 14); W = 11.5
    for a in (0, PI / 2, PI, -PI / 2):
        c, s = math.cos(a), math.sin(a); P = lambda u, d: (c * (W + d) - s * u, s * (W + d) + c * u); x, y = P(0, .5); box(x, y, 0, 1, 24, 8.5, con2, a)
        for u in (-9, -4.5, 0, 4.5, 9):  # 높은 창으로 들어오는 푸른 빛
            x, y = P(u, -.02); box(x, y, 4.9, .1, 2.6, 2.2, mat('wl', emit((.16, .36, .85), .5)), a, dens=.4)
            for k in range(4): x, y = P(u - 1.3 + k * .87, -.08); box(x, y, 4.9, .08, .06, 2.2, dk, a, dens=.4)
            x, y = P(u, -.08); box(x, y, 5.95, .08, 2.6, .06, dk, a, dens=.4)
        for u in (-6.8, -2.3, 2.3, 6.8): x, y = P(u, -.35); box(x, y, 0, .7, .7, 8.5, con, a, .03)
        for z, r in ((3.9, .11), (4.2, .07), (7.4, .2)): x, y = P(-11, -.5); x2, y2 = P(11, -.5); cyl((x, y, z), (x2, y2, z), r, red if z == 4.2 else st, 12)
    for k in range(-2, 3):  # 천장 트러스
        y = k * 4.4
        for z in (7.6, 8.4): box(0, y, z, 23, .14, .14, st)
        for i in range(16): cyl((-11 + i * 1.45, y, 7.65 if i % 2 else 8.45), (-9.55 + i * 1.45, y, 8.45 if i % 2 else 7.65), .035, st, 6, dens=.4)
    rawmesh([(-12, -12, 8.6), (-12, 12, 8.6), (12, 12, 8.6), (12, -12, 8.6)], [(0, 1, 2, 3)], mat('ceil', concrete((.07, .068, .065))), dens=.35)
    n = 20; Rf = 6.75  # 철망 울타리 기둥과 난간(철망은 게임에서 그린다)
    for i in range(n): x, y = ring_at(i / n * 2 * PI, Rf); x2, y2 = ring_at((i + 1) / n * 2 * PI, Rf); cyl((x, y, 0), (x, y, 1.18), .035, ye, 10); [cyl((x, y, z), (x2, y2, z), .022, ye, 8) for z in (.1, 1.16)]
    crowd([(7.5, 34, 0), (8.35, 36, .22), (9.2, 36, .5)]);
    for r, h in ((8.45, .22), (9.35, .5)):
        for i in range(28): x, y = ring_at((i + .5) / 28 * 2 * PI, r); box(x, y, 0, .8, 2.2 * r / 9, h, wd, (i + .5) / 28 * 2 * PI, dens=.4)
    for a, k in ((.4, 3), (1.9, 2), (3.4, 3), (4.7, 2)):
        for j in range(k): x, y = ring_at(a + j * .075, 10.4); cyl((x, y, 0), (x, y, .92), .3, [red, bl, ye][j % 3], 20)
        x, y = ring_at(a - .13, 10.3); box(x, y, 0, 1.1, 1.1, 1.05, wd, a, .02); box(x, y, 1.05, .8, .8, .75, wd, a + .3, .02)
    for a, (tt, x, y) in zip((0, PI / 2, PI, -PI / 2), (('끝까지', 11.4, 0), ('피의 밤', 0, 11.4), ('한 놈만', -11.4, 0), ('무제한', 0, -11.4))): text(tt, x, y, 2.95, {0: 0, 1: PI / 2, 2: PI, 3: -PI / 2}[round(a / (PI / 2)) % 4] - PI / 2, 1.05, mat('graf', plain((.45, .07, .04), .9)), .002, dens=.8)
    for x, y in ((0, 0), (3.6, 3.1), (-3.6, -3.1), (3.4, -3.3), (-3.4, 3.3)):  # 링 위 조명
        cyl((x, y, 5.6), (x, y, 8.5), .012, dk, 5); cyl((x, y, 5.25), (x, y, 5.6), .42, st, 20, .1, cap=False); cyl((x, y, 5.27), (x, y, 5.3), .3, mat('bulb', emit((1, .74, .42), 22)), 16, grp='glow'); spot(x, y, 5.2, (x * .75, y * .75, 0), 1150 if x == 0 else 520, (1, .76, .48), 98, .55, .12)
    for i in range(8):
        a = (i + .5) * PI / 4; x, y = ring_at(a, 10.7); area(x, y, 5.2, 1.6, 1.2, 260, (.25, .5, 1) if i % 2 else (1, .4, .16), (x * .72, y * .72, .9)); x, y = ring_at(a, 6.4); point(x, y, 4.6, 110, (1, .7, .42), .2)

def palace():
    world((.016, .028, .07), 1.); wdr = mat('wdr', wood((.23, .035, .02), (.09, .014, .01), 'z')); wdg = mat('wdg', wood((.02, .11, .085), (.01, .05, .04))); wdk = mat('wdk', wood((.07, .035, .02), (.022, .012, .008), 'z')); stone = mat('stone', concrete((.25, .245, .235), (.08, .08, .08), .9)); tile = mat('tile', plain((.03, .034, .04), .65)); snow = mat('snow', lambda n, b: n.up(b, grime(n, (.8, .84, .9), (.6, .66, .76), 1.2), .9, n.noise(7, 7, .6), .3, .03)); paper = mat('paper', emit((1, .55, .2), 1.7)); lan = mat('lan', emit((1, .32, .06), 7)); wh = mat('wh', plain((.45, .42, .36), .9)); gold = mat('gold', plain((.5, .3, .06), .4, .6))
    def yard(n, b):
        t = n.n('ShaderNodeTexBrick', i_Vector=n.pos(), i_Color1=(.2, .195, .19, 1), i_Color2=(.115, .112, .11, 1), i_Mortar=(.03, .03, .03, 1), i_Scale=1, i_Mortar_Size=.014, i_Mortar_Smooth=.4); t.inputs['Brick Width'].default_value = 1.15; t.inputs['Row Height'].default_value = .85; h = n.noise(9, 9, .7); c = grime(n, t.outputs[0], (.045, .045, .048), 1.1, .25, .75)
        g = n.n('ShaderNodeNewGeometry'); L = n.n('ShaderNodeVectorMath', operation='LENGTH'); n.nt.links.new(g.outputs['Position'], L.inputs[0]); d = n.nt.nodes.new('ShaderNodeMath'); d.operation = 'MULTIPLY_ADD'; n.nt.links.new(L.outputs[1], d.inputs[0]); d.inputs[1].default_value = .085; ns = n.noise(1.3, 9, .66); n.nt.links.new(ns, d.inputs[2]); k = n.ramp(d.outputs[0], (.86, (0, 0, 0)), (1.0, (1, 1, 1))); thin = n.ramp(n.noise(3.5, 10, .75), (.5, (0, 0, 0)), (.72, (.6, .6, .6))); c = n.mix(thin, c, (.55, .6, .68)); c = n.mix(k, c, (.8, .84, .9)); n.up(b, c, .8, t.outputs[1], -.3, .01)
    floor(mat('yard', yard), 15)
    def hall(a, dist, w, cols, h=3.5, base=.75, lit=True):
        c, s = math.cos(a), math.sin(a); P = lambda u, d: (c * (dist + d) - s * u, s * (dist + d) + c * u); x, y = P(0, 2.2); box(x, y, 0, 6, w + 2.2, base, stone, a, .04); x, y = P(0, -.82); box(x, y, base, .25, w + 2.1, .06, snow, a)
        for k in range(3): x, y = P(0, -1.0 - k * .3); box(x, y, 0, .32, 3.4, base * (1 - (k + 1) / 4), stone, a, .02)
        for i in range(cols + 1):
            u = -w / 2 + i * w / cols; x, y = P(u, 0); cyl((x, y, base), (x, y, base + h), .2, wdr, 18); cyl((x, y, base - .02), (x, y, base + .12), .3, stone, 18); x, y = P(u, 1.6); cyl((x, y, base), (x, y, base + h), .16, wdr, 14)
            for k in range(3): x, y = P(u, -.2 - k * .16); box(x, y, base + h - .02 + k * .17, .5 + k * .16, .24, .15, [wdg, wdr, wdg][k], a)
        x, y = P(0, 0); box(x, y, base + h - .35, .24, w, .3, wdg, a); box(x, y, base + h + .45, .34, w + .8, .28, wdg, a)
        for i in range(cols):
            u = -w / 2 + (i + .5) * w / cols; g = w / cols - .4; x, y = P(u, 1.65); box(x, y, base + .5, .06, g, h - 1.1, paper if lit and R.random() < .75 else mat('pd', plain((.09, .075, .06), .9)), a, dens=.7); box(x, y, base, .1, g, .5, wdk, a)
            for k in range(7): x, y = P(u - g / 2 + k * g / 6, 1.6); box(x, y, base + .5, .05, .045, h - 1.1, wdk, a, dens=.5)
            for k in range(6): x, y = P(u, 1.6); box(x, y, base + .5 + k * (h - 1.15) / 5, .045, g, .04, wdk, a, dens=.5)
        rows = 15; ez = base + h + .72; V = []; F = []; nu = 40  # 휘어 오른 기와지붕
        for i in range(rows):
            t = i / (rows - 1)
            for j in range(nu + 1): v = j / nu * 2 - 1; u = v * (w / 2 + 2.1 - t * .9); lift = abs(v) ** 3.2 * .75 * (1 - t); x, y = P(u, -2.0 + t * 4.6); V.append((x, y, ez + (t ** 1.45) * 2.3 + lift))
        for i in range(rows - 1):
            for j in range(nu): q = i * (nu + 1) + j; F.append((q, q + 1, q + nu + 2, q + nu + 1))
        o = rawmesh(V, F, snow, dens=.7); [setattr(p, 'use_smooth', True) for p in o.data.polygons]; under = [(x, y, z - .13) for x, y, z in V]; rawmesh(under, [f[::-1] for f in F], wdg, dens=.6); nt = int(w * 2.6)
        for j in range(nt + 1):
            v = j / nt * 2 - 1; pts = []
            for i in range(6): t = i / 5; u = v * (w / 2 + 2.1 - t * .9); lift = abs(v) ** 3.2 * .75 * (1 - t); x, y = P(u, -2.03 + t * 4.6); pts.append((x, y, ez + (t ** 1.45) * 2.3 + lift + .01))
            for p, q in zip(pts, pts[1:]): cyl(p, q, .065, tile, 6, cap=False, dens=.35)
            x, y = P(v * (w / 2 + 2.1), -2.08); cyl((*P(v * (w / 2 + 2.1), -2.1), pts[0][2] - .02), (*P(v * (w / 2 + 2.1), -2.0), pts[0][2] - .02), .085, tile, 10, dens=.4)
        for i in range(cols + 1): u = -w / 2 + i * w / cols; x, y = P(u, -.95); z = base + h - .55; cyl((x, y, z + .25), (x, y, z + .9), .01, wdk, 5); cyl((x, y, z - .2), (x, y, z + .22), .2, lan, 14, .2, grp='glow'); cyl((x, y, z + .22), (x, y, z + .28), .12, gold, 12); point(x - c * .5, y - s * .5, z, 95, (1, .45, .14), .2)
    hall(PI / 2, 9.6, 15, 5); hall(-PI / 2, 10.4, 13, 4, 3.1, .5); hall(PI, 12.3, 10, 3, 3., .45); hall(0, 12.3, 10, 3, 3., .45)
    for a in (.72, 2.42, 3.86, 5.56):  # 소나무와 석등
        x, y = ring_at(a, 11.4); p = Vector((x, y, 0))
        for k in range(6): q = p + Vector((R.uniform(-.35, .35), R.uniform(-.35, .35), .75)); cyl(p, q, .2 - k * .024, wdk, 9, .18 - k * .024); p = q
        for k in range(9):
            t = R.uniform(-1.6, 1.6), R.uniform(-1.6, 1.6); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=R.uniform(.7, 1.15), location=(x + t[0], y + t[1], R.uniform(3.1, 5.2))); o = bpy.context.object; o.scale = (1, 1, .34); tx = bpy.data.textures.new('c', 'CLOUDS'); tx.noise_scale = .3; dm = o.modifiers.new('d', 'DISPLACE'); dm.texture = tx; dm.strength = .5; fin(o, snow if k % 2 else mat('pine', plain((.012, .035, .022), .9)), dens=.5)
        x, y = ring_at(a, 8.4); box(x, y, 0, .62, .62, .16, stone, a, .02); cyl((x, y, .16), (x, y, .95), .13, stone, 8); box(x, y, .95, .56, .56, .1, stone, a, .02); box(x, y, 1.05, .34, .34, .36, lan, a, grp='glow'); [box(x + sx * .17, y + sy * .17, 1.05, .08, .08, .38, stone) for sx in (-1, 1) for sy in (-1, 1)]; cyl((x, y, 1.43), (x, y, 1.72), .5, stone, 8, .08); cyl((x, y, 1.52), (x, y, 1.78), .4, snow, 8, .05); point(x * .92, y * .92, 1.2, 60, (1, .45, .14), .15)
    dome(night); area(5, -6, 13, 7, 7, 1250, (.5, .66, 1), (0, 0, 0)); area(-9, 4, 11, 5, 5, 500, (.45, .6, 1), (0, 0, 0))

def roof():
    world((.30, .13, .10), .8); con = mat('con', concrete((.24, .22, .205))); con2 = mat('con2', concrete((.15, .14, .135))); st = mat('st', paint((.2, .2, .2), .5)); ye = mat('ye', paint((.5, .27, .02), .56)); red = mat('rd', paint((.32, .035, .025), .55)); wat = mat('wat', paint((.12, .22, .26), .52)); dk = mat('dk', plain((.02, .02, .022), .6))
    def deck(n, b):
        t = n.n('ShaderNodeTexBrick', i_Vector=n.pos(), i_Color1=(.205, .19, .178, 1), i_Color2=(.165, .155, .146, 1), i_Mortar=(.04, .036, .034, 1), i_Scale=1, i_Mortar_Size=.012, i_Mortar_Smooth=.3); t.offset = 0; t.inputs['Brick Width'].default_value = 3.; t.inputs['Row Height'].default_value = 3.; h = n.noise(10, 10, .72); c = grime(n, t.outputs[0], (.055, .05, .047), .6, .3, .72); g = n.n('ShaderNodeNewGeometry'); L = n.n('ShaderNodeVectorMath', operation='LENGTH'); n.nt.links.new(g.outputs['Position'], L.inputs[0]); d = n.nt.nodes.new('ShaderNodeMath'); d.operation = 'DIVIDE'; n.nt.links.new(L.outputs[1], d.inputs[0]); d.inputs[1].default_value = 10; ring = n.ramp(d.outputs[0], (.46, (0, 0, 0)), (.463, (1, 1, 1)), (.492, (1, 1, 1)), (.495, (0, 0, 0))); w = n.ramp(n.noise(4, 10, .78), (.4, (0, 0, 0)), (.6, (1, 1, 1))); c = n.mix(n.mix(1., ring, w, 'MULTIPLY'), c, (.5, .31, .04)); n.up(b, c, .8, h, .3, .012)
    floor(mat('deck', deck), 10.4); text('H', 0, 0, .004, 0, 5.2, mat('hp', plain((.33, .31, .28), .9)), 0); o = OBJ[-1]
    for v in o.data.vertices: x, y, z = v.co; v.co = (x, z - .004, .006)
    o['grp'] = 'floorpaint'
    for a in (0, PI / 2, PI, -PI / 2):
        c, s = math.cos(a), math.sin(a); W = 9.8; P = lambda u, d: (c * (W + d) - s * u, s * (W + d) + c * u); x, y = P(0, .2); box(x, y, 0, .4, 20.4, .95, con, a, .03); box(x, y, .95, .55, 20.5, .1, con2, a)
        for i in range(15): x, y = P(-9.8 + i * 1.4, .15); cyl((x, y, 1.05), (x, y, 1.9), .025, st, 7)
        for z in (1.45, 1.88): cyl((*P(-9.8, .15), z), (*P(9.8, .15), z), .025, st, 7)
    box(-7.6, 7.4, 0, 3.6, 3.8, 3.1, con2, 0, .03); box(-7.6, 7.4, 3.1, 3.9, 4.1, .18, con); box(-5.78, 7.2, 0, .1, 1.05, 2.15, red); box(-5.72, 7.2, 2.35, .12, .5, .14, mat('el', emit((1, .7, .35), 12)), grp='glow'); point(-5.3, 7.2, 2.3, 60, (1, .6, .3))
    for x, y in ((7.4, 7.6),):  # 물탱크
        for a in range(6): cx, cy = x + 1.2 * math.cos(a * PI / 3), y + 1.2 * math.sin(a * PI / 3); cyl((cx, cy, 0), (cx, cy, 1.7), .07, st, 8)
        cyl((x, y, 1.7), (x, y, 4.2), 1.6, wat, 32); cyl((x, y, 4.2), (x, y, 4.75), 1.65, wat, 32, .15); [cyl((x, y, 1.9 + k * .7), (x, y, 1.96 + k * .7), 1.63, st, 32, cap=False) for k in range(4)]
    for x, y, a in ((7.7, -6.9, 0), (7.7, -4.4, 0), (-7.9, -7.2, PI / 2), (-7.8, -1.5, 0)):  # 실외기와 배기통
        box(x, y, .2, 1.7, 1.5, 1.35, mat('ac', paint((.34, .33, .31), .6)), a, .03); cyl((x, y, 1.55), (x, y, 1.66), .55, dk, 24); [box(x - .72 * math.cos(a), y - .72 * math.sin(a), .35 + k * .13, .3, 1.2, .05, dk, a) for k in range(8)]; box(x, y, 0, 1.4, 1.2, .2, st, a)
    box(4.6, 8.3, 0, .3, .3, 5.5, st); box(4.6, 8.3, 3.2, .25, 6., 2.6, con2, PI / 2); text('혈투', 4.6, 8.12, 4.5, 0, 2.2, mat('sg', emit((1, .1, .04), 8)), .04, grp='glow'); area(4.6, 7.8, 4.5, 4, 2, 180, (1, .15, .07), (2, 0, 0))
    for k in range(150):  # 도시
        a = R.random() * 2 * PI; r = R.uniform(38, 118); x, y = ring_at(a, r); w, d = R.uniform(5, 12), R.uniform(5, 12); h = R.uniform(-9, 13) + (r - 38) * .1 - 5 * max(0, math.cos(a - .61)); lit = R.random()
        def city(n, b, seed=k): t = n.n('ShaderNodeTexBrick', i_Vector=n.wall(), i_Color1=(0, 0, 0, 1), i_Color2=(1, 1, 1, 1), i_Mortar=(0, 0, 0, 1), i_Scale=1, i_Mortar_Size=.35, i_Mortar_Smooth=0); t.offset = 0; t.inputs['Brick Width'].default_value = 1.35; t.inputs['Row Height'].default_value = 1.6; f = n.ramp(t.outputs[0], (.62, (0, 0, 0)), (.64, (1, 1, 1))); n.up(b, (.045, .035, .042), .8, **{'Emission Color': n.mix(f, (.03, .012, .014), (1, .5, .18)), 'Emission Strength': .3})
        box(x, y, -22, w, d, 22 + h, mat(f'city{k % 5}', city), R.random() * PI, dens=.12)
    def sky(n, b):
        g = n.n('ShaderNodeNewGeometry'); nm = n.n('ShaderNodeVectorMath', operation='NORMALIZE'); n.nt.links.new(g.outputs['Position'], nm.inputs[0]); s = n.n('ShaderNodeSeparateXYZ', i_Vector=nm.outputs[0]); dp = n.n('ShaderNodeVectorMath', operation='DOT_PRODUCT'); n.nt.links.new(nm.outputs[0], dp.inputs[0]); dp.inputs[1].default_value = (.82, .57, .06)
        warm = n.ramp(s.outputs[2], (.0, (1.0, .27, .06)), (.12, (.72, .16, .09)), (.35, (.2, .075, .12)), (.8, (.035, .03, .075))); cool = n.ramp(s.outputs[2], (.0, (.26, .10, .12)), (.2, (.11, .06, .12)), (.8, (.025, .025, .065))); f = n.ramp(dp.outputs[1], (.0, (0, 0, 0)), (.95, (1, 1, 1))); c = n.mix(f, cool, warm); sun = n.ramp(dp.outputs[1], (.975, (0, 0, 0)), (.994, (1.4, .55, .15)), (.998, (4, 2.4, 1.2))); cl = n.ramp(n.noise(1, 10, .62, n.pos(.022, .022, .11), .4), (.5, (0, 0, 0)), (.75, (1, 1, 1))); c = n.mix(n.mix(.5, cl, (0, 0, 0)), c, n.mix(f, (.10, .05, .08), (1.3, .42, .13))); c = n.mix(1., c, sun, 'ADD'); n.up(b, (0, 0, 0), 1., **{'Emission Color': c, 'Emission Strength': 1.15})
    dome(sky)
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 5.2; l.color = (1, .5, .22); l.angle = .03; q = bpy.data.objects.new('sun', l); q.rotation_euler = Vector((-.82, -.57, -.24)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(q)
    area(0, 0, 14, 12, 12, 500, (.35, .4, .8))

BUILD = dict(alley=alley, pit=pit, palace=palace, roof=roof)
def setup(name, spp):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 4; sc.cycles.glossy_bounces = 1; sc.cycles.sample_clamp_indirect = 6; sc.view_settings.view_transform = 'Standard'; sc.render.threads_mode = 'AUTO'; BUILD[name](); bpy.context.view_layer.update(); return sc

def preview(name, path):
    sc = setup(name, 10); sc.view_settings.view_transform = 'AgX'; sc.render.resolution_x, sc.render.resolution_y = 640, 344; sc.render.image_settings.file_format = 'PNG'
    c = bpy.data.cameras.new('c'); c.sensor_fit = 'VERTICAL'; c.angle = math.radians(38); o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); sc.camera = o
    for i, a in enumerate((-PI / 2, PI * .15)[:int(os.environ.get('VIEWS', 2))]): o.location = (5.6 * math.cos(a), 5.6 * math.sin(a), 1.15); o.rotation_euler = (Vector((0, 0, 1.25)) - o.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = path.replace('.png', f'{i}.png'); bpy.ops.render.render(write_still=True)

def join(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True); bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
        bpy.context.view_layer.objects.active = o
    # 작은 물체일수록, 멀리 있을수록 그림을 적게 쓴다
    for o in objs:
        me = o.data; d = o.get('dens', 1.); a = me.attributes.new('dens', 'FLOAT', 'FACE'); a.data.foreach_set('value', np.full(len(me.polygons), d, 'f'))
    bpy.ops.object.join(); return bpy.context.view_layer.objects.active

def unwrap(o, size):
    me = o.data; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; me.uv_layers.new(name='uv') if not me.uv_layers else None
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0, area_weight=0, scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    # 섬마다 밀도 조절: 가운데에서 먼 면은 작게
    n = len(me.loops); uv = np.empty(n * 2, 'f'); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); dens = np.empty(len(me.polygons), 'f'); me.attributes['dens'].data.foreach_get('value', dens); cen = np.empty(len(me.polygons) * 3, 'f'); me.polygons.foreach_get('center', cen); cen = cen.reshape(-1, 3); far = np.clip(9 / np.maximum(np.linalg.norm(cen, axis=1), 6), .1, 1.2); nz = np.empty(len(me.polygons) * 3, 'f'); me.polygons.foreach_get('normal', nz); nz = nz.reshape(-1, 3); out = (nz * cen).sum(1) > .3 * np.linalg.norm(cen, axis=1); k = dens * far * np.where(out, .25, 1)
    ls = np.empty(len(me.polygons), 'i'); lt = ls.copy(); me.polygons.foreach_get('loop_start', ls); me.polygons.foreach_get('loop_total', lt); par = np.arange(len(me.polygons)); li = np.empty(n, 'i'); me.loops.foreach_get('vertex_index', li); pf = np.repeat(par, lt)
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    key = np.stack([li, np.round(uv[:, 0] * 1e5), np.round(uv[:, 1] * 1e5)], 1).astype(np.int64); _, u = np.unique(key, axis=0, return_inverse=True); u = u.ravel(); F = len(par); G = coo_matrix((np.ones(n), (pf, F + u)), shape=(F + u.max() + 1,) * 2); _, comp = connected_components(G, False); comp = comp[:F]; w = np.bincount(comp, k) / np.maximum(np.bincount(comp), 1); uv *= w[comp][pf][:, None]; me.uv_layers.active.data.foreach_set('uv', uv.ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=2.2 / size, rotate=True, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')

def bake(sc, o, size, spp, path):
    """색(선명한 고해상도)과 빛(부드러운 저해상도)을 따로 구워 곱한다"""
    import cv2; mats = {s.material for s in o.material_slots if s.material}; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; b = sc.render.bake
    def one(kind, flt, sz, n):
        im = bpy.data.images.new('bk', sz, sz, float_buffer=True, is_data=True); ts = []
        for m in mats: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; ts.append((m, t))
        sc.cycles.samples = n; b.margin = 8 if sz == size else 6; bpy.ops.object.bake(type=kind, pass_filter=flt) if flt else bpy.ops.object.bake(type=kind); a = np.empty(sz * sz * 4, 'f'); im.pixels.foreach_get(a)
        for m, t in ts: m.node_tree.nodes.remove(t)
        bpy.data.images.remove(im); return a.reshape(sz, sz, 4)[::-1, :, :3].copy()
    E = one('EMIT', None, size, 1); up = lambda q: cv2.resize(q, (size, size), interpolation=cv2.INTER_CUBIC)
    if spp > 1:
        C = one('DIFFUSE', {'COLOR'}, size, 2); L = one('DIFFUSE', {'DIRECT', 'INDIRECT'}, size // 2, spp); g = np.log1p(np.maximum(L, 0) * 4).astype('f'); g = cv2.medianBlur(g, 3)
        for _ in range(3): g = cv2.bilateralFilter(g, 7, .35, 2.2)
        L = np.expm1(g) / 4; a = C * np.maximum(up(L.astype('f')), 0) + E
    else: a = E
    from PIL import Image
    rng = float(max(.02, np.percentile(a[a.sum(2) > 0], 99.6) * 1.1)); x = np.clip(a / rng, 0, 1); x = np.where(x < .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055); Image.fromarray((x * 255 + .5).astype('u1')).save(path, quality=84, optimize=True, subsampling=0); print(path, os.path.getsize(path) // 1024, 'KB', '평균', a.mean().round(4), '범위', round(rng, 3), flush=True); return round(rng, 4)

def export(o, uv=True):
    me = o.data; me.calc_loop_triangles(); nt = len(me.loop_triangles); tri = np.empty(nt * 3, 'i'); me.loop_triangles.foreach_get('loops', tri); vi = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[vi]; u = np.empty(len(me.loops) * 2, 'f'); me.uv_layers.active.data.foreach_get('uv', u) if uv else u.fill(0); u = u.reshape(-1, 2)
    p = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); key = np.concatenate([np.round(p, 3), np.round(u, 5)], 1); K, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); return p[first], u[first], inv[tri]

def crowdbake(sc, o, spp):
    """구경꾼은 그림 대신 꼭짓점마다 빛을 구워 담는다"""
    me = o.data; ca = me.color_attributes.new('bk', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = ca; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; sc.cycles.samples = spp; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR', 'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
    n = len(me.vertices); C = np.empty(n * 4, 'f'); me.color_attributes['bk'].data.foreach_get('color', C); C = C.reshape(-1, 4)[:, :3]; I = np.empty(n, 'f'); me.attributes['pid'].data.foreach_get('value', I); co = np.empty(n * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); me.calc_loop_triangles(); t = np.empty(len(me.loop_triangles) * 3, 'i'); me.loop_triangles.foreach_get('vertices', t)
    e = np.empty((len(me.edges), 2), 'i'); me.edges.foreach_get('vertices', e.ravel()) if 0 else None; rg = float(np.percentile(C, 99.7)); return np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1), (np.sqrt(np.clip(C / rg, 0, 1)) * 255 + .5).astype('u1'), rg, (I * 255).astype('u1'), t

def main(name):
    sc = setup(name, 64); buf = b''; head = {'parts': []}; os.makedirs(OUT, exist_ok=True); fast = os.environ.get('FAST')
    def put(a):
        nonlocal buf; buf += b'\0' * (-len(buf) % 4); o = len(buf); buf += a.tobytes(); return [o, a.size]
    def pos(p): m = float(np.abs(p).max()); return dict(ps=round(m / 32767, 9), p=put(np.round(p / m * 32767).astype('<i2')))
    groups = {g: [o for o in OBJ if o['grp'] == g] for g in ('env', 'floor', 'glow', 'sky', 'crowd')}
    glow = [(o, tuple(o.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value)[:3], o.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value) for o in groups['glow']]
    jobs = [('env', 2048 if fast else 4096, 6 if fast else 18), ('sky', 2048, 1), ('floor', 1024 if fast else 2048, 16 if fast else 64)]
    for g, size, spp in jobs:
        if not groups[g]: continue
        o = groups[g][0] if g == 'floor' else join(groups[g])
        if g == 'env': unwrap(o, size)
        else:
            me = o.data; me.uv_layers.new(name='uv') if not me.uv_layers else None
            for l in me.loops:
                c = me.vertices[l.vertex_index].co; s = max(abs(v.co.x) for v in me.vertices) if g == 'floor' and l.index == 0 else s if g == 'floor' else 1
                me.uv_layers.active.data[l.index].uv = (c.x / s / 2 + .5, c.y / s / 2 + .5) if g == 'floor' else ((l.vertex_index % 48) / 48, (l.vertex_index // 48) / 14)
            if g == 'sky':
                for p in me.polygons:
                    us = [me.uv_layers.active.data[i].uv for i in p.loop_indices]
                    if max(q[0] for q in us) - min(q[0] for q in us) > .5:
                        for q in us: q[0] += 1 if q[0] < .5 else 0
                        for q in us: q[0] = min(q[0], 1)
        f = f'{OUT}/{name}_{g}.jpg'; rg = bake(sc, o, size, spp, f); p, u, i = export(o); d = dict(name=g, r=rg, map=f'{name}_{g}.jpg', **pos(p), uv=put((np.clip(u, 0, 1) * 65535 + .5).astype('<u2')), i=put(i.astype('<u4'))); head['parts'].append(d); print(g, '삼각형', len(i) // 3, '정점', len(p))
    if groups['crowd']: o = join(groups['crowd']); p, c, rg, q, t = crowdbake(sc, o, 8 if fast else 48); head['parts'].append(dict(name='crowd', r=round(rg, 4), **pos(p), c=put(c), q=put(q), i=put(t.astype('<u4')))); print('구경꾼 삼각형', len(t) // 3)
    G = {}
    for o, c, k in glow: p, u, i = export(o, False); G.setdefault((tuple(round(x, 3) for x in c), k), []).append((p, i))
    for (c, k), L in G.items(): n = np.cumsum([0] + [len(p) for p, i in L]); head['parts'].append(dict(name='glow', c=c, k=k, **pos(np.concatenate([p for p, i in L])), i=put(np.concatenate([i + m for (p, i), m in zip(L, n)]).astype('<u4'))))
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); raw = struct.pack('<I', len(h)) + h + buf; open(f'{OUT}/{name}.js', 'w').write('export default "' + base64.b64encode(raw).decode() + '";\n'); print(name, len(raw) // 1024, 'KB')

if __name__ == '__main__':
    n, m = sys.argv[1], sys.argv[2]; preview(n, sys.argv[3]) if m == 'preview' else main(n)
