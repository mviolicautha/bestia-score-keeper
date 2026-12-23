"""
Giacche, felpe e costumi della prima serie rifatti come geometria vera (metri, T-pose).

  blender -b -t 2 --factory-startup -P vecchie_giacche.py -- <cartella-uscita> <cartella-anteprime|-> [vestito …]

Le stampe stanno in stampe/vecchie_giacche/ (disegna.mjs le ridisegna). I capi comuni vengono da casual, costumi e magliette.
"""
import math
import os
import random
import sys

import numpy as np
from mathutils.kdtree import KDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import casual as ca  # noqa: E402
import costumi as co  # noqa: E402
import costumi_interi as ci  # noqa: E402
import magliette as ma  # noqa: E402
import vestiti  # noqa: E402
from vestiti import *  # noqa: E402,F403

STAMPE = os.path.join(HERE, "stampe", "vecchie_giacche")
ca.STAMPE = STAMPE  # printed() e chest_print() leggono e salvano qui
V, TAU = Vector, 2 * math.pi
shell, rim, hem_section, ribbed, strap, tube_ = ca.shell, ca.rim, ca.hem_section, ca.ribbed, ca.strap, tube
gauss, radial = co.gauss, co.radial


# ---------------------------------------------------------------- attrezzi


def stampa(nome, rough=0.9, ripeti=False):
    m = image_material("stampa_vg_" + nome, os.path.join(STAMPE, f"stampa_{nome}.png"), rough)
    next(n for n in m.node_tree.nodes if n.type == "TEX_IMAGE").extension = "REPEAT" if ripeti else "EXTEND"
    return m


def uv_giro(o, f, mat):
    """UV per faccia: f(centro, normale, [punti]) -> [(u, v)…]; base bianca, la tinta è nella stampa."""
    me = o.data
    lay = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        for li, q in zip(p.loop_indices, f(p.center, p.normal, [me.vertices[i].co for i in p.vertices])):
            lay.data[li].uv = q
    me.materials.clear()
    me.materials.append(mat)
    return paint(o, "#ffffff")


def zip_aperta(front, gap, z0, z1, n=11, passo=0.0052, r=0.0021, dentro=0.0030, su=()):
    """Denti della cerniera lungo i due bordi di un capo aperto; `su` = punti (lato destro) dove prosegue nel colletto."""
    out = []
    for s in (-1, 1):
        pts = [front(s * (gap(z) + 0.0012), z, 0.0004)[0] for z in (z0 + (z1 - z0) * i / n for i in range(n + 1))]
        pts += [V((s * p.x, p.y, p.z)) for p in su]
        pts = [p + V((-s * dentro, 0.0006, 0)) for p in pts]
        ln = sum((a - b).length for a, b in zip(pts, pts[1:]))
        k = int(ln / passo) * 2
        out.append(tube(pts, lambda t, k=k: r if round(t * k) % 2 else r * 0.55, k, 4))
    return merge(*out)


def vita_alta(o):
    """Sotto un capo lungo i pantaloni non si vedono: via il di sopra, così seduti non buca."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z > 0.90], context="FACES")
    bm.to_mesh(o.data)
    bm.free()


def peso_colletto(c):
    k = 0.3 * smoothstep(1.35, 1.41, c.z)
    return {"Spine": 1 - k, "neck": k + 1e-4}


def pesa(body, arm, objs, colletti=()):
    for x in objs:
        weights(x, body, arm)
    for x in colletti:
        weights(x, body, arm, peso_colletto)
    return [*objs, *colletti]


# ---------------------------------------------------------------- abiti


def scollo(vz, half=0.074, top=1.355):
    """Mezza larghezza dello scollo a V profondo."""
    return lambda z: half * max(0.0, (z - vz) / (top - vz)) ** 0.80


def rever_giacca(fuori_, vz, color, mat, punta=(0.129, 1.262)):
    """Bavero largo fino al bottone, con l'intaglio, e colletto che gira dietro il collo (come costumi.jacket_collar)."""
    v, parts = scollo(vz), []
    def top(x, z, l):
        for k in range(12):
            p, n = fuori_(x + math.copysign(0.0008 * k, x), z)
            if p.y < 0.045:
                break
        return V((x, p.y, z)) + n * l
    for s in (-1, 1):
        rows, n = [], 20
        for i in range(n + 1):
            t = i / n
            z = vz - 0.004 + (1.277 - vz) * t
            xo = lerp_table([(0, 0.004), (0.10, 0.030), (0.55, 0.090), (0.88, 0.1225), (1, punta[0])], t, soft=False)
            row, xi = [], v(z) - 0.0012
            for k, l in ((0.0, -0.001), (0.0, 0.0052), (0.08, 0.0078), (0.35, 0.0070), (0.7, 0.0054), (0.97, 0.0042), (1.0, 0.0010)):
                row.append(top(s * (xi + (max(xi + 0.004, xo) - xi) * k), z - (1.277 - punta[1]) * smoothstep(0.35, 1, k) * t**3, l))
            rows.append(row)
        parts.append(grid(rows))
    st = {
        0: [(v(1.268), 1.268, -0.001), (v(1.268) - 0.0010, 1.270, 0.0086), (0.082, 1.2745, 0.0080), (0.111, 1.2875, 0.0044), (0.1115, 1.2875, 0.0010)],
        1: [(v(1.322) + 0.001, 1.322, -0.001), (v(1.322) - 0.0005, 1.326, 0.0080), (0.090, 1.324, 0.0075), (0.121, 1.319, 0.0040), (0.1215, 1.319, 0.0010)],
    }
    fix = {
        2: ((0.0735, 0.012, 1.352), (0.0755, 0.012, 1.376), (0.098, 0.012, 1.372), (0.124, 0.012, 1.352), (0.1245, 0.012, 1.350)),
        3: ((0.052, 0.080, 1.352), (0.056, 0.086, 1.384), (0.069, 0.100, 1.378), (0.080, 0.118, 1.345), (0.080, 0.118, 1.343)),
        4: ((0, 0.100, 1.350), (0, 0.1065, 1.386), (0, 0.119, 1.378), (0, 0.124, 1.338), (0, 0.124, 1.336)),
    }
    key = lambda s, k: [top(s * x, z, l) for x, z, l in st[k]] if k < 2 else [V((s * x, y, z)) for x, y, z in fix[k]]
    keys = [key(-1, k) for k in range(5)] + [key(1, k) for k in (3, 2, 1, 0)]
    cols, rows = [catmull([k[c] for k in keys], 40) for c in range(5)], []
    for i in range(41):
        A, B, C, D, E = (col[i] for col in cols)
        sn = lambda p, l, keep=False: co.snap(fuori_, p, l, keep)
        rows.append([A, B, sn(B.lerp(C, 0.4) + V((0, 0, 0.0015)), 0.0085, True), sn(C, 0.0078, True), sn(C.lerp(D, 0.6), 0.0062, True), sn(D, 0.0050), sn(E, 0.0005)])
    parts.append(grid(rows))
    return paint(add("bavero", merge(*parts), mat), color)


def abito(body, arm, lana, giacca_c, bavero_c, cravatta_c, scarpe_c, suola_c, vz=0.998, low=0.812, dopo=None):
    """Giacca a due bottoni, camicia bianca, cravatta. `dopo(coat, lapel, tie, legs)` veste i pezzi di una stampa."""
    cotton, silk, leather = material("cotone", 0.9), material("raso", 0.45), material("cuoio", 0.32)
    base = mannequin(body, 0.0095, 10, 0.78, 1.40)
    v = scollo(vz)
    # Camicia: solo dentro lo scollo e attorno al collo.
    bm = inflate(base.copy(), lambda w: 0.007)
    cut_field(bm, lambda w: min(v(w.co.z) + 0.003 + 0.023 * smoothstep(vz, vz + 0.09, w.co.z) - abs(w.co.x) if w.co.y < 0.03 else min(0.105 - radial(w.co), w.co.z - 1.315), radial(w.co) - 0.0585 if w.co.z > 1.30 else 1, w.co.z - vz - 0.010))
    shirt = paint(thin(add("camicia", bm, cotton), 1100), "#f3f1f4")
    chest = surface(shirt)
    vecchio, co.vee = co.vee, scollo
    coat = co.jacket(base, lana, giacca_c, vz, low, 5200, cutaway=0.90)
    co.vee = vecchio
    top = surface(coat)
    lapel = rever_giacca(top, vz, bavero_c, lana)
    tie = co.necktie(chest, cravatta_c, silk, 1.005)
    for w in tie.data.vertices:
        w.co.z += 0.007 * smoothstep(1.20, 1.28, w.co.z)
    collar = co.shirt_collar("#f3f1f4", cotton)
    legs = co.trousers(body, giacca_c, lana, low=0.080)
    if dopo:
        dopo(coat, lapel, tie, legs)
    seams = [co.seam_ring(top, s * 0.158, lean=-0.006) for s in (-1, 1)]
    dark = [
        ribbon(top, [(0.0035, 0.994), (0.004, 0.96), (0.004, 0.905)], 0.0015, -0.0006, 12, 0.0014),
        co.patch(top, [(-0.119, 0.925), (-0.056, 0.918), (-0.055, 0.893), (-0.120, 0.900)], 0, 0.0024),
        co.patch(top, [(0.056, 0.918), (0.119, 0.925), (0.120, 0.900), (0.055, 0.893)], 0, 0.0024),
        co.patch(top, [(0.098, 1.150), (0.136, 1.156), (0.136, 1.169), (0.098, 1.163)], 0, 0.0020, 0.006),
    ]
    trims = paint(add("tasche", merge(*seams, *dark), lana), bavero_c)
    btn = [button(top, -0.002, z, 0.0088, 0.0004) for z in (0.982, 0.914)]
    for s in (-1, 1):
        for x in (0.532, 0.545, 0.558):
            h = top.tree.ray_cast(V((s * x, 0.4, 1.262)), V((0, -1, 0)))
            if h[0]:
                btn.append(lathe([(0.0046, -0.001), (0.0050, 0.0012), (0.0036, 0.0022), (0, 0.0014)], (h[0].x, h[0].z, -h[0].y), (h[1].x, h[1].z, -h[1].y), 9))
    btn_o = paint(add("bottoni", merge(*btn), material("corno", 0.4)), suola_c)
    objs = [coat, shirt, lapel, co.cuffs_under("#f3f1f4", cotton), legs, co.shoes(body, scarpe_c, suola_c, leather)]
    don = co.donor(coat, body, arm)
    for i, o in enumerate(objs):
        weights(o, don if i in (0, 1, 2) else body, arm)
    for o in (trims, btn_o, tie):
        weights(o, don, arm)
    co.drop(don)
    weights(collar, body, arm, co.collar_weights)
    return objs + [trims, btn_o, collar, tie], top


def outfit_suit(body, arm):
    """Abito blu, camicia bianca, cravatta bordeaux, scarpe marroni."""
    return abito(body, arm, material("lana", 0.92), "#26345f", "#2b3a69", "#5c1f2f", "#5a3524", "#2a1712")[0]


PASSO = 0.0135  # distanza tra le righe del gessato (m)


def torso_u(c, n, seg, davanti=None):
    """Svolge il busto: davanti e dietro conta x, sui fianchi y. Le righe scendono dritte e girano senza stirarsi."""
    X0, D, yf = 0.142, 0.17 * 0.75, -0.030
    ax = c.x * seg
    piano = ax if (n.y < 0 if davanti is None else davanti) else 2 * X0 + D - ax
    lato = X0 + (c.y - yf) * 0.75
    h = math.hypot(n.x, n.y)
    k = smoothstep(0.30, 0.68, abs(n.y) / h) if h > 0.25 else 1.0
    return seg * (lato * (1 - k) + piano * k)


def giro_spalla(c):
    """Linea del giromanica (positiva sulla manica)."""
    return abs(c.x) - 0.158 + 0.006 * max(-1, min(1, (c.z - 1.27) / 0.06)) if c.z > 1.16 else 1.0


def gessato(o, mat, kind):
    """Righe del gessato secondo il pezzo: giacca (busto e maniche) o pantaloni."""
    me = o.data
    vn = {i: v.normal.copy() for i, v in enumerate(me.vertices)}
    giro = PASSO * round((4 * 0.142 + 2 * 0.17 * 0.75) / PASSO)
    fit = giro / (4 * 0.142 + 2 * 0.17 * 0.75)
    lay = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        c, us = p.center, []
        seg = 1 if c.x > 0 else -1
        braccio = kind == "giacca" and giro_spalla(c) > 0 and c.z > 1.16
        for vi in p.vertices:
            q = me.vertices[vi].co
            if braccio:
                us.append(math.atan2(q.z - 1.277, q.y - 0.037) / TAU * 23)
            elif kind == "giacca":
                us.append(torso_u(q, vn[vi], seg, c.y < 0.055) * fit / PASSO)
            else:
                cx = seg * ma.leg_x(q.z)
                us.append(math.atan2(q.x - cx, q.y - lerp_table([(0.1, 0.058), (0.5, 0.040), (0.85, 0.030)], q.z)) / TAU * 32)
        per = 23 if braccio else 32
        if braccio or kind != "giacca":
            m = max(us)
            us = [u + per if m - u > per / 2 else u for u in us]
        for li, u in zip(p.loop_indices, us):
            lay.data[li].uv = (u + 0.5, 0.5)
    me.materials.clear()
    me.materials.append(mat)
    return paint(o, "#ffffff")


def outfit_tecno_outfit(body, arm):
    """Gessato antracite, camicia bianca, cravatta blu a righe verdi, azzurre e arancio."""
    righe, seta = stampa("gessato", 0.9, True), stampa("cravatta", 0.5, True)

    def veste(coat, lapel, tie, legs):
        bm = bmesh.new()
        bm.from_mesh(coat.data)
        co.slice_field(bm, giro_spalla)
        co.slice_field(bm, lambda c: c.y - 0.055 if abs(c.x) < 0.16 else 1.0)
        bm.to_mesh(coat.data)
        bm.free()
        gessato(coat, righe, "giacca")
        gessato(legs, righe, "pantaloni")
        # Rever: righe parallele al bordo di fuori; colletto: righe di traverso.
        me = lapel.data
        lay = me.uv_layers.new(name="UVMap")
        uv = {}
        for i, v in enumerate(me.vertices):
            if i < 2 * 21 * 7:
                r, k = divmod(i % (21 * 7), 7)
                bordo = me.vertices[i - k + 6].co
                uv[i] = (bordo - v.co).length / PASSO + 0.25
            else:
                r, k = divmod(i - 2 * 21 * 7, 7)
                uv[i] = (r - 20) * 0.62 + 0.5
        for l in me.loops:
            lay.data[l.index].uv = (uv[l.vertex_index], 0.5)
        me.materials.clear()
        me.materials.append(righe)
        paint(lapel, "#ffffff")
        # Cravatta: righe oblique, sul nodo un po' più ripide.
        def m(c, n, pts):
            a = math.radians(42 if max(p.z for p in pts) > 1.2945 else 38)
            return [(0.5, (p.x * math.sin(a) + p.z * math.cos(a)) / 0.0885) for p in pts]
        uv_giro(tie, m, seta)

    objs, top = abito(body, arm, material("lana", 0.92), "#2b2c35", "#30313b", "#1f2a4a", "#1c1a1d", "#0e0d10", dopo=veste)
    return objs


# ---------------------------------------------------------------- giacche aperte


def giacca_aperta(base, mat, color, gap, d, low, cuff, tris=3600, nuca=0.081, soft=1):
    """Capo aperto davanti: d(c, x, braccio) = spessore; orli ripiegati. Torna il capo e la sua superficie."""

    def dd(c):
        x = abs(c.x)
        return d(c, x, smoothstep(0.16, 0.22, x))

    def edge(c):
        x = abs(c.x)
        neck = min(x - gap(c.z) if c.y < 0.03 else 1, radial(c) - nuca if c.z > 1.30 else 1)
        return min(neck, c.z - low(c) if callable(low) else c.z - low, cuff - x)

    coat = shell(base, dd, edge, "giacca", mat, color, tris, soft)
    front = surface(coat)
    return coat, front


def onda(c, k=1.0):
    return noise.noise(V((c.x * 10, c.y * 10, c.z * 15 + 2))) * 0.0032 * smoothstep(1.14, 1.0, c.z) * k


def giromaniche(front, mat, color, x=0.160, lean=-0.006, r=0.0011):
    return paint(add("giromaniche", merge(*[co.seam_ring(front, s * x, r, lean=lean) for s in (-1, 1)]), mat), color)


def colletto(front, stazioni, lifts, n, nome, mat, color, lisci=0):
    st = [[front(*p[1:])[0] if p[0] == "F" else V(p) for p in k] for k in stazioni]
    rows = ca.sheet(ca.both(st), n, front.tree, lifts)
    o = add(nome, grid(rows), mat)
    if lisci:
        apply(o, ("SMOOTH", {"factor": 0.4, "iterations": lisci}))
    return paint(o, color), rows


def collo_coste(front, mat, color, alto=0.055, coste=64):
    """Collo in piedi a coste: parte basso ai lati della cerniera e sale dietro la nuca."""
    base = [front(0.0590, 1.288, 0.0)[0], V((0.0720, -0.034, 1.318)), V((0.0830, -0.002, 1.342)), V((0.0810, 0.044, 1.352)), V((0.0500, 0.090, 1.348)), V((0, 0.104, 1.342))]
    cima = [base[0] + V((0.0010, -0.0015, 0.020)), V((0.0665, -0.034, 1.358)), V((0.0755, -0.002, 1.388)), V((0.0740, 0.044, 1.398)), V((0.0470, 0.086, 1.402)), V((0, 0.099, 1.403))]
    giro = lambda k: [V((-p.x, p.y, p.z)) for p in k] + k[-2::-1]
    n = coste * 2
    B, T, rows = catmull(giro(base), n), catmull(giro(cima), n), []
    for i in range(n + 1):
        b, t = B[i], T[i]
        su = t - b
        d = (B[min(n, i + 1)] - B[max(0, i - 1)]).normalized()
        out = d.cross(su).normalized()
        if out.dot(V((b.x, b.y - NECK.y, 0))) < 0:
            out = -out
        h = 0.0013 if i % 2 else -0.0010
        fine = min(1, min(i, n - i) / 3)
        row = [(0.0, -0.004), (0.30, -0.0035), (0.92, -0.0030), (1.03, 0.0005), (0.98, 0.0040 + h * 0.6), (0.55, 0.0058 + h), (0.12, 0.0062 + h), (-0.10, 0.0030)]
        rows.append([b + su * u + out * (w * (0.35 + 0.65 * fine)) for u, w in row])
    o = add("collo", cap(grid(rows, close_u=True), m=8), mat)
    paint(o, color)
    # Le valli delle coste un po' più scure.
    for i, q in enumerate(o.data.color_attributes["Color"].data):
        if (i // 8) % 2 == 0:
            q.color = (*(v * 0.66 for v in q.color[:3]), 1)
    return o


def outfit_bomber(body, arm):
    """Bomber blu aperto sulla maglietta grigia: maniche a sbuffo, collo, polsini e fondo a coste, cerniera."""
    cloth, nylon, rubber, metal = material("cotone", 0.9), material("nylon", 0.6), material("gomma", 0.6), material("metallo", 0.35, 0.6)
    navy, rib = "#262f55", "#222a4c"
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    shirt, shirt_trim = ca.under(base, "#b9bbc1", cloth, 1000, 0.90)
    low, cuff = 0.900, 0.545
    gap = lambda z: lerp_table([(0.88, 0.046), (1.10, 0.050), (1.25, 0.054), (1.32, 0.058)], z)

    def d(c, x, a):
        sbuffo = 0.012 * smoothstep(0.22, 0.34, x) * smoothstep(cuff, 0.50, x) + 0.004
        return (0.0175 + 0.007 * smoothstep(1.06, 0.97, c.z) * smoothstep(low, low + 0.03, c.z) + onda(c, 1.3)) * (1 - a) + (0.0145 + sbuffo + ca.folds(c, 1.5)) * a

    coat, front = giacca_aperta(base, nylon, navy, gap, d, low, cuff, 3300)
    ribs = [ribbed(coat, lambda c: c.z < low + 0.004, 0.006, 0.042, 0.0055, 50, 0.20, 3)]
    for s in (-1, 1):
        ribs.append(ribbed(coat, lambda c, s=s: s * c.x > cuff - 0.012, 0.006, 0.040, 0.0055, 22, 0.20, 5))
    ca.fold_rim(coat)
    paint(coat, navy)
    collar = collo_coste(front, nylon, rib)
    ribs_o = paint(add("coste", merge(*ribs), nylon), rib)
    # Cerniera: fettuccia, denti, cursore; tasche a filetto con la zip.
    zt = zip_aperta(front, gap, 0.918, 1.296, 14, 0.0085, 0.0025)
    tape_ = [tube([front(s * (gap(z) + 0.004), z, 0.0006)[0] for z in np.linspace(0.918, 1.290, 9)], 0.0030, 22, 5) for s in (-1, 1)]
    tape_o = paint(add("fettuccia", merge(*tape_), nylon), "#1b2140")
    p = front(-gap(0.93) - 0.001, 0.93, 0.004)[0] - V((0, 0, 0.025))
    pull = [ca.box(Matrix.Translation(p + V((0.003, -0.002, -0.028))), (0, 0, 0), (0.0095, 0.0065, 0.013), 0.0015, 1), ca.box(Matrix.Translation(p + V((0.003, -0.004, -0.047))), (0, 0, 0), (0.0055, 0.0024, 0.024), 0.0008, 1)]
    zip_o = paint(add("cerniera", merge(zt, *pull), metal), "#7d84a0")
    welts = paint(add("tasche", merge(*[ribbon(front, [(s * 0.078, 1.030), (s * 0.094, 0.992), (s * 0.108, 0.950)], 0.0062, 0, 12, 0.0026) for s in (-1, 1)]), nylon), rib)
    seams = giromaniche(front, nylon, "#1f2747")
    # Tasca con la zip sulla manica sinistra.
    ztree = front.tree
    pen = strap(ztree, [(0.300, -0.06, 1.300), (0.335, -0.06, 1.298), (0.372, -0.06, 1.296)], 0.0032, 0.0004, 0.0016, 10, smooth=3, cross=2)
    pen_o = paint(add("tasca_manica", pen, metal), "#5b6284")
    legs, orli = ca.trousers(body, "#86868f", cloth, 2300, top=0.950, d=0.0100)
    legs = [legs, orli, *ca.jeans_details(legs, orli, cloth, "#66666f", "#a9a9b2")]
    out = [coat, shirt, shirt_trim, ribs_o, tape_o, zip_o, welts, seams, pen_o, *legs, *ca.sneakers(body, "#f4f3f2", "#dfe1e8", "#26304f", cloth, rubber)]
    return pesa(body, arm, out, [collar])


def outfit_random(body, arm):
    """Camicia-giacca nera aperta sulla maglietta grigia: colletto a punte, bottoni, taschini, impunture; chino sabbia."""
    cloth, twill, pearl = material("cotone", 0.9), material("tela", 0.88), material("corno", 0.45)
    black, dark = "#201f21", "#2a292c"
    base = mannequin(body, 0.0095, 10, 0.78, 1.42)
    shirt, shirt_trim = ca.under(base, "#b9bbc1", cloth, 1000, 0.90)
    cuff = 0.560
    low = lambda c: 0.838 + 0.022 * smoothstep(0.10, 0.155, abs(c.x))
    gap = lambda z: lerp_table([(0.84, 0.047), (1.10, 0.048), (1.25, 0.057), (1.32, 0.062)], z)

    def d(c, x, a):
        return (0.0170 + 0.008 * smoothstep(1.02, 0.86, c.z) + onda(c)) * (1 - a) + (0.0150 + 0.006 * smoothstep(0.24, 0.50, x) + ca.folds(c, 1.25)) * a

    coat, front = giacca_aperta(base, twill, black, gap, d, low, cuff, 4600, nuca=0.074)
    cuffs = [rim(coat, lambda c, s=s: s * c.x > cuff - 0.012, hem_section(0.040, 0.0032, 0.002), 28, 2) for s in (-1, 1)]
    ca.fold_rim(coat)
    paint(coat, black)
    st = [
        [("F", 0.0605, 1.296, 0.001), ("F", 0.0610, 1.297, 0.0100), ("F", 0.0760, 1.288, 0.0100), ("F", 0.0940, 1.279, 0.0085), ("F", 0.1130, 1.270, 0.0055), ("F", 0.1135, 1.2695, 0.0006)],
        [(0.0640, -0.034, 1.325), (0.0635, -0.040, 1.343), (0.0760, -0.052, 1.336), (0.0980, -0.050, 1.314), (0.1270, -0.040, 1.300), (0.1275, -0.040, 1.296)],
        [(0.0680, 0.006, 1.352), (0.0680, 0.004, 1.388), (0.0810, 0.002, 1.392), (0.1020, 0.000, 1.372), (0.1270, -0.002, 1.346), (0.1270, -0.002, 1.342)],
        [(0.0540, 0.074, 1.356), (0.0550, 0.078, 1.400), (0.0650, 0.090, 1.402), (0.0800, 0.106, 1.378), (0.0920, 0.117, 1.344), (0.0915, 0.116, 1.340)],
        [(0.0, 0.098, 1.356), (0.0, 0.100, 1.405), (0.0, 0.114, 1.407), (0.0, 0.128, 1.380), (0.0, 0.137, 1.338), (0.0, 0.135, 1.334)],
    ]
    collar, rows = colletto(front, st, (None, None, 0.0115, 0.0100, 0.0062, 0.0005), 52, "colletto", twill, dark)
    ct = surface(collar).tree
    giro = [ct.find_nearest(r[4].lerp(r[3], 0.30))[0] for r in rows]
    collar_t = paint(add("impuntura_colletto", tube(giro, 0.0008, 52, 4), twill), "#4a484d")
    thread = []
    for s in (-1, 1):
        thread.append(tube([front(s * (gap(z) + 0.027), z, 0.0003)[0] for z in np.linspace(0.850, 1.272, 9)], 0.0008, 26, 4))
    # Abbottonatura: fascia in rilievo con i bottoni; taschini con la pattina.
    band = [ribbon(front, [(s * (gap(z) + 0.0135), z) for z in (0.845, 0.95, 1.06, 1.17, 1.272)], 0.0122, 0.0002, 24, 0.0024) for s in (-1, 1)]
    parts = paint(add("abbottonatura", merge(*band, *cuffs), twill), dark)
    pf = surface(parts)
    stud = [button(pf, gap(z) + 0.0135, z, 0.0072, 0.0002) for z in (0.880, 0.965, 1.050, 1.135, 1.220)]
    stud_o = paint(add("bottoni", merge(*stud), pearl), "#3d3a40")
    thread.append(tube([(lambda h: h[0])(front.tree.ray_cast(V((x, 3, 1.262 + 0.010 * math.cos(x * 18))), V((0, -1, 0)))) for x in np.linspace(-0.135, 0.135, 11)], 0.0010, 24, 4))
    thread_o = paint(add("impunture", merge(*thread), twill), "#4a484d")
    seams = giromaniche(front, twill, "#141315")
    legs, orli = ca.trousers(body, "#a88c5f", cloth, 2300, top=0.950, d=0.0100, turn=True)
    legs = [legs, orli, *ca.jeans_details(legs, orli, cloth, "#856c45", "#d9c496")]
    out = [coat, shirt, shirt_trim, parts, stud_o, thread_o, seams, *legs, *ca.sneakers(body, "#6b4a33", "#d9cdb6", "#e4d3b0", cloth, material("gomma", 0.6))]
    return pesa(body, arm, out, [collar, collar_t])


# ---------------------------------------------------------------- piumino


def camere(u, k=0.5):
    """Rigonfiamento tra due cuciture: 0 sulla cucitura, 1 a metà."""
    return max(0.0, 4 * u * (1 - u)) ** k


def fra(v, tagli):
    """Posizione 0..1 di v nella sua camera (tagli in ordine crescente)."""
    for a, b in zip(tagli, tagli[1:]):
        if v <= b:
            return max(0.0, (v - a) / (b - a))
    return 1.0


def outfit_cortona_camucia(body, arm):
    """Piumino nero lucido del Cortona Camucia: camere d'aria, collo alto foderato d'arancio, cerniera grossa, stemma e scritte."""
    cloth, nylon, rubber, plastic = material("cotone", 0.9), material("nylon_lucido", 0.42), material("gomma", 0.6), material("plastica", 0.4)
    black, orange = "#1b1a1d", "#ee6a22"
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    shirt, shirt_trim = ca.under(base, "#b9bbc1", cloth, 900, 0.90)
    low, cuff = 0.905, 0.556
    gap = lambda z: lerp_table([(0.88, 0.044), (1.05, 0.041), (1.20, 0.044), (1.30, 0.050)], z)
    TZ, TX = (0.898, 1.052, 1.178, 1.345), (0.165, 0.292, 0.418, 0.550)

    def d(c, x, a):
        t, m = camere(fra(c.z, TZ)), camere(fra(x, TX))
        ang = math.atan2(c.x, 0.03 - c.y)
        g1 = 0.0022 * math.sin(ang * 34 + 5 * noise.noise(c * 14)) * (1 - t) ** 1.5
        b = math.atan2(c.z - 1.28, c.y - 0.037)
        g2 = 0.0020 * math.sin(b * 11 + 5 * noise.noise(c * 14)) * (1 - m) ** 1.5
        w = 0.0035 * noise.noise(V((c.x * 16, c.y * 16, c.z * 22)))
        vicino = smoothstep(gap(c.z) + 0.030, gap(c.z), x) if c.y < 0.03 else 0  # verso la cerniera si sgonfia
        return (0.0135 + (0.0235 * t) * (1 - 0.6 * vicino) + g1 + w) * (1 - a) + (0.0120 + 0.0230 * m + g2 + w) * a

    coat, front = giacca_aperta(base, nylon, black, gap, d, low, cuff, 5200, nuca=0.093, soft=1)
    ca.chest_print(coat, "cortona_camucia", "cortona.png", (-0.1525, 0.1498, 1.1640, 1.2925), black, 0.42)
    elastico = [rim(coat, lambda c: c.z < low + 0.006, hem_section(0.012, 0.0040, 0.004), 64, 3)]
    for s in (-1, 1):
        elastico.append(ribbed(coat, lambda c, s=s: s * c.x > cuff - 0.012, 0.004, 0.020, 0.0050, 20, 0.16, 5))
    ca.fold_rim(coat)
    paint(coat, "#ffffff")
    bordi = paint(add("elastici", merge(*elastico), nylon), black)

    # Collo alto: due camere, fodera arancio, aperto davanti.
    B = [front(0.0500, 1.286, -0.004)[0], V((0.0800, -0.034, 1.322)), V((0.0965, 0.010, 1.344)), V((0.0860, 0.070, 1.350)), V((0, 0.108, 1.342))]
    T = [V((0.0740, -0.062, 1.398)), V((0.0930, -0.030, 1.420)), V((0.0990, 0.022, 1.433)), V((0.0760, 0.086, 1.440)), V((0, 0.116, 1.442))]
    giro = lambda k: [V((-p.x, p.y, p.z)) for p in k] + k[-2::-1]
    n = 56
    b_, t_ = catmull(giro(B), n), catmull(giro(T), n)
    sez = [(-0.05, 0.000), (0.35, -0.004), (0.78, -0.004), (0.97, 0.002), (1.04, 0.010), (1.02, 0.021), (0.90, 0.030), (0.74, 0.030), (0.62, 0.022), (0.55, 0.014), (0.48, 0.021), (0.34, 0.031), (0.16, 0.030), (0.02, 0.020), (-0.08, 0.004)]
    rows = []
    for i in range(n + 1):
        b, t = b_[i], t_[i]
        su, dd = t - b, (b_[min(n, i + 1)] - b_[max(0, i - 1)]).normalized()
        fuori = dd.cross(su).normalized()
        if fuori.dot(V((b.x, b.y - NECK.y, 0))) < 0:
            fuori = -fuori
        # Agli estremi (la cerniera) il collo si assottiglia.
        k = 0.30 + 0.70 * smoothstep(0, 5, min(i, n - i))
        gr = 1 + 0.10 * math.sin(i * 1.9 + 2 * math.sin(i * 0.7))
        rows.append([b + su * u + fuori * (w * k * (gr if 7 < j < 14 else 1)) for j, (u, w) in enumerate(sez)])
    fod = paint(add("fodera", grid([r_[:5] for r_ in rows]), nylon), orange)
    est = grid([r_[4:] for r_ in rows])
    # I due capi davanti si chiudono.
    collar = add("collo", est, nylon)
    paint(collar, black)
    capi = []
    for r_ in (rows[0], rows[-1]):
        c = bmesh.new()
        c.faces.new([c.verts.new(p) for p in r_])
        bmesh.ops.triangulate(c, faces=c.faces)
        capi.append(c)
    capi_o = paint(add("capi_collo", merge(*capi), nylon), black)
    su_ = [rows[-1][j].copy() for j in (0, 1, 2, 3)]
    zt = zip_aperta(front, gap, 0.915, 1.280, 13, 0.0082, 0.0031, 0.0030, [p + V((0, -0.0015, 0)) for p in su_])
    p = front(gap(0.935) + 0.001, 0.935, 0.004)[0] - V((0, 0, 0.020))
    pull = [ca.box(Matrix.Translation(p + V((-0.004, -0.003, -0.004))), (0, 0, 0), (0.012, 0.0085, 0.016), 0.002, 1), ca.box(Matrix.Translation(p + V((-0.004, -0.006, -0.026))), (0, 0, 0), (0.0065, 0.003, 0.028), 0.001, 1)]
    zip_o = paint(add("cerniera", merge(zt, *pull), plastic), "#3a383d")
    fett = [tube([front(s * (gap(z) + 0.0045), z, 0.0008)[0] for z in np.linspace(0.912, 1.285, 10)], 0.0042, 24, 5) for s in (-1, 1)]
    fett_o = paint(add("fettuccia", merge(*fett), nylon), "#121114")

    legs, orli = ca.trousers(body, "#232227", cloth, 2100, top=0.950, d=0.0100, wide=0.001)
    ltree = surface(legs).tree
    righe = bmesh.new()
    for s in (-1, 1):
        strap(ltree, [(s * 0.30, 0.034, z) for z in (0.93, 0.80, 0.62, 0.45, 0.28, 0.10)], 0.0085, 0.0006, 0.0014, 26, smooth=4, bm=righe, cross=2)
    righe_o = paint(add("strisce", righe, cloth), orange)
    shoes = ca.sneakers(body, "#ee6a22", "#f2efe9", "#1f1d20", cloth, rubber)
    out = [coat, shirt, shirt_trim, bordi, fett_o, legs, orli, righe_o, *shoes]
    return pesa(body, arm, out, [collar, capi_o, fod]) + pesa(body, arm, [zip_o])


# ---------------------------------------------------------------- felpe


def cappuccio_giu(front, mat, color, filo):
    """Cappuccio abbassato dietro il collo (forma della felpa di casual.py) con cuciture della coulisse e centrale."""
    tree = front.tree
    F = lambda x, z, l: front(x, z, l)[0]

    def side(k):
        return [
            [F(-0.016, 1.283, 0.002 + k), F(-0.016, 1.285, 0.006 + k), F(-0.017, 1.287, 0.010 + k), F(-0.017, 1.283, 0.013 + k), F(-0.016, 1.283, 0.011 + k), F(-0.015, 1.280, 0.007 + k), F(-0.014, 1.278, 0.001 + k)],
            [V((0.046, -0.028, 1.318)), V((0.047, -0.040, 1.326)), V((0.047, -0.052, 1.334)), V((0.050, -0.060, 1.334)), V((0.060, -0.066, 1.318)), V((0.070, -0.064, 1.302)), F(0.074, 1.290, 0.001)],
            [V((0.070, 0.002, 1.340)), V((0.080, -0.002, 1.362)), V((0.088, -0.010, 1.386)), V((0.094, -0.014, 1.389)), V((0.118, -0.022, 1.366)), V((0.132, -0.024, 1.340)), V((0.134, -0.022, 1.318))],
            [V((0.072, 0.040, 1.345)), V((0.092, 0.048, 1.382)), V((0.099, 0.052, 1.424)), V((0.105, 0.053, 1.429)), V((0.137, 0.052, 1.400)), V((0.150, 0.050, 1.362)), V((0.146, 0.046, 1.326))],
            [V((0.050, 0.088, 1.350)), V((0.070, 0.112, 1.385)), V((0.074, 0.122, 1.434)), V((0.079, 0.128, 1.440)), V((0.112, 0.156, 1.395)), V((0.116, 0.158, 1.320)), V((0.092, 0.122, 1.262))],
            [V((0, 0.102, 1.350)), V((0, 0.138, 1.385)), V((0, 0.152, 1.436)), V((0, 0.159, 1.442)), V((0, 0.202, 1.380)), V((0, 0.206, 1.285)), V((0, 0.130, 1.196))],
        ]

    left = [[V((-p.x, p.y, p.z)) for p in k] for k in side(0.0)]
    keys, n = left + side(0.0045)[-2::-1], 60
    cols = [catmull([k[c] for k in keys], n) for c in range(7)]
    rows = []
    for i in range(n + 1):
        prof = catmull([c[i] for c in cols], 15)
        rows.append([ca.above(tree, p, 0.003) if j > 8 else p for j, p in enumerate(prof[:-1])] + [prof[-1]])
    hood = add("cappuccio", grid(rows), mat)
    apply(hood, ("SMOOTH", {"factor": 0.35, "iterations": 2}))
    paint(hood, color)
    hf = surface(hood)
    seam = [tube([hf.tree.find_nearest(r[8].lerp(r[7], 0.2))[0] for r in rows[3:-3]], 0.0011, 56, 5), tube([hf.tree.find_nearest(p)[0] for p in rows[n // 2][6:15]], 0.0011, 12, 5)]
    return hood, paint(add("cuciture", merge(*seam), mat), filo), hf


def occhielli(punti, r=0.0046):
    """Anellini di metallo: punti = matrici (x, y nel piano della stoffa)."""
    return merge(*[tube([m @ V((r * math.cos(a), r * math.sin(a), 0)) for a in (TAU * k / 10 for k in range(11))], r * 0.33, 16, 6) for m in punti])


def tascone(o, front, mat, color, alto=1.018, tris=0):
    half = lambda z: lerp_table([(0.925, 0.108), (0.960, 0.106), (alto, 0.074)], z, soft=False)
    rows = [[front(half(z) * (-1 + 2 * j / 14), z, 0.0052)[0] for j in range(15)] for z in (alto - (alto - 0.925) * i / 10 for i in range(11))]
    pocket = add("tascone", grid(rows), mat)
    edge = rim(pocket, lambda c: True, hem_section(0.0070, 0.0016, 0.0010), 44, 0)
    apply(pocket, ("SOLIDIFY", {"thickness": 0.0046, "offset": -1}))
    return paint(pocket, color), paint(add("bordo_tascone", edge, mat), color)


ARCO = ((0.150, "#f7941d"), (0.190, "#f15a24"), (0.225, "#ee1f3c"), (0.262, "#e0249a"), (0.292, "#9a3fc4"), (0.322, "#4a62d8"), (0.352, "#2f9fe0"), (0.385, "#2fc0b0"), (0.415, "#4fc12c"), (0.450, "#c4e01e"), (0.485, "#f3ea1c"), (0.525, "#f7941d"), (0.560, "#ee1f3c"))


def outfit_bellagianda(body, arm):
    """Felpa nera col cappuccio: macchia arcobaleno BELLA GIANDA sul petto e pennellate di colore lungo le maniche."""
    cloth, fleece, twill, metal, rubber = material("cotone", 0.9), material("felpa", 0.95), material("tela", 0.9), material("metallo", 0.35, 0.6), material("gomma", 0.6)
    black = "#1f1e20"
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    inner, inner_trim = ca.under(base, "#b9bbc1", cloth, 700, 1.24, 0.09)
    o = ca.jumper(body, base, 4600)
    art = ca.pixels(os.path.join(STAMPE, "bellagianda.png"))
    S, C = np.array([a for a, _ in ARCO]), np.array([ca.hexa(c) for _, c in ARCO])
    rng = np.random.default_rng(4)
    gocce = [(rng.uniform(0.19, 0.53), rng.uniform(1.15, 1.75) * k, rng.uniform(0.003, 0.0075)) for k in (-1, 1) for _ in range(13)]

    def draw(P_, N_):
        x, y, z = P_.T
        col = np.tile(ca.hexa(black), (len(P_), 1))
        s, a = np.abs(x), np.arctan2(y - 0.037, z - 1.281)
        # Pennellata sul fuori della manica: bordo mosso, qualche colatura e schizzi.
        dietro = (a > 0) * 2.1
        w = 0.80 + 0.17 * np.sin(s * 61 + dietro) + 0.12 * np.sin(s * 143 + 1 + dietro * 2) + 0.05 * np.sin(s * 320 + dietro) + 0.42 * np.abs(np.sin(s * 23 + 0.9 + dietro)) ** 9
        w = w * np.clip((s - 0.148) / 0.035, 0, 1) ** 0.6
        on = (np.abs(a) < w) & (s > 0.15) & (z > 1.18)
        for gs, ga, gr in gocce:
            on |= ((s - gs) ** 2 + ((a - ga) * 0.055) ** 2 < gr**2) & (s > 0.18)
        band = np.stack([np.interp(s + 0.010 * np.sin(a * 3), S, C[:, i]) for i in range(3)], -1)
        col[on] = band[on]
        h, k = art.shape[:2]
        gx, gy = (x * 2600 + 1024 - 690).astype(int), ((1.701 - z) * 2405 + 476 - 1470).astype(int)
        ok = (gx >= 0) & (gx < k) & (gy >= 0) & (gy < h) & (N_[:, 1] < -0.1) & (s < 0.16)
        px = art[np.clip(gy, 0, h - 1), np.clip(gx, 0, k - 1)]
        al = (px[:, 3] * ok)[:, None]
        return col * (1 - al) + px[:, :3] * al

    ca.printed(o, "bellagianda", draw, (-0.130, 0.128, 1.020, 1.290), rough=0.92)
    front = surface(o)
    ribs = [ribbed(o, lambda c: c.z < 0.92, 0.006, 0.040, 0.0050, 54, 0.18, 4)]
    for s in (-1, 1):
        ribs.append(ribbed(o, lambda c, s=s: s * c.x > 0.541, 0.006, 0.036, 0.0052, 22, 0.18, 4))
    ribs_o = paint(add("coste", merge(*ribs), fleece), "#232224")
    hood, seam_o, hf = cappuccio_giu(front, fleece, black, "#39373b")
    tasca, bordo = tascone(o, front, fleece, black)
    eyes, cords, tips = [], [], []
    for s in (-1, 1):
        m = ca.frame(hf, s * 0.0425, 1.314, 0.0008)
        eyes.append(m)
        p0, p1 = m @ V((0, 0, -0.001)), m @ V((0, -0.004, 0.0045))
        low = [front(s * xx, zz, 0.0042)[0] for xx, zz in ((0.0432, 1.262), (0.0430, 1.225), (0.0426, 1.196))]
        cords.append(tube([p0, p1, p1.lerp(low[0], 0.45) + V((0, -0.004, 0)), *low], 0.0034, 28, 7))
        tips.append(tube([low[-1], front(s * 0.0424, 1.168, 0.0042)[0]], 0.0040, 3, 8))
    metal_o = paint(add("occhielli", merge(occhielli(eyes), *tips), metal), "#a9a5b3")
    cords_o = paint(add("cordini", merge(*cords), twill), "#efecf2")
    legs, orli = ca.trousers(body, "#6d7078", cloth, 2200, top=0.93, d=0.0050, band=False, turn=True)
    legs = [legs, orli, *ca.jeans_details(legs, orli, cloth, "#4e5159", "#c9c9cc", fly=False)]
    shoes = ca.sneakers(body, "#f4f3f2", "#f3d21c", "#e0249a", twill, rubber, 1200)
    out = pesa(body, arm, [o, inner, inner_trim, ribs_o, tasca, bordo, cords_o, *legs, *shoes])
    chest = lambda c: {"Spine": 1 - 0.25 * smoothstep(1.36, 1.44, c.z), "neck": 0.25 * smoothstep(1.36, 1.44, c.z) + 1e-4}
    for x in (hood, seam_o, metal_o):
        weights(x, body, arm, chest)
    return out + [hood, seam_o, metal_o]


def costume_hoodie(body, arm):
    """Felpa bianca con la zip aperta e il cappuccio tirato su, cordini, maglietta grigia, pantaloni della tuta, scarpe bianche."""
    cloth, fleece, twill, metal, rubber = material("cotone", 0.9), material("felpa", 0.95), material("tela", 0.9), material("metallo", 0.35, 0.6), material("gomma", 0.6)
    white, rib, inner = "#e4dde2", "#d8d0d8", "#8d7f94"
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    shirt, shirt_trim = ca.under(base, "#a9abb3", cloth, 700, 0.90)
    low, cuff = 0.905, 0.553
    gap = lambda z: lerp_table([(0.88, 0.036), (1.10, 0.036), (1.25, 0.042), (1.32, 0.046)], z)

    def d(c, x, a):
        return (0.0165 + 0.005 * smoothstep(1.06, 0.97, c.z) * smoothstep(low, low + 0.04, c.z) + onda(c, 1.2)) * (1 - a) + (0.0145 + 0.006 * smoothstep(0.24, 0.50, x) + ca.folds(c, 1.4)) * a

    coat, front = giacca_aperta(base, fleece, white, gap, d, low, cuff, 3300, nuca=0.088)
    ribs = [ribbed(coat, lambda c: c.z < low + 0.004, 0.006, 0.040, 0.0052, 36, 0.18, 3)]
    for s in (-1, 1):
        ribs.append(ribbed(coat, lambda c, s=s: s * c.x > cuff - 0.012, 0.006, 0.036, 0.0052, 22, 0.18, 4))
    ribs_o = paint(add("coste", merge(*ribs), fleece), rib)
    ca.fold_rim(coat)
    paint(coat, white)

    # Cappuccio: volumi della testa e del collo fusi, tagliati sull'ovale del viso.
    collo_ = cap(grid([[co.H(math.sin(a) * hx, y, cz + math.cos(a) * hz) for a in (TAU * j / 32 for j in range(32))] for y, cz, hx, hz in co._smooth4((0.10, -0.055, 0.448, 0.470), (-0.10, -0.055, 0.455, 0.470), (-0.32, -0.050, 0.440, 0.440), (-0.48, -0.045, 0.385, 0.385), (-0.62, -0.060, 0.315, 0.300), (-0.76, -0.095, 0.285, 0.215))], close_u=True), m=32)
    whole = merge(co.ellipsoid((0, 0.075, -0.055), 0.458, 0.505, 0.480), co.ellipsoid((0, 0.075, -0.125), 0.430, 0.478, 0.470), collo_)
    me = bpy.data.meshes.new("cappuccio")
    whole.to_mesh(me)
    whole.free()
    o = bpy.data.objects.new("cappuccio", me)
    bpy.context.scene.collection.objects.link(o)
    apply(o, ("REMESH", {"mode": "VOXEL", "voxel_size": 0.0068}), ("SMOOTH", {"factor": 0.5, "iterations": 24}))
    hb = bmesh.new()
    hb.from_mesh(me)
    bpy.data.objects.remove(o)
    app = lambda c: tuple(ci.hu(c))
    lato = [(-0.86, 0.125), (-0.66, 0.140), (-0.50, 0.205), (-0.30, 0.272), (-0.05, 0.302), (0.15, 0.290), (0.30, 0.235), (0.40, 0.145), (0.455, 0.0)]

    def viso(v):
        x, y, z = app(v.co)
        k = (lerp_table(lato, y) - abs(x) if y < 0.455 else 0.455 - y) if z > 0.02 else -1
        # In basso il cappuccio finisce sulla cucitura del collo.
        return min(-k, y + 0.755)
    # Pieghe morbide sotto il mento e dietro la nuca; il fondo entra nel giro del collo della felpa.
    for v in hb.verts:
        x, y, z = app(v.co)
        f = gauss(y, -0.52, 0.10)
        v.co += V((x, -z, 0)).normalized() * 0.0035 * f * math.sin(y * 42 + 2.2 * math.sin(math.atan2(x, z) * 2))
    cut_field(hb, viso)
    dentro = hb.copy()
    hood = thin(add("cappuccio", hb, fleece), 2300)
    paint(hood, white)
    guscio = surface(hood)
    bordo = co.even(co.boundary(hood, lambda c: app(c)[2] > 0.0 and app(c)[1] > -0.745), 76, 8)
    inflate(dentro, lambda v: -0.0085)
    cut_field(dentro, lambda v: app(v.co)[2] + 0.22)
    fod = paint(ci.fuori(thin(add("fodera", dentro, fleece), 800), lambda p: -ci.RAGGI(p)), inner)
    orlo_ = paint(add("bordo_cappuccio", tube(bordo, 0.0070, 54, 6), fleece), white)
    # Cuciture: coulisse parallela al bordo, centro del cappuccio, giro del collo.
    cen = co.H(0, 0.0, -0.06)
    sotto = lambda p, l=0.0: (lambda h: h[0] + h[1] * l)(guscio.tree.find_nearest(p))
    fila = []
    for i, p in enumerate(bordo):
        t = (bordo[min(76, i + 1)] - bordo[max(0, i - 1)]).normalized()
        q, n, *_ = guscio.tree.find_nearest(p)
        e = t.cross(n).normalized()
        x, y, z = app(p)
        if e.dot(V((x, 0.0, y + 0.1))) < 0:
            e = -e
        fila.append(sotto(p + e * 0.026))
    cuc = [tube([sotto(p, 0.0004) for p in co.even(fila, 60, 6)], 0.0013, 44, 4)]
    dorso = []
    for g in range(62, 236, 9):
        u = P(0, math.sin(math.radians(g)), math.cos(math.radians(g)))
        h = guscio.tree.ray_cast(cen + u, -u)
        if h[0]:
            dorso.append(h[0])
    cuc.append(tube([sotto(p, 0.0006) for p in co.even(dorso, 56, 4)], 0.0014, 40, 4))
    cuc_o = paint(add("cuciture", merge(*cuc), fleece), "#b9b2c8")

    # Occhielli e cordini che scendono sul petto.
    eyes, cords, tips = [], [], []
    for s in (-1, 1):
        m = ca.frame(guscio, s * 0.0630, 1.334, 0.0008)
        eyes.append(m)
        p0, p1 = m @ V((0, 0, -0.001)), m @ V((0, -0.004, 0.0050))
        lo = [front(s * xx, zz, 0.0046)[0] for xx, zz in ((0.0640, 1.262), (0.0650, 1.210), (0.0660, 1.160), (0.0665, 1.128))]
        cords.append(tube([p0, p1, p1.lerp(lo[0], 0.45) + V((0, -0.004, 0)), *lo], 0.0034, 26, 6))
        tips.append(tube([lo[-1], front(s * 0.0668, 1.100, 0.0046)[0]], 0.0040, 3, 8))
    eyes_o = paint(add("occhielli", occhielli(eyes), metal), "#a49fb2")
    tips_o = paint(add("puntali", merge(*tips), metal), "#a49fb2")
    cords_o = paint(add("cordini", merge(*cords), twill), "#f1eef6")
    # Cerniera e tasche oblique.
    zt = zip_aperta(front, gap, 0.920, 1.300, 14, 0.0100, 0.0024)
    p = front(gap(0.93) + 0.002, 0.93, 0.004)[0] - V((0, 0, 0.025))
    pull = [ca.box(Matrix.Translation(p + V((-0.003, -0.002, -0.028))), (0, 0, 0), (0.0095, 0.0065, 0.013), 0.0015, 1), ca.box(Matrix.Translation(p + V((-0.003, -0.004, -0.047))), (0, 0, 0), (0.0055, 0.0024, 0.024), 0.0008, 1)]
    zip_o = paint(add("cerniera", merge(zt, *pull), metal), "#a49fb2")
    tas = []
    for s in (-1, 1):
        q = [(s * x, z) for x, z in ((0.050, 0.922), (0.128, 0.922), (0.128, 0.955), (0.092, 1.040), (0.050, 1.040))][::s]
        tas.append(co.patch(front, q, 0, 0.0068, 0.014, 0.003))
    tas_o = paint(add("tasche", merge(*tas), fleece), white)
    seams = giromaniche(front, fleece, "#bdb6cb")

    grey = "#8c8c99"
    legs, orli = ca.trousers(body, grey, fleece, 1900, top=0.955, d=0.0110, wide=0.004, hem=0.118)
    lt = surface(legs)
    bm = bmesh.new()  # alla caviglia ci sono le coste: via l'orlo
    bm.from_mesh(orli.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < 0.5], context="FACES")
    bm.to_mesh(orli.data)
    bm.free()
    polsi = [ribbed(legs, lambda c, s=s: s * c.x > 0 and c.z < 0.135, 0.004, 0.030, 0.0050, 14, 0.18, 4) for s in (-1, 1)]
    polsi_o = paint(add("coste_gambe", merge(*polsi), fleece), "#7f7f8c")
    shoes = ca.sneakers(body, "#f3f2f6", "#ffffff", "#b9aee0", twill, rubber, 1100)
    out = pesa(body, arm, [coat, shirt, shirt_trim, ribs_o, tips_o, cords_o, zip_o, tas_o, seams, legs, orli, polsi_o, *shoes])

    def testa(c):
        k = smoothstep(1.325, 1.415, c.z)
        return {b: w for b, w in {"Head": k, "Spine": 1 - k}.items() if w > 0}
    for x in (hood, fod, orlo_, cuc_o, eyes_o):
        weights(x, body, arm, testa)
    return out + [hood, fod, orlo_, cuc_o, eyes_o]


# ---------------------------------------------------------------- giorno dei morti


def outfit_esqueleto(body, arm):
    """Giacca nera ricamata del Giorno dei morti: rever a scialle coi fiori, costole e colonna sul gilet, ossa su maniche e gambe, gran fiocco."""
    wool, silk, cotton, leather = material("lana", 0.9), material("raso", 0.5), material("cotone", 0.9), material("cuoio", 0.35)
    ext = "stampa_esq_davanti.jpg"
    fm = image_material("stampa_vg_esq_davanti", os.path.join(STAMPE, ext), 0.85)
    next(n for n in fm.node_tree.nodes if n.type == "TEX_IMAGE").extension = "EXTEND"
    bmt, sm, gm, bow_m = stampa("esq_dietro", 0.85), stampa("esq_manica", 0.85), stampa("esq_gamba", 0.85), stampa("esq_fiocco", 0.5)
    black, orange, red = "#1a181d", "#ee7a22", "#d92f2f"
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    cuff, low = 0.566, lambda c: 0.846 - 0.012 * smoothstep(0.10, 0.05, abs(c.x)) * (c.y < 0)
    gap = lambda z: lerp_table([(0.83, 0.070), (0.95, 0.060), (1.15, 0.056), (1.32, 0.064)], z)

    def d(c, x, a):
        return (0.0185 + 0.007 * smoothstep(0.98, 0.86, c.z) - 0.002 * gauss(c.z, 1.03, 0.05)) * (1 - a) + (0.0160 + 0.003 * smoothstep(0.45, 0.56, x) + co.creases(c, 0.8)) * a

    coat, front = giacca_aperta(base, wool, black, gap, d, low, cuff, 5200, nuca=0.077, soft=2)
    tree = front.tree
    ca.fold_rim(coat)
    bm = bmesh.new()
    bm.from_mesh(coat.data)
    co.slice_field(bm, giro_spalla)
    co.slice_field(bm, lambda c: c.y - 0.055 if abs(c.x) < 0.16 else 1.0)
    bm.to_mesh(coat.data)
    bm.free()
    me = coat.data
    lay = me.uv_layers.new(name="UVMap")
    me.materials.clear()
    for m in (fm, bmt, sm):
        me.materials.append(m)
    vn = [v.normal.copy() for v in me.vertices]
    quota = lambda z: min(0.998, max(0.002, (z - 0.800) / 0.560))
    for p in me.polygons:
        p.use_smooth = True
        c, seg = p.center, 1 if p.center.x > 0 else -1
        qs = [me.vertices[i].co for i in p.vertices]
        if giro_spalla(c) > 0 and c.z > 1.16:
            p.material_index = 2
            us = [math.atan2(q.y - 0.037, q.z - 1.277) / TAU + 0.5 for q in qs]
            us = [u + 1 if max(us) - u > 0.5 else u for u in us]
            uv = [(u, 1 - (abs(q.x) - 0.150) / 0.425) for u, q in zip(us, qs)]
        else:
            davanti = c.y < 0.055
            p.material_index = 0 if davanti else 1
            us = [torso_u(q, vn[i], seg, davanti) for q, i in zip(qs, p.vertices)]
            if not davanti:
                us = [seg * (2 * 0.142 + 0.17 * 0.75) - u for u in us]
            uv = [(0.5 + u / 0.420, quota(q.z)) for u, q in zip(us, qs)]
        for li, q in zip(p.loop_indices, uv):
            lay.data[li].uv = q
    paint(coat, "#ffffff")
    piatto = lambda c, n, qs: [(0.5 + q.x / 0.420, quota(q.z)) for q in qs]

    # Gilet con le costole, camicia grigia e colletto.
    ve = inflate(base.copy(), lambda v: 0.0110)
    for _ in range(3):
        bmesh.ops.smooth_vert(ve, verts=ve.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    cut_field(ve, lambda v: min(0.098 - abs(v.co.x), 0.0 - v.co.y, v.co.z - lerp_table([(0, 0.876), (0.035, 0.862), (0.075, 0.888)], abs(v.co.x), soft=False), 1.268 + 0.55 * abs(v.co.x) - v.co.z))
    vest = uv_giro(co.hem(thin(add("gilet", ve, wool), 1100), 0.004, 0.010), piatto, fm)
    sh = inflate(base.copy(), lambda v: 0.007)
    cut_field(sh, lambda w: min(0.080 - abs(w.co.x) if w.co.y < 0.03 else min(0.105 - radial(w.co), w.co.z - 1.315), radial(w.co) - 0.0585 if w.co.z > 1.30 else 1, w.co.z - 1.21))
    shirt = paint(thin(add("camicia", sh, cotton), 600), "#a9a8b1")
    collar = co.shirt_collar("#b3b2bb", cotton)

    # Rever a scialle: dal punto in basso sale largo sul petto e gira dietro il collo.
    F = lambda x, z, l: front(x, z, l)[0]
    st = [
        [F(0.0565, 1.140, -0.001), F(0.0565, 1.141, 0.005), F(0.0570, 1.142, 0.006), F(0.0580, 1.143, 0.005), F(0.0590, 1.144, 0.0045), F(0.0592, 1.144, 0.0005)],
        [F(0.0570, 1.180, -0.001), F(0.0570, 1.182, 0.006), F(0.0640, 1.183, 0.0080), F(0.0750, 1.186, 0.0070), F(0.0850, 1.190, 0.0052), F(0.0853, 1.190, 0.0005)],
        [F(0.0585, 1.230, -0.001), F(0.0585, 1.232, 0.006), F(0.0720, 1.233, 0.0085), F(0.0930, 1.235, 0.0070), F(0.1090, 1.238, 0.0052), F(0.1093, 1.238, 0.0005)],
        [F(0.0625, 1.285, -0.001), F(0.0625, 1.287, 0.006), F(0.0780, 1.286, 0.0090), F(0.0990, 1.284, 0.0075), F(0.1165, 1.282, 0.0055), F(0.1168, 1.282, 0.0005)],
        [V((0.0660, -0.030, 1.322)), V((0.0660, -0.036, 1.338)), V((0.0790, -0.048, 1.336)), V((0.0980, -0.046, 1.326)), V((0.1200, -0.034, 1.318)), V((0.1200, -0.034, 1.314))],
        [V((0.0710, 0.010, 1.350)), V((0.0715, 0.008, 1.380)), V((0.0820, 0.006, 1.384)), V((0.1010, 0.004, 1.368)), V((0.1190, 0.004, 1.350)), V((0.1190, 0.004, 1.346))],
        [V((0.0530, 0.078, 1.352)), V((0.0560, 0.084, 1.388)), V((0.0650, 0.095, 1.388)), V((0.0760, 0.110, 1.366)), V((0.0840, 0.118, 1.342)), V((0.0838, 0.117, 1.338))],
        [V((0, 0.100, 1.352)), V((0, 0.105, 1.391)), V((0, 0.117, 1.390)), V((0, 0.128, 1.366)), V((0, 0.132, 1.336)), V((0, 0.130, 1.332))],
    ]
    rows = ca.sheet(ca.both(st), 64, tree, (None, None, 0.0100, 0.0090, 0.0056, 0.0005))
    # In fondo il nero del ricamo: dietro il collo (sopra la stampa) resta tinta unita.
    lapel = uv_giro(add("rever", grid(rows), wool), lambda c, n, qs: piatto(c, n, qs) if c.y < 0.0 else [(0.02, 0.02)] * len(qs), fm)
    lt = surface(lapel)
    trim = [tube([r_[4] + (r_[4] - r_[3]).normalized() * 0.0006 for r_ in rows], 0.0030, 84, 6)]
    for s in (-1, 1):
        trim.append(tube([co.section(front, 0, 0.0, x=s * (cuff - 0.012))[j][0] for j in list(range(0, 64, 2)) + [0]], 0.0026, 40, 5))
    trim_o = paint(add("bordo_arancio", merge(*trim), silk), orange)
    fil = [tube([front(s * (gap(z) + 0.0030), z, 0.0004)[0] for z in (0.872, 0.92, 0.98, 1.04, 1.09, 1.138)], 0.0030, 22, 6) for s in (-1, 1)]
    fil_o = paint(add("bordo_rosso", merge(*fil), silk), red)
    oro = [button(front, s * (gap(z) + 0.0170), z, 0.0078, 0.0004) for s in (-1, 1) for z in (0.915, 0.965)]
    oro_o = paint(add("bottoni", merge(*oro), material("oro", 0.3, 0.7)), "#e0b24a")

    # Fiocco: ali, nodo e due code a righe.
    vf = surface(vest)
    by, bz = -0.082, 1.2950
    bow = uv_giro(add("fiocco", ca.bow_tie((0, by, bz), 0.084, 0.043), silk), lambda c, n, qs: [(0.5 + q.x / 0.172, 0.5 + (q.z - bz) / 0.088) for q in qs], bow_m)
    code = []
    cs = (red, "#f7b92e", "#f07a1e", "#f7b92e", red)
    for s in (-1, 1):
        for i, col in enumerate(cs):
            rr = []
            for t in (0, 0.25, 0.5, 0.75, 1.0):
                w0, w1 = 0.007 + 0.013 * t, 0.026 * t + 0.004
                row = []
                for e in range(4):
                    k = (i + e / 3) / 5 - 0.5
                    x = s * (0.004 + w1 + k * 2 * w0)
                    z = bz - 0.012 - (0.062 + 0.010 * k * s * s) * t
                    y = min(vf(x, z, 0.0055)[0].y, by + 0.010) if t > 0.2 else by + 0.004
                    row.append(V((x, y - 0.0022 * math.sin(k * 9) * t, z)))
                rr.append(row)
            code.append((col, grid(rr)))
    code_o = [paint(ci.fuori(add("code_" + n, merge(*[b for c, b in code if c == col]), silk), ci.AVANTI), col) for n, col in (("rosse", red), ("gialle", "#f7b92e"), ("arancio", "#f07a1e"))]
    nodo = paint(add("nodo", lathe([(0.0100, -0.0165), (0.0142, -0.0140), (0.0155, 0), (0.0142, 0.0140), (0.0100, 0.0165), (0, 0.017)], (0, bz, -(by - 0.003)), (0, 1, 0), 16), silk), lambda c, n: srgb(red) if abs(math.atan2(c.x, c.z - 0.08) * 3 % 2 - 1) > 0.42 else srgb("#f07a1e"))

    # Pantaloni: ossa della gamba davanti, bordo arancio di lato; scarpe nere.
    legs = co.trousers(body, black, wool, top=0.925, crease=False, tris=2500, low=0.082)
    me = legs.data
    lay = me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        s = 1 if p.center.x > 0 else -1
        for li, vi in zip(p.loop_indices, p.vertices):
            q = me.vertices[vi].co
            u = (q.x * s - ma.leg_x(q.z)) / 0.180 + 0.5
            lay.data[li].uv = (u, 1 - (0.930 - q.z) / 0.850) if p.normal.y < -0.12 else (0.01, 0.995)
    me.materials.clear()
    me.materials.append(gm)
    paint(legs, "#ffffff")
    ltree = surface(legs).tree
    side = bmesh.new()
    for s in (-1, 1):
        strap(ltree, [(s * 0.30, 0.040, z) for z in (0.92, 0.80, 0.62, 0.45, 0.28, 0.090)], 0.0052, 0.0006, 0.0020, 26, smooth=4, bm=side, cross=2)
    side_o = paint(add("bande", side, silk), orange)
    shoes = co.shoes(body, "#1f1c21", "#b5481c", leather)

    don = co.donor(coat, body, arm)
    for x in (coat, lapel, trim_o, fil_o, oro_o, vest):
        weights(x, don, arm)
    co.drop(don)
    for x in (shirt, legs, side_o, shoes):
        weights(x, body, arm)
    weights(collar, body, arm, co.collar_weights)
    for x in (bow, nodo, *code_o):
        weights(x, body, arm, lambda c: {"Spine": 1.0})
    return [coat, vest, shirt, collar, lapel, trim_o, fil_o, oro_o, bow, nodo, *code_o, legs, side_o, shoes]


# ---------------------------------------------------------------- nonna


def outfit_grandma(body, arm):
    """Nonna: cardigan di lana a disegni coi bottoni di legno, scialle a fiorellini con la spilla, gonna di lana e pantofole."""
    cloth, wool, wood, gold = material("cotone", 0.9), material("lana_gonna", 0.95), material("legno", 0.55), material("oro", 0.35, 0.6)
    plum, cream, rib = "#834050", "#d8b598", "#713244"
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    shirt, shirt_trim = ca.under(base, "#b9bbc1", cloth, 400, 1.10, 0.09)
    low, cuff, vz = 0.900, 0.553, 1.158
    vu = lambda z: 0.074 * max(0.0, (z - vz) / 0.175) ** 0.85 if z > vz else -1.0

    def dd(c):
        x = abs(c.x)
        a = smoothstep(0.16, 0.22, x)
        wave = noise.noise(V((c.x * 11, c.y * 11, c.z * 16 + 5))) * 0.0030 * smoothstep(1.12, 1.0, c.z)
        return (0.0145 + 0.004 * smoothstep(1.10, 1.0, c.z) * smoothstep(low, low + 0.05, c.z) + wave) * (1 - a) + (0.0150 + 0.007 * smoothstep(0.24, 0.42, x) + ca.folds(c, 1.25)) * a

    def edge(c):
        n = (abs(c.x) - vu(c.z) if c.z > vz else math.hypot(c.x, c.z - vz) + 0.0005) if c.y < 0.03 else 1
        return min(cuff - abs(c.x), n, radial(c) - 0.080 if c.z > 1.30 else 1, c.z - low)

    o = shell(base, dd, edge, "cardigan", material("maglia", 0.95), "#ffffff", 4600, 1)
    # Disegno a maglia: greche di quadretti chiari, in punti interi.
    greca = np.array([[int(k) for k in r_] for r_ in (
        "000000000000", "000000000000", "010001000100", "000000000000", "111011101110", "111011101110", "010001000100", "111111011111", "110111110111", "111111011111", "010001000100", "111011101110", "111011101110", "000000000000", "010001000100", "000000000000", "000000000000", "000000000000",
        "000100000100", "001110001110", "011011011011", "110001110001", "000000000000", "000000000000")])
    A_, B_ = ca.hexa(plum), ca.hexa(cream)

    def draw(P_, N_):
        x, y, z = P_.T
        manica = np.abs(x) > 0.178
        lato = np.abs(N_[:, 0]) > 0.72
        u = np.where(manica, np.where(np.abs(N_[:, 2]) > 0.7, y, z), np.where(lato, y, x))
        v = np.where(manica, 1.352 - np.abs(x), z)
        i, j = np.floor(u / 0.0056).astype(int), np.floor((v - 1.060) / 0.0056).astype(int)
        m = greca[j % 24, i % 12][:, None]
        col = A_ * (1 - m) + B_ * m
        return col * ca.knit_shade(P_, N_, 0.0056) ** 1.5

    ca.printed(o, "cardigan", draw, (-0.150, 0.150, 0.900, 1.330))
    front = surface(o)
    lana = material("coste", 0.95)
    out = []
    for test, sec, n, col in (
        (lambda c: c.z > 1.14 and radial(c) < 0.16, (0.006, 0.017, 0.0055), 48, rib),
        (lambda c: c.z < low + 0.015, (0.006, 0.040, 0.0052), 44, rib),
        (lambda c: c.x > cuff - 0.012, (0.006, 0.036, 0.0052), 24, rib),
        (lambda c: c.x < -cuff + 0.012, (0.006, 0.036, 0.0052), 24, rib),
    ):
        t = add("coste", ribbed(o, test, *sec, n, 0.20, 5), lana)
        paint(t, col)
        at = t.data.color_attributes["Color"].data
        for i in range(len(at)):
            if (i // 8) % 2 == 0:
                at[i].color = (*(q * 0.66 for q in at[i].color[:3]), 1)
        out.append(t)
    # Abbottonatura al centro, a coste, coi bottoni a quattro fori.
    ztop = vz + 0.004
    band = []
    for k in range(-2, 3):
        band.append(tube([front(k * 0.0054, z, 0.0012)[0] for z in np.linspace(ztop - abs(k) * 0.001, 0.868, 9)], 0.0033, 12, 6, flat=1.0))
    band_o = paint(add("abbottonatura", merge(*band), lana), rib)
    bf = surface(band_o)
    btn, holes = [], []
    for z in (1.128, 1.060, 0.992, 0.924):
        p, n = bf(0, z, 0.0)
        p = V((0, min(p.y, bf(0.005, z)[0].y) - 0.0006, z))
        btn.append(lathe([(0.0098, -0.002), (0.0112, 0.0006), (0.0112, 0.0026), (0.0098, 0.0040), (0.0080, 0.0030), (0, 0.0028)], (p.x, p.z, -p.y), (0, 0, 1), 14))
        for dx in (-1, 1):
            for dz in (-1, 1):
                holes.append(lathe([(0.0015, 0.0), (0.0013, 0.0004), (0, 0.0004)], (dx * 0.0027, z + dz * 0.0027, -p.y + 0.0030), (0, 0, 1), 6))
    btn_o, holes_o = paint(add("bottoni", merge(*btn), wood), "#a9764f"), paint(add("fori", merge(*holes), wood), "#4c2c1c")

    # Scialle: dal rotolo al collo scende sulle spalle, due punte davanti e una dietro.
    F = lambda x, z, l=0.0: front(x, z, l)[0]
    sf = image_material("stampa_vg_scialle", os.path.join(STAMPE, "stampa_scialle.png"), 0.92)
    st = [
        [F(0.056, 1.062), F(0.057, 1.062), F(0.058, 1.062), F(0.059, 1.062), F(0.060, 1.062), F(0.061, 1.062), F(0.062, 1.062)],
        [F(0.048, 1.118), F(0.053, 1.117), F(0.060, 1.115), F(0.068, 1.113), F(0.076, 1.111), F(0.083, 1.109), F(0.090, 1.107)],
        [F(0.050, 1.185), F(0.057, 1.183), F(0.070, 1.178), F(0.084, 1.173), F(0.098, 1.168), F(0.112, 1.163), F(0.126, 1.158)],
        [F(0.058, 1.262), F(0.067, 1.262), F(0.084, 1.254), F(0.103, 1.244), F(0.122, 1.234), F(0.140, 1.224), F(0.160, 1.212)],
        [V((0.066, -0.040, 1.330)), V((0.078, -0.052, 1.336)), V((0.100, -0.050, 1.318)), V((0.128, -0.050, 1.300)), V((0.155, -0.048, 1.286)), V((0.180, -0.045, 1.274)), V((0.205, -0.040, 1.262))],
        [V((0.072, 0.012, 1.378)), V((0.086, 0.004, 1.392)), V((0.108, 0.004, 1.372)), V((0.135, 0.010, 1.352)), V((0.162, 0.014, 1.342)), V((0.188, 0.018, 1.334)), V((0.218, 0.022, 1.328))],
        [V((0.058, 0.074, 1.392)), V((0.068, 0.088, 1.412)), V((0.088, 0.104, 1.380)), V((0.112, 0.112, 1.330)), V((0.138, 0.114, 1.290)), V((0.166, 0.110, 1.262)), V((0.198, 0.100, 1.240))],
        [V((0.030, 0.098, 1.398)), V((0.036, 0.114, 1.420)), V((0.046, 0.130, 1.380)), V((0.058, 0.134, 1.300)), V((0.072, 0.130, 1.230)), V((0.086, 0.126, 1.170)), V((0.102, 0.122, 1.118))],
        [V((0, 0.104, 1.400)), V((0, 0.120, 1.422)), V((0, 0.137, 1.380)), V((0, 0.140, 1.290)), V((0, 0.136, 1.200)), V((0, 0.130, 1.110)), V((0, 0.126, 1.018))],
    ]
    nA, nW = 72, 12
    cols = [catmull([k[c] for k in ca.both(st)], nA) for c in range(7)]
    rows, uvs, tree = [], [], front.tree
    for i in range(nA + 1):
        prof = catmull([c[i] for c in cols], nW)
        row, uv, s_ = [], [], 0.0
        capo = smoothstep(0, 9, min(i, nA - i))
        for j, p in enumerate(prof):
            t = j / nW
            if j:
                s_ += (p - prof[j - 1]).length
            uv.append(s_ / 0.090)
            # Pieghe: onde che corrono dal collo verso le punte.
            f = (math.sin(t * 15 + 1.3 * math.sin(i * 0.27)) * 0.0055 + 0.0030 * math.sin(t * 26 + i * 0.15)) * math.sin(math.pi * min(1, 0.12 + t)) * capo
            alza = 0.0070 + 0.0050 * capo * math.sin(math.pi * t) + f
            if j <= 2 and 21 < i < nA - 21:
                row.append(p)
                continue
            h = tree.find_nearest(p)
            far = (p - h[0]).dot(h[1])
            row.append(h[0] + h[1] * (alza if far < alza or t > 0.55 else far * (1 - t) + alza * t))
        rows.append(row)
        uvs.append(uv)
    # La stampa segue ogni filo della stoffa: lunghezza vera dal centro della schiena.
    lungo = []
    for j in range(nW + 1):
        q = [0.0]
        for i in range(nA):
            q.append(q[-1] + (rows[i + 1][j] - rows[i][j]).length / 0.090)
        lungo.append([k - q[nA // 2] for k in q])
    sc = grid(rows)
    sc.verts.index_update()
    lay = sc.loops.layers.uv.new("UVMap")
    for f in sc.faces:
        for l in f.loops:
            i, j = divmod(l.vert.index, nW + 1)
            l[lay].uv = (lungo[j][i], uvs[i][j])
    scarf = add("scialle", sc, sf)
    ci.fuori(scarf, lambda p: V((p.x, p.y - 0.03, 0.03)))
    apply(scarf, ("SMOOTH", {"factor": 0.4, "iterations": 2}))
    ca.fold_rim(scarf, 0.0035, 0.007)
    paint(scarf, "#ffffff")
    # Spilla: cammeo rosa in una corona d'oro.
    ss = surface(scarf)
    p, n = ss(0.0870, 1.212, 0.0)
    n = (n * 0.4 + V((0, -1, 0)) * 0.6).normalized()
    m = co.frame(p + n * 0.003, n)
    petali = [co.ball(m @ V((math.cos(a) * 0.0130, math.sin(a) * 0.0160, 0.0002)), 0.0042, 6, 4) for a in (TAU * k / 12 for k in range(12))]
    petali.append(tube([m @ V((math.cos(a) * 0.0098, math.sin(a) * 0.0126, 0.0020)) for a in (TAU * k / 18 for k in range(19))], 0.0018, 18, 5))
    spilla = paint(add("spilla", merge(*petali), gold), "#b98f5a")
    gem = lathe([(1.0, 0), (0.92, 0.35), (0.65, 0.72), (0.3, 0.95), (0, 1.0)], (0, 0, 0), (0, 1, 0), 16)
    bmesh.ops.transform(gem, matrix=m @ Matrix.Diagonal((0.0090, 0.0118, 0.0062, 1)), verts=gem.verts)
    gem_o = paint(add("cammeo", gem, material("perla", 0.2)), "#eeb0a2")

    # Gonna di lana a pieghe larghe, fino a metà polpaccio.
    legs = ci.albero(body)
    w = ci.Involucro([("c", z) for z in ci.passi(0.960, 0.300, 16)], 60, V((0, 0.030, 0.9)), lambda z: 0.030)
    w.misura([legs], 0.011).liscia(6, 0.0).cade(0.0)

    def pieghe(r_, a, p):
        t = smoothstep(0.95, 0.30, p.z)
        k = math.cos(a * 12 + 0.5 * math.sin(a * 2))
        return r_ + 0.030 * t + 0.0090 * k * smoothstep(0.93 - 0.12 * max(0, -math.cos(a)), 0.60, p.z)
    w.muovi(pieghe)
    skirt = co.hem(add("gonna", w.bm(), wool), 0.004, 0.028)
    tw = srgb("#5d5560")

    def tessuto(c, n):
        k = 1 + 0.10 * noise.noise(V((c.x * 30, c.y * 90, c.z * 30)))
        return tuple(q * k for q in tw)
    paint(skirt, tessuto)
    # Calze di lana e pantofole col pompon.
    calze = mannequin(body, 0.0095, 8, 0.05, 0.60)
    inflate(calze, lambda v: 0.0005 + 0.0022 * math.sin(v.co.z * 170 + 5 * noise.noise(v.co * 6)) * smoothstep(0.26, 0.14, v.co.z))
    cut_field(calze, lambda v: min(0.40 - v.co.z, v.co.z - 0.070))
    calze_o = paint(thin(add("calze", calze, cloth), 1300), "#cbb3a2")
    pf = mannequin(body, 0.0072, 4, -0.02, 0.15)
    inflate(pf, lambda v: 0.0055 * smoothstep(0.0, 0.03, v.co.z))
    cut_field(pf, lambda v: 0.082 + 0.10 * (v.co.y - 0.045) - v.co.z)
    pantofole = thin(add("pantofole", pf, wool), 800)
    bm = bmesh.new()
    bm.from_mesh(pantofole.data)
    for q in (0.0150, 0.0170):
        co.slice_field(bm, lambda c, q=q: c.z - q)
    bm.to_mesh(pantofole.data)
    bm.free()
    co.hem(pantofole, 0.005, 0.010)
    paint(pantofole, lambda c, n: srgb("#5a2c3c") if c.y < 0.016 else srgb("#a34f68"))
    pt = surface(pantofole).tree
    pom, lana_ = [], []
    for s in (-1, 1):
        rr = []
        for k in range(26):
            a = TAU * k / 26
            q = pt.find_nearest(V((s * 0.092 + math.sin(a) * 0.06, 0.045 - math.cos(a) * 0.07, 0.080 + 0.10 * (-math.cos(a) * 0.055))))
            rr.append(q[0])
        h = pt.ray_cast(V((s * 0.104, -0.074, 0.3)), V((0, 0, -1)))
        b = co.ball(h[0] + V((0, 0, 0.010)), 0.0165, 14, 9)
        for v in b.verts:
            v.co += (v.co - h[0] - V((0, 0, 0.010))).normalized() * 0.0028 * noise.noise(v.co * 190)
        pom.append(b)
    pom_o = paint(add("pompon", merge(*pom), material("maglia", 0.95)), "#ecd9c6")

    don = co.donor(o, body, arm)
    for x in (o, band_o, btn_o, holes_o, scarf, *out):
        weights(x, don, arm)
    co.drop(don)
    chest = ca.anchored(body, V((0.087, -0.06, 1.212)))
    for x in (spilla, gem_o):
        weights(x, body, arm, chest)
    for x in (shirt, shirt_trim, calze_o, pantofole, pom_o):
        weights(x, body, arm)
    co.grembo((skirt,), skirt, body)
    weights(skirt, body, arm, ci.pesi_gonna)
    return [o, *out, band_o, btn_o, holes_o, scarf, spilla, gem_o, skirt, calze_o, pantofole, pom_o, shirt, shirt_trim]


# ---------------------------------------------------------------- tunica


def pelle_gambe(body, arm, alto):
    """Stinchi e piedi nudi con la tinta del collo (vedi costumi_interi.petto)."""
    low = next(o for o in arm.children if o.type == "MESH")
    mw, uv = low.matrix_world, low.data.uv_layers.active.data
    poly = max((p for p in low.data.polygons if abs((mw @ p.center).x) < 0.1), key=lambda p: (mw @ p.center).z)
    tone = uv[max(poly.loop_indices, key=lambda l: (mw @ low.data.vertices[low.data.loops[l].vertex_index].co).z)].uv.copy()
    bm = mannequin(body, 0.0070, 9, -0.02, alto + 0.03)
    # Caviglia più sottile dello stivale del corpo, piede un po' più piccolo della scarpa.
    inflate(bm, lambda v: -0.0060 - 0.0075 * gauss(v.co.z, 0.135, 0.050) - 0.003 * smoothstep(0.16, 0.30, v.co.z))
    cut_field(bm, lambda v: alto - v.co.z)
    piedi = thin(add("pelle_gambe", bm, low.data.materials[0]), 1300)
    lay = piedi.data.uv_layers.new(name="UVMap")
    for l in lay.data:
        l.uv = tone
    dita = []
    t = surface(piedi).tree
    for s in (-1, 1):
        for k, (dx, r_) in enumerate(((-0.0270, 0.0118), (-0.0095, 0.0092), (0.0050, 0.0085), (0.0185, 0.0080), (0.0305, 0.0074))):
            h = t.ray_cast(V((s * (0.110 + dx), -0.4, 0.024)), V((0, 1, 0)))
            if h[0]:
                dita.append(co.ball(h[0] + V((0, 0.0045, -0.004)), r_, 8, 5, 0.86))
    d = add("dita", merge(*dita), low.data.materials[0])
    lay = d.data.uv_layers.new(name="UVMap")
    for l in lay.data:
        l.uv = tone
    return paint(piedi, "#ffffff"), paint(d, "#ffffff")


def outfit_tunica(body, arm):
    """Tunica di lino grezzo con lo scollo a goccia, manto bruno e rosso sulla spalla, corda in vita, sandali."""
    lino, manto_m, corda_m, cuoio = material("lino", 0.95), material("panno", 0.95), material("corda", 0.9), material("cuoio", 0.55)
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    skin = ci.petto(base, arm, 0.085, 1.235)
    li = srgb("#bfab97")

    def trama(c, n):
        """Lino: fili più chiari e più scuri nei due versi, appena accennati."""
        k = 1 + 0.07 * noise.noise(V((c.x * 7, c.y * 7, c.z * 160))) + 0.07 * noise.noise(V((c.x * 160, c.y * 60, c.z * 7))) + 0.05 * noise.noise(c * 9)
        return tuple(q * k for q in li)

    def d(c):
        x = abs(c.x)
        a = smoothstep(0.15, 0.22, x)
        bell = smoothstep(0.30, 0.545, x)
        g_ = math.atan2(c.z - 1.272, c.y - 0.037)
        return (0.0125 + 0.0035 * smoothstep(1.12, 1.0, c.z) * math.sin(math.atan2(c.x, 0.03 - c.y) * 16) * 0.5) * (1 - a) + (0.0135 + 0.020 * bell + co.creases(c, 1.1) * (1 - 0.5 * bell) + 0.0035 * bell * math.sin(g_ * 5 + 1)) * a

    def edge(c):
        x = abs(c.x)
        if c.y < 0.03:
            tondo = c.z - (1.292 + 0.060 * (x / 0.070) ** 2.2 + 0.10 * smoothstep(-0.02, 0.03, c.y))
            goccia = math.hypot(x / 0.0105, max(0, 1.290 - c.z) / 0.030) - 1
            n = min(1, -tondo)
            n = min(n, goccia * 0.010) if c.z > 1.255 else n
            n = min(n, radial(c) - 0.071) if c.z > 1.30 else n
        else:
            n = radial(c) - 0.071 if c.z > 1.28 else 1
        return min(0.545 - x, n, c.z - 0.974)

    bm = base.copy()
    inflate(bm, lambda v: d(v.co))
    for v in bm.verts:
        b = smoothstep(0.32, 0.545, abs(v.co.x))
        v.co.z -= 0.016 * b * smoothstep(1.30, 1.23, v.co.z)
    cut_field(bm, lambda v: edge(v.co))
    top = thin(add("tunica", bm, lino), 4100)
    front = surface(top)
    ca.fold_rim(top, 0.0035, 0.022)
    paint(top, trama)
    punti = [tube([front.tree.find_nearest(V((x, -0.07, 1.281 + 0.060 * min(1, abs(x) / 0.070) ** 2.2)))[0] for x in np.linspace(sg * 0.013, sg * 0.066, 8)], 0.0009, 16, 4) for sg in (-1, 1)]

    # Gonna della tunica: pieghe morbide fino a sotto il ginocchio.
    legs = ci.albero(body)
    w = ci.Involucro([("c", z) for z in ci.passi(0.986, 0.255, 18)], 78, V((0, 0.030, 0.9)), lambda z: 0.030)
    w.misura([legs], 0.012).liscia(6, 0.0).cade(0.0)

    def pieghe(r_, a, p):
        t = smoothstep(0.97, 0.25, p.z)
        k = math.cos(a * 13 + 0.9 * math.sin(a * 3 + 0.6)) * (0.6 + 0.5 * noise.noise(V((math.sin(a) * 1.3, math.cos(a) * 1.3, 0.3))) + 0.2)
        return r_ + 0.036 * t + 0.0115 * k * smoothstep(0.985 - 0.16 * max(0, -math.cos(a)), 0.62, p.z)
    w.muovi(pieghe)
    skirt = co.hem(add("gonna", w.bm(), lino), 0.004, 0.030)
    paint(skirt, trama)
    gt = surface(skirt)

    # Corda in vita: due capi attorcigliati, nodo e frange.
    cord = []
    S_ = co.section(front, 0.980, 0.0070, 100, 0.030)
    for ph in (0, math.pi):
        pts = [q + V((0, 0, 0.0050 * math.cos(j * TAU / 100 * 21 + ph))) + V((n.x, n.y, 0)).normalized() * 0.0042 * math.sin(j * TAU / 100 * 21 + ph) for j, (q, n) in enumerate(S_)]
        cord.append(grid([[p + (V((0, 0, 1)) * math.cos(b) + V((p.x, p.y - 0.03, 0)).normalized() * math.sin(b)) * 0.0052 for b in (TAU * k / 4 for k in range(4))] for p in pts], close_u=True, close_v=True))
    kx = 0.050
    q = front(kx, 0.980, 0.010)[0]
    cord.append(co.ball(q, 0.0135, 12, 8))
    for dx, ln in ((-0.008, 0.190), (0.012, 0.150)):
        line = [V((kx + dx * t * 1.4, min(gt(kx + dx * t * 1.4, 0.975 - ln * t, 0.0075)[0].y, q.y + 0.004), 0.975 - ln * t)) for t in (0, 0.25, 0.5, 0.75, 1)]
        cord.append(tube(line, 0.0056, 10, 6))
        f = line[-1]
        cord.append(co.ball(f, 0.0085, 9, 6))
        cord.append(lathe([(0.0060, 0.0), (0.0085, -0.012), (0.0105, -0.034), (0.0085, -0.036), (0, -0.034)], (f.x, f.z, -f.y), sides=11))
    corda = paint(add("corda", merge(*cord), corda_m), lambda c, n: tuple(k * (0.86 + 0.16 * math.sin((c.x + c.y * 0.9 + c.z * 0.6) * 620)) for k in srgb("#a78256")))

    # Manto: dalla spalla sinistra al fianco destro e su per la schiena, a pieghe lunghe, col bordo rosso.
    U_ = [(0.058, 0.022, 1.385), (0.044, -0.055, 1.325), (0.004, -0.075, 1.242), (-0.062, -0.080, 1.150), (-0.128, -0.050, 1.070), (-0.172, 0.030, 1.030), (-0.128, 0.110, 1.075), (-0.050, 0.120, 1.170), (0.020, 0.112, 1.270), (0.054, 0.085, 1.355)]
    L_ = [(0.186, 0.028, 1.345), (0.172, -0.050, 1.262), (0.128, -0.075, 1.140), (0.040, -0.090, 1.010), (-0.080, -0.080, 0.900), (-0.190, 0.030, 0.850), (-0.100, 0.135, 0.900), (0.036, 0.130, 1.020), (0.126, 0.112, 1.150), (0.172, 0.085, 1.270)]
    A, K = 96, 24

    def anello(pts):
        """Curva chiusa morbida per i punti dati."""
        P0 = [V(p) for p in pts]
        n = len(P0)
        out = []
        for i in range(A):
            t = i / A * n
            k = int(t)
            t -= k
            a, b, c, e = (P0[(k + q_) % n] for q_ in (-1, 0, 1, 2))
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t**3))
        return out

    alto, basso = anello(U_), anello(L_)
    alberi = [front.tree, gt.tree, surface(corda).tree]
    asse = lambda z: V((0, 0.030, z))
    # Distanza dal corpo di ogni punto, poi ammorbidita: la stoffa tesa salta gli avvallamenti.
    def fuori_di(p):
        k = smoothstep(1.08, 1.34, p.z)
        c = V((0.108 * k, 0.030, p.z - 0.115 * k))
        dd_ = (p - c).normalized()
        best = 0.0
        for tr in alberi:
            h = tr.ray_cast(c + dd_ * 0.7, -dd_)
            if h[0] is not None:
                best = max(best, (h[0] - c).dot(dd_))
        return c, dd_, best
    dat = [[fuori_di(alto[i].lerp(basso[i], j / K)) for i in range(A)] for j in range(K + 1)]
    R = [[x[2] for x in r_] for r_ in dat]
    raw = [r_[:] for r_ in R]
    for _ in range(5):
        R = [[(R[j][i] * 2 + R[j][i - 1] + R[j][(i + 1) % A] + R[max(0, j - 1)][i] + R[min(K, j + 1)][i]) / 6 for i in range(A)] for j in range(K + 1)]
    R = [[max(a, b - 0.001) for a, b in zip(x, y)] for x, y in zip(R, raw)]
    rows = []
    for j in range(K + 1):
        t, row = j / K, []
        for i in range(A):
            c, dd_, _ = dat[j][i]
            g_ = i / A * TAU
            f = 0.0125 * (0.5 + 0.5 * math.cos(t * TAU * 4.3 + 0.8 * math.sin(g_) + 0.5 * math.sin(2 * g_ + 1))) ** 1.5 + 0.0022 * math.sin(t * 40 + 3 * math.sin(g_ * 2))
            f *= smoothstep(0, 0.05, t) * smoothstep(1.0, 0.95, t)
            row.append(c + dd_ * (R[j][i] + 0.0062 + 0.0045 * gauss((c + dd_ * R[j][i]).z, 0.980, 0.022) + f))
        rows.append(row)
    ma_ = add("manto", grid(rows, close_u=True), manto_m)
    ci.fuori(ma_, lambda p: V((p.x - 0.108 * smoothstep(1.08, 1.34, p.z), p.y - 0.03, 0.115 * smoothstep(1.08, 1.34, p.z))))
    apply(ma_, ("SMOOTH", {"factor": 0.35, "iterations": 1}))
    bruno, rosso = srgb("#8d5534"), srgb("#8a3324")
    ids = iter(range(len(ma_.data.vertices)))
    nv = (K + 1) * A

    def tinta(c, n):
        i = next(ids)
        t = (i // A) / K if i < nv else 0.5
        k = 1 + 0.12 * noise.noise(V((c.x * 14, c.y * 14, c.z * 14))) + 0.07 * noise.noise(V((c.x * 120, c.y * 120, c.z * 120)))
        m_ = 0.35 * smoothstep(0.30, 0.68, t) + 0.65 * smoothstep(0.70, 0.76, t)
        b = [x * (1 - m_) + y * m_ for x, y in zip(bruno, rosso)]
        return tuple(q_ * k for q_ in b)
    paint(ma_, tinta)
    ca.fold_rim(ma_, 0.0040, 0.012)
    at = ma_.data.color_attributes["Color"].data
    kd = KDTree(nv)
    for i in range(nv):
        kd.insert(ma_.data.vertices[i].co, i)
    kd.balance()
    for i in range(nv, len(at)):  # risvolti: la tinta del bordo, più scura
        at[i].color = (*(q_ * 0.72 for q_ in at[kd.find(ma_.data.vertices[i].co)[1]].color[:3]), 1)
    cuc = paint(add("impunture", merge(*punti), lino), "#a89a86")

    # Gambe nude e sandali di cuoio.
    gambe, dita = pelle_gambe(body, arm, 0.40)
    suola = mannequin(body, 0.0070, 5, -0.03, 0.12)
    inflate(suola, lambda v: 0.0030)
    cut_field(suola, lambda v: 0.0135 - v.co.z)
    for v in suola.verts:
        v.co.z = max(v.co.z, -0.001)
    so = thin(add("suole", suola, cuoio), 280)
    apply(so, ("SOLIDIFY", {"thickness": 0.004, "offset": -1, "use_rim": True}))
    paint(so, "#4a2d1c")
    gtree = surface(gambe).tree
    cin = bmesh.new()
    for s in (-1, 1):
        cx = s * 0.108
        for y, hw in ((-0.052, 0.040), (-0.022, 0.040)):
            strap(gtree, [(cx - 0.050, y + 0.004, 0.012), (cx - 0.036, y, 0.045), (cx, y - 0.002, 0.075), (cx + 0.036, y, 0.045), (cx + 0.050, y + 0.004, 0.012)], 0.0075, 0.0006, 0.0028, 11, smooth=4, bm=cin, cross=2)
        strap(gtree, [(cx, -0.060, 0.060), (cx, -0.030, 0.075), (cx - s * 0.006, 0.000, 0.090), (cx - s * 0.010, 0.014, 0.125)], 0.0060, 0.0014, 0.0030, 9, smooth=4, bm=cin, cross=2)
    anelli = []
    bg = surface(gambe)
    for s in (-1, 1):
        for z, inc in ((0.128, 0.0), (0.156, 0.0)):
            anelli.append(co.strip(ci.giro_gamba(gtree, s, z, 0.0008, 24), 0.0068, 0.0028, True))
    cin_o = paint(add("cinturini", merge(cin, *anelli), cuoio), "#6d432a")

    co.grembo((corda, ma_, skirt), skirt, body)
    dt = co.donor(top, body, arm)
    for x in (top, cuc):
        weights(x, dt, arm)

    def pesi_manto(o_):
        weights(o_, dt, arm)
        nomi = {g_.index: g_.name for g_ in o_.vertex_groups}
        for v in o_.data.vertices:
            k = smoothstep(1.02, 0.94, v.co.z)
            if k > 0:
                mix = {nomi[g_.group]: g_.weight * (1 - k) for g_ in v.groups}
                for b_, w_ in ci.pesi_gonna(v.co).items():
                    mix[b_] = mix.get(b_, 0) + w_ * k
                top4 = sorted(mix.items(), key=lambda q_: -q_[1])[:4]
                tot = sum(w_ for _, w_ in top4)
                for g_ in list(v.groups):
                    o_.vertex_groups[g_.group].remove([v.index])
                for b_, w_ in top4:
                    (o_.vertex_groups.get(b_) or o_.vertex_groups.new(name=b_)).add([v.index], w_ / tot, "REPLACE")
    pesi_manto(ma_)
    co.drop(dt)
    for x in (skin, gambe, dita, so, cin_o):
        weights(x, body, arm)
    weights(skirt, body, arm, ci.pesi_gonna)
    weights(corda, body, arm, ci.pesi_gonna)
    return [skin, top, cuc, skirt, corda, ma_, gambe, dita, so, cin_o]


outfit_random.skin_from = 0.540  # la manica finisce a 0,560: il polso deve entrarci
outfit_cortona_camucia.skin_from = outfit_esqueleto.skin_from = 0.535
outfit_tunica.skin_from = 0.480  # manica larga: a braccio alzato si vede dentro

PIECES = {f.__name__: f for f in (outfit_suit, outfit_tecno_outfit, outfit_bomber, outfit_random, outfit_cortona_camucia, outfit_bellagianda, costume_hoodie, outfit_esqueleto, outfit_grandma, outfit_tunica)}

if __name__ == "__main__":
    vestiti.preview = ma.lit_preview
    run_vestiti(PIECES)
