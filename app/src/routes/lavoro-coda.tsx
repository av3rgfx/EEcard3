import { useLoaderData } from "react-router";
import { lavoro } from "../guardiano/guardiano.server.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro-coda";

// «Coda», la prima scheda dello spazio di lavoro (DESIGN.md, «Spazio dell'operatore», «Lavoro in coda»). Le voci
// arrivano con i pezzi che le creano (canoni, consegne, scadenze: docs/PIANO.md); finché non ce ne sono, la coda è
// vuota e lo dice.
export function meta() {
  return [{ title: "Coda · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi } = await lavoro(request);
  return { operatore: { nome: chi.nome, cognome: chi.cognome } };
}

export default function Coda() {
  const { operatore } = useLoaderData<typeof loader>();
  return (
    <Telaio operatore={operatore} scheda="coda">
      <h1 className="text-titolo">Coda</h1>
      <p className="text-sezione">Niente in coda</p>
      <p className="max-w-2xl text-base text-testo-secondario">
        Qui arriveranno gli incassi da registrare, le consegne da fare e le scadenze, nell&apos;ordine in cui farli.
      </p>
    </Telaio>
  );
}
