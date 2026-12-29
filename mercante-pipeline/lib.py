"""Attrezzi per le carte del Mercante: materiali, forme, luce, piante e statuine. Blender (bpy) + Cycles.

Convenzioni: Z in alto, la camera guarda verso +Y, unità a piacere (una scena è larga circa 10).
"""
import math, random
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler, noise

R = random.Random(7)
VIEW = {}   # una scena può cambiare la resa del colore: VIEW["t"] = "Standard"


def reset(seed=7):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    R.seed(seed)
    _mats.clear()
    VIEW.clear()


# ------------------------------------------------------------------ colori e materiali
_mats = {}


def rgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1,)


def mat(color, color2=None, scale=3.0, rough=0.6, bump=0.0, bscale=20.0, sss=0.0, metal=0.0, glass=0.0, ior=1.45, coat=0.0,
        emit=0.0, sheen=0.0, stretch=(1, 1, 1), contrast=0.35, detail=6.0, alpha=1.0, kind="noise"):
    """Principled con il colore mosso da un rumore (color → color2) e una grana in rilievo."""
    key = (color, color2, scale, rough, bump, bscale, sss, metal, glass, coat, emit, sheen, stretch, contrast, alpha, kind)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new("m%d" % len(_mats))
    m.use_nodes = True
    nt = m.node_tree
    n, l = nt.nodes, nt.links
    b = n["Principled BSDF"]
    tc = n.new("ShaderNodeTexCoord")
    mp = n.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = stretch
    l.new(tc.outputs["Object"], mp.inputs["Vector"])
    if color2:
        if kind == "wave":
            t = n.new("ShaderNodeTexWave")
            t.inputs["Distortion"].default_value = 6
            t.inputs["Detail"].default_value = 4
            t.inputs["Detail Scale"].default_value = 1.4
        elif kind == "voronoi":
            t = n.new("ShaderNodeTexVoronoi")
        else:
            t = n.new("ShaderNodeTexNoise")
            t.inputs["Detail"].default_value = detail
        t.inputs["Scale"].default_value = scale
        l.new(mp.outputs[0], t.inputs["Vector"])
        r = n.new("ShaderNodeValToRGB")
        r.color_ramp.elements[0].position = 0.5 - contrast / 2
        r.color_ramp.elements[1].position = 0.5 + contrast / 2
        r.color_ramp.elements[0].color = rgb(color)
        r.color_ramp.elements[1].color = rgb(color2)
        fac = t.outputs["Distance"] if kind == "voronoi" else t.outputs[0]
        if kind == "grad":  # color sotto, color2 sopra: `scale` è la quota del passaggio
            sp, ad = n.new("ShaderNodeSeparateXYZ"), n.new("ShaderNodeMath")
            l.new(tc.outputs["Object"], sp.inputs[0])
            ad.operation = "MULTIPLY_ADD"
            ad.inputs[1].default_value, ad.inputs[2].default_value = 0.5, 0.25 - 0.5 * scale
            t.inputs["Scale"].default_value = 2.5
            l.new(sp.outputs["Z"], ad.inputs[0])
            a2 = n.new("ShaderNodeMath")
            a2.operation = "MULTIPLY_ADD"
            a2.inputs[1].default_value = 0.5
            l.new(t.outputs[0], a2.inputs[0]); l.new(ad.outputs[0], a2.inputs[2])
            fac = a2.outputs[0]
        l.new(fac, r.inputs[0])
        l.new(r.outputs[0], b.inputs["Base Color"])
        if emit:
            l.new(r.outputs[0], b.inputs["Emission Color"])
    else:
        b.inputs["Base Color"].default_value = rgb(color)
        if emit:
            b.inputs["Emission Color"].default_value = rgb(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["IOR"].default_value = ior
    b.inputs["Transmission Weight"].default_value = glass
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.08
    b.inputs["Emission Strength"].default_value = emit
    b.inputs["Sheen Weight"].default_value = sheen
    b.inputs["Alpha"].default_value = alpha
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (0.35, 0.15, 0.08)
        b.inputs["Subsurface Scale"].default_value = 0.5
    if bump:
        t = n.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = bscale
        t.inputs["Detail"].default_value = 8
        l.new(mp.outputs[0], t.inputs["Vector"])
        k = n.new("ShaderNodeBump")
        k.inputs["Strength"].default_value = min(1, bump)
        k.inputs["Distance"].default_value = 0.12 * max(1, bump)
        l.new(t.outputs[0], k.inputs["Height"])
        l.new(k.outputs[0], b.inputs["Normal"])
    _mats[key] = m
    return m


def wood(a="#7a4a26", b="#b98048", s=0.9, along=0, rough=0.5, coat=0.15):
    st = [6, 6, 6]
    st[along] = 0.5
    return mat(a, b, scale=s, stretch=tuple(st), rough=rough, bump=0.35, bscale=2.5, coat=coat, contrast=0.6, detail=9)


def brick(c1, c2, mortar, scale=1.0, w=0.5, h=0.25, msize=0.02, rough=0.85, offset=0.5, plane="xz", bump=0.6):
    """Mattoni, piastrelle o quadretti: `plane` è il piano su cui stanno."""
    m = bpy.data.materials.new("brick")
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    tc = n.new("ShaderNodeTexCoord")
    sp = n.new("ShaderNodeSeparateXYZ")
    co = n.new("ShaderNodeCombineXYZ")
    l.new(tc.outputs["Object"], sp.inputs[0])
    for i, ax in enumerate(plane.upper()):
        l.new(sp.outputs[ax], co.inputs[i])
    t = n.new("ShaderNodeTexBrick")
    t.offset = offset
    for k, v in (("Scale", scale), ("Mortar Size", msize), ("Brick Width", w), ("Row Height", h), ("Mortar Smooth", 0.2), ("Bias", 0)):
        t.inputs[k].default_value = v
    t.inputs["Color1"].default_value = rgb(c1)
    t.inputs["Color2"].default_value = rgb(c2)
    t.inputs["Mortar"].default_value = rgb(mortar)
    l.new(co.outputs[0], t.inputs["Vector"])
    no = n.new("ShaderNodeTexNoise")
    no.inputs["Scale"].default_value = 4
    no.inputs["Detail"].default_value = 9
    l.new(tc.outputs["Object"], no.inputs["Vector"])
    mx = n.new("ShaderNodeMix")
    mx.data_type, mx.blend_type = "RGBA", "OVERLAY"
    mx.inputs[0].default_value = 0.7
    l.new(t.outputs["Color"], mx.inputs[6])
    l.new(no.outputs[0], mx.inputs[7])
    l.new(mx.outputs[2], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    ad = n.new("ShaderNodeMath")
    ad.operation = "MULTIPLY_ADD"
    ad.inputs[1].default_value = -1.0
    l.new(t.outputs["Fac"], ad.inputs[0])
    l.new(no.outputs[0], ad.inputs[2])
    k = n.new("ShaderNodeBump")
    k.inputs["Strength"].default_value = bump
    k.inputs["Distance"].default_value = 0.12
    l.new(ad.outputs[0], k.inputs["Height"])
    l.new(k.outputs[0], b.inputs["Normal"])
    return m


# tavolozza ricorrente
def crust(): return mat("#7a3d12", "#d99a4a", scale=1.1, rough=0.62, bump=0.9, bscale=5, contrast=0.45)
def crumb(): return mat("#e9cf96", "#fbeecb", scale=3, rough=0.9, bump=1.6, bscale=7, sss=0.25)
def garlic(): return mat("#efe4d2", "#fffaf0", scale=2, rough=0.42, sss=0.35, bump=0.15, bscale=9)
def leafm(a="#1f4d1c", b="#5a8f35"): return mat(a, b, scale=1.4, rough=0.42, sss=0.12, bump=0.35, bscale=6, coat=0.2)
def steel(): return mat("#c9ccd0", rough=0.22, metal=1.0, bump=0.04, bscale=30)
def iron(): return mat("#2a2a2c", "#45403c", scale=4, rough=0.55, metal=0.7, bump=0.4, bscale=14)
def terracotta(): return mat("#a8522c", "#d07a48", scale=1.5, rough=0.82, bump=0.4, bscale=12)
def glass(c="#ffffff", r=0.0): return mat(c, rough=r, glass=1.0, ior=1.45)
def china(c="#f7f3ea"): return mat(c, rough=0.18, coat=0.6)
def mud(): return mat("#2c190d", "#6b4426", scale=1.2, rough=0.35, bump=1.5, bscale=3, coat=0.4)
def soil(): return mat("#3d2716", "#75512f", scale=2, rough=0.95, bump=2, bscale=5)
def plaster(a="#d8b27a", b="#ead0a0"): return mat(a, b, scale=0.5, rough=0.9, bump=0.5, bscale=3)


# ------------------------------------------------------------------ forme
def link(me, m, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True, sub=0):
    if isinstance(scale, (int, float)):
        scale = (scale,) * 3
    o = bpy.data.objects.new("o", me)
    bpy.context.collection.objects.link(o)
    o.location, o.rotation_euler, o.scale = loc, [math.radians(a) for a in rot], scale
    if m and not me.materials:
        me.materials.append(m)
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if sub:
        k = o.modifiers.new("s", "SUBSURF")
        k.levels = k.render_levels = sub
    return o


def mesh(v, f):
    me = bpy.data.meshes.new("me")
    me.from_pydata([tuple(p) for p in v], [], f)
    me.update()
    return me


def lumpy(bm, amt, freq, seed=0.0):
    off = Vector((seed * 7.3, seed * 3.1, seed))
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * amt * noise.fractal(v.co * freq + off, 1.0, 2.0, 4)


def ball(loc, r, m, lump=0.0, freq=1.0, seed=0.0, rot=(0, 0, 0), sub=5, shape=None):
    """Palla o ellissoide (r = numero o terna), bitorzoluta quanto si vuole."""
    rr = Vector((r, r, r) if isinstance(r, (int, float)) else r)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts:
        if shape:
            v.co = Vector(shape(v.co))
        v.co = Vector((v.co.x * rr.x, v.co.y * rr.y, v.co.z * rr.z))
    if lump:
        lumpy(bm, lump, freq, seed or R.random() * 50)
    me = bpy.data.meshes.new("b")
    bm.to_mesh(me)
    bm.free()
    return link(me, m, loc, rot)


def lathe(profile, m, loc=(0, 0, 0), rot=(0, 0, 0), segs=72, lump=0.0, freq=1.0, scale=(1, 1, 1), smooth_n=4, close=False):
    """Solido di rotazione dal profilo [(raggio, altezza)…]."""
    p = catmull([(a, 0, b) for a, b in profile], smooth_n) if smooth_n else [Vector((a, 0, b)) for a, b in profile]
    v, f = [], []
    for q in p:
        for k in range(segs):
            a = 2 * math.pi * k / segs
            v.append((max(q.x, 1e-4) * math.cos(a), max(q.x, 1e-4) * math.sin(a), q.z))
    for i in range(len(p) - 1):
        for k in range(segs):
            j = (k + 1) % segs
            f.append((i * segs + k, i * segs + j, (i + 1) * segs + j, (i + 1) * segs + k))
    me = mesh(v, f)
    if lump:
        bm = bmesh.new()
        bm.from_mesh(me)
        lumpy(bm, lump, freq, R.random() * 50)
        bm.to_mesh(me)
        bm.free()
    return link(me, m, loc, rot, scale)


def catmull(pts, n=6):
    pts = [Vector(p) for p in pts]
    if len(pts) < 3 or n < 2:
        return pts
    e = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    out = []
    for i in range(1, len(e) - 2):
        a, b, c, d = e[i - 1:i + 3]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [pts[-1]]


def tube_mesh(points, radius, sides=14, n=6, flat=1.0):
    p = catmull(points, n)
    rad = radius if callable(radius) else (lambda t: radius)
    v, f = [], []
    up = Vector((0, 0, 1))
    side = None
    for i, q in enumerate(p):
        d = (p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]).normalized()
        if side is None:
            side = d.cross(up if abs(d.z) < 0.9 else Vector((0, 1, 0))).normalized()
        side = (side - d * side.dot(d)).normalized()
        w = d.cross(side)
        r = max(rad(i / (len(p) - 1)), 1e-4)
        for k in range(sides):
            a = 2 * math.pi * k / sides
            v.append(q + side * math.cos(a) * r + w * math.sin(a) * r * flat)
    for i in range(len(p) - 1):
        for k in range(sides):
            j = (k + 1) % sides
            f.append((i * sides + k, i * sides + j, (i + 1) * sides + j, (i + 1) * sides + k))
    f += [tuple(range(sides))[::-1], tuple((len(p) - 1) * sides + k for k in range(sides))]
    return mesh(v, f)


def tube(points, radius, m, sides=14, n=6, flat=1.0, **k):
    return link(tube_mesh(points, radius, sides, n, flat), m, **k)


def box(size, m, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.05, segs=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=segs, affect="EDGES", profile=0.5)
    me = bpy.data.meshes.new("c")
    bm.to_mesh(me)
    bm.free()
    return link(me, m, loc, rot, smooth=False)


def sheet(f, m, nu=60, nv=60, thick=0.0, sub=0, **k):
    """Superficie da una funzione (u, v in 0..1) → punto."""
    v = [f(a / nu, b / nv) for b in range(nv + 1) for a in range(nu + 1)]
    q = [(b * (nu + 1) + a, b * (nu + 1) + a + 1, (b + 1) * (nu + 1) + a + 1, (b + 1) * (nu + 1) + a) for b in range(nv) for a in range(nu)]
    o = link(mesh(v, q), m, sub=sub, **k)
    if thick:
        s = o.modifiers.new("t", "SOLIDIFY")
        s.thickness = thick
    return o


def prism(outline, depth, m, bevel=0.04, **k):
    """Sagoma nel piano XZ con spessore lungo Y."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, -depth / 2, z)) for x, z in outline]
    face = bm.faces.new(vs)
    ex = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0, depth, 0), verts=[g for g in ex["geom"] if isinstance(g, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES")
    me = bpy.data.meshes.new("p")
    bm.to_mesh(me)
    bm.free()
    return link(me, m, smooth=False, **k)


def copy(o, loc, rot=(0, 0, 0), scale=1.0):
    return link(o.data, None, loc, rot, scale, smooth=False)


def join(objs, m=None):
    """Unisce più pezzi in una mesh sola (da ripetere con copy)."""
    bpy.context.view_layer.update()
    bm = bmesh.new()
    for o in objs:
        me = o.data.copy()
        me.transform(o.matrix_world)
        bm.from_mesh(me)
        bpy.data.objects.remove(o)
    me = bpy.data.meshes.new("j")
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    return link(me, m)


def clear(o):
    """Vetro e gocce: senza caustiche farebbero un'ombra nera."""
    o.visible_shadow = False
    return o


def remesh(objs, m, voxel=0.06, smooth=6):
    """Fonde più pezzi in uno solo, come creta."""
    bpy.context.view_layer.update()
    bm = bmesh.new()
    for o in objs:
        me = o.data.copy()
        me.transform(o.matrix_world)
        bm.from_mesh(me)
        bpy.data.objects.remove(o)
    me = bpy.data.meshes.new("r")
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    o = link(me, m)
    k = o.modifiers.new("r", "REMESH")
    k.mode, k.voxel_size, k.use_smooth_shade = "VOXEL", voxel, True
    k = o.modifiers.new("s", "SMOOTH")
    k.factor, k.iterations = 0.6, smooth
    return o


def leaf(m, L=1.0, W=0.3, curl=0.25, wavy=0.0, fold=0.25):
    """Foglia lungo +X; si riusa con copy()."""
    def f(u, v):
        w = W * math.sin(math.pi * min(1, u * 0.96 + 0.02)) ** 0.8
        s = (v - 0.5) * 2
        return (u * L, s * w, -curl * L * u * u + fold * abs(s) * w + wavy * math.sin(u * 22 + s * 2) * abs(s))
    return sheet(f, m, 24, 8)


# ------------------------------------------------------------------ piante e paesaggio (una mesh sola, con numpy)
def blades(pos, h, w, m, lean=0.35, seg=4, rng=None):
    """Fili d'erba: pos (n,3), altezze (n,)."""
    g = rng or np.random.default_rng(3)
    n = len(pos)
    a = g.uniform(0, 2 * np.pi, n)
    dx, dy = np.cos(a), np.sin(a)
    b = g.uniform(0, 2 * np.pi, n)
    ln = g.uniform(0.1, 1, n) * lean * h
    vs, t = [], np.linspace(0, 1, seg + 1)
    for k in t:
        c = pos + np.stack([np.cos(b) * ln * k * k, np.sin(b) * ln * k * k, h * k * (1 - 0.15 * k)], 1)
        ww = (w * (1 - k) ** 0.7 + 0.0005)[:, None]
        d = np.stack([dx, dy, np.zeros(n)], 1) * ww
        vs += [c - d, c + d]
    v = np.stack(vs, 1).reshape(-1, 3)
    st = 2 * (seg + 1)
    base = (np.arange(n) * st)[:, None, None]
    q = np.array([[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(seg)])[None]
    f = (base + q).reshape(-1, 4)
    me = bpy.data.meshes.new("g")
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", v.astype(np.float32).ravel())
    me.loops.add(f.size)
    me.loops.foreach_set("vertex_index", f.astype(np.int32).ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.arange(0, f.size, 4, dtype=np.int32))
    me.update(calc_edges=True)
    return link(me, m, smooth=False)


def grass(x0, x1, y0, y1, n, h=0.5, m=None, z=None, seed=1, w=0.02):
    g = np.random.default_rng(seed)
    p = np.stack([g.uniform(x0, x1, n), g.uniform(y0, y1, n), np.zeros(n)], 1)
    if z:
        p[:, 2] = [z(a, b) for a, b in p[:, :2]]
    return blades(p, h * g.uniform(0.5, 1.2, n), np.full(n, w), m or mat("#2f5a1a", "#8fae3a", scale=0.8, rough=0.55, sss=0.1), rng=g)


def cypress(x, y, z=0, h=8):
    r = h * 0.11
    g = np.random.default_rng(int(abs(x * 91 + y * 17)) + 1)
    n = 9000
    t = g.uniform(0, 1, n) ** 0.8
    prof = np.sin(np.pi * np.clip(t * 0.93 + 0.07, 0, 1)) ** 0.6 * (1 - t * 0.55)
    a = g.uniform(0, 2 * np.pi, n)
    rr = r * prof * g.uniform(0.75, 1.08, n)
    p = np.stack([x + np.cos(a) * rr, y + np.sin(a) * rr, z + 0.06 * h + t * h * 0.94], 1)
    blades(p, np.full(n, h * 0.05), np.full(n, h * 0.006), mat("#12260f", "#33521f", scale=1.5, rough=0.7), lean=0.25, seg=1, rng=g)
    lathe([(r * 0.3, 0.05 * h), (r * 0.85, 0.2 * h), (r * 0.8, 0.5 * h), (r * 0.4, 0.8 * h), (0.01, 0.97 * h)], mat("#0d1c0b"), (x, y, z))
    tube([(x, y, z), (x, y, z + 0.1 * h)], r * 0.18, mat("#4a3524"))


def chiana(z=-1.0, near=8, field="#7f8f3a", field2="#b7a653", trees=True):
    """Le colline in fondo, con i campi e i cipressi."""
    def hill(y, amp, base, ph, m):
        def f(u, v):
            X = (u - 0.5) * 160
            return (X, y + v * 40, base + v * amp * (1 + 0.6 * math.sin(X * 0.09 + ph) + 0.35 * math.sin(X * 0.23 + ph * 2)))
        sheet(f, m, 120, 14)
    hill(near, 3.0, z, 0.4, mat(field, field2, scale=0.12, rough=0.95, bump=1.2, bscale=2, contrast=0.25))
    hill(near + 26, 4.5, z + 1, 2.1, mat("#74884a", "#a59a5c", scale=0.08, rough=1, contrast=0.2))
    hill(near + 60, 8, z + 3, 3.7, mat("#7d9184", "#8fa39a", scale=0.05, rough=1, contrast=0.2))
    if trees:
        for x, y, h in ((-7.5, 13, 7), (-9.4, 14, 6), (-5.9, 15, 5.6), (9.5, 14, 6.6), (12, 16, 7), (4.4, 26, 6), (6, 27, 6.5)):
            cypress(x, near + y - 8, z + 0.6 + (y - 8) * 0.06, h)


# ------------------------------------------------------------------ luce e camera
def world(color="#ffffff", strength=0.3):
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    b = w.node_tree.nodes["Background"]
    b.inputs[0].default_value = rgb(color)
    b.inputs[1].default_value = strength
    return w


def sky(elev=35, az=-50, strength=0.12, haze=1.0):
    w = world()
    n = w.node_tree
    t = n.nodes.new("ShaderNodeTexSky")
    t.sky_type = "MULTIPLE_SCATTERING"
    t.sun_elevation, t.sun_rotation = math.radians(elev), math.radians(az)
    t.sun_size = math.radians(2)
    for a in ("aerosol_density", "dust_density"):
        if hasattr(t, a):
            setattr(t, a, haze)
    n.links.new(t.outputs[0], n.nodes["Background"].inputs[0])
    n.nodes["Background"].inputs[1].default_value = strength


def area(loc, target, power, size=3, color="#ffffff"):
    d = bpy.data.lights.new("a", "AREA")
    d.energy, d.size, d.color = power, size, rgb(color)[:3]
    o = bpy.data.objects.new("a", d)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


def point(loc, power, color="#ff9a4a", size=0.3):
    d = bpy.data.lights.new("p", "POINT")
    d.energy, d.shadow_soft_size, d.color = power, size, rgb(color)[:3]
    o = bpy.data.objects.new("p", d)
    bpy.context.collection.objects.link(o)
    o.location = loc


def studio(key=900, warm="#ffe2b8", fill=0.35, amb="#b8c8e0", side=-1):
    """Luce da finestra: chiave calda di lato, controluce freddo, ambiente morbido."""
    world(amb, fill)
    area((side * 7, -4, 8), (0, 0, 1), key, 4, warm)
    area((-side * 6, 5, 6), (0, 0, 1.5), key * 0.35, 3, "#cfe0ff")


def camera(loc, target, lens=50, fstop=2.8, focus=None):
    c = bpy.data.cameras.new("c")
    c.lens = lens
    c.sensor_fit, c.sensor_height, c.sensor_width = "VERTICAL", 36, 27
    o = bpy.data.objects.new("c", c)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    if fstop:
        c.dof.use_dof = True
        c.dof.focus_distance = (Vector(focus or target) - Vector(loc)).length
        c.dof.aperture_fstop = fstop * 0.1  # la scena è grande: senza, tutto sarebbe a fuoco
    bpy.context.scene.camera = o


def table(m=None, y1=9, z=0, wall=None, wy=9):
    m = m or wood()
    for i in range(-3, 5):
        box((2.36, 30, 0.5), m if i % 2 else wood("#6b3f20", "#a87240"), (i * 2.4 - 0.6, y1 - 15, z - 0.25), bevel=0.04)
    back(wall, wy)


def back(wall=None, y=9):
    sheet(lambda u, v: ((u - 0.5) * 60, y, v * 40 - 8), wall or plaster(), 2, 2)


def floor(m, z=0):
    sheet(lambda u, v: ((u - 0.5) * 80, v * 70 - 25, z), m, 2, 2)


def cotto(): return brick("#a5552f", "#c2703f", "#8d7a66", scale=0.45, w=0.9, h=0.45, plane="xy", offset=0.5)


def steam(loc, h=5, r=0.9, dens=0.35, seed=1, color="#ffffff"):
    """Vapore: un volume sfilacciato dal rumore."""
    m = bpy.data.materials.new("steam")
    m.use_nodes = True
    nt = m.node_tree
    n, l = nt.nodes, nt.links
    n.remove(n["Principled BSDF"])
    v = n.new("ShaderNodeVolumePrincipled")
    v.inputs["Color"].default_value = rgb(color)
    tc = n.new("ShaderNodeTexCoord")
    mp = n.new("ShaderNodeMapping")
    mp.inputs["Location"].default_value = (seed * 3.3, seed, 0)
    mp.inputs["Scale"].default_value = (1.1, 1.1, 0.45)
    t = n.new("ShaderNodeTexNoise")
    t.inputs["Scale"].default_value = 1.3
    t.inputs["Distortion"].default_value = 2.2
    r2 = n.new("ShaderNodeValToRGB")
    r2.color_ramp.elements[0].position, r2.color_ramp.elements[1].position = 0.5, 0.72
    gr = n.new("ShaderNodeTexGradient")
    gr.gradient_type = "SPHERICAL"
    m2 = n.new("ShaderNodeMapping")
    m2.inputs["Scale"].default_value = (1 / r, 1 / r, 2 / h)
    mu, md = n.new("ShaderNodeMath"), n.new("ShaderNodeMath")
    mu.operation = md.operation = "MULTIPLY"
    md.inputs[1].default_value = dens * 6
    l.new(tc.outputs["Object"], mp.inputs[0]); l.new(mp.outputs[0], t.inputs["Vector"]); l.new(t.outputs[0], r2.inputs[0])
    l.new(tc.outputs["Object"], m2.inputs[0]); l.new(m2.outputs[0], gr.inputs[0])
    l.new(r2.outputs[0], mu.inputs[0]); l.new(gr.outputs["Fac"], mu.inputs[1]); l.new(mu.outputs[0], md.inputs[0])
    l.new(md.outputs[0], v.inputs["Density"]); l.new(v.outputs[0], n["Material Output"].inputs["Volume"])
    box((2 * r, 2 * r, h), m, (loc[0], loc[1], loc[2] + h / 2), bevel=0)


# ------------------------------------------------------------------ statuine del presepe
def paint(c, c2=None):
    """Terracotta dipinta a mano: opaca, con le velature del pennello."""
    r, g, b = [int(c.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)]
    dark = "#%02x%02x%02x" % tuple(int(x * 0.68) for x in (r, g, b))
    return mat(c2 or dark, c, scale=1.6, rough=0.55, bump=0.35, bscale=7, coat=0.12, contrast=0.5)


SKIN = "#d99a72"


def head(at, tilt=(0, 0, 0), s=1.0, mood="felice", hair="#4a2e1a", style="corti", moustache=False, beard=False, cap=None, skin=SKIN, scarf=None, ears=True):
    """Testa modellata, alta circa 1.7·s, faccia verso -Y; `tilt` in gradi."""
    M = Matrix.Translation(Vector(at)) @ Euler([math.radians(a) for a in tilt]).to_matrix().to_4x4() @ Matrix.Scale(s, 4)
    sk = mat("#b8714c", skin, scale=1.2, rough=0.5, sss=0.18, bump=0.18, bscale=9, contrast=0.6)
    made = []
    B = lambda p, r, m=None, **k: made.append(ball(p, r, m, sub=4, **k)) or made[-1]
    n0 = len(made)
    B((0, 0, 0), (0.68, 0.72, 0.84))
    B((0, -0.1, -0.42), (0.5, 0.56, 0.42))           # mandibola
    B((0, -0.76, -0.08), (0.15, 0.2, 0.17))          # naso
    B((0, -0.66, 0.14), (0.09, 0.13, 0.24))
    for q in (-1, 1):
        B((q * 0.11, -0.7, -0.13), (0.09, 0.1, 0.08))
        B((q * 0.36, -0.48, -0.17), (0.22, 0.2, 0.18))  # guance
        B((q * 0.26, -0.56, 0.3), (0.24, 0.12, 0.09))   # arcate
        if ears:
            B((q * 0.7, 0.02, 0.0), (0.1, 0.17, 0.24))
    B((0, -0.6, -0.42), (0.2, 0.12, 0.07))
    B((0, -0.52, -0.7), (0.2, 0.16, 0.12))           # mento
    face = remesh(made[n0:], sk, 0.045, 5)
    parts = [face]
    white, dark, lip = mat("#f4efe6", rough=0.15, coat=1), mat("#1c120c", rough=0.1, coat=1), mat("#8e3a30", rough=0.4)
    hm = mat(hair, "#%02x%02x%02x" % tuple(min(255, int(int(hair[i:i + 2], 16) * 1.7) + 8) for i in (1, 3, 5)), scale=2, stretch=(6, 6, 1), rough=0.6, bump=1.2, bscale=5)
    closed = mood in ("felice", "dolore", "sonno")
    for q in (-1, 1):
        if closed:
            up = 0.05 if mood == "felice" else -0.05
            parts.append(tube([(q * 0.13, -0.665, 0.1 - up / 2), (q * 0.26, -0.68, 0.1 + up), (q * 0.4, -0.6, 0.1 - up / 2)], 0.028, dark))
        else:
            big = 1.25 if mood in ("tonto", "stordito") else 1.0
            parts.append(ball((q * 0.26, -0.53, 0.11), 0.145 * big, white, sub=3))
            dx, dz = (0.0, 0.0) if mood != "stordito" else (-q * 0.07, q * 0.05)
            parts.append(ball((q * 0.26 + dx, -0.53 - 0.115 * big, 0.11 + dz), 0.062, dark, sub=3))
        a = {"rabbia": -0.12, "triste": 0.12, "dolore": 0.1}.get(mood, 0.0)
        lift = {"tonto": 0.12, "stordito": 0.1}.get(mood, 0.0)
        parts.append(tube([(q * 0.1, -0.7, 0.33 + a + lift), (q * 0.27, -0.7, 0.4 + lift), (q * 0.46, -0.58, 0.34 - a + lift)], lambda t: 0.055 * (1 - 0.4 * t), hm))
    if mood in ("dolore", "canto"):
        parts.append(ball((0, -0.62, -0.42), (0.19, 0.1, 0.14), mat("#3a0f0c", rough=0.4), sub=3))
    else:
        k = {"felice": -0.1, "triste": 0.09, "rabbia": 0.09}.get(mood, 0.0)
        parts.append(tube([(-0.24, -0.6, -0.4 - k * 0.6), (0, -0.735, -0.42 + k), (0.24, -0.6, -0.4 - k * 0.6)], 0.033, lip))
    if moustache:
        for q in (-1, 1):
            parts.append(tube([(0, -0.78, -0.26), (q * 0.2, -0.75, -0.3), (q * 0.42, -0.6, -0.36)], lambda t: 0.1 * (1 - t) ** 0.6 + 0.015, hm))
    if beard:
        parts.append(ball((0, -0.36, -0.66), (0.5, 0.42, 0.4), hm, lump=0.12, freq=4))
    def hairs(cond, n, L, lump=0.03):
        # ciuffi veri e propri sulla calotta
        g = np.random.default_rng(5)
        P, D = [], []
        while len(P) < n:
            d = Vector(g.normal(size=3)).normalized()
            if cond(d):
                P.append(Vector((d.x * 0.7, d.y * 0.74 + 0.03, d.z * 0.87 + 0.01)))
        for p in P:
            out = p.normalized()
            down = Vector((out.x * 0.5, 0.25 + abs(out.y) * 0.2, -0.75)) if out.z < 0.75 else Vector((g.normal() * 0.3, 0.7, 0.1))
            parts.append(tube([p, p + out * 0.09 + down * L * 0.5, p + out * 0.05 + down * L], lambda t: 0.055 * (1 - t) + 0.008, hm, sides=5, n=2))
    top = lambda d: d.z > 0.28 + max(0, -d.y) * 0.42 or (d.y > 0.2 and d.z > -0.45)
    if style in ("corti", "ciuffo", "crocchia", "lunghi"):
        parts.append(ball((0, 0.06, 0.07), (0.7, 0.72, 0.85), hm, shape=lambda c: c if top(c) else c * 0.8, sub=4))
        hairs(top, 260, 0.3 if style != "lunghi" else 0.45)
        if style == "ciuffo":
            for i in range(9):
                parts.append(tube([(-0.35 + i * 0.08, -0.45, 0.72), (-0.2 + i * 0.09, -0.75, 0.95), (0.05 + i * 0.08, -0.72, 0.78)], lambda t: 0.09 * (1 - t) + 0.01, hm, sides=6, n=3))
        if style == "crocchia":
            parts.append(ball((0, 0.35, 0.92), 0.34, hm, lump=0.06, freq=5))
        if style == "lunghi":
            for q in (-1, 1):
                for i in range(12):
                    y0 = -0.2 + i * 0.07
                    parts.append(tube([(q * 0.6, y0, 0.3), (q * 0.8, y0, -0.4), (q * (0.72 + 0.1 * math.sin(i)), y0 - 0.05, -1.25)], lambda t: 0.1 * (1 - t * 0.7), hm, sides=6, n=3))
    elif style == "calvo":
        hairs(lambda d: -0.35 < d.z < 0.3 and d.y > -0.15, 170, 0.2)
    if cap:
        cm = mat(cap, "#%02x%02x%02x" % tuple(int(int(cap[i:i + 2], 16) * 0.6) for i in (1, 3, 5)), scale=9, rough=0.95, bump=0.8, bscale=30, sheen=0.4)
        parts.append(ball((0, 0.02, 0.52), (0.86, 0.9, 0.42), cm, shape=lambda c: (c.x, c.y, c.z if c.z > 0 else c.z * 0.25), sub=5))
        parts.append(sheet(lambda u, v: ((u - 0.5) * 1.25 * (1 - 0.35 * v), -0.62 - v * 0.55 - 0.16 * math.sin(math.pi * u), 0.47 - 0.12 * v - 0.35 * (u - 0.5) ** 2), cm, 20, 8, thick=0.07))
    if scarf:
        sm = mat(scarf, rough=0.9, bump=0.5, bscale=20, sheen=0.3)
        parts.append(ball((0, 0.12, 0.05), (0.84, 0.8, 0.98), sm, shape=lambda c: c if (c.y > -0.32 or c.z > 0.62) else c * 0.7))
        parts.append(ball((0, -0.42, -0.92), (0.22, 0.16, 0.14), sm))
    bpy.context.view_layer.update()
    for o in parts:
        o.matrix_world = M @ o.matrix_world
    return M


def limb(p, r0, r1, m):
    o = tube(p, lambda t: r0 + (r1 - r0) * t, m, sides=16, n=5)
    return [o, ball(p[0], r0, m, sub=3), ball(p[-1], r1, m, sub=3)]


def hand(p, d, skin=SKIN, s=1.0, fist=True):
    """Mano in p, con le dita verso d."""
    sk = mat("#b8714c", skin, scale=1.2, rough=0.5, sss=0.18, bump=0.18, bscale=9, contrast=0.6)
    p, d = Vector(p), Vector(d).normalized()
    sd = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((0, 0, 1))).normalized()
    nn = sd.cross(d)
    ps = [ball(p + d * 0.12 * s, 0.2 * s, sk, sub=3)]
    for i in range(4):
        b = p + d * 0.22 * s + sd * (i - 1.5) * (0.1 if fist else 0.115) * s
        fan = sd * (0 if fist else (i - 1.5) * 0.07 * s)
        tip = [b, b + d * 0.17 * s, b + fan + d * (0.14 if fist else 0.42) * s + nn * (0.14 if fist else 0.0) * s]
        ps.append(tube(tip, (0.055 if fist else 0.047) * s, sk, sides=8, n=3))
        ps.append(ball(tip[-1], (0.055 if fist else 0.047) * s, sk, sub=2))
    ps.append(tube([p + d * 0.05 * s - sd * 0.12 * s, p + d * 0.2 * s - sd * 0.26 * s, p + d * 0.32 * s - sd * 0.24 * s], 0.06 * s, sk, sides=8, n=3))
    return remesh(ps, sk, (0.03 if fist else 0.018) * s, 3)


def person(at=(0, 0, 0), s=1.0, turn=0, hips=2.9, chest=4.9, lean=(0, 0), shirt="#b5402c", pants="#3d4f6b", skirt=None, apron=None, vest=None,
           legs=None, arms=None, belly=0.0, thin=1.0, skin=SKIN, sleeves=True, shoes="#3a2416", fists=(True, True), **face):
    """Una statuina alta circa 7·s. Braccia: [(gomito, mano), …] dalla spalla; gambe: [(ginocchio, piede), …] in coordinate della statuina."""
    M = Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(turn), 4, "Z") @ Matrix.Scale(s, 4)
    before = set(bpy.data.objects)
    sm, pm, sh = paint(shirt), paint(pants), mat(shoes, rough=0.35, bump=0.3, bscale=10, coat=0.3)
    sk = mat("#b8714c", skin, scale=1.2, rough=0.5, sss=0.18, bump=0.18, bscale=9, contrast=0.6)
    lx, ly = lean
    hip, ch = Vector((0, 0, hips)), Vector((lx, ly, chest))
    legs = legs or [((-0.42, -0.05, hips * 0.5), (-0.45, 0, 0.18)), ((0.42, -0.05, hips * 0.5), (0.45, 0, 0.18))]
    arms = arms or [((-1.15, 0, chest - 1.0), (-1.1, -0.3, chest - 2.0)), ((1.15, 0, chest - 1.0), (1.1, -0.3, chest - 2.0))]
    body = []
    mid = (hip + ch) / 2
    body += [ball(ch + Vector((0, 0, -0.1)), (0.92 * thin, 0.56 * thin, 0.62), None, sub=4),
             ball(mid + Vector((0, -belly * 0.45, -0.1)), (0.78 * thin + belly * 0.75, 0.54 * thin + belly * 0.8, 0.95 + belly * 0.15), None, sub=4),
             ball(hip + Vector((0, 0, 0.12)), (0.78 * thin + belly * 0.4, 0.55 * thin + belly * 0.35, 0.5), None, sub=4)]
    for i, q in enumerate((-1, 1)):
        a = ch + Vector((q * 0.82 * thin, 0, 0.2))
        e, w = Vector(arms[i][0]), Vector(arms[i][1])
        if sleeves:
            body += limb([a, (a + e) / 2 + (a + e - ch * 2).normalized() * 0.04, e], 0.34 * thin ** 0.5, 0.25 * thin ** 0.5, None)
            body += limb([e, e.lerp(w, 0.85)], 0.25 * thin ** 0.5, 0.2 * thin ** 0.5, None)
        else:
            body += limb([a, a.lerp(e, 0.55)], 0.33 * thin, 0.3 * thin, None)
            limb([a.lerp(e, 0.4), e, w], 0.21 * thin, 0.14 * thin, sk)
        hand(w, w - e, skin, 1.05, fists[i])
    remesh(body, sm, 0.06, 5)
    pp = [ball(hip, (0.74 * thin + belly * 0.4, 0.55 * thin + belly * 0.35, 0.5), None, sub=4)]
    for i, q in enumerate((-1, 1)):
        k, f = Vector(legs[i][0]), Vector(legs[i][1])
        a = hip + Vector((q * 0.38 * thin, 0, -0.1))
        if skirt:
            limb([k, f + Vector((0, 0, 0.2))], 0.22, 0.15, sk)
        else:
            pp += limb([a, k], 0.38 * thin ** 0.5, 0.29 * thin ** 0.5, None) + limb([k, f + Vector((0, 0, 0.25))], 0.29 * thin ** 0.5, 0.25 * thin ** 0.5, None)
        d = f - k
        toe = Vector((d.x * 0.15, -0.35, 0)) if d.z < -0.4 else d.normalized() * 0.12 + Vector((0, -0.1, 0.3))
        remesh([ball(f, (0.25, 0.3, 0.22), None, sub=3), ball(f + toe, (0.25, 0.34, 0.17), None, sub=3)], sh, 0.05, 3)
    if skirt:
        for o in pp:
            bpy.data.objects.remove(o)
        lathe([(0.72, hips + 0.45), (0.95, hips), (1.35, hips * 0.62), (1.6, hips * 0.36), (1.52, hips * 0.34), (0.6, hips * 0.5)], paint(skirt), lump=0.12, freq=1.6)
    else:
        remesh(pp, pm, 0.06, 4)
    if apron:
        am = mat(apron, rough=0.85, bump=0.4, bscale=16)
        sheet(lambda u, v: ((u - 0.5) * (1.5 + v * 0.7), -0.66 - belly * 1.25 * math.sin(math.pi * min(1, 0.35 + v * 0.65)) - v * 0.62 - 0.08 * math.sin(u * 14) * v + (u - 0.5) ** 2 * 1.3, hips + 0.7 - v * 2.2), am, 30, 20, thick=0.05)
    if vest:
        vm = paint(vest)
        for q in (-1, 1):
            sheet(lambda u, v: (lx * (1 - v) + q * (0.18 + 0.2 * v + u * (0.72 * thin + belly * 0.55 * v)), ly * (1 - v) - (0.6 + belly * 1.25 * math.sin(math.pi * v * 0.75)) * math.cos(u * 1.35) - 0.03, chest + 0.35 - v * (chest - hips + 0.25)), vm, 14, 20, thick=0.07)
    neck = ch + Vector((0, 0, 0.6))
    ball(neck, (0.3 * thin ** 0.5, 0.3 * thin ** 0.5, 0.42), sk, sub=3)
    tilt = face.pop("tilt", (0, 0, 0))
    hs = face.pop("hs", 1.0)
    head(ch + Vector((0, -0.08, 0.6 + 0.88 * hs)), tilt, hs, skin=skin, **face)
    bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - before:
        o.matrix_world = M @ o.matrix_world


# ------------------------------------------------------------------ render
def render(path, w=540, h=720, samples=96, exposure=0.0, look="AgX - Medium High Contrast"):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    c = s.cycles
    c.device, c.samples, c.use_adaptive_sampling, c.adaptive_threshold = "CPU", samples, True, 0.03
    c.use_denoising = True
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.volume_bounces = 8, 3, 3, 8, 1
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 6
    s.render.resolution_x, s.render.resolution_y = w, h
    s.view_settings.view_transform = VIEW.get("t", "AgX")
    try:
        s.view_settings.look = look
    except TypeError:
        pass
    s.view_settings.exposure = exposure
    s.render.image_settings.file_format = "PNG"
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
