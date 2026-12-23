"""
Magliette stampate, jeans e scarpe da ginnastica: un solo modello di maglietta, vestito con le stampe di stampe/magliette/.

  blender -b -t 2 --factory-startup -P magliette.py -- <cartella-uscita> <cartella-anteprime|-> [vestito …]

La maglietta è divisa in pannelli come quella vera (davanti, dietro, due maniche): ogni pannello è steso in piano a misura
reale (metri), così la stampa non si stira e non si specchia; le cuciture cadono dove cadono davvero.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vestiti  # noqa: E402
from vestiti import *  # noqa: E402,F403

PRINTS = os.path.join(HERE, "stampe", "magliette")
HEM, END, BAND = 0.862, 0.336, 0.019  # orlo in basso (z), fine manica (|x|), altezza degli orli
O = Vector((0, 0.030, 1.27))  # centro da cui si guarda lo scollo
ARM = Vector((0, 0.0365, 1.2835))


# ---------------------------------------------------------------- attrezzi


def split_field(bm, f):
    """Come cut_field ma senza togliere nulla: incide una linea di vertici lungo f(co) = 0."""
    val = {v: f(v.co) for v in bm.verts}
    for v in val:
        if abs(val[v]) < 1.5e-4:
            val[v] = 0.0
    for e in [e for e in bm.edges if val[e.verts[0]] * val[e.verts[1]] < 0]:
        a, b = e.verts
        _, nv = bmesh.utils.edge_split(e, a, val[a] / (val[a] - val[b]))
        val[nv] = 0.0
    bmesh.ops.connect_verts(bm, verts=[v for v in bm.verts if val.get(v) == 0.0])
    bmesh.ops.triangulate(bm, faces=[x for x in bm.faces if len(x.verts) > 3])


def tree_of(o):
    return surface(o).tree


def cast(tree, origin, direction, lift=0.0):
    p, n, _, _ = tree.ray_cast(Vector(origin), Vector(direction).normalized())
    if p is None:
        p, n, _, _ = tree.find_nearest(Vector(origin) + Vector(direction).normalized() * 0.1)
    return p + n * lift, n


def strip(tree, pts, half, lift=0.0, n=24, thick=0.0014, aim=(0, 1, 0), fine=False):
    """Striscia di stoffa o cucitura appoggiata su una superficie; `pts` punti nello spazio, `aim` verso cui si proietta."""
    c, aim = catmull(pts, n), Vector(aim).normalized()
    rows = []
    for i, p in enumerate(c):
        d = c[min(n, i + 1)] - c[max(0, i - 1)]
        s = d.cross(aim).normalized()
        rows.append([cast(tree, p + s * half * k - aim * 0.3, aim, lift + l)[0] for k, l in (((-1, -0.0004), (0, thick), (1, -0.0004)) if fine else ((-1, -0.0004), (-0.8, thick), (0, thick * 1.1), (0.8, thick), (1, -0.0004)))])
    return grid(rows)


# ---------------------------------------------------------------- maglietta


def armhole(c):
    """> 0 sulla manica: giromanica inclinato, chiuso sotto l'ascella."""
    return min(abs(c.x) - (0.163 + 0.17 * (c.z - 1.205)), (c.z - 1.203) * 0.9)


def neck_el(a, inner=False):
    """Alzata (radianti) del bordo del collo visto da O; a = 0 davanti, pi dietro."""
    t = (1 - math.cos(a)) / 2
    tab = [(0, 33), (0.19, 41), (0.5, 54), (0.83, 60), (1, 61)] if inner else [(0, 19.5), (0.19, 29), (0.5, 43), (0.83, 49), (1, 50)]
    return math.radians(sum(lerp_table(tab, min(1, max(0, t + d)), soft=False) for d in (-0.08, -0.04, 0, 0.04, 0.08)) / 5)


def folds(c, n):
    """Pieghe morbide: a ventaglio dall'ascella, un paio in vita, qualcuna sulla manica."""
    x, s = abs(c.x), 1 if c.x > 0 else -1
    torso = smoothstep(0.215, 0.16, x)
    dx, dz = 0.150 - x, 1.205 - c.z
    r, fi = math.hypot(dx, dz), math.atan2(dz, dx)
    fan = math.sin(fi * 7.5 + 0.6 * s + (1.1 if c.y > 0.03 else 0)) * math.exp(-(((r - 0.055) / 0.045) ** 2)) * 0.0030 * smoothstep(-0.6, 0.0, fi)
    k = noise.noise(Vector((c.x * 7 + 3 * s, c.y * 9, c.z * 15 + c.x * 9 * s)))
    waist = k * 0.0050 * math.exp(-(((c.z - 0.955) / 0.065) ** 2))
    return (fan * smoothstep(0.35, 0.75, abs(n.y)) + waist) * torso


def shirt_mesh(body, loose=0.0):
    bm = mannequin(body, 0.0075, 14, 0.80, 1.41)

    def shape(c):
        """Posa di ogni punto: busto un po' staccato dal corpo, manica a campana dritta."""
        x = abs(c.x)
        return 0.0085 + loose + 0.0045 * smoothstep(1.02, 0.87, c.z) * smoothstep(0.2, 0.15, x)

    inflate(bm, lambda v: shape(v.co))
    for v in bm.verts:
        x = abs(v.co.x)
        w = smoothstep(0.20, 0.265, x)
        if w > 0:
            s = 1 if v.co.x > 0 else -1
            d = Vector((0, v.co.y - ARM.y, v.co.z - ARM.z))
            a = math.atan2(d.z, d.y)
            R = 0.0585 - 0.0035 * smoothstep(0.24, END, x) + loose * 1.4
            R += 0.0022 * math.sin(3 * a + x * 42 + s) * smoothstep(0.34, 0.27, x) + 0.0012 * math.sin(2 * a - 0.7 * s)
            q = Vector((v.co.x, ARM.y + math.cos(a) * R * 1.02, ARM.z + math.sin(a) * R))
            v.co = v.co.lerp(q, w)
    for _ in range(5):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if v.co.z < 1.36], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    move = {v: v.co + v.normal * folds(v.co, v.normal) for v in bm.verts}
    for v, c in move.items():
        v.co = c
    return bm


def in_neck(c, k=0.35):
    """> 0 fuori dallo scollo (si tiene)."""
    d = c - O
    a = math.atan2(d.x, -d.y)
    if c.z < 1.285:
        return 1.0
    e = math.atan2(d.z, math.hypot(d.x, d.y))
    return (neck_el(a) * (1 - k) + neck_el(a, True) * k - e) * 0.1


def rim(bm):
    """Spessore delle aperture: il bordo gira dentro e si chiude verso il braccio o i fianchi."""
    def inside(c, step):
        if abs(c.x) > 0.25:
            s = 1 if c.x > 0 else -1
            d = Vector((0, c.y - ARM.y, c.z - ARM.z))
            r, u = d.length, d.normalized()
            if step == 0:
                return c + Vector((s * 0.0009, 0, 0)) - u * 0.0014
            if step == 1:
                return c - Vector((s * 0.0012, 0, 0)) - u * 0.0018
            return Vector((s * (abs(c.x) - 0.035), ARM.y, ARM.z)) + u * min(r - 0.004, 0.0355)
        u = Vector((c.x / 0.14**2, (c.y - 0.022) / 0.09**2, 0)).normalized()
        if step == 0:
            return c + Vector((0, 0, -0.0009)) - u * 0.0014
        if step == 1:
            return c + Vector((0, 0, 0.0012)) - u * 0.0018
        return c + Vector((0, 0, 0.028)) - u * 0.0050

    edge = [e for e in bm.edges if e.is_boundary and all(v.co.z < 1.0 or abs(v.co.x) > 0.25 for v in e.verts)]
    for step in range(3):
        g = bmesh.ops.extrude_edge_only(bm, edges=edge)["geom"]
        for v in [v for v in g if isinstance(v, bmesh.types.BMVert)]:
            v.co = inside(v.co, step)
        edge = [e for e in g if isinstance(e, bmesh.types.BMEdge) and e.is_boundary]


SEAMS = (armhole, lambda c: abs(c.x) - (END - BAND), lambda c: (HEM + BAND) - c.z)


def seam_shade(c):
    """Cuciture un filo più scure (moltiplica la stampa)."""
    v = 1.0
    for f in SEAMS:
        v = min(v, 0.68 + 0.32 * smoothstep(0.0002, 0.0012, abs(f(c))))
    return v


def shirt(body, extra=(), loose=0.0, tris=2900, opening=lambda c: 1.0):
    """La maglietta pronta: maglia incisa lungo cuciture e fianchi, con le UV dei pannelli in metri."""
    bm = shirt_mesh(body, loose)
    cut_field(bm, lambda v: min(in_neck(v.co), END - abs(v.co.x), v.co.z - HEM, opening(v.co)))
    o = thin(add("maglietta", bm, material("cotone", 0.92)), tris)
    whole = tree_of(o)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for f in SEAMS:
        for d in (-0.0013, 0.0, 0.0013):
            split_field(bm, lambda c: f(c) + d)
    split_field(bm, lambda c: c.y - 0.034)
    bmesh.ops.dissolve_degenerate(bm, dist=2.5e-4, edges=bm.edges)
    for f in extra:
        split_field(bm, f)
    bm.normal_update()
    put, dark = {}, bm.verts.layers.float.new("cucitura")
    for v in bm.verts:
        depth = 0.0
        for i, f in enumerate(SEAMS):
            q = f(v.co)
            depth += (0.0007 * smoothstep(0, 0.0013, q) if i else 0) - 0.0011 * max(0, 1 - abs(q) / 0.0013)
        v[dark] = seam_shade(v.co)
        put[v] = v.co + v.normal * depth
    for v, c in put.items():
        v.co = c
    panel = bm.faces.layers.int.new("pannello")
    for f in bm.faces:
        c = f.calc_center_median()
        f[panel] = (2 if c.x < 0 else 3) if armhole(c) > 0 else (0 if c.y < 0.034 else 1)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            a, b = (f[panel] for f in e.link_faces)
            under = a == b and a >= 2 and all(abs(v.co.y - 0.034) < 2e-4 for v in e.verts) and e.verts[0].co.z < 1.27
            e.seam = a != b or under
    old = set(bm.faces)
    rim(bm)
    # Il bordo interno prende il pannello del vicino e una striscia vicina all'orlo.
    for f in [f for f in bm.faces if f not in old]:
        c = f.calc_center_median()
        f[panel] = 10 + ((2 if c.x < 0 else 3) if abs(c.x) > 0.25 else 0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    for p in o.data.polygons:
        p.use_smooth = True
    unfold(o)
    apply(o, ("WEIGHTED_NORMAL", {"mode": "FACE_AREA", "weight": 60}))
    return o, whole


STRAIGHT = {"on": False}  # vero: sul busto V = quota esatta (righe orizzontali)


def unfold(o):
    """Stende i pannelli senza stirarli e li riporta a misura: U, V in metri (V = z sul busto, -|x| sulle maniche)."""
    me = o.data
    me.uv_layers.new(name="UVMap")
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", margin=0.01, correct_aspect=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = me.uv_layers.active.data
    pan = me.attributes["pannello"].data
    loops = {}
    for p in me.polygons:
        loops.setdefault(pan[p.index].value, []).extend(p.loop_indices)
    for k, ls in loops.items():
        A = np.array([uv[l].uv[:] for l in ls])
        C = np.array([me.vertices[me.loops[l].vertex_index].co[:] for l in ls])
        x, y, z = C.T
        s = np.where(x > 0, 1.0, -1.0)
        if k in (0, 1, 10):
            B = np.stack([x if k != 1 else -x, z], 1)
            w = (np.abs(x) < 0.085) & (z < 1.28) & (z > 1.0)
        else:
            fi = np.arctan2(z - ARM.z, -(y - ARM.y))
            fi = np.where(fi < -math.pi / 2, fi + 2 * math.pi, fi) - math.pi / 2
            B = np.stack([s * fi * 0.057, -np.abs(x)], 1)
            w = np.abs(fi) < 1.8
        if k in (2, 3):
            # Manica: cilindro steso; le facce a cavallo della cucitura di sotto restano intere.
            for i in range(0, len(ls), 3):
                f3 = fi[i : i + 3]
                if f3.max() - f3.min() > math.pi:
                    f3[f3 < 0] += 2 * math.pi
            B = np.stack([s * fi * 0.057, -np.abs(x)], 1)
        elif k < 10 and STRAIGHT["on"]:
            pass
        elif k < 10:
            # Somiglianza (scala, rotazione, eventuale specchio) che porta lo steso sul bersaglio.
            a0, b0 = A[w].mean(0), B[w].mean(0)
            U, S, Vt = np.linalg.svd((A[w] - a0).T @ (B[w] - b0))
            sc = S.sum() / ((A[w] - a0) ** 2).sum()
            B = (A - a0) @ (U @ Vt) * sc + b0
        elif k == 10:
            B = np.stack([np.where(y < 0.034, x, -x), np.full(len(x), HEM + 0.004)], 1)
        else:
            B = np.stack([B[:, 0], np.full(len(x), -END + 0.004)], 1)
        for l, q in zip(ls, B):
            uv[l].uv = q
    return o


def crew(whole, mat, rib=0.00055, n=90, lift=0.0, twotone=0.9):
    """Colletto a coste: segue la pelle della maglietta, con le coste vere. UV: u = giro in metri, v = altezza 0..1."""
    prof = [(0.0, -0.0008), (0.015, 0.0020), (0.09, 0.0033), (0.5, 0.0040), (0.86, 0.0037), (0.965, 0.0024), (1.0, 0.0002), (0.955, -0.0026), (0.55, -0.0040)]
    pts = [[], []]
    for j in range(n):
        a = 2 * math.pi * j / n
        for k in (0, 1):
            e = neck_el(a, k == 1)
            d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
            pts[k].append(cast(whole_neck(whole), O, d))
    line = []
    for k in (0, 1):
        q = [p for p, _ in pts[k]]
        m = [m for _, m in pts[k]]
        for _ in range(6):
            q = [(q[i - 1] + q[i] * 2 + q[(i + 1) % n]) / 4 for i in range(n)]
            m = [(m[i - 1] + m[i] * 2 + m[(i + 1) % n]).normalized() for i in range(n)]
        line.append((q, m))
    rows = []
    for t, l in prof:
        row = []
        for j in range(n):
            up = (line[0][1][j] + line[1][1][j]).normalized()
            p = line[0][0][j].lerp(line[1][0][j], t)
            r = rib * (1 if j % 2 else -1) if 0.05 < t and l > 0 else 0
            row.append(p + up * (l + lift + r))
        rows.append(row)
    bm = grid(rows, close_u=True)
    uv = bm.loops.layers.uv.new("UVMap")
    for i, f in enumerate(bm.faces):
        r, j = divmod(i, n)
        for l in f.loops:
            vi = l.vert.index if l.vert.index >= 0 else 0
        for l, (dr, dj) in zip(f.loops, ((0, 0), (0, 1), (1, 1), (1, 0))):
            l[uv].uv = ((j + dj) / n * 0.5 - 0.25, prof[r + dr][0])
    o = add("colletto", bm, mat)
    dark = [twotone if j % 2 == 0 else 1.0 for j in range(n)]
    shade = [dark[i % n] * (0.72 if i // n == 0 else 1) for i in range(n * len(prof))]
    return o, shade, line[1]


def chest_skin(body, line, tree=None):
    """Pelle che dal collo scende sotto il colletto: chiude lo scollo (stessa tinta che run_vestiti dà al collo)."""
    low = next(o for o in bpy.data.objects if o.type == "MESH" and o is not body and any(m.type == "ARMATURE" and m.object and m.object.name == ARM_NAME["t"] for m in o.modifiers))
    mw, uv = low.matrix_world, low.data.uv_layers.active.data
    top = max((p for p in low.data.polygons if abs((mw @ p.center).x) < 0.1), key=lambda p: (mw @ p.center).z)
    tone = uv[max(top.loop_indices, key=lambda l: (mw @ low.data.vertices[low.data.loops[l].vertex_index].co).z)].uv.copy()
    q, m = line
    rows, n = [], len(q)
    for t in (0.0, 0.25, 0.5, 0.75, 1.0):
        row = []
        for j in range(0, n, 3):
            a = math.atan2(q[j].x, -(q[j].y - NECK.y))
            end = q[j] - m[j] * 0.0075 - Vector((math.sin(a), -math.cos(a), 0)) * 0.002
            z = end.z + (max(0.030, 1.345 - end.z) if tree else 0.030) * (1 - t) ** 1.6
            neck = lerp_table([(1.32, 0.060), (1.36, 0.054), (1.415, 0.052)], z, soft=False)
            r = neck - 0.0025 + 0.0046 * min(1, t * 4) + max(0, math.hypot(end.x, end.y - NECK.y) - neck) * t ** (1.3 if tree else 2.2)
            if tree:  # scollo profondo: mai fuori dalla stoffa
                hit = tree.ray_cast(Vector((0, NECK.y, z)), Vector((math.sin(a), -math.cos(a), 0)))[0]
                r = min(r, (hit - Vector((0, NECK.y, z))).length - 0.006) if hit else r
            row.append(Vector((math.sin(a) * r, NECK.y - math.cos(a) * r, z)))
        rows.append(row)
    bm = grid(rows, close_u=True)
    l_ = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            l[l_].uv = tone
    return paint(add("petto", bm, low.data.materials[0]), "#ffffff")


NECK_TREE, ARM_NAME = {}, {}


def whole_neck(tree):
    return NECK_TREE.get("t", tree)


def white(o, shade=None):
    """Base bianca (la tinta è nella stampa) con cuciture più scure."""
    if shade:
        it = iter(shade)
        return paint(o, lambda c, n: (next(it),) * 3)
    at = o.data.attributes.get("cucitura")
    it = iter([d.value for d in at.data])
    return paint(o, lambda c, n: (next(it),) * 3)


def uv_map(o, fn):
    """Riscrive le UV faccia per faccia: fn(pannello, centro, [(U, V)…]) -> [(u, v)…]."""
    me = o.data
    uv = me.uv_layers.active.data
    pan = me.attributes.get("pannello")
    for p in me.polygons:
        k = pan.data[p.index].value if pan else -1
        for l, q in zip(p.loop_indices, fn(k, p.center, [tuple(uv[l].uv) for l in p.loop_indices])):
            uv[l].uv = q


# ---------------------------------------------------------------- jeans e scarpe


def leg_x(z):
    return lerp_table([(0.10, 0.094), (0.49, 0.085), (0.85, 0.060)], z, soft=False)


def ring_hem(tree, s, z, tall, thick):
    """Fondo della gamba (orlo o risvolto): anello liscio con il suo spessore, attorno alla caviglia."""
    n, r = 26, []
    c = Vector((s * 0.093, 0.054, 0))
    for j in range(n):
        a = 2 * math.pi * j / n
        d = Vector((math.cos(a), math.sin(a), 0))
        hits = [tree.ray_cast(c + Vector((0, 0, q)), d)[0] for q in (z + tall, z + tall + 0.012)]
        r.append(max((h - c).xy.length for h in hits if h))
    for _ in range(2):
        r = [(r[i - 1] + 2 * r[i] + r[(i + 1) % n]) / 4 for i in range(n)]
    prof = [(tall, -0.002), (tall + 0.0004, thick * 0.6), (tall - 0.003, thick), (tall * 0.5, thick * 1.12), (0.003, thick), (0.0, thick * 0.45), (0.0008, -0.0018), (0.022, -0.0075)]
    return grid([[c + Vector((math.cos(a) * (r[j] + d), math.sin(a) * (r[j] + d), z + h)) for j, a in enumerate(2 * math.pi * j / n for j in range(n))] for h, d in prof], close_u=True)


def trousers(body, base="#3f659b", kind="jeans", thread="#d59a4a", fade=0.75):
    """Pantaloni: `jeans` (cuciture a contrasto, tasche applicate, risvolto) o `chino` (tinta unita, tasche a filetto)."""
    denim, cotton = material("denim", 0.95), material("filo", 0.8)
    b = Vector(srgb(base))
    light, dark = b * 0.6 + Vector((0.32, 0.34, 0.37)) * (0.4 + b.length * 0.35), b * 0.72
    roll = kind == "jeans"
    bm = mannequin(body, 0.0085, 8, 0.05, 0.95)

    def d(v):
        c = v.co
        k = noise.noise(Vector((c.x * 8, c.y * 8, c.z * 30)))
        ankle, knee, hip = math.exp(-(((c.z - 0.175) / 0.045) ** 2)), math.exp(-(((c.z - 0.47) / 0.05) ** 2)), math.exp(-(((c.z - 0.70) / 0.04) ** 2))
        return 0.0058 + 0.004 * smoothstep(0.3, 0.12, c.z) + k * (0.0045 * ankle + 0.003 * knee + 0.003 * hip)

    inflate(bm, d)
    cut_field(bm, lambda v: min(0.915 - v.co.z, v.co.z - (0.112 if roll else 0.105)))
    o = thin(add("pantaloni", bm, denim), 2700)

    def tint(c, n):
        x, y, z = c.x, -c.z, c.y
        f = smoothstep(0.02, -0.03, y) * (0.55 * math.exp(-(((z - 0.66) / 0.13) ** 2)) + 0.5 * math.exp(-(((z - 0.45) / 0.07) ** 2))) * math.exp(-(((abs(x) - leg_x(z)) / 0.035) ** 2))
        grain = 0.05 * noise.noise(Vector((x * 60, y * 60, z * 25)))
        return tuple(b.lerp(light, max(0, f * fade + grain))) if roll else tuple(b * (1 + grain))

    paint(o, tint)
    t = tree_of(o)
    hems = merge(*[ring_hem(t, s, 0.094, 0.034 if roll else 0.016, 0.0044 if roll else 0.0028) for s in (-1, 1)])
    hem_o = paint(add("fondi", hems, denim), tuple_hex(b * 1.28 + Vector((0.012,) * 3) if roll else b * 0.97))
    seams, gold, patches = [], [], []
    for s in (-1, 1):
        # Cucitura esterna, tasca davanti, tasca dietro.
        seams.append(strip(t, [(s * leg_x(z), 0.050, z) for z in (0.86, 0.70, 0.50, 0.30, 0.135)], 0.0030, -0.0003, 26, 0.0014, (s, 0, 0)))
        for k in (0, 0.0045) if roll else ():
            gold.append(strip(t, [(s * (0.052 + k * 0.6), 0, 0.872), (s * (0.070 + k * 0.4), 0, 0.838 - k), (s * (0.102), 0, 0.818 - k * 1.3)], 0.0007, 0.0004, 10, 0.0010, (0, 1, 0), True))
        if not roll:
            seams.append(strip(t, [(s * 0.074, 0, 0.874), (s * 0.088, 0, 0.835), (s * 0.104, 0, 0.790)], 0.0032, 0, 10, 0.0014))
            seams.append(strip(t, [(s * (0.066 + u * 0.032), 0, 0.822) for u in (-1, 0, 1)], 0.0048, 0, 8, 0.0016, (0, -1, 0)))
            continue
        rows = []
        for i in range(7):
            v = i / 6
            row = []
            for j in range(9):
                u = j / 4 - 1
                w = 0.036 - 0.004 * v
                z = 0.838 - v * (0.074 + 0.012 * (1 - abs(u)))
                edge_ = max(abs(u), abs(v * 2 - 1))
                row.append(cast(t, (s * 0.066 + u * w, 0.4, z), (0, -1, 0), 0.0022 if edge_ < 0.99 else -0.0006)[0])
            rows.append(row)
        patches.append(grid(rows))
        for k in (0.0, 0.0042):
            q = [(s * 0.066 + u * (0.0325 - k), 0, z + k * 0.8) for u, z in ((-1, 0.832), (-0.9, 0.768), (0, 0.757), (0.9, 0.768), (1, 0.832))]
            gold.append(strip(t, q, 0.0007, 0.0024, 18, 0.0010, (0, -1, 0), True))
    # Patta: cucitura a J.
    for k in (0, 0.0045) if roll else (0,):
        gold.append(strip(t, [(0.022 - k, 0, 0.872), (0.022 - k, 0, 0.80), (0.017 - k, 0, 0.772 + k * 0.4), (0.002, 0, 0.757 + k)], 0.0007, 0.0004, 16, 0.0010, (0, 1, 0), True))
    seams.append(strip(t, [(0, 0, 0.872), (0.001, 0, 0.80), (0, 0, 0.725)], 0.0028, 0, 12, 0.0012))
    seams.append(strip(t, [(0, 0, 0.872), (0, 0, 0.80), (0, 0, 0.725)], 0.0028, 0, 12, 0.0012, (0, -1, 0)))
    out = [o, hem_o, paint(add("cuciture", merge(*seams), denim), tuple_hex(dark))]
    out.append(paint(add("impunture", merge(*gold), cotton), thread if roll else tuple_hex(b * 0.6)))
    if patches:
        out.append(paint(add("tasche", merge(*patches), denim), tuple_hex(b * 1.12)))
    return out


def tuple_hex(v):
    """Colore lineare fisso per paint()."""
    c = tuple(min(1, k) for k in v)
    return lambda co, n: c


def sneakers(body, upper="#f4f3f2", heel="#c9ced8", toe=None, sole="#efedea", lace="#ffffff"):
    """Scarpe da ginnastica: tomaia, punta, tallone, suola e lacci, ognuno col suo colore."""
    leather, rubber = material("pelle_scarpa", 0.6), material("gomma", 0.7)
    bm = mannequin(body, 0.0058, 4, -0.02, 0.112)
    inflate(bm, lambda v: 0.0012)
    o = thin(add("scarpe", bm, leather), 1500)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    SOLE = 0.024
    for e in (-0.0014, 0, 0.0014):
        split_field(bm, lambda c: c.z - SOLE - e)
    f_heel, f_toe = lambda c: min(c.y - 0.078, c.z - SOLE), lambda c: min(-0.046 - c.y, c.z - SOLE)
    for f in (f_heel, f_toe) if toe else (f_heel,):
        for e in (0, 0.0008):
            split_field(bm, lambda c: f(c) - e)
    bmesh.ops.dissolve_degenerate(bm, dist=2e-4, edges=bm.edges)
    bm.normal_update()
    put = {}
    for v in bm.verts:
        n = Vector((v.normal.x, v.normal.y, 0))
        put[v] = v.co + (n * 0.0042 if v.co.z < SOLE - 0.001 else (-n * 0.001 if v.co.z < SOLE + 0.0008 else Vector()))
    for v, c in put.items():
        v.co = c
    bm.to_mesh(o.data)
    bm.free()
    for p in o.data.polygons:
        p.use_smooth = True
    W, S, A, T = srgb(upper), srgb(sole), srgb(heel), srgb(toe or upper)

    def tint(c, n):
        co = Vector((c.x, -c.z, c.y))
        if c.y < SOLE - 0.0009:
            return S
        if c.y < SOLE + 0.0009:
            return tuple(v * 0.6 for v in S)
        return A if f_heel(co) > 5e-4 else (T if f_toe(co) > 5e-4 else W)

    paint(o, tint)
    apply(o, ("WEIGHTED_NORMAL", {"mode": "FACE_AREA", "weight": 60}))
    t = tree_of(o)
    laces, trims = [], []
    for s in (-1, 1):
        ax = lambda y: s * lerp_table([(-0.10, 0.108), (0.02, 0.096), (0.10, 0.090)], y, soft=False)
        # Mascherina in punta e mostrina sotto i lacci.
        if not toe:
            trims.append(strip(t, [(ax(-0.05) + k * 0.036, -0.045, 0.2) for k in (-1, -0.6, 0, 0.6, 1)], 0.0011, 0.0002, 18, 0.0010, (0, 0, -1), True))
        for k in (-1, 1):
            trims.append(strip(t, [(ax(y) + k * w, y, 0.2) for y, w in ((-0.044, 0.010), (-0.020, 0.0150), (0.004, 0.0175))], 0.0011, 0.0002, 10, 0.0010, (0, 0, -1), True))
        for i, y in enumerate((-0.040, -0.030, -0.020, -0.010, 0.000)):
            w = 0.0125 + 0.0016 * i
            p = [cast(t, (ax(y) + k * w, y + (0.004 if k * (-1) ** i > 0 else -0.002) * abs(k), 0.3), (0, 0, -1), 0.0022 * (1 - 0.8 * k * k) + 0.0002)[0] for k in (-1, -0.5, 0, 0.5, 1)]
            laces.append(tube(p, 0.0026, 6, 5, 0.6))
    return [o, paint(add("lacci", merge(*laces), rubber), lace), paint(add("profili", merge(*trims), leather), tuple_hex(Vector(W) * 0.62))]


# ---------------------------------------------------------------- vestiti


def print_material(name):
    mat = image_material("stampa_" + name, os.path.join(PRINTS, f"stampa_{name}.png"), 0.92)
    next(n for n in mat.node_tree.nodes if n.type == "TEX_IMAGE").extension = "EXTEND"
    return mat


def neck_tree(body, loose, mat):
    """Superficie intera (col collo) per appoggiare il colletto."""
    f = add("intera", shirt_mesh(body, loose), mat)
    NECK_TREE["t"] = tree_of(f)
    bpy.data.objects.remove(f)
    return NECK_TREE["t"]


def dress(body, arm, name, mapping, legs, shoes, loose=0.0, collar_uv=None, rib=0.00055, twotone=0.9, back=None, straight=False, trim=None):
    """Maglietta con la stampa `name` (e `back` per dietro e maniche, se diversa) + pantaloni + scarpe."""
    mat = print_material(name)
    STRAIGHT["on"] = straight
    neck_tree(body, loose, mat)
    o, whole = shirt(body, loose=loose)
    o.data.materials[0] = mat
    if back:
        o.data.materials.append(print_material(back))
        pan = o.data.attributes["pannello"].data
        for p in o.data.polygons:
            p.material_index = 0 if pan[p.index].value == 0 else 1
    uv_map(o, mapping)
    if trim:  # orli e colletto con la loro passamaneria
        trim = print_material(trim)
        next(n for n in trim.node_tree.nodes if n.type == "TEX_IMAGE").extension = "REPEAT"
        o.data.materials.append(trim)
        uv = o.data.uv_layers.active.data
        for p in o.data.polygons:
            c = p.center
            arm_ = abs(c.x) > END - BAND
            if arm_ or c.z < HEM + BAND:
                p.material_index = len(o.data.materials) - 1
                q = [o.data.vertices[i].co for i in p.vertices]
                a = [math.atan2(k.z - ARM.z, k.y - ARM.y) if arm_ else math.atan2(k.x, -(k.y - 0.03)) for k in q]
                a = [k + 2 * math.pi if max(a) - k > math.pi else k for k in a]
                for l, k, b in zip(p.loop_indices, q, a):
                    v = (END - abs(k.x)) / BAND if arm_ else (k.z - HEM) / BAND
                    uv[l].uv = (b / (2 * math.pi) * (7 if arm_ else 16), min(0.98, max(0.02, v)))
    white(o)
    c, shade, edge = crew(whole, trim or mat, rib, twotone=twotone)
    uv_map(c, lambda k, ce, q: [collar_uv(*p) for p in q] if collar_uv else [PLAIN] * len(q))
    white(c, shade)
    ARM_NAME["t"] = arm.name
    objs = [o, c, chest_skin(body, edge), *trousers(body, **legs), *sneakers(body, **shoes)]
    for x in objs:
        if x is c:
            weights(x, body, arm, lambda q: {"Spine": 1 - 0.35 * smoothstep(1.33, 1.39, q.z), "neck": 0.35 * smoothstep(1.33, 1.39, q.z) + 1e-4})
        else:
            weights(x, body, arm)
    return objs


def rainbow_map(k, c, q):
    """Righe: sul busto alla quota esatta, sulle maniche ad anelli (orizzontali quando il braccio scende)."""
    return [(0.5, ((v if k in (0, 1, 10) else 1.197 - (-v - 0.1975) * 1.883) - LOW) / TILE) for u, v in q]


def pattern_collar(u, v):
    return 0.5 + u / TILE, 0.055 + v * 0.034


PLAIN = (0.02, 0.02)
LOGO, TOPZ = 0.366, 1.3075  # lato del riquadro del logo (m) e quota del suo bordo alto


def logo_map(size=LOGO, top=TOPZ, x0=0.0):
    def m(k, c, q):
        if k != 0:
            return [PLAIN] * len(q)
        return [(min(0.99, max(0.01, 0.5 + (u - x0) / size)), min(0.99, max(0.01, 1 + (v - top) / size))) for u, v in q]
    return m


TILE, LOW = 0.56, 0.835  # lato (m) dell'immagine a tutto campo e quota del suo bordo basso


def allover_map(k, c, q):
    """Fantasia a tutto campo: ogni pannello prende la sua zona dell'immagine, in misura reale e mai specchiata."""
    out = []
    for u, v in q:
        if k in (0, 1, 10):
            p = (0.5 + u / TILE, (v - LOW) / TILE)
        else:
            p = (0.5 + u / TILE, (0.42 if k % 10 == 2 else 0.62) + (v + 0.336) / TILE)
        out.append(p)
    return out


def tee(name, legs, shoes, mapping=None, **kw):
    def f(body, arm):
        return dress(body, arm, name, mapping or logo_map(), legs, shoes, **kw)
    f.__name__ = "outfit_" + name
    f.skin_from = 0.300
    return f


def jeans(base, thread="#d59a4a", fade=0.75):
    return dict(base=base, kind="jeans", thread=thread, fade=fade)


def chino(base):
    return dict(base=base, kind="chino")


# Lavaggi e tinte: un paio diverso per ogni maglietta.
DARK, MID, WASH, BLACK, SMOKE = jeans("#2a3f5f"), jeans("#3f659b"), jeans("#86a6c8", "#e0b070", 0.5), jeans("#26262b", "#5a5a62", 0.35), jeans("#6d7078", "#c9c9cc", 0.5)
BEIGE, OLIVE, GRAPHITE, STONE, SAND = chino("#c8b08a"), chino("#66693f"), chino("#45474f"), chino("#9b9ba0"), chino("#a98a5f")



# ---------------------------------------------------------------- polo da commesso


LOGO_BOX = (0.0968, 1.1896, 0.0488, 0.0274)  # scritta sul petto: centro x, z e mezze misure (m)


def trony_map(k, c, q):
    out = []
    x, z, w, h = LOGO_BOX
    if k == 0 and abs(c.x - x) < w and abs(c.z - z) < h:
        return [(min(637, max(3, 4 + 632 * (0.5 + (u - x) / (2 * w)))) / 1024, 1 - (644 + 352 * (0.5 - (v - z) / (2 * h))) / 1024) for u, v in q]
    for u, v in q:
        if k >= 10:
            out.append((0.33, 1 - 500 / 1024))
        elif k in (0, 1):
            out.append(((u + 0.225) / 0.45 * 700 / 1024, 1 - (1.42 - v) / 0.62 * 620 / 1024))
        else:
            out.append(((704 + min(319, max(1, (u + 0.205) / 0.41 * 320))) / 1024, 1 - min(399, max(0, (-0.14 - v) / 0.205 * 400)) / 1024))
    return out


def image_patch(rows, x0, y0, x1, y1):
    """Griglia con le UV su un riquadro (px) dell'immagine 1024."""
    bm = grid(rows)
    uv, m = bm.loops.layers.uv.new("UVMap"), len(rows[0])
    n = len(rows)
    for i, f in enumerate(bm.faces):
        r, j = divmod(i, m - 1)
        for l, (dr, dj) in zip(f.loops, ((0, 0), (0, 1), (1, 1), (1, 0))):
            l[uv].uv = ((x0 + (x1 - x0) * (j + dj) / (m - 1)) / 1024, 1 - (y0 + (y1 - y0) * (r + dr) / (n - 1)) / 1024)
    return bm


def slab(w, h, d, at, r, seg=4):
    """Lastrina con gli angoli tondi, in piedi davanti al petto."""
    pts = []
    for cx, cz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx * (w / 2 - r) + math.cos(a) * r, cz * (h / 2 - r) + math.sin(a) * r))
    e = 0.0007
    rows = [[Vector((at[0] + x * (1 - 2 * k / w), at[1] + y, at[2] + z * (1 - 2 * k / h))) for x, z in pts] for k, y in ((e, -d / 2), (0, -d / 2 + e), (0, d / 2 - e), (e, d / 2))]
    return cap(grid(rows, close_u=True), m=len(pts))


def outfit_trony(body, arm):
    """Polo blu con colletto, spalle e fianchi rossi, abbottonatura, cordino e tesserino."""
    name, navy, red = "trony", "#202c52", "#c9212f"
    mat, wool, silk, plastic, metal = print_material(name), material("piquet", 0.92), material("nastro", 0.6), material("plastica", 0.35), material("metallo", 0.35, 0.6)
    whole = neck_tree(body, 0.0, mat)
    STRAIGHT["on"] = False
    VZ = 1.243
    opening = lambda c: (abs(c.x) - 0.52 * (c.z - VZ)) if c.y < 0 and c.z > 1.15 else 1.0
    box = lambda c: max(abs(c.x - LOGO_BOX[0]) - LOGO_BOX[2], abs(c.z - LOGO_BOX[1]) - LOGO_BOX[3]) if c.y < 0.03 else 1.0
    o, _ = shirt(body, extra=(box,), opening=opening)
    o.data.materials[0] = mat
    uv_map(o, trony_map)
    white(o)

    # Pelle nello scollo a V.
    q, m = [], []
    for j in range(90):
        a = 2 * math.pi * j / 90
        d_ = math.degrees(min(a, 2 * math.pi - a))
        e = math.radians(lerp_table([(0, -20), (9, -14), (20, 12), (34, 34)], d_)) if d_ < 34 else neck_el(a, True)
        p, n_ = cast(whole, O, (math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        q.append(p)
        m.append(n_)
    ARM_NAME["t"] = arm.name
    skin = chest_skin(body, (q, m), whole)

    def lay(lines, lift, n=14):
        """Falda fra più linee (x, z) appoggiate sulla stoffa intera."""
        c = [catmull([(x, 0, z) for x, z in l], n) for l in lines]
        return grid([[cast(whole, (p.x, -0.4, p.z), (0, 1, 0), k)[0] for p, k in zip(col, lift)] for col in zip(*c)])

    # Interno rosso dello scollo a sinistra, abbottonatura blu a destra.
    inner = paint(add("paramontura", merge(
        lay([[(-0.036, 1.306), (-0.018, 1.268), (-0.006, 1.238), (-0.006, 1.192)], [(-0.024, 1.306), (-0.010, 1.268), (0.000, 1.240), (0.000, 1.192)], [(-0.014, 1.302), (-0.004, 1.266), (0.004, 1.240), (0.004, 1.192)]], (0.0010, 0.0008, -0.0022)),
    ), wool), red)
    flap = lay([[(0.023, 1.309), (0.005, 1.266), (-0.003, 1.243), (-0.003, 1.188)], [(0.0236, 1.309), (0.0056, 1.266), (-0.0024, 1.243), (-0.0024, 1.1874)], [(0.035, 1.308), (0.0175, 1.266), (0.009, 1.243), (0.009, 1.1874)], [(0.0455, 1.306), (0.0286, 1.266), (0.0204, 1.243), (0.0204, 1.1874)], [(0.046, 1.306), (0.029, 1.266), (0.021, 1.243), (0.021, 1.188)]], (-0.0010, 0.0024, 0.0026, 0.0022, -0.0004), 18)
    flap_o = paint(add("abbottonatura", flap, wool), navy)
    seams = merge(strip(whole, [(-0.0024, 0, 1.1895), (0.009, 0, 1.1892), (0.0206, 0, 1.1895)], 0.0006, 0.0020, 8, 0.0008, fine=True), strip(whole, [(0.0186, 0, 1.243), (0.0186, 0, 1.215), (0.0186, 0, 1.190)], 0.0005, 0.0020, 10, 0.0008, fine=True))
    seams_o = paint(add("impunture_polo", seams, wool), "#141c38")
    small = []
    for x, z in ((0.0088, 1.2365), (0.0088, 1.204)):
        p, n_ = cast(whole, (x, -0.4, z), (0, 1, 0), 0.0030)
        small.append(lathe([(0.0044, -0.001), (0.0049, 0.0006), (0.0049, 0.0016), (0.0041, 0.0024), (0.0034, 0.0015), (0, 0.0013)], (p.x, p.z, -p.y), (n_.x, n_.z, -n_.y), 14))
    buttons = paint(add("bottoni", merge(*small), plastic), "#10162c")

    # Colletto: metà davanti -> dietro (t 0..1), poi specchiata.
    fold = lambda x, z, l=0.005: cast(whole, (x, -0.4, z), (0, 1, 0), l)[0]
    mirror = lambda h: [Vector(p) for p in h] + [Vector((-p[0], p[1], p[2])) for p in h[-2::-1]]
    F = catmull(mirror([fold(0.0285, 1.303), (0.046, -0.026, 1.334), (0.0635, 0.020, 1.368), (0.047, 0.068, 1.392), (0, 0.0885, 1.398)]), 44)
    down = cast(whole, (0.092, 0.022, 1.6), (0, 0, -1), 0.0045)[0]
    edge = lambda x, y, z: cast(whole, O, Vector((x, y, z)) - O, 0.0048)[0]
    E = catmull(mirror([fold(0.076, 1.254), fold(0.092, 1.303), down, edge(0.066, 0.080, 1.362), edge(0, 0.110, 1.362)]), 44)
    rows = []
    n = len(F)
    for j in range(n):
        i = min(j, n - 1 - j) * 2
        f, e = F[j], E[j]
        c = Vector((0, NECK.y, f.z))
        out = (f - c).normalized()
        base = f - out * 0.0035 - Vector((0, 0, 0.007 + 0.019 * smoothstep(0, 0.6, i / (n - 1))))
        line = [base, f - out * 0.0028 - Vector((0, 0, 0.004)), f + Vector((0, 0, 0.0006)), f + out * 0.0030 - Vector((0, 0, 0.0012))]
        a0 = line[-1]
        for t in (0.2, 0.42, 0.64, 0.84, 1.0):
            p = a0.lerp(e, t) + (out + Vector((0, 0, 0.8))) * 0.0055 * math.sin(math.pi * min(1, t * 1.02))
            d = p - O
            hit = whole.ray_cast(O, d.normalized())[0]
            if hit and d.length < (hit - O).length + 0.0045:
                p = O + d.normalized() * ((hit - O).length + 0.0045)
            line.append(p)
        rows.append(line)
    collar = add("colletto", grid(rows), wool)
    apply(collar, ("SOLIDIFY", {"thickness": 0.0030, "offset": 1}))
    paint(collar, red)

    # Cordino, gancio e tesserino.
    ribbon_ = [strip(whole, [(s * 0.066, 0, 1.300), (s * 0.0535, 0, 1.262), (s * 0.028, 0, 1.180), (s * 0.0035, 0, 1.098)], 0.0046, 0.0012 + 0.0012 * (s > 0), 26, 0.0014) for s in (-1, 1)]
    cord = paint(add("cordino", merge(*ribbon_), silk), "#2f62c4")
    W, H, ZT = 0.062, 0.080, 1.083
    front = min(cast(whole, (x, -0.4, z), (0, 1, 0))[0].y for x in (-W / 2, 0, W / 2) for z in (ZT, ZT - H / 2, ZT - H))
    y = front - 0.0045
    y0 = cast(whole, (0, -0.4, 1.094), (0, 1, 0))[0].y
    hook = paint(add("gancio", merge(slab(0.0125, 0.026, 0.0065, (0, min(y0 - 0.0045, y), 1.089), 0.0022)), metal), "#8d8f9b")
    holder = paint(add("tesserino", slab(W, H, 0.0030, (0, y, ZT - H / 2), 0.0055), plastic), "#6d6a8c")
    slot = paint(add("asola", slab(0.021, 0.0042, 0.0012, (0, y - 0.0012, ZT - 0.0062), 0.0020), plastic), "#23213a")
    cw, ct, cb = W - 0.009, ZT - 0.0125, ZT - H + 0.0045
    card = image_patch([[Vector(((j - 0.5) * cw, y - 0.0017, z)) for j in (0, 0.5, 1)] for z in (ct, (ct + cb) / 2, cb)], 700, 640, 980, 984)
    card_o = paint(add("cartoncino", card, mat), "#ffffff")

    objs = [o, skin, inner, flap_o, seams_o, buttons, collar, cord, hook, holder, slot, card_o]
    objs += trousers(body, **chino("#6f727b")) + sneakers(body, upper="#232327", heel="#c9212f", sole="#f3f0ec", lace="#3a3b42")
    near = min(body.data.vertices, key=lambda v: (body.matrix_world @ v.co - Vector((0, front, ZT - 0.02))).length)
    hang = {body.vertex_groups[g.group].name: g.weight for g in near.groups if g.weight > 0.02}
    tot = sum(hang.values())
    hang = {k: v / tot for k, v in hang.items()}
    for x in objs:
        if x is collar:
            weights(x, body, arm, lambda c: {"Spine": 1 - 0.4 * smoothstep(1.34, 1.40, c.z), "neck": 0.4 * smoothstep(1.34, 1.40, c.z) + 1e-4})
        elif x in (hook, holder, slot, card_o):  # rigido: segue tutto insieme il punto del petto dove pende
            weights(x, body, arm, lambda c: hang)
        else:
            weights(x, body, arm)
    return objs


outfit_trony.skin_from = 0.300

PIECES = {f.__name__: f for f in (
    tee("67", jeans("#26262b", "#f0b52e", 0.35), dict(upper="#ff7a1a", heel="#7a2fb0", sole="#ffffff", lace="#27b8ee"), allover_map, back="67_dietro", collar_uv=pattern_collar),
    tee("arcobaleno", WASH, dict(upper="#f4f3f2", heel="#ea231d", toe="#ffe512", lace="#2053e6"), rainbow_map, straight=True, collar_uv=lambda u, v: (0.5, 0.97)),
    tee("camicia_paisley", chino("#1f1f2b"), dict(upper="#2a1f4d", heel="#c89a5e", sole="#1b1a22", lace="#d9b272"), allover_map, trim="paisley_bordo", rib=0.0002, twotone=1.0, collar_uv=lambda u, v: (u * 20, v)),
    tee("maglia_facce", chino("#d3c29f"), dict(upper="#1f3f9e", heel="#1f3f9e", toe="#f3f0ec"), allover_map, collar_uv=pattern_collar),
    tee("psichedelica", jeans("#3b2a57", "#8fe04a", 0.4), dict(upper="#67c93a", heel="#e63fa8", sole="#ffffff", lace="#ffd91f"), allover_map, collar_uv=pattern_collar),
    outfit_trony,
    tee("bancomat", OLIVE, dict(heel="#3f9a55"), rib=0.0009, twotone=0.72),
    tee("faccia", BEIGE, dict(upper="#7a4a30", heel="#5e3724", sole="#efe4d0", lace="#f0e6d6")),
    tee("fiacopo_potter", GRAPHITE, dict(upper="#7d1f24", heel="#c9973f", toe="#f1ece2", lace="#e2b95c")),
    tee("gob", SMOKE, dict(upper="#b8342a", heel="#b8342a", toe="#f3f0ec")),
    tee("guardie", DARK, dict(heel="#2f6fb0")),
    tee("lingua_di_dio", MID, dict(upper="#e2ac33", heel="#e2ac33", toe="#f3f0ec", lace="#ffffff")),
    tee("merendopoli", WASH, dict(upper="#ef7fa2", heel="#58b9d8", toe="#fdf6f2")),
    tee("pippo_sowlo", SAND, dict(upper="#232327", heel="#f0b52e", sole="#f3f0ec", lace="#f0b52e")),
    tee("posse", WASH, dict(upper="#25262b", heel="#25262b", toe="#f3f0ec")),
    tee("sperm_donor", DARK, dict(upper="#2f78c4", heel="#2f78c4", toe="#f3f0ec")),
    tee("trap_jihad", BLACK, dict(heel="#a5262a", lace="#26262a")),
    tee("voglioso", STONE, dict(upper="#5cc0dc", heel="#f2a0ae", sole="#ffffff", lace="#f7b9c3"), loose=0.003),
    tee("zanzara", BLACK, dict(upper="#a8281f", heel="#26262a", sole="#26262a", lace="#f0c93a")),
    tee("zanzara_caterino", GRAPHITE, dict(upper="#2b2b30", heel="#a8281f", sole="#efe4c8", lace="#efe4c8")),
)}


def soft_ao(objs, *a, **k):
    """AO come sempre, poi un paio di giri di media: le facce piccole delle cuciture non lasciano macchie."""
    base = {o.name: [tuple(d.color) for d in o.data.color_attributes["Color"].data] for o in objs}
    bake_ao(objs, *a, **k)
    for o in objs:
        if o.name not in ("maglietta", "petto", "fondi", "pantaloni", "scarpe"):
            continue
        me, col = o.data, o.data.color_attributes["Color"]
        A, B = np.array([tuple(d.color)[:3] for d in col.data]), np.array(base[o.name])[:, :3]
        r = A / np.maximum(B, 1e-4)
        if o.name == "petto":  # tocca il collo: ombra solo sotto il colletto
            r[:] = np.repeat([1, 1, 1, 0.92, 0.74], len(r) // 5)[:, None] ** [0.8, 1.1, 1.0]
        E = np.array([e.vertices[:] for e in me.edges])
        co = np.array([v.co[:] for v in me.vertices])
        w = np.minimum(1 / np.maximum(np.linalg.norm(co[E[:, 0]] - co[E[:, 1]], axis=1), 2e-3), 500)[:, None]
        for _ in range(4):
            s, n = r * 60, np.full((len(r), 1), 60.0)
            for i, j in ((0, 1), (1, 0)):
                np.add.at(s, E[:, i], r[E[:, j]] * w)
                np.add.at(n, E[:, i], w)
            r = s / n
        for d, c in zip(col.data, r * B):
            d.color = (*c, 1)


def lit_preview(*a, **k):
    """Anteprima come nell'app: la stampa moltiplicata per il colore dei vertici (ombra)."""
    for m in bpy.data.materials:
        if m.name.startswith("stampa") and not m.get("ombra"):
            m["ombra"] = 1
            nt = m.node_tree
            b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
            t = next(n for n in nt.nodes if n.type == "TEX_IMAGE")
            v, x = nt.nodes.new("ShaderNodeVertexColor"), nt.nodes.new("ShaderNodeMixRGB")
            v.layer_name, x.blend_type = "Color", "MULTIPLY"
            x.inputs[0].default_value = 1
            nt.links.new(t.outputs["Color"], x.inputs[1])
            nt.links.new(v.outputs["Color"], x.inputs[2])
            nt.links.new(x.outputs["Color"], b.inputs["Base Color"])
    preview(*a, **k)
    if os.environ.get("ZOOM") and "_tutto" not in a[0]:
        preview(a[0] + "_collo", (0, 1.30, 0), 0.36, (0, 50, 180), 640)
        preview(a[0] + "_scarpe", (0, 0.09, 0), 0.34, (0, 50, 180), 640)
        preview(a[0] + "_manica", (0.28, 1.25, 0), 0.30, (0, 60, 180), 640)


if __name__ == "__main__":
    vestiti.preview = lit_preview
    vestiti.bake_ao = soft_ao
    run_vestiti(PIECES)
