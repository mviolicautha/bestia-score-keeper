# Pezzi 3D da sistemare

Controllo del 2026-12-07: ogni pezzo visto da quattro lati (davanti, tre quarti, fianco, dietro) nella pagina `/prova-3d`.
Sfondi ed extra non controllati: restano sagome piatte per scelta.

## Da rifare (si vede subito che sono sbagliati)

Niente: quelli di questa sezione sono stati sistemati il 2026-12-07 (vedi "Sistemati" in fondo).

## Da ritoccare (reggono da davanti, non da tutti i lati)

| Pezzo | Problema |
|---|---|
| Magliette chiare: Maglia del Che, Tutto sotto controllo, IQOS, Polo, Olianti, Camicia e cravatta, Gilet | Spalle grigie a strisce, avambracci color lilla, dietro una riga orizzontale con il fondo lilla, chiazze di pelle attorno al collo. Il Che ha anche una fascia scura dietro. |
| Ladro | Come sopra, e sulle maniche le righe vanno in verticale invece che in orizzontale. |
| Cappellino camo, Cappellino D | La visiera quasi non si vede; sul camo la scritta TRUMP è doppia (una a specchio sotto); dietro al D si vede il logo. |
| Coppola | La visiera non si vede. |
| Paglia | La tesa è rossiccia e a strisce invece che di paglia. |
| Casco bici | Nei fori si vede la pelle del disegno 2D invece del vuoto. |
| Finanziere | Di lato e dietro la cupola è scura e deformata. |
| Bandana | Di lato chiazze grigie a strisce. |
| Carta del Bauli | Di lato una grande sbavatura rosa e blu. |
| Rasati | L'attaccatura su fronte e tempie è a scalini. |
| Mascherina Albania | Di lato sfuma nella pelle e non ha elastici. |

## Piccoli difetti

- Cappelli a cupola (Cappellino, Coppola, Elmetto, Paglia, Cilindro, Casco bici, Scolapasta, Bandana): sul fianco si vede la giuntura tra metà davanti e metà dietro, una più chiara e una più scura.
- Capelli tagliati sotto cappelli bassi (Cappellino, Cappellino D, Coppola, Gallina, Elica): dietro punte frastagliate sotto il bordo.
- Casco da moto: di lato si vede l'imbottitura interna.
- Passamontagna: piega scura sulla mascella, di lato.
- Zucca: di lato, in basso, la polpa del buco.
- Muratozoo: di lato una fessura scura tra cappuccio e viso.
- Gallina: sotto il becco i bargigli sono sbavati.
- Cappellaio matto: di lato gli ingranaggi sono stirati; molla e piuma, piatte, si notano di lato.
- Sombrero: da dietro la tesa è scura e a strisce.
- Sigaretta: di profilo sparisce (è disegnata sulla faccia).
- Colletto delle magliette frastagliato attorno al collo, visto di lato.
- Corpo giubbotto: il colletto alto resta scuro davanti e sulla nuca, sopra il colletto, ci sono strisce chiare.
- Giacche: sul bordo dei revers, di tre quarti, una riga chiara.
- Grembiule: la parte blu in basso gira un po' sui fianchi.

## Venuti bene

Vestiti: Palermo, Nostalgia, Homeless, Piumino Cortona.
Cappelli: Cowboy, Velo, Lupo, Elmetto, Cilindro, Scolapasta, Babbo Natale, Cappellino a elica, Casco in carbonio, Vongola chiusa e aperta, Medusa, Squalo, Nido.
Capelli corti e lunghi; tutti e quattro gli occhiali; barba, baffi, occhi chiusi.

## Sistemati (2026-12-07)

- Capelli ricci: ora costruiti nel codice (`curlyHair()` in `characters3d.ts`): riccioli ad anello, kippah blu che non
  prende il colore dei capelli, due boccoli a spirale.
- Gessato, Giacca scheletro, Camicia aperta, Folletto, Esploratore, e i giubbotti Bomber, Felpa Bella Gianda, Cardigan
  della nonna, Felpa col cappuccio, Lupo Lucio: maniche, colletto e retro a tinta unica (il colore dei fianchi del 2D)
  con le ombre della sagoma; sotto il fondo del 2D la giacca sfuma nella tinta invece delle strisce verticali; spalle
  senza la maglietta grigia della base.
- Grembiule addominali: retro lasciato come la maglietta (`--retro sagoma`), sotto il disegno il grembiule continua blu.
- Gilet patchwork: retro arancione a tinta unica (`--retro tinta`), sotto il disegno il gilet continua arancione.
