import { redirect } from "react-router";
import { cliente } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/cosa-vedi";

// «Cosa vedi» dei clienti, provvisoria dal pezzo 1, non c'è più (scelta dell'agente F del pezzo 4): chi l'aveva salvata
// trova la casa vera. Resta quella dell'operatore, «Cosa vede … in Connetto».
export async function loader({ request, params }: Route.LoaderArgs) {
  await cliente(request);
  throw redirect(params.casa ? `/casa/${encodeURIComponent(params.casa)}` : "/casa");
}
