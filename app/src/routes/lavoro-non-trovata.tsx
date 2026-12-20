import { spazioDi } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/lavoro-non-trovata";

// Un indirizzo /lavoro/… che non è una pagina (sessione 2c): sempre «Pagina non trovata», dalla pagina d'errore di
// root.tsx. Chi lavora in agenzia la vede con l'intestazione dello spazio di lavoro e «Oggi»; un cliente, o chi non è
// entrato, quella dei clienti, come le altre pagine che non può aprire (suggerimento dei clienti simulati, 19/12/2026).
export async function loader({ request }: Route.LoaderArgs) {
  const spazio = await spazioDi(request);
  throw Response.json({ spazio }, { status: 404 });
}

// Non si vede mai: il caricamento finisce sempre nella pagina d'errore. Serve perché l'indirizzo resti una pagina, con
// la sua risposta 404 in HTML, e non una risposta di soli dati.
export default function NonTrovata() {
  return null;
}
