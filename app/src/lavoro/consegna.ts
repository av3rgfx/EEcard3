import { delGiorno, ilGiorno } from "../guardiano/parole.ts";
import type { Indirizzo } from "./chi-e-dove.ts";
import { compensoDaTrattenere, regolaCompleta, type ImportiDelMese, type PrimaDiAdesso, type RegolaScritta } from "./compenso.ts";
import { LUNGHEZZA_DEL_MOTIVO, meseDi } from "./correzione.ts";
import { euro, importoScritto, leggiData, leggiImporto } from "./importi.ts";
import { quandoRegistrato, SOGLIA_DEI_CONTANTI } from "./incasso.ts";
import { cheNonSiStampa, type MezzoDellaConsegna } from "./ricevuta.ts";
import { senzaInvisibili } from "./testo.ts";

// La consegna a chi possiede, in contanti o con un bonifico (pezzo 6, sessioni 6b e 6e; PRODUCT.md §10.3; scelte A–C, J, K e L e proposte 6 e 9 del ticket
// .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md; ARCHITECTURE.md, «Esiti della sessione 6b» e «6e»): il conto per
// mese, che cosa impedisce di registrarla e le parole per dirlo. Niente database: le stesse funzioni nel browser, per il
// pulsante spento con il perché, e sul server, che decide.

// «carta»: il numero del foglio, se è stato pagato con una ricevuta di carta.
export type IncassoDaConsegnare = { id: string; giorno: string; chi: string; carta: number | null; parti: { meseId: string; importo: number }[] };
// «incassato»: quanto ne è arrivato e non è ancora consegnato. «prima»: quanto ne è già stato consegnato, e quanto compenso
// ne è già stato preso. «daPrima»: un mese da prima di Connetto, aggiunto dopo.
export type MeseDaConsegnare = ImportiDelMese & { id: string; mese: string; incassato: number; prima: PrimaDiAdesso; daPrima: boolean };
// Una contabile caricata per questa casa e non ancora in una consegna: chi l'ha caricata e quando.
export type ContabileInSospeso = { id: string; da: string; mia: boolean; il: string };
export type UltimaConsegna = { modulo: string; giorno: string; importo: number; ritira: string };
// Quante consegne mostra lo «Storico» della scheda della casa, dalla più recente.
export const CONSEGNE_NELLO_STORICO = 12;
// Per quanti giorni «Oggi» fa seguire un bonifico a cui manca il «Ricevuto»: chi non entra mai in Connetto non resta lì per sempre.
export const GIORNI_DEI_BONIFICI = 60;
// Come chi riceve vuole i soldi (PRODUCT.md §10.3): sta nella casa e, se nessuno l'ha segnata, è «in agenzia».
export type Preferenza = "agenzia" | "bonifico";
export type DaConsegnare = Indirizzo & {
  // La persona indicata nell'incarico (PRODUCT.md, D6), o la società.
  chi: string;
  personaId: string | null;
  societaId: string | null;
  // Di una società: chi la rappresenta oggi, e da quando.
  rappresentante: { id: string; chi: string; personaId: string; dal: string } | null;
  // La casa è attiva, il suo incarico in vigore è firmato da tutti e chi riceve la possiede ancora.
  siConsegna: boolean;
  preferenza: Preferenza | null;
  // Il conto su cui mandarle i soldi con un bonifico (sessione 7d); null se non è ancora scritto. Ogni cambio ha un «id» suo.
  conto: { id: string; intestatario: string; iban: string; giorno: string } | null;
  trattenuto: boolean;
  regola: RegolaScritta;
  // I contanti che chi riceve ha già ritirato oggi, su tutte le sue case.
  contantiOggi: number;
  // Gli incassi non ancora consegnati, dal più vecchio, e i mesi che pagano.
  incassi: IncassoDaConsegnare[];
  mesi: MeseDaConsegnare[];
  // Dalla più vecchia.
  caricate: ContabileInSospeso[];
  ultima: UltimaConsegna | null;
};

// --- Il modulo, come arriva: gli incassi spuntati, la cifra che la pagina mostrava e ciò che si scrive.
export type Correzione = { compenso: string; motivo: string };
export type CampiDellaConsegna = {
  incassi: string[];
  // Il conto visto nella pagina (ilRiepilogo): se nel frattempo è cambiato, non si registra.
  visto: string;
  fattura: string;
  // Per mese: il compenso di quel mese, se è diverso da quello calcolato.
  correzioni: Record<string, Correzione>;
  altraPersona: boolean;
  nome: string;
  delegaDel: string;
  controllata: boolean;
  mezzo: MezzoDellaConsegna;
  // Il numero della contabile già caricata (contabile.server.ts).
  contabile: string;
  // Quella che la pagina mostrava: se nel frattempo è cambiata, non si registra senza che chi è al banco lo legga.
  preferenza: Preferenza;
  // L'«id» del conto in banca che la pagina mostrava, vuoto se non c'era: con un bonifico, se nel frattempo è cambiato, i soldi
  // possono essere partiti su quello di prima (sessione 7d).
  conto: string;
};
export const LUNGHEZZA_DELLA_FATTURA = 40;
export const LUNGHEZZA_DI_CHI_RITIRA = 120;

export function campiDalModulo(modulo: Pick<FormData, "get" | "getAll">): CampiDellaConsegna {
  const campo = (nome: string, lungo = 100) => {
    const valore = modulo.get(nome);
    return typeof valore === "string" ? senzaInvisibili(valore).slice(0, lungo) : "";
  };
  const piu = (nome: string) => modulo.getAll(nome).filter((v) => typeof v === "string");
  return {
    incassi: piu("incassi"),
    visto: campo("visto"),
    fattura: campo("fattura", LUNGHEZZA_DELLA_FATTURA),
    correzioni: Object.fromEntries(piu("correggi").map((mese) => [mese, { compenso: campo(`compenso-${mese}`), motivo: campo(`motivo-${mese}`, LUNGHEZZA_DEL_MOTIVO) }])),
    altraPersona: campo("altra-persona") === "si",
    nome: campo("nome", LUNGHEZZA_DI_CHI_RITIRA),
    delegaDel: campo("delega-del"),
    controllata: campo("controllata") === "si",
    mezzo: campo("mezzo") === "bonifico" ? "bonifico" : "contanti",
    contabile: campo("contabile"),
    preferenza: campo("preferenza") === "bonifico" ? "bonifico" : "agenzia",
    conto: campo("conto"),
  };
}
export const pulito = (scritto: string) => scritto.normalize("NFC").trim().replace(/\s+/g, " ");

// --- Il conto. Una riga per mese: quanto se ne consegna adesso, il compenso calcolato e quello che si trattiene davvero.
export type RigaDellaConsegna = {
  id: string;
  mese: string;
  incassato: number;
  calcolato: number | null;
  compenso: number | null;
  motivo: string | null;
  errore: "compenso" | "troppo" | "motivo" | null;
};
export type Riepilogo = { righe: RigaDellaConsegna[]; incassato: number; compenso: number | null; netto: number | null; visto: string };

function correggi(calcolato: number, incassato: number, { compenso, motivo }: Correzione): Pick<RigaDellaConsegna, "compenso" | "motivo" | "errore"> {
  const letto = leggiImporto(compenso);
  if (!("centesimi" in letto)) return { compenso: null, motivo: null, errore: "compenso" };
  if (letto.centesimi > incassato) return { compenso: null, motivo: null, errore: "troppo" };
  // La stessa cifra non è una correzione: il motivo non serve e non resta.
  if (letto.centesimi === calcolato) return { compenso: calcolato, motivo: null, errore: null };
  return { compenso: letto.centesimi, motivo: pulito(motivo) || null, errore: pulito(motivo) ? null : "motivo" };
}

export function ilRiepilogo(ora: Pick<DaConsegnare, "incassi" | "mesi" | "trattenuto" | "regola">, { incassi, correzioni }: Pick<CampiDellaConsegna, "incassi" | "correzioni">): Riepilogo {
  const parti = ora.incassi.filter((i) => incassi.includes(i.id)).flatMap((i) => i.parti);
  const regola = regolaCompleta(ora.regola);
  const righe = ora.mesi.flatMap((m): RigaDellaConsegna[] => {
    const incassato = parti.filter((p) => p.meseId === m.id).reduce((somma, p) => somma + p.importo, 0);
    if (incassato === 0) return [];
    const riga = { id: m.id, mese: m.mese, incassato };
    if (!ora.trattenuto) return [{ ...riga, calcolato: 0, compenso: 0, motivo: null, errore: null }];
    if (!regola) return [{ ...riga, calcolato: null, compenso: null, motivo: null, errore: null }];
    const calcolato = compensoDaTrattenere(regola, m, m.prima, incassato);
    const correzione = Object.hasOwn(correzioni, m.id) ? correzioni[m.id] : undefined;
    return [{ ...riga, calcolato, ...(correzione ? correggi(calcolato, incassato, correzione) : { compenso: calcolato, motivo: null, errore: null }) }];
  });
  const incassato = righe.reduce((somma, r) => somma + r.incassato, 0);
  const compenso = righe.reduce<number | null>((somma, r) => (somma === null || r.compenso === null ? null : somma + r.compenso), 0);
  const netto = compenso === null ? null : incassato - compenso;
  return { righe, incassato, compenso, netto, visto: `${String(incassato)}/${String(netto)}` };
}

// Con che mezzo si consegna: quello scelto per questa volta o, finché nessuno sceglie, quello che chi riceve preferisce. Dove i
// contanti non possono arrivare resta solo il bonifico (D14).
const oltreIContanti = (ora: Pick<DaConsegnare, "contantiOggi">, netto: number | null) => ora.contantiOggi + (netto ?? 0) >= SOGLIA_DEI_CONTANTI;
export function mezzoDaUsare(ora: Pick<DaConsegnare, "contantiOggi" | "preferenza">, netto: number | null, scelto: MezzoDellaConsegna | null): { mezzo: MezzoDellaConsegna; soloBonifico: boolean } {
  const soloBonifico = oltreIContanti(ora, netto);
  return { mezzo: soloBonifico ? "bonifico" : (scelto ?? (ora.preferenza === "bonifico" ? "bonifico" : "contanti")), soloBonifico };
}

// Un bonifico inviato con in pagina un conto in banca che non è più quello di adesso: i soldi possono essere partiti lì (sessione 7d).
export const altroConto = (ora: Pick<DaConsegnare, "conto">, inviati: Pick<CampiDellaConsegna, "mezzo" | "conto">) => inviati.mezzo === "bonifico" && inviati.conto !== (ora.conto?.id ?? "");
export const CONTROLLA_LA_CONTABILE = "Controlla sulla contabile su quale IBAN hai mandato i soldi: se non è quello di adesso, chiama subito la banca.";

// Dopo un invio che non si è registrato, che cosa nella pagina riletta non è più com'era quando Sara ha premuto: «il conto e il
// mezzo». Vuoto se è tutto uguale, e allora basta riprovare (fine del pezzo 6).
const insieme = new Intl.ListFormat("it-IT", { type: "conjunction" });
export function cambiatoIntanto(ora: DaConsegnare, inviati: CampiDellaConsegna): string {
  const { netto, visto } = ilRiepilogo(ora, inviati);
  return insieme.format([
    ...(visto === inviati.visto ? [] : ["il conto"]),
    ...((ora.preferenza ?? "agenzia") === inviati.preferenza ? [] : [`come ${ora.chi} riceve i soldi`]),
    ...(mezzoDaUsare(ora, netto, inviati.mezzo).mezzo === inviati.mezzo ? [] : ["il mezzo"]),
    ...(altroConto(ora, inviati) ? [`il conto in banca di ${ora.chi}`] : []),
  ]);
}

// Una casa con qualcosa da consegnare, com'è in coda, in cima ad «Al banco» di chi riceve e nella scheda della casa: tutto ciò
// che c'è da consegnare, e quanto resta tolto il compenso. Null se manca la regola.
export type DaConsegnareInElenco = Indirizzo & {
  casaId: string;
  chi: string | null;
  societa: string | null;
  dal: string;
  preferenza: Preferenza | null;
  mesi: string[];
  incassato: number;
  netto: number | null;
  // Va mandato: chi riceve preferisce il bonifico, o sono 5.000 € o più (sessione 6e). Gli altri passano a ritirare.
  conBonifico: boolean;
  mancaLaRegola: boolean;
};
export type RigaInElenco = Omit<DaConsegnareInElenco, "mesi" | "incassato" | "netto" | "conBonifico" | "mancaLaRegola"> & Pick<DaConsegnare, "mesi" | "trattenuto" | "regola">;
export function inElenco({ mesi, trattenuto, regola, ...casa }: RigaInElenco): DaConsegnareInElenco {
  const tutto = { id: "", giorno: "", chi: "", carta: null, parti: mesi.map((m) => ({ meseId: m.id, importo: m.incassato })) };
  const { incassato, netto } = ilRiepilogo({ mesi, trattenuto, regola, incassi: [tutto] }, { incassi: [""], correzioni: {} });
  return { ...casa, mesi: mesi.map((m) => m.mese), incassato, netto, conBonifico: casa.preferenza === "bonifico" || (netto ?? 0) >= SOGLIA_DEI_CONTANTI, mancaLaRegola: netto === null };
}

// --- Prima di dare altri soldi (fine del pezzo 6). Connetto non può sapere se una consegna è già stata fatta e non registrata:
// dove è possibile lo dice, e non ferma nessuno.
export function contabileInSospeso(caricate: readonly Omit<ContabileInSospeso, "id">[], oggi: string): string | null {
  const ultima = caricate.at(-1);
  if (!ultima) return null;
  return `${ultima.mia ? "Hai" : `${ultima.da} ha`} caricato una contabile per questa casa ${quandoRegistrato(ultima.il, oggi)}, e non è in nessuna consegna registrata. Prima di mandare altri soldi controlla se il bonifico è già partito.`;
}
export function consegnatoAMano(incassi: readonly Pick<IncassoDaConsegnare, "carta">[]): string | null {
  const fogli = incassi.flatMap((i) => (i.carta === null ? [] : [String(i.carta)]));
  if (fogli.length === 0) return null;
  const numeri = `n.\u00a0${fogli.length === 1 ? "" : `${fogli.slice(0, -1).join(", ")} e `}${fogli.at(-1) ?? ""}`;
  return fogli.length === 1
    ? `Pagato con la ricevuta di carta ${numeri}: controlla che non sia già stato consegnato a mano.`
    : `Pagati con le ricevute di carta ${numeri}: controlla che non siano già stati consegnati a mano.`;
}
// La cifra fissa si prende intera dal primo incasso: di un mese da prima di Connetto può essere già stata trattenuta. Il dubbio
// resta finché se ne propone ancora una parte («calcolato»), anche dopo un primo acconto più basso.
export const vaControllatoIlCompenso = (ora: Pick<DaConsegnare, "trattenuto" | "regola">, mese: Pick<MeseDaConsegnare, "daPrima">, calcolato: number | null) =>
  ora.trattenuto && ora.regola.come === "fisso" && mese.daPrima && (calcolato ?? 0) > 0;

// --- Che cosa impedisce di registrare, nell'ordine della pagina.
type DelMese = { meseId: string; mese: string };
export type Impedimento =
  | { perche: "incarico" }
  | { perche: "regola" }
  | { perche: "nessun-incasso" }
  | ({ perche: "compenso"; calcolato: number } & DelMese)
  | ({ perche: "compenso-troppo"; incassato: number } & DelMese)
  | ({ perche: "motivo" } & DelMese)
  | { perche: "niente-da-consegnare" }
  | { perche: "contanti"; giaOggi: number }
  // «manca»: non è ancora scritto niente.
  | { perche: "fattura"; manca?: true }
  | { perche: "rappresentante"; conBonifico?: true }
  // «sparita»: lo dice il server, se la contabile caricata non c'è più.
  | { perche: "contabile"; sparita?: true }
  | { perche: "nome" }
  | { perche: "data-della-delega" }
  | { perche: "delega-futura" }
  | { perche: "delega-prima"; dal: string; rappresentante: string }
  | { perche: "controllo" }
  // Un carattere che la ricevuta non può stampare: senza dirlo, la consegna fallirebbe ogni volta.
  | { perche: "non-si-stampa"; campo: `motivo-${string}` | "fattura" | "nome"; cosa: string }
  // Lo dice solo il server, che conosce le consegne di prima.
  | { perche: "delega-usata"; giorno: string };

export function cosaImpedisce(ora: DaConsegnare, campi: CampiDellaConsegna, oggi: string): Impedimento | null {
  const { righe, compenso, netto } = ilRiepilogo(ora, campi);
  if (righe.length === 0) return { perche: "nessun-incasso" };
  if (!ora.siConsegna) return { perche: "incarico" };
  if (righe.some((r) => r.calcolato === null)) return { perche: "regola" };
  for (const { id: meseId, mese, incassato, calcolato, motivo, errore } of righe) {
    if (errore === "compenso") return { perche: "compenso", meseId, mese, calcolato: calcolato ?? 0 };
    if (errore === "troppo") return { perche: "compenso-troppo", meseId, mese, incassato };
    if (errore === "motivo") return { perche: "motivo", meseId, mese };
    const cosa = cheNonSiStampa(motivo ?? "");
    if (cosa) return { perche: "non-si-stampa", campo: `motivo-${meseId}`, cosa };
  }
  if (!netto) return { perche: "niente-da-consegnare" };
  const conBonifico = campi.mezzo === "bonifico";
  if (!conBonifico && oltreIContanti(ora, netto)) return { perche: "contanti", giaOggi: ora.contantiOggi };
  const fattura = pulito(campi.fattura);
  if (compenso && !/\d/.test(fattura)) return { perche: "fattura", ...(!fattura && { manca: true as const }) };
  const nellaFattura = compenso ? cheNonSiStampa(fattura) : null;
  if (nellaFattura) return { perche: "non-si-stampa", campo: "fattura", cosa: nellaFattura };
  const { rappresentante } = ora;
  if (ora.societaId && !rappresentante) return { perche: "rappresentante", ...(conBonifico && { conBonifico }) };
  // I soldi arrivano sul conto di chi li riceve: nessuno li ritira per lui.
  if (conBonifico) return campi.contabile ? null : { perche: "contabile" };
  return campi.altraPersona ? cosaMancaAllaDelega(campi, rappresentante, oggi) : null;
}

function cosaMancaAllaDelega({ nome, delegaDel, controllata }: CampiDellaConsegna, rappresentante: DaConsegnare["rappresentante"], oggi: string): Impedimento | null {
  if (!/\p{L}.* .*\p{L}/u.test(pulito(nome))) return { perche: "nome" };
  const cosa = cheNonSiStampa(nome);
  if (cosa) return { perche: "non-si-stampa", campo: "nome", cosa };
  const del = leggiData(delegaDel);
  if (!("giorno" in del)) return { perche: "data-della-delega" };
  if (del.giorno > oggi) return { perche: "delega-futura" };
  // La delega di una società la dà chi la rappresenta oggi.
  if (rappresentante && del.giorno < rappresentante.dal) return { perche: "delega-prima", dal: rappresentante.dal, rappresentante: rappresentante.chi };
  return controllata ? null : { perche: "controllo" };
}

// --- Le parole.
export function inParole(i: Impedimento, chi: string): string {
  switch (i.perche) {
    case "incarico":
      return "Si consegna solo con l'incarico firmato da tutti, a chi possiede ancora la casa.";
    case "regola":
      return "Manca la regola del compenso: senza, non si sa quanto consegnare.";
    case "nessun-incasso":
      return "Spunta che cosa consegni.";
    case "compenso":
      return `Scrivi il compenso di ${meseDi(i.mese)}, per esempio ${importoScritto(i.calcolato)}.`;
    case "compenso-troppo":
      return `Il compenso di ${meseDi(i.mese)} non può superare quanto è arrivato, ${euro(i.incassato)}.`;
    case "motivo":
      return `Scrivi perché il compenso di ${meseDi(i.mese)} cambia.`;
    case "niente-da-consegnare":
      return "Il compenso prende tutta la somma: non resta niente da consegnare. Si consegna con il prossimo incasso.";
    case "contanti":
      return `In contanti si arriva al massimo a ${euro(SOGLIA_DEI_CONTANTI - 1)} al giorno per persona${
        i.giaOggi > 0 ? `, e oggi ${chi} ha già ricevuto ${euro(i.giaOggi)}` : ""
      }. Per questa somma serve un bonifico.`;
    case "fattura":
      return i.manca ? "Scrivi il numero della fattura del compenso." : "Il numero della fattura ha almeno una cifra, per esempio 12/2027.";
    case "rappresentante":
      return `${chi} non ha un rappresentante oggi: senza, nessuno può ${i.conBonifico ? "confermare il bonifico" : "ritirare"}.`;
    case "contabile":
      return i.sparita ? "La contabile non c'è più: caricala di nuovo." : "Carica la contabile del bonifico: il PDF della banca, una schermata o una foto del foglio.";
    case "nome":
      return "Scrivi nome e cognome di chi ritira.";
    case "data-della-delega":
      return "Scrivi la data della delega.";
    case "delega-futura":
      return "La delega ha una data che deve ancora venire: ricontrollala sul foglio.";
    case "delega-prima":
      return `La delega è di prima ${delGiorno(i.dal)}, quando ${i.rappresentante} ha cominciato a rappresentare ${chi}: ne serve una nuova.`;
    case "controllo":
      return "Spunta che hai controllato la delega e il documento d'identità.";
    case "non-si-stampa":
      return i.campo === "nome"
        ? `Scrivi il nome in lettere latine: «${i.cosa}» sulla ricevuta non si può stampare.`
        : `Togli «${i.cosa}» ${i.campo === "fattura" ? "dal numero della fattura" : "da «Perché»"}: sulla ricevuta non si può stampare.`;
    case "delega-usata":
      return `Questa delega è già servita ${ilGiorno(i.giorno)}. Vale per un ritiro solo: ne serve una nuova.`;
  }
}

// A chi arriva secondo: quanto, a chi, chi l'ha registrato e quando (storia 2, passo 5).
export type GiaConsegnato = { modulo: string; da: string; il: string; importo: number; ritira: string; mezzo: MezzoDellaConsegna };
export const giaConsegnato = (g: Omit<GiaConsegnato, "modulo">, oggi: string) =>
  `Già consegnato${g.mezzo === "bonifico" ? " con bonifico" : ""}: ${euro(g.importo)} a ${g.ritira}. L'ha registrato ${g.da} ${quandoRegistrato(g.il, oggi)}.`;

// Il campo del modulo a cui si riferisce ogni motivo.
export function campoDi(i: Impedimento): string | null {
  switch (i.perche) {
    case "compenso":
    case "compenso-troppo":
      return `compenso-${i.meseId}`;
    case "motivo":
      return `motivo-${i.meseId}`;
    case "fattura":
    case "nome":
    case "contabile":
      return i.perche;
    case "data-della-delega":
    case "delega-futura":
    case "delega-prima":
    case "delega-usata":
      return "delega-del";
    case "controllo":
      return "controllata";
    case "non-si-stampa":
      return i.campo;
    default:
      return null;
  }
}

// Dopo: chi ha preso i soldi, e per chi. «Ritirata da Davide Serra, per delega di Marta Ferri del 4 febbraio 2027.»
type AChiEAndata = { chi: string; ritira: string; delegaDel: string | null; rappresentante: string | null; mezzo: MezzoDellaConsegna };
export function chiHaRitirato(c: AChiEAndata, adesso = false): string {
  if (c.mezzo === "bonifico") return `Inviata con bonifico a ${c.chi}.`.replace(/\.\.$/, ".");
  const perLaSocieta = c.rappresentante ? `, per ${c.chi}` : "";
  const delega = c.delegaDel ? `, per delega di ${c.rappresentante ?? c.chi} ${delGiorno(c.delegaDel)}` : "";
  // «S.r.l.» ha già il suo punto.
  return `${adesso ? "Ritira" : "Ritirata da"} ${c.ritira}${perLaSocieta}${delega}.`.replace(/\.\.$/, ".");
}

// Un bonifico è arrivato quando chi lo riceve preme «Ricevuto» (sessione 6e): per una società, chi la rappresenta quel giorno.
export const statoDelBonifico = (c: Pick<AChiEAndata, "chi" | "rappresentante"> & { conferma: { da: string; il: string } | null }, oggi: string) =>
  (c.conferma ? `«Ricevuto» di ${c.conferma.da} ${quandoRegistrato(c.conferma.il, oggi)}.` : `Manca il «Ricevuto» di ${c.rappresentante ? "chi rappresenta " : ""}${c.chi}.`).replace(/\.\.$/, ".");

// I passi con «Consegna … e fai firmare» sono per chi l'ha appena registrata. A chi la riapre più tardi, o da un altro computer,
// direbbero di dare di nuovo dei soldi già dati (revisione della 6c).
const APPENA_MS = 30 * 60_000;
export const appenaRegistrata = (c: { mia: boolean; il: string }, adesso: Date) => c.mia && adesso.getTime() - new Date(c.il).getTime() < APPENA_MS;

// Il compenso nel conto della pagina, come sul foglio.
export const ilCompenso = (trattenuto: boolean, compenso: number) => (!trattenuto ? "nessuno" : compenso ? `− ${euro(compenso)}` : euro(0));

export const paginaDellaConsegna = (casaId: string, modulo?: string) => `/lavoro/case/${encodeURIComponent(casaId)}/consegna${modulo ? `?modulo=${encodeURIComponent(modulo)}` : ""}`;
// Dove la pagina chiede il foglio prima di registrare (lavoro-consegna-anteprima.ts).
export const anteprimaDellaRicevuta = (casaId: string) => `/lavoro/case/${encodeURIComponent(casaId)}/consegna/anteprima`;
