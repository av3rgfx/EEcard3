import { ricevutaInPagina, siApreIlPdf } from "../clienti/ricevute.ts";
import { clienteConLaRicevuta, nonTrovata } from "../guardiano/guardiano.server.ts";
import { fileDellaRicevuta, rispostaConIlFile } from "../lavoro/ricevuta.server.ts";
import type { Route } from "./+types/ricevuta-file";

// Il PDF di una ricevuta per i clienti (sessione 5d), com'è stato salvato, mai rifatto: lo decide la stessa lettura
// dell'elenco e della pagina. Il foglio da firmare resta in agenzia. Di un bonifico confermato, l'ultima versione: quella che
// dice «confermata» (sessione 6e). Quello di una consegna a una società porta il nome di chi la rappresenta: lo apre solo lui (7e).
export async function loader({ request, params }: Route.LoaderArgs) {
  const { accesso, ricevuta } = await clienteConLaRicevuta(request, params.ricevuta);
  if (!ricevuta || !siApreIlPdf(ricevuta)) return nonTrovata();
  const file = await fileDellaRicevuta(accesso.db, ricevuta, ricevuta.id, "confermata", "pdf");
  if (!file) return nonTrovata();
  return rispostaConIlFile(file.contenuto, { nome: ricevutaInPagina(ricevuta).nomeDelFile });
}
