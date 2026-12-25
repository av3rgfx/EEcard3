// L'incarico di gestione come lo mostrano le pagine (sessione 3a; PRODUCT.md §10.2, DESIGN.md, «Al banco», scelte
// dell'agente A–D e M del pezzo 3): un file senza «.server», perché dati, mancanti e parole servono anche ai componenti.
// Le regole sono in incarico.server.ts e nel database (migrazioni 0016 e 0027).
import { REGOLA_VUOTA, regolaCompleta, regolaInParole, type RegolaScritta } from "./compenso.ts";

export type DovePaga = "agenzia" | "bonifico-ee" | "bonifico-proprietario";
export type Preferenza = "agenzia" | "bonifico";
export type Indicata = { tipo: "persona"; id: string } | { tipo: "societa"; id: string };

// I dati del design approvato (27/10/2026) e, dalla sessione 6a, la regola del compenso: vuoti finché non si scrivono.
export type DatiDellIncarico = {
  termineGiorni: number | null;
  parziali: boolean | null;
  compensoTrattenuto: boolean | null;
  // Come si calcola il compenso trattenuto (sessione 6a): vuota se non si trattiene, o non ancora scritta.
  regola: RegolaScritta;
  dovePaga: DovePaga | null;
  indicata: Indicata | null;
  numeroVisibile: boolean | null;
};
export type DatoDellIncarico = "termine" | "parziali" | "compenso" | "regola" | "dove" | "indicata" | "numero";

export const DATI_VUOTI: DatiDellIncarico = {
  termineGiorni: null,
  parziali: null,
  compensoTrattenuto: null,
  regola: REGOLA_VUOTA,
  dovePaga: null,
  indicata: null,
  numeroVisibile: null,
};

// Con il bonifico al proprietario il denaro non passa da ƎE: niente termine né compenso, e si sceglie se l'inquilino
// vede il numero del proprietario (D24). Lo stesso conto lo fa il database (funzione incarico_completo).
export const passaDaEE = (d: Pick<DatiDellIncarico, "dovePaga">) => d.dovePaga !== "bonifico-proprietario";

// Il compenso si trattiene, ma non si sa quanto: prima della firma è un dato che manca; in un incarico già firmato, di
// prima della sessione 6a, si aggiunge dalla scheda della casa (scelta K del pezzo 6).
export const senzaRegola = (d: Pick<DatiDellIncarico, "dovePaga" | "compensoTrattenuto" | "regola">) =>
  passaDaEE(d) && d.compensoTrattenuto === true && regolaCompleta(d.regola) === null;

// I dati che mancano, nell'ordine del modulo.
export function cosaManca(d: DatiDellIncarico): DatoDellIncarico[] {
  const vuoti: [DatoDellIncarico, boolean][] = [
    ["termine", passaDaEE(d) && d.termineGiorni === null],
    ["parziali", d.parziali === null],
    ["compenso", passaDaEE(d) && d.compensoTrattenuto === null],
    ["regola", senzaRegola(d)],
    ["dove", d.dovePaga === null],
    ["indicata", d.indicata === null],
    ["numero", d.dovePaga === "bonifico-proprietario" && d.numeroVisibile === null],
  ];
  return vuoti.filter(([, manca]) => manca).map(([dato]) => dato);
}

const NOMI_DEI_DATI: Record<DatoDellIncarico, string> = {
  termine: "il termine per la consegna",
  parziali: "se si accettano pagamenti parziali",
  compenso: "se il compenso di ƎE si trattiene",
  regola: "come si calcola il compenso di ƎE",
  dove: "dove paga l'inquilino",
  indicata: "a chi si consegna il canone",
  numero: "se l'inquilino vede il numero della proprietà",
};

// Il perché di «Stampa l'incarico» spento (scelta A): «Manca a chi si consegna il canone.»
export function percheSpento(mancano: readonly DatoDellIncarico[]): string | null {
  if (mancano.length === 0) return null;
  const nomi = mancano.map((m) => NOMI_DEI_DATI[m]);
  const elenco = nomi.length === 1 ? (nomi[0] ?? "") : `${nomi.slice(0, -1).join(", ")} e ${nomi.at(-1) ?? ""}`;
  return mancano.length === 1 ? `Manca ${elenco}: scrivilo e salva i dati.` : `Mancano ${elenco}: scrivili e salva i dati.`;
}

export const DOVE_PAGA_IN_PAROLE: Record<DovePaga, string> = {
  agenzia: "in agenzia, solo contanti",
  "bonifico-ee": "con bonifico sul conto di ƎE",
  "bonifico-proprietario": "con bonifico sul conto della proprietà",
};

// Una firma registrata, come la leggono le pagine (scelta C): chi ha firmato il foglio, per chi, il giorno e la fonte.
export type Firma = {
  firmataDa: string;
  giorno: string;
  fonte: "banco" | "foglio-riportato";
  portatoDa: string | null;
  delegaDel: string | null;
};
export type Rappresentanza = {
  personaId: string;
  nome: string;
  documento: "visura-camerale" | "altro";
  documentoNota: string | null;
  documentoDel: string;
};
// L'adesione da proprietario di chi firma (sessione 3b; scelta F): una per persona o per società, con il giorno della
// firma e chi l'ha firmata (per una società, il suo rappresentante di quel giorno). Vale per tutte le sue case.
export type AdesioneDelFirmatario = { giorno: string; firmataDa: string };
// Chi deve firmare la versione in vigore: ogni proprietario di oggi; per una società il suo rappresentante di oggi.
// «forma»: quella scelta dalla persona per il ruolo («Adesione da proprietaria»); vuota, testi senza genere (scelta Q).
export type Firmatario =
  | {
      tipo: "persona";
      personaId: string;
      nome: string;
      forma: "femminile" | "maschile" | null;
      firma: Firma | null;
      adesione: AdesioneDelFirmatario | null;
    }
  | {
      tipo: "societa";
      societaId: string;
      ragioneSociale: string;
      partitaIva: string;
      sede: string;
      rappresentante: Rappresentanza | null;
      firma: Firma | null;
      adesione: AdesioneDelFirmatario | null;
    };
export const nomeDelFirmatario = (f: Firmatario) => (f.tipo === "persona" ? f.nome : f.ragioneSociale);
export const idDelFirmatario = (f: Firmatario) => (f.tipo === "persona" ? f.personaId : f.societaId);

// L'incarico in vigore di una casa con le sue firme. «versione» vuota: i dati non sono mai stati salvati.
export type StatoDellIncarico = {
  versione: number | null;
  salvatoIl: string | null;
  dati: DatiDellIncarico;
  preferenza: Preferenza | null;
  mancano: DatoDellIncarico[];
  firmatari: Firmatario[];
  // Dalla prima firma i dati non cambiano più (scelta D).
  bloccato: boolean;
};

// «manca la firma di Paolo Gentile» (scheda e coda), solo dopo la prima firma: prima manca l'incarico intero.
export function chiNonHaFirmato(stato: Pick<StatoDellIncarico, "firmatari">): string[] {
  return stato.firmatari.filter((f) => !f.firma).map(nomeDelFirmatario);
}
export function inElenco(nomi: readonly string[]): string {
  return nomi.length <= 1 ? (nomi[0] ?? "") : `${nomi.slice(0, -1).join(", ")} e ${nomi.at(-1) ?? ""}`;
}

// L'adesione della proprietà c'è se almeno un proprietario di oggi l'ha firmata (PRODUCT.md §10.2, punto 3): la prima,
// nell'ordine dei proprietari.
export const adesioneDellaProprieta = (firmatari: readonly Firmatario[]) => firmatari.find((f) => f.adesione) ?? null;

// I dati della locazione in corso senza i quali il canone del mese non si apre, e quindi la casa non si attiva (sessione
// 4a; decisioni dell'utente del 21/12/2026). Quali mancano lo dice il database (funzione mancano_per_il_mese, migrazione
// 0019) e, nella scheda della casa, «mancanti» (case.server.ts), con i nomi dei campi del foglio della locazione.
export const DATI_DEL_CANONE = ["decorrenza", "canone", "oneri", "giornoDiScadenza"] as const;
export type DatoDelCanone = (typeof DATI_DEL_CANONE)[number];
const DATO_IN_PAROLE: Record<DatoDelCanone, { nome: string; conArticolo: string }> = {
  decorrenza: { nome: "decorrenza", conArticolo: "la decorrenza" },
  canone: { nome: "canone", conArticolo: "il canone" },
  oneri: { nome: "oneri accessori", conArticolo: "gli oneri accessori" },
  giornoDiScadenza: { nome: "giorno entro cui si paga", conArticolo: "il giorno entro cui si paga" },
};
const unoSolo = (dati: readonly DatoDelCanone[]) => (dati.length === 1 ? DATO_IN_PAROLE[dati[0] ?? "canone"] : null);
// «manca il canone», ma «mancano gli oneri accessori» anche da soli.
const alPlurale = (dati: readonly DatoDelCanone[]) => dati.length > 1 || dati[0] === "oneri";

// Tutti per nome, per la scheda della casa e «Da chiudere»: «mancano il canone e gli oneri accessori», «mancano anche …».
export const datiDelCanoneInParole = (dati: readonly DatoDelCanone[], anche = false) =>
  `${alPlurale(dati) ? "mancano" : "manca"} ${anche ? "anche " : ""}${inElenco(dati.map((d) => DATO_IN_PAROLE[d].conArticolo))}`;
export const siCopianoDalContratto = (dati: readonly DatoDelCanone[]) => (alPlurale(dati) ? "si copiano dal contratto" : "si copia dal contratto");

// Cosa manca per attivare la casa (coda, «Da chiudere» e conferme al banco; scelta K, sessione 3b): l'incarico intero
// finché nessuno ha firmato, poi le firme che mancano; l'adesione della proprietà, se nessuno l'ha ancora; e, dalla
// sessione 4a, i dati del canone: uno solo con il suo nome, di più tutti insieme, perché la riga della coda resti breve.
export function cosaMancaPerAttivare(firmatari: readonly Firmatario[], datiMancanti: readonly DatoDelCanone[]): string {
  const mancano = chiNonHaFirmato({ firmatari: [...firmatari] });
  const nessunaFirma = mancano.length === firmatari.length;
  const cose = [
    ...(nessunaFirma ? ["l'incarico di gestione"] : mancano.length > 0 ? [`la firma di ${inElenco(mancano)}`] : []),
    ...(adesioneDellaProprieta(firmatari) ? [] : ["l'adesione della proprietà"]),
    ...(datiMancanti.length === 0 ? [] : [unoSolo(datiMancanti)?.conArticolo ?? "i dati del canone"]),
  ];
  // La casa appena creata, la riga più frequente della coda: breve.
  if (nessunaFirma && !adesioneDellaProprieta(firmatari))
    return `mancano ${inElenco(["incarico", "adesione", ...(datiMancanti.length === 0 ? [] : [unoSolo(datiMancanti)?.nome ?? "dati del canone"])])}`;
  if (cose.length === 0) return "non manca niente";
  const soloDati = cose.length === 1 && datiMancanti.length > 0;
  return `${cose.length > 1 || (soloDati && alPlurale(datiMancanti)) ? "mancano" : "manca"} ${inElenco(cose)}`;
}

// Cosa manca all'incarico perché «Dove si paga» si stampi (sessione 3c; proposta 3 del pezzo 3): la versione in vigore
// firmata da tutti i proprietari di oggi, senza guardare l'adesione. Null se non manca niente.
export function cosaMancaAllIncarico(stato: Pick<StatoDellIncarico, "versione" | "firmatari" | "mancano">): string | null {
  const mancano = chiNonHaFirmato(stato);
  if (stato.versione === null || stato.mancano.length > 0 || stato.firmatari.length === 0 || mancano.length === stato.firmatari.length)
    return "manca l'incarico di gestione";
  return mancano.length > 0 ? `manca la firma di ${inElenco(mancano)}` : null;
}

// «trattenuto dal canone: 5% di canone e spese, IVA compresa».
function compensoInParole(d: DatiDellIncarico): string | null {
  if (!passaDaEE(d) || d.compensoTrattenuto === null) return null;
  if (!d.compensoTrattenuto) return "non trattenuto dal canone";
  const regola = regolaCompleta(d.regola);
  return regola ? `trattenuto dal canone: ${regolaInParole(regola)}` : "trattenuto dal canone";
}

// Il giorno da cui vale la regola del compenso: quello dell'ultima firma, quando hanno firmato tutti. Vale per i canoni
// non ancora consegnati; una decorrenza diversa arriva con i cambi di una casa attiva (pezzo 17-bis).
export function regolaValeDal(stato: Pick<StatoDellIncarico, "dati" | "firmatari">): string | null {
  const giorni = stato.firmatari.map((f) => f.firma?.giorno ?? null);
  if (regolaCompleta(stato.dati.regola) === null || giorni.length === 0 || giorni.includes(null)) return null;
  return giorni.filter((g) => g !== null).sort().at(-1) ?? null;
}

export const COMPENSO = "Compenso di ƎE";
// I dati in parole, per la carta «Da chiudere» quando sono firmati e per il foglio da stampare: il foglio dice anche da
// quando vale il compenso.
export const A_CHI_SI_CONSEGNA = "A chi si consegna il canone";
export function datiInParole(d: DatiDellIncarico, firmatari: readonly Firmatario[], { sulFoglio = false } = {}): { etichetta: string; valore: string }[] {
  const indicata = d.indicata ? firmatari.find((f) => f.tipo === d.indicata?.tipo && idDelFirmatario(f) === d.indicata.id) : undefined;
  const righe: { etichetta: string; valore: string | null }[] = [
    { etichetta: "Consegna del canone", valore: passaDaEE(d) && d.termineGiorni !== null ? `entro ${String(d.termineGiorni)} giorni dall'incasso` : null },
    { etichetta: "Pagamenti parziali", valore: d.parziali === null ? null : d.parziali ? "accettati" : "non accettati" },
    { etichetta: COMPENSO, valore: compensoInParole(d) },
    {
      etichetta: "Il compenso vale",
      valore: sulFoglio && regolaCompleta(d.regola) ? "dal giorno in cui firmano tutti, per i canoni non ancora consegnati" : null,
    },
    { etichetta: "Dove paga l'inquilino", valore: d.dovePaga ? DOVE_PAGA_IN_PAROLE[d.dovePaga] : null },
    { etichetta: A_CHI_SI_CONSEGNA, valore: indicata ? nomeDelFirmatario(indicata) : null },
    {
      etichetta: "Numero della proprietà",
      valore: passaDaEE(d) || d.numeroVisibile === null ? null : d.numeroVisibile ? "visibile all'inquilino" : "non visibile all'inquilino",
    },
  ];
  return righe.flatMap((r) => (r.valore === null ? [] : [{ etichetta: r.etichetta, valore: r.valore }]));
}
