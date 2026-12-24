import { data, Link, useLoaderData } from "react-router";
import { lavoro, nonTrovata } from "../guardiano/guardiano.server.ts";
import { data as giorno } from "../lavoro/chi-e-dove.ts";
import { datiInParole, percheSpento, type Firmatario } from "../lavoro/incarico.ts";
import { foglioDellIncarico } from "../lavoro/incarico.server.ts";
import type { Route } from "./+types/lavoro-incarico";

// Il foglio dell'incarico da stampare (sessione 3a, scelta dell'agente B; DESIGN.md, «Al banco»): una pagina A4 dal
// browser, aperta in un'altra scheda da «Stampa l'incarico». ƎE in testa, la casa, le parti (per una società ragione
// sociale, partita IVA e chi la rappresenta), i dati, la versione e una riga di firma per ogni firmatario; per chi firma
// con una delega scritta, «Paolo Gentile, per delega a Marta Ferri del …». Al posto del testo «Testo in attesa del parere
// legale». Nessun PDF conservato: il foglio vero è quello firmato. Con un dato mancante il foglio non si stampa.

const NIENTE_CACHE = { "Cache-Control": "no-store" };
export const headers = () => NIENTE_CACHE;

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: caricato.esito === "foglio" ? `Incarico di gestione · ${caricato.casa} · Connetto` : "Incarico di gestione · Connetto" }];
}

const DELEGHE_MASSIME = 10;

function parteInParole(f: Firmatario): string {
  if (f.tipo === "persona") return f.nome;
  const r = f.rappresentante;
  const documento = r ? (r.documento === "visura-camerale" ? "visura camerale" : (r.documentoNota ?? "altro documento")) : "";
  return `${f.ragioneSociale}, P. IVA ${f.partitaIva}, sede ${f.sede}${
    r ? `, rappresentata da ${r.nome}, controllato su ${documento} del ${giorno(r.documentoDel)}` : ", senza un rappresentante oggi"
  }`;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  const q = new URL(request.url).searchParams;
  // Le deleghe spuntate nell'«Al banco» di chi le porta («da»): il foglio le scrive accanto a chi delega.
  const deleghe = q
    .getAll("delega")
    .slice(0, DELEGHE_MASSIME)
    .map((personaId) => ({ personaId, del: q.get(`delega_del_${personaId}`) ?? "" }));
  // Il foglio aggiornato di una casa attiva, con la regola del compenso scritta nella sua scheda (sessione 6a, scelta K).
  const scritto = (nome: string) => (q.get(nome) ?? "").slice(0, 40);
  const regola = q.has("come") ? { come: scritto("come"), valore: scritto("valore"), iva: scritto("iva") } : undefined;
  const foglio = await foglioDellIncarico(accesso.db, chi, params.casa, { da: q.get("da") ?? undefined, deleghe, regola });
  if (foglio.esito === "non-trovata") nonTrovata();
  if (foglio.esito === "dati-mancanti")
    return data({ esito: "dati-mancanti" as const, casaId: params.casa, perche: percheSpento(foglio.mancano) ?? "" }, { headers: NIENTE_CACHE });
  const { stato } = foglio;
  return data(
    {
      esito: "foglio" as const,
      agenzia: foglio.agenzia,
      casa: foglio.indirizzo,
      versione: foglio.versione,
      alPostoDi: foglio.alPostoDi,
      // Il giorno dei dati, a Roma («21/01/2027»).
      datiDel: stato.salvatoIl
        ? new Date(stato.salvatoIl).toLocaleDateString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric" })
        : "",
      parti: stato.firmatari.map((f) => ({ chiave: f.tipo === "persona" ? f.personaId : f.societaId, testo: parteInParole(f) })),
      dati: datiInParole(stato.dati, stato.firmatari, { sulFoglio: true }),
      righe: foglio.righe.map((r) => ({ nome: r.nome, firmata: r.firmata ? giorno(r.firmata) : null })),
    },
    { headers: NIENTE_CACHE },
  );
}

export default function FoglioDellIncarico() {
  const pagina = useLoaderData<typeof loader>();
  if (pagina.esito === "dati-mancanti")
    return (
      <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-4 px-6 py-10">
        <p className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</p>
        <h1 className="text-titolo wrap-anywhere">L&apos;incarico non si stampa ancora</h1>
        <p className="text-base">{pagina.perche}</p>
        <Link to={`/lavoro/case/${pagina.casaId}`} className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
          Apri la scheda della casa
        </Link>
      </main>
    );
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
        <p className="text-secondario">
          Versione {pagina.versione} · dati del {pagina.datiDel}
        </p>
      </header>

      <section className="flex flex-col gap-1">
        <h1 className="text-titolo wrap-anywhere">Incarico di gestione</h1>
        <p className="text-base wrap-anywhere">{pagina.casa}</p>
        {pagina.alPostoDi !== null && (
          <p className="text-base">
            Quando l&apos;hanno firmato tutti, sostituisce la versione {pagina.alPostoDi}. Cambia solo il compenso di ƎE: come si calcola e da
            quando vale.
          </p>
        )}
      </section>

      <section aria-labelledby="parti" className="flex flex-col gap-2">
        <h2 id="parti" className="text-sezione">
          Le parti
        </h2>
        <p className="text-base">La proprietà:</p>
        <ul className="flex list-disc flex-col gap-1 pl-6">
          {pagina.parti.map((p) => (
            <li key={p.chiave} className="text-base wrap-anywhere">
              {p.testo}
            </li>
          ))}
        </ul>
        <p className="text-base">Il gestore: {pagina.agenzia}.</p>
      </section>

      <section aria-labelledby="dati" className="flex flex-col gap-2">
        <h2 id="dati" className="text-sezione">
          I dati
        </h2>
        <dl className="flex flex-col">
          {pagina.dati.map((r) => (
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

      {/* Ogni riga di firma resta intera e il titolo resta con la prima; non tutta la sezione, che con sette firmatari
          lasciava una pagina quasi vuota (fine del pezzo 3). */}
      <section aria-labelledby="firme" className="flex flex-col gap-4">
        <h2 id="firme" className="text-sezione break-after-avoid">
          Le firme
        </h2>
        {pagina.righe.map((r) => (
          <div key={r.nome} data-testid="riga-di-firma" className="flex flex-col gap-3 break-inside-avoid">
            <p className="text-base font-forte wrap-anywhere">{r.nome}</p>
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              <p className="min-w-[60%] flex-1 border-b border-testo pb-1 text-secondario">Firma</p>
              <p className="min-w-[25%] border-b border-testo pb-1 text-secondario">Data</p>
            </div>
            {r.firmata && <p className="text-secondario text-testo-secondario">Firma registrata in Connetto il {r.firmata}.</p>}
          </div>
        ))}
      </section>
    </main>
  );
}
