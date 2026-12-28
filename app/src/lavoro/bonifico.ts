import { ilGiorno } from "../guardiano/parole.ts";
import { indirizzoBreve, type Indirizzo } from "./chi-e-dove.ts";
import { meseDi, nomeDeiMesi, perIMesi } from "./correzione.ts";
import { euro } from "./importi.ts";
import { cosaImpedisce, dividi, esiste, inAnticipo, inParole, numeroDellaRicevuta, quantoManca, restaDaPagare, type Impedimento, type MeseDaIncassare, type NumeroDellaRicevuta } from "./incasso.ts";

// «Registra il bonifico», arrivato sul conto di ƎE (pezzo 7, sessione 7b; PRODUCT.md §10.3; proposte 1 e 3 e scelte A–D del ticket
// .scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md; ARCHITECTURE.md, «Esiti della sessione 7b»): il giorno in cui è
// arrivato, «questi soldi li ho già contati?» e le parole. Niente database: le stesse funzioni nel browser, per il pulsante spento
// con il perché, e sul server, che decide. Come una somma si divide sui mesi è in incasso.ts, uguale ai contanti.

// --- «Questi soldi li ho già contati?» (scelta C). L'affitto è uguale ogni mese: guardando il conto è facile contare due volte lo
// stesso bonifico, anche a giorni di distanza e in due. Prima di scriverne uno si vede che cosa c'è già.
// «come»: a ƎE in contanti o con bonifico; «a-chi-possiede», soldi andati direttamente a chi possiede; «mandato», il bonifico di una
// consegna, che dal conto di ƎE è uscito.
export type SoldiScritti = {
  id: string;
  come: "contanti" | "bonifico" | "a-chi-possiede" | "mandato";
  // Il giorno in cui sono arrivati, o partiti; null se Connetto non lo sa (i soldi andati a chi possiede, se nessuno ha detto quello
  // dell'accredito).
  arrivato: string | null;
  // Il giorno in cui sono stati scritti, a Roma.
  scritto: string;
  importo: number;
  mesi: string[];
  // Dello stesso affitto che si sta registrando: solo lì «quel mese ha già dei soldi».
  stessoAffitto: boolean;
  // Chi ha pagato; per «a-chi-possiede» e «mandato», chi li ha avuti.
  chi: string;
  // Chi l'ha scritto in Connetto; null se l'ha confermato chi li ha ricevuti.
  da: string | null;
  // Un'altra casa di chi paga o di chi divide l'affitto: un bonifico solo può essere per due.
  altraCasa: Indirizzo | null;
  ricevuta: NumeroDellaRicevuta | null;
};

export const GIORNI_DEGLI_STESSI_SOLDI = 20;
export const giorniFra = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

// Quelli che potrebbero essere gli stessi soldi, e per cui serve «Sono altri soldi»: il mese ne ha già, di qualunque giorno, o fra i
// due arrivi passano meno di 20 giorni. Si contano fra gli arrivi, non da oggi: a fine mese si può rileggere un bonifico del 4. Se a
// uno manca il giorno d'arrivo si confrontano, per tutti e due, i giorni in cui sono stati scritti. Con la stessa cifra si guardano
// sempre anche quelli (sessione 7e): meno di 20 giorni, o lo stesso mese del calendario per la stessa casa, dove di affitti uguali ce
// n'è uno: fra due case basta il giorno della banca, che qui è obbligatorio. Su «Ricevuto» quel giorno non c'è, e il mese del
// calendario vale anche fra due case (arrivo.ts, `forseGiaConfermati`). Chi scrive il giorno di oggi al posto di quello della banca
// sposta l'arrivo, non il giorno in cui scrive.
export const pochiGiorni = (a: string, b: string) => giorniFra(a, b) < GIORNI_DEGLI_STESSI_SOLDI;
export const stessoMese = (a: string, b: string) => a.slice(0, 7) === b.slice(0, 7);
export function forseGiaContati(scritti: readonly SoldiScritti[], { mesi, importo, arrivato, oggi }: { mesi: readonly string[]; importo: number | null; arrivato: string | null; oggi: string }): SoldiScritti[] {
  return scritti.filter((s) => {
    if (s.come === "mandato") return false;
    if (s.stessoAffitto && s.mesi.some((m) => mesi.includes(m))) return true;
    if (s.importo === importo && (pochiGiorni(s.scritto, oggi) || (s.altraCasa === null && stessoMese(s.scritto, oggi)))) return true;
    if (s.arrivato === null) return pochiGiorni(s.scritto, oggi);
    return arrivato !== null && pochiGiorni(s.arrivato, arrivato);
  });
}

// --- Il giorno in cui è arrivato (scelta D): obbligatorio, mai nel futuro, e da meno di un anno. Chi scrive l'anno di prima al posto
// di questo sbaglia di 365 giorni o più: si ferma sempre, perché il giorno resta sulla ricevuta e decide la domanda qui sopra.
export const GIORNI_INDIETRO = 364;
export type ImpedimentoDelBonifico = Impedimento | { perche: "giorno-d-arrivo" | "giorno-futuro" | "giorno-lontano" };
export function leggiLArrivo(scritto: string, oggi: string): { arrivato: string; errore: null } | { arrivato: null; errore: ImpedimentoDelBonifico } {
  if (!esiste(scritto)) return { arrivato: null, errore: { perche: "giorno-d-arrivo" } };
  if (scritto > oggi) return { arrivato: null, errore: { perche: "giorno-futuro" } };
  if (giorniFra(scritto, oggi) > GIORNI_INDIETRO) return { arrivato: null, errore: { perche: "giorno-lontano" } };
  return { arrivato: scritto, errore: null };
}

export const primoGiornoDArrivo = (oggi: string) => new Date(Date.parse(oggi) - GIORNI_INDIETRO * 86_400_000).toISOString().slice(0, 10);

// Il modulo: ogni mese con quanto mancava quando la pagina si è aperta, la cifra e il giorno scritti dalla banca, e i soldi già
// scritti per cui chi registra ha risposto «Sono altri soldi».
export type CampiDelBonifico = { mesi: string[]; importo: string; arrivato: string; visti: string[] };
export function campiDelBonifico(modulo: Pick<FormData, "get" | "getAll">): CampiDelBonifico {
  const campo = (nome: string, lungo: number) => {
    const valore = modulo.get(nome);
    return typeof valore === "string" ? valore.slice(0, lungo) : "";
  };
  return {
    mesi: modulo.getAll("mesi").filter((m) => typeof m === "string"),
    importo: campo("importo", 200),
    arrivato: campo("arrivato", 20),
    visti: campo("altri-soldi", 20_000).split(",").filter(Boolean),
  };
}

// Che cosa impedisce di registrarlo, o null. Che sia di meno non lo decide l'incarico: i soldi sono già arrivati (proposta 1). Di più
// si rifiuta, finché Connetto non sa tenere ciò che avanza (pezzo 8); prima però si guarda se sono soldi già scritti, perché chi
// ne trova «troppi» spesso sta riscrivendo un bonifico già registrato.
export function cosaImpedisceIlBonifico({ mesi, importo, arrivato, daGuardare }: { mesi: readonly MeseDaIncassare[]; importo: number | null; arrivato: ReturnType<typeof leggiLArrivo>; daGuardare: boolean }): ImpedimentoDelBonifico | { perche: "altri-soldi" } | null {
  const soldi = cosaImpedisce({ mesi, importo, parziali: true, contantiOggi: null });
  if (soldi && soldi.perche !== "troppo") return soldi;
  return arrivato.errore ?? (daGuardare ? { perche: "altri-soldi" } : soldi);
}

export function bonificoInParole(i: ImpedimentoDelBonifico | { perche: "altri-soldi" }, chi: string): string {
  switch (i.perche) {
    case "altri-soldi":
      return "Guarda i soldi già scritti qui sopra. Se questi sono altri, spunta «Sono altri soldi»; se sono gli stessi, non registrarli.";
    case "importo":
      return "Scrivi quanto è arrivato, come lo dice la banca: per esempio 790,00.";
    case "troppo":
      return `Sono ${euro(i.inPiu)} più di quanto manca: mancano ${euro(i.totale)}. Non scrivere una cifra diversa da quella della banca. Se paga anche un altro mese, spuntalo; se no non registrarlo ancora: segnalo fuori da Connetto e avvisa chi segue la casa.`;
    case "giorno-d-arrivo":
      return "Scrivi il giorno in cui è arrivato sul conto.";
    case "giorno-futuro":
      return "Questo giorno non è ancora arrivato: ricontrolla la data sull'estratto conto.";
    case "giorno-lontano":
      return "È di un anno fa o più: ricontrolla l'anno sull'estratto conto.";
    default:
      return inParole(i, chi);
  }
}

// Con meno di quanto manca: quanto mancherà, e perché si registra lo stesso se l'incarico i parziali non li ammette. Con più mesi
// spuntati si dice di quali, anche di uno a cui la somma non arriva.
export function mancheranno(importo: number, mesi: readonly MeseDaIncassare[], parziali: boolean): string | null {
  const resta = quantoManca(mesi) - importo;
  if (resta <= 0) return null;
  const quanto = mesi.length > 1 ? restaDaPagare(importo, mesi, "Mancheranno") : `Mancheranno ${euro(resta)}.`;
  return `${quanto ?? ""}${parziali ? "" : " L'incarico non ammette i parziali, ma questi soldi sono già arrivati: si registrano così, e il resto resta da pagare."}`;
}

// Con più mesi spuntati, quanto va su quelli che devono ancora venire: la somma riempie prima i più vecchi, e chi registra non lo vede da sé.
export function inAnticipoVanno(importo: number, mesi: readonly MeseDaIncassare[], oggi: string): string | null {
  if (mesi.length < 2 || importo > quantoManca(mesi)) return null;
  const parti = dividi(importo, mesi).filter((p) => inAnticipo(p, oggi));
  return parti.length === 0 ? null : `${parti.map((p) => `${euro(p.importo)} ${p.importo === 100 ? "va" : "vanno"} su ${meseDi(p.mese)}`).join(", ")}, in anticipo.`;
}

// --- Le parole di ciò che è già scritto: la cifra, da dove viene e chi l'ha scritto.
const nelGiorno = (giorno: string, oggi: string) => ilGiorno(giorno).replace(giorno.slice(0, 4) === oggi.slice(0, 4) ? / \d{4}$/ : /$^/, "");
const perI = (mesi: readonly string[]) => (mesi.length > 0 ? `, per ${perIMesi(nomeDeiMesi([...mesi]).toLowerCase())}` : "");
export function soldiInParole(s: SoldiScritti, oggi: string): { cosa: string; dettaglio: string } {
  const quando = nelGiorno(s.arrivato ?? s.scritto, oggi);
  const cosa = {
    contanti: `in contanti ${quando}${perI(s.mesi)}`,
    bonifico: `con un bonifico arrivato ${quando}${perI(s.mesi)}`,
    "a-chi-possiede": `arrivati a ${s.chi}${s.arrivato ? ` ${quando}` : ""}${perI(s.mesi)}`,
    mandato: `mandati da ƎE a ${s.chi} con bonifico ${quando}${perI(s.mesi)}`,
  }[s.come];
  const pagato = s.come === "contanti" || s.come === "bonifico" ? `Da ${s.chi}${s.altraCasa ? `, per ${indirizzoBreve(s.altraCasa)}` : ""}` : null;
  const chi = s.da ? `${pagato ? "scritto" : "Scritto"} da ${s.da} ${nelGiorno(s.scritto, oggi)}` : `${pagato ? "confermato" : "Confermato"} ${nelGiorno(s.scritto, oggi)}`;
  return { cosa, dettaglio: [pagato, chi, s.ricevuta && `ricevuta ${numeroDellaRicevuta(s.ricevuta)}`].filter(Boolean).join(" · ") };
}

// Il termine della consegna parte dal giorno in cui i soldi sono arrivati: se si registra tardi può essere già passato, e si dice
// (scelta della sessione 7b). Null se ƎE non consegna, o se c'è ancora tempo.
export function consegnaInRitardo(arrivato: string, termine: number | null, oggi: string): string | null {
  if (termine === null) return null;
  const entro = new Date(Date.parse(arrivato) + termine * 86_400_000).toISOString().slice(0, 10);
  return entro < oggi ? entro : null;
}

// Dove si registra. «societa»: per quale società paga chi la rappresenta. «da»: la scheda della casa, se si è partiti da lì.
export const paginaDelBonifico = ({ personaId, casaId, locazioneId, societaId, modulo, daCasa = false }: { personaId: string; casaId: string; locazioneId: string | null; societaId?: string | null; modulo?: string; daCasa?: boolean }) =>
  `/lavoro/persone/${encodeURIComponent(personaId)}/bonifico?${new URLSearchParams({ casa: casaId, ...(locazioneId && { locazione: locazioneId }), ...(societaId && { societa: societaId }), ...(daCasa && { da: "casa" }), ...(modulo && { modulo }) }).toString()}`;
