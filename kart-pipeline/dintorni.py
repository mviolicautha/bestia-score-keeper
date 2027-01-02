"""
Quello che si vede oltre le case della pista: il paese intorno, i campi e i monti veri all'orizzonte.

    python dintorni.py <camucia|cortona|parterre> <cartella dei dati>

Va lanciato dopo pista.py (ne riusa posizione e quote). Nella cartella servono (vedi README.md): dintorni/*.osm, larga/*.jpg,
quote/*.webp, orizzonte/*.webp. Scrive ../bestia-web/src/kart/<pista>/dintorni.ts.
"""
import glob, io, json, math, os, re, sys, contextlib
import numpy as np
from PIL import Image

src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "pista.py")).read()
with contextlib.redirect_stdout(io.StringIO()):
    exec(compile(src[:src.index("# --- Strade, parchi, negozi ---")], "pista.py", "exec"))   # geometria, quote e case vicine, senza scrivere niente

# --- Il terreno intorno: una quota ogni 40 metri ---
SIDE, CELL = 1400, 40
grid = range(-SIDE, SIDE + 1, CELL)
land = [[round((around(x + SHIFT[0], z + SHIFT[1], 28) - BASE) * 10) for x in grid] for z in grid]

# --- Case lontane: lunghe, larghe, alte e girate come le vere ---
near_town = {id(p) for _, p, _, _ in town}; far_houses, roads, seen = [], [], set()
KEEP = {"primary": 9, "secondary": 8, "tertiary": 7, "residential": 6, "unclassified": 5}
inside = lambda x, z: abs(x - SHIFT[0]) < SIDE - 15 and abs(z - SHIFT[1]) < SIDE - 15
for f in sorted(glob.glob(f"{DATA}/dintorni/*.osm")):
    for w, t, p in osm(f, getattr(K, "WALLED", False))[1]:
        if w in seen or len(p) < 2: continue
        seen.add(w)
        if t.get("highway") in KEEP:
            q = [rel(p[0])] + [rel(b) for a, b in zip(p, p[1:])]; q = [v for i, v in enumerate(q) if i in (0, len(q) - 1) or math.dist(v, q[i - 1]) > 6]
            if any(abs(x) < SIDE and abs(z) < SIDE for x, z in q): roads.append([KEEP[t["highway"]], *[round(v) for a in q for v in a]])
        if "building" not in t or len(p) < 4: continue
        p = p[:-1]; a = area(p); x, z = np.mean(p, 0)
        if a < 70 or not inside(x, z) or min(near(q) for q in p) <= K.NEAR: continue
        i = max(range(len(p)), key=lambda i: math.dist(p[i - 1], p[i])); u, v = p[i - 1], p[i]; turn = math.atan2(-(v[1] - u[1]), v[0] - u[0])
        c, s = math.cos(turn), math.sin(turn); A = [q[0] * c - q[1] * s for q in p]; B = [q[0] * s + q[1] * c for q in p]
        long, deep = max(A) - min(A), max(B) - min(B); k = math.sqrt(min(1, a / (long * deep)))   # le piante a L tornano un rettangolo della stessa area
        try: h = float(t.get("height", "7").split()[0])
        except ValueError: h = 7
        far_houses.append([round(x - SHIFT[0]), round(z - SHIFT[1]), round(long * k), max(4, round(deep * k)), round(max(3, h)), round(turn % math.pi, 2)])
print("case lontane", len(far_houses), "strade", len(roads))

# --- Campi, prati e boschi dalla foto aerea: una lettera ogni 14 metri ---
Z16 = 2 ** 16; pics = {tuple(map(int, re.findall(r"(\d+)_(\d+)\.jpg", f)[0])): f for f in glob.glob(f"{DATA}/larga/*.jpg")}
AX, AY = min(k[0] for k in pics), min(k[1] for k in pics); AER = Image.new("RGB", ((max(k[0] for k in pics) - AX + 1) * 256, (max(k[1] for k in pics) - AY + 1) * 256))
for (x, y), f in pics.items(): AER.paste(Image.open(f), ((x - AX) * 256, (y - AY) * 256))
px = np.asarray(AER).astype(float); TILE = 14
def letter(x, z):
    la, lo = ll(x + SHIFT[0], z + SHIFT[1]); u = ((lo + 180) / 360 * Z16 - AX) * 256; v = ((1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * Z16 - AY) * 256
    k = px[max(0, int(v) - 3):int(v) + 4, max(0, int(u) - 3):int(u) + 4].reshape(-1, 3)
    if not len(k): return "g"
    r, g, b = np.median(k, 0); lum = (r + g + b) / 3
    wide = px[max(0, int(v) - 5):int(v) + 6, max(0, int(u) - 5):int(u) + 6].mean(2)
    if g >= r * 0.99 and g > b * 1.04 and lum < 80 and wide.std() > 12: return "w"     # bosco e filari: scuri e ruvidi
    if g > r * 1.12 and g > b * 1.1 and lum < 74: return "d"                          # grano verde: scuro e liscio
    if g > r * 1.01 and g > b * 1.06: return "g"                               # prato
    if r > b * 1.22: return "y" if lum > 125 else "b"                          # stoppie, arato
    return "u" if lum > 105 else "b"
field = ["".join(letter(x, z) for x in range(-SIDE, SIDE, TILE)) for z in range(-SIDE, SIDE, TILE)]
from collections import Counter; print("campi", Counter("".join(field)))

# --- I monti all'orizzonte: per ogni direzione, quanto si alzano sopra l'occhio (curvatura della terra compresa) ---
Z8 = 256; far = {tuple(map(int, re.findall(r"_(\d+)_(\d+)\.webp", f)[0])): f for f in glob.glob(f"{DATA}/orizzonte/*.webp")}
HX, HY = min(k[0] for k in far), min(k[1] for k in far); BIG = np.zeros((1536, 1536))
for (x, y), f in far.items():
    a = np.asarray(Image.open(f).convert("RGB")).astype(float); BIG[(y - HY) * 512:(y - HY + 1) * 512, (x - HX) * 512:(x - HX + 1) * 512] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
LA, LO = ll(*SHIFT); STEPS, BANDS = 480, ((2800, 9000), (9000, 20000), (20000, 38000), (38000, 85000)); eye = BASE + 3; horizon = []
def high(bearing, r):
    a = r / 6371000; la1 = math.radians(LA); la = math.asin(math.sin(la1) * np.cos(a) + math.cos(la1) * np.sin(a) * math.cos(bearing)) if np.isscalar(r) else np.arcsin(math.sin(la1) * np.cos(a) + math.cos(la1) * np.sin(a) * math.cos(bearing))
    lo = math.radians(LO) + np.arctan2(math.sin(bearing) * np.sin(a) * math.cos(la1), np.cos(a) - math.sin(la1) * np.sin(la))
    u = ((np.degrees(lo) + 180) / 360 * Z8 - HX) * 512; v = ((1 - np.arcsinh(np.tan(la)) / math.pi) / 2 * Z8 - HY) * 512
    return BIG[np.clip(v, 0, 1535).astype(int), np.clip(u, 0, 1535).astype(int)]
best = (0, 0, 0)
for lo_, hi_ in BANDS:
    r = np.arange(lo_, hi_, 150.0); row = []
    for i in range(STEPS):
        b = i / STEPS * 2 * math.pi; h = high(b, r); e = (h - eye - r * r / 2 / 6371000 * 0.87) / r; j = int(np.argmax(e)); row.append(round(float(e[j]) * 10000))
        if lo_ >= 20000 and e[j] > best[0] and 90 < math.degrees(b) < 300: best = (float(e[j]), math.degrees(b), r[j], h[j])
    horizon.append([round((row[i - 1] + 2 * row[i] + row[(i + 1) % STEPS]) / 4) for i in range(STEPS)])
print("monti", [(min(h), max(h)) for h in horizon], "il più alto a sud", best)

# --- Un lago, se da lì si vede: per ogni direzione dove comincia e dove finisce lo specchio d'acqua ---
lake = []
if hasattr(K, "LAKE"):
    level_, (from_, to_), (r0, r1) = K.LAKE; r = np.arange(3000, r1, 120.0)
    for i in range(STEPS):
        if not from_ <= i / STEPS * 360 <= to_: continue
        h = high(i / STEPS * 2 * math.pi, r); e = (h - eye - r * r / 2 / 6371000 * 0.87) / r
        wet = (abs(h - level_) < 1.5) & (r > r0) & (e >= np.maximum.accumulate(e) - 1e-5)
        if wet.sum() > 5: lake.append([i, round(float(e[wet].min()) * 10000), round(float(e[wet].max()) * 10000)])
    print("lago", lake)

flat = lambda a: json.dumps(a, separators=(",", ":"), ensure_ascii=False)
rows = lambda a: "[\n" + "".join(f"  {flat(r)},\n" for r in a) + "]"
many = lambda a, n: "[\n" + "".join("  " + ",".join(flat(x) for x in a[i:i + n]) + ",\n" for i in range(0, len(a), n)) + "]"
with open(f"{OUT}/dintorni.ts", "w") as f:
    f.write("""/**
 * Intorno a %s: il resto del paese, i campi e i monti all'orizzonte. Serve solo a chi disegna.
 * Fatto da `kart-pipeline/dintorni.py`: non modificarlo a mano. Case e strade da OpenStreetMap (© OpenStreetMap contributors,
 * ODbL), quote da Mapterhorn (© Mapterhorn), campi ricavati da Esri World Imagery. Metri: x verso est, z verso sud.
 */
type Row = readonly number[];
""" % K.NAME)
    f.write(f"/** Il terreno, in decimetri sopra il traguardo: un quadrato da -side a side, una quota ogni `step` metri. */\nexport const AROUND: {{ readonly side: number; readonly step: number; readonly rows: readonly Row[] }} = {{ side: {SIDE}, step: {CELL}, rows: {rows(land)} }};\n")
    f.write(f"/** Cosa c'è per terra, una lettera ogni 14 metri: w alberi, d grano verde, g prato, y stoppie, b arato, u paese. */\nexport const FIELDS: readonly string[] = {rows(field)};\n")
    f.write("/** x, z, lunga, larga, alta, girata. */\nexport const FAR_HOUSES: readonly Row[] = " + many(far_houses, 12) + ";\n")
    f.write("/** Larghezza e percorso, x e z di fila. */\nexport const FAR_ROADS: readonly Row[] = " + many(roads, 6) + ";\n")
    if lake: f.write("/** Il lago: in che direzione (come i monti), e tra che altezze sotto l'orizzonte si vede. */\nexport const LAKE: readonly Row[] = " + flat(lake) + ";\n")
    f.write("/** I monti, dal più vicino al più lontano: quanto si alzano sull'orizzonte, in decimillesimi, girando da nord verso est. */\nexport const MOUNTAINS: readonly Row[] = " + rows(horizon) + ";\n")
