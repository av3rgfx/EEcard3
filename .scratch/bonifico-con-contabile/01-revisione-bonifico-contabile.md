# Pezzo 7, «Il bonifico con la contabile»: revisione dell'esperienza e storie di prova

Type: revisione (scheda di revisione e «prima e dopo»)
Status: resolved
Piano: [docs/PIANO.md](../../docs/PIANO.md), riga del pezzo 7 e «Regole di ogni pezzo», punti 2 e 5. Regole di partenza: PRODUCT.md §7, §10.3, §10.5, §10.6, §10.7, §10.10; DESIGN.md, «Schermate del proprietario», «Schermate dell'inquilino», «Caricare documenti e contabili»; ARCHITECTURE.md, «Scanner dei documenti», «Documenti, foto e ricevute», «Dati e permessi», «Esiti» della 6e e della fine del pezzo 6.

Aperta il 25/12/2026. Parere esperto dell'agente, non un'evidenza con persone. **Nessuna domanda all'utente** (autorizzazione del 25/12/2026): vale la risposta consigliata, segnata **da confermare** con motivo e alternative. Fonti lette anche: STATUS.md, «Ciò che resta fuori dal pezzo 6»; il codice dell'app in sola lettura, per «Passi oggi»; le librerie sulle fonti ufficiali. Cinque lettori indipendenti (denaro, permessi, librerie, vita vera, dati e velocità) e due contro-prove hanno cercato di smentire le regole prima che si fissassero. Solo dati inventati; nessun codice dell'app.

Persone e dati inventati (gli stessi dei pezzi prima): Sara Bianchi ed Elena Riva, operatrici di ƎE; **Via dei Tigli 14, int. 3** di Marta Ferri e Paolo Gentile, inquilini Luca Benassi e Anna Galli, 1.180 € più 95 € di spese; **Via dei Glicini 8** della Glicini Immobiliare S.r.l., rappresentata da Andrea Conti (prima da Giulia Neri), inquilino Davide Russo, 800 €. Date d'esempio: marzo e aprile 2027. IBAN e banche sono inventati.

**Cosa costruisce il pezzo** (tappa 7): il canone pagato con bonifico, sul conto di ƎE o su quello di chi possiede; la contabile di chi abita, che è una prova e non un pagamento; il «Ricevuto» e «È arrivato di meno» di chi possiede; il caricamento completo dal telefono, con il foglio raddrizzato e la cifra letta prima dell'invio. Prova in più: un pagamento parziale con un incarico che non lo ammette.

**Disegni:** dodici schermate, telefono e computer, in [docs/schermate/7-revisione/](../../docs/schermate/7-revisione/), fatte con i componenti veri dell'app e dati inventati. Sono disegni, non pagine funzionanti.

## La regola che regge il resto

**Conta dove i soldi sono arrivati davvero.** L'incarico dice dove si paga di solito, e la pagina lo propone. Ma ciò che si registra è il conto su cui i soldi si vedono:

| | Sul conto di ƎE | Sul conto di chi possiede |
|---|---|---|
| Chi se ne accorge | Sara, guardando il conto della banca | Marta, guardando il suo |
| Chi lo scrive | Sara: «Registra il bonifico», con il giorno di arrivo | Marta: «Ricevuto» o «È arrivato di meno». Se telefona, Sara, con la fonte |
| La contabile di Luca | non serve: non c'è il pulsante | è la prova che il bonifico è partito |
| Ricevuta di ƎE | sì, numerata, come al banco | no: ƎE non ha ricevuto niente |
| Consegna e compenso | sì, come nel pezzo 6 | no |
| Quanto resta da pagare | lo stesso conto del mese | lo stesso conto del mese |

Nel database sono **due fatti diversi**, perché uno porta ricevuta e consegna e l'altro no: l'**incasso** (soldi a ƎE) e l'**arrivo** (soldi a chi possiede; il nome è da fissare in GLOSSARY.md). Le **parti per mese** stanno invece in una tabella sola, quella di oggi: così la somma del mese è una, e la difesa «mai più del dovuto» vale per tutti e due.

## Scheda 1. Luca paga sul conto di Marta

- **Passi oggi:** Luca legge «Con bonifico sul conto di Marta Ferri: i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia». Poi niente: il mese resta da pagare per sempre.
- **Design già approvato:** intestatario, IBAN e causale con «Copia»; «Carica la contabile»; l'anteprima con il mese e «Invia a Marta Ferri»; dopo, «contabile da confermare» e «Sostituisci la contabile».
- **Esito che conta:** Luca paga sul conto giusto, sa quando risulta pagato e non riceve solleciti ingiusti.
- **Dove può sbagliare:**
  - (4, blocca) l'IBAN non è in Connetto: Luca copia 27 caratteri scritti a mano su un foglio di gennaio. → **Proposta 2.**
  - (4, blocca) crede che la contabile valga come pagamento, o che «Invia» mandi i soldi. → testo sotto il pulsante: «Il canone risulta pagato quando Marta Ferri vede i soldi sul conto e lo conferma.» (disegno 01).
  - (3) carica la foto sbagliata e parte un messaggio a Marta. → il controllo prima dell'invio (disegno 05).
  - (3) si accorge dopo che manca un pezzo. → Scelta F.
  - (3) nella contabile ci sono il suo IBAN e magari il saldo. → **Proposta 4.**
  - (2) paga due mesi insieme, o manda due bonifici per un mese. → Scelta E.

## Scheda 2. Marta vede i soldi

- **Passi oggi:** nessuno.
- **Design già approvato:** «Vedi l'importo sul tuo conto?» con «Ricevuto», «Vedi la contabile», «È arrivato di meno» e «Non lo vedi ancora?»; preme solo la persona indicata; «Ricevuto» anche senza contabile (1/11/2026).
- **Esito che conta:** conferma i soldi veri, quelli che vede, una volta sola.
- **Dove può sbagliare:**
  - (4, blocca) **due conferme per gli stessi soldi:** due tocchi, due telefoni, o Marta che preme mentre Sara lo scrive al telefono. → Scelta A.
  - (4, blocca) conferma una cifra che intanto è cambiata: Sara corregge il canone, o Luca sostituisce la contabile, mentre Marta ha la pagina aperta. → Scelta B.
  - (3) dopo un «di meno» arriva il resto, e Marta conferma guardando la contabile di prima. → la domanda dice «Vedi **altri** 95,00 € sul tuo conto?» e ricorda «Hai già confermato 1.180,00 € il 7 aprile».
  - (3) Luca non carica niente, o non è mai entrato in Connetto: Marta vede i soldi e non ha dove dirlo. → «Ricevuto» c'è dal primo giorno del mese, meno in vista, fuori da «Da fare».
  - (3) la contabile c'è e i soldi non arrivano mai: il mese resterebbe sospeso per sempre. → **Proposta 6.**
  - (3) è arrivato di più. → **Proposta 5.**
  - (2) preme «Ricevuto» per la casa sbagliata. → accanto al pulsante ci sono sempre mese, chi paga e cifra; dopo gli 8 secondi corregge solo ƎE, con il pezzo 8.

## Scheda 3. Sara vede il bonifico sul conto di ƎE

- **Passi oggi:** nessuno. L'app accetta solo contanti e solo per le case che pagano in agenzia.
- **Design già approvato:** «Pagato quando ƎE vede l'incasso sul proprio conto; ricevuta come al banco»; poi la consegna come al banco.
- **Esito che conta:** i soldi giusti al mese giusto della casa giusta, una volta sola, con il giorno vero.
- **Dove può sbagliare:**
  - (4, blocca) **lo stesso bonifico scritto due volte,** da Sara venerdì e da Elena lunedì. Con un acconto il database non se ne accorge, perché le due cifre stanno nel dovuto. → Scelta C.
  - (4, blocca) arriva meno del dovuto e l'incarico non ammette i parziali: se Sara non può scriverlo, ƎE tiene soldi che nessuna pagina mostra. → **Proposta 1.**
  - (3) scrive la data di oggi al posto di quella della banca. → Scelta D.
  - (3) sul conto ci sono sei bonifici e due hanno la stessa cifra. → «Bonifici attesi», Scelta H.
  - (3) Luca ha un bonifico automatico verso il conto di prima. → **Proposta 3.**
  - (2) il totale di «Incassi di oggi» mescola la cassa e la banca. → il totale resta dei soli contanti, e lo dice; i bonifici sono elencati a parte.

## Scheda 4. Il caricamento dal telefono

- **Passi oggi:** solo Sara, solo PDF.
- **Design già approvato:** «Controlla il foglio» solo quando arriva una foto, con «Ruota», «Usa così com'è», «Aggiungi pagina» e la correzione degli angoli quando lo strumento non è sicuro; i due avvisi sulla cifra, sempre con «Carica comunque».
- **Dove può sbagliare:**
  - (4, blocca) **la memoria:** una foto fatta apposta, piccola come file, chiede 839 MB per aprirla (misurato) e spegne l'app per tutti. → Scelta I.
  - (3) lo strumento non parte (telefono vecchio, rete debole) e Luca resta fermo. → il file si carica lo stesso, con una frase onesta (sotto, «Testi»).
  - (3) Luca carica 20 pagine e Sara, al banco, aspetta. → Scelta I.
  - (2) la foto dell'iPhone in formato HEIC sul computer. → il messaggio disegnato (06).

## Proposte: prima, dopo, perché

Toccano ciò che l'utente ha già deciso, o i soldi. Valgono così finché l'utente non dice altro; **tutte da confermare**. Le più importanti sono le prime quattro.

1. **Un bonifico già arrivato a ƎE si registra per la cifra vera, anche se l'incarico non ammette i parziali.**
   *Prima:* «Altrimenti la piattaforma non li registra» (D13, 22/10/2026); l'eccezione del 3/11/2026 vale solo per i soldi arrivati a chi possiede. *Dopo:* la regola resta per i contanti, che al banco si possono ancora rifiutare. Un bonifico è già arrivato: si scrive, il resto resta da pagare, e Sara lo legge prima di confermare.
   *Motivo:* altrimenti Luca risulta uno che non ha pagato niente, Marta non riceve la sua parte e Sara è tentata di scrivere la cifra intera. *Alternative:* rimandare indietro i soldi e farli rifare; aspettare il resto prima di scrivere. *Si disfa* togliendo una regola in un punto solo; gli incassi già scritti restano veri.
2. **L'IBAN entra in Connetto.** Due documenti non vanno d'accordo: la schermata approvata dall'utente (DESIGN.md) mostra intestatario, IBAN e causale con «Copia»; la scelta tecnica della 3c (ARCHITECTURE.md) dice che il conto non è un dato di Connetto.
   *Dopo:* vale la schermata approvata. Quello di Marta lo scrive **solo Sara**, con lei davanti o con un suo documento, mai Marta dall'app; Connetto controlla le cifre di controllo; ogni cambio resta con data, autore e fonte. Lo leggono chi abita oggi, la persona a cui è intestato e ƎE; gli altri proprietari leggono solo il nome. È legato alla persona indicata: se cambia, l'IBAN di prima non si mostra più e si legge «chiama ƎE». Accanto: «ƎE non ti chiede mai per email o SMS di pagare su un altro conto.» Quello di ƎE è uno, e si scrive come gli altri dati dell'agenzia. Finché manca, resta la frase di oggi.
   *Motivo:* un errore di copiatura manda l'affitto a uno sconosciuto. Farlo scrivere a Marta vorrebbe dire che chi le ruba l'accesso ruba l'affitto. *Alternative:* lasciarlo sulla carta; solo le ultime quattro cifre. Va nel parere privacy.
3. **Il conto vero può essere diverso da quello dell'incarico.**
   *Prima:* il canone è pagato «quando lo riceve chi è incaricato» (22/10/2026). *Dopo:* è pagato anche se arriva all'altro. Lo può scrivere solo Sara, dicendo su quale conto. Se una casa paga di solito a ƎE e i soldi sono andati a Marta: mese pagato, niente ricevuta, niente consegna, e la pagina ricorda a Sara che il compenso di quel mese si regola a parte. Se una casa paga di solito a Marta e i soldi sono arrivati a ƎE: ricevuta, e consegna della cifra intera.
   *Motivo:* chi ha un bonifico automatico continua sul conto vecchio, e senza questa strada gli si chiederebbe di pagare due volte. *Alternative:* far rimandare i soldi; aspettare il pezzo 17-bis. *Da chiedere a ƎE:* come si regola il compenso.
4. **La contabile di Luca la aprono in tre:** chi l'ha caricata, la persona che deve confermare, ƎE. Anna e Paolo leggono che c'è e in che stato è, senza aprirla.
   *Motivo:* porta il conto e magari il saldo di Luca, e la schermata approvata gli promette «la vedranno Marta Ferri e ƎE». È più stretta della scelta del 25/12 per la contabile di ƎE, che Paolo apre perché è la prova anche dei suoi soldi: **conviene decidere le due insieme**, con il parere privacy. *Alternativa:* tutti i proprietari di oggi che lo erano il giorno dell'invio, come per quella di ƎE.
   *Dopo la fine della locazione* chi possiede non la apre più, salvo che resti qualcosa da pagare o contestato (già deciso, ARCHITECTURE.md); chi abitava apre le sue per 5 anni, come le ricevute, perché qui una ricevuta non c'è.
5. **Se arriva di più, ciò che avanza non sparisce.** Nei documenti non c'era una regola.
   *Sul conto di ƎE* Sara scrive la cifra vera; va ai mesi aperti dal più vecchio, poi al mese che viene; ciò che ancora avanza resta scritto «in più, da restituire a Luca Benassi», lo leggono Luca e Sara, e non entra né nel canone né nella consegna. *Sul conto di Marta* il pulsante approvato resta «È arrivato di meno»; sotto c'è «È arrivato di più? Chiama ƎE», e lo scrive Sara allo stesso modo.
   *Motivo:* la difesa contro il doppio pagamento rifiuta, giustamente, più del dovuto: senza un posto per l'avanzo Sara scriverebbe una cifra falsa. *Alternative:* «È arrivata un'altra cifra» al posto di «È arrivato di meno», più completo ma cambia parole approvate; un credito per i mesi lontani.
6. **Una contabile può finire anche con «Non è arrivato».**
   *Prima:* con una contabile da confermare non parte nessun messaggio di ritardo (D23), e non c'è una fine. *Dopo:* resta così, ma se Marta chiama ƎE, come già dice «Non lo vedi ancora?», Sara può segnare «Non è arrivato» con la fonte. Il mese torna da pagare, la contabile resta nello storico e Luca legge: «Marta Ferri non vede ancora il bonifico. Controlla in banca se è partito, o carica la contabile giusta.»
   *Motivo:* un bonifico respinto, o la contabile del mese prima, sospenderebbe il mese per sempre. *Alternative:* il pulsante anche a Marta, dopo due giorni lavorativi: comodo, ma aggiunge una scelta a una schermata approvata; una scadenza automatica, che punirebbe Luca se Marta non guarda.
7. **«Contabili da confermare» e «Manca una parte» stanno in «Oggi»,** non nella coda.
   *Prima:* la differenza si trova «nel lavoro in coda fra i canoni non pagati» (3/11/2026). *Dopo:* fino al pezzo 9, che crea quel gruppo, sono in «Oggi» e nella scheda della casa.
   *Motivo:* la coda è a 22,0 ms su 30 e le due letture ne chiedono circa 8 (misurato su dati inventati); «Oggi» è a 12,4 su 36. **Nella coda non si aggiunge nessuna lettura.** *Alternativa:* un gruppo nella coda adesso, alzando il limite, che è vietato.

## Scelte dell'agente (reversibili, da confermare)

- **A. Nessun doppio pagamento.** Le tre difese del pezzo 5, le stesse per l'incasso con bonifico, il «Ricevuto», il «di meno» e la voce di Sara: numero del modulo; casa bloccata, poi il mese, e rilettura; il database che rifiuta più del dovuto. L'ordine dei blocchi è lo stesso per Sara e per Marta. Chi arriva secondo legge chi ha già scritto, quando e quanto.
- **B. Si conferma solo ciò che si è visto.** Il modulo porta mesi, cifra dovuta e contabile che erano sullo schermo. Se uno è cambiato, niente si registra e la pagina mostra la cifra nuova. «Di meno» si ricava: è una cifra sotto quella vista.
- **C. «È un altro bonifico».** Se la stessa casa ha già un bonifico della **stessa cifra**, arrivato nei 10 giorni prima o dopo, Sara vede quello già scritto e deve spuntare «È un altro bonifico: l'ho visto sul conto». Lo controlla anche il server. Resta «avviso, non blocco» (decisione dell'utente): con la spunta si va avanti. *Alternativa:* il numero dell'operazione della banca, unico per agenzia: più sicuro, ma non si sa se ƎE lo vede sull'estratto. Da chiedere.
- **D. Due giorni, sempre.** Il **giorno di arrivo**, quello della banca: Sara lo scrive, è obbligatorio, mai nel futuro, sta sulla ricevuta e fa partire il termine della consegna. Il **giorno in cui si registra**, che mette Connetto. Nessuna prova da caricare: il conto l'ha davanti Sara. Attivazione e firme si guardano il giorno della registrazione; chi paga è un inquilino della locazione di quel mese. *Marta* preme e basta, com'è approvato: Luca legge «confermato il 5 marzo», mai «pagato il». Quando Sara scrive a voce può aggiungere il giorno, se Marta lo dice.
- **E. Una contabile vale per uno o più mesi,** dal più vecchio aperto a quello che viene; il predefinito è uno, il più vecchio. Per un mese ce n'è al massimo una in attesa: chi ha fatto due bonifici mette i due fogli insieme. Dopo «è arrivato di meno» se ne carica una nuova per la differenza.
- **F. Sostituire.** *Prima della conferma:* si può, quella di prima resta e la aprono solo chi l'ha caricata e ƎE; a Marta non parte un secondo messaggio. *Dopo la conferma:* no; il mese è chiuso e se c'è un errore si chiama ƎE. *Se intanto il mese è stato pagato,* il file non si salva e nessun messaggio parte.
- **G. Chi conferma.** La persona indicata a cui era intestato il conto; per una società, chi la rappresenta **il giorno in cui conferma**. Sara al posto suo, solo se l'ha sentito da lei: sceglie «Al telefono», «Di persona» o «Per email», e fra le persone c'è solo quella. Se chi ha ricevuto non possiede più la casa, resta la strada di Sara.
- **H. «Bonifici attesi»,** una pagina aperta da «Oggi»: le case che pagano sul conto di ƎE con il mese ancora aperto, dalla più vecchia, con chi paga, quanto e la causale; si cerca per nome o per cifra. Due attese con la stessa cifra lo dicono. Se la misura non sta nei limiti, resta la ricerca dalla scheda della casa.
- **I. Le foto.** Il telefono le raddrizza e le riduce a circa 2000 punti, e manda **solo JPEG**; il server rilegge le misure dall'inizio del file, rifiuta oltre 8 milioni di punti e riscrive una foto per volta con sharp **in un programma a parte**, che si apre e si chiude. Le pagine si uniscono in un PDF copiandole una per volta, senza Typst, che con 20 pagine arriva a 168–263 MB. I lavori pesanti stanno in una fila sola e **il banco passa davanti**. Le pagine lasciate a metà si cancellano da sole. Un PDF e delle foto non si mescolano nello stesso documento. *Riserva,* se la misura della 7f non sta sotto 230 MB su 256: prima solo PDF, poi si scrive all'utente il costo del contenitore più grande; niente si compra.
- **J. La stessa contabile usata due volte.** La cifra letta **non** può riconoscerla quando i file sono diversi: l'affitto è uguale ogni mese. Corregge ciò che dicevano STATUS.md e gli esiti della 6e. Connetto riconosce solo lo stesso file: avvisa Luca sui suoi file di quella casa, e ƎE su tutti; mai un blocco. I soldi non ne dipendono: contano solo se qualcuno li vede sul conto.
- **K. La contabile di Sara** (la consegna del pezzo 6) usa lo stesso caricamento: foto, foglio raddrizzato e lettura del netto prima dell'invio.
- **L. I messaggi.** «Contabile da confermare» solo a chi deve confermare, senza cifre. Dopo «Ricevuto» parte «canone pagato», o «acconto pagato», a chi paga e a chi possiede, come oggi. Nessun messaggio nuovo quando cambia l'IBAN: lo dice la pagina, con la data.
- **M. La ricevuta** del bonifico su ƎE è quella del pezzo 5: mezzo «bonifico», «arrivato sul conto di ƎE il 4 marzo 2027», registrata il 5. Il numero è della serie dell'anno in cui si registra, perché quella dell'anno finito non si riapra a gennaio. *Da chiedere al commercialista,* con il bollo e la firma: chi paga con bonifico non è al banco. *Sul conto di Marta* Luca trova in «Ricevute» la riga «Marta Ferri ha confermato 1.275,00 € il 5 marzo» con la sua contabile, e «Se ti serve una ricevuta firmata, chiedila a Marta Ferri». *Parere legale* su che cosa vale.
- **N. Il mese che aspetta non sparisce.** Oggi le pagine dei clienti partono dal mese in corso: un mese con una contabile senza risposta, o con una parte che manca, resta in vista finché non si chiude. L'elenco completo dei mesi aperti resta al pezzo 9.
- **O. Nomi e testi** nuovi in attesa come gli altri, fino al pezzo 13.

## Testi (dell'agente, in attesa)

| Dove | Testo |
|---|---|
| Luca, conto di ƎE | «Se hai già fatto il bonifico non devi fare altro: ƎE lo segna quando arriva, di solito entro due giorni lavorativi.» |
| Marta, senza contabile | «Hai già visto i soldi di marzo sul conto?» con «Ricevuto» |
| Marta, resto di un mese | «Vedi altri 95,00 € sul tuo conto?» |
| Luca, dopo «di meno» | «Aprile: manca ancora una parte» (disegno 10) |
| Sara, bonifico più basso | «Mancheranno 10,00 €. L'incarico non ammette i parziali, ma questi soldi sono già arrivati: si registrano così, e il resto resta da pagare.» (disegno 11) |
| Il controllo non parte | «Su questo telefono non riusciamo a controllare l'importo. Guarda tu che sia la contabile giusta: la vedranno Marta Ferri e ƎE.» con «Scegli un altro file» e «Carica comunque» |
| File troppo grande | «Questo file è troppo grande: al massimo 20 MB e 20 pagine.» |
| File che non si apre | «Questo file non si apre. Prova a scaricarlo di nuovo dalla banca, o fotografa il foglio.» |
| Mentre legge | «Controlliamo che ci sia l'importo…» |

*Da decidere dall'utente, non cambiati:* «Invia a Marta Ferri» può sembrare l'invio dei soldi; più chiaro «Invia la contabile a Marta Ferri».

## Le librerie, sulle fonti ufficiali (25/12/2026)

Nessuna va cambiata. Le condizioni si scrivono in ARCHITECTURE.md.

| Libreria | Versione | Licenza | A che condizione |
|---|---|---|---|
| scanic | **1.8.0**, fissa | MIT | la 2.0.0, uscita il 22/12, trova gli angoli in un altro modo: la soglia 0,75 va riprovata prima di prenderla. Dependabot la proporrà: si ferma con un motivo scritto |
| pdf.js (pdfjs-dist) | 6.5.438, versione «legacy» | Apache-2.0 | la cartella delle parti per i PDF scansionati va servita da noi, altrimenti un foglio giusto sembra illeggibile; niente visore né JavaScript dei PDF |
| tesseract.js e il suo motore | 7.0.0 | Apache-2.0 | **di suo scarica da un sito esterno**: i tre indirizzi vanno messi sul nostro. Un tempo massimo nostro: se l'avvio fallisce può restare fermo |
| italiano per tesseract | 1.0.0 | Apache-2.0 all'origine (i documenti dicevano MIT) | la cartella ridotta, 1,66 MB |
| sharp | **0.35.6** | Apache-2.0; le parti binarie LGPL, usate solo sul server | la 0.35.5 dei documenti ha un difetto di sicurezza in una parte interna che npm non segnala. Apre solo JPEG |

Peso confermato: circa 42 KB lo scanner, 0,5 MB per i PDF, 3,2 MB per le foto; **si scaricano solo quando arriva un file che ne ha bisogno**. *Non provato:* nessuna libreria è stata eseguita con l'app; Safari; la costruzione con vite 8. *Non raggiunti:* i siti di sharp, pdf.js e scanic, letti nei loro archivi su GitHub; i numeri di scaricamento.

## Revisione delle schermate (`ui-ux-breccia`: B per disegnarle, poi A sul risultato)

**Verdetto:** reggono; nessun problema bloccante o alto resta aperto. **Compiti assunti:** Luca, dal telefono, paga e vuole sapere quando è a posto; Marta, poco pratica, deve confermare solo soldi veri; Sara, con il telefono che suona, copia dall'estratto conto. **Visto:** dodici disegni a 390 e 1280 px, più 360 px, testo al 200% e scuro; niente esce di lato.
**Primi 5 secondi:** quanto e a chi per Luca; «Vedi 1.275,00 € sul tuo conto?» per Marta; su quale conto per Sara. **Flusso di Luca:** copia, paga, sceglie il file, controlla, invia: due schermate in Connetto, un pulsante pieno in ciascuna.

| # | Gravità | Dove | Problema ed effetto | Correzione | Base |
|---|---|---|---|---|---|
| 1 | Alta | 04, computer | gli angoli disegnati non stavano sul foglio: chi guarda corregge un foglio già giusto | corretto: angoli legati alla foto e non al riquadro; è anche una regola per la 7g | Integrazione, WCAG 1.3.1 per analogia |
| 2 | Alta | 03, telefono | l'anteprima grande spingeva «Invia» fuori dallo schermo | corretto: anteprima più bassa | P03 (la prima domanda è «è il foglio giusto?») |
| 3 | Media | 10 | «mancano 95,00 €» due volte, nel titolo e sotto | corretto: il titolo dice «manca ancora una parte», la cifra una volta | P02 |
| 4 | Media | 03 e 04 | due nomi inventati per strumenti che ne hanno già uno approvato | corretto: «Usa così com'è»; gli angoli solo quando lo strumento non è sicuro | Integrazione, coerenza |
| 5 | Media | 03 | «Invia a Marta Ferri» può sembrare l'invio dei soldi | non cambiato: è un testo approvato; proposta scritta sotto «Testi» | P03 |
| 6 | Media | 12 | Sara non aveva dove scrivere il giorno detto da Marta | corretto: campo facoltativo | P10 |
| 7 | Bassa | 08 e 09 | tre strade oltre a «Ricevuto» | tenute: sono approvate; «Ricevuto» resta l'unico pulsante pieno | P02 |

**Da conservare:** il conto con il nome di chi riceve sopra l'IBAN; la frase «quando risulta pagato» accanto al pulsante; la stessa forma della consegna inviata. **Non verificabile da qui:** le interazioni, il fuoco, uno screen reader, un telefono vero, persone. **Da disegnare nella sessione che le costruisce:** «Bonifici attesi» e l'IBAN (7c), «Contabili da confermare» in «Oggi» (7e), la fila di più pagine e le attese (7g), il controllo che non parte (7h).

## Prove da scrivere prima del codice (viste rosse)

- **Un conto solo del mese:** «quanto manca» è uguale nel database, nella casa di Luca, in quella di Marta, nella pagina della persona e al banco, per ogni modo di pagare: contanti, carta, bonifico a ƎE, «Ricevuto», «di meno», voce di Sara. Oggi la casa di Luca fa il conto da sola, e direbbe «da pagare» dopo il «Ricevuto».
- **Doppio pagamento:** dieci «Ricevuto» nello stesso istante; due telefoni; la risposta persa dopo la scrittura; Marta che preme mentre Sara scrive la sua voce; Marta che preme mentre Sara registra un bonifico a ƎE per lo stesso mese; una scrittura diretta nel database oltre il dovuto. Una riga sola, e chi arriva secondo lo legge.
- **Stesso bonifico, due giorni diversi:** 790,00 € venerdì e lunedì, senza spunta rifiutato anche dal server; con la spunta accettato.
- **Cifre viste:** correzione del canone e «Ricevuto» insieme, nei due ordini; sostituzione e «Ricevuto» insieme. Mai una conferma con una cifra o una contabile diversa da quella vista.
- **Parziale con un incarico che non lo ammette** (la prova in più del pezzo): bonifico a ƎE accettato, «di meno» accettato, contanti al banco rifiutati.
- **Di più:** 2.550,00 € su due mesi, una ricevuta sola; 1.285,00 € con l'ultimo mese della locazione, 10,00 € «in più»; la somma è sempre la cifra arrivata, e la consegna non conta l'avanzo.
- **Il conto diverso dall'incarico,** nei due versi: mese pagato; ricevuta e consegna solo per i soldi di ƎE.
- **Niente di ƎE dove ƎE non c'entra:** dopo un «Ricevuto» nessuna ricevuta, il numero non avanza, niente fra le consegne né in «Incassi di oggi», nessun effetto sui contanti del giorno.
- **Le date:** domani rifiutata; dodici giorni fa accettata; arrivo il 31 dicembre e registrazione il 4 gennaio, numero dell'anno nuovo e quello vecchio fermo.
- **La contabile:** cinque passi in fila (carica, sostituisci, «di meno», contabile per il resto, «Ricevuto») con lo stato giusto a ogni passo e tutte leggibili; caricata mentre il mese si chiude; la seconda sostituzione senza messaggio.
- **Permessi,** con l'indirizzo scritto a mano, per tutte le persone di §10.7: chi carica, chi conferma, chi apre il file, chi legge l'IBAN. Anna e Paolo, Giulia Neri, chi abitava prima, chi possiede un'altra casa, chi ha comprato, un'operatrice di un'altra agenzia. L'IBAN non deve esserci nemmeno nei dati nascosti della pagina.
- **L'IBAN:** una cifra sbagliata rifiutata; un cliente non lo cambia; cambia la persona indicata e non si mostra più.
- **File finti, rotti, enormi:** un PDF rinominato .jpg, una foto troncata, 256 milioni di punti in 1,5 MB, 49 milioni «progressiva», 21 pagine, 21 MB, una rete che cade alla sesta pagina. Una frase chiara, niente nel database, l'app resta accesa. Il PDF finito non contiene luogo né ora dello scatto.
- **La memoria,** all'inizio della 7f: il carico della 6f nel contenitore da 256 MB, più venti foto da due clienti: picco sotto 230 MB. Se non regge ci si ferma.
- **Nessuna richiesta a siti esterni** durante il caricamento, e nessuna libreria scaricata finché non arriva un file.
- **La velocità:** prima i **dati grandi con i bonifici**, che oggi non ne hanno nemmeno uno, perciò il controllo sarebbe verde senza guardare niente. La coda con lo stesso numero di letture di adesso.

## Storie di prova

Tre, in [docs/storie-di-prova.md](../../docs/storie-di-prova.md), «Pezzo 7», **da confermare**: Luca paga sul conto di Marta e la foto sbagliata non parte; è arrivato di meno e il resto si conferma una volta sola; Davide paga sul conto di ƎE e mancano 10 euro.

## Divisione in sessioni (proposta dell'agente)

Prima ciò che regge il resto. Dalla 7a alla 7h ogni sessione chiude con prove, revisione delle pagine (se ne tocca), OCR, `sentry-security-review` e **rilettura indipendente dell'ultima versione**, comprese le correzioni nate dalla revisione OCR.

| Sessione | Che cosa si costruisce | ultracode |
|---|---|---|
| **7a Un conto del mese solo** | Nel database: il bonifico a ƎE, l'arrivo a chi possiede, le parti comuni, le tre difese, il conto diverso dall'incarico, l'avanzo. Tutte le pagine leggono «quanto manca» dallo stesso posto. I dati grandi con i bonifici. Nessuna pagina nuova | **sì:** un errore qui si paga in tutte le altre; servono più persone finte che provano a pagare due volte |
| **7b Il bonifico sul conto di ƎE** | «Registra il bonifico», giorno di arrivo, di meno e di più, «È un altro bonifico», ricevuta, «Incassi di oggi», ciò che leggono Davide e Andrea, la consegna dopo | **sì:** denaro, ricevuta e consegna insieme |
| **7c Dove si paga** | L'IBAN di Marta e di ƎE, «Copia», il foglio «Dove si paga», «Bonifici attesi» | no: poche regole; basta la rilettura sui permessi |
| **7d Marta ha ricevuto** | «Ricevuto» senza contabile, «È arrivato di meno», la voce di Sara, ciò che leggono Luca, Anna e Paolo, «Manca una parte» in «Oggi», i messaggi | **sì:** due persone scrivono gli stessi soldi nello stesso istante |
| **7e La contabile di Luca** | Con il solo PDF: caricarla, sostituirla, chi la apre, «da confermare», «Non è arrivato», l'avviso sullo stesso file, il messaggio | **sì:** guardiano e primo file di un cliente; servono lettori diversi per i permessi |
| **7f Le foto sul server** | **Prima la misura della memoria.** Poi sharp a parte, le pagine unite in un PDF, la fila con il banco davanti, le pagine a metà. Nessuna pagina nuova | no: le misure si fanno una alla volta, a macchina ferma; più agenti insieme le falserebbero |
| **7g Controlla il foglio** | La schermata: foto, angoli anche da tastiera, più pagine, HEIC, le attese e gli errori | no: una schermata sola, da guardare a occhio |
| **7h È il file giusto?** | La cifra letta prima dell'invio, i tre avvisi, la foto e la lettura anche per la contabile di Sara | no |
| **7i Controlli** | La fine del pezzo (docs/PIANO.md, punto 4): storie, denaro sotto sforzo, memoria, velocità, dati limite, clienti simulati, sicurezza sul pezzo intero | **sì:** clienti simulati e lettori indipendenti |
| **7j Resoconto** | Correzioni rimaste, resoconto, che cosa resta fuori. Poi **ci si ferma e si aspetta l'utente** | no |

*Alternativa:* unire 7a e 7b, e 7g e 7h, per farne otto. Scartata: il pezzo 6 ha mostrato che le ultime correzioni di una sessione piena sono quelle che portano i difetti.

## Collocazioni nel piano (proposte dell'agente)

- **Dal pezzo 12 al 7:** la prova di sharp con una foto grande nei 256 MB. Il 12 riusa questo caricamento.
- **Pezzo 8:** annullare un bonifico scritto per sbaglio, stornato dalla banca, o un «Ricevuto» dato alla casa sbagliata. Fino ad allora non c'è una strada, come per l'incasso.
- **Pezzo 9:** il gruppo «canoni non pagati» nella coda prende le differenze da «Oggi»; l'elenco completo dei mesi aperti. Il conto di tutti i mesi aperti dell'agenzia, senza un filtro, chiede circa 3 secondi (misurato): va progettato prima.
- **Pezzo 17-bis:** cambiare in Connetto dove si paga una casa già attiva.

## Fatti da verificare e dati mancanti

- **Dal collaboratore di ƎE** (nessun messaggio parte da qui; li porta l'utente): quanti pagano con bonifico e su quale conto; chi guarda il conto e ogni quanto; se l'estratto mostra il numero dell'operazione; intestatario e IBAN di ƎE; dove tiene gli IBAN dei proprietari; che cosa fa quando arriva di meno, di più, o sul conto sbagliato, e il compenso in quel caso.
- **Pareri, prima dei clienti veri:** *commercialista,* anno del numero, bollo e firma della ricevuta per un bonifico; *legale,* che cosa vale il «Ricevuto» di Marta per Luca, e un bonifico parziale accettato; *privacy,* IBAN e contabili.
- **Non provato:** persone vere, contabili vere, telefoni veri, Safari, Scalingo. Le misure sono della sessione cloud, su dati inventati.

## Risposta (Answer)

Decise dall'agente il 25/12/2026, per l'autorizzazione dello stesso giorno: proposte 1–7 e scelte A–O come scritte sopra, **tutte da confermare** dall'utente. Registrate in PRODUCT.md §12, DESIGN.md, ARCHITECTURE.md, docs/PIANO.md e docs/storie-di-prova.md. Nessuna è irreversibile: nessun dato vero, e le regole che toccano decisioni dell'utente (proposte 1, 3 e 7) stanno ciascuna in un punto solo del codice.
