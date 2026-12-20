import { useLoaderData } from "react-router";
import { lavoro } from "../guardiano/guardiano.server.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro-persone";

// «Persone», la terza scheda dello spazio di lavoro. Al posto di «Trova una persona», provvisoria della 1.4d: una
// persona si trova con la barra in cima a ogni pagina (DESIGN.md, «Ricerca dell'operatore»), e apre la sua pagina.
export function meta() {
  return [{ title: "Persone · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi } = await lavoro(request);
  return { operatore: { nome: chi.nome, cognome: chi.cognome } };
}

export default function Persone() {
  const { operatore } = useLoaderData<typeof loader>();
  return (
    <Telaio operatore={operatore} scheda="persone">
      <h1 className="text-titolo">Persone</h1>
      <p className="max-w-2xl text-base text-testo-secondario">
        Per trovare una persona, scrivi nella barra in cima il nome, l&apos;indirizzo, l&apos;email o il cellulare.
      </p>
    </Telaio>
  );
}
