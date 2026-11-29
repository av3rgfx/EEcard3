# Ricerca: pagare una bolletta al tabaccaio con il telefono

Type: research
Status: resolved
Blocked by:
Mappa: [Proposte del collaboratore di ƎE del 28/11/2026](../map.md)

## Domanda (Question)

Punti 1 e 2 della [conversazione](../conversazione-28-novembre.md). Molti pagano le bollette al tabaccaio mostrando il codice sul telefono; la proposta è una pagina con il codice grande, subito. La [ricerca sulle bollette](../../../docs/ricerca/bollette.md) copre il QR di pagoPA e il CBILL, ma non i contanti nei punti fisici (sua §41). Sulle fonti ufficiali aggiornate:

1. Quali **codici** si leggono al tabaccaio o negli altri punti fisici: QR di pagoPA, codice del bollettino postale, codici a barre o altri; quali bollette ne hanno uno e quali no (il dubbio della conversazione).
2. **Chi** accetta questi pagamenti (reti convenzionate con pagoPA, Poste, altre reti) e se si può leggere il codice **dallo schermo del telefono** o serve la carta; commissioni e prova del pagamento (ricevuta).
3. Cosa serve sullo schermo perché la lettura riesca: dimensione e contrasto del codice, luminosità, zona libera intorno (dalle specifiche del formato, non da opinioni).
4. Se la piattaforma, che **non tocca il denaro** (§9; §7.6), deve dire qualcosa prima (commissioni del canale, §7.6) e come resta distinto «mostrato» da «pagato» (§7.4).

Solo fonti primarie (PagoPA, Poste Italiane, specifiche dei formati, autorità), con la data di lettura. Nessun pagamento, nessun account, nessuna bolletta vera. Risultati come aggiunta datata a `docs/ricerca/bollette.md` (stesso tema: un file solo).

## Risposta (Answer)

Ricerca del 29/11/2026, fatta da un sub-agente in parallelo alle altre tre; aggiunta datata in [docs/ricerca/bollette.md](../../../docs/ricerca/bollette.md), «Aggiunta del 29 novembre 2026: pagare la bolletta in un punto fisico con il telefono». Nessun pagamento, account o bolletta vera. Non decide nulla.

*Fatti (dalle fonti):*
- **Il dubbio del punto 1 ha una risposta.** Al tabaccaio non si pagano solo gli avvisi pagoPA: le reti incassano anche i bollettini postali e le bollette dei fornitori **convenzionati con quella rete** (nei Punto Poste 28, fra cui Enel Energia, A2A, Hera, Edison, Fastweb, TIM), leggendo il codice stampato sulla bolletta. Una bolletta senza QR si paga in un punto solo se il fornitore ha un accordo con la sua rete.
- **Tre famiglie di codici:** il QR pagoPA (25×25 mm); il codice a barre e il Data Matrix del bollettino postale premarcato; il codice della bolletta del fornitore («codice Indicod», cioè GS1). Senza codice da mostrare: le bollette domiciliate, quelle con il solo IBAN e quelle di fornitori fuori dalla rete scelta (deduzione).
- **Dallo schermo del telefono:** nessuna fonte ufficiale lo dice in modo esplicito. Le condizioni di LIS Pay ammettono un documento «cartaceo, informatico o telematico» se il contratto con il fornitore lo prevede, e allo sportello postale si paga un bollettino anche senza il modulo. Che i lettori dei punti leggano dallo schermo resta **da verificare**.
- **Commissioni:** le decide chi incassa (2,70 € nei Punto Poste a ottobre 2026; 2,30 € allo sportello postale ad agosto 2026); il simulatore di pagoPA non mostra quelle dei punti fisici.
- **Prova:** lo scontrino del punto vale come quietanza; il pagamento non si annulla e chi perde lo scontrino rischia di pagare due volte. Con pagoPA l'importo si ricontrolla presso l'ente prima di pagare.
- **Lettura:** nero su bianco, mai rosso (i lettori da banco usano luce rossa), zona libera di 4 moduli per il QR e 1 per il Data Matrix, misure almeno pari alla stampa. Luminosità e riflessi dello schermo non sono trattati: da misurare.

*Deduzioni per le proposte (non decisioni):*
- Una pagina con il codice grande è fattibile: il codice nel suo formato originale, nero su bianco, con la zona libera, i numeri in chiaro sotto, poi importo e scadenza. Rigenerare il codice solo per formati pubblici (QR pagoPA, bollettino 896); altrimenti il ritaglio dell'originale.
- Prima di pagare si dice che il punto applica una sua commissione (mai «gratis», §7.6); aprire la pagina non cambia lo stato della bolletta (§7.4); si invita a fotografare subito lo scontrino e, se risulta già pagata, ad avvisare per non pagarla due volte (§7.5).
- Non si promette che ogni tabaccheria accetti ogni bolletta: si dice quale rete la accetta, quando si sa.
- Prima di prometterla serve una **prova usa e getta** con codici inventati su 2–3 telefoni e un lettore di prova (lato minimo, luminosità, modalità scura, codice lungo in orizzontale, riflessi), mai in un punto vero.

*Dove serve un professionista:* un avvocato prima di mostrare un codice **ricostruito** dalla piattaforma al posto dell'originale (chi risponde se il pagamento va al beneficiario sbagliato) e per un eventuale accordo con una rete. Domande da riportare in PRODUCT.md §10.10 nel ticket di chiusura.

*Non letto:* assistenza di pagoPA e pagine di Mooney (risposta 403), testo completo di ISO/IEC 18004 (a pagamento), foglio LIS Pay del self-service.

Serve al ticket [Bollette e utenze: codice per il tabaccaio, utenze gestite da ƎE e «Cambia fornitore»](06-bollette-utenze.md).

## Commenti (Comments)
