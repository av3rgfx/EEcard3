# Cosa chiede il percorso 3 alle fondamenta

Type: grilling
Status: claimed
Blocked by: —
Scadenza: **prima della sessione 1.3 delle fondamenta** ([docs/PIANO.md](../../../docs/PIANO.md), riga 1.3 e «Il percorso 3 e il ponte verso il pilota»)
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Quali strade le fondamenta (sessioni da 1.3 a 1.6) **non devono chiudere** perché il percorso 3 si possa costruire dopo senza rifare un pezzo finito? Serve solo l'elenco, una riga per strada con il pezzo che la tocca, senza costruire niente e senza decidere la specifica del percorso 3. L'utente conferma l'elenco e il posto dove si scrive.

Fonti: [PRODUCT.md](../../../PRODUCT.md) §5.3, §10.7 (riga «Spazio delle bollette»), §10.8 (D26) e §12 (18/10, 19/10, 20/10 e le due righe del 30/11/2026); [ARCHITECTURE.md](../../../ARCHITECTURE.md), «Dati e permessi» («Posto per dopo»), «Servizi esterni: email, SMS e ISTAT» («Per dopo, senza attivarlo») e «Documenti, foto e ricevute»; la voce «Separazione dello spazio delle bollette» fra i punti non ancora specificati della mappa [Architettura del percorso 1](../../architettura-percorso-1/map.md).

### Dove scriverlo (proposta dell'agente, da confermare)

Una sezione nuova di **ARCHITECTURE.md**, «Cosa chiede il percorso 3 alle fondamenta», con la data della conferma: sono vincoli sulle scelte tecniche, e chi costruisce le fondamenta legge già ARCHITECTURE.md. Nella riga 1.3 di docs/PIANO.md resta solo il link; la riga «Posto per dopo» di «Dati e permessi» rimanda alla sezione nuova invece di ripeterla. *Alternativa:* la sezione «Il percorso 3 e il ponte verso il pilota» di docs/PIANO.md. È più vicina al piano, ma mette vincoli tecnici fuori da ARCHITECTURE.md.

### Elenco di partenza (proposta dell'agente, da discutere voce per voce)

Una voce è una **strada da non chiudere**, non qualcosa da costruire ora.

1. **Guardiano senza scorciatoia per l'operatore** (1.5). «L'operatore vede tutto tranne lo spazio delle bollette» si scrive come regola con l'eccezione, non come un permesso «vede tutto» che il percorso 3 dovrebbe poi bucare.
2. **Nessun modo di entrare come cliente** (1.4, 1.5). Nessuna funzione «entra come» per l'operatore o per chi mantiene la piattaforma. Da decidere nel ticket [Lo spazio protetto e la fine dei rapporti](06-specifica-spazio-protetto.md): se l'operatore cambia email o cellulare di un inquilino, il vecchio recapito riceve un avviso? Le fondamenta non devono rendere impossibile questo avviso.
3. **Quaderno dei fatti letto attraverso il guardiano** (1.5). Un fatto dello spazio delle bollette, per esempio «bolletta arrivata», non deve finire in una vista del quaderno aperta all'operatore.
4. **Spazio delle bollette nella persona** (1.3). Sta nella persona, non nella casa né nella locazione: resta all'inquilino che cambia casa gestita da ƎE (§10.8, D26). Già previsto in ARCHITECTURE.md; qui si conferma che i dati di prova della 1.3 lo lasciano possibile.
5. **File che si cancellano davvero** (1.3, pezzo 12). Le bollette si possono cancellare (D26) e forse escludere dalla copia mensile, come le foto. Il modo di conservare i file non deve presumere che ogni file sia una versione conservata per sempre.
6. **Separazione più forte possibile in futuro** (1.3, 1.5). Nessuna ricerca dentro il contenuto di tutti i file e nessuna anteprima generata fuori dal guardiano, così che una cifratura dello spazio resti possibile.
7. **Esportazioni e copie per ƎE senza lo spazio delle bollette** (1.5, 1.6). Ogni esportazione passa dal guardiano.
8. **Registro del server senza contenuti** (1.3, 1.6). Nei registri e nelle pagine d'errore mai il contenuto di un file o di un'email, solo il fatto. Vale già per il quaderno.
9. **Indirizzo che riceve le bollette** (1.6). Il sottodominio per ricevere resta libero e separato da quello d'invio: le righe del dominio scritte per SES non occupano la sua posta in arrivo. L'identificativo della persona non obbliga a indirizzi ricavati dal nome o in sequenza.
10. **Lavoro notturno estendibile** (1.3, pezzo 4). Lo stesso lavoro notturno dovrà mandare i promemoria delle scadenze e cancellare i file a fine periodo.
11. **Messaggi di più tipi** (pezzo 13). I messaggi ricevuti dalla persona ammettono tipi nuovi (promemoria di una bolletta), con conteggi separati dai 20 SMS d'accesso al giorno.
12. **Firma dell'inquilino** (pezzo 11). Il documento da firmare e la sua verifica, fatti per l'aggiornamento ISTAT, restano usabili per un documento dell'inquilino (voltura o subentro).
13. **Tabella di §10.7 in un posto solo** (1.5). Aggiungere una riga o un'eccezione, per esempio «dati catastali per la voltura» (oggi l'inquilino non vede la visura), è un cambio in un punto.
14. **Memoria del server** (pezzo 0, 1.6). Leggere un QR o un codice da un PDF o da una foto senza servizi esterni consuma memoria. Il pezzo 0 non la misura; qui si registra solo che il tetto di 256/512 MB va rivisto con il percorso 3.

Fuori da questo ticket: come funziona ciascuna voce. Lo decidono la specifica e l'architettura del percorso 3.

## Commenti (Comments)

- **30/11/2026, domanda 1: dove si scrive.** L'utente conferma l'opzione A, consigliata: una sezione nuova di ARCHITECTURE.md, «Cosa chiede il percorso 3 alle fondamenta». La riga 1.3 di docs/PIANO.md avrà solo il link e la riga «Posto per dopo» di «Dati e permessi» rimanderà alla sezione. *Scartata:* docs/PIANO.md, perché porterebbe vincoli tecnici fuori da ARCHITECTURE.md.
- **30/11/2026, domanda 2: voci 1, 3 e 7.** Dopo un esempio (pulsante «Scarica tutti i dati della casa» costruito nella 1.6), l'utente conferma l'opzione C, consigliata: una voce sola, «nessuna vista, quaderno o esportazione aperta all'operatore include lo spazio delle bollette; il permesso dell'operatore è una regola con un'eccezione» (1.5, 1.6). *Scartate:* A, tre voci separate con lo stesso effetto ma più lunghe; B, solo la voce 1, perché quaderno ed esportazioni potrebbero essere costruiti fuori dal guardiano e andrebbero rifatti.
- **30/11/2026, domanda 3: voce 2.** Dopo un esempio (operatore disonesto che mette il proprio cellulare sulla scheda dell'inquilina), l'utente conferma l'opzione A, consigliata: nessuna funzione «entra come» per l'operatore o per chi mantiene la piattaforma; il cambio di email o cellulare è un fatto registrato che conserva il recapito precedente, così che l'avviso al vecchio recapito resti possibile (1.4, 1.5). Se avvisare si decide nel ticket «Lo spazio protetto e la fine dei rapporti». *Scartate:* B, solo «niente entra come», perché un recapito sovrascritto senza traccia costringerebbe a riaprire l'accesso; C, togliere la voce, perché la decisione del 20/10/2026 chiede che la piattaforma impedisca al personale di vedere le bollette.
- **30/11/2026, domanda 4: voci 4 e 13.** L'utente conferma l'opzione A, consigliata: si tolgono dall'elenco perché già decise in «Dati e permessi» (spazio delle bollette nella persona; tabella di §10.7 scritta una volta); nella sezione nuova basta una frase con il rimando. *Scartata:* B, tenerle come voci, perché ripeterebbe due fatti già scritti.
- **30/11/2026, domanda 5: voce 5.** L'utente conferma l'opzione A, consigliata: nel pezzo 12 «si conserva per sempre o si può cancellare» ed «entra o no nella copia mensile» sono proprietà del tipo di file, non un caso speciale delle foto della facciata (1.3, pezzo 12). *Scartata:* B, togliere la voce perché le foto aprono già la strada, con il rischio di un archivio «foto cancellabili, tutto il resto per sempre».
- **30/11/2026, domanda 6: voce 6.** Dopo un esempio (un tasto «Cerca nei documenti» che legge il testo di tutti i PDF), l'utente conferma l'opzione A, consigliata: nelle fondamenta la ricerca riguarda solo i dati scritti, non il contenuto dei file, e ogni anteprima nasce e si apre attraverso il guardiano, così che una chiave sullo spazio delle bollette, anche verso chi mantiene la piattaforma, resti possibile (1.3, 1.5). Se serva si decide nell'architettura del percorso 3. *Scartata:* B, decidere tutto nell'architettura del percorso 3, con il rischio di una ricerca nei file costruita nel frattempo.
- **2/12/2026, domanda 7: voce 8.** Dopo un esempio (un'email delle bollette illeggibile copiata intera nel registro), l'utente conferma l'opzione A, consigliata: una regola sola per tutti i registri e le pagine d'errore, cioè identificativi, tipo di fatto ed esito, mai il contenuto di un file o di un'email (1.3, 1.6). *Scartata:* B, toglierla perché quaderno e messaggi la hanno già, che lascerebbe fuori file ed errori generici.
- **2/12/2026, domanda 8: voce 9.** L'utente conferma l'opzione C, consigliata: si toglie. Le righe del dominio per le email vere si scrivono dopo il percorso 3 (docs/PIANO.md) e la separazione fra sottodominio che riceve e che invia è già in ARCHITECTURE.md («Servizi esterni», «Per dopo, senza attivarlo»); un indirizzo con un codice a caso si aggiunge nel percorso 3 senza toccare l'identificativo della persona. *Scartate:* A, la voce intera, e B, solo gli indirizzi non indovinabili, perché nessun pezzo delle fondamenta può chiudere queste strade.
- **2/12/2026, domanda 9: confini dell'elenco.** Dopo un esempio (documento da firmare del pezzo 11 costruito solo per il proprietario), l'utente conferma l'opzione A, consigliata: un elenco solo per tutto il percorso 1, ordinato per pezzo, con il link anche nelle righe dei pezzi successivi alle fondamenta che una voce tocca. *Scartata:* B, solo le fondamenta, perché i pezzi 4 e 11 arrivano prima che il piano del percorso 3 sia pronto (entro il pezzo 17).
- **2/12/2026, domanda 10: voci 10 e 11.** L'utente conferma l'opzione A, consigliata: si tengono. Il lavoro notturno del pezzo 4 accoglie compiti nuovi (promemoria delle bollette, cancellazione dei file scaduti) senza essere smontato; i messaggi del pezzo 13 ammettono tipi nuovi, con conteggi separati dal tetto dei 20 SMS d'accesso al giorno. *Scartata:* B, toglierle perché già in parte coperte.
