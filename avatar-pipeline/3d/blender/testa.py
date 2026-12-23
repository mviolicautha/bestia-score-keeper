"""
Pezzi della testa modellati in Blender. Uno per funzione, in unità della testa.

  blender -b --factory-startup -P testa.py -- <cartella-uscita> <cartella-anteprime|-> [pezzo …]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: E402,F403


def hat_minatore_bitcoin(skin):
    """Casco giallo: calotta con nervatura centrale, tesa, cinghia con lampada, moneta."""
    rx, rz, cz, top, low = 0.405, 0.485, -0.035, 0.735, 0.20

    def dome(a, v, lift=0.0):
        # v: 0 = bordo, 1 = cima. Superellisse: fianchi dritti, cima tonda.
        t = v * math.pi / 2
        c, s = math.cos(t) ** 0.78, math.sin(t) ** 0.95
        x, z = math.sin(a) * c, math.cos(a) * c
        # Nervatura: fascia rialzata davanti-dietro, che si stringe verso il bordo.
        ridge = smoothstep(0.125, 0.085, abs(x * rx)) * smoothstep(0.10, 0.34, v) * 0.036
        side = max((smoothstep(0.045, 0.02, abs(abs(x * rx) - 0.215)) * smoothstep(0.30, 0.42, v) * smoothstep(0.93, 0.8, v)) * 0.016, 0)
        k = ridge + side + lift
        n = Vector((x / rx, s / (top - low), z / rz)).normalized()
        return P(x * rx + n.x * k, low + s * (top - low) + n.y * k, cz + z * rz + n.z * k)

    U = 88
    rows = [[dome(2 * math.pi * j / U, i / 24) for j in range(U)] for i in range(24)]
    shell = grid(rows, close_u=True)
    cap(shell, ring_first=False, m=U)
    # Tesa: gola, labbro arrotondato e ritorno sotto; più lunga davanti.
    def flange(a):
        front = max(0, math.cos(a))
        w = 0.045 + 0.085 * front**2.2
        drop = 0.035 + 0.035 * front**2
        prof = [(0.004, 0.034), (0.012, 0.012), (w * 0.55, -drop * 0.35), (w - 0.008, -drop * 0.8), (w + 0.004, -drop), (w - 0.004, -drop - 0.014), (w * 0.5, -drop * 0.55 - 0.012), (-0.01, -0.014), (-0.03, 0.0)]
        return prof
    ring = []
    for j in range(U):
        a = 2 * math.pi * j / U
        c = Vector((math.sin(a) * rx, 0, cz + math.cos(a) * rz))
        n = Vector((math.sin(a) / rx, 0, math.cos(a) / rz)).normalized()
        ring.append([P(c.x + n.x * w, low + h, c.z + n.z * w) for w, h in flange(a)])
    brim = grid(ring, close_v=True)
    # Interno scuro, un po' più piccolo.
    inner = grid([[dome(2 * math.pi * j / 48, i / 14, -0.022) for j in range(48)] for i in range(14)], close_u=True)
    plastic, rubber = material("plastica", 0.38), material("gomma", 0.7)
    out = [paint(add("casco", merge(shell, brim), plastic), "#f2b414"), paint(add("interno", inner, rubber), "#5a4320")]

    # Cinghia elastica: nastro sopra la calotta.
    strap = []
    for j in range(U):
        a = 2 * math.pi * j / U
        strap.append([dome(a, v, l) for v, l in ((0.195, 0.002), (0.20, 0.012), (0.235, 0.014), (0.29, 0.014), (0.325, 0.012), (0.33, 0.002))])
    out.append(paint(add("cinghia", grid(strap, close_v=True), rubber), "#39343f"))

    # Lampada: staffa gialla, corpo nero, ghiera, lente bombata. Asse lungo la normale davanti.
    y, z = 0.375, cz + rz * 0.93 + 0.03
    ax = (0, 0.12, 1)
    bracket = bmesh.new()
    bmesh.ops.create_cube(bracket, size=1)
    bmesh.ops.transform(bracket, matrix=Matrix.Translation(P(0, y - 0.012, z + 0.012)) @ Matrix.Diagonal((0.25, 0.06, 0.15, 1)), verts=bracket.verts)
    bmesh.ops.bevel(bracket, geom=bracket.edges[:] + bracket.verts[:], offset=0.014, segments=3, affect="EDGES")
    out.append(paint(add("staffa", bracket, plastic), "#e39a12"))
    frame = tube([P(s * 0.142, y + t, z + 0.02) for s, t in ((-1, 0.0), (-0.98, 0.066), (0, 0.075), (0.98, 0.066), (1, 0), (0.98, -0.088), (0, -0.095), (-0.98, -0.088), (-1, 0.0))], 0.011, n=64, sides=8)
    out.append(paint(add("telaio", frame, rubber), "#2c2830"))
    body = lathe([(0.0, 0.0), (0.078, 0.0), (0.082, 0.02), (0.082, 0.055), (0.092, 0.062), (0.094, 0.095), (0.088, 0.104), (0.076, 0.104), (0.072, 0.092)], (0, y, z + 0.03), ax, 40)
    out.append(paint(add("lampada", body, rubber), "#35313a"))
    lens = lathe([(0.075, 0.09), (0.066, 0.104), (0.045, 0.115), (0.02, 0.121), (0, 0.122)], (0, y, z + 0.03), ax, 40)
    out.append(paint(add("lente", lens, material("vetro_lampada", 0.12)), "#dfe6ea"))

    # Moneta: disco arancione con la B, sulla nervatura e girato come lei.
    p0, p1 = dome(0, 0.50), dome(0, 0.60)
    up = (p1 - p0).normalized()
    nrm = Vector((1, 0, 0)).cross(up).normalized()
    if nrm.y > 0:
        nrm = -nrm
    c = dome(0, 0.55) + nrm * 0.001
    m = Matrix((Vector((1, 0, 0)), up, nrm)).transposed().to_4x4()
    m.translation = c
    disc = grid([[Vector((r * math.cos(a), r * math.sin(a), h)) for a in (2 * math.pi * j / 48 for j in range(48))] for r, h in ((0.092, -0.02), (0.092, 0.008), (0.088, 0.012), (0.082, 0.010), (0.001, 0.010))], close_u=True)
    bmesh.ops.transform(disc, matrix=m, verts=disc.verts)
    out.append(paint(add("moneta", disc, plastic), "#f08a1c"))
    out.append(paint(bitcoin(m, 0.0098), "#fff4e4"))
    return out


def bitcoin(m, h):
    """La B con le stanghette, come testo estruso."""
    cu = bpy.data.curves.new("b", "FONT")
    cu.body, cu.size, cu.extrude, cu.offset = "B", 0.135, 0.004, 0.0035
    cu.align_x, cu.align_y = "CENTER", "CENTER"
    cu.resolution_u = 4
    o = bpy.data.objects.new("b", cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    bm = bmesh.new()
    bm.from_mesh(me)
    for x in (-0.018, 0.012):
        for y in (-0.054, 0.054):
            b = bmesh.ops.create_cube(bm, size=1)["verts"]
            bmesh.ops.transform(bm, matrix=Matrix.Translation((x, y, 0)) @ Matrix.Diagonal((0.013, 0.026, 0.008, 1)), verts=b)
    bmesh.ops.transform(bm, matrix=m @ Matrix.Translation((0, 0, h + 0.003)) @ Matrix.Rotation(math.radians(-13), 4, "Z"), verts=bm.verts)
    return add("simbolo", bm, material("smalto", 0.5), smooth=False)


def glasses_tondi(skin):
    """Montatura tonda di metallo, ponte ad arco, stanghette con la curva dietro l'orecchio, lenti sottili."""
    metal = material("metallo", 0.35, 0.6)
    frame, lenses = [], []
    r, cx, cy, z0, wrap = 0.122, 0.152, 0.008, 0.425, 0.16

    def on(side, a, k=1.0, dz=0.0):
        x = math.cos(a) * r * k
        return P(side * cx + x, cy + math.sin(a) * r * k, z0 + dz - max(0, side * x + r) * wrap)

    for s in (-1, 1):
        rows = []
        for j in range(56):
            a = 2 * math.pi * j / 56
            p, q = on(s, a), on(s, a, 1.1)
            e, n = (q - p).normalized(), Vector((0, -1, 0))
            rows.append([p + (e * math.cos(t) + n * math.sin(t)) * 0.0105 for t in (2 * math.pi * k / 8 for k in range(8))])
        frame.append(grid(rows, close_u=True, close_v=True))
        lenses.append(grid([[on(s, 2 * math.pi * j / 40, k, 0.012 * (1 - k * k)) for j in range(40)] for k in (1, 0.8, 0.55, 0.3, 0.02)], close_u=True))
        hinge = on(s, 0 if s > 0 else math.pi, 1.0)
        hx, hz = abs(hinge.x), -hinge.y
        frame.append(tube([P(s * hx, cy + 0.02, hz), P(s * (hx + 0.03), cy + 0.03, hz - 0.02), P(s * 0.325, cy + 0.035, 0.18), P(s * 0.338, cy + 0.045, -0.02), P(s * 0.335, cy + 0.02, -0.10), P(s * 0.322, cy - 0.06, -0.14)], 0.0085, n=40, sides=8))
        # Naselli
        pad = lathe([(0, 0), (0.011, 0.002), (0.013, 0.006), (0.01, 0.01), (0, 0.012)], (s * 0.042, cy - 0.035, z0 - 0.012), (s, 0, 0.5), 12, sx=1.5)
        frame.append(pad)
    frame.append(tube([P(-(cx - r) - 0.002, cy + 0.022, z0), P(-0.015, cy + 0.05, z0 + 0.012), P(0.015, cy + 0.05, z0 + 0.012), P(cx - r + 0.002, cy + 0.022, z0)], 0.0095, n=20, sides=8))
    a = paint(add("montatura", merge(*frame), metal), "#4a3b38")
    b = add("lenti", merge(*lenses), material("vetro", 0.08, 0, 0.2, "#dfeaf0"))
    return [a, paint(b, "#dfeaf0")]


def mouth_sigaro(skin):
    """Sigaro tra le labbra: foglia arrotolata, fascetta rossa e oro, brace."""
    a, _ = skin(0.085, -0.255)
    a = Vector((a.x, a.y + 0.035, a.z))
    b = P(0.30, -0.335, 0.66)
    d = b - a
    L, n = d.length, 18
    ax = (d.x, d.z, -d.y)
    at = (a.x, a.z, -a.y)
    prof = [(0.0, 0.0), (0.024, 0.004)] + [(0.037 + 0.005 * math.sin(i / n * math.pi), 0.02 + i / n * (L - 0.045)) for i in range(n + 1)]
    leaf = lathe(prof, at, ax, 28)
    u = d.normalized()
    for v in leaf.verts:
        t = (v.co - a).dot(u)
        rad = (v.co - a) - u * t
        ang = math.atan2(rad.dot(u.orthogonal().normalized()), rad.dot(u.cross(u.orthogonal().normalized())))
        # Spirale della foglia.
        v.co += rad.normalized() * 0.0016 * math.sin(t * 60 + ang) if rad.length > 1e-3 else Vector()
    out = [paint(add("foglia", leaf, material("foglia", 0.8)), lambda c, n: [k * (0.85 + 0.3 * noise.noise(c * 22)) for k in srgb("#6b3a22")])]
    ring = lambda t, w, r, name, col, mat: paint(add(name, lathe([(r - 0.004, -w), (r, -w + 0.002), (r, w - 0.002), (r - 0.004, w)], tuple(at[i] + (ax[i] / L) * L * t for i in range(3)), ax, 32), mat), col)
    gold, red = material("oro", 0.35, 0.5), material("smalto", 0.5)
    out += [ring(0.36, 0.030, 0.0445, "fascetta", "#b3261c", red), ring(0.27, 0.005, 0.046, "filo1", "#d9a53a", gold), ring(0.45, 0.005, 0.046, "filo2", "#d9a53a", gold)]
    ash = lathe([(0.041, -0.03), (0.0415, -0.01), (0.039, 0.004), (0.028, 0.012), (0, 0.016)], (b.x, b.z, -b.y), ax, 28)
    for v in ash.verts:
        v.co += noise.noise_vector(v.co * 45) * 0.005
    def ember(c, n):
        k = smoothstep(0.1, 0.6, noise.noise(c * 60))
        g, o = srgb("#3c3a3e"), srgb("#c8481a")
        return [g[i] * (1 - k * 0.6) + o[i] * k * 0.6 for i in range(3)]
    out.append(paint(add("cenere", ash, material("cenere", 0.95)), ember))
    return out


def facial_pizzetto(skin):
    """Barba piena aderente al viso, baffi a manubrio con il ricciolo, punta arricciata sul mento."""
    hair = material("pelo", 0.72)
    dark, light = srgb("#33211b"), srgb("#6d4b3b")

    # Barba: la pelle del viso, tagliata sulla linea della barba e gonfiata (di più sul mento).
    head = next(o for o in bpy.data.objects if o.get("testa"))
    bm = bmesh.new()
    bm.from_mesh(head.data)
    bm.transform(head.matrix_world)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    far = [f for f in bm.faces if f.calc_center_median().z > 0.12 or -f.calc_center_median().y < -0.12]
    bmesh.ops.delete(bm, geom=far, context="FACES")
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=3, use_grid_fill=True, smooth=0.6)
    for _ in range(2):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.4, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    line = [(0.0, -0.17), (0.12, -0.19), (0.18, -0.215), (0.225, -0.195), (0.252, -0.13), (0.274, -0.05), (0.292, 0.045), (0.36, 0.055)]

    def edge(c):
        x, y, z = abs(c.x), c.z, -c.y
        cheek = lerp_table(line, x) - y
        # Finestra attorno alla bocca, con la mosca sotto il labbro.
        w = math.hypot(x / 0.150, (y + 0.285) / 0.075) - 1
        patch = 0.028 - x - max(0, y + 0.31) * 0.6 if y < -0.29 else -1
        back = z - lerp_table([(-0.48, 0.16), (-0.36, 0.10), (-0.24, 0.03), (-0.12, -0.01), (0.0, 0.015), (0.07, 0.05)], y)
        return min(cheek, max(w * 0.09, patch), back)

    def flow(x, y, z):
        # Numero di ciocca attorno al viso: scendono dalla basetta e convergono sul mento.
        around = math.atan2(x, z + 0.10)
        return around * 24 * (1 + 0.55 * smoothstep(-0.2, -0.5, y)) + math.copysign(1, x) * (y + 0.2) * 9 + 0.5 * math.sin(y * 11 + around * 2)

    cut_field(bm, lambda v: edge(v.co))
    bm.normal_update()
    moved = {}
    for v in bm.verts:
        c = v.co
        x, y = c.x, c.z
        chin = smoothstep(-0.25, -0.42, y) * smoothstep(0.24, 0.05, abs(x))
        k = smoothstep(-0.004, 0.05, edge(c))
        # Ciocche: solchi che scendono e si stringono verso il centro del mento.
        fan = flow(x, y, -c.y)
        groove = abs(math.sin(fan)) ** 0.7
        side = smoothstep(0.17, 0.26, abs(x))
        d = k * (0.020 * (1 - 0.35 * side) + 0.034 * chin + 0.012 * groove) + 0.002
        moved[v] = c + v.normal * d + Vector((0, 0, -0.045 * chin * k))
    for v, c in moved.items():
        v.co = c
    def shade(c, n):
        fan = flow(c.x, c.y, c.z)
        g = 0.25 + 0.6 * abs(math.sin(fan)) ** 0.8
        return [dark[i] * (1 - g) + light[i] * g for i in range(3)]
    beard = add("barba", bm, hair)
    apply(beard, ("DECIMATE", {"ratio": min(1, 8000 / max(1, len(beard.data.polygons)))}))
    out = [paint(beard, shade)]

    def strands(path, r, count, seed, spread, curl=1.0):
        """Fascio di ciocche che segue una curva e si assottiglia insieme."""
        res = []
        for k in range(count):
            a = 2 * math.pi * k / count + seed
            off = lambda t, a=a: spread * (1 - t) ** 0.8 * smoothstep(-0.12, 0.25, t)
            c = catmull(path, 12)
            pts = []
            for i, p in enumerate(c):
                t = i / 12
                pts.append(p + (Vector((0, 0, 1)) * math.sin(a + t * 1.2) + Vector((0, -1, 0)) * math.cos(a + t * 1.2)) * off(t))
            res.append(tube(pts, lambda t: r * (0.35 + 0.65 * smoothstep(0, 0.22, t)) * (1 - 0.86 * t**1.5), n=22, sides=5))
        return res

    lock = lambda c, n: [dark[i] + (light[i] - dark[i]) * (0.35 + 0.35 * noise.noise(c * 30) + 0.2 * n.z) for i in range(3)]
    z = lambda x, y, l: -skin(x, y)[0].y + l
    st = []
    for s in (-1, 1):
        # Dal filtro, sopra il labbro, giù e fuori, poi su con il ricciolo verso l'interno.
        path = [P(s * 0.006, -0.212, z(0, -0.225, 0.018)), P(s * 0.06, -0.218, z(0.06, -0.22, 0.03)), P(s * 0.125, -0.248, z(0.125, -0.24, 0.04)), P(s * 0.19, -0.243, 0.36), P(s * 0.238, -0.19, 0.335), P(s * 0.236, -0.128, 0.33), P(s * 0.196, -0.108, 0.338), P(s * 0.176, -0.138, 0.345), P(s * 0.197, -0.156, 0.35)]
        st += strands(path, 0.021, 7, 0.4 * s, 0.017)
        st.append(tube(path, lambda t: 0.027 * (0.5 + 0.5 * smoothstep(0, 0.2, t)) * (1 - 0.8 * t), n=30, sides=8))
    # Punta del mento: fascio che scende e si arriccia di lato.
    tip = [P(0.0, -0.44, 0.30), P(-0.006, -0.50, 0.355), P(0.0, -0.545, 0.36), P(0.03, -0.60, 0.345), P(0.072, -0.605, 0.345), P(0.084, -0.57, 0.35), P(0.060, -0.552, 0.355), P(0.048, -0.572, 0.36)]
    st += strands(tip, 0.03, 8, 0.2, 0.034)
    st.append(tube(tip, lambda t: 0.045 * (1 - 0.86 * t**0.8), n=30, sides=8))
    out.append(paint(add("ciocche", merge(*st), hair), lock))
    return out


PIECES = {f.__name__: f for f in (hat_minatore_bitcoin, glasses_tondi, mouth_sigaro, facial_pizzetto)}

if __name__ == "__main__":
    run_testa(PIECES)
