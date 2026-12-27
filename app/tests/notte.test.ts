import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { ID_AGENZIA, caricaViaDeiTigli } from "../prova/via-dei-tigli";
import { applicaMigrazioni, creaDatabase } from "../src/db.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { misureDelPilota } from "../src/notte/misure.server";
import { COMPITI, giroDellaNotte, inSalute, laNotteHaGirato, type Compito } from "../src/notte/notte.server";
import { databaseVuoto } from "./aiuto";

// Il mese e la notte (pezzo 4, sessione 4a; docs/storie-di-prova.md, «Pezzo 4», storia 1, passo 5, e le prove sul lavoro
// notturno e sulle misure). Ogni prova parte senza le case delle altre: solo le persone di Via dei Tigli 14, il cui mese
// qui non conta (l'affitto è tolto dal lavoro notturno togliendole il giorno della scadenza).

const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_PAOLO = "00000000-0000-4000-8000-000000000302";
const ID_GLICINI = "00000000-0000-4000-8000-000000000911";
const PRATELLO = "00000000-0000-4000-8000-000000000901";
const SAVENA = "00000000-0000-4000-8000-000000000902";
const MIMOSE = "00000000-0000-4000-8000-000000000903";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;

const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const rifiutata = async (istruzione: string) => {
  try {
    await prova.pool.query(istruzione);
  } catch (e) {
    return (e as { constraint?: string; message: string }).constraint ?? (e as Error).message;
  }
  return "accettata";
};

type Affitto = { dal: string | null; al?: string | null; giorno: number | null; canone?: number | null; oneri?: number | null };
// Una casa attiva da quel giorno, con il suo affitto e i suoi proprietari.
async function casaAttiva(id: string, via: string, attivaDal: string | null, affitto: Affitto, proprietari: { persona?: string; societa?: string }[] = []) {
  const { dal, al = null, giorno, canone = 85000, oneri = 6000 } = affitto;
  await prova.pool.query("insert into casa (id, agenzia_id, via, civico, comune, attiva_dal) values ($1, $2, $3, '12', 'Bologna', $4)", [id, ID_AGENZIA, via, attivaDal]);
  await prova.pool.query(
    "insert into locazione (casa_id, agenzia_id, dal, al, giorno_di_scadenza, canone, oneri) values ($1, $2, $3, $4, $5, $6, $7)",
    [id, ID_AGENZIA, dal, al, giorno, canone, oneri],
  );
  for (const p of proprietari) {
    await prova.pool.query(
      "insert into proprieta (casa_id, persona_id, societa_id, agenzia_id, dal, regime_fiscale) values ($1, $2, $3, $4, '2026-01-01', $5)",
      [id, p.persona ?? null, p.societa ?? null, ID_AGENZIA, p.societa ? "societa" : null],
    );
  }
}
const mesiDi = async (casaId: string) =>
  (
    await righe<{ mese: string; scadenza: string }>(
      `select k.mese::text, k.scadenza::text from canone_del_mese k join locazione l on l.id = k.locazione_id where l.casa_id = $1 order by k.mese`,
      [casaId],
    )
  ).map((k) => `${k.mese.slice(0, 7)} entro ${k.scadenza}`);
const numeri = () => righe<{ mese: string; hanno_visto: number; proprietari: number }>("select mese::text, hanno_visto, proprietari from numero_del_mese order by mese");
const vede = (mese: string, giorno: string, casaId: string, chi: { persona?: string; societa?: string }) =>
  prova.pool.query("insert into stato_visto (mese, giorno, casa_id, agenzia_id, persona_id, societa_id) values ($1, $2, $3, $4, $5, $6)", [
    mese,
    giorno,
    casaId,
    ID_AGENZIA,
    chi.persona ?? null,
    chi.societa ?? null,
  ]);

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
});
beforeEach(async () => {
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(`
    truncate canone_del_mese, riga_del_canone, mese_corretto cascade;
    alter table locazione disable trigger canone_di_partenza_conservato;
    update locazione set giorno_di_scadenza = null;
    alter table locazione enable trigger canone_di_partenza_conservato;
    insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
      values ('${ID_GLICINI}', '${ID_AGENZIA}', 'Glicini Immobiliare S.r.l.', '01234565008', 'Via Riva di Reno', '40', 'Bologna')`);
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  await prova.chiudi();
});

describe("il lavoro notturno apre il canone del mese (storia 1, passo 5; scelte A e L)", () => {
  test("il 1° febbraio apre febbraio per Via del Pratello 12, con canone e oneri separati; ripartito, non ne apre un secondo", async () => {
    await casaAttiva(PRATELLO, "Via del Pratello", "2027-01-25", { dal: "2027-02-01", giorno: 5 });
    await giroDellaNotte(prova.db, "2027-01-31");
    expect(await mesiDi(PRATELLO)).toEqual([]);
    expect(await giroDellaNotte(prova.db, "2027-02-01")).toMatchObject({
      esito: "girato",
      compiti: [{ compito: "canoni-del-mese", esito: "fatto", quante: 1 }, { compito: "misure-del-pilota" }, { compito: "contabili-mai-usate" }, { compito: "foto-dei-fogli" }],
    });
    expect(await mesiDi(PRATELLO)).toEqual(["2027-02 entro 2027-02-05"]);
    expect(await righe("select voce, importo from riga_del_canone order by voce")).toEqual([
      { voce: "canone", importo: 85000 },
      { voce: "oneri", importo: 6000 },
    ]);
    expect(await giroDellaNotte(prova.db, "2027-02-01")).toMatchObject({ compiti: [{ compito: "canoni-del-mese", esito: "niente-da-fare", quante: 0 }, {}, {}, {}] });
    expect(await mesiDi(PRATELLO)).toEqual(["2027-02 entro 2027-02-05"]);
  });

  test("avviato due volte insieme, apre un mese solo: il secondo giro trova il primo in corso", async () => {
    await casaAttiva(PRATELLO, "Via del Pratello", "2027-01-25", { dal: "2027-02-01", giorno: 5 });
    let lascia = () => {};
    const fermo = new Promise<void>((fatto) => (lascia = fatto));
    const lento: Compito = { nome: "lento", fai: () => fermo.then(() => ({ quante: 1 })) };
    const primo = giroDellaNotte(prova.db, "2027-02-01", [canoniDelMese, lento]);
    await vi.waitFor(async () => {
      expect(await mesiDi(PRATELLO)).toHaveLength(1);
    });
    const secondo = await giroDellaNotte(prova.db, "2027-02-01");
    lascia();
    expect(secondo).toEqual({ esito: "gia-in-corso" });
    expect((await primo).esito).toBe("girato");
    expect(await mesiDi(PRATELLO)).toEqual(["2027-02 entro 2027-02-05"]);
    // Finito il primo, il blocco non resta: il giro dopo parte.
    expect((await giroDellaNotte(prova.db, "2027-02-02")).esito).toBe("girato");
  });

  test("anche senza il blocco, due aperture insieme danno un mese solo, con le sue righe una volta", async () => {
    await casaAttiva(PRATELLO, "Via del Pratello", "2027-01-25", { dal: "2027-02-01", giorno: 5 });
    const insieme = () => prova.db.transaction(async (tx) => {
      const fatta = await canoniDelMese.fai(tx, "2027-02-01");
      await new Promise((poi) => setTimeout(poi, 100));
      return fatta.quante;
    });
    expect((await Promise.all([insieme(), insieme()])).sort()).toEqual([0, 1]);
    expect(await mesiDi(PRATELLO)).toHaveLength(1);
    expect(await righe("select voce from riga_del_canone")).toHaveLength(2);
    expect(await rifiutata("insert into canone_del_mese (locazione_id, mese, scadenza) select locazione_id, mese, scadenza from canone_del_mese")).toBe(
      "canone_del_mese_uno_per_locazione_e_mese",
    );
  });

  test("una notte saltata si recupera la notte dopo, e anche più mesi", async () => {
    await casaAttiva(PRATELLO, "Via del Pratello", "2027-01-25", { dal: "2027-02-01", giorno: 5 });
    await giroDellaNotte(prova.db, "2027-02-01");
    // Il 1° marzo non gira.
    await giroDellaNotte(prova.db, "2027-03-02");
    expect(await mesiDi(PRATELLO)).toEqual(["2027-02 entro 2027-02-05", "2027-03 entro 2027-03-05"]);
    // Fermo per due mesi: tornano aprile e maggio, uno per mese.
    await giroDellaNotte(prova.db, "2027-05-20");
    expect((await mesiDi(PRATELLO)).slice(2)).toEqual(["2027-04 entro 2027-04-05", "2027-05 entro 2027-05-05"]);
  });

  test("una casa attivata il 12 novembre con l'affitto in corso comincia dal primo mese che scade dopo", async () => {
    await casaAttiva(PRATELLO, "Via del Pratello", "2026-11-12", { dal: "2025-03-01", giorno: 5 });
    await casaAttiva(SAVENA, "Via Savena", "2026-11-12", { dal: "2025-03-01", giorno: 20 });
    // Il giorno stesso della scadenza chi paga può aver già pagato: quel mese è «da prima di Connetto».
    await casaAttiva(MIMOSE, "Via delle Mimose", "2026-11-12", { dal: "2025-03-01", giorno: 12 });
    await giroDellaNotte(prova.db, "2026-11-13");
    expect(await mesiDi(PRATELLO)).toEqual([]);
    expect(await mesiDi(SAVENA)).toEqual(["2026-11 entro 2026-11-20"]);
    await giroDellaNotte(prova.db, "2026-12-01");
    expect(await mesiDi(PRATELLO)).toEqual(["2026-12 entro 2026-12-05"]);
    expect(await mesiDi(MIMOSE)).toEqual(["2026-12 entro 2026-12-12"]);
  });

  test("i mesi seguono l'inizio e la fine dell'affitto; il giorno 31 è l'ultimo del mese", async () => {
    await casaAttiva(PRATELLO, "Via del Pratello", "2027-01-10", { dal: "2027-02-10", al: "2027-05-15", giorno: 31 });
    // Il primo giorno dell'affitto è già il giorno entro cui si paga: quel mese c'è.
    await casaAttiva(SAVENA, "Via Savena", "2027-01-10", { dal: "2027-02-01", giorno: 1 });
    // L'affitto comincia dopo il giorno entro cui si paga: si parte dal mese dopo.
    await casaAttiva(MIMOSE, "Via delle Mimose", "2027-01-10", { dal: "2027-02-10", giorno: 5 });
    await giroDellaNotte(prova.db, "2027-07-01");
    expect(await mesiDi(PRATELLO)).toEqual(["2027-02 entro 2027-02-28", "2027-03 entro 2027-03-31", "2027-04 entro 2027-04-30"]);
    expect((await mesiDi(SAVENA))[0]).toBe("2027-02 entro 2027-02-01");
    expect((await mesiDi(MIMOSE))[0]).toBe("2027-03 entro 2027-03-05");
  });

  test("senza oneri c'è la riga del canone sola; senza un dato che serve il mese non si apre, e l'esito lo conta", async () => {
    await casaAttiva(PRATELLO, "Via del Pratello", "2027-01-25", { dal: "2027-02-01", giorno: 5, oneri: 0 });
    await casaAttiva(SAVENA, "Via Savena", "2027-01-25", { dal: "2027-02-01", giorno: 5, canone: null });
    await casaAttiva(MIMOSE, "Via delle Mimose", null, { dal: "2027-02-01", giorno: 5 });
    const giro = await giroDellaNotte(prova.db, "2027-02-01");
    expect(await righe("select voce, importo from riga_del_canone")).toEqual([{ voce: "canone", importo: 85000 }]);
    expect(await mesiDi(SAVENA)).toEqual([]);
    // Non ancora attiva: la casa non ha canoni, e non è un dato che manca.
    expect(await mesiDi(MIMOSE)).toEqual([]);
    // Via Savena senza il canone e Via dei Tigli 14, qui senza il giorno.
    expect(giro).toMatchObject({ compiti: [{ compito: "canoni-del-mese", esito: "fatto", quante: 1, lasciate: 2 }, {}, {}, {}] });
    // Arrivato il dato, il mese saltato si recupera.
    await prova.pool.query("update locazione set canone = 70000 where casa_id = $1", [SAVENA]);
    await giroDellaNotte(prova.db, "2027-03-01");
    expect(await mesiDi(SAVENA)).toEqual(["2027-02 entro 2027-02-05", "2027-03 entro 2027-03-05"]);
  });

  // Scelta A dell'utente, 21/12/2026: una casa che si attiva ha sempre il suo mese. La regola è una sola nel database, e
  // l'attivazione e il lavoro notturno la leggono dallo stesso posto.
  test("il mese si apre con tutti e quattro i dati, gli stessi che servono per attivare la casa, e mai con uno di meno", async () => {
    for (let caso = 0; caso < 16; caso += 1) {
      const c_e = (bit: number) => (caso & bit) === 0;
      const affitto: Affitto = { dal: c_e(1) ? "2027-02-01" : null, canone: c_e(2) ? 85000 : null, oneri: c_e(4) ? 0 : null, giorno: c_e(8) ? 5 : null };
      const casa = `00000000-0000-4000-8000-0000000005${String(caso).padStart(2, "0")}`;
      await casaAttiva(casa, `Via dei Casi ${String(caso)}`, "2027-01-25", affitto);
      const attesi = [...(c_e(1) ? [] : ["decorrenza"]), ...(c_e(2) ? [] : ["canone"]), ...(c_e(4) ? [] : ["oneri"]), ...(c_e(8) ? [] : ["giornoDiScadenza"])];
      expect(await righe("select mancano_per_il_mese_della_casa($1, '2027-02-01') as mancano", [casa])).toEqual([{ mancano: attesi }]);
    }
    // Con Via dei Tigli 14, qui senza il giorno: un mese aperto, sedici affitti lasciati.
    expect(await giroDellaNotte(prova.db, "2027-02-01")).toMatchObject({ compiti: [{ compito: "canoni-del-mese", quante: 1, lasciate: 16 }, {}, {}, {}] });
    expect(await mesiDi("00000000-0000-4000-8000-000000000500")).toEqual(["2027-02 entro 2027-02-05"]);
    // Senza una locazione in corso mancano tutti: nessuna, o una già finita.
    await prova.pool.query("update locazione set al = '2027-01-31', dal = '2026-01-01' where casa_id = '00000000-0000-4000-8000-000000000501'");
    for (const casa of [MIMOSE, "00000000-0000-4000-8000-000000000501"]) {
      expect(await righe("select mancano_per_il_mese_della_casa($1, '2027-02-01') as mancano", [casa])).toEqual([
        { mancano: ["decorrenza", "canone", "oneri", "giornoDiScadenza"] },
      ]);
    }
  });

  test("il canone del mese e le sue righe non cambiano e non si cancellano", async () => {
    await casaAttiva(PRATELLO, "Via del Pratello", "2027-01-25", { dal: "2027-02-01", giorno: 5 });
    await giroDellaNotte(prova.db, "2027-02-01");
    expect(await rifiutata("update canone_del_mese set scadenza = '2027-02-20'")).toBe("canone_del_mese_conservata");
    expect(await rifiutata("update riga_del_canone set importo = 1")).toBe("riga_del_canone_conservata");
    expect(await rifiutata("delete from riga_del_canone")).toBe("riga_del_canone_conservata");
  });
});

describe("i compiti del giro (scelta L; vincolo 5 del percorso 3)", () => {
  test("un compito che fallisce non lascia niente a metà e non ferma gli altri", async () => {
    await casaAttiva(PRATELLO, "Via del Pratello", "2027-01-25", { dal: "2027-02-01", giorno: 5 });
    const registro = vi.spyOn(console, "error").mockImplementation(() => {});
    const rotto: Compito = {
      nome: "rotto",
      fai: async (tx) => {
        await tx.execute("insert into numero_del_mese (mese, hanno_visto, proprietari) values ('2026-01-01', 0, 0)");
        throw new Error("Marta Rinaldi, marta.rinaldi@esempio.it");
      },
    };
    expect(await giroDellaNotte(prova.db, "2027-02-01", [rotto, canoniDelMese])).toEqual({
      esito: "girato",
      compiti: [
        { compito: "rotto", esito: "errore", quante: 0, lasciate: 0 },
        { compito: "canoni-del-mese", esito: "fatto", quante: 1, lasciate: 1 },
      ],
    });
    expect(await mesiDi(PRATELLO)).toHaveLength(1);
    expect(await numeri()).toEqual([]);
    expect(await righe("select e.compito, e.esito, e.quante, e.lasciate from esito_del_compito e join giro_della_notte g on g.id = e.giro_id where g.finito_il is not null order by e.il")).toEqual([
      { compito: "rotto", esito: "errore", quante: 0, lasciate: 0 },
      { compito: "canoni-del-mese", esito: "fatto", quante: 1, lasciate: 1 },
    ]);
    // Nel registro il compito e dove è successo, mai il testo dell'errore.
    const scritto = registro.mock.calls.flat().join("\n");
    expect(scritto).toContain("rotto");
    expect(scritto).not.toContain("Marta");
  });

  test("l'elenco ha i canoni e le misure, ciascuno con un nome suo", () => {
    expect(COMPITI.map((c) => c.nome)).toEqual(["canoni-del-mese", "misure-del-pilota", "contabili-mai-usate", "foto-dei-fogli"]);
  });
});

describe("le misure del pilota dal giorno 10 (scelta K; PRODUCT.md §13)", () => {
  // Febbraio: Via del Pratello 12 di Marta e Paolo, Via Savena 12 della Glicini. Marta e la Glicini vedono, Paolo no.
  const febbraio = async () => {
    await casaAttiva(PRATELLO, "Via del Pratello", "2027-01-25", { dal: "2027-02-01", giorno: 5 }, [{ persona: ID_MARTA }, { persona: ID_PAOLO }]);
    await casaAttiva(SAVENA, "Via Savena", "2027-01-25", { dal: "2027-02-01", giorno: 5 }, [{ societa: ID_GLICINI }, { persona: ID_MARTA }]);
    await giroDellaNotte(prova.db, "2027-02-01");
    await vede("2027-02-01", "2027-02-03", PRATELLO, { persona: ID_MARTA });
    await vede("2027-02-01", "2027-02-04", SAVENA, { persona: ID_MARTA });
    await vede("2027-02-01", "2027-02-28", SAVENA, { societa: ID_GLICINI });
    await giroDellaNotte(prova.db, "2027-03-01");
    await vede("2027-03-01", "2027-03-02", PRATELLO, { persona: ID_PAOLO });
  };
  const righeRimaste = () => righe<{ mese: string }>("select mese::text from stato_visto order by mese");

  test("il 10 marzo resta il numero di febbraio, 2 su 3, e le sue righe non ci sono più; marzo resta", async () => {
    await febbraio();
    await giroDellaNotte(prova.db, "2027-03-09");
    expect(await numeri()).toEqual([]);
    expect(await righeRimaste()).toHaveLength(4);
    expect(await giroDellaNotte(prova.db, "2027-03-10")).toMatchObject({ compiti: [{}, { compito: "misure-del-pilota", esito: "fatto", quante: 1 }, {}, {}] });
    // Marta conta una volta, anche con due case.
    expect(await numeri()).toEqual([{ mese: "2027-02-01", hanno_visto: 2, proprietari: 3 }]);
    expect(await righeRimaste()).toEqual([{ mese: "2027-03-01" }]);
  });

  test("se il 10 il lavoro non gira, l'11 recupera; un secondo giro non conta di nuovo", async () => {
    await febbraio();
    await giroDellaNotte(prova.db, "2027-03-11");
    expect(await numeri()).toEqual([{ mese: "2027-02-01", hanno_visto: 2, proprietari: 3 }]);
    expect(await giroDellaNotte(prova.db, "2027-03-11")).toMatchObject({ compiti: [{}, { esito: "niente-da-fare", quante: 0 }, {}, {}] });
    await giroDellaNotte(prova.db, "2027-03-12");
    expect(await numeri()).toEqual([{ mese: "2027-02-01", hanno_visto: 2, proprietari: 3 }]);
    // Mai due numeri per lo stesso mese, nemmeno scritti a mano, e il numero non cambia.
    expect(await rifiutata("insert into numero_del_mese (mese, hanno_visto, proprietari) values ('2027-02-01', 0, 3)")).toBe("numero_del_mese_pkey");
    expect(await rifiutata("update numero_del_mese set hanno_visto = 0")).toBe("numero_del_mese_conservata");
  });

  test("il numero e la cancellazione vanno insieme: se le righe non si cancellano, il numero non resta", async () => {
    await febbraio();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await prova.pool.query("create trigger ferma before delete on stato_visto for each row execute function riga_conservata()");
    try {
      expect(await giroDellaNotte(prova.db, "2027-03-10")).toMatchObject({ compiti: [{ esito: "niente-da-fare" }, { compito: "misure-del-pilota", esito: "errore" }, { esito: "niente-da-fare" }, { esito: "niente-da-fare" }] });
      expect(await numeri()).toEqual([]);
      expect(await righeRimaste()).toHaveLength(4);
    } finally {
      await prova.pool.query("drop trigger ferma on stato_visto");
    }
    await giroDellaNotte(prova.db, "2027-03-11");
    expect(await numeri()).toHaveLength(1);
    expect(await righeRimaste()).toHaveLength(1);
  });

  test("un mese in cui nessuno ha guardato conta zero; una riga arrivata dopo il conteggio se ne va la notte dopo", async () => {
    await casaAttiva(PRATELLO, "Via del Pratello", "2027-01-25", { dal: "2027-02-01", giorno: 5 }, [{ persona: ID_MARTA }]);
    await giroDellaNotte(prova.db, "2027-02-01");
    await giroDellaNotte(prova.db, "2027-03-10");
    expect(await numeri()).toEqual([{ mese: "2027-02-01", hanno_visto: 0, proprietari: 1 }]);
    await vede("2027-02-01", "2027-02-28", PRATELLO, { persona: ID_MARTA });
    await giroDellaNotte(prova.db, "2027-03-11");
    expect(await righeRimaste()).toEqual([]);
    expect(await numeri()).toEqual([{ mese: "2027-02-01", hanno_visto: 0, proprietari: 1 }]);
  });

  test("due conteggi insieme, anche senza il blocco, scrivono un numero solo", async () => {
    await febbraio();
    const insieme = () => prova.db.transaction(async (tx) => {
      const fatta = await misureDelPilota.fai(tx, "2027-03-10");
      await new Promise((poi) => setTimeout(poi, 100));
      return fatta.quante;
    });
    expect((await Promise.all([insieme(), insieme()])).sort()).toEqual([0, 1]);
    expect(await numeri()).toEqual([{ mese: "2027-02-01", hanno_visto: 2, proprietari: 3 }]);
  });

  test("una riga per casa, mese e proprietario, con il giorno dentro il suo mese", async () => {
    await vedeMarta("2027-02-01", "2027-02-03");
    await expect(vedeMarta("2027-02-01", "2027-02-04")).rejects.toMatchObject({ constraint: "stato_visto_una_volta_dalla_persona" });
    await expect(vedeMarta("2027-02-01", "2027-03-01")).rejects.toMatchObject({ constraint: "stato_visto_giorno_del_mese" });
  });
  const vedeMarta = async (mese: string, giorno: string) => {
    const [casa] = await righe<{ id: string }>("select id from casa limit 1");
    return vede(mese, giorno, casa?.id ?? "", { persona: ID_MARTA });
  };
});

describe("la pagina «salute» sa se la notte ha girato", () => {
  const finitoOreFa = (ore: number) => prova.pool.query("update giro_della_notte set finito_il = now() - make_interval(mins => $1)", [Math.round(ore * 60)]);

  test("no prima del primo giro; sì dopo un giro; no dopo 36 ore senza lavoro notturno", async () => {
    expect(await laNotteHaGirato(prova.db)).toBe(false);
    await giroDellaNotte(prova.db, "2027-02-01");
    expect(await laNotteHaGirato(prova.db)).toBe(true);
    await finitoOreFa(35.9);
    expect(await laNotteHaGirato(prova.db)).toBe(true);
    await finitoOreFa(36.1);
    expect(await laNotteHaGirato(prova.db)).toBe(false);
  });

  test("con il database che non risponde dice no, e nel registro resta solo il codice", async () => {
    const registro = vi.spyOn(console, "error").mockImplementation(() => {});
    const spento = creaDatabase("postgres://eecard:segreta@127.0.0.1:1/eecard_spento");
    expect(await inSalute(spento.db, new Request("http://127.0.0.1/salute"))).toBe(false);
    await spento.chiudi();
    const scritto = registro.mock.calls.flat().join("\n");
    expect(scritto).toContain("ECONNREFUSED");
    expect(scritto).not.toContain("segreta");
  });

  test("un giro fermato a metà non conta", async () => {
    await prova.pool.query("insert into giro_della_notte (giorno) values ('2027-02-01')");
    expect(await laNotteHaGirato(prova.db)).toBe(false);
  });
});
