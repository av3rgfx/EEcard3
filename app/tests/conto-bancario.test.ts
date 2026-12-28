import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { conLeCifre, ibanInventato } from "../prova/iban-inventati";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import { schedaDiAccesso, type Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { chiDeveRiavereIlFoglio, scriviIlConto, scriviIlContoDiEE, type ModuloDelConto } from "../src/lavoro/conto.server";
import { leggiIban } from "../src/lavoro/iban";
import { databaseVuoto } from "./aiuto";
import { cambiaDovePaga, casaN, creaCasa, GLICINI, idCon, personaN } from "./incassi";

// Il conto su cui si paga (pezzo 7, sessione 7d; PRODUCT.md §12, 26/12/2026; ticket
// .scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md, proposta 2): lo scrive solo un operatore, con la persona
// davanti, e dice con che cosa ha controllato nome e IBAN. Ogni cambio resta com'era, con data e autore. Quello di ƎE lo
// cambia solo il comando di chi mantiene Connetto, con la verifica scritta. Solo IBAN inventati, di una banca che non esiste.
const OGGI = "2027-02-03";
const DOMANI = "2027-02-04";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ELENA = "00000000-0000-4000-8000-000000000317";
const MARTA = "00000000-0000-4000-8000-000000000301";
const PAOLO = "00000000-0000-4000-8000-000000000302";
const ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ELISA = "00000000-0000-4000-8000-000000000836";
const ANDREA = idCon("ffff", 1);
const DI_MARTA = ibanInventato("MARTA 1");
const DI_MARTA_NUOVO = ibanInventato("MARTA 2");
const DELLA_GLICINI = ibanInventato("GLICINI 1");
const DI_EE = ibanInventato("EE 1");
const sbagliato = (iban: string) => iban.replace(/\d$/, (c) => String((Number(c) + 1) % 10));

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
const operatore = (id: string, nome: string, cognome: string, agenziaId = ID_AGENZIA): Operatore => ({ accountId: id, accountDiLavoroId: id, agenziaId, nome, cognome });
const sara = operatore(ID_SARA, "Sara", "Bianchi");
const elena = operatore(ID_ELENA, "Elena", "Riva");
const paola = operatore(ID_PAOLA, "Paola", "Neri", ALTRA_AGENZIA);

const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
type Conto = { id: string; iban: string; intestatario: string; numero: number; giorno: string; con: string | null; da: string | null; davanti: string | null; verifica: string | null; scritto_da: string | null };
const conti = (dove = "true") =>
  righe<Conto>(
    `select id, iban, intestatario, numero, giorno::text, verificato_con as con, da_lavoro_id as da, davanti_persona_id as davanti, verifica, scritto_da from conto_bancario where ${dove} order by numero`,
  );
const quaderno = () => righe<Record<string, unknown>>("select * from fatto order by il");
const rifiutata = async (istruzione: string, valori: unknown[] = []) => {
  try {
    await prova.pool.query(istruzione, valori);
  } catch (e) {
    return (e as { constraint?: string; message: string }).constraint ?? (e as Error).message;
  }
  return "accettata";
};
const contoDellaCasa = async (n: number, giorno = OGGI) => (await righe<{ iban: string | null }>("select (select k.iban from conto_bancario k where k.id = conto_della_casa($1, $2::date)) as iban", [casaN(n), giorno]))[0]?.iban;

const modulo = (m: Partial<ModuloDelConto> = {}): ModuloDelConto => ({ intestatario: "Marta Ferri", iban: DI_MARTA, verificatoCon: "foglio-della-banca", documento: true, davanti: MARTA, prima: "", ...m });
const scrivi = (m: Partial<ModuloDelConto> = {}, oggi = OGGI, chi = sara) => scriviIlConto(prova.db, chi, { personaId: MARTA }, modulo(m), oggi);
const scriviDellaGlicini = (m: Partial<ModuloDelConto> = {}, oggi = OGGI) =>
  scriviIlConto(prova.db, sara, { societaId: GLICINI }, modulo({ intestatario: "Glicini Immobiliare S.r.l.", iban: DELLA_GLICINI, davanti: ANDREA, ...m }), oggi);
const ultimoDi = async (persona = MARTA) => (await conti(`persona_id = '${persona}'`)).at(-1)?.id ?? "";

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(
    `insert into agenzia (id, nome) values ('${ALTRA_AGENZIA}', 'Altra agenzia');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ALTRA_AGENZIA}', 'Paola', 'Neri'), ('${ID_ELENA}', '${ID_AGENZIA}', 'Elena', 'Riva');
     insert into persona (id, agenzia_id, nome, cognome) values ('${ELISA}', '${ALTRA_AGENZIA}', 'Elisa', 'Moro'), ('${ANDREA}', '${ID_AGENZIA}', 'Andrea', 'Conti')`,
  );
});
// Quattro case di Marta, una per strada dei soldi e due dove si paga a lei, e una della Glicini, che Andrea rappresenta.
beforeEach(async () => {
  await prova.pool.query("truncate casa, proprieta, incarico, locazione, inquilino, societa, conto_bancario, fatto cascade");
  await creaCasa(prova.pool, 1, { dovePaga: "bonifico-proprietario" });
  await creaCasa(prova.pool, 2, { dovePaga: "bonifico-proprietario" });
  await creaCasa(prova.pool, 3, { dovePaga: "bonifico-ee" });
  await creaCasa(prova.pool, 4, { dovePaga: "agenzia" });
  await creaCasa(prova.pool, 5, { dovePaga: "bonifico-proprietario", dellaSocieta: true, proprietario: ANDREA });
});
afterAll(() => prova.chiudi());

describe("il database non accetta un conto senza le sue garanzie", () => {
  const inserisci = (campi: Record<string, unknown>) => {
    const tutti = { agenzia_id: ID_AGENZIA, persona_id: MARTA, numero: 1, intestatario: "Marta Ferri", iban: DI_MARTA, giorno: OGGI, verificato_con: "foglio-della-banca", davanti_persona_id: MARTA, da_lavoro_id: ID_SARA, ...campi };
    return rifiutata(`insert into conto_bancario (${Object.keys(tutti).join(", ")}) values (${Object.keys(tutti).map((_, n) => `$${String(n + 1)}`).join(", ")})`, Object.values(tutti));
  };

  test("una cifra sbagliata, un IBAN corto, in minuscolo o con gli spazi", async () => {
    for (const iban of [sbagliato(DI_MARTA), DI_MARTA.slice(0, -1), DI_MARTA.toLowerCase(), DI_MARTA.replace(/(.{4})/g, "$1 ").trim(), "", "IT"]) {
      expect(await inserisci({ iban }), iban).toBe("conto_bancario_iban");
    }
    expect(await inserisci({})).toBe("accettata");
  });

  test("le cifre di controllo tornano, ma non ha la forma di un IBAN italiano: un carattere in meno o in più, una lettera al posto di una cifra", async () => {
    for (const resto of ["X99999999990000000MART", "X999999999900000000MARTA", "X9999999O990000000MARTA", "9X999999999000000MARTA1"]) {
      const iban = conLeCifre(resto);
      expect(await inserisci({ iban }), iban).toBe("conto_bancario_iban");
      expect("errore" in leggiIban(iban), iban).toBe(true);
    }
  });

  test("un cambio con un giorno prima di quello che cambia", async () => {
    expect(await inserisci({})).toBe("accettata");
    expect(await inserisci({ numero: 2, iban: DI_MARTA_NUOVO, giorno: "2027-02-02" })).toBe("conto_bancario_valido");
    expect(await inserisci({ numero: 2, iban: DI_MARTA_NUOVO })).toBe("accettata");
  });

  test("la regola del database e quella della pagina dicono lo stesso", async () => {
    const provati = Array.from({ length: 60 }, (_, n) => ibanInventato(`CONTO ${String(n * 7919)}`)).flatMap((iban, n) => [iban, sbagliato(iban), `${iban.slice(0, n % 27)}7${iban.slice((n % 27) + 1)}`]);
    const [uno] = await righe<{ detti: boolean[] }>("select array_agg(iban_valido(x) order by posto) as detti from unnest($1::text[]) with ordinality u(x, posto)", [provati]);
    expect(uno?.detti).toEqual(provati.map((iban) => "iban" in leggiIban(iban)));
    expect((await righe<{ si: boolean }>("select iban_valido(null) as si"))[0]?.si).toBe(false);
  });

  test("senza la base della verifica: con che cosa, chi c'era davanti, chi l'ha scritto", async () => {
    for (const senza of ["verificato_con", "davanti_persona_id", "da_lavoro_id"]) expect(await inserisci({ [senza]: null }), senza).toBe("conto_bancario_verificato");
    expect(await inserisci({ verificato_con: "a voce" })).toBe("conto_bancario_verificato");
    expect(await inserisci({ davanti_persona_id: PAOLO })).toBe("conto_bancario_verificato");
    expect(await inserisci({ intestatario: "  " })).toBe("conto_bancario_intestatario");
    expect(await inserisci({ societa_id: GLICINI })).toBe("conto_bancario_verificato");
    expect(await conti()).toEqual([]);
  });

  test("quello di ƎE senza la verifica scritta, o senza chi l'ha fatta", async () => {
    const diEE = { persona_id: null, verificato_con: null, davanti_persona_id: null, da_lavoro_id: null, intestatario: "ƎE", iban: DI_EE, verifica: "Contratto del conto del 2 febbraio 2027", scritto_da: "Franco Sole" };
    for (const senza of ["verifica", "scritto_da"]) {
      expect(await inserisci({ ...diEE, [senza]: null }), senza).toBe("conto_bancario_verificato");
      expect(await inserisci({ ...diEE, [senza]: "   " }), senza).toBe("conto_bancario_verificato");
    }
    expect(await inserisci({ ...diEE, da_lavoro_id: ID_SARA })).toBe("conto_bancario_verificato");
    expect(await inserisci({ ...diEE })).toBe("accettata");
  });

  test("di una società, senza chi la rappresenta quel giorno", async () => {
    const suo = { persona_id: null, societa_id: GLICINI, intestatario: "Glicini Immobiliare S.r.l.", iban: DELLA_GLICINI };
    expect(await inserisci({ ...suo, davanti_persona_id: MARTA })).toBe("conto_bancario_valido");
    await prova.pool.query("update rappresentante set al = '2027-02-02' where societa_id = $1", [GLICINI]);
    expect(await inserisci({ ...suo, davanti_persona_id: ANDREA })).toBe("conto_bancario_valido");
    expect(await inserisci({ ...suo, davanti_persona_id: ANDREA, giorno: "2027-02-02" })).toBe("accettata");
  });

  test("di un'altra agenzia, due volte lo stesso posto, cambiato o cancellato", async () => {
    expect(await inserisci({ persona_id: ELISA, davanti_persona_id: ELISA })).toBe("conto_bancario_persona_della_stessa_agenzia");
    expect(await inserisci({})).toBe("accettata");
    expect(await inserisci({ iban: DI_MARTA_NUOVO })).toBe("conto_bancario_uno_per_volta");
    expect(await rifiutata("update conto_bancario set iban = $1", [DI_MARTA_NUOVO])).toBe("conto_bancario_conservata");
    expect(await rifiutata("update conto_bancario set verificato_con = 'app-della-banca'")).toBe("conto_bancario_conservata");
    expect(await rifiutata("delete from conto_bancario")).toBe("conto_bancario_conservata");
  });
});

describe("Sara scrive l'IBAN di Marta, con lei davanti", () => {
  test("resta con chi, quando e con che cosa l'ha controllato; nel quaderno mai l'IBAN", async () => {
    expect(await scrivi({ iban: ` ${DI_MARTA.replace(/(.{4})/g, "$1 ").toLowerCase()}`, intestatario: "  Marta   Ferri " })).toEqual({ esito: "scritto" });
    expect(await conti()).toEqual([expect.objectContaining({ iban: DI_MARTA, intestatario: "Marta Ferri", numero: 1, giorno: OGGI, con: "foglio-della-banca", da: ID_SARA, davanti: MARTA })]);
    const [fatto, ...altri] = await quaderno();
    expect(altri).toEqual([]);
    expect(fatto).toMatchObject({ voce: "adesione-e-documento", tipo: "conto-scritto", fonte: "banco", da_lavoro_id: ID_SARA, persona_id: MARTA, prima: null, dopo: null, nota: null });
    // Senza gli identificativi, che sono a caso: «9999» può esserci da sé.
    expect(JSON.stringify(fatto).replaceAll(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, "")).not.toMatch(/IT\d\d|9999/);
  });

  test("con una cifra sbagliata non si salva, e si dice che cosa non va", async () => {
    expect(await scrivi({ iban: sbagliato(DI_MARTA) })).toEqual({ esito: "errori", errori: { iban: { errore: "controllo" } } });
    expect(await scrivi({ iban: "", intestatario: " " })).toEqual({ esito: "errori", errori: { iban: { errore: "manca" }, intestatario: "manca" } });
    expect(await conti()).toEqual([]);
    expect(await quaderno()).toEqual([]);
  });

  // PostgreSQL conta una faccina come un carattere, il browser come due: passava dalla pagina, e il database nel suo registro degli
  // errori scriveva la riga intera, con l'IBAN.
  test("un intestatario di un carattere solo lo ferma la pagina, anche se è una faccina; i caratteri si contano come nel database", async () => {
    for (const intestatario of ["M", "🏠", " 🏠 "]) expect(await scrivi({ intestatario })).toEqual({ esito: "errori", errori: { intestatario: "manca" } });
    expect(await scrivi({ intestatario: "🏠".repeat(101) })).toEqual({ esito: "errori", errori: { intestatario: "lungo" } });
    expect(await conti()).toEqual([]);
    expect(await scrivi({ intestatario: "🏠".repeat(100) })).toEqual({ esito: "scritto" });
  });

  test("senza dire con che cosa l'ha controllato, o senza il documento, non si salva", async () => {
    expect(await scrivi({ verificatoCon: "" })).toEqual({ esito: "errori", errori: { verificatoCon: "manca" } });
    expect(await scrivi({ verificatoCon: "a voce" })).toEqual({ esito: "errori", errori: { verificatoCon: "manca" } });
    expect(await scrivi({ documento: false })).toEqual({ esito: "errori", errori: { documento: "manca" } });
    expect(await conti()).toEqual([]);
  });

  test("un cambio non cancella quello di prima: restano tutti e due, con data e autore", async () => {
    await scrivi();
    const prima = await ultimoDi();
    expect(await scrivi({ iban: DI_MARTA_NUOVO, verificatoCon: "app-della-banca", prima }, DOMANI, elena)).toEqual({ esito: "cambiato" });
    expect(await conti()).toEqual([
      expect.objectContaining({ iban: DI_MARTA, numero: 1, giorno: OGGI, da: ID_SARA }),
      expect.objectContaining({ iban: DI_MARTA_NUOVO, numero: 2, giorno: DOMANI, da: ID_ELENA, con: "app-della-banca" }),
    ]);
    expect((await quaderno()).map((f) => f.tipo)).toEqual(["conto-scritto", "conto-cambiato"]);
    expect(await contoDellaCasa(1)).toBe(DI_MARTA_NUOVO);
    // Nella pagina di Marta quello di adesso è intero; di quello di prima solo il finale, così nessuno lo copia.
    const scheda = await schedaDiAccesso(prova.db, sara, MARTA, { oggi: DOMANI });
    expect(scheda?.conto).toMatchObject({ adesso: { iban: DI_MARTA_NUOVO, da: "Elena Riva" }, prima: [{ finale: DI_MARTA.slice(-4), da: "Sara Bianchi" }] });
    expect(JSON.stringify(scheda)).not.toContain(DI_MARTA.slice(-16));
  });

  test("lo stesso conto riscritto uguale non è un cambio; con un altro intestatario sì", async () => {
    await scrivi();
    const prima = await ultimoDi();
    expect(await scrivi({ prima }, DOMANI)).toEqual({ esito: "uguale" });
    expect(await conti()).toHaveLength(1);
    expect(await scrivi({ prima, intestatario: "Ferri Marta e Gentile Paolo" }, DOMANI)).toEqual({ esito: "cambiato" });
    expect(await conti()).toHaveLength(2);
  });

  test("Elena, con il foglio aperto da prima, non cancella senza saperlo quello che ha appena scritto Sara", async () => {
    await scrivi();
    expect(await scrivi({ iban: DI_MARTA_NUOVO }, OGGI, elena)).toEqual({ esito: "cambiato-intanto" });
    expect(await conti()).toHaveLength(1);
  });

  // La risposta si è persa e si preme di nuovo, o il modulo arriva due volte: il conto è salvato, e lo si dice, con chi va avvisato (sessione 7m).
  test("lo stesso invio due volte, di fila o insieme: è salvato una volta sola, e tutte e due le risposte lo dicono", async () => {
    expect((await Promise.all([scrivi(), scrivi(), scrivi()])).map((e) => e.esito)).toEqual(["scritto", "scritto", "scritto"]);
    expect([(await conti()).length, (await quaderno()).length]).toEqual([1, 1]);
    const prima = await ultimoDi();
    const cambio = () => scrivi({ prima, iban: DI_MARTA_NUOVO }, DOMANI);
    expect(await cambio()).toEqual({ esito: "cambiato" });
    expect(await cambio()).toEqual({ esito: "cambiato" });
    expect([(await conti()).length, (await quaderno()).length]).toEqual([2, 2]);
    // Ma non se manca qualcosa, se intanto ne è passato un altro, o se il conto è tornato quello dopo due cambi: allora prima lo si rilegge.
    expect(await scrivi({ prima, iban: DI_MARTA_NUOVO, documento: false }, DOMANI)).toEqual({ esito: "cambiato-intanto" });
    expect(await scrivi({ prima, iban: DI_MARTA_NUOVO, intestatario: "Marta e Paolo" }, DOMANI)).toEqual({ esito: "cambiato-intanto" });
    expect(await scrivi({ prima: await ultimoDi(), iban: ibanInventato("MARTA 3") }, DOMANI)).toEqual({ esito: "cambiato" });
    expect(await scrivi({ prima: await ultimoDi(), iban: DI_MARTA_NUOVO }, DOMANI)).toEqual({ esito: "cambiato" });
    expect(await cambio()).toEqual({ esito: "cambiato-intanto" });
    expect([(await conti()).length, (await quaderno()).length]).toEqual([4, 4]);
  });

  test("tutte e due nello stesso istante: ne passa una sola", async () => {
    const esiti = await Promise.all([scrivi(), scrivi({ iban: DI_MARTA_NUOVO }, OGGI, elena), scrivi({ iban: ibanInventato("MARTA 3") })]);
    expect(esiti.map((e) => e.esito).sort()).toEqual(["cambiato-intanto", "cambiato-intanto", "scritto"]);
    expect(await conti()).toHaveLength(1);
    expect(await quaderno()).toHaveLength(1);
  });

  test("chi scrive aspetta chi sta già scrivendo per la stessa persona, e poi legge il suo conto", async () => {
    const altra = await prova.pool.connect();
    try {
      await altra.query("begin");
      await altra.query("select from persona where id = $1 for no key update", [MARTA]);
      const mia = scrivi({ iban: DI_MARTA_NUOVO });
      await expect.poll(async () => (await righe<{ n: number }>("select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'"))[0]?.n).toBe(1);
      await altra.query(
        "insert into conto_bancario (agenzia_id, persona_id, numero, intestatario, iban, giorno, verificato_con, davanti_persona_id, da_lavoro_id) values ($1, $2, 1, 'Marta Ferri', $3, $4, 'app-della-banca', $2, $5)",
        [ID_AGENZIA, MARTA, DI_MARTA, OGGI, ID_SARA],
      );
      await altra.query("commit");
      expect(await mia).toEqual({ esito: "cambiato-intanto" });
    } finally {
      altra.release();
    }
    expect((await conti()).map((c) => c.iban)).toEqual([DI_MARTA]);
  });

  test("solo per chi riceve i soldi di una casa, e solo dalla sua agenzia", async () => {
    // Paolo non è la persona indicata in nessun incarico, e chi abita non riceve niente: l'IBAN non serve, e non si tiene.
    for (const personaId of [PAOLO, personaN(1)]) {
      expect(await scriviIlConto(prova.db, sara, { personaId }, modulo({ davanti: personaId }), OGGI)).toEqual({ esito: "non-indicata" });
    }
    expect(await scrivi({}, OGGI, paola)).toEqual({ esito: "non-trovata" });
    expect(await scriviIlConto(prova.db, sara, { personaId: "boh" }, modulo(), OGGI)).toEqual({ esito: "non-trovata" });
    expect(await conti()).toEqual([]);
  });

  test("chi ha venduto non riceve più niente, anche se il suo nome è ancora nell'incarico; fino al giorno della vendita sì", async () => {
    await prova.pool.query("update proprieta set al = $1 where persona_id = $2", [OGGI, MARTA]);
    expect(await scrivi()).toEqual({ esito: "scritto" });
    expect(await scrivi({ iban: DI_MARTA_NUOVO, prima: await ultimoDi() }, "2027-02-04")).toEqual({ esito: "non-indicata" });
    expect((await conti()).map((c) => c.iban)).toEqual([DI_MARTA]);
  });

  test("qualunque sia la strada dei soldi: anche se si paga in agenzia o a ƎE", async () => {
    await prova.pool.query("truncate casa, proprieta, incarico, locazione, inquilino cascade");
    await creaCasa(prova.pool, 3, { dovePaga: "bonifico-ee" });
    expect(await scrivi()).toEqual({ esito: "scritto" });
    // Chi abita lì paga sul conto di ƎE, non sul suo.
    expect(await contoDellaCasa(3)).toBeNull();
  });
});

describe("il conto di una società", () => {
  test("viene chi la rappresenta oggi, e resta scritto chi era", async () => {
    expect(await scriviDellaGlicini()).toEqual({ esito: "scritto" });
    expect(await conti()).toEqual([expect.objectContaining({ iban: DELLA_GLICINI, davanti: ANDREA, da: ID_SARA })]);
    expect((await quaderno())[0]).toMatchObject({ voce: "dati-della-societa", tipo: "conto-scritto", societa_id: GLICINI, persona_id: null, prima: null, dopo: null });
    expect(await contoDellaCasa(5)).toBe(DELLA_GLICINI);
  });

  test("chi la rappresentava prima no, e senza un rappresentante non si scrive", async () => {
    expect(await scriviDellaGlicini({ davanti: MARTA })).toEqual({ esito: "cambiato-intanto" });
    await prova.pool.query("update rappresentante set al = '2027-02-02' where societa_id = $1", [GLICINI]);
    expect(await scriviDellaGlicini()).toEqual({ esito: "senza-rappresentante" });
    expect(await conti()).toEqual([]);
  });
});

describe("dove paga chi abita", () => {
  test("ognuno sul conto che dice il suo incarico, e in agenzia su nessuno", async () => {
    await scrivi();
    await scriviDellaGlicini();
    await scriviIlContoDiEE(prova.db, { agenzia: "ƎE", intestatario: "ƎE Gestioni", iban: DI_EE, verifica: "Contratto del conto letto in banca", chi: "Franco Sole" }, OGGI);
    expect(await Promise.all([1, 2, 3, 4, 5].map((n) => contoDellaCasa(n)))).toEqual([DI_MARTA, DI_MARTA, DI_EE, null, DELLA_GLICINI]);
  });

  test("cambia la persona indicata, e quello di prima non si mostra più", async () => {
    await scrivi();
    await prova.pool.query("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(1), PAOLO, ID_AGENZIA]);
    await cambiaDovePaga(prova.pool, 1, "bonifico-proprietario", OGGI, PAOLO);
    expect(await contoDellaCasa(1)).toBeNull();
    expect(await contoDellaCasa(2)).toBe(DI_MARTA);
  });

  test("chi ha venduto non riceve più i soldi di quella casa, anche se l'incarico non è ancora cambiato", async () => {
    await scrivi();
    await prova.pool.query("update proprieta set al = '2027-02-02' where casa_id = $1", [casaN(1)]);
    expect(await contoDellaCasa(1, "2027-02-02")).toBe(DI_MARTA);
    expect(await contoDellaCasa(1)).toBeNull();
  });
});

describe("il conto di ƎE, dal comando", () => {
  const diEE = { agenzia: "ƎE", intestatario: "ƎE Gestioni S.r.l.", iban: DI_EE, verifica: "Contratto del conto, letto con la banca il 2 febbraio", chi: "Franco Sole" };
  const scriviDiEE = (m: Partial<typeof diEE> = {}, oggi = OGGI) => scriviIlContoDiEE(prova.db, { ...diEE, ...m }, oggi);

  test("resta con data, autore e verifica scritta; il cambio lascia quello di prima", async () => {
    expect(await scriviDiEE()).toMatchObject({ esito: "scritto" });
    expect(await scriviDiEE({ iban: ibanInventato("EE 2") }, DOMANI)).toMatchObject({ esito: "cambiato" });
    expect(await conti()).toEqual([
      expect.objectContaining({ iban: DI_EE, numero: 1, giorno: OGGI, verifica: diEE.verifica, scritto_da: "Franco Sole", da: null, davanti: null, con: null }),
      expect.objectContaining({ iban: ibanInventato("EE 2"), numero: 2, giorno: DOMANI }),
    ]);
    expect(await scriviDiEE({ iban: ibanInventato("EE 2") }, DOMANI)).toMatchObject({ esito: "uguale" });
  });

  test("senza la verifica scritta, senza chi l'ha fatta o con una cifra sbagliata non salva", async () => {
    expect(await scriviDiEE({ verifica: "  " })).toMatchObject({ esito: "errori", errori: { verifica: "manca" } });
    expect(await scriviDiEE({ chi: "" })).toMatchObject({ esito: "errori", errori: { chi: "manca" } });
    expect(await scriviDiEE({ iban: sbagliato(DI_EE) })).toMatchObject({ esito: "errori", errori: { iban: { errore: "controllo" } } });
    expect(await conti()).toEqual([]);
  });

  test("con due agenzie bisogna dire quale; quella scritta male non si trova", async () => {
    expect(await scriviDiEE()).toMatchObject({ esito: "scritto" });
    await creaCasa(prova.pool, 9, { dovePaga: "bonifico-ee", agenzia: ALTRA_AGENZIA, proprietario: ELISA, daLavoro: ID_PAOLA });
    for (const agenzia of ["Boh", ""]) expect(await scriviDiEE({ agenzia })).toMatchObject({ esito: "quale-agenzia", nomi: ["Altra agenzia", "ƎE"] });
    expect(await scriviDiEE({ agenzia: "Altra agenzia", iban: ibanInventato("ALTRA 1") })).toMatchObject({ esito: "scritto" });
    expect(await contoDellaCasa(3)).toBe(DI_EE);
    expect(await contoDellaCasa(9)).toBe(ibanInventato("ALTRA 1"));
  });

  test("dice a quali case va ridato il foglio", async () => {
    await scriviDiEE();
    const [suo] = await conti();
    expect(await chiDeveRiavereIlFoglio(prova.db, suo?.id ?? "", OGGI)).toEqual([{ casaId: casaN(3), indirizzo: "Via del Pratello 3, int. 2, Bologna", inquilini: ["Chiara Monti"], societa: [] }]);
  });
});

