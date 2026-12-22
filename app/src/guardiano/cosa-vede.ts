import { data, indirizzoBreve, rapportoSenzaIndirizzo, type RapportoConLaCasa } from "../lavoro/chi-e-dove.ts";
import { decidi, NESSUNA_FONTE, TABELLA, VOCI, type Fonti, type PerLaSocieta, type Periodo, type Voce } from "./tabella.ts";

// «Cosa vede Luca in Connetto» per l'operatore (DESIGN.md, «Spazio dell'operatore», «Al banco», decisione dell'utente
// del 19/12/2026): in parole, una riga per casa con il rapporto, «Vede: …» e «Non vede: …», presa dalla stessa tabella
// che decide i permessi. Qui la decisione è quella del guardiano (decidi, con le stesse fonti con le date che il
// guardiano legge dal database); lo controlla tests/cosa-vede.test.ts. Niente database: i rapporti arrivano già letti.

// Un rapporto della persona con una casa; per l'affitto anche la sua locazione e quando finisce. «attivaDal»: da quando
// la casa è attiva, vuoto se non lo è ancora (PRODUCT.md §10.7, «Casa non ancora attiva»).
export type RapportoDellaPersona = RapportoConLaCasa & { locazioneId: string | null; locazioneAl: string | null; attivaDal: string | null };

// Una società che la persona rappresenta o ha rappresentato, con i rapporti della società con le case (sessione 2-bis c):
// la persona vede ciò che vedrebbe la società, finché la rappresenta (PRODUCT.md §10.2 e §10.7).
export type RappresentanzaConLeCase = {
  societaId: string;
  ragioneSociale: string;
  dal: string;
  al: string | null;
  rapporti: RapportoDellaPersona[];
};
type Per = Omit<RappresentanzaConLeCase, "rapporti">;

export type VoceVista = { voce: Voce; come: string; solaLettura: boolean; finoAl: string | null };
export type RigaDellaCarta = {
  casaId: string;
  // La locazione della riga dell'affitto; vuota per la proprietà, che vede le voci di ogni locazione della casa.
  locazioneId: string | null;
  indirizzo: string;
  rapporto: RapportoDellaPersona;
  // La società per cui la persona ha questo rapporto, se lo ha come suo rappresentante.
  per: Per | null;
  vede: VoceVista[];
  nonVede: { voce: Voce }[];
};
// I dati delle società che rappresenta o ha rappresentato: «vede» li vede oggi (riga «dati della società» di §10.7).
export type SocietaDellaCarta = { societaId: string; ragioneSociale: string; dal: string; al: string | null; vede: boolean };
export type Carta = { oggi: string; case: RigaDellaCarta[]; suoi: VoceVista[]; societa: SocietaDellaCarta[] };

const periodo = (r: { dal: string | null; al: string | null }): Periodo => ({ dal: r.dal, al: r.al });
const piuRecente = <R extends { al: string | null }>(rr: readonly R[]) => [...rr].sort((a, b) => (b.al ?? "9999").localeCompare(a.al ?? "9999"))[0];

function riga(rapporto: RapportoDellaPersona, per: Per | null, fontiCasa: Fonti, fontiLocazione: Fonti, oggi: string): RigaDellaCarta {
  const vede: VoceVista[] = [];
  const nonVede: { voce: Voce }[] = [];
  for (const voce of VOCI) {
    const contenitore = TABELLA[voce].contenitore;
    if (contenitore === "persona" || contenitore === "societa") continue;
    const permesso = decidi(voce, contenitore === "locazione" ? fontiLocazione : fontiCasa, oggi);
    if (permesso) vede.push({ voce, come: permesso.come, solaLettura: permesso.solaLettura, finoAl: permesso.finoAl });
    else nonVede.push({ voce });
  }
  return { casaId: rapporto.casaId, locazioneId: rapporto.locazioneId, indirizzo: indirizzoBreve(rapporto), rapporto, per, vede, nonVede };
}

// Una riga per rapporto con la casa: la proprietà (una per chi possiede: la persona o una società che rappresenta) e
// ogni locazione. Le risposte di ogni riga sono quelle del guardiano, che dà l'unione di tutti i ruoli della persona
// nella casa (scelta L del ticket della casa di una società): per sé e per ogni società che rappresenta.
export function cosaVedeLaPersona(
  rapporti: readonly RapportoDellaPersona[],
  oggi: string,
  rappresentanze: readonly RappresentanzaConLeCase[] = [],
): Carta {
  type Sorgente = { rapporto: RapportoDellaPersona; per: Per | null };
  const sorgenti: Sorgente[] = [
    ...rapporti.map((rapporto) => ({ rapporto, per: null })),
    ...rappresentanze.flatMap(({ rapporti: diLei, ...per }) => diLei.map((rapporto) => ({ rapporto, per }))),
  ];
  const case_ = new Map<string, Sorgente[]>();
  for (const x of sorgenti) case_.set(x.rapporto.casaId, [...(case_.get(x.rapporto.casaId) ?? []), x]);
  const righe: RigaDellaCarta[] = [];
  for (const diQuesta of case_.values()) {
    const prima = diQuesta[0]?.rapporto;
    const casaAttiva = prima?.attivaDal != null && prima.attivaDal <= oggi;
    const suoi = diQuesta.filter((x) => x.per === null).map((x) => x.rapporto);
    const proprieta = suoi.filter((r) => r.tipo === "proprieta").map(periodo);
    // Chi rappresenta, con i rapporti della società con questa casa; nella locazione, solo quelli di quella locazione.
    const chiave = (per: Per) => `${per.societaId}-${per.dal}`;
    const perChi = new Map<string, { per: Per; rr: RapportoDellaPersona[] }>();
    for (const x of diQuesta) {
      if (!x.per) continue;
      const k = chiave(x.per);
      perChi.set(k, { per: x.per, rr: [...(perChi.get(k)?.rr ?? []), x.rapporto] });
    }
    const perLeSocieta = (locazione: string | null | undefined): PerLaSocieta[] =>
      [...perChi.values()].map(({ per, rr }) => ({
        rappresentanza: periodo(per),
        proprieta: rr.filter((r) => r.tipo === "proprieta").map(periodo),
        inquilino: rr.filter((r) => r.tipo === "inquilino" && (locazione === undefined || r.locazioneId === locazione)).map(periodo),
      }));
    // Nella casa l'inquilino conta in qualsiasi sua locazione; nella locazione solo in quella.
    const fontiCasa: Fonti = {
      ...NESSUNA_FONTE,
      casaAttiva,
      proprieta,
      inquilino: suoi.filter((r) => r.tipo === "inquilino").map(periodo),
      perLeSocieta: perLeSocieta(undefined),
    };
    // Il proprietario vede le voci di una locazione per la sua proprietà: quelle della locazione in corso.
    const fontiDellaProprieta: Fonti = { ...NESSUNA_FONTE, casaAttiva, proprieta, perLeSocieta: perLeSocieta(null) };
    const dellaProprieta = piuRecente(suoi.filter((r) => r.tipo === "proprieta"));
    if (dellaProprieta) righe.push(riga(dellaProprieta, null, fontiCasa, fontiDellaProprieta, oggi));
    for (const { per, rr } of perChi.values()) {
      const suaProprieta = piuRecente(rr.filter((r) => r.tipo === "proprieta"));
      if (suaProprieta) righe.push(riga(suaProprieta, per, fontiCasa, fontiDellaProprieta, oggi));
    }
    // Gli affitti: una riga per locazione e per chi (la persona o una società che rappresenta).
    const affitti = new Map<string, { per: Per | null; rr: RapportoDellaPersona[] }>();
    for (const x of diQuesta) {
      if (x.rapporto.tipo !== "inquilino") continue;
      const k = `${x.per ? chiave(x.per) : ""}|${x.rapporto.locazioneId ?? ""}`;
      affitti.set(k, { per: x.per, rr: [...(affitti.get(k)?.rr ?? []), x.rapporto] });
    }
    for (const { per, rr } of affitti.values()) {
      const principale = piuRecente(rr);
      if (!principale) continue;
      const locazione = principale.locazioneId;
      const fontiLocazione: Fonti = {
        ...NESSUNA_FONTE,
        casaAttiva,
        proprieta,
        inquilino: suoi.filter((r) => r.tipo === "inquilino" && r.locazioneId === locazione).map(periodo),
        locazioneFinita: principale.locazioneAl !== null && principale.locazioneAl < oggi,
        perLeSocieta: perLeSocieta(locazione),
      };
      righe.push(riga(principale, per, fontiCasa, fontiLocazione, oggi));
    }
  }
  const suoi = VOCI.filter((v) => TABELLA[v].contenitore === "persona").flatMap((voce) => {
    const permesso = decidi(voce, { ...NESSUNA_FONTE, laPersona: true }, oggi);
    return permesso ? [{ voce, come: permesso.come, solaLettura: permesso.solaLettura, finoAl: permesso.finoAl }] : [];
  });
  // Una riga per società, con la rappresentanza più recente; il permesso guarda tutte le sue rappresentanze.
  const societa = new Map<string, SocietaDellaCarta>();
  for (const r of rappresentanze) {
    const tutte = rappresentanze.filter((x) => x.societaId === r.societaId).map(periodo);
    const vede = decidi("dati-della-societa", { ...NESSUNA_FONTE, rappresenta: tutte }, oggi) !== null;
    const gia = societa.get(r.societaId);
    if (!gia || r.dal > gia.dal) societa.set(r.societaId, { societaId: r.societaId, ragioneSociale: r.ragioneSociale, dal: r.dal, al: r.al, vede });
  }
  return {
    oggi,
    case: righe.sort(
      (a, b) =>
        a.indirizzo.localeCompare(b.indirizzo) ||
        (a.rapporto.dal ?? "").localeCompare(b.rapporto.dal ?? "") ||
        (a.per?.ragioneSociale ?? "").localeCompare(b.per?.ragioneSociale ?? ""),
    ),
    suoi,
    societa: [...societa.values()].sort((a, b) => a.ragioneSociale.localeCompare(b.ragioneSociale)),
  };
}

// --- Le parole della carta. Le frasi della tabella (§10.7) dette della persona, senza il suo genere.
function inParole(v: { voce: Voce; come?: string }, nome: string): string {
  const come = v.come ?? "sì";
  switch (v.voce) {
    case "contratto":
      return come === "sì" ? "il contratto e la ricevuta della registrazione" : "il suo contratto";
    case "ape":
      return "l'APE";
    case "verbale-e-luogo-del-pagamento":
      return come === "sì" ? "il verbale di consegna e il luogo del pagamento" : "il suo verbale di consegna e il luogo del pagamento";
    case "regolamento-di-condominio":
      return "il regolamento di condominio";
    case "recapito-dell-amministratore":
      return "il recapito dell'amministratore di condominio";
    case "planimetria-e-visura":
      return "la planimetria e la visura catastale";
    case "incarico-di-gestione":
      return "l'incarico di gestione";
    case "adesione-e-documento":
      return "il suo foglio dell'adesione e il suo documento d'identità";
    case "canone":
      return come === "le sue ricevute" ? "le sue ricevute" : come === "sì" ? "i canoni, con stati e ricevute" : "i suoi canoni, con stati e ricevute";
    case "consegna":
      return "le consegne e i riepiloghi";
    case "chi-fa-cosa":
      return "chi fa cosa nella casa";
    case "scadenze":
      return come === "sì" ? "le scadenze della locazione" : `le scadenze che riguardano ${nome}`;
    case "contestazioni":
      return come === "le sue" ? "le sue contestazioni" : "le contestazioni sulla casa";
    case "dati-per-le-utenze":
      return come === "sì" ? "i dati per le utenze" : "i dati per le utenze, nelle sue utenze";
    case "utenze-intestate":
      return come === "servizio e data" ? "le utenze dell'inquilino, solo servizio e data" : "le sue utenze, con il fornitore";
    case "spazio-delle-bollette":
      return "il suo spazio delle bollette";
    case "accesso":
      return "il suo accesso: stato, email e cellulare, passkey e modifiche";
    case "dati-della-societa":
      return "i dati della società: ragione sociale, partita IVA, sede, chi la rappresenta e chi l'ha rappresentata prima";
  }
}

// «a, b e c»; se l'ultima cosa ha già una «e» dentro («le consegne e i riepiloghi»), solo virgole.
const elenco = (parti: string[]) => {
  if (parti.length <= 1) return parti[0] ?? "";
  const ultima = parti.at(-1) ?? "";
  return `${parti.slice(0, -1).join(", ")}${ultima.includes(" e ") ? ", " : " e "}${ultima}`;
};

export type FrasiDellaRiga = { casaId: string; titolo: string; vede: string | null; nonVede: string | null };
export type FrasiDellaSocieta = { societaId: string; titolo: string; vede: string };

// «, per Glicini Immobiliare S.r.l.», con «che rappresentava fino al …» se non la rappresenta più.
function perLa(per: Per | null, oggi: string) {
  if (!per) return "";
  if (per.al !== null && per.al < oggi) return `, per ${per.ragioneSociale}, che rappresentava fino al ${data(per.al)}`;
  if (per.dal > oggi) return `, per ${per.ragioneSociale}, che rappresenterà dal ${data(per.dal)}`;
  return `, per ${per.ragioneSociale}`;
}

// «Glicini Immobiliare S.r.l. · la rappresenta», con che cosa ne vede: i dati oggi, più niente, o dal giorno che comincia.
function frasiDellaSocieta(x: SocietaDellaCarta, oggi: string, nome: string): FrasiDellaSocieta {
  const finita = x.al !== null && x.al < oggi;
  const comincia = x.dal > oggi;
  let quando = "la rappresenta";
  if (finita && x.al) quando = `la rappresentava fino al ${data(x.al)}`;
  else if (comincia) quando = `la rappresenterà dal ${data(x.dal)}`;
  let vede = `Li vedrà dal ${data(x.dal)}.`;
  if (x.vede) vede = `Vede ${inParole({ voce: "dati-della-societa" }, nome)}.`;
  else if (finita) vede = "Non vede più i dati della società.";
  return { societaId: x.societaId, titolo: `${x.ragioneSociale} · ${quando}`, vede };
}

export function frasiDiCosaVede(carta: Carta, nome: string) {
  const vede = (voci: VoceVista[]) => {
    if (voci.length === 0) return null;
    const cose = elenco(voci.map((v) => inParole(v, nome)));
    const fino = voci[0]?.finoAl ?? null;
    const tuttiInLettura = voci.every((v) => v.solaLettura && v.finoAl === fino);
    if (!tuttiInLettura) return `Vede: ${cose}.`;
    return fino ? `Vede, senza poter cambiare niente, fino al ${data(fino)}: ${cose}.` : `Vede, senza poter cambiare niente: ${cose}.`;
  };
  const quando = carta.oggi;
  const case_: FrasiDellaRiga[] = carta.case.map((r) => {
    const nonAttiva = r.rapporto.attivaDal === null || r.rapporto.attivaDal > quando;
    // Per una società conta anche da quando la persona la rappresenta.
    const dal = r.per && r.rapporto.dal !== null && r.per.dal > r.rapporto.dal ? r.per.dal : r.rapporto.dal;
    const ancoraNo = r.vede.length === 0 && dal !== null && dal > quando;
    return {
      casaId: r.casaId,
      titolo: `${r.indirizzo} · ${rapportoSenzaIndirizzo(r.rapporto, quando)}${perLa(r.per, quando)}`,
      vede: nonAttiva
        ? "La vedrà dall'attivazione."
        : ancoraNo
          ? `La vedrà dal ${data(dal)}.`
          : r.vede.length === 0
            ? "Non vede più niente di questa casa."
            : vede(r.vede),
      nonVede: r.vede.length === 0 || r.nonVede.length === 0 ? null : `Non vede: ${elenco(r.nonVede.map((v) => inParole(v, nome)))}.`,
    };
  });
  const societa = carta.societa.map((x) => frasiDellaSocieta(x, quando, nome));
  return { case: case_, suoi: vede(carta.suoi), societa };
}
