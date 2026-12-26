import type { ReactNode } from "react";
import { Link, useLoaderData } from "react-router";
import { lavoro } from "../guardiano/guardiano.server.ts";
import { dalGiorno } from "../guardiano/parole.ts";
import { laCoda } from "../lavoro/coda.server.ts";
import { paginaDellaConsegna } from "../lavoro/consegna.ts";
import { DisegnoCondiviso, RichiamoDelDisegno } from "../lavoro/disegno-della-casa.tsx";
import { Icona } from "../icone.tsx";
import { euro } from "../lavoro/importi.ts";
import { Incassi } from "../lavoro/incassi.tsx";
import { Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro-coda";

// «Coda», la prima scheda dello spazio di lavoro (DESIGN.md, «Spazio dell'operatore», «Lavoro in coda»; scelta
// dell'agente H del pezzo 2). In cima i tre numeri del giorno: «voci in coda», «incassi di oggi», con il totale
// (sessione 5d), e «registrato oggi». Le voci stanno nell'ordine fisso dei punti fermi (DESIGN.md, «Punti fermi»,
// «Operatore di ƎE»): consegne in ritardo, contestazioni aperte, canoni non pagati, consegne da fare, nuovi canoni da
// controllare, attivazioni e documenti mancanti, scadenze della locazione, controllo annuale della Rete ƎE. Ogni gruppo
// arriva con il pezzo che lo crea; dal pezzo 2 c'è il sesto, le «Attivazioni da completare», e dalla sessione 6b, sopra, il
// quarto, le «Consegne da fare» (scelta H del pezzo 6). Con la coda vuota, «Niente
// in coda» e il registrato di oggi; «Questa settimana» e le chiamate senza esito arrivano con i loro pezzi.
export function meta() {
  return [{ title: "Coda · Connetto" }];
}

// Le pagine di lavoro non restano nella cache del browser del banco (revisione della 2b).
export const headers = () => ({ "Cache-Control": "no-store" });

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, accesso, operatore } = await lavoro(request, { conta: false });
  const coda = await laCoda(accesso.db, chi);
  return { operatore: { ...operatore, inCoda: coda.vociInCoda }, ...coda };
}

type DatiDellaCoda = ReturnType<typeof useLoaderData<typeof loader>>;

// Il numero e la sua parola su una riga: si legge «5 voci in coda».
function Numero({ testo, valore }: { testo: string; valore: number }) {
  return (
    <div className="flex flex-row-reverse items-baseline justify-end gap-2">
      <dt className="text-base text-testo-secondario">{testo}</dt>
      <dd className="text-titolo font-forte tabular-nums">{valore}</dd>
    </div>
  );
}

export default function Coda() {
  const { operatore, vociInCoda, incassiDiOggi, bonificiDiOggi, registratoOggi, consegne, attivazioni, registrati, altriRegistrati } = useLoaderData<typeof loader>();
  return (
    <Telaio operatore={operatore} scheda="coda">
      <div className="flex flex-col gap-x-10 gap-y-2 laterale:flex-row laterale:flex-wrap laterale:items-baseline">
        <h1 className="text-titolo">Coda</h1>
        <dl className="flex flex-wrap gap-x-8 gap-y-1">
          <Numero testo={vociInCoda === 1 ? "voce in coda" : "voci in coda"} valore={vociInCoda} />
          <Numero
            testo={`${incassiDiOggi.quanti === 1 ? "incasso" : "incassi"} di oggi${incassiDiOggi.quanti > 0 ? `, ${incassiDiOggi.totale} in contanti` : ""}`}
            valore={incassiDiOggi.quanti}
          />
          <Numero testo="registrato oggi" valore={registratoOggi} />
        </dl>
      </div>
      {/* Da 1120 px il lavoro da fare a sinistra e quello fatto oggi a destra; più stretto, uno sotto l'altro. */}
      <div className="grid gap-8 due-colonne:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] due-colonne:gap-10">
        {vociInCoda === 0 ? (
          <div className="flex flex-col gap-2">
            <p className="text-sezione">Niente in coda</p>
            <p className="max-w-2xl text-base text-testo-secondario">
              Qui arriveranno le attivazioni da completare, gli incassi da registrare, le consegne da fare e le scadenze,
              nell&apos;ordine in cui farli.
            </p>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-8">
            <DisegnoCondiviso id="disegno-della-casa" />
            {consegne.quante > 0 && (
              <Gruppo id="consegne" titolo="Consegne da fare" quante={consegne.quante} mostrate={consegne.elenco.length}>
                {consegne.elenco.map((c) => (
                  <Voce key={c.casaId} a={paginaDellaConsegna(c.casaId)} indirizzo={c.indirizzo} chi={c.chi ?? ""}>
                    <span className="flex flex-wrap items-baseline gap-x-2 text-secondario">
                      {c.netto !== null && <span className="font-forte tabular-nums">{euro(c.netto)}</span>}
                      <span className="text-testo-secondario">da consegnare {c.conBonifico && "con bonifico, "}{dalGiorno(c.dal)}</span>
                    </span>
                    {c.mancaLaRegola && <Manca>manca la regola del compenso</Manca>}
                  </Voce>
                ))}
              </Gruppo>
            )}
            {attivazioni.quante > 0 && (
              <Gruppo id="attivazioni" titolo="Attivazioni da completare" quante={attivazioni.quante} mostrate={attivazioni.elenco.length}>
                {attivazioni.elenco.map((a) => (
                  <Voce key={a.id} a={`/lavoro/case/${a.id}`} indirizzo={a.indirizzo} chi={a.chi ?? "nessun proprietario ancora"}>
                    <Manca>{a.manca}</Manca>
                  </Voce>
                ))}
              </Gruppo>
            )}
          </div>
        )}
        {incassiDiOggi.quanti + bonificiDiOggi.quanti + registrati.length > 0 && (
          <div className="flex min-w-0 flex-col gap-8">
            {incassiDiOggi.quanti > 0 && (
              <section aria-labelledby="incassi" className="flex flex-col">
                <h2 id="incassi" className={titoloDellElenco}>
                  Incassi di oggi
                </h2>
                <Incassi incassi={incassiDiOggi.elenco} />
                <Altri quanti={incassiDiOggi.altri} cercando="chi ha pagato" />
              </section>
            )}
            {bonificiDiOggi.quanti > 0 && (
              <section aria-labelledby="bonifici" className="flex flex-col">
                <h2 id="bonifici" className={titoloDellElenco}>
                  Bonifici registrati oggi
                </h2>
                <p className="py-2 text-secondario text-testo-secondario">Sono sul conto di ƎE: non contano negli incassi in contanti.</p>
                <Incassi incassi={bonificiDiOggi.elenco} />
                <Altri quanti={bonificiDiOggi.altri} cercando="chi ha pagato" />
              </section>
            )}
            {registrati.length > 0 && <RegistratoOggi registrati={registrati} altri={altriRegistrati} conIncassi={incassiDiOggi.quanti + bonificiDiOggi.quanti > 0} />}
          </div>
        )}
      </div>
    </Telaio>
  );
}

// Un gruppo di voci da fare, dalla più vecchia.
function Gruppo({ id, titolo, quante, mostrate, children }: { id: string; titolo: string; quante: number; mostrate: number; children: ReactNode }) {
  const altre = quante - mostrate;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-sezione">
        {titolo}
      </h2>
      <ul className="flex flex-col gap-2">{children}</ul>
      {altre > 0 && (
        <p className="text-secondario text-testo-secondario">
          {altre === 1 ? "E un'altra, più recente: la trovi" : `E altre ${String(altre)}, più recenti: le trovi`} cercando l&apos;indirizzo.
        </p>
      )}
    </section>
  );
}

function Voce({ a, indirizzo, chi, children }: { a: string; indirizzo: string; chi: string; children: ReactNode }) {
  return (
    <li>
      <Link
        to={a}
        className="flex min-h-18 items-center gap-4 rounded-carta bg-carta p-3 pr-4 shadow-carta hover:bg-tenue laterale:border laterale:border-linea"
      >
        <RichiamoDelDisegno id="disegno-della-casa" className="size-14" />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          {/* La persona a destra dell'indirizzo, se ci sta: così ciò che manca parte sempre dallo stesso punto. */}
          <span className="flex flex-wrap items-baseline justify-between gap-x-4">
            <span className="text-base font-forte wrap-anywhere">{indirizzo}</span>
            <span className="text-secondario wrap-anywhere text-testo-secondario">{chi}</span>
          </span>
          <span className="sr-only"> · </span>
          {children}
        </span>
        <Icona nome="avanti" className="size-4 text-testo-secondario" />
      </Link>
    </li>
  );
}

const Manca = ({ children }: { children: string }) => (
  <span className="flex min-w-0 gap-1.5 text-secondario font-forte text-ambra">
    <Icona nome="orologio" spessa className="mt-0.75 size-3.5" />
    <span className="min-w-0 wrap-anywhere">{children}</span>
  </span>
);

const titoloDellElenco = "border-b border-linea pb-2 text-sezione max-laterale:border-contorno/35";

const Altri = ({ quanti, cercando }: { quanti: number; cercando?: string }) =>
  quanti > 0 && (
    <p className="pt-2 text-secondario text-testo-secondario">
      E {quanti === 1 ? "un altro, più vecchio" : `altri ${String(quanti)}, più vecchi`}
      {cercando && `: ${quanti === 1 ? "lo" : "li"} trovi cercando ${cercando}`}.
    </p>
  );

// Il lavoro già fatto oggi, dal più recente: un elenco pulito, più leggero delle voci da fare. Gli incassi stanno sopra, una
// volta sola: il titolo lo dice, perché il numero in cima conta anche loro.
function RegistratoOggi({ registrati, altri, conIncassi }: { registrati: DatiDellaCoda["registrati"]; altri: number; conIncassi: boolean }) {
  return (
    <section aria-labelledby="registrato" className="flex flex-col">
      <h2 id="registrato" className={titoloDellElenco}>
        {conIncassi ? "Altro registrato oggi" : "Registrato oggi"}
      </h2>
      <ul className="flex flex-col">
        {registrati.map((r) => (
          <li key={r.id} className="border-b border-linea last:border-b-0 max-laterale:border-contorno/35">
            <Link to={r.a} className="-mx-2 flex min-h-12 items-center gap-3 rounded-interno px-2 py-2 hover:bg-tenue">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-base wrap-anywhere">{r.cosa}</span>
                <span className="text-secondario wrap-anywhere text-testo-secondario">{r.dove}</span>
                <span className="text-secondario text-testo-secondario tabular-nums">
                  alle {r.ora} · {r.chi}
                </span>
              </span>
              <Icona nome="avanti" className="size-4 text-testo-secondario" />
            </Link>
          </li>
        ))}
      </ul>
      <Altri quanti={altri} />
    </section>
  );
}
