import { useLoaderData } from "react-router";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { cliente } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/documenti";

// La scheda «Documenti», ancora vuota (scelta dell'agente E del pezzo 4): perché, e da quando si riempie. I documenti
// arrivano con il pezzo 12 (docs/PIANO.md).
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta() {
  return [{ title: "Documenti · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { telaio } = await cliente(request);
  return { telaio };
}

export default function Documenti() {
  const { telaio } = useLoaderData<typeof loader>();
  return (
    <TelaioDeiClienti chi={telaio} sezione="documenti">
      <h1 className="text-titolo">Documenti</h1>
      <p className="max-w-md text-base">
        Per ora non ce ne sono. Il contratto e gli altri documenti della casa compaiono qui quando ƎE li carica.
      </p>
      <p className="max-w-md text-base text-testo-secondario">Se te ne serve uno adesso, chiama ƎE o passa in agenzia.</p>
    </TelaioDeiClienti>
  );
}
