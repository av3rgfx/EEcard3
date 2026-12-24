import { ricevutaInPagina } from "../clienti/ricevute.ts";
import { clienteConLeRicevute, nonTrovata } from "../guardiano/guardiano.server.ts";
import { fileDellaRicevuta, rispostaConIlFile } from "../lavoro/ricevuta.server.ts";
import type { Route } from "./+types/ricevuta-file";

// Il PDF di una ricevuta per i clienti (sessione 5d), com'è stato salvato, mai rifatto: lo decide la stessa lettura
// dell'elenco e della pagina. Il foglio da firmare resta in agenzia.
export async function loader({ request, params }: Route.LoaderArgs) {
  const { accesso, ricevute } = await clienteConLeRicevute(request, params.ricevuta);
  const ricevuta = ricevute.find((r) => r.id === params.ricevuta);
  if (!ricevuta) return nonTrovata();
  const file = await fileDellaRicevuta(accesso.db, ricevuta, ricevuta.id, "pdf");
  if (!file) return nonTrovata();
  return rispostaConIlFile(file.contenuto, { nome: ricevutaInPagina(ricevuta).nomeDelFile });
}
