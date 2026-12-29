from lib import *
from scenes_a import cat, furs
from scenes_b import pentola, fiasco, pietra

def olive(p, s=1.0, c="#2a3a12", c2="#7a8f2f"): return ball(p, (.2 * s, .2 * s, .27 * s), mat(c, c2, scale=2, rough=.22, coat=.6), rot=(R.uniform(-60, 60), R.uniform(-60, 60), 0), sub=3)

def stagna():
    studio(1200); table(wall=plaster("#8a8f74", "#b4b894"))
    g, au, st = mat("#1f5a34", "#2f7a48", scale=.8, rough=.28, metal=.25, coat=.6, bump=.08, bscale=4), mat("#b8862a", "#ecca6a", scale=1.5, rough=.25, metal=.9), mat("#a8a598", "#d8d6cc", scale=1.5, rough=.3, metal=.9, bump=.15, bscale=5)
    box((3.4, 2.2, 5.2), g, (0, .4, 2.7), bevel=.22, segs=5)
    for z in (.18, 5.24): box((3.5, 2.3, .2), st, (0, .4, z), bevel=.09)
    box((2.9, .05, .12), au, (0, -.72, .75)); box((2.9, .05, .12), au, (0, -.72, 4.75))
    ball((0, -.68, 2.75), (1.32, .06, 1.6), mat("#efe2bd", "#faf2d8", scale=1.2, rough=.4)); lathe([(1.32, -.03), (1.4, 0), (1.32, .03)], au, (0, -.7, 2.75), (90, 0, 0), scale=(1, 1.21, 1), smooth_n=0)
    br = [(-.75, -.8, 1.75), (-.2, -.82, 2.4), (.15, -.82, 3.1), (.55, -.8, 3.75)]; tube(br, .05, mat("#6b5230", rough=.8)); lf = leaf(mat("#33522a", "#8aa076", scale=1.5, rough=.45), .75, .13, .08); lf.location = (0, 0, -50); c = catmull(br, 8)
    for i, p in enumerate(c[2:]): copy(lf, p, (90, 50 + (55 if i % 2 else -95), 0), R.uniform(.75, 1.05))
    for x, z in ((-.35, 1.95), (.35, 2.75), (-.2, 3.0), (.65, 3.3), (0, 2.1)): olive((x, -.88, z), .85)
    lathe([(.42, 0), (.42, .5), (.5, .5), (.5, .75), (0, .78)], au, (.95, .2, 5.3), smooth_n=0); tube([(-1.2, .4, 5.3), (-1.15, .4, 5.95), (-.3, .4, 6.05), (.25, .4, 5.95), (.3, .4, 5.3)], .1, st)
    lathe([(0, .08), (.9, .1), (1.35, .5), (1.4, .58), (.9, .2), (0, .18)], china(), (2.35, -2.6, 0)); clear(ball((2.35, -2.6, .42), (1.15, 1.15, .05), mat("#a8a81c", rough=.03, coat=1, glass=.4)))
    for i in range(17): olive((R.uniform(-2.9, -.4), R.uniform(-3.6, -1.7), .2), 1.0, *R.choice([("#2a3a12", "#7a8f2f"), ("#1c1018", "#4a2a3a")]))
    copy(lf, (-1.6, -2.4, .3), (10, -5, 30), 1.5); copy(lf, (-1.8, -2.6, .3), (-10, -8, 170), 1.4)
    camera((.3, -14.5, 6.0), (.15, 0, 2.75), 54, 3.4, (0, -1, 3))

def tramelino():
    studio(2000, fill=.6); back(plaster("#d8a868", "#f0d09a"), 5); floor(cotto()); t = terracotta()
    lathe([(0, 0), (1.15, .02), (1.2, .2), (1.7, 2.3), (1.95, 2.35), (1.98, 2.85), (1.8, 2.9), (1.7, 2.4), (0, 2.45)], t, smooth_n=3); ball((0, 0, 2.5), (1.65, 1.65, .2), soil(), lump=.08, freq=3)
    for k in range(9): a = k * .698; tube([(1.62 * math.cos(a + d * .7), 1.62 * math.sin(a + d * .7), 1.95 - .3 * math.sin(d * math.pi)) for d in (0, .25, .5, .75, 1)], .07, t)
    lv = mat("#3a6034", "#9ab88a", scale=2, rough=.5); one = tube([(0, 0, 0), (.24, 0, .04), (.48, 0, 0)], lambda k: .042 * (1 - k * .55), lv, sides=5, n=1, flat=.45); one.location = (0, 0, -50)
    bl = mat("#6a78d0", "#a8b0f0", scale=3, rough=.5, sss=.2); tw = mat("#5a4028", "#8a6a48", scale=3, rough=.9)
    for b in range(24):
        a = b * 2.4; r = .25 + (b % 6) * .2; L = R.uniform(2.6, 4.6); out = R.uniform(.35, 1.5)
        pts = [Vector((r * math.cos(a), r * math.sin(a), 2.5)), Vector(((r + out * .3) * math.cos(a), (r + out * .3) * math.sin(a), 2.5 + L * .5)), Vector(((r + out) * math.cos(a + .2), (r + out) * math.sin(a + .2), 2.5 + L))]
        tube(pts, lambda k: .06 * (1 - k) + .015, tw); c = catmull(pts, 34)
        for i, p in enumerate(c[8:]):
            d = (c[min(len(c) - 1, i + 9)] - c[i + 7]).normalized()
            for q in range(3):
                w = i * 1.1 + q * 2.09; sd = (d.orthogonal().normalized() @ Matrix.Rotation(w, 3, d) + d * .9).normalized(); copy(one, p, [math.degrees(v) for v in sd.to_track_quat("X", "Z").to_euler()], R.uniform(.7, 1.15) * (1.1 - i / 90))
            if i % 9 == 4 and R.random() < .28: ball(p + Vector((R.uniform(-.12, .12), -.12, .05)), (.08, .07, .1), bl, lump=.04, freq=12, sub=2)
    camera((.2, -14, 5.0), (0, 0, 3.7), 52, 4, (0, -1, 4))

def svizzerina():
    studio(1200); table(wall=plaster("#5c4a3a", "#86705a")); lathe([(0, 0), (3.5, 0), (3.6, .15), (3.5, .32), (0, .32)], wood("#5a3a20", "#9a6a3c"))
    bun = mat("#9a4f14", "#e2963e", scale=.7, rough=.35, bump=.2, bscale=8, coat=.4, contrast=.6); cu = crumb()
    lathe([(0, .35), (2.2, .35), (2.45, .6), (2.42, .95), (0, 1.0)], bun, lump=.04); lathe([(0, .98), (2.38, .98), (2.38, 1.03), (0, 1.05)], cu, smooth_n=0)
    def frill(z, r, m, amp, k, seed): sheet(lambda u, v: ((r * v + .1 * math.sin(u * 31 + seed)) * math.cos(u * 6.2832), (r * v + .1 * math.sin(u * 31 + seed)) * math.sin(u * 6.2832), z + amp * v ** 5 * math.sin(u * 6.2832 * k + seed + 3 * noise.noise(Vector((math.cos(u * 6.2832) * 2, math.sin(u * 6.2832) * 2, seed))))  - .15 * v ** 6), m, 260, 24, thick=.03)
    frill(1.18, 2.75, leafm("#3f7a1c", "#a5d04a"), .16, 13, 2); frill(1.3, 2.65, leafm("#4a8a20", "#b8dc5a"), .14, 11, 5)
    ball((0, 0, 1.72), (2.45, 2.45, .46), mat("#3a1a0c", "#8a4a26", scale=2.2, rough=.4, bump=1.6, bscale=5, coat=.45), lump=.16, freq=2.6)
    ch = mat("#f0a01c", "#ffc244", scale=1, rough=.3, coat=.4, sss=.2)
    sheet(lambda u, v: ((lambda x, y: ((x - y) * .7071, (x + y) * .7071, 2.17 - .55 * max(0, math.hypot(x, y) - 2.35) ** .8))((u - .5) * 4.5, (v - .5) * 4.5)), ch, 50, 50, thick=.09)
    to, ti = mat("#b01c10", "#e0442a", scale=1.5, rough=.2, coat=.7, sss=.2), mat("#fbf0f6", "#d8a8cc", scale=1.2, rough=.3, sss=.3)
    for a in (-100, -20, 80, 190): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); lathe([(0, -.1), (1.05, -.12), (1.15, 0), (1.05, .12), (0, .1)], to, (c * 1.3, s * 1.3, 2.36), (4 * s, -4 * c, 0))
    for a in (-140, -60, 30): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); lathe([(.8, -.06), (1.0, -.07), (1.0, .07), (.8, .06), (.8, -.06)], ti, (c * 1.45, s * 1.45, 2.56), (5 * s, -5 * c, 0), smooth_n=2)
    lathe([(0, 2.72), (2.35, 2.66), (2.5, 2.9), (2.35, 3.5), (1.7, 4.15), (.8, 4.45), (0, 4.5)], bun, lump=.05); se = mat("#efdcae", "#fff4d6", scale=3, rough=.4, sss=.2)
    pr = catmull([(2.5, 0, 2.95), (2.35, 0, 3.5), (1.7, 0, 4.15), (.8, 0, 4.45), (0, 0, 4.5)], 12)
    for i in range(130): p = pr[R.randrange(6, len(pr) - 1)]; a = R.uniform(0, 6.28); ball((p.x * math.cos(a), p.x * math.sin(a), p.z + .03), (.055, .1, .035), se, rot=(R.uniform(-15, 15), math.degrees(0), R.uniform(0, 360)), sub=2)
    tube([(0, 0, 4.3), (0, 0, 6.5)], .035, wood("#c9a066", "#e8cc96")); rd, wh = mat("#d0201c", rough=.6), mat("#ffffff", rough=.6); sheet(lambda u, v: (.03 + u * 1.25, .06 * math.sin(u * 6), 5.55 + v * .95), rd, 20, 4, thick=.02)
    for a, b, t in ((.17, .56, .2), (.56, .17, .22)): box((a, t, b), wh, (.65, -.02, 6.02), bevel=0)
    for i in range(30): a = R.uniform(-3.1, 0); d = R.uniform(2.6, 3.3); ball((d * math.cos(a), d * math.sin(a), .37), R.uniform(.02, .06), cu, lump=.03, freq=8, sub=2)
    camera((.2, -13, 5.2), (.05, 0, 3.0), 54, 3, (0, -2.2, 2.6))

def sciolta():
    sky(38, -50, .1); chiana(); floor(soil()); grass(-14, 14, 1.8, 13, 26000, .6); w = wood("#6b4a2a", "#a87c4c", along=2)
    for i in range(6): box((.52, .12, 5.6), w, (1.5 + i * .54, 2.6, 2.8), bevel=.03)
    box((.14, 2.6, 5.6), w, (1.2, 3.9, 2.8)); prism([(.8, 5.5), (5.1, 5.5), (3.0, 7.2)], 3.2, mat("#8a4a30", "#b06a48", scale=1.5, rough=.9, bump=.8), loc=(0, 3.8, 0)); dk = mat("#0c0806")
    prism([(.0, -.42), (.42, .05), (.36, .3), (.18, .34), (0, .18), (-.18, .34), (-.36, .3), (-.42, .05)], .06, dk, loc=(2.85, 2.52, 4.5), bevel=0); ball((3.9, 2.45, 2.9), .12, iron(), sub=3)
    person((-1.35, -.4, .25), .93, 52, lean=(.05, -.55), shirt="#d9b03a", pants="#3f5a7a", mood="dolore", style="corti", tilt=(-6, 0, 10),
           legs=[((-.4, .3, 1.55), (-.45, 1.65, 1.25)), ((.4, -1.05, 1.9), (.45, -1.2, .3))], arms=[((-1.2, .1, 3.9), (-.3, -1.15, 3.35)), ((1.2, .1, 3.9), (.3, -1.25, 3.2))])
    pa = mat("#f7f5ef", rough=.85, bump=.3, bscale=14); lathe([(.18, -.4), (.5, -.4), (.5, .4), (.18, .4), (.18, -.4)], pa, (-3.0, -2.3, .5), (0, 90, 35), smooth_n=0)
    sheet(lambda u, v: (-2.7 + u * 4.6 + (v - .5) * .45, -2.7 + (v - .5) * .65 + .5 * math.sin(u * 5), .06 + .16 * abs(math.sin(u * 13)) * (1 - u)), pa, 90, 4, thick=.015)
    sw = mat("#bfe4ff", rough=.05, coat=1)
    for x, z in ((-1.9, 7.1), (-2.3, 6.5), (-1.6, 7.6)): ball((x, -.6, z), (.1, .1, .17), sw, rot=(0, -50, 0), sub=3)
    for i in range(14): ball((-2.8 + R.gauss(0, .5), .2 + R.gauss(0, .4), .3 + abs(R.gauss(0, .35))), R.uniform(.15, .4), mat("#c9ab80", rough=1, alpha=.55), lump=.12, freq=3, sub=3)
    camera((.3, -16.5, 4.8), (.35, 0, 3.7), 54, 5, (-1, -1, 3.5))

def orcellino():
    studio(1150); table(wall=plaster("#7a6a4a", "#a89468")); box((8.6, 4.8, .35), wood("#8a5f38", "#cfa06c"), (0, .1, .18), bevel=.12); cr, cu = crust(), crumb()
    def pane(at, rot, s, lo, hi, side):
        before = set(bpy.data.objects)
        ball((0, 0, 0), s, cr, lump=.09, freq=1.5, seed=3, shape=lambda c: (max(lo, min(hi, c.x)), c.y, c.z if c.z > -.75 else -.75), sub=6); x = (hi if side > 0 else lo); k = math.sqrt(1 - x * x)
        def cut(u, v):
            a = u * 6.2832; q = Vector((0, math.cos(a) * k * s[1] * .93 * v, max(-.75 * s[2], math.sin(a) * k * s[2]) * .93 * v)); h = noise.voronoi(q * 2.2)[0][0]; e = min(1, (1 - v) * 7); return (x * s[0] + side * (.07 - (.4 * max(0, .3 - h) - .06 * noise.fractal(q * 3, 1, 2, 4)) * e), q.y, q.z)
        sheet(cut, cu, 140, 70); bpy.context.view_layer.update(); M = Matrix.Translation(at) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
        for o in set(bpy.data.objects) - before: o.matrix_world = M @ o.matrix_world
    pane((-1.6, 1.5, 1.75), (0, 0, -28), (4.0, 1.75, 1.75), -1, .42, 1); pane((.1, -4.5, 1.42), (0, 0, 68), (4.0, 1.7, 1.5), .62, 1, -1)
    for i in range(60): r = R.uniform(.02, .08); ball((R.uniform(-2.5, 3.6), R.uniform(-2.3, -.8), .36 + r), r, R.choice([cr, cu]), lump=r * .5, freq=8, sub=2)
    st = steel(); prism([(-2.1, 0), (1.6, 0), (2.3, .3), (2.35, .5), (-2.1, .5)], .05, st, bevel=.015, loc=(-1.3, -1.7, .42), rot=(-82, 0, 14)); tube([(-3.35, -2.0, .55), (-4.0, -2.2, .56), (-4.7, -2.35, .55)], .24, wood("#3a2214", "#6a4226"), flat=.6)
    fiasco((3.0, 3.0, 0), 1.25); camera((.2, -13, 6.2), (0, 0, 1.75), 52, 3, (.6, -1.5, 1.6))

def gatti():
    studio(1300); floor(cotto()); back(plaster("#6f8a9a", "#9db4c0"), 6); cat((-1.75, .2, 0), 68, "#1c1a1c", "#4a464a", "lite", True, .95); cat((1.85, .2, 0), -68, "#b8621f", "#f0b468", "lite", True, .95)
    for i in range(70): c = R.choice(["#2a2628", "#d98a3a", "#f0d0a0"]); p = Vector((R.gauss(0, 1.2), R.uniform(-1.5, .5), 2.6 + R.gauss(0, 1.2))); tube([p, p + Vector((R.uniform(-.2, .2), 0, R.uniform(-.1, .2))), p + Vector((R.uniform(-.35, .35), 0, R.uniform(-.3, .3)))], lambda t: .025 * (1 - t) + .003, mat(c, rough=.9), sides=5, n=3)
    y = mat("#ffd23a", emit=.9)
    for a in range(0, 180, 30): c, s = math.cos(math.radians(a + 15)), math.sin(math.radians(a + 15)); tube([(c * 1.2, .8, 4.3 + s * 1.0), (c * 2.0, .8, 4.3 + s * 1.8)], lambda t: .12 * (1 - t) + .01, y, n=1)
    before = lathe([(.0, 0), (.55, .02), (.8, .5), (.85, .55), (.7, .5), (.5, .12), (0, .1)], china("#c8dbe6"), (.3, -2.6, .72), (118, 15, 0)); ball((-.4, -3.0, .03), (1.3, .6, .05), mat("#fffdf6", rough=.15, coat=.6), lump=.08, freq=1.6)
    camera((0, -16.5, 5.4), (0, 0, 2.85), 52, 4, (0, -.8, 2.7))

def lenzoli():
    sky(40, -48, .11); chiana(field="#6f9a3a"); floor(soil()); grass(-14, 14, -5, 13, 42000, .55); w = wood("#5a4028", "#8f6c48", along=2)
    for x in (-4.6, 4.7): tube([(x, 1, 0), (x, 1, 7.6)], .16, w, n=1); tube([(x - .7, 1, 7.0), (x + .7, 1, 7.0)], .11, w, n=1)
    L = lambda x: 7.1 - .55 * (1 - ((x - .05) / 4.65) ** 2); tube([(x, 1, L(x)) for x in (-4.6, -3, -1.5, 0, 1.5, 3, 4.7)], .035, mat("#e8e2d0", rough=.9))
    def telo(x0, x1, h, m, sd, sw):
        def f(u, v): x = x0 + u * (x1 - x0); n = math.sin(u * 15 + sd + v * 1.6) * .28 + math.sin(u * 7 + sd * 2) * .3; return (x + .28 * v * v * sw, 1 - v ** 1.3 * (1.5 * sw + n * 1.1) - .05 * n, L(x) - v * h + .4 * v ** 2 * sw * math.sin(u * 3.1 + sd) + .06 * math.sin(u * 9.4 + sd) * (1 - v))
        sheet(f, m, 140, 90, thick=.03)
        for u in (.03, .5, .97): x = x0 + u * (x1 - x0); box((.13, .2, .5), wood("#c49a5c", "#e6c890", along=2), (x, .98, L(x) + .06), bevel=.03)
    c = mat("#f4f2ee", "#ffffff", scale=1, rough=.85, bump=.15, bscale=60, sss=.25, sheen=.3); telo(-4.2, -.55, 5.0, c, 0, 1.0); telo(-.25, 2.3, 4.2, mat("#9cc0dc", "#c8def0", scale=.8, rough=.85, sss=.25), 2, 1.2); telo(2.6, 4.4, 4.7, c, 4, .9)
    wk = mat("#8a5a2a", "#d8a864", scale=3, stretch=(1, 1, 9), rough=.8, bump=1, bscale=6); lathe([(0, 0), (1.0, .02), (1.35, 1.0), (1.42, 1.1), (1.25, 1.0), (.9, .15), (0, .15)], wk, (1.6, -2.6, 0), scale=(1.15, .85, 1)); ball((1.6, -2.6, 1.05), (1.3, .95, .5), c, lump=.3, freq=2)
    camera((0, -15.5, 3.9), (0, 0, 3.75), 50, 6, (0, 0, 4))

def spaglia():
    studio(1000); back(brick("#efe9da", "#e2dac8", "#a89e8c", scale=1, w=1.5, h=1.5, offset=0, msize=.03, rough=.25), 5); k = mat("#1c1c1e", "#2a2a2e", scale=2, rough=.25, coat=.6); box((14, 9, .5), mat("#d8dadd", rough=.25, metal=.9), (0, 0, -.6)); ir = iron()
    for a in range(0, 360, 60): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); tube([(c * .9, s * .9, .32), (c * 3.0, s * 3.0, .32), (c * 3.15, s * 3.15, -.3)], .11, ir, n=1)
    lathe([(0, -.3), (1.3, -.3), (1.3, .0), (.9, .1), (0, .1)], k); fb = mat("#2a6aff", "#8ac4ff", scale=.2, kind="grad", emit=3, alpha=.5)
    for i in range(30): a = i * 2 * math.pi / 30; c, s = math.cos(a), math.sin(a); tube([(c * 1.3, s * 1.3, -.1), (c * 1.65, s * 1.65, .1), (c * 1.85, s * 1.85, .38)], lambda t: .1 * (1 - t) + .01, fb, n=4)
    pentola((0, 0, .42), mat("#a81c18", "#d03a2c", scale=.8, rough=.15, coat=1), 2.6, 3.2); m = mat("#f2ead8", "#fffdf6", scale=2, rough=.35, sss=.4, coat=.3, bump=.25, bscale=9)
    P = [ball((0, 0, 3.65), (2.6, 2.6, .9), None, lump=.12, freq=2)]
    for i in range(60): a, r = R.uniform(0, 6.28), 2.4 * math.sqrt(R.random()); P.append(ball((r * math.cos(a), r * math.sin(a), 4.05 + (1 - (r / 2.6) ** 2) * .5), R.uniform(.25, .55), None, sub=3))
    for a, L in ((-150, 1.7), (-125, 3.2), (-100, 2.2), (-82, 3.3), (-58, 1.4), (-38, 3.2), (-15, 2.0)):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); P.append(tube([(c * 2.3, s * 2.3, 4.0), (c * 2.85, s * 2.85, 3.7), (c * 2.8, s * 2.8, 3.7 - L * .5), (c * 2.76, s * 2.76, 3.75 - L)], lambda t: .42 - .14 * t, None)); P.append(ball((c * 2.76, s * 2.76, 3.75 - L), .33, None, sub=3))
    remesh(P, m, .06, 6)
    for i in range(80): a, r = R.uniform(0, 6.28), 2.4 * math.sqrt(R.random()); ball((r * math.cos(a), r * math.sin(a), 4.5 + (1 - (r / 2.6) ** 2) * .4), R.uniform(.06, .2), m, sub=2)
    ball((.2, -3.0, -.33), (3.2, 1.5, .1), m, lump=.12, freq=1.2); steam((0, .8, 4.8), 5, 2, .09, 3); camera((.1, -14, 6.4), (0, 0, 2.7), 52, 3.4, (0, -2.4, 3))

def commenda():
    sky(38, -45, .1); chiana(); floor(mat("#b09a78", "#cfbc98", scale=2, rough=1, bump=1, bscale=8)); wl = plaster("#d08a4a", "#ecb878"); box((9.5, 3, 7.2), wl, (0, 5.5, 3.6)); sh, dk, st = paint("#3f6a4a"), mat("#20262c", rough=.08, coat=1), mat("#b8a88c", "#d8ccb4", scale=1.5, rough=.9, bump=.4)
    for x in (-3, 0, 3):
        for z in (1.9, 5.4):
            if x == 0 and z < 3: box((1.9, .2, 3.4), st, (0, 3.95, 1.7)); box((1.45, .2, 3.1), wood("#4a2a16", "#7a4a28", along=2), (0, 3.88, 1.55)); continue
            box((1.5, .2, 2.0), st, (x, 3.95, z)); box((1.2, .2, 1.7), dk, (x, 3.9, z)); tube([(x, 3.76, z - .85), (x, 3.76, z + .85)], .04, st, n=1)
            for q in (-1, 1): box((.6, .1, 1.8), sh, (x + q * 1.05, 3.88, z)); [box((.48, .06, .06), sh, (x + q * 1.05, 3.8, z - .75 + j * .19), bevel=.01) for j in range(9)]
    prism([(-5.3, 7.1), (5.3, 7.1), (4.2, 8.8), (-4.2, 8.8)], 3.6, brick("#a8502c", "#c8714a", "#6a3018", scale=1, w=.45, h=.5, msize=.04), loc=(0, 5.4, 0)); bw = wood("#5a3a20", "#94673c")
    for z, y in ((1.42, -.3), (1.42, .2), (2.3, .62), (2.75, .68)): box((6.4, .4 if z < 2 else .1, .12 if z < 2 else .34), bw, (0, y, z), bevel=.03)
    for x in (-2.8, 2.8): box((.18, .9, 1.4), iron(), (x, 0, .7)); box((.14, .14, 2.9), iron(), (x, .75, 1.45))
    sit = [((-.42, -1.25, 2.95), (-.5, -1.3, 1.6)), ((.42, -1.25, 2.95), (.5, -1.3, 1.6))]
    person((-1.45, .05, -1.42 * .95), .95, 8, shirt="#6a5a7a", pants="#4a4440", vest="#7a5a34", style="calvo", hair="#e6e2da", moustache=True, cap="#6b6350", mood="felice", legs=sit, arms=[((-1.2, -.3, 3.9), (-.35, -1.75, 3.7)), ((1.15, -.3, 3.9), (.1, -1.75, 3.7))])
    tube([(-1.45, -1.95, 0), (-1.45, -1.9, 2.2), (-1.42, -1.85, 2.45), (-1.42, -1.6, 2.6), (-1.42, -1.4, 2.4)], .07, wood("#4a2a14", "#7a4a26"))
    person((1.4, .05, -1.42 * .95), .92, -10, shirt="#a85a7a", pants="#5a4a5a", style="crocchia", hair="#ece8e2", mood="felice", legs=sit, arms=[((-1.15, -.3, 3.9), (-.35, -1.35, 3.55)), ((1.15, -.3, 3.9), (.35, -1.35, 3.55))])
    y = mat("#5a8ab8", "#86aed0", scale=6, stretch=(1, 1, 8), rough=.95, bump=.8); ball((1.4, -1.55, 2.3), .42, y); [tube([(1.4 + q * .1, -1.5, 2.3), (1.4 + q * .75, -1.75, 3.1)], .03, steel(), n=1) for q in (-1, 1)]
    for x in (-4.2, 4.2): lathe([(0, 0), (.6, .02), (.8, 1.1), (.9, 1.12), (.9, 1.3), (0, 1.25)], terracotta(), (x, 2.9, 0)); ball((x, 2.9, 1.9), .85, mat("#2f6a26", "#5a9a3a", scale=4, rough=.6), lump=.25, freq=3); [ball((x + R.gauss(0, .5), 2.2 + R.uniform(-.1, .2), 1.9 + R.gauss(0, .4)), .13, mat("#d8283a", rough=.5), lump=.04, freq=8, sub=2) for _ in range(16)]
    camera((0, -16.5, 4.6), (0, 0, 3.45), 52, 7, (0, -1, 3.5))

def collo():
    sky(36, -50, .1); chiana(); floor(soil()); grass(-14, 14, 1.5, 12, 26000, .6)
    person((-.35, 0, 0), 1.08, 12, shirt="#3f6a8f", pants="#5a4a38", vest="#6b4a2c", moustache=True, mood="felice", style="corti", hair="#3a2414", tilt=(0, 10, -12), arms=[((-1.5, -.5, 3.8), (-.1, -1.6, 3.55)), ((1.45, -.4, 3.9), (.75, -1.65, 3.8))])
    person((.95, -1.35, 2.85), .58, -30, shirt="#e0a02a", pants="#a8382c", mood="felice", style="ciuffo", hair="#b5702a", hs=1.35, legs=[((-.55, -1.0, 2.6), (-.6, -1.2, 1.2)), ((.55, -1.0, 2.6), (.6, -1.2, 1.2))], arms=[((-1.35, -.1, 4.9), (-1.9, .5, 5.7)), ((1.35, -.4, 5.5), (1.7, -.7, 6.6))], fists=(True, False), tilt=(0, -8, 0))
    y, w = mat("#f2c81e", rough=.5), mat("#ffffff", rough=.6)
    for i in range(40): x, yy = R.uniform(-5, 5), R.uniform(1.4, 6); z = R.uniform(.45, .75); ball((x, yy, z), (.12, .12, .05), w, sub=2); ball((x, yy - .03, z + .04), .05, y, sub=2)
    camera((.3, -15.5, 5.2), (.2, 0, 4.1), 54, 5, (0, -1, 4.5))

def papala():
    studio(1300); table(wall=plaster("#4f6a5c", "#7a9484")); tw = mat("#4a3f30", "#a8946e", scale=16, rough=1, bump=1.4, bscale=45, sheen=.5, contrast=.25); tw2 = mat("#3f3528", "#8a7858", scale=16, rough=1, bump=1.4, bscale=45, sheen=.5, contrast=.25)
    def dome(u, v):
        a = u * 6.2832; r = math.sin(v * math.pi * .56); z = math.cos(v * math.pi * .56); c, s = math.cos(a), math.sin(a); fr = max(0, -s); seam = 1 - .03 * max(0, 1 - abs(((u * 8) % 1) - .5) * -1 - 1.45) ; n = 1 + .035 * noise.fractal(Vector((c * r * 2.2, s * r * 2.2, z * 2)), 1, 2, 3)
        return (3.05 * c * r * n * seam, (2.75 + .35 * fr) * s * r * n * seam + .3, 1.1 + (1.35 - .6 * fr * r) * z * n + .12 * math.sin(a * 8) * r * r * .25)
    sheet(dome, tw, 220, 80, thick=.05); lathe([(2.55, 0), (2.68, .1), (2.7, .8), (2.85, 1.0)], tw2, (0, .3, .05), scale=(1, .97, 1))
    for k in range(8):
        pts = []
        for j in range(12): p = Vector(dome(k / 8, .02 + .95 * j / 11)); pts.append(p + Vector((0, 0, .02)))
        tube(pts, .035, tw2, sides=8, n=3)
    ball((0, .3, 2.47), (.3, .3, .12), tw2)
    sheet(lambda u, v: (math.sin((u - .5) * 2.1) * (2.72 + .55 * v), .3 - math.cos((u - .5) * 2.1) * (2.65 + 1.75 * v * math.cos((u - .5) * 2.2) ** .8), .78 - .5 * v - .1 * math.cos((u - .5) * 2.5) * v + .22 * math.sin(v * math.pi) - .35 * (u - .5) ** 2 * 4 * (.2 + .3 * v)), tw, 80, 24, thick=.16, sub=1)
    before = [(-3.4, -3.2), (3.3, -3.4)]; g = mat("#c9a43a", rough=.2, metal=1); [lathe([(.42, -.03), (.48, 0), (.42, .03)], g, (x, -3.4, .06), scale=(1, 1, 1)) for x in (-3.15, -2.1)]; tube([(-2.75, -3.4, .07), (-2.6, -3.45, .13), (-2.5, -3.4, .07)], .035, g)
    tube([(1.6, -3.7, .2), (2.5, -3.5, .2), (3.0, -3.4, .25)], .1, wood("#2a1810", "#5a3420")); lathe([(0, 0), (.3, .03), (.38, .4), (.33, .75), (.25, .74), (.22, .3), (0, .25)], wood("#3a2012", "#7a4a2a"), (3.25, -3.35, .02))
    camera((.3, -13, 6.8), (0, -.4, 1.35), 52, 3, (0, -2.4, 1.6))

def borraccina():
    world("#30456a", .5); area((-7, -5, 9), (0, 0, 1), 1500, 3, "#ffd8a0"); area((7, 5, 8), (0, 0, 1), 900, 3, "#a8c4ff"); back(mat("#0f1c3c", "#1f3262", scale=.3, rough=1, emit=.3), 8)
    H = lambda x, y: .75 * math.exp(-((x + 2.6) ** 2 + (y - 2.0) ** 2) / 3.2) * 2.4 + .55 * math.exp(-((x - 3) ** 2 + (y - 1.5) ** 2) / 2.6) * 2 + .22 * noise.fractal(Vector((x * .9, y * .9, 2)), 1, 2, 4) + .25
    m = mat("#24480f", "#7fae2a", scale=1.3, rough=.8, sss=.15); sheet(lambda u, v: ((u - .5) * 16, v * 14 - 6, H((u - .5) * 16, v * 14 - 6)), mat("#1c3a0c", "#4a7a1c", scale=2, rough=1, bump=2, bscale=9), 120, 110); grass(-6, 6, -5, 6, 90000, .2, m, lambda x, y: H(x, y) - .02, w=.022)
    p = mat("#8a8074", "#b8ae9e", scale=1.5, rough=.95, bump=1.2, bscale=5)
    for x, y, s in ((-3.2, -2.2, .7), (3.3, -1.8, .6), (2.5, -2.7, .35), (-2.2, -3.0, .4)): ball((x, y, H(x, y) + s * .3), (s, s * .8, s * .7), p, lump=.2, freq=1.4)
    w = wood("#4a2f1a", "#8f6538", along=2); z = H(0, 1) - .05
    for x in (-1.5, 1.5):
        for y in (.4, 2.4): tube([(x, y, z - .3), (x, y, z + 2.3)], .11, w, n=1)
    box((3.1, .1, 2.4), wood("#4a3018", "#7a5530"), (0, 2.5, z + 1.1)); st = mat("#a8822e", "#e6c76a", scale=4, stretch=(5, .7, 1), rough=.95, bump=1.5, bscale=8)
    for q in (-1, 1): box((2.35, 2.9, .22), st, (q * .95, 1.3, z + 2.75), (0, q * 34, 0)); pp = np.random.default_rng(3); n = 2500; xx = pp.uniform(0, 1, n); blades(np.stack([q * (xx * 2.0), pp.uniform(-.2, 2.8, n), z + 3.5 - xx * 1.4], 1), np.full(n, .22), np.full(n, .012), st, lean=2, rng=pp)
    point((0, .9, z + 1.7), 70, "#ffb050", .2); hay = mat("#c09a3e", "#f0d684", scale=3, rough=.9); ball((0, .5, z + .25), (.5, .32, .25), hay, lump=.1, freq=5); blades(np.random.default_rng(1).normal((0, .45, z + .35), (.25, .15, .05), (500, 3)), np.full(500, .25), np.full(500, .01), hay, lean=1.8); ball((0, .32, z + .55), (.12, .25, .1), mat("#f6f0e2", rough=.8)); ball((0, .3, z + .72), .12, mat(SKIN, rough=.5, sss=.2))
    person((-.95, .5, z), .27, 35, hips=2.4, chest=4.2, shirt="#b8485a", skirt="#3a62a8", scarf="#4a78c0", mood="felice", arms=[((-.9, -.5, 3.4), (-.2, -1.1, 3.9)), ((.9, -.5, 3.4), (.2, -1.1, 3.9))]); person((.95, .6, z), .29, -35, shirt="#7a5a30", pants="#5a4020", vest="#8a4a28", beard=True, mood="felice", hair="#6a4a30")
    person((2.35, -.5, H(2.35, -.5)), .28, -50, shirt="#6a7a4a", pants="#5a4a34", cap="#7a6038", moustache=True, arms=[((-1.2, -.3, 4), (-1.0, -1.2, 4.6)), ((1.2, 0, 4), (1.1, -.4, 3))])
    wo = mat("#e8e0cc", "#fffaf0", scale=6, rough=1, bump=1.5, bscale=16); dk = mat("#3a3028", rough=.7)
    for x, y, a in ((-2.0, -1.0, 30), (-1.0, -2.1, -20), (1.3, -1.9, 200)):
        h = H(x, y); c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); ball((x, y, h + .42), (.4, .28, .27), wo, lump=.06, freq=6, rot=(0, 0, a)); ball((x + c * .42, y + s * .42, h + .6), (.15, .11, .13), dk, rot=(0, 25, a), sub=3)
        for i, j in ((.2, .12), (.2, -.12), (-.2, .12), (-.2, -.12)): tube([(x + c * i - s * j, y + s * i + c * j, h + .3), (x + c * i - s * j, y + s * i + c * j, h)], .045, dk, n=1)
    e = mat("#ffe08a", emit=4)
    ball((0, 5, 6.3), .2, e); [tube([(0, 5, 6.3), (.75 * math.cos(a * math.pi / 4), 5, 6.3 + .75 * math.sin(a * math.pi / 4))], lambda t: .09 * (1 - t) + .005, e, n=1) for a in range(8)]; tube([(.1, 5, 6.35), (1.5, 5, 6.9), (3.2, 5, 7.1)], lambda t: .14 * (1 - t) + .01, mat("#ffd060", emit=1.6))
    camera((0, -12, 5.6), (0, 0, 2.35), 50, 3, (0, 0, 2))

def pisciacani():
    sky(36, -40, .11, 1.5); chiana(near=14, field="#7a9a3a"); floor(soil()); grass(-8, 8, -2.6, 14, 30000, 1.0)
    ye = mat("#ffb80a", "#ffe22a", scale=3, rough=.5, sss=.2, emit=.12); g = leafm("#3a6a1c", "#8fb84a"); pt = leaf(ye, 1.0, .12, .2, fold=.06); pt.location = (0, 0, -50); se = leaf(g, .75, .1, .5); se.location = (0, 0, -50)
    stl = mat("#7a9a48", "#c4a07a", scale=.6, rough=.4, sss=.2)
    def fiore(p, s, tx, tz):
        M = Matrix.Translation(p) @ Euler((math.radians(tx), 0, math.radians(tz))).to_matrix().to_4x4() @ Matrix.Scale(s, 4); before = set(bpy.data.objects); k = 0
        for el, n, L in ((2, 26, 1.0), (14, 24, .95), (28, 22, .85), (43, 18, .7), (58, 14, .52), (74, 9, .38)):
            for i in range(n): k += 1; copy(pt, (0, 0, 0), (R.uniform(-15, 15), -el + R.uniform(-5, 5), i * 360 / n + k * 7), L * R.uniform(.92, 1.06))
        for i in range(12): copy(se, (0, 0, -.05), (0, 25, i * 30), .7)
        ball((0, 0, -.15), (.24, .24, .22), g); bpy.context.view_layer.update()
        for o in set(bpy.data.objects) - before: o.matrix_world = M @ o.matrix_world
    wt = mat("#f6f4ee", "#ffffff", scale=2, rough=.6, alpha=.85); sd = join([tube([(0, 0, .2), (0, 0, 1.0)], .007, wt, sides=4, n=1)] + [tube([(0, 0, 1.0), (.3 * math.cos(a * .45), .3 * math.sin(a * .45), 1.16 + .05 * (a % 3))], .0055, wt, sides=3, n=1) for a in range(14)], wt); br = tube([(0, 0, .02), (0, 0, .22)], lambda t: .025 * (1 - t) + .006, mat("#8a6238"), sides=5, n=1); sd.location = br.location = (0, 0, -50)
    def seme(p, d, s): r = [math.degrees(a) for a in Vector(d).to_track_quat("Z", "Y").to_euler()]; copy(sd, p, r, s); copy(br, p, r, s * 1.3)
    c = Vector((1.35, -1.6, 5.35)); ball(c, .2, mat("#d9d2a8", rough=.7)); n = 210
    for i in range(n):
        z = 1 - 2 * (i + .5) / n; a = i * 2.39996; v = Vector((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z))
        if v.x > .55 and v.z > -.1 and R.random() < .75: continue
        if v.z > -.93: seme(c + v * .12, v, 1.12)
    tube([(.7, -1.5, 0), (1.15, -1.6, 2.5), (1.35, -1.6, 5.3)], .1, stl)
    for x, y, z in ((2.7, -1.6, 6.6), (3.1, -1.2, 5.6), (2.3, -1.4, 7.4), (3.3, -1.5, 7.5), (.8, -1.3, 7.7)): seme((x, y, z), (R.uniform(-.1, .7), 0, 1), .8)
    for x, y, z, s, tx, tz in ((-1.5, -1.6, 4.2, 1.15, 52, -10), (-.35, -2.8, 2.35, .95, 48, 12), (-2.7, -.6, 2.7, .8, 45, -25), (2.6, -2.2, 2.2, .85, 50, 25), (-2.0, 1.5, 5.6, .8, 60, 5)): tube([(x * .7, y + .5, 0), (x * .9, y + .5, z * .55), (x, y + .12, z - .1)], .09, stl); fiore((x, y, z), s, tx, tz)
    def dente(L): return sheet(lambda u, v: (u * L, (v - .5) * 2 * (.12 + .5 * u * (.45 + .55 * abs(math.sin(u * 13)))) * (1 if u < .93 else .5), .9 * u - 1.0 * u * u + .1 * abs(v - .5)), g, 60, 6)
    dn = dente(3.0); dn.location = (0, 0, -50)
    for x, y in ((-.6, -2.4), (1.4, -2.2)): [copy(dn, (x, y, .1), (R.uniform(-15, 15), -R.uniform(12, 40), a * 45 + R.uniform(-15, 15)), R.uniform(.7, 1.0)) for a in range(8)]
    camera((0, -13, 4.4), (.1, 0, 4.05), 52, 2.6, (0, -1.8, 4))

def chiocchi():
    studio(1350); floor(cotto()); back(plaster("#b89a72", "#dcc4a0"), 7); s = mat("#8f8474", "#b8ac98", scale=1.5, rough=.9, bump=.7, bscale=5)
    for i in range(7): box((3.6, 1.0, .75 * (i + 1)), s, (2.3 - .02 * i, 1.2 + i * .85, .375 * (i + 1)), bevel=.08)
    person((-.9, -.6, -2.42), 1.0, 14, lean=(0, .1), shirt="#b83a2c", pants="#3f556f", mood="stordito", style="calvo", hair="#4a2e1a", tilt=(4, -12, 0), hs=1.12, legs=[((-.75, -1.35, 3.35), (-1.1, -2.3, 2.6)), ((.75, -1.5, 3.1), (1.15, -2.8, 2.65))], arms=[((-1.5, .3, 3.7), (-1.55, -.2, 2.75)), ((1.45, -.1, 4.7), (.95, -.35, 6.1))])
    ball((-1.0, -.85, 5.35), (.36, .34, .5), mat("#c8483a", "#e08a72", scale=1.2, rough=.35, sss=.25, coat=.3), rot=(0, -14, 0)); pl = mat("#f0d8b8", rough=.7)
    for a, t in ((45, .07), (-45, .1)): box((.6, t, .17), pl, (-.98, -1.22, 5.28), (0, a, 0), 0)
    y = mat("#ffcf2a", rough=.25, metal=.4, coat=.5, emit=.6); st = [(.34 * (1 if i % 2 == 0 else .42) * math.sin(i * math.pi / 5), .34 * (1 if i % 2 == 0 else .42) * math.cos(i * math.pi / 5)) for i in range(10)]
    for i in range(7): a = i * 6.2832 / 7; prism(st, .12, y, loc=(-1.0 + 1.75 * math.cos(a), -.6 + 1.1 * math.sin(a), 6.0 + .25 * math.sin(a + 1)), rot=(0, i * 20, -15 + i * 9), bevel=.02)
    w = wood("#8a5a30", "#c8955c"); before = set(bpy.data.objects); 
    for q in (-1, 1): box((.18, .28, 7.5), wood("#8a5a30", "#c8955c", along=2), (q * .7, 0, 3.75))
    for i in range(7): tube([(-.7, 0, .7 + i), (.7, 0, .7 + i)], .08, w, n=1)
    bpy.context.view_layer.update(); M = Matrix.Translation((3.3, -.6, .1)) @ Euler((math.radians(-38), math.radians(8), 0)).to_matrix().to_4x4()
    for o in set(bpy.data.objects) - before: o.matrix_world = M @ o.matrix_world
    so = mat("#4a2a16", "#7a4a28", scale=2, rough=.4, coat=.3); remesh([ball((2.0, -2.8, .3), (.35, .7, .28), None, sub=4), ball((2.05, -2.3, .45), (.34, .38, .42), None, sub=4)], so, .05, 3)
    camera((.2, -15, 5.8), (.15, 0, 2.95), 54, 4, (-.8, -1, 3.5))

def balzello():
    sky(4, 30, .32, 2); chiana(field="#6a7238", field2="#94803e"); floor(soil()); grass(-14, 14, -5, 13, 42000, .7, mat("#3a4a1a", "#a08f42", scale=.8, rough=.7)); area((-7, -10, 7), (0, 0, 2), 2200, 4, "#ffc890"); p = mat("#7a6e60", "#ada090", scale=1.3, rough=.95, bump=1, bscale=5)
    person((-1.0, 1.4, -1.35), 1.12, 24, lean=(.25, -.55), shirt="#5a6238", pants="#4a4230", cap="#8a7a44", moustache=True, mood="tonto", style="corti", tilt=(4, 0, 12), arms=[((-1.5, -.6, 4.0), (-.6, -1.7, 3.95)), ((1.4, -.8, 4.0), (.9, -1.8, 3.95))])
    for r in range(4):
        x = -4.6 + (r % 2) * .5
        while x < 4.6 - r * .1: w = R.uniform(.55, 1.0); ball((x + w * .5, -.55 + R.uniform(-.08, .08), .32 + r * .56), (w * .56, .5, .33), p, lump=.1, freq=1.8, rot=(0, R.uniform(-6, 6), 0), sub=4); x += w
    lf = leaf(leafm("#22401a", "#5f7f34"), .5, .15); lf.location = (0, 0, -50)
    for cx, cz, n in ((-3.7, 2.2, 260), (3.6, 1.5, 300)):
        for i in range(n): v = Vector((R.gauss(0, .55), R.gauss(0, .35), R.gauss(0, .65))); copy(lf, Vector((cx, -.9, cz)) + v, (R.uniform(0, 360), R.uniform(-60, 60), R.uniform(0, 360)), R.uniform(.7, 1.3))
        for i in range(7): tube([(cx + R.uniform(-.2, .2), -.8, 0), (cx + R.uniform(-.5, .5), -.9, cz), (cx + R.uniform(-1, 1), -.9, cz + 1)], .035, mat("#4a3420", rough=.9))
    before = set(bpy.data.objects); P = [ball((0, .3, .55), (.42, .72, .5), None, sub=4), ball((0, .7, .6), (.45, .5, .52), None, sub=4), ball((0, -.45, 1.05), (.3, .38, .3), None, sub=4), ball((0, -.75, .97), (.17, .18, .16), None, sub=4), ball((0, -.25, .75), (.28, .35, .4), None, sub=4), ball((0, 1.2, .65), .17, None, sub=3)]
    for q in (-1, 1): P += [tube([(q * .13, -.3, 1.25), (q * .2, -.15, 1.75), (q * .24, .05, 2.25)], lambda t: .11 * math.sin(math.pi * (.25 + .7 * t)) + .01, None, flat=.45, n=8), ball((q * .28, .35, .18), (.15, .45, .15), None, sub=3), ball((q * .17, -.45, .3), (.1, .12, .32), None, sub=3)]
    f = mat("#a8764a", "#ecc894", scale=2, rough=.95, bump=.8, bscale=26, sheen=.5); remesh(P, f, .045, 3); furs(f, before)
    for q in (-1, 1): ball((q * .24, -.6, 1.14), .075, mat("#120a06", rough=.05, coat=1), sub=3)
    bpy.context.view_layer.update(); M = Matrix.Translation((1.2, -4.6, .35)) @ Matrix.Rotation(math.radians(-60), 4, "Z") @ Matrix.Scale(1.15, 4)
    for o in set(bpy.data.objects) - before: o.matrix_world = M @ o.matrix_world
    camera((.2, -15.5, 4.2), (.1, 0, 3.0), 54, 5, (0, -1.5, 3))

A = {25: stagna, 26: tramelino, 27: svizzerina, 28: sciolta, 29: orcellino, 30: gatti, 31: lenzoli, 32: spaglia, 34: commenda, 35: collo, 36: papala, 37: borraccina, 38: pisciacani, 39: chiocchi, 40: balzello}
