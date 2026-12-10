import { Link, useLoaderData } from "react-router";
import { cercaPersone } from "../accesso/banco.server.ts";
import { richiediLavoro } from "../accesso/lavoro.server.ts";
import { mostraRecapito } from "../accesso/recapiti.ts";
import { CercaPersona } from "../componenti.tsx";
import { accesso } from "../servizi.server.ts";
import type { Route } from "./+types/lavoro-persone";

// I risultati di «Trova una persona», provvisoria fino alla ricerca dell'operatore del pezzo 2 (DESIGN.md, decisione
// del 10/12/2026): solo le persone clienti dell'agenzia di chi cerca, al massimo 10.
export function meta() {
  return [{ title: "Trova una persona · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const chi = await richiediLavoro(accesso(), request);
  const scritto = (new URL(request.url).searchParams.get("cerca") ?? "").slice(0, 100);
  const trovate = await cercaPersone(accesso().db, chi, scritto);
  return {
    scritto,
    corto: scritto.trim().length < 2,
    trovate: trovate.map((t) => ({
      id: t.id,
      nome: `${t.nome} ${t.cognome}`,
      recapiti: [t.email, t.cellulare && mostraRecapito({ tipo: "cellulare", cellulare: t.cellulare })]
        .filter(Boolean)
        .join(" · "),
    })),
  };
}

export default function TrovaUnaPersona() {
  const { scritto, corto, trovate } = useLoaderData<typeof loader>();
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</p>
      <Link to="/lavoro" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
        Oggi
      </Link>
      <h1 className="text-titolo">Trova una persona</h1>
      <CercaPersona key={scritto} scritto={scritto} />
      <section aria-labelledby="risultati" className="flex flex-col gap-3">
        <h2 id="risultati" className="text-sezione">
          Persone
        </h2>
        {corto ? (
          <p className="text-base text-testo-secondario">Scrivi almeno 2 lettere del nome, dell'email o del cellulare.</p>
        ) : trovate.length === 0 ? (
          <p className="text-base text-testo-secondario">Nessun risultato per «{scritto.trim()}».</p>
        ) : (
          <ul className="flex flex-col rounded-carta bg-carta shadow-carta">
            {trovate.map((t) => (
              <li key={t.id} className="border-b border-linea-leggera last:border-b-0">
                <Link to={`/lavoro/persone/${t.id}`} className="flex min-h-12 flex-col justify-center gap-1 px-4 py-3">
                  <span className="text-base font-forte">{t.nome}</span>
                  {t.recapiti && <span className="text-secondario break-all text-testo-secondario">{t.recapiti}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {trovate.length === 10 && (
          <p className="text-secondario text-testo-secondario">
            Si vedono le prime 10: scrivi qualcosa in più per trovare le altre.
          </p>
        )}
      </section>
    </main>
  );
}
