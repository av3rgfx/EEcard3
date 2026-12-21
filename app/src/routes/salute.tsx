import { inSalute } from "../notte/notte.server.ts";
import { accesso } from "../servizi.server.ts";
import type { Route } from "./+types/salute";

// La pagina «salute» (ARCHITECTURE.md, «Avvisi di guasto»; sessione 4a, scelta dell'agente L): dice solo sì o no, a
// chiunque, e lo dice anche con lo stato della risposta (200 o 503), che dalla seconda accensione GitHub controllerà ogni
// 30 minuti. Sì: il database risponde e il lavoro notturno è arrivato in fondo nelle ultime 36 ore. Che cosa non va sta
// nei registri, mai qui: la pagina è aperta a tutti (PAGINE_APERTE).
// La legge un controllo automatico, quindi è scritta qui per intero, senza la cornice dell'app: appena avviata l'app,
// disegnare quella costava più della domanda al database (ARCHITECTURE.md, «Esiti della sessione 4a»).
const pagina = (parola: "Sì" | "No") => `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Salute · Connetto</title></head>
<body><main><h1>${parola}</h1></main></body></html>
`;

export async function loader({ request }: Route.LoaderArgs) {
  const si = await inSalute(accesso().db, request);
  return new Response(pagina(si ? "Sì" : "No"), {
    status: si ? 200 : 503,
    headers: { "Cache-Control": "no-store", "Content-Type": "text/html; charset=utf-8" },
  });
}
