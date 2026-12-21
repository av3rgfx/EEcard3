# Pezzo 3, «In agenzia con la proprietaria»: revisione dell'esperienza e storie di prova

Type: revisione (scheda di revisione e «prima e dopo»)
Status: open
Piano: [docs/PIANO.md](../../docs/PIANO.md), riga del pezzo 3 e «Regole di ogni pezzo», punto 2. Regole di partenza: PRODUCT.md §10.2 (incontro al banco, casa attiva), §10.7, §12 del 20/10/2026 («Chi vende l'adesione del proprietario») e del 20/12/2026 («La casa intestata a una società»); DESIGN.md, «Spazio dell'operatore», «Al banco» e «Attivazione» (27/10/2026) e «La casa di una società»; ARCHITECTURE.md, «Dati e permessi», «Accesso», «Esiti» delle sessioni 2b e 2-bis c.

Aperta il 21/12/2026. Parere esperto dell'agente, non un'evidenza con persone. Fonti lette: le righe dei pezzi 2, 2-bis e 3 del piano; STATUS.md, «Ciò che resta fuori dal pezzo 2-bis» e «dal pezzo 2»; il ticket [La casa intestata a una società](../proposte-collaboratore-20-dicembre/issues/01-casa-di-una-societa.md) («Da riprendere») e la riga «in agenzia i clienti firmano quasi sempre» della [restituzione della registrazione 25](../proposte-collaboratore-20-dicembre/restituzione.md); la scheda della tappa 2 nel ticket [Pagina del pacchetto: telaio, operatore e ricevute](../design-percorso-1/issues/22-pacchetto-operatore-ricevute.md); `app/src/lavoro/case.server.ts` (solo letto, per «casa già attiva»). Solo dati inventati; nessun codice dell'app.

Persone e dati inventati: Sara Bianchi (operatrice di ƎE, agenzia in Via dell'Indipendenza 21); **Via del Pratello 12, int. 2, Bologna**, creata nella storia 1 del pezzo 2: proprietari **Marta Ferri** e **Paolo Gentile** (già proprietari di Via dei Tigli 14, con l'account), inquilina **Chiara Monti** (senza account), locazione dal 1° febbraio 2027, 850 € più 60 € di oneri; **Via dei Glicini 8, Bologna**, della **Glicini Immobiliare S.r.l.** (partita IVA 01234565008, inventata), rappresentata da **Andrea Conti** dal 15 gennaio 2027 (visura camerale del 18 gennaio), prima da Giulia Neri; inquilino **Davide Russo**, 800 € al mese. Ora di esempio: giovedì 21 gennaio 2027, 10:15.

**Cosa costruisce il pezzo** (PRODUCT.md §10.2, punti 2 e 3): al banco il proprietario firma l'incarico di gestione, con i suoi dati, e su un foglio separato le condizioni dell'adesione; riceve l'informativa; ottiene l'accesso con l'email o il cellulare verificati. La casa è **attiva** con incarico e adesione del proprietario, e da quel giorno la vedono i clienti (§10.7, 19/12/2026). Per una società firma il suo rappresentante (20/12/2026).

## Scheda 1. Marta firma l'incarico al banco

- **Passi oggi (pezzi 2 e 2-bis, costruiti):** la scheda della casa dice «Per attivarla mancano 2 cose», incarico e adesione, con «Apri «Al banco» di Marta Ferri», che apre la pagina della prima proprietaria (scelta J del pezzo 2). Lì ci sono le carte «Case», «Accesso», «Cosa vede Marta in Connetto» e «Modifiche»; niente incarico. La colonna `casa.attiva_dal` esiste ma nessuna pagina la scrive.
- **Design già approvato** (27/10/2026): «Al banco» numera le cose da chiudere nell'ordine della visita (incarico, adesione, informativa, accesso, tessera fisica) con «Adesso:» in cima; la riga dell'incarico chiede i sei dati (termine di consegna, pagamenti parziali, compenso di ƎE, dove paga l'inquilino, a chi si consegna, numero visibile all'inquilino), poi «Stampa l'incarico»; si firma il foglio stampato da Connetto; dopo le due firme «Via dei Tigli 14 è attiva».
- **Cosa deve sapere Sara:** cosa manca e in che ordine; i dati che Marta sceglie; chi deve firmare; quando la casa diventa attiva.
- **Dove può sbagliare:**
  - **foglio e dati diversi:** stampa, poi cambia un dato (il termine da 10 a 15 giorni) e Marta ha firmato il foglio vecchio. → Scelta D.
  - **stampa con un dato mancante** (a chi si consegna): il foglio firmato è incompleto. → Scelta A.
  - **firma di una sola proprietaria** con due proprietari: Paolo si trova la casa affidata, e il canone consegnato a Marta, senza aver firmato niente. → Proposta 1.
  - **segna «Firmato» per la persona sbagliata** (Paolo invece di Marta). → Scelta J: «Firmato» sta nell'«Al banco» di chi firma, con il suo nome nel pulsante.
  - **data della firma:** il foglio firmato a casa torna in agenzia due giorni dopo. → Scelta C.
- **Cosa si può togliere o anticipare:** la scansione del foglio firmato arriva con i documenti della casa (pezzo 12, decisione del 19/12/2026); la tessera fisica con il pezzo 16; la preferenza della consegna si segna qui, il suo «Cambia» arriva con la consegna (pezzo 6).

## Scheda 2. Più proprietari e il momento dell'attivazione

- **Oggi:** «Al banco» c'è solo per il primo proprietario (punto aperto del pezzo 2). PRODUCT.md §10.2 parla del proprietario al singolare; §10.6 (D6) dice che l'incarico indica **una persona sola** a cui si consegna il canone e che conferma consegne e bonifici.
- **Il punto da decidere:** con Marta e Paolo, chi firma l'incarico e quando la casa si attiva. → **Proposta 1.** L'adesione: per §10.2, punto 3, basta quella di un proprietario («Le altre persone possono aderire quando vogliono»).
- **«Casa già attiva» letta prima della transazione** (revisione di sicurezza del pezzo 2): `aggiungiAllaCasa`, `aggiungiPersonaNuova` e `salvaLocazione` chiedono se la casa è attiva **prima** di aprire la transazione (`casaDellAgenzia` in `app/src/lavoro/case.server.ts`). Con l'attivazione, un proprietario aggiunto nello stesso istante dell'ultima firma potrebbe entrare in una casa già attiva senza aver firmato. → Scelta E.
- **«In agenzia i clienti firmano quasi sempre»** (collaboratore, registrazione 25): sostiene la firma su carta al banco, senza firma a distanza (ARCHITECTURE.md: nessun fornitore di firma nel pilota). Il caso raro: un proprietario che non passa firma il foglio a casa e lo fa riportare. → Scelta C.

## Scheda 3. Adesione, informativa e accesso

- **Oggi:** niente adesione né informativa in Connetto; la pagina di una persona senza account dice «L'account nasce al banco, con l'email o il cellulare verificati e un documento d'identità.» senza un comando. Il cambio di email e cellulare al banco (1.4d) c'è già: codice al recapito nuovo, letto all'operatore.
- **Regola già decisa, applicata:** l'adesione è **una per persona e per ruolo** (ARCHITECTURE.md, «Dati e permessi»: «adesioni, una per ruolo») e vale per tutte le sue case (DESIGN.md, «Profilo», 30/10/2026: «Vale per le tue 2 case · una tessera sola»; PRODUCT.md §10.8, 30/10/2026). Marta e Paolo, già proprietari aderenti di Via dei Tigli 14, **non firmano un'altra adesione** per Via del Pratello 12: per loro manca solo l'incarico. Se il prezzo sarà «per casa» (ticket [Prezzo e condizioni dell'adesione](../controllo-a/issues/10-prezzo-condizioni-adesione.md), aperto), alla casa in più servirà il loro sì alla quota in più: si decide con il prezzo.
- **Dove può sbagliare:**
  - **adesione firmata due volte** dalla stessa persona: due quote, due tessere. → Scelta F.
  - **account creato con l'email sbagliata** («andrea.conti@esempio.it» scritto «andrea.cont@…»): il codice non arriva e Andrea aspetta. → Scelta H: l'account nasce solo con il codice giusto, letto da Andrea.
  - **«Adesione attiva» a chi non ha ancora un recapito:** l'email non ha dove andare. → Scelta I.
- **Cosa si può togliere o anticipare:** prezzo, periodo, rinnovo e testo delle condizioni restano «da definire» sul foglio (decisione dell'utente e parere legale, prima del pilota); l'incasso della quota non è nel pezzo; il benvenuto, il link «Ciao Marta, manca un passo» e la tessera digitale arrivano con il pezzo 4.

## Scheda 4. La casa di una società al banco

- **Oggi (2-bis):** «Apri «Al banco» di Glicini Immobiliare S.r.l.» apre la pagina della società. Il rappresentante ha la sua pagina di persona, con il suo accesso; la rappresentanza ha le date e il documento controllato.
- **Già deciso** (PRODUCT.md §10.2 e §12, 20/12/2026): firma il rappresentante, per la società; la proprietaria resta la società; ƎE fattura la quota alla società (20/10/2026).
- **Dove può sbagliare:**
  - **firma chi non rappresenta più la società:** Giulia Neri passa il 22 gennaio e dice di firmare per la Glicini. → Scelta M.
  - **adesione intestata ad Andrea** invece che alla Glicini: la quota fatturata alla persona sbagliata, e l'adesione che se ne va con lui. → Scelta F.
  - **due pagine per una visita:** firme nella pagina della società, accesso nella pagina di Andrea. → **Proposta 2.**
  - **la società senza rappresentante oggi** («Non la rappresenta più» senza un nuovo): nessuno può firmare. → Proposta 2.
- **Fatti chiesti al collaboratore** (PRODUCT.md §10.10, 20/12/2026): quante case gestite hanno un proprietario o un inquilino società; chi fattura la quota dell'adesione, ƎE o il collaboratore. **Al 21/12/2026 non sono arrivati.** La revisione va avanti: il numero delle società non cambia il pezzo (le società sono già costruite); chi vende l'adesione resta ƎE (§12, 20/10/2026) e il suo nome sul foglio sta in un posto solo, così se cambiasse cambia solo il foglio, come dice già la decisione.

## Scheda 5. L'inquilino al banco

- **Oggi:** nessuna parte del piano dice dove l'inquilino di una casa nuova riceve al banco «dove si paga», l'informativa e, se la vuole, l'adesione gratuita con l'account (PRODUCT.md §10.2, punto 2). «Al banco» per lui prevede le stesse righe: adesione, informativa, luogo del pagamento, accesso (DESIGN.md, «Al banco»).
- **Dove può sbagliare:** Chiara non riceve per iscritto dove pagare e porta il canone dove pagava prima; la casa aspetta Chiara, mentre per §10.2 parte anche senza la sua adesione (D4).
- **Il punto da decidere:** se l'inquilino al banco sta in questo pezzo. → **Proposta 3.**

## Scheda 6. Dopo l'attivazione

- **Cosa cambia da sé:** il guardiano legge già `attiva_dal` (sessione 2b): dal giorno dell'attivazione proprietari e inquilini con un account vedono la casa secondo §10.7; la casa esce dalle «Attivazioni da completare»; «Cosa vede … in Connetto» passa da «La vedrà dall'attivazione» a ciò che vede.
- **Una casa attiva non si cambia** dalla scheda (decisione del 20/12/2026, sessione 2b): niente proprietari o inquilini in più, niente locazione cambiata. Con l'incarico si aggiunge: dalla prima firma i suoi dati non si cambiano (scelta D). **Oggi nel piano non c'è un pezzo** per un proprietario o un inquilino in più su una casa attiva, per la vendita (§10.8, 7/11/2026) né per un incarico cambiato. → **Proposta 4.**
- **Vista solo con l'adesione** (PRODUCT.md §10.8, D28: chi disdice l'adesione non vede più la casa): il guardiano oggi non guarda l'adesione. Nel pezzo resta così (scelta L).

## Proposte (una alla volta, come «prima e dopo»)

1. **Più proprietari: chi firma l'incarico** (scheda 2).
2. **«Al banco» per una società** (scheda 4).
3. **L'inquilino al banco in questo pezzo** (scheda 5).
4. **I cambi di una casa attiva: dove vanno nel piano** (scheda 6).

## Scelte dell'agente (reversibili, nessun cambio di design)

- **A. I dati dell'incarico** (i sei del design approvato) e la data: termine di consegna come «entro N giorni dall'incasso» (forma da verificare con il collaboratore di ƎE, che deve ancora dire il termine, §10.10); pagamenti parziali sì o no; compenso trattenuto sì o no; dove paga l'inquilino (in agenzia, bonifico a ƎE, bonifico al proprietario); a chi si consegna, uno dei proprietari o la società (solo se il denaro passa da ƎE); numero visibile all'inquilino, solo con il bonifico al proprietario. Insieme, fuori dall'incarico, la preferenza della consegna, «in agenzia» o «con bonifico» (§10.3). «Stampa l'incarico» resta spento con il perché finché manca un dato.
- **B. I fogli da stampare** (incarico, adesione e, con la proposta 3, «Dove si paga»): una pagina A4 stampata dal browser, con ƎE in testa, la casa, le parti (per la società ragione sociale, partita IVA e chi la rappresenta), i dati, la versione e una riga di firma per firmatario; al posto dei testi non ancora scritti, «Testo in attesa del parere legale» e, per l'adesione, prezzo e periodo «da definire». Nessun PDF conservato: il foglio vero è quello firmato, la cui scansione arriva con il pezzo 12. Typst arriva con la ricevuta (pezzo 5), che invece si conserva e non si rifà mai.
- **C. «Firmato»** (e la delega, proposta 1) lo segna l'operatore dopo la firma sul foglio, con il giorno della firma (oggi, oppure il giorno scritto sul foglio che torna firmato da casa, mai dopo oggi) e la fonte «banco»; per un foglio portato da un altro, chi l'ha portato. Nessuna firma dentro la pagina. **Delega** (proposta 1): nell'«Al banco» di chi firma, «Firma anche per Paolo Gentile, con una delega scritta», con la data della delega e la spunta «delega controllata»; vale per l'incarico di quella casa, in quella versione; il file della delega arriva con i documenti (pezzo 12), come la visura del rappresentante. Il foglio stampato dice «Paolo Gentile, per delega a Marta Ferri del …».
- **D. Versioni dell'incarico:** prima di ogni firma i dati si cambiano liberamente (nessun cliente vede la casa); dalla prima firma sono bloccati, e un cambio è una versione nuova da firmare di nuovo per tutti. Ogni versione resta, con chi e quando (§7.3).
- **E. L'attivazione nella stessa transazione dell'ultima firma che manca**, come già scritto in ARCHITECTURE.md («Esiti della sessione 2b»): la transazione blocca la riga della casa (`for update`), controlla le firme e l'adesione che servono e scrive `attiva_dal` con il fatto «casa attivata» nel quaderno. Aggiunte di persone e salvataggio della locazione leggono «casa attiva» **dentro** la loro transazione, con lo stesso blocco: un proprietario aggiunto nello stesso istante entra prima, e allora la sua firma manca e la casa non si attiva, oppure è rifiutato. Prova con due richieste insieme, vista rossa prima. Chiude il punto aperto del pezzo 2.
- **F. Adesione:** una per persona e per ruolo, con il giorno della firma; chi l'ha già la usa per la casa nuova (scheda 3). Per una società l'adesione è della società, firmata dal rappresentante, e resta valida quando il rappresentante cambia; lo stesso per l'incarico. Una seconda adesione nello stesso ruolo è rifiutata dal database.
- **G. Informativa:** «Consegnata il …» per persona, una volta sola per tutte le sue case; testo in attesa del parere privacy.
- **H. Account al banco:** nella carta «Accesso» della persona senza account, «Crea l'account»: documento d'identità controllato, email o cellulare, codice al recapito nuovo letto dalla persona a Sara, come il cambio al banco della 1.4d. L'account nasce solo con il codice giusto e solo per una persona dell'agenzia. Poi la persona entra con il codice dalla pagina d'accesso.
- **I. Messaggio «Adesione attiva»** (§10.5) al finto servizio, quando ci sono l'adesione e un recapito verificato, anche se l'account nasce dopo la firma; testo dell'agente in attesa come gli altri. La tessera digitale nel messaggio arriva con il pezzo 4.
- **J. «Al banco» è la pagina della persona** (scelta J del pezzo 2): in cima, solo finché c'è una casa da attivare, «Da chiudere con Marta per Via del Pratello 12», numerato, con «Adesso:»; ciò che c'è già è spuntato («Adesione da proprietaria: attiva dal …, vale anche per questa casa»). «Firmato da Marta Ferri» sta solo nel suo «Al banco». Nella scheda della casa un «Apri «Al banco» di …» per ogni persona che deve ancora firmare: chiude «Al banco» solo per il primo proprietario.
- **K. Coda e quaderno:** «Via del Pratello 12 · manca la firma di Paolo Gentile», «… · manca l'adesione della proprietà»; fatti nuovi «Incarico firmato», «Adesione firmata», «Informativa consegnata», «Account creato», «Casa attivata», che contano in «registrato oggi».
- **L. Guardiano invariato:** i clienti vedono la casa dal giorno di `attiva_dal`, come oggi. «Vista solo con l'adesione» arriva con la disdetta (pezzo 15), quando un'adesione può finire; fino ad allora un proprietario senza adesione ma con un account per un altro ruolo vedrebbe la casa (caso raro, la casa è sua).
- **M. Firma per la società:** si registra solo se chi firma la rappresenta **il giorno della firma**, controllato sul server nella stessa transazione, con il blocco della società già usato dal cambio di rappresentante; il foglio dice «rappresentata da Andrea Conti, controllato su visura camerale del 18/01/2027». Giulia, che non la rappresenta più, non può firmare.
- **N. A chi si consegna, per la società:** la società; il suo rappresentante di oggi firma la consegna in contanti e preme «Ricevuto» (pezzi 6 e 7). Il conto per i bonifici (IBAN) non entra nel pezzo.
- **O. Velocità:** pagina della persona e scheda della casa restano nei loro tetti; se a una pagina che c'è serve una richiesta in più, decide l'utente, come nei pezzi prima.
- **P. Dati dell'ambiente e dati grandi:** Via dei Tigli 14 con l'incarico firmato da Marta e Paolo (Marta indicata) e le adesioni di chi ha un account; nei dati grandi incarichi e adesioni per le case attive.
- **Q. Testi senza genere** dove la forma della persona non è nota, come nei pezzi 2 e 2-bis.

## Fatti da verificare e dati mancanti

- **Dal collaboratore di ƎE** (§10.10): quante case con una società; chi fattura l'adesione; il termine di consegna e i pagamenti parziali al banco. Non arrivati al 21/12/2026 (scheda 4).
- **Pareri, prima del pilota e non prima del pezzo:** testo dell'incarico, delle condizioni dell'adesione e della comunicazione del luogo del pagamento (legale); se basta la firma di un solo proprietario (legale, con la proposta 1); informativa (privacy).
- **Decisione dell'utente, prima del pilota:** prezzo, periodo e rinnovo dell'adesione, e se si paga per casa o per proprietario (ticket aperto).
- **Conto per i bonifici** (IBAN di ƎE o del proprietario) sul foglio «Dove si paga»: non è un dato di Connetto oggi.

## Storie di prova proposte

Riscritte con le risposte alle quattro proposte; da approvare.

**Storia 1. Marta e Paolo firmano l'incarico di Via del Pratello 12, e Chiara passa dopo**
*All'inizio* (lo crea la prova): Via del Pratello 12, int. 2, Bologna, non ancora attiva, di Marta Ferri e Paolo Gentile, con Chiara Monti inquilina e la locazione dal 1° febbraio 2027 (850 € più 60 € di oneri), come alla fine della storia 1 del pezzo 2. Marta e Paolo hanno l'account e l'adesione da proprietari per Via dei Tigli 14; Chiara non ha un account.
1. Giovedì 21 gennaio 2027, ore 10:15. Marta passa in agenzia. Sara scrive «pratello» e apre la scheda: manca l'incarico di gestione, da firmare da Marta Ferri e Paolo Gentile; l'adesione della proprietà c'è già. Preme «Apri «Al banco» di Marta Ferri».
2. In cima «Adesso: 1. Incarico di gestione per Via del Pratello 12»; adesione, informativa e accesso sono già spuntati, con «Adesione da proprietaria: attiva dal …, vale anche per questa casa».
3. Con Marta scrive i dati: consegna entro 10 giorni dall'incasso, niente pagamenti parziali, compenso trattenuto, l'inquilina paga in agenzia, il canone si consegna a Marta, che lo ritira in agenzia. Dimentica a chi si consegna: «Stampa l'incarico» resta spento e dice perché. Lo sceglie.
4. Stampa il foglio, con una riga di firma per Marta e una per Paolo. Marta firma; Sara segna «Firmato da Marta Ferri». La scheda e la coda dicono «manca la firma di Paolo Gentile»; la casa resta «Non ancora attiva» e i dati dell'incarico non si cambiano più.
5. Marta, dal telefono, non vede ancora Via del Pratello 12.
6. Lunedì 25 gennaio, ore 9:30, passa Paolo. Dalla scheda Sara apre «Al banco» di Paolo Gentile, gli fa firmare lo stesso foglio e segna «Firmato da Paolo Gentile». In cima: «Via del Pratello 12 è attiva». La casa esce dalla coda; in «Registrato oggi» ci sono «Incarico firmato» e «Casa attivata».
7. Marta e Paolo entrano: vedono Via del Pratello 12, con il contratto e l'incarico.
8. Venerdì 29 gennaio passa Chiara, che ha solo il cellulare. Nel suo «Al banco» Sara stampa «Dove si paga»: in agenzia, Via dell'Indipendenza 21, solo contanti. Le consegna l'informativa; Chiara sceglie l'adesione gratuita e firma il foglio.
9. «Crea l'account»: Sara spunta la carta d'identità e scrive il numero di Chiara; Chiara legge il codice arrivato per SMS e Sara lo scrive. Arriva l'SMS «Adesione attiva». Chiara entra con un codice e vede la sua casa, senza l'incarico.

**Storia 2. Andrea Conti firma per la Glicini Immobiliare**
*All'inizio* (lo crea la prova): Via dei Glicini 8, Bologna, non ancora attiva, della Glicini Immobiliare S.r.l., rappresentata da Andrea Conti dal 15 gennaio 2027 (visura camerale del 18 gennaio), prima da Giulia Neri; inquilino Davide Russo, locazione dal 1° febbraio 2027 a 800 €. Andrea non ha un account.
1. Venerdì 22 gennaio 2027, ore 11:00. Andrea passa in agenzia. Sara scrive «glicini», apre la scheda della casa e preme «Apri «Al banco» di Andrea Conti · per Glicini Immobiliare S.r.l.».
2. Nel gruppo «Per Glicini Immobiliare S.r.l. · firmi come rappresentante, controllato su visura camerale del 18/01/2027», in cima «Adesso: 1. Incarico di gestione per Via dei Glicini 8».
3. I dati: l'inquilino paga con bonifico sul conto di ƎE, il canone si consegna alla Glicini con bonifico. Il foglio stampato è intestato alla Glicini, con la partita IVA e «rappresentata da Andrea Conti». Andrea firma, Sara segna.
4. «Adesso: 2. Adesione di Glicini Immobiliare S.r.l.»: Sara stampa il foglio dell'adesione, separato dall'incarico e intestato alla società; Andrea firma, Sara segna. In cima: «Via dei Glicini 8 è attiva».
5. Sara consegna ad Andrea l'informativa. «Crea l'account»: spunta la sua carta d'identità e scrive andrea.conti@esempio.it; Andrea legge il codice arrivato per email e Sara lo scrive. All'email arriva «Adesione attiva».
6. Andrea entra con il codice: vede Via dei Glicini 8 «per Glicini Immobiliare S.r.l.» e i dati della società.
7. Nella pagina della Glicini Sara legge «Adesione: attiva dal 22 gennaio 2027 · firmata da Andrea Conti».

*Prove automatiche normali, non storie:* Marta firma anche per Paolo con la sua delega, e la casa si attiva giovedì; Giulia Neri non firma per la Glicini; un proprietario aggiunto nello stesso istante dell'ultima firma; «Stampa l'incarico» con un dato mancante; i dati cambiati dopo la prima firma; una società senza rappresentante; «Dove si paga» prima dell'incarico firmato; l'inquilino che non aderisce (la casa resta attiva, nessun account); una persona di un'altra agenzia; una seconda adesione nello stesso ruolo.

## Divisione del pezzo (proposta dell'agente, da confermare con le risposte)

- **3a, «Al banco» e l'incarico:** la carta «Da chiudere con …», i dati dell'incarico, il foglio da stampare, «Firmato» per ciascun firmatario (anche il rappresentante), le versioni bloccate dalla prima firma, un «Apri «Al banco»» per chi deve firmare.
- **3b, adesione e attivazione:** adesione e informativa, l'attivazione nella transazione dell'ultima firma con il blocco della casa (chiude «casa già attiva» letta prima), coda e quaderno, «Adesione attiva» al finto servizio; con `sentry-security-review`, perché da lì i clienti vedono la casa e un rappresentante firma per una società.
- **3c, l'account al banco** (e, con la proposta 3, l'inquilino): «Crea l'account» con il documento e il codice letto; con `sentry-security-review`, perché tocca l'accesso già finito: la proposta la unisce l'utente.
- **3d, fine del pezzo e resoconto.**

## Da riprendere nelle revisioni dei pezzi che lo toccano

Pezzo 4: benvenuto, link «manca un passo» e tessera digitale dopo l'adesione; la forma con cui Connetto scrive a una società. Pezzo 6: «Cambia» della preferenza della consegna; consegna alla società. Pezzo 12: scansione dei fogli firmati e del documento d'identità. Pezzo 15: vista solo con l'adesione (D28). Pezzo 16: tessera fisica.

## Risposta (Answer)

## Commenti (Comments)

- 21/12/2026, agente: schede scritte; proposte da portare all'utente una alla volta, in chat.
- 21/12/2026, **proposta 1, più proprietari: A con l'eccezione di C** (scelta dell'utente: «firmano tutti i proprietari, la casa si attiva con l'ultima firma, a meno che un proprietario non abbia la delega»). L'incarico lo firmano tutti i proprietari, e la casa si attiva con l'ultima firma che manca (con l'adesione di almeno un proprietario, §10.2, punto 3). Chi ha una delega scritta di un altro proprietario firma anche per lui: Sara segna la delega, controllata sul foglio, e la firma vale per tutti e due. Chi non passa può anche firmare il foglio a casa e farlo riportare. Esempio: Marta firma giovedì 21 gennaio; senza delega la casa aspetta Paolo, che firma lunedì 25; con la delega di Paolo, Marta firma per tutti e due e la casa si attiva giovedì. Testo della delega e se basti la firma di uno solo: parere legale, insieme al testo dell'incarico. *Scartate:* B, basta la firma di chi passa (Paolo si troverebbe la casa affidata, e il canone indicato a un altro, senza averlo firmato); C da sola, sempre una firma con le deleghe degli altri (un foglio in più anche quando i proprietari passano).
- 21/12/2026, **proposta 2, «Al banco» per una società: A, nell'«Al banco» del rappresentante** (scelta dell'utente, sulla raccomandazione). Nella scheda della casa «Apri «Al banco» di Andrea Conti · per Glicini Immobiliare S.r.l.»; nella pagina di Andrea il gruppo «Per Glicini Immobiliare S.r.l. · firmi come rappresentante, controllato su visura camerale del 18/01/2027» con incarico e adesione della società, e sotto le cose sue (informativa, account). Una visita, una pagina: quella di chi è al banco. Senza un rappresentante oggi, la scheda dice «Glicini Immobiliare S.r.l. non ha un rappresentante oggi: aggiungilo nella sua pagina»; chi non la rappresenta più il giorno della firma non firma (scelta M). Incarico e adesione restano della società, anche quando il rappresentante cambia. *Scartata:* B, le firme nella pagina della società (due pagine per una visita, con l'account del rappresentante nell'altra).
- 21/12/2026, **proposta 3, l'inquilino al banco: A, in questo pezzo** (scelta dell'utente, sulla raccomandazione). Nell'«Al banco» dell'inquilino: «Dove si paga» stampato, preso dall'incarico firmato (per Via del Pratello 12 «in agenzia, Via dell'Indipendenza 21, solo contanti»), l'informativa, l'adesione gratuita se la vuole e l'account, anche con il solo cellulare. Si costruisce con l'account al banco, nella stessa sessione. La casa non aspetta l'inquilino (D4). *Scartata:* B, l'inquilino al banco con il pezzo 4 o 5 (li allunga, e fino ad allora gli inquilini delle case nuove non hanno account né «Dove si paga»).
- 21/12/2026, **proposta 4, i cambi di una casa attiva: A, un pezzo nuovo dopo il pezzo 17** (scelta dell'utente, sulla raccomandazione). Pezzo «Cambi di una casa attiva», dopo il pezzo 17 e prima della prova completa: proprietario o inquilino in più o in meno, anche la vendita (§10.8, 7/11/2026); locazione nuova dopo la fine; incarico cambiato, da firmare di nuovo; ogni cambio con le versioni e i fatti nel quaderno; chi entra come proprietario vede la casa solo dopo aver firmato l'incarico. *Motivo:* si costruisce una volta, con denaro, canone a versioni e fine della locazione già fatti; nel cantiere non ci sono case vere da cambiare. *Scartate:* B, subito dopo il pezzo 3 (i legami con il denaro si rifarebbero in ogni pezzo dopo); C, lasciarlo fuori dal piano (un buco da ricordare prima del pilota).
