# Storie di prova

Unico posto delle storie di prova del percorso 1 ([docs/PIANO.md](PIANO.md), «Regole di ogni pezzo», punto 2): una sezione per pezzo, con la data in cui l'utente le approva. Ogni storia diventa una prova automatica nel browser con lo stesso nome, che gira a ogni modifica; il pezzo è finito quando passano. Solo dati inventati: gli SMS e le email li riceve il finto servizio dell'ambiente di prova, e la prova controlla che siano arrivati lì.

## Fondamenta (pezzi da 1.1 a 1.6)

Approvate dall'utente il 9/12/2026, dopo la [revisione delle pagine d'accesso](../.scratch/fondamenta/01-revisione-accesso.md). Testi e pagine in [DESIGN.md](../DESIGN.md) («Testi dell'interfaccia», «Codice sbagliato»; «Accesso, tessera e situazioni comuni»; «Richieste del collaboratore di ƎE», «Schermate»), regole in [ARCHITECTURE.md](../ARCHITECTURE.md), «Accesso». Le prove nascono nel pezzo 1.4; quelle che toccano «Oggi», il benvenuto e la casa si chiudono con il pezzo 1.5.

### Storia 1. Luca entra con il codice, e qualcuno prova a indovinarlo
1. Martedì 15 dicembre 2026, ore 10:42. Luca Benassi, inquilino in Via dei Tigli 14, apre Connetto sul telefono e scrive luca.benassi@esempio.it.
2. Preme «Chiedi il codice» e legge che il codice parte verso quell'email, se è quella che ha lasciato in agenzia.
3. Apre la posta e torna su Connetto: ritrova il campo del codice.
4. Scrive un codice sbagliato e legge «Il codice non corrisponde… Ti restano 2 tentativi con questo codice.»
5. Scrive quello giusto ed entra: la prima volta vede il benvenuto con la sua tessera, poi la sua casa.
6. Nello stesso momento qualcuno scrive nessuno@esempio.it: legge la stessa frase di Luca e non parte nessun codice.
7. Più tardi una persona prova a entrare con l'email di Luca, senza avere la sua posta: sbaglia 5 volte di fila e legge «Per sicurezza puoi riprovare alle 10:57»; dopo la pausa sbaglia ancora, fino a 10 volte, e l'entrata con il codice si ferma. A Luca arriva un avviso; Sara Bianchi trova la voce in «Oggi».
8. Luca chiama ƎE. Sara lo richiama al numero che ha in Connetto e riapre. Luca entra con un codice nuovo.
9. Trenta giorni dopo Luca apre Connetto e legge «Per sicurezza ogni 30 giorni serve un codice nuovo». Con il codice torna alla sua casa.

### Storia 2. Sara entra la prima volta e poi ogni giorno
1. Lunedì 14 dicembre, ore 9:05. Chi gestisce Connetto crea con il comando un invito per Sara Bianchi e glielo detta: «K7P4-9QXM».
2. Sara apre la pagina di lavoro, scrive il codice e legge «Ciao Sara Bianchi, crea la tua passkey per Connetto».
3. Chiude per sbaglio la finestra del computer: l'invito vale ancora. Riprova e crea la passkey con il PIN.
4. Alla seconda passkey sceglie «Più tardi»; in «Oggi» trova la fascia «Hai una sola passkey…».
5. A Sara e a chi gestisce arriva l'avviso che l'invito è stato usato. Lo stesso codice, scritto su un altro computer, non vale più.
6. Martedì Sara entra con «Entra con la passkey».
7. Scrive per prova sara.bianchi@ee-esempio.it nella pagina dei clienti: il codice non parte.
8. Dopo un'ora senza usare Connetto deve rientrare, e dopo l'entrata torna alla pagina dove era.

### Storia 3. Il telefono rubato di Marta
1. Mercoledì 16 dicembre, ore 18:10. Rubano il telefono a Marta Ferri, proprietaria. Marta chiama ƎE.
2. Sara apre la pagina di Marta, preme «Ferma l'accesso», sceglie «telefono o email persi o rubati» e conferma; vede «Accesso fermato» con data, ora, chi e motivo.
3. Chi ha il telefono rubato chiede il codice e lo scrive giusto: vede «Il tuo accesso è fermo», senza il motivo, e non entra.
4. Giovedì Marta passa in agenzia con la carta d'identità e un numero nuovo. Sara preme «Riapri l'accesso»: il foglio le ricorda il motivo e le propone «Cambia il numero».
5. Sara spunta il documento e scrive 347 555 0182; Marta legge il codice arrivato sul telefono nuovo e Sara lo scrive.
6. L'accesso si riapre, al vecchio numero parte un avviso e in «Modifiche» resta il numero di prima.
7. Marta entra con un codice arrivato al numero nuovo.

*Quando ci saranno le passkey dei clienti* (dal profilo, più avanti): la storia controlla anche che la passkey sul telefono rubato non apra l'accesso e che alla riapertura sia cancellata.

## Pezzo 2, «Attivazione in ufficio» (tappa 1)

Approvate dall'utente il 19/12/2026, dopo la [revisione dell'attivazione in ufficio](../.scratch/attivazione-in-ufficio/01-revisione-attivazione.md). Pagine e testi in [DESIGN.md](../DESIGN.md) («Spazio dell'operatore», «Attivazione» e «Al banco»; «Richieste del collaboratore di ƎE», «Schermate»: «Chi è e dove, e ricerca per indirizzo»), regola della casa non ancora attiva in [PRODUCT.md](../PRODUCT.md) §10.7. Le persone e le case nuove (Via del Pratello 12, Chiara Monti, il secondo Marco Rinaldi in Via San Felice 8) le crea la prova stessa, senza toccare Via dei Tigli 14 dell'ambiente.

### Storia 1. Sara inserisce in ufficio l'altra casa di Marta
1. Lunedì 11 gennaio 2027, ore 9:10, in ufficio. Sara Bianchi apre la coda e legge «Niente in coda».
2. Preme «Nuova casa» e per sbaglio scrive Via dei Tigli 14, interno 3, Bologna: legge che la casa è già in Connetto, con «Aprila». Corregge in Via del Pratello 12, interno 2, Bologna; si apre la scheda con «Per attivarla mancano 3 cose» (dalla sessione 4a anche i dati del canone: decorrenza, canone, oneri e giorno entro cui si paga; prima 2) e «I clienti la vedono dall'attivazione.»
3. «Aggiungi un proprietario»: scrive «ferri» e sceglie «Marta Ferri · possiede Via dei Tigli 14, int. 3».
4. Per Paolo, di fretta, preme «Aggiungi una persona nuova» e scrive Paolo Gentile: Connetto chiede «In Connetto c'è già Paolo Gentile · possiede Via dei Tigli 14, int. 3. È la stessa persona?». Sceglie «Sì, usa questa»: nessuna persona doppia.
5. «Aggiungi un inquilino»: scrive «monti», non trova nessuno e aggiunge Chiara Monti come persona nuova, con nome e cognome.
6. Nella locazione scrive la decorrenza 1 febbraio 2027, il canone «850», gli oneri «60,00», «Si paga entro il giorno» 5 (dalla sessione 4a) e il regime fiscale di Marta e di Paolo; lascia vuoti gli estremi della registrazione, che restano «da inserire» in arancio. Scrive per sbaglio l'ingresso di Chiara il 1° gennaio: il modulo dice che è prima della decorrenza, e lei corregge.
7. La casa entra in coda fra le «Attivazioni da completare»: «Via del Pratello 12, int. 2 · Marta Ferri · manca l'incarico di gestione» (dalla sessione 3b: Marta ha già l'adesione da proprietaria, che vale anche per questa casa). Le voci in coda passano a 1.
8. Marta entra in Connetto con il codice: vede solo Via dei Tigli 14. Nella pagina di Marta, in «Cosa vede Marta in Connetto», Sara legge «Via del Pratello 12 · la vedrà dall'attivazione».

### Storia 2. Chi chiama è il Marco Rinaldi giusto?
1. Martedì 12 gennaio 2027, ore 10:30. In «Oggi», fra i «Fermi da soli», ci sono due Marco Rinaldi: «in affitto fino al 31/12/2023 · Via dei Tigli 14, int. 3, Bologna» e «possiede Via San Felice 8, Bologna».
2. Chiama Marco Rinaldi: non ricorda con quale email era iscritto e dice «abitavo in via dei Tigli». Sara scrive «tigli 14»: in «Case» trova Via dei Tigli 14 con chi la possiede e chi ci abita; in «Persone», in fondo, «Marco Rinaldi · in affitto fino al 31/12/2023 · Via dei Tigli 14, int. 3».
3. Apre la sua pagina: sotto il titolo legge la stessa riga. In «Cosa vede Marco in Connetto» legge che vede, senza poter cambiare niente, il suo contratto e le sue ricevute, fino al 31/12/2028.
4. Sara lo richiama al numero che ha in Connetto e preme «Riapri l'accesso»: il foglio dice di quale Marco Rinaldi si tratta. L'altro Marco Rinaldi resta fra i «Fermi da soli».
5. Marco entra con un codice nuovo.
6. Mercoledì Sara tocca la ricerca: fra «Aperti di recente» c'è Marco Rinaldi con la sua casa. Preme «Svuota» e l'elenco si vuota.

*Prove automatiche normali, non storie:* i cinque suggerimenti dei clienti simulati (DESIGN.md, «Accesso» e «Cambio di email e cellulare al banco», 19/12/2026) e il tasto «/» che apre la ricerca solo fuori dai campi.

## Pezzo 2-bis, «La casa di una società»

Approvate dall'utente il 20/12/2026, dopo la [revisione della casa di una società](../.scratch/casa-di-una-societa/01-revisione-societa.md). Regole in [PRODUCT.md](../PRODUCT.md) §10.2 e §10.7 (20/12/2026), pagine e testi in [DESIGN.md](../DESIGN.md), «Spazio dell'operatore», «La casa di una società». Dati inventati: la partita IVA 01234565008 ha il codice d'ufficio «500», che non esiste, quindi non è di nessuno. Società, case e persone le crea la prova stessa, senza toccare Via dei Tigli 14 dell'ambiente.

### Storia 1. Sara inserisce in ufficio le case della Glicini Immobiliare
1. Lunedì 18 gennaio 2027, ore 9:10, in ufficio. Sara Bianchi preme «Nuova casa» e crea la scheda di Via dei Glicini 8, Bologna.
2. «Aggiungi un proprietario»: scrive «glicini» e non trova nessuno. Preme «Aggiungi una società nuova» e scrive Glicini Immobiliare S.r.l., sede in Via Riva di Reno 40, Bologna, e la partita IVA con una cifra sbagliata, 01234565003: Connetto le dice di controllarla, e lei la corregge in 01234565008.
3. Nella scheda la Glicini è fra i proprietari con «Regime: Società (senza cedolare)»; nel foglio della locazione il suo regime non si sceglie.
4. «Aggiungi un inquilino»: aggiunge Davide Russo come persona nuova. Nella locazione scrive la decorrenza 1 febbraio 2027 e il canone «800».
5. Crea anche Via dei Glicini 10, della stessa società. Di fretta preme subito «Aggiungi una società nuova» e scrive «GLICINI IMMOBILIARE SRL» con la partita IVA «IT 01234565008»: Connetto le dice che Glicini Immobiliare S.r.l. è già in Connetto, e lei usa quella. Nessuna società doppia.
6. Nella coda, fra le «Attivazioni da completare»: «Via dei Glicini 8 · Glicini Immobiliare S.r.l. · mancano incarico, adesione e dati del canone» (i dati del canone dalla sessione 4a: qui oneri e giorno entro cui si paga).
7. Nella ricerca scrive «glicini»: nel gruppo «Società» la Glicini con le sue due case, in «Case» le due case «di Glicini Immobiliare S.r.l.». Scrivendo la partita IVA trova la stessa società. Apre la pagina della società: le due case e, nelle modifiche, la società creata da lei.

### Storia 2. Giulia Neri non rappresenta più la Glicini e non vede più la casa
*All'inizio* (lo crea la prova): Via dei Glicini 8 attiva, della Glicini Immobiliare S.r.l., rappresentata da Giulia Neri dal 1° marzo 2026, controllata su una visura camerale; inquilino Davide Russo. Giulia, Davide e Andrea Conti hanno un account, creato dalla prova: l'account al banco arriva con il pezzo 3.
1. Martedì 19 gennaio 2027, ore 10:00. Giulia entra con il codice: in «Cosa vedi» (*dal pezzo 4* nella pagina «Casa») trova Via dei Glicini 8, «per Glicini Immobiliare S.r.l.».
2. Alle 11:30 Andrea Conti passa in agenzia con una visura camerale del 18 gennaio: dal 15 gennaio l'amministratore è lui. Sara scrive «glicini» e apre la pagina della società dal gruppo «Società».
3. Preme «Cambia rappresentante», sceglie Andrea Conti e scrive la data 15/01/2027. Prova a salvare senza il documento: Connetto le chiede su quale documento l'ha controllato. Sceglie «Visura camerale» del 18/01/2027 e salva.
4. La pagina dice «Andrea Conti · dal 15 gennaio 2027»; nelle modifiche resta «Giulia Neri, dal 1° marzo 2026 al 14 gennaio 2027», con chi e quando.
5. Giulia, che ha ancora Connetto aperto, ricarica: Via dei Glicini 8 non c'è più, e l'indirizzo della casa dà «Casa non trovata».
6. Sara apre la pagina di Giulia: sotto il nome «rappresentava Glicini Immobiliare S.r.l. fino al 14/01/2027»; in «Cosa vede Giulia in Connetto», che non vede più niente di questa casa.
7. Andrea entra con il codice: vede Via dei Glicini 8 come la vedeva Giulia, anche la locazione cominciata nel 2026, e i dati della Glicini, con Giulia fra chi l'ha rappresentata prima.
8. Davide entra: per lui non cambia niente; la proprietaria resta «Glicini Immobiliare S.r.l.», e non vede chi la rappresenta.

*Prove automatiche normali, non storie:* la società inquilina con la locazione finita (il rappresentante di oggi legge per 5 anni, chi l'ha rappresentata prima niente); «Non la rappresenta più»; una data del cambio dopo oggi; una società di un'altra agenzia.

## Pezzo 3, «In agenzia con la proprietaria» (tappa 2)

Approvate dall'utente il 21/12/2026, dopo la [revisione di incarico e adesione](../.scratch/in-agenzia-con-la-proprietaria/01-revisione-incarico-adesione.md). Regole in [PRODUCT.md](../PRODUCT.md) §10.2 e §12 (21/12/2026), pagine e testi in [DESIGN.md](../DESIGN.md), «Spazio dell'operatore», «Al banco». I testi dei fogli (incarico, adesione, informativa, «Dove si paga») restano «in attesa del parere legale», e prezzo e periodo dell'adesione «da definire».

### Storia 1. Marta e Paolo firmano l'incarico di Via del Pratello 12, e Chiara passa dopo
*All'inizio* (lo crea la prova): Via del Pratello 12, int. 2, Bologna, non ancora attiva, di Marta Ferri e Paolo Gentile, con Chiara Monti inquilina e la locazione dal 1° febbraio 2027 (850 € più 60 € di oneri, entro il giorno 5), come alla fine della storia 1 del pezzo 2. Marta e Paolo hanno l'account e l'adesione da proprietari per Via dei Tigli 14; Chiara non ha un account.
1. Giovedì 21 gennaio 2027, ore 10:15. Marta passa in agenzia. Sara scrive «pratello» e apre la scheda: manca l'incarico di gestione, da firmare da Marta Ferri e Paolo Gentile; l'adesione della proprietà c'è già. Preme «Apri «Al banco» di Marta Ferri».
2. In cima «Adesso: 1. Incarico di gestione per Via del Pratello 12»; adesione, informativa e accesso sono già spuntati, con «Adesione da proprietaria: attiva dal …, vale anche per questa casa».
3. Con Marta scrive i dati: consegna entro 10 giorni dall'incasso, niente pagamenti parziali, compenso trattenuto, l'inquilina paga in agenzia, il canone si consegna a Marta, che lo ritira in agenzia. Dimentica a chi si consegna: «Stampa l'incarico» resta spento e dice perché. Lo sceglie.
4. Stampa il foglio, con una riga di firma per Marta e una per Paolo. Marta firma; Sara segna «Firmato da Marta Ferri». La scheda e la coda dicono «manca la firma di Paolo Gentile»; la casa resta «Non ancora attiva» e i dati dell'incarico non si cambiano più.
5. Marta, dal telefono, non vede ancora Via del Pratello 12.
6. Lunedì 25 gennaio, ore 9:30, passa Paolo. Dalla scheda Sara apre «Al banco» di Paolo Gentile, gli fa firmare lo stesso foglio e segna «Firmato da Paolo Gentile». In cima: «Via del Pratello 12 è attiva». La casa esce dalla coda; in «Registrato oggi» ci sono «Incarico firmato» e «Casa attivata».
7. Marta e Paolo entrano: vedono Via del Pratello 12, con il contratto e l'incarico.
8. Venerdì 29 gennaio passa Chiara, che ha solo il cellulare. Nel suo «Al banco» Sara stampa «Dove si paga»: in agenzia, Via dell'Indipendenza 21, solo contanti. Le consegna l'informativa; Chiara sceglie l'adesione gratuita e firma il foglio.
9. «Crea l'account»: Sara spunta la carta d'identità e scrive il numero di Chiara; Chiara legge il codice arrivato per SMS e Sara lo scrive. Arriva l'SMS «Adesione attiva». Chiara entra con un codice: fino al 31 gennaio legge «Oggi nessuna casa è legata a te in Connetto. Se te ne aspetti una, chiama ƎE.», perché il suo affitto comincia il 1° febbraio; da quel giorno vede la sua casa, senza l'incarico. *Corretto il 21/12/2026 (PRODUCT.md §12): l'inquilino vede la casa dal primo giorno dell'affitto, anche con l'account creato prima.*

### Storia 2. Andrea Conti firma per la Glicini Immobiliare
*All'inizio* (lo crea la prova): Via dei Glicini 8, Bologna, non ancora attiva, della Glicini Immobiliare S.r.l., rappresentata da Andrea Conti dal 15 gennaio 2027 (visura camerale del 18 gennaio), prima da Giulia Neri; inquilino Davide Russo, locazione dal 1° febbraio 2027 a 800 €, senza oneri (0 €), entro il giorno 5 (oneri e giorno dalla sessione 4a: servono per attivare la casa). Andrea non ha un account.
1. Venerdì 22 gennaio 2027, ore 11:00. Andrea passa in agenzia. Sara scrive «glicini», apre la scheda della casa e preme «Apri «Al banco» di Andrea Conti · per Glicini Immobiliare S.r.l.».
2. Nel gruppo «Per Glicini Immobiliare S.r.l. · firmi come rappresentante, controllato su visura camerale del 18/01/2027», in cima «Adesso: 1. Incarico di gestione per Via dei Glicini 8».
3. I dati: l'inquilino paga con bonifico sul conto di ƎE, il canone si consegna alla Glicini con bonifico. Il foglio stampato è intestato alla Glicini, con la partita IVA e «rappresentata da Andrea Conti». Andrea firma, Sara segna.
4. «Adesso: 2. Adesione di Glicini Immobiliare S.r.l.»: Sara stampa il foglio dell'adesione, separato dall'incarico e intestato alla società; Andrea firma, Sara segna. In cima: «Via dei Glicini 8 è attiva».
5. Sara consegna ad Andrea l'informativa. «Crea l'account»: spunta la sua carta d'identità e scrive andrea.conti@esempio.it; Andrea legge il codice arrivato per email e Sara lo scrive. All'email arriva «Adesione attiva».
6. Andrea entra con il codice: vede Via dei Glicini 8 «per Glicini Immobiliare S.r.l.» e i dati della società.
7. Nella pagina della Glicini Sara legge «Adesione: attiva dal 22 gennaio 2027 · firmata da Andrea Conti».

*Prove automatiche normali, non storie:* Marta firma anche per Paolo con la sua delega, e la casa si attiva giovedì; Giulia Neri non firma per la Glicini; un proprietario aggiunto nello stesso istante dell'ultima firma; «Stampa l'incarico» con un dato mancante; i dati cambiati dopo la prima firma; una società senza rappresentante; «Dove si paga» prima dell'incarico firmato; l'inquilino che non aderisce (la casa resta attiva, nessun account); una persona di un'altra agenzia; una seconda adesione nello stesso ruolo.

## Pezzo 4, «Benvenuto, tessera e casa a inizio mese» (tappe 3 e 4)

Approvate dall'utente il 21/12/2026, dopo la [revisione di benvenuto, tessera e casa a inizio mese](../.scratch/benvenuto-tessera-casa/01-revisione-benvenuto-tessera-casa.md). Regole in [PRODUCT.md](../PRODUCT.md) §10.2, §10.7 e §12 (21/12/2026), pagine e testi in [DESIGN.md](../DESIGN.md), «Accesso, tessera e situazioni comuni», «Schermate del proprietario» e «Schermate dell'inquilino»; lavoro notturno e misure in [ARCHITECTURE.md](../ARCHITECTURE.md), «Misure del pilota» e «Lavori a orario». I testi di benvenuto, tessera e profilo restano in attesa del parere sul nome, e prezzo e periodo dell'adesione «da definire». Ogni passo nasce nella sessione che lo costruisce (riga del pezzo 4 in [docs/PIANO.md](PIANO.md)); tutte e tre le storie si chiudono con la 4d.

### Storia 1. Chiara entra prima del 1° febbraio, e il 1° febbraio trova il suo mese
*All'inizio* (lo crea la prova): Via del Pratello 12, int. 2, Bologna, attiva dal 25 gennaio 2027, di Marta Ferri e Paolo Gentile; incarico firmato: l'inquilina paga in agenzia, Via dell'Indipendenza 21, solo contanti, e il canone si consegna a Marta. Locazione dal 1° febbraio 2027, 850 € più 60 € di oneri, «si paga entro il giorno 5». Chiara Monti, inquilina, ha scelto in agenzia la forma al femminile, ha l'adesione gratuita e l'account creato al banco venerdì 29 gennaio con il solo cellulare; non è ancora entrata.
1. Venerdì 29 gennaio 2027, ore 10:40. Sul telefono di Chiara c'è l'SMS «Adesione attiva» con un collegamento. Lo apre: «Ciao Chiara, manca un passo» e «Il codice parte verso 347 •••• 182». Chiede il codice, lo scrive dall'SMS ed entra.
2. Il benvenuto: la tessera di rame si distende, «Benvenuta in Connetto», «Ciao Chiara, ecco la tua tessera»; sotto, «Chiara Monti · inquilina · EE-… · da gennaio 2027». Preme «Entra nella tua casa».
3. In cima: «Via del Pratello 12 la vedrai dal 1° febbraio 2027, il primo giorno del tuo affitto.» Nessun altro dato della casa. Nella scheda «Tessera» c'è la sua tessera; in «Ricevute» una riga dice da quando arriveranno.
4. Esce e rientra con un codice nuovo: il benvenuto non torna.
5. Lunedì 1° febbraio, ore 3:00. Il lavoro notturno apre febbraio per Via del Pratello 12; ripartito subito per sbaglio, non ne apre un secondo.
6. Alle 8:15 Chiara apre Connetto: «Febbraio: paghi entro venerdì 5», 910,00 € in grande, «canone 850,00 €» e «spese 60,00 €» separati; «Dove pagare: in agenzia, Via dell'Indipendenza 21, solo contanti» e «Mostra la tessera: ti trovano subito», con «Apri la tessera».
7. Mercoledì 3 febbraio, al banco, Chiara mostra la tessera. Sara scrive il codice in «Trova cliente o casa» e trova Chiara Monti, inquilina di Via del Pratello 12.
8. Sabato 6 febbraio, senza un pagamento registrato, Chiara legge «Febbraio: era da pagare entro il 5», con dove pagare, senza colori d'allarme.

### Storia 2. Marta e Paolo a inizio febbraio, con due case
*All'inizio* (lo crea la prova): come la storia 1, più Via dei Tigli 14 di Marta e Paolo, con l'inquilino Luca Benassi, 1.180 € più 95 € di oneri, entro il giorno 5, paga in agenzia; per tutte e due le case il canone si consegna a Marta, entro 10 giorni dall'incasso, con il compenso di ƎE trattenuto. Marta ha l'account, l'adesione da proprietaria da ottobre 2026 e ha già visto il benvenuto. Paolo ha l'account e l'adesione, ma non è ancora entrato.
1. Lunedì 1° febbraio 2027, ore 9:00. Marta entra con il codice: niente benvenuto. In «Le mie case», Via dei Tigli 14 e Via del Pratello 12, ciascuna con il disegno, l'indirizzo, l'inquilino e i due stati del mese («Luca Benassi paga entro venerdì 5», «Chiara Monti paga entro venerdì 5»); nessuna somma fra le case; in cima «Per ora non devi fare nulla».
2. Apre Via del Pratello 12: «Febbraio: Chiara Monti paga entro venerdì 5» e «Per ora non devi fare nulla»; «canone 850,00 € e spese 60,00 €»; «Dopo il pagamento ti arrivano 910,00 €, meno il compenso di ƎE» (cambiato dall'utente il 22/12/2026; prima «ti arriva il canone meno il compenso di ƎE»).
3. «Chi fa cosa in questa casa»: proprietari Marta Ferri e Paolo Gentile, inquilina Chiara Monti, il canone si consegna a Marta Ferri entro 10 giorni dall'incasso, il compenso di ƎE si trattiene. Nessuna email e nessun telefono.
4. Nel profilo: «Marta Ferri · proprietaria · EE-7730-15 · da ottobre 2026»; «Adesione: vale per le tue 2 case · una tessera sola», con prezzo e periodo «da definire»; email e cellulare «si cambiano in agenzia»; «Come ti chiama Connetto: al femminile»; «Esci» ed «Esci da tutti i dispositivi».
5. Alle 11:00 Paolo entra per la prima volta: «Benvenuto in Connetto», «Ciao Paolo, ecco la tua tessera». Poi le sue due case, con lo stesso febbraio; in Via del Pratello 12 legge che il canone si consegna a Marta Ferri.

### Storia 3. Andrea entra per la Glicini, e Giulia non la rappresenta più
*All'inizio* (lo crea la prova): Via dei Glicini 8, Bologna, attiva dal 22 gennaio 2027, della Glicini Immobiliare S.r.l., rappresentata da Andrea Conti dal 15 gennaio 2027 (prima da Giulia Neri, dal 1° marzo 2026 al 14 gennaio 2027); adesione della società firmata da Andrea il 22 gennaio. Inquilino Davide Russo dal 1° febbraio 2027, 800 €, senza oneri (0 €), entro il giorno 5, paga con bonifico sul conto di ƎE, con l'adesione gratuita e l'account. Andrea e Giulia hanno l'account; Andrea non è ancora entrato.
1. Lunedì 1° febbraio 2027, ore 10:00. Andrea entra: «Ciao Andrea, ecco la tessera di Glicini Immobiliare S.r.l.», con «Glicini Immobiliare S.r.l. · proprietaria · EE-… · da gennaio 2027».
2. Con una casa sola entra direttamente in Via dei Glicini 8, «per Glicini Immobiliare S.r.l.»: «Febbraio: Davide Russo paga entro venerdì 5», «Per ora non devi fare nulla», canone 800,00 €.
3. Nel profilo c'è la tessera della Glicini, con «Adesione di Glicini Immobiliare S.r.l., firmata da te il 22 gennaio 2027».
4. Giulia entra: «Fino al 14 gennaio 2027 rappresentavi Glicini Immobiliare S.r.l.: da allora le sue case non le vedi più. Se non è giusto, chiama ƎE.» Niente tessera della Glicini, nessuna casa; l'indirizzo della casa dà «Casa non trovata».
5. Davide entra: «Febbraio: paghi entro venerdì 5», 800,00 €, e «Con bonifico sul conto di ƎE: i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia». Non vede chi rappresenta la Glicini.
6. Sara scrive in «Trova cliente o casa» il codice della tessera della Glicini e trova Glicini Immobiliare S.r.l.

*Prove automatiche normali, non storie:* il lavoro notturno due volte insieme; una notte saltata, recuperata la notte dopo; un compito che fallisce e non ferma gli altri; la riga delle misure alla prima apertura del mese e non alla seconda, mai per inquilini e operatori; il conteggio di febbraio il 10 marzo con la cancellazione delle righe, anche se il 10 il lavoro non gira (lo fa l'11), e mai due numeri per lo stesso mese; il primo mese di una casa attivata a metà mese con l'affitto in corso; il bonifico al proprietario (nessuna riga della consegna); il compenso non trattenuto; il collegamento «manca un passo» scaduto o già usato; il codice della tessera scritto senza trattini; una tessera di un'altra agenzia; chi ha due ruoli, con due tessere e «Le mie case» divise per ruolo; la pagina «salute» dopo 36 ore senza lavoro notturno; una locazione senza la decorrenza, il canone, gli oneri o il giorno entro cui si paga, con cui la casa non si attiva, mentre con gli oneri a zero sì; una sola adesione che attiva tutte le case già pronte di chi la firma (dalla sessione 4a); in una casa attiva, un dato della locazione ancora vuoto che si aggiunge, con il fatto nel quaderno, e uno già scritto che resta com'è, anche inviato a mano o da due operatori insieme (sessione 4d).

## Pezzo 5, «Luca paga in agenzia» (tappa 5)

Approvate dall'utente il 22/12/2026, dopo la [revisione dell'incasso e della ricevuta](../.scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md). Regole in [PRODUCT.md](../PRODUCT.md) §10.3 e §12 (22/12/2026), pagine e testi in [DESIGN.md](../DESIGN.md), «Spazio dell'operatore», «Schermate dell'inquilino», «Schermate del proprietario» e «Ricevute stampate»; Typst e file in [ARCHITECTURE.md](../ARCHITECTURE.md), «Documenti, foto e ricevute». Il testo legale della ricevuta e i dati veri di ƎE restano «da inserire». Ogni passo nasce nella sessione che lo costruisce (riga del pezzo 5 in [docs/PIANO.md](PIANO.md)); tutte e tre le storie si chiudono con la 5e.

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

## Pezzo 6: La consegna a Marta e il «Ricevuto»
Approvate dall'utente il 24/12/2026 così come proposte, nel ticket [Revisione della consegna e del «Ricevuto»](../.scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md). In tutte e tre il compenso di ƎE è il 5% di canone e spese, IVA compresa: una regola inventata, in attesa di quella vera.

### Storia 1. Marta ritira gennaio in agenzia
*All'inizio* (lo crea la prova): Via dei Tigli 14, int. 3, Bologna, attiva, di Marta Ferri e Paolo Gentile; inquilini Luca Benassi e Anna Galli, 1.180 € più 95 € di oneri. Nell'incarico il canone si paga in agenzia, il compenso si trattiene e la consegna va a Marta entro 10 giorni. Marta ritira in agenzia. Gennaio 2027 è da pagare.
1. Martedì 12 gennaio 2027, prima che Luca paghi, Marta legge «Quando Luca Benassi ha pagato, ritiri 1.211,25 € in agenzia. Ti avvisiamo noi», con il conto: 1.275,00 € meno il compenso di ƎE, 63,75 €.
2. Alle 10:40 Luca paga in contanti. A lui e a Marta parte subito il messaggio «canone pagato», senza cifre. Luca legge «Gennaio è pagato. Pagato in contanti, in agenzia, martedì 12 gennaio. Ricevuta n. 1/2027.» e «Febbraio: 1.275,00 €, entro il 5». La consegna da fare compare nella coda di Sara; Marta legge «1.211,25 € ti aspettano in agenzia dal 12 gennaio. Passa quando vuoi, negli orari di apertura.»
3. Giovedì 14 gennaio Marta passa. Sara apre «Registra la consegna»: gennaio è già spuntato, con 1.275,00 €, 63,75 € e 1.211,25 €, in contanti. Il pulsante resta spento, con il perché, finché manca il numero della fattura.
4. Sara scrive il numero della fattura e registra: ricevuta della consegna n. 1/2027, due copie, firmano ƎE e Marta.
5. Marta legge «consegnato in agenzia il 14 gennaio», riceve il messaggio e trova la ricevuta della consegna in «Ricevute». Paolo vede lo stesso. Luca e Anna non vedono né la consegna, né il compenso, né il file.

### Storia 2. Passa Davide al posto di Marta, e cade la rete
*All'inizio* (lo crea la prova): Via del Pratello 12, int. 2, Bologna, di Marta e Paolo, stesso incarico; inquilina Chiara Monti, 880 € più 60 € di oneri. Mercoledì 3 febbraio 2027 ha pagato febbraio in agenzia, 940,00 €. Marta ha firmato una delega a suo figlio Davide Serra il 4 febbraio.
1. Venerdì 5 febbraio 2027 Davide viene a ritirare: 940,00 € meno 47,00 €, cioè 893,00 €.
2. Sara sceglie «Ritira un'altra persona» e scrive «Davide Serra» e la data della delega. Senza la spunta «Ho controllato la delega e il documento d'identità» non si registra.
3. La fattura dice 45,00 €: Sara corregge il compenso di questo mese e scrive il motivo, «sconto di febbraio». A Davide vanno 895,00 €. Senza motivo non si salva.
4. Preme due volte e in quel momento cade la rete. Quando torna, la consegna registrata è una sola, con una ricevuta sola.
5. Elena Riva, all'altro computer, aveva aperto la stessa consegna e preme anche lei: legge che è già consegnato, da chi e a che ora.
6. Marta riceve il messaggio e in Connetto legge che ha ritirato Davide Serra, per sua delega del 4 febbraio, e perché il compenso è di 45,00 €.

### Storia 3. Marta passa al bonifico e preme «Ricevuto»
*All'inizio* (lo crea la prova): la casa della storia 1; giovedì 4 febbraio 2027 Luca ha pagato febbraio in agenzia, 1.275,00 €. Marta ritira in agenzia.
1. Venerdì 5 febbraio Marta preme «Cambia» e sceglie il bonifico: legge «ƎE ti manda 1.211,25 € con bonifico entro il 14 febbraio. Non devi fare nulla.» Il cambio resta con la data e chi l'ha fatto.
2. Lunedì 8 Sara, fatto il bonifico in banca, apre «Registra la consegna»: il bonifico è già scelto. Senza la contabile il pulsante è spento, con il perché. Prova con un foglio di calcolo e Connetto lo rifiuta, dicendo che cosa serve; carica il PDF e registra. *(Fino alla 7l rifiutava anche le foto: dal 28/12/2026 vanno bene.)*
3. A Marta arriva il messaggio. Legge «Inviata», con «Vedi la contabile» e «Ricevuto». Paolo legge che conferma Marta, e non ha il pulsante.
4. Martedì 9 Marta guarda la contabile, preme «Ricevuto» per sbaglio e lo ferma con «Annulla», entro 8 secondi: la consegna è ancora «Inviata».
5. Mercoledì 10 vede i soldi sul conto e preme «Ricevuto»: «Consegnata, confermata da te il 10 febbraio». Luca non può aprire la contabile, nemmeno con l'indirizzo del file.

*Prove automatiche normali, non storie:* quelle di «Prove da scrivere prima del codice» nel ticket, più: Marta che ritira di persona lo stesso giorno del pagamento, che non riceve il secondo messaggio; i contanti da 5.000 € in su; la casa di una società (Via dei Glicini 8), dove ritira chi la rappresenta quel giorno o chi ha la sua delega; gli acconti; un incarico senza compenso trattenuto; una casa già attiva a cui manca la regola del compenso.

## Pezzo 7: Il bonifico con la contabile
**Da confermare** (25/12/2026): scritte dall'agente nel ticket [Revisione del bonifico con la contabile](../.scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md) e usate così finché l'utente non le guarda (autorizzazione del 25/12/2026, [PIANO.md](PIANO.md), «Regole di ogni pezzo», punto 5). IBAN, banche e contabili sono inventati. Lo stato d'inizio lo crea la prova: cambiare l'incarico di una casa attiva arriva con il pezzo 17-bis. *Dal 25/12/2026* con le dieci sessioni «Manca una parte» in «Oggi» e i «Bonifici attesi» passano al pezzo 9: cambiano il passo 4 della storia 2 e il passo 3 della storia 3. **Il 26/12/2026 l'utente ha approvato le dieci sessioni** (PRODUCT.md §12); **le storie restano da confermare,** compresa la 4, nuova. *Dalla 7e (26/12/2026)* nel browser sono provati, senza contabile, il passo 6 della storia 1, i passi 1 e 2 della storia 2 (del 4, ciò che legge Luca) e la prima metà del passo 5 della storia 4 (`app/e2e/pezzo-7-marta-ha-ricevuto.spec.ts`). *Dalla 7f (26/12/2026)* anche i passi 4 e 6 della storia 2 e la seconda metà del passo 5 della storia 4 (`app/e2e/pezzo-7-sara-scrive-per-marta.spec.ts`). *Dalla 7h (26/12/2026)* anche, con il PDF al posto della foto, i passi 4, 5 e 6 della storia 1 e il passo 3 della storia 2 (`app/e2e/pezzo-7-la-contabile-di-luca.spec.ts`); i passi 5 e 7 della storia 2 sono provati sul server (`app/tests/contabile-di-chi-abita.test.ts`). *Dalla 7k (27/12/2026)* il passo 3 della storia 1, con la foto del foglio storto sul tavolo e senza la cifra, che è della 7l (`app/e2e/pezzo-7-controlla-il-foglio.spec.ts`). *Dalla 7l (28/12/2026)* **la storia 1 è provata intera e di fila,** con la foto della bolletta scelta per sbaglio e la foto del foglio in cui Connetto trova la cifra (`app/e2e/pezzo-7-storia-1.spec.ts`); la 3 è intera dalla 7b (qui sotto). *Dalla 7m (28/12/2026)* **sono provate intere e di fila anche la 2 e la 4** (`app/e2e/pezzo-7-storia-2.spec.ts`, `app/e2e/pezzo-7-storia-4.spec.ts`).

### Storia 1. Luca paga sul conto di Marta, e la foto sbagliata non parte
*All'inizio* (lo crea la prova): Via dei Tigli 14, int. 3, Bologna, di Marta Ferri e Paolo Gentile; inquilini Luca Benassi e Anna Galli, 1.180 € più 95 € di oneri, «si paga entro il giorno 5». Nell'incarico, firmato da tutti e due, il canone si paga con bonifico sul conto di Marta, niente pagamenti parziali. Sara ha scritto l'IBAN di Marta con lei davanti. Marzo 2027 è da pagare; febbraio è pagato.
1. Martedì 2 marzo 2027 Luca, dal telefono, legge «Marzo: paghi entro venerdì 5», 1.275,00 €, e «Dove pagare: con bonifico a Marta Ferri» con intestatario, IBAN e causale. Tocca «Copia» accanto all'IBAN.
2. Mercoledì 3 fa il bonifico dalla sua banca e in Connetto preme «Carica la contabile». Sceglie per sbaglio la foto di una bolletta: legge «Hai scelto il file giusto? Non troviamo l'importo dell'affitto (1.275,00 €)…». Sceglie un altro file: della bolletta non resta niente, e a Marta non è arrivato niente.
3. Fotografa il foglio della banca, storto sul tavolo. «Controlla il foglio» gli mostra le linee sui bordi, lui preme «Raddrizza il foglio», e Connetto trova 1.275,00 €. Preme «Invia a Marta Ferri».
4. A Marta parte il messaggio «contabile da confermare», senza cifre. Luca legge «contabile da confermare» e che non deve fare altro. Anna e Paolo leggono che Luca ha mandato la contabile, senza poterla aprire; Paolo non ha «Ricevuto». Il mese non è pagato.
5. Luca si accorge che nella foto manca il fondo del foglio e preme «Sostituisci la contabile». A Marta non parte un secondo messaggio; lei apre solo la nuova. Quella di prima resta, e la aprono solo Luca e Sara.
6. Venerdì 5 Marta vede i soldi sul conto e preme «Ricevuto». Passati gli 8 secondi, Luca legge «Marzo è pagato» e che Marta l'ha confermato il 5 marzo; il messaggio «canone pagato» parte a tutti e due.
7. Non esiste una ricevuta di ƎE, il prossimo numero della serie è lo stesso di prima, e nella coda di Sara non c'è nessuna consegna da fare.

### Storia 2. È arrivato di meno, e il resto si conferma una volta sola
*All'inizio* (lo crea la prova): la casa della storia 1, con marzo pagato. Aprile 2027 è da pagare, 1.275,00 €. L'incarico non ammette i pagamenti parziali.
1. Venerdì 2 aprile 2027 Luca manda solo il canone, 1.180,00 €, senza caricare niente.
2. Mercoledì 7 Marta guarda il conto e preme «È arrivato di meno». Scrive 1.180,00: legge «mancano ancora 95,00 €» prima di confermare.
3. Mercoledì sera Luca carica la contabile di quei 1.180,00 €: nessun avviso, perché è la cifra del canone. Marta legge «Hai già confermato 1.180,00 € il 7 aprile: sono questi?» e sceglie «È quello che ho già confermato». Restano da pagare 95,00 €, non zero.
4. Luca riceve il messaggio e legge «Aprile: manca ancora una parte», 95,00 €, senza rimproveri, con di nuovo dove pagare. Sara trova i 95,00 € nella scheda della casa. A Luca non parte nessun sollecito.
5. Giovedì 8 Luca manda 95,00 € e carica la seconda contabile.
6. Lunedì 12 Marta telefona a Sara: «Sono arrivati». Sara apre «Soldi arrivati a Marta Ferri» e sceglie «Al telefono». Nello stesso istante Marta preme «Ricevuto» dal telefono. Tutte e due vedono i 1.180,00 € già scritti cinque giorni prima e rispondono «Sono altri soldi». Ne resta uno solo: chi arriva secondo legge chi ha già confermato, quando e quanto.
7. Aprile è pagato, in due parti, con due contabili. In agenzia per questa casa non si incassa niente, nemmeno un acconto: Connetto dice perché. *(Fino alla 7m: «un acconto in contanti resta rifiutato»; Connetto è più severo.)*

### Storia 3. Davide paga sul conto di ƎE, e mancano 10 euro
*Intera dal 26/12/2026* (`app/e2e/pezzo-7-bonifico-su-ee.spec.ts`): il passo 1, con intestatario, IBAN e causale, è arrivato con la 7d. *Il passo 1 della storia 1 e i passi 2 e 6 della storia 4 hanno già la loro prova* (`app/e2e/pezzo-7-dove-si-paga.spec.ts`).
*All'inizio* (lo crea la prova): Via dei Glicini 8, Bologna, della Glicini Immobiliare S.r.l., rappresentata da Andrea Conti; inquilino Davide Russo, 800 €, «si paga entro il giorno 5». Nell'incarico il canone si paga con bonifico sul conto di ƎE, niente pagamenti parziali, e il compenso si trattiene (5%, regola inventata). Marzo 2027 è da pagare.
1. Lunedì 1° marzo 2027 Davide legge «Dove pagare: con bonifico a ƎE», con intestatario, IBAN e causale, e «Se hai già fatto il bonifico non devi fare altro». Non c'è «Carica la contabile».
2. Martedì 2 fa il bonifico, ma scrive 790,00 €. Giovedì 4 i soldi sono sul conto di ƎE.
3. Venerdì 5 Sara guarda il conto della banca e cerca Davide per nome. In «Registra il bonifico» marzo è già spuntato; senza il giorno di arrivo il pulsante è spento, con il perché, e una data di domani è rifiutata. Scrive 790,00 € e 4 marzo.
4. Legge che mancheranno 10,00 € e registra, anche se l'incarico non ammette i parziali: i soldi sono già arrivati. Preme due volte e cade la rete: quando torna, il bonifico registrato è uno solo, con una ricevuta sola. La ricevuta dice «bonifico arrivato il 4 marzo 2027», registrato il 5, e il residuo.
5. Lunedì 8 Elena Riva rilegge il conto e vede gli stessi 790,00 €. Prova a registrarli: legge che Sara l'ha già fatto venerdì. Se fossero altri soldi dovrebbe dirlo lei, con «Sono altri soldi». Lascia stare.
6. Davide legge «Marzo: manca ancora una parte», 10,00 €. Andrea legge che 750,50 € lo aspettano in agenzia (790,00 € meno 39,50 €), con le regole del pezzo 6. Giulia Neri, che rappresentava la società prima, non vede niente.

### Storia 4. Un inquilino che non usa mai Connetto
*Scritta il 26/12/2026 per PRODUCT.md §7.13; provata di fila dal 28/12/2026 (`app/e2e/pezzo-7-storia-4.spec.ts`).*
*All'inizio* (lo crea la prova): tre case inventate, tutte affittate a Piero Sala: la prima si paga in agenzia, la seconda con bonifico sul conto di ƎE, la terza con bonifico sul conto di Marta Ferri, che la possiede. Di Piero Sara scrive solo nome, cognome e giorno d'ingresso: niente adesione, email o cellulare, e lui in agenzia non viene.
1. Le tre case si attivano lo stesso, e il mese si apre da solo.
2. Sara manda a Piero «Dove si paga» e l'informativa con una raccomandata, e segna «Comunicato in un altro modo», con il giorno. Resta scritto che l'ha fatto lei, e non «al banco».
3. Per la prima casa un parente di Piero porta i contanti: ricevuta, consegna, e il proprietario legge tutto.
4. Per la seconda Sara registra il bonifico arrivato sul conto di ƎE.
5. Per la terza passa la scadenza: Marta trova «Ricevuto» nella sua casa (ne ha una sola; con più case è anche in «Da fare»), senza nessuna contabile, e conferma. Il mese dopo non preme niente: passa in agenzia e mostra a Sara l'estratto del suo conto, e Sara chiude il mese. Marta legge «confermato da ƎE, visto l'estratto conto», con il giorno dell'accredito, e che cosa fare se non le risulta.
6. Il conto di Marta cambia. Nella scheda della casa resta scritto che Piero deve ancora ricevere il foglio nuovo; Sara glielo rimanda e lo segna.
7. Connetto non ha mandato nessun messaggio a Piero, non è uscito nessun errore, e nessun passaggio ha aspettato lui.

*Prove automatiche normali, non storie:* quelle di «Prove da scrivere prima del codice» nel ticket, più, dal 26/12/2026: Luca mostra la contabile ad Anna e poi la toglie; Paolo non apre la contabile di ƎE nemmeno con l'indirizzo scritto a mano; un IBAN senza la base della verifica rifiutato anche dal database; il conto che cambia fa tornare da consegnare «Dove si paga» in ogni casa che paga lì, e solo in quelle; la stessa cifra scritta due volte con giorni d'arrivo diversi fa la domanda.
