# Bestia (web)

Segnapunti per la Bestia come web app: funziona su iPhone, Android e PC dal browser
(e si può aggiungere alla schermata Home). È l'evoluzione dell'app Flutter che sta
nella cartella superiore.

## Avvio

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # tutti i test: motore, serate casuali, interfaccia (master, TV, home)
npm run build   # build di produzione
```

Per le partite online (vista TV da qualsiasi dispositivo, giocatori dal telefono) vedi [SUPABASE.md](SUPABASE.md):
senza configurazione l'app salva tutto in locale.

## Struttura

| Cartella | Cosa contiene |
|---|---|
| `src/engine/` | **Motore di gioco puro** (TypeScript, nessuna dipendenza): regole, soldi in centesimi, statistiche, "chi paga chi". Coperto da test. Riutilizzabile anche in un'app nativa. |
| `src/lib/repository.ts` | Salvataggio delle partite. Oggi in `localStorage`; domani una seconda implementazione con Supabase, stessa interfaccia. |
| `src/lib/useGame.ts` | Hook React: carica la partita, valida ogni azione con il motore, gestisce annulla. |
| `src/app/page.tsx` | La home: partite in corso di tutti i giochi, le copertine da cui si sceglie il gioco, codice, TV, collezione, compagnie, ultime partite. |
| `src/lib/avvisi/`, `src/app/api/avvisi/`, `public/sw.js` | Le notifiche quando parte una partita della compagnia: accenderle, mandarle (dal sito, con chi avvisare deciso dal database), mostrarle e aprire la partita. Vedi SUPABASE.md, passo 7. |
| `src/home/` | I giochi della home (`giochi.tsx`, copertine in `public/giochi`: inquadrature delle scene 3D) e le loro partite messe insieme (`partite.ts`). |
| `src/app/bestia/` | Le partite di Bestia: elenco e creazione. |
| `src/app/partita/[id]/` | Schermata del master: giocatori, passa, gioca mano (vincitori → bestie), società, messa, cronologia, fine partita. |
| `src/app/tv/[id]/` | Vista da proiettare: classifica, andamento, piatto, ultime mani; a fine partita mostra chi paga chi. |
| `src/app/mercante/` | L'altro gioco, il Mercante in Fiera: partite, banco di chi conduce (`[id]`), telefono del giocatore (`g/[code]`), TV (`tv/[code]`), `statistiche`. |
| `src/mercante/` | Motore, salvataggi, statistiche e pezzi del Mercante. Con la Bestia ha in comune solo account, personaggi e compagnie: partite, tabelle e statistiche sono sue (`stats.ts`, `groupStats.ts`), e quelle della Bestia non le leggono. La classifica generale di una compagnia (`overallOf`) prende i due saldi già calcolati e li somma. Le figure (`public/mercante/`) si rifanno con [`mercante-pipeline`](../mercante-pipeline). |
| `src/app/biliardo/` | Il terzo gioco, il biliardo (palla 8, in due o a coppie): partite, sala di gioco (`g/[code]`), TV (`tv/[code]`), `prova` contro il computer, `statistiche`. |
| `src/biliardo/` | Tutto il biliardo. `physics.ts` simula il tiro, `engine.ts` ha le regole (ogni tiro è un evento con il suo esito, così tutti i telefoni vedono lo stesso), `regia.ts` decide cosa si vede adesso, `alto.ts` è la vista 2D e `sala3d/` la sala con gli omini dei giocatori. `useChat.ts` e `Chiacchiere.tsx` sono la chat della partita. Con gli altri giochi ha in comune solo account, personaggi e compagnie: le statistiche (`stats.ts`) contano vittorie, non soldi, e non entrano nella classifica generale. |
| `src/app/sparatutto/` | Il quarto gioco, lo sparatutto in 3D alle spalle del personaggio, a squadre o tutti contro tutti: chi gioca e con che regole, `gioca` è la partita da soli, `s/[code]` la stanza dove ognuno gioca dal suo telefono (`camucia` rimanda a `/camucia`, dove GTA Camucia si è spostata). |
| `src/sparatutto/` | Tutto lo sparatutto. `mondo.ts` simula la partita senza disegnarla (regole, colpi, punti), `computer.ts` muove tutti tranne chi gioca, `arena.ts` è Piazza della Repubblica a Cortona (pianta da OpenStreetMap, pendenze in `quote.ts`), `scena3d/` la disegna. Si gioca in orizzontale o in verticale (`verso.ts` gira il gioco anche se il telefono ha la rotazione bloccata): `scena3d/lente.ts` tiene i due versi alla pari, con lo stesso ingrandimento e una freccia sul bordo per gli avversari che l'altro verso vedrebbe. `rete/` lo porta su più telefoni: `stanza.ts` tiene insieme la partita (chi fa da arbitro cambia da solo se sparisce), `filo.ts` collega i telefoni direttamente (WebRTC) e ripiega su un canale di Supabase. Anche GTA Camucia (`src/paese/`) cammina su questo mondo, dentro tutta Camucia (`mappe/camucia.ts`): `scena3d/camucia.ts` costruisce le case a zone attorno a chi gioca e `branco.ts` disegna alberi e macchine tutti insieme; i dati, `mappe/camucia-dati.ts`, li scrivono gli script di `scripts/camucia/`. Nessuna tabella: scelte e conti restano sul dispositivo. |
| `src/app/kart/` | Il quinto gioco, Kartmucia: su che pista (Camucia, il centro di Cortona o il Parterre), chi corre e con che regole, `gioca` è la gara, da soli contro il computer, in verticale o in orizzontale. |
| `src/kart/` | Tutto Kartmucia. `mondo.ts` simula la gara senza disegnarla (guida, derapate, scontri, oggetti, giri), `computer.ts` guida gli altri, `piste.ts` è l'elenco delle piste con turbo, rampe e casse, `pista.ts` ne fa un giro su cui si guida, `camucia/`, `cortona/` e `parterre/` sono i dati dei posti veri (li scrive `../kart-pipeline`), `inquadratura.ts` fa vedere la stessa strada qualunque sia la forma dello schermo, `scena3d/` disegna (`citta.ts` quello che hanno in comune, `camucia.ts`, `cortona.ts` e `parterre.ts` il resto, `negozi.ts` le insegne e le vetrine). Al Parterre si va avanti e indietro sulla stessa strada e si parte metà per parte, così i frontali capitano davvero. |
| `src/app/camucia/` | Il sesto gioco, GTA Camucia: un paese solo, sempre aperto. Non si crea niente e non si sceglie niente: si entra e si è in strada con chi c'è. |
| `src/paese/` | Tutto GTA Camucia. `paese.ts` fa vivere il paese attorno a chi gioca sopra il mondo dello sparatutto (`World.extra`), senza nemici tra chi gioca (`peace`): `strade.ts` (corsie, marciapiedi, percorsi), `traffico.ts` e `auto.ts` (chi guida, e come si guida), `gente.ts`, `difesa.ts` (sparare ai paesani, e chi risponde), `negozi.ts` (cosa si compra nei locali), `volo.ts` (piccioni), `treno.ts` (treno e campane, all'ora vera: uguali per tutti), `lavori.ts` (consegne e soldi) e `carte.ts` (le quaranta carte nascoste). `rete.ts` è il canale unico dove ci si incontra, sul filo di `sparatutto/rete/`: passano posizioni, macchine prese e frasi; traffico e paesani sono di ogni telefono. `scena.ts` disegna, `Giro.tsx` è lo schermo. I paesani (`paesani.ts`) sono l'omino di sempre con i vestiti di `vestiti.ts`: `node scripts/paesani.mjs` ne fa le copie leggere in `public/camucia/paesani.glb`, da rifare se cambiano i vestiti o i modelli. Nessuna tabella: soldi e carte restano sul dispositivo. |
| `src/components/GameSwitch.tsx` | Il selettore Bestia / Mercante / Biliardo in cima a partite e statistiche; fra le partite ci sono anche lo Sparatutto e Kartmucia. |
| `src/app/g/[code]/` | Pagina che si apre dal QR del master: "Sono io" (prendo il posto di un giocatore) o "Chiedo di sedermi" (solo online). |
| `src/app/gioca/[id]/` | Vista del giocatore sul proprio telefono: saldo, avvisi (tocca a te fare le carte, ultima mano), tavolo, conti finali personali. |
| `src/app/guarda/[code]/` | Per chi non gioca: tavolo, classifica e ultime mani in diretta. Chi dice il suo nome si siede in platea, lo vedono tutti (sul tavolo 3D al posto della band) e può mandare le reazioni (solo online; niente viene salvato: `src/lib/useReactions.ts`). |
| `src/lib/online.ts` | Posti presi, richieste di sedersi e profili su Supabase; `useOnline.ts` li tiene aggiornati in tempo reale. |
| `src/lib/avatar/` | Personaggi dei giocatori: `catalog.json` (generato da `../avatar-pipeline`, non modificarlo a mano), regole di composizione (`catalog.ts`) e salvataggio per nome (`store.ts`). |
| `src/components/Character*.tsx` | Disegno del personaggio a livelli sovrapposti ed editor (scheda giocatore → "Crea personaggio"). |
| `public/avatars/` | Immagini dei pezzi (generate da `npm run export` in `../avatar-pipeline`). |

## Come funziona il motore

La partita è una **sequenza di eventi** (`game_started`, `player_added`, `player_left`,
`bet_changed`, `hand_passed`, `round_passed`, `hand_played`, `game_ended`). Lo stato si ottiene
rigiocandoli con `replay()`. Ne derivano:

- annulla illimitato (si toglie l'ultimo evento, anche dopo aver chiuso il browser);
- statistiche esatte (non si leggono più i testi dei log);
- in futuro la stessa sequenza salvata sul database alimenta vista TV, storico e debiti.

I posti seguono il giro del tavolo in senso orario, che è l'ordine in cui passa il mazzo. Chi arriva a partita
iniziata sceglie dopo chi sedersi (`seatAfter` in `player_added`); si entra e si esce solo a piatto pulito
("sbestiati") e senza superare il massimo dei giocatori. Ogni giocatore tiene il suo colore per tutta la serata.

Regole riprese dall'app Flutter: minimo 5 / massimo 10 giocatori (configurabili),
messa divisibile in 3 parti, tavolo e messa modificabili solo a piatto pulito,
vincite 3/3, 2/3 + 1/3 o 1/3 a testa, ogni bestia paga l'intero piatto, le società
dividono vincite e penalità. I centesimi indivisibili vanno ai primi in ordine di posto.

## Prossimi passi

1. **Supabase**: database, login, aggiornamenti in tempo reale → vista TV da qualsiasi dispositivo, solo il master scrive.
2. Inviti e guest (con possibilità di rivendicare il profilo guest).
3. Storico personale e statistiche.
4. Registro debiti stile Splitwise con chiusura dei debiti.
5. PWA installabile e, se servirà, app nativa con Capacitor.
