import type { BASI_DELLA_VERIFICA, FONTI_DELL_ARRIVO } from "../db/schema.ts";
import { conIlPunto } from "../clienti/giorni.ts";
import { delGiorno, ilGiorno } from "../guardiano/parole.ts";
import { giorniFra, leggiLArrivo, pochiGiorni, stessoMese, type ImpedimentoDelBonifico } from "./bonifico.ts";
import { indirizzoBreve, type Indirizzo } from "./chi-e-dove.ts";
import { nomeDeiMesi, perIMesi } from "./correzione.ts";
import { euro } from "./importi.ts";
import { cosaImpedisce, inParole, quandoRegistrato, type MeseDaIncassare } from "./incasso.ts";

// «Ricevuto» e «È arrivato di meno» di chi riceve il canone sul suo conto (pezzo 7, sessione 7e; PRODUCT.md §10.3; scelte A–C del
// ticket .scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md; ARCHITECTURE.md, «Esiti della sessione 7e»): «questi soldi
// li ho già contati?» e le parole. Niente database: le stesse funzioni per la pagina e per il server, che decide (arrivo.server.ts).

// --- Chi lavora in agenzia scrive al posto di chi ha ricevuto i soldi, e dice su che cosa si è basato (sessione 7f; PRODUCT.md §7,
// regola 13). «detto»: gliel'ha detto chi li ha ricevuti, o chi rappresenta la società; «estratto-conto»: ha visto l'estratto del conto che
// riceve. La contabile di chi paga non è una base: dice che i soldi sono partiti, non che sono arrivati.
export type Base = (typeof BASI_DELLA_VERIFICA)[number];
export type FonteDellArrivo = (typeof FONTI_DELL_ARRIVO)[number];
// Le basi che si possono scegliere oggi: qui, e in nessun altro posto. Che basti «detto» è da confermare con l'utente (STATUS.md, «Domande
// aperte»): se la risposta è «solo l'estratto conto» si toglie da questo elenco, e ciò che è già scritto resta com'è e si legge ancora.
export const BASI_AMMESSE: readonly Base[] = ["detto", "estratto-conto"];
export const COME_LO_DICE = [
  ["telefono", "Al telefono"],
  ["banco", "Di persona"],
  ["email", "Per email"],
] as const satisfies readonly (readonly [FonteDellArrivo, string])[];

// Ciò che il modulo dice, com'è scritto: si legge solo il campo della base scelta, e quello dell'altra non arriva da nessuna parte.
export type VerificaScritta = { base: string; come: string; accreditato: string };
export type Verifica = { base: Base; fonte: FonteDellArrivo; accreditato: string | null };
export type ImpedimentoDellArrivo = ImpedimentoDelBonifico | { perche: "base" | "come" };
// Il giorno dell'accredito è quello che scrive la banca. Con l'estratto conto è obbligatorio; se lo dice chi ha ricevuto i soldi, facoltativo.
export function leggiLaVerifica({ base, come, accreditato }: VerificaScritta, oggi: string): { verifica: Verifica; errore: null } | { verifica: null; errore: ImpedimentoDellArrivo } {
  const scelta = BASI_AMMESSE.find((b) => b === base);
  if (!scelta) return { verifica: null, errore: { perche: "base" } };
  const fonte = scelta === "detto" ? COME_LO_DICE.find(([c]) => c === come)?.[0] : "estratto-conto";
  if (!fonte) return { verifica: null, errore: { perche: "come" } };
  if (scelta === "detto" && accreditato === "") return { verifica: { base: scelta, fonte, accreditato: null }, errore: null };
  const giorno = leggiLArrivo(accreditato, oggi);
  return giorno.errore ? { verifica: null, errore: giorno.errore } : { verifica: { base: scelta, fonte, accreditato: giorno.arrivato }, errore: null };
}

// Che cosa è già scritto. «confermati»: arrivati a chi possiede; «mandati»: il bonifico di una consegna di ƎE; «a-ee»: arrivati a ƎE.
export type SoldiGiaScritti = {
  id: string;
  come: "confermati" | "mandati" | "a-ee";
  // Il giorno che si dice: quello del bonifico di ƎE o dell'incasso; per i «confermati», quando sono stati scritti.
  giorno: string;
  // Il giorno in cui sono stati scritti, a Roma.
  scritto: string;
  importo: number;
  mesi: string[];
  // Vuoto per i «mandati»: una consegna può essere di più affitti.
  locazioneId: string | null;
  // Li ha avuti chi conferma adesso; li ha scritti ƎE.
  aLui: boolean;
  daEE: boolean;
  // Dei «confermati» scritti da ƎE: su che cosa si è basata, come l'ha saputo e il giorno dell'accredito. «base» vuota: scritti prima
  // della 7f, o confermati da chi li ha avuti.
  base: Base | null;
  fonte: FonteDellArrivo | null;
  accreditato: string | null;
  // Chi di ƎE l'ha scritto: solo per chi lavora in agenzia. Quale casa è, se non è questa: anche per chi li ha avuti (sessione 7m).
  da?: string | null;
  altraCasa?: Indirizzo | null;
};

// Quelli che potrebbero essere gli stessi soldi, e per cui serve «Sono altri soldi»: quel mese ne ha già, di chiunque e di qualunque
// giorno; oppure li ha avuti chi conferma, scritti da meno di 20 giorni o, con la stessa cifra, nello stesso mese del calendario. A chi
// li riceve il giorno della banca non si chiede: si confrontano quelli in cui sono stati scritti (scelta C). Per questo il mese del
// calendario vale anche fra due case, e in «Registra il bonifico» no: lì il giorno della banca c'è sempre, e lo stesso bonifico si
// riconosce da quello; qui, senza la domanda, non se ne accorgerebbe nessuno (sessione 7m). Quando il giorno della banca c'è, si
// confronta anche quello (sessione 7f): fra i due accrediti meno di 20 giorni. Se dell'altro non si sa, si usa il giorno in cui
// è stato scritto; e poiché «Ricevuto» si può premere tardi, con la stessa cifra si chiede se è stato scritto nel mese dopo l'accredito: il
// canone è di ogni mese, e più in là ce n'è un altro più vicino.
const GIORNI_PER_DIRLO = 31;
const forseLoStessoAccredito = (s: SoldiGiaScritti, importo: number | null, accreditato: string) =>
  pochiGiorni(s.accreditato ?? s.giorno, accreditato) ||
  (s.come === "confermati" && s.accreditato === null && s.importo === importo && s.scritto >= accreditato && giorniFra(s.scritto, accreditato) <= GIORNI_PER_DIRLO);
export const forseGiaConfermati = (
  scritti: readonly SoldiGiaScritti[],
  { locazioneId, mesi, importo, accreditato = null, oggi }: { locazioneId: string; mesi: readonly string[]; importo: number | null; accreditato?: string | null; oggi: string },
) =>
  scritti.filter(
    (s) =>
      (s.locazioneId === locazioneId && s.mesi.some((m) => mesi.includes(m))) ||
      (s.aLui && (pochiGiorni(s.scritto, oggi) || (s.importo === importo && stessoMese(s.scritto, oggi)) || (accreditato !== null && forseLoStessoAccredito(s, importo, accreditato)))),
  );

const senzaAnno = (detto: string, giorno: string, oggi: string) => detto.replace(giorno.slice(0, 4) === oggi.slice(0, 4) ? / \d{4}$/ : /$^/, "");
export const nelGiorno = (giorno: string, oggi: string) => senzaAnno(ilGiorno(giorno), giorno, oggi);
// L'anno si dice solo se non è quello di oggi, come per i giorni.
export const nomiDeiMesi = (mesi: readonly string[], oggi: string) => {
  const anno = oggi.slice(0, 4);
  const nomi = nomeDeiMesi(mesi).toLowerCase();
  return mesi.every((m) => m.startsWith(anno)) ? nomi.replaceAll(` ${anno}`, "") : nomi;
};
const perI = (mesi: readonly string[], oggi: string) => (mesi.length === 0 ? "" : ` per ${perIMesi(nomiDeiMesi(mesi, oggi))}`);

// Chi ha verificato, e come (sessione 7f). Le due basi hanno due frasi, e nessuna dice più di ciò che è successo: con «detto» l'ha
// confermato chi ha avuto i soldi, a voce, e l'ha scritto ƎE; con l'estratto conto l'ha confermato ƎE. Chi legge da cliente legge «ƎE»,
// mai chi ci lavora; per una società si dice la società, mai chi la rappresenta. Vuoto se la base non è scritta: non si indovina.
const IN_CHE_MODO: Partial<Record<FonteDellArrivo, string>> = { telefono: ", al telefono", banco: ", di persona", email: ", per email" };
const accreditoDel = (giorno: string | null, oggi: string) => (giorno ? `, accredito ${senzaAnno(delGiorno(giorno), giorno, oggi)}` : "");
export type Verificato = Pick<SoldiGiaScritti, "base" | "fonte" | "accreditato" | "scritto">;
export function verificatoInParole({ base, fonte, accreditato, scritto }: Verificato, { aChi, da = "ƎE", oggi }: { aChi: string; da?: string; oggi: string }): string | null {
  if (base === null) return null;
  const quando = nelGiorno(scritto, oggi);
  return base === "detto"
    ? `confermato da ${aChi}${IN_CHE_MODO[fonte ?? "piattaforma"] ?? ""}, scritto da ${da} ${quando}${accreditoDel(accreditato, oggi)}`
    : `confermato da ${da}, visto l'estratto conto${accreditoDel(accreditato, oggi)}, scritto ${quando}`;
}
// «Hai già confermato 1.275,00 € per marzo, il 1° aprile.» «societa»: per chi la rappresenta i soldi sono della società.
export function soldiGiaInParole(s: SoldiGiaScritti, oggi: string, societa: string | null = null): string {
  if (s.altraCasa) {
    const detto = soldiGiaInParole({ ...s, altraCasa: null }, oggi, societa);
    // Con un bonifico solo per due case «sono gli stessi» sembra la risposta giusta, e la seconda casa resterebbe da pagare (sessione 7m).
    return `Per ${indirizzoBreve(s.altraCasa)}, ${detto.startsWith("ƎE") ? detto : detto.charAt(0).toLowerCase() + detto.slice(1)} Se era un bonifico solo per tutte e due le case, rispondi che sono altri soldi.`;
  }
  const quanto = `${euro(s.importo)}${perI(s.mesi, oggi)}, ${nelGiorno(s.giorno, oggi)}`;
  if (s.come === "mandati") return `ƎE ${societa ? `ha mandato a ${societa}` : "ti ha mandato"} con bonifico ${quanto}.`;
  if (s.come === "a-ee") return `Sono già arrivati a ƎE ${quanto}.`;
  if (!s.aLui) return `Sono già arrivati a un altro proprietario ${quanto}.`;
  if (s.daEE) return `ƎE ha già scritto che ${societa ? `sono arrivati a ${societa}` : "ti sono arrivati"} ${quanto}${accreditoDel(s.accreditato, oggi)}.`;
  return `${societa ? "Sono già confermati" : "Hai già confermato"} ${quanto}.`;
}
// Ciò che di un arrivo leggono tutti, in un mese o nei mesi di prima: «Marta Ferri ha confermato 1.275,00 € per marzo, il 3 aprile.» Se
// l'ha scritto ƎE, chi l'ha verificato e come. «tu»: è la persona che legge. «suoi»: li ha avuti chi legge, o la società per cui guarda,
// e se non gli risultano sa a chi dirlo.
export const NON_TI_RISULTA = "Se non ti risulta, chiama ƎE.";
export function arrivoInParole(s: Verificato & { importo: number; mesi: readonly string[]; daEE: boolean; aChi: string }, { tu, suoi, oggi }: { tu: boolean; suoi: boolean; oggi: string }): string {
  const quanto = `${euro(s.importo)}${perI(s.mesi, oggi)}`;
  if (!s.daEE) return `${tu ? "Hai" : `${s.aChi} ha`} confermato ${quanto}${s.mesi.length > 0 ? "," : ""} ${nelGiorno(s.scritto, oggi)}.`;
  const verificato = verificatoInParole(s, { aChi: tu ? "te" : s.aChi, oggi });
  return `${quanto} arrivati a ${tu ? "te" : s.aChi}${verificato ? `: ${verificato}` : `, l'ha scritto ƎE ${nelGiorno(s.scritto, oggi)}`}.${suoi ? ` ${NON_TI_RISULTA}` : ""}`;
}
// L'ultimo, sempre in vista: «L'ultimo che hai confermato: 1.275,00 € per marzo, il 1° aprile.» Anche quando sono soldi mandati da ƎE.
export function lUltimoInParole(s: SoldiGiaScritti, oggi: string, societa: string | null = null): string {
  const quanto = `${euro(s.importo)}${perI(s.mesi, oggi)}, ${nelGiorno(s.giorno, oggi)}`;
  if (s.come === "mandati") return `L'ultimo bonifico di ƎE: ${quanto}.`;
  return `L'ultimo ${s.daEE ? "scritto da ƎE" : societa ? "già confermato" : "che hai confermato"}: ${quanto}${accreditoDel(s.accreditato, oggi)}.`;
}

// A chi arriva secondo, o trova un'altra cifra: chi ha scritto, quando e quanto. «io»: il nome di chi legge.
export function giaScrittoInParole(g: { il: string; importo: number; aChi: string | null; chi: string | null }, oggi: string, io: string | null = null): string {
  const chi = !g.aChi || g.chi ? "ƎE ha già scritto" : g.aChi === io ? "hai già confermato" : `${g.aChi} ha già confermato`;
  return `${chi} ${euro(g.importo)} ${quandoRegistrato(g.il, oggi)}`;
}

// --- «Soldi arrivati a Marta Ferri»: Sara scrive al posto di chi li ha ricevuti (sessione 7f). Le stesse regole per la pagina, che spiega
// il pulsante spento, e per il server, che decide.
// Il modulo: i mesi con quanto mancava, se è arrivato tutto o di meno, la verifica, i soldi già scritti per cui ha risposto «Sono altri
// soldi», e ciò che la pagina diceva: la versione dell'incarico e chi rappresenta la società.
export type CampiDiChiLavora = { mesi: string[]; quanto: string; importo: string; verifica: VerificaScritta; visti: string[]; incarico: string; rappresentante: string };
export function campiDiChiLavora(modulo: Pick<FormData, "get" | "getAll">): CampiDiChiLavora {
  const campo = (nome: string, lungo = 50) => {
    const valore = modulo.get(nome);
    return typeof valore === "string" ? valore.slice(0, lungo) : "";
  };
  const base = campo("base");
  return {
    mesi: modulo.getAll("mesi").filter((m) => typeof m === "string"),
    quanto: campo("quanto"),
    importo: campo("importo", 200),
    // Un campo per base: ciò che è scritto in quello dell'altra resta fuori.
    verifica: { base, come: base === "detto" ? campo("come") : "", accreditato: campo(base === "estratto-conto" ? "accreditato" : "arrivato") },
    visti: campo("altri-soldi", 20_000).split(",").filter(Boolean),
    incarico: campo("incarico"),
    rappresentante: campo("rappresentante"),
  };
}

// Che cosa impedisce di registrarlo, o null. Come per il bonifico a ƎE: di più si rifiuta (pezzo 8), ma prima si guarda se sono soldi già
// scritti, perché chi ne trova «troppi» spesso li sta riscrivendo.
export function cosaImpedisceLArrivo({ mesi, importo, verifica, daGuardare }: { mesi: readonly MeseDaIncassare[]; importo: number | null; verifica: ReturnType<typeof leggiLaVerifica> | null; daGuardare: boolean }): ImpedimentoDellArrivo | { perche: "altri-soldi" } | null {
  const soldi = cosaImpedisce({ mesi, importo, parziali: true, contantiOggi: null });
  if (soldi && soldi.perche !== "troppo") return soldi;
  return verifica?.errore ?? (daGuardare ? { perche: "altri-soldi" } : soldi);
}

export function impedimentoInParole(i: ImpedimentoDellArrivo | { perche: "altri-soldi" }, { aChi, quanto }: { aChi: string; quanto: string }): string {
  switch (i.perche) {
    case "nessun-mese":
      return "Spunta il mese per cui sono arrivati i soldi.";
    case "importo":
      return quanto === "meno" ? "Scrivi quanto è arrivato, per esempio 790,00." : "Scegli se è arrivato tutto o di meno.";
    case "troppo":
      return `Sono ${euro(i.inPiu)} più di quanto manca: mancano ${euro(i.totale)}. Se i soldi sono anche di un altro mese, spuntalo; se no non scriverli ancora: segnalo fuori da Connetto e avvisa chi segue la casa.`;
    case "base":
      return conIlPunto(`Scegli come sai che i soldi sono arrivati a ${aChi}`);
    case "come":
      return "Scegli come te l'ha detto.";
    case "giorno-d-arrivo":
      return "Scrivi il giorno dell'accredito, quello che c'è sull'estratto conto.";
    case "giorno-futuro":
      return "Questo giorno non è ancora arrivato: ricontrolla la data.";
    case "giorno-lontano":
      return "È di un anno fa o più: ricontrolla l'anno.";
    case "altri-soldi":
      return "Guarda i soldi già scritti qui sopra. Se questi sono altri, spunta «Sono altri soldi»; se sono gli stessi, non registrarli.";
    default:
      return inParole(i, aChi);
  }
}

// Ciò che è già scritto, per chi lavora in agenzia: la cifra, da dove viene, chi l'ha scritto e su che cosa si è basato. Di un'altra casa dello
// stesso inquilino si dice quale, come in «Registra il bonifico».
export function soldiPerEE(s: SoldiGiaScritti, { aChi, oggi }: { aChi: string; oggi: string }): { cosa: string; dettaglio: string } {
  const mesi = s.mesi.length > 0 ? `,${perI(s.mesi, oggi)}` : "";
  const chi = s.da ?? "ƎE";
  const quando = nelGiorno(s.scritto, oggi);
  if (s.come === "mandati") return { cosa: `mandati da ƎE a ${aChi} con bonifico ${nelGiorno(s.giorno, oggi)}${mesi}`, dettaglio: `Scritto da ${chi} ${quando}` };
  if (s.come === "a-ee") return { cosa: `arrivati a ƎE ${nelGiorno(s.giorno, oggi)}${mesi}`, dettaglio: `Scritto da ${chi} ${quando}` };
  const cosa = `arrivati a ${s.aLui ? aChi : "un altro proprietario"}${mesi}`;
  const lui = s.aLui ? aChi : "chi li ha ricevuti";
  const verificato = verificatoInParole(s, { aChi: lui, da: chi, oggi }) ?? (s.daEE ? `scritto da ${chi} ${quando}` : `confermato da ${lui} ${quando}`);
  return { cosa, dettaglio: maiuscola(s.altraCasa ? `per ${indirizzoBreve(s.altraCasa)} · ${verificato}` : verificato) };
}
const maiuscola = (testo: string) => testo.charAt(0).toUpperCase() + testo.slice(1);

// Dove Sara lo scrive: dalla scheda della casa. «aChiId»: la persona o la società che ha ricevuto i soldi.
export const paginaDellArrivo = ({ casaId, locazioneId, aChiId, modulo }: { casaId: string; locazioneId: string; aChiId: string; modulo?: string }) =>
  `/lavoro/case/${encodeURIComponent(casaId)}/arrivo?${new URLSearchParams({ locazione: locazioneId, a: aChiId, ...(modulo && { modulo }) }).toString()}`;
