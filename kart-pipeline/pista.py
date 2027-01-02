"""
Da una mappa vera a una pista di Kartmucia.

    python pista.py camucia|parterre <cartella dei dati> [anteprima.png]

Nella cartella servono (vedi README.md): mappa.osm, paese.osm (solo Camucia), aerea/*.jpg, quote/*.webp.
Scrive ../bestia-web/src/kart/<pista>/{pista,paese}.ts. Metri: x verso est, z verso sud, origine in mezzo al giro.
"""
import json, math, sys, glob, os, re
import xml.etree.ElementTree as ET
import numpy as np
from PIL import Image, ImageDraw

NAME, DATA = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "bestia-web", "src", "kart", NAME)
STICK = NAME == "parterre"                # un bastone: avanti e indietro sulla stessa strada, con un giro di boa per parte

# --- La pista di Camucia ---------------------------------------------------------------------------------------------
LAT0, LON0 = 43.2575, 11.9735
SHIFT = (215.0, -290.0)
# I vertici del giro (metri da LAT0, LON0) con il raggio della curva: gli stessi incroci di OpenStreetMap.
ROUTE = [
    (279, -145.6, 11), (339.3, -176, 60), (374.1, -199.9, 80), (422.2, -236, 25), (372.2, -277.7, 90), (325.7, -320.5, 90), (275.4, -367.8, 80),
    (247.5, -402.7, 80), (230, -430, 60), (220.5, -448, 15), (87, -438, 60), (65, -435.5, 13), (43.5, -369.8, 80), (11.5, -301, 60), (3.8, -262, 80),
    (-2.5, -200.5, 10.5), (29.9, -226, 60), (109.2, -283.7, 90), (140.4, -305.2, 9.5), (177.4, -262.1, 80), (248.2, -179.9, 90),
]
START = (316, -164)                       # il traguardo
ROUNDS = [(424, -233.8, 9.6, 21.5), (221.2, -456.2, 2.6, 9.5)]   # rotatorie: centro, isola, bordo esterno
WIDE, TIGHT, WALK = 6.2, 4.3, 1.7         # mezza carreggiata: quanto si vuole, il minimo, e il marciapiede che resta
MAP = (-280, -240, 560, 440)              # il rettangolo disegnato da vicino: x, z, largo, alto
GX, GZ, SOFT = (-420, 440), (-420, 400), 28   # quote: fin dove, e su che raggio si lisciano
WOODS, TRIES, SPACED = ((-60, 490), (-520, -95)), 60000, 6.5   # dove si cercano gli alberi
FX, FZ = (-4200, 5000), (-6000, 3000)     # le colline in fondo
TITLE, ABOUT = "Il giro di Camucia: dove passa la pista e quanto è larga.", "Camucia attorno alla pista, e Cortona sulla collina: serve solo a chi disegna."

# --- Il Parterre di Cortona ------------------------------------------------------------------------------------------
if STICK:
    LAT0, LON0, SHIFT = 43.2717, 11.9936, (0.0, 0.0)
    # Il viale dei Giardini Pubblici com'è su OpenStreetMap, da piazza Garibaldi (la Carbonaia) ai campi da tennis.
    AXIS = [(-451, -260), (-430, -266.5), (-400, -267), (-375, -258), (-348.7, -243.5), (-333, -244.3), (-302.6, -247.3), (-284.5, -246.9), (-263.4, -239.4), (-242, -224.5), (-194.1, -211.5), (-146.3, -198.6),
            (-94.1, -185.6), (-66.3, -173.5), (-38.5, -142.4), (12.8, -94.9), (204.7, 51.1), (368.2, 177.3), (455.3, 230)]
    # I giri di boa: centro, isola, bordo esterno. Alla Carbonaia è la rotonda con l'obelisco; quello davanti ai campi da tennis è inventato.
    ROUNDS = [(-467.5, -240, 5, 16.5), (486, 240, 4.5, 16.5)]
    LOOP = 10.8                           # a che distanza dal centro si gira
    START = (-345, -243.7)
    WIDE, TIGHT = 5.6, 5.0
    MAP = (-580, -400, 1180, 780); GX, GZ, SOFT = (-700, 720), (-520, 520), 16
    WOODS, TRIES, SPACED = ((-570, 590), (-390, 370)), 160000, 6.5
    FX, FZ = (-7000, 4500), (-4500, 7000)
    TITLE, ABOUT = "Il Parterre di Cortona, avanti e indietro: dove passa la pista e quanto è larga.", "Cortona attorno al Parterre: serve solo a chi disegna."
STEP = 2.0

MX, MZ = 111320 * math.cos(math.radians(LAT0)), 110574 * 1.00049
xy = lambda la, lo: ((lo - LON0) * MX, -(la - LAT0) * MZ)
ll = lambda x, z: (-z / MZ + LAT0, x / MX + LON0)

def osm(path):
    r = ET.parse(path).getroot()
    tags = lambda e: {t.get("k"): t.get("v") for t in e.iter("tag")}
    nodes = {n.get("id"): (*xy(float(n.get("lat")), float(n.get("lon"))), tags(n)) for n in r.iter("node")}
    ways = [(w.get("id"), tags(w), [nodes[x.get("ref")][:2] for x in w.iter("nd") if x.get("ref") in nodes]) for w in r.iter("way")]
    return nodes, ways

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
    axis = ease(along(np.array(AXIS, float), 0.5), 14, 3)
    def loop(x, z, p):                    # da p attorno al centro, in senso antiorario come in strada, e di nuovo a p
        a = math.atan2(p[1] - z, p[0] - x); open_ = math.acos(LOOP / math.dist(p, (x, z)))
        return [(x + LOOP * math.cos(a - t), z + LOOP * math.sin(a - t)) for t in np.linspace(open_, 2 * math.pi - open_, 120)]
    return axis, np.vstack([axis, loop(*ROUNDS[1][:2], axis[-1]), axis[::-1], loop(*ROUNDS[0][:2], axis[0])])
if STICK:
    AX_, C = stick(); C = resample(smooth(resample(C, 0.5), 6, 3), STEP)
else: C = resample(smooth(resample(rounded(), 0.5), 4, 3), STEP)
def frame():
    t = np.roll(C, -1, 0) - np.roll(C, 1, 0); t /= np.linalg.norm(t, axis=1)[:, None]
    return t, np.stack([-t[:, 1], t[:, 0]], 1)     # a destra di chi corre
T, N = frame()

nodes, ways = osm(f"{DATA}/mappa.osm")
houses = [(t, p[:-1]) for _, t, p in ways if "building" in t and len(p) > 3]
near = lambda p: min(np.hypot(C[:, 0] - p[0], C[:, 1] - p[1]))

# --- Quanto è larga: fino alle case, lasciando il marciapiede ---
walls = [(a, b) for _, p in houses if min(near(q) for q in p) < 40 for a, b in zip(p, p[1:] + p[:1])]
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
GRID = 20
gx, gz = range(GX[0], GX[1] + 1, GRID), range(GZ[0], GZ[1] + 1, GRID)
heights = [[round((around(x + SHIFT[0], z + SHIFT[1], SOFT) - BASE) * 100) for x in gx] for z in gz]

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
            over = main[i, j] + 0.9 - free2(p, C[i], s * N[i])
            if over > most: most, way = over, s * N[i]
    return most, way
def free2(p, o, d):
    a = np.array(p); e = np.roll(a, -1, 0) - a; k = d[0] * e[:, 1] - d[1] * e[:, 0]; k = np.where(abs(k) < 1e-9, 1e-9, k); w = a - o
    t = (w[:, 0] * e[:, 1] - w[:, 1] * e[:, 0]) / k; u = (w[:, 0] * d[1] - w[:, 1] * d[0]) / k; ok = (t > 0) & (u >= 0) & (u <= 1); return t[ok].min() if ok.any() else 99
area = lambda p: abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2
rel = lambda p: (round(p[0] - SHIFT[0], 1), round(p[1] - SHIFT[1], 1))
town, clash = [], []
for t, p in houses:
    d = min(near(q) for q in p)
    if d > 150 or area(p) < (14 if d < 40 else 60) or any(q.get("leisure") == "pitch" and set(r) & set(p) for _, q, r in ways if "leisure" in q): continue
    p = simple(p)
    for _ in range(3):
        over, way = step_back(p) if d < 25 else (0, None)
        if over <= 0: break
        p = [tuple(np.array(q) + way * (over + 0.02)) for q in p]; clash.append((round(over, 1), p))
    try: h = float(t.get("height", "7").split()[0])
    except ValueError: h = 7
    town.append((round(h, 1), [rel(q) for q in p], d, t))
print("giro", round(len(C) * STEP), "m; case", len(town), "arretrate", [(o, tuple(map(round, p[0]))) for o, p in clash], "larghezza", main.sum(1).min().round(1), main.sum(1).max().round(1), "quote", min(map(min, heights)), max(map(max, heights)))

# --- Strade, parchi, negozi ---
WIDTH = {"primary": 8.5, "secondary": 8, "tertiary": 7.5, "residential": 6.5, "unclassified": 5.5, "living_street": 6, "service": 4.5, "track": 3}
roads = [(WIDTH[t["highway"]], [rel(q) for q in p]) for _, t, p in ways if t.get("highway") in WIDTH and min(near(q) for q in p) < 120]
NAMES = {}
for (x, z, t) in nodes.values():
    k = t.get("shop") or t.get("amenity") or t.get("tourism") or t.get("office")
    if k and "name" in t and k not in ("attraction", "parking", "library", "energy_supplier", "driving_school", "drinking_water") and near((x, z)) < 34: NAMES.setdefault(re.sub(r"Caff?e?'?è? ?", "", t["name"]) or t["name"], (t["name"], k, *rel((x, z))))

# Negozi che su OpenStreetMap non hanno il nome: se ne sa solo il genere.
KINDS = {"pastry": "Pasticceria", "bakery": "Panificio", "shoes": "Calzature"}
for (x, z, t) in nodes.values():
    k = t.get("shop")
    if k in KINDS and "name" not in t and near((x, z)) < 27: NAMES[KINDS[k]] = (KINDS[k], k, *rel((x, z)))
# Negozi trovati in elenchi pubblici e foto, con il civico: metri dal traguardo e dalla mezzeria contati sui civici vicini di OpenStreetMap.
for name, k, s, d in [   # solo Camucia
    ("Original Marines", "clothes", 464, 11), ("Rovy Beauty Salon", "beauty", 448, 11), ("Sartoria Silvia", "sewing", 510, -10.5),  # viale Regina Elena 14, 8, 35
    ("Nuccio Hair Stylist", "hairdresser", 1040, 11), ("Alessi", "houseware", 1147, -12),                                       # via XXV Aprile 12/A, 55
    ("La Parrucchieria", "hairdresser", 1172, -11.7), ("Best 4 You", "hairdresser", 142, 24),                                   # via Sandrelli 13, viale Gramsci 65/B
    ("Simone Del Principe", "hairdresser", 352, 10),                                                                            # accanto alla Banca Popolare
] if not STICK else []: i = int(s / STEP) % len(C); NAMES[name] = (name, k, *rel(C[i] + N[i] * d))

# --- In che via si è: la strada con un nome più vicina alla mezzeria ---
named = [(t["name"], np.array(p)) for _, t, p in ways if t.get("highway") in WIDTH and t.get("name")]
def street(i):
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
    streets = [[0, "Parterre"], [round(far(1)[0]), "Campi da tennis"], [round(far(1)[-1]), "Parterre"], [round(far(0)[0]), "Piazza Carbonaia"], [round(far(0)[-1]), "Parterre"]]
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
for _ in range(TRIES):
    x, z = rng.uniform(*WOODS[0]), rng.uniform(*WOODS[1]); d = near((x, z))
    if d > 75: continue
    i = int(np.argmin(np.hypot(C[:, 0] - x, C[:, 1] - z))); off = (np.array([x, z]) - C[i]) @ N[i]
    if -half[i, 0] - 1.6 < off < half[i, 1] + 1.6 or (STICK and d < 13): continue   # al Parterre i filari si mettono a mano
    r = 2.0 if share(wood, x, z, 2.6) > 0.8 else 1.4
    if share(wood, x, z, r) < 0.72 or share(built, x, z, 1.2) > 0: continue
    if any(math.hypot(x - a, z - b) < (4.6 if d < 30 else SPACED) for a, b, _ in trees): continue
    trees.append((x, z, r))
# Le chiome sul viale: una ogni 6 metri per parte dove la foto le mostra; 2 se coprono anche la strada, che lì è una galleria.
crowns, SLIP = [], -4                     # al Parterre la foto è spostata di quattro metri verso monte
if STICK:
    for i in range(6, next(k for k in range(len(C)) if half[k, 0] > 6.6 and k > 300) - 4, 3):
        cover = lambda d: share(wood, *(C[i] + N[i] * (d + SLIP)), 2.2)
        for side in (-1, 1):
            if cover(side * 7.5) > 0.45: crowns.append([*rel(C[i] + N[i] * side * 8.9), 2 if (cover(side * 2.5) + cover(0)) / 2 > 0.5 else 1])
    print("chiome sul viale", len(crowns), "che chiudono", sum(k[2] == 2 for k in crowns))
lawn = [[1 if share(green, x + SHIFT[0], z + SHIFT[1], 2) > 0.5 else 0 for x in range(MAP[0], MAP[0] + MAP[2] + 1, 4)] for z in range(MAP[1], MAP[1] + MAP[3] + 1, 4)]
print("alberi", len(trees), "negozi", len(NAMES), "strade", len(roads))

# --- Cortona e le colline in fondo ---
FAR = 170
fx, fz = range(FX[0], FX[1] + 1, FAR), range(FZ[0], FZ[1] + 1, FAR)
hills = [[round(around(x + SHIFT[0], z + SHIFT[1], 60) - BASE) for x in fx] for z in fz]
cortona = [] if STICK else osm(f"{DATA}/paese.osm")[1]; old = []
for _, t, p in cortona:
    if "building" not in t or len(p) < 4: continue
    a = area(p[:-1]); x, z = np.mean(p[:-1], 0)
    if a < 90: continue
    i = max(range(len(p) - 1), key=lambda i: math.dist(p[i], p[i + 1])); turn = math.atan2(-(p[i + 1][1] - p[i][1]), p[i + 1][0] - p[i][0]); long = min(40, math.dist(p[i], p[i + 1]))
    try: h = float(t.get("height", "10").split()[0])
    except ValueError: h = 10
    old.append((round(x - SHIFT[0]), round(z - SHIFT[1]), round(dem(x, z) - BASE), round(long), round(min(40, max(6, a / long))), round(h), round(turn % math.pi, 1)))
old = sorted(old, key=lambda o: -o[3] * o[4])[:460]
print("Cortona", len(old))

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
    f.write(NOTE % TITLE)
    f.write("type Row = readonly number[];\n/** Un punto ogni due metri circa: x, z, quanto c'è a sinistra e a destra, e a destra fino a dove arriva la carreggiata senza contare le rotatorie. */\n")
    f.write("export const LINE: readonly Row[] = " + many([[*[round(v, 2) for v in C[i] - SHIFT], *[round(v, 1) for v in half[i]], round(main[i, 1], 1)] for i in range(len(C))], 6) + ";\n")
    f.write("/** Le isole delle rotatorie: x, z, raggio, bordo esterno. */\nexport const ISLANDS: readonly Row[] = " + flat([[round(x - SHIFT[0], 1), round(z - SHIFT[1], 1), r, o] for x, z, r, o in ROUNDS]) + ";\n")
    f.write(f"/** Le quote in centimetri sopra il traguardo: una ogni `step` metri, una riga per ogni z. */\nexport const GROUND: {{ readonly x: number; readonly z: number; readonly step: number; readonly rows: readonly Row[] }} = {{ x: {GX[0]}, z: {GZ[0]}, step: {GRID}, rows: {rows(heights)} }};\n")
    if STICK: f.write("/** La quota della strada in ogni punto, in centimetri sopra il traguardo: il viale è in piano da un lato all'altro. */\nexport const PROFILE: readonly number[] = " + many(profile, 30) + ";\n")
    f.write("/** Da che metro del giro comincia ogni via. */\nexport const STREETS: readonly (readonly [number, string])[] = " + flat(streets) + ";\n")
with open(f"{OUT}/paese.ts", "w") as f:
    f.write(NOTE % (ABOUT + " Alberi e prati ricavati da Esri World Imagery."))
    f.write("type Row = readonly number[];\n/** Altezza e pianta, x e z di fila. */\nexport const HOUSES: readonly Row[] = " + many([[h, *[v for q in p for v in q]] for h, p, _, _ in town], 4) + ";\n")
    f.write("/** Il tetto di ogni casa, nello stesso ordine: a, b, c tegole dalle più chiare alle più scure, p piano chiaro, g piano grigio o lamiera. */\nexport const ROOFS = " + flat(roofs) + ";\n")
    f.write("/** Larghezza e percorso, x e z di fila. */\nexport const ROADS: readonly Row[] = " + many([[w, *[v for q in p for v in q]] for w, p in roads], 4) + ";\n")
    f.write("/** Nome, cos'è, x, z. */\nexport const SHOPS: readonly (readonly [string, string, number, number])[] = " + many(list(NAMES.values()), 3) + ";\n")
    f.write("/** x, z, quanto è grande. */\nexport const TREES: readonly Row[] = " + many([[*rel(t), t[2]] for t in trees]) + ";\n")
    if STICK: f.write("/** Le chiome lungo il viale: x, z, e 2 se arrivano a coprire la strada, 1 se no. */\nexport const CROWNS: readonly Row[] = " + many(crowns) + ";\n")
    f.write("/** Dove c'è verde: una casella ogni 4 metri da x " + f"{MAP[0]}, z {MAP[1]}" + ". */\nexport const LAWN: readonly string[] = " + rows(["".join(map(str, r)) for r in lawn]) + ";\n")
    f.write(f"/** Le colline, in metri sopra il traguardo. */\nexport const HILLS: {{ readonly x: number; readonly z: number; readonly step: number; readonly rows: readonly Row[] }} = {{ x: {FX[0]}, z: {FZ[0]}, step: {FAR}, rows: {rows(hills)} }};\n")
    f.write("/** Le case di Cortona: x, z, quota, lunga, larga, alta, girata. */\nexport const CORTONA: readonly Row[] = " + many(old, 10) + ";\n")

if len(sys.argv) > 3:
    im = AER.resize((AER.width * 2, AER.height * 2)); d = ImageDraw.Draw(im); P = lambda q: tuple(2 * v for v in pix(*q))
    for h, p, _, _ in town: d.polygon([P((x + SHIFT[0], z + SHIFT[1])) for x, z in p], outline=(255, 220, 0))
    for _, p in clash: d.polygon([P(q) for q in p], outline=(255, 0, 0), width=4)
    for s, j in ((-1, 0), (1, 1)): d.line([P(c + s * n * h[j]) for c, n, h in zip(C, N, half)], fill=(255, 60, 60), width=3)
    d.line([P(c) for c in C], fill=(0, 255, 255), width=2)
    for x, z, r in trees: u, v = P((x, z)); d.ellipse((u - 7, v - 7, u + 7, v + 7), outline=(120, 255, 120), width=2)
    for i in range(0, len(C), 50): d.text(P(C[i]), str(i * 2), fill=(255, 255, 255))
    im.save(sys.argv[3])
