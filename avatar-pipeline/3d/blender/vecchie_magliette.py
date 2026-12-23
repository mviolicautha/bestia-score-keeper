"""
Le vecchie magliette (prima erano proiezioni piatte del 2D), rifatte con i capi veri di magliette.py, casual.py e costumi.py.

  blender -b -t 2 --factory-startup -P vecchie_magliette.py -- <cartella-uscita> <cartella-anteprime|-> [vestito …]

Le stampe stanno in stampe/vecchie_magliette/ (prepara.mjs le ricava dai disegni 2D).
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import casual as K  # noqa: E402
import capelli_occhiali as G  # noqa: E402
import cappelli as H  # noqa: E402
import costumi as C  # noqa: E402
import costumi_interi as I  # noqa: E402
import magliette as M  # noqa: E402
import vestiti  # noqa: E402
from lib import *  # noqa: E402,F403
from magliette import ARM, END, NECK, O, allover_map, cast, chest_skin, chino, crew, jeans, logo_map, neck_el, strip, tuple_hex, white  # noqa: E402
from vestiti import button, inflate, mannequin, ribbon, run_vestiti, thin, weights  # noqa: E402

M.PRINTS = os.path.join(HERE, "stampe", "vecchie_magliette")
V, TAU = Vector, 2 * math.pi
GREY = "#b4b3b7"  # il grigio delle magliette stampate


# ---------------------------------------------------------------- attrezzi


def dressed(objs, body, arm):
    """Pesi del corpo a tutti i pezzi appena aggiunti."""
    for o in objs:
        weights(o, body, arm)
    return objs


def by_name(objs, name):
    return next(o for o in objs if o.name.split(".")[0] == name)


def tinted(o, color):
    """Tinta unita con le cuciture della maglietta più scure."""
    c, at = srgb(color), iter([d.value for d in o.data.attributes["cucitura"].data])
    return paint(o, lambda p, n: [v * k for v, k in zip(c, [next(at)] * 3)])


def lay(tree, lines, lift, n=14):
    """Falda fra più linee (x, z) appoggiate davanti sulla stoffa: una colonna per linea, `lift` per linea."""
    cols = [catmull([(x, 0, z) for x, z in l], n) for l in lines]
    return grid([[cast(tree, (p.x, -0.4, p.z), (0, 1, 0), k)[0] for p, k in zip(row, lift)] for row in zip(*cols)])


def buttons4(tree, spots, r, lift, holes="#55525a", color="#d8d6da", mat=None, thread=None):
    """Bottoni a quattro fori: orlo rialzato, conca e fori veri (dischetti scuri)."""
    body_, dark = [], []
    for x, z in spots:
        p, n = cast(tree, (x, -0.4, z), (0, 1, 0), lift)
        n = (n + V((0, -0.6, 0))).normalized()
        m = C.frame(p, n)
        prof = [(r * 0.90, -0.0010), (r, 0.0006), (r, 0.0019), (r * 0.88, 0.0030), (r * 0.72, 0.0026), (r * 0.62, 0.0017), (0, 0.0017)]
        body_.append(local(m, prof, 14 if r < 0.012 else 20))
        for a in range(4):
            q = V((math.cos(math.radians(45 + 90 * a)) * r * 0.27, math.sin(math.radians(45 + 90 * a)) * r * 0.27, 0))
            dark.append(local(m @ Matrix.Translation(q), [(r * 0.13, 0.00195), (0, 0.00195)], 6))
    mat = mat or material("bottone", 0.4)
    return [paint(add("bottoni", merge(*body_), mat), color), paint(add("fori", merge(*dark), mat), holes)]


def local(m, prof, sides):
    """Tornito attorno all'asse z della matrice m."""
    bm = grid([[m @ V((max(r, 1e-5) * math.cos(TAU * j / sides), max(r, 1e-5) * math.sin(TAU * j / sides), h)) for j in range(sides)] for r, h in prof], close_u=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return bm


def neck_line(whole, front):
    """Linea dello scollo per chest_skin: `front` = [(angolo, alzata)…] in gradi davanti, dietro il giro normale."""
    q, m = [], []
    for j in range(90):
        a = TAU * j / 90
        d = math.degrees(min(a, TAU - a))
        e = math.radians(lerp_table(front, d)) if d < front[-1][0] else neck_el(a, True)
        p, n = cast(whole, O, (math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        q.append(p)
        m.append(n)
    return q, m


def open_collar(whole, fold, tip, corner, color, mat, stand=0.0, thick=0.0030, puff=0.0055):
    """
    Colletto a punte aperto (polo, camicia): `fold` = dove comincia la piega davanti, `tip` = punta, `corner` = dove il
    bordo lascia il davanti, tutti (x, z). Gira dietro il collo e sta sempre sopra la stoffa.
    """
    on = lambda x, z, l=0.005: cast(whole, (x, -0.4, z), (0, 1, 0), l)[0]
    mirror = lambda h: [V(p) for p in h] + [V((-p[0], p[1], p[2])) for p in h[-2::-1]]
    F = catmull(mirror([on(*fold), (0.046, -0.026, 1.334 + stand), (0.0655, 0.020, 1.368 + stand), (0.0495, 0.071, 1.392 + stand), (0, 0.0925, 1.398 + stand)]), 44)
    down = cast(whole, (0.092, 0.022, 1.6), (0, 0, -1), 0.0045)[0]
    edge = lambda x, y, z: cast(whole, O, V((x, y, z)) - O, 0.0048)[0]
    E = catmull(mirror([on(*tip), on(*corner), down, edge(0.066, 0.080, 1.362), edge(0, 0.110, 1.362)]), 44)
    rows, n = [], len(F)
    for j in range(n):
        i = min(j, n - 1 - j) * 2
        f, e = F[j], E[j]
        out = (f - V((0, NECK.y, f.z))).normalized()
        base = f - out * 0.0035 - V((0, 0, 0.007 + 0.019 * smoothstep(0, 0.6, i / (n - 1))))
        line = [base, f - out * 0.0028 - V((0, 0, 0.004)), f + V((0, 0, 0.0006)), f + out * 0.0030 - V((0, 0, 0.0012))]
        a0 = line[-1]
        for t in (0.2, 0.42, 0.64, 0.84, 1.0):
            p = a0.lerp(e, t) + (out + V((0, 0, 0.8))) * puff * math.sin(math.pi * min(1, t * 1.02))
            d = p - O
            hit = whole.ray_cast(O, d.normalized())[0]
            if hit and d.length < (hit - O).length + 0.0045:
                p = O + d.normalized() * ((hit - O).length + 0.0045)
            line.append(p)
        rows.append(line)
    o = add("colletto", grid(rows), mat)
    apply(o, ("SOLIDIFY", {"thickness": thick, "offset": 1}))
    return paint(o, color), rows


def collar_w(c):
    k = 0.4 * smoothstep(1.34, 1.40, c.z)
    return {"Spine": 1 - k, "neck": k + 1e-4}


# ---------------------------------------------------------------- magliette stampate


def crisp(shoe, upper, sole, z=0.0185):
    """Stacco netto fra tomaia e suola, con un filo d'ombra in mezzo."""
    bm = bmesh.new()
    bm.from_mesh(shoe.data)
    for e in (-0.0012, 0.0012):
        M.split_field(bm, lambda c: c.z - z - e)
    bmesh.ops.dissolve_degenerate(bm, dist=2e-4, edges=bm.edges)
    bm.normal_update()
    for v in bm.verts:
        if v.co.z < z - 0.0008 and v.normal.z > -0.8:
            v.co += V((v.normal.x, v.normal.y, 0)) * 0.0022
    bm.to_mesh(shoe.data)
    bm.free()
    for q in shoe.data.polygons:
        q.use_smooth = True
    # Le schegge lasciate dal taglio non devono pesare sulle normali.
    apply(shoe, ("WEIGHTED_NORMAL", {"mode": "FACE_AREA", "weight": 90, "keep_sharp": False}))
    return paint(shoe, lambda c, n: srgb(sole) if c.y < z else srgb(upper))


def light_dress(tris, *a, **kw):
    """M.dress con la maglia della finezza voluta."""
    keep = M.shirt
    M.shirt = lambda *b, **k: keep(*b, **{**k, "tris": tris})
    try:
        objs = M.dress(*a, **kw)
    finally:
        M.shirt = keep
    follow_shirt(objs, *a[:2])
    return objs


def tee(name, print_, legs, shoes, mapping=None, more=None, tris=2900, **kw):
    """Maglietta di magliette.py con la stampa di questa cartella; `more(objs, body, arm)` aggiunge altri pezzi."""
    def f(body, arm):
        objs = light_dress(tris, body, arm, print_, mapping or logo_map(), legs, shoes, **kw)
        return objs + (more(objs, body, arm) if more else [])
    f.__name__ = "outfit_" + name
    f.skin_from = 0.300
    return f


STRIPE_LOW, STRIPE_H = 0.835, 0.56


def stripes_map(k, c, q):
    """Righe alla quota esatta sul busto e ad anelli sulle maniche (orizzontali quando il braccio scende)."""
    return [(0.5, ((v if k in (0, 1, 10) else 1.2105 - (-v - 0.168) * 1.10) - STRIPE_LOW) / STRIPE_H) for u, v in q]


def bandana(objs, body, arm):
    """Fazzoletto nero: giro morbido con la punta davanti e il nodo con le due code sulla spalla."""
    shirt = by_name(objs, "maglietta")
    scarf, knot = K.neckerchief(shirt, "#2e2933")
    bpy.data.objects.remove(knot)
    thin(apply(scarf, ("SMOOTH", {"factor": 0.5, "iterations": 3})), 1350)
    # Una tinta sola: la stoffa è nuova, senza i fili chiari del fazzoletto da lavoro.
    base = srgb("#312c37")
    paint(scarf, lambda c, n: [v * (1 + 0.08 * noise.noise(c * 22)) for v in base])
    mat = scarf.data.materials[0]
    at = V((0.066, 0.004, 1.362))
    parts = [K.box(Matrix.Translation(at) @ Matrix.Rotation(math.radians(-25), 4, "Y"), (0, 0, 0), (0.024, 0.026, 0.030), 0.009, 3)]
    for pts, w in (([(0, 0, 0), (0.016, -0.004, 0.018), (0.030, -0.006, 0.040), (0.036, -0.004, 0.062)], 0.0150), ([(0, 0, 0), (0.022, -0.010, 0.006), (0.046, -0.014, 0.004), (0.068, -0.012, -0.008)], 0.0155)):
        parts.append(tube([at + V(p) for p in pts], lambda t, w=w: 0.0055 + w * math.sin(math.pi * min(1, t * 0.98 + 0.02)) ** 0.8 * (1 - 0.15 * t), 14, 10, flat=0.30, normal=(0.1, 1, 0.1)))
    knot = paint(add("nodo", merge(*parts), mat), "#2c2731")
    for o in (scarf, knot):
        weights(o, body, arm, collar_w)
    return [scarf, knot]


def pink_map(k, c, q):
    """Rosa ovunque, orlo delle maniche nero (la stampa ha due fasce: sotto rosa, sopra nera)."""
    return [(0.5, 0.75 if abs(c.x) > END - M.BAND else 0.25)] * len(q)


def follow_shirt(objs, body, arm):
    """Il colletto segue la maglia: coi pesi suoi, da seduti, sparirebbe a metà nelle spalle."""
    col = by_name(objs, "colletto")
    col.modifiers.clear()
    col.vertex_groups.clear()
    don = C.donor(by_name(objs, "maglietta"), body, arm, rounds=1)
    weights(col, don, arm)
    C.drop(don)


def badge(objs, body, arm):
    """Stemma cucito in rilievo sul petto e riga rosa lungo i pantaloni della tuta."""
    front = surface(by_name(objs, "maglietta"))
    mat = M.print_material("stemma")
    # Contorno dello scudo in pixel dell'immagine 400x512 -> metri.
    px = [(20, 19), (200, 19), (374, 21), (376, 179), (377, 287), (347, 369), (288, 436), (210, 482), (132, 450), (73, 399), (38, 327), (24, 189)]
    k, cx, cz = 165 / 400 / 2600 * 1.02, 0.0890, 1.2125
    poly = [((x - 200) * k + cx, (256 - y) * k * 1.045 + cz) for x, y in px]
    o = paint(add("stemma", C.patch(front, poly, 0.0004, 0.0024, 0.006, 0.0012, (cx - 200 * k, cx + 200 * k, cz - 256 * k * 1.045, cz + 256 * k * 1.045)), mat), "#ffffff")
    leg = surface(by_name(objs, "pantaloni")).tree
    lines = []
    for s in (-1, 1):
        for y, w in ((0.0385, 0.0052), (0.0560, 0.0022)):
            lines.append(strip(leg, [(s * M.leg_x(z), y, z) for z in (0.90, 0.80, 0.65, 0.50, 0.30, 0.118)], w, 0.0004, 34, 0.0012, (-s, 0, 0)))
    return [o_ for o_ in dressed([o, paint(add("righe", merge(*lines), material("raso", 0.45)), "#e085b4")], body, arm)]


# ---------------------------------------------------------------- polo


def outfit_polo_white(body, arm):
    """Polo chiara: colletto a punte, abbottonatura con due bottoni, bordi delle maniche a coste."""
    knit, plastic = material("piquet", 0.92), material("bottone", 0.4)
    M.STRAIGHT["on"] = False
    whole = M.neck_tree(body, 0.0, knit)
    VZ = 1.2905
    o, _ = M.shirt(body, opening=lambda c: (abs(c.x) - 0.95 * (c.z - VZ)) if c.y < 0 and c.z > 1.2 else 1.0)
    o.data.materials[0] = knit
    tinted(o, GREY)
    M.ARM_NAME["t"] = arm.name
    skin = chest_skin(body, neck_line(whole, [(0, 6), (10, 9), (22, 24), (36, 37)]), whole)
    flap = lay(whole, [
        [(0.0225, 1.3150), (0.0010, 1.2912), (-0.0085, 1.2725), (-0.0112, 1.2500), (-0.0112, 1.1960)],
        [(0.0232, 1.3150), (0.0018, 1.2910), (-0.0077, 1.2725), (-0.0104, 1.2500), (-0.0104, 1.1954)],
        [(0.0300, 1.3130), (0.0110, 1.2900), (0.0030, 1.2715), (0.0010, 1.2500), (0.0010, 1.1952)],
        [(0.0360, 1.3100), (0.0190, 1.2880), (0.0142, 1.2700), (0.0132, 1.2500), (0.0132, 1.1954)],
        [(0.0366, 1.3100), (0.0196, 1.2880), (0.0150, 1.2700), (0.0140, 1.2500), (0.0140, 1.1960)],
    ], (-0.0010, 0.0022, 0.0027, 0.0022, -0.0004), 22)
    under = lay(whole, [
        [(-0.0290, 1.3130), (-0.0120, 1.2960), (-0.0020, 1.2850), (-0.0020, 1.2700)],
        [(-0.0225, 1.3150), (-0.0060, 1.2970), (0.0035, 1.2870), (0.0040, 1.2700)],
        [(-0.0218, 1.3150), (-0.0054, 1.2965), (0.0040, 1.2865), (0.0046, 1.2700)],
    ], (0.0004, 0.0012, -0.0030), 10)
    placket = paint(add("abbottonatura", merge(flap, under), knit), "#bab9bd")
    seams = paint(add("impunture_polo", merge(
        strip(whole, [(-0.0104, 0, 1.2005), (0.0010, 0, 1.2002), (0.0132, 0, 1.2005)], 0.0006, 0.0021, 8, 0.0008, fine=True),
        strip(whole, [(0.0118, 0, 1.262), (0.0114, 0, 1.235), (0.0114, 0, 1.2005)], 0.0005, 0.0020, 12, 0.0008, fine=True),
        strip(whole, [(-0.0086, 0, 1.262), (-0.0088, 0, 1.235), (-0.0088, 0, 1.2005)], 0.0005, 0.0020, 12, 0.0008, fine=True),
    ), knit), "#8f8d96")
    small = buttons4(whole, [(0.0014, 1.2620), (0.0012, 1.2225)], 0.0062, 0.0031, "#7d7a84", "#dddbe0", plastic)
    collar, _ = open_collar(whole, (0.0235, 1.3150), (0.0640, 1.2700), (0.0870, 1.3080), "#bbbabf", knit)
    objs = [o, skin, placket, seams, *small]
    objs += M.trousers(body, **chino("#8c7352")) + M.sneakers(body, upper="#5a3b28", heel="#4a2f20", sole="#efe6d6", lace="#d9c3a0")
    dressed(objs, body, arm)
    weights(collar, body, arm, collar_w)
    return objs + [collar]


outfit_polo_white.skin_from = 0.300


# ---------------------------------------------------------------- camicie a maniche lunghe


def long_shirt(body, mat, color, opening, low, tris=5600, puff=1.0, d0=0.0085):
    """Camicia: busto e maniche morbide con le pieghe, tagliata da `opening(c)`. Torna anche la superficie intera."""
    bm = mannequin(body, 0.0085, 11, 0.80, 1.41)

    def d(v):
        c = v.co
        x, s = abs(c.x), smoothstep(0.15, 0.21, abs(c.x))
        arm_ = 0.0085 + 0.010 * puff * smoothstep(0.2, 0.34, x) * smoothstep(0.575, 0.52, x) + 0.006 * smoothstep(0.42, 0.52, x) * smoothstep(0.572, 0.55, x) + K.folds(c, 1.0)
        waist = noise.noise(V((c.x * 7 + 3, c.y * 9, c.z * 15))) * 0.0045 * math.exp(-(((c.z - 0.965) / 0.06) ** 2))
        return (d0 + 0.003 * smoothstep(1.02, 0.90, c.z) + waist) * (1 - s) + arm_ * s

    inflate(bm, d)
    for _ in range(3):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if abs(v.co.x) < 0.17], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    tmp = add("intera", bm.copy(), mat)
    whole = M.tree_of(tmp)
    bpy.data.objects.remove(tmp)
    M.NECK_TREE["t"] = whole
    cut_field(bm, lambda v: min(C.radial(v.co) - 0.0665 if v.co.z > 1.30 else 1, 0.574 - abs(v.co.x), low(v.co) if callable(low) else v.co.z - low, opening(v.co)))
    return paint(thin(add("camicia", bm, mat), tris), color), whole


def shirt_cuffs(mat, color, btn, pearl):
    """Polsini con il bottone sotto il polso."""
    parts, dots = [], []
    for s in (-1, 1):
        cy, cz = 0.036, 1.281
        prof = [(0.560, 0.0335), (0.556, 0.0385), (0.558, 0.0412), (0.5605, 0.0416), (0.588, 0.0402), (0.5915, 0.0387), (0.590, 0.0350), (0.575, 0.0335)]
        parts.append(grid([[V((s * x, cy + math.cos(a) * r * 1.12, cz + math.sin(a) * r * 0.98)) for a in (TAU * j / 28 for j in range(28))] for x, r in prof], close_u=True))
        dots.append(lathe([(0.0046, 0), (0.0046, 0.002), (0.0034, 0.0027), (0.0028, 0.0018), (0, 0.0018)], (s * 0.574, cz - 0.006, -(cy + 0.0448)), (0, 0, -1), 12))
    return [paint(add("polsini", merge(*parts), mat), color), paint(add("bottoni_polsi", merge(*dots), pearl), btn)]


def belt(tree, color, metal, z=0.938, half=0.0135, lift=0.0010, buckle="#b9bcc4"):
    """Cintura con fibbia e passante, sopra la vita dei pantaloni."""
    leather, steel = material("cuoio", 0.4), material("metallo", 0.35, 0.6)
    rows = []
    for j in range(56):
        a = TAU * j / 56
        d, c = V((math.sin(a), -math.cos(a), 0)), V((0, 0.025, z))
        hits = [tree.ray_cast(c + V((0, 0, k)) + d * 0.5, -d)[0] for k in (-half, 0, half)]
        r = max((h - c).xy.length for h in hits if h)
        rows.append((c + d * (r + lift), d))
    strap_ = C.strip(rows, half, 0.0030, True)
    p = V((0, rows[0][0].y - 0.0036, z))
    m = C.frame(p, V((0, -1, 0)))
    b = merge(I.fibbia(m, 0.0165, 0.0155, 0.0026, 0.004), I.smusso(m @ Matrix.Translation((0.004, 0, 0.0016)), (0.026, 0.0028, 0.0028), 0.0008))
    loop = I.smusso(C.frame(V((0.040, cast(tree, (0.040, -0.4, z), (0, 1, 0))[0].y - 0.0030, z)), V((0.25, -1, 0))), (0.0075, half * 2 + 0.004, 0.0062), 0.0014)
    return [paint(add("cintura", merge(strap_, loop), leather), color), paint(add("fibbia", b, steel), buckle)]


def outfit_nostalgia(body, arm):
    """Camicia nera fuori dai pantaloni: colletto aperto, abbottonatura, impunture a vista, orlo a coda."""
    cloth, plastic, thread = material("popeline", 0.85), material("bottone", 0.4), material("filo", 0.8)
    black = "#252428"
    VZ = 1.2835
    hem = lambda c: 0.838 + 0.040 * smoothstep(0.07, 0.15, abs(c.x)) - 0.008 * smoothstep(0.0, 0.07, c.y)
    o, whole = long_shirt(body, cloth, black, lambda c: (abs(c.x + 0.0012) - 0.62 * (c.z - VZ)) if c.y < 0 and c.z > 1.2 else 1.0, lambda c: c.z - hem(c))
    K.fold_rim(o, 0.0030, 0.010)
    paint(o, black)
    M.ARM_NAME["t"] = arm.name
    skin = chest_skin(body, neck_line(whole, [(0, 2), (8, 6), (18, 22), (30, 34)]), whole)
    b = 0.842
    zs = (1.2560, 1.18, 1.09, 1.00, 0.92, b)
    flap = lay(whole, [
        [(0.0285, 1.3290), (0.0120, 1.3040), (-0.0015, 1.2810), *[(-0.0128, z) for z in zs]],
        [(0.0292, 1.3290), (0.0128, 1.3038), (-0.0007, 1.2806), *[(-0.0120, z) for z in zs]],
        [(0.0360, 1.3260), (0.0220, 1.3000), (0.0120, 1.2780), *[(0.0015, z) for z in zs]],
        [(0.0440, 1.3270), (0.0310, 1.2960), (0.0220, 1.2750), *[(0.0160, z) for z in zs]],
        [(0.0447, 1.3270), (0.0317, 1.2960), (0.0227, 1.2750), *[(0.0167, z) for z in zs]],
    ], (-0.0012, 0.0024, 0.0030, 0.0024, -0.0004), 40)
    under = lay(whole, [
        [(-0.0440, 1.3260), (-0.0300, 1.2980), (-0.0180, 1.2720), (-0.0140, 1.2500)],
        [(-0.0305, 1.3280), (-0.0160, 1.3020), (-0.0030, 1.2790), (0.0010, 1.2600)],
        [(-0.0297, 1.3280), (-0.0152, 1.3016), (-0.0022, 1.2786), (0.0016, 1.2600)],
    ], (0.0002, 0.0012, -0.0036), 14)
    placket = paint(add("abbottonatura", merge(flap, under), cloth), "#2a292e")
    spots = [(0.0016, z) for z in (1.2480, 1.1640, 1.0800, 0.9960, 0.9120)] + [(-0.0262, 1.3165)]
    small = buttons4(whole, spots, 0.0062, 0.0034, "#17161a", "#5a5960", plastic)
    collar, _ = open_collar(whole, (0.0315, 1.3360), (0.0660, 1.2690), (0.0890, 1.3160), black, cloth, stand=0.004, thick=0.0026)
    # Impunture a punti lunghi: abbottonatura, colletto, carré, orlo dietro.
    ctree = M.tree_of(collar)
    on = lambda t, x, z: cast(t, (x, -0.4, z), (0, 1, 0))[0]
    ptree = M.tree_of(placket)
    st = [K.stitches(ptree, [on(ptree, 0.0132, z) for z in (1.262, 1.18, 1.08, 0.98, 0.858)], 0.0005, 0.0062, 0.0036, 0.0002)]
    st.append(K.stitches(whole, [on(whole, x, z) for x, z in ((-0.0230, 1.292), (-0.0170, 1.265), (-0.0162, 1.236))], 0.0005, 0.0062, 0.0036, 0.0004))
    for s in (-1, 1):
        st.append(K.stitches(ctree, [on(ctree, s * x, z) for x, z in ((0.0385, 1.3200), (0.0500, 1.2990), (0.0625, 1.2790))], 0.0005, 0.0055, 0.0034, 0.0002))
        st.append(K.stitches(ctree, [on(ctree, s * x, z) for x, z in ((0.0668, 1.2790), (0.0765, 1.2980), (0.0852, 1.3150))], 0.0005, 0.0055, 0.0034, 0.0002))
    back = lambda x, z: whole.ray_cast(V((x, 3, z)), V((0, -1, 0)))[0]
    st.append(K.stitches(whole, [back(x, 1.265) for x in (-0.135, -0.07, 0, 0.07, 0.135)], 0.0005, 0.0062, 0.0036, 0.0004))
    yoke = paint(add("carre", strip(whole, [back(x, 1.268) for x in (-0.143, -0.07, 0, 0.07, 0.143)], 0.0011, 0, 24, 0.0009, (0, -1, 0), True), cloth), "#1c1b1f")
    st_o = paint(add("cuciture_camicia", merge(*st), thread), "#6a6971")
    cuffs = shirt_cuffs(cloth, "#2a292e", "#5a5960", plastic)
    legs = M.trousers(body, **chino("#5b5650"))
    shoes = crisp(C.shoes(body, "#2b2024", "#121013", material("cuoio", 0.5), 1300), "#2b2024", "#121013")
    objs = [o, skin, placket, *small, yoke, st_o, *cuffs, *legs, shoes]
    dressed(objs, body, arm)
    weights(collar, body, arm, collar_w)
    return objs + [collar]


def tie(chest, mat, low=0.966):
    """Cravatta stampata: nodo a trapezio, conca sotto il nodo, pala che si allarga fino alla punta."""
    wide, long_ = 0.076, 0.40  # quanto vale l'immagine in metri
    bm = bmesh.new()
    lay_ = bm.loops.layers.uv.new("UVMap")

    def skin_(rows, uvs):
        vs = [[bm.verts.new(p) for p in r] for r in rows]
        for i in range(len(vs) - 1):
            for j in range(len(vs[0]) - 1):
                f = bm.faces.new([vs[i][j], vs[i][j + 1], vs[i + 1][j + 1], vs[i + 1][j]])
                for l, (a, b) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))):
                    l[lay_].uv = uvs[a][b]

    n, top, tip = 26, 1.290, 0.032
    ks = ((-1, -0.0010), (-0.97, 0.0030), (-0.5, 0.0050), (0, 0.0056), (0.5, 0.0050), (0.97, 0.0030), (1, -0.0010))
    rows, uvs = [], []
    ys = []
    for i in range(n + 1):
        t = i / n
        z = top + (low + tip - top) * t
        w = lerp_table([(low + tip, 0.0350), (1.10, 0.0290), (1.20, 0.0235), (1.262, 0.0150), (1.290, 0.0110)], z, soft=False)
        dimple = 0.0034 * smoothstep(1.22, 1.280, z)
        ys.append(min(chest(0, z)[0].y, chest(w * 0.7, z)[0].y + 0.003, chest(-w * 0.7, z)[0].y + 0.003))
        row, uv = [], []
        for k, h in ks:
            drop_ = tip * (1 - abs(k)) * smoothstep(0.55, 1.0, t) if t > 0.55 else 0
            row.append(V((k * w, h + (dimple if k == 0 else 0) * -1, z - drop_)))
            uv.append((0.5 + k * w / wide, 1 - (0.215 + (top - z + drop_) / long_ * 0.785)))
        rows.append(row)
        uvs.append(uv)
    # La pala pende tesa: non rientra nelle pieghe della camicia.
    for i in range(1, n + 1):
        ys[i] = min(ys[i], ys[i - 1] + 0.0035) if i > 6 else ys[i]
    for _ in range(3):
        ys = [ys[0]] + [(ys[i - 1] + ys[i] * 2 + ys[i + 1]) / 4 for i in range(1, n)] + [ys[-1]]
    for i, row in enumerate(rows):
        for p in row:
            p.y = ys[i] - 0.0045 - p.y - 0.008 * smoothstep(1.21, 1.29, rows[i][0].z)
    skin_(rows, uvs)
    y = chest(0, 1.30)[0].y - 0.012
    rows, uvs = [], []
    for z, w, d in ((1.279, 0.0080, 0.0050), (1.2815, 0.0125, 0.0085), (1.292, 0.0148, 0.0108), (1.308, 0.0178, 0.0122), (1.326, 0.0212, 0.0125), (1.337, 0.0222, 0.0112), (1.343, 0.0190, 0.0070)):
        row, uv = [], []
        for j in range(21):
            a = TAU * (j / 20 - 0.5)
            x = math.copysign(abs(math.sin(a)) ** 0.7, math.sin(a)) * w
            row.append(V((x, y + 0.004 - math.copysign(abs(math.cos(a)) ** 0.7, math.cos(a)) * d + 0.013 * smoothstep(1.30, 1.345, z), z)))
            uv.append((0.5 + x / wide, 1 - (0.01 + (1.345 - z) / long_ * 1.0)))
        rows.append(row)
        uvs.append(uv)
    skin_(rows, uvs)
    return paint(add("cravatta", bm, mat), "#ffffff")


def outfit_tecno_camicia(body, arm):
    """Camicia bianca con la cravatta a righe, pantaloni blu con la cintura, scarpe nere."""
    cloth, plastic, wool = material("popeline", 0.85), material("bottone", 0.4), material("lana", 0.95)
    o, whole = long_shirt(body, cloth, "#e6e4ea", lambda c: 1.0, 0.925)
    front = surface(o)
    placket = paint(add("abbottonatura", ribbon(front, [(0, 1.288), (0, 1.24), (0, 1.14), (0, 1.04), (0, 0.945)], 0.0135, 0.0004, 34, 0.0020), cloth), "#e9e7ed")
    silk = M.print_material("cravatta")
    tie_o = tie(front, silk)
    collar = C.shirt_collar("#e9e7ed", cloth, 36)
    cuffs = shirt_cuffs(cloth, "#e9e7ed", "#cfcbd3", plastic)
    legs, band = K.trousers(body, "#262d47", wool, 2500, top=0.9475, d=0.0075)
    lt = M.tree_of(band)
    whole_leg = add("tmp", merge(*[(lambda b, q: (b.from_mesh(q.data), b)[1])(bmesh.new(), q) for q in (legs, band)]), wool)
    belt_o = belt(M.tree_of(whole_leg), "#1d1b1f", None)
    bpy.data.objects.remove(whole_leg)
    ltree = M.tree_of(legs)
    lines = []
    for s in (-1, 1):
        lines.append(strip(ltree, [(s * 0.074, 0, 0.918), (s * 0.090, 0, 0.875), (s * 0.106, 0, 0.815)], 0.0030, 0, 12, 0.0014))
        lines.append(strip(ltree, [(s * (0.066 + u * 0.032), 0, 0.845) for u in (-1, 0, 1)], 0.0045, 0, 8, 0.0016, (0, -1, 0)))
    lines.append(strip(ltree, [(0, 0, 0.918), (0.001, 0, 0.85), (0, 0, 0.76)], 0.0026, 0, 14, 0.0012))
    pockets = paint(add("tasche", merge(*lines), wool), "#1d2338")
    shoes = crisp(C.shoes(body, "#201e22", "#0e0d10", material("cuoio", 0.5), 1300), "#201e22", "#0e0d10")
    objs = [o, placket, tie_o, *cuffs, legs, band, *belt_o, pockets, shoes]
    dressed(objs, body, arm)
    weights(collar, body, arm, C.collar_weights)
    return objs + [collar]


# ---------------------------------------------------------------- stracci


def frayed(c, amp, step, seed):
    """Orlo strappato: denti irregolari e qualche strappo più profondo, lungo il giro del busto o della manica."""
    if abs(c.x) > 0.22:
        t = math.atan2(c.z - ARM.z, c.y - ARM.y) * 0.057
    else:
        t = math.atan2(c.x, 0.03 - c.y) * 0.13
    n = lambda f, k: noise.noise(V((t * f, seed * 3.7 + k, 0.5)))
    saw = abs(((t / step + 0.6 * n(18, 1)) % 1) - 0.5) * 2
    return amp * (0.35 * saw + 0.65 * max(0, 0.45 + 1.3 * n(26, 2)) + 1.6 * max(0, n(9, 5) - 0.18))


def hole(tree, tone, mat_skin, p, d, r, seed, bms):
    """Buco: pelle in ombra che si vede sotto e bordo sfilacciato rialzato."""
    q, n = cast(tree, p, d)
    m, rnd = C.frame(q, n), random.Random(seed)
    N = 16
    rad = [r * (0.72 + 0.5 * rnd.random()) * (1.35 if j % 8 == seed % 5 else 1) for j in range(N)]
    wob = lambda j, k, l: (lambda h: h[0] + h[1] * l)(tree.find_nearest(m @ V((math.cos(TAU * j / N) * rad[j % N] * k * 1.25, math.sin(TAU * j / N) * rad[j % N] * k * 0.85, 0))))
    disc = grid([[wob(j, k, 0.0011) for j in range(N)] for k in (0.02, 0.6, 1.05)], close_u=True)
    bms[0].append((disc, q, r))
    out = [1.22 + 0.5 * rnd.random() for _ in range(N)]
    rag = grid([[wob(j, k(j), l) for j in range(N)] for k, l in ((lambda j: 0.80 + 0.25 * (j % 2), 0.0024), (lambda j: 1.02, 0.0036), (lambda j: 1.0 + (out[j] - 1) * 0.6, 0.0026), (lambda j: out[j], -0.0004))], close_u=True)
    bms[1].append(rag)
    for _ in range(3):
        j = rnd.randrange(N)
        a, b = wob(j, 1.0, 0.0030), wob(j, 0.25 + 0.3 * rnd.random(), 0.0050)
        bms[2].append(tube([a, (a + b) / 2 + n * 0.0015, b], 0.00055, 4, 4))


def outfit_homeless(body, arm):
    """Maglietta lurida e strappata, pantaloni rattoppati legati con la corda, scarponi sfondati e spaiati."""
    cloth = M.print_material("homeless")
    next(n for n in cloth.node_tree.nodes if n.type == "TEX_IMAGE").extension = "REPEAT"
    rag = material("straccio", 0.95)
    M.STRAIGHT["on"] = False
    keep = M.SEAMS, M.folds
    M.SEAMS = (M.armhole,)
    M.folds = lambda c, n: keep[1](c, n) * 1.9 + 0.0042 * noise.noise(V((c.x * 13, c.y * 13 + 4, c.z * 9 + c.x * 6))) * smoothstep(1.33, 1.26, c.z)
    M.neck_tree(body, 0.002, cloth)
    tear = lambda c: min((END - abs(c.x) - frayed(c, 0.018, 0.016, 1 if c.x > 0 else 2)) if abs(c.x) > 0.25 else 1, (c.z - M.HEM - frayed(c, 0.022, 0.024, 3)) if c.z < 1.0 else 1)
    o, whole = M.shirt(body, loose=0.002, opening=tear, tris=3150)
    M.SEAMS, M.folds = keep
    o.data.materials[0] = cloth
    M.uv_map(o, allover_map)
    white(o)
    # Colletto sfilacciato: ogni raggio della fettuccia si ferma a un'altezza sua.
    col, shade, edge = crew(whole, cloth, 0.0003, twotone=0.96)
    n, vs = 90, col.data.vertices
    for j in range(n):
        a = TAU * j / n
        w = lambda f, k: noise.noise(V((math.cos(a) * f, math.sin(a) * f, k)))
        k = min(1.0, max(0.12, 0.80 + 0.9 * w(9, 1.5) + (0.22 if j % 2 else -0.10) - 1.6 * max(0, w(2.2, 7.3) - 0.12)))
        foot = vs[j].co.copy()
        for i in range(1, len(vs) // n):
            v = vs[i * n + j]
            v.co = foot.lerp(v.co, k) + (v.co - foot).normalized() * 0
    M.uv_map(col, lambda k, c, q: [(0.3 + u, 0.55 + v * 0.03) for u, v in q])
    white(col, [min(1, s * 0.92) for s in shade])
    M.ARM_NAME["t"] = arm.name
    skin = chest_skin(body, edge)
    tone = skin.data.uv_layers.active.data[0].uv.copy()
    # Buchi dove li ha il disegno, più un paio dietro.
    bms, tree = ([], [], []), M.tree_of(o)
    F, B = V((0, 1, 0)), V((0, -1, 0))
    for i, (x, z, r, d) in enumerate(((-0.0715, 1.2830, 0.0115, F), (0.0560, 1.2830, 0.0135, F), (0.0878, 1.2350, 0.0085, F), (-0.1080, 1.0630, 0.0100, F), (0.0400, 0.9500, 0.0125, F), (-0.0600, 1.1750, 0.0130, B), (0.0850, 1.0200, 0.0105, B))):
        hole(tree, tone, None, (x, -0.4 if d is F else 0.4, z), d, r, i + 3, bms)
    for s, x, a, r in ((-1, 0.215, 60, 0.0110), (1, 0.270, 35, 0.0090)):
        e = V((0, -math.cos(math.radians(a)), math.sin(math.radians(a))))
        hole(tree, tone, None, V((s * x, ARM.y, ARM.z)) + e * 0.3, -e, r, 17 + s, bms)
    spots = [(q, r) for _, q, r in bms[0]]
    under = add("pelle_buchi", merge(*[b for b, _, _ in bms[0]]), skin.data.materials[0])
    lay_ = under.data.uv_layers.new(name="UVMap")
    for l in lay_.data:
        l.uv = tone
    def dark(c, nr):
        p = V((c.x, -c.z, c.y))
        q, r = min(spots, key=lambda t: (t[0] - p).length)
        k = 1 - 0.55 * smoothstep(0.35, 1.0, (q - p).length / r)
        return (k, k * 0.92, k * 0.92)
    paint(under, dark)
    ragged = paint(add("sfilacci", merge(*bms[1]), rag), lambda c, nr: [v * (0.8 + 0.5 * noise.noise(c * 60)) for v in srgb("#7d7678")])
    # Fili che pendono dagli orli.
    rnd = random.Random(4)
    edges = [v.co.copy() for v in o.data.vertices if v.co.z < M.HEM + 0.012] + [v.co.copy() for v in o.data.vertices if abs(v.co.x) > END - 0.008]
    for p in rnd.sample(edges, 20):
        s, low = (1 if p.x > 0 else -1), p.z < 1.0
        d = V((rnd.uniform(-0.3, 0.3), rnd.uniform(-0.2, 0.2), -1)) if low else V((s, rnd.uniform(-0.3, 0.3), rnd.uniform(-0.6, 0.1)))
        l = rnd.uniform(0.008, 0.020)
        bms[2].append(tube([p - d * 0.003, p + d * l * 0.5 + V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * 0.002, p + d * l], 0.0006, 3, 3))
    threads = paint(add("fili", merge(*bms[2]), rag), "#8d8688")
    legs = rags(body, rag)
    objs = [o, col, skin, under, ragged, threads, *legs]
    for x in objs:
        if x is col:
            weights(x, body, arm, collar_w)
        else:
            weights(x, body, arm)
    return objs


def rags(body, mat):
    """Pantaloni sformati con toppe cucite e fondo strappato, corda in vita, scarponi vecchi di due paia diverse."""
    base = mannequin(body, 0.0090, 8, 0.04, 1.0)

    def d(c):
        f = noise.noise(V((c.x * 9, c.y * 9, c.z * 30))) * 0.0052 * (math.exp(-(((c.z - 0.20) / 0.07) ** 2)) + math.exp(-(((c.z - 0.49) / 0.06) ** 2)) + 0.5)
        return 0.0085 + f + 0.006 * smoothstep(0.35, 0.12, c.z)

    def low(c):
        t = math.atan2(c.x - math.copysign(0.093, c.x), 0.054 - c.y) * 0.05
        w = noise.noise(V((t * 34, 1.3 if c.x > 0 else 7.7, 0)))
        return 0.128 + 0.022 * w + 0.010 * abs(((t / 0.021) % 1) - 0.5)

    dirt = [srgb(c) for c in ("#6b5d48", "#574a39", "#7f7159")]
    def tint(c, n):
        k = noise.fractal(c * 9, 1.0, 2.0, 3)
        a, b = max(0, min(1, -k * 1.5)), max(0, min(1, k * 1.2))
        mud = 0.55 * smoothstep(0.42, 0.13, c.y + 0.06 * k)
        return [(p + (q - p) * a + (r - p) * b) * (1 - mud * 0.5) for p, q, r in zip(*dirt)]
    o = K.shell(base, d, lambda c: min(0.915 - c.z, c.z - low(c)), "pantaloni", mat, "#6b5d48", 3000)
    K.fold_rim(o, 0.0030, 0.012)
    paint(o, tint)
    front, tree = K.nearest(o)
    fr = lambda x, z, l=0.0: cast(tree, (x, -0.4, z), (0, 1, 0), l)
    bk = lambda x, z, l=0.0: cast(tree, (x, 0.4, z), (0, -1, 0), l)
    out, st = [o], []
    for f, poly, color in (
        (fr, [(0.052, 0.555), (0.118, 0.548), (0.122, 0.470), (0.060, 0.462)], "#7a3f34"),
        (fr, [(-0.108, 0.745), (-0.052, 0.752), (-0.050, 0.690), (-0.104, 0.682)], "#4c5d66"),
        (fr, [(-0.118, 0.330), (-0.066, 0.338), (-0.068, 0.276), (-0.112, 0.272)], "#8a7a4a"),
        (bk, [(0.040, 0.860), (0.105, 0.852), (0.100, 0.780), (0.044, 0.790)], "#5d6a48"),
    ):
        pt = C.patch(f, poly, 0.0004, 0.0022, 0.010, 0.0012)
        out.append(paint(add("toppa", pt, mat), lambda c, n, color=color: [v * (1 + 0.35 * noise.noise(c * 40)) for v in srgb(color)]))
        cx, cz = sum(p[0] for p in poly) / 4, sum(p[1] for p in poly) / 4
        # Punti dritti a cavallo del bordo della toppa.
        for a, b in zip(poly, poly[1:] + poly[:1]):
            for i in range(5):
                x, z = a[0] + (b[0] - a[0]) * (i + 0.5) / 5, a[1] + (b[1] - a[1]) * (i + 0.5) / 5
                e = V((x - cx, z - cz))
                e = V((0, 1 if e.y > 0 else -1)) if abs(b[1] - a[1]) < abs(b[0] - a[0]) else V((1 if e.x > 0 else -1, 0))
                pts = [f(x + e.x * k, z + e.y * k, l)[0] for k, l in ((-0.0055, 0.0022), (0, 0.0036), (0.0050, 0.0006))]
                st.append(tube(pts, 0.0010, 2, 4))
    out.append(paint(add("punti", merge(*st), mat), "#cfc6b2"))
    # Scarponi: uno marrone, uno grigio, con la suola che si stacca e lo spago.
    leather, rubber = material("cuoio_opaco", 0.7), material("gomma", 0.7)
    bm = mannequin(body, 0.0065, 4, -0.02, 0.185)
    inflate(bm, lambda v: 0.0022 + 0.0022 * noise.noise(v.co * 26) + 0.0030 * smoothstep(0.028, 0.018, v.co.z))
    shoe = thin(add("scarpe", bm, leather), 2000)
    L, R, S = srgb("#5a3d2b"), srgb("#4a4a4c"), srgb("#2a2423")
    def leather_(c, n):
        k = 1 + 0.5 * noise.noise(c * 24) + 0.25 * noise.noise(c * 60)
        if c.y < 0.022:
            return S
        return [v * k for v in (L if c.x > 0 else R)]
    paint(shoe, leather_)
    t = M.tree_of(shoe)
    ties = []
    for s in (-1, 1):
        for i, y in enumerate((-0.036, -0.022, -0.008, 0.006)):
            x0 = s * lerp_table([(-0.10, 0.108), (0.02, 0.096), (0.10, 0.090)], y, soft=False)
            ties.append(tube([cast(t, (x0 + k * 0.015, y + 0.005 * k * (-1) ** i, 0.3), (0, 0, -1), 0.0018 * (1 - k * k) + 0.0006)[0] for k in (-1, -0.5, 0, 0.5, 1)], 0.0017, 6, 5))
    out += [shoe, paint(add("spago", merge(*ties), mat), "#b7a27c")]
    # Dita del piede sinistro: la punta della scarpa è aperta (calzino rosso).
    toe = []
    p = min((v.co for v in shoe.data.vertices if v.co.x > 0 and 0.03 < v.co.z < 0.05), key=lambda c: c.y).copy()
    sock = lathe([(0.0135, -0.012), (0.0150, 0.0), (0.0125, 0.0065), (0.006, 0.0095), (0, 0.0100)], (p.x, 0.036, -p.y - 0.0010), (0, 0.25, 1), 14, sx=1.25)
    ring = tube([V((p.x + math.cos(TAU * k / 12) * 0.0185, p.y + 0.004 + 0.004 * math.sin(k * 2.2), 0.036 + math.sin(TAU * k / 12) * 0.0125)) for k in range(13)], 0.0032, 20, 5)
    out += [paint(add("calzino", sock, mat), "#a8433a"), paint(add("strappo", ring, leather), "#3d2a1e")]
    return out


# ---------------------------------------------------------------- grembiule, gilet, muscoli


outfit_homeless.skin_from = 0.285


def plain_tee(body, arm, color=GREY, opening=lambda c: 1.0, loose=0.0, tris=2900, n=90):
    """Maglietta a tinta unita (senza immagine): maglia, collo, pelle dello scollo, superficie intera."""
    mat = material("cotone", 0.92)
    M.STRAIGHT["on"] = False
    whole = M.neck_tree(body, loose, mat)
    o, _ = M.shirt(body, loose=loose, opening=opening, tris=tris)
    tinted(o, color)
    c, shade, edge = crew(whole, mat, n=n)
    b, it = srgb(color), iter(shade)
    paint(c, lambda p, n: [v * k for v, k in zip(b, [next(it)] * 3)])
    M.ARM_NAME["t"] = arm.name
    return o, c, chest_skin(body, edge), whole


def slim(objs, **target):
    """Alleggerisce i pezzi che si vedono poco: nome=triangoli."""
    for o in objs:
        t = target.get(o.name.split(".")[0])
        if t:
            thin(o, t)
    return objs


def drop_faces(o, hidden):
    """Toglie le facce che stanno sempre sotto un altro capo."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(hidden(v.co) for v in f.verts)], context="FACES")
    bm.to_mesh(o.data)
    bm.free()
    return o


def joined_tree(*objs):
    bms = []
    for o in objs:
        b = bmesh.new()
        b.from_mesh(o.data)
        bms.append(b)
    bm = merge(*bms)
    t = BVHTree.FromBMesh(bm)
    bm.free()
    return t


def bow(tree, z, color, mat):
    """Fiocco dietro la vita: nodo, due asole, due code."""
    y = tree.ray_cast(V((0, 3, z)), V((0, -1, 0)))[0].y + 0.004
    m, out = Matrix.Translation((0, y, z)), []
    out.append(K.box(m, (0, 0.004, 0), (0.019, 0.013, 0.019), 0.005))
    for s in (-1, 1):
        loop = [(0, 0.004, 0), (s * 0.026, 0.013, 0.012), (s * 0.052, 0.013, 0.006), (s * 0.056, 0.007, -0.008), (s * 0.030, 0.003, -0.004), (0, 0.004, 0)]
        out.append(tube([m @ V(p) for p in loop], 0.0088, 16, 6, flat=0.18, normal=(0, 0.35, 1)))
        tail = [(0, 0.004, 0), (s * 0.014, 0.010, -0.030), (s * 0.026, 0.008, -0.070), (s * 0.030, 0.012, -0.108)]
        out.append(tube([m @ V(p) for p in tail], 0.0090, 8, 6, flat=0.16, normal=(0, 1, 0)))
    return out


def outfit_apron_abs(body, arm):
    """Grembiule con gli addominali stampati, bordo blu cucito, tascone, laccio al collo e fiocco dietro."""
    twill = material("tela", 0.9)
    print_ = M.print_material("addominali")
    blue, sky = "#3a68bd", "#4aa3dc"
    o, col, skin, whole = plain_tee(body, arm, tris=2100, n=72)
    legs = slim(M.trousers(body, **jeans("#8fa9c4", "#e0b070", 0.5)), pantaloni=1980, fondi=420, cuciture=330)
    shoes = M.sneakers(body, upper="#3a68bd", heel="#c93a34", sole="#ffffff", lace="#ffffff")
    tree, ltree = M.tree_of(o), M.tree_of(legs[0])
    # Per il drappeggio contano solo busto e gambe: le maniche in T-pose allargherebbero il telo.
    bust = o.copy()
    bust.data = o.data.copy()
    drop_faces(bust, lambda c: abs(c.x) > 0.150 and c.z > 1.13)
    btree = M.tree_of(bust)
    bpy.data.objects.remove(bust)
    TOP, LOW, N, U = 1.2700, 0.600, 32, 22
    zs = [TOP - (TOP - LOW) * i / N for i in range(N + 1)]
    A = 72
    ang = [math.radians(-110 + 220 * j / A) for j in range(A + 1)]
    R = K.drape((btree, ltree), zs, ang, 0.0062)

    def at(a, z, lift=0.0):
        i = min(N - 1e-3, max(0, (TOP - z) / (TOP - LOW) * N))
        j = min(A - 1e-3, max(0, (math.degrees(a) + 110) / 220 * A))
        i0, j0 = int(i), int(j)
        ti, tj = i - i0, j - j0
        q = (R[i0][j0] * (1 - tj) + R[i0][j0 + 1] * tj) * (1 - ti) + (R[i0 + 1][j0] * (1 - tj) + R[i0 + 1][j0 + 1] * tj) * ti + lift
        return V((math.sin(a) * q, 0.03 - math.cos(a) * q, z))

    def side(z):
        """Angolo del bordo: sulla pettorina il profilo del disegno, sotto gira sui fianchi."""
        x = lerp_table([(1.047, 0.1245), (1.169, 0.1110), (1.215, 0.1020), (1.2685, 0.0880), (1.28, 0.0860)], max(z, 1.047), soft=False)
        a = 0.2
        while a < 1.55 and at(a, max(z, 1.047)).x < x:
            a += 0.01
        return a + (math.radians(91) - a) * smoothstep(1.06, 0.93, z)

    bm = bmesh.new()
    uvl, vs, S = bm.loops.layers.uv.new("UVMap"), [], [side(z) for z in zs]
    for _ in range(2):
        S = [S[0]] + [(S[i - 1] + 2 * S[i] + S[i + 1]) / 4 for i in range(1, N)] + [S[-1]]
    for z, a in zip(zs, S):
        w = smoothstep(0.95, 0.62, z) * 0.0055
        vs.append([bm.verts.new(at(a * (-1 + 2 * j / U), z, w * math.sin(j / U * math.pi * 7 + 0.6) * (0.4 + abs(j / U - 0.5) * 1.6))) for j in range(U + 1)])
    uv = lambda c: (min(0.995, max(0.005, 0.5 + c.x / 0.40)), min(0.995, max(0.005, 1 - (1.28 - c.z) / 0.40)))
    for i in range(N):
        for j in range(U):
            f = bm.faces.new([vs[i][j], vs[i][j + 1], vs[i + 1][j + 1], vs[i + 1][j]])
            for l in f.loops:
                l[uvl].uv = uv(l.vert.co)
    apron = add("grembiule", bm, print_)
    edging = paint(add("bordi", K.rim(apron, lambda c: True, K.hem_section(0.0090, 0.0026, 0.0018), 90, 0), twill), blue)
    atree = M.tree_of(apron)
    paint(apron, "#ffffff")

    def pocket_(a0, a1, z0, z1, nu, nv):
        return grid([[at(a0 + (a1 - a0) * j / nu, z1 + (z0 - z1) * i / nv, 0.0056) for j in range(nu + 1)] for i in range(nv + 1)])
    pocket = add("tasca", pocket_(-0.80, 0.80, 0.905, 1.0535, 16, 6), twill)
    prim = paint(add("bordo_tasca", merge(K.rim(pocket, lambda c: True, K.hem_section(0.0062, 0.0018, 0.0012), 44, 0)), twill), blue)
    ptree = M.tree_of(pocket)
    seam = paint(add("cucitura_tasca", merge(K.stitches(ptree, [at(0, z, 0.006) for z in (1.044, 0.98, 0.912)], 0.0007, 0.006, 0.004)), twill), "#e8f1fa")
    paint(pocket, sky)

    # Laccio al collo: sale dagli angoli della pettorina e passa dietro la nuca, sopra il collo della maglietta.
    over = joined_tree(o, col)
    ties = []
    for s in (-1, 1):
        ties.append(K.strap(over, [(s * 0.0840, -0.07, 1.263), (s * 0.0790, -0.06, 1.290), (s * 0.0720, -0.02, 1.332), (s * 0.0700, 0.02, 1.362), (s * 0.0600, 0.062, 1.385), (s * 0.035, 0.092, 1.394), (0, 0.100, 1.395)], 0.0088, 0.0022, 0.0022, 40, cross=3, smooth=6))
        e = at(s * side(0.985), 0.985)
        ties.append(K.strap(tree, [(e.x * 0.985, e.y - 0.010, 0.985), (e.x * 0.98, e.y + 0.02, 0.986), (s * 0.085, 0.108, 0.987), (s * 0.004, 0.112, 0.987)], 0.0085, 0.0016, 0.0020, 22, cross=3))
    ties += bow(tree, 0.987, blue, twill)
    ties_o = paint(add("lacci", merge(*ties), twill), blue)
    drop_faces(o, lambda c: c.y < 0 and 0.93 < c.z < 1.235 and abs(c.x) < 0.085)
    objs = [o, col, skin, *legs, *shoes, ties_o]
    for x in objs:
        weights(x, body, arm, collar_w) if x is col else weights(x, body, arm)
    for x in (apron, edging, pocket, prim, seam):
        weights(x, body, arm, K.leg_weights)
    return objs + [apron, edging, pocket, prim, seam]


outfit_apron_abs.skin_from = 0.300


# ---------------------------------------------------------------- muscoli


STOFFA = [(0.130, 1.0), (0.170, 1.16), (0.205, 1.31), (0.250, 1.32), (0.300, 1.28), (0.340, 1.20)]
PELLE = [(0.250, 1.10), (0.318, 1.18), (0.337, 1.42), (0.352, 1.42), (0.384, 1.24), (0.425, 1.54), (0.470, 1.38), (0.530, 1.08), (0.562, 1.0)]


def chest_plates(c, n):
    """Pettorali: due piastre col solco in mezzo e lo stacco netto sotto, che risale verso l'ascella (lungo la normale)."""
    x = abs(c.x)
    front = smoothstep(-0.25, -0.75, n.y) * (1 - smoothstep(0.150, 0.185, x))
    low = 1.112 + 0.050 * max(0.0, (x - 0.055) / 0.090) ** 2 + 0.010 * max(0.0, (0.030 - x) / 0.030) ** 2
    plate = (0.50 + 0.50 * smoothstep(0.0, 0.036, x)) * (1 - 0.75 * smoothstep(0.090, 0.165, x))
    return 0.033 * plate * front * smoothstep(low - 0.014, low + 0.022, c.z) * smoothstep(1.325, 1.200, c.z)


def muscle(p, table):
    """Deforma lo spazio attorno al corpo: petto, dorsali, trapezi, spalle; `table` = quanto si gonfia il braccio."""
    p = p.copy()
    s, x = (1 if p.x > 0 else -1), abs(p.x)
    if p.z > 0.95:
        if x < 0.17:
            # Trapezi e scollo più largo.
            r = C.radial(p)
            k = 0.26 * (1 - smoothstep(0.05, 0.17, x)) * smoothstep(1.27, 1.33, p.z) * smoothstep(0.0585, 0.078, r)
            p.x *= 1 + k
            p.z += 0.010 * C.gauss(x, 0.100, 0.045) * smoothstep(1.28, 1.34, p.z) * smoothstep(0.060, 0.080, r)
        t = 1 - smoothstep(0.150, 0.235, x)
        front = smoothstep(0.045, -0.02, p.y)
        # Schiena: scapole e solco della spina; dorsali che scendono a V sulla vita.
        p.y += 0.014 * (1 - front) * C.gauss(x, 0.080, 0.05) * C.gauss(p.z, 1.21, 0.09) * t
        p.x *= 1 + 0.16 * t * C.gauss(p.z, 1.165, 0.085) * smoothstep(0.05, 0.13, x)
        w = smoothstep(1.12, 1.20, p.z)
        k = 1 + (lerp_table(table, x) - 1) * w if x > 0.13 else 1.0
        d = V((0, p.y - ARM.y, p.z - ARM.z))
        if k != 1:
            up = max(0, d.z) / max(1e-6, d.length)
            k = 1 + (k - 1) * (1 - 0.45 * up * smoothstep(0.30, 0.22, x))
            p.y, p.z = ARM.y + d.y * k, ARM.z + d.z * k
    elif 0.14 < p.z < 0.90:
        c = V((s * M.leg_x(p.z), 0.045))
        k = 1 + 0.10 * C.gauss(p.z, 0.70, 0.12) + 0.10 * C.gauss(p.z, 0.36, 0.09)
        out = p.x * s > abs(c.x)
        p.x = c.x + (p.x - c.x) * (k if out else 1)
        p.y = c.y + (p.y - c.y) * k
    p.x = abs(p.x) * s
    return p


def outfit_muscles(body, arm):
    """Maglietta tirata su un fisico da palestra: petto, spalle e braccia veri, pantaloni della tuta."""
    keep, M.folds = M.folds, chest_plates
    o, col, skin, whole = plain_tee(body, arm, tris=4300, n=80)
    M.folds = keep
    legs = slim(M.trousers(body, **chino("#7c2530")), pantaloni=2300, fondi=500)
    shoes = M.sneakers(body, upper="#f4f3f2", heel="#7c2530", sole="#ffffff", lace="#2a2a2f")
    leg, lines = M.tree_of(legs[0]), []
    for s in (-1, 1):
        lines.append(strip(leg, [(s * M.leg_x(z), 0.045, z) for z in (0.90, 0.80, 0.65, 0.50, 0.30, 0.118)], 0.0068, 0.0004, 34, 0.0012, (-s, 0, 0)))
    band = paint(add("righe", merge(*lines), material("raso", 0.45)), "#f1eeec")
    objs = [o, col, skin, *legs, band, *shoes]
    # Dietro, sotto la maglietta, i pantaloni si tolgono: seduti la bucherebbero.
    orlo = min((o.matrix_world @ v.co).z for v in o.data.vertices)
    for x in (*legs, band):
        bm = bmesh.new()
        bm.from_mesh(x.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if (c := f.calc_center_median()).z > orlo + 0.025 and c.y > 0.02], context="FACES")
        bm.to_mesh(x.data)
        bm.free()
    # Prima i pesi (sul corpo normale), poi i muscoli: vestito e braccia nude si gonfiano insieme.
    for x in objs:
        weights(x, body, arm, collar_w) if x is col else weights(x, body, arm)
    low = next(x for x in arm.children if x.type == "MESH" and x not in objs)
    for x in [*objs[:-3], low]:
        mw = x.matrix_world
        inv = mw.inverted()
        for v in x.data.vertices:
            c = mw @ v.co
            if x is low and (abs(c.x) < 0.25 or c.z < 1.0):
                continue
            v.co = inv @ muscle(c, PELLE if x is low else STOFFA)
        x.data.update()
    return objs


outfit_muscles.skin_from = 0.290


# ---------------------------------------------------------------- gilet


def nape(c):
    """> 0 fuori dallo scollo dietro: attorno al collo, e sotto la nuca sempre dentro il gilet (campo continuo)."""
    return C.radial(c) - 0.0875 + 1.2 * max(0.0, 1.340 - c.z)


def waistcoat(body, edge, mat, tris, lift=0.0185):
    """Volume del gilet sopra la maglietta, tagliato da `edge(c)`; bordi ripiegati."""
    bm = mannequin(body, 0.0085, 11, 0.80, 1.41)
    inflate(bm, lambda v: lift + 0.0035 * smoothstep(1.0, 0.88, v.co.z))
    for _ in range(6):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    cut_field(bm, lambda v: edge(v.co))
    o = thin(add("gilet", bm, mat), tris)
    return o


def round_uv(o, tile, r=0.150):
    """UV cilindriche in misura reale (metri / tile)."""
    lay_ = o.data.uv_layers.get("UVMap") or o.data.uv_layers.new(name="UVMap")
    for p in o.data.polygons:
        q = [o.data.vertices[i].co for i in p.vertices]
        a = [math.atan2(c.x, 0.03 - c.y) for c in q]
        a = [k + TAU if max(a) - k > math.pi else k for k in a]
        for l, c, k in zip(p.loop_indices, q, a):
            # Sulle spalle la stoffa è quasi in piano: lì conta quanto va indietro, non quanto sale.
            t = smoothstep(1.22, 1.33, c.z)
            lay_.data[l].uv = ((k * r * (1 - t) + c.x * t) / tile, (c.z + (c.y + 0.06) * t) / tile)
    return o


def chain(pts, n, w, l, r):
    """Catenella: maglie ovali alternate di piatto e di taglio."""
    c = catmull(pts, n)
    parts = []
    for i in range(n):
        a, b = c[i], c[i + 1]
        d = (b - a).normalized()
        s = d.cross(V((0, -1, 0))).normalized()
        if i % 2:
            s = d.cross(s).normalized()
        m = (a + b) / 2
        parts.append(tube([m + d * math.cos(TAU * k / 8) * l + s * math.sin(TAU * k / 8) * w for k in range(9)], r, 8, 3, caps=False))
    return merge(*parts)


def outfit_vest(body, arm):
    """Gilet di tweed sopra la maglietta grigia: bottoni, tasche a filetto, catenella dell'orologio, dorso di raso."""
    VZ = 1.196
    def edge(c):
        x, y, z = abs(c.x), c.y, c.z
        hole = lerp_table([(1.130, 0.30), (1.170, 0.166), (1.23, 0.146), (1.30, 0.143), (1.38, 0.140)], z) - x
        v = x - 0.0800 * max(0, (z - VZ) / 0.158) if z > VZ else 1
        t = smoothstep(0.0, 0.05, y)
        neck = v * (1 - t) + nape(c) * t
        hem_f = lerp_table([(0.0, 0.872), (0.050, 0.838), (0.140, 0.872)], x, soft=False)
        return min(hole, neck, z - (hem_f * (1 - t) + 0.872 * t), 1)
    lining = material("fodera", 0.75)
    tweed, satin, plastic, steel = M.print_material("tweed"), material("raso", 0.5), material("bottone", 0.4), material("metallo", 0.35, 0.6)
    next(n for n in tweed.node_tree.nodes if n.type == "TEX_IMAGE").extension = "REPEAT"
    keep, M.HEM = M.HEM, 0.876
    o, col, skin, whole = plain_tee(body, arm, tris=2300, n=72)
    M.HEM = keep
    drop_faces(o, lambda c: edge(c) > 0.022)
    for v, n in [(v, v.normal.copy()) for v in o.data.vertices]:
        v.co -= n * 0.006 * smoothstep(0.001, 0.012, edge(v.co)) * smoothstep(1.30, 1.24, v.co.z)
    v0 = waistcoat(body, edge, tweed, 2800)
    sheet = v0.copy()
    sheet.data = v0.data.copy()
    outer = M.tree_of(v0)
    C.hem(v0, 0.0060, 0.016)
    paint(v0, "#ffffff")
    front, back = C.regions(v0, "gilet", [lambda c: c.y - 0.040], lambda c: 0 if c.y < 0.040 else 1, {0: (tweed, "#ffffff", 0.0), 1: (lining, "#37333a", 0.0)})
    TILE = 0.15
    round_uv(front, TILE)
    ftree = joined_tree(front, back)
    F = surface(front)
    parts = []
    # Sormonto: bordo della chiusura, più filetti delle tasche.
    zs = (1.1895, 1.12, 1.04, 0.96, 0.869)
    parts.append(lay(ftree, [[(-0.0125 + (0.0055 if z > 1.18 else 0), z) for z in zs], [(-0.0118 + (0.0055 if z > 1.18 else 0), z) for z in zs], [(-0.0040, z) for z in zs], [(0.0060, z) for z in zs]], (-0.0010, 0.0022, 0.0020, 0.0002), 24))
    proj = lambda x, z, l=0.0: F(x, z, l)
    pockets = [[(0.0610, 1.1460), (0.1300, 1.1540), (0.1300, 1.1750), (0.0610, 1.1670)], [(0.0560, 1.0060), (0.1290, 1.0230), (0.1290, 1.0450), (0.0560, 1.0280)], [(-0.0560, 1.0280), (-0.1290, 1.0450), (-0.1290, 1.0230), (-0.0560, 1.0060)]]
    for q in pockets:
        parts.append(C.patch(proj, q, 0.0002, 0.0034, 0.008, 0.0014))
    trim = round_uv(paint(add("filetti", merge(*parts), tweed), "#e4e0e2"), TILE)
    darts = [strip(ftree, [(s * 0.095, 0, 1.105), (s * 0.093, 0, 1.075), (s * 0.092, 0, 1.040)], 0.0011, 0, 10, 0.0009, fine=True) for s in (-1, 1)]
    holes = [strip(ftree, [(0.0135, 0, z + 0.0006), (0.0185, 0, z), (0.0235, 0, z + 0.0006)], 0.0011, 0.0004, 4, 0.0010, fine=True) for z in (1.163, 1.110, 1.057, 1.004, 0.951, 0.898)]
    dark = paint(add("asole", merge(*darts, *holes), satin), "#1c1a1c")
    small = buttons4(ftree, [(0.0040, z) for z in (1.163, 1.110, 1.057, 1.004, 0.951, 0.898)], 0.0080, 0.0026, "#1b181a", "#4a4346", plastic)
    f = lambda x, z, l=0.0052: cast(ftree, (x, -0.4, z), (0, 1, 0), l)[0]
    links = chain([f(0.0110, 1.108, 0.0040), f(0.0180, 1.082), f(0.0300, 1.062), f(0.0450, 1.056), f(0.0600, 1.068), f(0.0720, 1.100), f(0.0780, 1.140), f(0.0800, 1.169, 0.0062)], 34, 0.0022, 0.0040, 0.00075)
    links_o = paint(add("catenella", links, steel), "#d8c9c4")
    # Martingala dietro con la fibbietta.
    bk = lambda x, z, l=0.0: cast(ftree, (x, 0.5, z), (0, -1, 0), l)[0]
    strap_ = K.strap(ftree, [bk(x, 0.985) for x in (-0.105, -0.055, 0, 0.055, 0.105)], 0.0110, 0.0010, 0.0028, 20, smooth=3, cross=3)
    strap_o = paint(add("martingala", strap_, satin), "#454049")
    q = bk(0.012, 0.985, 0.0042)
    buckle = paint(add("fibbietta", I.fibbia(C.frame(q, V((0, 1, 0))), 0.0105, 0.0125, 0.0016, 0.003), steel), "#b9bcc4")
    seam = paint(add("cucitura_dorso", strip(ftree, [(0, 0.3, z) for z in (1.32, 1.22, 1.10, 1.0, 0.885)], 0.0012, 0, 24, 0.0009, (0, -1, 0), True), satin), "#2a272d")
    legs = slim(M.trousers(body, **chino("#5b4a3a")), pantaloni=2000, fondi=430, cuciture=360)
    shoes = crisp(C.shoes(body, "#4a2c1c", "#1d1410", material("cuoio", 0.5), 1300), "#4a2c1c", "#1d1410")
    objs = [o, skin, front, back, trim, dark, *small, links_o, strap_o, buckle, seam, *legs, shoes]
    don = C.donor(sheet, body, arm)
    bpy.data.objects.remove(sheet)
    for x in objs:
        weights(x, don if x in (front, back, trim, dark, *small, links_o, strap_o, buckle, seam) else body, arm)
    C.drop(don)
    weights(col, body, arm, collar_w)
    return objs + [col]


outfit_vest.skin_from = 0.300


def thread(row, r, aim):
    """Un punto di filo grosso: tettuccio a due facce sopra tre appoggi."""
    d = (row[-1] - row[0]).normalized()
    w = d.cross(aim).normalized() * r * 1.25
    return grid([[p - w - aim * -0.0006, p - aim * r, p + w - aim * -0.0006] for p in row])


def cross_stitch(tree, pts, step, half, r, lift=0.0010, zig=0.0, aim=(0, 1, 0)):
    """Punti grossi di traverso a una linea (x, z), appoggiati con `aim`; `zig` li inclina a zig-zag."""
    c = catmull([(x, 0, z) for x, z in pts], 60)
    acc, out, nxt, k = 0.0, [], step / 2, 0
    for a, b in zip(c, c[1:]):
        l = (b - a).length
        while acc + l >= nxt:
            p = a.lerp(b, (nxt - acc) / l)
            d = (b - a).normalized()
            n = V((-d.z, 0, d.x))
            e = d * zig * (1 if k % 2 else -1)
            row = []
            for u, h in ((-1, -0.0004), (0, 0.0024), (1, -0.0004)):
                q = p + (n * half + e) * u
                row.append(cast(tree, V((q.x, 0, q.z)) - V(aim) * 0.4, aim, lift + h)[0])
            out.append(thread(row, r, V(aim)))
            nxt += step
            k += 1
        acc += l
    return out


def leaf(proj, c, ang, l, w, lift=0.0010):
    """Foglia di feltro con la nervatura: centro, angolo del gambo (gradi), lunghezza, larghezza."""
    ca, sa = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    put = lambda u, v: (c[0] + u * ca - v * sa, c[1] + u * sa + v * ca)
    prof = [(-0.5, 0.0), (-0.36, 0.30), (-0.12, 0.49), (0.14, 0.42), (0.34, 0.22), (0.5, 0.0)]
    poly = [put(u * l, v * w) for u, v in prof] + [put(u * l, -v * w) for u, v in prof[-2:0:-1]]
    veins = [tube([proj(*put(u * l, 0), lift + 0.0046)[0] for u in (-0.62, -0.3, 0.05, 0.40)], 0.0011, 4, 3)]
    for u in (-0.26, -0.04, 0.16):
        for s in (-1, 1):
            veins.append(tube([proj(*put((u + 0.17 * k) * l, s * 0.30 * w * k), lift + 0.0040)[0] for k in (0, 0.5, 1)], 0.0008, 2, 3))
    return C.patch(proj, poly, lift, 0.0036, 0.007, 0.0016), veins


def pillow(m, w, h, d, r):
    """Borsa morbida: contorno con gli angoli tondi, bombata davanti e dietro."""
    pts = C.rounded(-w / 2, w / 2, -h / 2, h / 2, r, 4)
    rows = [[m @ V((x * k, y * k, z * d)) for x, y in pts] for k, z in ((0.55, -0.52), (0.90, -0.46), (0.99, -0.25), (1.0, 0.0), (0.99, 0.25), (0.90, 0.46), (0.55, 0.52))]
    return cap(grid(rows, close_u=True), m=len(pts))


def outfit_milo(body, arm):
    """Gilet di toppe di feltro cucite a mano, bottoni grossi, foglie e chiocciola, tracolla di corteccia con la bisaccia."""
    felt, plastic, thread, bark = material("feltro", 0.9), material("bottone", 0.4), material("filo", 0.8), material("corteccia", 0.95)
    inner = lambda z: lerp_table([(1.20, 0.0290), (1.235, 0.0300), (1.255, 0.0360), (1.272, 0.0480), (1.292, 0.0640), (1.32, 0.0750), (1.36, 0.0820)], z, soft=False)
    hole = lambda z: lerp_table([(1.120, 0.30), (1.160, 0.170), (1.215, 0.146), (1.30, 0.144), (1.38, 0.142)], z, soft=False)
    def edge(c):
        x, y, z = abs(c.x), c.y, c.z
        t = smoothstep(0.0, 0.05, y)
        neck = (x - inner(z)) * (1 - t) + nape(c) * t
        return min(hole(z) - x, neck, z - 0.892, 1)
    o, col, skin, whole = plain_tee(body, arm, tris=1600, n=60)
    drop_faces(o, lambda c: edge(c) > 0.018 and c.z > 0.915)
    # La maglia che resta sotto il gilet rientra un po': piegandosi non deve spuntare.
    for v, n in [(v, v.normal.copy()) for v in o.data.vertices]:
        v.co -= n * 0.007 * smoothstep(0.001, 0.012, edge(v.co)) * smoothstep(1.30, 1.24, v.co.z)
    v0 = waistcoat(body, edge, felt, 1500, 0.0190)
    sheet = v0.copy()
    sheet.data = v0.data.copy()
    B = 0.0115
    def f_in(c):
        t = smoothstep(0.0, 0.05, c.y)
        return (abs(c.x) - inner(c.z) - B) * (1 - t) + (nape(c) - B) * t
    f_arm = lambda c: hole(c.z) - abs(c.x) - B
    f_low = lambda c: c.z - 0.892 - B
    cuts = [f_in, f_arm, f_low, lambda c: c.y - 0.045, lambda c: c.x,
            lambda c: (c.z - 1.223 - 0.02 * (c.x + 0.09)) if c.x < 0 else 1.0,
            lambda c: (c.z - 1.151) if c.x < 0 and c.y < 0.06 else 1.0,
            lambda c: (c.x + 0.1000 + 0.05 * (c.z - 1.1)) if c.x < 0 and c.z < 1.17 else 1.0,
            lambda c: (c.z - 1.099 - 0.10 * (c.x - 0.09)) if c.x > 0 else 1.0,
            lambda c: (c.z - 1.300) if c.x > 0 and c.y < 0.06 else 1.0,
            lambda c: (c.z - 1.338) if c.y < 0.06 else 1.0,
            lambda c: (c.z - 1.040) if c.y > 0.03 else 1.0,
            lambda c: (c.z - 1.190) if c.y > 0.03 else 1.0]
    def which(c):
        if f_in(c) < 0 or f_arm(c) < 0 or f_low(c) < 0:
            return "bordoS" if c.x < 0 else "bordoD"
        if c.y > 0.045:
            i = (0 if c.z > 1.190 else 1 if c.z > 1.040 else 2) * 2 + (c.x > 0)
            return ("verde", "arancio", "giallo", "rosso", "viola", "verde")[i]
        if c.z > 1.338:
            return "verde"
        if c.x < 0:
            if c.z > 1.223 + 0.02 * (c.x + 0.09):
                return "rosso"
            if c.x < -0.1000 - 0.05 * (c.z - 1.1) and c.z < 1.17:
                return "arancio"
            return "ambra" if c.z > 1.151 else "verde"
        if c.z > 1.300:
            return "rosso"
        return "arancio" if c.z > 1.099 + 0.10 * (c.x - 0.09) else "verde"
    TINTS = {"bordoS": "#e8942f", "bordoD": "#dccb2c", "rosso": "#cf2430", "ambra": "#ec8420", "arancio": "#ee6a22", "verde": "#4c9a2c", "giallo": "#e8d02c", "viola": "#94365f"}
    def grain(hx):
        b = srgb(hx)
        return lambda c, n: [v * (1 + 0.16 * noise.noise(c * 70) + 0.10 * noise.noise(c * 14)) for v in b]
    outer = M.tree_of(v0)
    C.hem(v0, 0.0065, 0.015)
    # Sotto le toppe cucite il gilet non serve: in posa spunterebbe.
    holes = [((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2) for x0, x1, z0, z1 in ((-0.1155, -0.0785, 0.9895, 1.0440), (0.0660, 0.1270, 0.9805, 1.0390))]
    under = lambda c: min(max(abs(c.x - a) - w, abs(c.z - b) - h) for a, b, w, h in holes) if c.y < 0.03 else 1.0
    bm = bmesh.new()
    bm.from_mesh(v0.data)
    M.split_field(bm, under)
    bm.to_mesh(v0.data)
    bm.free()
    drop_faces(v0, lambda c: under(c) < 0)
    pieces = C.regions(v0, "gilet", cuts, which, {k: (felt, grain(v), 0.0010 if k.startswith("bordo") else 0.0) for k, v in TINTS.items()})
    vest = K.unite("gilet", pieces)
    front = lambda x, z, l=0.0: cast(outer, (x, -0.4, z), (0, 1, 0), l)
    # Toppe in fondo: viola a sinistra, gialla a destra.
    extra = [paint(add("toppa", C.patch(front, q, 0.0004, 0.0024, 0.010, 0.0013), felt), grain(c)) for q, c in (([(-0.1230, 0.985), (-0.0740, 0.985), (-0.0740, 1.0480), (-0.1200, 1.0540)], "#94365f"), ([(0.0600, 0.975), (0.1330, 0.975), (0.1290, 1.0560), (0.0620, 1.0440)], "#e8d02c"))]
    brown, pink, ochre = [], [], []
    zz = [1.345, 1.32, 1.292, 1.272, 1.255, 1.235, 1.20, 1.10, 1.0, 0.905]
    F, BK = (0, 1, 0), (0, -1, 0)
    for s in (-1, 1):
        brown += cross_stitch(outer, [(s * (inner(z) + B), z) for z in zz], 0.0145, 0.0044, 0.0013)
        (brown if s > 0 else brown).extend(cross_stitch(outer, [(s * (hole(z) - B), z) for z in (1.345, 1.30, 1.25, 1.215, 1.185)], 0.0150, 0.0048, 0.0013))
        brown += cross_stitch(outer, [(s * 0.034, 0.9035), (s * 0.085, 0.9035), (s * 0.135, 0.9035)], 0.0155, 0.0044, 0.0013)
    pink += cross_stitch(outer, [(-0.134, 1.222), (-0.10, 1.2228), (-0.045, 1.224)], 0.0105, 0.0054, 0.0012, zig=0.0040)
    pink += cross_stitch(outer, [(-0.098, 1.151), (-0.07, 1.151), (-0.043, 1.151)], 0.0100, 0.0050, 0.0012)
    pink += cross_stitch(outer, [(-0.1025, 1.150), (-0.100, 1.10), (-0.0975, 1.058)], 0.0095, 0.0050, 0.0010, zig=0.0035)
    pink += cross_stitch(outer, [(0.044, 1.0945), (0.09, 1.099), (0.146, 1.1045)], 0.0105, 0.0054, 0.0012, zig=0.0040)
    pink += cross_stitch(outer, [(0.080, 1.300), (0.105, 1.300), (0.130, 1.300)], 0.0085, 0.0046, 0.0010, zig=0.0035)
    for z in (1.190, 1.040):
        pink += cross_stitch(outer, [(-0.13, z), (0, z), (0.13, z)], 0.0140, 0.0054, 0.0013, zig=0.0030, aim=BK)
    brown += cross_stitch(outer, [(0.0, 1.335), (0.0, 1.20), (0.0, 1.05), (0.0, 0.908)], 0.0160, 0.0054, 0.0013, aim=BK)
    for q in ([(-0.1190, 1.0530), (-0.1000, 1.0515), (-0.0750, 1.0480)], [(0.0630, 1.0440), (0.095, 1.0500), (0.1280, 1.0555)], [(0.0610, 1.040), (0.0605, 1.01), (0.0600, 0.980)], [(-0.0740, 1.044), (-0.0740, 1.015), (-0.0740, 0.988)]):
        ochre += cross_stitch(outer, q, 0.0110, 0.0046, 0.0011, 0.0022)
    st = [paint(add("punti", merge(*b), thread), c) for b, c in ((brown, "#7d5a3c"), (pink, "#b8447a"), (ochre, "#c79a55"))]
    # Bottoni grossi legati con lo spago.
    big, knots = [], []
    for x, z, rr, c in ((-0.0640, 1.2200, 0.0180, "#f0d818"), (-0.0650, 1.1260, 0.0168, "#b8386c"), (0.0640, 1.1290, 0.0182, "#d9222e")):
        big += buttons4(outer, [(x, z)], rr, 0.0036, "#3a2620", c, plastic)
        p, n = cast(outer, (x, -0.4, z), (0, 1, 0), 0.0036)
        m = C.frame(p, (n + V((0, -0.6, 0))).normalized())
        e = rr * 0.24
        for a, b in (((-e, -e), (e, e)), ((-e, e), (e, -e))):
            knots.append(tube([m @ V((a[0], a[1], 0.0022)), m @ V((0, 0, 0.0042)), m @ V((b[0], b[1], 0.0022))], 0.0013, 4, 5))
    leaves, veins = [], []
    for c, ang, l, w, tint in (((-0.1080, 1.1660), -66, 0.074, 0.044, "#8ea12f"), ((0.1060, 1.2420), 80, 0.052, 0.038, "#5fa03a"), ((0.1270, 1.1980), 12, 0.046, 0.034, "#c9732c"), ((0.1140, 1.1470), -72, 0.054, 0.040, "#de8026")):
        bm, v = leaf(front, c, ang, l, w)
        leaves.append(paint(add("foglia", bm, felt), grain(tint)))
        veins += v
    cx, cz, rs = 0.0930, 1.1930, 0.0245
    snail = paint(add("chiocciola", C.patch(front, [(cx + math.cos(TAU * k / 22) * rs, cz + math.sin(TAU * k / 22) * rs) for k in range(22)], 0.0040, 0.0036, 0.009, 0.0014), felt), "#e0cd98")
    sp = []
    for k in range(41):
        a, q = TAU * 2.9 * k / 40, 0.0015 + (rs - 0.0045) * k / 40
        sp.append(front(cx + math.cos(a) * q, cz + math.sin(a) * q, 0.0078)[0])
    spiral = paint(add("spirale", tube(sp, 0.0017, 36, 3), felt), "#a5783f")
    veins_o = paint(add("nervature", merge(*veins, *knots), thread), "#6b4a2c")
    # Tracolla di corteccia dalla spalla al fianco, con la bisaccia.
    vt = joined_tree(o, vest)
    lt = None
    belt_, rows = I.tracolla((vt,), (0.1120, 1.352), (-0.1420, 0.915), 0.0130, 0.0024, 0.0036, 56)
    strap_o = add("tracolla", belt_, bark)
    def barky(c, n):
        k = noise.noise(V((c.x * 26 + c.y * 26, c.y * 9, c.z * 26))) + 0.6 * noise.noise(c * 90)
        b = srgb("#6b4a35")
        return [v * (1 + 0.38 * k) for v in b]
    paint(strap_o, barky)
    legs = slim(M.trousers(body, **chino("#6e5230")), pantaloni=1900, fondi=420, cuciture=360)
    lt = M.tree_of(legs[0])
    ltree = lambda x, z, l=0.0: cast(lt, (x, -0.4, z), (0, 1, 0), l)
    knee = paint(add("toppa", C.patch(ltree, [(0.050, 0.545), (0.120, 0.540), (0.116, 0.455), (0.054, 0.460)], 0.0004, 0.0024, 0.010, 0.0013), felt), grain("#4c9a2c"))
    ks = []
    for a, b in (((0.052, 0.542), (0.118, 0.538)), ((0.056, 0.462), (0.114, 0.457)), ((0.052, 0.535), (0.055, 0.468)), ((0.118, 0.533), (0.115, 0.463))):
        ks += cross_stitch(lt, [a, tuple((p + q) / 2 for p, q in zip(a, b)), b], 0.0125, 0.0048, 0.0011, 0.0014)
    ks_o = paint(add("punti", merge(*ks), thread), "#e8d02c")
    # Bisaccia sul fianco.
    p = cast(joined_tree(vest, o, legs[0]), (-0.5, 0.020, 0.865), (1, 0, 0), 0.0)[0]
    m = C.frame(V((p.x - 0.018, 0.020, 0.850)), V((-1, -0.12, 0)))
    bag = [pillow(m, 0.092, 0.082, 0.030, 0.016)]
    flap = [pillow(m @ Matrix.Translation((0, 0.0190, 0.0030)), 0.098, 0.050, 0.032, 0.012)]
    bag_o = paint(add("bisaccia", merge(*bag), bark), barky)
    flap_o = paint(add("patta", merge(*flap), bark), lambda c, n: [v * 0.74 for v in barky(c, n)])
    bt = m @ Matrix.Translation((0, -0.001, 0.0212))
    clasp = paint(add("bottone_bisaccia", local(bt, [(0.0078, -0.002), (0.0086, 0.0010), (0.0074, 0.0032), (0.005, 0.0020), (0, 0.0020)], 14), plastic), "#f0d818")
    shoes = [crisp(I.scarpe(body, "#4f7a2e", "#3a2618", felt, 1200, 0.0035, 0.155), "#4f7a2e", "#5a3d28", 0.021)]
    slim([o, *shoes], maglietta=3000, scarpe=1400)
    # Gilet e cose cucite prendono i pesi dallo stesso telo intero: si piegano insieme.
    don = C.donor(sheet, body, arm, rounds=4)
    bpy.data.objects.remove(sheet)
    sewn = [vest, *st, *big, *leaves, *extra, snail, spiral, veins_o]
    objs = [o, skin, *sewn, strap_o, *legs, knee, ks_o, *shoes]
    for x in objs:
        weights(x, don if x in sewn or x is strap_o else body, arm)
    C.drop(don)
    for x in (bag_o, flap_o, clasp):
        weights(x, body, arm, lambda c: {"Hips": 1.0})
    weights(col, body, arm, collar_w)
    return objs + [bag_o, flap_o, clasp, col]


outfit_milo.skin_from = 0.300


# ---------------------------------------------------------------- Olianti


def on_head(objs, arm, body):
    """Pezzi modellati in unità della testa -> al loro posto, legati all'osso della testa."""
    for o in objs:
        o.data.transform(I.MH)
        weights(o, body, arm, I.SOLO_TESTA)
    return objs


def back_cap():
    """Berretto da baseball messo al contrario: arco con la linguetta arancione davanti, visiera dietro."""
    twill, plastic, ink = material("tela_berretto", 0.9), material("bottone", 0.4), material("scritta", 0.7)
    dark = "#2c2a31"
    shell_ = H.guscio([(0.278, 0.396, 0.105, 0.338, 0.030, 0.462), (0.335, 0.388, 0.200, 0.342, 0.150, 0.470), (0.415, 0.362, 0.330, 0.326, 0.310, 0.445), (0.490, 0.292, 0.450, 0.270, 0.440, 0.350), (0.545, 0.170, 0.530, 0.160, 0.525, 0.205), (0.562, 0, 0.562, 0, 0.562, 0)])
    arch = H.poligono([(math.cos(math.radians(a)) * 0.146, 0.310 + math.sin(math.radians(a)) * 0.128) for a in range(0, 181, 12)] + [(-0.146, 0.10), (0.146, 0.10)])
    def field(u, v):
        p = H.app(shell_(u, v))
        return -arch(p.x, p.y) if p.z > 0 else 0.2
    seams = (0.0, math.pi / 3, -math.pi / 3, 2 * math.pi / 3, -2 * math.pi / 3, math.pi)
    def h(u, v, c):
        d = min(abs(math.remainder(u - a, TAU)) for a in seams) * max(0.05, math.cos(v * math.pi / 2))
        return -0.0035 * math.exp(-((d / 0.010) ** 2)) * smoothstep(1.0, 0.9, v) + 0.003 * noise.noise(c * 5)
    us = sorted({round(k, 5) for k in H.passi(-math.pi, math.pi, 34) + [a + e for a in seams for e in (-0.03, 0, 0.03) if -math.pi <= a + e <= math.pi]})
    crown = H.mappa("berretto", twill, us, H.passi(0, 1, 8), H.rilievo(shell_, h), dark, campo=field, spessore=0.012, interno="#1d1b21", orlo="#211f25")
    # Linguetta di plastica: segue la fronte da un lato all'altro dell'arco.
    def tongue(u, v):
        a, y = u * 0.45, 0.284 + 0.066 * v
        w = H.quota(shell_, a, max(y, shell_(a, 0).z), 0, 0.6)
        p = shell_(a, w)
        return p + H.normale(shell_, a, w, None) * 0.004
    tab_ = H.mappa("linguetta", plastic, H.passi(-1, 1, 20), [0, 0.08, 0.5, 0.92, 1], tongue, "#e8762a", spessore=0.010, orlo="#c95f1c", lim=None)
    def lay_text(x, y):
        u, v = x / 0.178, 0.5 + y / 0.072
        return tongue(u, v), H.normale(tongue, u, v, None)
    text = paint(add("scritta_berretto", H.applica(H.scritta("www.beta-tools.com", 0.0240, "arialbd.ttf", 0.0, 1), lay_text, 0.0022, fianchi=False), ink, smooth=False), "#3a2418")
    # Fori sulla linguetta e occhielli.
    dots = []
    for a in (0.62, 1.35, 2.62):
        for s in (-1, 1):
            w = H.quota(shell_, s * a, 0.452)
            p, n = H.app(shell_(s * a, w)), H.app(H.normale(shell_, s * a, w, (0, 1)))
            dots.append(lathe([(0.0145, -0.003), (0.0155, 0.003), (0.0120, 0.0062), (0.0062, 0.0045), (0, 0.0045)], tuple(p), tuple(n), 9))
    p = H.app(shell_(0, 1))
    dots.append(lathe([(0.030, -0.004), (0.030, 0.004), (0.022, 0.013), (0, 0.017)], tuple(p), (0, 1, 0), 16))
    orange = paint(add("occhielli", merge(*dots), plastic), "#e8762a")
    # Visiera dietro: parte dal bordo della cupola, scende e si incurva.
    def bill(u, v):
        a = math.pi + u * 0.98
        q = H.app(shell_(a, 0.02))
        L = 0.300 * max(0.0, 1 - abs(u) ** 2.6) ** 0.75
        k = v * L
        return P(q.x * (1 + 0.10 * v * (1 - abs(u))), q.y + 0.012 - 0.16 * k - 0.35 * k * k - 0.070 * (abs(u) ** 2) * v + 0.0, q.z + 0.012 - k)
    visor = H.mappa("visiera", twill, H.passi(-1, 1, 22), H.passi(0, 1, 5), bill, dark, spessore=0.016, interno="#e8762a", orlo="#211f25", lim=None, verso=-1)
    st = []
    for t in (0.30, 0.55, 0.80):
        st.append(tube([bill(u, t) + V((0, 0, 0.0012)) for u in H.passi(-0.86, 0.86, 12)], 0.0022, 14, 3))
    # Cuciture fra gli spicchi.
    for a in seams[1:]:
        st.append(tube([H.rilievo(shell_, h)(a, v) for v in H.passi(0.02, 0.97, 8)], 0.0034, 9, 3))
    lines = paint(add("impunture_visiera", merge(*st), twill), "#47444f")
    return [H.unisci("berretto", [crown, visor]), tab_, text, orange, lines]


def dark_glasses():
    """Montatura rettangolare scura, un po' lucida, con le lenti chiare."""
    pl = material("acetato_scuro", 0.35)
    z = lambda x: G.zlente(x, 0.430)
    shape = [(-0.128, 0.060), (-0.090, 0.086), (0.0, 0.090), (0.090, 0.088), (0.128, 0.066), (0.126, 0.0), (0.108, -0.066), (0.060, -0.092), (-0.030, -0.094), (-0.092, -0.076), (-0.122, -0.012)]
    sec = [(-0.009, -0.010), (-0.010, 0.006), (-0.005, 0.011), (0.009, 0.011), (0.014, 0.006), (0.014, -0.008), (0.008, -0.012)]
    parts, lens = [], []
    for s in (-1, 1):
        out = G.chiusa([(s * (x + 0.170), y + G.DY + 0.010) for x, y in shape], 32)
        parts.append(G.cerchio(out, sec, z))
        lens.append(G.vetro([(s * 0.170 + (x - s * 0.170) * 0.965, G.DY + (y - G.DY) * 0.965) for x, y in out], z, 0.010, ks=(1, 0.66, 0.33, 0.02)))
        y = 0.066 + G.DY
        parts.append(G.listello([(s * 0.284, y, z(0.285)), (s * 0.312, y + 0.004, z(0.31) - 0.002), (s * 0.334, y, z(0.33) - 0.018), (s * 0.343, y - 0.004, z(0.33) - 0.045)], lambda t: 0.023 - 0.004 * t, 0.018, base=-0.008))
        parts.append(tube([P(s * 0.336, y - 0.004, z(0.33) - 0.02), P(s * 0.341, y - 0.008, 0.28), P(s * 0.340, 0.048, 0.08), P(s * 0.340, 0.062, -0.03), P(s * 0.336, 0.030, -0.10), P(s * 0.322, -0.06, -0.145)], lambda t: 0.019 - 0.008 * smoothstep(0, 0.6, t), n=12, sides=6, flat=0.42, normal=P(1, 0, 0)))
        parts.append(tube([P(s * 0.046, 0.000 + G.DY, 0.420), P(s * 0.040, -0.024 + G.DY, 0.408)], lambda t: 0.009, n=4, sides=6))
    parts.append(tube([P(-0.050, 0.052 + G.DY, 0.428), P(-0.018, 0.068 + G.DY, 0.434), P(0.018, 0.068 + G.DY, 0.434), P(0.050, 0.052 + G.DY, 0.428)], 0.0135, n=12, sides=8))
    frame = paint(add("montatura", merge(*parts), pl), "#40373f")
    return [frame, paint(add("lenti", merge(*lens), material("vetro", 0.08, 0, 0.2, "#dfeaf0")), "#dfeaf0")]


def costume_olianti(body, arm):
    """Maglietta «un'ora sola ti vorrei», pantaloni da officina, berretto al contrario e occhiali scuri."""
    legs = jeans("#3c3d44", "#e8762a", 0.45)
    objs = light_dress(2300, body, arm, "olianti", logo_map(), legs, dict(upper="#33323a", heel="#e8762a", sole="#26252a", lace="#e8762a"))
    slim(objs, maglietta=4300, pantaloni=2100, fondi=460, cuciture=320, lacci=440, scarpe=2400)
    # Tasca da lavoro sulla coscia, con la patta.
    lt = M.tree_of(by_name(objs, "pantaloni"))
    side = lambda y, z, l=0.0, s=1: cast(lt, (s * 0.5, y, z), (-s, 0, 0), l)
    cargo, flaps = [], []
    for s in (-1, 1):
        f = lambda y, z, l=0.0, s=s: side(y, z, l, s)
        cargo.append(C.patch(f, [(-0.004, 0.560), (0.084, 0.560), (0.084, 0.665), (-0.004, 0.665)], 0.0004, 0.0052, 0.012, 0.0022))
        flaps.append(C.patch(f, [(-0.008, 0.640), (0.088, 0.640), (0.088, 0.674), (-0.008, 0.674)], 0.0050, 0.0030, 0.012, 0.0014))
    denim = material("denim", 0.95)
    extra = dressed([paint(add("tasconi", merge(*cargo), denim), "#44454d"), paint(add("patte", merge(*flaps), denim), "#4c4d56")], body, arm)
    return objs + extra + on_head(back_cap() + dark_glasses(), arm, body)


costume_olianti.skin_from = 0.300


# ---------------------------------------------------------------- elenco

PIECES = {f.__name__: f for f in (
    tee("ce", "ce", chino("#5c6140"), dict(upper="#26262a", heel="#a3241f", sole="#26262a", lace="#d9d4c8")),
    tee("tshirt", "tshirt", jeans("#4f7fae", "#f2c04a", 0.6), dict(upper="#f0b73a", heel="#dd5648", toe="#fbf6ee", lace="#ffffff")),
    tee("tshirt_iqos", "iqos", chino("#39415a"), dict(upper="#f4f3f2", heel="#35c3cb", sole="#ffffff", lace="#35c3cb")),
    tee("bandit", "bandit", jeans("#232227", "#4a4852", 0.25), dict(upper="#222126", heel="#e6dfdc", sole="#efeae6", lace="#efeae6"), stripes_map, more=bandana, tris=2500, straight=True, collar_uv=lambda u, v: (0.5, (1.262 - STRIPE_LOW) / STRIPE_H), twotone=0.85),
    tee("palermo", "palermo", chino("#1d1c21"), dict(upper="#1f1e23", heel="#e085b4", sole="#f3f0ee", lace="#e085b4"), pink_map, more=badge, collar_uv=lambda u, v: (0.5, 0.75)),
    outfit_polo_white,
    outfit_nostalgia,
    outfit_tecno_camicia,
    outfit_homeless,
    outfit_apron_abs,
    outfit_muscles,
    outfit_vest,
    outfit_milo,
    costume_olianti,
)}


# Oggetti che non prendono l'ombra di contatto (trasparenti).
def ao(objs, blockers=(), *a, **k):
    solid = [o for o in objs if not o.name.startswith(("lenti", "trasparente"))]
    M.soft_ao(solid, [b for b in blockers if b in solid or b not in objs], *a, **k)


if __name__ == "__main__":
    vestiti.preview = M.lit_preview
    vestiti.bake_ao = ao
    run_vestiti(PIECES)
