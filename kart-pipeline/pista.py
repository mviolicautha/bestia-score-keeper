"""
Da una mappa vera a una pista di Kartmucia.

    python pista.py <camucia|cortona|parterre> <cartella dei dati> [anteprima.png]

Il posto (giro, traguardo, misure) sta in camucia.py, cortona.py e parterre.py. Nella cartella servono (vedi README.md): mappa.osm,
paese.osm, aerea/*.jpg, quote/*.webp. Scrive ../bestia-web/src/kart/<pista>/{pista,paese}.ts. Metri: x verso est, z verso sud,
origine in mezzo al giro.
"""
import importlib, json, math, sys, glob, os, re
import xml.etree.ElementTree as ET
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
PLACE, DATA = sys.argv[1], sys.argv[2]
OUT = os.path.join(HERE, "..", "bestia-web", "src", "kart", PLACE)
from types import SimpleNamespace
K = SimpleNamespace(**vars(importlib.import_module(PLACE)))
LAT0, LON0, SHIFT, ROUTE, START, ROUNDS, WIDE, TIGHT, WALK = K.LAT0, K.LON0, K.SHIFT, K.ROUTE, K.START, K.ROUNDS, K.WIDE, K.TIGHT, K.WALK
# Quello che serve solo in un borgo fitto, dove le case si toccano: vedi cortona.py.
PACKED, WALLED, SKIP, PAVED = (getattr(K, k, d) for k, d in (("PACKED", 0), ("WALLED", False), ("SKIP", ()), ("PAVED", {})))

STICK, SOFT = getattr(K, "STICK", False), getattr(K, "SOFT", 28)   # avanti e indietro sulla stessa strada: vedi parterre.py
STEP = 2.0

MX, MZ = 111320 * math.cos(math.radians(LAT0)), 110574 * 1.00049
xy = lambda la, lo: ((lo - LON0) * MX, -(la - LAT0) * MZ)
ll = lambda x, z: (-z / MZ + LAT0, x / MX + LON0)

def osm(path, yards=False):
    r = ET.parse(path).getroot()
    tags = lambda e: {t.get("k"): t.get("v") for t in e.iter("tag")}
    nodes = {n.get("id"): (*xy(float(n.get("lat")), float(n.get("lon"))), tags(n)) for n in r.iter("node")}
    ways = [(w.get("id"), tags(w), [nodes[x.get("ref")][:2] for x in w.iter("nd") if x.get("ref") in nodes]) for w in r.iter("way")]
    # Nei centri storici le case con il cortile sono relazioni: conta il giro di fuori.
    outer = {m.get("ref"): tags(q) for q in r.iter("relation") if yards and "building" in tags(q) for m in q.iter("member") if m.get("role") == "outer"}
    return nodes, [(w, {**outer.get(w, {}), **t}, p) for w, t, p in ways]

# --- Il giro: rette e archi, un punto ogni STEP metri ---
def rounded():
    out, n = [], len(ROUTE)
    P = [np.array(p[:2], float) for p in ROUTE]
    for i in range(n):
        a, p, b, r = P[i - 1], P[i], P[(i + 1) % n], ROUTE[i][2]
        u, v = (a - p) / np.linalg.norm(a - p), (b - p) / np.linalg.norm(b - p)
        half = math.acos(np.clip(u @ v, -1, 1)) / 2
        t = min(r / math.tan(half), 0.48 * np.linalg.norm(a - p), 0.48 * np.linalg.norm(b - p)); r = t * math.tan(half)
        c = p + (u + v) / np.linalg.norm(u + v) * (r / math.sin(half))
        s, e = p + u * t - c, p + v * t - c
        a0, turn = math.atan2(s[1], s[0]), math.atan2(s[0] * e[1] - s[1] * e[0], s @ e)
        k = max(2, int(abs(turn) * r / 0.5))
        out += [c + r * np.array([math.cos(a0 + turn * j / k), math.sin(a0 + turn * j / k)]) for j in range(k + 1)]
    return np.array(out)
def resample(P, step):
    d = np.linalg.norm(np.roll(P, -1, 0) - P, axis=1); s = np.concatenate([[0], np.cumsum(d)]); n = int(round(s[-1] / step))
    Q = np.vstack([P, P[:1]]); t = np.arange(n) * s[-1] / n
    return np.stack([np.interp(t, s, Q[:, 0]), np.interp(t, s, Q[:, 1])], 1)
def smooth(a, k, n=1):
    for _ in range(n): a = sum(np.roll(a, i, 0) for i in range(-k, k + 1)) / (2 * k + 1)
    return a
def along(P, step):
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = np.linspace(0, s[-1], int(round(s[-1] / step)) + 1)
    return np.stack([np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])], 1)
def ease(P, k, n):
    """Come smooth, ma per una linea aperta: i capi restano fermi."""
    for _ in range(n): Q = np.vstack([2 * P[0] - P[k:0:-1], P, 2 * P[-1] - P[-2:-k - 2:-1]]); P = sum(Q[i:i + len(P)] for i in range(2 * k + 1)) / (2 * k + 1)
    return P
def stick():
    """Il viale all'andata, il giro attorno a un'isola tenendo la destra, il viale al ritorno, l'altra isola."""
    axis = ease(along(np.array(K.AXIS, float), 0.5), 14, 3)
    def loop(x, z, p):                    # da p attorno al centro, in senso antiorario come in strada, e di nuovo a p
        a = math.atan2(p[1] - z, p[0] - x); open_ = math.acos(K.LOOP / math.dist(p, (x, z)))
        return [(x + K.LOOP * math.cos(a - t), z + K.LOOP * math.sin(a - t)) for t in np.linspace(open_, 2 * math.pi - open_, 120)]
    return axis, np.vstack([axis, loop(*ROUNDS[1][:2], axis[-1]), axis[::-1], loop(*ROUNDS[0][:2], axis[0])])
if STICK:
    AX_, C = stick(); C = resample(smooth(resample(C, 0.5), 6, 3), STEP)
else: C = resample(smooth(resample(rounded(), 0.5), 4, 3), STEP)
def frame():
    t = np.roll(C, -1, 0) - np.roll(C, 1, 0); t /= np.linalg.norm(t, axis=1)[:, None]
    return t, np.stack([-t[:, 1], t[:, 0]], 1)     # a destra di chi corre
T, N = frame()

nodes, ways = osm(f"{DATA}/mappa.osm", WALLED)
houses = [(t, p[:-1]) for w, t, p in ways if "building" in t and len(p) > 3 and w not in SKIP]
# Le mura: una linea spezzata fitta, aperta dove ci passa la pista.
rampart = []
if WALLED:
    for _, t, p in ways:
        if t.get("barrier") != "city_wall": continue
        line = [tuple(np.array(a) + (np.array(b) - a) * k / n) for a, b in zip(p, p[1:]) for n in [max(1, int(math.dist(a, b) / 3))] for k in range(n)] + [p[-1]]
        gap = [i for i, (a, b) in enumerate(zip(line, line[1:])) for c, d in zip(C, np.roll(C, -1, 0)) if (lambda o: o(a, b, c) * o(a, b, d) < 0 and o(c, d, a) * o(c, d, b) < 0)(lambda u, v, w: (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]))]
        cut = [0, *gap, len(line)]
        rampart += [[q for q in line[a:b] if all(math.dist(q, line[g]) > 5 for g in gap)] for a, b in zip(cut, cut[1:])]
    rampart = [l for l in rampart if len(l) > 1]
near = lambda p: min(np.hypot(C[:, 0] - p[0], C[:, 1] - p[1]))

# --- Quanto è larga: fino alle case, lasciando il marciapiede ---
walls = [(a, b) for _, p in houses if min(near(q) for q in p) < 40 for a, b in zip(p, p[1:] + p[:1])] + [(a, b) for l in rampart for a, b in zip(l, l[1:])]
A, B = np.array([w[0] for w in walls]), np.array([w[1] for w in walls]); E = B - A
def free(o, d, reach):
    k = d[0] * E[:, 1] - d[1] * E[:, 0]; k = np.where(abs(k) < 1e-9, 1e-9, k); w = A - o
    t = (w[:, 0] * E[:, 1] - w[:, 1] * E[:, 0]) / k; u = (w[:, 0] * d[1] - w[:, 1] * d[0]) / k
    ok = (t > 0) & (u >= 0) & (u <= 1); return min(reach, t[ok].min() if ok.any() else reach)
spaces = lambda: np.array([[min(free(c, s * n + k * t, 30) for k in (-0.25, 0, 0.25)) for s in (-1, 1)] for c, n, t in zip(C, N, T)])
if not STICK:
    # Dove la strada è stretta la pista passa in mezzo alle case, non sulla linea di OpenStreetMap.
    room = spaces()
    side = np.clip((np.minimum(room[:, 1], 7.5) - np.minimum(room[:, 0], 7.5)) / 2, -2, 2)
    C = resample(smooth(C + N * smooth(side, 5, 3)[:, None], 1), STEP)
C = np.roll(C, -int(np.argmin(np.hypot(C[:, 0] - START[0], C[:, 1] - START[1]) + (99 * (T[:, 0] < 0) if STICK else 0))), 0)
T, N = frame()
def reach(c, d, wide):
    """Fin dove si va da c verso d: il viale e i due slarghi sono un posto solo."""
    r = 0
    while r < 40:
        p = c + d * (r + 0.1)
        if np.hypot(*(AX_ - p).T).min() > wide and np.hypot(*(C - p).T).min() > wide - 0.3 and all(math.dist(p, o[:2]) > o[3] for o in ROUNDS): break
        r += 0.1
    return r
if STICK:
    half = np.array([[reach(c, s * n, WIDE) for s in (-1, 1)] for c, n in zip(C, N)])
    for x, z, _, out in ROUNDS:           # dentro allo slargo la sinistra arriva dall'altra parte dell'isola, non in fondo al viale
        for i, (c, n) in enumerate(zip(C, N)):
            w = np.array([x, z]) - c
            if np.hypot(*w) < out: half[i, 0] = min(half[i, 0], -(w @ n) + math.sqrt(max(0, out * out - (w @ T[i]) ** 2)))
    half[:, 1] = smooth(np.min([np.roll(half[:, 1], i) for i in (-1, 0, 1)], 0), 1, 2)
else:
    room = spaces()
    half = np.clip(room - WALK, TIGHT, WIDE)
    half = np.stack([np.min([np.roll(half[:, j], i) for i in range(-3, 4)], 0) for j in (0, 1)], 1)
    half = smooth(half, 3, 2)
bend = np.array([math.atan2(T[i - 1][0] * T[(i + 1) % len(T)][1] - T[i - 1][1] * T[(i + 1) % len(T)][0], T[i - 1] @ T[(i + 1) % len(T)]) / (2 * STEP) for i in range(len(T))])
if not STICK:
    for j, s in ((0, -1), (1, 1)):           # dentro alla curva non si va oltre il suo centro
        r = np.where(bend * s > 0.02, 1 / np.maximum(1e-6, bend * s), 99); half[:, j] = np.minimum(half[:, j], np.maximum(3.6, r - 1.5))
    half = smooth(half, 2, 2)
main = np.minimum(half, WIDE + 1) if STICK else half.copy()
if not STICK:
    for x, z, _, out in ROUNDS:              # le rotatorie si fanno da tutte e due le parti
        for i, (c, n) in enumerate(zip(C, N)):
            w = np.array([x, z]) - c; along = w @ T[i]; across = w @ n
            if abs(along) < out and across > 0: half[i, 1] = max(half[i, 1], across + math.sqrt(out * out - along * along))
    half[:, 1] = np.maximum(main[:, 1], smooth(half[:, 1], 2, 2))

# --- Quote: lisciate, perché il modello del terreno sente anche le case ---
Z12 = 4096; tiles = {tuple(map(int, re.findall(r"(\d+)_(\d+)\.webp", f)[0])): f for f in glob.glob(f"{DATA}/quote/*.webp")}
X0, Y0 = min(k[0] for k in tiles), min(k[1] for k in tiles); DEM = np.zeros((1536, 1536))
for (x, y), f in tiles.items():
    a = np.asarray(Image.open(f).convert("RGB")).astype(float); DEM[(y - Y0) * 512:(y - Y0 + 1) * 512, (x - X0) * 512:(x - X0 + 1) * 512] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
def dem(x, z):
    la, lo = ll(x, z); u = ((lo + 180) / 360 * Z12 - X0) * 512 - .5; v = ((1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * Z12 - Y0) * 512 - .5
    i, j = int(u), int(v); a, b = u - i, v - j
    return (DEM[j, i] * (1 - a) + DEM[j, i + 1] * a) * (1 - b) + (DEM[j + 1, i] * (1 - a) + DEM[j + 1, i + 1] * a) * b
BASE = dem(*START)
around = lambda x, z, r: np.mean([dem(x + r * i / 2, z + r * j / 2) for i in range(-2, 3) for j in range(-2, 3)])
GRID, GX, GZ = K.GRID, K.GX, K.GZ
gx, gz = range(GX[0], GX[1] + 1, GRID), range(GZ[0], GZ[1] + 1, GRID)
if GRID > 9: heights = [[round((around(x + SHIFT[0], z + SHIFT[1], SOFT) - BASE) * 100) for x in gx] for z in gz]
else:
    # In un paese in costa la strada è in piano da un lato all'altro, e il pendio lo prendono i muri: si segue la mezzeria, e si torna al terreno più in là.
    flat = next((p for p in K.FLAT), None)
    line = smooth(np.array([around(*(flat[2] if math.dist(c, flat[0]) < flat[1] else c), 8) for c in C]), 6, 3); BASE = line[0]
    def level(x, z):
        d2 = (C[:, 0] - x) ** 2 + (C[:, 1] - z) ** 2; i = int(np.argmin(d2)); k = np.clip((math.sqrt(d2[i]) - half[i].max() - 4) / 14, 0, 1); k = k * k * (3 - 2 * k)
        w = 1 / (d2 + 4) ** 3; return (line @ w / w.sum()) * (1 - k) + (around(x, z, 12) * k if k else 0)
    heights = [[round((level(x + SHIFT[0], z + SHIFT[1]) - BASE) * 100) for x in gx] for z in gz]
    print("quota", [round(float(line[i] - BASE), 1) for i in range(0, len(C), 15)], "pendenza", round(float(abs(np.diff(line)).max() / STEP), 2))

# Il Parterre è un terrazzo sul fianco della collina: la strada ha una quota sua, in piano da un lato all'altro.
profile = []
if STICK:
    up = ease(np.array([[dem(*p), 0] for p in AX_]), 80, 4)[:, 0]
    profile = [round((up[int(np.argmin(np.hypot(*(AX_ - c).T)))] - BASE) * 100) for c in C]
    profile = [int(v) for v in np.round(smooth(np.array(profile, float), 2, 2))]; profile = [v - profile[0] for v in profile]

# --- Case ---
def simple(p):
    p = [tuple(q) for q in p]; go = True
    while go and len(p) > 4:
        go = False
        for i in range(len(p)):
            a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]; l = math.dist(a, c)
            if l and abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l < 0.5: p.pop(i); go = True; break
    return p
def step_back(p):
    """Quanto deve arretrare la casa per lasciare posto alla pista: la strada lì è un po' più larga del vero."""
    most, way = 0, None
    for i in range(len(C)):
        for s, j in ((-1, 0), (1, 1)):
            over = main[i, j] + (PACKED - 0.05 if PACKED else 0.9) - free2(p, C[i], s * N[i])
            if over > most: most, way = over, s * N[i]
    return most, way
def free2(p, o, d):
    a = np.array(p); e = np.roll(a, -1, 0) - a; k = d[0] * e[:, 1] - d[1] * e[:, 0]; k = np.where(abs(k) < 1e-9, 1e-9, k); w = a - o
    t = (w[:, 0] * e[:, 1] - w[:, 1] * e[:, 0]) / k; u = (w[:, 0] * d[1] - w[:, 1] * d[0]) / k; ok = (t > 0) & (u >= 0) & (u <= 1); return t[ok].min() if ok.any() else 99
# --- Il borgo fitto: si sposta lo spazio, non la singola casa, così le file restano attaccate ---
if PACKED:
    want = main + PACKED; push = np.maximum(0, want - np.minimum(room, 30))
    push = smooth(np.max([np.roll(push, i, 0) for i in range(-5, 6)], 0), 2, 2)
    def shoved(p):
        p = np.array(p, float)
        for _ in range(3):
            v = p - C; d = np.hypot(v[:, 0], v[:, 1]); i = int(np.argmin(d)); j = 1 if v[i] @ N[i] > 0 else 0; by = push[i, j]; lack = want[i, j] - d[i]
            k = np.clip((d[i] - room[i, j] - 3) / 35, 0, 1) if _ == 0 else 1
            move = max(by * (1 - k), lack if d[i] > 1 else 0)
            if move <= 1e-3: break
            p = p + (N[i] * (1 if j else -1) if d[i] < 1 else v[i] / d[i]) * move
        return tuple(p)
    def fine(p): return [tuple(np.array(a) + (np.array(b) - a) * k / n) for a, b in zip(p, p[1:] + p[:1]) for n in [max(1, int(math.dist(a, b) / 6)) if min(near(a), near(b)) < 25 else 1] for k in range(n)]
    houses = [(t, [shoved(q) for q in fine(p)] if min(near(q) for q in p) < 45 else p) for t, p in houses]
    rampart = [[shoved(q) for q in l] for l in rampart]
    print("si arretra al massimo di", push.max(0).round(1), "in media", push.mean(0).round(1))
area = lambda p: abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2
rel = lambda p: (round(p[0] - SHIFT[0], 1), round(p[1] - SHIFT[1], 1))
town, clash = [], []
for t, p in houses:
    d = min(near(q) for q in p)
    if d > K.NEAR or area(p) < (14 if d < 40 else 60) or (STICK and any(q.get("leisure") == "pitch" and set(r) & set(p) for _, q, r in ways)): continue
    p = simple(p)
    for _ in range(3):
        over, way = step_back(p) if d < 25 else (0, None)
        if over <= 0: break
        p = [tuple(np.array(q) + way * (over + 0.02)) for q in p]; clash.append((round(over, 1), p))
    try: h = float(t.get("height", "7").split()[0])
    except ValueError: h = 7
    if WALLED and h < 2.5: h = 3.0
    town.append((round(h, 1), [rel(q) for q in p], d, t))
print("giro", round(len(C) * STEP), "m; case", len(town), "arretrate", [(o, tuple(map(round, p[0]))) for o, p in clash], "larghezza", main.sum(1).min().round(1), main.sum(1).max().round(1), "quote", min(map(min, heights)), max(map(max, heights)))

# --- Strade, parchi, negozi ---
WIDTH = {"primary": 8.5, "secondary": 8, "tertiary": 7.5, "residential": 6.5, "unclassified": 5.5, "living_street": 6, "service": 4.5, "track": 3, **PAVED}
roads = [(WIDTH[t["highway"]], [rel(q) for q in p]) for _, t, p in ways if t.get("highway") in WIDTH and min(near(q) for q in p) < 120]
NAMES = {}
for (x, z, t) in nodes.values():
    k = t.get("shop") or t.get("amenity") or t.get("tourism") or t.get("office")
    if k and "name" in t and k not in ("attraction", "parking", "library", "energy_supplier", "driving_school", "drinking_water") and near((x, z)) < 34: NAMES.setdefault(re.sub(r"Caff?e?'?è? ?", "", t["name"]) or t["name"], (t["name"], k, *rel((x, z))))

for (x, z, t) in nodes.values():
    k = t.get("shop")
    if k in K.KINDS and "name" not in t and near((x, z)) < 27: NAMES[K.KINDS[k]] = (K.KINDS[k], k, *rel((x, z)))
for name, k, s, d in K.MORE: i = int(s / STEP) % len(C); NAMES[name] = (name, k, *rel(C[i] + N[i] * d))

# --- In che via si è: la strada con un nome più vicina alla mezzeria ---
named = [(t["name"], np.array(p)) for _, t, p in ways if t.get("highway") in WIDTH and t.get("name")]
def street(i):
    for name, at, r in getattr(K, "SQUARES", ()):
        if math.dist(C[i], at) < r: return name
    best = {}
    for name, p in named:
        for a, b in zip(p, p[1:]):
            e = b - a; L2 = e @ e
            if not L2: continue
            # Conta solo una strada che va dalla stessa parte: agli incroci quelle di traverso no.
            if abs(e @ T[i]) < 0.8 * math.sqrt(L2): continue
            q = a + e * np.clip((C[i] - a) @ e / L2, 0, 1); best[name] = min(best.get(name, 99), np.linalg.norm(q - C[i]))
    return min(best, key=best.get) if best and min(best.values()) < 9 else None
streets = []
for i in range(len(C)):
    w = street(i)
    if w and (not streets or streets[-1][1] != w): streets.append([round(i * STEP), w])
ends = [b[0] for b in streets[1:]] + [len(C) * STEP]
streets = [x for x, e in zip(streets, ends) if e - x[0] > 30]
streets = [x for k, x in enumerate(streets) if not k or streets[k - 1][1] != x[1]]
if STICK:                                 # qui contano i nomi che si usano in paese
    far = lambda k: [i * STEP for i, c in enumerate(C) if math.dist(c, ROUNDS[k][:2]) < 40]
    streets = [[0, K.NAMES[0]], [round(far(1)[0]), K.NAMES[2]], [round(far(1)[-1]), K.NAMES[0]], [round(far(0)[0]), K.NAMES[1]], [round(far(0)[-1]), K.NAMES[0]]]
print("vie", streets)

# --- Alberi e prati, dalla foto aerea ---
Z18 = 2 ** 18; pics = {tuple(map(int, re.findall(r"(\d+)_(\d+)\.jpg", f)[0])): f for f in glob.glob(f"{DATA}/aerea/*.jpg")}
AX, AY = min(k[0] for k in pics), min(k[1] for k in pics); W, H = max(k[0] for k in pics) - AX + 1, max(k[1] for k in pics) - AY + 1
AER = Image.new("RGB", (W * 256, H * 256))
for (x, y), f in pics.items(): AER.paste(Image.open(f), ((x - AX) * 256, (y - AY) * 256))
def pix(x, z):
    la, lo = ll(x, z); return ((lo + 180) / 360 * Z18 - AX) * 256, ((1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * Z18 - AY) * 256
mask = Image.new("1", AER.size); D = ImageDraw.Draw(mask)
for t, p in houses: D.polygon([pix(*q) for q in p], fill=1)
px = np.asarray(AER).astype(float); built = np.asarray(mask)
R, G, Bl = px[..., 0], px[..., 1], px[..., 2]; lum = px.mean(2)
# --- I tetti: tegole o piatti, e di che colore, guardati dall'alto ---
def roof(p):
    m = Image.new("1", (400, 400)); u = np.array([pix(x + SHIFT[0], z + SHIFT[1]) for x, z in p]); o = u.min(0) - 2; ImageDraw.Draw(m).polygon([tuple(q - o) for q in u], fill=1)
    x0, y0 = int(o[0]), int(o[1]); part = px[max(0, y0):y0 + 400, max(0, x0):x0 + 400]; k = part[np.asarray(m)[:part.shape[0], :part.shape[1]]]
    if len(k) < 20: return "a"
    # La metà più chiara: le falde in ombra e i comignoli non contano.
    l = k.mean(1); k = k[l >= np.median(l)]; r, g, b = np.median(k, 0); warm = (r - b) / max(1, r)
    return ("a" if r > 165 else "b" if r > 125 else "c") if warm > 0.17 else ("p" if (r + g + b) / 3 > 165 else "g")
roofs = "".join(roof(p) for _, p, _, _ in town)
import collections; print("tetti", collections.Counter(roofs))
green = (G > R * 1.02) & (G > Bl * 1.08) & ~built
wood = (G >= R * 0.99) & (G > Bl * 1.05) & (lum < 78) & (lum > 14) & ~built
def share(m, x, z, r):
    u, v = pix(x, z); k = int(r / 0.435); u, v = int(u), int(v)
    s = m[max(0, v - k):v + k + 1, max(0, u - k):u + k + 1]; return s.mean() if s.size else 0
if STICK: wood = green & (lum < 118) & (lum > 14)   # qui il bosco è di foglia chiara, e chiude quasi tutto
rng = np.random.default_rng(7); trees = []
for _ in range(getattr(K, "TRIES", 60000)):
    x, z = rng.uniform(*K.TREES[0]), rng.uniform(*K.TREES[1]); d = near((x, z))
    if d > 75: continue
    i = int(np.argmin(np.hypot(C[:, 0] - x, C[:, 1] - z))); off = (np.array([x, z]) - C[i]) @ N[i]
    if -half[i, 0] - 1.6 < off < half[i, 1] + 1.6 or (STICK and d < 13): continue   # al Parterre i filari si mettono a mano
    r = 2.0 if share(wood, x, z, 2.6) > 0.8 else 1.4
    if share(wood, x, z, r) < 0.72 or share(built, x, z, 1.2) > 0: continue
    if any(math.hypot(x - a, z - b) < (4.6 if d < 30 else 6.5) for a, b, _ in trees): continue
    trees.append((x, z, r))
# Le chiome sul viale: una ogni 6 metri per parte dove la foto le mostra; 2 se coprono anche la strada, che lì è una galleria.
crowns, SLIP = [], -4                     # al Parterre la foto è spostata di quattro metri verso monte
if STICK:
    for i in range(6, next(k for k in range(len(C)) if half[k, 0] > 6.6 and k > 300) - 4, 3):
        cover = lambda d: share(wood, *(C[i] + N[i] * (d + SLIP)), 2.2)
        for side in (-1, 1):
            if cover(side * 7.5) > 0.45: crowns.append([*rel(C[i] + N[i] * side * 8.9), 2 if (cover(side * 2.5) + cover(0)) / 2 > 0.5 else 1])
    print("chiome sul viale", len(crowns), "che chiudono", sum(k[2] == 2 for k in crowns))
lawn = [[1 if share(green, x + SHIFT[0], z + SHIFT[1], 2) > 0.5 else 0 for x in range(K.LAWN[0][0], K.LAWN[0][1] + 1, 4)] for z in range(K.LAWN[1][0], K.LAWN[1][1] + 1, 4)]
print("alberi", len(trees), "negozi", len(NAMES), "strade", len(roads))

# --- Le colline, e il paese che si vede in fondo ---
FAR, FX, FZ = K.HILLS, K.HX, K.HZ
fx, fz = range(FX[0], FX[1] + 1, FAR), range(FZ[0], FZ[1] + 1, FAR)
hills = [[round(around(x + SHIFT[0], z + SHIFT[1], 60) - BASE) for x in fx] for z in fz]
faraway = [] if STICK else osm(f"{DATA}/paese.osm")[1]; old = []
for _, t, p in faraway:
    if "building" not in t or len(p) < 4: continue
    a = area(p[:-1]); x, z = np.mean(p[:-1], 0)
    if a < 90: continue
    i = max(range(len(p) - 1), key=lambda i: math.dist(p[i], p[i + 1])); turn = math.atan2(-(p[i + 1][1] - p[i][1]), p[i + 1][0] - p[i][0]); long = min(40, math.dist(p[i], p[i + 1]))
    try: h = float(t.get("height", "10").split()[0])
    except ValueError: h = 10
    old.append((round(x - SHIFT[0]), round(z - SHIFT[1]), round(dem(x, z) - BASE), round(long), round(min(40, max(6, a / long))), round(h), round(turn % math.pi, 1)))
old = sorted(old, key=lambda o: -o[3] * o[4])[:460]
print("in fondo", K.FAR, len(old))

# --- Scrittura ---
flat = lambda a: json.dumps(a, separators=(",", ":"), ensure_ascii=False)
rows = lambda a: "[\n" + "".join(f"  {flat(r)},\n" for r in a) + "]"
many = lambda a, n=14: "[\n" + "".join("  " + ",".join(flat(x) for x in a[i:i + n]) + ",\n" for i in range(0, len(a), n)) + "]"
NOTE = """/**
 * %s
 * Fatto da `kart-pipeline/pista.py`: non modificarlo a mano. Strade, case e negozi da OpenStreetMap (© OpenStreetMap
 * contributors, ODbL), quote da Mapterhorn (© Mapterhorn). Metri: x verso est, z verso sud, origine in mezzo al giro.
 */
"""
os.makedirs(OUT, exist_ok=True)
with open(f"{OUT}/pista.ts", "w") as f:
    f.write(NOTE % getattr(K, "TITLE", f"Il giro di {K.NAME}: dove passa la pista e quanto è larga."))
    f.write("type Row = readonly number[];\n/** Un punto ogni due metri circa: x, z, quanto c'è a sinistra e a destra, e a destra fino a dove arriva la carreggiata senza contare le rotatorie. */\n")
    f.write("export const LINE: readonly Row[] = " + many([[*[round(v, 2) for v in C[i] - SHIFT], *[round(v, 1) for v in half[i]], round(main[i, 1], 1)] for i in range(len(C))], 6) + ";\n")
    f.write("/** Le isole delle rotatorie: x, z, raggio, bordo esterno. */\nexport const ISLANDS: readonly Row[] = " + flat([[round(x - SHIFT[0], 1), round(z - SHIFT[1], 1), r, o] for x, z, r, o in ROUNDS]) + ";\n")
    f.write(f"/** Le quote in centimetri sopra il traguardo: una ogni `step` metri, una riga per ogni z. */\nexport const GROUND: {{ readonly x: number; readonly z: number; readonly step: number; readonly rows: readonly Row[] }} = {{ x: {GX[0]}, z: {GZ[0]}, step: {GRID}, rows: {rows(heights)} }};\n")
    if STICK: f.write("/** La quota della strada in ogni punto, in centimetri sopra il traguardo: il viale è in piano da un lato all'altro. */\nexport const PROFILE: readonly number[] = " + many(profile, 30) + ";\n")
    f.write("/** Da che metro del giro comincia ogni via. */\nexport const STREETS: readonly (readonly [number, string])[] = " + flat(streets) + ";\n")
with open(f"{OUT}/paese.ts", "w") as f:
    f.write(NOTE % f"{K.AROUND} attorno alla pista, e {K.FAR}: serve solo a chi disegna. Alberi e prati ricavati da Esri World Imagery.")
    f.write("type Row = readonly number[];\n/** Altezza e pianta, x e z di fila. */\nexport const HOUSES: readonly Row[] = " + many([[h, *[v for q in p for v in q]] for h, p, _, _ in town], 4) + ";\n")
    f.write("/** Il tetto di ogni casa, nello stesso ordine: a, b, c tegole dalle più chiare alle più scure, p piano chiaro, g piano grigio o lamiera. */\nexport const ROOFS = " + flat(roofs) + ";\n")
    f.write("/** Larghezza e percorso, x e z di fila. */\nexport const ROADS: readonly Row[] = " + many([[w, *[v for q in p for v in q]] for w, p in roads], 4) + ";\n")
    if rampart: f.write("/** Le mura, x e z di fila: un pezzo per riga. */\nexport const RAMPART: readonly Row[] = " + many([[v for q in l for v in rel(q)] for l in rampart if min(near(q) for q in l) < 200], 1) + ";\n")
    f.write("/** Nome, cos'è, x, z. */\nexport const SHOPS: readonly (readonly [string, string, number, number])[] = " + many(list(NAMES.values()), 3) + ";\n")
    f.write("/** x, z, quanto è grande. */\nexport const TREES: readonly Row[] = " + many([[*rel(t), t[2]] for t in trees]) + ";\n")
    if STICK: f.write("/** Le chiome lungo il viale: x, z, e 2 se arrivano a coprire la strada, 1 se no. */\nexport const CROWNS: readonly Row[] = " + many(crowns) + ";\n")
    f.write("/** Dove c'è verde: una casella ogni 4 metri da `x`, `z`. */\nexport const LAWN: { readonly x: number; readonly z: number; readonly rows: readonly string[] } = { " + f"x: {K.LAWN[0][0]}, z: {K.LAWN[1][0]}, rows: " + rows(["".join(map(str, r)) for r in lawn]) + " };\n")
    f.write(f"/** Le colline, in metri sopra il traguardo. */\nexport const HILLS: {{ readonly x: number; readonly z: number; readonly step: number; readonly rows: readonly Row[] }} = {{ x: {FX[0]}, z: {FZ[0]}, step: {FAR}, rows: {rows(hills)} }};\n")
    f.write("/** Le case del paese in fondo: x, z, quota, lunga, larga, alta, girata. */\nexport const SKYLINE: readonly Row[] = " + many(old, 10) + ";\n")

if len(sys.argv) > 3:
    im = AER.resize((AER.width * 2, AER.height * 2)); d = ImageDraw.Draw(im); P = lambda q: tuple(2 * v for v in pix(*q))
    for h, p, _, _ in town: d.polygon([P((x + SHIFT[0], z + SHIFT[1])) for x, z in p], outline=(255, 220, 0))
    for _, p in clash: d.polygon([P(q) for q in p], outline=(255, 0, 0), width=4)
    for s, j in ((-1, 0), (1, 1)): d.line([P(c + s * n * h[j]) for c, n, h in zip(C, N, half)], fill=(255, 60, 60), width=3)
    d.line([P(c) for c in C], fill=(0, 255, 255), width=2)
    for x, z, r in trees: u, v = P((x, z)); d.ellipse((u - 7, v - 7, u + 7, v + 7), outline=(120, 255, 120), width=2)
    for i in range(0, len(C), 50): d.text(P(C[i]), str(i * 2), fill=(255, 255, 255))
    im.save(sys.argv[3])
