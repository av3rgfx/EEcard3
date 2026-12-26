import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  data,
  Form,
  isRouteErrorResponse,
  Link,
  redirect,
  type ShouldRevalidateFunctionArgs,
  useActionData,
  useFetcher,
  useLoaderData,
  useNavigate,
  useNavigation,
} from "react-router";
import { ConfermaDelConto, ContoPerIBonifici, FoglioDelConto, type EsitoDelContoInPagina, type RispostaDelConto } from "../lavoro/conto-per-i-bonifici.tsx";
import { chiDeveRiavereIlFoglio, scriviIlConto } from "../lavoro/conto.server.ts";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { giornoEMese } from "../accesso/testi.server.ts";
import {
  AnnullaNelFoglio,
  CampiDaCorreggere,
  campoDiTesto,
  Conferma,
  filaDelFoglio,
  Foglio,
  principaleNelFoglio,
  Riquadro,
  secondarioNelFoglio,
} from "../componenti.tsx";
import { lavoro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { giornoConIlPrimo } from "../guardiano/parole.ts";
import type { Omonimo } from "../lavoro/case.server.ts";
import { Icona } from "../icone.tsx";
import { cerca, LUNGHEZZA_DEL_NOME, segnaAperta } from "../lavoro/persone.server.ts";
import {
  cambiaRappresentante,
  LUNGHEZZA_DELLA_NOTA,
  nonLaRappresentaPiu,
  personaNuovaScelta,
  personaScelta,
  type ErroriDelRappresentante,
  type ModuloDelRappresentante,
  type FirmaPerLaSocieta,
  type Precedente,
  type Scelto,
} from "../lavoro/rappresentante.server.ts";
import { conteggioDeiGruppi, daCercare, type PersonaInElenco } from "../lavoro/ricerca.ts";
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
// il riquadro «Rappresentante» con «Cambia rappresentante» e «Non la rappresenta più» (sessione 2-bis c, proposta 2), le
// sue case, ciascuna con la sua scheda, e «Modifiche» con chi e quando. Passa dal guardiano come la pagina della persona:
// la vede solo l'operatore della sua agenzia (il rappresentante vede i dati della società nelle pagine dei clienti).
// Aprirla la mette fra gli «Aperti di recente». Le regole sono in src/lavoro/societa.server.ts e
// src/lavoro/rappresentante.server.ts: qui solo la forma.

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  // Senza i dati (la pagina «non trovata») il titolo resta generico.
  const nome = caricato?.ragioneSociale;
  return [{ title: nome ? `${nome} · Connetto` : "Società · Connetto" }];
}

const NIENTE_CACHE = { "Cache-Control": "no-store" };
// Senza questa funzione React Router non manda le intestazioni del loader e dell'azione (revisione della 2b).
export const headers = () => NIENTE_CACHE;
const CAMPI: readonly CampoDellaSocieta[] = ["ragioneSociale", "partitaIva", "via", "civico", "comune"];

// Le parole di una riga di «Modifiche» (testi dell'agente, DESIGN.md, «Testi e forme dell'agente nelle sessioni 2-bis a
// e 2-bis c»).
function cosaDice(m: ModificaDellaSocieta) {
  const quando = giornoEMese(m.il);
  const r = m.rappresentante;
  switch (m.tipo) {
    case "societa-creata":
      return `Società creata da ${m.da} il ${quando}.`;
    case "ragione-sociale-cambiata":
      return `Ragione sociale: prima ${m.prima ?? ""}, cambiata da ${m.da} il ${quando}.`;
    case "partita-iva-cambiata":
      return `Partita IVA: prima ${m.prima ?? ""}, cambiata da ${m.da} il ${quando}.`;
    case "rappresentante-dal":
      return `Rappresentante: ${r?.nome ?? ""} dal ${r ? giornoConIlPrimo(r.dal) : ""}, scritto da ${m.da} il ${quando}.`;
    case "rappresentante-fino-al":
      return `${r?.nome ?? ""}, dal ${r ? giornoConIlPrimo(r.dal) : ""} al ${r?.al ? giornoConIlPrimo(r.al) : ""}: non la rappresenta più. Scritto da ${m.da} il ${quando}.`;
    case "adesione-firmata":
      return `Adesione firmata da ${m.firmataDa ?? ""} per la società, segnata da ${m.da} il ${quando}.`;
    case "conto-scritto":
      return `Conto per i bonifici scritto da ${m.da} il ${quando}.`;
    case "conto-cambiato":
      return `Conto per i bonifici cambiato da ${m.da} il ${quando}.`;
    default:
      return `Sede: prima ${m.prima ?? ""}, cambiata da ${m.da} il ${quando}.`;
  }
}

const FOGLI = ["modifica", "rappresentante", "fine-rappresentanza", "conto"] as const;
type NomeDelFoglio = (typeof FOGLI)[number];
const CONFERME: Record<string, string> = {
  modificata: "Modifiche salvate.",
  rappresentante: "Rappresentante salvato.",
  fine: "Salvato: la società non ha più un rappresentante.",
};

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso, operatore } = await lavoro(request);
  const pagina = await paginaDellaSocieta(accesso.db, chi, params.societa, oggiARoma());
  if (!pagina) nonTrovata();
  await segnaAperta(accesso.db, chi, pagina.id, "societa");
  const q = new URL(request.url).searchParams;
  // Il conto si scrive solo se la società riceve i soldi di una casa e ha un rappresentante oggi; dopo, a chi ridare «Dove si paga».
  const fatto = q.get("fatto");
  const adesso = pagina.conto?.adesso;
  const esitoDelConto: EsitoDelContoInPagina | null =
    adesso && (fatto === "conto-scritto" || fatto === "conto-cambiato" || fatto === "conto-uguale")
      ? { fatto: fatto === "conto-scritto" ? "scritto" : fatto === "conto-cambiato" ? "cambiato" : "uguale", case: fatto === "conto-uguale" ? [] : await chiDeveRiavereIlFoglio(accesso.db, adesso.id) }
      : null;
  return data(
    {
      operatore,
      id: pagina.id,
      ragioneSociale: pagina.ragioneSociale,
      partitaIva: pagina.partitaIva,
      via: pagina.via,
      civico: pagina.civico,
      comune: pagina.comune,
      sede: sedeDi(pagina),
      rappresentante: pagina.rappresentante
        ? {
            personaId: pagina.rappresentante.personaId,
            nome: pagina.rappresentante.nome,
            riga: `dal ${giornoConIlPrimo(pagina.rappresentante.dal)} · controllata su ${pagina.rappresentante.documento}`,
            dal: pagina.rappresentante.dal,
          }
        : null,
      // L'adesione è della società e resta valida quando cambia il rappresentante (scelta F, sessione 3b).
      adesione: pagina.adesione
        ? `Adesione: attiva dal ${giornoConIlPrimo(pagina.adesione.giorno)} · firmata da ${pagina.adesione.firmataDa}`
        : "Adesione: non ancora firmata",
      case: pagina.case,
      modifiche: pagina.modifiche.map(cosaDice),
      conto: pagina.conto,
      esitoDelConto,
      contoCambiatoIntanto: q.has("cambiato"),
      foglio: FOGLI.find((f) => f === q.get("foglio") && (f !== "conto" || (pagina.conto && pagina.rappresentante))) ?? null,
      // La persona nuova del foglio del rappresentante: l'identificativo nasce con il foglio, così il secondo invio non
      // la raddoppia.
      nuovoId: q.get("foglio") === "rappresentante" ? crypto.randomUUID() : null,
      oggi: oggiARoma(),
      limiteDelNome: LUNGHEZZA_DEL_NOME,
      limiteDellaNota: LUNGHEZZA_DELLA_NOTA,
      conferma: CONFERME[q.get("fatto") ?? ""] ?? null,
    },
    { headers: NIENTE_CACHE },
  );
}

// Il modulo del rappresentante come è stato scritto, per riaprirlo uguale dopo un errore.
type ModuloScritto = { dal: string; documento: string; nota: string; documentoDel: string };
type Risposta =
  | { tipo: "modifica"; errori: ErroriDellaSocieta; gia: SocietaGiaInConnetto | null; campi: Record<CampoDellaSocieta, string> }
  | { tipo: "conto"; conto: RispostaDelConto }
  | { tipo: "ricerca"; scritto: string; persone: PersonaInElenco[]; altre: boolean }
  | { tipo: "nome"; errori: Pick<ErroriDelRappresentante, "nome" | "cognome">; nuova: { id: string; nome: string; cognome: string } }
  | { tipo: "omonimi"; uguali: Omonimo[]; altre: boolean; nuova: { id: string; nome: string; cognome: string } }
  | { tipo: "scelta"; scelto: Scelto }
  | { tipo: "rappresentante"; scelto: Scelto; errori: ErroriDelRappresentante; precedente: Precedente | null; firma: FirmaPerLaSocieta | null; modulo: ModuloScritto }
  | { tipo: "fine-rappresentanza"; errori: ErroriDelRappresentante; precedente: Precedente | null; firma: FirmaPerLaSocieta | null; dal: string };

const CAMPI_MASSIMI = 40;

export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request);
  const modulo = await request.formData();
  if ([...modulo.keys()].length > CAMPI_MASSIMI) throw new Response(null, { status: 413 });
  const campo = (nome: string) => {
    const valore = modulo.get(nome);
    return typeof valore === "string" ? valore.slice(0, 200) : "";
  };
  const qui = `/lavoro/societa/${encodeURIComponent(params.societa)}`;
  const risposta = (r: Risposta, status = 200) => data<Risposta>(r, { status, headers: NIENTE_CACHE });
  const nuovaScritta = () => ({ id: campo("id"), nome: campo("nome"), cognome: campo("cognome") });

  switch (campo("intento")) {
    case "modifica": {
      const campi = Object.fromEntries(CAMPI.map((c) => [c, campo(c)])) as Record<CampoDellaSocieta, string>;
      const esito = await modificaLaSocieta(accesso.db, chi, params.societa, campi);
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "errori") return risposta({ tipo: "modifica", errori: esito.errori, gia: null, campi }, 400);
      if (esito.esito === "gia-in-connetto") return risposta({ tipo: "modifica", errori: {}, gia: esito.societa, campi }, 409);
      return redirect(`${qui}?fatto=modificata`);
    }
    // Il conto della società, con davanti chi la rappresenta oggi (sessione 7d).
    case "conto": {
      const campi = { intestatario: campo("intestatario"), iban: campo("iban"), verificatoCon: campo("verificatoCon"), documento: campo("documento") === "si", davanti: campo("davanti"), prima: campo("prima") };
      const esito = await scriviIlConto(accesso.db, chi, { societaId: params.societa }, campi);
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "cambiato-intanto") return redirect(`${qui}?foglio=conto&cambiato=1`);
      if (esito.esito === "errori") return risposta({ tipo: "conto", conto: { esito: "errori", errori: esito.errori, campi } }, 400);
      if (esito.esito === "non-indicata" || esito.esito === "senza-rappresentante") return risposta({ tipo: "conto", conto: { esito: esito.esito, errori: {}, campi } }, 409);
      return redirect(`${qui}?fatto=conto-${esito.esito}`);
    }
    // La stessa ricerca di «Aggiungi un proprietario», solo fra le persone: il rappresentante è una persona dell'agenzia.
    case "cerca": {
      const scritto = campo("q").slice(0, 100);
      const trovati = await cerca(accesso.db, chi, scritto);
      return risposta({ tipo: "ricerca", scritto, persone: trovati.persone, altre: trovati.altrePersone });
    }
    case "scegli": {
      const scelto = await personaScelta(accesso.db, chi, campo("persona"));
      if (!scelto) nonTrovata();
      return risposta({ tipo: "scelta", scelto });
    }
    case "nuova": {
      const nuova = nuovaScritta();
      const esito = await personaNuovaScelta(accesso.db, chi, { ...nuova, altra: campo("altra") === "1" });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "errori") return risposta({ tipo: "nome", errori: esito.errori, nuova }, 400);
      if (esito.esito === "stessa-persona") return risposta({ tipo: "omonimi", uguali: esito.uguali, altre: esito.altre, nuova });
      return risposta({ tipo: "scelta", scelto: esito.scelto });
    }
    case "rappresentante": {
      const scritto: ModuloScritto = { dal: campo("dal"), documento: campo("documento"), nota: campo("nota"), documentoDel: campo("documentoDel") };
      const personaId = campo("persona");
      const nuova = { ...nuovaScritta(), altra: campo("altra") === "1" };
      let scelta: ModuloDelRappresentante["chi"] = null;
      if (personaId) scelta = { personaId };
      else if (nuova.id) scelta = { nuova };
      const esito = await cambiaRappresentante(accesso.db, chi, params.societa, { chi: scelta, ...scritto });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "salvato") return redirect(`${qui}?fatto=rappresentante`);
      if (esito.esito === "stessa-persona") return risposta({ tipo: "omonimi", uguali: esito.uguali, altre: esito.altre, nuova });
      let scelto: Scelto | null = null;
      if (personaId) scelto = await personaScelta(accesso.db, chi, personaId);
      else if (nuova.id) scelto = { tipo: "nuova", ...nuova };
      // Senza nessuno scelto (un modulo inviato a mano) si torna al primo passo.
      if (!scelto) return redirect(`${qui}?foglio=rappresentante`);
      return risposta({ tipo: "rappresentante", scelto, errori: esito.errori, precedente: esito.precedente ?? null, firma: esito.firma ?? null, modulo: scritto }, 400);
    }
    case "fine-rappresentanza": {
      const dal = campo("dal");
      const esito = await nonLaRappresentaPiu(accesso.db, chi, params.societa, { dal });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "nessuno") return redirect(qui);
      if (esito.esito === "salvato") return redirect(`${qui}?fatto=fine`);
      return risposta({ tipo: "fine-rappresentanza", errori: esito.errori, precedente: esito.precedente ?? null, firma: esito.firma ?? null, dal }, 400);
    }
    default:
      throw new Response(null, { status: 400 });
  }
}

// «Svuota» degli aperti di recente non cambia questa pagina: ricaricarla la segnerebbe di nuovo fra i recenti.
// La ricerca e i passi del foglio del rappresentante non cambiano la pagina: ricaricarla cambierebbe l'identificativo
// della persona nuova.
export function shouldRevalidate({ formAction, formData, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  if (formAction === "/lavoro/cerca") return false;
  const intento = formData?.get("intento");
  if (intento === "cerca" || intento === "scegli" || intento === "nuova") return false;
  return defaultShouldRevalidate;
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

  const daRiprendere = useRef(false);
  const chiudi = () => {
    daRiprendere.current = true;
    void navigate(qui, { replace: true, preventScrollReset: true });
  };
  // Il foglio si chiude con «Annulla» o con Esc; il fuoco torna sul pulsante che l'ha aperto.
  const ultimoFoglio = useRef<NomeDelFoglio | null>(pagina.foglio);
  useEffect(() => {
    if (pagina.foglio) {
      ultimoFoglio.current = pagina.foglio;
      return;
    }
    if (!daRiprendere.current) return;
    document.querySelector<HTMLElement>(`[data-apre="${ultimoFoglio.current ?? "modifica"}"]`)?.focus();
    daRiprendere.current = false;
  }, [pagina.foglio]);

  return (
    <Telaio operatore={pagina.operatore} scheda="persone">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-occhiello uppercase tracking-wide text-testo-secondario">Società</p>
          <h1 className="text-titolo wrap-anywhere">{pagina.ragioneSociale}</h1>
          <p className="text-base text-testo-secondario wrap-anywhere">
            P. IVA {pagina.partitaIva} · sede in {pagina.sede}
          </p>
          <p className="text-base text-testo-secondario wrap-anywhere">{pagina.adesione}</p>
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
      {pagina.esitoDelConto && <ConfermaDelConto esito={pagina.esitoDelConto} />}

      <section aria-labelledby="rappresentante" className="flex flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta">
        <h2 id="rappresentante" className="text-sezione">
          Rappresentante
        </h2>
        {pagina.rappresentante ? (
          <p className="text-base wrap-anywhere">
            <Link to={`/lavoro/persone/${pagina.rappresentante.personaId}`} className="font-forte text-rame underline underline-offset-4">
              {pagina.rappresentante.nome}
            </Link>{" "}
            <span className="text-testo-secondario">· {pagina.rappresentante.riga}</span>
          </p>
        ) : (
          <p className="text-base text-testo-secondario">Nessun rappresentante: per la società non vede niente nessuno.</p>
        )}
        <div className="flex flex-wrap gap-3">
          <Link
            to={`${qui}?foglio=rappresentante`}
            preventScrollReset
            data-apre="rappresentante"
            className="flex min-h-11 items-center rounded-interno bg-pulsante-secondario px-5 text-base font-forte text-testo"
          >
            {pagina.rappresentante ? "Cambia rappresentante" : "Aggiungi il rappresentante"}
          </Link>
          {pagina.rappresentante && (
            <Link
              to={`${qui}?foglio=fine-rappresentanza`}
              preventScrollReset
              data-apre="fine-rappresentanza"
              className="flex min-h-11 items-center rounded-interno px-1 text-base font-forte text-rame underline underline-offset-4"
            >
              Non la rappresenta più
            </Link>
          )}
        </div>
      </section>

      {pagina.conto && (
        <ContoPerIBonifici
          qui={qui}
          conto={pagina.conto}
          manca={pagina.rappresentante ? null : "Per scriverlo serve chi rappresenta la società oggi: aggiungi prima il rappresentante."}
        />
      )}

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
                      <span className="text-base font-forte wrap-anywhere text-rame underline underline-offset-4">{c.indirizzo}</span>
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

      {pagina.foglio === "modifica" && (
        <FoglioModifica pagina={pagina} risposta={risposta?.tipo === "modifica" ? risposta : null} chiudi={chiudi} occupato={occupato} />
      )}
      {pagina.foglio === "rappresentante" && (
        <FoglioRappresentante qui={qui} pagina={pagina} risposta={risposta ?? null} chiudi={chiudi} occupato={occupato} />
      )}
      {pagina.foglio === "conto" && pagina.conto && pagina.rappresentante && (
        <FoglioDelConto
          key={pagina.conto.adesso?.id ?? "nuovo"}
          chi={pagina.rappresentante.nome}
          di={pagina.ragioneSociale}
          davanti={pagina.rappresentante.personaId}
          adesso={pagina.conto.adesso}
          cambiatoIntanto={pagina.contoCambiatoIntanto}
          risposta={risposta?.tipo === "conto" ? risposta.conto : null}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
      {pagina.foglio === "fine-rappresentanza" && pagina.rappresentante && (
        <FoglioFine
          qui={qui}
          pagina={pagina}
          risposta={risposta?.tipo === "fine-rappresentanza" ? risposta : null}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
    </Telaio>
  );
}

function FoglioModifica({
  pagina,
  risposta,
  chiudi,
  occupato,
}: {
  pagina: Pagina;
  risposta: Extract<Risposta, { tipo: "modifica" }> | null;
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

type Pagina = ReturnType<typeof useLoaderData<typeof loader>>;

// --- «Cambia rappresentante» (proposta 2, scelte C, D ed E): in due passi nello stesso foglio. Prima chi: la stessa
// ricerca di «Aggiungi un proprietario», solo fra le persone, o una persona nuova con nome e cognome (con «È la stessa
// persona?»); poi da che giorno, il documento controllato e la sua data. Il precedente si chiude il giorno prima, nello
// stesso salvataggio. Testi dell'agente (DESIGN.md, «Testi e forme dell'agente nella sessione 2-bis c»).
const PAROLE_DEL_RAPPRESENTANTE = {
  dal: {
    manca: "Scrivi da che giorno la rappresenta: è la data scritta sul documento.",
    "non-valida": "Scrivi la data come 15/01/2027, oppure sceglila dal calendario.",
    "dopo-oggi": "La data non può essere dopo oggi: il cambio si scrive quando c'è già.",
    "non-dopo-il-precedente": "",
    "prima-di-una-firma": "",
  },
  documento: { manca: "Scegli su quale documento l'hai controllato: senza, il rappresentante non si salva." },
  nota: { manca: "Scrivi quale documento hai controllato." },
  documentoDel: {
    manca: "Scrivi la data del documento.",
    "non-valida": "Scrivi la data come 18/01/2027, oppure sceglila dal calendario.",
    "dopo-oggi": "La data del documento non può essere dopo oggi.",
  },
} as const;
// Chi esce ha firmato l'incarico (sessione 3a) o l'adesione (sessione 3b) per la società dopo il giorno scritto: il
// cambio vale dal giorno dopo.
const dopoLaFirma = (f: FirmaPerLaSocieta | null) =>
  f
    ? `${f.nome} ha firmato ${f.cosa === "adesione" ? "l'adesione" : "l'incarico"} per la società il ${giornoConIlPrimo(f.giorno)}: scrivi un giorno dopo questo.`
    : "Scrivi un giorno dopo l'ultima firma per la società.";
const dopoIlPrecedente = (p: Precedente | null) =>
  p ? `${p.nome} la rappresenta dal ${giornoConIlPrimo(p.dal)}: scrivi un giorno dopo questo.` : "Scrivi un giorno dopo l'ultimo rappresentante.";

function FoglioRappresentante({
  qui,
  pagina,
  risposta,
  chiudi,
  occupato,
}: {
  qui: string;
  pagina: Pagina;
  risposta: Risposta | null;
  chiudi: () => void;
  occupato: boolean;
}) {
  const azione = `${qui}?foglio=rappresentante`;
  const passo = useFetcher<Risposta>();
  // Ogni passo, anche «Salva», passa dallo stesso fetcher: la sua ultima risposta è sempre quella da mostrare (con il
  // salvataggio riuscito, il rinvio porta alla pagina con la conferma). Senza JavaScript la risposta arriva con la
  // pagina. «Scegli un'altra persona» torna al primo passo lasciando da parte la risposta che c'era.
  const [lasciata, setLasciata] = useState<Risposta | null>(null);
  const arrivata = passo.data ?? risposta;
  const ultimo = arrivata === lasciata ? null : arrivata;
  const scelto = ultimo?.tipo === "scelta" || ultimo?.tipo === "rappresentante" ? ultimo.scelto : null;
  const titolo = pagina.rappresentante ? "Cambia rappresentante" : "Aggiungi il rappresentante";
  return (
    <Foglio id="foglio-rappresentante" titolo={`${titolo} di ${pagina.ragioneSociale}`} chiudi={chiudi}>
      {scelto ? (
        <PassoDelDocumento
          qui={qui}
          pagina={pagina}
          scelto={scelto}
          risposta={ultimo?.tipo === "rappresentante" ? ultimo : null}
          indietro={() => {
            setLasciata(arrivata);
          }}
          passo={passo}
          occupato={occupato || passo.state !== "idle"}
        />
      ) : (
        <PassoDiChi azione={azione} pagina={pagina} ultimo={ultimo} passo={passo} occupato={occupato || passo.state !== "idle"} />
      )}
    </Foglio>
  );
}

function PassoDiChi({
  azione,
  pagina,
  ultimo,
  passo,
  occupato,
}: {
  azione: string;
  pagina: Pagina;
  ultimo: Risposta | null;
  passo: ReturnType<typeof useFetcher<Risposta>>;
  occupato: boolean;
}) {
  const ricerca = useFetcher<Risposta>();
  const [scritto, setScritto] = useState(ultimo?.tipo === "ricerca" ? ultimo.scritto : "");
  const { submit } = ricerca;
  const testo = scritto.trim();
  useEffect(() => {
    if (!daCercare(testo)) return;
    const attesa = setTimeout(() => void submit({ intento: "cerca", q: testo }, { method: "post", action: azione }), 150);
    return () => {
      clearTimeout(attesa);
    };
  }, [testo, submit, azione]);
  // L'ultima ricerca: quella appena tornata, o quella arrivata con la pagina (senza JavaScript).
  const fatta = [ricerca.data, ultimo].find((r) => r?.tipo === "ricerca") ?? null;
  const trovati = fatta?.tipo === "ricerca" && daCercare(testo) ? fatta : null;
  const trovata = trovati?.persone.length === 1 && !trovati.altre ? "trovata" : "trovate";
  const quante = trovati
    ? `${conteggioDeiGruppi([{ n: trovati.persone.length, altre: trovati.altre, una: "persona", tante: "persone" }])} ${trovata}`
    : "";
  const omonimi = ultimo?.tipo === "omonimi" ? ultimo : null;
  const nome = ultimo?.tipo === "nome" ? ultimo : null;
  const nuova = omonimi?.nuova ?? nome?.nuova ?? { id: pagina.nuovoId ?? "", nome: "", cognome: "" };
  const domanda = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (omonimi) domanda.current?.focus();
  }, [omonimi]);
  // Tornati qui con «Scegli un'altra persona», il fuoco va nella ricerca: il collegamento premuto non c'è più (controlli
  // di fine pezzo 2-bis). All'apertura del foglio è già lì.
  const cerca = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Solo all'arrivo nel passo: «omonimi» qui è quello di allora.
    if (!omonimi) cerca.current?.focus();
  }, []);
  const PassoForm = passo.Form;

  if (omonimi) {
    const [unico] = omonimi.uguali;
    const quanti = String(omonimi.uguali.length);
    let chiede: ReactNode = `In Connetto ci sono già ${quanti} persone con questo nome. È una di loro?`;
    if (omonimi.uguali.length === 1 && unico) {
      chiede = (
        <>
          In Connetto c&apos;è già{" "}
          <span className="font-forte">
            {unico.nome} {unico.cognome}
          </span>{" "}
          · {unico.riga}. È la stessa persona?
        </>
      );
    } else if (omonimi.altre) {
      chiede = `In Connetto ci sono già più di ${quanti} persone con questo nome. Qui le prime ${quanti}: è una di loro?`;
    }
    return (
      <div className="flex flex-col gap-4">
        <p ref={domanda} tabIndex={-1} role="alert" className="text-base outline-offset-2">
          {chiede}
        </p>
        <ul className="flex flex-col gap-3">
          {omonimi.uguali.map((u) => (
            <li key={u.id}>
              <PassoForm method="post" action={azione} className="flex flex-col gap-2">
                <input type="hidden" name="intento" value="scegli" />
                <input type="hidden" name="persona" value={u.id} />
                {omonimi.uguali.length > 1 && (
                  <p id={`uguale-${u.id}`} className="text-base">
                    <span className="font-forte">
                      {u.nome} {u.cognome}
                    </span>{" "}
                    <span className="text-testo-secondario">· {u.riga}</span>
                  </p>
                )}
                <button
                  type="submit"
                  disabled={occupato}
                  aria-describedby={omonimi.uguali.length > 1 ? `uguale-${u.id}` : undefined}
                  className={principaleNelFoglio}
                >
                  {omonimi.uguali.length > 1 ? `Sì, usa ${u.nome} ${u.cognome}` : "Sì, usa questa"}
                </button>
              </PassoForm>
            </li>
          ))}
        </ul>
        <PassoForm method="post" action={azione} className={filaDelFoglio}>
          <input type="hidden" name="intento" value="nuova" />
          <input type="hidden" name="id" value={omonimi.nuova.id} />
          <input type="hidden" name="nome" value={omonimi.nuova.nome} />
          <input type="hidden" name="cognome" value={omonimi.nuova.cognome} />
          <input type="hidden" name="altra" value="1" />
          <button type="submit" disabled={occupato} className={secondarioNelFoglio}>
            No, è un&apos;altra persona
          </button>
        </PassoForm>
        <div className={filaDelFoglio}>
          <AnnullaNelFoglio />
        </div>
      </div>
    );
  }

  return (
    <>
      {pagina.rappresentante && (
        <p className="text-base">
          Oggi la rappresenta <span className="font-forte">{pagina.rappresentante.nome}</span>: con il nuovo, si chiude il giorno prima.
        </p>
      )}
      <Form
        method="post"
        action={azione}
        role="search"
        className="flex flex-col gap-2"
        onSubmit={(evento) => {
          evento.preventDefault();
          if (daCercare(testo)) void submit({ intento: "cerca", q: testo }, { method: "post", action: azione });
        }}
      >
        <input type="hidden" name="intento" value="cerca" />
        <label htmlFor="cerca-rappresentante" className="text-base font-forte">
          Chi la rappresenta: cerca fra le persone dell&apos;agenzia
        </label>
        <div className="flex gap-2">
          <input
            ref={cerca}
            id="cerca-rappresentante"
            name="q"
            type="search"
            autoComplete="off"
            spellCheck={false}
            maxLength={100}
            placeholder="Nome, cognome o indirizzo"
            defaultValue={ultimo?.tipo === "ricerca" ? ultimo.scritto : ""}
            onChange={(evento) => {
              setScritto(evento.target.value);
            }}
            className={campoDiTesto}
          />
          <button type="submit" className="min-h-12 shrink-0 rounded-interno bg-pulsante-secondario px-4 text-base font-forte">
            Cerca
          </button>
        </div>
      </Form>
      <div role="status" className="sr-only">
        {trovati && (trovati.persone.length === 0 ? `Nessuna persona per «${trovati.scritto}».` : quante)}
      </div>
      {trovati && trovati.persone.length === 0 && <p className="text-base text-testo-secondario">Nessuna persona per «{trovati.scritto}».</p>}
      {trovati && trovati.persone.length > 0 && (
        <ul aria-label="Persone trovate" className="flex flex-col">
          {trovati.persone.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-linea-leggera py-2 last:border-b-0">
              <span className="min-w-0 flex-1 text-base wrap-anywhere">
                <span className="font-forte">
                  {p.nome} {p.cognome}
                </span>{" "}
                <span id={`riga-${p.id}`} className="text-secondario text-testo-secondario">
                  · {p.riga}
                </span>
              </span>
              <PassoForm method="post" action={azione}>
                <input type="hidden" name="intento" value="scegli" />
                <input type="hidden" name="persona" value={p.id} />
                <button
                  type="submit"
                  disabled={occupato}
                  aria-label={`Scegli ${p.nome} ${p.cognome}`}
                  aria-describedby={`riga-${p.id}`}
                  className="min-h-11 rounded-interno bg-pulsante-secondario px-4 text-base font-forte"
                >
                  Scegli
                </button>
              </PassoForm>
            </li>
          ))}
        </ul>
      )}
      {trovati?.altre && (
        <p className="text-secondario text-testo-secondario">Ce ne sono altre: scrivi anche il nome o l&apos;indirizzo per trovare meno persone.</p>
      )}

      <details open={nome !== null} className="group flex flex-col gap-3 border-t border-linea pt-4">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-forte text-rame">
          <Icona nome="avanti" className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
          Non c&apos;è? Aggiungi una persona nuova
        </summary>
        <PassoForm method="post" action={azione} className="mt-3 flex flex-col gap-4">
          <input type="hidden" name="intento" value="nuova" />
          <input type="hidden" name="id" value={nuova.id} />
          {(["nome", "cognome"] as const).map((n) => (
            <div key={n} className="flex flex-col gap-2">
              <label htmlFor={`rappresentante-${n}`} className="text-base font-forte">
                {n === "nome" ? "Nome" : "Cognome"}
              </label>
              <input
                id={`rappresentante-${n}`}
                name={n}
                defaultValue={nuova[n]}
                autoComplete="off"
                maxLength={pagina.limiteDelNome}
                aria-invalid={nome?.errori[n] ? true : undefined}
                aria-describedby={nome?.errori[n] ? `rappresentante-${n}-errore` : undefined}
                className={campoDiTesto}
              />
              {nome?.errori[n] && (
                <p id={`rappresentante-${n}-errore`} className="text-secondario font-forte text-ambra">
                  {n === "nome" ? "Scrivi il nome." : "Scrivi il cognome."}
                </p>
              )}
            </div>
          ))}
          <p className="text-secondario text-testo-secondario">Email e cellulare si scrivono al banco, con l&apos;account.</p>
          <div className={filaDelFoglio}>
            <button type="submit" disabled={occupato} className={principaleNelFoglio}>
              Avanti
            </button>
            <AnnullaNelFoglio />
          </div>
        </PassoForm>
      </details>
    </>
  );
}

function PassoDelDocumento({
  qui,
  pagina,
  scelto,
  risposta,
  indietro,
  passo,
  occupato,
}: {
  qui: string;
  pagina: Pagina;
  scelto: Scelto;
  risposta: Extract<Risposta, { tipo: "rappresentante" }> | null;
  indietro: () => void;
  passo: ReturnType<typeof useFetcher<Risposta>>;
  occupato: boolean;
}) {
  const PassoForm = passo.Form;
  const prima = risposta?.modulo ?? { dal: "", documento: "", nota: "", documentoDel: "" };
  const errori = risposta?.errori ?? {};
  const [documento, setDocumento] = useState(prima.documento);
  // Arrivati qui dalla scelta, il fuoco va sulla prima data: il pulsante premuto non c'è più (prova con i clienti
  // simulati della 2-bis d). Con gli errori lo porta in cima «C'è un campo da correggere».
  const primaData = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Solo all'arrivo nel passo: «risposta» qui è quella di allora.
    if (!risposta?.errori) primaData.current?.focus();
  }, []);
  const nome = scelto.tipo === "persona" ? scelto.nome : `${scelto.nome} ${scelto.cognome}`;
  const erroreDi = (campo: "dal" | "documento" | "nota" | "documentoDel") => {
    if (campo === "dal" && errori.dal === "non-dopo-il-precedente") return dopoIlPrecedente(risposta?.precedente ?? null);
    if (campo === "dal" && errori.dal === "prima-di-una-firma") return dopoLaFirma(risposta?.firma ?? null);
    const codice = errori[campo];
    return codice ? (PAROLE_DEL_RAPPRESENTANTE[campo] as Record<string, string>)[codice] : null;
  };
  const data = (campo: "dal" | "documentoDel", etichetta: string, aiuto: string) => {
    const errore = erroreDi(campo);
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={`rappresentante-${campo}`} className="text-base font-forte">
          {etichetta}
        </label>
        <input
          ref={campo === "dal" ? primaData : undefined}
          id={`rappresentante-${campo}`}
          name={campo}
          type="date"
          max={pagina.oggi}
          defaultValue={prima[campo]}
          autoComplete="off"
          aria-invalid={errore ? true : undefined}
          aria-describedby={[`rappresentante-${campo}-aiuto`, errore ? `rappresentante-${campo}-errore` : ""].filter(Boolean).join(" ")}
          className={campoDiTesto}
        />
        <p id={`rappresentante-${campo}-aiuto`} className="text-secondario text-testo-secondario">
          {aiuto}
        </p>
        {errore && (
          <p id={`rappresentante-${campo}-errore`} className="text-secondario font-forte text-ambra">
            {errore}
          </p>
        )}
      </div>
    );
  };
  const erroreDelDocumento = erroreDi("documento");
  const erroreDellaNota = erroreDi("nota");
  return (
    <PassoForm method="post" action={`${qui}?foglio=rappresentante`} className="flex flex-col gap-4">
      <input type="hidden" name="intento" value="rappresentante" />
      {scelto.tipo === "persona" ? (
        <input type="hidden" name="persona" value={scelto.personaId} />
      ) : (
        <>
          <input type="hidden" name="id" value={scelto.id} />
          <input type="hidden" name="nome" value={scelto.nome} />
          <input type="hidden" name="cognome" value={scelto.cognome} />
          <input type="hidden" name="altra" value={scelto.altra ? "1" : "0"} />
        </>
      )}
      <CampiDaCorreggere quanti={Object.keys(errori).length} risposta={risposta} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="min-w-0 flex-1 text-base wrap-anywhere">
          <span className="font-forte">{nome}</span>{" "}
          <span className="text-testo-secondario">· {scelto.tipo === "persona" ? scelto.riga : "persona nuova"}</span>
        </p>
        {/* Senza JavaScript il collegamento riapre il foglio dal primo passo. */}
        <Link
          to={`${qui}?foglio=rappresentante`}
          preventScrollReset
          onClick={(evento) => {
            evento.preventDefault();
            indietro();
          }}
          className="flex min-h-11 items-center rounded-interno px-1 text-base font-forte text-rame underline underline-offset-4"
        >
          Scegli un&apos;altra persona
        </Link>
      </div>
      {data("dal", "Da che giorno la rappresenta", pagina.rappresentante ? `È la data scritta sul documento. ${pagina.rappresentante.nome} la rappresenta fino al giorno prima.` : "È la data scritta sul documento.")}
      <fieldset
        className="flex flex-col gap-2"
        aria-invalid={erroreDelDocumento ? true : undefined}
        aria-describedby={erroreDelDocumento ? "rappresentante-documento-errore" : undefined}
      >
        <legend className="mb-1 text-base font-forte">Su quale documento l&apos;hai controllato</legend>
        {(
          [
            ["visura-camerale", "Visura camerale"],
            ["altro", "Altro documento"],
          ] as const
        ).map(([valore, etichetta]) => (
          <label key={valore} className="flex min-h-11 items-center gap-3 text-base">
            <input
              type="radio"
              name="documento"
              value={valore}
              defaultChecked={prima.documento === valore}
              onChange={() => {
                setDocumento(valore);
              }}
              className="size-5 accent-rame"
            />
            {etichetta}
          </label>
        ))}
        {erroreDelDocumento && (
          <p id="rappresentante-documento-errore" className="text-secondario font-forte text-ambra">
            {erroreDelDocumento}
          </p>
        )}
      </fieldset>
      {documento === "altro" && (
        <div className="flex flex-col gap-2">
          <label htmlFor="rappresentante-nota" className="text-base font-forte">
            Quale documento
          </label>
          <input
            id="rappresentante-nota"
            name="nota"
            defaultValue={prima.nota}
            autoComplete="off"
            maxLength={pagina.limiteDellaNota}
            placeholder="Per esempio: verbale dell'assemblea dei soci"
            aria-invalid={erroreDellaNota ? true : undefined}
            aria-describedby={erroreDellaNota ? "rappresentante-nota-errore" : undefined}
            className={campoDiTesto}
          />
          {erroreDellaNota && (
            <p id="rappresentante-nota-errore" className="text-secondario font-forte text-ambra">
              {erroreDellaNota}
            </p>
          )}
        </div>
      )}
      {data("documentoDel", "Data del documento", "Il file del documento si caricherà più avanti.")}
      <div className={filaDelFoglio}>
        <button type="submit" disabled={occupato} className={principaleNelFoglio}>
          Salva
        </button>
        <AnnullaNelFoglio />
      </div>
    </PassoForm>
  );
}

// --- «Non la rappresenta più» (scelta D): per quando il nuovo non si sa ancora. Da che giorno, mai dopo oggi; la
// rappresentanza si chiude il giorno prima. Da quel giorno chi la rappresentava non vede più niente della società.
function FoglioFine({
  qui,
  pagina,
  risposta,
  chiudi,
  occupato,
}: {
  qui: string;
  pagina: Pagina;
  risposta: Extract<Risposta, { tipo: "fine-rappresentanza" }> | null;
  chiudi: () => void;
  occupato: boolean;
}) {
  const chi = pagina.rappresentante?.nome ?? "";
  const codice = risposta?.errori.dal;
  let errore: string | null = codice ? PAROLE_DEL_RAPPRESENTANTE.dal[codice] : null;
  if (codice === "non-dopo-il-precedente") errore = dopoIlPrecedente(risposta?.precedente ?? null);
  if (codice === "prima-di-una-firma") errore = dopoLaFirma(risposta?.firma ?? null);
  return (
    <Foglio id="foglio-fine" titolo={`${chi} non rappresenta più ${pagina.ragioneSociale}`} chiudi={chiudi}>
      <Form method="post" action={`${qui}?foglio=fine-rappresentanza`} className="flex flex-col gap-4">
        <input type="hidden" name="intento" value="fine-rappresentanza" />
        <p className="text-base">
          Da quel giorno {chi} non vede più niente della società e delle sue case. Fino al nuovo rappresentante, per la società non vede niente
          nessuno.
        </p>
        <div className="flex flex-col gap-2">
          <label htmlFor="fine-dal" className="text-base font-forte">
            Da che giorno non la rappresenta più
          </label>
          <input
            id="fine-dal"
            name="dal"
            type="date"
            max={pagina.oggi}
            defaultValue={risposta?.dal ?? ""}
            autoComplete="off"
            aria-invalid={errore ? true : undefined}
            aria-describedby={errore ? "fine-dal-errore" : undefined}
            className={campoDiTesto}
          />
          {errore && (
            <p id="fine-dal-errore" role="alert" className="text-secondario font-forte text-ambra">
              {errore}
            </p>
          )}
        </div>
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
