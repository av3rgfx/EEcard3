# Design del percorso 3: Da guardare, registrata da sola e gli avvisi dello spazio

Type: prototype
Status: claimed
Blocked by: 15
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Come si vedono ([PRODUCT.md](../../../PRODUCT.md) §10.11–§10.12): **«Da guardare»** e «È una bolletta» (cancellazione dopo 30 giorni, «tieni»); la **proposta di «registrata da sola»** dopo 3 bollette controllate senza correzioni, come toglierla fornitore per fornitore e cosa manca in modo prudente; la **bolletta attesa non arrivata** («togli l'attesa»); la **conferma dell'inoltro di Gmail** in cima allo spazio; l'**email con il solo link** all'area clienti; **caricare a mano** un PDF o una foto (foto illeggibile da rifare)?

## Commenti (Comments)

6/12/2026: nato dalla divisione del [Design del percorso 3: una bolletta che chiede una scelta](15-design-casi-difficili.md) (prima «i casi difficili delle bollette»), troppo largo per una sessione; scelta dell'utente, opzione A. Bloccato dal ticket 15 perché ne riusa il modo di mostrare un dubbio e la «registrata da sola» che torna da controllare.
6/12/2026: rivendicato. Prototipo usa e getta con la skill `prototype`, dati inventati, privato: https://claude.ai/artifact/L8VUdoPaTGhSpUG5M3Qhu4 (versione 1; sorgente fuori dal repository). Quattro domande con varianti: come si guarda «Da guardare» (A elenco e pagina dell'email, B gesti in ogni email, C una alla volta), dove compare la proposta di «registrata da sola» (A sotto la conferma dei dati, B in cima allo spazio, C un foglio), dove si cambia fornitore per fornitore (A una pagina per fornitore, B in fondo a ogni bolletta, C nel profilo con gli interruttori), dove stanno gli avvisi dello spazio (A riquadri in cima, B righe fra le cose da fare, C una riga «Avvisi»); più le proposte dell'agente sul caricamento a mano. Interruttore «Modo prudente» per vedere cosa manca. Verificato in Chromium a 390 e 1366 px, chiaro e scuro, tutte le varianti e situazioni con e senza modo prudente e con le azioni principali (2.192 controlli): nessun errore, nessuno scorrimento orizzontale.
