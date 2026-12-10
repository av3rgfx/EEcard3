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
import { permesso, type Chi } from "../src/guardiano/guardiano.server";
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
    expect(new Set(Object.values(TABELLA).flatMap((r) => (r.riga ? [r.riga] : [])))).toEqual(new Set(righe));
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
