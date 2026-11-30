# Riepilogo del piano e conferma

Type: grilling
Status: open
Blocked by: 04, 05, 06, 07, 08, 09, 11
Mappa: [Costruzione del percorso 1: il piano](../map.md)

## Domanda (Question)

Con tutti i ticket chiusi: il piano completo, pezzo per pezzo (cosa si costruisce, cosa prova, quali verifiche lo precedono, dove serve l'autorizzazione dell'utente, OCR alla fine), mostrato all'utente in una pagina e confermato. Da decidere anche **dove si scrive il piano** perché resti un fatto in un posto solo (per esempio un file `piano.md` in questa cartella, citato da STATUS.md, oppure una sezione di ARCHITECTURE.md) e il messaggio per la prima sessione di costruzione in START_HERE.md.

## Risposta (Answer)

## Commenti (Comments)

- 28/11/2026, dal ticket [Ordine delle tappe](06-ordine-delle-tappe.md): l'ordine dei 17 pezzi è nella sua risposta. Le **fondamenta si fanno in cinque sessioni** (scelta dell'utente), non più nelle tre proposte dal ticket [Come si divide la costruzione](03-come-si-divide.md): revisione e storie di prova; progetto e controlli; ambiente di prova; accesso; guardiano, quaderno e «cosa vedi».

- 28/11/2026, dal ticket [Verifiche su Scalingo](07-verifiche-su-scalingo.md): proposta confermata dall'utente, da fissare qui: le fondamenta passano a **sei sessioni**, la sesta è la breve «accensione su Scalingo» (dopo «guardiano, quaderno e "cosa vedi"», prima del pezzo 2), con autorizzazione dell'utente e chiave a tempo all'inizio, resoconto, app cancellata e chiave tolta alla fine. Riserva: al più tardi prima del pezzo 11. Seconda accensione prima del pilota.

- 28/11/2026, dal ticket [Servizi esterni finti o veri](08-servizi-esterni-veri.md): la **seconda accensione** prima del pilota porta anche SES (account AWS di ƎE, righe del dominio, uscita dalla «sandbox», indirizzi simulati), Skebby (contratto riletto, domanda sulla modalità di prova o 2–3 SMS veri; solo dopo il parere sul nome) e una lettura ISTAT dal lavoro notturno; il piano lascia **almeno 5 giorni** prima del pilota per le attese. Il **pezzo 11** si apre con una lettura ISTAT vera dell'agente nella sessione di revisione (al massimo 3 richieste, già autorizzate). Dettaglio in ARCHITECTURE.md, «Servizi esterni durante la costruzione».
- 29/11/2026, dal ticket [Prova con i sub-agenti](09-prova-con-sub-agenti.md), ora chiuso: il piano dice in ogni pezzo dove cade la **prova piccola con i clienti simulati** (alla fine del pezzo, prima del resoconto); nelle fondamenta il carattere di base delle 7 persone si scrive nella sessione 3 e la prima prova piccola cade nella sessione 5; dopo il pezzo 17 la prova completa, con la pagina riepilogativa e 2–3 situazioni rifatte a mano dall'utente.
- 29/11/2026, dall'analisi della conversazione con il collaboratore di ƎE del 28/11/2026: **nessun effetto sul piano** con gli esiti proposti. Le proposte sono nella mappa nuova [Proposte del collaboratore di ƎE del 28/11/2026](../../proposte-collaboratore-28-novembre/map.md); se un esito porta qualcosa nel percorso 1, il suo ticket di chiusura lo scrive qui.
- 30/11/2026, dal ticket [Velocità con molti utenti](11-velocita-molti-utenti.md): la **sessione 3 delle fondamenta** porta il programma dei dati grandi (circa 2.000 case, seme fisso), i conteggi delle richieste, il controllo delle chiavi esterne senza indice e i primi tempi di riferimento; ogni pezzo aggiunge tetti e riferimenti delle sue pagine. Alla **seconda accensione** la prova di carico a tre gradini con k6 dal computer Arch: nel piano va un passo dell'utente, **almeno due settimane prima**, per chiedere il permesso a Scalingo con il testo preparato dall'agente.

- 30/11/2026, indicazione dell'utente (non ancora una decisione): bollette già nel percorso 1 se fattibile, altrimenti come ora. Si valuta prima nel ticket [Bollette e utenze](../../proposte-collaboratore-28-novembre/issues/06-bollette-utenze.md); il riepilogo si fa dopo, perché l'esito può aggiungere pezzi al piano.

- 30/11/2026, dal ticket [Bollette e utenze](../../proposte-collaboratore-28-novembre/issues/06-bollette-utenze.md), **decisione dell'utente** (PRODUCT.md §12, 30/11/2026): il **percorso 3 (bollette dell'inquilino) si costruisce subito dopo il percorso 1, prima del pilota**. I 17 pezzi del percorso 1 non cambiano e la prova completa con i sub-agenti resta dopo il pezzo 17. Cambia il **ponte verso il pilota**: la seconda accensione su Scalingo con SES, Skebby e la prova di carico (e il permesso di Scalingo chiesto due settimane prima) si fa dopo il percorso 3, non alla fine del percorso 1; la riserva «al più tardi prima del pezzo 11» e la prova gratuita della prima accensione restano come sono. Il riepilogo lo dice e il percorso 3 avrà la sua catena (specifica, design, architettura, controllo B, piano), da aprire dopo questo ticket.
