"""
Pezzi del viso: bocche, espressioni, trucco, mascella. Uno per funzione, in unità della testa.

  blender -b --factory-startup -P viso.py -- <cartella-uscita> <cartella-anteprime|-> [pezzo …]

La testa ha un sorriso chiuso senza apertura: le espressioni sono una pelle nuova (oggetto "pelle_viso", stesso colore
e stesse normali della testa sul bordo) appoggiata sopra, con labbra, cavità, denti e lingua modellati davanti.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib  # noqa: E402
from lib import *  # noqa: E402,F403

KEEP = {}  # nome oggetto -> quanto tenere il colore senza AO (1 = tutto), per i bordi che toccano la pelle
mix = lambda a, b, t: tuple(p + (q - p) * t for p, q in zip(a, b))


# ---------------------------------------------------------------- pelle della testa

class Skin:
    """Punto, normale e colore della testa; più una versione 'liscia' senza sorriso o sopracciglia dipinti."""

    def __init__(self):
        self.o = o = next(o for o in bpy.data.objects if o.get("testa"))
        me = o.data
        self.co = [o.matrix_world @ v.co for v in me.vertices]
        self.tris = [tuple(p.vertices) for p in me.polygons]
        self.loops = [tuple(p.loop_indices) for p in me.polygons]
        self.nor = [n.vector.copy() for n in me.corner_normals]
        self.uv = [tuple(d.uv) for d in me.uv_layers[0].data]
        self.tree = BVHTree.FromPolygons(self.co, self.tris)
        img = next(n.image for n in me.materials[0].node_tree.nodes if n.type == "TEX_IMAGE")
        w, h = img.size
        px = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)[:, :, :3].astype(float)
        self.px = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)

    def at(self, hit):
        """Normale interpolata e colore nel punto colpito."""
        p, _, i, _ = hit
        a, b, c = (self.co[k] for k in self.tris[i][:3])
        n = (b - a).cross(c - a)
        d = n.length_squared or 1e-12
        w = [(b - p).cross(c - p).dot(n) / d, (c - p).cross(a - p).dot(n) / d]
        w.append(1 - w[0] - w[1])
        L = self.loops[i]
        nn = sum((self.nor[k] * t for k, t in zip(L, w)), Vector()).normalized()
        u, v = (sum(self.uv[k][j] * t for k, t in zip(L, w)) for j in (0, 1))
        H, W = self.px.shape[:2]
        x, y = u * W - 0.5, v * H - 0.5
        x0, y0 = int(math.floor(x)), int(math.floor(y))
        fx, fy = x - x0, y - y0
        g = lambda i, j: self.px[min(H - 1, max(0, j)), min(W - 1, max(0, i))]
        c = (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy
        return p, nn, tuple(c)

    def front(self, x, y):
        hit = self.tree.ray_cast(P(x, y, 3), Vector((0, 1, 0)))
        return self.at(hit if hit[0] else self.tree.find_nearest(P(x, y, 0.1)))

    def near(self, p):
        return self.at(self.tree.find_nearest(p))

    def around(self, s, y, lift=0.0, z0=0.0):
        """Come una carta avvolta al viso: s = arco (unità della testa) dal centro, y = altezza."""
        a = s / 0.34
        o = P(math.sin(a) * 2, y, z0 + math.cos(a) * 2)
        p, n, c = self.at(self.tree.ray_cast(o, (P(0, y, z0) - o).normalized()))
        return p + n * lift, n, c

    def field(self, mask, box=(-0.36, 0.36, -0.52, 0.22), step=0.008, smooth=22):
        """Altezza z e colore su una griglia, ricuciti (Laplace) dove mask(x, y) è vero."""
        f = Field()
        f.x0, f.y0, f.h = box[0], box[2], step
        nx, ny = int((box[1] - box[0]) / step) + 1, int((box[3] - box[2]) / step) + 1
        Z, C, M = np.zeros((ny, nx)), np.zeros((ny, nx, 3)), np.zeros((ny, nx), bool)
        for j in range(ny):
            for i in range(nx):
                x, y = box[0] + i * step, box[2] + j * step
                p, _, c = self.front(x, y)
                Z[j, i], C[j, i], M[j, i] = -p.y, c, mask(x, y)
        raw = Z.copy()
        blur = lambda A: (np.roll(A, 1, 0) + np.roll(A, -1, 0) + np.roll(A, 1, 1) + np.roll(A, -1, 1)) / 4
        Z[M], C[M] = Z[~M].mean(), np.median(C[~M], axis=0)
        for _ in range(900):
            Z[M] = blur(Z)[M]
            C[M] = blur(C)[M]
        # Mai sotto la testa vera: involucro superiore, ammorbidito.
        fat = M | (blur(M.astype(float)) > 0)
        for _ in range(smooth):
            Z = np.where(fat, blur(np.maximum(Z, raw + 0.002)), Z)
        f.Z, f.C = np.where(fat, np.maximum(Z, raw + 0.001), Z), C
        return f


class Field:
    def get(self, A, x, y):
        u, v = (x - self.x0) / self.h, (y - self.y0) / self.h
        i, j = min(A.shape[1] - 2, max(0, int(u))), min(A.shape[0] - 2, max(0, int(v)))
        a, b = min(1, max(0, u - i)), min(1, max(0, v - j))
        return (A[j, i] * (1 - a) + A[j, i + 1] * a) * (1 - b) + (A[j + 1, i] * (1 - a) + A[j + 1, i + 1] * a) * b

    def z(self, x, y):
        return float(self.get(self.Z, x, y))

    def colour(self, x, y):
        return tuple(self.get(self.C, x, y))

    def point(self, x, y, lift=0.0):
        d = 0.014
        gx, gy = (self.z(x + d, y) - self.z(x - d, y)) / (2 * d), (self.z(x, y + d) - self.z(x, y - d)) / (2 * d)
        n = P(-gx, -gy, 1).normalized()
        return P(x, y, self.z(x, y)) + n * lift


def skin_mat():
    return material("pelle", 1.0)


def outward(o, ref=None):
    """Superfici aperte: normali verso chi guarda (recalc da solo può sbagliare verso)."""
    me = o.data
    s = sum((p.normal.dot(ref(p.center) if ref else Vector((0, -1, 0))) * p.area for p in me.polygons), 0.0)
    if s < 0:
        me.flip_normals()
    return o


def sharp(o, deg=38):
    o.data.set_sharp_from_angle(angle=math.radians(deg))
    return o


def set_colors(o, cols):
    me = o.data
    at = me.color_attributes.get("Color") or me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for d, c in zip(at.data, cols):
        d.color = (*c, 1)
    me.color_attributes.active_color = at
    me.color_attributes.render_color_index = me.color_attributes.active_color_index
    return o


def blend_normals(o, normals, weight):
    """Sul bordo le normali sono quelle della testa: la luce non fa vedere la cucitura."""
    me = o.data
    out = [(v.normal * (1 - w) + n * w).normalized() for v, n, w in zip(me.vertices, normals, weight)]
    me.normals_split_custom_set_from_vertices(out)
    return o


# ---------------------------------------------------------------- bocche

SMILE = lambda x: -0.268 + 0.030 * (x / 0.14) ** 2


def mouth_mask(x, y):
    return abs(x) < 0.178 and SMILE(x) - 0.045 * (1 - (x / 0.185) ** 2) - 0.012 < y < SMILE(x) + 0.018 + 0.03 * smoothstep(0.08, 0.12, abs(x))


def poly(points, x):
    """y su una curva morbida per punti (x simmetrica in |x|)."""
    c = POLY.get(id(points))
    if c is None:
        c = POLY[id(points)] = catmull([Vector((*p, 0)) for p in points], 60)
    x = abs(x)
    for a, b in zip(c, c[1:]):
        if x <= b.x:
            return a.y + (b.y - a.y) * max(0, x - a.x) / max(1e-6, b.x - a.x)
    return c[-1].y


POLY = {}


def mouth(sk, f, w, up, lo, puff=0.020, lip=(0.012, 0.0165), bulge=(0.008, 0.011), reach=(0.208, -0.402), tone=0.55, crease=0.0):
    """
    Pelle nuova con l'apertura: `w` mezza larghezza, `up`/`lo` profili (x, y) del bordo di sopra e di sotto.
    Restituisce l'oggetto pelle_viso; il fondo scuro lo fa cavity().
    """
    N = 32
    lipc = srgb("#c8564f")
    contour, outer, side = [], [], []
    for k in range(2 * N):
        top = k < N
        a = math.pi * (k / N if top else (2 * N - k) / N)
        x = -math.cos(a) * w
        contour.append((x, poly(up if top else lo, x)))
        # Bordo esterno: ellisse, tenuta sotto il naso.
        ex = -math.cos(a) * reach[0]
        cy = -0.262
        ey = cy + math.sin(a) * (0.112 if top else reach[1] - cy)
        if top:
            roof = lerp_table([(0, -0.217), (0.05, -0.228), (0.078, -0.218), (0.125, -0.160), (0.17, -0.135)], abs(ex))
            ey = 0.5 * (ey + roof - math.sqrt((ey - roof) ** 2 + 0.012**2)) + 0.004 * math.sin(a)
        outer.append((ex, ey))
        side.append(math.sin(a) * (1 if top else -1))
    # Anelli: (tratto labbro 0..1, altezza labbro) poi pelle fino al bordo.
    prof = [(-0.55, -1.0), (-0.45, -0.35), (-0.15, 0.35), (0.10, 0.80), (0.38, 1.0), (0.68, 0.80), (0.92, 0.38), (1.15, 0.10)]
    outs = (0.12, 0.28, 0.46, 0.66, 0.82, 0.93, 1.0)
    rows, cols, nors, wei = [], [], [], []
    for q in range(len(prof) + len(outs)):
        row = []
        for (cx, cy), (ox, oy), s in zip(contour, outer, side):
            open_ = abs(s)
            t = min(1, open_ ** 0.8 + 0.22)
            lw, lh = (lip[0], bulge[0]) if s >= 0 else (lip[1], bulge[1])
            lw, lh = lw * t, lh * min(1, open_ + 0.05)
            dx, dy = ox - cx, oy - cy
            D = math.hypot(dx, dy)
            if q < len(prof):
                e, h = prof[q]
                d = e * lw if e > 0 else e * min(lw, 0.012) * open_
                k = min(1, max(0, d) / D)
            else:
                e, h = 2, 0
                k0 = 1.15 * lw / D
                k = k0 + (1 - k0) * outs[q - len(prof)]
                d = k * D
            x, y = cx + dx * d / D, cy + dy * d / D
            rise = puff * (1 - smoothstep(0.0, 1.0, k)) * (0.6 + 0.4 * open_) * smoothstep(-0.015, 0.060, D)
            lift = rise + 0.0045 * smoothstep(1.0, 0.88, k) + lh * max(0, h)
            if h < 0:
                lift = rise + 0.0035 + h * (rise + 0.001) * smoothstep(0.02, 0.3, open_)
            if k >= 0.999:
                lift = -0.0008
            base = f.colour(x, y)
            # Colore: labbra che sfumano nella pelle, più scure verso l'interno.
            m = tone * (smoothstep(1.28, 0.70, e) if s > 0 else smoothstep(1.25, 0.55, e)) * smoothstep(0.0, 0.45, open_)
            c = mix(base, lipc, m)
            if e < 0.2:
                c = mix(c, srgb("#5a1716"), smoothstep(0.25, -0.35, e) * 0.85 * smoothstep(0.05, 0.4, open_))
            if crease and k > 0.0:
                g = crease * math.exp(-(((math.hypot((x) * 0.6, y - (cy - 0.055)) - 0.0) / 0.022) ** 2)) * (s < 0)
                c = mix(c, srgb("#b85f55"), g)
            row.append(f.point(x, y, lift))
            cols.append(c)
            p, n, hc = sk.near(row[-1])
            ed = smoothstep(0.62, 0.98, k)
            cols[-1] = mix(c, hc if not mouth_mask(x, y) else c, ed)
            nors.append(n)
            wei.append(ed)
        rows.append(row)
    # Angoli della bocca: si distende la pelle, niente grinze.
    M = 2 * N
    for _ in range(5):
        new = [r[:] for r in rows]
        for q in range(3, len(rows) - 1):
            for j in range(M):
                g = 0.7 * smoothstep(0.5, 0.05, abs(side[j]))
                if g:
                    avg = (rows[q][j - 1] + rows[q][(j + 1) % M] + rows[q - 1][j] + rows[q + 1][j]) / 4
                    new[q][j] = rows[q][j].lerp(avg, g)
        rows = new
    o = add("pelle_viso", grid(rows, close_u=True), skin_mat())
    outward(o)
    set_colors(o, cols)
    blend_normals(o, nors, wei)
    KEEP[o.name] = [0.35 + 0.65 * v for v in wei]
    return o


def cavity(f, w, up, lo, dark="#1d0405", warm="#5e1210", lift=0.0035):
    """Fondo della bocca, appena sopra la testa: scuro in alto, più caldo in basso."""
    rows, cols = [], []
    for i in range(25):
        x = -math.cos(math.pi * i / 24) * (w + 0.002)
        a, b = poly(up, x) + 0.004, poly(lo, x) - 0.004
        row = []
        for j in range(6):
            t = j / 5
            y = a + (b - a) * t
            row.append(f.point(x, y, lift))
            cols.append(mix(srgb(dark), srgb(warm), smoothstep(0.55, 1.0, t) * smoothstep(1.0, 0.4, abs(x) / w)))
        rows.append(row)
    o = add("cavo", grid(rows), material("cavo", 0.95))
    set_colors(outward(o), cols)
    KEEP[o.name] = [0.6] * len(cols)
    return o


def teeth(f, w, up, h, n=8, lift=0.010, col=("#e9dfe6", "#fffdfb"), over=0.006, name="denti", U=64):
    """Arcata: fascia bombata con i solchi tra i denti e il bordo smerlato. `h(x)` = quanto scende. n=0: gengiva liscia."""
    prof = [(0.0, 0.0), (0.0, 0.85), (0.25, 1.0), (0.55, 1.0), (0.80, 0.86), (0.94, 0.58), (1.0, 0.18), (0.985, -0.5)]
    rows, cols = [], []
    for i in range(U + 1):
        s = -1 + 2 * i / U
        x = s * w
        # Denti più stretti verso i lati.
        g = 0.0
        if n:
            q = math.asin(max(-1, min(1, s * 0.94))) / math.asin(0.94) * n / 2
            g = math.exp(-(((q - round(q)) / 0.11) ** 2)) if abs(s) < 0.985 else 0
        end = math.sqrt(max(0, 1 - abs(s) ** (6 if n else 3.5)))
        row = []
        for t, k in prof:
            y = poly(up, x) + over - (h(x) + over) * t * (0.25 + 0.75 * end) * (1 - 0.13 * g * smoothstep(0.4, 1, t))
            row.append(f.point(x, y, 0.002 + lift * k * end - 0.0035 * g * (k > 0)))
            c = mix(srgb(col[0]), srgb(col[1]), smoothstep(0.1, 0.6, t))
            cols.append(mix(c, srgb("#a58089"), 0.55 * g))
        rows.append(row)
    o = add(name, grid(rows), material("smalto_denti", 0.28))
    set_colors(outward(o), cols)
    KEEP[o.name] = [0.45] * len(cols)
    return o


def tongue(f, cy, rx, ry, lift=0.013, col="#c9474a"):
    rows, cols = [], []
    for i in range(9):
        r = i / 8
        row = []
        for j in range(28):
            a = 2 * math.pi * j / 28
            x, y = math.cos(a) * rx * r, cy + math.sin(a) * ry * r * (1 - 0.12 * math.exp(-((math.cos(a) / 0.25) ** 2)) * (math.sin(a) > 0))
            dome = math.sqrt(max(0, 1 - r**2.6))
            groove = math.exp(-((x / 0.009) ** 2)) * 0.0035 * smoothstep(1, 0.5, r)
            row.append(f.point(x, y, 0.0025 + lift * dome - groove))
            cols.append(mix(srgb(col), srgb("#7c1c20"), 0.6 * smoothstep(0.55, 1, r) + 0.25 * groove / 0.0035))
        rows.append(row)
    o = add("lingua", grid(rows, close_u=True), material("lingua", 0.45))
    bpy_clean(o)
    outward(o)
    paint(o, lambda c, n: (0, 0, 0))
    # I colori seguono la posizione (il centro è stato saldato).
    def shade(c, n):
        r = math.hypot(c.x / rx, (c.y - cy) / ry)
        return mix(srgb(col), srgb("#7c1c20"), 0.65 * smoothstep(0.6, 1.02, r) + 0.3 * math.exp(-((c.x / 0.007) ** 2)) * smoothstep(1, 0.5, r))
    paint(o, shade)
    KEEP[o.name] = [0.4] * len(o.data.vertices)
    return o


def bpy_clean(o, dist=1e-4):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bm.to_mesh(o.data)
    bm.free()


# ---------------------------------------------------------------- sopracciglia

def brow_mask(x, y):
    x = abs(x)
    return 0.032 < x < 0.272 and lerp_table([(0.03, 0.054), (0.16, 0.058), (0.25, 0.044), (0.272, 0.05)], x) < y < 0.128


def tip(x, y):
    """La punta delle sopracciglia dipinte sporge dalla testa: lì si sta un filo più alti."""
    return 0.007 * math.exp(-(((x - 0.25) / 0.02) ** 2) - ((y - 0.063) / 0.018) ** 2)


def brows(sk, f, path, width):
    """Copre le sopracciglia dipinte con la pelle e ne modella due nuove: `path` (x, y) dall'interno alla punta."""
    skin_bms, cols, nors, wei = [], [], [], []
    for s in (-1, 1):
        rows = []
        for r in (0.0, 0.3, 0.55, 0.76, 0.9, 1.0):
            row = []
            for j in range(32):
                a = 2 * math.pi * j / 32
                ca, sa = math.cos(a), math.sin(a)
                x = 0.152 + math.copysign(abs(ca) ** 0.7, ca) * 0.132 * max(r, 1e-3)
                y0 = lerp_table([(0.02, 0.090), (0.16, 0.094), (0.28, 0.082)], x)
                y = y0 + math.copysign(abs(sa) ** 0.8, sa) * (0.050 if sa > 0 else 0.042) * max(r, 1e-3)
                ed = smoothstep(0.024, 0.0, (1 - r) * math.hypot(ca * 0.132, sa * 0.048))
                p = f.point(s * x, y, 0.0028 * (1 - ed) - 0.0004 * ed + tip(x, y))
                _, n, hc = sk.near(p)
                c = f.colour(s * x, y)
                cols.append(mix(c, hc if not brow_mask(x, y) else c, ed))
                nors.append(n)
                wei.append(ed)
                row.append(p)
            rows.append(row)
        skin_bms.append(grid(rows, close_u=True))
    o = add("pelle_viso", merge(*skin_bms), skin_mat())
    outward(o)
    set_colors(o, cols)
    blend_normals(o, nors, wei)
    KEEP[o.name] = [1.0] * len(cols)

    dark, light = srgb("#38211b"), srgb("#6b4a3c")
    hair, tones = [], []
    c = catmull([Vector((*p, 0)) for p in path], 28)
    for s in (-1, 1):
        rows = []
        for i, p in enumerate(c):
            t = i / 28
            d = (c[min(28, i + 1)] - c[max(0, i - 1)]).normalized()
            nrm = Vector((-d.y, d.x, 0))
            W = width(t)
            row = []
            for j in range(9):
                v = -1 + 2 * j / 8
                # Peli in diagonale, verso la punta; attaccatura interna tagliata di sbieco.
                q = p + nrm * v * W + d * (0.006 * v * (1 - t))
                hairs = 0.6 * math.sin(v * 8.5 + t * 13) + 0.6 * noise.noise(Vector((v * 4 + t * 5, t * 3, s)))
                k = math.sqrt(max(0, 1 - abs(v) ** 2.4)) * smoothstep(-0.02, 0.05, t) ** 0.5 * smoothstep(1.02, 0.86, t) ** 0.5
                row.append(f.point(s * q.x, q.y, 0.0012 + tip(q.x, q.y) + 0.0125 * k + 0.0018 * hairs * k))
                tones.append(mix(dark, light, max(0, min(1, 0.38 + 0.34 * hairs + 0.16 * v))))
            rows.append(row)
        hair.append(grid(rows))
    b = add("sopracciglia", merge(*hair), material("pelo", 0.72))
    outward(b)
    set_colors(b, tones)
    return [o, b]


# ---------------------------------------------------------------- espressioni

def mouth_sdentato(skin):
    """Risata a bocca spalancata: gengiva liscia sopra (niente denti), gola scura, lingua."""
    sk = Skin()
    f = sk.field(mouth_mask)
    w = 0.148
    up = [(0, -0.257), (0.06, -0.254), (0.11, -0.245), (w, -0.228)]
    lo = [(0, -0.356), (0.05, -0.353), (0.088, -0.338), (0.120, -0.290), (w, -0.228)]
    gum = teeth(f, 0.128, up, lambda x: 0.030 * (1 - (x / 0.15) ** 2 * 0.35), 0, 0.011, ("#b85c70", "#f0b4c1"), name="gengiva")
    return [mouth(sk, f, w, up, lo, reach=(0.21, -0.425)), cavity(f, w, up, lo), gum, tongue(f, -0.352, 0.078, 0.047)]


def mouth_sorrisone(skin):
    """Sorriso aperto: arcata di denti, buio sotto e un filo di lingua."""
    sk = Skin()
    f = sk.field(mouth_mask)
    w = 0.145
    up = [(0, -0.260), (0.06, -0.256), (0.11, -0.246), (w, -0.226)]
    lo = [(0, -0.322), (0.05, -0.316), (0.095, -0.290), (0.125, -0.258), (w, -0.226)]
    t = teeth(f, 0.128, up, lambda x: 0.031 * (1 - (x / 0.15) ** 2 * 0.55), 8)
    return [mouth(sk, f, w, up, lo, reach=(0.21, -0.41)), cavity(f, w, up, lo), t, tongue(f, -0.326, 0.060, 0.024, 0.009, "#a83234")]


def mouth_vampiro(skin):
    """Ghigno con due canini lunghi, denti piccoli in mezzo e sopracciglia un po' cattive."""
    sk = Skin()
    f = sk.field(lambda x, y: mouth_mask(x, y) or brow_mask(x, y))
    w = 0.142
    up = [(0, -0.260), (0.06, -0.257), (0.11, -0.247), (w, -0.229)]
    lo = [(0, -0.302), (0.05, -0.301), (0.088, -0.294), (0.118, -0.264), (w, -0.229)]
    t = teeth(f, 0.122, up, lambda x: 0.017 * (1 - (x / 0.15) ** 2 * 0.4), 8, 0.009, U=40)
    fangs = []
    for s in (-1, 1):
        a = Vector((s * 0.082, -0.250, 0))
        rows = []
        for i in range(10):
            u = i / 9
            r = 0.0155 * (1 - u**1.7) ** 0.8 + 0.0004
            x, y = a.x - s * 0.004 * u * u, a.y - 0.060 * u
            c = f.point(x, y, 0.003 + 0.031 * smoothstep(-0.1, 0.62, u))
            rows.append([c + Vector((math.cos(k), -math.sin(k) * 0.85, 0)) * r for k in (2 * math.pi * j / 12 for j in range(12))])
        fangs.append(cap(grid(rows, close_u=True), m=12))
    fo = paint(add("canini", merge(*fangs), material("smalto_denti", 0.28)), lambda c, n: mix(srgb("#fffdfb"), srgb("#d8c3cc"), smoothstep(-0.275, -0.250, c.y)))
    b = brows(sk, f, [(0.046, 0.066), (0.10, 0.084), (0.17, 0.096), (0.222, 0.084), (0.262, 0.050)], lambda t: lerp_table([(0, 0.0165), (0.35, 0.0185), (0.7, 0.014), (1, 0.0015)], t))
    return join_skin(mouth(sk, f, w, up, lo, lip=(0.012, 0.019)), b) + [cavity(f, w, up, lo), t, fo, tongue(f, -0.306, 0.062, 0.018, 0.007, "#a02c30")]


def mouth_broncio(skin):
    """Bocca chiusa all'ingiù, imbronciata, e sopracciglia abbassate verso il naso."""
    sk = Skin()
    f = sk.field(lambda x, y: mouth_mask(x, y) or brow_mask(x, y))
    w = 0.112
    up = [(0, -0.2585), (0.035, -0.2600), (0.075, -0.2770), (w, -0.3080)]
    lo = [(0, -0.2640), (0.035, -0.2655), (0.075, -0.2815), (w, -0.3080)]
    b = brows(sk, f, [(0.040, 0.052), (0.09, 0.077), (0.16, 0.105), (0.215, 0.102), (0.264, 0.056)], lambda t: lerp_table([(0, 0.0175), (0.35, 0.0195), (0.7, 0.0155), (1, 0.0015)], t))
    m = mouth(sk, f, w, up, lo, puff=0.014, lip=(0.013, 0.017), bulge=(0.008, 0.012), tone=0.6, reach=(0.212, -0.405))
    return join_skin(m, b) + [cavity(f, w, up, lo, "#3a0d0d", "#3a0d0d")]


def join_skin(m, b):
    """Una sola pelle_viso (bocca + fronte): normali e KEEP restano per vertice."""
    keep = KEEP[m.name] + KEEP[b[0].name]
    for x in bpy.context.selected_objects:
        x.select_set(False)
    m.select_set(True)
    b[0].select_set(True)
    bpy.context.view_layer.objects.active = m
    bpy.ops.object.join()
    KEEP[m.name] = keep
    return [m, b[1]]


def mouth_moneta(skin):
    """Moneta d'oro stretta tra le labbra, inclinata verso chi guarda: bordo, perline e un profilo in rilievo."""
    sk = Skin()
    f = sk.field(mouth_mask)
    w = 0.142
    up = [(0, -0.256), (0.05, -0.255), (0.10, -0.247), (w, -0.228)]
    lo = [(0, -0.282), (0.05, -0.279), (0.09, -0.266), (0.12, -0.248), (w, -0.228)]
    r, tilt = 0.076, math.radians(47)
    gold = material("oro", 0.32, 0.35)
    ex, ed = Vector((1, 0, 0)), P(0, math.sin(tilt), -math.cos(tilt))  # ed: verso dentro la bocca
    en = ex.cross(ed)
    m = Matrix((ex, ed, en)).transposed().to_4x4()
    m.translation = P(0, -0.303, 0.424)
    prof = [(0.001, -0.007), (r - 0.003, -0.007), (r, -0.0045), (r, 0.0045), (r - 0.003, 0.007), (r - 0.0075, 0.007), (r - 0.010, 0.0035), (0.001, 0.0035)]
    rows = [[Vector((math.cos(a) * q, math.sin(a) * q, h)) for a in (2 * math.pi * j / 56 for j in range(56))] for q, h in prof]
    # Zigrinatura del bordo.
    disc = grid(rows, close_u=True)
    parts = [disc]
    for j in range(28):
        a = 2 * math.pi * j / 28
        d = lathe([(0.0026, 0), (0.0020, 0.0022), (0.0, 0.0030)], (0, 0, 0), (0, 0, 1), 6)
        bmesh.ops.transform(d, matrix=Matrix.Rotation(math.pi / 2, 4, "X"), verts=d.verts)
        k = max(v.co.z for v in d.verts)
        if k < 0.001:
            bmesh.ops.transform(d, matrix=Matrix.Rotation(math.pi, 4, "X"), verts=d.verts)
        bmesh.ops.transform(d, matrix=Matrix.Translation((math.cos(a) * (r - 0.016), math.sin(a) * (r - 0.016), 0.0034)), verts=d.verts)
        parts.append(d)
    # Corona a cinque punte in rilievo, con la fascia.
    crown = [(-0.026, -0.020), (0.026, -0.020), (0.034, 0.018), (0.0175, 0.003), (0.0, 0.029), (-0.0175, 0.003), (-0.034, 0.018)]
    base = [(-0.026, -0.033), (0.026, -0.033), (0.026, -0.0245), (-0.026, -0.0245)]
    b = bmesh.new()
    for shape in (crown, base):
        face = b.faces.new([b.verts.new((x, y, 0.003)) for x, y in shape])
        top = [v for v in bmesh.ops.extrude_face_region(b, geom=[face])["geom"] if isinstance(v, bmesh.types.BMVert)]
        mid = sum((v.co for v in top), Vector()) / len(top)
        for v in top:
            v.co += Vector((0, 0, 0.0042)) + (mid - v.co) * 0.10
    for x, y in ((0.034, 0.020), (0.0, 0.031), (-0.034, 0.020)):
        ball = bmesh.new()
        bmesh.ops.create_uvsphere(ball, u_segments=10, v_segments=6, radius=0.0048)
        bmesh.ops.transform(ball, matrix=Matrix.Translation((x, y, 0.0045)), verts=ball.verts)
        parts.append(ball)
    parts.append(b)
    coin = merge(*parts)
    bmesh.ops.transform(coin, matrix=m, verts=coin.verts)
    hi, lo_c, inv = srgb("#f7c948"), srgb("#a86a14"), m.inverted()

    def shade(c, n):
        q = inv @ P(*c)
        rr = math.hypot(q.x, q.y)
        k = 0.55 * smoothstep(0.0036, 0.007, q.z) + 0.35 * smoothstep(r - 0.009, r - 0.004, rr)
        return mix(mix(lo_c, hi, 0.42), hi, min(1, k))
    c = sharp(paint(add("moneta", coin, gold), shade), 35)
    return [mouth(sk, f, w, up, lo, puff=0.016, lip=(0.012, 0.018)), cavity(f, w, up, lo), c]


# ---------------------------------------------------------------- oggetti in bocca

def remesh(o, voxel, tris, smooth=6, factor=0.5):
    """Fonde i volumi che si toccano in un solo solido con i raccordi morbidi."""
    apply(o, ("REMESH", {"mode": "VOXEL", "voxel_size": voxel}), ("SMOOTH", {"iterations": smooth, "factor": factor}))
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris:
        apply(o, ("DECIMATE", {"ratio": tris / n}))
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def mouth_pipa(skin):
    """Pipa curva: bocchino nero, ghiera, cannello e fornello di radica fusi insieme, tabacco dentro."""
    a, _ = skin(0.085, -0.256)
    a = Vector((a.x, a.y + 0.03, a.z))
    j = P(0.232, -0.372, 0.560)
    stem = [a, a + P(0.022, 0.002, 0.045), P(0.142, -0.266, 0.440), P(0.190, -0.312, 0.510), j]
    st = tube(stem, lambda t: lerp_table([(0, 0.0135), (0.10, 0.0150), (0.16, 0.0125), (0.5, 0.0165), (1, 0.0225)], t), n=30, sides=16)
    ebony = material("ebanite", 0.25)
    out = [paint(add("bocchino", st, ebony), "#201c1f")]
    d = (j - stem[-2]).normalized()
    ax, at = (d.x, d.z, -d.y), (j.x, j.z, -j.y)
    out.append(paint(add("ghiera", lathe([(0.018, -0.008), (0.0245, -0.007), (0.0258, -0.004), (0.0258, 0.004), (0.0245, 0.007), (0.018, 0.008)], at, ax, 24), material("oro", 0.35, 0.5)), "#c9a35a"))
    # Fornello: fuori, bordo tondo, dentro fino al tabacco; il cannello entra dal basso.
    c, tilt = Vector((0.350, -0.487, 0.625)), (0.05, 1, 0.03)
    up = P(*tilt).normalized()
    bowl = lathe([(0.0, 0.0), (0.024, 0.003), (0.046, 0.016), (0.060, 0.040), (0.066, 0.070), (0.0655, 0.100), (0.0605, 0.135), (0.056, 0.160), (0.053, 0.172), (0.048, 0.176), (0.042, 0.173), (0.039, 0.160), (0.038, 0.128), (0.0, 0.126)], tuple(c), tilt, 40)
    base = P(*c) + up * 0.045
    shank = tube([j - d * 0.002, j + d * 0.035, base + P(-0.035, -0.012, -0.022), base], lambda t: lerp_table([(0, 0.0235), (0.5, 0.030), (1, 0.040)], t), n=16, sides=20)
    wood = remesh(add("radica", merge(bowl, shank), material("radica", 0.33)), 0.0042, 3000, 5)
    lo, hi = srgb("#4a1c0e"), srgb("#9c4c26")

    def grain(p, n):
        q = P(*p) - P(*c)
        v = noise.noise(Vector((q.x * 14, q.y * 14, q.z * 5)))
        k = 0.5 + 0.5 * math.sin(q.x * 150 + q.y * 90 + v * 7)
        return mix(lo, hi, 0.48 + 0.15 * k + 0.35 * v)
    out.append(paint(wood, grain))
    k = P(*c) + up * 0.137
    tob = lathe([(0.041, -0.006), (0.038, 0.002), (0.028, 0.006), (0.014, 0.009), (0.0, 0.009)], (k.x, k.z, -k.y), tilt, 24)
    for v in tob.verts:
        v.co += noise.noise_vector(v.co * 90) * 0.003
    out.append(paint(add("tabacco", tob, material("cenere", 0.95)), lambda p, n: mix(srgb("#1f1512"), srgb("#5b3a22"), 0.5 + 0.5 * noise.noise(p * 130))))
    return out


def squircle(prof, at, frame, sides=32, power=5.0, flat=1.0):
    """Barra a sezione quadrata con gli spigoli tondi: (mezza misura, distanza) lungo frame[2]."""
    x, y, z = frame
    rows = []
    for r, t in prof:
        row = []
        for j in range(sides):
            a = 2 * math.pi * (j + 0.5) / sides
            ca, sa = math.cos(a), math.sin(a)
            k = (abs(ca) ** power + abs(sa) ** power) ** (-1 / power)
            row.append(at + z * t + (x * ca * k + y * sa * k * flat) * max(r, 1e-4))
        rows.append(row)
    return cap(grid(rows, close_u=True), m=sides)


def mouth_svapo(skin):
    """Sigaretta elettronica a batteria quadrata: bocchino nero, colletto, serbatoio, corpo grigio, tasto, presa USB."""
    a, _ = skin(0.072, -0.258)
    a = Vector((a.x, a.y + 0.03, a.z))
    b = P(0.335, -0.462, 0.640)
    u = (b - a).normalized()
    L = (b - a).length
    top = P(0.55, 0.55, 0.62)
    y = (top - u * top.dot(u)).normalized()
    x = y.cross(u)
    fr = (x, y, u)
    app = lambda v: (v.x, v.z, -v.y)
    metal, black = material("alluminio", 0.42, 0.35), material("gomma", 0.6)
    t0 = 0.150  # dove comincia il corpo
    tip = lathe([(0, 0), (0.017, 0.0), (0.0195, 0.004), (0.0175, 0.03), (0.0165, 0.052), (0.019, 0.066), (0.0195, 0.070)], app(a), app(u), 24)
    collar = squircle([(0.022, 0.066), (0.0265, 0.068), (0.0275, 0.072), (0.0275, 0.090), (0.0265, 0.094), (0.021, 0.096)], a, fr, 28, 3.2)
    neck = lathe([(0.015, 0.094), (0.0185, 0.096), (0.0185, 0.110), (0.0155, 0.113), (0.0155, 0.116)], app(a), app(u), 24)
    out = [sharp(paint(add("bocchino", merge(tip, collar, neck), black), "#2a2428"))]
    tank = lathe([(0.0145, 0.112), (0.0150, 0.114), (0.0150, 0.146), (0.0145, 0.152)], app(a), app(u), 24)
    out.append(paint(add("serbatoio", tank, material("acciaio", 0.25, 0.4)), "#c9b3b4"))
    R = 0.0335
    ring = squircle([(R * 0.8, t0 - 0.004), (R - 0.003, t0 - 0.004), (R, t0), (R, t0 + 0.010), (R - 0.0025, t0 + 0.0115), (R - 0.0025, t0 + 0.0145), (R, t0 + 0.016), (R, t0 + 0.024), (R - 0.002, t0 + 0.026)], a, fr, 36)
    out.append(sharp(paint(add("testa_corpo", ring, metal), lambda c, n: srgb("#d9d4da") if abs((P(*c) - a).dot(u) - t0 - 0.013) < 0.0017 else srgb("#4d484f"))))
    body = squircle([(R - 0.002, t0 + 0.0255), (R, t0 + 0.028), (R, L * 0.6), (R, L * 0.8), (R, L - 0.004), (R - 0.0035, L), (R - 0.008, L), (R - 0.0095, L - 0.005), (0.001, L - 0.005)], a, fr, 36)
    def g(c, n):
        q = P(*c) - a
        t, m = q.dot(u), (abs(q.dot(x)) ** 5 + abs(q.dot(y)) ** 5) ** 0.2
        return srgb("#33213a") if t > L - 0.006 and m < R - 0.009 else srgb("#3d3940") if t > L - 0.001 else mix(srgb("#4c484f"), srgb("#76727a"), 0.5 + 0.5 * n.dot(y))
    out.append(sharp(paint(add("corpo", body, metal), g)))
    # Tasto con la sua ghiera, forellino laterale, presa.
    k = a + u * (t0 + 0.062) + y * (R - 0.0005)
    out.append(sharp(paint(add("tasto", lathe([(0.0125, -0.002), (0.0125, 0.0014), (0.0112, 0.0022), (0.0104, 0.0004), (0.0098, 0.0004), (0.0092, 0.0036), (0.006, 0.0046), (0, 0.0048)], app(k), app(y), 28), metal), "#3f3b42")))
    side = -x if x.y > 0 else x
    side = min((x, -x), key=lambda v: v.y)
    k2 = a + u * (t0 + 0.038) + side * (R - 0.0005)
    hole = lathe([(0.0055, -0.001), (0.0055, 0.0012), (0.0042, 0.0014), (0.0036, 0.0002), (0, 0.0002)], app(k2), app(side), 16)
    e = a + u * (L - 0.005)
    usb = squircle([(0.0115, 0.0), (0.0115, 0.0022), (0.0100, 0.0026), (0.0095, 0.0006), (0.0002, 0.0006)], e, fr, 24, 4, 0.36)
    pin = squircle([(0.0072, 0.0004), (0.0072, 0.0020), (0.0066, 0.0024)], e, fr, 16, 5, 0.16)
    out.append(sharp(paint(add("presa", merge(hole, usb), black), "#171318")))
    out.append(paint(add("contatti", pin, metal), "#d8d2da"))
    return out


def mouth_panna(skin):
    """Panna colata dall'angolo della bocca: un solo volume lucido con le gocce che scendono."""
    q = lambda x, y, l: skin(x, y)[0] + skin(x, y)[1] * l
    T = lambda pts, r, l: tube([q(x, y, l * k) for x, y, k in pts], r, n=26, sides=16, flat=0.72, normal=skin(pts[1][0], pts[1][1])[1])
    tab = lambda *t: (lambda u: lerp_table(list(t), u))
    parts = [
        T([(-0.014, -0.268, 0.6), (0.035, -0.270, 1), (0.085, -0.266, 1), (0.122, -0.250, 1), (0.152, -0.222, 0.8)], tab((0, 0.011), (0.2, 0.019), (0.55, 0.026), (0.8, 0.023), (1, 0.015)), 0.008),
        # Velo tra le colate: riempie sotto il labbro.
        T([(0.030, -0.282, 1), (0.066, -0.298, 1), (0.100, -0.294, 1), (0.126, -0.268, 1)], tab((0, 0.017), (0.5, 0.023), (1, 0.017)), 0.006),
        # Colata sinistra, corta, con la goccia grossa.
        T([(0.040, -0.285, 1), (0.046, -0.312, 1), (0.050, -0.336, 1), (0.051, -0.354, 1)], tab((0, 0.021), (0.45, 0.015), (0.85, 0.0185), (1, 0.014)), 0.007),
        T([(0.070, -0.300, 1), (0.074, -0.322, 1), (0.075, -0.334, 1)], tab((0, 0.018), (1, 0.0105)), 0.006),
        # Colata destra, lunga: collo sottile e goccia.
        T([(0.114, -0.272, 1), (0.113, -0.300, 1), (0.110, -0.330, 1), (0.107, -0.362, 1), (0.105, -0.392, 1), (0.105, -0.408, 0.9)], tab((0, 0.023), (0.28, 0.0145), (0.5, 0.0100), (0.70, 0.0140), (0.86, 0.0205), (1, 0.015)), 0.0075),
    ]
    o = remesh(add("panna", merge(*parts), material("panna", 0.22)), 0.0036, 1e9, 7, 0.55)
    # Via la parte dentro la testa: non si vede.
    bm = bmesh.new()
    bm.from_mesh(o.data)
    def depth(v):
        h = skin.tree.find_nearest(v.co)
        return (v.co - h[0]).dot(h[1]) + 0.004
    cut_field(bm, depth)
    bm.to_mesh(o.data)
    bm.free()
    n = len(o.data.polygons)
    if n > 4200:
        apply(o, ("DECIMATE", {"ratio": 4200 / n}))
    for p in o.data.polygons:
        p.use_smooth = True
    return [paint(o, lambda c, n: mix(srgb("#dcc9cc"), srgb("#fffcf6"), smoothstep(-0.75, 0.25, n.z)))]


# ---------------------------------------------------------------- trucco

def paint_patch(sk, s0, y0, half, high, colors, seed, tilt=0.0, rag=0.022, name="trucco"):
    """Pennellata sulla guancia: pezzo di pelle ricoperto di colore, bordi sfrangiati nel verso delle setole."""
    nx, ny = 24, 54
    H = high + 0.02
    rows, info = [], []
    bm = bmesh.new()
    lay = {}
    vs = []
    for j in range(ny + 1):
        y = -H + 2 * H * j / ny
        row = []
        for i in range(nx + 1):
            u = -(half + rag) + 2 * (half + rag) * i / nx
            p, n, c = sk.around(s0 + u + tilt * y, y0 + y, 0.0)
            v = bm.verts.new(p)
            lay[v] = (u, y, n)
            row.append(v)
        vs.append(row)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new([vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]])
    nz = lambda a, b, c=0.0: noise.noise(Vector((a, b, seed * 7.3 + c)))

    def edge(u, y):
        # Setole orizzontali: ogni striscia finisce a una lunghezza diversa.
        jag = lambda k: rag * (1.5 * nz(y * 20, k) + 0.75 * nz(y * 75, k + 3) * (0.5 + 1.6 * abs(nz(y * 13, k + 9))) + 0.12 * nz(y * 210, k + 5)) - 0.30 * max(0, abs(y) - high * 0.72)
        dx = min(half + jag(1.7) - u, half + jag(8.1) + u)
        side = 2.2 if y > 0 else 12.2
        dy = high + 0.005 * nz(u * 90, side) + 0.013 * nz(u * 28, side + 2) - abs(y)
        return min(dx, dy)

    val = {v: edge(lay[v][0], lay[v][1]) for v in lay}
    # cut_field crea vertici nuovi: valore e normale si ricavano di nuovo dalla posizione.
    tree = {tuple(round(k, 6) for k in v.co): lay[v] for v in lay}
    cut_field(bm, lambda v: val[v])
    a, b = srgb(colors[0]), srgb(colors[1])
    cols, nors = [], []
    back = {}
    for v in bm.verts:
        d = tree.get(tuple(round(k, 6) for k in v.co))
        if d is None:
            _, n, _ = sk.near(v.co)
            # Sul taglio: colore sottile.
            u, y, e = None, None, 0.0
            ang = math.atan2(v.co.x, -v.co.y) * 0.34
            y = v.co.z - y0
            u = ang - s0 - tilt * y
        else:
            u, y, n = d
            e = edge(u, y)
        streak = 0.5 + 0.55 * nz(u * 14, y * 170) + 0.35 * nz(u * 30, y * 60, 2)
        k = smoothstep(0, 0.010, e)
        back[v] = v.co + n * (0.0022 + 0.0026 * k + 0.0011 * (streak - 0.5) * k)
        cols.append(mix(a, b, max(0, min(1, streak * (0.55 + 0.45 * k)))))
        nors.append(n)
    for v, p in back.items():
        v.co = p
    o = add(name, bm, material("trucco", 0.62))
    outward(o, lambda c: Vector((c.x, c.y, 0)).normalized())
    set_colors(o, cols)
    blend_normals(o, nors, [0.75] * len(nors))
    KEEP[o.name] = [0.8] * len(nors)
    return o


def stroke(sk, pts, w, n=18, lift=0.0058, z=1.0):
    """Tratto di pennello in rilievo sulla guancia: punti (s, y), punte tonde."""
    c = catmull([Vector((*p, 0)) for p in pts], n)
    rows = []
    L = sum((b - a).length for a, b in zip(c, c[1:]))
    acc = 0
    for i, p in enumerate(c):
        if i:
            acc += (p - c[i - 1]).length
        d = (c[min(n, i + 1)] - c[max(0, i - 1)]).normalized()
        m = Vector((-d.y, d.x, 0))
        e = min(acc, L - acc) / w
        k = math.sqrt(max(0.0, 1 - max(0, 1 - e) ** 2))
        ww = w * max(0.06, k) * (1 + 0.10 * math.sin(i * 1.7 + pts[0][0] * 90))
        rows.append([sk.around(p.x + m.x * v * ww, p.y + m.y * v * ww, lift * 0.45 if abs(v) == 1 else lift + 0.0009 * k * h)[0] for v, h in ((-1, 0), (-0.72, 0.7), (0, 1), (0.72, 0.7), (1, 0))])
    return grid(rows)


def facial_trucco_67(skin):
    """Pennellata blu con il 6 e rossa con il 7, sulle guance."""
    sk = Skin()
    out = [
        paint_patch(sk, -0.226, -0.156, 0.066, 0.094, ("#17349a", "#3f72e2"), 1, name="blu"),
        paint_patch(sk, 0.226, -0.156, 0.066, 0.094, ("#a01014", "#ee3b34"), 2, 0.12, name="rosso"),
    ]
    c = (-0.226, -0.160)
    six = [(0.022, 0.056), (-0.002, 0.050), (-0.020, 0.022), (-0.026, -0.012), (-0.018, -0.040), (0.004, -0.050), (0.023, -0.036), (0.022, -0.010), (0.004, 0.002), (-0.016, -0.008)]
    k = (0.226, -0.160)
    seven = [[(-0.028, 0.040), (-0.004, 0.046), (0.026, 0.052)], [(0.026, 0.052), (0.014, 0.012), (0.004, -0.024), (-0.004, -0.054)], [(-0.012, -0.004), (0.010, 0.002), (0.028, 0.006)]]
    at = lambda o, p: [(o[0] + x, o[1] + y) for x, y in p]
    ink = [stroke(sk, at(c, six), 0.0105, 40)] + [stroke(sk, at(k, p), 0.0105, 14, 0.0058 + 0.0005 * i) for i, p in enumerate(seven)]
    return out + [numbers(ink, "#f4f3f8", "#d5d6ea")]


def numbers(ink, light, dark, mat=("trucco", 0.62, 0.0)):
    o = add("scritte", merge(*ink), material(*mat))
    outward(o, lambda c: Vector((c.x, c.y, 0)).normalized())
    paint(o, lambda c, n: mix(srgb(dark), srgb(light), 0.55 + 0.6 * noise.noise(Vector((c.x * 40, c.y * 120, c.z * 40)))))
    KEEP[o.name] = [0.7] * len(o.data.vertices)
    return o


def facial_trucco_dvce(skin):
    """Due pennellate nere con DV e CE in oro."""
    sk = Skin()
    out = [
        paint_patch(sk, -0.222, -0.140, 0.074, 0.066, ("#080708", "#262226"), 3, name="nero_dx"),
        paint_patch(sk, 0.222, -0.140, 0.074, 0.066, ("#080708", "#262226"), 4, name="nero_sx"),
    ]
    w = 0.0086
    D = [[(-0.026, 0.036), (-0.027, 0.0), (-0.026, -0.036)], [(-0.032, 0.036), (-0.010, 0.032), (0.002, 0.010), (0.001, -0.012), (-0.010, -0.031), (-0.030, -0.036)]]
    V = [[(-0.020, 0.036), (-0.008, 0.0), (0.002, -0.036)], [(0.002, -0.036), (0.012, 0.004), (0.022, 0.040)]]
    C = [[(0.018, 0.026), (0.004, 0.037), (-0.014, 0.024), (-0.021, 0.0), (-0.014, -0.025), (0.004, -0.036), (0.019, -0.026)]]
    E = [[(-0.014, 0.036), (-0.015, 0.0), (-0.014, -0.036)], [(-0.015, 0.036), (0.002, 0.037), (0.017, 0.038)], [(-0.014, 0.001), (0.0, 0.002), (0.011, 0.002)], [(-0.014, -0.036), (0.002, -0.036), (0.018, -0.034)]]
    ink = []
    for letter, x in ((D, -0.243), (V, -0.196), (C, 0.196), (E, 0.246)):
        for i, p in enumerate(letter):
            ink.append(stroke(sk, [(x + a, -0.140 + b) for a, b in p], w, 22 if len(p) > 4 else 10, 0.0058 + 0.0004 * i))
    return out + [numbers(ink, "#f3cf6a", "#b9822a", ("oro_trucco", 0.4, 0.25))]


# ---------------------------------------------------------------- mascella

class Jaw:
    """Coordinate lungo la mandibola: g = gradi dal mento (0) alla cerniera (±86), w = verso l'alto, h = sporgenza."""

    HEIGHT = [(0, -0.418), (16, -0.412), (30, -0.385), (45, -0.332), (60, -0.262), (74, -0.182), (86, -0.105)]

    def __init__(self, sk):
        self.sk, self.c = sk, {}
        raw = []
        for g in range(-92, 93, 2):
            y = lerp_table(self.HEIGHT, abs(g), soft=False)
            p, n, _ = sk.around(math.radians(g) * 0.34, y)
            raw.append((p, n))
        for _ in range(4):
            raw = [raw[0]] + [((a[0] + b[0] * 2 + c[0]) / 4, (a[1] + b[1] * 2 + c[1]).normalized()) for a, b, c in zip(raw, raw[1:], raw[2:])] + [raw[-1]]
        self.raw = raw

    def frame(self, g):
        u = min(len(self.raw) - 1.001, max(0, (g + 92) / 2))
        i = int(u)
        t = u - i
        p = self.raw[i][0].lerp(self.raw[i + 1][0], t)
        n = self.raw[i][1].lerp(self.raw[i + 1][1], t).normalized()
        j, k = max(0, i - 1), min(len(self.raw) - 1, i + 2)
        d = (self.raw[k][0] - self.raw[j][0]).normalized()
        n = (n - d * n.dot(d)).normalized()
        up = d.cross(n)
        return p, n, (up if up.z > 0 else -up).normalized()

    def at(self, g, w, h):
        p, n, up = self.frame(g)
        q = p + up * w + n * 0.03
        hit = self.sk.tree.find_nearest(q)
        # Media tra pelle vera e piano della fascia: niente bozzi.
        m = (hit[1] * 0.5 + n * 0.5).normalized()
        return hit[0] + m * h


def plate(jaw, g0, g1, low, high, h, bevel=0.006, n=16, cols=6, slant=0.0, sink=-0.006):
    """Piastra curva sulla mandibola: bordi smussati e fianchi che entrano nella pelle. low/high: funzioni di g."""
    F = lambda f, g: f(g) if callable(f) else f
    rows = []
    # Righe lungo g, con lo smusso anche alle estremità.
    eg = math.degrees(bevel / 0.34)
    s = math.copysign(1, g1 - g0)
    gs = [(g0, None), (g0, 0), (g0 + s * eg, 1)] + [(g0 + (g1 - g0) * i / n, 1) for i in range(1, n)] + [(g1 - s * eg, 1), (g1, 0), (g1, None)]
    for g, k in gs:
        a, b = F(low, g), F(high, g)
        H = F(h, g)
        prof = [(a, sink), (a, H - bevel * 0.7), (a + bevel, H)] + [(a + bevel + (b - a - 2 * bevel) * i / cols, H + 0.002 * math.sin(math.pi * i / cols)) for i in range(1, cols)] + [(b - bevel, H), (b, H - bevel * 0.7), (b, sink)]
        row = []
        for w, q in prof:
            if k is None:
                q = sink
            elif k == 0:
                q = min(q, H - bevel * 0.7)
            row.append(jaw.at(g + slant * (w - a), w, q))
        rows.append(row)
    # Liscia nel verso della fascia: le piccole gobbe della pelle non devono segnare il metallo.
    for _ in range(14):
        for A, B in ((3, len(rows) - 3),):
            rows[A:B] = [[r[j].lerp((p[j] + q[j]) / 2, 0.5) for j in range(len(r))] for p, r, q in zip(rows[A - 1 :], rows[A:B], rows[A + 1 :])]
    return grid(rows)


def facial_mascella_cyborg(skin):
    """Mandibola di metallo: mentoniera con pannello, fasce doppie lungo la mascella, cerniere e aste alle tempie."""
    sk = Skin()
    jaw = Jaw(sk)
    steel, dark = material("acciaio", 0.38, 0.35), material("acciaio_scuro", 0.5, 0.3)

    def tone(a, b, viola=0.35):
        a, b, v = srgb(a), srgb(b), srgb("#6d5478")
        return lambda c, n: mix(mix(a, b, 0.5 + 0.5 * n.z), v, viola * smoothstep(0.05, 0.5, noise.noise(c * 7 + Vector((3, 1, 0)))))

    out_s, out_d, led, gap, rivets, panel = [], [], [], [], [], []
    for s in (-1, 1):
        # Fascia sotto (chiara) e piastra sopra (scura) che si allarga sulla guancia.
        out_s.append(plate(jaw, s * 13, s * 47, -0.052, lambda g: lerp_table([(13, 0.016), (30, 0.006), (47, 0.004)], abs(g)), 0.028, n=8, cols=2))
        out_s.append(plate(jaw, s * 48.5, s * 83, lambda g: lerp_table([(48, -0.050), (83, -0.034)], abs(g)), lambda g: lerp_table([(48, 0.004), (83, 0.012)], abs(g)), 0.028, n=8, cols=2))
        out_d.append(plate(jaw, s * 14, s * 85, 0.000, lambda g: lerp_table([(14, 0.040), (36, 0.034), (48, 0.040), (60, 0.088), (70, 0.100), (76, 0.086), (85, 0.045)], abs(g)), 0.0165, n=15, cols=3))
        led.append(plate(jaw, s * 27, s * 39, -0.0215, -0.0135, 0.0315, 0.0025, n=4, cols=1, sink=0.02))
        led.append(plate(jaw, s * 46, s * 54, 0.022, 0.0285, 0.0195, 0.002, n=4, cols=1, sink=0.01))
        gap.append(plate(jaw, s * 25.5, s * 40.5, -0.0255, -0.0095, 0.0295, 0.003, n=5, cols=1, sink=0.02))
        for g, w, h in ((69, 0.074, 0.0175), (18.5, 0.004, 0.029), (52, -0.022, 0.029), (78, -0.012, 0.029)):
            rivets.append((s * g, w, h))
    # Mentoniera: trapezio, guarnizione scura, pannello.
    trap = lambda e: (lambda g: e - 0.030 * smoothstep(9.5, 15.5, abs(g)))
    out_s.append(plate(jaw, -15.5, 15.5, -0.060, trap(0.066), 0.040, 0.007, n=12, cols=4))
    gap.append(plate(jaw, -9.2, 9.2, -0.046, lambda g: 0.046 - 0.006 * smoothstep(5, 9, abs(g)), 0.0415, 0.003, n=8, cols=4, sink=0.03))
    panel.append(plate(jaw, -8.2, 8.2, -0.041, lambda g: 0.041 - 0.006 * smoothstep(5, 8, abs(g)), 0.0455, 0.005, n=8, cols=4, sink=0.03))
    gap.append(plate(jaw, -7.2, 7.2, -0.0265, -0.0235, 0.0485, 0.0012, n=6, cols=1, sink=0.035))
    for g in (-1, 1):
        rivets += [(g * 9.6, 0.056, 0.041), (g * 12.4, 0.010, 0.041), (g * 12.4, -0.034, 0.041)]
    # Cerniere e aste davanti alle orecchie.
    side_n = {}
    for s in (-1, 1):
        def bar(y0, y1, z, wide, h, bev=0.005, n=5, top=False):
            rows = []
            ys = [(y0, None), (y0, 0), (y0 + bev, 1)] + [(y0 + (y1 - y0) * i / n, 1) for i in range(1, n)] + [(y1 - bev, 1), (y1, 0), (y1, None)]
            for y, k in ys:
                t = (y - y0) / (y1 - y0)
                zc = z(y) if callable(z) else z
                ww = wide * (math.sqrt(max(0.12, 1 - ((t - 0.75) / 0.25) ** 2)) if top and t > 0.75 else 1)
                p0 = sk.tree.ray_cast(P(s * 2, y, zc), Vector((-s, 0, 0)))[0]
                base = abs(p0.x)
                b2 = min(bev, ww * 0.4)
                row = []
                for dz, q in ((-ww, -0.02), (-ww, h - bev * 0.8), (-ww + b2, h), (0, h + 0.002), (ww - b2, h), (ww, h - bev * 0.8), (ww, -0.02)):
                    q = -0.02 if k is None else (min(q, h - bev * 0.8) if k == 0 else q)
                    row.append(P(s * (base + q), y, zc + dz))
                rows.append(row)
            return grid(rows)
        zz = lambda y: lerp_table([(-0.16, 0.040), (-0.04, 0.032), (0.12, 0.030)], y)
        out_d.append(bar(-0.02, 0.118, zz, 0.0215, 0.020, top=True))
        out_s.append(bar(-0.105, 0.004, zz, 0.0265, 0.027))
        out_s.append(bar(0.012, 0.100, zz, 0.0095, 0.0245, 0.003, top=True))
        gap.append(bar(-0.060, -0.018, zz, 0.0135, 0.0295, 0.003))
        p, n, up = jaw.frame(s * 84)
        hx = abs(sk.tree.ray_cast(P(s * 2, -0.118, zz(-0.118)), Vector((-s, 0, 0)))[0].x)
        at = (s * hx, -0.118, zz(-0.118))
        ax = (s, 0, 0.10)
        out_d.append(lathe([(0.044, -0.01), (0.044, 0.026), (0.041, 0.031), (0.032, 0.031), (0.030, 0.027), (0.0, 0.027)], at, ax, 26))
        out_s.append(lathe([(0.0285, 0.020), (0.0285, 0.034), (0.026, 0.037), (0.015, 0.037), (0.013, 0.034), (0.0, 0.034)], at, ax, 20))
        slot = lathe([(0.008, 0.030), (0.008, 0.0365), (0.006, 0.038), (0, 0.038)], at, ax, 10)
        gap.append(slot)
    pins = []
    for g, w, h in rivets:
        a, b = jaw.at(g, w, h), jaw.at(g, w, h + 0.02)
        d = (b - a).normalized()
        pins.append(lathe([(0.0068, -0.001), (0.0066, 0.0016), (0.0044, 0.0032), (0.0, 0.0034)], (a.x, a.z, -a.y), (d.x, d.z, -d.y), 8))
    glow = material("led", 0.4)
    b = next(n for n in glow.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Emission Color"].default_value, b.inputs["Emission Strength"].default_value = (*srgb("#7cc4ff"), 1), 0.7
    out = [
        paint(add("acciaio", merge(*out_s), steel), tone("#77757d", "#c6c4cc")),
        paint(add("scuro", merge(*out_d), dark), tone("#3b393f", "#68666d", 0.25)),
        paint(add("pannello", merge(*panel), steel), tone("#6f7376", "#9a9fa0", 0.1)),
        paint(add("fughe", merge(*gap), dark), "#1f1c23"),
        paint(add("rivetti", merge(*pins), dark), "#47444b"),
        paint(add("led", merge(*led), glow), "#bfe4ff"),
    ]
    return [sharp(o, 32) for o in out]


# ---------------------------------------------------------------- AO e anteprime
# Facce dei gesti: bocche e sopracciglia a parte, così chi ha già qualcosa in bocca muove solo le sopracciglia.
# (Bocca felice = mouth_sorrisone.)

def espr_bocca_giu(skin):
    """Bocca chiusa con gli angoli in giù."""
    sk = Skin()
    f = sk.field(mouth_mask)
    w = 0.112
    up = [(0, -0.2585), (0.035, -0.2600), (0.075, -0.2770), (w, -0.3080)]
    lo = [(0, -0.2640), (0.035, -0.2655), (0.075, -0.2815), (w, -0.3080)]
    return [mouth(sk, f, w, up, lo, puff=0.014, lip=(0.013, 0.017), bulge=(0.008, 0.012), tone=0.6, reach=(0.212, -0.405)), cavity(f, w, up, lo, "#3a0d0d", "#3a0d0d")]


def espr_bocca_urlo(skin):
    """Bocca spalancata in alto e in basso: si vede il filo dei denti sopra e la lingua in fondo."""
    sk = Skin()
    f = sk.field(mouth_mask)
    w = 0.098
    up = [(0, -0.243), (0.04, -0.246), (0.075, -0.262), (0.092, -0.284), (w, -0.306)]
    lo = [(0, -0.378), (0.04, -0.373), (0.072, -0.352), (0.092, -0.326), (w, -0.306)]
    t = teeth(f, 0.078, up, lambda x: 0.020 * (1 - (x / 0.09) ** 2 * 0.5), 6, 0.009)
    return [mouth(sk, f, w, up, lo, reach=(0.21, -0.45)), cavity(f, w, up, lo), t, tongue(f, -0.374, 0.056, 0.036, 0.011, "#b83c40")]


def _ciglia(path, width):
    sk = Skin()
    return brows(sk, sk.field(brow_mask), path, lambda t: lerp_table(width, t))


def espr_ciglia_tristi(skin):
    """Su verso il naso, giù ai lati."""
    return _ciglia([(0.050, 0.128), (0.09, 0.125), (0.15, 0.106), (0.21, 0.078), (0.258, 0.046)], [(0, 0.0165), (0.35, 0.0185), (0.7, 0.0145), (1, 0.0015)])


def espr_ciglia_rabbia(skin):
    """Giù verso il naso."""
    return _ciglia([(0.040, 0.052), (0.09, 0.077), (0.16, 0.105), (0.215, 0.102), (0.264, 0.056)], [(0, 0.0175), (0.35, 0.0195), (0.7, 0.0155), (1, 0.0015)])


def espr_ciglia_su(skin):
    """Alzate e tonde: sorpresa, festa."""
    return _ciglia([(0.050, 0.112), (0.10, 0.136), (0.16, 0.144), (0.22, 0.122), (0.264, 0.082)], [(0, 0.0160), (0.35, 0.0180), (0.7, 0.0140), (1, 0.0015)])



_bake, _preview = lib.bake_ao, lib.preview


def bake(objs, blockers=(), **kw):
    """AO comune, poi si ridà il colore pulito dove il pezzo si confonde con la pelle (KEEP). Nomi senza .001."""
    base = {}
    for o in objs:
        n = o.name.split(".")[0]
        old = bpy.data.objects.get(n)
        k = KEEP.pop(o.name, None)
        if old and old != o:
            old.name = "vecchio_" + n
            o.name = n
        if k:
            base[o] = (k, [tuple(d.color) for d in o.data.color_attributes["Color"].data])
    _bake(objs, blockers, **kw)
    for o, (k, cols) in base.items():
        for d, w, c in zip(o.data.color_attributes["Color"].data, k, cols):
            d.color = (*mix(tuple(d.color)[:3], c[:3], w), 1)


def shots(path, centre, size, *a, **kw):
    _preview(path, centre, size, *a, **kw)
    if not path.endswith("tutti"):
        _preview(path + "_zoom", (0, -0.13, 0), 0.82, (0, 35, 70), 900)


lib.bake_ao, lib.preview = bake, shots

PIECES = {f.__name__: f for f in (
    facial_mascella_cyborg, facial_trucco_67, facial_trucco_dvce, mouth_pipa, mouth_svapo, mouth_moneta, mouth_panna,
    mouth_broncio, mouth_sdentato, mouth_sorrisone, mouth_vampiro,
    espr_bocca_giu, espr_bocca_urlo, espr_ciglia_tristi, espr_ciglia_rabbia, espr_ciglia_su,
)}

if __name__ == "__main__":
    lib.run_testa(PIECES)
