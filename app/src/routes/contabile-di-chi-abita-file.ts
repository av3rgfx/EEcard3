import { clienteConLaContabile, nonTrovata } from "../guardiano/guardiano.server.ts";
import { nomeDelFile } from "../lavoro/contabile-di-chi-abita.ts";
import { rispostaConIlPdf } from "../lavoro/pdf-da-fuori.server.ts";
import type { Route } from "./+types/contabile-di-chi-abita-file";

// La contabile di chi abita, per chi l'ha caricata e per chi riceve quei soldi (sessione 7h). Lo decide il guardiano ogni volta che si apre;
// tutti gli altri, anche con l'indirizzo giusto, trovano la risposta di una che non c'è.
export async function loader({ request, params }: Route.LoaderArgs) {
  const { accesso, contabile } = await clienteConLaContabile(request, params.contabile);
  if (!contabile) return nonTrovata();
  return rispostaConIlPdf(accesso.db, { tabella: "contabile_di_chi_abita", id: contabile.id, peso: contabile.peso, nome: nomeDelFile(contabile.mesi) });
}
