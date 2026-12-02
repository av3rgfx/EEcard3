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

## Aggiunta del 2 dicembre 2026: strade più semplici per chi è poco pratico

Ricerca svolta dall'agente in sequenza su pagine pubbliche ufficiali, senza creare account né provare i servizi. Il problema: molti inquilini anziani hanno solo il telefono, non ricordano la password della casella e le guide ufficiali parlano del computer. Legenda come sopra. «Estratto» = testo della pagina ufficiale letto nel risultato di ricerca, perché la pagina non si apriva o non mostrava il testo.

### In breve

- **Dal solo telefono** il filtro automatico è documentato solo per **iCloud**. L'app Gmail non lo offre e Google scrive che «alcune impostazioni» si cambiano solo dal computer. L'app Outlook non crea regole. Che il browser del telefono basti non è scritto da nessuna parte (**Fonte**). Il collegamento di verifica di Gmail invece si apre anche dal telefono (**Inferenza**).
- **Senza password** si entra su un altro computer solo con una **passkey già creata** (Google: si inquadra un QR col telefono, con il Bluetooth acceso) o con l'**accesso senza password di Microsoft già attivato** (Authenticator o Outlook per Android). Il messaggio «Sì» di Google sostituisce solo il secondo passaggio, non la password (**Fonte**). Il recupero con un SMS sul proprio cellulare esiste per Google, Microsoft, Libero, Yahoo e TIM. Se non c'è un dato di recupero, Libero e TIM chiedono un documento d'identità (**Fonte**).
- **Dal lato del fornitore** spesso basta un solo passaggio dal telefono: Acea, Hera e TIM distinguono l'email della bolletta (o di contatto) da quella di accesso. Enel, Iren, Fastweb, WindTre e Sorgenia la fanno cambiare dall'app o dal servizio clienti. Servizio Elettrico Nazionale attiva la bolletta via email con un modulo che chiede solo codice fiscale, numero cliente, email e cellulare, senza entrare nell'area clienti (**Fonte**). Nessun fornitore letto documenta l'invio a **due** indirizzi.
- **Inoltro a mano**: Gmail, Mail di iPhone e Libero hanno «Inoltra» nell'app; Mail di iPhone chiede se includere gli allegati (**Fonte**). Una web app può comparire nel menu «Condividi» solo se è installata, e solo con Chrome, Edge o Samsung Internet; **Safari su iPhone non lo supporta** (**Fonte**: MDN).
- **Computer al banco**: Google e Microsoft consigliano una finestra privata o la modalità ospite e di uscire dall'account. Il Garante consiglia di uscire dagli account e di non lasciare le credenziali salvate nel browser (**Fonte**). Chrome, ChromeOS e Windows hanno impostazioni che cancellano tutto alla chiusura (**Fonte**). Un'indicazione di AgID o ACN sulle postazioni condivise: **non trovata**.

### 1. Solo il telefono

| Casella | Filtro di inoltro dall'app | Dal browser del telefono |
| --- | --- | --- |
| Gmail | No: le guide di filtri e inoltro dicono «sul computer»; la guida per iPhone avverte che «alcune impostazioni» si cambiano solo dal computer (**Fonte**) | Non documentato (**Da verificare**) |
| Outlook.com | No: nella tabella di confronto Microsoft, «Create inbox rules» è «No» per iOS e Android (**Fonte**). Copilot nell'app crea regole, ma le azioni descritte sono spostare, categorizzare ed eliminare; l'inoltro non c'è (**Fonte**) | La guida per il browser mobile non parla di regole e rimanda al computer per cartelle e posta indesiderata (**Fonte**). Probabilmente serve il computer (**Inferenza**) |
| iCloud | Le regole si creano su iCloud.com anche da iPhone, con una guida ufficiale (**Fonte**, confermato) | Sì (**Fonte**) |
| Libero, Virgilio | I filtri non inoltrano (vedi sopra). L'app ha «Inoltra» in fondo al messaggio (**Fonte**) | — |
| TIM Mail | Non ha un'app propria: si usa la webmail oppure un'app di posta qualsiasi, configurata a mano (**Fonte**) | Non documentato (**Da verificare**) |

Gmail: l'inoltro parte dopo il clic sul collegamento di verifica, che arriva all'indirizzo per le bollette (**Fonte**). La piattaforma lo mostra e l'inquilino lo apre anche dal telefono (**Inferenza**).

### 2. Senza ricordare la password

- **Google, passkey**: sul computer si scrive il nome utente, si sceglie «Prova un altro metodo» e poi «Utilizza la tua passkey», si inquadra il QR col telefono e si sblocca il telefono (impronta, volto o PIN). Servono il Bluetooth acceso, Android 9 o iOS 16 e un computer con Windows 10 o macOS Ventura e un browser recente (**Fonte**). La passkey però va creata prima, dalle impostazioni dell'account. Google raccomanda di **non crearla su un dispositivo condiviso** (**Fonte**).
- **Google, messaggi «Sì/No»**: arrivano sui telefoni Android collegati all'account e sugli iPhone con l'app Gmail, ma sono il **secondo passaggio** dopo la password (**Fonte**).
- **Microsoft**: un account può diventare senza password con Microsoft Authenticator o Outlook per Android. L'accesso si conferma poi con una notifica; le altre strade sono Windows Hello, una chiave di sicurezza o un codice per SMS (**Fonte**). Va attivato prima, mentre si è dentro l'account (**Fonte**).
- **Yahoo**: c'è la passkey, ma «potrebbe non essere ancora disponibile» per tutti; Account Key non si attiva più sui nuovi account (**Fonte**). **Libero e Virgilio**: nessun accesso senza password trovato; Password Sicura aggiunge un SMS alla password (**Fonte**).
- **Password dimenticata**: Google ha una procedura di recupero e consiglia di usare un dispositivo e un luogo abituali (**Fonte**). Microsoft manda un codice al telefono o all'email di recupero (**Fonte**). Libero manda un codice al cellulare o all'email secondaria; senza questi dati chiede un documento fronte e retro (**Fonte**). TIM manda un SMS al cellulare di recupero, altrimenti chiede un modulo con il documento (**Fonte**). Yahoo usa «Aiuto per l'accesso» con il cellulare o l'email di recupero (**Fonte**).
- **Attenzione**: Libero avverte che dopo il cambio di password va cambiata anche nelle app del telefono (**Fonte**). Chi riparte da zero rischia di non leggere più la posta sul telefono (**Inferenza**).
- **Password già salvata**: può essere nel gestore delle password di Google (passwords.google.com) o nell'app Password di iPhone, da iOS 18 (**Fonte**). Libero indica proprio questa come prima strada di recupero (**Fonte**).

### 3. Computer condiviso al banco

- **Google**: su un dispositivo non tuo usa la finestra Ospite di Chrome o una finestra privata, poi chiudila o esci dall'account (**Fonte**). La modalità ospite cancella cronologia, cookie e dati dei siti alla chiusura, ma il gestore della rete e il proprietario del dispositivo possono vedere l'attività (**Fonte**). «Non chiedere più su questo computer» va spuntato solo sui dispositivi personali (**Fonte**). Google avvisa di un accesso da un dispositivo nuovo con una notifica o un'email, e su Android chiede «Sei stato tu?» (**Fonte**).
- **Microsoft**: su un computer pubblico il browser «probabilmente ricorderà» l'accesso. Usa una finestra privata (InPrivate), esci e chiudi tutte le finestre; se un dispositivo resta collegato si può uscire da tutti i dispositivi (**Fonte**).
- **Garante privacy**: su una postazione messa a disposizione da altri bisogna «uscire» dagli account e togliere ogni impostazione che salvi le credenziali nel browser (**Fonte**).
- **Impostazioni utili**, tutte documentate (**Fonte**):
  - Chrome sul computer: `BrowserGuestModeEnforced` (solo sessioni ospite), `PasswordManagerEnabled` disattivato (nessuna password salvata), `ExtensionInstallBlocklist` = `*` (nessuna estensione), `ForceEphemeralProfiles` (il profilo si cancella a fine sessione).
  - ChromeOS: la **sessione ospite gestita** cancella tutti i dati locali all'uscita e ha durata massima e uscita per inattività. Serve la licenza ChromeOS Enterprise o Education Upgrade. Alcune configurazioni mostrano all'utente un avviso di possibile monitoraggio.
  - Windows: in modalità shared PC gli account ospite si cancellano all'uscita.
- **Rischi residui** (**Inferenza**): un keylogger, sia programma sia chiavetta, legge ciò che si scrive. Chi sta accanto può vedere la password. Un'uscita dimenticata lascia la casella aperta. Che Microsoft sconsigli pagamenti e banca su un computer che non si gestisce compare in un PDF Microsoft citato dalla ricerca ma non raggiungibile (**Da verificare**).

### 4. Dal lato del fornitore

| Fornitore | Email della bolletta separata dall'accesso | Dall'app | Per telefono | Stato |
| --- | --- | --- | --- | --- |
| Enel Energia | Si cambia nell'area clienti, con un'email di conferma «del nuovo recapito per le bollette»; che sia distinta dall'email di accesso non è scritto | Attivazione dall'app sì | Sì; numero **Da verificare** | Fonte |
| Servizio Elettrico Nazionale | Modulo di attivazione senza login: codice fiscale, numero cliente, email due volte, cellulare | Non trattato | Non trattato | Fonte |
| Eni Plenitude | Attivazione dall'area personale o dall'app; quale email riceva la bolletta non è scritto | Sì (attivazione) | Una pagina vecchia di My Eni cita l'800 900 700 per cambiare formato | Da verificare |
| A2A Energia | Pagine vecchie: attivazione con codice fiscale e numero cliente, e conferma via email | Da verificare | Da verificare | Da verificare |
| Edison | Solo fonti non ufficiali | — | — | Da verificare |
| Hera | Bolletta elettronica dall'app My Hera, dai Servizi Online o con l'800 046 200; l'email di accesso si cambia altrove («Gestisci l'account»); mittente nuovo `inviobollettahera@doxee.com` | Sì | Sì | Fonte (estratto; pagina 403) |
| Iren | Dall'area clienti o dall'app IrenYou: «nuovo indirizzo e-mail a cui inviare le notifiche di emissione»; se allega il PDF, **Da verificare** | Sì | 800 969696 per altri dati | Fonte (estratto) |
| Acea Energia | Sì: campi distinti per «registrazione su MyAcea (indirizzo e-mail, password)» e «indirizzo mail per Bolletta web» | Sì | 800 38 38 38, chat, sportello | Fonte (estratto, pagine datate) |
| Sorgenia | Bollette sempre digitali; email modificabile da app (Profilo > Dati di contatto); se è distinta dall'accesso non è scritto | Sì | 800.294.333 | Fonte |
| TIM | «Email di contatto» per tutte le comunicazioni e per la notifica della fattura del fisso, con link di conferma; se è una notifica o il PDF, **Da verificare** | Sì (Profilo > Dati di contatto) | Non trattato | Fonte |
| Vodafone | Pagina per le aziende: cambio email online e email di convalida a cui rispondere entro 5 giorni; per i privati non trovata | Da verificare | Da verificare | Da verificare |
| WindTre | e-Conto by Mail dall'app, dall'area clienti o dal 159; email modificabile dall'area clienti o dal 159 | Sì | 159 | Fonte (estratto) |
| Fastweb | Guida dell'app: si cambiano la modalità di spedizione e l'email della fattura | Sì | Non trattato | Fonte (datata) |
| Iliad | Email modificabile nell'area personale; la fattura della fibra arriva via email | Da verificare | 176 | Fonte (datata) |
| Gestore dell'acqua locale | Non letto | — | — | Da verificare |

### 5. Inoltro a mano e condivisione dal telefono

- Gmail per Android: si apre l'email e si tocca «Inoltra» in fondo (**Fonte**). Che gli allegati restino non è scritto (**Da verificare**). Mail di iPhone: se ci sono allegati si sceglie «Includi» o «Non includere» (**Fonte**). Libero: «Inoltra» in fondo al messaggio (**Fonte**).
- Web Share Target: Chrome per Android dalla 76, Chrome ed Edge per computer dalla 89, Samsung Internet dalla 12; non Firefox, non Safari su Mac né su iPhone; è ancora sperimentale (**Fonte**: dati di compatibilità di MDN, 26/11/2026). Funziona solo se la web app è **installata**, e per ricevere un PDF serve un invio di tipo «POST multipart» (**Fonte**).
- Su iPhone «Aggiungi a Home» e «Apri come app web» creano l'icona (**Fonte**), ma non mettono la piattaforma nel menu «Condividi» (**Inferenza**, da MDN). Su iPhone restano l'inoltro per email e il caricamento del file dalla pagina (**Inferenza**).

### 6. Altre strade

- Nessun fornitore letto documenta l'invio automatico a un secondo indirizzo (**Da verificare** con i servizi clienti).
- Libero Mail raggruppa da sé la posta in categorie, fra cui «Utenze» (**Fonte**). Aiuta a trovare le bollette da inoltrare a mano, ma non le inoltra (**Inferenza**).
- Hera indica il mittente delle sue bollette (**Fonte**): dati così rendono più preciso il filtro, dove il filtro si può fare (**Inferenza**).

### Cosa ne segue per la specifica (inferenze)

1. **Per chi è poco pratico, partire dal fornitore e non dalla casella.** Un cambio per fornitore, fatto dall'app che l'inquilino già usa, per telefono o al banco con una bolletta di carta in mano (codice fiscale e numero cliente), mette l'indirizzo per le bollette come recapito. Non serve la password della casella. La conferma del fornitore arriva alla piattaforma, che la mostra all'inquilino. Prima di farlo bisogna dire che la bolletta non arriverà più nella sua casella: la piattaforma lo avvisa a ogni arrivo. Dove l'email della bolletta è separata da quella di accesso (Acea, Hera, TIM), l'accesso all'area clienti non cambia.
2. **Inoltro a mano assistito dal telefono.** Si salva l'indirizzo per le bollette come contatto, con un nome chiaro come «Bollette casa», e si dà una guida di tre passi per app (Gmail, Mail di iPhone, Libero). Su Android, se la piattaforma diventa installabile, si può condividere il PDF dall'app del fornitore. Su iPhone si inoltra per email o si carica il file.
3. **Filtro automatico solo dove regge**: iCloud dal telefono; Gmail e Outlook.com al computer, cioè al banco o a casa con un familiare.
4. **Computer al banco, solo per gli inquilini e con salvaguardie**:
   - una macchina dedicata, con Chrome forzato in modalità ospite (o ChromeOS con sessione ospite gestita), nessun gestore di password, nessuna estensione, profilo cancellato alla chiusura, uscita per inattività;
   - sistema aggiornato e chiuso, senza diritti di amministratore per l'inquilino, nessuna chiavetta inserita, porte controllate a vista;
   - lo schermo e la tastiera girati verso l'inquilino, mai verso l'operatore; l'operatore spiega a voce, senza toccare né leggere la password;
   - si accede con la passkey del telefono (QR e Bluetooth) quando l'inquilino ce l'ha, altrimenti con la password o il recupero via SMS sul suo telefono; mai «Non chiedere più» e mai «Resta connesso»; nessuna passkey creata sul computer del banco;
   - a fine sessione si esce dall'account, si chiude la finestra e si fa vedere all'inquilino l'avviso di nuovo accesso e l'elenco dei dispositivi collegati;
   - un cartello breve con queste regole e il consiglio di non usare la postazione per banca o pagamenti.
5. **Recupero della password al banco solo con cautela**: dopo il cambio la posta sul telefono può fermarsi finché non si aggiorna la password nell'app. Va previsto l'aiuto anche per questo passo, oppure si preferiscono le strade 1 e 2.

### Da verificare

- Se Gmail e Outlook.com nel browser del telefono (anche in «versione desktop») permettono filtri e regole oggi: è una prova pratica su caselle di prova, se autorizzata.
- Per ogni fornitore, con il servizio clienti o una prova: email della bolletta distinta dall'accesso, cambio per telefono, PDF allegato o solo link, invio a due indirizzi.
- Se il fornitore ammette che l'inquilino imposti come recapito un indirizzo gestito da terzi, e chi ne è responsabile: **serve un parere professionale** prima dell'uso reale.
- Quanti inquilini del pilota hanno una passkey, un cellulare di recupero aggiornato o la password salvata sul telefono (nessun dato).
- Costo e licenze delle impostazioni del computer al banco: la sessione ospite gestita di ChromeOS richiede una licenza.

### Fonti dell'aggiunta

Tutte lette il 02/12/2026.

- Google, [Creare regole per filtrare le email](https://support.google.com/mail/answer/6579?hl=it), [Inoltrare automaticamente messaggi di Gmail](https://support.google.com/mail/answer/10957?hl=it), [Modificare le impostazioni di Gmail (iPhone)](https://support.google.com/mail/answer/6562?hl=en&co=GENIE.Platform%3DiOS), [Browser supportati](https://support.google.com/mail/answer/6557?hl=en&co=GENIE.Platform%3DAndroid), [Inoltrare un'email (Android)](https://support.google.com/mail/answer/15162918?hl=it&co=GENIE.Platform%3DAndroid)
- Google, [Accedere con una passkey](https://support.google.com/accounts/answer/13548313?hl=it), [Verifica in due passaggi](https://support.google.com/accounts/answer/185839?hl=it&co=GENIE.Platform%3DDesktop), [Recuperare l'account](https://support.google.com/accounts/answer/7682439?hl=it), [Suggerimenti per il recupero](https://support.google.com/accounts/answer/7299973?hl=it), [Password e passkey su Android](https://support.google.com/accounts/answer/6197437?hl=it&co=GENIE.Platform%3DAndroid)
- Google, [Accedere su un dispositivo diverso dal tuo](https://support.google.com/accounts/answer/2917834?hl=it&co=GENIE.Platform%3DDesktop), [Navigare su Chrome come ospite](https://support.google.com/chrome/answer/6130773?hl=it&co=GENIE.Platform%3DDesktop), [Avvisi di sicurezza](https://support.google.com/accounts/answer/2590353?hl=en), [Attività insolita](https://support.google.com/accounts/answer/7305876?hl=en), [Sessioni ospite gestite (ChromeOS)](https://support.google.com/chrome/a/answer/3017014?hl=en), [Criteri di Chrome Enterprise](https://chromeenterprise.google/policies/) (descrizioni lette nel file pubblico `policy_templates_en-US.json`)
- Microsoft, [Confronto tra le versioni di Outlook](https://support.microsoft.com/en-us/office/compare-outlook-for-pc-outlook-on-the-web-and-outlook-for-ios-android-b26a7bf5-0ac7-48ba-97af-984e0645dde5), [Outlook.com in un browser mobile](https://support.microsoft.com/en-us/outlook/get-help-with-outlook-com-or-outlook-on-the-web-in-a-mobile-browser), [Regole con Copilot](https://support.microsoft.com/en-us/outlook/create-and-view-outlook-rules-with-microsoft-365-copilot), [Account senza password](https://support.microsoft.com/it-it/account-billing/come-passare-al-passwordless-con-l-account-microsoft-674ce301-3574-4387-a93d-916751764c43), [Password dimenticata](https://support.microsoft.com/it-it/account-billing/reimpostare-una-password-dimenticata-dell-account-microsoft-eff4f067-5042-c1a3-fe72-b04d60556c37), [Computer pubblico](https://support.microsoft.com/en-us/accounts-billing/manage/avoid-staying-signed-in-on-a-public-computer), [PC condiviso o ospite](https://learn.microsoft.com/en-us/windows/configuration/shared-pc/set-up-shared-or-guest-pc)
- Apple, [App Password](https://support.apple.com/it-it/120758), [Rispondere alle email e inoltrarle](https://support.apple.com/it-it/guide/iphone/iph3caef30a/ios), [Aprire un sito come app web](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios)
- Italiaonline, [Recupero della password](https://aiuto.libero.it/articolo/mail/recupero-della-password-dimenticata-smarrita/), [Password nell'app](https://aiuto.libero.it/articolo/mail/gestione-password-app-libero-mail/), [Messaggi nell'app](https://aiuto.libero.it/articolo/mail/lettura-gestione-messaggi-app-libero-mail/), [Categorie](https://aiuto.libero.it/articolo/mail/libero-mail-organizzare-le-mail-offerte-social-utenze/), [Password salvata nel browser](https://aiuto.libero.it/articolo/mail/come-recuperare-la-password-salvata-nel-browser/)
- Yahoo, [Account Key](https://help.yahoo.com/kb/SLN25781.html), [Passkey](https://in.help.yahoo.com/kb/SLN35635.html), [Problemi di accesso](https://it.aiuto.yahoo.com/kb/SLN2051.html)
- TIM, [Recupera username e password](https://www.tim.it/assistenza/assistenza-tecnica/mail/autenticazione/user-password), [Configurare la posta sul telefono](https://www.tim.it/assistenza/assistenza-tecnica/mail/configurazione/client-mobile), [Email e numero di contatto](https://www.tim.it/assistenza/per-la-tua-linea/comunicazioni)
- Garante privacy, [Estate: consigli per la privacy](https://www.garanteprivacy.it/it/temi/estate)
- Enel Energia, [Bolletta Web](https://www.enel.it/it-it/assistenza/luce-gas/bolletta-web); Servizio Elettrico Nazionale, [Bollett@Online](https://www.servizioelettriconazionale.it/it-IT/bolletta/servizi/online) e [modulo di attivazione](https://www.servizioelettriconazionale.it/it-IT/clienti/SEN/servizi/bolletta/online/BolAL.jsp); Plenitude, [Bolletta digitale](https://eniplenitude.com/info/bolletta-digitale) e [Modifica dei dati](https://eniplenitude.com/info/modifica-dati-anagrafici); A2A, [Area clienti (pagina vecchia)](http://casa2a.a2aenergia.eu/home/cms/a2aenergia/area_clienti/servizionline/)
- Hera, [My Hera](https://www.gruppohera.it/assistenza/my-hera) e [Bolletta digitale](https://heracomm.gruppohera.it/w/faq/gestione-fornitura/come-attivare-la-bolletta-digitale-luce-e-gas) (estratti); Iren, [Dati contrattuali](https://www.irenlucegas.it/assistenza/gestisci-il-tuo-contratto/aggiornamento-dati-contrattuali) e [App IrenYou](https://www.irenlucegas.it/assistenza/gestisci-il-tuo-contratto/app-iren-you) (estratti); Acea Energia, [Variazione dati](https://www.aceaenergia.it/trova-e-risolvi/variazione-dati-anagrafici) e [Bolletta web](https://www.aceaenergia.it/trova-e-risolvi/bolletta-web) (estratti); Sorgenia, [Cambiare i recapiti](https://www.sorgenia.it/faq/come-cambiare-recapiti)
- Vodafone, [Modifica dati (aziende)](https://www.vodafone.it/nw/business/ecare/modifica-dati.html); WindTre, [Condizioni dei servizi](https://www.windtre.it/Document/moduli-utili/mobile/20250402/CGC_Servizi_WINDTRE_02042025.pdf) (estratto); Fastweb, [App MyFastweb](https://www.fastweb.it/myfastweb/assistenza/guide/myfastweb-app/); Iliad, [Modifica dei dati](https://www.iliad.it/assistenza/298.html) e [Carta dei servizi fibra](https://www.iliad.it/docs/carta_dei_servizi_offerta_fibra.pdf)
- MDN, [share_target](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target) e [dati di compatibilità 8.1.11](https://github.com/mdn/browser-compat-data); Chrome for Developers, [Web Share Target](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target)
