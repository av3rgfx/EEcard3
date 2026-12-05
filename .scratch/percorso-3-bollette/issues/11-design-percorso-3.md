# Design del percorso 3: le schermate delle bollette dell'inquilino

Type: prototype
Status: resolved
Blocked by: 08
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Come si vede e come si usa il percorso 3, nella direzione «Terracotta» già approvata ([DESIGN.md](../../../DESIGN.md)) e con le regole del design del percorso 1? Si disegna la specifica confermata ([PRODUCT.md](../../../PRODUCT.md) §10.11–§10.15), senza cambiarla: un problema emerso dal disegno va all'utente come conflitto. Il risultato va in DESIGN.md come regole, non come prototipo, ed è pronto per il controllo B insieme all'architettura.

Da disegnare, almeno:
- lo **spazio delle bollette** (elenco, stati senza la parola «pagata», «Da guardare», la bolletta con il documento accanto, «controlla i dati» invece di «conferma», QR «sicuro» e testo «controlla», doppioni, altra casa o altro intestatario, bolletta sostituita, «registrata da sola» e il suo ritorno al controllo, anche in **modo prudente**);
- la **bolletta nella home** dell'inquilino accanto al canone (la casa dell'inquilino del pezzo 4 ha già un posto riservato), con le righe senza gesto e «Nessuna bolletta da pagare nei prossimi giorni»;
- la **pagina per il tabaccaio** come variante della pagina della bolletta: codice almeno alla misura di stampa, nero su bianco, sempre con la zona bianca anche su pagina scura; codici a barre lunghi con il telefono in orizzontale; «Mostra la pagina intera»; gli avvisi contro il doppio pagamento ([prova](07-prova-codice-tabaccaio.md));
- **segna come pagata**, importo diverso, «Non l'ho pagata», addebito non riuscito di una domiciliata;
- l'**aiuto per far arrivare le bollette** (filtro, recapito presso il fornitore, fornitori automatici) sul telefono dell'inquilino e la guida generica senza dati; il caso Libero con un fornitore a email unica aspetta il [ticket di revisione](12-revisione-caso-libero.md);
- le **utenze della casa**: la scelta del recapito utenza per utenza, la riga dell'operatore con il solo indirizzo da scrivere, «I dati per le tue utenze», «Cambia fornitore» con il Portale Offerte e la frase su ƎE (§10.13), l'archivio delle bollette raggiungibile anche dalle utenze (richiesta del collaboratore di ƎE);
- la **condivisione delle bollette** (invito, «da quando», «La paga Luca»), lo spazio chiuso per 48 ore dopo un cambio di email o cellulare, la chiusura in 90 giorni con l'elenco dei fornitori;
- i **messaggi** delle bollette (email e SMS: solo fatto e data, mai importo, fornitore o link per pagare);
- testi, dati limite, accessibilità e un **pacchetto per il controllo B**, come per il percorso 1.

Se è troppo per una sessione, chi lo prende lo divide prima in più ticket della mappa (crea, poi collega i blocchi) e lavora solo sul primo. Skill: `prototype`, poi quelle di AGENTS.md, «UX e design»; domande all'utente una alla volta in chat, nessuna pagina interattiva per le domande salvo richiesta.

## Risposta (Answer)

5/12/2026: **diviso in sei ticket**, perché la lista non sta in una sessione (scelta dell'agente prevista dal ticket, reversibile). Il primo fissa il modello visivo che usano gli altri; l'ultimo raccoglie la rifinitura e il pacchetto per il controllo B.
1. [Design del percorso 3: la bolletta, lo spazio delle bollette e la home](13-design-bolletta-spazio-home.md)
2. [Design del percorso 3: pagina per il tabaccaio e segna come pagata](14-design-pagare-segnare.md) (dopo il primo)
3. [Design del percorso 3: i casi difficili delle bollette](15-design-casi-difficili.md) (dopo il primo)
4. [Design del percorso 3: far arrivare le bollette e le utenze della casa](16-design-arrivo-utenze.md) (dopo il primo)
5. [Design del percorso 3: condivisione, spazio protetto, chiusura e messaggi](17-design-condivisione-chiusura-messaggi.md) (dopo il primo)
6. [Design del percorso 3: testi, dati limite, accessibilità e pacchetto per il controllo B](18-design-rifinitura-pacchetto.md) (dopo i quattro precedenti)

## Commenti (Comments)

5/12/2026: uscito dalla nebbia alla chiusura del [Riepilogo della specifica del percorso 3 e conferma](08-riepilogo-specifica.md).
