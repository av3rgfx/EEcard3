import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import { creaLAccount, mandaCodiceDellAccount } from "../src/accesso/account-al-banco.server";
import { creaAccesso, type Accesso } from "../src/accesso/auth.server";
import { schedaDiAccesso, type Operatore } from "../src/accesso/banco.server";
import { chiediCodice, entra } from "../src/accesso/entrata.server";
import { applicaMigrazioni } from "../src/db.server";
import { oggiARoma } from "../src/guardiano/guardiano.server";
import { firmaAdesione } from "../src/lavoro/adesione.server";
import { laCoda } from "../src/lavoro/coda.server";
import { firmaIncarico, incaricoDellaCasa, salvaIncarico, type ModuloDellIncarico } from "../src/lavoro/incarico.server";
import { consegnaDoveSiPaga, firmaAdesioneDaInquilino, foglioDellAdesioneDaInquilino, foglioDoveSiPaga } from "../src/lavoro/inquilino.server";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { ANNO, databaseVuoto } from "./aiuto";

// «Crea l'account» al banco e l'inquilino al banco (pezzo 3, sessione 3c; PRODUCT.md §10.2, punto 2, §10.5 e §12,
// 21/12/2026; DESIGN.md, «Al banco»; scelte dell'agente B, F, G, H, I, K del ticket
// .scratch/in-agenzia-con-la-proprietaria/01-revisione-incarico-adesione.md; storie 1 e 2 del pezzo 3 in
// docs/storie-di-prova.md). L'account nasce solo con il codice giusto, letto dalla persona all'operatore, solo per una
// persona dell'agenzia che ha un'adesione, e mai due per la stessa persona o lo stesso recapito; «Adesione attiva» parte
// con l'account per chi aveva firmato prima, una volta sola. «Dove si paga» viene dall'incarico firmato da tutti; la casa
// resta attiva anche se l'inquilino non aderisce. Solo dati inventati; i messaggi arrivano al finto servizio.

const OGGI = `${ANNO}-01-29`;
const DOMANI = `${ANNO}-01-30`;
const ORIGINE = "http://localhost:5173";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_PAOLO = "00000000-0000-4000-8000-000000000302";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_PRATELLO = "00000000-0000-4000-8000-000000000801";
const ID_GLICINI_8 = "00000000-0000-4000-8000-000000000802";
const ID_SAVENA_5 = "00000000-0000-4000-8000-000000000803";
const ID_LOC_PRATELLO = "00000000-0000-4000-8000-000000000811";
const ID_LOC_GLICINI = "00000000-0000-4000-8000-000000000812";
const ID_LOC_SAVENA = "00000000-0000-4000-8000-000000000813";
const ID_GLICINI = "00000000-0000-4000-8000-000000000821";
const ID_CHIARA = "00000000-0000-4000-8000-000000000831";
const ID_ANDREA = "00000000-0000-4000-8000-000000000832";
const ID_DAVIDE = "00000000-0000-4000-8000-000000000833";
const ID_ELENA = "00000000-0000-4000-8000-000000000834";
const ID_FRANCO = "00000000-0000-4000-8000-000000000835";
const ID_ESTERNA = "00000000-0000-4000-8000-000000000836";
const ID_RAPPR_ANDREA = "00000000-0000-4000-8000-000000000841";
const CELLULARE_CHIARA = "+393475550182";
const ANDREA = "andrea.conti@esempio.it";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let accesso: Accesso;
let sara: Operatore;
let paola: Operatore;

const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
const quanti = async (testo: string, valori: unknown[] = []) => Number((await righe<{ n: string }>(`select count(*) as n from ${testo}`, valori))[0]?.n);
const rifiutata = async (istruzione: string) => {
  try {
    await prova.pool.query(istruzione);
  } catch (e) {
    return (e as { constraint?: string; message: string }).constraint ?? (e as Error).message;
  }
  return "accettata";
};
const ultimo = (a: string, tipo: string) => messaggiFinti().findLast((m) => m.a === a && m.tipo === tipo);
const codiceIn = (testo: string | undefined) => /\b(\d{6})\b/.exec(testo ?? "")?.[1] ?? "";
const sbagliato = (giusto: string) => (giusto === "000000" ? "111111" : "000000");
const richiesta = () =>
  new Request(`${ORIGINE}/entra`, { method: "POST", headers: { "user-agent": "Mozilla/5.0 (Linux; Android 15)", origin: ORIGINE } });

async function operatore(id: string): Promise<Operatore> {
  const [chi] = await righe<{ accountId: string; agenziaId: string; nome: string; cognome: string }>(
    `select a.id as "accountId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [id],
  );
  if (!chi) throw new Error(`nessun operatore ${id}`);
  return { ...chi, accountDiLavoroId: id };
}

// Il codice per l'account parte, e la persona lo legge: torna quello arrivato al recapito.
async function codiceDellAccount(personaId: string, scritto: string, a: string) {
  expect(await mandaCodiceDellAccount(prova.db, sara, personaId, { scritto, documento: true }, OGGI)).toMatchObject({ esito: "partito" });
  return codiceIn(ultimo(a, "codice-account")?.testo);
}

const DATI: ModuloDellIncarico = {
  termine: "10",
  parziali: "no",
  compenso: "si",
  come: "percentuale-canone-e-spese",
  valore: "5",
  iva: "compresa",
  dove: "agenzia",
  indicata: `persona:${ID_MARTA}`,
  numero: "",
  preferenza: "agenzia",
};
const firmaDi = async (casaId: string, personaId: string, societaId = "") =>
  firmaIncarico(
    prova.db,
    sara,
    casaId,
    {
      personaId,
      societaId,
      deleghe: [],
      riportato: false,
      giorno: "",
      portatoDa: "",
      salvatoIl: (await incaricoDellaCasa(prova.db, sara, casaId, OGGI))?.salvatoIl ?? "",
    },
    OGGI,
  );

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(
    `insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri');
     insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true);
     insert into casa (id, agenzia_id, via, civico, interno, comune) values
       ('${ID_PRATELLO}', '${ID_AGENZIA}', 'Via del Pratello', '12', '2', 'Bologna'),
       ('${ID_GLICINI_8}', '${ID_AGENZIA}', 'Via dei Glicini', '8', null, 'Bologna'),
       ('${ID_SAVENA_5}', '${ID_AGENZIA}', 'Via Savena', '5', null, 'Bologna');
     insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune) values
       ('${ID_GLICINI}', '${ID_AGENZIA}', 'Glicini Immobiliare S.r.l.', '01234565008', 'Via Riva di Reno', '40', 'Bologna');
     insert into persona (id, agenzia_id, nome, cognome) values
       ('${ID_CHIARA}', '${ID_AGENZIA}', 'Chiara', 'Monti'),
       ('${ID_ANDREA}', '${ID_AGENZIA}', 'Andrea', 'Conti'),
       ('${ID_DAVIDE}', '${ID_AGENZIA}', 'Davide', 'Russo'),
       ('${ID_ELENA}', '${ID_AGENZIA}', 'Elena', 'Riva'),
       ('${ID_FRANCO}', '${ID_AGENZIA}', 'Franco', 'Sole'),
       ('${ID_ESTERNA}', '${ID_ALTRA_AGENZIA}', 'Elisa', 'Moro');
     insert into rappresentante (id, societa_id, persona_id, agenzia_id, dal, documento, documento_del) values
       ('${ID_RAPPR_ANDREA}', '${ID_GLICINI}', '${ID_ANDREA}', '${ID_AGENZIA}', '${ANNO}-01-15', 'visura-camerale', '${ANNO}-01-18');
     insert into proprieta (casa_id, persona_id, societa_id, agenzia_id, dal, regime_fiscale, creato_il) values
       ('${ID_PRATELLO}', '${ID_MARTA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now()),
       ('${ID_PRATELLO}', '${ID_PAOLO}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now() + interval '1 second'),
       ('${ID_GLICINI_8}', null, '${ID_GLICINI}', '${ID_AGENZIA}', '${ANNO}-01-18', 'societa', now()),
       ('${ID_SAVENA_5}', '${ID_ELENA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now());
     insert into locazione (id, casa_id, agenzia_id, dal, giorno_di_scadenza, tipo_di_contratto, canone, oneri) values
       ('${ID_LOC_PRATELLO}', '${ID_PRATELLO}', '${ID_AGENZIA}', '${ANNO}-02-01', 5, '4+4', 85000, 6000),
       ('${ID_LOC_GLICINI}', '${ID_GLICINI_8}', '${ID_AGENZIA}', '${ANNO}-02-01', 5, '4+4', 80000, 0),
       ('${ID_LOC_SAVENA}', '${ID_SAVENA_5}', '${ID_AGENZIA}', '${ANNO}-02-01', 5, '4+4', 70000, 0);
     insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values
       ('${ID_LOC_PRATELLO}', '${ID_CHIARA}', '${ID_AGENZIA}', '${ANNO}-02-01'),
       ('${ID_LOC_GLICINI}', '${ID_DAVIDE}', '${ID_AGENZIA}', '${ANNO}-02-01'),
       ('${ID_LOC_SAVENA}', '${ID_FRANCO}', '${ID_AGENZIA}', '${ANNO}-02-01');`,
  );
  accesso = creaAccesso(prova.db);
  sara = await operatore(ID_SARA);
  paola = await operatore(ID_PAOLA);
});

afterAll(async () => {
  await prova.chiudi();
});

beforeEach(() => {
  svuotaMessaggiFinti();
});

describe("Chiara al banco, prima dell'incarico firmato da tutti (storia 1)", () => {
  test("«Dove si paga» non si stampa e non si consegna senza l'incarico, né con una firma che manca", async () => {
    expect(await foglioDoveSiPaga(prova.db, sara, ID_CHIARA, ID_PRATELLO, OGGI)).toEqual({ esito: "incarico-non-firmato", manca: "manca l'incarico di gestione" });
    expect(await consegnaDoveSiPaga(prova.db, sara, ID_CHIARA, ID_PRATELLO, OGGI)).toEqual({ esito: "incarico-non-firmato" });
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO, DATI, OGGI)).toEqual({ esito: "salvato" });
    expect(await firmaDi(ID_PRATELLO, ID_MARTA)).toMatchObject({ esito: "firmato", attivata: false });
    expect(await foglioDoveSiPaga(prova.db, sara, ID_CHIARA, ID_PRATELLO, OGGI)).toEqual({
      esito: "incarico-non-firmato",
      manca: "manca la firma di Paolo Gentile",
    });
    expect(await consegnaDoveSiPaga(prova.db, sara, ID_CHIARA, ID_PRATELLO, OGGI)).toEqual({ esito: "incarico-non-firmato" });
    // Nemmeno scritta a mano nel database.
    expect(
      await rifiutata(
        `insert into dove_si_paga (inquilino_id, incarico_id, agenzia_id, come, giorno, da_lavoro_id)
         select x.id, i.id, x.agenzia_id, 'in-agenzia', '${OGGI}', '${ID_SARA}' from inquilino x, incarico i
         where x.persona_id = '${ID_CHIARA}' and i.casa_id = '${ID_PRATELLO}'`,
      ),
    ).toBe("dove_si_paga_valido");
    // Via dei Tigli ha già le sue due consegne (prova/via-dei-tigli.ts): per Chiara nessuna.
    expect(await quanti("dove_si_paga dp join inquilino x on x.id = dp.inquilino_id where x.persona_id = $1", [ID_CHIARA])).toBe(0);
  });

  test("senza adesione l'account non nasce: il codice non parte", async () => {
    expect(await mandaCodiceDellAccount(prova.db, sara, ID_CHIARA, { scritto: "347 555 0182", documento: true }, OGGI)).toEqual({ esito: "senza-adesione" });
    expect(messaggiFinti()).toHaveLength(0);
  });

  test("la scheda della persona ha la carta dell'inquilina per Via del Pratello 12, con «Dove si paga» da consegnare", async () => {
    const chiara = await schedaDiAccesso(prova.db, sara, ID_CHIARA, { oggi: OGGI });
    expect(chiara?.perLInquilino.map((c) => ({ casaId: c.casaId, consegnato: c.consegnatoIl, firmato: c.stato.firmatari.every((f) => f.firma) }))).toEqual([
      { casaId: ID_PRATELLO, consegnato: null, firmato: false },
    ]);
    expect(chiara?.puoAvereAccount).toBe(false);
  });
});

describe("Chiara al banco dopo l'attivazione (storia 1, passi 8–9)", () => {
  test("Paolo firma: la casa si attiva; «Dove si paga» dice dove, dall'incarico firmato", async () => {
    expect(await firmaDi(ID_PRATELLO, ID_PAOLO)).toMatchObject({ esito: "firmato", attivata: true });
    expect(await foglioDoveSiPaga(prova.db, sara, ID_CHIARA, ID_PRATELLO, OGGI)).toEqual({
      esito: "foglio",
      agenzia: "ƎE",
      indirizzoDellAgenzia: "Via dell'Indipendenza 21, Bologna",
      telefonoDellAgenzia: null,
      casa: "Via del Pratello 12, int. 2, Bologna",
      proprieta: ["Marta Ferri", "Paolo Gentile"],
      inquilino: "Chiara Monti",
      dovePaga: "agenzia",
      aChi: null,
      conto: null,
      causale: `Affitto gennaio ${ANNO}, Via del Pratello 12 int. 2`,
      versione: 1,
      consegnatoIl: null,
    });
  });

  test("«Consegnato» una volta sola, con il fatto nel quaderno; la carta resta finché manca l'informativa", async () => {
    expect(await consegnaDoveSiPaga(prova.db, sara, ID_CHIARA, ID_PRATELLO, OGGI)).toEqual({ esito: "consegnato" });
    expect(await consegnaDoveSiPaga(prova.db, sara, ID_CHIARA, ID_PRATELLO, OGGI)).toEqual({ esito: "gia-consegnato" });
    expect(await quanti("dove_si_paga dp join inquilino x on x.id = dp.inquilino_id where x.persona_id = $1", [ID_CHIARA])).toBe(1);
    expect(await quanti("fatto where tipo = 'dove-si-paga-consegnato' and voce = 'contratto' and locazione_id = $1 and persona_id = $2", [ID_LOC_PRATELLO, ID_CHIARA])).toBe(1);
    expect(await rifiutata("delete from dove_si_paga")).toBe("dove_si_paga_conservata");
    expect((await schedaDiAccesso(prova.db, sara, ID_CHIARA, { oggi: OGGI }))?.perLInquilino[0]?.consegnatoIl).toBe(OGGI);
    expect((await schedaDiAccesso(prova.db, sara, ID_CHIARA, { oggi: DOMANI }))?.perLInquilino[0]).toMatchObject({ consegnatoIl: OGGI });
  });

  test("il foglio dell'adesione da inquilina: intestato a lei, con la casa in affitto", async () => {
    expect(await foglioDellAdesioneDaInquilino(prova.db, sara, ID_CHIARA, OGGI)).toEqual({
      esito: "foglio",
      agenzia: "ƎE",
      intestata: "Chiara Monti",
      forma: null,
      case: ["Via del Pratello 12, int. 2, Bologna"],
      firmataIl: null,
    });
    expect(await foglioDellAdesioneDaInquilino(prova.db, sara, ID_MARTA, OGGI)).toEqual({ esito: "non-inquilino" });
    expect(await foglioDellAdesioneDaInquilino(prova.db, paola, ID_CHIARA, OGGI)).toEqual({ esito: "non-trovata" });
  });

  test("l'adesione gratuita da inquilina, una per persona e ruolo; senza account «Adesione attiva» aspetta l'account", async () => {
    expect(await firmaAdesioneDaInquilino(prova.db, sara, ID_PRATELLO, ID_CHIARA, OGGI)).toEqual({ esito: "firmata", avviso: "senza-account" });
    expect(await firmaAdesioneDaInquilino(prova.db, sara, ID_PRATELLO, ID_CHIARA, OGGI)).toEqual({ esito: "gia-firmata" });
    expect(await quanti("adesione where persona_id = $1 and ruolo = 'inquilino'", [ID_CHIARA])).toBe(1);
    expect(messaggiFinti().filter((m) => m.tipo === "adesione-attiva")).toHaveLength(0);
    // Marta non è inquilina di Via del Pratello 12.
    expect(await firmaAdesioneDaInquilino(prova.db, sara, ID_PRATELLO, ID_MARTA, OGGI)).toEqual({ esito: "non-inquilino" });
    expect((await schedaDiAccesso(prova.db, sara, ID_CHIARA, { oggi: OGGI }))?.puoAvereAccount).toBe(true);
  });

  test("«Crea l'account» vuole il documento e un recapito, e un recapito che non è di un altro account", async () => {
    expect(await mandaCodiceDellAccount(prova.db, sara, ID_CHIARA, { scritto: "347 555 0182", documento: false }, OGGI)).toEqual({ esito: "documento-mancante" });
    expect(await mandaCodiceDellAccount(prova.db, sara, ID_CHIARA, { scritto: "chiara", documento: true }, OGGI)).toEqual({ esito: "non-valido" });
    expect(await mandaCodiceDellAccount(prova.db, sara, ID_CHIARA, { scritto: "marta.ferri@esempio.it", documento: true }, OGGI)).toEqual({ esito: "gia-usato" });
    expect(await mandaCodiceDellAccount(prova.db, sara, ID_MARTA, { scritto: "347 555 0199", documento: true }, OGGI)).toEqual({ esito: "con-account" });
    expect(messaggiFinti()).toHaveLength(0);
  });

  test("con il codice sbagliato l'account non nasce; dopo 3 il codice non vale più", async () => {
    const giusto = await codiceDellAccount(ID_CHIARA, "347 555 0182", CELLULARE_CHIARA);
    // La carta «Accesso» dice che il codice è partito, e verso dove.
    expect((await schedaDiAccesso(prova.db, sara, ID_CHIARA, { oggi: OGGI }))?.creazione).toMatchObject({ verso: "347 555 0182" });
    expect(await creaLAccount(prova.db, sara, ID_CHIARA, { codice: "12" }, OGGI)).toEqual({ esito: "non-valido" });
    expect(await creaLAccount(prova.db, sara, ID_CHIARA, { codice: sbagliato(giusto) }, OGGI)).toEqual({ esito: "sbagliato", restano: 2 });
    expect(await creaLAccount(prova.db, sara, ID_CHIARA, { codice: sbagliato(giusto) }, OGGI)).toEqual({ esito: "sbagliato", restano: 1 });
    expect(await creaLAccount(prova.db, sara, ID_CHIARA, { codice: sbagliato(giusto) }, OGGI)).toEqual({ esito: "esaurito" });
    expect(await creaLAccount(prova.db, sara, ID_CHIARA, { codice: giusto }, OGGI)).toEqual({ esito: "esaurito" });
    expect(await quanti("account where persona_id = $1", [ID_CHIARA])).toBe(0);
    expect((await schedaDiAccesso(prova.db, sara, ID_CHIARA, { oggi: OGGI }))?.creazione).toBeNull();
  });

  test("con il codice giusto l'account nasce, con il fatto «Account creato»; parte una volta sola «Adesione attiva» per SMS", async () => {
    const codice = await codiceDellAccount(ID_CHIARA, "347 555 0182", CELLULARE_CHIARA);
    // Due conferme nello stesso istante (un doppio tocco): un account, un messaggio.
    const esiti = await Promise.all([
      creaLAccount(prova.db, sara, ID_CHIARA, { codice }, OGGI),
      creaLAccount(prova.db, sara, ID_CHIARA, { codice }, OGGI),
    ]);
    expect(esiti.filter((e) => e.esito === "creato")).toEqual([{ esito: "creato", canale: "cellulare", verso: "347 555 0182", avviso: "sms" }]);
    expect(await quanti("account where persona_id = $1", [ID_CHIARA])).toBe(1);
    const [creato] = await righe<{ email: string; email_verificata: boolean; cellulare: string; cellulare_verificato: boolean; tipo: string }>(
      "select email, email_verificata, cellulare, cellulare_verificato, tipo from account where persona_id = $1",
      [ID_CHIARA],
    );
    expect(creato).toMatchObject({ email_verificata: false, cellulare: CELLULARE_CHIARA, cellulare_verificato: true, tipo: "cliente" });
    expect(creato?.email.endsWith(".invalid")).toBe(true);
    expect(await righe("select voce, tipo, canale, prima, dopo, fonte from fatto where persona_id = $1 and tipo = 'account-creato'", [ID_CHIARA])).toEqual([
      { voce: "accesso", tipo: "account-creato", canale: "cellulare", prima: null, dopo: CELLULARE_CHIARA, fonte: "banco" },
    ]);
    const adesione = messaggiFinti().filter((m) => m.tipo === "adesione-attiva");
    expect(adesione).toHaveLength(1);
    expect(adesione[0]).toMatchObject({ canale: "sms", a: CELLULARE_CHIARA });
    expect(adesione[0]?.testo).toContain(`da gennaio ${ANNO} la tua adesione`);
    // Dalla sessione 4b in fondo c'è il collegamento per il primo ingresso (tests/manca-un-passo.test.ts).
    expect(adesione[0]?.testo).toMatch(
      /^Connetto: da gennaio \d{4} la tua adesione a ƎE è attiva, per Via del Pratello 12, int\. 2, Bologna\. Se non l'hai firmata tu, chiama ƎE\. Manca un passo: http:\/\/\S+\/passo#[\w-]{22}$/,
    );
    // Un altro «Crea l'account» dopo: non c'è più un codice, e nessun messaggio in più.
    expect(await creaLAccount(prova.db, sara, ID_CHIARA, { codice }, OGGI)).toEqual({ esito: "con-account" });
    expect(await mandaCodiceDellAccount(prova.db, sara, ID_CHIARA, { scritto: "347 555 0183", documento: true }, OGGI)).toEqual({ esito: "con-account" });
    expect(messaggiFinti().filter((m) => m.tipo === "adesione-attiva")).toHaveLength(1);
  });

  test("Chiara entra con il codice dalla pagina d'accesso", async () => {
    expect((await chiediCodice(accesso, richiesta(), "347 555 0182")).esito).toBe("inviato");
    const esito = await entra(accesso, richiesta(), "347 555 0182", codiceIn(ultimo(CELLULARE_CHIARA, "codice")?.testo));
    expect(esito.esito).toBe("entrato");
  });

  test("«Account creato», «Dove si paga» consegnato e l'adesione in «Registrato oggi» e in «Modifiche»", async () => {
    // «Registrato oggi» è del giorno vero: i fatti hanno l'ora vera.
    const coda = await laCoda(prova.db, sara);
    const diChiara = coda.registrati.filter((r) => r.dove === "Chiara Monti" || r.dove === "Via del Pratello 12, int. 2, Bologna").map((r) => r.cosa);
    expect(diChiara).toEqual(expect.arrayContaining(["Account creato", "«Dove si paga» consegnato", "Adesione firmata"]));
    const chiara = await schedaDiAccesso(prova.db, sara, ID_CHIARA, { oggi: OGGI });
    expect(chiara?.modifiche.map((m) => m.tipo)).toEqual(expect.arrayContaining(["account-creato", "adesione-firmata"]));
    // Il giorno vero della nascita, a Roma: il fatto ha l'ora vera, non il giorno della prova.
    expect(chiara?.accountCreatoIl).toBe(oggiARoma());
  });
});

describe("Andrea Conti per la Glicini (storia 2, passi 5–6)", () => {
  test("con l'adesione della società firmata da lui, l'account nasce con l'email e «Adesione attiva» parte all'email", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_GLICINI_8, { ...DATI, dove: "bonifico-ee", indicata: `societa:${ID_GLICINI}`, preferenza: "bonifico" }, OGGI)).toEqual({
      esito: "salvato",
    });
    expect(await firmaDi(ID_GLICINI_8, ID_ANDREA, ID_GLICINI)).toMatchObject({ esito: "firmato" });
    expect(await firmaAdesione(prova.db, sara, ID_GLICINI_8, { personaId: ID_ANDREA, societaId: ID_GLICINI }, OGGI)).toEqual({
      esito: "firmata",
      attivata: true,
      avviso: "senza-account",
    });
    expect((await schedaDiAccesso(prova.db, sara, ID_ANDREA, { oggi: OGGI }))?.puoAvereAccount).toBe(true);
    const codice = await codiceDellAccount(ID_ANDREA, ANDREA, ANDREA);
    expect(await creaLAccount(prova.db, sara, ID_ANDREA, { codice }, OGGI)).toEqual({ esito: "creato", canale: "email", verso: ANDREA, avviso: "email" });
    const adesione = messaggiFinti().filter((m) => m.tipo === "adesione-attiva");
    expect(adesione).toHaveLength(1);
    expect(adesione[0]).toMatchObject({ canale: "email", a: ANDREA, oggetto: "Adesione attiva" });
    expect(adesione[0]?.testo).toContain("l'adesione di Glicini Immobiliare S.r.l. a ƎE è attiva, per Via dei Glicini 8, Bologna.");
    expect(await righe("select email_verificata, cellulare from account where persona_id = $1", [ID_ANDREA])).toEqual([{ email_verificata: true, cellulare: null }]);
  });
});

// Revisione di sicurezza della 3c: «Adesione attiva» parte con l'account solo per le adesioni che valgono per la persona
// oggi. Giulia ha firmato l'adesione della Mascarella S.r.l. quando la rappresentava (fino al 20 gennaio): il 29, con il
// suo account da inquilina, non le arrivano le case di una società che non rappresenta più (PRODUCT.md §7).
describe("«Adesione attiva» di una società che la persona non rappresenta più", () => {
  test("Giulia, ex rappresentante della Mascarella, riceve solo «Adesione attiva» della sua adesione da inquilina", async () => {
    const ID_GIULIA = "00000000-0000-4000-8000-000000000837";
    const ID_MASCARELLA = "00000000-0000-4000-8000-000000000822";
    const ID_MASCARELLA_3 = "00000000-0000-4000-8000-000000000804";
    const ID_BELLE_ARTI_9 = "00000000-0000-4000-8000-000000000805";
    const ID_LOC_BELLE_ARTI = "00000000-0000-4000-8000-000000000814";
    const ID_RAPPR_GIULIA = "00000000-0000-4000-8000-000000000842";
    await prova.pool.query(
      `insert into casa (id, agenzia_id, via, civico, interno, comune) values
         ('${ID_MASCARELLA_3}', '${ID_AGENZIA}', 'Via Mascarella', '3', null, 'Bologna'),
         ('${ID_BELLE_ARTI_9}', '${ID_AGENZIA}', 'Via delle Belle Arti', '9', null, 'Bologna');
       insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune) values
         ('${ID_MASCARELLA}', '${ID_AGENZIA}', 'Mascarella S.r.l.', '01234565016', 'Via Mascarella', '3', 'Bologna');
       insert into persona (id, agenzia_id, nome, cognome) values ('${ID_GIULIA}', '${ID_AGENZIA}', 'Giulia', 'Neri');
       insert into rappresentante (id, societa_id, persona_id, agenzia_id, dal, al, documento, documento_del) values
         ('${ID_RAPPR_GIULIA}', '${ID_MASCARELLA}', '${ID_GIULIA}', '${ID_AGENZIA}', '${ANNO}-01-01', '${ANNO}-01-20', 'visura-camerale', '${ANNO}-01-02');
       insert into proprieta (casa_id, persona_id, societa_id, agenzia_id, dal, regime_fiscale, creato_il) values
         ('${ID_MASCARELLA_3}', null, '${ID_MASCARELLA}', '${ID_AGENZIA}', '${ANNO}-01-01', 'societa', now());
       insert into locazione (id, casa_id, agenzia_id, dal, tipo_di_contratto, canone, oneri) values
         ('${ID_LOC_BELLE_ARTI}', '${ID_BELLE_ARTI_9}', '${ID_AGENZIA}', '${ANNO}-01-01', '4+4', 75000, null);
       insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ('${ID_LOC_BELLE_ARTI}', '${ID_GIULIA}', '${ID_AGENZIA}', '${ANNO}-01-01');
       insert into adesione (persona_id, societa_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, rappresentante_id, da_lavoro_id) values
         (null, '${ID_MASCARELLA}', '${ID_AGENZIA}', 'proprietario', '${ANNO}-01-10', '${ID_GIULIA}', '${ID_RAPPR_GIULIA}', '${ID_SARA}'),
         ('${ID_GIULIA}', null, '${ID_AGENZIA}', 'inquilino', '${ANNO}-01-12', '${ID_GIULIA}', null, '${ID_SARA}');`,
    );
    const codice = await codiceDellAccount(ID_GIULIA, "giulia.neri@esempio.it", "giulia.neri@esempio.it");
    expect(await creaLAccount(prova.db, sara, ID_GIULIA, { codice }, OGGI)).toMatchObject({ esito: "creato", avviso: "email" });
    const adesioni = messaggiFinti().filter((m) => m.tipo === "adesione-attiva");
    expect(adesioni).toHaveLength(1);
    expect(adesioni[0]?.testo).toContain("Via delle Belle Arti 9, Bologna");
    expect(adesioni.map((m) => m.testo).join("\n")).not.toContain("Mascarella");
  });
});

// Revisione OCR della 3c: un'adesione che oggi non copre più nessuna casa (l'affitto è finito) non manda «Adesione
// attiva, per .» senza case. L'account nasce lo stesso: l'adesione c'è.
describe("«Adesione attiva» senza case di oggi", () => {
  test("Ugo, inquilino fino al 31 dicembre 2026 con la sua adesione: l'account nasce e il messaggio non parte", async () => {
    const ID_UGO = "00000000-0000-4000-8000-000000000838";
    const ID_LOC_SAVENA_PRIMA = "00000000-0000-4000-8000-000000000815";
    await prova.pool.query(
      `insert into persona (id, agenzia_id, nome, cognome) values ('${ID_UGO}', '${ID_AGENZIA}', 'Ugo', 'Fanti');
       insert into locazione (id, casa_id, agenzia_id, dal, al, tipo_di_contratto, canone, oneri) values
         ('${ID_LOC_SAVENA_PRIMA}', '${ID_SAVENA_5}', '${ID_AGENZIA}', '2026-01-01', '2026-12-31', '4+4', 68000, null);
       insert into inquilino (locazione_id, persona_id, agenzia_id, dal, al) values
         ('${ID_LOC_SAVENA_PRIMA}', '${ID_UGO}', '${ID_AGENZIA}', '2026-01-01', '2026-12-31');
       insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id) values
         ('${ID_UGO}', '${ID_AGENZIA}', 'inquilino', '2026-06-01', '${ID_UGO}', '${ID_SARA}');`,
    );
    const codice = await codiceDellAccount(ID_UGO, "ugo.fanti@esempio.it", "ugo.fanti@esempio.it");
    expect(await creaLAccount(prova.db, sara, ID_UGO, { codice }, OGGI)).toMatchObject({ esito: "creato", avviso: null });
    expect(messaggiFinti().filter((m) => m.tipo === "adesione-attiva")).toHaveLength(0);
  });
});

describe("l'inquilino che non aderisce (prova normale)", () => {
  test("Davide non aderisce: la Glicini resta attiva, «Dove si paga» si consegna, e senza adesione nessun account", async () => {
    expect((await righe<{ attiva: string }>("select attiva_dal::text as attiva from casa where id = $1", [ID_GLICINI_8]))[0]?.attiva).toBe(OGGI);
    expect(await foglioDoveSiPaga(prova.db, sara, ID_DAVIDE, ID_GLICINI_8, OGGI)).toMatchObject({ esito: "foglio", dovePaga: "bonifico-ee" });
    expect(await consegnaDoveSiPaga(prova.db, sara, ID_DAVIDE, ID_GLICINI_8, OGGI)).toEqual({ esito: "consegnato" });
    expect(await mandaCodiceDellAccount(prova.db, sara, ID_DAVIDE, { scritto: "davide.russo@esempio.it", documento: true }, OGGI)).toEqual({ esito: "senza-adesione" });
    expect(await quanti("account where persona_id = $1", [ID_DAVIDE])).toBe(0);
    expect((await righe<{ attiva: string }>("select attiva_dal::text as attiva from casa where id = $1", [ID_GLICINI_8]))[0]?.attiva).toBe(OGGI);
  });
});

describe("mai due account per lo stesso recapito", () => {
  test("Elena e Franco con lo stesso numero, i due codici confermati: un account solo, l'altro «già di un altro account»", async () => {
    // Elena proprietaria di Via Savena 5 e Franco inquilino, con le loro adesioni (la casa non serve attiva).
    await prova.pool.query(
      `insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id) values
         ('${ID_ELENA}', '${ID_AGENZIA}', 'proprietario', '${OGGI}', '${ID_ELENA}', '${ID_SARA}'),
         ('${ID_FRANCO}', '${ID_AGENZIA}', 'inquilino', '${OGGI}', '${ID_FRANCO}', '${ID_SARA}')`,
    );
    const elena = await codiceDellAccount(ID_ELENA, "333 555 0177", "+393335550177");
    const franco = await codiceDellAccount(ID_FRANCO, "333 555 0177", "+393335550177");
    const esiti = await Promise.all([
      creaLAccount(prova.db, sara, ID_ELENA, { codice: elena }, OGGI),
      creaLAccount(prova.db, sara, ID_FRANCO, { codice: franco }, OGGI),
    ]);
    expect(esiti.map((e) => e.esito).sort()).toEqual(["creato", "gia-usato"]);
    expect(await quanti("account where cellulare = '+393335550177'")).toBe(1);
  });
});

describe("una persona di un'altra agenzia", () => {
  test("Paola non crea account né consegna niente ai clienti di ƎE, e Sara non tocca quelli dell'altra agenzia", async () => {
    expect(await mandaCodiceDellAccount(prova.db, paola, ID_FRANCO, { scritto: "333 555 0166", documento: true }, OGGI)).toEqual({ esito: "non-trovata" });
    expect(await creaLAccount(prova.db, paola, ID_FRANCO, { codice: "123456" }, OGGI)).toEqual({ esito: "non-trovata" });
    expect(await foglioDoveSiPaga(prova.db, paola, ID_CHIARA, ID_PRATELLO, OGGI)).toEqual({ esito: "non-trovata" });
    expect(await consegnaDoveSiPaga(prova.db, paola, ID_DAVIDE, ID_GLICINI_8, OGGI)).toEqual({ esito: "non-trovata" });
    expect(await firmaAdesioneDaInquilino(prova.db, paola, ID_GLICINI_8, ID_DAVIDE, OGGI)).toEqual({ esito: "non-trovata" });
    expect(await mandaCodiceDellAccount(prova.db, sara, ID_ESTERNA, { scritto: "333 555 0155", documento: true }, OGGI)).toEqual({ esito: "non-trovata" });
    expect(await schedaDiAccesso(prova.db, paola, ID_CHIARA, { oggi: OGGI })).toBeNull();
    expect(messaggiFinti()).toHaveLength(0);
  });
});
