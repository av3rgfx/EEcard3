import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, useFetcher, useLocation } from "react-router";
import { VaiAlContenuto } from "../componenti.tsx";
import { Icona, type NomeIcona } from "../icone.tsx";
import {
  ALTRE_SOCIETA,
  conteggioDeiGruppi,
  daCercare,
  nuovaCasaDallaRicerca,
  paroleScritte,
  pezziTrovati,
  type ApertoDiRecente,
  type CasaTrovata,
  type PersonaInElenco,
  type Ricerca,
  type SocietaInElenco,
} from "./ricerca.ts";

// Il telaio dello spazio di lavoro (DESIGN.md, «Direzione del percorso 1», «Organizzazione», e «Spazio dell'operatore»,
// «Larghezze»): sotto gli 860 px un'intestazione con il nome e le iniziali, la ricerca che resta in cima mentre si scorre,
// il contenuto in colonna e le quattro schede in basso; da 860 px un grande pannello arrotondato con la barra laterale
// (nome, schede, in fondo la persona) e la ricerca in cima al contenuto. «Trova cliente o casa» sta in cima a ogni
// pagina («Richieste del collaboratore di ƎE», «Schermate»). Ogni pagina lo usa da sé: nessun caricamento in più.

export type Scheda = "coda" | "case" | "persone" | "oggi";
const SCHEDE: { nome: Scheda; testo: string; a: string; icona: NomeIcona }[] = [
  { nome: "coda", testo: "Coda", a: "/lavoro/coda", icona: "coda" },
  { nome: "case", testo: "Case", a: "/lavoro/case", icona: "case" },
  { nome: "persone", testo: "Persone", a: "/lavoro/persone", icona: "persone" },
  { nome: "oggi", testo: "Oggi", a: "/lavoro", icona: "oggi" },
];

function Esci({ className, children }: { className: string; children: ReactNode }) {
  // «Esci» è l'azione di «Oggi» (src/routes/lavoro.tsx): un modulo semplice, va anche senza JavaScript.
  return (
    <form method="post" action="/lavoro">
      <button type="submit" className={className}>
        {children}
      </button>
    </form>
  );
}

export function Telaio({
  operatore,
  scheda,
  children,
}: {
  // «inCoda»: le voci in coda, accanto a «Coda» in ogni pagina (DESIGN.md, 27/10/2026); con la coda vuota, niente.
  operatore: { nome: string; cognome: string; inCoda: number };
  scheda: Scheda | null;
  children: ReactNode;
}) {
  const [ricercaAperta, setRicercaAperta] = useState(false);
  const { pathname } = useLocation();
  // La scheda di questa pagina: «page» sulla pagina della scheda, «true» sulle pagine dentro (una persona per «Persone»).
  const attuale = (s: (typeof SCHEDE)[number]) => {
    if (scheda !== s.nome) return undefined;
    return pathname === s.a ? ("page" as const) : ("true" as const);
  };
  const iniziali = `${operatore.nome.slice(0, 1)}${operatore.cognome.slice(0, 1)}`.toUpperCase();
  return (
    <div className="min-h-svh laterale:p-4">
      <VaiAlContenuto />
      <div className="laterale:flex laterale:min-h-[calc(100svh-2rem)] laterale:rounded-riquadro laterale:bg-pannello laterale:shadow-carta">
        <aside className="hidden w-60 shrink-0 flex-col gap-8 border-r border-linea px-5 py-6 laterale:flex">
          <Marchio />
          <nav aria-label="Spazio di lavoro">
            <ul className="flex flex-col gap-1">
              {SCHEDE.map((s) => (
                <li key={s.nome}>
                  <Link
                    to={s.a}
                    aria-current={attuale(s)}
                    className={`flex min-h-11 items-center gap-3 rounded-interno px-3 text-base font-forte ${
                      scheda === s.nome ? "bg-accento-fondo text-accento" : "text-testo hover:bg-tenue"
                    }`}
                  >
                    <Icona nome={s.icona} />
                    {s.testo}
                    {s.nome === "coda" && <InCoda quante={operatore.inCoda} className="ml-auto text-secondario" />}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-auto flex flex-col gap-2 border-t border-linea pt-4">
            <p className="text-base font-forte wrap-anywhere">
              {operatore.nome} {operatore.cognome}
            </p>
            <Esci className="flex min-h-11 items-center gap-2 self-start rounded-interno text-base font-forte text-rame underline underline-offset-4">
              <Icona nome="esci" className="size-4" />
              Esci
            </Esci>
          </div>
        </aside>

        <header className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 laterale:hidden">
          <Marchio />
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="grid size-[2.25rem] shrink-0 place-items-center rounded-full bg-accento-fondo text-occhiello text-accento"
            >
              {iniziali}
            </span>
            <span className="sr-only">
              {operatore.nome} {operatore.cognome}
            </span>
            <Esci className="min-h-11 rounded-interno px-2 text-base font-forte text-rame underline underline-offset-4">Esci</Esci>
          </div>
        </header>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="sticky top-0 z-20 bg-fondo px-4 py-3 laterale:static laterale:rounded-tr-riquadro laterale:bg-pannello laterale:px-8 laterale:pt-6">
            <RicercaDiLavoro aperta={ricercaAperta} cambia={setRicercaAperta} />
          </div>
          <main
            id="contenuto"
            tabIndex={-1}
            className={`flex min-w-0 flex-1 flex-col gap-6 px-4 pt-3 pb-28 outline-none laterale:px-8 laterale:pb-10 ${ricercaAperta ? "max-laterale:hidden" : ""}`}
          >
            {children}
          </main>
        </div>
      </div>

      <nav
        aria-label="Spazio di lavoro"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-pannello/90 pb-[env(safe-area-inset-bottom)] backdrop-blur contrast-more:bg-pannello laterale:hidden"
      >
        <ul className="grid grid-cols-4">
          {SCHEDE.map((s) => (
            <li key={s.nome}>
              <Link
                to={s.a}
                aria-current={attuale(s)}
                className={`flex min-h-15 flex-col items-center justify-center gap-0.5 text-occhiello ${
                  scheda === s.nome ? "text-accento" : "text-testo-secondario"
                }`}
              >
                {/* La scheda aperta si riconosce dalla forma, non solo dal colore. */}
                <span className={`grid h-7 w-12 place-items-center rounded-full ${scheda === s.nome ? "bg-accento-fondo" : ""}`}>
                  <Icona nome={s.icona} />
                </span>
                <span className="flex gap-1">
                  {s.testo}
                  {s.nome === "coda" && <InCoda quante={operatore.inCoda} />}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

// Un numero come il testo accanto, senza bollino: dice quanto lavoro c'è, non che qualcosa è urgente.
function InCoda({ quante, className = "" }: { quante: number; className?: string }) {
  if (quante === 0) return null;
  return (
    <span className={`tabular-nums ${className}`}>
      {quante}
      <span className="sr-only">{quante === 1 ? " voce" : " voci"}</span>
    </span>
  );
}

function Marchio() {
  // Il simbolo di Connetto non è ancora un file dell'app: per ora il nome, con l'occhiello dello spazio di lavoro.
  return (
    <Link to="/lavoro" className="flex flex-col rounded-interno">
      <span className="text-sezione">Connetto</span>
      <span className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</span>
    </Link>
  );
}

// --- «Trova cliente o casa». Mentre si scrive, la pagina chiede i risultati a /lavoro/cerca con un invio: il testo sta
// nel corpo della richiesta, mai nell'indirizzo, che i registri del server e del router scrivono (ARCHITECTURE.md,
// «Registri»); nessun indirizzo nuovo nella cronologia, nessun testo salvato, e la pagina sotto non si ricarica.
// Senza JavaScript lo stesso modulo fa lo stesso invio. Toccandola, «Aperti di recente», presi dal server per l'account
// di lavoro, con «Svuota».
type DallaRicerca = ({ scritto: string } & Ricerca) | { recenti: ApertoDiRecente[] };
const ATTESA = 150;
// Da 860 px (--breakpoint-laterale in tema.css) il fuoco apre la ricerca sopra la pagina. Più stretta la ricerca prende
// tutto lo schermo e nasconde la pagina: lì si apre toccandola o scrivendo, non con il Tab, altrimenti con la sola
// tastiera i comandi della pagina non si raggiungono (controlli di fine pezzo 2-bis).
const LATERALE = "(min-width: 860px)";
// Un invio a /lavoro/cerca che non ricarica i dati della pagina sotto: la ricerca e «Svuota» non la cambiano.
const INVIO = { method: "post", action: "/lavoro/cerca", defaultShouldRevalidate: false } as const;

function RicercaDiLavoro({ aperta, cambia }: { aperta: boolean; cambia: (aperta: boolean) => void }) {
  const campo = useRef<HTMLInputElement>(null);
  const contenitore = useRef<HTMLDivElement>(null);
  const [scritto, setScritto] = useState("");
  const risultati = useFetcher<DallaRicerca>();
  const recenti = useFetcher<DallaRicerca>();
  const recentiAllInizio = useRef(() => recenti.load("/lavoro/cerca"));
  const id = useId();
  const testo = scritto.trim();
  const cercare = daCercare(testo);
  const location = useLocation();

  // Il tasto «/» apre la ricerca, ma solo fuori dai campi: dentro un campo resta una barra scritta (scelta C).
  useEffect(() => {
    const premi = (evento: KeyboardEvent) => {
      if (evento.key !== "/" || evento.ctrlKey || evento.metaKey || evento.altKey || evento.defaultPrevented) return;
      const dove = evento.target instanceof HTMLElement ? evento.target : null;
      if (dove && (dove.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(dove.tagName))) return;
      if (document.querySelector("dialog[open]")) return;
      evento.preventDefault();
      campo.current?.focus();
    };
    document.addEventListener("keydown", premi);
    return () => {
      document.removeEventListener("keydown", premi);
    };
  }, []);

  // Si chiude toccando fuori, e quando si apre un'altra pagina.
  useEffect(() => {
    if (!aperta) return;
    const fuori = (evento: PointerEvent) => {
      if (evento.target instanceof Node && !contenitore.current?.contains(evento.target)) cambia(false);
    };
    document.addEventListener("pointerdown", fuori);
    return () => {
      document.removeEventListener("pointerdown", fuori);
    };
  }, [aperta, cambia]);
  useEffect(() => {
    cambia(false);
    setScritto("");
    if (campo.current) campo.current.value = "";
  }, [location.pathname, cambia]);
  // Quello che si è scritto prima che la pagina fosse pronta non va perso.
  useEffect(() => {
    const giaScritto = campo.current?.value ?? "";
    if (giaScritto) setScritto(giaScritto);
    if (giaScritto || document.activeElement === campo.current) {
      cambia(true);
      void recentiAllInizio.current();
    }
  }, [cambia]);

  const { submit } = risultati;
  useEffect(() => {
    if (!cercare) return;
    const attesa = setTimeout(() => void submit({ q: testo }, INVIO), ATTESA);
    return () => {
      clearTimeout(attesa);
    };
  }, [testo, cercare, submit]);

  const apri = () => {
    if (aperta) return;
    cambia(true);
    void recenti.load("/lavoro/cerca");
  };

  return (
    <div
      ref={contenitore}
      className="relative"
      onBlur={(evento) => {
        if (!(evento.relatedTarget instanceof Node && evento.currentTarget.contains(evento.relatedTarget))) cambia(false);
      }}
    >
      <form
        method="post"
        action="/lavoro/cerca"
        role="search"
        onSubmit={(evento) => {
          evento.preventDefault();
          apri();
          if (cercare) void submit({ q: testo }, INVIO);
        }}
      >
        <label htmlFor={`${id}-campo`} className="sr-only">
          Trova cliente o casa
        </label>
        <div className="flex items-center gap-3 rounded-full border border-contorno bg-carta px-5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accento">
          <Icona nome="cerca" className="size-5 text-testo-secondario" />
          <input
            ref={campo}
            id={`${id}-campo`}
            name="q"
            type="search"
            defaultValue=""
            onChange={(evento) => {
              setScritto(evento.target.value);
              apri();
            }}
            onFocus={() => {
              if (window.matchMedia(LATERALE).matches) apri();
            }}
            onClick={apri}
            onKeyDown={(evento) => {
              if (evento.key === "Escape" && aperta) {
                evento.preventDefault();
                cambia(false);
              }
            }}
            placeholder="Trova cliente o casa"
            autoComplete="off"
            spellCheck={false}
            maxLength={100}
            aria-controls={`${id}-pannello`}
            className="min-h-13 w-full min-w-0 bg-transparent text-base text-testo outline-none placeholder:text-testo-secondario"
          />
          <kbd aria-hidden="true" className="hidden rounded-miniatura border border-linea px-2 text-occhiello text-testo-secondario laterale:block">
            /
          </kbd>
        </div>
      </form>
      <div
        id={`${id}-pannello`}
        hidden={!aperta}
        // Toccare il pannello fuori da un collegamento non lo chiude: il fuoco resta dentro.
        tabIndex={-1}
        className="mt-3 mb-24 rounded-carta bg-carta p-4 laterale:mb-0 laterale:absolute laterale:inset-x-0 laterale:top-full laterale:z-20 laterale:mt-2 laterale:max-h-[70svh] laterale:overflow-y-auto laterale:shadow-carta"
      >
        {aperta &&
          (cercare ? (
            <Risultati dati={risultati.data} cercando={risultati.state !== "idle"} />
          ) : (
            <Recenti
              dati={recenti.data}
              svuota={() => {
                // Il pulsante sparisce con l'elenco: il fuoco torna nella barra, che resta aperta.
                campo.current?.focus();
                void recenti.submit({ intento: "svuota" }, INVIO);
              }}
            />
          ))}
      </div>
    </div>
  );
}

function Evidenziato({ testo, parole }: { testo: string; parole: string[] }) {
  return (
    <>
      {pezziTrovati(testo, parole).map((p, i) =>
        p.trovato ? (
          <mark key={i} className="rounded-[3px] bg-accento-fondo font-forte text-accento">
            {p.testo}
          </mark>
        ) : (
          p.testo
        ),
      )}
    </>
  );
}

function RigaDellaPersona({ persona, parole }: { persona: PersonaInElenco; parole: string[] }) {
  return (
    <li>
      <Link
        to={`/lavoro/persone/${persona.id}`}
        className="flex min-h-11 items-center gap-3 rounded-interno px-3 py-2 hover:bg-tenue"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-base font-forte wrap-anywhere">
            <Evidenziato testo={`${persona.nome} ${persona.cognome}`} parole={parole} />
          </span>{" "}
          <span className="text-secondario wrap-anywhere text-testo-secondario">
            <Evidenziato testo={persona.riga} parole={parole} />
          </span>
        </span>
        <Icona nome="avanti" className="size-4 text-testo-secondario" />
      </Link>
    </li>
  );
}

// Una società trovata o aperta di recente: porta alla sua pagina (sessione 2-bis a; nella ricerca dalla 2-bis b).
function RigaDellaSocieta({ societa, parole }: { societa: SocietaInElenco; parole: string[] }) {
  return (
    <li>
      <Link to={`/lavoro/societa/${societa.id}`} className="flex min-h-11 items-center gap-3 rounded-interno px-3 py-2 hover:bg-tenue">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-base font-forte wrap-anywhere">
            <Evidenziato testo={societa.ragioneSociale} parole={parole} />
          </span>{" "}
          <span className="text-secondario wrap-anywhere text-testo-secondario">
            <Evidenziato testo={societa.riga} parole={parole} />
          </span>
        </span>
        <Icona nome="avanti" className="size-4 text-testo-secondario" />
      </Link>
    </li>
  );
}

// Una persona, una società o una casa aperta di recente.
function RigaRecente({ aperto }: { aperto: ApertoDiRecente }) {
  if (aperto.tipo === "persona") return <RigaDellaPersona persona={aperto} parole={[]} />;
  if (aperto.tipo === "societa") return <RigaDellaSocieta societa={aperto} parole={[]} />;
  return <RigaDellaCasa casa={aperto} parole={[]} />;
}

// Una casa trovata o aperta di recente: porta alla sua scheda (sessione 2b).
function RigaDellaCasa({ casa, parole }: { casa: CasaTrovata; parole: string[] }) {
  return (
    <li>
      <Link to={`/lavoro/case/${casa.id}`} className="flex min-h-11 items-center gap-3 rounded-interno px-3 py-2 hover:bg-tenue">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-base font-forte wrap-anywhere">
            <Evidenziato testo={casa.indirizzo} parole={parole} />
          </span>{" "}
          <span className="text-secondario wrap-anywhere text-testo-secondario">{casa.chi}</span>
        </span>
        <Icona nome="avanti" className="size-4 text-testo-secondario" />
      </Link>
    </li>
  );
}

// In fondo alla ricerca senza risultati: «Nessuna casa per «pratello 12». Nuova casa» (DESIGN.md, «Attivazione», «come
// nasce una casa»; nuovaCasaDallaRicerca dice quando). Il testo scritto non passa alla pagina: l'indirizzo si scrive nel
// primo passo.
export function NuovaCasa() {
  return (
    <Link to="/lavoro/case?foglio=nuova" className="inline-flex min-h-11 items-center font-forte text-rame underline underline-offset-4">
      Nuova casa
    </Link>
  );
}

function Risultati({ dati, cercando }: { dati: DallaRicerca | undefined; cercando: boolean }) {
  const trovati = dati && "scritto" in dati ? dati : null;
  const parole = trovati ? paroleScritte(trovati.scritto) : [];
  const nuova = trovati !== null && nuovaCasaDallaRicerca(trovati);
  let stato = cercando && !trovati ? "Cerco…" : "";
  if (trovati) {
    const gruppi = [
      { n: trovati.persone.length, altre: trovati.altrePersone, una: "persona", tante: "persone" },
      { n: trovati.societa.length, altre: trovati.altreSocieta, una: "società", tante: "società" },
      { n: trovati.case.length, altre: trovati.altreCase, una: "casa", tante: "case" },
    ];
    const tutti = conteggioDeiGruppi(gruppi);
    stato = tutti ? tutti : nuova ? `Nessuna casa per «${trovati.scritto}».` : `Nessun risultato per «${trovati.scritto}».`;
  }
  return (
    <section aria-label="Risultati della ricerca" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-2">
        <p role="status" className="text-secondario text-testo-secondario">
          {stato}
        </p>
        {nuova && <NuovaCasa />}
      </div>
      {trovati && trovati.persone.length > 0 && (
        <div className="flex flex-col gap-1">
          <p id="risultati-persone" className="text-occhiello uppercase tracking-wide text-testo-secondario">
            Persone
          </p>
          <ul aria-labelledby="risultati-persone" className="flex flex-col">
            {trovati.persone.map((p) => (
              <RigaDellaPersona key={p.id} persona={p} parole={parole} />
            ))}
          </ul>
          {trovati.altrePersone && (
            <p className="px-3 text-secondario text-testo-secondario">Ce ne sono altre: scrivi anche il nome o l&apos;indirizzo per trovare meno persone.</p>
          )}
        </div>
      )}
      {trovati && trovati.societa.length > 0 && (
        <div className="flex flex-col gap-1">
          <p id="risultati-societa" className="text-occhiello uppercase tracking-wide text-testo-secondario">
            Società
          </p>
          <ul aria-labelledby="risultati-societa" className="flex flex-col">
            {trovati.societa.map((x) => (
              <RigaDellaSocieta key={x.id} societa={x} parole={parole} />
            ))}
          </ul>
          {trovati.altreSocieta && <p className="px-3 text-secondario text-testo-secondario">{ALTRE_SOCIETA}</p>}
        </div>
      )}
      {trovati && trovati.case.length > 0 && (
        <div className="flex flex-col gap-1">
          <p id="risultati-case" className="text-occhiello uppercase tracking-wide text-testo-secondario">
            Case
          </p>
          <ul aria-labelledby="risultati-case" className="flex flex-col">
            {trovati.case.map((c) => (
              <RigaDellaCasa key={c.id} casa={c} parole={parole} />
            ))}
          </ul>
          {trovati.altreCase && <p className="px-3 text-secondario text-testo-secondario">Scrivi anche l&apos;interno per trovare meno case.</p>}
        </div>
      )}
    </section>
  );
}

function Recenti({ dati, svuota }: { dati: DallaRicerca | undefined; svuota: () => void }) {
  const recenti = dati && "recenti" in dati ? dati.recenti : null;
  return (
    <section aria-labelledby="aperti-di-recente" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p id="aperti-di-recente" className="text-occhiello uppercase tracking-wide text-testo-secondario">
          Aperti di recente
        </p>
        {recenti && recenti.length > 0 && (
          <button type="button" onClick={svuota} className="min-h-11 rounded-interno px-2 text-base font-forte text-rame underline underline-offset-4">
            Svuota
          </button>
        )}
      </div>
      {recenti && recenti.length === 0 && <p className="text-base text-testo-secondario">Le persone e le case che apri compaiono qui.</p>}
      {recenti && recenti.length > 0 && (
        <ul className="flex flex-col">
          {recenti.map((r) => (
            <RigaRecente key={r.id} aperto={r} />
          ))}
        </ul>
      )}
      <p className="text-secondario text-testo-secondario">Scrivi un nome, un indirizzo, il codice della tessera, un&apos;email, un cellulare o una partita IVA.</p>
    </section>
  );
}
