# Percorso 3: le bollette dell'inquilino

Type: map (wayfinder:map)
Aperta: 30/11/2026, in parallelo alla costruzione del percorso 1 ([docs/PIANO.md](../../docs/PIANO.md), «Il percorso 3 e il ponte verso il pilota»; [PRODUCT.md](../../PRODUCT.md) §12, 30/11/2026)

## Destinazione (Destination)

La **catena del percorso 3 confermata dall'utente**: specifica, design, architettura, controllo B e **piano**, scritto come seconda parte di [docs/PIANO.md](../../docs/PIANO.md). La mappa si chiude quando l'utente conferma il piano. Poi la costruzione del percorso 3 parte dopo la prova completa del percorso 1, un pezzo per sessione e fuori dalla mappa. Ha due scadenze: il ticket [Cosa chiede il percorso 3 alle fondamenta](issues/01-cosa-chiede-alle-fondamenta.md) va chiuso **prima della sessione 1.3** delle fondamenta, e il piano va confermato **prima della fine del pezzo 17**. Se il piano non è pronto alla fine del percorso 1, la costruzione aspetta.

Confermata dall'utente il 30/11/2026 (opzione A, una mappa sola per tutta la catena). *Scartata:* una mappa per ogni passo, come per il percorso 1, perché disperde le due scadenze su più mappe.

## Note (Notes)

- **Pianificare, non fare:** nessun codice applicativo per il percorso 3; solo prototipi usa e getta che rispondono a una domanda precisa, con dati inventati (AGENTS.md: il percorso 3 è in studio). Nessun account, servizio reale, messaggio o bolletta vera senza l'autorizzazione esplicita dell'utente.
- **Fonti:** [PRODUCT.md](../../PRODUCT.md) §5.3, §7, §10 (la specifica del percorso 1 come modello e come vincolo), §10.7, §10.8 e §12 (18/10, 19/10, 20/10 e le due righe del 30/11/2026); [ARCHITECTURE.md](../../ARCHITECTURE.md), «Dati e permessi», «Servizi esterni: email, SMS e ISTAT», «Documenti, foto e ricevute»; [DESIGN.md](../../DESIGN.md) per la direzione «Terracotta» già approvata; [docs/ricerca/bollette.md](../../docs/ricerca/bollette.md) e [docs/ricerca/utenze-agenzia.md](../../docs/ricerca/utenze-agenzia.md); il ticket [Bollette e utenze](../proposte-collaboratore-28-novembre/issues/06-bollette-utenze.md).
- **Ticket fuori dalla mappa:** la [Prova sulle bollette](../controllo-a/issues/08-prova-bollette.md) resta nella mappa del controllo A, dove ha già lo schema autorizzato il 19/10/2026. Serve qui prima di promettere l'automatismo e richiede fondatori e personale di ƎE volontari. Finché non è chiusa, la specifica scrive l'automatismo «da confermare con la prova».
- **Il percorso 1 non si riapre:** una decisione del percorso 3 che cambia un pezzo già finito si porta all'utente come conflitto, con una proposta ([docs/PIANO.md](../../docs/PIANO.md)).
- **Repository pulito:** non si cercano, consultano o riusano repository, codice, design o decisioni di tentativi precedenti.
- **Domande all'utente:** una decisione alla volta, direttamente in chat, in parole semplici, con un esempio con dati inventati, cosa comporta ogni opzione e la raccomandazione; nessuna pagina interattiva salvo richiesta (AGENTS.md, 30/11/2026). Le risposte dell'utente non si simulano.
- **Skill:** `grilling` e `domain-modeling` per le decisioni; `research` per le ricerche (un file per tema in `docs/ricerca/`, con la data di lettura e il link alle fonti primarie); `prototype` per le prove usa e getta; `ponytail` sempre; per il design le skill di AGENTS.md, «UX e design».
- **Dove si registra:** specifica in PRODUCT.md §10, con la sintesi in §12; design in DESIGN.md; architettura in ARCHITECTURE.md; piano in docs/PIANO.md (seconda parte); parole nuove in GLOSSARY.md; la discussione resta nei ticket. Niente registri paralleli.
- **Tracker:** Local Markdown ([riferimento](../../.agents/skills/setup-matt-pocock-skills/issue-tracker-local.md)): un file per ticket in `issues/`, con le righe `Type:`, `Status:` (`open`, `claimed`, `resolved`) e `Blocked by:` e le intestazioni «Domanda (Question)», «Risposta (Answer)», «Commenti (Comments)». Nessun ticket né branch remoto: le ricerche si salvano nel branch di lavoro della sessione.

## Decisioni finora (Decisions so far)

<!-- una riga per ticket chiuso: nome con link, poi il succo della risposta -->

- [Ricerca: inoltrare le bollette dalle caselle email più usate](issues/02-ricerca-inoltro-bollette.md): l'inoltro dei soli fornitori scelti si fa su Gmail, Outlook.com, iCloud e TIM; non su Libero, Virgilio e Yahoo (solo a pagamento e di tutta la posta). Gmail e Yahoo chiedono di confermare l'indirizzo; si fa quasi sempre dal computer; il mittente inoltrato non prova il fornitore.
- [Specifica: come arriva una bolletta](issues/03-specifica-arrivo.md): solo strade automatiche dopo una configurazione una volta (filtro o recapito presso il fornitore; con Libero e un fornitore a email unica una casella solo per le bollette, da rivedere); aiuto al banco senza che l'operatore veda niente; «Da guardare», doppioni e altre case decisi dall'inquilino; letture da confermare con la prova (PRODUCT.md §10.11).
- [Specifica: scadenze, promemoria e pagamento](issues/04-specifica-scadenze-pagamento.md): stati ricavati («segnata come pagata», mai «pagata»); al massimo due promemoria raggruppati, senza importo né link; un avviso al giorno per gli arrivi e uno per il mancato arrivo; nessuna conferma automatica, salvo «registrata da sola» scelta dall'inquilino per fornitore (precisa il 19/10/2026); addebito non riuscito detto dall'inquilino; home con ciò che chiede un gesto (PRODUCT.md §10.12).
- [Ricerca: indirizzo per le bollette, costi e semplicità per chi è poco pratico](issues/09-ricerca-indirizzo-semplicita.md): un sottodominio con SES a Milano copre tutti gli indirizzi senza caselle, pochi dollari l'anno (circa 27 $ per 3.000 persone); fra gli anziani pochi cambiano impostazioni, la scelta fatta al loro posto funziona: la strada più semplice è il recapito messo da ƎE nella voltura con un sì; limite i fornitori con un'email sola.

## Non ancora specificato (Not yet specified)

- **Design del percorso 3.** Schermate dello spazio delle bollette nella direzione «Terracotta», la bolletta nella home dell'inquilino, la pagina per il tabaccaio come variante della pagina della bolletta, l'aiuto all'inoltro, i documenti pronti; testi, dati limite, accessibilità e un pacchetto per il controllo B, come per il percorso 1. Dalla specifica delle scadenze (§10.12): le bollette nella home accanto al canone (la casa dell'inquilino del pezzo 4 ha già un posto riservato), «controlla i dati» invece di «conferma», gli stati senza la parola «pagata», «registrata da sola» e il suo ritorno al controllo. Si specifica dopo il [Riepilogo della specifica del percorso 3 e conferma](issues/08-riepilogo-specifica.md).
- **Architettura del percorso 3.** Ricezione delle email (SES a Milano su un sottodominio a parte, già indicato in ARCHITECTURE.md), lettura del QR e degli altri codici senza servizi esterni, lettura del testo delle bollette (importo, scadenza, numero, indirizzo, intestatario) e riconoscimento dei doppioni e dei mittenti registrati, ricezione di email che non superano SPF, cancellazione automatica di «Da guardare», file delle bollette e loro cancellazione, separazione dello spazio (basta il permesso o serve la cifratura, anche verso chi mantiene la piattaforma), memoria del server e costi. Dalla specifica delle scadenze (§10.12): promemoria e avvisi nel lavoro notturno con un messaggio al giorno per persona, conteggio degli SMS delle bollette, data attesa ricavata dalle bollette, riconoscimento dei solleciti e delle anomalie di «registrata da sola». Dipende dalla specifica.
- **Domande per i pareri** nati dal percorso 3: privacy sulla ricezione delle email e sulla conservazione; chi risponde di un recapito della bolletta che porta alla piattaforma (dal ticket dell'arrivo); pratica fatta da ƎE con delega e «Fallo fare a ƎE». Si raccolgono man mano nei ticket e vanno al ticket di chiusura (§10.10); i pareri non si aspettano per chiudere la mappa.
- **Revisione del caso Libero, Virgilio o Yahoo con un fornitore a email unica.** La strada decisa nel ticket dell'arrivo (recapito separato chiesto al fornitore, poi casella solo per le bollette) va rivista quando l'utente porta il parere del collaboratore di ƎE, con una nuova analisi di soluzioni migliori (richiesta dell'utente, 2/12/2026); prima del riepilogo della specifica, se possibile.
- **Controllo B del percorso 3.** L'utente conferma design e architettura; forse serve anche il collaboratore di ƎE, come per il percorso 1.
- **Piano del percorso 3.** La seconda parte di docs/PIANO.md: i pezzi (stima dell'agente, non misurata: 4–6), le prove di ciascuno, la prova completa e cosa serve dall'utente, prima della seconda accensione su Scalingo.

## Fuori ambito (Out of scope)

- **Costruzione del percorso 3**: segue il piano, fuori dalla mappa, dopo la prova completa del percorso 1.
- **Seconda accensione su Scalingo, SES e Skebby veri, prova di carico**: già decisi dopo il percorso 3, prima del pilota ([docs/PIANO.md](../../docs/PIANO.md)).
- **I pareri dei professionisti**: la mappa prepara le domande, non le risposte; le parti che li aspettano restano spente.
- **Collegamento della casella e fatture elettroniche**: fuori dal pilota (PRODUCT.md §12, 19/10/2026).
- **Richiesta d'aiuto (percorso 2) e report annuale (percorso 4)**: vengono durante il pilota.
