# Indirizzo per le bollette: costi, fattibilità e semplicità per chi è poco pratico

Ricerca del 3 dicembre 2026, svolta da un sub-agente su fonti pubbliche. Non è un parere.
Risponde al ticket [Ricerca: indirizzo per le bollette, costi e semplicità](../../.scratch/percorso-3-bollette/issues/09-ricerca-indirizzo-semplicita.md). Non ripete [inoltro-bollette.md](inoltro-bollette.md), [servizi-simili-bollette.md](servizi-simili-bollette.md) e [utenze-agenzia.md](utenze-agenzia.md) (regola ARERA sul recapito «indicato dal cliente a tale scopo»).

Legenda: **Fonte** = ciò che dice la fonte; **Inferenza** = ciò che ne deduce il sub-agente; **Da verificare** = non confermato.

## In breve

- **Si può fare a Milano e costa pochissimo.** SES riceve email nella regione di Milano; un indirizzo diverso per ogni persona non richiede caselle: una regola sul sottodominio prende tutti gli indirizzi (**Fonte**). Per 3.000 persone con 12 bollette l'anno la ricezione costa circa 17 $, l'archivio circa 10 $ per ogni anno conservato (**Inferenza** su prezzi ufficiali, IVA esclusa).
- **Caselle vere per ognuno costerebbero mille volte di più:** con Google Workspace circa 24.500 € l'anno per 300 persone; oltre 300 utenti serve un piano su preventivo (**Fonte** e calcolo).
- **Il sottodominio non costa** se il dominio c'è già: servono una riga MX e le righe di verifica del dominio (**Inferenza**; **Da verificare** con chi gestisce il dominio).
- **SES non scarta niente da solo:** controlla mittente, firma, posta indesiderata e virus e scrive l'esito; decidere cosa farne tocca a Connetto (**Fonte**). Limite: 40 MB per messaggio salvato (**Fonte**).
- **Molti anziani non sanno o non usano le impostazioni.** In Italia, fra 65 e 74 anni, il 49,6% usa l'email, il 27,4% ha competenze digitali di base e il 23,2% ha cambiato un'impostazione di un'app o di un dispositivo negli ultimi 3 mesi; dopo i 75 anni il 61% non ha mai usato internet (**Fonte**: Eurostat).
- **La scelta predefinita fatta al posto della persona funziona** (iscrizione automatica: 86% contro 37%) (**Fonte**). Ne segue che la strada più semplice è (a), il recapito messo dall'agenzia nella voltura con un sì; le più faticose sono quelle da ripetere a ogni bolletta (**Inferenza**).
- **L'idea dell'utente coincide già con l'indirizzo per le bollette usato come recapito:** un indirizzo apposta che non si apre mai, e senza casella né password. Il limite resta il fornitore con un'email sola: Plenitude scrive che bolletta e comunicazioni vanno «all'indirizzo email utilizzato per la registrazione» (**Fonte**). Enel, A2A ed Edison sembrano tenere il recapito separato dall'accesso (**Inferenza**).
- **Una casella vera che non si apre mai si spegne da sola:** Libero la disattiva dopo 120 giorni senza accesso, Google dopo 2 anni di inattività (**Fonte**). Questo pesa sulla [casella solo per le bollette](../../GLOSSARY.md) (**Inferenza**).

## 1. Costi e fattibilità con Amazon SES a Milano

- **Disponibilità.** Milano (`eu-south-1`) è fra le regioni con ricezione, endpoint `inbound-smtp.eu-south-1.amazonaws.com` (**Fonte**: AWS General Reference). S3 può stare in un'altra regione, SNS e Lambda no (**Fonte**).
- **Un indirizzo per persona senza caselle.** Una condizione `bollette.<dominio>` prende «all addresses within a specific subdomain, but not those within the parent domain» (**Fonte**). Il confronto si fa sul destinatario della busta (`RCPT TO`), non sul campo «A:» (**Fonte**). Lo smistamento per persona lo fa quindi Connetto leggendo il campo `recipients` (**Inferenza**). Limiti: 200 regole per insieme, 100 condizioni per regola (**Fonte**), irrilevanti con una regola sola sul sottodominio (**Inferenza**).
- **Dove finisce il messaggio.** SES non ha caselle né IMAP. Il messaggio grezzo va in S3 (fino a 40 MB, intestazioni comprese) o dentro una notifica SNS (fino a 150 KB, troppo poco per un PDF). S3 può essere cifrato con KMS (**Fonte**). Strada probabile: S3 e poi un avviso SNS a Connetto, come per gli esiti d'invio già in [ARCHITECTURE.md](../../ARCHITECTURE.md) (**Inferenza**).
- **Prezzi ufficiali a Milano** (listino AWS del 4/11/2026 per SES, 29/11/2026 per S3, 25/11/2026 per SNS; in dollari, IVA esclusa) (**Fonte**):
  - SES: 0,10 $ ogni 1.000 email ricevute; 0,09 $ ogni 1.000 pezzi da 256 KB.
  - S3 Standard: 0,024 $ per GB al mese; scritture 0,0053 $ ogni 1.000; letture 0,004 $ ogni 10.000.
  - SNS: 100.000 consegne HTTP e 1 milione di richieste gratis ogni mese.
  - La pagina dei prezzi non dice come si conta un messaggio più piccolo di 256 KB (**Fonte**); qui si conta per eccesso.
- **Stima annua** (**Inferenza**: bolletta di 1 MB, quindi 4 pezzi, circa 0,00047 $ l'una; SNS nella quota gratuita):

| Persone | Bollette l'anno | Ricezione e salvataggio | Archivio, per ogni anno conservato | Con altrettanta pubblicità in più |
| --- | --- | --- | --- | --- |
| 300 | 1.800–3.600 | 0,8–1,7 $ | 0,5–1 $ (1,8–3,6 GB) | sotto 5 $ in tutto |
| 3.000 | 18.000–36.000 | 8–17 $ | 5–10 $ (18–36 GB) | sotto 50 $ nel primo anno |

  Con dieci anni di archivio, a 3.000 persone, lo spazio sale a circa 100 $ l'anno (**Inferenza**). Da aggiungere il credito iniziale AWS (fino a 200 $ per i nuovi clienti) e l'IVA (**Fonte**; trattamento IVA **Da verificare**).
- **Sottodominio e righe.** Serve un'identità di dominio verificata in SES e una riga MX `10 inbound-smtp.eu-south-1.amazonaws.com` sul sottodominio (**Fonte**). La verifica si fa con le righe CNAME di Easy DKIM (**Fonte**). La posta del dominio principale non cambia, perché la riga MX è solo del sottodominio (**Inferenza**). Aggiungere righe è di solito compreso nel servizio del dominio (**Da verificare**). Se il DNS si sposta su Route 53, costa 0,50 $ al mese per zona (**Fonte**).
- **Cosa complica davvero** (**Inferenza**, salvo dove indicato):
  - *Posta indesiderata e virus:* SES controlla SPF, DKIM e DMARC e, se attivo, cerca spam e virus. Però «doesn't take any actions» sugli esiti: li scrive nelle intestazioni `X-SES-Spam-Verdict` e `X-SES-Virus-Verdict` (**Fonte**). Connetto decide: virus scartato, spam in [«Da guardare»](../../GLOSSARY.md).
  - *Indirizzi inventati:* con una regola su tutto il sottodominio si paga anche la posta a indirizzi inesistenti. I filtri per IP bloccano senza costo durante la connessione, le regole lavorano dopo e si pagano (**Fonte**). Indirizzi lunghi e non indovinabili riducono il problema.
  - *SPF e DKIM non superati:* l'inoltro rompe di solito SPF ([inoltro-bollette.md](inoltro-bollette.md)). Il mittente si riconosce dalla firma DKIM del fornitore o dalla persona che inoltra, non dal solo SPF.
  - *Allegati grandi:* oltre 40 MB il messaggio non si salva (**Fonte**); per una bolletta è raro. Il limite SNS di 150 KB obbliga a passare da S3.
  - *Conservazione:* S3 tiene il messaggio finché Connetto non lo cancella; durata e cancellazione si decidono con le altre dello spazio delle bollette (§10.11). Il messaggio è grezzo (MIME): il PDF va estratto.
- **Caselle vere per ogni cliente, per confronto.** Google Workspace Business Starter costa 6,80 € per utente al mese con impegno annuale, 8,10 € flessibile. I piani Business arrivano al massimo a 300 utenti (**Fonte**). Zoho Mail Lite costa 0,90 € per utente al mese, IVA esclusa (**Fonte**). Per 300 persone fanno circa 24.480 € o 3.240 € l'anno; per 3.000 persone con Zoho circa 32.400 €. Inoltre ogni casella ha una password da custodire (**Inferenza**).

## 2. Persone poco pratiche: cosa dicono le fonti

- **Uso dell'email e di internet in Italia** (**Fonte**: Eurostat). Fra 65 e 74 anni, nel 2025:
  - il 49,6% manda o riceve email (media UE 58,2%) e il 74,2% ha usato internet nell'anno;
  - il 19,9% non l'ha mai usato.
  - Dopo i 75 anni, nel 2024, l'email la usa il 16,8% e il 61,3% non ha mai usato internet.
  - ISTAT, comunicato del 22/04/2026: internet al 72,5% fra 65 e 74 anni e al 35,7% dopo i 75. Le persone dai 65 anni sono quelle che entrano in rete **solo dallo smartphone** nella quota più alta, «quasi il 40% a fronte del 20,5% della media» (**Fonte**).
- **Competenze e impostazioni** (**Fonte**: Eurostat, Italia 2025):
  - competenze digitali almeno di base: 27,4% fra 65 e 74 anni, 37,5% fra 55 e 74, 54,3% in tutta la popolazione;
  - ha **cambiato le impostazioni** di un programma, di un'app o di un dispositivo negli ultimi 3 mesi il 23,2% fra 65 e 74 anni, contro il 62,8% fra 16 e 24;
  - ha scaricato o installato app il 27,2%.
  - Nessun dato pubblico trovato su filtri e inoltri in particolare (**Da verificare**).
- **Usabilità** (**Fonte**: Nielsen Norman Group, ricerche negli USA e in altri paesi, non in Italia).
  - Nel 2013 gli utenti dai 65 anni completavano il 55,3% dei compiti, contro il 74,5% di quelli fra 21 e 55. Erano il 43% più lenti, quasi due volte più propensi ad arrendersi e si davano la colpa dei problemi nel 90% dei casi.
  - Nel 2019 NN/g li descrive come «more confident», ma ancora con più errori.
- **Aiuto di persona** (**Fonte**: Pew Research, USA, indagine 2015). Il 73% delle persone dai 65 anni dice che per un dispositivo nuovo di solito ha bisogno che qualcuno lo imposti o mostri come si usa.
- **Scelte predefinite** (**Fonte**: Madrian e Shea, NBER 7682, poi QJE 2001).
  - Con l'iscrizione automatica al piano pensione aderiva l'86% dei nuovi assunti, contro il 37% di chi doveva scegliere da sé.
  - Le differenze fra gruppi si riducevano molto: per esempio da 21 a 7 punti fra lavoratori bianchi e neri.
  - Il libro di Thaler e Sunstein (*Nudge*) non è stato letto; la sua tesi sulle scelte predefinite poggia su studi come questo (**Inferenza**).
- **Cosa ne segue per le strade, dalla più semplice alla più faticosa** (**Inferenza**):
  1. **(a) Recapito messo dall'agenzia nella voltura**, con un sì della persona. Non chiede né impostazioni né account: è la scelta predefinita fatta al posto della persona, con il suo consenso. Resta un gesto: l'eventuale link di conferma del fornitore (Enel ne manda uno) arriva nello spazio e lo apre la persona (§10.11).
  2. **(b) Recapito impostato dalla persona nell'area clienti.** Si fa una volta, ma servono account, password, il percorso giusto nel sito e la conferma. È proprio il tipo di compito su cui gli anziani si arrendono di più; al banco con aiuto diventa più vicino ad (a).
  3. **(c) Filtro nella casella.** Si fa una volta, ma è la più tecnica: spesso solo dal computer, mentre quasi il 40% degli anziani usa solo lo smartphone. Non esiste per Libero, Virgilio e Yahoo.
  4. **(e) Foto della bolletta di carta.** Va ripetuta, ma è un gesto noto dello smartphone. Richiede la carta, che può costare, e la lettura è meno sicura.
  5. **(d) Inoltro a mano di ogni bolletta.** Va ripetuto 6–12 volte l'anno: trovare l'email, inoltrare, scrivere l'indirizzo. È il gesto più facile da dimenticare.
  - L'ordine fra (d) ed (e) dipende dalla persona: **Da verificare** con la prova.

## 3. L'idea dell'utente: un indirizzo apposta che non si apre mai

- **Dove coincide già.** L'[indirizzo per le bollette](../../GLOSSARY.md) usato come [recapito presso il fornitore](../../GLOSSARY.md) è già un'email apposta dove arrivano le bollette, che la persona non apre mai perché le vede in Connetto. È anche più semplice dell'idea: non c'è casella, password né filtro, e non si spegne per inattività (**Inferenza**).
- **Dove trova il limite.** Se il fornitore usa la stessa email per l'accesso e per la bolletta, l'indirizzo diventerebbe quello dell'account. Chi riceve quell'email può reimpostare la password: il link di reimpostazione «typically sent to the user via email» (**Fonte**: OWASP). Per questo §10.11 lo esclude (**Inferenza**).
- **Fornitori letti** (pagine pubbliche):
  - **Enel Energia:** la bolletta arriva «all'indirizzo e-mail che preferisci». Per cambiarlo si entra in Area Clienti e si riceve «una mail di conferma del nuovo recapito indicato per le tue bollette» (**Fonte**). Il recapito sembra separato dall'accesso (**Inferenza**). PDF allegato o link: **Da verificare**.
  - **Hera:** le «preferenze di recapito» si cambiano dall'area riservata, dall'app My Hera o con il servizio clienti. La bolletta multiservizio, acqua compresa, richiede lo stesso «indirizzo di recapito» (**Fonte**). Se il recapito è separato dall'email d'accesso: **Da verificare**.
  - **A2A:** il modulo della maggior tutela ha un campo a sé, «Indirizzo email per ricezione fatture digitali (Servizio Bollett@mail)» (**Fonte**). È un dato del contratto, quindi adatto alla voltura (**Inferenza**); per il mercato libero: **Da verificare**.
  - **Edison:** l'email per «le bollette e le comunicazioni relative alle proprie forniture» si comunica con un modulo. In alternativa ci si registra a My Edison con nome, cognome e codice fiscale (**Fonte**). Recapito separato dall'accesso (**Inferenza**). All'indirizzo arrivano anche le comunicazioni sul contratto.
  - **Iren:** il nuovo indirizzo serve per «le notifiche di emissione nuova bolletta» e le bollette stanno nell'area riservata (**Fonte**). Probabile avviso senza PDF, quindi fornitore non automatico secondo §10.11 (**Inferenza**).
  - **Eni Plenitude:** nella pagina di un'offerta per le imprese, chi si registra con un'altra email riceve «la bolletta e le comunicazioni digitali [...] all'indirizzo email utilizzato per la registrazione». La bolletta digitale è un'«anteprima via e-mail o SMS» (**Fonte**). È il caso dell'email sola; per le case: **Da verificare**.
- **Casella vera che non si apre mai** (la [casella solo per le bollette](../../GLOSSARY.md)). Libero la disattiva dopo 120 giorni senza accesso e da quel momento smette di ricevere; dopo 270 giorni cancella tutto (**Fonte**: condizioni Libero Mail, art. 4.6). Google considera inattivo un account non usato per 2 anni e può eliminarlo (**Fonte**). Se un inoltro automatico conti come attività: **Da verificare**. Ne segue che la casella apposta va aperta ogni tanto: per un anziano è un gesto da ricordare, che l'indirizzo per le bollette non chiede (**Inferenza**).
- **Cosa resta da chiarire per (a)** (**Inferenza**). All'indirizzo arrivano anche avvisi sul contratto, per esempio solleciti o variazioni: Connetto non deve perderli in «Da guardare». A fine locazione il recapito va tolto o la voltura fatta ([utenze-agenzia.md](utenze-agenzia.md)).

## Pagine non leggibili o lette in parte

- Prezzi di S3: la tabella della pagina pubblica non si apre; letti dal listino ufficiale AWS (Price List).
- Google Workspace: la pagina dei prezzi mostra i dollari (rete negli USA); letti i prezzi in euro nel Centro assistenza di Google.
- Heracomm: la lettura automatica è stata rifiutata (errore 403); pagina letta scaricandola.
- Modulo Enel «funzionalità privato»: letto dopo averne estratto il testo.
- Non letti: lo studio di Johnson e Goldstein sulla donazione d'organi (solo fonti secondarie), il libro *Nudge*, AGCOM e Banca d'Italia (non serviti a queste domande).

## Fonti (lette il 3 dicembre 2026)

- AWS, SES: [prezzi](https://aws.amazon.com/ses/pricing/); [endpoint e quote](https://docs.aws.amazon.com/general/latest/gr/ses.html); [regioni](https://docs.aws.amazon.com/ses/latest/dg/regions.html); [quote](https://docs.aws.amazon.com/ses/latest/dg/quotas.html); [concetti di ricezione](https://docs.aws.amazon.com/ses/latest/dg/receiving-email-concepts.html); [regole di ricezione](https://docs.aws.amazon.com/ses/latest/dg/receiving-email-receipt-rules-console-walkthrough.html); [riga MX](https://docs.aws.amazon.com/ses/latest/dg/receiving-email-mx-record.html).
- AWS, listini ufficiali (Price List): [SES Milano](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonSES/current/eu-south-1/index.json); [S3 Milano](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3/current/eu-south-1/index.json); [SNS Milano](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonSNS/current/eu-south-1/index.json); [Route 53](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRoute53/current/index.json); [pagina dei prezzi di S3](https://aws.amazon.com/s3/pricing/).
- Caselle a pagamento: [Google Workspace, piani e prezzi](https://knowledge.workspace.google.com/admin/billing/compare-flexible-and-annual-fixed-term-payment-plans?hl=it); [limite di 300 utenti](https://workspace.google.com/intl/it/pricing.html); [Zoho Mail, prezzi](https://www.zoho.com/it/mail/zohomail-pricing.html).
- Eurostat, tabelle [isoc_sk_dskl_i21](https://ec.europa.eu/eurostat/databrowser/view/isoc_sk_dskl_i21/default/table), [isoc_ci_ac_i](https://ec.europa.eu/eurostat/databrowser/view/isoc_ci_ac_i/default/table), [isoc_ci_ifp_iu](https://ec.europa.eu/eurostat/databrowser/view/isoc_ci_ifp_iu/default/table) e [isoc_sk_cskl_i21](https://ec.europa.eu/eurostat/databrowser/view/isoc_sk_cskl_i21/default/table), aggiornate il 17/04/2026.
- [ISTAT, «Cittadini e ICT – Anno 2025»](https://www.istat.it/comunicato-stampa/cittadini-e-ict-anno-2025/), comunicato del 22/04/2026.
- Nielsen Norman Group: [«Usability for Seniors: Improvements»](https://www.nngroup.com/articles/usability-seniors-improvements/) (2013); [«Usability for Older Adults: Challenges and Changes»](https://www.nngroup.com/articles/usability-for-senior-citizens/) (2019).
- [Pew Research Center, «Barriers to adoption»](https://www.pewresearch.org/internet/2017/05/17/barriers-to-adoption-and-attitudes-towards-technology/) (2017).
- [Madrian e Shea, «The Power of Suggestion», NBER WP 7682](https://www.nber.org/papers/w7682) ([PDF](https://www.nber.org/papers/w7682.pdf)).
- [OWASP, Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).
- Enel Energia: [Bolletta Web](https://www.enel.it/it-it/assistenza/luce-gas/bolletta-web); [funzionalità dell'area clienti (PDF)](https://www.enel.it/content/dam/enel-it/documenti-supporto/profilo-unico/funzionalita-privato.pdf).
- Hera: [bolletta non arrivata o cambio di recapito](https://heracomm.gruppohera.it/w/casa/assistenza/bolletta/bolletta-non-arrivata-duplicata-o-cambio-indirizzo-di-recapito-cosa-fare); [la bolletta](https://www.gruppohera.it/assistenza/casa/bolletta).
- [A2A, modulo della maggior tutela (PDF)](https://maggiortutela.a2a.it/sites/default/files/NoIndex/maggiortutela/supporto/modulistica/moduli/NuoviContratti/modulo-web-rientro-tutela-uso-domestico.pdf).
- [Edison, modulo per l'indirizzo email (PDF)](https://documenti.edisonenergia.it/getbusinessdoc.ashx?id=CONDECO_MODULO_INDIRIZZO_EMAIL_STG).
- Iren: [aggiornamento dei dati](https://www.irenlucegas.it/assistenza/gestisci-il-tuo-contratto/aggiornamento-dati-contrattuali); [Bolletta Web](https://www.irenlucegas.it/consigli-utili/bolletta/dematerializzare-la-bolletta).
- Eni Plenitude: [offerta Trend per le imprese](https://eniplenitude.com/offerta/business/gas-e-luce/trend); [bolletta digitale](https://eniplenitude.com/info/bolletta-digitale).
- [Libero Mail, condizioni generali, art. 4.6](https://info.libero.it/contratti/libero-mail/); [Google, criteri sugli account inattivi](https://support.google.com/accounts/answer/12418290?hl=it).
