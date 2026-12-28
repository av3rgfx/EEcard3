import { randomUUID } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni, CARTELLA_MIGRAZIONI } from "../src/db.server";
import { arrivoInParole, BASI_AMMESSE, campiDiChiLavora, forseGiaConfermati, impedimentoInParole, leggiLaVerifica, soldiPerEE, verificatoInParole, type Base, type CampiDiChiLavora, type SoldiGiaScritti } from "../src/lavoro/arrivo";
import { arrivoDaScrivere, registraLArrivo, type ChiLoDice, type EsitoArrivo } from "../src/lavoro/arrivo.server";
import { registraIlBonifico } from "../src/lavoro/bonifico.server";
import { schedaDellaCasa } from "../src/lavoro/case.server";
import { correggiIlCanone } from "../src/lavoro/correzione.server";
import { giaPagato } from "../src/lavoro/incasso";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { mentreSiRegistra } from "../src/lavoro/una-volta-sola.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import * as laPagina from "../src/routes/lavoro-arrivo";
import { databaseVuoto } from "./aiuto";
import { arrivaIn, cambiaDovePaga, casaN, creaCasa as creaCasaIn, GLICINI, locazioneN, personaN, societaN, type ArrivoScritto, type Casa } from "./incassi";

// Sara scrive al posto di Marta (pezzo 7, sessione 7f; docs/storie-di-prova.md, «Pezzo 7», storie 2 e 4; PRODUCT.md §7, regola 13): i
// soldi arrivati a chi possiede, detti da chi li ha ricevuti o visti sull'estratto conto. Resta scritto chi ha verificato e come; la base
// non si inventa; e gli stessi soldi non si scrivono due volte, anche se li scrivono Sara, Elena e Marta. Solo dati inventati: Via del
// Pratello 1, di Marta, con Chiara Monti dal 1° febbraio 2027, 1.275,00 € entro il 5, sul conto di Marta.

vi.mock("../src/guardiano/guardiano.server", async (vero) => ({
  ...(await vero<object>()),
  lavoro: () => Promise.resolve({ chi: sara, accesso: { db: prova.db }, operatore: { nome: sara.nome, cognome: sara.cognome, inCoda: 0 } }),
}));
const ADESSO = new Date("2027-03-09T09:05:00Z"); // le 10:05 di martedì 9 marzo 2027, a Roma
const OGGI = "2027-03-09";
const [MARZO, APRILE] = ["2027-03-01", "2027-04-01"] as const;
const DOVUTO = 127_500;
const [ID_SARA, ID_ELENA, ID_PAOLA] = [idDi("operatore"), "00000000-0000-4000-8000-000000000308", "00000000-0000-4000-8000-000000000309"];
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const [MARTA, PAOLO] = [idDi("proprietario"), idDi("coproprietario")];
const REGISTRATO = { esito: "registrato" };
const NO = { esito: "non-trovata" };

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let [sara, elena, paola] = [] as unknown as [Operatore, Operatore, Operatore];
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const vincolo = (e: unknown) => {
  const errore = e as { constraint?: string; message: string };
  return errore.constraint ?? errore.message;
};
const notte = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const il = (quando: string) => new Date(quando);
const operatore = async (id: string) =>
  (await righe<Operatore>(`select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`, [id]))[0] as Operatore;
const creaCasa = (n: number, c: Casa = {}) => creaCasaIn(prova.pool, n, { canone: 120_000, oneri: 7_500, dovePaga: "bonifico-proprietario", ...c });
const nelDatabase = (a: ArrivoScritto, n = 1) => arrivaIn(prova.pool, n, { parti: [[MARZO, DOVUTO]], il: ADESSO.toISOString(), daLavoro: ID_SARA, ...a }).then(() => "accettata", vincolo);

const detto = (come = "telefono", accreditato = "", chi = sara): ChiLoDice => ({ operatore: chi, verifica: { base: "detto", come, accreditato } });
const estratto = (accreditato = "2027-03-05", chi = sara): ChiLoDice => ({ operatore: chi, verifica: { base: "estratto-conto", come: "", accreditato } });
const daMarta: ChiLoDice = { personaId: MARTA };
type Scrive = { casa?: number; da?: ChiLoDice; aChi?: string; modulo?: string; mesi?: [string, number][]; importo?: string; visti?: string[]; incarico?: string; rappresentante?: string; adesso?: Date };
async function scrive({ casa = 1, da = detto(), aChi = MARTA, modulo = randomUUID(), mesi = [[MARZO, DOVUTO]], importo, visti = [], incarico, rappresentante, adesso = ADESSO }: Scrive = {}) {
  const [ora] = await righe<{ v: string }>("select max(versione)::text as v from incarico where casa_id = $1", [casaN(casa)]);
  const campi = { mesi: mesi.map(([m, visto]) => `${m}/${String(visto)}`), visti, incarico: incarico ?? ora?.v ?? "", ...(importo !== undefined && { importo }), ...(rappresentante && { rappresentante }) };
  return registraLArrivo(prova.db, da, { locazioneId: locazioneN(casa), aChiId: aChi, modulo }, campi, adesso);
}
const scritti = () => righe<{ id: string; base: string | null; fonte: string; giorno: string | null; da: string | null; rappresentante: string | null; altri: boolean }>("select id, base, fonte, accreditato_il::text as giorno, da_lavoro_id as da, rappresentante_id as rappresentante, altri_soldi as altri from arrivo order by registrato_il, id");
const quanti = async () => (await righe<{ n: number }>("select count(*)::int as n from arrivo"))[0]?.n;
const pagato = async (mese: string, casa = 1) => (await righe<{ pagato: number }>("select c.pagato from canone_del_mese k cross join lateral conto_del_mese(k.id) c where k.mese = $1 and k.locazione_id = $2", [mese, locazioneN(casa)]))[0]?.pagato;
const pagina = (casa = 1, aChi = MARTA, modulo: string = randomUUID(), chi = sara, oggi = OGGI) => arrivoDaScrivere(prova.db, chi, { casaId: casaN(casa), locazioneId: locazioneN(casa), aChiId: aChi, modulo }, oggi);

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ADESSO);
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(`insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
    insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri'), ('${ID_ELENA}', '${ID_AGENZIA}', 'Elena', 'Riva');
    insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true), ('lavoro', '${ID_ELENA}', 'elena.riva@esempio.it', true)`);
  [sara, elena, paola] = await Promise.all([operatore(ID_SARA), operatore(ID_ELENA), operatore(ID_PAOLA)]);
});
beforeEach(async () => {
  await prova.pool.query(`truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, incasso, arrivo, serie_delle_ricevute, societa cascade;
    delete from account where persona_id::text like '00000000-0000-4000-8000-0000cccc%'; delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%'`);
  await creaCasa(1, { dal: MARZO });
  await notte(MARZO);
  svuotaMessaggiFinti();
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("su che cosa si è basata ƎE: nel database", () => {
  test("senza la base non passa niente di nuovo, da nessuna parte; chi ha ricevuto i soldi non ne ha", async () => {
    for (const fonte of ["banco", "telefono", "email"] as const) expect(await nelDatabase({ base: null, fonte }), fonte).toBe("arrivo_con_la_sua_base");
    expect(await nelDatabase({ base: null, fonte: "estratto-conto" })).toBe("arrivo_con_la_sua_base");
    expect(await quanti()).toBe(0);
    expect(await nelDatabase({ daLavoro: undefined })).toBe("accettata");
  });

  test.each<[string, ArrivoScritto, string]>([
    ["«detto» con la fonte dell'altra", { base: "detto", fonte: "estratto-conto" }, "arrivo_base_con_i_suoi_campi"],
    ["«detto» dalla piattaforma", { base: "detto", fonte: "piattaforma" }, "arrivo_base_con_i_suoi_campi"],
    ["l'estratto conto senza il giorno", { base: "estratto-conto" }, "arrivo_base_con_i_suoi_campi"],
    ["l'estratto conto «al telefono»", { base: "estratto-conto", fonte: "telefono", accreditato: "2027-03-05" }, "arrivo_base_con_i_suoi_campi"],
    ["la contabile di chi paga", { base: "contabile" as Base, accreditato: "2027-03-05" }, "arrivo_base"],
    ["Marta dal suo telefono, con una base", { daLavoro: undefined, base: "detto", fonte: "piattaforma" }, "arrivo_base_con_i_suoi_campi"],
    ["Marta dal suo telefono, con un giorno", { daLavoro: undefined, accreditato: "2027-03-05" }, "arrivo_base_con_i_suoi_campi"],
    ["un estratto conto che nessuno di ƎE ha visto", { daLavoro: undefined, base: "estratto-conto", accreditato: "2027-03-05" }, "arrivo_chi_lo_scrive"],
  ])("ogni base ha i suoi campi, e mai quelli dell'altra: %s", async (_, a, perche) => {
    expect(await nelDatabase(a)).toBe(perche);
    expect(await quanti()).toBe(0);
  });

  test("le due basi, ognuna completa, passano; il giorno di chi l'ha detto è facoltativo", async () => {
    expect(await nelDatabase({ base: "detto", fonte: "email", parti: [[MARZO, 100]] })).toBe("accettata");
    expect(await nelDatabase({ base: "detto", fonte: "banco", accreditato: "2027-03-05", parti: [[MARZO, 100]] })).toBe("accettata");
    expect(await nelDatabase({ base: "estratto-conto", accreditato: "2027-03-05", parti: [[MARZO, 100]] })).toBe("accettata");
    await expect(prova.pool.query("update arrivo set base = null")).rejects.toMatchObject({ constraint: "arrivo_conservata" });
    // «Estratto conto» è un modo di sapere di un arrivo, e di nient'altro.
    await expect(prova.pool.query(`insert into fatto (voce, tipo, fonte, da_lavoro_id, persona_id, il) values ('adesione-e-documento', 'informativa-consegnata', 'estratto-conto', '${ID_SARA}', '${MARTA}', now())`)).rejects.toMatchObject({ constraint: "fatto_fonte" });
  });

  // Il giorno di Roma, non quello del computer: a mezzanotte, a fine mese, l'ultimo dell'anno e quando cambia l'ora.
  test.each([
    ["alle 23:59 non è ancora domani", "2027-03-08T22:59:00Z", "2027-03-09", "arrivo_giorno_dell_accredito"],
    ["a mezzanotte e un minuto sì", "2027-03-08T23:01:00Z", "2027-03-09", "accettata"],
    ["la notte in cui l'ora va avanti, prima", "2027-03-27T22:59:00Z", "2027-03-28", "arrivo_giorno_dell_accredito"],
    ["la notte in cui l'ora va avanti, dopo", "2027-03-28T22:01:00Z", "2027-03-29", "accettata"],
    ["la notte in cui l'ora torna indietro", "2027-10-31T22:59:00Z", "2027-11-01", "arrivo_giorno_dell_accredito"],
    ["l'ultimo dell'anno", "2027-12-31T23:01:00Z", "2028-01-01", "accettata"],
    ["364 giorni fa", "2027-03-31T10:00:00Z", "2026-04-01", "accettata"],
    ["un anno fa", "2027-03-31T10:00:00Z", "2026-03-31", "arrivo_giorno_dell_accredito"],
  ])("il giorno dell'accredito, %s", async (_, quando, accreditato, atteso) => {
    expect(await nelDatabase({ base: "estratto-conto", accreditato, il: quando })).toBe(atteso);
    await prova.pool.query("truncate arrivo cascade");
    // Il servizio dice lo stesso, prima di arrivare al database.
    const esito = await scrive({ da: estratto(accreditato), adesso: il(quando) });
    if (atteso === "accettata") expect(esito).toEqual(REGISTRATO);
    else expect(esito).toMatchObject({ esito: "impedito", impedimento: { perche: accreditato > "2027-01-01" ? "giorno-futuro" : "giorno-lontano" } });
  });

  test("per una società: chi la rappresenta serve solo se l'ha detto lui", async () => {
    await creaCasa(2, { dal: MARZO, dellaSocieta: true });
    await notte(MARZO);
    const societa = { id: GLICINI, rappresentante: GLICINI };
    expect(await nelDatabase({ societa, base: "estratto-conto", accreditato: "2027-03-05" }, 2)).toBe("arrivo_chi_rappresenta_la_societa");
    expect(await nelDatabase({ societa: { ...societa, rappresentante: "" } }, 2)).toBe("arrivo_del_rappresentante_di_quel_giorno");
    await righe("update rappresentante set al = '2027-03-01' where id = $1", [GLICINI]);
    expect(await nelDatabase({ societa }, 2)).toBe("arrivo_del_rappresentante_di_quel_giorno");
    expect(await nelDatabase({ societa: { ...societa, rappresentante: "" }, base: "estratto-conto", accreditato: "2027-03-05" }, 2)).toBe("accettata");
  });

  test("gli arrivi scritti da ƎE prima della 7f restano com'erano, senza una base inventata, e si leggono", async () => {
    const vecchio = await databaseVuoto();
    const cartella = mkdtempSync(join(tmpdir(), "eecard3-migrazioni-"));
    try {
      cpSync(CARTELLA_MIGRAZIONI, cartella, { recursive: true });
      const giornale = join(cartella, "meta", "_journal.json");
      const scritto = JSON.parse(readFileSync(giornale, "utf8")) as { entries: { idx: number }[] };
      writeFileSync(giornale, JSON.stringify({ ...scritto, entries: scritto.entries.filter((e) => e.idx <= 36) }));
      await migrate(vecchio.db, { migrationsFolder: cartella });
      await caricaViaDeiTigli(vecchio.db);
      await creaCasaIn(vecchio.pool, 1, { canone: 120_000, oneri: 7_500, dovePaga: "bonifico-proprietario", dal: MARZO });
      await creaCasaIn(vecchio.pool, 2, { canone: 120_000, oneri: 7_500, dovePaga: "bonifico-proprietario", dal: MARZO, dellaSocieta: true });
      await vecchio.db.transaction((tx) => canoniDelMese.fai(tx, MARZO));
      const c = await vecchio.pool.connect();
      try {
        await c.query("begin; set local session_replication_role = replica");
        for (const [n, chi, fonte, da] of [[1, "persona_id", "telefono", `'${ID_SARA}'`], [1, "persona_id", "piattaforma", "null"], [2, "societa_id, rappresentante_id", "banco", `'${ID_SARA}'`]] as const)
          await c.query(`insert into arrivo (id, locazione_id, agenzia_id, ${chi}, importo, fonte, da_lavoro_id, registrato_il) select gen_random_uuid(), l.id, l.agenzia_id, ${chi.includes("societa") ? `'${GLICINI}', '${GLICINI}'` : `'${MARTA}'`}, 100, '${fonte}', ${da}, '2027-03-08T09:00:00Z' from locazione l where l.id = '${locazioneN(n)}'`);
        await c.query("commit");
      } finally {
        c.release();
      }
      const tutti = async () => (await vecchio.pool.query<{ r: unknown }>("select to_jsonb(a) - 'base' - 'accreditato_il' as r from arrivo a order by id")).rows;
      const prima = await tutti();
      expect(prima).toHaveLength(3);
      await applicaMigrazioni(vecchio.db);
      expect(await tutti()).toEqual(prima);
      expect((await vecchio.pool.query("select count(*)::int as n from arrivo where base is not null or accreditato_il is not null")).rows).toEqual([{ n: 0 }]);
    } finally {
      rmSync(cartella, { recursive: true });
      await vecchio.chiudi();
    }
    expect(arrivoInParole({ base: null, fonte: "telefono", accreditato: null, scritto: "2027-03-08", importo: DOVUTO, mesi: [MARZO], daEE: true, aChi: "Marta Ferri" }, { tu: false, suoi: false, oggi: OGGI })).toBe("1.275,00 € per marzo arrivati a Marta Ferri, l'ha scritto ƎE l'8 marzo.");
  });
});

describe("Sara scrive ciò che le ha detto Marta, o ciò che ha visto", () => {
  test.each([
    ["al telefono, senza giorno", () => detto(), { base: "detto", fonte: "telefono", giorno: null }],
    ["di persona, con il giorno", () => detto("banco", "2027-03-05"), { base: "detto", fonte: "banco", giorno: "2027-03-05" }],
    ["per email", () => detto("email"), { base: "detto", fonte: "email", giorno: null }],
    ["l'estratto conto", () => estratto(), { base: "estratto-conto", fonte: "estratto-conto", giorno: "2027-03-05" }],
  ])("%s: resta chi ha verificato, come, quando e chi l'ha scritto, anche nel quaderno", async (_, da, atteso) => {
    expect(await scrive({ da: da() })).toEqual(REGISTRATO);
    expect(await scritti()).toMatchObject([{ ...atteso, da: ID_SARA, altri: false }]);
    expect(await righe("select fonte, da_lavoro_id as da, il from fatto where tipo = 'arrivo-registrato'")).toEqual([{ fonte: atteso.fonte, da: ID_SARA, il: ADESSO }]);
    expect(await pagato(MARZO)).toBe(DOVUTO);
  });

  test("la base non si inventa: senza, o con una che non c'è, non si registra niente", async () => {
    const con = (verifica: Partial<CampiDiChiLavora["verifica"]>): ChiLoDice => ({ operatore: sara, verifica: { base: "", come: "", accreditato: "", ...verifica } });
    const perche = async (da: ChiLoDice) => {
      const e = await scrive({ da });
      return e.esito === "impedito" ? e.impedimento.perche : e.esito;
    };
    expect(await perche(con({}))).toBe("base");
    expect(await perche(con({ come: "telefono", accreditato: "2027-03-05" }))).toBe("base");
    for (const base of ["contabile", "piattaforma", "DETTO", "detto ", "estratto"]) expect(await perche(con({ base, come: "telefono", accreditato: "2027-03-05" })), base).toBe("base");
    expect(await perche(con({ base: "detto" }))).toBe("come");
    for (const come of ["piattaforma", "estratto-conto", "piano-carta", "Telefono"]) expect(await perche(con({ base: "detto", come })), come).toBe("come");
    expect(await perche(con({ base: "estratto-conto" }))).toBe("giorno-d-arrivo");
    for (const accreditato of ["2027-02-30", "05/03/2027", "ieri"]) for (const base of ["detto", "estratto-conto"]) expect(await perche(con({ base, come: "telefono", accreditato })), `${base} ${accreditato}`).toBe("giorno-d-arrivo");
    expect(await quanti()).toBe(0);
  });

  test("dal modulo si legge solo il campo della base scelta: ciò che è rimasto scritto nell'altra non arriva", () => {
    const modulo = (campi: Record<string, string>) => {
      const m = new FormData();
      for (const [nome, valore] of Object.entries(campi)) m.append(nome, valore);
      return campiDiChiLavora(m).verifica;
    };
    const tutti = { come: "telefono", arrivato: "2027-03-02", accreditato: "2027-03-05" };
    expect(modulo({ base: "detto", ...tutti })).toEqual({ base: "detto", come: "telefono", accreditato: "2027-03-02" });
    expect(modulo({ base: "estratto-conto", ...tutti })).toEqual({ base: "estratto-conto", come: "", accreditato: "2027-03-05" });
    expect(modulo({ base: "estratto-conto", come: "telefono", arrivato: "2027-03-02" })).toEqual({ base: "estratto-conto", come: "", accreditato: "" });
    expect(modulo(tutti)).toMatchObject({ base: "" });
  });

  test("per passare a «solo l'estratto conto» si toglie una scelta da un elenco solo, e ciò che è già scritto si legge ancora", async () => {
    expect(await scrive({ importo: "500" })).toEqual(REGISTRATO);
    const primo = (await scritti())[0]?.id ?? "";
    const elenco = BASI_AMMESSE as Base[];
    const prima = [...elenco];
    try {
      elenco.splice(elenco.indexOf("detto"), 1);
      expect(await scrive({ mesi: [[MARZO, 77_500]], visti: [primo] })).toEqual({ esito: "impedito", impedimento: { perche: "base" } });
      expect(await scrive({ mesi: [[MARZO, 77_500]], visti: [primo], da: estratto() })).toEqual(REGISTRATO);
      const letta = await pagina(1, MARTA, primo);
      expect(letta?.registrato).toMatchObject({ base: "detto", fonte: "telefono" });
    } finally {
      elenco.splice(0, elenco.length, ...prima);
    }
    expect(leggiLaVerifica({ base: "detto", come: "banco", accreditato: "" }, OGGI).verifica?.base).toBe("detto");
  });

  test("tutto o in parte, per uno o due mesi, e mai più di quanto manca", async () => {
    expect(await scrive({ importo: "500" })).toEqual(REGISTRATO);
    const visti = (await scritti()).map((a) => a.id);
    // Chi ne trova «troppi» spesso li sta riscrivendo: prima come lo sa, poi se sono gli stessi soldi, e solo dopo che sono troppi.
    expect(await scrive({ mesi: [[MARZO, 77_500]], importo: "775,01" })).toMatchObject({ esito: "altri-soldi", scritti: [{ importo: 50_000 }] });
    expect(await scrive({ mesi: [[MARZO, 77_500]], importo: "775,01", visti })).toEqual({ esito: "impedito", impedimento: { perche: "troppo", totale: 77_500, inPiu: 1 } });
    expect(await scrive({ mesi: [[MARZO, 77_500], [APRILE, DOVUTO]], visti, da: estratto() })).toEqual(REGISTRATO);
    expect([await pagato(MARZO), await pagato(APRILE)]).toEqual([DOVUTO, DOVUTO]);
    expect(await quanti()).toBe(2);
    // I mesi pagati la pagina non li offre più: si leggono fra i soldi già scritti.
    const dopo = await pagina();
    expect(dopo?.registrato === null ? dopo.daScrivere.mesi : null).toEqual([]);
  });

  test("solo ciò che ha letto: se cambiano il canone, l'incarico o chi rappresenta la società non si registra, e si dice che cosa", async () => {
    expect(await scrive({ mesi: [[MARZO, DOVUTO - 100]] })).toEqual({ esito: "cambiato", mesi: [] });
    expect(await scrive({ incarico: "0" })).toMatchObject({ esito: "incarico-cambiato", dove: "bonifico-proprietario", aChi: "Marta Ferri" });
    await creaCasa(2, { dal: MARZO, dellaSocieta: true });
    await notte(MARZO);
    const glicini = { casa: 2, aChi: GLICINI };
    expect(await scrive({ ...glicini, rappresentante: randomUUID() })).toEqual({ esito: "rappresentante-cambiato", chi: "Marta Ferri" });
    expect(await scrive(glicini)).toEqual({ esito: "rappresentante-cambiato", chi: "Marta Ferri" });
    expect(await scrive({ ...glicini, rappresentante: GLICINI })).toEqual(REGISTRATO);
    expect(await scritti()).toMatchObject([{ base: "detto", rappresentante: GLICINI }]);
  });

  test("una società che oggi nessuno rappresenta: nessuno può averlo detto, ma l'estratto conto basta", async () => {
    await creaCasa(2, { dal: MARZO, dellaSocieta: true });
    await notte(MARZO);
    await righe("update rappresentante set al = '2027-03-01' where id = $1", [GLICINI]);
    expect(await scrive({ casa: 2, aChi: GLICINI, rappresentante: GLICINI })).toEqual({ esito: "senza-rappresentante" });
    const letta = await pagina(2, GLICINI);
    expect(letta?.registrato === null ? letta.daScrivere : null).toMatchObject({ aChi: "Glicini Immobiliare S.r.l.", societa: true, rappresentante: null });
    expect(await scrive({ casa: 2, aChi: GLICINI, da: estratto() })).toEqual(REGISTRATO);
    expect(await scritti()).toMatchObject([{ base: "estratto-conto", rappresentante: null }]);
  });

  test("con l'estratto conto non resta scritto che l'ha detto chi rappresenta la società, anche se qualcuno la rappresenta", async () => {
    await creaCasa(2, { dal: MARZO, dellaSocieta: true });
    await notte(MARZO);
    // Chi la rappresenta può anche essere cambiato: non l'ha detto nessuno, e non c'entra.
    expect(await scrive({ casa: 2, aChi: GLICINI, da: estratto(), rappresentante: randomUUID() })).toEqual(REGISTRATO);
    expect(await scritti()).toMatchObject([{ base: "estratto-conto", rappresentante: null }]);
  });

  test("la casa di un'altra agenzia, un'altra persona o un altro affitto: come se non ci fossero", async () => {
    expect(await scrive({ da: detto("telefono", "", paola) })).toEqual(NO);
    expect(await scrive({ aChi: PAOLO })).toEqual(NO);
    expect(await scrive({ aChi: personaN(1) })).toEqual(NO);
    expect(await pagina(1, MARTA, randomUUID(), paola)).toBeNull();
    expect(await pagina(1, PAOLO)).toBeNull();
    await creaCasa(2, { dal: MARZO });
    expect(await arrivoDaScrivere(prova.db, sara, { casaId: casaN(1), locazioneId: locazioneN(2), aChiId: MARTA, modulo: randomUUID() }, OGGI)).toBeNull();
    expect(await arrivoDaScrivere(prova.db, sara, { casaId: "' or 1=1", locazioneId: locazioneN(1), aChiId: MARTA, modulo: "x" }, OGGI)).toBeNull();
    // Il numero di un arrivo scritto per un'altra casa, o da Marta, non mostra niente.
    const [suo, altrui] = [randomUUID(), randomUUID()];
    expect(await scrive({ modulo: altrui, casa: 1, da: daMarta })).toEqual(REGISTRATO);
    expect((await pagina(1, MARTA, altrui))?.registrato).toBeNull();
    await notte(MARZO);
    expect(await scrive({ casa: 2, modulo: suo })).toEqual(REGISTRATO);
    expect((await pagina(1, MARTA, suo))?.registrato).toBeNull();
    expect((await pagina(2, MARTA, suo))?.registrato).toMatchObject({ importo: DOVUTO, da: "Sara Bianchi" });
    // E con il suo numero non lo legge un'altra agenzia, né si legge sotto un'altra casa o come arrivato a un altro.
    const conIlNumero = (casa: number, aChiId: string, chi = sara) => arrivoDaScrivere(prova.db, chi, { casaId: casaN(casa), locazioneId: locazioneN(2), aChiId, modulo: suo }, OGGI);
    expect((await conIlNumero(2, MARTA))?.registrato).not.toBeNull();
    for (const altrove of [await conIlNumero(2, MARTA, paola), await conIlNumero(1, MARTA), await conIlNumero(2, PAOLO)]) expect(altrove).toBeNull();
  });
});

describe("la pagina", () => {
  const indirizzo = (modulo: string) => `http://localhost:5173/lavoro/case/${casaN(1)}/arrivo?locazione=${locazioneN(1)}&a=${MARTA}&modulo=${modulo}`;
  const chiede = async (fai: unknown, richiesta: Request) => {
    try {
      return (await (fai as (a: object) => Promise<{ data?: object }>)({ request: richiesta, params: { casa: casaN(1) }, context: {} })) as { data: { esito?: string; impedimento?: unknown }; init?: { status?: number } } | Response;
    } catch (e) {
      return e as Response;
    }
  };

  test("se dal modulo manca quanto è arrivato non vale «tutto»: non si registra niente", async () => {
    const modulo = randomUUID();
    const campi = { mesi: `${MARZO}/${String(DOVUTO)}`, incarico: "1", base: "estratto-conto", accreditato: "2027-03-05" };
    const invia = (altro: Record<string, string>) => chiede(laPagina.action, new Request(indirizzo(modulo), { method: "POST", headers: { origin: "http://localhost:5173" }, body: new URLSearchParams({ ...campi, ...altro }) }));
    for (const altro of [{}, { quanto: "" }, { quanto: "boh" }, { importo: "100" }] as Record<string, string>[]) expect(await invia(altro)).toMatchObject({ data: { esito: "impedito" }, init: { status: 400 } });
    expect(await quanti()).toBe(0);
    expect(await invia({ quanto: "tutto" })).toMatchObject({ status: 302 });
    expect(await quanti()).toBe(1);
  });

  test("mentre si sta registrando, chi controlla com'è andata aspetta, invece di leggere che non è arrivato", async () => {
    const modulo = randomUUID();
    const controlla = async () => {
      const risposta = await chiede(laPagina.loader, new Request(indirizzo(modulo), { method: "HEAD" }));
      return risposta instanceof Response ? risposta.status : 200;
    };
    expect(await controlla()).toBe(200);
    let finisci: () => void = () => undefined;
    const inCorso = mentreSiRegistra(modulo, () => new Promise<void>((poi) => (finisci = poi)));
    expect(await controlla()).toBe(503);
    finisci();
    await inCorso;
    expect(await controlla()).toBe(200);
  });

  test("e la registrazione vera è una di quelle: finché aspetta la casa, la pagina che controlla aspetta anche lei", async () => {
    const modulo = randomUUID();
    const controlla = async () => {
      const risposta = await chiede(laPagina.loader, new Request(indirizzo(modulo), { method: "HEAD" }));
      return risposta instanceof Response ? risposta.status : 200;
    };
    const unAltro = await prova.pool.connect();
    try {
      await unAltro.query("begin");
      await unAltro.query("select from casa where id = $1 for update", [casaN(1)]);
      const inCorso = scrive({ modulo });
      await vi.waitFor(async () => {
        expect(await controlla()).toBe(503);
      });
      await unAltro.query("commit");
      expect(await inCorso).toEqual(REGISTRATO);
    } finally {
      await unAltro.query("rollback");
      unAltro.release();
    }
    expect(await controlla()).toBe(200);
  });
});

describe("chi paga prima che l'affitto cominci, sul conto di chi possiede", () => {
  test("Sara può scrivere il primo mese; Marta, dalla sua pagina, dal mese prima", async () => {
    await creaCasa(2, { dal: "2027-06-01", attivaDal: MARZO });
    const GIUGNO = "2027-06-01";
    expect(await scrive({ casa: 2, mesi: [[GIUGNO, DOVUTO]], da: daMarta })).toEqual(NO);
    const letta = await pagina(2);
    expect(letta?.registrato === null ? letta.daScrivere.mesi.map((m) => m.mese) : null).toEqual([GIUGNO]);
    expect(await scrive({ casa: 2, mesi: [["2027-07-01", DOVUTO]] })).toEqual(NO);
    expect(await scrive({ casa: 2, mesi: [[GIUGNO, DOVUTO]] })).toEqual(REGISTRATO);
    // La notte del primo giugno trova il mese già fatto.
    await notte(GIUGNO);
    expect(await pagato(GIUGNO, 2)).toBe(DOVUTO);
  });
});

// Dal 15 maggio, e si paga entro il 5: il 5 maggio l'affitto non è ancora cominciato, e il primo mese è giugno. Per contanti e bonifici a ƎE la
// stessa cosa è in bonifico.test.ts.
describe("il primo mese, se l'affitto comincia dopo il giorno in cui si paga", () => {
  const [MAGGIO, GIUGNO] = ["2027-05-01", "2027-06-01"] as const;
  const IL_20_APRILE = "2027-04-20";
  const siOffre = async (oggi: string) => {
    const letta = await pagina(2, MARTA, randomUUID(), sara, oggi);
    return letta?.registrato === null ? letta.daScrivere.mesi.map((m) => m.mese) : null;
  };
  const corregge = (a: string) => correggiIlCanone(prova.db, sara, casaN(2), { canone: "1.200,00", oneri: "75,00", giornoDiScadenza: a, motivo: "copiato male dal contratto", versione: "1" }, IL_20_APRILE);

  test.each([
    ["dal 15, entro il 5", "2027-05-15", 5, null, GIUGNO],
    ["dal 15, entro il 20", "2027-05-15", 20, null, MAGGIO],
    ["dal 15, entro il 15", "2027-05-15", 15, null, MAGGIO],
    ["dal 1°", "2027-05-01", 5, null, MAGGIO],
    ["il giorno corretto da 5 a 20", "2027-05-15", 5, "20", MAGGIO],
    ["il giorno corretto da 20 a 5", "2027-05-15", 20, "5", GIUGNO],
    ["dal 31, entro il 30: il mese dopo ne ha 30", "2027-05-31", 30, null, GIUGNO],
    ["a cavallo dell'anno", "2027-12-15", 5, null, "2028-01-01"],
  ] as const)("%s: un mese solo, quello giusto, e si registra", async (_, dal, giorno, corretto, mese) => {
    await creaCasa(2, { dal, attivaDal: MARZO, entroIl: giorno });
    if (corretto) expect(await corregge(corretto)).toMatchObject({ esito: "corretta" });
    expect(await siOffre(IL_20_APRILE)).toEqual([mese]);
    expect(await scrive({ casa: 2, mesi: [[mese, DOVUTO]], adesso: il(`${IL_20_APRILE}T09:00:00Z`) })).toEqual(REGISTRATO);
    // Pagato quello, non se ne offre un altro.
    expect(await siOffre(IL_20_APRILE)).toEqual([]);
  });
});

describe("gli stessi soldi, scritti due volte", () => {
  const visti = (e: EsitoArrivo) => (e.esito === "altri-soldi" ? e.scritti.map((s) => s.id) : []);

  test("Marta, Sara ed Elena nello stesso istante, con basi diverse: uno solo, e chi arriva dopo legge chi, quando e quanto", async () => {
    for (let giro = 0; giro < 3; giro++) {
      await prova.pool.query("truncate arrivo cascade");
      const tutti = await Promise.all([daMarta, detto(), estratto("2027-03-05", elena), detto("banco", "2027-03-05", elena), estratto(), daMarta].map((da) => scrive({ da })));
      expect(tutti.map((e) => e.esito).sort()).toEqual(["gia-pagato", "gia-pagato", "gia-pagato", "gia-pagato", "gia-pagato", "registrato"]);
      expect(await quanti()).toBe(1);
      const [primo] = await scritti();
      const chi = primo?.da === ID_SARA ? "Sara Bianchi" : primo?.da ? "Elena Riva" : null;
      for (const [n, e] of tutti.entries()) {
        if (e.esito !== "gia-pagato") continue;
        const cliente = n === 0 || n === 5;
        // A Marta mai il nome di chi lavora in agenzia.
        expect(e.mesi).toMatchObject([{ mese: MARZO, importo: DOVUTO, il: ADESSO.toISOString(), aChi: "Marta Ferri", chi: cliente && chi ? "ƎE" : chi }]);
        if (cliente) expect(JSON.stringify(e)).not.toMatch(/Bianchi|Riva/);
      }
    }
  });

  test("lo stesso modulo due volte insieme, e ancora dopo una rete caduta con un'altra base: vale la prima, e la pagina dice quella", async () => {
    const modulo = randomUUID();
    expect(await Promise.all([scrive({ modulo }), scrive({ modulo }), scrive({ modulo })])).toEqual([REGISTRATO, REGISTRATO, REGISTRATO]);
    expect(await scrive({ modulo, da: estratto(), importo: "100" })).toEqual(REGISTRATO);
    expect(await quanti()).toBe(1);
    expect((await pagina(1, MARTA, modulo))?.registrato).toMatchObject({ base: "detto", fonte: "telefono", accreditato: null, importo: DOVUTO, da: "Sara Bianchi", parti: [{ mese: MARZO, importo: DOVUTO, manca: 0 }] });
  });

  test("a ore di distanza: Sara legge che l'ha già scritto Elena, vedendo l'estratto conto, e non «Marta ha confermato»", async () => {
    expect(await scrive({ da: estratto("2027-03-05", elena) })).toEqual(REGISTRATO);
    const dopo = await scrive({ adesso: il("2027-03-09T14:00:00Z") });
    expect(dopo).toEqual({ esito: "gia-pagato", mesi: [{ mese: MARZO, il: ADESSO.toISOString(), importo: DOVUTO, aChi: "Marta Ferri", chi: "Elena Riva", base: "estratto-conto" }] });
    if (dopo.esito === "gia-pagato" && dopo.mesi[0]) expect(giaPagato({ ...dopo.mesi[0], aChi: "Marta Ferri" }, OGGI)).toBe("Marzo è già pagato: 1.275,00 € arrivati a Marta Ferri, l'ha scritto Elena Riva, visto l'estratto conto, alle 10:05.");
  });

  test("marzo confermato da Marta il 3; ad aprile Elena rilegge sull'estratto conto lo stesso accredito: si chiede, anche dopo 40 giorni", async () => {
    await notte(APRILE);
    expect(await scrive({ da: daMarta, adesso: il("2027-03-03T09:00:00Z") })).toEqual(REGISTRATO);
    const aprile = { mesi: [[APRILE, DOVUTO]] as [string, number][], adesso: il("2027-04-12T09:00:00Z") };
    const chiede = await scrive({ ...aprile, da: estratto("2027-03-02", elena) });
    expect(chiede).toMatchObject({ esito: "altri-soldi", scritti: [{ mesi: [MARZO], importo: DOVUTO, scritto: "2027-03-03" }] });
    // Con il giorno di aprile non è una domanda: fra i due accrediti passa un mese.
    expect(await scrive({ ...aprile, da: estratto("2027-04-05", elena), modulo: randomUUID() })).toEqual(REGISTRATO);
    expect((await scritti()).map((a) => a.altri)).toEqual([false, false]);
  });

  test.each([
    ["il 30 marzo", MARZO, "2027-03-30", APRILE, "2027-03-02"],
    ["il 1° aprile, un altro mese del calendario", MARZO, "2027-04-01", APRILE, "2027-03-05"],
    ["ad aprile, per aprile, e Sara li trova scritti a marzo", APRILE, "2027-04-05", MARZO, "2027-03-08"],
  ])("Marta preme «Ricevuto» tardi, %s: due mesi dopo l'estratto conto dice lo stesso accredito, e si chiede", async (_, suo, quando, mese, accredito) => {
    await notte(APRILE);
    expect(await scrive({ da: daMarta, mesi: [[suo, DOVUTO]], adesso: il(`${quando}T09:00:00Z`) })).toEqual(REGISTRATO);
    const sua = { mesi: [[mese, DOVUTO]] as [string, number][], adesso: il("2027-05-20T09:00:00Z"), da: estratto(accredito) };
    const chiede = await scrive(sua);
    expect(chiede).toMatchObject({ esito: "altri-soldi", scritti: [{ mesi: [suo], scritto: quando }] });
    expect(await quanti()).toBe(1);
    expect(await scrive({ ...sua, visti: visti(chiede) })).toEqual(REGISTRATO);
  });

  test("scritto tardi: fra i due si guarda il giorno della banca, non quello in cui Sara l'ha scritto", async () => {
    await notte(APRILE);
    // L'accredito del 2 marzo Sara lo scrive il 30: il giorno della banca di aprile è a un mese.
    expect(await scrive({ da: estratto("2027-03-02"), adesso: il("2027-03-30T09:00:00Z") })).toEqual(REGISTRATO);
    const aprile = { mesi: [[APRILE, DOVUTO]] as [string, number][] };
    // Il 25 aprile, con lo stesso giorno della banca, o con uno vicino.
    for (const giorno of ["2027-03-02", "2027-03-21"]) expect(await scrive({ ...aprile, da: estratto(giorno), adesso: il("2027-04-25T09:00:00Z") }), giorno).toMatchObject({ esito: "altri-soldi" });
    const chiede = await scrive({ ...aprile, da: detto("telefono", "2027-03-20"), adesso: il("2027-04-25T09:00:00Z") });
    expect(visti(chiede)).toHaveLength(1);
    expect(await scrive({ ...aprile, da: estratto("2027-04-02"), adesso: il("2027-04-25T09:00:00Z") })).toEqual(REGISTRATO);
  });

  test("anche dieci mesi dopo: la domanda guarda tutto l'anno in cui può cadere il giorno della banca", async () => {
    expect(await scrive({ da: daMarta })).toEqual(REGISTRATO);
    await notte("2027-12-01");
    const dicembre = { mesi: [["2027-12-01", DOVUTO]] as [string, number][], adesso: il("2028-01-20T09:00:00Z"), da: estratto("2027-03-08") };
    expect(await scrive({ mesi: [[APRILE, DOVUTO]], da: daMarta, adesso: il("2027-04-10T09:00:00Z") })).toEqual(REGISTRATO);
    const chiede = await scrive(dicembre);
    expect(chiede).toMatchObject({ esito: "altri-soldi", scritti: [{ mesi: [MARZO] }] });
    // La risposta vale per quei soldi, e resta scritta.
    expect(await scrive({ ...dicembre, visti: [randomUUID()] })).toMatchObject({ esito: "altri-soldi" });
    expect(await scrive({ ...dicembre, visti: visti(chiede) })).toEqual(REGISTRATO);
    expect((await scritti()).at(-1)?.altri).toBe(true);
  });

  describe("un inquilino con due case della stessa persona", () => {
    const insieme = async (c: Casa = {}) => {
      await creaCasa(2, { dal: MARZO, inquilino: 1, ...c });
      await notte(MARZO);
    };
    const daLeggere = async (casa: number, aChi = MARTA) => {
      const letta = await pagina(casa, aChi, randomUUID(), elena);
      return letta?.registrato === null ? letta.daScrivere.scritti : null;
    };

    test("lunedì Sara lo scrive per una, martedì Elena per l'altra: si chiede, e si legge di quale casa sono", async () => {
      await insieme();
      expect(await daLeggere(2)).toEqual([]);
      expect(await scrive({ casa: 1, da: estratto() })).toEqual(REGISTRATO);
      const martedi = { casa: 2, da: estratto("2027-03-05", elena), adesso: il("2027-03-10T09:00:00Z") };
      const SUOI = { importo: DOVUTO, mesi: [MARZO], accreditato: "2027-03-05", aLui: true, da: "Sara Bianchi", altraCasa: { via: "Via del Pratello", civico: "1", interno: "2", comune: "Bologna" } };
      expect(await daLeggere(2)).toMatchObject([SUOI]);
      // Nella casa in cui sono scritti non sono di un'altra.
      expect(await daLeggere(1)).toMatchObject([{ altraCasa: null }]);
      const chiede = await scrive(martedi);
      expect(chiede).toMatchObject({ esito: "altri-soldi", scritti: [SUOI] });
      expect(await quanti()).toBe(1);
      // Due bonifici diversi si scrivono: la risposta vale, e resta scritta.
      expect(await scrive({ ...martedi, visti: visti(chiede) })).toEqual(REGISTRATO);
      expect((await scritti()).map((a) => a.altri)).toEqual([false, true]);
    });

    test("nello stesso istante, da due computer: uno solo, otto volte su otto", async () => {
      await insieme();
      for (let giro = 0; giro < 8; giro++) {
        await prova.pool.query("truncate arrivo cascade");
        const due = await Promise.all([scrive({ casa: 1, da: estratto() }), scrive({ casa: 2, da: estratto("2027-03-05", elena) })]);
        expect(due.map((e) => e.esito).sort(), `giro ${String(giro)}`).toEqual(["altri-soldi", "registrato"]);
        expect(await quanti()).toBe(1);
      }
    });

    test("la società in affitto in tutte e due, anche se oggi nessuno la rappresenta", async () => {
      const VERDI = societaN(5);
      await insieme({ inquilino: 5, societa: true });
      await prova.pool.query("insert into inquilino (locazione_id, societa_id, agenzia_id, dal) values ($1, $2, $3, $4)", [locazioneN(1), VERDI, ID_AGENZIA, MARZO]);
      await prova.pool.query("update rappresentante set al = '2027-03-02' where societa_id = $1", [VERDI]);
      expect(await scrive({ casa: 1, da: estratto() })).toEqual(REGISTRATO);
      expect(await scrive({ casa: 2, da: estratto("2027-03-05", elena) })).toMatchObject({ esito: "altri-soldi" });
    });

    test("le case di due inquilini diversi, o lo stesso inquilino con un altro proprietario: nessuna domanda, e niente dell'altra casa", async () => {
      await creaCasa(2, { dal: MARZO });
      await creaCasa(3, { dal: MARZO, inquilino: 1, proprietario: PAOLO });
      await notte(MARZO);
      expect(await scrive({ casa: 1, da: estratto() })).toEqual(REGISTRATO);
      for (const [casa, aChi] of [[2, MARTA], [3, PAOLO]] as const) {
        expect(await daLeggere(casa, aChi), String(casa)).toEqual([]);
        expect(await scrive({ casa, aChi, da: estratto("2027-03-05", elena) }), String(casa)).toEqual(REGISTRATO);
      }
      expect((await scritti()).map((a) => a.altri)).toEqual([false, false, false]);
    });

    test("chi li riceve, dalla sua pagina, legge di quale altra casa sua sono (sessione 7m), e mai chi di ƎE li ha scritti", async () => {
      await insieme();
      expect(await scrive({ casa: 1, da: estratto() })).toEqual(REGISTRATO);
      expect(await scrive({ casa: 2, da: detto(), importo: "500", visti: (await daLeggere(2))?.map((s) => s.id) ?? [] })).toEqual(REGISTRATO);
      const chiede = await scrive({ casa: 2, da: daMarta, mesi: [[MARZO, 77_500]] });
      expect(chiede).toMatchObject({ esito: "altri-soldi", scritti: [{ importo: DOVUTO, altraCasa: { civico: "1" } }, { importo: 50_000, locazioneId: locazioneN(2) }] });
      // Anche quando i soldi sono di un altro mese, e la domanda li prende da ciò che ha avuto da questa casa.
      expect(await scrive({ casa: 2, da: daMarta, mesi: [[MARZO, 77_500]], visti: visti(chiede) })).toEqual(REGISTRATO);
      const poi = await scrive({ casa: 2, da: daMarta, mesi: [[APRILE, DOVUTO]] });
      expect(poi).toMatchObject({ esito: "altri-soldi", scritti: [{ mesi: [MARZO] }, { mesi: [MARZO] }, { mesi: [MARZO] }] });
      for (const letto of [chiede, poi]) expect(JSON.stringify(letto)).not.toMatch(/Bianchi/);
    });
  });

  test("«di meno» scritto da Sara, e il resto confermato da Marta: lei legge che ce ne sono già, senza il nome di Sara", async () => {
    expect(await scrive({ importo: "500", da: estratto() })).toEqual(REGISTRATO);
    const chiede = await scrive({ da: daMarta, mesi: [[MARZO, 77_500]] });
    expect(chiede).toMatchObject({ esito: "altri-soldi", scritti: [{ importo: 50_000, base: "estratto-conto", accreditato: "2027-03-05", daEE: true }] });
    expect(JSON.stringify(chiede)).not.toMatch(/Bianchi|"da"/);
    // Chi lavora in agenzia legge anche chi l'ha scritto.
    expect(await scrive({ da: detto("banco", "", elena), mesi: [[MARZO, 77_500]] })).toMatchObject({ esito: "altri-soldi", scritti: [{ da: "Sara Bianchi" }] });
  });

  test("lo stesso accredito, poi scritto come bonifico a ƎE: «Registra il bonifico» confronta il giorno della banca", async () => {
    // Fino al 20 marzo si pagava a Marta, dopo a ƎE: aprile va sul conto di ƎE.
    expect(await scrive({ da: estratto("2027-03-02"), adesso: il("2027-03-19T09:00:00Z") })).toEqual(REGISTRATO);
    await cambiaDovePaga(prova.pool, 1, "bonifico-ee", "2027-03-20");
    await notte(APRILE);
    const aprile = (arrivato: string, adesso: string) =>
      registraIlBonifico(prova.db, sara, { personaId: personaN(1), casaId: casaN(1), locazioneId: null, societaId: null, modulo: randomUUID() }, { mesi: [`${APRILE}/${String(DOVUTO)}`], importo: "1.275,00", arrivato, visti: [] }, il(adesso));
    // 26 giorni dopo averlo scritto, con lo stesso giorno della banca.
    expect(await aprile("2027-03-02", "2027-04-14T09:00:00Z")).toMatchObject({ esito: "altri-soldi", scritti: [{ come: "a-chi-possiede", arrivato: "2027-03-02" }] });
    expect(await aprile("2027-04-02", "2027-04-14T09:00:00Z")).toEqual(REGISTRATO);
  });
});

describe("quanto manca, nella scheda della casa", () => {
  const scheda = async (casa = 1, oggi = OGGI, chi = sara) => (await schedaDellaCasa(prova.db, chi, casaN(casa), oggi))?.perLArrivo.map(({ locazioneId, aChiId, ...a }) => ({ ...a, casa: locazioneId === locazioneN(casa), aChiId }));
  const aMano = (testo: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${testo}; commit`);
  const DI_MARZO = { mese: MARZO, scadenza: "2027-03-05", manca: DOVUTO, pagato: 0 };

  test("il mese, quanto manca e a chi; dopo un acconto il resto, e l'ultimo scritto con chi e come", async () => {
    expect(await scheda()).toEqual([{ casa: true, aChiId: MARTA, aChi: "Marta Ferri", adesso: true, dal: MARZO, al: null, inquilini: ["Chiara Monti"], mese: DI_MARZO, altri: 0, ultimo: null }]);
    expect(await scrive({ importo: "1.180,00", da: detto("telefono") })).toMatchObject(REGISTRATO);
    expect(await scheda()).toMatchObject([{ mese: { manca: 9_500, pagato: 118_000 }, ultimo: { importo: 118_000, base: "detto", fonte: "telefono", da: "Sara Bianchi", mesi: [MARZO] } }]);
    // Il resto lo conferma Marta: niente da scrivere, e resta l'ultimo, che è il suo.
    const visti = (await scritti()).map((x) => x.id);
    expect(await scrive({ da: daMarta, mesi: [[MARZO, 9_500]], visti, adesso: il("2027-03-09T10:05:00Z") })).toMatchObject(REGISTRATO);
    expect(await scheda()).toMatchObject([{ mese: null, altri: 0, ultimo: { importo: 9_500, base: null, daEE: false, da: null } }]);
  });

  test("solo di chi è indicato in questa casa: Paolo, che la possiede con lei e riceve il canone di un'altra, qui no", async () => {
    await creaCasa(2, { dal: MARZO, proprietario: PAOLO });
    await notte(MARZO);
    await aMano(`insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(1)}', '${PAOLO}', '${ID_AGENZIA}', '2020-01-01');
      insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
        select id, agenzia_id, '${PAOLO}', '${PAOLO}', '2020-01-02', 'banco', '${ID_SARA}' from incarico where casa_id = '${casaN(1)}'`);
    expect((await scheda())?.map((a) => a.aChi)).toEqual(["Marta Ferri"]);
    expect((await scheda(2))?.map((a) => a.aChi)).toEqual(["Paolo Gentile"]);
  });

  test("anche senza nessun inquilino in Connetto, e per una società che oggi nessuno rappresenta", async () => {
    await aMano(`delete from inquilino where locazione_id = '${locazioneN(1)}'`);
    expect(await scheda()).toMatchObject([{ inquilini: [], mese: DI_MARZO }]);
    expect(await scrive()).toMatchObject(REGISTRATO);
    await creaCasa(3, { dal: MARZO, dellaSocieta: true });
    await notte(MARZO);
    await aMano("update rappresentante set al = '2027-03-01'");
    expect(await scheda(3)).toMatchObject([{ aChiId: GLICINI, aChi: "Glicini Immobiliare S.r.l.", mese: DI_MARZO }]);
  });

  test("con più mesi aperti il più vecchio, e quanti altri; adesso che si paga a ƎE, solo i mesi di prima", async () => {
    await notte(APRILE);
    expect(await scheda(1, "2027-04-02")).toMatchObject([{ mese: DI_MARZO, altri: 1 }]);
    await cambiaDovePaga(prova.pool, 1, "bonifico-ee", "2027-04-01");
    expect(await scheda(1, "2027-04-02")).toMatchObject([{ aChi: "Marta Ferri", adesso: false, mese: DI_MARZO, altri: 0 }]);
    // Appena confermato resta in vista, anche se è l'ultimo che poteva arrivare a lei: la sua pagina dice «Lo vede anche ƎE».
    expect(await scrive({ da: daMarta, adesso: il("2027-04-02T08:00:00Z") })).toMatchObject(REGISTRATO);
    expect(await scheda(1, "2027-04-02")).toMatchObject([{ adesso: false, mese: null, ultimo: { importo: DOVUTO, daEE: false } }]);
    expect(await scheda(1, "2027-05-02")).toMatchObject([{ mese: null }]);
    expect(await scheda(1, "2027-05-03")).toEqual([]);
  });

  test("un affitto finito e pagato tutto esce dopo un mese; se manca ancora qualcosa resta", async () => {
    await creaCasa(2, { dal: MARZO });
    await aMano(`update locazione set al = '2027-03-31' where id = '${locazioneN(2)}'; update inquilino set al = '2027-03-31' where locazione_id = '${locazioneN(2)}'`);
    await notte(MARZO);
    expect(await scheda(2, "2027-05-03")).toMatchObject([{ al: "2027-03-31", mese: DI_MARZO }]);
    expect(await scrive({ casa: 2 })).toEqual(REGISTRATO);
    expect(await scheda(2, "2027-04-05")).toMatchObject([{ mese: null, ultimo: { importo: DOVUTO } }]);
    expect(await scheda(2, "2027-05-03")).toEqual([]);
  });

  test("dove si paga in agenzia o a ƎE, in una casa da attivare, venduta, o di un'altra agenzia: niente", async () => {
    await creaCasa(4, { dal: MARZO, dovePaga: "agenzia" });
    await creaCasa(5, { dal: MARZO, dovePaga: "bonifico-ee" });
    // Con l'incarico ancora da firmare nessuno può dire che il canone è arrivato.
    await creaCasa(6, { dal: MARZO, firmata: false });
    await notte(MARZO);
    expect(await scheda(6)).toEqual([]);
    // Un arrivo appena scritto non tiene in vista una casa che non è più sua.
    expect(await scrive()).toEqual(REGISTRATO);
    expect(await scheda(4)).toEqual([]);
    expect(await scheda(5)).toEqual([]);
    expect(await scheda(1, OGGI, paola)).toBeUndefined();
    await aMano(`update casa set attiva_dal = null where id = '${casaN(1)}'`);
    expect(await scheda()).toEqual([]);
    await aMano(`update casa set attiva_dal = '2027-01-25' where id = '${casaN(1)}'; update proprieta set al = '2027-03-01' where casa_id = '${casaN(1)}'`);
    expect(await scheda()).toEqual([]);
  });
});

describe("i messaggi", () => {
  test("uno solo a persona, solo quando si registra davvero, senza dire chi, come e quanto", async () => {
    const modulo = randomUUID();
    expect(await scrive({ da: detto("") })).toMatchObject({ esito: "impedito" });
    expect(await scrive({ mesi: [[MARZO, 1]] })).toMatchObject({ esito: "cambiato" });
    expect(messaggiFinti()).toEqual([]);
    await Promise.all([scrive({ modulo, da: estratto() }), scrive({ modulo, da: estratto() }), scrive({ da: detto("telefono", "", elena) })]);
    await scrive({ modulo });
    const posta = messaggiFinti();
    expect(posta.map((m) => m.a)).toEqual(["marta.ferri@esempio.it"]);
    // Senza l'ora dell'invio, che può finire con «1.275».
    expect(JSON.stringify(posta.map(({ oggetto, testo, a, tipo }) => [oggetto, testo, a, tipo]))).not.toMatch(/Bianchi|Riva|1\.275|estratto|telefono/);
    expect(posta[0]?.testo).toContain("La cifra e chi l'ha confermata sono in Connetto.");
  });

  // Due mesi in un arrivo solo, aprile e maggio; l'affitto è dal 1° marzo, di Chiara, e con lei c'è, o c'è stato, Davide.
  const MAGGIO = "2027-05-01";
  const LO_LEGGE = "La cifra e chi l'ha confermata sono in Connetto.";
  const dueMesi = async (davide: { dal: string; al: string | null }, chiara: { al: string | null } = { al: null }, primo: string = APRILE) => {
    await prova.pool.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Davide', 'Russo')", [personaN(2), ID_AGENZIA]);
    await prova.pool.query("update inquilino set al = $2 where locazione_id = $1", [locazioneN(1), chiara.al]);
    await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal, al) values ($1, $2, $3, $4, $5)", [locazioneN(1), personaN(2), ID_AGENZIA, davide.dal, davide.al]);
    for (const [n, email] of [[1, "chiara.monti@esempio.it"], [2, "davide.russo@esempio.it"]] as const) await prova.pool.query("insert into account (tipo, persona_id, email, email_verificata) values ('cliente', $1, $2, true)", [personaN(n), email]);
    await notte(MAGGIO);
    if (primo === MARZO) await scrive({ mesi: [[APRILE, DOVUTO]], da: estratto("2027-04-05"), adesso: il("2027-04-05T09:00:00Z") });
    svuotaMessaggiFinti();
    expect(await scrive({ mesi: [[primo, DOVUTO], [MAGGIO, DOVUTO]], da: estratto("2027-05-08"), adesso: il("2027-05-09T09:00:00Z") })).toEqual(REGISTRATO);
    return Object.fromEntries(messaggiFinti().map((m) => [m.a.split(".")[0] ?? "", m.testo])) as Record<string, string | undefined>;
  };

  test("un arrivo per due mesi: chi è entrato dopo legge solo il suo, e non viene mandato a cercare ciò che non può leggere", async () => {
    const { marta, chiara, davide, ...altri } = await dueMesi({ dal: MAGGIO, al: null });
    expect(altri).toEqual({});
    for (const tutti of [marta, chiara]) {
      expect(tutti).toMatch(/^Il canone di aprile e maggio di /);
      expect(tutti).toContain(LO_LEGGE);
    }
    expect(davide).toMatch(/^Il canone di maggio di /);
    expect(davide).not.toMatch(/aprile|in Connetto/);
  });

  test("chi è uscito prima non legge del mese dopo; chi non c'era in nessuno dei due non riceve niente", async () => {
    const { marta, chiara, davide } = await dueMesi({ dal: MARZO, al: "2027-03-31" }, { al: "2027-04-30" });
    expect(marta).toMatch(/^Il canone di aprile e maggio di /);
    expect(chiara).toMatch(/^Il canone di aprile di /);
    expect(chiara).not.toMatch(/maggio|in Connetto/);
    expect(davide).toBeUndefined();
  });

  test("marzo e maggio insieme, aprile già pagato: chi c'era solo ad aprile non riceve niente", async () => {
    const { marta, davide } = await dueMesi({ dal: APRILE, al: "2027-04-30" }, undefined, MARZO);
    expect(marta).toMatch(/^Il canone di marzo e maggio di /);
    expect(davide).toBeUndefined();
  });

  test("chi entra a metà di un mese lo paga anche lui: legge tutti e due", async () => {
    expect((await dueMesi({ dal: "2027-04-20", al: null })).davide).toMatch(/^Il canone di aprile e maggio di (.|\n)*sono in Connetto\.$/);
  });

  test("chi esce il primo giorno di un mese quel mese c'era: legge tutti e due", async () => {
    expect((await dueMesi({ dal: MARZO, al: MAGGIO })).davide).toMatch(/^Il canone di aprile e maggio di /);
  });

  test("prima che l'affitto cominci Marta in Connetto non lo legge ancora: il messaggio non le dice di guardarci", async () => {
    await creaCasa(2, { dal: "2027-06-01", attivaDal: MARZO });
    svuotaMessaggiFinti();
    expect(await scrive({ casa: 2, mesi: [["2027-06-01", DOVUTO]] })).toEqual(REGISTRATO);
    const posta = messaggiFinti();
    expect(posta.map((m) => m.a)).toEqual(["marta.ferri@esempio.it"]);
    expect(posta[0]?.testo).toMatch(/giugno/);
    expect(posta[0]?.testo).not.toContain("in Connetto");
    // Dal primo giorno d'affitto lo legge: a Roma è il 1° giugno, a Londra ancora il 31 maggio.
    await prova.pool.query("truncate arrivo cascade");
    svuotaMessaggiFinti();
    expect(await scrive({ casa: 2, mesi: [["2027-06-01", DOVUTO]], adesso: il("2027-05-31T22:05:00Z") })).toEqual(REGISTRATO);
    expect(messaggiFinti()[0]?.testo).toContain("La cifra e chi l'ha confermata sono in Connetto.");
  });
});

describe("le parole", () => {
  const SCRITTO: SoldiGiaScritti = { id: "a", come: "confermati", giorno: "2027-03-09", scritto: "2027-03-09", importo: DOVUTO, mesi: [MARZO], locazioneId: "l", aLui: true, daEE: true, base: "detto", fonte: "telefono", accreditato: null };
  test("le due basi hanno due frasi, e nessuna dice più di ciò che è successo", () => {
    const dice = (s: Partial<SoldiGiaScritti>, tu = false, aChi = "Marta Ferri") => arrivoInParole({ ...SCRITTO, ...s, aChi }, { tu, suoi: tu, oggi: "2027-03-20" });
    expect(dice({})).toBe("1.275,00 € per marzo arrivati a Marta Ferri: confermato da Marta Ferri, al telefono, scritto da ƎE il 9 marzo.");
    expect(dice({ fonte: "banco", accreditato: "2027-03-08" })).toBe("1.275,00 € per marzo arrivati a Marta Ferri: confermato da Marta Ferri, di persona, scritto da ƎE il 9 marzo, accredito dell'8 marzo.");
    expect(dice({ base: "estratto-conto", fonte: "estratto-conto", accreditato: "2027-03-05" })).toBe("1.275,00 € per marzo arrivati a Marta Ferri: confermato da ƎE, visto l'estratto conto, accredito del 5 marzo, scritto il 9 marzo.");
    // Chi li ha ricevuti legge anche a chi dirlo, se non gli risulta.
    expect(dice({}, true)).toBe("1.275,00 € per marzo arrivati a te: confermato da te, al telefono, scritto da ƎE il 9 marzo. Se non ti risulta, chiama ƎE.");
    expect(dice({ base: "estratto-conto", fonte: "estratto-conto", accreditato: "2027-03-05" }, true)).toMatch(/^1\.275,00 € per marzo arrivati a te: confermato da ƎE, visto l'estratto conto, .* Se non ti risulta, chiama ƎE\.$/);
    expect(arrivoInParole({ ...SCRITTO, daEE: false, base: null, fonte: "piattaforma", aChi: "Marta Ferri" }, { tu: false, suoi: false, oggi: "2027-03-20" })).toBe("Marta Ferri ha confermato 1.275,00 € per marzo, il 9 marzo.");
    expect(verificatoInParole({ ...SCRITTO, base: null }, { aChi: "Marta Ferri", oggi: OGGI })).toBeNull();
    // Un accredito dell'anno prima si legge con il suo anno.
    expect(arrivoInParole({ ...SCRITTO, scritto: "2027-01-04", accreditato: "2026-12-30", base: "estratto-conto", mesi: ["2026-12-01"], aChi: "Marta Ferri" }, { tu: false, suoi: false, oggi: "2027-01-05" })).toContain("accredito del 30 dicembre 2026, scritto il 4 gennaio");
  });

  test("per chi lavora in agenzia c'è anche chi l'ha scritto", () => {
    const dice = (s: Partial<SoldiGiaScritti>) => soldiPerEE({ ...SCRITTO, da: "Sara Bianchi", ...s }, { aChi: "Marta Ferri", oggi: OGGI });
    expect(dice({})).toEqual({ cosa: "arrivati a Marta Ferri, per marzo", dettaglio: "Confermato da Marta Ferri, al telefono, scritto da Sara Bianchi il 9 marzo" });
    expect(dice({ base: "estratto-conto", fonte: "estratto-conto", accreditato: "2027-03-05" }).dettaglio).toBe("Confermato da Sara Bianchi, visto l'estratto conto, accredito del 5 marzo, scritto il 9 marzo");
    expect(dice({ daEE: false, base: null, da: null }).dettaglio).toBe("Confermato da Marta Ferri il 9 marzo");
    expect(dice({ base: null }).dettaglio).toBe("Scritto da Sara Bianchi il 9 marzo");
    expect(dice({ come: "mandati", giorno: "2027-03-02", base: null })).toEqual({ cosa: "mandati da ƎE a Marta Ferri con bonifico il 2 marzo, per marzo", dettaglio: "Scritto da Sara Bianchi il 9 marzo" });
  });

  test("di un'altra casa si dice quale", () => {
    const altraCasa = { via: "Via del Pratello", civico: "3", interno: "2", comune: "Bologna" };
    const dice = (s: Partial<SoldiGiaScritti>) => soldiPerEE({ ...SCRITTO, da: "Sara Bianchi", altraCasa, ...s }, { aChi: "Marta Ferri", oggi: OGGI });
    expect(dice({})).toEqual({ cosa: "arrivati a Marta Ferri, per marzo", dettaglio: "Per Via del Pratello 3, int. 2, Bologna · confermato da Marta Ferri, al telefono, scritto da Sara Bianchi il 9 marzo" });
    expect(dice({ altraCasa: null }).dettaglio).toMatch(/^Confermato da Marta Ferri/);
  });

  test("tre mesi di fila si leggono come si dicono", () => {
    const mesi = ["2027-02-01", MARZO, APRILE];
    expect(soldiPerEE({ ...SCRITTO, mesi }, { aChi: "Marta Ferri", oggi: OGGI }).cosa).toBe("arrivati a Marta Ferri, per i mesi da febbraio ad aprile");
    expect(arrivoInParole({ ...SCRITTO, mesi, aChi: "Marta Ferri" }, { tu: false, suoi: false, oggi: OGGI })).toMatch(/^1\.275,00 € per i mesi da febbraio ad aprile arrivati a Marta Ferri: /);
    expect(soldiPerEE({ ...SCRITTO, mesi: ["2026-12-01", "2027-01-01"] }, { aChi: "Marta Ferri", oggi: OGGI }).cosa).toBe("arrivati a Marta Ferri, per dicembre 2026 e gennaio 2027");
  });

  test("una società che finisce con il punto non ne ha due", () => {
    expect(impedimentoInParole({ perche: "base" }, { aChi: "Glicini Immobiliare S.r.l.", quanto: "tutto" })).toBe("Scegli come sai che i soldi sono arrivati a Glicini Immobiliare S.r.l.");
    expect(impedimentoInParole({ perche: "base" }, { aChi: "Marta Ferri", quanto: "tutto" })).toBe("Scegli come sai che i soldi sono arrivati a Marta Ferri.");
  });

  test("i giorni della banca contano solo per i soldi di chi li ha ricevuti", () => {
    const con = { locazioneId: "l", mesi: [APRILE], importo: 1, oggi: "2027-05-20" };
    const uno = { ...SCRITTO, accreditato: "2027-03-05" };
    expect(forseGiaConfermati([uno], { ...con, accreditato: "2027-03-24" })).toHaveLength(1);
    expect(forseGiaConfermati([uno], { ...con, accreditato: "2027-03-25" })).toEqual([]);
    expect(forseGiaConfermati([uno], con)).toEqual([]);
    expect(forseGiaConfermati([{ ...uno, aLui: false }], { ...con, accreditato: "2027-03-05" })).toEqual([]);
    // Un bonifico mandato da ƎE ha il suo giorno, anche se è stato scritto molto dopo.
    const mandato: SoldiGiaScritti = { ...uno, come: "mandati", accreditato: null, giorno: "2027-03-05", scritto: "2027-03-28", importo: 1 };
    expect(forseGiaConfermati([mandato], { ...con, accreditato: "2027-03-24" })).toHaveLength(1);
    expect(forseGiaConfermati([mandato], { ...con, accreditato: "2027-03-25" })).toEqual([]);
  });

  test("dell'altro non si sa il giorno: con la stessa cifra si chiede se è stato scritto nel mese dopo l'accredito", () => {
    const con = { locazioneId: "l", mesi: [APRILE], importo: DOVUTO, oggi: "2027-05-20" };
    const uno = { ...SCRITTO, giorno: "2027-04-05", scritto: "2027-04-05" };
    const chiede = (accreditato: string, altro: Partial<SoldiGiaScritti> = {}, importo = DOVUTO) => forseGiaConfermati([{ ...uno, ...altro }], { ...con, importo, accreditato }).length === 1;
    expect(["2027-03-05", "2027-03-04", "2027-04-24", "2027-04-25"].map((giorno) => chiede(giorno))).toEqual([true, false, true, false]);
    // Un'altra cifra sono altri soldi; e se il giorno si sa, vale quello.
    expect(chiede("2027-03-10", {}, 1)).toBe(false);
    expect(chiede("2027-03-10", { accreditato: "2027-04-02" })).toBe(false);
    expect(chiede("2027-03-10", { aLui: false })).toBe(false);
  });
});
