import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { caricaLeSocieta, ID_GLICINI, idDella } from "../prova/societa-di-prova";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI } from "../prova/via-dei-tigli";
import { creaAccesso, type Accesso } from "../src/accesso/auth.server";
import type { Operatore } from "../src/accesso/banco.server";
import { chiediCodice, entra } from "../src/accesso/entrata.server";
import { applicaMigrazioni } from "../src/db.server";
import { correggiIlCanone } from "../src/lavoro/correzione.server";
import { cerca } from "../src/lavoro/persone.server";
import { messaggiFinti } from "../src/messaggi.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";

// La tessera e il benvenuto nelle pagine dei clienti (pezzo 4, sessione 4b; scelte dell'agente E, H e I del ticket
// .scratch/benvenuto-tessera-casa/01-revisione-benvenuto-tessera-casa.md; storie 1, 2 e 3 del pezzo 4). La tessera di una
// società è della società: la vede chi la rappresenta oggi, e il codice non cambia con il rappresentante. Il benvenuto è
// una volta per account, non per dispositivo. Solo l'orologio di JavaScript si sposta; il database tiene il suo.

const ORIGINE = "http://localhost:5173";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_PAOLO = "00000000-0000-4000-8000-000000000302";
const ID_GIORGIO = "00000000-0000-4000-8000-000000000306";
const [MARTA, PAOLO, GIORGIO] = ["marta.ferri@esempio.it", "paolo.gentile@esempio.it", "giorgio.valli@esempio.it"] as const;
const [ANDREA, GIULIA, ELENA] = ["andrea.conti@esempio.it", "giulia.neri@esempio.it", "elena.fabbri@esempio.it"] as const;
const ID_ANDREA = idDella("rappresentante di oggi");
const ID_GIULIA = idDella("ex rappresentante");

type Argomenti = { request: Request; params: Record<string, string>; context: unknown };
type Pagina = { loader: (a: Argomenti) => Promise<unknown>; action?: (a: Argomenti) => Promise<unknown> };
type InPagina = { tessere: { codice: string; nome: string; ruolo: string; da: string }[] };

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let accesso: Accesso;
const pagine: Record<string, Pagina> = {};

const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
const il = (giorno: string) => vi.setSystemTime(new Date(`${giorno}T09:00:00Z`));

async function dispositivo(email: string) {
  await prova.pool.query("delete from limite_di_accesso; delete from limite_richieste");
  const domanda = new Request(`${ORIGINE}/entra`, { method: "POST", headers: { origin: ORIGINE, "user-agent": "Prova" } });
  expect((await chiediCodice(accesso, domanda, email)).esito).toBe("inviato");
  const codice = /\b(\d{6})\b/.exec(messaggiFinti().findLast((m) => m.a === email && m.tipo === "codice")?.testo ?? "")?.[1] ?? "";
  const esito = await entra(accesso, domanda, email, codice);
  if (esito.esito !== "entrato") throw new Error(`${email}: ${esito.esito}`);
  const cookie = esito.intestazioni.getSetCookie().map((c) => c.split(";")[0] ?? "").join("; ");
  // Cosa risponde una pagina a questo dispositivo: i suoi dati, o dove rimanda.
  return async (percorso: string): Promise<{ verso: string | null; dati: InPagina & Record<string, unknown> }> => {
    try {
      const tornato = await pagine[percorso]?.loader({ request: new Request(`${ORIGINE}${percorso}`, { headers: { cookie } }), params: {}, context: {} });
      const dati = (tornato as { type?: string }).type === "DataWithResponseInit" ? (tornato as { data: unknown }).data : tornato;
      return { verso: null, dati: dati as InPagina };
    } catch (lanciato) {
      if (!(lanciato instanceof Response)) throw lanciato;
      return { verso: lanciato.headers.get("location"), dati: { tessere: [] } };
    }
  };
}

async function adesione(chi: { persona?: string; societa?: string }, ruolo: string, giorno: string, firma: string, rappresentante: string | null = null) {
  await prova.pool.query(
    `insert into adesione (persona_id, societa_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, rappresentante_id, da_lavoro_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [chi.persona ?? null, chi.societa ?? null, ID_AGENZIA, ruolo, giorno, firma, rappresentante, ID_SARA],
  );
}

// Per aderire da inquilino serve una casa in affitto (trigger adesione_valida): una nuova, a testa.
async function inAffitto(persona: string, civico: string) {
  await prova.pool.query(
    `with c as (insert into casa (agenzia_id, via, civico, comune) values ('${ID_AGENZIA}', 'Via Mascarella', '${civico}', 'Bologna') returning id),
       l as (insert into locazione (casa_id, agenzia_id, dal) select id, '${ID_AGENZIA}', '2026-12-01' from c returning id)
     insert into inquilino (locazione_id, persona_id, agenzia_id, dal) select id, '${persona}', '${ID_AGENZIA}', '2026-12-01' from l`,
  );
  await adesione({ persona }, "inquilino", "2026-12-10", persona);
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  il("2026-12-15");
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await caricaLeSocieta(prova.db);
  await prova.pool.query("update account set benvenuto_visto_il = null");
  await prova.pool.query("update persona set forma = 'femminile' where id = $1", [ID_MARTA]);
  await prova.pool.query("update persona set forma = 'maschile' where id = $1", [ID_PAOLO]);
  const [giulia] = await righe<{ id: string }>("select id from rappresentante where persona_id = $1 and societa_id = $2", [ID_GIULIA, ID_GLICINI]);
  await adesione({ societa: ID_GLICINI }, "proprietario", "2026-11-20", ID_GIULIA, giulia?.id ?? null);
  process.env.DATABASE_URL = prova.url;
  accesso = creaAccesso(prova.db);
  pagine["/casa"] = (await import("../src/routes/casa")) as unknown as Pagina;
  pagine["/tessera"] = (await import("../src/routes/tessera")) as unknown as Pagina;
  pagine["/benvenuto"] = (await import("../src/routes/benvenuto")) as unknown as Pagina;
  pagine["/ricevute"] = (await import("../src/routes/ricevute")) as unknown as Pagina;
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("la tessera di una società", () => {
  test("è della società: Andrea vede lo stesso codice che vedeva Giulia, e Giulia non la vede più", async () => {
    il("2026-12-09");
    const prima = await (await dispositivo(GIULIA))("/tessera");
    expect(prima.dati.tessere).toMatchObject([{ nome: "Glicini Immobiliare S.r.l.", ruolo: "proprietaria", da: "novembre 2026" }]);
    expect((await (await dispositivo(ANDREA))("/tessera")).dati.tessere).toEqual([]);

    il("2026-12-15");
    const dopo = await (await dispositivo(ANDREA))("/tessera");
    expect(dopo.dati.tessere).toMatchObject([{ codice: prima.dati.tessere[0]?.codice, nome: "Glicini Immobiliare S.r.l." }]);
    const diGiulia = await (await dispositivo(GIULIA))("/tessera");
    expect(diGiulia.dati.tessere).toEqual([]);
    expect(JSON.stringify(diGiulia.dati)).not.toMatch(/Glicini|EE-\d/);
  });
});

describe("il codice della tessera di una società nella ricerca dell'operatore", () => {
  test("trova la società, chiunque la rappresenti; non le persone", async () => {
    const [glicini] = await righe<{ codice: string }>("select t.codice from tessera t join adesione a on a.id = t.adesione_id where a.societa_id = $1", [ID_GLICINI]);
    const [sara] = await righe<{ accountId: string }>("select id as \"accountId\" from account where account_di_lavoro_id = $1", [ID_SARA]);
    const operatore = { accountId: sara?.accountId ?? "", accountDiLavoroId: ID_SARA, agenziaId: ID_AGENZIA, nome: "Sara", cognome: "Bianchi" };
    const trovati = await cerca(prova.db, operatore, (glicini?.codice ?? "").replaceAll("-", ""));
    expect(trovati.societa.map((x) => x.id)).toEqual([ID_GLICINI]);
    expect([trovati.persone, trovati.case]).toEqual([[], []]);
  });
});

describe("la tessera di una persona", () => {
  test("la sua, con il ruolo nella forma scelta in agenzia e il mese della firma; non quella degli altri", async () => {
    const { dati } = await (await dispositivo(MARTA))("/tessera");
    const [sua] = await righe<{ codice: string }>("select t.codice from tessera t join adesione a on a.id = t.adesione_id where a.persona_id = $1", [ID_MARTA]);
    expect(dati.tessere).toMatchObject([{ codice: sua?.codice, nome: "Marta Ferri", ruolo: "proprietaria", da: "marzo 2016" }]);
    expect((await (await dispositivo(PAOLO))("/tessera")).dati.tessere).toMatchObject([{ nome: "Paolo Gentile", ruolo: "proprietario" }]);
  });

  test("senza la forma il ruolo non ha genere", async () => {
    await adesione({ persona: ID_GIORGIO }, "proprietario", "2026-12-01", ID_GIORGIO);
    expect((await (await dispositivo(GIORGIO))("/tessera")).dati.tessere).toMatchObject([{ ruolo: "possiede casa" }]);
  });

  test("chi ha due ruoli ha due tessere, la prima adesione per prima; chi non ha adesioni nessuna", async () => {
    await inAffitto(ID_GIORGIO, "7");
    const { dati } = await (await dispositivo(GIORGIO))("/tessera");
    expect(dati.tessere.map((t) => t.ruolo)).toEqual(["possiede casa", "in affitto"]);
    expect(new Set(dati.tessere.map((t) => t.codice)).size).toBe(2);
    expect((await (await dispositivo(ELENA))("/tessera")).dati.tessere).toEqual([]);
  });

  test("chi ha la sua tessera e rappresenta una società le vede tutte e due", async () => {
    await adesione({ persona: ID_ANDREA }, "proprietario", "2026-12-12", ID_ANDREA);
    const { dati } = await (await dispositivo(ANDREA))("/tessera");
    expect(dati.tessere.map((t) => t.nome)).toEqual(["Glicini Immobiliare S.r.l.", "Andrea Conti"]);
  });
});

describe("il benvenuto", () => {
  test("una volta sola per account: la casa porta lì la prima volta, poi più, nemmeno da un secondo dispositivo", async () => {
    const telefono = await dispositivo(PAOLO);
    expect((await telefono("/casa")).verso).toBe("/benvenuto");
    const visto = await telefono("/benvenuto");
    expect(visto.verso).toBeNull();
    expect(visto.dati).toMatchObject({ titolo: "Benvenuto in Connetto", saluto: "Ciao Paolo, ecco la tua tessera", tessera: { nome: "Paolo Gentile" } });
    const computer = await dispositivo(PAOLO);
    for (const dove of [telefono, computer]) {
      expect((await dove("/casa")).verso).toBeNull();
      expect((await dove("/benvenuto")).verso).toBe("/casa");
    }
  });

  test("con due aperture nello stesso momento lo mostra una sola", async () => {
    const [uno, due] = [await dispositivo(MARTA), await dispositivo(MARTA)];
    for (let giro = 0; giro < 5; giro += 1) {
      await prova.pool.query("update account set benvenuto_visto_il = null where persona_id = $1", [ID_MARTA]);
      const esiti = await Promise.all([uno("/benvenuto"), due("/benvenuto"), uno("/benvenuto"), due("/benvenuto")]);
      expect(esiti.filter((e) => e.verso === null)).toHaveLength(1);
      expect(esiti.filter((e) => e.verso === "/casa")).toHaveLength(3);
    }
  });

  test("al rappresentante la tessera della società; senza la forma il titolo saluta e basta", async () => {
    const { dati } = await (await dispositivo(ANDREA))("/benvenuto");
    expect(dati).toMatchObject({ titolo: "Ciao Andrea, ecco la tessera di Glicini Immobiliare S.r.l.", saluto: null });
  });

  test("chi non ha ancora una tessera non lo vede e non lo consuma: arriva con la prima tessera", async () => {
    const elena = await dispositivo(ELENA);
    expect((await elena("/casa")).verso).toBeNull();
    expect((await elena("/benvenuto")).verso).toBe("/casa");
    await inAffitto(idDella("rappresentante della società ex inquilina"), "9");
    expect((await elena("/casa")).verso).toBe("/benvenuto");
    expect((await elena("/benvenuto")).verso).toBeNull();
  });
});

describe("«Ricevute» dice da quando si riempie", () => {
  test("il mese del primo canone in Connetto: il primo che scade dopo l'attivazione della casa", async () => {
    // Via dei Tigli 14 è attiva dal 1° marzo 2016, con il primo affitto dal 2019; per Luca conta il suo, dal febbraio 2024.
    const luca = await dispositivo("luca.benassi@esempio.it");
    // È anche il primo mese del suo affitto: prima non ha ricevute, nemmeno di carta.
    expect((await luca("/ricevute")).dati).toMatchObject({ daQuando: "febbraio 2024", primaDiCarta: false });
    // La casa attivata a metà mese, dopo la scadenza del giorno 5: il primo canone è quello del mese dopo.
    await prova.pool.query("update casa set attiva_dal = '2026-11-20' where id = (select casa_id from proprieta where persona_id = $1)", [ID_MARTA]);
    expect((await luca("/ricevute")).dati).toMatchObject({ daQuando: "dicembre 2026", primaDiCarta: true });
    expect((await (await dispositivo(MARTA))("/ricevute")).dati.daQuando).toBe("dicembre 2026");
    // Giulia non rappresenta più la Glicini e non ha case: nessun mese, e niente della società.
    expect((await (await dispositivo(GIULIA))("/ricevute")).dati.daQuando).toBeNull();
  });

  test("con il giorno corretto (sessione 5a) segue quello giusto, e un mese già aperto resta il primo", async () => {
    // Attivata il 20 novembre, senza mesi aperti (quelli della casa di prova partono dal 2024): entro il 5 era già passato,
    // entro il 25 no.
    await prova.pool.query("truncate mese_corretto, riga_del_canone, canone_del_mese cascade");
    await prova.pool.query("update casa set attiva_dal = '2026-11-20' where id = (select casa_id from proprieta where persona_id = $1)", [ID_MARTA]);
    const luca = await dispositivo("luca.benassi@esempio.it");
    expect((await luca("/ricevute")).dati.daQuando).toBe("dicembre 2026");
    const [sara] = await righe<Operatore>(
      `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
       from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
      [ID_SARA],
    );
    if (!sara) throw new Error("manca Sara");
    const correggi = (giornoDiScadenza: string, versione: string) =>
      correggiIlCanone(prova.db, sara, ID_TIGLI, { canone: "1.180", oneri: "95", giornoDiScadenza, motivo: "copiato male", versione });
    expect(await correggi("25", "1")).toEqual({ esito: "corretta" });
    expect((await luca("/ricevute")).dati.daQuando).toBe("novembre 2026");
    await prova.db.transaction((tx) => canoniDelMese.fai(tx, "2026-12-15"));
    expect(await correggi("5", "2")).toEqual({ esito: "corretta" });
    expect((await luca("/ricevute")).dati.daQuando).toBe("novembre 2026");
    await prova.pool.query("truncate fatto, mese_corretto, versione_del_canone, riga_del_canone, canone_del_mese cascade");
  });

  test("chi entrerà più avanti in un affitto già in corso non legge da quando la casa è in Connetto (§10.7)", async () => {
    // Teresa è scritta nella locazione di Luca, che comincia nel 2024: prima senza giorno d'ingresso, poi dal 1° marzo 2027.
    const teresa = await dispositivo("teresa.bassi@esempio.it");
    await prova.pool.query(
      `insert into inquilino (locazione_id, persona_id, agenzia_id)
       select r.locazione_id, $1, r.agenzia_id from inquilino r join persona p on p.id = r.persona_id where p.nome = 'Luca' and p.cognome = 'Benassi'`,
      [idDella("senza rapporti")],
    );
    expect((await teresa("/ricevute")).dati.daQuando).toBeNull();
    await prova.pool.query("update inquilino set dal = '2027-03-01' where persona_id = $1", [idDella("senza rapporti")]);
    expect((await teresa("/ricevute")).dati).toMatchObject({ daQuando: "marzo 2027", primaDiCarta: false });
    await prova.pool.query("delete from inquilino where persona_id = $1", [idDella("senza rapporti")]);
  });

  test("chi compra una casa già in Connetto parte dal suo primo giorno, non da quello della casa", async () => {
    const teresa = await dispositivo("teresa.bassi@esempio.it");
    await prova.pool.query(
      "insert into proprieta (casa_id, persona_id, agenzia_id, dal, regime_fiscale) select casa_id, $1, agenzia_id, '2027-02-10', 'cedolare' from proprieta where persona_id = $2",
      [idDella("senza rapporti"), ID_MARTA],
    );
    expect((await teresa("/ricevute")).dati.daQuando).toBe("marzo 2027");
    await prova.pool.query("delete from proprieta where persona_id = $1", [idDella("senza rapporti")]);
  });
});
