# Bollette: come farle arrivare nella piattaforma e come pagarle

Ricerca del 18–19 ottobre 2026, svolta dall'agente in sequenza su fonti primarie, con la data di lettura per ogni fonte. Serve alla domanda Q17 del riallineamento: si può automatizzare l'arrivo delle bollette dell'inquilino, per esempio collegando l'email?

Vincoli già decisi ([PRODUCT.md](../../PRODUCT.md) §12): la piattaforma non detiene né trasferisce denaro e per pagare porta a un [canale di pagamento](../../GLOSSARY.md) esistente; le bollette stanno nello spazio privato dell'inquilino; i dati di pagamento li conferma la persona.

Legenda: **Fonte** = ciò che dice la fonte; **Inferenza** = ciò che ne deduce l'agente; **Da verificare** = non confermato.

## In breve

- Non esiste un canale che porti in automatico **tutte** le bollette di un inquilino nella piattaforma. Esistono però strade che ne automatizzano gran parte senza dare alla piattaforma l'accesso all'intera casella email.
- La strada più promettente per il pilota è un **indirizzo email personale della piattaforma** per ogni inquilino, a cui inoltrare le bollette a mano o con un filtro automatico (**Inferenza**).
- **Collegare la casella** Gmail con accesso in lettura è possibile, ma richiede la verifica di Google per gli ambiti «restricted» e una valutazione di sicurezza se i dati passano dai server della piattaforma (**Fonte**). È pesante per un pilota e dà accesso a molto più del necessario.
- Le **fatture elettroniche** delle bollette esistono nel Sistema di Interscambio e il consumatore le vede nella sua area riservata dell'Agenzia delle Entrate. Il servizio **non è delegabile a terzi** (**Fonte**): la piattaforma non può prenderle al posto dell'inquilino.
- Il dato più affidabile da leggere in automatico è il **codice QR pagoPA**, che ha un formato pubblico (**Fonte**). Il resto (importo, scadenza, codice CBILL) richiede una lettura del documento da misurare con una prova.

## 1. Le strade per far arrivare la bolletta

| Strada | Come funziona | Cosa dicono le fonti | Valutazione |
| --- | --- | --- | --- |
| **A. Foto o PDF** | L'inquilino fotografa o carica il file | — | Sempre possibile; resta la riserva per tutte le altre strade |
| **B. Inoltro a un indirizzo personale** | Ogni inquilino ha un indirizzo della piattaforma; inoltra la bolletta a mano o imposta un filtro che lo fa da solo | In Gmail l'inoltro automatico richiede di confermare l'indirizzo di destinazione con un link inviato a quell'indirizzo; per inoltrare solo alcuni messaggi serve un filtro con l'azione «Inoltra»; la guida descrive la procedura dal computer (**Fonte**: Google). Ricevere email per un dominio e passarle a un'elaborazione automatica è un servizio offerto dai fornitori di posta per sviluppatori, per esempio Amazon SES (**Fonte**: AWS) | **Consigliata per il pilota** (**Inferenza**): la piattaforma riceve solo ciò che l'inquilino sceglie di mandare, come vuole il principio di minimizzazione del GDPR (art. 5). Il filtro va impostato una volta, meglio con un aiuto passo passo o al banco |
| **C. Indirizzo della piattaforma come recapito presso il fornitore** | L'inquilino indica l'indirizzo della piattaforma nell'area clienti del fornitore come email per la bolletta | — | Possibile, ma l'inquilino smette di ricevere la bolletta nella sua casella, salvo che la piattaforma gliela inoltri; alcuni fornitori usano la stessa email per l'accesso. **Da verificare** fornitore per fornitore |
| **D. Collegare la casella** | Accesso autorizzato (OAuth) alla casella Gmail o Outlook e lettura delle email dei fornitori | Gli ambiti Gmail per leggere i messaggi (`gmail.readonly`, `gmail.metadata`, `gmail.modify`) sono «restricted»: richiedono la verifica dell'app e, se i dati sono conservati o trasmessi da server, una valutazione di sicurezza (**Fonte**: Google). Outlook: **Da verificare** | **Sconsigliata per il pilota** (**Inferenza**): costi e tempi di verifica, e la piattaforma vedrebbe tutta la posta dell'inquilino per prenderne poche email |
| **E. Fatture elettroniche (SdI)** | Le bollette sono fatture elettroniche trasmesse al Sistema di Interscambio | L'operatore IVA deve emettere fattura elettronica anche verso i consumatori e dare loro una copia (d.lgs. 127/2015, art. 1). Il consumatore le consulta nell'area riservata dell'Agenzia delle Entrate con SPID, CIE o CNS, fino al 31 dicembre del secondo anno successivo alla ricezione; il servizio **non è delegabile** a un intermediario né a un soggetto terzo (**Fonte**: Agenzia delle Entrate). La registrazione di un indirizzo telematico di ricezione è indicata per condomìni ed enti non commerciali; per i consumatori persone fisiche **Da verificare** | **Non praticabile come automatismo** (**Inferenza**). L'inquilino può comunque scaricare da sé il file XML e caricarlo: contiene dati strutturati di pagamento (sezione 2) |

## 2. Leggere i dati della bolletta

| Dato | Cosa dicono le fonti | Affidabilità attesa |
| --- | --- | --- |
| **Codice QR pagoPA** | Stringa pubblica: `PAGOPA\|002\|<codice avviso, 18 caratteri>\|<codice fiscale ente, 11>\|<importo in centesimi>` (**Fonte**: pagoPA) | Alta: si decodifica, non si interpreta (**Inferenza**). Vale solo per gli avvisi pagoPA, cioè enti pubblici e chi aderisce |
| **Codice CBILL** | CBILL serve a pagare bollettini e avvisi pagoPA online (**Fonte**: Consorzio CBI). Secondo una banca servono il codice dell'azienda (5 cifre) e l'identificativo della bolletta (fino a 36 caratteri), a volte anche l'importo (**Fonte secondaria**: Intesa Sanpaolo) | Da misurare: è testo stampato, non un codice a lettura certa |
| **Importo e scadenza (luce e gas)** | Dal 1° luglio 2025 la bolletta di luce e gas ha una prima pagina con la stessa struttura per tutti i venditori, con l'importo da pagare e le informazioni essenziali su cliente, contratto, fatturazione e pagamenti; i venditori avevano 12 mesi per adeguarsi (**Fonte**: ARERA, delibera 315/2024/R/COM) | Buona per luce e gas grazie alla struttura comune (**Inferenza**); acqua, internet e assicurazioni non sono coperte da questa regola |
| **Dati nel file XML della fattura** | Lo schema FatturaPA prevede per ogni pagamento modalità, scadenza, importo, IBAN e codice di pagamento; fra le modalità ci sono bonifico (MP05), addebito diretto SEPA (MP19) e pagoPA (MP23) (**Fonte**: schema FatturaPA 1.2.2) | Alta, ma solo se l'inquilino scarica e carica il file da sé; i campi di pagamento sono in parte facoltativi |
| **Lettura automatica del documento** | Esistono servizi a consumo per estrarre dati da fatture e ricevute; per esempio Amazon Textract AnalyzeExpense costa 0,01 $ a pagina nel primo scaglione, nella regione US West (**Fonte**: AWS). Esempio di ordine di grandezza, non una scelta di fornitore | Da misurare con una prova; regione dei dati e trattamento GDPR da valutare in architettura |

## 3. Pagare senza che la piattaforma tocchi il denaro

- **Codice pronto e canale giusto**: la piattaforma mostra importo, scadenza e codice (QR pagoPA, CBILL, IBAN), e l'inquilino paga nella sua banca o in un altro canale. Eventuali commissioni del canale vanno mostrate prima della conferma (§7.6); per il CBILL dipendono dalla banca (**Da verificare**).
- **Domiciliazione (addebito diretto SEPA)**: è il pagamento più automatico che esista già (**Inferenza**). Un addebito eseguito però non è definitivo: in certi casi se ne può chiedere il rimborso entro 8 settimane, e un addebito non autorizzato si contesta entro 13 mesi; si può anche revocare fino al giorno prima del prelievo (**Fonte**: Banca d'Italia). Per la piattaforma una bolletta domiciliata è quindi un pagamento disposto, non un incasso verificato (§7.4).
- **Contanti in un punto convenzionato** (desiderio di PRODUCT.md §5.3): non coperto da questa ricerca; resta nell'area F di [STUDIO.md](../STUDIO.md).

## 4. Proposta per il pilota (inferenza dell'agente)

1. Ogni inquilino riceve un **indirizzo personale per le bollette**. All'attivazione si imposta l'inoltro automatico dei soli fornitori scelti (strada B), con un aiuto passo passo o al banco. L'inoltro a mano e la foto (strada A) restano sempre disponibili.
2. All'arrivo la piattaforma archivia la bolletta, **legge il QR pagoPA quando c'è** e propone importo e scadenza. L'inquilino conferma con un tocco e la bolletta entra nel suo scadenzario con il canale per pagarla.
3. Le bollette **domiciliate** si segnano una volta: la piattaforma le archivia e ricorda la data dell'addebito, senza chiedere di pagarle.
4. Restano fuori dal pilota il collegamento della casella (D) e le fatture elettroniche (E).

**Prova usa e getta prima di promettere l'automatismo**, su bollette inventate o reali solo con l'autorizzazione dell'utente e il consenso di chi le fornisce:
- quante email dei fornitori allegano il PDF e quante mandano solo un link all'area clienti;
- quante bollette hanno il QR pagoPA;
- quanto spesso la lettura automatica di importo e scadenza è corretta.

## 5. Domande aperte

- Fornitori dell'area di ƎE: quali allegano la bolletta all'email e quali no (**Da verificare** con la prova).
- Indirizzo telematico SdI per consumatori persone fisiche: confermare o escludere sulle fonti ufficiali.
- Collegamento della casella: requisiti, costi e tempi di Google (e un primo sguardo a Microsoft) in [accesso-gmail.md](accesso-gmail.md), 11/12/2026, letti negli estratti della ricerca web.
- Trattamento dei dati: chi è titolare delle bollette nello spazio dell'inquilino, per quanto si conservano, cosa succede quando finisce la locazione (STUDIO, aree E e I). **Serve un parere professionale** prima di un uso reale.

## Fonti

Lette il 18 e 19 ottobre 2026.
- Agenzia delle Entrate, FAQ «Fatture elettroniche verso i consumatori finali…»: https://www.agenziaentrate.gov.it/portale/schede/comunicazioni/fatture-e-corrispettivi/faq-fe/risposte-alle-domande-piu-frequenti-categoria/fatture-elettroniche-verso-consumatori-finali-non-piva
- Agenzia delle Entrate, FAQ «Consultazione fatture»: https://www.agenziaentrate.gov.it/portale/schede/comunicazioni/fatture-e-corrispettivi/faq-fe/risposte-alle-domande-piu-frequenti-categoria/consultazione-fatture
- FatturaPA, schema XML versione 1.2.2: https://www.fatturapa.gov.it/export/documenti/fatturapa/v1.2.2/Schema_del_file_xml_FatturaPA_v1.2.2.xsd
- Google, ambiti delle API Gmail: https://developers.google.com/workspace/gmail/api/auth/scopes
- Google, guida all'inoltro automatico in Gmail: https://support.google.com/mail/answer/10957?hl=it
- Amazon SES, ricezione delle email: https://docs.aws.amazon.com/ses/latest/dg/receiving-email.html
- pagoPA, specifiche del codice QR dell'avviso: https://docs.pagopa.it/avviso-pagamento/allegato-2/specifiche-tecniche/dati-per-il-pagamento/codice-qr
- Consorzio CBI, servizio CBILL: https://www.cbi-org.eu/Servizi/CBILL
- Intesa Sanpaolo, «Che cos'è il servizio CBILL?» (fonte secondaria): https://www.intesasanpaolo.com/content/internetbanking/it/faq/common/faqHome/cbill.privati.html
- ARERA, comunicato del 26/07/2024 sulla nuova bolletta (delibera 315/2024/R/COM): https://www.arera.it/comunicati-stampa/dettaglio/energia-tra-un-anno-la-nuova-bolletta-piu-semplice-e-chiara
- Banca d'Italia, Economia per tutti, «Addebito diretto»: https://economiapertutti.bancaditalia.it/aree-tematiche/pagamenti/addebito-diretto/index.html
- Amazon Textract, prezzi: https://aws.amazon.com/textract/pricing/
- Regolamento (UE) 2016/679 (GDPR): https://eur-lex.europa.eu/eli/reg/2016/679/oj

## Aggiunta del 29 novembre 2026: pagare la bolletta in un punto fisico con il telefono

Risponde al ticket [Ricerca: pagare una bolletta al tabaccaio con il telefono](../../.scratch/proposte-collaboratore-28-novembre/issues/02-ricerca-tabaccaio.md). Svolta da un sub-agente su fonti primarie (PagoPA, Poste Italiane, LIS Pay, ARERA, GS1, Denso Wave), con la stessa legenda. Non decide nulla.

### In breve
- **Il dubbio della conversazione ha una risposta.** Al tabaccaio non si pagano solo gli avvisi pagoPA: le reti di prossimità incassano anche i **bollettini postali** e le **bollette dirette** dei fornitori convenzionati con la rete. Nei Punto Poste, per esempio, 28 fornitori fra cui Enel Energia, A2A Energia, Hera, Edison, Fastweb e TIM, leggendo il codice stampato sulla bolletta (**Fonte**: LIS Pay). Una bolletta senza QR pagoPA si paga in un punto solo se il fornitore è convenzionato con quella rete (**Fonte**).
- **Tre famiglie di codici**: QR pagoPA (con l'eventuale Data Matrix del Bollettino Postale PA); codice a barre e Data Matrix del bollettino postale premarcato; codice a barre della bolletta del fornitore, che la rete chiama «codice Indicod», cioè lo standard GS1 (**Fonte** per i formati; **Inferenza** per il legame con GS1-128).
- **Dallo schermo**: nessuna fonte ufficiale letta dice in modo esplicito che al banco si può mostrare il codice sul telefono. Però le condizioni di LIS Pay accettano un documento «cartaceo, informatico o telematico» se il contratto con il fornitore lo prevede. Il bollettino postale per legge è un modulo «cartaceo o elettronico», e allo sportello postale si può pagare un bollettino precompilato o PA anche senza il modulo (**Fonte**). La lettura dallo schermo resta **Da verificare** rete per rete.
- **Commissioni**: le fissa chi incassa, per esempio 2,70 € nei Punto Poste (ottobre 2026) e 2,30 € allo sportello postale (agosto 2026). Il simulatore di pagoPA mostra solo i costi dell'app IO e del sito, non quelli dei punti fisici (**Fonte**).
- **Prova**: lo scontrino del punto estingue il debito quando viene emesso; il pagamento non si annulla; se lo scontrino si perde si rischia di dover pagare di nuovo (**Fonte**: LIS Pay). Per pagoPA l'ente riceve la ricevuta telematica solo se il pagamento è avvenuto (**Fonte**: PagoPA).
- **Lettura**: nero su bianco, zona libera intorno (4 moduli per il QR, 1 modulo per il Data Matrix), dimensioni almeno pari alla stampa (25×25 mm per QR pagoPA e Data Matrix PA) (**Fonte**). Luminosità e riflessi dello schermo non sono trattati dalle fonti ufficiali: **Da verificare** con una prova.

### 1. Quali codici e quali bollette

| Codice | Dove si trova | Formato (**Fonte**) | Chi lo legge (**Fonte**) |
| --- | --- | --- | --- |
| **QR pagoPA** | Avvisi pagoPA di enti pubblici e dei gestori di pubblici servizi che aderiscono | QR versione 4, 33×33 moduli, correzione M; stringa `PAGOPA\|002\|…` (vedi §2); stampato 25×25 mm, vettoriale, monocromatico, su fondo bianco o trasparente | Banche e ATM, uffici postali, esercenti convenzionati: bar, edicole, farmacie, ricevitorie, supermercati, tabaccherie. Il PSP avvia il pagamento dal QR o inserendo i dati a mano |
| **Data Matrix del Bollettino Postale PA** | Avviso pagoPA di un ente con conto corrente postale | Data Matrix ECC 200, quadrato 52×52 celle, 25 mm di lato esclusa la zona di rispetto, ad almeno 3 mm dagli altri elementi | Canali di Poste abilitati; nelle specifiche pagoPA la verifica dal Data Matrix «è utilizzabile esclusivamente dal PSP Poste Italiane» |
| **Bollettino premarcato TD 896** | Bollettini dei «fatturatori», con importo noto (spesso utenze); il TD 674 è premarcato senza importo | Code 128 tipo C di circa 93×12 mm, margine bianco di 5 mm prima e dopo; Data Matrix ECC 200 rettangolare 16×48 celle, circa 15×45 mm, con gli stessi dati | Uffici postali, app e siti di Poste, ATM; Punto Poste per i bollettini postali |
| **Codice della bolletta del fornitore** | Bollette dei fornitori convenzionati con una rete («bollettini diretti») | La rete chiede il «codice indicod presente sul foglio intero». Indicod-Ecr è il vecchio nome di GS1 Italy; GS1 prevede identificatori per i bollettini: 415 (chi fattura), 8020 (riferimento), 3902 (importo), 12 (scadenza) | Solo i punti della rete con cui il fornitore ha un accordo |
| **CBILL** | Avvisi pagoPA e bollette di aziende aderenti (vedi §2) | Codice testuale, non un codice a barre | Canali bancari; nei punti fisici **Da verificare** |

- **Bollette senza codice da mostrare** (**Inferenza**): quelle domiciliate (non c'è niente da pagare al banco), quelle che indicano solo un IBAN per il bonifico e quelle di fornitori non convenzionati con la rete del punto scelto.
- La bolletta di luce e gas elenca le modalità di pagamento previste dal contratto; una modalità gratuita è obbligatoria solo nelle offerte PLACET (**Fonte**: ARERA, glossario in vigore dal 1° luglio 2025).
- Che le bollette dei fornitori usino proprio gli identificatori GS1 415 e 8020 è **Da verificare** su bollette inventate o con un fornitore.

### 2. Chi accetta, dal telefono o su carta, commissioni e ricevuta

| Canale | Cosa si presenta (**Fonte**) | Dallo schermo? | Commissione (**Fonte**) | Prova (**Fonte**) |
| --- | --- | --- | --- | --- |
| **Esercente pagoPA** (tabaccheria, ricevitoria, supermercato…) | L'avviso; il PSP legge il QR o inserisce i dati a mano | Non detto nelle pagine lette | La fissa il PSP; non compare nel simulatore di pagoPA | Scontrino del PSP; ricevuta telematica all'ente |
| **Punto Poste** (servizi di LIS Pay) | Un «documento giustificativo» con beneficiario, importo e codice alfanumerico o a barre, «di natura cartacea, informatica o telematica» secondo il contratto con il beneficiario | Ammesso in linea di principio dal contratto; che lo legga il terminale del singolo punto è **Da verificare** | 2,70 € per bollette, bollettini postali e pagoPA; 3,00 € per i MAV; contanti fino a 999,99 € (foglio n. 6, ottobre 2026) | Scontrino con valore di quietanza; sullo scontrino un QR per la ricevuta digitale |
| **Ufficio postale** | Il QR pagoPA o il bollettino; oppure il «bollettino paperless», cioè il pagamento di un bollettino precompilato o PA senza il modulo, con i dati forniti dal beneficiario | Il paperless non richiede il foglio; mostrare il codice sullo schermo non è descritto | 2,30 € allo sportello (1,00 € dai 70 anni); 1,50 € da app e sito (foglio di agosto 2026) | Ricevuta con il timbro, con valore liberatorio |
| **Mooney** | Un risultato di ricerca indica che il sito genera un QR da mostrare all'esercente per i bollettini 896 e 674 | **Da verificare**: le pagine di Mooney rispondono «403» | **Da verificare** | **Da verificare** |

- Il QR «di Poste Italiane» nelle condizioni di LIS Pay è stampato ed esposto **dall'esercente**, perché il cliente paghi con l'app di Poste: è il caso opposto a quello della conversazione (**Fonte**).
- Nel distributore automatico Punto Poste Da Te il lettore legge codici «stampati su carta o visualizzati sul display di uno smartphone», ma per il bollettino la procedura parla di «data matrix stampato» (**Fonte**: scheda di gennaio 2023, forse superata).
- Con pagoPA il PSP verifica l'avviso presso l'ente prima di incassare, e l'app IO aggiorna l'importo se l'ente lo ha cambiato (**Fonte**). L'importo salvato nella piattaforma può quindi non essere quello finale (**Inferenza**).

### 3. Cosa serve sullo schermo perché la lettura riesca

| Requisito | QR pagoPA | Data Matrix | Code 128 (TD 896) |
| --- | --- | --- | --- |
| Zona libera intorno | 4 moduli per lato (**Fonte**: Denso Wave, GS1) | 1 modulo per lato (**Fonte**: GS1); almeno 3 mm dagli altri elementi (**Fonte**: Poste) | 5 mm prima e dopo (**Fonte**: Poste) |
| Dimensione di riferimento | 25×25 mm, quindi circa 0,76 mm per modulo (**Inferenza**: 25 mm diviso 33 moduli) | 25 mm per 52 celle, circa 0,48 mm per cella (**Fonte**: Poste, Bollettino PA) | Circa 93×12 mm (**Fonte**: Poste) |
| Colori | Monocromatico su fondo bianco o trasparente (**Fonte**: PagoPA) | Monocromatico su sfondo bianco (**Fonte**: PagoPA) | Contrasto di stampa 0,9 ± 0,07 misurato con luce rossa a 660 nm (**Fonte**: Poste) |

- Nero e bianco danno lo stesso contrasto con qualsiasi luce; il rosso va evitato perché i lettori da banco usano luce rossa (630–680 nm) e non lo vedono; i telefoni usano luce bianca e tollerano meglio il basso contrasto (**Fonte**: GS1, 2025).
- La norma del QR prevede anche simboli chiari su fondo scuro (**Fonte**: anteprima ISO/IEC 18004). La specifica pagoPA chiede però il fondo bianco, e non si sa quanti lettori leggano i codici invertiti: niente modalità scura sul codice (**Inferenza**).
- I codici bidimensionali richiedono lettori a immagine; i lettori laser leggono solo i codici lineari (**Fonte**: GS1, tabella sui lettori da banco). Che i laser non leggano da uno schermo è **Da verificare**.
- Le superfici lucide creano riflessi che coprono il codice (**Fonte**: GS1, per gli imballaggi). Che il vetro del telefono si comporti allo stesso modo, e quanto conti la luminosità, è **Da verificare**.
- Il Code 128 largo 93 mm supera la larghezza di molti telefoni tenuti in verticale: serve l'orizzontale o un rimpicciolimento, da misurare (**Inferenza**).

### 4. Cosa ne segue per la piattaforma (inferenze dell'agente)
- **Commissioni prima** (§7.6): la piattaforma non conosce la commissione del singolo punto. Può dire con chiarezza che il punto applica una commissione decisa da lui, dare un ordine di grandezza con fonte e data, e ricordare l'eventuale modalità gratuita indicata sulla bolletta. Non deve mai scrivere «gratis».
- **Mostrato non è pagato** (§7.4): aprire la pagina con il codice non cambia lo stato della bolletta. «Ho pagato» resta un pagamento dichiarato; la foto dello scontrino è una prova caricata. Conviene invitare a fotografarlo subito, perché perderlo può costare un secondo pagamento.
- **Nessun doppio pagamento** (§7.5): per pagoPA le specifiche dichiarano di gestire, dove possibile, i pagamenti concorrenti (**Fonte**: SANP); per bollettini e bollette dirette non risulta un controllo simile. La pagina può avvisare «Se l'hai già pagata, non pagarla di nuovo» quando la bolletta risulta già dichiarata pagata.
- **Pagina con il codice grande**: il codice nel suo formato originale, nero su bianco, con la zona libera, almeno alle misure della stampa, sotto il codice i numeri in chiaro per l'inserimento a mano, poi importo, scadenza e beneficiario. Rigenerare un codice è sicuro solo con un formato pubblico e verificato (QR pagoPA, bollettino 896); altrimenti si mostra il ritaglio del codice originale.
- **Dove portarla**: dire, quando si sa, quale rete accetta quella bolletta (per esempio i fornitori dell'elenco Punto Poste), senza promettere che ogni tabaccheria la accetti.

### Domande aperte e cose da verificare
- I terminali delle reti (Punto Poste, Mooney, altri esercenti pagoPA) leggono un codice dallo schermo? Va chiesto alle reti o provato; le fonti lette non lo dicono.
- Pagine non lette: assistenza di pagoPA (risposta «403»), Mooney (risposta «403»), testo completo di ISO/IEC 18004 (a pagamento; letta solo l'anteprima), foglio LIS Pay della modalità self-service (scaricamento fallito).
- Quali fornitori dell'area di ƎE sono convenzionati con quali reti, e se le loro bollette usano GS1-128.
- **Prova usa e getta sul telefono, solo con codici inventati** (fatta in parte il 5/12/2026: vedi l'aggiunta del 5 dicembre 2026) e lettori di prova, mai in un punto vero: QR pagoPA con codice avviso e importo inventati, Data Matrix e Code 128 con dati finti. Misurare su 2–3 telefoni: lato minimo leggibile, effetto della luminosità e della modalità scura, Code 128 in verticale e in orizzontale, riflessi sotto una luce dall'alto, tempo per arrivare al codice dalla home.
- **Parere professionale**: serve prima di mostrare un codice ricostruito dalla piattaforma invece dell'originale (chi risponde se il pagamento va al beneficiario sbagliato) e per un eventuale accordo con una rete.

### Fonti dell'aggiunta
Lette il 29 novembre 2026.
- PagoPA, «Dove pagare»: https://www.pagopa.gov.it/it/cittadini/dove-pagare/
- PagoPA, «Trasparenza costi»: https://www.pagopa.gov.it/it/cittadini/trasparenza-costi/
- PagoPA, avviso di pagamento 3.5.0, «Rata unica», «Bollettino Postale PA», «Dove pagare», «Colori»: https://docs.pagopa.it/avviso-pagamento/allegato-2/specifiche-tecniche/dati-per-il-pagamento/rata-unica ; https://docs.pagopa.it/avviso-pagamento/allegato-2/specifiche-tecniche/dati-per-il-pagamento/bollettino-postale-pa ; https://docs.pagopa.it/avviso-pagamento/allegato-2/specifiche-tecniche/dove-pagare ; https://docs.pagopa.it/avviso-pagamento/allegato-2/elementi-di-design/colori
- PagoPA, specifiche del codice QR: https://docs.pagopa.it/avviso-pagamento/allegato-2/specifiche-tecniche/dati-per-il-pagamento/codice-qr
- PagoPA, SANP 3.12.1, «Pagamento di un avviso presso PSP»: https://developer.pagopa.it/pago-pa/guides/sanp/casi-duso/pagamento-di-un-avviso-presso-psp
- PagoPA, «Domande e risposte sui Pagamenti in IO»: https://developer.pagopa.it/it/app-io/guides/supporto-agli-enti/pagamenti/domande-e-risposte-sui-pagamenti-in-io
- Poste Italiane, «Autorizzazione alla stampa in proprio», edizione 2018: https://business.poste.it/business/files/1476473314849/manuale-stampa-in-proprio.pdf
- Poste Italiane, foglio informativo «Bollettino di conto corrente postale», n. 52 dal 10/08/2026: https://www.poste.it/resources/bancoposta/pdf/trasparenza/FI_BCCP.pdf
- Poste Italiane, bollettini pagabili per canale (maggio 2026): https://www.media.poste.it/ac31a030-4431-4847-8405-2e5403651387/web/bollettini-pagabili
- Poste Italiane, FAQ Pagamenti: https://www.poste.it/assistenza/faq-pagamenti/
- Poste Italiane, rete Punto Poste: https://www.poste.it/puntolis
- Poste Italiane, scheda informativa Punto Poste Da Te (gennaio 2023): https://www.media.poste.it/13a2993b-7c29-44b7-a879-ca96ab3cbb14/web/punto-poste-da-te-scheda-informativa
- LIS Pay, foglio informativo dei servizi di pagamento presso i Punto Poste, n. 6, ottobre 2026: https://www.puntolis.it/content/dam/puntolis/documents/lis-paga/Foglio-Informativo-Servizi-di-Pagamento.pdf
- LIS Pay, pagine «Bollettini», «Bollettini diretti», «pagoPA»: https://www.puntolis.it/it/pagamenti/bollette.html ; https://www.puntolis.it/content/puntolis/it/pagamenti/bollettinidiretti ; https://www.puntolis.it/it/pagamenti/pagopa.html
- ARERA, glossario della bolletta dell'energia elettrica in vigore dal 1° luglio 2025 (delibera 204/2025/R/com, Allegato A): https://www.arera.it/fileadmin/allegati/docs/25/204-2025-R-com-ALLEGATO_A.pdf
- GS1, «2D Barcode Colour & Quality Guide», 1.0, febbraio 2025: https://ref.gs1.org/docs/2025/GS1-2D-colour-guide-i10-f-25-02-10
- GS1, «2D Barcodes at Retail Point-of-Sale Implementation Guideline», 1.0, maggio 2024: https://ref.gs1.org/guidelines/2d-in-retail/1.0.0/GS1-2DRetailPOS-Guideline-i1.0-r-2024-05-28
- GS1, Application Identifiers (415, 8020, 3902, 12): https://ref.gs1.org/ai/
- GS1 Italy, domande frequenti (Indicod-Ecr): https://gs1it.org/assistenza/faq/domande-frequenti-assistenza/
- Denso Wave, «QR Code: margine (quiet zone)»: https://www.qrcode.com/en/howto/code.html
- ISO/IEC 18004:2024, anteprima del testo (iTeh): https://cdn.standards.iteh.ai/samples/83389/27afac12fd40426a9b6e7aa191676ce7/ISO-IEC-PRF-18004.pdf

## Aggiunta del 5 dicembre 2026: prova del codice sullo schermo

Risponde al ticket [Prova: il codice per il tabaccaio sullo schermo](../../.scratch/percorso-3-bollette/issues/07-prova-codice-tabaccaio.md). Prova usa e getta fatta dall'utente, **solo con codici inventati**, senza punti vendita, pagamenti o servizi reali. La pagina della prova è privata e fuori dal repository: https://claude.ai/artifact/5pBnoxKTFqUkJcG2VrjDW6. Stessa legenda; **Prova** indica un risultato misurato in questa prova.

### Come è stata fatta
- **Codici inventati in formato pubblico.** QR pagoPA con la stringa `PAGOPA|002|codice avviso|codice fiscale ente|importo in centesimi`, versione 4, 33×33 moduli, correzione M (**Fonte**: specifica del codice QR di pagoPA, riletta il 3/12/2026); avviso, ente e importo inventati. Data Matrix quadrato di 52×52 celle come sul Bollettino Postale PA, con un testo inventato, perché il contenuto vero è nel manuale di Poste (non letto). Code 128 di 50 cifre inventate, della grandezza del bollettino 896; l'ordine dei campi è **Da verificare**. GS1-128 con gli identificatori 415, 8020, 3902 e 12 e valori inventati.
- **Controllo dell'agente prima della prova:** tutti e quattro i codici, ridisegnati nel browser (Chromium) e letti da un lettore software (zxing-cpp), danno il testo atteso, anche come ritaglio a 200 e a 100 dpi. Su un piano scuro **senza zona bianca** quel lettore non ne legge nessuno. È un indizio, non una prova con il telefono.
- **La prova dell'utente** (3–5/12/2026): codice mostrato sullo schermo di un portatile (GIGABYTE Aero 15 OLED, luminosità al 22%), con la pagina misurata in millimetri veri grazie a una tessera appoggiata sullo schermo; letto con la Fotocamera di un iPhone 15 Pro. Il codice stava al centro di un piano scuro, come una pagina dell'app senza margine bianco. L'utente aveva scelto la prova «telefono e computer»: il codice mostrato sul vetro del telefono, con i suoi riflessi, non è stato provato.

### Esito
| Codice | Più piccolo letto | Senza zona bianca | Ritaglio sfocato | Tempo |
| --- | --- | --- | --- | --- |
| QR pagoPA | 12 mm, la misura pronta più piccola: il limite vero può essere più in basso (**Prova**) | Si legge; a 12 mm qualche difficoltà, con la zona bianca nessuna (**Prova**) | Si legge a 200 e a 100 dpi (**Prova**) | Meno di 2 secondi (**Prova**) |
| Data Matrix del bollettino | Non provato: la Fotocamera dell'iPhone legge solo il QR | — | — | — |
| Code 128 del bollettino 896 | Non provato, come sopra | — | — | — |
| GS1-128 della bolletta | Non provato, come sopra | — | — | — |

- **Il QR pagoPA alla misura di stampa (25 mm) ha margine ampio** su uno schermo, anche con luminosità bassa e ritagliato da un'immagine a bassa risoluzione (**Prova**, un solo schermo e un solo telefono).
- **La zona bianca serve** quando il codice è circondato da un fondo scuro: senza, il lettore software non legge e la Fotocamera fatica alle misure piccole (**Prova** e controllo dell'agente).
- **Gli altri tre codici restano Da verificare.** Scelta dell'utente del 5/12/2026: non provarli con un'app sul telefono, perché un'app non dice niente sul lettore del banco. Molti lettori da banco usano luce rossa o laser, e che leggano un codice a barre da uno schermo è già **Da verificare** (vedi §3 dell'aggiunta del 29/11/2026).
- **La lettura al banco di una rete vera resta Da verificare** per tutti e quattro i codici, QR compreso: va chiesta alle reti o provata con un loro terminale, con l'autorizzazione dell'utente.

### Cosa ne segue per il design (inferenze dell'agente, con la scelta dell'utente del 5/12/2026)
- Il codice si mostra **almeno alla misura di stampa** (25 mm per QR e Data Matrix), **nero su bianco e sempre con la sua zona bianca**, anche se la pagina intorno è scura.
- I **codici a barre lunghi** si mostrano almeno alla larghezza di stampa (circa 93 mm per il bollettino 896), con il telefono **girato in orizzontale**: scelta prudente finché nessuno prova al banco.
- Il ritaglio del codice originale da un PDF, anche a bassa risoluzione, basta per il QR (**Prova**). Per gli altri codici serve la prova al banco.


## Aggiunta del 5 dicembre 2026: quando arriva la bolletta di chiusura

Serve al periodo dello spazio delle bollette dopo la fine della locazione (ticket [Specifica: lo spazio protetto e la fine dei rapporti](../../.scratch/percorso-3-bollette/issues/06-specifica-spazio-protetto.md)). Letto il 5/12/2026, **solo negli estratti di una ricerca web** su arera.it: i PDF ufficiali aperti dall'agente rispondevano «File non disponibile».
- La fattura di chiusura di luce e gas va emessa in modo che arrivi **entro 6 settimane dalla cessazione della fornitura** (al più tardi 8 giorni prima della scadenza, 2 giorni prima se recapitata per via elettronica) [1][2][3]. **Da verificare** sul testo vigente.
- Se arriva in ritardo, il venditore riconosce un indennizzo automatico nella fattura stessa, da 4 € (da 1 a 10 giorni di ritardo) a 22 € (90 giorni e oltre) [1][2]: i ritardi esistono (**Inferenza**). **Da verificare** sul testo vigente.
- **Non letto:** se la regola vale anche per l'acqua (ha una regolazione a parte).

Fonti: [1] ARERA, delibera 100/2016/R/com, https://arera.it/allegati/docs/16/100-16.pdf; [2] ARERA, scheda tecnica 100/16, https://arera.it/allegati/schede/100-16st.pdf; [3] ARERA, Testo integrato fatturazione (TIF), delibera 463/2016/R/com, https://arera.it/allegati/docs/16/463-16tif.pdf.
