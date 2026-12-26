import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useActionData, useFetcher, useLocation, useSearchParams } from "react-router";
import { comeCollegamento, Conferma, filaDelFoglio, fuocoLibero, PulsanteConPerche, secondarioNelFoglio } from "../componenti.tsx";
import { euro, importoScritto, leggiImporto, unita } from "../lavoro/importi.ts";
import { Controllo, useConJavaScript, useControllo } from "../lavoro/una-volta-sola.tsx";
import { QUANTO, troppo, type RicevutoInPagina } from "./arrivo.ts";
import type { CasaInPagina } from "./casa.ts";
import { collegamento, ConIlNumero } from "./chiama.tsx";
import { PartePoi, SENZA_RETE, useFraPoco, useInRete } from "./ricevuto.tsx";

// «Ricevuto» e «È arrivato di meno» di chi riceve il canone sul suo conto (pezzo 7, sessione 7e; DESIGN.md, «Testi e forme dell'agente
// nella sessione 7e»). Il tocco non manda niente: prima, se serve, «Questi sono altri soldi?», poi gli 8 secondi di «Annulla». Parte
// ciò che si leggeva al tocco: se intanto è cambiato, il server non registra e dice perché. Ciò che è registrato si legge sempre dal
// database («registrati», con il numero del modulo), mai da ciò che è partito.

type Esito = { esito: string; affitto?: string; modulo?: string; perche?: string; chiesti?: string[] };
type Invio = { mese: string; incarico: string; modulo: string; importo: string | null; visti: string[] };

// Uno per la pagina: la parte del mese sparisce quando il mese è confermato, ma che cosa è successo si deve leggere lo stesso.
export function useArrivo(casa: CasaInPagina) {
  const invio = useFetcher<Esito>();
  const senzaJavaScript = useActionData<Esito>();
  const [controllo, daCapo] = useControllo(invio.data);
  const [ultimo, setUltimo] = useState<{ modulo: string; affitto: string; inAlto: boolean } | null>(null);
  // Al tocco dopo, la risposta di prima non vale più.
  const [letta, setLetta] = useState<Esito | undefined>(undefined);
  const risposta = invio.data ?? (senzaJavaScript?.affitto ? senzaJavaScript : undefined);
  const occupato = invio.state !== "idle";
  const nuova = occupato || risposta === letta ? undefined : risposta;
  const modulo = ultimo?.modulo ?? senzaJavaScript?.modulo;
  const registrato = occupato || controllo === "controllo" ? undefined : casa.registrati.find((r) => r.id === modulo);
  return {
    occupato,
    controllo,
    registrato,
    affitto: ultimo?.affitto ?? senzaJavaScript?.affitto ?? null,
    // Dove si è premuto, lì si legge com'è andata.
    inAlto: ultimo?.inAlto ?? true,
    chiesti: nuova?.esito === "altri-soldi" ? (nuova.chiesti ?? []) : null,
    // «Gli stessi soldi?» si chiede al suo posto; per il resto, perché no.
    perche: registrato || nuova?.esito === "altri-soldi" ? null : controllo === "non-registrato" ? NON_ARRIVATO : (nuova?.perche ?? null),
    Modulo: invio.Form,
    dimentica() {
      daCapo();
      setLetta(risposta);
    },
    manda(r: RicevutoInPagina, { importo, visti, ...parte }: Invio) {
      daCapo();
      setLetta(risposta);
      setUltimo({ modulo: parte.modulo, affitto: r.affitto, inAlto: r.daFare });
      void invio.submit({ intento: "arrivato", affitto: r.affitto, per: r.per, ...parte, visti: visti.join(","), ...(importo !== null && { importo }) }, { method: "post" });
    },
    // Senza gli 8 secondi: la domanda aperta prima che la pagina avesse JavaScript.
    parte(r: RicevutoInPagina, modulo: string) {
      daCapo();
      setLetta(risposta);
      setUltimo({ modulo, affitto: r.affitto, inAlto: r.daFare });
    },
  };
}
type Arrivo = ReturnType<typeof useArrivo>;
const NON_ARRIVATO = "Non è registrato: la rete si è interrotta prima che arrivasse. Ricontrolla e premi di nuovo.";

// Com'è andata: la conferma con ciò che il database ha scritto, o perché no. Il fuoco ci va da sé, se nessuno intanto è andato altrove.
export function ComeEAndata({ arrivo, telefono }: { arrivo: Arrivo; telefono: string | null }) {
  const { registrato, perche } = arrivo;
  if (registrato) return <Conferma testo={unita(registrato.testo)} seLibero />;
  return perche && <Perche key={perche} testo={perche} telefono={telefono} />;
}
function Perche({ testo, telefono }: { testo: string; telefono: string | null }) {
  const riquadro = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (fuocoLibero(riquadro.current)) riquadro.current?.focus();
  }, []);
  return (
    <p ref={riquadro} role="alert" tabIndex={-1} className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-testo outline-offset-2 wrap-anywhere">
      <ConIlNumero testo={unita(testo)} telefono={telefono} />
    </p>
  );
}

const centesimiDi = (scritto: string) => {
  const letto = leggiImporto(scritto);
  return "centesimi" in letto ? letto.centesimi : null;
};
const chiave = (r: RicevutoInPagina) => `${r.affitto}/${r.mese}`;

export function RicevutoSulConto({ r, arrivo, principale, telefono }: { r: RicevutoInPagina; arrivo: Arrivo; principale: boolean; telefono: string | null }) {
  const [parametri] = useSearchParams();
  const conJavaScript = useConJavaScript();
  const inRete = useInRete();
  // Il numero resta quello finché non è registrato: chi riprova dopo una rete caduta non scrive gli stessi soldi due volte.
  const [modulo, setModulo] = useState(r.modulo);
  if (arrivo.registrato?.id === modulo) setModulo(r.modulo);
  const [meno, setMeno] = useState(parametri.get("meno") === chiave(r));
  const [scritta, setScritta] = useState(parametri.get("importo") ?? "");
  const [passo, setPasso] = useState<{ chiede: boolean; invio: Invio } | null>(null);
  const [partito, setPartito] = useState<Invio | null>(null);
  // Un altro mese, o un'altra cifra: ciò che era scritto non vale più. Ciò che sta già partendo sì, e decide il server.
  const [visto, setVisto] = useState(r.mese);
  if (visto !== r.mese) {
    setVisto(r.mese);
    setMeno(false);
    setScritta("");
  }

  const miei = arrivo.affitto === r.affitto;
  const { occupato } = arrivo;
  const forse = (importo: number | null, chiesti: readonly string[] = []) => r.scritti.filter((s) => s.sempre || s.importo === importo || chiesti.includes(s.id));
  // Il server può aver trovato soldi scritti mentre la pagina era aperta: la domanda torna, con quelli.
  const chiesti = miei && partito ? arrivo.chiesti : null;
  const daRispondere = passo?.chiede ? passo.invio : chiesti ? partito : null;
  const attesa = passo !== null && !passo.chiede;
  const momento = attesa ? "attesa" : miei && arrivo.controllo === "controllo" ? "controllo" : daRispondere ? "domanda" : meno ? "meno" : "pulsante";

  const tocca = (importo: string | null) => {
    if (occupato || !inRete) return;
    arrivo.dimentica();
    const invio = { mese: r.mese, incarico: r.incarico, modulo, importo, visti: [] };
    setPasso({ chiede: forse(importo === null ? r.manca : centesimiDi(importo)).length > 0, invio });
  };
  useFraPoco(attesa, () => {
    setPasso(null);
    // Se intanto la rete è caduta non è partito niente: il pulsante torna, spento, con il perché.
    if (!passo || !navigator.onLine) return;
    setPartito(passo.invio);
    arrivo.manda(r, passo.invio);
  });

  // Il fuoco segue il passo: la domanda, il campo, «Annulla», e poi di nuovo il pulsante. Mai se intanto la persona è altrove.
  const zona = useRef<HTMLElement>(null);
  const prima = useRef(momento);
  useEffect(() => {
    if (prima.current !== momento && momento !== "controllo" && fuocoLibero(zona.current)) (zona.current?.querySelector<HTMLElement>("[data-fuoco]") ?? zona.current?.querySelector("button"))?.focus();
    prima.current = momento;
  }, [momento]);

  const id = `ricevuto-${r.affitto}`;
  const inCentesimi = centesimiDi(scritta);
  const senzaPulsante = parametri.get("ricevuto") === chiave(r);
  // La domanda «Questi sono altri soldi?» lo dice già.
  const ultimo = momento === "domanda" ? null : r.ultimo;
  const confermaDi = (importo: string | null) => `Confermi ${unita(euro(importo === null ? r.manca : (centesimiDi(importo) ?? 0)))} per ${r.nome}.`;
  return (
    <section ref={zona} aria-labelledby={id} className={`flex flex-col gap-3 ${r.daFare ? "rounded-interno border border-linea bg-tenue p-4" : "border-t border-linea pt-4"}`}>
      <div className="flex flex-col gap-1">
        <h2 id={id} className={`wrap-anywhere ${r.daFare ? "text-sezione" : "text-base font-forte"}`}>
          {unita(r.titolo)}
        </h2>
        <p className="text-base wrap-anywhere">
          <strong className="font-forte whitespace-nowrap tabular-nums">{unita(r.cifra)}</strong>
          {r.da && `, ${r.da}`}
        </p>
        {r.daPrima && <p className="text-base wrap-anywhere">{unita(r.daPrima)}</p>}
      </div>
      {momento === "attesa" ? (
        <PartePoi
          id={`parte-${r.affitto}`}
          cosa={passo ? confermaDi(passo.invio.importo) : ""}
          annulla={() => {
            setPasso(null);
          }}
        />
      ) : momento === "controllo" ? (
        <Controllo cosa="il «Ricevuto» è arrivato" seLibero />
      ) : daRispondere ? (
        <SonoAltriSoldi testi={forse(daRispondere.importo === null ? r.manca : centesimiDi(daRispondere.importo), chiesti ?? []).map((s) => s.testo)}>
          <SiSonoAltri
            rispondi={() => {
              const quelli = forse(daRispondere.importo === null ? r.manca : centesimiDi(daRispondere.importo), chiesti ?? []);
              arrivo.dimentica();
              setPasso({ chiede: false, invio: { ...daRispondere, visti: [...new Set([...quelli.map((s) => s.id), ...(chiesti ?? [])])] } });
            }}
          />
          <button
            type="button"
            className={secondarioNelFoglio}
            onClick={() => {
              arrivo.dimentica();
              setPasso(null);
            }}
          >
            No, sono gli stessi
          </button>
        </SonoAltriSoldi>
      ) : senzaPulsante ? (
        <SenzaJavaScript r={r} arrivo={arrivo} modulo={modulo} importo={null} scritti={forse(r.manca)} testo="Sì, ricevuto">
          <p className="text-base font-forte">Hai visto {unita(r.cifra)} sul conto?</p>
        </SenzaJavaScript>
      ) : momento === "meno" ? (
        !conJavaScript && inCentesimi !== null && inCentesimi > 0 && inCentesimi <= r.manca ? (
          <SenzaJavaScript r={r} arrivo={arrivo} modulo={modulo} importo={scritta} scritti={forse(inCentesimi)} testo={`Conferma ${unita(euro(inCentesimi))}`}>
            <Resto r={r} arrivati={inCentesimi} />
          </SenzaJavaScript>
        ) : (
          <DiMeno
            r={r}
            scritta={scritta}
            scrivi={setScritta}
            occupato={occupato}
            inRete={inRete}
            principale={principale}
            conferma={() => {
              tocca(scritta);
            }}
            chiudi={() => {
              arrivo.dimentica();
              setMeno(false);
              setScritta("");
            }}
          />
        )
      ) : (
        <>
          <p className="text-base">Premi «Ricevuto» solo quando vedi i soldi sul conto.</p>
          <form
            method="get"
            className={filaDelFoglio}
            onSubmit={(evento) => {
              evento.preventDefault();
              tocca(null);
            }}
          >
            <input type="hidden" name="ricevuto" value={chiave(r)} />
            <Come />
            <PulsanteConPerche id={`premi-${r.affitto}`} testo="Ricevuto" perche={inRete ? null : SENZA_RETE} occupato={occupato} secondario={!principale} />
          </form>
          <ApriDiMeno
            r={r}
            apri={() => {
              arrivo.dimentica();
              setMeno(true);
            }}
          />
        </>
      )}
      {(ultimo ?? r.altri) && (
        <div className="flex flex-col gap-1 text-secondario text-testo-secondario wrap-anywhere">
          {ultimo && <p>{unita(ultimo)}</p>}
          {r.altri && <p>{unita(r.altri)}</p>}
        </div>
      )}
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer items-center self-start text-base font-forte text-rame underline underline-offset-4">{r.daFare ? "Non li vedi ancora?" : "Se non li vedi, o è arrivato di più"}</summary>
        <div className="flex flex-col gap-2 pb-2 text-base wrap-anywhere">
          <p>
            <ConIlNumero testo={`Se non li vedi ancora non devi fare nulla. ${NIENTE_SOLLECITI(r.inquilini)}`} telefono={telefono} />
          </p>
          <p>
            <ConIlNumero testo="È arrivato di più? Conferma il mese e chiama ƎE." telefono={telefono} />
          </p>
        </div>
      </details>
    </section>
  );
}
const NIENTE_SOLLECITI = (inquilini: string) => `Connetto non manda solleciti: se serve, è ƎE a sentire ${inquilini || "chi abita la casa"}.`;

// Chi vede la casa in due modi (?come=) resta in quello.
function Come() {
  const [parametri] = useSearchParams();
  const come = parametri.get("come");
  return come && <input type="hidden" name="come" value={come} />;
}
function useIndirizzo(altro: Record<string, string> = {}) {
  const { pathname } = useLocation();
  const [parametri] = useSearchParams();
  const come = parametri.get("come");
  return { pathname, search: new URLSearchParams({ ...(come && { come }), ...altro }).toString() };
}

function ApriDiMeno({ r, apri }: { r: RicevutoInPagina; apri: () => void }) {
  const a = useIndirizzo({ meno: chiave(r) });
  return (
    <Link
      to={a}
      className={collegamento}
      onClick={(evento) => {
        evento.preventDefault();
        apri();
      }}
    >
      È arrivato di meno
    </Link>
  );
}

// La domanda compare dove c'era «Ricevuto»: il secondo di due tocchi veloci cadrebbe qui, e risponderebbe prima che si legga. Per un momento
// il pulsante non ascolta, e ogni tocco che non ascolta fa ripartire l'attesa: tre tocchi in fila non rispondono più di due (sessione 7f).
// Non si spegne: spento vorrebbe un perché (DESIGN.md, «Pulsanti spenti «con il perché»»), e non si raggiungerebbe con Tab. Conta quando la
// persona ha toccato, non quando il telefono se ne accorge. «No, sono gli stessi» risponde sempre: non registra niente.
const IL_TEMPO_DI_VEDERLA = 700;
function SiSonoAltri({ rispondi }: { rispondi: () => void }) {
  const daQuando = useRef(0);
  useEffect(() => {
    daQuando.current = performance.now();
  }, []);
  return (
    <button
      type="button"
      className={secondarioNelFoglio}
      onClick={(evento) => {
        if (evento.timeStamp - daQuando.current < IL_TEMPO_DI_VEDERLA) daQuando.current = evento.timeStamp;
        else rispondi();
      }}
    >
      Sì, sono altri
    </button>
  );
}

// «Questi sono altri soldi?» con ciò che è già scritto. I due pulsanti sono uguali: nessuna delle due risposte è quella giusta per tutti.
function SonoAltriSoldi({ testi, children }: { testi: string[]; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby="altri-soldi" className="flex flex-col gap-3 rounded-interno bg-ambra-fondo px-4 py-3">
      <div role="alert" className="flex flex-col gap-1 text-base wrap-anywhere">
        {testi.map((t, n) => (
          <p key={`${String(n)}-${t}`}>{unita(t)}</p>
        ))}
        <p id="altri-soldi" tabIndex={-1} data-fuoco="" className="font-forte outline-offset-2">
          Questi sono altri soldi?
        </p>
      </div>
      <div className={filaDelFoglio}>{children}</div>
    </div>
  );
}

const Resto = ({ r, arrivati }: { r: RicevutoInPagina; arrivati: number }) => (
  <dl className="flex flex-col text-base">
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-linea-leggera py-2">
      <dt className="text-testo-secondario">Arrivati adesso</dt> <dd className="whitespace-nowrap tabular-nums">{unita(euro(arrivati))}</dd>
    </div>
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 font-forte">
      <dt>Per {r.nome} mancano ancora</dt> <dd className="whitespace-nowrap tabular-nums">{unita(euro(r.manca - arrivati))}</dd>
    </div>
  </dl>
);

// «È arrivato di meno»: la cifra, e quanto manca ancora prima di confermare. Senza JavaScript si legge con «Continua», che resta acceso:
// spento, non si riaccenderebbe scrivendo la cifra giusta.
function DiMeno({ r, scritta, scrivi, occupato, inRete, principale, conferma, chiudi }: { r: RicevutoInPagina; scritta: string; scrivi: (s: string) => void; occupato: boolean; inRete: boolean; principale: boolean; conferma: () => void; chiudi: () => void }) {
  const conJavaScript = useConJavaScript();
  const indietro = useIndirizzo();
  const importo = centesimiDi(scritta);
  const giusto = importo !== null && importo > 0 && importo <= r.manca;
  const perche = !inRete ? SENZA_RETE : giusto ? null : importo !== null && importo > r.manca ? troppo(r.nome, r.manca) : QUANTO;
  const sbagliato = scritta !== "" && !giusto;
  const id = `cifra-${r.affitto}`;
  return (
    <form
      method="get"
      aria-labelledby={`${id}-domanda`}
      className="flex flex-col gap-3"
      onSubmit={(evento) => {
        evento.preventDefault();
        if (giusto) conferma();
      }}
    >
      <input type="hidden" name="meno" value={chiave(r)} />
      <Come />
      <div className="flex flex-col gap-2">
        <label id={`${id}-domanda`} htmlFor={id} className="text-base font-forte">
          Quanto è arrivato sul conto?
        </label>
        <p id={`${id}-aiuto`} className="text-secondario text-testo-secondario wrap-anywhere">
          Guardala sul conto. {unita(r.delMese)}
        </p>
        <div className="flex items-center gap-3">
          <input
            id={id}
            name="importo"
            data-fuoco=""
            inputMode="decimal"
            autoComplete="off"
            value={scritta}
            disabled={occupato}
            onChange={(evento) => {
              scrivi(evento.target.value);
            }}
            onBlur={() => {
              if (giusto) scrivi(importoScritto(importo));
            }}
            aria-invalid={sbagliato ? true : undefined}
            aria-describedby={`${id}-aiuto${perche ? ` ${id}-perche` : ""}`}
            className="min-h-16 w-full min-w-0 max-w-xs rounded-interno border border-contorno bg-carta px-4 py-2 text-titolo text-testo tabular-nums aria-invalid:border-ambra"
          />
          <span aria-hidden="true" className="text-titolo text-testo-secondario">
            €
          </span>
        </div>
      </div>
      <div role="status">{giusto && <Resto r={r} arrivati={importo} />}</div>
      {!conJavaScript && sbagliato && (
        <p id={`${id}-perche`} role="alert" className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-testo wrap-anywhere">
          {unita(perche ?? "")}
        </p>
      )}
      {giusto && importo < r.manca && <p className="text-base wrap-anywhere">Il resto si conferma quando arriva. {NIENTE_SOLLECITI(r.inquilini)}</p>}
      <div className={filaDelFoglio}>
        <PulsanteConPerche id={`${id}-perche`} testo={giusto && conJavaScript ? `Conferma ${unita(euro(importo))}` : conJavaScript ? "Conferma" : "Continua"} perche={conJavaScript ? perche : null} occupato={occupato} secondario={!principale} />
        <div className="flex flex-col laterale:flex-1">
          <Link
            to={indietro}
            className={`${secondarioNelFoglio} ${comeCollegamento} laterale:flex-none`}
            onClick={(evento) => {
              evento.preventDefault();
              chiudi();
            }}
          >
            Annulla
          </Link>
        </div>
      </div>
    </form>
  );
}

// Prima che la pagina abbia JavaScript, al posto degli 8 secondi: una domanda sola, con ciò che potrebbe essere già scritto.
function SenzaJavaScript({ r, arrivo, modulo, importo, scritti, testo, children }: { r: RicevutoInPagina; arrivo: Arrivo; modulo: string; importo: string | null; scritti: RicevutoInPagina["scritti"]; testo: string; children: ReactNode }) {
  const indietro = useIndirizzo();
  const nascosti = { intento: "arrivato", affitto: r.affitto, per: r.per, mese: r.mese, incarico: r.incarico, modulo, visti: scritti.map((s) => s.id).join(","), ...(importo !== null && { importo }) };
  return (
    <arrivo.Modulo
      method="post"
      className="flex flex-col gap-3"
      onSubmit={() => {
        arrivo.parte(r, modulo);
      }}
    >
      {children}
      {Object.entries(nascosti).map(([nome, valore]) => (
        <input key={nome} type="hidden" name={nome} value={valore} />
      ))}
      {scritti.length > 0 && (
        <div className="flex flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3 text-base wrap-anywhere">
          {scritti.map((s) => (
            <p key={s.id}>{unita(s.testo)}</p>
          ))}
          <p className="font-forte">Conferma solo se questi sono altri soldi.</p>
        </div>
      )}
      <div className={filaDelFoglio}>
        <PulsanteConPerche id={`domanda-${r.affitto}`} testo={scritti.length > 0 ? "Sì, sono altri soldi" : testo} perche={null} occupato={arrivo.occupato} />
        <Link to={indietro} replace className={`${secondarioNelFoglio} ${comeCollegamento}`}>
          Annulla
        </Link>
      </div>
    </arrivo.Modulo>
  );
}
