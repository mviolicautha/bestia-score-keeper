"""
I primi cappelli del catalogo, rifatti da capo in Blender. Uno per funzione, in unità della testa.

  blender -b --factory-startup -P vecchi_cappelli.py -- <cartella-uscita> <cartella-anteprime|-> [pezzo …]

Le superfici vengono da cappelli.py (mappa, guscio, rilievo); stoffe e paglie sono immagini in stampe/vecchi_cappelli,
disegnate da disegna.mjs.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib  # noqa: E402
import cappelli  # noqa: E402
from cappelli import *  # noqa: E402,F403

STAMPE = os.path.join(HERE, "stampe", "vecchi_cappelli")
PI = math.pi
VISTE = {"hat_cappello_gnomo": (0.27, 1.62), "hat_sombrero": (0.25, 1.95), "hat_cowboy": (0.15, 1.55), "hat_straw_hat": (0.12, 1.55), "hat_strange": (0.27, 1.62), "hat_finanziere": (0.19, 1.5)}


# ---------------------------------------------------------------- attrezzi

def stoffa(nome, ruvido=0.92):
    k = f"stampa_{nome}"
    return bpy.data.materials.get(k) or image_material(k, os.path.join(STAMPE, f"{k}.png"), ruvido)


def stampato(name, img, us, vs, pos, uvf, tono=None, ruvido=0.92, **kw):
    """mappa() con la stoffa stampata: uvf(u, v, punto app) -> (s, t); tono(punto, u, v) -> grigio che scurisce."""
    uv = []

    def col(k, c, u, v):
        uv.append((u, v, c))
        g = tono(c, u, v) if tono else 1.0
        return (g, g, g)

    o = mappa(name, stoffa(img, ruvido), us, vs, pos, col, **kw)
    lay = o.data.uv_layers.new(name="UVMap")
    giro = max(us) - min(us) > 6
    cima = giro and (pos(0.3, 1.0) - pos(2.3, 1.0)).length < 1e-3
    for p in o.data.polygons:
        q = [uv[i] for i in p.vertices]
        a = [x[0] for x in q]
        if giro and max(a) - min(a) > PI:
            a = [x + TAU if x < 0 else x for x in a]
        poli = [i for i, x in enumerate(q) if x[1] > 1 - 1e-6]
        if cima and poli and len(poli) < len(q):  # in cima la u non conta: prende quella dei vicini
            m = sum(x for i, x in enumerate(a) if i not in poli) / (len(q) - len(poli))
            for i in poli:
                a[i] = m
        for l, x, y in zip(p.loop_indices, a, q):
            lay.data[l].uv = uvf(x, y[1], y[2])
    return o


def arco(pos, u, n=60):
    """Lunghezza sulla superficie dal bordo (v = 0) lungo il meridiano u."""
    t, d, p = [0.0], 0.0, pos(u, 0)
    for i in range(n):
        q = pos(u, (i + 1) / n)
        d += (q - p).length
        t.append(d)
        p = q

    def f(v):
        k = min(n - 1e-6, max(0, v * n))
        i = int(k)
        return t[i] + (t[i + 1] - t[i]) * (k - i)

    f.tutto = d
    return f


def fodera(pos, basso, colore, dentro=0.018, nu=36, nv=8, mat=None):
    """Interno del cappello, un po' più stretto e girato verso la testa."""
    o = mappa("fodera", mat or material("fodera", 0.95), passi(-PI, PI, nu), passi(0, 0.95, nv), rilievo(pos, lambda u, v, c: -dentro), colore, campo=(lambda u, v: pos(u, v).z - basso(u) - 0.004) if basso else None)
    for p in o.data.polygons:
        p.flip()
    return o


def fascia(pos, y0, y1, colore, mat, su=0.014, nu=56, name="fascia", giu=0.004, u0=-PI, u1=PI, tondo=0.35):
    """Nastro bombato attorno alla cupola tra le quote y0(u) e y1(u)."""
    y0 = y0 if callable(y0) else (lambda u, k=y0: k)
    y1 = y1 if callable(y1) else (lambda u, k=y1: k)
    chiuso = u1 - u0 > 6.2
    righe = []
    for u in passi(u0, u1, nu)[: nu if chiuso else nu + 1]:
        a, b = quota(pos, u, y0(u)), quota(pos, u, y1(u))
        fila = []
        for t, h in ((0.0, -giu), (0.02, su * (1 - tondo)), (0.18, su), (0.82, su), (0.98, su * (1 - tondo)), (1.0, -giu)):
            v = a + (b - a) * t
            fila.append(pos(u, v) + normale(pos, u, v, (0, 1)) * h)
        righe.append(fila)
    return paint(add(name, grid(righe, close_u=True, close_v=chiuso), mat), colore)


def bordino(pos, v, r, colore, mat, nu=64, lati=6, name="bordino", schiaccia=1.0, verso=1, dentro=0.0, su=0.0):
    """Tubo lungo il filo di una tesa: v numero o funzione di u."""
    v = v if callable(v) else (lambda u, k=v: k)
    righe = []
    for u in passi(-PI, PI, nu)[:-1]:
        p, n = pos(u, v(u)), normale(pos, u, v(u), (0, 1), verso)
        t = (pos(u + 1e-3, v(u + 1e-3)) - p).normalized()
        f = n.cross(t).normalized()
        if f.dot(p - pos(u, v(u) - 0.05)) < 0:
            f = -f
        p = p - f * dentro + n * su
        righe.append([p + (n * math.cos(a) * schiaccia + f * math.sin(a)) * r for a in (TAU * i / lati for i in range(lati))])
    return paint(add(name, grid(righe, close_u=True, close_v=True), mat), colore)


def ricamo(testo, alto, font, posto, spess, tinte, passo=0.008, grasso=0.0, spazio=1.0):
    """Lettere ricamate gonfie: righe di filo orizzontali di due tinte alternate."""
    f = scritta(testo, alto, font, grasso, 3)
    ys = [v.co.y for v in f.verts]
    y0 = min(ys)
    for i in range(1, int((max(ys) - y0) / passo) + 1):
        bmesh.ops.bisect_plane(f, geom=f.verts[:] + f.edges[:] + f.faces[:], plane_co=(0, y0 + i * passo, 0), plane_no=(0, 1, 0), dist=1e-4)
    k = f.faces.layers.int.new("k")
    for q in f.faces:
        q[k] = 1 + int((q.calc_center_median().y - y0) / passo) % 2
    bmesh.ops.triangulate(f, faces=f.faces)
    applica(f, posto, spess, 0.004)
    bmesh.ops.split_edges(f, edges=[e for e in f.edges if len({q[k] for q in e.link_faces}) > 1])
    cols = []
    f.verts.index_update()
    for v in f.verts:
        cols.append(tinta(tinte[v.link_faces[0][k] if v.link_faces else 0]))
    o = paint(add("ricamo", f, material("filo", 0.8), smooth=False), "#ffffff")
    for d, c in zip(o.data.color_attributes["Color"].data, cols):
        d.color = (*c, 1)
    return o


def sfumata(*tinte):
    """Colore che cambia lungo t: ((t, tinta), …)."""
    t = [(k, tinta(c)) for k, c in tinte]
    return lambda x: [lerp_table([(k, c[i]) for k, c in t], x) for i in range(3)]


# ---------------------------------------------------------------- bandana

def hat_bandana_green(skin):
    """Bandana verde annodata dietro: calotta aderente con la stampa a goccioline, pieghe verso il nodo, due code."""
    sopra = guscio([(-0.10, 0.360, -0.10, 0.318, -0.10, 0.400), (0.02, 0.385, 0.02, 0.342, 0.02, 0.442), (0.14, 0.412, 0.14, 0.350, 0.14, 0.452), (0.25, 0.392, 0.25, 0.340, 0.25, 0.438), (0.35, 0.330, 0.35, 0.298, 0.35, 0.375), (0.44, 0.215, 0.44, 0.205, 0.44, 0.270), (0.495, 0.098, 0.495, 0.095, 0.495, 0.135), (0.508, 0, 0.508, 0, 0.508, 0)])
    basso = lambda u: tab([(-0.4, 0.222), (0, 0.236), (0.4, 0.222), (0.8, 0.168), (1.15, 0.118), (1.6, 0.112), (2.2, 0.075), (2.8, 0.020), (PI, 0.005), (3.5, 0.02)], abs(u))
    nodo = app(sopra(PI, quota(sopra, PI, 0.085)))

    def pieghe(u, v, c):
        # Il tessuto tira verso il nodo: solchi a raggiera dietro e ai lati, stoffa molle in cima.
        d = c - nodo
        r = d.length
        a = math.atan2(d.y, abs(d.x) + 1e-6)
        k = smoothstep(0.62, 0.10, r) * smoothstep(0.02, 0.10, r)
        raggi = 0.017 * k * math.sin(a * 11 + 2.0 * noise.noise(c * 3)) * (0.6 + 0.5 * noise.noise(c * 5))
        molle = 0.010 * noise.noise(c * 4.5) * smoothstep(1, 0.85, v) + 0.006 * math.sin(c.y * 26 + 5 * noise.noise(c * 2.5)) * smoothstep(0.55, 1.1, abs(u)) * smoothstep(2.2, 1.4, abs(u)) * smoothstep(0.42, 0.25, c.y)
        orlo = 0.006 * math.exp(-(((c.y - basso(u) - 0.012) / 0.012) ** 2))
        return 0.004 + 0.010 * k + raggi + molle + orlo

    base = rilievo(sopra, pieghe)
    a0 = arco(sopra, 0.0)
    alto = a0.tutto
    uvf = lambda u, v, c: (abs(u) / PI, (alto - a0(v)) and 1 - (alto - a0(v)) / 0.72)
    out = [stampato("bandana", "bandana", passi(-PI, PI, 72), passi(0, 1, 22), base, uvf, campo=lambda u, v: sopra(u, v).z - basso(u), livelli=(0.012,), spessore=0.012, solo_orlo=True)]
    out.append(fodera(sopra, basso, "#123f24", 0.008, 40, 9))

    # Nodo: due bozzi incrociati e una fascetta, con le code che scappano ai lati.
    verde = lambda c, n: macchie(c, "#22763f", "#338c50", "#134d28", 9)
    n0 = P(nodo.x, nodo.y, nodo.z - 0.030)
    pezzi = []
    for s in (-1, 1):
        def bozzo(u, v, s=s):
            q = ovoide((s * 0.036, nodo.y + 0.004 * s, nodo.z - 0.030), (0.074, 0.056, 0.042), (0.8, 1), Matrix.Rotation(math.radians(24 * s), 3, "Z"))
            return q(u, v)
        pezzi.append(mappa("bozzo", material("cotone", 0.92), passi(-PI, PI, 14), passi(0, 1, 9), rilievo(bozzo, lambda u, v, c: 0.007 * math.sin(3 * u + 5 * v)), lambda k, c, u, v: verde(c, 0)))
    fas = tube([P(nodo.x - 0.012, nodo.y + 0.050, nodo.z - 0.018), P(nodo.x - 0.004, nodo.y + 0.030, nodo.z - 0.066), P(nodo.x + 0.008, nodo.y - 0.020, nodo.z - 0.070), P(nodo.x + 0.014, nodo.y - 0.052, nodo.z - 0.024)], 0.036, n=10, sides=10, flat=0.5, normal=P(0, 0, -1))
    pezzi.append(paint(add("fascetta", fas, material("cotone", 0.92)), verde))
    out.append(unisci("nodo", pezzi))

    for s in (-1, 1):
        asse = [(s * 0.03, nodo.y - 0.005, nodo.z - 0.030, 0.022), (s * 0.13, nodo.y + 0.045, nodo.z - 0.045, 0.058), (s * 0.25, nodo.y + 0.085, nodo.z + 0.015, 0.086), (s * 0.345, nodo.y + 0.085, nodo.z + 0.105, 0.080), (s * 0.415, nodo.y + 0.045, nodo.z + 0.175, 0.012)]

        def coda(u, v, s=s, asse=asse):
            x, y, z, w = curva(asse, min(4, max(0, v * 4)))
            onda = 0.016 * math.sin(u * 3.2 + v * 6) * math.sin(PI * min(1, v * 1.1))
            return P(x + s * onda * 0.5, y - u * w - 0.03 * v * (u > 0) * u, z - onda - 0.012 * u * u)

        out.append(stampato("coda", "bandana", passi(-1, 1, 10), passi(0, 1, 14), coda, lambda u, v, c: (0.20 + 0.42 * v, 0.17 - 0.15 * u), spessore=0.011, verso=-s))
    return out


# ---------------------------------------------------------------- berretti con visiera

SPICCHI = [i * PI / 3 for i in range(-3, 4)]


def berretto(righe, tela, molle=1.0, lungo=0.262, scende=(0.20, 0.55, 0.05), filo=None, livelli=(), nv=20, apri=66):
    """
    Berretto a sei spicchi: calotta, fodera, visiera curva, impunture, bottone, occhielli.
    tela: dizionario con colore/stampa. Restituisce pezzi e superfici per aggiungerci sopra il resto.
    """
    sopra = guscio(righe)
    dist = lambda u: min(abs(u - a) for a in SPICCHI)
    largo = lambda v: 0.36 * math.cos(min(1, v) * PI / 2) ** 0.8 + 0.004

    def forma(u, v, c):
        d = dist(u) * largo(v)
        cima = smoothstep(1.0, 0.90, v)
        cuc = -0.007 * math.exp(-((d / 0.009) ** 2)) * cima
        gonfio = 0.012 * smoothstep(0, 0.10, d) * cima * smoothstep(0, 0.15, v)
        m = 0.018 * noise.noise(c * 4.0 + Vector((3, 0, 1))) + 0.009 * noise.noise(c * 9)
        pieghe = 0.009 * (1 - abs(noise.noise(Vector((u * 2.2 + v * 3, v * 7 - u, 4)))) * 5) * smoothstep(0.03, 0.2, v) * smoothstep(0.85, 0.5, v) * smoothstep(0.02, 0.08, d)
        return cuc + gonfio + molle * (m + pieghe) * smoothstep(0, 0.12, v) * cima

    base = rilievo(sopra, forma)
    us = []
    for a, b in zip(SPICCHI, SPICCHI[1:]):
        us += [a + (b - a) * t for t in (0, 0.030, 0.075, 0.16, 0.28, 0.42, 0.58, 0.72, 0.84, 0.925, 0.970)]
    us.append(PI)
    A = math.radians(apri)

    def visiera(u, v):
        a = u * A
        c = app(sopra(a, 0.0))
        l = lungo * max(0, 1 - abs(u) ** 2.6) ** 0.62 + 0.012
        t = v * l
        o = Vector((math.sin(a) * 0.35, 0, 1)).normalized()
        y = c.y + 0.012 - scende[0] * t - scende[1] * t * t - scende[2] * v * abs(u) ** 2 * (1 - abs(u) ** 6)
        x, z = c.x + o.x * t * 0.9, c.z + o.z * t - 0.006
        return P(x, y + 0.004 * molle * noise.noise(Vector((x * 9, z * 9, 0))), z)

    tela.dist, tela.largo, tela.sopra = dist, largo, sopra
    vis_kw = dict(campo=filo or (lambda u, v: 1 - v - 0.02), livelli=livelli, spessore=0.017, verso=-1)
    calotta, vis = tela.calotta(us, passi(0, 1, nv), base), tela.visiera(passi(-1, 1, 40), passi(0, 1, 8), visiera, vis_kw)
    pt = []
    for a in SPICCHI[:-1]:
        for s in (-1, 1):
            pt += [(a + s * 0.021 / largo(0.05 + 0.068 * i), 0.05 + 0.068 * i, 0, 1) for i in range(13)]
    pt += [(-PI + TAU * i / 56, 0.075, 1, 0) for i in range(56)]
    punti = [trattini(base, pt, 0.021, 0.0052)]
    cima = base(0, 1)
    bott = lathe([(0.034, -0.012), (0.036, 0.002), (0.030, 0.012), (0.016, 0.018), (0, 0.020)], app(cima), (0, 1, 0), 18)
    occ = []
    for i in range(6):
        u, v = -PI + PI / 6 + i * PI / 3, 0.70
        occ.append(lathe([(0.013, -0.003), (0.014, 0.003), (0.010, 0.0045), (0.006, 0.002), (0, 0.0015)], app(base(u, v)), app(normale(base, u, v, (0, 1))), 12))
    f = fodera(sopra, None, tela.dentro)
    return dict(calotta=calotta, visiera=vis, punti=punti, bottone=bott, occhielli=occ, fodera=f, base=base, vpos=visiera, sopra=sopra)


class Mimetica:
    dentro = "#23241a"

    def calotta(s, us, vs, base):
        # Ogni spicchio è tagliato da un pezzo di stoffa diverso, come nei berretti veri.
        ar = arco(s.sopra, 0.3)

        def uvf(u, v, c, i=None):
            return (u, ar(v))

        o = stampato("calotta", "camo", us, vs, base, uvf, spessore=0.014, solo_orlo=True)
        lay = o.data.uv_layers.active.data
        largo = s.largo
        vv = {}
        for p in o.data.polygons:
            m = sum(lay[l].uv[0] for l in p.loop_indices) / len(p.loop_indices)
            i = min(5, max(0, int((((m + PI) % TAU) / TAU) * 6)))
            for l in p.loop_indices:
                u, t = lay[l].uv
                x = ((u + PI) - (i + 0.5) * PI / 3)
                x = (x + PI) % TAU - PI
                y = s.sopra(0.3, 0)
                k = vv.setdefault(round(t, 5), 0.36 * math.cos(min(1, t / ar.tutto) * PI / 2) ** 0.6)
                lay[l].uv = ((x * k + 0.37 * i * 1.31) / 0.62, (t + 0.23 * i * i) / 0.62)
        return o

    def visiera(s, us, vs, pos, kw):
        o = stampato("visiera", "camo", us, vs, pos, lambda u, v, c: (c.x / 0.62 + 0.31, c.z / 0.62 + 0.4), **kw)
        return o


def hat_cap_camo(skin):
    """Berretto mimetico: sei spicchi rigidi, visiera ben curva con le cuciture, scritta arancione ricamata in rilievo."""
    righe = [(0.318, 0.425, 0.175, 0.354, 0.12, 0.458), (0.430, 0.428, 0.30, 0.352, 0.25, 0.462), (0.535, 0.390, 0.43, 0.326, 0.40, 0.432), (0.608, 0.290, 0.545, 0.252, 0.53, 0.325), (0.645, 0.140, 0.622, 0.135, 0.620, 0.175), (0.655, 0, 0.655, 0, 0.655, 0)]
    b = berretto(righe, Mimetica(), 0.35, 0.285, (0.18, 0.62, 0.115))
    base, vis = b["base"], b["vpos"]
    filo = material("filo", 0.8)
    pt = []
    for k in (0.22, 0.42, 0.62, 0.82, 0.93):
        pt += [(-0.93 + 1.86 * i / 40, k, 1, 0) for i in range(41)]
    b["punti"].append(trattini(vis, pt, 0.017, 0.0040, -0.002))
    # Il verso della visiera è all'ingiù: le impunture vanno sul lato sopra.
    for v in b["punti"][1].verts:
        v.co += Vector((0, 0, 0.0042))
    ar = arco(base, 0)
    a0 = 0.158

    def posto(x, y):
        t = a0 + y - 0.55 * x * x
        lo, hi = 0.0, 1.0
        for _ in range(18):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if ar(m) < t else (lo, m)
        u = x / 0.375
        return base(u, lo), normale(b["sopra"], u, lo, (0, 1))

    testo = ricamo("TRUMP", 0.112, "arialbd.ttf", posto, 0.015, ["#b4521a", "#e07a2e", "#cf6a22"], 0.0085, 0.02)
    punti = paint(add("impunture", merge(*b["punti"]), filo), "#39412a")
    bott = paint(add("bottone", b["bottone"], material("tela", 0.9)), "#4a5130")
    occ = paint(add("occhielli", merge(*b["occhielli"]), filo), "#3c3a2a")
    return [b["calotta"], b["fodera"], b["visiera"], testo, unisci("rifiniture", [punti, bott, occ])]


class Logora:
    dentro = "#3a2f2c"

    def tinte(s, c, u, v, extra=0.0):
        b = macchie(c, "#876858", "#967766", "#725547", 8.0, 5)
        t = 1 + 0.10 * noise.noise(Vector((c.x * 60 + c.y * 60, c.y * 14, c.z * 45)))
        d = s.dist(u) * s.largo(v)
        ch = 0.40 * math.exp(-(((d - 0.012) / 0.010) ** 2)) + extra
        g = srgb("#b39c8f")
        return [(b[i] * (1 - ch) + g[i] * ch) * t for i in range(3)]

    def calotta(s, us, vs, base):
        return mappa("calotta", material("tela", 0.95), us, vs, base, lambda k, c, u, v: s.tinte(c, u, v), spessore=0.014, solo_orlo=True, orlo="#5b4c47")

    def visiera(s, us, vs, pos, kw):
        filo = kw["campo"]

        def col(k, c, u, v):
            b = s.tinte(c, 0.5, 0.2)
            d = filo(u, v)
            w = smoothstep(0.09, 0.0, d) * 0.55
            riga = 0.0
            for q in (0.17, 0.36, 0.55):
                riga += 0.22 * math.exp(-(((d - q) / 0.018) ** 2))
            g = srgb("#c9b3a6")
            return [b[i] * (1 - w) * (1 - riga) + g[i] * w for i in range(3)]

        return mappa("visiera", material("tela", 0.95), us, vs, pos, col, interno="#4a3a3e", orlo="#b5a094", **kw)


def strappi(base, visiera, filo, su_calotta, su_visiera, morsi, rnd):
    """Tela lisa: chiazze chiare, buchi scuri, trama rimasta e filacce lungo il filo della visiera."""
    lisi, buchi, fili = [], [], []

    def lembo(b, su, a0, b0, a1, b1, w, h):
        d = Vector((a1 - a0, b1 - b0)).normalized() * w
        b.faces.new([b.verts.new(su(*q, h)) for q in ((a0 - d.y, b0 + d.x), (a0 + d.y, b0 - d.x), (a1 + d.y, b1 - d.x), (a1 - d.y, b1 + d.x))])

    def strappo(pos, u, v, rx, ry, giro, verso, n):
        q, c = normale(pos, u, v, (0, 1), verso), pos(u, v)
        e = pos(u + 1e-3, v) - pos(u - 1e-3, v)
        x = (e - q * e.dot(q)).normalized()
        y = q.cross(x)
        x, y = x * math.cos(giro) + y * math.sin(giro), y * math.cos(giro) - x * math.sin(giro)
        su = lambda a, b, h: posa(pos, c + x * a + y * b, u, v, (0, 1), verso, h)
        for k, h, dove in ((1.0, 0.0024, lisi), (0.60, 0.0040, buchi)):
            b = bmesh.new()
            vs = []
            for i in range(16):
                a, m = TAU * i / 16, k * rnd.uniform(0.74, 1.2)
                vs.append(b.verts.new(su(math.cos(a) * rx * m, math.sin(a) * ry * m, h)))
            o = b.verts.new(su(0, 0, h))
            for i in range(16):
                b.faces.new([vs[i - 1], vs[i], o])
            dove.append(b)
        b = bmesh.new()
        for i in range(n):
            t = (i + 0.5) / n * 2 - 1
            k = math.sqrt(1 - t * t) * 0.72
            lembo(b, su, -rx * k, t * ry * 0.62 + rnd.uniform(-1, 1) * ry * 0.08, rx * k, t * ry * 0.62 + rnd.uniform(-1, 1) * ry * 0.12, 0.0022, 0.0058)
        for i in range(20):
            a = rnd.uniform(0, TAU)
            k, l, j = rnd.uniform(0.8, 1.05), rnd.uniform(1.15, 1.6), a + rnd.uniform(-0.35, 0.35)
            lembo(b, su, math.cos(a) * rx * k, math.sin(a) * ry * k, math.cos(j) * rx * l, math.sin(j) * ry * l, 0.0018, 0.0052)
        fili.append(b)

    for q in su_calotta:
        strappo(base, *q, 1, 5)
    for q in su_visiera:
        strappo(visiera, *q, -1, 3)
    b = bmesh.new()
    for i in range(220):
        u = rnd.uniform(-0.93, 0.93)
        lo, hi = 0.4, 1.0
        for _ in range(14):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if filo(u, m) > 0 else (lo, m)
        dens = max(math.exp(-(((u - m) / w) ** 2)) for m, w, h in morsi)
        if rnd.random() > 0.2 + dens:
            continue
        p, t = visiera(u, lo), (visiera(u, lo) - visiera(u, lo - 0.05)).normalized()
        w = (visiera(u + 0.01, lo) - visiera(u - 0.01, lo)).normalized()
        d = (t + w * rnd.uniform(-0.8, 0.8) + Vector((0, 0, rnd.uniform(-0.6, 0.3)))).normalized()
        p = p - t * 0.004 - Vector((0, 0, rnd.uniform(0.0, 0.014)))
        b.faces.new([b.verts.new(p + w * 0.003), b.verts.new(p - w * 0.003), b.verts.new(p + d * rnd.uniform(0.008, 0.024) * (0.5 + dens))])
    fili.append(b)
    return lisi, buchi, fili


def hat_d(skin):
    """Berretto da baseball marrone slavato e sfilacciato, con la D nell'ovale scuro applicato davanti."""
    rnd = random.Random(4)
    morsi = [(-0.62, 0.13, 0.12), (0.03, 0.16, 0.12), (0.52, 0.09, 0.13), (0.86, 0.06, 0.18), (-0.88, 0.05, 0.12), (0.30, 0.05, 0.04)]

    def filo(u, v):
        d = 1 - v - 0.012 - 0.02 * abs(noise.noise(Vector((u * 14, 8, 1))))
        for m, w, h in morsi:
            d -= h * math.exp(-(((u - m) / w * 1.6) ** 4)) * (0.75 + 0.5 * noise.noise(Vector((u * 40, 1, 6))))
        return d

    righe = [(0.318, 0.425, 0.172, 0.352, 0.12, 0.458), (0.420, 0.420, 0.29, 0.348, 0.25, 0.460), (0.515, 0.370, 0.415, 0.318, 0.39, 0.428), (0.585, 0.265, 0.525, 0.245, 0.515, 0.318), (0.620, 0.130, 0.602, 0.130, 0.600, 0.168), (0.630, 0, 0.630, 0, 0.630, 0)]
    b = berretto(righe, Logora(), 0.8, 0.262, (0.22, 0.62, 0.10), filo, (0.10,))
    base, vis = b["base"], b["vpos"]
    lisi, buchi, fili = strappi(base, vis, filo, [(0.98, 0.50, 0.034, 0.060, 0.2), (0.80, 0.70, 0.018, 0.030, 0.6), (-1.15, 0.36, 0.012, 0.050, 0.0), (1.55, 0.25, 0.022, 0.036, 0.3), (-2.3, 0.50, 0.030, 0.020, 0.3), (2.6, 0.30, 0.018, 0.034, -0.4)], [(-0.45, 0.74, 0.042, 0.015, -0.2), (0.10, 0.62, 0.050, 0.013, 0.05), (0.62, 0.66, 0.032, 0.014, 0.4)], morsi, rnd)

    # Toppa: ovale sfilacciato, dentro la D corsiva con il suo occhio e i due spicchi laterali.
    piano = surface(b["calotta"])
    c0 = 0.470
    posto = lambda x, y: piano(x, c0 + y)
    ov = lambda rx, ry, n=40, j=0.0: [(rx * math.cos(TAU * i / n) * (1 + j * rnd.uniform(-1, 1)), ry * math.sin(TAU * i / n) * (1 + j * rnd.uniform(-1, 1))) for i in range(n)]
    A, B = 0.124, 0.050
    lisi.append(applica(figura([[ov(A + 0.013, B + 0.013, 44, 0.035)]]), posto, 0.0035, fianchi=False))
    inc = lambda pts: [(x + 0.36 * y, y) for x, y in pts]
    D = lambda k: inc(liscia([(-0.044 - k, 0.036 + k), (0.0, 0.037 + k), (0.034 + k * 0.7, 0.028 + k * 0.7), (0.048 + k, 0.004), (0.036 + k * 0.7, -0.024 - k * 0.7), (0.004, -0.036 - k), (-0.044 - k, -0.037 - k), (-0.045 - k, 0.0)], 3))
    occhio = inc([(-0.016, 0.017), (0.006, 0.017), (0.017, 0.006), (0.016, -0.007), (0.005, -0.017), (-0.016, -0.017)])
    # I due lati dell'ovale: tagliati dall'inclinata della D.
    mezzo = lambda s: [(A * math.cos(t), B * math.sin(t)) for t in passi(-1.02 if s > 0 else PI - 1.06, 1.02 if s > 0 else PI + 1.06, 16)] + [(x, y) for x, y in ([(0.071, 0.030), (0.074, 0.004), (0.050, -0.036)] if s > 0 else [(-0.076, -0.040), (-0.058, 0.0), (-0.044, 0.040)])]
    toppa = applica(figura([[D(0.0), occhio], [mezzo(1)], [mezzo(-1)]]), posto, 0.0085)
    scura = paint(add("toppa", toppa, material("filo", 0.8), smooth=False), lambda c, n: [k * (0.85 + 0.35 * noise.noise(c * 60)) for k in srgb("#3f3a3b")])
    filo_m, buio = material("filo", 0.8), material("fodera", 0.95)
    chiari = paint(add("filacce", merge(*fili), filo_m, smooth=False), lambda c, n: [k * (0.8 + 0.35 * noise.noise(c * 90)) for k in srgb("#dcc6b8")])
    liso = paint(add("liso", merge(*lisi), filo_m), lambda c, n: [k * (0.85 + 0.35 * noise.noise(c * 70)) for k in srgb("#b7a093")])
    punti = paint(add("impunture", merge(*b["punti"]), filo_m), "#a8968c")
    fori = paint(add("strappi", merge(*buchi), buio), "#332a2b")
    occ = paint(add("occhielli", merge(*b["occhielli"]), filo_m), "#5c4c48")
    bott = paint(add("bottone", b["bottone"], material("tela", 0.95)), "#7d6b64")
    return [b["calotta"], b["fodera"], b["visiera"], unisci("filo", [punti, chiari, liso, scura]), unisci("buchi", [fori, occ, bott])]


# ---------------------------------------------------------------- tese e cupole

def oro():
    return material("oro", 0.32, 0.55)


def hat_cappello_gnomo(skin):
    """Cilindro verde da folletto: tuba che si apre in alto, tesa con il filo arrotolato, nastro nero e fibbia d'oro."""
    feltro, seta = material("feltro", 0.88), material("seta", 0.6)
    tuba = guscio([(0.215, 0.425, 0.215, 0.345, 0.215, 0.435), (0.30, 0.418, 0.30, 0.340, 0.30, 0.430), (0.43, 0.415, 0.43, 0.340, 0.43, 0.428), (0.58, 0.422, 0.58, 0.350, 0.58, 0.435), (0.72, 0.442, 0.72, 0.370, 0.72, 0.455), (0.84, 0.472, 0.84, 0.400, 0.84, 0.483), (0.915, 0.492, 0.915, 0.420, 0.915, 0.502), (0.948, 0.484, 0.948, 0.412, 0.948, 0.494), (0.962, 0.440, 0.962, 0.372, 0.962, 0.450), (0.955, 0.24, 0.955, 0.20, 0.955, 0.245), (0.952, 0, 0.952, 0, 0.952, 0)])

    def molle(u, v, c):
        return 0.010 * noise.noise(c * 2.6 + Vector((1, 2, 3))) * smoothstep(0.03, 0.2, v) * smoothstep(1.0, 0.85, v)

    base = rilievo(tuba, molle)
    verde = lambda k, c, u, v: macchie(c, "#155022", "#1a5c29", "#11431c", 4)
    vs = passi(0, 0.6, 9) + passi(0.6, 0.82, 11)[1:] + passi(0.82, 1, 3)[1:]
    out = [mappa("tuba", feltro, passi(-PI, PI, 56), vs, base, verde)]

    def tesa(u, v):
        v = max(0, v)
        s, c = math.sin(u), math.cos(u)
        a = app(tuba(u, 0.02))
        R = Vector((0.555 * s, 0, CZ + (0.665 if c > 0 else 0.655) * c))
        x, z = a.x + (R.x - a.x) * v, a.z + (R.z - a.z) * v
        # Quasi piana, con i lati che risalgono e il davanti appena in giù.
        y = 0.235 + 0.020 * v**2.2 * (s * s * 3.4 - 0.9) + 0.006 * math.sin(3 * u + 1) * v
        return P(x, y, z)

    out.append(mappa("tesa", feltro, passi(-PI, PI, 56), passi(0, 1, 6), tesa, verde, spessore=0.026, interno="#0f3b19", orlo="#11431c", verso=-1))
    out.append(bordino(tesa, 0.985, 0.0215, "#145021", feltro, 56, 9, verso=-1, su=-0.011))
    out = [unisci("cilindro", out), fodera(tuba, None, "#10381a", 0.022, 36, 6)]
    out[1].data.transform(Matrix.Translation((0, 0, -0.004)))

    nero = lambda c, n: [k * (1 + 0.5 * abs(math.sin(c.y * 260))) for k in srgb("#1b1b1f")]
    y0, y1 = 0.262, 0.398
    out.append(fascia(base, y0, y1, nero, seta, 0.015, 60, "nastro"))

    # Fibbia: cornice d'oro smussata che segue la curva della tuba.
    w, h, yc = 0.104, 0.098, 0.335
    giro = []
    r = 0.022
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        giro += [(sx * (w - r) + math.cos(math.radians(a0 + 22.5 * i)) * r, yc + sy * (h - r) + math.sin(math.radians(a0 + 22.5 * i)) * r) for i in range(5)]
    fitto = []
    for i, p in enumerate(giro):
        q = giro[(i + 1) % len(giro)]
        L = math.dist(p, q)
        fitto += [(p[0] + (q[0] - p[0]) * t / max(1, round(L / 0.03)), p[1] + (q[1] - p[1]) * t / max(1, round(L / 0.03))) for t in range(max(1, round(L / 0.03)))]
    pti, su, fu = [], [], []
    for x, y in fitto:
        u = math.asin(x / 0.345)
        v = quota(base, u, y)
        n = normale(base, u, v, (0, 1))
        pti.append(base(u, v) + n * 0.021)
        fu.append(n)
    for i, p in enumerate(pti):
        t = (pti[(i + 1) % len(pti)] - pti[i - 1]).normalized()
        su.append(t.cross(fu[i]).normalized())
    out.append(paint(add("fibbia", nastro(pti, su, fu, [(0.0155, -0.012), (0.0155, 0.004), (0.010, 0.012), (-0.010, 0.012), (-0.0155, 0.004), (-0.0155, -0.012)]), oro()), "#e8b13a"))
    return out


def hat_cowboy(skin):
    """Cappello da cowboy di paglia intrecciata: cupola pizzicata, tesa rialzata ai lati, cordino di cuoio."""
    cupola = guscio([(0.215, 0.425, 0.215, 0.342, 0.215, 0.440), (0.33, 0.420, 0.33, 0.330, 0.33, 0.432), (0.45, 0.398, 0.45, 0.302, 0.45, 0.405), (0.57, 0.362, 0.56, 0.262, 0.55, 0.365), (0.67, 0.318, 0.65, 0.214, 0.64, 0.318), (0.735, 0.262, 0.705, 0.165, 0.69, 0.258), (0.762, 0.180, 0.728, 0.110, 0.712, 0.178), (0.760, 0.085, 0.732, 0.052, 0.715, 0.085), (0.756, 0, 0.732, 0, 0.735, 0)])

    def base(u, v):
        p = cupola(u, v)
        x, y, z = p.x, p.z, -p.y
        k = smoothstep(0.44, 0.72, y)
        # Piega a gronda in cima, due pizzichi davanti e una valle attorno.
        gola = math.exp(-((x / 0.062) ** 2)) * smoothstep(-0.36, -0.12, z) * smoothstep(0.34, 0.12, z)
        y -= 0.085 * gola * k
        for s in (-1, 1):
            d = (((x - s * 0.205) / 0.085) ** 2 + ((z - 0.235) / 0.13) ** 2 + ((y - 0.60) / 0.105) ** 2)
            m = 0.060 * math.exp(-d)
            x -= s * m
            z -= 0.5 * m
        return P(x, y, z)

    ar = arco(cupola, 0.8)
    us = passi(-PI, PI, 60)
    out = [stampato("cupola", "intreccio", us, passi(0, 0.45, 6) + passi(0.45, 1, 16)[1:], base, lambda u, v, c: (u / TAU * 3, ar(v) / 0.75), ruvido=0.8, tono=lambda c, u, v: 0.86 + 0.14 * smoothstep(0.55, 0.75, c.y))]

    def tesa(u, v):
        v = max(0, v)
        s, c = math.sin(u), math.cos(u)
        a = app(cupola(u, 0.02))
        lato = abs(s) ** 1.5
        rx, rz = 0.560, (0.770 if c > 0 else 0.740)
        k = v
        x = a.x + (rx * math.copysign(abs(s) ** 0.90, s) - a.x) * (1 - (1 - k) ** 1.35 if lato > 0 else k) * 1.0
        z = a.z + (CZ + rz * c - a.z) * k
        y = 0.228 + 0.300 * lato * k**1.9 - 0.075 * k**1.5 * max(0, c) ** 2 - 0.045 * k * max(0, -c) ** 2
        return P(x, y, z)

    lun = 0.33
    trama = lambda u, v, c: (u / TAU * 6, v * lun / 0.52)
    out.append(stampato("tesa", "intreccio", us, passi(0, 1, 9), tesa, trama, ruvido=0.8, spessore=0.018, verso=-1, tono=lambda c, u, v: 0.92))
    out.append(bordino(tesa, 0.995, 0.0145, lambda c, n: [k * (0.85 + 0.3 * noise.noise(c * 40)) for k in srgb("#bf8636")], material("paglia", 0.8), 72, 7, verso=-1, su=-0.008))
    out.append(fodera(base, None, "#5e3d1c", 0.022, 40, 14))
    cuoio = material("cuoio", 0.6)
    out.append(fascia(base, 0.262, 0.302, lambda c, n: macchie(c, "#4a3326", "#5d4232", "#382419", 12), cuoio, 0.013, 60, "cordino", tondo=0.6))
    # Nodo del cordino sul lato.
    u = 1.25
    v = quota(base, u, 0.282)
    p, n = base(u, v), normale(base, u, v, (0, 1))
    nodo = [mappa("n", cuoio, passi(-PI, PI, 12), passi(0, 1, 6), ovoide(tuple(app(p + n * 0.014)), (0.026, 0.028, 0.026), (0.8, 0.8)), "#4a3326")]
    for d in (-1, 1):
        q = p + n * 0.016
        t = n.cross(Vector((0, 0, 1))).normalized()
        nodo.append(paint(add("n", tube([q, q + t * 0.05 * d + Vector((0, 0, 0.012)) + n * 0.012, q + t * 0.105 * d - Vector((0, 0, 0.020)) + n * 0.016], 0.012, n=6, sides=6, flat=0.5, normal=n), cuoio), "#4a3326"))
    out.append(unisci("nodo", nodo))
    return out


def hat_crazy(skin):
    """Scolapasta rovesciato: emisfero d'acciaio forato, piede ad anello in cima, bordo arrotolato e due manici."""
    acciaio, buio = material("acciaio", 0.24, 0.55), material("fodera", 0.95)
    y0, top, rx, rz, cz = 0.170, 0.590, 0.432, 0.475, -0.035

    def ciotola(u, v):
        t = max(0, v) * PI / 2
        r, h = math.cos(t) ** 0.86, math.sin(t) ** 0.95
        return P(math.sin(u) * r * rx, y0 + (top - y0) * h, cz + math.cos(u) * r * rz)

    chiaro = lambda k, c, u, v: [q * (0.94 + 0.10 * math.sin(c.y * 220)) for q in srgb("#cfd0d4")]
    out = [mappa("ciotola", acciaio, passi(-PI, PI, 48), passi(0, 0.90, 13), ciotola, chiaro)]
    dentro = mappa("interno", acciaio, passi(-PI, PI, 32), passi(0, 0.92, 6), rilievo(ciotola, lambda u, v, c: -0.012), "#8d9098")
    for p in dentro.data.polygons:
        p.flip()
    # Bordo arrotolato in basso e filetto sopra.
    sez = lambda r, a, h: [(a + r * math.cos(TAU * i / 8), h + r * math.sin(TAU * i / 8)) for i in range(8)]
    def anello(s, y, n=48):
        righe = []
        for u in passi(-PI, PI, n)[:-1]:
            q = Vector((math.sin(u) / rx, math.cos(u) / rz)).normalized()
            righe.append([P(math.sin(u) * rx + q.x * a, y + h, cz + math.cos(u) * rz + q.y * a) for a, h in s])
        return grid(righe, close_u=True, close_v=True)
    ferri = [anello([(-0.010, 0.020), (0.012, 0.014), (0.032, 0.006), (0.040, -0.004), (0.036, -0.015), (0.022, -0.018), (0.008, -0.010), (-0.012, 0.004)], y0)]
    # Piede: anello svasato, vuoto dentro, col fondo piatto.
    piede = [(0.300, 0.520), (0.232, 0.552), (0.208, 0.575), (0.204, 0.600), (0.214, 0.632), (0.236, 0.660), (0.250, 0.668), (0.256, 0.677), (0.250, 0.686), (0.238, 0.684), (0.222, 0.668), (0.200, 0.636), (0.190, 0.606), (0.186, 0.590), (0, 0.592)]
    ferri.append(lathe(piede, (0, 0, cz), (0, 1, 0), 36, 1.0, 1.06))
    # Manici di tondino, con le piastrine saldate.
    for s in (-1, 1):
        X = rx - 0.004
        ferri.append(tube([P(s * (X - 0.004), 0.262, cz - 0.098), P(s * (X + 0.030), 0.255, cz - 0.102), P(s * (X + 0.075), 0.215, cz - 0.092), P(s * (X + 0.108), 0.202, cz - 0.045), P(s * (X + 0.115), 0.200, cz), P(s * (X + 0.108), 0.202, cz + 0.045), P(s * (X + 0.075), 0.215, cz + 0.092), P(s * (X + 0.030), 0.255, cz + 0.102), P(s * (X - 0.004), 0.262, cz + 0.098)], 0.0145, n=30, sides=8))
        for z in (-0.098, 0.098):
            ferri.append(lathe([(0.027, -0.006), (0.027, 0.005), (0.021, 0.010), (0, 0.010)], (s * (X - 0.012), 0.262, cz + z), (s, 0.32, z * 2), 12))
    out.append(paint(add("ferri", merge(*ferri), acciaio), "#cfd0d4"))

    # Fori: dischi scuri incassati con l'orlo chiaro, in file sfalsate a gruppi.
    fori, orli = bmesh.new(), bmesh.new()
    def foro(u, v, r):
        c, n = ciotola(u, v), normale(ciotola, u, v, (0, 1))
        a = n.orthogonal().normalized()
        b = n.cross(a)
        g = lambda bm, k, h, m: [bm.verts.new(c + (a * math.cos(TAU * i / m) + b * math.sin(TAU * i / m)) * r * k + n * h) for i in range(m)]
        fori.faces.new(g(fori, 1.0, 0.0026, 7))
        e, d = g(orli, 1.30, 0.0006, 7), g(orli, 0.96, 0.0036, 7)
        for i in range(7):
            orli.faces.new([e[i - 1], e[i], d[i], d[i - 1]])
    # Righe sfalsate, interrotte da spicchi lisci come nel disegno.
    for riga, (v, n) in enumerate(((0.300, 48), (0.375, 48), (0.450, 48), (0.525, 40), (0.600, 40), (0.675, 32))):
        for i in range(n):
            if riga < 3 and (i + (riga == 1)) % 8 in (6, 7)[riga == 1 :]:
                continue
            foro(-PI + TAU * (i + 0.5 * (riga % 2)) / n, v, 0.0112 if riga < 3 else 0.0100)
    out.append(paint(add("fori", fori, buio, smooth=False), "#23232a"))
    out.append(paint(add("orli", orli, acciaio), "#9da0a8"))
    return [unisci("scolapasta", [out[0], out[1], out[3]]), dentro, out[2]]


def hat_straw_hat(skin):
    """Cappello di paglia da pirata: cupola tonda a trecce cucite, tesa larga col filo smangiato, nastro rosso."""
    rnd = random.Random(8)
    cupola = guscio([(0.225, 0.430, 0.225, 0.348, 0.225, 0.440), (0.33, 0.430, 0.33, 0.348, 0.33, 0.442), (0.44, 0.410, 0.44, 0.332, 0.44, 0.425), (0.55, 0.355, 0.55, 0.288, 0.55, 0.368), (0.635, 0.255, 0.635, 0.210, 0.635, 0.268), (0.682, 0.130, 0.682, 0.108, 0.682, 0.138), (0.694, 0, 0.694, 0, 0.694, 0)])
    ar = arco(cupola, 0.8)
    file_ = lambda s, passo: 0.0045 * abs(math.sin(PI * s / passo)) ** 0.7
    P0 = 0.052  # altezza di una treccia

    def gonfio(u, v, c):
        return file_(ar(v), P0) + 0.008 * noise.noise(c * 3.5) * smoothstep(1, 0.9, v)

    base = rilievo(cupola, gonfio)
    n = round(ar.tutto / (P0 / 4))
    out = [stampato("cupola", "treccia_gialla", passi(-PI, PI, 48), passi(0, 1, 26), base, lambda u, v, c: (round(2.4 / (P0 * 8)) * u / TAU, ar(v) / (P0 * 8)), ruvido=0.8)]

    def tesa(u, v):
        v = max(0, v)
        s, c = math.sin(u), math.cos(u)
        a = app(cupola(u, 0.02))
        R = 1 + 0.018 * math.sin(5 * u + 1) + 0.014 * math.sin(9 * u)
        x, z = a.x + (0.640 * R * s - a.x) * v, a.z + (CZ + 0.740 * R * c - a.z) * v
        y = 0.238 - 0.055 * v * v - 0.055 * s * s * v**1.5 + 0.018 * math.sin(2 * u + 0.6) * v + 0.012 * math.sin(5 * u) * v * v
        t = v * 0.31
        return P(x, y, z)

    def filo(u, v):
        d = 1 - v - 0.010 - 0.022 * abs(noise.noise(Vector((math.sin(u) * 12, math.cos(u) * 12, 0))))
        for m, w, h in ((-0.35, 0.04, 0.07), (0.75, 0.03, 0.09), (-1.3, 0.05, 0.06), (1.9, 0.04, 0.10), (2.8, 0.05, 0.07), (-2.4, 0.04, 0.09), (0.15, 0.02, 0.04)):
            d -= h * max(0, 1 - abs(u - m) / w)
        return d

    out.append(stampato("tesa", "treccia_gialla", passi(-PI, PI, 72), passi(0, 1, 6), tesa, lambda u, v, c: (8 * u / TAU, v * 0.31 / 0.4136), ruvido=0.8, campo=filo, spessore=0.018, verso=-1, tono=lambda c, u, v: 0.93 if v < 0.93 else 0.80))
    out.append(fodera(cupola, None, "#7a4f1c", 0.022, 36, 6))
    rosso = lambda c, n: [k * (1 + 0.10 * math.sin(c.y * 300)) for k in macchie(c, "#b3161d", "#c41f25", "#960f18", 5)]
    basso = lambda u: 0.258 + 0.004 * math.sin(3 * u)
    out.append(fascia(base, basso, lambda u: basso(u) + 0.092, rosso, material("cotone", 0.85), 0.013, 64, "nastro"))
    # Fili di paglia che scappano dal bordo.
    b = bmesh.new()
    for i in range(110):
        u = rnd.uniform(-PI, PI)
        lo, hi = 0.6, 1.0
        for _ in range(12):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if filo(u, m) > 0 else (lo, m)
        p = tesa(u, lo)
        t, w = (p - tesa(u, lo - 0.05)).normalized(), (tesa(u + 0.01, lo) - p).normalized()
        d = (t + w * rnd.uniform(-1.6, 1.6) + Vector((0, 0, rnd.uniform(-0.5, 0.3)))).normalized()
        p = p - t * 0.006 - Vector((0, 0, rnd.uniform(0.002, 0.014)))
        l = rnd.uniform(0.012, 0.034)
        b.faces.new([b.verts.new(p + w * 0.0035), b.verts.new(p - w * 0.0035), b.verts.new(p + d * l)])
    out.append(paint(add("fili", b, material("paglia", 0.8), smooth=False), lambda c, n: [k * (0.7 + 0.6 * noise.noise(c * 50) ** 2) for k in srgb("#d9a644")]))
    return out


def hat_sombrero(skin):
    """Sombrero: cono alto di paglia chiara, tesa enorme rialzata tutto attorno, bordo a righe messicane."""
    cupola = guscio([(0.20, 0.430, 0.20, 0.348, 0.20, 0.442), (0.33, 0.424, 0.33, 0.342, 0.33, 0.434), (0.47, 0.375, 0.47, 0.305, 0.47, 0.385), (0.62, 0.285, 0.62, 0.240, 0.62, 0.292), (0.77, 0.210, 0.77, 0.185, 0.77, 0.213), (0.89, 0.150, 0.89, 0.136, 0.89, 0.152), (0.952, 0.078, 0.952, 0.072, 0.952, 0.078), (0.968, 0, 0.968, 0, 0.968, 0)])
    ar = arco(cupola, 0.8)
    P0 = 0.056
    file_ = lambda s, passo: 0.0045 * abs(math.sin(PI * s / passo)) ** 0.7
    base = rilievo(cupola, lambda u, v, c: file_(ar(v), P0))
    out = [stampato("cupola", "treccia_chiara", passi(-PI, PI, 44), passi(0, 1, 26), base, lambda u, v, c: (4 * u / TAU, ar(v) / (P0 * 8)), ruvido=0.8)]
    # Profilo della tesa: esce piana, scende un filo, poi risale a scodella.
    prof = [(0.0, 0.226), (0.14, 0.206), (0.30, 0.206), (0.48, 0.232), (0.66, 0.290), (0.82, 0.372), (0.93, 0.458), (1.0, 0.535)]
    lung = 0.70

    def tesa(u, v):
        v = max(0, v)
        s, c = math.sin(u), math.cos(u)
        a = app(cupola(u, 0.02))
        k = tab([(0, 0), (0.5, 0.56), (0.8, 0.86), (1, 1.0)], v)
        R = 0.880 + 0.010 * math.sin(3 * u + 1)
        x, z = a.x + (R * s - a.x) * k, a.z + (CZ + 0.905 * R / 0.88 * c - a.z) * k
        y = tab(prof, k) + (0.045 * s * s - 0.030 * max(0, c)) * k**3
        return P(x, y, z)

    out.append(stampato("tesa", "treccia_chiara", passi(-PI, PI, 72), passi(0, 1, 10), tesa, lambda u, v, c: (11 * u / TAU, v * lung / (P0 * 8)), ruvido=0.8, spessore=0.022, verso=-1, tono=lambda c, u, v: 0.97))
    out.append(fodera(cupola, None, "#8a6a45", 0.022, 32, 6))

    # Nastro a righe che abbraccia il filo della tesa, sopra e sotto.
    def giro(u, v):
        t = v * 6
        w = 0.875
        sez = [(w, 0.007, 0), (0.95, 0.010, 0), (1.0, 0.004, 0.004), (1.0, -0.011, 0.016), (1.0, -0.027, 0.004), (0.95, -0.031, 0), (w, -0.028, 0)]
        k, h, f = curva(sez, t)
        p, n = tesa(u, min(1, k)), normale(tesa, u, min(0.99, k), (0, 1), -1)
        o = (tesa(u, 1.0) - tesa(u, 0.97)).normalized()
        return p + n * h + o * f

    out.append(stampato("nastro", "serape", passi(-PI, PI, 72), passi(0, 1, 6), giro, lambda u, v, c: (2 * u / TAU, v), verso=1, spessore=0))
    # Fascia alla base della cupola, con le stesse righe.
    y0, y1 = 0.245, 0.318
    def cinta(u, v):
        q = quota(base, u, y0 + (y1 - y0) * v)
        return cupola(u, q) + normale(cupola, u, q, (0, 1)) * (0.006 + 0.010 * math.sin(PI * min(1, max(0, v))) ** 0.4)
    out.append(stampato("cinta", "serape", passi(-PI, PI, 60), passi(0, 1, 4), cinta, lambda u, v, c: (2 * u / TAU, v)))
    return out


def cupola_storta(righe, cz=CZ):
    """guscio() con la cima inclinata: oltre il centro si prosegue con la riga opposta."""
    t = [list(r) for r in righe]
    n = len(t) - 1
    a = t[-2]
    t.append([a[4], -a[5], a[2], -a[3], a[0], -a[1]])

    def pos(u, v):
        yf, zf, ys, xs, yb, zb = curva(t, min(n, max(0, v * n)))
        s, c = math.sin(u), math.cos(u)
        w = s * s
        return P(xs * s, ys * w + (yf if c > 0 else yb) * (1 - w), cz + (zf if c > 0 else zb) * c)

    return pos


def uv_spicchi(o, pos, n, lato, gira=0.0):
    """Ogni spicchio è un ritaglio diverso della stessa stoffa, senza stirarla in cima."""
    lay = o.data.uv_layers.active.data
    passo = TAU / n
    ar = arco(pos, passo / 2)
    largo = {}
    for p in o.data.polygons:
        m = sum(lay[l].uv[0] for l in p.loop_indices) / len(p.loop_indices)
        i = int(((m + PI) % TAU) / passo) % n
        for l in p.loop_indices:
            u, v = lay[l].uv
            x = (u + PI - (i + 0.5) * passo + PI) % TAU - PI
            k = round(v, 4)
            if k not in largo:
                q = app(pos(passo / 2, min(1, max(0, v))))
                largo[k] = math.hypot(q.x, q.z - CZ)
            a, b = x * largo[k], ar(v)
            lay[l].uv = ((a * math.cos(gira) - b * math.sin(gira)) / lato + 0.485 * i, (b * math.cos(gira) + a * math.sin(gira)) / lato + 0.23 * i * i)
    return o


def visierina(sopra, lungo, scende, apri=62, rientro=0.0):
    """Visiera attaccata al bordo davanti di una cupola."""
    A = math.radians(apri)

    def pos(u, v):
        a = u * A
        c = app(sopra(a, rientro))
        t = max(0, v) * (lungo * max(0, 1 - abs(u) ** 2.6) ** 0.62 + 0.010)
        o = Vector((math.sin(a) * 0.35, 0, 1)).normalized()
        return P(c.x + o.x * t * 0.9, c.y + 0.006 - scende[0] * t - scende[1] * t * t - scende[2] * max(0, v) * u * u * (1 - abs(u) ** 6), c.z + o.z * t - 0.008)

    return pos


def hat_flat_cap(skin):
    """Coppola di tweed grigio: otto spicchi gonfi con il bottone, visiera corta coperta della stessa stoffa."""
    sopra = guscio([(0.262, 0.405, 0.135, 0.342, 0.085, 0.442), (0.315, 0.452, 0.200, 0.398, 0.130, 0.488), (0.395, 0.482, 0.285, 0.418, 0.215, 0.520), (0.480, 0.462, 0.385, 0.396, 0.325, 0.505), (0.553, 0.372, 0.478, 0.326, 0.435, 0.420), (0.594, 0.215, 0.556, 0.195, 0.540, 0.255), (0.602, 0, 0.602, 0, 0.602, 0)])
    spic = [i * PI / 4 for i in range(-4, 5)]
    dist = lambda u: min(abs(u - a) for a in spic)

    def forma(u, v, c):
        r = math.hypot(c.x, c.z - CZ)
        d = dist(u) * r
        cima = smoothstep(1.0, 0.86, v)
        cuc = -0.011 * math.exp(-((d / 0.010) ** 2)) * cima
        gonfio = 0.020 * smoothstep(0, 0.13, d) * cima * smoothstep(0, 0.2, v)
        pieghe = 0.010 * math.sin(c.y * 34 + 6 * noise.noise(c * 3)) * smoothstep(0.03, 0.09, d) * smoothstep(0.02, 0.18, v) * smoothstep(0.55, 0.30, v)
        return cuc + gonfio + (0.016 * noise.noise(c * 4.5) * cima + pieghe) * smoothstep(0, 0.12, v)

    base = rilievo(sopra, forma)
    us = []
    for a, b in zip(spic, spic[1:]):
        us += [a + (b - a) * t for t in (0, 0.045, 0.12, 0.28, 0.5, 0.72, 0.88, 0.955)]
    us.append(PI)
    ombra = lambda c, u, v: 1 - 0.45 * math.exp(-((dist(u) * math.hypot(c.x, c.z - CZ) / 0.009) ** 2)) * smoothstep(1, 0.95, v)
    out = [uv_spicchi(stampato("calotta", "tweed", us, passi(0, 1, 18), base, lambda u, v, c: (u, v), tono=ombra), sopra, 8, 0.44)]
    vis = visierina(sopra, 0.175, (0.42, 0.55, 0.075), 66)
    uv = lambda u, v, c: (c.x / 0.44 + 0.3, c.z / 0.44 + 0.4)
    out.append(stampato("visiera", "tweed", passi(-1, 1, 32), passi(0, 1, 6), vis, uv, campo=lambda u, v: 1 - v - 0.015, spessore=0.026, verso=-1))
    # Filo arrotondato della visiera.
    orlo = [vis(u, 0.985) - Vector((0, 0, 0.013)) for u in passi(-1, 1, 32)]
    grigio = lambda c, n: [k * (0.7 + 0.7 * noise.noise(c * 60) ** 2 + 0.25 * (int((c.x * 1.0 + c.y) * 130) % 2)) for k in srgb("#5a5a61")]
    tweed_m = material("tela", 0.92)
    rif = [paint(add("filo", tube(orlo, lambda t: 0.0165 * (0.35 + 0.65 * smoothstep(0, 0.12, min(t, 1 - t))), n=44, sides=7), tweed_m), grigio)]
    bott = lathe([(0.052, -0.020), (0.056, -0.004), (0.050, 0.010), (0.034, 0.019), (0, 0.023)], app(base(0, 1)), (0, 1, 0), 20)
    rif.append(paint(add("bottone", bott, tweed_m), grigio))
    # Fascia interna che si vede sotto il bordo.
    rif.append(fascia(sopra, lambda u: app(sopra(u, 0)).y - 0.0, lambda u: app(sopra(u, 0)).y + 0.030, "#3b3b41", tweed_m, 0.004, 48, "bordo", giu=0.012))
    out.append(unisci("rifiniture", rif))
    out.append(fodera(sopra, None, "#26262b", 0.012, 40, 8))
    return out


def hat_funny(skin):
    """Berrettino a spicchi colorati con l'elica gialla che gira sul perno."""
    cotone, plastica, metallo = material("cotone", 0.9), material("plastica", 0.35), material("metallo", 0.3, 0.6)
    sopra = guscio([(0.262, 0.408, 0.190, 0.336, 0.150, 0.448), (0.340, 0.402, 0.285, 0.334, 0.260, 0.442), (0.425, 0.365, 0.385, 0.304, 0.370, 0.400), (0.505, 0.270, 0.480, 0.232, 0.475, 0.300), (0.553, 0.140, 0.543, 0.125, 0.543, 0.155), (0.566, 0, 0.566, 0, 0.566, 0)])
    dist = lambda u: min(abs(u - a) for a in SPICCHI)
    raggio = lambda c: math.hypot(c.x, c.z - CZ)

    def forma(u, v, c):
        d = dist(u) * raggio(c)
        cima = smoothstep(1.0, 0.9, v)
        orlo = 0.007 * smoothstep(0.0, 0.02, v) * smoothstep(0.115, 0.095, v)
        return (-0.008 * math.exp(-((d / 0.009) ** 2)) + 0.013 * smoothstep(0, 0.10, d)) * cima + orlo + 0.008 * noise.noise(c * 4) * smoothstep(0, 0.2, v) * cima

    base = rilievo(sopra, forma)
    us = []
    for a, b in zip(SPICCHI, SPICCHI[1:]):
        us += [a + (b - a) * t for t in (0, 0.04, 0.10, 0.22, 0.38, 0.62, 0.78, 0.90, 0.96)]
    us.append(PI)
    # Da dietro a sinistra in giro: rosso, verde, blu, rosso, giallo, blu.
    giro = ("#d8232b", "#2f9a3c", "#2262d8", "#d8232b", "#f2c81c", "#2262d8")

    def tinte(k, c, u, v):
        b = srgb(giro[bin(k).count("1")])
        t = 1 + 0.07 * math.sin(c.x * 170 + c.y * 170) + 0.05 * noise.noise(c * 14)
        return [q * t for q in b]

    out = [mappa("calotta", cotone, us, [0, 0.035, 0.075, 0.105, 0.13] + passi(0.18, 1, 13), base, tinte, zone=[lambda u, v, a=a: u - a for a in SPICCHI[1:-1]], spessore=0.013, solo_orlo=True)]
    pt = []
    for a in SPICCHI[:-1]:
        for s in (-1, 1):
            for i in range(15):
                v = 0.15 + 0.054 * i
                pt.append((a + s * 0.020 / max(0.03, raggio(app(sopra(a, v)))), v, 0, 1))
    pt += [(-PI + TAU * i / 66, 0.112, 1, 0) for i in range(66)]
    out.append(paint(add("impunture", trattini(base, pt, 0.020, 0.0050, 0.0025), material("filo", 0.8)), "#e9dfae"))
    out.append(fodera(sopra, None, "#20324f", 0.012, 36, 7))
    t = app(sopra(0, 1))
    at = lambda y: (0, t.y + y, t.z)
    out.append(paint(add("base", lathe([(0.078, -0.030), (0.080, 0.000), (0.074, 0.014), (0.058, 0.026), (0.040, 0.034), (0.026, 0.042), (0, 0.043)], at(0), (0, 1, 0), 24), plastica), "#3f8fd0"))
    out.append(paint(add("perno", lathe([(0.0125, 0.03), (0.0125, 0.150), (0, 0.150)], at(0), (0, 1, 0), 12), metallo), "#c9ccd2"))
    pale = [paint(add("mozzo", lathe([(0, 0.096), (0.026, 0.096), (0.031, 0.102), (0.031, 0.142), (0.026, 0.150), (0, 0.150)], at(0), (0, 1, 0), 18), plastica), "#eebf14")]
    for s in (-1, 1):
        def pala(u, v, s=s):
            v = max(0, v)
            w = curva([[0.018], [0.040], [0.052], [0.050], [0.036], [0.006]], min(5, v * 5))[0]
            g = math.radians(30 - 14 * v) * s
            return P(s * (0.022 + 0.312 * v), t.y + 0.124 + 0.014 * v + u * w * math.sin(g), t.z + s * 0.004 + u * w * math.cos(g))
        pale.append(mappa("pala", plastica, passi(-1, 1, 6), passi(0, 1, 12), pala, "#f6cf1c", spessore=0.012, verso=-s))
    out.append(unisci("elica", pale))
    out.append(paint(add("pomello", merge(*[lathe([(0.032 * math.cos(a), 0.180 + 0.032 * math.sin(a)) for a in passi(-PI / 2 + 0.3, PI / 2, 8)], at(0), (0, 1, 0), 18)]), plastica), "#d81f26"))
    return out


def _vie(*ps):
    """Le prese a cavallo del centro sono date a metà: qui si completano con lo specchio."""
    for p in ps:
        yield p + [(-x, y) for x, y in reversed(p) if x > 1e-6] if min(x for x, _ in p) < 1e-6 else p


def hat_helmet_bike(skin):
    """Casco da bici: guscio blu con costole, prese d'aria vere con la parete, calotta scura dentro, cinghie sotto il mento."""
    plastica, scuro, gomma = material("plastica_opaca", 0.55), material("imbottitura", 0.9), material("gomma", 0.7)
    sopra = guscio([(0.02, 0.440, 0.02, 0.385, 0.02, 0.470), (0.14, 0.478, 0.14, 0.408, 0.14, 0.500), (0.27, 0.502, 0.27, 0.428, 0.27, 0.520), (0.39, 0.495, 0.38, 0.424, 0.385, 0.512), (0.50, 0.435, 0.485, 0.374, 0.49, 0.455), (0.59, 0.325, 0.575, 0.285, 0.58, 0.350), (0.650, 0.170, 0.640, 0.150, 0.640, 0.190), (0.668, 0, 0.668, 0, 0.668, 0)])
    basso = lambda u: tab([(-0.4, 0.238), (0, 0.250), (0.4, 0.238), (0.8, 0.180), (1.2, 0.130), (1.7, 0.105), (2.4, 0.060), (PI, 0.035), (3.6, 0.06)], abs(u))
    # Coordinate del casco: a = di quanto si va di lato, b = dal dietro (-) al davanti (+).
    def ab(c):
        r = math.hypot(c.x, c.y - 0.10)
        return math.atan2(c.x, c.y - 0.10), math.atan2(c.z - CZ, r * 1.1)
    prese = [poligono(liscia(p, 3), 0.030, False) for p in _vie(
        [(0.0, 0.34), (0.045, 0.34), (0.075, 0.86), (0.0, 0.88)], [(0.0, -0.42), (0.050, -0.40), (0.050, 0.06), (0.0, 0.08)], [(0.0, -1.02), (0.080, -0.98), (0.055, -0.66), (0.0, -0.66)],
        [(0.385, 0.32), (0.485, 0.30), (0.590, 0.80), (0.470, 0.87)], [(0.360, -0.36), (0.455, -0.34), (0.470, 0.04), (0.380, 0.06)], [(0.430, -0.98), (0.580, -0.92), (0.470, -0.60), (0.375, -0.62)],
        [(0.850, 0.22), (0.990, 0.24), (1.130, 0.62), (0.960, 0.74)], [(0.810, -0.32), (0.940, -0.28), (0.960, 0.00), (0.830, 0.02)], [(0.930, -0.84), (1.080, -0.76), (0.960, -0.50), (0.820, -0.54)])]

    def presa(c):
        a, b = ab(c)
        a = abs(a)
        return max(f(a, b) for f in prese) * 0.45

    def forma(u, v, c):
        a, b = ab(c)
        # Costole tra le file di prese.
        fila = 0.5 + 0.5 * math.cos((abs(a) - 0.235) * TAU / 0.46)
        alto = smoothstep(0.14, 0.34, c.y - 0.10) * smoothstep(1.25, 0.95, abs(a))
        return 0.030 * fila * alto * smoothstep(1.05, 0.75, abs(b))

    base = rilievo(sopra, forma)
    P2 = lambda f: (lambda u, v: f(u, v, app(sopra(u, v))))
    campo = P2(lambda u, v, c: min(c.y - basso(u), -presa(c)))
    blu = lambda k, c, u, v: srgb("#212a4e") if k & 1 else srgb("#2f3f78")
    out = [mappa("guscio", plastica, passi(-PI, PI, 71), passi(0, 1, 24), base, blu, campo=campo, zone=[P2(lambda u, v, c: basso(u) + 0.085 - c.y)], spessore=0.074, solo_orlo=True, orlo="#46568f")]
    dentro = mappa("interno", scuro, passi(-PI, PI, 40), passi(0, 1, 10), rilievo(sopra, lambda u, v, c: -0.066), "#1a1a20", campo=P2(lambda u, v, c: c.y - basso(u) - 0.004))
    out.append(dentro)
    sotto = mappa("fodera", scuro, passi(-PI, PI, 32), passi(0, 0.95, 6), rilievo(sopra, lambda u, v, c: -0.070), "#1d1d23", campo=P2(lambda u, v, c: c.y - basso(u) - 0.004))
    for p in sotto.data.polygons:
        p.flip()
    out.append(sotto)
    out.append(casco_bordo(sopra, basso, passi(-PI, PI, 56), [(0.012, 0.003), (0.004, 0.010), (-0.012, 0.006), (-0.018, -0.010), (-0.014, -0.060), (0.008, -0.074)], gomma, "#1d1d24"))

    # Cinghie: seguono le guance, si uniscono sotto l'orecchio e chiudono sotto il mento.
    c0 = P(0, -0.04, 0.115)
    ang = passi(46, 180, 26)
    rag = []
    for a in ang:
        d = P(math.sin(math.radians(a)), math.cos(math.radians(a)), 0)
        rag.append((skin.tree.ray_cast(c0 + d * 2, -d)[0] - c0).length + 0.012)
    for _ in range(3):
        rag = [(rag[max(0, i - 1)] + 2 * rag[i] + rag[min(26, i + 1)]) / 4 for i in range(27)]
    lato = [(math.sin(math.radians(a)) * r_, -0.04 + math.cos(math.radians(a)) * r_, 0.115 + 0.075 * smoothstep(95, 180, a) - 0.03 * smoothstep(80, 50, a)) for a, r_ in zip(ang, rag)]
    blu2, nero = "#2b3a72", []
    cin = []
    giro = [P(*q) for q in lato] + [P(-x, y, z) for x, y, z in reversed(lato[:-1])]
    cin.append(tube(giro, 0.0165, n=70, sides=6, flat=0.32, normal=P(1, 0, 0)))
    # la sezione piatta deve guardare in fuori lungo tutto il giro
    cin = []
    pti = catmull(giro, 70)
    su, fu = [], []
    for i, p in enumerate(pti):
        t = (pti[min(70, i + 1)] - pti[max(0, i - 1)]).normalized()
        f = Vector((p.x, 0, p.z - c0.z)).normalized()
        f = (f - t * f.dot(t)).normalized()
        su.append(f.cross(t).normalized()), fu.append(f)
    cin.append(nastro(pti, su, fu, arrotondato(0.0165, 0.005, 0.8, 2), False))
    for s in (-1, 1):
        k = min(range(27), key=lambda i: abs(lato[i][1] + 0.165))
        x, y, z = lato[k]
        cin.append(tube([P(s * 0.345, 0.13, -0.20), P(s * 0.350, 0.02, -0.215), P(s * 0.335, -0.085, -0.150), P(s * 0.312, -0.145, -0.03), P(s * x, y, z)], 0.0145, n=16, sides=6, flat=0.34, normal=P(s, 0, 0)))
        m = telaio((s * (x + 0.006), y, z - 0.004), 0, (s, 0, 0.25))
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1)
        bmesh.ops.transform(b, matrix=m @ Matrix.Diagonal((0.050, 0.060, 0.016, 1)), verts=b.verts)
        bmesh.ops.bevel(b, geom=b.edges[:], offset=0.005, segments=2, affect="EDGES")
        nero.append(b)
    # Fibbia a scatto accanto al mento.
    i = 24
    x, y, z = lato[21]
    d = (P(*lato[22]) - P(*lato[20])).normalized()
    f = P(x, y + 0.04, 0).normalized()
    f = (f - d * f.dot(d)).normalized()
    m = Matrix((d, f.cross(d), f)).transposed().to_4x4()
    m.translation = P(x, y, z) + f * 0.003
    for q, lx, ly, lz in ((-0.022, 0.034, 0.044, 0.020), (0.016, 0.034, 0.036, 0.024)):
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1)
        bmesh.ops.transform(b, matrix=m @ Matrix.Translation((q, 0, 0)) @ Matrix.Diagonal((lx, ly, lz, 1)), verts=b.verts)
        bmesh.ops.bevel(b, geom=b.edges[:], offset=0.004, segments=2, affect="EDGES")
        nero.append(b)
    out.append(paint(add("cinghie", merge(*cin), gomma), blu2))
    out.append(paint(add("fibbie", merge(*nero), plastica), "#1c1c22"))
    return [out[0], unisci("interno", [out[1], out[2]]), unisci("cinghie", [out[3], out[4]]), out[5]]


def hat_military_helmet(skin):
    """Elmetto M1: cupola verde oliva consumata, bordo svasato, fettuccia sopra la visiera e sottogola slacciato."""
    ferro, tela, buio = material("ferro_verniciato", 0.55, 0.1), material("tela", 0.95), material("fodera", 0.95)
    sopra = guscio([(0.215, 0.552, 0.040, 0.482, 0.010, 0.552), (0.238, 0.520, 0.075, 0.452, 0.050, 0.522), (0.300, 0.496, 0.165, 0.432, 0.145, 0.505), (0.410, 0.472, 0.300, 0.412, 0.290, 0.486), (0.525, 0.418, 0.448, 0.366, 0.443, 0.434), (0.618, 0.302, 0.580, 0.268, 0.578, 0.318), (0.668, 0.158, 0.654, 0.142, 0.652, 0.168), (0.686, 0, 0.686, 0, 0.686, 0)])

    def vernice(k, c, u, v):
        b = macchie(c, "#5d5b33", "#65633a", "#55532f", 4, 3)
        # Graffi e ammaccature dove la vernice è andata via.
        g = smoothstep(0.10, 0.50, noise.noise(c * 5.5 + Vector((5, 1, 2)))) * 0.28
        r_ = smoothstep(0.05, 0.0, v) * 0.35 + g
        q = srgb("#8d8f6a")
        t = 1 + 0.03 * noise.noise(c * 20)
        return [(b[i] * (1 - r_) + q[i] * r_) * t for i in range(3)]

    botte = rilievo(sopra, lambda u, v, c: 0.006 * noise.noise(c * 3.2 + Vector((2, 4, 0))) * smoothstep(0.1, 0.3, v))
    out = [mappa("elmetto", ferro, passi(-PI, PI, 64), passi(0, 0.25, 6) + passi(0.25, 1, 15)[1:], botte, vernice)]
    out.append(bordino(sopra, 0.0, 0.0095, "#504f2c", ferro, 64, 7))
    out = [unisci("elmetto", out)]
    out.append(fodera(sopra, None, "#2c2b20", 0.014, 48, 8))
    # Fettuccia che passa sopra la visiera e gira sotto ai lati.
    kaki = lambda c, n: [k * (0.86 + 0.22 * (0.5 + 0.5 * math.sin(c.x * 330 + c.z * 330)) + 0.12 * noise.noise(c * 20)) for k in srgb("#80754f")]
    filo = lambda u: tab([(-0.5, 0.283), (0, 0.290), (0.5, 0.283), (0.95, 0.215), (1.25, 0.145), (1.5, 0.062)], abs(u))
    pezzi = [fascia(botte, filo, lambda u: filo(u) + 0.036, kaki, tela, 0.009, 60, "fettuccia", 0.004, -1.46, 1.46, 0.3)]
    # Ganci e sottogola che penzola.
    for s in (-1, 1):
        u = s * 1.42
        p = app(sopra(u, 0.0))
        pezzi.append(paint(add("g", tube([P(p.x * 0.985, p.y + 0.055, p.z), P(p.x + s * 0.016, p.y + 0.020, p.z), P(p.x + s * 0.010, p.y - 0.022, p.z), P(p.x - s * 0.018, p.y - 0.030, p.z)], 0.021, n=8, sides=6, flat=0.32, normal=P(s, 0.2, 0)), tela), kaki))
        x0, y0, z0 = p.x - s * 0.012, p.y - 0.020, p.z
        lung = 0.50 if s < 0 else 0.42
        pti = [P(x0, y0, z0), P(x0 + s * 0.006, y0 - 0.13, z0 + 0.012), P(x0 - s * 0.012, y0 - 0.27, z0 + 0.020), P(x0 + s * 0.004, y0 - 0.38, z0 + 0.004), P(x0 + s * 0.018, y0 - lung, z0 - 0.004)]
        pezzi.append(paint(add("s", tube(pti, 0.0185, n=22, sides=6, flat=0.30, normal=P(s, 0, 0.45)), tela), kaki))
        q = catmull(pti, 22)
        for i, r_, c_ in ((15, 0.024, "#6d6444"), (21, 0.0225, "#5a4a30")):
            d = (q[min(22, i + 1)] - q[i - 1]).normalized()
            pezzi.append(paint(add("f", tube([q[i] - d * 0.016, q[i], q[min(22, i + 1)] + d * 0.012], r_, n=2, sides=6, flat=0.42, normal=P(s, 0, 0.45)), tela), c_))
    out.append(unisci("cinghie", pezzi))
    return out


def hat_santa(skin):
    """Cappello di Babbo Natale: bordo e pompon di pelo a ciuffi, cono di velluto rosso che ricade di lato."""
    from costumi_interi import Pelo, semina

    velluto, pelo_m = material("velluto", 0.95), material("pelo", 0.95)
    rnd = random.Random(24)
    # Ogni sezione va dal filo di fuori (sinistra, poi sopra) a quello di dentro: la piega resta pulita.
    t = [(-0.345, 0.250, 0.345, 0.250, 0.430), (-0.350, 0.360, 0.350, 0.355, 0.438), (-0.328, 0.470, 0.338, 0.415, 0.415), (-0.270, 0.578, 0.330, 0.450, 0.370), (-0.155, 0.680, 0.322, 0.472, 0.320), (0.005, 0.742, 0.316, 0.488, 0.270), (0.160, 0.742, 0.314, 0.496, 0.220), (0.305, 0.675, 0.322, 0.492, 0.172), (0.420, 0.560, 0.350, 0.468, 0.130), (0.500, 0.430, 0.398, 0.415, 0.100), (0.553, 0.310, 0.450, 0.302, 0.076), (0.585, 0.190, 0.505, 0.186, 0.052), (0.588, 0.120, 0.548, 0.120, 0.030)]
    n = len(t) - 1

    def cono(u, v):
        xo, yo, xi, yi, rz = curva(t, min(n, max(0, v * n)))
        s, c = math.sin(u), math.cos(u)
        z = CZ + 0.05 * smoothstep(0.5, 0.9, v)
        return P((xo + xi) / 2 + (xi - xo) / 2 * s, (yo + yi) / 2 + (yi - yo) / 2 * s, z + rz * c)

    def pieghe(u, v, c):
        s = math.sin(u)
        # Lato interno della curva: grinze; altrove il velluto è morbido.
        k = smoothstep(0.62, 0.70, v) * smoothstep(0.92, 0.8, v)
        grinze = 0.006 * math.sin(v * 62 + 2 * noise.noise(c * 4)) * k * smoothstep(-0.1, 0.9, s)
        onde = 0.012 * math.sin(3 * u + v * 9 + 1) * smoothstep(0.15, 0.4, v) * smoothstep(1, 0.8, v)
        return grinze + onde + 0.016 * noise.noise(c * 4.0) * smoothstep(1, 0.9, v)

    rosso = lambda k, c, u, v: [q * (0.92 + 0.35 * max(0, noise.noise(c * 5 + Vector((3, 1, 0))))) for q in macchie(c, "#b5121b", "#c91d25", "#8d0c15", 4)]
    out = [mappa("cono", velluto, passi(-PI, PI, 44), passi(0, 0.3, 5) + passi(0.3, 0.8, 18)[1:] + passi(0.8, 1, 5)[1:], rilievo(cono, pieghe), rosso)]
    # Fodera solo in basso: nella coda, stretta, uscirebbe dalla stoffa.
    out.append(mappa("fodera", velluto, passi(-PI, PI, 30), passi(0, 0.24, 3), rilievo(cono, lambda u, v, c: -0.020), "#6e0c12"))
    for p in out[1].data.polygons:
        p.flip()

    # Bordo: ciambella ovale più alta che spessa, inclinata verso dietro.
    def bordo(u, v):
        a = v * TAU
        s, c = math.sin(u), math.cos(u)
        yc = 0.318 * (c > 0) * c * c + 0.255 * (c <= 0) * c * c + 0.285 * s * s
        gonfio = 1 + 0.10 * noise.noise(Vector((s * 3, c * 3, 1)))
        h, w = 0.092 * gonfio, 0.046 * gonfio
        rx, rz = 0.362, (0.428 if c > 0 else 0.465)
        q = Vector((s / rx, 0, c / rz)).normalized()
        k = math.copysign(abs(math.cos(a)) ** 0.8, math.cos(a)) * w
        return P(s * rx + q.x * k, yc + math.sin(a) * h, CZ + c * rz + q.z * k)

    bianco = lambda k, c, u, v: srgb("#e9e6ec")
    ciamb = mappa("ciambella", pelo_m, passi(-PI, PI, 44), passi(0, 1, 9), bordo, bianco, lim=None)
    bpy.context.view_layer.update()
    class Morbido(Pelo):
        """Le ciocche prendono la luce della superficie, non la propria: niente schegge."""
        def lama(self, p, n, *a, **k):
            i = len(self.no)
            super().lama(p, n, *a, **k)
            self.no[i:] = [(n * 0.86 + x * 0.14).normalized() for x in self.no[i:]]

    pelo = Morbido(12)
    def tinta_(r_):
        k = r_.uniform(0.86, 1.0)
        return [x * 0.90 for x in srgb("#d9d5de")], [x * k for x in srgb("#fdfbfd")]
    centro = lambda p: P(p.x, 0, 0)
    for p, q in semina(ciamb, 0.0175, rnd):
        c = app(p)
        fu = Vector((c.x, 0, (c.z - CZ) * 0.8)).normalized()
        if P(*q).length and (q.x * fu.x + -q.y * fu.z) < -0.35:
            continue  # contro la testa non serve
        rad, pun = tinta_(rnd)
        lato = q.cross(Vector((0, 0, 1)))
        d = q * 0.8 + lato * rnd.uniform(-0.5, 0.5) + Vector((0, 0, rnd.uniform(-0.45, 0.35)))
        pelo.lama(p, q, d, rnd.uniform(0.034, 0.052), rnd.uniform(0.0105, 0.0140), rad, pun, curva=0.25, costola=False)
    c0 = (0.572, 0.075, CZ + 0.05)
    sfera = paint(add("pompon", lathe([(0.082 * math.cos(a), 0.082 * math.sin(a)) for a in passi(-PI / 2, PI / 2, 9)], c0, (0, 1, 0), 16), pelo_m), "#e9e6ec")
    for p, q in semina(sfera, 0.0160, rnd):
        q = (p - P(*c0)).normalized()
        rad, pun = tinta_(rnd)
        lato = q.orthogonal().normalized()
        lato = Matrix.Rotation(rnd.uniform(0, TAU), 3, q) @ lato
        pelo.lama(p, q, q * 0.9 + lato * rnd.uniform(0.2, 0.7), rnd.uniform(0.032, 0.044), rnd.uniform(0.012, 0.016), rad, pun, curva=0.2, costola=False)
    # Pelo morbido: poco contrasto tra una ciocca e l'altra.
    medio = srgb("#f4f1f5")
    pelo.cl = [[x * 0.45 + y * 0.55 for x, y in zip(c, medio)] for c in pelo.cl]
    out.append(unisci("pelo", [pelo.oggetto("pelo", pelo_m), ciamb, sfera]))
    return out


def hat_finanziere(skin):
    """Berretto da finanziere: piatto alto davanti, fascia chiara, treccia d'oro coi passanti, fiamma e visiera lucida."""
    panno, lucido, gomma = material("panno", 0.93), material("vernice", 0.10), material("gomma", 0.7)
    righe = [(0.225, 0.420, 0.170, 0.345, 0.115, 0.448), (0.300, 0.425, 0.250, 0.350, 0.200, 0.455), (0.385, 0.432, 0.330, 0.356, 0.275, 0.462), (0.500, 0.462, 0.412, 0.422, 0.345, 0.505), (0.655, 0.486, 0.470, 0.462, 0.400, 0.540), (0.745, 0.476, 0.503, 0.471, 0.428, 0.548), (0.782, 0.430, 0.530, 0.436, 0.446, 0.505), (0.735, 0.255, 0.604, 0.262, 0.522, 0.300), (0.638, 0, 0.638, 0, 0.638, 0)]
    sopra = cupola_storta([(a + 0.03, b, c + 0.03, d, e + 0.03, f) for a, b, c, d, e, f in righe])
    n = len(righe) - 1
    ang = lambda x: lambda u, v: v - x / n
    def forma(u, v, c):
        return 0.008 * noise.noise(c * 3.2) * smoothstep(3 / n, 4 / n, v) - 0.006 * math.exp(-(((v * n - 2.0) / 0.10) ** 2)) - 0.006 * math.exp(-(((v * n - 5.35) / 0.07) ** 2))
    base = rilievo(sopra, forma)
    trama = lambda c: 1 + 0.06 * math.sin((c.x + c.y + c.z) * 260) + 0.05 * noise.noise(c * 8)
    def tinte(k, c, u, v):
        b = srgb("#6f6d60") if k == 0 else srgb("#4a4a40")
        return [q * trama(c) for q in b]
    vs = [k / n for k in (0, 1, 1.85, 1.95, 2.05, 2.15, 2.6, 3.2, 3.9, 4.6, 5, 5.27, 5.35, 5.43, 5.75, 6.1, 6.6, 7.2, 8)]
    out = [mappa("corona", panno, passi(-PI, PI, 52), vs, base, tinte, zone=[lambda u, v: v - 2.0 / n])]
    out.append(bordino(base, 5.35 / n, 0.0065, "#33342b", panno, 52, 4))
    out = [unisci("corona", out), fodera(sopra, None, "#2b2b26", 0.012, 40, 4)]
    out[1].data.transform(Matrix.Translation((0, 0, 0.004)))

    # Visiera di vernice nera, corta e spiovente, col suo profilo.
    vis = visierina(sopra, 0.185, (0.30, 0.50, 0.075), 62)
    visiera = mappa("visiera", lucido, passi(-1, 1, 30), passi(0, 1, 6), vis, "#0d0d11", campo=lambda u, v: 1 - v - 0.012, spessore=0.014, verso=-1)
    filo = paint(add("f", tube([vis(u, 0.988) - Vector((0, 0, 0.007)) for u in passi(-1, 1, 36)], 0.0098, n=36, sides=5), lucido), "#17171c")
    out.append(unisci("visiera", [visiera, filo]))

    # Soggolo: striscia nera, treccia a tre capi, passanti a coste e bottoni.
    basso = lambda u: 0.266 - 0.052 * smoothstep(0.5, 1.45, abs(u))
    striscia = fascia(base, basso, lambda u: basso(u) + 0.066, "#1c1b20", gomma, 0.008, 44, "striscia", 0.004, -1.36, 1.36)
    d_oro = lambda c, n_: [q * (0.82 + 0.30 * (0.5 + 0.5 * math.sin((c.x + c.y * 2) * 420))) for q in srgb("#d9a02c")]
    capi = []
    def su_fascia(u, dy, h):
        v = quota(base, u, basso(u) + 0.033 + dy)
        return base(u, v) + normale(base, u, v, (0, 1)) * h
    for k in range(3):
        f = TAU * k / 3
        pti = [su_fascia(u, 0.0165 * math.sin(u * 17 + f), 0.0175 + 0.0075 * math.sin(2 * (u * 17 + f))) for u in passi(-1.30, 1.30, 58)]
        capi.append(tube(pti, 0.0112, n=58, sides=4))
    for s in (-1, 1):
        for i in range(4):
            u = s * (0.72 + 0.036 * i)
            capi.append(tube([su_fascia(u, dy, h) for dy, h in ((-0.038, 0.004), (-0.033, 0.024), (0, 0.032), (0.033, 0.024), (0.038, 0.004))], 0.0095, n=6, sides=4))
        u = s * 1.36
        v = quota(base, u, basso(u) + 0.033)
        c, q = app(base(u, v)), app(normale(base, u, v, (0, 1)))
        capi.append(lathe([(0.030, 0.0), (0.034, 0.008), (0.031, 0.014), (0.026, 0.014), (0.020, 0.024), (0, 0.030)], tuple(c), tuple(q), 16))
    out += [striscia, paint(add("treccia", merge(*capi), oro()), d_oro)]

    # Fregio: bomba con lo scudetto, manici incrociati e fiamma a lingue.
    fronte = surface(out[0])
    def pt(x, y, h):
        p, q = fronte(x, y + 0.03)
        return p + q * h
    pezzi = []
    p0, q0 = fronte(0, 0.498)
    c0 = tuple(app(p0 + q0 * 0.018))
    pezzi.append(lathe([(0.052 * math.cos(a), 0.052 * math.sin(a)) for a in passi(-PI / 2, PI / 2, 8)], c0, (0, 1, 0), 16))
    pezzi.append(lathe([(0.022, 0.040), (0.026, 0.050), (0.034, 0.055), (0.034, 0.063), (0.026, 0.068), (0, 0.070)], c0, (0, 1, 0), 16))
    for s in (-1, 1):
        giro = [pt(s * x, y, h) for x, y, h in ((0.040, 0.498, 0.018), (0.066, 0.524, 0.018), (0.062, 0.548, 0.016), (0.086, 0.560, 0.014), (0.102, 0.542, 0.013), (0.094, 0.520, 0.014), (0.070, 0.524, 0.017))]
        pezzi.append(tube(giro, 0.0078, n=16, sides=5))
    # lingue: (percorso x/y, raggio, quanto sporge)
    lingue = [([(0, 0.530), (-0.022, 0.575), (-0.014, 0.625), (0.008, 0.670), (-0.010, 0.728), (0.004, 0.772)], 0.024, 0.030),
              ([(-0.016, 0.535), (-0.046, 0.572), (-0.042, 0.618), (-0.022, 0.655), (-0.036, 0.705)], 0.020, 0.022),
              ([(0.016, 0.535), (0.040, 0.575), (0.032, 0.622), (0.040, 0.662), (0.028, 0.712)], 0.020, 0.024),
              ([(-0.026, 0.535), (-0.066, 0.560), (-0.070, 0.598), (-0.056, 0.626), (-0.068, 0.660)], 0.016, 0.015),
              ([(0.026, 0.535), (0.064, 0.562), (0.064, 0.602), (0.054, 0.632), (0.070, 0.668)], 0.016, 0.015),
              ([(0.004, 0.535), (0.016, 0.580), (0.008, 0.612), (0.022, 0.648), (0.014, 0.690)], 0.015, 0.040)]
    for q, rr, h in lingue:
        pezzi.append(tube([pt(x, y, h) for x, y in q], lambda t, rr=rr: rr * (0.55 + 0.55 * math.sin(PI * min(1, t * 1.5 + 0.12)) ** 1.0 if t < 0.35 else 1.06 * (1 - (t - 0.35) / 0.65) ** 0.8 + 0.02), n=12, sides=6, flat=0.62, normal=P(0, 0.35, 1)))
    out.append(paint(add("fregio", merge(*pezzi), oro()), lambda c, n_: [q * (0.80 + 0.35 * max(0, n_.z)) for q in srgb("#f7c235")]))
    # Scudetto sulla bomba: rosso e bianco in diagonale.
    m = telaio((c0[0], c0[1] - 0.004, c0[2] + 0.0475), 0, (0, -0.05, 1))
    sc = [(-0.024, 0.026), (0.024, 0.026), (0.024, -0.004), (0.014, -0.022), (0, -0.030), (-0.014, -0.022), (-0.024, -0.004)]
    smalto = material("smalto", 0.45)
    out.append(unisci("scudetto", [paint(add("s", solido(figura([[sc]]), m, -0.02, 0.006), smalto, smooth=False), "#f0ebe0"), paint(add("s", solido(figura([[[(-0.018, 0.020), (0.018, 0.020), (-0.018, -0.008)]]]), m, 0.0, 0.0085), smalto, smooth=False), "#c9b9a0"), paint(add("s", solido(figura([[[(0.018, 0.012), (0.018, -0.006), (0.004, -0.021), (-0.008, -0.014)]]]), m, 0.0, 0.0085), smalto, smooth=False), "#c65a3a")]))
    return out


def ingranaggio(r, denti, spess, raggi=5, foro=0.62, mozzo=0.30):
    """Ruota dentata piana con i raggi e il mozzo: contorni per figura()."""
    g = []
    for i in range(denti):
        a = TAU * i / denti
        for d, k in ((-0.30, 0.82), (-0.20, 1.0), (0.20, 1.0), (0.30, 0.82)):
            b = a + d * TAU / denti
            g.append((r * k * math.cos(b), r * k * math.sin(b)))
    if not raggi:
        return [[g, cerchio(0, 0, r * 0.28, 12)]]
    buchi = []
    for i in range(raggi):
        a, w = TAU * i / raggi, TAU / raggi / 2 - 0.20
        buchi.append([(r * foro * math.cos(a + w * t), r * foro * math.sin(a + w * t)) for t in (-1, -0.33, 0.33, 1)] + [(r * mozzo * math.cos(a + w * 0.7 * t), r * mozzo * math.sin(a + w * 0.7 * t)) for t in (1, -1)])
    return [[g, *buchi]]


def hat_strange(skin):
    """Cilindro steampunk: tuba storta di toppe cucite, tesa sbrindellata, cinta, lente, tubi, ingranaggi, molla, piuma e chiave."""
    rnd = random.Random(31)
    tela, cuoio, ottone, ferro = material("tela", 0.95), material("cuoio", 0.65), material("ottone", 0.35, 0.55), material("metallo", 0.3, 0.6)
    TEAL, VIOLA, ARANCIO, BLU, GIALLO = "#17807e", "#6d2263", "#d9661c", "#2e3b60", "#d99a35"
    # (centro x, y, raggio x, raggio z, pendenza verso destra)
    t = [(0.0, 0.215, 0.345, 0.430, 0.0), (0.0, 0.300, 0.338, 0.422, 0.01), (0.012, 0.400, 0.318, 0.400, 0.03), (0.045, 0.520, 0.302, 0.380, 0.07), (0.075, 0.650, 0.305, 0.378, 0.13), (0.092, 0.770, 0.322, 0.392, 0.19), (0.098, 0.845, 0.334, 0.402, 0.225), (0.100, 0.872, 0.326, 0.394, 0.235), (0.100, 0.876, 0.290, 0.355, 0.235), (0.098, 0.862, 0.150, 0.180, 0.235), (0.096, 0.858, 0.0, 0.0, 0.235)]
    n = len(t) - 1
    t = t + [(t[-2][0], t[-2][1], -t[-2][2], -t[-2][3], t[-2][4])]

    def tuba(u, v):
        x, y, rx, rz, k = curva(t, min(n, max(0, v * n)))
        s, c = math.sin(u), math.cos(u)
        return P(x + rx * s, y - k * rx * s, CZ + rz * c)

    def molle(u, v, c):
        return (0.014 * noise.noise(c * 3.4) + 0.008 * math.sin(c.y * 30 + 4 * noise.noise(c * 3)) * smoothstep(0.35, 0.05, v)) * smoothstep(0.03, 0.12, v) * smoothstep(0.72, 0.60, v)

    base = rilievo(tuba, molle)
    # Toppe: tre fasce d'altezza, ognuna con i suoi confini verticali.
    h1 = lambda u: 0.315 + 0.012 * math.sin(u * 2)
    h2 = lambda u: 0.440 - 0.010 * math.sin(u * 2 + 1)
    fronte = lambda v: 0.30 + 0.35 * smoothstep(0.30, 0.55, v)
    zone = [lambda u, v: v - h1(u), lambda u, v: v - h2(u), lambda u, v: u - fronte(v), lambda u, v: u - 1.75, lambda u, v: u + 1.35, lambda u, v: u + 2.55 - 0.5 * v, lambda u, v: (math.sin(u * 27) if -1.33 < u < 0.40 and v < 0.36 else -1.0)]

    def toppe(k, c, u, v):
        riga = (k & 1) + (k >> 1 & 1)
        col = (k >> 2 & 1) + (k >> 3 & 1) + (k >> 4 & 1) + (k >> 5 & 1)  # 0 dietro … 4 lato destro
        tab_ = ((TEAL, VIOLA, BLU, VIOLA, ARANCIO), (BLU, TEAL, ARANCIO, VIOLA, TEAL), (VIOLA, ARANCIO, TEAL, VIOLA, BLU))
        b = srgb(tab_[riga][col])
        if riga == 0 and col == 2:
            b = srgb("#3a6a72") if k & 64 else srgb("#6d3a66")
        g = (1 + 0.07 * math.sin(c.x * 210) * math.sin(c.y * 210) + 0.16 * noise.noise(c * 9))
        return [q * g for q in b]

    corpo = mappa("tuba", tela, passi(-PI, PI, 40), passi(0, 0.6, 8) + [0.65, 0.70, 0.75, 0.80, 0.88, 1.0], base, toppe, zone=zone)

    # Tesa ondulata a pezze, filo smangiato.
    def tesa(u, v):
        v = max(0, v)
        s, c = math.sin(u), math.cos(u)
        a = app(tuba(u, 0.01))
        R = 0.565 + 0.012 * math.sin(3 * u + 1) + 0.012 * math.sin(7 * u)
        x, z = a.x + (R * s - a.x) * v, a.z + (CZ + (0.665 + 0.012 * math.sin(5 * u)) * c - a.z) * v
        y = 0.238 + v**1.5 * (0.012 - 0.085 * s * s + 0.030 * math.sin(3 * u + 0.6) + 0.020 * math.sin(5 * u + 2) - 0.02 * max(0, c))
        return P(x, y, z)

    def filo_t(u, v):
        d = 1 - v - 0.012 - 0.045 * abs(noise.noise(Vector((math.sin(u) * 8, math.cos(u) * 8, 0))))
        for m, w, h in ((-0.75, 0.05, 0.13), (0.55, 0.05, 0.12), (1.35, 0.06, 0.16), (-1.5, 0.05, 0.10), (2.5, 0.08, 0.14), (-2.4, 0.06, 0.12), (0.95, 0.03, 0.10)):
            d -= h * max(0, 1 - abs(u - m) / w)
        return d

    pezze = (-2.3, -1.05, 0.62, 1.12, 2.2)
    tz = [lambda u, v, a=a: u - a - 0.12 * (v - 0.5) for a in pezze]
    giro = (TEAL, VIOLA, "#2b6f80", GIALLO, VIOLA, TEAL)

    def pezza(k, c, u, v):
        b = srgb(giro[bin(k & 31).count("1")])
        g = 1 + 0.18 * noise.noise(c * 9)
        w = smoothstep(0.08, 0.0, filo_t(u, v)) * 0.35
        q = srgb("#c9a878")
        return [b[i] * g * (1 - w) + q[i] * w for i in range(3)]

    falda = mappa("tesa", tela, passi(-PI, PI, 48), passi(0, 1, 4), tesa, pezza, campo=filo_t, zone=tz, spessore=0.020, interno="#33304f", orlo="#5b4a5c", verso=-1)
    out = [unisci("cilindro", [corpo, falda]), fodera(tuba, None, "#2a1c2c", 0.024, 32, 3)]

    # Punti grossi a cavallo delle cuciture.
    punti = []
    def cuci(pos, coppie, w=0.019, verso=1, r_=0.0042):
        for u, v, du, dv in coppie:
            p, q = pos(u, v), normale(pos, u, v, (0, 1), verso)
            d = (pos(u + du * 1e-2, min(1, v + dv * 1e-2)) - p).normalized()
            l = (q.cross(d) + d * rnd.uniform(-0.3, 0.3)).normalized() * w * rnd.uniform(0.85, 1.15)
            punti.append(tube([p - l - q * 0.004, p - l * 0.6 + q * 0.007, p + l * 0.6 + q * 0.007, p + l - q * 0.004], r_, n=3, sides=3))
    cuci(base, [(u, h1(u), 1, 0) for u in passi(-1.20, 0.35, 8)] + [(u, h1(u), 1, 0) for u in passi(2.0, 4.9, 7)])
    cuci(base, [(u, h2(u), 1, 0) for u in passi(-1.25, 0.60, 9)] + [(u, h2(u), 1, 0) for u in passi(2.0, 4.9, 7)])
    cuci(base, [(fronte(v), v, 0, 1) for v in passi(0.20, 0.58, 9)] + [(-1.35, v, 0, 1) for v in passi(0.22, 0.58, 5)] + [(1.75, v, 0, 1) for v in passi(0.22, 0.58, 5)] + [(-2.55 + 0.5 * v, v, 0, 1) for v in passi(0.24, 0.56, 4)])
    cuci(tesa, [(a + 0.12 * (v - 0.5), v, 0, 1) for a in pezze for v in (0.3, 0.55, 0.8)], verso=-1)
    out.append(paint(add("punti", merge(*punti), cuoio), "#4a2f2c"))

    # Cinta di cuoio con il bordo cucito.
    cinta = fascia(base, 0.292, 0.366, lambda c, n_: macchie(c, "#6d4530", "#825740", "#54331f", 9), cuoio, 0.015, 34, "cinta")
    pt_u = lambda u, y, h: base(u, quota(base, u, y, 0, 0.6)) + normale(base, u, quota(base, u, y, 0, 0.6), (0, 1)) * h
    fila = bmesh.new()
    for y in (0.302, 0.356):
        for i in range(36):
            u = -PI + TAU * i / 36
            a, b = pt_u(u, y, 0.0165), pt_u(u + 0.07, y, 0.0165)
            fila.faces.new([fila.verts.new(q) for q in (a - Vector((0, 0, 0.0028)), b - Vector((0, 0, 0.0028)), b + Vector((0, 0, 0.0028)), a + Vector((0, 0, 0.0028)))])
    out.append(unisci("cinta", [cinta, paint(add("f", fila, cuoio), "#c79a6a")]))

    def su(x, y, h=0.0):
        """Matrice sul davanti della tuba nel punto (x, y) visto di fronte."""
        p, q = davanti(x, y)
        return p + q * h, q
    davanti = surface(corpo)
    # Lente da orologiaio: ghiera di metallo zigrinata, vetro lattiginoso.
    p, q = su(0.200, 0.352)
    q = (q + P(0, 0.05, 0.25)).normalized()
    at, ax = tuple(app(p - q * 0.012)), tuple(app(q))
    ghiere = [lathe([(0.092, 0.0), (0.094, 0.040), (0.102, 0.048), (0.104, 0.062), (0.096, 0.074), (0.084, 0.076), (0.078, 0.066), (0.076, 0.052)], at, ax, 22), lathe([(0.062, 0.0), (0.108, 0.004), (0.108, 0.026), (0.094, 0.030)], at, ax, 22)]
    out.append(paint(add("ghiera", merge(*ghiere), ferro), "#a9a6a4"))
    vetro = lathe([(0.079, 0.054), (0.060, 0.061), (0.034, 0.066), (0, 0.068)], at, ax, 24)
    out.append(paint(add("lente", vetro, material("vetro_lampada", 0.08)), lambda c, n_: [k * (0.72 + 0.45 * smoothstep(-0.06, 0.07, (c.x - 0.2) * -0.5 + (c.y - 0.352))) for k in srgb("#b9c4cc")]))

    # Ottone: ingranaggi, tubo a gomito con le flange, maniglia, fibbia.
    ott = []
    def ruota(x, y, r_, denti, h, raggi=5, giro=0.0, m=None):
        if m is None:
            p, q = su(x, y, h)
            m = telaio(tuple(app(p)), giro, tuple(app(q)))
        g = solido(figura(ingranaggio(r_, denti, 0, raggi)), m, -0.010, 0.010)
        if h:  # appoggiato alla tuba: il retro non si vede
            g.normal_update()
            z = m.col[2].to_3d()
            bmesh.ops.delete(g, geom=[f for f in g.faces if f.normal.dot(z) < -0.9], context="FACES")
        ott.append(g)
        for r0, h0 in ((0.22, 0.026),):
            b = lathe([(r_ * r0, 0), (r_ * r0, h0 - 0.004), (r_ * r0 * 0.8, h0), (0, h0)], (0, 0, 0), (0, 0, 1), 10)
            bmesh.ops.transform(b, matrix=m @ Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1))), verts=b.verts)
            ott.append(b)
    ruota(0.292, 0.735, 0.100, 14, 0.038, 5, 8)
    ruota(0.158, 0.628, 0.082, 13, 0.024, 5, 0)
    ruota(0.262, 0.570, 0.050, 10, 0.034, 0, 12)
    ruota(0, 0, 0.098, 14, 0, 6, 0, telaio((0.315, 0.865, -0.02), 10, (0.25, 0.1, 1)))
    a, b, c, d = pt_u(-0.13, 0.262, 0.040), pt_u(-0.13, 0.400, 0.040), pt_u(-0.17, 0.448, 0.046), pt_u(-0.24, 0.482, 0.050)
    ott.append(tube([a, b, c, d], 0.024, n=10, sides=8))
    for p, q, k in ((d, d - c, 0.032), (b, b - a, 0.030), (a + (b - a) * 0.15, b - a, 0.032)):
        ott.append(lathe([(k * 0.7, -0.010), (k, -0.008), (k, 0.008), (k * 0.72, 0.010), (k * 0.6, 0.002), (0, 0.002)], tuple(app(p)), tuple(app(q)), 12))
    ott.append(tube([pt_u(-1.33, 0.690, -0.004), pt_u(-1.35, 0.700, 0.045), pt_u(-1.38, 0.645, 0.062), pt_u(-1.35, 0.590, 0.045), pt_u(-1.33, 0.600, -0.004)], 0.014, n=16, sides=7))
    ott_o = paint(add("ottone", merge(*ott), ottone, smooth=False), lambda c, n_: [k * (0.85 + 0.35 * noise.noise(c * 14)) for k in srgb("#a47c42")])
    for f in ott_o.data.polygons:
        f.use_smooth = len(f.vertices) == 4 and f.area < 0.0006
    out.append(ott_o)

    # Molla con la stella.
    A, B = P(-0.330, 0.375, 0.02), P(-0.440, 0.765, 0.02)
    d = (B - A).normalized()
    x = P(0, 0, 1)
    y = d.cross(x)
    giri = 7
    mol = tube([A + d * (B - A).length * k + (x * math.cos(TAU * giri * k) + y * math.sin(TAU * giri * k)) * 0.050 * (1 - 0.25 * k) for k in passi(0, 1, giri * 7)] + [P(-0.452, 0.800, 0.02)], 0.0085, n=giri * 7, sides=4)
    ganci = [mol, lathe([(0.060, -0.02), (0.060, 0.006), (0.050, 0.014), (0, 0.014)], tuple(app(A)), tuple(app(d)), 14)]
    # Gancio e chiave appesa a destra.
    ganci.append(tube([pt_u(1.30, 0.440, -0.01), pt_u(1.30, 0.500, 0.055), P(0.450, 0.545, 0.05), P(0.480, 0.525, 0.05), P(0.482, 0.500, 0.05)], 0.0085, n=16, sides=6))
    out.append(paint(add("molla", merge(*ganci), ferro), "#76717a"))
    st = [(q[0], q[1]) for q in stella(0.062, 5, 0.52, 0.25)]
    m = telaio((-0.462, 0.835, 0.02), 0)
    stel = [paint(add("s", solido(figura([[st]]), m, -0.012, 0.012), material("smalto", 0.45), smooth=False), "#e98f1e"), paint(add("s", solido(figura([[[(a * 0.80, b * 0.80) for a, b in st]]]), m, -0.018, 0.018), material("smalto", 0.45), smooth=False), "#ffcf2e")]
    out.append(unisci("stella", stel))
    k = telaio((0.482, 0.395, 0.05), 6)
    ch = [solido(figura([[cerchio(0, 0.052, 0.030, 16), cerchio(0, 0.052, 0.017, 12)]]), k, -0.006, 0.006), solido(figura([[[(-0.007, 0.024), (0.007, 0.024), (0.007, -0.078), (-0.007, -0.078)]]]), k, -0.006, 0.006), solido(figura([[[(0.006, -0.040), (0.030, -0.040), (0.030, -0.052), (0.018, -0.052), (0.018, -0.060), (0.030, -0.060), (0.030, -0.076), (0.006, -0.076)]]]), k, -0.005, 0.005)]
    anel = tube([P(0.482, 0.500, 0.05), P(0.496, 0.482, 0.05), P(0.484, 0.458, 0.05), P(0.470, 0.482, 0.05), P(0.480, 0.500, 0.05)], 0.0055, n=14, sides=5)
    out.append(paint(add("chiave", merge(*ch, anel), ottone, smooth=False), "#94602f"))

    # Piuma: lamina curva con la costa, arancio alla base e grigio-blu in punta.
    asse = [(0.285, 0.372, 0.115, 0.006), (0.335, 0.432, 0.115, 0.040), (0.395, 0.495, 0.095, 0.058), (0.450, 0.560, 0.065, 0.054), (0.515, 0.600, 0.035, 0.044), (0.570, 0.590, 0.015, 0.006)]
    def piuma(u, v):
        x, y, z, w = curva(asse, min(5, max(0, v * 5)))
        a, b = curva(asse, min(5, v * 5 + 0.05)), curva(asse, max(0, v * 5 - 0.05))
        dx, dy = a[0] - b[0], a[1] - b[1]
        l = math.hypot(dx, dy)
        w *= 1 + 0.10 * math.sin(v * 60) * abs(u)
        return P(x - dy / l * u * w + dx / l * 0.02 * abs(u), y + dx / l * u * w, z + 0.018 * (1 - u * u))
    def penna(k_, c, u, v):
        a, b, d_ = srgb("#c98a4a"), srgb("#e8b98a"), srgb("#4b5066")
        q = smoothstep(0.50, 0.66, v)
        r_ = 0.85 + 0.20 * math.sin(v * 90 + abs(u) * 6)
        return [((a[i] * (1 - v) + b[i] * v) * (1 - q) + d_[i] * q) * r_ for i in range(3)]
    pi_ = mappa("piuma", material("piuma", 0.85), passi(-1, 1, 4), passi(0, 1, 12), piuma, penna, spessore=0.006, verso=1)
    costa = tube([piuma(0, v) + P(0, 0, 0.004) for v in passi(0, 0.96, 10)], lambda t_: 0.0055 * (1 - 0.7 * t_), n=14, sides=5)
    out.append(unisci("piuma", [pi_, paint(add("c", costa, material("piuma", 0.85)), "#d9c3a4")]))

    # Fili chiari lungo gli strappi della tesa.
    b = bmesh.new()
    for i in range(150):
        u = rnd.uniform(-PI, PI)
        lo, hi = 0.5, 1.0
        for _ in range(12):
            m_ = (lo + hi) / 2
            lo, hi = (m_, hi) if filo_t(u, m_) > 0 else (lo, m_)
        if lo > 0.955 and rnd.random() < 0.6:
            continue
        p = tesa(u, lo)
        d, w = (p - tesa(u, lo - 0.05)).normalized(), (tesa(u + 0.01, lo) - p).normalized()
        d = (d + w * rnd.uniform(-0.7, 0.7) + Vector((0, 0, rnd.uniform(-0.6, 0.3)))).normalized()
        p = p - Vector((0, 0, rnd.uniform(0.001, 0.016)))
        b.faces.new([b.verts.new(p + w * 0.0035), b.verts.new(p - w * 0.0035), b.verts.new(p + d * rnd.uniform(0.015, 0.045))])
    out.append(paint(add("fili", b, tela, smooth=False), "#c9a878"))
    return out


# ---------------------------------------------------------------- avvio

PIECES = {k: f for k, f in list(globals().items()) if k.startswith("hat_") and getattr(f, "__module__", "") == __name__}


def _anteprima(path, centre, size, angles=(0, 40, 90, 180), res=560):
    n = os.path.basename(path)
    if n == "tutti":
        return
    # Nell'app il colore dei vertici (l'ombra) moltiplica la stampa: qui lo si fa vedere uguale.
    for m in bpy.data.materials:
        if m.name.startswith("stampa") and not m.get("ombra"):
            nt = m.node_tree
            b = next(x for x in nt.nodes if x.type == "BSDF_PRINCIPLED")
            t = next(x for x in nt.nodes if x.type == "TEX_IMAGE")
            a = nt.nodes.new("ShaderNodeVertexColor")
            a.layer_name = "Color"
            x = nt.nodes.new("ShaderNodeVectorMath")
            x.operation = "MULTIPLY"
            nt.links.new(t.outputs["Color"], x.inputs[0])
            nt.links.new(a.outputs["Color"], x.inputs[1])
            nt.links.new(x.outputs[0], b.inputs["Base Color"])
            m["ombra"] = 1
    y, s = VISTE.get(n, (0.12, 1.45))
    ANTEPRIMA(path, (0, y, 0), s, angles, res)


ANTEPRIMA = cappelli._anteprima.__kwdefaults__["_p"] if cappelli._anteprima.__kwdefaults__ else lib.preview
lib.preview = _anteprima


def _ombra(objs, blockers=(), **kw):
    """Il pelo è pieno di anfratti: con l'ombra piena diventa grigio."""
    pelo = [o for o in objs if o.name.startswith("pelo")]
    OMBRA([o for o in objs if o not in pelo and not o.name.startswith("cono")], blockers, **kw)
    if any(o.name.startswith("pelo") for o in objs):
        for o in objs:
            if o.name.startswith("cono"):
                OMBRA([o], blockers, **{**kw, "strength": 0.45})
    if pelo:
        OMBRA(pelo, blockers, **{**kw, "strength": 0.38, "tint": (0.62, 0.58, 0.70)})


OMBRA, lib.bake_ao = lib.bake_ao, _ombra

if __name__ == "__main__":
    lib.run_testa(PIECES)
