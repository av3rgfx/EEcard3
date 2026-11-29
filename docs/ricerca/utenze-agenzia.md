# Utenze attivate dall'agenzia e cambio di fornitore

Ricerca del 29 novembre 2026, svolta da un sub-agente su fonti primarie, con la data di lettura per ogni fonte. Risponde al ticket [Ricerca: utenze attivate dall'agenzia e cambio di fornitore](../../.scratch/proposte-collaboratore-28-novembre/issues/01-ricerca-utenze-cambio-fornitore.md). Non è un parere legale.

Vincoli già decisi ([PRODUCT.md](../../PRODUCT.md)):
- le deleghe hanno destinatario, durata e revoca (§7.2); solo dati inventati finché l'utente non autorizza altro (§7.12);
- la piattaforma non sostituisce i professionisti e nella prima versione non tocca il denaro (§9);
- lo **spazio delle bollette** non lo vede mai l'operatore di ƎE (§10.7); ƎE si impegna per iscritto a non guardarlo (§12, 20/10/2026);
- ƎE risponde di tutti i dati del pilota con un'informativa sola (§12, 20/10/2026).
Per l'arrivo delle bollette si rimanda a [bollette.md](bollette.md); per ruoli e informative a [privacy-dati.md](privacy-dati.md).

Legenda: **Fonte** = ciò che dice la fonte; **Inferenza** = ciò che ne deduce il sub-agente; **Da verificare** = non confermato.

## In breve

- Voltura e subentro si chiedono al **venditore** (luce, gas) o al **gestore** (acqua), «secondo le modalità» che ciascuno prevede. Chi chiede deve dimostrare un **titolo sulla casa**, anche con autocertificazione; senza, l'atto è nullo (**Fonte**: ARERA; d.l. 47/2014, art. 5). Per l'inquilino il titolo è il contratto di locazione (**Inferenza**).
- Nessuna regola ARERA trovata su **chi può presentare la richiesta per conto del cliente**: la delega dipende dal venditore e dalle regole generali della rappresentanza (**Da verificare**, parere).
- Con la bolletta digitale nel mercato libero, il venditore la manda **agli indirizzi indicati dal cliente a tale scopo** (**Fonte**: ARERA, 315/2024, Allegato A, art. 14.2). L'[indirizzo per le bollette](../../GLOSSARY.md) si può quindi indicare, ma deve sceglierlo l'inquilino (**Inferenza**).
- Per **cambiare fornitore** basta firmare il nuovo contratto: switching e recesso dal vecchio li fa il nuovo venditore, senza costi per il cliente. Per la luce, **dal 1° dicembre 2026** il cambio può decorrere da un giorno lavorativo per i domestici non morosi (**Fonte**: ARERA). Contratti a distanza o fuori dai locali: ripensamento in **14 giorni** (30 dopo visite non richieste).
- Esistono strumenti **pubblici e gratuiti**: il Portale Offerte, il Portale Consumi e lo Sportello per il consumatore (**Fonte**: ARERA, Acquirente Unico). Nessuna fonte letta vieta di indicarli (**Inferenza**).
- Le regole di vendita (riconoscibilità, scheda sintetica, ripensamento) vincolano i venditori e il loro personale «incaricato **a qualunque titolo**» (**Fonte**: Codice di condotta commerciale, art. 8). Se ƎE ricevesse compensi da un fornitore, diventerebbe con buona probabilità un suo intermediario, con obblighi di trasparenza; per il mediatore la legge vieta di operare in conflitto di interessi (**Inferenza** su **Fonte**: Codice del consumo; l. 39/1989).
- Passare i dati al fornitore **su richiesta dell'inquilino** per la sua utenza ha una base plausibile nelle misure precontrattuali (GDPR art. 6.1.b). Passarli per farsi proporre offerte richiede il consenso (**Inferenza**; il Garante lo afferma per le offerte nelle chiamate).

## 1. Attivazione, voltura e subentro

| Pratica | Cos'è | A chi si chiede | Tempi (**Fonte**: ARERA) |
| --- | --- | --- | --- |
| **Voltura luce** | Cambio di intestatario senza interruzione | Venditore attuale, o il nuovo se si cambia insieme | Accettazione entro 3 giorni lavorativi, registrazione in altri 2; di norma 5 giorni lavorativi |
| **Subentro luce** | Riattivazione di un contatore disattivato | Venditore scelto, che passa la richiesta al distributore entro 2 giorni lavorativi | Attivazione entro 5 giorni lavorativi, altrimenti indennizzo automatico |
| **Voltura gas** | Come per la luce | Venditore attuale | Pagina dei tempi non letta |
| **Subentro gas** | Come per la luce | Venditore scelto | 10 giorni lavorativi; se l'impianto è stato modificato servono i documenti di sicurezza (verifica 47 € netti); il distributore addebita 30 € al venditore fino alla classe G6 |
| **Voltura acqua** | Nuovo contratto con chi entra | Gestore locale | Nuovo contratto, deposito cauzionale, spese; **autolettura** alla richiesta (RQSII, art. 15, testo 2015) |
| **Subentro acqua** | Riattivazione | Gestore locale | 5 giorni lavorativi, altrimenti indennizzo di 30 € |

**Dati e documenti.**
- **Fonte.** Per tutte le pratiche serve un titolo di «proprietà, regolare possesso o regolare detenzione», anche con autocertificazione (ARERA, pagine su luce, gas, acqua). Il d.l. 47/2014, art. 5, rende nulli gli atti di allacciamento senza dati identificativi del richiedente e titolo; il titolo si prova con originale, copia autentica o dichiarazione sostitutiva (art. 47, d.P.R. 445/2000).
- **Fonte.** Il contratto di fornitura contiene almeno identità e indirizzo delle parti, indirizzo della fornitura e, per la luce, l'**indirizzo elettronico** (Codice di condotta commerciale, art. 11.1.a). Per la voltura luce il venditore comunica al Sistema informativo integrato il **POD** e i dati identificativi del cliente (398/2014, Allegato A).
- **Da verificare.** Documento d'identità, codice fiscale, PDR, IBAN e copia del contratto d'affitto li chiedono i singoli venditori nelle proprie modalità: non letti.

**Chi può chiedere per l'inquilino.**
- **Fonte.** Le pagine ARERA rimandano alle «modalità previste dal venditore» e non parlano di deleghe. Per i contratti al telefono il cliente è vincolato solo dopo la firma o l'accettazione su supporto durevole (Codice di condotta, art. 12.1bis; Codice del consumo, art. 51, c. 6).
- **Inferenza.** Due strade: ƎE prepara la richiesta e l'inquilino la firma e la invia; oppure ƎE agisce con una delega scritta dell'inquilino, nella forma che il venditore accetta. In entrambe l'autocertificazione del titolo la rende l'inquilino.

**Bolletta per email.**
- **Fonte.** Nel mercato libero le modalità di recapito sono nel contratto; con la bolletta digitale il recapito per email o messaggio avviene «a indirizzi o dettagli di recapito indicati dal cliente finale a tale scopo» (315/2024, Allegato A, valido dal 1° luglio 2025, art. 14.2–14.3). Il recapito può essere il PDF allegato **oppure un link** al portale del venditore, valido almeno 5 anni (stesso Allegato, definizioni).
- **Da verificare.** Regole sul recapito digitale delle bollette dell'acqua: non lette.

## 2. Cambio di fornitore

| Tema | **Fonte** |
| --- | --- |
| Cosa fa il cliente | Basta stipulare il nuovo contratto; il nuovo venditore avvia lo switching e gestisce il recesso dal vecchio (ARERA, gas) |
| Costi | Nessun costo per il cambio; possibili imposta di bollo e deposito, se previsto dal contratto (ARERA; 302/2016, art. 6) |
| Tempi luce | Dal 1° dicembre 2026 (58/2026/R/eel): la richiesta la presenta il nuovo venditore, dopo un controllo preliminare che si fa solo a contratto firmato; decorrenza in qualsiasi giorno, da 1 giorno lavorativo se il cliente è domestico, il punto non è sospeso e non ci sono morosità attive, altrimenti da 10 giorni lavorativi. Fino al 30 novembre valeva il primo del mese |
| Tempi gas | Primo giorno del mese, se la procedura parte entro il 10 del mese precedente: da uno a due mesi (ARERA) |
| Ripensamento | Contratti a distanza o fuori dai locali del venditore: 14 giorni senza oneri, 30 dopo visite non richieste o escursioni (Codice di condotta, art. 12.4). L'avvio prima della scadenza va chiesto espressamente (art. 9.5) |
| Futuro | ARERA prevede che il controllo preliminare possa richiedere in seguito un'azione del cliente nella sua area privata del Portale Offerte (58/2026, motivazioni) |

**Strumenti pubblici e neutrali** (**Fonte**):
- **Portale Offerte** (ilportaleofferte.it): confronta gratis le offerte di luce e gas per famiglie e piccole imprese; lo gestisce Acquirente Unico su incarico di ARERA (l. 124/2017), che lo definisce «gratuito, terzo e trasparente». Il sito non era leggibile da qui (errore 403).
- **Portale Consumi** (consumienergia.it): con SPID il cliente vede consumi fino a 36 mesi e le informazioni tecniche e contrattuali delle sue forniture; l'accesso di terzi autorizzati è fra le evoluzioni previste.
- **Sportello per il consumatore Energia e Ambiente**: numero verde 800.166.654; il servizio Smart Info dice chi è il venditore attuale.
- **Fine della tutela**: per la luce i domestici non vulnerabili senza venditore sono nel Servizio a tutele graduali fino al 31 marzo 2027; per il gas la tutela dal 2024 resta solo ai vulnerabili.

## 3. Un'agenzia che attiva utenze o indirizza verso fornitori

- **Fonte (ARERA).** I venditori assicurano la riconoscibilità del personale «incaricato a qualunque titolo» di promuovere offerte e concludere contratti. Fuori dagli uffici del venditore, il personale mostra un documento con «agente di vendita», il nome del venditore e un suo telefono, e dice che lo scopo è commerciale **prima** di chiedere dati (Codice di condotta, art. 8, testo valido dal 1° novembre 2026). Prima del contratto si consegna la scheda sintetica (art. 9.2), dove l'agente compila e firma il riquadro «Operatore commerciale» (art. 22).
- **Fonte (Ministero).** L'Elenco dei venditori di energia elettrica è il titolo abilitativo delle **imprese di vendita** (l. 124/2017, c. 80–82; d.m. 164/2022). Non è stato trovato un elenco degli agenti (**Da verificare**).
- **Fonte (Codice del consumo).** È professionista anche il suo «intermediario» (art. 3) e chi agisce «in nome o per conto» di un professionista (art. 18). Omettere l'intento commerciale, quando non è evidente dal contesto, è un'omissione ingannevole (art. 22, c. 2). Dal 19 giugno 2026 sono vietate le chiamate e i messaggi commerciali per contratti di luce e gas ai domestici, salvo richiesta o consenso specifico; i contratti conclusi violando la regola sono nulli (art. 51, c. 8-bis e 8-ter, testo su Normattiva).
- **Fonte (l. 39/1989, art. 5, c. 3).** L'attività di mediazione è incompatibile con la vendita o promozione di beni dello stesso settore e con le «situazioni di conflitto di interessi».

| Come lavora ƎE | Cosa ne deriva (**Inferenza**) |
| --- | --- |
| **A. Documenti pronti**, l'inquilino sceglie e invia | Non è vendita: ƎE mette in ordine dati e documenti dell'inquilino. È la forma meno regolata |
| **B. Pratica fatta da ƎE** con il fornitore scelto dall'inquilino, senza compensi | Assistenza su mandato; servono delega e dati corretti. Resta il dubbio se ƎE diventi «personale incaricato» del venditore |
| **C. ƎE propone fornitori o riceve compensi** | ƎE agisce per conto del venditore: Codice di condotta, scheda sintetica, ripensamento, trasparenza sul compenso; rischio di conflitto con l'incarico di mediazione |

## 4. Dati personali

- **Fonte (GDPR).** Il trattamento è lecito se c'è il consenso per finalità specifiche (art. 6.1.a), se serve all'esecuzione di un contratto o di «misure precontrattuali adottate su richiesta» dell'interessato (6.1.b), o per un legittimo interesse non prevalso dai diritti dell'interessato (6.1.f). Per una finalità nuova, senza consenso, il titolare valuta la compatibilità (art. 6.4) e informa prima l'interessato (art. 13.3).
- **Fonte (Garante, 12 marzo 2026, Enel Energia).** I contatti gestionali si fondano sull'art. 6.1.b; proporre offerte senza un previo consenso valido, o una richiesta spontanea del cliente, è illecito.
- **Inferenza.** I dati di ƎE nascono per la locazione. Mandarli al fornitore scelto dall'inquilino, su sua richiesta, per la sua utenza rientra con buona probabilità nel 6.1.b: il fornitore ne diventa titolare autonomo. Mandarli a fornitori perché facciano offerte è un'altra finalità e richiede il consenso. L'informativa unica di ƎE deve dirlo ([privacy-dati.md](privacy-dati.md), sezione 4).
- **Inferenza sul vincolo §10.7.** Per cambiare fornitore servono POD o PDR e il venditore attuale, che stanno nelle bollette. Se l'operatore li prendesse dallo spazio delle bollette violerebbe il vincolo. L'inquilino deve consegnarli lui, nella richiesta.

## Cosa ne segue per le proposte

Inferenze del sub-agente, da valutare; non sono decisioni.
- **Utenze gestite dall'agenzia (punto 4).** È fattibile riusare i dati raccolti al banco per preparare richieste che l'inquilino firma (forma A). La forma B richiede una delega con destinatario, durata e revoca (§7.2) e un parere sulla sua forma. Le bozze di oggi diventano documenti precompilati con i dati richiesti dalla norma: identità, indirizzo, titolo.
- **Idea migliorativa: l'indirizzo per le bollette come recapito.** Le regole ARERA lo permettono, purché lo indichi l'inquilino «a tale scopo» e la scelta resti registrata. Limiti già noti: l'inquilino non riceve più la bolletta nella sua casella ([bollette.md](bollette.md), strada C); il recapito può essere un link che chiede di entrare nell'area clienti; alcuni venditori usano la stessa email per l'accesso (**Da verificare**). Per la luce l'indirizzo elettronico del contratto può ricevere anche avvisi sul contratto, non solo bollette. A fine locazione l'inquilino deve cambiare recapito o fare la voltura, altrimenti continuano ad arrivare bollette (§7.11). Inserire l'indirizzo non fa vedere lo spazio all'operatore, ma l'operatore conosce l'indirizzo: va separato da cosa contiene.
- **«Cambia fornitore» (punto 5).** La sezione che raccoglie i documenti dell'inquilino non trasmette nulla ed è la forma più semplice. Indicare il Portale Offerte e il Portale Consumi è possibile e neutrale. Proporre fornitori o ricevere compensi porta l'agenzia nelle regole di vendita e nella trasparenza, con un rischio di conflitto di interessi da valutare con un avvocato.

## Domande per un parere

1. **Avvocato.** Se ƎE presenta voltura, subentro o nuovo contratto per l'inquilino, che forma deve avere la delega e chi risponde di dati errati o di un'autocertificazione del titolo falsa (d.l. 47/2014, art. 5)?
2. **Avvocato.** Un compenso da un venditore per i contratti procurati rende ƎE incompatibile o in conflitto di interessi ai sensi dell'art. 5, c. 3, l. 39/1989? Quale contratto servirebbe con il venditore e cosa va detto al cliente (Codice del consumo, art. 22)?
3. **Avvocato o consulente energia.** Un contratto firmato al banco di ƎE è «negoziato fuori dei locali commerciali» del venditore (Codice del consumo, art. 45, lett. h e i), con ripensamento di 14 giorni e obblighi dell'art. 8.2 del Codice di condotta?
4. **Consulente energia.** Senza compensi e con il fornitore scelto dall'inquilino, ƎE è «personale incaricato a qualunque titolo» (art. 8.1)? Cambia qualcosa se ƎE invia la richiesta dal proprio indirizzo?
5. **Esperto privacy.** L'art. 6.1.b basta per trasmettere al fornitore, su richiesta dell'inquilino, dati raccolti per la locazione? ƎE è titolare di quell'invio? Quale testo serve nell'informativa unica?
6. **Esperto privacy.** Se l'operatore inserisce l'indirizzo per le bollette nel contratto di fornitura, è coerente con l'impegno di non guardare lo spazio delle bollette? Quali misure tecniche e organizzative servono?
7. **Consulente energia.** Alla fine della locazione chi deve chiedere il cambio di recapito o la voltura, e come si evita che le bollette dell'ex inquilino arrivino nello spazio?

## Da verificare

- Testo vigente sulla voltura luce: ARERA cita ancora la 398/2014, mentre la 135/2021 ne ha sostituito l'Allegato A; dati richiesti nel dettaglio.
- Prima attivazione con nuovo allacciamento: tempi e documenti non letti; tempi della voltura gas non letti.
- RQSII: letto il testo del 2015, non la versione vigente; recapito digitale delle bollette dell'acqua.
- Allegato A1 della 58/2026 non letto per intero; switching del gas in tempi brevi non previsto nelle fonti lette.
- Atto che ha introdotto l'art. 51, c. 8-bis–8-quater: secondo fonti di stampa la l. 49/2026 di conversione del d.l. 21/2026; la Gazzetta non è stata letta.
- Elenco dei venditori di gas ed eventuali elenchi degli agenti: non trovati.
- Servizio a tutele graduali: cosa succede dopo il 31 marzo 2027 e ai nuovi clienti senza venditore.
- Condizioni dei singoli venditori: documenti chiesti, deleghe accettate, email di accesso uguale a quella di recapito.

## Fonti

Lette il 29 novembre 2026.
- ARERA, Atlante, luce, subentro: https://www.arera.it/atlante-per-il-consumatore/elettricita/il-contratto/voltura-e-subentro/come-si-richiede-il-subentro-e-quanto-tempo-occorre
- ARERA, Atlante, luce, voltura: https://www.arera.it/atlante-per-il-consumatore/elettricita/il-contratto/voltura-e-subentro/come-si-richiede-la-voltura e https://www.arera.it/atlante-per-il-consumatore/elettricita/il-contratto/voltura-e-subentro/quanto-tempo-occorre-per-ottenere-la-voltura
- ARERA, Atlante, gas, voltura e costi: https://www.arera.it/atlante-per-il-consumatore/gas/il-contratto/voltura-e-subentro/come-si-richiede-la-voltura e https://www.arera.it/atlante-per-il-consumatore/gas/il-contratto/voltura-e-subentro/quanto-costa-effettuare-una-voltura-o-un-subentro
- ARERA, Atlante, gas, subentro: https://www.arera.it/atlante-per-il-consumatore/gas/il-contratto/voltura-e-subentro/come-si-richiede-il-subentro-e-quanto-tempo-occorre
- ARERA, Atlante, acqua, subentro: https://www.arera.it/atlante-per-il-consumatore/acqua/la-fornitura/voltura-e-subentro/come-si-richiede-il-subentro-e-quanto-tempo-occorre
- ARERA, Atlante, gas, cambio venditore (cosa fare, costi, tempi): https://www.arera.it/atlante-per-il-consumatore/gas/il-mercato-dellenergia/il-mercato-libero/cosa-occorre-fare-per-cambiare-venditore , https://www.arera.it/atlante-per-il-consumatore/gas/il-mercato-dellenergia/il-mercato-libero/cambiare-venditore-ha-un-costo , https://www.arera.it/atlante-per-il-consumatore/gas/il-mercato-dellenergia/il-mercato-libero/quanto-tempo-serve-per-passare-dal-vecchio-al-nuovo-venditore
- ARERA, delibera 398/2014/R/eel, Allegato A (voltura): https://www.arera.it/fileadmin/allegati/docs/14/398-14all.pdf (letto tramite ricerca, non per intero)
- ARERA, RQSII (655/2015/R/idr), Allegato A, testo 2015: https://www.arera.it/fileadmin/allegati/docs/15/655-15all.pdf
- ARERA, Codice di condotta commerciale, testo valido dal 1° novembre 2026: https://www.arera.it/fileadmin/allegati/docs/18/allegato-a-ccc-aggiornato.pdf ; pagina della delibera 366/2018: https://www.arera.it/atti-e-provvedimenti/dettaglio/18/366-18
- ARERA, «La bolletta dei clienti finali di energia», 315/2024, Allegato A valido dal 1° luglio 2025: https://www.arera.it/fileadmin/allegati/docs/24/Allegato_A_315-24_new.pdf ; Glossario della bolletta (204/2025): https://www.arera.it/fileadmin/allegati/docs/25/204-2025-R-com-ALLEGATO_A.pdf
- ARERA, delibera 58/2026/R/eel, cambio fornitore: https://www.arera.it/fileadmin/allegati/docs/26/58-2026-R-eel.pdf ; scheda: https://www.arera.it/atti-e-provvedimenti/dettaglio/26/58-26
- ARERA, Il Portale Offerte: https://www.arera.it/consumatori/il-portale-offerte ; Acquirente Unico, Portale Offerte: https://www.acquirenteunico.it/attivita/portale-offerte
- ARERA, Il Portale Consumi: https://www.arera.it/consumatori/il-portale-consumi
- ARERA, Il Servizio a tutele graduali: https://www.arera.it/consumatori/il-servizio-a-tutele-graduali
- MASE, indicazioni operative sull'Elenco venditori di energia elettrica (d.m. 164/2022): https://elencovenditorielettrici.mase.gov.it/eve/dist/Decreto_EVE.pdf
- Normattiva, d.l. 47/2014, art. 5: https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legge:2014-03-28;47~art5
- Normattiva, Codice del consumo, artt. 3, 18, 22, 45, 51: https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2005-09-06;206~art51 (stessa forma con ~art3, ~art18, ~art22, ~art45)
- Normattiva, l. 39/1989, art. 5: https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:1989-02-03;39~art5
- Regolamento (UE) 2016/679 (GDPR), testo italiano: https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:32016R0679
- Garante privacy, provvedimento del 12 marzo 2026, Enel Energia: https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/10233396
