import { data, useLoaderData } from "react-router";
import { inSalute } from "../notte/notte.server.ts";
import { accesso } from "../servizi.server.ts";
import type { Route } from "./+types/salute";

// La pagina «salute» (ARCHITECTURE.md, «Avvisi di guasto»; sessione 4a, scelta dell'agente L): dice solo sì o no, a
// chiunque, e lo dice anche con lo stato della risposta (200 o 503), che dalla seconda accensione GitHub controllerà ogni
// 30 minuti. Sì: il database risponde e il lavoro notturno è arrivato in fondo nelle ultime 36 ore. Che cosa non va sta
// nei registri, mai qui: la pagina è aperta a tutti (PAGINE_APERTE).
export const meta = () => [{ title: "Salute · Connetto" }, { name: "robots", content: "noindex" }];
const NIENTE_CACHE = { "Cache-Control": "no-store" };
export const headers = () => NIENTE_CACHE;

export async function loader({ request }: Route.LoaderArgs) {
  const si = await inSalute(accesso().db, request);
  return data({ si }, { status: si ? 200 : 503, headers: NIENTE_CACHE });
}

export default function Salute() {
  return (
    <main className="p-6">
      <h1 className="text-titolo">{useLoaderData<typeof loader>().si ? "Sì" : "No"}</h1>
    </main>
  );
}
