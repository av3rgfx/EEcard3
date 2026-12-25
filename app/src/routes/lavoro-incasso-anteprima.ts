import { lavoro, nonTrovata } from "../guardiano/guardiano.server.ts";
import { cartaDalModulo } from "../lavoro/incasso.ts";
import { anteprimaDellIncasso } from "../lavoro/incasso.server.ts";
import { rispostaConIlFile } from "../lavoro/ricevuta.server.ts";
import { rigaDellErrore } from "../registro.server.ts";
import type { Route } from "./+types/lavoro-incasso-anteprima";

// Il foglio della ricevuta come verrebbe, in un'immagine accanto al modulo (pezzo 5, sessione 5c; DESIGN.md, «Incasso al
// banco»). La casa, i mesi e l'importo stanno nell'indirizzo e si ricontrollano: se così non si registra, non c'è.
export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request, { daSola: true });
  const q = new URL(request.url).searchParams;
  try {
    const immagine = await anteprimaDellIncasso(
      accesso.db,
      chi,
      { personaId: params.persona, casaId: q.get("casa") ?? "" },
      { mesi: q.getAll("mesi"), importo: q.get("importo") ?? "", carta: cartaDalModulo(q) },
    );
    return immagine ? rispostaConIlFile(immagine) : nonTrovata();
  } catch (errore) {
    if (errore instanceof Response) throw errore;
    console.error(rigaDellErrore(errore, request));
    return new Response(null, { status: 503 });
  }
}
