# Messaggio per la prossima sessione

Da incollare in Claude Code o Codex aperto su questo repository. La skill Wayfinder parte solo su richiesta: il messaggio comincia con `/wayfinder`.

Il **design del percorso 1** ([docs/METODO.md](docs/METODO.md), passo 6) ha una mappa: [Design del percorso 1](.scratch/design-percorso-1/map.md). Approvati il 23/10/2026:
- direzione **«Terracotta»** con il chiaro in vetrina;
- spazio dell'operatore;
- schermate del proprietario e dell'inquilino (le ricevute dell'inquilino a mesi a pillola, confermate il 3/11/2026);
- **accesso, tessera digitale e situazioni comuni**: accesso con un codice, pagina d'accesso con la tessera di rame, benvenuto animato, scheda «Tessera», disdetta da soli.

Il 24/10/2026 è approvata anche la **rifinitura estetica delle schermate interne dei clienti**, la «via di mezzo» ([DESIGN.md](DESIGN.md), «Rifinitura delle schermate interne (percorso 1)»). Il 25/10/2026 sono decisi i **testi dell'interfaccia** ([DESIGN.md](DESIGN.md), «Testi dell'interfaccia (percorso 1)»: «in agenzia», «tu» anche nei titoli, frasi senza genere, «entro» per il canone, «Spese», titolo «Mese: il fatto») e la **tessera fisica del pilota** ([PRODUCT.md](PRODUCT.md) §12: lamina arancione, chip DESFire EV3 spento, solo un codice suo, consegna in agenzia).

Voce al «tu» anche per i clienti. Nome di lavoro **Connetto**, simbolo **C–Legame** ([assets/marchio/](assets/marchio/README.md)); il parere sul marchio è chiesto subito e il suo esito va nel ticket «Parere di un consulente in marchi sul nome Connetto».

Il 26/10/2026 sono decisi i **dati limite e l'accessibilità** ([DESIGN.md](DESIGN.md), «Dati limite e accessibilità (percorso 1)»): più mesi aperti con elenco e totale, targhetta satinata sulla tessera, icone nei mesi a pillola, contorno dei campi a 3:1, testo che segue il telefono e altre cinque correzioni. Pagina di prova: https://claude.ai/artifact/RtwaFRWDmVNnrr5XQnJTh9.

Il 26/10/2026 sono decisi anche le **interazioni e gli stati** ([DESIGN.md](DESIGN.md), «Interazioni e stati (percorso 1)»): conferma al suo posto, «Annulla» per 8 secondi sul «Ricevuto», pulsanti spenti con il perché, movimento ridotto fatto solo di dissolvenze, «Di nuovo in linea» per 4 secondi e otto dettagli su attesa, errori e annunci. Pagina di prova: https://claude.ai/artifact/MvrdhkTegSQ5eUUGC4XzeY.

Il 26/10/2026, dopo la [ricerca sulle licenze](docs/ricerca/licenze-grafiche.md), sono fissati anche **carattere, icone, logo di ƎE e immagini** ([DESIGN.md](DESIGN.md), «Componenti e token»):
- Manrope arriva dal nostro sito, non da Google;
- icone Lucide a tratto 1,6;
- «ƎE» diventa un disegno ovunque nelle schermate, e lo ridisegniamo noi perché l'agenzia non ha più il file;
- le immagini fatte con ChatGPT restano nei prototipi fino al parere, chiesto insieme a quello sul nome.

Il 26/10/2026 è deciso anche il **disegno del logo di ƎE** ([DESIGN.md](DESIGN.md), «Identità»; [assets/marchio/](assets/marchio/README.md)). È la «E» di Manrope ripetuta e specchiata. Nelle frasi si usano due «E» del testo, la prima girata; da solo c'è il disegno fisso `ee.svg` al peso 700, inciso sulla tessera. Lo screen reader dice «Enrico Erca». Approvato dall'utente insieme al collaboratore di ƎE. Pagina di prova: https://claude.ai/artifact/GRs9QZVLmBR7q6yx5VS2xQ.

Il 26/10/2026 sono decise anche le **ricevute stampate** del canone e della consegna ([DESIGN.md](DESIGN.md), «Ricevute stampate (percorso 1)»): una lettera su un foglio A4, uguale nel PDF; ƎE in testa e Connetto piccolo in fondo; un'annullata con fascia ambra e timbro; il PDF fatto dai dati, che si legge con lo screen reader. Il testo legale aspetta il parere; le domande per i pareri legale e fiscale sono nella stessa sezione. Pagina di prova: https://claude.ai/artifact/EoCKVfNQG4mXr1bXNJzn1g.

Il 26/10/2026 sono decise anche le **foto e l'illustrazione della casa** ([DESIGN.md](DESIGN.md), «Foto e illustrazione della casa (percorso 1)»): in cima una copertina scelta e le altre foto nel visore; operatore e proprietari aggiungono e tolgono qualsiasi foto (togliere cancella, con «Annulla»); l'ex inquilino vede solo il disegno; anteprima con inquadratura e promemoria su persone e targhe; nelle email sempre il disegno; il disegno ha tre tipi di casa scelti dall'operatore. Pagina di prova: https://claude.ai/artifact/7VdfMJoY6897vcnoyw17qP.

Il 26/10/2026 sono decisi anche il **pacchetto per il controllo B** e **componenti e token** ([DESIGN.md](DESIGN.md), «Pacchetto per il controllo B (percorso 1)» e «Componenti e token»):
- il pacchetto è una pagina nuova, «Connetto, percorso 1». Contiene tutte le schermate decise, ridisegnate con le regole di oggi;
- ci si muove seguendo il mese di una casa in circa 14 tappe, con un indice per ruolo;
- lo spazio dell'operatore resta com'è approvato;
- la scala è corta: 6 grandezze del testo e 4 angoli; i valori mancanti sono presi dalle prove;
- prima del controllo B serve solo il collaboratore di ƎE; email e SMS vengono dopo il parere sul nome, prima del pilota.

La pagina si costruisce in due parti, circa tre sessioni: durante la costruzione si fa anche una revisione dell'esperienza, tappa per tappa, con proposte «prima e dopo» (scelta dell'utente del 26/10/2026).

Il 27/10/2026, in due sessioni, è stata costruita e chiusa la **prima metà della pagina** «Connetto, percorso 1» ([ticket](.scratch/design-percorso-1/issues/22-pacchetto-operatore-ricevute.md)): il telaio con la storia di Via dei Tigli 14 in 14 tappe, tutte le schermate dell'operatore (tappe 1, 2, 5, 6, 8, 9, 10 e 11, coda vuota e «Oggi») e le ricevute stampate, comprese l'annullata e quella che la sostituisce: https://claude.ai/artifact/9KwvBBmgGc859wN67hWbAF (versione 6). Dalla revisione dell'esperienza sono uscite le scelte dell'utente, tutte sull'opzione consigliata, scritte in DESIGN.md, «Spazio dell'operatore (percorso 1)», e gli **spazi fra gli elementi** (4, 8, 12, 16, 24, 32, 48 px, «Componenti e token»).

Il 27/10/2026, nella prima sessione del ticket [Pagina del pacchetto: clienti, accesso e situazioni comuni](.scratch/design-percorso-1/issues/23-pacchetto-clienti-situazioni.md), sono fatte le **schermate dei clienti delle tappe 2–9** (versione 9 della pagina). Dalla revisione dell'esperienza sedici scelte dell'utente, scritte in DESIGN.md nelle sezioni delle schermate; fra queste l'invito senza indirizzo, il denaro del mese detto per intero, «Vedi la contabile» accanto ai due «Ricevuto». Su segnalazione dell'utente la **tessera di rame non ha più la targhetta chiara**: i dati sono incisi sul rame e ripetuti in testo sotto la tessera.

Il 30/10/2026, nella seconda sessione dello stesso ticket, sono fatte le **schermate dei clienti delle tappe 10–14 e fuori dalla storia** (versione 11 della pagina). Dalla revisione dell'esperienza dodici scelte dell'utente, scritte in DESIGN.md: si contesta dalla voce, con i conti; l'esito «corretto» con i conti prima e dopo; il nuovo canone con le scelte spiegate e l'ISTAT in parole semplici; chi vede ogni documento; la disdetta che dice quali case tocca; il deposito a fine locazione. Due regole di prodotto precisate in PRODUCT.md §12: la casa che esce non toglie l'adesione per le altre case; con più proprietari il nuovo canone lo approva chi è nell'incarico.

Il 30/10/2026, nella terza sessione, la **pagina del pacchetto è completa** (versione 12) e il ticket è chiuso. Nuova sezione **«Cosa resta aperto»**, dall'indice: 17 voci divise per cosa fermano (controllo B, pilota, lancio, niente), con chi le aspetta, cosa toccano e dove sono i dettagli; in ogni tappa la riga «Può ancora cambiare qui» ([DESIGN.md](DESIGN.md), «Pacchetto per il controllo B»). Il controllo di accessibilità WCAG 2.2 AA sull'intera pagina non lascia difetti misurabili nel browser; le prove con screen reader veri e su un iPhone vero restano per la prima versione e fermano il pilota.

Il 30/10/2026, in una sessione breve, la pagina ha le **immagini nuove dell'accesso** (versioni 13 e 14). In scuro accesso e benvenuto mostrano la stanza di notte, senza velo, con un alone tenue dietro il modulo dove serve a leggere. Le immagini hanno più misure, per gli schermi ad alta risoluzione. La stanza di notte del computer non si usa nelle schermate interne (scelta dell'utente, DESIGN.md, «Rifinitura»). Al telefono, di giorno, resta la tessera di prima, perché quella nuova ha un angolo tagliato. «Cosa resta aperto» ha 16 voci. Dettagli in STATUS.md.

Il 30/10/2026 è aperta la mappa [Architettura del percorso 1](.scratch/architettura-percorso-1/map.md) (METODO.md, passo 7). Destinazione scelta dall'utente: le scelte tecniche del percorso 1 scritte in ARCHITECTURE.md, **pronte per il controllo B**, senza rendere difficili i percorsi 2 e 3; il controllo B è un passo a parte. Tredici ticket; cinque ricerche sulle fonti ufficiali già chiuse ([piattaforma e dati](docs/ricerca/piattaforma-dati.md), [accesso con codice](docs/ricerca/accesso-codice.md), [email e SMS](docs/ricerca/invio-email-sms.md), [PDF delle ricevute](docs/ricerca/pdf-ricevute.md), [ISTAT](docs/ricerca/istat-variazione.md)). La ricerca sull'accesso ha trovato un **possibile conflitto** con la decisione del 23/10/2026: NIST vieta l'email come modo di entrare e chiede di più per l'operatore. Si decide nel ticket 13. Nessuno stack è scelto.

Il 30/10/2026 è chiuso il primo ticket, [Chi costruisce e tiene in funzione la piattaforma](.scratch/architettura-percorso-1/issues/01-chi-costruisce-e-mantiene.md). Il codice lo scrive l'utente con gli agenti, senza esperti esterni, e quasi non lo legge. Nel pilota la piattaforma la tiene in funzione l'utente, con il **piano carta** se non va. Si usano **servizi gestiti**, a nome di ƎE che li paga, per circa **20 € al mese**. Dettagli in ARCHITECTURE.md («Cosa vincolerà la scelta») e PRODUCT.md §12. Nuovo ticket: [Ricerca: skill per la sicurezza e lo sviluppo con gli agenti](.scratch/architettura-percorso-1/issues/14-ricerca-skill-sicurezza-sviluppo.md). L'utente ha mandato il link ad [Agent-Reach](https://github.com/Panniantong/agent-reach) e non sa se ci sono strumenti migliori per cercare online.

Il 30/10/2026 è chiusa anche la [ricerca sulle skill per la sicurezza e lo sviluppo](.scratch/architettura-percorso-1/issues/14-ricerca-skill-sicurezza-sviluppo.md) ([docs/ricerca/skill-sicurezza-sviluppo.md](docs/ricerca/skill-sicurezza-sviluppo.md)). Per cercare l'utente ha scelto gli strumenti già presenti: Agent-Reach per Reddit e X chiede un account social e installa programmi in tutto il computer. Nessuna skill è installata; le cinque scelte sono nella ricerca, «Cosa resta all'utente», e nella mappa, «Verifica operativa». Nella stessa sessione l'utente ha chiesto uno **scanner automatico** quando si carica un file, come Adobe Scan (PRODUCT.md §12): si parte dagli scanner già pronti, senza smontare app di altri, con il ticket [Ricerca: scanner di documenti già pronti](.scratch/architettura-percorso-1/issues/15-ricerca-scanner-documenti.md).

Il 30/10/2026 è chiuso anche [Entrare con un codice via email: il conflitto con le fonti](.scratch/architettura-percorso-1/issues/13-codice-email-conflitto.md). I clienti tengono il **codice via email o SMS** senza password, con regole più severe e avvisi, e possono aggiungere una **passkey** dal profilo. L'operatore entra con la passkey da un **account di lavoro** a parte; se perde il dispositivo lo riattiva l'utente. Tre domande vanno al parere privacy; il controllo di sicurezza dell'accesso lo fa l'utente con gli agenti su una lista. Dettagli in PRODUCT.md §12, ARCHITECTURE.md e DESIGN.md (voce del profilo, avvisi e accesso dell'operatore da disegnare).

Il 30/10/2026 è chiuso anche [Com'è fatta la piattaforma e dove gira](.scratch/architettura-percorso-1/issues/08-forma-e-dove-gira.md). La piattaforma è un'**applicazione unica su Scalingo** (Parigi), con PostgreSQL che tiene anche documenti e foto; codice e passkey li dà una libreria matura dentro l'applicazione. Copie di Scalingo più una copia cifrata al mese su un disco di ƎE, prova di ripristino prima del pilota e ogni 3 mesi. Dettagli in ARCHITECTURE.md («Decisioni confermate») e nell'[ADR 0001](docs/adr/0001-applicazione-unica-su-scalingo.md).

Il 30/10/2026 è chiuso anche [Linguaggio, framework e componenti](.scratch/architettura-percorso-1/issues/09-linguaggio-framework-componenti.md). La piattaforma si scrive in **TypeScript**, server e schermate, con **React Router** su Scalingo; l'accesso è **Better Auth** (codice via email o SMS e passkey), da aggiornare spesso e da stringere sulle nostre regole. I pezzi comuni delle schermate vengono da **shadcn/ui**, adattati ai nostri token; le animazioni sono nostre; né Animate UI né Watermelon UI. Dettagli in ARCHITECTURE.md («Decisioni confermate») e nell'[ADR 0002](docs/adr/0002-typescript-react-router-better-auth.md); fatti in [docs/ricerca/stack-web.md](docs/ricerca/stack-web.md). La voce «Verifica operativa» della mappa è diventata un ticket.

Il 31/10/2026 è chiuso anche [Accesso: come entrano clienti e operatori](.scratch/architettura-percorso-1/issues/10-accesso.md). Un **account da cliente per persona**; il codice dura 10 minuti, con una pausa dopo 5 errori e il blocco dopo 10; al massimo 3 codici ogni 15 minuti e 10 al giorno, con un **tetto di 20 SMS d'accesso al giorno**; i clienti restano dentro **30 giorni fissi**, ricevono un avviso dopo ogni accesso e cambiano email e numero **solo al banco**. L'account di lavoro entra solo con la passkey, resta dentro 1 ora senza uso e al massimo 12 ore, e riceve la prima passkey da un invito di 1 ora, più una seconda di riserva. Dettagli in ARCHITECTURE.md («Decisioni confermate», «Accesso») e PRODUCT.md §12; fatti su Better Auth in [docs/ricerca/accesso-codice.md](docs/ricerca/accesso-codice.md), §5.

Il 31/10/2026 è chiuso anche [Modello dei dati e dei permessi del percorso 1](.scratch/architettura-percorso-1/issues/02-modello-dati-permessi.md). Ogni cosa sta in uno di **quattro contenitori**: casa, locazione, incarico di gestione, persona. L'agenzia è scritta solo sulle radici. Chi vede cosa lo decide **un solo guardiano** nel codice, dalle fonti di accesso con le date, mai dai ruoli, con un controllo che ferma le pagine che non ci passano e prove per ogni tipo di persona. Gli stati si ricavano dai fatti; versioni e **quaderno dei fatti** non si cancellano; un numero unico per ogni modulo del denaro evita i doppioni. Le misure del pilota non tengono nomi oltre il mese, e il tempo di lavoro si conta per casa, mai per operatore. Dettagli in ARCHITECTURE.md («Dati e permessi»), nell'[ADR 0003](docs/adr/0003-contenitori-e-guardiano.md) e in GLOSSARY.md («Rapporto con la casa», «Locazione»).

Il 1/11/2026 è chiuso anche [Verifica operativa del percorso 1](.scratch/architettura-percorso-1/issues/16-verifica-operativa.md). Il database si usa con **Drizzle** su PostgreSQL 17. A ogni modifica girano **tutti i controlli** in GitHub (tipi, test su un database vero, guardiano, migrazioni, prove nel browser con accessibilità) e Scalingo pubblica solo se passano; il repository resta **pubblico**. Si aggiungono la skill `security-review` di Sentry e la regola «prima la prova che fallisce». Gli aggiornamenti arrivano ogni lunedì e si uniscono da soli se verdi, i grandi a mano. Le migrazioni solo aggiungono; un **lavoro notturno** recupera i giri saltati. Gli avvisi arrivano per email da Scalingo e da un controllo di GitHub ogni 30 minuti; il **piano carta** scatta dopo 10 minuti di errori; l'ambiente di prova è usa e getta. Nessun costo nuovo. Dettagli in ARCHITECTURE.md («Verifica operativa»), docs/rules/QUALITY.md e GLOSSARY.md («Piano carta»); fatti in [docs/ricerca/verifica-operativa.md](docs/ricerca/verifica-operativa.md).

Il 1/11/2026 è chiuso anche [Servizi esterni: email, SMS e ISTAT](.scratch/architettura-percorso-1/issues/11-servizi-esterni.md). Le email partono da **Amazon SES a Milano**, da un **sottodominio di ƎE**; gli SMS da **Skebby**, con il nome di ƎE iscritto nel registro AGCOM, ma solo dopo aver letto il suo contratto sui dati. Gli SMS sono **a parte dai 20 €**: circa 0,40 € al mese per ogni persona senza email, da considerare nel prezzo dell'adesione, con un avviso sopra 15 € al mese. «Oggi» mostra una voce per persona quando i suoi messaggi non sono **recapitati** (parola nuova del glossario); niente aperture né «letto». L'ISTAT si legge di notte e la variazione si calcola con la formula ufficiale; se manca, l'operatore la inserisce a mano. Da chiedere a ƎE: quanti clienti non hanno l'email e chi gestisce il suo dominio. Dettagli in ARCHITECTURE.md («Servizi esterni: email, SMS e ISTAT»), PRODUCT.md §12 e GLOSSARY.md («Recapitato»); prezzi riletti in [docs/ricerca/invio-email-sms.md](docs/ricerca/invio-email-sms.md), §10.

Il 1/11/2026 è chiusa anche la [ricerca sugli scanner di documenti](.scratch/architettura-percorso-1/issues/15-ricerca-scanner-documenti.md) ([docs/ricerca/scanner-documenti.md](docs/ricerca/scanner-documenti.md)). Nessun browser del telefono porta lo scanner di sistema dentro la pagina: su iPhone si può scansionare con File o Anteprima e poi scegliere il PDF; la scansione di Google Drive salva su Google e non va suggerita. Nel browser la libreria libera **scanic** (MIT, circa 42 KB) trova i bordi del foglio e lo raddrizza dentro il telefono; schiarire è poco codice nostro; sul server sharp riduce la foto e toglie luogo e ora. Per l'app iPhone c'è VisionKit; ML Kit vale solo per un'app Android. Il parere dell'agente e cinque domande per l'utente sono nella ricerca, §7 e §9. Molti punti si verificano solo su telefoni veri.

Il 1/11/2026, su richiesta dell'utente, a cui piace uno **scanner nostro dentro la pagina**, è chiusa anche la [ricerca allargata](.scratch/architettura-percorso-1/issues/17-ricerca-scanner-nella-pagina.md) (stesso file, §10). Fra una decina di strumenti liberi resta **scanic**, che dalla 1.7.0 lavora anche sul video della fotocamera. Il suo rilevatore con l'intelligenza artificiale resta spento: è addestrato anche su immagini «solo per ricerca». Schiarimento e consigli a voce («avvicinati», «stai fermo») si scrivono noi. Parere dell'agente: nel pilota la foto e poi «Controlla il foglio»; la fotocamera dentro la pagina dopo una prova su un iPhone vero. Sesta domanda nella ricerca, §9. Reddit non ha dato discussioni. Nella **prova con fogli inventati**, autorizzata dall'utente, scanic trova il foglio in 9 scene su 12, anche su un tavolo chiaro, e quando sbaglia lo dice con una fiducia bassa; va rimpicciolita la foto prima della ricerca. Lo schiarimento scritto da noi toglie l'ombra. Script in [.scratch/architettura-percorso-1/prove/scanner/](.scratch/architettura-percorso-1/prove/scanner/README.md); resta la prova su un iPhone vero.

Il 1/11/2026 l'utente ha scelto **scanic con i due accorgimenti**: foto rimpicciolita prima della ricerca e soglia di fiducia che apre la correzione degli angoli (ARCHITECTURE.md, «Scanner dei documenti»). Il collaboratore di ƎE propone inoltre che, quando l'inquilino carica un documento, la piattaforma cerchi **la cifra dell'affitto** e, se non la trova, avvisi che il file potrebbe essere sbagliato e che il proprietario potrà vederlo, lasciando comunque caricare (PRODUCT.md §12, 1/11/2026). Il testo va riscritto senza genere.

Il 1/11/2026 è chiusa anche la [ricerca sull'importo nel documento](.scratch/architettura-percorso-1/issues/18-ricerca-importo-nel-documento.md) ([docs/ricerca/importo-documento.md](docs/ricerca/importo-documento.md)). Il testo si legge **nel telefono, prima dell'invio**: pdf.js per i PDF della banca, tesseract.js in italiano per foto e scansioni, tutto dal nostro sito. Nella prova con 15 documenti inventati 13 risultati sono giusti: falliscono solo due foto illeggibili anche a occhio. «Condividi» da un'altra app funziona su Android con il sito installato; su iPhone serve l'app.

Il 1/11/2026 l'utente riferisce un'altra proposta del collaboratore di ƎE: chi è poco pratico, spesso le persone più anziane, fatica a caricare un documento ricevuto su WhatsApp o scaricato da un sito. Dal documento toccherebbe «Condividi» e sceglierebbe **Connetto**; il file entra subito e il posto si sceglie dopo. Si sa già che su Android il sito può comparire in «Condividi» solo se è installato sulla schermata Home, e su iPhone solo con l'app. L'utente vuole decidere se tenerla, cambiarla o toglierla **prima** del lavoro sui documenti.

Il 1/11/2026 è chiuso anche [Condividere un file verso Connetto da un'altra app](.scratch/architettura-percorso-1/issues/19-condividere-verso-connetto.md) ([PRODUCT.md](PRODUCT.md) §12): l'idea si tiene ma **non nel pilota**, arriva con l'app iPhone; nel pilota nessun aiuto in più per caricare dal telefono. Previsione dell'utente da verificare nel pilota: i clienti useranno **soprattutto il computer**.

Il 2/11/2026 è chiuso anche [Documenti, foto e ricevute in PDF](.scratch/architettura-percorso-1/issues/12-documenti-foto-ricevute.md), l'ultimo ticket della mappa: **l'architettura del percorso 1 è pronta per il controllo B**. Con la previsione «soprattutto computer» esce dal pilota la fotocamera dentro la pagina, non lo scanner: «Controlla il foglio» parte solo quando arriva una foto, nei caricamenti di documenti e contabili. Il controllo dell'importo vale per le due contabili (inquilino ed ƎE), su PDF e foto, con due avvisi e sempre «Carica comunque». Ogni documento è un PDF, al massimo 20 MB e 20 pagine, e si apre solo attraverso il guardiano; niente antivirus nel pilota (rischio accettato). Le foto della facciata tolte si cancellano nella notte e non entrano nella copia mensile. Le ricevute si fanno con **Typst**, si salvano a ogni fatto e non si rifanno; per il piano carta c'è una copia in PDF della ricevuta di carta. Le durate di conservazione arrivano dal parere privacy, e prima niente si cancella da solo. Dettagli in ARCHITECTURE.md («Documenti, foto e ricevute»), PRODUCT.md §12 (2/11/2026) e DESIGN.md («Caricare documenti e contabili (percorso 1)»).

Il 2/11/2026 è decisa anche la proposta del collaboratore di ƎE sulla **firma dell'inquilino sul nuovo canone ISTAT** ([ticket](.scratch/architettura-percorso-1/issues/20-firma-inquilino-istat.md); PRODUCT.md §12): la firma prova la ricezione e il canone cambia comunque; nel pilota firma digitale propria (anche con CieSign), foglio firmato e caricato o al banco, senza fornitori; firmano tutti, salvo l'**inquilino indicato**; verifica delle firme digitali con DSS nel lavoro notturno o dall'operatore. Ricerca in [docs/ricerca/firma-digitale.md](docs/ricerca/firma-digitale.md). Al collaboratore si chiede quali altri documenti vuole far firmare.

Il 2/11/2026 è pronta la **prova guidata** per il collaboratore di ƎE: https://claude.ai/artifact/5H1bQMDiAxmFqXnHeXKvSc (privata). Il messaggio con le sette domande è nel ticket «Il collaboratore di ƎE guarda lo spazio dell'operatore», sotto «Commenti», pronto da copiare.

Il 3/11/2026 sono registrate le **risposte del collaboratore di ƎE** e il ticket [Il collaboratore di ƎE guarda lo spazio dell'operatore](.scratch/design-percorso-1/issues/05-collaboratore-guarda-operatore.md) è chiuso. Due correzioni decise dall'utente: al banco di ƎE **solo contanti** (i mezzi accettati sono un dato dell'agenzia, il modulo non chiede più come si paga) e **«È arrivato di meno»** accanto al «Ricevuto» del proprietario, con la differenza che resta da pagare, più la riga sul bonifico automatico nel nuovo canone dell'inquilino. Confermati: computer fisso al banco, ordine della coda, «tu» nell'app, ricevute dell'inquilino a mesi a pillola, nuovo canone ISTAT valido anche senza firma. Restano aperti, senza fermare il controllo B: altri documenti da firmare, stampante, tempi dell'incasso di oggi, bonifici sul conto di ƎE.

Lo stesso giorno sono entrate nel percorso 1 sei **richieste del collaboratore** ([ticket](.scratch/architettura-percorso-1/issues/22-richieste-collaboratore-3-novembre.md); PRODUCT.md §12): ricerca con i recenti, «Invia», «Ferma l'accesso», valutazione della casa (anche senza gestione, con il sì del proprietario e l'elenco letto dal sito di ƎE, che l'utente sviluppa in parallelo), tecnici della casa con «Chiama» e l'SMS al tecnico. Collaborazioni con altre agenzie dopo il pilota.

Lo stesso giorno le **schermate delle richieste** sono disegnate e approvate ([ticket](.scratch/design-percorso-1/issues/24-schermate-richieste-collaboratore.md), chiuso; DESIGN.md, «Richieste del collaboratore di ƎE (percorso 1)»): ricerca dell'operatore in cima a ogni pagina, «Invia» con la scritta, motivo di «Ferma l'accesso» da un elenco, valutazione della proprietaria in una sezione sotto il riquadro. Prototipo: https://claude.ai/artifact/NJ7XmFUL4dGLxTZWCS5jpC.

Il 4/11/2026 il collaboratore di ƎE ha mandato **nuove proposte** in un audio: una tessera e dei servizi per chi vende, i professionisti della compravendita (geometra, ingegnere, notaio), l'assistenza a chi partecipa alle aste e la ricerca dei professionisti in zona. Per studiarle c'è una mappa nuova, [Proposte del collaboratore di ƎE del 4/11/2026](.scratch/proposte-collaboratore-4-novembre/map.md), con l'[audio restituito](.scratch/proposte-collaboratore-4-novembre/audio-4-novembre.md). Destinazione confermata dall'utente: per ogni proposta un esito (già coperta, da integrare, da approfondire, da rimandare, da scartare) con le sue condizioni. Le quattro ricerche della mappa sono chiuse; restano otto decisioni, una per sessione.

Il 5/11/2026 è arrivata la **consegna del sito di ƎE**, con decisioni dell'utente prese lavorando sul sito (PRODUCT.md §12, 5/11/2026): **aste escluse** (non si riprendono né ricerca né sviluppo), rete di professionisti per la compravendita approvata con contatti mediati dall'agenzia, sito solo vendita, una sola gestione della rete, sezione pubblica delle valutazioni, contatti dal sito gestiti sul sito. Il contratto proposto per il sito è in [docs/integrazione-sito.md](docs/integrazione-sito.md) (nessun endpoint esiste); le decisioni aperte e il registro delle consegne nel ticket [Integrazione con il sito di ƎE](.scratch/proposte-collaboratore-4-novembre/issues/13-integrazione-sito.md).

Il 6/11/2026 sono letti gli aggiornamenti del sito fino alla landing approvata: nessuna decisione nuova per Connetto, tre punti da portare all'utente (ticket 13 e 08).

Il 6/11/2026 è chiuso il ticket «Cosa, fra le proposte, può toccare il percorso 1» (PRODUCT.md §12, 6/11/2026): entrano nel percorso 1 la tessera per chi vende, il registro della rete con il sì dei professionisti al sito, la trasparenza della rete e la spiegazione «chi fa cosa»; «forse» per altri servizi a chi vende e per il fascicolo per la vendita, con le domande per il collaboratore e l'avvocato in [domande-vendita-collaboratore-avvocato.md](.scratch/proposte-collaboratore-4-novembre/domande-vendita-collaboratore-avvocato.md), da consegnare a cura dell'utente.

Il 7/11/2026 è chiuso il ticket «Chi vende, chi compra e chi ha una sola casa» (PRODUCT.md §12 e §10.8, 7/11/2026): chi vende è nel pilota con il necessario ed è il proprietario, senza rapporto nuovo; a vendita fatta il rapporto finisce, con 3 mesi di sola lettura senza adesione pagata; per il fascicolo l'ipotesi è un tecnico incaricato da chi vende; se a fine studio mancano le risposte, altri servizi e fascicolo passano a dopo il pilota.

Il 7/11/2026 è chiuso anche il ticket «Una tessera per chi vende e un'app sola» (PRODUCT.md §12, 7/11/2026): tessera, servizio e offerta distinti, una tessera per persona; la tessera va a chi ha una casa in vendita in Connetto; adesione gratuita per ora per chi ha solo case senza gestione; una seconda tessera fisica di un altro colore per chi vende; un'app sola. Quale tessera ha chi affitta e vende insieme è nel ticket nuovo «Quale tessera ha chi affitta e vende insieme», che l'utente discute con il collega sulla pagina condivisa [Tessera di chi vende](https://claude.ai/artifact/PAw8wJuEQ3g6fEKjfugPKL).

L'8/11/2026 è chiuso il ticket «Professionisti della compravendita: in che forma, e chi fa cosa» (PRODUCT.md §12, 8/11/2026; GLOSSARY.md): ƎE **indica** i professionisti della **Rete ƎE** (il cliente sceglie, affida e paga; «Chiama» nell'app, contatto dell'agenzia sul sito); parole nuove Professionista, Rete ƎE e Indicazione; la rete parte dalla compravendita; bozza «chi fa cosa» nella domanda F14 per l'avvocato; proposte 5 e 10 da integrare. Nella stessa sessione l'utente ha riferito una risposta del collaboratore sulle tessere (chi possiede una casa, che la affitti o la venda, ha la tessera dell'altro colore), registrata senza decidere nel ticket 14.

Il 12/11/2026 è chiuso il ticket «Visibilità gratuita, trasparenza e confini del lavoro dell'agenzia» (PRODUCT.md §12, 12/11/2026): accanto alla rete si dice chi sono, che hanno accettato e che il cliente sceglie anche altri; ordine per mestiere poi alfabetico; rapporti economici detti solo se veri, nessuna frase sui soldi prima della risposta del collaboratore; l'operatore verifica albo e sì all'ingresso e ogni anno; rete nell'app per chi vende e i proprietari; niente recensioni; ƎE indica e non fa il lavoro dei professionisti; proposta 7 da integrare con testi in bozza per l'avvocato (F12); consulenze e visibilità a pagamento da rimandare.

Il 12/11/2026 è chiuso anche il ticket «Integrazione con il sito di ƎE: contratto delle valutazioni e della rete» (PRODUCT.md §12, 12/11/2026): la valutazione di una casa venduta esce dal sito con la vendita; ritiri dal sito entro 15 minuti e nessun elenco vecchio oltre, se Connetto non risponde; regole per zona, tipo e metri quadri, con gli elenchi chiesti a ƎE (domande C22–C24); campi chiusi dei professionisti e sì al sito con la scheda esatta; campi `nota_rapporto_economico` e `frase_rapporti_economici`; niente nome e simbolo di Connetto sul sito prima del parere sul marchio; copia dei token nel sito come riferimento. Consegna al sito nella voce del 12/11/2026 «contratto con il sito».

Il 13/11/2026 è installata la skill `logo-design` (senza i loghi di marchi altrui) e, con essa, deciso il **marchio**: C–Legame resta il simbolo dopo il confronto con tre simboli nuovi; per la scritta c'è una preferenza provvisoria, le due «t» con una stanghetta sola, da riprendere dopo il parere; guida d'uso con l'arancio per icone ed email, `icona-app.svg`, `favicon.svg`, spazio libero e misure minime ([DESIGN.md](DESIGN.md), «Identità»; [assets/marchio/](assets/marchio/README.md)).

**Per il sito:** ci sono due voci nuove in docs/consegne-al-sito.md (22/11/2026, nessuna ricerca in zona; 13/11/2026, regole del marchio): quando lavori sul sito, incolla il messaggio «Per la sessione del sito di ƎE» qui sotto. Non c'è nulla da pubblicare prima del parere.

**Più avanti, solo in locale:** il giro di brand kit sul sito di ƎE, se l'agenzia lo vuole (è il suo marchio), con la skill `logo-design` installata in quel repository; e la scritta di Connetto dopo il parere.

Il 22/11/2026 è chiuso il ticket «Ricerca dei professionisti in zona» (PRODUCT.md §12, 22/11/2026): nessuna ricerca in zona, nemmeno dopo il percorso 1, e se manca un mestiere si chiede in agenzia; l'agenzia indica solo chi conosce, in app, sul sito e al banco, e non passa nomi trovati online; proposta 9 da rimandare, torna solo se nel pilota mancano spesso mestieri o zone, e allora solo un collegamento gratuito a Google Maps fuori da Connetto. Per il sito: voce del 22/11/2026 in docs/consegne-al-sito.md, contratto invariato.

Il 23/11/2026 è chiuso il ticket «Altre agenzie e i loro professionisti» (PRODUCT.md §12, 23/11/2026): le scelte del pilota non chiudono la strada a una rete per ogni agenzia, con una scheda e un sì per ogni agenzia e nessuna rete in comune; il «gesto semplice» è un invito, e il professionista compare solo dopo il suo sì; proposta 8 da integrare nel percorso delle altre agenzie dopo il pilota. Il sito non cambia.

Il 23/11/2026 è chiuso anche il ticket «Quale tessera ha chi affitta e vende insieme» (PRODUCT.md §12, 23/11/2026): la seconda tessera fisica va a **chi possiede una casa**, l'arancione resta all'inquilino; il «gradino più alto» è solo nell'aspetto; il colore dice «possiede una casa» e deve vedersi bene, e si sceglie nella mappa del design. Sulla pagina condivisa con il collega non c'erano risposte. Il **controllo B** non aspetta più nessun ticket delle proposte del collaboratore.

Il 24/11/2026 è chiusa la mappa delle proposte del collaboratore, con il ticket «Sostenibilità e ordine dei percorsi: la chiusura dello studio» (PRODUCT.md §12, 24/11/2026). Gli esiti reggono come ipotesi del pilota: nella misura «Quanto costa all'agenzia?» si contano a parte i minuti per le case senza gestione e per la rete. La piattaforma resta nei 20 € al mese; tessere e pareri li paga ƎE. Altri servizi per chi vende e fascicolo passano a dopo il pilota. Il pilota parte anche con la Rete ƎE spenta, finché mancano i suoi pareri. Dopo il report annuale vengono il percorso per chi vende e poi le altre agenzie. I pareri della rete e del marchio sono in §10.10. Per il sito: voce del 24/11/2026 in docs/consegne-al-sito.md (l'elenco dei professionisti può restare vuoto).

**Da fare a cura dell'utente:** consegnare al collaboratore e all'avvocato il [documento di domande](.scratch/proposte-collaboratore-4-novembre/domande-vendita-collaboratore-avvocato.md); l'aggiornamento in cima dice quali domande servono subito. Le risposte si portano in una sessione nuova, con il messaggio «Quando arrivano le risposte del collaboratore o dell'avvocato» qui sotto.

Il 24 e il 25/11/2026 è chiuso il ticket «Rete ƎE e chi vende nel percorso 1» della mappa del design ([DESIGN.md](DESIGN.md), «Rete ƎE (percorso 1)»): una riga in ogni casa, «Professionisti per vendere o comprare»; l'elenco in una pagina sola, con «Non c'è il mestiere che ti serve?» in fondo; i testi su come sono scelti in fondo; nessuna prima persona; con la rete spenta nessuna riga e «Chiama ƎE» che lo dice; per l'operatore la rete sta dentro «Persone» e il controllo annuale è una voce in coda. Prova aggiornata: https://claude.ai/artifact/N9ihQ28meZHa9cQQ98WUGm. **Regola nuova** (AGENTS.md, 24/11/2026, sostituita il 30/11/2026: ora domande in chat, pagina solo su richiesta): per le decisioni complesse una pagina interattiva e visiva con esempi; per quelle semplici una domanda diretta.

Il 25 e il 26/11/2026 è chiuso il ticket «Colore della tessera fisica di chi possiede una casa» ([DESIGN.md](DESIGN.md), «Tessera fisica di chi possiede una casa (percorso 1)»): le due tessere fisiche sono **alla pari**, la verde dice «possiede una casa» ma nessuna ha qualcosa in più; **verde bosco** con lamina rame per chi possiede, arancione con lamina arancione per l'inquilino, tutte e due opache con la lamina lucida. I colori della lavagna del collaboratore non si usano, con il motivo in DESIGN.md. Ricerca: [docs/ricerca/tessera-status.md](docs/ricerca/tessera-status.md). La richiesta di preventivo delle tessere ora comprende i due modelli.

**Da fare a cura dell'utente:** riferire al collaboratore di ƎE la scelta «alla pari» e il motivo per i colori della lavagna (DESIGN.md).

Il 26 e il 27/11/2026 è fatto il **controllo B** (PRODUCT.md §12, 27/11/2026): «Ferma l'accesso» ferma anche le passkey; tre audio vecchi del collaboratore hanno portato le aste da scartate a rimandate e il commercialista nella Rete ƎE (26/11/2026); poi la conferma. Lo stesso giorno l'idea della chat dentro Connetto: prima come messaggi nella richiesta d'aiuto del percorso 2 (PRODUCT.md §12, 27/11/2026). Lo stesso giorno è fatto l'avviso nella pagina del pacchetto (versione 15). Il 27/11/2026 è aperta la mappa del piano di costruzione (passo 8) e chiuso il ticket «Come si divide la costruzione» (prove usa e getta, fondamenta sottili, poi una tappa alla volta; sessioni brevi; storie di prova come traguardo). Lo stesso giorno è chiuso il ticket «Quando un pezzo è finito» (due liste; una proposta per sessione, le intermedie entrano da sole, l'ultima del pezzo la unisce l'utente dopo il resoconto di fine pezzo). Lo stesso giorno è chiuso il ticket «Strumenti di lavoro» (cloud di base, Arch Linux quando serve; Docker ovunque con l'ambiente cloud «EECard3»; OCR fisso; due skill di sicurezza; impostazioni di GitHub fatte dall'utente; velocità a ogni pezzo e prova di carico, con il ticket nuovo «Velocità con molti utenti»). **Prossima sessione:** il ticket «Ordine delle tappe», con il messaggio «Passo 8» qui sotto. Il ticket «Consegna della tessera fisica in agenzia» non lo ferma e si può fare quando si vuole, con il suo messaggio.

---

## Quando si vuole: consegna della tessera fisica in agenzia

Messaggio:

/wayfinder .scratch/design-percorso-1/map.md — ticket «Consegna della tessera fisica in agenzia» (.scratch/design-percorso-1/issues/28-consegna-tessera-fisica.md)

Leggi AGENTS.md, STATUS.md, la mappa del design (Destinazione, Note, Decisioni finora) e il ticket; poi DESIGN.md nelle parti pertinenti («Tessera fisica di chi possiede una casa (percorso 1)», «Accesso, tessera e situazioni comuni (percorso 1)», «Spazio dell'operatore (percorso 1)»), docs/ricerca/tessera-status.md (§4, §6 e «Cosa ne segue per la scelta») e docs/ricerca/tessere.md (§5), solo dove servono. Il repository è pulito per scelta: non cercare, consultare o riusare repository, codice, design o decisioni di tentativi precedenti. Il repository del sito non si legge né si modifica.

- Rivendica il ticket (`Status: claimed`) e lavora solo su quello, con le skill `prototype`, `grilling` e `domain-modeling`; `ux-writing` per i testi della cartellina e dell'operatore.
- Le decisioni registrate sono già prese: tessere alla pari, verde bosco e arancione, nessun vantaggio legato alla tessera, consegna solo in agenzia nel pilota. I testi stampati restano bozze fino al parere legale e a quello sul nome.
- Portami una decisione alla volta, in parole semplici, con una raccomandazione motivata e le conseguenze delle alternative. Domande in chat, anche le complesse, con un esempio concreto; nessuna pagina interattiva salvo che la chieda io (AGENTS.md, 30/11/2026); per quelle semplici chiedimelo in chat. Solo dati inventati. Non simulare le mie risposte.
- Non svolgere il controllo B e non scrivere codice applicativo; nessun contatto con persone, fornitori o servizi reali.

Registra in DESIGN.md solo ciò che confermo, con data e motivo; la discussione resta nel ticket. Chiudi la sessione aggiornando STATUS.md e START_HERE.md, poi fai commit e push sul branch della sessione e crea o aggiorna la PR.

---

## Fatto il 30/11/2026: piano di costruzione confermato

Chiusa la mappa [Costruzione del percorso 1: il piano](.scratch/costruzione-percorso-1/map.md): il piano è **[docs/PIANO.md](docs/PIANO.md)**, unico posto; AGENTS.md passa alla fase **costruzione del percorso 1**. Il **percorso 3** si prepara **in parallelo**, con due scadenze: la sessione «Cosa chiede il percorso 3 alle fondamenta» **prima della sessione 1.3** delle fondamenta, e il suo piano confermato prima della fine del pezzo 17. Dal 30/11/2026 le domande si fanno in chat, senza pagina interattiva salvo richiesta (AGENTS.md). Due messaggi qui sotto, da avviare in **sessioni separate**: la costruzione continua con la sessione 1.1 (pezzo 0 fatto il 30/11/2026); la mappa del percorso 3 è aperta dal 30/11/2026 e il suo primo ticket va chiuso prima che la costruzione arrivi alla sessione 1.3 (*chiuso il 2/12/2026*). **Da fare a cura dell'utente** (cambiato il 30/11/2026): account Scalingo **di sviluppo** aperto il 30/11/2026 (a tuo nome, pagato da te); resta la verifica in due passaggi sul Gmail e su Scalingo, e niente app né chiavi fino alla sessione 1.6 (ARCHITECTURE.md, «Verifiche su Scalingo»); dal pilota paga ƎE.

---

## Costruzione: sessione 7d «Dove si paga»

**Prossima sessione.** Il 25/12/2026 è fatta la **7b «Il bonifico sul conto di ƎE»**: Sara registra un bonifico arrivato, anche più basso, con il giorno della banca e la sua ricevuta, e Connetto le chiede se quei soldi li ha già scritti (STATUS.md, sezione della 7b). La 7c è spostata al pezzo 8, quindi dopo la 7b viene la **7d**. Il 26/12/2026 l'utente ha deciso su principi, impostazioni, IBAN e contabili, e ha approvato le **dieci sessioni** (PRODUCT.md §12). **Finito il pezzo 7 ci si ferma e si aspetta l'utente.**

**A cura dell'utente:**
- aprire la sessione sull'ambiente «EECard3» con il messaggio qui sotto;
- **una domanda serve prima della 7f:** per confermare al posto di Marta basta che lo dica lei, o Sara deve vedere l'estratto conto? È la prima in STATUS.md, «Domande aperte»; le altre arrivano una alla volta, quando servono;
- quando vuoi: le scelte ancora «da confermare», in STATUS.md, primo punto di ripresa e sezioni 7b, 7a e revisione del pezzo 7; poi le voci di «Ciò che resta fuori dal pezzo 6» che spettano a te (STATUS.md, sessione 6f). Fino ad allora valgono le scelte dell'agente;
- quando senti il collaboratore di ƎE (nessun messaggio parte da qui). *Servono al pezzo 7:* **quanti pagano già con bonifico, e su quale conto** (di ƎE o del proprietario); **come ƎE si accorge oggi che un bonifico è arrivato** e chi guarda il conto; l'intestatario e l'IBAN del conto di ƎE per i canoni, da scrivere in Connetto solo prima dei clienti veri; che cosa fa quando un inquilino paga di meno, di più o sul conto sbagliato, e il compenso in quel caso; **se l'estratto conto mostra il numero dell'operazione**; se la banca trattiene la commissione e manca 1 €, chi può dire «va bene così». *Rimaste dal pezzo 6:* **come si calcola il compenso** e quando fa la fattura; il termine di consegna; che cosa firma chi ritira i contanti, e se passa qualcun altro; **dove tiene i conti correnti dei proprietari**; se la banca dà la contabile in PDF. *Rimaste dal pezzo 5:* come numerano il blocchetto; chi paga la marca da 2 €; ragione sociale, partita IVA e sede di ƎE. *Agli altri:* **telefono e orari del banco**; se il giorno entro cui si paga è quasi sempre lo stesso (PRODUCT.md §10.10);
- prima dei clienti veri, quando vuoi: le nove domande per il commercialista ([docs/ricerca/canone-di-una-societa.md](docs/ricerca/canone-di-una-societa.md), §8) e il bollo; il parere legale sul testo delle ricevute, sulla delega e sul compenso nell'incarico; nel parere sulla privacy, chi può aprire la contabile, che porta il conto corrente di chi riceve; *dal pezzo 7:* al commercialista anche numero, bollo e firma della ricevuta di un bonifico; nel parere legale che cosa vale il «Ricevuto» di chi possiede e un bonifico parziale accettato; nel parere sulla privacy l'IBAN in Connetto e chi apre la contabile di chi abita;
- quando vuoi (non blocca): stampare una ricevuta di prova su una stampante vera; provare le pagine dei clienti su un iPhone vero, quando ci sarà un indirizzo di prova, compresa la contabile aperta in Safari; cancellare la chiave d'accesso di Scalingo e il segreto per `auth.scalingo.com` nelle impostazioni dell'ambiente.

Messaggio:

Costruzione del percorso 1, pezzo 7 «Il bonifico con la contabile» (tappa 7): **sessione 7d «Dove si paga»** ([docs/PIANO.md](docs/PIANO.md), «Regole di ogni pezzo», punti 3 e 5, e la riga del pezzo 7). ultracode

Leggi AGENTS.md, STATUS.md (solo il primo punto di ripresa) e, in docs/PIANO.md, «Regole di ogni pezzo» e la riga del pezzo 7. **Decisioni dell'utente del 26/12/2026:** leggi per intero le tre righe con quella data in PRODUCT.md §12, e in §7 le regole 13 e 14; valgono più del ticket dove sono diverse. In ARCHITECTURE.md «Decisioni dell'utente del 26/12/2026, come si applicano», «Revisione del pezzo 7», gli «Esiti» della 7b, in quelli della 6e «Chi apre la contabile» e in quelli della 3c «L'indirizzo dell'agenzia». In PRODUCT.md §10.7 «luogo del pagamento» e le note sotto la tabella. Nel ticket [Revisione del bonifico con la contabile](.scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md) la proposta 2 (tutta), la scelta L, i testi, «Prove da scrivere prima del codice» (le righe «Permessi» e «L'IBAN») e «Dieci sessioni invece di quattordici». In docs/storie-di-prova.md, «Pezzo 7», il passo 1 delle storie 1 e 3, e la storia 4 (passi 2 e 6). Guarda la schermata 1 in `docs/schermate/7-revisione/`. Poi il codice e i suoi chiamanti: `leggeLaContabile` in `app/src/guardiano/tabella.ts`, `app/src/guardiano/case-del-cliente.server.ts`, `app/src/guardiano/ricevute-del-cliente.server.ts`, `app/src/clienti/casa.ts` (il riquadro «Dove pagare»), `app/src/lavoro/inquilino.server.ts`, `app/src/lavoro/al-banco.tsx`, `app/src/routes/lavoro-dove-si-paga.tsx`, la tabella `dove_si_paga` in `app/src/db/schema.ts`, come si cambiano email e numero al banco (`app/src/accesso/banco.server.ts`) e la prova delle sette persone. Leggi a pezzi.

- Controlla l'ambiente e che le proposte della 7b e dei documenti del 26/12/2026 siano nel ramo principale (numeri in STATUS.md); se una è ancora aperta, fermati e scrivi perché. Se la sessione è dopo lunedì 28/12, guarda se Dependabot ha aperto la sua proposta settimanale e se è entrata da sola; se no, perché.
- **1. Per prima cosa, da sola e con le sue prove: la contabile del bonifico di ƎE.** Fra i clienti la apre solo chi ha ricevuto quei soldi, o chi rappresenta oggi la società che li ha ricevuti; ƎE sempre. Prova rossa prima: Paolo riceve «non trovata» anche con l'indirizzo scritto a mano, e legge ancora cifra, giorno, stato e la ricevuta della consegna. Le prove che oggi dicono il contrario (`guardiano.test.ts`, `il-ricevuto.test.ts`, `pagine-sette-persone.test.ts`) cambiano per la decisione dell'utente del 26/12/2026 sulle contabili, che l'agente legge anche per quella di ƎE (**da confermare**): scrivilo così nella proposta. Chi ha ricevuto i soldi e poi ha venduto resta com'è oggi, fino al 17-bis. Solo quando è verde passa al resto.
- **2. Poi l'IBAN. Prima le prove, viste rosse:** una cifra sbagliata rifiutata, dalla pagina e scrivendo nel database; **senza la base della verifica non si salva, nemmeno nel database**; un cliente non lo scrive e non lo cambia; cambia la persona indicata e quello di prima non si mostra più; ogni cambio resta con data e autore; chi lo legge e chi no, con l'indirizzo scritto a mano, per tutte le persone di §10.7: Luca e Anna sì, Marta sì perché è il suo, Paolo solo il nome; Giulia Neri, chi abitava prima, chi ha comprato, chi possiede un'altra casa e un'operatrice di un'altra agenzia no; il comando di ƎE, senza la verifica scritta o con una cifra sbagliata, non salva. **Non deve esserci nemmeno nei dati nascosti della pagina** di chi non lo può leggere, e mai nel quaderno, in «Registrato oggi», nella ricerca, negli indirizzi delle pagine o nei log.
- **Di chi è e chi lo cambia.** È della persona indicata nell'incarico, qualunque sia la strada dei soldi, con l'intestatario com'è in banca. Lo scrive un operatore in agenzia, con quella persona davanti e il suo documento, e dice con che cosa ha controllato nome e IBAN: un foglio o l'app della banca (modo scelto dall'agente, da confermare). **Se è una società** l'IBAN è della società: viene chi la rappresenta oggi, e fra i proprietari lo legge solo lui; chi la rappresentava prima no. Per ora può farlo ogni operatore dell'agenzia: il controllo sta in un punto solo, per restringerlo nel 7-bis. **Quello di ƎE** è uno per tutte le case, con le cifre di controllo e lo storico, senza pagina: fino al 7-bis lo cambia solo un comando di chi mantiene Connetto, con la verifica scritta.
- **3. In «Dove pagare»** intestatario, IBAN e causale con «Copia», «conto cambiato il …» e «ƎE non ti chiede mai per email o SMS di pagare su un altro conto.»; il foglio «Dove si paga» con l'IBAN stampato al posto della riga scritta a mano. **Finché un IBAN manca resta la frase di oggi;** quando c'è, cambia quella che manda al foglio («i dati del bonifico sono nel foglio…»), e quelle accanto («Se hai già fatto il bonifico non devi fare altro…», e «anche il resto» dopo un acconto) restano. Con la 7d la storia 3 è intera: allunga la prova che c'è già (`app/e2e/pezzo-7-bonifico-su-ee.spec.ts`).
- **4. Il foglio funziona anche se l'inquilino non viene mai.** Se il conto cambia torna da consegnare, a tutti quelli che pagano su quel conto: la conferma del cambio dice a chi, e **resta scritto nella scheda di ogni casa** finché non è fatto. Si chiude con «Consegnato in agenzia» oppure «Comunicato in un altro modo»: come (raccomandata o a mano), giorno, chi l'ha fatto; mai «al banco» se non è vero. **Mai per email o SMS:** la pagina promette che ƎE non lo fa. La stessa scelta per l'informativa, che può andare anche per email. La carta dell'inquilino oggi sparisce quando il giorno della consegna è passato (`perLInquilinoInJson`), e con lei l'informativa: deve restare finché manca una delle due, anche con un giorno scritto nel passato. L'indice unico di oggi (uno per inquilino e versione dell'incarico) si rifà perché comprenda il conto; nessuna riga già scritta cambia. Che cosa succede a un foglio già consegnato a mano quando l'IBAN si scrive la prima volta: scegli, e segnalo «da confermare». *Prima le prove, viste rosse:* cambia il conto e il foglio torna da consegnare in ogni casa che paga lì, e solo in quelle; due consegne per lo stesso conto, e «in un altro modo» senza come o giorno, rifiutate anche dal database; nel quaderno mai «banco» se non è vero; con il foglio dato ieri l'informativa si può ancora segnare; le consegne già scritte restano identiche.
- **5. Se ci sta:** in «Registra la consegna» Sara legge l'IBAN di chi riceve il bonifico di ƎE, e «Se non le hai mai dato l'IBAN…» (`app/src/clienti/ricevuto.tsx`) si dice solo quando manca. **Se la sessione si riempie** si rinuncia in quest'ordine: per primo questo punto, che va al pezzo 8 (è già scritto lì); poi «Comunicato in un altro modo», per foglio e informativa, che va alla 7f, prima della storia 4 della 7m. Scrivi in STATUS.md e in docs/PIANO.md che cosa hai spostato. **Restano sempre nella 7d:** la contabile del punto 1, l'IBAN con la base della verifica, «Dove pagare», e il foglio che torna da consegnare se il conto cambia.
- **Restano fuori,** ognuno con il suo posto in docs/PIANO.md: «Bonifici attesi» (pezzo 9: Sara cerca per nome), «Ricevuto» (7e), la contabile di Luca (7h), la pagina dell'agenzia e chi può cambiare un IBAN (7-bis), il cambio di dove si paga a una casa attiva, un inquilino in più a una casa attiva e «Dove si paga» per una società inquilina (17-bis); un messaggio quando il conto cambia non si fa (scelta L). Se leggendo il codice trovi che una parte rimandata serve prima, fermati e scrivi perché. Se rimandi altro, scrivilo in docs/PIANO.md nel pezzo che lo riceve.
- Solo IBAN inventati, anche nelle prove e nelle schermate: con le cifre di controllo giuste ma di una banca che non esiste. Le migrazioni non toccano i dati che ci sono.
- **Velocità:** prima gli IBAN, con qualche cambio, nei dati grandi, se no il controllo è verde senza guardare niente. Nessun limite e nessun tetto di richieste alzato; la casa di chi entra legge già tanto, e l'IBAN deve stare nelle sue letture di adesso. Se una pagina non ci sta, fermati su quel punto e scrivilo.
- Le pagine nuove o cambiate, e il foglio da stampare, con `ui-ux-breccia` (B, poi A) e le schermate in `docs/schermate/7d/`. Revisione OCR prima del commit finale, `sentry-security-review`, poi una **rilettura indipendente dell'ultima versione**, comprese le correzioni nate dalla revisione OCR, da un lettore a cui non dici le tue conclusioni e che guarda prima di tutto **chi legge che cosa**. *ultracode è consigliato:* cambiano chi apre un file e due regole del database.
- Nessuna domanda: vale la risposta che consiglieresti, segnata «da confermare» con motivo e alternative (autorizzazione dell'utente del 25/12/2026, fino alla fine del pezzo 7). Se serve una scelta non reversibile, fermati e scrivilo. Nessun account, servizio reale o messaggio vero; solo dati inventati.

Chiudi aggiornando STATUS.md e START_HERE.md, con il messaggio per la sessione 7e «Marta ha ricevuto» (con tutta la riga 7e del ticket e le voci del 26/12/2026 della riga 7 di docs/PIANO.md: «Ricevuto» in «Da fare» dal giorno dopo la scadenza anche senza contabile; con la stessa cifra «Sono altri soldi» guarda anche i giorni in cui sono stati scritti, per Sara e per Marta, prova rossa prima). Poi fai commit e push sul branch della sessione e crea o aggiorna la PR. Uniscila quando tutti i controlli di GitHub sono verdi e non restano difetti critici o alti.

---

## Percorso 3: architettura

Il 9/12/2026 è finita la pagina «Connetto, percorso 3» ([ticket della terza sessione](.scratch/percorso-3-bollette/issues/24-pagina-pacchetto-indice-libero.md)): https://claude.ai/artifact/3mUS7cfbMUBwDK9Xn784Ts (privata, solo dati inventati). Ha le dodici tappe della storia «Le bollette di Sara», «Fuori dalla storia» e il caso Libero (82 schermate e 87 situazioni), l'indice «Per argomento», «Cosa resta aperto» al 9/12/2026 e il «Modo prudente»; è controllata con i dati peggiori e per WCAG 2.2 AA ([DESIGN.md](DESIGN.md), «Bollette dell'inquilino: pacchetto per il controllo B (percorso 3)»). **È pronta per il controllo B, che aspetta l'architettura del percorso 3.** L'architettura oggi è nebbia della mappa («Non ancora specificato»): questa sessione la trasforma in ticket. Va avanti **in parallelo** alla costruzione, in un'altra sessione (scelta dell'utente del 9/12/2026); il piano del percorso 3 va confermato prima della fine del pezzo 17. **Prima di aprirla** serve la risposta alla domanda sull'ordine delle bollette (STATUS.md, «Domande aperte», 26/12/2026). Messaggio:

/wayfinder .scratch/percorso-3-bollette/map.md — trasformare in ticket la nebbia «Architettura del percorso 3»

Leggi AGENTS.md, STATUS.md (solo il primo punto di ripresa) e la mappa, con la voce «Architettura del percorso 3» in «Non ancora specificato» e le righe di «Decisioni finora» che la toccano; in ARCHITECTURE.md «Cosa chiede il percorso 3 alle fondamenta», «Dati e permessi», «Servizi esterni: email, SMS e ISTAT» e «Documenti, foto e ricevute»; in PRODUCT.md la specifica del percorso 3 (§10.11–§10.15) solo dove serve. Leggi a pezzi. Il repository è pulito per scelta: non cercare né riusare codice, design o decisioni di tentativi precedenti.

- Fai il lavoro di «Chart the map» di Wayfinder solo per questa nebbia: le domande dell'architettura, ciascuna grande al massimo una sessione, come ticket della mappa (prima i ticket, poi i blocchi fra loro e verso il controllo B); quello che non sai ancora formulare resta nella nebbia. Non risolvere nessun ticket in questa sessione, salvo i ticket `research`, che puoi far partire con la skill `research` (risultati nel branch di lavoro, non in branch remoti a parte).
- Le domande una alla volta, direttamente in chat, in parole semplici, con un esempio con dati inventati, cosa comporta ogni opzione e la raccomandazione; nessuna pagina interattiva salvo che la chieda io. Le mie risposte non si simulano.
- Nessun codice applicativo, account, servizio reale o messaggio. Il percorso 1 non si riapre: se l'architettura del percorso 3 chiede di cambiare una decisione confermata, portamela come conflitto.

Chiudi aggiornando la mappa, STATUS.md e START_HERE.md, poi fai commit e push sul branch della sessione e crea o aggiorna la PR.

**Poi:** i ticket dell'architettura, uno per sessione; con l'architettura pronta, il controllo B del percorso 3 sulla pagina e sull'architettura insieme.

---

## Registrazione 25 del collaboratore di ƎE: cosa riprendere

Mappa [Registrazione 25](.scratch/proposte-collaboratore-20-dicembre/map.md), chiusa il 20/12/2026 con tre decisioni dell'utente (PRODUCT.md §12, 20/12/2026). Il pezzo 2 non cambia.

- **Dopo la fine del pezzo 2 (2d), prima del pezzo 3:** il pezzo nuovo 2-bis «La casa di una società» (§10.2, §10.7). Revisione e storie fatte il 20/12/2026, 2-bis a costruita il 20/12/2026, 2-bis b, 2-bis c e la fine del pezzo (2-bis d) il 21/12/2026. Ha esteso il guardiano della 1.5 e la pagina della persona della 2a.
- **Prima del pezzo 5** (ricevuta): una ricerca sulle fonti ufficiali, un file in docs/ricerca/, sul canone di una società locatrice (fattura o ricevuta di ƎE, registrazione, bollo) e il parere di un commercialista (§10.10). La ricerca si può fare quando si vuole, in una sessione breve in parallelo.
- **Revisioni dei pezzi 3, 4, 5 e 17:** incarico e adesione firmati dal rappresentante (pezzo 3: è nel messaggio in cima, «Costruzione: revisione del pezzo 3»); tessera e forma con cui Connetto scrive a una società; documento del canone; fine della locazione. **Percorso 3** (architettura e controllo B): utenze e spazio delle bollette di un inquilino società.
- **Al collaboratore di ƎE**, quando l'utente lo sente (nessun messaggio parte da qui): i fatti di PRODUCT.md §10.10 del 20/12/2026 (case di società, chi fattura la quota, programmi e modo di lavorare di amministratori e tecnici).
- **Quando arrivano le risposte su programmi e modo di lavorare:** l'utente valuta se anticipare lo studio sugli amministratori o un pannello dei tecnici. Sarebbe una nuova decisione: oggi lo studio è dopo il pilota (19/12/2026) e i tecnici entrano con il percorso 2 (D5).
- **Specifica del percorso 2:** la schermata del tecnico è fissa per mestiere, uguale per tutti, disegnata partendo da come lavorano oggi (§5.9, 20/12/2026).

Il messaggio per la revisione del pezzo 3 è in cima, in «Costruzione: revisione del pezzo 3 «In agenzia con la proprietaria»», con le voci di questa registrazione che lo riguardano.

---

## Nota del collaboratore di ƎE del 16/12/2026: cosa riprendere

Mappa [Amministratori di condominio](.scratch/proposte-collaboratore-16-dicembre/map.md), chiusa il 20/12/2026 con cinque decisioni dell'utente (PRODUCT.md §12, 19 e 20/12/2026). Non c'è una sessione da aprire apposta: le decisioni si portano nelle sessioni che le toccano.

- **Revisione del pezzo 12** («Documenti, scadenze e foto»): il regolamento di condominio come documento facoltativo con la riga «se c'è» (§10.2, §10.7); la scadenza «Comunicazione della registrazione all'amministratore» e il recapito dell'amministratore (§10.4, §10.7); il tipo di file della foto del contatore (§10.13). Lì si aggiorna anche la riga del pezzo in docs/PIANO.md.
- **Revisione del pezzo 17** («La fine della locazione»): la foto facoltativa accanto alle letture d'uscita (§10.13).
- **Architettura e controllo B del percorso 3:** l'[utenza del condominio](GLOSSARY.md) e la foto del contatore con «Dove si trova» (§10.13; DESIGN.md, «Utenza del condominio» e «La pagina di un'utenza»). La pagina del pacchetto del percorso 3 non le mostra ancora: aggiungerle prima del controllo B.
- **Al collaboratore di ƎE**, quando l'utente lo sente (nessun messaggio parte da qui): i fatti di PRODUCT.md §10.10 del 19 e 20/12/2026.
- **Dopo il pilota:** lo studio sugli amministratori (§5.9, §12 del 19/12/2026), insieme alle altre agenzie.

---

## Proposte del collaboratore di ƎE: le decisioni

Il 29/11/2026 sono fatte e chiuse le **quattro ricerche** della mappa [Proposte del collaboratore di ƎE del 28/11/2026](.scratch/proposte-collaboratore-28-novembre/map.md) (utenze e cambio fornitore, bollette al tabaccaio, visita e avvisi, deposito e investimenti): fatti, deduzioni e domande per i professionisti sono nei ticket e in docs/ricerca/. Ora sono sul fronte tutti i ticket di decisione; «Velocità con molti utenti» è chiuso il 30/11/2026; il prossimo passo del piano è il «Riepilogo del piano e conferma» (messaggio «Passo 8» qui sopra). Quando si vuole riprendere la mappa, messaggio per il primo ticket del fronte:

/wayfinder .scratch/proposte-collaboratore-28-novembre/map.md — ticket «Prezzi di inquilino e proprietario: cosa portare nel ticket del prezzo» (.scratch/proposte-collaboratore-28-novembre/issues/05-prezzi-inquilino-proprietario.md)

Leggi AGENTS.md, STATUS.md (solo il primo punto di ripresa), la mappa (Destinazione, Note, Decisioni finora) e il ticket; la restituzione della conversazione solo nei punti 10–13; in PRODUCT.md solo le voci che il ticket cita. Il repository è pulito per scelta: non cercare né riusare codice o decisioni di tentativi precedenti.

- Rivendica il ticket (`Status: claimed`) e lavora solo su quello, con `grilling`, `domain-modeling` e `ux-strategy`. Per ogni proposta: il bisogno vero e di chi è, cosa è già deciso, poche alternative reali (non aggiungere nulla, una forma minima, la proposta migliorata, una soluzione diversa e migliore), la raccomandazione e l'esito proposto.
- Una decisione alla volta, in parole semplici, con la raccomandazione. Domande in chat, anche le più complesse, con esempi concreti e dati inventati; nessuna pagina interattiva salvo che la chieda io (AGENTS.md, 30/11/2026).
- Se un esito tocca il percorso 1, dimmelo prima: riapre il controllo B. Nessun account, contatto o messaggio; niente codice applicativo.

Registra un commento nel ticket «Prezzo e condizioni dell'adesione», le decisioni nel ticket e nella mappa (Decisioni finora) e, se cambia una decisione, PRODUCT.md §12 con data e motivo. Chiudi la sessione aggiornando STATUS.md e START_HERE.md, poi fai commit e push sul branch della sessione e crea o aggiorna la PR.

---

**In pausa: la vista 3D su una planimetria vera.** La prova con piante inventate è chiusa (stile isometrico, arredi d'esempio con l'interruttore). La vista entra nella prima versione solo se regge su una planimetria vera. L'utente chiede una piantina al collaboratore di ƎE (25/10/2026). Deve essere di una casa dei fondatori o del collaboratore, con il consenso scritto; mai quella di un cliente. Quando la planimetria c'è, caricala nella sessione con questo messaggio:

/wayfinder .scratch/controllo-a/map.md — ticket «Prova: la vista 3D su una planimetria vera dei fondatori» (.scratch/controllo-a/issues/17-prova-planimetria-fondatori.md): allego la planimetria; il consenso scritto dei fondatori c'è.

Leggi AGENTS.md, STATUS.md, la mappa (sezione «Dopo la destinazione») e il ticket, poi in PRODUCT.md §12 le righe «Vista 3D indicativa» (23, 24 e 25/10/2026) e in DESIGN.md «Vista 3D indicativa (stile)». Il repository è pulito per scelta: non cercare, consultare o riusare repository, codice o decisioni di tentativi precedenti.

- Rivendica il ticket (`Status: claimed`) e lavora solo su questo, con la skill `prototype`. Il codice delle prove precedenti si recupera con lo strumento Artifact, azione «read»:
  - la lettura dalla prima versione, https://claude.ai/artifact/Uwav9qpKCBQNkSskEWF5nZ;
  - la vista dalla terza, https://claude.ai/artifact/C2aRNbV3h59zmdQKs8z93q.
- La planimetria si lavora solo nella sessione: niente repository, commit o pagine pubblicate con la planimetria o con dati che la riconoscono; niente servizi esterni. Nel ticket solo metodo, numeri ed esito.
- Mostrami il risultato (ricalco, automatico, controlli e vista isometrica) e portami la decisione in parole semplici: la vista entra o no nella prima versione.

Chiudi la sessione aggiornando STATUS.md e START_HERE.md, poi fai commit e push sul branch della sessione e crea o aggiorna la PR.

---

## Solo se l'utente lo chiede: rifinitura dello spazio dell'operatore

Le regole della rifinitura valgono per proprietari e inquilini; lo spazio dell'operatore resta com'era. Per rivederlo, prima si apre un ticket nella mappa (è nel «Non ancora specificato»). Messaggio:

/wayfinder .scratch/design-percorso-1/map.md — apri e lavora un ticket «Rifinitura dello spazio dell'operatore» dal «Non ancora specificato».

Leggi AGENTS.md, STATUS.md, la mappa e, in DESIGN.md, «Indicazioni dell'utente», «Spazio dell'operatore (percorso 1)» e «Rifinitura delle schermate interne (percorso 1)». Il repository è pulito per scelta: non cercare, consultare o riusare repository, codice, design o decisioni di tentativi precedenti.

- Crea il ticket (tipo `prototype`), rivendicalo e lavora solo su quello, con le skill `prototype` (ramo UI) e `grilling`.
- Leggi con lo strumento Artifact il prototipo dell'operatore (https://claude.ai/artifact/8uYkEqTXrp27KWmc698JK9) e quello della rifinitura (https://claude.ai/artifact/9CQ4BtLZxYXJRBKiEfpZGj). Prima e dopo dietro un selettore, partendo dalla coda e da «Al banco».
- Le scelte me le fai una alla volta, in parole semplici, con una raccomandazione motivata. Un cambio delle regole già approvate va in DESIGN.md come cambiato, non cancellato.
- Prototipo usa e getta, fuori dal repository, solo dati inventati. Controllalo nel browser a 360, 390, 768, 900, 1024, 1180 e 1366 px, ricaricando la pagina per ogni schermata.

Chiudi la sessione aggiornando STATUS.md e START_HERE.md, poi fai commit e push sul branch della sessione e crea o aggiorna la PR.

---

## Quando arriva il parere sul nome Connetto

Incollare questo messaggio e aggiungere l'esito subito sotto, in parole proprie (senza costi né dati del professionista):

/wayfinder .scratch/design-percorso-1/map.md — ticket «Parere di un consulente in marchi sul nome Connetto» (.scratch/design-percorso-1/issues/08-parere-nome-connetto.md): l'esito del parere è in fondo a questo messaggio.

Leggi AGENTS.md, STATUS.md, la mappa, il ticket e docs/ricerca/nome-connetto.md. Il repository è pulito per scelta: non cercare, consultare o riusare repository, codice, design o decisioni di tentativi precedenti.

- Rivendica il ticket (`Status: claimed`), registra l'esito in sintesi e chiudilo.
- Dal 12/11/2026 il sito di ƎE non pubblica nome e simbolo di Connetto prima di questo parere (ticket «Integrazione con il sito di ƎE», decisione 7): con l'esito aggiungi una voce in cima a docs/consegne-al-sito.md che dica al sito se può usarli.
- Se il parere chiede di cambiare il nome o di usarne una forma diversa, le scelte me le fai una alla volta, in parole semplici, con una raccomandazione motivata; per i nomi candidati fai prima la stessa ricerca preliminare (skill `research`). Nessuna registrazione di domini o marchi.
- Se il nome resta, riprendi con la skill `logo-design` la preferenza provvisoria per la scritta (DESIGN.md, «Identità», 13/11/2026): disegno a contorni, prove a 14 px e la mia conferma; se il nome cambia, la preferenza decade. **Questo giro si fa solo in locale** (AGENTS.md, regola del 13/11/2026): se la sessione è nel cloud, registra l'esito del parere e fermati prima della scritta.
- Aggiorna PRODUCT.md §1 e §12, DESIGN.md e la mappa.

Chiudi la sessione aggiornando STATUS.md e START_HERE.md, poi fai commit e push sul branch della sessione e crea o aggiorna la PR.

Esito del parere:

---

## In pausa: Prova su iPhone

Messa da parte dall'utente il 24/10/2026 («ci penseremo poi»). Il ticket è rivendicato e la pagina di prova è pubblicata: https://claude.ai/artifact/5ousKXbFpFsGqd5mrtcH7t. L'elenco dei controlli è nel ticket, sotto «Commenti». Per scelta dell'utente (24/10/2026) bastano i controlli in Safari: schede in basso, colore in alto, schermata Home e gesto dal bordo si verificano sulla prima versione della piattaforma. Fatti i controlli rimasti, incollare:

/wayfinder .scratch/design-percorso-1/map.md — ticket «Prova su iPhone: la piattaforma aggiunta alla schermata Home» (.scratch/design-percorso-1/issues/06-prova-iphone-schermata-home.md): cosa ho visto, la versione di iOS e il testo della diagnosi sono in fondo a questo messaggio.

Leggi AGENTS.md, STATUS.md, la mappa e il ticket, poi docs/ricerca/hig-web.md (§15 e §17) e, in DESIGN.md, «Accesso, tessera e situazioni comuni (percorso 1)» («Dalla schermata Home») e «Rifinitura delle schermate interne (percorso 1)». Il repository è pulito per scelta: non cercare, consultare o riusare repository, codice, design o decisioni di tentativi precedenti.

- Registra l'esito nel ticket, punto per punto, distinguendo ciò che dipende dalla cornice di claude.ai da ciò che dipende dalla pagina (la diagnosi dice se la pagina era in una cornice). Aggiorna §17 della ricerca con ciò che è verificato.
- Le correzioni che ne escono me le porti una alla volta, in parole semplici, con una raccomandazione motivata e le conseguenze di ogni opzione. Un cambio delle regole già approvate va in DESIGN.md come cambiato, non cancellato. Se per i punti legati alla cornice serve un indirizzo tutto della pagina, chiedimelo: è un servizio esterno.
- Lavora con la skill `mobile-native`; per le scelte, `grilling`. Se rifai la pagina, controllala a 360, 390, 768, 900, 1024, 1180 e 1366 px, in chiaro e in scuro, ricaricando per ogni schermata. Nessun SMS vero, nessun account o servizio reale senza la mia autorizzazione.

Chiudi la sessione aggiornando STATUS.md e START_HERE.md, poi fai commit e push sul branch della sessione e crea o aggiorna la PR.

Cosa ho visto, versione di iOS e diagnosi:

---

## Quando arrivano i chiarimenti di ƎE

I chiarimenti sono nel ticket [Fatti dall'agenzia ƎE](.scratch/controllo-a/issues/06-fatti-agenzia.md), sotto «Commenti (Comments)», dal titolo «Chiarimenti per ƎE» fino alla domanda 6: vanno mandati al collaboratore. Quando tornano, incollare questo messaggio e aggiungere le risposte subito sotto:

/wayfinder .scratch/controllo-a/map.md — chiarimenti del ticket chiuso «Fatti dall'agenzia ƎE» (.scratch/controllo-a/issues/06-fatti-agenzia.md): le risposte di ƎE sono in fondo a questo messaggio.

Leggi AGENTS.md, STATUS.md, la mappa `.scratch/controllo-a/map.md` e il ticket; i chiarimenti sono in fondo, sotto «Commenti (Comments)». Il repository è pulito per scelta: non cercare, consultare o riusare repository, codice o decisioni di tentativi precedenti.

- Abbina ogni risposta al numero del chiarimento; se non si capisce a quale appartiene, chiedimelo invece di supporre.
- Registrale sotto «Risposta (Answer)», in una parte «Chiarimenti», senza riaprire il ticket: solo forma aggregata, un numero di 1 o 2 che fa riconoscere qualcuno diventa «meno di 3», niente allegati nel repository.
- Ripeti i controlli dei punti che toccano, compresi quelli «Da ricontrollare» nella risposta del ticket chiuso «Specifica del percorso 1» (.scratch/controllo-a/issues/09-specifica-percorso-1.md), e aggiorna le note nei ticket aperti che li aspettano (Prezzo e condizioni dell'adesione). Un contrasto con PRODUCT.md §10 o §12 me lo dici in parole semplici. Le decisioni non si prendono qui.
- Non scrivere codice applicativo, non scegliere lo stack, non disegnare schermate.

Chiudi la sessione aggiornando STATUS.md e START_HERE.md, poi fai commit e push sul branch della sessione e crea o aggiorna la PR.

Risposte di ƎE ai chiarimenti:

---

## Quando si vuole: Prezzo e condizioni dell'adesione

Non blocca il design; va chiuso prima del pilota. Messaggio:

/wayfinder .scratch/controllo-a/map.md — ticket «Prezzo e condizioni dell'adesione» (.scratch/controllo-a/issues/10-prezzo-condizioni-adesione.md)

Leggi AGENTS.md, STATUS.md, la mappa `.scratch/controllo-a/map.md` e il ticket, compresi i «Commenti (Comments)». Poi, solo per le parti che servono, PRODUCT.md §6 e §12 e docs/ricerca/mercato.md. Il repository è pulito per scelta: non cercare, consultare o riusare repository, codice o decisioni di tentativi precedenti.

- Rivendica il ticket (`Status: claimed`) prima di lavorare. Lavora solo su questo ticket, con le skill `grilling` e `domain-modeling`.
- Le decisioni (prezzo e periodicità, cosa include, rapporto con il compenso di gestione e trattenuta dal canone) chiedimele una alla volta, in parole semplici, con una raccomandazione motivata e le conseguenze di ogni opzione.
- Registra le decisioni in PRODUCT.md §12 e aggiorna §6. Non scrivere codice applicativo, non scegliere lo stack, non disegnare schermate.

Chiudi la sessione aggiornando STATUS.md e START_HERE.md, poi fai commit e push sul branch della sessione e crea o aggiorna la PR.

---

## In alternativa: Prova sulle bollette

Resta libera, richiede fondatori e personale di ƎE volontari e non blocca il design del percorso 1. Serve alla mappa [Percorso 3: le bollette dell'inquilino](.scratch/percorso-3-bollette/map.md) prima di promettere l'automatismo: finché non è chiusa, la specifica lo scrive «da confermare con la prova» e, se manca alla fine del percorso 1, il pilota parte in «modo prudente» (PRODUCT.md, introduzione alla specifica del percorso 3, 5/12/2026). Meglio farla appena ci sono i volontari, se possibile prima dell'architettura del percorso 3. Messaggio:

/wayfinder .scratch/controllo-a/map.md — ticket «Prova sulle bollette» (.scratch/controllo-a/issues/08-prova-bollette.md)

Leggi AGENTS.md, STATUS.md, la mappa `.scratch/controllo-a/map.md` e il ticket, poi la decisione «Prova sulle bollette con bollette reali» in PRODUCT.md §12 e, solo per le parti che servono, docs/ricerca/bollette.md §4 e docs/ricerca/privacy-dati.md sezione 10 (punto sulla prova). Il repository è pulito per scelta: non cercare, consultare o riusare repository, codice o decisioni di tentativi precedenti.

- Rivendica il ticket (`Status: claimed`) prima di lavorare. Lavora solo su questo ticket.
- Come prima cosa chiedimi di confermare cosa si oscura nelle bollette dei volontari (proposta del ticket: anche codice cliente, POD o PDR, IBAN e QR; lettura del QR su avvisi inventati; consenso scritto dei volontari). Una domanda alla volta, in parole semplici, con una raccomandazione motivata e le conseguenze di ogni opzione.
- Poi prepara l'elenco da compilare per il conteggio (parte 1) e il testo del consenso per i volontari, pronti da copiare. Nessun dato personale nel repository: solo conteggi e metodo, in una sezione nuova di docs/ricerca/bollette.md.
- La misura della lettura (parte 3) si fa solo quando i volontari hanno caricato le bollette oscurate nella sessione; se non ci sono, il ticket resta `claimed` e lo annoti sotto «Commenti (Comments)».
- Non scrivere codice applicativo, non scegliere lo stack, non disegnare schermate. La prova della parte 3, se si fa, è usa e getta (skill `prototype`) e non resta nel repository.

Chiudi la sessione aggiornando STATUS.md e START_HERE.md con il messaggio per la sessione successiva, poi fai commit e push sul branch della sessione e crea o aggiorna la PR.

---

## Quando arrivano i preventivi delle tessere

La richiesta è pronta nel ticket [Ricerca: tessere fisiche](.scratch/controllo-a/issues/12-ricerca-tessere-fisiche.md), sotto «Richiesta di preventivo»; la manda l'utente o ƎE. Quando arrivano le risposte, incollare questo messaggio con le risposte in sintesi (senza dati del fornitore che non servono):

/wayfinder .scratch/controllo-a/map.md — preventivi delle tessere fisiche, ticket chiuso «Ricerca: tessere fisiche, fornitori, personalizzazione, ordini e spedizioni» (.scratch/controllo-a/issues/12-ricerca-tessere-fisiche.md): le risposte dei fornitori sono in fondo a questo messaggio.

Leggi AGENTS.md, STATUS.md, il ticket, docs/ricerca/tessere.md e docs/ricerca/tessera-contactless.md (sezione 5) e in PRODUCT.md §12 la riga «Tessera fisica nel pilota». Il repository è pulito per scelta: non cercare, consultare o riusare repository, codice o decisioni di tentativi precedenti.

- Confronta i preventivi con i requisiti della richiesta (chip DESFire EV3 originale, lamine arancione e rame e antenna, codice da file, chiavi, campione) e segnala cosa manca.
- Dal 26/11/2026 la richiesta copre i due modelli: arancione con lamina arancione e verde bosco con lamina rame, opachi (DESIGN.md, «Tessera fisica di chi possiede una casa (percorso 1)»). Controlla che i fornitori abbiano le due lamine e che sul campione il codice si legga sui due fondi; la divisione delle quantità fra i due modelli è un dato mancante, non inventarla.
- Portami una alla volta, con una raccomandazione: fornitore, quantità (era consigliato 250), lamina o plastica a colore fisso se la lamina costa troppo, campione da ordinare. Nessun ordine o pagamento senza la mia autorizzazione esplicita.
- Registra le decisioni in PRODUCT.md §12 e nel ticket.

Chiudi la sessione aggiornando STATUS.md e START_HERE.md, poi fai commit e push sul branch della sessione e crea o aggiorna la PR.

Risposte dei fornitori:

---

**Riprendere in generale:** «Leggi AGENTS.md e STATUS.md e riprendi dal prossimo passo indicato».
