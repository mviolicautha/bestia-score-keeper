# Pezzi 3D da sistemare

Controllo del 2026-12-07: ogni pezzo visto da quattro lati (davanti, tre quarti, fianco, dietro) nella pagina `/prova-3d`.
Sfondi ed extra non controllati: restano sagome piatte per scelta.

## Da rifare (si vede subito che sono sbagliati)

Niente: quelli di questa sezione sono stati sistemati il 2026-12-07 (vedi "Sistemati" in fondo).

## Da ritoccare (reggono da davanti, non da tutti i lati)

Niente: sistemati anche questi il 2026-12-07 (vedi "Sistemati" in fondo).

## Piccoli difetti

- Carta del Bauli: sul fianco una macchia dorata sfocata (è la stella del 2D allargata).
- Finanziere: la cupola dietro è un po' bitorzoluta e scura.
- Casco bici: il foro di sinistra ha un bordino marroncino.
- Magliette: tra manica e avambraccio un alone lilla (c'era già prima, viene dalla sagoma); sulla Camicia e cravatta gli
  avambracci restano chiari.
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
- Magliette chiare (Che, Tutto sotto controllo, IQOS, Polo, Olianti, Camicia e cravatta, Gilet): retro a tinta unica con le
  ombre della sagoma (le strisce restano solo se il 2D ne ha, come il Ladro), maniche col disegno del 2D, niente spalle
  grigie a strisce né chiazze di pelle al collo. Ladro: righe delle maniche in orizzontale, anche dietro.
- Cappellino camo, Cappellino D, Coppola: visiera presa dalla stoffa (si vede dall'alto), niente TRUMP doppio, dietro
  al D niente logo. Cupole: ai lati sfumano nella fascia di dietro, senza giuntura chiara/scura.
- Paglia: tesa color paglia. Casco bici: fori grigio scuro (`--vents`). Finanziere: dietro niente stemma.
- Bandana: niente chiazze grigie di lato. Bauli: niente sbavatura rosa e blu (resta una macchia dorata, vedi sopra).
- Rasati: attaccatura liscia su fronte e tempie. Mascherina Albania: elastici rossi attorno alle orecchie.
