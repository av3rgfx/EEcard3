# Design del percorso 3: la bolletta, lo spazio delle bollette e la home

Type: prototype
Status: resolved
Blocked by: 08
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Come si vedono lo **spazio delle bollette** e **una bolletta**, nella direzione «Terracotta» ([DESIGN.md](../../../DESIGN.md)) e con le regole del percorso 1, senza cambiare la specifica ([PRODUCT.md](../../../PRODUCT.md) §10.11–§10.12)? Da decidere: come ci si arriva da telefono e computer; l'elenco dello spazio e i suoi stati senza la parola «pagata» (da confermare, da pagare, scaduta, segnata come pagata, addebito previsto e passato, sostituita); la bolletta con il documento accanto; «controlla i dati» invece di «conferma», con ciò che viene dal QR indicato come sicuro e ciò che viene dal testo come «controlla», anche in **modo prudente**; la **bolletta nella home** accanto al canone, con le righe senza gesto e «Nessuna bolletta da pagare nei prossimi giorni». Fissa il modello visivo che usano gli altri ticket del design. Skill: `prototype`, poi quelle di AGENTS.md, «UX e design».

## Risposta (Answer)

5/12/2026, quattro scelte dell'utente una alla volta (D1–D4, una precisata con una proposta dell'utente) e undici scelte minori dell'agente approvate insieme. Regole in [DESIGN.md](../../../DESIGN.md), «Bollette dell'inquilino: la bolletta, lo spazio e la home (percorso 3)».
- **Home:** sezione «Bollette» subito sotto il riquadro del canone, con ciò che chiede un gesto e le righe senza gesto in grigio; «Nessuna bolletta da pagare nei prossimi giorni».
- **Spazio:** ordine fisso per stato («Da fare», «In arrivo sul conto», poi per mese) con i filtri per utenza e per anno (proposta dell'utente di scegliere l'organizzazione e filtrare, precisata con i soli filtri).
- **Una bolletta:** prima titolo, importo e pulsanti, poi i dati, poi il documento a un tocco; sul computer affiancati.
- **Controlla i dati:** provenienza accanto a ogni dato («Dal codice QR» verde, «Letto dal testo: controlla»), «Correggi» sulle righe del testo, un solo «I dati sono giusti»; sul computer il documento segna dove è letto il dato.
- **Scelte minori approvate:** parole e icone degli stati (scaduta detta con calma, «Segnata come pagata da te», «Da controllare»); schede del telefono invariate, voce «Bollette» nella barra laterale del computer; righe con icona del servizio; cima dello spazio; schermate vuote; frasi per segnata e domiciliata; senza QR tutto «controlla»; segno sul documento solo sul computer; modo prudente invariato a vista; date del percorso 1; nomi dei pulsanti per pagare provvisori.
- Nessun conflitto con la specifica emerso; il percorso 1 non cambia (la scorciatoia riempie il posto già riservato, la voce nella barra laterale è un'aggiunta).

## Commenti (Comments)

5/12/2026: nato dalla divisione del [Design del percorso 3: le schermate delle bollette dell'inquilino](11-design-percorso-3.md), troppo grande per una sessione.
5/12/2026: rivendicato. Prototipo usa e getta con la skill `prototype`, dati inventati, privato: https://claude.ai/artifact/GQic3jnut5uoC5hhUdybGy (versione 1). Quattro domande, tre varianti ciascuna: home, spazio, una bolletta, «controlla i dati»; telefono e computer, chiaro e scuro, «Niente da fare», modo prudente. Verificato in Chromium a 390 e 1366 px, in chiaro e in scuro, nelle 12 varianti: nessun errore, nessuno scorrimento orizzontale. Il sorgente resta fuori dal repository.
5/12/2026, **D1 (home): A**, sull'opzione consigliata. Sezione «Bollette» subito sotto il riquadro del canone, con ciò che chiede un gesto e, in grigio, le righe senza gesto. *Scartate:* B, bollette dentro il riquadro in cima (riquadro lungo, tocca una schermata approvata); C, lista unica per data con il canone (mescola i passaggi del denaro, canone ripetuto).
5/12/2026, **D2 (spazio): A con i filtri (A1)**. L'utente sceglie A e propone di poter scegliere come organizzare le bollette e di filtrarle; l'agente propone filtri sì, «Organizza per» no, mostrati nel prototipo (versione 2) come A1 e A2; l'utente accetta A1 («va bene»). Ordine fisso per stato: «Da fare», «In arrivo sul conto», segnate come pagate per mese; filtri per utenza (Tutte, Luce, Gas, Acqua, Internet e telefono, Rifiuti) e per anno; con un filtro, «Da fare» di quell'utenza in cima e le altre per mese, con «Togli i filtri»; i filtri si azzerano uscendo; la stessa vista filtrata si apre dalle utenze (ticket delle utenze). *Scartate:* B per mese (le bollette da fare si spargono nei mesi); C per utenza (ciò che è da fare resta disperso); A2 con il menu «Organizza per» (una scelta in più da capire: chi sceglie «per mese» non trova più la scaduta in cima).
5/12/2026, **D3 (una bolletta): A**, sull'opzione consigliata. Telefono: titolo, importo e pulsanti, poi i dati, in fondo l'inizio del documento che si apre a tutto schermo; computer: dati e documento affiancati, documento fermo a destra. *Scartate:* B, linguette «Dati» e «Documento» (mai insieme, gesto in più); C, documento in cima e dati in un foglio (importo e pulsanti fuori dalla prima schermata, documento piccolo da leggere).
5/12/2026, **D4 (controlla i dati): A**, sull'opzione consigliata. Elenco con la provenienza di ogni dato (verde «Dal codice QR», arancio «Letto dal testo: controlla»), «Correggi» sulle righe lette dal testo, un solo pulsante «I dati sono giusti», poi la conferma al suo posto; sul computer il documento accanto segna dove è stato letto il dato. *Scartate:* B, campi modificabili e QR bloccati (sembra un modulo, tastiera aperta per errore); C, una domanda alla volta (3–4 tocchi per bolletta, contro «un tocco se tutto è letto»).
5/12/2026, scelte minori dell'agente approvate dall'utente tutte insieme («si»). Ticket chiuso.
