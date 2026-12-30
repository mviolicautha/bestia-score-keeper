# Come si incide una carta

Una carta = un file `soggetti/cNN.py` con una funzione `draw(S)` che restituisce un `Press(1080,1440,S,seed=NN)` disegnato.
Dallo stesso disegno escono la carta incisa e quella semplificata da telefono (`stampa.SIMPLE`): non si disegna due volte.

    python carta.py <cartella> 13 --fig --bozza            # figura, bozza, pochi secondi
    python carta.py <cartella> 13 --fig --bozza --telefono # la stessa, versione telefono
    python carta.py <cartella> 13                          # carta intera incisa, definitiva
    python carta.py <cartella> 13 --telefono               # carta intera da telefono

## Attrezzi (`stampa.py`)
- Coordinate: 1080×1440, y in basso. Percorsi = stringhe "x,y x,y! …": spline morbida, `!` = spigolo.
- `p.shape(path, inks={…}, n=(nx,ny,nz), gap, t0, t1, duty, cross, outline, halo, tone=[(campo,k)], tint, flat, phi, clip…)`:
  gonfia la sagoma, la illumina da sinistra in alto e la incide. `n` = direzione delle righe (nz più alto = righe che girano attorno al volume). `flat` = tono piatto. `cross=None` = niente tratteggio incrociato. `t0` più alto = più bianco.
- Ogni forma copre quelle sotto (pittore): si disegna da dietro in avanti.
- Inchiostri (0..1, sfumabili con `(base,ombra)` o con un campo): Y ocra, R vermiglio, B blu di Prussia, G verde bottiglia, P incarnato, N bruno, O oro, W bianco.
- `p.ink([...], w, taper=(inizio,fine), clip=, K=0 per graffiare in bianco)`, `p.strand` (ciocche, corde), `comb(guide,n)` (peli), `p.blob(path,sfocatura)` (campo morbido per ombre e guance), `p.fillK` (nero pieno), `p.white`, `tf(path,dx,dy,s,rot,flip,o=)`.
- `arnesi.py`: `cypress`, `town`, `house`, `farmer`, `oxcart`, `puff` (nuvola), `bolt` (saetta).

## Stile
- Un solo soggetto enorme, sagoma chiara, che si capisce a 120 px di larghezza. Occupa 65-85% del quadro. Niente dettagli minuscoli indispensabili.
- Contrasto di valore fra soggetto e fondo: soggetto chiaro su fondo scuro/colorato o il contrario.
- Caricatura popolare di inizio Novecento: nasi, mani, baffi esagerati, ma anatomia solida: collo attaccato, dita contate, occhi che guardano nello stesso punto.
- Le righe seguono il volume. Le ombre portate stanno sul terreno: niente oggetti che galleggiano.
- Fondi variati ma parenti: raggi a gloria, colline della Chiana, interno di cucina, notte. Mai un fondo vuoto.
- Nel quadro niente scritte. In basso al centro c'è il medaglione del numero (cerchio di raggio 85 attorno a 540,1440): niente di importante lì. Nella versione telefono il numero sta in alto a sinistra (cerchio di raggio 125 attorno a 125,135): niente di importante lì.
- I dettagli più fini di 2,6 px spariscono nella versione telefono: è voluto. `p.simple` dice in quale versione si è, se serve un'eccezione.
- Soggetti originali: mai rifare le figure di un mazzo in commercio.

## Trucchi imparati sul campo
Funzioni da copiare: `c02.tube` (braccia, gambe, dita), `c11.tube/heap/skein` (corde e mucchi di cose lunghe), `c27.lens/gloss` (riflessi: `p.white`, non `ink(K=0)`), `c30.furry/stripes/jag/rim` (pelo, strisce, zampe, nero su nero), `c01.lobed` (nuvole e chiome da una sagoma), `c12.limb/tree/glow` (alberi, alone di una lampada), `c24.coal/cracks/paint` (cose che ardono, pennellate di solo colore), `c20` (vetro, piastrelle, tovaglia in prospettiva).
- Anelli scuri "da nodo del legno" in fondo alle forme tonde: abbassare nz (0.05-0.25 per le forme grandi) e mettere lì un tono negativo (-.35).
- Mani: prima le dita, poi la palma senza contorno sopra le radici, poi pochi segni per chiudere. Mai un guantone unico.
- Giunture (spalle, polsi): coprirle con una toppa senza contorno e ripassare solo l'esterno.
- Arti intrecciati: colori diversi, altrimenti diventano un grumo. Nero su nero: filo di luce sul bordo.
- Punte sottili, foglioline e chicchi nella versione telefono si anneriscono: farli più larghi o `outline=0 if p.simple`.
- Verde sopra l'incarnato sporca: G sotto .08 sui visi. Peli chiari su fondo scuro: `strand` con inchiostro W.
- Una luce propria nella scena (luna, lanterna): passare `light=(x,y,z)` alle forme.
- La gag funziona se il soggetto fa qualcosa a un secondo personaggio e gli sguardi si incontrano. Gli omini di contorno rendono bene a 300-400 px.
- I piedi degli oggetti si nascondono dietro qualcosa in primo piano (paglia, erba): niente finisce di colpo o galleggia.
- Vapore chiaro solo su fondo scuro. Il movimento si legge con trattini che crescono lungo una curva.
- Altre funzioni da copiare: `c28.along/between` e `c35.check` (stoffa a righe e a quadri che segue l'arto), `c40.lf/bush` (cespugli foglia per foglia), `c07.sprig` (rosmarino), `c10.fist` (pugno attorno a un manico), `c07.push` (dito che preme), `c22.splay` (mano aperta), `c22.boot` (scarpone), `c22.cloud`, `c32.flow` (acqua e schiuma), `c05.Lente` (oggetti riflessi o capovolti), `c05.blade` (filo d'erba), `c29.crumbface` (mollica), `c09.blob` (campo da un percorso trasformato).
- Vestiti tagliati dal bordo basso: far finire la forma fuori dal foglio (y 1600-1700).
- Ginocchia e gomiti: due tubi separati, prima lo stinco e sopra la coscia.
- Il viola non esiste (R+B fa bruno). Rosa: R .44, P .10. Giallo burro: W .65 + Y .74.
- Incarnato e stoffe calde spariscono su un cielo ocra: meglio grigio-azzurro.
- Sopracciglia arrabbiate: interno basso, esterno alto. Sguardi: tutte e due le pupille spinte dalla stessa parte.
- Trattini di movimento pallidi sul fondo sembrano graffi: meglio niente.
