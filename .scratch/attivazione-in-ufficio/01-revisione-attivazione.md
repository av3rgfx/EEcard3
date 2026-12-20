# Pezzo 2, «Attivazione in ufficio»: revisione dell'esperienza e storie di prova

Type: revisione (scheda di revisione e «prima e dopo»)
Status: resolved
Piano: [docs/PIANO.md](../../docs/PIANO.md), riga del pezzo 2 e «Regole di ogni pezzo», punto 2; regola della revisione in [DESIGN.md](../../DESIGN.md), «Pacchetto per il controllo B (percorso 1)», «Revisione dell'esperienza durante la costruzione»

Aperta il 19/12/2026. Parere esperto dell'agente, non un'evidenza con persone. Fonti lette: DESIGN.md «Punti fermi», «Direzione» (operatore), «Spazio dell'operatore (percorso 1)» («Lavoro in coda», «Al banco», «Attivazione», «Oggi»), «Richieste del collaboratore di ƎE» («Ricerca dell'operatore», «Ferma l'accesso», «Schermate»); PRODUCT.md §10.1, §10.2, §10.6 («Più proprietari»), §10.7; ARCHITECTURE.md «Dati e permessi», «Documenti, foto e ricevute»; la prima revisione della tappa 1 (27/10/2026, ticket [Pagina del pacchetto: telaio, operatore e ricevute](../design-percorso-1/issues/22-pacchetto-operatore-ricevute.md)); ciò che le fondamenta lasciano al pezzo 2 (STATUS.md, punti di ripresa del 10/12, 13/12 e 19/12); le pagine provvisorie oggi nello spazio di lavoro. Solo dati inventati; nessun codice dell'app.

Persone inventate (ambiente di prova): Sara Bianchi (operatrice di ƎE), Marta Ferri (proprietaria di Via dei Tigli 14, interno 3, Bologna) e Paolo Gentile (coproprietario), Luca Benassi (inquilino) e Anna Galli (coinquilina), Marco Rinaldi (ex inquilino, fino al 31/12/2023), Giorgio Valli (proprietario di Via San Vitale 31). Per la casa nuova: Via del Pratello 12, interno 2, l'altra casa di Marta nella storia del pacchetto, con l'inquilina Chiara Monti. Ora di esempio: lunedì 11 gennaio 2027, 9:10.

**Cosa costruisce il pezzo 2** (riga del piano e decisioni del 28/11/2026): la tappa 1 (la scheda della casa con persone, rapporti e dati della locazione, PRODUCT.md §10.2.1), più proprietari nella stessa casa, la ricerca dell'operatore con «Aperti di recente», la coda vuota e «Oggi», il pulsante «Ferma l'accesso» nella pagina della persona vera. Prende il posto delle pagine provvisorie della 1.4d («Trova una persona» e la pagina della persona ridotta) e porta il telaio dello spazio di lavoro (barra laterale, schede Coda, Case, Persone e Oggi, ricerca in cima a ogni pagina).

## Scheda 1. Sara trova una persona o una casa

- **Passi oggi (design approvato il 3/11/2026):** la barra «Trova cliente o casa» in cima a ogni pagina (al computer anche con «/») → toccandola, «Aperti di recente» (le ultime 8 persone o case aperte con il suo account, «Svuota», la riga «Scrivi un nome, un indirizzo o il codice della tessera») → mentre scrive, i risultati in «Persone» e «Case», con la parte trovata evidenziata → tocca e apre la pagina.
- **Oggi nell'app (provvisoria, 1.4d):** un campo in «Oggi»; trova solo persone, per inizio di nome e cognome, email o cellulare scritti per intero; ogni riga dice il nome e i recapiti; niente case, niente indirizzi.
- **Cosa deve sapere:** cosa si può scrivere; che i «recenti» sono i suoi e non il testo che ha scritto.
- **Dove può sbagliare:**
  - **omonimi:** tre «Marco Rinaldi» sono tre righe uguali, nella ricerca, nel titolo della pagina della persona e in «Fermi da soli» (dati limite del 13/12/2026). Sara può aprire, e fermare o riaprire, l'accesso della persona sbagliata. Il design approvato non dice cosa mostra una riga. → Proposta 1.
  - **ruolo e genere:** «proprietaria» o «inquilino» usano la forma che la persona sceglie in agenzia (DESIGN.md, «Testi dell'interfaccia»), ma una persona inserita in ufficio non l'ha ancora scelta. → Proposta 1 (verbi senza genere).
  - **la persona dice l'indirizzo, non il nome giusto** (Marco Rinaldi non ricorda con quale email era iscritto; chi chiama dice «abito in via dei Tigli»): oggi l'indirizzo non si cerca. Il design dice che si cerca, ma non cosa compare. → Proposta 2.
  - **scrive l'indirizzo a modo suo** («tigli 14», «Via dei Tigli 14 int 3», «via tigli»): → scelta dell'agente A.
  - **il codice della tessera** non esiste prima del pezzo 4: la riga d'aiuto non deve prometterlo. → Scelta dell'agente A.
  - **computer del banco condiviso:** i «recenti» sono le schede aperte, non il testo (già deciso). → Scelta dell'agente B.
- **Cosa si può togliere o anticipare:** niente da togliere; email e cellulare per intero, già costruiti, restano (al telefono il numero di chi chiama è spesso l'unica cosa sicura).

## Scheda 2. Sara inserisce una casa nuova con le sue persone

- **Passi oggi:** il design approvato disegna la scheda della casa **mentre si riempie** («Per attivarla mancano 2 cose», «Documenti della casa · 6 di 10 pronti», persone e rapporti con lo stato, la «Locazione» in quattro gruppi con i mancanti «da inserire», «Modifica»; nessuna procedura a passi). **Non è disegnato come nasce:** dove si preme per una casa nuova, cosa si chiede per primo, come si aggiunge una persona.
- **Cosa deve sapere:** l'indirizzo completo (via, civico, interno, comune); tutti i proprietari e gli inquilini del contratto (D6); i dati della locazione che ha in mano, sapendo che il resto si completa dopo; che la casa diventa attiva solo con incarico e adesione della proprietaria (pezzo 3).
- **Dove può sbagliare:**
  - **una persona doppia:** Marta è già cliente per Via dei Tigli 14; se Sara la crea di nuovo per Via del Pratello 12, Marta avrà due schede, due accessi, due tessere e due adesioni. Lo stesso con gli omonimi. → Proposta 3.
  - **una casa doppia:** una collega ha già inserito Via del Pratello 12. → Proposta 3.
  - **dati mezzi giusti visibili ai clienti:** Sara inserisce il canone dal contratto in ufficio, ma l'incarico non è firmato e i dati non sono ancora controllati con la proprietaria. Oggi il permesso nasce solo dalle date del rapporto (ARCHITECTURE.md, «Dati e permessi»): Marta, che è già in Connetto, vedrebbe subito la casa mezza vuota. §10.7 non dice cosa vede chi ha una casa non ancora attiva. → Proposta 4.
  - **i documenti:** «Carica» con l'anteprima, «Non serve» con il motivo e l'elenco «6 di 10 pronti» chiedono il primo caricamento di file (scanner, HEIC, più pagine in un PDF, regole dei file, controllo di sicurezza sui file), che il piano mette nei pezzi 7 (contabile) e 12 (documenti). → Proposta 5.
  - **recapiti scritti in ufficio:** email e cellulare servono per entrare e sono verificati al banco (D7, «Accesso»): scritti in ufficio senza verifica sarebbero un'identità non controllata. → Scelta dell'agente D.
  - **importi e date:** «850», «850,00» o «1.180,5»; un inquilino con l'ingresso prima della decorrenza; due locazioni che si sovrappongono (oggi lo rispettano i dati inventati, non il database). → Scelte dell'agente F e G.
  - **più proprietari:** Paolo e Marta hanno ciascuno il suo regime fiscale (decide l'ISTAT dopo). La persona indicata nell'incarico si sceglie con l'incarico, nel pezzo 3. Regge.
- **Cosa si può togliere o anticipare:** «Apri «Al banco»» porta alla pagina della persona finché «Al banco» non arriva (pezzo 3); il disegno della facciata arriva con le foto (pezzo 12): fino ad allora il disegno generico della casa (scelte I e J). Solo la locazione in corso, nessun inquilino passato (scelta L).

## Scheda 3. Sara apre la pagina di una persona e ne ferma l'accesso

- **Passi oggi (design approvato):** «Al banco», la pagina della persona trovata con la ricerca: tessera, azione più probabile, «Da chiudere con …», ultimi pagamenti, «Apri la casa»; la carta «Accesso» con stato, ultimo accesso, recapiti con il lucchetto e «Cambia», «Ferma l'accesso» o «Riapri l'accesso» con i loro fogli; «Modifica» per nome, cognome, forma per ruolo e saluti, indirizzo; «Modifiche» con chi e quando.
- **Oggi nell'app (1.4d):** il titolo con il nome, la carta «Accesso» e «Modifiche». Nel pezzo 2 entrano le case della persona con il ruolo, «Apri la casa», «Modifica» e l'ultimo accesso; tessera, «Da chiudere» e pagamenti con i loro pezzi (3, 4, 5).
- **Cosa deve sapere:** di chi è la pagina, con certezza, prima di fermare o riaprire; cosa vede la persona in Connetto, quando la aiuta al telefono.
- **Dove può sbagliare:**
  - **ferma il Marco Rinaldi sbagliato:** il titolo e il foglio «Fermare l'accesso di Marco Rinaldi?» non dicono quale. → Proposta 1.
  - **Luca chiama: «non vedo la ricevuta»:** Sara non sa cosa vede Luca. Nella prova piccola delle fondamenta (13/12/2026) «cosa vede Luca» era un obiettivo di Sara che l'app non offriva. → Proposta 6.
  - **torna sulla pagina durante un cambio di numero** e non sa che un codice è già partito; nel cambio non vede il numero vecchio accanto al nuovo. → Proposta 7 (suggerimenti dei clienti simulati).
  - **la forma per ruolo e saluti** manca finché la persona non la dice: i testi restano senza genere («Connetto si è chiuso su tutti i dispositivi di Marta»). → Scelta dell'agente E.
- **Cosa si può togliere o anticipare:** il velo dietro i fogli è nero al 45%, fuori dai token (1.4d): diventa un token (scelta K).

## Scheda 4. La coda e «Oggi» nel pezzo 2

- **Passi oggi (design approvato):** in cima la ricerca e tre numeri (voci in coda, incassi di oggi, registrato oggi); la coda nell'ordine fisso, in cui le attivazioni da completare sono il sesto gruppo; con la coda vuota «Niente in coda», il registrato di oggi, «Questa settimana» con consegne e scadenze e, solo se ce ne sono, le chiamate senza esito. «Oggi»: chiamate avviate da Connetto, messaggi partiti e non arrivati; dalle fondamenta la fascia della seconda passkey e «Fermi da soli».
- **Cosa deve sapere:** che cosa aspetta lei e che cosa aspetta la persona (un'attivazione resta in coda finché la proprietaria non passa in agenzia).
- **Dove può sbagliare:**
  - **numeri che non esistono ancora:** «incassi di oggi» a 0,00 € prima del pezzo 5 sembrerebbe una giornata senza incassi. → Scelta dell'agente H.
  - **una voce d'attivazione che non può chiudere da sé:** la voce dice cosa manca e con chi («Marta Ferri · mancano incarico e adesione»), come nel design. Regge.
  - **i suggerimenti della prova piccola** su «Esci» e sul campo del codice toccano le pagine dei clienti, non la coda. → Proposta 7.
- **Cosa si può togliere o anticipare:** chiamate e messaggi arrivano con i pezzi che li creano (scelta H).

## Proposte (una alla volta, come «prima e dopo»)

1. **Chi è e dove:** casa e ruolo accanto al nome nella ricerca, nel titolo della pagina della persona, nei fogli e in «Fermi da soli», con verbi senza genere (schede 1 e 3).
2. **Ricerca per indirizzo:** cosa compare quando Sara scrive un indirizzo (scheda 1).
3. **Casa nuova e persone senza doppioni:** dove nasce una casa e come si aggiunge una persona (scheda 2).
4. **Prima dell'attivazione la casa la vede solo ƎE** (scheda 2; tocca PRODUCT.md §10.7).
5. **Documenti della casa nel pezzo 12** (scheda 2; cambia il piano).
6. **«Cosa vede Luca» per l'operatrice** (scheda 3).
7. **Suggerimenti dei clienti simulati** (schede 3 e 4).

## Scelte dell'agente (reversibili, nessun cambio di design)

- **A. Come si cerca.** Senza differenze di maiuscole e di accenti; ogni parola scritta è l'inizio di una parola del nome o dell'indirizzo, in qualsiasi ordine («tigli 14», «rinaldi marco»); «via», «viale», «piazza», «int.» facoltativi; email e cellulare per intero, come oggi. Il codice della tessera dal pezzo 4: fino ad allora la riga dice «Scrivi un nome, un indirizzo, un'email o un cellulare».
- **B. «Aperti di recente» sul server**, per account di lavoro: seguono Sara su un altro computer, non restano su quello del banco; mai il testo scritto; «Svuota» li cancella davvero.
- **C. Il tasto «/»** apre la ricerca solo quando il fuoco non è in un campo.
- **D. Recapiti solo al banco.** In ufficio una persona nuova ha nome e cognome; email e cellulare si scrivono e si verificano al banco, con la creazione dell'account (pezzo 3).
- **E. Forma per ruolo e saluti** in «Modifica», quando la persona la dice, anche al telefono; finché manca, i testi restano senza genere.
- **F. Importi e date scritti come capita:** «850», «850,00», «1.180,5» danno i centesimi esatti; le date anche dal calendario.
- **G. Date controllate dal database:** locazioni della stessa casa che non si sovrappongono, inquilini dentro le date della locazione, con una frase chiara nel modulo.
- **H. Numeri, coda e «Oggi» che crescono con i pezzi:** dal pezzo 2 «voci in coda» e «registrato oggi»; «incassi di oggi» compare con il pezzo 5; «Questa settimana», chiamate e messaggi con i pezzi che li creano. «Oggi» tiene la fascia della passkey e «Fermi da soli».
- **I. Disegno generico della casa** nella miniatura e nel riquadro, finché non c'è quello della facciata (pezzo 12).
- **J. «Apri «Al banco»»** porta alla pagina della persona, che diventa «Al banco» con il pezzo 3.
- **K. Il velo dietro i fogli** diventa un token in «Componenti e token», con lo stesso valore.
- **L. Solo la locazione in corso** si inserisce all'attivazione; nessun inquilino passato.

## Divisione proposta del pezzo (dell'agente, da confermare con il resoconto)

Tre sessioni di costruzione, poi la fine del pezzo: **2a** telaio dello spazio di lavoro, ricerca con «Aperti di recente» e pagina della persona (proposte 1, 2, 6); **2b** casa nuova, persone, più proprietari e locazione (proposte 3, 4); **2c** coda, «Oggi» e suggerimenti (proposta 7); **2d** controlli di fine pezzo e resoconto.

## Risposta (Answer)

Chiusa il 19/12/2026: sette proposte decise dall'utente, una alla volta, tutte sull'opzione consigliata (commenti qui sotto), e due storie di prova approvate, scritte in [docs/storie-di-prova.md](../../docs/storie-di-prova.md). Registrate in DESIGN.md («Attivazione», «Al banco», «Accesso»; «Richieste del collaboratore di ƎE», «Schermate»), PRODUCT.md §10.7 e §12 (proposta 4) e docs/PIANO.md, righe dei pezzi 2 e 12 (proposta 5). Le scelte dell'agente A–L restano valide finché l'utente non le cambia; entrano nelle prove del pezzo 2. La divisione in sessioni sopra è una proposta dell'agente, scritta anche in STATUS.md.

## Commenti (Comments)

- 19/12/2026, agente: schede scritte; proposte da portare all'utente una alla volta.
- 19/12/2026, **proposta 1, chi è e dove: A, casa e rapporto con verbi senza genere** sotto il nome, nella ricerca, sotto il titolo della pagina della persona, nei fogli «Fermare l'accesso» e «Riaprire l'accesso» e in «Fermi da soli» («in affitto fino al 31/12/2023 · Via dei Tigli 14, int. 3, Bologna», «possiede … e altre 2», «nessuna casa ancora») (scelta dell'utente, sulla raccomandazione). *Scartate:* B, il ruolo con le parole «proprietaria», «inquilino» (serve la forma scelta in agenzia, che manca per chi è inserito in ufficio); C, solo la casa (non distingue proprietaria e inquilino della stessa casa).
- 19/12/2026, **proposta 2, ricerca per indirizzo: A**, in «Case» la casa con chi la possiede e chi ci abita sotto l'indirizzo, e in «Persone» anche le persone di quella casa con la riga della proposta 1, prima quelle di oggi e in fondo quelle di prima; oltre 10 righe «Scrivi anche l'interno per trovare meno case» (scelta dell'utente, sulla raccomandazione). *Scartate:* B, solo le case con i nomi in piccolo (due tocchi per arrivare alla persona); C, solo le case con l'indirizzo (due tocchi, nessun legame visibile).
- 19/12/2026, **proposta 3, casa nuova e persone senza doppioni: A**, «Nuova casa» nella scheda «Case» e in fondo alla ricerca senza risultati; primo passo solo l'indirizzo, con «… è già in Connetto. Aprila» se c'è; poi la scheda vuota con «Per attivarla mancano 2 cose»; «Aggiungi un proprietario» o «un inquilino» cerca prima fra le persone dell'agenzia («Scegli»), sotto «Non c'è? Aggiungi una persona nuova» con nome e cognome; con nome e cognome uguali a una persona che c'è già «In Connetto c'è già … È la stessa persona?», «Sì, usa questa» e «No, è un'altra persona» (scelta dell'utente, sulla raccomandazione). *Scartate:* B, persona nuova subito con l'avviso solo per nomi identici (un nome scritto male passa); C, nessun controllo e unione a mano dopo (intanto due accessi).
- 19/12/2026, **proposta 4, prima dell'attivazione la casa la vede solo ƎE: A** (scelta dell'utente, sulla raccomandazione). I clienti la vedono dal giorno dell'attivazione (pezzo 3), secondo la tabella di §10.7; nella scheda dell'operatore la riga «I clienti la vedono dall'attivazione.» Nuova riga della tabella del guardiano: proprietario di una casa non ancora attiva, niente. *Scartate:* B, i proprietari subito con il riquadro «ƎE sta preparando questa casa» (una schermata in più da disegnare); C, tutti subito (dati a metà e un canone non confermato davanti all'inquilina). Da registrare in PRODUCT.md §10.7 e §12.
- 19/12/2026, **proposta 5, documenti della casa: A, tutti nel pezzo 12** (scelta dell'utente, sulla raccomandazione): elenco, «Carica» con l'anteprima e «Non serve» con il motivo arrivano insieme nel pezzo 12, che riusa il caricamento della contabile del pezzo 7. Nel pezzo 2 la scheda ha indirizzo, persone e rapporti, locazione e «Per attivarla mancano 2 cose»; nella coda «Attivazioni da completare», che prende i documenti mancanti dal pezzo 12; nel pezzo 3 la firma dell'incarico si registra al banco e la copia firmata si carica dal pezzo 12. *Scartate:* B, l'elenco con «Non serve» nel pezzo 2 e «Carica» nel 12 (un elenco a metà per mesi); C, tutto nel pezzo 2 (una o due sessioni in più, primo caricamento di file qui). Da registrare nelle righe dei pezzi 2 e 12 di docs/PIANO.md.
- 19/12/2026, **proposta 6, «Cosa vede Luca» per l'operatrice: A**, nella pagina della persona la carta «Cosa vede Luca in Connetto», in parole, una riga per casa con il rapporto, «Vede: …» e «Non vede: …», presa dalla stessa tabella del guardiano; per l'ex inquilino la sola lettura con la data di fine, per una casa non attiva «la vedrà dall'attivazione» (scelta dell'utente, sulla raccomandazione). *Scartate:* B, «Guarda come Luca» con le sue pagine in sola lettura (un secondo modo di aprire le pagine dei clienti, da proteggere e registrare; da riconsiderare con le pagine vere se lo chiede il collaboratore di ƎE); C, niente per ora.
- 19/12/2026, **proposta 7, suggerimenti dei clienti simulati: A, tutti e cinque nel pezzo 2** (scelta dell'utente, sulla raccomandazione): dopo «Esci» del cliente «Connetto si è chiuso su questo dispositivo. Per rientrare serve un codice.»; dopo «Chiedi il codice» il fuoco nel campo del codice; nel cambio al banco «Prima: 347 •••• 101 → nuovo: 347 555 0182»; nella pagina della persona, con un codice del cambio in attesa, «Un codice per il numero nuovo è partito alle 18:15 e vale fino alle 18:25. Continua il cambio»; per un cliente un indirizzo `/lavoro/…` che non c'è dà la «Pagina non trovata» dei clienti. *Scartate:* B, solo quelli dello spazio di lavoro; C, nessuno.
- 19/12/2026, **storie di prova approvate** dall'utente così come proposte: «Sara inserisce in ufficio l'altra casa di Marta» e «Chi chiama è il Marco Rinaldi giusto?», in [docs/storie-di-prova.md](../../docs/storie-di-prova.md).
- 19/12/2026, agente, **sessione 2a costruita**: telaio, ricerca con «Aperti di recente» e pagina della persona (proposte 1, 2, 6; scelte A, B, C, E, K), con la storia 2 nel browser. Esiti in ARCHITECTURE.md, «Esiti della sessione 2a», verifiche in STATUS.md. Restano alla 2b il vincolo «rapporti solo con case della stessa agenzia» nel database, le case come collegamenti nella ricerca e la pagina della persona senza account.
- 20/12/2026, agente, **sessione 2b costruita**: casa nuova, persone senza doppioni, più proprietari e locazione in corso (proposte 3 e 4; scelte D, F, G, I, J, L), con la storia 1 nel browser. Esiti in ARCHITECTURE.md, «Esiti della sessione 2b» (anche come si segna «attiva» una casa prima del pezzo 3), testi in DESIGN.md, verifiche in STATUS.md. Restano alla 2c i numeri della coda, «Oggi» e i suggerimenti dei clienti simulati; da decidere con l'utente il tetto di velocità della coda (5 richieste invece di 4).
- 20/12/2026, **tetto di velocità della coda: 5 richieste** (scelta dell'utente, sulla raccomandazione), con il riferimento di 10 ms invariato. *Scartata:* tenere 4 unendo l'elenco delle attivazioni alle richieste dell'accesso (più complicato, tocca l'accesso, nessuna differenza per chi usa la pagina). Registrata in ARCHITECTURE.md, «Esiti della sessione 2b».
- 20/12/2026, **PRODUCT.md conta come codice nei controlli di GitHub** (scelta dell'utente, sulla raccomandazione): con #126 la tabella di §10.7 era cambiata senza che la prova che la confronta con il guardiano girasse. *Scartato:* lasciare com'era. Registrata in ARCHITECTURE.md, «Codice nello stesso repository».
- 20/12/2026, **una casa già attiva, per ora, non si cambia dalla scheda** (scelta dell'agente dopo la revisione del codice, confermata dall'utente sulla raccomandazione). *Scartato:* permettere i cambi subito, senza versioni né firma. Registrata in PRODUCT.md §12.
- 20/12/2026, **«registrato oggi» conta tutto ciò che l'agenzia ha scritto oggi nel quaderno** (scelta dell'utente, sulla raccomandazione): anche scheda della casa creata, persone aggiunte e locazione salvata, che dalla 2c entrano nel quaderno. *Scartate:* solo i fatti che il quaderno teneva già (accesso, recapiti, nomi); nessun numero fino al pezzo 5. Registrata in DESIGN.md, «Lavoro in coda», e ARCHITECTURE.md, «Esiti della sessione 2c».
- 20/12/2026, agente, **sessione 2c costruita**: numeri della coda e «Attivazioni da completare» al loro posto, «Oggi» senza la riga provvisoria, i cinque suggerimenti dei clienti simulati (scelta H, proposta 7), con il passo 7 della storia 1 nel browser. Esiti in ARCHITECTURE.md, «Esiti della sessione 2c», testi in DESIGN.md, verifiche in STATUS.md. Resta alla 2d la fine del pezzo: controlli, storie con le schermate, resoconto.
