// Il server di Connetto: quello di react-router-serve, più la fiducia nel proxy d'ingresso (ARCHITECTURE.md, «Esiti
// dell'accensione su Scalingo»). Su Scalingo il collegamento https finisce nel proxy, che passa la richiesta in chiaro
// con X-Forwarded-Proto: https; senza «trust proxy» l'app la crede http, rifiuta ogni modulo (il controllo d'origine
// di React Router) e scrive i suoi cookie senza Secure. Uso: node server.js ./build/server/index.js
import path from "node:path";
import { pathToFileURL } from "node:url";

// Prima di caricare React: con NODE_ENV letto dopo, React partirebbe nel modo di sviluppo e il resto in produzione.
process.env.NODE_ENV ??= "production";
const { createRequestHandler } = await import("@react-router/express");
const { default: compression } = await import("compression");
const { default: express } = await import("express");
const { default: morgan } = await import("morgan");
const build = await import(pathToFileURL(path.resolve(process.argv[2] ?? "build/server/index.js")).href);
const risorse = path.resolve(build.assetsBuildDirectory);
const pubblico = build.publicPath.replace(/\/$/, "") || "/";

const app = express();
app.disable("x-powered-by");
// Un solo proxy davanti all'app: si crede a quello che dice dell'ultimo passaggio (protocollo e nome). L'indirizzo di
// chi chiede non passa di qui: lo legge la libreria d'accesso con CONNETTO_PROXY_FIDATI.
app.set("trust proxy", 1);
// Si comprime solo in gzip. In brotli ogni scaricamento tiene per sé una dozzina di MB finché non è finito: diciassette telefoni insieme che prendono
// il motore delle foto spegnevano l'app, e per chiederlo non serve entrare (prova/memoria.ts, tests/server.test.ts).
app.use((richiesta, _risposta, avanti) => {
  richiesta.headers["accept-encoding"] = richiesta.acceptsEncodings("gzip", "identity") || "identity";
  avanti();
});
app.use(compression());
// Gli strumenti che leggono un documento lavorano in un Worker, e un Worker segue la regola del suo file, non quella della pagina: possono usare il
// WebAssembly e prendere i file di questo sito, e nient'altro (strumenti-del-telefono.ts; ARCHITECTURE.md, «Esiti della sessione 7l»).
const REGOLA_DEGLI_STRUMENTI = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'";
app.use(path.posix.join(pubblico, "assets/strumenti"), (_richiesta, risposta, avanti) => {
  risposta.set("Content-Security-Policy", REGOLA_DEGLI_STRUMENTI);
  avanti();
});
app.use(path.posix.join(pubblico, "assets"), express.static(path.join(risorse, "assets"), { immutable: true, maxAge: "1y" }));
app.use(pubblico, express.static(risorse));
app.use(express.static("public", { maxAge: "1h" }));
// Nei registri solo il percorso, mai i parametri dell'indirizzo, che potrebbero portare nomi, email o cellulari
// (ARCHITECTURE.md, «Registri»). La ricerca dell'operatore li manda già nel corpo dell'invio: questa è una difesa in più.
morgan.token("percorso", (richiesta) => (richiesta.originalUrl ?? richiesta.url ?? "").split("?")[0]);
app.use(morgan(":method :percorso :status :res[content-length] - :response-time ms"));
// Un modulo sta in pochi KB, e l'app lo legge tutto in memoria prima di guardarlo: senza un massimo, uno enorme mandato apposta
// la fermerebbe (ha 256 MB). Solo la contabile, di ƎE o di chi abita, è un file, e così una sua foto: li legge a pezzi e li conta l'app
// (pdf-da-fuori.server.ts). Il peso dichiarato non può mentire, perché Node non legge oltre; i browser lo scrivono sempre, e chi non lo scrive
// si rifiuta.
const PESO_DI_UN_MODULO = 100 * 1024;
// Quanto si legge ancora, per buttarlo, dopo un «no»: un file appena oltre i 20 MB arriva in fondo, e chi l'ha mandato legge la sua frase. Uno
// senza fine, che può mandare anche chi non è entrato, terrebbe occupato il processore di tutti: a quel punto si chiude il collegamento.
const DA_BUTTARE = 25 * 1024 * 1024;
const DA_BUTTARE_MS = 60_000;
const buttaIlResto = (richiesta) => {
  richiesta.removeAllListeners("data");
  const { socket } = richiesta;
  if (richiesta.complete || socket.destroyed) return richiesta.resume();
  const chiudi = () => richiesta.destroy();
  const orologio = setTimeout(chiudi, DA_BUTTARE_MS);
  let buttati = 0;
  richiesta
    .on("data", (pezzo) => {
      buttati += pezzo.length;
      if (buttati > DA_BUTTARE) chiudi();
    })
    .resume();
  // Chi finisce bene lo dice la richiesta, e il collegamento può servire ancora. Se invece cade adesso, dopo la risposta, Node lo dice solo al
  // collegamento: senza ascoltarlo l'orologio terrebbe tutto in memoria fino alla fine.
  const basta = () => {
    clearTimeout(orologio);
    socket.off("close", basta);
  };
  richiesta.once("close", basta);
  socket.once("close", basta);
};
const LA_CONTABILE = /^\/(?:lavoro\/case\/[^/]+\/consegna\/contabile(?:\.data|\/foto)?|casa\/[^/]+\/contabile\/(?:file|foto))\/?$/;
app.use((richiesta, risposta, avanti) => {
  if (LA_CONTABILE.test(richiesta.path)) {
    // Se l'app dice di no prima di leggere tutto il file, il resto si legge e si butta: il browser guarda la risposta solo quando ha finito di
    // mandare, e restava fermo a metà finché il collegamento non cadeva.
    risposta.once("finish", () => {
      buttaIlResto(richiesta);
    });
    return avanti();
  }
  const senzaPeso = richiesta.headers["transfer-encoding"] !== undefined;
  if (!senzaPeso && Number(richiesta.headers["content-length"] ?? 0) <= PESO_DI_UN_MODULO) return avanti();
  // Il corpo non si legge: il collegamento si chiude.
  risposta.status(senzaPeso ? 411 : 413).set("Connection", "close").end();
});
// Un file lo apre il browser, con il suo indirizzo. Con «.data» in fondo, come l'app chiede i dati di una pagina, React Router lo terrebbe tutto in
// memoria e lo darebbe senza «no-store»: per i file quella strada non c'è. Si guarda l'indirizzo messo in ordine e decodificato, come fa lui.
const I_DATI_DI_UN_FILE = /\.(?:pdf|png)(?:\/+_?)?\.data$/i;
const inChiaro = (richiesta) => {
  try {
    return decodeURIComponent(new URL(`http://connetto${richiesta.originalUrl}`).pathname);
  } catch {
    return richiesta.path;
  }
};
app.use((richiesta, risposta, avanti) => {
  if (!I_DATI_DI_UN_FILE.test(inChiaro(richiesta))) return avanti();
  risposta.status(404).set("Cache-Control", "no-store").end();
});
app.all("/{*tutto}", createRequestHandler({ build, mode: process.env.NODE_ENV }));

const porta = Number(process.env.PORT ?? 3000);
const ascolta = (errore) => {
  if (errore) throw errore;
  console.log(`Connetto in ascolto sulla porta ${String(porta)}`);
};
const server = process.env.HOST ? app.listen(porta, process.env.HOST, ascolta) : app.listen(porta, ascolta);
for (const segnale of ["SIGTERM", "SIGINT"]) {
  process.once(segnale, () => {
    server.close((errore) => {
      if (errore) console.error(errore);
    });
  });
}
