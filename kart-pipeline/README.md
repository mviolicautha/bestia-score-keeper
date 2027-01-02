# Da una mappa vera a una pista di Kartmucia

`pista.py` prende la mappa di un paese e ne fa i due file che il gioco legge, `bestia-web/src/kart/camucia/pista.ts` (dove
passa la pista, quanto è larga, le quote, le vie) e `paese.ts` (case, tetti, negozi, alberi, strade, colline). Non si
modificano a mano: si cambia `pista.py` e si rifanno. `dintorni.py` fa il terzo, `dintorni.ts`: quello che si vede in fondo
alle strade.

```
pip install numpy pillow
python pista.py <cartella dei dati> [anteprima.png]
python dintorni.py <cartella dei dati>
```

## I dati

Non stanno nel repository: si scaricano in una cartella qualunque.

| File | Cos'è | Da dove |
| --- | --- | --- |
| `mappa.osm` | strade, case con le altezze, negozi, parchi | `https://www.openstreetmap.org/api/0.6/map?bbox=11.962,43.250,11.985,43.265` |
| `paese.osm` | le case di Cortona, per lo sfondo | la stessa, `bbox=11.976,43.270,11.997,43.281` |
| `aerea/<x>_<y>.jpg` | la foto dall'alto, zoom 18, x 139790-139795, y 96062-96068: alberi, prati, colore dei tetti | `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/<y>/<x>` |
| `quote/*.webp` | le quote, zoom 12 | `https://tiles.mapterhorn.com/12/<x>/<y>.webp` |
| `dintorni/1-4.osm` | il resto di Camucia e la campagna | come `mappa.osm`, in quattro pezzi: `11.958,43.247,11.976,43.260`, `11.976,43.247,11.994,43.260`, `11.958,43.260,11.976,43.273`, `11.976,43.260,11.994,43.273` |
| `larga/<x>_<y>.jpg` | la foto dall'alto dei campi, zoom 16, x 34944-34951, y 24012-24019 | come `aerea`, `tile/16/<y>/<x>` |
| `orizzonte/8_<x>_<y>.webp` | le quote fino a 85 km, zoom 8, x 135-137, y 92-94 | `https://tiles.mapterhorn.com/8/<x>/<y>.webp` |

## Cosa fa

1. **Il giro.** `ROUTE` sono gli incroci veri con il raggio di ogni curva; da lì un punto ogni due metri.
2. **La larghezza.** La strada è larga quanto lo spazio tra le case, entro un minimo per poterci sorpassare. Dove le case
   stringono troppo, la facciata arretra: lo script stampa quanto (al massimo 2,7 metri).
3. **I negozi.** Quelli con un nome su OpenStreetMap entro 34 metri dalla pista, più pochi altri trovati in elenchi pubblici
   e messi al loro civico (la lista è nello script). Dove un negozio non risulta, nel gioco non c'è nessuna vetrina.
4. **I tetti.** Tegole chiare, vecchie o scure, oppure piani: dal colore della foto dall'alto.
5. **Lo sfondo.** `dintorni.py` aggiunge le case oltre i 150 metri, i campi con il colore della foto e il profilo dei monti
   visto dalla pista (Cetona, Amiata), con la curvatura della terra. Nel gioco i monti sono alti 1,7 volte il vero.

Una pista nuova vuole `LAT0`, `LON0`, `SHIFT`, `ROUTE`, `START`, `ROUNDS` e un'altra cartella d'uscita; turbo, rampe e casse
stanno in `bestia-web/src/kart/pista.ts`.

Dati © OpenStreetMap contributors (ODbL), quote © Mapterhorn, foto Esri World Imagery.
