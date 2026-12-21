import { Link, useLoaderData } from "react-router";
import { lavoro } from "../guardiano/guardiano.server.ts";
import { laCoda } from "../lavoro/coda.server.ts";
import { DisegnoDellaCasa } from "../lavoro/disegno-della-casa.tsx";
import { Icona } from "../lavoro/icone.tsx";
import { Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro-coda";

// «Coda», la prima scheda dello spazio di lavoro (DESIGN.md, «Spazio dell'operatore», «Lavoro in coda»; scelta
// dell'agente H del pezzo 2). In cima i numeri del giorno che ci sono già: «voci in coda» e «registrato oggi»; «incassi
// di oggi» arriva con il pezzo 5. Le voci stanno nell'ordine fisso dei punti fermi (DESIGN.md, «Punti fermi»,
// «Operatore di ƎE»): consegne in ritardo, contestazioni aperte, canoni non pagati, consegne da fare, nuovi canoni da
// controllare, attivazioni e documenti mancanti, scadenze della locazione, controllo annuale della Rete ƎE. Ogni gruppo
// arriva con il pezzo che lo crea; dal pezzo 2 c'è il sesto, le «Attivazioni da completare». Con la coda vuota, «Niente
// in coda» e il registrato di oggi; «Questa settimana» e le chiamate senza esito arrivano con i loro pezzi.
export function meta() {
  return [{ title: "Coda · Connetto" }];
}

// Le pagine di lavoro non restano nella cache del browser del banco (revisione della 2b).
export const headers = () => ({ "Cache-Control": "no-store" });

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  return { operatore: { nome: chi.nome, cognome: chi.cognome }, ...(await laCoda(accesso.db, chi)) };
}

function Numero({ testo, valore }: { testo: string; valore: number }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-secondario text-testo-secondario">{testo}</dt>
      <dd className="text-titolo font-forte tabular-nums">{valore}</dd>
    </div>
  );
}

const riga = "flex min-h-11 items-center gap-4 rounded-carta bg-carta p-4 shadow-carta hover:bg-tenue";

export default function Coda() {
  const { operatore, vociInCoda, registratoOggi, attivazioni, registrati, altriRegistrati } = useLoaderData<typeof loader>();
  return (
    <Telaio operatore={operatore} scheda="coda">
      <h1 className="text-titolo">Coda</h1>
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        <Numero testo="voci in coda" valore={vociInCoda} />
        <Numero testo="registrato oggi" valore={registratoOggi} />
      </dl>
      {vociInCoda === 0 ? (
        <>
          <p className="text-sezione">Niente in coda</p>
          <p className="max-w-2xl text-base text-testo-secondario">
            Qui arriveranno le attivazioni da completare, gli incassi da registrare, le consegne da fare e le scadenze,
            nell&apos;ordine in cui farli.
          </p>
          {registrati.length > 0 && (
            <section aria-labelledby="registrato" className="flex max-w-2xl flex-col gap-3">
              <h2 id="registrato" className="text-sezione">
                Registrato oggi
              </h2>
              <ul className="flex flex-col gap-2">
                {registrati.map((r) => (
                  <li key={r.id}>
                    <Link to={r.a} className={riga}>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-base font-forte wrap-anywhere">{r.cosa}</span>
                        <span className="text-secondario wrap-anywhere text-testo-secondario">{r.dove}</span>
                        <span className="text-secondario text-testo-secondario">
                          alle {r.ora} · {r.chi}
                        </span>
                      </span>
                      <Icona nome="avanti" className="size-4 text-testo-secondario" />
                    </Link>
                  </li>
                ))}
              </ul>
              {altriRegistrati > 0 && (
                <p className="text-secondario text-testo-secondario">
                  E {altriRegistrati === 1 ? "un altro, più vecchio" : `altri ${String(altriRegistrati)}, più vecchi`}.
                </p>
              )}
            </section>
          )}
        </>
      ) : (
        <section aria-labelledby="attivazioni" className="flex flex-col gap-3">
          <h2 className="flex flex-wrap items-baseline gap-x-3 text-sezione">
            <span id="attivazioni">Attivazioni da completare</span>
            <span className="text-base font-forte text-testo-secondario tabular-nums">{vociInCoda}</span>
          </h2>
          <ul className="flex flex-col gap-2">
            {attivazioni.map((a) => (
              <li key={a.id}>
                <Link to={`/lavoro/case/${a.id}`} className={riga}>
                  <DisegnoDellaCasa className="size-12" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-base font-forte wrap-anywhere">{a.indirizzo}</span>
                    <span className="text-secondario wrap-anywhere text-testo-secondario">
                      {a.chi ?? "nessun proprietario ancora"} · {a.manca}
                    </span>
                  </span>
                  <Icona nome="avanti" className="size-4 text-testo-secondario" />
                </Link>
              </li>
            ))}
          </ul>
          {vociInCoda > attivazioni.length && (
            <p className="text-secondario text-testo-secondario">
              E altre {String(vociInCoda - attivazioni.length)}, più recenti: le trovi cercando l&apos;indirizzo.
            </p>
          )}
        </section>
      )}
    </Telaio>
  );
}
