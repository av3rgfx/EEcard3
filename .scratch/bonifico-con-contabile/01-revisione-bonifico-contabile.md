# Pezzo 7, «Il bonifico con la contabile»: revisione dell'esperienza e storie di prova

Type: revisione (scheda di revisione e «prima e dopo»)
Status: resolved
Piano: [docs/PIANO.md](../../docs/PIANO.md), riga del pezzo 7 e «Regole di ogni pezzo», punti 2 e 5. Regole di partenza: PRODUCT.md §7, §10.3, §10.5, §10.6, §10.7, §10.10; DESIGN.md, «Schermate del proprietario», «Schermate dell'inquilino», «Caricare documenti e contabili»; ARCHITECTURE.md, «Scanner dei documenti», «Documenti, foto e ricevute», «Dati e permessi», «Esiti» della 6e e della fine del pezzo 6.

Aperta il 25/12/2026. Parere esperto dell'agente, non un'evidenza con persone. **Nessuna domanda all'utente** (autorizzazione del 25/12/2026): vale la risposta consigliata, segnata **da confermare** con motivo e alternative. Fonti lette anche: STATUS.md, «Ciò che resta fuori dal pezzo 6»; il codice dell'app in sola lettura, per «Passi oggi»; le librerie sulle fonti ufficiali. Cinque lettori indipendenti (denaro, permessi, librerie, vita vera, dati e velocità), poi due contro-prove che cercavano di smentirli: hanno cambiato nove regole (sotto, «Che cosa hanno cambiato le contro-prove»). Solo dati inventati; nessun codice dell'app.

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
  - (4, blocca) **conferma due volte gli stessi soldi, a ore di distanza:** scrive «di meno, 500,00 €», il giorno dopo arriva la contabile di quei 500,00 € e preme «Ricevuto». Il database accetta, e il mese risulta pagato con soldi mai arrivati. Lo stesso se confonde il bonifico di marzo con quello di aprile, o con i soldi che le ha mandato ƎE. → Scelta C.
  - (4, blocca) conferma una cifra che intanto è cambiata, perché Sara corregge il canone mentre Marta ha la pagina aperta. → Scelta B.
  - (3) Luca e Anna mandano metà ciascuno, e Marta conferma il mese intero dopo la prima metà. → Scelta E.
  - (3) dopo un «di meno» arriva il resto, e Marta conferma guardando la contabile di prima. → la domanda dice «Vedi **altri** 95,00 € sul tuo conto?» e ricorda «Hai già confermato 1.180,00 € il 7 aprile».
  - (3) Luca non carica niente, o non è mai entrato in Connetto: Marta vede i soldi e non ha dove dirlo. → «Ricevuto» c'è dal primo giorno del mese, meno in vista, fuori da «Da fare».
  - (3) la contabile c'è e i soldi non arrivano mai: il mese resterebbe sospeso per sempre. → **Proposta 6.**
  - (3) è arrivato di più. → **Proposta 5.**
  - (2) preme «Ricevuto» per la casa sbagliata. → accanto al pulsante ci sono sempre mese, chi paga e cifra; dopo gli 8 secondi corregge solo ƎE, con il pezzo 8. **Fino ad allora un «Ricevuto» sbagliato non si toglie,** e un bonifico vero per quel mese finirebbe fra i «Soldi in più»: è un limite, scritto anche in STATUS.md.

## Scheda 3. Sara vede il bonifico sul conto di ƎE

- **Passi oggi:** nessuno. L'app accetta solo contanti e solo per le case che pagano in agenzia.
- **Design già approvato:** «Pagato quando ƎE vede l'incasso sul proprio conto; ricevuta come al banco»; poi la consegna come al banco.
- **Esito che conta:** i soldi giusti al mese giusto della casa giusta, una volta sola, con il giorno vero.
- **Dove può sbagliare:**
  - (4, blocca) **lo stesso bonifico scritto due volte,** da Sara venerdì e da Elena lunedì. Con due acconti il database non se ne accorge, perché le due cifre stanno nel dovuto; con un mese quasi intero la seconda finirebbe sul mese dopo. → Scelta C.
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

## Che cosa hanno cambiato le contro-prove

La prima versione aveva questi buchi, adesso chiusi: gli stessi soldi confermati due volte da Marta a ore di distanza (C); due inquilini che pagano metà ciascuno e una contabile che cancella l'altra (E); «Non è arrivato» che rimetteva «da pagare» davanti a Luca (6); l'avanzo messo da solo sul mese dopo, e senza una fine (5); il bonifico arrivato dopo l'uscita o prima dell'ingresso, rifiutato (D); il file sbagliato che dopo il «Ricevuto» restava aperto (4); un mese pagato e «da confermare» insieme (N); le contabili vecchie che uscivano dall'elenco senza risposta (7); Sara che incassa mentre c'è una contabile in attesa (C). Hanno anche fatto scegliere Typst con 5 foto al posto di un PDF scritto a mano (I).

**La rilettura finale,** di due lettori che non conoscevano queste conclusioni, ha trovato altri due difetti critici, corretti con la scelta C riscritta: lo stesso bonifico che conferma due mesi, e i soldi mandati da ƎE a Marta contati come affitto. E dieci alti, corretti: un «in più» inventato riscrivendo lo stesso bonifico (C); un mese senza niente che spariva il 1° del mese dopo (N); la voce di Sara che contava due volte un «di meno» (C); l'avanzo che non poteva andare a un mese (5); l'estratto conto di chi paga preso per prova (8); il mese perso dopo «Non è arrivato» (6, 7); quattro sull'ordine e sulla grandezza delle sessioni. Una scrittura nello stesso istante, invece, ha sempre retto.

**L'ultima versione, riletta di nuovo:** nessun critico; un alto e sette medi nati dalle correzioni, tutti corretti. L'alto: i soldi messi su aprile dopo la consegna di marzo sarebbero rimasti a ƎE, senza comparire fra le consegne (5). Gli altri: i 20 giorni contati da oggi e non fra gli arrivi (C); l'avanzo di tre mesi, o sul conto di Marta, senza un'uscita (5); un bonifico tutto «in più» fra le consegne da fare; le contabili che si chiudevano troppo presto, o in nessuna sessione (N, 7h); i mesi «da prima di Connetto» (N). Un terzo sguardo, solo sulle ultime correzioni, ha trovato un alto e cinque medi, corretti: i soldi in più **di Marta** messi su aprile avrebbero avuto una ricevuta e una consegna di ƎE.

## Proposte: prima, dopo, perché

Toccano ciò che l'utente ha già deciso, o i soldi. Valgono così finché l'utente non dice altro; **tutte da confermare**. Le più importanti sono le prime quattro. Ciascuna dice quale decisione cambia.

1. **Un bonifico già arrivato a ƎE si registra per la cifra vera, anche se l'incarico non ammette i parziali.**
   *Prima:* «Altrimenti la piattaforma non li registra» (D13, 22/10/2026); l'eccezione del 3/11/2026 vale solo per i soldi arrivati a chi possiede. *Dopo:* la regola resta per i contanti, che al banco si possono ancora rifiutare. Un bonifico è già arrivato: si scrive, il resto resta da pagare, e Sara lo legge prima di confermare.
   *Motivo:* altrimenti Luca risulta uno che non ha pagato niente, Marta non riceve la sua parte e Sara è tentata di scrivere la cifra intera. *Alternative:* rimandare indietro i soldi e farli rifare; aspettare il resto prima di scrivere. *Si disfa* togliendo una regola in un punto solo; gli incassi già scritti restano veri.
2. **L'IBAN entra in Connetto.** Due documenti non vanno d'accordo: la schermata approvata dall'utente (DESIGN.md) mostra intestatario, IBAN e causale con «Copia»; la scelta tecnica della 3c (ARCHITECTURE.md) dice che il conto non è un dato di Connetto.
   *Dopo:* vale la schermata approvata. Quello di Marta lo scrive e lo cambia **solo un operatore, al banco, con lei davanti e il suo documento**: la stessa regola di email e numero (31/10/2026), mai per telefono o email, mai dall'app. L'intestatario si scrive com'è in banca. Connetto si accorge se una cifra è copiata male (ogni IBAN ha due cifre fatte apposta); ogni cambio resta con data e autore, a parte dall'incarico. Lo leggono chi abita oggi (solo se l'incarico dice quel conto), la persona a cui è intestato e ƎE; gli altri proprietari leggono solo il nome. Se cambia la persona indicata, l'IBAN di prima non si mostra più e si legge «chiama ƎE». Quando cambia, la pagina dice «conto cambiato il 2 febbraio» e Sara ristampa il foglio per Luca. Accanto: «ƎE non ti chiede mai per email o SMS di pagare su un altro conto.» Quello di ƎE è uno per tutte le case: si scrive come gli altri dati dell'agenzia, mai da una pagina di ogni giorno. Finché un IBAN manca, resta la frase di oggi.
   *Motivo:* un errore di copiatura manda l'affitto a uno sconosciuto. Farlo scrivere a Marta vorrebbe dire che chi le ruba l'accesso ruba l'affitto. *Alternative:* lasciarlo sulla carta; solo le ultime quattro cifre; in più, un messaggio a Luca quando il conto cambia, senza IBAN: utile a chi ha un bonifico automatico e non apre la pagina, ma è un messaggio nuovo. Va nel parere privacy.
3. **Il conto vero può essere diverso da quello dell'incarico.**
   *Prima:* il canone è pagato «quando lo riceve chi è incaricato» (22/10/2026). *Dopo:* è pagato anche se il **bonifico** arriva all'altro. Lo può scrivere solo Sara, dicendo su quale conto; Marta ha «Ricevuto» nell'app solo dove si paga di solito a lei. I contanti restano com'erano: solo per le case che pagano in agenzia. Quattro casi:
   - *la casa paga in agenzia o a ƎE, il bonifico arriva a ƎE:* il percorso normale, con ricevuta e consegna;
   - *la casa paga in agenzia o a ƎE, il bonifico arriva a Marta:* mese pagato, niente ricevuta, niente consegna. La pagina ricorda a Sara che il compenso di quel mese si regola a parte. Luca legge una volta: «Questo mese i soldi sono andati a Marta Ferri. Dal prossimo mese paga qui: se hai un bonifico automatico, cambia il conto»;
   - *la casa paga a Marta, il bonifico arriva a ƎE:* ricevuta, e consegna della **cifra intera, senza compenso** e senza termine, in agenzia salvo che Marta chieda il bonifico. Oggi il database vieta questa consegna: si riapre solo per questi soldi. Attenzione: Marta vedrà sul conto 1.275,00 € mandati da ƎE, uguali a un affitto; la scelta C glielo ricorda;
   - *il bonifico arriva a un altro proprietario della casa,* per esempio a Paolo, che incassava prima: vale come arrivato a chi possiede. Lo scrive Sara, se l'ha sentito da Paolo, che è chi l'ha ricevuto; Marta lo legge.
   *Motivo:* chi ha un bonifico automatico continua sul conto vecchio, e senza questa strada gli si chiederebbe di pagare due volte. *Alternative:* far rimandare i soldi; aspettare il pezzo 17-bis. *Da chiedere a ƎE:* come si regola il compenso nel secondo e nel terzo caso.
4. **La contabile di Luca la aprono in tre:** chi l'ha caricata, la persona che deve confermare, ƎE. Anna e Paolo leggono che c'è, di chi è e in che stato è, senza aprirla. Se una delle due parti è una società, la apre chi la rappresenta oggi; a tutti gli altri clienti, anche a un altro proprietario, si scrive il nome della società, mai quello di chi la rappresenta (§10.7).
   *Motivo:* porta il conto e magari il saldo di Luca, e la schermata approvata gli promette «la vedranno Marta Ferri e ƎE». È più stretta della scelta del 25/12 per la contabile di ƎE, che Paolo apre perché è la prova anche dei suoi soldi: **conviene decidere le due insieme**, con il parere privacy. Allargare dopo è più facile che richiudere. *Alternativa:* tutti i proprietari di oggi che lo erano il giorno dell'invio, come per quella di ƎE.
   *Quando chi l'ha caricata non abita più lì,* chi possiede non la apre più, salvo che quel mese non sia ancora confermato, manchi una parte o sia contestato (già deciso, ARCHITECTURE.md). Chi abitava apre le **sue** per 5 anni, come le ricevute, perché qui una ricevuta non c'è: è un'aggiunta alla decisione del 31/10/2026.
   *Se era il file sbagliato* (un referto) e Marta ha già confermato: Luca chiama ƎE, e Sara lo nasconde a chi possiede, con il motivo. Il mese resta pagato e il file resta conservato.
5. **Se arriva di più, ciò che avanza non sparisce, e ha una fine.** Nei documenti non c'era una regola.
   *Sul conto di ƎE* Sara scrive la cifra vera. Connetto propone i mesi aperti dal più vecchio; **il mese che viene si aggiunge solo con la sua spunta**, dopo aver sentito Luca, perché potrebbe rivolere i soldi. Ciò che ancora avanza si scrive «in più, di Luca Benassi», anche tutta la cifra se il mese era già pagato. Prima Connetto fa due domande: «Sono altri soldi?» (scelta C) e «Il canone scritto è quello del contratto?», con «Correggi il canone» lì accanto. L'avanzo non entra né nel canone né nella consegna, e sta in «Oggi» fra i «Soldi in più». Ha due uscite, ognuna con la sua cifra, finché non resta niente: tre mesi pagati insieme ne vogliono più di una.
   - **«Metti su aprile»:** da lì è canone come gli altri. È una registrazione nuova, con la sua ricevuta («aprile, dai soldi arrivati il 4 marzo») e **la sua consegna**: se marzo è già stato consegnato a Marta, aprile le arriva lo stesso. Il termine della consegna parte dal giorno in cui si sposta, se no nascerebbe già in ritardo. Non conta come soldi nuovi in «Incassi di oggi».
   - **«Restituito»:** solo con bonifico, com'era arrivato, con giorno e contabile di ƎE, che è la prova. In contanti servirebbe un foglio firmato: non adesso.

   Le stesse tre difese fermano chi lo sposta o lo restituisce due volte, e il database rifiuta uscite più grandi dell'avanzo.
   *Sul conto di Marta* «Ricevuto» vale la cifra dovuta e basta. Il pulsante approvato resta «È arrivato di meno»; sotto si legge «È arrivato di più? Conferma il mese e chiama ƎE.» Sara lo scrive allo stesso modo, e si legge che i soldi li ha Marta. Le uscite sono «Restituito da Marta», detto da lei, con la fonte e senza contabile di ƎE, e «Metti su aprile», che qui vale solo come arrivo a Marta: **niente ricevuta e niente consegna,** perché quei soldi li ha già lei. È anche la strada di quando un mese viene pagato davvero due volte, da Luca e da Anna.
   *Motivo:* la difesa contro il doppio pagamento rifiuta, giustamente, più del dovuto: senza un posto per l'avanzo Sara scriverebbe una cifra falsa. *Alternative:* mettere sempre l'avanzo sul mese che viene, scegliendo al posto di Luca; una ricevuta sola per tutto, che però non segue la seconda consegna; «È arrivata un'altra cifra» al posto di «È arrivato di meno», più completo ma cambia parole approvate.
6. **Una contabile può finire anche con «Non è arrivato».**
   *Prima:* con una contabile da confermare non parte nessun messaggio di ritardo (D23), e non c'è una fine. *Dopo:* resta così, ma se Marta chiama ƎE, come già dice «Non lo vedi ancora?», Sara può segnare «Non è arrivato» con la fonte. Il mese **non torna «da pagare»**: chi legge così paga di nuovo, e il bonifico magari era solo lento. Diventa «non ancora arrivato», e resta fra le «Contabili da confermare» di Sara con questa scritta finché il mese non si chiude, se no sparirebbe da ogni elenco. Non parte nessun messaggio di ritardo, perché Marta lo sa già; dal pezzo 9 il mese è fra i canoni non pagati. Luca legge: «Marta Ferri non vede ancora il bonifico. Prima di rifarlo controlla in banca se è partito. Se è partito, chiama ƎE.» L'IBAN sta sotto, non in primo piano. «Ricevuto» funziona ancora, se i soldi arrivano dopo; una contabile nuova manda a Marta un messaggio nuovo.
   *Motivo:* un bonifico respinto, o la contabile del mese prima, sospenderebbe il mese per sempre. *Alternative:* il pulsante anche a Marta, dopo due giorni lavorativi: comodo, ma aggiunge una scelta a una schermata approvata; una scadenza automatica, che punirebbe Luca se Marta non guarda.
7. **«Contabili da confermare» e «Manca una parte» stanno in «Oggi»,** non nella coda.
   *Prima:* la differenza si trova «nel lavoro in coda fra i canoni non pagati» (3/11/2026). *Dopo:* fino al pezzo 9, che crea quel gruppo, sono in «Oggi» e nella scheda della casa. «Manca una parte» comprende ogni mese pagato in parte, su qualunque conto. Una contabile senza risposta **non esce dall'elenco perché è vecchia:** esce con una risposta, tranne «Non è arrivato», o quando i suoi mesi sono tutti pagati, e le più vecchie stanno in cima; dieci righe, poi quante sono le altre. Se chi deve confermare non ha un account, il mese ci va subito e Luca legge «Lo conferma Marta Ferri tramite ƎE».
   *Motivo:* la coda è la pagina che Sara apre di più, ed è già vicina al limite di velocità che ci siamo dati; «Oggi» ha ancora posto. *In numeri:* la coda è a circa 22 millesimi di secondo su 30, le due ricerche nuove ne chiedono circa 8 (misurate su dati inventati, con un limite di 60 giorni: senza limite vanno rimisurate nella 7f e nella 7i); «Oggi» è a 12,4 su 36. **Nella coda non si aggiunge nessuna lettura.** *Alternativa:* un gruppo nella coda adesso, alzando il limite, che è vietato.
8. **«Ho visto l'estratto conto»: ƎE può chiudere il mese anche se chi ha ricevuto non risponde.**
   *Prima:* il pagamento è confermato da chi ha ricevuto i soldi, o dall'operatore che l'ha sentito da quella persona (D2, 22/10/2026). *Dopo:* resta così; in più Sara può scriverlo se **vede l'estratto del conto che riceve**, con la riga dei soldi in entrata, il giorno e il nome di chi l'ha portato. Mai quello di Luca: dice che i soldi sono usciti, non che sono arrivati. Paolo a voce non basta mai. *Costruita nella 7f, senza il nome di chi ha portato l'estratto (scelta dell'agente, da confermare: ARCHITECTURE.md, «Esiti della sessione 7f»).*
   *Motivo:* se Marta è mancata, è in ospedale o ha venduto la casa, Luca resterebbe per sempre uno che non ha pagato. *Alternative:* aspettare la contestazione del pezzo 8; non prevederlo. *Da sentire nel parere legale.*

## Scelte dell'agente (reversibili, da confermare)

- **A. Nessun doppio pagamento.** *In parole semplici:* se due persone scrivono gli stessi soldi insieme, ne resta uno solo. *Nel dettaglio:* le tre difese del pezzo 5, le stesse per l'incasso con bonifico, il «Ricevuto», il «di meno» e la voce di Sara: numero del modulo; casa bloccata, poi il mese, e rilettura; il database che rifiuta più del dovuto. L'ordine dei blocchi è lo stesso per Sara e per Marta. Chi arriva secondo legge chi ha già scritto, quando e quanto. **Non bastano per due acconti scritti a ore di distanza,** che insieme stanno nel dovuto: per quelli c'è la scelta C.
- **B. Si conferma solo la cifra che si è vista.** Il modulo porta i mesi e la cifra dovuta che erano sullo schermo. Se uno è cambiato, niente si registra e la pagina mostra la cifra nuova. Se è cambiato solo il file della contabile la conferma vale: Marta conferma i soldi, non il foglio. «Di meno» si ricava: è una cifra sotto quella vista.
- **C. «Questi soldi li ho già contati?»** *In parole semplici:* l'affitto è uguale ogni mese, quindi guardando il conto è facile contare due volte lo stesso bonifico. Prima di scrivere dei soldi, chiunque sia, si vede che cosa è già scritto.
  - *Che cosa si vede, sempre:* gli ultimi soldi già scritti per quella casa, **di qualunque mese, cifra e mezzo**, su tutti e due i conti, compresi i bonifici che ƎE ha mandato a Marta. Per Marta: «L'ultimo che hai confermato: 1.275,00 € per marzo, il 1° aprile». Per Sara anche quelli dello stesso inquilino in altre case: un bonifico solo può pagarne due.
  - *Bisogna dire* «**Sono altri soldi**» prima di confermare in due casi: se **quel mese ha già dei soldi**, di qualunque data; o se fra i due arrivi, prima o dopo, passano **meno di 20 giorni**. Si contano i giorni fra gli arrivi, non da oggi: Elena può rileggere a fine mese un bonifico del 4. Se a uno dei due manca il giorno di arrivo, come nel «Ricevuto» di Marta, si confrontano per tutti e due i giorni in cui sono stati scritti. Per «Metti su aprile» la domanda non c'è, perché non sono soldi nuovi, e nell'elenco si vede il bonifico com'è arrivato, con la cifra intera. Lo controlla anche il server, e la risposta resta scritta.
  - *I contanti al banco* restano com'erano, con l'avviso di oggi: quei soldi Sara li ha in mano.
  - *Se è arrivata una contabile* della stessa persona, fra le risposte c'è «**È quello che ho già confermato**»: risponde alla contabile e non aggiunge soldi. Se è di un'altra persona la pagina dice di chi erano i soldi già contati, e quella risposta viene dopo: Luca e Anna possono pagare metà uguali.
  - *Prima di incassare,* contanti o bonifico, per un mese con una contabile in attesa, Sara legge «Luca Benassi ha mandato una contabile il 3 marzo: Marta Ferri non ha ancora risposto».
  - **Allarga la decisione del 31/10/2026** («stesso giorno, stessa locazione e stesso importo: avviso, non blocco»): resta un avviso, ma guarda più lontano e chiede una risposta. A Marta aggiunge un tocco, solo quando serve, a una schermata approvata.
  - *Alternativa:* il numero dell'operazione della banca, come campo che avvisa: più sicuro, ma non si sa se ƎE lo vede sull'estratto, e Marta non lo scriverebbe. Da chiedere.
- **D. Due giorni, sempre.** Il **giorno di arrivo**, quello della banca: Sara lo scrive, è obbligatorio, mai nel futuro nemmeno per il database, sta sulla ricevuta e fa partire il termine della consegna. Il **giorno in cui si registra**, che mette Connetto. Nessuna prova da caricare: il conto l'ha davanti Sara. Attivazione e firme si guardano il giorno della registrazione. **Chi paga è un inquilino della locazione di quel mese,** anche già finita o non ancora cominciata: il bonifico dell'ultimo mese può arrivare due giorni dopo l'uscita, e il primo prima dell'ingresso. *Marta* preme e basta, com'è approvato: Luca legge «confermato il 29 marzo, contabile inviata il 5 marzo», mai «pagato il»; il ritardo non si conta mai dal giorno del tocco. Quando Sara scrive a voce può aggiungere il giorno, se Marta lo dice.
- **E. Una contabile vale per uno o più mesi,** dal più vecchio aperto a quello che viene; il predefinito è uno, il più vecchio, e nessuno è obbligato a scegliere. **Ce n'è al massimo una in attesa per persona e per mese:** se Luca e Anna pagano metà ciascuno, ognuno manda la sua e Marta le vede tutte e due, con il nome. La domanda resta sulla cifra intera del mese; con due in attesa «È arrivato di meno» chiede anche di chi sono i soldi arrivati. Se i mesi sono due, una cifra più bassa va dal mese più vecchio, e Marta lo legge prima di confermare. Chi ha fatto due bonifici mette i due fogli insieme. Dopo «è arrivato di meno» se ne carica una nuova per la differenza.
- **F. Sostituire.** Ognuno solo la sua. *Prima della conferma:* si può, quella di prima resta e la aprono solo chi l'ha caricata e ƎE; a Marta non parte un secondo messaggio. *Dopo la conferma:* no; se il file era sbagliato c'è la strada della proposta 4. *Se intanto il mese è stato pagato,* il file non si salva, nessun messaggio parte e Luca legge chi l'ha confermato e quando.
- **G. Chi conferma.** La persona indicata per il conto valido in quel mese, che possiede ancora la casa; per una società, chi la rappresenta **il giorno in cui conferma**. Chi ha comprato non conferma mai un mese di prima. Sara al posto suo, con due sole strade: **l'ha sentito da quella persona** («Al telefono», «Di persona», «Per email»), oppure «**Ho visto l'estratto conto**» (proposta 8). Per i soldi arrivati a un altro proprietario conferma lui, che li ha ricevuti (proposta 3).
- **H. «Bonifici attesi»,** una pagina aperta da «Oggi»: le case che pagano sul conto di ƎE con il mese ancora aperto, dalla più vecchia, con chi paga, quanto e la causale; si cerca per nome o per cifra. Sotto, i bonifici già registrati negli ultimi 20 giorni, così Elena riconosce quello di Sara. Due attese con la stessa cifra lo dicono. Dal pezzo 9 i mesi in ritardo passano nella coda e qui restano gli altri. Se la misura non sta nei limiti, resta la ricerca dalla scheda della casa.
- **I. Le foto.** *In parole semplici:* una foto grande può spegnere l'app per tutti, quindi il telefono la rimpicciolisce prima di mandarla e il server ne apre una per volta. **Cambia due punti della decisione del 2/11/2026:** le pagine fotografate sono al massimo 5 invece di 20, e un PDF e delle foto non si mescolano. *Nel dettaglio:* il telefono le raddrizza e le riduce **sempre** a circa 2000 punti, anche con «Usa così com'è» e anche se lo strumento che raddrizza o quello che legge non partono: per ridurre basta il browser, senza librerie. Manda **solo JPEG**; il server rilegge le misure dall'inizio del file, rifiuta oltre 8 milioni di punti e riscrive una foto per volta con sharp **in un programma a parte**, che si apre e si chiude. **Al massimo 5 pagine fotografate** per documento, unite con Typst com'è deciso in ARCHITECTURE.md: una contabile è un foglio o due, e con 10 pagine Typst si ferma contro il tetto di oggi, 120 MB, che conta anche la memoria chiesta e non usata (ne usa 94; con 20 pagine 168–263). I PDF restano fino a 20 pagine; le 20 pagine fotografate si riprendono con il pezzo 12, dove servono. I lavori pesanti stanno in una fila sola, **il banco passa davanti**: una ricevuta aspetta al massimo la foto in corso, che ha un tempo suo e corto. Per le ricevute il tempo massimo resta quello di oggi, attesa compresa, perché intanto l'incasso è fermo; solo per le foto parte quando tocca a loro. Le pagine lasciate a metà si cancellano da sole. *Alternativa:* copiare le pagine nel PDF con codice nostro, leggero (63 MB con 20 pagine) ma fragile da tenere. *Riserva,* se la misura della 7j non sta sotto 230 MB su 256: prima solo PDF, poi si scrive all'utente il costo del contenitore più grande; niente si compra. *Dal 27/12/2026 (sessione 7j, da confermare):* i punti sono al massimo **4 milioni**, e solo JPEG normali: con 8 la memoria non bastava. La misura passa con 179 MB, sotto il limite più severo di 210 (ARCHITECTURE.md, «Esiti della sessione 7j»).
- **J. La stessa contabile usata due volte.** La cifra letta **non** può riconoscerla quando i file sono diversi: l'affitto è uguale ogni mese. Corregge ciò che dicevano STATUS.md e gli esiti della 6e. Connetto riconosce solo lo stesso file, guardandolo **com'è arrivato**, prima di riscriverlo: serve per i PDF, poco per le foto. Avvisa Luca solo sui suoi file di quella casa, e ƎE nella pagina del mese; mai un blocco. I soldi non ne dipendono: contano solo se qualcuno li vede sul conto.
- **K. La contabile di Sara** (la consegna del pezzo 6) usa lo stesso caricamento: foto, foglio raddrizzato e lettura del netto prima dell'invio.
- **L. I messaggi.** «Contabile da confermare» solo a chi deve confermare, senza cifre: uno per la prima contabile di ogni persona e mese, e di nuovo se ne arriva una dopo «Non è arrivato» o «di meno». Una sostituzione non ne manda. Chi ha pagato si prende dalla contabile; se non c'è, vale per tutti gli inquilini di quel mese. Dopo «Ricevuto» parte «canone pagato», o «acconto pagato», a chi ha pagato e a chi riceve, come oggi (scelta della 6d). Nessun messaggio nuovo quando cambia l'IBAN: lo dice la pagina, con la data.
- **M. La ricevuta** del bonifico su ƎE è quella del pezzo 5: mezzo «bonifico», «arrivato sul conto di ƎE il 4 marzo 2027», registrata il 5. Il numero, **solo per il bonifico**, è della serie dell'anno in cui si registra (il foglio di carta tiene il suo), perché quella dell'anno finito non si riapra a gennaio. *Da chiedere al commercialista,* con il bollo e la firma: chi paga con bonifico non è al banco, e la ricevuta di oggi dice che l'originale è il foglio firmato dato in agenzia: per il bonifico quella frase cambia. Se arriva di più, la ricevuta porta tutta la cifra ricevuta, i mesi pagati e la riga «in più: 10,00 €»; la legge chi già apre la ricevuta. Se il mese era già pagato, porta solo quella riga. *Sul conto di Marta* Luca trova in «Ricevute» la riga «Marta Ferri ha confermato 1.275,00 € il 5 marzo» con la sua contabile, e «Se ti serve una ricevuta firmata, chiedila a Marta Ferri». *Parere legale* su che cosa vale.
- **N. Il mese che aspetta non sparisce, e quello pagato non «aspetta».** «Da confermare» vuol dire: una contabile senza risposta **e** il mese non tutto pagato. La risposta si scrive una volta sola sulla contabile: arrivato, arrivato di meno, è quello già confermato, non è arrivato. A queste se ne aggiunge una che scrive Sara registrando un bonifico: «arrivato a ƎE». Quando **tutti i mesi** di una contabile sono pagati per un'altra strada, la contabile si chiude da sola; se ne copre due e uno solo è pagato, resta in attesa per l'altro; se poi arrivano anche quei soldi, vale la proposta 5. Oggi le pagine dei clienti partono dal mese in corso: **ogni mese ancora aperto resta in vista, il più vecchio per primo,** anche se nessuno ha mandato niente. Se no il 1° aprile marzo sparirebbe, e Marta confermerebbe su aprile i soldi di marzo. È la regola di PRODUCT.md §10.3, «al mese più vecchio»; se intanto è cambiato l'inquilino, il mese resta di chi c'era. I mesi «da prima di Connetto» restano fuori: fino al pezzo 9 li vede solo ƎE (docs/PIANO.md); per Luca e Marta «il più vecchio» è il più vecchio fra quelli che vedono. «Carica la contabile» e «Ricevuto» valgono anche per il mese che viene, se si paga prima. Chi non abita più lì e ha un mese aperto legge «Per questo mese chiama ƎE». Il totale dei mesi aperti e l'elenco per tutta l'agenzia restano al pezzo 9.
- **O. Nomi e testi** nuovi in attesa come gli altri, fino al pezzo 13.

## Testi (dell'agente, in attesa)

| Dove | Testo |
|---|---|
| Luca, conto di ƎE | «Se hai già fatto il bonifico non devi fare altro: ƎE lo segna quando arriva, di solito entro due giorni lavorativi.» |
| Marta, senza contabile | «Hai già visto i soldi di marzo sul conto?» con «Ricevuto» e «È arrivato di meno» |
| Marta, contabile per soldi già confermati | «Luca Benassi ha mandato una contabile. Hai già confermato 500,00 € il 3 aprile: sono questi?» con «È quello che ho già confermato» e «Sono arrivati altri soldi» |
| Marta, prima di «Ricevuto», quando la scelta C lo chiede | «Hai già confermato 1.275,00 € per marzo, il 1° aprile. Questi sono altri soldi?» con «Sì, sono altri» |
| Marta, resto di un mese | «Vedi altri 95,00 € sul tuo conto?» |
| Luca, dopo «di meno» | «Aprile: manca ancora una parte» (disegno 10) |
| Sara, bonifico più basso | «Mancheranno 10,00 €. L'incarico non ammette i parziali, ma questi soldi sono già arrivati: si registrano così, e il resto resta da pagare.» (disegno 11) |
| Luca, dopo «Non è arrivato» | «Marta Ferri non vede ancora il bonifico. Prima di rifarlo controlla in banca se è partito. Se è partito, chiama ƎE.» |
| Il telefono non riesce a ridurre la foto | «Non riusciamo a preparare questa foto. Rifalla, manda il PDF della banca o prova da un altro telefono.» |
| Più di 5 foto | «Al massimo 5 foto. Se il documento è più lungo, manda il PDF della banca.» |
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
| 1 | Alta | 04, computer | gli angoli disegnati non stavano sul foglio: chi guarda corregge un foglio già giusto | corretto: angoli legati alla foto e non al riquadro; è anche una regola per la 7k | Integrazione, WCAG 1.3.1 per analogia |
| 2 | Alta | 03, telefono | l'anteprima grande spingeva «Invia» fuori dallo schermo | corretto: anteprima più bassa | P03 (la prima domanda è «è il foglio giusto?») |
| 3 | Media | 10 | «mancano 95,00 €» due volte, nel titolo e sotto | corretto: il titolo dice «manca ancora una parte», la cifra una volta | P02 |
| 4 | Media | 03 e 04 | due nomi inventati per strumenti che ne hanno già uno approvato | corretto: «Usa così com'è»; gli angoli solo quando lo strumento non è sicuro | Integrazione, coerenza |
| 5 | Media | 03 | «Invia a Marta Ferri» può sembrare l'invio dei soldi | non cambiato: è un testo approvato; proposta scritta sotto «Testi» | P03 |
| 6 | Media | 12 | Sara non aveva dove scrivere il giorno detto da Marta | corretto: campo facoltativo | P10 |
| 7 | Bassa | 08 e 09 | tre strade oltre a «Ricevuto» | tenute: sono approvate; «Ricevuto» resta l'unico pulsante pieno | P02 |

**Da conservare:** il conto con il nome di chi riceve sopra l'IBAN; la frase «quando risulta pagato» accanto al pulsante; la stessa forma della consegna inviata. **Non verificabile da qui:** le interazioni, il fuoco, uno screen reader, un telefono vero, persone. **Da disegnare nella sessione che le costruisce:** ciò che avanza (7c), «Bonifici attesi» e l'IBAN (7d), «Ho visto l'estratto conto» (7f), «È quello che ho già confermato» e due contabili insieme (7h), «Non è arrivato» e «Contabili da confermare» in «Oggi» (7i), la fila di più pagine e le attese (7k, *fatto*), il controllo che non parte (7l, *fatto*).

## Prove da scrivere prima del codice (viste rosse)

- **Un conto solo del mese:** «quanto manca» è uguale nel database, nella casa di Luca, in quella di Marta, nella pagina della persona e al banco, per ogni modo di pagare: contanti, carta, bonifico a ƎE, «Ricevuto», «di meno», voce di Sara. Oggi la casa di Luca fa il conto da sola, e direbbe «da pagare» dopo il «Ricevuto».
- **Doppio pagamento:** dieci «Ricevuto» nello stesso istante; due telefoni; la risposta persa dopo la scrittura; Marta che preme mentre Sara scrive la sua voce; Marta che preme mentre Sara registra un bonifico a ƎE per lo stesso mese; una scrittura diretta nel database oltre il dovuto. Una riga sola, e chi arriva secondo lo legge.
- **Gli stessi soldi, in momenti diversi** (scelta C), ognuna senza la risposta «Sono altri soldi» rifiutata anche dal server:
  - marzo confermato il 1° aprile, e il 6 aprile «Ricevuto» su aprile;
  - 1.275,00 € mandati da ƎE a Marta il 2 aprile, e «Ricevuto» su aprile (nella 7e cambiando l'incarico in mezzo; di nuovo nella 7g, con il terzo caso della proposta 3);
  - «di meno, 500,00 €», e il giorno dopo la voce di Sara per gli altri 775,00 €;
  - «di meno, 500,00 €», poi la contabile di quei 500,00 €: «È quello che ho già confermato» lascia 775,00 € da pagare;
  - 400,00 € venerdì e 400,00 € lunedì da Sara e da Elena, su 800,00 €; e gli stessi riscritti 25 giorni dopo;
  - marzo confermato da Marta il 28 marzo, e il 2 aprile Sara che scrive su aprile gli stessi soldi, arrivati il 5 marzo, dall'estratto conto;
  - un bonifico di 2.075,00 € diviso da Sara su due case, e lunedì scritto intero da Elena su una: non deve nascere un «in più».
- **Due inquilini, metà ciascuno:** due contabili in attesa, nessuna sostituisce l'altra; con la sola prima metà il mese resta aperto per l'altra, e la seconda metà, uguale, si può confermare.
- **Due strade per lo stesso mese:** una contabile in attesa e Sara che incassa: lo legge prima di confermare.
- **Cifre viste:** correzione del canone e «Ricevuto» insieme, nei due ordini: mai una conferma con una cifra diversa da quella vista. Sostituzione e «Ricevuto» insieme: la conferma vale, e resta scritto quale file c'era.
- **Parziale con un incarico che non lo ammette** (la prova in più del pezzo): bonifico a ƎE accettato, «di meno» accettato, contanti al banco rifiutati.
- **Di più:** 2.550,00 € su due mesi, una ricevuta sola; 1.285,00 € con l'ultimo mese della locazione, 10,00 € «in più»; 1.275,00 € con il mese già pagato, tutti «in più»; «Metti su aprile» e «Restituito» premuti insieme da due operatrici, ne vale uno; **«Metti su aprile» dopo che marzo è stato consegnato,** in contanti e con bonifico: aprile entra fra le consegne da fare, e il «Ricevuto» di Marta su marzo funziona ancora; un bonifico tutto «in più» non compare mai fra le consegne; 3.825,00 € per tre mesi, usati in due volte; il bonifico di 2.550,00 € riletto da Elena dopo lo spostamento, che lo trova con la cifra intera; uscite più grandi dell'avanzo rifiutate anche dal database. Per i soldi in più sul conto di Marta (7f): spostati su aprile, nessuna ricevuta e nessuna consegna. La somma è sempre la cifra arrivata, la consegna non conta l'avanzo finché è «in più», e il mese che viene non si riempie da solo.
- **Il conto diverso dall'incarico,** nei quattro casi della proposta 3 (il primo nella 7b, gli altri nella 7g): mese pagato; ricevuta e consegna solo per i soldi arrivati a ƎE; nel terzo la consegna è della cifra intera e per gli altri soldi di quella casa resta vietata.
- **Niente di ƎE dove ƎE non c'entra:** dopo un «Ricevuto» nessuna ricevuta, il numero non avanza, niente fra le consegne né in «Incassi di oggi», nessun effetto sui contanti del giorno.
- **Le date:** domani rifiutata, anche scrivendo nel database; dodici giorni fa accettata; arrivo due giorni dopo l'uscita e tre giorni prima dell'ingresso accettati per il mese giusto; arrivo il 31 dicembre e registrazione il 4 gennaio, numero dell'anno nuovo e quello vecchio fermo.
- **Nessun mese sparisce:** marzo senza niente il 1° aprile, dopo «Non è arrivato», dopo un «Ricevuto» chiuso prima degli 8 secondi, con un inquilino nuovo dal 1° aprile: sempre in vista, e sempre in un elenco di Sara se c'è qualcosa da fare.
- **La contabile:** cinque passi in fila (carica, sostituisci, «di meno», contabile per il resto, «Ricevuto») con lo stato giusto a ogni passo e tutte leggibili; caricata mentre il mese si chiude; la seconda sostituzione senza messaggio; dopo «Non è arrivato» il mese non è «da pagare» e la contabile nuova manda un messaggio; caricata dopo che il mese è pagato: rifiutata, con chi l'ha confermato e quando; il mese pagato in agenzia chiude la contabile, ma una contabile per due mesi resta in attesa per quello ancora aperto.
- **Permessi,** con l'indirizzo scritto a mano, per tutte le persone di §10.7: chi carica, chi conferma, chi apre il file, chi legge l'IBAN. Anna e Paolo, Giulia Neri, chi abitava prima, chi possiede un'altra casa, chi ha comprato, un'operatrice di un'altra agenzia. L'IBAN non deve esserci nemmeno nei dati nascosti della pagina, e il nome di chi rappresenta una società non arriva mai a un altro cliente. Da correggere nella 7e anche nella consegna del pezzo 6: se una società possiede insieme a Paolo, dopo il «Ricevuto» lui legge «confermata da» con il nome della persona, invece della società (letto nel codice, `app/src/clienti/casa.ts`, non provato).
- **L'IBAN:** una cifra sbagliata rifiutata; un cliente non lo cambia; cambia la persona indicata e non si mostra più.
- **File finti, rotti, enormi:** un PDF rinominato .jpg, una foto troncata, 256 milioni di punti in 1,5 MB, 49 milioni «progressiva», 21 pagine, 6 foto, 21 MB, una rete che cade alla terza foto. Una frase chiara, niente nel database, l'app resta accesa. Il PDF finito non contiene luogo né ora dello scatto.
- **La memoria,** all'inizio della 7j: il carico della 6f nel contenitore da 256 MB, più venti foto da due clienti: picco sotto 230 MB. Se non regge ci si ferma.
- **Nessuna richiesta a siti esterni** durante il caricamento, e nessuna libreria scaricata finché non arriva un file.
- **La velocità:** prima i **dati grandi con i bonifici**, che oggi non ne hanno nemmeno uno, perciò il controllo sarebbe verde senza guardare niente. La coda con lo stesso numero di letture di adesso.

## Storie di prova

Tre, in [docs/storie-di-prova.md](../../docs/storie-di-prova.md), «Pezzo 7», **da confermare**: Luca paga sul conto di Marta e la foto sbagliata non parte; è arrivato di meno e il resto si conferma una volta sola; Davide paga sul conto di ƎE e mancano 10 euro.

## Divisione in sessioni (proposta dell'agente)

**Dal 25/12/2026 si fanno in dieci,** approvate dall'utente il 26/12/2026: l'ordine e che cosa si sposta sono sotto la tabella.

Prima ciò che regge il resto. Tutte le sessioni dalla 7a alla 7l toccano denaro, file o permessi: ciascuna chiude con prove, revisione delle pagine (se ne tocca), OCR, `sentry-security-review` e **rilettura indipendente dell'ultima versione**, comprese le correzioni nate dalla revisione OCR.

| Sessione | Che cosa si costruisce | ultracode |
|---|---|---|
| **7a Un conto del mese solo** | I dati grandi con i bonifici, e la misura delle pagine di oggi. Tutte le pagine leggono «quanto manca» dallo stesso posto. Nel database l'arrivo a chi possiede, con le parti in comune e le tre difese; come si trovano in fretta i mesi pagati in parte, compresi gli acconti di prima. Nessuna pagina nuova | **sì:** un errore qui si paga in tutte le altre; servono più persone finte che provano a pagare due volte |
| **7b Il bonifico sul conto di ƎE** | «Registra il bonifico», dalla scheda della casa e dalla pagina della persona: giorno di arrivo, di meno, «Sono altri soldi» per Sara, chi è uscito o non è ancora entrato, ricevuta e anno del numero, «Incassi di oggi», ciò che leggono Davide e Andrea, la consegna dopo. Più del dovuto si rifiuta fino alla 7c | **sì:** denaro, ricevuta e consegna insieme |
| **7c Quando arriva di più** | Il mese che viene con la spunta, «in più», «Metti su aprile» con la sua ricevuta e la sua consegna, «Restituito», «Soldi in più» in «Oggi», la riga sulla ricevuta | **sì:** riapre la regola del database per cui i mesi fanno sempre la cifra dell'incasso |
| **7d Dove si paga** | L'IBAN di Marta e di ƎE, «Copia», il foglio «Dove si paga», «Bonifici attesi». Da qui la storia 3 è intera | no: poche regole; basta la rilettura sui permessi (*dal 26/12/2026 consigliato:* cambia anche chi apre un file) |
| **7e Marta ha ricevuto** | «Ricevuto» senza contabile, «È arrivato di meno», «Sono altri soldi» per Marta, ciò che leggono Luca, Anna e Paolo, i mesi aperti che non spariscono, i messaggi | **sì:** gli stessi soldi scritti due volte, insieme e a ore di distanza |
| **7f Sara scrive per Marta** | «Soldi arrivati a Marta Ferri»: la voce, «Ho visto l'estratto conto», ciò che Marta ha in più, «Manca una parte» in «Oggi», con la misura | **sì:** Sara e Marta che scrivono nello stesso istante |
| **7g Sul conto sbagliato** | Gli ultimi tre casi della proposta 3: la casa che paga a ƎE e il bonifico andato a Marta, il contrario con la consegna della cifra intera, l'altro proprietario | **sì:** riapre la regola che vieta le consegne per le case che pagano a chi possiede |
| **7h La contabile di Luca** | Con il solo PDF: caricarla per uno o più mesi, sostituirla, chi la apre, «da confermare», «È quello che ho già confermato», «arrivato a ƎE» e la contabile che si chiude da sola, due inquilini, il messaggio. Da qui la storia 2 è intera | **sì:** permessi, e il primo file di un cliente; servono lettori diversi |
| **7i Quando qualcosa non torna** | «Non è arrivato», il file sbagliato da nascondere, l'avviso sullo stesso file, chi non ha l'account, «Contabili da confermare» in «Oggi» con la misura, la contabile in attesa mentre Sara incassa | no: regole piccole e separate; basta la rilettura |
| **7j Le foto sul server** | **Prima la misura della memoria.** Poi una foto per volta in un programma a parte, fino a 5 pagine unite, la fila con il banco davanti, le pagine a metà. Nessuna pagina nuova | no: le misure si fanno una alla volta, a macchina ferma; più agenti insieme le falserebbero |
| **7k Controlla il foglio** | La schermata: foto ridotta sempre, angoli anche da tastiera, più pagine, HEIC, le attese e gli errori; la regola che la pagina non chiama siti esterni | no: una schermata sola, da guardare a occhio |
| **7l È il file giusto?** *(fatta il 28/12/2026)* | La cifra letta prima dell'invio, i tre avvisi, la foto e la lettura anche per la contabile di Sara. Da qui la storia 1 è intera, provata nel browser | no |
| **7m Controlli** | La fine del pezzo (docs/PIANO.md, punto 4): storie, denaro sotto sforzo, memoria, velocità, dati limite, clienti simulati, sicurezza sul pezzo intero | **sì:** clienti simulati e lettori indipendenti |
| **7n Resoconto** | Correzioni rimaste, resoconto, che cosa resta fuori. Poi **ci si ferma e si aspetta l'utente** | no |

### Dieci sessioni invece di quattordici *(25/12/2026, scelta dell'agente; approvate dall'utente il 26/12/2026)*

La tabella qui sopra resta, perché dice che cosa c'è in ogni parte. Cambia **quando** si fa. *Motivo:* dopo la revisione tre lettori indipendenti (ciò che è approvato, le dipendenze nel codice, la vita in agenzia) hanno riletto la divisione: molte righe sono casi rari che la revisione ha aggiunto di suo e che l'utente non ha ancora confermato. Il nucleo si finisce prima, e il resto va nel pezzo che riapre già quelle pagine. *Alternativa:* le quattordici sessioni, come sopra; se l'utente lo dice prima della fine della 7b si torna indietro senza rifare niente. I nomi delle sessioni non cambiano.

**L'ordine:** 7a e 7b (fatte il 25/12/2026), 7d, 7e, 7f e 7h (fatte il 26/12/2026), 7j e 7k (fatte il 27/12/2026), 7l (fatta il 28/12/2026), 7m con dentro il resoconto della 7n.

| Sessione | Che cosa cambia |
|---|---|
| **7b** | Prende dalla 7c la spunta del mese che viene. Se arriva più di quanto manca, la pagina e il database rifiutano, e la frase nuova dice di **non scrivere una cifra diversa da quella della banca**: quella di oggi, «il resto si dà indietro e non si registra», è falsa per un bonifico già arrivato |
| **7d** | ***Fatta il 26/12/2026** (ARCHITECTURE.md, «Esiti della sessione 7d»).* *Dal 26/12/2026, per prima cosa:* la contabile di ƎE solo a chi ha ricevuto quei soldi e a ƎE. Poi l'IBAN con la base della verifica, e il foglio che torna da consegnare se il conto cambia (docs/PIANO.md, riga 7). Senza «Bonifici attesi»: Sara cerca per nome. *Dalla 7b:* la casa di chi paga sul conto di ƎE dice ancora «i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia»: con l'IBAN in pagina la frase cambia |
| **7e** | ***Fatta il 26/12/2026** (ARCHITECTURE.md, «Esiti della sessione 7e»).* *Dal 26/12/2026:* «Ricevuto» in «Da fare» dal giorno dopo la scadenza anche senza contabile; con la stessa cifra «Sono altri soldi» guarda anche i giorni in cui sono stati scritti. *Dalla 7a:* dopo «registrato» la pagina rilegge dal database quanto e per quali mesi, e non ripete ciò che ha inviato: se la rete è caduta e il modulo torna con un'altra cifra, vale la prima. La pagina passa dal guardiano e dalla sessione, come il «Ricevuto» del pezzo 6. Due testi da sistemare, in STATUS.md, sezione della 7a: il messaggio quando in agenzia c'è solo una parte, e «Arrivati a chi possiede» letto da un altro proprietario. Il nome di chi rappresenta una società non arriva a un altro cliente, nemmeno nella consegna del pezzo 6 («Prove da scrivere prima del codice», «Permessi»). *Dalla rilettura finale della 7b,* perché qui si riapre la lettura di «Sono altri soldi» (`bonifico.server.ts`): se l'affitto è rifatto nella stessa casa e l'ingresso di una persona nuova è ancora vuoto, la domanda non compare; in `daQuando` vale la decorrenza dell'affitto, `coalesce(x.dal, l.dal)`, prova rossa prima. Oggi nessuna pagina crea quel caso. Mancano due prove: il coinquilino senza giorno d'ingresso nello stesso affitto, e «oggi» in chi rappresenta una società quando si guarda se due affitti hanno qualcuno in comune |
| **7f** | ***Fatta il 26/12/2026** (ARCHITECTURE.md, «Esiti della sessione 7f»).* La conferma detta a voce o per email, anche per chi non ha l'account, e *dal 26/12/2026* anche «Ho visto l'estratto conto», che era rimandato al pezzo 8: vale anche per una società che oggi nessuno rappresenta. Quanto manca si vede nella scheda della casa anche dove si paga a chi possiede. Nel riquadro dell'attivazione una riga avvisa: «Nessun inquilino ancora: senza, non si registrano gli incassi». *Dalla 7a:* se oggi nessuno rappresenta la società, il servizio risponde `senza-rappresentante`: serve la frase per Sara |
| **7h** | ***Fatta il 26/12/2026** (ARCHITECTURE.md, «Esiti della sessione 7h»), tranne la contabile mostrata a un altro inquilino, passata al pezzo 12.* *Dalla 7e:* la riga «Marta Ferri ha confermato…» in «Ricevute» (scelta M). *Dal 26/12/2026* Luca può mostrare la contabile a un altro inquilino della stessa casa, e toglierla; se Marta non ha un account, Luca legge «Lo conferma Marta Ferri tramite ƎE». Senza «arrivato a ƎE» e senza le contabili di chi non abita più lì. Lascia il posto a «Non è arrivato» e conserva il segno di riconoscimento del file com'è arrivato, prima di ogni riduzione: serve per riconoscere lo stesso file |
| **7m** | Prova anche i rifiuti provvisori, dalla pagina e scrivendo nel database. *Dal 26/12/2026:* la storia 4 e due frasi in «Registra il bonifico», quanto è in più («Sono 10,00 € più di quanto manca») e quanto va in anticipo («225,00 € vanno su aprile, in anticipo»). *Dalla rilettura finale della 7b:* a chi deve ancora entrare e non ha ancora un mese si legge «I mesi di … sono tutti pagati», ma non ha pagato niente: serve un'altra frase; e i dati grandi, che si fermano a dicembre 2026, arrivano fino al mese in corso, se no il controllo di velocità misura sempre meno righe |

**Obbligatorio prima dei clienti veri,** nel pezzo che lo riceve. *Dal 26/12/2026 l'elenco completo e aggiornato è solo in* [docs/PIANO.md](../../docs/PIANO.md); questa tabella dice da dove si è partiti:

| Pezzo | Che cosa riceve |
|---|---|
| **8** | I soldi in più, a ƎE e a chi possiede (7c, e la parte della 7f); il file sbagliato da nascondere (*«Ho visto l'estratto conto» il 26/12/2026 è passato alla 7f*) |
| **9** | «Non è arrivato», «Contabili da confermare», «Manca una parte», «Bonifici attesi» |
| **17** | Le contabili di chi non abita più lì |
| **17-bis** | I soldi sul conto diverso dall'incarico (7g); l'avviso a Sara che incassa con una contabile in attesa. *Dalla 7a,* in `puo_ricevere_il_canone`: un mese pagato in anticipo sul conto di prima resta di chi l'ha avuto se il giorno d'arrivo è prima della versione nuova (oggi, con la versione scritta entro il 1° del mese, non lo può scrivere nessuno); chi vende e ricompra; `attiva_dal` che non si sposta più |
| **12** | L'avviso sullo stesso file caricato due volte; *dalla 7h* la contabile mostrata a un altro inquilino, e tolta |

**Controllato nel codice nella 7a:** i rifiuti provvisori reggono. Più del dovuto non passa nemmeno scrivendo nel database (`parte_dell_incasso_entro_il_dovuto`, e le parti fanno sempre il totale); un bonifico in agenzia è rifiutato finché la 7b non apre la sua strada. Ogni arrivo dice già a chi sono andati i soldi, quindi ciò che si rimanda si aggiunge senza rifare niente. *Il prezzo:* fino al pezzo 8 un bonifico più alto del dovuto non si può scrivere da nessuna parte, e Sara deve segnarselo fuori da Connetto; per questo è obbligatorio prima dei clienti veri.

*Alternativa scartata nella revisione:* unire 7b e 7c, 7e e 7f, 7h e 7i, 7k e 7l, per farne dieci. Il pezzo 6 ha mostrato che le ultime correzioni di una sessione piena sono quelle che portano i difetti. Se una sessione finisce presto, la successiva può partire prima.

## Collocazioni nel piano (proposte dell'agente)

- **Dal pezzo 12 al 7:** la prova di sharp con una foto grande nei 256 MB. Il 12 riusa questo caricamento, e porta da 5 a 20 le pagine fotografate.
- **Pezzo 8:** annullare un bonifico scritto per sbaglio, stornato dalla banca, o un «Ricevuto» dato alla casa sbagliata. Fino ad allora non c'è una strada, come per l'incasso. Ci va anche il canone corretto **sotto** quanto è già arrivato: oggi quel mese resta com'era (regola del 23/12/2026) e si leggerebbe «manca» una cifra che non manca; con i bonifici parziali capiterà più spesso.
- **Pezzo 9:** il gruppo «canoni non pagati» nella coda prende le differenze da «Oggi» (*con le dieci sessioni nascono lì*); l'elenco completo dei mesi aperti. Come si trovano in fretta i mesi pagati in parte: ARCHITECTURE.md, «Esiti della sessione 7a». Il conto di tutti i mesi aperti dell'agenzia, senza un filtro, chiede circa 3 secondi (misurato): va progettato prima.
- **Pezzo 17-bis:** cambiare in Connetto dove si paga una casa già attiva.

## Fatti da verificare e dati mancanti

- **Il deposito** mandato con bonifico insieme al primo mese non è canone, e nemmeno da restituire. PRODUCT.md §10.3 ne parla solo per il banco: finché non c'è una regola, resta fra i «Soldi in più», con una nota. Da chiedere a ƎE se capita.
- **Dal collaboratore di ƎE** (nessun messaggio parte da qui; li porta l'utente): quanti pagano con bonifico e su quale conto; chi guarda il conto e ogni quanto; se l'estratto mostra il numero dell'operazione; intestatario e IBAN di ƎE; dove tiene gli IBAN dei proprietari; che cosa fa quando arriva di meno, di più, o sul conto sbagliato, e il compenso in quel caso; se una banca trattiene la commissione e manca 1 €, **chi può dire «va bene così»** e fino a quanto. Oggi non c'è un modo: il mese resta aperto per 1 €.
- **Pareri, prima dei clienti veri:** *commercialista,* anno del numero, bollo e firma della ricevuta per un bonifico; *legale,* che cosa vale il «Ricevuto» di Marta per Luca, e un bonifico parziale accettato; *privacy,* IBAN e contabili.
- **Non provato:** persone vere, contabili vere, telefoni veri, Safari, Scalingo. Le misure sono della sessione cloud, su dati inventati.

## Risposta (Answer)

Decise dall'agente il 25/12/2026, per l'autorizzazione dello stesso giorno: proposte 1–8 e scelte A–O come scritte sopra, **tutte da confermare** dall'utente. Registrate in PRODUCT.md §12, DESIGN.md, ARCHITECTURE.md, docs/PIANO.md e docs/storie-di-prova.md. Nessuna è irreversibile: nessun dato vero, e le regole che toccano decisioni dell'utente (le proposte 1, 3, 4, 6, 7 e 8, e le scelte C e I) si cambiano ciascuna in un punto solo.

**Il 26/12/2026 l'utente ha deciso** (PRODUCT.md §12): approvata la proposta 1; la 2, la 3, la 4 e la 5 nel principio; la 8, senza la condizione che chi ha ricevuto non possa rispondere (se basta che lo dica è una domanda aperta, STATUS.md); la scelta C con i 20 giorni; le dieci sessioni. **Il resto è ancora da confermare,** comprese le tre storie; della 2 il modo di verificare (la persona davanti con il suo documento), della 4 i 5 anni di chi non abita più lì e il file sbagliato nascosto da Sara. Le singole proposte qui sopra restano come furono scritte.
