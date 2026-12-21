// L'incarico di gestione come lo mostrano le pagine (sessione 3a; PRODUCT.md §10.2, DESIGN.md, «Al banco», scelte
// dell'agente A–D e M del pezzo 3): un file senza «.server», perché dati, mancanti e parole servono anche ai componenti.
// Le regole sono in incarico.server.ts e nel database (migrazione 0016).

export type DovePaga = "agenzia" | "bonifico-ee" | "bonifico-proprietario";
export type Preferenza = "agenzia" | "bonifico";
export type Indicata = { tipo: "persona"; id: string } | { tipo: "societa"; id: string };

// I sei dati del design approvato (27/10/2026), vuoti finché non si scrivono.
export type DatiDellIncarico = {
  termineGiorni: number | null;
  parziali: boolean | null;
  compensoTrattenuto: boolean | null;
  dovePaga: DovePaga | null;
  indicata: Indicata | null;
  numeroVisibile: boolean | null;
};
export type DatoDellIncarico = "termine" | "parziali" | "compenso" | "dove" | "indicata" | "numero";

export const DATI_VUOTI: DatiDellIncarico = {
  termineGiorni: null,
  parziali: null,
  compensoTrattenuto: null,
  dovePaga: null,
  indicata: null,
  numeroVisibile: null,
};

// Con il bonifico al proprietario il denaro non passa da ƎE: niente termine né compenso, e si sceglie se l'inquilino
// vede il numero del proprietario (D24). Lo stesso conto lo fa il database (funzione incarico_completo).
export const passaDaEE = (d: Pick<DatiDellIncarico, "dovePaga">) => d.dovePaga !== "bonifico-proprietario";

// I dati che mancano, nell'ordine del modulo.
export function cosaManca(d: DatiDellIncarico): DatoDellIncarico[] {
  const vuoti: [DatoDellIncarico, boolean][] = [
    ["termine", passaDaEE(d) && d.termineGiorni === null],
    ["parziali", d.parziali === null],
    ["compenso", passaDaEE(d) && d.compensoTrattenuto === null],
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

// Cosa manca per attivare la casa (coda, «Da chiudere» e scheda; scelta K, sessione 3b): l'incarico intero finché nessuno
// ha firmato, poi le firme che mancano; l'adesione della proprietà, se nessuno l'ha ancora; e, dalla sessione 4a, il giorno
// entro cui si paga, dalla locazione in corso. Una casa senza proprietari aspetta prima di tutto incarico e adesione.
export function cosaMancaPerAttivare(firmatari: readonly Firmatario[], conIlGiorno: boolean): string {
  const mancano = chiNonHaFirmato({ firmatari: [...firmatari] });
  const nessunaFirma = mancano.length === firmatari.length;
  const cose = [
    ...(nessunaFirma ? ["l'incarico di gestione"] : mancano.length > 0 ? [`la firma di ${inElenco(mancano)}`] : []),
    ...(adesioneDellaProprieta(firmatari) ? [] : ["l'adesione della proprietà"]),
    ...(conIlGiorno ? [] : ["il giorno entro cui si paga"]),
  ];
  // La casa appena creata, la riga più frequente della coda: breve.
  if (nessunaFirma && !adesioneDellaProprieta(firmatari)) return conIlGiorno ? "mancano incarico e adesione" : "mancano incarico, adesione e giorno entro cui si paga";
  if (cose.length === 0) return "non manca niente";
  return `${cose.length === 1 ? "manca" : "mancano"} ${inElenco(cose)}`;
}

// Cosa manca all'incarico perché «Dove si paga» si stampi (sessione 3c; proposta 3 del pezzo 3): la versione in vigore
// firmata da tutti i proprietari di oggi, senza guardare l'adesione. Null se non manca niente.
export function cosaMancaAllIncarico(stato: Pick<StatoDellIncarico, "versione" | "firmatari" | "mancano">): string | null {
  const mancano = chiNonHaFirmato(stato);
  if (stato.versione === null || stato.mancano.length > 0 || stato.firmatari.length === 0 || mancano.length === stato.firmatari.length)
    return "manca l'incarico di gestione";
  return mancano.length > 0 ? `manca la firma di ${inElenco(mancano)}` : null;
}

// I dati in parole, per la carta «Da chiudere» quando sono firmati e per il foglio da stampare.
export function datiInParole(d: DatiDellIncarico, firmatari: readonly Firmatario[]): { etichetta: string; valore: string }[] {
  const indicata = d.indicata ? firmatari.find((f) => f.tipo === d.indicata?.tipo && idDelFirmatario(f) === d.indicata.id) : undefined;
  const righe: { etichetta: string; valore: string | null }[] = [
    { etichetta: "Consegna del canone", valore: passaDaEE(d) && d.termineGiorni !== null ? `entro ${String(d.termineGiorni)} giorni dall'incasso` : null },
    { etichetta: "Pagamenti parziali", valore: d.parziali === null ? null : d.parziali ? "accettati" : "non accettati" },
    {
      etichetta: "Compenso di ƎE",
      valore: !passaDaEE(d) || d.compensoTrattenuto === null ? null : d.compensoTrattenuto ? "trattenuto dal canone" : "non trattenuto dal canone",
    },
    { etichetta: "Dove paga l'inquilino", valore: d.dovePaga ? DOVE_PAGA_IN_PAROLE[d.dovePaga] : null },
    { etichetta: "A chi si consegna il canone", valore: indicata ? nomeDelFirmatario(indicata) : null },
    {
      etichetta: "Numero della proprietà",
      valore: passaDaEE(d) || d.numeroVisibile === null ? null : d.numeroVisibile ? "visibile all'inquilino" : "non visibile all'inquilino",
    },
  ];
  return righe.flatMap((r) => (r.valore === null ? [] : [{ etichetta: r.etichetta, valore: r.valore }]));
}
