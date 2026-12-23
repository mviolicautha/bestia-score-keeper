"""
Pezzi vecchi della testa rifatti con geometria vera: cappelli, capelli, occhiali, barba, bocca.

  blender -b -t 2 --factory-startup -P vecchi_vari.py -- <cartella-uscita> <cartella-anteprime|-> [pezzo …]

Attrezzi in prestito da cappelli.py (mappa, guscio…), capelli_occhiali.py (Cute, ciocca, cerchio…). Le stampe le
disegna stampe/vecchi_vari/disegna.mjs.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib  # noqa: E402

_ao, _vista = lib.bake_ao, lib.preview
import capelli_occhiali as K  # noqa: E402
from cappelli import (applica, app, arrotondato, bombato, curva, figura, guscio, liscia, macchie, mappa, nastro, normale, ovoide, passi, poligono, quota, rilievo, solco, tab, telaio, unisci)  # noqa: E402
from lib import *  # noqa: E402,F403

TAU, PI = 2 * math.pi, math.pi
STAMPE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stampe", "vecchi_vari")
mix = lambda a, b, t: tuple(p + (q - p) * min(1, max(0, t)) for p, q in zip(a, b))
liscio = smoothstep


# ---------------------------------------------------------------- attrezzi

def capovolgi(o):
    """Faccia buona verso l'interno (fodere)."""
    for p in o.data.polygons:
        p.flip()
    return o


def bordatura(pos, uv, sezione, lim=(0, 1), chiuso=True, verso=1):
    """Profilo che corre su una superficie lungo i punti uv; sezione: (a di lato, b lungo la normale)."""
    n = len(uv)
    p = [pos(*q) for q in uv]
    nn = [normale(pos, u, v, lim) for u, v in uv]
    s = []
    for i in range(n):
        a, b = (p[(i - 1) % n], p[(i + 1) % n]) if chiuso else (p[max(0, i - 1)], p[min(n - 1, i + 1)])
        s.append(nn[i].cross((b - a).normalized()).normalized() * verso)
    return nastro(p, s, nn, sezione, chiuso)


def tonda(a, b, m=8, da=0.0, db=0.0):
    return [(da + a * math.cos(TAU * j / m), db + b * math.sin(TAU * j / m)) for j in range(m)]


def davanti(pos):
    """Campo in proiezione frontale: F(x, y) sulla metà davanti, `fuori` dietro."""
    def campo(F, fuori=-1.0, z0=0.0):
        def f(u, v):
            c = app(pos(u, v))
            return F(c.x, c.y) if c.z > z0 else fuori
        return f
    return campo


def giro_bordo(F, centro, n, r1=1.2):
    """Contorno F = 0 di una figura stellata attorno a `centro`: n punti (x, y)."""
    out = []
    for i in range(n):
        a = TAU * i / n
        lo, hi = 0.0, r1
        for _ in range(26):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if F(centro[0] + math.sin(a) * m, centro[1] + math.cos(a) * m) > 0 else (lo, m)
        out.append((centro[0] + math.sin(a) * lo, centro[1] + math.cos(a) * lo))
    return out


def su_fronte(pos, x, y, lim=(0, 1)):
    """(u, v) del punto della superficie che da davanti si vede in (x, y)."""
    u, v = x, (lim[0] + lim[1]) / 2
    for _ in range(40):
        c = app(pos(u, v))
        e = 1e-3
        cu, cv = app(pos(u + e, v)), app(pos(u, min(lim[1], v + e)))
        a, b, c2, d = (cu.x - c.x) / e, (cv.x - c.x) / e, (cu.y - c.y) / e, (cv.y - c.y) / e
        det = a * d - b * c2
        if abs(det) < 1e-9:
            break
        dx, dy = x - c.x, y - c.y
        u += max(-0.15, min(0.15, (d * dx - b * dy) / det))
        v = min(lim[1], max(lim[0], v + max(-0.08, min(0.08, (a * dy - c2 * dx) / det))))
    return u, v


def uv_mappa(o, f):
    """UV da una formula f(punto app, centro della faccia) -> (u, v)."""
    me = o.data
    l = me.uv_layers.new(name="UVMap")
    co = [app(v.co) for v in me.vertices]
    for p in me.polygons:
        c = sum((co[i] for i in p.vertices), Vector()) / len(p.vertices)
        for li, vi in zip(p.loop_indices, p.vertices):
            l.data[li].uv = f(co[vi], c)
    return o


def stampa(nome, rough):
    m = bpy.data.materials.get("stampa_" + nome)
    return m or image_material("stampa_" + nome, os.path.join(STAMPE, f"stampa_{nome}.png"), rough)


def fondi(o, voxel, tris, giri=5, fattore=0.5):
    """Volumi che si toccano -> un solo solido coi raccordi morbidi."""
    apply(o, ("REMESH", {"mode": "VOXEL", "voxel_size": voxel}), ("SMOOTH", {"iterations": giri, "factor": fattore}))
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris:
        apply(o, ("DECIMATE", {"ratio": tris / n}))
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def palla(c, r, e=1.0, giro=None, U=16, V=9):
    """Ellissoide come bmesh, poli sull'asse x."""
    f = ovoide(c, r, (e, e), giro)
    bm = grid([[f(TAU * j / U, max(1e-3, min(1 - 1e-3, i / V))) for j in range(U)] for i in range(V + 1)], close_u=True)
    return cap(bm, m=U)


def ruota(x=0, y=0, z=0):
    """Rotazione negli assi dell'app, gradi."""
    r = math.radians
    return Matrix.Rotation(r(z), 3, "Z") @ Matrix.Rotation(r(y), 3, "Y") @ Matrix.Rotation(r(x), 3, "X")


class Involucro:
    """Testa e collo avvolti da una stoffa tesa: pos(u, v), v da 0 (collo, y0) a 1 (cima)."""

    A, N = 60, 44

    def __init__(self, skin, y0, su, orecchie=1.0, collo=0.18, giri=2, meta=0.52):
        self.y0, self.meta = y0, meta
        A, N = self.A, self.N
        t = []
        for j in range(N + 1):
            r = []
            for i in range(A):
                u = TAU * i / A
                c, d = self.raggio(u, j / N)
                h = skin.tree.ray_cast(P(*c) + d * 2, -d)[0]
                x = (h - P(*c)).length if h else 0.0
                if c[1] < -0.30:  # il collo del corpo, centrato in z = -0,12
                    dz, k = -0.12 - c[2], math.cos(u)
                    b = dz * k
                    x = max(x, b + math.sqrt(max(0, b * b - dz * dz + collo * collo)))
                g = abs(math.degrees(math.remainder(u, TAU)))
                if h and 70 < g < 128 and -0.25 < c[1] + d.z * 0.3 < 0.14:
                    x = min(x, 0.315 + (x - 0.315) * orecchie) + 0.017 * (x > 0.35)
                r.append(x)
            t.append(r)
        # Un passo di allargamento: la stoffa scavalca orecchie e naso, non li segue.
        t = [[max(r[i], r[i - 1], r[(i + 1) % A]) for i in range(A)] for r in t]
        t = [[max(t[j][i], t[max(0, j - 1)][i], t[min(N, j + 1)][i]) for i in range(A)] for j in range(N + 1)]
        base = t
        for _ in range(giri):
            s = [[(2 * r[i] + r[i - 1] + r[(i + 1) % A]) / 4 for i in range(A)] for r in t]
            s = [[(2 * s[j][i] + s[max(0, j - 1)][i] + s[min(N, j + 1)][i]) / 4 for i in range(A)] for j in range(N + 1)]
            t = [[max(s[j][i], base[j][i]) for i in range(A)] for j in range(N + 1)]
        t = [[(2 * r[i] + r[i - 1] + r[(i + 1) % A]) / 4 for i in range(A)] for r in t]
        self.t = [[(2 * t[j][i] + t[max(0, j - 1)][i] + t[min(N, j + 1)][i]) / 4 + su for i in range(A)] for j in range(N + 1)]

    def raggio(self, u, v):
        if v < self.meta:
            y = self.y0 + (0.05 - self.y0) * v / self.meta
            return (0, y, tab([(-0.70, -0.12), (-0.50, -0.09), (-0.30, -0.05), (0.05, -0.04)], y)), P(math.sin(u), 0, math.cos(u))
        e = (v - self.meta) / (1 - self.meta) * PI / 2 * 0.9995
        return (0, 0.05, -0.04), P(math.sin(u) * math.cos(e), math.sin(e), math.cos(u) * math.cos(e))

    def __call__(self, u, v):
        A, N, t = self.A, self.N, self.t
        v = min(1, max(0, v))
        j, k = v * N, (u % TAU) / TAU * A
        i, j0 = int(k), min(N - 1, int(j))
        riga = lambda q: curva([[q[(i + o) % A]] for o in (-1, 0, 1, 2)], 1 + k - i)[0]
        r = curva([[riga(t[min(N, max(0, j0 + o))])] for o in (-1, 0, 1, 2)], 1 + j - j0)[0]
        c, d = self.raggio(u, v)
        return P(*c) + d * r


# ---------------------------------------------------------------- cappelli

def hat_helmet_moto(skin):
    """Casco jet nero opaco: calotta, profilo di gomma, imbottitura, guanciali, cinturino con fibbia, bottoni."""
    opaco, gomma, tela = material("plastica_opaca", 0.48), material("gomma", 0.7), material("imbottitura", 0.85)
    base = guscio([(-0.36, 0.40, -0.36, 0.450, -0.36, 0.40), (-0.20, 0.465, -0.20, 0.482, -0.20, 0.455), (0.0, 0.495, 0.0, 0.498, 0.0, 0.490), (0.20, 0.505, 0.20, 0.492, 0.20, 0.508), (0.38, 0.480, 0.38, 0.450, 0.38, 0.485), (0.53, 0.390, 0.53, 0.366, 0.53, 0.405), (0.64, 0.245, 0.64, 0.230, 0.64, 0.255), (0.70, 0, 0.70, 0, 0.70, 0)])
    k = 0.48
    # Bordo libero (mezzo): fronte, tempia, guancia, sotto, nuca. a = u * k
    mezzo = [(0.0, 0.350), (0.16, 0.348), (0.30, 0.330), (0.40, 0.285), (0.462, 0.200), (0.492, 0.080), (0.510, -0.080), (0.522, -0.220), (0.545, -0.300), (0.600, -0.335), (0.72, -0.342), (0.90, -0.325), (1.10, -0.285), (1.30, -0.262), (PI * k, -0.255)]
    fino = [tuple(c)[:2] for c in catmull([(a, y, 0) for a, y in mezzo], 60)]
    dentro = poligono([(-0.4, 0.350)] + fino + [(1.8, -0.255), (1.8, 1.2), (-0.4, 1.2)], 0, True)
    campo = lambda u, v: dentro(u * k, base(u, v).z)
    us = sorted(set(round(x, 5) for x in passi(-PI, PI, 44) + passi(-1.2, 1.2, 40)))
    out = [mappa("calotta", opaco, us, passi(0, 1, 18), base, "#2a292d", campo=campo)]
    out.append(capovolgi(mappa("fodera", tela, passi(-PI, PI, 32), passi(0, 0.97, 10), rilievo(base, lambda u, v, c: -0.045), "#1d1b1f", campo=lambda u, v: campo(u, v) - 0.004)))
    giro = [(a / k, y) for a, y in fino[:-1]] + [(2 * PI - a / k, y) for a, y in reversed(fino[1:])]
    uv = [(u, quota(base, math.remainder(u, TAU), y)) for u, y in giro]
    fronte = lambda u: liscio(0.95, 0.4, abs(math.remainder(u, TAU)))
    prof = bordatura(base, uv, tonda(0.017, 0.019, 9, db=-0.006))
    # Il profilo davanti è più grosso, a visierina.
    out.append(paint(add("bordo", prof, gomma), "#1a191c"))
    vis = [q for q in uv if fronte(q[0]) > 0.02]
    vis.sort(key=lambda q: math.remainder(q[0], TAU))
    m = len(vis)
    righe = []
    for i, (u, v) in enumerate(vis):
        t = math.sin(PI * i / (m - 1)) ** 0.5
        p, n = base(u, v), normale(base, u, v, (0, 1))
        d = (n * 0.75 + P(0, -0.65, 0)).normalized()
        e = d.cross(P(math.cos(u), 0, -math.sin(u))).normalized()
        e = e if e.z > 0 else -e
        righe.append([p + e * 0.030 * t - d * 0.012] + [p + d * a * t + e * b for a, b in ((0.012, 0.024 * t), (0.032, 0.012), (0.036, 0.0), (0.030, -0.010), (0.0, -0.018))] + [p - d * 0.03 - e * 0.012])
    out.append(paint(add("visiera", cap(grid(righe, close_u=True), m=7), opaco), "#2a292d"))
    # Imbottitura: salsiccia lungo l'apertura e guanciali a cuscino.
    imb = [bordatura(base, uv, tonda(0.030, 0.026, 8, da=0.0, db=-0.040))]
    for s in (-1, 1):
        f = ovoide((s * 0.392, -0.085, 0.090), (0.070, 0.225, 0.115), (0.5, 0.7), goccia=0.12)
        imb.append(cap(grid([[f(TAU * j / 22, min(0.999, max(0.001, i / 10))) for j in range(22)] for i in range(11)], close_u=True), m=22))
    out.append(paint(add("imbottitura", merge(*imb), tela), lambda c, n: srgb("#262428")))
    # Cinturino: due lati e il sottogola, fibbia ad anello, bottoni automatici.
    nst = [tube([P(s * 0.425, -0.27, 0.00), P(s * 0.385, -0.345, 0.04), P(s * 0.29, -0.425, 0.12), P(s * 0.16, -0.492, 0.215), P(0, -0.514, 0.255)], 0.021, n=20, sides=8, flat=0.32, normal=P(s * 0.7, -0.7, 0.1)) for s in (-1, 1)]
    out.append(paint(add("cinturino", merge(*nst), material("nastro", 0.85)), "#23222b"))
    metallo = material("metallo", 0.35, 0.6)
    c, d = P(0.232, -0.460, 0.166), (P(0.16, -0.492, 0.215) - P(0.29, -0.425, 0.12)).normalized()
    n = P(0.62, -0.75, 0.25)
    n = (n - d * n.dot(d)).normalized()
    b = n.cross(d)
    an = grid([[c + n * 0.008 + d * x * (1 + 0.28 * a) + b * y * (1 + 0.28 * a) + n * 0.005 * q for a, q in ((-1, 0), (0, 1), (1, 0), (0, -1))] for x, y in ((0.018, 0.024), (0.018, -0.024), (-0.018, -0.024), (-0.018, 0.024))], close_u=True, close_v=True)
    perno = tube([c + n * 0.012 + b * 0.026, c + n * 0.012 - b * 0.026], 0.004, n=2, sides=6)
    bott = [lathe([(0.021, -0.012), (0.021, 0.004), (0.016, 0.009), (0, 0.009)], (s * 0.490, y, z), (s, 0.05, 0.12), 14) for s in (-1, 1) for y, z in ((0.02, 0.02), (-0.13, 0.03))]
    out.append(paint(add("fibbia", merge(an, perno), metallo), "#8f8b92"))
    out.append(paint(add("bottoni", merge(*bott), gomma), "#141316"))
    return out


def hat_carbon_helmet(skin):
    """Integrale in carbonio a spina di pesce, visiera nera lucida, prese d'aria, perni, chiusura al collo."""
    carbonio, lucido, gomma = stampa("carbonio", 0.28), material("visiera", 0.08), material("gomma", 0.7)
    base = guscio([(-0.525, 0.390, -0.505, 0.310, -0.480, 0.295), (-0.44, 0.505, -0.42, 0.382, -0.40, 0.395), (-0.30, 0.570, -0.28, 0.438, -0.26, 0.455), (-0.10, 0.578, -0.08, 0.462, -0.06, 0.500), (0.12, 0.545, 0.12, 0.466, 0.12, 0.525), (0.32, 0.470, 0.32, 0.430, 0.33, 0.500), (0.48, 0.350, 0.48, 0.335, 0.49, 0.395), (0.59, 0.200, 0.59, 0.190, 0.595, 0.225), (0.646, 0, 0.646, 0, 0.646, 0)])
    k = 0.5
    vis = poligono(liscia([(0.0, 0.272), (0.34, 0.266), (0.60, 0.242), (0.70, 0.195), (0.725, 0.09), (0.70, -0.03), (0.60, -0.105), (0.42, -0.155), (0.22, -0.200), (0.0, -0.226), (-0.22, -0.200), (-0.42, -0.155), (-0.60, -0.105), (-0.70, -0.03), (-0.725, 0.09), (-0.70, 0.195), (-0.60, 0.242), (-0.34, 0.266)]))
    visf = lambda u, v: vis(u * k, base(u, v).z)
    alte = poligono([(0.302, 0.512), (0.290, 0.440), (0.165, 0.343), (0.112, 0.326), (0.153, 0.416)], 0.004, True)
    basse = poligono([(0.095, -0.262), (0.245, -0.205), (0.290, -0.215), (0.215, -0.300), (0.110, -0.318)], 0.004, True)
    centro = poligono([(0.068, -0.268), (0.055, -0.318), (-0.055, -0.318), (-0.068, -0.268)], 0.004)
    F = davanti(base)
    prese = lambda x, y: max(alte(x, y), basse(x, y), centro(x, y))

    def forma(u, v, c):
        d = 0.0
        # Nervature in cima, labbro attorno alla visiera, mento a cuneo.
        d += 0.015 * math.exp(-(((abs(c.x) - 0.165) / 0.020) ** 2)) * liscio(0.40, 0.50, c.y)
        q = vis(u * k, c.y)
        d += 0.010 * liscio(-0.045, -0.020, q) * liscio(0.0, -0.012, q)
        return d + 0.010 * math.exp(-((c.x / 0.05) ** 2)) * liscio(-0.32, -0.40, c.y) * (c.z > 0)

    us = sorted(set(round(x, 5) for x in passi(-PI, PI, 40) + passi(-1.5, 1.5, 44)))
    zp = F(prese)
    pel = lambda q, c, u, v: srgb("#29272b") if q & 1 else (1, 1, 1)
    scocca = mappa("scocca", carbonio, us, passi(0, 1, 26), rilievo(base, forma), pel, campo=lambda u, v: 0.030 - visf(u, v), zone=[zp])
    # Prese d'aria: cornice in rilievo e lamella al centro.
    cornici = []
    disegni = [[(s * x, y) for x, y in pt] for s in (-1, 1) for pt in ([(0.302, 0.512), (0.290, 0.440), (0.165, 0.343), (0.112, 0.326), (0.153, 0.416)], [(0.095, -0.262), (0.245, -0.205), (0.290, -0.215), (0.215, -0.300), (0.110, -0.318)])] + [[(0.068, -0.268), (0.055, -0.318), (-0.055, -0.318), (-0.068, -0.268)]]
    pelle = rilievo(base, forma)
    for pt in disegni:
        fitto = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for a, b in zip(pt, pt[1:] + pt[:1]) for t in (0.08, 0.5, 0.92)]
        cornici.append(bordatura(pelle, [su_fronte(base, x, y) for x, y in fitto], tonda(0.0085, 0.011, 6)))
        mx, my = sum(q[0] for q in pt) / len(pt), sum(q[1] for q in pt) / len(pt)
        lungo = max(pt, key=lambda q: math.dist(q, (mx, my)))
        dx, dy = (lungo[0] - mx) * 0.62, (lungo[1] - my) * 0.62
        cornici.append(bordatura(pelle, [su_fronte(base, mx + dx * t, my + dy * t) for t in (-1, -0.5, 0, 0.5, 1)], tonda(0.007, 0.010, 6), chiuso=False))
    passo = 0.115  # quanto è largo un riquadro di 8 fili

    def uvs(c, m):
        q = Vector((c.x, c.y - 0.075, c.z - 0.02))
        r = q.length
        lon = math.atan2(q.z, q.y)
        lm = math.atan2(m.z - 0.02, m.y - 0.075)
        lon = lm + math.remainder(lon - lm, TAU)
        return abs(math.asin(max(-1, min(1, q.x / r)))) * 0.52 / passo, lon * 0.52 / passo
    out = [uv_mappa(scocca, uvs)]

    def vetro(q, c, u, v):
        # Riflessi verticali morbidi, come nel disegno.
        a = u * k
        g = 0.55 * math.exp(-(((a - 0.36) / 0.05) ** 2)) * liscio(-0.10, 0.20, c.y) + 0.35 * math.exp(-(((a + 0.47) / 0.07) ** 2)) + 0.12 * math.exp(-(((a + 0.20) / 0.03) ** 2))
        return mix(srgb("#0b0a0d"), srgb("#77757c"), g)
    spess = lambda u, v, c: 0.004 + bombato(vis(u * k, c.y), 0.016, 0.014)
    out.append(mappa("visiera", lucido, passi(-1.5, 1.5, 44), passi(0.28, 0.72, 16), rilievo(base, spess), vetro, campo=visf, livelli=(0.004, 0.014)))
    # Guarnizione scura sotto la visiera, bordo al collo, perni.
    giro = giro_bordo(lambda a, y: vis(a, y), (0, 0.03), 52)
    guar = bordatura(base, [(a / k, quota(base, a / k, y)) for a, y in giro], tonda(0.010, 0.010, 6))
    sotto = bordatura(base, [(TAU * i / 40, 0.004) for i in range(40)], tonda(0.016, 0.020, 8))
    perni = [lathe([(0.052, -0.010), (0.052, 0.014), (0.046, 0.022), (0.030, 0.024), (0.028, 0.019), (0, 0.019)], (s * 0.462, 0.075, 0.045), (s, 0.02, 0.16), 24) for s in (-1, 1)]
    piastra = []
    for s in (-1, 1):
        cu = lambda u, v, s=s: 0.125 - math.hypot(app(base(u, v)).z - 0.02, (app(base(u, v)).y - 0.075) * 0.9) if u * s > 0 else -1
        piastra.append(mappa("piastra", gomma, passi(0.9, 2.2, 16) if s > 0 else passi(-2.2, -0.9, 16), passi(0.3, 0.72, 14), rilievo(base, lambda u, v, c, cu=cu: -0.002 + bombato(cu(u, v), 0.012, 0.012)), "#1c1b1e", campo=cu, livelli=(0.004, 0.012)))
    out.append(unisci("piastre", piastra))
    out.append(paint(add("guarnizioni", merge(guar, sotto, *perni, *cornici), gomma), "#19181b"))
    # Fodera e gonnellino che chiude attorno al collo.
    inn = grid([[base(TAU * j / 32, 0.004) + (P(0, y, -0.10 * a) - Vector((base(TAU * j / 32, 0.004).x * a, base(TAU * j / 32, 0.004).y * a, 0))) for j in range(32)] for a, y in ((0.02, 0.0), (0.12, 0.012), (0.30, 0.035), (0.46, 0.075))], close_u=True)
    out.append(paint(add("collarino", inn, material("imbottitura", 0.85)), "#1a191c"))
    return out


def hat_jiad(skin):
    """Passamontagna nero: tessuto elastico su testa e orecchie, apertura sugli occhi, cuciture, collo arricciato."""
    tela = material("jersey", 0.92)
    inv = Involucro(skin, -0.665, 0.013, 1.0, 0.190, 3)
    occhi = poligono(liscia([(0.0, 0.196), (0.13, 0.202), (0.225, 0.196), (0.272, 0.150), (0.288, 0.060), (0.283, -0.030), (0.250, -0.082), (0.185, -0.090), (0.090, -0.052), (0.045, -0.022), (0.0, -0.012), (-0.045, -0.022), (-0.090, -0.052), (-0.185, -0.090), (-0.250, -0.082), (-0.283, -0.030), (-0.288, 0.060), (-0.272, 0.150), (-0.225, 0.196), (-0.13, 0.202)]))
    F = davanti(inv)
    campo = F(lambda x, y: -occhi(x, y), 1.0)
    # Cuciture: due sulla fronte che vanno indietro, due dal lato dell'occhio al collo.
    cuc_alto = lambda c: abs(c.x) - (0.215 + 0.03 * (0.45 - c.y))
    cuc_basso = lambda c: abs(c.x) - (0.205 + 0.35 * (c.y + 0.1) * (c.y < -0.1) * 0.35)

    def linea(c):
        a = abs(cuc_alto(c)) if c.y > 0.19 else 9
        b = abs(cuc_basso(c)) if c.y < -0.09 and c.z > 0 else 9
        return min(a, b)

    def pieghe(u, v, c):
        d = -0.006 * math.exp(-((linea(c) / 0.007) ** 2)) + 0.004 * math.exp(-(((linea(c) - 0.014) / 0.008) ** 2))
        # Collo: rotoli di stoffa; bordo dell'apertura appena rialzato.
        s = c.y + 0.05 * math.sin(u * 1.0 + 0.6) + 0.025 * noise.noise(c * 5)
        coll = liscio(-0.44, -0.52, c.y)
        d += coll * (0.022 + 0.013 * math.sin(s * 62) + 0.006 * noise.noise(c * 6)) * liscio(0.0, 0.07, v) + 0.018 * liscio(0.05, 0.0, v)
        d += 0.006 * noise.noise(c * 4.0) * liscio(-0.30, -0.42, c.y)
        o = -occhi(c.x, c.y) if c.z > 0 else 1
        return d + 0.008 * liscio(0.030, 0.014, o)

    def tinte(k, c, u, v):
        q = 1 - 0.55 * math.exp(-((linea(c) / 0.005) ** 2))
        pt = 0.25 * math.exp(-(((abs(linea(c)) - 0.013) / 0.003) ** 2)) * (math.sin(c.y * 260) > 0)
        o = -occhi(c.x, c.y) if c.z > 0 else 1
        orl = 1 - 0.45 * math.exp(-(((o - 0.024) / 0.0035) ** 2))
        return [x * q * orl * (1 - pt) * (1 + 0.10 * noise.noise(c * 30)) for x in srgb("#29282b")]
    us = [math.copysign(PI * abs(t) ** 1.25, t) for t in passi(-1, 1, 72)]
    vs = passi(0, 0.18, 14) + passi(0.18, 1, 30)[1:]
    zp = [lambda u, v: campo(u, v) - 0.024]
    return [mappa("passamontagna", tela, us, vs, rilievo(inv, pieghe), tinte, campo=campo, livelli=(0.007, 0.014, 0.030), spessore=0.016, solo_orlo=True, orlo="#201f22")]


def hat_muratozoo(skin):
    """Cappuccio bianco felpato che stringe il viso, con la punta lunga che si piega di lato."""
    felpa = material("felpa", 0.95)
    inv = Involucro(skin, -0.525, 0.020, 1.0, 0.19, 4)
    # Punta: centro, raggi di lato e davanti-dietro.
    gambo = [(0.0, 0.10, -0.045, 0.370, 0.430), (0.0, 0.26, -0.045, 0.345, 0.415), (0.010, 0.42, -0.055, 0.265, 0.320), (0.020, 0.56, -0.055, 0.180, 0.205), (0.005, 0.675, -0.045, 0.145, 0.150), (-0.060, 0.755, -0.030, 0.122, 0.122), (-0.170, 0.775, -0.012, 0.096, 0.096), (-0.300, 0.752, 0.005, 0.073, 0.073), (-0.410, 0.755, 0.015, 0.056, 0.056), (-0.490, 0.820, 0.020, 0.044, 0.044), (-0.530, 0.910, 0.020, 0.033, 0.033), (-0.550, 0.972, 0.020, 0.021, 0.021), (-0.556, 0.992, 0.020, 0.0, 0.0)]
    n = len(gambo) - 1

    def sweep(u, q):
        q = min(n, max(0, q))
        g, a, b = curva(gambo, q), curva(gambo, max(0, q - 0.05)), curva(gambo, min(n, q + 0.05))
        t = Vector((b[0] - a[0], b[1] - a[1], 0)).normalized()
        r = max(0, g[3]), max(0, g[4])
        s = Vector((t.y, -t.x, 0)) * math.sin(u) * r[0] + Vector((0, 0, 1)) * math.cos(u) * r[1]
        return P(g[0] + s.x, g[1] + s.y, g[2] + s.z)
    V0, V1 = 0.33, 0.52  # tra i due la testa diventa punta

    def pos(u, v):
        if v <= V0:
            return inv(u, v / V0 * 0.60)
        if v >= V1:
            return sweep(u, 1.9 + (n - 1.9) * (v - V1) / (1 - V1))
        t = (v - V0) / (V1 - V0)
        return inv(u, 0.60 + 0.20 * t).lerp(sweep(u, 0.2 + 1.7 * t), liscio(0, 1, t))
    viso = poligono(liscia([(0.0, 0.312), (0.13, 0.300), (0.240, 0.240), (0.315, 0.120), (0.335, -0.040), (0.325, -0.200), (0.265, -0.345), (0.150, -0.440), (0.0, -0.465), (-0.150, -0.440), (-0.265, -0.345), (-0.325, -0.200), (-0.335, -0.040), (-0.315, 0.120), (-0.240, 0.240), (-0.13, 0.300)]))
    k = 0.335
    campo = lambda u, v: -viso(u * k, app(pos(u, v)).y) if v < V1 else 1.0

    def pieghe(u, v, c):
        o = campo(u, v)
        d = 0.016 * liscio(0.055, 0.030, o) + 0.010 * noise.noise(c * 3.5)
        # Pieghe tese dove la punta si gira, cucitura dietro.
        t = (v - 0.46) / 0.54
        d += 0.009 * math.sin(c.y * 30 + c.x * 24 + 1.5 * math.sin(u)) * liscio(0.0, 0.10, t) * liscio(0.50, 0.25, t) * (0.6 + 0.4 * math.sin(u + 0.8))
        d -= 0.007 * math.exp(-((abs(abs(u) - PI) / 0.05) ** 2)) * liscio(0.9, 0.7, v)
        return d * liscio(1.0, 0.94, v)

    def tinte(k, c, u, v):
        o = campo(u, v)
        q = (1 - 0.14 * math.exp(-(((o - 0.052) / 0.005) ** 2))) * (1 + 0.035 * noise.noise(c * 38))
        return [x * q for x in srgb("#e6e4eb")]
    us = [math.copysign(PI * abs(t) ** 1.2, t) for t in passi(-1, 1, 60)]
    vs = passi(0, 0.42, 20) + passi(0.42, 1, 38)[1:]
    return [mappa("cappuccio", felpa, us, vs, rilievo(pos, pieghe), tinte, campo=campo, livelli=(0.012, 0.030, 0.055), spessore=0.035, solo_orlo=True, orlo="#dcd8e0")]


def hat_pumpkin(skin):
    """Zucca scavata: spicchi, apertura con la polpa chiara, interno scuro, picciolo contorto."""
    buccia, picc = material("buccia", 0.5), material("picciolo", 0.8)
    cz = 0.0
    N = 14

    def pos(u, v, giu=0.0):
        t = (v - 0.5) * PI
        c, s = math.cos(t), math.sin(t)
        c = max(0.0, c) ** 0.82
        s = math.copysign(abs(s) ** 0.95, s)
        # Spicchi: solchi stretti, più larghi e meno profondi verso l'equatore.
        g = abs(math.sin(N / 2 * (u + 0.13 + 0.05 * math.sin(2 * u + 1))))
        # Attorno all'apertura i solchi si spianano, così il taglio resta netto; dentro la zucca è liscia.
        w = liscio(1.0, 0.70, abs(math.remainder(u, TAU))) * liscio(0.18, 0.30, v) * liscio(0.88, 0.72, v)
        r = 1 - (0.085 * (1 - 0.72 * w) * (1 - g ** (0.55 + 0.5 * w)) if giu == 0 else 0.03) - giu
        # Conca del picciolo in alto e sotto.
        fossa = 0.115 * math.exp(-((c / 0.26) ** 2)) * (1 if s > 0 else 0.5)
        y = 0.035 + (0.585 - giu * 0.55) * s * (0.94 + 0.06 * (g if giu == 0 else 0.5)) - fossa * math.copysign(1, s)
        return P(0.725 * r * c * math.sin(u), y, cz + 0.655 * r * c * math.cos(u))
    bocca = poligono(liscia([(0.02, 0.412), (0.16, 0.392), (0.29, 0.318), (0.375, 0.195), (0.408, 0.020), (0.385, -0.150), (0.310, -0.290), (0.225, -0.362), (0.155, -0.385), (0.085, -0.418), (-0.03, -0.420), (-0.105, -0.395), (-0.205, -0.372), (-0.300, -0.300), (-0.380, -0.160), (-0.412, 0.020), (-0.380, 0.195), (-0.290, 0.318), (-0.15, 0.392)]))
    F = davanti(pos)
    campo = F(lambda x, y: -bocca(x, y), 1.0)
    A, B, C = srgb("#e8801c"), srgb("#f39a35"), srgb("#c25c10")

    def tinte(k, c, u, v):
        g = abs(math.sin(N / 2 * (u + 0.13 + 0.05 * math.sin(2 * u + 1)))) ** 0.6
        m = noise.fractal(Vector((c.x * 5, c.y * 2.2, c.z * 5)), 1.0, 2.0, 3)
        q = mix(mix(C, A, g), B, 0.35 * g + 0.45 * m)
        p = noise.noise(c * 17 + Vector((3, 1, 7)))
        return mix(q, C, liscio(0.42, 0.62, p) * 0.7)
    us = sorted(set(round(x, 5) for x in passi(-PI, PI, 84)))
    out = [mappa("buccia", buccia, us, passi(0.0, 1, 22), pos, tinte, campo=campo, livelli=(0.02,))]
    inn = mappa("interno", material("polpa", 0.8), passi(-PI, PI, 40), passi(0.02, 0.98, 14), lambda u, v: pos(u, v, 0.125), lambda k, c, u, v: mix(srgb("#8a3c12"), srgb("#d98336"), liscio(-0.05, 0.55, c.z)), campo=F(lambda x, y: -bocca(x, y) + 0.030, 1.0))
    out.append(capovolgi(inn))
    # Spessore della polpa: striscia dal taglio della buccia a quello dell'interno.
    dentro = lambda u, v: pos(u, v, 0.125)
    A0, A1 = giro_bordo(bocca, (0, 0), 90), giro_bordo(lambda x, y: bocca(x, y) - 0.030, (0, 0), 90)
    fuori = [pos(*su_fronte(pos, *q)) for q in A0]
    fondo = [dentro(*su_fronte(dentro, *q)) for q in A1]
    righe = [[a + P(0, 0, 0.001), a.lerp(b, 0.10) - (a - P(0, 0, a.y * -1)).normalized() * 0.006, a.lerp(b, 0.5) - (a - P(0, 0, -a.y)).normalized() * 0.010, b] for a, b in zip(fuori, fondo)]
    polpa = add("taglio", grid(righe, close_v=True), material("polpa", 0.8))
    if sum(f.normal.dot(P(0, 0, -f.center.y) - f.center) for f in polpa.data.polygons) < 0:
        polpa.data.flip_normals()
    out.append(paint(polpa, lambda c, n: mix(srgb("#e9a45c"), srgb("#f8d3a0"), 0.55 + 0.6 * noise.noise(c * 14))))
    # Picciolo a coste, con la base che si allarga e la punta tagliata.
    asse = [P(0.015, 0.505, 0.0), P(0.020, 0.600, 0.005), P(0.035, 0.690, 0.012), P(0.075, 0.770, 0.02), P(0.130, 0.803, 0.025), P(0.180, 0.790, 0.03)]
    c = catmull(asse, 18)
    righe = []
    for i, p in enumerate(c):
        t = i / 18
        d = (c[min(18, i + 1)] - c[max(0, i - 1)]).normalized()
        a = P(0, 0, 1)
        b = d.cross(a).normalized()
        r = tab([(0, 0.125), (0.10, 0.088), (0.28, 0.058), (0.6, 0.043), (0.85, 0.040), (1, 0.046)], t)
        righe.append([p + (a * math.cos(q) + b * math.sin(q)) * r * (1 + 0.20 * math.cos(5 * (q + t * 1.8))) for q in (TAU * j / 20 for j in range(20))])
    st = add("picciolo", cap(grid(righe, close_u=True), m=20), picc)
    taglio = c[-1]

    def verde(q, n):
        w = P(*q)
        i = min(range(19), key=lambda i: (c[i] - w).length)
        r = (w - c[i]).length / max(0.03, tab([(0, 0.125), (0.10, 0.088), (0.28, 0.058), (0.6, 0.043), (1, 0.046)], i / 18))
        g = mix(srgb("#4c5a26"), srgb("#93a052"), liscio(0.82, 1.2, r))
        return mix(srgb("#b7a86a"), g, liscio(0.0, 0.02, (w - taglio).length - 0.030)) if i > 16 else g
    out.append(paint(st, verde))
    return out


def dente(c, dir_, larg, alto, fuori, m=7):
    """Dente di peluche: cono panciuto con la punta tonda. dir_: verso della punta, fuori: normale (assi app)."""
    d = P(*dir_).normalized()
    f = P(*fuori)
    f = (f - d * f.dot(d)).normalized()
    b = d.cross(f)
    righe = []
    for t, r in ((-0.30, 0.80), (0.0, 1.0), (0.30, 0.86), (0.60, 0.55), (0.84, 0.27), (0.96, 0.12), (1.0, 0.02)):
        righe.append([P(*c) + d * alto * t + (b * math.cos(q) + f * math.sin(q) * 0.62) * larg * r for q in (TAU * j / m for j in range(m))])
    return cap(grid(righe, close_u=True), m=m)


def pinna(m, contorno, spess, n=5):
    """Pinna imbottita: contorno (x, y) nel piano locale di m, gonfia al centro e sottile al bordo."""
    k = len(contorno)
    cx, cy = sum(p[0] for p in contorno) / k, sum(p[1] for p in contorno) / k
    fronte = []
    for s in (1, -1):
        righe = []
        for i in range(n):
            t = i / n
            h = spess * math.sqrt(max(0, 1 - (1 - t) ** 2)) * s
            righe.append([m @ Vector((cx + (x - cx) * (1 - t), cy + (y - cy) * (1 - t), h)) for x, y in contorno])
        bm = grid(righe, close_u=True)
        bm.verts.ensure_lookup_table()
        bm.faces.new([bm.verts[i] for i in range((n - 1) * k, n * k)])
        fronte.append(bm)
    bm = merge(*fronte)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return bm


def hat_shark(skin):
    """Squalo di peluche: corpo blu, muso bianco che incornicia il viso, denti, occhi a palla, pinne, branchie."""
    peluche, lucido = material("peluche", 0.95), material("smalto", 0.15)
    pos = guscio([(-0.640, 0.330, -0.640, 0.330, -0.560, 0.300), (-0.600, 0.480, -0.590, 0.440, -0.520, 0.420), (-0.470, 0.590, -0.450, 0.530, -0.400, 0.520), (-0.250, 0.650, -0.230, 0.585, -0.200, 0.590), (0.000, 0.670, 0.000, 0.592, 0.000, 0.620), (0.220, 0.710, 0.220, 0.555, 0.220, 0.600), (0.400, 0.760, 0.420, 0.470, 0.420, 0.530), (0.560, 0.720, 0.580, 0.340, 0.580, 0.400), (0.675, 0.490, 0.685, 0.190, 0.685, 0.230), (0.722, 0.200, 0.722, 0.08, 0.722, 0.09), (0.728, 0, 0.728, 0, 0.728, 0)], cz=-0.02)
    bocca = poligono(liscia([(0.0, 0.392), (0.15, 0.372), (0.285, 0.300), (0.385, 0.180), (0.432, 0.020), (0.425, -0.160), (0.355, -0.335), (0.240, -0.450), (0.10, -0.500), (0.0, -0.508), (-0.10, -0.500), (-0.240, -0.450), (-0.355, -0.335), (-0.425, -0.160), (-0.432, 0.020), (-0.385, 0.180), (-0.285, 0.300), (-0.15, 0.372)]))
    muso = poligono(liscia([(0.0, 0.655), (0.10, 0.640), (0.21, 0.575), (0.33, 0.445), (0.445, 0.300), (0.520, 0.120), (0.548, -0.080), (0.525, -0.300), (0.440, -0.480), (0.300, -0.605), (0.12, -0.70), (-0.12, -0.70), (-0.300, -0.605), (-0.440, -0.480), (-0.525, -0.300), (-0.548, -0.080), (-0.520, 0.120), (-0.445, 0.300), (-0.33, 0.445), (-0.21, 0.575), (-0.10, 0.640)]))
    F = davanti(pos)
    campo = F(lambda x, y: -bocca(x, y), 1.0)
    zm = F(muso, -1.0)
    naso = lambda x, y: 0.020 - math.hypot((abs(x) - 0.115 - 0.25 * (y - 0.575)) / 0.75, (y - 0.575) * 0.62)
    zn = F(naso, -1.0)

    def forma(u, v, c):
        if c.z <= 0:
            return 0.0
        b, q = -bocca(c.x, c.y), muso(c.x, c.y)
        # Il bianco è un cuscino: si gonfia dalla cucitura e rientra verso i denti.
        d = 0.030 * liscio(-0.004, 0.045, q) - 0.007 * math.exp(-((q / 0.010) ** 2))
        return d - 0.012 * liscio(0.0, 0.02, naso(c.x, c.y))

    def tinte(k, c, u, v):
        g = 1 + 0.07 * noise.noise(c * 26)
        if k & 2:
            return srgb("#2f5f8f")
        if k & 1:
            return [x * g for x in srgb("#e9e7ef")]
        return [x * g for x in mix(srgb("#40719c"), srgb("#78a5cc"), 0.45 + 0.6 * noise.noise(c * 3.2) + 0.25 * c.y)]
    us = sorted(set(round(x, 5) for x in passi(-PI, PI, 36) + passi(-1.4, 1.4, 38)))
    out = [mappa("corpo", peluche, us, passi(0, 1, 23), rilievo(pos, forma), tinte, campo=campo, zone=[zm, zn])]
    # Bordo della bocca: rotolo bianco, poi gengiva e gola blu scuro.
    giro = [su_fronte(pos, x, y) for x, y in giro_bordo(bocca, (0, -0.05), 48)]
    out.append(paint(add("labbro", bordatura(rilievo(pos, forma), giro, tonda(0.036, 0.036, 8, db=-0.026)), peluche), "#e9e7ef"))
    inn = mappa("gola", peluche, passi(-PI, PI, 36), passi(0.02, 0.98, 14), rilievo(pos, lambda u, v, c: -0.075), lambda k, c, u, v: mix(srgb("#14283f"), srgb("#2c5c8c"), liscio(0.1, 0.6, c.z)), campo=F(lambda x, y: -bocca(x, y) + 0.055, 1.0))
    out.append(capovolgi(inn))
    # Denti: verso il centro della bocca.
    denti = []
    for x, y, l, h in ((0.0, 0.385, 0.066, 0.115), (0.135, 0.365, 0.058, 0.100), (0.252, 0.312, 0.052, 0.092), (0.345, 0.222, 0.045, 0.080), (0.405, 0.110, 0.036, 0.062), (0.095, -0.492, 0.060, 0.105), (0.232, -0.440, 0.058, 0.108), (0.338, -0.345, 0.052, 0.105)):
        for s in ((-1, 1) if x else (1,)):
            p = app(pos(*su_fronte(pos, s * x, y)))
            verso = Vector((-s * x * 0.75, -0.1 if y > 0 else 0.35, 0)) if abs(x) > 0.2 else Vector((-s * x * 0.35, -1 if y > 0 else 1, 0))
            verso.normalize()
            denti.append(dente((s * x, y, p.z - 0.018), verso, l, h, (0, 0, 1)))
    out.append(paint(add("denti", merge(*denti), material("feltro", 0.85)), "#f6f4f8"))
    # Occhi a palla con pupilla e riflesso.
    occ, pup, rif = [], [], []
    for s in (-1, 1):
        c = Vector((s * 0.372, 0.578, 0.330))
        occ.append(palla(c, (0.112, 0.112, 0.112), U=18, V=10))
        ax = Vector((s * 0.10, 0.0, 1)).normalized()
        cap_ = lambda a, r, dx=0, dy=0: [(r * math.sin(a * i / 5), r * math.cos(a * i / 5)) for i in range(5, -1, -1)]
        pup.append(lathe(cap_(0.62, 0.1145), c, ax, 24))
        rif.append(lathe(cap_(0.17, 0.1165), c, Vector((ax.x + 0.26, 0.24, 0.94)).normalized(), 12))
    out += [paint(add("occhi", merge(*occ, *rif), lucido), "#f4f2f6"), paint(add("pupille", merge(*pup), lucido), "#17151b")]
    # Pinne: dorsale, laterali, codina dietro; branchie ai lati.
    pin = []
    M = lambda c, x, y: Matrix((P(*x).normalized(), P(*y).normalized(), P(*x).normalized().cross(P(*y).normalized()))).transposed().to_4x4()
    def telaio_(c, x, y):
        m = M(c, x, y)
        m.translation = P(*c)
        return m
    dors = [t[:2] for t in catmull([(0.30, -0.06, 0), (0.18, 0.10, 0), (0.05, 0.255, 0), (-0.07, 0.315, 0), (-0.115, 0.27, 0), (-0.09, 0.15, 0), (-0.13, 0.03, 0), (-0.16, -0.09, 0)], 20)]
    pin.append(pinna(telaio_((0, 0.665, -0.04), (0, 0, 1), (0, 1, 0)), dors, 0.080))
    lat = [t[:2] for t in catmull([(-0.02, 0.15, 0), (0.09, 0.05, 0), (0.155, -0.10, 0), (0.165, -0.24, 0), (0.115, -0.275, 0), (0.03, -0.20, 0), (-0.05, -0.13, 0), (-0.09, 0.0, 0)], 15)]
    for s in (-1, 1):
        pin.append(pinna(telaio_((s * 0.610, -0.13, 0.05), (s, 0, -0.35), (0, 1, 0)), lat, 0.040, 4))
    coda = [t[:2] for t in catmull([(0.0, 0.10, 0), (0.12, 0.13, 0), (0.24, 0.24, 0), (0.275, 0.20, 0), (0.20, 0.03, 0), (0.24, -0.12, 0), (0.20, -0.15, 0), (0.10, -0.06, 0), (0.0, -0.09, 0)], 18)]
    pin.append(pinna(telaio_((0, -0.33, -0.55), (0, 0, -1), (0, 1, 0)), coda, 0.050, 4))
    out.append(paint(add("pinne", merge(*pin), peluche), lambda c, n: mix(srgb("#40719c"), srgb("#78a5cc"), 0.5 + 0.5 * noise.noise(c * 4))))
    br = []
    for s in (-1, 1):
        for i in range(3):
            u0 = s * (1.72 + 0.16 * i)
            br.append(bordatura(pos, [(u0 + s * 0.05 * math.sin(PI * t), quota(pos, u0, 0.20 - 0.17 * t)) for t in passi(0, 1, 6)], tonda(0.0095, 0.008, 6), chiuso=False))
    out.append(paint(add("branchie", merge(*br), peluche), "#27507c"))
    return out


def hat_chicken(skin):
    """Gallina di peluche: cupola bianca, cresta rossa, becco, bargigli, ali, zampe e codina."""
    pel, fel, luc = material("peluche", 0.95), material("feltro", 0.8), material("smalto", 0.15)
    pos = guscio([(0.250, 0.375, 0.235, 0.335, 0.215, 0.405), (0.262, 0.405, 0.245, 0.366, 0.225, 0.440), (0.330, 0.418, 0.315, 0.376, 0.300, 0.452), (0.440, 0.385, 0.430, 0.342, 0.430, 0.425), (0.560, 0.325, 0.560, 0.282, 0.560, 0.355), (0.670, 0.228, 0.670, 0.198, 0.670, 0.245), (0.745, 0.115, 0.745, 0.100, 0.745, 0.120), (0.768, 0, 0.768, 0, 0.768, 0)])

    def forma(u, v, c):
        cuc = min(abs(math.remainder(u - a, TAU)) for a in (0, 2.2, -2.2)) * math.cos(v * PI / 2) * 0.4
        return 0.006 * noise.noise(c * 7) * liscio(1, 0.9, v) - 0.005 * math.exp(-((cuc / 0.006) ** 2)) * liscio(0.25, 0.45, v)
    bianco = lambda c: [x * (1 + 0.06 * noise.noise(c * 34)) for x in srgb("#ecebf0")]
    out = [mappa("corpo", pel, passi(-PI, PI, 48), [0, 0.03, 0.08] + passi(0.14, 1, 15), rilievo(pos, forma), lambda k, c, u, v: bianco(c))]
    dentro = mappa("fodera", pel, passi(-PI, PI, 28), passi(0, 0.95, 8), rilievo(pos, lambda u, v, c: -0.030), "#c9c4d2")
    orlo = bordatura(pos, [(TAU * i / 40, 0.004) for i in range(40)], [(0.004, 0.008), (-0.012, 0.004), (-0.014, -0.022), (-0.006, -0.036), (0.012, -0.034)])
    out += [capovolgi(dentro), paint(add("orlo", orlo, pel), "#d9d5e0")]
    # Cresta: tre lobi uno dietro l'altro.
    cr = merge(palla((0, 0.800, 0.115), (0.060, 0.075, 0.075)), palla((0, 0.835, 0.0), (0.070, 0.120, 0.095)), palla((0, 0.785, -0.115), (0.058, 0.085, 0.080)), palla((0, 0.745, 0.0), (0.052, 0.055, 0.15)))
    rosso = lambda c, n: [x * (1 + 0.06 * noise.noise(c * 30)) for x in srgb("#d8262b")]
    out.append(paint(fondi(add("cresta", cr, fel), 0.011, 900, 4), rosso))
    # Becco in due metà, bargigli, occhi con riflesso.
    zf = lambda x, y: app(pos(*su_fronte(pos, x, y))).z
    z0 = zf(0, 0.535)
    bec = merge(palla((0, 0.553, z0 + 0.012), (0.074, 0.040, 0.078), giro=ruota(x=14)), palla((0, 0.524, z0 + 0.010), (0.064, 0.026, 0.062), giro=ruota(x=10)))
    out.append(paint(add("becco", bec, fel), "#eec02d"))
    barg = merge(*[palla((s * 0.028, 0.452, zf(0, 0.45) + 0.020), (0.030, 0.050, 0.026), giro=ruota(z=s * 14)) for s in (-1, 1)], palla((0, 0.485, zf(0, 0.48) + 0.020), (0.030, 0.026, 0.022)))
    out.append(paint(add("bargigli", barg, fel), rosso))
    oc = merge(*[palla((s * 0.112, 0.602, zf(s * 0.112, 0.602) - 0.004), (0.024, 0.029, 0.020), giro=ruota(y=s * 18)) for s in (-1, 1)])
    ri = merge(*[palla((s * 0.112 + 0.008, 0.613, zf(s * 0.112, 0.602) + 0.0135), (0.0065, 0.0075, 0.004), U=8, V=5) for s in (-1, 1)])
    out += [paint(add("occhi", oc, luc), "#2a1c1c"), paint(add("riflessi", ri, luc), "#ffffff")]
    # Ali a tre piume, codina a tre ciuffi.
    al = []
    for s in (-1, 1):
        g = lambda z: ruota(z=s * z)
        al += [palla((s * 0.385, 0.450, 0.03), (0.040, 0.120, 0.100), giro=g(24)), palla((s * 0.422, 0.372, 0.075), (0.034, 0.080, 0.042), giro=g(20)), palla((s * 0.430, 0.360, 0.015), (0.034, 0.085, 0.042), giro=g(22)), palla((s * 0.425, 0.375, -0.045), (0.032, 0.075, 0.040), giro=g(20))]
    for x, y, r in ((0, 0.52, 0), (-0.055, 0.485, 24), (0.055, 0.485, -24)):
        al.append(palla((x * 1.2, y - 0.03, -0.475), (0.040, 0.110, 0.045), giro=ruota(z=r) @ ruota(x=-28)))
    out.append(paint(fondi(add("ali", merge(*al), pel), 0.013, 1900, 3), lambda c, n: bianco(c)))
    # Zampe gialle che spuntano dal bordo.
    za = []
    for s in (-1, 1):
        a = Vector((s * 0.318, 0.262, 0.17))
        b = Vector((s * 0.352, 0.168, 0.225))
        za.append(tube([P(*a), P(*(a.lerp(b, 0.5))), P(*b)], 0.019, n=4, sides=9))
        for d in (-0.052, 0.0, 0.052):
            za.append(tube([P(*b), P(b.x + s * 0.02 + d * 0.6, b.y - 0.022, b.z + 0.028), P(b.x + s * 0.032 + d * 1.15, b.y - 0.034, b.z + 0.055)], lambda t: 0.014 + 0.008 * math.sin(PI * min(1, t * 0.9)), n=6, sides=8))
        za.append(palla(tuple(b), (0.024, 0.022, 0.024), U=10, V=6))
    out.append(paint(add("zampe", merge(*za), fel), lambda c, n: [x * (1 + 0.10 * noise.noise(c * 60)) for x in srgb("#ebb920")]))
    return out


def hat_nido(skin):
    """Nido di rametti intrecciati con il germano reale accovacciato dentro."""
    legno, piume = material("rametti", 0.9), material("piume", 0.7)
    rnd = random.Random(11)
    out = []
    # Fondo: ciambella scura che riempie tra un rametto e l'altro, e la conca.
    C = Vector((0, 0.410, -0.03))
    toro = lambda a, b, R=0.318, r=0.082, k=1.18: P(math.sin(a) * (R + r * math.cos(b)), C.y + r * k * math.sin(b), C.z + math.cos(a) * (R + r * math.cos(b)) * 1.06)
    fondo = grid([[toro(TAU * i / 36, TAU * j / 9) for j in range(9)] for i in range(36)], close_u=True, close_v=True)
    conca = cap(grid([[P(math.sin(TAU * i / 24) * r, y, C.z + math.cos(TAU * i / 24) * r * 1.06) for i in range(24)] for r, y in ((0.27, 0.42), (0.20, 0.485), (0.08, 0.487))], close_u=True), ring_first=False, m=24)
    out.append(paint(add("fondo", merge(fondo, conca), legno), lambda c, n: mix(srgb("#51361f"), srgb("#7b5530"), 0.5 + 0.7 * noise.noise(c * 22))))
    # Rametti: archi che seguono la ciambella con un'inclinazione a caso; qualcuno scappa fuori.
    rami, tinte = [], []
    pal = [srgb(c) for c in ("#6e4a2a", "#8f673b", "#b58a50", "#cfa567", "#7a5534", "#a07443")]
    for i in range(185):
        a0, b0 = rnd.uniform(0, TAU), rnd.uniform(-1.9, 2.5)
        lungo, giro = rnd.uniform(0.55, 1.25), rnd.uniform(-1.3, 1.3)
        fuga = rnd.random() < 0.28
        pts = []
        n = 5
        for k in range(n + 1):
            t = k / n
            su = 0.088 + rnd.uniform(-0.004, 0.012) + (0.055 * max(0, t - 0.6) / 0.4 if fuga else 0)
            pts.append(toro(a0 + lungo * (t - 0.5), b0 + giro * (t - 0.5) + 0.25 * math.sin(3 * t + i), r=su))
        r = rnd.uniform(0.0060, 0.0100)
        c = catmull(pts, n)
        if any(q.z < 0.345 and math.hypot(q.x, q.y - 0.03) < 0.335 for q in c):
            continue  # finirebbe nella fronte
        bm = tube(c, lambda t: r * (1 - 0.45 * abs(2 * t - 1) ** 3), n=n, sides=3, caps=False)
        rami.append(bm)
        q = pal[rnd.randrange(6)]
        tinte += [q] * len(bm.verts)
    out.append(K.colora(add("rametti", merge(*rami), legno), tinte))

    # Anatra: corpo, collo e testa in un solo giro di anelli lungo una spina, girata verso destra e un po' avanti.
    giro = Matrix.Rotation(math.radians(-28), 3, "Y")
    O = Vector((0.0, 0.585, -0.02))
    G = 1.14  # più grande della spina scritta qui sotto

    def L(x, y, z=0.0):  # x: avanti nell'anatra, y: su, z: di fianco
        return O + giro @ Vector((x, y, z)) * G
    B = lambda *q: P(*L(*q))
    spina = [(-0.285, 0.105, 0.0, 0.0), (-0.262, 0.090, 0.022, 0.030), (-0.205, 0.045, 0.062, 0.080), (-0.110, 0.008, 0.098, 0.128), (0.000, -0.004, 0.112, 0.142), (0.095, 0.005, 0.110, 0.130), (0.158, 0.050, 0.094, 0.100), (0.168, 0.115, 0.066, 0.068), (0.160, 0.170, 0.057, 0.057), (0.166, 0.215, 0.072, 0.068), (0.178, 0.262, 0.081, 0.074), (0.176, 0.310, 0.066, 0.060), (0.170, 0.340, 0.034, 0.032), (0.168, 0.350, 0.0, 0.0)]
    righe = []
    m, n = 16, 30
    for i in range(n + 1):
        q = i / n * (len(spina) - 1)
        a, b, c = curva(spina, q), curva(spina, max(0, q - 0.1)), curva(spina, min(len(spina) - 1, q + 0.1))
        t = Vector((c[0] - b[0], c[1] - b[1])).normalized()
        nn = Vector((-t.y, t.x))
        righe.append([B(a[0] + nn.x * math.cos(w) * max(0, a[2]), a[1] + nn.y * math.cos(w) * max(0, a[2]), math.sin(w) * max(0, a[3])) for w in (TAU * j / m for j in range(m))])
    inv = giro.transposed()

    def loc(c):
        return inv @ (c - O) / G
    verde, bruno, petto, grigio, crema = (srgb(c) for c in ("#3f7d4a", "#8d7a62", "#8a5a41", "#a99b8f", "#e6ddcf"))

    def manto(c, nn):
        q = loc(c)
        if q.y > 0.13 and q.x > 0.05:  # testa e collo
            k = mix(bruno, srgb("#b7a589"), 0.5 + 0.6 * noise.noise(c * 14))
            k = mix(k, verde, liscio(0.272, 0.300, q.y + 0.25 * (0.17 - q.x)))
            return mix(crema, k, liscio(0.143, 0.158, q.y + 0.10 * (q.x - 0.16)))
        k = mix(grigio, petto, liscio(-0.02, 0.09, q.x + 0.3 * q.y))
        # Squame leggere sul petto, coda più scura.
        k = mix(k, [x * 0.72 for x in k], 0.5 * liscio(0.2, 0.9, math.sin(q.x * 95 + math.sin(q.z * 70)) * math.sin(q.y * 95)))
        return mix(k, srgb("#6b5f58"), liscio(-0.17, -0.25, q.x))
    corpo = grid(righe, close_u=True)
    bmesh.ops.remove_doubles(corpo, verts=corpo.verts, dist=1e-5)
    parti = [paint(add("anatra", corpo, piume), manto)]
    # Ali: gocce appoggiate ai fianchi, con tre file di penne dipinte e la coda a ventaglio.
    ali = []
    for s in (-1, 1):
        for x, y, z, dx, dy, r in ((-0.045, 0.030, 0.118, 0.130, 0.072, 8), (-0.125, 0.052, 0.092, 0.105, 0.046, 20), (-0.170, 0.075, 0.066, 0.090, 0.030, 28)):
            f = ovoide((0, 0, 0), (dx * G, dy * G, 0.028))
            R = giro @ Matrix.Rotation(math.radians(s * 12), 3, "Y") @ Matrix.Rotation(math.radians(-r), 3, "Z")
            c = L(x, y, s * z)
            ali.append(cap(grid([[P(*(c + R @ app(f(TAU * j / 10, min(0.999, max(0.001, i / 8)))))) for j in range(10)] for i in range(9)], close_u=True), m=10))
    for k, w in enumerate((-0.035, 0.0, 0.035)):
        c = L(-0.275, 0.120, w)
        R = giro @ Matrix.Rotation(math.radians(-48), 3, "Z")
        f = ovoide((0, 0, 0), (0.068, 0.020, 0.027))
        ali.append(cap(grid([[P(*(c + R @ app(f(TAU * j / 8, min(0.999, max(0.001, i / 6)))))) for j in range(8)] for i in range(7)], close_u=True), m=8))

    def penne(c, nn):
        q = loc(c)
        k = mix(srgb("#7d706a"), srgb("#c0b3a6"), 0.5 + 0.5 * math.sin((q.x * 1.0 + 0.35 * math.cos(q.y * 60) * 0.05) * 105))
        return mix(k, srgb("#5a4f4d"), liscio(-0.20, -0.29, q.x))
    parti.append(paint(add("ali", merge(*ali), piume), penne))
    # Becco piatto, occhi.
    be = []
    for y, h, l in ((0.258, 0.017, 0.066), (0.240, 0.010, 0.058)):
        f = ovoide((0, 0, 0), (l * G, h * G, 0.045), (0.8, 1.0))
        R = giro @ Matrix.Rotation(math.radians(-9), 3, "Z")
        c = L(0.292 - (0.066 - l), y, 0)
        def largo(p, l=l):  # più largo in punta, a spatola, sella vicino alla testa
            t = p.x / l / G
            return Vector((p.x, p.y * (1.15 - 0.45 * t) + 0.010 * t * t - 0.004, p.z * (0.86 + 0.24 * t)))
        be.append(cap(grid([[P(*(c + R @ largo(app(f(TAU * j / 14, min(0.999, max(0.001, i / 8))))))) for j in range(14)] for i in range(9)], close_u=True), m=14))
    parti.append(paint(add("becco", merge(*be), material("feltro", 0.55)), "#ee8a1f"))
    oc = [palla(L(0.212, 0.282, s * 0.058), (0.016, 0.018, 0.016), U=10, V=6) for s in (-1, 1)]
    ri = [palla(L(0.224, 0.289, s * 0.066), (0.005, 0.005, 0.005), U=6, V=4) for s in (-1, 1)]
    parti += [paint(add("occhi", merge(*oc), material("smalto", 0.15)), "#17130f"), paint(add("riflessi", merge(*ri), material("smalto", 0.15)), "#ffffff")]
    return out + parti


def velo(name, bm, mat, col):
    """Pezzo trasparente: si chiama 'lenti' così l'AO lo salta."""
    return paint(add("lenti", bm, mat), col)


def hat_jellyfish(skin):
    """Medusa di vetro iridescente: campana a spicchi, frangia ondulata, riflessi, tentacoli che scendono."""
    campana, frangia, tenta, lucc = material("vetro_medusa", 0.06, 0, 0.50), material("vetro_frangia", 0.10, 0, 0.62), material("vetro_tentacoli", 0.12, 0, 0.66), material("vetro_riflessi", 0.10, 0, 0.70)
    for q in (campana, lucc):
        q.use_backface_culling = True  # solo il lato verso chi guarda: niente facce che si scavalcano
    CY = 0.0

    def iride(c, nn=None):
        # Rosa a sinistra, azzurro e viola a destra, con velature che girano.
        t = 0.5 + 0.95 * c.x + 0.16 * math.sin(c.y * 9 + c.z * 5)
        a = mix(srgb("#f2a3b8"), srgb("#e6eef8"), liscio(0.10, 0.50, t))
        a = mix(a, srgb("#8fa9f0"), liscio(0.55, 0.85, t))
        return mix(a, srgb("#a98be8"), liscio(0.85, 1.05, t + 0.12 * math.sin(c.z * 9)))

    def orlo(u):
        return 0.275 + 0.022 * math.sin(9 * u + 0.6) + 0.012 * math.sin(4 * u)

    def cupola(u, v, giu=0.0):
        t = v * PI / 2
        c, s = max(0, math.cos(t)) ** 0.86, math.sin(t)
        g = abs(math.sin(8 * u))  # sedici spicchi appena segnati
        r = (0.500 - giu) * (1 - 0.030 * (1 - g ** 0.5) * (1 - v))
        rientro = 1 - 0.10 * liscio(0.22, 0.0, v)
        y0 = orlo(u) * liscio(0.6, 0, v) + 0.275 * (1 - liscio(0.6, 0, v))
        return P(r * c * rientro * math.sin(u), y0 + (0.855 - giu * 1.3 - 0.275) * s, CY - 0.02 + r * c * rientro * math.cos(u))
    out = []
    U = 64
    bm = grid([[cupola(TAU * j / U, i / 14) for j in range(U)] for i in range(14)], close_u=True)
    cap(bm, ring_first=False, m=U)
    out.append(velo("campana", bm, campana, iride))
    # Seconda campana, più piccola e colorata, che dà profondità.
    bm = grid([[cupola(TAU * j / 40, 0.10 + 0.9 * i / 8, 0.085) for j in range(40)] for i in range(8)], close_u=True)
    cap(bm, ring_first=False, m=40)
    out.append(velo("interna", bm, campana, lambda c, n: mix(iride(c), srgb("#c79be6"), 0.45)))
    # Frangia: nastro ondulato con il bordo spesso, viola verso il fondo.
    righe = []
    N = 120
    for i in range(N):
        u = TAU * i / N
        w = math.sin(9 * u + 0.6)
        r0, r1 = 0.452, 0.470 + 0.040 * w
        y = orlo(u)
        sez = [(r0, y + 0.012), ((r0 + r1) / 2 + 0.012, y - 0.022), (r1 + 0.012, y - 0.060 - 0.012 * w), (r1, y - 0.074 - 0.014 * w), (r1 - 0.016, y - 0.064 - 0.012 * w), (r0 - 0.012, y - 0.020)]
        righe.append([P(r * math.sin(u), q, CY - 0.02 + r * math.cos(u)) for r, q in sez])
    out.append(velo("frangia", grid(righe, close_u=True, close_v=True), frangia, lambda c, n: mix(iride(c), srgb("#b57ae0"), 0.55 * liscio(0.30, 0.21, c.y))))
    # Tentacoli: a coppie, ondulati, lunghi ai lati e dietro; davanti niente, il viso resta libero.
    rnd = random.Random(5)
    ten = []
    for s in (-1, 1):
        for a, l, r in ((58, 0.55, 0.013), (66, 0.72, 0.012), (75, 0.62, 0.014), (84, 0.80, 0.012), (95, 0.70, 0.013), (106, 0.78, 0.012), (120, 0.62, 0.013), (134, 0.74, 0.012), (149, 0.60, 0.013), (165, 0.70, 0.012)):
            u = s * math.radians(a)
            f1, f2, amp = rnd.uniform(0, TAU), rnd.uniform(0, TAU), rnd.uniform(0.022, 0.036)
            pts = []
            for k in range(8):
                t = k / 7
                rr = 0.455 + 0.02 * t
                x, z = rr * math.sin(u), CY - 0.02 + rr * math.cos(u)
                g = amp * liscio(0, 0.25, t)
                pts.append(P(x + g * math.sin(t * 13 + f1), 0.262 - l * t, z + g * math.cos(t * 11 + f2)))
            ten.append(tube(pts, lambda t, r=r: r * (1 - 0.62 * t), n=18, sides=5))
    out.append(velo("tentacoli", merge(*ten), tenta, lambda c, n: mix(iride(c), srgb("#ffffff"), 0.45)))
    # Riflessi bianchi sulla campana.
    rif = []
    for u0, v0, du, dv, inc in ((0.42, 0.52, 0.15, 0.10, 0.4), (0.80, 0.36, 0.09, 0.09, 0.2), (-0.55, 0.62, 0.16, 0.035, -0.5), (-0.95, 0.33, 0.05, 0.12, 0.0), (0.10, 0.80, 0.30, 0.05, 0.1), (2.6, 0.5, 0.16, 0.09, 0.3), (-2.4, 0.55, 0.12, 0.07, 0.0)):
        def F(a, b):
            u, v = u0 + du * a + inc * dv * b, v0 + dv * b
            p = cupola(u, v)
            return p + normale(cupola, u, v, (0, 1)) * 0.004
        rif.append(cap(grid([[F(math.cos(TAU * j / 18) * q, math.sin(TAU * j / 18) * q) for j in range(18)] for q in (1, 0.5, 0.05)], close_u=True), ring_first=False, m=18))
    out.append(velo("riflessi", merge(*rif), lucc, "#ffffff"))
    return out


# ---------------------------------------------------------------- vongola

def valva(alto):
    """Una valva: v = 0 all'umbone, 1 al bordo; `giu` sposta verso l'interno."""
    if alto:
        piano = lambda z: tab([(-0.70, 0.185), (-0.35, 0.235), (0.0, 0.305), (0.35, 0.370), (0.70, 0.425)], z)
        H, umb = 0.500, (0.0, -0.36)
    else:
        piano = lambda z: tab([(-0.70, 0.175), (-0.35, 0.095), (0.0, -0.045), (0.35, -0.215), (0.70, -0.365)], z)
        H, umb = -0.520, (0.0, -0.30)

    def pos(u, v, giu=0.0):
        s, c = math.sin(u), math.cos(u)
        R = (0.880 - giu * 0.9, 0.700 - giu * 0.9)
        x1, z1 = R[0] * s, -0.02 + R[1] * c - (0.05 * abs(s) ** 3 if c < 0 else 0)
        k = max(0, v)
        x, z = umb[0] + (x1 - umb[0]) * k, umb[1] + (z1 - umb[1]) * k
        # Volta: ellissoide sul contorno, colma verso l'umbone.
        q = min(1, math.hypot(x / R[0], (z + 0.02) / R[1]))
        h = max(0, 1 - q ** 2.1) ** 0.80
        return P(x, piano(z) + (H - math.copysign(giu, H) * 0.95) * h, z)
    return pos


def guscio_vongola(alto):
    pos = valva(alto)
    conchiglia, madre = material("conchiglia", 0.45), material("madreperla", 0.32)
    crema, bruno, scuro = srgb("#e0c79f"), srgb("#6e4531"), srgb("#3b231a")

    def forma(u, v, c):
        return (0.0045 * math.sin(v * 78) + 0.004 * noise.noise(c * 6)) * liscio(0, 0.1, v) * liscio(1, 0.97, v)

    def tinte(k, c, u, v):
        # Anelli di crescita: fasce larghe di crema e bruno, spezzate a macchie.
        f = 0.85 * math.sin(v * 34 + 0.6 + 1.3 * noise.noise(Vector((math.sin(u) * 1.6, math.cos(u) * 1.6, v * 3)))) + 1.5 * noise.noise(Vector((math.sin(u) * 3.2, math.cos(u) * 3.2, v * 13)))
        q = mix(crema, bruno, liscio(0.0, 0.30, f))
        q = mix(q, scuro, 0.6 * liscio(0.7, 1.2, f))
        q = [x * (0.90 + 0.14 * math.sin(v * 78)) for x in q]
        return mix(q, srgb("#efe0cb"), liscio(0.955, 0.985, v))
    us, vs = passi(-PI, PI, 42), passi(0, 0.95, 22) + [0.98, 1.0]
    f = mappa("valva", conchiglia, us, vs, rilievo(pos, forma, (0, 1), 1 if alto else -1), tinte, verso=1 if alto else -1)
    dentro = lambda u, v: pos(u, v, 0.045)

    def perla(k, c, u, v):
        q = mix(srgb("#c9b79f"), srgb("#efe5d6"), 0.5 + 0.7 * noise.noise(c * 3.5))
        return mix(q, srgb("#d8a3b8"), 0.55 * liscio(0.86, 0.97, v) * liscio(1.0, 0.985, v))
    g = capovolgi(mappa("madreperla", madre, passi(-PI, PI, 34), passi(0, 1, 10), dentro, perla, verso=1 if alto else -1))
    # Labbro tondo che unisce fuori e dentro.
    N = 42
    lab = []
    for i in range(N):
        u = TAU * i / N
        a, b = pos(u, 1), dentro(u, 1)
        o = (a - P(0, app(a).y, -0.02)).normalized()
        su = P(0, -1 if alto else 1, 0)
        d = (a - b) / 2
        c = (a + b) / 2
        lab.append([c + d * math.cos(t) + (o * 0.004 + su * 0.024) * math.sin(t) for t in passi(0, PI, 4)])
    lb = add("labbro", grid(lab, close_v=True), madre)
    paint(lb, lambda c, n: mix(srgb("#f1e4d2"), srgb("#a9805f"), 0.75 * liscio(0.15, 0.5, noise.noise(c * 8))))
    return [f, g, lb]


def cerniera():
    """Legamento bruno dietro, tra le due valve."""
    r = [P(x, 0.180 + 0.01 * math.cos(x * 5), -0.705 + 0.35 * x * x) for x in passi(-0.26, 0.26, 10)]
    return paint(add("legamento", tube(r, lambda t: 0.012 + 0.036 * math.sin(PI * t) ** 0.6, n=12, sides=8), material("conchiglia", 0.45)), "#4a2f22")


def hat_clam_open(skin):
    """Vongola aperta: la testa sta dentro, le valve si incernierano dietro la nuca."""
    a, b = guscio_vongola(True), guscio_vongola(False)
    return [unisci("valva", [a[0], b[0]]), unisci("madreperla", [a[1], b[1], a[2], b[2]]), cerniera()]


def hat_clam_closed(skin):
    """Vongola socchiusa con il frutto dentro, che nasconde la testa."""
    a, b = guscio_vongola(True), guscio_vongola(False)
    carne = material("vongola", 0.22)
    # Corpo del frutto: massa piena davanti al viso, più pieghe di mantello che scorrono da lato a lato.
    m = [palla((0, 0.02, 0.0), (0.58, 0.38, 0.540), U=24, V=14), palla((0, 0.250, -0.02), (0.42, 0.28, 0.485), U=24, V=12), palla((0, -0.235, 0.10), (0.60, 0.115, 0.50), U=24, V=10), palla((-0.27, 0.075, 0.38), (0.12, 0.10, 0.15)), palla((0.27, 0.070, 0.38), (0.13, 0.10, 0.15)), palla((0.01, 0.060, 0.47), (0.14, 0.09, 0.11)), palla((-0.42, 0.02, 0.20), (0.14, 0.14, 0.20)), palla((0.44, 0.02, 0.20), (0.13, 0.13, 0.20))]
    o = fondi(add("frutto", merge(*m), carne), 0.022, 1300, 5)
    # Pieghe del mantello: nastri grassi e ondulati, più il lembo che si adagia sulla valva di sotto.
    pieghe = []
    for y, z, amp, r, f, l in ((0.245, 0.470, 0.050, 0.056, 1.0, 0.52), (0.165, 0.530, 0.040, 0.046, 2.6, 0.44), (-0.070, 0.600, 0.020, 0.062, 0.3, 0.50), (0.330, 0.425, 0.026, 0.050, 3.4, 0.36)):
        pts = [P(x, y - 0.20 * x * x + amp * math.sin(x * 9.5 + f), z - 1.05 * x * x + 0.035 * math.sin(x * 13 + f)) for x in passi(-l, l, 12)]
        pieghe.append(tube(pts, lambda t: r * (0.30 + 0.70 * math.sin(PI * t) ** 0.4), n=26, sides=7))
    pieghe.append(tube([P(x, -0.225 + 0.10 * x * x + 0.018 * math.sin(x * 14), 0.560 - 0.95 * x * x) for x in passi(-0.54, 0.54, 13)], lambda t: 0.085 * (0.25 + 0.75 * math.sin(PI * t) ** 0.4), n=26, sides=8))
    q = add("mantello", merge(*pieghe), carne)

    def tinta_(c, n):
        k = 0.5 + 0.55 * noise.noise(c * 4.5) + 0.35 * n.z
        q = mix(srgb("#b98a3f"), srgb("#e8cf9b"), k)
        return mix(q, srgb("#d9a53a"), 0.55 * liscio(0.02, -0.18, c.y))
    o = unisci("frutto", [paint(o, tinta_), paint(q, lambda c, n: mix(tinta_(c, n), srgb("#e2b96c"), 0.35))])
    return [unisci("valva", [a[0], b[0]]), unisci("madreperla", [a[1], b[1], a[2], b[2]]), cerniera(), o]


def hat_bauli(skin):
    """Elmo fatto con l'incarto del pandoro: cuffia a punta, fascia risvoltata, falde ai lati e dietro."""
    carta, oro = stampa("bauli", 0.2), material("stagnola", 0.25)
    cr = lambda c, f, h: h * (noise.voronoi(c * f)[0][0] - 0.35) + h * 0.8 * abs(noise.noise(c * f * 0.7))

    def luce(c):  # la stagnola non è mai uniforme
        k = 0.80 + 0.32 * noise.noise(c * 6.5) + 0.16 * noise.noise(c * 17)
        return (min(1, max(0.5, k)),) * 3
    cuffia_ = guscio([(0.325, 0.348, 0.20, 0.345, 0.12, 0.455), (0.385, 0.345, 0.32, 0.350, 0.28, 0.462), (0.47, 0.318, 0.46, 0.318, 0.45, 0.425), (0.58, 0.225, 0.57, 0.225, 0.57, 0.310), (0.67, 0.108, 0.665, 0.112, 0.665, 0.150), (0.738, 0.0, 0.738, 0.0, 0.738, 0.0)], polo=False)

    def spigoli(u, v, c):
        # Otto spicchi piatti con la piega in mezzo alla fronte.
        s = abs(math.remainder(u, PI / 4)) / (PI / 8)
        r = math.hypot(c.x, c.z + 0.03)
        return r * 0.055 * s * s + 0.016 + cr(c, 7, 0.030) * liscio(1.0, 0.85, v)
    us = passi(-PI, PI, 48)

    def uv_giro(cen, giri, v0, v1, y0, y1):
        def f(c, m):
            am = math.atan2(m.x, m.z + 0.03)
            a = am + math.remainder(math.atan2(c.x, c.z + 0.03) - am, TAU) if math.hypot(c.x, c.z + 0.03) > 1e-3 else am
            q0, q1 = (y0(a), y1(a)) if callable(y0) else (y0, y1)
            return cen + a / TAU * giri, v0 + (v1 - v0) * (c.y - q0) / (q1 - q0)
        return f
    cima = mappa("cuffia", carta, us, passi(0.0, 1, 12), rilievo(cuffia_, spigoli), lambda k, c, u, v: luce(c), liscio=False)
    out = [uv_mappa(cima, uv_giro(0.02, 3, -0.05, 1.05, 0.28, 0.74))]

    # Fascia: a punta sulla fronte, scende verso le orecchie e gira dietro.
    basso = lambda a: tab([(0, 0.292), (0.35, 0.285), (0.75, 0.225), (1.15, 0.130), (1.6, 0.080), (2.4, 0.050), (PI, 0.045)], abs(math.remainder(a, TAU)))
    alto = lambda a: tab([(0, 0.545), (0.35, 0.500), (0.75, 0.435), (1.15, 0.355), (1.6, 0.320), (2.4, 0.310), (PI, 0.330)], abs(math.remainder(a, TAU)))

    def fascia(u, v):
        y = basso(u) + (alto(u) - basso(u)) * v
        s = abs(math.remainder(u, PI / 4)) / (PI / 8)
        k = 1 + 0.05 * s * s
        g = 0.030 * max(0, math.sin(PI * v)) ** 0.5 + 0.012 * (1 - v)
        rx = (tab([(0.0, 0.468), (0.15, 0.455), (0.35, 0.395), (0.46, 0.340), (0.56, 0.26)], y) + g) * k
        rz = (tab([(0.0, 0.500), (0.15, 0.485), (0.30, 0.392 if math.cos(u) > 0 else 0.485), (0.46, 0.345 if math.cos(u) > 0 else 0.445), (0.56, 0.255 if math.cos(u) > 0 else 0.35)], y) + g) * k
        return P(rx * math.sin(u), y, -0.03 + rz * math.cos(u))
    ban = mappa("fascia", carta, passi(-PI, PI, 56), passi(0, 1, 7), rilievo(fascia, lambda u, v, c: cr(c, 8, 0.030)), lambda k, c, u, v: luce(c), spessore=0.022, interno="#b8923f", orlo=(0.95, 0.95, 0.95), liscio=False)
    out.append(uv_mappa(ban, uv_giro(0.5, 3, 0.15, 0.84, basso, alto)))

    # Falde: scendono sotto la fascia fino al collo, aperte davanti.
    A0 = 0.86

    def falda(u, v):
        a = abs(u)
        y = -0.350 + 0.05 * math.sin(a * 5) + (0.300 + 0.35) * v
        lar = 1 + 0.05 * (1 - v) + 0.012 * math.sin(a * 13 + 6 * v) - 0.10 * liscio(0.62, 0.85, v)
        rx, rz = (0.440 + 0.020 * (1 - v)) * lar, (0.470 - 0.10 * liscio(0.6, 0.0, v)) * lar
        return P(rx * math.sin(u), y, -0.04 + rz * math.cos(u))
    af = passi(A0, TAU - A0, 48)
    fal = mappa("falde", carta, af, passi(0, 1, 12), rilievo(falda, lambda u, v, c: cr(c, 7, 0.034), None), lambda k, c, u, v: luce(c), spessore=0.014, interno="#c79f49", orlo=(0.95, 0.95, 0.95), lim=None, liscio=False)
    out.append(uv_mappa(fal, uv_giro(0.0, 3, -0.10, 1.02, -0.35, 0.25)))
    # Rovescio della carta: stagnola dorata senza stampa.
    for o, c in ((ban, "#b8923f"), (fal, "#c79f49")):
        o.data.materials.append(oro)
        col, r = o.data.color_attributes["Color"].data, srgb(c)
        for f in o.data.polygons:
            if all(abs(col[i].color[0] - r[0]) + abs(col[i].color[2] - r[2]) < 1e-4 for i in f.vertices):
                f.material_index = 1
    # Dentro della cuffia, dorato.
    out.append(capovolgi(mappa("dentro", oro, passi(-PI, PI, 28), passi(0, 0.95, 7), rilievo(cuffia_, lambda u, v, c: -0.012), "#b8923f")))
    return out


# ---------------------------------------------------------------- capelli

def hair_very_short(skin):
    """Rasati: guscio sottile e vellutato, attaccatura squadrata, basette corte."""
    S = K.Cute(skin)
    tav = [(0, 0.345), (30, 0.352), (43, 0.346), (50, 0.315), (56, 0.235), (61, 0.12), (65, 0.0), (68, -0.035), (78, -0.035), (85, 0.01), (91, 0.085), (100, 0.095), (112, 0.085), (121, 0.0), (130, -0.1), (145, -0.17), (180, -0.2)]
    U, V = 116, 29
    bordo = [S.bordo(360 * j / U, tav) for j in range(U)]
    bordo = [(bordo[j - 1] + 2 * bordo[j] + bordo[(j + 1) % U]) / 4 for j in range(U)]
    rnd = random.Random(3)
    dente_ = [rnd.uniform(-1.3, 1.3) for _ in range(U)]  # bordo a peli, non a filo di righello
    tris = [srgb(c) for c in ("#2c1a12", "#50352a", "#80604c")]
    vs = [(0, -0.008), (0.0, 0.006), (0.022, 0.017), (0.06, 0.024)] + [(0.06 + 0.93 * (i / V) ** 0.95, 0.026) for i in range(1, V + 1)]
    righe, col = [], []
    for v, h in vs:
        r = []
        for j in range(U):
            az = 360 * (j + 0.5 * (len(righe) % 2)) / U
            b = bordo[j] + dente_[j] * liscio(0.03, 0, v)
            p = S(az, b + (89.6 - b) * v, h)
            r.append(p)
            q = Vector((p.x, p.y * 1.0, p.z))
            # Pelo corto: grana fine, zone di verso diverso.
            k = 0.50 + 0.30 * rnd.uniform(-1, 1) + 0.28 * noise.noise(q * 9) + 0.14 * noise.noise(q * 26)
            col.append(K.tinta(tris, k - 0.10 * liscio(0.05, 0, v)))
        righe.append(r)
    return [K.chioma("capelli", [(cap(grid(righe, close_u=True), ring_first=False, m=U), col)], 0.9)]


def hair_short(skin):
    """Corti con il ciuffo pettinato di lato: ciocche larghe sulla fronte, sfumatura ai lati e dietro."""
    S = K.Cute(skin)
    B = K.BRUNO
    parti = [S.cuffia(lambda az, el: 0.030 + 0.045 * liscio(28, 70, el), B, U=56, V=8)]
    L = lambda pts, w, t, k, **kw: parti.append(K.ciocca([P(*p) for p in pts], w, t, B, seed=k, **{"n": 11, "m": 10, "fat": 0.42, **kw}))
    # Frangia: rotoli che partono da sinistra (di chi guarda) e scorrono verso destra.
    L([(-0.245, 0.330, 0.175), (-0.215, 0.415, 0.235), (-0.110, 0.440, 0.300), (0.020, 0.415, 0.320), (0.115, 0.365, 0.300)], 0.078, 0.046, 1, n=11, m=11, tono=0.58)
    L([(-0.110, 0.365, 0.260), (-0.030, 0.435, 0.300), (0.085, 0.440, 0.300), (0.185, 0.390, 0.265), (0.262, 0.325, 0.205)], 0.076, 0.046, 2, n=11, m=11, tono=0.52)
    L([(0.040, 0.390, 0.260), (0.130, 0.455, 0.255), (0.220, 0.430, 0.215), (0.290, 0.375, 0.155), (0.345, 0.362, 0.095)], 0.070, 0.045, 3, m=12, tono=0.56)
    L([(-0.265, 0.355, 0.125), (-0.235, 0.465, 0.170), (-0.120, 0.515, 0.215), (0.020, 0.510, 0.225), (0.140, 0.465, 0.215)], 0.085, 0.050, 4, n=11, m=11, tono=0.50)
    # Sommità: ciocche che vanno indietro e di lato, con qualche punta che esce.
    L([(-0.230, 0.420, 0.070), (-0.165, 0.525, 0.110), (-0.040, 0.565, 0.130), (0.095, 0.545, 0.125), (0.205, 0.480, 0.105), (0.288, 0.470, 0.080)], 0.092, 0.050, 5, n=11, m=11, tono=0.55)
    L([(-0.250, 0.400, -0.010), (-0.170, 0.525, 0.015), (-0.040, 0.570, 0.025), (0.100, 0.555, 0.020), (0.220, 0.480, 0.005), (0.300, 0.415, -0.010)], 0.095, 0.050, 6, n=11, m=11, tono=0.48)
    L([(-0.230, 0.400, -0.110), (-0.140, 0.515, -0.095), (-0.010, 0.555, -0.090), (0.120, 0.530, -0.100), (0.235, 0.440, -0.115)], 0.095, 0.048, 7, n=11, m=11, tono=0.53)
    L([(-0.205, 0.370, -0.210), (-0.110, 0.480, -0.205), (0.010, 0.510, -0.205), (0.130, 0.475, -0.215), (0.225, 0.375, -0.215)], 0.095, 0.046, 8, n=12, m=10, tono=0.47)
    L([(-0.150, 0.500, 0.120), (-0.080, 0.575, 0.130), (-0.020, 0.603, 0.110), (0.030, 0.612, 0.085)], 0.045, 0.030, 9, n=8, m=8, tono=0.56)
    L([(-0.215, 0.440, 0.115), (-0.250, 0.500, 0.110), (-0.268, 0.525, 0.090)], 0.035, 0.026, 10, n=6, m=8, tono=0.46)
    k = 20
    for s in (-1, 1):
        # Lati: corti, pettinati indietro e in giù, più fitti verso l'orecchio; basetta.
        for x0, a in (((58, 48), 0.066), ((72, 55), 0.070), ((88, 56), 0.072), ((62, 33), 0.054), ((75, 38), 0.056), ((89, 38), 0.058), ((68, 17), 0.042), ((80, 22), 0.044), ((92, 23), 0.046)):
            k += 1
            az, el = x0
            pts = [S(s * az, el + 8, 0.014), S(s * (az + 5), el + 1, 0.046), S(s * (az + 14), el - 9, 0.046), S(s * (az + 24), el - 18, 0.024)]
            parti.append(K.ciocca(pts, a, 0.017, B, n=5, m=7, seed=k, fat=0.5, root=0.55, tip=0.8, tono=0.47 + 0.05 * math.sin(k * 1.9), solco=0.08))
        L([(s * 0.278, 0.200, 0.110), (s * 0.300, 0.110, 0.095), (s * 0.306, 0.030, 0.072), (s * 0.304, -0.050, 0.055)], 0.040, 0.014, k + 40, n=7, m=7, root=0.8, fat=0.3, tono=0.36)
    # Dietro: ciocche lunghe e strette che si accavallano e scendono dal vertice alla nuca.
    for el, da, a, n, l, w, h in ((66, 100, 260, 6, 46, 0.088, 0.064), (44, 104, 256, 9, 44, 0.068, 0.054), (20, 112, 248, 10, 38, 0.060, 0.044), (0, 122, 238, 9, 32, 0.052, 0.036), (-14, 134, 226, 8, 22, 0.046, 0.026)):
        for i in range(n):
            k += 1
            az = da + (a - da) * (i + 0.5 * (0.5 + 0.5 * math.sin(k * 2.1))) / (n - 0.5)
            c = (180 - az) * 0.10  # convergono verso il centro della nuca
            j = 2.5 * math.sin(k * 2.7)
            pts = [S(az, el + 6, 0.012), S(az + 0.2 * c, el - l * 0.22, h), S(az + 0.6 * c + j * 0.6, el - l * 0.60, h * 0.95), S(az + c + j, el - l, h * 0.50)]
            parti.append(K.ciocca(pts, w, 0.017, B, n=5, m=7, seed=k, fat=0.5, root=0.55, tip=0.8, tono=0.47 + 0.05 * math.sin(k * 1.3), solco=0.08))
    return [K.chioma("capelli", parti)]


def hair_ricci(skin):
    """Riccioli corti, due boccoli lunghi davanti alle orecchie, kippah blu (oggetto a parte, non si tinge)."""
    S = K.Cute(skin)
    B = [srgb(c) for c in ("#170d0a", "#33211a", "#6b4a3b")]
    tav = [(0, 0.360), (28, 0.362), (42, 0.345), (54, 0.285), (63, 0.17), (68, 0.05), (72, -0.045), (80, -0.045), (86, 0.0), (91, 0.085), (100, 0.095), (112, 0.085), (121, 0.0), (130, -0.1), (145, -0.17), (180, -0.2)]
    parti = [S.cuffia(lambda az, el: 0.034, B, U=36, V=5, table=tav, scuro=0.18)]
    rnd = random.Random(9)
    k = 0

    def ricciolo(az, el, verso, lung, w, alto, giu):
        """Virgola appoggiata alla testa: parte, gonfia, gira e rientra con la punta."""
        nonlocal k
        k += 1
        pts = []
        for i in range(8):
            t = i / 7
            a = 0.2 + 4.6 * t  # poco meno di un giro: si legge l'occhiello del ricciolo
            r = lung * (1 - 0.50 * t)
            pts.append(S(az + verso * r * math.sin(a) * 1.05, el + r * math.cos(a) - giu * t, alto * (0.55 + 0.55 * math.sin(PI * min(1, t * 0.8 + 0.1)))))
        parti.append(K.ciocca(pts, w * 0.66, w * 0.50, B, n=6, m=5, seed=k, fat=0.40, root=0.70, tono=0.48 + 0.10 * rnd.uniform(-1, 1), solco=0.10))
    # Frangia: due file di riccioli che cadono sulla fronte.
    for az in range(-54, 55, 12):
        ricciolo(az + rnd.uniform(-2, 2), 43 + rnd.uniform(-1.5, 1.5), 1 if (az // 12) % 2 else -1, 8.5, 0.050, 0.050, 7)
    for az in range(-60, 61, 15):
        ricciolo(az + rnd.uniform(-2, 2), 52, -1 if (az // 15) % 2 else 1, 9, 0.056, 0.070, 6)
    # Lati, dietro: file sfalsate dal bordo della kippah alla nuca.
    for fila, (el, da, a, passo, w) in enumerate(((45, 68, 294, 13, 0.062), (31, 74, 288, 13, 0.062), (17, 80, 284, 13, 0.058), (3, 126, 240, 12.6, 0.054), (-10, 124, 238, 12.6, 0.050), (-22, 132, 230, 12, 0.044))):
        az, i = da, 0
        while az <= a:
            if not (el < 12 and (84 < az < 122 or 238 < az < 276)):
                i += 1
                ricciolo(az + rnd.uniform(-2, 2), el + rnd.uniform(-2, 2), rnd.choice((-1, 1)), 7.6, w, 0.056 if el > 0 else 0.046, 6)
            az += passo
    # Boccoli: ciocca che scende davanti all'orecchio e diventa un'elica.
    for s in (-1, 1):
        N = 48
        def asse(t):
            y = tab([(0, 0.150), (1, -0.545)], t)
            x = tab([(-0.55, 0.322), (-0.30, 0.338), (-0.12, 0.345), (0.02, 0.328), (0.15, 0.316)], y)
            z = tab([(-0.55, 0.105), (-0.30, 0.090), (-0.10, 0.080), (0.15, 0.085)], y)
            return Vector((s * x, y, z))
        pts, raggi = [], []
        for i in range(N + 1):
            t = i / N
            g = 0.026 * liscio(0.16, 0.40, t) * (1 - 0.45 * liscio(0.75, 1, t))
            f = s * TAU * 5.6 * max(0, t - 0.10) / 0.90
            c = asse(t)
            pts.append(P(c.x + g * math.cos(f), c.y, c.z + g * math.sin(f)))
        rag = lambda t: tab([(0, 0.020), (0.12, 0.030), (0.35, 0.0255), (0.8, 0.019), (0.95, 0.010), (1, 0.002)], t)
        bm = tube(pts, rag, n=N, sides=6)
        col = []
        for i in range(N + 1):
            for j in range(6):
                col.append(K.tinta(B, 0.42 + 0.24 * math.cos(j * TAU / 6 * 2 + i * 0.1) + 0.12 * math.sin(i * 0.55)))
        parti.append((bm, col))
    capelli = K.chioma("capelli", parti)

    # Kippah: calotta di velluto a coste con il bordo a cordoncino, appena indietro.
    bk = lambda az: 47 + 4.5 * math.cos(math.radians(az))
    U = 34
    alt = lambda v: 0.074 + 0.022 * liscio(0, 0.7, v)
    righe = [[S(360 * j / U, bk(360 * j / U) + (89.6 - bk(360 * j / U)) * v, alt(v) if h is None else h) for j in range(U)] for v, h in ((0.03, 0.050), (0.0, 0.062), (0.0, None), (0.12, None), (0.26, None), (0.42, None), (0.60, None), (0.80, None), (0.985, None))]
    kp = cap(grid(righe, close_u=True), ring_first=False, m=U)
    cord = grid([[S(az, bk(az) + d, 0.074 + h) for d, h in ((0.0, 0.012), (2.2, 0.010), (3.2, 0.002), (2.0, -0.006), (-1.0, -0.010), (-2.2, 0.0))] for az in (360 * j / U for j in range(U))], close_u=True, close_v=True)
    tess = material("velluto", 0.8)

    def blu(c, n):
        a = math.atan2(c.x, c.z + 0.04)
        q = 0.80 + 0.22 * (math.sin(a * 24) > 0)
        return [x * q for x in srgb("#1f2e52")]
    kip = unisci("kippah", [paint(add("kippah", kp, tess), blu), paint(add("cordoncino", cord, tess), "#16223e")])
    return [capelli, kip]


# ---------------------------------------------------------------- occhiali

DY = K.DY


def glasses_aviator_orange(skin):
    """Aviatore con filo dorato e lenti arancioni trasparenti: doppio ponte, naselli, riflesso."""
    z = lambda x: K.zlente(x, 0.432) - max(0, abs(x) - 0.2) ** 2 * 0.9
    oro = material("oro_occhiali", 0.28, 0.45)
    parti, lenti, rif = [], [], []
    for s in (-1, 1):
        out = K.chiusa([(s * (x + 0.170), y + 0.002 + DY) for x, y in K.GOCCIA], 56)
        parti.append(K.cerchio(out, K.tonda(0.0075, 0.0085, 7), z))
        lenti.append(K.vetro(out, z, 0.016))
        parti.append(K.stanghetta(s, 0.302, 0.054 + DY, z(0.3) - 0.002, 0.0080, n=22, sides=6))
        parti.append(K.scatola((s * 0.308, 0.055 + DY, z(0.3) - 0.006), (0.022, 0.030, 0.022), 0.005, seg=1))
        parti.append(tube([P(s * 0.052, 0.012 + DY, z(0.05) - 0.004), P(s * 0.036, 0.006 + DY, 0.412), P(s * 0.040, -0.012 + DY, 0.402)], 0.0035, n=6, sides=5))
        parti.append(lathe([(0, -0.004), (0.010, -0.003), (0.012, 0.0), (0.010, 0.003), (0, 0.004)], (s * 0.042, -0.020 + DY, 0.400), (s, 0.1, 0.55), 10, sx=1.6))
        # Riflesso obliquo in alto a destra di ogni lente.
        c0 = s * 0.170
        fas = [(c0 + 0.030, 0.108), (c0 + 0.080, 0.100), (c0 + 0.104, 0.055), (c0 + 0.085, 0.062)]
        rif.append(grid([[P(x, y + DY, z(x) + 0.0165) for x, y in fas[:2]], [P(x, y + DY, z(x) + 0.0165) for x, y in (fas[3], fas[2])]]))
    parti.append(tube([P(-0.046, 0.062 + DY, z(0.045)), P(-0.026, 0.076 + DY, 0.435), P(0, 0.080 + DY, 0.438), P(0.026, 0.076 + DY, 0.435), P(0.046, 0.062 + DY, z(0.045))], 0.0070, n=14, sides=7))
    parti.append(tube([P(-0.115, 0.131 + DY, z(0.1) + 0.001), P(-0.05, 0.131 + DY, 0.434), P(0, 0.131 + DY, 0.439), P(0.05, 0.131 + DY, 0.434), P(0.115, 0.131 + DY, z(0.1) + 0.001)], 0.0062, n=16, sides=7))
    f = paint(add("montatura", merge(*parti), oro), "#e39a35")
    lv = add("lenti", merge(*lenti), material("vetro_arancio", 0.10, 0, 0.78))
    paint(lv, lambda c, n: mix(srgb("#b83604"), srgb("#ec7010"), liscio(0.09, -0.13, c.y - 0.15 * c.x)))
    rf = paint(add("lenti", merge(*rif), material("vetro_riflesso", 0.10, 0, 0.30, "#ffffff")), "#ffffff")
    return [f, lv, rf]


def glasses_orange(skin):
    """Acetato ambra con macchie tartaruga: lenti pantos, ponte a chiave, cerniere con i puntini, stanghette piene."""
    z = lambda x: K.zlente(x, 0.432)
    ace = material("acetato", 0.22)
    sec = [(-0.010, -0.011), (-0.012, 0.003), (-0.008, 0.012), (0.008, 0.014), (0.014, 0.008), (0.015, -0.004), (0.011, -0.012)]
    pan = [(-0.100, 0.052), (-0.066, 0.090), (-0.005, 0.101), (0.060, 0.094), (0.106, 0.060), (0.114, 0.008), (0.096, -0.050), (0.053, -0.092), (-0.005, -0.105), (-0.058, -0.088), (-0.094, -0.044), (-0.108, 0.008)]
    parti, lenti, chiodi = [], [], []
    for s in (-1, 1):
        out = K.chiusa([(s * (x + 0.170), y + 0.004 + DY) for x, y in pan], 54)
        parti.append(K.cerchio(out, sec, z))
        cx, cy = s * 0.170, DY
        lenti.append(K.vetro([(cx + (x - cx) * 0.90, cy + (y - cy) * 0.93) for x, y in out], z))
        parti.append(K.listello([(s * 0.248, 0.078 + DY, z(0.248) - 0.002), (s * 0.290, 0.086 + DY, z(0.29) - 0.004), (s * 0.322, 0.082 + DY, z(0.32) - 0.014), (s * 0.336, 0.078 + DY, z(0.33) - 0.038)], lambda t: 0.024 + 0.008 * math.sin(t * PI), 0.022, base=-0.009))
        parti.append(tube([P(s * 0.330, 0.078 + DY, z(0.33) - 0.018), P(s * 0.336, 0.072 + DY, 0.28), P(s * 0.338, 0.055, 0.08), P(s * 0.341, 0.062, -0.03), P(s * 0.336, 0.030, -0.10), P(s * 0.322, -0.06, -0.145)], lambda t: 0.024 - 0.012 * liscio(0, 0.6, t), n=24, sides=8, flat=0.40, normal=P(1, 0, 0)))
        for d in (-0.010, 0.010):
            chiodi.append(lathe([(0.0052, -0.004), (0.0052, 0.0015), (0, 0.0025)], (s * 0.300, 0.085 + DY + d, z(0.30) + 0.012), (s * 0.18, 0, 1), 8))
    # Ponte: arco spesso, più alto al centro.
    parti.append(K.listello([(x, y + DY, 0.430 + 0.004 * (1 - abs(x) / 0.08)) for x, y in ((-0.084, 0.050), (-0.055, 0.060), (-0.025, 0.066), (0, 0.067), (0.025, 0.066), (0.055, 0.060), (0.084, 0.050))], lambda t: 0.013 + 0.012 * abs(2 * t - 1) ** 1.6, 0.023, base=-0.010))
    for s in (-1, 1):  # alette del naso
        parti.append(palla((s * 0.066, -0.012 + DY, 0.418), (0.012, 0.030, 0.014), giro=ruota(z=s * 14, y=s * 30), U=10, V=7))

    def ambra(c, n):
        k = noise.fractal(c * 9 + Vector((4, 2, 9)), 1.0, 2.0, 2)
        q = mix(srgb("#c97a12"), srgb("#e8a232"), 0.5 + 0.7 * noise.noise(c * 16))
        return mix(q, srgb("#9a4a0c"), 0.75 * liscio(0.22, 0.55, k))
    f = paint(add("montatura", merge(*parti), ace), ambra)
    return [f, paint(add("chiodini", merge(*chiodi), material("metallo", 0.35, 0.6)), "#e9d9b0"), paint(add("lenti", merge(*lenti), material("vetro", 0.08, 0, 0.2, "#dfeaf0")), "#ffffff")]


def glasses_veloci(skin):
    """Occhiali da ciclista: mascherina a specchio arcobaleno, barra viola scuro, nasello a V, stanghette larghe."""
    zc = lambda x: 0.466 - 0.95 * x * x
    AL = [(0.0, 0.098), (0.10, 0.098), (0.20, 0.092), (0.30, 0.080)]
    alto = lambda x: tab(AL, abs(x)) + DY + 0.004
    basso = lambda x: tab([(0.0, 0.032), (0.012, 0.028), (0.045, -0.040), (0.072, -0.092), (0.10, -0.112), (0.16, -0.108), (0.24, -0.090), (0.300, -0.070)], abs(x)) + DY
    X = [math.copysign(abs(t) ** 1.0, t) * 0.300 for t in passi(-1, 1, 52)]
    R = 8
    av, die = [], []
    for i in range(R + 1):
        av.append([P(x, alto(x) + (basso(x) - alto(x)) * i / R, zc(x) + 0.010 * math.sin(PI * i / R) - 0.012 * i / R) for x in X])
        die.append([p + Vector((0, 0.008, 0)) for p in av[-1]])
    giro = av[0] + [r[-1] for r in av[1:-1]] + av[-1][::-1] + [r[0] for r in av[1:-1]][::-1]
    lente = merge(grid(av), grid([r[::-1] for r in die]))
    arco = [(0.0, "#2a0f33"), (0.045, "#7d1250"), (0.085, "#cf1650"), (0.120, "#e93a3f"), (0.150, "#f58a26"), (0.178, "#f5e01f"), (0.210, "#e3ec2a"), (0.232, "#6fd0a8"), (0.252, "#38a5e6"), (0.275, "#3b63df"), (0.300, "#7a48d6")]
    arco = [(x, srgb(c)) for x, c in arco]

    def tinta_(c, n):
        x = abs(c.x)
        for (a, p), (b, q) in zip(arco, arco[1:]):
            if x <= b:
                k = mix(p, q, (x - a) / (b - a))
                break
        else:
            k = arco[-1][1]
        return mix(k, (1, 1, 1), 0.10 * liscio(0.0, 0.06, c.y))
    out = [paint(add("lente", lente, material("specchio", 0.08)), tinta_)]
    out[0].data.set_sharp_from_angle(angle=math.radians(50))
    m = len(giro)
    lati = [(giro[(i + 1) % m] - giro[i - 1]).cross(Vector((0, -1, 0))).normalized() for i in range(m)]
    orlo = nastro(giro, lati, [Vector((0, -1, 0))] * m, [(0.0045, -0.012), (0.0045, 0.0015), (-0.0045, 0.0015), (-0.0045, -0.012)])
    pl = material("plastica", 0.38)
    # Barra: segue la lente, spessa, con il ponte rialzato al centro e i terminali squadrati.
    n = 48
    righe = []
    for i in range(n + 1):
        x = -0.322 + 0.644 * i / n
        y, zz = alto(x), zc(x)
        h = 0.0135 + 0.007 * liscio(0.095, 0.080, abs(x)) + 0.007 * liscio(0.262, 0.285, abs(x))
        g = 0.013 + 0.006 * liscio(0.095, 0.080, abs(x)) + 0.004 * liscio(0.262, 0.285, abs(x))
        d = P(1, 0, -(-1.9 * x)).normalized()
        f = P(1.9 * x, 0, 1).normalized()
        c = P(x, y + 0.004 - 0.004 * liscio(0.262, 0.285, abs(x)), zz)
        righe.append([c + Vector((0, 0, 1)) * a * h + f * b * g for a, b in ((-1, -0.9), (-1, 0.75), (-0.72, 1), (0.72, 1), (1, 0.75), (1, -0.9))])
    barra = cap(grid(righe, close_u=True), m=6)
    corpo = [barra, orlo]
    # Nasello: V rovesciata che segue lo scasso, con le alette dentro.
    pts = [(-0.076, -0.072), (-0.056, -0.050), (-0.034, 0.000), (-0.016, 0.034), (0.0, 0.043), (0.016, 0.034), (0.034, 0.000), (0.056, -0.050), (0.076, -0.072)]
    corpo.append(tube([P(x, y + DY, zc(x) + 0.004 - 0.008 * liscio(0.03, 0.08, abs(x))) for x, y in pts], lambda t: 0.0115 * (0.75 + 0.25 * math.sin(PI * t)), n=28, sides=8))
    for s in (-1, 1):
        corpo.append(palla((s * 0.050, -0.030 + DY, 0.430), (0.010, 0.036, 0.018), giro=ruota(z=s * 28, y=s * 25), U=10, V=7))
        corpo.append(tube([P(s * 0.316, 0.062 + DY, zc(0.316) + 0.004), P(s * 0.338, 0.060 + DY, 0.315), P(s * 0.343, 0.045, 0.10), P(s * 0.344, 0.060, -0.03), P(s * 0.338, 0.030, -0.105), P(s * 0.324, -0.055, -0.150)], lambda t: 0.028 - 0.013 * liscio(0.1, 0.75, t), n=26, sides=8, flat=0.36, normal=P(1, 0, 0)))
    out.append(paint(add("montatura", merge(*corpo), pl), "#3a324f"))
    return out


# ---------------------------------------------------------------- barba, baffi, bocca

def facial_beard_short(skin):
    """Barba corta e curata: basette sottili, baffi, mosca, pelo fitto che segue il viso, bordi a peli."""
    testa_ = next(o for o in bpy.data.objects if o.get("testa"))
    bm = bmesh.new()
    bm.from_mesh(testa_.data)
    bm.transform(testa_.matrix_world)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    via = [f for f in bm.faces if f.calc_center_median().z > 0.10 or -f.calc_center_median().y < -0.10]
    bmesh.ops.delete(bm, geom=via, context="FACES")
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=3, use_grid_fill=True, smooth=0.6)
    for _ in range(2):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.4, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    guancia = [(0.0, -0.204), (0.05, -0.196), (0.11, -0.202), (0.150, -0.222), (0.185, -0.246), (0.225, -0.232), (0.250, -0.180), (0.270, -0.100), (0.286, 0.0), (0.300, 0.050), (0.40, 0.055)]
    baffo = lambda x: -0.250 + 0.026 * (min(x, 0.16) / 0.14) ** 2

    def pelo(c):  # rumore allungato nel verso del pelo: fa il bordo sfrangiato
        a = math.atan2(c.x, -c.y + 0.10)
        return noise.noise(Vector((a * 34, c.z * 9, 3.0)))

    def bordo(c):
        x, y, z = abs(c.x), c.z, -c.y
        g = (tab(guancia, x) - y) * (0.75 if x > 0.2 else 1)
        lato = tab([(-0.40, 0.095), (-0.34, 0.128), (-0.28, 0.152), (-0.23, 0.158)], y) - x
        vuoto = min(baffo(x) - y, lato, y - (-0.372 + 0.06 * (x / 0.12) ** 2))
        mosca = 0.030 + 0.012 * liscio(-0.33, -0.37, y) - x if y < -0.318 else -1
        dietro = z - tab([(-0.48, 0.13), (-0.36, 0.075), (-0.24, 0.02), (-0.12, 0.0), (0.0, 0.025), (0.07, 0.055)], y)
        return min(g, max(-vuoto, min(mosca, y * -1 - 0.318)), dietro)
    cut_field(bm, lambda v: bordo(v.co) + 0.006 * pelo(v.co) - 0.001)
    bm.normal_update()
    nuovi = {}
    for v in bm.verts:
        c = v.co
        k = liscio(-0.002, 0.030, bordo(c))
        mento = liscio(-0.28, -0.42, c.z) * liscio(0.22, 0.05, abs(c.x))
        nuovi[v] = c + v.normal * (0.0025 + k * (0.012 + 0.012 * mento + 0.004 * pelo(c) + 0.003 * noise.noise(c * 60)))
    for v, c in nuovi.items():
        v.co = c
    o = add("barba", bm, material("pelo", 0.85))
    apply(o, ("DECIMATE", {"ratio": min(1, 11000 / max(1, len(o.data.polygons)))}))
    scuro, medio, chiaro, pelle = (srgb(c) for c in ("#2b2220", "#54463f", "#8b7a70", "#c98a76"))

    def tinta_(c, n):
        p = Vector((c.x, -c.z, c.y))
        a = math.atan2(p.x, -p.y + 0.10)
        k = 0.5 + 0.55 * noise.noise(Vector((a * 30, p.z * 6, 1.0))) + 0.35 * noise.noise(Vector((a * 60, p.z * 11, 8.0)))
        q = mix(scuro, medio, k * 1.6) if k < 0.62 else mix(medio, chiaro, (k - 0.62) * 2.4)
        return mix(pelle, q, 0.55 + 0.45 * liscio(0.0, 0.022, bordo(p)))
    return [paint(o, tinta_)]


def facial_mustache_big(skin):
    """Baffoni a manubrio: due masse piene con i solchi dei peli, ciocche in rilievo, punte arricciate in su."""
    scuro, medio, chiaro = (srgb(c) for c in ("#2e1d15", "#573c2e", "#8d6a55"))
    z = lambda x, y, l: -skin(x, y)[0].y + l
    parti, col = [], []
    for s in (-1, 1):
        via = [P(s * -0.006, -0.214, z(0, -0.225, 0.012)), P(s * 0.050, -0.212, z(0.05, -0.215, 0.022)), P(s * 0.108, -0.232, z(0.108, -0.232, 0.026)), P(s * 0.162, -0.262, z(0.162, -0.262, 0.030)), P(s * 0.208, -0.272, z(0.2, -0.270, 0.040)), P(s * 0.243, -0.248, 0.325), P(s * 0.252, -0.212, 0.325), P(s * 0.236, -0.190, 0.330)]
        n, m = 34, 22
        c = catmull(via, n)
        raggio = lambda t: tab([(0, 0.040), (0.10, 0.047), (0.24, 0.053), (0.42, 0.045), (0.60, 0.031), (0.78, 0.019), (0.92, 0.009), (1, 0.002)], t)
        righe = []
        for i, p in enumerate(c):
            t = i / n
            d = (c[min(n, i + 1)] - c[max(0, i - 1)]).normalized()
            f = Vector((0, -1, 0))
            f = (f - d * f.dot(d)).normalized()
            b = d.cross(f)
            r = []
            for j in range(m):
                a = TAU * j / m
                # Solchi che corrono con il baffo e girano piano.
                w = abs(math.sin(5.5 * (a + 0.9 * t * s) + 0.5 * math.sin(6 * t)))
                q = raggio(t) * (0.90 + 0.14 * w ** 0.6)
                r.append(p + (f * math.cos(a) * 0.72 + b * math.sin(a)) * q)
                k = 0.25 + 0.50 * w + 0.22 * math.cos(a) + 0.15 * math.sin(7 * t + j)
                col.append(mix(scuro, medio, 2 * k) if k < 0.5 else mix(medio, chiaro, 2 * k - 1))
            righe.append(r)
        parti.append(cap(grid(righe, close_u=True), m=m))
        # Ciocche sopra: danno il bordo mosso.
        for q, (da, a, su, w) in enumerate(((0.07, 0.62, 0.95, 0.017), (0.10, 0.78, 0.35, 0.018), (0.08, 0.70, -0.30, 0.018), (0.14, 0.88, -0.85, 0.016))):
            pts = []
            for e in range(7):
                t = da + (a - da) * e / 6
                i = min(n - 1, int(t * n))
                p = c[i].lerp(c[i + 1], t * n - i)
                d = (c[i + 1] - c[i]).normalized()
                f = (Vector((0, -1, 0)) - d * Vector((0, -1, 0)).dot(d)).normalized()
                b = d.cross(f)
                b = b if b.z > 0 else -b
                an = su * (1 - 0.35 * e / 6)
                pts.append(p + (f * math.cos(an) * 0.72 + b * math.sin(an)) * raggio(t) * 0.94)
            bm, cc = K.ciocca(pts, w, 0.013, [scuro, medio, chiaro], n=12, m=7, up=Vector((0, -1, 0)), seed=q + 10 * (s > 0), fat=0.35, root=0.35, tono=0.56, solco=0.1)
            parti.append(bm)
            col += cc
    return [K.colora(add("baffi", merge(*parti), material("pelo", 0.6)), col)]


def mouth_albania(skin):
    """Mascherina a punta di stoffa rossa con l'aquila, tesa dal naso al collo, elastici attorno alle orecchie."""
    cz = -0.03
    # Raggio davanti: tocca naso e mento, poi cade dritta.
    prof = [(-0.63, 0.345), (-0.54, 0.372), (-0.46, 0.398), (-0.36, 0.430), (-0.27, 0.462), (-0.19, 0.486), (-0.13, 0.480), (-0.07, 0.452), (-0.02, 0.420), (0.03, 0.408)]
    fian = [(-0.63, 0.22), (-0.46, 0.245), (-0.34, 0.275), (-0.24, 0.302), (-0.12, 0.322), (0.03, 0.330)]
    A = math.radians(76)

    def raggio(a, y):
        c, s = math.cos(a), math.sin(a)
        f, l = tab(prof, y), tab(fian, y)
        e = 1 / math.sqrt((c / f) ** 2 + (s / l) ** 2)
        # Mai sotto la pelle.
        h = skin.tree.ray_cast(P(0, y, cz) + P(s, 0, c) * 2, -P(s, 0, c))[0] if y > -0.46 else None
        return max(e, (h - P(0, y, cz)).length + 0.016) if h else e
    cima = lambda a: tab([(0, -0.022), (0.16, -0.030), (0.36, -0.062), (0.75, -0.082), (1.33, -0.088)], abs(a))
    fondo = lambda a: tab([(0, -0.622), (0.10, -0.606), (0.35, -0.530), (0.65, -0.435), (0.95, -0.335), (1.33, -0.225)], abs(a))
    nu, nv = 44, 20
    R = [[raggio(A * (2 * j / nu - 1), cima(A * (2 * j / nu - 1)) + (fondo(A * (2 * j / nu - 1)) - cima(A * (2 * j / nu - 1))) * i / nv) for j in range(nu + 1)] for i in range(nv + 1)]
    for _ in range(5):  # stoffa tesa: niente impronta del naso o delle labbra
        S = [[(4 * R[i][j] + R[max(0, i - 1)][j] + R[min(nv, i + 1)][j] + R[i][max(0, j - 1)] + R[i][min(nu, j + 1)]) / 8 for j in range(nu + 1)] for i in range(nv + 1)]
        R = [[max(a, b - 0.004) for a, b in zip(x, y)] for x, y in zip(S, R)]
    dav, die = [], []
    for i in range(nv + 1):
        r1, r2 = [], []
        for j in range(nu + 1):
            a, v = A * (2 * j / nu - 1), i / nv
            y = cima(a) + (fondo(a) - cima(a)) * v
            q = abs(a) / A
            # Pieghe tirate dagli elastici, che si spengono verso il centro; orlo ribattuto.
            h = 0.011 * math.sin(v * 15 + 1.2 * math.sin(a) + 0.8) * liscio(0.42, 0.95, q) + 0.007 * math.sin(v * 9 - 2.5 * q) * liscio(0.15, 0.5, v) * liscio(0.15, 0.6, q)
            bo = min(v * 0.5, (1 - v) * 0.45, (1 - q) * 0.4)
            h += 0.004 * liscio(0.030, 0.020, bo)
            rr = R[i][j] + h
            r1.append(P(math.sin(a) * rr, y, cz + math.cos(a) * rr))
            r2.append(P(math.sin(a) * (rr - 0.012), y, cz + math.cos(a) * (rr - 0.012)))
        dav.append(r1), die.append(r2)
    n0 = (nv + 1) * (nu + 1)
    bm = merge(grid(dav), grid(die))
    bm.verts.ensure_lookup_table()
    idx = lambda i, j: i * (nu + 1) + j
    giro = [idx(0, j) for j in range(nu)] + [idx(i, nu) for i in range(nv)] + [idx(nv, j) for j in range(nu, 0, -1)] + [idx(i, 0) for i in range(nv, 0, -1)]
    for a, b in zip(giro, giro[1:] + giro[:1]):
        bm.faces.new([bm.verts[a], bm.verts[b], bm.verts[b + n0], bm.verts[a + n0]])
    o = add("mascherina", bm, stampa("aquila", 0.9))
    # L'immagine è larga 0,60 unità; in largo si usa l'arco, così l'aquila non si stira ai lati.
    uv_mappa(o, lambda c, m: (0.5 + math.atan2(c.x, c.z - cz) * 0.40 / 0.60, 1 - (0.476 - (900 - 476) / 813 - 0.030 - c.y) / 0.60))
    for t in o.data.materials[0].node_tree.nodes:
        if t.type == "TEX_IMAGE":
            t.extension = "EXTEND"  # ai lati continua il rosso, non un'altra aquila
    out = [paint(o, "#ffffff")]
    el = []
    for s in (-1, 1):
        a = A * s * 0.97
        cor = lambda v: dav[round(v * nv)][nu if s > 0 else 0]
        p0, p1 = cor(0.06), cor(0.92)
        el.append(tube([p0 + P(s * 0.002, 0, 0.012), p0, P(s * 0.322, -0.035, 0.035), P(s * 0.322, 0.050, -0.025), P(s * 0.338, 0.088, -0.095), P(s * 0.352, 0.030, -0.165), P(s * 0.338, -0.080, -0.175), P(s * 0.318, -0.175, -0.125), P(s * 0.306, -0.215, -0.030), p1, p1 + P(s * 0.002, 0, 0.012)], 0.0085, n=34, sides=5))
    out.append(paint(add("elastici", merge(*el), material("nastro", 0.85)), "#a5191d"))
    return out


def mouth_cigarette(skin):
    """Sigaretta all'angolo della bocca: filtro sughero, cartina bianca, brace e cenere."""
    a = skin(0.080, -0.256)[0] + P(0, 0, -0.030)
    b = P(0.252, -0.338, 0.610)
    d = b - a
    L = d.length
    ax, at = (d.x, d.z, -d.y), (a.x, a.z, -a.y)
    r = 0.0185
    F = 0.42 * L
    filtro = lathe([(0, 0), (r * 0.80, 0.0), (r * 0.94, 0.004), (r * 0.90, 0.030)] + [(r, 0.045 + (F - 0.045) * i / 9) for i in range(10)] + [(r + 0.0012, F - 0.0005), (r + 0.0012, F)], at, ax, 26)
    carta = lathe([(r - 0.0006, F)] + [(r - 0.0004 + 0.0004 * math.sin(i * 1.7), F + (L - F) * i / 10) for i in range(1, 11)], at, ax, 26)
    u = d.normalized()
    puntini = random.Random(2)

    def sughero(c, n):
        return mix(srgb("#c07f35"), srgb("#e3ab5e"), 0.45 + 0.9 * noise.noise(c * 70))

    def bianco(c, n):
        t = (P(*c) - a).dot(u) / L
        q = mix(srgb("#f3f1f0"), srgb("#cfc9c6"), 0.3 * max(0, noise.noise(c * 40)))
        return mix(q, srgb("#6e5a4c"), liscio(0.955, 1.0, t))  # la cartina brucia al bordo
    out = [paint(add("filtro", filtro, material("carta", 0.75)), sughero), paint(add("cartina", carta, material("carta", 0.75)), bianco)]
    out.append(paint(add("filetto", lathe([(r, F - 0.004), (r + 0.0022, F - 0.003), (r + 0.0022, F + 0.001), (r - 0.0004, F + 0.002)], at, ax, 26), material("oro", 0.35, 0.5)), "#d9a53a"))
    # Cenere con la brace che traspare.
    ce = lathe([(r - 0.0006, L - 0.002), (r - 0.001, L + 0.006), (r - 0.002, L + 0.016), (r - 0.004, L + 0.026), (r * 0.55, L + 0.033), (r * 0.25, L + 0.035), (0, L + 0.035)], at, ax, 26)
    for v in ce.verts:
        t = (v.co - a).dot(u) - L
        v.co += noise.noise_vector(v.co * 120) * 0.0035 * liscio(0.002, 0.012, t)

    def brace(c, n):
        t = (P(*c) - a).dot(u) - L
        k = noise.noise(c * 95)
        q = mix(srgb("#4a4648"), srgb("#a29c9b"), 0.5 + 0.8 * k)
        return mix(q, srgb("#e2521a"), liscio(0.012, 0.004, t + 0.006 * k) + 0.35 * liscio(0.25, 0.5, -k))
    out.append(paint(add("cenere", ce, material("cenere", 0.95)), brace))
    return out


ORDINE = ("hat_bauli hat_carbon_helmet hat_chicken hat_clam_closed hat_clam_open hat_helmet_moto hat_jellyfish hat_jiad hat_muratozoo hat_nido hat_pumpkin hat_shark "
          "hair_ricci hair_short hair_very_short glasses_aviator_orange glasses_orange glasses_veloci facial_beard_short facial_mustache_big mouth_albania mouth_cigarette").split()
PIECES = {n: globals()[n] for n in ORDINE if n in globals()}

# Inquadrature: (altezza del centro, lato). Col corpo sotto quando il pezzo arriva alle spalle.
VISTE = {"hat_clam_closed": (0.05, 1.9), "hat_clam_open": (0.05, 1.9), "hat_pumpkin": (0.12, 1.7), "hat_shark": (0.15, 1.75), "hat_muratozoo": (0.2, 1.65), "hat_jellyfish": (0.15, 1.6), "hat_jiad": (-0.1, 1.5), "hat_nido": (0.2, 1.6), "hat_chicken": (0.25, 1.5), "hat_bauli": (0.1, 1.4), "hair_short": (0.12, 1.15), "hat_helmet_moto": (0.1, 1.35), "hat_carbon_helmet": (0.05, 1.35)}
CORPO = {"hat_clam_closed", "hat_clam_open", "hat_pumpkin", "hat_shark", "hat_muratozoo", "hat_jiad", "hat_carbon_helmet", "hat_bauli", "hat_helmet_moto", "mouth_albania", "hair_ricci"}


def _anteprima(path, centre, size, *a, **k):
    n = os.path.basename(path)
    if n == "tutti":
        return
    y, s = VISTE.get(n, (0.06, 1.25) if n[:3] == "hat" else (0.05, 1.12))
    corpo = []
    if n in CORPO:
        corpo = load("body_base")
        m = (Matrix.Translation(P(*HEAD_AT)) @ Matrix.Scale(HEAD_SCALE, 4)).inverted()
        for o in corpo:
            if not o.parent:
                o.matrix_world = m @ o.matrix_world
        bpy.context.view_layer.update()
    if os.environ.get("VICINO"):  # dettagli
        y, s, k = float(os.environ["VICINO"]), float(os.environ.get("LATO", 0.7)), {"res": 700, "angles": (0, 40, 90, 180)}
    _vista(path, (0, y, 0), s, *a, **k)
    for o in corpo:
        bpy.data.objects.remove(o)


lib.bake_ao, lib.preview = _ao, _anteprima

if __name__ == "__main__":
    run_testa(PIECES)
