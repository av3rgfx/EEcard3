# Piano di costruzione fino al pilota

**Confermato dall'utente il 30/11/2026** (ticket [Riepilogo del piano e conferma](../.scratch/costruzione-percorso-1/issues/10-riepilogo-piano.md)).

Unico posto del piano ([docs/METODO.md](METODO.md), passo 8). Qui l'ordine dei pezzi e cosa li lega; il perché di ogni scelta è nei ticket della mappa [Costruzione del percorso 1: il piano](../.scratch/costruzione-percorso-1/map.md), le scelte tecniche in [ARCHITECTURE.md](../ARCHITECTURE.md). **A che pezzo siamo** si scrive solo in [STATUS.md](../STATUS.md). Il piano del percorso 3 entra qui come seconda parte quando la sua mappa si chiude.

Legenda: **Tu** = passo dell'utente o sua autorizzazione per un account, un servizio vero, un messaggio o un'impostazione. *(proposta dell'agente)* = collocazione aggiunta dall'agente nel riepilogo e confermata con il piano.

## Regole di ogni pezzo

Decise nei ticket [Come si divide](../.scratch/costruzione-percorso-1/issues/03-come-si-divide.md), [Quando un pezzo è finito](../.scratch/costruzione-percorso-1/issues/04-quando-un-pezzo-e-finito.md), [Ordine delle tappe](../.scratch/costruzione-percorso-1/issues/06-ordine-delle-tappe.md), [Prova con i sub-agenti](../.scratch/costruzione-percorso-1/issues/09-prova-con-sub-agenti.md) e [Velocità con molti utenti](../.scratch/costruzione-percorso-1/issues/11-velocita-molti-utenti.md); unione delle proposte in ARCHITECTURE.md, «Verifica operativa».

1. Un pezzo è una tappa (o le fondamenta), in **sessioni brevi** sotto il 30–35% circa del contesto.
2. Si apre con la sessione **«revisione e storie di prova»**, senza codice dell'app: scheda di revisione, «prima e dopo» uno alla volta, 1–3 storie di prova. **Tu** approvi le storie.
3. **Ogni sessione:** prove scritte prima e viste fallire per regole della casa, denaro, permessi e accesso; controlli verdi; **revisione OCR prima del commit finale**, difetti critici e alti corretti con una prova; STATUS.md e messaggio di ripresa; una proposta, che entra da sola con tutto verde.
4. **Fine del pezzo:** storie di prova in automatico; `sentry-security-review` dove tocca accesso, permessi o file; browser a 360, 390, 768 e 1440 px con testo ingrandito, tastiera, scuro e movimento ridotto; dati limite; memoria con tetto 256 e 512 MB; tetti di richieste e tempi delle pagine nuove sui dati grandi; righe nuove della tabella di §10.7; **prova piccola con i clienti simulati**; ciò che resta fuori.
5. **Resoconto di fine pezzo:** **Tu** unisci l'ultima proposta o chiedi una correzione. Aspettano sempre l'utente le proposte che cambiano i controlli, tolgono o allentano una prova o toccano accesso e permessi già finiti.
6. Le prove «da fare all'inizio della costruzione» stanno nel pezzo dove nasce ciò che proteggono.

## Percorso 1

| Pezzo | Cosa si costruisce | Cosa prova in più | Prima | Tu |
|---|---|---|---|---|
| **0. Prove usa e getta** | Better Auth con React Router 8; DSS su un PDF firmato inventato; memoria di app, DSS e Typst con tetto 256/512 MB, veraPDF sulla ricevuta. Il codice si butta, gli esiti vanno in ARCHITECTURE.md | Se una non regge si riapre solo quel punto con un confronto mirato | Letture del ticket [01](../.scratch/costruzione-percorso-1/issues/01-ricerca-piattaforma-servizi.md) già fatte; Drizzle 1.0 se esce stabile prima di questo pezzo, altrimenti 0.45.4 (se esce durante la costruzione, quando passarci si decide allora; il 30/11/2026 era 1.0.0-rc.6, quindi si parte da 0.45.4) | — |
| **1.1 Fondamenta: revisione e storie** | Pagine d'accesso nel design approvato, revisione, storie | — | Pezzo 0 | Approvi le storie |
| **1.2 Progetto e controlli** | Progetto, controlli in GitHub con `postgres:17`, OCR a versione fissa con `OCR_NO_UPDATE=1` e skill aggiornata, `sentry-security-review` e `gha-security-review` copiate | Con i controlli rossi non si unisce, con i verdi sì | — | Cambi le impostazioni del repository su GitHub con la lista dell'agente (ARCHITECTURE.md, «Strumenti di lavoro») |
| **1.3 Ambiente di prova** | PostgreSQL con Docker, comando unico, Via dei Tigli 14 con le 7 persone e il loro carattere di base, tema, dati grandi (circa 2.000 case, seme fisso), conteggi, chiavi esterne con indice, primi tempi | Controlli di velocità rossi (ARCHITECTURE.md, «Velocità con molti utenti») | Sessione «Cosa chiede il percorso 3 alle fondamenta» confermata il 2/12/2026: [vincoli del percorso 3](../ARCHITECTURE.md#cosa-chiede-il-percorso-3-alle-fondamenta-2122026-decisione-dellutente), voci 1, 4 | Approvi l'ambiente cloud «EECard3» con lo script |
| **1.4 Accesso** | Passkey per l'operatore, codice per i clienti, «Ferma l'accesso», limiti dei tentativi, cambio di email e cellulare al banco (aggiunto il 9/12/2026, scelta dell'utente: [revisione delle pagine d'accesso](../.scratch/fondamenta/01-revisione-accesso.md)) | Ogni regola dell'accesso; tentativi contemporanei; proxy simulato; prove a ogni aggiornamento della libreria | [vincoli del percorso 3](../ARCHITECTURE.md#cosa-chiede-il-percorso-3-alle-fondamenta-2122026-decisione-dellutente), voce 2 | — |
| **1.5 Guardiano, quaderno e «cosa vedi»** | Guardiano, quaderno, pagina provvisoria per le 7 persone; stati comuni e testo della pagina d'errore fissa *(proposta dell'agente)* | Tabella di §10.7 per le 7 persone; nessuna pagina senza guardiano; prima prova piccola | [vincoli del percorso 3](../ARCHITECTURE.md#cosa-chiede-il-percorso-3-alle-fondamenta-2122026-decisione-dellutente), voci 2, 3, 4 | Unisci a fine pezzo |
| **1.6 Accensione su Scalingo** | App di prova temporanea da archivio: proxy vero, pagina d'errore, Typst, DSS notturno, memoria; poi si cancella (ARCHITECTURE.md, «Verifiche su Scalingo») | Ciò che in locale si prova solo in un contenitore simile. Se DSS non regge senza costi in più, la strada di riserva (riscrittura con le due protezioni, ARCHITECTURE.md) si decide allora con l'utente | Fondamenta unite; riserva: al più tardi prima del pezzo 11; [vincoli del percorso 3](../ARCHITECTURE.md#cosa-chiede-il-percorso-3-alle-fondamenta-2122026-decisione-dellutente), voci 1, 3 | Account Scalingo **di sviluppo** con un Gmail nuovo, a tuo nome e pagato da te (prova gratuita, metodo di pagamento; ARCHITECTURE.md, «Verifiche su Scalingo», 30/11/2026), chiave d'accesso nel modulo sicuro e poi cancellata, passkey sul tuo iPhone; pagina d'errore consegnata al sito di ƎE ([consegne-al-sito.md](consegne-al-sito.md)). L'agente fissa un promemoria al 25° giorno |
| **2. Attivazione in ufficio** (tappa 1) | Ricerca con «Aperti di recente», coda vuota e «Oggi», pulsante «Ferma l'accesso», più proprietari | — | — | — |
| **3. In agenzia con la proprietaria** (tappa 2) | Incarico e adesione | — | — | — |
| **4. Benvenuto, tessera e casa a inizio mese** (tappe 3+4) | Benvenuto, «Tessera», profilo e ricerca dei clienti, più case e due ruoli, misure del giorno 10, lavoro notturno | Cancellazione del giorno 10; lavoro notturno senza doppioni | [vincoli del percorso 3](../ARCHITECTURE.md#cosa-chiede-il-percorso-3-alle-fondamenta-2122026-decisione-dellutente), voce 5 | — |
| **5. Luca paga in agenzia** (tappa 5) | Incasso al banco e prima ricevuta | Doppio invio e rete che cade (poi in ogni modulo del denaro); ricevuta PDF/A-2a e PDF/UA-1 con veraPDF e condivisione con Web Share o download *(proposta dell'agente)* | Esito del pezzo 0 su Typst | — |
| **6. La consegna a Marta e il «Ricevuto»** (tappa 6) | Consegna e «Ricevuto» | Divisione al centesimo | — | — |
| **7. Il bonifico con la contabile** (tappa 7) | Bonifico, parziale del proprietario | Parziale con un incarico che non lo ammette | — | — |
| **8. La contestazione e la ricevuta corretta** (tappa 10) | Annullamento e ricevuta corretta | Stati ricavati dopo annullamenti e sostituzioni | — | — |
| **9. La scadenza passata e più mesi aperti** (tappa 8) | Più mesi aperti con elenco e totale | — | — | — |
| **10. La consegna in ritardo** (tappa 9) | Consegna in ritardo | — | — | — |
| **11. Il nuovo canone ISTAT con la firma** (tappa 11) | Aggiornamento ISTAT, documento da firmare, verifica con DSS; nella revisione si sceglie il programma per verificare una firma al banco | Calcolo dalla lettura salvata | Prima accensione fatta; nella revisione una lettura ISTAT vera dell'agente; [vincoli del percorso 3](../ARCHITECTURE.md#cosa-chiede-il-percorso-3-alle-fondamenta-2122026-decisione-dellutente), voce 6 | Già autorizzata il 28/11/2026: al massimo 3 richieste, una al minuto |
| **12. Documenti, scadenze e foto** (tappa 12) | Documenti, scadenze, foto | `sentry-security-review` sui file | [vincoli del percorso 3](../ARCHITECTURE.md#cosa-chiede-il-percorso-3-alle-fondamenta-2122026-decisione-dellutente), voce 7 | — |
| **13. Tecnici della casa e «Chiama»** | Registro dei tecnici, «I tecnici di questa casa», «Chiama» con l'SMS della finta | SMS senza la casa, contato nel mese; testi di email e SMS segnati «in attesa del parere» *(proposta dell'agente)* | [vincoli del percorso 3](../ARCHITECTURE.md#cosa-chiede-il-percorso-3-alle-fondamenta-2122026-decisione-dellutente), voce 8 | — |
| **14. Rete ƎE spenta ed elenco per il sito** | Rete spenta, elenco vuoto, minuti a parte | Le quattro prove della rete | — | — |
| **15. La disdetta dell'adesione** (tappa 13) | Disdetta | — | — | — |
| **16. Casa senza gestione** | Valutazione, documenti e persone; tessera fisica di chi possiede; minuti a parte | — | Consegna in agenzia al ticket [Consegna della tessera fisica](../.scratch/design-percorso-1/issues/28-consegna-tessera-fisica.md) | — |
| **17. La fine della locazione** (tappa 14) | Fine della locazione, casa fuori gestione | L'ex proprietaria non vede la rete | — | — |
| **Prova completa** | Le 7 persone con i cinque modi su tutto il percorso, pagina riepilogativa | Superata senza «blocca» aperti | Pezzo 17 unito | Rifai a mano 2–3 situazioni |

Fine del percorso 1: **prima versione completa provata con dati inventati**.

## Il percorso 3 e il ponte verso il pilota

Deciso il 30/11/2026 nel ticket [Riepilogo del piano e conferma](../.scratch/costruzione-percorso-1/issues/10-riepilogo-piano.md) (PRODUCT.md §12, 30/11/2026: percorso 3 prima del pilota).

- **Catena del percorso 3 in parallelo:** specifica, design, architettura, controllo B e piano in sessioni separate, senza codice, mentre si costruisce il percorso 1, nella mappa [Percorso 3: le bollette dell'inquilino](../.scratch/percorso-3-bollette/map.md) (aperta il 30/11/2026). Due scadenze:
  1. **prima della sessione 1.3**, una sessione breve «[Cosa chiede il percorso 3 alle fondamenta](../.scratch/percorso-3-bollette/issues/01-cosa-chiede-alle-fondamenta.md)», con l'elenco delle strade da non chiudere, confermato dall'utente: **fatta il 2/12/2026**, elenco in [ARCHITECTURE.md](../ARCHITECTURE.md#cosa-chiede-il-percorso-3-alle-fondamenta-2122026-decisione-dellutente), valido per tutto il percorso 1;
  2. **prima della fine del pezzo 17**, il piano del percorso 3 confermato.
- Una decisione del percorso 3 che cambia un pezzo già finito si porta all'utente come conflitto con una proposta. Se il piano del percorso 3 non è pronto alla fine del percorso 1, la costruzione aspetta.
- **Tu:** autorizzazione per i campioni di bollette prima di promettere l'automatismo; i pareri che ne nascono (privacy sulla ricezione delle email; avvocato se si ricostruisce un codice di pagamento).
- **Costruzione del percorso 3** dopo la prova completa del percorso 1, con le stesse regole e la sua prova completa (stima dell'agente, non misurata: 4–6 pezzi).
- **Dopo il percorso 3, prima del pilota** (fuori da questo piano, «quando» già deciso): seconda accensione su Scalingo con memoria dell'app intera, SES, Skebby, lettura ISTAT notturna e prova di carico (ARCHITECTURE.md, «Servizi esterni durante la costruzione» e «Velocità con molti utenti»), almeno 5 giorni prima del pilota. **Tu:** permesso di Scalingo per la prova di carico almeno due settimane prima; account AWS di ƎE, righe del dominio e chiave a tempo; Skebby dopo il parere sul nome.
