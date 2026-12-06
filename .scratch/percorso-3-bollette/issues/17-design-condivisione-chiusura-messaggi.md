# Design del percorso 3: condivisione, spazio protetto, chiusura e messaggi

Type: prototype
Status: claimed
Blocked by: 13
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Come si vedono la **condivisione delle bollette** (invito, «da quando», «La paga Luca», cosa vede chi riceve), lo **spazio chiuso per 48 ore** dopo un cambio di email o cellulare, la **chiusura in 90 giorni** con l'elenco dei fornitori e «Scarica tutto», la domanda dopo 12 mesi e i **messaggi** delle bollette (email e SMS: solo fatto e data, mai importo, fornitore o link per pagare; [PRODUCT.md](../../../PRODUCT.md) §10.12, §10.14)?

## Commenti (Comments)

5/12/2026: nato dalla divisione del [Design del percorso 3: le schermate delle bollette dell'inquilino](11-design-percorso-3.md), troppo grande per una sessione.
6/12/2026: dal [Design del percorso 3: Da guardare, registrata da sola e gli avvisi dello spazio](19-design-da-guardare-avvisi.md): spegnere i promemoria di tutte le bollette (§10.12) va nel riepilogo «Bollette: le tue scelte» del profilo, deciso lì; qui si disegna come (DESIGN.md, sezione del percorso 3).
6/12/2026: dal [Design del percorso 3: far arrivare le bollette e le utenze della casa](16-design-arrivo-utenze.md): il messaggio del promemoria di fine locazione («chiedi al fornitore di chiudere il contratto o di passarlo a chi entra», §10.13) si disegna qui; nell'app sono già decise la riga della home e il riquadro in «Utenze della casa» (DESIGN.md, sezione del percorso 3).
6/12/2026: prototipo usa e getta con dati inventati, privato: https://claude.ai/artifact/NrLYKvxFS9iXVHkuzrCTaQ (versione 1; sorgente fuori dal repository).
6/12/2026, **K1, dare la condivisione: A** (consigliata), una pagina con le tre scelte (quali bollette, a chi, da quando) aperta da «Chi vede le tue bollette» nello spazio, con l'elenco delle condivisioni e «Togli». *Scartate:* B, tre domande una alla volta (più tocchi e pagine per un gesto raro); C, dalla pagina dell'utenza (internet e telefono non è un'utenza della casa: due posti e nessun elenco unico). *Motivo:* un posto solo, scelte poche e visibili insieme.
6/12/2026, **K2, dove vede le bollette chi le riceve: A** (consigliata), la sezione «Condivise con te» in fondo allo spazio, una riga per condivisione che apre la sua pagina; invito come riga nella home e pagina con «Accetta» e «Rifiuta». *Scartate:* B, fra le bollette di chi riceve con «La paga Giulia» (una bolletta da pagare d'altri accanto alle proprie: rischio di doppio pagamento); C, nella pagina dell'utenza in «Utenze della casa» (per chi non abita con l'intestatario serve un secondo posto nel profilo). *Motivo:* ciò che si paga resta separato da ciò che si guarda soltanto (§7), un modo solo per tutti.
6/12/2026, **K3, spazio chiuso per 48 ore: A** (consigliata), in cima l'ora in cui le bollette si riaprono e sotto «Hai ancora la vecchia email?» con il codice. *Scartata:* B, prima il codice (chi non ha più la vecchia email si trova davanti un codice che non può avere e si crede bloccato). *Motivo:* spesso si cambia email perché la vecchia è persa; prima rassicurare, poi chiedere.
6/12/2026, **K4, chiusura in 90 giorni: A** (consigliata), un riquadro in cima alle bollette con la data, «Scarica tutto», «Dove arrivano ancora le bollette» e «Cancella subito». *Scartate:* B, una pagina a passi prima delle bollette (una pagina in più a ogni ingresso, anche solo per pagare la bolletta di chiusura); C, tutto nella pagina della casa dove abitavi (cambia molto una schermata approvata e non serve alla disdetta, quando la casa c'è ancora). *Motivo:* uguale per fine locazione, disdetta e morte; le bollette da pagare restano dove sono.
6/12/2026, **conflitto C-K4 approvato dall'utente**: in «Case dove abitavi» (percorso 1) si aggiungono, nei 90 giorni, la riga «Le tue bollette · si chiudono il 1° maggio: scarica ciò che vuoi tenere» e sul computer la voce «Bollette» nella barra laterale; dopo, la riga «Le tue bollette si sono cancellate il 1° maggio 2027…». Il resto della schermata non cambia.
6/12/2026, **K5, messaggio delle bollette: B** (consigliata), l'oggetto dice il fatto più urgente («Una bolletta era da pagare entro ieri e altre 2 novità»), il testo elenca tutti i fatti del giorno dal più urgente. *Scartata:* A, oggetto sempre uguale (ogni giorno sembra uguale; una scaduta si confonde con un arrivo). *Motivo:* dalla casella o dalla notifica si capisce se c'è da fare, senza fornitore né importo.
