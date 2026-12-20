import { useEffect, useRef } from "react";
import {
  data,
  Form,
  isRouteErrorResponse,
  Link,
  redirect,
  type ShouldRevalidateFunctionArgs,
  useActionData,
  useLoaderData,
  useNavigate,
  useNavigation,
} from "react-router";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { giornoEMese } from "../accesso/testi.server.ts";
import { AnnullaNelFoglio, CampiDaCorreggere, campoDiTesto, Conferma, filaDelFoglio, Foglio, principaleNelFoglio, Riquadro } from "../componenti.tsx";
import { lavoro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { Icona } from "../lavoro/icone.tsx";
import { segnaAperta } from "../lavoro/persone.server.ts";
import { LUNGHEZZA_DELLA_RAGIONE_SOCIALE } from "../lavoro/parti.ts";
import {
  modificaLaSocieta,
  paginaDellaSocieta,
  sedeDi,
  type CampoDellaSocieta,
  type ErroriDellaSocieta,
  type ModificaDellaSocieta,
  type SocietaGiaInConnetto,
} from "../lavoro/societa.server.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro-societa";

// La pagina della società per l'operatore (DESIGN.md, «La casa di una società», proposta 1; sessione 2-bis a), nel telaio
// dello spazio di lavoro, come la pagina della persona: in cima ragione sociale, partita IVA e sede con «Modifica»; poi
// le sue case, ciascuna con la sua scheda, e «Modifiche» con chi e quando. Il riquadro «Rappresentante» arriva con la
// 2-bis c. Passa dal guardiano come la pagina della persona: per ora la vede solo l'operatore della sua agenzia. Aprirla
// la mette fra gli «Aperti di recente». Le regole sono in src/lavoro/societa.server.ts: qui solo la forma.

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  // Senza i dati (la pagina «non trovata») il titolo resta generico.
  const nome = caricato?.ragioneSociale;
  return [{ title: nome ? `${nome} · Connetto` : "Società · Connetto" }];
}

const NIENTE_CACHE = { "Cache-Control": "no-store" };
// Senza questa funzione React Router non manda le intestazioni del loader e dell'azione (revisione della 2b).
export const headers = () => NIENTE_CACHE;
const CAMPI: readonly CampoDellaSocieta[] = ["ragioneSociale", "partitaIva", "via", "civico", "comune"];

// Le parole di una riga di «Modifiche» (testi dell'agente, DESIGN.md, «Testi e forme dell'agente nella sessione 2-bis a»).
function cosaDice(m: ModificaDellaSocieta) {
  const quando = giornoEMese(m.il);
  switch (m.tipo) {
    case "societa-creata":
      return `Società creata da ${m.da} il ${quando}.`;
    case "ragione-sociale-cambiata":
      return `Ragione sociale: prima ${m.prima ?? ""}, cambiata da ${m.da} il ${quando}.`;
    case "partita-iva-cambiata":
      return `Partita IVA: prima ${m.prima ?? ""}, cambiata da ${m.da} il ${quando}.`;
    default:
      return `Sede: prima ${m.prima ?? ""}, cambiata da ${m.da} il ${quando}.`;
  }
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  const pagina = await paginaDellaSocieta(accesso.db, chi, params.societa, oggiARoma());
  if (!pagina) nonTrovata();
  await segnaAperta(accesso.db, chi, pagina.id, "societa");
  const q = new URL(request.url).searchParams;
  return data(
    {
      operatore: { nome: chi.nome, cognome: chi.cognome },
      id: pagina.id,
      ragioneSociale: pagina.ragioneSociale,
      partitaIva: pagina.partitaIva,
      via: pagina.via,
      civico: pagina.civico,
      comune: pagina.comune,
      sede: sedeDi(pagina),
      case: pagina.case,
      modifiche: pagina.modifiche.map(cosaDice),
      foglio: q.get("foglio") === "modifica" ? ("modifica" as const) : null,
      conferma: q.get("fatto") === "modificata" ? "Modifiche salvate." : null,
    },
    { headers: NIENTE_CACHE },
  );
}

type Risposta = { errori: ErroriDellaSocieta; gia: SocietaGiaInConnetto | null; campi: Record<CampoDellaSocieta, string> };

export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request);
  const modulo = await request.formData();
  const campo = (nome: string) => {
    const valore = modulo.get(nome);
    return typeof valore === "string" ? valore.slice(0, 200) : "";
  };
  if (campo("intento") !== "modifica") throw new Response(null, { status: 400 });
  const campi = Object.fromEntries(CAMPI.map((c) => [c, campo(c)])) as Record<CampoDellaSocieta, string>;
  const esito = await modificaLaSocieta(accesso.db, chi, params.societa, campi);
  if (esito.esito === "non-trovata") nonTrovata();
  if (esito.esito === "errori") return data<Risposta>({ errori: esito.errori, gia: null, campi }, { status: 400, headers: NIENTE_CACHE });
  if (esito.esito === "gia-in-connetto") return data<Risposta>({ errori: {}, gia: esito.societa, campi }, { status: 409, headers: NIENTE_CACHE });
  return redirect(`/lavoro/societa/${encodeURIComponent(params.societa)}?fatto=modificata`);
}

// «Svuota» degli aperti di recente non cambia questa pagina: ricaricarla la segnerebbe di nuovo fra i recenti.
export function shouldRevalidate({ formAction, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  return formAction === "/lavoro/cerca" ? false : defaultShouldRevalidate;
}

const PAROLE: Record<CampoDellaSocieta, Partial<Record<"manca" | "cifre" | "controllo", string>>> = {
  ragioneSociale: { manca: "Scrivi la ragione sociale per salvare." },
  partitaIva: {
    manca: "Scrivi la partita IVA per salvare.",
    cifre: "La partita IVA ha 11 cifre: controlla di averle scritte tutte.",
    controllo: "Controlla la partita IVA: una cifra non torna.",
  },
  via: { manca: "Scrivi la via della sede per salvare." },
  civico: { manca: "Scrivi il civico della sede per salvare." },
  comune: { manca: "Scrivi il comune della sede per salvare." },
};

export default function Societa() {
  const pagina = useLoaderData<typeof loader>();
  const risposta = useActionData<typeof action>();
  const navigate = useNavigate();
  const occupato = useNavigation().state === "submitting";
  const qui = `/lavoro/societa/${pagina.id}`;

  // Il foglio si chiude con «Annulla» o con Esc; il fuoco torna su «Modifica».
  const daRiprendere = useRef(false);
  const chiudi = () => {
    daRiprendere.current = true;
    void navigate(qui, { replace: true, preventScrollReset: true });
  };
  useEffect(() => {
    if (pagina.foglio || !daRiprendere.current) return;
    document.querySelector<HTMLElement>('[data-apre="modifica"]')?.focus();
    daRiprendere.current = false;
  }, [pagina.foglio]);

  return (
    <Telaio operatore={pagina.operatore} scheda="persone">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-occhiello uppercase tracking-wide text-testo-secondario">Società</p>
          <h1 className="text-titolo break-words">{pagina.ragioneSociale}</h1>
          <p className="text-base text-testo-secondario break-words">
            P. IVA {pagina.partitaIva} · sede in {pagina.sede}
          </p>
        </div>
        <Link
          to={`${qui}?foglio=modifica`}
          preventScrollReset
          data-apre="modifica"
          className="flex min-h-11 items-center rounded-interno bg-pulsante-secondario px-5 text-base font-forte text-testo"
        >
          Modifica
        </Link>
      </div>

      {pagina.conferma && <Conferma testo={pagina.conferma} />}

      <div className="grid items-start gap-6 due-colonne:grid-cols-2">
        <section aria-labelledby="case-della-societa" className="flex min-w-0 flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta">
          <h2 id="case-della-societa" className="text-sezione">
            Case
          </h2>
          {pagina.case.length === 0 ? (
            <p className="text-base text-testo-secondario">Nessuna casa ancora.</p>
          ) : (
            <ul className="flex flex-col">
              {pagina.case.map((c) => (
                <li key={c.chiave} className="border-b border-linea-leggera last:border-b-0">
                  <Link to={`/lavoro/case/${c.casaId}`} className="flex min-h-11 items-center gap-3 py-3">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-base font-forte break-words text-rame underline underline-offset-4">{c.indirizzo}</span>
                      <span className="text-secondario text-testo-secondario">{c.rapporto}</span>
                    </span>
                    <Icona nome="avanti" className="size-4 text-testo-secondario" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="modifiche" className="flex min-w-0 flex-col gap-3">
          <h2 id="modifiche" className="text-sezione">
            Modifiche
          </h2>
          <ul className="flex flex-col rounded-carta bg-carta px-4 shadow-carta">
            {pagina.modifiche.map((riga, n) => (
              <li key={n} className="border-b border-linea-leggera py-3 text-base last:border-b-0">
                {riga}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {pagina.foglio === "modifica" && <FoglioModifica pagina={pagina} risposta={risposta ?? null} chiudi={chiudi} occupato={occupato} />}
    </Telaio>
  );
}

function FoglioModifica({
  pagina,
  risposta,
  chiudi,
  occupato,
}: {
  pagina: ReturnType<typeof useLoaderData<typeof loader>>;
  risposta: Risposta | null;
  chiudi: () => void;
  occupato: boolean;
}) {
  // Dopo un errore il modulo tiene quello che si era scritto.
  const prima: Record<CampoDellaSocieta, string> = risposta?.campi ?? {
    ragioneSociale: pagina.ragioneSociale,
    partitaIva: pagina.partitaIva,
    via: pagina.via,
    civico: pagina.civico,
    comune: pagina.comune,
  };
  const errori = risposta?.errori ?? {};
  const campo = (nome: CampoDellaSocieta, etichetta: string, lunghezza: number) => {
    const errore = errori[nome];
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={`modifica-${nome}`} className="text-base font-forte">
          {etichetta}
        </label>
        <input
          id={`modifica-${nome}`}
          name={nome}
          defaultValue={prima[nome]}
          autoComplete="off"
          spellCheck={nome === "partitaIva" ? false : undefined}
          maxLength={lunghezza}
          aria-invalid={errore ? true : undefined}
          aria-describedby={errore ? `modifica-${nome}-errore` : undefined}
          className={campoDiTesto}
        />
        {errore && (
          <p id={`modifica-${nome}-errore`} className="text-secondario font-forte text-ambra">
            {PAROLE[nome][errore]}
          </p>
        )}
      </div>
    );
  };
  return (
    <Foglio id="modifica" titolo={`Modifica ${pagina.ragioneSociale}`} chiudi={chiudi}>
      <Form method="post" className="flex flex-col gap-4">
        <input type="hidden" name="intento" value="modifica" />
        <CampiDaCorreggere quanti={Object.keys(errori).length} risposta={risposta} />
        {campo("ragioneSociale", "Ragione sociale", LUNGHEZZA_DELLA_RAGIONE_SOCIALE)}
        {campo("partitaIva", "Partita IVA", 20)}
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 text-occhiello uppercase tracking-wide text-testo-secondario">Sede</legend>
          {campo("via", "Via", 100)}
          {campo("civico", "Civico", 12)}
          {campo("comune", "Comune", 60)}
        </fieldset>
        {risposta?.gia && (
          <Riquadro
            id="modifica-gia"
            testo={`La partita IVA ${risposta.gia.partitaIva} è già di ${risposta.gia.ragioneSociale}, in Connetto: controlla quella scritta qui.`}
          />
        )}
        <div className={filaDelFoglio}>
          <button type="submit" disabled={occupato} className={principaleNelFoglio}>
            Salva
          </button>
          <AnnullaNelFoglio />
        </div>
      </Form>
    </Foglio>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const nonTrovata = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</p>
      <h1 className="text-titolo">{nonTrovata ? "Società non trovata" : "Qualcosa non ha funzionato"}</h1>
      <p className="text-base text-testo-secondario">
        {nonTrovata ? "Aprila dalla scheda di una sua casa." : "Riprova tra poco; se non va ancora, avvisa chi gestisce Connetto."}
      </p>
      <Link to="/lavoro" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
        Oggi
      </Link>
    </main>
  );
}
