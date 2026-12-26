import { useCallback, useEffect, useRef, useState } from "react";
import { data, Link, redirect, useLoaderData, useRevalidator } from "react-router";
import { TornaIndietro } from "../clienti/casa.tsx";
import { ConIlNumero } from "../clienti/chiama.tsx";
import { comeDi, daSostituire, lePossibili, mandata, paginaDellaContabile, type SceltaDeiMesi } from "../clienti/contabile.ts";
import { conIlPunto } from "../clienti/giorni.ts";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { cartaDelModulo, comeCollegamento, Conferma, filaDelFoglio, pallino, principaleNelFoglio, PulsanteConPerche, Riquadro, scelta, secondarioNelFoglio, useFuocoSullErrore, useIlTempoDiVederla } from "../componenti.tsx";
import { clienteConLeCase, nonTrovata } from "../guardiano/guardiano.server.ts";
import { Icona } from "../icone.tsx";
import { cheNonVa, NON_SI_LEGGE, QuantoEPartito, rispostaDi, spedisci } from "../lavoro/carica-la-contabile.tsx";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import type { Rifiuto } from "../lavoro/contabile.ts";
import { rifiutoPerChiAbita } from "../lavoro/contabile-di-chi-abita.ts";
import { unita } from "../lavoro/importi.ts";
import { siStaRegistrando } from "../lavoro/una-volta-sola.server.ts";
import { Controllo, useConJavaScript, useControllo } from "../lavoro/una-volta-sola.tsx";
import type { Route } from "./+types/contabile";

// Mandare la contabile del bonifico (pezzo 7, sessione 7h; disegno 02 di docs/schermate/7-revisione/; DESIGN.md, «Testi e forme dell'agente
// nella sessione 7h»): si sceglie il file, si guarda, e parte solo con «Invia». Facoltativa: chi non lo fa mai non perde niente. Il numero
// sta nell'indirizzo, come per il denaro: lo stesso indirizzo dopo l'invio dice com'è andata, e un secondo invio non ne salva due.

const NIENTE_CACHE = { "Cache-Control": "no-store" };
export const headers = () => NIENTE_CACHE;

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: `${caricato.inviata?.titolo ?? "Contabile del bonifico"} · Connetto` }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { telaio, viste, oggi } = await clienteConLeCase(request);
  const q = new URL(request.url).searchParams;
  const come = q.get("come");
  const casa = viste.case.find((c) => c.casaId === params.casa && c.ruolo === "inquilino" && (come === null || comeDi(c) === come));
  if (!casa) return nonTrovata();
  const modulo = q.get("modulo") ?? "";
  const sostituisce = q.get("sostituisce");
  if (modulo === "") throw redirect(paginaDellaContabile(casa, { ...(sostituisce !== null && { sostituisce }), modulo: crypto.randomUUID() }), { headers: NIENTE_CACHE });
  // La pagina chiede com'è andata mentre il file si sta ancora salvando: «richiedi fra poco» (useControllo).
  if (request.method === "HEAD" && siStaRegistrando(modulo)) throw new Response(null, { status: 503, headers: NIENTE_CACHE });
  const prima = sostituisce === null ? null : daSostituire(casa, sostituisce, oggi);
  return data(
    {
      telaio,
      telefono: viste.agenzia.telefono,
      casaId: casa.casaId,
      torna: `/casa/${casa.casaId}?come=${comeDi(casa)}`,
      indirizzo: indirizzoBreve(casa.indirizzo),
      per: casa.perLa?.id ?? "",
      modulo,
      sostituisce,
      inviataPrima: prima?.inviata ?? null,
      scelte: sostituisce === null ? lePossibili(casa, oggi) : prima ? [prima.scelta] : [],
      inviata: mandata(casa, modulo, oggi),
    },
    { headers: NIENTE_CACHE },
  );
}
type Pagina = Awaited<ReturnType<typeof loader>>["data"];

export default function Contabile() {
  const pagina = useLoaderData<typeof loader>();
  return (
    <TelaioDeiClienti chi={pagina.telaio} sezione="casa">
      <TornaIndietro a={pagina.torna} testo="La casa" />
      {/* «key»: un'altra contabile comincia da capo. */}
      {pagina.inviata ? <Inviata pagina={pagina} inviata={pagina.inviata} /> : <DaMandare key={pagina.modulo} pagina={pagina} />}
    </TelaioDeiClienti>
  );
}

function Inviata({ pagina, inviata }: { pagina: Pagina; inviata: NonNullable<Pagina["inviata"]> }) {
  return (
    <>
      <Titolo titolo={inviata.titolo} sotto={pagina.indirizzo} />
      <div className={cartaDelModulo}>
        <Conferma testo={inviata.testo} />
        <p className="text-base wrap-anywhere">
          <ConIlNumero testo={unita(inviata.poi)} telefono={pagina.telefono} />
        </p>
        <div className={filaDelFoglio}>
          <Link to={pagina.torna} className={`${principaleNelFoglio} ${comeCollegamento}`}>
            Torna alla casa
          </Link>
          <a href={inviata.vedi} target="_blank" rel="noopener" className={`${secondarioNelFoglio} ${comeCollegamento}`}>
            Vedi la contabile
          </a>
        </div>
      </div>
    </>
  );
}
const Titolo = ({ titolo, sotto }: { titolo: string; sotto: string }) => (
  <div className="flex flex-col gap-1">
    <h1 className="text-titolo wrap-anywhere">{titolo}</h1>
    <p className="text-base text-testo-secondario wrap-anywhere">{unita(sotto)}</p>
  </div>
);

// «buono»: quello che si guarda e che parte. L'indirizzo per guardarlo vale solo in questa pagina.
type Scelto = { stato: "nessuno" } | { stato: "buono"; file: File; url: string } | { stato: "rifiutato"; testo: string };
const rifiutato = (no: Rifiuto | "non-si-legge"): Scelto => ({ stato: "rifiutato", testo: no === "non-si-legge" ? NON_SI_LEGGE : rifiutoPerChiAbita(no) });
type Esito = { esito: "incerto" } | { esito: "no"; testo: string };
const inMegabyte = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 });
const pesoDi = (byte: number) => (byte < 100_000 ? `${String(Math.max(1, Math.round(byte / 1000)))} KB` : `${inMegabyte.format(byte / 1_000_000)} MB`);
const NON_ARRIVATA = "La contabile non è arrivata: la rete si è interrotta. Il file è ancora qui: premi di nuovo.";
const NON_RIUSCITA = "La contabile non è partita. Ricarica la pagina e riprova; puoi anche farne a meno.";

function DaMandare({ pagina }: { pagina: Pagina }) {
  const { scelte, sostituisce } = pagina;
  const [scelto, setScelto] = useState<Scelto>({ stato: "nessuno" });
  const [percento, setPercento] = useState<number | null>(null);
  const [esito, setEsito] = useState<Esito | null>(null);
  const [controllo, daCapo] = useControllo(esito);
  const { revalidate } = useRevalidator();
  // Uno solo, e il più vecchio, è già scelto; se il bonifico può essere andato a persone diverse lo dice chi l'ha fatto.
  const unoSolo = new Set(scelte.map((s) => s.aId)).size === 1;
  const [quale, setQuale] = useState<string | null>(null);
  const mesi = scelte.find((s) => s.valore === quale) ?? (unoSolo ? scelte[0] : undefined);
  const conJavaScript = useConJavaScript();

  const invio = useRef<XMLHttpRequest>(null);
  const campo = useRef<HTMLInputElement>(null);
  const ultimo = useRef(0);
  const scegli = useCallback(async (file: File | undefined) => {
    // Chi chiude la finestra senza scegliere tiene quello di prima.
    if (!file) return;
    const questo = ++ultimo.current;
    const no = await cheNonVa(file);
    if (questo !== ultimo.current) return;
    setEsito(null);
    // Si guarda come PDF, qualunque cosa dica il file di sé.
    setScelto(no ? rifiutato(no) : { stato: "buono", file, url: URL.createObjectURL(new Blob([file], { type: "application/pdf" })) });
  }, []);
  useEffect(() => {
    // Scelto prima che la pagina avesse JavaScript.
    void scegli(campo.current?.files?.[0]);
    return () => {
      invio.current?.abort();
      invio.current = null;
    };
  }, [scegli]);
  const url = scelto.stato === "buono" ? scelto.url : null;
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const inCorso = percento !== null || controllo === "controllo";
  const troppoPresto = useIlTempoDiVederla(scelto);
  const manda = async (evento: { preventDefault: () => void; timeStamp: number }) => {
    evento.preventDefault();
    if (scelto.stato !== "buono" || !mesi || inCorso || invio.current || troppoPresto(evento)) return;
    daCapo();
    setEsito(null);
    setPercento(0);
    const parte = new XMLHttpRequest();
    invio.current = parte;
    const { file } = scelto;
    const finito = (nuovo: Esito | null) => {
      invio.current = null;
      setPercento(null);
      setEsito(nuovo);
    };
    // Dopo averlo scelto può essere stato cancellato o cambiato: spedito così sembrerebbe la rete, e premere di nuovo non servirebbe mai.
    const no = await cheNonVa(file);
    // Intanto ha lasciato la pagina: non parte più niente.
    if (invio.current !== parte) return;
    if (no) {
      finito(null);
      setScelto(rifiutato(no));
      return;
    }
    const dove = new URLSearchParams({ modulo: pagina.modulo, per: pagina.per, a: mesi.aId, mesi: mesi.mesi.join(","), ...(sostituisce !== null && { sostituisce }) });
    spedisci(parte, file, `/casa/${pagina.casaId}/contabile/file?${dove.toString()}`, {
      partito: setPercento,
      caduta() {
        finito({ esito: "incerto" });
      },
      risposta(testo, stato) {
        const { rifiuto, perche } = rispostaDi<{ rifiuto: string; perche: string }>(testo);
        if (rifiuto) {
          finito(null);
          setScelto({ stato: "rifiutato", testo: rifiuto });
          return;
        }
        // La conferma la dà la pagina riletta, dal database: fino ad allora il pulsante resta spento.
        if (stato === 200 || perche) {
          void revalidate().then(() => {
            finito(perche ? { esito: "no", testo: perche } : null);
          });
          return;
        }
        finito(stato >= 500 ? { esito: "incerto" } : { esito: "no", testo: NON_RIUSCITA });
      },
    });
  };

  const errore = inCorso ? null : controllo === "non-registrato" ? NON_ARRIVATA : esito?.esito === "no" ? esito.testo : null;
  const corpo = useFuocoSullErrore<HTMLDivElement>(errore ?? (scelto.stato === "rifiutato" ? scelto : null));
  const riquadro = errore && (
    <p id="invio-esito" role="alert" tabIndex={-1} data-fuoco-errore="" className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-testo outline-offset-2 wrap-anywhere">
      <ConIlNumero testo={unita(errore)} telefono={pagina.telefono} />
    </p>
  );
  const primo = scelte[0];
  if (!primo) {
    return (
      <>
        <Titolo titolo="Contabile del bonifico" sotto={pagina.indirizzo} />
        <div ref={corpo} className={cartaDelModulo}>
          {riquadro ?? <p className="text-base">{sostituisce === null ? "Adesso non c'è nessun canone per cui mandare una contabile." : "Questa contabile non si può sostituire: non aspetta più una conferma."} Non devi fare nulla.</p>}
          <Link to={pagina.torna} className={`${principaleNelFoglio} ${comeCollegamento}`}>
            Torna alla casa
          </Link>
        </div>
      </>
    );
  }
  const a = mesi?.a ?? (unoSolo ? primo.a : null);
  const pulsante = sostituisce !== null ? "Sostituisci la contabile" : a && (mesi ?? primo).daSolo ? `Invia a ${a}` : "Invia la contabile";
  const soloUna = scelte.length === 1;
  const perche = scelto.stato !== "buono" ? null : mesi ? null : "Scegli per quale canone è il bonifico.";
  const chiLaApre = a ?? "chi riceve il bonifico";
  return (
    <>
      <Titolo titolo={sostituisce !== null ? `Sostituisci la contabile ${primo.di}` : soloUna ? `Contabile ${primo.di}` : "Contabile del bonifico"} sotto={[pagina.indirizzo, soloUna ? primo.cifra : null].filter(Boolean).join(" · ")} />
      <div ref={corpo} className={cartaDelModulo}>
        <form onSubmit={(evento) => void manda(evento)} className="flex min-w-0 flex-col gap-6">
          <p className="text-base wrap-anywhere">
            {sostituisce !== null
              ? `Quella nuova prende il posto di quella inviata ${pagina.inviataPrima ?? ""}: ${chiLaApre} vede solo quella nuova, senza un altro messaggio. Quella di prima la apri solo tu, e ƎE.`
              : `${conIlPunto(`È il documento con cui la banca dice che hai fatto il bonifico${a ? ` a ${a}` : ""}`)} Se vuoi mandarla, aiuta a riconoscere i soldi quando arrivano.`}
          </p>
          {!soloUna && <PerQualeCanone scelte={scelte} scelta={mesi} scegli={setQuale} fermo={inCorso} conIlNome={!unoSolo} />}
          <IlFile scelto={scelto} campo={campo} scegli={scegli} fermo={inCorso} />
          <p className="text-secondario text-testo-secondario wrap-anywhere">
            {scelto.stato !== "buono" && `Non parte niente finché non premi «${pulsante}». `}
            {`La possono aprire solo ${chiLaApre}, ƎE e tu. Chi abita con te e gli altri proprietari leggono solo che l'hai mandata.`}
          </p>
          {scelto.stato === "buono" && (
            <div className="flex flex-col gap-3">
              {percento !== null && <QuantoEPartito percento={percento} />}
              {controllo === "controllo" ? (
                <Controllo cosa="la contabile è arrivata" />
              ) : (
                <div className={filaDelFoglio}>
                  <PulsanteConPerche id="invia" testo={pulsante} perche={perche} occupato={inCorso} />
                </div>
              )}
            </div>
          )}
          {riquadro}
          {!conJavaScript && (
            <noscript>
              <p className="text-base">Per mandare la contabile serve JavaScript, che in questo browser è spento. Puoi farne a meno: il canone si conferma lo stesso quando i soldi arrivano sul conto.</p>
            </noscript>
          )}
        </form>
      </div>
    </>
  );
}

function PerQualeCanone({ scelte, scelta: questa, scegli, fermo, conIlNome }: { scelte: SceltaDeiMesi[]; scelta: SceltaDeiMesi | undefined; scegli: (valore: string) => void; fermo: boolean; conIlNome: boolean }) {
  return (
    <fieldset disabled={fermo} className="flex min-w-0 flex-col gap-1">
      <legend className="pb-1 text-sezione">Per quale canone è il bonifico?</legend>
      {scelte.map((s) => (
        <label key={s.valore} className={scelta}>
          <input
            type="radio"
            name="canone"
            value={s.valore}
            checked={questa?.valore === s.valore}
            onChange={() => {
              scegli(s.valore);
            }}
            className={pallino}
          />
          <span className="min-w-0 first-letter:uppercase wrap-anywhere">
            {unita([s.nome, s.cifra, conIlNome ? `a ${s.a}` : null].filter(Boolean).join(" · "))}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

// Il campo vero resta quello del browser, con la sua tastiera: si vede il suo pulsante. Un file scelto si può guardare prima che parta: è
// facile prendere quello sbagliato (DESIGN.md, «Organizzazione»).
function IlFile({ scelto, campo, scegli, fermo }: { scelto: Scelto; campo: React.RefObject<HTMLInputElement | null>; scegli: (file: File | undefined) => unknown; fermo: boolean }) {
  const buono = scelto.stato === "buono";
  return (
    <div className={`flex min-w-0 flex-col gap-3 rounded-interno bg-tenue p-4 ${buono ? "border border-linea" : "items-center border border-dashed border-contorno py-8 text-center"}`}>
      {buono && (
        <div className="flex items-start gap-3">
          <Icona nome="documenti" className="mt-0.5 size-6 shrink-0 text-testo-secondario" />
          <p className="flex min-w-0 flex-col text-base">
            <span className="font-forte wrap-anywhere">{scelto.file.name}</span>
            <span className="text-secondario text-testo-secondario tabular-nums">PDF, {pesoDi(scelto.file.size)}</span>
          </p>
        </div>
      )}
      {scelto.stato === "rifiutato" && <Riquadro id="file-esito" testo={scelto.testo} />}
      <div className={buono ? filaDelFoglio : "flex w-full max-w-xs flex-col"}>
        {buono && (
          <a href={scelto.url} target="_blank" rel="noopener" className={`${secondarioNelFoglio} ${comeCollegamento}`}>
            Guarda il file
          </a>
        )}
        <input
          ref={campo}
          id="file"
          type="file"
          accept="application/pdf,.pdf"
          disabled={fermo}
          aria-describedby={scelto.stato === "rifiutato" ? "file-esito file-aiuto" : "file-aiuto"}
          // Si può riscegliere lo stesso file: se il campo lo tiene ancora, il browser non dice niente.
          onClick={(evento) => {
            evento.currentTarget.value = "";
          }}
          onChange={(evento) => {
            void scegli(evento.target.files?.[0]);
          }}
          className="peer sr-only"
        />
        <label
          htmlFor="file"
          className={`${buono ? secondarioNelFoglio : principaleNelFoglio} ${comeCollegamento} cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-disabled:cursor-default peer-disabled:opacity-60`}
        >
          {buono ? "Cambia file" : scelto.stato === "rifiutato" ? "Scegli un altro file" : "Scegli il file"}
        </label>
      </div>
      <p id="file-aiuto" className={`text-secondario text-testo-secondario ${buono ? "sr-only" : ""}`}>
        Un PDF fino a 20 pagine. Al massimo 20&nbsp;MB.
      </p>
    </div>
  );
}
