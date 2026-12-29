# Le figure del Mercante in Fiera

Le quaranta carte di `/mercante` sono scene 3D originali, scritte in Python per Blender (motore Cycles): nessuna immagine
presa da mazzi in commercio, nessuna generata con l'AI. I soggetti sono parole del dialetto della Val di Chiana, elencate
con il loro significato in `bestia-web/src/mercante/cards.ts`: il numero della scena è il numero della carta.

| File | Cosa contiene |
| --- | --- |
| `lib.py` | Materiali, forme, luci, piante, paesaggio e le "statuine" (persone modellate come nel presepe). |
| `scenes_a.py`, `scenes_b.py`, `scenes_c.py` | Una funzione per carta e, in fondo, il dizionario numero → funzione. |
| `build.py` | Rende le carte in PNG. |
| `webp.py` | Le converte nelle due misure usate dall'app. |

Serve Python 3.13 con `pip install bpy pillow`. Dalla cartella `mercante-pipeline`:

```bash
python build.py /tmp/carte --draft 27 38      # prove veloci (pochi secondi l'una)
python build.py /tmp/carte                    # tutte, definitive (540×720, circa mezzo minuto l'una)
python webp.py /tmp/carte ../bestia-web/public/mercante
```
