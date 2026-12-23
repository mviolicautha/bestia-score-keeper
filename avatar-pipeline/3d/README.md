# Personaggi 3D

Uno scheletro, una testa e le animazioni sono in comune; vestiti, cappelli, capelli, occhiali, barbe e bocche sono modelli
veri scritti in codice Python per Blender. Niente Meshy e niente disegni 2D stesi sulla faccia o sul corpo.
Si vedono nella pagina `/prova-3d` (non collegata all'app).

```
blender/*.py → .glb → node pack.mjs → bestia-web/public/prova3d/<id>.glb (vestiti e costumi: body_<id>.glb)
```

Gli id sono quelli del catalogo 2D. **Sfondi ed extra non si fanno in 3D** e al tavolo non si vedono (scelta del 2026-12-23).

## Rifare o aggiungere un pezzo

Serve Blender 5.3. Dalla cartella `blender`:

```
node decode.mjs body_base head                                              # una volta: riempie .cache/
blender -b --factory-startup -P <script>.py -- <uscita> <anteprime|-> <id> …
node pack.mjs <uscita> hat_minatore_bitcoin body_outfit_cameriere …         # riduce e copia nell'app
```

Poi l'id si aggiunge a `MODELLED` in `bestia-web/src/components/tavolo3d/modelled.ts`: da lì arrivano pulsanti, tipi e download.

| Script | Pezzi |
| --- | --- |
| `lib.py`, `vestiti.py`, `testa.py` | attrezzi comuni e i primi pezzi (Cameriere, Minatore bitcoin…) |
| `magliette.py`, `vecchie_magliette.py` | magliette con la stampa, polo, gilet, Olianti |
| `casual.py`, `vecchie_giacche.py` | maglioni, felpe, giacche, grembiuli, tunica, Felpa col cappuccio |
| `costumi.py`, `costumi_interi.py` | divise e costumi interi |
| `cappelli.py`, `vecchi_cappelli.py`, `vecchi_vari.py` | cappelli e caschi |
| `capelli_occhiali.py`, `vecchi_vari.py`, `ultimi_pezzi.py` | capelli e occhiali |
| `viso.py`, `vecchi_vari.py` | barbe, bocche, trucco, facce dei gesti (`espr_…`) |

`stampe/<script>/` contiene le immagini delle stampe. I materiali che si chiamano `stampa…` tengono texture da 1024 px, gli altri 512.

Regole:

- **Misure.** Testa: `x = (px - 1024) / 813`, `y = 0.476 - (py - 476) / 813` sul 2D a 2048 px. Corpo in metri: `z = 1.701 - (py - 476) / 2405`.
- **Vestiti.** Nascono dal corpo liscio, gonfiato e tagliato; della pelle restano mani e collo. Le ossa sono quelle del
  corpo base, quindi le animazioni valgono per tutti. Circa 24.000 triangoli e 300–650 KB; i pezzi della testa al massimo 9.000 circa.
- **Costumi.** Sono interi, copricapo compreso, e occupano anche il posto del cappello: mai solo un pezzo del costume.
- **`covers`** in `MODELLED`: altezza (unità della testa) sopra cui capelli e cranio spariscono sotto il cappello; `slope` inclina
  il taglio verso il davanti; `"all"` toglie i capelli.
- **Nomi degli oggetti.** `pelle_viso…` prende il tono della testa; `kippah…` non prende il colore dei capelli.

## Base (da Meshy, già fatta)

`npm run build` rifà corpo base, testa e animazioni dai modelli in `Downloads/Assets/3d`. Non serve per i pezzi.

## Pose e gesti

Tutti costruiti nel codice (`bestia-web/src/components/tavolo3d/poses.ts`): attese (`IDLE_POSES`) e gesti (`GESTURES`) sono elenchi di
posizioni chiave; busto, spalle, braccia e dita si calcolano da lì. Ogni gesto parte e torna all'attesa del personaggio. Dalla clip
di Meshy (`clips.glb`) si prendono solo altezza del sedile, bacino e gambe.

Le facce (`EXPRESSIONS` e `CLIP_FACES` in `characters3d.ts`) sono bocche e sopracciglia modellate che si accendono sopra la testa
durante i gesti. Chi ha già qualcosa in bocca muove solo le sopracciglia.
