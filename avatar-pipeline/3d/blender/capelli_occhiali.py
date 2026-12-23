"""
Capelli e occhiali modellati in Blender (unità della testa, assi dell'app con P()).

  blender -b -t 2 --factory-startup -P capelli_occhiali.py -- <cartella-uscita> <cartella-anteprime|-> [pezzo …]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib  # noqa: E402
from lib import *  # noqa: E402,F403

C0 = P(0, 0.08, -0.04)  # centro del cranio
sin, cos, rad = math.sin, math.cos, math.radians


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def colora(o, cols):
    """Colori già calcolati, uno per vertice."""
    at = o.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for c, d in zip(cols, at.data):
        d.color = (*c, 1)
    o.data.color_attributes.active_color = at
    o.data.color_attributes.render_color_index = o.data.color_attributes.active_color_index
    return o


# ---------------------------------------------------------------- capelli

BRUNO = [srgb(c) for c in ("#1c100b", "#39231a", "#765240")]  # scuro, medio, chiaro
ORO = [srgb(c) for c in ("#d97a0c", "#f4b413", "#fbe25a")]
# Attaccatura: angolo attorno alla testa (0 = davanti) -> altezza. Basetta, giro dell'orecchio, nuca.
ATTACCO = [(0, 0.355), (28, 0.358), (42, 0.345), (54, 0.285), (63, 0.17), (68, 0.05), (72, -0.045), (80, -0.045), (86, 0.0), (91, 0.085), (100, 0.095), (112, 0.085), (121, 0.0), (130, -0.1), (145, -0.17), (180, -0.2)]


def tinta(tris, k):
    k = min(1, max(0, k))
    return mix(tris[0], tris[1], k * 2) if k < 0.5 else mix(tris[1], tris[2], k * 2 - 1)


class Cute:
    """Il cranio in coordinate polari: S(az, el, alto) = punto staccato di `alto` dalla pelle."""

    def __init__(self, skin):
        self.tree = skin.tree

    def ray(self, d, c=C0):
        h = self.tree.ray_cast(c, d.normalized())
        return h[0] if h[0] else c + d.normalized() * 0.3

    def __call__(self, az, el, lift=0.0):
        a, e = rad(az), rad(el)
        d = P(sin(a) * cos(e), sin(e), cos(a) * cos(e))
        return self.ray(d) + d * lift

    def bordo(self, az, table=ATTACCO):
        """Elevazione dell'attaccatura a quell'angolo."""
        y = lerp_table(table, abs((az + 180) % 360 - 180), soft=False)
        lo, hi = -60.0, 89.0
        for _ in range(18):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if self(az, m).z < y else (lo, m)
        return hi

    def cuffia(self, lift, tris, U=60, V=9, table=ATTACCO, scuro=0.25):
        """Base chiusa dall'attaccatura alla cima: niente cuoio capelluto a vista."""
        rows, cols = [], []
        edge = [self.bordo(360 * j / U, table) for j in range(U)]
        edge = [(edge[j - 1] + 2 * edge[j] + edge[(j + 1) % U]) / 4 for j in range(U)]
        vs = [(0, -0.012), (0.0, 0.45), (0.05, 0.85)] + [(0.05 + 0.93 * (i / V) ** 0.9, 1) for i in range(1, V + 1)]
        for v, k in vs:
            row = []
            for j in range(U):
                az = 360 * j / U
                el = edge[j] + (89.5 - edge[j]) * v
                h = lift(az if az <= 180 else az - 360, el) if callable(lift) else lift
                row.append(self(az, el, h * k if k > 0 else k))
                cols.append(tinta(tris, scuro + 0.22 * (j % 3 == 0) + 0.12 * noise.noise(Vector((j * 1.7, v * 3, 0)))))
            rows.append(row)
        return cap(grid(rows, close_u=True), ring_first=False, m=U), cols


def ciocca(pts, w, t, tris, n=12, m=8, up=None, root=0.55, fat=0.35, tip=1.6, twist=0.0, tono=0.5, seed=0, cresta=0.0, solco=0.14):
    """
    Ciocca piena: curva `pts`, mezza larghezza `w`, mezzo spessore `t`, punta affilata.
    `fat` = dove è più larga, `cresta` = spigolo centrale (0..1), `solco` = righe dei capelli.
    """
    rnd = random.Random(seed * 7 + 13)
    c = catmull(pts, n)
    d0 = (c[1] - c[0]).normalized()
    a = Vector(up) if up is not None else (c[0] - C0) + (c[n // 3] - C0)
    prev = d0
    rows, cols = [], []
    tone = [rnd.uniform(-0.12, 0.12) + (-0.17 if j % 2 else 0.12) for j in range(m)]
    for i, p in enumerate(c):
        d = (c[min(n, i + 1)] - c[max(0, i - 1)]).normalized()
        a = prev.rotation_difference(d) @ a
        prev = d
        a = (a - d * a.dot(d)).normalized()
        k = i / n
        q = Matrix.Rotation(twist * k, 3, d) @ a
        b = d.cross(q)
        # Larga presto, poi si chiude a punta.
        s = (root + (1 - root) * smoothstep(0, fat, k)) * (1 - smoothstep(fat, 1.0, k) ** 1.0 * 0.45) * max(0.02, 1 - k ** (2.2 * tip)) ** 0.85
        row = []
        for j in range(m):
            an = 2 * math.pi * (j + 0.5 * (cresta == 0)) / m
            x, y = cos(an), sin(an)
            g = 1 - (solco if j % 2 else 0) * (y > -0.2)
            if cresta:
                y = math.copysign((1 - abs(x)) ** (1 - 0.25 * cresta), y) if abs(x) < 1 else 0
            y *= 1.0 if y > 0 else 0.6
            row.append(p + (b * x * w * s + q * y * t * s ** 0.8) * g)
            light = tono + (tone[j] if not cresta else 0.24 * x - 0.06 + 0.5 * tone[j]) + 0.16 * y + (0.10 * sin(k * 9 + seed) if cresta == 0 else 0) - 0.30 * (1 - smoothstep(0, 0.3, k))
            cols.append(tinta(tris, light))
        rows.append(row)
    return cap(grid(rows, close_u=True), m=m), cols


def chioma(name, parts, rough=0.6):
    """Unisce base e ciocche, ognuna con i suoi colori."""
    cols = [c for _, cs in parts for c in cs]
    return colora(add(name, merge(*[b for b, _ in parts]), material("capelli", rough)), cols)


def hair_tirati_indietro(skin):
    """Capelli lisci all'indietro: solchi continui dall'attaccatura alla nuca, attorno all'orecchio."""
    cute = Cute(skin)
    c1 = P(0, 0.05, -0.12)
    table = [(0, 0.352), (12, 0.348), (24, 0.362), (36, 0.362), (47, 0.325), (56, 0.24), (63, 0.12), (68, 0.03), (73, -0.05), (80, -0.045), (86, 0.0), (91, 0.085), (100, 0.095), (112, 0.085), (121, 0.0), (130, -0.1), (145, -0.17), (180, -0.2)]

    def at(al, be, lift=0.0):
        # al: da orecchio a orecchio; be: 0 in cima, + davanti, - dietro.
        d = P(sin(al), cos(al) * cos(be), cos(al) * sin(be))
        return cute.ray(d, c1) + d * lift

    def inside(p):
        az = math.degrees(math.atan2(p.x, -(p.y - C0.y)))
        return p.z - lerp_table(table, abs(az), soft=False)

    def edge(al, s):
        be, lo = 0.0, 0.0
        while abs(be) < 2.6 and inside(at(al, be)) > 0:
            lo = be
            be += s * 0.04
        hi = be
        for _ in range(12):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if inside(at(al, m)) > 0 else (lo, m)
        return lo

    rnd = random.Random(4)
    # Ciocche di larghezza diversa: 4 colonne l'una.
    widths = [rnd.uniform(0.7, 1.35) for _ in range(30)]
    tot, x, als = sum(widths), 0, []
    A = rad(69)
    for g, w in enumerate(widths):
        for k in (0, 0.22, 0.5, 0.78):
            als.append((-A + 2 * A * (x + w * k) / tot, g, k))
        x += w
    als.append((A, 29, 1.0))
    E = [(edge(a, 1), edge(a, -1)) for a, _, _ in als]
    for _ in range(3):
        E = [tuple((E[max(0, i - 1)][q] + 2 * E[i][q] + E[min(len(E) - 1, i + 1)][q]) / 4 for q in (0, 1)) for i in range(len(E))]
    amp = [rnd.uniform(0.006, 0.013) for _ in widths]
    tone = [rnd.uniform(-0.12, 0.14) for _ in widths]
    V = [0, 0.0, 0.03, 0.075, 0.13, 0.2, 0.28, 0.37, 0.46, 0.55, 0.64, 0.73, 0.81, 0.88, 0.94, 0.985, 1.0]
    rows, cols = [], []
    for iv, v in enumerate(V):
        row = []
        for (a, g, k), (b0, b1) in zip(als, E):
            be = b0 + (b1 - b0) * v
            side = smoothstep(0, 0.10, 1 - abs(a) / A)
            rim = 0 if iv in (0, len(V) - 1) else min(1, 0.55 + 0.45 * smoothstep(0, 0.09, v)) * min(1, 0.4 + 0.6 * smoothstep(1.0, 0.86, v))
            groove = max(0.0, sin(math.pi * k)) ** 0.7
            body = 0.022 + 0.026 * smoothstep(0, 0.22, v) * (1 - 0.35 * smoothstep(0.45, 1, v)) + 0.012 * smoothstep(rad(25), rad(50), abs(a))
            wave = 0.004 * sin(g * 2.1 + v * 7)
            h = (body * (0.25 + 0.75 * side) + amp[g] * groove * smoothstep(0, 0.07, v) + wave * side) * rim
            row.append(at(a + 0.02 * sin(v * 6 + g), be, h if rim else -0.012))
            cols.append(tinta(BRUNO, 0.18 + 0.34 * groove + tone[g] + 0.10 * noise.noise(Vector((g * 3.1, v * 4, k * 2)))))
        rows.append(row)
    parts = [(grid(rows), cols)]
    # Ciocche in rilievo che scorrono sopra la base.
    for q, (a, v0, v1, w) in enumerate(((-52, 0.05, 0.62, 0.030), (-38, 0.03, 0.72, 0.034), (-24, 0.05, 0.6, 0.036), (-9, 0.02, 0.75, 0.034), (7, 0.05, 0.58, 0.036), (21, 0.03, 0.72, 0.034), (36, 0.02, 0.62, 0.036), (51, 0.06, 0.7, 0.030), (-45, 0.38, 0.97, 0.034), (-30, 0.45, 1.0, 0.036), (-15, 0.4, 0.98, 0.036), (0, 0.45, 1.01, 0.038), (15, 0.4, 0.98, 0.036), (30, 0.45, 1.0, 0.036), (45, 0.38, 0.97, 0.034))):
        a = rad(a)
        b0, b1 = edge(a, 1), edge(a, -1)
        pts = [at(a * (1 + 0.05 * sin(i * 1.3 + q)), b0 + (b1 - b0) * (v0 + (v1 - v0) * i / 6), (0.028, 0.046, 0.052, 0.052, 0.05, 0.046, 0.03)[i]) for i in range(7)]
        parts.append(ciocca(pts, w, 0.012, BRUNO, n=14, m=8, root=0.35, fat=0.45, tono=0.42, seed=q, solco=0.1))
    return [chioma("capelli", parts, 0.42)]


def hair_mossi(skin):
    """Riga di lato, ciuffo morbido che gira sulla fronte, onde sui lati e dietro."""
    S = Cute(skin)

    def lift(az, el):
        top = smoothstep(35, 75, el)
        return 0.035 + 0.055 * top

    parts = [S.cuffia(lift, BRUNO)]
    L = lambda pts, w, t, k, **kw: parts.append(ciocca([P(*p) for p in pts], w, t, BRUNO, seed=k, **{"n": 13, **kw}))
    # Ciuffo davanti: dalla riga (x = 0,2) sale, gira e scende verso la tempia.
    L([(0.20, 0.42, 0.18), (0.13, 0.52, 0.23), (0.00, 0.55, 0.26), (-0.12, 0.45, 0.28), (-0.21, 0.33, 0.25), (-0.30, 0.285, 0.19), (-0.375, 0.36, 0.13)], 0.085, 0.055, 1, n=15, m=14, fat=0.5, tono=0.58)
    L([(0.21, 0.47, 0.10), (0.12, 0.59, 0.14), (-0.03, 0.62, 0.17), (-0.17, 0.53, 0.19), (-0.27, 0.41, 0.17), (-0.34, 0.38, 0.10), (-0.39, 0.45, 0.05)], 0.095, 0.06, 2, n=15, m=14, fat=0.5, tono=0.52)
    L([(0.21, 0.49, 0.0), (0.10, 0.625, 0.02), (-0.06, 0.63, 0.03), (-0.21, 0.54, 0.04), (-0.32, 0.42, 0.04), (-0.38, 0.30, 0.03), (-0.43, 0.32, 0.01)], 0.10, 0.06, 3, n=15, m=14, fat=0.5, tono=0.45)
    L([(0.17, 0.52, -0.10), (0.06, 0.62, -0.11), (-0.09, 0.61, -0.11), (-0.23, 0.51, -0.10), (-0.33, 0.37, -0.09), (-0.37, 0.24, -0.08), (-0.44, 0.22, -0.07)], 0.10, 0.055, 4, n=15, m=14, fat=0.5, tono=0.48)
    L([(0.15, 0.49, -0.19), (0.03, 0.575, -0.21), (-0.11, 0.55, -0.21), (-0.23, 0.44, -0.20), (-0.32, 0.30, -0.18), (-0.36, 0.19, -0.17), (-0.42, 0.15, -0.16)], 0.10, 0.05, 16, m=10, fat=0.5, tono=0.44)
    # Riccioli corti all'attaccatura, sotto il ciuffo.
    L([(0.09, 0.350, 0.25), (0.085, 0.435, 0.285), (0.01, 0.46, 0.305), (-0.07, 0.42, 0.305), (-0.115, 0.345, 0.28)], 0.068, 0.036, 5, m=10, n=10, root=0.75, fat=0.45, tono=0.42)
    L([(0.20, 0.350, 0.20), (0.195, 0.425, 0.235), (0.14, 0.445, 0.275), (0.07, 0.41, 0.295), (0.03, 0.352, 0.28)], 0.062, 0.034, 6, m=10, n=10, root=0.75, fat=0.45, tono=0.48)
    # Destra della riga: sbuffo che ricade sulla tempia.
    L([(0.18, 0.42, 0.17), (0.23, 0.49, 0.18), (0.29, 0.42, 0.18), (0.32, 0.31, 0.15), (0.36, 0.23, 0.11), (0.42, 0.20, 0.08)], 0.07, 0.05, 7, fat=0.4, m=12, tono=0.55)
    L([(0.20, 0.46, 0.09), (0.27, 0.53, 0.10), (0.345, 0.45, 0.09), (0.375, 0.34, 0.07), (0.40, 0.27, 0.05), (0.46, 0.30, 0.04)], 0.08, 0.05, 8, m=12, fat=0.4, tono=0.5)
    L([(0.19, 0.50, -0.02), (0.27, 0.545, -0.02), (0.35, 0.45, -0.02), (0.385, 0.32, -0.03), (0.41, 0.22, -0.03), (0.45, 0.20, -0.03)], 0.085, 0.05, 9, fat=0.4, tono=0.46)
    L([(0.16, 0.52, -0.13), (0.24, 0.53, -0.14), (0.32, 0.44, -0.14), (0.36, 0.32, -0.14), (0.38, 0.20, -0.13), (0.43, 0.155, -0.12)], 0.085, 0.05, 10, fat=0.4, tono=0.5)
    # Lati: onde davanti e sopra l'orecchio, con la punta in fuori.
    for s in (-1, 1):
        k = 20 if s < 0 else 30
        L([(s * 0.27, 0.32, 0.11), (s * 0.31, 0.24, 0.12), (s * 0.325, 0.15, 0.10), (s * 0.315, 0.05, 0.06), (s * 0.31, -0.04, 0.045)], 0.05, 0.026, k, fat=0.3, tono=0.38)
        L([(s * 0.29, 0.34, 0.05), (s * 0.35, 0.25, 0.06), (s * 0.375, 0.15, 0.05), (s * 0.355, 0.075, 0.03), (s * 0.40, 0.035, 0.03)], 0.06, 0.036, k + 1, fat=0.4, tono=0.5)
        L([(s * 0.30, 0.34, -0.04), (s * 0.375, 0.26, -0.05), (s * 0.40, 0.17, -0.05), (s * 0.375, 0.10, -0.06), (s * 0.42, 0.07, -0.05)], 0.065, 0.038, k + 2, fat=0.4, tono=0.44)
        L([(s * 0.30, 0.32, -0.13), (s * 0.37, 0.23, -0.15), (s * 0.385, 0.13, -0.17), (s * 0.35, 0.05, -0.20), (s * 0.375, -0.01, -0.21)], 0.065, 0.038, k + 3, fat=0.4, tono=0.5)
    # Dietro: onde larghe sfalsate, dal vertice alla nuca, con la punta che si gira.
    rnd = random.Random(2)
    k = 40
    for e0, e1, azs, w, l in ((78, 22, (126, 158, 190, 222, 246), 0.115, 0.08), (50, -8, (122, 151, 180, 209, 238), 0.115, 0.08), (18, -46, (130, 154, 180, 206, 230), 0.095, 0.06)):
        for az in azs:
            k += 1
            j = 1 if az > 180 else -1
            if az == 180:
                j = rnd.choice((-1, 1))
            pts = [S(az + j * o, e0 + (e1 - e0) * f, q) for f, o, q in ((0, 0, 0.02), (0.28, 5, l), (0.55, -3, l), (0.8, 1, l * 0.8), (1.0, 12, l * 1.1))]
            parts.append(ciocca(pts, w, 0.045, BRUNO, n=9, m=8, seed=k, fat=0.4, tono=0.44 + 0.08 * rnd.random()))
    return [chioma("capelli", parts)]


def hair_spettinati(skin):
    """Capelli sparati: ciocche ricurve in ogni direzione, due ribelli e un ciuffo sulla fronte."""
    S = Cute(skin)
    parts = [S.cuffia(lambda az, el: 0.035 + 0.06 * smoothstep(30, 75, el), BRUNO, V=5, U=42)]
    L = lambda pts, w, t, k, **kw: parts.append(ciocca([P(*p) for p in pts], w, t, BRUNO, seed=k, **{"n": 8, "m": 8, "fat": 0.3, "root": 0.6, **kw}))
    F = (0, -1, 0.2)  # faccia larga verso chi guarda
    # Davanti, dall'attaccatura in su.
    L([(-0.05, 0.37, 0.24), (-0.07, 0.50, 0.27), (-0.15, 0.56, 0.27), (-0.23, 0.53, 0.26), (-0.275, 0.445, 0.25)], 0.075, 0.05, 1, up=F, n=10, m=10, tono=0.55)
    L([(-0.14, 0.36, 0.22), (-0.20, 0.44, 0.24), (-0.29, 0.48, 0.22), (-0.38, 0.51, 0.18), (-0.40, 0.57, 0.16)], 0.07, 0.045, 2, up=F, tono=0.4)
    L([(0.05, 0.37, 0.24), (0.06, 0.52, 0.25), (0.10, 0.63, 0.22), (0.18, 0.675, 0.19), (0.26, 0.645, 0.18)], 0.085, 0.055, 3, up=F, n=10, m=10, tono=0.56)
    L([(-0.02, 0.38, 0.22), (-0.04, 0.55, 0.20), (-0.01, 0.68, 0.14), (0.05, 0.76, 0.09), (0.13, 0.755, 0.06)], 0.075, 0.05, 4, up=F, n=9, m=10, tono=0.46)
    L([(-0.09, 0.42, 0.14), (-0.11, 0.60, 0.13), (-0.06, 0.72, 0.09), (0.02, 0.79, 0.05), (0.115, 0.85, 0.02)], 0.105, 0.06, 5, up=F, n=10, m=10, tono=0.52)
    L([(0.14, 0.38, 0.20), (0.20, 0.50, 0.20), (0.28, 0.56, 0.17), (0.38, 0.57, 0.13), (0.485, 0.64, 0.10)], 0.095, 0.055, 6, up=F, n=10, m=10, tono=0.55)
    L([(0.17, 0.45, 0.10), (0.22, 0.60, 0.09), (0.29, 0.66, 0.06), (0.29, 0.74, 0.03), (0.255, 0.77, 0.02)], 0.075, 0.045, 7, up=F, tono=0.44)
    L([(-0.18, 0.43, 0.10), (-0.24, 0.57, 0.11), (-0.31, 0.65, 0.09), (-0.38, 0.655, 0.07), (-0.445, 0.62, 0.06)], 0.08, 0.05, 8, up=F, tono=0.5)
    L([(-0.17, 0.40, 0.18), (-0.21, 0.50, 0.19), (-0.23, 0.60, 0.17), (-0.225, 0.68, 0.14)], 0.055, 0.04, 9, up=F, tono=0.42)
    L([(-0.12, 0.44, 0.05), (-0.17, 0.60, 0.04), (-0.22, 0.68, 0.02), (-0.295, 0.715, 0.0)], 0.06, 0.04, 10, up=F, tono=0.4)
    # Ribelli sottili e ciuffo che cade sulla fronte.
    L([(-0.13, 0.45, 0.08), (-0.165, 0.66, 0.07), (-0.125, 0.78, 0.05), (-0.14, 0.84, 0.04), (-0.19, 0.885, 0.03)], 0.028, 0.024, 11, up=F, m=6, n=14, tono=0.42)
    L([(0.24, 0.45, 0.08), (0.31, 0.58, 0.07), (0.345, 0.645, 0.06), (0.41, 0.645, 0.05)], 0.022, 0.018, 12, up=F, m=6, tono=0.42)
    L([(0.09, 0.375, 0.24), (0.12, 0.435, 0.29), (0.18, 0.41, 0.31), (0.205, 0.33, 0.29), (0.285, 0.275, 0.235)], 0.042, 0.028, 13, n=14, tono=0.52)
    L([(0.16, 0.43, 0.22), (0.24, 0.475, 0.245), (0.31, 0.45, 0.22), (0.33, 0.34, 0.19)], 0.026, 0.02, 14, m=6, tono=0.5)
    # Lati: ciocche che sparano in fuori con la punta in su o in giù.
    side = [
        ((0.27, 0.36, 0.10), (0.34, 0.42, 0.13), (0.43, 0.40, 0.11), (0.52, 0.45, 0.08), 0.07),
        ((0.28, 0.30, 0.11), (0.35, 0.32, 0.14), (0.43, 0.27, 0.11), (0.555, 0.205, 0.07), 0.075),
        ((0.29, 0.20, 0.09), (0.345, 0.20, 0.115), (0.40, 0.15, 0.10), (0.435, 0.075, 0.08), 0.055),
        ((0.29, 0.40, 0.02), (0.37, 0.48, 0.03), (0.43, 0.50, 0.02), (0.485, 0.45, 0.0), 0.055),
        ((0.30, 0.30, -0.02), (0.38, 0.32, -0.02), (0.45, 0.32, -0.03), (0.49, 0.265, -0.04), 0.06),
        ((0.30, 0.20, -0.02), (0.37, 0.18, -0.02), (0.41, 0.12, -0.03), (0.44, 0.06, -0.03), 0.06),
        ((0.29, 0.30, -0.12), (0.37, 0.34, -0.15), (0.45, 0.33, -0.18), (0.53, 0.38, -0.21), 0.07),
        ((0.29, 0.18, -0.13), (0.37, 0.18, -0.17), (0.43, 0.12, -0.21), (0.49, 0.12, -0.26), 0.065),
    ]
    k = 20
    for s in (-1, 1):
        for i, (a, b, c, d, w) in enumerate(side):
            k += 1
            j = lambda p, f=1.0: (s * p[0], p[1] + (0.022 * sin(k * 2.3) * f if s < 0 else 0), p[2])
            L([j(a, 0), j(b, 0.5), j(c), (s * d[0], d[1] + (0.05 * cos(k * 1.7) if s < 0 else 0), d[2])], w, w * 0.6, k, n=9, tono=0.46 + 0.06 * sin(k))
        # Sopra le orecchie: pettinate all'indietro.
        for az, el, w in ((62, 50, 0.085), (84, 56, 0.09), (74, 28, 0.08), (92, 16, 0.075)):
            k += 1
            parts.append(ciocca([S(s * az, el, 0.0), S(s * (az + 14), el + 4, 0.09), S(s * (az + 32), el + 4, 0.13), S(s * (az + 50), el + 8 * sin(k), 0.21)], w, w * 0.5, BRUNO, n=6, m=8, seed=k, fat=0.35, root=0.7, tono=0.44))
        # Basette
        L([(s * 0.285, 0.22, 0.10), (s * 0.31, 0.12, 0.085), (s * 0.312, 0.04, 0.06), (s * 0.308, -0.05, 0.045)], 0.042, 0.018, k + 50, n=7, m=6, tono=0.36)
    # Sopra e dietro: ciocche embricate che corrono sulla testa e scattano in fuori.
    rnd = random.Random(8)
    for el, azs, out, w in ((85, (75, 140, 215, 285), 0.33, 0.13), (60, (118, 150, 180, 212, 244), 0.22, 0.125), (38, (114, 140, 166, 193, 220, 246), 0.20, 0.115), (10, (124, 146, 169, 192, 214, 236), 0.18, 0.088), (-14, (136, 158, 180, 202, 224), 0.10, 0.07)):
        for az in azs:
            k += 1
            j = rnd.uniform(-1, 1)
            up = rnd.uniform(2, 24) if el > 0 else rnd.uniform(0, 8)
            pts = [S(az, el, 0.01), S(az + 4 * j, el - 12, out * 0.42), S(az + 11 * j, el - 24, out * 0.62), S(az + 24 * j, el - 34 + up, out * rnd.uniform(1.0, 1.35))]
            parts.append(ciocca(pts, w, w * 0.5, BRUNO, n=6, m=7, seed=k, fat=0.35, root=0.7, tono=0.46 + 0.08 * j))
    return [chioma("capelli", parts)]


def hair_super_saiyan(skin):
    """Fiamme dorate: lame larghe con lo spigolo, ciuffi sulla fronte, corona dietro."""
    S = Cute(skin)
    parts = [S.cuffia(lambda az, el: 0.035 + 0.13 * smoothstep(30, 80, el), ORO, V=5, U=42, scuro=0.15)]
    F = (0, -1, 0.15)

    def L(pts, w, t, k, **kw):
        parts.append(ciocca([P(*p) for p in pts], w, t, ORO, seed=k, **{"n": 10, "m": 8, "up": F, "fat": 0.34, "root": 0.7, "cresta": 1.0, "solco": 0.0, "tono": 0.6, "tip": 1.1, **kw}))

    # Ciuffi sulla fronte.
    L([(0.07, 0.40, 0.23), (0.00, 0.47, 0.29), (-0.10, 0.43, 0.33), (-0.16, 0.29, 0.35), (-0.175, 0.09, 0.345)], 0.11, 0.065, 1, n=12, fat=0.45)
    L([(0.08, 0.40, 0.23), (0.14, 0.445, 0.29), (0.205, 0.38, 0.31), (0.20, 0.25, 0.32), (0.12, 0.115, 0.375)], 0.095, 0.06, 2, n=12, fat=0.45)
    L([(-0.12, 0.38, 0.22), (-0.21, 0.42, 0.27), (-0.29, 0.34, 0.26), (-0.31, 0.21, 0.24), (-0.28, 0.08, 0.235)], 0.09, 0.058, 3, n=11, fat=0.45)
    L([(0.20, 0.36, 0.20), (0.28, 0.37, 0.24), (0.335, 0.28, 0.235), (0.335, 0.17, 0.22), (0.275, 0.07, 0.24)], 0.08, 0.055, 4, n=11, fat=0.45)
    for s in (-1, 1):
        L([(s * 0.25, 0.32, 0.14), (s * 0.34, 0.31, 0.17), (s * 0.375, 0.20, 0.16), (s * 0.35, 0.09, 0.13), (s * 0.30, -0.01, 0.10)], 0.07, 0.052, 5 + s, n=10, fat=0.45, tono=0.52)
    # Fiamme grandi.
    big = [
        ((0.02, 0.38, 0.17), (-0.10, 0.54, 0.24), (-0.20, 0.70, 0.18), (-0.115, 0.90, 0.05), 0.155, 0.08),
        ((0.06, 0.38, 0.17), (0.17, 0.52, 0.24), (0.265, 0.67, 0.17), (0.265, 0.865, 0.03), 0.15, 0.08),
        ((0.02, 0.42, 0.02), (0.02, 0.64, 0.08), (0.05, 0.83, 0.02), (0.075, 1.025, -0.10), 0.215, 0.10),
        ((-0.13, 0.42, 0.0), (-0.21, 0.62, 0.03), (-0.23, 0.77, -0.02), (-0.155, 0.905, -0.10), 0.16, 0.085),
        ((-0.05, 0.44, -0.08), (-0.09, 0.66, -0.08), (-0.10, 0.80, -0.12), (-0.06, 0.93, -0.18), 0.15, 0.085),
        ((-0.18, 0.36, 0.12), (-0.31, 0.45, 0.16), (-0.40, 0.59, 0.10), (-0.435, 0.77, 0.0), 0.135, 0.07),
        ((0.19, 0.36, 0.12), (0.34, 0.44, 0.16), (0.44, 0.56, 0.10), (0.49, 0.74, 0.0), 0.14, 0.07),
        ((0.16, 0.42, 0.0), (0.27, 0.57, 0.02), (0.34, 0.68, -0.03), (0.365, 0.78, -0.10), 0.13, 0.07),
        ((-0.24, 0.26, 0.08), (-0.36, 0.28, 0.11), (-0.47, 0.35, 0.06), (-0.57, 0.505, -0.02), 0.12, 0.062),
        ((0.24, 0.26, 0.08), (0.37, 0.28, 0.11), (0.48, 0.34, 0.06), (0.585, 0.49, -0.02), 0.12, 0.062),
        ((-0.27, 0.16, 0.0), (-0.37, 0.12, 0.0), (-0.47, 0.10, -0.03), (-0.57, 0.175, -0.08), 0.105, 0.055),
        ((0.27, 0.16, 0.0), (0.37, 0.12, 0.0), (0.47, 0.10, -0.03), (0.585, 0.17, -0.08), 0.105, 0.055),
    ]
    for i, (a, b, c, d, w, t) in enumerate(big):
        L([a, b, c, d], w, t, 10 + i, tono=0.62 if i < 2 else 0.54)
    # Tempie e sopra l'orecchio: riempiono tra davanti e dietro.
    for s in (-1, 1):
        for az, el, su, out, w in ((74, 52, 26, 0.40, 0.14), (92, 40, 30, 0.40, 0.14), (90, 16, 26, 0.33, 0.115), (72, 24, 22, 0.28, 0.105)):
            parts.append(ciocca([S(s * az, el - 9, 0.0), S(s * (az + 5), el + su * 0.1, out * 0.36), S(s * (az + 14), el + su * 0.45, out * 0.62), S(s * (az + 22), el + su, out)], w, w * 0.5, ORO, n=8, m=8, seed=int(az + el), fat=0.34, root=0.75, cresta=1.0, solco=0, tip=1.1, tono=0.5))
    # Dietro: lame embricate che salgono e si aprono, quelle in basso puntano in fuori.
    k = 40
    for el, azs, su, out, w in (
        (66, (105, 150, 210, 255), 26, 0.46, 0.165),
        (38, (108, 133, 160, 190, 217, 242), 34, 0.40, 0.145),
        (10, (108, 130, 154, 180, 206, 230, 252), 34, 0.32, 0.125),
        (-14, (122, 145, 168, 192, 215, 238), 24, 0.22, 0.10),
        (-19, (134, 157, 180, 203, 226), -26, 0.13, 0.10),
    ):
        for az in azs:
            k += 1
            j = 0.9 * sin(k * 2.4)
            side = (az - 180) / 80
            pts = [S(az, el - math.copysign(9, su), 0.0), S(az - 1 * j, el + su * 0.12, out * 0.36), S(az - 3 * side + 2 * j, el + su * 0.5, out * 0.62), S(az - 6 * side + 5 * j, el + su, out * (1.05 + 0.12 * j))]
            parts.append(ciocca(pts, w, w * 0.5, ORO, n=8, m=8, seed=k, fat=0.34, root=0.75, cresta=1.0, solco=0, tip=1.1, tono=0.52))
    return [chioma("capelli", parts, 0.5)]


# ---------------------------------------------------------------- occhiali: attrezzi

DY = -0.042  # nel 3D gli occhi stanno un filo più in basso che nel disegno


def zlente(x, z0=0.425):
    return z0 - max(0, abs(x) - 0.03) * 0.16


def chiusa(pts, n):
    """Contorno chiuso morbido (x, y) da pochi punti."""
    p = [Vector((x, y, 0)) for x, y in pts]
    k, out = len(p), []
    for i in range(n):
        t = i / n * k
        j = int(t)
        t -= j
        a, b, c, d = (p[(j + q) % k] for q in (-1, 0, 1, 2))
        v = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)
        out.append((v.x, v.y))
    # Passo costante.
    L = [0]
    for i in range(n):
        L.append(L[-1] + math.dist(out[i], out[(i + 1) % n]))
    res, j = [], 0
    for i in range(n):
        s = L[-1] * i / n
        while L[j + 1] < s:
            j += 1
        t = (s - L[j]) / (L[j + 1] - L[j] + 1e-9)
        a, b = out[j], out[(j + 1) % n]
        res.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return res


def specchia(pts):
    return [(-x, y) for x, y in reversed(pts)]


def normali(out):
    """Verso esterno per ogni punto del contorno."""
    n = len(out)
    area = sum(out[i][0] * out[(i + 1) % n][1] - out[(i + 1) % n][0] * out[i][1] for i in range(n))
    s = 1 if area > 0 else -1
    res = []
    for i in range(n):
        a, b = out[i - 1], out[(i + 1) % n]
        d = Vector((b[0] - a[0], b[1] - a[1])).normalized()
        res.append((d.y * s, -d.x * s))
    return res


def cerchio(out, sec, z=zlente, at=P):
    """Montatura: la sezione `sec` (fuori, avanti) segue il contorno."""
    rows = []
    for (x, y), (nx, ny) in zip(out, normali(out)):
        rows.append([at(x + nx * e, y + ny * e, z(x) + f) for e, f in sec])
    return grid(rows, close_u=True, close_v=True)


def tonda(e, f, m=8, dx=0.0):
    """Sezione ovale."""
    return [(dx + e * cos(2 * math.pi * j / m), f * sin(2 * math.pi * j / m)) for j in range(m)]


def vetro(out, z=zlente, bomb=0.012, ks=(1, 0.8, 0.55, 0.3, 0.02), at=P, dz=0.0):
    """Lente: anelli concentrici dal contorno al centro, un po' bombata."""
    cx, cy = sum(p[0] for p in out) / len(out), sum(p[1] for p in out) / len(out)
    return cap(grid([[at(cx + (x - cx) * k, cy + (y - cy) * k, z(cx + (x - cx) * k) + dz + bomb * (1 - k * k)) for x, y in out] for k in ks], close_u=True), ring_first=False, m=len(out))


def stanghetta(s, x, y, z, r=0.009, flat=1.0, n=26, sides=8, alto=0.0):
    """Dall'angolo della montatura a sopra l'orecchio, poi giù dietro."""
    pts = [P(s * x, y, z), P(s * (x + 0.012), y + 0.002, z - 0.05), P(s * 0.330, y * 0.5 + 0.03, 0.17), P(s * 0.338, 0.058 + alto, -0.02), P(s * 0.336, 0.035 + alto, -0.10), P(s * 0.322, -0.05, -0.145)]
    return tube(pts, lambda t: r * (1 - 0.25 * smoothstep(0.75, 1, t)), n=n, sides=sides, flat=flat, normal=P(1, 0, 0))


def listello(pts, half, thick, norm=(0, 0, 1), base=0.0, smuss=0.25):
    """Barretta a sezione smussata lungo una spezzata di punti dell'app."""
    p = [P(*q) for q in pts]
    N = P(*norm)
    rows = []
    for i, c in enumerate(p):
        d1 = (c - p[i - 1]).normalized() if i else None
        d2 = (p[i + 1] - c).normalized() if i < len(p) - 1 else None
        d = ((d1 or d2) + (d2 or d1)).normalized()
        b = d.cross(N).normalized()
        k = 1 / max(0.5, d.dot(d1 or d2))
        a = b.cross(d).normalized()
        if a.dot(N) < 0:
            a = -a
        h = half(i / (len(p) - 1)) if callable(half) else half
        q = smuss * min(h, thick)
        rows.append([c + b * u * k + a * v for u, v in ((-h, base), (-h, base + thick - q), (-h + q, base + thick), (h - q, base + thick), (h, base + thick - q), (h, base))])
    return cap(grid(rows, close_u=True), m=6)


def scatola(at, size, bevel=0.006, rot=None, seg=2):
    b = bmesh.new()
    bmesh.ops.create_cube(b, size=1)
    bmesh.ops.transform(b, matrix=Matrix.Translation(P(*at)) @ (rot or Matrix.Identity(4)) @ Matrix.Diagonal((size[0], size[2], size[1], 1)), verts=b.verts)
    bmesh.ops.bevel(b, geom=b.edges[:] + b.verts[:], offset=bevel, segments=seg, affect="EDGES")
    return b


def bande(bm, levels):
    """Taglia la mesh alle altezze date, così i colori cambiano di netto."""
    for y in levels:
        for e in (-0.0006, 0.0006):
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, y + e), plane_no=(0, 0, 1), dist=1e-5)
    return bm


def inviluppo(pts):
    """Inviluppo convesso 2D: una cinghia tesa non entra nelle rientranze."""
    pts = sorted(set(pts))
    def half(ps):
        h = []
        for p in ps:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(p)
        return h[:-1]
    return half(pts) + half(pts[::-1])


def cinghia(skin, piano, half, thick, lift=0.002, n=72, tratto=None, fuori=True, extra=(), sezione=None):
    """
    Nastro teso attorno alla testa nel piano per tre punti (assi app). `tratto` = (da, a) punti dell'app tra cui
    passa dietro; `extra` = punti da abbracciare (es. bordi della maschera).
    """
    a, b, c = (P(*p) for p in piano)
    nn = (b - a).cross(c - a).normalized()
    if nn.z < 0:
        nn = -nn
    o = C0 - nn * (C0 - a).dot(nn)
    u = (P(0, 0, 1) - nn * P(0, 0, 1).dot(nn)).normalized()
    v = nn.cross(u)
    flat = []
    for i in range(180):
        an = 2 * math.pi * i / 180
        d = u * cos(an) + v * sin(an)
        h = skin.tree.ray_cast(o + d * 2, -d) if fuori else skin.tree.ray_cast(o, d)
        if h[0]:
            r = (h[0] - o).length + lift
            flat.append((cos(an) * r, sin(an) * r))
    for p in extra:
        q = P(*p) - o
        flat.append((q.dot(u), q.dot(v)))
    hull = inviluppo(flat)

    def radius(an):
        # Intersezione raggio-poligono.
        dx, dy = cos(an), sin(an)
        for i in range(len(hull)):
            (x0, y0), (x1, y1) = hull[i], hull[(i + 1) % len(hull)]
            ex, ey = x1 - x0, y1 - y0
            det = dx * -ey + dy * ex
            if abs(det) < 1e-12:
                continue
            r = (x0 * -ey + y0 * ex) / det
            s = (dx * y0 - dy * x0) / det
            if r > 0 and -1e-9 <= s <= 1 + 1e-9:
                return r
        return 0.35

    ang = lambda p: math.atan2((P(*p) - o).dot(v), (P(*p) - o).dot(u))
    if tratto:
        a0, a1 = ang(tratto[0]), ang(tratto[1])
        while a1 <= a0:
            a1 += 2 * math.pi
    else:
        a0, a1 = 0, 2 * math.pi
    raw = [radius(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    rr = [sum(raw[max(0, i - 1) : i + 2]) / len(raw[max(0, i - 1) : i + 2]) for i in range(n + 1)]
    pts = [o + (u * cos(a0 + (a1 - a0) * i / n) + v * sin(a0 + (a1 - a0) * i / n)) * r for i, r in enumerate(rr)]
    sec = sezione or ((-1, 0), (-1, 0.7), (-0.88, 1), (0.88, 1), (1, 0.7), (1, 0))
    rows, dirs = [], []
    for i, p in enumerate(pts):
        d = (pts[min(n, i + 1)] - pts[max(0, i - 1)]).normalized()
        w = nn
        e = d.cross(w).normalized()
        if e.dot(p - o) < 0:
            e = -e
        # Il nastro si adagia: prende l'inclinazione della pelle sotto.
        hit = skin.tree.find_nearest(p)
        if hit[0] is not None and fuori is not None:
            g = hit[1] - d * hit[1].dot(d)
            if g.length > 0.3 and g.dot(e) > 0:
                e = (e * 0.55 + g.normalized() * 0.45).normalized()
        dirs.append((d, e))
    for i, p in enumerate(pts):
        d = dirs[i][0]
        e = sum((q[1] for q in dirs[max(0, i - 3) : i + 4]), Vector())
        e = (e - d * e.dot(d)).normalized()
        w = e.cross(d).normalized()
        h = half(i / n) if callable(half) else half
        rows.append([p + w * h * x + e * thick * y for x, y in sec])
    bm = grid(rows, close_u=True)
    return cap(bm, m=len(sec)) if tratto else bm


# ---------------------------------------------------------------- occhiali

def glasses_arcobaleno(skin):
    """Montatura tonda spessa in acetato, a strisce arcobaleno nette."""
    z = lambda x: zlente(x, 0.432)
    pl = material("acetato", 0.28)
    cx, cy, r = 0.158, 0.022 + DY, 0.112
    sec = [(-0.012, -0.012), (-0.015, 0.004), (-0.009, 0.014), (0.012, 0.015), (0.019, 0.008), (0.020, -0.006), (0.014, -0.013)]
    parts, lens = [], []
    for s in (-1, 1):
        ring = [(s * cx + cos(2 * math.pi * j / 52) * r, cy + sin(2 * math.pi * j / 52) * r) for j in range(52)]
        parts.append(cerchio(ring, sec, z))
        lens.append(vetro([(s * cx + (x - s * cx) * 0.93, cy + (y - cy) * 0.93) for x, y in ring], z))
        # Alette agli angoli, poi la stanghetta.
        parts.append(listello([(s * 0.255, 0.080 + DY, z(0.255) - 0.004), (s * 0.292, 0.086 + DY, z(0.29) - 0.006), (s * 0.322, 0.080 + DY, z(0.32) - 0.016), (s * 0.334, 0.076 + DY, z(0.33) - 0.04)], lambda t: 0.021 + 0.007 * sin(t * math.pi), 0.020, base=-0.008))
        parts.append(tube([P(s * 0.326, 0.076 + DY, z(0.33) - 0.02), P(s * 0.334, 0.070 + DY, 0.28), P(s * 0.337, 0.055, 0.08), P(s * 0.340, 0.062, -0.03), P(s * 0.336, 0.030, -0.10), P(s * 0.322, -0.06, -0.145)], lambda t: 0.021 - 0.010 * smoothstep(0, 0.6, t), n=26, sides=8, flat=0.42, normal=P(1, 0, 0)))
    parts.append(listello([(x, y + DY, 0.430 + 0.004 * (1 - abs(x) / 0.07)) for x, y in ((-0.072, 0.062), (-0.045, 0.069), (-0.02, 0.073), (0, 0.074), (0.02, 0.073), (0.045, 0.069), (0.072, 0.062))], lambda t: 0.013 + 0.009 * abs(2 * t - 1) ** 1.5, 0.022, base=-0.010))
    lv = [y + DY for y in (0.108, 0.070, 0.022, -0.024, -0.066)]
    cols = [srgb(c) for c in ("#e0201b", "#f58a12", "#fbd917", "#1f9a35", "#2a58dc", "#7a52b8")]
    f = paint(add("montatura", bande(merge(*parts), lv), pl), lambda c, n: cols[sum(c.y < l for l in lv)])
    return [f, paint(add("lenti", merge(*lens), material("vetro", 0.08, 0, 0.2, "#dfeaf0")), "#ffffff")]


GOCCIA = [(-0.105, 0.105), (-0.045, 0.128), (0.05, 0.128), (0.115, 0.105), (0.135, 0.04), (0.118, -0.03), (0.075, -0.088), (0.02, -0.108), (-0.04, -0.09), (-0.095, -0.03), (-0.128, 0.03), (-0.13, 0.08)]


def glasses_aviatore_scuri(skin):
    """Aviatore: filo dorato a goccia, doppio ponte, naselli, lenti scure sfumate."""
    z = lambda x: zlente(x, 0.432) - max(0, abs(x) - 0.2) ** 2 * 0.9
    gold = material("oro_occhiali", 0.28, 0.45)
    parts, lens = [], []
    for s in (-1, 1):
        out = [(s * (x + 0.170), y - 0.004 + DY) for x, y in GOCCIA]
        out = chiusa(out, 60)
        parts.append(cerchio(out, tonda(0.0062, 0.0075), z))
        lens.append(vetro(out, z, 0.016))
        parts.append(stanghetta(s, 0.300, 0.050 + DY, z(0.3) - 0.002, 0.0072, n=24, sides=6))
        parts.append(scatola((s * 0.304, 0.052 + DY, z(0.3) - 0.006), (0.020, 0.022, 0.022), 0.005, seg=1))
        # Naselli su filo.
        parts.append(tube([P(s * 0.052, 0.010 + DY, z(0.05) - 0.004), P(s * 0.036, 0.006 + DY, 0.412), P(s * 0.040, -0.012 + DY, 0.402)], 0.0035, n=6, sides=5))
        parts.append(lathe([(0, -0.004), (0.010, -0.003), (0.012, 0.0), (0.010, 0.003), (0, 0.004)], (s * 0.042, -0.020 + DY, 0.400), (s, 0.1, 0.55), 10, sz=1.0, sx=1.6))
    # Ponte ad arco e barra in alto.
    parts.append(tube([P(-0.045, 0.062 + DY, z(0.045)), P(-0.026, 0.074 + DY, 0.435), P(0, 0.078 + DY, 0.438), P(0.026, 0.074 + DY, 0.435), P(0.045, 0.062 + DY, z(0.045))], 0.0058, n=14, sides=7))
    parts.append(tube([P(-0.098, 0.121 + DY, z(0.1) + 0.002), P(-0.05, 0.118 + DY, 0.436), P(0, 0.114 + DY, 0.440), P(0.05, 0.118 + DY, 0.436), P(0.098, 0.121 + DY, z(0.1) + 0.002)], 0.0052, n=16, sides=7))
    f = paint(add("montatura", merge(*parts), gold), "#e8b068")
    hi, lo = srgb("#0c0707"), srgb("#3a2422")

    def shade(c, n):
        # Riflesso obliquo in alto a destra di ogni lente, più chiaro verso il basso.
        s = 1 if c.x > 0 else -1
        x, y = c.x - s * 0.17, c.y - DY
        g = smoothstep(1.0, 0.0, math.hypot((x - 0.05) / 0.09, (y - 0.085) / 0.07)) * 0.32
        return mix(mix(hi, lo, 0.9 * smoothstep(0.06, -0.10, y)), srgb("#a8928e"), g)

    return [f, paint(add("lenti", merge(*lens), material("vetro_scuro", 0.12, 0, 0.955)), shade)]


def glasses_benda_pirata(skin):
    """Benda di cuoio bombata sull'occhio, cinghie tese attorno alla testa."""
    leather = material("cuoio", 0.55)
    y0 = -0.030
    out = chiusa([(x, y + y0) for x, y in ((-0.262, 0.085), (-0.225, 0.122), (-0.14, 0.134), (-0.065, 0.124), (-0.036, 0.085), (-0.040, 0.015), (-0.075, -0.045), (-0.14, -0.068), (-0.205, -0.045), (-0.252, 0.02))], 48)
    cx, cy = -0.148, 0.035 + y0
    ze = [-skin(x, y)[0].y for x, y in out]
    ze = [(ze[i - 2] + ze[i - 1] + ze[i] + ze[(i + 1) % 48] + ze[(i + 2) % 48]) / 5 for i in range(48)]
    zc = 0.385
    rows = []
    for k, l in ((0.97, -0.010), (1.0, 0.0), (1.01, 0.008), (0.985, 0.014), (0.95, 0.0145), (0.925, 0.0115), (0.90, 0.0145), (0.78, 0.018), (0.6, 0.02), (0.4, 0.02), (0.2, 0.02), (0.02, 0.02)):
        rows.append([P(cx + (x - cx) * k, cy + (y - cy) * k, zc + (e + 0.004 - zc) * min(1, k) ** 2.4 + l) for (x, y), e in zip(out, ze)])
    patch = paint(add("benda", cap(grid(rows, close_u=True), ring_first=False, m=48), leather), lambda c, n: mix(srgb("#1d1c1f"), srgb("#3a383d"), 0.45 + 0.5 * noise.noise(c * 42) + 0.25 * n.z))
    # Cuciture sul bordo.
    st = []
    for i in range(0, 48, 2):
        (x, y), (x2, y2) = out[i], out[(i + 1) % 48]
        q = lambda a, b, e: P(cx + (a - cx) * 0.925, cy + (b - cy) * 0.925, zc + (e + 0.004 - zc) * 0.925**2.4 + 0.0145)
        st.append(tube([q(x, y, ze[i]), q((x + x2) / 2, (y + y2) / 2, (ze[i] + ze[(i + 1) % 48]) / 2) + P(0, 0, 0.002), q(x2, y2, ze[(i + 1) % 48])], 0.0024, n=3, sides=4))
    stitch = paint(add("cuciture", merge(*st), leather), "#6a666e")
    # Cinghia obliqua: dall'angolo in alto, sopra il cranio, dietro e sotto l'orecchio.
    A, B, C = (-0.055, 0.095 + y0, 0.36), (0.235, 0.375, 0.02), (-0.27, -0.185, 0.02)
    web = material("fettuccia", 0.85)
    s1 = cinghia(skin, (A, B, C), 0.019, 0.007, 0.006, 80, fuori=False)
    # Seconda cinghia: dal lato della benda sopra l'orecchio, fino a quella dietro.
    s2 = cinghia(skin, ((-0.24, 0.060 + y0, 0.24), (-0.32, 0.098, -0.10), (-0.02, 0.02, -0.44)), 0.017, 0.007, 0.004, 40, tratto=((-0.02, 0.02, -0.44), (-0.235, 0.060 + y0, 0.24)), fuori=False)
    straps = paint(add("cinghie", merge(s1, s2), web), lambda c, n: mix(srgb("#232226"), srgb("#454349"), 0.4 + 0.5 * noise.noise(c * 60)))
    return [patch, stitch, straps]


def glasses_caramelle(skin):
    """Occhiali fatti di caramelle infilate: gelatine lucide e cubetti gommosi zuccherati."""
    z = lambda x: zlente(x, 0.428)
    R, G, B, Y, O, V, K = "#e0201f", "#5cc92f", "#2fb3dd", "#fbdc22", "#f58326", "#b472b8", "#ef5470"
    # (colore, lunghezza, zuccherata) in senso antiorario da destra.
    left = [(G, 1.7, 0), (R, 1.1, 0), (Y, 1.7, 0), (B, 0.7, 0), (Y, 0.7, 0), (R, 0.7, 0), (V, 0.7, 0), (G, 0.7, 0), (Y, 1.5, 1), (B, 1.5, 1), (K, 1.6, 1), (B, 0.8, 0), (Y, 0.7, 0), (R, 1.6, 0), (G, 1.3, 0), (K, 1.5, 1)]
    right = [(R, 1.5, 0), (Y, 0.8, 0), (B, 0.8, 0), (O, 0.8, 0), (Y, 0.8, 0), (R, 1.4, 0), (B, 1.9, 0), (B, 0.8, 0), (O, 0.6, 0), (G, 0.7, 0), (R, 1.5, 0), (Y, 0.8, 0), (G, 1.4, 0), (R, 1.4, 0), (V, 0.7, 0), (O, 0.7, 0), (B, 1.4, 1), (O, 1.3, 1)]
    shiny, sugar, cs, cg, wire = [], [], [], [], []
    rx, ry, cx, cy = 0.122, 0.130, 0.160, 0.026 + DY

    def candy(p, d, half, thick, col, gum, seed):
        # Capsula (o cubetto) lungo d.
        prof = [(-1, 0.12), (-0.88, 0.62), (-0.55, 0.96), (0.55, 0.96), (0.88, 0.62), (1, 0.12)] if not gum else [(-1, 0.1), (-0.99, 0.6), (-0.86, 0.9), (-0.55, 1.0), (-0.2, 1.0), (0.2, 1.0), (0.55, 1.0), (0.86, 0.9), (0.99, 0.6), (1, 0.1)]
        N = P(0, 0, 1)
        b = d.cross(N).normalized()
        m = 12 if gum else 7
        rows = []
        for h, r in prof:
            row = []
            for j in range(m):
                a = 2 * math.pi * (j + 0.5) / m
                x, y = cos(a), sin(a)
                if gum:
                    x, y = math.copysign(abs(x) ** 0.5, x) * 0.95, math.copysign(abs(y) ** 0.5, y) * 0.95
                q = p + d * h * half + (b * x + N * y) * r * thick
                if gum:
                    q += noise.noise_vector(q * 160) * 0.0035
                row.append(q)
            rows.append(row)
        bm = cap(grid(rows, close_u=True), m=m)
        base = srgb(col)
        rnd = random.Random(seed)
        (sugar if gum else shiny).append(bm)
        (cg if gum else cs).extend(mix(base, (1, 1, 1), rnd.choice((0.0, 0.03, 0.08, 0.45))) if gum else base for _ in range(len(prof) * m))

    for s, seq in ((-1, left), (1, right)):
        on = lambda a: P(s * cx + cos(a) * rx, cy + sin(a) * ry, z(s * cx + cos(a) * rx))
        tot, a = sum(l for _, l, _ in seq), 0.0 if s < 0 else 0.15
        for i, (col, l, gum) in enumerate(seq):
            da = 2 * math.pi * l / tot
            m = a + da / 2
            p, d = on(m), (on(m + 0.05) - on(m - 0.05)).normalized()
            candy(p, d, (on(a + da) - on(a)).length * 0.52, 0.024 if gum else 0.0205, col, gum, i * 3 + s)
            a += da
        ring = [(s * cx + cos(2 * math.pi * j / 24) * rx, cy + sin(2 * math.pi * j / 24) * ry) for j in range(24)]
        wire.append(cerchio(ring, tonda(0.0065, 0.0065, 4), z))
        wire.append(stanghetta(s, 0.292, 0.062 + DY, z(0.29), 0.0095, n=16, sides=6))
    candy(P(0, 0.048 + DY, 0.432), P(1, 0, 0), 0.034, 0.021, O, 1, 99)
    return [
        colora(add("gelatine", merge(*shiny), material("caramella", 0.18)), cs),
        colora(add("gommose", merge(*sugar), material("zucchero", 0.9)), cg),
        paint(add("filo", merge(*wire), material("zucchero_filato", 0.35)), "#f0dcd0"),
    ]


def glasses_futuristici(skin):
    """Visore unico trasparente: barra di metallo, luci azzurre, scritte a mezz'aria, blocchi laterali."""
    z = lambda x: 0.452 - 1.15 * x * x
    f = lambda pts, dz=0.0: [(x, y + DY, z(x) + dz) for x, y in pts]
    both = lambda pts: (pts, [(-x, y) for x, y in pts])

    def fitto(pts, passo=0.035):
        res = []
        for a, b in zip(pts, pts[1:]):
            k = max(1, round(math.dist(a, b) / passo))
            res += [(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k) for i in range(k)]
        return res + [pts[-1]]

    metal, dark, led = material("metallo_chiaro", 0.35, 0.5), material("metallo_scuro", 0.45, 0.3), material("luce", 0.3)
    b = next(n for n in led.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Emission Color"].default_value = (*srgb("#25c8ea"), 1)
    b.inputs["Emission Strength"].default_value = 0.55
    # Lente
    half = [(0, 0.115), (0.30, 0.115), (0.315, 0.09), (0.312, -0.02), (0.235, -0.085), (0.11, -0.092), (0.075, -0.05), (0.045, 0.012), (0, 0.020)]
    out = fitto(half, 0.03)
    out = out[:-1] + [(-x, y) for x, y in reversed(out)][:-1]
    lens = vetro([(x, y + DY) for x, y in out], z, 0.0, (1, 0.8, 0.6, 0.4, 0.2, 0.02))
    # Barra in alto con lo scalino al centro e sottobarra scura.
    top = fitto([(-0.325, 0.098), (-0.205, 0.128), (-0.085, 0.128), (-0.052, 0.104), (0.052, 0.104), (0.085, 0.128), (0.205, 0.128), (0.325, 0.098)])
    m, d, l = [listello(f(top), 0.011, 0.022, base=-0.008)], [], []
    d.append(listello(f([(-0.075, 0.128), (-0.04, 0.128), (0, 0.128), (0.04, 0.128), (0.075, 0.128)]), 0.013, 0.016, base=-0.010))
    for pts in both(fitto([(0.312, 0.088), (0.318, -0.022), (0.235, -0.088)])):
        d.append(listello(f(pts), 0.012, 0.020, base=-0.008))
    for pts in both(fitto([(0.302, 0.075), (0.304, -0.012)])):
        l.append(listello(f(pts), 0.0042, 0.006, base=0.010))
    for pts in both(fitto([(0.302, -0.032), (0.246, -0.077)])):
        l.append(listello(f(pts), 0.0055, 0.006, base=0.011))
    for pts in both(fitto([(0.105, 0.128), (0.198, 0.128), (0.265, 0.113)])):
        l.append(listello(f(pts), 0.0036, 0.005, base=0.013))
    l.append(listello(f([(-0.032, 0.104), (0, 0.104), (0.032, 0.104)]), 0.0036, 0.005, base=0.013))
    # Nasello a V illuminato.
    nose = fitto([(-0.068, -0.040), (-0.036, 0.022), (0.036, 0.022), (0.068, -0.040)], 0.03)
    d.append(listello(f(nose), 0.012, 0.022, base=-0.012))
    l.append(listello(f(nose), 0.0045, 0.005, base=0.009))
    for s in (-1, 1):
        # Blocchi, prese d'aria e stanghette spesse.
        d.append(scatola((s * 0.334, 0.045 + DY, 0.305), (0.030, 0.092, 0.070), 0.008, Matrix.Rotation(s * rad(28), 4, "Z")))
        for i in range(4):
            m.append(scatola((s * 0.350, 0.078 - i * 0.021 + DY, 0.303), (0.008, 0.008, 0.044), 0.002, Matrix.Rotation(s * rad(28), 4, "Z"), 1))
        d.append(tube([P(s * 0.336, 0.045 + DY, 0.29), P(s * 0.343, 0.035, 0.14), P(s * 0.342, 0.060, -0.02), P(s * 0.338, 0.030, -0.10), P(s * 0.324, -0.055, -0.145)], lambda t: 0.024 - 0.012 * smoothstep(0.1, 0.7, t), n=20, sides=8, flat=0.42, normal=P(1, 0, 0)))
        l.append(tube([P(s * 0.351, 0.045 + DY, 0.255), P(s * 0.3525, 0.036, 0.14), P(s * 0.350, 0.050, 0.03)], 0.0036, n=8, sides=5))
    # Scritte luminose sulla lente.
    h = []
    seg = lambda x0, y0, x1, y1, w=0.0013: h.append(listello(f(fitto([(x0, y0), (x1, y1)], 0.05)), w, 0.001, base=0.002, smuss=0))
    for r, w, a0, a1 in ((0.050, 0.0018, 20, 330), (0.038, 0.0012, 100, 400), (0.060, 0.0010, 200, 290)):
        h.append(listello(f([(-0.165 + cos(rad(a0 + (a1 - a0) * i / 18)) * r, 0.030 + sin(rad(a0 + (a1 - a0) * i / 18)) * r) for i in range(19)]), w, 0.001, base=0.002, smuss=0))
    seg(-0.115, 0.030, -0.060, 0.030)
    seg(-0.060, 0.030, -0.050, 0.060)
    rnd = random.Random(3)
    for x, y, rows, wmax in ((-0.285, 0.085, 4, 0.05), (-0.28, -0.03, 3, 0.04), (-0.17, -0.060, 2, 0.05), (0.215, 0.085, 5, 0.06), (0.12, -0.065, 2, 0.06), (0.245, -0.005, 3, 0.03)):
        for i in range(rows):
            a = x
            while a < x + wmax * rnd.uniform(0.6, 1):
                w = rnd.uniform(0.006, 0.016)
                seg(a, y - i * 0.010, a + w, y - i * 0.010, 0.0020)
                a += w + 0.004
    for x0, y0, x1, y1 in ((0.20, 0.098, 0.20, 0.045), (0.20, 0.045, 0.283, 0.045), (-0.045, 0.072, 0.045, 0.072), (-0.045, 0.048, 0.045, 0.048), (-0.045, 0.048, -0.045, 0.072), (0.045, 0.048, 0.045, 0.072)):
        seg(x0, y0, x1, y1)
    for i in range(8):
        seg(-0.036 + i * 0.010, 0.054, -0.036 + i * 0.010, 0.066, 0.0026)
    hud = add("lenti", merge(*h), material("luce_scritte", 0.4, 0, 0.75, "#8ff0ff"), smooth=False)
    glass = add("lenti", lens, material("vetro_azzurro", 0.06, 0, 0.32, "#8fd3df"))
    return [
        paint(add("barra", merge(*m), metal, smooth=False), "#a9aeb8"),
        paint(add("telaio", merge(*d), dark, smooth=False), "#3b3f4a"),
        paint(add("luci", merge(*l), led, smooth=False), "#4fdcf2"),
        paint(glass, "#ffffff"), paint(hud, "#ffffff"),
    ]


MASCHERA = [(0, 0.182), (0.10, 0.196), (0.20, 0.192), (0.275, 0.160), (0.315, 0.095), (0.318, 0.010), (0.290, -0.065), (0.215, -0.118), (0.140, -0.128), (0.085, -0.088), (0.045, -0.030), (0, -0.008)]


def maschera_sci(skin, at, prof, tinte, lente, half=MASCHERA):
    """Occhialone: guscio bombato, lente a specchio, gommapiuma che segue la pelle. `at` porta x,y,z locali nei punti."""
    out = chiusa(half + [(-x, y) for x, y in reversed(half[1:-1])], 72)
    nn = normali(out)
    z = lambda x: prof - 1.55 * x * x
    ax = (at(0, 0, 1) - at(0, 0, 0)).normalized()

    def floor(x, y):
        # Profondità locale della pelle sotto (x, y).
        hit = skin.tree.ray_cast(at(x, y, 1.0), -ax)
        return 1.0 - (hit[0] - at(x, y, 1.0)).length if hit[0] else None

    back = []
    for (x, y), (ex, ey) in zip(out, nn):
        k = 1.0
        q = None
        while q is None and k > 0.6:
            q = floor(x * k, y)
            k -= 0.03
        back.append(max(q if q is not None else 0.05, z(x) - 0.30))
    for _ in range(3):
        back = [(back[i - 1] + 2 * back[i] + back[(i + 1) % 72]) / 4 for i in range(72)]
    lens_e = -0.026
    frame, trim, foam = [], [], []
    for (x, y), (ex, ey), b in zip(out, nn, back):
        p = lambda e, d: at(x + ex * e, y + ey * e, d)
        zz = z(x)
        mid = zz + (b - zz) * 0.45
        frame.append([p(lens_e - 0.004, zz - 0.006), p(lens_e, zz + 0.004), p(lens_e + 0.008, zz + 0.011), p(-0.006, zz + 0.009), p(0.004, zz - 0.004), p(0.008, zz - 0.03), p(0.004, mid)])
        foam.append([p(-0.004, mid + 0.008), p(0.002, mid - 0.004), p(0.0, b + 0.02), p(-0.010, b + 0.004), p(-0.022, b - 0.012)])
    k = 0.026 / 0.16
    inner = [(x + ex * lens_e, y + ey * lens_e) for (x, y), (ex, ey) in zip(out, nn)]
    for _ in range(2):
        inner = [((inner[i - 1][0] + 2 * inner[i][0] + inner[(i + 1) % 72][0]) / 4, (inner[i - 1][1] + 2 * inner[i][1] + inner[(i + 1) % 72][1]) / 4) for i in range(72)]
    lens = vetro(inner, z, 0.012, (1.02, 0.9, 0.78, 0.65, 0.52, 0.4, 0.28, 0.15, 0.02), at)
    loc = lambda c: lente(c)
    return grid(frame, close_v=True), grid(foam, close_v=True), lens, out, z


def glasses_maschera_sci(skin):
    """Maschera da sci sugli occhi: guscio nero, lente a specchio rossa e arancio, fascia elastica."""
    at = lambda x, y, z: P(x * 0.985, y - 0.032, z)
    frame, foam, lens, out, z = maschera_sci(skin, at, 0.492, None, None)
    plast, rub, mir = material("plastica_opaca", 0.45), material("gommapiuma", 0.95), material("specchio", 0.10, 0.15)
    stops = [srgb(c) for c in ("#b8860f", "#e9b51e", "#e0621a", "#a81f1c", "#4a1526", "#3a1230")]

    def shade(c, n):
        x, y = abs(c.x), c.y + 0.032
        t = lerp_table([(0, 4.6), (0.05, 4.4), (0.10, 3.1), (0.16, 2.1), (0.22, 1.2), (0.27, 0.6), (0.31, 0)], x)
        t = t + (3.0 - t) * smoothstep(-0.02, -0.09, y) * 0.8
        i = min(4, int(t))
        col = mix(stops[i], stops[i + 1], t - i)
        col = mix(col, srgb("#e01818"), smoothstep(-0.03, -0.09, y) * smoothstep(0.25, 0.1, x) * 0.8)
        # Riflessi: macchia rosa a destra, fascia arancio a sinistra.
        g = smoothstep(1.0, 0.25, math.hypot((c.x - 0.115) / 0.095, (y - 0.135) / 0.075))
        h = smoothstep(1.0, 0.3, math.hypot((c.x + 0.175) / 0.05, (y - 0.08) / 0.14)) * 0.55
        return mix(mix(col, srgb("#ffb8a0"), g * 0.85), srgb("#ff9a30"), h)

    parts = [
        paint(add("guscio", frame, plast), lambda c, n: mix(srgb("#2f2d33"), srgb("#55525a"), smoothstep(-0.2, 0.9, n.z) * 0.6)),
        paint(add("gommapiuma", foam, rub), "#232126"),
        paint(add("lente", lens, mir), shade),
    ]
    # Attacchi e fascia sopra le orecchie.
    clips, y = [], 0.055 - 0.032
    for s in (-1, 1):
        clips.append(scatola((s * 0.322, y, 0.268), (0.030, 0.125, 0.085), 0.010, Matrix.Rotation(s * rad(12), 4, "Z")))
    parts.append(paint(add("attacchi", merge(*clips), plast), "#38363c"))
    band = cinghia(skin, ((0.32, y, 0.24), (-0.32, y, 0.24), (0, y + 0.03, -0.45)), 0.055, 0.012, 0.004, 64, tratto=((0.325, y, 0.25), (-0.325, y, 0.25)), extra=((0.328, y, 0.25), (-0.328, y, 0.25)))
    parts.append(paint(add("fascia", band, material("elastico", 0.9)), "#4b4a50"))
    return parts


def glasses_occhiali_sci(skin):
    """Occhialoni da sci portati sulla fronte: montatura arancio, lente iridescente, fascia nera."""
    th = rad(33)
    o = Vector((0, 0.375, 0.215))

    def at(x, y, z):
        # Piano inclinato come la fronte; z locale = distanza dalla pelle.
        y, z = y * 1.08 - 0.03, z
        return P(x * 1.02, o.y + y * cos(th) + z * sin(th), o.z - y * sin(th) + z * cos(th))

    frame, foam, lens, out, z = maschera_sci(skin, at, 0.155, None, None)
    plast, rub, mir = material("plastica_lucida", 0.25), material("gommapiuma", 0.95), material("specchio", 0.10, 0.15)
    inv = lambda c: (c.x / 1.02, ((c.y - o.y) * cos(th) - (c.z - o.z) * sin(th) + 0.03) / 1.08)

    def body(c, n):
        x, y = inv(c)
        return mix(srgb("#f2951a"), srgb("#e8431c"), smoothstep(0.10, 0.27, abs(x)))

    ring = [srgb(c) for c in ("#2f8f6a", "#2d6fa8", "#5b4a9c", "#8a4f8f", "#a08a35", "#4f8a5a")]

    def shade(c, n):
        x, y = inv(c)
        r = math.hypot(x / 0.30, (y - 0.06) / 0.17)
        t = min(4.99, r * 4.4 + 0.5 * sin(x * 9 + y * 14))
        t = max(0, t)
        col = mix(ring[int(t)], ring[int(t) + 1], t - int(t))
        g = smoothstep(1.0, 0.45, math.hypot((x - 0.125) / 0.075, (y - 0.02) / 0.075))
        return mix(col, srgb("#dff4f4") if y > 0.01 else srgb("#f3cdea"), g * 0.85)

    parts = [
        paint(add("guscio", frame, plast), body),
        paint(add("gommapiuma", foam, rub), "#2a2326"),
        paint(add("lente", lens, mir), shade),
    ]
    # Prese d'aria nere sotto e attacchi della fascia.
    clips, vents = [], []
    side = at(0.325, 0.045, z(0.32) - 0.06)
    for s in (-1, 1):
        clips.append(scatola((s * 0.335, side.z, -side.y), (0.034, 0.12, 0.075), 0.010, Matrix.Rotation(-th, 4, "X")))
    parts.append(paint(add("attacchi", merge(*clips), plast), "#3b363b"))
    S0 = (0.335, side.z, -side.y)
    band = cinghia(skin, (S0, (-S0[0], S0[1], S0[2]), (0, 0.02, -0.44)), 0.052, 0.016, 0.004, 64, tratto=(S0, (-S0[0], S0[1], S0[2])), extra=(S0, (-S0[0], S0[1], S0[2])))
    parts.append(paint(add("fascia", band, material("elastico", 0.9)), lambda c, n: mix(srgb("#2a282d"), srgb("#5d5a62"), smoothstep(0.05, 0.12, noise.noise(c * 16)))))
    return parts


def glasses_rotti(skin):
    """Montatura scura spaccata sul ponte: metà storta, lente destra incrinata a ragnatela."""
    z = lambda x: zlente(x, 0.430)
    pl = material("acetato_scuro", 0.35)
    shape = [(-0.128, 0.072), (-0.06, 0.098), (0.03, 0.102), (0.11, 0.086), (0.136, 0.055), (0.122, -0.02), (0.088, -0.090), (0.02, -0.112), (-0.055, -0.104), (-0.102, -0.055), (-0.130, 0.015)]
    sec = [(-0.011, -0.010), (-0.012, 0.006), (-0.006, 0.012), (0.009, 0.012), (0.014, 0.006), (0.014, -0.008), (0.008, -0.012)]
    frames, lenses = [], []

    def metà(s):
        base = chiusa([(s * (x + 0.172), y + DY + 0.004) for x, y in shape], 60)
        parts = [cerchio(base, sec, z)]
        parts.append(listello([(s * 0.285, 0.066 + DY, z(0.285) - 0.002), (s * 0.312, 0.070 + DY, z(0.31) - 0.004), (s * 0.334, 0.066 + DY, z(0.33) - 0.018), (s * 0.343, 0.062 + DY, z(0.33) - 0.045)], lambda t: 0.024 - 0.004 * t, 0.018, base=-0.008))
        parts.append(tube([P(s * 0.336, 0.062 + DY, z(0.33) - 0.02), P(s * 0.341, 0.056 + DY, 0.28), P(s * 0.340, 0.048, 0.08), P(s * 0.340, 0.062, -0.03), P(s * 0.336, 0.030, -0.10), P(s * 0.322, -0.06, -0.145)], lambda t: 0.020 - 0.009 * smoothstep(0, 0.6, t), n=22, sides=8, flat=0.42, normal=P(1, 0, 0)))
        # Mozzicone del ponte con le schegge.
        e = 0.010 if s < 0 else 0.018
        stub = tube([P(s * 0.060, 0.050 + DY, 0.426), P(s * 0.036, 0.066 + DY, 0.430), P(s * e, 0.070 + DY, 0.432)], lambda t: 0.0165 - 0.003 * t, n=6, sides=9)
        rnd = random.Random(5 + s)
        stub.verts.ensure_lookup_table()
        for v in stub.verts[-9:]:
            v.co.x -= s * rnd.uniform(-0.007, 0.012)
            v.co.z += rnd.uniform(-0.003, 0.003)
        parts.append(stub)
        for q in range(3):
            parts.append(tube([P(s * (e + 0.004), 0.061 + q * 0.009 + DY, 0.430 + 0.006 * (q == 1)), P(s * (e - 0.010 - 0.004 * q), 0.064 + q * 0.011 + DY, 0.434)], lambda t: 0.0042 * (1 - 0.85 * t), n=2, sides=4))
        return merge(*parts), vetro([(s * 0.172 + (x - s * 0.172) * 0.96, DY + (y - DY) * 0.96) for x, y in base], z, 0.010), base

    fl, ll, _ = metà(-1)
    fr, lr, base = metà(1)
    # Crepe: raggi dal punto d'urto e qualche corda tra un raggio e l'altro.
    c = Vector((0.192, 0.008 + DY))
    rnd = random.Random(11)
    zl = lambda x: z(x) + 0.0125
    rays, cr = [], []
    for i in range(12):
        a = 2 * math.pi * (i + rnd.uniform(-0.25, 0.25)) / 12
        d = Vector((cos(a), sin(a)))
        far = min(((Vector(p) - c).length for p in base if (Vector(p) - c).normalized().dot(d) > 0.985), default=0.09) * (0.97 if i % 3 else 0.72)
        per = Vector((-d.y, d.x))
        pts = [c + d * far * t + per * rnd.uniform(-0.006, 0.006) * (0 < t < 1) for t in (0, 0.22, 0.48, 0.74, 1.0)]
        rays.append(pts)
        cr.append(listello([(p.x, p.y, zl(p.x)) for p in pts], lambda t: 0.0030 * (1 - 0.65 * t), 0.0012, smuss=0))
    for i in range(12):
        for lv in (1, 2):
            if (i * 5 + lv * 3) % 7 < 4 - lv:
                a, b = rays[i][lv], rays[(i + 1) % 12][lv]
                cr.append(listello([(p.x, p.y, zl(p.x)) for p in (a, (a + b) / 2 - (a + b - 2 * c) * 0.06, b)], 0.0015, 0.001, smuss=0))
    # Schegge bianche nel punto d'urto.
    for i in range(0, 12, 2):
        a, b = rays[i][1], rays[(i + 1) % 12][1]
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(P(p.x, p.y, zl(p.x) + 0.001)) for p in (c + (a - c) * 0.1, a * 0.7 + c * 0.3, b * 0.6 + c * 0.4)])
        cr.append(bm)
    crack = merge(*cr)
    # La metà destra pende e sporge un po'.
    M = Matrix.Translation(P(0.335, 0.03, 0.30)) @ Matrix.Rotation(rad(5.5), 4, "Y") @ Matrix.Rotation(rad(-2), 4, "Z") @ Matrix.Translation(-P(0.335, 0.03, 0.30))
    for bm in (lr, crack):
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    bmesh.ops.transform(fr, matrix=M, verts=[v for v in fr.verts if -v.co.y > 0.27])
    f = paint(add("montatura", merge(fl, fr), pl), "#2b2430")
    g = paint(add("lenti", merge(ll, lr), material("vetro", 0.08, 0, 0.2, "#dfeaf0")), "#ffffff")
    k = paint(add("lenti", crack, material("crepe", 0.4, 0, 0.92, "#ffffff"), smooth=False), "#ffffff")
    return [f, g, k]


def glasses_maschera_v(skin):
    """Maschera di Guy Fawkes: guscio bianco, sopracciglia, baffi e pizzetto neri in rilievo."""
    top, bot = 0.292, -0.492
    hw = [(-0.50, 0.03), (-0.485, 0.075), (-0.45, 0.125), (-0.40, 0.178), (-0.32, 0.232), (-0.22, 0.268), (-0.10, 0.284), (0.05, 0.290), (0.16, 0.286), (0.23, 0.268), (0.292, 0.232)]
    NY, NX = 58, 54
    ys = [bot + (top - bot) * i / NY for i in range(NY + 1)]
    raw = []
    for y in ys:
        w = lerp_table(hw, y, soft=False)
        row = []
        for j in range(NX + 1):
            u = -1 + 2 * j / NX
            x = w * sin(u * math.pi / 2 * 0.94) / sin(math.pi / 2 * 0.94)
            q = skin.tree.ray_cast(P(x, max(-0.455, y), 3), Vector((0, 1, 0)))
            zz = -q[0].y if q[0] else None
            row.append([x, y, zz])
        # Dove il raggio non trova pelle: si prosegue il bordo.
        for side in (range(NX // 2, NX + 1), range(NX // 2, -1, -1)):
            last = 0.3
            for j in side:
                if row[j][2] is None or row[j][2] < last - 0.09:
                    row[j][2] = last - 0.03
                last = row[j][2]
        raw.append(row)
    # In basso di lato il raggio passa sotto la mascella e trova pelle lontana: lì il bordo resta vicino al mento.
    for r in raw:
        for p in r:
            p[2] = max(p[2], lerp_table([(-0.50, 0.24), (-0.40, 0.17), (-0.28, 0.06), (-0.18, -0.2)], p[1]))
    Z = [[p[2] for p in r] for r in raw]
    sm = [r[:] for r in Z]
    for _ in range(7):
        sm = [[(sm[i][j] * 4 + sm[max(0, i - 1)][j] + sm[min(NY, i + 1)][j] + sm[i][max(0, j - 1)] + sm[i][min(NX, j + 1)]) / 8 for j in range(NX + 1)] for i in range(NY + 1)]
    g = lambda x, y, cx, cy, sx, sy: math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2)

    def solco(x, y):
        # Piega del sorriso: dal naso, attorno allo zigomo, verso la mascella.
        pts = [(0.075, -0.150), (0.115, -0.165), (0.165, -0.195), (0.215, -0.235), (0.235, -0.30)]
        return min(math.dist((x, y), (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) for a, b in zip(pts, pts[1:]) for t in (0, 0.33, 0.66, 1))

    def rilievo(x, y):
        a = abs(x)
        d = 0.034 * g(a, y, 0.185, -0.105, 0.085, 0.062)  # zigomi
        d += 0.016 * g(a, y, 0.16, 0.085, 0.10, 0.035)  # arcata
        d -= 0.012 * g(a, y, 0.14, 0.010, 0.085, 0.040)  # orbita
        nose = smoothstep(0.075, -0.15, y) * smoothstep(-0.205, -0.17, y)
        d += (0.012 + 0.032 * nose) * math.exp(-((a / (0.026 + 0.018 * nose)) ** 2)) * smoothstep(0.13, 0.05, y) * smoothstep(-0.215, -0.175, y)
        d += 0.012 * g(a, y, 0.045, -0.165, 0.018, 0.018)  # narici
        d -= 0.016 * math.exp(-((solco(a, y) / 0.014) ** 2))
        d += 0.012 * g(a, y, 0.0, -0.315, 0.10, 0.018) + 0.020 * g(a, y, 0, -0.43, 0.07, 0.05)  # labbro e mento
        d -= 0.012 * math.exp(-(((y + 0.282) / 0.006) ** 2)) * smoothstep(0.095, 0.075, a)  # taglio della bocca
        return d

    rows = []
    for i, r in enumerate(raw):
        rows.append([P(x, y, max(sm[i][j], zz) + 0.018 + rilievo(x, y)) for j, (x, y, zz) in enumerate(r)])
    bm = grid(rows)
    for _ in range(1):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.35, use_axis_y=True)

    def eye(v):
        a, y = abs(v.co.x), v.co.z
        t = (a - 0.143) / 0.074
        yc = -0.010 + 0.010 * t  # angolo esterno più alto
        return abs(y - yc) - 0.034 * (1 - t * t) if abs(t) < 1.3 else 0.05

    cut_field(bm, eye)
    face = add("maschera", bm, material("smalto_bianco", 0.35))
    thin2 = sum(len(p.vertices) - 2 for p in face.data.polygons)
    apply(face, ("DECIMATE", {"ratio": min(1, 3000 / thin2)}))
    on = surface(face)
    # Bordo: spessore verso la pelle, solo sui contorni.
    bm = bmesh.new()
    bm.from_mesh(face.data)
    rim = [e for e in bm.edges if e.is_boundary]
    new = bmesh.ops.extrude_edge_only(bm, edges=rim)["geom"]
    for v in [v for v in new if isinstance(v, bmesh.types.BMVert)]:
        v.co += Vector((-0.10 * v.co.x if abs(v.co.x) > 0.2 else 0, 0.020, 0))
    bm.to_mesh(face.data)
    bm.free()
    for p in face.data.polygons:
        p.use_smooth = True
    white, pink, lil, dark = srgb("#f2efee"), srgb("#f2a3ad"), srgb("#cdb4cf"), srgb("#2a1a20")

    def skinny(c, n):
        a, y = abs(c.x), c.y
        k = mix(white, pink, 0.62 * smoothstep(1.0, 0.1, math.hypot((a - 0.205) / 0.062, (y + 0.115) / 0.055)))
        k = mix(k, lil, 0.55 * math.exp(-((solco(a, y) / 0.018) ** 2)))
        k = mix(k, pink, 0.35 * smoothstep(0.035, 0.0, abs(y + 0.300)) * smoothstep(0.10, 0.04, a))
        k = mix(k, dark, 0.95 * smoothstep(0.0055, 0.002, abs(y + 0.282)) * smoothstep(0.088, 0.075, a))
        return mix(k, lil, 0.35 * smoothstep(0.03, 0.0, eye_dist(a, y)))

    def eye_dist(a, y):
        t = (a - 0.143) / 0.074
        return max(0, abs(y + 0.010 - 0.010 * t) - 0.034 * max(0, 1 - t * t))

    paint(face, skinny)

    def striscia(pts, half, thick=0.010, n=20):
        """Pezzo nero bombato appoggiato alla maschera."""
        c = catmull([(x, y, 0) for x, y in pts], n)
        rows = []
        for i, p in enumerate(c):
            d = (c[min(n, i + 1)] - c[max(0, i - 1)]).normalized()
            s = Vector((d.y, -d.x, 0))
            h = max(0.0012, half(i / n))
            row = []
            for u, l in ((-1, -0.004), (-0.92, 0.55), (-0.45, 0.95), (0, 1), (0.45, 0.95), (0.92, 0.55), (1, -0.004)):
                q = p + s * h * u
                row.append(on(q.x, q.y, l * thick * (0.5 + 0.5 * min(1, h / 0.012)))[0])
            rows.append(row)
        return grid(rows)

    ink = []
    for s in (-1, 1):
        ink.append(striscia([(s * x, y) for x, y in ((0.052, 0.070), (0.085, 0.108), (0.135, 0.138), (0.19, 0.142), (0.232, 0.122), (0.255, 0.092))], lambda t: 0.0165 * smoothstep(0, 0.06, t) ** 0.5 * (1 - 0.95 * t**2.2)))
        ink.append(striscia([(s * x, y) for x, y in ((0.004, -0.212), (0.026, -0.236), (0.050, -0.256), (0.095, -0.258), (0.140, -0.257), (0.170, -0.244), (0.192, -0.216), (0.212, -0.178))], lambda t: (0.017 - 0.002 * t) * smoothstep(0, 0.05, t) ** 0.4 * (1 - smoothstep(0.72, 1, t) * 0.93), n=26))
    ink.append(striscia([(0, -0.322), (0, -0.35), (0, -0.39), (0, -0.43), (0, -0.470)], lambda t: lerp_table([(0, 0.030), (0.18, 0.017), (0.6, 0.026), (0.85, 0.018), (1, 0.004)], t), 0.013, n=18))
    black = paint(add("inchiostro", merge(*ink), material("lacca", 0.4)), lambda c, n: mix(srgb("#121114"), srgb("#3a383d"), max(0, noise.noise(Vector((c.x * 14, c.y * 90, 1))))))
    # Velo scuro dietro i fori degli occhi.
    veil = []
    for s in (-1, 1):
        o = [(s * 0.143 + cos(2 * math.pi * j / 28) * 0.084, -0.010 + sin(2 * math.pi * j / 28) * 0.042) for j in range(28)]
        veil.append(grid([[on(s * 0.143 + (x - s * 0.143) * k, -0.010 + (y + 0.010) * k, 0)[0] * 0 + P(s * 0.143 + (x - s * 0.143) * k, -0.010 + (y + 0.010) * k, -skin(x, y)[0].y * k + 0.345 * (1 - k) + 0.008) for x, y in o] for k in (1, 0.6, 0.02)], close_u=True))
        cap(veil[-1], ring_first=False, m=28)
    veil_o = paint(add("lenti", merge(*veil), material("vetro_ombra", 0.5, 0, 0.55, "#1a0e12")), "#ffffff")
    y = 0.045
    band = cinghia(skin, ((0.28, y, 0.10), (-0.28, y, 0.10), (0, y + 0.02, -0.44)), 0.022, 0.007, 0.002, 56, tratto=((0.285, y, 0.13), (-0.285, y, 0.13)))
    return [face, black, veil_o, paint(add("elastico", band, material("elastico", 0.9)), "#28262b")]


PIECES = {f.__name__: f for f in (
    hair_mossi, hair_spettinati, hair_super_saiyan, hair_tirati_indietro,
    glasses_arcobaleno, glasses_aviatore_scuri, glasses_benda_pirata, glasses_caramelle, glasses_futuristici,
    glasses_maschera_sci, glasses_maschera_v, glasses_occhiali_sci, glasses_rotti,
)}

# Le chiome più alte non stanno nel riquadro solito delle anteprime.
_preview = lib.preview


def _largo(path, centre, size, *a, **k):
    if os.path.basename(path) in ("hair_super_saiyan", "hair_spettinati"):
        centre, size = (0, 0.28, 0), 1.6
    if os.environ.get("VICINO"):  # per controllare i dettagli
        centre, size, k = (0, float(os.environ["VICINO"]), 0.0), 0.9, {"res": 800, "angles": (0, 35, 75, 180)}
    _preview(path, centre, size, *a, **k)


lib.preview = _largo

if __name__ == "__main__":
    run_testa(PIECES)
