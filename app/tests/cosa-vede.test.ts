import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { caricaViaDeiTigli, ID_LOCAZIONE_IN_CORSO, ID_SAN_VITALE, ID_TIGLI, PERSONE } from "../prova/via-dei-tigli";
import { caricaLeSocieta, ID_GLICINI, ID_GLICINI_8, ID_LOCAZIONE_GLICINI, PERSONE_DELLE_SOCIETA } from "../prova/societa-di-prova";
import { schedaDiAccesso, type Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { cosaVedeLaPersona, frasiDiCosaVede } from "../src/guardiano/cosa-vede";
import { permesso, type ChiCliente } from "../src/guardiano/guardiano.server";
import { TABELLA, VOCI } from "../src/guardiano/tabella";
import { databaseVuoto } from "./aiuto";

// «Cosa vede Luca in Connetto» nella pagina della persona dell'operatore (DESIGN.md, «Al banco», 19/12/2026): presa
// dalla stessa tabella che decide i permessi. Qui la carta di ogni persona di Via dei Tigli 14 deve dire, voce per voce,
// esattamente quello che il guardiano risponde a quella persona sul database.

const OGGI = "2026-12-15";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
// Una locazione che comincerà in Via San Vitale 31, senza inquilini: per chiedere al guardiano il contratto di quella casa.
const ID_LOCAZIONE_SAN_VITALE = "00000000-0000-4000-8000-000000000299";
// Per il proprietario, le voci della locazione si chiedono su una locazione della sua casa.
const LOCAZIONE_DELLA_CASA: Record<string, string> = { [ID_TIGLI]: ID_LOCAZIONE_IN_CORSO, [ID_SAN_VITALE]: ID_LOCAZIONE_SAN_VITALE };
let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await caricaLeSocieta(prova.db);
  await prova.pool.query("insert into locazione (id, casa_id, agenzia_id, dal) select $1, id, agenzia_id, '2027-03-01' from casa where id = $2", [
    ID_LOCAZIONE_SAN_VITALE,
    ID_SAN_VITALE,
  ]);
  const { rows } = await prova.pool.query<{ accountId: string; agenziaId: string }>(
    `select a.id as "accountId", l.agenzia_id as "agenziaId" from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [ID_SARA],
  );
  sara = { accountId: rows[0]?.accountId ?? "", agenziaId: rows[0]?.agenziaId ?? "", accountDiLavoroId: ID_SARA, nome: "Sara", cognome: "Bianchi" };
});

afterAll(async () => {
  await prova.chiudi();
});

const clienti = PERSONE.filter((p) => p.tipo !== "operatore");

describe("«Cosa vede» uguale alla tabella del guardiano", () => {
  test.each(clienti.map((p) => [p.tipo, p] as const))("%s", async (_tipo, p) => {
    const scheda = await schedaDiAccesso(prova.db, sara, p.id, { oggi: OGGI });
    if (!scheda) throw new Error(`nessuna scheda per ${p.nome}`);
    const carta = cosaVedeLaPersona(scheda.rapporti, OGGI);
    const chi: ChiCliente = { tipo: "cliente", accountId: "", personaId: p.id, nome: p.nome, cognome: p.cognome };

    // Ogni riga della carta, voce per voce, con la risposta del guardiano sul contenitore di quella riga.
    for (const riga of carta.case) {
      for (const voce of VOCI.filter((v) => TABELLA[v].contenitore !== "persona" && TABELLA[v].contenitore !== "societa")) {
        const contenitore = TABELLA[voce].contenitore === "locazione" ? (riga.locazioneId ?? LOCAZIONE_DELLA_CASA[riga.casaId] ?? "") : riga.casaId;
        const guardiano = await permesso(prova.db, chi, { voce, id: contenitore }, OGGI);
        expect(riga.vede.some((v) => v.voce === voce), `${p.nome}, ${riga.indirizzo}, ${voce}`).toBe(guardiano !== null);
        expect(riga.nonVede.some((v) => v.voce === voce), `${p.nome}, ${riga.indirizzo}, ${voce}`).toBe(guardiano === null);
        const vista = riga.vede.find((v) => v.voce === voce);
        if (vista && guardiano) expect([vista.solaLettura, vista.finoAl]).toEqual([guardiano.solaLettura, guardiano.finoAl]);
      }
    }
    for (const voce of VOCI.filter((v) => TABELLA[v].contenitore === "persona")) {
      const guardiano = await permesso(prova.db, chi, { voce, id: p.id }, OGGI);
      expect(carta.suoi.some((v) => v.voce === voce), `${p.nome}, ${voce}`).toBe(guardiano !== null);
    }
    // Ogni persona di Via dei Tigli 14 ha una casa, e una sola riga per il suo rapporto con quella casa.
    expect(carta.case).toHaveLength(1);
  });

  test("Marco, ex inquilino: vede solo il suo contratto e le sue ricevute, in sola lettura, fino al 31/12/2028", async () => {
    const marco = PERSONE.find((p) => p.tipo === "ex inquilino");
    const scheda = await schedaDiAccesso(prova.db, sara, marco?.id ?? "", { oggi: OGGI });
    const frasi = frasiDiCosaVede(cosaVedeLaPersona(scheda?.rapporti ?? [], OGGI), "Marco");
    expect(frasi.case).toEqual([
      expect.objectContaining({
        titolo: "Via dei Tigli 14, int. 3, Bologna · in affitto fino al 31/12/2023",
        vede: "Vede, senza poter cambiare niente, fino al 31/12/2028: il suo contratto e le sue ricevute.",
      }),
    ]);
  });

  test("Luca, inquilino: vede la casa per il suo rapporto e non vede i documenti del proprietario", async () => {
    const luca = PERSONE.find((p) => p.tipo === "inquilino");
    const scheda = await schedaDiAccesso(prova.db, sara, luca?.id ?? "", { oggi: OGGI });
    const [casa] = frasiDiCosaVede(cosaVedeLaPersona(scheda?.rapporti ?? [], OGGI), "Luca").case;
    expect(casa?.titolo).toBe("Via dei Tigli 14, int. 3, Bologna · in affitto");
    expect(casa?.vede).toMatch(/^Vede: .*il suo contratto.*i suoi canoni/);
    expect(casa?.nonVede).toBe("Non vede: la planimetria e la visura catastale, l'incarico di gestione, le consegne e i riepiloghi.");
  });
});

// PRODUCT.md §10.7, «Casa non ancora attiva» (19/12/2026) e DESIGN.md, «Al banco»: per una casa non ancora attiva la carta
// dice «la vedrà dall'attivazione», senza «Vede» né «Non vede», anche per chi ha già un'altra casa (Marta).
describe("una casa non ancora attiva in «Cosa vede»", () => {
  test("Marta: Via dei Tigli 14 come prima, Via del Pratello 12 «la vedrà dall'attivazione»", async () => {
    const marta = PERSONE.find((p) => p.tipo === "proprietario");
    if (!marta) throw new Error("manca Marta");
    await prova.pool.query(
      `insert into casa (id, agenzia_id, via, civico, interno, comune)
         select '00000000-0000-4000-8000-0000000001a1', agenzia_id, 'Via del Pratello', '12', '2', 'Bologna' from persona where id = $1;
       insert into proprieta (casa_id, persona_id, agenzia_id, dal)
         select '00000000-0000-4000-8000-0000000001a1', id, agenzia_id, '2026-12-15' from persona where id = $1`.replaceAll("$1", `'${marta.id}'`),
    );
    const scheda = await schedaDiAccesso(prova.db, sara, marta.id, { oggi: OGGI });
    if (!scheda) throw new Error("nessuna scheda per Marta");
    const carta = cosaVedeLaPersona(scheda.rapporti, OGGI);
    // Nessuna voce, non solo la frase: è la stessa tabella che decide cosa può aprire.
    expect(carta.case.filter((r) => r.casaId === "00000000-0000-4000-8000-0000000001a1").map((r) => r.vede)).toEqual([[]]);
    const frasi = frasiDiCosaVede(carta, "Marta");
    const pratello = frasi.case.find((c) => c.titolo.startsWith("Via del Pratello 12, int. 2, Bologna"));
    expect(pratello).toMatchObject({ vede: "La vedrà dall'attivazione.", nonVede: null });
    const tigli = frasi.case.find((c) => c.titolo.startsWith("Via dei Tigli 14"));
    expect(tigli?.vede).toMatch(/^Vede: /);
  });
});

// Il rappresentante di una società (sessione 2-bis c; DESIGN.md, «La casa di una società», scelta F del ticket): la carta
// dice le case della società «per Glicini Immobiliare S.r.l.» e i dati della società, con le stesse risposte del guardiano;
// chi non la rappresenta più «non vede più niente di questa casa».
describe("«Cosa vede» del rappresentante di una società", () => {
  // Le locazioni della casa della società, per chiedere al guardiano le voci della locazione dalla riga della proprietà.
  const LOCAZIONE_DELLE_SOCIETA: Record<string, string> = { [ID_GLICINI_8]: ID_LOCAZIONE_GLICINI };

  test.each(PERSONE_DELLE_SOCIETA.map((p) => [p.tipo, p] as const))("%s: uguale al guardiano", async (_tipo, p) => {
    const scheda = await schedaDiAccesso(prova.db, sara, p.id, { oggi: OGGI });
    if (!scheda) throw new Error(`nessuna scheda per ${p.nome}`);
    const carta = cosaVedeLaPersona(scheda.rapporti, OGGI, scheda.perLeSocieta);
    const chi: ChiCliente = { tipo: "cliente", accountId: "", personaId: p.id, nome: p.nome, cognome: p.cognome };
    for (const riga of carta.case) {
      for (const voce of VOCI.filter((v) => TABELLA[v].contenitore === "casa" || TABELLA[v].contenitore === "incarico" || TABELLA[v].contenitore === "locazione")) {
        const contenitore =
          TABELLA[voce].contenitore === "locazione" ? (riga.locazioneId ?? LOCAZIONE_DELLE_SOCIETA[riga.casaId] ?? "") : riga.casaId;
        // Via dei Glicini 10 non ha locazioni: nessuna voce della locazione da chiedere.
        if (contenitore === "") continue;
        const guardiano = await permesso(prova.db, chi, { voce, id: contenitore }, OGGI);
        expect(riga.vede.some((v) => v.voce === voce), `${p.nome}, ${riga.indirizzo}, ${voce}`).toBe(guardiano !== null);
        const vista = riga.vede.find((v) => v.voce === voce);
        if (vista && guardiano) expect([vista.solaLettura, vista.finoAl]).toEqual([guardiano.solaLettura, guardiano.finoAl]);
      }
    }
    for (const societa of carta.societa) {
      const guardiano = await permesso(prova.db, chi, { voce: "dati-della-societa", id: societa.societaId }, OGGI);
      expect(societa.vede, `${p.nome}, ${societa.ragioneSociale}`).toBe(guardiano !== null);
    }
  });

  test("Andrea, rappresentante di oggi: Via dei Glicini 8 per la Glicini e i dati della società", async () => {
    const andrea = PERSONE_DELLE_SOCIETA.find((p) => p.tipo === "rappresentante di oggi");
    const scheda = await schedaDiAccesso(prova.db, sara, andrea?.id ?? "", { oggi: OGGI });
    expect(scheda?.riga).toBe("possiede Via dei Glicini 10, Bologna · rappresenta Glicini Immobiliare S.r.l.");
    const frasi = frasiDiCosaVede(cosaVedeLaPersona(scheda?.rapporti ?? [], OGGI, scheda?.perLeSocieta ?? []), "Andrea");
    const glicini8 = frasi.case.find((c) => c.titolo.startsWith("Via dei Glicini 8, Bologna"));
    expect(glicini8?.titolo).toBe("Via dei Glicini 8, Bologna · proprietà, per Glicini Immobiliare S.r.l.");
    expect(glicini8?.vede).toMatch(/^Vede: .*la planimetria e la visura catastale/);
    expect(frasi.societa).toEqual([
      {
        societaId: ID_GLICINI,
        titolo: "Glicini Immobiliare S.r.l. · la rappresenta",
        vede: "Vede i dati della società: ragione sociale, partita IVA, sede, chi la rappresenta e chi l'ha rappresentata prima.",
      },
    ]);
  });

  test("Giulia, che la rappresentava fino al 10/12/2026: non vede più niente di questa casa", async () => {
    const giulia = PERSONE_DELLE_SOCIETA.find((p) => p.tipo === "ex rappresentante");
    const scheda = await schedaDiAccesso(prova.db, sara, giulia?.id ?? "", { oggi: OGGI });
    expect(scheda?.riga).toBe("rappresentava Glicini Immobiliare S.r.l. fino al 10/12/2026");
    const frasi = frasiDiCosaVede(cosaVedeLaPersona(scheda?.rapporti ?? [], OGGI, scheda?.perLeSocieta ?? []), "Giulia");
    expect(frasi.case).toEqual([
      {
        casaId: ID_GLICINI_8,
        titolo: "Via dei Glicini 8, Bologna · proprietà, per Glicini Immobiliare S.r.l., che rappresentava fino al 10/12/2026",
        vede: "Non vede più niente di questa casa.",
        nonVede: null,
      },
    ]);
    expect(frasi.societa).toEqual([
      { societaId: ID_GLICINI, titolo: "Glicini Immobiliare S.r.l. · la rappresentava fino al 10/12/2026", vede: "Non vede più i dati della società." },
    ]);
  });

  test("Elena, rappresentante della società ex inquilina: il contratto e le ricevute in sola lettura", async () => {
    const elena = PERSONE_DELLE_SOCIETA.find((p) => p.tipo === "rappresentante della società ex inquilina");
    const scheda = await schedaDiAccesso(prova.db, sara, elena?.id ?? "", { oggi: OGGI });
    const frasi = frasiDiCosaVede(cosaVedeLaPersona(scheda?.rapporti ?? [], OGGI, scheda?.perLeSocieta ?? []), "Elena");
    expect(frasi.case).toEqual([
      expect.objectContaining({
        titolo: "Via dei Glicini 8, Bologna · in affitto fino al 31/12/2025, per Studio Verdi S.a.s.",
        vede: "Vede, senza poter cambiare niente, fino al 31/12/2030: il suo contratto e le sue ricevute.",
      }),
    ]);
  });
});
