# I dati di Camucia

Scrivono `src/sparatutto/mappe/camucia-dati.ts`, che è già nel repo: servono solo per rifarlo (case nuove su OpenStreetMap, un altro pezzo di paese).
Python 3 con `numpy`, `scipy`, `shapely` e `pillow`. Si lanciano da una cartella vuota fuori dal repo, in quest'ordine:

```sh
curl -o a.osm 'https://www.openstreetmap.org/api/0.6/map?bbox=11.962,43.248,11.980,43.268'
curl -o b.osm 'https://www.openstreetmap.org/api/0.6/map?bbox=11.980,43.248,11.998,43.268'
S=/percorso/di/bestia-web/scripts/camucia
python3 $S/tiles.py   # la foto aerea (Esri World Imagery): prati, alberi
python3 $S/gen1.py    # le case
python3 $S/gen2.py    # strade, verde, alberi, macchine, siepi, lampioni
python3 $S/gen3.py    # botteghe, piazza Sergardi, roba da raccogliere, quote (Mapterhorn), e scrive il file
```

Le altezze delle case che OpenStreetMap non dice, le macchine in sosta e i lampioni sono verosimili, non rilevati.
