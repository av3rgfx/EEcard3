import { Link, useLoaderData } from "react-router";
import { cliente, cosaVedeIlCliente } from "../guardiano/guardiano.server.ts";
import { giorno, rapporto, risposta } from "../guardiano/parole.ts";
import { Risposte } from "../componenti.tsx";
import type { Route } from "./+types/cosa-vedi";

// «Cosa vedi», provvisoria (docs/PIANO.md, 1.5): per chi è entrato, le case con cui ha un rapporto che oggi gli dà
// qualcosa e i suoi dati, con le risposte del guardiano. Serve a provare la tabella di PRODUCT.md §10.7 nel browser;
// le pagine vere della casa arrivano con i pezzi dopo. Per chi rappresenta una società, anche le case della società
// («per Glicini Immobiliare S.r.l.») e i suoi dati, finché la rappresenta (sessione 2-bis c; le pagine dei clienti con il
// pezzo 4).
// Nomi, case e dati della società: mai nella cache del browser (revisione di sicurezza della 2-bis d).
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta() {
  return [{ title: "Cosa vedi · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, accesso } = await cliente(request);
  const visto = await cosaVedeIlCliente(accesso.db, chi);
  return {
    case: visto.case.map((c) => ({ id: c.id, indirizzo: c.indirizzo, rapporti: c.rapporti.map(rapporto) })),
    societa: visto.societa.map((s) => ({
      id: s.id,
      ragioneSociale: s.ragioneSociale,
      partitaIva: s.partitaIva,
      sede: s.sede,
      rappresentanti: s.rappresentanti.map((r) => ({
        chiave: `${r.nome}-${r.dal}`,
        nome: r.nome,
        quando: r.al ? `dal ${giorno(r.dal)} al ${giorno(r.al)}` : `dal ${giorno(r.dal)}`,
        documento: `controllata su ${r.documento} del ${giorno(r.documentoDel)}`,
      })),
    })),
    suoi: visto.suoi.map((r) => ({ voce: r.voce, titolo: r.titolo, risposta: risposta(r.permesso) })),
  };
}

const collegamento = "min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4";

export default function CosaVedi() {
  const { case: case_, societa, suoi } = useLoaderData<typeof loader>();
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">Connetto</p>
      <Link to="/casa" className={collegamento}>
        La tua casa
      </Link>
      <h1 className="text-titolo">Cosa vedi</h1>
      <p className="text-base text-testo-secondario">
        Pagina provvisoria: dice cosa ti lascia vedere Connetto oggi, casa per casa. Le pagine della casa arrivano più
        avanti.
      </p>
      <section aria-labelledby="case" className="flex flex-col gap-3">
        <h2 id="case" className="text-sezione">
          Le tue case
        </h2>
        {case_.length === 0 ? (
          <p className="text-base text-testo-secondario">
            Oggi nessuna casa è legata a te in Connetto. Se te ne aspetti una, chiama ƎE.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {case_.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/cosa-vedi/${c.id}`}
                  className="flex min-h-11 flex-col gap-1 rounded-carta bg-carta p-5 shadow-carta"
                >
                  <span className="text-base font-forte text-rame underline underline-offset-4 wrap-anywhere">{c.indirizzo}</span>
                  {c.rapporti.map((r) => (
                    <span key={r} className="text-secondario text-testo-secondario wrap-anywhere">
                      {r}
                    </span>
                  ))}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {societa.map((s) => (
        <section key={s.id} aria-labelledby={`societa-${s.id}`} className="flex flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta">
          <h2 id={`societa-${s.id}`} className="text-sezione wrap-anywhere">
            {s.ragioneSociale}
          </h2>
          <p className="text-base text-testo-secondario">La rappresenti tu: vedi i suoi dati.</p>
          <dl className="flex flex-col gap-2">
            <div className="flex flex-col">
              <dt className="text-secondario text-testo-secondario">Partita IVA</dt>
              <dd className="text-base">{s.partitaIva}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-secondario text-testo-secondario">Sede</dt>
              <dd className="text-base wrap-anywhere">{s.sede}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-secondario text-testo-secondario">Chi la rappresenta e chi l&apos;ha rappresentata prima</dt>
              {s.rappresentanti.map((r) => (
                <dd key={r.chiave} className="flex flex-col py-1">
                  <span className="text-base wrap-anywhere">
                    {r.nome}, {r.quando}
                  </span>
                  <span className="text-secondario text-testo-secondario wrap-anywhere">{r.documento}</span>
                </dd>
              ))}
            </div>
          </dl>
        </section>
      ))}
      <section aria-labelledby="suoi" className="flex flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta">
        <h2 id="suoi" className="text-sezione">
          I tuoi dati
        </h2>
        <Risposte righe={suoi} />
      </section>
    </main>
  );
}
