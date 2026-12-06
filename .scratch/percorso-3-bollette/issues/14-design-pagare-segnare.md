# Design del percorso 3: pagina per il tabaccaio e segna come pagata

Type: prototype
Status: claimed
Blocked by: 13
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Come si vedono la **pagina per il tabaccaio** (variante della pagina della bolletta: codice almeno alla misura di stampa, nero su bianco, zona bianca anche su pagina scura, codici a barre lunghi con il telefono in orizzontale, «Mostra la pagina intera», avvisi contro il doppio pagamento; [prova](07-prova-codice-tabaccaio.md)), **segna come pagata** con data e scontrino, **importo diverso**, **«Non l'ho pagata»** e l'**addebito non riuscito** di una domiciliata ([PRODUCT.md](../../../PRODUCT.md) §10.12)?

## Commenti (Comments)

5/12/2026: nato dalla divisione del [Design del percorso 3: le schermate delle bollette dell'inquilino](11-design-percorso-3.md), troppo grande per una sessione.
5/12/2026: rivendicato. Prototipo usa e getta con la skill `prototype`, dati e codici inventati (disegni finti che non si leggono), privato: https://claude.ai/artifact/B7SEo6NinFvvqrqwTQijRG (versione 1; sorgente fuori dal repository). Quattro domande: pagina per il tabaccaio (tre varianti), nomi dei pulsanti (tre), segna come pagata (tre), addebito non riuscito (due); situazioni per QR pagoPA, bollettino postale con il telefono in orizzontale, bolletta già segnata, dopo un addebito non riuscito, resto da pagare, importo minore e maggiore, «Non l'ho pagata», sollecito. Verificato in Chromium a 390 e 1366 px (anche telefono orizzontale), chiaro e scuro, tutte le varianti e situazioni con le azioni principali: 638 controlli, nessun errore, nessuno scorrimento orizzontale.
5/12/2026, **P1 (pagina per il tabaccaio): A**, sull'opzione consigliata. Una pagina sola: dove si paga, il codice nero su bianco almeno alla misura di stampa con la sua zona bianca, importo e scadenza, commissione e scontrino, poi «Segna come pagata» e «Mostra la pagina intera». *Scartate:* B, schermo tutto bianco e poi «Hai pagato alla cassa?» (due passaggi in più, la domanda arriva anche a chi ha solo guardato e un sì per sbaglio segna pagata una bolletta che non lo è); C, foglio sopra la bolletta (codice più piccolo, si chiude con un gesto mentre lo si mostra).
6/12/2026, **P2 (nomi dei pulsanti): A**, sull'opzione consigliata. «Mostra il codice» e «Segna come pagata»; la pagina si intitola «Mostra il codice alla cassa». *Scartate:* B, «Paga alla cassa» (fa pensare che il tocco paghi); C, «Paga con il codice» e «Ho pagato» (non è un verbo rivolto alla persona, non corrisponde allo stato «Segnata come pagata», sembra un pagamento arrivato al fornitore).
6/12/2026, **P3 (segna come pagata): A**, sull'opzione consigliata. Un tocco segna la bolletta con la data di oggi; al posto dei pulsanti la conferma verde con «Cambia la data», «Hai pagato un importo diverso?» e, sotto, «Fotografa lo scontrino» (o la ricevuta, anche più tardi); poi «Non l'ho pagata» e la storia della bolletta. *Scartate:* B, foglio con data, importo e scontrino prima di segnare (almeno due tocchi anche nel caso più comune); C, prima lo scontrino (lo rende quasi obbligatorio, contro la specifica, e aggiunge un passaggio alla cassa).
