"""
Cappelli modellati in Blender. Uno per funzione, in unità della testa.

  blender -b --factory-startup -P cappelli.py -- <cartella-uscita> <cartella-anteprime|-> [pezzo …]

Quasi tutto passa da mappa(): una griglia (u, v) tagliata lungo curve esatte, portata sulla superficie e con le
normali calcolate dalla formula, così bordi, smussi e campiture restano netti con pochi triangoli.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib  # noqa: E402
from lib import *  # noqa: E402,F403

TAU, CZ = 2 * math.pi, -0.03


# ---------------------------------------------------------------- attrezzi

def app(p):
    return Vector((p.x, p.z, -p.y))


def curva(t, k):
    """Catmull-Rom su una lista di righe di numeri, k da 0 a len-1."""
    n = len(t) - 1
    i = min(n - 1, max(0, int(k)))
    s = k - i
    b, c = t[i], t[i + 1]
    a = t[i - 1] if i else [2 * x - y for x, y in zip(b, c)]
    d = t[i + 2] if i + 2 <= n else [2 * x - y for x, y in zip(c, b)]
    return [0.5 * (2 * q + (r - p) * s + (2 * p - 5 * q + 4 * r - w) * s * s + (3 * q - p - 3 * r + w) * s**3) for p, q, r, w in zip(a, b, c, d)]


def tab(punti, x):
    """Curva liscia (senza gradini) per punti (x, valore) ordinati."""
    if x <= punti[0][0]:
        return punti[0][1]
    for i, (p, q) in enumerate(zip(punti, punti[1:])):
        if x <= q[0]:
            pr, su = punti[max(0, i - 1)], punti[min(len(punti) - 1, i + 2)]
            m0, m1 = (q[1] - pr[1]) / (q[0] - pr[0]), (su[1] - p[1]) / (su[0] - p[0])
            h = q[0] - p[0]
            t = (x - p[0]) / h
            return (2 * t**3 - 3 * t * t + 1) * p[1] + (t**3 - 2 * t * t + t) * h * m0 + (3 * t * t - 2 * t**3) * q[1] + (t**3 - t * t) * h * m1
    return punti[-1][1]


def guscio(righe, polo=True, cz=CZ, quadro=1.0):
    """
    Superficie attorno alla testa. Righe dal bordo alla cima: (y davanti, z davanti, y di lato, x di lato, y dietro,
    z dietro), con le z misurate da cz. u: 0 davanti, ±pi dietro; v: 0..1.
    """
    t = [list(r) for r in righe]
    n = len(t) - 1
    if polo:  # riga specchiata oltre la cima: la cupola si chiude piatta, senza punta
        a = t[-2]
        t.append([a[0], -a[1], a[2], -a[3], a[4], -a[5]])

    def pos(u, v):
        yf, zf, ys, xs, yb, zb = curva(t, min(n, max(0, v * n)))
        s, c = math.sin(u), math.cos(u)
        if quadro != 1:
            s, c = math.copysign(abs(s) ** quadro, s), math.copysign(abs(c) ** quadro, c)
        w = s * s
        y = ys * w + (yf if c > 0 else yb) * (1 - w)
        return P(xs * s, y, cz + (zf if c > 0 else zb) * c)

    return pos


def quota(pos, u, y, lo=0.0, hi=1.0):
    """v a cui la superficie passa per l'altezza y (la superficie sale con v)."""
    for _ in range(24):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if pos(u, m).z < y else (lo, m)
    return (lo + hi) / 2


def normale(pos, u, v, lim, verso=1, e=1.5e-3):
    v = min(lim[1] - 2 * e, max(lim[0], v)) if lim else v
    n = (pos(u + e, v) - pos(u - e, v)).cross(pos(u, v + e) - pos(u, v - e))
    return n.normalized() * verso


def rilievo(pos, h, lim=(0, 1), verso=1):
    """La superficie spostata lungo la normale di h(u, v, punto)."""
    def f(u, v):
        p = pos(u, v)
        d = h(u, v, app(p))
        return p + normale(pos, u, v, lim, verso) * d if abs(d) > 1e-7 else p
    return f


def bombato(d, h, r):
    """Profilo smussato: 0 al bordo, h a distanza r dal bordo."""
    k = 1 - min(1, max(0, d / r))
    return h * math.sqrt(max(0, 1 - k * k))


def liscia(pts, n=4):
    """Contorno chiuso più morbido, che passa per gli stessi punti."""
    m = len(pts)
    out = []
    for i in range(m):
        t = [list(pts[(i + k) % m]) for k in (-1, 0, 1, 2)]
        out += [tuple(curva(t, 1 + j / n)) for j in range(n)]
    return out


def poligono(pts, r=0.0, specchio=False):
    """Distanza con segno (positiva dentro) da un poligono, allargato di r con gli angoli tondi."""
    pts = [Vector(p).to_2d() for p in pts]

    def f(x, y):
        p = Vector((abs(x) if specchio else x, y))
        best, dentro = 9.0, False
        for i, a in enumerate(pts):
            b = pts[i - 1]
            ab, ap = b - a, p - a
            best = min(best, (ap - ab * min(1, max(0, ap.dot(ab) / ab.dot(ab)))).length)
            if (a.y > p.y) != (b.y > p.y) and p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x:
                dentro = not dentro
        return (best if dentro else -best) + r

    return f


def incidi(bm, f, bordo=None):
    """Mette spigoli esattamente lungo f(u, v) = 0; i vertici vicini scivolano sulla linea (niente schegge)."""
    bmesh.ops.triangulate(bm, faces=bm.faces)
    val = {v: f(v.co.x, v.co.y) for v in bm.verts}

    def zero(a, b):
        p, q, fp = a.co.copy(), b.co.copy(), val[a]
        for _ in range(12):
            m = (p + q) / 2
            fm = f(m.x, m.y)
            if (fm < 0) == (fp < 0):
                p = m
            else:
                q = m
        return (p + q) / 2

    fermo = {v for v in bm.verts if v.is_boundary}
    for e in list(bm.edges):
        a, b = e.verts
        if val[a] * val[b] < 0:
            z, L = zero(a, b), (a.co - b.co).length
            for v in (a, b):
                if (v not in fermo or e.is_boundary) and (v.co - z).length < 0.22 * L:
                    if v in fermo and len(v.link_faces) == 1:
                        continue
                    v.co, val[v] = z, 0.0
                    break
    for e in [e for e in bm.edges if val[e.verts[0]] * val[e.verts[1]] < 0]:
        a, b = e.verts
        z = zero(a, b)
        _, nv = bmesh.utils.edge_split(e, a, 0.5)
        nv.co, val[nv] = z, 0.0
    for fc in [fc for fc in bm.faces if len(fc.verts) > 3]:
        zs = [v for v in fc.verts if val[v] == 0.0]
        if len(zs) >= 2:
            a, b = zs[0], zs[-1]
            if len(zs) == 3 and a in [l for e in b.link_edges for l in e.verts]:
                b = zs[1]
            if not any(a in e.verts for e in b.link_edges):
                bmesh.utils.face_split(fc, a, b)
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method="SHORT_EDGE")
    return bm


def tinta(c):
    return srgb(c) if isinstance(c, str) else c


def mappa(name, mat, us, vs, pos, colore, campo=None, livelli=(), zone=(), spigoli=(), spessore=0.0, interno=None, orlo=None, solo_orlo=False, lim=(0, 1), verso=1, liscio=True):
    """
    Pezzo di superficie. campo(u, v) > 0: dove esiste; livelli: curve di campo in cui servono spigoli (smussi);
    zone: funzioni il cui zero divide i colori; colore: tinta o funzione(segni delle zone, punto app, u, v).
    """
    bm = grid([[Vector((u, v, 0)) for u in us] for v in vs])
    if campo:
        incidi(bm, campo)
        dead = [f for f in bm.faces if campo(*f.calc_center_median().to_2d()) < 0]
        bmesh.ops.delete(bm, geom=dead, context="FACES")
        for l in livelli:
            incidi(bm, lambda u, v: campo(u, v) - l)
    for z in (*spigoli, *zone):
        incidi(bm, z)
    if zone or campo or spigoli:
        bmesh.ops.triangulate(bm, faces=bm.faces)
    key = bm.faces.layers.int.new("k")
    for f in bm.faces:
        c = f.calc_center_median()
        f[key] = sum(1 << i for i, z in enumerate(zone) if z(c.x, c.y) > 0)
    uvl, nl = bm.verts.layers.float_vector.new("uv"), bm.verts.layers.float_vector.new("n")
    for w in bm.verts:
        u, v = w.co.x, w.co.y
        w[uvl] = (u, v, 0)
        w[nl] = normale(pos, u, v, lim, verso)
        w.co = pos(u, v)
    # Le cuciture (u = ±pi, cima) si saldano: i vertici tengono la loro normale di formula.
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)
    bm.normal_update()
    for f in bm.faces:
        if f.normal.dot(sum((w[nl] for w in f.verts), Vector())) < 0:
            f.normal_flip()
    if spessore:
        fuori = list(bm.faces)
        bordi = [(e.verts[0], e.verts[1]) if e.link_loops[0].vert is e.verts[0] else (e.verts[1], e.verts[0]) for e in bm.edges if len(e.link_faces) == 1]
        sotto = {}
        for w in list(bm.verts):
            q = bm.verts.new(w.co - w[nl] * spessore)
            q[nl], q[uvl] = -w[nl], w[uvl]
            sotto[w] = q
        for f in fuori if not solo_orlo else ():
            g = bm.faces.new([sotto[w] for w in reversed(f.verts)])
            g[key] = f[key] | 1024
        giro = {}
        for a, b in bordi:
            m = (b.co - a.co).cross(a[nl] + b[nl]).normalized()
            for w in (a, b):
                giro[w] = giro.get(w, Vector()) + m
        dop = {}
        for w, m in giro.items():
            m.normalize()
            for s, p in ((0, w.co), (1, sotto[w].co)):
                q = bm.verts.new(p)
                q[nl], q[uvl] = m, w[uvl]
                dop[w, s] = q
        for a, b in bordi:
            g = bm.faces.new([dop[a, 0], dop[a, 1], dop[b, 1], dop[b, 0]])
            g[key] = 2048
        if solo_orlo:
            bmesh.ops.delete(bm, geom=[w for w in bm.verts if not w.link_faces], context="VERTS")
    # Confini tra colori: vertici sdoppiati, così la campitura è netta.
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len({f[key] for f in e.link_faces}) > 1])
    cols, norms = [], []
    bm.verts.index_update()
    for w in bm.verts:
        k = w.link_faces[0][key] if w.link_faces else 0
        u, v = w[uvl].x, w[uvl].y
        if k & 1024 and interno:
            c = interno
        elif k & 2048 and orlo:
            c = orlo
        else:
            c = colore if isinstance(colore, str) else colore(k & 1023, app(w.co), u, v)
        cols.append(tinta(c))
        norms.append(w[nl].copy())
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for a in ("uv", "n", "k"):
        if a in me.attributes:
            me.attributes.remove(me.attributes[a])
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = liscio
    if liscio:
        me.normals_split_custom_set_from_vertices(norms)
    at = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for d, c in zip(at.data, cols):
        d.color = (*c, 1)
    me.color_attributes.active_color = at
    return o


def unisci(name, objs):
    """Un solo oggetto (meno disegni nell'app): colori e normali restano."""
    for x in bpy.context.selected_objects:
        x.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def passi(a, b, n):
    return [a + (b - a) * i / n for i in range(n + 1)]


def nastro(punti, su, fuori, sezione, chiuso=True):
    """Sezione (a lungo `su`, b lungo `fuori`) trascinata lungo una fila di punti."""
    righe = [[p + s * a + n * b for a, b in sezione] for p, s, n in zip(punti, su, fuori)]
    bm = grid(righe, close_u=True, close_v=chiuso)
    if not chiuso:
        cap(bm, m=len(sezione))
    return bm


def arrotondato(w, h, r=0.5, n=3):
    """Sezione rettangolare con gli angoli tondi, mezza larghezza w e mezza altezza h."""
    r = min(w, h) * r
    out = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n):
            a = math.radians(a0 + 90 * i / max(1, n - 1))
            out.append((sx * (w - r) + math.cos(a) * r, sy * (h - r) + math.sin(a) * r))
    return out


def ovoide(c, dim, e=(1.0, 1.0), giro=None, goccia=0.0):
    """Superellissoide con i poli sull'asse x: cuscini, coppette, blocchi smussati. e < 1: più squadrato."""
    pw = lambda x, k: math.copysign(abs(x) ** k, x)
    def pos(u, v):
        t = (v - 0.5) * math.pi * 0.9999
        q = Vector((dim[0] * pw(math.sin(t), e[0]), dim[1] * pw(math.cos(t), e[0]) * pw(math.sin(u), e[1]), dim[2] * pw(math.cos(t), e[0]) * pw(math.cos(u), e[1])))
        if goccia:  # più stretto in basso e spinto in avanti
            t = q.y / dim[1]
            q.z = q.z * (1 + goccia * t) - goccia * 0.35 * t * dim[2]
        if giro:
            q = giro @ q
        return P(c[0] + q.x, c[1] + q.y, c[2] + q.z)
    return pos


def figura(contorni):
    """Poligoni piani (x, y), con eventuali buchi, già riempiti di triangoli. contorni: [[fuori, buco, …], …]"""
    bm = bmesh.new()
    for giri in contorni:
        es = []
        for g in giri:
            vs = [bm.verts.new((x, y, 0)) for x, y in g]
            es += [bm.edges.new((vs[i - 1], vs[i])) for i in range(len(vs))]
        bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=es)
    return bm


def scritta(testo, alto, font="ariblk.ttf", grasso=0.0, ris=3):
    """Testo piano riempito, centrato, alto `alto`."""
    cu = bpy.data.curves.new("t", "FONT")
    path = os.path.join("C:/Windows/Fonts", font)
    if os.path.exists(path):
        cu.font = bpy.data.fonts.load(path, check_existing=True)
    cu.body, cu.offset, cu.resolution_u = testo, grasso, ris
    cu.align_x = "CENTER"
    o = bpy.data.objects.new("t", cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    ys, xs = [v.co.y for v in bm.verts], [v.co.x for v in bm.verts]
    k = alto / (max(ys) - min(ys))
    for v in bm.verts:
        v.co = Vector(((v.co.x - (min(xs) + max(xs)) / 2) * k, (v.co.y - (min(ys) + max(ys)) / 2) * k, 0))
    return bm


def applica(bm, posto, spess, sotto=0.004, fianchi=True):
    """Figura piana -> ricamo in rilievo: posto(x, y) -> (punto, normale). Faccia sopra e fianchi, niente fondo."""
    bordi = [(e.verts[0], e.verts[1]) for e in bm.edges if len(e.link_faces) == 1] if fianchi else []
    su = {}
    for v in list(bm.verts):
        p, n = posto(v.co.x, v.co.y)
        v.co = p + n * spess
        su[v] = p - n * sotto
    giu = {}
    for a, b in bordi:
        for v in (a, b):
            if v not in giu:
                giu[v] = bm.verts.new(su[v])
        bm.faces.new([a, b, giu[b], giu[a]])
    return bm


def pelle_liscia(skin):
    """La testa senza orecchie né spigoli: raggio (angolo, altezza) sfumato, per appoggiarci fasce e piastre."""
    A, Y = 48, [(-0.46 + 0.04 * i) for i in range(24)]
    t = []
    for y in Y:
        r = []
        for i in range(A):
            a = TAU * i / A
            hit = None
            d = P(math.sin(a), 0, math.cos(a))
            # le orecchie: tra 65° e 125° il raggio si limita ai vicini
            hit = skin.tree.ray_cast(P(0, y, CZ) + d * 2, -d)[0]
            r.append((hit - P(0, y, CZ)).length if hit else None)
        ok = [x for x in r if x]
        r = [x if x else (sum(ok) / len(ok) if ok else 0.1) for x in r]
        g = [math.degrees(TAU * i / A) for i in range(A)]
        for i in range(A):
            k = min(g[i], 360 - g[i])
            if 78 < k < 125:
                r[i] = min(r[i], 0.30 + 0.03 * smoothstep(90, 125, k))
        t.append(r)
    for _ in range(2):
        t = [[(2 * r[i] + r[i - 1] + r[(i + 1) % A]) / 4 for i in range(A)] for r in t]
        t = [[(2 * t[j][i] + t[max(0, j - 1)][i] + t[min(len(t) - 1, j + 1)][i]) / 4 for i in range(A)] for j in range(len(t))]

    def raggio(a, y):
        j = min(len(Y) - 1.0, max(0.0, (y - Y[0]) / 0.04))
        k = (a % TAU) / TAU * A
        i = int(k)
        riga = lambda q: curva([[q[(i - 1) % A]], [q[i % A]], [q[(i + 1) % A]], [q[(i + 2) % A]]], 1 + k - i)[0]
        j0 = min(len(Y) - 2, int(j))
        js = [min(len(Y) - 1, max(0, j0 + d)) for d in (-1, 0, 1, 2)]
        return curva([[riga(t[q])] for q in js], 1 + j - j0)[0]

    def pos(a, y, su=0.0):
        r = raggio(a, y) + su
        return P(math.sin(a) * r, y, CZ + math.cos(a) * r)

    return pos


def macchie(c, base, chiaro, scuro, f=6.0, seme=0.0):
    """Stoffa o cuoio consumati: chiazze morbide tra tre tinte."""
    a, b, d = tinta(base), tinta(chiaro), tinta(scuro)
    k = noise.fractal(c * f + Vector((seme, seme, seme)), 1.0, 2.0, 3)
    t, w = max(0, min(1, k * 1.3)), max(0, min(1, -k * 1.3))
    return [a[i] + (b[i] - a[i]) * t + (d[i] - a[i]) * w for i in range(3)]


# ---------------------------------------------------------------- pezzi

def hat_berretto_porcobrado(skin):
    """Berretto di lana nera a coste, risvolto alto, toppa dorata con il maiale e scritta ricamata."""
    lana, filo = material("lana", 0.95), material("filo", 0.6)
    N = 64
    us = [math.pi * (2 * (k + 0.5) / (2 * N) - 1) for k in range(2 * N + 1)]  # due colonne per costa, sui fianchi
    costa = lambda u: math.cos(2 * N * u / 2)

    corona = guscio([(0.36, 0.40, 0.30, 0.325, 0.22, 0.425), (0.47, 0.365, 0.42, 0.296, 0.36, 0.40), (0.56, 0.335, 0.53, 0.284, 0.50, 0.365), (0.635, 0.265, 0.615, 0.235, 0.60, 0.29), (0.682, 0.15, 0.672, 0.135, 0.665, 0.165), (0.70, 0, 0.70, 0, 0.70, 0)])

    def piega(u, v, c):
        # Quattro spicchi raccolti in cima e un po' di morbidezza.
        k = smoothstep(0.52, 0.86, v)
        d = min(abs(math.remainder(u - a, TAU)) for a in (0, math.pi / 2, math.pi, -math.pi / 2)) * math.sin(math.pi * max(0.02, 1 - v) / 2)
        solco = -0.016 * math.exp(-((d / 0.05) ** 2)) * k * smoothstep(1.0, 0.93, v)
        return solco + 0.010 * noise.noise(c * 4.2) * smoothstep(0, 0.3, v) + 0.0018 * costa(u) * smoothstep(0.97, 0.85, v)

    nero = lambda k, c, u, v: srgb("#19181b")
    out = [mappa("corona", lana, us, passi(0, 1, 13), rilievo(corona, piega), nero)]

    # Risvolto: un solo foglio che parte da dentro, gira sotto, sale fuori e rientra in cima.
    basso = lambda u: 0.105 + 0.10 * math.cos(u) - 0.018 * math.sin(u) ** 2
    alto = lambda u: basso(u) + 0.262 + 0.008 * math.sin(u * 3 + 1)
    larg = lambda y: (tab([(-0.05, 0.352), (0.1, 0.358), (0.2, 0.362), (0.3, 0.353), (0.4, 0.328), (0.5, 0.300)], y), tab([(0.1, 0.440), (0.2, 0.443), (0.3, 0.432), (0.4, 0.402), (0.5, 0.368)], y), tab([(-0.05, 0.440), (0.1, 0.462), (0.25, 0.460), (0.4, 0.42), (0.5, 0.38)], y))
    prof = [(0.06, -0.045), (0.02, -0.040), (0.0, -0.024), (0.0, -0.008), (0.025, 0.0), (0.14, 0.004), (0.235, 0.0), (0.262, -0.008), (0.266, -0.026), (0.24, -0.042)]

    def risvolto(u, v):
        h, d = curva(prof, v * (len(prof) - 1))
        y = basso(u) + h * (alto(u) - basso(u)) / 0.262
        x, zf, zb = larg(y)
        s, c = math.sin(u), math.cos(u)
        d += 0.005 * noise.noise(Vector((s * 3, y * 6, c * 3))) + 0.0018 * costa(u)
        r = Vector((s / x, 0, c / (zf if c > 0 else zb))).normalized() * d
        return P(x * s + r.x, y, CZ + (zf if c > 0 else zb) * c + r.z)

    out.append(mappa("risvolto", lana, us, passi(0, 1, 12), risvolto, nero))
    lana_o = unisci("berretto", out)

    # Toppa: il maiale nel tondo, con la corona di anelli spezzata in alto.
    K = 0.62 / 813
    q = lambda pts: [((x - 487) * K, (480 - y) * K) for x, y in pts]
    spec = lambda pts: pts + [(974 - x, y) for x, y in reversed(pts)]
    tondo = [(487 + 105 * math.cos(TAU * i / 48), 480 + 105 * math.sin(TAU * i / 48)) for i in range(48)]
    muso = spec([(470, 399), (450, 403), (436, 411), (414, 409), (400, 420), (408, 438), (426, 446), (416, 480), (420, 512), (434, 542), (458, 560), (476, 565)])
    orecchio = [(364, 390), (408, 399), (440, 409), (412, 407), (384, 402), (394, 434), (418, 448), (392, 446), (378, 428)]
    occhio = [(447, 446), (458, 444), (468, 452), (464, 461), (453, 459)]
    grugno = [spec([(480, 497), (451, 513), (454, 549)]), spec([(480, 505), (459, 518), (461, 541)])]
    narice = [(469, 517), (476, 517), (480, 531), (474, 531)]
    sp = lambda pts: [(974 - x, y) for x, y in reversed(pts)]
    # tondo con dentro il muso scavato, poi occhi e grugno dorati
    forme = [[q(tondo), q(muso)], [q(orecchio)], [q(sp(orecchio))], [q(occhio)], [q(sp(occhio))], [q(grugno[0]), q(grugno[1])], [q(narice)], [q(sp(narice))]]
    for i in range(20):
        a = math.radians(114 + i * 312 / 19)
        c, s = math.cos(a), math.sin(a)
        osso = [(-17, -8), (-10, -9), (-4, -4), (4, -4), (10, -9), (17, -8), (15, 0), (17, 8), (10, 9), (4, 4), (-4, 4), (-10, 9), (-17, 8), (-15, 0)]
        k = 0.82 if i in (0, 19) else 1.0
        forme.append([[((x * k * -s + (131 + y * k) * c) * K, (x * k * c + (131 + y * k) * s) * K) for x, y in osso]])
    for x, y, r in ((500, 349, 4), (518, 344, 5), (474, 366, 5), (506, 362, 3)):
        forme.append([q([(x + r * math.cos(TAU * i / 5), y + r * math.sin(TAU * i / 5)) for i in range(5)])])
    piano = surface(lana_o)
    oro = applica(figura(forme), lambda x, y: piano(x * 1.05, 0.330 + y * 1.05), 0.0055)
    out = [lana_o, paint(add("toppa", oro, filo, smooth=False), "#cdb567")]

    # Scritta: segue il bordo alto del risvolto, sul lato destro.
    def lungo(x, y):
        u = 0.86 + x / 0.385
        v = 0.5
        h = (alto(u) - basso(u)) * 0.80 + y
        lo, hi = 4 / 9, 7 / 9
        for _ in range(18):
            v = (lo + hi) / 2
            lo, hi = (v, hi) if risvolto(u, v).z < basso(u) + h else (lo, v)
        return risvolto(u, v), normale(risvolto, u, v, None)
    out.append(paint(add("scritta", applica(scritta("PORCOBRADO", 0.037, "arialbd.ttf", 0.012, 1), lungo, 0.005), filo, smooth=False), "#e2492f"))
    return out


def casco_bordo(base, basso, us, sezione, mat, colore, su=0.0):
    """Profilo di gomma lungo il bordo basso di una cupola."""
    p, s, n = [], [], []
    for u in us[:-1]:
        v = quota(base, u, basso(u) + su)
        a, b = base(u, v), normale(base, u, v, (0, 1))
        t = base(u + 1e-3, quota(base, u + 1e-3, basso(u + 1e-3) + su)) - a
        p.append(a), n.append(b), s.append(b.cross(t).normalized() * (1 if b.cross(t).z > 0 else -1))
    return paint(add("bordo", nastro(p, s, n, sezione), mat), colore)


def hat_casco_sci(skin):
    """Casco da sci: calotta blu con fianchi neri e righe bianche, prese d'aria, paraorecchie, cinturino con fibbia."""
    plastica, gomma, tela = material("plastica", 0.32), material("gomma", 0.7), material("imbottitura", 0.85)
    base = guscio([(-0.12, 0.43, -0.12, 0.375, -0.12, 0.385), (0.02, 0.455, 0.02, 0.402, 0.02, 0.435), (0.16, 0.472, 0.16, 0.415, 0.16, 0.468), (0.30, 0.470, 0.30, 0.408, 0.30, 0.472), (0.43, 0.425, 0.43, 0.365, 0.43, 0.435), (0.535, 0.325, 0.535, 0.283, 0.535, 0.345), (0.605, 0.18, 0.605, 0.158, 0.605, 0.19), (0.63, 0, 0.63, 0, 0.63, 0)])
    basso = lambda u: tab([(-0.5, 0.262), (0, 0.275), (0.5, 0.262), (0.85, 0.20), (1.12, 0.105), (1.4, 0.075), (2.2, 0.03), (math.pi, -0.035), (4.1, 0.03)], abs(u))
    P2 = lambda F: (lambda u, v: F(app(base(u, v))))
    xb = lambda y: tab([(0.0, 0.17), (0.30, 0.214), (0.40, 0.240), (0.483, 0.283), (0.56, 0.33), (0.64, 0.40)], y)
    prese = [poligono([(0.142, 0.580), (0.180, 0.574), (0.190, 0.532), (0.152, 0.532)], 0.010, True), poligono([(0.085, 0.470), (0.150, 0.445), (0.172, 0.412), (0.100, 0.428)], 0.010), poligono([(-0.235, 0.448), (-0.165, 0.452), (-0.182, 0.416), (-0.250, 0.408)], 0.010)]
    presa = lambda c: max(prese[0](c.x, c.y), min(max(prese[1](c.z, c.y), prese[2](c.z, c.y)), 2 * abs(c.x) - 0.4))
    fascia = lambda c: xb(c.y) - abs(c.x)
    bianco = lambda c: min(0.285 - c.y - 0.35 * max(0, -c.z - 0.10), 0.145 - 0.25 * c.y - c.z)

    def forma(u, v, c):
        p = presa(c)
        # conchiglia attorno alle prese, poi il foro
        d = 0.006 * smoothstep(-0.028, -0.006, p) - 0.030 * smoothstep(-0.003, 0.011, p)
        return d

    def tinte(k, c, u, v):
        if k & 8:
            return "#2c2c30"
        if k & 1:
            return "#2b64ad"
        if k & 2:
            return "#f2f3f5"
        return "#eceaef" if k & 4 else "#2d2c30"

    us = passi(-math.pi, math.pi, 60)
    zone = [P2(fascia), P2(lambda c: fascia(c) + 0.021), P2(bianco), P2(lambda c: presa(c) - 0.004)]
    calotta = mappa("calotta", plastica, us, passi(0, 1, 18), rilievo(base, forma), tinte, campo=lambda u, v: base(u, v).z - basso(u), zone=zone + [P2(lambda c, l=l: presa(c) - l) for l in (-0.028, -0.014, -0.003, 0.011)])
    dentro = mappa("interno", gomma, passi(-math.pi, math.pi, 32), passi(0, 0.95, 8), rilievo(base, lambda u, v, c: -0.034), "#26222b", campo=lambda u, v: base(u, v).z - basso(u) - 0.004, verso=1)
    for p in dentro.data.polygons:
        p.flip()
    # Bordo: più sporgente davanti, a visiera.
    sez = [(0.016, 0.004), (0.010, 0.013), (-0.010, 0.017), (-0.022, 0.010), (-0.024, -0.010), (-0.016, -0.034), (0.010, -0.036)]
    bordo = casco_bordo(base, basso, passi(-math.pi, math.pi, 56), sez, gomma, "#232226")

    imb, conchiglie, nastri = [], [], []
    for s in (-1, 1):
        # Imbottitura contro la guancia, guscio blu fuori, supporto nero.
        imb.append(mappa("i", tela, passi(-math.pi, math.pi, 22), passi(0, 1, 8), ovoide((s * 0.345, -0.075, -0.05), (0.068, 0.190, 0.150), (0.55, 0.85), goccia=0.28), "#22283a"))
        conchiglie.append(mappa("c", plastica, passi(-math.pi, math.pi, 24), passi(0, 1, 8), ovoide((s * 0.400, -0.055, -0.075), (0.046, 0.190, 0.142), (0.6, 0.85), goccia=0.32), lambda k, c, u, v: "#2a5fb0"))
        for k in range(3):  # feritoie per l'udito
            imb.append(mappa("s", tela, passi(-math.pi, math.pi, 8), passi(0, 1, 4), ovoide((s * 0.441, 0.005 - 0.055 * k, -0.085), (0.010, 0.013, 0.062 - 0.008 * k), (0.6, 0.8)), "#1c1b20"))
        nastri.append(tube([P(s * 0.425, -0.14, -0.03), P(s * 0.395, -0.235, 0.005), P(s * 0.315, -0.330, 0.07), P(s * 0.205, -0.425, 0.15), P(s * 0.10, -0.485, 0.205), P(0, -0.503, 0.225)], 0.017, n=20, sides=8, flat=0.36, normal=P(s * 0.75, -0.65, 0.1)))
    # Mentoniera imbottita e fibbia a scatto.
    mento = tube([P(x, -0.503 + 0.35 * x * x * 4, 0.227 - 1.1 * x * x) for x in (-0.11, -0.06, 0, 0.06, 0.11)], lambda t: 0.028 * (0.75 + 0.25 * math.sin(math.pi * t)), n=14, sides=10, flat=0.42, normal=P(0, -1, 0.15))
    nastri.append(mento)
    cinture = paint(add("cinturino", merge(*nastri), gomma), "#242227")
    fib = bmesh.new()
    d = (P(0.315, -0.330, 0.07) - P(0.205, -0.425, 0.15)).normalized()
    n = P(0.75, -0.65, 0.1)
    n = (n - d * n.dot(d)).normalized()
    m = Matrix((d, n.cross(d), n)).transposed().to_4x4()
    m.translation = P(0.262, -0.379, 0.107) + n * 0.004
    for x, lx, ly, lz in ((-0.030, 0.040, 0.046, 0.022), (0.012, 0.026, 0.034, 0.028), (0.044, 0.026, 0.044, 0.020)):
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1)
        bmesh.ops.transform(b, matrix=m @ Matrix.Translation((x, 0, 0)) @ Matrix.Diagonal((lx, ly, lz, 1)), verts=b.verts)
        bmesh.ops.bevel(b, geom=b.edges[:], offset=0.004, segments=2, affect="EDGES")
        fib = merge(fib, b)
    # Rivetti ai lati.
    riv = [lathe([(0.013, -0.004), (0.013, 0.003), (0.009, 0.006), (0, 0.006)], (s * 0.417, 0.135, 0.03), (s, 0.05, 0.2), 12) for s in (-1, 1)]
    fibbia = paint(add("fibbia", merge(fib, *riv), plastica), "#323036")
    return [calotta, dentro, bordo, unisci("imbottitura", imb), unisci("paraorecchie", conchiglie), cinture, fibbia]


def hat_cappuccio_boia(skin):
    """Cappuccio di tela grezza: fori per occhi e bocca, cucitura al centro, mantellina sulle spalle."""
    tela = material("tela", 0.97)
    righe = [
        (-1.02, 0.360, -0.75, 0.700, -0.97, 0.440), (-0.86, 0.355, -0.645, 0.665, -0.84, 0.455), (-0.70, 0.330, -0.555, 0.575, -0.68, 0.435),
        (-0.585, 0.305, -0.500, 0.440, -0.56, 0.385), (-0.485, 0.340, -0.435, 0.352, -0.45, 0.355), (-0.36, 0.400, -0.32, 0.350, -0.31, 0.372),
        (-0.22, 0.430, -0.19, 0.390, -0.17, 0.420), (-0.09, 0.432, -0.06, 0.422, -0.03, 0.452), (0.05, 0.432, 0.08, 0.412, 0.11, 0.465),
        (0.19, 0.430, 0.22, 0.372, 0.25, 0.450), (0.33, 0.390, 0.36, 0.325, 0.38, 0.400), (0.45, 0.300, 0.47, 0.245, 0.48, 0.310), (0.545, 0.170, 0.55, 0.135, 0.55, 0.170), (0.585, 0, 0.585, 0, 0.585, 0),
    ]
    sopra = guscio(righe)

    def base(u, v):
        # Dietro le spalle la mantellina resta alta fin quasi alla schiena.
        p = sopra(u, v)
        c = math.cos(u)
        k = smoothstep(0.30, 0.12, v) * (max(0, -c) * abs(math.sin(u)) * 2) ** 1.5
        return p + Vector((0, 0.03 * k, 0.07 * k))

    occhi = poligono(liscia([(0.105, -0.040), (0.068, 0.025), (0.055, 0.105), (0.085, 0.180), (0.170, 0.205), (0.235, 0.165), (0.262, 0.080), (0.255, -0.010), (0.215, -0.055), (0.170, -0.055)]), 0, True)
    met = [(0.0, -0.060), (0.045, -0.085), (0.120, -0.135), (0.200, -0.160), (0.245, -0.200), (0.252, -0.280), (0.225, -0.365), (0.150, -0.450), (0.070, -0.500), (0.0, -0.518)]
    bocca = poligono(liscia(met + [(-x, y) for x, y in reversed(met[1:-1])]))
    fori = lambda c: max(occhi(c.x, c.y), bocca(c.x, c.y)) if c.z > 0.05 else -1

    def orlo(u, v):
        # bordo basso un po' irregolare
        return v - 0.010 * (noise.noise(Vector((math.sin(u) * 5, math.cos(u) * 5, 2))) + 0.15 * noise.noise(Vector((math.sin(u) * 11, math.cos(u) * 11, 5)))) - 0.012

    def campo(u, v):
        return min(-fori(app(base(u, v))), orlo(u, v) * 1.6)

    def pieghe(u, v, c, con_rotoli=True):
        x, y, z = c
        f = fori(c)
        libero = smoothstep(0.0, 0.07, -f)
        # Mantellina: rotoli morbidi attorno al collo, più bassi al centro, e onde larghe che scendono.
        s = y + (0.30 if z > 0 else 0.22) * (1 - min(1, abs(x) / 0.45)) ** 1.3 + 0.03 * noise.noise(c * 3)
        rotoli = 0.022 * math.sin((s + 0.47) * 30) * smoothstep(-0.90, -0.68, s) * smoothstep(-0.28, -0.42, s) if con_rotoli else 0
        onde = 0.014 * smoothstep(-0.55, -0.80, y) * math.sin(u * 6 + 1.2 * noise.noise(c * 2.0))
        su = 0.012 * noise.noise(c * 5.5) + 0.005 * noise.noise(c * 13)
        # Cucitura: cordolo al centro davanti e dietro, con i pizzichi.
        tira = 0.006 * math.exp(-((x / 0.09) ** 2)) * math.sin(y * 38 + 1) * libero
        cord = math.exp(-((x / 0.014) ** 2)) * (0.014 + 0.002 * math.sin(y * 45))
        vicino = 0.008 * (1 - smoothstep(0.012, 0.045, -f))
        return (rotoli + onde + su * (0.3 + 0.7 * libero) + tira + cord) * smoothstep(1.0, 0.93, v) + vicino

    def tinte(k, c, u, v):
        b = macchie(c, "#3b3633", "#4b443f", "#2e2a29", 8)
        trama = 0.92 + 0.22 * noise.noise(Vector((c.x * 45, c.y * 9, c.z * 45)))
        polv = smoothstep(0.30, 0.75, noise.noise(c * 8 + Vector((7, 1, 3)))) * smoothstep(-0.45, -0.95, c.y) * 0.45
        cuc = 1 - 0.35 * math.exp(-(((abs(c.x) - 0.022) / 0.008) ** 2))
        g = srgb("#7d6f63")
        return [(b[i] * (1 - polv) + g[i] * polv) * trama * cuc for i in range(3)]

    # Più colonne davanti, dove ci sono fori e cucitura; più righe tra collo e spalle.
    us = [math.copysign(math.pi * abs(t) ** 1.3, t) for t in passi(-1, 1, 64)]
    vs = passi(0, 0.42, 22) + passi(0.42, 1, 22)[1:]
    o = mappa("cappuccio", tela, us, vs, rilievo(base, pieghe), tinte, campo=campo, livelli=(0.016,), spessore=0.026, solo_orlo=True, orlo="#4a4440")
    dentro = mappa("fodera", tela, [math.copysign(math.pi * abs(t) ** 1.45, t) for t in passi(-1, 1, 46)], passi(0, 0.42, 9) + passi(0.42, 0.80, 13)[1:] + passi(0.80, 1, 3)[1:], rilievo(base, lambda u, v, c: pieghe(u, v, c, False) - 0.020 - 0.026 * smoothstep(0.42, 0.34, v) * smoothstep(0.02, 0.10, v)), "#1d1a1b", campo=campo)
    for p in dentro.data.polygons:
        p.flip()
    return [o, dentro]


def trattini(pos, punti, lungo, largo, su=0.002, lim=(0, 1)):
    """Impunture: rettangolini appoggiati alla stoffa. punti: (u, v, direzione nel piano uv)."""
    bm = bmesh.new()
    for u, v, du, dv in punti:
        p, n = pos(u, v), normale(pos, u, v, lim)
        d = (pos(u + du * 1e-2, v + dv * 1e-2) - p).normalized()
        b = n.cross(d)
        p = p + n * su
        bm.faces.new([bm.verts.new(p + d * a * lungo / 2 + b * c * largo / 2) for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    return bm


def hat_cappello_logoro(skin):
    """Berretto da baseball di jeans consumato: sei spicchi con impunture, bottone, visiera curva sfilacciata."""
    jeans, filo, scuro = material("jeans", 0.95), material("filo", 0.8), material("fodera", 0.95)
    rnd = random.Random(7)
    sopra = guscio([(0.335, 0.425, 0.185, 0.358, 0.13, 0.460), (0.43, 0.420, 0.30, 0.352, 0.26, 0.462), (0.53, 0.375, 0.425, 0.324, 0.40, 0.432), (0.610, 0.275, 0.540, 0.250, 0.53, 0.325), (0.652, 0.135, 0.625, 0.135, 0.622, 0.175), (0.664, 0, 0.664, 0, 0.664, 0)])
    spicchi = [i * math.pi / 3 for i in range(-3, 4)]
    dist = lambda u: min(abs(u - a) for a in spicchi)
    largo = lambda v: 0.36 * math.cos(min(1, v) * math.pi / 2) ** 0.8 + 0.004

    def stoffa(u, v, c):
        d = dist(u) * largo(v)
        cima = smoothstep(1.0, 0.90, v)
        cuc = -0.007 * math.exp(-((d / 0.009) ** 2)) * cima
        gonfio = 0.012 * smoothstep(0, 0.10, d) * cima * smoothstep(0, 0.15, v)
        # Stoffa molle: ammaccature larghe e qualche piega dal bordo in su.
        molle = 0.018 * noise.noise(c * 4.0 + Vector((3, 0, 1))) + 0.009 * noise.noise(c * 9)
        pieghe = 0.009 * (1 - abs(noise.noise(Vector((u * 2.2 + v * 3, v * 7 - u, 4)))) * 5) * smoothstep(0.03, 0.2, v) * smoothstep(0.85, 0.5, v) * smoothstep(0.02, 0.08, d)
        return cuc + gonfio + (molle + pieghe) * smoothstep(0, 0.12, v) * cima

    def lavato(k, c, u, v, extra=0.0):
        b = macchie(c, "#545c6d", "#747d8d", "#3d4453", 9.0, 2)
        t = 1 + 0.13 * noise.noise(Vector((c.x * 50 + c.y * 50, c.y * 12, c.z * 40)))
        # Le cuciture sono più chiare, il bordo più sporco.
        d = dist(u) * largo(v)
        ch = 0.35 * math.exp(-(((d - 0.012) / 0.010) ** 2)) + extra
        g = srgb("#8f96a2")
        return [(b[i] * (1 - ch) + g[i] * ch) * t for i in range(3)]

    base = rilievo(sopra, stoffa)
    us = []
    for a, b in zip(spicchi, spicchi[1:]):  # colonne fitte vicino alle cuciture
        us += [a + (b - a) * t for t in (0, 0.030, 0.075, 0.16, 0.28, 0.42, 0.58, 0.72, 0.84, 0.925, 0.970)]
    us.append(math.pi)
    calotta = mappa("calotta", jeans, us, passi(0, 1, 22), base, lavato, spessore=0.014, solo_orlo=True, orlo="#4a556b")
    fodera = mappa("fodera", scuro, passi(-math.pi, math.pi, 36), passi(0, 0.94, 7), rilievo(sopra, lambda u, v, c: -0.018), "#2c3240")
    for p in fodera.data.polygons:
        p.flip()

    # Visiera: attaccata al bordo davanti, ad arco, con morsi e sfilacciature sul filo.
    A = math.radians(66)
    morsi = [(-0.80, 0.09, 0.13), (-0.50, 0.12, 0.11), (0.56, 0.13, 0.14), (0.82, 0.08, 0.16), (-0.12, 0.09, 0.05), (0.2, 0.06, 0.04)]

    def visiera(u, v):
        a = u * A
        p, q = sopra(a, 0.0), sopra(a, 0.03)
        c = app(p)
        lungo = 0.262 * max(0, 1 - abs(u) ** 2.6) ** 0.62 + 0.012
        t = v * lungo
        # Scende in avanti e si piega ai lati.
        out = Vector((math.sin(a) * 0.35, 0, 1)).normalized()
        x = c.x + out.x * t * 0.9
        z = c.z + out.z * t - 0.006
        y = c.y + 0.012 - 0.20 * t - 0.55 * t * t - 0.05 * v * abs(u) ** 2 * (1 - abs(u) ** 6)
        return P(x, y + 0.004 * noise.noise(Vector((x * 9, z * 9, 0))), z)

    def filo_visiera(u, v):
        d = 1 - v - 0.012 - 0.02 * abs(noise.noise(Vector((u * 14, 3, 1))))
        for m, w, h in morsi:
            d -= h * math.exp(-(((u - m) / w * 1.6) ** 4)) * (0.75 + 0.5 * noise.noise(Vector((u * 40, 1, 2))))
        return d

    def tela_visiera(k, c, u, v):
        b = lavato(k, c, 0.5, 0.2, 0.0)
        w = smoothstep(0.10, 0.0, filo_visiera(u, v)) * 0.65  # filo sbiancato
        riga = 0.30 * math.exp(-(((filo_visiera(u, v) - 0.17) / 0.02) ** 2))
        g = srgb("#c3c6cc")
        return [b[i] * (1 - w) * (1 - riga) + g[i] * w for i in range(3)]

    vis = mappa("visiera", jeans, passi(-1, 1, 44), passi(0, 1, 9), visiera, tela_visiera, campo=filo_visiera, livelli=(0.10,), spessore=0.017, interno="#4d4654", orlo="#aeb3bd", verso=-1)

    # Impunture: due file per cucitura, il giro basso e la visiera.
    pt = []
    for a in spicchi[:-1]:
        for s in (-1, 1):
            for i in range(13):
                v = 0.05 + 0.068 * i
                pt.append((a + s * 0.021 / largo(v), v, 0, 1))
    for i in range(56):
        pt.append((-math.pi + TAU * i / 56, 0.075, 1, 0))
    cuciture = [trattini(base, pt, 0.021, 0.0052)]
    # Strappi: bordo liso chiaro, buco scuro, fili chiari tesi di traverso e filacce attorno.
    lisi, buchi, strappi = [], [], []

    def strappo(pos, u, v, rx, ry, giro, lim, verso=1, fili=5):
        q, c = normale(pos, u, v, lim, verso), pos(u, v)
        e = pos(u + 1e-3, v) - pos(u - 1e-3, v)
        x = (e - q * e.dot(q)).normalized()
        y = q.cross(x)
        x, y = x * math.cos(giro) + y * math.sin(giro), y * math.cos(giro) - x * math.sin(giro)
        su = lambda a, b, h: posa(pos, c + x * a + y * b, u, v, lim, verso, h)
        for k, h, dove in ((1.0, 0.0022, lisi), (0.62, 0.0036, buchi)):
            b = bmesh.new()
            vs = []
            for i in range(16):
                a = TAU * i / 16
                m = k * rnd.uniform(0.78, 1.18)
                vs.append(b.verts.new(su(math.cos(a) * rx * m, math.sin(a) * ry * m, h)))
            o = b.verts.new(su(0, 0, h))
            for i in range(16):
                b.faces.new([vs[i - 1], vs[i], o])
            dove.append(b)
        b = bmesh.new()
        def filo_(a0, b0, a1, b1, w, h):
            d = Vector((a1 - a0, b1 - b0)).normalized() * w
            b.faces.new([b.verts.new(su(a0 - d.y, b0 + d.x, h)), b.verts.new(su(a0 + d.y, b0 - d.x, h)), b.verts.new(su(a1 + d.y, b1 - d.x, h)), b.verts.new(su(a1 - d.y, b1 + d.x, h))])
        for i in range(fili):  # trama rimasta attaccata
            t = (i + 0.5) / fili * 2 - 1
            k = math.sqrt(1 - t * t) * 0.72
            filo_(-rx * k, t * ry * 0.62 + rnd.uniform(-1, 1) * ry * 0.08, rx * k, t * ry * 0.62 + rnd.uniform(-1, 1) * ry * 0.12, 0.0022, 0.0052)
        for i in range(18):
            a = rnd.uniform(0, TAU)
            k, l = rnd.uniform(0.8, 1.05), rnd.uniform(1.15, 1.5)
            j = a + rnd.uniform(-0.35, 0.35)
            filo_(math.cos(a) * rx * k, math.sin(a) * ry * k, math.cos(j) * rx * l, math.sin(j) * ry * l, 0.0016, 0.0050)
        strappi.append(b)

    for u, v, rx, ry, g in ((0.42, 0.42, 0.020, 0.042, 0.5), (-0.035, 0.62, 0.011, 0.045, 0.1), (-1.02, 0.42, 0.013, 0.060, 0.0), (1.06, 0.58, 0.028, 0.017, 0.4), (2.35, 0.40, 0.020, 0.036, -0.5), (-2.05, 0.55, 0.030, 0.018, 0.3)):
        strappo(base, u, v, rx, ry, g, (0, 1))
    for u, v, rx, ry, g in ((-0.52, 0.72, 0.040, 0.013, -0.25), (0.56, 0.70, 0.044, 0.014, 0.25), (-0.16, 0.80, 0.028, 0.009, 0.0), (0.80, 0.62, 0.026, 0.010, 0.5)):
        strappo(visiera, u, v, rx, ry, g, (0, 1), -1, 3)
    b = bmesh.new()
    for i in range(150):
        u = rnd.uniform(-0.93, 0.93)
        lo, hi = 0.4, 1.0
        for _ in range(14):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if filo_visiera(u, m) > 0 else (lo, m)
        dens = max(math.exp(-(((u - m) / w) ** 2)) for m, w, h in morsi)
        if rnd.random() > 0.25 + dens:
            continue
        p, t = visiera(u, lo), (visiera(u, lo) - visiera(u, lo - 0.05)).normalized()
        w = (visiera(u + 0.01, lo) - visiera(u - 0.01, lo)).normalized()
        l = rnd.uniform(0.008, 0.022) * (0.5 + dens)
        d = (t + w * rnd.uniform(-0.8, 0.8) + Vector((0, 0, rnd.uniform(-0.6, 0.3)))).normalized()
        p = p - t * 0.004 - Vector((0, 0, rnd.uniform(0.0, 0.014)))
        b.faces.new([b.verts.new(p + w * 0.003), b.verts.new(p - w * 0.003), b.verts.new(p + d * l)])
    strappi.append(b)
    chiari = paint(add("filacce", merge(*strappi), filo, smooth=False), lambda c, n: [k * (0.8 + 0.35 * noise.noise(c * 90)) for k in srgb("#d3d3d4")])
    liso = paint(add("liso", merge(*lisi), filo), lambda c, n: [k * (0.8 + 0.4 * noise.noise(c * 70)) for k in srgb("#9da2ab")])
    punti = paint(add("impunture", merge(*cuciture), filo), "#a9b0bb")
    fori = paint(add("strappi", merge(*buchi), scuro), "#23262e")
    # Bottone in cima e occhielli di aerazione.
    cima = base(0, 1)
    pezzi = [lathe([(0.034, -0.012), (0.036, 0.002), (0.030, 0.012), (0.016, 0.018), (0, 0.020)], app(cima), (0, 1, 0), 18)]
    bott = paint(add("bottone", merge(*pezzi), jeans), "#5d6a82")
    occ = []
    for i in range(6):
        u, v = -math.pi + math.pi / 6 + i * math.pi / 3, 0.70
        occ.append(lathe([(0.013, -0.003), (0.014, 0.003), (0.010, 0.0045), (0.006, 0.002), (0, 0.0015)], app(base(u, v)), app(normale(base, u, v, (0, 1))), 12))
    occhielli = paint(add("occhielli", merge(*occ), filo), "#454f63")
    return [calotta, fodera, vis, unisci("filo", [punti, chiari, liso]), unisci("buchi", [fori, occhielli]), bott]


def posa(pos, w, u, v, lim, verso=1, h=0.0):
    """Punto w riportato sulla superficie e alzato di h."""
    p, u, v = piano_vicino(pos, w, u, v, True)
    return p + normale(pos, u, v, lim, verso) * h


def piano_vicino(pos, w, u, v, tutto=False):
    """Riporta un punto sulla superficie (qualche passo di Newton su u e v)."""
    for _ in range(4):
        p = pos(u, v)
        a, b = (pos(u + 1e-3, v) - p) / 1e-3, (pos(u, v + 1e-3) - p) / 1e-3
        d = w - p
        aa, ab, bb = a.dot(a), a.dot(b), b.dot(b)
        det = aa * bb - ab * ab
        if abs(det) < 1e-9:
            break
        u += (d.dot(a) * bb - d.dot(b) * ab) / det
        v = min(0.97, max(0, v + (d.dot(b) * aa - d.dot(a) * ab) / det))
    return (pos(u, v), u, v) if tutto else pos(u, v)


def hat_cappello_magico(skin):
    """Cappello parlante: cono di cuoio afflosciato con sopracciglia, occhi e bocca di pieghe, tesa larga ondulata."""
    cuoio, sotto_m, filo = material("cuoio", 0.72), material("fodera", 0.9), material("filo", 0.8)
    px = lambda x, y: ((x - 512) / 406.5, 0.476 - (y - 238) / 406.5)
    # Asse del cono in pixel del disegno: (x, y, raggio), poi quanto è profondo e quanto pende in z.
    asse = [(511, 318, 138, 1.28, 0.0), (509, 284, 128, 1.28, 0.0), (508, 245, 116, 1.25, 0), (507, 205, 104, 1.18, 0), (508, 165, 92, 1.10, 0), (512, 128, 78, 1.02, -0.01), (524, 95, 62, 0.98, -0.02), (548, 66, 44, 0.95, -0.03), (586, 60, 34, 0.95, -0.02), (622, 74, 24, 1.0, 0.0), (654, 88, 17, 1, 0.02), (680, 106, 9.5, 1, 0.03), (698, 128, 1.0, 1, 0.03)]
    t = [[*px(x, y), r / 406.5, r / 406.5 * k, z + CZ] for x, y, r, k, z in asse]
    n = len(t) - 1

    def cono(u, v):
        x, y, rx, rz, z = curva(t, min(n, max(0, v * n)))
        a = curva(t, min(n, max(0, v * n + 0.05)))
        b = curva(t, max(0, min(n, v * n - 0.05)))
        d = Vector((a[0] - b[0], a[1] - b[1])).normalized()
        s, c = math.sin(u), math.cos(u)
        return P(x + d.y * s * rx, y - d.x * s * rx, z + c * rz)

    ciglio = lambda X: 0.665 - 0.092 * math.exp(-((X / 0.080) ** 2)) - 0.30 * max(0, abs(X) - 0.14)
    labbro = lambda X: 0.458 - 0.8 * X * X - 0.02 * X
    piatto = lambda x, s: 1 / (1 + (x / s) ** 4)

    def viso(c):
        x, y, z = c
        fr = smoothstep(0.02, 0.12, z)
        # Sopracciglia: cresta a V che sporge sopra le cavità degli occhi.
        dy = y - ciglio(x)
        largo = smoothstep(0.27, 0.19, abs(x))
        cresta = 0.044 * (math.exp(-((dy / 0.042) ** 2)) if dy > 0 else math.exp(-((dy / 0.024) ** 2))) * largo
        occhio = math.exp(-(((abs(x) - 0.120) / 0.075) ** 4)) * math.exp(-(((dy + 0.072) / 0.042) ** 2))
        naso = 0.024 * math.exp(-((x / 0.05) ** 2)) * smoothstep(0.47, 0.52, y) * smoothstep(0.60, 0.54, y)
        guancia = 0.018 * math.exp(-(((abs(x) - 0.15) / 0.06) ** 2)) * math.exp(-(((y - 0.520) / 0.03) ** 2))
        # Bocca: labbro sopra che sporge, taglio scuro, angoli in giù.
        dl = y - labbro(x)
        w = smoothstep(0.255, 0.18, abs(x))
        taglio = math.exp(-(((dl + 0.012) / 0.016) ** 2)) * w
        bocca = (0.030 * math.exp(-(((dl - 0.030) / 0.026) ** 2)) + 0.020 * math.exp(-(((dl + 0.052) / 0.022) ** 2))) * w
        return (cresta + naso + guancia + bocca - 0.055 * occhio - 0.048 * taglio) * fr, max(occhio * 0.9, taglio) * fr, (cresta + bocca) * fr * 12

    def pieghe(u, v, c):
        z = c.z
        fr = smoothstep(0.02, 0.14, z)
        # Dietro e in alto: anelli di stoffa cadente e rughe.
        k = smoothstep(0.05, 0.2, v) * smoothstep(1.0, 0.8, v)
        giri = 0.015 * math.sin(v * 46 + 2.2 * math.sin(u + 0.6) + 2.5 * noise.noise(c * 3)) * k * (1 - fr * smoothstep(0.52, 0.42, v))
        gomito = -0.018 * math.exp(-(((v - 0.60) / 0.03) ** 2)) * smoothstep(-0.2, 0.9, math.sin(u)) - 0.014 * math.exp(-(((v - 0.735) / 0.02) ** 2)) * smoothstep(0, 0.8, math.sin(u))
        return viso(c)[0] + giri + gomito + (0.014 * noise.noise(c * 5) + 0.005 * noise.noise(c * 14)) * smoothstep(1.02, 0.85, v)

    def pelle(k, c, u, v):
        b = macchie(c, "#523928", "#694b35", "#3c291e", 7, 4)
        _, buio, luce = viso(app(cono(u, min(1, v))))
        g = (1 - 0.72 * buio) * (1 + 0.45 * min(1, luce)) * (1 + 0.10 * noise.noise(c * 30))
        return [q * g for q in b]

    us = passi(-math.pi, -1.45, 9) + passi(-1.45, 1.45, 38)[1:] + passi(1.45, math.pi, 9)[1:]
    vs = passi(0, 0.12, 3) + passi(0.12, 0.45, 20)[1:] + passi(0.45, 0.80, 15)[1:] + passi(0.80, 1, 6)[1:]
    # Spigoli lungo creste e taglio della bocca: le pieghe oblique restano pulite.
    def linea(f, h):
        def g(u, v):
            c = app(cono(u, v))
            return c.y - f(c.x) - h if c.z > 0.03 and abs(c.x) < 0.24 and v < 0.5 else 1.0
        return g
    corpo = mappa("cono", cuoio, us, vs, rilievo(cono, pieghe), pelle, spigoli=[linea(ciglio, 0), linea(ciglio, -0.040), linea(labbro, 0.004), linea(labbro, -0.030)])

    # Tesa: larga, storta e ondulata, con il filo mangiato.
    def tesa(u, v):
        s, c = math.sin(u), math.cos(u)
        a = app(cono(u, 0.035))
        R = 0.700 + 0.030 * math.sin(u * 3 + 0.7) + 0.022 * math.sin(u * 5 + 2)
        lx, lz = R * s, CZ + R * (0.80 if c > 0 else 0.92) * c
        k = v
        x, z = a.x + (lx - a.x) * k, a.z + (lz - a.z) * k
        lato = abs(s) ** 2
        # Cade ai lati, si alza un po' davanti; sinistra più bassa.
        y1 = 0.300 - 0.190 * lato - 0.035 * max(0, c) - 0.10 * max(0, -c) + 0.035 * s + 0.030 * math.sin(u * 4 + 1.0) + 0.018 * math.sin(u * 7)
        y = a.y - 0.015 + (y1 - a.y) * (0.35 * k + 0.65 * k * k) + 0.02 * math.sin(k * math.pi) * -1
        return P(x, y + 0.010 * noise.noise(Vector((x * 6, z * 6, 1))) * k, z)

    def filo_tesa(u, v):
        d = 1 - v - 0.012 - 0.015 * abs(noise.noise(Vector((math.sin(u) * 9, math.cos(u) * 9, 0))))
        for m, w, h in ((-0.42, 0.025, 0.09), (0.38, 0.03, 0.075), (-1.52, 0.05, 0.06), (1.30, 0.03, 0.10), (2.4, 0.05, 0.08), (-2.6, 0.04, 0.09)):
            d -= h * max(0, 1 - abs(u - m) / w)
        return d

    tesa_o = mappa("tesa", cuoio, passi(-math.pi, math.pi, 64), passi(0, 1, 7), tesa, lambda k, c, u, v: [q * (0.95 + 0.25 * v) for q in macchie(c, "#4f3828", "#66493a", "#3a281e", 7, 1)], campo=filo_tesa, spessore=0.020, interno="#47223f", orlo="#5d4230", verso=-1)

    # Nastro alla base con impuntura.
    giro = [cono(u, 0.10) for u in passi(-math.pi, math.pi, 48)[:-1]]
    righe = []
    for u in passi(-math.pi, math.pi, 48)[:-1]:
        fila = []
        for dv, l in ((0.030, 0.0), (0.036, 0.016), (0.066, 0.020), (0.096, 0.016), (0.102, 0.0)):
            vv = dv + 0.012 * math.sin(u * 2 + 1)
            fila.append(cono(u, vv) + normale(cono, u, vv, (0, 1)) * (l + max(0, pieghe(u, vv, app(cono(u, vv)))) * 0.6))
        righe.append(fila)
    nastro_o = paint(add("nastro", grid(righe, close_v=True), cuoio), lambda c, n: macchie(c, "#3d2a20", "#4f392b", "#2c1e18", 9))

    # Punti di sutura.
    st = rilievo(cono, pieghe)
    cuc = []
    def sutura(u0, v0, u1, v1, n, w):
        for i in range(n):
            f = i / max(1, n - 1)
            u, v = u0 + (u1 - u0) * f, v0 + (v1 - v0) * f
            p, q = st(u, v), normale(st, u, v, (0, 1))
            d = (st(u1, v1) - st(u0, v0)).normalized()
            l = q.cross(d).normalized()
            l = (l + d * (0.35 if i % 2 else -0.3)).normalized()
            cuc.append(tube([p - l * w - q * 0.004, p - l * w * 0.6 + q * 0.007, p + l * w * 0.6 + q * 0.007, p + l * w - q * 0.004], 0.0045, n=3, sides=4))
    sutura(-0.10, 0.665, 0.10, 0.585, 5, 0.020)
    sutura(-0.62, 0.245, -0.52, 0.215, 3, 0.022)
    sutura(0.62, 0.405, 0.50, 0.425, 3, 0.018)
    sutura(0.60, 0.285, 0.72, 0.27, 3, 0.014)
    sutura(2.6, 0.30, 2.8, 0.42, 5, 0.022)
    cuc_o = paint(add("suture", merge(*cuc), filo), "#a4805c")
    return [unisci("cappello", [corpo, tesa_o, nastro_o]), cuc_o]


def stella(r, punte=5, k=0.45, giro=0.0):
    return [((r if i % 2 == 0 else r * k) * math.sin(math.pi * i / punte + giro), (r if i % 2 == 0 else r * k) * math.cos(math.pi * i / punte + giro)) for i in range(2 * punte)]


def cerchio(x, y, r, n=14):
    return [(x + r * math.cos(TAU * i / n), y + r * math.sin(TAU * i / n)) for i in range(n)]


def hat_casco_birra(skin):
    """Casco porta-bibite: calotta blu lucida, due lattine nei supporti, cannucce trasparenti con rubinetto."""
    plastica, latta, metallo = material("plastica", 0.25), material("latta", 0.3), material("metallo", 0.3, 0.7)
    gomma = material("gomma", 0.7)
    base = guscio([(0.06, 0.47, 0.06, 0.366, 0.06, 0.452), (0.18, 0.468, 0.18, 0.366, 0.18, 0.468), (0.31, 0.440, 0.31, 0.350, 0.31, 0.452), (0.43, 0.375, 0.43, 0.305, 0.43, 0.392), (0.53, 0.270, 0.53, 0.225, 0.53, 0.290), (0.595, 0.140, 0.595, 0.118, 0.595, 0.150), (0.618, 0, 0.618, 0, 0.618, 0)])
    basso = lambda u: tab([(-0.4, 0.232), (0, 0.24), (0.5, 0.225), (1.0, 0.165), (1.6, 0.115), (2.4, 0.09), (math.pi, 0.08), (3.9, 0.09)], abs(u))
    calotta = mappa("calotta", plastica, passi(-math.pi, math.pi, 52), passi(0, 1, 13), base, "#2146c8", campo=lambda u, v: base(u, v).z - basso(u) + 0.012)
    dentro = mappa("interno", gomma, passi(-math.pi, math.pi, 28), passi(0, 0.95, 5), rilievo(base, lambda u, v, c: -0.022), "#1a2f86", campo=lambda u, v: base(u, v).z - basso(u) - 0.004)
    for p in dentro.data.polygons:
        p.flip()
    # Tesa: visierina davanti, bordino attorno.
    righe = []
    for u in passi(-math.pi, math.pi, 52)[:-1]:
        v = quota(base, u, basso(u))
        p, q = base(u, v), normale(base, u, v, (0, 1))
        q = Vector((q.x, q.y, 0)).normalized()
        w = 0.030 + 0.075 * max(0, math.cos(u)) ** 2.5
        giu = 0.25 * w
        su = Vector((0, 0, 1))
        righe.append([p + q * a + su * b for a, b in ((-0.004, 0.050), (0.010, 0.022), (w * 0.55, 0.004 - giu * 0.4), (w - 0.006, -giu), (w + 0.003, -giu - 0.008), (w - 0.005, -giu - 0.017), (w * 0.5, -0.014 - giu * 0.4), (-0.012, -0.010), (-0.026, 0.004))])
    tesa = paint(add("tesa", grid(righe, close_v=True), plastica), "#2146c8")

    # Lattine: la grafica è campita nella mesh (onda bianca, sfumature, bolle e stelle).
    R, X, Z, Y0, Y1 = 0.118, 0.492, -0.03, 0.170, 0.612
    corpi, coperchi, decori, ferri = [], [], [], []
    for s in (-1, 1):
        prof = [(0.012, R * 0.80), (0.030, R * 0.93), (0.052, R)]
        H = Y1 - Y0
        def lattina(u, v, s=s):
            y = v * H
            r = tab([(0, R * 0.74), (0.016, R * 0.84), (0.05, R), (0.10, R), (H - 0.075, R), (H - 0.045, R * 0.985), (H - 0.012, R * 0.84), (H, R * 0.83)], y)
            return P(s * X + math.sin(u) * r, Y0 + y, Z + math.cos(u) * r)
        onda1 = lambda u, v: v - 0.660 - 0.035 * math.sin(u * 1 + 2.4)
        onda2 = lambda u, v: v - 0.395 + 0.075 * math.sin(u * 1 + 0.9)
        def grafica(k, c, u, v):
            if k & 4 == 0 or k & 8:
                return "#c9ccd2"
            if k & 1 or not k & 2:
                a, b, d = srgb("#e01f3c"), srgb("#f0502a"), srgb("#f58a2e")
                f = 0.5 + 0.5 * math.sin(u * 1 + (2.6 if k & 1 else 5.2))
                g = 0.0 if k & 1 else smoothstep(0.35, 0.1, v) * 0.5
                return [(a[i] * (1 - f) + b[i] * f) * (1 - g) + d[i] * g for i in range(3)]
            return "#f3f3f5"
        corpi.append(mappa("l", latta, passi(-math.pi, math.pi, 24), [0, 0.036, 0.075, 0.115, 0.25, 0.42, 0.58, 0.74, 0.835, 0.90, 0.945, 0.975, 1], lattina, grafica, zone=[onda1, onda2, lambda u, v: v - 0.075, lambda u, v: v - 0.93]))
        coperchi.append(lathe([(R * 0.80, H - 0.004), (R * 0.86, H), (R * 0.86, H + 0.010), (R * 0.80, H + 0.012), (R * 0.77, H + 0.002), (R * 0.74, H - 0.004), (0, H - 0.004)], (s * X, Y0, Z), (0, 1, 0), 24))
        coperchi.append(lathe([(0, 0.010), (R * 0.60, 0.006), (R * 0.70, -0.002), (R * 0.78, 0.004)], (s * X, Y0, Z), (0, 1, 0), 24))
        def posto(x, y, lattina=lattina):
            u, v = x / R, y / H
            return lattina(u, v), normale(lattina, u, v, (0, 1))
        def anello(x, y, r):
            return [cerchio(x, y, r, 11), cerchio(x, y, r * 0.70, 11)]
        fig = []
        for g in (0.0, math.pi * R):  # davanti e dietro
            o = lambda x, y: (x + g, y)
            fig += [anello(g - 0.005, 0.300 + 0.02, 0.019), anello(g + 0.032, 0.345, 0.012), [cerchio(g - 0.030, 0.378, 0.010, 10)], anello(g + 0.012, 0.380, 0.010), [[(x + g + 0.074, y + 0.360) for x, y in stella(0.012)]]]
            fig += [anello(g - 0.052, 0.130, 0.018), anello(g - 0.014, 0.108, 0.010), [[(x + g + 0.075, y + 0.080) for x, y in stella(0.016)]], [[(x + g + 0.022, y + 0.075) for x, y in stella(0.015, 4, 0.28)]]]
        decori.append(applica(figura(fig), posto, 0.0016, fianchi=False))
        # Supporto: fascia attorno alla lattina, telaio di tondino che va al casco, piattino sotto.
        fascia = [(R + 0.003, -0.036), (R + 0.015, -0.033), (R + 0.018, 0.0), (R + 0.015, 0.033), (R + 0.003, 0.036)]
        ferri.append(lathe(fascia, (s * X, 0.375, Z), (0, 1, 0), 26))
        for z in (-0.075, 0.045):
            xi = X - R - 0.012
            ferri.append(tube([P(s * 0.14, 0.575, z), P(s * 0.17, 0.602, z), P(s * 0.29, 0.606, z), P(s * 0.312, 0.590, z), P(s * (xi - 0.022), 0.375, z), P(s * (xi - 0.008), 0.155, z), P(s * (xi + 0.010), 0.143, z), P(s * (X + 0.05), 0.146, z), P(s * (X + 0.075), 0.160, z)], 0.0125, n=20, sides=6))
        ferri.append(lathe([(0, -0.030), (R * 0.62, -0.030), (R * 0.70, -0.022), (R * 0.70, -0.010), (0, -0.006)], (s * X, Y0, Z), (0, 1, 0), 20))
        ferri.append(merge(*[tube([P(s * (X - R - 0.02), 0.375, z), P(s * (X - R + 0.02), 0.375, z)], 0.016, n=2, sides=8) for z in (-0.075, 0.045)]))
    lattine = unisci("lattine", corpi + [paint(add("d", merge(*decori), latta, smooth=False), "#fff6ee")])
    tappi = paint(add("coperchi", merge(*coperchi), metallo), "#c6c9cf")
    ferro = paint(add("supporti", merge(*ferri), plastica), "#1b3cb4")

    # Cannucce: tubo trasparente con la bibita dentro.
    fuori, bibita, giunti = [], [], []
    def cannuccia(pts, n):
        fuori.append(tube(pts, 0.0165, n=n, sides=7, caps=False))
        bibita.append(tube(pts, 0.0085, n=n, sides=4))
    ya = 0.618
    for s in (-1, 1):
        cannuccia([P(s * 0.485, 0.590, Z), P(s * 0.478, 0.660, Z), P(s * 0.425, 0.745, Z), P(s * 0.330, 0.770, Z), P(s * 0.215, 0.725, Z), P(s * 0.120, 0.680, Z), P(s * 0.075, 0.662, Z)], 18)
        giunti.append(tube([P(s * 0.100, 0.672, Z), P(s * 0.045, 0.648, Z)], 0.024, n=2, sides=12))
        giunti.append(tube([P(s * 0.060, 0.655, Z), P(0, 0.624, Z)], 0.020, n=2, sides=10))
    giunti.append(lathe([(0.030, -0.015), (0.030, 0.006), (0.024, 0.014), (0.022, 0.03), (0, 0.034)], (0, 0.612, Z), (0, 1, 0), 18))
    cannuccia([P(-0.372, 0.150, 0.02), P(-0.420, 0.040, 0.06), P(-0.452, -0.110, 0.13), P(-0.445, -0.250, 0.22), P(-0.400, -0.350, 0.31), P(-0.345, -0.395, 0.37)], 22)
    # Rubinetto: corpo, farfalla, beccuccio.
    a, b, d = Vector((-0.352, -0.390, 0.362)), Vector((-0.262, -0.440, 0.425)), None
    ax = (b - a).normalized()
    giunti.append(lathe([(0, -0.012), (0.022, -0.012), (0.026, -0.006), (0.026, 0.040), (0.020, 0.048), (0.020, 0.085), (0.016, 0.092), (0.015, 0.135), (0.009, 0.137), (0.009, 0.125), (0, 0.125)], tuple(a), tuple(ax), 14))
    m = a + ax * 0.030
    su = (Vector((0.15, 1, 0.1)) - ax * ax.dot(Vector((0.15, 1, 0.1)))).normalized()
    giunti.append(lathe([(0.013, 0.015), (0.013, 0.052), (0.034, 0.056), (0.036, 0.064), (0.030, 0.070), (0, 0.070)], tuple(m), tuple(su), 14, sx=1.0, sz=0.75))
    tubi = add("lenti", merge(*fuori), material("pvc", 0.1, 0, 0.38, "#dfe3f2"))
    paint(tubi, "#dfe3f2")
    liquido = paint(add("bibita", merge(*bibita), material("liquido", 0.3)), "#c98ad6")
    giunto = paint(add("rubinetto", merge(*giunti), plastica), "#5a63c9")
    return [unisci("casco", [calotta, tesa, ferro]), dentro, lattine, tappi, liquido, giunto, tubi]


def solido(bm, m, h0, h1):
    """Figura piana -> lastra tra le quote h0 e h1, messa a posto con la matrice m."""
    alto = [(f, [v.co.copy() for v in f.verts]) for f in bm.faces]
    bordi = [(e.verts[0].co.copy(), e.verts[1].co.copy()) for e in bm.edges if len(e.link_faces) == 1]
    out = bmesh.new()
    z = Vector((0, 0, 1))
    for f, co in alto:
        if (co[1] - co[0]).cross(co[2] - co[0]).z < 0:
            co.reverse()
        out.faces.new([out.verts.new(c + z * h1) for c in co])
        out.faces.new([out.verts.new(c + z * h0) for c in reversed(co)])
    for a, b in bordi:
        out.faces.new([out.verts.new(p) for p in (a + z * h0, b + z * h0, b + z * h1, a + z * h1)])
    bm.free()
    bmesh.ops.remove_doubles(out, verts=out.verts, dist=1e-5)
    bmesh.ops.transform(out, matrix=m, verts=out.verts)
    return out


def telaio(c, giro=0.0, avanti=(0, 0, 1)):
    """Piano locale (x, y) davanti a chi guarda, centrato in c e girato di `giro` gradi."""
    z = P(*avanti).normalized()
    x = Vector((1, 0, 0))
    x = (x - z * x.dot(z)).normalized()
    m = Matrix((x, z.cross(x), z)).transposed().to_4x4()
    m.translation = P(*c)
    return m @ Matrix.Rotation(math.radians(giro), 4, "Z")


def hat_cerchietto_67(skin):
    """Cerchietto mezzo blu e mezzo rosso con due molle, il 6 e il 7 di brillantini, stelline e fili di festa."""
    plastica, metallo, brilli, bordo_m = material("plastica", 0.3), material("metallo", 0.3, 0.8), material("brillantini", 0.35, 0.25), material("oro", 0.4, 0.4)
    rnd = random.Random(67)
    # Cerchio: segue il cranio da un orecchio all'altro, appena staccato, e si assottiglia in punta.
    z0, c0 = -0.055, Vector((0, 0, 0.13))
    c0 = P(0, 0.13, z0)
    N = 44
    ang = passi(-94, 94, N)
    rag = []
    for a in ang:
        d = P(math.sin(math.radians(a)), math.cos(math.radians(a)), 0)
        rag.append((skin.tree.ray_cast(c0 + d, -d)[0] - c0).length + 0.017)
    for _ in range(4):
        rag = [(rag[max(0, i - 1)] + 2 * rag[i] + rag[min(N, i + 1)]) / 4 for i in range(N + 1)]
    pts, su, fu, scala = [], [], [], []
    for a, r_ in zip(ang, rag):
        d = P(math.sin(math.radians(a)), math.cos(math.radians(a)), 0)
        pts.append(c0 + d * r_), su.append(P(0, 0, 1)), fu.append(d)
        scala.append(0.55 + 0.45 * smoothstep(94, 74, abs(a)))
    i0 = N // 2  # al centro il colore cambia di netto
    for p, k in ((pts, 0.0008), (su, 0), (fu, 0), (scala, 0)):
        q = p[i0]
        p[i0 : i0 + 1] = [q, q]
    pts[i0], pts[i0 + 1] = pts[i0] - Vector((0.0008, 0, 0)), pts[i0 + 1] + Vector((0.0008, 0, 0))
    sez = arrotondato(0.030, 0.0125, 0.9, 4)
    righe = [[p + s * a * k + f * b * k for a, b in sez] for p, s, f, k in zip(pts, su, fu, scala)]
    bm = cap(grid(righe, close_u=True), m=len(sez))
    out = [paint(add("cerchio", bm, plastica), lambda c, n: srgb("#1f55c4") if c.x < 0 else srgb("#d8231f"))]

    def numero(ch, c, giro, alto, tinte):
        """Lastra con bordo dorato e faccia di brillantini (tessere piane, ognuna col suo colore)."""
        m = telaio(c, giro)
        b = paint(add("bordo", solido(scritta(ch, alto, "arialbd.ttf", 0.075, 5), m, -0.024, 0.024), bordo_m, smooth=False), "#e3a25a")
        orlo = paint(add("filo", solido(scritta(ch, alto * 0.965, "arialbd.ttf", 0.052, 5), m, -0.0275, 0.0275), bordo_m, smooth=False), "#f3c27a")
        f = scritta(ch, alto * 0.90, "arialbd.ttf", 0.012, 5)
        passo = 0.019
        for asse in (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((1, 1, 0)).normalized()):
            for i in range(-12, 13):
                g = bmesh.ops.bisect_plane(f, geom=f.verts[:] + f.edges[:] + f.faces[:], plane_co=asse * (i * passo + rnd.uniform(-0.002, 0.002)), plane_no=asse, dist=0.0015)
        bmesh.ops.triangulate(f, faces=f.faces)
        g = bmesh.new()
        for fc in f.faces:
            if fc.calc_area() < 1e-7:
                continue
            co = [v.co.copy() for v in fc.verts]
            if (co[1] - co[0]).cross(co[2] - co[0]).z < 0:
                co.reverse()
            h = [0.0305 + rnd.uniform(-0.0012, 0.0012) for _ in co]
            g.faces.new([g.verts.new(q + Vector((0, 0, k))) for q, k in zip(co, h)])
            g.faces.new([g.verts.new(q - Vector((0, 0, k))) for q, k in zip(reversed(co), h)])
        f.free()
        bmesh.ops.transform(g, matrix=m, verts=g.verts)
        g = paint(add("brilli", g, brilli, smooth=False), "#ffffff")
        cols = g.data.color_attributes["Color"].data
        for p in g.data.polygons:
            t = tinta(rnd.choice(tinte))
            for v in p.vertices:
                cols[v].color = (*t, 1)
        return [b, orlo], g

    b6, g6 = numero("6", (-0.318, 0.752, z0), 9, 0.262, ["#c41f33", "#d92f42", "#a81528", "#e2566a", "#b81a2e", "#f2a3ae", "#cf2238"])
    b7, g7 = numero("7", (0.352, 0.764, z0), -20, 0.262, ["#2583bd", "#3a9bd2", "#1a6ca6", "#6cbbe4", "#2076b2", "#c3e6f7", "#2f90c8"])
    out += [unisci("bordi", b6 + b7), unisci("brillantini", [g6, g7])]

    molle, base_, fili, stelle = [], [], [], []
    for s, a, b in ((-1, (-0.178, 0.452), (-0.258, 0.612)), (1, (0.178, 0.452), (0.250, 0.612))):
        A, B = P(a[0], a[1], z0), P(b[0], b[1], z0)
        d = (B - A).normalized()
        x = P(0, 0, 1)
        y = d.cross(x)
        L, giri = (B - A).length, 6
        molle.append(tube([A + d * L * t + (x * math.cos(TAU * giri * t) + y * math.sin(TAU * giri * t)) * 0.033 for t in passi(0, 1, giri * 8)], 0.0068, n=giri * 9, sides=5))
        q = app(A)
        base_.append(lathe([(0.040, -0.030), (0.040, 0.004), (0.034, 0.010), (0, 0.010)], tuple(q), (d.x, d.z, 0), 16))
        q = app(B)
        base_.append(lathe([(0.018, -0.006), (0.036, -0.002), (0.036, 0.008), (0.016, 0.022), (0, 0.030)], tuple(q), (d.x, d.z, 0), 14))
        # Fili di festa: nastrini che si aprono dal piede del numero.
        tinte_ = ["#c3203a", "#7a3fa0", "#e9e4ea", "#1f8f6a", "#2b4fb8", "#e27a8c", "#d8d8de"]
        for i in range(9):
            t = math.radians((-172 if s < 0 else -8) + (rnd.uniform(-26, 30)) + (0 if i % 3 else (175 if s < 0 else -175)))
            l = rnd.uniform(0.060, 0.115)
            zz = rnd.uniform(-0.05, 0.05)
            v = P(math.cos(t), math.sin(t), zz * 9).normalized()
            o = B + d * 0.012
            curva_ = P(0, rnd.uniform(-0.02, 0.012), 0)
            f = tube([o, o + v * l * 0.5 + curva_ * -0.6, o + v * l + curva_], 0.0075, n=5, sides=4, flat=0.3, normal=P(0, 0.3, 1))
            fili.append(paint(add("f", f, brilli, smooth=False), tinte_[i % 7]))
    stelle.append(paint(add("s", solido(figura([[stella(0.036, 5, 0.5, 0.2)]]), telaio((-0.392, 0.622, z0 + 0.045), 8), -0.007, 0.007), brilli, smooth=False), "#a8142a"))
    stelle.append(paint(add("s", solido(figura([[stella(0.036, 5, 0.5, 0)]]), telaio((0.205, 0.715, z0 + 0.03), 6), -0.007, 0.007), brilli, smooth=False), "#f2cf4a"))
    stelle.append(paint(add("s", solido(figura([[stella(0.046, 5, 0.5, 0)]]), telaio((0.205, 0.715, z0 + 0.03), 6), -0.004, 0.004), brilli, smooth=False), "#e58a78"))
    molle.append(tube([P(0.207, 0.690, z0 + 0.03), P(0.228, 0.630, z0 + 0.01), P(0.245, 0.605, z0)], 0.0045, n=4, sides=5))
    out.append(paint(add("molle", merge(*molle), metallo), "#8d9097"))
    out.append(paint(add("piedini", merge(*base_), plastica), "#6b2f7c"))
    out.append(unisci("festa", fili + stelle))
    return out


def solco(p, h=0.012, w=0.006):
    """Fessura morbida lungo il bordo di un pannello (p = distanza dal bordo)."""
    return -h * math.exp(-((p / w) ** 2))


def hat_elmo_cell(skin):
    """Elmo di Cell: calotta scura, corazza verde a V, due creste cave, blocchi alle orecchie, mentoniera e guance viola."""
    lucido, opaco = material("corazza", 0.42), material("lucido", 0.2)
    pelle = pelle_liscia(skin)
    verde, verde_c, nero, viola, oliva = "#2f6a34", "#3b7a3c", "#10271f", "#55308a", "#66793c"
    cupola = guscio([(0.10, 0.43, 0.10, 0.345, 0.10, 0.44), (0.28, 0.435, 0.28, 0.345, 0.28, 0.450), (0.40, 0.375, 0.40, 0.300, 0.40, 0.400), (0.49, 0.262, 0.49, 0.215, 0.49, 0.290), (0.540, 0.13, 0.540, 0.110, 0.540, 0.150), (0.555, 0, 0.555, 0, 0.555, 0)])
    out = [mappa("calotta", opaco, passi(-math.pi, math.pi, 44), passi(0, 1, 9), cupola, nero)]

    # Corazza: fascia spessa attorno alla testa, a V sulla fronte, che si allarga ai lati.
    fascia = guscio([(0.00, 0.500, 0.00, 0.468, 0.00, 0.500), (0.10, 0.500, 0.10, 0.462, 0.10, 0.508), (0.20, 0.490, 0.20, 0.440, 0.20, 0.505), (0.30, 0.462, 0.30, 0.412, 0.30, 0.485), (0.40, 0.408, 0.40, 0.365, 0.40, 0.440), (0.50, 0.320, 0.50, 0.295, 0.50, 0.360)], polo=False)
    g = lambda *t: [(math.radians(a), y) for a, y in t]
    sopra = g((0, 0.262), (7, 0.296), (16, 0.345), (27, 0.395), (45, 0.455), (90, 0.450), (130, 0.385), (180, 0.350))
    sotto = g((0, 0.128), (9, 0.158), (20, 0.196), (32, 0.208), (45, 0.182), (60, 0.118), (76, 0.058), (95, 0.040), (180, 0.030))
    B = lambda F, S=fascia: (lambda u, v: F(app(S(u, v)), u))
    def orlo(u, v):
        y = fascia(u, v).z
        return min(tab(sopra, abs(u)) - y, y - tab(sotto, abs(u))) * 0.92
    piastra = poligono([(0.092, 0.262), (0.182, 0.300), (0.225, 0.225), (0.112, 0.213)], 0.012, True)
    taglio1 = lambda c: abs(c.x) - (0.214 + 0.12 * (0.30 - c.y)) if c.z > 0 else 9
    taglio2 = lambda c, u: (abs(u) - 1.06 - 0.5 * (c.y - 0.12)) * 0.44
    retro = poligono([(0.06, 0.10), (0.06, 0.25), (0.17, 0.27), (0.20, 0.12)], 0.012, True)
    pan = lambda c: piastra(c.x, c.y) if c.z > 0 else retro(c.x, c.y)

    def forma(u, v, c):
        p = pan(c)
        d = -0.050 + bombato(orlo(u, v), 0.050, 0.045)
        d += solco(p, 0.013, 0.007) - 0.004 * smoothstep(0, 0.01, p)
        d += solco(c.x, 0.020, 0.008) * (1 if c.z > 0 else 0) + solco(taglio1(c), 0.010, 0.006) + solco(taglio2(c, u), 0.010, 0.006) * smoothstep(0.30, 0.22, c.y)
        # Sopracciglio: la parte bassa sporge a visiera.
        return d + 0.018 * smoothstep(0.30, 0.15, c.y) * smoothstep(1.9, 1.0, abs(u))

    def tinte(k, c, u, v):
        if k & 1:
            return nero
        a, b = tinta(verde), tinta(verde_c)
        t = smoothstep(0.02, 0.35, c.y)
        q = [a[i] + (b[i] - a[i]) * t for i in range(3)]
        s = min(abs(c.x) if c.z > 0 else 9, abs(taglio1(c)), abs(taglio2(c, u)) if c.y < 0.26 else 9)
        k2 = 1 - 0.6 * math.exp(-((s / 0.006) ** 2))
        return [x * k2 for x in q]

    us = sorted([0.0] + [x * y for x in passi(0.055, math.pi, 34) for y in (-1, 1)])
    out.append(mappa("corazza", lucido, us, passi(0.02, 0.98, 9), rilievo(fascia, forma, (0, 1)), tinte, campo=orlo, livelli=(0.006, 0.022, 0.045), zone=[B(lambda c, u: pan(c))], spigoli=[B(lambda c, u: pan(c) + 0.011), B(lambda c, u: pan(c) - 0.011), B(lambda c, u: taglio1(c)), B(lambda c, u: taglio1(c) - 0.012), B(lambda c, u: taglio1(c) + 0.012)], spessore=0.075, solo_orlo=True, orlo="#1d3a22"))

    # Creste: lame cave verso l'interno, larghe alla base e appuntite.
    prof = [(0.23, 0.330, 0.075, -0.02, 0.210), (0.38, 0.318, 0.112, -0.02, 0.255), (0.50, 0.300, 0.128, -0.03, 0.245), (0.62, 0.320, 0.110, -0.05, 0.205), (0.74, 0.344, 0.088, -0.07, 0.160), (0.86, 0.363, 0.060, -0.09, 0.112), (0.945, 0.375, 0.034, -0.105, 0.066), (0.990, 0.380, 0.014, -0.112, 0.028), (1.000, 0.381, 0.0, -0.114, 0.0)]
    n = len(prof) - 1
    cresta = []
    for s in (-1, 1):
        def corno(u, v, s=s):
            y, cx, wx, cz, wz = curva(prof, min(n, max(0, v * n)))
            a, b = math.sin(u), math.cos(u)
            return P(s * (cx + wx * math.copysign(abs(a) ** 0.9, a)), y, cz + wz * math.copysign(abs(b) ** 0.9, b))
        def cavo(u, v):
            # u: 0 davanti, +90 fuori, -90 verso il centro
            y, cx, wx, cz, wz = curva(prof, min(n, max(0, v * n)))
            m = math.degrees(u)
            w = 0.6 * (wx + wz) * math.pi / 180
            return min((m + 152) * w, (-24 - m) * w, (y - 0.36) * 0.8, (0.955 - y) * 0.5)
        lati = [poligono([(0.05, 0.545), (0.085, 0.63), (0.055, 0.76), (0.005, 0.86), (-0.045, 0.77), (-0.08, 0.64), (-0.035, 0.545)], 0.010), poligono([(0.07, 0.30), (0.10, 0.385), (0.06, 0.475), (-0.05, 0.475), (-0.09, 0.385), (-0.05, 0.30)], 0.010)]
        esa = poligono([(0.362, 0.540), (0.300, 0.455), (0.294, 0.365), (0.330, 0.305), (0.368, 0.365), (0.378, 0.455)], 0.008)
        def q(u, v):
            y, cx, wx, cz, wz = curva(prof, min(n, max(0, v * n)))
            a, b = math.sin(u), math.cos(u)
            fuori = [f(wz * b, y) if a > 0.2 else -0.2 for f in lati]
            davanti = esa(cx + wx * math.copysign(abs(a) ** 0.9, a), y) if b > 0.25 else -0.2
            return max(fuori[0], davanti), fuori[1]
        def sbalzo(u, v, c, cavo=cavo, q=q):
            a, b = q(u, v)
            k = cavo(u, v)
            wx = curva(prof, min(n, max(0, v * n)))[2]
            return solco(a, 0.010, 0.007) + solco(b, 0.010, 0.007) - min(0.060, 0.75 * wx) * smoothstep(-0.004, 0.030, k)
        def tc(k, c, u, v):
            if k & 1:
                return "#16332a"
            if k & 2:
                return nero
            if k & 4:
                return viola
            return verde_c
        cresta.append(mappa("c", lucido, passi(-math.pi, math.pi, 26), [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.58, 0.66, 0.74, 0.81, 0.88, 0.94, 0.975, 1], rilievo(corno, sbalzo, (0, 1), s), tc, zone=[cavo, lambda u, v, q=q: q(u, v)[0], lambda u, v, q=q: q(u, v)[1]], spigoli=[lambda u, v, cavo=cavo: cavo(u, v) - 0.028], verso=s))
    out.append(unisci("creste", cresta))

    # Mentoniera (oliva) e guance (viola): aderenti al viso, disegnate su (angolo * 0,3, altezza).
    fasc = poligono([(0.42, 0.20), (0.42, -0.10), (0.405, -0.22), (0.345, -0.335), (0.245, -0.425), (0.12, -0.472), (-0.01, -0.485), (-0.01, -0.395), (0.050, -0.392), (0.085, -0.412), (0.140, -0.408), (0.235, -0.335), (0.300, -0.22), (0.318, -0.10), (0.318, 0.20)], 0.008, True)
    guan = poligono([(0.330, 0.20), (0.330, -0.10), (0.312, -0.22), (0.247, -0.335), (0.185, -0.375), (0.170, -0.350), (0.212, -0.265), (0.238, -0.150), (0.222, -0.055), (0.262, -0.010), (0.280, 0.20)], 0.006, True)
    A = [math.radians(a) for a in passi(-86, 86, 56)]
    Y = passi(-0.50, 0.20, 20)
    out.append(mappa("mentoniera", lucido, A, Y, lambda a, y: pelle(a, y, -0.004 + bombato(fasc(a * 0.3, y), 0.034 + 0.020 * smoothstep(0.12, 0.03, abs(a * 0.3)), 0.020)), oliva, campo=lambda a, y: fasc(a * 0.3, y), livelli=(0.004, 0.016), lim=None))
    out.append(mappa("guance", lucido, A[2:-2], Y[2:], lambda a, y: pelle(a, y, -0.004 + bombato(guan(a * 0.3, y), 0.018, 0.012)), viola, campo=lambda a, y: guan(a * 0.3, y), livelli=(0.008,), lim=None))

    # Blocchi sulle orecchie, con il pannello rialzato.
    bl = []
    for s in (-1, 1):
        bl.append(mappa("b", lucido, passi(-math.pi, math.pi, 20), passi(0, 1, 8), ovoide((s * 0.365, -0.055, -0.105), (0.068, 0.175, 0.125), (0.45, 0.45), goccia=0.12), oliva))
        bl.append(mappa("b", lucido, passi(-math.pi, math.pi, 20), passi(0, 1, 6), ovoide((s * 0.420, -0.050, -0.105), (0.030, 0.135, 0.090), (0.45, 0.45), goccia=0.12), "#566a34"))
    out.append(unisci("orecchie", bl))
    return out


def hat_elmo_freezer(skin):
    """Elmo di Freezer: calotta viola di vetro con la gemma tonda, corazza bianca, corna ad anelli, tempie a coste viola."""
    bianco_m, vetro, corno_m, gomma = material("smalto", 0.25), material("vetro_viola", 0.12), material("corno", 0.45), material("gomma", 0.6)
    pelle = pelle_liscia(skin)
    bianco = "#ece9ef"
    cupola = guscio([(0.12, 0.45, 0.12, 0.35, 0.12, 0.45), (0.34, 0.450, 0.34, 0.350, 0.34, 0.460), (0.49, 0.405, 0.49, 0.312, 0.49, 0.415), (0.60, 0.300, 0.60, 0.235, 0.60, 0.315), (0.668, 0.155, 0.668, 0.125, 0.668, 0.170), (0.690, 0, 0.690, 0, 0.690, 0)])
    out = [mappa("calotta", vetro, passi(-math.pi, math.pi, 44), passi(0, 1, 11), cupola, lambda k, c, u, v: [a * (0.75 + 0.5 * smoothstep(0.35, 0.7, c.y)) for a in srgb("#5c2a9e")])]

    # Gemma: ghiera bianca e lente bombata con i riflessi.
    asse, centro = (0, 0.55, 1), (0, 0.492, 0.300)
    ghiera = lathe([(0.176, -0.10), (0.178, 0.050), (0.182, 0.066), (0.176, 0.080), (0.162, 0.086), (0.149, 0.080), (0.145, 0.066), (0.146, 0.050)], centro, asse, 40)
    m = telaio(centro, 0, asse)
    def lente(u, v):
        r = 0.148 * math.sin(v * math.pi / 2)
        return m @ Vector((r * math.sin(u), -r * math.cos(u), 0.058 + 0.046 * math.cos(v * math.pi / 2)))
    lp = lambda F: (lambda u, v: F(0.148 * math.sin(v * math.pi / 2) * math.sin(u), -0.148 * math.sin(v * math.pi / 2) * math.cos(u)))
    ell = lambda cx, cy, a, b, r=0.0: (lambda x, y: (1 - math.hypot((x - cx) / a, (y - cy) / b)) * min(a, b))
    riflesso, puntino = ell(0.058, -0.012, 0.040, 0.056), ell(0.000, 0.070, 0.019, 0.014)
    def tl(k, c, u, v):
        if k & 1 or k & 2:
            return "#c08be0"
        a, b = srgb("#241a45"), srgb("#5a2f9c")
        t = smoothstep(0.72, 1.0, v)
        return [a[i] * (1 - t) + b[i] * t for i in range(3)]
    gemma = mappa("gemma", vetro, passi(-math.pi, math.pi, 30), passi(0.02, 1, 7), lente, tl, zone=[lp(riflesso), lp(puntino)], verso=-1)
    foro = gemma.data
    tappo = bmesh.new()
    tappo.faces.new([tappo.verts.new(lente(-math.pi + TAU * i / 30, 0.02)) for i in range(30)])
    out += [paint(add("ghiera", ghiera, bianco_m), bianco), unisci("gemma", [gemma, paint(add("t", tappo, vetro), "#241a45")])]

    # Corazza bianca: V sulla fronte, ali che salgono ai lati, dietro abbraccia la nuca.
    fascia = guscio([(0.00, 0.470, 0.00, 0.432, 0.00, 0.480), (0.12, 0.485, 0.12, 0.450, 0.12, 0.498), (0.24, 0.490, 0.24, 0.448, 0.24, 0.505), (0.37, 0.468, 0.37, 0.420, 0.37, 0.488), (0.50, 0.415, 0.50, 0.375, 0.50, 0.435), (0.61, 0.325, 0.61, 0.298, 0.61, 0.345), (0.69, 0.20, 0.69, 0.185, 0.69, 0.22)], polo=False)
    g = lambda *t: [(math.radians(a), y) for a, y in t]
    sopra = g((0, 0.292), (8, 0.318), (18, 0.352), (30, 0.392), (38, 0.452), (48, 0.560), (62, 0.612), (95, 0.612), (120, 0.560), (145, 0.470), (180, 0.430))
    sotto = g((0, 0.186), (8, 0.206), (20, 0.236), (34, 0.246), (48, 0.222), (64, 0.176), (85, 0.170), (110, 0.110), (140, 0.030), (180, 0.000))
    def orlo(u, v):
        y = fascia(u, v).z
        return min((tab(sopra, abs(u)) - y) * 0.85, y - tab(sotto, abs(u)))
    taglio1 = lambda c: abs(c.x) - (0.222 + 0.15 * (0.34 - c.y)) if c.z > 0 else 9
    retro = lambda c: abs(c.x) - (0.10 + 0.25 * c.y) if c.z < 0 else 9
    def forma(u, v, c):
        d = -0.050 + bombato(orlo(u, v), 0.050, 0.050)
        d += solco(c.x, 0.018, 0.008) * (1 if c.z > 0 else 0) + solco(taglio1(c), 0.010, 0.006) + solco(retro(c), 0.010, 0.006)
        # Zigomo sporgente sopra le orecchie e conca attorno alle corna.
        lato = smoothstep(0.75, 1.15, abs(u)) * smoothstep(2.3, 1.7, abs(u))
        return d + 0.022 * lato * math.exp(-(((c.y - 0.235) / 0.055) ** 2)) - 0.012 * lato * math.exp(-(((c.y - 0.355) / 0.05) ** 2))
    def tinte(k, c, u, v):
        s = min(abs(c.x) if c.z > 0 else 9, abs(taglio1(c)), abs(retro(c)))
        q = 1 - 0.45 * math.exp(-((s / 0.006) ** 2))
        return [x * q for x in srgb(bianco)]
    us = sorted([0.0] + [x * y for x in passi(0.055, math.pi, 34) for y in (-1, 1)])
    F = lambda f, l=0.0: (lambda u, v: f(app(fascia(u, v))) - l)
    out.append(mappa("corazza", bianco_m, us, passi(0.02, 0.98, 12), rilievo(fascia, forma, (0, 1)), tinte, campo=orlo, livelli=(0.006, 0.024, 0.050), spigoli=[F(taglio1), F(taglio1, 0.011), F(taglio1, -0.011), F(retro), F(retro, 0.011), F(retro, -0.011)], spessore=0.075, solo_orlo=True, orlo="#b9b0c4"))

    # Corna: anelli che si stringono, con il collare bianco.
    corna, collari = [], []
    for s in (-1, 1):
        N = 13
        pts = [P(s * x, y, z) for x, y, z in ((0.375, 0.437, -0.03), (0.450, 0.447, -0.03), (0.525, 0.482, -0.025), (0.585, 0.560, -0.015), (0.612, 0.680, 0.0), (0.622, 0.810, 0.012), (0.634, 0.945, 0.02))]
        raggio = lambda t: 0.102 * (1 - t**1.35) ** 0.72 * (0.87 + 0.13 * math.sin(math.pi * ((t * N) % 1)) ** 0.5) + 0.0015
        corna.append(tube(pts, raggio, n=N * 4, sides=14))
        collari.append(lathe([(0.150, -0.045), (0.148, 0.000), (0.140, 0.030), (0.126, 0.044), (0.112, 0.042), (0.104, 0.028)], (s * 0.385, 0.438, -0.03), (s, 0.10, 0), 28))
    corna_o = add("corna", merge(*corna), corno_m)
    out.append(paint(corna_o, lambda c, n: [k * (0.85 + 0.35 * smoothstep(0.4, 0.95, c.y)) for k in srgb("#43303a")]))
    out.append(paint(add("collari", merge(*collari), bianco_m), bianco))

    # Tempie: pannello viola a coste e piastra bianca davanti alle orecchie, a punta in basso.
    A = [math.radians(a) for a in passi(-112, 112, 60)]
    Y = passi(-0.10, 0.27, 14)
    tem = poligono([(0.232, 0.27), (0.244, 0.10), (0.262, 0.0), (0.300, -0.055), (0.345, 0.03), (0.360, 0.27)], 0.006, True)
    pia = poligono([(0.350, 0.27), (0.332, 0.05), (0.300, -0.040), (0.310, -0.075), (0.345, -0.060), (0.385, 0.018), (0.470, 0.035), (0.520, 0.08), (0.530, 0.27)], 0.010, True)
    costa = lambda y: abs(math.sin((y + 0.10) * math.pi / 0.031)) ** 0.6
    Yt = passi(-0.10, 0.27, 48)
    out.append(mappa("coste", gomma, [a for a in A if 0.68 < abs(a) < 1.3 or abs(a) > 9] and passi(-1.26, -0.72, 5), Yt, lambda a, y: pelle(a, y, 0.004 + 0.016 * costa(y)), lambda k, c, u, v: [q * (0.35 + 0.65 * costa(v)) for q in srgb("#6a35a8")], campo=lambda a, y: tem(a * 0.3, y), lim=None))
    out.append(mappa("coste", gomma, passi(0.72, 1.26, 5), Yt, lambda a, y: pelle(a, y, 0.004 + 0.016 * costa(y)), lambda k, c, u, v: [q * (0.35 + 0.65 * costa(v)) for q in srgb("#6a35a8")], campo=lambda a, y: tem(a * 0.3, y), lim=None))
    unisci("coste", out[-2:])
    out.pop()
    out.append(mappa("piastre", bianco_m, A, Y, lambda a, y: pelle(a, y, -0.004 + bombato(pia(a * 0.3, y), 0.052 + 0.045 * smoothstep(1.15, 1.45, abs(a)), 0.026)), bianco, campo=lambda a, y: pia(a * 0.3, y), livelli=(0.004, 0.014, 0.026), lim=None))
    return out


PIECES = {f.__name__: f for f in (hat_berretto_porcobrado, hat_cappello_logoro, hat_cappello_magico, hat_cappuccio_boia, hat_casco_birra, hat_casco_sci, hat_cerchietto_67, hat_elmo_cell, hat_elmo_freezer)}

# Pezzi più alti o più lunghi della testa: anteprime con un'inquadratura più larga.
VISTE = {"hat_cappello_magico": (0.24, 1.75), "hat_elmo_cell": (0.26, 1.7), "hat_elmo_freezer": (0.24, 1.6), "hat_cerchietto_67": (0.2, 1.6), "hat_casco_birra": (0.12, 1.6), "hat_cappuccio_boia": (-0.2, 1.9)}


def _anteprima(path, centre, size, *a, _p=lib.preview, **k):
    n = os.path.basename(path)
    if n == "tutti":
        return
    y, s = VISTE.get(n, (centre[1], size))
    corpo = []
    if n == "hat_cappuccio_boia":  # con le spalle, per controllare come cade
        corpo = load("body_base")
        m = (Matrix.Translation(P(*HEAD_AT)) @ Matrix.Scale(HEAD_SCALE, 4)).inverted()
        for o in corpo:
            if not o.parent:
                o.matrix_world = m @ o.matrix_world
        bpy.context.view_layer.update()
    _p(path, (0, y, 0), s, *a, **k)
    for o in corpo:
        bpy.data.objects.remove(o)


lib.preview = _anteprima

if __name__ == "__main__":
    run_testa(PIECES)
