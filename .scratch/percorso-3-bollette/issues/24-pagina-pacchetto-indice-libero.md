# Pagina del pacchetto del percorso 3: indice, Cosa resta aperto e caso Libero

Type: prototype
Status: resolved
Blocked by: 23, 12
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Terza e ultima sessione della pagina «Connetto, percorso 3» ([DESIGN.md](../../../DESIGN.md), «Bollette dell'inquilino: pacchetto per il controllo B (percorso 3)»). Costruire l'indice «Per argomento» con tutte le schermate fuori dalla storia (fino a circa 90 con le situazioni); la pagina «Cosa resta aperto» con le voci per cosa fermano, aggiornate al giorno della sessione (la revisione del caso Libero esce dal gruppo del controllo B quando è chiusa), e la riga «Può ancora cambiare qui» in ogni tappa; le schermate del caso Libero, Virgilio o Yahoo con la strada uscita dalla [revisione](12-revisione-caso-libero.md). Poi il controllo di dati limite e accessibilità sulla pagina intera (WCAG 2.2 AA, come nel ticket [Design del percorso 3: dati limite e accessibilità](20-design-dati-limite-accessibilita.md)). Alla fine la pagina è pronta per il controllo B, che aspetta anche l'architettura del percorso 3.

## Risposta (Answer)

9/12/2026, terza e ultima sessione della pagina. Pagina: https://claude.ai/artifact/3mUS7cfbMUBwDK9Xn784Ts (versione 1796820528-d03e, privata, solo dati inventati); sorgenti nella cartella `sorgente/` della pagina, con il file nuovo `p3-f.js`, le prove nuove `riflusso.js`, `struttura.js`, `indietro.js` e `peggiori.py`, e `LEGGIMI.txt` aggiornato. **La pagina è completa e pronta per il controllo B**, che aspetta anche l'architettura del percorso 3. Nessun conflitto con la specifica né con schermate approvate; costruendo non è emerso un passo inutile, quindi nessuna domanda all'utente. La pagina del percorso 1 non è toccata.

- **Fuori dalla storia** (pagina «Fuori dalla storia», 6 schermate e 5 situazioni, tutte di Sara salvo la guida):
  - «I dati per le tue utenze»: la casa con i dati catastali, il contratto d'affitto registrato, luce e gas con le letture, l'indirizzo per le bollette; situazioni con il PDR non ancora segnato, il foglio «Dove trovo il PDR?», «Scrivi il PDR» e il PDR scritto da Sara;
  - «Cambia fornitore», solo per chi intesta l'utenza: il Portale Offerte, «Cosa ti serve» con «Invia», il riquadro «chiedi in agenzia»; situazione con il foglio «Aprire un sito esterno?»;
  - «Manda la guida a chi ti aiuta», con «Invia la guida» e «Copia il link»; la guida per chi aiuta, che si apre senza account e non ha dati di nessuno, con le quattro strade;
  - la disdetta dell'adesione, schermata del percorso 1 con l'aggiunta segnata (le righe «Le tue bollette» e «Le bollette che condividi»); lo spazio dopo la disdetta, con il riquadro dei 90 giorni fino al 7 marzo, la fine della condivisione con Elena e la bolletta ancora da pagare.
- **Il caso Libero** (pagina «Il caso Libero», 9 schermate e 6 situazioni): Maria Rossi in Via Mascarella 9 con un'email di Libero, il gas di GasNord a email unica, Internet di Rete Casa, che Connetto non conosce.
  - in agenzia, «Dove arrivano le bollette» con il gas a parte e «Sì, per tutte e due»; situazione con GasNord non ancora verificato;
  - la carta «Utenze» dell'operatrice, con «quella che ti indica Maria Rossi» nella pratica del gas;
  - la guida: «Fai arrivare le bollette da sole», «Che email usi?» con Libero, la strada «Inoltra» per GasNord e, dopo «Non c'è», per Rete Casa; il recapito di Rete Casa con «Fatto», «Non c'è» e «Rimanda»; «Ecco come arrivano le tue bollette» con «Non arrivano da sole»; situazione con il filtro di Gmail limitato a «bolletta» nell'oggetto;
  - nello spazio, «È ora della bolletta di GasNord», e situazione con l'email con il solo link senza i dati; la pagina di GasNord con «Ricordami quando è ora»; il riepilogo «Bollette: le tue scelte»; «Controlla i dati» dall'email con il solo link, con l'email inoltrata accanto;
  - l'email del telefono non è disegnata: è fra le parti spente di «Cosa resta aperto».
- **Indice «Per argomento»**: 96 voci, tutte le schermate della storia, di «Fuori dalla storia» e del caso Libero; ognuna porta alla pagina dove compare. Nella barra laterale il gruppo «Fuori dalla storia» con le due pagine; la scelta della tappa e le frecce le attraversano in ordine, dopo la tappa 12 e prima di «Cosa resta aperto». In tutto la pagina ha 82 schermate e 87 situazioni (169 viste per vista e tema).
- **«Cosa resta aperto» al 9/12/2026**, con la forma del percorso 1: 13 voci.
  - *Ferma il controllo B (0):* nessuna voce.
  - *Ferma il pilota (6):* le cinque del 7–8/12/2026 e, nuova, **«Le conseguenze di «Chi le paga»»**, cioè le scelte dell'agente del 9/12/2026 (commento (c) del ticket 23): l'invito che dice anche di pagare si accetta o si rifiuta intero; quando Sara passa il pagamento a Elena dopo, Elena riceve una richiesta e finché non accetta paga Sara; Elena che non vuole più pagare esce dalla condivisione; chi paga paga le bollette condivise ancora da pagare, quelle prima del «da quando» restano a Sara; vale anche per un'altra persona che usa Connetto. Le aspetta l'utente, al controllo B.
  - *Accende una parte spenta (4)* e *Ferma niente (3):* come l'8/12/2026.
  - La riga «Può ancora cambiare qui» è in tutte le 14 pagine. Nella tappa 10: «testi di email e SMS, il parere privacy sulle parti accese, le conseguenze di «Chi le paga», la Prova sulle bollette». Nella tappa 6, dove resta solo una voce che non ferma niente: «solo la lettura dei codici diversi dal QR, che non ferma niente».
- **Letture dell'agente**, nessuna cambia una schermata approvata; si confermano al controllo B:
  - due pagine, «Fuori dalla storia» e «Il caso Libero», invece di schermate sparse nell'indice;
  - le persone del caso Libero: Maria Rossi, Via Mascarella 9, GasNord a email unica, Rete Casa come fornitore che Connetto non conosce, il proprietario Luca Ferrari; Giulia Neri resta l'operatrice;
  - le conseguenze di «Chi le paga» in «Ferma il pilota», così compaiono nella riga della tappa 10;
  - la disdetta di Sara è disegnata dalla regola del percorso 1 per l'inquilino, che non aveva una schermata sua; la riga del percorso 1 è «Il canone, le ricevute e il contratto restano»; le date, 7 dicembre 2027 e 7 marzo 2028, come in DESIGN.md;
  - testi scritti dall'agente: il titolo e il riquadro di «Inoltra», la frase di Rete Casa con «Non c'è», i titoli dei fogli, il foglio del Portale Offerte, «Manda la guida a chi ti aiuta»;
  - in modo prudente la data di «È ora della bolletta» la indica Maria («ogni mese, verso il 10»);
  - non disegnati: il caso in cui nella domanda dell'agenzia non resta nessuna utenza; la riga «È ora» nella home di Maria, uguale a quella della tappa 8; la domanda «Hai un computer?» di Maria;
  - la riga «Può ancora cambiare qui» anche dove restano solo voci che non fermano niente (tappa 6), per dire che la tappa è quasi definitiva: nel percorso 1 la riga aveva solo le voci che fermano qualcosa.
- **Controllo di dati limite e accessibilità sulla pagina intera** (WCAG 2.2 AA; skill `break-ui` e `accessibility-audit`; metodo del ticket [Design del percorso 3: dati limite e accessibilità](20-design-dati-limite-accessibilita.md)):
  - *dati peggiori:* una copia della pagina (`peggiori.py`) con nomi, indirizzi, fornitori ed email lunghi ma verosimili («Maria Rossi Kowalczyk-Wiśniewska», «Sara Bianchi Della Gherardesca», «Via Francesco Zanardi Bonfiglioli 118/2B», «GasNord Energia Servizi», «Rete Casa Fibra e Telefonia», «maria.rossi.kowalczyk.wisniewska@libero.it»), misurata come la pagina vera in tutte le 169 viste;
  - *la pagina come documento:* a 320 px (1.4.10), con lo zoom al 200% (1.4.4), con la spaziatura del testo di 1.4.12 a 1366 e a 390 px; in chiaro e in scuro, con e senza modo prudente, con i dati normali e peggiori; la tastiera in avanti e all'indietro su «Cosa resta aperto», sulle due pagine nuove e sulla tappa 10 (2.4.7, 2.4.11); titoli, zone, nomi dei comandi e comandi di almeno 24 px (1.3.1, 2.4.4, 2.5.8); «Per argomento» e «Apri grande» con il fuoco dentro, Esc e il fuoco che torna (2.1.2, 2.4.3); movimento ridotto.
  - *Correzioni dell'agente*, cinque, tutte della pagina o della regola «testi lunghi» del 7/12/2026:
    1. la testata della pagina resta ferma in cima solo se lo schermo è largo e alto: a 320 px copriva 338 px su 640, con lo zoom al 200% 165 px su 450;
    2. nel racconto un'email o un nome lungo allargava la pagina: a 390 px scorreva di lato di 38–56 px (tappa 3 e caso Libero); ora va a capo;
    3. nella pagina di un'utenza «Intestata a» e «Pratica» con un nome lungo uscivano di 59 px dalla schermata (la luce vista dalla coinquilina): ora vanno a capo, allineati a sinistra come gli altri valori; con i dati normali la schermata non cambia;
    4. la scelta della tappa dice allo screen reader che la pagina cambia subito (3.2.2);
    5. «1 situazione» al singolare nel titolo delle schermate (fragile: oggi nessuna pagina ne ha una sola).
  - *Ciò che regge:* tutte le schermate con i dati peggiori, compresi la carta «Utenze» dell'operatrice con l'email di Maria in quattro righe, le righe delle bollette con il fornitore lungo e l'importo intero a destra, gli indirizzi per le bollette con «Copia», l'email inoltrata; la testata ferma sul computer non copre mai il fuoco, anche all'indietro; il link «Vai al contenuto della tappa» compare sopra la testata; nessun comando sotto 24 px; titoli senza salti con un solo h1; lingua, zone e nomi dei comandi a posto.
- **Verifiche** in Chromium con Playwright e axe-core 4.14.1, sulla versione finale:
  - ogni schermata della pagina con le situazioni (169 viste) a grandezza vera e aperta grande, in telefono e computer, chiaro e scuro, con il modo prudente acceso e spento e di nuovo con i dati peggiori: 2.028 prove. Nessun errore della pagina, niente che esca dalla schermata, nessun testo tagliato, nessun pulsante sotto 44 px, nessuna icona vuota; axe WCAG 2.2 A e AA senza violazioni sulla pagina e in ogni «Apri grande»;
  - la pagina a 390 px in tutte le 15 pagine (le dodici tappe, «Fuori dalla storia», il caso Libero e «Cosa resta aperto»), in chiaro e in scuro, con e senza modo prudente e con i dati peggiori: nessuno scorrimento orizzontale; a 320 px, con lo zoom al 200% e con la spaziatura di 1.4.12, nessun testo tagliato e niente fuori dalla pagina; axe senza violazioni su «Cosa resta aperto», sull'indice (96 voci), sulle tappe 1, 4, 6 e 10 e sulle due pagine nuove, in chiaro e in scuro, con e senza modo prudente;
  - tastiera: da 37 a 62 fuochi per pagina, tutti con il contorno e visibili con lo zoom al 200%; all'indietro nessun fuoco sotto la testata a 1366, 1024, 683, 390 e 320 px; «Per argomento» e «Apri grande» con il fuoco dentro, Esc e il fuoco che torna; nessuna transizione con il movimento ridotto;
  - guardate a occhio le schermate nuove del telefono in chiaro e in scuro, un campione del computer in chiaro e in scuro, le stesse con i dati peggiori, «Cosa resta aperto», la pagina del caso Libero e la riga della tappa 10.
- **Restano da fare**, come per il percorso 1: VoiceOver e NVDA veri e un iPhone vero con il testo grande e Manrope; nessuna prova con persone. Nessun codice applicativo, quindi niente revisione OCR; nessun account, servizio o messaggio.

## Commenti (Comments)

7/12/2026: nato dal ticket [Design del percorso 3: pacchetto per il controllo B](21-design-pacchetto-controllo-b.md) (P4, P7, P8): aspetta la revisione del caso Libero.

8/12/2026: la [revisione del caso Libero](12-revisione-caso-libero.md) è chiusa. Schermate da mostrare (DESIGN.md, «far arrivare le bollette», voce «Fornitore a email unica»): la variante «fornitore con email unica» nella pratica di ƎE e nella carta dell'operatore; la strada «Inoltra» nella guida, con «Non c'è» per un fornitore sconosciuto; «È ora della bolletta» con «Ricordami quando è ora»; l'email con il solo link che porta i dati; i passi del filtro limitati. L'email del telefono solo fra le parti spente. In «Cosa resta aperto», «Ferma il controllo B» a zero.

9/12/2026: fatta la seconda sessione, ticket [Pagina del pacchetto del percorso 3: le altre tappe e il modo prudente](23-pagina-pacchetto-altre-tappe.md): tappe 6–12 disegnate, email e SMS come posti con i testi provvisori, «Modo prudente» su tutte le tappe (versione 1796774202-2166). L'indice ha già 82 voci, solo per le schermate della storia; `verifica.js` prova la pagina anche senza modo prudente (`PRU=0`). Le due domande aperte della sessione 2 (condivisione di più bollette in un giro; cosa vede chi riceve una bolletta registrata da sola) vanno chiuse prima.
