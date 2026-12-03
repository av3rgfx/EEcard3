# Ricerca: indirizzo per le bollette, costi e semplicità per chi è poco pratico

Type: research
Status: resolved
Blocked by: —
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Richiesta dell'utente (3/12/2026, nel ticket [Specifica: utenze della nuova casa e Cambia fornitore](05-specifica-utenze-cambia-fornitore.md)): l'[indirizzo per le bollette](../../../GLOSSARY.md) dato da Connetto a ogni inquilino complica le cose o costa? E quale strada fa arrivare le bollette in Connetto con meno fatica per chi è poco pratico, per esempio una persona anziana? L'utente vuole la soluzione più semplice possibile, «a prova di chi non capisce nulla di tecnologia».

1. **Costi e fattibilità:** ricevere email su un sottodominio con Amazon SES a Milano (già indicato in ARCHITECTURE.md, «Servizi esterni», «Per dopo»), un indirizzo per persona senza una casella per ciascuno; costo per 100–200 case e per qualche migliaio di persone; dominio e righe DNS; cosa complica (posta indesiderata, mittenti che non superano i controlli, conservazione).
2. **Comportamento delle persone:** fonti affidabili su anziani e persone con poche competenze digitali in Italia (uso dell'email, del telefono, capacità di impostare filtri o inoltri); principi sulle scelte predefinite e sul fare le cose al posto della persona; cosa ne segue per le strade di [PRODUCT.md](../../../PRODUCT.md) §10.11: recapito messo da ƎE nella voltura, recapito impostato dall'inquilino, filtro, inoltro a mano, foto.
3. **L'idea dell'utente:** un indirizzo apposta che la persona non apre mai, perché vede tutto in Connetto. Dove funziona già e dove trova il limite dei fornitori con un'email sola (§10.11: l'indirizzo di Connetto non diventa l'email d'accesso al fornitore).

Risultati in `docs/ricerca/`, con la data di lettura e il link alle fonti; serve alla revisione del caso Libero (mappa, «Non ancora specificato») e al riepilogo della specifica.

## Risposta (Answer)

Risultati in [docs/ricerca/indirizzo-bollette-semplicita.md](../../../docs/ricerca/indirizzo-bollette-semplicita.md) (3/12/2026, sub-agente, fonti pubbliche).
- **Costi:** SES riceve a Milano; una regola sul sottodominio copre tutti gli indirizzi, senza caselle. Per 3.000 persone con 12 bollette l'anno servono circa 17 $ di ricezione e circa 10 $ di archivio per ogni anno conservato (IVA esclusa); per 300 persone meno di 5 $. Caselle vere: circa 24.500 € l'anno per 300 persone con Google Workspace.
- **Cosa complica:** SES scrive gli esiti di spam, virus, SPF e DKIM ma non scarta niente: decide Connetto. Limite di 40 MB per messaggio, e si paga anche la posta a indirizzi inventati.
- **Persone:** in Italia, fra 65 e 74 anni, il 49,6% usa l'email e il 23,2% ha cambiato un'impostazione negli ultimi 3 mesi (Eurostat 2025). La scelta predefinita fatta al posto della persona funziona (86% contro 37%). Ne segue l'ordine (a) voltura con un sì, (b) area clienti, (c) filtro, poi foto e inoltro a mano.
- **Idea dell'utente:** coincide già con l'indirizzo per le bollette come recapito. Il limite è il fornitore con un'email sola: Plenitude lo scrive per un'offerta alle imprese, mentre Enel, A2A ed Edison sembrano tenere il recapito separato. Una casella vera mai aperta si spegne: Libero dopo 120 giorni, Google dopo 2 anni.

## Commenti (Comments)
