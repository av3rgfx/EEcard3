import { lavoro, nonTrovata } from "../guardiano/guardiano.server.ts";
import { rigaDellErrore } from "../registro.server.ts";
import { fileDellaRicevuta, foglioInPiccolo, rispostaConIlFile } from "../lavoro/ricevuta.server.ts";
import type { Route } from "./+types/lavoro-ricevuta-file";

// I file di una ricevuta per chi lavora in agenzia (pezzo 5, sessione 5c): il foglio da stampare e firmare, il PDF da
// scaricare e il foglio in piccolo per la pagina. Si leggono come sono stati salvati, mai rifatti. I clienti
// hanno la loro strada, solo per il PDF: ricevuta-file.ts.
export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  const nome = params.file;
  if (nome !== "foglio.pdf" && nome !== "ricevuta.pdf" && nome !== "anteprima.png") return nonTrovata();
  const file = await fileDellaRicevuta(accesso.db, chi, params.ricevuta, nome === "ricevuta.pdf" ? "pdf" : "foglio");
  if (!file) return nonTrovata();
  const salvato = `Ricevuta-${String(file.numero)}-${String(file.anno)}`;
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
