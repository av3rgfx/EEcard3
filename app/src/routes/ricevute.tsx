import { useLoaderData } from "react-router";
import { ricevuteInPagina } from "../clienti/ricevute.ts";
import { AltreDelMese, FattiDelMese, LaRicevuta, MesiAPillola, ScegliCasaEAnno } from "../clienti/ricevute.tsx";
import { daQuandoLeRicevute } from "../clienti/tessera.server.ts";
import { meseEAnno } from "../clienti/tessera.ts";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { clienteConLeRicevute } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/ricevute";

// La scheda «Ricevute» (sessione 5d; DESIGN.md, «Schermate dell'inquilino»): i mesi pagati a pillola, il mese scelto con la
// sua ricevuta e i suoi fatti in breve. Senza ricevute dice perché, e da quando si riempie (scelta E del pezzo 4). La casa,
// l'anno e il mese stanno nell'indirizzo: funziona anche senza JavaScript, e «Indietro» torna al mese di prima.
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta() {
  return [{ title: "Ricevute · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, accesso, telaio, oggi, ricevute } = await clienteConLeRicevute(request);
  const inizio = await daQuandoLeRicevute(accesso.db, chi.personaId, oggi);
  return {
    telaio,
    daQuando: inizio && meseEAnno(inizio.mese),
    primaDiCarta: inizio?.primaDiCarta ?? false,
    ...ricevuteInPagina(ricevute, new URL(request.url).searchParams),
  };
}

export default function Ricevute() {
  const { telaio, daQuando, primaDiCarta, case: case_, anni, mesi, mese, ricevuta, altre, altreDiCarta } = useLoaderData<typeof loader>();
  const vuota = ricevuta === null;
  return (
    <TelaioDeiClienti chi={telaio} sezione="ricevute">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-titolo">Ricevute</h1>
        <ScegliCasaEAnno case_={case_} anni={anni} />
      </div>
      {vuota && <p className="max-w-md text-base">Per ora non ce ne sono: ogni pagamento registrato da ƎE avrà qui la sua ricevuta.</p>}
      <MesiAPillola mesi={mesi} />
      {ricevuta && <LaRicevuta ricevuta={ricevuta} titolo="h2" />}
      <AltreDelMese altre={altre} />
      {mese && <FattiDelMese {...mese} />}
      {daQuando && (vuota || primaDiCarta) && (
        <p className="max-w-md text-base text-testo-secondario">
          {primaDiCarta
            ? `Prima di ${daQuando} le ${altreDiCarta ? "altre " : ""}ricevute sono quelle di carta che ti ha dato ƎE: Connetto non le ha.`
            : `Si comincia con il canone di ${daQuando}.`}
        </p>
      )}
    </TelaioDeiClienti>
  );
}
