# Da una mappa vera a una pista di Bestia Kart

`pista.py` prende la mappa di un paese e ne fa i due file che il gioco legge, `bestia-web/src/kart/camucia/pista.ts` (dove
passa la pista, quanto è larga, le quote, le vie) e `paese.ts` (case, tetti, negozi, alberi, strade, colline). Non si
modificano a mano: si cambia `pista.py` e si rifanno.

```
pip install numpy pillow
python pista.py <cartella dei dati> [anteprima.png]
```

## I dati

Non stanno nel repository: si scaricano in una cartella qualunque.

| File | Cos'è | Da dove |
| --- | --- | --- |
| `mappa.osm` | strade, case con le altezze, negozi, parchi | `https://www.openstreetmap.org/api/0.6/map?bbox=11.962,43.250,11.985,43.265` |
| `paese.osm` | le case di Cortona, per lo sfondo | la stessa, `bbox=11.976,43.270,11.997,43.281` |
| `aerea/<x>_<y>.jpg` | la foto dall'alto, zoom 18, x 139790-139795, y 96062-96068: alberi, prati, colore dei tetti | `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/<y>/<x>` |
| `quote/*.webp` | le quote, zoom 12 | `https://tiles.mapterhorn.com/12/<x>/<y>.webp` |

## Cosa fa

1. **Il giro.** `ROUTE` sono gli incroci veri con il raggio di ogni curva; da lì un punto ogni due metri.
2. **La larghezza.** La strada è larga quanto lo spazio tra le case, entro un minimo per poterci sorpassare. Dove le case
   stringono troppo, la facciata arretra: lo script stampa quanto (al massimo 2,7 metri).
3. **I negozi.** Quelli con un nome su OpenStreetMap entro 34 metri dalla pista, più pochi altri trovati in elenchi pubblici
   e messi al loro civico (la lista è nello script). Dove un negozio non risulta, nel gioco non c'è nessuna vetrina.
4. **I tetti.** Tegole chiare, vecchie o scure, oppure piani: dal colore della foto dall'alto.

Una pista nuova vuole `LAT0`, `LON0`, `SHIFT`, `ROUTE`, `START`, `ROUNDS` e un'altra cartella d'uscita; turbo, rampe e casse
stanno in `bestia-web/src/kart/pista.ts`.

Dati © OpenStreetMap contributors (ODbL), quote © Mapterhorn, foto Esri World Imagery.
