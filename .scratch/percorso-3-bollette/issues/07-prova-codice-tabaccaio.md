# Prova: il codice per il tabaccaio sullo schermo

Type: prototype
Status: resolved
Blocked by: 04
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Il codice originale ritagliato e ingrandito, mostrato sul telefono, si legge? Prima di promettere la pagina per il tabaccaio (PRODUCT.md §12, 30/11/2026) serve una prova usa e getta con **codici inventati**: QR pagoPA, bollettino postale e codice a barre di una bolletta, in formato pubblico, mai codici veri.

Da misurare con la skill `prototype`: a quale grandezza e con quale zona libera intorno si leggono (fonti in [docs/ricerca/bollette.md](../../../docs/ricerca/bollette.md), aggiunta del 29/11/2026: almeno 25×25 mm, nero su bianco); con la luminosità al massimo o no; con un lettore qualsiasi sul telefono di chi prova. Nessun punto vendita, nessun pagamento, nessun servizio reale: la lettura al banco di una rete vera resta «da verificare» e lo si scrive. Il prototipo non resta nel repository; l'esito va nella ricerca sulle bollette.

## Risposta (Answer)

5/12/2026. **Il QR pagoPA ritagliato e mostrato su uno schermo si legge bene**: con la Fotocamera di un iPhone 15 Pro si legge già a 12 mm (la metà della misura di stampa, e il limite vero può essere più in basso), anche con la luminosità al 22%, anche ritagliato a 100 dpi, in meno di 2 secondi. Senza zona bianca si legge ancora, ma a 12 mm fatica. **Gli altri tre codici** (Data Matrix e codice a barre del bollettino, codice a barre della bolletta) **restano da verificare**. **La lettura al banco di una rete vera resta da verificare** per tutti. Esito, metodo e limiti in [docs/ricerca/bollette.md](../../../docs/ricerca/bollette.md), «Aggiunta del 5 dicembre 2026».

- **Pagina della prova** (asset, privata, fuori dal repository): https://claude.ai/artifact/5pBnoxKTFqUkJcG2VrjDW6. Quattro codici inventati in formato pubblico, grandezza in millimetri veri con una tessera appoggiata allo schermo, zona bianca, ritaglio sfocato, foglietto delle misure.
- **Scelta dell'utente: «telefono e computer»** (opzione B; consigliata era A, due telefoni). Il codice l'ha mostrato lo schermo di un portatile (GIGABYTE Aero 15 OLED, non il MacBook indicato all'inizio) e l'ha letto il telefono. Quindi riflessi e luminosità del vetro di un telefono restano non provati.
- **Scelta dell'utente: chiudere senza provare gli altri tre codici con un'app** (opzione A, consigliata). *Scartata:* B, dieci minuti con un'app gratuita per leggere i codici a barre, per vedere se il codice lungo si legge largo 65 mm con il telefono dritto. *Motivo:* un'app sul telefono non dice niente sul lettore del banco, spesso a luce rossa o laser. Il risultato non avrebbe cambiato la scelta prudente per il design: i codici a barre lunghi almeno alla larghezza di stampa (circa 93 mm), con il telefono girato in orizzontale.
- **Per il design** (nebbia della mappa): il codice almeno alla misura di stampa, nero su bianco e sempre con la sua zona bianca, anche su una pagina scura; i codici a barre lunghi in orizzontale.
- **Per la specifica:** la pagina per il tabaccaio si può promettere per il QR pagoPA, ma senza promettere che ogni punto la legga. Per gli altri codici e per la lettura al banco si scrive «da verificare», con la prova al banco (con l'autorizzazione dell'utente) o la domanda alle reti come strada per saperlo. Da riportare nel [Riepilogo della specifica del percorso 3 e conferma](08-riepilogo-specifica.md).

## Commenti (Comments)

Dal ticket [Specifica: scadenze, promemoria e pagamento](04-specifica-scadenze-pagamento.md) (3/12/2026, PRODUCT.md §10.12): sbloccato. La pagina per il tabaccaio porta anche l'avviso «L'hai segnata come pagata il …: se l'hai già pagata, non pagarla di nuovo» per una bolletta già segnata, e si apre da una domiciliata il cui addebito non è riuscito, con «Prima di pagare, chiedi al fornitore se riproverà l'addebito». Mostrare il codice non cambia lo stato (§7.4).
