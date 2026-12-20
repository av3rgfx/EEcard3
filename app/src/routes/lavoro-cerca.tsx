import { data, Link, useActionData, useLoaderData } from "react-router";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { lavoro } from "../guardiano/guardiano.server.ts";
import { apertiDiRecente, cerca, svuotaRecenti } from "../lavoro/persone.server.ts";
import { ALTRE_SOCIETA, nuovaCasaDallaRicerca, type ApertoDiRecente } from "../lavoro/ricerca.ts";
import { NuovaCasa, Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro-cerca";

// La ricerca dell'operatore (DESIGN.md, «Richieste del collaboratore di ƎE», «Ricerca dell'operatore» e «Schermate»).
// La barra in cima a ogni pagina (src/lavoro/telaio.tsx) chiede qui, senza cambiare pagina: con una lettura gli «Aperti
// di recente», con un invio i risultati. Il testo scritto non si salva e non va mai nell'indirizzo: solo nel corpo
// dell'invio, perché i registri del server e del router scrivono gli indirizzi (ARCHITECTURE.md, «Registri»); le
// risposte non restano nella cache. Senza JavaScript il modulo della barra fa lo stesso invio, e la pagina mostra gli
// stessi elenchi; «Svuota» è un invio anche lui.
export function meta() {
  return [{ title: "Trova cliente o casa · Connetto" }];
}

const NIENTE_CACHE = { "Cache-Control": "no-store" };
export const headers = () => NIENTE_CACHE;

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  const operatore = { nome: chi.nome, cognome: chi.cognome };
  return data({ operatore, recenti: await apertiDiRecente(accesso.db, chi) }, { headers: NIENTE_CACHE });
}

export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request);
  const modulo = await request.formData();
  if (modulo.get("intento") === "svuota") {
    await svuotaRecenti(accesso.db, chi);
    return data({ recenti: [] }, { headers: NIENTE_CACHE });
  }
  const valore = modulo.get("q");
  const scritto = typeof valore === "string" ? valore : "";
  return data({ scritto, ...(await cerca(accesso.db, chi, scritto)) }, { headers: NIENTE_CACHE });
}

const riga = "flex min-h-11 flex-col rounded-interno border border-linea bg-carta px-4 py-3";

// Dove porta un aperto di recente, il suo nome e la riga sotto.
function dove(r: ApertoDiRecente) {
  if (r.tipo === "persona") return { a: `/lavoro/persone/${r.id}`, nome: `${r.nome} ${r.cognome}`, sotto: r.riga };
  if (r.tipo === "societa") return { a: `/lavoro/societa/${r.id}`, nome: r.ragioneSociale, sotto: r.riga };
  return { a: `/lavoro/case/${r.id}`, nome: r.indirizzo, sotto: r.chi };
}

// La pagina che si vede solo senza JavaScript.
export default function Cerca() {
  const caricato = useLoaderData<typeof loader>();
  const inviato = useActionData<typeof action>();
  const trovati = inviato && "scritto" in inviato ? inviato : null;
  const recenti = inviato && "recenti" in inviato ? inviato.recenti : caricato.recenti;
  return (
    <Telaio operatore={caricato.operatore} scheda={null}>
      <h1 className="text-titolo">{trovati ? `Risultati per «${trovati.scritto}»` : "Aperti di recente"}</h1>
      {trovati ? (
        <>
          {trovati.persone.length + trovati.societa.length + trovati.case.length === 0 &&
            (nuovaCasaDallaRicerca(trovati) ? (
              <p className="flex flex-wrap items-center gap-x-2 text-base text-testo-secondario">
                <span>Nessuna casa per «{trovati.scritto}».</span>
                <NuovaCasa />
              </p>
            ) : (
              <p className="text-base text-testo-secondario">Nessun risultato per «{trovati.scritto}».</p>
            ))}
          {trovati.persone.length > 0 && (
            <section aria-labelledby="persone" className="flex flex-col gap-2">
              <h2 id="persone" className="text-sezione">
                Persone
              </h2>
              <ul className="flex flex-col gap-2">
                {trovati.persone.map((p) => (
                  <li key={p.id}>
                    <Link to={`/lavoro/persone/${p.id}`} className={riga}>
                      <span className="font-forte text-rame underline underline-offset-4">
                        {p.nome} {p.cognome}
                      </span>{" "}
                      <span className="text-secondario text-testo-secondario">{p.riga}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {trovati.altrePersone && (
                <p className="text-secondario text-testo-secondario">
                  Ce ne sono altre: scrivi anche il nome o l&apos;indirizzo per trovare meno persone.
                </p>
              )}
            </section>
          )}
          {trovati.societa.length > 0 && (
            <section aria-labelledby="societa" className="flex flex-col gap-2">
              <h2 id="societa" className="text-sezione">
                Società
              </h2>
              <ul className="flex flex-col gap-2">
                {trovati.societa.map((x) => (
                  <li key={x.id}>
                    <Link to={`/lavoro/societa/${x.id}`} className={riga}>
                      <span className="font-forte text-rame underline underline-offset-4">{x.ragioneSociale}</span>{" "}
                      <span className="text-secondario text-testo-secondario">{x.riga}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {trovati.altreSocieta && <p className="text-secondario text-testo-secondario">{ALTRE_SOCIETA}</p>}
            </section>
          )}
          {trovati.case.length > 0 && (
            <section aria-labelledby="case" className="flex flex-col gap-2">
              <h2 id="case" className="text-sezione">
                Case
              </h2>
              <ul className="flex flex-col gap-2">
                {trovati.case.map((c) => (
                  <li key={c.id}>
                    <Link to={`/lavoro/case/${c.id}`} className={riga}>
                      <span className="font-forte text-rame underline underline-offset-4">{c.indirizzo}</span>{" "}
                      <span className="text-secondario text-testo-secondario">{c.chi}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {trovati.altreCase && <p className="text-secondario text-testo-secondario">Scrivi anche l&apos;interno per trovare meno case.</p>}
            </section>
          )}
        </>
      ) : recenti.length === 0 ? (
        <p className="text-base text-testo-secondario">Le persone e le case che apri compaiono qui.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {recenti.map((r) => (
              <li key={r.id}>
                <Link to={dove(r).a} className={riga}>
                  <span className="font-forte text-rame underline underline-offset-4">{dove(r).nome}</span>{" "}
                  <span className="text-secondario text-testo-secondario">{dove(r).sotto}</span>
                </Link>
              </li>
            ))}
          </ul>
          <form method="post">
            <button type="submit" name="intento" value="svuota" className="min-h-11 rounded-interno px-1 text-base font-forte text-rame underline underline-offset-4">
              Svuota
            </button>
          </form>
        </>
      )}
    </Telaio>
  );
}
