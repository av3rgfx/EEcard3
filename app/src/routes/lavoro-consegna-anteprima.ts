import { stessaOrigine } from "../accesso/sessione.server.ts";
import { lavoro, nonTrovata } from "../guardiano/guardiano.server.ts";
import { campiDalModulo } from "../lavoro/consegna.ts";
import { anteprimaDellaConsegna } from "../lavoro/consegna.server.ts";
import { rispostaConIlFile } from "../lavoro/ricevuta.server.ts";
import { rigaDellErrore } from "../registro.server.ts";
import type { Route } from "./+types/lavoro-consegna-anteprima";

// Il foglio della ricevuta della consegna come verrebbe, in un'immagine accanto al modulo (pezzo 6, sessione 6c; DESIGN.md,
// «Testi e forme dell'agente nella sessione 6c»). Arriva con un invio, e non nell'indirizzo come per l'incasso: qui ci sono
// il nome di chi ritira e il motivo di una correzione. Non registra niente; se così non si registra, non c'è.
export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request, { daSola: true });
  const campi = campiDalModulo(await request.formData());
  try {
    const immagine = await anteprimaDellaConsegna(accesso.db, chi, params.casa, campi);
    return immagine ? rispostaConIlFile(immagine) : nonTrovata();
  } catch (errore) {
    if (errore instanceof Response) throw errore;
    console.error(rigaDellErrore(errore, request));
    return new Response(null, { status: 503 });
  }
}

// Aperta come una pagina non c'è, per nessuno.
export async function loader({ request }: Route.LoaderArgs) {
  await lavoro(request);
  return nonTrovata();
}
