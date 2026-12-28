import { articolato, ilGiorno } from "../guardiano/parole.ts";
import type { Base } from "./arrivo.ts";
import { entroIl, maiuscola, meseDi } from "./correzione.ts";
import { euro } from "./importi.ts";

// L'incasso al banco (pezzo 5, sessione 5b; PRODUCT.md §10.3; scelte dell'agente A–G del ticket
// .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md; ARCHITECTURE.md, «Esiti della sessione 5b»): come una
// somma si divide sui mesi, che cosa impedisce di registrarla e le parole per dirlo. Niente database: le stesse funzioni
// nel browser, per il pulsante spento con il perché, e sul server, che decide.

// Da 5.000 € in su, sommati nella giornata, niente contanti (PRODUCT.md §10.3, D14). La stessa soglia è nel database
// (incasso_valido, migrazione 0024).
export const SOGLIA_DEI_CONTANTI = 500_000;

// Un mese da incassare: già aperto, oppure che si apre pagandolo (quello che viene, in anticipo).
export type MeseDaIncassare = { mese: string; scadenza: string; dovuto: number; pagato: number; aperto: boolean };
export const manca = (m: Pick<MeseDaIncassare, "dovuto" | "pagato">) => m.dovuto - m.pagato;
export const quantoManca = (mesi: readonly MeseDaIncassare[]) => mesi.reduce((somma, m) => somma + manca(m), 0);
export type Parte = { mese: string; importo: number };

// La somma va al mese più vecchio, poi al successivo (PRODUCT.md §10.3, D13). Un mese a cui non arriva niente resta fuori.
export function dividi(importo: number, mesi: readonly MeseDaIncassare[]): Parte[] {
  let resta = importo;
  return [...mesi]
    .sort((a, b) => a.mese.localeCompare(b.mese))
    .flatMap((m) => {
      const suo = Math.min(resta, manca(m));
      resta -= suo;
      return suo > 0 ? [{ mese: m.mese, importo: suo }] : [];
    });
}

export type Impedimento =
  | { perche: "nessun-mese" }
  | { perche: "importo" }
  | { perche: "troppo"; totale: number; inPiu: number }
  | { perche: "acconto"; totale: number; mesi: string[] }
  // «foglioDel»: il giorno scritto sul foglio di carta, quando i contanti contano lì e non oggi.
  | { perche: "contanti"; giaOggi: number; foglioDel?: string }
  | ImpedimentoDelFoglio;

// Che cosa impedisce di registrare questa somma per questi mesi, o null.
export function cosaImpedisce({
  mesi,
  importo,
  parziali,
  contantiOggi,
  foglioDel,
}: {
  mesi: readonly MeseDaIncassare[];
  importo: number | null;
  parziali: boolean;
  // I contanti già dati quel giorno da chi paga; null se questi soldi non sono contanti.
  contantiOggi: number | null;
  foglioDel?: string;
}): Impedimento | null {
  if (mesi.length === 0) return { perche: "nessun-mese" };
  if (!importo || importo < 0) return { perche: "importo" };
  const totale = quantoManca(mesi);
  if (importo > totale) return { perche: "troppo", totale, inPiu: importo - totale };
  if (contantiOggi !== null && contantiOggi + importo >= SOGLIA_DEI_CONTANTI) return { perche: "contanti", giaOggi: contantiOggi, ...(foglioDel && { foglioDel }) };
  if (importo < totale && !parziali) return { perche: "acconto", totale, mesi: mesi.map((m) => m.mese) };
  return null;
}

// --- La ricevuta di carta (sessione 5e; PRODUCT.md §10.3 e §10.8, «Continuità su carta»): il giorno e il numero sono quelli
// scritti sul foglio. Il blocchetto serve solo se ƎE ne usa più d'uno con gli stessi numeri.
export type CampiDellaCarta = { giorno: string; numero: string; blocchetto: string };
export type FoglioDiCarta = { giorno: string; carta: number; blocchetto: string | null };
export type ImpedimentoDelFoglio =
  | { perche: "giorno-del-foglio" }
  | { perche: "giorno-dopo" }
  // «dal»: da quando chi paga è in affitto.
  | { perche: "giorno-prima"; dal: string }
  // «manca»: non è ancora scritto niente.
  | { perche: "numero-del-foglio"; manca?: true }
  | { perche: "blocchetto" };

// Dal modulo o dall'indirizzo dell'anteprima: null se non è una ricevuta di carta.
export function cartaDalModulo(campi: Pick<FormData | URLSearchParams, "get">): CampiDellaCarta | null {
  const campo = (nome: string) => {
    const valore = campi.get(nome);
    return typeof valore === "string" ? valore.slice(0, 50) : "";
  };
  return campo("di-carta") === "si" ? { giorno: campo("giorno"), numero: campo("numero"), blocchetto: campo("blocchetto") } : null;
}

export const esiste = (giorno: string) => {
  const letto = /^\d{4}-\d{2}-\d{2}$/.test(giorno) ? new Date(`${giorno}T00:00:00Z`) : new Date(NaN);
  return !Number.isNaN(letto.getTime()) && letto.toISOString().startsWith(giorno);
};
// Senza spazi né zeri davanti: «0012» e «12» sono lo stesso foglio.
const pulito = (scritto: string) => scritto.trim().replace(/^0+(?=[0-9A-Za-z])/, "").toUpperCase();
// «numero»: quello scritto, se è un numero. «errori»: ciò che va corretto, nell'ordine dei campi.
export function leggiIlFoglio(campi: CampiDellaCarta, { oggi, dal }: { oggi: string; dal: string }): { foglio: FoglioDiCarta | null; errori: ImpedimentoDelFoglio[] } {
  const { giorno } = campi;
  const numero = pulito(campi.numero);
  const blocchetto = pulito(campi.blocchetto);
  const errori: ImpedimentoDelFoglio[] = [];
  if (!esiste(giorno)) errori.push({ perche: "giorno-del-foglio" });
  else if (giorno > oggi) errori.push({ perche: "giorno-dopo" });
  else if (giorno < dal) errori.push({ perche: "giorno-prima", dal });
  if (!/^[1-9]\d{0,8}$/.test(numero)) errori.push({ perche: "numero-del-foglio", ...(!numero && { manca: true }) });
  if (blocchetto && !/^[0-9A-Z]{1,10}$/.test(blocchetto)) errori.push({ perche: "blocchetto" });
  return { foglio: errori.length === 0 ? { giorno, carta: Number(numero), blocchetto: blocchetto || null } : null, errori };
}

// --- Le parole.
const elenco = new Intl.ListFormat("it-IT", { type: "conjunction" });
export const mesiInParole = (mesi: readonly string[]) => elenco.format(mesi.map(meseDi));

// Sotto il nome del mese. «In anticipo» è solo il mese che viene: uno di oggi non ancora aperto (la casa attivata oggi) no.
export const inAnticipo = (m: Pick<MeseDaIncassare, "mese">, oggi: string) => m.mese > oggi;
export const entroQuando = (m: Pick<MeseDaIncassare, "mese" | "scadenza" | "pagato"> & { daPrima?: string | null }, oggi: string) =>
  `${inAnticipo(m, oggi) ? "in anticipo, " : m.scadenza < oggi ? "era da pagare " : ""}${entroIl(m.scadenza)}${m.daPrima ? ", da prima di Connetto" : ""}${m.pagato > 0 ? `, già arrivati ${euro(m.pagato)}` : ""}`;

// Nessun mese in elenco non vuol dire «sono tutti pagati»: chi deve ancora entrare non ne ha ancora uno, e un affitto così breve che nessun
// mese arriva al giorno in cui si paga non ne ha mai avuti (sessione 7m).
export const senzaUnMese = (chi: string, dal: string, oggi: string) =>
  dal > oggi ? `Non c'è ancora un mese da pagare: l'affitto di ${chi} comincia ${ilGiorno(dal)}. Ogni mese si può registrare già da quello prima.` : "Per questo affitto non c'è un mese da pagare.";

// Con un acconto: quanto resta di ogni mese spuntato. Null se la somma li copre tutti.
export function restaDaPagare(importo: number, mesi: readonly MeseDaIncassare[], comeDirlo = "Restano da pagare"): string | null {
  const parti = dividi(importo, mesi);
  const resti = mesi.flatMap((m) => {
    const resta = manca(m) - (parti.find((p) => p.mese === m.mese)?.importo ?? 0);
    return resta > 0 ? [`${euro(resta)} di ${meseDi(m.mese)}`] : [];
  });
  return resti.length > 0 ? `${comeDirlo} ${elenco.format(resti)}.` : null;
}

export function inParole(i: Impedimento, chi: string): string {
  switch (i.perche) {
    case "nessun-mese":
      return "Spunta il mese che paga.";
    case "importo":
      return "Scrivi quanto ricevi, per esempio 1.275,00.";
    case "troppo":
      return `È più di quanto manca, ${euro(i.totale)}: il resto si dà indietro e non si registra.`;
    case "acconto":
      return `L'incarico di questa casa non ammette acconti: per ${mesiInParole(i.mesi)} servono ${euro(i.totale)}.${
        i.mesi.length > 1 ? " Se non bastano, togli la spunta a un mese." : ""
      }`;
    case "contanti": {
      const quando = i.foglioDel ? ilGiorno(i.foglioDel) : "oggi";
      return `In contanti si arriva al massimo a ${euro(SOGLIA_DEI_CONTANTI - 1)} al giorno per persona${
        i.giaOggi > 0 ? `, e ${chi} ${quando} ha già dato ${euro(i.giaOggi)}` : ""
      }. ${i.foglioDel ? "Ricontrolla il giorno e la cifra sul foglio." : "Il resto si paga con un bonifico."}`;
    }
    case "giorno-del-foglio":
      return "Scrivi il giorno che c'è sul foglio.";
    case "giorno-dopo":
      return "Questo giorno non è ancora arrivato: ricontrolla la data sul foglio.";
    case "giorno-prima":
      return `L'affitto è cominciato ${ilGiorno(i.dal)}: ricontrolla la data sul foglio.`;
    case "numero-del-foglio":
      if (i.manca) return "Scrivi il numero che c'è sul foglio.";
      return "Scrivi solo il numero del foglio, per esempio 12. Se accanto c'è una lettera, va in «Blocchetto».";
    case "blocchetto":
      return "Solo lettere e numeri, al massimo 10, per esempio B.";
  }
}

// «Incasso registrato», che è anche la pagina della sua ricevuta per chi lavora in agenzia. «modulo»: l'incasso.
export const paginaDellaRicevuta = ({ personaId, casaId, modulo }: { personaId: string; casaId: string; modulo: string }) =>
  `/lavoro/persone/${encodeURIComponent(personaId)}/incasso?${new URLSearchParams({ casa: casaId, modulo }).toString()}`;
// Ogni ricevuta ha un numero solo: quello di Connetto, «n. 1/2027», o quello del foglio di carta, «di carta n. 12».
// Le ricevute della consegna hanno una serie loro (sessione 6c): «n. 1/2027» c'è due volte, e il file lo dice nel nome.
export type NumeroDellaRicevuta = { numero: number | null; anno: number; carta?: number | null; blocchetto?: string | null; dellaConsegna?: boolean };
export const numeroDellaRicevuta = (r: NumeroDellaRicevuta) =>
  r.carta ? `di carta n.\u00a0${String(r.carta)}${r.blocchetto ? ` del blocchetto ${r.blocchetto}` : ""}` : `n.\u00a0${String(r.numero)}/${String(r.anno)}`;
// Il nome del file, senza spazi: «Ricevuta-1-2027», «Copia-ricevuta-di-carta-12-2027», «Ricevuta-della-consegna-1-2027».
export const fileInParole = (r: NumeroDellaRicevuta) =>
  [r.carta ? "Copia-ricevuta-di-carta" : r.dellaConsegna ? "Ricevuta-della-consegna" : "Ricevuta", ...(r.carta && r.blocchetto ? [r.blocchetto] : []), String(r.carta ?? r.numero), String(r.anno)].join("-");

// Stessa casa, stesso giorno e stessa cifra: un avviso, non un blocco (ARCHITECTURE.md, «Nessun doppione»).
// «foglioDel»: il giorno del foglio di carta, quando non è oggi.
export type IncassoDiOggi = { importo: number } & NumeroDellaRicevuta;
export function ugualeDiOggi(importo: number | null, diOggi: readonly IncassoDiOggi[], foglioDel?: string): string | null {
  const uguale = diOggi.findLast((i) => i.importo === importo);
  return uguale
    ? `${foglioDel ? maiuscola(ilGiorno(foglioDel)) : "Oggi"} per questa casa c'è già un incasso di ${euro(uguale.importo)}, ricevuta ${numeroDellaRicevuta(uguale)}. Registra solo se è un altro pagamento.`
    : null;
}

const aRoma = (parti: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", ...parti });
const ora = aRoma({ hour: "numeric", minute: "2-digit" });
const giornoEMese = aRoma({ day: "numeric", month: "long" });
const giornoARoma = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" });
// «alle 9:42» se è di oggi, altrimenti «il 3 febbraio alle 9:42».
export const quandoRegistrato = (il: string, oggi: string) => {
  const quel = new Date(il);
  return `${giornoARoma.format(quel) === oggi ? "" : `${articolato("il", giornoEMese.format(quel))} `}alle ${ora.format(quel)}`;
};

// A chi arriva secondo: chi l'ha registrato, quando e con quale ricevuta (DESIGN.md, «Dal pezzo 5»). «personaId» è di chi ha
// pagato, che può essere un altro inquilino della stessa casa: la pagina di quell'incasso è la sua. Null per una società.
export type IncassoGiaScritto = { mese: string; il: string; importo: number; aChi?: undefined; chi: string; modulo: string; personaId: string | null } & NumeroDellaRicevuta;
// Se i soldi sono arrivati a chi possiede (sessione 7a) non c'è ricevuta: si dice chi li ha avuti e, se l'ha scritto ƎE, chi. Con
// l'estratto conto non l'ha confermato chi li ha avuti: l'ha visto chi l'ha scritto (sessione 7f).
export type ArrivoGiaScritto = { mese: string; il: string; importo: number; aChi: string; chi: string | null; base?: Base | null };
export type GiaPagato = IncassoGiaScritto | ArrivoGiaScritto;
const conLAnno = (mese: string, oggi: string) => `${maiuscola(meseDi(mese))}${mese.slice(0, 4) === oggi.slice(0, 4) ? "" : ` ${mese.slice(0, 4)}`}`;
const haConfermato = (g: ArrivoGiaScritto, oggi: string) =>
  g.base === "estratto-conto" ? `${euro(g.importo)} arrivati a ${g.aChi}, l'ha scritto ${g.chi ?? "ƎE"}, visto l'estratto conto, ${quandoRegistrato(g.il, oggi)}` : `${g.aChi} ha confermato ${euro(g.importo)}${g.chi ? `, l'ha scritto ${g.chi}` : ""} ${quandoRegistrato(g.il, oggi)}`;
export const giaPagato = (g: Omit<IncassoGiaScritto, "modulo" | "personaId" | "importo"> | ArrivoGiaScritto, oggi: string) =>
  `${conLAnno(g.mese, oggi)} è già pagato: ${g.aChi === undefined ? `l'ha registrato ${g.chi} ${quandoRegistrato(g.il, oggi)}, ricevuta ${numeroDellaRicevuta(g)}` : haConfermato(g, oggi)}.`;
// Lo stesso quando il mese non è ancora tutto pagato (sessione 7b): chi, quando e quanto, accanto a «quanto manca è cambiato».
export const giaScritto = (g: Omit<IncassoGiaScritto, "modulo" | "personaId"> | ArrivoGiaScritto, oggi: string) =>
  `${conLAnno(g.mese, oggi)}: ${g.aChi === undefined ? `${g.chi} ha registrato ${euro(g.importo)} ${quandoRegistrato(g.il, oggi)}, ricevuta ${numeroDellaRicevuta(g)}` : haConfermato(g, oggi)}.`;

// Lo stesso foglio di carta segnato di nuovo: chi, quando, per chi e per quali mesi. «personaId» è null per una società.
export type CartaGiaRegistrata = { chi: string; il: string; paga: string; mesi: string[]; modulo: string; personaId: string | null; casaId: string } & NumeroDellaRicevuta;
export const cartaGiaRegistrata = (g: Omit<CartaGiaRegistrata, "modulo" | "personaId" | "casaId">, oggi: string) =>
  `La ricevuta ${numeroDellaRicevuta(g)} è già registrata: l'ha segnata ${g.chi} ${quandoRegistrato(g.il, oggi)}, per ${mesiInParole(g.mesi)} di ${g.paga}.`;
