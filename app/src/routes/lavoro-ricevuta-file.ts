import { lavoro, nonTrovata } from "../guardiano/guardiano.server.ts";
import { fileInParole } from "../lavoro/incasso.ts";
import { rispostaConLaContabile } from "../lavoro/contabile.server.ts";
import { rigaDellErrore } from "../registro.server.ts";
import { fileDellaRicevuta, foglioInPiccolo, rispostaConIlFile } from "../lavoro/ricevuta.server.ts";
import type { Route } from "./+types/lavoro-ricevuta-file";

// I file di una ricevuta per chi lavora in agenzia (pezzo 5, sessione 5c): il foglio da stampare e firmare, il PDF da
// scaricare e il foglio in piccolo per la pagina. Si leggono come sono stati salvati, mai rifatti. I clienti
// hanno la loro strada, solo per il PDF: ricevuta-file.ts. Una ricevuta di carta ha solo la copia in PDF, anche in piccolo.
// Di un bonifico confermato (sessione 6e) si apre l'ultima versione; chi lavora in agenzia vede anche quella di prima.
const FILE = {
  "foglio.pdf": ["foglio"],
  "ricevuta.pdf": ["confermata", "pdf"],
  "ricevuta-inviata.pdf": ["pdf"],
  "anteprima.png": ["confermata", "foglio", "pdf"],
} as const;
const esisteIlNome = (nome: string): nome is keyof typeof FILE => Object.hasOwn(FILE, nome);

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  const nome = params.file;
  if (nome === "contabile.pdf") return (await rispostaConLaContabile(accesso.db, chi, params.ricevuta)) ?? nonTrovata();
  if (!esisteIlNome(nome)) return nonTrovata();
  const file = await fileDellaRicevuta(accesso.db, chi, params.ricevuta, ...FILE[nome]);
  if (!file || (nome === "ricevuta-inviata.pdf" && !file.confermata)) return nonTrovata();
  const salvato = fileInParole(file);
  if (nome === "ricevuta.pdf") return rispostaConIlFile(file.contenuto, { nome: `${salvato}.pdf` });
  if (nome === "ricevuta-inviata.pdf") return rispostaConIlFile(file.contenuto, { nome: `${salvato}-prima-del-ricevuto.pdf` });
  if (nome === "foglio.pdf") return rispostaConIlFile(file.contenuto, { nome: `${salvato}-da-firmare.pdf` });
  try {
    return rispostaConIlFile(await foglioInPiccolo(file.contenuto));
  } catch (errore) {
    // L'immagine è un di più: la pagina resta com'è, e il foglio si apre lo stesso.
    console.error(rigaDellErrore(errore, request));
    return new Response(null, { status: 503 });
  }
}
