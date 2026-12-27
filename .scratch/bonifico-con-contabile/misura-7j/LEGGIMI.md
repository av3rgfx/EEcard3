# La memoria con le foto (sessione 7j, 27/12/2026)

**Prima misura: non sta sotto 230 MB.** Il picco è 243, 247 e 244 MB in tre prove. Resta scritto così: finché una misura nuova non passa, vale la
riserva della scelta I, «solo PDF». L'orchestratrice ha dato **un secondo tentativo, l'ultimo**, con più foto rifiutate prima di aprirle: è più sotto.

`prototipo.patch` è codice **usa e getta**: serve solo a rifare la misura, non va unito all'app.

## Che cosa si misura
L'app gira in un contenitore da 256 MB **senza swap**, su una copia dei dati grandi inventati. Il carico è quello della 6f: contabili da 20 MB caricate
e aperte da ƎE, incassi con ricevuta, anteprime, pagine dei clienti e di lavoro, contabili da 20 MB di chi abita. In più, due clienti mandano dieci foto
ciascuno, tutte insieme, e le uniscono cinque alla volta. Le foto si riscrivono **una per volta**, con sharp 0.35.6, in un programma a parte che si apre
e si chiude. La memoria è quella di **tutto** ciò che gira nel contenitore, letta da fuori ogni 4 millesimi di secondo, con due conti:
- **ferma:** quella che il sistema non può riprendersi. È il conto della 6f, che dava 176;
- **docker stats:** comprende una parte dei file letti da poco, che il sistema può riprendersi.

## I numeri della prima misura
Il programma con cui sono stati presi è nel commit `fe7f025`.

In tutte le prove l'app è rimasta accesa e nessun programma è stato chiuso per memoria finita.

| Carico | Durata | Ferma | docker stats |
|---|---|---|---|
| Senza foto | 30 s | 176 MB | 223 MB |
| **Foto miste, un terzo per tipo** (tre prove) | 45 s | **243, 247, 244 MB** | 243, 247, 253 MB |
| Solo «progressive» da 8 milioni di punti, colore pieno | 30 s | 251 MB | 251 MB |
| Solo normali da 8 milioni di punti | 30 s | 220 MB | 237 MB |
| Solo già ridotte come farà il telefono, 1414×2000 (due prove) | 30 s | 206, 207 MB | 255, 229 MB |

- **Chi pesa al picco** (memoria propria, foto miste, due prove): l'app 158 e 155 MB, il programma delle foto 84 MB tutte e due le volte.
- **Il programma delle foto da solo:** 46–50 MB con la foto del telefono, 48–56 con quella normale da 8 milioni di punti, 80–95 con quella «progressiva».
- **I tempi**, foto miste: incasso con ricevuta mediana 0,8–0,9 s, al massimo 1,7; una foto mediana 7,2–7,9 s, al massimo 16,3, perché ne arrivano venti
  insieme; cinque foto unite mediana 11,7–19,1 s, al massimo 24,7.

*Da sapere:* il computer della prova ha 4 processori; il contenitore piccolo di Scalingo ne ha meno e con priorità bassa. Le prove da 30 s con un solo tipo
di foto sono una o due: dicono l'ordine di grandezza, non il numero esatto.

**La fila di questa prova.** I programmi (Typst per le ricevute e le anteprime, il controllo dei PDF che arrivano, le foto e la loro unione) stavano **già in
una fila sola**, con il banco davanti: una foto partiva solo quando nessun altro programma era acceso. Quindi i numeri misurano quel progetto, e il picco non
è la somma di più programmi: è l'app (155–158 MB sotto carico) più il solo programma delle foto (84). I quattro posti «al banco» di `ricevuta.server.ts`
sono un'altra cosa: quante registrazioni insieme tengono occupato il database. Fuori dalla fila resta solo il salvataggio di un PDF da 20 MB, uno per volta
e mai insieme a una foto: dentro, una ricevuta lo aspetterebbe.

## Che JPEG fa il browser
Provato con Chromium 159 (`canvas.toBlob` e `OffscreenCanvas.convertToBlob`, tre misure, cinque qualità): sempre **normale** (SOF0), a 3 colori, **in una
passata sola**. Il colore è ridotto (4:2:0), tranne a qualità 1 e con `OffscreenCanvas` senza qualità, dove è pieno (4:4:4). La foto più grande, 2000×2000 a
qualità 1, pesa circa 2 MB. **Safari e Firefox non sono provati:** si guardano nella 7k.

## Secondo tentativo: il progetto, scritto prima di misurarlo
Da qui in poi non cambia più. Se una prova non passa, si va alla riserva.
- **Una fila sola** per Typst, PDF che arrivano e foto, con il banco davanti: come nella prima prova. Due posti; ciò che arriva da fuori li prende tutti e due.
- **Si accetta solo il JPEG normale** (SOF0), a 8 bit, con 1 o 3 colori, tutti nella prima passata, fino a **4 milioni di punti compresi** (2000×2000 passa).
  Si guarda nei primi 256 KB, senza aprire la foto. Si rifiuta tutto il resto: progressivi, aritmetici, senza perdita, a 4 colori, in più passate, con due misure
  nello stesso file, con un inizio rovinato.
- **Il programma delle foto è più magro:** un filo solo (`--single-threaded`, `--v8-pool-size=0`, `UV_THREADPOOL_SIZE=1`) e nessuna memoria di riserva
  (`MALLOC_ARENA_MAX=1`, niente cache di sharp). Riceve solo queste due variabili.

**Le prove:** tre giri con le foto miste (un terzo del telefono, un terzo 2000×2000 normali, un terzo le peggiori), tre con solo **le peggiori ancora ammesse**
(2000×2000, colore pieno, 9 MB, da girare di 90 gradi), poi due con il tetto vero a **230 MB**, uno per tipo. Il carico non è alleggerito: le foto buone sono ancora
venti per volta, e in più ne arrivano sei da rifiutare (8 milioni di punti normale, 8 progressiva, 48 progressiva).

**Passa solo se, in tutti i giri:** il picco «ferma» è sotto 230 MB, l'app resta accesa, il sistema non chiude nessun programma per memoria finita, nessun
lavoro si perde, ogni ricevuta arriva entro i 5 secondi di oggi, attesa compresa.

## Secondo tentativo: i numeri (27/12/2026)
**Passa.** Il numero più alto dei sei giri è **229 MB**, e con il tetto vero a 230 MB il sistema non ha chiuso nessun programma. Il margine è quasi zero: chi
aggiunge memoria all'app sotto carico deve rifare la misura.

| Giro | Ferma | docker stats | L'app | Le foto | Ricevuta più lenta |
|---|---|---|---|---|---|
| Miste 1 | 212 MB | 234 MB | 153 MB | 53 MB | 1,6 s |
| Miste 2 | 225 MB | 250 MB | 166 MB | 53 MB | 1,6 s |
| Miste 3 | 213 MB | 235 MB | 154 MB | 53 MB | 2,2 s |
| Peggiori 1 | **229 MB** | 245 MB | 170 MB | 53 MB | 2,2 s |
| Peggiori 2 | 225 MB | 248 MB | 166 MB | 53 MB | 1,9 s |
| Peggiori 3 | 220 MB | 236 MB | 162 MB | 52 MB | 1,3 s |
| Tetto a 230, miste | 212 MB | 223 MB | 155 MB | 52 MB | 2,4 s |
| Tetto a 230, peggiori | 221 MB | 224 MB | 163 MB | 53 MB | 1,3 s |
| Controllo senza foto | 182 MB | 240 MB | 156 MB | nessuna (Typst 22) | 1,3 s |

- **La differenza fra un giro e l'altro la fa l'app** (153–170 MB), non il programma delle foto, che è fermo a 52–53.
- **I tempi:** incasso con ricevuta mediana 0,9–1,0 s (0,8 senza foto); una foto mediana 10–15 s, al massimo 22,5, perché ne arrivano ventisei insieme e aspettano anche
  il salvataggio dei PDF da 20 MB; un rifiuto 6–8 s, quasi tutto per far arrivare il file.
- **Una correzione fatta dopo aver visto i numeri, da sapere.** Negli otto giri il programma ha scritto «NON PASSA: nessun lavoro perso NO», per 11 o 12 anteprime con
  risposta 404. Sono le case dove il canone non si incassa in agenzia: lì l'anteprima non c'è, e l'incasso della stessa casa risponde «qui non si incassa» (409), nello
  stesso numero in ogni giro. Succede uguale senza foto: nel giro di controllo il programma, corretto, le conta una per una (12 su 12). Era sbagliata la mia regola, non l'app.
- **I JPEG normali in più passate** costano come i progressivi. Il programma da solo, sulla stessa foto 2000×2000: una passata 96–97 MB, tre passate 121, progressiva 120; se
  la foto è da girare 98–99, 108 e 107. Qui il conto comprende anche i file di Node in comune: vale la differenza, non il totale. Quindi rifiutarli è giusto.

## Come si rifà
Serve Docker. A macchina ferma, una prova per volta, circa un minuto l'una.

```sh
cd app && npm ci && npm run ambiente -- --senza-app && cd ..
cp -r app /tmp/misura-7j && cd /tmp/misura-7j
npm install --no-save sharp@0.35.6
patch -p1 < <cartella del repository>/.scratch/bonifico-con-contabile/misura-7j/prototipo.patch
npm run build
NODE_ENV=production node prova/memoria.ts                              # foto miste, 45 s
NODE_ENV=production node prova/memoria.ts --quali=peggiore             # le peggiori ancora ammesse
NODE_ENV=production node prova/memoria.ts --tetto=230                  # il tetto vero
NODE_ENV=production node prova/memoria.ts --senza-foto
```
La prova crea una copia dei dati (`eecard_memoria`) e un contenitore (`eecard3-memoria`), e alla fine li toglie.

## La stessa misura su un'altra macchina: non passa
L'orchestratrice ha rifatto gli otto giri con questo prototipo: miste 212, 221, 216; peggiori 223, **235**, 228; con il tetto vero a 230 MB 218 e 225, nessun
programma chiuso. Vale il numero più alto dei suoi e dei miei, **235: sopra il limite**. Al picco l'app pesava 177 MB e le foto 52: a muoversi è l'app.

## La causa, e la misura che decide (scritta prima di farla)
Dei circa 175 MB dell'app solo 57 sono la memoria di JavaScript. Il resto sono pezzi di file in viaggio e memoria già libera che la libreria di sistema non
restituisce: succede già con i PDF, senza foto. Due correzioni, trovate e provate dall'orchestratrice: chi apre un PDF lo legge a pezzi da 256 KB invece che da
1 MB, e l'app parte con tre variabili (`app/avvio.sh`). Una terza cosa è di questa sessione: npm restava acceso accanto all'app, 23 MB che **nessuna di queste
misure contava**; con `app/Procfile` parte solo node.

Si misura sul codice vero con `npm run memoria`, che prende il posto del prototipo: tre giri misti, tre con le peggiori ammesse (`--quali=peggiore`), due con il
tetto vero a **210 MB** (`--tetto=210`), uno per tipo. Vale il numero più alto, dei miei e di quelli dell'orchestratrice. **Passa se è sotto 210 MB,** nessun
programma si chiude, nessun lavoro si perde e ogni ricevuta arriva in 5 secondi. Se non passa resta solo il PDF, senza altri tentativi. Tre differenze dal
prototipo: ogni persona manda al massimo cinque file insieme, quindi le venti foto arrivano da quattro clienti e non da due; chi trova la fila piena legge di
riprovare, e riprova; le cinque foto unite si salvano davvero. *Due giri corti di prova del programma (12 e 25 secondi) non contano:* nel primo le foto non
partivano mai, perché l'agenzia passava sempre davanti; è un difetto della fila, corretto.

### Risultato del 27/12/2026: i miei otto giri passano (poi rifatti, sotto)
Sul commit `0f81af6`, a macchina ferma, uno alla volta e nell'ordine scritto sopra. In MB; accanto il conto di `docker stats`, che comprende anche i file letti da poco:

| Giro | Picco | `docker stats` | App | Foto | Ricevuta più lenta |
|---|---|---|---|---|---|
| misto 1 | 165 | 191 | 106 | 52 | 1,0 s |
| peggiori 1 | 166 | 170 | 107 | 52 | 1,2 s |
| misto 2 | 160 | 169 | 101 | 52 | 1,3 s |
| peggiori 2 | **170** | 200 | 111 | 52 | 1,1 s |
| misto 3 | 158 | 163 | 99 | 44 | 1,1 s |
| peggiori 3 | 161 | 244 | 102 | 52 | 1,2 s |
| tetto vero 210, misto | 165 | 190 | 107 | 52 | 1,2 s |
| tetto vero 210, peggiori | 166 | 200 | 107 | 52 | 1,2 s |

Nessun programma chiuso, nessun lavoro perso, in ogni giro venti foto salvate. **Il 244** di `docker stats` è di un giro in cui il picco vero era 161: la differenza sono
file che il sistema può buttare via, e con il tetto a 210 non succede niente. Nei due giri con il tetto vero le ricevute escono in 1,2 s.

*Un file fino a 1 MB* adesso dà i suoi pezzi con una richiesta sola al database (con una per pezzo superava il tetto delle richieste). Perciò due giri in più con contabili
aperte da 1 MB invece che da 20 (`--aperta=1`): **164** MB misto e **170** con le peggiori (`docker stats` 172 e 176), nessun programma chiuso, nessun lavoro perso, ricevute in 1,4 s al massimo. Per quelle da 20 MB, che sono il carico di questa misura, non cambia niente.

*Le foto con la grana di questi giri* erano sbagliate nel disegno: un errore del programma che fa le foto finte ne mescolava i punti, e il foglio non si leggeva. Punti e peso
erano quelli giusti (377 KB, 802 KB e 7,15 MB). Corretto il disegno e rimessi gli stessi pesi, il programma che riscrive una foto occupa e dura lo stesso, misurato una foto alla
volta: i giri valgono.

### Rifatti lo stesso giorno, con foto tutte diverse
Il lettore indipendente ha trovato che la misura univa **cinque volte le stesse foto**: Typst le tiene in memoria una volta sola, e l'unione sembrava pesare la metà. Con
cinque foto diverse da 2000×2000 superava il suo tetto di 120 MB e falliva sempre. E «la peggiore» non lo era: il server prende anche una foto **tutta grana**, 12,9 MB.
Con quella il suo carico (quattro persone che mandano e uniscono solo foto così, e collegamenti che cadono a metà) è arrivato a **216** e 208 MB, e a 190 con anche i PDF da 20 MB, senza un'unione riuscita.

Corretto il programma: una pagina riscritta ha al massimo 3 milioni di punti e 800 KB. Quanto chiede Typst per unirne cinque diverse, da solo:

| Cinque pagine diverse | Tetto che gli serve | Memoria vera |
|---|---|---|
| prima: 2000×2000 tutta grana, 2,65 MB l'una | 165 MB | 113 MB |
| prima: 2000×2000, 0,7 MB l'una | 125 MB | 85 MB |
| adesso, il massimo: 3 milioni di punti, 800 KB l'una | **113 MB** | 72 MB |
| la foto del telefono, 1414×2000, 317 KB l'una | 101 MB | 63 MB |

Corretta anche la misura: cinque foto diverse per tipo, e la peggiore è la grana da 12,9 MB. Gli otto giri, stesso ordine e stesse regole di prima, sul codice corretto:

| Giro | Picco | `docker stats` | App | L'altro programma | Ricevuta più lenta |
|---|---|---|---|---|---|
| misto 1 | 168 | 180 | 109 | 52 | 1,4 s |
| peggiori 1 | 174 | 186 | 120 | 47 | 2,6 s |
| misto 2 | 166 | 178 | 110 | 48 | 1,2 s |
| peggiori 2 | 174 | 187 | 113 | 53 | 2,8 s |
| misto 3 | 163 | 214 | 103 | 53 | 1,3 s |
| peggiori 3 | 166 | 179 | 112 | 47 | 2,6 s |
| tetto vero 210, misto | 164 | 205 | 104 | 54 | 1,7 s |
| tetto vero 210, peggiori | 175 | 203 | 115 | 54 | 1,5 s |
| peggiori, 120 secondi | **179** | 191 | 116 | 56 | 2,7 s |

**Passano,** con il limite di prima: nessun programma chiuso, nessun lavoro perso, 16–23 foto salvate a giro. Con le peggiori le ricevute aspettano di più, perché una foto tutta grana
si riscrive tre volte prima di starci (0,8 s invece di 0,3). *Il giro da 120 secondi* c'è perché in 45 le cinque foto più pesanti non arrivano a unirsi: lì le unioni riuscite sono 8 su 8.
*Prima di questi* ne avevo fatti dieci con una grana meno pesante (11,7 MB e non 12,9, trovato alla seconda rilettura): da 161 a 175 MB, tutti passati.

E il carico del lettore, rifatto uguale: **162, 170 e 165** MB dove prima dava 216 e 208, con 24 unioni riuscite su 24; con anche i PDF da 20 MB, **179** MB (prima 190) e 6 unioni su 6. Rifatto da lui sullo stesso codice: 160 MB, e 173 con i PDF. In tutti, nessun programma chiuso e nessuna cartella rimasta.

**Rifatta dall'orchestratrice** sulla sua macchina, commit `8c4bbec`: misti 159, 166, 163; peggiori 173, 172, 169; tetto vero 210, 169 e 177; peggiori da 120 secondi 175, con 8 unioni.
`docker stats` da 181 a 219. Nessun programma chiuso, nessun lavoro perso, ricevute in 2,3 s al massimo. **Passa anche per lei:** il numero più alto dei due è 179.

### Dopo le ultime tre correzioni
Cambiano l'ordine della fila (passa prima chi non passa da più tempo) e le foto, che aspettano finché al banco si registra. Commit `1e9a6d4`:

| Giro | Picco | `docker stats` | App | L'altro programma | Ricevuta più lenta | Foto salvate | Fogli uniti |
|---|---|---|---|---|---|---|---|
| misto | 156 | 169 | 106 | 42 | 1,1 s | 16 | 0 |
| peggiori | 170 | 182 | 114 | 49 | 1,7 s | 12 | 0 |
| peggiori, 120 secondi | **174** | 188 | 120 | 47 | 1,5 s | 30 | 4 |
| mezzo processore, misto | 145 | 162 | 95 | 42 | 5,1 s | 5 | 0 |

I tre giri con il processore intero passano. Le ricevute escono prima (1,7 s invece di 2,8) e, con due sportelli che incassano quasi senza pausa, **passano meno foto**: prima 16–23 a giro, e otto fogli uniti
in 120 secondi. Quello con mezzo processore non passa per la risposta oltre i 5 s, come prima; nessuna ricevuta persa, e nessun PDF da 20 MB respinto per il nuovo tempo massimo di 1,5 s.

### Chi apre un file da solo
Quaranta aperture del file piccolo e venti del grande, tre volte prima e tre dopo, alternate; mediane in ms. «Prima»: pezzi da 1 MB e nessuna variabile.

| | Prima | Dopo |
|---|---|---|
| contabile da 100 KB | 25,7 · 26,2 · 29,3 | 26,2 · 25,3 · 26,4 |
| contabile da 20 MB, dentro la stessa macchina | 288 · 277 · 286 | 431 · 436 · 434 |
| contabile da 20 MB, con una rete da 50 megabit | 3200 · 3200 | 3200 · 3200 |

La contabile normale non cambia. Quella da 20 MB costa 0,15 s in più al server, che con una rete da 50 megabit non si vedono: i pezzi si leggono mentre gli altri viaggiano.

### Il processore lento
Mezzo processore (`--cpu=0.5`), due giri senza foto e tre con (il terzo con un contatore provvisorio, poi tolto, che scriveva quanto dura ogni programma). Nessuna ricevuta persa in nessuno, picco 126–127 MB senza foto e 149–156 con.

| | Senza foto | Con le foto |
|---|---|---|
| anteprima della ricevuta, mediana e massimo | 1,1–1,2 e 2,1 s | 1,4–1,5 e 3,8 s |
| incasso con la ricevuta, mediana e massimo | 2,1–2,3 e 3,8 s | 2,9–3,2 e **6,5 s** |

**Con le foto la risposta supera i 5 secondi** (6,5, 6,1 e 5,5 nei tre giri), senza no: la prova qui non passa. Il tempo massimo dentro cui una ricevuta deve
uscire, che è di 5 s attesa compresa, invece regge: contati uno per uno, un foglio aspetta la foto in corso al massimo 2,0 s e ne impiega 0,4. Una foto dura 1,9–2,2 s sotto
questo carico (0,6 da sola; 0,3 con un processore intero). Quindi **il tempo massimo di una foto resta 3 s**: 3 più 0,4 stanno nei 5, e con 2 s fallirebbero le foto senza salvare nessuna ricevuta.

*Rifatto sul codice corretto, con foto tutte diverse (un giro per tipo):* miste, 155 MB, incasso al massimo 5,0 s, nove foto salvate, niente perso. Con le peggiori, 164 MB e incasso al
massimo 6,4 s; quattro foto tutte grana non sono finite nei loro 3 secondi (risposta 503, «riprova»), perché si riscrivono tre volte. Nessuna ricevuta persa in nessuno dei due.
