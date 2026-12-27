# La memoria con le foto (sessione 7j, 27/12/2026)

**Esito: non sta sotto 230 MB.** Il picco è 243, 247 e 244 MB in tre prove. La 7j si è fermata qui, come da consegna, e aspetta la scelta:
resta solo il PDF (la riserva della scelta I), oppure si rifiutano più foto prima di aprirle.

`prototipo.patch` è codice **usa e getta**: serve solo a rifare la misura, non va unito all'app.

## Che cosa si misura
L'app gira in un contenitore da 256 MB **senza swap**, su una copia dei dati grandi inventati. Il carico è quello della 6f: contabili da 20 MB caricate
e aperte da ƎE, incassi con ricevuta, anteprime, pagine dei clienti e di lavoro, contabili da 20 MB di chi abita. In più, due clienti mandano dieci foto
ciascuno, tutte insieme, e le uniscono cinque alla volta. Le foto si riscrivono **una per volta**, con sharp 0.35.6, in un programma a parte che si apre
e si chiude. La memoria è quella di **tutto** ciò che gira nel contenitore, letta da fuori ogni 4 millesimi di secondo, con due conti:
- **ferma:** quella che il sistema non può riprendersi. È il conto della 6f, che dava 176;
- **docker stats:** comprende una parte dei file letti da poco, che il sistema può riprendersi.

## I numeri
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

## Come si rifà
Serve Docker. A macchina ferma, una prova per volta, circa un minuto l'una.

```sh
cd app && npm ci && npm run ambiente -- --senza-app && cd ..
cp -r app /tmp/misura-7j && cd /tmp/misura-7j
npm install --no-save sharp@0.35.6
patch -p1 < <cartella del repository>/.scratch/bonifico-con-contabile/misura-7j/prototipo.patch
npm run build
NODE_ENV=production node prova/memoria.ts --secondi=45                      # foto miste
NODE_ENV=production node prova/memoria.ts --secondi=30 --senza-foto
NODE_ENV=production node prova/memoria.ts --secondi=30 --quali=progressiva  # oppure base, telefono
```
La prova crea una copia dei dati (`eecard_memoria`) e un contenitore (`eecard3-memoria`), e alla fine li toglie.
