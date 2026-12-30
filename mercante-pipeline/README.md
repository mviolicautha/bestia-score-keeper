# Le carte del Mercante in Fiera

Le quaranta carte di `/mercante` e i due dorsi sono stampe disegnate in Python (numpy e Pillow): sagome a mano, gonfiate in un
rilievo, illuminate e poi incise con righe che seguono il volume, più le lastre dei colori e la carta invecchiata. Nessuna
immagine presa da mazzi in commercio, nessuna generata con l'AI. I soggetti sono parole del dialetto della Val di Chiana, elencate
con il loro significato in `bestia-web/src/mercante/cards.ts`: il numero del file in `soggetti/` è il numero della carta.

| File in `stampa/` | Cosa contiene |
| --- | --- |
| `stampa.py` | Il torchio: sagome, rilievo, righe incise, inchiostri, carta. |
| `arnesi.py` | Pezzi di scena in comune: cipressi, case, nuvole, saette. |
| `soggetti/cNN.py` | Il disegno di ogni carta. |
| `carta.py` | Cornice, numero e nome; stampa la carta incisa o quella semplificata da telefono. |
| `dorso.py` | I due dorsi. |
| `GUIDA.md`, `SOGGETTI.md` | Come si disegna una carta nuova, e l'idea di ognuna. |

Serve Python 3 con `pip install numpy pillow`, e Windows per i caratteri dei nomi (Elephant e Bodoni). Dalla cartella `mercante-pipeline`:

```bash
python stampa/carta.py <png> 27 38 --fig --bozza   # prove veloci
python stampa/carta.py <png> 27 38                 # incise, definitive (mezzo minuto l'una)
python stampa/carta.py <png> 27 38 --telefono      # semplificate
python stampa/dorso.py <png>
python webp.py <png> ../bestia-web/public/mercante/stampa
```

Il nome è disegnato nella carta: se cambia in `cards.ts`, la carta va ristampata.
