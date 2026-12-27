import { stessaOrigine } from "../accesso/sessione.server.ts";
import { cliente, clienteConLeCase, nonTrovata } from "../guardiano/guardiano.server.ts";
import { riceviLaFotoDiChiAbita } from "../lavoro/contabile-di-chi-abita.server.ts";
import { rispostaPerUnaFoto } from "../lavoro/foto.server.ts";
import type { Route } from "./+types/contabile-foto";

// Una foto della contabile di chi abita (pezzo 7, sessione 7j): il corpo della richiesta è la foto, senza il suo nome. La risposta è il numero
// con cui poi si uniscono (contabile-che-parte.ts), o che cosa non va. La pagina che le manda arriva con la sessione 7k.
export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso, viste } = await clienteConLeCase(request);
  return rispostaPerUnaFoto(request, (corpo, peso) => riceviLaFotoDiChiAbita(accesso.db, chi.personaId, viste, params.casa, corpo, peso));
}

// Aperta come una pagina non c'è, per nessuno.
export async function loader({ request }: Route.LoaderArgs) {
  await cliente(request);
  return nonTrovata();
}
