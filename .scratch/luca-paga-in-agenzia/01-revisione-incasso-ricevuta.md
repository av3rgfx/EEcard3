# Pezzo 5, «Luca paga in agenzia»: revisione dell'esperienza e storie di prova

Type: revisione (scheda di revisione e «prima e dopo»)
Status: claimed
Piano: [docs/PIANO.md](../../docs/PIANO.md), riga del pezzo 5 e «Regole di ogni pezzo», punto 2. Regole di partenza: PRODUCT.md §7 (3, 4, 5 e 8), §10.3, §10.4, §10.6, §10.7, §10.10, §12 (20/12/2026 sulla casa di una società e sulla casa già attiva; 21/12/2026 sui dati che mancano); DESIGN.md, «Spazio dell'operatore» («Al banco», «Incasso al banco», «Correzione di una ricevuta»), «Schermate del proprietario», «Schermate dell'inquilino», «Ricevute stampate», «Interazioni e stati»; ARCHITECTURE.md, «Dati e permessi» («Nessun doppione», «Mesi», «Stati ricavati»), «Documenti, foto e ricevute», «Esiti del pezzo 0», «Esiti dell'accensione su Scalingo», «Esiti della sessione 4a».

Aperta il 22/12/2026. Parere esperto dell'agente, non un'evidenza con persone. Fonti lette: STATUS.md, «Ciò che resta fuori dal pezzo 4»; la scheda della tappa 5 nel ticket [Pagina del pacchetto: telaio, operatore e ricevute](../design-percorso-1/issues/22-pacchetto-operatore-ricevute.md); [docs/ricerca/incasso-canoni.md](../../docs/ricerca/incasso-canoni.md) e [docs/ricerca/pdf-ricevute.md](../../docs/ricerca/pdf-ricevute.md); in sola lettura, per «Passi oggi»: `app/src/clienti/casa.ts`, `app/src/routes/ricevute.tsx`, `app/src/lavoro/case.server.ts`, `app/src/lavoro/al-banco.tsx`, `app/src/notte/canoni.server.ts`, la migrazione `0019` e lo schema delle tabelle `agenzia`, `casa`, `locazione`, `incarico`, `fatto`. Solo dati inventati; nessun codice dell'app.

Persone e dati inventati (gli stessi dei pezzi prima): Sara Bianchi ed Elena Riva, operatrici di ƎE (agenzia in Via dell'Indipendenza 21, Bologna, solo contanti); **Via dei Tigli 14, int. 3** di Marta Ferri e Paolo Gentile, inquilini Luca Benassi e Anna Galli, 1.180 € più 95 € di oneri, entro il giorno 5; incarico: paga in agenzia, niente pagamenti parziali, compenso trattenuto, consegna a Marta entro 10 giorni dall'incasso; **Via del Pratello 12, int. 2** di Marta e Paolo, inquilina Chiara Monti dal 1° febbraio 2027, 850 € più 60 € di oneri; **Via dei Glicini 8** della Glicini Immobiliare S.r.l. Date d'esempio: martedì 12 gennaio e mercoledì 3 febbraio 2027.

**Cosa costruisce il pezzo** (riga del piano; tappa 5 del pacchetto): la persona al banco, il modulo dell'incasso, la ricevuta numerata da stampare e in PDF, e ciò che leggono inquilino e proprietario dopo. Prove in più: doppio invio e rete che cade; ricevuta PDF/A-2a e PDF/UA-1 con veraPDF; condivisione o download.

## Scheda 1. Il canone scritto male, prima dei primi soldi

- **Passi oggi:** a casa attiva «Completa la locazione» riempie solo i campi vuoti; canone, oneri e giorno già scritti non si cambiano (20/12 e 21/12/2026), e il pezzo che li corregge è il 17-bis. Il mese aperto dal lavoro notturno non cambia mai (`canone_del_mese_conservata`, `riga_del_canone_conservata`).
- **Quando si scopre:** quasi sempre al banco. Chiara arriva con 940 € perché il suo contratto dice 880 €, e Connetto ne chiede 910.
- **Dove può sbagliare:**
  - (3, grave) Sara registra 910 €, la ricevuta firmata dice una cifra che non è quella del contratto, e la correzione costa una ricevuta annullata e una nuova marca;
  - (3, grave) Sara registra i 940 € veri e Connetto li rifiuta: tornano la carta e due verità;
  - (2) la correzione scambiata per un aumento: il nuovo canone ISTAT ha un'altra strada, con l'approvazione del proprietario (pezzo 11).
- → **Proposta 1.**

## Scheda 2. Al banco: trovare Luca e registrare

- **Passi oggi:** Sara trova Luca dal nome, dall'indirizzo o dal codice della tessera e apre la sua pagina; «Al banco» ha firme, informativa, «Dove si paga» e account, niente denaro.
- **Design già approvato** (23/10–3/11/2026): in cima «Registra l'incasso» del mese più vecchio aperto; il modulo con i mesi aperti già spuntati dal più vecchio, l'importo ricevuto, «contanti» scritto da sé (ƎE accetta solo quelli), l'anteprima A4 accanto, un solo pulsante «Registra e prepara la ricevuta»; poi «Incasso registrato» con i passi sul foglio: stampa, firma per ƎE, marca da 2,00 € sopra 77,47 €, consegna alla persona.
- **Esito che conta:** una ricevuta giusta al primo colpo e un incasso solo, in pochi minuti.
- **Dove può sbagliare:**
  - (4, blocca) **due incassi per lo stesso mese:** Sara preme due volte, la rete cade fra l'invio e la risposta, ricarica la pagina, torna indietro; oppure Elena, all'altro computer, registra lo stesso mese nello stesso momento. → Scelta B.
  - (4, blocca) **due ricevute con lo stesso numero, o un numero che manca:** chi controlla i fogli penserebbe a una ricevuta sparita. → Scelta C.
  - (3) i contanti da 5.000 € in su, anche sommati nella giornata, o divisi fra due computer. → Scelta E.
  - (3) una somma più bassa con un incarico che non ammette acconti: oggi (§10.3) non si registra. → Scelta F.
  - (2) il mese sbagliato quando ne sono aperti due. → Scelta D.
  - (2) una casa dove si paga con bonifico: «Registra l'incasso» non deve comparire. → Scelta G.
- **Cosa si può togliere o anticipare:** la scelta fra contanti e carta (ƎE ha solo contanti); «Annulla» e «Sostituisci» la ricevuta sono il pezzo 8.

## Scheda 3. La ricevuta: il foglio e il PDF

- **Passi oggi:** nessuna ricevuta; «Ricevute» dice che ogni pagamento registrato avrà la sua.
- **Design già approvato** (26/10/2026): la lettera A4; ƎE in testa; numero «n. 437/2026»; importo in lettere; mesi in tabella; posto del testo legale; il PDF fatto dai dati, che al posto di firma e marca scrive «Firmata in agenzia da … per ƎE il …» e «Bollo 2,00 € applicato sull'originale».
- **Cosa deve sapere chi paga:** se la ricevuta arriva subito, se gli danno anche un foglio, quale dei due vale. Le persone simulate lo hanno chiesto alla fine del pezzo 4.
- **Dove può sbagliare:**
  - (3) il PDF si salva **quando si registra** e non si rifà mai (2/11/2026), ma la firma e la marca vengono **dopo**: se la stampante si ferma, il PDF di Luca dice «firmata» e «bollo applicato» e non è vero. → **Proposta 2.**
  - (2) chi paga non sa, prima di andare, che cosa avrà in mano. → **Proposta 2.**
  - (2) i dati veri di ƎE (ragione sociale, partita IVA, sede) e il testo legale mancano. → Scelta I.

## Scheda 4. Che cosa leggono Luca e Marta subito dopo

- **Passi oggi:** Luca, dopo la scadenza, legge «Gennaio: era da pagare entro il 5» e «Se hai pagato in agenzia e qui non risulta, chiama ƎE»; Marta «Gennaio: non ancora pagato». Restano così anche se Luca ha pagato.
- **Design già approvato:** per Luca «Gennaio è pagato», con chi l'ha ricevuto, il numero, «Vedi la ricevuta» e il prossimo pagamento; per Marta due righe distinte, canone e consegna; con la consegna in agenzia «Da ritirare in agenzia» senza ritardo, con il bonifico entro il termine dell'incarico (§10.3).
- **Dove può sbagliare:**
  - (3) Marta legge «pagato» e crede di avere già i soldi: sono ancora in agenzia (§7.4). La consegna vera arriva con il pezzo 6. → **Proposta 3.**
  - (1) Luca ha pagato in ritardo: nessun rimprovero e nessun conto dei giorni.

## Scheda 5. I mesi prima di Connetto e le ricevute di carta

- **Passi oggi:** il primo mese in Connetto è il primo che scade dopo l'attivazione; «Prima di dicembre 2026 le ricevute sono quelle di carta che ti ha dato ƎE: Connetto non le ha».
- **Già deciso** (ARCHITECTURE.md, «Mesi», 31/10/2026): all'attivazione l'operatore scrive solo ciò che è ancora aperto, «da prima di Connetto»; mai i mesi già pagati. Per un guasto c'è il **piano carta**: la ricevuta del blocchetto si registra dopo, con data vera e numero, e Connetto ne fa una copia.
- **Cosa manca:** «da prima di Connetto» era lasciato al pezzo 5 (ARCHITECTURE.md, «Esiti della sessione 4a»), ma non è nella riga del piano; il piano carta non ha nessun pezzo.
- **Dove può sbagliare:** (3) la casa entra in Connetto il 3 novembre e Luca ha già pagato novembre il 2, con la ricevuta di carta: Connetto apre novembre, e dal 6 gli dice «era da pagare entro il 5». Registrarlo come un incasso nuovo darebbe due ricevute per gli stessi soldi. → **Proposta 4.**

## Scheda 6. La casa di una società

- **Già deciso** (PRODUCT.md §12, 20/12/2026): quale documento serve per il canone di una società (la ricevuta di ƎE o la fattura della società) si legge sulle fonti ufficiali e si chiede a un commercialista **prima del pezzo della ricevuta**. La ricerca non era ancora fatta: è in [docs/ricerca/canone-di-una-societa.md](../../docs/ricerca/canone-di-una-societa.md) (22/12/2026). Il parere non c'è.
- **Cosa dice la ricerca:** per un'abitazione affittata senza IVA la fattura non è obbligatoria, se l'inquilino non la chiede entro il pagamento; la ricevuta di ƎE resta ammessa accanto, «in nome e per conto» della società e con scritto che non è una fattura; se la società fa anche la fattura, le marche da 2 € diventano due; con il canone soggetto a IVA la fattura serve e la marca no. Corregge l'ipotesi del 20/12/2026.
- **Limite:** nessuna pagina ufficiale è stata aperta per intero (la rete della sessione non le ammette): leggi su una copia non ufficiale, documenti dell'Agenzia delle Entrate solo in estratto. Dal 1° gennaio 2027 cambiano i numeri degli articoli: da rileggere.
- **Dove può sbagliare:** (3) la ricevuta di una casa di società dice una cosa che il commercialista poi corregge, e quelle già date vanno rifatte a mano.
- → **Proposta 5.**

## Proposte (una alla volta, come «prima e dopo»)

1. **Il canone scritto male:** correggerlo prima dei primi soldi (scheda 1).
2. **La ricevuta: subito, e quale vale** (scheda 3).
3. **Marta appena Luca paga** (scheda 4).
4. **Un mese pagato con la ricevuta di carta** (scheda 5).
5. **La casa di una società** (scheda 6).

## Scelte dell'agente (reversibili, nessun cambio di design)

- **A. Un incasso e le sue parti.** L'incasso (giorno, importo, mezzo, chi ha pagato, chi l'ha registrato, fonte) è diviso in parti, una per mese, che insieme fanno il totale al centesimo. «Pagato», «parziale» e «da pagare» si ricavano ogni volta dalle parti, mai scritti a mano (ARCHITECTURE.md, «Stati ricavati»): così il pezzo 8, annullando una ricevuta, riporta il mese a «da pagare» senza toccare altro. Incassi, parti e ricevute non cambiano e non si cancellano, lo rifiuta il database.
- **B. Nessun doppio pagamento,** con tre difese, ognuna provata da sola:
  1. *il numero del modulo:* nasce quando la pagina si apre, sta nel suo indirizzo e il database lo accetta una volta sola; il secondo invio non registra niente e riporta alla stessa «Incasso registrato»;
  2. *la locazione bloccata:* chi registra per secondo aspetta, poi rilegge quanto manca davvero e legge «Gennaio è già pagato: l'ha registrato Sara Bianchi alle 10:42, ricevuta n. 1/2027», con «Apri la ricevuta»;
  3. *il database:* le parti di un mese non superano mai il dovuto, anche per chi scrivesse senza passare dall'app.
  *Rete che cade:* la pagina non fa riprovare alla cieca. Dice «Controllo se l'incasso è registrato…», chiede al server del numero del modulo e mostra la conferma, o «Non è registrato: riprova» con lo stesso numero (DESIGN.md, «Esito incerto»). Senza JavaScript basta ricaricare: l'indirizzo è lo stesso. Le tre difese e le loro prove sono un modulo solo, da riusare per consegna, «Ricevuto», bonifico e correzioni.
- **C. Il numero della ricevuta:** «n. 1/2027», una serie per l'agenzia e per l'anno (quello del giorno a Roma), da 1. Lo dà una riga contatore bloccata nella stessa transazione dell'incasso, non una sequenza del database, che salta un numero a ogni errore: se qualcosa fallisce, PDF compreso, torna indietro anche il numero. L'annullata tiene il suo (DESIGN.md). La consegna avrà la sua serie (pezzo 6).
- **D. Quali mesi:** quelli aperti, spuntati dal più vecchio; più mesi, una ricevuta sola; se la persona dice quale mese salda, Sara lo cambia e la ricevuta lo scrive (§10.3). Il mese che viene si può pagare in anticipo: l'incasso lo apre in quel momento, con la stessa regola del lavoro notturno, che poi lo trova già fatto. Elenco e totale dei mesi aperti **per i clienti** restano al pezzo 9, con le somme una tantum.
- **E. Contanti da 5.000 € in su:** il conto è per chi paga (persona o società), per giorno e su tutte le sue case, con la persona bloccata durante la registrazione, così due computer insieme non lo superano. 4.999,99 € passano, 5.000,00 € no. Il pulsante è spento con il perché e il server lo rifiuta comunque; «il resto si paga con un bonifico».
- **F. Acconti:** solo se l'incarico li ammette; la ricevuta porta dovuto, pagato e residuo e il mese resta aperto. Altrimenti il pulsante è spento con il perché. Mai più del dovuto: il resto si dà in contanti, non si registra.
- **G. Chi paga e dove:** chi paga è un inquilino di oggi di quella locazione (o la società inquilina), quello del «Al banco» aperto; se i soldi li porta un parente, la ricevuta resta a nome dell'inquilino. «Registra l'incasso» compare solo dove l'incarico firmato dice «in agenzia»: i bonifici sono il pezzo 7.
- **H. Il PDF nella stessa transazione:** Typst fa i due file (il foglio da stampare e il PDF da scaricare) prima della conferma nel database, con un tempo massimo; se si ferma, l'incasso non è registrato e Sara lo legge. I file stanno nel database (ARCHITECTURE.md, «File») con la loro impronta, e nessuno li cambia. Ognuno si apre solo passando dal guardiano, con `no-store`.
- **I. I dati che mancano sul foglio:** ragione sociale, partita IVA e sede di ƎE sono dati dell'agenzia, «da inserire»; il testo legale è un riquadro «in attesa del parere legale». La casa non ha il CAP: la ricevuta scrive l'indirizzo che c'è, e il CAP diventa un dato facoltativo della casa.
- **J. Chi vede la ricevuta:** proprietari di oggi (e il rappresentante), inquilini della locazione **dal mese in cui è cominciato il loro rapporto**, ex inquilini per 5 anni, operatori (§10.7, riga «Canone»). La marca da bollo e chi l'ha registrata sono sul foglio, quindi li vedono anche loro.
- **K. In agenzia:** «incassi di oggi» in cima alla coda e il numero accanto a «Coda» nella barra, che aspettavano questo pezzo (STATUS.md, pezzi 2 e 2-bis). La coda è già la pagina più vicina al suo limite di velocità: se serve alzarlo decide l'utente.
- **L. Il quaderno** ha i fatti nuovi (canone corretto, incasso registrato), con chi, quando e da quale fonte.
- **M. Typst e veraPDF:** Typst 0.15.1 scaricato con il controllo dell'impronta, uguale nell'ambiente, nei controlli e su Scalingo (provato nella 1.6); veraPDF solo nei controlli, a ogni modifica del modello. Aggiungerlo cambia i controlli: quella proposta la unisce l'utente.
- **N. Testi nuovi** dell'agente in attesa come gli altri, fino al pezzo 13.

## Collocazioni nel piano (proposte dell'agente, presentate con le storie)

- **Messaggio «canone pagato»** a inquilino e proprietario (§10.5): **pezzo 6**, insieme a «consegna fatta», perché la regola dice che sono un messaggio solo se accadono lo stesso giorno.
- **Il mese «da prima di Connetto» nelle pagine dei clienti:** nel pezzo 5 lo vede solo l'operatore; i clienti leggono l'elenco dei mesi aperti con il pezzo 9.
- **Annullare o sostituire una ricevuta sbagliata:** resta al pezzo 8. Fino ad allora un incasso registrato non si toglie; non è un rischio per i clienti, perché il pilota comincia dopo.

## Prove da scrivere prima del codice (viste rosse)

- **Doppio pagamento:** lo stesso modulo inviato due volte, anche insieme (dieci richieste nello stesso istante); la risposta persa dopo la scrittura; la pagina ricaricata, «indietro»; due operatori con due moduli per lo stesso mese; due incassi insieme su mesi diversi; una scrittura diretta nel database oltre il dovuto. Sempre un incasso, una ricevuta, un numero.
- **Numeri:** cento incassi insieme danno i numeri da 1 a 100; un PDF che fallisce non brucia il numero; il 31 dicembre e il 1° gennaio alle 23:59 e 00:01 di Roma; due agenzie, due serie.
- **Divisione al centesimo** su molti valori generati (fast-check): le parti fanno sempre il totale; nessun mese oltre il dovuto.
- **Contanti:** 4.999,99 e 5.000,00; tre incassi nella giornata; due case della stessa persona; due computer insieme; il giorno dopo si ricomincia.
- **Ricevuta:** PDF/A-2a e PDF/UA-1 con veraPDF, e una ricevuta sbagliata apposta che veraPDF boccia; nomi lunghi, due proprietari, tre mesi, un acconto, una società inquilina; il file salvato resta identico, byte per byte, dopo un cambio del modello, del canone o del nome della persona.
- **Typst con il tetto di 256 MB:** 30 incassi insieme mentre 30 clienti aprono le pagine; Typst che non risponde si ferma al tempo massimo e non lascia incassi a metà.
- **Permessi:** le righe nuove della prova delle sette persone per la pagina della ricevuta e per il suo file, compresa la persona di un'altra casa, l'inquilino di prima, il nuovo inquilino e l'operatrice di un'altra agenzia.

## Storie di prova (bozza, in attesa dell'approvazione dell'utente)

### Storia 1. Luca paga gennaio e trova la ricevuta
*All'inizio* (lo crea la prova): Via dei Tigli 14, int. 3, Bologna, attiva da ottobre 2026, di Marta Ferri e Paolo Gentile; inquilini Luca Benassi e Anna Galli, 1.180 € più 95 € di oneri, entro il giorno 5. Incarico firmato: si paga in agenzia, niente pagamenti parziali, compenso di ƎE trattenuto, il canone si consegna a Marta entro 10 giorni; Marta lo ritira in agenzia. Nel 2027 nessuna ricevuta ancora.
1. Martedì 12 gennaio 2027, ore 8:30. Luca apre Connetto: «Gennaio: era da pagare entro il 5», 1.275,00 €, e «In agenzia ti danno subito la ricevuta firmata, e la trovi anche qui».
2. Alle 10:40, al banco, mostra la tessera. Sara Bianchi scrive il codice, apre Luca e preme «Registra l'incasso»: gennaio è già spuntato, 1.275,00 € già scritto, in contanti. Preme «Registra e prepara la ricevuta».
3. «Incasso registrato · ricevuta n. 1/2027», con i passi sul foglio: stampa, firma per ƎE, marca da bollo da 2,00 €, consegna a Luca.
4. Alle 10:45 Luca legge «Gennaio è pagato. Ricevuto da ƎE in agenzia martedì 12 gennaio, in contanti. Ricevuta n. 1/2027», e sotto «Febbraio, entro il 5». Preme «Vedi la ricevuta»: «Pagamento registrato da Sara Bianchi per ƎE il 12 gennaio 2027. L'originale è il foglio firmato, con la marca da bollo, che ti dà l'agenzia». La scarica in PDF. È anche in «Ricevute».
5. Anna, l'altra inquilina, vede lo stesso mese pagato e la stessa ricevuta.
6. Marta legge «Gennaio: Luca Benassi ha pagato il 12 gennaio, in agenzia», «1.275,00 €, meno il compenso di ƎE: da ritirare in agenzia dal 12 gennaio», e apre la stessa ricevuta.
7. In cima alla coda Sara legge gli incassi di oggi: uno, 1.275,00 €.

### Storia 2. Il canone di Chiara scritto male, e la rete che cade
*All'inizio* (lo crea la prova): Via del Pratello 12, int. 2, Bologna, attiva dal 25 gennaio 2027, di Marta e Paolo; inquilina Chiara Monti dal 1° febbraio 2027. In Connetto 850 € più 60 € di oneri, ma il contratto dice 880 €. Febbraio è aperto a 910,00 €. L'ultima ricevuta data è la n. 1/2027.
1. Mercoledì 3 febbraio 2027, ore 9:30. Chiara è al banco con 940 € e il contratto. Connetto chiede 910,00 €.
2. Sara apre la casa e preme «Correggi il canone»: scrive 880. Senza motivo non si salva; scrive «copiato male dal contratto» e salva.
3. Febbraio è di 940,00 €. Chiara e Marta leggono «Corretto da ƎE il 3 febbraio: prima era 910,00 €». Nello storico della casa restano la cifra di prima, chi, quando e perché.
4. Sara apre «Registra l'incasso», 940,00 €, preme due volte e in quel momento cade la rete. La pagina dice «Controllo se l'incasso è registrato…»; tornata la rete, «Incasso registrato · ricevuta n. 2/2027».
5. Elena Riva, all'altro computer, aveva aperto lo stesso incasso e preme anche lei: «Febbraio è già pagato: l'ha registrato Sara Bianchi alle 9:42, ricevuta n. 2/2027», con «Apri la ricevuta».
6. Alla fine c'è un incasso solo, di 940,00 €, e una ricevuta sola; la prossima sarà la n. 3/2027.

### Storia 3. Connetto si ferma e Karim paga con la ricevuta di carta
*All'inizio* (lo crea la prova): Via San Felice 22, Bologna, di Marta Ferri, attiva da lunedì 4 gennaio 2027; inquilino Karim Haddad, 700 € più 50 € di oneri, entro il giorno 5, paga in agenzia, con l'account. Dicembre 2026 non è ancora pagato.
1. Lunedì 4 gennaio 2027. Sara aggiunge dicembre 2026, 750,00 €, «da prima di Connetto». Un mese già pagato prima non si aggiunge.
2. Giovedì 7 gennaio Connetto è fermo da un'ora. Karim paga dicembre e gennaio, 1.500 € in contanti; Elena gli dà la ricevuta di carta n. 12 del blocchetto.
3. Connetto riparte. Elena apre Karim, spunta dicembre e gennaio, sceglie «Pagato con una ricevuta di carta» e scrive il giorno, 7 gennaio, e il numero, 12.
4. Karim legge «Gennaio è pagato · ricevuta di carta n. 12»; la copia in PDF dice «Copia della ricevuta di carta n. 12 del blocchetto, data in agenzia il 7 gennaio 2027. L'originale è il foglio firmato.» e porta tutti e due i mesi.
5. Sara, che non lo sa, prova a segnare di nuovo la n. 12: «La ricevuta di carta n. 12 è già registrata», con chi e quando.
6. La prossima ricevuta di Connetto è la n. 1/2027: quella di carta non ha usato un numero.

*Prove automatiche normali, non storie:* quelle di «Prove da scrivere prima del codice», più: una casa che entra in Connetto con il mese già pagato su carta; la ricevuta per la casa di una società (Via dei Glicini 10, in contanti; Davide, in Via dei Glicini 8, paga con bonifico: pezzo 7), con «in nome e per conto di» e «Questa ricevuta non è una fattura»; una somma più bassa con l'incarico che non ammette acconti; la correzione del canone con un mese già pagato, che non cambia; due correzioni insieme; la correzione mentre un altro incassa.

## Divisione in sessioni (proposta dell'agente)

- **5a «Il canone giusto»:** «Correggi il canone» (canone, oneri, giorno) per i mesi non pagati, con motivo e storico; ciò che leggono Luca, Chiara e Marta. `sentry-security-review`.
- **5b «Un incasso solo»:** il modulo dell'incasso, le parti per mese, il numero, i contanti da 5.000 €, acconti e anticipo, e il modulo riusabile contro il doppio pagamento. `sentry-security-review`.
- **5c «La ricevuta»:** Typst, il foglio e il PDF salvati una volta, la casa di una società, veraPDF nei controlli, tempo e memoria con 256 MB. `sentry-security-review`. La unisce l'utente (cambia i controlli).
- **5d «Gennaio è pagato»:** le pagine di Luca e Marta, «Ricevute», scarica e condividi, il guardiano sulla ricevuta e sul file, incassi di oggi e il numero accanto a «Coda». `sentry-security-review`. La unisce l'utente (tocca il guardiano).
- **5e «La ricevuta di carta»:** «Pagato con una ricevuta di carta», la copia in PDF, il mese «da prima di Connetto». `sentry-security-review`.
- **5f fine del pezzo** e resoconto.

## Fatti da verificare e dati mancanti

- **Dal collaboratore di ƎE** (nessun messaggio parte da qui; li porta l'utente): com'è la ricevuta che danno oggi e come la numerano; chi la firma; chi paga la marca da 2 €; se accettano acconti; quanto spesso qualcuno paga due mesi insieme; ragione sociale, partita IVA e sede da scrivere in testa.
- **Pareri, prima del pilota:** legale, il testo della ricevuta e il valore del PDF senza firma a penna; fiscale, la marca (soglia, chi la paga) e la casa di una società.

## Commenti (Comments)

- 22/12/2026, agente: schede scritte; ricerca sul canone di una società avviata sulle fonti ufficiali; proposte da portare all'utente una alla volta, in chat.
- 22/12/2026, agente: ricerca finita, scheda 6 completata; corretta la scheda 5 (dove era già segnato «da prima di Connetto»). Proposta 1 posta all'utente in chat: in attesa di risposta.
- 22/12/2026, utente, proposta 1: **A.** Canone, oneri e giorno di pagamento scritti male si correggono subito, a casa attiva, per i mesi non ancora pagati; è la prima cosa che si costruisce nel pezzo 5. Motivo obbligatorio e cifra di prima nello storico; i mesi già pagati si sistemano con il pezzo 8, insieme alla ricevuta corretta. *Scartate:* anche i mesi già pagati (B); lasciarlo al pezzo 17-bis (C).
- 22/12/2026, utente, proposta 2: **A.** La ricevuta compare in Connetto appena l'incasso è registrato e dice solo ciò che è già vero: «Pagamento registrato da Sara Bianchi per ƎE il 12 gennaio 2027. L'originale è il foglio firmato, con la marca da bollo, che ti dà l'agenzia» (senza la marca fino a 77,47 €). Prima di pagare: «In agenzia ti danno subito la ricevuta firmata, e la trovi anche qui». Cambia le due frasi del PDF decise il 26/10/2026 («Firmata in agenzia da…», «Bollo 2,00 € applicato sull'originale») per il canone. *Scartate:* solo dopo «Firmata e consegnata» (B), un passaggio in più a ogni incasso; le frasi del 26/10 (C), a volte non vere.
- 22/12/2026, utente, proposta 3: **A.** Appena Sara registra, Luca legge «Gennaio è pagato. Ricevuto da ƎE in agenzia martedì 12 gennaio, in contanti. Ricevuta n. 1/2027», «Vedi la ricevuta» e il prossimo pagamento, senza accenni al ritardo; Marta legge «Gennaio: Luca Benassi ha pagato il 12 gennaio, in agenzia», la stessa ricevuta, e dove sono i soldi: «1.275,00 €, meno il compenso di ƎE: da ritirare in agenzia dal 12 gennaio» oppure «ti arriverà con bonifico entro il 22 gennaio» (il termine del suo incarico). Cifra del compenso e «Ricevuto» con il pezzo 6. *Scartata:* solo «ha pagato» fino al pezzo 6 (B).
- 22/12/2026, utente, proposta 4: **A** («sì, anche i mesi rimasti da pagare prima di Connetto»). Sara segna un mese «Pagato con una ricevuta di carta» con il giorno vero e il numero del blocchetto: nessun numero nuovo, una copia in PDF con la fascia già decisa, lo stesso foglio non si segna due volte; Luca e Marta leggono «Gennaio è pagato · ricevuta di carta n. 12». Aggiunge anche un mese ancora aperto «da prima di Connetto», che poi si incassa come gli altri. I mesi vecchi già pagati non si riportano. *Scartate:* solo i mesi aperti (B); niente (C).
- 22/12/2026, utente, proposta 5: **A** («costruiamola ora, il parere serve prima dei clienti veri»). La ricevuta si costruisce anche per la casa di una società, con dati inventati: la stessa degli altri, con «ricevuto da ƎE in nome e per conto di Glicini Immobiliare S.r.l.» e «Questa ricevuta non è una fattura»; mentre registra, Sara legge «Se chi paga vuole la fattura, la fa la società: avvisala subito». Il parere del commercialista resta obbligatorio **prima dei clienti veri**, non più prima del pezzo della ricevuta (cambia la data decisa il 20/12/2026); senza parere le case delle società non partono con le altre. *Scartate:* ora solo i proprietari privati (B); aspettare il parere (C).
