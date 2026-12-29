"""Rende le carte: python build.py <cartella> [--draft] [numeri…]  (richiede il modulo bpy, Python 3.13)."""
import importlib, os, sys, time, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
SCENES = {}
for f in sorted(os.listdir(os.path.dirname(os.path.abspath(__file__)))):
    if f.startswith("scenes_"):
        m = importlib.import_module(f[:-3])
        SCENES.update(m.A)
if __name__ == "__main__":
    args = sys.argv[1:]
    draft = "--draft" in args
    out, *nums = [a for a in args if a != "--draft"]
    for n in [int(x) for x in nums] or sorted(SCENES):
        t = time.time()
        try:
            lib.reset(n)
            SCENES[n]()
            lib.render(os.path.join(os.path.abspath(out), "%02d.png" % n), *((270, 360, 24) if draft else (540, 720, 110)))
            print("CARTA", n, SCENES[n].__name__, "%.0fs" % (time.time() - t), flush=True)
        except Exception:
            print("ERRORE", n); traceback.print_exc()
