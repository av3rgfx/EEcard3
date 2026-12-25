import { siApreLaContabile } from "../clienti/ricevute.ts";
import { clienteConLaRicevuta, nonTrovata } from "../guardiano/guardiano.server.ts";
import { rispostaConLaContabile } from "../lavoro/contabile.server.ts";
import type { Route } from "./+types/contabile-file";

// La contabile di un bonifico per chi l'ha ricevuto (sessione 6e): la strada è quella della sua ricevuta, che decide il
// guardiano. Chi abita la casa, chi non la possiede più e chi scrive l'indirizzo a mano trovano la risposta di una che non c'è.
export async function loader({ request, params }: Route.LoaderArgs) {
  const { accesso, ricevuta } = await clienteConLaRicevuta(request, params.ricevuta);
  if (!ricevuta || !siApreLaContabile(ricevuta)) return nonTrovata();
  return (await rispostaConLaContabile(accesso.db, ricevuta, ricevuta.id)) ?? nonTrovata();
}
