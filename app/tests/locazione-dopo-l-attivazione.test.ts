import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import { creaAccesso, type Accesso } from "../src/accesso/auth.server";
import type { Operatore } from "../src/accesso/banco.server";
import { chiediCodice, entra } from "../src/accesso/entrata.server";
import { applicaMigrazioni } from "../src/db.server";
import { aggiungiAllaCasa, salvaLocazione, schedaDellaCasa } from "../src/lavoro/case.server";
import { messaggiFinti } from "../src/messaggi.server";
import { databaseVuoto } from "./aiuto";

// I dati della locazione che mancano si completano anche a casa attiva (pezzo 4, sessione 4d; decisione dell'utente del
// 21/12/2026, PRODUCT.md §12): si riempie solo ciò che è «da inserire», con il fatto nel quaderno; quello che è già
// scritto non cambia, nemmeno con un modulo fatto a mano o da due operatori insieme. L'ingresso di un inquilino scritto
// dopo gli apre la casa da quel giorno. Solo dati inventati: Via del Pratello 12, int. 2, già attiva, con Chiara Monti.

const ORIGINE = "http://localhost:5173";
const OGGI = "2027-01-28";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_PAOLO = "00000000-0000-4000-8000-000000000302";
const ID_GIORGIO = "00000000-0000-4000-8000-000000000306";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_CHIARA = "00000000-0000-4000-8000-0000000003c1";
const CHIARA = "chiara.monti@esempio.it";
const CASA = "00000000-0000-4000-8000-0000000001c1";
const LOCAZIONE = "00000000-0000-4000-8000-0000000002c1";

type Pagina = { loader: (a: { request: Request; params: Record<string, string>; context: unknown }) => Promise<unknown> };

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let accesso: Accesso;
let sara: Operatore;
let paola: Operatore;
let paginaDellaCasa: Pagina;
let casaDaVicino: Pagina;

const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
const il = (giorno: string) => vi.setSystemTime(new Date(`${giorno}T09:00:00Z`));
const fatti = async () => Number((await righe<{ n: string }>("select count(*) as n from fatto where tipo = 'locazione-salvata' and locazione_id = $1", [LOCAZIONE]))[0]?.n);
const locazione = async () =>
  (await righe<Record<string, unknown>>("select dal::text, tipo_di_contratto as tipo, stipula::text, durata_mesi as durata, canone, oneri, giorno_di_scadenza as giorno, registro, registrazione, istat, deposito, deposito_presso as presso, assicurazione, assicurazione_mese as mese from locazione where id = $1", [LOCAZIONE]))[0];
const ingresso = async () => (await righe<{ dal: string | null }>("select dal::text from inquilino where locazione_id = $1 and persona_id = $2", [LOCAZIONE, ID_CHIARA]))[0]?.dal;
const regime = async (persona: string) => (await righe<{ r: string | null }>("select regime_fiscale as r from proprieta where casa_id = $1 and persona_id = $2", [CASA, persona]))[0]?.r;
const salva = (campi: Record<string, string>, chi = sara) => salvaLocazione(prova.db, chi, CASA, campi, OGGI);

async function operatore(idDiLavoro: string): Promise<Operatore> {
  const [chi] = await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDiLavoro],
  );
  if (!chi) throw new Error(`nessun operatore ${idDiLavoro}`);
  return chi;
}

// Quello che risponde la pagina della casa a chi è entrato con il codice.
async function dispositivo(email: string) {
  await prova.pool.query("delete from limite_di_accesso; delete from limite_richieste");
  const domanda = new Request(`${ORIGINE}/entra`, { method: "POST", headers: { origin: ORIGINE, "user-agent": "Prova" } });
  expect((await chiediCodice(accesso, domanda, email)).esito).toBe("inviato");
  const codice = /\b(\d{6})\b/.exec(messaggiFinti().findLast((m) => m.a === email && m.tipo === "codice")?.testo ?? "")?.[1] ?? "";
  const esito = await entra(accesso, domanda, email, codice);
  if (esito.esito !== "entrato") throw new Error(`${email}: ${esito.esito}`);
  const cookie = esito.intestazioni.getSetCookie().map((c) => c.split(";")[0] ?? "").join("; ");
  const chiede = async (pagina: Pagina, percorso: string, params: Record<string, string>) => {
    try {
      const dati = await pagina.loader({ request: new Request(`${ORIGINE}${percorso}`, { headers: { cookie } }), params, context: {} });
      return { stato: 200, testo: JSON.stringify(dati) };
    } catch (lanciato) {
      if (!(lanciato instanceof Response)) throw lanciato;
      return { stato: lanciato.status, testo: "" };
    }
  };
  return { leCase: () => chiede(paginaDellaCasa, "/casa", {}), laCasa: () => chiede(casaDaVicino, `/casa/${CASA}`, { casa: CASA }) };
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  il(OGGI);
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(
    `insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri');
     insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true);
     insert into persona (id, agenzia_id, nome, cognome) values ('${ID_CHIARA}', '${ID_AGENZIA}', 'Chiara', 'Monti');
     insert into account (tipo, persona_id, email, email_verificata, benvenuto_visto_il) values ('cliente', '${ID_CHIARA}', '${CHIARA}', true, now());
     insert into casa (id, agenzia_id, via, civico, interno, comune, attiva_dal) values ('${CASA}', '${ID_AGENZIA}', 'Via del Pratello', '12', '2', 'Bologna', '2027-01-22');
     insert into proprieta (casa_id, persona_id, agenzia_id, dal, regime_fiscale) values
       ('${CASA}', '${ID_MARTA}', '${ID_AGENZIA}', '2027-01-11', null), ('${CASA}', '${ID_PAOLO}', '${ID_AGENZIA}', '2027-01-11', 'ordinario');`,
  );
  sara = await operatore(ID_SARA);
  paola = await operatore(ID_PAOLA);
  process.env.DATABASE_URL = prova.url;
  accesso = creaAccesso(prova.db);
  paginaDellaCasa = (await import("../src/routes/casa")) as unknown as Pagina;
  casaDaVicino = (await import("../src/routes/casa-da-vicino")) as unknown as Pagina;
});
// Ogni prova parte dalla casa attivata con i soli dati del canone, senza gli altri e senza l'ingresso di Chiara.
beforeEach(async () => {
  il(OGGI);
  await prova.pool.query("alter table fatto disable trigger user");
  await prova.pool.query(`delete from fatto where locazione_id = '${LOCAZIONE}'`);
  await prova.pool.query("alter table fatto enable trigger user");
  await prova.pool.query(
    `delete from inquilino where locazione_id = '${LOCAZIONE}';
     delete from locazione where id = '${LOCAZIONE}';
     insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ('${LOCAZIONE}', '${CASA}', '${ID_AGENZIA}', '2027-02-01', 85000, 6000, 5);
     insert into inquilino (locazione_id, persona_id, agenzia_id) values ('${LOCAZIONE}', '${ID_CHIARA}', '${ID_AGENZIA}');
     update proprieta set regime_fiscale = null where casa_id = '${CASA}' and persona_id = '${ID_MARTA}';`,
  );
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("a casa attiva si riempie solo ciò che manca", () => {
  test("gli estremi della registrazione il giorno dopo: si scrivono, con un fatto nel quaderno di Sara", async () => {
    const prima = await locazione();
    expect(await salva({ registrazione: " TK3L  12345 " })).toEqual({ esito: "completata", scritto: true, giaScritto: false });
    expect(await locazione()).toEqual({ ...prima, registrazione: "TK3L 12345" });
    expect(await righe("select voce, tipo, fonte, da_lavoro_id as da from fatto where locazione_id = $1", [LOCAZIONE])).toEqual([
      { voce: "contratto", tipo: "locazione-salvata", fonte: "banco", da: ID_SARA },
    ]);
    expect((await schedaDellaCasa(prova.db, sara, CASA, OGGI))?.mancanti).not.toContain("registrazione");
  });

  test("tutto quello che manca in una volta, un fatto solo; poi non c'è più niente da inserire", async () => {
    const esito = await salva({
      tipo: "4+4",
      stipula: "20/01/2027",
      durata: "4 anni",
      registro: "annuale",
      registrazione: "TK3L 12345",
      istat: "75",
      deposito: "1.700",
      depositoPresso: "proprietario",
      [`regime-${ID_MARTA}`]: "cedolare",
      [`ingresso-${ID_CHIARA}`]: "2027-02-01",
    });
    expect(esito).toEqual({ esito: "completata", scritto: true, giaScritto: false });
    expect(await locazione()).toEqual({
      dal: "2027-02-01", tipo: "4+4", stipula: "2027-01-20", durata: 48, canone: 85_000, oneri: 6_000, giorno: 5, registro: "annuale",
      registrazione: "TK3L 12345", istat: 75, deposito: 170_000, presso: "proprietario", assicurazione: null, mese: null,
    });
    expect([await regime(ID_MARTA), await ingresso(), await fatti()]).toEqual(["cedolare", "2027-02-01", 1]);
    expect((await schedaDellaCasa(prova.db, sara, CASA, OGGI))?.mancanti).toEqual([]);
  });

  test("un modulo lasciato vuoto non scrive niente, e un campo vuoto non cancella", async () => {
    const prima = await locazione();
    expect(await salva({ canone: "", oneri: "", decorrenza: "", registrazione: "", [`regime-${ID_PAOLO}`]: "" })).toEqual({ esito: "completata", scritto: false, giaScritto: false });
    expect([await locazione(), await regime(ID_PAOLO), await fatti()]).toEqual([prima, "ordinario", 0]);
  });

  test("un modulo fatto a mano non cambia ciò che è già scritto, e lo dice; il campo vuoto accanto si riempie", async () => {
    const aMano = { canone: "1", oneri: "0", decorrenza: "2026-01-01", giornoDiScadenza: "28", [`regime-${ID_PAOLO}`]: "cedolare" };
    const prima = await locazione();
    expect(await salva(aMano)).toEqual({ esito: "completata", scritto: false, giaScritto: true });
    expect([await locazione(), await regime(ID_PAOLO), await fatti()]).toEqual([prima, "ordinario", 0]);
    expect(await salva({ ...aMano, istat: "100" })).toEqual({ esito: "completata", scritto: true, giaScritto: true });
    expect([await locazione(), await fatti()]).toEqual([{ ...prima, istat: 100 }, 1]);
    // Nemmeno una seconda volta: ciò che si è appena scritto è scritto. Lo stesso valore non è un cambio.
    expect(await salva({ istat: "75" })).toEqual({ esito: "completata", scritto: false, giaScritto: true });
    expect(await salva({ istat: "100" })).toEqual({ esito: "completata", scritto: false, giaScritto: false });
    expect([(await locazione())?.istat, await fatti()]).toEqual([100, 1]);
  });

  test("due operatori insieme: ogni campo tiene un valore solo, del primo, e chi arriva dopo lo sa", async () => {
    for (let giro = 0; giro < 5; giro += 1) {
      await prova.pool.query("update locazione set registrazione = null, stipula = null, deposito = null where id = $1", [LOCAZIONE]);
      await prova.pool.query("update inquilino set dal = null where locazione_id = $1", [LOCAZIONE]);
      const [uno, due] = await Promise.all([
        salva({ registrazione: "UNO", deposito: "1000", [`ingresso-${ID_CHIARA}`]: "2027-02-01" }),
        salva({ registrazione: "DUE", stipula: "2027-01-20", [`ingresso-${ID_CHIARA}`]: "2027-02-10" }),
      ]);
      const dopo = await locazione();
      const primo = dopo?.registrazione === "UNO";
      expect(["UNO", "DUE"]).toContain(dopo?.registrazione);
      expect(await ingresso()).toBe(primo ? "2027-02-01" : "2027-02-10");
      expect([dopo?.deposito, dopo?.stipula]).toEqual([100_000, "2027-01-20"]);
      expect(primo ? [uno, due] : [due, uno]).toEqual([
        { esito: "completata", scritto: true, giaScritto: false },
        { esito: "completata", scritto: true, giaScritto: true },
      ]);
    }
  });

  test("i controlli guardano ciò che è già scritto: ingresso e decorrenza, deposito e presso chi sta", async () => {
    const chiave = `ingresso-${ID_CHIARA}`;
    expect(await salva({ [chiave]: "2027-01-31" })).toEqual({ esito: "errori", errori: { [chiave]: "prima-della-decorrenza" } });
    expect(await salva({ depositoPresso: "agenzia" })).toEqual({ esito: "errori", errori: { depositoPresso: "senza-importo" } });
    expect(await salva({ registrazione: "TK3L", istat: "molto" })).toEqual({ esito: "errori", errori: { istat: "non-valido" } });
    expect([(await locazione())?.registrazione, await ingresso(), await fatti()]).toEqual([null, null, 0]);
    // Il deposito scritto prima, e dopo presso chi sta.
    await salva({ deposito: "1700" });
    expect(await salva({ depositoPresso: "agenzia" })).toMatchObject({ scritto: true });
    expect(await locazione()).toMatchObject({ deposito: 170_000, presso: "agenzia" });
    // L'errore in un campo già scritto, che nel modulo non c'è, non conta.
    expect(await salva({ canone: "tanto", durata: "4" })).toMatchObject({ esito: "completata", scritto: true });
  });

  // Fino alla 4d a casa attiva «nessuno» restava per sempre: Sara simulata aveva il contratto con 96 € all'anno e non
  // trovava dove scriverli (sessione 4e).
  test("il rimborso dell'assicurazione si aggiunge anche a casa attiva, senza mancare a chi non ce l'ha; poi resta", async () => {
    expect((await schedaDellaCasa(prova.db, sara, CASA, OGGI))?.mancanti).not.toContain("assicurazione");
    // Il mese vuole il suo importo, e un importo a zero non è un rimborso.
    expect(await salva({ assicurazioneMese: "3" })).toEqual({ esito: "errori", errori: { assicurazioneMese: "senza-importo" } });
    expect(await salva({ assicurazione: "0" })).toEqual({ esito: "errori", errori: { assicurazione: "non-valido" } });
    expect(await salva({ assicurazione: "96", assicurazioneMese: "3" })).toEqual({ esito: "completata", scritto: true, giaScritto: false });
    expect(await locazione()).toMatchObject({ assicurazione: 9_600, mese: 3 });
    expect(await salva({ assicurazione: "120", assicurazioneMese: "4" })).toEqual({ esito: "completata", scritto: false, giaScritto: true });
    expect(await locazione()).toMatchObject({ assicurazione: 9_600, mese: 3 });
  });

  test("del rimborso dell'assicurazione scritto senza il mese, il mese manca e si scrive", async () => {
    expect(await salva({ assicurazione: "120" })).toMatchObject({ scritto: true });
    expect((await schedaDellaCasa(prova.db, sara, CASA, OGGI))?.mancanti).toContain("assicurazioneMese");
    expect(await salva({ assicurazioneMese: "3" })).toMatchObject({ scritto: true, giaScritto: false });
    expect(await locazione()).toMatchObject({ assicurazione: 12_000, mese: 3 });
  });

  test("le persone restano ferme, e senza una locazione in corso non ne nasce una nuova", async () => {
    expect(await aggiungiAllaCasa(prova.db, sara, CASA, { ruolo: "inquilino", personaId: ID_GIORGIO }, OGGI)).toEqual({ esito: "casa-attiva" });
    // Chi non è fra gli inquilini o i proprietari di questa casa non si tocca.
    expect(await salva({ [`ingresso-${ID_GIORGIO}`]: "2027-02-01", [`regime-${ID_GIORGIO}`]: "cedolare" })).toMatchObject({ scritto: false });
    await prova.pool.query("delete from inquilino where locazione_id = $1", [LOCAZIONE]);
    await prova.pool.query("delete from locazione where id = $1", [LOCAZIONE]);
    expect(await salva({ canone: "900", decorrenza: "2027-03-01" })).toEqual({ esito: "casa-attiva" });
    expect(await righe("select 1 from locazione where casa_id = $1", [CASA])).toEqual([]);
  });

  test("Paola, di un'altra agenzia, non trova la casa e non scrive niente", async () => {
    expect(await salva({ registrazione: "MIA", [`ingresso-${ID_CHIARA}`]: "2027-02-01" }, paola)).toEqual({ esito: "non-trovata" });
    expect([(await locazione())?.registrazione, await ingresso(), await fatti()]).toEqual([null, null, 0]);
  });

  test("la casa si attiva mentre si scrive la locazione: resta ciò che c'era, e il resto si aggiunge", async () => {
    // Non ancora attiva: da un giorno che deve venire (senza le firme il database non la lascerebbe riattivare).
    await prova.pool.query("update casa set attiva_dal = '2027-03-01' where id = $1", [CASA]);
    const chiude = await prova.pool.connect();
    try {
      // Un'altra transazione la sta attivando: tiene la riga della casa, come fa chi firma per ultimo.
      await chiude.query("begin");
      await chiude.query("update casa set attiva_dal = '2027-01-28' where id = $1", [CASA]);
      const insieme = salva({ decorrenza: "2027-02-01", canone: "900", oneri: "60", giornoDiScadenza: "5", registrazione: "TK3L" });
      await new Promise((pronto) => setTimeout(pronto, 150));
      await chiude.query("commit");
      expect(await insieme).toEqual({ esito: "completata", scritto: true, giaScritto: true });
    } finally {
      chiude.release();
      await prova.pool.query("update casa set attiva_dal = '2027-01-22' where id = $1", [CASA]);
    }
    expect(await locazione()).toMatchObject({ canone: 85_000, registrazione: "TK3L" });
  });
});

describe("l'ingresso scritto dopo apre la casa dal giorno giusto", () => {
  test("Chiara: senza ingresso niente; scritto, il giorno prima solo la data; dal 1° febbraio la casa", async () => {
    const senza = await dispositivo(CHIARA);
    expect((await senza.leCase()).testo).not.toMatch(/Pratello/);
    expect((await senza.laCasa()).stato).toBe(404);

    expect(await salva({ [`ingresso-${ID_CHIARA}`]: "2027-02-01" })).toMatchObject({ scritto: true });
    il("2027-01-31");
    const prima = await dispositivo(CHIARA);
    expect((await prima.leCase()).testo).toContain("Via del Pratello 12 la vedrai dal 1° febbraio 2027, il primo giorno del tuo affitto.");
    expect((await prima.leCase()).testo).not.toMatch(/int\. 2|Marta|Paolo|850|910/);
    expect((await prima.laCasa()).stato).toBe(404);

    il("2027-02-01");
    const dopo = await dispositivo(CHIARA);
    expect((await dopo.laCasa()).stato).toBe(200);
    expect((await dopo.laCasa()).testo).toMatch(/Via del Pratello 12/);
    // E dopo, l'ingresso non si sposta più da qui: Chiara non perde la casa.
    expect(await salva({ [`ingresso-${ID_CHIARA}`]: "2028-02-01" })).toMatchObject({ scritto: false, giaScritto: true });
    expect((await dopo.laCasa()).stato).toBe(200);
  });
});
