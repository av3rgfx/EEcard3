# Design del percorso 3: far arrivare le bollette e le utenze della casa

Type: prototype
Status: claimed
Blocked by: 13
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Come si vedono l'**aiuto per far arrivare le bollette** sul telefono dell'inquilino (filtro, recapito presso il fornitore, fornitori automatici, guida generica senza dati; il caso Libero con un fornitore a email unica aspetta la [revisione](12-revisione-caso-libero.md)) e le **utenze della casa** ([PRODUCT.md](../../../PRODUCT.md) §10.11, §10.13): la scelta del recapito utenza per utenza, la riga dell'operatore con il solo indirizzo da scrivere, «I dati per le tue utenze», «Cambia fornitore» con il Portale Offerte e la frase su ƎE, l'archivio delle bollette raggiungibile anche dalle utenze (richiesta del collaboratore di ƎE), il promemoria di fine locazione?

## Commenti (Comments)

5/12/2026: nato dalla divisione del [Design del percorso 3: le schermate delle bollette dell'inquilino](11-design-percorso-3.md), troppo grande per una sessione.
6/12/2026: dal [Design del percorso 3: Da guardare, registrata da sola e gli avvisi dello spazio](19-design-da-guardare-avvisi.md): la pagina di ogni fornitore ha già «Come arrivano» con «Come farle arrivare da sole» per i fornitori non automatici, e il riepilogo «Bollette: le tue scelte» nel profilo; l'aiuto per far arrivare le bollette parte da lì (DESIGN.md, sezione del percorso 3).
6/12/2026: rivendicato. Prototipo usa e getta con la skill `prototype`, dati inventati, privato: https://claude.ai/artifact/SFr8uhZQxRpWbkuyhHAWCz (versione 1; sorgente fuori dal repository). Quattro domande: dove stanno le utenze della casa, la scelta del recapito, la guida per gli altri fornitori, «I dati per le tue utenze»; più le proposte minori (carta dell'operatore, proprietaria, «Cambia fornitore», righe della home, guida per chi aiuta). Il caso Libero con un fornitore a email unica mostra solo la riserva sicura (inoltro a mano o caricamento), in attesa della [revisione](12-revisione-caso-libero.md).
6/12/2026, **U1: da dove si arriva alle utenze della casa.** Opzioni: A. una riga «Utenze della casa» fra le scorciatoie della casa, sotto «Le tue bollette»; B. una sezione «Utenze della casa» nello spazio delle bollette, sopra «I tuoi fornitori»; C. una sezione «Utenze» nella home, sotto «Bollette». Raccomandazione dell'agente: A (i dati delle utenze sono della casa e li vede anche l'operatore, lo spazio è privato; nessuna schermata approvata cambia; B affianca due pagine simili, utenza e fornitore; C allunga la home con righe senza gesto). **Scelta dell'utente: A.**
6/12/2026, **U2: come si sceglie il recapito delle utenze.** Opzioni: A. una pagina con «Sì» e «No» per ogni utenza, niente scelto in partenza, «Salva la scelta» spento finché manca una risposta; B. una domanda per utenza, una alla volta; C. le utenze elencate e un solo «Sì, per tutte e tre», con «Scegli una per una» (i Sì e No di A) e «No, le voglio nella mia email». Raccomandazione dell'agente: C (un tocco per il caso più comune, la strada più semplice per chi è poco pratico secondo la [ricerca](../../../docs/ricerca/indirizzo-bollette-semplicita.md); la scelta una per una resta a un tocco). **Scelta dell'utente: C.**
