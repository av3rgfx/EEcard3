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
