# Storie di prova

Unico posto delle storie di prova del percorso 1 ([docs/PIANO.md](PIANO.md), «Regole di ogni pezzo», punto 2): una sezione per pezzo, con la data in cui l'utente le approva. Ogni storia diventa una prova automatica nel browser con lo stesso nome, che gira a ogni modifica; il pezzo è finito quando passano. Solo dati inventati: gli SMS e le email li riceve il finto servizio dell'ambiente di prova, e la prova controlla che siano arrivati lì.

## Fondamenta (pezzi da 1.1 a 1.6)

Approvate dall'utente il 9/12/2026, dopo la [revisione delle pagine d'accesso](../.scratch/fondamenta/01-revisione-accesso.md). Testi e pagine in [DESIGN.md](../DESIGN.md) («Testi dell'interfaccia», «Codice sbagliato»; «Accesso, tessera e situazioni comuni»; «Richieste del collaboratore di ƎE», «Schermate»), regole in [ARCHITECTURE.md](../ARCHITECTURE.md), «Accesso». Le prove nascono nel pezzo 1.4; quelle che toccano «Oggi», il benvenuto e la casa si chiudono con il pezzo 1.5.

### Storia 1. Luca entra con il codice, e qualcuno prova a indovinarlo
1. Martedì 15 dicembre 2026, ore 10:42. Luca Benassi, inquilino in Via dei Tigli 14, apre Connetto sul telefono e scrive luca.benassi@esempio.it.
2. Preme «Chiedi il codice» e legge che il codice parte verso quell'email, se è quella che ha lasciato in agenzia.
3. Apre la posta e torna su Connetto: ritrova il campo del codice.
4. Scrive un codice sbagliato e legge «Il codice non corrisponde… Ti restano 2 tentativi con questo codice.»
5. Scrive quello giusto ed entra: la prima volta vede il benvenuto con la sua tessera, poi la sua casa.
6. Nello stesso momento qualcuno scrive nessuno@esempio.it: legge la stessa frase di Luca e non parte nessun codice.
7. Più tardi una persona prova a entrare con l'email di Luca, senza avere la sua posta: sbaglia 5 volte di fila e legge «Per sicurezza puoi riprovare alle 10:57»; dopo la pausa sbaglia ancora, fino a 10 volte, e l'entrata con il codice si ferma. A Luca arriva un avviso; Sara Bianchi trova la voce in «Oggi».
8. Luca chiama ƎE. Sara lo richiama al numero che ha in Connetto e riapre. Luca entra con un codice nuovo.
9. Trenta giorni dopo Luca apre Connetto e legge «Per sicurezza ogni 30 giorni serve un codice nuovo». Con il codice torna alla sua casa.

### Storia 2. Sara entra la prima volta e poi ogni giorno
1. Lunedì 14 dicembre, ore 9:05. Chi gestisce Connetto crea con il comando un invito per Sara Bianchi e glielo detta: «K7P4-9QXM».
2. Sara apre la pagina di lavoro, scrive il codice e legge «Ciao Sara Bianchi, crea la tua passkey per Connetto».
3. Chiude per sbaglio la finestra del computer: l'invito vale ancora. Riprova e crea la passkey con il PIN.
4. Alla seconda passkey sceglie «Più tardi»; in «Oggi» trova la fascia «Hai una sola passkey…».
5. A Sara e a chi gestisce arriva l'avviso che l'invito è stato usato. Lo stesso codice, scritto su un altro computer, non vale più.
6. Martedì Sara entra con «Entra con la passkey».
7. Scrive per prova sara.bianchi@ee-esempio.it nella pagina dei clienti: il codice non parte.
8. Dopo un'ora senza usare Connetto deve rientrare, e dopo l'entrata torna alla pagina dove era.

### Storia 3. Il telefono rubato di Marta
1. Mercoledì 16 dicembre, ore 18:10. Rubano il telefono a Marta Ferri, proprietaria. Marta chiama ƎE.
2. Sara apre la pagina di Marta, preme «Ferma l'accesso», sceglie «telefono o email persi o rubati» e conferma; vede «Accesso fermato» con data, ora, chi e motivo.
3. Chi ha il telefono rubato chiede il codice e lo scrive giusto: vede «Il tuo accesso è fermo», senza il motivo, e non entra.
4. Giovedì Marta passa in agenzia con la carta d'identità e un numero nuovo. Sara preme «Riapri l'accesso»: il foglio le ricorda il motivo e le propone «Cambia il numero».
5. Sara spunta il documento e scrive 347 555 0182; Marta legge il codice arrivato sul telefono nuovo e Sara lo scrive.
6. L'accesso si riapre, al vecchio numero parte un avviso e in «Modifiche» resta il numero di prima.
7. Marta entra con un codice arrivato al numero nuovo.

*Quando ci saranno le passkey dei clienti* (dal profilo, più avanti): la storia controlla anche che la passkey sul telefono rubato non apra l'accesso e che alla riapertura sia cancellata.
