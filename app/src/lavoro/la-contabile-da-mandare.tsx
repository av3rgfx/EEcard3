import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRevalidator } from "react-router";
import { comeCollegamento, filaDelFoglio, fuocoLibero, principaleNelFoglio, PulsanteConPerche, Riquadro, Rotella, secondarioNelFoglio, useFuocoSullErrore } from "../componenti.tsx";
import { Icona } from "../icone.tsx";
import { cheCosE, cheNonVa, QuantoEPartito, rispostaDi, ScegliIFile, spedito } from "./carica-la-contabile.tsx";
import type { Rifiuto } from "./contabile.ts";
import type { ControllaIlFoglio } from "./controlla-il-foglio.tsx";
import type { Fogli, Stato } from "./fogli.ts";
import { DELLE_FOTO, FOTO_DI_UN_DOCUMENTO } from "./foto.ts";
import { CARICATA, CaricaComunque, IL_FILE, type InParole, LaCifraInPagina, rifaiOScegli, useInviaConLaCifra, useLaCifra } from "./la-cifra-in-pagina.tsx";

// La contabile, da quando la si sceglie a quando parte (pezzo 7, sessioni 7h, 7k e 7l): il PDF o le foto, che cosa si vede prima, il controllo della
// cifra, l'invio che aspetta le foto e le unisce, e com'è andata. Di chi la usa sono i testi, dove si manda e che cosa vuol dire la risposta.

// «buono»: quello che si guarda e che parte. L'indirizzo per guardarlo vale solo in questa pagina. «foto»: il foglio è fotografato, e la parte
// della pagina che lo mostra si scarica solo allora (sessione 7k). «unite»: le foto sono già sul server, in un documento solo.
type Scelto = { stato: "nessuno" } | { stato: "buono"; file: File; url: string } | { stato: "apro" } | { stato: "foto"; fogli: Fogli; Controlla: typeof ControllaIlFoglio } | { stato: "unite"; pagine: readonly Blob[] } | { stato: "rifiutato"; testo: string; nome?: string | null };
// «ferma»: una foto non è arrivata; quale, lo si guarda ogni volta, perché le pagine si spostano. «vedi»: il perché è già sotto il pulsante.
export type EsitoDellInvio = { esito: "incerto" | "no"; testo: string } | { esito: "ferma" | "vedi" };
// È già sul server, e aspetta il modulo che la registra. Un'altra scelta la dimentica. «premuta»: non è partita da sola.
export type Caricata = { id: string; avviso: string | null };
const inMegabyte = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 });
const quanteFoto = (quante: number) => (quante === 1 ? "1 pagina" : `${String(quante)} pagine`);
const pesoDi = (byte: number) => (byte < 100_000 ? `${String(Math.max(1, Math.round(byte / 1000)))} KB` : `${inMegabyte.format(byte / 1_000_000)} MB`);
const NON_ARRIVATA = "La contabile non è arrivata: la rete si è interrotta, o qui va troppo piano. Il file è ancora qui: premi di nuovo dove prende meglio.";
const NON_ARRIVATE = "La contabile non è arrivata: la rete si è interrotta, o qui va troppo piano. Le foto sono ancora qui: premi di nuovo dove prende meglio.";
const NON_UNITE = "Non riusciamo a unire queste foto. Prova con meno foto, o manda il PDF della banca.";
const ALTRO_FILE = "altro-file";
const UN_ATTIMO_MS = 400;
const UN_PDF_SOLO = "Un PDF alla volta: scegli solo quello di questo bonifico.";
const PAGINA_A_META = "Le foto non si aprono: un pezzo della pagina non è arrivato. Ricarica la pagina e riprova, o manda il PDF della banca.";
const SENZA_FOTO: Stato = { pagine: [], avviso: null, mancano: [], annuncio: "", rileggi: 0, leggo: 0 };
// Per chiedere di nuovo se è arrivata questa. Oltre, si dice che non si sa.
const RIMANDA_AL_MASSIMO_MS = 20_000;
const nessunoAscolta = () => () => undefined;
const senzaFoto = () => SENZA_FOTO;

type DaDire = {
  doveLeFoto: string;
  // Quando il server non prende una foto, e riprovare non serve.
  senzaRimedio: string;
  // Con ciò che è scelto adesso; vuota se manca ancora qualcosa, e non parte niente.
  strada: string | null;
  attese: readonly number[];
  inParole: (no: Rifiuto | "non-si-legge") => string;
  esito: EsitoDellInvio | null;
  setEsito: (nuovo: EsitoDellInvio | null) => void;
  // Se la rete cade non si sa se è arrivata: chi può chiederlo al server lo chiede, e intanto non si dice niente.
  controllo: "controllo" | "non-registrato" | null;
  parte: () => void;
  // È arrivata al server, e non è un rifiuto del file.
  risposta: (arrivata: { testo: string; stato: number }) => EsitoDellInvio | Caricata | null | Promise<EsitoDellInvio | null>;
  // Cambia quando la pagina si ridisegna sotto un errore: il fuoco ci torna.
  ridisegnata: string;
  // Un PDF parte senza premere, appena si vede che dentro c'è la cifra. Se non si trova, o non si sa quale cercare, decide chi guarda. Mentre parte se ne può scegliere un altro:
  // finché non si registra non è di nessuno.
  daSolo?: boolean;
  // Il documento non cambia più: sta partendo il modulo che lo porta con sé.
  fermo?: boolean;
  // Il numero di una caricata prima che la pagina si ridisegnasse.
  prima?: string;
};
export type LaContabile = ReturnType<typeof useLaContabile>;
// «inParole» resta la stessa: con un'altra si ricomincerebbe.
export function useLaContabile({ doveLeFoto, senzaRimedio, strada, attese, inParole, esito, setEsito, controllo, parte, risposta, ridisegnata, daSolo = false, fermo = false, prima = "" }: DaDire) {
  const [scelto, setScelto] = useState<Scelto>({ stato: "nessuno" });
  const [percento, setPercento] = useState<number | null>(null);
  const [unisco, setUnisco] = useState(false);
  // Il file appena scelto si sta leggendo: se sta in un altro posto, e non sul telefono, ci vuole tempo. Conta solo l'ultima scelta.
  const [leggo, setLeggo] = useState<"no" | "appena" | "da-un-po">("no");
  const [caricata, setCaricata] = useState<(Caricata & { premuta: boolean }) | null>(prima ? { id: prima, avviso: null, premuta: false } : null);

  const fogli = scelto.stato === "foto" ? scelto.fogli : null;
  const fotografate = useSyncExternalStore(fogli?.ascolta ?? nessunoAscolta, fogli?.adesso ?? senzaFoto, senzaFoto);
  useEffect(() => () => fogli?.chiudi(), [fogli]);
  // Il server dice che qui non c'è più niente da mandare: la pagina riletta dice com'è adesso.
  const { revalidate } = useRevalidator();
  const { rileggi } = fotografate;
  useEffect(() => {
    if (rileggi > 0) void revalidate();
  }, [rileggi, revalidate]);
  // Le foto non andavano, e non ne è rimasta nessuna: si ricomincia da qui.
  const { avviso } = fotografate;
  const mostrato: Scelto = fogli && fotografate.pagine.length === 0 ? { stato: "rifiutato", testo: avviso?.testo ?? "", nome: avviso?.nome ?? null } : scelto;

  // Le scelte cominciate, anche solo aprendo la finestra: chi aveva premuto «Invia» ci sta ripensando.
  const [cominciate, setCominciate] = useState(0);
  const comincia = useCallback(() => {
    setCominciate((n) => n + 1);
  }, []);
  const invio = useRef<AbortController>(null);
  // Lo stesso invio di prima, con lo stesso numero: il server confronta i file, e se è già arrivato proprio questo dice di sì senza salvarne un altro.
  const ultimoInvio = useRef<((segnale: AbortSignal) => Promise<{ testo: string; stato: number } | null>) | null>(null);
  const rimanda = useCallback(async (segnale: AbortSignal) => {
    const fine = new AbortController();
    const basta = () => {
      fine.abort();
    };
    segnale.addEventListener("abort", basta);
    const sveglia = setTimeout(basta, RIMANDA_AL_MASSIMO_MS);
    const arrivata = (await ultimoInvio.current?.(fine.signal)) ?? null;
    clearTimeout(sveglia);
    return arrivata;
  }, []);
  const campo = useRef<HTMLInputElement>(null);
  const ultimo = useRef(0);
  const scegli = useCallback(
    async (file: File[]) => {
      // Chi chiude la finestra senza scegliere tiene quello di prima.
      const [primo] = file;
      if (!primo) return;
      const questo = ++ultimo.current;
      comincia();
      setLeggo("appena");
      setCaricata(null);
      // Quello di prima, se è ancora in viaggio, non serve più.
      invio.current?.abort();
      invio.current = null;
      setPercento(null);
      setUnisco(false);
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
        const { ControllaIlFoglio: Controlla, nuoviFogli } = await import("./controlla-il-foglio.tsx");
        if (questo !== ultimo.current) return;
        const nuovi = nuoviFogli(doveLeFoto, senzaRimedio);
        nuovi.aggiungi(file);
        setScelto({ stato: "foto", fogli: nuovi, Controlla });
      } catch {
        if (questo === ultimo.current) setScelto({ stato: "rifiutato", testo: PAGINA_A_META });
      }
    },
    [fogli, doveLeFoto, senzaRimedio, inParole],
  );
  const inCorso = percento !== null || unisco || controllo === "controllo";
  const aggiungi = async (file: File[]) => {
    // Mentre partono sono quelle: una in più non sarebbe stata né contata né letta.
    if (!fogli || inCorso || file.length === 0) return;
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

  // Si legge ciò che parte, quando è pronto.
  const pronte = fogli && !fogli.perche() ? fotografate.pagine.flatMap((p) => p.vista?.jpeg ?? []) : [];
  const diQuesto = useLaCifra(scelto.stato === "buono" ? { tipo: "pdf", file: scelto.file } : scelto.stato === "unite" ? { tipo: "foto", pagine: scelto.pagine } : pronte.length > 0 ? { tipo: "foto", pagine: pronte } : null, attese, leggo !== "no" || inCorso);
  // Mentre arriva un altro file, l'avviso di quello di prima non serve più: al suo posto c'è di nuovo «Invia», che dice di aspettare.
  const cifra = leggo === "da-un-po" && diQuesto.avviso ? { ...diQuesto, stato: null, avviso: null } : diQuesto;
  const manda = async (premuta = true) => {
    if (strada === null || inCorso || leggo !== "no" || invio.current) return;
    if (mostrato.stato !== "buono" && (mostrato.stato !== "foto" || mostrato.fogli.perche())) return;
    parte();
    setEsito(null);
    const questo = new AbortController();
    invio.current = questo;
    // Intanto ha lasciato la pagina: non parte più niente.
    const eAncoraQui = () => invio.current === questo;
    const finito = (nuovo: EsitoDellInvio | null) => {
      invio.current = null;
      setPercento(null);
      setUnisco(false);
      setEsito(nuovo);
    };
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
      ultimoInvio.current = (segnale) => spedito(file, strada, segnale, () => undefined);
      arrivata = await spedito(file, strada, questo.signal, setPercento);
    } else {
      setUnisco(true);
      nelDubbio = NON_ARRIVATE;
      const unite = await mostrato.fogli.unisci((numeri) => {
        ultimoInvio.current = (segnale) => spedito(null, `${strada}${strada.includes("?") ? "&" : "?"}foto=${numeri.join(",")}`, segnale, () => undefined);
        return ultimoInvio.current(questo.signal);
      }, questo.signal);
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
    const { rifiuto } = rispostaDi<{ rifiuto: string }>(arrivata.testo);
    if (rifiuto) {
      // Le foto restano: rifarle costa.
      finito(mostrato.stato === "foto" ? { esito: "no", testo: rifiuto } : null);
      if (mostrato.stato === "buono") setScelto({ stato: "rifiutato", testo: rifiuto });
      return;
    }
    const detto = await risposta(arrivata);
    if (detto && "id" in detto) {
      finito(null);
      setCaricata({ ...detto, premuta });
      if (mostrato.stato === "foto") setScelto({ stato: "unite", pagine: pronte });
    } else finito(detto);
  };

  // Ciò che si vede cambia anche mentre le foto si preparano o si correggono.
  const { premi, aspetta, zona } = useInviaConLaCifra(cifra, `${strada ?? ""} ${String(cominciate)}`, fogli ? fotografate.pagine.map((p) => `${String(p.chiave)} ${String(p.versione)} ${String(p.preparo)}`).join() : (url ?? scelto.stato), manda, caricata !== null);
  const parteDaSolo = daSolo && scelto.stato === "buono" && !caricata && !esito && cifra.stato !== null && !cifra.avviso;
  useEffect(() => {
    if (parteDaSolo && leggo === "no" && cifra.stato !== "leggo") void manda(false);
  }, [parteDaSolo, leggo, cifra.stato]);

  // Il numero è di adesso. Se intanto è arrivata, o si torna a lavorare sulle pagine, non si dice più: il perché resta accanto alla foto.
  const ferma = fogli?.ferma() ?? -1;
  const siEFermata = esito?.esito === "ferma";
  if (siEFermata && (ferma < 0 || fogli?.perche())) setEsito(null);
  const tante = fotografate.pagine.length > 1;
  const nonPartita = siEFermata ? `${tante ? `La pagina ${String(ferma + 1)}` : "La foto"} non è arrivata, e la contabile non è partita. ${tante ? "Le foto sono ancora qui" : "È ancora qui"}: premi di nuovo.` : null;
  const errore = inCorso ? null : esito && "testo" in esito && (controllo === "non-registrato" || esito.esito === "no") ? esito.testo : nonPartita;
  // Se intanto i canoni sono cambiati la pagina si ridisegna, e il riquadro può essere un altro: il fuoco ci torna.
  const corpo = useFuocoSullErrore<HTMLDivElement>(errore ? `${ridisegnata} ${nonPartita ? "" : errore}` : (mostrato.stato === "rifiutato" ? (mostrato === scelto ? scelto : avviso) : null), true);
  // Il pulsante, spento durante l'invio, aveva perso il fuoco.
  useEffect(() => {
    const invia = esito?.esito === "vedi" ? zona.current?.querySelector("button") : null;
    if (invia && fuocoLibero(invia)) invia.focus();
  }, [esito, zona]);
  const sceltaFerma = fermo || (inCorso && !daSolo);
  // Al computer un file si può anche trascinare. Se non lo si ferma, il browser lo apre al posto della pagina, e le foto si perdono.
  const trascina = {
    onDragOver: (evento: React.DragEvent) => {
      evento.preventDefault();
    },
    onDrop: (evento: React.DragEvent) => {
      evento.preventDefault();
      const file = [...evento.dataTransfer.files];
      if (!sceltaFerma) void (mostrato.stato === "foto" ? aggiungi(file) : scegli(file));
    },
  };
  const daFoto = mostrato.stato === "foto";
  // Perché non può ancora partire, di suo: il file si sta leggendo, o c'è una foto da finire.
  const perche = leggo === "da-un-po" ? "Aspetta che il file sia pronto." : (fogli?.perche() ?? null);
  return { mostrato, fotografate, leggo, campo, scegli, comincia, aggiungi, trascina, inCorso, sceltaFerma, percento, unisco, cifra, premi, aspetta, zona, corpo, errore, perche, daFoto, siPuoInviare: mostrato.stato === "buono" || daFoto, caricata, parteDaSolo, rimanda };
}
// Come se non si fosse ancora scelto niente.
export const SENZA_DOCUMENTO = { mostrato: { stato: "nessuno" }, siPuoInviare: false, daFoto: false, caricata: null } satisfies Partial<LaContabile>;

// «campo»: ciò che chi sceglie il file deve sapere in più.
type DelCampo = { descritto: string | null; sbagliato: boolean };
export function IlDocumento({ contabile: { mostrato, fotografate, leggo, campo, scegli, comincia, aggiungi, inCorso, sceltaFerma, caricata }, campo: delCampo }: { contabile: LaContabile; campo?: DelCampo }) {
  if (mostrato.stato === "foto") return <mostrato.Controlla fogli={mostrato.fogli} stato={fotografate} fermo={inCorso} comincia={comincia} aggiungi={aggiungi} />;
  return <IlFile scelto={mostrato} leggo={leggo === "da-un-po"} campo={campo} comincia={comincia} scegli={scegli} fermo={sceltaFerma} giaCaricata={caricata !== null} {...delCampo} />;
}

// Dove si preme: ciò che si deve sapere prima, e i pulsanti. «controlla»: al loro posto, mentre si chiede al server com'è andata.
export function DoveSiPreme({ contabile: { mostrato, fotografate, scegli, comincia, inCorso, sceltaFerma, percento, unisco, cifra, premi, aspetta, zona, daFoto, caricata, parteDaSolo }, parole, pulsante, perche, controlla, fuoriDalModulo = false }: { contabile: LaContabile; parole: Pick<InParole, "importo" | "chi">; pulsante: string; perche: string | null; controlla: React.ReactNode; fuoriDalModulo?: boolean }) {
  const foto = mostrato.stato === "unite" ? mostrato.pagine.length : fotografate.pagine.length;
  // Se il controllo non parte il file di solito è quello giusto: il pulsante forte lo manda. Se no, prima se ne sceglie un altro.
  const forte = cifra.avviso === "non-parte";
  const comunque = cifra.avviso && <CaricaComunque fermo={inCorso} forte={forte} premi={premi} />;
  return (
    <div ref={zona} className="flex flex-col gap-3">
      {/* L'avviso di una foto che non si apre sta in alto, e può non essersi mai visto: da qui partirebbe una contabile con una pagina in meno. */}
      {daFoto && fotografate.mancano.length > 0 && (
        <p className="text-secondario text-ambra wrap-anywhere">
          {fotografate.mancano.length > 1 ? "Non aggiunte" : "Non aggiunta"}: {fotografate.mancano.join(", ")}. Prima di inviare guarda se manca una pagina.
        </p>
      )}
      <LaCifraInPagina cifra={cifra} parole={{ ...parole, foto, partito: caricata !== null }} />
      {percento !== null && <QuantoEPartito percento={percento} />}
      {unisco && (
        <p role="status" className="flex items-center gap-3 text-base">
          <Rotella className="text-rame" />
          Aspetto le foto e preparo la contabile…
        </p>
      )}
      {caricata?.avviso && <Attenzione testo={caricata.avviso} />}
      {caricata && (
        <p id={CARICATA} role="status" tabIndex={-1} className="flex items-center gap-2 text-base outline-offset-4">
          <Icona nome="spunta" spessa className="size-5 shrink-0 text-verde" />
          La contabile è caricata.
        </p>
      )}
      {/* Quando è già caricata resta solo «Cambia file», qui sopra. */}
      {controlla ?? (!parteDaSolo && !caricata && (
        <div className={`${filaDelFoglio} laterale:items-start`}>
          {/* Con l'avviso «Invia» diventa «Carica comunque». Mentre parte non si sceglie da qui: quando arriva questo pulsante sparisce, e il file nuovo non lo
              riceverebbe nessuno. Resta «Cambia file», qui sopra. */}
          {forte && comunque}
          {!cifra.avviso && <PulsanteConPerche id="invia" testo={pulsante} perche={perche} occupato={inCorso || aspetta} {...(fuoriDalModulo && { premi })} />}
          {(daFoto || cifra.avviso) && <ScegliIFile id={ALTRO_FILE} testo={rifaiOScegli(cifra.avviso, foto)} accetta={PDF_O_FOTO} piu fermo={sceltaFerma || inCorso} comincia={comincia} scegli={scegli} aspetto={`${cifra.avviso && !forte ? principaleNelFoglio : secondarioNelFoglio} ${comeCollegamento}`} />}
          {!forte && comunque}
        </div>
      ))}
    </div>
  );
}

// Si può registrare lo stesso.
const Attenzione = ({ testo }: { testo: string }) => (
  <p role="alert" className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-ambra wrap-anywhere">
    {testo}
  </p>
);

const PDF_O_FOTO = "application/pdf,.pdf,image/*";
// Un file scelto si può guardare prima che parta: è facile prendere quello sbagliato (DESIGN.md, «Organizzazione»).
function IlFile({ scelto, leggo, campo, comincia, scegli, fermo, giaCaricata, descritto, sbagliato }: { scelto: Scelto; leggo: boolean; campo: React.RefObject<HTMLInputElement | null>; comincia: () => void; scegli: (file: File[]) => unknown; fermo: boolean; giaCaricata: boolean } & Partial<DelCampo>) {
  const buono = scelto.stato === "buono";
  const ceGia = buono || scelto.stato === "unite";
  return (
    <div className={`flex min-w-0 flex-col gap-3 rounded-interno bg-tenue p-4 ${ceGia ? "border border-linea" : "items-center border border-dashed border-contorno py-8 text-center"}`}>
      {ceGia && (
        <div className="flex items-start gap-3">
          <Icona nome="documenti" className="mt-0.5 size-6 shrink-0 text-testo-secondario" />
          <p className="flex min-w-0 flex-col text-base">
            <span className="font-forte wrap-anywhere">{buono ? scelto.file.name : "Contabile fotografata"}</span>
            <span className="text-secondario text-testo-secondario tabular-nums">{buono ? `PDF, ${pesoDi(scelto.file.size)}` : quanteFoto(scelto.pagine.length)}</span>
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
      <div className={ceGia ? filaDelFoglio : "flex w-full max-w-xs flex-col"}>
        {buono && (
          <a href={scelto.url} target="_blank" rel="noopener" className={`${secondarioNelFoglio} ${comeCollegamento}`}>
            Guarda il file
          </a>
        )}
        <ScegliIFile
          id={IL_FILE}
          campo={campo}
          testo={ceGia || giaCaricata ? "Cambia file" : scelto.stato === "rifiutato" ? "Scegli un altro file" : "Scegli il file o fai una foto"}
          accetta={PDF_O_FOTO}
          piu
          fermo={fermo}
          comincia={comincia}
          scegli={scegli}
          aspetto={`${ceGia || giaCaricata ? secondarioNelFoglio : principaleNelFoglio} ${comeCollegamento}`}
          sbagliato={sbagliato}
          descritto={[scelto.stato === "rifiutato" && "file-esito", "file-aiuto", descritto].filter(Boolean).join(" ")}
        />
      </div>
      <p id="file-aiuto" className={`text-secondario text-testo-secondario ${ceGia ? "sr-only" : ""}`}>
        Un PDF fino a 20 pagine e 20&nbsp;MB, oppure fino a 5 foto. <span className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline">Puoi anche trascinare qui il file.</span>
      </p>
    </div>
  );
}
