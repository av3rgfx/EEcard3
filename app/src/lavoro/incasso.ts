import { articolato } from "../guardiano/parole.ts";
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
  | { perche: "troppo"; totale: number }
  | { perche: "acconto"; totale: number; mesi: string[] }
  | { perche: "contanti"; giaOggi: number };

// Che cosa impedisce di registrare questa somma per questi mesi, o null.
export function cosaImpedisce({
  mesi,
  importo,
  parziali,
  contantiOggi,
}: {
  mesi: readonly MeseDaIncassare[];
  importo: number | null;
  parziali: boolean;
  contantiOggi: number;
}): Impedimento | null {
  if (mesi.length === 0) return { perche: "nessun-mese" };
  if (!importo || importo < 0) return { perche: "importo" };
  const totale = quantoManca(mesi);
  if (importo > totale) return { perche: "troppo", totale };
  if (contantiOggi + importo >= SOGLIA_DEI_CONTANTI) return { perche: "contanti", giaOggi: contantiOggi };
  if (importo < totale && !parziali) return { perche: "acconto", totale, mesi: mesi.map((m) => m.mese) };
  return null;
}

// --- Le parole.
const elenco = new Intl.ListFormat("it-IT", { type: "conjunction" });
export const mesiInParole = (mesi: readonly string[]) => elenco.format(mesi.map(meseDi));

// Sotto il nome del mese. «In anticipo» è solo il mese che viene: uno di oggi non ancora aperto (la casa attivata oggi) no.
export const inAnticipo = (m: Pick<MeseDaIncassare, "mese">, oggi: string) => m.mese > oggi;
export const entroQuando = (m: Pick<MeseDaIncassare, "mese" | "scadenza" | "pagato">, oggi: string) =>
  `${inAnticipo(m, oggi) ? "in anticipo, " : m.scadenza < oggi ? "era da pagare " : ""}${entroIl(m.scadenza)}${m.pagato > 0 ? `, già arrivati ${euro(m.pagato)}` : ""}`;

// Con un acconto: quanto resta di ogni mese spuntato. Null se la somma li copre tutti.
export function restaDaPagare(importo: number, mesi: readonly MeseDaIncassare[]): string | null {
  const parti = dividi(importo, mesi);
  const resti = mesi.flatMap((m) => {
    const resta = manca(m) - (parti.find((p) => p.mese === m.mese)?.importo ?? 0);
    return resta > 0 ? [`${euro(resta)} di ${meseDi(m.mese)}`] : [];
  });
  return resti.length > 0 ? `Restano da pagare ${elenco.format(resti)}.` : null;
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
    case "contanti":
      return `In contanti si arriva al massimo a ${euro(SOGLIA_DEI_CONTANTI - 1)} al giorno per persona${
        i.giaOggi > 0 ? `, e ${chi} oggi ha già dato ${euro(i.giaOggi)}` : ""
      }. Il resto si paga con un bonifico.`;
  }
}

// «Incasso registrato», che è anche la pagina della sua ricevuta per chi lavora in agenzia. «modulo»: l'incasso.
export const paginaDellaRicevuta = ({ personaId, casaId, modulo }: { personaId: string; casaId: string; modulo: string }) =>
  `/lavoro/persone/${encodeURIComponent(personaId)}/incasso?${new URLSearchParams({ casa: casaId, modulo }).toString()}`;
export const numeroDellaRicevuta = (r: { numero: number; anno: number }) => `n.\u00a0${String(r.numero)}/${String(r.anno)}`;

// Stessa casa, stesso giorno e stessa cifra: un avviso, non un blocco (ARCHITECTURE.md, «Nessun doppione»).
export type IncassoDiOggi = { importo: number; numero: number; anno: number };
export function ugualeDiOggi(importo: number | null, diOggi: readonly IncassoDiOggi[]): string | null {
  const uguale = diOggi.findLast((i) => i.importo === importo);
  return uguale
    ? `Oggi per questa casa c'è già un incasso di ${euro(uguale.importo)}, ricevuta ${numeroDellaRicevuta(uguale)}. Registra solo se è un altro pagamento.`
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
export type GiaPagato = { mese: string; chi: string; il: string; numero: number; anno: number; modulo: string; personaId: string | null };
export const giaPagato = (g: Omit<GiaPagato, "modulo" | "personaId">, oggi: string) =>
  `${maiuscola(meseDi(g.mese))}${g.mese.slice(0, 4) === oggi.slice(0, 4) ? "" : ` ${g.mese.slice(0, 4)}`} è già pagato: l'ha registrato ${g.chi} ${quandoRegistrato(g.il, oggi)}, ricevuta ${numeroDellaRicevuta(g)}.`;
