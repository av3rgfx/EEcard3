import { isRouteErrorResponse, Link, useLoaderData } from "react-router";
import { casaDaVicino, cliente, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { giorno, rapporto, risposta } from "../guardiano/parole.ts";
import { Risposte } from "../componenti.tsx";
import type { Route } from "./+types/cosa-vedi-casa";

// Una casa da «Cosa vedi», provvisoria (1.5): per ogni voce della casa e delle locazioni che il cliente vede, la
// risposta del guardiano. Una casa che non c'è e una casa che non è sua danno la stessa pagina «non trovata».
// Nomi, case e dati della società: mai nella cache del browser (revisione di sicurezza della 2-bis d).
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: caricato ? `${caricato.indirizzo} · Connetto` : "Casa non trovata · Connetto" }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso } = await cliente(request);
  const casa = await casaDaVicino(accesso.db, chi, params.casa);
  if (!casa) nonTrovata();
  const righe = (rr: typeof casa.dellaCasa) => rr.map((r) => ({ voce: r.voce, titolo: r.titolo, risposta: risposta(r.permesso) }));
  // Un affitto che comincia dopo oggi non è «in corso» (fine del pezzo 3, Marta simulata).
  const oggi = oggiARoma();
  const stato = (dal: string | null) => (dal && dal > oggi ? "non ancora cominciato" : "in corso");
  return {
    indirizzo: casa.indirizzo,
    rapporti: casa.rapporti.map(rapporto),
    dellaCasa: righe(casa.dellaCasa),
    locazioni: casa.locazioni.map((l) => ({
      id: l.id,
      titolo: l.al ? `Affitto dal ${giorno(l.dal)} al ${giorno(l.al)}` : `Affitto dal ${giorno(l.dal)}, ${stato(l.dal)}`,
      righe: righe(l.risposte),
    })),
  };
}

const collegamento = "min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4";
const carta = "flex flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta";

export default function CasaDaVicino() {
  const { indirizzo, rapporti, dellaCasa, locazioni } = useLoaderData<typeof loader>();
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">Connetto · cosa vedi</p>
      <Link to="/cosa-vedi" className={collegamento}>
        Cosa vedi
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-titolo wrap-anywhere">{indirizzo}</h1>
        {rapporti.map((r) => (
          <p key={r} className="text-base text-testo-secondario wrap-anywhere">
            {r}
          </p>
        ))}
      </div>
      <section aria-labelledby="della-casa" className={carta}>
        <h2 id="della-casa" className="text-sezione">
          La casa
        </h2>
        <Risposte righe={dellaCasa} />
      </section>
      {locazioni.map((l) => (
        <section key={l.id} aria-labelledby={`locazione-${l.id}`} className={carta}>
          <h2 id={`locazione-${l.id}`} className="text-sezione wrap-anywhere">
            {l.titolo}
          </h2>
          <Risposte righe={l.righe} />
        </section>
      ))}
    </main>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const nonC = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">Connetto · cosa vedi</p>
      <h1 className="text-titolo">{nonC ? "Casa non trovata" : "Connetto non risponde"}</h1>
      <p className="text-base text-testo-secondario">
        {nonC
          ? "Questo indirizzo non porta a una delle tue case. Le trovi tutte in «Cosa vedi»."
          : "I tuoi dati sono al sicuro. Riprova tra qualche minuto."}
      </p>
      <Link to="/cosa-vedi" className={collegamento}>
        Cosa vedi
      </Link>
    </main>
  );
}
