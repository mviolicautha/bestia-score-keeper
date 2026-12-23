"""
Ultimi due pezzi del catalogo: capelli lunghi e occhiali da sole neri (unità della testa, assi dell'app con P()).

  blender -b -t 4 --factory-startup -P ultimi_pezzi.py -- <cartella-uscita> <cartella-anteprime|-> [pezzo …]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import capelli_occhiali as K  # noqa: E402
import lib  # noqa: E402
from capelli_occhiali import BRUNO, DY, Cute, chioma, ciocca, cos, mix, rad, sin  # noqa: E402
from lib import *  # noqa: E402,F403

# Le spalle, viste dalla testa che gira fino a 46°, arrivano a y = -0,47 sui lati; la schiena sporge fino a z = -0,62.
# Le punte si fermano sopra le spalle e sono lunghe solo dove cadono dietro, più in fuori della schiena.
PUNTE = [(100, -0.435), (125, -0.475), (150, -0.62), (180, -0.74)]
RAGGIO = [(-0.76, 0.665), (-0.60, 0.63), (-0.45, 0.555), (-0.30, 0.485), (-0.12, 0.435), (0.10, 0.415), (0.3, 0.40)]


def hair_long(skin):
    """Riga di lato, onda che gira sulla fronte e si infila dietro l'orecchio, lunghezze dietro fino alle spalle."""
    S = Cute(skin)

    def cade(az, y, out=0.0):
        """Punto della tenda di capelli a quell'angolo e altezza, sempre fuori dalla nuca."""
        r = lerp_table(RAGGIO, y) + out
        p = P(sin(rad(az)) * r, y, -0.04 + cos(rad(az)) * r)
        d = p - K.C0
        need = (S.ray(d) - K.C0).length + 0.05 + out
        return p if d.length > need else K.C0 + d.normalized() * need

    fine = lambda az: lerp_table(PUNTE, abs((az + 180) % 360 - 180))
    parts = [S.cuffia(lambda az, el: 0.03 + 0.085 * smoothstep(35, 80, el), BRUNO, U=48, V=6)]

    def L(pts, w, t, k, **kw):
        parts.append(ciocca([p if isinstance(p, Vector) else P(*p) for p in pts], w, t, BRUNO, seed=k, **{"n": 13, "m": 8, "fat": 0.45, "tip": 3.2, **kw}))

    # Tenda: sotto, una fila scura che chiude; sopra, ciocche dal vertice alle punte.
    for i in range(10):
        az = 109 + i * (142 / 9)
        e = fine(az) + 0.03
        L([S(az, 14, 0.015), cade(az, -0.02, -0.03), cade(az, -0.22, -0.035), cade(az + 2 * sin(i * 2.1), e, -0.04)], 0.10, 0.026, 40 + i, n=8, m=6, root=0.8, fat=0.8, tip=6, tono=0.26)
    for i in range(6):
        az = 132 + i * 19.2
        j = sin(i * 2.7 + 1)
        e = fine(az) - 0.012 * j
        L([S(az, 88, 0.03), S(az - 2 * j, 60, 0.135), S(az, 18, 0.085), cade(az + j, -0.10, 0.012), cade(az - 2 * j, -0.30, 0.012), cade(az + 3 * j, e, 0.012)], 0.112, 0.044, 60 + i, n=17, root=0.55, fat=0.84, tip=7, tono=0.47 + 0.06 * j)

    # Onda grande dalla riga (x = -0,2): sale, gira e scende sulla tempia, davanti all'orecchio.
    L([(-0.20, 0.42, 0.17), (-0.13, 0.55, 0.23), (0.00, 0.60, 0.265), (0.14, 0.53, 0.275), (0.26, 0.40, 0.245), (0.345, 0.25, 0.17), (0.40, 0.12, 0.08), (0.425, 0.02, -0.01)], 0.095, 0.055, 1, n=18, m=12, tono=0.58)
    L([(-0.20, 0.47, 0.09), (-0.12, 0.62, 0.13), (0.02, 0.645, 0.16), (0.17, 0.56, 0.17), (0.29, 0.42, 0.14), (0.375, 0.26, 0.07), (0.415, 0.10, -0.03), cade(108, -0.08, 0.01)], 0.10, 0.055, 2, n=18, m=12, tono=0.52)
    L([(-0.19, 0.50, -0.01), (-0.09, 0.64, 0.01), (0.06, 0.645, 0.03), (0.21, 0.55, 0.03), (0.33, 0.39, 0.00), (0.395, 0.22, -0.07), cade(108, 0.02, 0.01), cade(108, -0.20, 0.01), cade(106, fine(106), 0.015)], 0.10, 0.05, 3, n=20, m=10, fat=0.75, tip=6, tono=0.47)
    L([(-0.15, 0.51, -0.11), (-0.04, 0.62, -0.12), (0.10, 0.60, -0.12), (0.24, 0.49, -0.13), (0.345, 0.32, -0.16), cade(120, 0.12, 0.018), cade(119, -0.12, 0.018), cade(119, fine(119), 0.02)], 0.10, 0.048, 4, n=17, fat=0.75, tip=6, tono=0.53)
    L([(-0.12, 0.49, -0.19), (0.00, 0.605, -0.21), (0.13, 0.575, -0.22), (0.24, 0.45, -0.235), (0.315, 0.29, -0.26), cade(127, 0.10, 0.012), cade(126, -0.08, -0.03)], 0.10, 0.046, 11, n=17, fat=0.75, tip=6, tono=0.46)
    # Riccioli bassi dell'attaccatura, sotto l'onda.
    L([(-0.10, 0.360, 0.20), (-0.095, 0.44, 0.285), (-0.01, 0.465, 0.305), (0.08, 0.425, 0.305), (0.15, 0.345, 0.275)], 0.076, 0.040, 5, n=10, m=10, root=0.5, tono=0.42)
    L([(-0.195, 0.365, 0.16), (-0.20, 0.44, 0.24), (-0.13, 0.465, 0.275), (-0.05, 0.42, 0.295), (-0.02, 0.352, 0.28)], 0.070, 0.038, 6, n=10, m=10, root=0.5, tono=0.50)
    # Dall'altra parte della riga: pettinati indietro, sopra e dietro l'orecchio.
    L([(-0.19, 0.40, 0.18), (-0.25, 0.44, 0.185), (-0.315, 0.35, 0.16), (-0.355, 0.22, 0.10), (-0.385, 0.11, 0.02), (-0.405, 0.03, -0.07)], 0.075, 0.042, 7, tono=0.55)
    L([(-0.20, 0.45, 0.10), (-0.28, 0.48, 0.10), (-0.355, 0.36, 0.07), (-0.395, 0.21, 0.00), cade(-107, 0.04, 0.01), cade(-107, -0.18, 0.01), cade(-105, fine(105), 0.015)], 0.09, 0.046, 8, n=17, m=10, fat=0.75, tip=6, tono=0.48)
    L([(-0.18, 0.49, 0.00), (-0.27, 0.50, -0.02), (-0.355, 0.37, -0.05), (-0.395, 0.22, -0.10), cade(-116, 0.03, 0.012), cade(-117, -0.18, 0.012), cade(-115, fine(115), 0.02)], 0.095, 0.046, 9, n=16, fat=0.75, tip=6, tono=0.54)
    L([(-0.15, 0.51, -0.10), (-0.24, 0.50, -0.13), (-0.325, 0.36, -0.17), cade(-126, 0.12, 0.012), cade(-125, -0.08, -0.03)], 0.09, 0.042, 10, fat=0.75, tip=6, tono=0.46)
    for s in (-1, 1):
        # Basetta e ciocca sottile che scappa in fuori.
        L([(s * 0.27, 0.32, 0.11), (s * 0.31, 0.24, 0.12), (s * 0.325, 0.15, 0.10), (s * 0.315, 0.05, 0.06), (s * 0.31, -0.05, 0.045)], 0.052, 0.026, 20 + s, n=9, fat=0.3, tip=1.6, tono=0.38)
        L([cade(s * 102, 0.02, 0.0), cade(s * 101, -0.14, 0.015), cade(s * 100, -0.29, 0.03), cade(s * 99, -0.42, 0.06)], 0.026, 0.018, 30 + s, n=10, m=6, root=0.6, tono=0.56)
    return [chioma("capelli", parts, 0.5)]


def glasses_sun_black(skin):
    """Da sole classici: acetato nero spesso, sopracciglio dritto con gli angoli in su, lenti scure."""
    z = lambda x: K.zlente(x, 0.432)
    ace = material("acetato_nero", 0.24)
    forma = [(-0.108, 0.058), (-0.055, 0.074), (0.02, 0.080), (0.090, 0.080), (0.128, 0.058), (0.126, 0.004), (0.104, -0.056), (0.056, -0.092), (-0.008, -0.099), (-0.064, -0.080), (-0.098, -0.032), (-0.114, 0.018)]
    sec = [(-0.009, -0.011), (-0.011, 0.003), (-0.007, 0.012), (0.009, 0.014), (0.015, 0.008), (0.016, -0.004), (0.011, -0.012)]
    parti, lenti = [], []
    for s in (-1, 1):
        out = K.chiusa([(s * (x + 0.176), y + 0.004 + DY) for x, y in forma], 60)
        righe = []
        for (x, y), (nx, ny) in zip(out, K.normali(out)):
            # Più spessa in alto e verso l'angolo esterno.
            g = 1 + 0.75 * smoothstep(0.1, 0.9, ny) + 0.35 * smoothstep(0.2, 0.9, s * nx)
            righe.append([P(x + nx * e * (g if e > 0 else 1), y + ny * e * (g if e > 0 else 1), z(x) + f) for e, f in sec])
        parti.append(grid(righe, close_u=True, close_v=True))
        cx, cy = s * 0.180, DY
        lenti.append(K.vetro([(cx + (x - cx) * 0.97, cy + (y - cy) * 0.97) for x, y in out], z, 0.014))
        # Angolo in alto e stanghetta larga.
        parti.append(K.listello([(s * 0.294, 0.076 + DY, z(0.294) - 0.002), (s * 0.312, 0.079 + DY, z(0.312) - 0.006), (s * 0.328, 0.078 + DY, z(0.328) - 0.014), (s * 0.341, 0.074 + DY, z(0.335) - 0.040)], lambda t: 0.024 + 0.006 * sin(t * math.pi), 0.023, base=-0.009))
        parti.append(tube([P(s * 0.334, 0.074 + DY, z(0.33) - 0.018), P(s * 0.339, 0.068 + DY, 0.28), P(s * 0.339, 0.052, 0.08), P(s * 0.341, 0.062, -0.03), P(s * 0.336, 0.030, -0.10), P(s * 0.322, -0.06, -0.145)], lambda t: 0.027 - 0.014 * smoothstep(0, 0.6, t), n=24, sides=8, flat=0.40, normal=P(1, 0, 0)))
    parti.append(K.listello([(x, y + DY, 0.431 + 0.004 * (1 - abs(x) / 0.09)) for x, y in ((-0.070, 0.056), (-0.050, 0.059), (-0.025, 0.061), (0, 0.062), (0.025, 0.061), (0.050, 0.059), (0.070, 0.056))], lambda t: 0.015 + 0.007 * abs(2 * t - 1) ** 1.6, 0.024, base=-0.010))
    f = paint(add("montatura", merge(*parti), ace), "#1b1a1f")
    alto, basso = srgb("#0a0809"), srgb("#2a1c1b")

    def tinta(c, n):
        # Sfumatura verso il basso e un riflesso morbido in alto.
        s = 1 if c.x > 0 else -1
        x, y = c.x - s * 0.176, c.y - DY
        g = smoothstep(1.0, 0.0, math.hypot((x + 0.045) / 0.075, (y - 0.050) / 0.050)) * 0.22
        return mix(mix(alto, basso, smoothstep(0.05, -0.10, y)), srgb("#9a9298"), g)

    return [f, paint(add("lenti", merge(*lenti), material("vetro_scuro", 0.10, 0, 0.955)), tinta)]


PIECES = {f.__name__: f for f in (hair_long, glasses_sun_black)}
_vista = K._preview


def _anteprima(path, centre, size, *a, **k):
    n = os.path.basename(path)
    if n == "tutti":
        return
    corpo = []
    if n == "hair_long":
        centre, size, k = (0, -0.02, 0), 1.6, {"angles": (0, 40, 90, 180), "res": 700}
        corpo = load("body_base")
        m = (Matrix.Translation(P(*HEAD_AT)) @ Matrix.Scale(HEAD_SCALE, 4)).inverted()
        for o in corpo:
            if not o.parent:
                o.matrix_world = m @ o.matrix_world
        bpy.context.view_layer.update()
    else:
        centre, size = (0, 0.02, 0), 1.0
    _vista(path, centre, size, *a, **k)
    for o in corpo:
        bpy.data.objects.remove(o)


lib.preview = _anteprima

if __name__ == "__main__":
    run_testa(PIECES)
