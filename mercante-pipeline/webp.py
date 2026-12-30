"""Converte le carte e i dorsi per l'app: python webp.py <cartella dei PNG> <bestia-web/public/mercante/stampa>.
Incise: 900×1440. Semplificate, per telefono, tavolo 3D e tabelloni: 400×640, nella cartella s.
Rifà solo le immagini più vecchie del loro PNG."""
import glob, os, re, sys
from concurrent.futures import ProcessPoolExecutor
from PIL import Image

def jobs(src, out):
    for f in sorted(glob.glob(os.path.join(src, "*.png"))):
        m = re.fullmatch(r"(s_)?(?:card_(\d\d)|(dorso-\w+))\.png", os.path.basename(f))
        if not m or not (m[1] or m[2]): continue
        to = os.path.join(out, "s" if m[1] else "", (m[2] or m[3]) + ".webp")
        if not os.path.exists(to) or os.path.getmtime(to) < os.path.getmtime(f): yield f, to, *(((400, 640), 76) if m[1] else ((900, 1440), 76))

def put(job):
    png, to, size, q = job
    try: im = Image.open(png).convert("RGBA")
    except OSError: return png  # in stampa proprio adesso
    im.resize(size, Image.LANCZOS).save(to, quality=q, alpha_quality=80, method=6)

if __name__ == "__main__":
    src, out = sys.argv[1:]
    os.makedirs(os.path.join(out, "s"), exist_ok=True)
    with ProcessPoolExecutor(4) as pool: done = list(pool.map(put, jobs(src, out)))
    print(done.count(None), "immagini fatte; da rifare:", [f for f in done if f])
