# Revisione del caso Libero, Virgilio o Yahoo con un fornitore a email unica

Type: grilling
Status: claimed
Blocked by: 08
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Per chi usa Libero, Virgilio o Yahoo (dove il filtro che inoltra un solo fornitore non c'è) e ha un fornitore che usa la stessa email per la bolletta e per entrare nell'area clienti, qual è la strada migliore perché le bollette arrivino da sole all'indirizzo per le bollette? Oggi la specifica ([PRODUCT.md](../../../PRODUCT.md) §10.11) dice: prima la richiesta al fornitore di un recapito separato, poi una casella solo per le bollette aperta al banco, l'inoltro a mano solo se l'inquilino non la vuole; *da rivedere* (richiesta dell'utente, 2/12/2026).

Da considerare: il parere del collaboratore di ƎE, quando l'utente lo porta (decisione R6: si può fare anche senza, se l'utente preferisce); una nuova analisi di soluzioni migliori; il rischio che una casella mai aperta si spenga da sola (Libero dopo 120 giorni senza accesso, Google dopo 2 anni) e che le bollette smettano di arrivare senza che nessuno se ne accorga (l'avviso «bolletta attesa non arrivata» lo segnala); quanto il caso diventa raro con il recapito scritto da ƎE nella voltura (Enel, A2A ed Edison sembrano tenere separati recapito e accesso, Plenitude no: [ricerca](../../../docs/ricerca/indirizzo-bollette-semplicita.md)); le persone poco pratiche e anziane.

Da chiudere **prima del piano del percorso 3**; non ferma il design, che intanto disegna le strade già sicure.

## Commenti (Comments)

5/12/2026: aperto alla chiusura del [Riepilogo della specifica del percorso 3 e conferma](08-riepilogo-specifica.md) (decisione R6), dalla nebbia della mappa.

7/12/2026: dal ticket [Design del percorso 3: pacchetto per il controllo B](21-design-pacchetto-controllo-b.md) (P4): il **controllo B del percorso 3 aspetta questa revisione**, e la terza sessione della pagina del pacchetto ([Pagina del pacchetto del percorso 3: indice, Cosa resta aperto e caso Libero](24-pagina-pacchetto-indice-libero.md)) ne mostra le schermate. Si può fare con il collaboratore di ƎE o senza (R6).

7/12/2026: rivendicato (`grilling` e `domain-modeling`). Ricerca nuova avviata con la skill `research` su sole pagine pubbliche e ufficiali: quali fornitori per le famiglie legano l'email della bolletta a quella di accesso, e se una casella che solo inoltra resta attiva ([docs/ricerca/caso-libero-email-unica.md](../../../docs/ricerca/caso-libero-email-unica.md)).

7/12/2026, **L1. Con o senza il collaboratore di ƎE.** Opzioni: A. adesso senza (si decide con le ricerche; un suo parere diverso arriva come correzione); B. l'utente porta già la sua risposta; C. aspettarlo (ticket fermo, e con lui il controllo B e la terza sessione della pagina). Raccomandazione dell'agente: A. **Scelta dell'utente: A.**

7/12/2026, **ricerca conclusa** ([docs/ricerca/caso-libero-email-unica.md](../../../docs/ricerca/caso-libero-email-unica.md); fusione di Acea in Plenitude e bolletta digitale di Plenitude ricontrollate dall'agente sulle pagine ufficiali): Plenitude, per le famiglie, ha una sola email per bolletta e accesso e manda solo un'anteprima con il link; Acea entra in Plenitude dal 1/1/2027; Iren manda solo un avviso, Edison forse; nessun fornitore letto risulta con email unica e PDF allegato; Enel, Servizio Elettrico Nazionale e TIM hanno l'email della bolletta a sé. Caselle che si spengono senza aperture: Libero 120 giorni, TIM Mail 90 o 180, Outlook.com, iCloud e Yahoo un anno, Gmail due; nessuna pagina dice che l'inoltro conti come attività.

7/12/2026, **L2. La casella solo per le bollette.** Esempio usato: Maria Rossi, maria.rossi@libero.it, gas con «GasNord» (inventati), che come Plenitude usa un'email sola e manda solo il link. Opzioni: A. toglierla: recapito presso il fornitore se il fornitore ha un'email a parte, la strada già disegnata «scaricala e caricala qui» se manda solo il link, altrimenti inoltro a mano (un gesto a ogni bolletta, nessuna email nuova da ricordare); B. tenerla con la casella già sul telefono (Gmail su Android, iCloud su iPhone), solo per i fornitori che allegano il PDF (diventa l'email d'accesso al fornitore, va aperta almeno una volta l'anno, Gmail solo dal computer); C. lasciarla com'è, aperta al banco (password nuova, si spegne se nessuno la apre, con Plenitude non porta il PDF). Raccomandazione dell'agente: A (il fornitore a email unica più grande manda solo il link; email unica con PDF allegato non risulta per nessun fornitore letto; fatica certa per un vantaggio raro; si rivede se nel pilota spunta un fornitore a email unica che allega il PDF). **Scelta dell'utente: A.**
