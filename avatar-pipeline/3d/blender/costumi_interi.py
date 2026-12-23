"""
Costumi interi, dalla testa ai piedi in un file solo: suora, folletto, esploratore, Lupo Lucio. Stesse regole di vestiti.py.
Il copricapo fa parte del costume (pesi sull'osso Head), è modellato sulla testa messa al suo posto.

  blender -b --factory-startup -P costumi_interi.py -- <cartella-uscita> <cartella-anteprime|-> [costume …]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vestiti  # noqa: E402
from lib import *  # noqa: E402,F403
from lib import preview as _preview  # noqa: E402
from vestiti import NECK, button, inflate, mannequin, ribbon, run_vestiti, thin, weights  # noqa: E402
from costumi import TAU, ball, collar_weights, creases, cuffs_under, donor, drop, fold_edges, frame, gauss, grembo, hem, jacket_collar, patch, radial, rounded, seam_ring, section, shirt_collar, snap, strip, topside, vee  # noqa: E402

V = Vector
MH = Matrix.Translation(P(*HEAD_AT)) @ Matrix.Scale(HEAD_SCALE, 4)


# ---------------------------------------------------------------- attrezzi


def H(x, y, z):
    """Unità della testa (assi dell'app) -> metri."""
    return MH @ P(x, y, z)


def hu(c):
    """Metri -> unità della testa."""
    return V((c.x / HEAD_SCALE, (c.z - 1.54) / HEAD_SCALE, -c.y / HEAD_SCALE))


def albero(o):
    return surface(o).tree


def testa():
    """BVH della testa (in metri), con il collo."""
    objs = load("head")
    h = next(o for o in objs if o.type == "MESH")
    bm = bmesh.new()
    bm.from_mesh(h.data)
    bm.transform(MH @ h.matrix_world)
    t = BVHTree.FromBMesh(bm)
    bm.free()
    for o in objs:
        bpy.data.objects.remove(o)
    n = grid([[V((math.sin(TAU * j / 32) * r, NECK.y - math.cos(TAU * j / 32) * r, z)) for j in range(32)] for z, r in ((1.27, 0.062), (1.33, 0.058), (1.44, 0.054))], close_u=True)
    tn = BVHTree.FromBMesh(n)
    n.free()
    return t, tn


class Involucro:
    """
    Superficie attorno a un asse: righe ("s", elevazione in gradi) sopra il centro, ("c", quota z) sotto.
    Il raggio è quello di ciò che sta sotto; poi si ammorbidisce, si fa cadere come stoffa, si piega.
    """

    def __init__(self, righe, U, centro, cy=None):
        self.righe, self.U, self.c = righe, U, centro
        self.cy = cy or (lambda z: centro.y)
        self.R = [[0.0] * U for _ in righe]

    def asse(self, i):
        k, v = self.righe[i]
        return self.c if k == "s" else V((0, self.cy(v), v))

    def dir(self, i, j):
        k, v = self.righe[i]
        a = TAU * j / self.U
        e = math.radians(v) if k == "s" else 0
        return V((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))

    def misura(self, trees, lift):
        for i in range(len(self.righe)):
            for j in range(self.U):
                d, c = self.dir(i, j), self.asse(i)
                r = 0.0
                for t in trees:
                    h = t.ray_cast(c + d * 0.8, -d)
                    if h[0] is not None:
                        r = max(r, 0.8 - h[3])
                self.R[i][j] = r + lift
        return self

    def liscia(self, n=4, minimo=0.0):
        raw = [r[:] for r in self.R]
        N, U = len(self.R), self.U
        for _ in range(n):
            R = self.R
            self.R = [[(R[i][j] * 2 + R[i][j - 1] + R[i][(j + 1) % U] + R[max(0, i - 1)][j] + R[min(N - 1, i + 1)][j]) / 6 for j in range(U)] for i in range(N)]
        if minimo is not None:
            self.R = [[max(a, b - minimo) for a, b in zip(x, y)] for x, y in zip(self.R, raw)]
        return self

    def quota(self, i, j=0):
        return (self.asse(i) + self.dir(i, j) * self.R[i][j]).z

    def cade(self, pend):
        """La stoffa scende dal punto più in fuori: rientra al massimo di `pend` (m per m, o funzione dell'angolo)."""
        for i in range(1, len(self.righe)):
            if self.righe[i][0] != "c":
                continue
            for j in range(self.U):
                a = TAU * j / self.U
                dz = max(0, (self.asse(i - 1).z if self.righe[i - 1][0] == "c" else self.quota(i - 1, j)) - self.righe[i][1])
                self.R[i][j] = max(self.R[i][j], self.R[i - 1][j] - (pend(a) if callable(pend) else pend) * dz)
        return self

    def muovi(self, f):
        """r = f(r, angolo, punto)."""
        for i in range(len(self.righe)):
            for j in range(self.U):
                p = self.asse(i) + self.dir(i, j) * self.R[i][j]
                self.R[i][j] = f(self.R[i][j], TAU * j / self.U, p)
        return self

    def punto(self, i, j, l=0.0):
        return self.asse(i) + self.dir(i, j) * (self.R[i][j % self.U] + l)

    def bm(self, l=0.0):
        rows = [[self.punto(i, j, l) for j in range(self.U)] for i in range(len(self.righe))]
        polo = self.righe[0][0] == "s" and self.righe[0][1] > 60
        b = grid(rows, close_u=True)
        if polo:
            giro = list(b.verts)[: self.U]
            top = b.verts.new(sum((v.co for v in giro), V()) / self.U + V((0, 0, 0.0006)))
            for j in range(self.U):
                b.faces.new([giro[j], giro[(j + 1) % self.U], top])
        return b


def cupola(w, largo, alto, fondo):
    """La parte sopra il centro non scende sotto un ellissoide (unità della testa): niente orecchie né punte."""
    for i, (k, _) in enumerate(w.righe):
        for j in range(w.U):
            if k == "s" or w.righe[i][1] > w.c.z - 0.045:
                d = w.dir(i, j) / HEAD_SCALE
                f = 1 / math.sqrt((d.x / largo) ** 2 + (d.y / fondo) ** 2 + (d.z / alto) ** 2)
                w.R[i][j] = max(w.R[i][j], f)
    return w


def passi(a, b, n):
    return [a + (b - a) * i / n for i in range(n + 1)]


def telo(front, half, zt, zb, U, V_, lift, thick):
    """Pezza rettangolare appoggiata davanti: mezza larghezza half(v), bordo alto zt(x), basso zb(x), coi bordi smussati."""
    us = [(-1, 0), (-1, 0.6), (-0.985, 1)] + [(-1 + 2 * i / U, 1) for i in range(1, U)] + [(0.985, 1), (1, 0.6), (1, 0)]
    vs = [(0, 0), (0, 0.6), (0.012, 1)] + [(i / V_, 1) for i in range(1, V_)] + [(0.988, 1), (1, 0.6), (1, 0)]
    rows = []
    for v, hv in vs:
        row = []
        for u, hx in us:
            x = u * half(v)
            z = zt(x) + (zb(x) - zt(x)) * v
            row.append(front(x, z, lift - 0.001 + (thick + 0.001) * min(hv, hx))[0])
        rows.append(row)
    return grid(rows)


def fuori(o, verso):
    """Un foglio aperto non ha un "fuori" certo: lo si gira se guarda dalla parte sbagliata. verso(punto) -> direzione."""
    me = o.data
    if sum(p.normal.dot(verso(p.center)) * p.area for p in me.polygons) < 0:
        me.flip_normals()
    return o


AVANTI = lambda p: V((0, -1, 0))
RAGGI = lambda p: V((p.x, p.y - 0.03, 0))


def orlo(punti, normali, largo, alto, chiuso=True, n=6):
    """Bordino tondo (mezza ellisse) lungo una fila di punti: copre un taglio e fa da cucitura."""
    N, rows = len(punti), []
    for i, (p, nr) in enumerate(zip(punti, normali)):
        d = punti[(i + 1) % N if chiuso else min(N - 1, i + 1)] - punti[(i - 1) % N if chiuso else max(0, i - 1)]
        s = d.cross(nr).normalized()
        rows.append([p + s * math.cos(TAU * k / n) * largo + nr * math.sin(TAU * k / n) * alto for k in range(n)])
    b = grid(rows, close_u=True, close_v=chiuso)
    return b


def pesi_gonna(c, split=0.05):
    """Gonna: vita sul bacino, poi la coscia e lo stinco del suo lato: da seduti segue le gambe."""
    dietro = smoothstep(0.03, 0.10, c.y)
    t, k = smoothstep(0.95 + 0.03 * dietro, 0.80 - 0.16 * dietro, c.z), smoothstep(0.58, 0.40, c.z)
    l = smoothstep(-split, split, c.x)
    out = {"Hips": 1 - t, "LeftUpLeg": t * l * (1 - k), "RightUpLeg": t * (1 - l) * (1 - k), "LeftLeg": t * l * k, "RightLeg": t * (1 - l) * k}
    if c.z > 0.96:
        q = smoothstep(0.96, 1.06, c.z)
        out = {"Hips": 1 - q, "Spine02": q}
    return {b: w for b, w in out.items() if w > 0.003}


SOLO_TESTA = lambda c: {"Head": 1.0}


def misto(*cols):
    """Tinta tra più colori (rgb lineari) con pesi."""
    return [sum(c[i] * w for c, w in cols) for i in range(3)]


def scarpe(body, upper, sole, mat, tris=1300, gonfia=0.001, alto=0.14):
    bm = mannequin(body, 0.007, 3, -0.02, alto)
    inflate(bm, lambda v: gonfia)
    return paint(thin(add("scarpe", bm, mat), tris), lambda c, n: srgb(sole) if c.y < 0.018 else srgb(upper))


# ---------------------------------------------------------------- suora


def costume_nun(body, arm):
    """Velo nero lungo, soggolo bianco attorno al viso, pettorina, abito nero fino ai piedi, cintura col rosario."""
    wool, linen, leather, wood, metal = material("lana", 0.8), material("lino", 0.85), material("cuoio", 0.35), material("legno", 0.6), material("argento", 0.35, 0.6)
    black, white = "#1d1c21", "#ebe8ee"
    skull, neck = testa()
    base = mannequin(body, 0.0095, 10, 0.80, 1.40)

    # Abito: busto e maniche che si aprono al polso.
    top_bm = base.copy()
    def d(v):
        c = v.co
        x = abs(c.x)
        s = smoothstep(0.15, 0.22, x)
        bell = smoothstep(0.34, 0.575, x)
        a = math.atan2(c.z - 1.272, c.y - 0.037)
        pleat = math.sin(a * 5 + 1.2) * 0.0045 * bell
        return 0.0125 * (1 - s) + (0.0125 + 0.024 * bell + creases(c, 0.6) * (1 - 0.6 * bell) + pleat) * s
    inflate(top_bm, d)
    for v in top_bm.verts:
        b = smoothstep(0.36, 0.575, abs(v.co.x))
        v.co.z -= 0.020 * b * smoothstep(1.30, 1.23, v.co.z)
    for _ in range(3):
        bmesh.ops.smooth_vert(top_bm, verts=[w for w in top_bm.verts if abs(w.co.x) < 0.17], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    cut_field(top_bm, lambda v: min(radial(v.co) - 0.064 if v.co.z > 1.28 else 1, 0.578 - abs(v.co.x), v.co.z - 0.955))
    tunic = hem(thin(add("abito", top_bm, wool), 5200), 0.004, 0.030)
    paint(tunic, black)
    front = surface(tunic)

    # Gonna: cade dai fianchi con pieghe che si aprono verso terra.
    legs = albero(body)
    g = Involucro([("c", z) for z in passi(0.995, 0.066, 30)], 84, V((0, 0.030, 0.9)), lambda z: 0.030)
    g.misura([legs], 0.012).liscia(6, 0.0).cade(0.0)
    def pieghe(r, a, p):
        t = smoothstep(0.96, 0.10, p.z)
        w = math.cos(a * 14 + 0.9 * math.sin(a * 3 + 0.6)) * (0.5 + 0.5 * noise.noise(V((math.sin(a) * 1.3, math.cos(a) * 1.3, 0.3))) + 0.25)
        return r + 0.050 * t**1.15 + 0.012 * w * smoothstep(0.985 - 0.20 * max(0, -math.cos(a)), 0.62, p.z)
    g.muovi(pieghe)
    skirt = hem(add("gonna", g.bm(), wool), 0.004, 0.03)
    paint(skirt, black)

    # Cintura e rosario.
    rows = section(front, 0.985, 0.004, 56, 0.030)
    belt = strip([(p, V((n.x, n.y, 0)).normalized()) for p, n in rows], 0.0125, 0.0030, True)
    gt = surface(skirt)
    def sul(x, z, l):
        """Davanti, sopra la stoffa (abito o gonna)."""
        q = gt(x, z, l)[0]
        q2 = front(x, z, l)[0] if z > 0.96 else q
        return q if q.y < q2.y else q2
    beads, chain = [], []
    path = [(-0.070, 0.986), (-0.080, 0.93), (-0.079, 0.86), (-0.066, 0.80), (-0.050, 0.86), (-0.044, 0.93), (-0.050, 0.986)]
    pts = catmull([sul(x, z, 0.007) for x, z in path], 28)
    for k, p in enumerate(pts):
        beads.append(ball(sul(p.x, p.z, 0.0055), 0.0072 if k % 7 == 3 else 0.0052, 6, 5))
    drop_ = [sul(-0.066, 0.797 - 0.0125 * k, 0.0055) for k in range(4)]
    beads += [ball(p, 0.0052, 6, 5) for p in drop_[1:]]
    c = sul(-0.066, 0.722, 0.0065)
    m = frame(c, V((0, -1, 0.06)))
    cross = []
    for sx, sy, dy in ((0.0125, 0.062, 0), (0.042, 0.0125, 0.010)):
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1)
        bmesh.ops.transform(b, matrix=m @ Matrix.Translation((0, dy, 0)) @ Matrix.Diagonal((sx, sy, 0.007, 1)), verts=b.verts)
        bmesh.ops.bevel(b, geom=b.edges[:], offset=0.0015, segments=1, affect="EDGES")
        cross.append(b)
    belt_o = paint(add("cintura", belt, material("cuoio_opaco", 0.62)), "#2f2c32")
    rosary = paint(add("rosario", merge(*beads, *cross), wood), "#8a5230")
    figure = paint(add("crocifisso", ball(m @ V((0, 0.008, 0.0045)), 0.0042, 8, 5), metal), "#cfd0d8")

    # Pettorina bianca, dal collo al petto.
    bib = telo(front, lambda v: 0.146 - 0.026 * v**0.8, lambda x: 1.352 - 0.030 * smoothstep(0.05, 0.146, abs(x)), lambda x: 1.158 + 0.006 * (abs(x) / 0.12) ** 2, 18, 14, 0.0004, 0.0042)
    bib_o = paint(fuori(add("pettorina", bib, linen), AVANTI), white)

    # Soggolo: fascia sulla fronte, guance e collo in un pezzo, con l'ovale del viso aperto.
    C = H(0, 0.02, -0.05)
    cy = lambda z: C.y + (NECK.y - C.y) * smoothstep(1.42, 1.34, z)
    w = Involucro([("s", e) for e in (84, 74, 64, 54, 44, 34, 25, 17, 9, 3)] + [("c", z) for z in passi(1.540, 1.312, 24)], 72, C, cy)
    w.misura([skull, neck], 0.0062)
    cupola(w, 0.415, 0.485, 0.42)
    w.liscia(5, 0.0015)
    w.cade(lambda a: 1.9 - 0.3 * math.cos(a))
    w.muovi(lambda r, a, p: max(r, 0.073) if p.z < 1.40 else r)
    w.liscia(9, 0.004)
    def colletto(r, a, p):
        z = p.z
        r += 0.0035 * smoothstep(1.345, 1.312, z) + 0.0016 * math.sin(z * 300 + math.sin(a * 2)) * gauss(z, 1.365, 0.022) * (0.5 + 0.5 * math.cos(a))
        return r
    w.muovi(colletto)
    def ovale(v):
        q = hu(v)
        if q.y > 0.45:
            return 1
        hy = 0.355 if q.y > -0.11 else 0.350
        e = 2.35 if q.y > -0.11 else 2.05
        lim = lerp_table([(-0.47, 0.24), (-0.36, 0.17), (-0.22, 0.095), (0.0, 0.055), (0.24, 0.10)], q.y)
        return max(((abs(q.x) / 0.287) ** e + (abs(q.y + 0.11) / hy) ** e) ** (1 / e) - 1, (lim - q.z) * 3)
    coif = w.bm()
    cut_field(coif, lambda v: ovale(v.co) * 0.3)
    coif_o = fuori(thin(add("soggolo", coif, linen), 2600), RAGGI)
    # Bordo dell'ovale: si segue il taglio per angolo, così il bordino è regolare.
    ct = albero(coif_o)
    giro, nn = [], []
    for k in range(72):
        a = TAU * k / 72
        m_, h = 0.20, None
        while m_ < 0.6:
            h = ct.ray_cast(H(math.sin(a) * m_, -0.11 + math.cos(a) * m_, 2), V((0, 1, 0)))
            if h[0] is not None and hu(h[0]).z > -0.02 and ovale(h[0]) > -0.01:
                break
            m_ += 0.002
        giro.append(h[0])
        nn.append(h[1] if h[1].y < 0.3 else -h[1])
    for _ in range(3):
        giro = [(giro[k - 1] + giro[k] * 2 + giro[(k + 1) % 72]) / 4 for k in range(72)]
        nn = [(nn[k - 1] + nn[k] * 2 + nn[(k + 1) % 72]).normalized() for k in range(72)]
    rim = paint(add("bordo_soggolo", orlo(giro, nn, 0.0052, 0.0034), linen), white)
    paint(coif_o, white)

    # Velo: dalla fronte scende largo sulle spalle e dietro fino a metà schiena.
    torso = base.copy()
    inflate(torso, lambda v: 0.0165)
    bmesh.ops.delete(torso, geom=[f for f in torso.faces if abs(f.calc_center_median().x) > 0.185], context="FACES")
    shoulders = BVHTree.FromBMesh(torso)
    torso.free()
    vy = lambda z: C.y + (0.045 - C.y) * smoothstep(1.46, 1.36, z)
    righe = [("s", e) for e in (85, 76, 67, 58, 49, 40, 31, 22, 14, 7)] + [("c", z) for z in passi(1.546, 1.335, 18)] + [("c", z) for z in passi(1.322, 1.020, 17)]
    v_ = Involucro(righe, 84, C, vy)
    v_.misura([skull, ct, neck], 0.0072)
    cupola(v_, 0.445, 0.525, 0.455)
    # Spalle: sotto il mento la campana si allarga fino a posarsi.
    largo = [(1.02, 0.212), (1.20, 0.212), (1.30, 0.214), (1.345, 0.208), (1.38, 0.190), (1.44, 0.171), (1.50, 0.158), (1.546, 0.1500)]
    fondo = [(1.02, 0.134), (1.30, 0.134), (1.36, 0.132), (1.42, 0.145), (1.546, 0.154)]
    for i, (k, z) in enumerate(righe):
        if k != "c":
            continue
        for j in range(84):
            a = TAU * j / 84
            dd = v_.dir(i, j)
            h = shoulders.ray_cast(V((0, vy(z), z)) + dd * 0.8, -dd)
            r = 0.8 - h[3] if h[0] is not None else 0
            el = 1 / math.sqrt((math.sin(a) / lerp_table(largo, z)) ** 2 + (math.cos(a) / lerp_table(fondo, z)) ** 2)
            v_.R[i][j] = max(v_.R[i][j], min(0.215, r + 0.004), el)
    v_.liscia(6, None)
    raw = Involucro(righe, 84, C, vy).misura([skull, ct], 0.0045)
    for i in range(len(righe)):
        for j in range(84):
            v_.R[i][j] = max(v_.R[i][j], raw.R[i][j])
    def onde(r, a, p):
        t = smoothstep(1.52, 1.20, p.z)
        k = math.cos(a * 9 + 0.7 * math.sin(a * 2 + 0.4) + (1.45 - p.z) * 0.8)
        return r + 0.0105 * t * k * (0.65 + 0.35 * math.cos(a * 2)) + 0.012 * smoothstep(1.2, 1.02, p.z)
    v_.muovi(onde)
    def bordo(v):
        c, q = v.co, hu(v.co)
        # Bordo davanti: arco sopra la fronte, poi giù dietro le guance, sopra la spalla e dietro il braccio.
        zf = lerp_table([(-1.6, -0.30), (-0.74, -0.27), (-0.62, -0.15), (-0.50, -0.01), (-0.34, 0.09), (-0.15, 0.185), (0.0, 0.22), (0.20, 0.235), (0.33, 0.265), (0.40, 0.33), (0.46, 0.60)], q.y)
        return min(q.z * -1 + zf, c.z - 1.030 - 0.010 * math.cos(c.x * 14)) * 0.3
    veil = v_.bm()
    cut_field(veil, bordo)
    veil_o = hem(add("velo", veil, wool), 0.0045, 0.014)
    paint(veil_o, black)

    shoes_o = scarpe(body, "#26242a", "#0e0d10", leather)
    under = cuffs_under("#26252b", wool, 0.0345)
    for o in (tunic, bib_o, shoes_o, under, belt_o):
        weights(o, body, arm)
    grembo((rosary, figure, skirt), skirt, body)
    for o in (skirt, rosary, figure):
        weights(o, body, arm, pesi_gonna)
    def sogg(c):
        k = smoothstep(1.345, 1.385, c.z)
        return {b: w for b, w in {"Head": k, "neck": (1 - k) * 0.5, "Spine": (1 - k) * 0.5}.items() if w > 0.003}
    def velo(c):
        k = smoothstep(1.345, 1.430, c.z)
        q = smoothstep(1.24, 1.10, c.z)
        return {b: w for b, w in {"Head": k, "Spine": (1 - k) * (1 - q), "Spine01": (1 - k) * q}.items() if w > 0.003}
    weights(coif_o, body, arm, sogg)
    weights(rim, body, arm, SOLO_TESTA)
    weights(veil_o, body, arm, velo)
    return [tunic, skirt, belt_o, rosary, figure, bib_o, coif_o, rim, veil_o, shoes_o, under]


# ---------------------------------------------------------------- folletto


def smusso(m, size, r=0.0015, seg=1):
    """Blocchetto smussato messo con la matrice m."""
    b = bmesh.new()
    bmesh.ops.create_cube(b, size=1)
    bmesh.ops.transform(b, matrix=Matrix.Diagonal((*size, 1)), verts=b.verts)
    bmesh.ops.bevel(b, geom=b.edges[:] + b.verts[:], offset=r, segments=seg, affect="EDGES")
    bmesh.ops.transform(b, matrix=m, verts=b.verts)
    return b


def fibbia(m, w, h, r, giro=0.006, alto=0.8, sides=8):
    """Cornice di metallo rettangolare con gli angoli tondi, nel piano di m (centro, metri)."""
    pts = [V((x, y, 0)) for x, y in rounded(-w, w, -h, h, giro, 3)]
    n, rows = len(pts), []
    for i, p in enumerate(pts):
        d = (pts[(i + 1) % n] - pts[i - 1]).normalized()
        o = V((d.y, -d.x, 0))
        rows.append([m @ (p + o * math.cos(TAU * k / sides) * r + V((0, 0, math.sin(TAU * k / sides) * r * alto))) for k in range(sides)])
    return grid(rows, close_u=True, close_v=True)


def giro_gamba(tree, s, z, lift, n=28):
    """Giro attorno alla gamba (s = -1/1) alla quota z: righe (punto, normale) per strip()."""
    c = V((s * lerp_table([(0.1, 0.095), (0.3, 0.088), (0.5, 0.084), (0.85, 0.075)], z), lerp_table([(0.1, 0.07), (0.3, 0.045), (0.5, 0.030), (0.85, 0.037)], z), z))
    out = []
    for j in range(n):
        a = TAU * j / n
        d = V((math.sin(a), -math.cos(a), 0))
        h = tree.ray_cast(c, d, 0.2)
        far = c + d * 0.05 if h[0] is None else h[0]
        out.append((far + d * lift, d))
    return out


def rever(top_, v, z0, z1, xo, color, mat, n=16, name="rever"):
    """Rever ripiegati sulla giacca: bordo interno v(z), esterno dalla tabella xo (t 0..1)."""
    parts = []
    for s in (-1, 1):
        rows = []
        for i in range(n + 1):
            t = i / n
            z = z0 + (z1 - z0) * t
            row = []
            for k, l in ((0.0, -0.001), (0.0, 0.0052), (0.08, 0.0078), (0.35, 0.0070), (0.7, 0.0054), (0.97, 0.0044), (1.0, 0.0006)):
                xi = v(z) - 0.0012
                x = xi + (max(xi + 0.004, lerp_table(xo, t, soft=False)) - xi) * k
                zz = z - 0.016 * k * t**3
                q, nr = top_(s * x, zz)
                for e in range(1, 12):
                    if q.y < 0.045:
                        break
                    q, nr = top_(s * (x + 0.0008 * e), zz)
                row.append(V((s * x, q.y, zz)) + nr * l)
            rows.append(row)
        parts.append(grid(rows))
    return paint(fuori(add(name, merge(*parts), mat), AVANTI), color)


def colletto_giacca(top_, v, color, mat, z=(1.283, 1.322), xo=(0.103, 0.114), n=36):
    """Colletto della giacca che gira dietro il collo e scende fino ai rever."""
    def davanti(x, zz, l):
        q, nr = top_(x, zz)
        for e in range(1, 12):
            if q.y < 0.045:
                break
            q, nr = top_(x + math.copysign(0.0008 * e, x), zz)
        return V((x, q.y, zz)) + nr * l
    def stazione(s, k):
        if k < 2:
            a = z[k]
            return [davanti(s * x, a + dz, l) for x, dz, l in ((v(a), 0, -0.001), (v(a) - 0.0005, 0.003, 0.0080), ((v(a) + xo[k]) / 2, 0, 0.0076), (xo[k], -0.004, 0.0046), (xo[k] + 0.0005, -0.004, 0.0008))]
        return {
            2: [V((s * 0.0735, 0.012, 1.352)), V((s * 0.0755, 0.012, 1.378)), V((s * 0.096, 0.012, 1.374)), V((s * 0.121, 0.012, 1.352)), V((s * 0.1215, 0.012, 1.350))],
            3: [V((s * 0.052, 0.080, 1.352)), V((s * 0.056, 0.086, 1.388)), V((s * 0.069, 0.100, 1.382)), V((s * 0.080, 0.118, 1.345)), V((s * 0.080, 0.118, 1.343))],
            4: [V((0, 0.100, 1.350)), V((0, 0.1065, 1.391)), V((0, 0.119, 1.383)), V((0, 0.124, 1.338)), V((0, 0.124, 1.336))],
        }[k]
    keys = [stazione(-1, k) for k in range(5)] + [stazione(1, k) for k in (3, 2, 1, 0)]
    cols = [catmull([k[c] for k in keys], n) for c in range(5)]
    rows, filo = [], []
    for i in range(n + 1):
        A, B, C, D, E = (col[i] for col in cols)
        filo.append(snap(top_, D, 0.0052))
        rows.append([A, B, snap(top_, B.lerp(C, 0.4) + V((0, 0, 0.0015)), 0.008, True), snap(top_, C, 0.0072, True), snap(top_, C.lerp(D, 0.6), 0.0058, True), snap(top_, D, 0.0046), snap(top_, E, 0.0005)])
    return paint(add("bavero", grid(rows), mat), color), filo


def posa_sopra(bavero, top, lift=0.0070):
    """Il colletto passa sopra il capo messo dopo: i punti che ci finirebbero sotto salgono fin sopra la stoffa."""
    c, vs = V((0, NECK.y, 1.24)), bavero.data.vertices
    su = [0.0] * len(vs)
    for i, v in enumerate(vs):
        d = (v.co - c).normalized()
        h = top.tree.ray_cast(v.co + d * 0.08, -d, 0.14)
        if i % 7 > 1 and h[0] is not None:
            su[i] = max(0.0, (h[0] - c).length + (0.0010 if i % 7 == 6 else lift) - (v.co - c).length)
    # Anche i vicini salgono: tra un punto e l'altro la stoffa sotto non deve spuntare.
    for _ in range(2):
        su = [max([su[i]] + [0.85 * su[q] for q in ([i - 7, i + 7] + ([i - 1] if i % 7 > 2 else []) + ([i + 1] if 1 < i % 7 < 6 else [])) if 0 <= q < len(su)]) if 1 < i % 7 < 6 else su[i] for i in range(len(su))]
    for i, v in enumerate(vs):
        v.co += (v.co - c).normalized() * su[i]
    bavero.data.update()
    return bavero


def papillon(c, w, h, color, mat):
    """Papillon: due ali con le pieghe che escono dal nodo."""
    ali = []
    for s in (-1, 1):
        rows = []
        for i in range(10):
            t = i / 9
            hh = h * (0.32 + 0.68 * smoothstep(0, 0.95, t) ** 0.8)
            d = 0.0055 + 0.0070 * math.sin(math.pi * min(1, t * 0.9 + 0.08)) ** 0.8
            if i == 9:
                hh, d = hh * 0.95, d * 0.55
            row = []
            for j in range(16):
                a = TAU * j / 16
                ca, sa = math.cos(a), math.sin(a)
                yy = math.copysign(abs(sa) ** 0.55, sa) * hh
                pleat = 1 - 0.28 * (1 - t) * math.cos(yy / hh * math.pi * 2.5)
                row.append(c + V((s * (0.007 + (w - 0.007) * t - 0.004 * t * (1 - (yy / hh) ** 2)), -math.copysign(abs(ca) ** 0.8, ca) * d * pleat + 0.010 * t * t, yy)))
            rows.append(row)
        ali.append(cap(grid(rows, close_u=True), m=16))
    nodo = smusso(Matrix.Translation(c + V((0, -0.002, 0))), (0.021, 0.021, 0.026), 0.0062, 3)
    return paint(add("papillon", merge(*ali, nodo), mat), color)


def listino(color, mat, r=0.0605, alto=0.024, U=36, giu=0.034, sopra=None):
    """Colletto basso alla coreana, più basso davanti (di `giu`); con `sopra` (albero) segue la stoffa dove il collo si allarga."""
    r0 = r
    rows = []
    for j in range(U):
        a = TAU * j / U
        f = (1 + math.cos(a)) / 2
        z0 = 1.350 - giu * f**1.2
        row = []
        if sopra:
            d = V((math.sin(a), -math.cos(a) * 1.02, 0)).normalized()
            h = sopra.ray_cast(V((0, NECK.y, z0 - 0.004)) + d * 0.2, -d)
            r = max(r0, min(0.082, 0.2 - h[3] - 0.002)) if h[0] is not None else r0
        for k, z in ((r + 0.010, z0 - 0.010), (r + 0.004, z0), (r + 0.0015, z0 + alto * 0.5), (r + 0.001, z0 + alto - 0.002), (r - 0.001, z0 + alto), (r - 0.004, z0 + alto - 0.003), (r - 0.004, z0)):
            row.append(V((math.sin(a) * k, NECK.y - math.cos(a) * k * 1.02, z)))
        rows.append(row)
    return paint(add("listino", grid(rows, close_v=True), mat), color)


def cuore(m, r, h, n=9):
    """Foglia a cuore bombata, punta nell'origine, lungo +y di m."""
    b = bmesh.new()
    bordo = []
    for k in range(2 * n):
        t = TAU * (k + 0.5) / (2 * n)
        x = 0.78 * math.sin(t) ** 3
        y = (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17 * 0.72 + 0.72
        bordo.append(V((x, y)))
    giri = [(1.0, 0.0), (0.92, h * 0.75), (0.55, h)]
    c = V((0, 0.80))
    vs = [[b.verts.new(m @ V(((c.x + (p.x - c.x) * k) * r, (c.y + (p.y - c.y) * k) * r, z - 0.35 * h * math.exp(-((p.x * k / 0.16) ** 2)) * (k < 0.99)))) for p in bordo] for k, z in giri]
    mid = b.verts.new(m @ V((0, c.y * r, h * 0.62)))
    N = 2 * n
    for u, w in zip(vs, vs[1:]):
        for j in range(N):
            b.faces.new([u[j], u[(j + 1) % N], w[(j + 1) % N], w[j]])
    for j in range(N):
        b.faces.new([vs[-1][j], vs[-1][(j + 1) % N], mid])
    return b


def cilindro_folletto():
    """Cilindro alto con fascia nera, fibbia d'oro e quadrifoglio. Unità della testa."""
    felt, silk, gold = material("feltro", 0.9), material("raso", 0.45), material("oro", 0.3, 0.6)
    green, dark, leaf = "#1f7030", "#15502a", "#4fae3d"
    cz, U, low = -0.042, 52, 0.232
    tilt = MH @ Matrix.Translation(P(0, low, cz)) @ Matrix.Rotation(math.radians(-4.5), 4, "X") @ Matrix.Translation(-P(0, low, cz))
    def lati(y):
        k = (y - low) / 0.60
        g = 1 + 0.02 * (1 - k) + 0.185 * max(0, k) ** 1.6
        return 0.328 * g, 0.402 * g
    def cr(a, y, l=0.0):
        rx, rz = lati(y)
        n = V((math.sin(a) / rx, 0, math.cos(a) / rz)).normalized()
        return tilt @ P(math.sin(a) * rx + n.x * l, y, cz + math.cos(a) * rz + n.z * l)
    def bordo(a, w, h):
        rx, rz = lati(low)
        n = V((math.sin(a) / rx, 0, math.cos(a) / rz)).normalized()
        su = 0.075 * abs(math.sin(a)) ** 2.4 - 0.030 * abs(math.cos(a)) ** 2
        k = max(0, w / 0.17)
        return tilt @ P(math.sin(a) * rx + n.x * w, low + h + su * k**1.6, cz + math.cos(a) * rz + n.z * w * 0.88)
    rows = []
    for w, h in ((-0.012, 0.03), (-0.012, -0.004), (0.02, -0.012), (0.08, -0.016), (0.145, -0.016), (0.168, -0.010), (0.176, 0.002), (0.168, 0.014), (0.145, 0.016), (0.08, 0.013), (0.028, 0.014), (0.008, 0.026)):
        rows.append([bordo(TAU * j / U, w, h) for j in range(U)])
    for y in (0.29, 0.36, 0.44, 0.52, 0.60, 0.68, 0.75, 0.80):
        rows.append([cr(TAU * j / U, y) for j in range(U)])
    for y, k in ((0.822, 0.990), (0.834, 0.955), (0.838, 0.90), (0.846, 0.6), (0.850, 0.25)):
        rx, rz = lati(0.82)
        rows.append([tilt @ P(math.sin(TAU * j / U) * rx * k, y, cz + math.cos(TAU * j / U) * rz * k) for j in range(U)])
    b = cap(grid(rows, close_u=True), ring_first=False, m=U)
    hat = add("cilindro", b, felt)
    inv = tilt.inverted()
    def tinta(c, n):
        q = inv @ V((c.x, -c.z, c.y))
        under = q.z < low + 0.0 or (n.z < -0.3)
        return srgb(dark) if under else [k * (0.94 + 0.12 * noise.noise(c * 60)) for k in srgb(green)]
    paint(hat, tinta)
    fascia = grid([[cr(TAU * j / U, y, l) for j in range(U)] for y, l in ((0.246, 0.002), (0.250, 0.013), (0.320, 0.0145), (0.392, 0.013), (0.396, 0.002))], close_u=True)
    band = paint(add("fascia_cappello", fascia, silk), "#201e24")
    def piano(a, y, l):
        p, q, r = cr(a, y, l), cr(a + 0.05, y, l), cr(a, y + 0.03, l)
        z = (q - p).cross(r - p).normalized()
        return frame(p, z, (r - p).normalized())
    S = HEAD_SCALE
    m = piano(0, 0.322, 0.022)
    buckle = paint(add("fibbia_cappello", fibbia(m, 0.098 * S, 0.084 * S, 0.0185 * S, 0.026 * S, 0.8), gold), "#dba63c")
    m = piano(math.radians(41), 0.505, 0.012) @ Matrix.Rotation(math.radians(-14), 4, "Z")
    foglie = [cuore(m @ Matrix.Rotation(TAU * k / 4 + math.radians(45), 4, "Z") @ Matrix.Rotation(math.radians(9), 4, "X"), 0.078 * S, 0.020 * S) for k in range(4)]
    foglie.append(tube([m @ V((0, 0, 0.002)), m @ V((0.004, -0.018, 0.001)), m @ V((0.001, -0.036, 0.0005))], lambda t: 0.0021 - 0.0004 * t, 8, 6))
    clover = paint(add("quadrifoglio", merge(*foglie), material("smalto", 0.5)), leaf)
    return [hat, band, buckle, clover]


def costume_gnomo(body, arm):
    """Folletto: cilindro, marsina coi rever ricamati e le code, panciotto, papillon, calzoni al ginocchio, calze, scarpe con fibbia."""
    cloth, silk, cotton, leather, gold = material("panno", 0.9), material("raso", 0.45), material("cotone", 0.9), material("cuoio", 0.3), material("oro", 0.3, 0.6)
    green, dark, light, trim_c = "#1f7030", "#17572a", "#46a236", "#3f9a45"
    base = mannequin(body, 0.0095, 10, 0.80, 1.40)

    # Camicia grigia, colletto basso e papillon.
    vz = 1.165
    vw = lambda z: 0.064 * max(0.0, (z - vz) / 0.19) ** 0.9
    # Davanti il collo resta scoperto fin sotto la gola: con la testa grande, un colletto alto arriva al mento.
    scollo = lambda c: 1.350 - 0.062 * ((1 + math.cos(math.atan2(c.x, NECK.y - c.y))) / 2) ** 1.2 + 0.003 - c.z if c.z > 1.27 else 1
    sh = inflate(base.copy(), lambda v: 0.007)
    cut_field(sh, lambda v: min(vw(v.co.z) + 0.03 - abs(v.co.x) if v.co.y < 0.03 else min(0.10 - radial(v.co), v.co.z - 1.315), radial(v.co) - 0.0595 if v.co.z > 1.30 else 1, v.co.z - 1.12, scollo(v.co)))
    shirt = paint(thin(add("camicia", sh, cotton), 800), "#d5d2dc")
    chest = surface(shirt)
    neckband = listino("#d5d2dc", cotton, alto=0.018, giu=0.062, sopra=albero(shirt))
    gola = petto(base, arm, 0.075, 1.262)
    bow = papillon(V((0, chest(0, 1.276)[0].y - 0.014, 1.278)), 0.052, 0.025, "#1c5f2c", silk)

    # Panciotto verde chiaro a punte.
    ve = inflate(base.copy(), lambda v: 0.0160)
    for _ in range(5):
        bmesh.ops.smooth_vert(ve, verts=ve.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    def taglio(v):
        x, y, z = abs(v.co.x), v.co.y, v.co.z
        orlo_ = lerp_table([(0.0, 0.876), (0.040, 0.848), (0.125, 0.915), (0.15, 0.965)], x, soft=False)
        return min(x - vw(z) if z > vz and y < 0.03 else 1, z - orlo_, 0.055 - y, 0.150 - x if z > 1.1 else 1, radial(v.co) - 0.078 if z > 1.29 else 1)
    cut_field(ve, taglio)
    vest = thin(add("panciotto", ve, cloth), 2300)
    hem(vest, 0.005, 0.010)
    paint(vest, light)
    vtop = surface(vest)
    vtrim = paint(add("filetti_panciotto", merge(
        ribbon(vtop, [(-0.010, vz + 0.004), (-0.011, 1.02), (-0.011, 0.872)], 0.0018, -0.0006, 18, 0.0016),
        *[ribbon(vtop, [(s * 0.040, 0.950), (s * 0.058, 0.954), (s * 0.076, 0.960)], 0.0055, 0, 8) for s in (-1, 1)]), cloth), "#37872c")

    # Marsina: busto e maniche; davanti resta aperta sul panciotto, in vita finisce con la cucitura delle code.
    vita = 0.925
    apre = lambda z: lerp_table([(vita, 0.068), (1.00, 0.052), (1.12, 0.047), (1.24, 0.060), (1.355, 0.072)], z)
    co = base.copy()
    def d(v):
        c = v.co
        s = smoothstep(0.15, 0.21, abs(c.x))
        return 0.0215 * (1 - s) + (0.0175 + 0.004 * smoothstep(0.45, 0.56, abs(c.x)) + creases(c, 0.7)) * s
    inflate(co, d)
    for _ in range(3):
        bmesh.ops.smooth_vert(co, verts=[w for w in co.verts if abs(w.co.x) < 0.17], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    def edge(v):
        x, y, z = abs(v.co.x), v.co.y, v.co.z
        n_ = x - apre(z) if y < 0.03 else (radial(v.co) - 0.0735 if z > 1.28 else 1)
        return min(n_, z - vita, 0.566 - x)
    cut_field(co, edge)
    coat = paint(hem(thin(add("marsina", co, cloth), 3700)), green)
    top = surface(coat)
    lapel = rever(top, apre, 1.005, 1.278, [(0, 0.056), (0.30, 0.092), (0.72, 0.124), (1, 0.134)], dark, cloth)
    collar, filo = colletto_giacca(top, apre, dark, cloth, xo=(0.116, 0.124))
    ltree = surface(lapel)

    # Code: due falde dietro, dal punto vita al ginocchio.
    legs_tree = albero(body)
    ct = albero(coat)
    zs = passi(0.940, 0.545, 16)
    g = Involucro([("c", z) for z in zs], 72, V((0, 0.03, 0.9)), lambda z: 0.030)
    g.misura([legs_tree], 0.017)
    for i, z in enumerate(zs[:3]):
        for j in range(72):
            h = ct.ray_cast(g.asse(i) + g.dir(i, j) * 0.6, -g.dir(i, j))
            if h[0] is not None and 0.6 - h[3] < 0.22:
                g.R[i][j] = max(g.R[i][j], 0.6 - h[3] + (0.0045 if i < 2 else 0.002))
    g.liscia(3, 0.0).cade(0.05)
    tails = []
    for s in (-1, 1):
        rows = []
        for i, z in enumerate(zs):
            t = i / 16
            a0, a1 = 58 + 66 * t**0.75, 180.5 - 3.5 * t + 3 * (s < 0) * (1 - t)
            row = []
            for k in range(15):
                a = math.radians(a0 + (a1 - a0) * k / 14)
                j = a / TAU * 72
                j0, f = int(j), j - int(j)
                r_ = g.R[i][j0 % 72] * (1 - f) + g.R[i][(j0 + 1) % 72] * f
                r_ += 0.020 * t + 0.006 * math.sin(k * 0.95 + 0.5) * t
                row.append(V((s * math.sin(a) * r_, 0.030 - math.cos(a) * r_, z + 0.05 * t * (1 - k / 14) ** 2)))
            rows.append(row)
        tails.append(grid(rows))
    tail_o = fuori(add("code", merge(*tails), cloth), RAGGI)
    apply(tail_o, ("SOLIDIFY", {"thickness": 0.0050, "offset": -1}))
    paint(tail_o, green)

    # Paramani risvoltati.
    cuffs = []
    for s in (-1, 1):
        prof = [(0.505, 0.0), (0.503, 0.0045), (0.507, 0.0070), (0.560, 0.0080), (0.572, 0.0066), (0.573, 0.0020), (0.566, -0.004)]
        giri = []
        for j in range(28):
            a = TAU * j / 28
            dd = V((0, -math.cos(a), math.sin(a)))
            ray = lambda x: top.tree.ray_cast(V((s * x, 0.037, 1.281)) + dd * 0.3, -dd)
            r0 = max(0.3 - (ray(x)[3] or 0.26) for x in (0.51, 0.535, 0.555))
            giri.append([V((s * x, 0.037, 1.281)) + dd * (r0 + l) for x, l in prof])
        cuffs.append(grid(giri, close_v=True))
    trims = paint(add("paramani", merge(*cuffs), cloth), dark)
    under = cuffs_under("#e6e3ec", cotton, 0.0375)

    # Ricamo: filo chiaro lungo il rever e tralcio con le volute.
    def sul(x, z, l=0.0):
        q = ltree(x, z, l)[0]
        q2 = top(x, z, l)[0]
        return q if q.y < q2.y else q2
    ric = [tube(filo, 0.0022, 40, 4)]
    for s in (-1, 1):
        bx = lambda t: lerp_table([(0, 0.056), (0.30, 0.092), (0.72, 0.124), (1, 0.134)], t, soft=False)
        orl = [sul(s * (bx(t) - 0.0030), 1.005 + 0.273 * t - 0.016 * t**3, 0.0004) for t in passi(0.02, 0.985, 14)]
        orl += [sul(s * x, 1.278 - 0.012 * ((x - 0.06) / 0.07) ** 3, 0.0004) for x in (0.115, 0.095, 0.078)]
        ric.append(tube(orl, 0.0024, 26, 4))
        volute = [(0.104, 1.226), (0.107, 1.233), (0.101, 1.239), (0.093, 1.234), (0.092, 1.222), (0.101, 1.208), (0.106, 1.192), (0.098, 1.174), (0.086, 1.158), (0.084, 1.142), (0.090, 1.130), (0.085, 1.112), (0.074, 1.092)]
        ric.append(tube([sul(s * x, z, 0.0004) for x, z in volute], lambda t: 0.0029 * math.sin(math.pi * min(1, 0.18 + 0.8 * t)) ** 0.6, 36, 4))
        for q in ([(0.103, 1.200), (0.112, 1.207), (0.114, 1.215), (0.109, 1.219)], [(0.092, 1.166), (0.080, 1.172), (0.076, 1.181), (0.081, 1.186)], [(0.087, 1.122), (0.094, 1.116), (0.093, 1.108)]):
            ric.append(tube([sul(s * x, z, 0.0004) for x, z in q], lambda t: 0.0024 * (1 - 0.6 * t), 6, 4))
    ricamo = paint(add("ricamo", merge(*ric), silk), trim_c)

    # Bottoni d'oro.
    bott = [button(vtop, 0.003, z, 0.0082) for z in (1.135, 1.080, 1.025, 0.970, 0.915)]
    bott += [button(top, s * x, z, 0.0092) for s in (-1, 1) for x, z in ((0.092, 1.045), (0.090, 0.995), (0.092, 0.948))]
    back = lambda x, z: (lambda h: (h[0], h[1]))(top.tree.ray_cast(V((x, 3, z)), V((0, -1, 0))))
    for x in (-0.040, 0.040):
        p, n = back(x, vita + 0.014)
        bott.append(lathe([(0.0085, -0.001), (0.0092, 0.0025), (0.0070, 0.0050), (0, 0.0056)], (p.x, p.z, -p.y), (n.x, n.z, -n.y), 12))
    for s in (-1, 1):
        for x in (0.522, 0.545):
            h = top.tree.ray_cast(V((s * x, -1, 1.262)), V((0, 1, 0)))
            bott.append(ball(h[0] + V((0, -0.0080, 0)), 0.0055, 6, 4))

    # Calzoni al ginocchio, calze, scarpe con la fibbia.
    legs = mannequin(body, 0.0095, 8, 0.05, 0.95)
    def ld(v):
        c = v.co
        blouse = gauss(c.z, 0.485, 0.045)
        a = math.atan2(c.x - math.copysign(0.085, c.x), c.y - 0.03)
        return 0.0065 - 0.008 * smoothstep(0.80, 0.86, c.z) + 0.006 * smoothstep(0.85, 0.6, c.z) + 0.007 * blouse + 0.003 * blouse * math.sin(a * 9) + 0.003 * noise.noise(V((c.x * 9, c.y * 9, c.z * 26)))
    inflate(legs, ld)
    cut_field(legs, lambda v: min(0.925 - v.co.z, v.co.z - 0.447))
    breeches = paint(thin(add("calzoni", legs, cloth), 1600), "#185a28")
    so = mannequin(body, 0.0085, 5, 0.07, 0.50)
    inflate(so, lambda v: 0.0042)
    cut_field(so, lambda v: min(0.47 - v.co.z, v.co.z - 0.085))
    socks = paint(thin(add("calze", so, cotton), 1000), "#eeebf0")
    st = albero(breeches)
    bands = []
    for s in (-1, 1):
        rr = giro_gamba(albero(socks), s, 0.437, 0.0125, 24)
        bands.append(strip(rr, 0.0140, 0.0035, True))
        p, n = max(rr, key=lambda q: q[0].x * s - 0.4 * q[0].y)
        bott.append(fibbia(frame(p + n * 0.0050, n), 0.0085, 0.0095, 0.0019, 0.002, 0.8, 6))
    knee = paint(add("fasce_ginocchio", merge(*bands), cloth), dark)
    shoes_o = scarpe(body, "#232127", "#0d0c0f", leather, 1100, 0.002, 0.118)
    sopra = topside(surface(shoes_o))
    ling = []
    for s in (-1, 1):
        cx = s * 0.106
        p, n = sopra(cx, -0.040, 0.0030)
        m = frame(p, n, V((0, 1, 0)))
        bott.append(fibbia(m @ Matrix.Translation((0, 0, 0.0025)), 0.0235, 0.0185, 0.0052, 0.004, 0.7, 6))
        rows = []
        for i in range(9):
            y = -0.062 + 0.050 * i / 8
            rows.append([sopra(cx + s * 0.0 + u * (0.019 + 0.004 * smoothstep(0.01, 0.04, y)), y, l)[0] for u, l in ((-1, -0.001), (-0.96, 0.0035), (0, 0.0040), (0.96, 0.0035), (1, -0.001))])
        ling.append(grid(rows))
    tongue = paint(add("linguette", merge(*ling), leather), "#2b2930")
    ori = paint(add("bottoni", merge(*bott), gold), "#dba63c")
    hat = cilindro_folletto()

    don = donor(coat, body, arm)
    for o in (coat, lapel, collar, trims, ricamo):
        weights(o, don, arm)
    for o in (shirt, vest, vtrim, under, breeches, socks, knee, shoes_o, tongue, ori, gola):
        weights(o, body, arm)
    drop(don)
    weights(tail_o, body, arm, lambda c: (lambda q: {"Hips": 1 - q, "Spine02": q + 1e-4})(0.45 * smoothstep(0.90, 0.95, c.z)))
    weights(neckband, body, arm, collar_weights)
    weights(bow, body, arm, lambda c: {"Spine": 1.0})
    for o in hat:
        weights(o, body, arm, SOLO_TESTA)
    return [coat, lapel, collar, tail_o, trims, ricamo, shirt, vest, vtrim, under, breeches, socks, knee, shoes_o, tongue, ori, neckband, gola, bow, *hat]


# ---------------------------------------------------------------- esploratore


def petto(base, arm, mezzo, basso=1.18, name="pelle_petto"):
    """Pelle nello scollo: stessa texture e stessa tinta del collo (vedi skin_parts)."""
    low = next(o for o in arm.children if o.type == "MESH")
    uv = low.data.uv_layers.active.data
    mw = low.matrix_world
    poly = max((p for p in low.data.polygons if abs((mw @ p.center).x) < 0.1), key=lambda p: (mw @ p.center).z)
    li = max(poly.loop_indices, key=lambda l: (mw @ low.data.vertices[low.data.loops[l].vertex_index].co).z)
    tone = uv[li].uv.copy()
    bm = inflate(base.copy(), lambda v: 0.0025)
    # In alto si appoggia al cilindro del collo di skin_parts, così la giunta non si vede.
    for v in bm.verts:
        t = smoothstep(1.296, 1.338, v.co.z)
        if t > 0 and radial(v.co) < 0.12:
            k = lerp_table([(1.32, 0.060), (1.36, 0.054), (1.415, 0.052)], v.co.z, soft=False) + 0.0007
            q = V((v.co.x, v.co.y - NECK.y, 0)).normalized() * k
            v.co = v.co.lerp(V((q.x, q.y + NECK.y, v.co.z)), t)
    cut_field(bm, lambda v: min(1.352 - v.co.z, mezzo - abs(v.co.x), v.co.z - basso, 0.0 - v.co.y))
    o = thin(add(name, bm, low.data.materials[0]), 340)
    lay = o.data.uv_layers.new(name="UVMap")
    for l in lay.data:
        l.uv = tone
    return paint(o, "#ffffff")


def tracolla(trees, alto, basso, half, lift, thick, A=64, K=4):
    """Cinghia ad anello attorno al busto, tesa da `alto` a `basso` (x, z visti davanti)."""
    d = V((basso[0] - alto[0], 0, basso[1] - alto[1])).normalized()
    w = V((-d.z, 0, d.x))
    c0 = V(((alto[0] + basso[0]) / 2, 0.027, (alto[1] + basso[1]) / 2))
    giri = []
    for i in range(K + 1):
        c = c0 + w * half * (-1 + 2 * i / K)
        pts = []
        for j in range(A):
            a = TAU * j / A
            u = V((-math.cos(a), math.sin(a)))
            dd = d * u.x + V((0, 1, 0)) * u.y
            r = 0.05
            for t in trees:
                h = t.ray_cast(c + dd * 0.6, -dd)
                if h[0] is not None:
                    r = max(r, min(0.30, 0.6 - h[3]))
            pts.append((u, r))
        rad = [r for _, r in pts]
        for j in range(A):
            u = pts[j][0]
            for a1 in range(1, 10):
                for a2 in range(1, 10):
                    p, q = pts[(j - a1) % A], pts[(j + a2) % A]
                    pa, qa = p[0] * p[1], q[0] * q[1]
                    e = qa - pa
                    den = u.x * e.y - u.y * e.x
                    if abs(den) > 1e-9:
                        rad[j] = max(rad[j], (pa.x * e.y - pa.y * e.x) / den)
        rad = [max(rad[j], sum(rad[(j + e) % A] for e in (-1, 0, 1)) / 3) for j in range(A)]
        giri.append((c, [(d * pts[j][0].x + V((0, 1, 0)) * pts[j][0].y, rad[j]) for j in range(A)]))
    # In largo la cinghia è rigida: tutta alla quota del punto più alto, quasi.
    rows = []
    for j in range(A):
        top_ = max(g[j][1] for _, g in giri)
        riga = []
        c, g = giri[0]
        riga.append(c + g[j][0] * (max(g[j][1], top_ - 0.004) + lift - 0.002))
        for i, (c, g) in enumerate(giri):
            riga.append(c + g[j][0] * (max(g[j][1], top_ - 0.004) + lift + thick))
        riga.append(giri[-1][0] + giri[-1][1][j][0] * (max(giri[-1][1][j][1], top_ - 0.004) + lift - 0.002))
        rows.append(riga)
    return grid(rows, close_v=True), rows


def piatto(o):
    """Facce piane con gli spigoli vivi: per le cose rigide."""
    for p in o.data.polygons:
        p.use_smooth = False
    return o


def estruso(m, profilo, largo, b):
    """Profilo (y, z) tirato lungo x, con gli spigoli delle teste smussati."""
    c = sum((V(p) for p in profilo), V((0, 0))) / len(profilo)
    rows = []
    for x, k in ((-largo / 2, 1), (-largo / 2 + b, 0), (largo / 2 - b, 0), (largo / 2, 1)):
        rows.append([m @ V((x, *(V(p) - (V(p) - c).normalized() * b * 0.4 * k))) for p in profilo])
    return cap(grid(rows, close_u=True), m=len(profilo))


def fianco(tree, s):
    """Come front, ma guardando di lato: (y, z) -> punto e normale."""
    def f(y, z, l=0.0):
        h = tree.ray_cast(V((s * 0.6, y, z)), V((-s, 0, 0)))
        if h[0] is None:
            h = tree.find_nearest(V((s * 0.15, y, z)))
        return h[0] + h[1] * l, h[1]
    return f


def cuoio(base, chiaro, scuro, f=14):
    """Cuoio vissuto: chiazze morbide tra tre tinte."""
    a, b, d = srgb(base), srgb(chiaro), srgb(scuro)
    def c_(c, n):
        k = noise.noise(c * f) * 0.6 + noise.noise(c * f * 3.1) * 0.4
        u, w = max(0, k) * 0.8, max(0, -k) * 0.8
        return [a[i] * (1 - u - w) + b[i] * u + d[i] * w for i in range(3)]
    return c_


def fedora():
    """Fedora marrone: cupola con la piega e i due pizzichi, nastro di cuoio, tesa mossa. Unità della testa."""
    felt, leather = material("feltro", 0.92), material("cuoio_opaco", 0.55)
    cz, U, low = -0.045, 50, 0.205
    rx, rz, top = 0.338, 0.408, 0.645
    tilt = MH @ Matrix.Translation(P(0, low, cz)) @ Matrix.Rotation(math.radians(-5), 4, "X") @ Matrix.Translation(-P(0, low, cz))
    def cr(a, v, l=0.0):
        t = v * math.pi / 2
        c, h = math.cos(t) ** 0.62, math.sin(t) ** 0.90
        rastr = 1 - 0.13 * v
        x, z = math.sin(a) * c * rx * rastr, math.cos(a) * c * rz * rastr
        y = low + h * (top - low)
        # Pizzichi davanti e piega a goccia in cima.
        for s in (-1, 1):
            k = gauss(a if a < math.pi else a - TAU, s * 0.60, 0.34) * gauss(v, 0.62, 0.26)
            x -= s * 0.075 * k
            z -= 0.040 * k
        lungo = smoothstep(-0.34, -0.05, z) * 0.35 + 0.65
        y -= 0.115 * math.exp(-((x / 0.085) ** 2)) * smoothstep(0.50, 0.95, v) * lungo * smoothstep(rz * 0.95, rz * 0.45, z)
        y += 0.028 * smoothstep(0.0, 0.35, z) * smoothstep(0.4, 0.9, v)
        n = V((x / rx, (y - low) * 0.8, z / rz)).normalized()
        return tilt @ P(x + n.x * l, y + n.y * l, cz + z + n.z * l)
    def tesa(a, w, h):
        n = V((math.sin(a) / rx, 0, math.cos(a) / rz)).normalized()
        k = max(0, w / 0.2)
        ca, sa = math.cos(a), abs(math.sin(a))
        su = 0.062 * sa**2.2 - 0.070 * max(0, ca) ** 1.6 - 0.020 * max(0, -ca) + 0.010 * math.sin(3 * a + 0.8)
        largo = 0.94 + 0.10 * sa
        return tilt @ P(math.sin(a) * rx + n.x * w * largo, low + h + su * k**1.5, cz + math.cos(a) * rz + n.z * w * largo)
    rows = []
    for w, h in ((-0.012, 0.03), (-0.012, -0.004), (0.02, -0.010), (0.09, -0.011), (0.165, -0.009), (0.196, -0.006), (0.202, 0.001), (0.196, 0.009), (0.165, 0.011), (0.09, 0.011), (0.030, 0.014), (0.006, 0.028)):
        rows.append([tesa(TAU * j / U, w, h) for j in range(U)])
    for v in (0.10, 0.18, 0.27, 0.36, 0.45, 0.54, 0.62, 0.70, 0.78, 0.85, 0.91, 0.96, 0.99):
        rows.append([cr(TAU * j / U, v) for j in range(U)])
    hat = add("fedora", cap(grid(rows, close_u=True), ring_first=False, m=U), felt)
    mott, inv = cuoio("#5b4237", "#6d5244", "#463129", 9), tilt.inverted()
    def tinta(c, n):
        q = inv @ V((c.x, -c.z, c.y))
        if q.z < low + 0.05 and n.z < -0.25:
            return srgb("#35221f")
        return mott(c * 0.8, n)
    paint(hat, tinta)
    fascia = grid([[cr(TAU * j / U, v, l) for j in range(U)] for v, l in ((0.030, 0.0), (0.036, 0.012), (0.10, 0.0135), (0.175, 0.012), (0.182, 0.0))], close_u=True)
    band = [fascia]
    # Fiocco piatto del nastro, sul lato.
    for v0, v1, a0, a1, l in ((0.034, 0.178, 1.50, 1.80, 0.020), (0.026, 0.186, 1.62, 1.69, 0.027)):
        righe = []
        for j in range(7):
            a = a0 + (a1 - a0) * j / 6
            righe.append([cr(a, v0 + (v1 - v0) * k, (l if 0 < j < 6 else 0.008) * h + 0.004) for k, h in ((0, 0), (0.06, 1), (0.5, 1), (0.94, 1), (1, 0))])
        band.append(grid(righe))
    return [hat, paint(add("nastro", merge(*band), leather), "#3d2923")]


def scarabeo(m):
    """Spilla d'oro a scarabeo: corpo, testa, elitre divise, sei zampe, anello."""
    parti = []
    def uovo(c, a, b, h, n=12):
        rows = []
        for i in range(1, 7):
            t = math.pi / 2 * i / 6
            rows.append([m @ V((c[0] + math.cos(TAU * j / n) * a * math.sin(t), c[1] + math.sin(TAU * j / n) * b * math.sin(t), h * math.cos(t) - 0.0006 - 0.0011 * math.exp(-((math.cos(TAU * j / n) * a * math.sin(t) / 0.0010) ** 2)) * (c[1] < 0))) for j in range(n)])
        return cap(grid(rows, close_u=True), ring_last=False, m=n)
    parti.append(uovo((0, -0.0025), 0.0082, 0.0108, 0.0062))
    parti.append(uovo((0, 0.0085), 0.0068, 0.0042, 0.0048))
    parti.append(uovo((0, 0.0130), 0.0040, 0.0030, 0.0036))
    for s in (-1, 1):
        for y0, x1, y1, x2, y2 in ((0.0075, 0.0125, 0.0130, 0.0135, 0.0180), (0.0005, 0.0140, 0.0015, 0.0165, -0.0030), (-0.0065, 0.0125, -0.0100, 0.0135, -0.0160)):
            parti.append(tube([m @ V((s * 0.005, y0, 0.0012)), m @ V((s * x1, y1, 0.0022)), m @ V((s * x2, y2, 0.0008))], lambda t: 0.0011 - 0.0004 * t, 5, 5))
    parti.append(tube([m @ V((math.cos(TAU * k / 10) * 0.0033, 0.0195 + math.sin(TAU * k / 10) * 0.0038, 0.0014)) for k in range(11)], 0.0011, 12, 5))
    return merge(*parti)


def costume_book_of_ra(body, arm):
    """Esploratore: fedora, camicia cachi con le maniche arrotolate, gilet di cuoio con le tasche, tracolla e borsa, scarabeo d'oro, stivali."""
    cloth, leather, shiny, gold, cotton = material("cotone", 0.9), material("cuoio_opaco", 0.6), material("cuoio", 0.38), material("oro", 0.3, 0.6), material("tela", 0.92)
    khaki, khaki2, brown = "#bb9c72", "#ab8c62", cuoio("#5b4237", "#6e5245", "#473229", 16)
    base = mannequin(body, 0.0095, 10, 0.80, 1.40)
    skin = petto(base, arm, 0.080, 1.215)

    # Camicia aperta al collo, maniche arrotolate sotto il gomito.
    vz = 1.246
    apre = lambda z: 0.056 * max(0.0, (z - vz) / 0.11) ** 0.85
    sh = base.copy()
    def d(v):
        c = v.co
        s = smoothstep(0.15, 0.21, abs(c.x))
        return 0.0085 * (1 - s) + (0.0125 + 0.004 * smoothstep(0.30, 0.38, abs(c.x)) + creases(c, 0.9)) * s
    inflate(sh, d)
    cut_field(sh, lambda v: min(abs(v.co.x) - apre(v.co.z) if v.co.z > vz and v.co.y < 0.03 else 1, radial(v.co) - 0.0585 if v.co.z > 1.30 and v.co.y > -0.02 else 1, 0.418 - abs(v.co.x), v.co.z - 0.925, 0.034 - (0.15 - abs(v.co.x)) if v.co.y > 0.05 and v.co.z < 1.2 else 1))
    shirt = paint(hem(thin(add("camicia", sh, cloth), 3000), 0.0035, 0.010), khaki)
    sf = surface(shirt)
    collar, _ = colletto_giacca(sf, lambda z: apre(z) + 0.002, khaki, cloth, z=(1.268, 1.318), xo=(0.072, 0.100), n=44)
    placket = paint(add("abbottonatura", ribbon(sf, [(0, vz + 0.004), (0, 1.12), (0, 0.935)], 0.0125, 0.0004, 22, 0.0022), cloth), khaki)
    small = [button(sf, 0, z, 0.0062, 0.0026) for z in (1.226, 1.166, 1.106, 1.046, 0.986)]
    rolls = []
    for s in (-1, 1):
        prof = [(0.386, 0.0), (0.385, 0.0050), (0.389, 0.0080), (0.404, 0.0078), (0.408, 0.0055), (0.411, 0.0085), (0.424, 0.0084), (0.429, 0.0050), (0.428, -0.004), (0.418, -0.008)]
        giri = []
        for j in range(28):
            a = TAU * j / 28
            dd = V((0, -math.cos(a), math.sin(a)))
            c = V((s * 0.40, 0.037, 1.278))
            r0 = max(0.3 - (sf.tree.ray_cast(V((s * x, c.y, c.z)) + dd * 0.3, -dd)[3] or 0.26) for x in (0.385, 0.400, 0.412))
            giri.append([V((s * (x + 0.002 * math.sin(a * 2 + s)), c.y, c.z)) + dd * (r0 + l) for x, l in prof])
        rolls.append(grid(giri, close_v=True))
    rolls_o = paint(add("risvolti", merge(*rolls), cloth), khaki2)

    # Gilet di cuoio, aperto davanti.
    ve = inflate(base.copy(), lambda v: 0.0185)
    for _ in range(6):
        bmesh.ops.smooth_vert(ve, verts=ve.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    vapre = lambda z: lerp_table([(0.955, 0.046), (1.10, 0.042), (1.24, 0.060), (1.31, 0.080), (1.355, 0.088)], z)
    def taglio(v):
        x, y, z = abs(v.co.x), v.co.y, v.co.z
        giro = lerp_table([(1.140, 0.30), (1.182, 0.168), (1.25, 0.150), (1.38, 0.146)], z) - x
        return min(giro, x - vapre(z) if y < 0.03 else (max(radial(v.co) - 0.088, 1.334 - z)), z - 0.958 - 0.010 * smoothstep(0.06, 0.02, x) * (y < 0))
    cut_field(ve, taglio)
    vest = paint(hem(thin(add("gilet", ve, leather), 2600), 0.0060, 0.012), brown)
    top = surface(vest)
    posa_sopra(collar, top)

    # Tasche con pattina, cinghietti sulle spalle, profili.
    tas, dark, metal = [], [], []
    for s in (-1, 1):
        cx = s * 0.099
        P1 = lambda pts: [(cx + s * x, z) for x, z in pts][:: s]
        tas += [
            patch(top, P1([(-0.038, 1.072), (0.036, 1.072), (0.038, 1.165), (-0.040, 1.165)]), 0, 0.0095, 0.016, 0.004),
            patch(top, P1([(-0.043, 1.186), (0.041, 1.186), (0.043, 1.146), (0.0, 1.134), (-0.045, 1.146)]), 0.0085, 0.0034, 0.013),
            patch(top, P1([(-0.045, 0.976), (0.038, 0.976), (0.040, 1.036), (-0.047, 1.036)]), 0, 0.0085, 0.016, 0.004),
            patch(top, P1([(-0.050, 1.052), (0.041, 1.052), (0.043, 1.022), (-0.002, 1.012), (-0.052, 1.022)]), 0.0075, 0.0034, 0.013),
        ]
        dark.append(ribbon(top, [(cx + 0.004, 1.180), (cx + 0.004, 1.150), (cx + 0.004, 1.100)], 0.0075, 0.0125, 8, 0.0018))
        metal.append(fibbia(frame(*top(cx + 0.004, 1.098, 0.0125)), 0.0090, 0.0062, 0.0017, 0.002, 0.8, 4))
        metal.append(button(top, cx + 0.004, 1.026, 0.0052, 0.0105))
        x0 = s * 0.128
        if s < 0:
            dark.append(ribbon(top, [(x0, 1.330), (x0 - s * 0.004, 1.29), (x0 - s * 0.008, 1.232)], 0.0098, 0.0004, 16, 0.0030))
            q, n = top(x0 - s * 0.006, 1.246, 0.0050)
            metal.append(fibbia(frame(q, n), 0.0125, 0.0092, 0.0022, 0.002, 0.8, 5))
            dark.append(patch(top, [(x0 - s * 0.006 + x, z) for x, z in ((-0.0135, 1.236), (0.0135, 1.236), (0.0115, 1.212), (-0.0115, 1.212))], 0.0002, 0.0030, 0.01))
        bordo = [top(s * (vapre(z) + 0.0045), z, 0.0002)[0] for z in passi(0.975, 1.234, 15)]
        dark.append(tube(bordo, 0.0016, 26, 4))
    pockets = paint(add("tasche", merge(*tas), leather), cuoio("#644a3d", "#775a4b", "#4f392f", 16))
    straps = paint(add("cinghietti", merge(*dark), leather), "#3b2a26")

    # Tracolla e borsa sul fianco.
    rough = [top.tree, sf.tree, albero(collar), albero(pockets)]
    band, righe = tracolla(rough, (0.112, 1.345), (-0.158, 0.925), 0.0150, 0.0034, 0.0032, 52, 4)
    sling = paint(add("tracolla", band, shiny), cuoio("#4b2f28", "#5f3f35", "#38221d", 20))
    cucit = [tube([p + (r_[i] - r_[3]).normalized() * -0.0035 + (r_[i] - r_[0 if i == 1 else -1]).normalized() * 0.0006 for r_ in righe for p in [r_[i]]] + [righe[0][i] + (righe[0][i] - righe[0][3]).normalized() * -0.0035], 0.0010, 56, 3) for i in (1, 5)]
    thread = paint(add("cuciture", merge(*cucit), cloth), "#80604c")
    ht = albero(body)
    hh = ht.ray_cast(V((-0.6, 0.040, 0.86)), V((1, 0, 0)))
    bx = hh[0].x - 0.006
    m = Matrix.Translation((bx - 0.022, 0.034, 0.868)) @ Matrix.Rotation(math.radians(-90), 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "X") @ Matrix.Rotation(math.radians(0), 4, "Z")
    corpo = [(0.056, -0.022), (0.059, -0.016), (0.059, 0.016), (0.055, 0.023), (0.020, 0.027), (-0.040, 0.027), (-0.054, 0.022), (-0.059, 0.012), (-0.059, -0.016), (-0.055, -0.022)]
    fuori_ = [(0.050, -0.0275), (0.061, -0.024), (0.065, -0.014), (0.065, 0.014), (0.061, 0.025), (0.050, 0.0305), (0.0, 0.0335), (-0.026, 0.0335)]
    dentro = [(-0.0275, 0.0290), (0.0, 0.0285), (0.050, 0.0250), (0.056, 0.020), (0.059, 0.012), (0.059, -0.014), (0.050, -0.023)]
    bag = [estruso(m, corpo, 0.146, 0.004), estruso(m, fuori_ + dentro, 0.154, 0.003)]
    bag_o = piatto(paint(add("borsa", merge(*bag), shiny), cuoio("#6a4434", "#7d5342", "#543529", 18)))
    lacci = [smusso(m @ Matrix.Translation((x, 0.004, 0.0350)), (0.015, 0.098, 0.004), 0.0015) for x in (-0.042, 0.042)]
    lacci += [smusso(m @ Matrix.Translation((x, 0.034, 0)), (0.006, 0.022, 0.026), 0.002) for x in (-0.077, 0.077)]
    bagstrap = piatto(paint(add("cinghie_borsa", merge(*lacci), shiny), "#38231d"))
    bagmetal = paint(add("fibbie_borsa", merge(*[fibbia(m @ Matrix.Translation((x, -0.020, 0.0380)), 0.0105, 0.0085, 0.0018, 0.002, 0.8, 4) for x in (-0.042, 0.042)]), gold), "#c9983f")

    # Scarabeo d'oro.
    p, n = top(0.111, 1.226, 0.0006)
    brooch = paint(add("scarabeo", scarabeo(frame(p, n) @ Matrix.Rotation(math.radians(-6), 4, "Z") @ Matrix.Scale(1.18, 4)), gold), "#e0a832")

    # Calzoni con i tasconi, cintura, stivali.
    legs = mannequin(body, 0.0095, 8, 0.05, 0.96)
    def ld(v):
        c = v.co
        a = math.atan2(c.x - math.copysign(0.085, c.x), c.y - 0.03)
        sbuffo = gauss(c.z, 0.345, 0.06)
        fold = noise.noise(V((c.x * 9, c.y * 9, c.z * 30))) * 0.004 * (gauss(c.z, 0.36, 0.06) + 0.8 * gauss(c.z, 0.52, 0.05) + 0.4)
        return 0.0060 + 0.006 * smoothstep(0.85, 0.65, c.z) + 0.008 * sbuffo + 0.0022 * sbuffo * math.sin(a * 7) + fold
    inflate(legs, ld)
    cut_field(legs, lambda v: min(0.950 - v.co.z, v.co.z - 0.290))
    trousers_o = paint(thin(add("pantaloni", legs, cotton), 2100), "#927652")
    tt = albero(trousers_o)
    cargo = []
    for s in (-1, 1):
        f = fianco(tt, s)
        cargo += [patch(f, [(y, z) for y, z in ((-0.010, 0.575), (0.066, 0.575), (0.068, 0.675), (-0.012, 0.675))][:: -s], 0, 0.0085, 0.016, 0.004), patch(f, [(y, z) for y, z in ((-0.015, 0.692), (0.071, 0.692), (0.072, 0.655), (0.028, 0.645), (-0.016, 0.655))][:: -s], 0.0075, 0.0030, 0.014)]
    cargo_o = paint(add("tasconi", merge(*cargo), cotton), "#866a48")
    bf = surface(trousers_o)
    giro = section(bf, 0.937, 0.0055, 48, 0.030)
    belt = paint(add("cintura", strip([(q, V((k.x, k.y, 0)).normalized()) for q, k in giro], 0.0150, 0.0036, True), shiny), "#3f2720")
    q = min((g for g in giro if abs(g[0].x) < 0.01), key=lambda g: g[0].y)[0]
    metal.append(fibbia(frame(V((0, q.y - 0.0058, 0.937)), V((0, -1, 0))), 0.0215, 0.0165, 0.0030, 0.004, 0.8, 6))
    metal.append(tube([V((-0.018, q.y - 0.0085, 0.937)), V((0.016, q.y - 0.0085, 0.937))], 0.0017, 3, 5))

    bo = mannequin(body, 0.0080, 4, -0.02, 0.36)
    inflate(bo, lambda v: 0.0025 + 0.0085 * smoothstep(0.10, 0.17, v.co.z) + 0.0035 * smoothstep(0.24, 0.31, v.co.z) + 0.002 * noise.noise(V((v.co.x * 12, v.co.y * 12, v.co.z * 34))) * smoothstep(0.08, 0.14, v.co.z))
    cut_field(bo, lambda v: 0.312 - v.co.z)
    boots = hem(thin(add("stivali", bo, shiny), 1600), 0.004, 0.012)
    lea = cuoio("#5b3b2c", "#714c39", "#432a1f", 15)
    paint(boots, lambda c, n: srgb("#211815") if c.y < 0.021 else lea(c, n))
    bt = albero(boots)
    straps2 = []
    for s in (-1, 1):
        for z, h in ((0.299, 0.0165), (0.128, 0.0105)):
            rr = giro_gamba(bt, s, z, 0.0008 if z < 0.2 else 0.0050, 26)
            straps2.append(strip(rr, h, 0.0032, True))
            qq, nn = max(rr, key=lambda g: g[0].x * s - 0.7 * g[0].y)
            metal.append(fibbia(frame(qq + nn * 0.0046, nn), 0.0085, h * 0.86, 0.0018, 0.002, 0.8, 4))
    bootstrap = paint(add("cinturini", merge(*straps2), shiny), "#3a241c")
    brass = paint(add("fibbie", merge(*metal), gold), "#b98d45")
    buttons = paint(add("bottoncini", merge(*small), material("corno", 0.45)), "#77603c")
    hat = fedora()

    ds, dv = donor(shirt, body, arm), donor(vest, body, arm)
    for o in (shirt, placket, buttons, rolls_o, collar):
        weights(o, ds, arm)
    for o in (vest, pockets, straps, brooch):
        weights(o, dv, arm)
    for o in (skin, sling, thread, trousers_o, cargo_o, belt, boots, bootstrap, brass):
        weights(o, body, arm)
    drop(ds)
    drop(dv)
    for o in (bag_o, bagstrap, bagmetal):
        weights(o, body, arm, lambda c: {"Hips": 1.0})
    for o in hat:
        weights(o, body, arm, SOLO_TESTA)
    return [skin, shirt, collar, placket, buttons, rolls_o, vest, pockets, straps, sling, thread, bag_o, bagstrap, bagmetal, brooch, trousers_o, cargo_o, belt, boots, bootstrap, brass, *hat]


costume_book_of_ra.skin_from = 0.395


# ---------------------------------------------------------------- Lupo Lucio


class Pelo:
    """
    Ciuffi: lame curve con la costola, tre punti per sezione, normali miste tra pelle e lama (il pelo resta morbido).
    Radici scure e punte chiare: la profondità viene da lì e dall'ombra di contatto.
    """

    def __init__(self, seme=1):
        self.rnd = random.Random(seme)
        self.co, self.no, self.fa, self.cl = [], [], [], []

    def lama(self, p, n, d, lungo, largo, radice, punta, curva=0.25, stazioni=(0.0, 0.5), affonda=0.12, costola=True):
        """costola=False: ciocca piatta, tre triangoli."""
        n, d = n.normalized(), d.normalized()
        s = d.cross(n).normalized()
        su = s.cross(d).normalized()
        lato = self.rnd.uniform(-0.18, 0.18)
        base = len(self.co)
        sez = ((-1, 0, 0.78), (0, 0.42, 1.16), (1, 0, 0.92)) if costola else ((-1, 0, 0.78), (1, 0, 1.16))
        def asse(t):
            return p - n * lungo * affonda + d * lungo * t + (su * -curva * t * t + s * lato * t * t) * lungo
        for t in stazioni:
            w = largo * (0.70 + 0.60 * t if t < 0.55 else 1.1 * (1 - (t - 0.45) / 0.62) ** 0.8)
            c = asse(t)
            col = [a + (b - a) * smoothstep(0.02, 0.85, t) for a, b in zip(radice, punta)]
            for k, h, q in sez:
                self.co.append(c + s * k * w + su * h * w)
                self.no.append((n * 0.75 + su * 0.45 + s * k * 0.42).normalized())
                self.cl.append([x * q for x in col])
        self.co.append(asse(1.0))
        self.no.append((n * 0.8 + su * 0.4).normalized())
        self.cl.append(list(punta))
        m, q = len(stazioni), len(sez)
        for i in range(m - 1):
            for k in range(q - 1):
                a, b = base + q * i + k, base + q * (i + 1) + k
                self.fa.append((a, a + 1, b + 1, b))
        for k in range(q - 1):
            a = base + q * (m - 1) + k
            self.fa.append((a, a + 1, base + q * m))

    def ciuffo(self, p, n, d, lungo, largo, radice, punta, **k):
        """Una ciocca con la costola e due compagne sottili che si aprono a ventaglio, di tinta un po' diversa."""
        self.lama(p, n, d, lungo, largo * 0.85, radice, punta, **k)
        s = d.cross(n).normalized()
        for e in (-1, 1):
            q = self.rnd.uniform(0.75, 1.35)
            self.lama(p + s * e * largo * 0.55, n, d.normalized() + s * e * self.rnd.uniform(0.12, 0.42) + n * self.rnd.uniform(-0.1, 0.2), lungo * self.rnd.uniform(0.62, 1.02), largo * 0.50, radice, [x * q for x in punta], costola=False, **k)

    def oggetto(self, name, mat):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(c) for c in self.co], [], self.fa)
        me.materials.append(mat)
        for p in me.polygons:
            p.use_smooth = True
        # Il verso delle facce segue le normali scelte.
        giu = [p.index for p in me.polygons if p.normal.dot(self.no[p.vertices[1]]) < 0]
        if giu:
            for i in giu:
                me.polygons[i].flip()
        me.update()
        me.normals_split_custom_set_from_vertices([tuple(n) for n in self.no])
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        at = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        for d, c in zip(at.data, self.cl):
            d.color = (*c, 1)
        me.color_attributes.active_color = at
        me.color_attributes.render_color_index = me.color_attributes.active_color_index
        return o


def semina(o, passo, rnd, dove=lambda c: True, tentativi=9):
    """Punti sparsi a distanza `passo` (numero o funzione del punto) sulla superficie: (punto, normale)."""
    me = o.data
    tri = []
    for p in me.polygons:
        vs = [me.vertices[i].co for i in p.vertices]
        for k in range(1, len(vs) - 1):
            a = (vs[k] - vs[0]).cross(vs[k + 1] - vs[0]).length / 2
            if a > 0:
                tri.append((a, vs[0], vs[k], vs[k + 1], p.normal))
    tot = sum(t[0] for t in tri)
    f = passo if callable(passo) else (lambda c: passo)
    minimo = f(None) if not callable(passo) else 0.012
    acc, somma = [], 0
    for t in tri:
        somma += t[0]
        acc.append(somma)
    import bisect
    out, celle = [], {}
    for _ in range(int(tot / minimo**2 * tentativi)):
        a, p0, p1, p2, n = tri[min(len(tri) - 1, bisect.bisect(acc, rnd.random() * somma))]
        u, v = rnd.random(), rnd.random()
        if u + v > 1:
            u, v = 1 - u, 1 - v
        c = p0 + (p1 - p0) * u + (p2 - p0) * v
        if not dove(c):
            continue
        r_ = f(c)
        L = 0.04
        key = tuple(int(math.floor(x / L)) for x in c)
        if any((q - c).length < r_ for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for q in celle.get((key[0] + dx, key[1] + dy, key[2] + dz), ())):
            continue
        celle.setdefault(key, []).append(c)
        out.append((c.copy(), n.copy()))
    return out


def sfilaccia(c, passo=0.030, alto=0.020, seme=0.0):
    """Denti irregolari per un orlo strappato: quanto rientra il bordo nel punto c."""
    a = math.atan2(c.z - 1.272, c.y - 0.037) if abs(c.x) > 0.18 else c.x * 9 + c.y * 5
    t = a * 0.042 / passo * 1.4 + seme
    k = t - math.floor(t)
    h = 0.45 + 0.75 * abs(noise.noise(V((math.floor(t) * 1.7 + seme, 3.1, 0))))
    return alto * h * (1 - abs(2 * k - 1)) ** 0.85


TINTE = ("#2b2422", "#4c423f", "#6f635e", "#988c86", "#b9aea8")


def tinta_pelo(rnd, chiaro=0.5, scuro=0.42):
    """(radice, punta) di un ciuffo: di solito medio, ogni tanto chiaro o quasi nero."""
    k = max(0, min(3.999, rnd.gauss(chiaro * 4, 1.0)))
    i = int(k)
    a, b = srgb(TINTE[i]), srgb(TINTE[i + 1])
    p = [x + (y - x) * (k - i) for x, y in zip(a, b)]
    return [x * scuro for x in p], p


def cappuccio_lupo(skull, neck):
    """Cappuccio di pelo: guscio scuro con l'ovale del viso, ciuffi che partono dal viso, orecchie, barba sotto il mento."""
    fur, inner = material("pelo", 0.85), material("fodera", 0.95)
    rnd = random.Random(7)
    C = H(0, 0.02, -0.05)
    cy = lambda z: C.y + (NECK.y - C.y) * smoothstep(1.42, 1.34, z)
    w = Involucro([("s", e) for e in (84, 72, 60, 48, 37, 26, 16, 7)] + [("c", z) for z in passi(1.540, 1.335, 15)], 52, C, cy)
    w.misura([skull, neck], 0.016)
    cupola(w, 0.435, 0.515, 0.445)
    w.liscia(4, 0.004)
    w.cade(lambda a: 1.0 - 0.3 * math.cos(a))
    w.liscia(4, 0.005)
    def viso(c):
        q = hu(c)
        if q.y > 0.45:
            return 1
        lim = lerp_table([(-0.47, 0.23), (-0.36, 0.17), (-0.22, 0.10), (0.0, 0.06), (0.24, 0.12)], q.y)
        return max(((abs(q.x) / 0.292) ** 2.2 + (abs(q.y + 0.115) / 0.352) ** 2.2) ** (1 / 2.2) - 1, (lim - q.z) * 3)
    b = w.bm()
    cut_field(b, lambda v: viso(v.co) * 0.3)
    shell = thin(fuori(add("cappuccio", b, inner), RAGGI), 1000)
    paint(shell, lambda c, n: [x * (0.8 + 0.5 * noise.noise(c * 30)) for x in srgb("#453b38")])

    # Orecchie: due foglie a punta, cave davanti.
    ears, tips = [], []
    for s in (-1, 1):
        base, punta = V((s * 0.285, 0.335, -0.055)), V((s * 0.395, 0.800, -0.045))
        asse = (punta - base)
        fuori_ = V((s * 0.93, -0.22, -0.10)).normalized()
        avanti = V((s * 0.18, 0.0, 1)).normalized()
        rows = []
        for i in range(8):
            t = i / 7
            mezzo = 0.168 * (1 - t) ** 0.72 * (1 + 0.35 * math.sin(math.pi * t)) + 0.004
            riga = []
            for j in range(12):
                a = TAU * j / 12
                x, z = math.sin(a), math.cos(a)
                conca = -0.62 * max(0, z) * (1 - abs(x) ** 2) * (1 - t * 0.55)
                p = base + asse * t + fuori_ * x * mezzo + avanti * ((z * 0.40 + conca) * mezzo + 0.03 * t * t)
                riga.append(H(*p))
            rows.append(riga)
        ears.append(cap(grid(rows, close_u=True), m=12))
        tips.append((base, asse, fuori_, avanti))
    ear_o = add("orecchie", merge(*ears), inner)
    def tinta_or(c, n):
        q = hu(V((c.x, -c.z, c.y)))
        dentro = smoothstep(0.1, 0.6, -n.y)
        return misto((srgb("#352d2b"), 1 - dentro), (srgb("#66574f"), dentro))
    paint(ear_o, tinta_or)

    # Ciuffi del cappuccio: via dal viso, poi giù.
    pelo = Pelo(11)
    centro = H(0, -0.10, 0.25)
    def davanti(c):
        return hu(c).z > -0.02
    def passo(c):
        q = hu(c)
        return 0.0214 if q.z > 0.02 else 0.0232
    for c, n in semina(shell, passo, rnd, lambda c: hu(c).y > -0.60 and viso(c) > 0.015):
        q = hu(c)
        if n.dot(c - w.c if q.y > -0.3 else V((c.x, c.y - 0.03, 0))) < 0:
            n = -n
        via = c - centro
        via = (via - n * via.dot(n)).normalized()
        giu = V((0, 0, -1)) - n * n.dot(V((0, 0, -1)))
        k = smoothstep(0.35, -0.25, q.y) * 0.9 + 0.55 * smoothstep(0.1, -0.3, q.z)
        d = via * (1.0 - 0.45 * min(1, k)) + giu * k + n * rnd.uniform(0.42, 0.80) * (1 - 0.22 * smoothstep(-0.05, -0.30, q.z)) + V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * 0.24
        # In cima il ciuffo ribelle tra le orecchie.
        cresta = gauss(q.x, 0, 0.17) * smoothstep(0.28, 0.45, q.y) * smoothstep(-0.30, 0.0, q.z)
        d += (V((0, 0, 1)) * 0.75 + V((0, -0.35, 0))) * cresta
        lungo = rnd.uniform(0.036, 0.060) * (1 + 0.30 * cresta + 0.18 * smoothstep(0.24, 0.36, abs(q.x)) + 0.15 * smoothstep(-0.05, -0.30, q.z))
        rad, pun = tinta_pelo(rnd, 0.40 + 0.20 * smoothstep(0.1, 0.4, abs(q.x)) + 0.18 * noise.noise(c * 14) - 0.06 * cresta, 0.42 + 0.16 * smoothstep(0.0, -0.25, q.z))
        pelo.ciuffo(c, n, d, lungo, rnd.uniform(0.0085, 0.0115) * (1 + 0.25 * smoothstep(-0.05, -0.30, q.z)), rad, pun, curva=rnd.uniform(0.10, 0.32) * (1 - 0.95 * smoothstep(0.05, -0.20, q.z)), affonda=0.05)
    # Frangia attorno al viso: ciuffi corti e fitti che coprono il bordo.
    st = albero(shell)
    for k in range(58):
        a = TAU * (k + rnd.uniform(-0.3, 0.3)) / 58
        m_, h = 0.20, None
        while m_ < 0.6:
            h = st.ray_cast(H(math.sin(a) * m_, -0.115 + math.cos(a) * m_, 2), V((0, 1, 0)))
            if h[0] is not None and hu(h[0]).z > -0.02 and viso(h[0]) > -0.02:
                break
            m_ += 0.003
        if h[0] is None:
            continue
        c, n = h[0], (h[1] if h[1].y < 0 else -h[1])
        via = V((math.sin(a), 0, math.cos(a)))
        su = max(0, math.cos(a))
        # Sulla fronte cadono un poco sul viso, ai lati corrono indietro.
        d = via * (0.75 - 0.35 * su) + V((math.sin(k * 2.3) * 0.4, -0.75, -0.10 - 0.3 * abs(math.sin(a)))) * 0.8
        rad, pun = tinta_pelo(rnd, 0.42 + 0.16 * abs(math.sin(a)), 0.6)
        pelo.ciuffo(c + n * 0.001, n, d, rnd.uniform(0.022, 0.036), rnd.uniform(0.0068, 0.0090), rad, pun, curva=0.55)
    # Orecchie: pelo sul dorso, sui bordi e qualche ciuffo chiaro dentro.
    for s, (base, asse, fu, av) in zip((-1, 1), tips):
        for i in range(7):
            t = 0.02 + 0.88 * i / 6
            mezzo = 0.168 * (1 - t) ** 0.72 * (1 + 0.35 * math.sin(math.pi * t)) + 0.004
            for lato in (-1, 1):
                p = base + asse * t + fu * lato * mezzo * 0.94
                d = asse.normalized() * 0.95 + fu * lato * 0.55 + av * rnd.uniform(-0.15, 0.25)
                rad, pun = tinta_pelo(rnd, 0.42)
                pelo.ciuffo(H(*p), (P(*(fu * lato * 0.6 + av))).normalized(), P(*d), rnd.uniform(0.024, 0.042) * (1 - 0.35 * t), 0.0078, rad, pun, curva=0.1)
            for q_ in (-0.62, -0.2, 0.25, 0.65):
                p = base + asse * t + fu * q_ * mezzo - av * 0.40 * mezzo * math.sqrt(1 - q_ * q_)
                rad, pun = tinta_pelo(rnd, 0.38)
                pelo.lama(H(*p), P(*(-av + fu * q_ * 0.5)).normalized(), P(*(asse.normalized() - av * 0.35 + fu * q_ * 0.3)), 0.044 * (1 - 0.3 * t), 0.0095, rad, pun, curva=0.2)
        for i in range(7):
            u = -1 + 2 * i / 6
            p = base + asse * 0.02 + fu * u * 0.150 + av * (0.075 * math.sqrt(max(0, 1 - u * u)) + 0.015)
            rad, pun = tinta_pelo(rnd, 0.45, 0.6)
            pelo.ciuffo(H(*p), P(*(av + fu * u * 0.5)).normalized(), P(*(V((0, 0.8, 0)) + av * 0.45 + fu * u * 0.7)), rnd.uniform(0.028, 0.040), 0.0095, rad, pun, curva=0.1)
        for i in range(16):
            t, q_ = rnd.uniform(0.0, 0.45), rnd.uniform(-0.75, 0.75)
            mezzo = 0.17 * (1 - t) ** 0.72
            p = base + asse * t + fu * q_ * mezzo + av * 0.02
            rad, pun = tinta_pelo(rnd, 0.72)
            pelo.lama(H(*p), P(*av).normalized(), P(*(asse.normalized() + av * 0.22 - fu * q_ * 0.9)), rnd.uniform(0.036, 0.055), 0.0040, rad, pun, curva=0.05, costola=False)
    # Barba di pelo color antracite, dal mento al petto.
    barba = Pelo(5)
    for riga, (y, z, mezza, n_, lungo) in enumerate(((-0.70, 0.135, 0.150, 7, 0.056), (-0.63, 0.165, 0.175, 8, 0.050), (-0.565, 0.205, 0.185, 9, 0.044), (-0.51, 0.255, 0.170, 9, 0.036))):
        for k in range(n_):
            u = -1 + 2 * (k + 0.5 * (riga % 2)) / (n_ - 1 + 0.5)
            u = max(-1, min(1, u))
            c = H(u * mezza, y + 0.055 * u * u, z - 0.085 * u * u)
            n = (V((u * 0.6, -1, 0.05))).normalized()
            d = V((-u * 0.42 + rnd.uniform(-0.12, 0.12), -0.16, -1))
            p_ = [x * rnd.uniform(0.75, 1.35) for x in srgb("#4a474c" if riga < 3 else "#5a5150")]
            barba.ciuffo(c, n, d, lungo * (1.12 - 0.45 * u * u) * rnd.uniform(0.9, 1.1), 0.0135, [x * 0.45 for x in p_], p_, curva=-0.05, affonda=0.05)
    return [shell, ear_o, pelo.oggetto("pelo_cappuccio", fur), barba.oggetto("barba_lupo", fur)]


def costume_lupo_lucio(body, arm):
    """Lupo Lucio: cappuccio di pelo con le orecchie, gilet di pelliccia sbrindellato, camicia e calzoni strappati e rattoppati, zampe, coda."""
    fur, rag, inner, claw = material("pelo", 0.85), material("stoffa_logora", 0.95), material("fodera", 0.95), material("artiglio", 0.4)
    rnd = random.Random(3)
    skull, neck = testa()
    base = mannequin(body, 0.0095, 10, 0.80, 1.40)
    bare = petto(base, arm, 0.075, 1.17)

    def logoro(col, f=26):
        a = srgb(col)
        return lambda c, n: [x * (1 + 0.38 * noise.noise(c * f) + 0.16 * noise.noise(c * f * 4)) for x in a]

    # Camicia antracite: scollo aperto, maniche strappate sotto il gomito.
    vz = 1.205
    apre = lambda z: 0.052 * max(0.0, (z - vz) / 0.15) ** 0.9
    sh = base.copy()
    def d(v):
        c = v.co
        s = smoothstep(0.15, 0.21, abs(c.x))
        return 0.0085 * (1 - s) + (0.0135 + 0.007 * smoothstep(0.28, 0.40, abs(c.x)) + creases(c, 1.1)) * s
    inflate(sh, d)
    def orlo_m(c):
        return 0.432 - sfilaccia(c, 0.017, 0.040, 1.3 if c.x > 0 else 5.2) - abs(c.x)
    cut_field(sh, lambda v: min(abs(v.co.x) - apre(v.co.z) if v.co.z > vz and v.co.y < 0.03 else 1, radial(v.co) - 0.0585 if v.co.z > 1.30 and v.co.y > -0.02 else 1, orlo_m(v.co), v.co.z - 0.90, 0.034 - (0.15 - abs(v.co.x)) if v.co.y > 0.05 and v.co.z < 1.2 else 1))
    shirt = paint(hem(thin(add("camicia", sh, rag), 1400), 0.0030, 0.010), logoro("#4d4241"))
    sf = surface(shirt)
    collar, _ = colletto_giacca(sf, lambda z: apre(z) + 0.002, "#554a4c", rag, z=(1.262, 1.316), xo=(0.074, 0.104), n=28)

    # Gilet di pelliccia: spalle larghe, orlo a brandelli.
    vapre = lambda z: lerp_table([(0.86, 0.030), (0.98, 0.012), (1.08, 0.012), (1.22, 0.046), (1.31, 0.086), (1.355, 0.104)], z)
    ve = inflate(base.copy(), lambda v: 0.0185 + 0.004 * smoothstep(0.95, 0.85, v.co.z))
    for _ in range(4):
        bmesh.ops.smooth_vert(ve, verts=ve.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    def taglio(v):
        x, y, z = abs(v.co.x), v.co.y, v.co.z
        giro = lerp_table([(1.140, 0.30), (1.182, 0.176), (1.25, 0.162), (1.38, 0.158)], z) - x + 0.006 * noise.noise(v.co * 60)
        davanti = x - vapre(z) - 0.004 * noise.noise(v.co * 70) if y < 0.03 else max(radial(v.co) - 0.093, 1.331 - z)
        return min(giro, davanti, z - 0.850 - sfilaccia(v.co, 0.026, 0.034, 2.0))
    cut_field(ve, taglio)
    vest = hem(thin(add("gilet", ve, inner), 800), 0.0060, 0.010)
    paint(vest, logoro("#453932", 34))
    top = surface(vest)
    lapel = rever(top, vapre, 1.045, 1.268, [(0, 0.020), (0.35, 0.070), (0.70, 0.104), (1, 0.118)], "#54463f", inner, 12)
    lt = surface(lapel)

    # Pelo corto del gilet e dei rever, verso il basso; ciuffi lunghi sulle spalle.
    corto = Pelo(21)
    toppe = [(-0.098, 0.985, 0.036, 0.040), (0.112, 1.085, 0.032, 0.040), (0.078, 0.935, 0.030, 0.028), (-0.112, 1.300, 0.030, 0.022)]
    def in_toppa(c):
        return c.y < 0.03 and any(abs(c.x - x) < a + 0.010 and -b * 0.95 < c.z - z < b + 0.040 for x, z, a, b in toppe)
    def pelo_corto(o, passo, lungo, tinta="#574942", dove=lambda c: True, alza=0.0):
        for c, n in semina(o, passo, rnd, dove):
            if n.z < -0.40 or (n.dot(V((c.x, c.y - 0.03, 0))) < 0 and abs(n.z) < 0.8):
                continue
            giu = V((0, 0, -1)) - n * n.dot(V((0, 0, -1)))
            if giu.length < 0.35:
                giu = V((math.copysign(1, c.x), 0, 0))
            dd = giu.normalized() + n * rnd.uniform(0.20, 0.42) + V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * 0.30
            k = rnd.uniform(0.75, 1.32) * (1 + 0.55 * noise.noise(c * 17))
            p_ = [x * k for x in srgb(tinta)]
            corto.lama(c + n * alza, n, dd, lungo * rnd.uniform(0.75, 1.25), lungo * rnd.uniform(0.15, 0.22), [x * 0.55 for x in p_], p_, curva=0.03, costola=False, affonda=0.04)
    lim = lambda c: not in_toppa(c) and abs(c.x) < 0.172
    pelo_corto(vest, 0.0131, 0.052, "#4c3f38", lambda c: lim(c) and not (c.y < 0.0 and 1.05 < c.z < 1.262 and abs(c.x) < lerp_table([(1.045, 0.020), (1.12, 0.066), (1.20, 0.10), (1.262, 0.114)], c.z)))
    pelo_corto(lapel, 0.0098, 0.028, "#8a776a", lambda c: not in_toppa(c))
    spalle = Pelo(31)
    for c, n in semina(shirt, 0.0195, rnd, lambda c: 0.122 < abs(c.x) < 0.238 and c.z > 1.262 + 0.5 * abs(abs(c.x) - 0.18)):
        s = math.copysign(1, c.x)
        if n.z < -0.2:
            continue
        dd = V((s * 1.0, rnd.uniform(-0.3, 0.3) + 0.25 * n.y, -0.30)) + n * rnd.uniform(0.35, 0.7)
        rad, pun = tinta_pelo(rnd, 0.60)
        spalle.ciuffo(c + n * 0.004, n, dd, rnd.uniform(0.046, 0.074), rnd.uniform(0.0095, 0.0125), rad, pun, curva=rnd.uniform(0.15, 0.40))

    # Toppe con le cuciture grosse.
    pezze, punti = [], []
    def toppa(proj, x, z, a, b, giro, segno=1):
        cs, sn = math.cos(giro), math.sin(giro)
        poly = [(-a, -b * 0.92), (a * 0.95, -b), (a, b * 0.9), (-a * 0.93, b)]
        poly = [(x + u * cs - w_ * sn, z + u * sn + w_ * cs) for u, w_ in poly][:: segno]
        pezze.append(patch(proj, poly, 0.0070, 0.0030, 0.026))
        for (x0, z0), (x1, z1) in zip(poly, poly[1:] + poly[:1]):
            L = math.hypot(x1 - x0, z1 - z0)
            n_ = max(2, round(L / 0.0195))
            nx, nz = -(z1 - z0) / L, (x1 - x0) / L
            for k in range(n_):
                t = (k + 0.5) / n_
                u, w_ = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
                q0, q1 = proj(u - nx * 0.0060, w_ - nz * 0.0060, 0.0098)[0], proj(u + nx * 0.0060, w_ + nz * 0.0060, 0.0098)[0]
                punti.append(tube([q0, q1], 0.0012, 1, 3))
    for i, (x, z, a, b) in enumerate(toppe):
        toppa(top, x, z, a, b, 0.10 * (-1) ** i)
    toppa(sf, -0.300, 1.268, 0.026, 0.022, 0.15)
    toppa(sf, 0.262, 1.262, 0.022, 0.020, -0.2)

    # Calzoni scuri strappati, con le toppe sulle ginocchia.
    legs = mannequin(body, 0.0095, 8, 0.05, 0.95)
    def ld(v):
        c = v.co
        fold = noise.noise(V((c.x * 9, c.y * 9, c.z * 28))) * 0.005 * (gauss(c.z, 0.20, 0.07) + 0.8 * gauss(c.z, 0.50, 0.06) + 0.4)
        return 0.0060 + 0.007 * smoothstep(0.85, 0.6, c.z) + 0.006 * smoothstep(0.35, 0.18, c.z) + fold
    inflate(legs, ld)
    def orlo_g(c):
        s = math.copysign(1, c.x)
        a = math.atan2(c.x - s * 0.092, c.y - 0.07)
        t = a * 11 / TAU + 0.3 * s
        k = t - math.floor(t)
        h = 0.3 + 1.1 * abs(noise.noise(V((math.floor(t) * 1.7, s, 0.5))))
        return c.z - 0.150 - 0.055 * h * (1 - abs(2 * k - 1)) ** 0.85
    cut_field(legs, lambda v: min(0.930 - v.co.z, orlo_g(v.co)))
    trousers_o = paint(hem(thin(add("calzoni", legs, rag), 1200), 0.0030, 0.010), logoro("#3f3733", 17))
    tf = surface(trousers_o)
    toppa(tf, -0.088, 0.500, 0.034, 0.042, 0.12)
    toppa(tf, 0.085, 0.640, 0.030, 0.034, -0.15)
    patches = paint(add("toppe", merge(*pezze), rag), logoro("#66585c", 40))
    stitches = paint(add("cuciture", merge(*punti), rag), "#a89a8c")

    # Zampe: piedoni di pelo con le dita e gli artigli.
    paws, claws = [], []
    gambe = Pelo(41)
    for s in (-1, 1):
        cx = s * 0.106
        prof = []
        for y, rx, h in ((0.135, 0.020, 0.050), (0.118, 0.046, 0.085), (0.080, 0.058, 0.112), (0.035, 0.063, 0.108), (-0.010, 0.068, 0.092), (-0.050, 0.070, 0.074), (-0.078, 0.062, 0.058), (-0.092, 0.040, 0.040)):
            prof.append([V((cx + s * 0.004 + math.sin(TAU * j / 14) * rx, y, max(0.002, h * 0.46 + math.cos(TAU * j / 14) * h * 0.54))) for j in range(14)])
        paws.append(cap(grid(prof, close_u=True), m=14))
        for k, u in enumerate((-1.5, -0.5, 0.5, 1.5)):
            c = V((cx + s * 0.004 + u * 0.031, -0.086 - 0.012 * (1 - abs(u) / 1.5), 0.030))
            b = bmesh.new()
            bmesh.ops.create_uvsphere(b, u_segments=8, v_segments=5, radius=1)
            bmesh.ops.transform(b, matrix=Matrix.Translation(c) @ Matrix.Diagonal((0.0195, 0.028, 0.0275, 1)), verts=b.verts)
            for v in b.verts:
                v.co.z = max(0.002, v.co.z)
            paws.append(b)
            claws.append(tube([c + V((0, -0.021, -0.004)), c + V((u * 0.001, -0.036, -0.009)), c + V((u * 0.002, -0.047, -0.021))], lambda t: 0.0062 * (1 - t) ** 0.7 + 0.0004, 3, 5))
        # La caviglia sotto il pelo, fin dentro i calzoni.
        giri = [[p for p, _ in giro_gamba(albero(body), s, z, 0.003, 14)] for z in (0.085, 0.13, 0.18, 0.25)]
        paws.append(grid(giri, close_u=True))
    paws_o = paint(add("zampe", merge(*paws), inner), lambda c, n: srgb("#1d1817") if c.y < 0.006 else [x * (0.9 + 0.5 * noise.noise(c * 40)) for x in srgb("#574c47")])
    claws_o = paint(add("artigli", merge(*claws), claw), "#d9cfbf")
    for c, n in semina(paws_o, 0.0165, rnd, lambda c: c.y > -0.075 and 0.022 < c.z < 0.098 and radial(V((c.x - math.copysign(0.092, c.x), c.y - 0.05, 0))) > 0.030):
        cx = math.copysign(0.108, c.x)
        n = V((c.x - cx, (c.y - 0.03) * 0.3, c.z - 0.045)).normalized()
        dd = V((n.x * 0.5, -0.75 if c.y < 0.06 else 0.4, -0.45)) + n * rnd.uniform(0.28, 0.5)
        rad, pun = tinta_pelo(rnd, 0.45, 0.6)
        gambe.lama(c, n, dd, rnd.uniform(0.028, 0.044), 0.0085, rad, pun, curva=0.0, costola=rnd.random() < 0.4, affonda=0.04)
    # Ghette di pelo alle caviglie e bracciali ai polsi.
    bt = albero(body)
    for s in (-1, 1):
        for z, m_ in ((0.130, 13), (0.160, 13), (0.188, 12)):
            for k, (p, n) in enumerate(giro_gamba(bt, s, z, 0.004, m_)):
                rad, pun = tinta_pelo(rnd, 0.48)
                gambe.ciuffo(p, n, n * (0.55 if z < 0.18 else 0.30) + V((rnd.uniform(-0.2, 0.2), rnd.uniform(-0.2, 0.2), -1)), rnd.uniform(0.050, 0.070), 0.0125, rad, pun, curva=0.15)
    polsi = Pelo(51)
    for s in (-1, 1):
        for x, m_ in ((0.520, 10), (0.540, 10)):
            for k in range(m_):
                a = TAU * (k + 0.5 * (x > 0.53)) / m_
                dd = V((0, -math.cos(a), math.sin(a)))
                h = bt.ray_cast(V((s * x, 0.036, 1.272)) + dd * 0.2, -dd)
                p, n = (h[0], dd) if h[0] is not None else (V((s * x, 0.036, 1.272)) + dd * 0.03, dd)
                rad, pun = tinta_pelo(rnd, 0.50)
                polsi.ciuffo(p, n, V((s * 1.0, rnd.uniform(-0.2, 0.2), rnd.uniform(-0.2, 0.2))) + n * 0.55, rnd.uniform(0.034, 0.052), 0.0110, rad, pun, curva=0.10)

    # Coda folta.
    cd = catmull([(0, 0.095, 0.905), (0.012, 0.150, 0.865), (0.040, 0.200, 0.770), (0.070, 0.215, 0.640), (0.080, 0.205, 0.520), (0.075, 0.215, 0.450)], 26)
    grosso = lambda t: lerp_table([(0, 0.016), (0.25, 0.026), (0.62, 0.040), (0.85, 0.028), (1.0, 0.004)], t)
    coda = paint(add("coda", tube([(0, 0.095, 0.905), (0.012, 0.150, 0.865), (0.040, 0.200, 0.770), (0.070, 0.215, 0.640), (0.080, 0.205, 0.520), (0.075, 0.215, 0.450)], grosso, 14, 9), inner), "#352d2a")
    pc = Pelo(61)
    for i in range(1, 26):
        t = i / 26
        dd = (cd[min(26, i + 1)] - cd[i - 1]).normalized()
        a0 = dd.orthogonal().normalized()
        b0 = dd.cross(a0)
        for k in range(7):
            a = TAU * (k + 0.5 * (i % 2) + rnd.uniform(-0.2, 0.2)) / 7
            n = a0 * math.cos(a) + b0 * math.sin(a)
            rad, pun = tinta_pelo(rnd, 0.42 + 0.35 * smoothstep(0.7, 1.0, t))
            pc.lama(cd[i] + n * grosso(t) * 0.8, n, dd * 1.0 + n * rnd.uniform(0.40, 0.75), rnd.uniform(0.050, 0.075) * (0.6 + 0.6 * smoothstep(0, 0.3, t)), 0.0125, rad, pun, curva=0.02, affonda=0.04)

    hood = cappuccio_lupo(skull, neck)
    corto_o, spalle_o, gambe_o, polsi_o, coda_o = corto.oggetto("pelo_gilet", fur), spalle.oggetto("pelo_spalle", fur), gambe.oggetto("pelo_zampe", fur), polsi.oggetto("pelo_polsi", fur), pc.oggetto("pelo_coda", fur)

    ds, dv = donor(shirt, body, arm), donor(vest, body, arm)
    for o in (shirt, collar, spalle_o):
        weights(o, ds, arm)
    for o in (vest, lapel, corto_o):
        weights(o, dv, arm)
    for o in (bare, patches, stitches, trousers_o, polsi_o):
        weights(o, body, arm)
    drop(ds)
    drop(dv)
    for o in (paws_o, claws_o, gambe_o):
        weights(o, body, arm, lambda c: {("Left" if c.x > 0 else "Right") + "Foot": 1 - smoothstep(0.10, 0.16, c.z), ("Left" if c.x > 0 else "Right") + "Leg": smoothstep(0.10, 0.16, c.z) + 1e-4})
    for o in (coda, coda_o):
        weights(o, body, arm, lambda c: {"Hips": 1.0})
    for o in hood:
        weights(o, body, arm, SOLO_TESTA)
    return [bare, shirt, collar, vest, lapel, corto_o, spalle_o, patches, stitches, trousers_o, paws_o, claws_o, gambe_o, polsi_o, coda, coda_o, *hood]


costume_lupo_lucio.skin_from = 0.375
costume_nun.skin_from = 0.535


PIECES = {f.__name__: f for f in (costume_nun, costume_gnomo, costume_book_of_ra, costume_lupo_lucio)}


def anteprima(path, centre, size, angles=(0, 40, 90, 180), res=560):
    """Come quella di vestiti.py ma più larga: i copricapi escono dall'inquadratura."""
    if path.endswith("_tutto"):
        _preview(path, (0, 0.93, 0), 2.0, angles, 760)
    else:
        _preview(path, (0, 1.41, 0), 0.92, angles, 760)


if __name__ == "__main__":
    vestiti.preview = anteprima
    run_vestiti(PIECES)
