import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { ID_GLICINI, ID_GLICINI_8, ID_STUDIO_VERDI, caricaLeSocieta, idDella } from "../prova/societa-di-prova";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI, idDi, OGGI } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { aggiungiLaRegola, type ModuloDellaRegola } from "../src/lavoro/compenso.server";
import { foglioDellIncarico, incaricoDellaCasa } from "../src/lavoro/incarico.server";
import { datiInParole, regolaValeDal, senzaRegola } from "../src/lavoro/incarico";
import { consegnaDoveSiPaga } from "../src/lavoro/inquilino.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa, incaricoN, personaN } from "./incassi";

// La regola del compenso su una casa già attiva (pezzo 6, sessione 6a, scelta K; ARCHITECTURE.md, «Esiti della sessione
// 6a»): l'incarico firmato prima resta com'è, e la regola entra con una versione nuova, uguale in tutto il resto, già
// firmata da tutti i proprietari sul foglio stampato. Solo dati inventati.
const SARA = idDi("operatore");
const MARTA = idDi("proprietario");
const PAOLO = idDi("coproprietario");
let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;

const REGOLA = { come: "percentuale-canone-e-spese", valore: "5", iva: "compresa" };
const modulo = (firme: ModuloDellaRegola["firme"], cambia: Partial<ModuloDellaRegola> = {}): ModuloDellaRegola => ({ ...REGOLA, versione: "1", firme, ...cambia });
const stato = async (casaId: string) => {
  const letto = await incaricoDellaCasa(prova.db, sara, casaId, OGGI);
  if (!letto) throw new Error(`nessuna casa ${casaId}`);
  return letto;
};
const conta = async (cosa: string) => Number((await prova.pool.query<{ n: string }>(`select count(*) as n from ${cosa}`)).rows[0]?.n);
const rifiutata = async (istruzioni: string) => {
  try {
    await prova.pool.query(istruzioni);
  } catch (e) {
    await prova.pool.query("rollback");
    return (e as { constraint?: string }).constraint ?? String(e);
  }
  return "accettata";
};

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await caricaLeSocieta(prova.db);
  sara = { accountId: "00000000-0000-4000-8000-0000000000aa", accountDiLavoroId: SARA, agenziaId: ID_AGENZIA, nome: "Sara", cognome: "Bianchi" };
  // Case di Marta attive dal 1° marzo 2026, firmate prima della regola: 1 da provare, 2 con la regola, 3 con il doppio invio.
  for (const [n, casa] of [[1, { senzaRegola: true }], [2, {}], [3, { senzaRegola: true }], [4, { senzaRegola: true }]] as const) {
    await creaCasa(prova.pool, n, { attivaDal: "2026-03-01", dal: "2026-03-01", ...casa });
  }
});
afterAll(() => prova.chiudi());

describe("una casa attiva firmata prima della regola", () => {
  test("vale com'è: non le manca niente, ma il compenso non si sa calcolare", async () => {
    const s = await stato(casaN(1));
    expect([s.mancano, s.bloccato, senzaRegola(s.dati), regolaValeDal(s)]).toEqual([[], true, true, null]);
    expect(datiInParole(s.dati, s.firmatari).find((r) => r.etichetta === "Compenso di ƎE")?.valore).toBe("trattenuto dal canone");
    expect(senzaRegola((await stato(casaN(2))).dati)).toBe(false);
  });

  test("il foglio aggiornato è la versione 2, con la regola e da firmare da tutti", async () => {
    const foglio = await foglioDellIncarico(prova.db, sara, ID_GLICINI_8, { regola: { come: "fisso", valore: "50", iva: "da-aggiungere" } }, OGGI);
    if (foglio.esito !== "foglio") throw new Error(foglio.esito);
    expect([foglio.versione, foglio.alPostoDi]).toEqual([2, 1]);
    expect(datiInParole(foglio.stato.dati, foglio.stato.firmatari, { sulFoglio: true })).toContainEqual({
      etichetta: "Compenso di ƎE",
      valore: "trattenuto dal canone: 50,00 € al mese, più IVA al 22%",
    });
    expect(foglio.righe).toEqual([{ nome: "Glicini Immobiliare S.r.l., P. IVA 01234565008, rappresentata da Andrea Conti", firmata: null }]);
    // Stampare non salva niente.
    expect(await conta("incarico where versione > 1")).toBe(0);
  });

  test("senza la regola intera il foglio aggiornato non si stampa; dove la regola c'è già, si stampa quella firmata", async () => {
    expect(await foglioDellIncarico(prova.db, sara, casaN(1), { regola: { come: "fisso", valore: "", iva: "" } }, OGGI)).toEqual({ esito: "dati-mancanti", mancano: ["regola"] });
    const gia = await foglioDellIncarico(prova.db, sara, casaN(2), { regola: { come: "fisso", valore: "1", iva: "compresa" } }, OGGI);
    expect(gia).toMatchObject({ esito: "foglio", versione: 1, alPostoDi: null, stato: { dati: { regola: { valore: 500 } } } });
  });
});

describe("«Aggiungi la regola»", () => {
  test("ogni firma ha il suo giorno: mai dopo oggi, mai prima dell'attivazione", async () => {
    const con = (giorno: string) => aggiungiLaRegola(prova.db, sara, casaN(1), modulo([{ id: MARTA, giorno }]), OGGI);
    expect(await con("")).toEqual({ esito: "errori", errori: { firme: { [MARTA]: "manca" } } });
    expect(await con("30/02/2026")).toEqual({ esito: "errori", errori: { firme: { [MARTA]: "non-valida" } } });
    expect(await con("2026-12-16")).toEqual({ esito: "errori", errori: { firme: { [MARTA]: "dopo-oggi" } } });
    expect(await con("2026-02-28")).toEqual({ esito: "errori", errori: { firme: { [MARTA]: "prima-dell-attivazione" } } });
    expect(await aggiungiLaRegola(prova.db, sara, casaN(1), modulo([{ id: MARTA, giorno: OGGI }], { valore: "", iva: "" }), OGGI)).toEqual({
      esito: "errori",
      errori: { valore: "manca", iva: "manca" },
    });
    // Senza sapere come si calcola, il campo del numero non c'è ancora: non si conta fra quelli da correggere.
    expect(await aggiungiLaRegola(prova.db, sara, casaN(1), modulo([{ id: MARTA, giorno: OGGI }], { come: "", valore: "", iva: "" }), OGGI)).toEqual({
      esito: "errori",
      errori: { come: "manca", iva: "manca" },
    });
    expect(await conta(`incarico where casa_id = '${casaN(1)}'`)).toBe(1);
  });

  test("entra come versione 2, uguale in tutto il resto, e la versione 1 resta", async () => {
    expect(await aggiungiLaRegola(prova.db, sara, casaN(1), modulo([{ id: MARTA, giorno: "2026-12-10" }]), OGGI)).toEqual({ esito: "aggiunta" });
    const s = await stato(casaN(1));
    expect([s.versione, s.dati.regola, regolaValeDal(s), senzaRegola(s.dati)]).toEqual([2, { come: "percentuale-canone-e-spese", valore: 500, iva: "compresa" }, "2026-12-10", false]);
    const { rows } = await prova.pool.query(
      `select versione, termine_giorni, parziali, compenso_trattenuto, dove_paga, indicata_persona_id from incarico where casa_id = $1 order by versione`,
      [casaN(1)],
    );
    expect(rows[1]).toEqual({ ...(rows[0] as object), versione: 2 });
    // Il foglio è tornato firmato da qualche giorno; la firma e il fatto sono nel quaderno come le altre.
    const firme = await prova.pool.query("select f.fonte, t.tipo from firma_dell_incarico f join fatto t on t.firma_id = f.id join incarico i on i.id = f.incarico_id where i.casa_id = $1 and i.versione = 2", [casaN(1)]);
    expect(firme.rows).toEqual([{ fonte: "foglio-riportato", tipo: "incarico-firmato" }]);
  });

  test("due invii insieme aggiungono una versione sola; chi arriva dopo lo sa", async () => {
    const esiti = await Promise.all([1, 2, 3].map(() => aggiungiLaRegola(prova.db, sara, casaN(3), modulo([{ id: MARTA, giorno: OGGI }]), OGGI)));
    expect(esiti.map((e) => e.esito).sort()).toEqual(["aggiunta", "gia-scritta", "gia-scritta"]);
    expect(await conta(`incarico where casa_id = '${casaN(3)}'`)).toBe(2);
  });

  test("con due proprietari firmano tutti e due; se uno manca non entra niente", async () => {
    await prova.pool.query("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(4), PAOLO, ID_AGENZIA]);
    expect(await aggiungiLaRegola(prova.db, sara, casaN(4), modulo([{ id: MARTA, giorno: "2026-12-10" }]), OGGI)).toEqual({ esito: "errori", errori: { firme: { [PAOLO]: "manca" } } });
    expect(await aggiungiLaRegola(prova.db, sara, casaN(4), modulo([{ id: MARTA, giorno: "2026-12-10" }, { id: PAOLO, giorno: "2026-12-12" }]), OGGI)).toEqual({ esito: "aggiunta" });
    // Vale dal giorno in cui hanno firmato tutti.
    expect(regolaValeDal(await stato(casaN(4)))).toBe("2026-12-12");
  });

  // Fine del pezzo 6 (sessione 6f): ogni firma tiene ferma la società per cui è. Con i proprietari salvati in due ordini diversi le
  // due transazioni si aspettavano a vicenda, e il database ne rifiutava una.
  test("due case delle stesse due società, salvate insieme: entrano tutte e due", async () => {
    for (const [n, societa] of [[15, [ID_GLICINI, ID_STUDIO_VERDI]], [16, [ID_STUDIO_VERDI, ID_GLICINI]]] as const) {
      await creaCasa(prova.pool, n, { attivaDal: "2026-03-01", dal: "2026-03-01", senzaRegola: true });
      for (const id of societa) await prova.pool.query("insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) values ($1, $2, $3, '2020-01-01', 'societa')", [casaN(n), id, ID_AGENZIA]);
    }
    const inOrdine = await Promise.all([15, 16].map(async (n) => (await stato(casaN(n))).firmatari.map((f) => (f.tipo === "societa" ? f.societaId : f.personaId))));
    const ferma = await prova.pool.connect();
    try {
      await ferma.query("begin");
      await ferma.query("select 1 from societa for no key update");
      const insieme = [15, 16].map((n, k) => aggiungiLaRegola(prova.db, sara, casaN(n), modulo((inOrdine[k] ?? []).map((id) => ({ id, giorno: OGGI }))), OGGI));
      await expect.poll(async () => conta("pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()")).toBe(2);
      await ferma.query("commit");
      expect((await Promise.all(insieme)).map((e) => e.esito)).toEqual(["aggiunta", "aggiunta"]);
    } finally {
      ferma.release();
    }
    expect(inOrdine).toEqual([[MARTA, ID_GLICINI, ID_STUDIO_VERDI], [MARTA, ID_STUDIO_VERDI, ID_GLICINI]]);
  });

  test("per una società firma chi la rappresentava quel giorno", async () => {
    const con = (giorno: string) => aggiungiLaRegola(prova.db, sara, ID_GLICINI_8, modulo([{ id: ID_GLICINI, giorno }]), OGGI);
    // Prima di Giulia Neri nessuno la rappresentava.
    expect(await con("2026-02-10")).toEqual({ esito: "errori", errori: { firme: { [ID_GLICINI]: "senza-rappresentante" } } });
    expect(await con("2026-12-14")).toEqual({ esito: "aggiunta" });
    const { rows } = await prova.pool.query("select f.firmata_da_persona_id as da from firma_dell_incarico f join incarico i on i.id = f.incarico_id where i.casa_id = $1 and i.versione = 2", [ID_GLICINI_8]);
    expect(rows).toEqual([{ da: idDella("rappresentante di oggi") }]);
  });

  test("solo dove serve, solo dalla sua agenzia, solo sulla versione che si aveva davanti", async () => {
    const firme = [{ id: MARTA, giorno: OGGI }];
    expect(await aggiungiLaRegola(prova.db, sara, casaN(2), modulo(firme), OGGI)).toEqual({ esito: "gia-scritta" });
    expect(await aggiungiLaRegola(prova.db, sara, ID_TIGLI, modulo(firme), OGGI)).toEqual({ esito: "gia-scritta" });
    const altra = { ...sara, agenziaId: "00000000-0000-4000-8000-000000000002" };
    await creaCasa(prova.pool, 5, { attivaDal: "2026-03-01", dal: "2026-03-01", senzaRegola: true });
    expect(await aggiungiLaRegola(prova.db, altra, casaN(5), modulo(firme), OGGI)).toEqual({ esito: "non-trovata" });
    expect(await aggiungiLaRegola(prova.db, sara, "boh", modulo(firme), OGGI)).toEqual({ esito: "non-trovata" });
    expect(await aggiungiLaRegola(prova.db, sara, casaN(5), modulo(firme, { versione: "7" }), OGGI)).toEqual({ esito: "cambiata" });
    // Una casa non ancora attiva passa da «Al banco».
    await prova.pool.query("begin; set local session_replication_role = replica; update casa set attiva_dal = null where id = '" + casaN(5) + "'; commit");
    expect(await aggiungiLaRegola(prova.db, sara, casaN(5), modulo(firme), OGGI)).toEqual({ esito: "non-serve" });
  });

  test("«Dove si paga» già consegnato resta consegnato: per chi abita non cambia niente", async () => {
    await creaCasa(prova.pool, 6, { attivaDal: "2026-03-01", dal: "2026-03-01", senzaRegola: true });
    const consegna = () => consegnaDoveSiPaga(prova.db, sara, personaN(6), casaN(6), OGGI);
    expect(await consegna()).toMatchObject({ esito: "consegnato" });
    expect(await aggiungiLaRegola(prova.db, sara, casaN(6), modulo([{ id: MARTA, giorno: OGGI }]), OGGI)).toEqual({ esito: "aggiunta" });
    expect(await consegna()).toMatchObject({ esito: "gia-consegnato" });
  });
});

describe("nemmeno a mano nel database", () => {
  const nuova = (n: number, valori: string) =>
    `insert into incarico (id, casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, compenso_come, compenso_valore, compenso_iva, dove_paga, indicata_persona_id, salvato_da_lavoro_id)
     values ('${incaricoN(100 + n)}', '${casaN(n)}', '${ID_AGENZIA}', 2, 10, false, true, ${valori}, 'agenzia', '${MARTA}', '${SARA}')`;
  const firma = (n: number, giorno: string) =>
    `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
     values ('${incaricoN(100 + n)}', '${ID_AGENZIA}', '${MARTA}', '${MARTA}', '${giorno}', 'banco', '${SARA}')`;

  test("una versione nuova non entra senza le firme, senza la regola o firmata prima dell'attivazione", async () => {
    await creaCasa(prova.pool, 7, { attivaDal: "2026-03-01", dal: "2026-03-01", senzaRegola: true });
    const intera = "'fisso', 5000, 'compresa'";
    expect(await rifiutata(nuova(7, intera))).toBe("versione_nuova_firmata_da_tutti");
    expect(await rifiutata(`begin; ${nuova(7, "null, null, null")}; ${firma(7, OGGI)}; commit`)).toBe("firma_valida");
    expect(await rifiutata(`begin; ${nuova(7, intera)}; ${firma(7, "2026-02-28")}; commit`)).toBe("firma_valida");
    expect(await rifiutata(`begin; ${nuova(7, intera)}; ${firma(7, "2026-03-01")}; commit`)).toBe("accettata");
  });
});
