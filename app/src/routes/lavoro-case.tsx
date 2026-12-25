import { useEffect, useRef } from "react";
import { data, Form, Link, redirect, useActionData, useLoaderData, useNavigate, useNavigation } from "react-router";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { AnnullaNelFoglio, campoDiTesto, filaDelFoglio, Foglio, principaleNelFoglio, Riquadro } from "../componenti.tsx";
import { lavoro } from "../guardiano/guardiano.server.ts";
import { creaCasa } from "../lavoro/case.server.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro-case";

// «Case», la seconda scheda dello spazio di lavoro. Una casa si trova scrivendo l'indirizzo nella barra in cima
// (DESIGN.md, «Chi è e dove, e ricerca per indirizzo»). «Nuova casa» (DESIGN.md, «Attivazione», «come nasce una casa»,
// decisione dell'utente del 19/12/2026) apre il foglio del primo passo, con l'indirizzo e basta (?foglio=nuova, così
// «Indietro» e il ricaricamento lo ritrovano); la stessa casa scritta in un altro modo è «già in Connetto», con
// «Aprila». Le regole sono in src/lavoro/case.server.ts.
export function meta() {
  return [{ title: "Case · Connetto" }];
}

// Le risposte non restano nella cache del browser del banco (revisione della 2b: senza questa funzione React Router
// non manda le intestazioni del loader).
export const headers = () => ({ "Cache-Control": "no-store" });

export async function loader({ request }: Route.LoaderArgs) {
  const { operatore } = await lavoro(request);
  const foglio = new URL(request.url).searchParams.get("foglio") === "nuova" ? ("nuova" as const) : null;
  return { operatore, foglio };
}

export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request);
  const modulo = await request.formData();
  if (modulo.get("intento") !== "nuova-casa") throw new Response(null, { status: 400 });
  const campo = (nome: string) => {
    const valore = modulo.get(nome);
    return typeof valore === "string" ? valore : "";
  };
  const scritto = { via: campo("via"), civico: campo("civico"), interno: campo("interno"), comune: campo("comune"), cap: campo("cap") };
  const esito = await creaCasa(accesso.db, chi, scritto);
  if (esito.esito === "creata") return redirect(`/lavoro/case/${esito.id}?fatto=creata`);
  return data({ esito, scritto }, { status: esito.esito === "gia-in-connetto" ? 200 : 400 });
}

const COSA_MANCA = { via: "Scrivi la via per continuare.", civico: "Scrivi il numero civico per continuare.", comune: "Scrivi il comune per continuare.", cap: "Il CAP ha cinque cifre, per esempio 40122. Se non lo sai, lascialo vuoto." };
const DOVE = { via: "dalla via", civico: "dal civico", interno: "dall'interno", comune: "dal comune" };

export default function Case() {
  const { operatore, foglio } = useLoaderData<typeof loader>();
  const risposta = useActionData<typeof action>();
  const navigate = useNavigate();
  const occupato = useNavigation().state === "submitting";
  const apriNuova = useRef<HTMLAnchorElement>(null);
  const eraAperto = useRef(false);
  // Chiuso il foglio, il fuoco torna su «Nuova casa».
  useEffect(() => {
    if (foglio) eraAperto.current = true;
    else if (eraAperto.current) {
      apriNuova.current?.focus();
      eraAperto.current = false;
    }
  }, [foglio]);
  const nonSiStampa = risposta?.esito.esito === "non-si-stampa" ? risposta.esito : null;
  const manca = risposta?.esito.esito === "manca" ? risposta.esito.campo : (nonSiStampa?.campo ?? null);
  const errore = nonSiStampa
    ? `Togli «${nonSiStampa.cosa}» ${DOVE[nonSiStampa.campo]}: sulle ricevute non si può stampare. Se è un apostrofo o un trattino, riscrivilo con la tastiera.`
    : risposta?.esito.esito === "manca" && COSA_MANCA[risposta.esito.campo];
  const gia = risposta?.esito.esito === "gia-in-connetto" ? risposta.esito : null;
  const valore = (nome: "via" | "civico" | "interno" | "comune" | "cap") => risposta?.scritto[nome] ?? "";

  return (
    <Telaio operatore={operatore} scheda="case">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-titolo">Case</h1>
        <Link
          ref={apriNuova}
          to="/lavoro/case?foglio=nuova"
          preventScrollReset
          className="flex min-h-11 items-center rounded-interno bg-principale px-5 text-base font-forte text-su-principale"
        >
          Nuova casa
        </Link>
      </div>
      <p className="max-w-2xl text-base text-testo-secondario">
        Per trovare una casa, scrivi l&apos;indirizzo nella barra in cima: per esempio «tigli 14».
      </p>

      {foglio === "nuova" && (
        <Foglio id="nuova-casa" titolo="Nuova casa" chiudi={() => void navigate("/lavoro/case", { replace: true, preventScrollReset: true })}>
          <p className="text-base text-testo-secondario">Prima l&apos;indirizzo: persone e locazione si aggiungono nella scheda della casa.</p>
          <Form method="post" className="flex flex-col gap-4" key={gia?.id ?? "nuova"}>
            <input type="hidden" name="intento" value="nuova-casa" />
            <div className="flex flex-col gap-2">
              <label htmlFor="via" className="text-base font-forte">
                Via
              </label>
              <input
                id="via"
                name="via"
                defaultValue={valore("via")}
                autoComplete="off"
                maxLength={100}
                placeholder="Via del Pratello"
                aria-invalid={manca === "via" || undefined}
                aria-describedby={manca === "via" ? "nuova-casa-errore" : undefined}
                className={campoDiTesto}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <label htmlFor="civico" className="text-base font-forte">
                  Civico
                </label>
                <input
                  id="civico"
                  name="civico"
                  defaultValue={valore("civico")}
                  autoComplete="off"
                  maxLength={12}
                  aria-invalid={manca === "civico" || undefined}
                  aria-describedby={manca === "civico" ? "nuova-casa-errore" : undefined}
                  className={campoDiTesto}
                />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor="interno" className="text-base font-forte">
                  Interno <span className="font-testo text-testo-secondario">(se c&apos;è)</span>
                </label>
                <input
                  id="interno"
                  name="interno"
                  defaultValue={valore("interno")}
                  autoComplete="off"
                  maxLength={20}
                  aria-invalid={manca === "interno" || undefined}
                  aria-describedby={manca === "interno" ? "nuova-casa-errore" : undefined}
                  className={campoDiTesto}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <label htmlFor="comune" className="text-base font-forte">
                  Comune
                </label>
                <input
                  id="comune"
                  name="comune"
                  defaultValue={valore("comune")}
                  autoComplete="off"
                  maxLength={60}
                  placeholder="Bologna"
                  aria-invalid={manca === "comune" || undefined}
                  aria-describedby={manca === "comune" ? "nuova-casa-errore" : undefined}
                  className={campoDiTesto}
                />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor="cap" className="text-base font-forte">
                  CAP <span className="font-testo text-testo-secondario">(se lo sai)</span>
                </label>
                <input
                  id="cap"
                  name="cap"
                  defaultValue={valore("cap")}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={10}
                  aria-invalid={manca === "cap" || undefined}
                  aria-describedby={manca === "cap" ? "nuova-casa-errore" : undefined}
                  className={campoDiTesto}
                />
              </div>
            </div>
            {errore && <Riquadro id="nuova-casa-errore" testo={errore} />}
            {gia && (
              <div role="status" className="flex flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3 text-ambra">
                <p className="text-base wrap-anywhere">{gia.indirizzo} è già in Connetto.</p>
                <Link to={`/lavoro/case/${gia.id}`} className="flex min-h-11 items-center self-start text-base font-forte underline underline-offset-4">
                  Aprila
                </Link>
              </div>
            )}
            <div className={filaDelFoglio}>
              <button type="submit" disabled={occupato} className={principaleNelFoglio}>
                Crea la scheda
              </button>
              <AnnullaNelFoglio />
            </div>
          </Form>
        </Foglio>
      )}
    </Telaio>
  );
}
