import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavigationType, useActionData, useFetcher, useLocation, useNavigationType, useSearchParams } from "react-router";
import { comeCollegamento, Conferma, filaDelFoglio, fuocoLibero, pallino, PulsanteConPerche, scelta, secondarioNelFoglio, useIlTempoDiVederla } from "../componenti.tsx";
import { euro, importoScritto, leggiImporto, unita } from "../lavoro/importi.ts";
import { Controllo, useConJavaScript, useControllo } from "../lavoro/una-volta-sola.tsx";
import { QUANTO, troppo, type RicevutoInPagina } from "./arrivo.ts";
import type { CasaInPagina } from "./casa.ts";
import { collegamento, ConIlNumero } from "./chiama.tsx";
import { conIlPunto } from "./giorni.ts";
import { PartePoi, SENZA_RETE, useFraPoco, useInRete } from "./ricevuto.tsx";

// «Ricevuto» e «È arrivato di meno» di chi riceve il canone sul suo conto (pezzo 7, sessione 7e; DESIGN.md, «Testi e forme dell'agente
// nella sessione 7e»). Il tocco non manda niente: prima, se serve, «Questi sono altri soldi?», poi gli 8 secondi di «Annulla». Parte
// ciò che si leggeva al tocco: se intanto è cambiato, il server non registra e dice perché. Ciò che è registrato si legge sempre dal
// database («registrati», con il numero del modulo), mai da ciò che è partito.

type Esito = { esito: string; affitto?: string; modulo?: string; perche?: string; chiesti?: string[] };
type Invio = { mese: string; incarico: string; modulo: string; importo: string | null; visti: string[]; contabili: string[] };
// «È quello che ho già confermato» (sessione 7h): la contabile che si chiude, e i soldi già confermati che si leggevano.
type Chiusura = { contabile: string; di: string; visti: string[] };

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
    chiudi(r: RicevutoInPagina, { contabile, visti }: Chiusura) {
      daCapo();
      setLetta(risposta);
      setUltimo({ modulo: contabile, affitto: r.affitto, inAlto: r.daFare });
      void invio.submit({ intento: "gia-confermato", affitto: r.affitto, per: r.per, contabile, visti: visti.join(",") }, { method: "post" });
    },
    manda(r: RicevutoInPagina, { importo, visti, contabili, ...parte }: Invio) {
      daCapo();
      setLetta(risposta);
      setUltimo({ modulo: parte.modulo, affitto: r.affitto, inAlto: r.daFare });
      void invio.submit({ intento: "arrivato", affitto: r.affitto, per: r.per, ...parte, visti: visti.join(","), contabili: contabili.join(","), ...(importo !== null && { importo }) }, { method: "post" });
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
  // Lo vede nella scheda della casa (sessione 7f).
  if (registrato) return <Conferma testo={`${unita(registrato.testo)} Lo vede anche ƎE.`} seLibero />;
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
  // Di chi sono i soldi arrivati di meno, se possono essere di un altro (scelta E).
  const [diChi, setDiChi] = useState<string | null>(null);
  const [passo, setPasso] = useState<{ chiede: boolean; invio: Invio } | null>(null);
  const [chiude, setChiude] = useState<Chiusura | null>(null);
  const [partito, setPartito] = useState<Invio | null>(null);
  // I soldi già confermati per cui ha risposto «Sono arrivati altri soldi», prima di «Ricevuto».
  const [altri, setAltri] = useState<string[]>([]);
  // Un altro mese, o un'altra cifra: ciò che era scritto non vale più. Ciò che sta già partendo sì, e decide il server.
  const [visto, setVisto] = useState(r.mese);
  if (visto !== r.mese) {
    setVisto(r.mese);
    setMeno(false);
    setScritta("");
    setDiChi(null);
    setAltri([]);
  }

  const miei = arrivo.affitto === r.affitto;
  const { occupato } = arrivo;
  const forse = (importo: number | null, chiesti: readonly string[] = []) => r.scritti.filter((s) => s.sempre || s.importo === importo || chiesti.includes(s.id));
  // Il server può aver trovato soldi scritti mentre la pagina era aperta: la domanda torna, con quelli.
  const chiesti = miei && partito ? arrivo.chiesti : null;
  const daRispondere = passo?.chiede ? passo.invio : chiesti ? partito : null;
  const attesa = chiude !== null || (passo !== null && !passo.chiede);
  // Prima ancora di «Ricevuto»: la contabile può essere dei soldi che ha già confermato (scelta C).
  const prima = r.primaChiede && parametri.get("altri") !== chiave(r) ? r.scritti.filter((s) => s.sempre && s.confermati && !altri.includes(s.id)) : [];
  const momento = attesa ? "attesa" : miei && arrivo.controllo === "controllo" ? "controllo" : daRispondere ? "domanda" : prima.length > 0 ? "gia" : meno ? "meno" : "pulsante";
  // Dopo «Sono arrivati altri soldi» «Ricevuto» compare dove c'erano le risposte: il secondo tocco di chi preme due volte non lo prende.
  // Senza JavaScript la risposta apre di nuovo la pagina, e vale lo stesso. Così anche da «Le mie case»: «Ricevuto» compare dove c'era la casa
  // toccata. Aperta dall'indirizzo o da un messaggio, il primo tocco conta subito.
  const daUnaPagina = useNavigationType() === NavigationType.Push;
  const troppoPresto = useIlTempoDiVederla(altri, daUnaPagina || parametri.has("altri"));

  const tocca = (importo: string | null) => {
    if (occupato || !inRete) return;
    arrivo.dimentica();
    const suoi = importo === null ? [] : r.contabili.filter((c) => r.seDiAltri === null || c.id === diChi);
    const invio = { mese: r.mese, incarico: r.incarico, modulo, importo, visti: altri, contabili: suoi.map((c) => c.id) };
    setPasso({ chiede: forse(importo === null ? r.manca : centesimiDi(importo)).some((s) => !altri.includes(s.id)), invio });
  };
  useFraPoco(attesa, () => {
    setPasso(null);
    setChiude(null);
    // Se intanto la rete è caduta non è partito niente: il pulsante torna, spento, con il perché.
    if (!navigator.onLine) return;
    if (chiude) {
      arrivo.chiudi(r, chiude);
      return;
    }
    if (!passo) return;
    setPartito(passo.invio);
    arrivo.manda(r, passo.invio);
  });
  const chiudiLa = (visti: RicevutoInPagina["scritti"]) => (contabile: RicevutoInPagina["contabili"][number]) => {
    if (occupato || !inRete) return;
    arrivo.dimentica();
    setPasso(null);
    setPartito(null);
    setChiude({ contabile: contabile.id, di: contabile.di, visti: visti.map((s) => s.id) });
  };

  // Il fuoco segue il passo: la domanda, il campo, «Annulla», e poi di nuovo il pulsante. Mai se intanto la persona è altrove.
  const zona = useRef<HTMLElement>(null);
  const momentoPrima = useRef(momento);
  useEffect(() => {
    if (momentoPrima.current !== momento && momento !== "controllo" && fuocoLibero(zona.current)) (zona.current?.querySelector<HTMLElement>("[data-fuoco]") ?? zona.current?.querySelector("button"))?.focus();
    momentoPrima.current = momento;
  }, [momento]);

  const id = `ricevuto-${r.affitto}`;
  const inCentesimi = centesimiDi(scritta);
  const senzaPulsante = parametri.get("ricevuto") === chiave(r);
  // La domanda «Questi sono altri soldi?» lo dice già.
  const ultimo = momento === "domanda" ? null : r.ultimo;
  // Si parla della contabile, non di altri soldi: anche mentre si chiude.
  const diLoro = momento === "gia" || chiude !== null;
  const confermaDi = (importo: string | null) => `Confermi ${unita(euro(importo === null ? r.manca : (centesimiDi(importo) ?? 0)))} per ${r.nome}.`;
  return (
    <section ref={zona} aria-labelledby={id} className={`flex flex-col gap-3 ${r.daFare ? "rounded-interno border border-linea bg-tenue p-4" : "border-t border-linea pt-4"}`}>
      <div className="flex flex-col gap-1">
        <h2 id={id} className={`wrap-anywhere ${r.daFare ? "text-sezione" : "text-base font-forte"}`}>
          {unita(diLoro ? mandate(r.contabili) : r.titolo)}
        </h2>
        {r.contabili.length > 0 ? (
          r.che && !diLoro && <p className="text-base wrap-anywhere">{unita(r.che)}</p>
        ) : (
          <p className="text-base wrap-anywhere">
            <strong className="font-forte whitespace-nowrap tabular-nums">{unita(r.cifra)}</strong>
            {r.da && `, ${r.da}`}
          </p>
        )}
        {r.daPrima && <p className="text-base wrap-anywhere">{unita(r.daPrima)}</p>}
      </div>
      {momento === "attesa" ? (
        <PartePoi
          id={`parte-${r.affitto}`}
          cosa={chiude ? `Si chiude la contabile di ${conIlPunto(chiude.di)} Non si aggiungono soldi.` : passo ? confermaDi(passo.invio.importo) : ""}
          annulla={() => {
            setPasso(null);
            setChiude(null);
          }}
        />
      ) : momento === "controllo" ? (
        <Controllo cosa="il «Ricevuto» è arrivato" seLibero />
      ) : daRispondere ? (
        <SonoAltriSoldi
          scritti={forse(daRispondere.importo === null ? r.manca : centesimiDi(daRispondere.importo), chiesti ?? []).filter((s) => !altri.includes(s.id))}
          contabili={r.contabili}
          sonoAltri={(quelli) => {
            arrivo.dimentica();
            setPasso({ chiede: false, invio: { ...daRispondere, visti: [...new Set([...daRispondere.visti, ...quelli.map((s) => s.id), ...(chiesti ?? [])])] } });
          }}
          chiudi={chiudiLa}
          annulla={() => {
            arrivo.dimentica();
            setPasso(null);
          }}
        />
      ) : momento === "gia" ? (
        <SonoQuesti
          r={r}
          arrivo={arrivo}
          scritti={prima}
          chiudi={chiudiLa(prima)}
          sonoAltri={() => {
            arrivo.dimentica();
            setAltri(prima.map((s) => s.id));
          }}
        />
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
            diChi={diChi}
            scegliDiChi={setDiChi}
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
          <p className="text-base wrap-anywhere">{r.contabili.length > 0 && `${dicono(r.contabili)} `}Premi «Ricevuto» solo quando vedi i soldi sul conto.</p>
          <form
            method="get"
            className={filaDelFoglio}
            onSubmit={(evento) => {
              evento.preventDefault();
              if (!troppoPresto(evento)) tocca(null);
            }}
          >
            <input type="hidden" name="ricevuto" value={chiave(r)} />
            <CheResta />
            <PulsanteConPerche id={`premi-${r.affitto}`} testo="Ricevuto" perche={inRete ? null : SENZA_RETE} occupato={occupato} secondario={!principale} />
            <LeContabili quali={r.contabili} />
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
      {(ultimo !== null || r.altri !== null || r.dopo.length > 0) && (
        <div className="flex flex-col gap-1 text-secondario text-testo-secondario wrap-anywhere">
          {ultimo && <p>{unita(ultimo)}</p>}
          {r.altri && <p>{unita(r.altri)}</p>}
          {r.dopo.length === 1 && r.dopo[0] ? (
            <p>
              {r.dopo[0].quale} la confermi dopo.{" "}
              <a href={r.dopo[0].vedi} target="_blank" rel="noopener" className={collegamento}>
                Vedi la contabile
              </a>
            </p>
          ) : (
            r.dopo.length > 0 && (
              <>
                <p>Queste contabili le confermi dopo:</p>
                <ul className="flex flex-col items-start">
                  {r.dopo.map((c) => (
                    <li key={c.vedi}>
                      <a href={c.vedi} target="_blank" rel="noopener" className={collegamento}>
                        {c.quale}
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )
          )}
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

// Ciò che resta nell'indirizzo a ogni passo senza JavaScript: chi vede la casa in due modi (?come=) resta in quello, e chi ha risposto «Sono
// arrivati altri soldi» (?altri=) non si sente fare di nuovo la stessa domanda.
function useCheResta(): Record<string, string> {
  const [parametri] = useSearchParams();
  return Object.fromEntries(["come", "altri"].flatMap((nome) => (parametri.get(nome) ? [[nome, parametri.get(nome) ?? ""]] : [])));
}
const CheResta = () => Object.entries(useCheResta()).map(([nome, valore]) => <input key={nome} type="hidden" name={nome} value={valore} />);
// Senza un passo dopo è «Annulla»: torna all'inizio, e anche quella risposta si può dare di nuovo.
function useIndirizzo(passo?: Record<string, string>) {
  const { pathname } = useLocation();
  const { altri, ...come } = useCheResta();
  return { pathname, search: new URLSearchParams({ ...come, ...(passo && altri && { altri }), ...passo }).toString() };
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

// Che cosa dice una contabile, e che cosa no (disegno 08 di docs/schermate/7-revisione/).
const dicono = (contabili: RicevutoInPagina["contabili"]) => {
  const [c, ...altre] = contabili;
  if (!c) return "";
  return altre.length > 0 ? "Le contabili dicono che i bonifici sono partiti, non che sono arrivati." : `La contabile di ${c.di}, inviata ${c.inviata}, dice che il bonifico è partito, non che è arrivato.`;
};
const mandate = (contabili: RicevutoInPagina["contabili"]) => (contabili.length === 1 && contabili[0] ? `${contabili[0].di} ha mandato una contabile ${contabili[0].inviata}` : `Ci sono ${String(contabili.length)} contabili da confermare`);
// Una persona ne ha al più una per lo stesso mese: il giorno serve solo se due hanno lo stesso nome.
const LeContabili = ({ quali }: { quali: RicevutoInPagina["contabili"] }) =>
  quali.map((c) => (
    <a key={c.id} href={c.vedi} target="_blank" rel="noopener" className={`${secondarioNelFoglio} ${comeCollegamento} text-center wrap-anywhere`}>
      {quali.length === 1 ? "Vedi la contabile" : `Vedi la contabile di ${c.di}${quali.filter((x) => x.di === c.di).length > 1 ? `, inviata ${c.inviata}` : ""}`}
    </a>
  ));

// La risposta compare dove c'era altro: per un momento non ascolta. «No, sono gli stessi» e «Annulla» rispondono sempre: non registrano niente.
function Risposta({ testo, rispondi }: { testo: string; rispondi: () => void }) {
  const troppoPresto = useIlTempoDiVederla();
  return (
    <button
      type="button"
      className={secondarioNelFoglio}
      onClick={(evento) => {
        if (!troppoPresto(evento)) rispondi();
      }}
    >
      {testo}
    </button>
  );
}

// «È quello che ho già confermato»: con più contabili si dice quale. Chiude quella, e non aggiunge soldi.
const quelloGiaConfermato = (contabili: RicevutoInPagina["contabili"], c: RicevutoInPagina["contabili"][number]) => (contabili.length > 1 ? `Sì, la contabile di ${c.di}` : "È quello che ho già confermato");
type Scritti = RicevutoInPagina["scritti"];
const conDiChiErano = (s: Scritti[number]) => (s.giaDi ? `${s.testo} Erano della contabile di ${conIlPunto(s.giaDi)}` : s.testo);

// «Questi sono altri soldi?» con ciò che è già scritto. I pulsanti sono uguali: nessuna risposta è quella giusta per tutti. Con una contabile,
// se sono soldi che chi guarda ha già confermato, può dire che è di quelli; se erano di un'altra contabile, lo legge e quella risposta viene dopo.
function SonoAltriSoldi({ scritti, contabili, sonoAltri, chiudi, annulla }: { scritti: Scritti; contabili: RicevutoInPagina["contabili"]; sonoAltri: (scritti: Scritti) => void; chiudi: (scritti: Scritti) => (contabile: RicevutoInPagina["contabili"][number]) => void; annulla: () => void }) {
  const suoi = scritti.filter((s) => s.confermati);
  const conLaContabile = contabili.length > 0 && suoi.length > 0;
  return (
    <Domanda testi={scritti.map(conDiChiErano)} domanda="Questi sono altri soldi?">
      <Risposta
        testo={conLaContabile ? "Sono arrivati altri soldi" : "Sì, sono altri"}
        rispondi={() => {
          sonoAltri(scritti);
        }}
      />
      {conLaContabile &&
        contabili.map((c) => (
          <Risposta
            key={c.id}
            testo={quelloGiaConfermato(contabili, c)}
            rispondi={() => {
              chiudi(suoi)(c);
            }}
          />
        ))}
      <button type="button" className={secondarioNelFoglio} onClick={annulla}>
        {conLaContabile ? "Annulla" : "No, sono gli stessi"}
      </button>
    </Domanda>
  );
}
function Domanda({ testi, domanda, children }: { testi: string[]; domanda: string; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby="altri-soldi" className="flex flex-col gap-3 rounded-interno bg-ambra-fondo px-4 py-3">
      <div role="alert" className="flex flex-col gap-1 text-base wrap-anywhere">
        {testi.map((t, n) => (
          <p key={`${String(n)}-${t}`}>{unita(t)}</p>
        ))}
        <p id="altri-soldi" tabIndex={-1} data-fuoco="" className="font-forte outline-offset-2">
          {domanda}
        </p>
      </div>
      <div className={filaDelFoglio}>{children}</div>
    </div>
  );
}

// Appena arriva la contabile, se ha già confermato dei soldi che possono essere i suoi: prima questo, poi «Ricevuto». La cifra e il giorno si
// leggono prima di premere. Prima che la pagina abbia JavaScript le stesse risposte sono un modulo e un collegamento.
function SonoQuesti({ r, arrivo, scritti, chiudi, sonoAltri }: { r: RicevutoInPagina; arrivo: Arrivo; scritti: Scritti; chiudi: (contabile: RicevutoInPagina["contabili"][number]) => void; sonoAltri: () => void }) {
  const altri = useIndirizzo({ altri: chiave(r) });
  const troppoPresto = useIlTempoDiVederla();
  return (
    <>
      <Domanda testi={scritti.map((s) => s.testo)} domanda="Sono gli stessi soldi?">
        {r.contabili.map((c) => (
          <arrivo.Modulo
            key={c.id}
            method="post"
            className="contents"
            onSubmit={(evento) => {
              evento.preventDefault();
              if (!troppoPresto(evento)) chiudi(c);
            }}
          >
            {Object.entries({ intento: "gia-confermato", affitto: r.affitto, per: r.per, contabile: c.id, visti: scritti.map((s) => s.id).join(",") }).map(([nome, valore]) => (
              <input key={nome} type="hidden" name={nome} value={valore} />
            ))}
            <button type="submit" className={secondarioNelFoglio} disabled={arrivo.occupato}>
              {quelloGiaConfermato(r.contabili, c)}
            </button>
          </arrivo.Modulo>
        ))}
        <Link
          to={altri}
          className={`${secondarioNelFoglio} ${comeCollegamento}`}
          onClick={(evento) => {
            evento.preventDefault();
            if (!troppoPresto(evento)) sonoAltri();
          }}
        >
          Sono arrivati altri soldi
        </Link>
      </Domanda>
      <div className={filaDelFoglio}>
        <LeContabili quali={r.contabili} />
      </div>
    </>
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

// Nessuna contabile si chiude: restano da confermare con il resto dei soldi.
const DI_ALTRI = "altri";
// «È arrivato di meno»: la cifra, e quanto manca ancora prima di confermare. Senza JavaScript si legge con «Continua», che resta acceso:
// spento, non si riaccenderebbe scrivendo la cifra giusta.
function DiMeno({ r, scritta, scrivi, occupato, inRete, principale, diChi, scegliDiChi, conferma, chiudi }: { r: RicevutoInPagina; scritta: string; scrivi: (s: string) => void; occupato: boolean; inRete: boolean; principale: boolean; diChi: string | null; scegliDiChi: (id: string) => void; conferma: () => void; chiudi: () => void }) {
  const conJavaScript = useConJavaScript();
  const indietro = useIndirizzo();
  const importo = centesimiDi(scritta);
  const giusto = importo !== null && importo > 0 && importo <= r.manca;
  const senzaDiChi = conJavaScript && r.seDiAltri !== null && diChi === null;
  const perche = !inRete ? SENZA_RETE : giusto ? (senzaDiChi ? "Scegli di chi sono i soldi arrivati." : null) : importo !== null && importo > r.manca ? troppo(r.nome, r.manca) : QUANTO;
  const sbagliato = scritta !== "" && !giusto;
  const id = `cifra-${r.affitto}`;
  return (
    <form
      method="get"
      aria-labelledby={`${id}-domanda`}
      className="flex flex-col gap-3"
      onSubmit={(evento) => {
        evento.preventDefault();
        if (giusto && !senzaDiChi) conferma();
      }}
    >
      <input type="hidden" name="meno" value={chiave(r)} />
      <CheResta />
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
      {conJavaScript && r.seDiAltri !== null && (
        <fieldset disabled={occupato} className="flex min-w-0 flex-col gap-1">
          <legend className="pb-1 text-base font-forte">Di chi sono i soldi arrivati?</legend>
          {[...r.contabili.map((c) => [c.id, `${c.di}, contabile inviata ${c.inviata}`] as const), [DI_ALTRI, r.seDiAltri] as const].map(([valore, testo]) => (
            <label key={valore} className={scelta}>
              <input
                type="radio"
                name={`${id}-di-chi`}
                value={valore}
                checked={diChi === valore}
                onChange={() => {
                  scegliDiChi(valore);
                }}
                className={pallino}
              />
              <span className="min-w-0 wrap-anywhere">{testo}</span>
            </label>
          ))}
        </fieldset>
      )}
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
  const nascosti = { intento: "arrivato", affitto: r.affitto, per: r.per, mese: r.mese, incarico: r.incarico, modulo, visti: scritti.map((s) => s.id).join(","), contabili: importo !== null && r.seDiAltri === null ? r.contabili.map((c) => c.id).join(",") : "", ...(importo !== null && { importo }) };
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
            <p key={s.id}>{unita(conDiChiErano(s))}</p>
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
