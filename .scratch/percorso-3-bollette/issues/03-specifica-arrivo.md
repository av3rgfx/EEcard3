# Specifica: come arriva una bolletta

Type: grilling
Status: claimed
Blocked by: 02
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Cosa succede, passo per passo, da quando una bolletta parte dal fornitore a quando l'inquilino la vede confermata nel suo spazio? Si descrive cosa succede, non le schermate né la tecnica, come la specifica del percorso 1 (PRODUCT.md §10).

Già deciso (PRODUCT.md §12, 19/10/2026, e le due righe del 30/11/2026): indirizzo per le bollette con inoltro automatico dei soli fornitori scelti, aiuto passo passo o al banco; inoltro a mano e foto sempre possibili; lettura del QR pagoPA quando c'è, poi importo e scadenza proposti e confermati con un tocco; collegamento della casella e fatture elettroniche fuori dal pilota.

Da decidere, almeno:
- l'aiuto all'inoltro: chi lo fa e dove, sui fatti della [ricerca sull'inoltro](02-ricerca-inoltro-bollette.md), senza che l'operatore veda lo spazio;
- la strada per chi ha **Libero, Virgilio o Yahoo**, dove l'inoltro dei soli fornitori scelti non si può fare (ricerca sull'inoltro); come l'inquilino vede il messaggio di conferma di Gmail e Yahoo; l'aiuto che si fa dal computer e al banco senza la password della casella;
- le email che non sono bollette (pubblicità, conferme dell'inoltro, link all'area clienti senza PDF), i doppioni (la stessa bolletta inoltrata due volte, o anche fotografata) e le email da mittenti sconosciuti;
- la bolletta senza QR o letta male: cosa propone la piattaforma e cosa scrive a mano l'inquilino;
- la bolletta che arriva per una casa diversa o per un altro intestatario;
- quali dati ha una bolletta (servizio, fornitore, importo, scadenza, periodo, canale di pagamento) e quali parole servono in GLOSSARY.md.

Esito della [Prova sulle bollette](../../controllo-a/issues/08-prova-bollette.md): se non è ancora chiusa, l'automatismo si scrive «da confermare con la prova».

## Commenti (Comments)

Discussione del 2/12/2026, una decisione alla volta in chat. Prova sulle bollette non chiusa: ogni automatismo è «da confermare con la prova». Vincolo: le otto strade di «Cosa chiede il percorso 3 alle fondamenta» (PR #86, non ancora unita al momento della discussione).

**A1. Libero, Virgilio, Yahoo** (confermata dall'utente, opzione consigliata). Due strade scelte fornitore per fornitore: **inoltro a mano** di ogni bolletta (anche dall'app sul telefono, indirizzo salvato in rubrica) oppure **recapito presso il fornitore**: nell'area clienti l'email per la bolletta diventa l'indirizzo per le bollette; la bolletta arriva direttamente, con il mittente vero, e all'inquilino arriva un avviso senza allegato. La guida propone il recapito solo dove il fornitore ha un'email per la bolletta separata da quella per entrare nell'area clienti (*da verificare* fornitore per fornitore); foto o PDF sempre di riserva. Vale anche per chi ha Gmail o Outlook e non vuole il filtro. *Scartate:* Mail Plus a pagamento (costa e porta tutta la posta); solo foto (toglie l'automatismo). Esempio usato: Maria Rossi, maria.rossi@libero.it, «Lumen Energia» e «GasNord» (inventati).

**Domanda 2, aiuto all'inoltro: sospesa per una ricerca.** Proposte: A solo da sé con la guida; B guida più aiuto a voce al banco sul dispositivo dell'inquilino (consigliata); C computer di ƎE al banco. L'utente: B va bene, ma anche C con più sicurezze (un computer solo per gli inquilini, finestra in incognito chiusa per forza alla fine, nessuna password salvata, altri controlli). Il processo resta troppo complesso per chi è poco pratico: spesso non ricorda la password dell'email (scritta su un foglietto a casa) e ha solo il telefono. L'utente chiede una ricerca più approfondita di strade più semplici (telefono, senza password, dal lato del fornitore), altrimenti ottimizzare quelle note. Ricerca svolta da un sub-agente e salvata in [docs/ricerca/inoltro-bollette.md](../../../docs/ricerca/inoltro-bollette.md), «Aggiunta del 2 dicembre 2026».

**A2. Aiuto all'inoltro: solo strade automatiche** (confermata dall'utente dopo la [ricerca](../../../docs/ricerca/inoltro-bollette.md), «Aggiunta del 2 dicembre 2026»). L'utente: l'inoltro a mano ogni mese «fa perdere tutto il senso del servizio» (chi inoltra ha già il PDF davanti); meglio una configurazione iniziale più impegnativa, fatta una volta, e poi tutto automatico. Quindi:
1. obiettivo: dopo la configurazione ogni bolletta arriva da sola e l'inquilino riceve l'avviso;
2. configurazione una volta, fornitore per fornitore, al banco o a casa, con la strada automatica possibile: filtro dove la casella lo permette (Gmail, Outlook.com, iCloud, TIM), altrimenti recapito presso il fornitore dove l'email della bolletta è separata da quella d'accesso; alla fine Connetto dice quali fornitori sono automatici e quali no;
3. al banco l'operatore spiega a voce sul dispositivo dell'inquilino e, se ƎE la mette a disposizione, c'è una postazione solo per gli inquilini con le sicurezze della ricerca (Chrome forzato in modalità ospite, nulla salvato, schermo verso l'inquilino, uscita dall'account a fine sessione); al banco non si recupera la password; l'operatore non tocca, non legge e non registra niente;
4. se la bolletta attesa di un fornitore automatico non arriva, Connetto avvisa l'inquilino di controllare filtro o recapito (periodo ricavato dalla bolletta *da confermare con la prova*, altrimenti indicato dall'inquilino);
5. inoltro a mano e foto restano possibili solo come riserva (bolletta di carta, fornitore nuovo, caso scoperto).
Corregge A1: l'inoltro a mano non è più una strada alla pari. *Scartate:* inoltro a mano come strada ordinaria, anche con l'avviso della bolletta attesa e la proposta di passare all'automatico; solo il dispositivo dell'inquilino senza postazione al banco; filtro per primo per tutti. Per il parere privacy: chi risponde di un recapito della bolletta che porta alla piattaforma. Resta aperto il caso scoperto (Libero, Virgilio o Yahoo con un fornitore che ha un'email sola). L'utente chiede una ricerca su servizi simili già esistenti: [docs/ricerca/servizi-simili-bollette.md](../../../docs/ricerca/servizi-simili-bollette.md).

**A3. Email che non sono una bolletta normale** (confermata dall'utente, opzione consigliata). Niente si butta senza che l'inquilino lo veda; avviso solo per bollette e conferme; il superfluo si cancella da solo. Bolletta con PDF: da confermare, con avviso. Conferma dell'inoltro di Gmail: in cima allo spazio, il link lo apre l'inquilino; Connetto non apre mai i link. Solo link all'area clienti: «la bolletta è nell'area clienti: scaricala e caricala qui», fornitore segnato «non automatico» con il suggerimento di cercare l'opzione del PDF allegato; importo e scadenza dal testo *da confermare con la prova*. Pubblicità e mittenti sconosciuti in «Da guardare», senza avviso, cancellati dopo 30 giorni se non tenuti (durata da fissare nel ticket dello spazio protetto); «mittente sconosciuto» per ciò che non viene da un fornitore dell'inquilino né da un suo indirizzo registrato (idea dalla [ricerca sui servizi simili](../../../docs/ricerca/servizi-simili-bollette.md), Expensify). Allegati diversi da PDF o foto non si aprono. *Scartate:* scarto automatico di pubblicità e sconosciuti (rischia di buttare una bolletta vera); tutto conservato finché l'inquilino non cancella (accumula dati non necessari).
