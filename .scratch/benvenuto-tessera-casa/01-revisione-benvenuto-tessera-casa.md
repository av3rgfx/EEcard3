# Pezzo 4, «Benvenuto, tessera e casa a inizio mese»: revisione dell'esperienza e storie di prova

Type: revisione (scheda di revisione e «prima e dopo»)
Status: open
Piano: [docs/PIANO.md](../../docs/PIANO.md), riga del pezzo 4 e «Regole di ogni pezzo», punto 2. Regole di partenza: PRODUCT.md §10.2 («Accesso», «Tessera»), §10.4, §10.5, §10.7, §5.6, §12 (18/10, 25/10, 7/11 e 23/11/2026 sulla tessera; 21/12/2026 sull'inquilino che vede la casa dal primo giorno dell'affitto); DESIGN.md, «Punti fermi del percorso 1», «Direzione del percorso 1» («La casa in cima»), «Schermate del proprietario», «Schermate dell'inquilino», «Accesso, tessera e situazioni comuni» (benvenuto, scheda «Tessera», profilo), «Richieste del collaboratore di ƎE» (ricerca dei clienti); ARCHITECTURE.md, «Dati e permessi» («Mesi», «Misure del pilota»), «Verifica operativa» («Lavori a orario», «Avvisi di guasto») e «Cosa chiede il percorso 3 alle fondamenta», voce 5.

Aperta il 21/12/2026. Parere esperto dell'agente, non un'evidenza con persone. Fonti lette: STATUS.md, «Ciò che resta fuori dal pezzo 3» (prova con i clienti simulati); la scheda delle tappe 3 e 4 nel ticket [Pagina del pacchetto: clienti, accesso e situazioni comuni](../design-percorso-1/issues/23-pacchetto-clienti-situazioni.md); il ticket [Ordine delle tappe](../costruzione-percorso-1/issues/06-ordine-delle-tappe.md) (domande 2, 3 e 5); in sola lettura, per «Passi oggi»: `app/src/routes/casa.tsx`, `cosa-vedi.tsx`, `cosa-vedi-casa.tsx`, `app/src/guardiano/parole.ts`, `app/src/lavoro/adesione.server.ts` e lo schema delle tabelle `agenzia`, `persona`, `locazione`, `incarico`, `adesione`. Solo dati inventati; nessun codice dell'app.

Persone e dati inventati (gli stessi dei pezzi 2, 2-bis e 3): Sara Bianchi, operatrice di ƎE (agenzia in Via dell'Indipendenza 21, Bologna); **Via dei Tigli 14** di Marta Ferri e Paolo Gentile, inquilino Luca Benassi, 1.180 € più 95 € di oneri; **Via del Pratello 12, int. 2** di Marta e Paolo, attiva dal 25 gennaio 2027, inquilina **Chiara Monti** dal 1° febbraio 2027, 850 € più 60 € di oneri, paga in agenzia, solo contanti; **Via dei Glicini 8** della **Glicini Immobiliare S.r.l.**, rappresentata da **Andrea Conti** dal 15 gennaio 2027 (prima da **Giulia Neri**, dal 1° marzo 2026 al 14 gennaio 2027), attiva dal 22 gennaio 2027, inquilino **Davide Russo** dal 1° febbraio 2027, 800 €, paga con bonifico sul conto di ƎE. Date d'esempio: venerdì 29 gennaio e lunedì 1° febbraio 2027.

**Cosa costruisce il pezzo** (riga del piano; tappe 3 e 4 del pacchetto): il benvenuto al primo accesso con la tessera digitale e la scheda «Tessera»; la casa del proprietario e dell'inquilino a inizio mese, con «Le mie case» per più case e due ruoli; il profilo; la ricerca dei clienti; il lavoro notturno, che apre il canone del mese; le misure del pilota con la cancellazione del giorno 10. Prove in più: cancellazione del giorno 10; lavoro notturno senza doppioni.

## Scheda 1. Primo accesso, benvenuto e tessera (tappa 3)

- **Passi oggi (pezzo 3, costruito):** al banco nasce l'account con il codice letto, parte «Adesione attiva» («Connetto: da gennaio 2027 la tua adesione a ƎE è attiva, per Via del Pratello 12. Se non l'hai firmata tu, chiama ƎE.»), senza collegamento. A casa la persona scrive l'email o il cellulare, riceve il codice ed entra in una pagina provvisoria: «Ciao Chiara. Sei dentro Connetto. La pagina della tua casa arriverà qui presto.», con «Cosa vedi in Connetto» ed «Esci». Nessuna tessera: nel database l'adesione c'è, la tessera no.
- **Design già approvato** (23–27/10/2026): il benvenuto una volta sola (la tessera di rame si distende, «Ciao Luca, ecco la tua tessera», le lettere si incidono, «Entra nella tua casa»; con il movimento ridotto solo una dissolvenza); la scheda «Tessera» fra Ricevute e Documenti; i dati incisi e ripetuti sotto la tessera, «Marta Ferri · proprietaria · EE-7730-15 · da ottobre 2026»; il retro con il codice; il collegamento del messaggio che apre l'accesso con «Ciao Luca, manca un passo»; una tessera per adesione, quindi due per chi ha due ruoli.
- **Cosa deve sapere la persona:** che è entrata nel posto giusto; qual è la sua tessera e a cosa serve (farsi trovare in agenzia); che la tessera non apre Connetto e non è una carta di pagamento.
- **Dove può sbagliare:**
  - **il codice della tessera indovinabile o in fila** (EE-0001, EE-0002…): dice quanti clienti ha ƎE e chi è venuto prima. → Scelta H.
  - **il collegamento del messaggio inoltrato** a un familiare: se porta nome ed email nell'indirizzo, chi lo riceve li legge, e l'indirizzo resta nei registri. → Scelta J.
  - **il benvenuto che torna** a ogni accesso, o sul secondo telefono: «una volta sola» vale per la persona, non per il dispositivo. → Scelta I.
  - **la tessera di una società:** l'adesione di Via dei Glicini 8 è della Glicini, non di Andrea; di chi è la tessera, e che nome porta? → **Proposta 3.**
  - **all'operatore la tessera non serve** se «Trova cliente o casa» non trova la persona dal codice. → Scelta H.
- **Cosa si può togliere o anticipare:** la tessera fisica e «Collega una tessera» arrivano con il pezzo 16; la passkey dei clienti («Entra con l'impronta») e la disdetta non sono di questo pezzo (sotto, «Collocazioni»).

## Scheda 2. La casa a inizio mese (tappa 4)

- **Passi oggi:** nessuna pagina con il mese. «Cosa vedi» elenca le case con «Proprietà dal 18 gennaio 2027» (il giorno dell'inserimento, non dell'acquisto) e, aprendo una casa, una lista di voci con «Sì», «Il tuo», «No»; le sigle APE, POD e PDR; «Contestazioni: Le tue case». Nella casa di Marta non compare né l'inquilina né l'altro proprietario. Nessun canone del mese esiste: il lavoro notturno non c'è.
- **Design già approvato** (23–27/10/2026): **proprietario** «Novembre: Luca Benassi paga entro giovedì 5», «Per ora non devi fare nulla», canone e spese nel riquadro, la consegna con l'importo che arriverà («1.275,00 € meno il compenso di ƎE, 63,75 €»), «Chi fa cosa in questa casa» con più proprietari; **inquilino** «Novembre: paghi entro giovedì 5», l'importo in grande, canone e oneri separati, «Dove pagare» con «Mostra la tessera: ti trovano subito»; **«Le mie case»** con i due stati per casa e niente somme, una casa sola si apre da sé, i due ruoli divisi.
- **Cosa deve sapere la persona:** Marta, a colpo d'occhio, come va il mese senza chiamare; Chiara quanto, entro quando e dove pagare.
- **Il punto da decidere: il giorno entro cui si paga.** Il design dice «entro giovedì 5», ma in Connetto quel giorno non c'è: la locazione ha decorrenza, canone e oneri, non il giorno del mese scritto nel contratto. Senza, il lavoro notturno non sa la scadenza del mese. → **Proposta 1.**
- **Il compenso di ƎE.** L'incarico dice solo se il compenso si trattiene (pezzo 3), non quanto è. L'importo «63,75 €» del design non si può calcolare: inventare una percentuale sarebbe un dato falso. → Scelta C.
- **Dove può sbagliare:**
  - **due febbraio per la stessa casa** se il lavoro notturno gira due volte, o due volte insieme. → Scelta L.
  - **un mese che manca** se una notte il lavoro non gira. → Scelta L.
  - **il primo mese sbagliato:** Via del Pratello 12 attiva il 25 gennaio, affitto dal 1° febbraio; a gennaio Chiara non deve niente in Connetto. → Scelta A.
  - **un mese che compare a chi non deve vederlo** (l'ex proprietario, l'altra agenzia): il canone passa dal guardiano come ogni voce della tabella di §10.7 (riga «Canone: dovuto, stati, ricevute»).
- **Cosa si può togliere o anticipare:** pagamenti, ricevute e «Ricevuto» arrivano con i pezzi 5–7; i messaggi della scadenza (promemoria, «canone non ancora pagato») non sono di questo pezzo (sotto, «Collocazioni»); le scorciatoie della casa (mesi passati, documenti, «Chiama», «Contesta», tecnici) compaiono con i pezzi che le fanno funzionare.

## Scheda 3. Chi entra e non vede una casa (dalla prova del pezzo 3 e dal 2-bis)

- **Chiara, prima del 1° febbraio:** riceve «Adesione attiva … per Via del Pratello 12», entra e legge «Oggi nessuna casa è legata a te in Connetto. Se te ne aspetti una, chiama ƎE.». Il testo è quello della storia approvata (PRODUCT.md §12, 21/12/2026), ma la Chiara simulata avrebbe telefonato.
- **Giulia, dopo la fine della rappresentanza:** ricarica e la casa della Glicini non c'è più, senza una parola (dal 2-bis). La regola dice che chi l'ha rappresentata prima non vede niente dal giorno dopo la fine.
- **Marta, prima che Paolo firmi:** Via del Pratello 12 non c'è; la casa non è ancora attiva e nessuno sa quando lo sarà.
- **Il punto da decidere:** se la pagina dice, con una riga, la casa o la società e la data. → **Proposta 2.**

## Scheda 4. Profilo e ricerca dei clienti

- **Passi oggi:** nessun profilo; «Esci» sta nella pagina provvisoria. «Come ti chiama Connetto» (la forma per ruolo e saluti) la sceglie la persona in agenzia dal pezzo 2.
- **Design già approvato:** profilo con la riga della tessera, come si entra («Si cambiano in agenzia. Se perdi il telefono, chiama ƎE»), l'adesione con il posto per prezzo e periodo e «Vale per le tue 2 case · una tessera sola», l'informativa, la guida per la schermata Home, «Come ti chiama Connetto», «Esci», «Esci da tutti i dispositivi» (da disegnare), «Entra con l'impronta» (da disegnare) e «Disdici l'adesione». **Ricerca dei clienti:** solo fra le cose della persona (case, mesi, ricevute, documenti, scadenze), «Aperti di recente» con le ultime 5 cose in 7 giorni.
- **Il punto da decidere:** a fine pezzo 4 una persona ha una o due case e un mese; ricevute, documenti e scadenze arrivano con i pezzi 5 e 12. Una ricerca costruita ora troverebbe quasi niente. → **Proposta 4.**
- **Cosa si può togliere o anticipare:** «Disdici l'adesione» con il pezzo 15; «Entra con l'impronta» (sotto, «Collocazioni»).

## Scheda 5. Il lavoro notturno e le misure del giorno 10

- **Oggi:** non c'è un lavoro notturno nel repository (DSS è girato solo nell'accensione su Scalingo, con un programma usa e getta). Non ci sono canoni del mese né righe delle misure.
- **Già deciso** (ARCHITECTURE.md, 31/10 e 1/11/2026): un solo lavoro notturno verso le 3, che fa ciò che è dovuto e non ancora fatto, recupera una notte saltata e non crea doppioni; scrive l'esito, letto dalla pagina «salute». Misure: la prima apertura nel mese di una pagina con lo stato del canone scrive una riga (persona, casa, mese, giorno); il giorno 10 del mese dopo resta solo il numero e le righe si cancellano. Numeri visti solo da chi tiene in funzione Connetto. Vincolo del percorso 3, voce 5: il lavoro notturno accoglie compiti nuovi (promemoria delle bollette, file scaduti) senza smontarlo.
- **Dove può sbagliare:**
  - **la cancellazione che non avviene** se il giorno 10 il lavoro non gira: le righe con i nomi restano oltre il tempo detto. → Scelta K.
  - **un numero contato due volte** se il conteggio gira due volte. → Scelta K.
  - **un compito che si rompe** e ferma gli altri (un mese aperto che non nasce perché il conteggio delle misure è fallito). → Scelta L.
  - **due lavori notturni insieme** (uno ripartito a mano mentre l'altro gira). → Scelta L.
- Tutte scelte tecniche, già decise nella sostanza: nessuna proposta all'utente.

## Proposte (una alla volta, come «prima e dopo»)

1. **Il giorno entro cui si paga** (scheda 2).
2. **Una riga per chi non vede la casa** (scheda 3).
3. **La tessera di una società** (scheda 1).
4. **La ricerca dei clienti: ora o con i documenti** (scheda 4).

## Scelte dell'agente (reversibili, nessun cambio di design)

- **A. Il canone del mese:** lo apre il lavoro notturno il primo giorno del mese, per ogni locazione di una casa attiva, con canone e oneri in righe separate presi dalla locazione (le versioni del canone arrivano con il pezzo 11); uno solo per locazione e mese, lo garantisce il database. Il primo mese che Connetto segue è il primo che scade dopo l'attivazione della casa e dopo la decorrenza: Via del Pratello 12, attiva il 25 gennaio con l'affitto dal 1° febbraio, parte da febbraio; una casa attivata il 12 novembre con l'affitto in corso parte da dicembre (novembre, se è aperto, lo inserisce l'operatore «da prima di Connetto», con il pezzo che lo costruisce). Le somme una tantum (quota del registro, rimborso dell'assicurazione) restano fuori (sotto, «Collocazioni»).
- **B. Gli stati a inizio mese:** «Da pagare» con «entro venerdì 5»; dopo la scadenza, senza pagamenti, all'inquilino «Era da pagare entro il 5», detto con calma, e al proprietario «Non ancora pagato» (§10.6). Nessun messaggio e nessuna voce in coda: arrivano con il pezzo 9.
- **C. La consegna a inizio mese senza l'importo del compenso:** al proprietario «Dopo il pagamento ti arriva il canone meno il compenso di ƎE» (910,00 € interi se il compenso non si trattiene); niente riga della consegna con il bonifico al proprietario. Come ƎE calcola il compenso (percentuale di cosa, con o senza IVA) lo si chiede al collaboratore di ƎE e si decide nella revisione del pezzo 6; da lì l'importo compare anche a inizio mese.
- **D. Dove pagare:** dai dati dell'incarico firmato e di «Dove si paga» (pezzo 3). In agenzia: l'indirizzo dell'agenzia, «solo contanti», «Mostra la tessera: ti trovano subito» con «Apri la tessera». Con un bonifico: «I dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia», finché il conto non entra in Connetto (pezzo 7). Il **telefono di ƎE** e gli **orari del banco** diventano dati dell'agenzia, vuoti finché ƎE non li dà; da quel giorno ogni «chiama ƎE» (pagine, SMS, aiuto per entrare) dice il numero, che si tocca e chiama, come deciso il 17/12/2026 per la pagina fissa.
- **E. Il telaio dei clienti:** le cinque schede (Casa, Ricevute, Tessera, Documenti, Profilo) e la barra laterale nascono ora; Ricevute e Documenti dicono perché sono vuote e da quando si riempiono (per Ricevute il testo approvato «Prima di febbraio 2027 le ricevute sono quelle di carta che ti ha dato ƎE»).
- **F. Le pagine provvisorie se ne vanno:** l'indirizzo della casa diventa la casa vera; «Cosa vedi» dei clienti sparisce e porta alla casa; «Cosa vede … in Connetto» resta all'operatore. Con loro spariscono «Proprietà dal …», «Il tuo», «Sì», le sigle APE, POD e PDR e «Le tue case» per le case di una società. Quando i documenti arrivano (pezzo 12) la sigla si scioglie alla prima volta («Attestato di prestazione energetica (APE)»).
- **G. «Chi fa cosa in questa casa»:** per proprietari e inquilini, i nomi dei proprietari (o della società), degli inquilini, a chi si consegna il canone e chi conferma; al proprietario anche il termine di consegna e se il compenso si trattiene. Mai email, telefoni o documenti. Sono nomi che il contratto e le ricevute portano già; la regola va con le altre che ƎE approva prima del pilota (§10.7).
- **H. La tessera digitale:** una per adesione (chi ha due ruoli ne ha due), nata con l'adesione; per le adesioni già firmate la crea la migrazione. Codice «EE-1234-56»: cifre casuali, unico, mai in fila né riusato. «da» è il mese della firma dell'adesione. Ruolo dalla forma scelta in agenzia («proprietaria», «inquilino»…); senza forma, «possiede casa» o «in affitto». L'operatore trova la persona scrivendo il codice in «Trova cliente o casa», con o senza trattini. La tessera fisica, con il suo codice, arriva con il pezzo 16; fino ad allora la scheda «Tessera» non ne parla.
- **I. Il benvenuto:** una volta per account, al primo accesso dopo che c'è una tessera, segnato sull'account (non sul dispositivo); mostra la tessera della prima adesione, le altre sono nella scheda «Tessera». «Benvenuta» o «Benvenuto» dalla forma; senza forma il titolo è «Ciao Chiara, ecco la tua tessera». Dopo, una volta, la riga «Metti Connetto sulla schermata Home», che si chiude; la guida resta nel profilo.
- **J. «Adesione attiva» con «manca un passo»:** il messaggio porta un collegamento con un codice casuale opaco, senza nome né recapito nell'indirizzo, valido 30 giorni e fino al primo accesso riuscito. Apre l'accesso con «Ciao Chiara, manca un passo» e «Il codice parte verso 347 •••• 182»: il recapito resta sul server, nella pagina si vede coperto, e il codice serve comunque. Scaduto o già usato, apre l'accesso normale. Valgono tutti i limiti dell'accesso.
- **K. Le misure:** la riga (chi possiede, persona o società; casa; mese; giorno) si scrive alla prima apertura nel mese, da parte di un proprietario o del rappresentante di oggi, di una pagina con lo stato del canone (la casa e «Le mie case»); non per inquilini e operatori. Dal giorno 10 del mese dopo il lavoro notturno scrive il numero del mese (quanti proprietari hanno visto lo stato del canone, su quanti avevano una casa attiva con un canone del mese) e cancella le righe di quel mese **nella stessa transazione**: o tutte e due le cose, o nessuna. Un numero per mese, lo garantisce il database: un secondo giro trova il numero e non conta di nuovo. Chi tiene in funzione Connetto legge i numeri con un comando, mai da una pagina; mai per operatore. Le altre misure di §13 si ricavano dai dati che ci sono, nei pezzi dove nascono quei dati.
- **L. Il lavoro notturno:** un programma solo (`npm run notte`), che Scalingo farà girare verso le 3 italiane (`cron.json`, scritto ora, acceso con la seconda accensione). È un elenco di compiti; ciascuno guarda cosa è dovuto fino a oggi e non è ancora fatto (così una notte saltata si recupera), lo fa nella sua transazione e scrive il suo esito (fatto, niente da fare, errore); un compito che fallisce non ferma gli altri. Un blocco del database impedisce due giri insieme; i vincoli unici impediscono i doppioni anche se il blocco mancasse. Un compito nuovo (promemoria delle bollette, file scaduti, DSS) è una voce in più nell'elenco (vincolo 5). Per le prove il programma accetta il giorno («`--oggi 2027-03-10`»). La pagina «salute» dice solo sì o no: il database risponde, il lavoro notturno ha girato nelle ultime 36 ore; il controllo da GitHub ogni 30 minuti arriva con la seconda accensione, quando c'è un indirizzo vero.
- **M. Dati dell'ambiente e dati grandi:** Via dei Tigli 14 con il giorno della scadenza, le tessere delle adesioni e il canone del mese in corso; nei dati grandi tessere e canoni del mese per le case attive; un giro del lavoro notturno sui dati grandi, con il tempo misurato.
- **N. Velocità:** le pagine nuove (casa, «Le mie case», «Tessera», profilo) hanno i loro tetti di richieste e tempi; se a una pagina che c'è serve una richiesta in più (la ricerca dell'operatore per il codice della tessera), decide l'utente, come nei pezzi prima.
- **O. Testi senza genere** dove la forma non è nota; i testi nuovi dell'agente restano in attesa, come gli altri, fino al pezzo 13.
- **P. La società in «Le mie case»:** le case della Glicini stanno sotto «Per Glicini Immobiliare S.r.l. · la rappresenti tu», non sotto «Le tue case»; le case di Andrea per conto suo, se ne ha, sotto «Le tue case».

## Collocazioni nel piano (proposte dell'agente, da confermare con le storie)

Cose decise nel design che oggi non hanno un pezzo:
- **promemoria della scadenza del canone** all'inquilino, con l'anticipo fissato da ƎE, e **somme una tantum** nel dovuto (quota del registro, rimborso dell'assicurazione): **pezzo 9**, «La scadenza passata e più mesi aperti», con il messaggio «canone non ancora pagato»: sono i fatti attorno alla scadenza e al dovuto di più righe;
- **«Entra con l'impronta»** (passkey facoltativa dei clienti, dal profilo) e **invito ad aderire** (la pagina pubblica e il messaggio): **pezzo 15**, che diventa «L'invito, l'impronta e la disdetta dell'adesione»; tocca già il profilo e l'adesione, e per allora prezzo e condizioni dell'adesione potrebbero essere decisi.

## Fatti da verificare e dati mancanti

- **Dal collaboratore di ƎE** (nessun messaggio parte da qui; li porta l'utente): come si calcola il compenso di ƎE (scelta C, per il pezzo 6); il numero di telefono e gli orari del banco (scelta D); se nei contratti il giorno entro cui si paga è quasi sempre lo stesso (proposta 1). Restano in attesa anche il termine di consegna e i pagamenti parziali (§10.10).
- **Pareri, prima del pilota e non prima del pezzo:** testi di benvenuto, tessera e profilo con il parere sul nome; immagini della stanza e della tessera in posa «solo nei prototipi fino al parere» (DESIGN.md, 26/10/2026), come già nella pagina d'accesso: nel pezzo 4 la tessera di rame è disegnata dalla pagina (colori, simbolo C–Legame ed «ƎE» di `assets/marchio`), senza le immagini generate, e il benvenuto non ha la stanza.
- **Decisione dell'utente, prima del pilota:** prezzo e periodo dell'adesione, che il profilo mostra «da definire».

## Storie di prova

Da scrivere con le risposte alle quattro proposte e da far approvare all'utente.

## Divisione del pezzo (proposta dell'agente)

Da scrivere con le risposte; bozza: **4a** il mese e la notte (giorno della scadenza, canone del mese, lavoro notturno, misure, «salute»); **4b** tessera e benvenuto (telaio dei clienti, scheda «Tessera», «manca un passo», ricerca dell'operatore per codice), con `sentry-security-review`; **4c** la casa a inizio mese («Le mie case», più case e due ruoli, società, «Chi fa cosa», le righe della proposta 2, la riga delle misure), con `sentry-security-review`; **4d** il profilo; **4e** fine del pezzo e resoconto.

## Risposta (Answer)

## Commenti (Comments)

- 21/12/2026, agente: schede scritte; proposte da portare all'utente una alla volta, in chat.
- 21/12/2026, **proposta 1, il giorno entro cui si paga: A, un giorno per ogni casa, dal contratto** (scelta dell'utente, sulla raccomandazione). Nella scheda della locazione l'operatore scrive «Si paga entro il giorno … del mese», copiato dal contratto (per Via del Pratello 12 il 5); il dato serve per attivare la casa. Il lavoro notturno apre il mese con quella scadenza. Al collaboratore di ƎE si chiede comunque se il giorno è quasi sempre lo stesso: se sì, il campo resta e si scrive quello. *Scartate:* B, un giorno uguale per tutte le case di ƎE (con un contratto «entro il 10» Connetto segnerebbe un ritardo che non c'è); C, aspettare la risposta del collaboratore (il pezzo si fermerebbe).
- 21/12/2026, **proposta 2, una riga per chi non vede la casa: A, la casa o la società e la data, nient'altro** (scelta dell'utente, sulla raccomandazione). Chiara, dall'account fino al giorno prima dell'affitto: «Via del Pratello 12 la vedrai dal 1° febbraio 2027, il primo giorno del tuo affitto.» Giulia, dal giorno dopo la fine della rappresentanza: «Fino al 14 gennaio 2027 rappresentavi Glicini Immobiliare S.r.l.: da allora le sue case non le vedi più. Se non è giusto, chiama ƎE.» Nessun altro dato della casa o della società. È una piccola eccezione alla regola «chi l'ha rappresentata prima non vede niente» (PRODUCT.md §10.7, 20/12/2026): il nome della società e la data di fine, fatti che riguardano lei. Per una casa non ancora attiva (Marta prima della firma di Paolo) niente, come oggi: la data non si sa. *Scartate:* B, come oggi (Chiara telefona, Giulia non capisce); C, solo la riga per Chiara.
