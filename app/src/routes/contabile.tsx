import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { data, Link, redirect, useLoaderData, useRevalidator } from "react-router";
import { TornaIndietro } from "../clienti/casa.tsx";
import { ConIlNumero } from "../clienti/chiama.tsx";
import { comeDi, daSostituire, lePossibili, mandata, paginaDellaContabile, type SceltaDeiMesi } from "../clienti/contabile.ts";
import { conIlPunto } from "../clienti/giorni.ts";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { cartaDelModulo, comeCollegamento, Conferma, filaDelFoglio, fuocoLibero, pallino, principaleNelFoglio, PulsanteConPerche, Riquadro, Rotella, scelta, secondarioNelFoglio, useFuocoSullErrore } from "../componenti.tsx";
import { clienteConLeCase, nonTrovata } from "../guardiano/guardiano.server.ts";
import { Icona } from "../icone.tsx";
import { cheCosE, cheNonVa, NON_SI_LEGGE, QuantoEPartito, rispostaDi, ScegliIFile, spedito } from "../lavoro/carica-la-contabile.tsx";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import type { Rifiuto } from "../lavoro/contabile.ts";
import { rifiutoPerChiAbita } from "../lavoro/contabile-di-chi-abita.ts";
import type { ControllaIlFoglio } from "../lavoro/controlla-il-foglio.tsx";
import type { Fogli, Stato } from "../lavoro/fogli.ts";
import { DELLE_FOTO, FOTO_DI_UN_DOCUMENTO } from "../lavoro/foto.ts";
import { unita } from "../lavoro/importi.ts";
import { CaricaComunque, LaCifraInPagina, rifaiOScegli, useInviaConLaCifra, useLaCifra } from "../lavoro/la-cifra-in-pagina.tsx";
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
// quella che si legge è inviata, ma non è questa.
function UnaContabile({ pagina }: { pagina: Pagina }) {
  const [nonPartita, setNonPartita] = useState<string | null>(null);
  return pagina.inviata ? <Inviata pagina={pagina} inviata={pagina.inviata} nonPartita={nonPartita} /> : <DaMandare pagina={pagina} seNonParte={setNonPartita} />;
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

// «buono»: quello che si guarda e che parte. L'indirizzo per guardarlo vale solo in questa pagina. «foto»: il foglio è fotografato, e la parte
// della pagina che lo mostra si scarica solo allora (sessione 7k).
type Scelto = { stato: "nessuno" } | { stato: "buono"; file: File; url: string } | { stato: "apro" } | { stato: "foto"; fogli: Fogli; Controlla: typeof ControllaIlFoglio } | { stato: "rifiutato"; testo: string; nome?: string | null };
const inParole = (no: Rifiuto | "non-si-legge") => (no === "non-si-legge" ? NON_SI_LEGGE : rifiutoPerChiAbita(no));
// «ferma»: una foto non è arrivata; quale, lo si guarda ogni volta, perché le pagine si spostano. «vedi»: il perché è già sotto il pulsante.
type Esito = { esito: "incerto" | "no"; testo: string } | { esito: "ferma" | "vedi" };
const inMegabyte = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 });
const pesoDi = (byte: number) => (byte < 100_000 ? `${String(Math.max(1, Math.round(byte / 1000)))} KB` : `${inMegabyte.format(byte / 1_000_000)} MB`);
const NON_ARRIVATA = "La contabile non è arrivata: la rete si è interrotta. Il file è ancora qui: premi di nuovo.";
const NON_ARRIVATE = "La contabile non è arrivata: la rete si è interrotta. Le foto sono ancora qui: premi di nuovo.";
const NON_UNITE = "Non riusciamo a unire queste foto. Prova con meno foto, o manda il PDF della banca.";
const NON_RIUSCITA = "La contabile non è partita. Ricarica la pagina e riprova; puoi anche farne a meno.";
const UN_ATTIMO_MS = 400;
const ALTRO_FILE = "altro-file";
const UN_PDF_SOLO = "Un PDF alla volta: scegli solo quello di questo bonifico.";
const PAGINA_A_META = "Le foto non si aprono: un pezzo della pagina non è arrivato. Ricarica la pagina e riprova, o manda il PDF della banca.";
const SENZA_FOTO: Stato = { pagine: [], avviso: null, mancano: [], annuncio: "", rileggi: 0, leggo: 0 };
const nessunoAscolta = () => () => undefined;
const senzaFoto = () => SENZA_FOTO;

function DaMandare({ pagina, seNonParte }: { pagina: Pagina; seNonParte: (perche: string | null) => void }) {
  const { scelte, sostituisce } = pagina;
  const [scelto, setScelto] = useState<Scelto>({ stato: "nessuno" });
  const [percento, setPercento] = useState<number | null>(null);
  const [unisco, setUnisco] = useState(false);
  // Il file appena scelto si sta leggendo: se sta in un altro posto, e non sul telefono, ci vuole tempo. Conta solo l'ultima scelta.
  const [leggo, setLeggo] = useState<"no" | "appena" | "da-un-po">("no");
  const [esito, setEsito] = useState<Esito | null>(null);
  const [controllo, daCapo] = useControllo(esito);
  const { revalidate } = useRevalidator();
  // Uno solo, e il più vecchio, è già scelto; se il bonifico può essere andato a persone diverse lo dice chi l'ha fatto.
  const unoSolo = new Set(scelte.map((s) => s.aId)).size === 1;
  const [quale, setQuale] = useState<string | null>(null);
  const mesi = scelte.find((s) => s.valore === quale) ?? (unoSolo ? scelte[0] : undefined);
  const conJavaScript = useConJavaScript();

  const fogli = scelto.stato === "foto" ? scelto.fogli : null;
  const fotografate = useSyncExternalStore(fogli?.ascolta ?? nessunoAscolta, fogli?.adesso ?? senzaFoto, senzaFoto);
  useEffect(() => () => fogli?.chiudi(), [fogli]);
  // Il server dice che qui non c'è più niente da mandare: la pagina riletta dice com'è adesso.
  const { rileggi } = fotografate;
  useEffect(() => {
    if (rileggi > 0) void revalidate();
  }, [rileggi, revalidate]);
  // Le foto non andavano, e non ne è rimasta nessuna: si ricomincia da qui.
  const { avviso } = fotografate;
  const mostrato: Scelto = fogli && fotografate.pagine.length === 0 ? { stato: "rifiutato", testo: avviso?.testo ?? "", nome: avviso?.nome ?? null } : scelto;

  const invio = useRef<AbortController>(null);
  const campo = useRef<HTMLInputElement>(null);
  const ultimo = useRef(0);
  const scegli = useCallback(
    async (file: File[]) => {
      // Chi chiude la finestra senza scegliere tiene quello di prima.
      const [primo] = file;
      if (!primo) return;
      const questo = ++ultimo.current;
      setLeggo("appena");
      const sveglia = setTimeout(() => {
        if (questo === ultimo.current) setLeggo("da-un-po");
      }, UN_ATTIMO_MS);
      const cosa = await Promise.all(file.map(cheCosE));
      // Le foto che ci sono già restano: rifarle costa. Prima di lasciarle si guarda se di quelle nuove ne va almeno una.
      const quiCiSono = fogli !== null && fogli.adesso().pagine.length > 0;
      const nessuna = quiCiSono && cosa.every((c) => c === "foto") && file.length <= FOTO_DI_UN_DOCUMENTO ? await fogli.nessunaVa(file) : null;
      clearTimeout(sveglia);
      if (questo !== ultimo.current) return;
      setLeggo("no");
      const foto = cosa.filter((c) => c === "foto").length;
      const pdf = cosa.filter((c) => c === "pdf").length;
      const no = cosa.findIndex((c) => c !== "foto" && c !== "pdf");
      const perche =
        no >= 0 ? inParole(cosa[no] as Rifiuto | "non-si-legge") : foto > 0 && pdf > 0 ? DELLE_FOTO.mescolati : pdf > 1 ? UN_PDF_SOLO : foto > FOTO_DI_UN_DOCUMENTO ? DELLE_FOTO["troppe-foto"] : nessuna;
      setEsito(null);
      if (perche) {
        // Guardare le foto nuove può durare: se intanto si fa altro si annuncia, e lo schermo resta dov'è.
        if (quiCiSono) fogli.avvisa(perche, nessuna ? file.map((f) => f.name).join(", ") : file[no]?.name, !nessuna || document.activeElement?.id === ALTRO_FILE);
        else setScelto({ stato: "rifiutato", testo: perche });
        return;
      }
      if (foto === 0) {
        // Si guarda come PDF, qualunque cosa dica il file di sé.
        setScelto({ stato: "buono", file: primo, url: URL.createObjectURL(new Blob([primo], { type: "application/pdf" })) });
        return;
      }
      // Quelle di prima si lasciano adesso: di quelle nuove si è già visto che ne va almeno una, e i lavori di prima si aspettano solo un po'.
      fogli?.chiudi();
      setScelto({ stato: "apro" });
      try {
        const { ControllaIlFoglio: Controlla, nuoviFogli } = await import("../lavoro/controlla-il-foglio.tsx");
        if (questo !== ultimo.current) return;
        const nuovi = nuoviFogli(`/casa/${pagina.casaId}/contabile/foto`);
        nuovi.aggiungi(file);
        setScelto({ stato: "foto", fogli: nuovi, Controlla });
      } catch {
        if (questo === ultimo.current) setScelto({ stato: "rifiutato", testo: PAGINA_A_META });
      }
    },
    [fogli, pagina.casaId],
  );
  const aggiungi = async (file: File[]) => {
    if (!fogli || file.length === 0) return;
    const cosa = await fogli.leggendo(Promise.all(file.map(cheCosE)));
    const no = cosa.findIndex((c) => c !== "foto");
    const perche = cosa[no];
    if (!perche || perche === "foto") fogli.aggiungi(file);
    else fogli.avvisa(perche === "pdf" ? DELLE_FOTO.mescolati : inParole(perche), file[no]?.name);
  };
  useEffect(() => {
    // Scelto prima che la pagina avesse JavaScript.
    void scegli([...(campo.current?.files ?? [])]);
  }, []);
  useEffect(
    () => () => {
      ultimo.current = -1;
      invio.current?.abort();
      invio.current = null;
    },
    [],
  );
  const url = scelto.stato === "buono" ? scelto.url : null;
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const inCorso = percento !== null || unisco || controllo === "controllo";
  // Si legge ciò che parte, quando è pronto.
  const pronte = fogli && !fogli.perche() ? fotografate.pagine.flatMap((p) => p.vista?.jpeg ?? []) : [];
  const cifra = useLaCifra(scelto.stato === "buono" ? { tipo: "pdf", file: scelto.file } : pronte.length > 0 ? { tipo: "foto", pagine: pronte } : null, mesi?.bastano ?? [], leggo !== "no" || inCorso);
  const manda = async () => {
    if (!mesi || inCorso || leggo !== "no" || invio.current) return;
    if (mostrato.stato !== "buono" && (mostrato.stato !== "foto" || mostrato.fogli.perche())) return;
    daCapo();
    setEsito(null);
    seNonParte(null);
    const parte = new AbortController();
    invio.current = parte;
    // Intanto ha lasciato la pagina: non parte più niente.
    const eAncoraQui = () => invio.current === parte;
    const finito = (nuovo: Esito | null) => {
      invio.current = null;
      setPercento(null);
      setUnisco(false);
      setEsito(nuovo);
    };
    const dove = new URLSearchParams({ modulo: pagina.modulo, per: pagina.per, a: mesi.aId, mesi: mesi.mesi.join(","), ...(sostituisce !== null && { sostituisce }) });
    const strada = `/casa/${pagina.casaId}/contabile/file?${dove.toString()}`;
    let arrivata: { testo: string; stato: number } | null;
    let nelDubbio = NON_ARRIVATA;
    if (mostrato.stato === "buono") {
      setPercento(0);
      const { file } = mostrato;
      // Dopo averlo scelto può essere stato cancellato o cambiato: spedito così sembrerebbe la rete, e premere di nuovo non servirebbe mai.
      const no = await cheNonVa(file);
      if (!eAncoraQui()) return;
      if (no) {
        finito(null);
        setScelto({ stato: "rifiutato", testo: inParole(no) });
        return;
      }
      arrivata = await spedito(file, strada, parte.signal, setPercento);
    } else {
      setUnisco(true);
      nelDubbio = NON_ARRIVATE;
      const unite = await mostrato.fogli.unisci((numeri) => spedito(null, `${strada}&foto=${numeri.join(",")}`, parte.signal, () => undefined), parte.signal);
      if (!eAncoraQui()) return;
      if (unite === "ferma") {
        // Il perché è accanto alla foto, che può essere molto più su.
        finito({ esito: mostrato.fogli.perche() ? "vedi" : "ferma" });
        return;
      }
      arrivata = unite;
      if (arrivata && arrivata.stato >= 500) nelDubbio = NON_UNITE;
    }
    if (!eAncoraQui()) return;
    if (!arrivata || arrivata.stato >= 500) {
      finito({ esito: "incerto", testo: nelDubbio });
      return;
    }
    const { rifiuto, perche } = rispostaDi<{ rifiuto: string; perche: string }>(arrivata.testo);
    if (rifiuto) {
      // Le foto restano: rifarle costa.
      finito(mostrato.stato === "foto" ? { esito: "no", testo: rifiuto } : null);
      if (mostrato.stato === "buono") setScelto({ stato: "rifiutato", testo: rifiuto });
      return;
    }
    // La conferma la dà la pagina riletta, dal database: fino ad allora il pulsante resta spento.
    if (perche) seNonParte(perche);
    if (arrivata.stato === 200 || arrivata.stato === 404 || perche) await revalidate();
    finito(arrivata.stato === 200 ? null : { esito: "no", testo: perche ?? NON_RIUSCITA });
  };

  // Ciò che si vede cambia anche mentre le foto si preparano o si correggono.
  const { premi, aspetta, zona } = useInviaConLaCifra(cifra, fogli ? fotografate.pagine.map((p) => `${String(p.chiave)} ${String(p.versione)} ${String(p.preparo)}`).join() : (url ?? scelto.stato), manda);

  // Il numero è di adesso. Se intanto è arrivata, o si torna a lavorare sulle pagine, non si dice più: il perché resta accanto alla foto.
  const ferma = fogli?.ferma() ?? -1;
  const siEFermata = esito?.esito === "ferma";
  if (siEFermata && (ferma < 0 || fogli?.perche())) setEsito(null);
  const tante = fotografate.pagine.length > 1;
  const nonPartita = siEFermata ? `${tante ? `La pagina ${String(ferma + 1)}` : "La foto"} non è arrivata, e la contabile non è partita. ${tante ? "Le foto sono ancora qui" : "È ancora qui"}: premi di nuovo.` : null;
  const errore = inCorso ? null : esito && "testo" in esito && (controllo === "non-registrato" || esito.esito === "no") ? esito.testo : nonPartita;
  // Se intanto i canoni sono cambiati la pagina si ridisegna, e il riquadro può essere un altro: il fuoco ci torna.
  const corpo = useFuocoSullErrore<HTMLDivElement>(errore ? `${String(scelte.length)} ${nonPartita ? "" : errore}` : (mostrato.stato === "rifiutato" ? (mostrato === scelto ? scelto : avviso) : null));
  // Il pulsante, spento durante l'invio, aveva perso il fuoco.
  useEffect(() => {
    const invia = esito?.esito === "vedi" ? corpo.current?.querySelector<HTMLElement>("button[type=submit]") : null;
    if (invia && fuocoLibero(invia)) invia.focus();
  }, [esito, corpo]);
  // La pagina si è riletta da sola, e non c'è più niente da mandare: chi non guarda lo schermo deve sentirlo.
  const niente = useRef<HTMLParagraphElement>(null);
  const cEraDaMandare = useRef(scelte.length > 0);
  useEffect(() => {
    if (cEraDaMandare.current && scelte.length === 0) niente.current?.focus();
    cEraDaMandare.current = scelte.length > 0;
  }, [scelte.length]);
  const riquadro = errore && <NonPartita testo={errore} telefono={pagina.telefono} />;
  const primo = scelte[0];
  if (!primo) {
    return (
      <>
        <Titolo titolo="Contabile del bonifico" sotto={pagina.indirizzo} />
        <div ref={corpo} className={cartaDelModulo}>
          {riquadro ?? <p ref={niente} tabIndex={-1} className="text-base outline-offset-4">{sostituisce === null ? "Adesso non c'è nessun canone per cui mandare una contabile." : "Questa contabile non si può sostituire: non aspetta più una conferma."} Non devi fare nulla.</p>}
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
  const daFoto = mostrato.stato === "foto";
  const siPuoInviare = mostrato.stato === "buono" || daFoto;
  const perche = !siPuoInviare ? null : !mesi ? "Scegli per quale canone è il bonifico." : leggo === "da-un-po" ? "Aspetta che il file sia pronto." : (fogli?.perche() ?? null);
  const chiLaApre = a ?? "chi riceve il bonifico";
  return (
    <>
      <Titolo titolo={sostituisce !== null ? `Sostituisci la contabile ${primo.di}` : soloUna ? `Contabile ${primo.di}` : "Contabile del bonifico"} sotto={[pagina.indirizzo, soloUna ? primo.cifra : null].filter(Boolean).join(" · ")} />
      <div ref={corpo} className={cartaDelModulo}>
        <form
          onSubmit={premi}
          // Al computer un file si può anche trascinare. Se non lo si ferma, il browser lo apre al posto della pagina, e le foto si perdono.
          onDragOver={(evento) => {
            evento.preventDefault();
          }}
          onDrop={(evento) => {
            evento.preventDefault();
            const file = [...evento.dataTransfer.files];
            if (!inCorso) void (mostrato.stato === "foto" ? aggiungi(file) : scegli(file));
          }}
          className="flex min-w-0 flex-col gap-6">
          <p className="text-base wrap-anywhere">
            {sostituisce !== null
              ? `Quella nuova prende il posto di quella inviata ${pagina.inviataPrima ?? ""}: ${chiLaApre} vede solo quella nuova, senza un altro messaggio. Quella di prima la apri solo tu, e ƎE.`
              : `${conIlPunto(`È il documento con cui la banca dice che hai fatto il bonifico${a ? ` a ${a}` : ""}`)} Se vuoi mandarla, aiuta a riconoscere i soldi quando arrivano.`}
            {mostrato.stato !== "buono" && !daFoto && " Va bene il PDF della banca, una schermata dell'app o una foto del foglio."}
          </p>
          {!soloUna && <PerQualeCanone scelte={scelte} scelta={mesi} scegli={setQuale} fermo={inCorso} conIlNome={!unoSolo} />}
          {mostrato.stato === "foto" ? <mostrato.Controlla fogli={mostrato.fogli} stato={fotografate} fermo={inCorso} aggiungi={aggiungi} /> : <IlFile scelto={mostrato} leggo={leggo === "da-un-po"} campo={campo} scegli={scegli} fermo={inCorso} />}
          <p className="text-secondario text-testo-secondario first-letter:uppercase wrap-anywhere">
            {mostrato.stato !== "buono" && `${chiLaApre} non vede ${sostituisce !== null ? "quella nuova" : "niente"} finché non premi «${pulsante}». `}
            {`La possono aprire solo ${chiLaApre}, ƎE e tu. Chi abita con te e gli altri proprietari leggono solo che l'hai mandata.`}
          </p>
          {siPuoInviare && (
            <div ref={zona} className="flex flex-col gap-3">
              {/* L'avviso di una foto che non si apre sta in alto, e può non essersi mai visto: da qui partirebbe una contabile con una pagina in meno. */}
              {daFoto && fotografate.mancano.length > 0 && (
                <p className="text-secondario text-ambra wrap-anywhere">
                  {fotografate.mancano.length > 1 ? "Non aggiunte" : "Non aggiunta"}: {fotografate.mancano.join(", ")}. Prima di inviare guarda se manca una pagina.
                </p>
              )}
              <LaCifraInPagina cifra={cifra} parole={{ importo: `l'importo dell'affitto ${(mesi ?? primo).di}${mesi?.cifra ? ` (${mesi.cifra})` : ""}`, chi: [chiLaApre, "ƎE"], foto: daFoto ? fotografate.pagine.length : 0 }} />
              {percento !== null && <QuantoEPartito percento={percento} />}
              {unisco && (
                <p role="status" className="flex items-center gap-3 text-base">
                  <Rotella className="text-rame" />
                  Aspetto le foto e preparo la contabile…
                </p>
              )}
              {controllo === "controllo" ? (
                <Controllo cosa="la contabile è arrivata" />
              ) : (
                <div className={`${filaDelFoglio} laterale:items-start`}>
                  {/* Con l'avviso il primo è un altro file, e «Invia» diventa «Carica comunque». */}
                  {!cifra.avviso && <PulsanteConPerche id="invia" testo={pulsante} perche={perche} occupato={inCorso || aspetta} />}
                  {(daFoto || cifra.avviso) && <ScegliIFile id={ALTRO_FILE} testo={rifaiOScegli(cifra.avviso, daFoto ? fotografate.pagine.length : 0)} accetta={PDF_O_FOTO} piu fermo={inCorso} scegli={scegli} aspetto={`${cifra.avviso ? principaleNelFoglio : secondarioNelFoglio} ${comeCollegamento}`} />}
                  {cifra.avviso && <CaricaComunque fermo={inCorso} premi={premi} />}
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

const PDF_O_FOTO = "application/pdf,.pdf,image/*";
// Un file scelto si può guardare prima che parta: è facile prendere quello sbagliato (DESIGN.md, «Organizzazione»).
function IlFile({ scelto, leggo, campo, scegli, fermo }: { scelto: Scelto; leggo: boolean; campo: React.RefObject<HTMLInputElement | null>; scegli: (file: File[]) => unknown; fermo: boolean }) {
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
      {scelto.stato === "rifiutato" && (
        <>
          <Riquadro id="file-esito" testo={scelto.testo} />
          {scelto.nome && <p className="text-secondario text-testo-secondario wrap-anywhere">{scelto.nome}</p>}
        </>
      )}
      {(leggo || scelto.stato === "apro") && (
        <p role="status" className="flex items-center gap-3 text-base">
          <Rotella className="text-rame" />
          {leggo ? "Apro il file…" : "Apro la foto…"}
        </p>
      )}
      <div className={buono ? filaDelFoglio : "flex w-full max-w-xs flex-col"}>
        {buono && (
          <a href={scelto.url} target="_blank" rel="noopener" className={`${secondarioNelFoglio} ${comeCollegamento}`}>
            Guarda il file
          </a>
        )}
        <ScegliIFile
          id="file"
          campo={campo}
          testo={buono ? "Cambia file" : scelto.stato === "rifiutato" ? "Scegli un altro file" : "Scegli il file o fai una foto"}
          accetta={PDF_O_FOTO}
          piu
          fermo={fermo}
          scegli={scegli}
          aspetto={`${buono ? secondarioNelFoglio : principaleNelFoglio} ${comeCollegamento}`}
          descritto={scelto.stato === "rifiutato" ? "file-esito file-aiuto" : "file-aiuto"}
        />
      </div>
      <p id="file-aiuto" className={`text-secondario text-testo-secondario ${buono ? "sr-only" : ""}`}>
        Un PDF fino a 20 pagine e 20&nbsp;MB, oppure fino a 5 foto. <span className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline">Puoi anche trascinare qui il file.</span>
      </p>
    </div>
  );
}
