# Design del percorso 3: una bolletta che chiede una scelta

Type: prototype
Status: claimed
Blocked by: 13
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Come si vede una bolletta arrivata su cui Connetto ha un dubbio che scioglie solo l'inquilino ([PRODUCT.md](../../../PRODUCT.md) §10.11–§10.12): **doppioni** (file identico «arrivata due volte»; stesso fornitore e numero, o stesso fornitore, importo e scadenza: «è la stessa?», senza scadenze né promemoria nell'attesa, con la prima già pagata detta); il promemoria del fornitore attaccato alla bolletta che c'è già; **bolletta sostituita** e **rate**; **altra casa o altro intestatario** («è della mia casa, la pago io», «è di un'altra casa», cancella); **QR e testo che non vanno d'accordo**; la **«registrata da sola» che torna da controllare** con la spiegazione?

## Commenti (Comments)

5/12/2026: nato dalla divisione del [Design del percorso 3: le schermate delle bollette dell'inquilino](11-design-percorso-3.md), troppo grande per una sessione.
6/12/2026: rivendicato. L'utente sceglie di dividere il ticket «i casi difficili delle bollette», troppo largo per una sessione (opzione A, consigliata): qui i casi in cui una bolletta chiede una scelta; Da guardare, proposta e gestione di «registrata da sola», bolletta attesa non arrivata, conferma dell'inoltro di Gmail, email con il solo link e caricamento a mano vanno nel [Design del percorso 3: Da guardare, registrata da sola e gli avvisi dello spazio](19-design-da-guardare-avvisi.md). *Scartate:* tre ticket (casi simili decisi in momenti diversi); tutto in una sessione (decisioni in fretta, rischio di chiudere a metà).
6/12/2026: prototipo usa e getta con la skill `prototype`, dati inventati, privato: https://claude.ai/artifact/PqpnK62SJTj5xU6iD6aRit (versione 1; sorgente fuori dal repository). Tre domande: dove compare la domanda di Connetto (tre varianti, con doppione, doppione con la prima già segnata come pagata, altro indirizzo, altro intestatario), sostituita e rate (due varianti, con conguaglio, conguaglio già pagato in parte e bolletta che ne corregge una sbagliata), bolletta di un'altra casa (due varianti, spazio e home); più i casi proposti dall'agente (arrivata due volte, sollecito attaccato, QR e testo diversi, «registrata da sola» che torna da controllare). Verificato in Chromium a 390 e 1366 px, chiaro e scuro, in tutte le varianti e situazioni con le risposte principali: 768 controlli, nessun errore, nessuno scorrimento orizzontale (la fila dei filtri scorre di suo, come deciso).
6/12/2026, **Q1 (dove compare la domanda): A**, sull'opzione consigliata. Toccando la bolletta «Da controllare» si apre una pagina con la sola domanda («È la stessa bolletta?», «È una bolletta della tua casa?»), il perché, le due bollette affiancate con «uguale» sotto ciò che coincide, l'avviso ambra se la prima è già segnata come pagata e le risposte; i dati si controllano dopo. Sul computer i documenti accanto. *Scartate:* B, la domanda in cima a «Controlla i dati» con il pulsante spento (due cose diverse nella stessa pagina, confronto stretto); C, un foglio sopra la bolletta con «Decido dopo» (confronto stretto, si chiude con un gesto proprio quando c'è il rischio del doppio pagamento).
