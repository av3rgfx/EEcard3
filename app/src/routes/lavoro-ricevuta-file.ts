import { lavoro, nonTrovata } from "../guardiano/guardiano.server.ts";
import { fileInParole } from "../lavoro/incasso.ts";
import { rigaDellErrore } from "../registro.server.ts";
import { fileDellaRicevuta, foglioInPiccolo, rispostaConIlFile } from "../lavoro/ricevuta.server.ts";
import type { Route } from "./+types/lavoro-ricevuta-file";

// I file di una ricevuta per chi lavora in agenzia (pezzo 5, sessione 5c): il foglio da stampare e firmare, il PDF da
// scaricare e il foglio in piccolo per la pagina. Si leggono come sono stati salvati, mai rifatti. I clienti
// hanno la loro strada, solo per il PDF: ricevuta-file.ts. Una ricevuta di carta ha solo la copia in PDF, anche in piccolo.
const FILE = { "foglio.pdf": ["foglio"], "ricevuta.pdf": ["pdf"], "anteprima.png": ["foglio", "pdf"] } as const;
const esisteIlNome = (nome: string): nome is keyof typeof FILE => Object.hasOwn(FILE, nome);

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  const nome = params.file;
  if (!esisteIlNome(nome)) return nonTrovata();
  const file = await fileDellaRicevuta(accesso.db, chi, params.ricevuta, ...FILE[nome]);
  if (!file) return nonTrovata();
  const salvato = fileInParole(file);
  if (nome === "ricevuta.pdf") return rispostaConIlFile(file.contenuto, { nome: `${salvato}.pdf` });
  if (nome === "foglio.pdf") return rispostaConIlFile(file.contenuto, { nome: `${salvato}-da-firmare.pdf` });
  try {
    return rispostaConIlFile(await foglioInPiccolo(file.contenuto));
  } catch (errore) {
    // L'immagine è un di più: la pagina resta com'è, e il foglio si apre lo stesso.
    console.error(rigaDellErrore(errore, request));
    return new Response(null, { status: 503 });
  }
}
