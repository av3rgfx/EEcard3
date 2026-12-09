# Fondamenta, sessione 1.1: revisione delle pagine d'accesso e storie di prova

Type: revisione (scheda di revisione e «prima e dopo»)
Status: resolved
Piano: [docs/PIANO.md](../../docs/PIANO.md), riga 1.1; regola della revisione in [DESIGN.md](../../DESIGN.md), «Pacchetto per il controllo B (percorso 1)», «Revisione dell'esperienza durante la costruzione»

Aperta il 9/12/2026. Parere esperto dell'agente, non un'evidenza con persone. Fonti lette: DESIGN.md «Accesso, tessera e situazioni comuni», «Richieste del collaboratore di ƎE» («Ferma l'accesso»), «Testi dell'interfaccia», «Interazioni e stati»; ARCHITECTURE.md «Accesso», «Richieste del collaboratore di ƎE», «Esiti del pezzo 0», «Cosa chiede il percorso 3 alle fondamenta», voce 2; PRODUCT.md §7.1. Solo dati inventati; nessun codice dell'app.

Persone inventate: Luca Benassi (inquilino, Via dei Tigli 14), Marta Ferri (proprietaria), Sara Bianchi (operatrice di ƎE). Ora di esempio: martedì 15 dicembre 2026, 10:42.

## Scheda 1. Il cliente entra con il codice

- **Passi oggi (design approvato):** apre Connetto (dal link del banco, con «Ciao Luca, manca un passo», o dalla schermata Home) → scrive email o cellulare → «Chiedi il codice» → legge «Il codice di 6 cifre parte verso … se è l'email che hai lasciato in agenzia» → apre posta o SMS → scrive o incolla il codice → «Entra» → la prima volta il benvenuto, poi la casa. Dopo 30 giorni si rifà.
- **Cosa deve sapere:** quale email o cellulare ha lasciato in agenzia; che vale solo l'ultimo codice; che il codice dura 10 minuti; che ogni 30 giorni ne serve uno nuovo.
- **Dove può sbagliare:**
  - scrive un'altra email (quella di casa invece di quella lasciata): nessun errore, per non dire chi è iscritto; il rimedio è il primo di «Il codice non arriva?». Regge.
  - usa un codice vecchio: coperto da «ogni nuovo codice sostituisce quello prima». Regge.
  - **il conto dei tentativi è sbagliato:** il testo approvato il 25/10/2026 dice «Ti restano 4 tentativi», ma dal 31/10/2026 un codice regge 3 errori e la pausa arriva dopo 5 di fila: al terzo errore il codice muore mentre la persona crede di averne ancora. → Proposta 1.
  - il codice scade mentre cerca il messaggio, o chiede troppi codici: **nessun testo disegnato**. → Proposta 1.
  - al telefono, dall'app sulla schermata Home, aprire la posta può far ricaricare la pagina e perdere il passo del codice. → Scelta dell'agente A.
  - scrive «+39 333 123 4567» o «Luca.Benassi@Esempio.it»: va riconosciuto lo stesso. → Scelta dell'agente C.
- **Cosa si può togliere o anticipare:** niente da togliere (la frase «se è l'email che hai lasciato in agenzia» serve a non rivelare chi è iscritto). Non si manda il codice da solo all'apertura del link del banco: i programmi di posta aprono i link da soli e farebbero partire codici.

## Scheda 2. L'operatore crea la prima passkey dall'invito

- **Passi oggi:** non disegnati. Scritto solo: invito di chi mantiene, valido una volta e 1 ora, dato di persona o al telefono, mai all'email; subito una seconda passkey su un altro dispositivo; ripiego la chiavetta in agenzia; il recupero è un nuovo invito.
- **Cosa deve sapere:** dove si entra (non è la pagina dei clienti); che l'invito dura un'ora; cosa chiederà il computer (impronta, viso o PIN); perché serve la seconda passkey.
- **Dove può sbagliare:**
  - un link non si detta al telefono: l'invito ha bisogno di una forma che si legge a voce. → Proposta 4.
  - annulla la finestra del sistema o il computer del banco non ha l'impronta: l'invito non deve consumarsi. → Scelta dell'agente D.
  - qualcuno chiama chi mantiene fingendosi l'operatrice e si fa dare l'invito: lo limita l'avviso già deciso all'operatore e a chi mantiene quando si usa un invito; in più, la regola di richiamare al numero dell'agenzia. → Proposta 4.
  - non ha un telefono da usare per il lavoro: la seconda passkey obbligatoria la blocca. → Proposta 4.
- **Cosa si può togliere o anticipare:** nelle fondamenta nessuna pagina per chi mantiene; l'invito nasce da un comando. → Proposta 4.

## Scheda 3. L'operatore entra con la passkey

- **Passi oggi:** non disegnati. Sessione di 1 ora senza uso e al massimo 12 ore.
- **Cosa deve sapere:** l'indirizzo della sua pagina; che dopo un'ora senza uso si rientra.
- **Dove può sbagliare:**
  - scrive l'email di lavoro nella pagina dei clienti: il codice non parte, senza dirlo (regola del 31/10/2026). Regge, con una riga nella sua pagina. → Proposta 4.
  - torna dalla pausa con la sessione finita e perde il punto dove era. → Scelta dell'agente B.
- **Cosa si può togliere o anticipare:** il campo dei clienti può già portare `autocomplete="username webauthn"`, così le passkey facoltative dei clienti (da disegnare con l'indirizzo definitivo) si useranno dal campo stesso, senza un pulsante in più. Solo una nota per quel momento.

## Scheda 4. L'operatore ferma l'accesso e lo riapre

- **Passi oggi (approvati il 3/11/2026, corretti il 26/11/2026):** pagina della persona → carta «Accesso» → «Ferma l'accesso» → foglio con cosa cambia, motivo da un elenco, anteprima dell'avviso → avviso ambra «Accesso fermato» con data, ora, chi e motivo → «Riapri l'accesso», pulsante principale, un tocco → «Accesso riaperto».
- **Cosa deve sapere:** che il blocco ferma anche le passkey; che alla riapertura le passkey del cliente si cancellano; che la persona riceve un avviso.
- **Dove può sbagliare:**
  - **riapre dopo un telefono rubato senza aver cambiato il numero:** il codice torna a quel telefono. → Proposta 2.
  - riapre senza sapere che le passkey del cliente si cancellano (la riapertura è un tocco solo, senza foglio). → Proposta 2.
  - il blocco automatico dopo 10 codici sbagliati non ha uno stato disegnato nella carta «Accesso». → Proposta 2.
  - **il cambio di email o cellulare al banco** non ha una schermata e non è in nessun pezzo del piano, ma serve per riaprire bene e lo chiede la voce 2 dei vincoli del percorso 3 (recapito precedente conservato). → Proposta 3.
- **La persona ferma che prova a entrare:** nessuna schermata. → Proposta 1, messaggio 8.

## Scheda 5. I messaggi dei limiti

- **Regole (ARCHITECTURE.md, «Accesso»):** 3 errori per codice; 5 errori di fila su tutti i codici, pausa di 15 minuti; 10 di fila, entrata con il codice ferma e avviso; codici al massimo 3 ogni 15 minuti e 10 al giorno; dopo 20 SMS d'accesso al giorno per tutta la piattaforma, codici solo via email; stessa risposta per indirizzi sconosciuti.
- **Testi oggi:** solo «Il codice non corrisponde… Ti restano 4 tentativi.».
- **Dove può sbagliare:** ogni limite senza testo diventa un pulsante che non fa niente; un testo diverso per gli indirizzi sconosciuti direbbe chi è iscritto. → Proposta 1 e scelta dell'agente E.

## Proposte (una alla volta, come «prima e dopo»)

1. **Messaggi dei limiti** (schede 1, 4, 5): il conto onesto dei tentativi e i testi mancanti.
2. **«Riapri» con un foglio** e lo stato del blocco automatico (scheda 4).
3. **Cambio di email e cellulare al banco nel pezzo 1.4** (scheda 4; cambia il piano).
4. **Primo accesso e pagina dell'operatore** (schede 2 e 3).

## Scelte dell'agente (reversibili, nessun cambio di design)

- **A.** Tornando dalla posta entro 10 minuti si ritrova il passo del codice con l'indirizzo scritto.
- **B.** Dopo la fine della sessione l'operatore rientra e torna alla pagina dove era (i dati di un modulo non salvato non si conservano).
- **C.** Email senza differenze di maiuscole; numeri con o senza +39, spazi o trattini.
- **D.** L'invito si consuma solo quando la passkey è creata.
- **E.** I limiti si contano anche sull'indirizzo scritto, così un indirizzo sconosciuto vede gli stessi messaggi.

## Risposta (Answer)

Chiusa il 9/12/2026: quattro proposte decise dall'utente, una alla volta, tutte sull'opzione consigliata (commenti qui sotto), e tre storie di prova approvate, scritte in [docs/storie-di-prova.md](../../docs/storie-di-prova.md). Le scelte dell'agente A–E restano valide finché l'utente non le cambia; entrano nelle prove del pezzo 1.4.

## Commenti (Comments)

- 9/12/2026, agente: schede scritte; proposte da portare all'utente una alla volta.
- 9/12/2026, **proposta 1, messaggi dei limiti: A, tutte le nove frasi** (scelta dell'utente, sulla raccomandazione). *Scartate:* B, nessun numero di tentativi; C, solo scaduto, pausa e accesso fermo con una frase unica per gli altri. Registrato in DESIGN.md, «Testi dell'interfaccia (percorso 1)», «Codice sbagliato».
- 9/12/2026, ordine cambiato dall'agente: la proposta 3 (cambio di recapito) passa prima della 2 («Riapri»), che ne dipende.
- 9/12/2026, **proposta 3, cambio di email e cellulare al banco: A, nel pezzo 1.4** (scelta dell'utente, sulla raccomandazione). *Scartati:* B, nel pezzo 2; C, nel pezzo 4. Registrato in DESIGN.md, «Richieste del collaboratore di ƎE (percorso 1)», «Schermate», e nella riga 1.4 di docs/PIANO.md.
- 9/12/2026, **proposta 2, «Riapri l'accesso»: B, foglio con la scelta obbligata nel caso del telefono o dell'email rubati** («Cambia il numero» o «L'ha ritrovato: riapri») e stato del blocco automatico (scelta dell'utente, sulla raccomandazione). *Scartati:* A, foglio con il solo avviso ambra; C, il tocco solo. Registrato in DESIGN.md, «Richieste del collaboratore di ƎE (percorso 1)», «Schermate».
- 9/12/2026, **proposta 4, primo accesso e pagina dell'operatore: A**, pagina a un indirizzo suo, invito come codice di 8 caratteri da dettare, seconda passkey proposta subito e rimandabile con la fascia in «Oggi», invito creato da un comando (scelta dell'utente, sulla raccomandazione). *Scartati:* B, seconda passkey obbligatoria; C, invito come codice QR solo di persona. Registrato in DESIGN.md, «Accesso, tessera e situazioni comuni (percorso 1)», e in ARCHITECTURE.md, «Accesso», «Account di lavoro».
- 9/12/2026, **storie di prova approvate** dall'utente: «Luca entra con il codice, e qualcuno prova a indovinarlo», «Sara entra la prima volta e poi ogni giorno», «Il telefono rubato di Marta»; posto proposto dall'agente, un file solo per tutti i pezzi: [docs/storie-di-prova.md](../../docs/storie-di-prova.md).
