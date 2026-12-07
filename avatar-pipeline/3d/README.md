# Personaggi 3D

Pochi modelli base (forme) fatti con Meshy, tante skin disegnate con Nano Banana.

```
Meshy → Downloads/Assets/3d/*.glb → npm run build → bestia-web/public/prova3d
Nano Banana → Downloads/Assets/3d/skin/<nome>_fronte.* e _retro.* → node skin.mjs applica maglietta <nome>
```

## Fare una skin

Le immagini devono restare quadrate, con il personaggio identico alla sagoma: ogni pixel corrisponde a un punto del corpo.

**Fronte.** Allega `maglietta_fronte.png` e l'immagine 2D del vestito:

> Edit the first image. Keep the character, pose, body outline, hands, face, position, framing and light blue background completely identical, pixel for pixel. Only repaint the clothes so that they look like the outfit in the second image: [descrizione]. The clothes must keep exactly the same outline as the grey t-shirt, the jeans and the shoes: paint on them, do not add volume, do not add new objects. Flat even lighting, no cast shadows. Square image.

**Retro.** Allega `maglietta_retro.png` e il fronte appena fatto:

> Edit the first image, which shows the same character from behind. Keep the pose, body outline, hands, head, position, framing and light blue background completely identical, pixel for pixel. Only repaint the clothes as the back of the outfit worn in the second image: same colors, same fabric, same stripes and borders at the same height. [descrizione del retro]. Do not add volume, do not add new objects. Flat even lighting, no cast shadows. Square image.

Le sagome si rifanno con `node skin.mjs sagome <forma>` (maglietta, giacca, giubbotto, muscoli, tunica, suora).

## Fare un accessorio per la testa

1. In Nano Banana, dall'immagine 2D del pezzo: "Only the [pezzo] from this image, isolated as a single hollow object, without the person… Same design, colors and 3D stylized cartoon render style. Frontal view, plain white background." **Non ritagliare né ingrandire**: se il pezzo resta dov'era nel 2D, posizione e scala si calcolano.
2. Meshy image-to-3d (meshy-t2.5 + meshy-n1, 2.500–8.000 triangoli): 15 crediti. Salvare in `Downloads/Assets/3d`.
3. Aggiungerlo all'elenco in `build.mjs` e alla tabella giusta in `characters3d.ts`. Con l'immagine a 2048 px e i modelli di Meshy centrati nell'origine, in unità della testa:
   `x = (px - 1024) / 813`, `y = 0.476 - (py - 476) / 813`, scala = misura nell'immagine / misura del modello. La profondità si regola a occhio.
   Cappucci e capelli lunghi vogliono `flatNape`, altrimenti la nuca spunta da dietro.

## Barba, baffi e altri pezzi dipinti (0 crediti)

`node decal.mjs facial_beard_short mouth_cigarette …` proietta di fronte i livelli 2D di `output/layers` sulla testa 3D
e scrive `bestia-web/public/prova3d/decal_<id>.webp`. Poi si aggiunge il pezzo a `DECALS` in `characters3d.ts`.
Va bene solo per ciò che sta sul viso: un pezzo che gira dietro la testa (passamontagna, bandana) resterebbe tagliato a metà.

## Cappelli costruiti nel codice (0 crediti)

Per i cappelli dalla forma semplice (cappellini, berretti, caschi) non serve Meshy: la forma è in
`bestia-web/src/app/prova-3d/proceduralHats.ts` (cupola inclinata + visiera, numeri in unità della testa)
e il colore viene dal livello 2D:

`node proc-hat.mjs hat_cap_camo 746 347 559 412` (id, poi il riquadro del cappello sul livello a 2048 px).

Nella scheda del cappello: `crownBottomPx` = dove finisce la cupola nel 2D, `visor` = fasce del 2D per sopra e sotto
la visiera, `backPx` = fascia di sola stoffa da usare dietro (dove il 2D non mostra niente), `covers`/`coversSlope` = piano
sopra cui capelli e cranio spariscono. Ai lati della cupola (oltre 55°) il colore sfuma nella fascia `backPx`, presa più stretta (65%) e attorno a `backCenterPx` (di solito il centro, 1024; il Finanziere la sposta a 830 per evitare lo stemma) e larga `backHalfPx`. Altre parti: `brim.perspective` (tese larghe viste dall'alto, come il sombrero), `bulge` (berretti col piatto largo), `tube` + `ring` + `balls` (Babbo Natale; `balls` con `scale` fa anche asta ed eliche del cappellino a elica, o il nodo della bandana), `crownTopPx` (cupola che nel 2D comincia sotto altro, come l'elica).

Caschi, passamontagna, zucca, Bauli, squalo e Muratozoo avvolgono tutta la testa: `shells` (superellissoide attorno alla testa; `fit` la segue a quella distanza,
`ribs` fa gli spicchi, `skirt` scende sul collo; con `flip` è una scodella, come la valva sotto della vongola, e `inner` colora
l'interno). La texture si fa con `--alpha`:

`node proc-hat.mjs hat_jiad 704 470 640 965 --alpha`

che lascia trasparente solo il buco del viso (i vuoti chiusi dal disegno, più il vuoto dentro l'ovale del viso) e riempie il resto
dall'interno, senza il bordo chiaro. Per i pezzi grandi `--size 1024`; `--no-skin` se il cappello ha colori simili alla pelle.
Davanti il 2D è proiettato dritto; ai lati sfuma nella fascia `backPx`, che va scelta sopra il buco del viso e senza riflessi;
`blend` dice in quanti gradi avviene la sfumatura (35 di solito, 12 per il Bauli). Per i caschi coi fori, `--vents` riempie di
grigio scuro i buchi chiusi e la pelle del disegno che si vede dentro:

`node proc-hat.mjs hat_helmet_bike 677 311 694 350 --vents`

## Espressioni del viso (0 crediti)

1. In Nano Banana allega `Downloads/Assets/3d/espressioni/base_da_modificare.png` e chiedi di cambiare **solo l'espressione**
   (prompt sotto). Salva come `Downloads/Assets/3d/espressioni/<nome>.png`.
2. `node expression.mjs <nome>`: tiene solo ciò che è cambiato e lo proietta sulla testa (`decal_expr_<nome>.webp`).
3. Aggiungi il nome a `EXPRESSIONS` in `characters3d.ts` (ed eventualmente a `CLIP_FACES`, per legarla a un'animazione).

> Edit this image. Keep everything completely identical, pixel for pixel: head shape, position, size, skin, ears, eyebrow shape,
> t-shirt, magenta background. Only change the facial expression to [very happy, big open smile] — mouth and eyebrows only,
> keep the eyes open and exactly as they are. Same 3D cartoon render style and lighting. Square image.

Gli occhi vanno lasciati come sono: sulla testa 3D un disegno sugli occhi non si proietta bene (pupille che si intravedono).
Occhi chiusi e battito di ciglia sono già fatti con palpebre 3D.

## Skin automatiche dai vestiti 2D (0 crediti, niente Nano Banana)

`node auto-skin.mjs <forma> outfit_ce outfit_bomber …` ridisegna il pezzo 2D sulle sagome della forma (busto alla stessa
scala della testa, braccia "ruotate" da lungo i fianchi a T) e lo applica con skin.mjs. Il retro, che il 2D non mostra,
prende per ogni riga il colore dei fianchi se il 2D ha strisce (Ladro), altrimenti una tinta unica con le ombre della
sagoma (`--retro auto`, il comportamento normale; `--retro righe` forza le strisce). Le maniche delle magliette prendono
il disegno del 2D, e dietro lo stesso del davanti. Una skin disegnata in Nano Banana resta più pulita
(retro vero, niente zone grigie sotto le ascelle): quelle automatiche servono ad avere subito tutto il catalogo.

Forme con le maniche lunghe (`giacca`, `giubbotto`): il 2D è un mezzo busto e le maniche non le mostra, quindi maniche,
colletto e retro prendono un solo colore (la media dei colori più frequenti sui fianchi del 2D, o `TINTA` nello script
se viene fangoso) con le ombre della sagoma; sotto il fondo del 2D la giacca sfuma nella tinta invece di allungare
l'ultima riga. Per le magliette `--retro tinta` fa lo stesso sul busto (gilet patchwork) e `--retro sagoma` lascia il
retro della sagoma (grembiule, legato dietro):

    node auto-skin.mjs giacca outfit_tecno_outfit outfit_esqueleto outfit_random costume_gnomo costume_book_of_ra
    node auto-skin.mjs giubbotto outfit_bomber outfit_bellagianda outfit_grandma costume_hoodie costume_lupo_lucio
    node auto-skin.mjs maglietta --retro sagoma outfit_apron_abs
    node auto-skin.mjs maglietta --retro tinta outfit_milo

I capelli ricci (riccioli ad anello, kippah, boccoli a spirale) sono costruiti in `curlyHair()` di `characters3d.ts`.

## Occhiali dal 2D (0 crediti)

`node proc-glasses.mjs` toglie dal livello 2D occhi e pelle visti attraverso le lenti, tiene la montatura e mette un vetro
colorato; la forma (lastra curva + stanghette) è in `proceduralGlasses.ts`.

## Sfondi ed extra (0 crediti)

`node cards.mjs back_dragon extra_pig …` ritaglia i livelli 2D; i riquadri stampati vanno in `proceduralCards.ts`. Sono sagome piatte agganciate al petto: di lato si vede che sono piatte.

Nei cappelli, i pezzi davvero piatti (cresta della gallina, pinne dello squalo, molla del cappellaio) sono `cards` ritagliate dalla
sagoma `card_<id>.webp` di `cards.mjs` (riquadro in `cardBox`); `tubes` con più di tre punti fa corni e tentacoli; `opacity` la medusa.
