# Specifica: scadenze, promemoria e pagamento

Type: grilling
Status: claimed
Blocked by: 03
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Una volta nello spazio, come vive una bolletta fino a «pagata» o «addebitata»? Cosa vede l'inquilino nella home e quando riceve un promemoria?

Già deciso: la home mostra ciò che richiede attenzione, per esempio una bolletta da pagare; vedere l'avviso non vuol dire averla pagata (PRODUCT.md §5.3); niente pagamento nell'app, solo il [canale di pagamento](../../../GLOSSARY.md) esistente (§7.6); le [bollette domiciliate](../../../GLOSSARY.md) si segnano una volta; il **codice per il tabaccaio** con il codice originale ritagliato, gli avvisi su commissione e scontrino e «segna come pagata» (§12, 30/11/2026); mostrare il codice non cambia lo stato (§7.4).

Da decidere, almeno:
- quali stati ha una bolletta e quali si ricavano dai fatti, come per il canone (stati ricavati, mai scritti a mano);
- «segna come pagata»: con quale prova (foto dello scontrino, ricevuta della banca, niente) e come si annulla un errore;
- promemoria: quando, quanti, su quale canale (email, SMS, solo nell'app), cosa dicono senza mostrare il contenuto fuori dallo spazio;
- la bolletta domiciliata il cui addebito non va a buon fine (oggi la piattaforma non può saperlo);
- importi al centesimo e separatore delle migliaia, come per il canone.

## Commenti (Comments)

Dal ticket [Specifica: come arriva una bolletta](03-specifica-arrivo.md) (2/12/2026, PRODUCT.md §10.11): qui si decidono anche il canale e la frequenza degli avvisi «è arrivata una bolletta» e «la bolletta attesa non è arrivata», e cosa succede a una bolletta da confermare che l'inquilino non conferma. Una bolletta entra nelle scadenze solo dopo la conferma; un doppione in attesa di risposta non entra; la bolletta sostituita non si paga.

Discussione del 2/12/2026, una decisione alla volta in chat. Prova sulle bollette non chiusa: ogni automatismo è «da confermare con la prova». Vincoli: le otto strade di «Cosa chiede il percorso 3 alle fondamenta» (PR #86, non ancora unita; voci 5 e 8 sul lavoro notturno e sui messaggi di più tipi) e il percorso 1 finito.

**B1. Stati della bolletta** (confermata dall'utente, opzione consigliata). Ricavati dai fatti, mai scritti a mano: *da confermare* (arrivata, dati proposti); *da pagare* (confermata, scadenza non passata); *scaduta* (scadenza passata, non segnata come pagata); *segnata come pagata* (l'inquilino l'ha detto; si vede quando e se c'è lo scontrino, che resta un dettaglio e non uno stato); per la domiciliata *addebito previsto* il giorno dell'addebito e poi *addebito passato*, dedotto dalla data e non confermato da nessuno; *sostituita*. Parole sullo schermo al design. Esempio usato: Maria Rossi, luce «Lumen Energia» 84,30 € con scadenza 15/3/2027, gas «GasNord» domiciliato il 20/3/2027 (inventati). *Scartate:* solo «da pagare» e «pagata» («pagata» fa credere che Connetto lo sappia, contro §7.4; la scaduta sembra uguale a quella che scade fra un mese); due stati di pagata, con o senza scontrino (più parole e un senso di colpa per chi paga dall'app della banca senza ricevuta). *Motivo:* Connetto non sa mai se il fornitore ha incassato (§7.4): la parola dice solo ciò che sa.

**B2. «Segna come pagata»** (confermata dall'utente, opzione consigliata). Un tocco: data del pagamento proposta (oggi, si cambia) e invito, non obbligatorio, a fotografare subito lo scontrino o allegare la ricevuta, aggiungibile anche dopo; la bolletta diventa *segnata come pagata* e i promemoria si fermano. Errore: «non l'ho pagata» la riporta a *da pagare* o *scaduta*; nella storia restano il segno e la sua rimozione con le date (§7.3, §7.8). Codice per il tabaccaio riaperto su una bolletta già segnata: «L'hai segnata come pagata il …: se l'hai già pagata, non pagarla di nuovo» (§7.5). Esempio: Maria paga la luce il 10/3, il 12/3 toglie il segno messo per sbaglio sull'acqua. *Scartate:* prova obbligatoria (chi paga dall'app senza ricevuta resterebbe con la bolletta da pagare e i promemoria); solo il tocco senza data né invito (si perde lo scontrino quando serve e il report non sa quando è stata pagata). *Motivo:* la ricerca (bollette.md, aggiunta del 29/11/2026) dice che perdere lo scontrino può costare un secondo pagamento; la prova si offre senza fermare chi non l'ha.

**B3. Promemoria: quando, quanti, dove** (confermata dall'utente, opzione consigliata). Al massimo due per bolletta: uno qualche giorno prima della scadenza (anticipo fissato da ƎE come per il canone, si osserva nel pilota) e, solo se non è segnata come pagata, uno il giorno dopo la scadenza («risulta scaduta»), poi più nulla. Bollette che scadono vicine: un messaggio solo. Domiciliata: un avviso qualche giorno prima dell'addebito («controlla di avere il necessario sul conto»), niente dopo. Canale come nel percorso 1: email, SMS per chi ha solo il cellulare; la bolletta è sempre in cima alla home. L'inquilino può spegnere i promemoria per una bolletta o per tutti. Esempio: luce e acqua al 15/3 (un messaggio il 12/3, uno il 16/3 se non segnate), gas domiciliato al 20/3. *Scartate:* solo dentro Connetto (chi non apre l'app non è avvisato); più promemoria fino alla segnatura (troppi messaggi e SMS, disturbo per chi ha pagato senza segnare). *Motivo:* il promemoria è uno dei motivi del servizio; pochi messaggi utili e pochi SMS; il promemoria serve solo all'inquilino, quindi un avviso dopo la scadenza non è il sollecito che §10.5 esclude per il canone.

**B4. Cosa dicono i promemoria** (confermata dall'utente, opzione consigliata). Solo il fatto e la data, senza fornitore, servizio né importo, e mai un link o un codice per pagare: «ƎE · Connetto: hai 2 bollette che scadono il 15/3. Le trovi nel tuo spazio delle bollette.»; l'email ha il collegamento per entrare in Connetto, i dettagli si vedono dopo l'accesso. Mittente e risposte come nel percorso 1 (§10.5). *Scartate:* anche il servizio (meno riservato su telefono bloccato e computer condiviso, testo lungo negli SMS); tutto, con importo e codice (contro §10.5 e §7.9, e uguale ai messaggi delle truffe). *Motivo:* chi vede il messaggio per caso non scopre niente, e l'inquilino impara che Connetto non chiede mai di pagare da un messaggio.
