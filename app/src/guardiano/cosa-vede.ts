import { data, indirizzoBreve, rapportoSenzaIndirizzo, type RapportoConLaCasa } from "../lavoro/chi-e-dove.ts";
import { decidi, TABELLA, VOCI, type Fonti, type Periodo, type Voce } from "./tabella.ts";

// «Cosa vede Luca in Connetto» per l'operatore (DESIGN.md, «Spazio dell'operatore», «Al banco», decisione dell'utente
// del 19/12/2026): in parole, una riga per casa con il rapporto, «Vede: …» e «Non vede: …», presa dalla stessa tabella
// che decide i permessi. Qui la decisione è quella del guardiano (decidi, con le stesse fonti con le date che il
// guardiano legge dal database); lo controlla tests/cosa-vede.test.ts. Niente database: i rapporti arrivano già letti.

// Un rapporto della persona con una casa; per l'affitto anche la sua locazione e quando finisce. «attivaDal»: da quando
// la casa è attiva, vuoto se non lo è ancora (PRODUCT.md §10.7, «Casa non ancora attiva»).
export type RapportoDellaPersona = RapportoConLaCasa & { locazioneId: string | null; locazioneAl: string | null; attivaDal: string | null };

export type VoceVista = { voce: Voce; come: string; solaLettura: boolean; finoAl: string | null };
export type RigaDellaCarta = {
  casaId: string;
  // La locazione della riga dell'affitto; vuota per la proprietà, che vede le voci di ogni locazione della casa.
  locazioneId: string | null;
  indirizzo: string;
  rapporto: RapportoDellaPersona;
  vede: VoceVista[];
  nonVede: { voce: Voce }[];
};
export type Carta = { oggi: string; case: RigaDellaCarta[]; suoi: VoceVista[] };

const nessuna: Fonti = { stessaAgenzia: false, laPersona: false, proprieta: [], inquilino: [], locazioneFinita: false, casaAttiva: false };
const periodo = (r: { dal: string | null; al: string | null }): Periodo => ({ dal: r.dal, al: r.al });

function riga(rapporto: RapportoDellaPersona, fontiCasa: Fonti, fontiLocazione: Fonti, oggi: string): RigaDellaCarta {
  const vede: VoceVista[] = [];
  const nonVede: { voce: Voce }[] = [];
  for (const voce of VOCI) {
    const contenitore = TABELLA[voce].contenitore;
    if (contenitore === "persona") continue;
    const permesso = decidi(voce, contenitore === "locazione" ? fontiLocazione : fontiCasa, oggi);
    if (permesso) vede.push({ voce, come: permesso.come, solaLettura: permesso.solaLettura, finoAl: permesso.finoAl });
    else nonVede.push({ voce });
  }
  return { casaId: rapporto.casaId, locazioneId: rapporto.locazioneId, indirizzo: indirizzoBreve(rapporto), rapporto, vede, nonVede };
}

export function cosaVedeLaPersona(rapporti: readonly RapportoDellaPersona[], oggi: string): Carta {
  const case_ = new Map<string, RapportoDellaPersona[]>();
  for (const r of rapporti) case_.set(r.casaId, [...(case_.get(r.casaId) ?? []), r]);
  const righe: RigaDellaCarta[] = [];
  for (const diQuesta of case_.values()) {
    const proprieta = diQuesta.filter((r) => r.tipo === "proprieta");
    const affitti = diQuesta.filter((r) => r.tipo === "inquilino");
    // Nella casa l'inquilino conta in qualsiasi sua locazione; nella locazione solo in quella.
    const prima = diQuesta[0];
    const casaAttiva = prima?.attivaDal != null && prima.attivaDal <= oggi;
    const fontiCasa: Fonti = { ...nessuna, casaAttiva, proprieta: proprieta.map(periodo), inquilino: affitti.map(periodo) };
    const primaProprieta = [...proprieta].sort((a, b) => (b.al ?? "9999").localeCompare(a.al ?? "9999"))[0];
    if (primaProprieta) {
      // Il proprietario vede le voci di una locazione per la sua proprietà: quelle della locazione in corso.
      righe.push(riga(primaProprieta, fontiCasa, { ...nessuna, casaAttiva, proprieta: proprieta.map(periodo) }, oggi));
    }
    const locazioni = new Map<string, RapportoDellaPersona[]>();
    for (const a of affitti) locazioni.set(a.locazioneId ?? "", [...(locazioni.get(a.locazioneId ?? "") ?? []), a]);
    for (const nellaLocazione of locazioni.values()) {
      const principale = [...nellaLocazione].sort((a, b) => (b.al ?? "9999").localeCompare(a.al ?? "9999"))[0];
      if (!principale) continue;
      const finita = principale.locazioneAl !== null && principale.locazioneAl < oggi;
      const fontiLocazione: Fonti = {
        ...nessuna,
        casaAttiva,
        proprieta: proprieta.map(periodo),
        inquilino: nellaLocazione.map(periodo),
        locazioneFinita: finita,
      };
      righe.push(riga(principale, fontiCasa, fontiLocazione, oggi));
    }
  }
  const suoi = VOCI.filter((v) => TABELLA[v].contenitore === "persona").flatMap((voce) => {
    const permesso = decidi(voce, { ...nessuna, laPersona: true }, oggi);
    return permesso ? [{ voce, come: permesso.come, solaLettura: permesso.solaLettura, finoAl: permesso.finoAl }] : [];
  });
  return {
    oggi,
    case: righe.sort((a, b) => a.indirizzo.localeCompare(b.indirizzo) || (a.rapporto.dal ?? "").localeCompare(b.rapporto.dal ?? "")),
    suoi,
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
  }
}

// «a, b e c»; se l'ultima cosa ha già una «e» dentro («le consegne e i riepiloghi»), solo virgole.
const elenco = (parti: string[]) => {
  if (parti.length <= 1) return parti[0] ?? "";
  const ultima = parti.at(-1) ?? "";
  return `${parti.slice(0, -1).join(", ")}${ultima.includes(" e ") ? ", " : " e "}${ultima}`;
};

export type FrasiDellaRiga = { casaId: string; titolo: string; vede: string | null; nonVede: string | null };

export function frasiDiCosaVede(carta: Carta, nome: string) {
  const vede = (voci: VoceVista[]) => {
    if (voci.length === 0) return null;
    const cose = elenco(voci.map((v) => inParole(v, nome)));
    const fino = voci[0]?.finoAl ?? null;
    const tuttiInLettura = voci.every((v) => v.solaLettura && v.finoAl === fino);
    if (!tuttiInLettura) return `Vede: ${cose}.`;
    return fino ? `Vede, senza poter cambiare niente, fino al ${data(fino)}: ${cose}.` : `Vede, senza poter cambiare niente: ${cose}.`;
  };
  const case_: FrasiDellaRiga[] = carta.case.map((r) => {
    const quando = carta.oggi;
    const nonAttiva = r.rapporto.attivaDal === null || r.rapporto.attivaDal > quando;
    const dal = r.rapporto.dal;
    const ancoraNo = r.vede.length === 0 && dal !== null && dal > quando;
    return {
      casaId: r.casaId,
      titolo: `${r.indirizzo} · ${rapportoSenzaIndirizzo(r.rapporto, quando)}`,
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
  return { case: case_, suoi: vede(carta.suoi) };
}
