import { useLoaderData } from "react-router";
import { annoAperto, ricevuteInPagina } from "../clienti/ricevute.ts";
import { AltreDelMese, FattiDelMese, LaRicevuta, MesiAPillola, ScegliCasaEAnno, SoldiArrivatiAChiPossiede } from "../clienti/ricevute.tsx";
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
  const q = new URL(request.url).searchParams;
  const { telaio, oggi, elenco, inizio, ...lette } = await clienteConLeRicevute(request, (tutte) => annoAperto(tutte, q)?.voci ?? []);
  return {
    telaio,
    daQuando: inizio && meseEAnno(inizio.mese),
    primaDiCarta: inizio?.primaDiCarta ?? false,
    // Dove si è sempre pagato a chi possiede ƎE non ha dato ricevute, nemmeno di carta (sessione 7h).
    daEE: inizio?.daEE ?? true,
    daChiPossiede: inizio?.daChiPossiede ?? false,
    ...ricevuteInPagina(elenco, lette, q, oggi),
  };
}

export default function Ricevute() {
  const { telaio, daQuando, primaDiCarta, daEE, daChiPossiede, case: case_, anni, mesi, mese, ricevuta, altre, arrivati, altreDiCarta } = useLoaderData<typeof loader>();
  const vuota = ricevuta === null && arrivati === null;
  return (
    <TelaioDeiClienti chi={telaio} sezione="ricevute">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-titolo">Ricevute</h1>
        <ScegliCasaEAnno case_={case_} anni={anni} />
      </div>
      {vuota && (
        <p className="max-w-md text-base">
          Per ora non ce ne sono{daEE ? ": ogni pagamento registrato da ƎE avrà qui la sua ricevuta" : ""}.{daChiPossiede ? " Quando i soldi arrivati a chi possiede la casa sono confermati, lo leggi qui." : ""}
        </p>
      )}
      <MesiAPillola mesi={mesi} />
      {ricevuta && <LaRicevuta ricevuta={ricevuta} titolo="h2" />}
      <AltreDelMese altre={altre} />
      {arrivati && <SoldiArrivatiAChiPossiede arrivati={arrivati} />}
      {mese && <FattiDelMese {...mese} />}
      {daQuando && (vuota || primaDiCarta) && (
        <p className="max-w-md text-base text-testo-secondario">
          {primaDiCarta && !daEE
            ? `Connetto comincia con il canone di ${daQuando}: i pagamenti di prima qui non ci sono.`
            : primaDiCarta
            ? `Prima di ${daQuando} le ${altreDiCarta ? "altre " : ""}ricevute sono quelle di carta che ti ha dato ƎE: Connetto non le ha.`
            : `Si comincia con il canone di ${daQuando}.`}
        </p>
      )}
    </TelaioDeiClienti>
  );
}
