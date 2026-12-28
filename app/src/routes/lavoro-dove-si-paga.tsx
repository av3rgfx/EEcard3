import { data, Link, useLoaderData } from "react-router";
import { lavoro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { data as giorno } from "../lavoro/chi-e-dove.ts";
import { aGruppi } from "../lavoro/iban.ts";
import { foglioDoveSiPaga } from "../lavoro/inquilino.server.ts";
import type { Route } from "./+types/lavoro-dove-si-paga";

// «Dove si paga» da stampare (sessione 3c, proposta 3 e scelta dell'agente B; DESIGN.md, «Al banco»): una pagina A4
// dal browser, aperta in un'altra scheda dall'«Al banco» dell'inquilino. ƎE in testa con il suo indirizzo, la casa, la
// proprietà, chi è in affitto e dove si paga, dalla versione in vigore dell'incarico firmata da tutti. Il conto dei
// bonifici, dalla sessione 7d, è quello scritto in Connetto: intestatario, IBAN e causale; finché manca resta la riga vuota da scrivere a
// mano. Al posto del testo «Testo in attesa del parere
// legale». Nessun PDF conservato. «?casa=» è la casa in affitto.

const NIENTE_CACHE = { "Cache-Control": "no-store" };
export const headers = () => NIENTE_CACHE;

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: caricato.esito === "foglio" ? `Dove si paga · ${caricato.casa} · Connetto` : "Dove si paga · Connetto" }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  const casaId = new URL(request.url).searchParams.get("casa") ?? "";
  const foglio = await foglioDoveSiPaga(accesso.db, chi, params.persona, casaId, oggiARoma());
  if (foglio.esito === "non-trovata") nonTrovata();
  if (foglio.esito !== "foglio")
    return data(
      {
        esito: "non-si-stampa" as const,
        personaId: params.persona,
        perche:
          foglio.esito === "incarico-non-firmato"
            ? `«Dove si paga» si stampa quando l'incarico è firmato da tutti: ${foglio.manca}.`
            : "«Dove si paga» si stampa per chi è in affitto in questa casa oggi.",
      },
      { headers: NIENTE_CACHE },
    );
  const comeSiPaga =
    foglio.dovePaga === "agenzia"
      ? `In agenzia${foglio.indirizzoDellAgenzia ? `, ${foglio.indirizzoDellAgenzia}` : ""}, solo contanti`
      : foglio.dovePaga === "bonifico-ee"
        ? `Con bonifico sul conto di ${foglio.agenzia}`
        : // Di chi è il conto, non a chi è intestato: quello si legge una volta sola, sotto, com'è in banca.
          `Con bonifico sul conto ${foglio.aChi ? `di ${foglio.aChi}` : "della proprietà"}`;
  return data(
    {
      esito: "foglio" as const,
      agenzia: foglio.agenzia,
      indirizzoDellAgenzia: foglio.indirizzoDellAgenzia,
      // Chi ha solo la carta non sa a che numero chiamare: finché ƎE non lo dà, può passare in agenzia, che è in cima al foglio (sessione 7m).
      chiama: foglio.telefonoDellAgenzia ? `${foglio.agenzia} al ${foglio.telefonoDellAgenzia}` : `${foglio.agenzia}, o passa in agenzia`,
      casa: foglio.casa,
      proprieta: foglio.proprieta.join(", "),
      inquilino: foglio.inquilino,
      comeSiPaga,
      ibanAMano: foglio.dovePaga !== "agenzia" && !foglio.conto,
      conto: foglio.conto
        ? { intestatario: foglio.conto.intestatario, iban: aGruppi(foglio.conto.iban), causale: foglio.causale, dal: giorno(foglio.conto.giorno) }
        : null,
      versione: foglio.versione,
      consegnatoIl: foglio.consegnatoIl ? giorno(foglio.consegnatoIl) : null,
    },
    { headers: NIENTE_CACHE },
  );
}

// Un bonifico automatico scrive la stessa causale ogni mese: con «marzo» chi riceve confermerebbe il mese sbagliato.
const SE_PARTE_DA_SOLO = "Se hai un bonifico che parte da solo ogni mese, in banca ferma quello vecchio e fanne uno nuovo con questi dati. Nella causale di quello non scrivere il mese.";

export default function FoglioDoveSiPaga() {
  const pagina = useLoaderData<typeof loader>();
  if (pagina.esito === "non-si-stampa")
    return (
      <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-4 px-6 py-10">
        <p className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</p>
        <h1 className="text-titolo wrap-anywhere">«Dove si paga» non si stampa</h1>
        <p className="text-base">{pagina.perche}</p>
        <Link to={`/lavoro/persone/${pagina.personaId}`} className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
          Torna alla persona
        </Link>
      </main>
    );
  const righe = [
    { etichetta: "La casa", valore: pagina.casa },
    { etichetta: "La proprietà", valore: pagina.proprieta },
    { etichetta: "In affitto", valore: pagina.inquilino },
    { etichetta: "Dove si paga", valore: pagina.comeSiPaga },
  ];
  return (
    <main className="mx-auto flex w-full max-w-[210mm] flex-col gap-6 bg-carta px-8 py-8 text-testo print:max-w-none print:p-0">
      <style>{"@page { size: A4; margin: 18mm; }"}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-interno bg-tenue px-4 py-3 print:hidden">
        <p className="text-secondario text-testo-secondario">Si stampa e si consegna: Connetto non conserva il foglio.</p>
        <button
          type="button"
          onClick={() => {
            window.print();
          }}
          className="min-h-11 rounded-interno bg-principale px-5 text-base font-forte text-su-principale"
        >
          Stampa
        </button>
      </div>

      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-linea pb-4">
        <p className="text-titolo">{pagina.agenzia}</p>
        {pagina.indirizzoDellAgenzia && <p className="text-secondario">{pagina.indirizzoDellAgenzia}</p>}
      </header>

      <h1 className="text-titolo wrap-anywhere">Dove si paga</h1>

      <section aria-labelledby="dati" className="flex flex-col gap-2">
        <h2 id="dati" className="text-sezione">
          I dati
        </h2>
        <dl className="flex flex-col">
          {righe.map((r) => (
            <div key={r.etichetta} className="flex flex-wrap justify-between gap-x-4 border-b border-linea-leggera py-2">
              <dt className="text-base">{r.etichetta}</dt>
              <dd className="text-base font-forte wrap-anywhere">{r.valore}</dd>
            </div>
          ))}
          {pagina.ibanAMano && (
            <div className="flex flex-wrap items-end justify-between gap-x-4 border-b border-linea-leggera py-2">
              <dt className="text-base">Conto (IBAN), scritto a mano</dt>
              <dd className="min-w-[60%] flex-1 border-b border-testo pb-1">
                {/* Una riga vuota: «aria-label» su un dd non vale (axe, fine del pezzo 3), il testo nascosto sì. */}
                <span className="sr-only">da scrivere a mano</span>
              </dd>
            </div>
          )}
        </dl>
        {pagina.ibanAMano && <p className="text-base font-forte">{SE_PARTE_DA_SOLO}</p>}
        <p className="text-secondario text-testo-secondario">Dall&apos;incarico di gestione, versione {pagina.versione}.</p>
      </section>

      {pagina.conto && (
        <section aria-labelledby="bonifico" className="flex flex-col gap-3 rounded-interno border border-linea p-5 break-inside-avoid">
          <h2 id="bonifico" className="text-sezione">
            I dati per il bonifico
          </h2>
          <dl className="flex flex-col gap-3">
            <div className="flex flex-col">
              <dt className="text-secondario">Intestato a</dt>
              <dd className="text-sezione wrap-anywhere">{pagina.conto.intestatario}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-secondario">IBAN</dt>
              <dd className="text-titolo tabular-nums">{pagina.conto.iban}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-secondario">Causale, cambiando il mese ogni volta</dt>
              <dd className="text-sezione wrap-anywhere">{pagina.conto.causale}</dd>
            </div>
          </dl>
          <p className="text-base font-forte">{SE_PARTE_DA_SOLO}</p>
          <p className="text-base">
            Conto scritto in Connetto il {pagina.conto.dal}: questo foglio sostituisce quelli di prima. {pagina.agenzia} non ti chiede mai per email o SMS di pagare su un altro
            conto: se ti arriva un messaggio così, non pagare e chiama {pagina.chiama}.
          </p>
        </section>
      )}

      <section aria-labelledby="testo" className="flex flex-col gap-2">
        <h2 id="testo" className="text-sezione">
          Il testo
        </h2>
        <p className="text-base italic">Testo in attesa del parere legale.</p>
      </section>

      <section aria-labelledby="ricevuta" className="flex flex-col gap-4 break-inside-avoid">
        <h2 id="ricevuta" className="text-sezione">
          Per ricevuta
        </h2>
        <div data-testid="riga-di-firma" className="flex flex-col gap-3 break-inside-avoid">
          <p className="text-base font-forte wrap-anywhere">{pagina.inquilino}</p>
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <p className="min-w-[60%] flex-1 border-b border-testo pb-1 text-secondario">Firma</p>
            <p className="min-w-[25%] border-b border-testo pb-1 text-secondario">Data</p>
          </div>
          {pagina.consegnatoIl && <p className="text-secondario text-testo-secondario">Consegna registrata in Connetto il {pagina.consegnatoIl}.</p>}
        </div>
      </section>
    </main>
  );
}
