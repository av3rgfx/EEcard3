# Pezzo 6, «La consegna a Marta e il «Ricevuto»»: revisione dell'esperienza e storie di prova

Type: revisione (scheda di revisione e «prima e dopo»)
Status: claimed
Piano: [docs/PIANO.md](../../docs/PIANO.md), riga del pezzo 6 e «Regole di ogni pezzo», punto 2. Regole di partenza: PRODUCT.md §7 (3, 4, 5 e 8), §10.3, §10.5, §10.6, §10.7, §10.10; DESIGN.md, «Spazio dell'operatore» («Consegna»), «Schermate del proprietario», «Testi dell'interfaccia» («Consegna»), «Interazioni e stati», «Ricevute stampate»; ARCHITECTURE.md, «Dati e permessi», «Esiti» delle sessioni 5b, 5c, 5d e della fine del pezzo 5.

Aperta il 24/12/2026. Parere esperto dell'agente, non un'evidenza con persone. Fonti lette anche: STATUS.md, «Ciò che resta fuori dal pezzo 5»; le schede della tappa 6 nei ticket [operatore](../design-percorso-1/issues/22-pacchetto-operatore-ricevute.md) e [clienti](../design-percorso-1/issues/23-pacchetto-clienti-situazioni.md); i ticket della registrazione 23 [Come il proprietario riceve il canone](../proposte-collaboratore-registrazione-23/issues/01-consegna-come-la-riceve.md) e [Quando è in ritardo](../proposte-collaboratore-registrazione-23/issues/02-ritardo-con-ritiro.md); [docs/ricerca/incasso-canoni.md](../../docs/ricerca/incasso-canoni.md) §6, §8 e §9; in sola lettura, per «Passi oggi», `app/src/clienti/casa.ts` e i dati dell'incarico. Solo dati inventati; nessun codice dell'app.

Persone e dati inventati (gli stessi dei pezzi prima): Sara Bianchi ed Elena Riva, operatrici di ƎE; **Via dei Tigli 14, int. 3** di Marta Ferri e Paolo Gentile, inquilini Luca Benassi e Anna Galli, 1.180 € più 95 € di spese; incarico: paga in agenzia, niente pagamenti parziali, compenso trattenuto, consegna a Marta entro 10 giorni; **Via del Pratello 12, int. 2** di Marta e Paolo, inquilina Chiara Monti, 940 €; **Via dei Glicini 8** della Glicini Immobiliare S.r.l., rappresentata da Andrea Conti. Date d'esempio: gennaio e febbraio 2027. Il compenso degli esempi (63,75 € su 1.275,00 €) è inventato.

**Cosa costruisce il pezzo** (riga del piano; tappa 6 del pacchetto): la consegna del canone a chi possiede, in contanti con la firma o con bonifico e «Ricevuto»; la sua ricevuta; il «Cambia» della preferenza; i messaggi «canone pagato» e «canone consegnato». Prove in più: divisione al centesimo; nessuna doppia consegna.

## Scheda 1. Che cosa leggono oggi Luca e Marta (voci lasciate dal pezzo 5)

- Luca, dopo aver pagato, legge «Febbraio, entro il 5» e non quanto (declassato a «confonde» nella prova piccola). → **Proposta 1.**
- Marta, sulla ricevuta, legge «L'originale è il foglio firmato … che ti dà l'agenzia» e crede che le manchi un foglio. → **Proposta 2.**
- «Per conto di» sulla ricevuta: Luca e Marta simulati leggono «Luca paga per conto dei proprietari». → **Proposta 3.**
- «Gennaio è pagato. Ricevuto da ƎE in agenzia…» nella casa di Luca: le parole che sulla ricevuta si leggevano al contrario. → **Proposta 4.**
- L'elenco «Ricevute» è al suo limite di velocità per chi ne ha centinaia. → **Proposta 5.**

## Scheda 2. Marta sa che i soldi ci sono e che cosa deve fare

- **Passi oggi:** prima del pagamento «Dopo il pagamento ti arrivano 1.275,00 €, meno il compenso di ƎE.»; dopo, «1.275,00 €, meno il compenso di ƎE: da ritirare in agenzia dal 12 gennaio.»; in «Chi fa cosa» «ƎE consegna il canone a: Marta Ferri, entro 10 giorni dall'incasso».
- **Design già approvato:** la consegna dice l'importo che arriverà e il calcolo, «1.275,00 € meno il compenso di ƎE, 63,75 €» (27/10/2026).
- **Dove può sbagliare:**
  - (3) la cifra del compenso non è un dato di Connetto: l'incarico dice solo se si trattiene. Come lo calcola ƎE non si sa (§10.10). → **Proposta 6.**
  - (3) «ti arrivano» e «ƎE consegna entro 10 giorni» fanno aspettare Marta a casa; «da ritirare» le dice di passare. Insieme non dicono chi si muove. → **Proposta 7.**
  - (2) i messaggi «canone pagato» e «canone consegnato», uno solo se accadono lo stesso giorno: se «pagato» parte subito, alla consegna del pomeriggio è già partito. → **Proposta 8.**

## Scheda 3. Al banco: la consegna in contanti

- **Passi oggi:** nessuno; dopo l'incasso Sara non ha dove segnare che i soldi sono andati a Marta.
- **Design già approvato:** il riepilogo con incassato, compenso, fattura e netto; il mezzo già scelto dalla preferenza; con il compenso trattenuto la fattura è obbligatoria, «da inserire» in arancio; la ricevuta della consegna in due copie, con due firme; la firma di Marta vale come conferma, quindi niente «Ricevuto».
- **Esito che conta:** i soldi giusti alla persona giusta, una volta sola, con una prova firmata.
- **Dove può sbagliare:**
  - (4, blocca) **due consegne per lo stesso incasso:** doppio invio, rete che cade, due operatori insieme. → Scelta A.
  - (4, blocca) i soldi a chi non può riceverli: passa Paolo, o il figlio di Marta. L'incarico indica una persona sola. → **Proposta 9.**
  - (3) 5.000 € o più in contanti, anche sommando le case della stessa persona nello stesso giorno. → Scelta C.
  - (2) Marta ha due case e due mesi: una ricevuta per casa. → Scelta B.
  - (2) il foglio dice «firmata» prima della firma. → Scelta D.

## Scheda 4. La consegna con bonifico e il «Ricevuto»

- **Design già approvato:** Sara carica la contabile, senza la quale il pulsante è spento; Marta legge «Inviata», «Vedi la contabile», «Ricevuto» (con «Annulla» per 8 secondi) e «Non lo vedi ancora?»; preme solo la persona indicata, gli altri leggono a chi tocca.
- **Dove può sbagliare:**
  - (3, piano) la contabile è un file, e il piano mette il **primo caricamento di file** nel pezzo 7. Senza, qui il bonifico non si può registrare come approvato. → **Proposta 10.**
  - (2) l'IBAN di Marta non è in Connetto (scelta della 3c per il foglio «Dove si paga»): Sara usa quello che ƎE ha già. Regge; niente dato nuovo.
  - (2) «Ricevuto» premuto due volte, o da due dispositivi. → Scelta A.

## Scheda 5. Il «Cambia» della preferenza

- **Già deciso** (11/12/2026): «in agenzia» o «con bonifico»; la cambia la persona che riceve la consegna, dall'app o in agenzia; ogni cambio resta con la data. Manca solo dove. → Scelta E.

## Proposte (una alla volta, come «prima e dopo»)

*Lasciate dal pezzo 5:*
1. **La cifra nel prossimo pagamento** (scheda 1).
2. **«L'originale è il foglio firmato … che ti dà l'agenzia»** (scheda 1).
3. **«Per conto di» sulla ricevuta** (scheda 1).
4. **«Ricevuto da ƎE» nella pagina della casa** (scheda 1).
5. **L'elenco «Ricevute» lento** (scheda 1).

*Del pezzo 6:*
6. **La cifra del compenso: da dove viene** (scheda 2).
7. **Chi si muove, ed entro quando** (scheda 2).
8. **Un messaggio solo se accade lo stesso giorno** (scheda 2).
9. **Chi può ritirare i contanti** (scheda 3).
10. **Il bonifico con la contabile: in questo pezzo o nel 7** (scheda 4).

## Scelte dell'agente (reversibili, nessun cambio di design)

- **A. Nessuna doppia consegna:** le tre difese del pezzo 5 (numero del modulo, ciò che si consegna bloccato, database), nello stesso modulo riusabile, per la consegna e per il «Ricevuto». Un incasso entra in una sola consegna.
- **B. Una consegna per casa,** con tutti gli incassi di quella casa non ancora consegnati, già spuntati; una ricevuta sola con un mese per riga. Due case, due ricevute. La serie dei numeri è sua, da 1 ogni anno, come quella del canone.
- **C. Contanti da 5.000 € in su:** il conto è sul netto, per chi riceve, per giorno e su tutte le sue case. Il pulsante è spento con il perché, e il server rifiuta comunque; vale il bonifico, e Marta lo legge.
- **D. Il foglio dice solo ciò che è già vero,** come per il canone (scelta dell'utente del 22/12/2026): nel PDF «Consegna registrata da Sara Bianchi per ƎE il 14 gennaio 2027», mai «firmata da» prima della firma. Le parole seguono la proposta 2.
- **E. «Cambia»** della preferenza: nella casa di Marta, accanto a come le arriva il canone, solo per la persona indicata; per Sara in «Al banco» e nella scheda della casa, con la fonte. Vale per le consegne non ancora fatte.
- **F. Gli stati si ricavano** dai fatti, mai scritti a mano: «da consegnare», «inviata», «consegnata». «In ritardo» e il promemoria al termine dell'incarico restano al pezzo 10, «contestata» al pezzo 8.
- **G. Chi vede la consegna:** proprietari di oggi e operatori (§10.7, «Consegna e riepilogo»); l'inquilino mai, nemmeno il compenso o il file.
- **H. In coda** le consegne da fare sono un gruppo loro, dopo ciò che aspetta Sara. La coda è vicina al suo limite di velocità: se serve alzarlo decide l'utente.
- **I. Testi nuovi** dell'agente in attesa come gli altri, fino al pezzo 13.

## Fatti da verificare e dati mancanti

- **Dal collaboratore di ƎE** (nessun messaggio parte da qui; li porta l'utente): come si calcola il compenso (percentuale di cosa, con o senza IVA, sul canone solo o anche sulle spese; uguale per tutti?); quando fa la fattura; il termine di consegna; che cosa firma oggi chi ritira i contanti; se passa anche qualcun altro al posto del proprietario.
- **Pareri, prima dei clienti veri:** fiscale, il bollo sulla ricevuta della consegna e il documento del compenso trattenuto; legale, il testo della ricevuta e la delega a ritirare.

## Commenti (Comments)

- 24/12/2026, agente: la sessione era cominciata con il messaggio vecchio del pezzo 2, già finito il 20/12; l'utente ha scelto di fare questa revisione. Schede scritte; proposta 1 posta all'utente in chat.
- 24/12/2026, utente, proposta 1: **A.** Nel prossimo pagamento c'è anche la cifra: «Febbraio: 1.275,00 €, entro il 5» (prima «Febbraio, entro il 5»); se il canone cambia prima, la cifra segue quella in vigore. *Scartata:* lasciare la riga senza cifra (B).
- 24/12/2026, utente, proposta 2: **A.** «L'originale è il foglio firmato, con la marca da bollo, che l'agenzia dà a chi paga.» (prima «che ti dà l'agenzia», parole approvate il 22/12/2026), perché lo stesso PDF lo legge anche chi possiede. Solo sulle ricevute nuove: i file salvati non cambiano. *Scartata:* lasciare com'è (B).
- 24/12/2026, utente, proposta 3: **A.** Sulla ricevuta del canone l'etichetta «Per conto di» diventa «Ricevuto da ƎE per conto di», quasi le parole della casa di una società («in nome e per conto di», che resta). Da far vedere anche nel parere legale. Solo sulle ricevute nuove. *Scartata:* lasciare «Per conto di» (B).
- 24/12/2026, utente, proposta 4: **A.** Nella casa di chi ha pagato «Gennaio è pagato. Pagato in contanti, in agenzia, martedì 12 gennaio. Ricevuta n. 1/2027.» (prima «Ricevuto da ƎE in agenzia martedì 12 gennaio, in contanti», approvata il 22/12/2026 nella storia 1 del pezzo 5). *Scartata:* lasciare com'è (B).
- 24/12/2026, utente, proposta 5: **A.** «Ricevute» si alleggerisce in questo pezzo, nella sessione che aggiunge le ricevute della consegna: legge solo l'anno aperto, gli altri quando si scelgono. Nessun limite alzato. La raccomandazione dell'agente è cambiata rispetto al resoconto del pezzo 5 (che diceva pezzo 9), perché chi possiede avrà qui anche le ricevute della consegna. *Scartate:* aspettare il pezzo 9 (B); alzare il limite (C).
- 24/12/2026, utente, proposta 6: **A.** Come si calcola il compenso si scrive nell'incarico, quando è trattenuto: una percentuale (sul canone solo, o su canone e spese) o una cifra fissa al mese, con l'IVA compresa o da aggiungere. Connetto fa il conto, e chi possiede legge la cifra già a inizio mese («Dopo il pagamento 1.211,25 €: 1.275,00 € meno il compenso di ƎE, 63,75 €.»). Alla consegna Sara scrive il numero della fattura e, se la cifra è diversa, la corregge per quel mese con un motivo. Il collaboratore di ƎE non ha ancora risposto: la regola vera resta da confermare. *Scartate:* la cifra copiata dalla fattura a ogni consegna (B); aspettare la risposta (C).
- 24/12/2026, utente, proposta 7: **A.** Una frase sola, secondo la preferenza. *In agenzia:* prima «Quando Luca Benassi ha pagato, ritiri 1.211,25 € in agenzia. Ti avvisiamo noi.»; dopo «1.211,25 € ti aspettano in agenzia dal 12 gennaio. Passa quando vuoi, negli orari di apertura.». *Con bonifico:* prima «Quando Luca Benassi ha pagato, ƎE ti manda 1.211,25 € con bonifico, entro 10 giorni.»; dopo «ƎE ti manda 1.211,25 € con bonifico entro il 22 gennaio. Non devi fare nulla.». Con il ritiro in agenzia il termine non compare nella pagina della casa, nemmeno in «Chi fa cosa»; resta nell'incarico e fa partire il promemoria dell'11/12/2026. *Scartate:* il termine anche per chi ritira (B); com'è (C).
- 24/12/2026, utente, proposta 8: **A.** I messaggi partono subito. «Canone pagato» a chi paga e a chi possiede («Il canone di gennaio di Via dei Tigli 14 è pagato: puoi ritirarlo in agenzia.», mai importi). Se chi riceve la consegna la ritira **di persona** lo stesso giorno, il messaggio della consegna non parte; parte se ritira un altro giorno, se ritira un'altra persona al suo posto, o con il bonifico, che va confermato. Precisa «uno solo se accadono lo stesso giorno» (D22, 22/10/2026): con il bonifico dello stesso giorno restano due. *Scartate:* uno solo la sera (B), un invio serale in più e Marta che lo sa tardi; sempre due (C).
- 24/12/2026, utente, proposta 9: **B.** I contanti li ritira la persona indicata nell'incarico, o chi ha una sua **delega scritta**: Sara sceglie «Ritira un'altra persona», scrive nome e cognome e la data della delega e spunta «Ho controllato la delega e il documento d'identità»; senza, non si registra. Sul foglio «Consegnata a Davide Serra, per delega di Marta Ferri del 13 gennaio 2027», firma chi ritira; chi ha dato la delega riceve sempre il messaggio e legge chi ha ritirato. Una delega vale per un ritiro solo; il foglio resta in agenzia. Per una società ritira chi la rappresenta quel giorno, o chi ha la sua delega. Testo della delega nel parere legale. *Scartate:* solo la persona indicata (A); qualsiasi proprietario senza delega (C), contro l'incarico firmato da tutti.
- 24/12/2026, utente, proposta 10: **A.** La consegna con bonifico e il «Ricevuto» restano in questo pezzo, con il primo caricamento di file in forma semplice: Sara carica dal computer solo il PDF della banca. Foto, scanner, HEIC, più pagine e lettura automatica della cifra restano nel pezzo 7. *Scartate:* tutto il bonifico nel pezzo 7 (B); il bonifico senza contabile (C), contro la scelta del 27/10/2026.
- 24/12/2026, agente: tre storie di prova e la divisione in sessioni proposte all'utente in chat.
