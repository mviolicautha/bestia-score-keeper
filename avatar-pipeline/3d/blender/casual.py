"""
Vestiti di tutti i giorni (metri, T-pose): bretelle, grembiule, salopette, maglioni, felpa, tuta, camice.

  blender -b -t 2 --factory-startup -P casual.py -- <cartella-uscita> <cartella-anteprime|-> [vestito …]

Le stampe stanno in stampe/casual/: "stampa_*" si usano così come sono, le altre sono figure da cui si dipinge la maglia.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vestiti import *  # noqa: E402,F403

STAMPE = os.path.join(HERE, "stampe", "casual")
V = Vector


# ---------------------------------------------------------------- attrezzi


def radial(c):
    return math.hypot(c.x - NECK.x, c.y - NECK.y)


def shell(base, d, edge, name, mat, color, tris, soft=0):
    """Capo: il manichino gonfiato di d(co), tagliato dove edge(co) = 0."""
    bm = base.copy()
    inflate(bm, (lambda v: d(v.co)) if callable(d) else (lambda v: d))
    for _ in range(soft):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    cut_field(bm, lambda v: edge(v.co))
    # Via i frammenti staccati.
    left, best = set(bm.verts), []
    while left:
        todo, part = [left.pop()], []
        while todo:
            v = todo.pop()
            part.append(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w in left:
                    left.remove(w)
                    todo.append(w)
        best.append(part)
    best.sort(key=len)
    big = len(best[-1])
    bmesh.ops.delete(bm, geom=[v for p in best if len(p) < big * 0.2 for v in p], context="VERTS")
    return paint(thin(add(name, bm, mat), tris), color)


def edge_loop(o, test):
    """Il bordo libero più lungo i cui punti passano `test`: punti, normali, verso l'esterno del tessuto, chiuso?"""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    es = [e for e in bm.edges if len(e.link_faces) == 1 and all(test(v.co) for v in e.verts)]
    nb = {}
    for e in es:
        a, b = e.verts
        nb.setdefault(a, []).append(b)
        nb.setdefault(b, []).append(a)
    seen, chains = set(), []
    for start in sorted(nb, key=lambda v: len(nb[v])):
        if start in seen:
            continue
        chain, cur = [start], start
        seen.add(start)
        while True:
            nx = [w for w in nb[cur] if w not in seen]
            if not nx:
                break
            cur = nx[0]
            seen.add(cur)
            chain.append(cur)
        chains.append((chain, len(chain) > 2 and start in nb[cur]))
    chain, closed = max(chains, key=lambda c: sum((a.co - b.co).length for a, b in zip(c[0], c[0][1:])))
    out = []
    for v in chain:
        inside = sum((f.calc_center_median() for f in v.link_faces), V()) / len(v.link_faces)
        out.append((v.co.copy(), v.normal.copy(), (v.co - inside).normalized()))
    bm.free()
    return out, closed


def resample(vals, closed, n):
    """Ricampiona a passo costante una lista di tuple di vettori (il primo è la posizione)."""
    pts = vals + [vals[0]] if closed else vals
    acc = [0.0]
    for a, b in zip(pts, pts[1:]):
        acc.append(acc[-1] + (b[0] - a[0]).length)
    out, k = [], 0
    m = n if closed else n - 1
    for i in range(n):
        s = acc[-1] * i / m
        while k < len(acc) - 2 and acc[k + 1] < s:
            k += 1
        t = min(1, max(0, (s - acc[k]) / max(1e-9, acc[k + 1] - acc[k])))
        out.append(tuple(a.lerp(b, t) for a, b in zip(pts[k], pts[k + 1])))
    return out, acc[-1]


def soften(vals, closed, times):
    n = len(vals)
    for _ in range(times):
        new = []
        for i in range(n):
            if not closed and i in (0, n - 1):
                new.append(vals[i])
                continue
            a, b, c = vals[i - 1], vals[i], vals[(i + 1) % n]
            new.append(tuple(y * 0.5 + (x + z) * 0.25 for x, y, z in zip(a, b, c)))
        vals = new
    return vals


def rim(o, test, section, n=64, smooth=6, mod=None):
    """
    Bordo lungo il taglio di un capo: `section` = [(t, n)…] chiusa, t verso fuori dal tessuto, n lungo la normale.
    `mod(i, k)` moltiplica lo spessore (coste).
    """
    raw, closed = edge_loop(o, test)
    vals, _ = resample(raw, closed, n)
    vals = soften(vals, closed, smooth)
    rows = []
    for i in range(n):
        a = vals[(i - 1) % n if closed else max(0, i - 1)][0]
        b = vals[(i + 1) % n if closed else min(n - 1, i + 1)][0]
        d = (b - a).normalized()
        p, nr, out = vals[i]
        nr = (nr - d * nr.dot(d)).normalized()
        t = d.cross(nr)
        if t.dot(out) < 0:
            t = -t
        rows.append([p + t * u + nr * h * (mod(i, k) if mod else 1) for k, (u, h) in enumerate(section)])
    bm = grid(rows, close_u=True, close_v=closed)
    return bm if closed else cap(bm, m=len(section))


def hem_section(w, h, over=0.0015):
    """Orlo piatto, largo w, spesso h."""
    return [(-w, -0.0006), (-w + 0.0012, h), (-0.001, h), (over, h * 0.4), (over, -h * 0.6), (-w * 0.6, -h)]


def ribbed(o, test, inward, w, h, n, depth=0.35, smooth=8):
    """Bordo a coste: esce di `w` oltre il taglio, spesso `h`; una costa ogni due punti."""
    sec = [(-inward, 0.0), (-inward * 0.5, h * 0.85), (w * 0.25, h), (w * 0.7, h * 0.95), (w * 0.97, h * 0.45), (w, -h * 0.1), (w * 0.8, -h * 0.55), (0, -h * 0.5)]
    return rim(o, test, sec, n * 2, smooth, lambda i, k: 1 + (depth if i % 2 else -depth) * (1 if 0 < k < 6 else 0))


def nearest(o):
    f = surface(o)
    return f, f.tree


def trail(tree, pts, n, lift, smooth=10):
    """Linea adagiata sulla superficie: punti e normali lisci."""
    c = catmull(pts, n)
    nr = [V((0, -1, 0))] * (n + 1)
    for r in range(smooth):
        hit = [tree.find_nearest(p) for p in c]
        c = [h[0] + h[1] * lift for h in hit]
        nr = [h[1] for h in hit]
        if r < smooth - 1:
            c = [c[0]] + [c[i] * 0.4 + (c[i - 1] + c[i + 1]) * 0.3 for i in range(1, n)] + [c[-1]]
    for _ in range(4):
        nr = [nr[0]] + [(nr[i] * 0.5 + (nr[i - 1] + nr[i + 1]) * 0.25).normalized() for i in range(1, n)] + [nr[-1]]
    return c, nr


def strap(tree, pts, half, lift, thick, n=40, uv=None, smooth=10, bm=None, cross=5, taper=None):
    """
    Nastro adagiato su una superficie (anche sopra la spalla). `uv` = (atlante, x0, y0, x1, y1, righe per tile) in pixel.
    """
    c, nr = trail(tree, pts, n, lift, smooth)
    bm = bm or bmesh.new()
    rows, ks = [], [-1.0] + [-1 + 2 * (j + 0.0) / (cross - 1) for j in range(cross)] + [1.0]
    for i in range(n + 1):
        d = (c[min(n, i + 1)] - c[max(0, i - 1)]).normalized()
        s = d.cross(nr[i]).normalized()
        w = half * (taper(i / n) if taper else 1)
        row = []
        for j, k in enumerate(ks):
            q = c[i] + s * w * k
            h = tree.find_nearest(q)
            base = max(0.0, (h[0] - q).dot(nr[i])) if h[0] is not None else 0
            low = j in (0, len(ks) - 1)
            row.append(q + nr[i] * (base * 0.8 + (-lift if low else thick * (0.8 if abs(k) == 1 else 1))))
        rows.append([bm.verts.new(p) for p in row])
    lay = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    m = len(ks)
    for i in range(n):
        for j in range(m - 1):
            f = bm.faces.new([rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]])
            if uv:
                size, x0, y0, x1, y1, tile = uv
                k = i % tile
                for l, (a, b) in zip(f.loops, ((j, k), (j + 1, k), (j + 1, k + 1), (j, k + 1))):
                    u = min(1, max(0, (ks[a] + 1) / 2))
                    l[lay].uv = ((x0 + 1.5 + (x1 - x0 - 3) * u) / size, 1 - (y0 + (y1 - y0) * b / tile) / size)
    for r in (rows[0], rows[-1]):
        try:
            bm.faces.new(r)
        except ValueError:
            pass
    return bm


def frame(front, x, z, lift=0.0, level=False, flat=0.0):
    """Sistema locale sul davanti: X a destra, Y in alto, Z fuori. `flat` raddrizza la normale verso chi guarda."""
    p, n = front(x, z, lift)
    n = (n * (1 - flat) + V((0, -1, 0)) * flat).normalized()
    if level:
        n = V((n.x, n.y, 0)).normalized()
    r = V((0, 0, 1)).cross(n).normalized()
    u = n.cross(r)
    m = Matrix((r, u, n)).transposed().to_4x4()
    m.translation = p
    return m


def box(m, at, size, bevel=0.0, seg=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.transform(bm, matrix=Matrix.Diagonal((*size, 1)), verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=bevel, segments=seg, affect="EDGES")
    bmesh.ops.transform(bm, matrix=m @ Matrix.Translation(at), verts=bm.verts)
    return bm


def panel(m, at, w, h, rect, size=1024, bm=None):
    """Rettangolo stampato: `rect` = (x0, y0, x1, y1) in pixel dell'atlante."""
    bm = bm or bmesh.new()
    lay = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    vs = [bm.verts.new(m @ (V(at) + V((sx * w / 2, sy * h / 2, 0)))) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f = bm.faces.new(vs)
    x0, y0, x1, y1 = rect
    for l, (x, y) in zip(f.loops, ((x0, y1), (x1, y1), (x1, y0), (x0, y0))):
        l[lay].uv = (x / size, 1 - y / size)
    return bm


def local(m, bm):
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return bm


def turned(m, profile, at, axis=(0, 1, 0), sides=10):
    """Tornito nel sistema locale m: profilo (raggio, altezza) lungo `axis` locale."""
    rows = [[V((max(r, 1e-5) * math.cos(a), max(r, 1e-5) * math.sin(a), h)) for a in (2 * math.pi * j / sides for j in range(sides))] for r, h in profile]
    bm = grid(rows, close_u=True)
    q = V((0, 0, 1)).rotation_difference(V(axis).normalized())
    bmesh.ops.transform(bm, matrix=m @ Matrix.Translation(at) @ q.to_matrix().to_4x4(), verts=bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return bm


def anchored(body, p, only=("Spine", "Spine01", "Spine02", "Hips")):
    """Pesi uguali per tutto un oggetto rigido: quelli del corpo nel punto più vicino a p."""
    mw = body.matrix_world
    names = {g.index: g.name for g in body.vertex_groups}
    near = sorted(body.data.vertices, key=lambda v: (mw @ v.co - p).length_squared)[:12]
    tot = {}
    for v in near:
        for g in v.groups:
            if names[g.group] in only:
                tot[names[g.group]] = tot.get(names[g.group], 0) + g.weight
    s = sum(tot.values()) or 1
    tot = {k: w / s for k, w in tot.items() if w / s > 0.01} or {"Spine01": 1.0}
    return lambda c: tot


def stitches(tree, pts, half=0.0008, length=0.0072, gap=0.0045, lift=0.0004):
    """Cucitura a punti in rilievo lungo una linea sulla superficie."""
    total = sum((V(b) - V(a)).length for a, b in zip(pts, pts[1:]))
    n = max(2, int(total / (length + gap)))
    c, nr = trail(tree, pts, n * 3, lift, 3)
    bm = bmesh.new()
    for i in range(n):
        a, b, u = c[i * 3], c[i * 3 + 2], nr[i * 3 + 1]
        s = (b - a).cross(u).normalized() * half
        v = [bm.verts.new(p) for p in (a - s, a + s, b + s, b - s, (a * 0.8 + b * 0.2) + u * 0.0011, (a * 0.2 + b * 0.8) + u * 0.0011)]
        for q in ((0, 1, 4), (1, 2, 5, 4), (2, 3, 5), (3, 0, 4, 5)):
            bm.faces.new([v[k] for k in q])
    return bm


def on(front, pts, lift=0.0):
    """Punti (x, z) davanti -> punti 3D sulla superficie."""
    return [front(x, z, lift)[0] for x, z in pts]


def folds(c, amt=1.0):
    """Pieghe delle maniche: al gomito, all'ascella e sopra il polso."""
    x = abs(c.x)
    a = math.atan2(c.z - 1.272, c.y - 0.037)
    where = math.exp(-(((x - 0.37) / 0.05) ** 2)) + 0.8 * math.exp(-(((x - 0.52) / 0.035) ** 2)) + 0.45 * math.exp(-(((x - 0.22) / 0.04) ** 2))
    return math.sin(x * 130 + 1.6 * math.sin(a + x * 9) + 4 * noise.noise(c * 9)) * 0.0032 * where * amt


# ---------------------------------------------------------------- capi comuni


def tee(base, color, mat, tris=3700, low=0.90, sleeve=0.358, neck=0.071, ring=None, d=0.006, only=None, out_=0.0):
    """Maglietta girocollo a maniche corte, con collo e orli."""

    def dd(c):
        x = abs(c.x)
        wave = noise.noise(V((c.x * 13, c.y * 13, c.z * 11 + 3))) * 0.0022 * smoothstep(1.2, 1.0, c.z)
        return d + out_ * smoothstep(1.02, 0.95, c.z) + 0.006 * smoothstep(0.20, sleeve, x) + wave + 0.0016 * math.sin(x * 95 + 3 * noise.noise(c * 8)) * math.exp(-(((x - 0.21) / 0.035) ** 2))

    def edge(c):
        e = min(sleeve - abs(c.x), radial(c) - neck if c.z > 1.27 else 1, c.z - low)
        return min(e, only(c)) if only else e

    o = shell(base, dd, edge, "maglietta", mat, color, tris)
    sec = [(-0.004, 0.0), (-0.0035, 0.0018), (0.0, 0.0028), (0.006, 0.0026), (0.0095, 0.0010), (0.0095, -0.0015), (0.005, -0.0028), (-0.002, -0.0020)]
    parts = [rim(o, lambda c: radial(c) < neck + 0.012 and c.z > 1.27, sec, 42, 8)]
    if not only:
        for s in (-1, 1):
            parts.append(rim(o, lambda c, s=s: s * c.x > sleeve - 0.01, hem_section(0.016, 0.0050), 24, 2))
        if out_:
            parts.append(rim(o, lambda c: c.z < low + 0.015, hem_section(0.014, 0.0026), 48, 2))
    trim = paint(add("orli", merge(*parts), mat), ring or color)
    return o, trim


def trousers(body, color, mat, tris=2500, top=0.955, d=0.0065, wide=0.0, hem=0.088, band=True, turn=False):
    """Pantaloni con pieghe a ginocchio e caviglia, cintura in vita."""
    legs = mannequin(body, 0.0095, 8, 0.04, 1.02)

    def dd(c):
        f = noise.noise(V((c.x * 9, c.y * 9, c.z * 34))) * 0.0038 * (math.exp(-(((c.z - 0.13) / 0.05) ** 2)) + 0.7 * math.exp(-(((c.z - 0.49) / 0.05) ** 2)) + 0.5 * math.exp(-(((c.z - 0.80) / 0.03) ** 2)))
        return d + f + (0.004 + wide) * smoothstep(0.24, 0.1, c.z) + wide * smoothstep(0.8, 0.5, c.z)

    o = shell(legs, dd, lambda c: min(top - c.z, c.z - hem), "pantaloni", mat, color, tris)
    parts = []
    for s in (-1, 1):
        parts.append(rim(o, lambda c, s=s: s * c.x > 0 and c.z < hem + 0.02, hem_section(0.030 if turn else 0.012, 0.0050 if turn else 0.0030, 0.002), 26, 4))
    if band:
        parts.append(rim(o, lambda c: c.z > top - 0.02, hem_section(0.030, 0.0042, 0.0015), 48, 2))
    return o, paint(add("orli_pantaloni", merge(*parts), mat), color)


def jeans_details(o, trim, mat, dark, thread, fly=True):
    """Tasche, patta e cuciture dei jeans."""
    top, tree = nearest(o)
    g = [ribbon(top, [(s * 0.052, 0.924), (s * 0.066, 0.897), (s * 0.112, 0.880)], 0.0022, -0.0004, 12, 0.0014) for s in (-1, 1)]
    if fly:
        g.append(ribbon(top, [(0.0, 0.925), (0.0, 0.88), (0.0, 0.845)], 0.0020, -0.0004, 10, 0.0014))
    lines = paint(add("tasche", merge(*g), mat), dark)
    st = [stitches(tree, on(top, [(s * 0.047, 0.922), (s * 0.063, 0.891), (s * 0.110, 0.874)])) for s in (-1, 1)]
    if fly:
        st.append(stitches(tree, on(top, [(0.018, 0.922), (0.018, 0.880), (0.004, 0.850)])))
    back = lambda x, z: tree.ray_cast(V((x, 3, z)), V((0, -1, 0)))[0]
    pk = []
    for s in (-1, 1):
        p = [back(s * x, z) for x, z in ((0.034, 0.885), (0.096, 0.885), (0.094, 0.825), (0.064, 0.808), (0.036, 0.825), (0.034, 0.885))]
        st.append(stitches(tree, p, length=0.006, gap=0.004))
    return [lines, paint(add("cuciture", merge(*st), mat), thread)]


def sneakers(body, upper, sole, lace, mat, rubber, tris=1300):
    """Scarpe da ginnastica: tomaia, suola di gomma che gira, punta e lacci."""
    foot = mannequin(body, 0.0065, 5, -0.03, 0.16)
    up = shell(foot, lambda c: 0.0045 + 0.002 * smoothstep(0.05, 0.09, c.z), lambda c: min(c.z - 0.016, 0.118 + 0.10 * (c.y - 0.05) - c.z), "tomaia", mat, upper, tris)
    bm = foot.copy()
    inflate(bm, lambda v: 0.0085 if v.co.z < 0.03 else 0.0065)
    cut_field(bm, lambda v: 0.030 + 0.012 * smoothstep(-0.02, -0.10, v.co.y) - v.co.z)
    for v in bm.verts:
        v.co.z = max(v.co.z, 0.0)
    so = thin(add("suola", bm, rubber), 400)
    apply(so, ("SOLIDIFY", {"thickness": 0.004, "offset": -1, "use_rim": True}))
    paint(so, sole)
    f, tree = nearest(up)
    ls = []
    for s in (-1, 1):
        cx = min((v.co for v in up.data.vertices if v.co.x * s > 0), key=lambda c: c.y)
        for y, w in ((-0.052, 0.017), (-0.036, 0.018), (-0.020, 0.019), (-0.004, 0.019)):
            mid = lerp_table([(-0.10, cx.x), (0.02, s * 0.095)], y)
            pts = []
            for k in (-1, -0.5, 0, 0.5, 1):
                h = tree.ray_cast(V((mid + k * w, y + 0.004 * k * k, 0.5)), V((0, 0, -1)))
                if h[0]:
                    pts.append(h[0])
            if len(pts) > 2:
                ls.append(strap(tree, pts, 0.0032, 0.0004, 0.0018, 8, smooth=3, cross=2))
    return [up, so, paint(add("lacci", merge(*ls), mat), lace)]


# ---------------------------------------------------------------- bretelle


def bow_tie(at, w, h, atlas=None, scale=1.0):
    """Papillon gonfio: due ali con le pieghe e il nodo. UV sul rettangolo `atlas` (px su 1024)."""
    x0, by, bz = at
    bm = bmesh.new()
    lay = bm.loops.layers.uv.new("UVMap")

    def quad(rows, closed=True):
        vs = [[bm.verts.new(p) for p in r] for r in rows]
        m = len(rows[0])
        for i in range(len(vs) - 1):
            for j in range(m):
                bm.faces.new([vs[i][j], vs[i][(j + 1) % m], vs[i + 1][(j + 1) % m], vs[i + 1][j]])
        for r in (vs[0], vs[-1]):
            bm.faces.new(r)

    for s in (-1, 1):
        rows = []
        for i in range(12):
            t = i / 11
            hh = h * (0.36 + 0.64 * smoothstep(0, 0.95, t) ** 0.8)
            d = 0.0075 + 0.0085 * math.sin(math.pi * min(1, t * 0.9 + 0.08)) ** 0.8
            if i == 11:
                hh, d = hh * 0.97, d * 0.5
            row = []
            for j in range(24):
                a = 2 * math.pi * j / 24
                ca, sa = math.cos(a), math.sin(a)
                yy = math.copysign(abs(sa) ** 0.55, sa) * hh
                pleat = 1 - 0.30 * (1 - t) * math.cos(yy / hh * math.pi * 2.5)
                xx = 0.008 + (w - 0.008) * t - 0.005 * t * (1 - (yy / hh) ** 2)
                row.append(V((x0 + s * xx, by - math.copysign(abs(ca) ** 0.8, ca) * d * pleat + 0.014 * t * t, bz + yy)))
            rows.append(row)
        quad(rows)
    kn = []
    for i in range(9):
        a = 2 * math.pi * i / 9
        kn.append(a)
    rows = []
    for k, (z, r) in enumerate(((-1, 0.72), (-0.82, 0.96), (0, 1.0), (0.82, 0.96), (1, 0.72))):
        rows.append([V((x0 + math.copysign(abs(math.sin(a)) ** 0.7, math.sin(a)) * 0.0135 * r, by - 0.004 - math.copysign(abs(math.cos(a)) ** 0.7, math.cos(a)) * 0.0135 * r, bz + z * h * 0.52)) for a in (2 * math.pi * j / 16 for j in range(16))])
    quad(rows)
    if atlas:
        ax0, ay0, ax1, ay1 = atlas
        for f in bm.faces:
            for l in f.loops:
                c = l.vert.co
                u = 0.5 + (c.x - x0) / (2 * w) * 0.96
                q = 0.5 + (c.z - bz) / (2 * h) * 0.94
                l[lay].uv = ((ax0 + (ax1 - ax0) * u) / 1024, 1 - (ay1 - (ay1 - ay0) * q) / 1024)
    return bm


def outfit_bretelle(body, arm):
    """Maglietta grigia, bretelle a pois, papillon, cordino col cartellino e taschino pieno di penne."""
    cloth, twill, rubber = material("cotone", 0.9), material("tela", 0.9), material("gomma", 0.6)
    plastic, metal, leather = material("plastica", 0.4), material("metallo", 0.35, 0.6), material("cuoio", 0.6)
    print_ = image_material("stampa_bretelle", os.path.join(STAMPE, "stampa_bretelle.png"), 0.75)
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    shirt, trim = tee(base, "#b9bbc1", cloth, low=0.93)
    legs, legs_trim = trousers(body, "#b8996a", twill, d=0.0105)
    out = [shirt, trim, legs, legs_trim, *jeans_details(legs, legs_trim, twill, "#8f7448", "#e2cfa6"), *sneakers(body, "#c8323a", "#f2efe9", "#f6f3ee", twill, rubber)]
    front, tree = nearest(shirt)

    # Bretelle: due davanti che si uniscono a Y sulla schiena.
    red = (1024, 0, 8, 128, 264, 7)
    bm = bmesh.new()
    for s in (-1, 1):
        strap(tree, [(s * 0.098, -0.05, 0.930), (s * 0.110, -0.06, 1.08), (s * 0.113, -0.05, 1.22), (s * 0.108, 0.0, 1.345), (s * 0.098, 0.06, 1.36), (s * 0.070, 0.105, 1.26), (s * 0.026, 0.11, 1.13), (s * 0.008, 0.11, 1.085)], 0.0165, 0.0012, 0.0024, 62, red, bm=bm)
    strap(tree, [(0, 0.11, 1.10), (0, 0.11, 1.02), (0, 0.11, 0.935)], 0.0165, 0.0014, 0.0026, 16, red, bm=bm)
    braces = paint(add("bretelle", bm, print_), "#ffffff")
    bf, btree = nearest(braces)
    # Regolatori, mollette in vita e triangolo di cuoio dietro.
    hard, shine = [], []
    for s in (-1, 1):
        hard.append(box(frame(bf, s * 0.1010, 1.086, flat=0.35), (0, 0, 0.0022), (0.0385, 0.0150, 0.0062), 0.0016))
    backm = Matrix((V((-1, 0, 0)), V((0, 0, 1)), V((0, 1, 0)))).transposed().to_4x4()
    for x, y0, z in ((-0.098, -1, 0.938), (0.098, -1, 0.938), (0, 1, 0.938)):
        h = btree.ray_cast(V((x, 3 * y0, z)), V((0, -y0, 0)))
        m = backm.copy() if y0 > 0 else frame(bf, x, z)
        m.translation = h[0]
        shine += [box(m, (0, -0.002, 0.002), (0.030, 0.022, 0.006), 0.002), box(m, (0, -0.017, 0.0015), (0.018, 0.016, 0.005), 0.0018)]
    pm = backm.copy()
    pm.translation = V((0, btree.ray_cast(V((0, 3, 1.10)), V((0, -1, 0)))[0].y + 0.0006, 1.098))
    patch = bmesh.new()
    ring = [(0.030, 0.026), (-0.030, 0.026), (-0.020, -0.012), (0, -0.030), (0.020, -0.012)]
    lo, hi = [patch.verts.new(pm @ V((x, y, -0.006))) for x, y in ring], [patch.verts.new(pm @ V((x * 0.94, y * 0.94, 0.0022))) for x, y in ring]
    patch.faces.new(hi)
    for i in range(5):
        patch.faces.new([lo[i], lo[(i + 1) % 5], hi[(i + 1) % 5], hi[i]])
    patch_o = paint(add("cuoietto", patch, leather, smooth=False), "#7a4a2c")
    adj = paint(add("regolatori", merge(*hard), plastic), "#6c5a78")
    clips = paint(add("mollette", merge(*shine), metal), "#c9c9cf")

    # Papillon e cordino.
    bow = paint(add("papillon", bow_tie((0, -0.064, 1.311), 0.061, 0.035, (272, 0, 768, 336)), print_), "#ffffff")
    lany = bmesh.new()
    lan = (1024, 136, 8, 264, 520, 12)
    for s in (-1, 1):
        strap(tree, [(0, 0.10, 1.375), (s * 0.040, 0.088, 1.378), (s * 0.068, 0.045, 1.375), (s * 0.064, -0.005, 1.342), (s * 0.048, -0.045, 1.285), (s * 0.024, -0.065, 1.215), (s * 0.002, -0.07, 1.158)], 0.0082, 0.0012, 0.0018, 48, lan, bm=lany, cross=3)
    cord = paint(add("cordino", lany, print_), "#ffffff")

    m = frame(front, 0, 1.100, 0.007, flat=0.3)
    top = 0.052
    holder = [box(m, (0, 0.058, 0.002), (0.0105, 0.026, 0.005), 0.0015)]
    clip_o = paint(add("gancio", merge(*holder), plastic), "#6a4a86")
    ringo = paint(add("anello", tube([m @ V((0.0085 * math.cos(a), 0.071 + 0.0055 * math.sin(a), 0.002)) for a in (2 * math.pi * k / 12 for k in range(13))], 0.0011, 24, 6), metal), "#c9c9cf")
    card = paint(add("tessera", box(m, (0, -0.004, 0.0), (0.0545, 0.075, 0.0024), 0.0009, 1), plastic), "#f6f5f8")
    face = paint(add("cartellino", panel(m, (0, -0.004, 0.0014), 0.053, 0.0735, (520, 352, 820, 752)), print_), "#ffffff")
    glass = material("trasparente", 0.1, alpha=0.22)
    case = box(m, (0, 0.0005, 0.0), (0.066, 0.092, 0.0062), 0.0024)

    # Taschino di plastica con calcolatrice, righello e penne: piano, girato come il petto.
    k = frame(front, 0.088, 1.160, 0.0035, level=True)
    pocket = box(k, (0, -0.010, 0.011), (0.086, 0.084, 0.019), 0.004)
    pens, dark = [], []
    calc = [box(k, (0.010, 0.013, 0.013), (0.047, 0.088, 0.0090), 0.0022)]
    calc_o = paint(add("calcolatrice", merge(*calc), plastic), "#3b3b43")
    prints = bmesh.new()
    panel(k, (0.010, 0.013, 0.0178), 0.0435, 0.084, (274, 354, 500, 750), bm=prints)
    panel(k, (0.0025, 0.045, 0.0070), 0.0185, 0.098, (840, 352, 924, 752), bm=prints)
    small = paint(add("stampe_taschino", prints, print_), "#ffffff")
    ruler = paint(add("righello", box(k, (0.0025, 0.045, 0.0055), (0.0195, 0.099, 0.0026), 0.0006, 1), plastic), "#cf9f74")
    colors = []

    def pen(x, z, top_, tilt, r, col, tip, tcol, cap_=None):
        ax = V((math.sin(tilt), math.cos(tilt), 0))
        at = V((x, -0.045, z))
        ln = top_ + 0.045
        prof = [(0, 0), (r * 0.9, 0.002), (r, 0.006), (r, ln * 0.62), (r * 1.08, ln * 0.622), (r * 1.08, ln * 0.80)]
        prof += {"matita": [(r, ln * 0.82), (r, ln * 0.90), (r * 0.30, ln * 0.98), (0, ln)], "scatto": [(r * 0.95, ln * 0.90), (r * 0.5, ln * 0.905), (r * 0.5, ln), (0, ln)], "tappo": [(r * 1.1, ln * 0.97), (r * 0.7, ln), (0, ln)]}[tip]
        o = add("penna", turned(k, prof, at, ax, 9), plastic)
        inv = k.inverted()
        c0, c1 = srgb(col), srgb(tcol)
        def colr(c, n):
            q = inv @ V((c.x, -c.z, c.y)) - at
            t = q.dot(ax) / ln
            if tip == "matita":
                return srgb("#33302f") if t > 0.985 else srgb("#e8c79a") if t > 0.905 else c0
            return c1 if t > 0.62 else c0
        pens.append(paint(o, colr))

    pen(-0.034, 0.0095, 0.064, -0.02, 0.0034, "#e9e7ea", "scatto", "#3a4030")
    pen(-0.027, 0.0140, 0.052, -0.03, 0.0038, "#2f4fc4", "tappo", "#2f4fc4")
    pen(-0.0215, 0.0065, 0.076, 0.00, 0.0042, "#b32a22", "scatto", "#1c1a1c")
    pen(-0.0165, 0.0150, 0.050, 0.02, 0.0030, "#efeeea", "tappo", "#dfe2dc")
    pen(0.0195, 0.0062, 0.086, 0.015, 0.0034, "#eda52a", "matita", "#eda52a")
    pen(0.0270, 0.0075, 0.080, 0.02, 0.0040, "#4b62d6", "tappo", "#3a50c8")
    pen(0.0365, 0.0120, 0.060, 0.03, 0.0033, "#ecd12c", "scatto", "#e6b9c6")
    pen(0.0400, 0.0060, 0.052, 0.06, 0.0034, "#1f1d22", "tappo", "#1f1d22")
    clear = paint(add("plastiche", merge(case, pocket), glass), "#e6e8f4")
    edge = [k @ V((x, y, 0.0205)) for x, y in ((-0.042, 0.031), (-0.042, -0.044), (-0.034, -0.051), (0.034, -0.051), (0.042, -0.044), (0.042, 0.031), (0, 0.031), (-0.042, 0.031))]
    welt = bmesh.new()
    for a, b in zip(edge, edge[1:]):
        b2 = tube([a, a.lerp(b, 0.5), b], 0.0010, 2, 5)
        me = bpy.data.meshes.new("t")
        b2.to_mesh(me)
        b2.free()
        welt.from_mesh(me)
    welt_o = paint(add("saldature", welt, plastic), "#dfe1ee")
    clear.visible_shadow = False

    for o in out + [braces, bow, cord, clips, patch_o, adj]:
        weights(o, body, arm)
    chest = anchored(body, V((0.05, -0.06, 1.13)))
    for o in [clip_o, ringo, card, face, calc_o, small, ruler, clear, welt_o, *pens]:
        weights(o, body, arm, chest)
    pen_o = unite("penne", pens)
    return out + [braces, bow, cord, clips, patch_o, adj, clip_o, ringo, card, face, calc_o, small, ruler, pen_o, welt_o, clear]


def unite(name, objs):
    """Unisce oggetti già pesati (tiene pesi, UV e colori)."""
    for x in bpy.context.selected_objects:
        x.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


# ---------------------------------------------------------------- stampe dipinte sul capo


def pixels(path):
    """Immagine -> array (h, w, 4) sRGB 0..1, prima riga in alto."""
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = "Non-Color"
    w, h = im.size
    a = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1]


def save_image(arr, path):
    """array (h, w, 3) sRGB -> .jpg"""
    h, w = arr.shape[:2]
    im = bpy.data.images.new("tmp_stampa", w, h)
    im.colorspace_settings.name = "Non-Color"
    a = np.ones((h, w, 4), dtype=np.float32)
    a[..., :3] = arr[::-1]
    im.pixels.foreach_set(a.ravel())
    im.filepath_raw = path
    im.file_format = "JPEG"
    im.save(quality=93)
    bpy.data.images.remove(im)


def hexa(c):
    return np.array([int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)])


def printed(o, name, fn, chest, size=1024, rough=0.92):
    """
    Dipinge un capo intero: `fn(P, N)` -> colori sRGB. Il davanti (rettangolo `chest` = x0, x1, z0, z1) ha metà immagine,
    il resto (maniche, dietro) si divide l'altra metà.
    """
    me = o.data
    x0, x1, z0, z1 = chest
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    lay = me.uv_layers.new(name="UVMap")
    front = [p.normal.y < -0.30 and x0 < p.center.x < x1 and z0 < p.center.z < z1 for p in me.polygons]
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    me.polygons.foreach_set("select", [not f for f in front])
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.012, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    lay = me.uv_layers["UVMap"]
    split = 0.60
    uv = np.empty(len(me.loops) * 2)
    lay.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    rest = np.array([li for p, f in zip(me.polygons, front) if not f for li in p.loop_indices])
    lo, hi = uv[rest].min(0), uv[rest].max(0)
    uv[rest] = (uv[rest] - lo) / (hi - lo) * [1 - split - 0.012, 0.99] + [split + 0.008, 0.005]
    pad = 0.02
    for p, f in zip(me.polygons, front):
        if f:
            for li, vi in zip(p.loop_indices, p.vertices):
                c = me.vertices[vi].co
                uv[li] = [((c.x - x0 + pad) / (x1 - x0 + 2 * pad)) * split, (c.z - z0 + pad) / (z1 - z0 + 2 * pad)]
    lay.data.foreach_set("uv", uv.ravel())
    # Trasferimento: per ogni pixel il punto della stoffa.
    co = np.array([v.co for v in me.vertices])
    no = np.array([v.normal for v in me.vertices])
    pos, nor = np.zeros((size, size, 3)), np.zeros((size, size, 3))
    mask = np.zeros((size, size), bool)
    px = uv * size
    for p in me.polygons:
        ls, vs = list(p.loop_indices), list(p.vertices)
        for k in range(1, len(ls) - 1):
            t = px[[ls[0], ls[k], ls[k + 1]]]
            i = [vs[0], vs[k], vs[k + 1]]
            a, b = np.floor(t.min(0) - 1.6).astype(int), np.ceil(t.max(0) + 1.6).astype(int)
            a, b = np.clip(a, 0, size - 1), np.clip(b, 0, size - 1)
            gx, gy = np.meshgrid(np.arange(a[0], b[0] + 1) + 0.5, np.arange(a[1], b[1] + 1) + 0.5)
            d = (t[1, 1] - t[2, 1]) * (t[0, 0] - t[2, 0]) + (t[2, 0] - t[1, 0]) * (t[0, 1] - t[2, 1])
            if abs(d) < 1e-9:
                continue
            w0 = ((t[1, 1] - t[2, 1]) * (gx - t[2, 0]) + (t[2, 0] - t[1, 0]) * (gy - t[2, 1])) / d
            w1 = ((t[2, 1] - t[0, 1]) * (gx - t[2, 0]) + (t[0, 0] - t[2, 0]) * (gy - t[2, 1])) / d
            w = np.stack([w0, w1, 1 - w0 - w1], -1)
            inside = (w > 0).all(-1)
            # Un paio di pixel oltre il bordo, dove non c'è già stoffa vera.
            near = ~inside & (np.minimum(w, 0).sum(-1) * math.sqrt(abs(d)) > -2.2)
            yy, xx = np.arange(a[1], b[1] + 1), np.arange(a[0], b[0] + 1)
            sub = np.ix_(yy, xx)
            put = inside | (near & ~mask[sub] & (pos[sub].any(-1) == False))  # noqa: E712
            q, r = pos[sub], nor[sub]
            q[put], r[put] = (w @ co[i])[put], (w @ no[i])[put]
            pos[sub], nor[sub] = q, r
            mk = mask[sub]
            mk[inside] = True
            mask[sub] = mk
    live = pos.any(-1)
    P_, N_ = pos[live], nor[live]
    N_ /= np.linalg.norm(N_, axis=1, keepdims=True) + 1e-9
    img = np.zeros((size, size, 3))
    c = np.clip(fn(P_, N_), 0, 1)
    img[:] = c.mean(0)
    img[live] = c
    path = os.path.join(STAMPE, f"stampa_{name}.jpg")
    save_image(img[::-1], path)
    me.materials.clear()
    me.materials.append(image_material(f"stampa_{name}", path, rough))
    return paint(o, "#ffffff")


def chest_print(o, name, art, area, bg, rough=0.9, size=1024):
    """Figura stampata solo sul petto: `area` = (x0, x1, z0, z1) della figura; il resto prende la tinta piatta."""
    a = pixels(os.path.join(STAMPE, art))
    h, w = a.shape[:2]
    k = (size - 40) / max(w, h)
    ys = np.clip(((np.arange(size) - 20) / k).astype(int), -1, h)
    xs = np.clip(((np.arange(size) - 20) / k).astype(int), -1, w)
    img = np.ones((size, size, 3)) * hexa(bg)
    gy, gx = np.meshgrid(ys, xs, indexing="ij")
    ok = (gy >= 0) & (gy < h) & (gx >= 0) & (gx < w)
    s = a[np.clip(gy, 0, h - 1), np.clip(gx, 0, w - 1)]
    al = (s[..., 3] * ok)[..., None]
    img = img * (1 - al) + s[..., :3] * al
    path = os.path.join(STAMPE, f"stampa_{name}.jpg")
    save_image(img, path)
    x0, x1, z0, z1 = area
    me = o.data
    lay = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        f = p.normal.y < -0.15 and p.center.z < z1 + 0.06
        for li, vi in zip(p.loop_indices, p.vertices):
            c = me.vertices[vi].co
            u = (20 + (c.x - x0) / (x1 - x0) * w * k) / size
            v = (20 + (z1 - c.z) / (z1 - z0) * h * k) / size
            lay.data[li].uv = (min(0.996, max(0.004, u)), 1 - min(0.996, max(0.004, v))) if f else (0.004, 0.004)
    me.materials.clear()
    me.materials.append(image_material(f"stampa_{name}", path, rough))
    return paint(o, "#ffffff")


# ---------------------------------------------------------------- grembiule


def drape(trees, zs, angles, lift, slope=0.10, centre=0.03):
    """Raggio della stoffa che pende attorno al corpo: scende dritta dal punto più in fuori e rientra poco."""
    R = []
    for z in zs:
        row = []
        for a in angles:
            d = V((math.sin(a), -math.cos(a), 0))
            r = 0.0
            for t in trees:
                h = t.ray_cast(V((0, centre, z)) + d * 0.6, -d)
                if h[0]:
                    r = max(r, 0.6 - h[3])
            row.append(r + lift)
        R.append(row)
    for j in range(len(angles)):
        for i in range(1, len(zs)):
            R[i][j] = max(R[i][j], R[i - 1][j] - slope * (zs[i - 1] - zs[i]))
    for _ in range(5):
        R = [[(R[i][j] * 2 + R[i][max(0, j - 1)] + R[i][min(len(angles) - 1, j + 1)] + R[max(0, i - 1)][j] + R[min(len(zs) - 1, i + 1)][j]) / 6 for j in range(len(angles))] for i in range(len(zs))]
    return R


def leg_weights(c, split=0.045):
    """Pesi di un telo che copre le cosce: bacino in vita, poi la coscia del suo lato (seduti segue le gambe)."""
    t = smoothstep(0.93, 0.80, c.z)
    l = smoothstep(-split, split, c.x)
    up = {"Hips": 1 - t}
    if c.z > 0.94:
        k = smoothstep(0.94, 1.04, c.z)
        k2 = smoothstep(1.05, 1.15, c.z)
        up = {"Hips": 1 - k, "Spine02": k * (1 - k2), "Spine01": k * k2}
    out = {**up, "LeftUpLeg": t * l, "RightUpLeg": t * (1 - l)}
    return {b: w for b, w in out.items() if w > 0.003} 


def outfit_grembiule_kpmg(body, arm):
    """Maglietta grigia e grembiule rosso con il logo, cinghie regolabili, tasca e fiocco dietro."""
    cloth, twill, rubber, plastic = material("cotone", 0.9), material("tela", 0.9), material("gomma", 0.6), material("plastica", 0.4)
    print_ = image_material("stampa_kpmg", os.path.join(STAMPE, "stampa_kpmg.png"), 0.85)
    red = "#b3161e"
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    shirt, trim = tee(base, "#b9bbc1", cloth, 3000, low=0.885, out_=0.010)
    legs, legs_trim = trousers(body, "#2c2b31", twill, 2200, top=0.908, d=0.004, band=False)
    out = [shirt, trim, legs, legs_trim, *jeans_details(legs, legs_trim, twill, "#1c1b20", "#4c4a54", fly=False), *sneakers(body, "#8e1a20", "#f0eeea", "#eceaf0", twill, rubber)]
    front, tree = nearest(shirt)
    ltree = surface(legs).tree

    # Telo: sul petto aderisce, dalla vita in giù pende dritto e gira sui fianchi.
    zs = [1.231 - (1.231 - 0.585) * i / 30 for i in range(31)]
    ang = [math.radians(-110 + 220 * j / 72) for j in range(73)]
    R = drape((tree, ltree), zs, ang, 0.0058)
    half = lambda z: lerp_table([(0.585, 0.196), (0.95, 0.182), (1.03, 0.172), (1.10, 0.150), (1.231, 0.114)], z)

    def at(s, z, lift=0.0):
        """Punto del telo a distanza d'arco s dal centro."""
        i = min(len(zs) - 1.001, max(0, (1.231 - z) / (1.231 - 0.585) * 30))
        i0, ti = int(i), i - int(i)
        pt = lambda j: V((math.sin(ang[j]), -math.cos(ang[j]), 0)) * (R[i0][j] * (1 - ti) + R[i0 + 1][j] * ti + lift)
        j, left, step = 36, abs(s), 1 if s > 0 else -1
        while 0 < j < 72:
            a, b = pt(j), pt(j + step)
            l = (b - a).length
            if l >= left:
                p = a.lerp(b, left / l)
                return V((p.x, p.y + 0.03, z))
            left -= l
            j += step
        p = pt(j)
        return V((p.x, p.y + 0.03, z))

    bm = bmesh.new()
    lay = bm.loops.layers.uv.new("UVMap")
    U, k = 22, 0.2383 / 1024
    vs = []
    for z in zs:
        h = half(z)
        wave = smoothstep(0.95, 0.6, z) * 0.006
        vs.append([bm.verts.new(at(h * (-1 + 2 * j / U), z, wave * math.sin(j / U * math.pi * 7 + 0.6) * (0.4 + abs(j / U - 0.5) * 1.6))) for j in range(U + 1)])

    def uv_of(i, j):
        s, z = half(zs[i]) * (-1 + 2 * j / U), zs[i]
        x, y = 512 + s / k, 324 + (1.116 - z) / k
        return min(1010, max(14, x)) / 1024, 1 - min(640, max(14, y)) / 1024

    for i in range(len(zs) - 1):
        for j in range(U):
            f = bm.faces.new([vs[i][j], vs[i][j + 1], vs[i + 1][j + 1], vs[i + 1][j]])
            for l, (a, b) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))):
                l[lay].uv = uv_of(a, b)
    apron = add("grembiule", bm, print_)
    edging = rim(apron, lambda c: True, hem_section(0.0085, 0.0021, 0.0016), 96, 1)
    apply(apron, ("SOLIDIFY", {"thickness": 0.0022, "offset": -1}))
    paint(apron, "#ffffff")
    af, atree = nearest(apron)

    def patch(s0, s1, z0, z1, lift, nu=14, nv=8, round_=0.0):
        rows = []
        for i in range(nv + 1):
            z = z1 + (z0 - z1) * i / nv
            rows.append([at(s0 + (s1 - s0) * j / nu, z, lift * (1 if 0 < i <= nv and 0 < j < nu else 0.75)) for j in range(nu + 1)])
        return grid(rows)

    pocket = add("tasca", patch(-0.105, 0.105, 0.795, 0.925, 0.0052, 12, 5), twill)
    pocket_rim = rim(pocket, lambda c: True, hem_section(0.0060, 0.0016, 0.0010), 40, 0)
    apply(pocket, ("SOLIDIFY", {"thickness": 0.0030, "offset": -1}))
    paint(pocket, red)
    trims = paint(add("bordi", merge(edging, pocket_rim), twill), red)
    thread = [stitches(atree, [at(s, 1.219, 0.002) for s in (-0.106, -0.05, 0, 0.05, 0.106)]), stitches(surface(pocket).tree, [at(0, z, 0.006) for z in (0.915, 0.86, 0.80)])]
    thread_o = paint(add("cuciture_grembiule", merge(*thread), twill), "#d8545a")

    # Cinghie al collo: rosse, bordate di nero a destra e di bianco a sinistra, coi regolatori.
    def path(s):
        return [(s * 0.098, -0.06, 1.216), (s * 0.097, -0.055, 1.255), (s * 0.088, -0.03, 1.305), (s * 0.076, 0.010, 1.350), (s * 0.070, 0.055, 1.372), (s * 0.045, 0.088, 1.378), (0, 0.10, 1.374)]

    webs, buckles = [], []
    for s, side in ((-1, "#232126"), (1, "#ece6ea")):
        webs.append(paint(add("cinghia", strap(tree, path(s), 0.0128, 0.0022, 0.0020, 44, cross=3), twill), side))
        webs.append(paint(add("cinghia", strap(surface(webs[-1]).tree, path(s), 0.0062, 0.0004, 0.0014, 44, cross=2), twill), "#c0202a"))
        wf, wtree = nearest(webs[-2])
        p, n = wf(s * 0.0975, 1.247)
        m = frame(wf, s * 0.0975, 1.247)
        m = m @ Matrix.Rotation(math.radians(-s * 5), 4, "Z")
        for sx, sy, w, h in ((-0.0158, 0, 0.0042, 0.022), (0.0158, 0, 0.0042, 0.022), (0, 0.0092, 0.034, 0.0042), (0, -0.0092, 0.034, 0.0042), (0, 0, 0.034, 0.0036)):
            buckles.append(box(m, (sx, sy, 0.0030), (w, h, 0.0062), 0.0014, 1))
        webs.append(paint(add("cinghia", strap(atree, on(af, [(s * 0.0985, 1.200), (s * 0.0982, 1.216), (s * 0.0978, 1.228)]) + [wf(s * 0.0975, 1.240, 0.002)[0]], 0.0122, 0.0010, 0.0024, 8, smooth=1, cross=3), twill), side))
    buckle_o = paint(add("fibbie", merge(*buckles), plastic), "#26242a")

    # Targhetta.
    m = frame(af, 0.072, 1.192, 0.0012) @ Matrix.Rotation(math.radians(-3), 4, "Z")
    tag = paint(add("targhetta", box(m, (0, 0, 0.0018), (0.056, 0.0285, 0.0036), 0.0014), plastic), "#eceef2")
    tagp = paint(add("scritta", panel(m, (0, 0, 0.0037), 0.0535, 0.0262, (42, 702, 518, 938)), print_), "#ffffff")

    # Lacci in vita col fiocco dietro.
    ties = []
    for s in (-1, 1):
        e = at(s * half(1.02), 1.02)
        ties.append(strap(tree, [(e.x * 0.97, e.y - 0.012, 1.02), (e.x * 0.98, e.y + 0.02, 1.021), (s * 0.085, 0.108, 1.022), (s * 0.004, 0.112, 1.022)], 0.0095, 0.0016, 0.0020, 22, cross=3))
    yb = tree.ray_cast(V((0, 3, 1.022)), V((0, -1, 0)))[0].y + 0.004
    bmk = Matrix.Translation((0, yb, 1.022))
    ties.append(box(bmk, (0, 0.004, 0), (0.019, 0.013, 0.019), 0.005))
    for s in (-1, 1):
        loop = [(0, 0.004, 0), (s * 0.026, 0.013, 0.012), (s * 0.052, 0.013, 0.006), (s * 0.056, 0.007, -0.008), (s * 0.030, 0.003, -0.004), (0, 0.004, 0)]
        ties.append(tube([bmk @ V(p) for p in loop], 0.0088, 22, 8, flat=0.18, normal=(0, 0.35, 1)))
        tail = [(0, 0.004, 0), (s * 0.014, 0.010, -0.030), (s * 0.026, 0.008, -0.070), (s * 0.030, 0.012, -0.108)]
        ties.append(tube([bmk @ V(p) for p in tail], 0.0090, 14, 8, flat=0.16, normal=(0, 1, 0)))
    ties_o = paint(add("lacci_vita", merge(*ties), twill), red)

    for o in out + webs + [buckle_o, ties_o]:
        weights(o, body, arm)
    for o in (apron, trims, thread_o, pocket):
        weights(o, body, arm, leg_weights)
    rigid = anchored(body, V((0.07, -0.05, 1.19)), ("Spine", "Spine01", "Spine02"))
    for o in (tag, tagp):
        weights(o, body, arm, rigid)
    return out + [apron, trims, thread_o, pocket, unite("cinghie", webs), buckle_o, tag, tagp, ties_o]


# ---------------------------------------------------------------- salopette


def outfit_salopette(body, arm):
    """Salopette di jeans con fibbie e bottoni di metallo, tascone con la spiga, fazzoletto rosso al collo."""
    cloth, denim, rubber, metal = material("cotone", 0.9), material("jeans", 0.92), material("gomma", 0.6), material("metallo", 0.35, 0.6)
    blue, pale, dark, thread = "#446a99", "#6288b2", "#2f4f78", "#c9d0d8"
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    shirt, trim = tee(base, "#b9bbc1", cloth, 1500, low=1.0)
    whole = mannequin(body, 0.0095, 10, 0.04, 1.30)

    def edge(c):
        x = abs(c.x)
        bib = min(1.196 - c.z, (lerp_table([(1.0, 0.150), (1.05, 0.139), (1.10, 0.127), (1.196, 0.110)], c.z) - x) * 0.9)
        back = lerp_table([(0.0, 1.155), (0.045, 1.145), (0.085, 1.075), (0.125, 1.015), (0.2, 1.0)], x) - c.z
        t = smoothstep(0.015, 0.045, c.y)
        up = bib * (1 - t) + back * t
        return min(c.z - 0.108, 0.17 - x if c.z > 1.05 else 1, up if c.z > 1.0 else max(up, 0.004))

    def dd(c):
        f = noise.noise(V((c.x * 9, c.y * 9, c.z * 34))) * 0.004 * (math.exp(-(((c.z - 0.13) / 0.05) ** 2)) + 0.8 * math.exp(-(((c.z - 0.49) / 0.05) ** 2)) + 0.6 * math.exp(-(((c.z - 0.80) / 0.03) ** 2)))
        return 0.0125 + 0.006 * smoothstep(0.7, 0.3, c.z) + 0.004 * math.exp(-(((c.z - 0.90) / 0.07) ** 2)) + f

    def shade(c, n):
        """Jeans: più chiaro dove si consuma (cosce, ginocchia), più scuro all'interno."""
        y, z, x = c.y, c.z, abs(c.x)
        worn = max(0, n.y * -1) * (0.55 * math.exp(-(((y - 0.66) / 0.14) ** 2)) + 0.35 * math.exp(-(((y - 0.42) / 0.09) ** 2)))
        g = 0.5 + 0.5 * noise.noise(V((c.x * 60, c.z * 60, y * 60))) + 0.25 * noise.noise(V((c.x * 14, c.z * 14, y * 14)))
        a, b = srgb(blue), srgb(pale)
        k = min(1, max(0, worn + 0.22 * (g - 0.5)))
        return tuple(p + (q - p) * k for p, q in zip(a, b))

    over = shell(whole, dd, edge, "salopette", denim, blue, 3500)
    paint(over, shade)
    front, tree = nearest(over)
    rims = [rim(over, lambda c: c.z > 0.9, hem_section(0.010, 0.0030, 0.0022), 84, 3)]
    for s in (-1, 1):
        rims.append(rim(over, lambda c, s=s: s * c.x > 0 and c.z < 0.125, hem_section(0.034, 0.0090, 0.004), 28, 3))
    trims = paint(add("bordi", merge(*rims), denim), pale)
    everything = nearest(over)

    def patch(x0, x1, z0, z1, lift, nu, nv, corner=0.0):
        rows = []
        for i in range(nv + 1):
            z = z1 + (z0 - z1) * i / nv
            cut = corner * max(0, (i / nv - 0.75) / 0.25)
            rows.append([front(x0 + cut + (x1 - x0 - 2 * cut) * j / nu, z, lift)[0] for j in range(nu + 1)])
        return grid(rows)

    # Tascone sul petto, tasche davanti e dietro.
    pocket = add("tascone", patch(-0.070, 0.070, 1.000, 1.122, 0.0040, 12, 10, 0.010), denim)
    prim = rim(pocket, lambda c: True, hem_section(0.0060, 0.0018, 0.0012), 36, 0)
    apply(pocket, ("SOLIDIFY", {"thickness": 0.0036, "offset": -1}))
    paint(pocket, shade)
    prim = paint(add("bordo_tascone", prim, denim), blue)
    pf, ptree = nearest(pocket)
    lines = [ribbon(front, [(s * 0.066, 0.965), (s * 0.080, 0.925), (s * 0.118, 0.905)], 0.0024, -0.0004, 12, 0.0018) for s in (-1, 1)]
    lines += [ribbon(front, [(-0.13, 0.998), (0, 0.996), (0.13, 0.998)], 0.0045, -0.0004, 24, 0.0022)]
    lines_o = paint(add("costure", merge(*lines), denim), dark)
    st = [
        stitches(tree, on(front, [(x, 1.184) for x in (-0.098, -0.05, 0, 0.05, 0.098)])),
        stitches(ptree, on(pf, [(-0.064, 1.111), (0, 1.111), (0.064, 1.111)]), lift=0.0014),
        stitches(ptree, on(pf, [(-0.0625, 1.108), (-0.0625, 1.05), (-0.060, 1.010)]), lift=0.0012),
        stitches(ptree, on(pf, [(0.0625, 1.108), (0.0625, 1.05), (0.060, 1.010)]), lift=0.0012),
    ]
    for s in (-1, 1):
        st.append(stitches(tree, on(front, [(s * 0.099, 1.180), (s * 0.108, 1.13), (s * 0.117, 1.08), (s * 0.127, 1.03)])))
        st.append(stitches(tree, on(front, [(s * 0.060, 0.962), (s * 0.075, 0.918), (s * 0.116, 0.898)])))
        st.append(stitches(tree, [(s * 0.150, 0.035, z) for z in (0.95, 0.80, 0.60, 0.40, 0.25, 0.155)], length=0.008, gap=0.006))
        p = [tree.ray_cast(V((s * x, 3, z)), V((0, -1, 0)))[0] for x, z in ((0.034, 0.895), (0.102, 0.895), (0.100, 0.830), (0.068, 0.812), (0.036, 0.830), (0.034, 0.895))]
        st.append(stitches(tree, p, length=0.006, gap=0.004))
    st_o = paint(add("cuciture", merge(*st), denim), thread)

    # Spallacci: dalla fibbia, sopra la spalla, incrociati dietro.
    straps, seams = [], []
    for s in (-1, 1):
        p = [(s * 0.1075, -0.05, 1.238), (s * 0.113, -0.04, 1.29), (s * 0.108, 0.0, 1.350), (s * 0.095, 0.055, 1.365), (s * 0.060, 0.105, 1.29), (s * 0.010, 0.112, 1.19), (-s * 0.030, 0.112, 1.125)]
        straps.append(strap(surface(shirt).tree, p, 0.0215, 0.0030 + 0.0012 * (s + 1), 0.0032, 32, cross=4))
    straps_o = add("spallacci", merge(*straps), denim)
    paint(straps_o, shade)
    sf, stree = nearest(straps_o)
    for s in (-1, 1):
        for k in (-0.0165, 0.0165):
            p = [(s * 0.1075 + k, -0.06, 1.246), (s * 0.113 + k, -0.05, 1.29), (s * 0.108 + k, 0.0, 1.355), (s * 0.095 + k, 0.055, 1.372)]
            seams.append(stitches(stree, p, lift=0.0005))
    seams_o = paint(add("cuciture_spallacci", merge(*seams), denim), thread)

    # Fibbie di filo metallico col gancio sul bottone.
    wire, discs, rolls = [], [], []
    for s in (-1, 1):
        p, _ = front(s * 0.0985, 1.176)
        m = frame(front, s * 0.0985, 1.176, 0.003, flat=0.55)
        discs.append(turned(m, [(0.0065, 0.0), (0.0065, 0.004), (0.0128, 0.0045), (0.0140, 0.0062), (0.0136, 0.0082), (0.0115, 0.0092), (0.0095, 0.0086), (0, 0.0084)], (0, 0, 0), (0, 0, 1), 14))
        q, _ = sf(s * 0.1075, 1.243, 0.0035)
        top = m.inverted() @ q
        m2 = Matrix.Translation((0, 0, 0))
        zt = lambda y: 0.0030 + (top.z - 0.0030) * min(1, max(0, (y - 0.02) / max(0.01, top.y - 0.02)))
        dx = top.x
        pts = [(-0.0105, -0.001), (-0.0105, 0.010), (-0.0055, 0.019), (-0.0075, 0.0255), (dx - 0.024, 0.031), (dx - 0.026, 0.038), (dx - 0.026, 0.058), (dx - 0.022, 0.063), (dx + 0.022, 0.063), (dx + 0.026, 0.058), (dx + 0.026, 0.038), (dx + 0.024, 0.031), (0.0075, 0.0255), (0.0055, 0.019), (0.0105, 0.010), (0.0105, -0.001), (0.0, -0.0112), (-0.0105, -0.001)]
        # Spigoli vivi: due punti vicini a ogni angolo.
        fine = []
        for a, b in zip(pts, pts[1:]):
            a, b = V((*a, 0)), V((*b, 0))
            fine += [a.lerp(b, 0.12), a.lerp(b, 0.88)]
        fine.append(fine[0])
        wire.append(tube([m @ V((c.x, c.y, zt(c.y) + 0.001)) for c in fine], 0.0021, len(fine) + 8, 5))
        wire.append(tube([m @ V((dx + x, 0.045, zt(0.045) + 0.001)) for x in (-0.026, 0, 0.026)], 0.0018, 4, 6))
        rolls.append(tube([m @ V((dx + x, 0.0475, zt(0.0475) + 0.0005)) for x in (-0.021, 0, 0.021)], 0.0062, 6, 10))
    wire_o = paint(add("fibbie", merge(*wire), metal), "#b9bcc4")
    disc_o = paint(add("bottoni", merge(*discs), metal), "#b5aaa2")
    roll_o = paint(add("risvolti", merge(*rolls), denim), blue)

    # Spiga nel tascone.
    m = frame(pf, 0.036, 1.116, 0.001, flat=0.3) @ Matrix.Rotation(math.radians(-27), 4, "Z")
    ear = [tube([m @ V((0, -0.004, 0)), m @ V((0.001, 0.012, 0.003)), m @ V((0, 0.030, 0.004))], 0.0011, 6, 6)]
    for i in range(7):
        for s in (-1, 0, 1):
            y = 0.026 + i * 0.0062 + (0.003 if s == 0 else 0)
            k = 1 - 0.07 * i
            ax = V((s * 0.55, 1, 0.12 if s else 0.45)).normalized()
            prof = [(0, 0), (0.0026 * k, 0.0035), (0.0028 * k, 0.0065), (0.0016 * k, 0.0105), (0, 0.0145)]
            ear.append(turned(m, prof, (s * 0.0024 * k, y, 0.004 + (0.0018 if s == 0 else 0)), ax, 5))
    ear_o = paint(add("spiga", merge(*ear), cloth), "#d69a4a")

    scarf, knot = neckerchief(shirt, "#b5322c")
    shoes = sneakers(body, "#7a4c30", "#33261f", "#d9b98a", denim, rubber)
    out = [shirt, trim, over, trims, pocket, prim, lines_o, st_o, straps_o, seams_o]
    for o in out + shoes:
        weights(o, body, arm)
    for o in (wire_o, disc_o, roll_o):
        weights(o, body, arm, anchored(body, V((0, -0.06, 1.18))))
    weights(ear_o, body, arm, anchored(body, V((0.03, -0.06, 1.12))))
    for o in (scarf, knot):
        weights(o, body, arm, lambda c: {"Spine": 1 - 0.4 * smoothstep(1.34, 1.40, c.z), "neck": 0.4 * smoothstep(1.34, 1.40, c.z) + 1e-4})
    return out + shoes + [unite("metalli", [wire_o]), disc_o, roll_o, ear_o, scarf, knot]


def neckerchief(shirt, color):
    """Fazzoletto: rotolo al collo, pieghe a V che scendono nella punta davanti, nodo dietro."""
    fab = material("fazzoletto", 0.88)
    tree = surface(shirt).tree
    U, W = 64, 12
    rows = []
    for j in range(U):
        a = -math.pi + 2 * math.pi * j / U
        f = max(0, math.cos(a / 2)) ** 1.0
        d = V((math.sin(a), -math.cos(a), 0))
        # Quanto scende il bordo libero: punta davanti, corto dietro.
        aa = abs(a)
        low = lerp_table([(0.0, 1.205), (0.22, 1.232), (0.50, 1.268), (0.80, 1.292), (1.2, 1.312), (1.7, 1.328), (2.4, 1.335), (3.15, 1.330)], aa, soft=False)
        if 0.40 < aa < 0.52:
            low += 0.012 * (1 - abs(aa - 0.46) / 0.06)
        top = 1.352 + 0.030 * (1 - math.cos(a)) / 2 + 0.008 * math.sin(aa * 1.0)
        rin = 0.0600 + 0.004 * (1 + math.cos(a)) / 2
        row = []
        for i in range(W):
            t = i / (W - 1)
            if t < 0.14:
                # interno del rotolo
                r, z = rin + 0.001, top - 0.022 + 0.022 * t / 0.14
            else:
                u = (t - 0.14) / 0.86
                z = top + 0.004 * math.sin(min(1, u * 5) * math.pi) - (top - low) * max(0, u - 0.05) / 0.95
                bulge = 0.020 * math.sin(math.pi * min(1, u * 1.9)) + 0.030 * u ** 0.8
                r = rin + 0.004 + bulge
            p = V((0, NECK.y, z)) + d * r
            if t >= 0.14:
                u = (t - 0.14) / 0.86
                # Pieghe a V: onde che seguono la distanza dal bordo di sopra e scendono verso il centro.
                fold = math.sin(u * 15 + 2.2 * f * math.cos(aa * 1.3) + 0.5 * math.sin(a * 3)) * 0.0042 * math.sin(math.pi * min(1, u * 1.05)) * (0.35 + 0.65 * f)
                p = V((0, NECK.y, z)) + d * (r + fold + 0.0015 * noise.noise(V((a * 3, u * 6, 1))))
                # Appoggiato sulla stoffa: mai sotto, e il bordo libero non resta per aria.
                h = tree.find_nearest(p)
                need = 0.0045 + 0.011 * math.sin(math.pi * min(1, u * 1.15)) * (0.35 + 0.65 * f) + fold * 0.6
                far = (p - h[0]).dot(h[1])
                if far < need or u > 0.55:
                    p += h[1] * (need - far) * (1 if far < need else (u - 0.55) / 0.45)
            row.append(p)
        rows.append(row)
    bm = grid(rows, close_v=True)
    o = add("fazzoletto", bm, fab)
    apply(o, ("SMOOTH", {"factor": 0.5, "iterations": 2}))
    fold_rim(o, -0.0024, 0.006)

    def col(c, n):
        a = srgb(color)
        w = max(0, noise.noise(V((c.x * 45, c.y * 45, c.z * 45))) - 0.38) * 1.5
        k = 1 + 0.10 * noise.noise(V((c.x * 20, c.y * 20, c.z * 20)))
        return tuple(min(1, v * k + (q - v) * w) for v, q in zip(a, srgb("#e29a86")))

    paint(o, col)
    y = 0.118
    k = [box(Matrix.Identity(4), (0, y + 0.004, 1.342), (0.026, 0.022, 0.024), 0.008, 3)]
    for s in (-1, 1):
        k.append(tube([(0, y, 1.342), (s * 0.020, y + 0.012, 1.325), (s * 0.034, y + 0.008, 1.295), (s * 0.042, y + 0.010, 1.268)], lambda t: 0.006 + 0.010 * math.sin(min(1, t * 1.25) * math.pi * 0.62), 12, 10, flat=0.30, normal=(0, 1, 0)))
    return o, paint(add("nodo", merge(*k), fab), color)


# ---------------------------------------------------------------- maglioni


def jumper(body, base, tris=6200, low=0.905, cuff=0.553, neck=0.080):
    """Maglione morbido: corpo e maniche in un pezzo; torna anche i tagli per i bordi a coste."""

    def dd(c):
        x = abs(c.x)
        arm_ = smoothstep(0.16, 0.22, x)
        loose = 0.013 + 0.006 * smoothstep(0.24, 0.40, x) + 0.006 * smoothstep(0.44, 0.52, x)
        waist = 0.004 * smoothstep(1.10, 1.0, c.z) * smoothstep(low, low + 0.05, c.z)
        wave = noise.noise(V((c.x * 11, c.y * 11, c.z * 16 + 5))) * 0.0030 * smoothstep(1.12, 1.0, c.z)
        return (0.012 + waist + wave) * (1 - arm_) + (loose + folds(c, 1.25)) * arm_

    return shell(base, dd, lambda c: min(cuff - abs(c.x), radial(c) - neck if c.z > 1.27 else 1, c.z - low), "maglione", material("maglia", 0.95), "#ffffff", tris, 1)


def knit_trims(o, colors, neck=0.080, low=0.905, cuff=0.553):
    """Collo, polsini e fondo a coste vere, più scuri nelle valli."""
    mat = material("coste", 0.95)
    c_neck, c_cuff, c_hem = colors
    out = [
        (ribbed(o, lambda c: radial(c) < neck + 0.013 and c.z > 1.27, 0.007, 0.018, 0.0070, 78, 0.16, 12), c_neck, "collo"),
        (ribbed(o, lambda c: c.z < low + 0.015, 0.006, 0.040, 0.0050, 92, 0.22, 4), c_hem, "fondo"),
    ]
    for s in (-1, 1):
        out.append((ribbed(o, lambda c, s=s: s * c.x > cuff - 0.012, 0.006, 0.036, 0.0052, 30, 0.22, 4), c_cuff, "polsino"))
    objs = []
    for bm, col, n in out:
        # Il colore segue la costa: i vertici dispari (alti) chiari, i pari scuri.
        order = [v.index for v in bm.verts]
        t = add(n, bm, mat)
        paint(t, col)
        at = t.data.color_attributes["Color"].data
        for i in range(len(at)):
            if (i // 8) % 2 == 0:
                at[i].color = (*(v * 0.62 for v in at[i].color[:3]), 1)
        objs.append(t)
    return objs


def yoke(P_, k=1.19, z0=1.4047):
    """Distanza dal collo lungo la stoffa (sprone tondo): vale sul petto, sulla schiena e sulle spalle."""
    x, z = np.abs(P_[:, 0]), np.maximum(0, z0 - P_[:, 2]) * k
    return (x**4 + z**4) ** 0.25


def star(a, b, r):
    """Fiocco norvegese a otto petali, in punti maglia interi."""
    a, b = np.abs(a), np.abs(b)
    m, n = np.maximum(a, b), np.minimum(a, b)
    return (n >= 1) & (m >= n + 1) & (n <= r // 2) & (m - n <= r // 2)


def crystal(a, b, r):
    """Fiocco di neve a raggi con le punte ramificate."""
    a, b = np.abs(a), np.abs(b)
    m, n = np.maximum(a, b), np.minimum(a, b)
    return ((n == 0) & (m <= r) & (m > 0)) | ((m == n) & (m <= int(r * 0.75))) | ((n == 1) & (m == r - 1)) | ((m == n + 2) & (m == int(r * 0.75) + 1))


def scatter(o, field, gap, seed=3, border=0.012):
    """Punti sparsi sulla stoffa, a distanza minima `gap`, dove field(co) è vero."""
    rng = np.random.default_rng(seed)
    pts = []
    vs = [v for v in o.data.vertices if field(v.co)]
    for i in rng.permutation(len(vs)):
        c = vs[i].co
        if all((c - q[0]).length > gap for q in pts):
            pts.append((c.copy(), vs[i].normal.copy()))
    return pts


def stamps(P_, centres, cell):
    """Per ogni punto: motivo più vicino e coordinate in punti maglia nel suo piano (su = verso il collo o la spalla)."""
    C = np.array([c[0] for c in centres])
    best, dist = np.zeros(len(P_), int), np.full(len(P_), 9.0)
    for i in range(len(C)):
        d = np.linalg.norm(P_ - C[i], axis=1)
        m = d < dist
        best[m], dist[m] = i, d[m]
    R, U = [], []
    for c, n, *_ in centres:
        up = V((-math.copysign(1, c.x), 0, 0)) if abs(c.x) > 0.175 else V((-c.x * 2.0 if c.z > 1.30 else 0, 0, 1))
        up = (up - n * up.dot(n)).normalized()
        r = up.cross(n).normalized()
        R.append(r)
        U.append(up)
    R, U = np.array(R), np.array(U)
    d = P_ - C[best]
    a = np.rint((d * R[best]).sum(1) / cell).astype(int)
    b = np.rint((d * U[best]).sum(1) / cell).astype(int)
    return best, a, b, dist


def ring_points(o, D, xs, arms, k=1.19, z0=1.4047):
    """Centri di motivi lungo la linea a distanza D dello sprone: petto, schiena e giro delle spalle."""
    tree = surface(o).tree
    out = []
    for y0 in (-1, 1):
        for x in xs:
            z = z0 - max(1e-9, D**4 - x**4) ** 0.25 / k
            h = tree.ray_cast(V((x, 3 * y0, z)), V((0, -y0, 0)))
            if h[0]:
                out.append((h[0], h[1]))
    for s in (-1, 1):
        for a in arms:
            d = V((0, math.sin(math.radians(a)), math.cos(math.radians(a))))
            h = tree.ray_cast(V((s * D, 0.040, 1.285)) + d * 0.5, -d)
            if h[0]:
                out.append((h[0], h[1]))
    return out


def knit_shade(P_, N_, cell=0.0044):
    """Le maglie: file di V appena accennate, lungo il busto o lungo la manica."""
    x, y, z = P_.T
    sl = np.abs(x) > 0.185
    side = np.abs(N_[:, 0]) > 0.75
    u = np.where(sl, np.where(np.abs(N_[:, 2]) > 0.7, y, z), np.where(side, y, x))
    v = np.where(sl, np.abs(x), z)
    a = np.abs(((u / cell) % 1) - 0.5) * 2
    w = ((v / cell * 1.25 + a * 0.55) % 1)
    return (1 - 0.13 * (np.abs(w - 0.5) * 2) ** 2 - 0.10 * (a > 0.86))[:, None]


def outfit_maglione_elfo(body, arm):
    """Maglione blu di Natale: sprone rosso e verde coi fiocchi, elfo sul petto, alberelli in fondo."""
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    o = jumper(body, base)
    navy, red, green, white, brick = (hexa(c) for c in ("#1d2550", "#b5222a", "#14713a", "#f1eef0", "#8e2430"))
    big = ring_points(o, 0.1585, (-0.094, -0.047, 0, 0.047, 0.094), (-52, 0, 52))
    mini = ring_points(o, 0.1585, (-0.118, -0.0705, -0.0235, 0.0235, 0.0705, 0.118), (-26, 26))
    rays = ring_points(o, 0.1225, tuple(-0.088 + 0.022 * i for i in range(9)), (-70, -42, -14, 14, 42, 70))
    field = scatter(o, lambda c: yoke(np.array([[c.x, c.y, c.z]]))[0] > 0.205 and c.z > (0.94 if abs(c.x) < 0.17 else 0) and abs(c.x) < 0.545 and not (abs(c.x) < 0.19 and 1.044 < c.z < 1.106) and not 0.385 < abs(c.x) < 0.42, 0.036)
    rng = np.random.default_rng(5)
    kind = rng.choice([3, 4, 1, 0, 0], len(field))
    tree = surface(o).tree
    low = []
    for i in range(22):
        t = 2 * math.pi * (i + 0.5) / 22
        d = V((math.sin(t) * 1.0, -math.cos(t), 0)).normalized()
        h = tree.ray_cast(V((0, 0.02, 1.072)) + d * 0.5, -d)
        low.append((h[0], h[1], i))
    for s in (-1, 1):
        for i in range(9):
            t = 2 * math.pi * i / 9
            d = V((0, math.cos(t), math.sin(t)))
            h = tree.ray_cast(V((s * 0.402, 0.037, 1.281)) + d * 0.3, -d)
            low.append((h[0], h[1], i))
    elf = pixels(os.path.join(STAMPE, "elfo.png"))

    def draw(P_, N_):
        n = len(P_)
        c = 0.0026
        Q = np.round(P_ / c) * c
        D = yoke(Q)
        az = np.arctan2(Q[:, 0], np.where(Q[:, 1] < 0.04, 1, -1) * 0.1)
        s = np.where(np.abs(Q[:, 0]) > 0.15, Q[:, 1], Q[:, 0])
        saw = np.abs(((s / 0.0105) % 1) - 0.5) * 2
        col = np.tile(navy, (n, 1))
        col[D < 0.1795 + 0.0028 * saw] = green
        col[D < 0.1395 + 0.0028 * saw] = white
        col[D < 0.1368 + 0.0028 * saw] = red
        dots = ((np.rint(s / c) % 4) < 2)
        for d0, w in ((0.1870, 0.0016), (0.1935, 0.0014)):
            col[(np.abs(D - d0) < w) & dots] = brick
        col[(np.abs(D - 0.1080) < 0.0014) & ((np.rint(s / c) % 5) < 1)] = white
        for cs, r, f, cell in ((big, 8, star, 0.00235), (mini, 3, crystal, 0.0019), (rays, 5, crystal, 0.0018)):
            _, a, b, d = stamps(P_, cs, cell)
            col[f(a, b, r) & (d < 0.03)] = white
        i, a, b, d = stamps(P_, field, 0.0021)
        k = kind[i]
        col[(k > 1) & crystal(a, b, 4) & (d < 0.03)] = white
        col[(k == 3) & (np.maximum(np.abs(a), np.abs(b)) <= 2) & ((np.abs(a) + np.abs(b)) % 2 == 0)] = white
        col[(k < 2) & (np.abs(a) + np.abs(b) <= 1)] = white
        # Alberelli, cappelli e scarpette in fondo.
        i, a, b, d = stamps(P_, low, 0.0020)
        k = np.array([q[2] % 4 for q in low])[i]
        near = d < 0.03
        b2 = b + 8
        tree_ = (b2 >= 2) & (b2 <= 15) & (np.abs(a) <= np.where(b2 < 6, 5.5 - (b2 - 2) * 0.9, np.where(b2 < 11, 4.4 - (b2 - 6) * 0.8, 3.2 - (b2 - 11) * 0.8))) | ((np.abs(a) <= 1) & (b2 >= 0) & (b2 < 2))
        col[near & (k % 2 == 0) & tree_] = white
        hat = (b2 >= 3) & (b2 <= 11) & (a >= -6 + (b2 - 3) * 0.9) & (a <= 5 - (b2 - 3) * 0.12)
        col[near & (k == 1) & hat] = hexa("#c02a2c")
        col[near & (k == 1) & (b2 >= 0) & (b2 < 3) & (np.abs(a) <= 7)] = green
        col[near & (k == 1) & ((a - 5) ** 2 + (b2 - 12) ** 2 <= 3)] = green
        for q, cc in ((-4, green), (4, hexa("#c02a2c"))):
            sh = ((b2 >= 0) & (b2 < 3) & (np.abs(a - q) <= 3)) | ((b2 >= 3) & (b2 < 7) & (np.abs(a - q - 2) <= 1)) | ((b2 == 3) & (a - q == -3))
            col[near & (k == 3) & sh] = cc
        for z in (1.050, 0.965):
            line = (np.abs(Q[:, 2] - z) < 0.0014) & (np.abs(Q[:, 0]) < 0.19) & ((np.rint((Q[:, 0] + Q[:, 1]) / c) % 4) < 2)
            col[line] = brick
        for x in (0.378, 0.427, 0.50):
            col[(np.abs(np.abs(Q[:, 0]) - x) < 0.0014) & ((np.rint((Q[:, 1] + Q[:, 2]) / c) % 4) < 2)] = brick
        col *= knit_shade(P_, N_)
        # L'elfo, stampato sopra la maglia.
        h, w = elf.shape[:2]
        gx = ((P_[:, 0] + 0.0900) / 0.1923 * w).astype(int)
        gy = ((1.2885 - P_[:, 2]) / 0.2353 * h).astype(int)
        ok = (gx >= 0) & (gx < w) & (gy >= 0) & (gy < h) & (N_[:, 1] < -0.1)
        px = elf[np.clip(gy, 0, h - 1), np.clip(gx, 0, w - 1)]
        al = (px[:, 3] * ok)[:, None]
        # Il fondo blu rimasto dentro la figura prende il blu della maglia.
        nv = (px[:, 2] > px[:, 0] * 1.35) & (px[:, 2] > px[:, 1] * 1.25) & (px[:, 2] < 0.42)
        ink = np.where(nv[:, None], navy, np.clip((px[:, :3] - 0.02) * 1.06, 0, 1))
        return col * (1 - al) + ink * al * (0.35 + 0.65 * knit_shade(P_, N_))

    printed(o, "elfo", draw, (-0.150, 0.150, 0.905, 1.325))
    trims = knit_trims(o, ("#232c5a", "#232c5a", "#232c5a"))
    twill, rubber = material("tela", 0.9), material("gomma", 0.6)
    legs, legs_trim = trousers(body, "#6d5a48", twill, 2200, top=0.93, d=0.0045, band=False)
    out = [o, *trims, legs, legs_trim, *sneakers(body, "#2f6b43", "#f0eeea", "#c5333a", twill, rubber)]
    for x in out:
        weights(x, body, arm)
    return out


def outfit_maglione_rosso(body, arm):
    """Maglione rosso e senape coi fiocchi norvegesi e il disegno peloso davanti."""
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    o = jumper(body, base)
    deep, gold, grey, white, orange, lilac = (hexa(c) for c in ("#96121f", "#e2b75b", "#9a8a8c", "#f4eef0", "#d8472a", "#cfb0dc"))
    red2 = hexa("#a3142a")
    big = ring_points(o, 0.1450, (-0.118, 0.118, -0.052, 0.0, 0.052), (-56, 0, 56))
    mid = ring_points(o, 0.1450, (-0.085, -0.026, 0.026, 0.085), (-28, 28))
    tree = surface(o).tree
    large = []
    for i in range(12):
        t = 2 * math.pi * (i + 0.5) / 12
        d = V((math.sin(t), -math.cos(t), 0))
        h = tree.ray_cast(V((0, 0.02, 1.115)) + d * 0.5, -d)
        large.append((h[0], h[1]))
    for s in (-1, 1):
        for i in range(5):
            t = 2 * math.pi * (i + 0.25) / 5
            d = V((0, math.cos(t), math.sin(t)))
            h = tree.ray_cast(V((s * 0.325, 0.037, 1.281)) + d * 0.3, -d)
            large.append((h[0], h[1]))
    field = scatter(o, lambda c: yoke(np.array([[c.x, c.y, c.z]]))[0] > 0.215 and min((c - q[0]).length for q in large) > 0.038, 0.027, 9)
    fig = pixels(os.path.join(STAMPE, "rosso.png"))

    def draw(P_, N_):
        n, c = len(P_), 0.0028
        Q = np.round(P_ / c) * c
        D = yoke(Q)
        s = np.where(np.abs(Q[:, 0]) > 0.16, Q[:, 1], Q[:, 0])
        saw = np.abs(((s / 0.031) % 1) - 0.5) * 2
        w = 0.0095 * saw
        col = np.tile(deep, (n, 1))
        for lim, cc in ((0.2030, grey), (0.1990, gold), (0.1845, orange), (0.1808, red2), (0.1150, grey), (0.1115, gold)):
            col[D < lim + (w if lim > 0.12 else 0.0095 - w)] = cc
        _, a, b, d = stamps(P_, big, 0.0024)
        col[star(a, b, 8) & (d < 0.03)] = white
        _, a, b, d = stamps(P_, mid, 0.0021)
        col[crystal(a, b, 7) & (d < 0.03)] = hexa("#d98a93")
        i, a, b, d = stamps(P_, big + mid, 0.0024)
        plus = (np.abs(a) + np.abs(b - 0) <= 1)
        dm = np.abs(D - 0.1450) > 0.013
        i, a, b, d = stamps(P_, large, 0.0024)
        aa, bb = np.abs(a), np.abs(b)
        m, k = np.maximum(aa, bb), np.minimum(aa, bb)
        petal = ((k <= np.where(m < 8, m // 3, (13 - m) // 2)) & (m >= 2) & (m <= 12)) | ((aa == bb) & (aa <= 7) & (aa > 1))
        col[petal & (d < 0.036)] = np.where((bb > aa)[:, None], white, lilac)[petal & (d < 0.036)]
        i, a, b, d = stamps(P_, field, 0.0021)
        col[(np.abs(a) + np.abs(b) <= 1 + (i % 3 == 0)) & ((np.abs(a) == 0) | (np.abs(b) == 0))] = white
        # Disegno davanti, a punti maglia di 3 mm.
        h, wd = fig.shape[:2]
        gx = np.floor(P_[:, 0] / 0.003 + wd / 2).astype(int)
        gy = np.floor((1.347 - P_[:, 2]) / 0.003).astype(int)
        ok = (gx >= 0) & (gx < wd) & (gy < h) & (N_[:, 1] < -0.05) & (P_[:, 1] < 0.03)
        px = fig[np.clip(gy, 0, h - 1), np.clip(gx, 0, wd - 1)]
        al = ok & (px[:, 3] > 0.5)
        col[al] = px[al, :3]
        side = ok & (np.abs(np.abs(P_[:, 0]) - 0.0865) < 0.0045) & (P_[:, 2] > 1.215)
        col[side] = hexa("#1b1817")
        return col * knit_shade(P_, N_)

    printed(o, "rosso", draw, (-0.150, 0.150, 0.905, 1.325))
    trims = knit_trims(o, ("#d3a344", "#96121f", "#96121f"))
    twill, rubber = material("tela", 0.9), material("gomma", 0.6)
    legs, legs_trim = trousers(body, "#33503f", twill, 2200, top=0.93, d=0.0045, band=False)
    out = [o, *trims, legs, legs_trim, *sneakers(body, "#6d452c", "#e9dfcf", "#d9b98a", twill, rubber)]
    for x in out:
        weights(x, body, arm)
    return out


# ---------------------------------------------------------------- capi aperti: bordi ripiegati, colletto, bavero


def fold_rim(o, thick=0.0045, depth=0.012):
    """Spessore solo ai bordi, ripiegati in dentro: l'interno resta a una faccia."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    edges = [e for e in bm.edges if e.is_boundary]
    a, b = {}, {}
    for v in {v for e in edges for v in e.verts}:
        n = v.normal.copy()
        t = sum((e.other_vert(v).co - v.co for e in v.link_edges if not e.is_boundary), V())
        t -= n * t.dot(n)
        t = t.normalized() if t.length > 1e-9 else V()
        a[v], b[v] = v.co - n * thick, v.co - n * thick * 1.2 + t * depth
    a, b = {v: bm.verts.new(c) for v, c in a.items()}, {v: bm.verts.new(c) for v, c in b.items()}
    # Il risvolto ha vertici suoi: la sua ombra non macchia la stoffa di fuori.
    own = {v: bm.verts.new(v.co) for v in a}
    for e in edges:
        l = e.link_loops[0]
        p, q = l.vert, l.link_loop_next.vert
        bm.faces.new([own[q], own[p], a[p], a[q]])
        bm.faces.new([a[q], a[p], b[p], b[q]])
    bm.to_mesh(o.data)
    bm.free()
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def above(tree, p, lift):
    """Se p è sotto la stoffa (o troppo vicino) lo riporta fuori di `lift`."""
    h = tree.find_nearest(p)
    far = (p - h[0]).dot(h[1])
    return p + h[1] * (lift - far) if far < lift else p


def sheet(keys, n, tree, lifts):
    """Superficie tra stazioni di punti (colletti): curve morbide da una stazione all'altra, sempre sopra la stoffa."""
    cols = [catmull([k[c] for k in keys], n) for c in range(len(keys[0]))]
    return [[above(tree, col[i], l) if l is not None else col[i] for col, l in zip(cols, lifts)] for i in range(n + 1)]


def both(stations):
    """Stazioni del lato destro (dal davanti al centro dietro) -> giro completo."""
    flip = [[V((-p.x, p.y, p.z)) for p in k] for k in stations]
    return flip + stations[-2::-1]


def under(base, color, mat, tris=1500, low=0.93, wide=0.118):
    """Maglietta sotto un capo aperto: solo il davanti e il giro del collo."""
    only = lambda c: max(min(wide - abs(c.x), 0.0 - c.y), (0.102 - radial(c)) if c.z > 1.27 else -1)
    return tee(base, color, mat, tris, low=low, only=only)


def open_front(tree_front, gap, z0, z1, n, lift=0.0, out=0.002):
    """Punti lungo il bordo davanti (lato destro e sinistro) di un capo aperto."""
    res = []
    for s in (-1, 1):
        pts = []
        for i in range(n + 1):
            z = z0 + (z1 - z0) * i / n
            p, nr = tree_front(s * (gap(z) + out), z, lift)
            pts.append(p)
        res.append(pts)
    return res


def disc(front, x, z, r, lift, rect, rings=4, sides=28):
    """Toppa tonda stampata, adagiata sulla stoffa, col bordo in rilievo. `rect` in 0..1."""
    m = frame(front, x, z)
    bm = bmesh.new()
    lay = bm.loops.layers.uv.new("UVMap")
    uv, rows = {}, []
    for k, h in [(i / rings, lift) for i in range(rings + 1)] + [(1.0, -0.001)]:
        row = []
        for j in range(sides if k else 1):
            a = 2 * math.pi * j / sides
            q = V((math.cos(a) * r * k, math.sin(a) * r * k, 0))
            c = front.tree.find_nearest(m @ q)
            v = bm.verts.new(c[0] + c[1] * h)
            uv[v] = (rect[0] + rect[2] * math.cos(a) * k, rect[1] + rect[2] * math.sin(a) * k)
            row.append(v)
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for j in range(sides):
            j2 = (j + 1) % sides
            f = bm.faces.new([a[0], b[j], b[j2]] if len(a) == 1 else [a[j], b[j], b[j2], a[j2]])
            for l in f.loops:
                l[lay].uv = uv[l.vert]
    return bm


# ---------------------------------------------------------------- felpa


def outfit_felpa_porcobrado(body, arm):
    """Felpa nera col maiale incatenato, cappuccio vero dietro il collo, cordini, tascone; sotto spunta la maglietta."""
    cloth, twill, rubber, metal = material("cotone", 0.9), material("tela", 0.9), material("gomma", 0.6), material("metallo", 0.35, 0.6)
    black = "#1f1e20"
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    inner, inner_trim = under(base, "#b9bbc1", cloth, 700, 1.24, 0.09)
    o = jumper(body, base, 4600)
    chest_print(o, "porcobrado", "porco.png", (-0.0977, 0.1023, 1.052, 1.2765), black)
    front, tree = nearest(o)
    fleece = material("felpa", 0.95)
    ribs = [ribbed(o, lambda c: c.z < 0.92, 0.006, 0.040, 0.0050, 54, 0.18, 4)]
    for s in (-1, 1):
        ribs.append(ribbed(o, lambda c, s=s: s * c.x > 0.541, 0.006, 0.036, 0.0052, 22, 0.18, 4))
    ribs_o = paint(add("coste", merge(*ribs), fleece), "#232224")

    # Cappuccio: per ogni stazione interno, bordo, gonfio fuori e cucitura sul busto; dietro pende a sacca.
    F = lambda x, z, l: front(x, z, l)[0]
    def side(k):
        """Metà destra dal davanti al centro dietro; k alza il lato che sta sopra l'altro."""
        return [
            [F(-0.016, 1.283, 0.002 + k), F(-0.016, 1.285, 0.006 + k), F(-0.017, 1.287, 0.010 + k), F(-0.017, 1.283, 0.013 + k), F(-0.016, 1.283, 0.011 + k), F(-0.015, 1.280, 0.007 + k), F(-0.014, 1.278, 0.001 + k)],
            [V((0.046, -0.028, 1.318)), V((0.047, -0.040, 1.326)), V((0.047, -0.052, 1.334)), V((0.050, -0.060, 1.334)), V((0.060, -0.066, 1.318)), V((0.070, -0.064, 1.302)), F(0.074, 1.290, 0.001)],
            [V((0.070, 0.002, 1.340)), V((0.080, -0.002, 1.362)), V((0.088, -0.010, 1.386)), V((0.094, -0.014, 1.389)), V((0.118, -0.022, 1.366)), V((0.132, -0.024, 1.340)), V((0.134, -0.022, 1.318))],
            [V((0.072, 0.040, 1.345)), V((0.092, 0.048, 1.382)), V((0.099, 0.052, 1.424)), V((0.105, 0.053, 1.429)), V((0.137, 0.052, 1.400)), V((0.150, 0.050, 1.362)), V((0.146, 0.046, 1.326))],
            [V((0.050, 0.088, 1.350)), V((0.070, 0.112, 1.385)), V((0.074, 0.122, 1.434)), V((0.079, 0.128, 1.440)), V((0.112, 0.156, 1.395)), V((0.116, 0.158, 1.320)), V((0.092, 0.122, 1.262))],
            [V((0, 0.102, 1.350)), V((0, 0.138, 1.385)), V((0, 0.152, 1.436)), V((0, 0.159, 1.442)), V((0, 0.202, 1.380)), V((0, 0.206, 1.285)), V((0, 0.130, 1.196))],
        ]
    left = [[V((-p.x, p.y, p.z)) for p in k] for k in side(0.0)]
    keys = left + side(0.0045)[-2::-1]
    n = 60
    cols = [catmull([k[c] for k in keys], n) for c in range(7)]
    rows = []
    for i in range(n + 1):
        prof = catmull([c[i] for c in cols], 15)
        rows.append([above(tree, p, 0.003) if j > 8 else p for j, p in enumerate(prof[:-1])] + [prof[-1]])
    hood = add("cappuccio", grid(rows), fleece)
    apply(hood, ("SMOOTH", {"factor": 0.35, "iterations": 2}))
    paint(hood, black)
    hf, htree = nearest(hood)
    # Cucitura della coulisse, parallela al bordo, e cucitura centrale.
    seam = [tube([htree.find_nearest(r[8].lerp(r[7], 0.2))[0] for r in rows[3:-3]], 0.0011, 56, 5)]
    seam.append(tube([htree.find_nearest(p)[0] for p in rows[n // 2][6:15]], 0.0011, 12, 5))
    seam_o = paint(add("cuciture", merge(*seam), fleece), "#39373b")
    label = image_material("stampa_scritta", os.path.join(STAMPE, "stampa_scritta.png"), 0.95)
    text = paint(add("scritta", strap(htree, [hf(0.0765, 1.330)[0], hf(0.092, 1.3505)[0], hf(0.108, 1.371)[0], hf(0.1215, 1.392)[0]], 0.0104, 0.0005, 0.0006, 14, (1, 0.0, 0.0, 1.0, 1.0, 14), 2, cross=4), label), "#ffffff")
    fix_strap_uv(text)

    # Occhielli e cordini col puntale.
    eyes, cords, tips = [], [], []
    for s in (-1, 1):
        x, z = s * 0.0425, 1.314
        m = frame(hf, x, z, 0.0008)
        eyes.append(tube([m @ V((0.0046 * math.cos(a), 0.0046 * math.sin(a), 0)) for a in (2 * math.pi * k / 10 for k in range(11))], 0.0015, 16, 6))
        p0, p1 = m @ V((0, 0, -0.001)), m @ V((0, -0.004, 0.0045))
        low = [front(s * xx, zz, 0.0042)[0] for xx, zz in ((0.0432, 1.262), (0.0436, 1.215), (0.0430, 1.170), (0.0434, 1.146))]
        cords.append(tube([p0, p1, p1.lerp(low[0], 0.45) + V((0, -0.004, 0)), *low], 0.0029, 34, 7))
        tips.append(tube([low[-1], front(s * 0.0436, 1.122, 0.0042)[0]], 0.0034, 3, 8))
    eyes_o = paint(add("occhielli", merge(*eyes, *tips), metal), "#8d8a94")
    cords_o = paint(add("cordini", merge(*cords), twill), "#3d3a47")

    # Tascone a marsupio, con le aperture oblique.
    def half(z):
        return lerp_table([(0.925, 0.108), (0.962, 0.106), (1.040, 0.070)], z, soft=False)
    rows = [[front(half(z) * (-1 + 2 * j / 14), z, 0.0052)[0] for j in range(15)] for z in (1.040 - 0.115 * i / 10 for i in range(11))]
    pocket = add("tascone", grid(rows), fleece)
    edge = rim(pocket, lambda c: True, hem_section(0.0070, 0.0016, 0.0010), 60, 0)
    apply(pocket, ("SOLIDIFY", {"thickness": 0.0046, "offset": -1}))
    paint(pocket, black)
    edge = paint(add("bordo_tascone", edge, fleece), "#2b2a2d")

    legs, legs_trim = trousers(body, "#6a6449", twill, 2200, top=0.93, d=0.0045, band=False)
    out = [o, inner, inner_trim, ribs_o, pocket, edge, legs, legs_trim, *sneakers(body, "#2a292d", "#efece4", "#a3974e", twill, rubber)]
    for x in out:
        weights(x, body, arm)
    chest = lambda c: {"Spine": 1 - 0.25 * smoothstep(1.36, 1.44, c.z), "neck": 0.25 * smoothstep(1.36, 1.44, c.z) + 1e-4}
    for x in (hood, seam_o, text, eyes_o):
        weights(x, body, arm, chest)
    weights(cords_o, body, arm)
    return out + [hood, seam_o, text, eyes_o, cords_o]


def fix_strap_uv(o):
    """strap() ragiona in pixel con un margine di 1,5: qui l'atlante è 0..1, si riscrive u dai sette punti di sezione."""
    lay = o.data.uv_layers["UVMap"].data
    us = sorted({round(l.uv.x, 4) for l in lay})
    lo, hi = us[0], us[-1]
    for l in lay:
        l.uv.x = 1 - (l.uv.x - lo) / (hi - lo)


# ---------------------------------------------------------------- tuta


def outfit_tuta_napoli(body, arm):
    """Tuta azzurra: giacca aperta con zip e colletto bordati di bianco, stemma, strisce, cornetto portafortuna."""
    cloth, tech, rubber, metal = material("cotone", 0.9), material("acetato", 0.62), material("gomma", 0.6), material("oro", 0.3, 0.7)
    blue, white = "#2f95df", "#f4f5f8"
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    shirt, shirt_trim = under(base, "#b9bbc1", cloth, 1000, 0.90)
    chest, ctree = nearest(shirt)
    low, cuff = 0.905, 0.553
    gap = lambda z: lerp_table([(0.90, 0.046), (1.05, 0.052), (1.25, 0.062), (1.32, 0.064)], z)

    def dd(c):
        x = abs(c.x)
        a = smoothstep(0.16, 0.22, x)
        wave = noise.noise(V((c.x * 10, c.y * 10, c.z * 15 + 2))) * 0.0032 * smoothstep(1.14, 1.0, c.z)
        return (0.0165 + 0.003 * smoothstep(1.05, 0.95, c.z) + wave) * (1 - a) + (0.0145 + 0.005 * smoothstep(0.24, 0.50, x) + folds(c, 1.1)) * a

    def edge(c):
        x = abs(c.x)
        neck = x - gap(c.z) if c.y < 0.03 else (radial(c) - 0.082 if c.z > 1.28 else 1)
        return min(neck, c.z - low, cuff - x)

    coat = shell(base, dd, edge, "giacca", tech, blue, 3300, 1)
    front, tree = nearest(coat)
    ribs = [ribbed(coat, lambda c: c.z < low + 0.004, 0.006, 0.038, 0.0052, 50, 0.18, 3)]
    for s in (-1, 1):
        ribs.append(ribbed(coat, lambda c, s=s: s * c.x > cuff - 0.012, 0.006, 0.036, 0.0052, 22, 0.18, 4))
    ribs_o = paint(add("coste", merge(*ribs), tech), "#2a88cf")
    fold_rim(coat)
    paint(coat, blue)

    # Colletto aperto: il bordo davanti (con la zip) si rovescia fino alla punta.
    st = lambda *p: [V(q) for q in p]
    F = lambda x, z, l: front(x, z, l)[0]
    keys = both([
        [F(0.0640, 1.250, 0.001), F(0.0650, 1.256, 0.006), F(0.0740, 1.274, 0.0085), F(0.0960, 1.291, 0.0095), F(0.1290, 1.299, 0.0065), F(0.1290, 1.2985, 0.001)],
        st((0.0650, -0.040, 1.310), (0.0635, -0.043, 1.326), (0.0760, -0.050, 1.330), (0.0980, -0.046, 1.328), (0.1290, -0.034, 1.320), (0.1290, -0.034, 1.316)),
        st((0.0660, 0.005, 1.355), (0.0660, 0.004, 1.392), (0.0800, 0.002, 1.395), (0.1010, 0.000, 1.376), (0.1240, -0.002, 1.350), (0.1240, -0.002, 1.346)),
        st((0.0540, 0.072, 1.360), (0.0550, 0.076, 1.408), (0.0650, 0.088, 1.410), (0.0800, 0.104, 1.385), (0.0930, 0.116, 1.348), (0.0925, 0.115, 1.344)),
        st((0.0, 0.096, 1.360), (0.0, 0.098, 1.414), (0.0, 0.112, 1.416), (0.0, 0.127, 1.388), (0.0, 0.136, 1.342), (0.0, 0.134, 1.338)),
    ])
    rows = sheet(keys, 44, tree, (None, None, 0.0105, 0.0095, 0.0060, 0.0005))
    collar = paint(add("colletto", grid(rows), tech), blue)

    # Bordo bianco: su per la zip e lungo il davanti del colletto; denti di metallo all'interno.
    piping, teeth = [], []
    for s, r in ((-1, rows[0]), (1, rows[-1])):
        pts = [front(s * (gap(z) + 0.0012), z, 0.0008)[0] for z in (0.915, 0.97, 1.03, 1.09, 1.15, 1.20, 1.238)]
        pts = [pts[0] + V((0, -0.0065, -0.012)), pts[0] + V((0, -0.0065, -0.045)), *pts, r[1].lerp(r[2], 0.3), r[2], r[3], r[4] + V((0, -0.001, 0))]
        piping.append(tube(pts, 0.0036, 40, 6))
        teeth.append(tube([p + V((-s * 0.0042, 0.0012, 0)) for p in pts[:9]], 0.0016, 22, 5))
    piping_o = paint(add("bordo", merge(*piping), tech), white)
    grey = material("metallo", 0.35, 0.6)
    pull = front(gap(0.93) - 0.001, 0.93, 0.003)[0]
    teeth.append(box(Matrix.Translation(pull + V((-0.003, -0.002, -0.046))), (0, 0, 0), (0.0085, 0.006, 0.012), 0.0015, 1))
    teeth.append(box(Matrix.Translation(pull + V((-0.003, -0.004, -0.064))), (0, 0, 0), (0.0050, 0.0022, 0.022), 0.0008, 1))
    teeth_o = paint(add("zip", merge(*teeth), grey), "#aeb3bf")

    # Strisce sulle maniche, tasche e stemma.
    lines = bmesh.new()
    for s in (-1, 1):
        for y in (0.026, 0.046):
            strap(tree, [(s * 0.120, y, 1.40), (s * 0.20, y, 1.36), (s * 0.32, y, 1.36), (s * 0.44, y, 1.36), (s * 0.548, y, 1.36)], 0.0052, 0.0006, 0.0014, 30, smooth=5, bm=lines, cross=2)
    lines_o = paint(add("strisce", lines, tech), white)
    welts = paint(add("tasche", merge(*[ribbon(front, [(s * 0.082, 1.010), (s * 0.097, 0.975), (s * 0.112, 0.940)], 0.0048, 0, 10, 0.0022) for s in (-1, 1)]), tech), "#2379bb")
    crest = image_material("stampa_napoli", os.path.join(STAMPE, "stampa_napoli.png"), 0.7)
    patch = paint(add("stemma", disc(front, 0.1130, 1.190, 0.0280, 0.0024, (0.5, 0.5, 0.488)), crest), "#ffffff")

    # Catenina d'oro e cornetto.
    way = [(-0.066, 0.030, 1.375), (-0.064, -0.010, 1.350), (-0.0545, -0.045, 1.312), (-0.0300, -0.07, 1.268), (-0.006, -0.07, 1.2435)]
    way = way + [(-x, y, z) for x, y, z in way[::-1]]
    c, nr = trail(ctree, way, 110, 0.0026, 4)
    chain = tube(c, lambda t: 0.0032 if round(t * 110) % 2 else 0.0016, 110, 5)
    g = add("catenina", chain, metal)
    paint(g, "#e0b24a")
    p, _ = chest(0, 1.2435, 0.0)
    y = min(q.y for q in (p, chest(0, 1.19, 0)[0])) - 0.0088
    gold = [
        tube([V((0.0040 * math.cos(a), y, 1.2375 + 0.0048 * math.sin(a))) for a in (2 * math.pi * k / 10 for k in range(11))], 0.0012, 16, 6),
        lathe([(0, 0.0065), (0.0030, 0.006), (0.0052, 0.003), (0.0072, -0.002), (0.0076, -0.0055), (0.0070, -0.0065), (0, -0.006)], (0, 1.2275, -y), sides=14),
    ]
    gold_o = paint(add("cappuccetto", merge(*gold), metal), "#e0b24a")
    horn = tube([(0, y, 1.223), (-0.0025, y - 0.0005, 1.210), (-0.0050, y, 1.198), (-0.0010, y + 0.001, 1.186), (0.0010, y + 0.001, 1.176), (-0.0010, y, 1.168)], lambda t: 0.0070 * (1 - t) ** 0.62 + 0.0006, 16, 10)
    horn_o = paint(add("cornetto", horn, material("corallo", 0.25)), "#d3141c")

    # Pantaloni della tuta, con le strisce ai lati.
    legs, legs_trim = trousers(body, blue, tech, 2000, top=0.955, d=0.0105, wide=0.001)
    ltree = surface(legs).tree
    stripes = bmesh.new()
    for s in (-1, 1):
        for y0 in (0.024, 0.044):
            strap(ltree, [(s * 0.30, y0, z) for z in (0.93, 0.80, 0.62, 0.45, 0.28, 0.10)], 0.0052, 0.0006, 0.0014, 30, smooth=4, bm=stripes, cross=2)
    stripes_o = paint(add("strisce_gambe", stripes, tech), white)
    out = [coat, shirt, shirt_trim, ribs_o, piping_o, teeth_o, lines_o, welts, patch, legs, legs_trim, stripes_o, *sneakers(body, "#f3f4f7", "#e4e8ee", "#2f95df", tech, rubber)]
    for x in out:
        weights(x, body, arm)
    weights(collar, body, arm, lambda c: {"Spine": 1 - 0.3 * smoothstep(1.35, 1.41, c.z), "neck": 0.3 * smoothstep(1.35, 1.41, c.z) + 1e-4})
    for x in (g, gold_o, horn_o):
        weights(x, body, arm, lambda c: {"Spine": 1.0})
    return out + [collar, g, gold_o, horn_o]


# ---------------------------------------------------------------- camice


def coat_volume(body, low=0.44, flare=0.05):
    """Manichino con la campana del camice: dal bacino in giù un solido che scende dritto, fuso nel corpo."""
    tree = surface(body).tree
    zs = [1.03 - (1.03 - low) * i / 24 for i in range(25)]
    m = 56
    ang = [-math.pi + 2 * math.pi * j / m for j in range(m)]
    # drape() non chiude il giro: si passa un tratto in più per lato e si tiene il centro.
    wrap = ang[-8:] + ang + ang[:8]
    R = [row[8:-8] for row in drape((tree,), zs, wrap, -0.003, -flare)]
    rows = [[V((math.sin(a) * r, 0.03 - math.cos(a) * r, z)) for a, r in zip(ang, row)] for z, row in zip(zs, R)]
    bm = cap(grid(rows, close_u=True), m=m)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.transform(body.matrix_world.inverted())
    me = body.data.copy()
    bm.from_mesh(me)
    bm.to_mesh(me)
    bm.free()
    fake = bpy.data.objects.new("campana", me)
    bpy.context.scene.collection.objects.link(fake)
    fake.matrix_world = body.matrix_world.copy()
    out = mannequin(fake, 0.0100, 10, low + 0.012, 1.42)
    bpy.data.objects.remove(fake)
    return out


def skirt_weights(o):
    """Dopo i pesi del corpo: sotto la vita il telo passa a bacino e cosce, così seduti si apre e segue le gambe."""
    names = {g.index: g.name for g in o.vertex_groups}
    for v in o.data.vertices:
        # Davanti restano i pesi del corpo: il telo sta sopra i calzoni invece di scivolare di lato.
        t = smoothstep(0.98, 0.90, v.co.z) * smoothstep(-0.01, 0.05, v.co.y)
        if t <= 0:
            continue
        mix = {names[g.group]: g.weight * (1 - t) for g in v.groups}
        for b, w in leg_weights(v.co).items():
            mix[b] = mix.get(b, 0) + w * t
        top = sorted(mix.items(), key=lambda i: -i[1])[:4]
        tot = sum(w for _, w in top)
        for g in list(v.groups):
            o.vertex_groups[g.group].remove([v.index])
        for b, w in top:
            (o.vertex_groups.get(b) or o.vertex_groups.new(name=b)).add([v.index], w / tot, "REPLACE")
    return o


def outfit_camice(body, arm):
    """Camice bianco aperto fino al ginocchio, con bavero, tasche, bottoni e martingala, sopra la divisa azzurra."""
    cloth, twill, rubber, pearl = material("cotone", 0.9), material("tela", 0.88), material("gomma", 0.6), material("madreperla", 0.35)
    white, teal = "#dcd9e2", "#86c9da"
    base = mannequin(body, 0.0095, 10, 0.80, 1.42)
    shirt, shirt_trim = under(base, teal, cloth, 1000, 0.90)
    vol = coat_volume(body)
    low, cuff = 0.500, 0.566
    gap = lambda z: lerp_table([(0.50, 0.052), (0.80, 0.044), (1.02, 0.044), (1.25, 0.064), (1.32, 0.066)], z)

    def dd(c):
        x = abs(c.x)
        a = smoothstep(0.16, 0.22, x) * smoothstep(1.0, 1.1, c.z)
        ang = math.atan2(c.x, 0.03 - c.y)
        flute = math.sin(ang * 7 + 0.8) * 0.0040 * smoothstep(0.92, 0.55, c.z)
        wave = noise.noise(V((c.x * 9, c.y * 9, c.z * 9 + 7))) * 0.0026
        seat = 0.007 * smoothstep(0.0, 0.06, c.y) * smoothstep(0.70, 0.80, c.z) * smoothstep(1.0, 0.93, c.z)
        return (0.0185 + flute + wave + seat) * (1 - a) + (0.0165 + 0.005 * smoothstep(0.24, 0.54, x) + folds(c, 1.0)) * a

    def edge(c):
        x = abs(c.x)
        neck = x - gap(c.z) if c.y < 0.03 else (radial(c) - 0.083 if c.z > 1.28 else 1)
        return min(neck, c.z - low, cuff - x)

    coat = shell(vol, dd, edge, "camice", twill, white, 6000, 1)
    front, tree = nearest(coat)
    cuff_rims = [rim(coat, lambda c, s=s: s * c.x > cuff - 0.012, hem_section(0.030, 0.0030, 0.002), 26, 2) for s in (-1, 1)]
    fold_rim(coat, 0.0045, 0.009)
    paint(coat, white)

    # Rever: dal fondo dell'apertura all'intaglio.
    parts, F = [], lambda x, z, l: front(x, z, l)[0]
    for s in (-1, 1):
        rows = []
        for i in range(17):
            t = i / 16
            zi, zo = 1.015 + 0.285 * t, 1.015 + 0.187 * t
            xi = gap(zi) + 0.0012
            xo = max(xi + 0.004, lerp_table([(1.015, 0.046), (1.06, 0.062), (1.12, 0.090), (1.165, 0.109), (1.202, 0.1215)], zo, soft=False))
            row = []
            for k, l in ((0.0, -0.002), (-0.03, 0.0045), (0.05, 0.0088), (0.35, 0.0082), (0.72, 0.0062), (0.97, 0.0048), (1.0, 0.0008)):
                x, z = xi + (xo - xi) * k, zi + (zo - zi) * k
                row.append(above(tree, F(s * max(x, gap(z) + 0.0010), z, l) * 1.0, l))
            rows.append(row)
        parts.append(grid(rows))
    st = lambda *p: [V(q) for q in p]
    keys = both([
        [F(0.0670, 1.298, 0.001), F(0.0675, 1.296, 0.0100), F(0.0800, 1.271, 0.0095), F(0.0950, 1.2475, 0.0085), F(0.1285, 1.2675, 0.0055), F(0.1290, 1.2675, 0.0008)],
        st((0.0660, -0.030, 1.322), (0.0660, -0.036, 1.340), (0.0780, -0.050, 1.332), (0.0980, -0.052, 1.312), (0.1290, -0.038, 1.308), (0.1290, -0.038, 1.304)),
        st((0.0700, 0.010, 1.352), (0.0700, 0.008, 1.386), (0.0820, 0.005, 1.390), (0.1020, 0.002, 1.374), (0.1260, 0.000, 1.350), (0.1260, 0.000, 1.346)),
        st((0.0540, 0.076, 1.355), (0.0555, 0.080, 1.396), (0.0650, 0.092, 1.398), (0.0800, 0.108, 1.374), (0.0910, 0.118, 1.342), (0.0905, 0.117, 1.338)),
        st((0.0, 0.100, 1.355), (0.0, 0.102, 1.400), (0.0, 0.115, 1.402), (0.0, 0.129, 1.374), (0.0, 0.137, 1.334), (0.0, 0.135, 1.330)),
    ])
    parts.append(grid(sheet(keys, 44, tree, (None, None, 0.0128, 0.0112, 0.0065, 0.0005))))
    lapel = paint(add("bavero", merge(*parts), twill), "#e2dfe7")

    # Tasche applicate, impunture, bottoni, martingala.
    pockets, rims, thread = [], [], []
    for s in (-1, 1):
        def at(u, z, l, s=s):
            """u = angolo attorno al corpo: la tasca gira sul fianco senza stirarsi."""
            d = V((math.sin(u) * s, -math.cos(u), 0))
            h = tree.ray_cast(V((0, 0.03, z)) + d * 0.6, -d)
            return h[0] + h[1] * l
        g = [[at(math.radians(30 + 46 * j / 9), 0.905 - 0.150 * i / 8 - (0.010 * (1 - abs(j / 9 * 2 - 1)) if i == 8 else 0), 0.0050) for j in range(10)] for i in range(9)]
        p = add("tasca", grid(g), twill)
        rims.append(rim(p, lambda c: True, hem_section(0.0060, 0.0015, 0.0010), 32, 0))
        ptree = surface(p).tree
        thread.append(tube([ptree.find_nearest(at(math.radians(32 + 42 * j / 8), 0.882, 0.006))[0] for j in range(9)], 0.0008, 12, 4))
        apply(p, ("SOLIDIFY", {"thickness": 0.0040, "offset": -1}))
        pockets.append(paint(p, white))
    rims_o = paint(add("bordi_tasche", merge(*rims), twill), "#d3cfda")
    for s in (-1, 1):
        thread.append(tube([front(s * (gap(z) + 0.013), z, 0.0004)[0] for z in (0.535, 0.62, 0.74, 0.86, 0.96, 1.01)], 0.0008, 24, 4))
    thread_o = paint(add("impunture", merge(*thread), twill), "#b9b4c4")
    studs = [button(front, gap(z) + 0.0065, z, 0.0072, 0.0004) for z in (0.985, 0.885, 0.785, 0.685)]
    bk = lambda x, z, l=0.0: (lambda h: h[0] + h[1] * l)(tree.ray_cast(V((x, 3, z)), V((0, -1, 0))))
    belt = strap(tree, [bk(x, 1.005) for x in (-0.085, -0.045, 0, 0.045, 0.085)], 0.0155, 0.0012, 0.0032, 18, smooth=3, cross=4)
    backm = Matrix((V((-1, 0, 0)), V((0, 0, 1)), V((0, 1, 0)))).transposed().to_4x4()
    for x in (-0.072, 0.072):
        q = bk(x, 1.005)
        studs.append(lathe([(0.0065, -0.001), (0.0072, 0.0006), (0.0072, 0.0018), (0.0062, 0.0028), (0.005, 0.0019), (0, 0.0017)], (q.x, q.z, -(q.y + 0.0050)), (0, 0, -1), 14))
    belt_o = paint(add("martingala", belt, twill), white)
    seams = [tube([bk(0, z, 0.0009) for z in (0.985, 0.93, 0.87, 0.80)], 0.0012, 16, 5), tube([bk(0, z, 0.0009) for z in (1.325, 1.25, 1.15, 1.03)], 0.0009, 16, 4)]
    seams_o = paint(add("cuciture_dietro", merge(*seams), twill), "#b9b4c4")
    studs_o = paint(add("bottoni", merge(*studs), pearl), "#c4bfcc")

    # Polsini: risvolto semplice.
    cuffs = paint(add("polsini", merge(*cuff_rims), twill), white)

    legs, legs_trim = trousers(body, "#6fb6c9", cloth, 2200, top=0.955, d=0.0100, wide=0.0, band=False)
    # Dietro, sotto il camice, i pantaloni non si vedono mai: tolti, così da seduti non bucano il telo.
    bm = bmesh.new()
    bm.from_mesh(legs.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if (c := f.calc_center_median()).z > 0.72 and c.y > 0.035 or c.z > 0.80 and c.y > 0.0], context="FACES")
    bm.to_mesh(legs.data)
    bm.free()
    for x in (belt_o, studs_o, *pockets, rims_o, legs):
        x.visible_shadow = False
    out = [coat, lapel, *pockets, rims_o, thread_o, studs_o, belt_o, seams_o, cuffs, shirt, shirt_trim, legs, legs_trim, *sneakers(body, "#f1f2f4", "#5fa9bd", "#d5dbe2", twill, rubber)]
    from costumi import grembo, togli_cosce
    grembo((*pockets, rims_o, thread_o, studs_o, coat), coat, legs, 0.020, basso=(0.30, 0.40))
    togli_cosce(legs, lambda c: c.z > low + 0.05 and abs(c.x) > gap(c.z) + 0.035 and c.y < 0.05)
    for x in out:
        weights(x, body, arm)
    for x in (coat, *pockets, rims_o, thread_o, studs_o, belt_o, seams_o):
        skirt_weights(x)
    return out


outfit_bretelle.skin_from = outfit_grembiule_kpmg.skin_from = outfit_salopette.skin_from = 0.335
outfit_camice.skin_from = 0.530

PIECES = {f.__name__: f for f in (outfit_bretelle, outfit_grembiule_kpmg, outfit_salopette, outfit_maglione_elfo, outfit_maglione_rosso, outfit_felpa_porcobrado, outfit_tuta_napoli, outfit_camice)}

if __name__ == "__main__":
    run_vestiti(PIECES)
