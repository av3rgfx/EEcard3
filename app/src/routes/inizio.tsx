import { redirect } from "react-router";
import { lavoroEntrato } from "../accesso/lavoro.server.ts";
import { clienteEntrato } from "../accesso/sessione.server.ts";
import { accesso } from "../servizi.server.ts";
import type { Route } from "./+types/inizio";

// L'indirizzo base non ha una pagina sua: porta dritto dove serve (DESIGN.md, «Indirizzo base di Connetto», decisione
// dell'utente del 18/12/2026). Il cliente entrato va alla sua casa, chi ha aperto lo spazio di lavoro a «Oggi» (anche con
// l'ora senza uso finita: lì «Oggi» manda all'entrata di lavoro e dice perché), tutti gli altri all'entrata dei clienti.
export async function loader({ request }: Route.LoaderArgs) {
  if (await clienteEntrato(request)) throw redirect("/casa");
  if ((await lavoroEntrato(accesso(), request, { uso: false })).esito !== "fuori") throw redirect("/lavoro");
  throw redirect("/entra");
}

export default function Inizio() {
  return null;
}
