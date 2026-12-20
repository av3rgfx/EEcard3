import { useLoaderData } from "react-router";
import { lavoro } from "../guardiano/guardiano.server.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro-case";

// «Case», la seconda scheda dello spazio di lavoro. Una casa si trova scrivendo l'indirizzo nella barra in cima
// (DESIGN.md, «Chi è e dove, e ricerca per indirizzo»); la scheda della casa e «Nuova casa» arrivano con la sessione 2b.
export function meta() {
  return [{ title: "Case · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi } = await lavoro(request);
  return { operatore: { nome: chi.nome, cognome: chi.cognome } };
}

export default function Case() {
  const { operatore } = useLoaderData<typeof loader>();
  return (
    <Telaio operatore={operatore} scheda="case">
      <h1 className="text-titolo">Case</h1>
      <p className="max-w-2xl text-base text-testo-secondario">
        Per trovare una casa, scrivi l&apos;indirizzo nella barra in cima: per esempio «tigli 14».
      </p>
    </Telaio>
  );
}
