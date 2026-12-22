import { useLoaderData } from "react-router";
import { daQuandoLeRicevute } from "../clienti/tessera.server.ts";
import { meseEAnno } from "../clienti/tessera.ts";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { cliente, oggiARoma } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/ricevute";

// La scheda «Ricevute», ancora vuota (scelta dell'agente E del pezzo 4): perché, e da quando si riempie. Le ricevute
// arrivano con gli incassi (docs/PIANO.md, pezzo 5 e seguenti).
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta() {
  return [{ title: "Ricevute · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, accesso, telaio } = await cliente(request);
  const inizio = await daQuandoLeRicevute(accesso.db, chi.personaId, oggiARoma());
  return { telaio, daQuando: inizio && meseEAnno(inizio.mese), primaDiCarta: inizio?.primaDiCarta ?? false };
}

export default function Ricevute() {
  const { telaio, daQuando, primaDiCarta } = useLoaderData<typeof loader>();
  return (
    <TelaioDeiClienti chi={telaio} sezione="ricevute">
      <h1 className="text-titolo">Ricevute</h1>
      <p className="max-w-md text-base">Per ora non ce ne sono: ogni pagamento registrato da ƎE avrà qui la sua ricevuta.</p>
      {daQuando && (
        <p className="max-w-md text-base text-testo-secondario">
          {primaDiCarta
            ? `Prima di ${daQuando} le ricevute sono quelle di carta che ti ha dato ƎE: Connetto non le ha.`
            : `Si comincia con il canone di ${daQuando}.`}
        </p>
      )}
    </TelaioDeiClienti>
  );
}
