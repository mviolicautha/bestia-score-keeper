# Dietro pensati per le animazioni

Dal 2026-12 i nuovi **dietro** (`back_*`) si disegnano partendo dalle due scenette che avranno sulla TV: quella della **bestia** (presa in giro) e quella della **vittoria** (festa). Prima si decide la gag, poi si genera l'immagine in modo che la gag si possa animare bene.

Il flusso resta quello del [README](README.md): Nano Banana → `Downloads/Assets` → `npm run build` → `npm run export`. Le **immagini extra** per le animazioni (vedi sotto) vanno invece in `Downloads/Assets/scene/`: lo script non le elabora e non finiscono nell'editor del personaggio. Le uso io per costruire la scena.

---

## Il metodo migliore: il dietro senza personaggio

Dal 9 dicembre 2026 i dietro si possono generare **direttamente senza il personaggio**: stessa inquadratura, la scena dietro di lui completa (anche nella parte che il corpo coprirebbe), sfondo magenta pieno. `build.mjs` se ne accorge da solo (sul viso c'è magenta o scenario, non la faccia della base) e tiene l'immagine intera, senza il buco a forma di persona. Nel log compare `senzaPersonaggio: true`.

Così nelle scenette il personaggio si può sbalzare, risucchiare, buttare in mare o far cadere, e dietro si vede la scena intera; e gli oggetti isolati sul magenta (numeri, nuvole, animali) si possono ritagliare e muovere senza lasciare buchi. Le immagini extra qui sotto servono ancora solo per oggetti che stanno sopra altra scena o per le varianti.

---

## Le regole d'oro per un dietro animabile

1. **Le parti che si muovono stanno lontane dalla testa.** Meglio negli angoli in alto o ai lati, all'altezza delle spalle. Quello che finisce dietro la testa o i capelli non si vede: la lama della ghigliottina è nascosta tutta dietro la testa.
2. **Niente davanti al personaggio.** Il dietro è disegnato sotto a tutto: quello che gli passa davanti viene coperto dal corpo.
3. **Un oggetto che vola, cade o viene lanciato si genera anche da solo** (immagine "oggetto"), insieme alla scena senza quell'oggetto (immagine "senza"). Così posso farlo muovere libero, senza ritagli visibili.
4. **Se la scena trasforma qualcosa, serve la seconda versione** (immagine "variante"): nuvola grigia → nuvola col sole, gatto → gatto che fa le fusa. È il trucco usato per le ragazze arrabbiate che diventano ragazze normali.
5. **Se il personaggio deve spostarsi** (lanciato, rapito, travolto), serve la scena **senza personaggio** con lo spazio dietro di lui riempito. Altrimenti, quando si sposta, si vede il buco a forma di persona.
6. **Niente scritte, loghi o persone reali.** Le scritte escono deformate: le aggiungo io nel codice.

---

## I prompt

### 1. Il dietro (va nell'editor del personaggio)
Allega `body.jpg`, come per tutti gli asset.

```
Use the attached image as the exact base. Keep the character, pose, framing, camera angle, lighting, face, expression, t-shirt and the pure flat magenta background (#FF00FF) completely identical, pixel-aligned. Only add, behind the character: [SCENA]. Nothing may cover the character: the character stays fully visible in front of everything. Keep the area right around the head clear. Everything fully visible inside the frame. No text, no logos. Do not change the lighting or shading of the face. No cast shadows on the character. Same 3D stylized cartoon render style and materials. Change nothing else.
```

Salva come `Downloads/Assets/back_<nome>.jpg`.

### 2. Variante (stesso dietro, qualcosa è cambiato)
Allega **l'immagine del dietro appena generata**, non `body.jpg`.

```
Use the attached image as the exact base. Keep everything completely identical and pixel-aligned: the character, the background scene, framing, camera angle, lighting and the pure flat magenta background (#FF00FF). Only change: [CAMBIAMENTO]. Same position and size as before. Change nothing else.
```

Salva come `Downloads/Assets/scene/back_<nome>__<variante>.jpg`.

### 3. Oggetto da solo
Allega l'immagine del dietro generata.

```
Use the attached image as the exact base. Remove the character and everything else completely: keep only [OGGETTO], exactly where it is, same size, position, angle and lighting. Replace everything else with pure flat magenta (#FF00FF). Change nothing about the [OGGETTO].
```

Salva come `Downloads/Assets/scene/back_<nome>__<oggetto>.jpg`.

### 4. Scena senza l'oggetto
Allega l'immagine del dietro generata.

```
Use the attached image as the exact base. Keep everything completely identical and pixel-aligned. Only remove [OGGETTO] and fill the area where it was with what would naturally be behind it, or with pure flat magenta (#FF00FF) where there was only background. Change nothing else.
```

Salva come `Downloads/Assets/scene/back_<nome>__senza_<oggetto>.jpg`.

### 5. Scena senza personaggio
Allega l'immagine del dietro generata.

```
Use the attached image as the exact base. Remove the character completely and fill the area where the character was with the rest of the background scene, continuing it naturally (pure flat magenta (#FF00FF) where there was only background). Keep everything else completely identical and pixel-aligned. Change nothing else.
```

Salva come `Downloads/Assets/scene/back_<nome>__senza_personaggio.jpg`.

**Prima di scaricare, controlla che** il personaggio e la scena siano rimasti fermi (stessa posizione, stessa grandezza), lo sfondo sia magenta pieno e niente esca dai bordi. Se la variante sposta o ingrandisce le cose, rigenerala: le immagini devono sovrapporsi esattamente.

---

## I dietro proposti, pronti da generare

Per ognuno: cosa mettere al posto di `[SCENA]` nel prompt 1, le immagini extra e le due scenette previste.

### Cinghiale — `back_cinghiale`
**[SCENA]:** `a huge wild brown boar with big curved white tusks and bristly fur, standing behind the character on the right side; its big head with the tusks pokes out to the right of the character's shoulders, at shoulder height, angry eyes and steaming nostrils; its body extends to the right edge of the frame`

Extra:
- variante `__felice` → `[CAMBIAMENTO]: the boar now looks happy and affectionate like a big dog: happy closed eyes, open smiling mouth with the tongue out, no steam`
- `__senza_personaggio`

Bestia: il cinghiale carica e lo sbalza fuori dal quadro. Vittoria: diventa felice e gli fa le feste come un cagnolone, con la linguaccia e i cuori.

### Nonna con la ciabatta — `back_nonna`
**[SCENA]:** `a sturdy Italian grandmother with grey hair in a bun, a black dress and a floral apron, standing behind the character on the left side, her upper body visible next to the character's left shoulder; she raises one arm high in the top left corner holding a slipper, ready to throw it, with a stern face`

Extra:
- oggetto `__ciabatta` → `[OGGETTO]: the slipper`
- `__senza_ciabatta` → la nonna con la mano alzata vuota
- variante `__lasagne` → `[CAMBIAMENTO]: the grandmother now smiles warmly and holds, in the same raised hand, a steaming tray of lasagna instead of the slipper`

Bestia: la ciabatta parte, gira in aria e lo colpisce in testa ("BONK!"). Vittoria: arriva con le lasagne, sorride e gli pizzica le guance.

### Pianoforte appeso — `back_pianoforte`
**[SCENA]:** `a shiny black grand piano hanging from a thick rope at the very top of the frame, above the character's head with a clear gap, the rope going up out of the top edge; the piano is fully visible in the upper part of the image`

Extra:
- oggetto `__pianoforte` → `[OGGETTO]: the piano (without the rope)`
- `__senza_pianoforte` → resta la corda; aggiungi nel prompt: `the rope ends with a frayed, broken end`

Bestia: la corda si spezza e il piano gli piomba addosso, con note e tasti che volano. Vittoria: il piano suona da solo una marcetta, saltella a tempo e sparge note.

### Nuvoletta personale — `back_nuvola`
**[SCENA]:** `a small dark grey storm cloud floating above the character, slightly to the right, in the upper part of the frame, with a clear gap above the head; the cloud is grumpy, with a few small sparks of static inside`

Extra:
- variante `__sole` → `[CAMBIAMENTO]: the cloud is now white and fluffy, with a smiling cartoon sun peeking out from behind it and a small rainbow arching from it`

Bestia: tuoni, lampo, fulmine (disegnato nel codice): faccia nera, capelli dritti e fumo. Vittoria: la nuvola si apre e lascia spazio al sole e all'arcobaleno.

### Piccione — `back_piccione`
**[SCENA]:** `a wooden street sign post standing behind the character on the right, with a chubby grey city pigeon perched on top of the sign, in the top right part of the frame, above shoulder height; the sign is blank`

Extra:
- oggetto `__piccione` → `[OGGETTO]: the pigeon`
- `__senza_piccione` → resta solo il cartello

Bestia: il piccione sbatte le ali e gli fa la cacca in testa ("SPLAT!"), poi se la ride. Vittoria: vola sopra la sua testa e gli lascia cadere una corona.

### Ruota della fortuna — `back_ruota`
**[SCENA]:** `a big colorful carnival prize wheel on a wooden stand behind the character on the left side, the wheel's center to the left of the character's shoulder, the wheel larger than the head; 8 segments in bright colors with no text: one segment is red with a small boar head icon, one is gold with a small coin icon; a pointer arrow at the top of the wheel`

Extra:
- oggetto `__ruota` → `[OGGETTO]: the round wheel disc (without the stand and the pointer)`
- `__senza_ruota` → restano il cavalletto e la freccia

Bestia: la ruota gira, rallenta e si ferma sul cinghiale ("BESTIA!"). Vittoria: si ferma sulla moneta ("JACKPOT!") e piovono monete.

### Toro da corrida — `back_toro`
**[SCENA]:** `a big black fighting bull behind the character on the left side, head lowered with sharp horns pointing forward, pawing the ground, steam from its nostrils; its head is at the left edge, at shoulder height, with a clear gap from the character's head`

Extra:
- `__senza_personaggio`

Bestia: il toro carica, lo incorna e lo lancia fuori dal quadro. Vittoria: "OLÉ!", pioggia di rose, e il toro si inchina.

### Bomba — `back_bomba`
**[SCENA]:** `a big round black cartoon bomb behind the character on the right side, at shoulder height, with a long fuse curling up towards the top right corner, the tip of the fuse lit with bright sparks`

Extra: nessuno (la scintilla che corre sulla miccia la faccio nel codice).

Bestia: la scintilla arriva in fondo e BOOM: annerito, capelli fumanti. Vittoria: esplode in fuochi d'artificio.

### Gatto e vaso — `back_gatto`
**[SCENA]:** `a tall wooden cabinet behind the character on the right; on top of it, in the top right part of the frame, an orange tabby cat sitting next to a blue ceramic flower vase placed right at the edge, the cat looking at the vase with a mischievous face`

Extra:
- oggetto `__vaso` → `[OGGETTO]: the vase`
- `__senza_vaso`
- variante `__fusa` → `[CAMBIAMENTO]: the cat now has happy closed eyes and a content smile, purring; remove the vase`

Bestia: il gatto spinge il vaso giù dal mobile, il vaso gli cade in testa e si rompe ("CRASH!"). Vittoria: fa le fusa, cuori e "miao".

### Vulcano — `back_vulcano`
**[SCENA]:** `a small cartoon volcano behind the character, its cone rising behind the left shoulder with the crater in the upper left part of the frame, a thin plume of grey smoke rising from the crater, glowing orange lava at the rim`

Extra: nessuno (lava, cenere e monete nel codice).

Bestia: erutta e lo ricopre di cenere grigia. Vittoria: erutta coriandoli e monete d'oro.

### UFO — `back_ufo`
**[SCENA]:** `a classic silver flying saucer hovering at the very top of the frame with blinking lights, shining a soft green tractor beam down onto the character; a dark starry night sky fills the whole background behind everything, no magenta`

Extra:
- `__senza_personaggio` (fondamentale: il personaggio sale nel raggio)

Bestia: il raggio lo solleva e se lo porta via, poi resta solo il cielo. Vittoria: gli alieni lo salutano e dal raggio scende un trofeo.

---

## Quando hai le immagini
Metti i dietro in `Downloads/Assets` e le extra in `Downloads/Assets/scene`, poi dimmelo: faccio io build, export e le due scenette.
