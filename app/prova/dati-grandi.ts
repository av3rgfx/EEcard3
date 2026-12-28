import { sql } from "drizzle-orm";
import type { Database } from "../src/db.server.ts";
import { MOTIVI_DEL_FERMO } from "../src/accesso/motivi.ts";
import {
  account,
  accountDiLavoro,
  adesione,
  agenzia,
  cambioDiRecapito,
  casa,
  contoBancario,
  creazioneDiAccount,
  doveSiPaga,
  fatto,
  firmaDellIncarico,
  incarico,
  informativa,
  inquilino,
  limiteDiAccesso,
  locazione,
  passkey,
  persona,
  proprieta,
  rappresentante,
  sessione,
  societa,
} from "../src/db/schema.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { misureDelPilota } from "../src/notte/misure.server.ts";
import { FILE_FINTI } from "./file-finti.ts";
import { ibanInventato } from "./iban-inventati.ts";
import { accountDi, firmePrimaDellaRegola, OGGI, svuota } from "./via-dei-tigli.ts";

// Dati inventati grandi per i controlli di velocità (ARCHITECTURE.md, «Velocità con molti utenti»): circa 2.000 case
// con 5 anni di storia, 10 volte ƎE, da un programma nostro con un seme fisso che rispetta le regole dell'app.
// Ogni pezzo aggiunge qui i suoi dati (canoni e ricevute arrivano con i loro pezzi).
export const SEME = 20261209;

type Riga<T extends { $inferInsert: unknown }> = T["$inferInsert"] & { id: string };
export type DatiGrandi = {
  // L'ultimo giorno che raccontano: il giorno delle storie o, per misurare, oggi (sessione 7m). Fermi a dicembre, dopo due mesi si misurerebbero
  // pagine con meno da dire: niente soldi arrivati questo mese, niente da consegnare.
  oggi: string;
  agenzia: Riga<typeof agenzia>;
  case: Riga<typeof casa>[];
  persone: Riga<typeof persona>[];
  account: Riga<typeof account>[];
  sessioni: Riga<typeof sessione>[];
  passkey: Riga<typeof passkey>[];
  operatori: Riga<typeof accountDiLavoro>[];
  limiti: Riga<typeof limiteDiAccesso>[];
  fatti: Riga<typeof fatto>[];
  cambi: Riga<typeof cambioDiRecapito>[];
  proprieta: (Riga<typeof proprieta> & { al: string | null })[];
  // Nei dati grandi ogni locazione e ogni inquilino ha la sua data: le date «da inserire» sono solo della casa in
  // preparazione (sessione 2b).
  locazioni: (Riga<typeof locazione> & { dal: string; al: string | null })[];
  inquilini: (Riga<typeof inquilino> & { dal: string; al: string | null })[];
  // Dalla sessione 2-bis a: le società, con le loro proprietà e i loro affitti (a parte da quelli delle persone).
  societa: Riga<typeof societa>[];
  proprietaDelleSocieta: (Riga<typeof proprieta> & { al: string | null })[];
  inquiliniDelleSocieta: (Riga<typeof inquilino> & { dal: string; al: string | null })[];
  // Dalla sessione 2-bis c: i rappresentanti delle società, uno alla volta, con quelli di prima.
  rappresentanti: (Riga<typeof rappresentante> & { dal: string; al: string | null })[];
  // Dalla sessione 3a: gli incarichi di gestione con le loro firme.
  incarichi: Riga<typeof incarico>[];
  firme: Riga<typeof firmaDellIncarico>[];
  // Dalla sessione 3b: le adesioni e le informative di chi ha aderito al banco.
  adesioni: Riga<typeof adesione>[];
  informative: Riga<typeof informativa>[];
  // Dalla sessione 3c: «Dove si paga» consegnato agli inquilini delle case attive, e i «Crea l'account» rimasti a metà.
  doveSiPaga: Riga<typeof doveSiPaga>[];
  creazioni: Riga<typeof creazioneDiAccount>[];
  // Dalla sessione 7d: i conti su cui si paga, con i loro cambi, nell'ordine in cui sono stati scritti.
  conti: Riga<typeof contoBancario>[];
};

// Generatore pseudocasuale mulberry32: stesso seme, stessa sequenza, su ogni computer.
function casuale(seme: number) {
  let stato = seme >>> 0;
  const numero = () => {
    stato = (stato + 0x6d2b79f5) >>> 0;
    let t = stato;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const intero = (da: number, a: number) => da + Math.floor(numero() * (a - da + 1));
  const uno = <T>(elenco: readonly T[]): T => elenco[intero(0, elenco.length - 1)] as T;
  const id = () => {
    const cifre = Array.from({ length: 32 }, () => intero(0, 15).toString(16));
    cifre[12] = "4";
    cifre[16] = ((intero(0, 15) & 0x3) | 0x8).toString(16);
    const t = cifre.join("");
    return `${t.slice(0, 8)}-${t.slice(8, 12)}-${t.slice(12, 16)}-${t.slice(16, 20)}-${t.slice(20)}`;
  };
  return { numero, intero, uno, id };
}

const GIORNO = 86_400_000;
// Le case create in ufficio e non ancora attive (sessione 2c), oltre alle 2.000 seguite da Connetto.
export const CASE_DA_ATTIVARE = 60;
const giorno = (testo: string) => Date.parse(`${testo}T00:00:00Z`) / GIORNO;
const data = (numero: number) => new Date(numero * GIORNO).toISOString().slice(0, 10);

const NOMI = [
  "Alessandro", "Alice", "Andrea", "Beatrice", "Carlo", "Caterina", "Cristina", "Daniele", "Davide", "Elena",
  "Elisa", "Emma", "Federico", "Francesca", "Giacomo", "Giorgia", "Giovanni", "Giulia", "Irene", "Leonardo",
  "Lorenzo", "Lucia", "Marco", "Maria", "Matteo", "Michele", "Nicola", "Paola", "Pietro", "Riccardo",
  "Roberta", "Samuele", "Silvia", "Simone", "Sofia", "Stefano", "Tommaso", "Valentina", "Vittoria", "Yusuf",
] as const;
const COGNOMI = [
  "Amato", "Barbieri", "Bassi", "Bellini", "Bernardi", "Bruno", "Caruso", "Colombo", "Conti", "Costa",
  "De Luca", "Esposito", "Fabbri", "Fontana", "Gallo", "Giordano", "Grassi", "Greco", "Lombardi", "Mancini",
  "Marchetti", "Mariani", "Martini", "Messina", "Moretti", "Negri", "Orlando", "Palumbo", "Pellegrini", "Rizzo",
  "Romano", "Russo", "Santoro", "Serra", "Testa", "Valentini", "Villa", "Vitale", "Zanetti", "Nguyen",
] as const;
const VIE = [
  "Via degli Ontani", "Via dei Castagni", "Via delle Querce", "Via dei Pioppi", "Via dei Gelsi", "Via degli Abeti",
  "Via dei Frassini", "Via delle Betulle", "Via dei Salici", "Via dei Faggi", "Via degli Olmi", "Via dei Larici",
  "Via dei Cipressi", "Via delle Magnolie", "Via dei Ciliegi", "Via degli Aceri", "Via dei Noci", "Via dei Mandorli",
  "Via delle Acacie", "Via dei Platani", "Via dei Peschi", "Via delle Viole", "Via dei Gigli", "Via delle Rose",
] as const;
const COMUNI = ["Bologna", "Bologna", "Bologna", "Casalecchio di Reno", "San Lazzaro di Savena", "Imola"] as const;
const PREFISSI = ["320", "328", "329", "333", "338", "340", "347", "348", "349", "351", "366", "388"] as const;

export function generaDatiGrandi(seme: number, quanteCase = 2000, ilGiorno = OGGI): DatiGrandi {
  const c = casuale(seme);
  const oggi = giorno(ilGiorno);
  const cinqueAnniPrima = new Date(oggi * GIORNO);
  const inizio = cinqueAnniPrima.setUTCFullYear(cinqueAnniPrima.getUTCFullYear() - 5) / GIORNO;
  const dati: DatiGrandi = {
    oggi: ilGiorno,
    agenzia: { id: c.id(), nome: "Agenzia d'esempio" },
    case: [],
    persone: [],
    account: [],
    passkey: [],
    sessioni: [],
    operatori: [],
    limiti: [],
    fatti: [],
    cambi: [],
    proprieta: [],
    locazioni: [],
    inquilini: [],
    societa: [],
    proprietaDelleSocieta: [],
    inquiliniDelleSocieta: [],
    rappresentanti: [],
    incarichi: [],
    firme: [],
    adesioni: [],
    informative: [],
    doveSiPaga: [],
    creazioni: [],
    conti: [],
  };
  const agenziaId = dati.agenzia.id;
  const nuovaPersona = () => {
    const n = dati.persone.length;
    const nome = c.uno(NOMI);
    const cognome = c.uno(COGNOMI);
    const riga = { id: c.id(), agenziaId, nome, cognome };
    dati.persone.push(riga);
    // Ogni persona ha il suo account da cliente, con email e cellulare inventati.
    dati.account.push({
      id: c.id(),
      ...accountDi({
        id: riga.id,
        tipo: "inquilino",
        email: `${nome}.${cognome}.${String(n)}`.toLowerCase().replaceAll(" ", "") + "@esempio.it",
        cellulare: `+39 ${c.uno(PREFISSI)} 555 ${String(n % 10000).padStart(4, "0")}`,
      }),
    });
    return riga.id;
  };

  const proprietariDaRiusare: string[] = [];
  // Nessuna casa doppia, come vuole il database dalla sessione 2b (casa_indirizzo_unico): un indirizzo già uscito si
  // ritira, con lo stesso generatore, così il seme dà sempre le stesse case.
  const indirizzi = new Set<string>();
  for (let n = 0; n < quanteCase; n += 1) {
    const casaId = c.id();
    let indirizzo: { via: string; civico: string; interno: string | null; comune: string };
    do {
      indirizzo = { via: c.uno(VIE), civico: String(c.intero(1, 120)), interno: c.numero() < 0.8 ? String(c.intero(1, 12)) : null, comune: c.uno(COMUNI) };
    } while (indirizzi.has(JSON.stringify(indirizzo)));
    indirizzi.add(JSON.stringify(indirizzo));
    // Tutte seguite da Connetto dal primo giorno dei 5 anni: attive (ARCHITECTURE.md, «Esiti della sessione 2b»).
    dati.case.push({ id: casaId, agenziaId, ...indirizzo, attivaDal: data(inizio) });

    // Proprietari: uno o due; qualcuno possiede già un'altra casa; qualche casa è venduta nei 5 anni.
    const riusa = proprietariDaRiusare.length > 0 && c.numero() < 0.03;
    const primi = riusa ? [c.uno(proprietariDaRiusare)] : Array.from({ length: c.numero() < 0.4 ? 2 : 1 }, nuovaPersona);
    const acquisto = data(c.intero(giorno("2000-01-01"), inizio));
    const vendita = c.numero() < 0.07 ? c.intero(inizio + 30, oggi - 30) : null;
    for (const personaId of primi) {
      dati.proprieta.push({ id: c.id(), casaId, personaId, agenziaId, dal: acquisto, al: vendita ? data(vendita - 1) : null });
    }
    if (vendita) {
      dati.proprieta.push({ id: c.id(), casaId, personaId: nuovaPersona(), agenziaId, dal: data(vendita), al: null });
    } else if (!riusa) proprietariDaRiusare.push(...primi);

    // Locazioni una dopo l'altra, con qualche settimana vuota fra due; l'ultima di solito è in corso.
    let dal = inizio + c.intero(0, 60);
    while (dal <= oggi) {
      const fine = dal + c.intero(720, 2920); // da 2 a 8 anni (contratti 4+4 e 3+2)
      const locazioneId = c.id();
      const al = fine >= oggi ? null : fine;
      dati.locazioni.push({ id: locazioneId, casaId, agenziaId, dal: data(dal), al: al === null ? null : data(al) });
      const secondo = c.numero() < 0.25;
      dati.inquilini.push({ id: c.id(), locazioneId, personaId: nuovaPersona(), agenziaId, dal: data(dal), al: al === null ? null : data(al) });
      if (secondo) {
        const ultimo = Math.min(al ?? oggi, oggi);
        const entra = c.numero() < 0.7 ? dal : c.intero(dal, ultimo);
        dati.inquilini.push({ id: c.id(), locazioneId, personaId: nuovaPersona(), agenziaId, dal: data(entra), al: al === null ? null : data(al) });
      }
      if (al === null) break;
      dal = al + c.intero(15, 90);
    }
  }
  // Una sessione per account, metà già scadute: con la tabella quasi vuota PostgreSQL la leggerebbe per intero e i
  // controlli di velocità non vedrebbero la pagina come con tanti clienti.
  for (const a of dati.account) {
    const scade = oggi + c.intero(-30, 30);
    dati.sessioni.push({ id: c.id(), accountId: a.id, token: c.id(), scadeIl: new Date(scade * GIORNO) });
  }
  // Le passkey facoltative dei clienti (decise il 30/10/2026, «Passkey dei clienti»): una ogni tre account, così la
  // tabella non è quasi vuota e PostgreSQL la legge come quando saranno tante. Chiavi inventate, non usabili.
  dati.account.forEach((a, n) => {
    if (n % 3 !== 0) return;
    dati.passkey.push({
      id: c.id(),
      accountId: a.id,
      nome: "Safari su iPhone",
      chiavePubblica: c.id(),
      idCredenziale: c.id(),
      contatore: 0,
      tipoDispositivo: "multiDevice",
      salvataAltrove: true,
    });
  });
  // Il banco (1.4d): dieci persone di ƎE; il limite dei codici per chi ha chiesto almeno un codice (quasi tutti); in
  // 5 anni un account ogni 20 fermato e riaperto, a volte con il recapito cambiato; un cambio rimasto a metà ogni 50.
  // Così le tabelle nuove non sono vuote e PostgreSQL le legge come quando saranno piene.
  for (let n = 0; n < 10; n += 1) dati.operatori.push({ id: c.id(), agenziaId, nome: c.uno(NOMI), cognome: c.uno(COGNOMI) });
  const momento = () => new Date((c.intero(inizio, oggi - 1) + c.numero()) * GIORNO);
  dati.account.forEach((a, n) => {
    if (c.numero() < 0.9) {
      const ultimo = momento();
      // Uno ogni 400 con l'entrata ferma da sola (10 codici sbagliati di fila), la voce di «Oggi» (1.5): sono rari, e con
      // uno ogni 40 PostgreSQL leggerebbe tutti gli account, come conviene quando sono tanti.
      const fermo = n % 400 === 10 ? { erroriDiFila: 10, fermoIl: ultimo } : {};
      dati.limiti.push({ id: c.id(), accountId: a.id, codiciChiesti: [ultimo], aggiornatoIl: ultimo, ...fermo });
    }
    if (n % 20 === 0 && a.personaId) {
      const motivo = c.uno(MOTIVI_DEL_FERMO);
      const da = c.uno(dati.operatori).id;
      const fermato = momento();
      const riaperto = new Date(fermato.getTime() + c.intero(1, 72) * 3_600_000);
      const nota = motivo === "altro" ? "Chiesto dall'amministratore del condominio" : null;
      const dalBanco = { voce: "accesso", fonte: "banco", personaId: a.personaId } as const;
      dati.fatti.push({ id: c.id(), ...dalBanco, tipo: "fermato", motivo, nota, daLavoroId: da, il: fermato });
      if (motivo === "perso-o-rubato" && a.cellulare) {
        dati.fatti.push({
          id: c.id(),
          ...dalBanco,
          tipo: "recapito-cambiato",
          canale: "cellulare",
          prima: `+39${c.uno(PREFISSI)}444${String(n % 10000).padStart(4, "0")}`,
          dopo: a.cellulare,
          daLavoroId: da,
          il: riaperto,
        });
      }
      dati.fatti.push({ id: c.id(), ...dalBanco, tipo: "riaperto", motivo, daLavoroId: da, il: riaperto });
    }
    if (n % 50 === 25) {
      dati.cambi.push({
        id: c.id(),
        accountId: a.id,
        canale: "email",
        nuovo: `nuova.${String(n)}@esempio.it`,
        impronta: c.id(),
        scadeIl: new Date(momento().getTime() + 600_000),
        daLavoroId: c.uno(dati.operatori).id,
      });
    }
  });

  // Sessione 2c, in fondo perché i dati di prima restino quelli del seme. Il quaderno della casa: ogni casa creata, ogni
  // proprietario e inquilino aggiunto e ogni locazione salvata, dal banco, da uno dei dieci (dal primo giorno dei 5 anni).
  const dalBanco = () => ({ fonte: "banco" as const, daLavoroId: c.uno(dati.operatori).id });
  const nelGiorno = (numero: number) => new Date((numero + c.numero()) * GIORNO);
  const dalGiorno = (dal: string | null) => nelGiorno(Math.max(dal ? giorno(dal) : inizio, inizio));
  for (const r of dati.case) {
    dati.fatti.push({ id: c.id(), voce: "incarico-di-gestione", tipo: "casa-creata", casaId: r.id, ...dalBanco(), il: nelGiorno(inizio) });
  }
  for (const r of dati.proprieta) {
    const casaId = r.casaId;
    dati.fatti.push({ id: c.id(), voce: "incarico-di-gestione", tipo: "proprietario-aggiunto", casaId, personaId: r.personaId, ...dalBanco(), il: dalGiorno(r.dal) });
  }
  for (const r of dati.locazioni) {
    dati.fatti.push({ id: c.id(), voce: "contratto", tipo: "locazione-salvata", locazioneId: r.id, ...dalBanco(), il: dalGiorno(r.dal) });
  }
  for (const r of dati.inquilini) {
    const locazioneId = r.locazioneId;
    dati.fatti.push({ id: c.id(), voce: "contratto", tipo: "inquilino-aggiunto", locazioneId, personaId: r.personaId, ...dalBanco(), il: dalGiorno(r.dal) });
  }
  // Le case non ancora attive, create il giorno delle storie con il loro proprietario: le «Attivazioni da completare»
  // della coda, più di quelle che la coda mostra (20).
  for (let n = 0; n < CASE_DA_ATTIVARE; n += 1) {
    const casaId = c.id();
    let indirizzo: { via: string; civico: string; interno: string | null; comune: string };
    do {
      indirizzo = { via: c.uno(VIE), civico: String(c.intero(1, 120)), interno: null, comune: c.uno(COMUNI) };
    } while (indirizzi.has(JSON.stringify(indirizzo)));
    indirizzi.add(JSON.stringify(indirizzo));
    dati.case.push({ id: casaId, agenziaId, ...indirizzo, attivaDal: null });
    const personaId = nuovaPersona();
    dati.proprieta.push({ id: c.id(), casaId, personaId, agenziaId, dal: ilGiorno, al: null });
    dati.fatti.push({ id: c.id(), voce: "incarico-di-gestione", tipo: "casa-creata", casaId, ...dalBanco(), il: nelGiorno(oggi) });
    dati.fatti.push({ id: c.id(), voce: "incarico-di-gestione", tipo: "proprietario-aggiunto", casaId, personaId, ...dalBanco(), il: nelGiorno(oggi) });
  }
  // I cambi di recapito rimasti a metà e scaduti, uno ogni 5 account: la pagina della persona li cerca sempre (sessione
  // 2c), e con poche righe PostgreSQL leggerebbe la tabella intera invece di cercarli con il loro indice, come farà
  // quando saranno tanti.
  dati.account.forEach((a, n) => {
    if (n % 5 !== 0) return;
    dati.cambi.push({
      id: c.id(),
      accountId: a.id,
      canale: "cellulare",
      nuovo: `+393${String(c.intero(20, 99))}444${String(n % 10000).padStart(4, "0")}`,
      impronta: c.id(),
      scadeIl: new Date(momento().getTime() + 600_000),
      daLavoroId: c.uno(dati.operatori).id,
    });
  });
  aggiungiLeSocieta(dati, c, { inizio, oggi, dalBanco, nelGiorno, dalGiorno });
  aggiungiIRappresentanti(dati, c, { oggi, dalBanco, dalGiorno });
  aggiungiGliIncarichi(dati, c, { oggi, dalBanco });
  aggiungiLeAdesioni(dati, c);
  aggiungiDoveSiPaga(dati, c);
  aggiungiLeCreazioniDiAccount(dati, c);
  aggiungiICanoni(dati, c);
  aggiungiIConti(dati, c, oggi);
  return dati;
}

// Sessione 7d, in fondo perché i dati di prima restino quelli del seme: nell'ultimo mese quattro su cinque di chi riceve i soldi di una
// casa hanno portato il loro IBAN, uno su quattro di loro l'ha già cambiato, e quello di ƎE è cambiato una volta. Più del vero, per
// misurare il caso peggiore. Gli IBAN sono inventati, di una banca che non esiste.
function aggiungiIConti(dati: DatiGrandi, c: ReturnType<typeof casuale>, oggi: number) {
  const agenziaId = dati.agenzia.id;
  const dette = new Set<string>();
  const nomi = new Map(dati.persone.map((p) => [p.id, `${p.nome} ${p.cognome}`]));
  const societa = new Map(dati.societa.map((s) => [s.id, s.ragioneSociale]));
  const alle10 = (quel: number) => new Date(quel * GIORNO + 9 * 3_600_000);
  const iban = () => ibanInventato(String(dati.conti.length + 1));
  const diEE = (numero: number, quel: number) => ({ id: c.id(), agenziaId, numero, intestatario: "Agenzia d'esempio", iban: iban(), giorno: data(quel), verifica: "Contratto del conto", scrittoDa: "Chi mantiene Connetto" });
  dati.conti.push(diEE(1, oggi - 30));
  dati.conti.push(diEE(2, oggi - 12));
  for (const i of dati.incarichi) {
    const [personaId, societaId] = [i.indicataPersonaId ?? null, i.indicataSocietaId ?? null];
    const chi = personaId ?? societaId;
    if (!chi || dette.has(chi)) continue;
    dette.add(chi);
    if (c.numero() < 0.2) continue;
    const primo = oggi - c.intero(10, 30);
    const giorni = c.numero() < 0.25 ? [primo, primo + c.intero(1, 9)] : [primo];
    for (const [n, quel] of giorni.entries()) {
      const davantiPersonaId = personaId ?? dati.rappresentanti.find((r) => r.societaId === societaId && r.dal <= data(quel) && (r.al === null || r.al >= data(quel)))?.personaId;
      // Una società che nessuno rappresenta non può portarlo.
      if (!davantiPersonaId) break;
      const daLavoroId = c.uno(dati.operatori).id;
      const intestatario = personaId ? (nomi.get(personaId) ?? "") : (societa.get(societaId ?? "") ?? "");
      dati.conti.push({ id: c.id(), agenziaId, personaId, societaId, numero: n + 1, intestatario, iban: iban(), giorno: data(quel), verificatoCon: c.uno(["foglio-della-banca", "app-della-banca"]), davantiPersonaId, daLavoroId });
      dati.fatti.push({ id: c.id(), voce: personaId ? "adesione-e-documento" : "dati-della-societa", tipo: n === 0 ? "conto-scritto" : "conto-cambiato", personaId, societaId, fonte: "banco", daLavoroId, il: alle10(quel) });
    }
  }
}

// Sessione 4a (scelta dell'agente M del pezzo 4), in fondo perché i dati di prima restino quelli del seme: ogni locazione
// ha canone, oneri (una su dieci a zero) e giorno entro cui si paga; una su venti «entro fine mese» (31). I canoni del
// mese non sono qui: li apre il compito vero del lavoro notturno, in caricaDatiGrandi.
function aggiungiICanoni(dati: DatiGrandi, c: ReturnType<typeof casuale>) {
  for (const l of dati.locazioni) {
    l.canone = c.intero(45, 160) * 1000;
    l.oneri = c.numero() < 0.1 ? 0 : c.intero(3, 20) * 1000;
    l.giornoDiScadenza = c.numero() < 0.05 ? 31 : c.uno([1, 5, 5, 5, 10, 15, 20]);
  }
}

// Sessione 3b (scelta dell'agente P del pezzo 3), in fondo perché i dati di prima restino quelli del seme. Ogni casa
// attiva con l'incarico firmato ha l'adesione del primo che ha firmato, il giorno dell'attivazione, con l'informativa e
// i due fatti nel quaderno: una sola adesione per persona, quella della prima casa. Nessuna casa da attivare ha già
// tutte le firme e l'adesione di un proprietario: le sue firme si tolgono, e l'incarico resta salvato da firmare. (Dalla
// 4a le mancano anche i dati del canone: qui le case da attivare non hanno una locazione.)
function aggiungiLeAdesioni(dati: DatiGrandi, c: ReturnType<typeof casuale>) {
  const agenziaId = dati.agenzia.id;
  const alle10 = (testo: string) => new Date(giorno(testo) * GIORNO + 9 * 3_600_000);
  const attive = new Map(dati.case.filter((k) => k.attivaDal).map((k) => [k.id, k.attivaDal ?? ""]));
  const casaDellIncarico = new Map(dati.incarichi.map((i) => [i.id, i.casaId]));
  const aderito = new Set<string>();
  for (const f of dati.firme) {
    const casaId = casaDellIncarico.get(f.incaricoId) ?? "";
    const quel = attive.get(casaId);
    const personaId = f.perPersonaId ?? "";
    if (!quel || !personaId || aderito.has(personaId)) continue;
    aderito.add(personaId);
    const adesioneId = c.id();
    const daLavoroId = f.daLavoroId;
    dati.adesioni.push({ id: adesioneId, personaId, agenziaId, ruolo: "proprietario", giorno: quel, firmataDaPersonaId: personaId, daLavoroId });
    dati.informative.push({ id: c.id(), personaId, agenziaId, come: "in-agenzia", giorno: quel, daLavoroId });
    const il = alle10(quel);
    dati.fatti.push({ id: c.id(), voce: "adesione-e-documento", tipo: "adesione-firmata", personaId, adesioneId, fonte: "banco", daLavoroId, il });
    dati.fatti.push({ id: c.id(), voce: "adesione-e-documento", tipo: "informativa-consegnata", personaId, fonte: "banco", daLavoroId, il });
  }
  const pronte = new Set(
    dati.firme
      .filter((f) => !attive.has(casaDellIncarico.get(f.incaricoId) ?? "") && aderito.has(f.perPersonaId ?? ""))
      .map((f) => f.incaricoId),
  );
  const tolte = new Set(dati.firme.filter((f) => pronte.has(f.incaricoId)).map((f) => f.id));
  dati.firme = dati.firme.filter((f) => !tolte.has(f.id));
  dati.fatti = dati.fatti.filter((f) => !f.firmaId || !tolte.has(f.firmaId));
}

// Sessione 3c (scelta dell'agente P del pezzo 3, estesa all'inquilino), in fondo perché i dati di prima restino quelli
// del seme. Ogni inquilino di oggi di una casa attiva ha ricevuto «Dove si paga» al banco, con il fatto nel quaderno: il
// giorno dell'attivazione, o il primo giorno del suo affitto se è arrivato dopo, purché l'incarico in vigore sia firmato
// da tutti i proprietari di quel giorno (come vuole il database). Chi resta senza (un proprietario arrivato dopo
// l'attivazione, che non ha firmato, o una società che nessuno rappresentava) ha la carta dell'inquilino nella sua pagina, come
// nell'app. Le società inquiline non sono nel pezzo 3.
function aggiungiDoveSiPaga(dati: DatiGrandi, c: ReturnType<typeof casuale>) {
  const agenziaId = dati.agenzia.id;
  const alle10 = (testo: string) => new Date(giorno(testo) * GIORNO + 9 * 3_600_000);
  const attive = new Map(dati.case.filter((k) => k.attivaDal).map((k) => [k.id, k.attivaDal ?? ""]));
  const incarichi = new Map(dati.incarichi.map((i) => [i.casaId, i]));
  const firmate = new Set(dati.firme.map((f) => `${f.incaricoId}/${f.perPersonaId ?? f.perSocietaId ?? ""}`));
  const proprietari = Map.groupBy([...dati.proprieta, ...dati.proprietaDelleSocieta], (p) => p.casaId);
  const casaDellaLocazione = new Map(dati.locazioni.map((l) => [l.id, l.casaId]));
  for (const x of dati.inquilini) {
    if (x.al !== null && x.al < dati.oggi) continue;
    const casaId = casaDellaLocazione.get(x.locazioneId) ?? "";
    const attivaDal = attive.get(casaId);
    const i = incarichi.get(casaId);
    if (!attivaDal || !i || !x.personaId) continue;
    const quel = x.dal > attivaDal ? x.dal : attivaDal;
    if (quel > dati.oggi) continue;
    // Come il database (incarico_firmato_da_tutti): ogni proprietario non ancora uscito quel giorno, anche se arriva dopo.
    const diQuelGiorno = (proprietari.get(casaId) ?? []).filter((p) => p.al === null || p.al >= quel);
    if (diQuelGiorno.length === 0 || !diQuelGiorno.every((p) => firmate.has(`${i.id}/${p.personaId ?? p.societaId ?? ""}`))) continue;
    const daLavoroId = c.uno(dati.operatori).id;
    dati.doveSiPaga.push({ id: c.id(), inquilinoId: x.id, incaricoId: i.id, agenziaId, come: "in-agenzia", giorno: quel, daLavoroId });
    dati.fatti.push({
      id: c.id(),
      voce: "contratto",
      tipo: "dove-si-paga-consegnato",
      locazioneId: x.locazioneId,
      personaId: x.personaId,
      fonte: "banco",
      daLavoroId,
      il: alle10(quel),
    });
  }
}

// Sessione 3c, in fondo perché i dati di prima restino quelli del seme. Le persone aggiunte al banco che non hanno
// ancora l'account, ciascuna con un «Crea l'account» rimasto a metà e scaduto (il codice è partito, la persona non l'ha
// letto): la pagina della persona li cerca sempre, e con poche righe PostgreSQL leggerebbe la tabella intera invece di
// cercarli con il loro indice, come farà quando saranno tanti (come i cambi di recapito della sessione 2c).
const SENZA_ACCOUNT = 500;
function aggiungiLeCreazioniDiAccount(dati: DatiGrandi, c: ReturnType<typeof casuale>) {
  const ieri = new Date((giorno(dati.oggi) - 1) * GIORNO + 9 * 3_600_000);
  for (let n = 0; n < SENZA_ACCOUNT; n += 1) {
    const persona = { id: c.id(), agenziaId: dati.agenzia.id, nome: c.uno(NOMI), cognome: c.uno(COGNOMI) };
    dati.persone.push(persona);
    dati.creazioni.push({
      id: c.id(),
      personaId: persona.id,
      agenziaId: persona.agenziaId,
      canale: "cellulare",
      nuovo: `+393${String(c.intero(20, 99))}555${String(n).padStart(4, "0")}`,
      impronta: c.id(),
      scadeIl: ieri,
      daLavoroId: c.uno(dati.operatori).id,
    });
  }
}

// Sessione 3a (scelta dell'agente P del pezzo 3), in fondo perché i dati di prima restino quelli del seme. Ogni casa
// attiva ha il suo incarico, salvato e firmato il giorno dell'attivazione dai proprietari di quel giorno (uno su dieci
// per la delega scritta dell'altro), con il fatto nel quaderno. Delle case da attivare, una su tre ha i dati salvati
// oggi e una su sei anche la firma: la coda e la scheda li leggono.
function aggiungiGliIncarichi(
  dati: DatiGrandi,
  c: ReturnType<typeof casuale>,
  t: { oggi: number; dalBanco: () => { fonte: "banco"; daLavoroId: string } },
) {
  const agenziaId = dati.agenzia.id;
  const proprietari = Map.groupBy(dati.proprieta, (p) => p.casaId);
  const delleSocieta = Map.groupBy(dati.proprietaDelleSocieta, (p) => p.casaId);
  const alle10 = (numero: number) => new Date(numero * GIORNO + 9 * 3_600_000);
  dati.case.forEach((k, n) => {
    const attivaDal = k.attivaDal ?? null;
    if (attivaDal === null && n % 3 !== 0) return;
    const quel = attivaDal ?? dati.oggi;
    const diQuelGiorno = (proprietari.get(k.id) ?? []).filter((p) => p.personaId && p.dal <= quel && (p.al === null || p.al >= quel));
    const primo = diQuelGiorno[0]?.personaId;
    if (!primo) return;
    const dove = c.uno(["agenzia", "agenzia", "bonifico-ee", "bonifico-proprietario"] as const);
    const alProprietario = dove === "bonifico-proprietario";
    // Le società che possiedono la casa quel giorno, con chi le rappresenta (sessione 7a): firmano anche loro, e dove si paga sul
    // conto di chi possiede il conto è il loro. Senza chi la rappresenti una società non firma: quella casa nell'app non sarebbe
    // ancora attiva, e qui resta com'era.
    const societaDiQuelGiorno = (delleSocieta.get(k.id) ?? []).flatMap((p) => {
      const chi = p.dal <= quel && dati.rappresentanti.find((r) => r.societaId === p.societaId && r.dal <= quel && (r.al === null || r.al >= quel));
      return chi ? [{ id: p.id, societaId: p.societaId, chi }] : [];
    });
    const laSocieta = alProprietario ? societaDiQuelGiorno[0]?.societaId : undefined;
    const incaricoId = c.id();
    const { daLavoroId } = t.dalBanco();
    const termineGiorni = alProprietario ? null : c.intero(5, 15);
    const parziali = c.numero() < 0.3;
    const trattenuto = alProprietario ? null : c.numero() < 0.8;
    dati.incarichi.push({
      id: incaricoId,
      casaId: k.id,
      agenziaId,
      versione: 1,
      termineGiorni,
      parziali,
      compensoTrattenuto: trattenuto,
      ...(trattenuto === true ? regolaDelCompenso(n) : {}),
      dovePaga: dove,
      ...(laSocieta ? { indicataSocietaId: laSocieta } : { indicataPersonaId: primo }),
      numeroVisibile: alProprietario ? c.numero() < 0.5 : null,
      salvatoIl: alle10(giorno(quel)),
      salvatoDaLavoroId: daLavoroId,
    });
    if (attivaDal === null && n % 6 !== 0) return;
    const perDelega = diQuelGiorno.length > 1 && c.numero() < 0.1;
    for (const p of diQuelGiorno) {
      const personaId = p.personaId ?? "";
      const firmataDa = perDelega ? primo : personaId;
      const id = c.id();
      dati.firme.push({
        id,
        incaricoId,
        agenziaId,
        perPersonaId: personaId,
        firmataDaPersonaId: firmataDa,
        delegaDel: firmataDa === personaId ? null : data(giorno(quel) - c.intero(0, 10)),
        giorno: quel,
        fonte: "banco",
        daLavoroId,
      });
      dati.fatti.push({ id: c.id(), voce: "incarico-di-gestione", tipo: "incarico-firmato", casaId: k.id, personaId, firmaId: id, fonte: "banco", daLavoroId, il: alle10(giorno(quel)) });
    }
    // Il numero è quello del loro possesso, che c'è già. Con queste firme più case hanno «Dove si paga», e i dati che nascono dopo
    // (account, adesioni) non sono più gli stessi di prima della sessione 7a.
    for (const { id, societaId, chi } of societaDiQuelGiorno) {
      dati.firme.push({ id, incaricoId, agenziaId, perSocietaId: societaId, firmataDaPersonaId: chi.personaId, rappresentanteId: chi.id, giorno: quel, fonte: "banco", daLavoroId });
      dati.fatti.push({ id, voce: "incarico-di-gestione", tipo: "incarico-firmato", casaId: k.id, societaId, firmaId: id, fonte: "banco", daLavoroId, il: alle10(giorno(quel)) });
    }
  });
}

// La regola del compenso (sessione 6a), dal numero della casa e non dal caso, perché i dati di prima restino quelli del
// seme: quasi sempre una percentuale, a volte una cifra fissa, una casa su dieci ancora senza.
function regolaDelCompenso(n: number) {
  if (n % 10 === 3) return {};
  const compensoIva = n % 4 === 0 ? ("da-aggiungere" as const) : ("compresa" as const);
  if (n % 10 === 7) return { compensoCome: "fisso" as const, compensoValore: 3_000 + (n % 5) * 1_000, compensoIva };
  return { compensoCome: n % 3 === 0 ? ("percentuale-canone" as const) : ("percentuale-canone-e-spese" as const), compensoValore: 400 + (n % 9) * 50, compensoIva };
}

// Sessione 2-bis a (scelta M del pezzo 2-bis): qualche società, in fondo perché i dati di prima restino quelli del seme.
// Proprietarie di una o più case, da sole o con altri; qualcuna inquilina di una locazione in corso. Sono poche rispetto
// alle persone, come in un'agenzia vera: le richieste le leggono comunque per chiave (parteDellAgenzia in
// src/lavoro/persone.server.ts), e il controllo della velocità lo verifica. Partite IVA inventate e valide, con il codice
// d'ufficio «500», che non esiste.
export const SOCIETA = 400;
const FORME_DELLA_SOCIETA = ["S.r.l.", "S.r.l.s.", "S.p.A.", "S.n.c.", "S.a.s."] as const;
const ATTIVITA = ["Immobiliare", "Gestioni", "Case", "Patrimoni", "Investimenti", "Servizi"] as const;
export function partitaIvaInventata(numero: number) {
  const prime = `${String(numero).padStart(7, "0")}500`;
  let somma = 0;
  for (let i = 0; i < 10; i += 1) {
    const cifra = Number(prime[i]);
    const doppia = cifra * 2 > 9 ? cifra * 2 - 9 : cifra * 2;
    somma += i % 2 === 0 ? cifra : doppia;
  }
  return `${prime}${String((10 - (somma % 10)) % 10)}`;
}
function aggiungiLeSocieta(
  dati: DatiGrandi,
  c: ReturnType<typeof casuale>,
  t: {
    inizio: number;
    oggi: number;
    dalBanco: () => { fonte: "banco"; daLavoroId: string };
    nelGiorno: (numero: number) => Date;
    dalGiorno: (dal: string | null) => Date;
  },
) {
  const agenziaId = dati.agenzia.id;
  const attive = dati.case.filter((k) => k.attivaDal !== null);
  const inCorso = dati.locazioni.filter((l) => l.al === null);
  for (let n = 0; n < SOCIETA; n += 1) {
    const societaId = c.id();
    const sede = { via: c.uno(VIE), civico: String(c.intero(1, 120)), comune: c.uno(COMUNI) };
    const ragioneSociale = `${c.uno(COGNOMI)} ${c.uno(ATTIVITA)} ${c.uno(FORME_DELLA_SOCIETA)}`;
    dati.societa.push({ id: societaId, agenziaId, ragioneSociale, partitaIva: partitaIvaInventata(n + 1), ...sede });
    dati.fatti.push({ id: c.id(), voce: "dati-della-societa", tipo: "societa-creata", societaId, ...t.dalBanco(), il: t.nelGiorno(t.inizio) });
    if (n % 5 === 0) {
      const prima = `${c.uno(VIE)} ${String(c.intero(1, 120))}, ${c.uno(COMUNI)}`;
      const dopo = `${sede.via} ${sede.civico}, ${sede.comune}`;
      if (prima !== dopo) {
        const il = t.nelGiorno(c.intero(t.inizio, t.oggi - 1));
        dati.fatti.push({ id: c.id(), voce: "dati-della-societa", tipo: "sede-cambiata", societaId, prima, dopo, ...t.dalBanco(), il });
      }
    }
    // Quattro su cinque proprietarie, da una a sei case; le altre inquiline di una locazione in corso.
    if (n % 5 !== 4) {
      const scelte = new Set<string>();
      const quante = c.intero(1, 6);
      while (scelte.size < quante) scelte.add(c.uno(attive).id);
      for (const casaId of scelte) {
        const dal = data(c.intero(giorno("2000-01-01"), t.oggi - 1));
        dati.proprietaDelleSocieta.push({ id: c.id(), casaId, societaId, agenziaId, dal, al: null, regimeFiscale: "societa" });
        dati.fatti.push({ id: c.id(), voce: "incarico-di-gestione", tipo: "proprietario-aggiunto", casaId, societaId, ...t.dalBanco(), il: t.dalGiorno(dal) });
      }
    } else {
      const l = c.uno(inCorso);
      dati.inquiliniDelleSocieta.push({ id: c.id(), locazioneId: l.id, societaId, agenziaId, dal: l.dal, al: null });
      dati.fatti.push({ id: c.id(), voce: "contratto", tipo: "inquilino-aggiunto", locazioneId: l.id, societaId, ...t.dalBanco(), il: t.dalGiorno(l.dal) });
    }
  }
}

// Sessione 2-bis c: i rappresentanti, in fondo perché i dati di prima restino quelli del seme. Nove società su dieci ne
// hanno uno oggi, una su tre anche uno di prima, chiuso il giorno prima del nuovo; una su dieci nessuno («Non la
// rappresenta più»). Il primo cliente per email, quello con cui il controllo della velocità entra, rappresenta tre
// società: «Cosa vedi» si misura anche con le case delle società.
function aggiungiIRappresentanti(
  dati: DatiGrandi,
  c: ReturnType<typeof casuale>,
  t: { oggi: number; dalBanco: () => { fonte: "banco"; daLavoroId: string }; dalGiorno: (dal: string | null) => Date },
) {
  const agenziaId = dati.agenzia.id;
  const primo = dati.account
    .filter((a) => a.tipo === "cliente")
    .toSorted((a, b) => a.email.localeCompare(b.email))[0]?.personaId;
  let suoi = 0;
  dati.societa.forEach((s, n) => {
    const rappresentante = (personaId: string, dal: number, al: number | null) => {
      const id = c.id();
      const documento = c.numero() < 0.8 ? ("visura-camerale" as const) : ("altro" as const);
      dati.rappresentanti.push({
        id,
        societaId: s.id,
        personaId,
        agenziaId,
        dal: data(dal),
        al: al === null ? null : data(al),
        documento,
        documentoNota: documento === "altro" ? "Verbale dell'assemblea dei soci" : null,
        documentoDel: data(Math.min(dal + c.intero(0, 5), t.oggi)),
      });
      dati.fatti.push({ id: c.id(), voce: "dati-della-societa", tipo: "rappresentante-dal", societaId: s.id, rappresentanteId: id, ...t.dalBanco(), il: t.dalGiorno(data(dal)) });
      if (al !== null)
        dati.fatti.push({ id: c.id(), voce: "dati-della-societa", tipo: "rappresentante-fino-al", societaId: s.id, rappresentanteId: id, ...t.dalBanco(), il: t.dalGiorno(data(al + 1)) });
    };
    const persona = () => {
      if (!primo || suoi >= 3) return c.uno(dati.persone).id;
      suoi += 1;
      return primo;
    };
    const dal = c.intero(giorno("2015-01-01"), t.oggi - 1);
    if (n % 3 === 0) rappresentante(c.uno(dati.persone).id, dal - c.intero(200, 2000), dal - 1);
    if (n % 10 === 9) {
      rappresentante(c.uno(dati.persone).id, dal, c.intero(dal, t.oggi - 1));
      return;
    }
    rappresentante(persona(), dal, null);
  });
}

async function aBlocchi<T>(righe: T[], inserisci: (blocco: T[]) => Promise<unknown>) {
  for (let i = 0; i < righe.length; i += 1000) await inserisci(righe.slice(i, i + 1000));
}

// Ogni contabile di questi dati ha lo stesso contenuto finto. Si scrive qui perché le regole del database, mentre si caricano, sono spente.
const IMPRONTA = sql`encode(sha256('%PDF-finto'), 'hex')`;
// Carica i dati grandi in un database di prova vuoto, al posto di quelli che c'erano.
export async function caricaDatiGrandi(db: Database, dati: DatiGrandi) {
  const { oggi } = dati;
  await svuota(db);
  await db.transaction(async (tx) => {
    await tx.insert(agenzia).values(dati.agenzia);
    await aBlocchi(dati.case, (b) => tx.insert(casa).values(b));
    await aBlocchi(dati.persone, (b) => tx.insert(persona).values(b));
    await aBlocchi(dati.societa, (b) => tx.insert(societa).values(b));
    await aBlocchi(dati.account, (b) => tx.insert(account).values(b));
    await aBlocchi(dati.sessioni, (b) => tx.insert(sessione).values(b));
    await aBlocchi(dati.passkey, (b) => tx.insert(passkey).values(b));
    await tx.insert(accountDiLavoro).values(dati.operatori);
    await aBlocchi(dati.limiti, (b) => tx.insert(limiteDiAccesso).values(b));
    await aBlocchi(dati.cambi, (b) => tx.insert(cambioDiRecapito).values(b));
    await aBlocchi(dati.proprieta, (b) => tx.insert(proprieta).values(b));
    await aBlocchi(dati.locazioni, (b) => tx.insert(locazione).values(b));
    await aBlocchi(dati.inquilini, (b) => tx.insert(inquilino).values(b));
    await aBlocchi(dati.proprietaDelleSocieta, (b) => tx.insert(proprieta).values(b));
    await aBlocchi(dati.inquiliniDelleSocieta, (b) => tx.insert(inquilino).values(b));
    await aBlocchi(dati.rappresentanti, (b) => tx.insert(rappresentante).values(b));
    // Dopo case, proprietari e rappresentanti: il database controlla chi firma (sessione 3a).
    await aBlocchi(dati.incarichi, (b) => tx.insert(incarico).values(b));
    // Un incarico su dieci con il compenso trattenuto è firmato prima che ci fosse la regola (sessione 6a, scelta K).
    const senzaRegola = new Set(dati.incarichi.filter((i) => i.compensoTrattenuto && !i.compensoCome).map((i) => i.id));
    await aBlocchi(dati.firme.filter((f) => !senzaRegola.has(f.incaricoId)), (b) => tx.insert(firmaDellIncarico).values(b));
    await firmePrimaDellaRegola(tx, () => aBlocchi(dati.firme.filter((f) => senzaRegola.has(f.incaricoId)), (b) => tx.insert(firmaDellIncarico).values(b)));
    // Dopo proprietari e rappresentanti: il database controlla chi aderisce (sessione 3b).
    await aBlocchi(dati.adesioni, (b) => tx.insert(adesione).values(b));
    await aBlocchi(dati.informative, (b) => tx.insert(informativa).values(b));
    // Dopo incarichi, firme e inquilini: il database controlla l'incarico firmato da tutti (sessione 3c).
    await aBlocchi(dati.doveSiPaga, (b) => tx.insert(doveSiPaga).values(b));
    // Prima il primo conto di ognuno, poi i cambi. Due su tre di chi paga su un conto hanno già riavuto il foglio, con quel conto
    // (sessione 7d); gli altri no, e la scheda della loro casa lo dice.
    await aBlocchi(dati.conti, (b) => tx.insert(contoBancario).values(b));
    await tx.execute(sql`
      with rifatti as (
        insert into dove_si_paga (inquilino_id, incarico_id, agenzia_id, conto_id, come, giorno, da_lavoro_id)
        select d.inquilino_id, d.incarico_id, d.agenzia_id, k.id, case abs(hashtext(d.id::text)) % 4 when 0 then 'raccomandata' else 'in-agenzia' end, ${oggi}::date - 1, d.da_lavoro_id
        from dove_si_paga d join incarico i on i.id = d.incarico_id join conto_bancario k on k.id = conto_della_casa(i.casa_id, ${oggi}::date - 1)
        where abs(hashtext(d.inquilino_id::text)) % 3 < 2 returning inquilino_id, come, da_lavoro_id)
      insert into fatto (voce, tipo, fonte, da_lavoro_id, locazione_id, persona_id, il)
      select 'contratto', 'dove-si-paga-consegnato', case r.come when 'in-agenzia' then 'banco' else r.come end, r.da_lavoro_id, x.locazione_id, x.persona_id, ${oggi}::date - interval '14 hours'
      from rifatti r join inquilino x on x.id = r.inquilino_id`);
    await aBlocchi(dati.creazioni, (b) => tx.insert(creazioneDiAccount).values(b));
    // Dopo case e locazioni: i fatti della casa le nominano (sessione 2c).
    await aBlocchi(dati.fatti, (b) => tx.insert(fatto).values(b));
    // Sessione 4a: i canoni di 5 anni e i numeri dei mesi li fanno i compiti veri del lavoro notturno. Tre proprietari su
    // cinque hanno visto lo stato di dicembre, che al 15 non è ancora contato. Ogni notte dei 5 anni ha il suo giro.
    await canoniDelMese.fai(tx, oggi);
    await tx.execute(sql`
      insert into stato_visto (persona_id, societa_id, casa_id, agenzia_id, mese, giorno)
      select p.persona_id, p.societa_id, p.casa_id, p.agenzia_id, k.mese, least(k.mese + abs(hashtext(p.id::text)) % 15, ${oggi}::date)
      from canone_del_mese k join locazione l on l.id = k.locazione_id
        join proprieta p on p.casa_id = l.casa_id and p.dal <= k.mese and (p.al is null or p.al >= ${oggi}::date)
      where k.mese = date_trunc('month', ${oggi}::date) and abs(hashtext(p.id::text)) % 5 < 3
      on conflict do nothing`);
    // Sessione 5a: a una locazione su cinque il canone è stato corretto a dicembre, per gli ultimi tre mesi aperti; a una su
    // dieci due volte. Più del vero, per misurare il caso peggiore.
    await tx.execute(sql`
      with corrette as (
        insert into versione_del_canone (locazione_id, versione, canone, oneri, giorno_di_scadenza, motivo, giorno, da_lavoro_id)
        select l.id, n, l.canone + 1000 * n, l.oneri, l.giorno_di_scadenza, 'copiato male dal contratto', ${oggi}::date - 10 + n,
          (select d.id from account_di_lavoro d where d.agenzia_id = l.agenzia_id order by d.id limit 1)
        from locazione l cross join generate_series(2, 3) n
        where abs(hashtext(l.id::text)) % (5 * (n - 1)) = 0 and exists (select 1 from canone_del_mese k where k.locazione_id = l.id)
        returning id, locazione_id, giorno, da_lavoro_id
      ), scritte as (
        insert into fatto (voce, tipo, fonte, da_lavoro_id, locazione_id, versione_del_canone_id, il)
        select 'canone', 'canone-corretto', 'banco', da_lavoro_id, locazione_id, id, giorno from corrette)
      select 1 from corrette`);
    await tx.execute(sql`
      insert into mese_corretto (canone_del_mese_id, versione_id)
      select k.id, v.id from versione_del_canone v join canone_del_mese k on k.locazione_id = v.locazione_id
      where k.mese > ${oggi}::date - interval '3 months'`);
    // Sessione 5b: dove si paga in agenzia, i mesi sono stati incassati, ciascuno con la sua ricevuta; restano da pagare uno
    // su cinque a dicembre e uno su venti a novembre, e dove l'incarico lo ammette uno su dieci è pagato a metà. Le righe
    // rispettano le regole del database, che qui, su decine di migliaia, non le ricontrolla una per una. Un incasso su
    // quaranta ha una ricevuta di carta, con il numero del blocchetto (sessione 5e). Dalla sessione 7a anche dove si paga con
    // bonifico sul conto di ƎE, che ha la stessa ricevuta e la stessa consegna (sessione 7b).
    const DEGLI_INCASSI = ["incasso", "arrivo", "parte_dell_incasso", "ricevuta", "file_della_ricevuta", "contabile_di_chi_abita", "mese_della_contabile", "risposta_alla_contabile"];
    for (const tabella of DEGLI_INCASSI) await tx.execute(sql.raw(`alter table ${tabella} disable trigger user`));
    await tx.execute(sql`
      with da_pagare as (
        select k.id, k.locazione_id, l.agenzia_id, t.dovuto, i.parziali, i.dove_paga, c.id as casa_id, c.attiva_dal, abs(hashtext(k.id::text)) as caso,
          least(t.scadenza + abs(hashtext(k.id::text)) % 12 - 4, ${oggi}::date) as giorno, k.mese
        from canone_del_mese k join locazione l on l.id = k.locazione_id join casa c on c.id = l.casa_id
          join incarico i on i.casa_id = c.id and i.dove_paga in ('agenzia', 'bonifico-ee')
          cross join lateral (select v.scadenza, v.canone + v.oneri as dovuto from versioni_del_mese(k.id) v order by v.posto desc limit 1) t
      ), incassati as (
        select p.*, gen_random_uuid() as incasso_id, x.persona_id, x.societa_id, p.dove_paga = 'agenzia' and p.caso % 40 = 1 as di_carta,
          case when p.parziali and p.caso % 10 = 0 then p.dovuto / 2 else p.dovuto end as importo,
          (select d.id from account_di_lavoro d where d.agenzia_id = p.agenzia_id order by d.id limit 1) as da_lavoro_id
        from da_pagare p join lateral (
          select persona_id, societa_id from inquilino
          where locazione_id = p.locazione_id and dal <= p.giorno and (al is null or al >= p.giorno) order by dal, id limit 1) x on true
        where p.giorno >= p.attiva_dal and (p.dovuto < 500000 or p.dove_paga = 'bonifico-ee')
          and not (p.mese = date_trunc('month', ${oggi}::date) and p.caso % 5 = 0)
          and not (p.mese = date_trunc('month', ${oggi}::date) - interval '1 month' and p.caso % 20 = 0)
      ), incassi as (
        insert into incasso (id, locazione_id, agenzia_id, persona_id, societa_id, giorno, importo, mezzo, fonte, da_lavoro_id, registrato_il)
        select incasso_id, locazione_id, agenzia_id, persona_id, societa_id, giorno, importo, case when dove_paga = 'agenzia' then 'contanti' else 'bonifico' end, case when di_carta then 'piano-carta' else 'banco' end, da_lavoro_id, giorno + interval '10 hours'
        from incassati
      ), parti as (
        insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo) select incasso_id, id, importo from incassati
      ), numerate as (
        insert into ricevuta (incasso_id, agenzia_id, anno, numero, carta)
        select incasso_id, agenzia_id, anno, case when not di_carta then posto end, case when di_carta then posto end
        from (select i.*, extract(year from giorno) as anno, row_number() over (partition by agenzia_id, di_carta, extract(year from giorno) order by giorno, incasso_id) as posto
              from incassati i) i returning agenzia_id, anno, numero
      ), serie as (
        insert into serie_delle_ricevute (agenzia_id, anno, ultimo) select agenzia_id, anno, max(numero) from numerate where numero is not null group by agenzia_id, anno
      )
      insert into fatto (voce, tipo, fonte, da_lavoro_id, locazione_id, incasso_id, il)
      select 'canone', 'incasso-registrato', case when di_carta then 'piano-carta' else 'banco' end, da_lavoro_id, locazione_id, incasso_id, giorno + interval '10 hours' from incassati`);
    await tx.execute(sql.raw(FILE_FINTI));
    // Sessione 7a: dove si paga sul conto di chi possiede, i soldi sono arrivati lì, senza ricevuta né consegna. Restano da pagare
    // gli stessi mesi recenti, e quelli in cui la persona o la società indicata non aveva ancora la casa o non l'aveva più, o
    // nessuno rappresentava la società. Uno su dieci è arrivato in due volte, uno su dieci solo a metà; due su tre li ha
    // confermati chi li ha avuti, gli altri li ha scritti ƎE: tre su quattro perché l'ha sentito, uno perché ha visto l'estratto conto, e
    // allora per la società non l'ha detto nessuno (sessione 7f).
    await tx.execute(sql`
      with arrivati as (
        select gen_random_uuid() as id, k.id as canone_del_mese_id, k.locazione_id, l.agenzia_id, i.indicata_persona_id as persona_id, i.indicata_societa_id as societa_id,
          case when v.base = 'estratto-conto' then null else r.id end as rappresentante_id, v.base, case when v.base = 'estratto-conto' then g.giorno end as accreditato_il, q.importo, q.mancava, least(g.giorno + q.dopo, ${oggi}::date) + interval '10 hours' + q.dopo * interval '1 minute' as il,
          case when g.caso % 3 > 0 then 'piattaforma' else (array['banco', 'telefono', 'email', 'estratto-conto'])[g.caso / 3 % 4 + 1] end as fonte,
          case when g.caso % 3 = 0 then (select d.id from account_di_lavoro d where d.agenzia_id = l.agenzia_id order by d.id limit 1) end as da_lavoro_id
        from canone_del_mese k join locazione l on l.id = k.locazione_id join casa c on c.id = l.casa_id
          join incarico i on i.casa_id = c.id and i.dove_paga = 'bonifico-proprietario'
          cross join lateral (select v.scadenza, v.canone + v.oneri as dovuto from versioni_del_mese(k.id) v order by v.posto desc limit 1) t
          cross join lateral (select abs(hashtext(k.id::text)) as caso, least(t.scadenza + abs(hashtext(k.id::text)) % 12 - 4, ${oggi}::date) as giorno) g
          cross join lateral (select case when g.caso % 3 > 0 then null when g.caso / 3 % 4 = 3 then 'estratto-conto' else 'detto' end as base) v
          cross join lateral (values (case when g.caso % 10 < 2 then t.dovuto / 2 else t.dovuto end, t.dovuto, 0), (t.dovuto - t.dovuto / 2, t.dovuto - t.dovuto / 2, 3)) q(importo, mancava, dopo)
          left join rappresentante r on r.societa_id = i.indicata_societa_id and r.dal <= g.giorno and (r.al is null or r.al >= least(g.giorno + 3, ${oggi}::date))
        where g.giorno >= c.attiva_dal and (q.dopo = 0 or g.caso % 10 = 0) and (i.indicata_societa_id is null or r.id is not null)
          and not (k.mese = date_trunc('month', ${oggi}::date) and g.caso % 5 = 0)
          and not (k.mese = date_trunc('month', ${oggi}::date) - interval '1 month' and g.caso % 20 = 0)
          and exists (select from proprieta p where p.casa_id = c.id and (p.persona_id = i.indicata_persona_id or p.societa_id = i.indicata_societa_id)
            and p.dal < k.mese + interval '1 month' and p.dal <= g.giorno and (p.al is null or p.al >= least(g.giorno + 3, ${oggi}::date)))
      ), arrivi as (
        insert into arrivo (id, locazione_id, agenzia_id, persona_id, societa_id, rappresentante_id, importo, fonte, da_lavoro_id, base, accreditato_il, registrato_il)
        select id, locazione_id, agenzia_id, persona_id, societa_id, rappresentante_id, importo, fonte, da_lavoro_id, base, accreditato_il, il from arrivati
      ), parti as (
        insert into parte_dell_incasso (arrivo_id, canone_del_mese_id, importo, mancava) select id, canone_del_mese_id, importo, mancava from arrivati
      )
      insert into fatto (voce, tipo, fonte, da_lavoro_id, locazione_id, arrivo_id, il)
      select 'canone', 'arrivo-registrato', fonte, da_lavoro_id, locazione_id, id, il from arrivati`);
    // Sessione 7h: chi abita ha mandato la sua contabile, finta, tre mesi su quattro, un giorno prima della conferma, che le risponde; una su
    // dieci era stata cambiata. Dove il mese è ancora aperto aspetta: è quello che pesa sulle pagine di chi riceve e di chi abita.
    // Le statistiche prima: senza, il database rilegge tutto per ogni mese e ci mette quasi un minuto in più.
    await tx.execute(sql.raw("analyze canone_del_mese, arrivo, parte_dell_incasso, incasso, versione_del_canone, riga_del_canone, mese_corretto, locazione, casa, incarico, inquilino, rappresentante"));
    await tx.execute(sql`
      with mandate as (
        select gen_random_uuid() as id, gen_random_uuid() as prima_id, k.mese, k.locazione_id, l.agenzia_id, i.indicata_persona_id as a_persona_id, i.indicata_societa_id as a_societa_id,
          q.persona_id, q.societa_id, coalesce(q.persona_id, r.persona_id) as caricata_da, r.id as rappresentante_id, x.id as arrivo_id, x.registrato_il,
          coalesce(x.registrato_il - interval '1 day', least(k.mese + 9, ${oggi}::date) + interval '9 hours') as il, abs(hashtext(k.id::text)) as caso
        from canone_del_mese k join locazione l on l.id = k.locazione_id join casa c on c.id = l.casa_id and c.attiva_dal is not null
          join incarico i on i.casa_id = c.id and i.dove_paga = 'bonifico-proprietario' and num_nonnulls(i.indicata_persona_id, i.indicata_societa_id) = 1
          cross join lateral conto_del_mese(k.id) t
          left join lateral (select a.id, a.registrato_il from parte_dell_incasso p join arrivo a on a.id = p.arrivo_id where p.canone_del_mese_id = k.id order by a.registrato_il desc limit 1) x on t.pagato >= t.dovuto
          join lateral (select n.persona_id, n.societa_id from inquilino n where n.locazione_id = l.id and n.dal <= k.mese and (n.al is null or n.al > k.mese + 31) order by n.dal, n.id limit 1) q on true
          left join lateral (select r.id, r.persona_id from rappresentante r where r.societa_id = q.societa_id and r.dal <= k.mese and (r.al is null or r.al > k.mese + 31) limit 1) r on true
        where abs(hashtext(k.id::text)) % 4 > 0 and k.mese >= c.attiva_dal and (t.pagato < t.dovuto or x.id is not null) and (q.societa_id is null or r.id is not null)
      ), cambiate as (
        insert into contabile_di_chi_abita (id, locazione_id, agenzia_id, persona_id, societa_id, caricata_da, rappresentante_id, a_persona_id, a_societa_id, inviata_il, contenuto, impronta)
        select prima_id, locazione_id, agenzia_id, persona_id, societa_id, caricata_da, rappresentante_id, a_persona_id, a_societa_id, il - interval '1 hour', '%PDF-finto', ${IMPRONTA} from mandate where caso % 10 = 1
      ), buone as (
        insert into contabile_di_chi_abita (id, locazione_id, agenzia_id, persona_id, societa_id, caricata_da, rappresentante_id, a_persona_id, a_societa_id, inviata_il, contenuto, impronta, sostituisce_id)
        select id, locazione_id, agenzia_id, persona_id, societa_id, caricata_da, rappresentante_id, a_persona_id, a_societa_id, il, '%PDF-finto', ${IMPRONTA}, case when caso % 10 = 1 then prima_id end from mandate
      ), mesi as (
        insert into mese_della_contabile (contabile_id, mese) select id, mese from mandate union all select prima_id, mese from mandate where caso % 10 = 1
      )
      insert into risposta_alla_contabile (contabile_id, risposta, arrivo_id, il) select id, 'arrivato', arrivo_id, registrato_il from mandate where arrivo_id is not null`);
    // Sessione 6b: ogni incasso è stato consegnato il giorno dopo alla persona o alla società indicata nell'incarico, con un
    // compenso del 5% dove si trattiene; uno su quaranta è corretto a mano, uno su trenta l'ha ritirato un'altra persona con
    // la delega. Ogni consegna ha la sua ricevuta, in una serie sua (sessione 6c). Restano da consegnare quelli degli ultimi
    // giorni: la coda di un'agenzia che consegna ogni settimana. Una su tre è con bonifico (sessione 6e), con la sua contabile
    // finta, e nove volte su dieci chi l'ha avuta ha premuto «Ricevuto».
    const DELLE_CONSEGNE = ["consegna", "parte_della_consegna", "contabile_della_consegna", "conferma_della_consegna"];
    for (const tabella of DELLE_CONSEGNE) await tx.execute(sql.raw(`alter table ${tabella} disable trigger user`));
    await tx.execute(sql`
      with da_consegnare as (
        select y.id as incasso_id, gen_random_uuid() as consegna_id, l.casa_id, y.agenzia_id, i.id as incarico_id, i.indicata_persona_id as persona_id,
          i.indicata_societa_id as societa_id, r.id as rappresentante_id, y.giorno + 1 as giorno, y.importo, p.canone_del_mese_id, y.da_lavoro_id,
          abs(hashtext(y.id::text)) as caso, case when i.compenso_trattenuto then y.importo / 20 else 0 end as calcolato
        from incasso y join parte_dell_incasso p on p.incasso_id = y.id join locazione l on l.id = y.locazione_id
          join lateral (select * from incarico i where i.casa_id = l.casa_id order by i.versione desc limit 1) i on true
          left join lateral (select r.id from rappresentante r where r.societa_id = i.indicata_societa_id order by r.dal desc limit 1) r on true
        where y.giorno < ${oggi}::date - 7 and (i.indicata_societa_id is null or r.id is not null)
      ), contate as (
        select *, calcolato - case when caso % 40 = 1 and calcolato > 200 then 200 else 0 end as compenso from da_consegnare
      ), consegne as (
        insert into consegna (id, casa_id, agenzia_id, incarico_id, persona_id, societa_id, rappresentante_id, giorno, importo, mezzo, fattura, delegato, delega_del, da_lavoro_id, registrata_il)
        select consegna_id, casa_id, agenzia_id, incarico_id, persona_id, societa_id, rappresentante_id, giorno, importo - compenso, case when caso % 3 = 0 then 'bonifico' else 'contanti' end,
          case when compenso > 0 then caso % 900 + 1 || '/' || extract(year from giorno) end, case when caso % 30 = 1 then 'Davide Serra' end,
          case when caso % 30 = 1 then giorno end, da_lavoro_id, giorno + interval '10 hours' from contate
      ), parti as (
        insert into parte_della_consegna (consegna_id, canone_del_mese_id, incassato, calcolato, compenso, motivo)
        select consegna_id, canone_del_mese_id, importo, calcolato, compenso, case when compenso <> calcolato then 'sconto di quel mese' end from contate
      ), numerate as (
        insert into ricevuta (consegna_id, agenzia_id, anno, numero, dati)
        select consegna_id, agenzia_id, extract(year from giorno), row_number() over (partition by agenzia_id, extract(year from giorno) order by giorno, consegna_id),
          case when caso % 3 = 0 then '{}'::jsonb end
        from contate returning agenzia_id, anno, numero
      ), contabili as (
        insert into contabile_della_consegna (casa_id, agenzia_id, da_lavoro_id, caricata_il, consegna_id, contenuto, impronta)
        select casa_id, agenzia_id, da_lavoro_id, giorno + interval '10 hours', consegna_id, '%PDF-finto', ${IMPRONTA} from contate where caso % 3 = 0
      ), serie as (
        insert into serie_delle_ricevute (agenzia_id, di, anno, ultimo) select agenzia_id, 'consegna', anno, max(numero) from numerate group by agenzia_id, anno
      ), fatti as (
        insert into fatto (voce, tipo, fonte, da_lavoro_id, casa_id, consegna_id, il)
        select 'consegna', 'consegna-registrata', 'banco', da_lavoro_id, casa_id, consegna_id, giorno + interval '10 hours' from contate
      )
      update incasso y set consegna_id = c.consegna_id from contate c where c.incasso_id = y.id`);
    await tx.execute(sql`
      with confermate as (
        insert into conferma_della_consegna (consegna_id, persona_id, rappresentante_id, confermata_il)
        select c.id, coalesce(c.persona_id, r.persona_id), r.id, c.giorno + 1 + interval '10 hours'
        from consegna c left join rappresentante r on r.id = c.rappresentante_id
        where c.mezzo = 'bonifico' and abs(hashtext(c.id::text)) % 10 > 0
        returning consegna_id, persona_id, confermata_il
      ), rifatte as (
        insert into file_della_ricevuta (ricevuta_id, tipo, contenuto)
        select v.id, 'confermata', '%PDF-finto' from confermate k join ricevuta v on v.consegna_id = k.consegna_id
      )
      insert into fatto (voce, tipo, fonte, persona_id, casa_id, consegna_id, il)
      select 'consegna', 'consegna-ricevuta', 'piattaforma', k.persona_id, c.casa_id, c.id, k.confermata_il from confermate k join consegna c on c.id = k.consegna_id`);
    await tx.execute(sql.raw(FILE_FINTI));
    for (const tabella of [...DEGLI_INCASSI, ...DELLE_CONSEGNE]) await tx.execute(sql.raw(`alter table ${tabella} enable trigger user`));
    await misureDelPilota.fai(tx, oggi);
    await tx.execute(sql`
      with giri as (
        insert into giro_della_notte (giorno, iniziato_il, finito_il)
        select g::date, g + interval '2 hours', g + interval '2 hours 2 seconds'
        from generate_series(${oggi}::timestamptz - interval '5 years', ${oggi}::timestamptz, interval '1 day') g
        returning id, finito_il
      )
      insert into esito_del_compito (giro_id, compito, esito, quante, lasciate, il)
      select g.id, v.compito, 'niente-da-fare', 0, 0, g.finito_il
      from giri g cross join (values (${canoniDelMese.nome}), (${misureDelPilota.nome})) v(compito)`);
  });
}
