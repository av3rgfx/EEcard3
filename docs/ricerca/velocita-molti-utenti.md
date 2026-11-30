# Velocità con molti utenti: prova di carico, misure stabili, letture del database e dati grandi

Ricerca del 29 novembre 2026 per il ticket [Velocità con molti utenti](../../.scratch/costruzione-percorso-1/issues/11-velocita-molti-utenti.md). Pagine ufficiali scaricate con `curl` e lette come testo; versioni lette dal registro npm, da Docker Hub, crates.io, Maven Central e PyPI; codice di `drizzle-orm@0.45.4` e `drizzle-seed@0.3.1` letto dai pacchetti npm scaricati nello scratchpad. Nulla installato nel progetto o in modo globale, nessun account aperto, nessun servizio provato. Nessun repository dei tentativi precedenti consultato. **La prova locale sui tempi (domanda 5) non è stata fatta:** Docker è presente ma il suo servizio era spento e avviarlo non è stato permesso dalle regole della sessione; un tentativo con un PostgreSQL 16 già presente nel contenitore è fallito per i permessi delle cartelle ed è stato annullato.

Legenda: **Fonte** = ciò che dice la fonte; **Inferenza** = ciò che ne deduce l'agente; **Da verificare** = non confermato.

## 1. Programmi per la prova di carico

### 1.1 Due modi di simulare gli utenti [1][2][19][23]
- **Fonte:** k6 distingue il modello **chiuso** (un utente simulato parte con il giro successivo solo quando il precedente è finito) dal modello **aperto** (i giri partono a ritmo fisso, qualunque sia la risposta). Nel modello chiuso, se il server rallenta arrivano meno richieste e il risultato sembra migliore del vero: è il problema chiamato «coordinated omission» [1].
- **Fonte:** in k6 il modello aperto si ottiene con `constant-arrival-rate` o `ramping-arrival-rate`: `rate` giri per `timeUnit`, `preAllocatedVUs` utenti pronti, `maxVUs` tetto; se gli utenti non bastano, i giri saltati si contano in `dropped_iterations` [2].
- **Fonte:** autocannon corregge i tempi per la coordinated omission quando si fissa un ritmo (`overallRate` o `connectionRate`) [19]; oha lo fa con `--latency-correction` solo insieme a `-q` [23].
- **Inferenza:** per «tutti pagano la mattina del 1°» serve il modello aperto: gli inquilini arrivano quando vogliono, non aspettano che il server abbia risposto agli altri.

### 1.2 Confronto

| | k6 | Artillery | autocannon |
|---|---|---|---|
| Licenza e versione (29/11/2026) | AGPL-3.0 [9]; immagine 2.4.0 del 12/11/2026, ramo 1.x ancora aggiornato (1.8.3) [10] | MPL-2.0 [18]; `artillery` 2.0.34 [20] | MIT; 9.0.0 [20] |
| Installazione senza installazione globale | binario unico da scaricare o immagine `grafana/k6`; con browser `grafana/k6:*-with-browser` [4] | dipendenza di sviluppo npm o `npx artillery@latest`; Node ≥ 22.18 [16][20] | dipendenza di sviluppo npm [19] |
| Modello aperto | sì, esecutori ad arrivi [1][2] | `arrivalRate` = nuovi utenti al secondo, `maxVusers` tetto [13] | sì, con ritmo fisso e correzione [19] |
| Scena con accesso e pagamento | script JavaScript; ogni utente ha il suo barattolo di cookie e salva da solo i cookie `Set-Cookie` [5] | flussi in YAML/JS con cattura dei valori [13] | richieste in sequenza con `setupRequest`/`onResponse` scritte a mano [19] |
| p95/p99 ed errori | `http_req_duration` p(95)/p(99), `http_req_failed` [3] | `http.response_time.p95/p99` [14] | tabella con 2,5%, 50%, 97,5%, 99%; errori non-2xx separati [19] |
| Rosso automatico | `thresholds`: se una soglia salta, uscita con codice diverso da zero; `abortOnFail` ferma prima [3] | `ensure`: soglie e condizioni, uscita non-zero [14] | nessuna soglia pronta: va scritta col modulo programmatico (inferenza) |
| Browser vero | modulo browser con Chromium e Web Vitals [6] | motore Playwright incluso; un utente = un contesto del browser, «molta più CPU e memoria» se un browser per utente [15] | no |
| Dati inviati fuori | rapporto d'uso anonimo a ogni avvio, si spegne con `K6_NO_USAGE_REPORT` o `--no-usage-report` [7] | telemetria accesa, si spegne con `ARTILLERY_DISABLE_TELEMETRY` [17] | nessuno citato [19] |
| GitHub Actions | azioni ufficiali `grafana/setup-k6-action` (installa k6 e, a scelta, Chrome) e `grafana/run-k6-action` [11][12] | comando npm in un passo (inferenza) | comando npm in un passo (inferenza) |

- **Fonte:** Artillery fissa una versione di Playwright per ogni rilascio (2.0.34 dipende da `playwright` 1.62.1; il progetto ha `@playwright/test` 1.65.1) [15][20].
- **Fonte, altri:** Locust (MIT, 2.47.0 su PyPI) usa utenti con attese fra i compiti, cioè il modello chiuso salvo `constant_throughput` [21]; Gatling (Apache-2.0, 3.16.1) ha profili aperti come `constantUsersPerSec` [22]; oha (MIT, 1.17.0) è un comando Rust per una sola pagina [23].
- **Inferenza sulla licenza AGPL di k6:** usarlo come programma esterno, senza modificarlo né distribuirlo, non tocca il codice dell'app. Non serve un parere per questo uso; servirebbe se lo si modificasse e offrisse ad altri.
- **Da verificare:** nella sessione cloud il servizio Docker non era acceso e le pagine «release» di GitHub sono bloccate dal proxy della sessione: scaricare il binario di k6 lì va provato. Artillery e autocannon arrivano da npm, che funziona.

## 2. Scalingo e la prova di carico

### 2.1 Permesso e preavviso [24][33]
- **Fonte:** la prova di carico (anche «smoke» o di durata) è ammessa **solo dopo richiesta al supporto** con: nome dell'app, regione, **indirizzi IP di partenza**, indirizzi colpiti, richieste al minuto, dimensione delle richieste, fascia oraria con inizio e fine. Solo in orario d'ufficio: 9–12 e 14–18, ora di Parigi. Risposta **entro 7 giorni lavorativi**. Prove fuori da questa procedura fanno scattare le protezioni: blocco dell'IP, sorveglianza, fino alla sospensione dell'account [24].
- **Fonte:** le condizioni generali vietano gli atti che rallentano o interrompono la piattaforma [33].
- **Inferenza:** la «mattina del 1°» si simula in una fascia autorizzata, non il vero 1° alle 8. La richiesta va mandata almeno due settimane prima della seconda accensione. Serve un IP di partenza fisso: i runner GitHub cambiano IP e girano su AWS o Azure [36], l'IP della sessione cloud non è noto; resta il computer Arch (**da verificare** se l'IP di casa è fisso).

### 2.2 Limiti che la prova incontrerà [25][27][28][29][30]
- **Fonte, router:** coda di **50 richieste per contenitore web**; oltre, il router risponde 503. Tempo: 30 secondi per i primi dati della risposta, poi 60 secondi fra un invio e l'altro; oltre, 504 [25].
- **Fonte, contenitori:** S = 256 MB con priorità CPU **bassa**; M = 512 MB con priorità **standard**; circa 7,20 € e 14,40 € ogni 30 giorni [27].
- **Fonte, PostgreSQL Starter:** un solo nodo, senza alta disponibilità [29]; connessioni massime 60 per GB di RAM sulle risorse condivise: piano 512M = **30 connessioni**, 1G = 60, 2G = 120 [28][29]. Il punto d'ingresso HAProxy chiude le connessioni del server inattive da 30 minuti [30].
- **Fonte, pool:** il supporto consiglia di riusare le connessioni con un pool [32]; il pool di `pg` ne tiene 10 se non si dice altro [63].
- **Fonte:** in PostgreSQL il numero massimo di connessioni si fissa solo all'avvio del server [56]; su Scalingo dipende dal piano [29]. Le metriche da guardare per scegliere la misura del contenitore sono CPU, memoria, tempi di risposta ed errori [34].
- **Inferenza:** con un solo processo Node, un pool di circa 10 connessioni lascia spazio su 30 per console, migrazioni e lavori programmati. Una prova sul contenitore S non dice nulla del contenitore M, perché cambia la priorità della CPU.

### 2.3 Cosa si vede durante la prova [26][31][32]
- **Fonte:** grafici dell'app su 3–72 ore: richieste al minuto con errori 5xx, tempo di risposta **mediana, p95 e p99** misurato dal router, CPU e memoria per tipo di contenitore. I 503 e 504 possono venire dal router [26].
- **Fonte:** per il database: CPU, memoria, disco e operazioni di lettura/scrittura; statistiche delle query con `pg_stat_statements`, da accendere a mano perché pesano sulle prestazioni [31]. La guida suggerisce di cercare le query lente eseguite più di 200 volte [32].
- **Da verificare:** se sul piano Starter si possono accendere `auto_explain` o `log_min_duration_statement` (richiedono permessi speciali [49][50]).

## 3. Misure dei tempi che non falliscono a caso

### 3.1 Le macchine dei controlli [35][36][40]
- **Fonte:** per i repository pubblici `ubuntu-latest` ha **4 CPU, 16 GB di RAM, 14 GB di disco**, gratis (privati: 2 CPU, 8 GB) [35]. I runner Linux da 2 e 4 CPU girano **su AWS o su Azure**, scelti in automatico [36].
- **Fonte:** Playwright consiglia **un solo worker** nei controlli «per stabilità e ripetibilità» [40]; tempo massimo di un test 30 s, delle verifiche `expect` 5 s [39]; i test ripetuti dopo un errore esistono per i test instabili [41].
- **Fonte:** k6 ricorda di confrontare solo giri identici: stesso carico, stessa scena, stessi dati, stesso ambiente [8].
- **Inferenza:** due giri dello stesso controllo possono cadere su macchine diverse: un tempo massimo stretto in millisecondi fallirà a caso. Lo stesso vale per la sessione cloud e, in misura minore, per Arch.

### 3.2 Strumenti per misurare [42][44][45][46][47]
- **Fonte:** Node offre `performance.now()` e gli istogrammi di `perf_hooks` [42]. tinybench (MIT, 6.2.5) scarta i giri di riscaldamento (almeno 250 ms e 16 chiamate), dà mediana, percentili e margine d'errore, e avvisa quando il timer è troppo grossolano [45]. Vitest (5.1.2) usa tinybench, separa i benchmark dai test e offre confronti con margine `delta` e ripetizioni «perché i benchmark sono rumorosi» [44].
- **Fonte:** `EXPLAIN (ANALYZE, BUFFERS)` conta i blocchi letti dalla memoria (hit) e dal disco (read) [46]. I tempi di `EXPLAIN ANALYZE` hanno un costo di misura proprio, e i piani di una tabella minuscola non valgono per una grande: su una tabella di una sola pagina il database sceglie quasi sempre la lettura completa [47].
- **Inferenza (non misurata qui):** a parità di dati e di piano, il numero di query e di blocchi toccati non dipende dalla macchina; il tempo sì. Quindi: **rosso** sulle misure fisse (query per pagina, letture complete su tabelle grandi, blocchi entro un tetto); per il tempo, riscaldamento, mediana di più giri e un tetto largo (per esempio 3–5 volte il valore tipico), rosso solo oltre il tetto. I piani si controllano solo sui dati grandi.

## 4. Letture una riga alla volta (N+1) e indici mancanti

### 4.1 Drizzle 0.45 [57][58][59]
- **Fonte (codice di 0.45.4):** l'interfaccia `Logger` ha un solo metodo `logQuery(query, params)`, chiamato per ogni istruzione prima di eseguirla, senza durata [59]. Si passa con `drizzle(..., { logger })` [57].
- **Fonte (codice di 0.45.4):** le query relazionali `db.query...findMany({ with })` costruiscono **una sola istruzione SQL**, con `left join lateral` e `json_agg` per le relazioni annidate [58][59]. `.prepare(nome)` prepara l'istruzione una volta [59].
- **Fonte:** il sito di Drizzle ora mostra la documentazione della 1.0 (in «rc» sul registro npm [20]); la pagina delle query relazionali della 0.x non è più raggiungibile: i fatti sopra vengono dal codice del pacchetto.
- **Fonte:** `AsyncLocalStorage` di Node è stabile e va preferito a soluzioni fatte a mano; `run()` è da preferire a `enterWith()` [43].
- **Fonte:** Better Auth verifica la sessione a ogni richiesta leggendo il database, salvo accendere `cookieCache` (un cookie firmato di breve durata; una sessione revocata resta valida fino alla sua scadenza) [64].
- **Inferenza:** un contatore in `AsyncLocalStorage` aperto all'inizio di ogni richiesta, più un `Logger` che lo incrementa, dà il numero di query per pagina, sia nei test sia nei registri.

### 4.2 PostgreSQL 17 [48]–[53]
- **Fonte:** `pg_stat_statements` richiede `shared_preload_libraries` e un riavvio; dà per ogni query `calls`, `rows`, tempi e blocchi; `pg_stat_statements_reset()` azzera [48]. `auto_explain` scrive nel registro i piani delle query oltre `log_min_duration` (0 = tutte), con `log_analyze` e `log_buffers` [49]. `log_min_duration_statement` registra la durata delle query lente [50]. `pg_stat_user_tables.seq_scan` conta le letture complete per tabella [51].
- **Fonte:** una chiave esterna **non crea l'indice** sulle colonne che puntano; spesso conviene crearlo, perché cancellare o cambiare la riga puntata obbliga a cercare fra quelle che puntano [52]. Il catalogo `pg_constraint` (`contype = 'f'`, `conkey`) confrontato con `pg_index.indkey` mostra le chiavi esterne senza indice [53].
- **Fonte:** nei controlli GitHub un servizio accetta `command`, che passa argomenti all'immagine [37]; l'immagine ufficiale `postgres` accetta `-c nome=valore` [38]. Quindi `command: -c shared_preload_libraries=pg_stat_statements,auto_explain` si può dare al servizio `postgres:17`.

### 4.3 Opzioni per i test (inferenza)
- **Test A, query per pagina:** per ogni loader e action principale, con i dati grandi, si conta il numero di query e si confronta con un tetto scritto nel test. In più si ripete con una casa che ha 1 canone e una che ne ha 60: **il numero deve restare uguale**. Se cresce con le righe, è una lettura una riga alla volta. Misura fissa, non dipende dalla macchina. Il conteggio include la lettura della sessione [64].
- **Test B, schema:** una query sul catalogo che fallisce se una chiave esterna non ha indice (salvo eccezioni scritte nel test).
- **Test C, piani:** `EXPLAIN (FORMAT JSON, BUFFERS)` delle query principali sui dati grandi: rosso se compare `Seq Scan` su una tabella grande o se i blocchi superano un tetto. Più fragile di A e B se il database cambia piano; da tenere su poche query.
- **Regola per gli agenti (proposta):** «Nessuna query dentro un ciclo: per i dati collegati usare `with` delle query relazionali o una join. Ogni nuova chiave esterna ha il suo indice. Ogni nuovo loader o action entra nel test del numero di query con il suo tetto. Chi alza un tetto spiega perché nel commit.» OCR, in revisione, controlla le stesse cose.

### 4.4 Generare i dati grandi [54][55][60][61][62]
- **Fonte:** `drizzle-seed` 0.3.1, Apache-2.0, richiede `drizzle-orm` ≥ 0.36.4 [20][61]. Dati **ripetibili** con lo stesso numero `seed`; `count` per tabella, relazioni con `with`, pesi casuali, `reset` con `TRUNCATE ... CASCADE`; un'opzione `version` tiene fissi i generatori quando la libreria li cambia [60]. Il codice inserisce a gruppi fino a 10.000 righe [61].
- **Fonte:** Faker (MIT, 10.6.0) è ripetibile con `faker.seed(n)`, ma cambia valori fra versioni e le date relative dipendono da «oggi»: va fissata una data con `setDefaultRefDate` [62].
- **Fonte:** in PostgreSQL `generate_series` produce serie di numeri o date e `setseed` fissa i numeri casuali di `random()` [54]; per caricare molte righe `COPY` costa molto meno di tanti `INSERT` [55].
- **Fonte:** nessuna delle fonti lette dà tempi di generazione.
- **Inferenza:** circa 2.000 case × 60 mesi = 120.000 canoni, più ricevute dello stesso ordine e qualche migliaio di persone e rapporti: pochi minuti con inserimenti a gruppi (**da misurare**). `drizzle-seed` è comodo per tabelle semplici, ma le regole del dominio (un rapporto attivo per periodo, canoni dentro le date del contratto, una ricevuta per pagamento) si scrivono meglio in un generatore nostro: Faker con seme, data fissa e versione bloccata, oppure SQL con `generate_series` e `setseed` per la parte voluminosa.

## 5. Prova locale

Non fatta (vedi in alto). Nessun numero misurato in questa ricerca.

## Cosa serve alle decisioni del ticket

Tutto in questa sezione è **inferenza** dai fatti sopra.

1. **Dati grandi.** Opzioni: (a) `drizzle-seed`: pronto, ripetibile, ma regole del dominio da forzare; (b) generatore nostro in TypeScript con Faker a seme e data fissa: legge le stesse regole dell'app, più codice; (c) SQL con `generate_series`: il più veloce per i volumi, meno leggibile per le regole. **Più adatta:** (b) per case, persone e rapporti, con (c) solo se i 5 anni di canoni risultano lenti. Grandezza: 2.000 case e 5 anni bastano per far scegliere al database i piani «da grande» [47].
2. **Tempi massimi e misura stabile.** Opzioni: (a) tempi stretti a ogni pezzo: falliscono a caso sui runner AWS/Azure [36]; (b) solo misure fisse (query, piani, blocchi): stabili, ma non vedono un rendering lento; (c) misure fisse come rosso + tempo con riscaldamento, mediana di 5 giri e tetto largo, Playwright con un worker [40]. **Più adatta:** (c). I numeri dei tetti si fissano dopo le prime misure vere, non prima.
3. **Letture una riga alla volta.** Opzioni: (a) solo regola e revisione OCR; (b) test A (query per pagina, con prova 1 contro 60 righe) + test B (chiavi esterne senza indice); (c) anche test C sui piani. **Più adatta:** (b) dalle fondamenta, perché è deterministica; `pg_stat_statements` e `auto_explain` accesi nel servizio `postgres:17` dei controlli come aiuto alla diagnosi, non come rosso.
4. **Prova di carico.** Programma: **k6** (modello aperto, soglie che danno rosso, cookie per utente, binario unico); alternativa Artillery se si vuole tutto da npm (telemetria da spegnere); autocannon solo per una pagina. Scena: se tutti gli inquilini di 2.000 case pagano in un'ora sono circa 0,6 arrivi al secondo; con 5–6 richieste per giro (accesso, casa, canone, pagamento simulato, ricevuta) circa 3–4 richieste al secondo. Proposta: un gradino al ritmo atteso, uno a 5 volte e uno a 10 volte, soglie p95 e errori < 1%, guardando 503 (coda di 50 [25]) e connessioni (30 [28]). Accessi: Better Auth limita l'accesso a 3 tentativi ogni 10 secondi per IP [65], quindi le sessioni vanno create prima, piano piano o con dati preparati, senza spegnere le protezioni dell'app vera. Pagamento: solo dati inventati, nessun fornitore reale. Da Arch con IP dichiarato, dopo l'autorizzazione di Scalingo (7 giorni lavorativi, orario d'ufficio [24]) e dell'utente.

## Non letto o non verificato

- API e pagine «release» di GitHub per k6, Artillery, Locust, Gatling, oha: rifiutate dal proxy della sessione (403). Versioni lette invece da Docker Hub, npm, PyPI, crates.io e Maven Central; licenze dai file LICENSE.
- `https://doc.scalingo.com/platform/internals/limits`: 404.
- Pagina della documentazione Drizzle sulle query relazionali 0.x: il sito mostra la 1.0; fatti verificati nel codice del pacchetto 0.45.4.
- Pagina della telemetria di Artillery: letta solo dal codice HTML (contenuto caricato da script).
- Non verificati: download del binario k6 nella sessione cloud; IP fisso del computer Arch; `auto_explain` sul piano Starter di Scalingo; tempi di generazione dei dati grandi; stabilità dei blocchi di `EXPLAIN` (prova locale non fatta).

## Fonti

Tutte lette il 29/11/2026.

1. k6, Open and closed models: https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/
2. k6, Constant arrival rate: https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-arrival-rate/
3. k6, Thresholds: https://grafana.com/docs/k6/latest/using-k6/thresholds/
4. k6, Install k6: https://grafana.com/docs/k6/latest/set-up/install-k6/
5. k6, Cookies: https://grafana.com/docs/k6/latest/using-k6/cookies/
6. k6, Browser module: https://grafana.com/docs/k6/latest/using-k6-browser/
7. k6, Usage collection: https://grafana.com/docs/k6/latest/set-up/usage-collection/
8. k6, Automated performance testing: https://grafana.com/docs/k6/latest/testing-guides/automated-performance-testing/
9. k6, licenza: https://raw.githubusercontent.com/grafana/k6/master/LICENSE.md
10. Docker Hub, tag di grafana/k6: https://hub.docker.com/v2/repositories/grafana/k6/tags?page_size=40&ordering=last_updated
11. Azione setup-k6-action: https://raw.githubusercontent.com/grafana/setup-k6-action/main/README.md
12. Azione run-k6-action: https://raw.githubusercontent.com/grafana/run-k6-action/main/README.md
13. Artillery, Test script: https://www.artillery.io/docs/reference/test-script
14. Artillery, ensure: https://www.artillery.io/docs/reference/extensions/ensure
15. Artillery, motore Playwright: https://www.artillery.io/docs/reference/engines/playwright
16. Artillery, installazione: https://www.artillery.io/docs/get-started/get-artillery
17. Artillery, telemetria: https://www.artillery.io/docs/resources/core/telemetry
18. Artillery, licenza: https://raw.githubusercontent.com/artilleryio/artillery/main/LICENSE.txt
19. autocannon, README: https://raw.githubusercontent.com/mcollina/autocannon/master/README.md
20. Registro npm (`npm view`): https://registry.npmjs.org/ per artillery, artillery-engine-playwright, autocannon, drizzle-orm, drizzle-seed, @faker-js/faker, tinybench, vitest, @playwright/test, pg
21. Locust: https://docs.locust.io/en/stable/writing-a-locustfile.html, https://raw.githubusercontent.com/locustio/locust/master/LICENSE, https://pypi.org/project/locust/
22. Gatling: https://docs.gatling.io/concepts/injection/, https://raw.githubusercontent.com/gatling/gatling/main/LICENSE.txt, https://repo1.maven.org/maven2/io/gatling/gatling-core/maven-metadata.xml
23. oha: https://raw.githubusercontent.com/hatoo/oha/master/README.md, https://crates.io/api/v1/crates/oha
24. Scalingo, Application External Testing: https://doc.scalingo.com/security/procedures/external-testing
25. Scalingo, Routing: https://doc.scalingo.com/platform/networking/public/routing
26. Scalingo, Application Metrics: https://doc.scalingo.com/platform/app/metrics
27. Scalingo, prezzi dei contenitori: https://scalingo.com/pricing
28. Scalingo, piani PostgreSQL: https://scalingo.com/databases/postgresql
29. Scalingo, PostgreSQL Features: https://doc.scalingo.com/databases/postgresql/about/features
30. Scalingo, PostgreSQL Limitations: https://doc.scalingo.com/databases/postgresql/about/limitations
31. Scalingo, Monitoring (Shared Resources): https://doc.scalingo.com/databases/postgresql/shared-resources/guides/monitoring
32. Scalingo, PostgreSQL Troubleshooting: https://doc.scalingo.com/databases/postgresql/troubleshooting
33. Scalingo, Terms of Service: https://scalingo.com/terms-of-service
34. Scalingo, Choosing container size: https://doc.scalingo.com/platform/app/scaling/choosing-container-size
35. GitHub, GitHub-hosted runners reference: https://docs.github.com/en/actions/reference/runners/github-hosted-runners
36. GitHub, GitHub-hosted runners (cloud): https://docs.github.com/en/actions/concepts/runners/github-hosted-runners
37. GitHub, Workflow syntax (services command): https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
38. Immagine Docker postgres: https://raw.githubusercontent.com/docker-library/docs/master/postgres/content.md
39. Playwright, Timeouts: https://playwright.dev/docs/test-timeouts
40. Playwright, Continuous Integration: https://playwright.dev/docs/ci
41. Playwright, Retries: https://playwright.dev/docs/test-retries
42. Node.js, perf_hooks: https://nodejs.org/api/perf_hooks.html
43. Node.js, Asynchronous context tracking: https://nodejs.org/api/async_context.html
44. Vitest, Benchmarking: https://vitest.dev/guide/benchmarking.html
45. tinybench, README: https://raw.githubusercontent.com/tinylibs/tinybench/main/README.md
46. PostgreSQL 17, EXPLAIN: https://www.postgresql.org/docs/17/sql-explain.html
47. PostgreSQL 17, Using EXPLAIN: https://www.postgresql.org/docs/17/using-explain.html
48. PostgreSQL 17, pg_stat_statements: https://www.postgresql.org/docs/17/pgstatstatements.html
49. PostgreSQL 17, auto_explain: https://www.postgresql.org/docs/17/auto-explain.html
50. PostgreSQL 17, Error reporting and logging: https://www.postgresql.org/docs/17/runtime-config-logging.html
51. PostgreSQL 17, Cumulative statistics: https://www.postgresql.org/docs/17/monitoring-stats.html
52. PostgreSQL 17, Constraints: https://www.postgresql.org/docs/17/ddl-constraints.html
53. PostgreSQL 17, pg_constraint e pg_index: https://www.postgresql.org/docs/17/catalog-pg-constraint.html, https://www.postgresql.org/docs/17/catalog-pg-index.html
54. PostgreSQL 17, generate_series e setseed: https://www.postgresql.org/docs/17/functions-srf.html, https://www.postgresql.org/docs/17/functions-math.html
55. PostgreSQL 17, Populating a database: https://www.postgresql.org/docs/17/populate.html
56. PostgreSQL 17, max_connections: https://www.postgresql.org/docs/17/runtime-config-connection.html
57. Drizzle, Logging: https://orm.drizzle.team/docs/goodies#logging
58. Drizzle, Relational queries: https://orm.drizzle.team/docs/rqb
59. Codice di drizzle-orm 0.45.4 (logger.d.ts, pg-core/dialect.js, pg-core/query-builders/query.js, node-postgres/session.js): https://registry.npmjs.org/drizzle-orm/-/drizzle-orm-0.45.4.tgz
60. drizzle-seed, documentazione: https://orm.drizzle.team/docs/seed-overview, https://orm.drizzle.team/docs/seed-versioning
61. Codice e README di drizzle-seed 0.3.1: https://registry.npmjs.org/drizzle-seed/-/drizzle-seed-0.3.1.tgz
62. Faker, Usage: https://fakerjs.dev/guide/usage.html
63. node-postgres, Pool: https://node-postgres.com/apis/pool
64. Better Auth, Session management: https://www.better-auth.com/docs/concepts/session-management
65. Better Auth, Rate limit: https://www.better-auth.com/docs/concepts/rate-limit
