import { index, route, type RouteConfig } from "@react-router/dev/routes";

// La pagina della prova dei codici esiste solo nella costruzione di prova (CONNETTO_PROVA=1, in build-prova/):
// in quella di produzione non c'è proprio (ARCHITECTURE.md, «Verifica operativa»).
const pagineDellaProva = process.env.CONNETTO_PROVA === "1" ? [route("prova/codici", "routes/prova-codici.tsx")] : [];

export default [
  index("routes/inizio.tsx"),
  route("entra", "routes/entra.tsx"),
  route("passo", "routes/passo.tsx"),
  route("salute", "routes/salute.tsx"),
  route("benvenuto", "routes/benvenuto.tsx"),
  route("casa", "routes/casa.tsx"),
  route("casa/:casa", "routes/casa-da-vicino.tsx"),
  // La contabile di chi abita (pezzo 7, sessione 7h): la pagina per mandarla e, senza una pagina intorno, il file che parte e quello che si apre.
  route("casa/:casa/contabile", "routes/contabile.tsx"),
  route("casa/:casa/contabile/file", "routes/contabile-che-parte.ts"),
  // Una foto del foglio, che aspetta le altre (sessione 7j).
  route("casa/:casa/contabile/foto", "routes/contabile-foto.ts"),
  route("contabili/:contabile/contabile.pdf", "routes/contabile-di-chi-abita-file.ts"),
  route("ricevute", "routes/ricevute.tsx"),
  route("ricevute/:ricevuta", "routes/ricevuta.tsx"),
  // Solo il file, senza una pagina intorno (sessione 5d).
  route("ricevute/:ricevuta/ricevuta.pdf", "routes/ricevuta-file.ts"),
  route("ricevute/:ricevuta/contabile.pdf", "routes/contabile-file.ts"),
  route("tessera", "routes/tessera.tsx"),
  route("documenti", "routes/documenti.tsx"),
  route("profilo", "routes/profilo.tsx"),
  route("cosa-vedi/:casa?", "routes/cosa-vedi.tsx"),
  route("lavoro", "routes/lavoro.tsx"),
  route("lavoro/entra", "routes/lavoro-entra.tsx"),
  route("lavoro/passkey", "routes/lavoro-passkey.tsx"),
  route("lavoro/cosa-vedi", "routes/lavoro-cosa-vedi.tsx"),
  route("lavoro/coda", "routes/lavoro-coda.tsx"),
  route("lavoro/case", "routes/lavoro-case.tsx"),
  route("lavoro/case/:casa", "routes/lavoro-casa.tsx"),
  route("lavoro/case/:casa/incarico", "routes/lavoro-incarico.tsx"),
  route("lavoro/case/:casa/consegna", "routes/lavoro-consegna.tsx"),
  // I soldi arrivati a chi possiede, scritti da ƎE (pezzo 7, sessione 7f).
  route("lavoro/case/:casa/arrivo", "routes/lavoro-arrivo.tsx"),
  route("lavoro/cerca", "routes/lavoro-cerca.tsx"),
  route("lavoro/persone", "routes/lavoro-persone.tsx"),
  route("lavoro/persone/:persona", "routes/lavoro-persona.tsx"),
  route("lavoro/persone/:persona/adesione", "routes/lavoro-adesione.tsx"),
  route("lavoro/persone/:persona/dove-si-paga", "routes/lavoro-dove-si-paga.tsx"),
  route("lavoro/persone/:persona/incasso", "routes/lavoro-incasso.tsx"),
  // Il bonifico arrivato sul conto di ƎE (pezzo 7, sessione 7b).
  route("lavoro/persone/:persona/bonifico", "routes/lavoro-bonifico.tsx"),
  // Solo file, senza una pagina intorno (sessione 5c).
  route("lavoro/persone/:persona/incasso/anteprima", "routes/lavoro-incasso-anteprima.ts"),
  route("lavoro/case/:casa/consegna/anteprima", "routes/lavoro-consegna-anteprima.ts"),
  route("lavoro/case/:casa/consegna/contabile", "routes/lavoro-consegna-contabile.ts"),
  route("lavoro/case/:casa/consegna/contabile/foto", "routes/lavoro-consegna-contabile-foto.ts"),
  route("lavoro/ricevute/:ricevuta/:file", "routes/lavoro-ricevuta-file.ts"),
  route("lavoro/contabili/:contabile/contabile.pdf", "routes/lavoro-contabile-file.ts"),
  route("lavoro/societa/:societa", "routes/lavoro-societa.tsx"),
  // Ogni altro indirizzo /lavoro/…: «Pagina non trovata», dei clienti o dello spazio di lavoro secondo chi chiede.
  route("lavoro/*", "routes/lavoro-non-trovata.tsx"),
  ...pagineDellaProva,
] satisfies RouteConfig;
