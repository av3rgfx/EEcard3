#!/bin/sh
# Come parte l'app: lo lancia Scalingo (Procfile), e anche «npm start». Un posto solo, perché queste variabili si leggono solo all'avvio.
#
# L'app sta in 256 MB, e sotto carico ne teneva 50–70 già liberi: la libreria di sistema (glibc) se li tiene, divisi in molte riserve, invece di
# restituirli. Con due riserve, e i pezzi grandi dei file restituiti appena finiti, il picco scende di circa 50 MB (ARCHITECTURE.md, «Esiti della
# sessione 7j»). «exec»: resta acceso solo node, che riceve da sé il segnale di spegnersi; npm accanto ne prendeva altri 23.
export MALLOC_ARENA_MAX=2 MALLOC_MMAP_THRESHOLD_=65536 MALLOC_TRIM_THRESHOLD_=131072
exec node server.js ./build/server/index.js
