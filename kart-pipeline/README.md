# Da una mappa vera a una pista di Kartmucia

`pista.py` prende la mappa di un paese e ne fa due dei file che il gioco legge, `bestia-web/src/kart/<paese>/pista.ts` (dove
passa la pista, quanto è larga, le quote, le vie) e `paese.ts` (case, tetti, negozi, alberi, strade, colline).
`dintorni.py` fa il terzo, `dintorni.ts`: quello che si vede in fondo alle strade. Non si modificano a mano: si cambiano gli
script e si rifanno. Quello che vale per un paese solo (il giro, i minimi, le eccezioni) sta nel suo file: `camucia.py`,
`cortona.py` o `parterre.py`.

```
pip install numpy pillow
python pista.py <camucia|cortona|parterre> <cartella dei dati> [anteprima.png]
python dintorni.py <camucia|cortona|parterre> <cartella dei dati>
```

## I dati

Non stanno nel repository: si scaricano in una cartella qualunque, una per paese. Per Camucia:

| File | Cos'è | Da dove |
| --- | --- | --- |
| `mappa.osm` | strade, case con le altezze, negozi, parchi | `https://www.openstreetmap.org/api/0.6/map?bbox=11.962,43.250,11.985,43.265` |
| `paese.osm` | le case di Cortona, per lo sfondo | la stessa, `bbox=11.976,43.270,11.997,43.281` |
| `aerea/<x>_<y>.jpg` | la foto dall'alto, zoom 18, x 139790-139795, y 96062-96068: alberi, prati, colore dei tetti | `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/<y>/<x>` |
| `quote/*.webp` | le quote, zoom 12 | `https://tiles.mapterhorn.com/12/<x>/<y>.webp` |
| `dintorni/1-4.osm` | il resto di Camucia e la campagna | come `mappa.osm`, in quattro pezzi: `11.958,43.247,11.976,43.260`, `11.976,43.247,11.994,43.260`, `11.958,43.260,11.976,43.273`, `11.976,43.260,11.994,43.273` |
| `larga/<x>_<y>.jpg` | la foto dall'alto dei campi, zoom 16, x 34944-34951, y 24012-24019 | come `aerea`, `tile/16/<y>/<x>` |
| `orizzonte/8_<x>_<y>.webp` | le quote fino a 85 km, zoom 8, x 135-137, y 92-94 | `https://tiles.mapterhorn.com/8/<x>/<y>.webp` |

Per Cortona gli stessi file, dagli stessi indirizzi, con questi riquadri:

| File | Riquadro |
| --- | --- |
| `mappa.osm` | `bbox=11.976,43.268,11.999,43.281` |
| `paese.osm` (le case di Camucia, per lo sfondo) | `bbox=11.962,43.250,11.985,43.265` |
| `aerea/` | zoom 18, x 139794-139804, y 96046-96056 |
| `quote/` | zoom 12, x 2183-2185, y 1499-1501 |
| `dintorni/1-4.osm` | `11.965,43.260,11.987,43.2735`, `11.987,43.260,12.007,43.2735`, `11.965,43.2735,11.987,43.288`, `11.987,43.2735,12.007,43.288` |
| `larga/` | zoom 16, x 34945-34954, y 24008-24017 |
| `orizzonte/` | come per Camucia |

Per il Parterre gli stessi file (`paese.osm` non serve), con questi riquadri:

| File | Riquadro |
| --- | --- |
| `mappa.osm` | `11.983,43.264,12.004,43.278` |
| `aerea/` | zoom 18, x 139799-139811, y 96049-96058 |
| `quote/` | `12_<x>_<y>.webp`, x 2183-2185, y 1499-1501 |
| `dintorni/1-4.osm` | `11.976,43.257,11.994,43.271`, `11.994,43.257,12.012,43.271`, `11.976,43.271,11.994,43.285`, `11.994,43.271,12.012,43.285` |
| `larga/` | zoom 16, x 34946-34956, y 24008-24018 |
| `orizzonte/` | come Camucia |

## Cosa fa

1. **Il giro.** `ROUTE` sono gli incroci veri con il raggio di ogni curva; da lì un punto ogni due metri.
2. **La larghezza.** La strada è larga quanto lo spazio tra le case, entro un minimo per poterci sorpassare. Dove le case
   stringono troppo, la facciata arretra: lo script stampa quanto (al massimo 2,7 metri).
3. **I negozi.** Quelli con un nome su OpenStreetMap entro 34 metri dalla pista, più pochi altri trovati in elenchi pubblici
   e messi al loro civico (la lista è nello script). Dove un negozio non risulta, nel gioco non c'è nessuna vetrina.
4. **I tetti.** Tegole chiare, vecchie o scure, oppure piani: dal colore della foto dall'alto.
5. **Lo sfondo.** `dintorni.py` aggiunge le case oltre i 150 metri, i campi con il colore della foto e il profilo dei monti
   visto dalla pista (Cetona, Amiata), con la curvatura della terra. Nel gioco i monti sono alti 1,7 volte il vero.

## Cosa fa

1. **Il giro.** `ROUTE` sono gli incroci veri con il raggio di ogni curva; da lì un punto ogni due metri.
2. **La larghezza.** La strada è larga quanto lo spazio tra le case, entro un minimo per poterci sorpassare. Dove le case
   stringono troppo, la facciata arretra: lo script stampa quanto (a Camucia al massimo 2,7 metri). Nel centro di Cortona, dove le
   case sono attaccate, arretra tutta la fila insieme (`PACKED`), e le mura contano come le case (`WALLED`).
3. **I negozi.** Quelli con un nome su OpenStreetMap entro 34 metri dalla pista, più pochi altri trovati in elenchi pubblici
   e messi al loro civico (`MORE`, nel file del paese). Dove un negozio non risulta, nel gioco non c'è nessuna vetrina.
4. **I tetti.** Tegole chiare, vecchie o scure, oppure piani: dal colore della foto dall'alto.
5. **Lo sfondo.** `dintorni.py` aggiunge le case oltre i 150 metri, i campi con il colore della foto e il profilo dei monti
   visto dalla pista (Cetona, Amiata), con la curvatura della terra. Nel gioco i monti sono alti 1,7 volte il vero. Da Cortona si
   vede anche il Trasimeno (`LAKE`).
6. **Le quote.** Salite e discese sono quelle del modello del terreno, solo lisciate (mezzo metro di scarto in media): a Cortona 40 metri di dislivello e
   fino al 28%. Fa eccezione piazza Garibaldi (`FLAT`), un terrazzo in piano che il modello vede in costa.

## Il Parterre

Il Parterre è un bastone: il viale (`AXIS`) si percorre due volte, tenendo la destra, e in fondo a ogni parte si gira attorno a
un'isola (`ROUNDS`): piazzale Garibaldi, la Carbonaia, con il suo obelisco, e uno slargo inventato davanti ai campi da tennis. La
strada è in piano da un bordo all'altro (`PROFILE`), perché il viale è tagliato nel fianco della collina.

Le chiome lungo il viale (`CROWNS`) vengono dalla foto dall'alto, una ogni sei metri per parte, e si sa dove chiudono sopra la
strada. Il fondo è ghiaia, confermato da chi ci va (OpenStreetMap lo segna asfaltato, ma sbaglia). Monumenti e fontana stanno in `bestia-web/src/kart/scena3d/parterre.ts`, disegnati a
mano da foto e articoli; l'Alberone è messo dove la foto mostra una chioma di 25 metri di un'altra specie, a 660 metri.

Una pista nuova vuole un file come `cortona.py`, una voce in `bestia-web/src/kart/piste.ts` (nome, turbo, rampe, casse) e una in
`scena3d/posti.ts` (colori, lampioni, monumenti).

Dati © OpenStreetMap contributors (ODbL), quote © Mapterhorn, foto Esri World Imagery.
