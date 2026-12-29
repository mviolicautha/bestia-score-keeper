from lib import *

def aglione():
    sky(30, -60, 0.1); chiana()
    floor(soil()); grass(-14, 14, 1.5, 12, 26000, 0.7)
    g = garlic()
    for i in range(9):   # spicchi giganti attorno al gambo
        a = i * 40
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        ball((c * 1.25, s * 1.25, 1.75), (1.15, 1.15, 1.9), g, lump=0.05, freq=1.5, rot=(s * 10, -c * 10, 0), shape=lambda v: (v.x * (1 - 0.35 * max(0, v.z)), v.y * (1 - 0.35 * max(0, v.z)), v.z))
    lathe([(0.9, 0.2), (2.35, 0.7), (2.5, 1.7), (1.9, 2.8), (0.8, 3.7), (0.45, 4.6), (0.42, 6.3)], mat("#a56a96", "#fbf4ea", scale=1.6, stretch=(4, 4, 0.35), rough=0.4, sss=0.3, bump=0.3, bscale=6, alpha=0.75))
    tube([(0, 0, 4.2), (0.1, 0, 5.6), (0.5, 0, 7.2)], lambda t: 0.45 - 0.12 * t, mat("#c7c489", "#eae5bd", scale=2, stretch=(6, 6, .5), rough=0.6, bump=0.5, bscale=5))
    for i in range(60):
        a = R.random() * 6.28
        tube([(math.cos(a) * 0.7, math.sin(a) * 0.7, 0.3), (math.cos(a) * 1.3, math.sin(a) * 1.3, 0.12), (math.cos(a) * R.uniform(1.8, 3), math.sin(a) * R.uniform(1.8, 3), 0.03)], 0.03, mat("#b59a72", rough=0.9))
    person((3.0, -0.8, 0), 0.32, -20, shirt="#a83226", pants="#3b4a63", cap="#5b5237", moustache=True, arms=[((-1.5, 0, 5.8), (-1.6, -0.2, 7.0)), ((1.5, 0, 5.8), (1.6, -0.2, 7.0))])
    camera((0.6, -15, 3.6), (0.35, 0, 3.4), 52, 4, (0, -2, 3))

def bragia():
    VIEW["t"] = "Standard"; world("#2a1a14", 0.12)
    b = brick("#6b2f1e", "#8a4028", "#4a3a30", scale=1, w=1.6, h=0.55, plane="xz")
    box((14, 1, 3), b, (0, 2.6, 7.4)); [box((3, 1, 12), b, (q * 5, 2.6, 2)) for q in (-1, 1)]
    back(mat("#120b08", "#2a1a12", rough=1, bump=1), 5); floor(mat("#3a2f2a", "#1c1512", scale=2, rough=0.95, bump=1.2, bscale=6))
    hot = mat("#ff8a14", "#6a0e02", scale=1.6, rough=0.9, emit=1.0, contrast=0.3, bump=1, bscale=5)
    ash = mat("#1a1412", "#8f8780", scale=2.2, rough=1, bump=1.5, bscale=5)
    warm = mat("#e84a08", "#1a0d08", scale=2.3, rough=0.95, emit=.8, contrast=0.18, bump=1.2, bscale=5)
    for i in range(150):
        x, y = R.gauss(0, 1.5), R.gauss(0, 1.0)
        z = max(0.2, 1.2 - 0.18 * (x * x + y * y)) * R.uniform(0.2, 1)
        r = R.uniform(0.28, 0.55)
        ball((x, y - 0.6, z), (r, r * R.uniform(0.6, 1), r * R.uniform(0.6, 0.9)), R.choice([hot, hot, warm, warm, ash]), lump=0.16, freq=2.5, rot=(R.uniform(0, 360),) * 3, sub=3)
    for x, a in ((-1.4, 20), (0.9, -25)):
        tube([(x - 1.6, 0.6, 1.0), (x, 0.2, 1.5), (x + 1.7, -0.1, 1.2)], lambda t: 0.42, mat("#24140d", "#ff6a14", scale=1.2, rough=1, emit=0.35, contrast=0.12, bump=2, bscale=4))
    fl = mat("#ffc040", "#f04a08", scale=2.6, kind="grad", emit=.7, alpha=0.2)
    for i in range(16):
        x = R.gauss(0, 1.0); h = R.uniform(1.8, 4.0) * (1 - abs(x) / 4); w = R.uniform(.25, .5)
        pts = [(x + .28 * math.sin(k * 1.5 + i) * k / 4, 0.3 + i * .03, 1 + h * k / 5) for k in range(6)]
        for q in (1, .65, .35): tube(pts, lambda t: q * w * math.sin(math.pi * (0.25 + 0.75 * t)) ** 1.3 + 0.004, fl, flat=0.5, n=14, sides=24)
    ir = iron()
    for i in range(13): tube([(-3 + i * 0.5, -2.6, 2.55), (-3 + i * 0.5, 0.6, 2.55)], 0.05, ir, n=1)
    for y in (-2.6, 0.6): tube([(-3.1, y, 2.55), (3.1, y, 2.55)], 0.09, ir, n=1)
    for x in (-3, 3): tube([(x, -2.6, 2.55), (x, -2.6, 0)], 0.09, ir, n=1)
    for x, a in ((-1.5, 25), (1.1, -15)):
        ball((x, -1.1, 2.82), (1.15, 0.75, 0.26), mat("#5a2412", "#a85a30", scale=2, rough=0.4, bump=0.8, bscale=5, coat=0.5), lump=0.12, freq=1.5, rot=(0, 0, a))
    for i in range(40): ball((R.gauss(0, 1.8), R.uniform(-1, 1), R.uniform(2.5, 7)), 0.025, mat("#ffb040", emit=6), sub=1)
    point((0, -0.5, 2.0), 260, "#ff7a2a", 0.8); area((-4, -9, 7), (0, 0, 2), 420, 3, "#ffd0a0")
    camera((0, -12.5, 5.6), (0, 0, 2.5), 50, 3, (0, -1, 2))

def gadollo():
    studio(1300); floor(cotto()); back(plaster("#c99a5a", "#e6c48a"), 5)
    person((0, 0, 0), 1, 0, belly=1.05, shirt="#c9d3dc", pants="#4a3a2c", style="calvo", hair="#6b5a48", moustache=True, hs=1.12,
           arms=[((-1.9, -0.3, 3.7), (-1.2, -1.75, 3.5)), ((1.9, -0.3, 3.7), (1.2, -1.75, 3.5))])
    sheet(lambda u, v: ((u - .5) * (1.0 + v * .7), -0.62 - 1.35 * math.sin(math.pi * v * .5) - 0.25 * math.cos((u - .5) * 3), 5.4 - v * 1.35), mat("#fbf7ee", "#c8402f", scale=2.2, kind="wave", contrast=0.1, rough=0.9), 20, 20, thick=0.05)
    for q in (-1, 1): tube([(q * .95, -.35, 5.2), (q * 1.0, -1.45, 4.5), (q * .95, -1.95, 3.7), (q * .8, -1.55, 2.95)], .07, mat("#7a2a20"), flat=.5)
    box((3.2, 2, 0.25), wood(), (3.0, 1.4, 2.6)); [box((0.25, 0.25, 2.5), wood(), (x, y, 1.25)) for x in (1.7, 4.3) for y in (0.7, 2.1)]
    lathe([(0.0, 0), (0.55, 0.02), (0.72, 0.5), (0.62, 1.0), (0.24, 1.45), (0.17, 2.2), (0.2, 2.25)], mat("#1c3a16", rough=0.05, glass=0.7, coat=1), (2.7, 1.2, 2.72))
    ball((3.7, 1.0, 3.1), (0.75, 0.55, 0.42), crust(), lump=0.08)
    camera((0.6, -15.5, 4.8), (0.35, 0, 3.75), 58, 4, (0, -1, 4))

def pici():
    studio(1000); floor(brick("#fbf4e4", "#f6ead2", "#b8322a", scale=1, w=1.0, h=1.0, msize=0.17, offset=0, plane="xy", bump=0.05)); back(plaster(), 9)
    lathe([(0.0, 0.1), (2.2, 0.1), (3.0, 0.35), (4.1, 0.75), (4.15, 0.82), (3.0, 0.5), (2.2, 0.28), (0.0, 0.26)], china())
    pa = mat("#e2bd6a", "#f7e2a4", scale=2, rough=0.38, sss=0.25, bump=0.25, bscale=7, coat=0.35)
    for i in range(130):
        a, r = R.uniform(0, 6.28), R.uniform(0.2, 2.1)
        pts, z = [], R.uniform(0.35, 1.9) * (1 - r / 3.2) + 0.35
        for k in range(8):
            t = a + k * R.uniform(0.25, 0.5)
            rr = r * (1 + 0.25 * math.sin(k * 1.3 + i))
            pts.append((rr * math.cos(t), rr * math.sin(t), max(0.38, z + 0.18 * math.sin(k * 1.9 + i))))
        tube(pts, 0.125, pa, sides=10, n=5)
    sa = mat("#8a1a08", "#d9441a", scale=2.5, rough=0.25, bump=1, bscale=6, coat=0.7, sss=0.1)
    ball((0, -0.2, 1.85), (1.35, 1.2, 0.5), sa, lump=0.28, freq=1.8)
    for i in range(14): ball((R.gauss(0, .8), R.gauss(-.3, .7), 2.15), R.uniform(.1, .22), sa, lump=0.05, freq=4, sub=3)
    b = leaf(leafm("#2a6a1e", "#5fa53a"), 1.1, 0.42, 0.25); b.location = (-0.1, -0.5, 2.5)
    for a in (120, 240): copy(b, (-0.1, -0.5, 2.5), (0, 0, a), 0.9)
    f = steel()
    tube([(3.4, 1.6, 7.4), (2.0, 0.8, 5.0), (1.4, 0.3, 3.9)], lambda t: 0.13 + 0.05 * abs(1 - 2 * t), f, flat=0.5)
    for d in (-.24, -.08, .08, .24): tube([(1.42 + d, 0.3, 3.95), (1.2 + d, 0.1, 3.4), (0.95 + d * .8, -0.2, 2.2)], 0.05, f)
    for i in range(16):
        t = i / 16 * 6.28; pts = [(1.1 + math.cos(t + k * .9) * 0.55, 0.05 + math.sin(t + k * .9) * 0.4, 2.75 + 0.16 * math.sin(i * 2.1) + k * .05) for k in range(8)]
        tube(pts, 0.12, pa, sides=10, n=5)
    steam((0.2, 1.0, 2.6), 5.5, 1.6, 0.05)
    camera((0, -11.5, 8.2), (0.15, 0, 1.75), 54, 3, (0, -1, 2))

def ovo():
    studio(900, "#fff0c8", 0.3); table(wall=mat("#5c6b46", "#7a8a5c", scale=.4, rough=.95, bump=.4))
    sh = mat("#d9b48e", "#f1d9bd", scale=5, rough=0.5, bump=0.15, bscale=18, sss=0.1)
    def half(lo, hi, seed):
        def f(u, v):
            a = u * 2 * math.pi
            edge = hi if lo is None else lo
            j = 0.28 * noise.noise(Vector((math.cos(a) * 2.4, math.sin(a) * 2.4, seed))) + 0.12 * (abs(((u * 17) % 1) - .5) * 2)
            z = (-1 + v * (edge + j + 1)) if lo is None else (edge + j + v * (1 - edge - j))
            z = max(-1, min(1, z)); r = math.sqrt(max(0, 1 - z * z)) * (1 - 0.16 * max(0, z))
            return (r * 1.7 * math.cos(a), r * 1.7 * math.sin(a), z * 2.25)
        return f
    sheet(half(None, 0.05, 3), sh, 170, 40, thick=0.07, loc=(0, 0, 2.15), rot=(8, 0, 0))
    sheet(half(0.12, None, 3), sh, 170, 40, thick=0.07, loc=(-2.0, 0.9, 1.35), rot=(20, -112, 20))
    goo = mat("#2f3a0a", "#93a52a", scale=1.4, rough=0.12, bump=0.7, bscale=4, coat=1, sss=0.2)
    ball((0, 0, 2.05), (1.5, 1.5, 0.42), goo, lump=0.15, freq=1.5)
    ball((0.1, -0.2, 2.4), (0.75, 0.75, 0.5), mat("#1c2208", "#5a5a14", scale=2, rough=0.15, coat=1, bump=.5, bscale=5))
    for x, L in ((-0.5, 2.0), (0.35, 1.5), (0.8, 2.15)):
        tube([(x, -1.3, 2.3), (x * 1.1, -1.78, 1.9), (x * 1.1, -1.6, 2.0 - L * .7), (x * 1.1, -1.5, 2.1 - L)], lambda t: 0.17 + 0.1 * t, goo)
    ball((0.4, -1.9, 0.06), (1.9, 1.0, 0.14), goo, lump=0.1, freq=1)
    fly = mat("#0c0c10", rough=0.25, coat=1); wing = mat("#dfe8f0", rough=0.1, alpha=0.35)
    for x, y, z in ((1.6, -1.2, 4.2), (-1.5, -.6, 4.7), (0.3, -1, 5.3), (2.1, -2.2, .25), (-0.7, -2.4, .3)):
        ball((x, y, z), (.1, .19, .1), fly, sub=3); ball((x, y - .2, z + .02), .09, fly, sub=3)
        for q in (-1, 1): ball((x + q * .16, y + .08, z + .09), (.16, .09, .012), wing, sub=2, rot=(0, -q * 25, q * 30))
        for q in (-1, 1): tube([(x, y, z), (x + q * .16, y - .05, z - .06), (x + q * .2, y - .05, z - .18)], .012, fly, sides=5, n=2)
    steam((0, 0.3, 2.4), 5, 1.1, 0.12, 3, "#b8d060")
    camera((0.2, -12, 5.0), (-0.15, 0, 2.55), 56, 2.6, (0, -1.4, 2.3))

def stronito():
    sky(40, -50, 0.1); chiana(); floor(soil()); grass(-14, 14, 2, 12, 24000, 0.6)
    person((0, 0, 0), 1.08, 8, thin=0.5, hips=3.1, chest=5.0, shirt="#e6dcc4", pants="#4f5f7a", style="calvo", mood="triste", hair="#5a4632",
           arms=[((-0.95, 0.1, 4.2), (-0.62, -0.3, 3.3)), ((0.95, 0.1, 4.2), (0.62, -0.3, 3.3))])
    lathe([(0.86, 3.75), (0.9, 3.3), (0.72, 2.6)], paint("#4f5f7a"), lump=0.06, freq=2, scale=(1, 0.85, 1)); lathe([(0.9, 3.55), (0.93, 3.65), (0.9, 3.75)], mat("#4a2a14", rough=0.4))
    for q in (-1, 1): tube([(q * .5, -.6, 3.7), (q * .42, -.42, 4.8), (q * .36, 0, 5.85)], 0.055, mat("#7a2a20"))
    b = mat("#5a4632", "#8a7458", scale=2, stretch=(4, 4, .5), rough=.9, bump=1, bscale=6)
    tube([(3, 1.5, 0), (3.1, 1.5, 2.4), (2.7, 1.5, 4.6)], lambda t: 0.2 * (1 - t) + .03, b)
    for z, dx, dz in ((1.8, 1.3, 1.3), (2.6, -1.2, 1.2), (3.4, .9, 1.2)): tube([(3.05, 1.5, z), (3.05 + dx * .6, 1.4, z + dz * .5), (3 + dx, 1.4, z + dz)], lambda t: 0.09 * (1 - t) + .015, b)
    camera((0.7, -15, 4.2), (0.5, 0, 3.7), 54, 4, (0, -.5, 4))

def cat(at, turn, c, c2, pose="seduto", angry=False, s=1.0):
    """Gatto modellato; muso verso -Y."""
    M = Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(turn), 4, "Z") @ Matrix.Scale(s, 4)
    before = set(bpy.data.objects)
    f = mat(c, c2, scale=1.7, stretch=(.6, 1, 3), rough=.95, bump=1.0, bscale=26, sheen=.6, contrast=.2)
    P = []
    B = lambda p, r, **k: P.append(ball(p, r, None, sub=4, **k))
    if pose == "seduto":
        B((0, .55, .95), (.78, .95, 1.0)); B((0, .1, 1.75), (.62, .62, 1.0)); H = Vector((0, -.25, 3.0))
        for q in (-1, 1):
            P += limb([(q * .32, -.2, 1.8), (q * .33, -.42, .9), (q * .33, -.5, .15)], .24, .17, None); B((q * .33, -.62, .13), (.2, .28, .14)); B((q * .62, .35, .5), (.38, .7, .5)); B((q * .62, -.25, .14), (.2, .35, .14))
        tail = [(0, 1.3, .3), (1.0, 1.5, .5), (1.4, .9, 1.4), (1.2, .5, 2.4), (1.5, .3, 3.0)]
    else:
        B((0, .9, 1.9), (.62, 1.3, .68)); B((0, 1.7, 2.2), (.6, .7, .7)); B((0, -.1, 2.0), (.55, .7, .7)); H = Vector((0, -1.0, 2.7))
        for q in (-1, 1):
            P += limb([(q * .35, -.3, 1.8), (q * .5, -1.2, 1.9), (q * .55, -1.8, 2.5)], .23, .17, None); B((q * .55, -1.85, 2.6), .22)
            P += limb([(q * .38, 1.7, 1.8), (q * .45, 1.3, .9), (q * .45, 1.6, .15)], .3, .17, None); B((q * .45, 1.45, .13), (.2, .3, .14))
        tail = [(0, 2.2, 2.4), (.2, 2.9, 3.2), (.1, 2.7, 4.2), (.4, 3.0, 5.0)]
    B(H, (.72, .66, .62)); B(H + Vector((0, -.55, -.16)), (.3, .22, .2))
    for q in (-1, 1): B(H + Vector((q * .36, -.42, -.18)), (.24, .22, .2))
    for q in (-1, 1): P.append(lathe([(.3, 0), (.2, .3), (.01, .62)], None, H + Vector((q * .42, .02, .42)), (8, q * 18, 0), segs=16, scale=(1, .5, 1)))
    P.append(tube(tail, lambda t: .2 + (.12 if angry else 0) * math.sin(math.pi * t) - .06 * t, None))
    remesh(P, f, .055, 3)
    for q in (-1, 1): lathe([(.17, 0), (.1, .2), (.01, .4)], mat("#d98a80", rough=.8), H + Vector((q * .42, -.09, .46)), (12, q * 18, 0), segs=12, scale=(1, .4, 1))
    dk = mat("#120c08", rough=.1, coat=1)
    if angry:
        for q in (-1, 1):
            ball(H + Vector((q * .3, -.52, .1)), (.17, .1, .14), mat("#d9c02a", "#8aa52a", rough=.05, coat=1), sub=3); ball(H + Vector((q * .3, -.6, .1)), (.045, .04, .12), dk, sub=3)
            tube([H + Vector((q * .08, -.66, .16)), H + Vector((q * .5, -.5, .4))], .06, f, n=1)
        ball(H + Vector((0, -.62, -.36)), (.2, .14, .19), mat("#4a100c", rough=.3), sub=3)
        for q in (-1, 1): lathe([(.04, 0), (.01, -.16)], mat("#fff8ea", rough=.2), H + Vector((q * .11, -.76, -.24)), segs=8, smooth_n=0)
    else:
        for q in (-1, 1): tube([H + Vector((q * .16, -.6, .08)), H + Vector((q * .3, -.62, .16)), H + Vector((q * .45, -.5, .06))], .03, dk)
        tube([H + Vector((-.16, -.72, -.3)), H + Vector((0, -.79, -.24)), H + Vector((.16, -.72, -.3))], .02, dk)
    ball(H + Vector((0, -.77, -.05)), (.09, .06, .06), mat("#c26a62", rough=.3), sub=3)
    for q in (-1, 1):
        for a in (-1, 0, 1): tube([H + Vector((q * .3, -.66, -.18 + a * .05)), H + Vector((q * 1.05, -.75, -.14 + a * .2))], .01, mat("#f4f0e8"), sides=5, n=1)
    furs(f, before)
    bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - before: o.matrix_world = M @ o.matrix_world

def furs(f, before):
    """Pelo corto: ciuffetti piantati sulla superficie già fusa."""
    for o in [o for o in set(bpy.data.objects) - before if o.modifiers and o.modifiers[0].type == "REMESH"]:
        bpy.context.view_layer.update()
        me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        g = np.random.default_rng(2)
        ps = [(v.co.copy(), v.normal.copy()) for v in me.vertices]
        idx = g.integers(0, len(ps), 26000)
        v, q = [], []
        for i in idx:
            p, n = ps[i]
            p = p + Vector(g.normal(size=3) * .02)
            d = (n * .5 + Vector((0, .35, -.6)) + Vector(g.normal(size=3) * .22)).normalized() * g.uniform(.08, .17)
            s = d.cross(n).normalized() * .009
            k = len(v); v += [p - s, p + s, p + d]; q.append((k, k + 1, k + 2))
        link(mesh(v, q), f, smooth=False)

def appoioso():
    studio(1300); floor(cotto()); back(plaster(), 6)
    j = mat("#22344f", "#3c587d", scale=8, rough=.95, bump=.7, bscale=40)
    for x, dx in ((.9, .1), (3.0, .35)):
        tube([(x + dx, 0, 9), (x + dx * .5, -.1, 4.8), (x, 0, 1.0), (x, .05, .5)], lambda t: .95 - .25 * t, j, n=12)
        remesh([ball((x, -.1, .4), (.62, .75, .42), None, sub=4), ball((x, -1.0, .32), (.6, .9, .32), None, sub=4)], mat("#3a2012", "#6b4022", scale=2, rough=.35, coat=.4, bump=.3), .06, 4)
    cat((-1.0, -.7, 0), 42, "#a8521a", "#eaa050", s=1.45)
    camera((-.2, -14.5, 4.2), (.55, 0, 3.2), 56, 3, (-.8, -1.2, 3.2))

def pulezze():
    studio(1200, fill=.45); table(wall=mat("#54636b", "#7b8a8c", scale=.4, rough=.95, bump=.4))
    ra = mat("#f6ece2", "#8a2468", scale=.05, kind="grad", rough=.35, coat=.3, contrast=.2, bump=.15, bscale=6)
    lv = leafm("#1c4a18", "#4f8a30")
    lf = leaf(lv, 2.6, .75, .22, wavy=.09, fold=.2); lf.location = (0, 0, -50)
    for x, y, r, a in ((-1.9, -.6, 1.0, -14), (.2, -1.1, 1.15, 4), (2.2, -.4, .95, 16)):
        lathe([(.02, -1.9), (.06, -1.3), (.3, -.85), (.95, -.2), (1.0, .3), (.55, .75), (.25, .85), (.0, .85)], ra, (x, y, r * 1.0), (-72, 0, a), scale=(r,) * 3, lump=.05)
        for k in range(8):
            b = R.uniform(-38, 38) + 90 - a * .7
            ex = Vector((math.cos(math.radians(b)), math.sin(math.radians(b)) * .8, .35)); p = Vector((x, y + .8, r))
            q = p + ex * R.uniform(1.0, 1.8)
            tube([p, p.lerp(q, .5) + Vector((0, 0, .15)), q], .085, mat("#a9bf6a", "#dbe6a8", scale=2, rough=.4))
            copy(lf, q - ex * .25, (R.uniform(-40, 40), -R.uniform(15, 50), b), R.uniform(.7, 1.15))
    bud, yel = mat("#3f6a22", "#86a83a", scale=6, rough=.6, bump=1, bscale=20), mat("#f0c81e", "#ffe050", scale=5, rough=.5, sss=.2)
    for x, y, h, dx in ((-2.3, .6, 3.2, -.4), (-1.0, .9, 3.9, -.2), (.3, .7, 4.3, .1), (1.4, .9, 3.7, .3), (2.5, .6, 3.1, .5)):  # le cime
        top = Vector((x + dx, y + .5, h)); tube([(x, y, .9), (x + dx * .3, y + .3, h * .6), top], .1, mat("#a9bf6a", "#dbe6a8", scale=2, rough=.4))
        for i in range(70):
            v = Vector((R.gauss(0, 1), R.gauss(0, 1), abs(R.gauss(0, 1)))).normalized(); ball(top + Vector((v.x * .5, v.y * .5, v.z * .38)) * R.uniform(.7, 1), R.uniform(.06, .11), yel if R.random() < .22 else bud, sub=2)
        for a in (20, 140, 260): copy(lf, (x + dx * .4, y + .35, h * .72), (0, -48, a + x * 40), .62)
    camera((0, -12.5, 6.6), (.1, .3, 2.0), 50, 3, (0, -.5, 2))

def guazza():
    sky(16, 25, .13, 1.5); chiana(near=14, field="#8a9a4a"); floor(soil())
    g = mat("#1f4a12", "#7fae35", scale=.6, rough=.35, sss=.2, coat=.3)
    grass(-7, 7, -1, 12, 16000, 1.6, g, w=.03)
    d = mat("#ffffff", rough=0, glass=1, ior=1.33, coat=.6)
    r = np.random.default_rng(4)
    for i in range(46):
        x, y = r.uniform(-3.4, 3.4), r.uniform(-5.2, -2); h = r.uniform(2.2, 5); bx = r.uniform(-1.6, 1.6)
        pts = [Vector((x, y, 0)), Vector((x + bx * .2, y, h * .55)), Vector((x + bx * .6, y, h * .92)), Vector((x + bx, y - .1, h * .95))]
        c = catmull(pts, 12)
        tube(pts, lambda t: .11 * (1 - t) ** .6 + .006, g, sides=6, flat=.22, n=10)
        for k in range(r.integers(2, 6)):
            p = c[r.integers(12, len(c))]; s = r.uniform(.05, .17)
            clear(ball(p + Vector((0, -.05, -s * .5)), (s, s, s * 1.15), d, sub=4))
        if i % 3 == 0: clear(ball(c[-1] + Vector((0, 0, -.2)), (.16, .16, .23), d, sub=4))
    area((-3, -11, 7), (0, -3, 2), 700, 4, "#ffe9c0"); camera((0, -11.5, 2.9), (0, 0, 2.8), 50, 1.6, (0, -3.6, 3))

def druscione():
    studio(1500, side=1); floor(cotto()); back(plaster("#b98a4a", "#dcb878"), 6)
    person((-1.2, 0, 0), .95, 12, lean=(-.85, 0), chest=4.75, shirt="#4f7a45", pants="#4a4038", mood="dolore", style="ciuffo", tilt=(0, -28, 25),
           legs=[((-.6, -.2, 1.5), (-.9, 0, .2)), ((.7, -.5, 1.7), (1.5, -.3, .5))], arms=[((-2.0, -.4, 4.4), (-2.6, -.8, 5.3)), ((.4, -.7, 3.9), (1.1, -1.1, 4.5))], fists=(False, False))
    sl = paint("#6b2f5a"); limb([(5.8, -.6, 7.6), (3.4, -.7, 6.9), (1.75, -.8, 6.35)], .72, .5, sl)
    hand((1.65, -.8, 6.35), (-1, 0, .1), s=3.0, fist=False)
    st = mat("#fff2c0", emit=1.5)
    for a in range(-60, 70, 22):
        c, s = math.cos(math.radians(a + 90)), math.sin(math.radians(a + 90)); tube([(-.2 + c * 1.6, -1, 6.7 + s * 1.4), (-.2 + c * 2.3, -1, 6.7 + s * 2.1)], lambda t: .09 * (1 - t) + .01, st, n=1)
    camera((.3, -15.5, 5), (.4, 0, 4.4), 55, 4, (-.6, -1, 5.4))

def pillotta():
    studio(1200); table(wall=plaster())
    lathe([(0, .05), (2.6, .05), (3.8, .4), (3.95, .5), (2.7, .25), (0, .2)], china("#dfe6e2"), scale=(1.05, .8, 1))
    sk = mat("#7a3208", "#e0a04a", scale=.8, rough=.28, bump=.6, bscale=12, coat=.55, sss=.12, contrast=.55)
    P = [ball((0, 0, 1.45), (2.2, 1.45, 1.2), None), ball((-1.1, -.1, 1.75), (1.2, 1.15, .95), None)]
    for q in (-1, 1):
        P += [ball((1.35, q * 1.05, 1.35), (1.05, .6, .75), None)] + limb([(1.9, q * 1.05, 1.5), (2.7, q * .75, 1.95), (3.1, q * .6, 2.1)], .4, .17, None) + [ball((3.2, q * .6, 2.15), .23, None)]
        P += limb([(-1.3, q * 1.25, 1.6), (-.4, q * 1.65, 1.2), (-1.2, q * 1.75, .95)], .33, .16, None)
    for o in P: o.location.z -= .38
    remesh(P, sk, .05, 5)
    gr, tw = leafm("#23401c", "#5f7a45"), mat("#5a4028", rough=.9)
    def sprig(p, d, L):
        p, d = Vector(p), Vector(d).normalized(); tube([p, p + d * L], .035, tw, n=1)
        for i in range(34):
            t = .15 + .85 * i / 34; a = i * 2.4; sd = Vector((math.cos(a), math.sin(a), .5)); tube([p + d * L * t, p + d * L * t + sd * .32], lambda k: .032 * (1 - k * .6), gr, sides=5, n=1, flat=.5)
    for x, y, a in ((-1.6, -.5, -.3), (-.6, -.6, 0), (.3, -.4, .15), (-.3, .3, 0)): sprig((x, y, 2.1), (a, -.15, 1), 1.3)
    hand((1.1, -.8, 4.5), (-.35, 0, -1), s=2.9); limb([(1.35, -.8, 4.9), (2.6, -.6, 6.4), (4.4, -.4, 8)], .5, .75, mat("#e9e2d2", "#fbf7ec", scale=3, rough=.9, bump=.4)); sprig((.6, -.85, 3.6), (-.2, 0, -1), 1.2)
    for x, y in ((-2.9, -2.9), (-2.1, -3.3), (2.8, -3)): ball((x, y, .3), (.36, .3, .32), garlic(), lump=.05)
    sprig((.2, -3.5, .12), (1, .2, 0), 1.7)
    camera((0, -12.5, 6.8), (.1, 0, 2.35), 52, 3, (0, -1, 2))

def trainoni():
    studio(1300); floor(cotto()); back(plaster("#8fb0c0", "#b5ccd4"), 5)
    w = wood(); box((3.6, 1.6, 5), w, (-2.4, 3.9, 2.5))
    for i, z in enumerate((.9, 2.3, 3.7)):
        out = (.2, 1.5, .8)[i]; box((3.2, 1.6, 1.1), wood("#8a5a30", "#c89a62"), (-2.4, 3.2 - out, z + .1), (0, (0, 5, -4)[i], 0)); ball((-2.4, 2.3 - out, z + .1), .12, steel(), sub=3)
    def cloth(at, c, s, rot, seed): sheet(lambda u, v: ((u - .5) * 2.6, (v - .5) * 1.9, .25 + .42 * abs(noise.noise(Vector((u * 3.2, v * 2.6, seed)))) + .2 * noise.noise(Vector((u * 7, v * 6, seed))) + .15), mat(c, rough=.95, bump=.5, bscale=30, sheen=.3), 50, 40, .05, loc=at, rot=rot, scale=s)
    cloth((-2.3, 1.2, 3.6), "#a83a4a", .8, (-58, 0, 5), 1); cloth((2.2, -1.2, 0), "#3a6a9a", 1.0, (0, 0, 30), 2); cloth((-2.1, -2.6, 0), "#d9a83a", .95, (0, 0, -20), 3); cloth((1.3, 2.2, 0), "#e8e0d0", 1.1, (0, 0, 60), 4)
    ball((.4, -.3, .95), .95, mat("#c8281e", "#f4efe2", scale=.75, kind="wave", contrast=.06, rough=.25, coat=.5, stretch=(1, .1, .1)), rot=(20, 30, 0))
    for (x, y, a, b) in ((3.0, .9, 40, 0), (-.5, -3.6, -70, 80)):
        before = set(bpy.data.objects); so = mat("#4a2a16", "#7a4a28", scale=2, rough=.4, coat=.3, bump=.4)
        remesh([ball((0, 0, .42), (.42, .5, .42), None, sub=4), ball((0, -.8, .3), (.45, .75, .3), None, sub=4), lathe([(.4, .4), (.42, 1.3), (.3, 1.32), (.28, .6)], None)], so, .05, 3); box((.95, 2.0, .14), mat("#1a120c"), (0, -.5, .05), bevel=.06)
        bpy.context.view_layer.update(); M = Matrix.Translation((x, y, .45 if b else 0)) @ Euler((0, math.radians(b), math.radians(a))).to_matrix().to_4x4()
        for o in set(bpy.data.objects) - before: o.matrix_world = M @ o.matrix_world
    for x, y, c, a in ((1.4, -3.6, "#2f7a45", 20), (2.3, -3.2, "#d9a020", 50), (.6, -2.6, "#2a5a9a", 5), (3.3, -2.9, "#c03a28", 33), (-3, .1, "#c03a28", 12)): box((.7, .7, .7), paint(c), (x, y, .35), (0, 0, a), .06)
    tube([(-.6, 1.0, .1), (.6, 1.9, .1)], .09, paint("#d9a020"))
    camera((.3, -13.5, 8.6), (.1, 0, 1.7), 50, 5)

def merolla():
    studio(1100); table(wall=plaster("#7a5a3a", "#a8845a"))
    prof = [(-2.6, 0), (-2.95, .8), (-2.75, 2.3), (-1.6, 3.35), (0, 3.7), (1.6, 3.35), (2.75, 2.3), (2.95, .8), (2.6, 0)]
    P = [Vector((p.x, 0, p.z)) for p in catmull([(a, 0, b) for a, b in prof], 8)]
    P = [Vector((-2.6 * k / 8, 0, 0)) for k in range(8)] + P + [Vector((2.6 * (1 - k / 8), 0, 0)) for k in range(1, 9)]
    def loaf(u, v):
        p = P[min(len(P) - 1, int(u * (len(P) - 1)))]; k = math.sqrt(max(0, 1 - (v * .98) ** 2.6)); n = noise.fractal(Vector((p.x, v * 4, p.z)), 1, 2, 4) * .09
        return ((p.x) * k * (1 + n), v * 4.2, max(0, .05 + (p.z - .05) * (.15 + .85 * k) * (1 + n)))
    sheet(loaf, crust(), len(P) - 1, 70)
    def cut(u, v):
        p = P[min(len(P) - 1, int(u * (len(P) - 1)))]; c = Vector((0, 0, 1.6)); q = c.lerp(p, v * .97); h = noise.voronoi(q * 1.9)[0][0]; e = min(1, (1 - v) * 9)
        return (q.x, -.02 + (.42 * max(0, .32 - h) * 2 + .09 * noise.fractal(q * 3.4, 1, 2, 4)) * e, max(.03, q.z))
    sheet(cut, crumb(), len(P) - 1, 90)
    tube([(p.x * .985, 0, max(.06, p.z * .985)) for p in P[::3]], .085, crust())
    cr = crumb()
    ball((-.5, -2.0, .55), (.95, .75, .55), cr, lump=.32, freq=1.8); ball((1.6, -2.5, .4), (.65, .55, .4), cr, lump=.25, freq=2.2); ball((.6, -3.4, .25), (.35, .3, .25), cr, lump=.14, freq=3)
    for i in range(130): r = R.uniform(.02, .09); ball((R.gauss(.2, 1.7), R.uniform(-4, -.4), r), r, R.choice([cr, cr, crust()]), lump=r * .5, freq=8, sub=2)
    camera((.5, -13, 5.2), (0, 0, 1.6), 58, 2.6, (0, -.6, 1.6))

A = {2: stronito, 3: appoioso, 4: pulezze, 5: guazza, 6: druscione, 7: pillotta, 8: trainoni, 9: merolla, 1: ovo, 11: pici, 23: aglione, 24: bragia, 33: gadollo}
