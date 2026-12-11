# Collegare la casella Gmail: requisiti di Google, costi, tempi e chi ci è riuscito

Ricerca dell'11 dicembre 2026, svolta da un sub-agente su fonti pubbliche. Non è un parere.
Risponde allo studio chiesto dal socio commerciale: quali app, anche poco note, hanno ottenuto da Google il permesso di leggere Gmail, come ci sono arrivate, con quali requisiti, costi e tempi. Il collegamento della casella **resta fuori dal pilota** ([PRODUCT.md](../../PRODUCT.md) §12, 19/10/2026; riconfermato l'8/12/2026): lo studio serve a decidere più avanti. Completa la riga «D. Collegare la casella» di [bollette.md](bollette.md) senza ripeterla; non ripete [servizi-simili-bollette.md](servizi-simili-bollette.md) (password per le app, ponte con Gmail).

**Come è stata letta.** Le pagine di Google, dell'App Defense Alliance e delle aziende **non si aprivano** da questo ambiente: la rete della sessione non raggiunge `developers.google.com`, `support.google.com` e `appdefensealliance.dev`. Tutto ciò che segue viene dagli **estratti della ricerca web**, limitata dove possibile ai domini ufficiali, letti l'11/12/2026. Prima di una decisione ogni **Fonte** va riletta sulla pagina intera.

**Controllo a campione** (agente principale, 11/12/2026, con altre ricerche web limitate ai domini di Google): confermati il rinnovo del controllo ogni 12 mesi [10], i limiti della modalità di prova (100 utenti, permesso di 7 giorni) [14][15], il tetto di 100 utenti per le app non verificate [13] e la possibilità per un amministratore di Workspace di segnare un'app come fidata [14][25], che non serve per caselle Gmail personali. Resta il contrasto sui costi: la FAQ dice che Google non fa pagare [9], la pagina della Health API indica 500–4.500 $ per il laboratorio [21]; le due cose sono compatibili (paga lo sviluppatore al laboratorio), ma la cifra va chiesta con un preventivo.

Legenda: **Fonte** = ciò che dice la fonte (qui negli estratti); **Inferenza** = ciò che ne deduce il sub-agente; **Da verificare** = non confermato.

Tre parole usate spesso:
- **OAuth**: il modo standard con cui una persona dà a un'app il permesso di usare il suo account senza darle la password. Google mostra una schermata con l'elenco dei permessi e il tasto «Consenti».
- **Ambito** (in inglese *scope*): il singolo permesso chiesto, per esempio «leggere la posta». Google li divide in normali, «sensitive» (sensibili) e «restricted» (riservati, i più controllati).
- **CASA** (Cloud Application Security Assessment): il controllo di sicurezza che Google chiede per gli ambiti riservati. Lo fa un laboratorio autorizzato, con le regole dell'App Defense Alliance (ADA), un'associazione di settore nata da Google.

## In breve

1. **Leggere le email Gmail richiede sempre un ambito riservato.** Lo sono `gmail.readonly`, `gmail.metadata`, `gmail.modify` e `https://mail.google.com/`. Quest'ultimo è anche l'unico per l'IMAP con OAuth, che quindi ha gli stessi obblighi [1][18] (**Fonte**).
2. **Per un'app come Connetto la strada è una sola:** verifica del marchio, verifica degli ambiti riservati (giustificazione, video, informativa sul proprio dominio) e controllo CASA. Il controllo serve perché i dati passano dal server, e si **ripete ogni 12 mesi** [2][7][10] (**Fonte**).
3. **Il costo è molto sceso rispetto al 2019.** Google non fa pagare; si paga il laboratorio. Una pagina di Google indica 500–4.500 $ [21]. I listini pubblicati dai laboratori vanno da 675 $ (TAC Security, livello base) a 4.500–6.000 $ (Leviathan, livello base; TAC, livello alto) [36][37] (**Fonte**). Le cifre del 2019, 15.000–75.000 $, sono superate [48][63].
4. **I tempi sono di settimane, non di giorni.** Google indica circa 6 settimane per la verifica degli ambiti riservati, controllo compreso; 2–3 giorni lavorativi per il marchio [9][4] (**Fonte**). Le aziende raccontano da circa un mese a oltre 50 giorni di attesa [45][64]. **Inferenza:** conviene pianificare 2–3 mesi.
5. **Nessuna scorciatoia regge un pilota con clienti veri.**
   - In modalità di prova: al massimo 100 utenti, e il permesso scade dopo 7 giorni.
   - Da non verificata: schermata d'avviso e al massimo 100 utenti per tutta la vita del progetto.
   - «Interna» vale solo per utenti dello stesso Google Workspace; «personale» solo per l'account di chi crea l'app [12][13][14][15][16] (**Fonte**).
6. **Le regole d'uso («Limited Use») sono strette.**
   - I dati servono solo a funzioni visibili all'utente.
   - Sono vietati pubblicità, vendita, decisioni di credito e addestramento di modelli di IA oltre quello personale dell'utente.
   - Nessuno li legge, salvo consenso, sicurezza o legge [5][6] (**Fonte**).
   - Fra gli usi ammessi ci sono i servizi di «monitoraggio a beneficio dell'utente», come itinerari e pacchi [6] (**Fonte**). Un archivio di bollette ci somiglia (**Inferenza**; **Da verificare** con Google).
7. **Molte app, anche piccole, dichiarano di avercela fatta**, quasi sempre al livello base e spesso con TAC Security. Fra queste ci sono quattro lettori di fatture e ricevute da Gmail: Tailride, Gennai, ExpenseBot e ReceiptFlow (§4) (**Fonte**: le aziende stesse). Un registro pubblico delle app CASA non è stato trovato.
8. **Altri hanno chiuso o rinunciato per i costi.**
   - Nel 2019: Context.io, EmailMonkey e Wordzen; Leave Me Alone passò per un periodo all'IMAP con password.
   - Un fondatore racconta di aver tolto OAuth e di essere passato a **indirizzi di inoltro con filtro**, la stessa strada scelta per il pilota [48][52][61] (**Fonte**).
9. **Microsoft (Outlook, Hotmail) chiede meno.** Anche un account personale può dare il permesso `Mail.Read` senza amministratore. Per evitare blocchi serve la «verifica dell'editore», gratuita. Nelle pagine lette non c'è un controllo esterno obbligatorio come CASA [39][41] (**Fonte**; **Inferenza** sull'assenza).
10. **La verifica non risolve la privacy.** Il permesso dato dall'inquilino copre tutta la casella, anche se Connetto cerca solo le email dei fornitori. La verifica di Google non equivale alla conformità al GDPR (**Inferenza**; vedi §6).

## 1. Cosa chiede Google oggi

### 1.1 Gli ambiti Gmail

| Ambito | Cosa permette | Categoria |
| --- | --- | --- |
| `https://mail.google.com/` | Tutto, anche IMAP, POP e SMTP. Google: chiederlo solo se l'app deve cancellare subito e per sempre, saltando il cestino [1] | Riservato [1] |
| `gmail.modify` | Leggere e modificare, ma non cancellare per sempre [1] | Riservato [1] |
| `gmail.readonly` | Leggere tutti i messaggi e i loro dati, senza scrivere [1][20] | Riservato [1] |
| `gmail.metadata` | Intestazioni, etichette e storico; **niente testo né allegati** [1] | Riservato [1] |
| `gmail.settings.basic`, `gmail.settings.sharing` | Impostazioni, filtri, inoltro | Riservati: la regola copre ogni ambito che controlla «email forwarding, or admin settings» [6]; elenco confermato da Nylas (**Fonte secondaria**) [60] |
| `gmail.send` | Solo inviare | Sensibile, non riservato [1][3] |
| `gmail.addons.current.message.readonly` e `.metadata` | Solo il messaggio aperto, mentre gira un componente aggiuntivo di Gmail [19] | **Fonti in disaccordo:** la tabella degli ambiti Gmail le mette fra le sensibili [1]; la pagina dei componenti aggiuntivi chiama la prima «very broad, restricted» [19]. **Da verificare** nella console |

- **Definizione** (**Fonte** [6]): è riservato ogni ambito che permette di «read, create, or modify message bodies (including attachments), metadata, or headers; or control mailbox access, email forwarding, or admin settings».
- **Ambito minimo** (**Fonte** [11][20]): si chiede l'ambito più stretto che basta, e la giustificazione deve dire perché uno più stretto non funziona. Se l'ambito è più largo dell'uso, Google indica quello più stretto. Una giustificazione insufficiente porta al rifiuto.
- **Inferenza per le bollette:**
  - la bolletta è di solito un PDF allegato, quindi serve almeno `gmail.readonly`, perché `gmail.metadata` non dà gli allegati;
  - anche creare il filtro di inoltro al posto dell'inquilino richiederebbe un ambito riservato, quello delle impostazioni.

### 1.2 I passi della verifica

1. **Marchio** (**Fonte** [4][11]):
   - nome, logo, una homepage che descrive l'app e porta all'informativa;
   - tutti i domini usati vanno verificati in Google Search Console da un proprietario o editor del progetto: homepage, informativa, termini, indirizzi di ritorno dopo il consenso;
   - se il fornitore dell'hosting usa un dominio condiviso, Google raccomanda il proprio;
   - risposta in 2–3 giorni lavorativi;
   - il marchio va pubblicato prima di chiedere gli ambiti.
2. **Informativa privacy** (**Fonte** [11]): visibile, sullo **stesso dominio** della homepage e collegata alla schermata di consenso. Non si accettano modelli o esempi. Serve una dichiarazione che l'uso dei dati rispetta i requisiti «Limited Use», nell'app o sul sito [5].
3. **Giustificazione degli ambiti** (**Fonte** [11]): quali funzioni usano ogni ambito riservato e perché non basta un ambito più stretto.
4. **Video dimostrativo** (**Fonte** [11]):
   - mostra tutto il percorso: schermata di consenso completa, con gli stessi ambiti chiesti, stesso nome e stesso marchio, e l'uso dei dati nell'app;
   - si carica su YouTube come video «non in elenco».
5. **Controllo di sicurezza CASA**, come ultimo passo, quando tutto il resto è a posto. Google comunica per email il livello assegnato e la scadenza [7][8] (**Fonte**). Vedi §1.4.
6. **Rinnovo** ogni 12 mesi [10] (**Fonte**).

### 1.3 Le regole d'uso dei dati («Limited Use»)

Dalla Google API Services User Data Policy [5] e dalla policy dei dati di Google Workspace [6] (**Fonte**):

- **Solo per le funzioni dell'app.** I dati servono solo a funzioni visibili e in evidenza nell'interfaccia.
- **Trasferimenti ammessi solo in quattro casi:**
  - per funzioni che l'utente vede e accetta;
  - per sicurezza, per esempio per indagare un abuso;
  - per obbligo di legge;
  - in una fusione o cessione, con consenso esplicito preventivo.
- **Nessuna persona legge i dati**, salvo consenso esplicito documentato, sicurezza o obbligo di legge.
- **Vietati:**
  - vendere i dati o passarli a piattaforme pubblicitarie o a chi commercia dati;
  - mostrare pubblicità, anche personalizzata;
  - usarli per decisioni di credito o prestito.
- **Intelligenza artificiale:** è vietato usare i dati per creare, addestrare o migliorare un modello oltre il modello personale di quell'utente [6].
- **Regole che valgono anche per i dati derivati:** le regole valgono anche per i dati aggregati, resi anonimi o derivati [5].
- **Controlli di Google:** Google può chiedere una verifica, anche un audit, del rispetto delle regole [6].
- **Usi ammessi per Gmail** [6]: client di posta; backup automatico; strumenti di produttività (CRM, invio differito, stampa unione, riassunti con IA); applicazioni che «use information from emails to provide reporting or monitoring services for the benefit of users», con esempi su viaggi, voli e pacchi.
- **Usi non ammessi** [6]: tastiere del telefono; esportazioni una tantum o manuali; conservare in Gmail dati che non sono email; più account per aggirare i limiti; posta indesiderata.
- **Da verificare:**
  - se Google consideri un archivio di bollette un servizio di monitoraggio ammesso;
  - un estratto della policy cita il divieto di creare «permanent copies of Google User data» [6], nel contesto dello scraping e dell'IA. Se valga per un archivio di bollette va letto sul testo intero: il backup della posta è fra gli usi ammessi.

### 1.4 Il controllo di sicurezza (CASA)

- **Quando è obbligatorio** (**Fonte** [2][7]):
  - per le app che accedono, o possono accedere, ai dati riservati «from or through a server», cioè li conservano o li fanno passare da un server;
  - si fa ogni anno, con un valutatore indipendente approvato da Google;
  - senza ambiti riservati non serve.
- **Le app senza server** (solo sul dispositivo) restano un caso incerto.
  - Pegasus Mail, client per Windows, nel 2022 ha ottenuto l'approvazione; il suo autore riteneva di poter essere esente perché conserva tutto in locale, e trovava la documentazione «extremely ambiguous» [58].
  - Mimestream, client per Mac, nel 2024 ha dovuto fare CASA [44] (**Fonte**: le aziende).
  - Per Connetto, che ha un server, il caso non si pone (**Inferenza**).
- **Livelli** (**Fonte**):
  - **Come Google decide:** valuta il rischio in base al numero di utenti, agli ambiti chiesti e ad altri fattori. Ogni app riceve il livello 2 o il livello 3 (*tier 2*, *tier 3*). I livelli non scendono, e un'app al livello 3 resta al livello 3 negli anni successivi [7][8].
  - **I nuovi nomi dell'ADA:** l'ADA oggi parla di «assurance levels» AL1 e AL2. L'AL2 è la valutazione completa di app, infrastruttura e luoghi dove si conservano i dati. I requisiti sono gli stessi per tutti i livelli: cambia solo il metodo di verifica, basato su OWASP ASVS. Il livello lo decide Google, non lo sviluppatore [28][29].
  - **Pagine datate:** l'ultimo aggiornamento dichiarato del programma CASA è del 29/3/2023 [34]. Una valutazione avviata dallo sviluppatore vale un anno [32]. Le pagine ADA vanno quindi rilette prima di decidere (**Inferenza**).
  - **Corrispondenza:** i laboratori fanno corrispondere AL1 al vecchio livello 2 e AL2 al livello 3 [36].
- **Autoverifica gratuita: fonti in disaccordo.** Google descrive un percorso gratuito per il livello 2, con scansione fatta dallo sviluppatore [8]. L'ADA segna quella scansione come «deprecated» e indirizza ai laboratori [31]. **Da verificare.**
- **Chi lo fa** (**Fonte** [30]): solo i laboratori autorizzati elencati dall'ADA:
  - TAC Security, Bishop Fox, KPMG, Leviathan Security, NCC Group;
  - NetSentries Technologies, Orange Cyberdefense South Africa, Prescient Security, DEKRA.
  - Matter Mail scrive di aver usato **ValueMentor** a fine 2026 [45], che nell'estratto dell'elenco non compare: **Da verificare**.
- **Esito:** il laboratorio rilascia una lettera di validazione (LOV) che arriva a Google [8][9] (**Fonte**).
- **Rinnovo** (**Fonte** [2][10]):
  - ogni 12 mesi dalla data della lettera precedente, con un test completo anche se l'app non è cambiata;
  - un ambito riservato nuovo può richiedere un nuovo controllo;
  - Google avvisa per email quando è ora;
  - l'accesso agli ambiti verificati dipende dal rinnovo;
  - se un ambito non è approvato, Google revoca i permessi già dati.
- **Riduzioni:** con il programma «CASA Accelerator» il laboratorio può riusare certificazioni già valide come SOC 2, ISO/IEC 27001 o HITRUST [33] (**Fonte**).
- **Altri obblighi:** cifratura, protocolli sicuri e segnalazione degli incidenti di sicurezza [6] (**Fonte**).

## 2. Costi e tempi

### 2.1 Costi del controllo

| Chi lo dice | Cifra | Note |
| --- | --- | --- |
| Google, FAQ della verifica [8][9] | Google non fa pagare | Il prezzo si concorda fra sviluppatore e laboratorio; per il livello 3 paga lo sviluppatore (**Fonte**) |
| Google, verifica dell'app per la Health API [21] | 500–4.500 $, secondo la complessità | Pagina di un'altra API, stesso programma CASA (**Fonte**) |
| TAC Security, pagina CASA [36] | AL1: 675 $ «Basic» (con 2 rivalidazioni), 855 $ «Premium». AL2: 5.400 $ | Dalla valutazione alla lettera in circa 1–4 settimane (**Fonte**) |
| TAC Security, sito del servizio CASA [36] | AL1 675 $; AL2 **4.500 $ l'anno** per app | In conflitto con la riga sopra: **Da verificare** con un preventivo |
| TAC Security, FAQ di dicembre 2024 [36] | 540 $ (livello 2 base), 720 $, 1.800 $, 4.500 $ (livello 3) | Listino precedente |
| Leviathan Security [37] | AL1: 3.000 $ (inizio entro 30 giorni), 4.500 $ (entro 10), 6.000 $ (entro 2); un giro di ritest | AL2 su preventivo. Durata tipica 2–6 settimane (**Fonte**) |
| Secusy [38] | AL1 499–3.000 $; AL2 2.999 $ più 500 $ | Che sia un laboratorio autorizzato: **Da verificare** |
| Un SaaS per Gmail e Slack (autore su dev.to) [59] | 720 $, piano TAC con rivalidazioni illimitate | Racconto, livello 2 (**Fonte**: l'azienda) |
| Matter Mail [45] | I rinnovi costano circa la metà del primo controllo | Racconto di dicembre 2026; la cifra non è detta (**Fonte**: l'azienda) |
| GMass (2019) e The Register (2019) [48][63] | 15.000–75.000 $ l'anno | **Superato:** erano i prezzi dei primi valutatori nel 2019 |

- **Inferenza:** per una piccola app al livello base il controllo costa oggi **da qualche centinaio a qualche migliaio di dollari l'anno**. Il livello alto costa di più e il prezzo va chiesto.
- **Costi non quotati dalle fonti** (**Inferenza**): le correzioni di sicurezza chieste dal laboratorio, il lavoro interno (video, informativa, homepage, dominio), il parere privacy e il tempo per ogni rinnovo.
- **Uso dell'API Gmail** (**Fonte** [23]):
  - dal 24/11/2026 Google ha livelli d'uso per le API di Workspace. Il livello «Standard» è gratuito, con limiti per Gmail di 1.200.000 unità al minuto per progetto e 6.000 per utente;
  - il livello «Scaled» si paga oltre quote giornaliere gratuite molto ampie: per Gmail, per esempio, 1 milione di richieste «Premium» al giorno. I limiti e la fatturazione si applicano dal 1/4/2027.
  - **Inferenza:** per qualche centinaio di inquilini l'API resta gratuita.

### 2.2 Tempi

| Passo | Tempo indicato | Fonte |
| --- | --- | --- |
| Marchio | 2–3 giorni lavorativi | Google [4] |
| Ambiti sensibili | Fino a 10 giorni | Google [3] |
| Ambiti riservati | «Several weeks»; la FAQ indica **6 settimane** attese, controllo compreso. Varia secondo la prontezza dello sviluppatore | Google [2][9] |
| Controllo CASA | 2–3 settimane (livello 2), 4–6 settimane (livello 3) | Google, Health API [21] |
| Controllo CASA | 2–6 settimane; 1–4 settimane fino alla lettera | Leviathan [37], TAC [36] |
| Esperienza reale | Circa 1 mese in tutto; il video rifiutato due volte; il laboratorio ha chiuso in una settimana, con tre giri di test. Dall'email di Google ci sono circa 3 mesi per finire il controllo, poi si ricomincia | Matter Mail, 8/12/2026 [45] (**Fonte**: l'azienda) |
| Esperienza reale | Verifica ferma «under review» da oltre 50 giorni | Forum di Google, luglio 2026 [64] (**Da verificare**: racconto di un utente) |

- **Inferenza:** se l'app è pronta conviene pianificare **2–3 mesi**, con un margine per i rifiuti del video e per le code dei laboratori.

## 3. Le strade che evitano la verifica completa

| Strada | Cosa dice Google (**Fonte**) | Usabile per un pilota con clienti veri? (**Inferenza**) |
| --- | --- | --- |
| **App in prova** («Testing») | Non serve la verifica, ma al massimo **100 utenti di prova** elencati a mano [14]. Il permesso dura **7 giorni**, salvo per i soli ambiti di accesso base [15]. Compaiono la schermata «app non verificata» e il tetto di 100 utenti [13]. Google chiede progetti separati per prova e produzione [12] | **No.** Ogni settimana l'inquilino dovrebbe ridare il permesso. Va bene solo per una prova usa e getta su caselle di prova |
| **App non verificata in produzione** | Schermata d'avviso prima del consenso; al massimo **100 nuovi utenti per tutta la vita del progetto**, senza azzeramento. Superato il tetto, l'accesso con Google si può bloccare [13]. Nei domini Workspace, dal luglio 2019 le app non verificate che leggono Gmail sono bloccate per le nuove installazioni, salvo fiducia dell'amministratore [25][27] | **No:** avviso che spaventa, tetto basso e niente rimedio |
| **Uso personale** | Un progetto di tipo «Personal» lo autorizza solo l'account che l'ha creato e non si converte in un altro tipo; niente verifica, niente tetto, niente avviso [16]. Una FAQ più vecchia parlava di meno di 100 utenti conosciuti di persona, con avviso e tetto [8] | **No:** vale solo per chi crea l'app |
| **App interna di Google Workspace** | Solo per gli utenti dell'organizzazione che possiede il progetto; gli ambiti non passano dalla revisione di Google [12][17] | **No:** gli inquilini usano caselle Gmail personali |
| **IMAP con OAuth** | Usa `https://mail.google.com/`, riservato e il più ampio. Google chiede di passare all'API Gmail se l'app non cancella per sempre [18][20] | **No:** stessi obblighi, con un permesso più largo |
| **IMAP con password per le app** | Esiste solo con la verifica in due passaggi e non per gli account di lavoro; Google la sconsiglia. La sola password non funziona più dal 2025 [22] | **No:** già esclusa in [servizi-simili-bollette.md](servizi-simili-bollette.md); dà una chiave a tutta la posta |
| **Intermediario con un'app già verificata** (per esempio Nylas) | Nylas dichiara verifica e CASA già fatte. Nella schermata compare «Nylas» e i limiti d'uso sono condivisi; il servizio fa parte di un piano annuale a pagamento [60] (**Fonte**: Nylas) | **Da verificare:** se Google lo ammette per il caso di Connetto, dove stanno i dati, quanto costa. Aggiunge un'azienda in più che vede la posta |
| **Componente aggiuntivo di Gmail** | Legge solo il messaggio aperto, mentre l'utente lo usa [19] | **Non meglio dell'inoltro:** richiede un gesto a ogni bolletta. Se l'ambito è riservato e i dati vanno al server, serve comunque CASA |
| **Inoltro a un indirizzo** (strada del pilota) | Nessun ambito Gmail. Nylas conferma che l'inoltro evita la verifica, ma prende solo la posta arrivata dopo l'attivazione [60] (**Fonte secondaria**) | **Sì**, già scelta ([bollette.md](bollette.md), strada B) |

## 4. Chi dichiara di avercela fatta

**Non esiste un elenco pubblico ufficiale trovato.**
- L'ADA ha aperto il 7/5/2026 un portale pubblico dei prodotti certificati, ma contiene solo **app per telefono** (MASA, 45 app all'apertura), non le app web CASA [35] (**Fonte**).
- Gli amministratori di Google Workspace vedono la dicitura «Verified» nella loro console, che però non è pubblica [27] (**Fonte**).
- Quello che segue è quindi ciò che **dichiarano le aziende** sulle loro pagine, letto negli estratti della ricerca: **nessuna conferma indipendente**.

| App | Cosa fa con Gmail | Cosa dichiara | Fonte (letta l'11/12/2026) |
| --- | --- | --- | --- |
| **Mimestream** | Client Gmail per Mac | CASA livello 2 con TAC Security, pagato dall'azienda. Google ha esteso l'obbligo **anche a un client desktop**. Da ripetere ogni anno. Lettere: livello 2 dal 21/7/2025 al 22/7/2026; AL1 dal 5/8/2026 al 6/8/2027 | Blog e Trust Center [44] |
| **Matter Mail** | Client di posta per iPhone, iPad, Mac e Android | Circa 1 mese in tutto; il video rifiutato due volte; laboratorio ValueMentor, tre giri di test, lettera in una settimana; circa 3 mesi di tempo per finire il controllo; rinnovi a circa metà prezzo | Blog, 8/12/2026 [45] |
| **Filo** | Client di posta con IA | CASA **livello 3**, con un laboratorio autorizzato; post del giugno 2025 | Blog e pagina sulla protezione dei dati [46] |
| **Mailmeteor** | Stampa unione per Gmail e Fogli | 2022: valutazione completa di NCC Group, limitata alle funzioni che toccano gli ambiti riservati. 2023: livello 3, scaduto il 29/4/2024. 2025 e 2026: TAC Security (audit di dicembre 2024 e novembre 2025), livello 3 | Pagina sicurezza e lettere pubblicate [47] |
| **GMass** | Invio di campagne da Gmail | 2019: contatti con Leviathan e Bishop Fox. Bishop Fox ottenne da Google un questionario di autovalutazione (approvato il 21/6/2019), meno costoso. Poi «verified and approved by Google». L'app sorella Wordzen non fu verificata | Blog del fondatore [48] |
| **Boomerang** (Baydin) | Invio differito e promemoria in Gmail | Ha superato la verifica OAuth di Google, «which includes a Privacy Policy review and a security assessment»; audit SOC 2 Type II nel 2022 | Pagine sulla sicurezza [49] |
| **Clean Email** | Pulizia della casella | Controllo superato ogni anno dal 2019; una versione della pagina segna il 2025, un'altra anche il 2026 | Pagina sulla conformità [50] |
| **Email Unsubscriber** | Cancellazione dalle newsletter | CASA livello 2 con TAC Security; dopo, Google ha completato la verifica e l'app supporta Gmail | Blog [51] |
| **Leave Me Alone** | Cancellazione dalle newsletter | Nel 2019 lasciò l'API Gmail per l'IMAP perché 15.000–75.000 $ erano «beyond our means»; poi «audited and certified by a Google-approved security assessment company» | Blog e pagina sicurezza [52] |
| **Tailride** | Cerca ogni ora fatture, ricevute e bollette in Gmail | CASA livello 2; sola lettura. Dichiara di tenere solo fatture e dati estratti, ma un altro articolo dice che cerca in tutta la casella | Pagine del servizio [53] |
| **Gennai** | Fatture da Gmail e Outlook, anche scritte nel testo | CASA livello 2 tramite ADA; sola lettura; dati mai usati per addestrare IA né venduti | Sito e FAQ [54] |
| **ExpenseBot** | Ricevute da Gmail a Fogli Google | CASA livello 2 nel 2026, con un laboratorio autorizzato; legge solo le email di ricevute | Sito [55] |
| **ReceiptFlow** | Ricevute e fatture dalla casella | CASA livello 2; permesso in sola lettura | Scheda su Google Play [56] |
| **Inbox Zero** | Assistente IA per la posta, codice aperto | Verificata da un valutatore di Google, CASA livello 2; SOC 2 Type 2 | Pagina per le aziende [57] |
| **Pegasus Mail** | Client di posta per Windows | Approvata nel 2022 per OAuth con Gmail, dopo dubbi su un'esenzione per i dati tenuti solo in locale | Notizie del sito [58] |

**Cosa insegnano** (**Inferenza**):
- **Livello:** le app piccole ottengono di solito il livello base. Il livello 3 tocca ad app più grandi o con molti ambiti; Filo e Mailmeteor ne sono esempi.
- **Laboratorio:** TAC Security è il più citato, per il prezzo.
- **Problemi raccontati:** rifiuti del video, giri di test, code dei laboratori e il rinnovo annuale.
- **Conferma ufficiale:** nessuna azienda letta riporta i costi interni. Per confermare uno stato serve la lettera di validazione, che alcune pubblicano (Mimestream, Mailmeteor).

### 4.1 Chi ha perso l'accesso o ci ha rinunciato

- **Annuncio di Google, 2018–2019** (**Fonte** [26][25]):
  - l'8/10/2018 Google annuncia regole più strette sugli ambiti Gmail;
  - le app obbligate al controllo che non lo fanno «will be subject to having their Gmail API access suspended»;
  - dall'8/7/2019 nei domini Workspace le app non verificate che leggono Gmail sono bloccate per le nuove installazioni.
- **Context.io ed EmailMonkey** hanno annunciato la chiusura nel 2019 [48] (**Fonte secondaria**: GMass). Il motivo, letto nell'avviso di Context.io: **Da verificare**.
- **Wordzen**, dello stesso autore di GMass: chiusa perché il costo del controllo non valeva [48] (**Fonte**).
- **Arrows**, agosto 2019: la squadra scopre che le regole arrivano mesi prima del previsto; non può pagare e non è pronta al lancio, quindi cambia strategia [62] (**Fonte**: post dell'azienda).
- **Leave Me Alone**: rinuncia temporanea, passando all'IMAP con password, poi la verifica [52] (**Fonte**). Oggi quella via d'uscita è chiusa, perché la sola password non funziona più [22] (**Inferenza**).
- **Un fondatore su Indie Hackers** ha tolto il collegamento Gmail con OAuth. Il controllo di livello 2 «costs thousands» e il prodotto non incassava ancora. Al suo posto ha messo **un indirizzo di inoltro per utente e un filtro Gmail preparato per lui** [61] (**Fonte**: post; data e nome del prodotto **Da verificare**). È la stessa strada del pilota di Connetto (**Inferenza**).
- **The Register**, febbraio 2019: cita un'azienda piccola che rischiava la chiusura per i costi [63] (**Fonte secondaria**).

## 5. Microsoft Outlook e Hotmail

- **Permesso:** il permesso delegato `Mail.Read` di Microsoft Graph legge la casella dell'utente collegato. Si può concedere anche dagli **account Microsoft personali** e **non richiede un amministratore**; la versione senza utente, per tutte le caselle, invece sì [39] (**Fonte**).
- **Limiti delle organizzazioni:** gli utenti danno il consenso per i propri dati, ma un'organizzazione può limitarlo [40] (**Fonte**).
- **Verifica dell'editore:**
  - dal novembre 2020, dove è attivo il «consenso con controllo del rischio», gli utenti non possono dare il permesso alla maggior parte delle nuove app non verificate. Riguarda le app multi-organizzazione registrate dopo l'8/11/2020 che chiedono più dei permessi di base;
  - la verifica è **gratuita**. Richiede un account verificato del Microsoft AI Cloud Partner Program (prima Microsoft Partner Network) e un'app registrata con un account di lavoro, non personale [41] (**Fonte**).
- **Programmi facoltativi:** l'autodichiarazione «Publisher Attestation» e la «Microsoft 365 Certification» si rinnovano ogni anno. La certificazione è raccomandata per le app che usano Graph e dati sensibili e in alcuni casi può essere richiesta da un'organizzazione [42] (**Fonte**).
- **Schermata con gli account personali:** dalle risposte della comunità Microsoft, l'etichetta «non verificato» sparisce solo con un editore verificato [43] (**Da verificare**: non è documentazione ufficiale).
- **Inferenza:** nelle pagine lette non c'è un controllo di sicurezza esterno obbligatorio come CASA; la strada Microsoft è più leggera.
- **Da verificare:** un laboratorio autorizzato, Leviathan, scrive che l'ADA oggi comprende anche Microsoft e Meta [37]. Una conferma ufficiale non è stata trovata.

## 6. Cosa ne segue per Connetto (inferenze del sub-agente)

### 6.1 Passi, se un giorno si decidesse di farlo

1. **Ambito unico** `gmail.readonly`. Connetto cercherebbe solo le email dei fornitori scelti, ma il permesso resterebbe su tutta la casella. Niente `modify` né `mail.google.com`.
2. **Dominio proprio** verificato. L'app oggi è su Scalingo, a Parigi ([ARCHITECTURE.md](../../ARCHITECTURE.md)): non va usato un dominio condiviso del fornitore.
3. **Homepage pubblica** che spiega il collegamento, e **informativa** sullo stesso dominio con la dichiarazione «Limited Use».
4. **Due progetti Google Cloud**, uno per le prove e uno per la produzione.
5. **Marchio**, poi la **richiesta degli ambiti**, con la giustificazione («monitoraggio delle bollette a beneficio dell'inquilino») e il video.
6. **Preparazione al controllo:** scansioni, correzioni, scelta del laboratorio con più preventivi, lettera di validazione.
7. **Apertura** agli inquilini solo dopo l'approvazione.

### 6.2 Tempi e costi stimati

- **Tempi:**
  - 2–3 mesi dalla richiesta, se l'app e i documenti sono pronti;
  - prima c'è il lavoro di costruzione: collegamento, custodia dei permessi, cancellazione, pagine;
  - nessuna fonte lo quantifica per un caso come questo.
- **Costi del laboratorio:** per il livello base, da 675 $ a 4.500–6.000 $ il primo anno, secondo il laboratorio e la velocità (§2.1). Poi un rinnovo ogni anno. Il livello alto costa di più, su preventivo.
- **Livello probabile:** l'AL1, cioè il livello base, è probabile per poche centinaia di utenti e un solo ambito. Ma il livello lo decide Google: **Da verificare**.
- **API Gmail:** gratuita alle dimensioni del pilota (§2.1).
- **Altri costi:** il parere privacy e le ore interne, non stimati.

### 6.3 Obblighi che restano dopo

- **Ogni anno:** rinnovo completo del controllo e della verifica.
- **A ogni cambiamento:** un ambito nuovo, e forse anche marchio e domini nuovi, chiedono una nuova verifica. Per marchio e domini: **Da verificare** sulla pagina «Changes to approved app», non letta.
- **Dati:** cancellarli quando l'inquilino toglie il permesso; segnalare gli incidenti; accettare eventuali audit di Google.
- **Regole nuove da seguire:**
  - l'«AI Tools Addendum» dal 1/2/2027 [24]. Vale per gli agenti di IA e prevede, fra l'altro, al massimo 30 giorni di conservazione dei dati tecnici derivati e nessun dato tenuto dopo la disconnessione. Che riguardi Connetto, se usasse un'IA per leggere importi e scadenze: **Da verificare**;
  - i limiti d'uso delle API dal 1/4/2027 [23].

### 6.4 Cosa la verifica non risolve

- **Accesso a tutta la casella:** il permesso copre tutta la posta. Filtrare sul server riduce ciò che Connetto scarica, non ciò che potrebbe scaricare. Un errore o un attacco esporrebbe tutta la posta dell'inquilino.
- **GDPR:** la verifica di Google non è conformità al GDPR. Restano minimizzazione, base giuridica, valutazione d'impatto e dati di altre persone presenti nelle email. **Serve un parere professionale.**
- **Copertura:** vale solo per Gmail. Outlook richiede un'altra integrazione (§5). Libero, Virgilio e Yahoo restano fuori ([servizi-simili-bollette.md](servizi-simili-bollette.md)).
- **Bollette senza PDF:** le bollette con solo un link all'area clienti non arrivano nemmeno così.
- **Fiducia:** la schermata di Google chiede il permesso di leggere la posta. Come la vivano gli inquilini anziani è **Da verificare** con una prova.
- **Regole che cambiano:** Google le ha cambiate nel 2019, nel 2025 e nel 2026–2027.
- **Dove sarebbe utile davvero:** per chi ha Gmail e non riesce a impostare il filtro, e per il fornitore che usa una sola email per bolletta e accesso. In quel caso la bolletta arriva comunque nella casella dell'inquilino.

### 6.5 Domande per un esperto privacy (GDPR)

1. Con un permesso su tutta la casella, Connetto «tratta» solo le email che scarica o anche quelle a cui potrebbe accedere?
2. Serve una valutazione d'impatto (art. 35)?
3. Quale base giuridica, consenso o contratto? Come si gestisce la revoca, anche dal pannello di Google?
4. Chi è titolare e chi responsabile fra ƎE, Connetto e l'agenzia?
5. Il permesso salvato (il «token») va trattato come un dato da proteggere al pari delle bollette? Per quanto si conserva dopo la fine della locazione?
6. Le email dei fornitori possono contenere dati di altre persone, per esempio un cointestatario. Come si informano?
7. Come si scrive l'informativa insieme alla dichiarazione «Limited Use» di Google, in modo comprensibile per persone poco pratiche?
8. Se un servizio esterno legge importi e scadenze, anche con l'IA, è un trasferimento ammesso? In quale paese stanno i dati?

### 6.6 Domande per chi farebbe il controllo di sicurezza

1. Quale livello vi aspettate, AL1 o AL2, per un'app web con poche centinaia di utenti e il solo `gmail.readonly`?
2. Prezzo del primo controllo e dei rinnovi? Quanti giri di ritest sono compresi? Quanto tempo dall'avvio alla lettera?
3. Su una piattaforma gestita (Scalingo, PostgreSQL gestito) cosa controllate voi e cosa accettate dal fornitore, per esempio con il «CASA Accelerator»?
4. Quali prove chiedete: scansioni automatiche (con quali strumenti), questionario, prove manuali, accesso al codice?
5. Su quali punti falliscono più spesso le app piccole: custodia dei permessi, cifratura, registri, cancellazione su richiesta, librerie esterne?
6. Se durante l'anno cambiamo infrastruttura o funzioni, serve un nuovo controllo?
7. Lo stesso controllo vale anche per Microsoft, o serve altro?

### 6.7 La nota di bollette.md

La riga «D. Collegare la casella» di [bollette.md](bollette.md) **è corretta** su ciò che afferma. Va completata in tre punti (qui, non in quel file):
- anche `https://mail.google.com/`, cioè l'IMAP con OAuth, è riservato: l'IMAP non evita la verifica;
- il controllo si **rinnova ogni 12 mesi**;
- la casella Outlook non è più solo «Da verificare»: vedi §5.

«Costi e tempi» non sono più una stima vaga: il costo del controllo è oggi di centinaia o migliaia di dollari l'anno, non di decine di migliaia. Per il pilota l'ostacolo principale resta un altro: non esiste un modo di provarlo con clienti veri senza la verifica completa, e il permesso copre tutta la posta (**Inferenza**).

## Pagine non lette o lette in parte

- **Non aperte** (rete della sessione): `developers.google.com`, `support.google.com`, `appdefensealliance.dev`. Gli strumenti di lettura rispondevano «host non risolto»; dalla riga di comando, rifiuto del proxy (403). Dopo tre rifiuti non sono stati provati altri siti, come chiede l'ambiente: **tutte le fonti qui sotto sono lette negli estratti della ricerca web**, anche quelle di Microsoft e delle aziende.
- **Non trovate negli estratti:** i post di CellCog e Orbis («Tier 2 in a weekend»), il caso OpsaFlow/Dioveo, l'avviso di chiusura di Context.io. La cifra di 540 $ e un mese attribuita a Mailnotes compare in un estratto e non in un altro: esclusa.
- **Lette solo in parte:** il testo completo dell'«AI Tools Addendum», la pagina «Changes to approved app», la policy dei dati di Workspace sul divieto di «permanent copies».
- **Per leggerle per intero** servirebbe consentire questi domini nelle impostazioni di rete della sessione.

## Fonti

Tutte lette l'11 dicembre 2026, negli estratti della ricerca web.

**Google, pagine ufficiali**
- [1] Gmail API, scelta degli ambiti: https://developers.google.com/workspace/gmail/api/auth/scopes
- [2] Verifica degli ambiti riservati: https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification
- [3] Verifica degli ambiti sensibili: https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification
- [4] Verifica del marchio: https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification
- [5] Google API Services User Data Policy: https://developers.google.com/terms/api-services-user-data-policy
- [6] Google Workspace user data and developer policy: https://developers.google.com/workspace/workspace-api-user-data-developer-policy
- [7] Security Assessment: https://support.google.com/cloud/answer/13465431?hl=en
- [8] OAuth API verification FAQs: https://support.google.com/cloud/answer/9110914?hl=en-GB
- [9] Frequently Asked Questions (verifica OAuth): https://support.google.com/cloud/answer/13463817?hl=en
- [10] Annual Recertification: https://support.google.com/cloud/answer/13463816?hl=en
- [11] Verification requirements: https://support.google.com/cloud/answer/13464321?hl=en
- [12] When is verification not needed: https://support.google.com/cloud/answer/13464323?hl=en
- [13] Unverified apps: https://support.google.com/cloud/answer/7454865?hl=en
- [14] Manage App Audience: https://support.google.com/cloud/answer/15549945?hl=en
- [15] Using OAuth 2.0 to Access Google APIs (scadenza dei permessi): https://developers.google.com/identity/protocols/oauth2
- [16] Get started with the Google Auth Platform (tipo «Personal»): https://support.google.com/cloud/answer/15544987?hl=en
- [17] Configure the OAuth consent screen (app interne): https://developers.google.com/workspace/guides/configure-oauth-consent
- [18] OAuth 2.0 per IMAP, POP e SMTP: https://developers.google.com/workspace/gmail/imap/xoauth2-protocol
- [19] Ambiti dei componenti aggiuntivi di Workspace: https://developers.google.com/workspace/add-ons/concepts/workspace-scopes
- [20] Requesting Minimum Scopes: https://support.google.com/cloud/answer/13807380
- [21] Google Health API, verifica dell'app (costi e tempi CASA): https://developers.google.com/health/app-verification
- [22] Passaggio dalle app meno sicure a OAuth: https://support.google.com/a/answer/14114704?hl=en ; password per le app: https://support.google.com/mail/answer/185833?hl=en
- [23] Prezzi e livelli d'uso delle API Workspace: https://developers.google.com/workspace/guides/quota-pricing ; https://developers.google.com/workspace/guides/quota-usage-tiers ; quote Gmail: https://developers.google.com/workspace/gmail/api/reference/quota
- [24] Workspace AI Tools Addendum: https://workspace.google.com/terms/ai-tools/ ; annuncio di novembre 2026: https://workspaceupdates.googleblog.com/2026/11/mcp-servers-cli-standardized-usage-tiers-now-available.html
- [25] Workspace Updates, giugno 2019 (scadenza 8 luglio 2019): https://workspaceupdates.googleblog.com/2019/06/third-party-apps-gmail-data.html
- [26] Google, 8/10/2018, «Elevating user trust in our API ecosystem»: https://developers.googleblog.com/2018/10/elevating-user-trust-in-our-api.html ; aggiornamenti sul controllo di sicurezza: https://workspace.google.com/blog/identity-and-security/investing-security-our-api-ecosystem-updates-security-assessment
- [27] What is a verified third-party app (console degli amministratori): https://knowledge.workspace.google.com/admin/apps/what-is-a-verified-third-party-app

**App Defense Alliance**
- [28] CASA: https://appdefensealliance.dev/casa
- [29] Assurance Levels: https://appdefensealliance.dev/casa/casa-tiering
- [30] Laboratori autorizzati: https://appdefensealliance.dev/casa/casa-assessors
- [31] Processo del livello 2: https://appdefensealliance.dev/casa/tier-2/tier2-overview ; https://appdefensealliance.dev/casa/tier-2/complete-submit
- [32] Valutazione avviata dallo sviluppatore: https://appdefensealliance.dev/casa/casa-self-start
- [33] CASA Accelerator: https://appdefensealliance.dev/casa/casa-accelerator
- [34] Aggiornamenti CASA (ultimo del 29/3/2023): https://appdefensealliance.dev/casa/updates
- [35] Linux Foundation, portale dei prodotti certificati (7/5/2026): https://www.linuxfoundation.org/press/app-defense-alliance-launches-certified-products-portal

**Laboratori**
- [36] TAC Security: https://tacsecurity.com/google-casa-cloud-application-security-assessment/ ; https://casa.tacsecurity.com/site/home ; FAQ di dicembre 2024: https://tacsecurity.com/wp-content/uploads/2024/12/ESOF-AppSec-ADA-CASA-FAQs-2_compressed-1.pdf
- [37] Leviathan Security: https://www.leviathansecurity.com/programs/google-casa-cloud-application-security-assessment ; https://hub.leviathansecurity.com/ ; https://www.leviathansecurity.com/app-defense-alliance
- [38] Secusy (stato di laboratorio autorizzato da verificare): https://www.secusy.ai/blog/google-casa-assessment-cost

**Microsoft**
- [39] Microsoft Graph, elenco dei permessi: https://learn.microsoft.com/en-us/graph/permissions-reference
- [40] Microsoft Graph, panoramica dei permessi: https://learn.microsoft.com/en-us/graph/permissions-overview
- [41] Verifica dell'editore: https://learn.microsoft.com/en-us/entra/identity-platform/publisher-verification-overview
- [42] Microsoft 365 App Compliance Program: https://learn.microsoft.com/en-us/microsoft-365-app-certification/overview ; Publisher Attestation: https://learn.microsoft.com/en-us/microsoft-365-app-certification/docs/attestation
- [43] Microsoft Q&A (comunità, non ufficiale): https://learn.microsoft.com/en-us/answers/questions/453393/app-consent-screen-shows-unverified-even-after-dom

**Aziende (dichiarazioni proprie)**
- [44] Mimestream: https://mimestream.com/blog/casa-verified ; https://mimestream.com/trust/assets/Mimestream_CASA_2025.pdf ; https://mimestream.com/trust/assets/Mimestream_CASA_2026.pdf
- [45] Matter Mail, «Getting a third-party Gmail app verified by Google»: https://mattermail.app/blog/getting-a-gmail-app-verified-by-google
- [46] Filo: https://www.filomail.com/blog/filo-google-casa-tier-3-verified ; https://www.filomail.com/data-protection
- [47] Mailmeteor: https://mailmeteor.com/security ; https://mailmeteor.com/assets/downloads/security/CASA-LOA-2022.pdf ; https://mailmeteor.com/assets/downloads/security/LOA-2023.pdf ; https://mailmeteor.com/assets/downloads/security/LOA-2026.pdf
- [48] GMass: https://www.gmass.co/blog/live-updates-google-oauth-verification-security/ ; https://www.gmass.co/blog/google-oauth-verification-security-assessment/
- [49] Boomerang: https://android-help.boomerangapp.com/article/592-boomerang-product-security ; https://help.boomeranggmail.com/article/271-boomerang-product-security
- [50] Clean Email: https://clean.email/help/news/gmail-privacy-policy-compliance
- [51] Email Unsubscriber: https://email-unsubscriber-website.pages.dev/blog/casa-t2-validated
- [52] Leave Me Alone: https://leavemealone.com/blog/changes-gmail/ ; https://leavemealone.com/security/
- [53] Tailride: https://tailride.so/inbox-scanning
- [54] Gennai: https://www.gennai.io/ ; https://www.gennai.io/faq
- [55] ExpenseBot: https://www.expensebot.ai/gmail-receipt-scanner
- [56] ReceiptFlow: https://play.google.com/store/apps/details?id=com.solocraftlabs.receiptflow
- [57] Inbox Zero: https://getinboxzero.com/enterprise
- [58] Pegasus Mail: https://www.pmail.com/newsflash.htm
- [59] SaaS per Gmail e Slack, post dell'autore: https://dev.to/rem4ik4ever/my-saas-passed-casa-tier-2-assessment-and-yours-can-to-here-is-how-1b20
- [60] Nylas, app condivisa già verificata: https://developer.nylas.com/docs/provider-guides/google/shared-gcp-app/ ; ingresso di Gmail con l'inoltro: https://developer.nylas.com/docs/cookbook/agent-accounts/ingest-gmail-via-forwarding/

**Rinunce, forum e articoli di terzi (rinforzo)**
- [61] Indie Hackers, «We ditched Gmail OAuth because we couldn't afford the security audit»: https://www.indiehackers.com/post/we-ditched-gmail-oauth-because-we-couldnt-afford-the-security-audit-586baece7b
- [62] Indie Hackers, Arrows (agosto 2019): https://www.indiehackers.com/product/arrows/found-out-we-cant-use-the-gmail-api-anymore--Ln-HddtYjoHKdbn_5OJ
- [63] The Register, 11/2/2019 (articolo di terzi): https://www.theregister.com/2019/02/11/google_gmail_developer/
- [64] Forum degli sviluppatori Google, verifica ferma oltre 50 giorni (luglio 2026): https://discuss.google.dev/t/oauth-verification-stuck-under-review-50-days-privacy-policy-requirements-no-trust-safety-email-received/378730
