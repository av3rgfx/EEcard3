# Prova con i sub-agenti: quando e come

Type: grilling
Status: claimed
Blocked by: 06
Mappa: [Costruzione del percorso 1: il piano](../map.md)

## Domanda (Question)

Prima del pilota l'utente prova la piattaforma con proprietari, inquilini e agenzia simulati da sub-agenti, dati inventati e l'ambiente di prova, per tutte le situazioni ([PRODUCT.md](../../../PRODUCT.md) §10.9). È la prova che chiude la destinazione.

1. **Quando:** una prova sola alla fine della prima versione, oppure una piccola a ogni tappa e una completa alla fine.
2. **Come:** quali persone simulate (una per tipo, come i dati inventati dell'ambiente di prova), con quali situazioni (la storia della casa del pacchetto e i casi limite di §10.6), cosa conta come superata, dove si scrivono gli esiti.
3. **Chi guarda:** l'utente legge un riepilogo e una pagina, oppure ripete a mano alcune situazioni.

## Risposta (Answer)

## Commenti (Comments)

- 28/11/2026, dal ticket [Ordine delle tappe](06-ordine-delle-tappe.md), ora chiuso: ogni pezzo ha 1–3 storie di prova approvate nella sua sessione «revisione e storie di prova» e diventate prove automatiche nel browser; i pezzi sono 16 dopo le fondamenta, con tre pezzi nuovi fuori dalla storia (tecnici della casa e «Chiama»; Rete ƎE spenta ed elenco per il sito; casa senza gestione). Una prova con i sub-agenti a ogni tappa si potrebbe appoggiare a quella sessione o al resoconto di fine pezzo.
- 28/11/2026, ticket rivendicato. **Domanda 1, quando**: pagina della decisione (prototipo usa e getta, solo dati inventati) https://claude.ai/artifact/BSjn2emTXsG2TK1ZGvc7Nu, con la linea dei 17 pezzi, un problema inventato da spostare (Luca che legge «Da confermare» e pensa che il bonifico non sia arrivato) e il confronto di A (una sola alla fine), B (una piccola a ogni pezzo, dalle fondamenta, più la completa) e C (tre intermedie dopo i pezzi 4, 8 e 12, più la completa). Raccomandazione: B. In attesa della risposta dell'utente.
- 29/11/2026, **domanda 1, quando** (scelta dell'utente, sulla raccomandazione): **B**, una prova piccola alla fine di ogni pezzo, dalle fondamenta, sulle schermate nuove e con le 2–3 persone che le usano, prima del resoconto di fine pezzo; poi la prova completa dopo il pezzo 17, che chiude la destinazione. I sub-agenti lavorano in un contesto a parte, così la sessione resta leggera; se non ci sta, una sessione breve in più. *Scartate:* A, una sola alla fine (i malintesi escono tutti prima del pilota e toccano molti pezzi chiusi); C, tre intermedie dopo i pezzi 4, 8 e 12 (un problema del pezzo 5 resta nascosto fino all'8).
- 29/11/2026, **domanda 2, chi sono e come si comportano** (scelta dell'utente, sulla raccomandazione): **B**. Ogni sub-agente usa l'app dal browser come una persona, vede solo lo schermo, non legge il codice né i dati; le persone sono le 7 dell'ambiente di prova di Via dei Tigli 14, ciascuna con un carattere di base, e a ogni prova riceve un **modo** da un elenco di cinque: di fretta (legge solo i titoli), poco pratica (non conosce le parole tecniche), senza mouse (solo tastiera o come con un lettore di schermo), testo grande o telefono piccolo, curiosa (prova a vedere ciò che non la riguarda). In ogni prova piccola almeno una persona è in un modo difficile, e c'è sempre una persona curiosa quando il pezzo aggiunge cose da vedere; la prova completa usa tutti e cinque i modi. *Scartate:* A, un carattere fisso per persona (le prove si somigliano); C, personaggi nuovi a ogni prova (esiti non confrontabili, dati inventati senza ordine).
- 29/11/2026, **domanda 3, quando è superata** (scelta dell'utente, sulla raccomandazione): **B, tre livelli.** Ogni persona ha prima un obiettivo preso dalle storie di prova del pezzo; l'agente principale rifà da sé ogni problema segnalato prima di prenderlo per vero. *Blocca* (non arriva all'obiettivo, vede cose non sue, rischio sul denaro o doppio pagamento): si corregge nel pezzo e, dove si può, diventa una prova automatica; «vede cose non sue» lo diventa sempre. *Confonde* (ci arriva con un dubbio o un passaggio di troppo): si corregge nel pezzo se piccolo, altrimenti va nell'elenco di ciò che resta fuori e decide l'utente. *Suggerimento* (un gusto): annotato, decide l'utente. Superata quando non resta alcun «blocca» aperto. *Scartate:* A, solo l'obiettivo raggiunto (i dubbi passerebbero); C, l'utente decide caso per caso (troppo lavoro a ogni pezzo).
