import { stessaOrigine } from "../accesso/sessione.server.ts";
import { lavoro, nonTrovata } from "../guardiano/guardiano.server.ts";
import { giaInParole, rifiutoInParole } from "../lavoro/contabile.ts";
import { riceviLaContabile } from "../lavoro/contabile.server.ts";
import { lePagine } from "../lavoro/foto.ts";
import { pesoDichiarato } from "../lavoro/pdf-da-fuori.server.ts";
import { rigaDellErrore } from "../registro.server.ts";
import type { Route } from "./+types/lavoro-consegna-contabile";

// La contabile che l'operatore carica da «Registra la consegna» (pezzo 6, sessione 6e): il corpo della richiesta è il file, senza
// il suo nome; se il foglio è fotografato è vuoto, e l'indirizzo dice quali foto già mandate. La risposta è il numero da mandare con il modulo,
// con un avviso se quel file è già servito, o che cosa non va. Non registra niente.
const NIENTE_CACHE = { "Cache-Control": "no-store" };

export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request, { daSola: true });
  const foto = lePagine(new URL(request.url).searchParams.get("foto"));
  try {
    const esito = await riceviLaContabile(accesso.db, chi, params.casa, request.body, pesoDichiarato(request), foto);
    switch (esito.esito) {
      case "caricata":
        return Response.json({ id: esito.id, avviso: esito.giaIn && giaInParole(esito.giaIn, foto !== null) }, { headers: NIENTE_CACHE });
      case "rifiutata":
        return Response.json({ rifiuto: rifiutoInParole(esito.perche) }, { status: 422, headers: NIENTE_CACHE });
      default:
        return nonTrovata();
    }
  } catch (errore) {
    if (errore instanceof Response) throw errore;
    // Il file non si è potuto controllare, o la rete è caduta a metà: non è colpa del file, e non si salva niente.
    console.error(rigaDellErrore(errore, request));
    return new Response(null, { status: 503, headers: NIENTE_CACHE });
  }
}

// Aperta come una pagina non c'è, per nessuno.
export async function loader({ request }: Route.LoaderArgs) {
  await lavoro(request);
  return nonTrovata();
}
