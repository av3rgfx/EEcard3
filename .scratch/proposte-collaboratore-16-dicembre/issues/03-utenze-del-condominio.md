# Le utenze del condominio: gas del riscaldamento centrale, acqua con un solo contatore

Type: grilling
Status: open
Blocked by: 01
Mappa: [Amministratori di condominio: nota del collaboratore di ƎE del 16/12/2026](../map.md)

## Domanda (Question)

Riguarda il punto 4 della [restituzione](../restituzione.md). Il collaboratore ricorda che spesso il gas è del condominio, per esempio con una caldaia centrale, e che i costi si dividono con conguagli. Ogni contatore del condominio ha il nome che gli dà l'amministratore («contatore 2»). Oggi Connetto dà per scontato che luce, gas e acqua siano dell'inquilino. Come si mostra un'utenza che è del condominio?

## Fatti (Facts)

- *Nei documenti:* in §10.13 e in DESIGN.md («Utenze della casa») ogni utenza ha fornitore, intestatario, voltura o subentro, recapito della bolletta, codice del contatore e lettura d'ingresso. La domanda sul recapito chiede «Sì, per tutte e tre». Il caso «del condominio» non c'è. I soldi del condominio l'inquilino li paga negli oneri accessori in acconto, con il conto finale a parte (§10.4; DESIGN.md, «Spese in acconto»). La specifica del percorso 3 è confermata (5/12/2026), ma il suo controllo B non è ancora fatto: cambiarla chiede il sì dell'utente.
- *Deduce l'agente:* lo stesso vale per l'acqua quando il palazzo ha un solo contatore, diviso dall'amministratore. Senza questo caso l'operatore non sa cosa segnare. L'inquilino riceverebbe una domanda sul recapito per un'utenza che non intesta e aspetterebbe bollette che non arrivano. La proprietaria leggerebbe «intestata all'inquilino» per un'utenza che non lo è.

## Bisogno e alternative

**Bisogno vero.** È dell'**inquilino**, che deve sapere cosa paga e come. Poi dell'**operatore**, che non deve segnare pratiche che non esistono, e della **proprietaria**, che deve leggere un'informazione vera.

- **A. Nulla:** l'operatore lascia l'utenza vuota. Restano «Non ancora segnata da ƎE» e la domanda sul recapito aperta.
- **B. Forma minima:** per ogni utenza l'operatore può segnare **«Del condominio»**. Così spariscono intestatario, voltura, domanda sul recapito e bolletta attesa. L'inquilino legge per esempio «Riscaldamento (gas): del condominio. Lo paghi con le spese condominiali; il conto lo fa l'amministratore.». Se nella casa c'è un contatore o un ripartitore suo, l'operatore scrive il nome che usa l'amministratore («contatore 2») e la lettura d'ingresso, come per gli altri. La proprietaria legge «Gas: del condominio». La domanda sul recapito vale solo per le utenze dell'inquilino («Sì, per tutte e due»).
- **C. La proposta:** contatori del condominio con i nomi dell'amministratore, divisioni e conguagli dentro Connetto. Serve l'amministratore dentro (ticket 01) e fa a Connetto i conti del condominio, che non sono suoi.
- **D. Diversa:** non ne vede una migliore di B. Un elenco libero di utenze, con il riscaldamento come voce a sé, ricopre lo stesso caso con più lavoro.

**Raccomandazione dell'agente: B.** Con un segno per utenza e qualche frase, Connetto dice il vero all'inquilino e alla proprietaria. I conti restano dell'amministratore e i soldi restano negli oneri accessori, come già deciso.

**Esito proposto:** da integrare nella specifica del percorso 3 (§10.13), prima del suo controllo B.

**Dove cade:** percorso 3, in studio, senza codice; nel design cambiano le righe di «Utenze della casa» e della carta «Utenze» dell'operatore. Nessun pezzo del percorso 1 cambia, nemmeno il pezzo 2.

## Risposta (Answer)

<!-- da scrivere dopo la scelta dell'utente -->

## Commenti (Comments)
