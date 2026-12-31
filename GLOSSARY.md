# Glossario della Bestia

I termini del gioco, come li usano il codice (`bestia-web/src/engine`) e le schermate.
Il codice è in inglese; tra parentesi il nome usato nel codice.

**Partita** (`game`): una serata al tavolo, dall'inizio alla chiusura dei conti. È una sequenza di eventi: lo stato si ottiene rigiocandoli.

**Evento** (`GameEvent`): una cosa successa al tavolo (giocatore aggiunto, mano giocata, messa cambiata…). Gli eventi si salvano; tutto il resto si ricalcola.

**Esito** (`EventOutcome`): l'effetto di un evento sui soldi e sul piatto. Non si salva: il motore lo ricalcola a ogni rigioco.

**Mazziere** (`dealer`): chi dà le carte. Versa la messa nel piatto. Dopo ogni mano il mazzo passa al prossimo giocatore attivo.

**Messa** (`ante`, `baseBetCents`): la quota che il mazziere versa nel piatto quando prende il mazzo. Torna al mazziere se esce dal tavolo prima di giocare o a fine partita. Nell'esito, `ante` elenca i movimenti di messa dell'evento: negativi per chi la versa, positivi per chi se la riprende. `betCents` è la messa in vigore dopo l'evento.

**Netto della mano** (`net`): quanto un giocatore ha vinto o pagato in un evento, senza la messa. È `deltas − ante`. Quello che si mostra ai giocatori (scenette, lampo sulla TV, prese in giro, statistiche) è sempre il netto.

**Variazione** (`deltas`): il cambio di saldo di ogni giocatore nell'evento, messa compresa. Serve per i saldi; per dire «quanto hai vinto» si usa il netto.

**Piatto** (`pot`): i soldi in mezzo al tavolo, che si gioca la mano.

**Mano giocata** (`hand_played`): si gioca il piatto. Chi vince si divide il piatto in base alle prese; chi va in bestia paga.

**Bestia**: chi non fa prese in una mano. Paga quanto c'era nel piatto, e quei soldi formano il piatto successivo.

**Mano passata** (`hand_passed`): nessuno gioca; il mazzo passa e il nuovo mazziere versa la messa, così il piatto sale.

**Giro passato** (`round_passed`): passano tutti, una volta a testa. Ognuno versa la messa e il mazzo torna a chi ce l'aveva. Conta come tante mani passate quanti sono i giocatori, ma è un evento solo: si annulla in un colpo.

**Carte date male** (`misdeal`): il mazziere sbaglia a dare le carte e va in bestia da solo: paga il piatto, che raddoppia.

**Piatto diviso** (`pot_split`, `PotSplit`): un piatto alto giocato in più mani. Ogni mano divisa si gioca da sola; le bestie formano il piatto che si gioca dopo (`nextPotCents`).

**Piatto pulito** (`isPotClean`): il piatto contiene al massimo la messa. Solo così si possono cambiare il tavolo, la messa o chiudere la partita.
