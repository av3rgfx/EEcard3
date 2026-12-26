import { contabilePerEE, lavoro, nonTrovata } from "../guardiano/guardiano.server.ts";
import { nomeDelFile } from "../lavoro/contabile-di-chi-abita.ts";
import { rispostaConIlPdf } from "../lavoro/pdf-da-fuori.server.ts";
import type { Route } from "./+types/lavoro-contabile-file";

// La contabile di chi abita, dalla scheda della casa (sessione 7h): la apre chi lavora nell'agenzia di quella casa.
export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  const contabile = await contabilePerEE(accesso.db, chi, params.contabile);
  if (!contabile) return nonTrovata();
  return rispostaConIlPdf(accesso.db, { tabella: "contabile_di_chi_abita", id: contabile.id, peso: contabile.peso, nome: nomeDelFile(contabile.mesi) });
}
