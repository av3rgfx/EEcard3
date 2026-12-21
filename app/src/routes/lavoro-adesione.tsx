import { data, Link, useLoaderData } from "react-router";
import { lavoro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { foglioDellAdesione } from "../lavoro/adesione.server.ts";
import { foglioDellAdesioneDaInquilino } from "../lavoro/inquilino.server.ts";
import { data as giorno } from "../lavoro/chi-e-dove.ts";
import type { Route } from "./+types/lavoro-adesione";

// Il foglio dell'adesione da stampare (sessione 3b, scelta dell'agente B; DESIGN.md, «Al banco»): una pagina A4 dal
// browser, aperta in un'altra scheda da «Stampa l'adesione», separata dall'incarico. ƎE in testa, chi aderisce (per una
// società ragione sociale, partita IVA e chi la rappresenta), il ruolo, le case di oggi, prezzo e periodo «da definire»
// (PRODUCT.md §11) e la riga della firma. Al posto del testo «Testo in attesa del parere legale». Nessun PDF conservato:
// il foglio vero è quello firmato. «?per=» è la società che la persona rappresenta oggi. Con «?ruolo=inquilino»
// (sessione 3c, proposta 3) l'adesione da inquilino: gratuita, con le case in affitto di oggi.

const NIENTE_CACHE = { "Cache-Control": "no-store" };
export const headers = () => NIENTE_CACHE;

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: caricato.esito === "foglio" ? `Adesione · ${caricato.firmaDi} · Connetto` : "Adesione · Connetto" }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  const q = new URL(request.url).searchParams;
  if (q.get("ruolo") === "inquilino") {
    const foglio = await foglioDellAdesioneDaInquilino(accesso.db, chi, params.persona, oggiARoma());
    if (foglio.esito === "non-trovata") nonTrovata();
    if (foglio.esito !== "foglio")
      return data(
        { esito: "non-si-stampa" as const, personaId: params.persona, perche: "L'adesione da inquilino la firma chi è in affitto oggi in una casa gestita da ƎE." },
        { headers: NIENTE_CACHE },
      );
    return data(
      {
        esito: "foglio" as const,
        agenzia: foglio.agenzia,
        intestata: foglio.intestata,
        firmaDi: foglio.intestata,
        // Senza la forma scelta, un testo senza genere (scelta Q).
        ruolo: foglio.forma === "femminile" ? "Inquilina" : foglio.forma === "maschile" ? "Inquilino" : "In affitto",
        case: foglio.case,
        // Anche un affitto che comincia dopo oggi (fine del pezzo 3, punto aperto della 3c): non «la casa di oggi».
        etichettaDelleCase: foglio.case.length === 1 ? "La casa in affitto" : "Le case in affitto",
        prezzo: "gratuita",
        firmataIl: foglio.firmataIl ? giorno(foglio.firmataIl) : null,
      },
      { headers: NIENTE_CACHE },
    );
  }
  const per = q.get("per") ?? "";
  const foglio = await foglioDellAdesione(accesso.db, chi, params.persona, per, oggiARoma());
  if (foglio.esito === "non-trovata") nonTrovata();
  if (foglio.esito !== "foglio")
    return data(
      {
        esito: "non-si-stampa" as const,
        personaId: params.persona,
        perche:
          foglio.esito === "non-rappresenta"
            ? "Firma per una società solo chi la rappresenta oggi: controlla il rappresentante nella pagina della società."
            : "L'adesione da proprietario la firma chi possiede oggi una casa gestita da ƎE.",
      },
      { headers: NIENTE_CACHE },
    );
  return data(
    {
      esito: "foglio" as const,
      agenzia: foglio.agenzia,
      intestata: foglio.intestata,
      firmaDi: foglio.firmaDi,
      // La società è «la proprietà»; per una persona la forma scelta, altrimenti un testo senza genere (scelta Q).
      ruolo: foglio.forma === "femminile" ? "Proprietaria" : foglio.forma === "maschile" ? "Proprietario" : "Proprietà",
      case: foglio.case,
      etichettaDelleCase: foglio.case.length === 1 ? "La casa di oggi" : "Le case di oggi",
      prezzo: "da definire",
      firmataIl: foglio.firmataIl ? giorno(foglio.firmataIl) : null,
    },
    { headers: NIENTE_CACHE },
  );
}

export default function FoglioDellAdesione() {
  const pagina = useLoaderData<typeof loader>();
  if (pagina.esito === "non-si-stampa")
    return (
      <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-4 px-6 py-10">
        <p className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</p>
        <h1 className="text-titolo wrap-anywhere">L&apos;adesione non si stampa</h1>
        <p className="text-base">{pagina.perche}</p>
        <Link to={`/lavoro/persone/${pagina.personaId}`} className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
          Torna alla persona
        </Link>
      </main>
    );
  const righe = [
    { etichetta: "Aderisce", valore: pagina.intestata },
    { etichetta: "Ruolo", valore: pagina.ruolo },
    { etichetta: pagina.etichettaDelleCase, valore: pagina.case.join("; ") },
    { etichetta: "Prezzo", valore: pagina.prezzo },
    { etichetta: "Periodo", valore: "da definire" },
  ];
  return (
    <main className="mx-auto flex w-full max-w-[210mm] flex-col gap-6 bg-carta px-8 py-8 text-testo print:max-w-none print:p-0">
      <style>{"@page { size: A4; margin: 18mm; }"}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-interno bg-tenue px-4 py-3 print:hidden">
        <p className="text-secondario text-testo-secondario">Si stampa e si fa firmare: Connetto non conserva il foglio.</p>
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
        <p className="text-secondario">Foglio separato dall&apos;incarico di gestione</p>
      </header>

      <h1 className="text-titolo wrap-anywhere">Condizioni dell&apos;adesione</h1>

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
        </dl>
      </section>

      <section aria-labelledby="testo" className="flex flex-col gap-2">
        <h2 id="testo" className="text-sezione">
          Il testo
        </h2>
        <p className="text-base italic">Testo in attesa del parere legale.</p>
      </section>

      <section aria-labelledby="firma" className="flex flex-col gap-4 break-inside-avoid">
        <h2 id="firma" className="text-sezione">
          La firma
        </h2>
        <div data-testid="riga-di-firma" className="flex flex-col gap-3 break-inside-avoid">
          <p className="text-base font-forte wrap-anywhere">{pagina.intestata}</p>
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <p className="min-w-[60%] flex-1 border-b border-testo pb-1 text-secondario">Firma</p>
            <p className="min-w-[25%] border-b border-testo pb-1 text-secondario">Data</p>
          </div>
          {pagina.firmataIl && <p className="text-secondario text-testo-secondario">Adesione registrata in Connetto il {pagina.firmataIl}.</p>}
        </div>
      </section>
    </main>
  );
}
