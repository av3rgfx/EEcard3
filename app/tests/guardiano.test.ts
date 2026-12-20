import { readFileSync } from "node:fs";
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
import { applicaMigrazioni } from "../src/db.server";
import { casaDaVicino, cosaVedeIlCliente, permesso, type Chi } from "../src/guardiano/guardiano.server";
import { TABELLA, VOCI, type Voce } from "../src/guardiano/tabella";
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

async function chiDi(tipo: Tipo | "operatrice di un'altra agenzia"): Promise<Chi> {
  const id = tipo === "operatrice di un'altra agenzia" ? ID_PAOLA : persona(tipo).id;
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
  return { tipo: "cliente", accountId: riga.id, personaId: id, nome: persona(tipo).nome, cognome: persona(tipo).cognome };
}

const comeVede = (dato: Awaited<ReturnType<typeof permesso>>): Atteso =>
  dato === null ? "no" : dato.solaLettura ? "sola lettura" : "sì";

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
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
    if (contenitore === "persona") return [];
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
    await prova.pool.query("update casa set attiva_dal = '2027-02-15' where id = $1", [ID_PRATELLO]);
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
    const marta = await chiDi("proprietario");
    if (marta.tipo !== "cliente") throw new Error("Marta è una cliente");
    expect((await cosaVedeIlCliente(prova.db, marta, MESE_DOPO)).case.map((c) => c.indirizzo)).toEqual(["Via dei Tigli 14, interno 3, Bologna"]);
    expect(await casaDaVicino(prova.db, marta, ID_PRATELLO, MESE_DOPO)).toBeNull();
    const luca = await chiDi("inquilino");
    if (luca.tipo !== "cliente") throw new Error("Luca è un cliente");
    expect((await cosaVedeIlCliente(prova.db, luca, MESE_DOPO)).case.map((c) => c.indirizzo)).toEqual(["Via dei Tigli 14, interno 3, Bologna"]);
  });
});
