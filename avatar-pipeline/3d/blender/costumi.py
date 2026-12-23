"""
Costumi: albero di Natale, boia, divisa, giudice, Misericordia, sindaco, dinosauro. Stesse regole di vestiti.py.

  blender -b --factory-startup -P costumi.py -- <cartella-uscita> <cartella-anteprime|-> [costume …]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: E402,F403
from vestiti import NECK, button, inflate, mannequin, ribbon, run_vestiti, thin, weights  # noqa: E402

STAMPE = os.path.join(HERE, "stampe", "costumi")
TAU = 2 * math.pi


# ---------------------------------------------------------------- attrezzi


def radial(c):
    return math.hypot(c.x - NECK.x, c.y - NECK.y)


def gauss(x, m, s):
    return math.exp(-(((x - m) / s) ** 2))


def snap(front, p, lift, keep=False):
    """Punto sulla stoffa più vicina, staccato di `lift`; con `keep` si sposta solo se è più basso."""
    q, n, *_ = front.tree.find_nearest(p)
    if keep and (p - q).dot(n) >= lift:
        return p
    return q + n * lift


def topside(front):
    """Come front, ma guardando dall'alto: (x, y) -> punto e normale."""
    def top(x, y, lift=0.0):
        hit = front.tree.ray_cast(Vector((x, y, 1.6)), Vector((0, 0, -1)))
        return hit[0] + hit[1] * lift, hit[1]
    return top


def backside(front):
    """Come front, ma da dietro: (x, z) -> punto e normale."""
    def back(x, z, lift=0.0):
        hit = front.tree.ray_cast(Vector((x, 3, z)), Vector((0, -1, 0)))
        return hit[0] + hit[1] * lift, hit[1]
    return back


def frame(p, n, up=Vector((0, 0, 1))):
    """Matrice con z lungo la normale e y verso `up`."""
    z = n.normalized()
    x = up.cross(z).normalized()
    m = Matrix((x, z.cross(x), z)).transposed().to_4x4()
    m.translation = p
    return m


def outline(poly, step):
    """Punti lungo un poligono, spigoli compresi."""
    out = []
    for a, b in zip(poly, poly[1:] + poly[:1]):
        a, b = Vector(a), Vector(b)
        n = max(1, round((b - a).length / step))
        out += [a.lerp(b, i / n) for i in range(n)]
    return out


def chaikin(poly, rounds=2):
    """Smussa gli spigoli di un poligono."""
    pts = [Vector(p) for p in poly]
    for _ in range(rounds):
        pts = [q for a, b in zip(pts, pts[1:] + pts[:1]) for q in (a.lerp(b, 0.25), a.lerp(b, 0.75))]
    return pts


def rounded(x0, x1, y0, y1, r, n=4):
    pts = []
    for cx, cy, a0 in ((x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180), (x1 - r, y0 + r, 270)):
        pts += [(cx + r * math.cos(math.radians(a0 + 90 * k / n)), cy + r * math.sin(math.radians(a0 + 90 * k / n))) for k in range(n + 1)]
    return pts


def patch(proj, poly, lift=0.0, thick=0.002, step=0.008, edge=0.0011, uv=None):
    """Toppa cucita: poligono (visto dal suo centro senza sporgenze nascoste) appoggiato con `proj`, bordo smussato."""
    pts = outline(poly, step)
    c = sum(pts, Vector((0, 0))) / len(pts)
    far = max((p - c).length for p in pts)
    inner = [k / 10 for k in ((6.5,) if far < 0.03 else (7.5, 4.5))]
    bm, flat = bmesh.new(), {}
    def ring(f, h):
        row = []
        for p in pts:
            q = f(p)
            v = bm.verts.new(proj(q.x, q.y, lift + h)[0])
            flat[v] = q
            row.append(v)
        return row
    inset = lambda p: c + (p - c) * max(0.1, 1 - edge / max(1e-6, (p - c).length))
    rows = [ring(lambda p: p, -0.0008), ring(lambda p: p, thick * 0.6), ring(inset, thick)] + [ring(lambda p, k=k: c + (p - c) * k, thick) for k in inner]
    n = len(pts)
    for a, b in zip(rows, rows[1:]):
        for j in range(n):
            bm.faces.new([a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]])
    mid = bm.verts.new(proj(c.x, c.y, lift + thick)[0])
    flat[mid] = c
    for j in range(n):
        bm.faces.new([rows[-1][j], rows[-1][(j + 1) % n], mid])
    if uv:
        x0, x1, y0, y1 = uv
        lay = bm.loops.layers.uv.new("UVMap")
        for f in bm.faces:
            for l in f.loops:
                q = flat[l.vert]
                l[lay].uv = ((q.x - x0) / (x1 - x0), (q.y - y0) / (y1 - y0))
    return bm


def star(p, n, r, h=0.002, points=5, spin=0.0, inner=0.45):
    """Stella a spigoli, rilevata al centro."""
    m = frame(p, n)
    bm = bmesh.new()
    ring = [bm.verts.new(m @ Vector((math.sin(spin + TAU * k / (2 * points)) * (r if k % 2 == 0 else r * inner), math.cos(spin + TAU * k / (2 * points)) * (r if k % 2 == 0 else r * inner), 0.0004))) for k in range(2 * points)]
    top, low = bm.verts.new(m @ Vector((0, 0, h))), bm.verts.new(m @ Vector((0, 0, -h * 0.4)))
    for k in range(2 * points):
        bm.faces.new([ring[k], ring[(k + 1) % (2 * points)], top])
        bm.faces.new([ring[(k + 1) % (2 * points)], ring[k], low])
    return bm


def ball(p, r, sides=12, rows=8, squash=1.0, axis=(0, 1, 0)):
    return lathe([(math.sin(math.pi * k / rows) * r, -math.cos(math.pi * k / rows) * r * squash) for k in range(rows + 1)], (p.x, p.z, -p.y), axis, sides)


def slice_field(bm, f):
    """Inserisce un taglio lungo f(co) = 0 senza togliere niente: serve per cambiare colore di netto."""
    bmesh.ops.triangulate(bm, faces=bm.faces)
    val = {v: f(v.co) for v in bm.verts}
    for v, k in val.items():
        if abs(k) < 0.002:
            g = Vector([(f(v.co + Vector([1e-4 * (i == a) for i in range(3)])) - k) / 1e-4 for a in range(3)])
            if 0.5 < g.length < 2:
                v.co -= g * (k / g.length_squared)
                val[v] = 0.0
    for v in [v for v in val if val[v] != 0.0]:
        if abs(val[v]) < 1e-6:
            val[v] = 1e-6
    for e in [e for e in bm.edges if val[e.verts[0]] * val[e.verts[1]] < 0 and max(abs(val[v]) for v in e.verts) < 0.9]:
        a, b = e.verts
        _, nv = bmesh.utils.edge_split(e, a, min(0.98, max(0.02, val[a] / (val[a] - val[b]))))
        val[nv] = 0.0
    bmesh.ops.connect_verts(bm, verts=[v for v in bm.verts if val.get(v) == 0.0])
    return bm


def outside(poly, inset):
    """Distanza (x, z) dal poligono ristretto di `inset`: positiva fuori."""
    pts = [Vector(p) for p in poly]
    def f(x, z):
        p, inn, best = Vector((x, z)), False, 9.0
        for a, b in zip(pts, pts[1:] + pts[:1]):
            e = b - a
            t = min(1, max(0, (p - a).dot(e) / max(1e-12, e.length_squared)))
            best = min(best, (p - a - e * t).length)
            if (a.y > z) != (b.y > z) and x < a.x + (z - a.y) / (b.y - a.y) * e.x:
                inn = not inn
        return (-best if inn else best) + inset
    return f


def hollow(o, polys, inset=0.005):
    """Toglie la stoffa davanti nascosta sotto le toppe: quando il busto si piega non può spuntare."""
    fs = [outside(p, inset) for p in polys]
    bm = bmesh.new()
    bm.from_mesh(o.data)
    cut_field(bm, lambda v: min(f(v.co.x, v.co.z) for f in fs) if v.co.y < 0.03 else 1.0)
    bm.to_mesh(o.data)
    bm.free()


def regions(o, name, fields, which, looks):
    """
    Divide un oggetto in pezze di colore: taglia lungo `fields`, poi `which(co)` dà la pezza di ogni faccia.
    looks: pezza -> (materiale, colore, rilievo). Le normali restano quelle del pezzo intero: niente spigoli di luce.
    """
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bpy.data.objects.remove(o)
    for f in fields:
        slice_field(bm, f)
    bmesh.ops.dissolve_degenerate(bm, dist=2e-4, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.normal_update()
    kinds = [which(f.calc_center_median()) for f in bm.faces]
    out = []
    for kind, (mat, color, raise_) in looks.items():
        me = bpy.data.meshes.new(f"{name}_{kind}")
        remap, co, no, faces = {}, [], [], []
        for f, k in zip(bm.faces, kinds):
            if k != kind:
                continue
            row = []
            for v in f.verts:
                if v not in remap:
                    remap[v] = len(co)
                    co.append(v.co + v.normal * raise_)
                    no.append(v.normal.copy())
                row.append(remap[v])
            faces.append(row)
        if not faces:
            continue
        me.from_pydata(co, [], faces)
        me.materials.append(mat)
        for p in me.polygons:
            p.use_smooth = True
        me.normals_split_custom_set_from_vertices(no)
        p = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(p)
        out.append(paint(p, color))
    bm.free()
    return out


def strip(rows3, half, thick, closed=False):
    """Fettuccia nello spazio: righe (punto, normale); la larghezza è di traverso alla corsa."""
    n, rows = len(rows3), []
    for i, (p, nr) in enumerate(rows3):
        a = rows3[(i + 1) % n if closed else min(n - 1, i + 1)][0]
        b = rows3[(i - 1) % n if closed else max(0, i - 1)][0]
        s = (a - b).cross(nr).normalized()
        rows.append([p + s * half * k + nr * h for k, h in ((-1, 0), (-0.93, thick), (0, thick * 1.1), (0.93, thick), (1, 0))])
    return grid(rows, close_v=closed)


def section(front, z, lift, n=64, cy=0.025, x=None):
    """Giro attorno al busto (o alla manica, se `x`) alla quota data: righe (punto, normale) per strip()."""
    out = []
    for j in range(n):
        a = TAU * j / n
        if x is None:
            d, c = Vector((math.sin(a), -math.cos(a), 0)), Vector((0, cy, z))
        else:
            d, c = Vector((0, -math.cos(a), math.sin(a))), Vector((x, 0.037, 1.282))
        hit = front.tree.ray_cast(c + d * 0.5, -d)
        out.append((hit[0] + hit[1] * lift, hit[1]))
    return out


def creases(c, k=1.0):
    """Pieghe delle maniche: al gomito, all'ascella e sopra il polso."""
    x = abs(c.x)
    a = math.atan2(c.z - 1.272, c.y - 0.037)
    where = gauss(x, 0.37, 0.05) + 0.7 * gauss(x, 0.53, 0.035) + 0.5 * gauss(x, 0.22, 0.04)
    return math.sin(x * 135 + 1.7 * math.sin(a + x * 9) + 4 * noise.noise(c * 9)) * 0.0028 * where * k


def fold_edges(bm, thick=0.0055, depth=0.014):
    """Dà spessore solo ai bordi: li ripiega in dentro (l'interno non si vede e costerebbe il doppio dei triangoli)."""
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.normal_update()
    edges = [e for e in bm.edges if e.is_boundary]
    rim = {v for e in edges for v in e.verts}
    normal = {v: v.normal.copy() for v in rim}
    inward = {}
    for v in rim:
        t = sum(((e.other_vert(v).co - v.co) for e in v.link_edges if not e.is_boundary), Vector())
        t -= normal[v] * t.dot(normal[v])
        inward[v] = t.normalized() if t.length > 1e-9 else Vector()
    a, b = {}, {}
    for v in rim:
        a[v] = bm.verts.new(v.co - normal[v] * thick)
        b[v] = bm.verts.new(v.co - normal[v] * thick * 1.15 + inward[v] * depth)
    for e in edges:
        l = e.link_loops[0]
        p, q = l.vert, l.link_loop_next.vert
        bm.faces.new([q, p, a[p], a[q]])
        bm.faces.new([a[q], a[p], b[p], b[q]])
    return bm


def hem(o, thick=0.0055, depth=0.014):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    fold_edges(bm, thick, depth)
    bm.to_mesh(o.data)
    bm.free()
    for p in o.data.polygons:
        p.use_smooth = True
    return o


# ---------------------------------------------------------------- capi comuni


def trousers(body, color, mat, top=0.925, wide=0.0, crease=True, name="pantaloni", tris=2300, low=0.088):
    legs = mannequin(body, 0.0095, 8, 0.05, 0.95)
    def d(v):
        c = v.co
        cx = lerp_table([(0.1, 0.092), (0.5, 0.084), (0.85, 0.062)], c.z)
        line = gauss(abs(c.x), cx, 0.007) * smoothstep(0.03, 0.0, c.y) * smoothstep(0.80, 0.70, c.z) if crease else 0
        fold = noise.noise(Vector((c.x * 9, c.y * 9, c.z * 34))) * 0.0035 * (gauss(c.z, 0.13, 0.05) + 0.7 * gauss(c.z, 0.49, 0.05)) * (1 if crease else 1.8)
        return 0.0055 + 0.0035 * line + fold + 0.004 * smoothstep(0.2, 0.1, c.z) + wide * smoothstep(0.85, 0.6, c.z)
    inflate(legs, d)
    cut_field(legs, lambda v: min(top - v.co.z, v.co.z - low))
    return paint(thin(add(name, legs, mat), tris), color)


def shoes(body, upper, sole, mat, tris=1300):
    bm = mannequin(body, 0.007, 3, -0.02, 0.14)
    inflate(bm, lambda v: 0.001)
    return paint(thin(add("scarpe", bm, mat), tris), lambda c, n: srgb(sole) if c.y < 0.018 else srgb(upper))


def shirt_front(base, color, mat, width):
    """Camicia che si vede nello scollo: solo davanti e attorno al collo."""
    bm = inflate(base.copy(), lambda v: 0.007)
    def edge(v):
        c = v.co
        w = width(c.z) + 0.028 - abs(c.x) if c.y < 0.03 else min(0.105 - radial(c), c.z - 1.315)
        return min(w, radial(c) - 0.0585 if c.z > 1.30 else 1, c.z - 1.09)
    cut_field(bm, edge)
    return paint(thin(add("camicia", bm, mat), 900), color)


def shirt_collar(color, mat, U=30):
    """Colletto a punte aperte: listino e vela ripiegata."""
    gap, rows = math.radians(6), []
    for j in range(U + 1):
        a = gap + (TAU - 2 * gap) * j / U
        f, side = (1 + math.cos(a)) / 2, 1 if a < math.pi else -1
        near = smoothstep(math.radians(78), math.radians(8), min(a, TAU - a))
        z0, z1 = 1.362 - 0.036 * f**1.2, 1.398 - 0.034 * f**1.3
        drop, row = 0.027 + 0.050 * near**1.4, []
        for r, z, sw in ((0.0575, z0, 0), (0.0580, (z0 + z1) / 2, 0), (0.0590, z1 - 0.003, 0), (0.0612, z1 + 0.0005, 0), (0.0642, z1 - 0.0005, 0.04), (0.0675, z1 - 0.007, 0.12), (0.0712, z1 - drop * 0.40, 0.4), (0.0757, z1 - drop * 0.72, 0.72), (0.0805, z1 - drop, 1.0)):
            b = a + side * sw * math.radians(23) * near
            row.append(Vector((math.sin(b) * r, NECK.y - math.cos(b) * r * 1.02, z)))
        rows.append(row)
    o = add("colletto", grid(rows), mat)
    apply(o, ("SOLIDIFY", {"thickness": 0.0026, "offset": 1}))
    return paint(o, color)


def collar_weights(c):
    k = 0.45 * smoothstep(1.35, 1.40, c.z)
    return {"Spine": 1 - k, "neck": k + 1e-4}


def necktie(chest, color, mat, low=1.10):
    """Cravatta: pala bombata che esce dal nodo a trapezio."""
    rows, n = [], 14
    for i in range(n + 1):
        z = 1.292 + (low - 1.292) * i / n
        w = lerp_table([(low, 0.0235), (1.20, 0.0205), (1.262, 0.0135), (1.292, 0.0105)], z)
        dimple = 0.0030 * smoothstep(1.23, 1.285, z)
        row = []
        for k, h in ((-1, 0.0), (-0.96, 0.0032), (-0.5, 0.0052), (0, 0.0058 - dimple), (0.5, 0.0052), (0.96, 0.0032), (1, 0.0)):
            y = min(chest(0, z)[0].y, chest(k * w, z)[0].y + 0.004)
            row.append(Vector((k * w, y - 0.0045 - h - 0.008 * smoothstep(1.21, 1.29, z), z)))
        rows.append(row)
    blade = grid(rows)
    y = chest(0, 1.30)[0].y - 0.012
    rows = []
    for z, w, d in ((1.280, 0.0085, 0.006), (1.282, 0.0115, 0.0085), (1.292, 0.0137, 0.0105), (1.308, 0.0165, 0.0120), (1.328, 0.0198, 0.0125), (1.339, 0.0205, 0.0110), (1.345, 0.0175, 0.0070)):
        row = []
        for j in range(20):
            a = TAU * j / 20
            row.append(Vector((math.copysign(abs(math.sin(a)) ** 0.7, math.sin(a)) * w, y + 0.004 - math.copysign(abs(math.cos(a)) ** 0.7, math.cos(a)) * d + 0.013 * smoothstep(1.30, 1.345, z), z)))
        rows.append(row)
    return paint(add("cravatta", merge(blade, cap(grid(rows, close_u=True), m=20)), mat), color)


def vee(vz, half=0.070, top=1.355):
    """Mezza larghezza dello scollo a V alla quota z."""
    return lambda z: half * max(0.0, (z - vz) / (top - vz)) ** 0.95


def jacket(base, mat, color, vz=1.155, low=0.815, tris=5600, puff=0.0185, cutaway=0.0):
    """Giacca: busto e maniche in un pezzo, scollo a V, davanti che si apre in fondo, spessore vero."""
    v = vee(vz)
    bm = base.copy()
    def d(vt):
        c = vt.co
        s = smoothstep(0.15, 0.21, abs(c.x))
        flare = 0.010 * smoothstep(0.95, low, c.z)
        waist = -0.003 * gauss(c.z, 1.02, 0.05)
        return (puff + flare + waist) * (1 - s) + (0.0165 + 0.003 * smoothstep(0.45, 0.56, abs(c.x)) + creases(c, 0.8)) * s
    inflate(bm, d)
    for _ in range(3):
        bmesh.ops.smooth_vert(bm, verts=[w for w in bm.verts if abs(w.co.x) < 0.17], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    def edge(vt):
        c = vt.co
        x, y, z = abs(c.x), c.y, c.z
        neck = 1
        if y < 0.03:
            if z > vz:
                neck = x - v(z)
            elif z < cutaway:
                neck = x - 0.30 * (cutaway - z) ** 1.15 if cutaway > low else 1
        elif z > 1.28:
            neck = radial(c) - 0.0735
        return min(neck, z - low - 0.018 * smoothstep(0.05, -0.03, y) * smoothstep(0.12, 0.05, x), 0.572 - x)
    cut_field(bm, edge)
    o = thin(add("giacca", bm, mat), tris)
    return paint(hem(o), color)


def jacket_collar(top_, vz, color, mat, peak=0.012):
    """Bavero e colletto della giacca, con l'intaglio."""
    v, parts = vee(vz), []
    outer = top_
    def top(x, z, l):
        # Sul bordo dello scollo il raggio passerebbe dentro la giacca: si cerca la stoffa appena più in fuori.
        for k in range(12):
            p, n = outer(x + math.copysign(0.0008 * k, x), z)
            if p.y < 0.045:
                break
        return Vector((x, p.y, z)) + n * l, n
    # Rever: dal bottone all'intaglio, ripiegati sulla giacca.
    for s in (-1, 1):
        rows, n = [], 14
        for i in range(n + 1):
            t = i / n
            z = vz - 0.004 + (1.276 - vz) * t
            xo = lerp_table([(0, 0.004), (0.35, 0.044), (0.72, 0.083), (1, 0.103)], t, soft=False)
            row = []
            for k, l in ((0.0, -0.001), (0.0, 0.0052), (0.08, 0.0075), (0.35, 0.0068), (0.7, 0.0052), (0.97, 0.0040), (1.0, 0.0010)):
                xi = v(z) - 0.0012
                x = xi + (max(xi + 0.004, xo) - xi) * k
                row.append(top(s * x, z - (0.030 - peak) * k * t**3 + 0.0, l)[0])
            rows.append(row)
        parts.append(grid(rows))
    # Colletto: gira dietro il collo.
    def station(s, key):
        if key == 0:
            return [top(s * x, z, l)[0] for x, z, l in ((v(1.282), 1.283, -0.001), (v(1.282) - 0.0005, 1.286, 0.0070), (0.074, 1.283, 0.0068), (0.103, 1.279, 0.0040), (0.1035, 1.279, 0.0010))]
        if key == 1:
            return [top(s * x, z, l)[0] for x, z, l in ((v(1.322) + 0.001, 1.322, -0.001), (v(1.322) - 0.0005, 1.326, 0.0080), (0.086, 1.323, 0.0075), (0.114, 1.318, 0.0040), (0.1145, 1.318, 0.0010))]
        return {
            2: [Vector((s * 0.0735, 0.012, 1.352)), Vector((s * 0.0755, 0.012, 1.376)), Vector((s * 0.096, 0.012, 1.372)), Vector((s * 0.121, 0.012, 1.352)), Vector((s * 0.1215, 0.012, 1.350))],
            3: [Vector((s * 0.052, 0.080, 1.352)), Vector((s * 0.056, 0.086, 1.384)), Vector((s * 0.069, 0.100, 1.378)), Vector((s * 0.080, 0.118, 1.345)), Vector((s * 0.080, 0.118, 1.343))],
            4: [Vector((0, 0.100, 1.350)), Vector((0, 0.1065, 1.386)), Vector((0, 0.119, 1.378)), Vector((0, 0.124, 1.338)), Vector((0, 0.124, 1.336))],
        }[key]
    keys = [station(-1, k) for k in range(5)] + [station(1, k) for k in (3, 2, 1, 0)]
    n = 40
    cols = [catmull([k[c] for k in keys], n) for c in range(5)]
    rows = []
    for i in range(n + 1):
        A, B, C, D, E = (col[i] for col in cols)
        rows.append([A, B, snap(top_, B.lerp(C, 0.4) + Vector((0, 0, 0.0015)), 0.008, True), snap(top_, C, 0.007, True), snap(top_, C.lerp(D, 0.6), 0.0056, True), snap(top_, D, 0.0042), snap(top_, E, 0.0005)])
    parts.append(grid(rows))
    return paint(add("bavero", merge(*parts), mat), color)


def cuffs_under(color, mat, r=0.0365):
    """Polsino della camicia che spunta dalla manica."""
    prof = [(0.560, r - 0.004), (0.560, r), (0.583, r), (0.586, r - 0.0015), (0.584, r - 0.004), (0.572, r - 0.005)]
    return paint(add("polsini", merge(*[grid([[Vector((s * x, 0.036 + math.cos(a) * k * 1.12, 1.281 + math.sin(a) * k * 0.98)) for a in (TAU * j / 20 for j in range(20))] for x, k in prof], close_u=True) for s in (-1, 1)]), mat), color)


def donor(o, body, arm, rounds=4):
    """Copia del capo coi pesi ammorbiditi: chi ci sta cucito sopra prende i pesi da qui e si piega insieme a lui."""
    d = bpy.data.objects.new("donatore", o.data.copy())
    bpy.context.scene.collection.objects.link(d)
    weights(d, body, arm)
    bm = bmesh.new()
    bm.from_mesh(d.data)
    lay = bm.verts.layers.deform.verify()
    val = {v: dict(v[lay].items()) for v in bm.verts}
    # I vertici doppi (bordi ripiegati) restano uniti perché si media anche coi vicini di faccia.
    for _ in range(rounds):
        nxt = {}
        for v in bm.verts:
            acc = {}
            near = [e.other_vert(v) for e in v.link_edges]
            for u, k in [(v, 1.0)] + [(u, 1.0 / max(1, len(near))) for u in near]:
                for g, w in val[u].items():
                    acc[g] = acc.get(g, 0) + w * k / 2
            nxt[v] = acc
        val = nxt
    for v in bm.verts:
        v[lay].clear()
        for g, w in sorted(val[v].items(), key=lambda i: -i[1])[:4]:
            v[lay][g] = w
    bm.to_mesh(d.data)
    bm.free()
    d.hide_render = True
    return d


def drop(d):
    me = d.data
    bpy.data.objects.remove(d)
    bpy.data.meshes.remove(me)


def seam_ring(front, x, r=0.0011, cz=1.27, cy=0.035, n=40, lean=0.0):
    """Cucitura del giromanica: cordoncino appena in rilievo attorno alla spalla."""
    pts = []
    for j in range(n):
        a = TAU * j / n
        d = Vector((0, -math.cos(a), math.sin(a)))
        c = Vector((x + math.copysign(lean, x) * math.sin(a), cy, cz))
        hit = front.tree.ray_cast(c + d * 0.4, -d)
        pts.append((hit[0], hit[1]))
    rows = []
    for i, (p, nr) in enumerate(pts):
        rows.append([p + Vector((1, 0, 0)) * r * math.cos(b) + nr * r * math.sin(b) for b in (0, math.pi / 2, math.pi)])
    return grid(rows, close_v=True)


def suit(body, arm, cloth, jacket_c, lapel_c, shirt_c, tie_c, shoe_c, vz=1.155, trouser_c=None, low=0.815):
    """Base comune di divisa e sindaco. Restituisce (oggetti, giacca vista da fuori, bavero visto da fuori)."""
    cotton, silk, leather = material("cotone", 0.9), material("raso", 0.45), material("cuoio", 0.35)
    base = mannequin(body, 0.0095, 10, 0.78, 1.40)
    shirt = shirt_front(base, shirt_c, cotton, vee(vz))
    chest = surface(shirt)
    coat = jacket(base, cloth, jacket_c, vz, low)
    top = surface(coat)
    lapel = jacket_collar(top, vz, lapel_c, cloth)
    seams = paint(add("cuciture", merge(*[seam_ring(top, s * 0.158, lean=-0.006) for s in (-1, 1)]), cloth), lapel_c)
    tie = necktie(chest, tie_c, silk)
    collar = shirt_collar(shirt_c, cotton)
    objs = [coat, shirt, lapel, seams, cuffs_under(shirt_c, cotton), trousers(body, trouser_c or jacket_c, cloth), shoes(body, shoe_c, "#0e0d10", leather)]
    don = donor(coat, body, arm)
    for i, o in enumerate(objs):
        weights(o, don if i in (0, 2, 3) else body, arm)
    weights(collar, body, arm, collar_weights)
    weights(tie, body, arm, lambda c: {"Spine": 1.0})
    return objs + [collar, tie], top, surface(lapel), don


# ---------------------------------------------------------------- costumi


def outfit_sindaco(body, arm):
    """Abito blu, camicia bianca, cravatta e fascia tricolore con cordoncini e nappe d'oro."""
    wool, gold, ribbon_m = material("lana", 0.92), material("filo_oro", 0.45, 0.35), material("fascia", 0.6)
    navy, light = "#161f44", "#1d2958"
    objs, top, _, don = suit(body, arm, wool, navy, light, "#f1eff2", "#27428a", "#1d1a1c")
    buttons = paint(add("bottoni", merge(*[button(top, 0.004, z, 0.0085) for z in (1.128, 1.040, 0.952)]), material("raso", 0.45)), "#121830")
    line = lambda x0, z0, x1, z1, h: ribbon(top, [(x0, z0), ((x0 + x1) / 2, (z0 + z1) / 2), (x1, z1)], h, 0, 10)
    trims = paint(add("tasche", merge(
        ribbon(top, [(-0.0035, 1.150), (-0.004, 1.03), (-0.004, 0.905)], 0.0016, -0.0006, 20, 0.0016),
        patch(top, [(-0.115, 0.958), (-0.055, 0.950), (-0.055, 0.925), (-0.115, 0.933)], 0, 0.0022),
        patch(top, [(0.055, 0.950), (0.115, 0.958), (0.115, 0.933), (0.055, 0.925)], 0, 0.0022),
        line(0.062, 1.178, 0.104, 1.186, 0.0062)), wool), light)

    # Fascia: anello inclinato, teso sulla giacca (inviluppo convesso di ogni fetta).
    d = Vector((0.25, 0, -0.405)).normalized()
    w = Vector((-d.z, 0, d.x)) * 1.0  # verso il collo e in alto
    c0 = Vector((-0.128 + 0.617 * (1.345 - 1.12), 0.027, 1.12))
    A, half = 72, 0.0435
    lapels = [top.tree] + [surface(o).tree for o in (objs[1], objs[2], objs[-1])]
    ks = [-1.0 + 2.0 * i / 12 for i in range(13)]
    loops, polar = [], []
    for k in ks:
        c = c0 + w * half * k
        pts = []
        for j in range(A):
            a = TAU * j / A
            u = Vector((-math.cos(a), math.sin(a)))
            dir3 = d * u.x + Vector((0, 1, 0)) * u.y
            best = None
            for tree in lapels:
                hit = tree.ray_cast(c + dir3 * 0.6, -dir3)
                if hit[0] is not None and (hit[0] - c).dot(dir3) > 0:
                    best = max(best or 0, (hit[0] - c).dot(dir3))
            pts.append((u, best or 0.1))
        polar.append((c, pts))
    # Un passo di margine: dove un vicino sale su bavero o bordo, sale anche questo punto.
    grown = [[max(polar[i2][1][(j + e) % A][1] for i2 in (max(0, i - 1), i, min(12, i + 1)) for e in (-1, 0, 1)) for j in range(A)] for i in range(13)]
    for (c, pts), far in zip(polar, grown):
        pts = [(u, min(q, r + 0.007)) for (u, r), q in zip(pts, far)]
        # Inviluppo: la stoffa tesa salta gli avvallamenti.
        rad = [r for _, r in pts]
        for j in range(A):
            u = pts[j][0]
            for i1 in range(1, 12):
                for i2 in range(1, 12):
                    p, q = pts[(j - i1) % A], pts[(j + i2) % A]
                    pa, qa = p[0] * p[1], q[0] * q[1]
                    e = qa - pa
                    den = u.x * e.y - u.y * e.x
                    if abs(den) > 1e-9:
                        t = (pa.x * e.y - pa.y * e.x) / den
                        rad[j] = max(rad[j], t)
        rad = [sum(rad[(j + i) % A] for i in (-1, 0, 1)) / 3 for j in range(A)]
        loops.append([c + (d * pts[j][0].x + Vector((0, 1, 0)) * pts[j][0].y) * (rad[j] + 0.0025) for j in range(A)])
    # Mai sotto la stoffa.
    for l in loops:
        for j in range(A):
            q = l[j]
            if not (q.y < 0 and q.z > 1.13 and abs(q.x) < 0.075):  # sullo scollo comanda l'inviluppo
                l[j] = snap(top, q, 0.0028, True)
    def band(i0, i1):
        return grid(loops[i0 : i1 + 1], close_u=True)
    sash = [paint(add(n, band(a, b), ribbon_m), col) for n, a, b, col in (("rosso", 0, 4, "#cf2a2c"), ("bianco", 4, 8, "#f4f1f2"), ("verde", 8, 12, "#1f8f3f"))]
    cords = []
    for l in (loops[0], loops[-1]):
        ring = [grid([[l[j] + (w * math.cos(b) + (l[j] - c0).normalized() * math.sin(b)) * 0.0032 for b in (TAU * i / 5 for i in range(5))] for j in range(A)], close_u=True, close_v=True)]
        cords += ring
    cords_o = paint(add("cordoncini", merge(*cords), gold), lambda c, n: [k * (0.8 + 0.25 * math.sin((c.x - c.y) * 900)) for k in srgb("#d6a545")])

    # Sotto la fascia il rever si toglie: niente punte che bucano.
    bm = bmesh.new()
    bm.from_mesh(objs[2].data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(abs((v.co - c0).dot(w)) < half * 0.93 and v.co.x < 0.05 for v in f.verts)], context="FACES")
    bm.to_mesh(objs[2].data)
    bm.free()
    # E così la giacca: quando il busto si piega non spunta dalla fascia.
    bm = bmesh.new()
    bm.from_mesh(objs[0].data)
    cut_field(bm, lambda v: abs((v.co - c0).dot(w)) - half + 0.010 if abs(v.co.x) < 0.17 else 1.0)
    bm.to_mesh(objs[0].data)
    bm.free()

    # Coccarda sul fianco, due code e nappe.
    end = min(loops[6], key=lambda p: p.z)
    side = Vector((1, -0.25, 0)).normalized()
    at0, m0 = end + side * 0.004 + Vector((0, 0, 0.004)), frame(end, side)
    m0.translation = at0
    def pleats(r0, r1, h0, h1, n=36):
        return grid([[m0 @ Vector((math.cos(TAU * j / n) * r, math.sin(TAU * j / n) * r, h + (0.0016 if j % 2 else -0.0010) * (r > r0))) for j in range(n)] for r, h in ((r0, h0), ((r0 + r1) / 2, (h0 + h1) / 2 + 0.001), (r1, h1), (r1 * 0.985, h1 - 0.003))], close_u=True)
    rosette = [("rosso", pleats(0.018, 0.0300, 0.004, 0.002)), ("bianco", pleats(0.009, 0.0205, 0.0075, 0.0055))]
    tails, tassels = [], []
    for k, dy, ln in ((0, -0.022, 0.125), (1, 0.020, 0.105)):
        for i, col in enumerate(("rosso", "bianco", "verde")):
            rows = []
            for t in (0, 0.2, 0.4, 0.6, 0.8, 1.0):
                wd = 0.010 + 0.019 * smoothstep(0, 0.5, t)
                at = end + Vector((0.012 + 0.010 * math.sin(t * 2.6), dy * (0.35 + 0.65 * t), -0.004 - ln * t))
                rows.append([at + Vector((0.0025 * math.sin(3 * (i + e / 3) + t * 3), (i + e / 3 - 1.5) / 1.5 * wd, 0)) for e in range(4)])
            tails.append((col, grid(rows)))
        foot = end + Vector((0.012 + 0.010 * math.sin(2.6), dy, -0.004 - ln))
        fr = []
        for f in range(10):
            y = foot.y + (f / 9 - 0.5) * 2 * 0.0285
            fr.append(tube([Vector((foot.x, y, foot.z + 0.002)), Vector((foot.x + 0.001, y, foot.z - 0.012)), Vector((foot.x + 0.002 * math.sin(f * 2.1), y * 1.0 + 0.001 * math.sin(f * 5), foot.z - 0.026))], 0.0030, 2, 5))
        fr.append(tube([foot + Vector((0, -0.030, 0)), foot, foot + Vector((0, 0.030, 0))], 0.0036, 4, 6))
        tassels += fr
    code = []
    for name, col in (("rosso", "#cf2a2c"), ("bianco", "#f4f1f2"), ("verde", "#1f8f3f")):
        code.append(paint(add("coda_" + name, merge(*[b for n, b in tails + rosette if n == name]), ribbon_m), col))
    c1 = at0 + side * 0.0085
    nodo = paint(add("nodo", lathe([(0.0112, -0.003), (0.0112, 0.001), (0.0085, 0.0032), (0, 0.0042)], (c1.x, c1.z, -c1.y), (side.x, side.z, -side.y), 18), ribbon_m), "#1f8f3f")
    nappe = paint(add("nappe", merge(*tassels), gold), "#d6a545")
    hip = [*code, nodo, nappe]
    for o in [buttons, trims, *sash, cords_o]:
        weights(o, don, arm)
    drop(don)
    for o in hip:
        weights(o, body, arm, lambda c: {"Hips": 1.0})
    return objs + [buttons, trims, *sash, cords_o, *hip]


def outfit_divisa(body, arm):
    """Alta uniforme: giacca oliva, mostrine rosse, spalline con stelle e greca, nastrini, brevetti, tasche a soffietto."""
    wool, metal, gold = material("lana", 0.92), material("argento", 0.35, 0.6), material("oro", 0.35, 0.5)
    olive, light, dark = "#5f5236", "#695b3e", "#4a4029"
    objs, top, lapel, don = suit(body, arm, wool, olive, light, "#b3a67e", "#483d24", "#1d1712", 1.158, "#574b31")
    def chest(x, z, l=0.0):
        p, n, *_ = lapel.tree.ray_cast(P(x, z, 3), Vector((0, 1, 0)))
        if p is None:
            return top(x, z, l)
        n = n if n.y < 0 else -n
        return p + n * l, n
    over = topside(top)

    # Tasche: soffietto, cannone centrale, pattina a punta. Sotto, quelle grandi.
    cloth = []
    for s in (-1, 1):
        cx = s * 0.086
        cloth += [
            patch(top, rounded(cx - 0.036, cx + 0.036, 1.040, 1.150, 0.008), 0, 0.0030, 0.018),
            patch(top, rounded(cx - 0.011, cx + 0.011, 1.041, 1.140, 0.002, 1), 0.0026, 0.0022, 0.02),
            patch(top, [(cx - 0.0385, 1.163), (cx + 0.0385, 1.163), (cx + 0.0385, 1.128), (cx, 1.115), (cx - 0.0385, 1.128)], 0.0036, 0.0030, 0.014),
            patch(top, rounded(s * 0.078 - 0.042, s * 0.078 + 0.042, 0.848, 0.945, 0.010), 0, 0.0028, 0.02),
            patch(top, [(s * 0.078 - 0.0445, 0.955), (s * 0.078 + 0.0445, 0.955), (s * 0.078 + 0.0445, 0.920), (s * 0.078, 0.908), (s * 0.078 - 0.0445, 0.920)], 0.0034, 0.0030, 0.014),
        ]
    pockets = paint(add("tasche", merge(*cloth), wool), light)
    hollow(objs[0], [rounded(s * x - w, s * x + w, z0, z1, 0.008) for s in (-1, 1) for x, w, z0, z1 in ((0.086, 0.036, 1.040, 1.160), (0.078, 0.042, 0.848, 0.952))])
    lines = paint(add("filetti", merge(
        ribbon(top, [(-0.0035, 1.152), (-0.004, 1.03), (-0.004, 0.850)], 0.0014, -0.0006, 20, 0.0015),
        *[ribbon(chest, [(0.013, z), (0.018, z), (0.022, z)], 0.0011, 0, 3, 0.0012) for z in (1.128, 1.052, 0.976, 0.900)]), wool), dark)
    brass = [button(top, 0.004, z, 0.0105, 0.002) for z in (1.128, 1.052, 0.976, 0.900)]
    brass += [button(top, s * x, z, 0.0072, 0.0070) for s in (-1, 1) for x, z in ((0.086, 1.131), (0.078, 0.924))]
    brass += [star(*_lift(top(0.004, z, 0.002), 0.0022), 0.0062, 0.0014, 5) for z in (1.128, 1.052, 0.976, 0.900)]

    # Mostrine rosse con la stelletta sul colletto.
    tabs, backs, silver = [], [], []
    for s in (-1, 1):
        q = [(0.0755, 1.316), (0.1025, 1.313), (0.1020, 1.284), (0.0775, 1.2855)]
        w = [(0.0735, 1.318), (0.1045, 1.315), (0.1040, 1.282), (0.0755, 1.2835)]
        backs.append(patch(chest, [(s * x, z) for x, z in w][:: s], 0.0010, 0.0014, 0.006))
        tabs.append(patch(chest, [(s * x, z) for x, z in q][:: s], 0.0022, 0.0022, 0.006))
        p, n = chest(s * 0.0895, 1.2995, 0.0046)
        silver.append(star(p, n, 0.0085, 0.0022))

    # Spalline: tavoletta rigida, tre stelle, greca d'oro, bottone.
    boards, pipes = [], []
    for s in (-1, 1):
        poly = [(0.108, 0.038), (0.114, 0.018), (0.196, 0.010), (0.198, 0.066), (0.114, 0.058)]
        shape = [(s * x, y) for x, y in poly][:: s]
        boards.append(patch(over, shape, 0.001, 0.0050, 0.010))
        edge = outline(shape, 0.012)
        pipes.append(tube([over(q.x, q.y, 0.0050)[0] for q in edge + edge[:1]], 0.0016, 24, 4))
        for x in (0.134, 0.150, 0.166):
            p, n = over(s * x, 0.038, 0.0060)
            silver.append(star(p, n, 0.0085, 0.0028, spin=math.pi / 2 * s))
        brass.append(button(over, s * 0.1215, 0.038, 0.0055, 0.0062))
        for k in range(4):  # greca: intreccio di due onde
            pts = [over(s * (0.183 + 0.006 * math.sin(t * math.pi * 5 + k * math.pi / 2)), 0.018 + 0.040 * t, 0.0064)[0] for t in (i / 12 for i in range(13))]
            pipes.append(tube(pts, 0.0017, 18, 4)) if k % 2 == 0 else None

    # Brevetti da paracadutista: ali a tre penne e calotta a spicchi.
    def wings(x, z, k):
        out = []
        for s in (-1, 1):
            for l, (a, b, h) in enumerate(((0.0315, 0.0060, 0.0042), (0.0265, 0.0025, 0.0036), (0.0205, -0.0010, 0.0032))):
                q = [(0.003, b - h * 0.2), (0.010, b + h * 0.75), (a * 0.8, b + h * 0.9), (a, b + h * 0.55), (a * 0.86, b - h * 0.25), (0.010, b - h * 0.7)]
                out.append(patch(top, [(x + s * u * k, z + (v - 0.004) * k) for u, v in q][:: s], 0.0008 * (3 - l) * 0.7, 0.0016, 0.006))
        dome = [(-0.0085, 0.004), (-0.0080, 0.0085), (-0.0055, 0.0125), (0, 0.0145), (0.0055, 0.0125), (0.0080, 0.0085), (0.0085, 0.004), (0.0045, 0.0052), (0, 0.0040), (-0.0045, 0.0052)]
        out.append(patch(top, [(x + u * k, z + v * k) for u, v in dome[::-1]], 0.0015, 0.0034, 0.004))
        out += [tube([top(x + u * k, z + 0.0045 * k, 0.003)[0], top(x + u * 0.2 * k, z - 0.007 * k, 0.003)[0]], 0.0006 * k, 2, 4) for u in (-0.008, -0.003, 0.003, 0.008)]
        out.append(ball(top(x, z - 0.0080 * k, 0.002)[0], 0.0026 * k, 8, 6))
        return out
    silver += wings(-0.090, 1.181, 1.0) + wings(0.104, 1.250, 0.74)

    # Nastrini: una barretta per volta, tutte dallo stesso disegno.
    x0, z1, k = 0.047, 1.2385, 0.084 / 118
    area = (x0, x0 + 118 * k, z1 - 88 * k, z1)
    bars = [(74, 112, 1, 16), (37, 74, 18, 33), (75, 113, 18, 33), (0, 38, 36, 51), (39, 76, 36, 51), (77, 114, 36, 51), (0, 38, 53, 68), (39, 77, 53, 68), (78, 116, 53, 68), (1, 40, 71, 87), (41, 78, 71, 87), (79, 117, 71, 87)]
    ribbons = merge(*[patch(top, [(x0 + a * k, z1 - d * k), (x0 + b * k, z1 - d * k), (x0 + b * k, z1 - c * k), (x0 + a * k, z1 - c * k)], 0.0004, 0.0030, 0.012, uv=area) for a, b, c, d in bars])
    more = [
        pockets, lines, paint(add("bottoni", merge(*brass), gold), "#d9a53a"), paint(add("spalline", merge(*boards, *backs), wool), dark), paint(add("greca", merge(*pipes), gold), "#d9a53a"),
        paint(add("mostrine", merge(*tabs), material("smalto", 0.5)), "#c4202a"), paint(add("argenti", merge(*silver), metal), "#c9ccd4"),
        paint(add("nastrini", ribbons, image_material("stampa_nastrini", os.path.join(STAMPE, "stampa_nastrini.png"), 0.8)), "#ffffff"),
    ]
    for o in more:
        weights(o, don, arm)
    drop(don)
    return objs + more


def _lift(pn, h):
    return pn[0] + pn[1] * h, pn[1]


def outfit_misericordia(body, arm):
    """Giacca da soccorritore: giallo e blu, bande riflettenti, collo aperto con la cerniera, tasche, stemma."""
    nylon, jersey, rubber = material("nylon", 0.6), material("cotone", 0.9), material("gomma", 0.7)
    mirror, leather = material("rifrangente", 0.3, 0.5), material("cuoio", 0.35)
    navy, yellow, silver, black = "#16294b", "#e6e010", "#bcbcc8", "#24262e"
    base = mannequin(body, 0.0095, 10, 0.78, 1.40)
    vz, wide = 1.225, 0.066
    v = lambda z: wide * max(0.0, (z - vz) / 0.13) ** 0.85

    # Maglietta grigia: girocollo con la costina.
    tee = inflate(base.copy(), lambda w: 0.006)
    neckline = lambda x: 1.310 + 0.050 * min(1, abs(x) / 0.058) ** 2.2
    cut_field(tee, lambda w: min(v(w.co.z) + 0.03 - abs(w.co.x) if w.co.y < 0.03 else min(0.10 - radial(w.co), w.co.z - 1.315), (neckline(w.co.x) - w.co.z) if w.co.y < 0.03 else radial(w.co) - 0.060, w.co.z - 1.16))
    tee_o = paint(thin(add("maglietta", tee, jersey), 700), "#a9a9ad")
    skin = surface(tee_o)
    rib = paint(add("costina", ribbon(skin, [(x, neckline(x) - 0.004) for x in (-0.055, -0.045, -0.025, 0, 0.025, 0.045, 0.055)], 0.0055, 0.0004, 24, 0.0018), jersey), "#b3b3b7")

    coat = jacket(base, nylon, navy, vz, 0.845, 4100, 0.0195)
    # Lo scollo di jacket() è quello delle giacche eleganti: qui si riusa la stessa V, più corta.
    top = surface(coat)
    don = donor(coat, body, arm)

    # Pezze di colore, tagliate di netto.
    low_pocket = [(0.0125, 0.925), (0.018, 0.905), (0.034, 0.897), (0.090, 0.897), (0.106, 0.905), (0.113, 0.925), (0.115, 1.030), (0.110, 1.050), (0.094, 1.0625), (0.055, 1.0705), (0.0125, 1.0735)]
    arm_x, bx, hw = 0.160, 0.1125, 0.0165
    on_body, on_arm = (lambda c: abs(c.x) < arm_x), (lambda c: abs(c.x) >= arm_x)
    slant = lambda c: c.z - (1.272 + 0.10 * (abs(c.x) - 0.40))
    F = lambda dom, f: (lambda c: f(c) if dom(c) else 1.0)
    low_arm = lambda c: 0.352 < abs(c.x) < 0.468 and c.y < 0.04
    fields = [lambda c: abs(c.x) - arm_x, F(on_body, lambda c: abs(c.x) - bx + hw), F(on_body, lambda c: abs(c.x) - bx - hw)]
    fields += [F(on_body, lambda c, h=h: c.z - h) for h in (1.126, 1.080, 0.872)] + [F(lambda c: abs(c.x) < bx and c.y < 0.04, lambda c: c.z - 1.250)]
    fields += [F(on_arm, lambda c, h=h: abs(c.x) - h) for h in (0.300, 0.350, 0.470, 0.505)] + [F(low_arm, slant)]
    def which(c):
        x = abs(c.x)
        if x > arm_x:
            if x < 0.300: return "blu"
            if x < 0.350 or 0.470 < x < 0.505: return "banda"
            if x < 0.470: return "blu" if c.y < 0.04 and slant(c) < 0 else "giallo"
            return "blu"
        if c.z < 0.872: return "blu"
        if 1.080 < c.z < 1.126: return "banda"
        if c.z > 1.080 and abs(x - bx) < hw: return "banda"
        if c.z < 1.080: return "giallo"
        return "blu" if c.z < 1.250 and x < bx and c.y < 0.04 else "giallo"
    hollow(coat, [[(s * x, z) for x, z in low_pocket] for s in (-1, 1)])
    panels = regions(coat, "giacca", fields, which, {"blu": (nylon, navy, 0.0), "giallo": (nylon, yellow, 0.0), "banda": (mirror, silver, 0.0012)})

    # Cuciture e profili blu sulle spalle.
    over = topside(top)
    trim = [seam_ring(top, s * arm_x, 0.0012) for s in (-1, 1)]
    for s in (-1, 1):
        trim.append(tube([over(s * x, 0.006 + 0.02 * (x - 0.08) / 0.08, 0.0004)[0] for x in (0.078, 0.100, 0.122, 0.142, 0.160)], 0.0030, 16, 6))
    trims = paint(add("profili", merge(*trim), nylon), navy)

    # Collo alto, aperto e ribaltato davanti.
    U, gap, rows = 28, math.radians(33), []
    for j in range(U + 1):
        a = gap + (TAU - 2 * gap) * j / U
        near = smoothstep(math.radians(125), math.radians(42), min(a, TAU - a))
        side = 1 if a < math.pi else -1
        z1 = 1.412 - 0.040 * smoothstep(math.radians(95), gap, min(a, TAU - a))
        z0 = 1.350 - 0.028 * smoothstep(math.radians(95), gap, min(a, TAU - a))
        fall, out = 0.036 + 0.034 * near, 0.016 + 0.032 * near
        row = [Vector((math.sin(a) * 0.0640, NECK.y - math.cos(a) * 0.0640, z0)), Vector((math.sin(a) * 0.0655, NECK.y - math.cos(a) * 0.0655, (z0 + z1) / 2)), Vector((math.sin(a) * 0.0680, NECK.y - math.cos(a) * 0.0680, z1 - 0.004)), Vector((math.sin(a) * 0.0715, NECK.y - math.cos(a) * 0.0715, z1))]
        for t in (0.06, 0.25, 0.5, 0.75, 1.0):
            b = a + side * math.radians(16) * near * t
            r = 0.0745 + out * t**0.8
            q = Vector((math.sin(b) * r, NECK.y - math.cos(b) * r, z1 - 0.001 - fall * t))
            row.append(snap(top, q, 0.0045, True) if t > 0.2 else q)
        rows.append(row)
    collar = add("collo", grid(rows), nylon)
    apply(collar, ("SOLIDIFY", {"thickness": 0.0034, "offset": 1}))
    paint(collar, navy)

    # Cerniera: nastro scuro, denti, cursore; continua sui bordi aperti e sul collo.
    zipper, teeth = [ribbon(top, [(0, vz + 0.002), (0, 1.03), (0, 0.848)], 0.0075, 0.0002, 24, 0.0016)], []
    for i in range(36):
        z = vz - 0.003 - i * 0.0103
        teeth.append(_box(*top(0.0016 * (-1) ** i, z, 0.0026), (0.0042, 0.0042, 0.0022)))
    for s in (-1, 1):
        path = [top(s * v(z) + s * 0.002, z, 0.001)[0] for z in (vz, 1.240, 1.258, 1.278, 1.296)]
        row = rows[0] if s > 0 else rows[-1]
        path += [row[i] + Vector((-s * 0.001, -0.002, 0)) for i in (8, 7, 5, 4, 3)]
        zipper.append(tube(path, 0.0032, 30, 6))
        c = catmull(path, 17)
        teeth += [_box(p + Vector((-s * 0.0010, -0.0028, 0.0010)), Vector((0, -1, 0.3)), (0.0036, 0.0036, 0.0022)) for p in c[1:-1]]
    pull = [patch(top, rounded(-0.0075, 0.0075, vz - 0.024, vz - 0.004, 0.003, 2), 0.0036, 0.0036, 0.006), patch(top, rounded(-0.0042, 0.0042, vz - 0.046, vz - 0.022, 0.003, 2), 0.0036, 0.0030, 0.006)]

    # Taschino con cerniera, tasche basse curve, tasca sulla manica, patta gialla.
    dark, blue, gold = [patch(top, rounded(0.0215, 0.0415, 1.133, 1.243, 0.003, 2), 0, 0.0016, 0.012)], [], []
    dark.append(ribbon(top, [(0.0315, 1.236), (0.0315, 1.19), (0.0315, 1.140)], 0.0028, 0.0016, 14, 0.0016))
    pull += [patch(top, rounded(0.0275, 0.0355, 1.217, 1.237, 0.002, 2), 0.0026, 0.0034, 0.006)]
    for s in (-1, 1):
        shape = low_pocket
        blue.append(patch(top, chaikin([(s * x, z) for x, z in shape][:: s], 1), 0, 0.0024, 0.014))
        pts = [(s * 0.016, 1.066), (s * 0.055, 1.063), (s * 0.092, 1.055), (s * 0.107, 1.037)]
        dark.append(ribbon(top, pts, 0.0042, 0.0020, 16, 0.0022))
    front_arm = [(0.212, 1.246), (0.286, 1.246), (0.286, 1.312), (0.212, 1.312)]
    blue.append(patch(top, front_arm, 0.0, 0.0085, 0.02, 0.004))
    blue.append(patch(top, [(0.206, 1.246), (0.232, 1.243), (0.236, 1.28), (0.232, 1.316), (0.206, 1.313)], 0.0078, 0.0036, 0.010))
    gold.append(patch(top, [(0.044, 1.262), (0.088, 1.262), (0.088, 1.281), (0.044, 1.281)], 0, 0.0020, 0.010))
    stitch = [ribbon(top, [(0.0215 + e, 1.243), (0.0215 + e, 1.19), (0.0215 + e, 1.133)], 0.0005, 0.0012, 10, 0.0008) for e in (0.0, 0.020)]
    

    label = patch(top, [(-0.0945, 1.186), (-0.0135, 1.186), (-0.0135, 1.216), (-0.0945, 1.216)], 0.0008, 0.0026, 0.012, uv=(-0.0945, -0.0135, 1.186, 1.216))
    c = Vector((0.0730, 1.187))
    tri = [(c.x - 0.0285, c.y - 0.0225), (c.x + 0.0285, c.y - 0.0225), (c.x + 0.0310, c.y - 0.0160), (c.x + 0.0040, c.y + 0.0300), (c.x - 0.0040, c.y + 0.0300), (c.x - 0.0310, c.y - 0.0160)]
    crest = patch(top, tri, 0, 0.0028, 0.008, uv=(c.x - 0.0335, c.x + 0.0335, c.y - 0.0265, c.y + 0.0355))

    # Pantaloni blu con la banda, scarponi.
    legs = trousers(body, navy, nylon, crease=False, wide=0.004, tris=1700)
    F2 = [lambda w, h=h: w.z - h for h in (0.415, 0.370, 0.428, 0.357)]
    legs = regions(legs, "pantaloni", F2, lambda w: "banda" if 0.370 < w.z < 0.415 else "giallo" if 0.357 < w.z < 0.428 else "blu", {"blu": (nylon, navy, 0), "banda": (mirror, silver, 0.001), "giallo": (nylon, yellow, 0.0006)})
    objs = [tee_o, rib, *panels, trims, *legs, shoes(body, "#1f1f24", "#0c0c0e", leather)]
    objs += [
        paint(add("cerniera", merge(*zipper, *dark), rubber), black), paint(add("denti", merge(*teeth, *pull), material("piombo", 0.4, 0.5)), "#4a4d57"),
        paint(add("tasche_blu", merge(*blue), nylon), "#182d53"), paint(add("tasche_gialle", merge(*gold), nylon), yellow), paint(add("impunture", merge(*stitch), jersey), "#d8d060"),
        paint(add("etichetta", label, image_material("stampa_misericordia", os.path.join(STAMPE, "stampa_misericordia.png"), 0.7)), "#ffffff"),
        paint(add("stemma", crest, image_material("stampa_stemma", os.path.join(STAMPE, "stampa_stemma.png"), 0.6)), "#ffffff"),
    ]
    for o in objs:
        weights(o, body if o.name.split(".")[0].split("_")[0] in ("maglietta", "costina", "pantaloni", "scarpe") else don, arm)
    drop(don)
    weights(collar, body, arm, collar_weights)
    return objs + [collar]


def _box(p, n, size):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.transform(bm, matrix=frame(p, n) @ Matrix.Diagonal((*size, 1)), verts=bm.verts)
    return bm


# ---------------------------------------------------------------- capi larghi: volumi uniti, teli, fettucce


def solid(sections, n=40):
    """Volume chiuso da sezioni ellittiche orizzontali (z, x, y, mezza larghezza, mezza profondità)."""
    return cap(grid([[Vector((cx + math.sin(TAU * j / n) * hx, cy - math.cos(TAU * j / n) * hy, z)) for j in range(n)] for z, cx, cy, hx, hy in sections], close_u=True), m=n)


def solid_x(sections, n=28):
    """Come solid(), ma lungo il braccio: sezioni (x, y, z, mezza profondità, mezza altezza)."""
    return cap(grid([[Vector((x, cy + math.cos(TAU * j / n) * hy, cz + math.sin(TAU * j / n) * hz)) for j in range(n)] for x, cy, cz, hy, hz in sections], close_u=True), m=n)


def mass(body, solids, voxel=0.009, smooth=8):
    """Corpo e volumi fusi in una superficie sola: base per toghe, tuniche e tutone."""
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.transform(body.matrix_world)
    whole = merge(bm, *solids)
    me = bpy.data.meshes.new("massa")
    whole.to_mesh(me)
    whole.free()
    o = bpy.data.objects.new("massa", me)
    bpy.context.scene.collection.objects.link(o)
    apply(o, ("REMESH", {"mode": "VOXEL", "voxel_size": voxel}), ("SMOOTH", {"factor": 0.5, "iterations": smooth}))
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.objects.remove(o)
    bm.normal_update()
    return bm


def tape(tree, pts, half, lift=0.0, n=30, thick=0.002, closed=False, uv=None, cross=(-1, -0.94, -0.4, 0.4, 0.94, 1)):
    """Fettuccia che segue la stoffa in ogni direzione. `half`: numero o funzione di t. `uv`: metri per ripetizione della stampa."""
    c = catmull(pts, n)
    if closed:
        c = [Vector(p) for p in pts]
        n = len(c) - 1
    c = [tree.find_nearest(p)[:2] for p in c]
    hw = half if callable(half) else (lambda t: half)
    rows, along = [], [0.0]
    for i, (p, nr) in enumerate(c):
        a, b = c[(i + 1) % (n + 1) if closed else min(n, i + 1)][0], c[i - 1 if closed else max(0, i - 1)][0]
        s = (a - b).cross(nr).normalized()
        row = []
        for k in cross:
            q, qn, *_ = tree.find_nearest(p + s * hw(i / n) * k)
            row.append(q + (qn + nr).normalized() * (lift + (0 if abs(k) == 1 else thick)))
        rows.append(row)
        if i:
            along.append(along[-1] + (p - c[i - 1][0]).length)
    bm = grid(rows, close_v=closed)
    if uv:
        lay = bm.loops.layers.uv.new("UVMap")
        bm.verts.index_update()
        m = len(cross)
        for f in bm.faces:
            for l in f.loops:
                i, j = divmod(l.vert.index, m)
                l[lay].uv = ((cross[j] + 1) / 2, along[i] / uv)
    return bm


def robe_weights(c, split=0.05):
    """Telo lungo: vita sul bacino, poi la coscia del suo lato, sotto il ginocchio la gamba (seduti pende dalle ginocchia)."""
    t, k, l = smoothstep(0.94, 0.79, c.z), smoothstep(0.55, 0.42, c.z), smoothstep(-split, split, c.x)
    up = {"Hips": 1 - t}
    if c.z > 0.94:
        a, b = smoothstep(0.94, 1.04, c.z), smoothstep(1.05, 1.15, c.z)
        up = {"Hips": 1 - a, "Spine02": a * (1 - b), "Spine01": a * b}
    out = {**up, "LeftUpLeg": t * (1 - k) * l, "RightUpLeg": t * (1 - k) * (1 - l), "LeftLeg": t * k * l, "RightLeg": t * k * (1 - l)}
    return {b: w for b, w in out.items() if w > 0.004}


def hang(o, body, arm, lo=0.96, hi=1.10, extra=None):
    """Pesi del corpo in alto e del telo in basso (`lo`..`hi` = fascia di passaggio, `extra(co)` = quanto vale lì)."""
    weights(o, body, arm)
    names = {g.index: g.name for g in o.vertex_groups}
    for v in o.data.vertices:
        m = smoothstep(hi, lo, v.co.z) * (extra(v.co) if extra else 1.0) if abs(v.co.x) < 0.42 else 0.0
        if m <= 0:
            continue
        mix = {names[g.group]: g.weight * (1 - m) for g in v.groups}
        for b, w in robe_weights(v.co).items():
            mix[b] = mix.get(b, 0) + w * m
        best = sorted(mix.items(), key=lambda i: -i[1])[:4]
        tot = sum(w for _, w in best)
        for g in o.vertex_groups:
            g.remove([v.index])
        for b, w in best:
            o.vertex_groups[b].add([v.index], w / tot, "REPLACE")
    return o


FIANCO = lambda c: smoothstep(-0.01, 0.05, c.y)  # davanti restano i pesi del corpo: il telo segue i calzoni


def grembo(objs, front, body, aria=0.004, basso=(0.12, 0.42), alto=(0.90, 1.0), cy=0.03, sopra=0.0):
    """Seduti, il davanti di gonne e cappotti diventa il grembo: lo si schiaccia verso le cosce, così le mani ci si appoggiano.
    `sopra` = quanto alzare ciò che è cucito sul telo, perché schiacciandosi non ci affondi."""
    def profilo(o):
        rows = {}
        for v in o.data.vertices:
            c = o.matrix_world @ v.co
            if abs(c.x) < 0.17 and 0.40 < c.z < 1.06:
                k = round(c.z / 0.03)
                rows[k] = min(rows.get(k, 0.0), c.y)
        ks = sorted(rows)
        rows = {k: sum(rows[q] for q in ks if abs(q - k) < 3) / sum(1 for q in ks if abs(q - k) < 3) for k in ks}
        return lambda z: rows[min(ks, key=lambda k: abs(k - z / 0.03))]
    telo_, coscia = profilo(front), profilo(body)
    for o in objs:
        for v in o.data.vertices:
            c = v.co
            m = smoothstep(basso[0], basso[1], c.z) * smoothstep(alto[1], alto[0], c.z)
            if c.y < cy and m > 0:
                # Interpolato tra le quote vicine: niente gradini.
                f = lambda p: sum(p(c.z + d) for d in (-0.02, -0.01, 0, 0.01, 0.02)) / 5
                k = min(1.0, (cy - f(coscia) + aria) / max(1e-3, cy - f(telo_)))
                c.y = cy + (c.y - cy) * (1 + (k - 1) * m) - sopra * m * smoothstep(cy, cy - 0.04, c.y)
        o.data.update()


def togli_cosce(o, via=lambda c: c.z > 0.42):
    """Sotto il telo le cosce non si vedono: tolte dove `via(co)`, non possono bucarlo."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if via(f.calc_center_median())], context="FACES")
    bm.to_mesh(o.data)
    bm.free()


def theta(c, cy=0.03):
    return math.atan2(c.x, -(c.y - cy))


def outfit_giudice(body, arm):
    """Toga di velluto bordeaux a pieghe, sprone e bande ricamate, colletto alto, jabot di pizzo a due balze."""
    velvet, silk, linen, leather = material("velluto", 0.8), material("raso", 0.45), material("lino", 0.9), material("cuoio", 0.35)
    embroid = image_material("stampa_ricamo", os.path.join(STAMPE, "stampa_ricamo.png"), 0.75)
    lace_m = image_material("stampa_pizzo", os.path.join(STAMPE, "stampa_pizzo.png"), 0.9)
    wine, deep, black, white = "#4a1024", "#35091a", "#1d1a1c", "#f5f2f4"
    skirt = solid([(1.19, 0, 0.03, 0.135, 0.085), (1.08, 0, 0.028, 0.148, 0.108), (0.92, 0, 0.026, 0.168, 0.128), (0.70, 0, 0.028, 0.190, 0.146), (0.40, 0, 0.034, 0.212, 0.166), (0.09, 0, 0.040, 0.228, 0.186)])
    arms = [solid_x([(s * x, 0.037, z, a, b) for x, z, a, b in ((0.150, 1.268, 0.056, 0.066), (0.28, 1.262, 0.058, 0.070), (0.42, 1.255, 0.062, 0.078), (0.62, 1.243, 0.071, 0.096))]) for s in (-1, 1)]
    bm = mass(body, [skirt, *arms], 0.0078, 7)
    yoke = 1.240
    def d(v):
        c = v.co
        x, a = abs(c.x), theta(c)
        s = smoothstep(0.155, 0.20, x) if c.z > 1.12 else 0
        below = smoothstep(yoke + 0.004, yoke - 0.03, c.z) * (1 - s)
        calm = smoothstep(0.050, 0.066, x) if c.y < 0.03 else 1
        wave = math.cos(a * 27 + 0.8 * noise.noise(Vector((a * 2, 0, c.z * 2.2)))) * lerp_table([(0.09, 0.0125), (0.6, 0.0100), (1.0, 0.0062), (1.22, 0.0042)], c.z)
        b = math.atan2(c.z - 1.26, c.y - 0.037)
        arm_wave = math.cos(b * 9 + 0.6 * math.sin(x * 14)) * (0.0015 + 0.0060 * smoothstep(0.22, 0.56, x)) * smoothstep(0.17, 0.24, x)
        return 0.0125 + 0.004 * below + wave * below * calm + s * (0.002 + arm_wave)
    inflate(bm, d)
    def edge(v):
        c = v.co
        return min(c.z - 0.105, 0.574 - abs(c.x), radial(c) - 0.0635 if c.z > 1.28 else 1, 1.39 - c.z)
    cut_field(bm, edge)
    robe = thin(add("toga", bm, velvet), 7900)
    top = surface(robe)
    hem(robe, 0.005, 0.020)
    paint(robe, lambda c, n: srgb(wine if n.z > -0.2 else deep))

    # Bande ricamate: davanti ai lati dell'abbottonatura, bordo dello sprone, spalle, polsi, orlo.
    T, bands = top.tree, []
    for s in (-1, 1):
        bands.append(tape(T, [(s * 0.036, top(s * 0.036, z)[0].y, z) for z in (1.325, 1.24, 1.10, 0.90, 0.65, 0.40, 0.125)], 0.0150, 0.0008, 46, 0.0024, uv=0.12))
        bands.append(tape(T, [(s * x, top(s * x, yoke)[0].y, yoke + 0.002) for x in (0.052, 0.080, 0.110, 0.138)], 0.0125, 0.0010, 14, 0.0024, uv=0.10))
        q = [T.find_nearest(Vector((s * x, y, z)))[0] for x, y, z in ((0.146, -0.055, 1.232), (0.150, -0.03, 1.290), (0.150, 0.005, 1.345), (0.150, 0.045, 1.36), (0.150, 0.085, 1.34), (0.150, 0.12, 1.29), (0.146, 0.13, 1.232))]
        bands.append(tape(T, q, 0.0135, 0.0014, 30, 0.0024, uv=0.108))
        ring = [T.ray_cast(Vector((s * 0.556, 0.037, 1.246)) + Vector((0, math.cos(a), math.sin(a))) * 0.3, -Vector((0, math.cos(a), math.sin(a))))[0] for a in (TAU * j / 36 for j in range(37))]
        bands.append(tape(T, ring, 0.0150, 0.0008, 40, 0.0022, uv=0.12))
    back = backside(top)
    bands.append(tape(T, [back(x, yoke)[0] for x in (-0.146, -0.07, 0, 0.07, 0.146)], 0.0125, 0.0010, 24, 0.0024, uv=0.10))
    ricami = paint(add("ricami", merge(*bands), embroid), "#ffffff")

    # Colletto alto ricamato, aperto davanti.
    U, gap, rows = 30, math.radians(34), []
    for j in range(U + 1):
        a = gap + (TAU - 2 * gap) * j / U
        f = (1 + math.cos(a)) / 2
        rows.append([Vector((math.sin(a) * r, NECK.y - math.cos(a) * r, z)) for r, z in ((0.0690, 1.335 - 0.022 * f), (0.0700, 1.365), (0.0725, 1.395 - 0.004 * f), (0.0738, 1.407 - 0.006 * f))])
    cb = grid(rows)
    lay = cb.loops.layers.uv.new("UVMap")
    cb.verts.index_update()
    for fc in cb.faces:
        for l in fc.loops:
            i, j = divmod(l.vert.index, 4)
            l[lay].uv = ((0.06, 0.4, 0.8, 0.94)[j], i / U * 3)
    collar = add("colletto_toga", cb, embroid)
    apply(collar, ("SOLIDIFY", {"thickness": 0.0042, "offset": 1}))
    paint(collar, "#ffffff")

    # Fascia bianca al collo, a pieghe orizzontali.
    rows = []
    for i in range(15):
        t = i / 14
        rows.append([Vector((math.sin(a) * r, NECK.y - math.cos(a) * r * 1.03, 1.318 + 0.074 * t + 0.0022 * math.sin(a * 2 + i))) for a in (TAU * j / 30 for j in range(30)) for r in (0.0588 + 0.0024 * math.cos(t * TAU * 3.5 + 0.5 * math.sin(a)) - 0.004 * (i in (0, 14)),)])
    stock = paint(add("fascia_collo", grid(rows, close_u=True), linen), white)

    # Jabot: due balze a ventaglio, orlo di pizzo a smerli.
    cloth, trims = [], []
    def flounce(z0, z1, w0, w1, y0, y1, pleat, n=48, side=1):
        def at(u, t):
            fan = math.sin(math.pi / 2 * min(1, t * 1.15))
            x = u * (w0 + (w1 - w0) * (0.25 * t + 0.75 * fan * t**0.5))
            wave = math.cos(u * math.pi * pleat) * (0.0020 + 0.0085 * t)
            z = z0 + (z1 - z0) * t + 0.020 * t * u * u - 0.0035 * t * math.cos(u * math.pi * pleat)
            scallop = 0.0055 * abs(math.sin(u * math.pi * 4)) * smoothstep(0.9, 1.0, t)
            return Vector((x, y0 + (y1 - y0) * t + 0.030 * (u * u) * t - wave - 0.004 * math.sin(math.pi * t), z - scallop))
        us = [-1 + 2 * j / n for j in range(n + 1)]
        cloth.append(grid([[at(u, t) for u in us] for t in (0, 0.12, 0.28, 0.46, 0.62, 0.74)]))
        g = grid([[at(u, t) + Vector((0, -0.0004, 0)) for u in us] for t in (0.72, 0.80, 0.90, 1.0)])
        uv = g.loops.layers.uv.new("UVMap")
        g.verts.index_update()
        for fc in g.faces:
            for l in fc.loops:
                i, j = divmod(l.vert.index, n + 1)
                l[uv].uv = (j / n, (1, 0.7, 0.35, 0.0)[i])
        trims.append(g)
    ch = top(0, 1.20)[0].y
    flounce(1.228, 1.092, 0.050, 0.086, ch - 0.010, ch - 0.020, 7)
    flounce(1.334, 1.180, 0.018, 0.091, -0.046, ch - 0.034, 7)
    jabot = add("jabot", merge(*cloth), linen)
    lace = add("pizzo", merge(*trims), lace_m)
    for o in (jabot, lace):
        paint(o, white if o is jabot else "#ffffff")
    knot = paint(add("nodo", ball(Vector((0, -0.043, 1.333)), 0.0205, 14, 8, 0.62), linen), white)

    buttons = paint(add("bottoni", merge(*[button(top, 0, z, 0.0085) for z in (1.050, 0.985, 0.920, 0.855, 0.790, 0.725)]), silk), "#7a2039")
    line = paint(add("abbottonatura", ribbon(top, [(0.011, z) for z in (1.30, 1.1, 0.9, 0.6, 0.3, 0.115)], 0.0012, -0.0004, 40, 0.0016), velvet), deep)
    prof = [(0.45, 0.030), (0.545, 0.0365), (0.583, 0.0365), (0.586, 0.0350), (0.584, 0.0325), (0.572, 0.0315)]
    cuffs = paint(add("polsini", merge(*[grid([[Vector((s * x, 0.036 + math.cos(a) * k * 1.12, 1.279 + math.sin(a) * k * 0.98)) for a in (TAU * j / 20 for j in range(20))] for x, k in prof], close_u=True) for s in (-1, 1)]), linen), white)
    # Fondo scuro dentro le maniche: da fuori non si vede il vuoto.
    fund = paint(add("fondo", merge(*[grid([[Vector((s * x, 0.037 + math.cos(a) * k, 1.250 + math.sin(a) * k * 1.2)) for a in (TAU * j / 16 for j in range(16))] for x, k in ((0.50, 0.066), (0.46, 0.030), (0.459, 0.0003))], close_u=True) for s in (-1, 1)]), velvet), deep)
    legs = trousers(body, "#1f1c20", material("lana", 0.92), tris=1100)
    feet = shoes(body, "#1c1a1d", "#0c0b0d", leather, 1200)

    grembo((ricami, buttons), robe, body, sopra=0.0055)
    grembo((line,), robe, body, sopra=0.0030)
    grembo((robe,), robe, body)
    togli_cosce(legs)
    hang(robe, body, arm)
    don = donor(robe, body, arm, 3)
    hang(don, body, arm)
    for o in (ricami, buttons, line):
        weights(o, don, arm)
    drop(don)
    for o in (cuffs, fund, legs, feet):
        weights(o, body, arm)
    for o in (stock, collar):
        weights(o, body, arm, collar_weights)
    for o in (jabot, lace, knot):
        weights(o, body, arm, lambda c: {"Spine": 1.0} if c.z > 1.2 else {"Spine": smoothstep(1.06, 1.2, c.z) + 1e-4, "Spine01": 1 - smoothstep(1.06, 1.2, c.z)})
    return [robe, ricami, line, buttons, collar, stock, jabot, lace, knot, cuffs, fund, legs, feet]


def outfit_boia(body, arm):
    """Boia: tunica di cuoio consunta con lacci e spallacci, cappuccio calato sul collo, maniche nere, bracciali, stivali."""
    leather, wool, iron = material("cuoio_boia", 0.62), material("panno", 0.95), material("ferro", 0.4, 0.6)
    hide, worn, edge_c, black, cowl_c = "#352b28", "#5c4a40", "#483a33", "#242327", "#1f1e22"

    # Maniche di panno nero (il busto sta sotto la tunica).
    base = mannequin(body, 0.0095, 10, 0.78, 1.40)
    cloth = inflate(base.copy(), lambda v: 0.0125 + 0.005 * smoothstep(0.24, 0.40, abs(v.co.x)) + creases(v.co, 1.5))
    cut_field(cloth, lambda v: min(0.572 - abs(v.co.x), abs(v.co.x) - 0.118, 1.38 - v.co.z))
    sleeves = add("maniche", cloth, wool)
    paint(hem(thin(sleeves, 1900)), black)
    arm_s = surface(sleeves)

    # Tunica: gonna corta strappata in fondo.
    skirt = solid([(1.16, 0, 0.028, 0.128, 0.080), (1.00, 0, 0.026, 0.132, 0.094), (0.92, 0, 0.026, 0.142, 0.098), (0.75, 0, 0.032, 0.164, 0.112), (0.58, 0, 0.036, 0.176, 0.120)])
    bm = mass(body, [skirt], 0.0085, 8)
    def d(v):
        c, a = v.co, theta(v.co)
        low = smoothstep(0.93, 0.80, c.z)
        return 0.0185 - 0.004 * gauss(c.z, 0.955, 0.03) + low * math.cos(a * 11 + 2 * noise.noise(Vector((a * 1.5, 0, c.z * 3)))) * 0.0055 + noise.noise(c * 22) * 0.0022
    inflate(bm, d)
    def edge(v):
        c, a = v.co, theta(v.co)
        ragged = 0.655 + 0.016 * noise.noise(Vector((a * 5, 3, 0))) + 0.012 * abs(noise.noise(Vector((a * 15, 7, 0))))
        slit = 1.0  # spacco davanti, in basso
        if c.y < 0.02 and c.z < 0.80:
            slit = abs(c.x + 0.004) - 0.10 * (0.80 - c.z) * (1 + 0.3 * noise.noise(c * 30))
        hole = lerp_table([(1.150, 0.30), (1.186, 0.182), (1.24, 0.166), (1.38, 0.162)], c.z) - abs(c.x)
        return min(c.z - ragged, hole, radial(c) - 0.088 if c.z > 1.28 else 1, 1.385 - c.z, slit)
    cut_field(bm, edge)
    tunic = thin(add("tunica", bm, leather), 3600)
    top = surface(tunic)
    hem(tunic, 0.006, 0.012)
    def aged(c, n):
        q = Vector((c.x, c.z, c.y))
        k = smoothstep(0.18, 0.55, noise.fractal(q * 11 + Vector((3, 1, 7)), 0.9, 2.1, 3)) * 0.75
        k = max(k, 0.8 * smoothstep(0.70, 0.655, c.y))
        a, b = srgb(hide), srgb(worn)
        return [a[i] + (b[i] - a[i]) * k for i in range(3)]
    paint(tunic, aged)
    T = top.tree

    # Spallacci: striscia di cuoio attorno al giromanica, con le borchie; bordo cucito.
    straps, rivets, rough = [], [], []
    for s in (-1, 1):
        def ring_at(x, a):
            c, u = Vector((s * x, 0.035, 1.272)), Vector((0, -math.cos(a), math.sin(a)))
            return T.ray_cast(c + u * 0.4, -u)[0]
        loop = [ring_at(0.147, a) for a in (math.radians(-35 + 250 * j / 24) for j in range(25))]
        straps.append(tape(T, loop, lambda t: 0.0135 + 0.0015 * math.sin(t * 40), 0.0010, 40, 0.0042))
        for deg in (8, 28, 48, 132, 152, 172):
            for dx in (-0.006, 0.006):
                p = ring_at(0.147 + dx, math.radians(deg))
                p, n, *_ = T.find_nearest(p)
                q = p + n * 0.0048
                rivets.append(lathe([(0.0036, -0.001), (0.0034, 0.0008), (0.0020, 0.0022), (0, 0.0026)], (q.x, q.z, -q.y), (n.x, n.z, -n.y), 6))

    # Pettorina con occhielli e lacci incrociati.
    panel = [(-0.030, 1.255), (0.030, 1.255), (0.027, 1.15), (0.020, 1.045), (0.013, 1.036), (-0.013, 1.036), (-0.020, 1.045), (-0.027, 1.15)]
    straps.append(patch(top, panel, 0.0004, 0.0034, 0.012))
    gap = paint(add("fessura", patch(top, [(-0.0105, 1.235), (0.0105, 1.235), (0.0085, 1.10), (0, 1.066), (-0.0085, 1.10)], 0.0040, 0.0008, 0.012), wool), "#151316")
    cords, eyes = [], [(1.222, 0.0185), (1.188, 0.0180), (1.154, 0.0172), (1.120, 0.0160), (1.088, 0.0145)]
    for z, x in eyes:
        for s in (-1, 1):
            p, n = top(s * x, z, 0.0040)
            rivets.append(lathe([(0.0024, 0.0), (0.0040, 0.0004), (0.0042, 0.0014), (0.0026, 0.0016), (0.0024, 0.0)], (p.x, p.z, -p.y), (n.x, n.z, -n.y), 9))
    for (z0, x0), (z1, x1) in zip(eyes, eyes[1:]):
        for s, h in ((-1, 0.0075), (1, 0.0092)):
            cords.append(tube([top(s * x0, z0, 0.0050)[0], top(0, (z0 + z1) / 2, h)[0], top(-s * x1, z1, 0.0050)[0]], 0.0019, 6, 5))
    for s, l in ((-1, 0.118), (1, 0.135)):
        cords.append(tube([top(s * 0.018, 1.224, 0.0055)[0], top(s * 0.031, 1.214, 0.0062)[0], top(s * 0.037, 1.17, 0.0055)[0], top(s * 0.035, 1.224 - l, 0.0055)[0]], 0.0019, 12, 5))
    lacci = paint(add("lacci", merge(*cords), leather), "#171416")

    # Toppe, tagli e cuciture grosse.
    patches = []
    for proj, poly in (
        (top, [(0.062, 1.105), (0.108, 1.118), (0.112, 1.075), (0.088, 1.060), (0.060, 1.072)]), (top, [(-0.105, 0.86), (-0.060, 0.875), (-0.052, 0.83), (-0.082, 0.808), (-0.110, 0.825)]),
        (backside(top), [(-0.02, 1.16), (0.045, 1.175), (0.055, 1.115), (0.012, 1.10), (-0.022, 1.12)])):
        patches.append(patch(proj, chaikin(poly, 1), 0.0002, 0.0024, 0.012))
        c = sum((Vector(q) for q in poly), Vector((0, 0))) / len(poly)
        for q in outline(poly, 0.015):
            a, b = c + (q - c) * 0.90, c + (q - c) * 1.13
            rough.append(tube([proj(a.x, a.y, 0.0032)[0], proj((a.x + b.x) / 2, (a.y + b.y) / 2, 0.0036)[0], proj(b.x, b.y, 0.0012)[0]], 0.0010, 2, 3))
    toppe = paint(add("toppe", merge(*patches), leather), worn)
    slits, lips = [], []
    for x, z, ln, tilt in ((-0.088, 1.150, 0.030, 0.35), (-0.075, 1.035, 0.024, -0.3), (0.096, 1.012, 0.026, 0.5), (0.070, 0.845, 0.028, -0.2)):
        def leaf(k, m=1):
            return [(x + math.sin(tilt) * t * ln * m + math.cos(tilt) * w * k, z + math.cos(tilt) * t * ln * m - math.sin(tilt) * w * k) for t, w in ((-0.5, 0), (-0.2, 0.0032), (0.15, 0.0036), (0.5, 0), (0.12, -0.0030), (-0.25, -0.0036))]
        lips.append(patch(top, leaf(1.9, 1.2), 0.0, 0.0014, 0.01))
        slits.append(patch(top, leaf(1.0), 0.0012, 0.0012, 0.01))
    lembi = paint(add("lembi", merge(*lips), leather), "#6b574b")
    tagli = paint(add("tagli", merge(*slits), wool), "#100e10")

    # Cinturone con la fibbia.
    ring = section(top, 0.955, 0.0, 48)
    belt = [tape(T, [p for p, _ in ring], 0.0190, 0.0010, 48, 0.0046, closed=True)]
    q, qn = top(0, 0.955, 0.0060)
    m = frame(q, qn)
    bk = [m @ Vector((x, y, 0.002)) for x, y in ((-0.025, -0.022), (0.025, -0.022), (0.025, 0.022), (-0.025, 0.022))]
    buckle = [tube([bk[i].lerp(bk[(i + 1) % 4], t) for t in (0, 0.5, 1)], 0.0036, 2, 6) for i in range(4)] + [tube([m @ Vector((-0.024, 0, 0.004)), m @ Vector((0, 0, 0.0055)), m @ Vector((0.027, 0, 0.005))], 0.0026, 3, 6)]
    tip = [patch(top, [(0.030, 0.965), (0.050, 0.962), (0.055, 0.88), (0.045, 0.868), (0.034, 0.88)], 0.0042, 0.0036, 0.014)]
    cinta = paint(add("cinturone", merge(*belt, *tip), leather), "#1b1718")

    # Bracciali di cuoio allacciati.
    br = inflate(base.copy(), lambda v: 0.0205)
    cut_field(br, lambda v: min(abs(v.co.x) - (0.435 + 0.004 * math.sin(v.co.y * 200)), 0.560 - abs(v.co.x)))
    guards = hem(thin(add("bracciali", br, leather), 700), 0.005, 0.006)
    G = surface(guards)
    paint(guards, aged)
    wraps = [strip(section(G, 0, 0.0002, 16, x=s * x), 0.0042, 0.0026, True) for s in (-1, 1) for x in (0.455, 0.498, 0.541)]
    cinghie = paint(add("cinghie", merge(*wraps), leather), "#1b1718")
    borchie = paint(add("borchie", merge(*rivets, *buckle), iron), "#8d8a8c")
    bordi = paint(add("bordi", merge(*straps), leather), edge_c)
    spago = paint(add("spago", merge(*rough), wool), "#a08b72")

    # Cappuccio calato: anelli di stoffa che ricadono, a punta davanti, col sacco dietro.
    U, R = 48, 24
    def cowl(a, t):
        f, side = smoothstep(-0.35, 1, math.cos(a)), math.sin(a) ** 2
        back_ = smoothstep(-0.35, 1, -math.cos(a))
        keys = [  # (raggio, quota) dal bordo interno alla spalla
            (0.0615, 1.345 - 0.020 * f), (0.070 + 0.010 * side, 1.385 - 0.060 * f**1.5 + 0.004 * back_), (0.088 + 0.018 * side, 1.408 - 0.082 * f**1.3 - 0.004 * back_), (0.108 + 0.014 * side + 0.014 * back_, 1.392 - 0.080 * f + 0.004 * back_),
            (0.119 + 0.010 * side + 0.022 * back_, 1.362 - 0.075 * f - 0.006 * back_), (0.124 + 0.004 * side + 0.020 * back_, 1.330 - 0.078 * f - 0.020 * back_), (0.126 + 0.002 * side + 0.010 * back_, 1.312 - 0.086 * f - 0.060 * back_), (0.122 + 0.005 * side - 0.006 * back_, 1.300 - 0.088 * f - 0.085 * back_)]
        r, z = catmull([Vector((x, y, 0)) for x, y in keys], R)[round(t * R)][:2]
        # Pieghe a festone: più strette sui lati, dove la stoffa si raccoglie.
        w = smoothstep(0.16, 0.34, t) * smoothstep(1.03, 0.88, t)
        ph = t * 25 + 4.5 * side + 1.6 * noise.noise(Vector((math.sin(a) * 2, math.cos(a) * 2, 5)))
        z += w * 0.0055 * math.sin(ph)
        r += w * (0.0085 * math.cos(ph) + 0.0040 * noise.noise(Vector((math.sin(a) * 5, math.cos(a) * 5, t * 3))))
        return r, z, w * math.cos(ph)
    rows, shade = [], []
    for i in range(R + 1):
        row = []
        for j in range(U):
            a = TAU * j / U
            r, z, h = cowl(a, i / R)
            p = Vector((math.sin(a) * r, NECK.y - math.cos(a) * r, z))
            if i > R * 0.45:
                p = snap(top, p, 0.0055 if i < R else 0.0015, True)
            row.append(p)
            shade.append(h)
        rows.append(row)
    hood = add("cappuccio", grid(rows, close_u=True), wool)
    it = iter(shade)
    paint(hood, lambda c, n: (lambda h: [k * h for k in srgb(cowl_c)])(1.25 + 0.65 * next(it)))

    legs = trousers(body, "#201f23", wool, crease=False, wide=0.003, tris=900)
    bt = mannequin(body, 0.0075, 4, -0.02, 0.42)
    inflate(bt, lambda v: 0.0035 + 0.0085 * smoothstep(0.10, 0.18, v.co.z) + 0.003 * smoothstep(0.30, 0.37, v.co.z) + 0.0028 * math.sin(v.co.z * 130 + 9 * v.co.y) * gauss(v.co.z, 0.17, 0.05))
    cut_field(bt, lambda v: 0.375 - v.co.z)
    boots = hem(thin(add("stivali", bt, leather), 1700), 0.005, 0.010)
    paint(boots, lambda c, n: srgb("#0e0c0d") if c.y < 0.018 else srgb("#2b2220"))

    grembo((gap, lacci, toppe, lembi, tagli, bordi, spago, tunic), tunic, legs, 0.022, basso=(0.30, 0.40))
    togli_cosce(legs, lambda c: c.z > 0.85 or c.z > 0.705 and abs(c.x) > 0.10 * (0.80 - c.z) + 0.035 and c.y < 0.06)
    hang(tunic, body, arm, extra=FIANCO)
    don = donor(tunic, body, arm, 3)
    hang(don, body, arm, extra=FIANCO)
    for o in (gap, lacci, toppe, lembi, tagli, cinta, bordi, spago):
        weights(o, don, arm)
    drop(don)
    don = donor(sleeves, body, arm, 2)
    for o in (sleeves, legs, boots, guards):
        weights(o, body, arm)
    weights(cinghie, don, arm)
    drop(don)
    weights(borchie, tunic, arm)
    weights(hood, body, arm, lambda c: {"Spine": 1 - 0.30 * smoothstep(1.35, 1.41, c.z), "neck": 0.30 * smoothstep(1.35, 1.41, c.z) + 1e-4})
    return [tunic, sleeves, hood, bordi, gap, lacci, toppe, lembi, tagli, spago, cinta, borchie, guards, cinghie, legs, boots]


def star_ring(rows, spikes, per=6, phase=0.0):
    """Falda a punte: righe (punto(a, s), ...) con s = 1 sulla punta e 0 nell'incavo."""
    n = spikes * per
    out = []
    for f in rows:
        row = []
        for j in range(n):
            u = (j / per) % 1
            row.append(f(TAU * j / n + phase, abs(2 * u - 1)))
        out.append(row)
    return grid(out, close_u=True)


def outfit_albero_natale(body, arm):
    """Albero di Natale: sei falde di feltro a punte, palline, stelle, festone; maniche verdi, gambe-tronco e stivaletti."""
    felt, bark, shiny, foil, gold_m = material("feltro", 0.97), material("corteccia", 0.95), material("vetro_natale", 0.16, 0.2), material("stagnola", 0.32, 0.15), material("oro", 0.35, 0.5)
    green, dark = "#1f7d31", "#155c24"
    rnd = random.Random(12)
    # (quota in alto, raggio dentro, quota delle punte, mezza larghezza, mezza profondità, punte, fase)
    tiers = [
        (1.374, 0.072, 1.300, 0.212, 0.166, 8, 0.0), (1.340, 0.120, 1.212, 0.256, 0.196, 9, 0.35), (1.250, 0.150, 1.112, 0.290, 0.218, 9, 0.0),
        (1.150, 0.165, 1.010, 0.316, 0.236, 10, 0.31), (1.050, 0.175, 0.908, 0.338, 0.250, 11, 0.0), (0.950, 0.180, 0.804, 0.356, 0.260, 12, 0.26)]
    falde, tips, dips = [], [], []
    for zt, ri, ze, hx, hy, n, ph in tiers:
        def at(a, sp, t, out=1.0, drop_=0.0, ri=ri, zt=zt, ze=ze, hx=hx, hy=hy):
            w = t**2.2
            e = 1 - 0.185 * w * (1 - sp**1.25)
            rx, ry = (ri + (h - ri) * t**0.92 for h in (hx, hy))
            z = zt - (zt - ze) * (0.45 * t + 0.55 * t**2.4) + 0.044 * w * (1 - sp**1.1) + 0.005 * math.sin(math.pi * t) * sp
            # Davanti le falde basse stanno più strette: le mani in grembo escono coi polsini, non spuntano mozzate.
            ry *= 1 - 0.40 * smoothstep(1.32, 1.08, ze) * max(0.0, math.cos(a)) ** 0.7
            return Vector((math.sin(a) * rx * e * out, 0.028 - math.cos(a) * ry * e * out, z - drop_))
        ts = (0.0, 0.25, 0.48, 0.68, 0.85, 0.96)
        falde.append(star_ring([lambda a, sp, t=t: at(a, sp, t) for t in ts] + [lambda a, sp: at(a, sp, 1.0, 1.0, 0.004), lambda a, sp: at(a, sp, 0.985, 0.985, 0.013), lambda a, sp: at(a, sp, 0.90, 0.93, 0.012), lambda a, sp: at(a, sp, 0.70, 0.88, 0.004)], n, 4, ph))
        for k in range(n):
            a = TAU * (k + 0.0) / n + ph
            tips.append((zt, at(a, 1, 0.99, 1.0, 0.010), a))
            dips.append((zt, a + math.pi / n))
    tree_o = paint(add("falde", merge(*falde), felt), lambda c, n: [k * (0.92 + 0.22 * noise.noise(c * 60)) for k in srgb(green if n.z > -0.35 else dark)])
    skin = surface(tree_o)
    T = skin.tree

    # Palline appese a punte alterne, col cappuccio e l'anellino d'oro.
    cols = {"rosse": "#c8202a", "oro": "#e0a526", "blu": "#2355b8", "verdi": "#1e9a3c"}
    balls, caps = {k: [] for k in cols}, []
    order = ["rosse", "oro", "blu", "oro", "verdi", "rosse", "blu"]
    used = 0
    for i, (zt, p, a) in enumerate(tips):
        if i % 2 == 1:
            continue
        r = 0.0185
        c = p + Vector((math.sin(a) * 0.004, -math.cos(a) * 0.004, -r - 0.006))
        balls[order[used % len(order)]].append(ball(c, r, 11, 6))
        caps.append(lathe([(0.0062, r - 0.0020), (0.0062, r + 0.0030), (0.0025, r + 0.0045), (0.0012, r + 0.009)], (c.x, c.z, -c.y), (0, 1, 0), 6))
        used += 1

    # Stelle metallizzate cucite sulla stoffa.
    scol = {"stelle_viola": ("#6a4fc0", []), "stelle_oro": ("#dca32c", []), "stelle_rosse": ("#c9252e", []), "stelle_verdi": ("#35b04c", [])}
    names = list(scol)
    k = 0
    for zt, a in dips[::2]:
        if zt > 1.37:
            continue
        d = Vector((math.sin(a), -math.cos(a), 0))
        hit = T.ray_cast(Vector((0, 0.028, zt - 0.060)) + d * 0.6, -d)
        if hit[0] is None:
            continue
        scol[names[k % 4]][1].append(star(hit[0] + hit[1] * 0.002, hit[1], 0.0215, 0.0062, 5, rnd.uniform(-0.4, 0.4), 0.42))
        k += 1

    # Festone: scende a spirale appoggiato alle falde; anima sottile e centinaia di fili lucidi.
    M, path = 170, []
    for i in range(M + 1):
        t = i / M
        a = math.radians(112 - 600 * t)
        z = 1.372 - 0.50 * t
        d, best = Vector((math.sin(a), -math.cos(a), 0)), 0
        for dz in (-0.012, 0, 0.012):
            hit = T.ray_cast(Vector((0, 0.028, z + dz)) + d * 0.6, -d)
            best = max(best, 0.6 - hit[3]) if hit[0] else best
        path.append([a, z, best])
    for _ in range(6):
        rad = [max(path[i][2], (path[max(0, i - 1)][2] + path[min(M, i + 1)][2]) / 2) for i in range(M + 1)]
        for q, r in zip(path, rad):
            q[2] = r
    for i in range(8):  # i due capi si infilano sotto le falde
        for q in (path[i], path[M - i]):
            q[2] -= 0.030 * (1 - i / 8)
    line = [Vector((math.sin(a) * (r + 0.007), 0.028 - math.cos(a) * (r + 0.007), z)) for a, z, r in path]
    core = tube(line, 0.0040, 100, 4)
    fili, tint = bmesh.new(), []
    pal = [srgb(c) for c in ("#e86aa8", "#cfd6e6", "#5b8fe0", "#e6b84a", "#8a6ad8", "#57c2b0", "#d9dde8")]
    dense = catmull(line, 560)
    for i in range(1, 560):
        p, tg = dense[i], (dense[i + 1 if i < 560 else i] - dense[i - 1]).normalized()
        u = tg.orthogonal().normalized()
        v = tg.cross(u)
        for _ in range(4):
            b, l = rnd.uniform(0, TAU), rnd.uniform(0.0130, 0.0215)
            out = (u * math.cos(b) + v * math.sin(b) + tg * rnd.uniform(-0.7, 0.7)).normalized()
            w = (tg if rnd.random() < 0.6 else out.cross(tg).normalized()) * 0.0030
            fili.faces.new([fili.verts.new(q) for q in (p - w, p + w, p + out * l)])
            c = rnd.choice(pal)
            tint += [c, c, c]
    anima = paint(add("festone_anima", core, foil), "#8880b4")
    strands = add("festone", fili, foil)
    it = iter(tint)
    paint(strands, lambda c, n: next(it))

    # Girocollo bianco sotto la prima falda.
    rows = [[Vector((math.sin(a) * r, NECK.y - math.cos(a) * r * 1.03, z - 0.010 * math.cos(a))) for a in (TAU * j / 32 for j in range(32))] for r, z in ((0.0575, 1.352), (0.0580, 1.374), (0.0605, 1.381), (0.0650, 1.376), (0.0700, 1.350))]
    tee = paint(add("girocollo", grid(rows, close_u=True), material("cotone", 0.9)), "#e9e7ea")

    # Maniche di feltro col polsino a punte.
    base = mannequin(body, 0.0095, 10, 0.78, 1.40)
    sl = inflate(base, lambda v: 0.0165 + creases(v.co, 1.1))
    cut_field(sl, lambda v: min(0.552 - abs(v.co.x), abs(v.co.x) - 0.120, 1.38 - v.co.z, v.co.z - 1.16))
    sleeves = paint(thin(add("maniche", sl, felt), 1900), green)
    cuffs = []
    for s in (-1, 1):
        def ring_at(x, r, k=1.0):
            return lambda a, sp: Vector((s * (x - 0.018 * (1 - sp) * k), 0.037 + math.cos(a) * r * (1 - 0.06 * (1 - sp) * k), 1.281 + math.sin(a) * r * (1 - 0.06 * (1 - sp) * k)))
        for x, g in ((0.530, 0.0), (0.566, 0.004)):
            cuffs.append(star_ring([ring_at(x - 0.052, 0.049, 0), ring_at(x - 0.026, 0.056 + g, 0.3), ring_at(x, 0.0635 + g), ring_at(x + 0.002, 0.0600 + g), ring_at(x - 0.010, 0.0480, 0.6), ring_at(x - 0.020, 0.036, 0)], 8, 4))
    polsi = paint(add("polsini", merge(*cuffs), felt), lambda c, n: srgb(green))

    # Gambe-tronco: corteccia a solchi.
    legs = mannequin(body, 0.0085, 6, 0.05, 0.95)
    def groove(c):
        a = math.atan2(c.x - math.copysign(0.088, c.x), -(c.y - 0.045))
        return abs(math.sin(a * 5 + 2.4 * noise.noise(Vector((c.x * 6, c.y * 6, c.z * 7))))) ** 0.6
    inflate(legs, lambda v: 0.0085 + 0.0065 * groove(v.co) * smoothstep(0.92, 0.78, v.co.z))
    cut_field(legs, lambda v: min(0.93 - v.co.z, v.co.z - 0.080))
    trunk = thin(add("tronco", legs, bark), 2500)
    def wood(c, n):
        g = groove(Vector((c.x, -c.z, c.y)))
        a, b = srgb("#3d2616"), srgb("#7a5231")
        return [a[i] + (b[i] - a[i]) * smoothstep(0.35, 0.95, g) for i in range(3)]
    paint(trunk, wood)
    boots = shoes(body, "#5a3820", "#2c1a0e", bark, 1100)

    def tree_w(c):
        a, b, d = smoothstep(1.10, 1.24, c.z), smoothstep(1.00, 1.10, c.z), smoothstep(0.86, 1.00, c.z)
        out = {"Spine": a, "Spine01": (1 - a) * b, "Spine02": (1 - a) * (1 - b) * d, "Hips": (1 - a) * (1 - b) * (1 - d)}
        return {k: v for k, v in out.items() if v > 0.003}
    deco = [paint(add("palline_" + n, merge(*balls[n]), shiny), c) for n, c in cols.items()] + [paint(add("cappucci", merge(*caps), gold_m), "#d9a53a")]
    deco += [paint(add(n, merge(*b), foil), c) for n, (c, b) in scol.items() if b]
    objs = [tree_o, *deco, anima, strands]
    for o in objs:
        weights(o, body, arm, tree_w)
    weights(tee, body, arm, collar_weights)
    for o in (sleeves, polsi, trunk, boots):
        weights(o, body, arm)
    return objs + [tee, sleeves, polsi, trunk, boots]


def H(x, y, z):
    """Dalle unità della testa ai metri del corpo."""
    return P(*HEAD_AT) + P(x, y, z) * HEAD_SCALE


def ellipsoid(c, rx, ry, rz, seg=24, tilt=0.0):
    """Ellissoide in unità della testa (raggi x, y, z dell'app)."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg * 2 // 3, radius=1)
    m = Matrix.Translation(H(*c)) @ Matrix.Rotation(math.radians(tilt), 4, "X") @ Matrix.Diagonal((rx * HEAD_SCALE, rz * HEAD_SCALE, ry * HEAD_SCALE, 1))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return bm


def boundary(o, test):
    """Il bordo aperto più lungo che passa `test`, come fila di punti."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    edges = {e for e in bm.edges if e.is_boundary and all(test(v.co) for v in e.verts)}
    best = []
    while edges:
        e = edges.pop()
        chain = [e.verts[0], e.verts[1]]
        for end in (1, 0):
            while True:
                v = chain[-1] if end else chain[0]
                nx = next((k for k in v.link_edges if k in edges), None)
                if not nx:
                    break
                edges.discard(nx)
                w = nx.other_vert(v)
                chain.append(w) if end else chain.insert(0, w)
        if len(chain) > len(best):
            best = chain
    pts = [v.co.copy() for v in best]
    bm.free()
    return pts


def even(pts, n, rounds=6):
    """Ricampiona a passo costante e ammorbidisce una fila di punti aperta."""
    acc = [0.0]
    for a, b in zip(pts, pts[1:]):
        acc.append(acc[-1] + (b - a).length)
    out, i = [], 0
    for k in range(n + 1):
        d = acc[-1] * k / n
        while i < len(pts) - 2 and acc[i + 1] < d:
            i += 1
        out.append(pts[i].lerp(pts[i + 1], (d - acc[i]) / max(1e-9, acc[i + 1] - acc[i])))
    for _ in range(rounds):
        out = [out[0]] + [(out[i - 1] + out[i] * 2 + out[i + 1]) / 4 for i in range(1, n)] + [out[-1]]
    return out


def _smooth4(*rows, n=15):
    a = catmull([Vector(r[:3]) for r in rows], n)
    b = catmull([Vector((r[3], 0, 0)) for r in rows], n)
    return [(*p, q.x) for p, q in zip(a, b)]


def spike(p, n, along, h, l, w, sides=10):
    """Cresta: placca arrotondata, larga `l` lungo il dorso e spessa `w`."""
    n = n.normalized()
    t = (along - n * along.dot(n)).normalized()
    b = n.cross(t)
    rows = []
    for k, r in ((-0.12, 1.0), (0.12, 1.02), (0.38, 0.92), (0.62, 0.72), (0.82, 0.47), (0.95, 0.22), (1.0, 0.03)):
        rows.append([p + n * h * k - t * h * 0.16 * max(0, k) ** 2 + t * math.cos(a) * l * r + b * math.sin(a) * w * r**0.8 for a in (TAU * j / sides for j in range(sides))])
    return cap(grid(rows, close_u=True), ring_first=False, m=sides)


def costume_dinosauro(body, arm):
    """Tutone da dinosauro: cappuccio-testa (osso Head) con muso, denti e occhi, creste, coda, pancia chiara, zampe."""
    felt, jersey, shiny, bone = material("pile", 0.95), material("cotone", 0.9), material("lucido", 0.18), material("denti", 0.4)
    green, inner, light, seam, orange, yellow = "#4aa045", "#2f7534", "#a6d05e", "#7fae43", "#ee6a1c", "#f4b325"

    # --- tutone: corpo morbido, pancia tonda
    belly = ellipsoid((0, -1.62, 0.02), 0.44, 0.62, 0.36)
    bm = mass(body, [belly], 0.009, 9)
    def d(v):
        c = v.co
        x = abs(c.x)
        arm_ = smoothstep(0.17, 0.22, x) if c.z > 1.15 else 0
        knee = gauss(c.z, 0.49, 0.05) + gauss(c.z, 0.16, 0.05)
        return 0.0165 + arm_ * creases(c, 1.2) + 0.004 * smoothstep(0.85, 0.6, c.z) + (0.0035 * math.sin(c.z * 120 + 5 * noise.noise(c * 8)) * knee if c.z < 0.7 else 0)
    inflate(bm, d)
    vz = 1.035
    vee_ = lambda z: lerp_table([(vz, 0.0), (1.10, 0.030), (1.22, 0.058), (1.36, 0.092)], z)
    def edge(v):
        c = v.co
        neck = 1
        if c.y < 0.03 and c.z > vz:
            neck = min(abs(c.x) - vee_(c.z), radial(c) - 0.100 if c.z > 1.28 else 1)
        elif c.y >= 0.03 and c.z > 1.28:
            neck = radial(c) - 0.080
        return min(0.566 - abs(c.x), neck, c.z - 0.118, 1.39 - c.z)
    cut_field(bm, edge)
    suit_o = thin(add("tutone", bm, felt), 3800)
    top = surface(suit_o)
    hem(suit_o, 0.007, 0.012)
    don = donor(suit_o, body, arm, 3)
    lim = lambda z: lerp_table([(0.800, -0.02), (0.825, 0.045), (0.905, 0.094), (0.98, 0.112), (1.10, 0.118), (1.22, 0.110), (1.31, 0.094), (1.40, 0.090)], z)
    front_ = lambda c: c.y < 0.045 - 0.055 * smoothstep(1.27, 1.33, c.z) and abs(c.x) < 0.16 and c.z > 0.74
    egg = lambda c: (math.hypot(c.x / 0.094, (0.905 - c.z) / 0.090) - 1) * 0.090  # fondo tondo
    F = lambda c: (abs(c.x) - lim(c.z) if c.z > 0.905 else egg(c)) if front_(c) else 1.0
    panels = regions(suit_o, "tutone", [F], lambda c: "pancia" if F(c) < 0 else "verde", {"verde": (felt, green, 0.0), "pancia": (felt, light, 0.0006)})
    lines = [ribbon(top, [(-lim(z) + 0.004, z + 0.006), (-lim(z) * 0.5, z), (0, z - 0.002), (lim(z) * 0.5, z), (lim(z) - 0.004, z + 0.006)], 0.0018, 0.0010, 10, 0.0012) for z in (0.985, 0.932, 0.880, 0.838)]
    for s in (-1, 1):
        for z in (1.045, 1.105, 1.165, 1.225):
            x0, x1 = vee_(z) + 0.006, lim(z) - 0.003
            lines.append(ribbon(top, [(s * x0, z), (s * (x0 + x1) / 2, z + 0.002), (s * x1, z + 0.006)], 0.0018, 0.0010, 4, 0.0012))
    righe = paint(add("righe_pancia", merge(*lines), felt), seam)

    # Cerniera: denti chiari lungo lo scollo e giù, cursore arancione.
    zp = [ribbon(top, [(0, vz + 0.002), (0, 0.95), (0, 0.845)], 0.0050, 0.0006, 16, 0.0018)]
    for s in (-1, 1):
        zp.append(tube([top(s * (vee_(z) + 0.0015), z, 0.0012)[0] for z in (vz, 1.08, 1.13, 1.18, 1.23, 1.28, 1.31)], 0.0034, 24, 6))
    zip_o = paint(add("cerniera", merge(*zp), felt), "#d9ecb0")
    pull = [patch(top, rounded(-0.007, 0.007, vz - 0.020, vz + 0.001, 0.003, 2), 0.0026, 0.0040, 0.006), patch(top, rounded(-0.0045, 0.0045, vz - 0.048, vz - 0.019, 0.003, 2), 0.0026, 0.0032, 0.006)]
    cursore = paint(add("cursore", merge(*pull), shiny), orange)

    # Maglietta grigia nello scollo.
    base = mannequin(body, 0.0095, 10, 0.90, 1.40)
    tee = inflate(base, lambda w: 0.007)
    neckline = lambda x: 1.312 + 0.050 * min(1, abs(x) / 0.058) ** 2.2
    cut_field(tee, lambda w: min(vee_(w.co.z) + 0.028 - abs(w.co.x) if w.co.y < 0.03 else min(0.115 - radial(w.co), w.co.z - 1.315), (neckline(w.co.x) - w.co.z) if w.co.y < 0.03 else radial(w.co) - 0.060, w.co.z - 1.00))
    tee_o = paint(thin(add("maglietta", tee, jersey), 700), "#a9a9b4")
    chest = surface(tee_o)
    rib = paint(add("costina", ribbon(chest, [(x, neckline(x) - 0.004) for x in (-0.055, -0.045, -0.025, 0, 0.025, 0.045, 0.055)], 0.0055, 0.0004, 22, 0.0018), jersey), "#b6b6c0")

    # Polsini a costine.
    cuffs = []
    for s in (-1, 1):
        prof = [(0.548, 0.041), (0.550, 0.0470), (0.560, 0.0480), (0.576, 0.0455), (0.582, 0.0425), (0.580, 0.038), (0.568, 0.036)]
        cuffs.append(grid([[Vector((s * x, 0.036 + math.cos(a) * r * 1.1 * (1 + 0.025 * (j % 2)), 1.281 + math.sin(a) * r * (1 + 0.025 * (j % 2)))) for j, a in ((j, TAU * j / 28) for j in range(28))] for x, r in prof], close_u=True))
    polsi = paint(add("polsini", merge(*cuffs), felt), light)

    # Zampe: piede tondo con tre unghie.
    ft = mannequin(body, 0.008, 6, -0.02, 0.17)
    inflate(ft, lambda v: 0.0125 * smoothstep(0.0, 0.03, v.co.z) - 0.0095 * smoothstep(0.085, 0.120, v.co.z))
    cut_field(ft, lambda v: 0.150 - v.co.z)
    feet = paint(thin(add("zampe", ft, felt), 1300), lambda c, n: srgb(inner) if c.y < 0.012 else srgb(green))
    fs, claws = surface(feet), []
    for s in (-1, 1):
        for dx in (-0.030, 0.0, 0.030):
            hit = fs.tree.ray_cast(Vector((s * 0.112 + dx, -0.5, 0.026)), Vector((0, 1, 0)))
            if hit[0]:
                c = hit[0]
                claws.append(tube([c + Vector((0, 0.012, 0.004)), c + Vector((0, -0.008, 0.003)), c + Vector((0, -0.026, -0.010))], lambda t: 0.0125 * (1 - t**1.8) + 0.001, 5, 7))
    unghie = paint(add("unghie", merge(*claws), bone), "#f4efe2")

    # Coda.
    tail_pts = [(0, 0.075, 0.905), (0, 0.150, 0.845), (0, 0.250, 0.735), (0, 0.355, 0.655), (0, 0.455, 0.650), (0, 0.520, 0.700)]
    tail_r = lambda t: lerp_table([(0, 0.088), (0.25, 0.076), (0.55, 0.052), (0.85, 0.026), (1.0, 0.008)], t, soft=False)
    tail = paint(add("coda", tube(tail_pts, tail_r, 22, 18), felt), lambda c, n: [a + (b - a) * smoothstep(-0.50, -0.78, n.z) for a, b in zip(srgb(green), srgb(light))])

    # --- cappuccio: volumi fusi, bocca aperta sul viso
    neck_part = cap(grid([[H(math.sin(a) * hx, y, cz + math.cos(a) * hz) for a in (TAU * j / 32 for j in range(32))] for y, cz, hx, hz in _smooth4((0.10, -0.07, 0.49, 0.50), (-0.10, -0.08, 0.515, 0.50), (-0.32, -0.09, 0.525, 0.48), (-0.46, -0.08, 0.480, 0.425), (-0.60, -0.095, 0.385, 0.295), (-0.74, -0.13, 0.31, 0.17))], close_u=True), m=32)
    parts = [ellipsoid((0, 0.075, -0.07), 0.49, 0.535, 0.52), neck_part, ellipsoid((0, 0.545, 0.27), 0.345, 0.135, 0.335, tilt=8), ellipsoid((0, 0.49, 0.05), 0.425, 0.19, 0.34)]
    for s in (-1, 1):
        parts += [ellipsoid((s * 0.255, 0.600, 0.235), 0.120, 0.112, 0.130), ellipsoid((s * 0.115, 0.610, 0.505), 0.070, 0.050, 0.060)]
    whole = merge(*parts)
    me = bpy.data.meshes.new("cappuccio")
    whole.to_mesh(me)
    whole.free()
    o = bpy.data.objects.new("cappuccio", me)
    bpy.context.scene.collection.objects.link(o)
    apply(o, ("REMESH", {"mode": "VOXEL", "voxel_size": 0.0068}), ("SMOOTH", {"factor": 0.5, "iterations": 9}))
    hb = bmesh.new()
    hb.from_mesh(me)
    bpy.data.objects.remove(o)
    def app(c):
        q = (c - P(*HEAD_AT)) / HEAD_SCALE
        return q.x, q.z, -q.y
    side_w = lambda y: lerp_table([(-0.80, 0.23), (-0.62, 0.25), (-0.50, 0.32), (-0.34, 0.385), (0.0, 0.392), (0.25, 0.372), (0.45, 0.35)], y)
    mouth_y = lambda x: 0.418 - 3.2 * max(0, abs(x) - 0.13) ** 2
    def face(v):
        x, y, z = app(v.co)
        inside = min(side_w(y) - abs(x), mouth_y(x) - y, z + 0.05) if z > -0.05 else -1
        return min(-inside, y + 0.665)
    cut_field(hb, face)
    hood = thin(add("cappuccio", hb, felt), 2300)
    shell = surface(hood)
    rim = even(boundary(hood, lambda c: c.y < P(0, 0, -0.10).y * HEAD_SCALE + 0.10 and app(c)[1] > -0.655), 70, 8)
    outer_n = len(hood.data.vertices)
    apply(hood, ("SOLIDIFY", {"thickness": 0.0105, "offset": -1, "use_rim": True}))
    # Fodera più scura: dopo l'ispessimento i vertici di dentro sono la seconda metà.
    ids = iter(range(len(hood.data.vertices)))
    paint(hood, lambda c, n: srgb(green if next(ids) < outer_n else inner))
    bordo = paint(add("bordo", tube(rim, 0.0072, 54, 6), felt), green)

    # Denti lungo il bordo del muso.
    teeth = []
    for s in (-1, 1):
        for x, r, l in ((0.064, 0.047, 0.118), (0.188, 0.045, 0.115), (0.292, 0.037, 0.095)):
            q = min(rim, key=lambda p: (app(p)[0] - s * x) ** 2 + 0.4 * (app(p)[1] - mouth_y(x)) ** 2)
            ax, ay, az = app(q)
            in_, dz = (0.955, 0.012) if x > 0.25 else (1.0, 0.0)
            c0, c1 = H(ax * in_, ay + 0.022, az - 0.026 + dz), H(ax * in_ * 1.01, ay - l, az - 0.004 + dz)
            teeth.append(tube([c0, c0.lerp(c1, 0.5) + Vector((0, -0.0015, 0)), c1], lambda t, r=r: HEAD_SCALE * r * min(1, 0.45 + 3 * t) * (1 - t**2.4) ** 0.75 + 0.0006, 7, 9, 0.62, (0, 1, 0.12)))
    denti = paint(add("denti", merge(*teeth), bone), "#fbf8f1")

    # Occhi arrabbiati: bulbo, iride, pupilla, luce e palpebra.
    whites, irises, pupils, glints, lids, holes = [], [], [], [], [], []
    for s in (-1, 1):
        c, r = (s * 0.268, 0.606, 0.352), 0.092
        whites.append(ellipsoid(c, r, r, r, 15))
        look = Vector((s * 0.20, -0.10, 1.0)).normalized()
        def disc(rad, lift, off=(0, 0), look=look, c=c, r=r):
            d = (look + Vector((off[0], off[1], 0))).normalized()
            ang = math.asin(min(1, rad / r))
            prof = [(math.sin(ang * k) * (r + lift), math.cos(ang * k) * (r + lift)) for k in (1.0, 0.66, 0.33, 0)]
            b = lathe(prof, (0, 0, 0), tuple(d), 16)
            bmesh.ops.transform(b, matrix=Matrix.Translation(H(*c)) @ Matrix.Scale(HEAD_SCALE, 4), verts=b.verts)
            return b
        irises.append(disc(0.052, 0.0030))
        pupils.append(disc(0.031, 0.0058))
        glints.append(disc(0.0115, 0.0085, (0.16, 0.20)))
        # Palpebra: calotta inclinata verso il naso.
        lb = ellipsoid(c, r * 1.10, r * 1.10, r * 1.10, 18)
        cc, nr = H(*c), P(-s * 0.36, 1.0, 0.16).normalized()
        cut_field(lb, lambda v: (v.co - cc).dot(nr) / HEAD_SCALE - 0.030)
        lids.append(lb)
        p = shell(0, 0)  # narici
        q = H(s * 0.118, 0.618, 0.9)
        hit = shell.tree.ray_cast(q, Vector((0, 1, 0)))
        if hit[0]:
            holes.append(ball(hit[0] + hit[1] * -0.0015, 0.0060, 10, 6, 0.75, (0, 0.6, 1)))
    eyes = [paint(add("occhi", merge(*whites), shiny), "#fbfaf7"), paint(add("iridi", merge(*irises), shiny), "#8b8d92"), paint(add("pupille", merge(*pupils), shiny), "#141416"), paint(add("luci", merge(*glints), shiny), "#ffffff")]
    lids_o, narici = paint(add("palpebre", merge(*lids), felt), "#418f3d"), paint(add("narici", merge(*holes), felt), "#255c2a")

    # Creste: dal muso alla nuca (Head), poi sulla schiena e sulla coda.
    head_sp, body_sp = ([], []), ([], [])
    centre, X = H(0, 0.05, -0.07), Vector((1, 0, 0))
    for i, (deg, h, l) in enumerate(((62, 0.150, 0.075), (86, 0.190, 0.092), (112, 0.205, 0.100), (138, 0.200, 0.100), (164, 0.185, 0.095), (190, 0.160, 0.085), (213, 0.130, 0.075))):
        a = math.radians(deg)
        u = P(0, math.sin(a), math.cos(a))
        hit = shell.tree.ray_cast(centre + u, -u)
        t = P(0, math.cos(a), -math.sin(a))
        nn = (hit[1] + u).normalized()
        head_sp[i % 2].append(spike(hit[0], Vector((0, nn.y, nn.z)), t, h * 1.12 * HEAD_SCALE, l * 1.25 * HEAD_SCALE, 0.042 * HEAD_SCALE))
    back = backside(top)
    for i, (z, h, l) in enumerate(((1.232, 0.050, 0.028), (1.168, 0.054, 0.030), (1.100, 0.054, 0.030), (1.032, 0.050, 0.029), (0.968, 0.046, 0.027))):
        p, n = back(0, z)
        body_sp[(i + 1) % 2].append(spike(p, Vector((0, n.y, n.z)), Vector((0, 0, -1)), h, l, 0.0125, 8))
    tc = catmull(tail_pts, 40)
    for i, k in enumerate((9, 15, 21, 27, 32, 36)):
        t = (tc[k + 1] - tc[k - 1]).normalized()
        n = Vector((0, -t.z, t.y))
        n = n if n.z > 0 or n.y > 0 else -n
        n = Vector((0, abs(t.z) * (1 if t.z < 0 else -1), abs(t.y)))
        f = 1 - 0.55 * i / 5
        body_sp[i % 2].append(spike(tc[k] + n * tail_r(k / 40) * 0.96, n, t, 0.046 * f, 0.027 * f, 0.0105 * f, 8))
    crest = [paint(add("cresta_" + w, merge(*b), felt), c) for w, b, c in (("testa_a", head_sp[0], orange), ("testa_b", head_sp[1], yellow), ("dorso_a", body_sp[0], orange), ("dorso_b", body_sp[1], yellow))]

    for o in (*panels, righe, zip_o, cursore, polsi, crest[2], crest[3]):
        weights(o, don, arm)
    drop(don)
    for o in (tee_o, rib, feet, unghie):
        weights(o, body, arm)
    weights(tail, body, arm, lambda c: {"Hips": 1.0})
    # Le creste della coda seguono il bacino come la coda.
    for o in crest[2:]:
        ids = {g.name: g for g in o.vertex_groups}
        for v in o.data.vertices:
            if v.co.z < 0.90 or v.co.y > 0.19:
                for g in ids.values():
                    g.remove([v.index])
                ids["Hips"].add([v.index], 1.0, "REPLACE")
    def hood_w(c):
        k = smoothstep(1.325, 1.415, c.z)
        return {"Head": k, "Spine": 1 - k} if 0 < k < 1 else ({"Head": 1.0} if k else {"Spine": 1.0})
    for o in (hood, bordo):
        weights(o, body, arm, hood_w)
    for o in (denti, *eyes, lids_o, narici, *crest[:2]):
        weights(o, body, arm, lambda c: {"Head": 1.0})
    return [*panels, righe, zip_o, cursore, tee_o, rib, polsi, feet, unghie, tail, hood, bordo, denti, *eyes, lids_o, narici, *crest]


outfit_misericordia.skin_from = 0.550
outfit_divisa.skin_from = outfit_boia.skin_from = 0.535
outfit_albero_natale.skin_from = 0.500

PIECES = {f.__name__: f for f in (outfit_sindaco, outfit_divisa, outfit_misericordia, outfit_giudice, outfit_boia, outfit_albero_natale, costume_dinosauro)}

if __name__ == "__main__":
    run_vestiti(PIECES)
