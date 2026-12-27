import { stessaOrigine } from "../accesso/sessione.server.ts";
import { percheNonSiSalva } from "../clienti/contabile.ts";
import { cliente, clienteConLeCase, nonTrovata } from "../guardiano/guardiano.server.ts";
import { rifiutoPerChiAbita } from "../lavoro/contabile-di-chi-abita.ts";
import { riceviLaContabileDiChiAbita } from "../lavoro/contabile-di-chi-abita.server.ts";
import { lePagine } from "../lavoro/foto.ts";
import { pesoDichiarato } from "../lavoro/pdf-da-fuori.server.ts";
import { rigaDellErrore } from "../registro.server.ts";
import type { Route } from "./+types/contabile-che-parte";

// La contabile di chi abita, che parte dalla sua pagina (pezzo 7, sessione 7h): il corpo della richiesta è il file, senza il suo nome; per
// chi e per quali mesi lo dice l'indirizzo. Se il foglio è fotografato, le foto sono già arrivate (contabile-foto.ts): il corpo è vuoto, e
// l'indirizzo dice quali e in che ordine. Chi non può mandarla ha la risposta di una casa che non c'è, prima che il file si legga.
const NIENTE_CACHE = { "Cache-Control": "no-store" };

export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso, viste, oggi } = await clienteConLeCase(request);
  const q = new URL(request.url).searchParams;
  const mandata = { casaId: params.casa, per: q.get("per") ?? "", modulo: q.get("modulo") ?? "", aId: q.get("a") ?? "", mesi: (q.get("mesi") ?? "").split(",").filter(Boolean), sostituisce: q.get("sostituisce"), foto: lePagine(q.get("foto")) };
  try {
    const esito = await riceviLaContabileDiChiAbita(accesso.db, chi.personaId, viste, mandata, request.body, pesoDichiarato(request));
    switch (esito.esito) {
      case "registrato":
        return Response.json({ esito: esito.esito }, { headers: NIENTE_CACHE });
      case "non-trovata":
        return nonTrovata();
      case "rifiutata":
        return Response.json({ rifiuto: rifiutoPerChiAbita(esito.perche, mandata.foto !== null) }, { status: 422, headers: NIENTE_CACHE });
      default:
        return Response.json({ perche: percheNonSiSalva(esito, { oggi, io: `${chi.nome} ${chi.cognome}` }) }, { status: 409, headers: NIENTE_CACHE });
    }
  } catch (errore) {
    if (errore instanceof Response) throw errore;
    // La rete è caduta a metà, o il file non si è potuto controllare: non si salva niente, e la pagina chiede com'è andata.
    console.error(rigaDellErrore(errore, request));
    return new Response(null, { status: 503, headers: NIENTE_CACHE });
  }
}

// Aperta come una pagina non c'è, per nessuno.
export async function loader({ request }: Route.LoaderArgs) {
  await cliente(request);
  return nonTrovata();
}
