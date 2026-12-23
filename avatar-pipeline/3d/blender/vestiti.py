"""
Vestiti modellati in Blender sul corpo base (metri, T-pose), con le stesse ossa: le animazioni valgono anche qui.

  blender -b --factory-startup -P vestiti.py -- <cartella-uscita> <cartella-anteprime|-> [vestito …]

Ogni capo è una superficie vera staccata dal corpo (camicia, gilet, colletto…); della pelle restano solo mani e collo.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: E402,F403

NECK = Vector((0, 0.027, 0))


def mannequin(body, voxel, smooth, lo, hi):
    """Il corpo come volume liscio, senza pieghe della maglietta né bordi: base per tutti i capi."""
    me = body.data.copy()
    o = bpy.data.objects.new("manichino", me)
    bpy.context.scene.collection.objects.link(o)
    me.transform(body.matrix_world)
    me.materials.clear()
    o.vertex_groups.clear()
    apply(o, ("REMESH", {"mode": "VOXEL", "voxel_size": voxel}), ("SMOOTH", {"factor": 0.5, "iterations": smooth}))
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.objects.remove(o)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not lo < f.calc_center_median().z < hi], context="FACES")
    bm.normal_update()
    return bm


def inflate(bm, d):
    """Sposta ogni vertice lungo la normale di d(v)."""
    bm.normal_update()
    to = {v: v.co + v.normal * d(v) for v in bm.verts}
    for v, c in to.items():
        v.co = c
    return bm


def weights(o, body, arm, fixed=None):
    """Pesi delle ossa: dal corpo (punto più vicino) o scelti con `fixed(co) -> {osso: peso}`."""
    if fixed:
        groups = {}
        for v in o.data.vertices:
            for bone, w in fixed(v.co).items():
                (groups.get(bone) or groups.setdefault(bone, o.vertex_groups.new(name=bone))).add([v.index], w, "REPLACE")
    else:
        for g in body.vertex_groups:
            o.vertex_groups.new(name=g.name)
        apply(o, ("DATA_TRANSFER", {"object": body, "use_vert_data": True, "data_types_verts": {"VGROUP_WEIGHTS"}, "vert_mapping": "POLYINTERP_NEAREST"}))
        bpy.ops.object.vertex_group_limit_total(limit=4)
        bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    o.parent = arm
    o.matrix_parent_inverse = arm.matrix_world.inverted()
    m = o.modifiers.new("Armature", "ARMATURE")
    m.object = arm
    return o


def thin(o, target):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    return apply(o, ("DECIMATE", {"ratio": target / n})) if n > target else o


def ribbon(front, pts, half, lift, n=24, thick=0.002):
    """Striscia appoggiata sulla stoffa davanti: `pts` = (x, z) lungo la linea."""
    c = catmull([(x, 0, z) for x, z in pts], n)
    rows = []
    for i, p in enumerate(c):
        d = c[min(n, i + 1)] - c[max(0, i - 1)]
        s = Vector((d.z, 0, -d.x)).normalized()
        row = []
        for k, l in ((-1, 0), (-0.94, thick), (-0.4, thick), (0.4, thick), (0.94, thick), (1, 0)):
            q = p + s * half * k
            row.append(front(q.x, q.z, lift + l)[0])
        rows.append(row)
    return grid(rows)


def button(front, x, z, r, lift=0.001):
    p, n = front(x, z, lift)
    return lathe([(r * 0.9, -0.001), (r, 0.0006), (r, 0.0018), (r * 0.86, 0.0028), (r * 0.7, 0.0019), (0, 0.0017)], (p.x, p.z, -p.y), (n.x, n.z, -n.y), 14)


def outfit_cameriere(body, arm):
    """Camicia bianca con colletto e polsini, gilet nero, papillon, pantaloni e scarpe nere."""
    cloth, wool, silk, leather, pearl = material("cotone", 0.9), material("lana", 0.95), material("raso", 0.45), material("cuoio", 0.35), material("madreperla", 0.35)
    white, black = "#f3f0f1", "#1f1e23"
    radial = lambda c: math.hypot(c.x - NECK.x, c.y - NECK.y)
    base = mannequin(body, 0.0095, 10, 0.80, 1.40)

    # Gilet: scollo a V, giromanica, punte davanti.
    def vest_edge(c):
        x, y, z = abs(c.x), c.y, c.z
        arm_hole = lerp_table([(1.150, 0.30), (1.188, 0.150), (1.25, 0.128), (1.38, 0.124)], z) - x
        v = x - 0.078 * max(0, (z - 1.148) / 0.215) ** 0.9 if z > 1.148 else z * 0 + 1
        neck = v if y < 0.025 else (radial(c) - 0.077 if z > 1.28 else 1)
        hem_front = lerp_table([(0.0, 0.884), (0.045, 0.856), (0.13, 0.893)], x, soft=False)
        hem = z - (hem_front if y < 0.03 else 0.89)
        return min(arm_hole, neck, hem, 1)

    vest = base.copy()
    inflate(vest, lambda v: 0.0165)
    for _ in range(6):
        bmesh.ops.smooth_vert(vest, verts=vest.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    cut_field(vest, lambda v: vest_edge(v.co))
    vest_o = thin(add("gilet", vest, wool), 3000)
    front = surface(vest_o)
    apply(vest_o, ("SOLIDIFY", {"thickness": 0.0065, "offset": 1, "use_rim": True}))
    top = surface(vest_o)
    paint(vest_o, black)

    # Chiusura, tasche a filetto e bottoni del gilet.
    trim = merge(
        ribbon(top, [(-0.010, 1.150), (-0.011, 1.02), (-0.011, 0.879)], 0.0022, -0.0006, 20, 0.0016),
        ribbon(top, [(-0.092, 0.987), (-0.066, 0.980), (-0.042, 0.975)], 0.0065, 0, 10),
        ribbon(top, [(0.042, 0.975), (0.066, 0.980), (0.092, 0.987)], 0.0065, 0, 10),
        ribbon(top, [(0.048, 1.142), (0.068, 1.146), (0.088, 1.152)], 0.0055, 0, 10),
    )
    trim_o = paint(add("filetti", trim, wool), "#2f2d34")
    buttons = paint(add("bottoni", merge(*[button(top, 0.003, z, 0.0062) for z in (1.128, 1.076, 1.024, 0.972, 0.920)]), silk), "#3a3840")

    # Camicia: maniche morbide con pieghe al gomito e al polso; sotto il gilet non si disegna.
    def sleeve(c):
        return smoothstep(0.15, 0.21, abs(c.x))

    def shirt_d(v):
        c = v.co
        x, s = abs(c.x), sleeve(c)
        puff = 0.007 + 0.011 * smoothstep(0.2, 0.34, x) * smoothstep(0.575, 0.52, x) + 0.006 * smoothstep(0.42, 0.52, x) * smoothstep(0.572, 0.55, x)
        # Pieghe: onde oblique attorno al braccio, più forti al gomito, all'ascella e sopra il polsino.
        a = math.atan2(c.z - 1.272, c.y - 0.037)
        where = math.exp(-(((x - 0.37) / 0.05) ** 2)) + 0.8 * math.exp(-(((x - 0.53) / 0.035) ** 2)) + 0.5 * math.exp(-(((x - 0.22) / 0.04) ** 2))
        fold = math.sin(x * 150 + 1.6 * math.sin(a + x * 9) + 4 * noise.noise(c * 9)) * 0.0032 * where
        return puff * s + 0.007 * (1 - s) + fold * s

    shirt = base.copy()
    inflate(shirt, shirt_d)

    def shirt_edge(c):
        neck = radial(c) - 0.0585 if c.z > 1.30 else 1
        # Sotto il gilet, a più di 3,5 cm dal bordo, la camicia si toglie.
        return min(0.574 - abs(c.x), neck, c.z - 0.93, 0.036 - vest_edge(c))

    cut_field(shirt, lambda v: shirt_edge(v.co))
    shirt_o = paint(thin(add("camicia", shirt, cloth), 5200), white)
    chest = surface(shirt_o)
    placket = paint(add("abbottonatura", ribbon(chest, [(0, 1.318), (0, 1.24), (0, 1.142)], 0.0125, 0.0006, 16, 0.0022), cloth), white)
    small = paint(add("bottoncini", merge(*[button(chest, 0, z, 0.0042, 0.0032) for z in (1.262, 1.212, 1.166)]), pearl), "#dcd6da")

    # Polsini.
    cuffs = []
    for s in (-1, 1):
        cy, cz = 0.036, 1.281
        prof = [(0.560, 0.0335), (0.556, 0.0385), (0.558, 0.0410), (0.588, 0.0400), (0.591, 0.0385), (0.590, 0.0350), (0.575, 0.0335)]
        cuffs.append(grid([[Vector((s * x, cy + math.cos(a) * r * 1.12, cz + math.sin(a) * r * 0.98)) for a in (2 * math.pi * j / 32 for j in range(32))] for x, r in prof], close_u=True))
        cuffs.append(lathe([(0.0042, 0), (0.0042, 0.002), (0.003, 0.0026), (0, 0.002)], (s * 0.574, cz + 0.004, -(cy - 0.0452)), (0, 0, 1), 12))
    cuffs_o = paint(add("polsini", merge(*cuffs), cloth), white)

    # Colletto: listino attorno al collo e vela ripiegata, con le punte aperte ai lati del papillon.
    U, gap = 44, math.radians(7)
    rows = []
    for j in range(U + 1):
        a = gap + (2 * math.pi - 2 * gap) * j / U
        f = (1 + math.cos(a)) / 2  # 1 davanti, 0 dietro
        side = 1 if a < math.pi else -1
        near = smoothstep(math.radians(75), math.radians(8), a if a < math.pi else 2 * math.pi - a)
        z0, z1 = 1.362 - 0.036 * f**1.2, 1.398 - 0.034 * f**1.3
        drop = 0.027 + 0.041 * near**1.4
        row = []
        for r, z, sw in ((0.0575, z0, 0), (0.0580, (z0 + z1) / 2, 0), (0.0590, z1 - 0.003, 0), (0.0612, z1 + 0.0005, 0), (0.0642, z1 - 0.0005, 0.04), (0.0675, z1 - 0.007, 0.12), (0.0715, z1 - drop * 0.40, 0.4), (0.0765, z1 - drop * 0.72, 0.72), (0.0815, z1 - drop, 1.0)):
            b = a + side * sw * math.radians(25) * near
            row.append(Vector((math.sin(b) * r, NECK.y - math.cos(b) * r * 1.02, z)))
        rows.append(row)
    collar_o = add("colletto", grid(rows), cloth)
    apply(collar_o, ("SOLIDIFY", {"thickness": 0.0026, "offset": 1}))
    paint(collar_o, white)

    # Papillon: due ali con la strozzatura e le pieghe che escono dal nodo.
    wings = []
    bz, by = 1.316, -0.066
    for s in (-1, 1):
        rows = []
        for i in range(11):
            t = i / 10
            h = 0.0095 + 0.0205 * smoothstep(0, 0.95, t) ** 0.8
            d = 0.0055 + 0.0065 * math.sin(math.pi * min(1, t * 0.9 + 0.08)) ** 0.8
            if i == 10:
                h, d = h * 0.97, d * 0.55
            row = []
            for j in range(24):
                a = 2 * math.pi * j / 24
                ca, sa = math.cos(a), math.sin(a)
                yy = math.copysign(abs(sa) ** 0.55, sa) * h
                pleat = 1 - 0.28 * (1 - t) * math.cos(yy / h * math.pi * 2.5)
                xx = 0.007 + 0.048 * t - 0.004 * t * (1 - (yy / h) ** 2)
                row.append(Vector((s * xx, by - math.copysign(abs(ca) ** 0.8, ca) * d * pleat + 0.010 * t * t, bz + yy)))
            rows.append(row)
        wings.append(cap(grid(rows, close_u=True), m=24))
    knot = bmesh.new()
    bmesh.ops.create_cube(knot, size=1)
    bmesh.ops.transform(knot, matrix=Matrix.Translation((0, by - 0.002, bz)) @ Matrix.Diagonal((0.021, 0.021, 0.025, 1)), verts=knot.verts)
    bmesh.ops.bevel(knot, geom=knot.edges[:] + knot.verts[:], offset=0.0065, segments=3, affect="EDGES")
    bow = paint(add("papillon", merge(*wings, knot), silk), "#1a191d")

    # Pantaloni con la piega e scarpe.
    legs = mannequin(body, 0.0095, 8, 0.05, 0.95)
    def leg_d(v):
        c = v.co
        cx = lerp_table([(0.1, 0.092), (0.5, 0.084), (0.85, 0.062)], c.z)
        crease = math.exp(-(((abs(c.x) - cx) / 0.007) ** 2)) * smoothstep(0.03, 0.0, c.y) * smoothstep(0.80, 0.70, c.z)
        fold = noise.noise(Vector((c.x * 9, c.y * 9, c.z * 34))) * 0.0035 * (math.exp(-(((c.z - 0.13) / 0.05) ** 2)) + 0.7 * math.exp(-(((c.z - 0.49) / 0.05) ** 2)))
        return 0.0055 + 0.0035 * crease + fold + 0.004 * smoothstep(0.2, 0.1, c.z)
    inflate(legs, leg_d)
    cut_field(legs, lambda v: min(0.925 - v.co.z, v.co.z - 0.088))
    legs_o = paint(thin(add("pantaloni", legs, wool), 2800), "#222127")
    shoes = mannequin(body, 0.007, 3, -0.02, 0.14)
    inflate(shoes, lambda v: 0.001)
    shoes_o = paint(thin(add("scarpe", shoes, leather), 1600), lambda c, n: srgb("#0e0d10") if c.y < 0.018 else srgb("#26242a"))

    cloths = [shirt_o, vest_o, trim_o, buttons, placket, small, cuffs_o, legs_o, shoes_o]
    for o in cloths:
        weights(o, body, arm)
    weights(collar_o, body, arm, lambda c: {"Spine": 1 - 0.45 * smoothstep(1.35, 1.40, c.z), "neck": 0.45 * smoothstep(1.35, 1.40, c.z) + 1e-4})
    weights(bow, body, arm, lambda c: {"Spine": 1.0})
    return cloths + [collar_o, bow]


PIECES = {f.__name__: f for f in (outfit_cameriere,)}


def skin_parts(low, hands=0.565):
    """Dal corpo dell'app (texture già pulita e collo nuovo): solo mani e collo."""
    bm = bmesh.new()
    bm.from_mesh(low.data)
    mw = low.matrix_world
    def keep(f):
        c = mw @ f.calc_center_median()
        return abs(c.x) > hands
    # Collo: cilindro nuovo, con il colore di pelle che ha già in cima quello dell'app.
    uv = bm.loops.layers.uv.active
    top = max((f for f in bm.faces if abs((mw @ f.calc_center_median()).x) < 0.1), key=lambda f: (mw @ f.calc_center_median()).z)
    tone = max(top.loops, key=lambda l: (mw @ l.vert.co).z)[uv].uv.copy()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f)], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    group = {g.name: g.index for g in low.vertex_groups}
    deform, inv, rings = bm.verts.layers.deform.verify(), mw.inverted(), []
    for z, r, w in ((1.32, 0.060, {"neck": 1.0}), (1.36, 0.054, {"neck": 1.0}), (1.415, 0.052, {"neck": 0.5, "Head": 0.5}), (1.47, 0.052, {"Head": 1.0})):
        ring = []
        for j in range(28):
            a = 2 * math.pi * j / 28
            v = bm.verts.new(inv @ Vector((math.sin(a) * r, NECK.y - math.cos(a) * r, z)))
            for b, k in w.items():
                v[deform][group[b]] = k
            ring.append(v)
        rings.append(ring)
    for lo, hi in zip(rings, rings[1:]):
        for j in range(28):
            f = bm.faces.new([lo[j], lo[(j + 1) % 28], hi[(j + 1) % 28], hi[j]])
            f.smooth = True
            for l in f.loops:
                l[uv].uv = tone
    bm.to_mesh(low.data)
    bm.free()
    low.name = "pelle"
    return low


def run_vestiti(pieces):
    """Riga di comando dei file di vestiti: vedi in cima."""
    args = sys.argv[sys.argv.index("--") + 1 :]
    dest, shots, wanted = args[0], args[1], args[2:] or list(pieces)
    for name in wanted:
        reset()
        # Il corpo di Meshy (chiuso) per le forme e i pesi; quello dell'app per pelle e scheletro.
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(os.path.expanduser("~"), "Downloads", "Assets", "3d", "body_base.glb"))
        new = [o for o in bpy.data.objects if o not in before]
        for o in [o for o in new if o.name.startswith("Icosphere")]:
            new.remove(o)
            bpy.data.objects.remove(o)
        body = next(o for o in new if o.type == "MESH")
        raw_arm = next(o for o in new if o.type == "ARMATURE")
        for t in list(raw_arm.animation_data.nla_tracks) if raw_arm.animation_data else []:
            raw_arm.animation_data.nla_tracks.remove(t)
        raw_arm.animation_data_clear()
        app = load("body_base")
        low = next(o for o in app if o.type == "MESH")
        arm = next(o for o in app if o.type == "ARMATURE")
        for a in (raw_arm, arm):
            a.data.pose_position = "REST"
        bpy.context.view_layer.update()
        objs = pieces[name](body, arm)
        # Maniche corte: la funzione del vestito ha `skin_from` = |x| (m) da cui il braccio è nudo.
        skin = skin_parts(low, getattr(pieces[name], "skin_from", 0.565))
        bpy.data.objects.remove(body)
        bake_ao(objs, [skin, *objs], distance=0.09, strength=0.7)
        arm.data.pose_position = "POSE"
        export([arm, skin, *objs], os.path.join(dest, f"body_{name}.glb"))
        if shots != "-":
            head = next(o for o in load("head") if o.type == "MESH")
            head.matrix_world = Matrix.Translation(P(*HEAD_AT)) @ Matrix.Scale(HEAD_SCALE, 4) @ head.matrix_world
            preview(os.path.join(shots, name), (0, 1.27, 0), 0.85, (0, 40, 90, 180), 640)
            preview(os.path.join(shots, name + "_tutto"), (0, 0.86, 0), 1.85, (0, 30, 180), 640)


if __name__ == "__main__":
    run_vestiti(PIECES)
