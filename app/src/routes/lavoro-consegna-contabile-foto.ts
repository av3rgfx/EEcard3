import { stessaOrigine } from "../accesso/sessione.server.ts";
import { lavoro, nonTrovata } from "../guardiano/guardiano.server.ts";
import { riceviLaFotoDellaContabile } from "../lavoro/contabile.server.ts";
import { rispostaPerUnaFoto } from "../lavoro/foto.server.ts";
import type { Route } from "./+types/lavoro-consegna-contabile-foto";

// Una foto della contabile di ƎE, da «Registra la consegna» (pezzo 7, sessione 7j): come quella di chi abita (contabile-foto.ts).
export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request, { daSola: true });
  return rispostaPerUnaFoto(request, (corpo, peso) => riceviLaFotoDellaContabile(accesso.db, chi, params.casa, corpo, peso));
}

// Aperta come una pagina non c'è, per nessuno.
export async function loader({ request }: Route.LoaderArgs) {
  await lavoro(request);
  return nonTrovata();
}
