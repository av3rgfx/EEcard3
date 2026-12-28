import { useEffect, useRef, useState } from "react";
import { data, Link, redirect, useLoaderData, useRevalidator } from "react-router";
import { TornaIndietro } from "../clienti/casa.tsx";
import { ConIlNumero } from "../clienti/chiama.tsx";
import { comeDi, daSostituire, lePossibili, mandata, nonSiSaSeEQuesta, paginaDellaContabile, type SceltaDeiMesi } from "../clienti/contabile.ts";
import { conIlPunto } from "../clienti/giorni.ts";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { cartaDelModulo, comeCollegamento, Conferma, filaDelFoglio, pallino, principaleNelFoglio, scelta, secondarioNelFoglio, useFuocoSullErrore } from "../componenti.tsx";
import { clienteConLeCase, nonTrovata } from "../guardiano/guardiano.server.ts";
import { NON_SI_LEGGE, rispostaDi } from "../lavoro/carica-la-contabile.tsx";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import type { Rifiuto } from "../lavoro/contabile.ts";
import { rifiutoPerChiAbita } from "../lavoro/contabile-di-chi-abita.ts";
import { unita } from "../lavoro/importi.ts";
import { COMUNQUE } from "../lavoro/la-cifra-in-pagina.tsx";
import { DoveSiPreme, type EsitoDellInvio, IlDocumento, useLaContabile } from "../lavoro/la-contabile-da-mandare.tsx";
import { siStaRegistrando } from "../lavoro/una-volta-sola.server.ts";
import { Controllo, useConJavaScript, useControllo } from "../lavoro/una-volta-sola.tsx";
import type { Route } from "./+types/contabile";

// Mandare la contabile del bonifico (pezzo 7, sessione 7h; disegno 02 di docs/schermate/7-revisione/; DESIGN.md, «Testi e forme dell'agente
// nella sessione 7h» e «7k»): si sceglie il file o si fotografa il foglio, si guarda, e parte solo con «Invia». Facoltativa: chi non lo fa mai non perde niente. Il numero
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
      <UnaContabile key={pagina.modulo} pagina={pagina} />
    </TelaioDeiClienti>
  );
}
// «nonPartita»: perché l'ultimo invio di questa pagina non è partito. La stessa contabile può averla già mandata un'altra scheda, con altre foto:
// quella che si legge è inviata, ma non è questa. Lo stesso se la rete è caduta e non si sa: «inviata» lo dice solo dopo averlo chiesto (sessione 7m).
function UnaContabile({ pagina }: { pagina: Pagina }) {
  const [nonPartita, setNonPartita] = useState<string | null>(null);
  const [esito, setEsito] = useState<EsitoDellInvio | null>(null);
  return pagina.inviata && esito?.esito !== "incerto" ? <Inviata pagina={pagina} inviata={pagina.inviata} nonPartita={nonPartita} /> : <DaMandare pagina={pagina} esito={esito} setEsito={setEsito} seNonParte={setNonPartita} />;
}

function Inviata({ pagina, inviata, nonPartita }: { pagina: Pagina; inviata: NonNullable<Pagina["inviata"]>; nonPartita: string | null }) {
  const corpo = useFuocoSullErrore<HTMLDivElement>(nonPartita);
  return (
    <>
      <Titolo titolo={inviata.titolo} sotto={pagina.indirizzo} />
      <div ref={corpo} className={cartaDelModulo}>
        {nonPartita ? <NonPartita testo={nonPartita} telefono={pagina.telefono} /> : <Conferma testo={inviata.testo} />}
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
const NonPartita = ({ testo, telefono }: { testo: string; telefono: string | null }) => (
  <p id="invio-esito" role="alert" tabIndex={-1} data-fuoco-errore="" className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-testo outline-offset-2 wrap-anywhere">
    <ConIlNumero testo={unita(testo)} telefono={telefono} />
  </p>
);
const Titolo = ({ titolo, sotto }: { titolo: string; sotto: string }) => (
  <div className="flex flex-col gap-1">
    <h1 className="text-titolo wrap-anywhere">{titolo}</h1>
    <p className="text-base text-testo-secondario wrap-anywhere">{unita(sotto)}</p>
  </div>
);

const inParole = (no: Rifiuto | "non-si-legge") => (no === "non-si-legge" ? NON_SI_LEGGE : rifiutoPerChiAbita(no));
const NON_RIUSCITA = "La contabile non è partita. Ricarica la pagina e riprova; puoi anche farne a meno.";

function DaMandare({ pagina, esito, setEsito, seNonParte }: { pagina: Pagina; esito: EsitoDellInvio | null; setEsito: (nuovo: EsitoDellInvio | null) => void; seNonParte: (perche: string | null) => void }) {
  const { scelte, sostituisce } = pagina;
  const [comeEAndata, daCapo] = useControllo(esito);
  // La rete è caduta, e adesso una contabile c'è: finché non si sa se è questa si controlla ancora.
  const ceNEUna = pagina.inviata?.titolo ?? null;
  const controllo = ceNEUna === null ? comeEAndata : "controllo";
  const { revalidate } = useRevalidator();
  // Uno solo, e il più vecchio, è già scelto; se il bonifico può essere andato a persone diverse lo dice chi l'ha fatto. Lo stesso se intanto
  // quel mese è stato pagato: il file già scelto non passa da solo al mese dopo (sessione 7m).
  const unoSolo = new Set(scelte.map((s) => s.aId)).size === 1;
  const [ilPrimo] = useState(scelte[0]?.valore);
  const cambiate = scelte[0]?.valore !== ilPrimo;
  const [quale, setQuale] = useState<string | null>(null);
  const mesi = scelte.find((s) => s.valore === quale) ?? (unoSolo && !cambiate ? scelte[0] : undefined);
  const conJavaScript = useConJavaScript();

  const dove = mesi && new URLSearchParams({ modulo: pagina.modulo, per: pagina.per, a: mesi.aId, mesi: mesi.mesi.join(","), ...(sostituisce !== null && { sostituisce }) });
  const contabile = useLaContabile({
    doveLeFoto: `/casa/${pagina.casaId}/contabile/foto`,
    senzaRimedio: "Questa foto non è arrivata. Ricarica la pagina e riprova; puoi anche farne a meno.",
    strada: dove ? `/casa/${pagina.casaId}/contabile/file?${dove.toString()}` : null,
    attese: mesi?.bastano ?? [],
    inParole,
    esito,
    setEsito,
    controllo,
    parte: () => {
      daCapo();
      seNonParte(null);
    },
    async risposta({ testo, stato }) {
      const { perche } = rispostaDi<{ perche: string }>(testo);
      // La conferma la dà la pagina riletta, dal database: fino ad allora il pulsante resta spento.
      if (perche) seNonParte(perche);
      if (stato === 200 || stato === 404 || perche) await revalidate();
      return stato === 200 ? null : { esito: "no", testo: perche ?? NON_RIUSCITA };
    },
    ridisegnata: String(scelte.length),
  });
  const { rimanda } = contabile;
  useEffect(() => {
    if (ceNEUna === null) return;
    const via = new AbortController();
    void rimanda(via.signal).then((arrivata) => {
      if (via.signal.aborted) return;
      const perche = arrivata && arrivata.stato !== 200 ? rispostaDi<{ perche: string }>(arrivata.testo).perche : undefined;
      seNonParte(arrivata?.stato === 200 ? null : (perche ?? nonSiSaSeEQuesta(ceNEUna)));
      setEsito(null);
    });
    return () => {
      via.abort();
    };
  }, [ceNEUna, rimanda, seNonParte, setEsito]);
  const { mostrato, corpo, errore, daFoto, siPuoInviare } = contabile;
  // La pagina si è riletta da sola, e non c'è più niente da mandare: chi non guarda lo schermo deve sentirlo.
  const niente = useRef<HTMLParagraphElement>(null);
  const cEraDaMandare = useRef(scelte.length > 0);
  useEffect(() => {
    if (cEraDaMandare.current && scelte.length === 0) niente.current?.focus();
    cEraDaMandare.current = scelte.length > 0;
  }, [scelte.length]);
  const riquadro = errore && <NonPartita testo={errore} telefono={pagina.telefono} />;
  const siControlla = controllo === "controllo" ? <Controllo cosa="la contabile è arrivata" /> : null;
  const primo = scelte[0];
  if (!primo) {
    return (
      <>
        <Titolo titolo="Contabile del bonifico" sotto={pagina.indirizzo} />
        <div ref={corpo} className={cartaDelModulo}>
          {/* Se è arrivata, quella di prima non si sostituisce più, o i mesi sono finiti: finché non si sa non si dice (sessione 7m). */}
          {siControlla ?? riquadro ?? <p ref={niente} tabIndex={-1} className="text-base outline-offset-4">{sostituisce === null ? "Adesso non c'è nessun canone per cui mandare una contabile." : "Questa contabile non si può sostituire: non aspetta più una conferma."} Non devi fare nulla.</p>}
          {!siControlla && (
            <Link to={pagina.torna} className={`${principaleNelFoglio} ${comeCollegamento}`}>
              Torna alla casa
            </Link>
          )}
        </div>
      </>
    );
  }
  const a = mesi?.a ?? (unoSolo ? primo.a : null);
  const pulsante = sostituisce !== null ? "Sostituisci la contabile" : a && (mesi ?? primo).daSolo ? `Invia a ${a}` : "Invia la contabile";
  const soloUna = scelte.length === 1 && !cambiate;
  const perche = siPuoInviare && !mesi ? "Scegli per quale canone è il bonifico." : contabile.perche;
  const chiLaApre = a ?? "chi riceve il bonifico";
  return (
    <>
      <Titolo titolo={sostituisce !== null ? `Sostituisci la contabile ${primo.di}` : soloUna ? `Contabile ${primo.di}` : "Contabile del bonifico"} sotto={[pagina.indirizzo, soloUna ? primo.cifra : null].filter(Boolean).join(" · ")} />
      <div ref={corpo} className={cartaDelModulo}>
        <form onSubmit={contabile.premi} {...contabile.trascina} className="flex min-w-0 flex-col gap-6">
          <p className="text-base wrap-anywhere">
            {sostituisce !== null
              ? `Quella nuova prende il posto di quella inviata ${pagina.inviataPrima ?? ""}: ${chiLaApre} vede solo quella nuova, senza un altro messaggio. Quella di prima la apri solo tu, e ƎE.`
              : `${conIlPunto(`È il documento con cui la banca dice che hai fatto il bonifico${a ? ` a ${a}` : ""}`)} Se vuoi mandarla, aiuta a riconoscere i soldi quando arrivano.`}
            {mostrato.stato !== "buono" && !daFoto && " Va bene il PDF della banca, una schermata dell'app o una foto del foglio."}
          </p>
          {!soloUna && <PerQualeCanone scelte={scelte} scelta={mesi} scegli={setQuale} fermo={contabile.inCorso} conIlNome={!unoSolo} />}
          <IlDocumento contabile={contabile} />
          <p className="text-secondario text-testo-secondario first-letter:uppercase wrap-anywhere">
            {mostrato.stato !== "buono" && `${chiLaApre} non vede ${sostituisce !== null ? "quella nuova" : "niente"} finché non premi «${contabile.cifra.avviso ? COMUNQUE : pulsante}». `}
            {`La possono aprire solo ${chiLaApre}, ƎE e tu. Chi abita con te e gli altri proprietari leggono solo che l'hai mandata.`}
          </p>
          {siPuoInviare && (
            <DoveSiPreme
              contabile={contabile}
              parole={{ importo: `l'importo dell'affitto ${(mesi ?? primo).di}${mesi?.cifra ? ` (${mesi.cifra})` : ""}`, chi: [chiLaApre, "ƎE"] }}
              pulsante={pulsante}
              perche={perche}
              controlla={siControlla}
            />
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
