// La riga «chi è e dove» sotto il nome di una persona (DESIGN.md, «Richieste del collaboratore di ƎE», «Schermate»,
// «Chi è e dove, e ricerca per indirizzo»; decisione dell'utente del 19/12/2026): la casa e il rapporto con la casa,
// con verbi senza genere, nella ricerca, sotto il titolo della pagina della persona, nei fogli «Fermare l'accesso» e
// «Riaprire l'accesso» e in «Fermi da soli». Niente database qui: le righe arrivano già lette.
//
// Scelte dell'agente (reversibili): il comune c'è sempre, perché la stessa via sta in più comuni; prima i rapporti di
// oggi (la proprietà prima dell'affitto), poi quelli che cominciano più avanti, poi il più recente di quelli finiti;
// «e altre 2» conta le altre case dello stesso tempo (oggi e più avanti, oppure solo quelle di prima).

export type Indirizzo = { via: string; civico: string; interno: string | null; comune: string };
// «dal» vuoto: l'ingresso è ancora «da inserire» (la casa in preparazione, sessione 2b); conta come un rapporto che
// comincerà.
export type RapportoConLaCasa = Indirizzo & { casaId: string; tipo: "proprieta" | "inquilino"; dal: string | null; al: string | null };

export const indirizzoBreve = (c: Indirizzo) => `${c.via} ${c.civico}${c.interno ? `, int. ${c.interno}` : ""}, ${c.comune}`;

// «2023-12-31» → «31/12/2023».
export const data = (giorno: string) => giorno.split("-").reverse().join("/");

type Tempo = "oggi" | "dopo" | "prima";
const tempo = (r: { dal: string | null; al: string | null }, oggi: string): Tempo =>
  r.dal === null || r.dal > oggi ? "dopo" : r.al !== null && r.al < oggi ? "prima" : "oggi";
const dalGiorno = (dal: string | null) => (dal === null ? ", ingresso da inserire" : ` dal ${data(dal)}`);

// La frase di un rapporto, senza le altre case.
export function rapportoInParole(r: RapportoConLaCasa, oggi: string): string {
  const dove = indirizzoBreve(r);
  const quando = tempo(r, oggi);
  if (r.tipo === "proprieta") {
    if (quando === "oggi") return `possiede ${dove}`;
    return quando === "dopo" ? `proprietà${dalGiorno(r.dal)} · ${dove}` : `proprietà fino al ${data(r.al ?? r.dal ?? "")} · ${dove}`;
  }
  if (quando === "oggi") return `in affitto · ${dove}`;
  return quando === "dopo" ? `in affitto${dalGiorno(r.dal)} · ${dove}` : `in affitto fino al ${data(r.al ?? r.dal ?? "")} · ${dove}`;
}

// Lo stesso rapporto visto dalla casa, senza l'indirizzo: «in affitto fino al 31/12/2023», «proprietà».
export function rapportoSenzaIndirizzo(r: { tipo: RapportoConLaCasa["tipo"]; dal: string | null; al: string | null }, oggi: string): string {
  const quando = tempo(r, oggi);
  const parola = r.tipo === "proprieta" ? "proprietà" : "in affitto";
  if (quando === "oggi") return parola;
  return quando === "dopo" ? `${parola}${dalGiorno(r.dal)}` : `${parola} fino al ${data(r.al ?? r.dal ?? "")}`;
}

const ORDINE: Record<Tempo, number> = { oggi: 0, dopo: 1, prima: 2 };

// Prima i rapporti di oggi (la proprietà prima dell'affitto), poi quelli che cominciano più avanti (il più vicino),
// poi quelli finiti (il più recente).
export function inOrdine<R extends RapportoConLaCasa>(rapporti: readonly R[], oggi: string): R[] {
  return [...rapporti].sort(
    (a, b) =>
      ORDINE[tempo(a, oggi)] - ORDINE[tempo(b, oggi)] ||
      // Oggi la proprietà prima dell'affitto; più avanti il più vicino; di prima il più recente.
      (tempo(a, oggi) === "oggi" ? (a.tipo === b.tipo ? 0 : a.tipo === "proprieta" ? -1 : 1) : 0) ||
      (tempo(a, oggi) === "dopo" ? (a.dal ?? "9999").localeCompare(b.dal ?? "9999") : 0) ||
      (b.al ?? "").localeCompare(a.al ?? "") ||
      a.casaId.localeCompare(b.casaId),
  );
}

// Una società che la persona rappresenta o ha rappresentato, con le date della rappresentanza (pezzo 2-bis).
export type Rappresentanza = { ragioneSociale: string; dal: string; al: string | null };

// Dopo le case, «rappresenta Glicini Immobiliare S.r.l.» o «rappresentava Glicini Immobiliare S.r.l. fino al 14/01/2027»
// (DESIGN.md, «La casa di una società», «Ricerca»). Prima le società di oggi, dalla rappresentanza più recente; se non
// ce n'è, la più recente di prima.
// Una rappresentanza che comincia più avanti (la data si scrive mai dopo oggi, ma il giorno può non essere ancora
// arrivato in un altro fuso) conta come di oggi, con il giorno.
export function rappresentanzaInParole(rappresentanze: readonly Rappresentanza[], oggi: string): string | null {
  const diOggi = rappresentanze.filter((r) => r.al === null || r.al >= oggi).sort((a, b) => b.dal.localeCompare(a.dal));
  const prima = diOggi[0];
  if (prima) {
    const altre = diOggi.length - 1;
    let coda = "";
    if (altre === 1) coda = " e un'altra società";
    else if (altre > 1) coda = ` e altre ${String(altre)} società`;
    return `rappresenta ${prima.ragioneSociale}${prima.dal > oggi ? ` dal ${data(prima.dal)}` : ""}${coda}`;
  }
  const finita = [...rappresentanze].sort((a, b) => (b.al ?? "").localeCompare(a.al ?? ""))[0];
  return finita?.al ? `rappresentava ${finita.ragioneSociale} fino al ${data(finita.al)}` : null;
}

export function chiEDove(rapporti: readonly RapportoConLaCasa[], oggi: string, rappresentanze: readonly Rappresentanza[] = []): string {
  const case_ = leCase(rapporti, oggi);
  const societa = rappresentanzaInParole(rappresentanze, oggi);
  if (!societa) return case_ ?? "nessuna casa ancora";
  return case_ ? `${case_} · ${societa}` : societa;
}

function leCase(rapporti: readonly RapportoConLaCasa[], oggi: string): string | null {
  const ordinati = inOrdine(rapporti, oggi);
  const primo = ordinati[0];
  if (!primo) return null;
  const diPrima = tempo(primo, oggi) === "prima";
  const altre = new Set(
    ordinati.filter((r) => r.casaId !== primo.casaId && (tempo(r, oggi) === "prima") === diPrima).map((r) => r.casaId),
  ).size;
  const coda = altre === 0 ? "" : altre === 1 ? " e un'altra" : ` e altre ${String(altre)}`;
  return `${rapportoInParole(primo, oggi)}${coda}`;
}

const elenco = (nomi: readonly string[]) =>
  nomi.length <= 1 ? (nomi[0] ?? "") : `${nomi.slice(0, -1).join(", ")} e ${nomi.at(-1) ?? ""}`;

// Sotto l'indirizzo di una casa trovata: chi la possiede e chi ci abita oggi. Senza nessuno oggi, da quando comincia il
// prossimo affitto, se il giorno c'è: la persona, nella stessa ricerca, dice «in affitto dal …».
export function chiAbita(proprietari: readonly string[], inquilini: readonly string[], dalProssimo: string | null = null): string {
  const di = proprietari.length > 0 ? `di ${elenco(proprietari)}` : "nessun proprietario ancora";
  if (inquilini.length === 0) return `${di} · ${dalProssimo ? `in affitto${dalGiorno(dalProssimo)}` : "nessuno in affitto"}`;
  return `${di} · ${inquilini.length === 1 ? "ci abita" : "ci abitano"} ${elenco(inquilini)}`;
}
