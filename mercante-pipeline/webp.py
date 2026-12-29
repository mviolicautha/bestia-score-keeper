"""Converte i PNG delle carte per l'app: python webp.py <cartella dei PNG> <bestia-web/public/mercante>."""
import glob, os, sys
from PIL import Image

src, out = sys.argv[1:]
os.makedirs(os.path.join(out, "s"), exist_ok=True)
for f in sorted(glob.glob(os.path.join(src, "[0-9][0-9].png"))):
    name = os.path.basename(f)[:2] + ".webp"
    im = Image.open(f).convert("RGB")
    im.save(os.path.join(out, name), quality=84, method=6)
    im.resize((180, 240), Image.LANCZOS).save(os.path.join(out, "s", name), quality=82, method=6)
