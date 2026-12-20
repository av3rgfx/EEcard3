# Pezzo 2-bis, «La casa di una società»: revisione dell'esperienza e storie di prova

Type: revisione (scheda di revisione e «prima e dopo»)
Status: resolved
Piano: [docs/PIANO.md](../../docs/PIANO.md), riga del pezzo 2-bis e «Regole di ogni pezzo», punto 2. Decisione di partenza: ticket [La casa intestata a una società](../proposte-collaboratore-20-dicembre/issues/01-casa-di-una-societa.md) (scelta C dell'utente, 20/12/2026), PRODUCT.md §4, §10.2, §10.7 e §12 del 20/12/2026, GLOSSARY.md «Rapporto con la casa» e «Rappresentante della società».

Aperta il 20/12/2026. Parere esperto dell'agente, non un'evidenza con persone. Fonti lette: le righe dei pezzi 1.5, 2 e 3 del piano; ARCHITECTURE.md «Dati e permessi», «Esiti della sessione 1.5», «Esiti» delle sessioni 2a, 2b, 2c e della fine del pezzo 2; DESIGN.md «Spazio dell'operatore» («Attivazione», «Al banco») e «Richieste del collaboratore di ƎE», «Schermate» (testi delle sessioni 2a–2d); le pagine di lavoro com'erano a fine pezzo 2 (`app/src/guardiano/`, `app/src/db/schema.ts`), solo lette. Solo dati inventati; nessun codice dell'app.

Persone e dati inventati: Sara Bianchi (operatrice di ƎE); **Glicini Immobiliare S.r.l.**, partita IVA 01234565008 (inventata: il codice d'ufficio «500» non esiste, quindi non è di nessuno), sede in Via Riva di Reno 40, Bologna, proprietaria di **Via dei Glicini 8, Bologna**; **Giulia Neri**, amministratrice della società dal 1/3/2026; **Andrea Conti**, nuovo amministratore dal 15/1/2027; **Davide Russo**, inquilino di Via dei Glicini 8 a 800 € al mese. Le sette persone di Via dei Tigli 14 restano quelle dell'ambiente di prova. Ora di esempio: lunedì 18 gennaio 2027, 9:10.

**Cosa costruisce il pezzo** (PRODUCT.md §10.2 e §10.7, 20/12/2026): proprietario o inquilino può essere una società, con ragione sociale, partita IVA e sede; agisce il suo rappresentante, controllato dall'operatore su un documento, che entra con il suo accesso e vede ciò che vedrebbe la società finché la rappresenta; il cambio resta nello storico; regime fiscale «società», senza cedolare. Estende pezzi già finiti: il guardiano con la tabella di §10.7 (1.5) e la pagina della persona (2a), oltre alla scheda della casa, alla ricerca e alla coda del pezzo 2.

## Scheda 1. Sara inserisce una casa di una società

- **Passi oggi (pezzo 2, costruito):** «Nuova casa» con l'indirizzo → la scheda vuota con «Per attivarla mancano 2 cose» → «Aggiungi un proprietario» cerca fra le persone dell'agenzia → «Non c'è? Aggiungi una persona nuova», con nome e cognome e il controllo degli omonimi → nel foglio della locazione il regime di ciascun proprietario, «Cedolare secca», «Ordinario» o «Da inserire».
- **Cosa deve sapere:** chi è il proprietario davvero (dal contratto e dalla visura catastale), cioè la società e non chi firma; ragione sociale, partita IVA e sede; chi rappresenta la società e su quale documento lo ha controllato.
- **Dove può sbagliare:**
  - **mette come proprietaria Giulia Neri**, che firma per la società: un dato falso (PRODUCT.md §7.8); Giulia vedrebbe la casa anche dopo aver lasciato la società, e la cedolare resterebbe sceglibile. → Proposte 1 e 5.
  - **la società è già in Connetto** per un'altra casa (un'immobiliare ne ha spesso più d'una): una seconda scheda della stessa società, con il rappresentante da cambiare due volte. → Proposta 1.
  - **partita IVA scritta male** (una cifra sbagliata, uno spazio, «IT» davanti). → Scelta dell'agente A.
  - **nome scritto in modi diversi** («Glicini Immobiliare srl», «GLICINI IMMOBILIARE S.R.L.»). → Scelta A e proposta 4.
  - **ditta individuale:** il titolare è una persona; se la casa è dell'impresa, la cedolare non vale (da verificare con il commercialista). → «Fatti da verificare».
- **Cosa si può togliere o anticipare:** il file della visura arriva con i documenti (pezzo 12): nel pezzo si scrive solo su quale documento e di che data; incarico e adesione firmati dal rappresentante sono del pezzo 3.

## Scheda 2. Il rappresentante e il suo cambio

- **Passi oggi:** non c'è. Una persona ha solo rapporti suoi (proprietà, inquilino); niente dice «Giulia agisce per la Glicini».
- **Cosa deve sapere:** chi rappresenta la società oggi, da quando e su quale documento; quando cambia, da che giorno.
- **Dove può sbagliare:**
  - **non toglie il rappresentante di prima:** Giulia, uscita dalla società, continuerebbe a vedere contratto, canoni e consegne della Glicini. → Proposta 2.
  - **scrive la data di oggi invece di quella del documento:** lo storico direbbe il falso, e Giulia vedrebbe ancora per i giorni in mezzo. → Scelta D.
  - **un rappresentante non controllato** («sono io che firmo per la società»). → Scelta C.
  - **per un po' nessun rappresentante** (la società dice che Giulia è uscita, il nuovo non c'è ancora). → Scelta D.
  - **due amministratori insieme**, ciascuno con la firma. → Proposta 2.
- **Cosa si può togliere o anticipare:** nessun messaggio per il cambio (scelta F); le firme per la società nel pezzo 3.

## Scheda 3. Cosa vede chi: guardiano e tabella di §10.7

- **Oggi nell'app (1.5, 2a, 2b):** il permesso nasce dai rapporti della persona con la casa, proprietà e inquilino, con le date, e solo con la casa attiva; «Cosa vede … in Connetto» viene dalla stessa tabella; la prova delle sette persone apre ogni pagina come ciascuna di loro.
- **Dopo, per la decisione del 20/12/2026:** una fonte nuova, «rappresenta una società che ha un rapporto con la casa». Valgono insieme le date della rappresentanza e quelle del rapporto della società; la colonna di §10.7 è quella della società (proprietario, inquilino, ex inquilino). Ne viene, senza scelte nuove:
  - Giulia non vede più niente della Glicini dal giorno dopo la fine della rappresentanza, anche se quel giorno è già passato quando Sara lo registra;
  - Andrea vede ciò che vede la società, anche il passato (il contratto firmato da Giulia);
  - una società ex inquilina: il rappresentante di oggi legge contratto e ricevute per 5 anni dalla fine; chi l'ha rappresentata prima, niente;
  - accesso, passkey e documento d'identità del rappresentante restano suoi; con una casa non ancora attiva nessun cliente vede niente, come per le persone;
  - chi rappresenta una società ed è anche cliente per conto suo vede l'unione dei suoi rapporti, come chi ha due ruoli (scelta L).
- **Cosa manca:** la tabella non dice chi vede i dati della società stessa (ragione sociale, partita IVA, sede, rappresentante con lo storico, documento controllato). → Proposta 3, una riga nuova di §10.7. La riga entra nella tabella di PRODUCT.md con la sessione che costruisce il guardiano (2-bis c): la prova confronta le righe di §10.7 con quelle del codice, e una riga senza codice fa diventare rossi i controlli.
- **Sicurezza:** `sentry-security-review` sul guardiano esteso; la proposta di quella sessione aspetta l'utente (regola 5 del piano: tocca permessi già finiti).
- **Prova delle sette persone, righe nuove:** il rappresentante di oggi, l'ex rappresentante, il rappresentante di una società ex inquilina, una persona dell'agenzia senza rapporti, l'operatrice di un'altra agenzia; su casa, locazione, incarico, pagina della società e «Cosa vedi».

## Scheda 4. Ricerca e «chi è e dove»

- **Oggi (2a, 2b):** risultati in «Persone» (nome, cognome, email, cellulare) e «Case» (indirizzo, con chi la possiede e chi ci abita); sotto il nome la riga «chi è e dove» («possiede Via San Felice 8, Bologna»).
- **Dove può sbagliare:**
  - **Giulia al banco: «sono della Glicini»:** Sara non trova la società. → Proposta 4.
  - **Sara ha solo la partita IVA**, dal contratto o da una fattura. → Proposta 4.
  - **sotto la casa** si leggerebbe il nome di chi firma invece della società. → Proposta 4.
  - **Giulia come persona:** niente dice che rappresenta la Glicini, né che non la rappresenta più. → Proposta 4.
- **Velocità:** scelta M.

## Scheda 5. Il regime «società»

- **Oggi (2b):** ogni proprietario ha «Cedolare secca», «Ordinario» o «da inserire», scelto nel foglio della locazione.
- **Dove può sbagliare:** sceglie «Cedolare secca» per la Glicini. La cedolare è solo del locatore persona fisica ([ricerca sugli adempimenti](../../docs/ricerca/adempimenti-locazione.md)): l'aggiornamento ISTAT non si proporrebbe (pezzo 11) e la ricevuta partirebbe sbagliata (pezzo 5). → Proposta 5.
- **Inquilino società:** il regime riguarda solo chi affitta; per l'inquilino non c'è.
- **Da verificare con il commercialista, prima del pezzo 5:** documento del canone (ricevuta di ƎE o fattura della società), registrazione, bollo; la ditta individuale.

## Proposte (una alla volta, come «prima e dopo»)

1. **La società e la sua pagina** (scheda 1).
2. **Il rappresentante: uno alla volta, e il cambio** (scheda 2).
3. **Chi vede i dati della società** (scheda 3; riga nuova di §10.7).
4. **La società nella ricerca e in «chi è e dove»** (scheda 4).
5. **Il regime «società»** (scheda 5).

## Scelte dell'agente (reversibili, nessun cambio di design)

- **A. Partita IVA:** 11 cifre con la cifra di controllo, scritta con o senza «IT» e spazi; una sola per agenzia, nel database. Errore: «Controlla la partita IVA: una cifra non torna.» Solo partite IVA italiane (una società estera: «Fatti da verificare»).
- **B. Dati della società con «Modifica» e lo storico:** ragione sociale, partita IVA e sede (via, civico, comune), come nome e cognome della persona; ogni cambio in «Modifiche» con chi e quando.
- **C. Documento controllato obbligatorio** per salvare il rappresentante: «Visura camerale» o «Altro documento» con una riga, e la data del documento. Il file si carica dal pezzo 12.
- **D. Date della rappresentanza:** dal giorno scritto sul documento, anche passato, mai dopo oggi. «Cambia rappresentante» chiude il precedente il giorno prima, senza buchi né sovrapposizioni; «Non la rappresenta più» chiude senza un successore, e finché manca la pagina della società dice «Nessun rappresentante: per la società non vede niente nessuno.».
- **E. Il rappresentante è una persona dell'agenzia:** si sceglie con la stessa ricerca di «Aggiungi un proprietario», o si aggiunge con nome e cognome e il controllo degli omonimi; email, cellulare e account al banco (scelta D del pezzo 2).
- **F. Nessun messaggio per il cambio di rappresentante:** PRODUCT.md §10.5 non lo prevede. Se Giulia entra, la casa non c'è più; «Cosa vede Giulia in Connetto» lo spiega all'operatrice che risponde al telefono.
- **G. Quaderno:** fatti nuovi per società creata, società aggiunta fra i proprietari o gli inquilini, rappresentante dal …, non più rappresentante, dati della società cambiati; contano in «registrato oggi».
- **H. Coda:** «Attivazioni da completare» nomina la società («Glicini Immobiliare S.r.l. · mancano incarico e adesione»); «Apri «Al banco» di …» apre la pagina della società fino al pezzo 3.
- **I. «Aperti di recente»** tiene anche le società, sempre al massimo 8.
- **J. Testi senza genere** per la società («Glicini Immobiliare S.r.l. è fra i proprietari.»); la forma con cui Connetto scrive a una società arriva con il pezzo 4.
- **K. Stessa agenzia nel database:** una società non cambia agenzia se ha rapporti; rapporti e rappresentanze solo fra case, società e persone della stessa agenzia, come nel pezzo 2.
- **L. Più ruoli:** chi rappresenta una società ed è anche proprietario o inquilino per conto suo, anche nella stessa casa, vede l'unione dei suoi rapporti.
- **M. Velocità:** ricerca, scheda della casa e pagina della persona restano nei loro tetti; la pagina della società nasce con il tetto misurato sui dati grandi, che ricevono qualche società. Se a una pagina che c'è serve una richiesta in più, decide l'utente.
- **N. Casa attiva:** il cambio di rappresentante si fa anche con la casa attiva (ha le date e il fatto nel quaderno); aggiungere una società a una casa attiva resta rifiutato, come per le persone (PRODUCT.md §12, 20/12/2026).

## Fatti da verificare e dati mancanti

- Quante case gestite hanno un proprietario o un inquilino società (già in PRODUCT.md §10.10).
- **Ditta individuale:** casa intestata al titolare ma usata dall'impresa; se vale come società e senza cedolare (commercialista, con il pezzo 5).
- **Società estera** con una partita IVA non italiana: non prevista; se capita, si decide allora.
- **Chi abita una casa presa in affitto da una società** (per esempio un dipendente) non è nel contratto e non ha un rapporto con la casa: resta fuori dal pezzo; da riprendere con il percorso 3 (utenze e bollette).
- **Più rappresentanti con la firma insieme**, o un procuratore: se ƎE dice che capita (proposta 2).

## Divisione del pezzo

Nella riga del pezzo 2-bis di [docs/PIANO.md](../../docs/PIANO.md).

## Da riprendere nelle revisioni dei pezzi che lo toccano

Pezzo 3: incarico e adesione firmati dal rappresentante, «Al banco» di una società, chi riceve le consegne per la società. Pezzo 4: tessera e forma con cui Connetto scrive a una società, le pagine dei clienti «per Glicini Immobiliare». Pezzo 5: documento del canone. Pezzo 11: l'aggiornamento ISTAT si propone per un locatore società. Pezzo 12: il file della visura. Pezzo 17: fine della locazione. Percorso 3: utenze e spazio delle bollette di un inquilino società.

## Risposta (Answer)

Chiusa il 20/12/2026: cinque proposte decise dall'utente, una alla volta, tutte sull'opzione consigliata (commenti qui sotto), e due storie di prova approvate, scritte in [docs/storie-di-prova.md](../../docs/storie-di-prova.md). Registrate in PRODUCT.md §10.2, §10.7 e §12 (proposte 2 e 3), DESIGN.md, «Spazio dell'operatore», «La casa di una società» (proposte 1, 4 e 5), GLOSSARY.md («Società») e nella riga del pezzo 2-bis di docs/PIANO.md, con la divisione in quattro sessioni. La riga nuova della tabella di §10.7 (proposta 3) la scrive la sessione 2-bis c insieme al guardiano. Le scelte dell'agente A–N restano valide finché l'utente non le cambia; entrano nelle prove del pezzo.

## Commenti (Comments)

- 20/12/2026, agente: schede scritte; proposte da portare all'utente una alla volta.
- 20/12/2026, **proposta 1, la società e la sua pagina: A** (scelta dell'utente, sulla raccomandazione). La società ha una pagina sua, come una persona: in cima ragione sociale, partita IVA e sede; sotto il rappresentante (chi, da quando, su quale documento), le sue case e le modifiche con chi e quando; si apre dalla ricerca e dalla scheda della casa. In «Aggiungi un proprietario» e «Aggiungi un inquilino», sotto «Aggiungi una persona nuova», c'è «Aggiungi una società nuova» (ragione sociale, partita IVA, sede); con una partita IVA che c'è già, «Glicini Immobiliare S.r.l. è già in Connetto» e si usa quella. *Scartate:* B, la società solo dentro la scheda della casa (con più case il rappresentante si cambia più volte, e una casa dimenticata resta visibile a chi non rappresenta più la società); C, la società come persona con l'interruttore «è una società» (si porta dietro accesso, forma e documento d'identità, e un errore darebbe l'accesso alla società invece che al rappresentante).
- 20/12/2026, **proposta 2, il rappresentante: A, uno alla volta** (scelta dell'utente, sulla raccomandazione). Nella pagina della società il riquadro «Rappresentante» («Giulia Neri · dal 1° marzo 2026 · controllata su visura camerale»); «Cambia rappresentante» chiude il precedente e apre il nuovo in un solo passo, dalla data del documento, con il documento controllato obbligatorio; nelle modifiche resta «Giulia Neri, dal 1° marzo 2026 al 14 gennaio 2027»; «Non la rappresenta più» per quando il nuovo non si sa ancora; nessun messaggio (PRODUCT.md §10.5). Dal momento in cui Sara registra il cambio, Giulia non vede più la casa, anche con una data già passata. Se ƎE dirà che capitano società con due amministratori che firmano insieme, se ne riparla. *Scartate:* B, più rappresentanti insieme (dimenticando di togliere il precedente, continuerebbe a vedere; nel pezzo 3 andrebbe deciso chi firma e conferma); C, uno alla volta in due passi separati (in mezzo la società resta senza nessuno, e il secondo passo si può dimenticare).
- 20/12/2026, **proposta 3, chi vede i dati della società: A, il rappresentante di oggi e ƎE** (scelta dell'utente, sulla raccomandazione). Ragione sociale, partita IVA, sede, chi la rappresenta oggi, chi l'ha rappresentata prima e su quale documento è stato controllato li vedono il rappresentante di oggi e l'operatore; gli altri proprietari, l'inquilino e l'ex rappresentante no, e leggono il nome della società dove serve (per esempio sulla ricevuta). Riga nuova di PRODUCT.md §10.7, che entra nella tabella con la sessione 2-bis c, insieme al guardiano: la prova confronta le righe di §10.7 con quelle del codice. *Scartate:* B, anche chi ha un rapporto con la stessa casa vede chi rappresenta oggi la società (il nome di una persona a chi non ha un rapporto con lei; se l'inquilino può chiamare il proprietario lo decide il proprietario nell'incarico, pezzo 3); C, solo ƎE (il rappresentante non saprebbe da quando Connetto lo considera tale né vedrebbe un dato sbagliato della società).
- 20/12/2026, **proposta 4, la società nella ricerca: A, un gruppo «Società» fra «Persone» e «Case»** (scelta dell'utente, sulla raccomandazione). La società si trova con una parola della ragione sociale (la forma, «srl» o «S.r.l.», si scrive o no) o con la partita IVA intera; la riga dice «Glicini Immobiliare S.r.l. · P. IVA 01234565008 · possiede Via dei Glicini 8, Bologna · rappresentata da Andrea Conti» e apre la pagina della società. Sotto la casa «di Glicini Immobiliare S.r.l. · ci abita Davide Russo»; sotto il nome della persona «rappresenta Glicini Immobiliare S.r.l.» o «rappresentava Glicini Immobiliare S.r.l. fino al 14/01/2027». Se la ricerca chiede una richiesta in più al database, il limite lo decide l'utente (scelta M). *Scartate:* B, le società dentro «Persone» con la scritta «società» (si confondono in un elenco lungo, e il conto delle persone le comprenderebbe); C, nessuna società nella ricerca (due passi da «sono della Glicini», e con la sola partita IVA non si trova).
- 20/12/2026, **proposta 5, il regime «società»: A, automatico e fisso** (scelta dell'utente, sulla raccomandazione). Per una società proprietaria Connetto scrive da sé «Regime: Società (senza cedolare)», senza scelta; per le persone resta «Cedolare secca», «Ordinario» o «da inserire»; l'aggiornamento ISTAT si propone come per chi non è in cedolare. Una società inquilina non ha regime. Ricevuta o fattura, registrazione e bollo aspettano la ricerca e il commercialista prima del pezzo 5; la ditta individuale va chiesta al commercialista. *Scartate:* B, una terza voce «Società» nello stesso menu per tutti (cedolare sceglibile per una società, «Società» per una persona); C, nessun regime per le società fino al parere (un dato mancante che nessuno può riempire, e l'ISTAT non saprebbe se proporsi).
- 20/12/2026, **storie di prova approvate** dall'utente così come proposte: «Sara inserisce in ufficio le case della Glicini Immobiliare» e «Giulia Neri non rappresenta più la Glicini e non vede più la casa», in [docs/storie-di-prova.md](../../docs/storie-di-prova.md). La società inquilina con la locazione finita, «Non la rappresenta più», la data dopo oggi e la società di un'altra agenzia restano prove automatiche normali.
