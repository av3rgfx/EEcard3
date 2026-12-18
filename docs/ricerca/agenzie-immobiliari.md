# Agenzie immobiliari in Italia: quante sono e quanto pesa l'affitto

Ricerca del 18 dicembre 2026, svolta dall'agente in sequenza. Serve allo strato 2 del [business plan interno](../business-plan/piano-interno.md): stimare quante agenzie italiane potrebbero diventare clienti di Connetto nei prossimi 3 anni.

**Come sono state lette le fonti.** La rete di questa sessione cloud blocca i siti di ISTAT, Agenzia delle Entrate, Banca d'Italia, Eurostat, InfoCamere e associazioni: le pagine non si sono potute aprire direttamente. Le cifre vengono dagli estratti dei documenti ufficiali restituiti dal motore di ricerca. Le banche dati interrogabili (ISTAT, Eurostat) non sono raggiungibili in questo modo: per questo manca il conteggio ufficiale per classe ATECO (sezione 1). Prima di usare un numero in un documento esterno conviene aprire il documento indicato.

Legenda: **Fatto** = cifra o frase letta negli estratti della fonte ufficiale indicata; **Inferenza** = ricavato dall'agente; **Da verificare** = fonte non primaria, estratto incoerente o documento non definitivo.

## 1. Quante imprese di intermediazione e di gestione

### I codici ATECO

| ATECO 2007 (in uso fino al 31/3/2025) | ATECO 2025 (in vigore dal 1/1/2025, usato negli archivi dal 1/4/2025) |
| --- | --- |
| 68.31.00 «Attività di mediazione immobiliare» | 68.31.00 «Attività di servizi di intermediazione per attività immobiliari» (unica categoria della classe) |
| 68.32.00 «Amministrazione di condomini e gestione di beni immobili per conto terzi» | 68.32.01 «Gestione di beni immobili per conto terzi»; 68.32.09 «Altre attività immobiliari per conto terzi n.c.a.» |

- Struttura, titoli e date sono **Fatto** (ISTAT, struttura e linee guida di ATECO 2025; Agenzia delle Entrate, nota tecnica UK16U per il titolo 2007 di 68.32.00). Con ATECO 2025 le attività immobiliari passano dalla sezione L alla sezione M (**Fatto**, ISTAT).
- Che 68.32.01 comprenda l'amministrazione di condomini lo dicono siti fiscali che citano ISTAT: **Da verificare** sulle note esplicative ISTAT.
- InfoCamere classifica i dati Movimprese con ATECO 2025 dal primo trimestre 2026 (**Fatto**). I dati ISTAT sul 2023 usano ancora ATECO 2007 (**Inferenza**). Per la classe 68.31 il cambio riguarda il titolo; per 68.32 la classe si divide in due categorie, quindi le serie vanno confrontate con cautela (**Inferenza**).

### Il numero di imprese

**Il dato ufficiale ISTAT per classe (68.31 e 68.32, imprese attive e addetti) non è stato letto.** Sta nella banca dati ISTAT del registro delle imprese attive (dataset «Imprese e addetti», `DICA_ASIAUE1P`, settori ATECO a 5 cifre e classi di addetti, almeno fino al 2022) e nelle tavole del registro 2023. La versione europea è nelle statistiche strutturali Eurostat (`sbs_na_1a_se_r2` per classe fino al 2020, `sbs_sc_ovw` per classe di addetti dal 2021). Le pagine dell'Annuario ISTAT lette danno solo i totali per sezione.

| Dato | Valore | Anno | Fonte | Etichetta |
| --- | --- | --- | --- | --- |
| Contribuenti con attività prevalente 68.31.00 che hanno presentato il modello degli studi di settore | 30.936 (26.903 dopo gli scarti per cessazione, regime forfettario e incoerenze) | periodo d'imposta 2014 | Agenzia delle Entrate, studio YG39U, documento del 2016 | **Fatto**, ma il documento è «non definitivo»; esclude chi non presentava il modello |
| Contribuenti 68.32.00 nei gruppi «amministrazione immobiliare» (condomini) | 10.199 + 1.946 | studio WK16U, nota tecnica 2015 | Agenzia delle Entrate | **Fatto** |
| Contribuenti 68.32.00 nel gruppo «gestione immobiliare» (contratti di locazione e multiproprietà) | 669 | bozza di luglio 2014 | Agenzia delle Entrate, studio WK16U | **Da verificare**: il numero compare solo nella bozza |
| Imprese attive con codice 68.31 | 38.572 | non indicato (articolo di novembre 2024) | classifica Wikicasa riportata da re2bit | **Da verificare**: fonte non primaria |
| Agenzie immobiliari attive | oltre 53.000 (+2,6% sul 2022) | 2023 | report FRIMM «Reti e aggregazioni 2023» | **Da verificare**: fonte non primaria |
| Aziende con codice 68.31 | 65.057, di cui 11.507 società di capitali | non indicato | registroaziende.it | **Da verificare**: aggregatore commerciale |
| Imprese con codice 68.31 | 49.606 | 19/12/2025 | codiceateco2025.it | **Da verificare**: aggregatore commerciale, serie interna incoerente |

Le stime non primarie vanno da circa 38 a 65 mila: lo scarto dipende da cosa contano (imprese attive o registrate, codice prevalente o secondario, sedi o unità locali). Solo il dato ISTAT può fissare il numero (**Inferenza**).

### Quante sono piccole

- **Non trovato** per le classi 68.31 e 68.32: né la quota sotto i 10 addetti né quella sotto i 3.
- Nell'intera economia italiana le microimprese fino a 9 addetti sono il 94,9% delle imprese; nel 2023 le imprese attive sono 4.616.886 con 18.644.423 addetti (**Fatto**, ISTAT, Annuario 2025, cap. 14).
- In un vecchio studio di settore sulle agenzie di mediazione (UG39U, codice ATECO 2002 70.31.0) le imprese risultano piccole: ditte individuali nel 62% dei casi, con 1–2 addetti (**Da verificare**: anno non indicato negli estratti, anteriore al 2009).
- Le tavole ISTAT ed Eurostat usano classi di addetti fisse (per esempio 0–9, 10–49): la soglia «meno di 3 persone» potrebbe non essere ricavabile direttamente (**Da verificare** sulla tavola).

## 2. Distribuzione per regione

**Non trovata** per le classi 68.31 e 68.32. L'Annuario ISTAT (tavola 14.1) dà imprese e addetti per regione solo per sezione: tutte le attività immobiliari insieme, compreso l'affitto di immobili propri. Il dettaglio regionale per classe va cercato nella banca dati ISTAT delle unità locali, di cui non è stato verificato il codice del dataset.

Per gli affitti l'Agenzia delle Entrate pubblica un fascicolo per regione con le locazioni registrate («Statistiche regionali 2026», per esempio quello della Lombardia) (**Fatto**: i fascicoli esistono; i numeri non sono stati letti).

## 3. Il mercato degli affitti

### Quante case sono in affitto

| Dato | Valore | Anno | Fonte | Etichetta |
| --- | --- | --- | --- | --- |
| Famiglie che vivono in affitto | 19,6% (proprietà 73,9%, altro titolo 6,5%) | 2023 | ISTAT, censimento permanente, «Abitazioni occupate. Anni 2021–2023» (febbraio 2026) | **Fatto** |
| Abitazioni occupate da residenti | 26.051.682 | 2023 | stessa fonte | **Fatto** |
| Famiglie in affitto, in numero | circa 5,1 milioni | 2023 | 19,6% × 26,05 milioni di abitazioni occupate | **Inferenza** (le famiglie non coincidono esattamente con le abitazioni) |
| Famiglie in affitto (indagine EU-SILC) | 5,2 milioni (20,5%) | 2021 | ISTAT, audizione del 6/9/2022 | **Fatto**; fonte diversa, non confrontabile col censimento |
| Abitazioni dichiarate locate ai fini fiscali | circa 3,6 milioni, di cui circa 3,2 milioni (87%) da persone fisiche | anno d'imposta 2020 | MEF e Agenzia delle Entrate, «Gli immobili in Italia 2023», cap. 5 | **Fatto** |

Tra i circa 5,1 milioni di famiglie in affitto e i circa 3,6 milioni di abitazioni dichiarate locate c'è una differenza. Comprende probabilmente l'edilizia pubblica e gli affitti non dichiarati, ma questa ricerca non l'ha misurata (**Inferenza**).

### Quanti contratti nuovi ogni anno

| Dato | Valore | Anno | Fonte | Etichetta |
| --- | --- | --- | --- | --- |
| Abitazioni locate con un nuovo contratto registrato | oltre 1 milione (+1,5% sul 2024), quasi il 7% dello stock potenzialmente locabile | 2025 | Agenzia delle Entrate, OMI, Rapporto Immobiliare 2026 residenziale e comunicato del 21/5/2026 | **Fatto** |
| …di cui ordinario di lungo periodo («4+4») | circa 410 mila (39,5%) | 2025 | stessa fonte | **Fatto** |
| …ordinario transitorio | oltre 300 mila | 2025 | stessa fonte | **Fatto** |
| …agevolato a canone concordato di lungo periodo | oltre 257 mila | 2025 | stessa fonte | **Fatto** |
| …agevolato transitorio, compresi gli studenti | oltre 71 mila (più circa 84 mila locazioni di porzioni, escluse) | 2025 | stessa fonte | **Fatto** |
| Unità a uso abitativo locate per intero con nuovo contratto (tabella 45) | 1.289.369 (2025); 1.274.633 (2024); 1.282.491 (2023) | 2023–2025 | stessa fonte | **Fatto**; perché sia più alto del «milione» del testo non è spiegato negli estratti (**Da verificare**) |
| Canone annuo complessivo dei nuovi contratti | quasi 7 miliardi di euro (+5,4%) | 2025 | stessa fonte | **Fatto** |
| Abitazioni locate nel trimestre | 262.248 (I trim.); 258.185 (III trim.) | 2026 | OMI, statistiche trimestrali | **Fatto** |

### Quante locazioni passano da un'agenzia

- **Non trovato:** nessuna fonte ufficiale letta dice quante locazioni sono intermediate o gestite da un'agenzia. L'OMI conta i contratti registrati, non chi li ha conclusi.
- Banca d'Italia, sondaggio trimestrale presso circa 1.500 agenzie immobiliari (con Tecnoborsa e OMI): la quota di agenzie che hanno locato almeno un immobile nel trimestre è 78,7% nel III trimestre 2026, 83,0% nel II trimestre 2026 e 79,5% nel III trimestre 2025. Il saldo dei nuovi incarichi a locare è −32,9 punti nel III trimestre 2026: l'offerta in affitto si riduce (**Fatto**).
- Questi dati dicono quante agenzie *intermediano* affitti, non quante li *gestiscono* per conto dei proprietari (incasso, manutenzione) (**Inferenza**).
- Tecnoborsa, consorzio delle Camere di commercio, pubblica quote di ricorso all'agenzia per le compravendite. Per le locazioni non è stato trovato un dato equivalente.

## 4. Dati delle associazioni di categoria

Sono fonti di parte: numeri dichiarati dalle associazioni stesse, senza data di riferimento e senza metodo dichiarato.

| Associazione | Cosa dichiara | Fonte | Etichetta |
| --- | --- | --- | --- |
| FIAIP | «oltre 10.000 agenti immobiliari, più di 15.000 agenzie»; altre pagine dello stesso sito danno numeri diversi (12.000 agenzie, 45–50 mila operatori) | sito FIAIP, «Chi siamo» | **Fatto** come dichiarazione; i numeri sono fra loro incoerenti |
| FIMAA (Confcommercio) | «oltre 14mila imprese associate per un totale di oltre 45mila addetti»; «quasi 14mila imprese associate» nel documento al Senato del 2025 | sito FIMAA; memoria al Senato sul DL Milleproroghe 2025 | **Fatto** come dichiarazione; FIMAA associa anche mediatori creditizi e merceologici |
| ANAMA (Confesercenti) | nessun numero trovato sul sito ufficiale; circa 5.000 iscritti secondo una pagina di terzi non datata | sito ANAMA; pagina di terzi | **Da verificare** |

- **Quota di agenzie che fanno gestione degli affitti: non trovata** in nessuna associazione.
- Su un campione di agenti FIAIP, il 59,1% ha gestito fino a 30 immobili in affitto turistico nell'anno, il 27,8% da 31 a 70 e il 3,5% oltre 150 (**Fatto**, FIAIP, «Monitora turistico» estate 2024). Riguarda gli affitti brevi, non la locazione abitativa.
- Secondo FIAIP oltre il 90% dei proprietari si affida a intermediari, agenzie o portali, per la locazione breve (**Da verificare**: pagina esatta non individuata, dato di parte).

## 5. Cosa ne deriva per il business plan

Tutte le righe di questa sezione sono **Inferenze**.

- **Universo delle agenzie:** qualche decina di migliaia di imprese con codice 68.31; le fonti non primarie vanno da circa 38 a 65 mila. Finché non si legge il dato ISTAT, lo strato 2 dovrebbe usare un intervallo, non un numero.
- **Agenzie che fanno affitti:** circa 4 agenzie su 5 del campione Banca d'Italia locano almeno un immobile ogni trimestre. L'affitto è quindi un'attività comune, ma questo non dice quante agenzie *gestiscono* le case dopo la firma, che è il caso di Connetto.
- **Agenzie che gestiscono affitti:** nessuna statistica le isola. Il codice 68.32 non serve da indicatore: è fatto soprattutto di amministratori di condominio (circa 12 mila contro poche centinaia nella «gestione immobiliare» negli studi di settore del 2014–2015). Un'agenzia che gestisce affitti registra di solito la mediazione come attività prevalente, quindi resta dentro 68.31. La quota va stimata con un'ipotesi esplicita e verificata sul campo.
- **Agenzie piccole come l'agenzia pilota:** quasi tutte sono microimprese, ma la quota sotto le 3 persone non è stata letta e forse non è nelle tavole standard.
- **Case in gioco:** circa 3,6 milioni di abitazioni dichiarate locate (2020) e oltre 1 milione di nuovi contratti l'anno (2025). Quante siano gestite da un'agenzia non è noto: questo fattore resta un'ipotesi del piano.

### Cosa resta da leggere

Le letture sotto richiedono che la rete della sessione consenta `www.istat.it`, `esploradati.istat.it` (e `dati.istat.it`), `ec.europa.eu`, `www.agenziaentrate.gov.it`, `www.bancaditalia.it` e `www1.finanze.gov.it`, oppure una sessione sul computer dell'utente:
1. ISTAT, registro delle imprese attive: imprese e addetti 2023 per 68.31 e 68.32, per classe di addetti e per regione.
2. Eurostat, `sbs_sc_ovw`: Italia, classe 68.31, imprese per classe di addetti.
3. Banca d'Italia, nota metodologica del sondaggio sulle abitazioni: universo da cui è estratto il campione di agenzie (può dare un altro conteggio).
4. MEF, statistiche degli ISA, file «Classificazione per attività economica» 2023: soggetti dell'indice per la mediazione immobiliare.
5. OMI, Rapporto Immobiliare 2026: perimetro della tabella 45 rispetto al «milione» del testo.

## Fonti

Tutte lette il 18/12/2026 tramite gli estratti del motore di ricerca (vedi l'avvertenza in alto).

ISTAT
- Struttura di ATECO 2025 (13/3/2025): https://www.istat.it/wp-content/uploads/2025/03/Struttura-ATECO-2025-italiano.pdf
- ATECO 2025, linee guida: https://www.istat.it/wp-content/uploads/2025/10/Ateco-2025.-1.-Linee-guida-tecnico-metodologiche-Ebook.pdf
- ATECO 2025, pagina e note esplicative (note non lette): https://www.istat.it/classificazione/ateco-2025/ e https://www.istat.it/wp-content/uploads/2025/03/Note-esplicative-ATECO-2025-italiano.pdf
- Annuario statistico italiano 2025, cap. 14 «Imprese»: https://www.istat.it/storage/ASI/2025/capitoli/C14.pdf
- Registro statistico delle imprese attive 2023, tavole e nota metodologica (tavole non lette): https://www.istat.it/tavole-di-dati/registro-statistico-delle-imprese-attive-anno-2023/ e https://www.istat.it/wp-content/uploads/2025/07/Nota-metodologica-Registro-2023.pdf
- Banca dati, «Imprese e addetti» (non interrogata): http://dati.istat.it/Index.aspx?DataSetCode=DICA_ASIAUE1P
- Abitazioni occupate, anni 2021–2023: https://www.istat.it/wp-content/uploads/2026/02/Abitazioni-occupate-Anni-2021-2023.pdf
- Audizione sulle politiche per la casa (6/9/2022): https://www.istat.it/it/files/2022/09/Istat-Audizione-Politiche-per-la-Casa_06_09_22.pdf

Eurostat (non interrogato)
- Statistiche d'impresa per classe di addetti: https://ec.europa.eu/eurostat/databrowser/view/SBS_SC_OVW/
- Statistiche dettagliate dei servizi, 2005–2020: https://ec.europa.eu/eurostat/databrowser/view/SBS_NA_1A_SE_R2__custom_2300618/default/table?lang=en

InfoCamere
- Movimprese: https://www.infocamere.it/movimprese

Agenzia delle Entrate e MEF
- Rapporto Immobiliare 2026, settore residenziale: https://www.agenziaentrate.gov.it/portale/documents/20143/263076/RI2026_Residenziale20260521.pdf
- Comunicato stampa del 21/5/2026: https://www.agenziaentrate.gov.it/portale/cs-21-maggio-2026
- Statistiche OMI residenziali, I e III trimestre 2026: https://www.agenziaentrate.gov.it/portale/documents/d/guest/statisticheomi_res_i_2026 e https://www.agenziaentrate.gov.it/portale/documents/d/guest/statisticheomi_res_iii_2026
- Statistiche regionali 2026, esempio Lombardia: https://www.agenziaentrate.gov.it/portale/documents/20143/10101383/SR2026_LOMBARDIA.pdf/40f1c3b6-9dcc-c574-265d-2be5854fba15
- Gli immobili in Italia 2023, cap. 5 «Le locazioni delle abitazioni»: https://www.agenziaentrate.gov.it/portale/documents/20143/5327584/Gli+immobili+in+Italia_2023_cap_5.pdf/393cd967-8910-5ed7-a13b-7b3257adb09e
- Studio di settore YG39U, cluster (aprile 2016, non definitivo): https://www.agenziaentrate.gov.it/portale/documents/20143/360003/aprile2016+-+Cluster+YG39U_Cluster+YG39U+-+Agenzie+di+mediazione+immobiliare.pdf/475e42b9-7aaa-7da3-9a2a-469ccb72993f
- Studio di settore UG39U, cluster: https://www.agenziaentrate.gov.it/portale/documents/20143/440473/UG39U_UG39U+-+Agenzie+di+mediazione+immobiliare.pdf/2142b9ed-fac4-d05a-2725-7d817cd2af60
- Studio di settore WK16U, nota tecnica (2015): https://www1.agenziaentrate.it/settore/studiapprovati/note_tecniche_professionisti_2015/nota_tecnica_WK16U.pdf
- Studio di settore WK16U, cluster (luglio 2014, non definitivo): https://www.agenziaentrate.gov.it/portale/documents/20143/435615/WK16U+cluster+luglio2014_Cluster+WK16U+-Amministrazione+di+condomini,+gestione+di+beni+immobili+per+conto+terzi+e+servizi+integrati.pdf/6e3964b6-9778-7019-269e-58bb6130a221
- Studio di settore UK16U, nota tecnica (titolo di 68.32.00): https://www1.agenziaentrate.gov.it/settore/studiapprovati/noteuk_2009/nota_tecnica_uk16u.pdf
- MEF, analisi dei dati ISA 2023 (tabelle per attività non lette): https://www1.finanze.gov.it/finanze/pagina_dichiarazioni/public/contenuti/Analisi_dati_ISA_2023.pdf

Banca d'Italia
- Sondaggio sul mercato delle abitazioni, III trimestre 2026 (18/11/2026): https://www.bancaditalia.it/pubblicazioni/sondaggio-abitazioni/2026-sondaggio-abitazioni/03/statistiche_SAB_20261118.pdf
- Stesso sondaggio, II trimestre 2026 (12/8/2026): https://www.bancaditalia.it/pubblicazioni/sondaggio-abitazioni/2026-sondaggio-abitazioni/02/statistiche_SAB_20260812.pdf
- Nota metodologica (non letta): https://www.bancaditalia.it/pubblicazioni/metodi-e-fonti-note/metodi-note-2022/metodologia.pdf

Associazioni (fonti di parte)
- FIAIP, «Chi siamo»: https://www.fiaip.it/chi-siamo/
- FIAIP, «Monitora turistico» estate 2024: https://www.fiaip.it/wp-content/uploads/2024/06/Fiaip-Monitora-Turistico-Estate-2024-rev.sitoFiaip.pdf
- FIMAA, «Scopri FIMAA»: https://fimaa.it/scopri-fimaa/
- FIMAA, memoria al Senato sul DL Milleproroghe 2025: https://www.senato.it/application/xmanager/projects/leg19/attachments/documento_evento_procedura_commissione/files/000/432/161/FIMAA_Federazione_Italiana_Mediatori_Agenti_D_affari.pdf
- ANAMA Confesercenti, «Chi siamo»: https://anama.confesercenti.it/homepage/chi-siamo/

Piste non primarie (solo per orientarsi)
- re2bit, classifica Wikicasa delle agenzie (11/11/2024): https://re2bit.com/2024/11/11/wikicasa-pubblica-la-classifica-delle-1-000-migliori-agenzie-immobiliari-italiane/
- FRIMM, report «Reti e aggregazioni 2023»: https://news.frimm.com/2024/03/11/e-uscito-il-report-reti-e-aggregazioni-2023-mls-agent-re-si-conferma-lmls-piu-utilizzato-in-italia/
- registroaziende.it, codice 68.31: https://registroaziende.it/ateco/68.31
- codiceateco2025.it, codice 68.31: https://codiceateco2025.it/68.31
