from lib import *
from scenes_a import cat, furs

def pentola(at, body, r=2.6, h=2.9, fill=None, lvl=.85):
    x, y, z = at
    lathe([(0, 0), (r * .92, .02), (r, .25), (r, h), (r * 1.05, h + .05), (r * .97, h + .06), (r * .95, h * .9), (r * .93, .3), (0, .25)], body, at, smooth_n=5)
    for q in (-1, 1): tube([(x + q * r * .98, y - .55, z + h * .75), (x + q * (r + .65), y - .5, z + h * .8), (x + q * (r + .65), y + .5, z + h * .8), (x + q * r * .98, y + .55, z + h * .75)], .14, body)
    if fill: ball((x, y, z + h * lvl), (r * .95, r * .95, .12), fill, lump=.07, freq=1.2)

def ramaiolo():
    studio(1100); table(wall=plaster("#8a9a78", "#b2be9a"))
    cu = mat("#8a3a1c", "#e08a5a", scale=1.5, rough=.25, metal=1, bump=.12, bscale=9)
    so = mat("#a8481a", "#e0923a", scale=1.4, rough=.15, coat=.8, bump=.4, bscale=4)
    pentola((0, .4, 0), cu, 2.7, 2.6, so)
    for i in range(26):
        a, r = R.uniform(0, 6.28), 2.2 * math.sqrt(R.random()); ball((r * math.cos(a), .4 + r * math.sin(a), 2.32), R.uniform(.14, .26), R.choice([mat("#d9a86a", "#efcf9a", rough=.5), mat("#e0641a", rough=.35), mat("#4a7a2a", rough=.5)]), lump=.04, freq=3, sub=3)
    st = steel(); lathe([(0, -.85), (.6, -.72), (1.0, -.3), (1.1, .1), (1.06, .1), (.95, -.28), (.55, -.65), (0, -.77)], st, (-.1, -.5, 4.3)); ball((-.1, -.5, 4.28), (1.0, 1.0, .1), so, lump=.05)
    for a, b in ((.3, .2), (-.4, -.2), (.1, -.5)): ball((-.1 + a, -.5 + b, 4.36), .17, mat("#d9a86a", "#efcf9a", rough=.5), sub=3)
    tube([(.95, -.5, 4.35), (1.35, -.4, 5.2), (2.2, -.1, 7.6), (2.35, 0, 8.1), (2.75, 0, 8.2), (2.8, 0, 7.8)], .12, st, flat=.6)
    tube([(-.8, -1.2, 4.0), (-.82, -1.25, 3.4)], lambda t: .07 + .05 * t, so); ball((-.82, -1.25, 3.3), (.13, .13, .2), so, sub=3)
    steam((-.3, .8, 2.7), 6.5, 1.9, .07, 2); camera((.2, -12.8, 6.6), (.15, 0, 3.45), 50, 3, (0, -1, 3.8))

def spertume():
    world("#2c4468", .75); area((-8, 12, 13), (0, 0, 2), 15000, 2, "#b8d0ff"); area((6, -10, 7), (0, 0, 2), 1500, 4, "#7f9ad0")
    back(mat("#16284a", "#3a5688", scale=.2, rough=1, emit=.25), 34); ball((2.6, 30, 15.5), 1.7, mat("#fff4d0", "#e0d2a0", scale=.9, emit=2.2), sub=4)
    floor(soil()); grass(-9, 9, -4, 16, 26000, 1.1, mat("#16280f", "#3a5a22", scale=.8, rough=.7))
    bk = mat("#1c140e", "#4a3a2a", scale=1.5, stretch=(3, 3, .5), rough=1, bump=2, bscale=4)
    def tree(x, y, s, seed):
        r = random.Random(seed)
        def br(p, d, L, w, k):
            q = p + d * L; m = p.lerp(q, .5) + Vector((r.uniform(-.2, .2), 0, r.uniform(-.1, .1))) * L
            tube([p, m, q], lambda t: w * (1 - .4 * t), bk, sides=9, n=4)
            if k:
                for _ in range(3): br(q, (d + Vector((r.uniform(-.95, .95), r.uniform(-.5, .5), r.uniform(-.25, .6)))).normalized(), L * r.uniform(.55, .8), w * .55, k - 1)
        br(Vector((x, y, -.2)), Vector((r.uniform(-.12, .12), 0, 1)), 3.0 * s, .42 * s, 4)
    tree(-2.6, 2.5, 1.1, 5); tree(3.6, 6, 1.0, 8); tree(-6.5, 9, 1.2, 9); tree(.5, 12, 1.1, 12); tree(7.5, 13, 1.3, 3)
    w = wood("#4a3522", "#8a6a48"); box((.32, .3, 4), w, (1.3, -.6, 1.9), (0, 5, 0)); prism([(-1.3, -.38), (1.0, -.38), (1.55, 0), (1.0, .38), (-1.3, .38)], .16, w, loc=(1.35, -.85, 3.3), rot=(0, 9, 0))
    for i in range(3): tube([(.55 + i * .55, -.96, 3.45 - i * .08), (.75 + i * .55, -.96, 3.25 - i * .08)], .03, mat("#120c08"), n=1)
    lf = leaf(mat("#12260f", "#2f5222", scale=2, rough=.6), .5, .16)
    for k in range(9):
        x = -4 + k; pts = [(x, -3.2, 0), (x + .8, -3.4, 1.5 + (k % 3) * .4), (x + 2, -3.2, 1.3), (x + 3, -3.3, .1)]; c = catmull(pts, 12); tube(pts, .055, mat("#3a1c1c", rough=.7), n=8)
        for i, p in enumerate(c[::2]): copy(lf, p, (R.uniform(-30, 30), R.uniform(-60, 10), R.uniform(0, 360)), R.uniform(.7, 1.2)); tube([p, p + Vector((R.uniform(-.1, .1), -.05, .16))], lambda t: .025 * (1 - t) + .002, mat("#5a3a30"), sides=5, n=1)
    e, pu = mat("#ffd23a", emit=5), mat("#050505")
    for x, y, z, s in ((-2.3, -1.0, 1.05, 1), (-.4, 1.4, 1.5, .8), (2.9, -.3, .95, .9)):
        for q in (-1, 1): ball((x + q * .2 * s, y, z), (.14 * s, .08, .15 * s), e, sub=3); ball((x + q * .2 * s, y - .08, z), (.035 * s, .03, .12 * s), pu, sub=3)
    camera((0, -14, 3.4), (0, 0, 3.9), 46, 4, (0, -1, 2.5))

def boticone():
    studio(1300); floor(cotto()); back(plaster("#8a7a5a", "#b5a37c"), 5)
    person((0, 0, 0), 1.12, 0, shirt="#5a5240", pants="#38332c", vest="#3a2f26", belly=.3, mood="rabbia", style="calvo", hair="#9a948a", moustache=True, cap="#4a4a3a", hs=1.15,
           arms=[((-1.7, -.2, 3.9), (-.35, -1.15, 4.05)), ((1.7, -.2, 3.7), (.4, -1.3, 3.75))])
    d = mat("#1a1a1e", "#3a3a42", scale=2, rough=1, bump=1)
    for i in range(34): ball((R.gauss(0, 1.35), 1.3 + R.gauss(0, .3), 8.9 + R.gauss(0, .35)), R.uniform(.4, .8), d, lump=.2, freq=1.6, sub=3)
    z = mat("#ffd23a", emit=3)
    for x, s in ((-2.1, 1), (2.0, -1)): prism([(0, 0), (.5 * s, 0), (.15 * s, -.7), (.5 * s, -.7), (-.35 * s, -1.9), (-.05 * s, -.95), (-.35 * s, -.95)][::s], .12, z, loc=(x, .9, 8.3))
    camera((0, -15.5, 5.2), (0, 0, 4.95), 55, 4, (0, -1, 5))

def mota():
    sky(30, -55, .085, 3); chiana(field="#6a7a3a")
    m = mud()
    def g(u, v):
        x, y = (u - .5) * 26, v * 20 - 9; h = .55 * noise.fractal(Vector((x * .45, y * .45, 3)), 1, 2, 5)
        for bx, by in ((-1.35, -.3), (1.5, .2)): d = math.hypot(x - bx, y - by); h += .75 * math.exp(-(d - 1.25) ** 2 * 3) - .5 * math.exp(-d * d * 1.3)
        return (x, y, h)
    sheet(g, m, 200, 160); sheet(lambda u, v: ((u - .5) * 26, v * 20 - 9, -.17), mat("#4a3420", rough=.03, coat=1), 2, 2)
    gr = mat("#1c4a28", "#2f6b3a", scale=2, rough=.22, coat=.7, bump=.1)
    for x, y, a, t in ((-1.35, -.3, 12, -9), (1.5, .2, -18, 8)):
        before = set(bpy.data.objects)
        lathe([(.78, -.4), (.8, .6), (.78, 1.6), (.86, 3.2), (.98, 4.6), (1.03, 4.62), (.95, 4.55), (.8, 3.0), (.7, 1.0)], gr, scale=(1, 1.05, 1)); ball((0, -.75, -.05), (.75, 1.25, .62), gr); lathe([(1.0, 4.35), (1.05, 4.45), (1.0, 4.58)], mat("#c9a83a", rough=.4)); lathe([(.83, 2.5), (.87, 2.56), (.84, 2.62)], gr)
        for i in range(60): an = R.uniform(0, 6.28); zz = R.uniform(0, 1) ** 2 * 3.6 + .3; ball((math.cos(an) * .84, math.sin(an) * .88, zz), (R.uniform(.05, .24), .07, R.uniform(.05, .2)), m, rot=(0, 0, math.degrees(an) + 90), sub=2)
        bpy.context.view_layer.update(); M = Matrix.Translation((x, y, .1)) @ Euler((0, math.radians(t), math.radians(a))).to_matrix().to_4x4()
        for o in set(bpy.data.objects) - before: o.matrix_world = M @ o.matrix_world
    for i in range(26): ball((R.gauss(0, 2.4), R.gauss(-.5, .8), R.uniform(.9, 3.6)), R.uniform(.04, .16), m, lump=.04, freq=6, sub=3)
    camera((0, -13, 5.2), (0, 0, 2.0), 50, 4, (0, -1, 2))

def squincio():
    sky(48, -25, .13); floor(mat("#5a5c60", "#63656a", scale=3, rough=.95, bump=.8, bscale=12)); wm = mat("#e6e6e0", "#b8b8b4", scale=2, rough=.8)
    for i in range(-3, 4): box((.22, 11, .02), wm, (i * 3.7 + .4, 0, .01), bevel=0)
    st = plaster("#c08a52", "#e0b47a"); box((40, 1, 9), st, (0, 9, 4.5)); box((2.6, .3, 6.4), wood("#4a2a18", "#7a4a2c", along=2), (3.4, 8.45, 3.2)); box((2.0, .3, 2.0), paint("#3f6a4a"), (-3.4, 8.45, 3.6))
    before = set(bpy.data.objects); c = mat("#2f7a78", "#4aa09c", scale=.6, rough=.22, coat=1); k = mat("#0f0f11", rough=.7); gl = mat("#5a7a88", rough=.04, coat=1)
    prism([(-3.85, .55), (-3.98, 1.25), (-3.8, 1.85), (-3.2, 3.25), (-2.9, 3.42), (-1.55, 3.42), (-1.45, 3.2), (-1.42, .55)], 2.5, c, bevel=.16, rot=(0, 0, 90))
    box((2.05, .08, 1.12), gl, (0, -3.55, 2.58), (-23, 0, 0), .06); tube([(-.5, -3.72, 2.12), (.1, -3.52, 2.75)], .025, k, n=1); wh = mat("#e8e4d8", rough=.3, coat=.5); box((2.52, 2.4, .08), wh, (0, -2.66, 1.32), bevel=.03)
    for q in (-1, 1):
        prism([(-3.15, 2.0), (-2.75, 3.05), (-1.8, 3.05), (-1.75, 2.0)], .06, gl, bevel=.02, rot=(0, 0, 90), loc=(q * 1.24, 0, 0)); tube([(q * 1.26, -3.25, 1.95), (q * 1.26, -3.2, .75), (q * 1.26, -1.7, .75), (q * 1.26, -1.68, 1.95)], .02, k, n=1); box((.06, .3, .07), steel(), (q * 1.28, -1.95, 1.75))
        ball((q * .82, -3.92, 1.15), (.25, .1, .25), mat("#fff6d8", rough=.05, emit=.6, coat=1)); ball((q * .82, -3.89, 1.15), (.31, .08, .31), steel()); tube([(q * 1.2, -3.35, 2.3), (q * 1.7, -3.45, 2.45)], .04, k, n=1); box((.32, .08, .42), k, (q * 1.75, -3.45, 2.6), bevel=.04)
    box((.8, .06, .3), k, (0, -3.93, 1.1)); box((2.6, .16, .2), wh, (0, -3.92, .62)); wood_ = wood("#6b4526", "#b0804a"); box((2.9, 3.6, .15), wood_, (0, .55, 1.15))
    for q in (-1, 1): box((.1, 3.6, .75), c, (q * 1.45, .55, 1.55), bevel=.03)
    for y in (-1.25, 2.35): box((2.9, .1, .75), c, (0, y, 1.55), bevel=.03)
    def wheel(x, y): lathe([(.0, -.17), (.3, -.18), (.52, -.17), (.58, 0), (.52, .17), (.3, .18), (0, .17)], k, (x, y, .58), (0, 90, 0)); lathe([(0, -.2), (.28, -.19), (.28, .19), (0, .2)], steel(), (x, y, .58), (0, 90, 0))
    wheel(0, -3.1); wheel(-1.35, 1.2); wheel(1.35, 1.2)
    for i in range(20): ball((R.uniform(-1, 1), R.uniform(-.9, 2), 1.65 + R.uniform(0, .7)), .42, mat("#c87a1a", "#e8a83a", scale=2, rough=.55, bump=.4, bscale=14), shape=lambda v: (v.x * (1 + .07 * math.cos(9 * math.atan2(v.y, v.x))), v.y * (1 + .07 * math.cos(9 * math.atan2(v.y, v.x))), v.z * .78), rot=(R.uniform(-40, 40), R.uniform(-40, 40), 0)) if i % 2 else ball((R.uniform(-1, 1), R.uniform(-.9, 2), 1.7 + R.uniform(0, .7)), .36, mat("#b82a18", rough=.25, coat=.5))
    bpy.context.view_layer.update(); M = Matrix.Translation((.2, .2, 0)) @ Matrix.Rotation(math.radians(-42), 4, "Z") @ Matrix.Scale(1.08, 4)
    for o in set(bpy.data.objects) - before: o.matrix_world = M @ o.matrix_world
    camera((0, -14.5, 8.6), (.15, .3, 1.75), 54, 6)

def fumetti(ps):
    w = mat("#fbf8f0", rough=.6); k = mat("#3a2a20")
    for x, y, z, a, b, n in ps:
        ball((x, y, z), (a, .12, b), w)
        for i in range(n): zz = z + b * .45 - i * b * .9 / max(1, n - 1); L = a * (.62 if i % 2 else .72); tube([(x - L, y - .14, zz)] + [(x - L + L * 2 * j / 14, y - .16, zz + .06 * math.sin(j * 2.2 + i)) for j in range(1, 14)] + [(x + L, y - .14, zz)], .035, k, n=3)

def allopiato():
    studio(1400); floor(cotto()); back(plaster("#7a9a8a", "#a5beb0"), 5)
    person((-2.0, 0, 0), .92, 38, shirt="#a8406a", skirt="#5a2f4a", apron="#e9e0cc", mood="canto", style="crocchia", hair="#8f8a86", arms=[((-1.5, -.3, 4.1), (-1.0, -1.3, 4.6)), ((1.4, -.6, 4.4), (1.7, -1.6, 5.2))], fists=(True, False))
    person((1.9, .2, 0), .98, -22, lean=(.35, .1), shirt="#4a6a8f", pants="#3a3a40", mood="stordito", style="corti", tilt=(10, 16, 0), arms=[((-1.0, 0, 3.8), (-1.0, -.2, 2.7)), ((1.35, 0, 3.8), (1.4, -.2, 2.7))])
    fumetti([(-1.3, .8, 9.0, 1.9, .75, 3), (1.6, 1.0, 9.8, 1.7, .65, 3), (.3, .3, 7.75, .95, .42, 2)])
    for i in range(5): a = i * 1.257; ball((2.15 + 1.1 * math.cos(a), .2 + .8 * math.sin(a), 7.9), .13, mat("#ffd23a", emit=1.2), sub=2)
    camera((0, -16.5, 5.6), (0, 0, 5.1), 50, 4, (0, -.5, 5))

def pietra(): return brick("#a3917a", "#c4b498", "#6b5f50", scale=1, w=1.7, h=.75, msize=.05, plane="xz", bump=1)

def cannella():
    sky(38, -45, .1); chiana(); floor(brick("#8d8272", "#a89c88", "#5a5144", scale=1, w=1.4, h=1.0, plane="xy", bump=1)); p = pietra()
    prism([(-2.6, 0), (2.6, 0), (2.6, 5.6)] + [(2.6 * math.cos(a * math.pi / 16), 5.6 + 1.5 * math.sin(a * math.pi / 16)) for a in range(1, 16)] + [(-2.6, 5.6)], 1.2, p, loc=(0, 1.2, 0), bevel=.1)
    st = mat("#a0917a", "#c9bba0", scale=1.2, rough=.95, bump=1, bscale=6)
    for y in (-2.6, .3): box((5.6, .5, 1.7), st, (0, y, .85), bevel=.12)
    for x in (-2.6, 2.6): box((.5, 3.2, 1.7), st, (x, -1.15, .85), bevel=.12)
    sheet(lambda u, v: ((u - .5) * 4.9, -2.4 + v * 2.6, 1.42 + .05 * math.sin(14 * math.hypot((u - .5) * 4.9, v * 2.6 - 1.55)) * math.exp(-1.0 * math.hypot((u - .5) * 4.9, v * 2.6 - 1.55))), mat("#3f7a80", rough=.02, coat=1), 90, 60)
    br = mat("#8a5a1c", "#d9a84a", scale=2, rough=.25, metal=1, bump=.1); lathe([(.0, 0), (.5, 0), (.5, .12), (.2, .2), (0, .2)], br, (0, .55, 4.2), (90, 0, 0)); tube([(0, .6, 4.2), (0, -.5, 4.25), (0, -.85, 4.1), (0, -.9, 3.6)], .2, br); lathe([(.2, 0), (.27, .1), (.24, .35)], br, (0, -.9, 3.35)); tube([(0, -.35, 4.3), (0, -.35, 4.85)], .1, br, n=1); tube([(-.6, -.35, 4.9), (0, -.35, 4.95), (.6, -.35, 4.9)], .1, br)
    tube([(0, -.9, 3.45), (.02, -.92, 2.6), (0, -.9, 1.4)], lambda t: .16 - .05 * t + .015 * math.sin(t * 30), mat("#e8f6fa", rough=.02, glass=.75, ior=1.2, coat=1), n=20)
    for i in range(40): a = R.uniform(0, 6.28); d = R.uniform(.1, .5); ball((d * math.cos(a), -.9 + d * math.sin(a), 1.45 + R.uniform(0, .4)), R.uniform(.02, .06), mat("#f4fbff", rough=.05, coat=1), sub=2)
    fiasco((3.7, -2.2, 0), 1.0); grass(-6, -3, -3.5, 1, 900, .4); grass(3, 6, .5, 3, 900, .5); camera((.4, -13.5, 5.2), (.4, 0, 3.4), 52, 4, (0, -1.5, 3))

def fiasco(at, s=1.0, wine="#3a0a12"):
    x, y, z = at; lathe([(0, .1), (.9, .15), (1.15, .9), (.95, 1.7), (.35, 2.3), (.2, 2.8), (.19, 3.6), (.25, 3.62), (.25, 3.75), (.15, 3.75)], mat("#1c3a18", rough=.05, coat=1, glass=.5), at, scale=(s,) * 3)
    st = mat("#a8803a", "#e0bf70", scale=3, stretch=(.6, .6, 9), rough=.85, bump=1, bscale=9); lathe([(0, 0), (.95, .02), (1.2, .85), (1.08, 1.45), (1.0, 1.5)], st, at, scale=(s,) * 3)
    for k in range(9): a = k * .698; tube([(x + s * 1.17 * math.cos(a + d * .35), y + s * 1.17 * math.sin(a + d * .35), z + s * (.5 + .5 * d)) for d in (0, .5, 1, 1.5, 1.9)], .05 * s, st)

def ciaccia():
    studio(1200); table(wall=plaster()); lathe([(0, 0), (4.0, 0), (4.1, .15), (4.0, .3), (0, .3)], wood("#7a5230", "#c0935c"), (0, 0, 0))
    def f(u, v):
        a, r = u * 2 * math.pi, 1 - abs(2 * v - 1); p = Vector((math.cos(a) * r, math.sin(a) * r, 0)); rr = 3.3 * (1 + .05 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, 4)))); n = noise.fractal(p * 3.2, 1, 2, 4)
        d = noise.voronoi(p * 3.1)[0][0]; return (p.x * rr, p.y * rr * .92, .32 + (.62 * (1 - r ** 7) + .14 * n - .32 * max(0, .3 - d) if v > .5 else 0))
    sheet(f, mat("#a85a1c", "#f0c274", scale=1.4, rough=.4, bump=.8, bscale=6, coat=.35, contrast=.5), 200, 120)
    ch = mat("#4a1408", "#c86a3a", scale=2.5, rough=.22, coat=.8, bump=1, bscale=5)
    for i in range(46): a, r = R.uniform(0, 6.28), 2.8 * math.sqrt(R.random()); ball((r * math.cos(a), r * .92 * math.sin(a), .92), (R.uniform(.16, .34), R.uniform(.12, .24), .17), ch, lump=.1, freq=3.5, rot=(0, 0, R.uniform(0, 180)), sub=3)
    gr = leafm("#23401c", "#5f7a45")
    for i in range(46): a, r = R.uniform(0, 6.28), 2.9 * math.sqrt(R.random()); p = Vector((r * math.cos(a), r * .9 * math.sin(a), 1.0)); tube([p, p + Vector((R.uniform(-.25, .25), R.uniform(-.25, .25), .04))], .03, gr, sides=5, n=1)
    for i in range(160): a, r = R.uniform(0, 6.28), 3 * math.sqrt(R.random()); ball((r * math.cos(a), r * .9 * math.sin(a), .98), R.uniform(.02, .045), mat("#ffffff", rough=.2, glass=.4), sub=1)
    steam((0, .8, 1.1), 5, 2, .05, 4); camera((0, -11, 9.2), (0, -.05, .75), 48, 3, (0, -.8, 1))

def spiga(p, d, m, s=1.0):
    p, d = Vector(p), Vector(d).normalized(); side = d.cross(Vector((0, 1, 0))).normalized()
    for i in range(16): q = 1 if i % 2 else -1; c = p + d * i * .085 * s; o = c + side * q * .07 * s; ball(o, (.055 * s, .055 * s, .12 * s), m, rot=[math.degrees(a) for a in (d + side * q * .4).to_track_quat("Z", "Y").to_euler()], sub=2); tube([o, o + (d + side * q * .25) * .75 * s], .007 * s, m, sides=4, n=1)

def lolla():
    sky(24, -65, .11, 2); chiana(field="#b8923a", field2="#dcbc62"); g = mat("#9a7426", "#e8c96a", scale=1.2, rough=.8, bump=.4); floor(mat("#a88a4a", "#cdb070", scale=2, rough=1, bump=1.5, bscale=6)); grass(-14, 14, 3.5, 12, 22000, 1.6, g)
    person((-1.7, 0, 0), 1.0, 28, lean=(.2, -.1), shirt="#e4dac2", pants="#5f5138", vest="#6b4a2c", cap="#c9a552", moustache=True, mood="felice", legs=[((-.6, -.2, 1.5), (-.9, -.1, .18)), ((.6, -.3, 1.5), (.8, .1, .18))], arms=[((-.7, -1.0, 4.4), (.9, -1.3, 4.5)), ((1.5, -.6, 4.2), (2.1, -1.3, 5.2))])
    w = wood("#7a5530", "#b88a54"); a, b = Vector((-1.7, -1.4, 3.6)), Vector((2.0, -1.4, 6.3)); tube([a, b], .09, w, n=1); d = (b - a).normalized()
    for k in (-.5, -.17, .17, .5): tube([b, b + d * .35 + Vector((-d.z, 0, d.x)) * k * 1.2, b + d * 1.6 + Vector((-d.z, 0, d.x)) * k * 1.4], .05, w)
    ch = mat("#e6cf8a", "#fff3c4", scale=3, rough=.8, sss=.3); f = leaf(ch, .22, .06, .3)
    for i in range(620): t = R.random(); copy(f, (2.6 + t * 1.8 + R.gauss(0, .5 + t), -1.2 + R.gauss(0, .8), 7.4 + R.gauss(0, 1.0) - t * R.uniform(0, 6)), (R.uniform(0, 360),) * 3, R.uniform(.6, 1.4))
    sheet(lambda u, v: (3.0 + 2.3 * v * math.cos(u * 6.283), -.3 + 1.9 * v * math.sin(u * 6.283), 1.7 * (1 - v ** 1.4) + .1 * noise.noise(Vector((u * 20, v * 9, 0)))), g, 90, 30); p = np.random.default_rng(2); an, r = p.uniform(0, 6.28, 6000), np.sqrt(p.uniform(0, 1, 6000)); blades(np.stack([3 + 2.3 * r * np.cos(an), -.3 + 1.9 * r * np.sin(an), 1.6 * (1 - r ** 1.4)], 1), p.uniform(.1, .35, 6000), np.full(6000, .014), ch, lean=1.6)
    camera((.6, -16, 4.4), (.8, 0, 4.6), 50, 5, (0, -1, 4))

def turbola():
    studio(1100, fill=.5); table(wall=mat("#48606a", "#74898f", scale=.4, rough=.95, bump=.3))
    m = mat("#ffffff", rough=0, glass=1, ior=1.12, coat=.5); clear(lathe([(0, 0), (1.55, 0), (1.62, .3), (2.05, 6.0), (2.07, 6.05), (1.97, 6.05), (1.93, 5.9), (1.52, .5), (0, .45)], m, smooth_n=3))
    w = mat("#6b5426", "#8f7a42", scale=.6, rough=.05, glass=.72, ior=1.05, stretch=(1, 1, 2)); lathe([(0, .48), (1.5, .5), (1.86, 4.7), (0, 4.72)], w, smooth_n=1).visible_shadow = False; lathe([(0, .5), (1.49, .52), (1.55, 1.2), (.8, 1.45), (0, 1.3)], mud(), lump=.12)
    sheet(lambda u, v: (1.85 * v * math.cos(u * 6.283), 1.85 * v * math.sin(u * 6.283), 4.74 + .03 * math.sin(v * 9 + u * 12)), mat("#7a6636", "#9f8b52", scale=1.2, rough=.06, coat=1), 60, 12)
    for i in range(60): a, r = R.uniform(0, 6.28), 1.3 * math.sqrt(R.random()); ball((r * math.cos(a), r * math.sin(a), R.uniform(1.5, 4.5)), R.uniform(.02, .09), mat("#2f2210"), lump=.02, freq=9, sub=2)
    f = mat("#c8641a", "#f0a03a", scale=2, rough=.25, coat=.7, emit=.25); y = -1.35; ball((-.1, y, 3.1), (.82, .22, .45), f); fl = leaf(f, .7, .28, .1)
    for r_ in (35, -35): copy(fl, (.62, y, 3.1), (90, r_, 0), 1)
    copy(fl, (-.1, y, 3.5), (90, -50, 0), .7); ball((-.55, y - .19, 3.2), .12, mat("#ffffff", rough=.1)); ball((-.57, y - .3, 3.17), .055, mat("#080808", rough=.1)); tube([(-.86, y - .1, 2.95), (-.78, y - .17, 3.0), (-.66, y - .2, 2.92)], .025, mat("#3a1408"))
    for z in (3.6, 4.0, 4.4): ball((-.95, y, z), .08, m, sub=3)
    leaf(mat("#5a4a1a", "#8a6a2a", rough=.6), 1.1, .3, .1).matrix_world = Matrix.Translation((.2, -.6, 4.82)); camera((0, -12.5, 5.4), (0, 0, 3.0), 54, 3, (0, -1.6, 3))

def ciambellini():
    studio(1150); table(wall=plaster("#a86a6a", "#cc9a94")); lathe([(0, .1), (2.4, .1), (4.0, .6), (4.05, .68), (2.4, .28), (0, .26)], china("#eef2f4"))
    d = mat("#a85f1e", "#e0a452", scale=1.5, rough=.55, bump=.5, bscale=8); ic = mat("#fffdf8", rough=.22, sss=.3, coat=.5); cols = [mat(c, rough=.3, coat=.4) for c in ("#d8324a", "#2f7ac0", "#3f9a45", "#f0b020", "#e070a8")]
    def ring(at, rot):
        M = Matrix.Translation(at) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4(); sd = R.uniform(0, 99); obs = []
        def tor(r0, lo, hi, amp):
            def f(u, v): a, b = u * 6.2832, lo + (hi - lo) * v; n = amp * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, sd + b))); r = r0 + n; return ((1.02 + r * math.cos(b)) * math.cos(a), (1.02 + r * math.cos(b)) * math.sin(a), r * .85 * math.sin(b))
            return f
        obs.append(sheet(tor(.52, 0, 6.2832, .06), d, 60, 26))
        def drip(u, v): a = u * 6.2832; e = .5 * noise.noise(Vector((math.cos(a) * 3.4, math.sin(a) * 3.4, sd))); lo, hi = -.05 + e, 3.2 - e * .6; return tor(.565, lo, hi, .06)(u, v)
        obs.append(sheet(drip, ic, 90, 24, thick=.03))
        for i in range(48): a, b = R.uniform(0, 6.28), R.uniform(.5, 2.6); p = Vector(tor(.6, b, b, .06)(a / 6.2832, 0)); q = Vector((R.gauss(0, 1), R.gauss(0, 1), .1)).normalized() * .07; obs.append(tube([p - q, p + q], .026, R.choice(cols), sides=6, n=1))
        bpy.context.view_layer.update()
        for o in obs: o.matrix_world = M @ o.matrix_world
    for at, rot in (((-1.7, .2, .85), (0, 0, 0)), ((1.7, .2, .85), (0, 0, 0)), ((0, 1.6, .85), (0, 0, 0)), ((0, -1.55, .85), (0, 0, 0)), ((-.85, -.3, 1.85), (4, 6, 0)), ((.9, .1, 1.85), (-5, -4, 0)), ((0, -.1, 2.8), (6, 0, 0)), ((.1, -.55, 4.1), (68, 8, 0))): ring(at, rot)
    camera((0, -12, 6.6), (0, 0, 2.3), 52, 3, (0, -1.2, 2.5))

def cingomma():
    sky(40, -50, .1); chiana(); floor(soil()); grass(-14, 14, 1, 12, 26000, .7)
    person((-.9, 0, -2.3), 1.5, 24, shirt="#c8302a", pants="#3a5a8a", mood="tonto", style="ciuffo", hair="#7a3f14", hs=1.12, arms=[((-1.5, 0, 4.0), (-.85, -.9, 3.3)), ((1.5, 0, 4.0), (.9, -.9, 3.3))])
    g = mat("#f0508a", "#ff8ab4", scale=.5, rough=.08, sss=.5, coat=1, glass=.25, ior=1.1); ball((1.35, -3.3, 6.35), 1.75, g, lump=.03, freq=.8); tube([(-.0, -1.6, 6.45), (.35, -2.1, 6.4), (.8, -2.6, 6.4)], lambda t: .16 + .35 * t * t, g)
    camera((.5, -15.5, 5.6), (.35, 0, 5.2), 56, 4, (0, -2.5, 6))

A = {10: ramaiolo, 12: spertume, 13: boticone, 14: mota, 15: squincio, 16: allopiato, 17: cannella, 18: ciaccia, 19: lolla, 20: turbola, 21: ciambellini, 22: cingomma}
