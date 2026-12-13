import { useEffect, useRef, useState } from "react";
import {
  data,
  Form,
  isRouteErrorResponse,
  Link,
  redirect,
  useActionData,
  useLoaderData,
  useNavigate,
  useNavigation,
} from "react-router";
import type { Canale, EsitoCodiceDelCambio, EsitoConfermaDelCambio } from "../accesso/banco.server.ts";
import { confermaCambio, fermaLAccesso, mandaCodiceDelCambio, riapriLAccesso, schedaDiAccesso } from "../accesso/banco.server.ts";
import { LUNGHEZZA_DELLA_NOTA, MOTIVI, type Motivo } from "../accesso/motivi.ts";
import { copriRecapito, mostraRecapito } from "../accesso/recapiti.ts";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { avvisoDelFermoDaEE, giornoEMese, quandoDaOggi } from "../accesso/testi.server.ts";
import {
  AnnullaNelFoglio,
  Conferma,
  filaDelFoglio,
  Foglio,
  principaleNelFoglio,
  PulsanteConPerche,
  Riquadro,
  secondarioNelFoglio,
} from "../componenti.tsx";
import { lavoro, nonTrovata } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/lavoro-persona";

// La pagina della persona per l'operatore, nella forma più piccola (DESIGN.md, decisione del 10/12/2026): solo la carta
// «Accesso» e «Modifiche». Nome, case e ultimo accesso arrivano con il pezzo 2. I fogli «Ferma l'accesso», «Riapri
// l'accesso» e il cambio di email e cellulare (DESIGN.md, «Richieste del collaboratore di ƎE», «Schermate») si aprono
// con l'indirizzo (?foglio=…), così «Indietro» e il ricaricamento li ritrovano. Le regole sono in
// src/accesso/banco.server.ts: qui solo la forma.
export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [
    {
      title: caricato ? `${caricato.nome} ${caricato.cognome} · Connetto` : "Persona · Connetto",
    },
  ];
}

const FOGLI = ["ferma", "riapri", "cambia"] as const;
type NomeDelFoglio = (typeof FOGLI)[number];
const eCanale = (valore: string | null): valore is Canale => valore === "email" || valore === "cellulare";

function cosaDice(fatto: {
  tipo: string;
  il: Date;
  da: string;
  motivo: Motivo | "fermo-da-solo" | null;
  nota: string | null;
  canale: Canale | null;
  prima: string | null;
  passkeyCancellate: number | null;
}) {
  const quando = quandoDaOggi(fatto.il);
  switch (fatto.tipo) {
    case "fermato":
      return `Accesso fermato da ${fatto.da}, ${quando}. Motivo: ${fatto.motivo && fatto.motivo !== "fermo-da-solo" ? MOTIVI[fatto.motivo] : ""}${fatto.nota ? `, «${fatto.nota}»` : ""}.`;
    case "riaperto": {
      const cosa = fatto.motivo === "fermo-da-solo" ? "Entrata con il codice riaperta" : "Accesso riaperto";
      const passkey = fatto.passkeyCancellate
        ? ` ${String(fatto.passkeyCancellate)} ${fatto.passkeyCancellate === 1 ? "passkey cancellata" : "passkey cancellate"}.`
        : "";
      return `${cosa} da ${fatto.da}, ${quando}.${passkey}`;
    }
    default: {
      const nome = fatto.canale === "email" ? "Email" : "Cellulare";
      const cambiato = fatto.canale === "email" ? "cambiata" : "cambiato";
      if (!fatto.prima)
        return `${nome}: ${fatto.canale === "email" ? "aggiunta" : "aggiunto"} da ${fatto.da} il ${giornoEMese(fatto.il)}.`;
      return `${nome}: prima ${copriRecapito(fatto.prima)}, ${cambiato} da ${fatto.da} il ${giornoEMese(fatto.il)}.`;
    }
  }
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  const q = new URL(request.url).searchParams;
  const scheda = await schedaDiAccesso(accesso.db, chi, params.persona, { conICambi: q.get("foglio") === "cambia" });
  if (!scheda) nonTrovata();
  const { stato } = scheda;

  // Quale foglio è aperto, solo se ha senso nello stato di adesso.
  const chiesto = q.get("foglio");
  let foglio: NomeDelFoglio | null = (FOGLI as readonly string[]).includes(chiesto ?? "") ? (chiesto as NomeDelFoglio) : null;
  if (foglio === "ferma" && stato.tipo !== "attivo") foglio = null;
  if (foglio === "riapri" && stato.tipo === "attivo") foglio = null;
  const canale = q.get("canale");
  if (foglio === "cambia" && !eCanale(canale)) foglio = null;
  const inCorso = eCanale(canale) ? scheda.cambi.find((c) => c.canale === canale) : undefined;

  // La conferma al suo posto, dopo un'azione.
  let conferma: string | null = null;
  const fatto = q.get("fatto");
  if (fatto === "riaperto" && stato.tipo === "attivo")
    conferma = `Accesso riaperto. ${scheda.nome} può entrare di nuovo con il codice.`;
  if (fatto === "cambiato" && eCanale(canale)) {
    const ultimo = scheda.modifiche.find((m) => m.tipo === "recapito-cambiato" && m.canale === canale);
    const riaperto = q.get("riaperto") === "1" && stato.tipo === "attivo";
    const parola = canale === "email" ? (ultimo?.prima ? "Email cambiata" : "Email aggiunta") : "Numero cambiato";
    const vecchio = canale === "email" ? "Alla vecchia email" : "Al vecchio numero";
    const avviso = !ultimo?.prima
      ? ""
      : q.get("avviso") === "1"
        ? ` ${vecchio} è partito un avviso.`
        : ` ${vecchio} l'avviso non è partito: diglielo tu.`;
    // Senza dire «è uscita» o «è uscito»: il genere della persona Connetto non lo sa ancora (forma per ruolo e saluti, pezzo 2).
    conferma = `${parola}${riaperto ? " e accesso riaperto" : ""}. Connetto si è chiuso su tutti i dispositivi di ${scheda.nome}.${avviso}`;
  }

  const avviso = avvisoDelFermoDaEE(new Date());
  return {
    id: scheda.personaId,
    nome: scheda.nome,
    cognome: scheda.cognome,
    email: scheda.email,
    cellulare: scheda.cellulare ? mostraRecapito({ tipo: "cellulare", cellulare: scheda.cellulare }) : null,
    passkey: scheda.passkey,
    stato:
      stato.tipo === "fermato"
        ? {
            tipo: stato.tipo,
            quando: quandoDaOggi(stato.il),
            da: stato.da,
            motivo: stato.motivo,
            perche: `${MOTIVI[stato.motivo]}${stato.nota ? `, «${stato.nota}»` : ""}`,
          }
        : stato.tipo === "fermo-da-solo"
          ? { tipo: stato.tipo, quando: quandoDaOggi(stato.il) }
          : { tipo: stato.tipo },
    modifiche: scheda.modifiche.map((m) => cosaDice(m)),
    // L'anteprima dell'avviso a chi viene fermato: all'email se c'è, altrimenti per SMS.
    anteprima: scheda.email
      ? { verso: `all'email ${scheda.email}`, testo: avviso.email }
      : scheda.cellulare
        ? {
            verso: `per SMS al ${mostraRecapito({ tipo: "cellulare", cellulare: scheda.cellulare })}`,
            testo: avviso.sms,
          }
        : null,
    foglio,
    canale: eCanale(canale) ? canale : null,
    passoDelCambio: inCorso && q.get("passo") !== "1" ? { verso: inCorso.verso } : null,
    riapre: q.get("riapre") === "1" || Boolean(inCorso?.riapre),
    conferma,
    fermatoOra: fatto === "fermato" && stato.tipo === "fermato",
  };
}

type Errore =
  | { foglio: "ferma"; esito: "motivo-mancante" | "nota-mancante" }
  | { foglio: "riapri"; esito: "serve-la-scelta" }
  | {
      foglio: "cambia";
      esito: Exclude<EsitoCodiceDelCambio | EsitoConfermaDelCambio, { esito: "partito" | "cambiato" | "non-trovata" }>["esito"];
      restano?: number;
    };

export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request);
  const modulo = await request.formData();
  const campo = (nome: string) => {
    const valore = modulo.get(nome);
    return typeof valore === "string" ? valore : "";
  };
  const qui = `/lavoro/persone/${encodeURIComponent(params.persona)}`;
  const errore = (e: Errore) => data({ errore: e }, { status: 400 });

  switch (campo("intento")) {
    case "ferma": {
      const esito = await fermaLAccesso(accesso, chi, params.persona, {
        motivo: campo("motivo"),
        nota: campo("nota"),
      });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "motivo-mancante" || esito.esito === "nota-mancante")
        return errore({ foglio: "ferma", esito: esito.esito });
      return redirect(`${qui}?fatto=fermato`);
    }
    case "riapri": {
      const esito = await riapriLAccesso(accesso, chi, params.persona, {
        ritrovato: campo("ritrovato") === "1",
      });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "serve-la-scelta") return errore({ foglio: "riapri", esito: esito.esito });
      return redirect(esito.esito === "riaperto" ? `${qui}?fatto=riaperto` : qui);
    }
    case "manda-codice": {
      const canale = campo("canale");
      if (!eCanale(canale)) throw new Response(null, { status: 400 });
      const riapre = campo("riapre") === "1";
      const esito = await mandaCodiceDelCambio(accesso, chi, params.persona, {
        canale,
        scritto: campo("recapito"),
        documento: campo("documento") === "si",
        riapre,
      });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito !== "partito") return errore({ foglio: "cambia", esito: esito.esito });
      return redirect(`${qui}?foglio=cambia&canale=${canale}${riapre ? "&riapre=1" : ""}`);
    }
    case "conferma-codice": {
      const canale = campo("canale");
      if (!eCanale(canale)) throw new Response(null, { status: 400 });
      const esito = await confermaCambio(accesso, chi, params.persona, {
        canale,
        codice: campo("codice"),
      });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "sbagliato")
        return errore({
          foglio: "cambia",
          esito: esito.esito,
          restano: esito.restano,
        });
      if (esito.esito !== "cambiato") return errore({ foglio: "cambia", esito: esito.esito });
      return redirect(
        `${qui}?fatto=cambiato&canale=${canale}&avviso=${esito.avvisoPartito ? "1" : "0"}${esito.riaperto ? "&riaperto=1" : ""}`,
      );
    }
    default:
      throw new Response(null, { status: 400 });
  }
}

function testoDellErrore(errore: Errore, canale: Canale | null, nome: string): string {
  const numero = canale !== "email";
  switch (errore.esito) {
    case "motivo-mancante":
      return "Scegli un motivo per continuare.";
    case "nota-mancante":
      return "Scrivi il motivo nella riga di «altro» per continuare.";
    case "serve-la-scelta":
      return "Scegli se cambiare prima il numero o se l'ha ritrovato.";
    case "documento-mancante":
      return "Spunta il documento d'identità per continuare.";
    case "non-valido":
      return numero
        ? "Scrivi un numero di cellulare, per esempio 333 555 1234."
        : "Scrivi un'email, per esempio nome@esempio.it.";
    case "uguale":
      return numero ? `È già il numero di ${nome}.` : `È già l'email di ${nome}.`;
    case "gia-usato":
      return numero
        ? "Questo numero è già di un altro account in Connetto."
        : "Questa email è già di un altro account in Connetto.";
    case "sms-finiti":
      return "Oggi gli SMS di Connetto sono finiti: il codice non può partire. Riprova domani.";
    case "non-partito":
      return "Il codice non è partito. Riprova tra poco.";
    case "sbagliato":
      return errore.restano === 1
        ? "Il codice non corrisponde. Resta 1 tentativo."
        : `Il codice non corrisponde. Restano ${String(errore.restano ?? 0)} tentativi.`;
    case "esaurito":
      return "Questo codice non vale più dopo 3 tentativi: mandane uno nuovo.";
    case "scaduto":
      return "Questo codice è scaduto: vale 10 minuti. Mandane uno nuovo.";
    case "nessun-cambio":
      return "Non c'è un codice in corso: mandane uno nuovo.";
  }
}

function Lucchetto() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0 fill-none stroke-testo-secondario stroke-[1.6]">
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export default function Persona() {
  const pagina = useLoaderData<typeof loader>();
  const risposta = useActionData<typeof action>();
  const errore = risposta?.errore ?? null;
  const navigate = useNavigate();
  const navigazione = useNavigation();
  const occupato = navigazione.state === "submitting";
  const qui = `/lavoro/persone/${pagina.id}`;
  const nomeIntero = `${pagina.nome} ${pagina.cognome}`;
  const { stato } = pagina;

  // Il foglio si chiude con «Annulla» o con Esc: la pagina torna senza, e il fuoco torna sul collegamento che l'ha
  // aperto (chi usa la tastiera riparte da lì, non dall'inizio della pagina). Il cambio aperto da «Riaprire» riporta
  // a «Riapri l'accesso».
  const daRiprendere = useRef<string | null>(null);
  const chiudi = () => {
    daRiprendere.current =
      pagina.foglio === "cambia" ? (pagina.riapre ? "riapri" : `cambia-${pagina.canale ?? ""}`) : pagina.foglio;
    void navigate(qui, { replace: true, preventScrollReset: true });
  };
  useEffect(() => {
    if (pagina.foglio || !daRiprendere.current) return;
    document.querySelector<HTMLElement>(`[data-apre="${daRiprendere.current}"]`)?.focus();
    daRiprendere.current = null;
  }, [pagina.foglio]);

  // Dopo «Ferma l'accesso» il fuoco va sull'avviso ambra in cima.
  const avvisoFermato = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pagina.fermatoOra) avvisoFermato.current?.focus();
  }, [pagina.fermatoOra]);

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</p>
      <Link to="/lavoro" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
        Oggi
      </Link>
      <h1 className="text-titolo">{nomeIntero}</h1>

      {stato.tipo === "fermato" && (
        <div
          ref={avvisoFermato}
          tabIndex={-1}
          role="status"
          className="flex flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3 text-ambra outline-offset-2"
        >
          <p className="text-base font-forte">Accesso fermato</p>
          <p className="text-secondario">
            {stato.quando[0]?.toUpperCase()}
            {stato.quando.slice(1)}, da {stato.da}. Motivo: {stato.perche}.
          </p>
        </div>
      )}
      {pagina.conferma && <Conferma testo={pagina.conferma} />}

      <section aria-labelledby="carta-accesso" className="flex flex-col gap-4 rounded-carta bg-carta p-6 shadow-carta">
        <h2 id="carta-accesso" className="text-sezione">
          Accesso
        </h2>
        <dl className="flex flex-col">
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-linea-leggera py-2">
            <dt className="text-secondario text-testo-secondario">Stato</dt>
            <dd className="text-right">
              {stato.tipo === "attivo" && <span className="text-base font-forte">Attivo</span>}
              {stato.tipo === "fermato" && <span className="text-base font-forte text-ambra">Fermato</span>}
              {stato.tipo === "fermo-da-solo" && (
                <>
                  <span className="block text-base font-forte text-ambra">Fermo da solo</span>
                  <span className="block text-secondario text-testo-secondario">
                    10 codici sbagliati di fila · {stato.quando}
                  </span>
                </>
              )}
            </dd>
          </div>
          {(["email", "cellulare"] as const).map((canale) => {
            const valore = canale === "email" ? pagina.email : pagina.cellulare;
            return (
              <div
                key={canale}
                className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-linea-leggera py-2 last:border-b-0"
              >
                <dt className="text-secondario text-testo-secondario">{canale === "email" ? "Email" : "Cellulare"}</dt>
                {/* Con il testo grande la riga va a capo: il recapito sotto il nome della voce e «Cambia» sotto il
                    recapito, invece di stringere il numero in una colonna (controlli di fine pezzo, 13/12/2026). */}
                <dd className="flex min-w-0 grow basis-[20ch] flex-wrap items-center justify-end gap-x-3">
                  <span className="flex min-w-0 items-center gap-3">
                    <Lucchetto />
                    <span className="min-w-0 text-base [overflow-wrap:anywhere]">
                      {valore ?? (canale === "email" ? "nessuna" : "nessuno")}
                    </span>
                  </span>
                  <Link
                    to={`${qui}?foglio=cambia&canale=${canale}`}
                    preventScrollReset
                    aria-label={canale === "email" ? "Cambia l'email" : "Cambia il cellulare"}
                    data-apre={`cambia-${canale}`}
                    className="flex min-h-11 shrink-0 items-center px-1 text-base font-forte text-rame underline underline-offset-4"
                  >
                    Cambia
                  </Link>
                </dd>
              </div>
            );
          })}
        </dl>
        <p className="text-secondario text-testo-secondario">
          Email e cellulare si cambiano solo al banco, con un documento d'identità.
        </p>
        {stato.tipo === "attivo" ? (
          <Link
            to={`${qui}?foglio=ferma`}
            preventScrollReset
            data-apre="ferma"
            className="min-h-12 rounded-interno bg-pulsante-secondario px-5 py-3 text-center text-base font-forte text-testo"
          >
            Ferma l'accesso
          </Link>
        ) : (
          <Link
            to={`${qui}?foglio=riapri`}
            preventScrollReset
            data-apre="riapri"
            className="min-h-12 rounded-interno bg-principale px-5 py-3 text-center text-base font-forte text-su-principale"
          >
            Riapri l'accesso
          </Link>
        )}
      </section>

      <section aria-labelledby="modifiche" className="flex flex-col gap-3">
        <h2 id="modifiche" className="text-sezione">
          Modifiche
        </h2>
        {pagina.modifiche.length === 0 ? (
          <p className="text-base text-testo-secondario">Nessuna modifica all'accesso.</p>
        ) : (
          <ul className="flex flex-col rounded-carta bg-carta px-4 shadow-carta">
            {pagina.modifiche.map((riga, n) => (
              <li key={n} className="border-b border-linea-leggera py-3 text-base last:border-b-0">
                {riga}
              </li>
            ))}
          </ul>
        )}
      </section>

      {pagina.foglio === "ferma" && (
        <FoglioFerma pagina={pagina} errore={errore?.foglio === "ferma" ? errore : null} chiudi={chiudi} occupato={occupato} />
      )}
      {pagina.foglio === "riapri" && (
        <FoglioRiapri pagina={pagina} errore={errore?.foglio === "riapri" ? errore : null} chiudi={chiudi} occupato={occupato} />
      )}
      {pagina.foglio === "cambia" && pagina.canale && (
        <FoglioCambia
          key={`${pagina.canale}-${pagina.passoDelCambio ? "codice" : "recapito"}`}
          pagina={pagina}
          canale={pagina.canale}
          errore={errore?.foglio === "cambia" ? errore : null}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
    </main>
  );
}

type Pagina = ReturnType<typeof useLoaderData<typeof loader>>;
type ProprietaDelFoglio<E> = {
  pagina: Pagina;
  errore: E | null;
  chiudi: () => void;
  occupato: boolean;
};

function FoglioFerma({ pagina, errore, chiudi, occupato }: ProprietaDelFoglio<Extract<Errore, { foglio: "ferma" }>>) {
  const [motivo, setMotivo] = useState<Motivo | null>(null);
  const [nota, setNota] = useState("");
  const perche = !motivo
    ? "Scegli un motivo per continuare."
    : motivo === "altro" && !nota.trim()
      ? "Scrivi il motivo nella riga di «altro» per continuare."
      : null;
  return (
    <Foglio id="ferma" titolo={`Fermare l'accesso di ${pagina.nome} ${pagina.cognome}?`} chiudi={chiudi}>
      <Form method="post" className="flex flex-col gap-4">
        <input type="hidden" name="intento" value="ferma" />
        <p className="text-base">
          {pagina.nome} non potrà più entrare, nemmeno con un codice, ed esce subito da tutti i dispositivi.
          {pagina.passkey > 0 && " Le sue passkey smettono di funzionare e alla riapertura si cancellano."}
        </p>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-2 text-base font-forte">
            Motivo <span className="font-testo text-testo-secondario">· lo vede solo ƎE</span>
          </legend>
          {(Object.entries(MOTIVI) as [Motivo, string][]).map(([valore, etichetta]) => (
            <label key={valore} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="motivo"
                value={valore}
                checked={motivo === valore}
                onChange={() => {
                  setMotivo(valore);
                }}
                className="size-5 accent-principale"
              />
              <span className="text-base">{etichetta}</span>
            </label>
          ))}
          {motivo === "altro" && (
            <label className="mt-2 flex flex-col gap-2">
              <span className="text-secondario text-testo-secondario">Il motivo, in una riga</span>
              <input
                name="nota"
                type="text"
                value={nota}
                onChange={(evento) => {
                  setNota(evento.target.value);
                }}
                maxLength={LUNGHEZZA_DELLA_NOTA}
                className="min-h-12 w-full rounded-interno border border-contorno bg-carta px-4 py-3 text-base text-testo"
              />
            </label>
          )}
        </fieldset>
        {pagina.anteprima && (
          <div className="flex flex-col gap-2 rounded-interno bg-tenue px-4 py-3">
            <p className="text-secondario font-forte text-testo-secondario">L'avviso che parte {pagina.anteprima.verso}</p>
            <p className="whitespace-pre-line text-secondario break-words">{pagina.anteprima.testo}</p>
          </div>
        )}
        {errore && <Riquadro id="errore-ferma" testo={testoDellErrore(errore, null, pagina.nome)} />}
        <div className={filaDelFoglio}>
          <PulsanteConPerche id="perche-ferma" testo="Ferma l'accesso" perche={perche} occupato={occupato} />
          <AnnullaNelFoglio />
        </div>
      </Form>
    </Foglio>
  );
}

function FoglioRiapri({ pagina, errore, chiudi, occupato }: ProprietaDelFoglio<Extract<Errore, { foglio: "riapri" }>>) {
  const { stato } = pagina;
  const rubato = stato.tipo === "fermato" && stato.motivo === "perso-o-rubato";
  const daCambiare: Canale = pagina.cellulare ? "cellulare" : "email";
  return (
    <Foglio id="riapri" titolo={`Riaprire l'accesso di ${pagina.nome} ${pagina.cognome}?`} chiudi={chiudi}>
      <Form method="post" className="flex flex-col gap-4">
        <input type="hidden" name="intento" value="riapri" />
        <p className="text-base">
          {pagina.nome} può entrare di nuovo con il codice.
          {stato.tipo === "fermato" && pagina.passkey > 0 && " Le sue passkey si cancellano: se la vuole, la rifà dal profilo."}
        </p>
        {stato.tipo === "fermo-da-solo" && (
          <p className="text-base">
            Prima di riaprire, controlla che sia davvero {pagina.nome}: in agenzia con un documento, o richiamando il numero che
            ha in Connetto.
          </p>
        )}
        {rubato && (
          <p className="rounded-interno bg-ambra-fondo px-4 py-3 text-secondario text-ambra">
            {daCambiare === "cellulare"
              ? "Il motivo era: telefono perso o rubato. Se non l'ha ritrovato, cambia prima il numero: il codice arriverebbe ancora a quel telefono."
              : "Il motivo era: email persa o rubata. Se non l'ha ritrovata, cambia prima l'email: il codice arriverebbe ancora lì."}
          </p>
        )}
        {errore && <Riquadro id="errore-riapri" testo={testoDellErrore(errore, null, pagina.nome)} />}
        {rubato ? (
          <div className={filaDelFoglio}>
            <Link
              to={`/lavoro/persone/${pagina.id}?foglio=cambia&canale=${daCambiare}&riapre=1`}
              replace
              preventScrollReset
              className={`${principaleNelFoglio} flex items-center justify-center`}
            >
              {daCambiare === "cellulare" ? "Cambia il numero" : "Cambia l'email"}
            </Link>
            <button type="submit" name="ritrovato" value="1" disabled={occupato} className={secondarioNelFoglio}>
              {daCambiare === "cellulare" ? "L'ha ritrovato: riapri" : "L'ha ritrovata: riapri"}
            </button>
            <AnnullaNelFoglio />
          </div>
        ) : (
          <div className={filaDelFoglio}>
            <button type="submit" disabled={occupato} className={principaleNelFoglio}>
              Riapri l'accesso
            </button>
            <AnnullaNelFoglio />
          </div>
        )}
      </Form>
    </Foglio>
  );
}

function FoglioCambia({
  pagina,
  canale,
  errore,
  chiudi,
  occupato,
}: ProprietaDelFoglio<Extract<Errore, { foglio: "cambia" }>> & {
  canale: Canale;
}) {
  const [documento, setDocumento] = useState(false);
  const numero = canale === "cellulare";
  const nomeIntero = `${pagina.nome} ${pagina.cognome}`;
  const passo = pagina.passoDelCambio;
  const testoErrore = errore ? testoDellErrore(errore, canale, pagina.nome) : null;
  return (
    <Foglio id="cambia" titolo={numero ? `Cambia il numero di ${nomeIntero}` : `Cambia l'email di ${nomeIntero}`} chiudi={chiudi}>
      {!passo ? (
        <Form method="post" className="flex flex-col gap-4">
          <input type="hidden" name="intento" value="manda-codice" />
          <input type="hidden" name="canale" value={canale} />
          {pagina.riapre && <input type="hidden" name="riapre" value="1" />}
          <p className="text-base">
            Il codice parte {numero ? "al numero nuovo" : "all'email nuova"}: {pagina.nome} te lo legge e tu lo scrivi qui.
            {pagina.riapre && " Con il cambio, l'accesso si riapre."}
          </p>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              name="documento"
              value="si"
              checked={documento}
              onChange={(evento) => {
                setDocumento(evento.target.checked);
              }}
              className="size-5 accent-principale"
            />
            <span className="text-base">Ho controllato il documento d'identità di {nomeIntero}</span>
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-base font-forte">{numero ? "Numero nuovo" : "Email nuova"}</span>
            <input
              name="recapito"
              type={numero ? "tel" : "email"}
              inputMode={numero ? "tel" : "email"}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              aria-invalid={testoErrore ? true : undefined}
              aria-describedby={testoErrore ? "errore-cambia" : undefined}
              className="min-h-12 w-full rounded-interno border border-contorno bg-carta px-4 py-3 text-base text-testo aria-invalid:border-ambra"
            />
          </label>
          {testoErrore && <Riquadro id="errore-cambia" testo={testoErrore} />}
          <div className={filaDelFoglio}>
            <PulsanteConPerche
              id="perche-cambia"
              testo="Manda il codice"
              perche={documento ? null : "Spunta il documento d'identità per continuare."}
              occupato={occupato}
            />
            <AnnullaNelFoglio />
          </div>
        </Form>
      ) : (
        <Form method="post" className="flex flex-col gap-4">
          <input type="hidden" name="intento" value="conferma-codice" />
          <input type="hidden" name="canale" value={canale} />
          <p className="text-base">
            Il codice è partito verso <strong className="font-forte break-all">{passo.verso}</strong>. Chiedi a {pagina.nome} di
            leggertelo: vale 10 minuti.
          </p>
          <label className="flex flex-col gap-2">
            <span className="text-base font-forte">Codice di 6 cifre</span>
            <input
              name="codice"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={12}
              required
              aria-invalid={testoErrore ? true : undefined}
              aria-describedby={testoErrore ? "errore-cambia" : undefined}
              className="min-h-12 w-full rounded-interno border border-contorno bg-carta px-4 py-3 text-base tracking-[0.3em] text-testo tabular-nums aria-invalid:border-ambra"
            />
          </label>
          {testoErrore && <Riquadro id="errore-cambia" testo={testoErrore} />}
          <div className={filaDelFoglio}>
            <button type="submit" disabled={occupato} className={principaleNelFoglio}>
              {numero ? "Conferma il numero" : "Conferma l'email"}
            </button>
            <AnnullaNelFoglio />
          </div>
          <Link
            to={`/lavoro/persone/${pagina.id}?foglio=cambia&canale=${canale}&passo=1${pagina.riapre ? "&riapre=1" : ""}`}
            replace
            preventScrollReset
            className="flex min-h-11 items-center self-start px-1 text-base font-forte text-rame underline underline-offset-4"
          >
            {numero ? "Cambia il numero scritto o manda un codice nuovo" : "Cambia l'email scritta o manda un codice nuovo"}
          </Link>
        </Form>
      )}
    </Foglio>
  );
}

// Una persona che non c'è, o non è dei clienti dell'agenzia di chi guarda: la stessa pagina, senza dire quale dei due.
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const nonTrovata = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</p>
      <h1 className="text-titolo">{nonTrovata ? "Persona non trovata" : "Qualcosa non ha funzionato"}</h1>
      <p className="text-base text-testo-secondario">
        {nonTrovata ? "Cercala di nuovo da «Oggi»." : "Riprova tra poco; se non va ancora, avvisa chi gestisce Connetto."}
      </p>
      <Link to="/lavoro" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
        Oggi
      </Link>
    </main>
  );
}
