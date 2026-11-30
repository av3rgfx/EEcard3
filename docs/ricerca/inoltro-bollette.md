# Inoltrare le bollette dalle caselle email più usate

Ricerca del 30 novembre 2026, svolta dall'agente in sequenza su pagine pubbliche di aiuto dei fornitori delle caselle e sugli standard IETF, senza creare account né provare i servizi. Serve al ticket «Ricerca: inoltrare le bollette dalle caselle email più usate» della mappa «Percorso 3: le bollette dell'inquilino» e alla specifica di «Come arriva una bolletta».

Piano da verificare ([PRODUCT.md](../../PRODUCT.md) §12, 19/10/2026): all'attivazione l'inquilino imposta l'inoltro automatico dei **soli fornitori scelti** verso il suo [indirizzo per le bollette](../../GLOSSARY.md), con un aiuto passo passo o al banco.

Legenda: **Fonte** = ciò che dice la fonte; **Inferenza** = ciò che ne deduce l'agente; **Da verificare** = non confermato.

## In breve

- **Gmail, Outlook.com, iCloud Mail e TIM Mail** permettono di inoltrare in automatico **solo** le email di certi mittenti, con un filtro o una regola (**Fonte**). Su queste caselle il piano regge.
- **Libero e Virgilio** non lo permettono: i filtri spostano, scartano o rifiutano, ma non inoltrano; l'inoltro automatico verso un indirizzo esterno esiste solo con **Mail Plus** (a pagamento) e riguarda **tutta** la posta in arrivo (**Fonte**). **Yahoo Mail** è simile: inoltro solo con Yahoo Mail Plus e i filtri spostano solo in una cartella o nel cestino (**Fonte**).
- **Gmail e Yahoo** mandano un messaggio di verifica all'indirizzo di destinazione; l'inoltro parte solo dopo la conferma (**Fonte**). La piattaforma deve quindi far vedere quel messaggio all'inquilino. Outlook.com chiede invece di attivare o ripetere la verifica in due passaggi del titolare (**Fonte**).
- Le guide ufficiali descrivono la procedura **dal computer** (browser) per Gmail, Yahoo, Libero e Virgilio; per Outlook.com la pagina Regole non è raggiungibile dall'app. Solo iCloud ha una guida ufficiale per iCloud.com **su iPhone** (**Fonte**).
- L'inoltro rompe di solito il controllo **SPF**; la firma **DKIM** del fornitore resta valida se il messaggio non viene modificato; **ARC** è uno standard sperimentale e Gmail non si fida automaticamente della catena (**Fonte**). Il mittente visibile non basta a riconoscere il fornitore vero (**Inferenza**).
- Con Outlook.com l'azione «Inoltra» fa apparire il messaggio come mandato dall'inquilino, mentre «Reindirizza» conserva il mittente originale (**Fonte**).

## Confronto per casella

| Casella | 1. Solo certi mittenti | 2. Conferma della destinazione | 3. Telefono o computer | 4. Limiti noti | 5. Messaggio inoltrato |
| --- | --- | --- | --- | --- | --- |
| **Gmail** | Sì: filtro con criteri di ricerca (per esempio il mittente) e azione «Inoltralo», a un indirizzo già aggiunto e verificato; un filtro per ogni indirizzo (**Fonte**) | Sì: link di verifica mandato all'indirizzo di destinazione (**Fonte**) | Guide scritte solo per «Gmail sul computer» (**Fonte**); dall'app **Da verificare** | Vale solo per i messaggi nuovi; la posta indesiderata non viene inoltrata; per una settimana Gmail mostra un promemoria dell'inoltro attivo; negli account Workspace l'amministratore può disattivarlo (**Fonte**) | Mittente originale e PDF conservati: **Da verificare** con una prova su dati sintetici |
| **Outlook.com** (Hotmail, Live) | Sì: regola con condizione e azione «Inoltra a», «Inoltra come allegato» o «Reindirizza a» (**Fonte**) | Nessuna conferma della destinazione descritta; viene chiesta la verifica in due passaggi del titolare (**Fonte**) | Impostazioni dal web; nell'app per iOS e Android il collegamento alle Regole non c'è (**Fonte**) | Vale solo per i messaggi nuovi; le copie restano nella casella e, se lo spazio finisce, le regole possono smettere di funzionare; può esserci un tetto agli indirizzi per regola (**Fonte**). Negli account di lavoro Microsoft 365 l'inoltro esterno è spesso bloccato dall'amministratore (**Fonte**) | «Inoltra»: appare come mandato dall'inquilino; «Reindirizza»: conserva il mittente originale (**Fonte**). «Inoltra come allegato» conserva il messaggio originale intero (**Inferenza**) |
| **Libero** | No: i filtri (mittente, destinatario, oggetto, priorità) possono solo spostare, scartare o rifiutare (**Fonte**) | Nessuna conferma descritta (**Fonte**) | Filtri e regole «solo dal sito Libero Mail» (**Fonte**) | Inoltro automatico verso indirizzi non Libero solo con Mail Plus; nelle caselle standard solo verso altre caselle Libero; si inoltrano «tutti i messaggi in arrivo» (**Fonte**) | Non documentato (**Da verificare**) |
| **Virgilio** | No: come Libero (**Fonte**) | Nessuna conferma descritta (**Fonte**) | Filtri «solo dal sito Virgilio Mail» (**Fonte**) | Come Libero: inoltro esterno solo con Mail Plus, di tutta la posta (**Fonte**) | Non documentato (**Da verificare**) |
| **iCloud Mail** | Sì: regola su iCloud.com con condizione sul tipo di messaggio e azione di inoltro; un solo indirizzo per regola (**Fonte**) | Nessuna conferma descritta (**Fonte**) | iCloud.com dal computer e da iPhone, con guida ufficiale per iPhone (**Fonte**) | Fino a 500 regole; una regola nuova può richiedere 15 minuti; le copie conservate occupano spazio iCloud (**Fonte**) | Non documentato (**Da verificare**) |
| **Yahoo Mail** | No: i filtri (fino a 500) spostano in una cartella o nel cestino (**Fonte**) | Sì: «Verifica» e istruzioni mandate all'indirizzo di destinazione (**Fonte**) | Procedura dal browser del computer (**Fonte**) | Inoltro solo con Yahoo Mail Plus; inoltra i messaggi in arrivo, senza scelta (**Fonte**) | Non documentato (**Da verificare**) |
| **TIM Mail** (tim.it, alice.it) | Sì: regole su mittente, dominio o oggetto con azione «Inoltra a» (**Fonte**) | Non descritta (**Fonte**) | Impostazioni della webmail; app non trattata (**Fonte**) | Inoltro automatico di tutta la posta verso altri indirizzi; TIM avverte che una regola può causare problemi di invio o ricezione (**Fonte**) | Non documentato (**Da verificare**) |

## Autenticazione del messaggio inoltrato

- **SPF**: la verifica fallisce, salvo che chi inoltra faccia parte dei server autorizzati del mittente; se chi inoltra cambia il mittente della busta, SPF può passare ma non è più allineato al campo «Da» (**Fonte**: RFC 7960, §2.2). Google conferma che le email inoltrate «spesso non superano» SPF (**Fonte**).
- **DKIM**: se l'inoltro conserva il contenuto e non cambia molto le intestazioni, la firma può restare valida; cambiare oggetto, corpo o allegati la rompe (**Fonte**: RFC 7960, §2.3 e §3.2.1; Google).
- **ARC**: registra i controlli fatti a ogni passaggio, ma è uno standard sperimentale; chi riceve deve trattare ogni passaggio «con sospetto» (**Fonte**: RFC 8617). Gmail, se ARC dice che il messaggio aveva superato i controlli, rifà comunque i propri (**Fonte**).
- Che Gmail, Outlook.com, Libero, Virgilio, iCloud, Yahoo e TIM aggiungano ARC o riscrivano il mittente della busta quando inoltrano: **Da verificare** (non documentato nelle pagine per gli utenti).

## Cosa ne segue per la specifica (inferenze)

- Il piano «inoltro automatico dei soli fornitori scelti» vale per Gmail, Outlook.com, iCloud e TIM. Per **Libero, Virgilio e Yahoo** serve un'altra strada: inoltro a mano di ogni bolletta, caricamento del PDF, oppure l'indirizzo per le bollette indicato come recapito nell'area clienti del fornitore (strada C in [bollette.md](bollette.md)). L'inoltro di **tutta** la casella con Mail Plus non va proposto: costa e porta alla piattaforma posta che non le serve.
- Il primo messaggio che arriva all'indirizzo per le bollette può essere la **verifica** di Gmail o Yahoo: la piattaforma lo mostra all'inquilino, che conferma da sé; non lo conferma al posto suo.
- L'aiuto passo passo va scritto per il **browser**, spesso del computer; al banco l'inquilino accede da sé alla propria casella sul suo dispositivo, senza dare la password all'operatore.
- La guida per ogni casella chiede di scegliere come condizione il **mittente** del fornitore e, in Outlook.com, l'azione «Reindirizza a» o «Inoltra come allegato», che conservano il messaggio originale.
- Il fornitore non si riconosce dal solo campo «Da»: chiunque può scrivere all'indirizzo per le bollette. Un segnale più forte è la firma DKIM del fornitore ancora valida, quando l'inoltro non ha cambiato il messaggio; in ogni caso il fornitore e i dati di pagamento li conferma la persona, come già deciso.
- L'indirizzo per le bollette deve accettare messaggi che non superano SPF, senza scartarli come falsi.

## Da verificare

- Con una prova su caselle di prova e dati sintetici, se autorizzata: mittente visibile, PDF intatto, esito di SPF, DKIM e ARC per ogni casella e per ogni azione di Outlook.com.
- Se l'app Gmail, l'app Outlook e le app Libero, Virgilio, Yahoo e TIM permettono oggi di creare filtri di inoltro.
- Il testo esatto e la lingua del messaggio di verifica di Gmail e Yahoo, per riconoscerlo e mostrarlo bene.
- Se il tetto agli indirizzi per regola di Outlook.com tocca un solo indirizzo di destinazione.
- Quali caselle sono davvero le più usate dagli inquilini del pilota (nessun dato raccolto).
- Fastweb, Tiscali e altre caselle degli operatori non sono state lette.

## Fonti

Tutte lette il 30/11/2026.

- Google, [Inoltrare automaticamente messaggi di Gmail a un altro account](https://support.google.com/mail/answer/10957?hl=it)
- Google, [Creare regole per filtrare le email](https://support.google.com/mail/answer/6579?hl=it)
- Google, [Best practices for forwarding email to Gmail](https://support.google.com/mail/answer/175365?hl=en)
- Google, [ARC email authentication](https://knowledge.workspace.google.com/admin/security/arc-email-authentication?hl=en)
- Google, [Consentire agli utenti di inoltrare automaticamente le proprie email di Gmail](https://knowledge.workspace.google.com/admin/gmail/let-users-automatically-forward-their-own-gmail-emails?hl=it)
- Microsoft, [Attivare o disattivare l'inoltro automatico in Outlook](https://support.microsoft.com/it-it/office/attivare-o-disattivare-l-inoltro-automatico-in-outlook-7f2670a1-7fff-4475-8a3c-5822d63b0c8e)
- Microsoft, [Turn on or off automatic forwarding in Outlook.com](https://support.microsoft.com/en-us/outlook/turn-on-or-off-automatic-forwarding-in-outlook-com)
- Microsoft, [Use rules to automatically forward messages](https://support.microsoft.com/en-us/office/use-rules-to-automatically-forward-messages-45aa9664-4911-4f96-9663-ece42816d746)
- Microsoft, [Usare le regole della posta in arrivo in Outlook.com](https://support.microsoft.com/it-it/office/usare-le-regole-della-posta-in-arrivo-in-outlook-com-4b094371-a5d7-49bd-8b1b-4e4896a7cc5d)
- Microsoft, [Create and view Outlook rules with Microsoft 365 Copilot](https://support.microsoft.com/en-us/outlook/create-and-view-outlook-rules-with-microsoft-365-copilot)
- Microsoft, [Control external email forwarding](https://learn.microsoft.com/en-us/defender-office-365/outbound-spam-policies-external-email-forwarding)
- Italiaonline, [Gestione dei filtri in Libero Mail](https://aiuto.libero.it/articolo/mail/gestione-dei-filtri/) e [Inoltro automatico in Mail Plus](https://aiuto.libero.it/articolo/mail-plus/come-impostare-inoltro-automatico-in-mail-plus/)
- Italiaonline, [Gestione dei filtri in Virgilio Mail](https://aiuto.virgilio.it/articolo/mail/gestione-dei-filtri/) e [Inoltro automatico in Mail Plus](https://aiuto.virgilio.it/articolo/mail-plus/come-impostare-inoltro-automatico-in-mail-plus/)
- Apple, [Inoltrare automaticamente le email su iCloud.com](https://support.apple.com/it-it/guide/icloud/mm6b1a3960/icloud) e [versione per iPhone](https://support.apple.com/it-it/guide/icloud-iphone/mm6b1a3960/icloud)
- Apple, [Impostare regole per filtrare le email su iCloud.com](https://support.apple.com/it-it/guide/icloud/mm6b1a3f8a/icloud) e [versione per iPhone](https://support.apple.com/it-it/guide/icloud-iphone/mm6b1a3f8a/icloud)
- Yahoo, [Attiva l'inoltro automatico della email](https://it.aiuto.yahoo.com/kb/new-mail-for-desktop/Attiva-linoltro-automatico-della-email-in-Mail-per-Desktop-sln29133.html), [Enable automatic email forwarding in New Yahoo Mail](https://help.yahoo.com/kb/SLN36684.html) e [filtri](https://help.yahoo.com/kb/SLN28071.html)
- TIM, [Impostazioni Profilo](https://www.tim.it/assistenza/assistenza-tecnica/mail/guida/impostazioni-profilo) e [Non voglio ricevere alcuni messaggi](https://www.tim.it/assistenza/assistenza-tecnica/mail/faq/blocco-messaggi)
- IETF, [RFC 7960: interoperabilità di DMARC con i flussi di posta indiretti](https://www.rfc-editor.org/rfc/rfc7960.html)
- IETF, [RFC 8617: Authenticated Received Chain (ARC), sperimentale](https://www.rfc-editor.org/rfc/rfc8617.html)
