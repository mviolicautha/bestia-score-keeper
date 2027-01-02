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

I tetti prendono il tipo e la tinta dalla foto aerea; alberi e prati si cercano tenendo conto delle ombre dei palazzi, che da sopra sembrano verdi.
Quello che si riconosce (viale Regina Elena, la rotatoria, piazza Sergardi, la stazione, la chiesa, il Menchetti) è messo a mano in
`src/sparatutto/mappe/camucia-vero.ts`, guardando le foto (anche quelle di massic80 su Mapillary, CC BY-SA 4.0), e ha la precedenza su questi dati.

Le altezze delle case che OpenStreetMap non dice, le macchine in sosta e i lampioni sono verosimili, non rilevati.

## Viale Regina Elena: cosa è da ricontrollare

Le case si contano dalla piazza verso la stazione: 1-12 sul lato nord (la 1 è la villa gialla), 13-28 sul lato sud (la 13 è l'ExtraBar), 29 la stazione, 30 il bar.

- **Viste in foto:** 1, 13, 14, 15, 16, 29. La 15 e la 16 solo da lontano, tra gli alberi.
- **Inventate, tranne pianta e tetto:** 2-12, 17-28, 30. Colori, persiane, balconi e vetrine sono verosimili.
- **Rovy Beauty Salon (8), Original Marines (14), Sartoria Silvia (35):** ci sono, il punto esatto è contato sui civici vicini.
- **Agenzia A Viaggi (civico 91):** la vetrina è come in foto, ma che stia nella casa 24 è una stima dai civici vicini.
- **Casina dell'acqua e Menchetti Point:** il posto è quello di OpenStreetMap, l'aspetto non è verificato.
- **Cautha:** dov'era il Bar Centrale, in viale Gramsci, confermato a voce. Vetrina e insegna sono verosimili.

L'aspetto di una casa si cambia in `SEEN`, dentro `src/sparatutto/mappe/camucia-vero.ts`. Niente immagini o dati presi da Google Maps, Street View o Earth: le condizioni lo vietano.
