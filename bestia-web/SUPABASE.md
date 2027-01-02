# Collegare Bestia a Supabase

Con Supabase le partite sono online: la vista TV funziona da qualsiasi dispositivo e, nei
prossimi passi, i giocatori potranno unirsi dal proprio telefono. Senza Supabase l'app
continua a funzionare come prima, salvando tutto sul dispositivo del master.

Ci vogliono circa 10 minuti. Il piano gratuito basta.

## 1. Crea il progetto
1. Vai su [supabase.com](https://supabase.com), accedi e premi **New project**.
2. Nome: `bestia`. Regione: **Central EU (Frankfurt)**, la più vicina all'Italia.
3. Scegli una password per il database e salvala da qualche parte: all'app non serve, ma potrebbe servire a te.
4. Aspetta un paio di minuti che il progetto sia pronto.

## 2. Permetti l'accesso come ospite
I giocatori entrano senza registrarsi, come "ospiti anonimi".

**Authentication → Sign In / Providers** → attiva **Allow anonymous sign-ins** → **Save**.

## 3. Crea le tabelle
1. Apri **SQL Editor** → **New query**.
2. Incolla tutto il contenuto di [`supabase/migrations/0001_partite.sql`](supabase/migrations/0001_partite.sql).
3. Premi **Run**. Deve comparire *Success. No rows returned*.

Lo script crea partite, eventi, posti e richieste per unirsi, insieme alle regole di
sicurezza: solo il master scrive la sua partita, tutti gli altri possono solo leggerla.

Poi, sempre nel SQL Editor, esegui anche gli altri script in [`supabase/migrations/`](supabase/migrations/),
**in ordine e una volta sola**:
- `0002_giocatori.sql` (una riga): i personaggi che i giocatori creano sul proprio telefono compaiono subito su master e TV;
- `0003_salvataggi_sicuri.sql`: con la rete ballerina o con la partita aperta su due dispositivi del master, una mano
  non viene mai registrata due volte (l'app funziona anche senza, ma senza questo controllo).
- `0004_personaggi_condivisi.sql`: i personaggi creati sul telefono del master si vedono anche sui telefoni dei giocatori
  e sulla TV (senza, li vede solo il master).
- `0005_account.sql`: account con username e password (vedi il passo 6), e "Elimina account" che non cancella le
  partite condotte da master.
- `0006_compagnie.sql`: compagnie di amici con codice invito, membri (anche ospiti senza account) e amministratori.
- `0007_partite_compagnie.sql`: partite dentro le compagnie, giocatori legati ai membri, e partite non più leggibili da
  chiunque (solo master, membri della compagnia, chi è seduto o chi l'ha aperta con codice/link). Va eseguito **dopo**
  che il sito pubblicato ha la versione dell'app che lo conosce: le versioni precedenti non trovano più le partite
  degli altri dal codice.
- `0008_storico.sql`: risultati salvati a fine partita, "Le mie partite" e import delle partite fatte in locale.
- `0009_bustine.sql`: bustine, gettoni e album. I capelli restano liberi; gli altri pezzi del personaggio si
  sbloccano aprendo bustine (una di benvenuto, una al giorno, o comprate con i gettoni guadagnati giocando). Finché
  non lo esegui, l'app lascia tutti i pezzi liberi come prima. Se aggiungi pezzi al catalogo, dai loro una rarità in
  `src/lib/avatar/rarity.json` ed esegui nel SQL Editor l'SQL stampato da `npm run avatar:sql`.
- `0010_obiettivi.sql`: obiettivi una tantum e 3 sfide a settimana, con premi in gettoni o bustine. Il master
  salva a fine partita anche le statistiche della serata di ognuno; quelle delle partite già giocate le completa il
  telefono del master la prima volta che apre "Obiettivi". Finché non lo esegui, la voce Obiettivi non compare.
- `0011_calendario.sql`: era per il calendario dell'avvento, tolto dall'app. **Va eseguito lo stesso**: gli script dopo
  (doppioni, scambi, regali) usano una sua funzione, e senza la collezione non si apre.
- `0012_festa.sql`: festa al tavolo, cioè gli obiettivi sbloccati in una serata, mostrati sulla TV a fine partita e
  in un popup sul telefono di chi li ha presi. Finché non lo esegui, a fine partita non compare niente in più.
- `0013_vetrina.sql`: vetrina degli obiettivi di ogni membro della compagnia, con i più rari in alto e quanti nella
  compagnia li hanno. Si apre toccando un membro nella pagina della compagnia.
- `0015_doppioni.sql`: i doppioni delle bustine non diventano più subito gettoni: finiscono nell'armadietto, dove
  si tengono per gli scambi o si scartano (durante lo sbusto o quando vuoi) per gli stessi gettoni di prima. Va
  eseguito **dopo** che il sito pubblicato ha la versione dell'app che lo conosce. Finché non lo esegui, i doppioni
  diventano gettoni come prima.
- `0016_scambi.sql`: scambi di doppioni nella compagnia. Un annuncio dice quale pezzo cerchi e mette da 1 a 3 tuoi
  doppioni tra cui scegliere (100 gettoni, al massimo 3 annunci aperti); chi ha il pezzo cercato come doppione ne
  sceglie uno e lo scambio è immediato. Finché non lo esegui, nell'armadietto la scheda Scambi non compare.
- `0017_regalo_scambi.sql`: un annuncio di scambio costa 60 gettoni invece di 100, e chi ha già un account trova al
  prossimo accesso un popup che spiega gli scambi e gli regala una bustina d'oro (per i doppioni scartati in
  automatico fino a 0015). Va eseguito **prima** di pubblicare l'app che lo conosce: senza, l'app mostrerebbe
  60 gettoni ma il database ne chiederebbe ancora 100. I regali stanno nella tabella `gifts` (il testo del popup
  in `src/lib/gifts.ts`): li riceve chi aveva l'account prima che il regalo fosse creato.
- `0018_regalo_gettoni.sql`: il regalo degli scambi dà anche 60 gettoni per il primo annuncio; chi aveva già
  riscattato la sola bustina li riceve quando esegui il file (una volta sola, si può rieseguire).
- `0020_regalo_natale.sql`: il regalo di Natale, 10 bustine d'oro per **tutti** gli account (anche chi si iscrive
  dopo). Resta chiuso e invisibile finché il custode non lo sblocca dalla pagina Profilo: da quel momento i telefoni
  con l'app aperta mostrano subito il popup. Il custode è l'account `vio`: se non esiste, il file si ferma con un
  errore e non cambia niente.
- `0021_natale_in_bestia.sql`: **non serve più**, si può saltare (era per "Natale in Bestia", il film della stagione 2026,
  tolto dall'app). Se l'hai già eseguito non dà fastidio.
- `0022_mercante.sql`: l'altro gioco, il **Mercante in Fiera** (`/mercante`), con la vista TV e i telefoni dei
  giocatori. Crea solo tabelle e funzioni sue (`mercante_…`) e non cambia niente della Bestia; account e personaggi sono
  gli stessi dei due giochi. Finché non lo esegui, il Mercante funziona lo stesso ma solo sul dispositivo di chi conduce,
  senza telefoni collegati.
- `0023_mercante_account.sql`: se chi conduceva una partita di Mercante elimina l'account, la partita resta a chi ci ha
  giocato (come nella Bestia). Va dopo la `0022`.
- `0024_mercante_compagnie.sql`: partite di Mercante dentro le compagnie, che sono le stesse della Bestia e qui vengono solo
  lette. Le vedono tutti i membri e chi ha un account trova le sue carte senza codice. Va dopo la `0023`. Senza, il
  Mercante funziona ma non si può scegliere la compagnia.
- `0025_mercante_carte_mostrate.sql`: nel Mercante ognuno tiene le sue carte coperte e decide dal telefono quali mostrare
  a tutti. Va dopo la `0022`. Senza, le carte restano tutte coperte.
- `0026_biliardo.sql`: il terzo gioco, il **biliardo** (`/biliardo`), con i telefoni dei giocatori, la TV e le compagnie.
  Crea solo tabelle e funzioni sue (`biliardo_…`) e non cambia niente di Bestia e Mercante. Finché non lo esegui, il
  biliardo funziona lo stesso ma solo su un dispositivo (ci si passa il telefono) e contro il computer.
- `0027_avvisi.sql`: gli **avvisi sul telefono** quando parte una partita della compagnia. Da solo non basta: serve anche
  il segreto su Vercel (passo 7). Finché manca uno dei due tutto il resto funziona come prima.
- `0028_biliardo_chat.sql`: la **chat** dentro la partita di biliardo, per chi gioca e chi guarda. Va dopo la `0026`. Finché
  non lo esegui, il bottone della chat non compare e il biliardo funziona come prima.

## 4. Copia URL e chiave pubblica
Vai in **Project Settings → API Keys** (o **Data API**) e copia:
- **Project URL**, del tipo `https://abcdefgh.supabase.co`;
- la chiave **publishable** (`sb_publishable_…`). Se il progetto mostra le chiavi "legacy", va bene anche la chiave **anon**.

Queste due informazioni sono pubbliche per natura: finiscono comunque nel codice che il browser scarica, e a
proteggere i dati sono le regole del passo 3. **Non copiare mai la chiave `service_role` / `secret`.**

## 5. Inseriscile nell'app
Puoi mandarle in chat a Claude, oppure fare da solo:
1. In `bestia-web`, copia `.env.example` in un nuovo file `.env.local`.
2. Incolla i due valori:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://abcdefgh.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
   ```
3. Riavvia il server di sviluppo (`npm run dev`).

`.env.local` resta solo sul tuo computer: non va su git.

## 6. Account con username e password
Gli account non usano email vere: l'app ricava dall'username un indirizzo finto (`nome@giocatori.bestia-score-keeper.vercel.app`)
che non riceve posta. Perché funzioni, Supabase non deve chiedere di confermarlo:

**Authentication → Sign In / Providers → Email** → spegni **Confirm email** → **Save**.

Se resta acceso, la registrazione si ferma con un messaggio che rimanda qui (e Supabase proverebbe a spedire una mail
all'indirizzo finto).

**Password dimenticata**: chi è ancora collegato sul suo telefono la cambia dal profilo, senza quella vecchia.
Altrimenti la reimposti tu dal **SQL Editor** (non usare "Send password recovery" della dashboard: manderebbe una mail
all'indirizzo finto). Sostituisci username e password temporanea, esegui, comunicagliela: poi la cambierà dal profilo.
```sql
update auth.users
   set encrypted_password = extensions.crypt('password-temporanea', extensions.gen_salt('bf'))
 where email = 'username@giocatori.bestia-score-keeper.vercel.app';
```
Deve rispondere *Success. 1 row affected*; con 0 righe l'username è scritto male.

## 7. Avvisi sul telefono
Quando qualcuno crea una partita **in una compagnia** (Bestia, Mercante o biliardo), gli altri membri ricevono una
notifica: la toccano e sono nella partita. Nello sparatutto si chiama la compagnia con un tasto dentro la stanza.

Una volta sola, per tutti:
1. Esegui `0027_avvisi.sql` nel SQL Editor.
2. Su Vercel, **Settings → Environment Variables**, aggiungi `AVVISI_SEGRETO`: una frase lunga a caso, almeno 24
   caratteri (va bene quella che propone il gestore di password). È segreta: non mandarla a nessuno, non metterla su git e
   non darle un nome che comincia con `NEXT_PUBLIC_`.
3. Ripubblica il sito (**Deployments → Redeploy**): le variabili valgono dalla pubblicazione successiva.

Poi ognuno, sul suo telefono:
1. entra con il suo account (gli ospiti non possono riceverli) ed è nella compagnia;
2. su **iPhone** (iOS 16.4 o più recente) aggiunge prima l'app alla schermata Home: Safari → Condividi → «Aggiungi alla
   schermata Home», e la apre da lì. Su Android basta Chrome;
3. tocca **Accendi gli avvisi** nella home, o l'interruttore in **Profilo → Impostazioni**. Arriva subito un avviso di prova.

Se cambi `AVVISI_SEGRETO`, ogni telefono si riallinea da solo la prossima volta che apre la home o il profilo; fino ad
allora lì non arriva niente.

## Prima di una serata
- **Pausa del progetto**: nel piano gratuito Supabase mette in pausa i progetti dopo una settimana senza attività.
  Il sito su Vercel chiama ogni mattina `/api/keepalive` (vedi `vercel.json`), che fa una lettura leggera e lo tiene
  sveglio. Se comunque trovi il progetto in pausa, lo riattivi dalla dashboard di Supabase (**Restore**).
- **Accessi ospite**: Supabase limita gli accessi anonimi a 30 all'ora per indirizzo IP. Con il Wi-Fi di casa tutti i
  telefoni escono con lo stesso indirizzo: per una serata normale basta, ma se serve si alza in
  **Authentication → Rate Limits** (voce degli accessi anonimi).

## Da sapere
- **Le partite salvate in locale non vengono trasferite**: con Supabase attivo l'app parte con l'elenco vuoto.
- **Chi è il master**: l'utente che crea la partita. Senza account è l'ospite anonimo del telefono: se cambi telefono o
  cancelli i dati del browser, perdi il ruolo di master sulle partite vecchie. Con un account (passo 6) le ritrovi
  entrando con username e password da qualsiasi dispositivo.
- **Per usarla durante una serata** l'app va pubblicata online, per esempio su Vercel (gratuito). Oggi il server di
  sviluppo si raggiunge solo dalla stessa rete Wi-Fi.
