# Le schermate dei professionisti: uguali per mestiere o personalizzabili

Type: grilling
Status: resolved
Blocked by: —
Mappa: [Registrazione 25 del collaboratore di ƎE](../map.md)

## Domanda (Question)

Riguarda i punti 11 e 12 della [restituzione](../restituzione.md). Nella conversazione si immagina un pannello per ogni professione: amministratore, geometra, altri tecnici. L'utente propone modelli già pronti da scegliere e ritoccare, un editor semplice e, più avanti, una descrizione scritta o a voce che costruisce la schermata da sola, forse a pagamento. Il collaboratore chiede che sia semplice. Che strada si scrive per quando i professionisti avranno una loro schermata?

## Fatti (Facts)

- *Nei documenti:* cliente, agenzia e tecnico hanno spazi distinti (§4). I tecnici entrano con il percorso 2 (D5), durante il pilota; nel percorso 1 c'è solo l'elenco dei tecnici della casa con «Chiama» (pezzo 13). L'abbonamento per i tecnici con un gestionale, l'assistente AI e le altre agenzie sono fuori dalla prima versione (§5.4, §5.9, T7). Gli amministratori sono rimandati allo studio (19/12/2026). Nessuna regola dice come sono le schermate dei professionisti.
- *Deduce l'agente:* il bisogno vero, detto dall'utente stesso, è sapere come lavora ogni mestiere; senza, i modelli non si possono fare. Una schermata per mestiere, uguale per tutti, è più semplice da costruire, provare e spiegare, e un nuovo professionista la impara una volta. Una descrizione che costruisce la schermata usa l'intelligenza artificiale, fuori dalla prima versione.
- *Dopo la decisione del ticket 02 (20/12/2026):* quale programma usano oggi e come lavorano amministratori e tecnici di ƎE si chiede già al collaboratore (PRODUCT.md §10.10). Quando arrivano le risposte l'utente valuterà se anticipare lo studio o un pannello dei tecnici.
- *Manca:* le risposte su come lavorano oggi i tecnici di ƎE e gli amministratori, e cosa vorrebbero vedere.

## Bisogno e alternative

**Bisogno vero.** È dei professionisti: trovare subito il loro lavoro (richieste, case, documenti) nel modo in cui lavorano. È anche dell'utente, che deve poter mantenere da solo le schermate di tutti.

- **A. Nulla:** l'idea resta nella conversazione; si deciderà nella specifica del percorso 2.
- **B. Forma minima:** l'idea va in §5.9 (modelli per mestiere da scegliere e ritoccare, editor, descrizione scritta o a voce come extra a pagamento) per dopo il pilota.
- **C. La proposta:** si progetta ora un pannello personalizzabile, con modelli ed editor, per amministratori e tecnici. Va contro T7 e la decisione del 19/12/2026 e aggiunge lavoro prima del pilota.
- **D. Diversa:** B, più un ordine per quando i professionisti avranno una schermata. Prima una schermata fissa per ogni mestiere, uguale per tutti, disegnata dopo aver sentito 2–3 persone di quel mestiere: per i tecnici nella specifica del percorso 2, per gli amministratori nello studio. Modelli, editor e descrizione a voce si valutano solo dopo, se l'uso dice che servono.

**Raccomandazione dell'agente: D.** Risponde al bisogno che l'utente stesso ha nominato (sapere come lavora ogni mestiere) e tiene il prodotto uguale per tutti. L'idea dei modelli non si perde.

**Esito proposto:** da rimandare, con l'ordine di D.

**Dove cade:** PRODUCT.md §5.9 e §12; una nota per la specifica del percorso 2 in START_HERE.md. Nessun pezzo del percorso 1.

## Risposta (Answer)

20/12/2026, **scelta D dell'utente** (raccomandazione dell'agente), in chat: «prima una schermata fissa per mestiere, poi i modelli». Registrata in PRODUCT.md §5.9 e §12.

- Quando tecnici o amministratori avranno una loro schermata: prima una schermata fissa per ogni mestiere, uguale per tutti, disegnata dopo aver sentito come lavorano 2–3 persone di quel mestiere. Per i tecnici nella specifica del percorso 2, partendo dalle risposte chieste al collaboratore (§10.10); per gli amministratori nello studio.
- Modelli da scegliere e ritoccare, editor semplice e descrizione scritta o a voce solo dopo, se l'uso dice che servono. La descrizione a voce usa l'intelligenza artificiale, fuori dalla prima versione (T7).
- Non cambia quando entrano i tecnici (percorso 2, D5) né lo studio sugli amministratori (19/12/2026).

*Scartate:* A, niente; B, solo l'idea scritta; C, pannello personalizzabile progettato ora.

## Commenti (Comments)

- 20/12/2026, opzioni portate in chat con un esempio inventato (Mario Russo, idraulico di ƎE, che riceve le richieste; lo Studio Bassi che un giorno vedrebbe i documenti del palazzo), con pro e contro di ciascuna: A, niente; B, l'idea per dopo il pilota; C, pannello personalizzabile ora; D, B più l'ordine «prima fisse per mestiere, poi i modelli». Risposta dell'utente: «Prima una schermata fissa per mestiere, poi i modelli».
