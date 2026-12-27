import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  caricaViaDeiTigli,
  ID_AGENZIA,
  ID_LOCAZIONE_FINITA,
  ID_LOCAZIONE_IN_CORSO,
  ID_SAN_VITALE,
  ID_TIGLI,
  OGGI,
  PERSONE,
  type Tipo,
} from "../prova/via-dei-tigli";
import {
  caricaLeSocieta,
  ID_GLICINI,
  ID_GLICINI_8,
  ID_GLICINI_10,
  ID_LOCAZIONE_GLICINI,
  ID_LOCAZIONE_GLICINI_FINITA,
  ID_STUDIO_VERDI,
  idDella,
  PERSONE_DELLE_SOCIETA,
  type ChiDellaSocieta,
} from "../prova/societa-di-prova";
import { applicaMigrazioni } from "../src/db.server";
import { persona as tabellaDellePersone } from "../src/db/schema";
import { leCaseDelCliente, leCaseInSql } from "../src/guardiano/case-del-cliente.server";
import { permesso, type Chi } from "../src/guardiano/guardiano.server";
import { apreLaContabileDiChiAbita, leggeIlMese, leggeLaContabile, leggeLaRicevuta, NESSUNA_FONTE, TABELLA, VOCI, type Fonti, type Voce } from "../src/guardiano/tabella";
import { databaseVuoto } from "./aiuto";

// La tabella di PRODUCT.md §10.7 per le 7 persone di Via dei Tigli 14 (ARCHITECTURE.md, «Dati e permessi», «Chi vede
// cosa», «Guardiano», «Fine dei rapporti» e «Da provare all'inizio della costruzione»). Le risposte attese sono scritte
// a mano, una per una, dalla tabella e dalle date dei rapporti: non si ricavano dal codice che le decide.
// Il giorno è quello delle storie di prova (15/12/2026): Luca inquilino dal 2024, Anna dal 1/9/2025, Marco ex inquilino
// della locazione finita il 31/12/2023, Marta e Paolo proprietari dal 2016, Giorgio proprietario in Via San Vitale 31.

type Atteso = "sì" | "sola lettura" | "no";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;

const persona = (tipo: Tipo) => {
  const trovata = PERSONE.find((p) => p.tipo === tipo);
  if (!trovata) throw new Error(`manca ${tipo}`);
  return trovata;
};

async function chiDi(tipo: Tipo | ChiDellaSocieta | "operatrice di un'altra agenzia"): Promise<Chi> {
  const dellaSocieta = PERSONE_DELLE_SOCIETA.find((p) => p.tipo === tipo);
  if (dellaSocieta) {
    const [conto] = (await prova.pool.query<{ id: string }>("select id from account where persona_id = $1", [dellaSocieta.id])).rows;
    if (!conto) throw new Error(`nessun account per ${tipo}`);
    return { tipo: "cliente", accountId: conto.id, personaId: dellaSocieta.id, nome: dellaSocieta.nome, cognome: dellaSocieta.cognome };
  }
  const id = tipo === "operatrice di un'altra agenzia" ? ID_PAOLA : persona(tipo as Tipo).id;
  const [riga] = (
    await prova.pool.query<{ id: string }>("select id from account where persona_id = $1 or account_di_lavoro_id = $1", [id])
  ).rows;
  if (!riga) throw new Error(`nessun account per ${tipo}`);
  if (tipo === "operatore" || tipo === "operatrice di un'altra agenzia") {
    return {
      tipo: "lavoro",
      accountId: riga.id,
      accountDiLavoroId: id,
      agenziaId: tipo === "operatore" ? ID_AGENZIA : ID_ALTRA_AGENZIA,
      nome: "",
      cognome: "",
      passkey: 1,
    };
  }
  return { tipo: "cliente", accountId: riga.id, personaId: id, nome: persona(tipo as Tipo).nome, cognome: persona(tipo as Tipo).cognome };
}

// Le case di un cliente come le leggono le sue pagine (funzione clienteConLeCase del guardiano), senza la sessione.
async function caseDi(chi: Chi, oggi: string) {
  if (chi.tipo !== "cliente") throw new Error("solo un cliente ha le sue case");
  const [letta] = await prova.db.select({ lette: leCaseInSql(oggi) }).from(tabellaDellePersone).where(eq(tabellaDellePersone.id, chi.personaId));
  if (!letta) throw new Error(`manca ${chi.nome}`);
  const viste = leCaseDelCliente(letta.lette, chi.personaId, oggi);
  return { ...viste, case: viste.case.map((c) => ({ ...c, dove: `${c.indirizzo.via} ${c.indirizzo.civico}`, perLa: c.perLa?.ragioneSociale ?? null })) };
}

const comeVede = (dato: Awaited<ReturnType<typeof permesso>>): Atteso =>
  dato === null ? "no" : dato.solaLettura ? "sola lettura" : "sì";

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await caricaLeSocieta(prova.db);
  // Un'altra agenzia con la sua operatrice.
  await prova.pool.query("insert into agenzia (id, nome) values ($1, 'Altra agenzia')", [ID_ALTRA_AGENZIA]);
  await prova.pool.query("insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ($1, $2, 'Paola', 'Neri')", [
    ID_PAOLA,
    ID_ALTRA_AGENZIA,
  ]);
  await prova.pool.query(
    "insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', $1, 'paola.neri@altra-esempio.it', true)",
    [ID_PAOLA],
  );
});
afterAll(() => prova.chiudi());

// Colonne: Marta, Paolo, Luca, Anna, Marco, Giorgio, Sara (le 7 persone), poi Paola, operatrice di un'altra agenzia.
const COLONNE = [
  "proprietario",
  "coproprietario",
  "inquilino",
  "coinquilino",
  "ex inquilino",
  "proprietario di un'altra casa",
  "operatore",
  "operatrice di un'altra agenzia",
] as const;
const S = "sì" as const;
const L = "sola lettura" as const;
const N = "no" as const;

const LUCA = persona("inquilino").id;
const MARTA = persona("proprietario").id;

// Ogni riga: la voce, dove sta (la casa, una delle due locazioni o una persona), le risposte nelle colonne di sopra.
const TABELLA_DELLE_SETTE: [Voce, string, string, Atteso[]][] = [
  ["contratto", "locazione in corso", ID_LOCAZIONE_IN_CORSO, [S, S, S, S, N, N, S, N]],
  // La locazione finita: i proprietari tengono la storia in sola lettura, Marco il suo contratto per 5 anni.
  ["contratto", "locazione finita", ID_LOCAZIONE_FINITA, [L, L, N, N, L, N, S, N]],
  ["ape", "Via dei Tigli 14", ID_TIGLI, [S, S, S, S, N, N, S, N]],
  // Righe aggiunte a §10.7 dall'utente il 20/12/2026: l'inquilino durante la sua locazione, Marco non più.
  ["regolamento-di-condominio", "Via dei Tigli 14", ID_TIGLI, [S, S, S, S, N, N, S, N]],
  ["recapito-dell-amministratore", "Via dei Tigli 14", ID_TIGLI, [S, S, S, S, N, N, S, N]],
  ["verbale-e-luogo-del-pagamento", "locazione in corso", ID_LOCAZIONE_IN_CORSO, [S, S, S, S, N, N, S, N]],
  ["verbale-e-luogo-del-pagamento", "locazione finita", ID_LOCAZIONE_FINITA, [L, L, N, N, N, N, S, N]],
  ["planimetria-e-visura", "Via dei Tigli 14", ID_TIGLI, [S, S, N, N, N, N, S, N]],
  ["incarico-di-gestione", "Via dei Tigli 14", ID_TIGLI, [S, S, N, N, N, N, S, N]],
  ["adesione-e-documento", "Luca", LUCA, [N, N, S, N, N, N, S, N]],
  ["adesione-e-documento", "Marta", MARTA, [S, N, N, N, N, N, S, N]],
  ["canone", "locazione in corso", ID_LOCAZIONE_IN_CORSO, [S, S, S, S, N, N, S, N]],
  ["canone", "locazione finita", ID_LOCAZIONE_FINITA, [L, L, N, N, L, N, S, N]],
  ["consegna", "Via dei Tigli 14", ID_TIGLI, [S, S, N, N, N, N, S, N]],
  // Riga aggiunta a §10.7 con la sessione 4c (scelta G, approvata il 21/12/2026): solo nomi, durante la locazione.
  ["chi-fa-cosa", "Via dei Tigli 14", ID_TIGLI, [S, S, S, S, N, N, S, N]],
  ["scadenze", "locazione in corso", ID_LOCAZIONE_IN_CORSO, [S, S, S, S, N, N, S, N]],
  ["scadenze", "locazione finita", ID_LOCAZIONE_FINITA, [L, L, N, N, N, N, S, N]],
  ["contestazioni", "locazione in corso", ID_LOCAZIONE_IN_CORSO, [S, S, S, S, N, N, S, N]],
  ["contestazioni", "locazione finita", ID_LOCAZIONE_FINITA, [L, L, N, N, N, N, S, N]],
  ["dati-per-le-utenze", "Via dei Tigli 14", ID_TIGLI, [S, S, S, S, N, N, S, N]],
  ["utenze-intestate", "locazione in corso", ID_LOCAZIONE_IN_CORSO, [S, S, S, S, N, N, S, N]],
  // Lo spazio delle bollette: solo la persona; l'operatore mai (voce 3 di «Cosa chiede il percorso 3 alle fondamenta»).
  ["spazio-delle-bollette", "Luca", LUCA, [N, N, S, N, N, N, N, N]],
  ["spazio-delle-bollette", "Marta", MARTA, [S, N, N, N, N, N, N, N]],
  // La carta dell'accesso della persona: lei e ƎE al banco.
  ["accesso", "Luca", LUCA, [N, N, S, N, N, N, S, N]],
  // Via San Vitale 31: solo Giorgio, che la possiede, e ƎE.
  ["ape", "Via San Vitale 31", ID_SAN_VITALE, [N, N, N, N, N, S, S, N]],
  ["planimetria-e-visura", "Via San Vitale 31", ID_SAN_VITALE, [N, N, N, N, N, S, S, N]],
  // I dati di una società (riga di §10.7 della sessione 2-bis c): nessuna delle 7 la rappresenta; ƎE sì.
  ["dati-della-societa", "Glicini Immobiliare S.r.l.", ID_GLICINI, [N, N, N, N, N, N, S, N]],
];

describe("la tabella di §10.7 per le 7 persone di Via dei Tigli 14", () => {
  test("ogni voce della tabella è provata almeno una volta", () => {
    expect(new Set(TABELLA_DELLE_SETTE.map(([voce]) => voce))).toEqual(new Set(VOCI));
  });

  test.each(TABELLA_DELLE_SETTE)("%s in %s", async (voce, _dove, id, attese) => {
    const viste: Record<string, Atteso> = {};
    const volute: Record<string, Atteso> = {};
    for (const [n, colonna] of COLONNE.entries()) {
      viste[colonna] = comeVede(await permesso(prova.db, await chiDi(colonna), { voce, id }, OGGI));
      volute[colonna] = attese[n] ?? N;
    }
    expect(viste).toEqual(volute);
  });

  test("le righe della tabella nel codice sono quelle di PRODUCT.md §10.7, scritta una volta", () => {
    const prodotto = readFileSync(new URL("../../PRODUCT.md", import.meta.url), "utf8");
    const sezione = prodotto.slice(prodotto.indexOf("**10.7 Cosa vede ciascuno**"), prodotto.indexOf("**10.8"));
    const righe = sezione
      .split("\n")
      .filter((r) => r.startsWith("| ") && !r.startsWith("| ---") && !r.startsWith("| |"))
      .map((r) => r.split("|")[1]?.trim());
    expect(new Set(Object.values(TABELLA).map((r) => r.riga))).toEqual(new Set(righe));
  });
});

describe("le date dei rapporti decidono, nessuno toglie l'accesso a mano", () => {
  const vede = async (tipo: Tipo, voce: Voce, id: string, giorno: string) =>
    comeVede(await permesso(prova.db, await chiDi(tipo), { voce, id }, giorno));

  test("Anna vede la locazione dal giorno in cui entra, non il giorno prima", async () => {
    expect(await vede("coinquilino", "canone", ID_LOCAZIONE_IN_CORSO, "2025-08-31")).toBe("no");
    expect(await vede("coinquilino", "canone", ID_LOCAZIONE_IN_CORSO, "2025-09-01")).toBe("sì");
    expect(await vede("coinquilino", "ape", ID_TIGLI, "2025-08-31")).toBe("no");
  });

  test("Marco, finché abitava lì, vedeva tutto della sua locazione; poi solo contratto e ricevute per 5 anni", async () => {
    expect(await vede("ex inquilino", "scadenze", ID_LOCAZIONE_FINITA, "2023-12-31")).toBe("sì");
    expect(await vede("ex inquilino", "ape", ID_TIGLI, "2023-12-31")).toBe("sì");
    expect(await vede("ex inquilino", "ape", ID_TIGLI, "2024-01-01")).toBe("no");
    expect(await vede("ex inquilino", "contratto", ID_LOCAZIONE_FINITA, "2028-12-31")).toBe("sola lettura");
    expect(await vede("ex inquilino", "canone", ID_LOCAZIONE_FINITA, "2028-12-31")).toBe("sola lettura");
    expect(await vede("ex inquilino", "contratto", ID_LOCAZIONE_FINITA, "2029-01-01")).toBe("no");
    expect(await vede("ex inquilino", "canone", ID_LOCAZIONE_FINITA, "2029-01-01")).toBe("no");
  });

  test("Marco non vede la locazione di Luca, Luca non vede quella di Marco", async () => {
    expect(await vede("ex inquilino", "contratto", ID_LOCAZIONE_IN_CORSO, OGGI)).toBe("no");
    expect(await vede("inquilino", "contratto", ID_LOCAZIONE_FINITA, OGGI)).toBe("no");
  });

  test("Marta che vende smette di vedere la casa il giorno dopo la vendita", async () => {
    await prova.pool.query("update proprieta set al = '2026-12-20' where persona_id = $1", [MARTA]);
    try {
      expect(await vede("proprietario", "planimetria-e-visura", ID_TIGLI, "2026-12-20")).toBe("sì");
      expect(await vede("proprietario", "planimetria-e-visura", ID_TIGLI, "2026-12-21")).toBe("no");
      expect(await vede("proprietario", "canone", ID_LOCAZIONE_IN_CORSO, "2026-12-21")).toBe("no");
      // Paolo, che non vende, continua.
      expect(await vede("coproprietario", "canone", ID_LOCAZIONE_IN_CORSO, "2026-12-21")).toBe("sì");
    } finally {
      await prova.pool.query("update proprieta set al = null where persona_id = $1", [MARTA]);
    }
  });

  test("un rapporto che comincia domani oggi non dà niente", async () => {
    expect(await vede("inquilino", "canone", ID_LOCAZIONE_IN_CORSO, "2024-01-31")).toBe("no");
    expect(await vede("proprietario", "ape", ID_TIGLI, "2016-02-29")).toBe("no");
  });
});

// La riga «Canone» mese per mese (sessione 5d; scelta J del pezzo 5): chi possiede oggi legge tutto; chi abita, dal mese in
// cui è cominciato il suo rapporto; chi abitava, i suoi mesi per 5 anni. Oggi è il 15/12/2026.
describe("i mesi e le ricevute che ciascuno legge", () => {
  const con = (fonti: Partial<Fonti>): Fonti => ({ ...NESSUNA_FONTE, casaAttiva: true, ...fonti });
  const rappresentata = (dal: string, al: string | null, fonti: Partial<Pick<Fonti, "proprieta" | "inquilino">>) =>
    con({ perLeSocieta: [{ rappresentanza: { dal, al }, proprieta: [], inquilino: [], ...fonti }] });
  const ANNA = con({ inquilino: [{ dal: "2025-09-15", al: null }] });
  const MARCO = con({ inquilino: [{ dal: "2019-02-01", al: "2023-12-31" }], locazioneFinita: true });

  test.each<[string, Fonti, Record<string, boolean>]>([
    ["chi possiede oggi", con({ proprieta: [{ dal: "2026-03-01", al: null }] }), { "2024-02-01": true, "2027-01-01": true }],
    ["chi ha venduto ieri", con({ proprieta: [{ dal: "2016-03-01", al: "2026-12-14" }] }), { "2024-02-01": false, "2026-12-01": false }],
    ["chi abita, entrato il 15 settembre 2025", ANNA, { "2025-08-01": false, "2025-09-01": true, "2026-12-01": true, "2027-01-01": true }],
    ["chi abita e va via a marzo", con({ inquilino: [{ dal: "2025-09-01", al: "2027-03-31" }] }), { "2027-03-01": true, "2027-04-01": false }],
    ["chi abitava", MARCO, { "2019-01-01": false, "2019-02-01": true, "2023-12-01": true, "2024-01-01": false }],
    ["chi abitava, dopo 5 anni", con({ inquilino: [{ dal: "2019-02-01", al: "2021-12-14" }] }), { "2021-12-01": false }],
    ["chi comincia domani", con({ inquilino: [{ dal: "2026-12-16", al: null }] }), { "2026-12-01": false, "2027-01-01": false }],
    ["chi ha l'ingresso da scrivere", con({ inquilino: [{ dal: null, al: null }] }), { "2026-12-01": false }],
    ["chi rappresenta oggi la società che possiede", rappresentata("2026-12-11", null, { proprieta: [{ dal: "2026-02-01", al: null }] }), { "2026-04-01": true }],
    ["chi la rappresentava", rappresentata("2020-01-01", "2026-12-14", { proprieta: [{ dal: "2026-02-01", al: null }] }), { "2026-04-01": false }],
    ["una casa non ancora attiva", { ...ANNA, casaAttiva: false }, { "2026-12-01": false }],
    ["chi lavora in agenzia, anche se non è attiva", { ...NESSUNA_FONTE, stessaAgenzia: true }, { "2024-02-01": true }],
    ["nessuno", con({}), { "2026-12-01": false }],
  ])("%s", (_chi, fonti, attesi) => {
    expect(Object.fromEntries(Object.keys(attesi).map((mese) => [mese, leggeIlMese(fonti, mese, OGGI)]))).toEqual(attesi);
  });

  test("una ricevuta con più mesi si legge se sono tutti suoi, o se l'ha pagata chi guarda", () => {
    const legge = (fonti: Fonti, mesi: string[], haPagato = false) => leggeLaRicevuta(fonti, { mesi, haPagato }, OGGI);
    expect(legge(ANNA, ["2025-09-01", "2025-10-01"])).toBe(true);
    expect(legge(ANNA, ["2025-08-01", "2025-09-01"])).toBe(false);
    // Pagata in anticipo e poi l'affitto è finito prima: resta di chi l'ha pagata, non degli altri.
    expect(legge(MARCO, ["2023-12-01", "2024-01-01"])).toBe(false);
    expect(legge(MARCO, ["2023-12-01", "2024-01-01"], true)).toBe(true);
    // Averla pagata non basta senza un rapporto che valga oggi.
    expect(legge(con({ inquilino: [{ dal: "2019-02-01", al: "2021-12-14" }] }), ["2021-11-01"], true)).toBe(false);
    expect(legge({ ...ANNA, casaAttiva: false }, ["2026-12-01"], true)).toBe(false);
    // Una ricevuta che non dice i suoi mesi non è di nessun cliente.
    expect(legge(ANNA, [], true)).toBe(false);
    expect(legge(con({ proprieta: [{ dal: "2016-03-01", al: null }] }), [])).toBe(false);
  });
});

// La contabile di un bonifico dice il conto corrente di chi l'ha ricevuto: fra i clienti la apre solo lui (decisione dell'utente del
// 26/12/2026 sulle contabili, che l'agente legge anche per quella di ƎE; prima bastava possedere la casa).
describe("la contabile: chi ha ricevuto quei soldi, finché possiede la casa", () => {
  const con = (altre: Partial<Fonti>): Fonti => ({ ...NESSUNA_FONTE, casaAttiva: true, ...altre });
  const DA_SEMPRE = { dal: "2016-03-01", al: null };
  const societa = (al: string | null, dal = "2020-01-01") => con({ perLeSocieta: [{ rappresentanza: { dal, al }, proprieta: [{ dal: "2020-01-01", al: null }], inquilino: [] }] });
  test.each<[string, Fonti, boolean, boolean]>([
    ["chi li ha ricevuti", con({ proprieta: [DA_SEMPRE] }), true, true],
    ["chi possiede la casa con lui, da sempre", con({ proprieta: [DA_SEMPRE] }), false, false],
    ["chi l'ha comprata dopo", con({ proprieta: [{ dal: "2026-11-11", al: null }] }), false, false],
    ["chi li ha ricevuti e poi l'ha venduta", con({ proprieta: [{ dal: "2016-03-01", al: "2026-12-14" }] }), true, false],
    ["chi la abita, anche se ha pagato lui", con({ inquilino: [DA_SEMPRE] }), false, false],
    ["chi rappresenta oggi la società che li ha ricevuti", societa(null, "2026-12-01"), true, true],
    ["chi rappresenta oggi un'altra società proprietaria", societa(null), false, false],
    ["chi la rappresentava quel giorno, e non più", societa("2026-12-14"), true, false],
    ["una casa non più attiva", con({ proprieta: [DA_SEMPRE], casaAttiva: false }), true, false],
    ["chi lavora nella sua agenzia", { ...NESSUNA_FONTE, stessaAgenzia: true }, false, true],
    ["nessuno", con({}), false, false],
  ])("%s", (_chi, fonti, haRicevuto, attesa) => {
    expect(leggeLaContabile(fonti, haRicevuto, OGGI)).toBe(attesa);
  });
});

// La contabile di chi abita (pezzo 7, sessione 7h; PRODUCT.md §12, decisione dell'utente del 26/12/2026, 3.4): chi l'ha caricata, chi riceveva
// quei soldi e chi lavora in ƎE. Una regola sola per la pagina, il file e «Ricevute». Le risposte sono scritte a mano.
describe("la contabile di chi abita: chi l'ha caricata, chi riceve quei soldi e ƎE", () => {
  const con = (altre: Partial<Fonti>): Fonti => ({ ...NESSUNA_FONTE, casaAttiva: true, ...altre });
  const DA_SEMPRE = { dal: "2016-03-01", al: null };
  const [LUCA_ID, MARTA_ID, GLICINI_ID] = ["luca", "marta", "glicini"];
  const DI_LUCA = { diId: LUCA_ID, aId: MARTA_ID, sostituita: false, abitaAncora: true, mesiAperti: false };
  const inAffitto = con({ inquilino: [{ dal: "2024-01-01", al: null }] });
  const possiede = con({ proprieta: [DA_SEMPRE] });
  const rappresenta = (al: string | null, che: "proprieta" | "inquilino") => con({ perLeSocieta: [{ rappresentanza: { dal: "2020-01-01", al }, proprieta: [], inquilino: [], [che]: [DA_SEMPRE] }] });
  test.each<[string, Fonti, string, Partial<typeof DI_LUCA>, boolean]>([
    ["chi l'ha caricata", inAffitto, LUCA_ID, {}, true],
    ["chi l'ha caricata, anche quella che ha sostituito", inAffitto, LUCA_ID, { sostituita: true }, true],
    ["chi abita con lui", inAffitto, "anna", {}, false],
    ["chi abitava lì prima di lui", con({ inquilino: [{ dal: "2019-02-01", al: "2023-12-31" }] }), "marco", {}, false],
    ["chi l'ha caricata e non abita più lì, per 5 anni", con({ inquilino: [{ dal: "2019-02-01", al: "2023-12-31" }] }), LUCA_ID, { abitaAncora: false }, true],
    ["chi l'ha caricata, 5 anni dopo l'uscita", con({ inquilino: [{ dal: "2019-02-01", al: "2021-12-14" }] }), LUCA_ID, { abitaAncora: false }, false],
    ["chi riceve quei soldi", possiede, MARTA_ID, {}, true],
    ["chi riceve quei soldi, una sostituita", possiede, MARTA_ID, { sostituita: true }, false],
    ["chi possiede la casa con chi li riceve", possiede, "paolo", {}, false],
    ["chi li riceveva e ha venduto", con({ proprieta: [{ dal: "2016-03-01", al: "2026-12-14" }] }), MARTA_ID, {}, false],
    ["chi ha comprato dopo", con({ proprieta: [{ dal: "2026-12-15", al: null }] }), "nuovo", {}, false],
    ["chi riceve quei soldi, uscito chi l'ha caricata, mese chiuso", possiede, MARTA_ID, { abitaAncora: false }, false],
    ["chi riceve quei soldi, uscito chi l'ha caricata, mese ancora aperto", possiede, MARTA_ID, { abitaAncora: false, mesiAperti: true }, true],
    ["chi rappresenta oggi la società che li riceve", rappresenta(null, "proprieta"), GLICINI_ID, { aId: GLICINI_ID }, true],
    ["chi la rappresentava e non più", rappresenta("2026-12-14", "proprieta"), GLICINI_ID, { aId: GLICINI_ID }, false],
    ["chi rappresenta oggi la società che abita", rappresenta(null, "inquilino"), GLICINI_ID, { diId: GLICINI_ID }, true],
    ["chi rappresentava la società che abita", rappresenta("2026-12-14", "inquilino"), GLICINI_ID, { diId: GLICINI_ID }, false],
    // Avere quel nome non basta: serve il rapporto giusto con la casa.
    ["il codice di chi l'ha caricata, senza abitare lì", possiede, LUCA_ID, {}, false],
    ["il codice di chi riceve, senza possedere la casa", inAffitto, MARTA_ID, {}, false],
    ["una casa non più attiva", { ...inAffitto, casaAttiva: false }, LUCA_ID, {}, false],
    ["chi lavora nella sua agenzia, anche una sostituita", { ...NESSUNA_FONTE, stessaAgenzia: true }, "sara", { sostituita: true, abitaAncora: false }, true],
    ["nessuno", con({}), LUCA_ID, {}, false],
  ])("%s", (_chi, fonti, chi, altro, attesa) => {
    expect(apreLaContabileDiChiAbita(fonti, chi, { ...DI_LUCA, ...altro }, OGGI)).toBe(attesa);
  });
});

describe("identificativi che non portano a niente", () => {
  test.each([
    ["scritto male", "1 or 1=1"],
    ["che non esiste", "00000000-0000-4000-8000-00000000ffff"],
    ["di una persona dove si chiede una casa", LUCA],
  ])("un identificativo %s non dà niente, senza errori", async (_come, id) => {
    for (const colonna of COLONNE) {
      expect(await permesso(prova.db, await chiDi(colonna), { voce: "ape", id }, OGGI)).toBeNull();
      expect(await permesso(prova.db, await chiDi(colonna), { voce: "canone", id }, OGGI)).toBeNull();
    }
  });
});

// PRODUCT.md §10.7, «Casa non ancora attiva» (19/12/2026): finché la casa non è attiva la vede solo l'operatore;
// proprietari e inquilini la vedono dal giorno dell'attivazione, anche chi è già cliente per un'altra casa. Riga nuova
// della tabella del guardiano: «proprietario (o inquilino) di una casa non ancora attiva: niente».
describe("una casa non ancora attiva la vede solo ƎE", () => {
  const ID_PRATELLO = "00000000-0000-4000-8000-0000000001a1";
  const ID_LOCAZIONE_PRATELLO = "00000000-0000-4000-8000-0000000002a1";
  const MESE_DOPO = "2027-03-01";
  const DOVE: [Voce, string][] = VOCI.flatMap((voce): [Voce, string][] => {
    const contenitore = TABELLA[voce].contenitore;
    // Le voci della persona e della società non sono della casa (la società ha la sua prova, più sotto).
    if (contenitore === "persona" || contenitore === "societa") return [];
    return [[voce, contenitore === "locazione" ? ID_LOCAZIONE_PRATELLO : ID_PRATELLO]];
  });
  const vedeQualcosa = async (tipo: Tipo, giorno: string) => {
    const chi = await chiDi(tipo);
    const viste = await Promise.all(DOVE.map(([voce, id]) => permesso(prova.db, chi, { voce, id }, giorno)));
    return viste.some((p) => p !== null);
  };

  beforeAll(async () => {
    // Via del Pratello 12, l'altra casa di Marta, con Luca (già inquilino in Via dei Tigli 14) come inquilino da febbraio.
    await prova.pool.query(
      `insert into casa (id, agenzia_id, via, civico, interno, comune) values ($1, $2, 'Via del Pratello', '12', '2', 'Bologna');
       insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $3, $2, '2027-01-11');
       insert into locazione (id, casa_id, agenzia_id, dal) values ($4, $1, $2, '2027-02-01');
       insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($4, $5, $2, '2027-02-01');`.replace(/\$(\d)/g, (_, n: string) =>
        ["", `'${ID_PRATELLO}'`, `'${ID_AGENZIA}'`, `'${MARTA}'`, `'${ID_LOCAZIONE_PRATELLO}'`, `'${LUCA}'`][Number(n)] ?? ""),
    );
  });

  test("Marta, già proprietaria di Via dei Tigli 14, e Luca, già inquilino lì, non vedono niente: né prima né dopo l'inizio dei rapporti", async () => {
    for (const giorno of ["2027-01-11", MESE_DOPO]) {
      expect(await vedeQualcosa("proprietario", giorno), giorno).toBe(false);
      expect(await vedeQualcosa("inquilino", giorno), giorno).toBe(false);
    }
    // Via dei Tigli 14 la vedono come prima.
    expect(comeVede(await permesso(prova.db, await chiDi("proprietario"), { voce: "ape", id: ID_TIGLI }, MESE_DOPO))).toBe("sì");
  });

  test("ƎE la vede tutta; l'operatrice di un'altra agenzia no", async () => {
    for (const [voce, id] of DOVE) {
      const atteso = TABELLA[voce].mai?.includes("operatore") ? N : S;
      expect(comeVede(await permesso(prova.db, await chiDi("operatore"), { voce, id }, OGGI)), voce).toBe(atteso);
      expect(await permesso(prova.db, await chiDi("operatrice di un'altra agenzia"), { voce, id }, OGGI)).toBeNull();
    }
  });

  test("dal giorno dell'attivazione la vedono secondo la tabella, non il giorno prima", async () => {
    // Qui si prova il guardiano, non l'attivazione: la casa non ha incarico né adesione, e dalla sessione 3b il database
    // rifiuta di attivarla. Il controllo dell'attivazione si spegne solo per questa scrittura, in una transazione.
    await prova.pool.query(
      `begin;
       alter table casa disable trigger casa_attivata_con_firme_e_adesione;
       update casa set attiva_dal = '2027-02-15' where id = '${ID_PRATELLO}';
       alter table casa enable trigger casa_attivata_con_firme_e_adesione;
       commit;`,
    );
    try {
      expect(await vedeQualcosa("proprietario", "2027-02-14")).toBe(false);
      expect(comeVede(await permesso(prova.db, await chiDi("proprietario"), { voce: "planimetria-e-visura", id: ID_PRATELLO }, "2027-02-15"))).toBe(S);
      expect(comeVede(await permesso(prova.db, await chiDi("inquilino"), { voce: "canone", id: ID_LOCAZIONE_PRATELLO }, "2027-02-15"))).toBe(S);
      expect(comeVede(await permesso(prova.db, await chiDi("inquilino"), { voce: "planimetria-e-visura", id: ID_PRATELLO }, "2027-02-15"))).toBe(N);
    } finally {
      await prova.pool.query("update casa set attiva_dal = null where id = $1", [ID_PRATELLO]);
    }
  });

  test("nelle pagine dei clienti: Marta trova solo Via dei Tigli 14, e la casa nuova non si apre", async () => {
    // Nemmeno la riga «la vedrai dal …»: di una casa non ancora attiva non si dice niente, prima e dopo l'inizio.
    for (const giorno of ["2027-01-15", MESE_DOPO]) {
      for (const tipo of ["proprietario", "inquilino"] as const) {
        const viste = await caseDi(await chiDi(tipo), giorno);
        expect([viste.case.map((c) => c.casaId), viste.nonAncora], `${tipo} ${giorno}`).toEqual([[ID_TIGLI], []]);
      }
    }
  });
});

// Il rappresentante di una società (pezzo 2-bis, sessione 2-bis c; PRODUCT.md §10.2 e §10.7, decisioni dell'utente del
// 20/12/2026; storia 2 del pezzo 2-bis e prove automatiche normali). Le persone e le date sono in
// prova/societa-di-prova.ts: Andrea rappresenta la Glicini dall'11/12/2026, Giulia l'ha rappresentata fino al 10/12/2026;
// Elena rappresenta lo Studio Verdi, ex inquilino fino al 31/12/2025, Franco l'ha rappresentato fino al 31/5/2025; Davide
// è l'inquilino di oggi; Teresa una persona dell'agenzia senza rapporti. Risposte scritte a mano.
const COLONNE_DELLE_SOCIETA = [
  "rappresentante di oggi",
  "ex rappresentante",
  "rappresentante della società ex inquilina",
  "ex rappresentante della società ex inquilina",
  "inquilino della società",
  "senza rapporti",
  "operatore",
  "operatrice di un'altra agenzia",
] as const;
const TABELLA_DELLE_SOCIETA: [Voce, string, string, Atteso[]][] = [
  // La casa della Glicini: Andrea come proprietario, per la società; Davide come inquilino; Giulia più niente.
  ["ape", "Via dei Glicini 8", ID_GLICINI_8, [S, N, N, N, S, N, S, N]],
  ["planimetria-e-visura", "Via dei Glicini 8", ID_GLICINI_8, [S, N, N, N, N, N, S, N]],
  ["dati-per-le-utenze", "Via dei Glicini 8", ID_GLICINI_8, [S, N, N, N, S, N, S, N]],
  ["incarico-di-gestione", "Via dei Glicini 8", ID_GLICINI_8, [S, N, N, N, N, N, S, N]],
  ["consegna", "Via dei Glicini 8", ID_GLICINI_8, [S, N, N, N, N, N, S, N]],
  ["chi-fa-cosa", "Via dei Glicini 8", ID_GLICINI_8, [S, N, N, N, S, N, S, N]],
  // La locazione in corso: Andrea vede anche quella cominciata prima di lui (storia 2, passo 7).
  ["contratto", "locazione in corso dei Glicini", ID_LOCAZIONE_GLICINI, [S, N, N, N, S, N, S, N]],
  ["canone", "locazione in corso dei Glicini", ID_LOCAZIONE_GLICINI, [S, N, N, N, S, N, S, N]],
  // La locazione finita dello Studio Verdi: il proprietario di oggi in sola lettura; il rappresentante di oggi dello
  // Studio Verdi contratto e ricevute per 5 anni dalla fine, in sola lettura; chi l'ha rappresentato prima niente.
  ["contratto", "locazione finita dello Studio Verdi", ID_LOCAZIONE_GLICINI_FINITA, [L, N, L, N, N, N, S, N]],
  ["canone", "locazione finita dello Studio Verdi", ID_LOCAZIONE_GLICINI_FINITA, [L, N, L, N, N, N, S, N]],
  ["verbale-e-luogo-del-pagamento", "locazione finita dello Studio Verdi", ID_LOCAZIONE_GLICINI_FINITA, [L, N, N, N, N, N, S, N]],
  // I dati della società: il rappresentante di oggi e ƎE; chi l'ha rappresentata prima e gli altri della casa no.
  ["dati-della-societa", "Glicini Immobiliare S.r.l.", ID_GLICINI, [S, N, N, N, N, N, S, N]],
  ["dati-della-societa", "Studio Verdi S.a.s.", ID_STUDIO_VERDI, [N, N, S, N, N, N, S, N]],
  // Più ruoli (scelta L): Andrea possiede per conto suo Via dei Glicini 10.
  ["ape", "Via dei Glicini 10", ID_GLICINI_10, [S, N, N, N, N, N, S, N]],
  // I suoi dati restano suoi: Andrea non vede il documento d'identità di Davide, né l'accesso di Giulia.
  ["adesione-e-documento", "Davide", idDella("inquilino della società"), [N, N, N, N, S, N, S, N]],
  ["accesso", "Giulia", idDella("ex rappresentante"), [N, S, N, N, N, N, S, N]],
];

describe("il rappresentante vede ciò che vedrebbe la società, finché la rappresenta", () => {
  test.each(TABELLA_DELLE_SOCIETA)("%s in %s", async (voce, _dove, id, attese) => {
    const viste: Record<string, Atteso> = {};
    const volute: Record<string, Atteso> = {};
    for (const [n, colonna] of COLONNE_DELLE_SOCIETA.entries()) {
      viste[colonna] = comeVede(await permesso(prova.db, await chiDi(colonna), { voce, id }, OGGI));
      volute[colonna] = attese[n] ?? N;
    }
    expect(viste).toEqual(volute);
  });

  const vede = async (tipo: ChiDellaSocieta, voce: Voce, id: string, giorno: string) =>
    comeVede(await permesso(prova.db, await chiDi(tipo), { voce, id }, giorno));

  test("Giulia vede la casa fino all'ultimo giorno della rappresentanza, dal giorno dopo niente", async () => {
    expect(await vede("ex rappresentante", "ape", ID_GLICINI_8, "2026-12-10")).toBe("sì");
    expect(await vede("ex rappresentante", "contratto", ID_LOCAZIONE_GLICINI, "2026-12-10")).toBe("sì");
    expect(await vede("ex rappresentante", "dati-della-societa", ID_GLICINI, "2026-12-10")).toBe("sì");
    for (const [voce, id] of [["ape", ID_GLICINI_8], ["contratto", ID_LOCAZIONE_GLICINI], ["dati-della-societa", ID_GLICINI]] as const) {
      expect(await vede("ex rappresentante", voce, id, "2026-12-11"), voce).toBe("no");
    }
  });

  test("Andrea non vede niente il giorno prima della rappresentanza, dal primo giorno sì", async () => {
    expect(await vede("rappresentante di oggi", "ape", ID_GLICINI_8, "2026-12-10")).toBe("no");
    expect(await vede("rappresentante di oggi", "dati-della-societa", ID_GLICINI, "2026-12-10")).toBe("no");
    expect(await vede("rappresentante di oggi", "ape", ID_GLICINI_8, "2026-12-11")).toBe("sì");
  });

  test("valgono insieme le date della rappresentanza e quelle del rapporto della società", async () => {
    // Prima che la Glicini possedesse la casa (dal 1/2/2026) e prima dell'attivazione (1/3/2026) Giulia non vedeva niente.
    expect(await vede("ex rappresentante", "ape", ID_GLICINI_8, "2026-02-28")).toBe("no");
    // Franco rappresentava lo Studio Verdi già dal 2020, ma la locazione è cominciata il 1/1/2021: prima niente.
    expect(await vede("ex rappresentante della società ex inquilina", "contratto", ID_LOCAZIONE_GLICINI_FINITA, "2020-12-31")).toBe("no");
    expect(await vede("ex rappresentante della società ex inquilina", "contratto", ID_LOCAZIONE_GLICINI_FINITA, "2021-01-01")).toBe("sì");
    // Finché rappresentava lo Studio Verdi con la locazione in corso, vedeva il contratto; dal giorno dopo no.
    expect(await vede("ex rappresentante della società ex inquilina", "contratto", ID_LOCAZIONE_GLICINI_FINITA, "2025-05-31")).toBe("sì");
    expect(await vede("ex rappresentante della società ex inquilina", "contratto", ID_LOCAZIONE_GLICINI_FINITA, "2025-06-01")).toBe("no");
    // Elena: contratto e ricevute per 5 anni dalla fine della locazione dello Studio Verdi, compreso l'ultimo giorno.
    expect(await vede("rappresentante della società ex inquilina", "canone", ID_LOCAZIONE_GLICINI_FINITA, "2030-12-31")).toBe("sola lettura");
    expect(await vede("rappresentante della società ex inquilina", "canone", ID_LOCAZIONE_GLICINI_FINITA, "2031-01-01")).toBe("no");
    // Della casa l'ex inquilino non vede più niente, nemmeno per la società.
    expect(await vede("rappresentante della società ex inquilina", "ape", ID_GLICINI_8, OGGI)).toBe("no");
  });

  test("con una casa non ancora attiva il rappresentante non vede niente, come le persone", async () => {
    const casaNuova = "00000000-0000-4000-8000-0000000005d1";
    await prova.pool.query(
      `insert into casa (id, agenzia_id, via, civico, comune) values ($1, $2, 'Via dei Glicini', '12', 'Bologna');
       insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) values ($1, $3, $2, '2026-12-01', 'societa')`.replace(
        /\$(\d)/g,
        (_, n: string) => ["", casaNuova, ID_AGENZIA, ID_GLICINI].map((id) => `'${id}'`)[Number(n)] ?? "",
      ),
    );
    expect(await vede("rappresentante di oggi", "ape", casaNuova, OGGI)).toBe("no");
    expect(await vede("operatore" as ChiDellaSocieta, "ape", casaNuova, OGGI)).toBe("sì");
    expect(await vede("rappresentante di oggi", "dati-della-societa", ID_GLICINI, OGGI)).toBe("sì");
  });

  test("nelle pagine dei clienti: Andrea trova la casa «per Glicini Immobiliare S.r.l.», la sua e i dati della società", async () => {
    const viste = await caseDi(await chiDi("rappresentante di oggi"), OGGI);
    expect(viste.case.map((c) => [c.dove, c.ruolo, c.perLa])).toEqual([
      ["Via dei Glicini 10", "proprietario", null],
      ["Via dei Glicini 8", "proprietario", "Glicini Immobiliare S.r.l."],
    ]);
    // La locazione cominciata prima di lui, con la consegna: come la vedrebbe la società.
    expect(viste.case[1]).toMatchObject({
      affitto: { dal: "2026-04-01", inquilini: ["Davide Russo"], mese: { mese: "2026-12-01", canone: 80_000, oneri: 0 } },
      aChi: { nome: "Glicini Immobiliare S.r.l.", lui: true },
      consegna: { termine: 10, trattenuto: true },
    });
    expect([viste.nonAncora, viste.nonPiu, viste.diPrima]).toEqual([[], [], []]);
    expect(viste.societa).toEqual([
      {
        id: ID_GLICINI,
        ragioneSociale: "Glicini Immobiliare S.r.l.",
        partitaIva: "01234565008",
        sede: "Via Riva di Reno 40, Bologna",
        rappresentanti: [
          { nome: "Andrea Conti", dal: "2026-12-11", al: null, documento: "visura camerale", documentoDel: "2026-12-14" },
          { nome: "Giulia Neri", dal: "2026-03-01", al: "2026-12-10", documento: "visura camerale", documentoDel: "2026-03-01" },
        ],
      },
    ]);
  });

  test("nelle pagine dei clienti: Giulia trova solo il nome della società e il giorno; Davide non vede chi la rappresenta", async () => {
    const giulia = await caseDi(await chiDi("ex rappresentante"), OGGI);
    expect([giulia.case, giulia.societa, giulia.nonAncora, giulia.diPrima]).toEqual([[], [], [], []]);
    expect(giulia.nonPiu).toEqual([{ ragioneSociale: "Glicini Immobiliare S.r.l.", al: "2026-12-10" }]);
    const davide = await caseDi(await chiDi("inquilino della società"), OGGI);
    expect(davide.societa).toEqual([]);
    expect(davide.case).toMatchObject([{ ruolo: "inquilino", consegna: null, visto: false }]);
    expect(JSON.stringify(davide)).not.toMatch(/Andrea|Giulia|01234565008|Riva di Reno/);
    const elena = await caseDi(await chiDi("rappresentante della società ex inquilina"), OGGI);
    expect(elena.case).toEqual([]);
    expect(elena.diPrima).toEqual([
      { indirizzo: { via: "Via dei Glicini", civico: "8", interno: null, comune: "Bologna" }, al: "2025-12-31", finoAl: "2030-12-31", perLa: "Studio Verdi S.a.s.", aperti: [] },
    ]);
    expect(elena.societa.map((x) => x.ragioneSociale)).toEqual(["Studio Verdi S.a.s."]);
    // Franco la rappresentava quando abitava lì: della casa niente, nemmeno le ricevute.
    const franco = await caseDi(await chiDi("ex rappresentante della società ex inquilina"), OGGI);
    expect([franco.case, franco.diPrima, franco.societa]).toEqual([[], [], []]);
    expect(franco.nonPiu).toEqual([{ ragioneSociale: "Studio Verdi S.a.s.", al: "2025-05-31" }]);
  });
});
