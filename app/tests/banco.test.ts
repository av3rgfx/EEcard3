import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { creaAutenticatore } from "../prova/autenticatore";
import { caricaViaDeiTigli } from "../prova/via-dei-tigli";
import { creaAccesso, type Accesso } from "../src/accesso/auth.server";
import {
  confermaCambio,
  fermaLAccesso,
  mandaCodiceDelCambio,
  riapriLAccesso,
  schedaDiAccesso,
  type Operatore,
} from "../src/accesso/banco.server";
import { chiediCodice, entra } from "../src/accesso/entrata.server";
import { clienteEntrato } from "../src/accesso/sessione.server";
import { creaInvito, apriInvito, creaPasskeyConInvito, entraConLaPasskey, opzioniPerEntrare } from "../src/accesso/lavoro.server";
import { applicaMigrazioni, type Database } from "../src/db.server";
import * as schema from "../src/db/schema";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { databaseVuoto } from "./aiuto";

// Le regole dell'accesso al banco (ARCHITECTURE.md, «Accesso», «Cambi», e «Richieste del collaboratore di ƎE»,
// «Ferma l'accesso»; DESIGN.md, «Richieste del collaboratore di ƎE», «Schermate»; storia 3 in docs/storie-di-prova.md):
// «Ferma l'accesso», «Riapri l'accesso», il blocco dopo 10 codici sbagliati e il cambio di email e cellulare.
// Solo dati inventati; i messaggi arrivano al finto servizio.
const MARTA = "marta.ferri@esempio.it";
const CELLULARE_MARTA = "+393475550101";
const NUOVO_CELLULARE = "+393475550182";
const LUCA = "luca.benassi@esempio.it";
const CELLULARE_LUCA = "+393495550103";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_LUCA = "00000000-0000-4000-8000-000000000303";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_DELL_ALTRA = "00000000-0000-4000-8000-000000000311";
const ID_SENZA_EMAIL = "00000000-0000-4000-8000-000000000310";
const ORIGINE = "http://localhost:5173";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let accesso: Accesso;
let sara: Operatore;
let paola: Operatore;

const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
const quanti = async (testo: string, valori: unknown[] = []) =>
  Number((await righe<{ n: string }>(`select count(*) as n from ${testo}`, valori))[0]?.n);
const smsDiOggi = async () =>
  Number((await righe<{ n: string }>("select coalesce(sum(quanti), 0) as n from sms_del_giorno"))[0]?.n);
const accountDi = async (personaId: string) =>
  (await righe<{ id: string }>("select id from account where persona_id = $1", [personaId]))[0]?.id ?? "";
const sessioniDi = async (personaId: string) => quanti("sessione where account_id = $1", [await accountDi(personaId)]);
const fattiDi = async (personaId: string) =>
  righe<Record<string, unknown>>(
    `select tipo, motivo, nota, canale, prima, dopo, passkey_cancellate, da_lavoro_id from fatto
     where persona_id = $1 and voce = 'accesso' order by il, id`,
    [personaId],
  );

const richiesta = (programma = ANDROID) =>
  new Request(`${ORIGINE}/entra`, { method: "POST", headers: { "user-agent": programma, origin: ORIGINE } });

function ultimo(a: string, tipo: string) {
  const messaggio = messaggiFinti().findLast((m) => m.a === a && m.tipo === tipo);
  if (!messaggio) throw new Error(`nessun messaggio ${tipo} arrivato a ${a}`);
  return messaggio;
}
const codiceIn = (testo: string) => /\b(\d{6})\b/.exec(testo)?.[1] ?? "";
const sbagliato = (giusto: string) => (giusto === "000000" ? "111111" : "000000");

// Marta (o un altro cliente) chiede il codice ed entra; restituisce il cookie della sessione.
async function entraConIlCodice(scritto: string, a = scritto) {
  expect((await chiediCodice(accesso, richiesta(), scritto)).esito).toBe("inviato");
  const esito = await entra(accesso, richiesta(), scritto, codiceIn(ultimo(a, "codice").testo));
  if (esito.esito !== "entrato") throw new Error(`non è entrata: ${esito.esito}`);
  return esito.intestazioni.getSetCookie().map((c) => c.split(";")[0] ?? "").join("; ");
}

// Una passkey di Marta, scritta nel database: le passkey dei clienti arriveranno dal profilo.
async function passkeyPer(personaId: string, nome = "Safari su iPhone") {
  await prova.pool.query(
    `insert into passkey (account_id, nome, chiave_pubblica, id_credenziale, contatore, tipo_dispositivo, salvata_altrove)
     values ($1, $2, 'chiave', $3, 0, 'multiDevice', true)`,
    [await accountDi(personaId), nome, `credenziale-${String(Math.random())}`],
  );
}

async function sbagliaFinoAlFermo(scritto: string, a: string) {
  for (let giro = 0; giro < 4; giro += 1) {
    await prova.pool.query(
      "update limite_di_accesso set pausa_fino_al = null, codici_chiesti = '{}' where account_id = (select id from account where email = $1)",
      [LUCA],
    );
    expect((await chiediCodice(accesso, richiesta(), scritto)).esito).toBe("inviato");
    const giusto = codiceIn(ultimo(a, "codice").testo);
    for (let tentativo = 0; tentativo < 3; tentativo += 1) {
      const esito = await entra(accesso, richiesta(), scritto, sbagliato(giusto));
      if (esito.esito === "fermo") return;
      if (esito.esito === "pausa" || esito.esito === "esaurito") break;
    }
  }
  throw new Error("l'entrata non si è fermata");
}

async function operatore(id: string): Promise<Operatore> {
  const [chi] = await righe<{ accountId: string; agenziaId: string; nome: string; cognome: string }>(
    `select a.id as "accountId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [id],
  );
  if (!chi) throw new Error(`nessun operatore ${id}`);
  return { ...chi, accountDiLavoroId: id };
}

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  // Un'altra agenzia con la sua operatrice, e un cliente con il solo cellulare.
  await prova.pool.query(
    `insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri');
     insert into account (tipo, account_di_lavoro_id, email, email_verificata)
       values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true);
     insert into persona (id, agenzia_id, nome, cognome)
       select '${ID_SENZA_EMAIL}', agenzia_id, 'Gino', 'Senzamail' from persona where id = '${ID_MARTA}';
     insert into account (tipo, persona_id, email, email_verificata, cellulare, cellulare_verificato)
       values ('cliente', '${ID_SENZA_EMAIL}', 'senza-email-gino@connetto.invalid', false, '+393385550111', true)`,
  );
  accesso = creaAccesso(prova.db);
  sara = await operatore(ID_SARA);
  paola = await operatore(ID_PAOLA);
});

afterAll(async () => {
  await prova.chiudi();
});

beforeEach(async () => {
  svuotaMessaggiFinti();
  // I fatti non si cancellano (lo rifiuta il database): ogni prova riparte da account nuovi di zecca per Marta e Luca.
  await prova.pool.query(
    `delete from sessione; delete from verifica; delete from limite_di_accesso; delete from limite_richieste;
     delete from sms_del_giorno; delete from passkey; delete from cambio_di_recapito;
     update account set fermato_il = null;
     update account set email = 'marta.ferri@esempio.it', email_verificata = true, cellulare = '${CELLULARE_MARTA}',
       cellulare_verificato = true where persona_id = '${ID_MARTA}';
     update account set cellulare = '${CELLULARE_LUCA}' where persona_id = '${ID_LUCA}'`,
  );
});

describe("«Ferma l'accesso»", () => {
  test("Sara ferma l'accesso di Marta: motivo, chi e quando restano, Marta esce da tutti i dispositivi e riceve l'avviso", async () => {
    const cookie = await entraConIlCodice(MARTA);
    await entraConIlCodice(MARTA);
    expect(await sessioniDi(ID_MARTA)).toBe(2);
    svuotaMessaggiFinti();
    const prima = await fattiDi(ID_MARTA);

    expect(await fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "perso-o-rubato" })).toEqual({ esito: "fermato" });

    expect(await sessioniDi(ID_MARTA)).toBe(0);
    const pagina = new Request(`${ORIGINE}/casa`, { headers: { cookie } });
    expect(await clienteEntrato(pagina)).toBeNull();
    const fatti = await fattiDi(ID_MARTA);
    expect(fatti.slice(prima.length)).toEqual([
      expect.objectContaining({ tipo: "fermato", motivo: "perso-o-rubato", nota: null, da_lavoro_id: ID_SARA }),
    ]);
    const scheda = await schedaDiAccesso(prova.db, sara, ID_MARTA);
    expect(scheda?.stato).toEqual({
      tipo: "fermato",
      il: expect.any(Date) as Date,
      da: "Sara Bianchi",
      motivo: "perso-o-rubato",
      nota: null,
    });
    // L'avviso va all'email, se c'è, e non dice il motivo, che resta a ƎE.
    const avviso = ultimo(MARTA, "accesso-fermato");
    expect(avviso.canale).toBe("email");
    expect(avviso.testo).toContain("ƎE ha fermato l'accesso");
    expect(avviso.testo).not.toMatch(/rubat|pers[oi]/);
  });

  test("senza motivo non si ferma niente; con «altro» serve la riga scritta", async () => {
    expect(await fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "" })).toEqual({ esito: "motivo-mancante" });
    expect(await fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "qualsiasi" })).toEqual({ esito: "motivo-mancante" });
    expect(await fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "altro", nota: "   " })).toEqual({ esito: "nota-mancante" });
    expect((await schedaDiAccesso(prova.db, sara, ID_MARTA))?.stato.tipo).toBe("attivo");
    expect(messaggiFinti()).toEqual([]);
    expect(await fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "altro", nota: "  Ha chiesto una pausa  " })).toEqual({
      esito: "fermato",
    });
    expect((await fattiDi(ID_MARTA)).at(-1)).toEqual(expect.objectContaining({ motivo: "altro", nota: "Ha chiesto una pausa" }));
  });

  test("da fermo il codice parte come sempre, ma anche quello giusto non apre: «Il tuo accesso è fermo»", async () => {
    await fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "perso-o-rubato" });
    svuotaMessaggiFinti();
    // Chi ha il telefono rubato chiede il codice: stessa risposta di sempre, il codice arriva.
    expect(await chiediCodice(accesso, richiesta(), "347 555 0101")).toEqual({
      esito: "inviato",
      tipo: "cellulare",
      verso: "347 555 0101",
      smsFiniti: false,
    });
    const giusto = codiceIn(ultimo(CELLULARE_MARTA, "codice").testo);
    // Un codice sbagliato si legge come per tutti: da fuori non si capisce che è fermo.
    expect(await entra(accesso, richiesta(), "347 555 0101", sbagliato(giusto))).toEqual({ esito: "sbagliato", restano: 2 });
    expect(await entra(accesso, richiesta(), "347 555 0101", giusto)).toEqual({ esito: "fermato", il: expect.any(Date) as Date });
    expect(await sessioniDi(ID_MARTA)).toBe(0);
    expect(messaggiFinti().filter((m) => m.tipo === "avviso-accesso")).toEqual([]);
  });

  test("da fermo nessuna sessione nasce, da nessuna strada: il database la rifiuta anche senza passare dalla libreria", async () => {
    await fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "chiesto" });
    await expect(
      prova.pool.query(
        "insert into sessione (account_id, token, scade_il) values ($1, 'a-mano', now() + interval '1 day')",
        [await accountDi(ID_MARTA)],
      ),
    ).rejects.toThrow(/accesso fermo/);
  });

  test("da fermo niente passkey: con l'account fermo la passkey giusta non apre", async () => {
    // Un account di lavoro con la sua passkey: è la strada della passkey che esiste oggi. Si ferma dal database.
    const invito = await creaInvito(prova.db, "sara.bianchi@ee-esempio.it");
    if (invito.esito !== "creato") throw new Error("invito");
    const autenticatore = creaAutenticatore();
    const cookie = new Map<string, string>();
    const ricevi = (intestazioni: Headers) => {
      for (const riga of intestazioni.getSetCookie()) {
        const [nome = "", ...valore] = (riga.split(";")[0] ?? "").split("=");
        cookie.set(nome, valore.join("="));
      }
    };
    const dalBrowser = () =>
      new Request(`${ORIGINE}/lavoro/entra`, {
        method: "POST",
        headers: { origin: ORIGINE, cookie: [...cookie].map(([n, v]) => `${n}=${v}`).join("; ") },
      });
    const aperto = await apriInvito(accesso, dalBrowser(), invito.codice);
    if (aperto.esito !== "valido") throw new Error("invito non valido");
    ricevi(aperto.intestazioni);
    expect((await creaPasskeyConInvito(accesso, dalBrowser(), autenticatore.crea(aperto.opzioni, ORIGINE))).esito).toBe("creata");
    await prova.pool.query("delete from sessione; update account set fermato_il = now() where email = 'sara.bianchi@ee-esempio.it'");
    cookie.clear();
    const opzioni = await opzioniPerEntrare(accesso, dalBrowser());
    if (opzioni.esito !== "pronte") throw new Error("opzioni");
    ricevi(opzioni.intestazioni);
    expect((await entraConLaPasskey(accesso, dalBrowser(), autenticatore.firma(opzioni.opzioni, ORIGINE))).esito).toBe("non-riuscita");
    expect(await quanti("sessione")).toBe(0);
  });

  test("fermare due volte non scrive due fatti né manda due avvisi, anche insieme", async () => {
    const esiti = await Promise.all(
      Array.from({ length: 6 }, () => fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "non-suo" })),
    );
    expect(esiti.filter((e) => e.esito === "fermato")).toHaveLength(1);
    expect(esiti.filter((e) => e.esito === "gia-fermo")).toHaveLength(5);
    expect((await fattiDi(ID_MARTA)).filter((f) => f.tipo === "fermato" && f.motivo === "non-suo")).toHaveLength(1);
    expect(messaggiFinti().filter((m) => m.tipo === "accesso-fermato")).toHaveLength(1);
  });

  test("«Ferma» e un'entrata nello stesso momento: alla fine Marta è ferma e senza sessioni", async () => {
    // L'entrata legge «non fermo» mentre «Ferma» sta finendo: senza il lucchetto nel database la sessione resterebbe.
    expect((await chiediCodice(accesso, richiesta(), MARTA)).esito).toBe("inviato");
    const giusto = codiceIn(ultimo(MARTA, "codice").testo);
    const registro: string[] = [];
    const spie = (["error", "warn", "log", "info"] as const).map((livello) =>
      vi.spyOn(console, livello).mockImplementation((...parti: unknown[]) => {
        registro.push(parti.map((p) => (p instanceof Error ? `${p.message} ${String(p.cause)}` : String(p))).join(" "));
      }),
    );
    const ferma = await prova.pool.connect();
    try {
      await ferma.query("begin");
      await ferma.query("update account set fermato_il = now() where persona_id = $1", [ID_MARTA]);
      await ferma.query("delete from sessione where account_id = (select id from account where persona_id = $1)", [ID_MARTA]);
      const entrata = entra(accesso, richiesta(), MARTA, giusto);
      await new Promise((fatto) => setTimeout(fatto, 300));
      await ferma.query("commit");
      expect((await entrata).esito).toBe("fermato");
    } finally {
      ferma.release();
      for (const spia of spie) spia.mockRestore();
    }
    expect(await sessioniDi(ID_MARTA)).toBe(0);
    // Il rifiuto del database non finisce nel registro con la query: né il token della sessione, né chi, né da dove
    // (ARCHITECTURE.md, «Registri»).
    expect(registro.join("\n")).not.toMatch(/params|insert into|Mozilla|127\.0\.0\.1|esempio\.it|SERVER_ERROR/);
  });

  test("«Ferma» e tante entrate insieme, più volte: mai una sessione dopo il blocco", async () => {
    for (let giro = 0; giro < 8; giro += 1) {
      await prova.pool.query("delete from limite_di_accesso; update account set fermato_il = null");
      expect((await chiediCodice(accesso, richiesta(), MARTA)).esito).toBe("inviato");
      const giusto = codiceIn(ultimo(MARTA, "codice").testo);
      await Promise.all([
        entra(accesso, richiesta(), MARTA, giusto),
        fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "non-suo" }),
      ]);
      expect(await sessioniDi(ID_MARTA)).toBe(0);
    }
  });

  test("l'operatrice di un'altra agenzia non trova Marta e non la può fermare", async () => {
    expect(await schedaDiAccesso(prova.db, paola, ID_MARTA)).toBeNull();
    expect(await fermaLAccesso(accesso, paola, ID_MARTA, { motivo: "chiesto" })).toEqual({ esito: "non-trovata" });
    expect(await riapriLAccesso(accesso, paola, ID_MARTA, {})).toEqual({ esito: "non-trovata" });
    expect(
      await mandaCodiceDelCambio(accesso, paola, ID_MARTA, { canale: "cellulare", scritto: "347 555 0182", documento: true }),
    ).toEqual({ esito: "non-trovata" });
    expect(await confermaCambio(accesso, paola, ID_MARTA, { canale: "cellulare", codice: "123456" })).toEqual({
      esito: "non-trovata",
    });
    expect((await schedaDiAccesso(prova.db, sara, ID_MARTA))?.stato.tipo).toBe("attivo");
  });

  // La scheda è una richiesta preparata (sessione 7e): sullo stesso collegamento il testo deve restare uguale, e dalla sesta volta
  // PostgreSQL può usare un piano solo per tutti. Ognuno legge comunque solo ciò che è suo, e di quel giorno.
  test("con un collegamento solo, molte aperture: due persone, due operatrici e due giorni leggono ognuno il suo", async () => {
    await prova.pool.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Irma', 'Dellaltra')", [ID_DELL_ALTRA, ID_ALTRA_AGENZIA]);
    // L'affitto di Luca comincia più in là del primo dei due giorni: la scheda dice cose diverse.
    const casi = [sara, paola].flatMap((chi) => [ID_MARTA, ID_LUCA, ID_DELL_ALTRA].flatMap((persona) => ["2020-01-01", "2027-03-04"].map((oggi) => ({ chi, persona, oggi }))));
    const conUnCollegamento = async <T>(leggi: (db: Database, pool: pg.Pool) => Promise<T>) => {
      const pool = new pg.Pool({ connectionString: prova.url, max: 1 });
      try {
        return await leggi(drizzle(pool, { schema }), pool);
      } finally {
        await pool.end();
      }
    };
    // Ognuna letta per prima, su un collegamento suo.
    const attese: Awaited<ReturnType<typeof schedaDiAccesso>>[] = [];
    for (const { chi, persona, oggi } of casi) attese.push(await conUnCollegamento((db) => schedaDiAccesso(db, chi, persona, { oggi })));
    expect(attese.map((s) => s?.nome)).toEqual(["Marta", "Marta", "Luca", "Luca", undefined, undefined, undefined, undefined, undefined, undefined, "Irma", "Irma"]);
    expect(attese[2]).not.toEqual(attese[3]);
    await conUnCollegamento(async (db, pool) => {
      for (let giro = 0; giro < 3; giro += 1) {
        for (const [n, { chi, persona, oggi }] of casi.entries()) expect(await schedaDiAccesso(db, chi, persona, { oggi }), `${chi.nome}, ${persona}, ${oggi}`).toEqual(attese[n]);
      }
      // È davvero preparata, una volta sola.
      const { rows } = await pool.query("select (custom_plans + generic_plans)::int as aperture from pg_prepared_statements where name = 'scheda_di_accesso'");
      expect(rows).toEqual([{ aperture: 3 * casi.length }]);
      // E con il piano per tutti, imposto, legge ancora le stesse cose.
      await pool.query("set plan_cache_mode = force_generic_plan");
      for (const [n, { chi, persona, oggi }] of casi.entries()) expect(await schedaDiAccesso(db, chi, persona, { oggi })).toEqual(attese[n]);
    });
  });

  test("un identificativo che non è di una persona, o è scritto male, non trova niente e non dà errore", async () => {
    expect(await schedaDiAccesso(prova.db, sara, "non-un-uuid")).toBeNull();
    expect(await schedaDiAccesso(prova.db, sara, "00000000-0000-4000-8000-000000000999")).toBeNull();
    expect(await fermaLAccesso(accesso, sara, "x'; drop table account; --", { motivo: "chiesto" })).toEqual({
      esito: "non-trovata",
    });
  });
});

describe("«Riapri l'accesso»", () => {
  test("un accesso fermo senza il suo fatto (cambiato a mano nel database) si vede fermo e si può riaprire", async () => {
    // Su Luca, che nelle prove prima non è mai stato fermato da ƎE: nessun fatto «fermato» da cui leggere il motivo.
    await prova.pool.query("update account set fermato_il = now() where persona_id = $1", [ID_LUCA]);
    expect((await schedaDiAccesso(prova.db, sara, ID_LUCA))?.stato).toEqual(
      expect.objectContaining({ tipo: "fermato", motivo: "altro" }),
    );
    expect(await riapriLAccesso(accesso, sara, ID_LUCA, {})).toEqual({ esito: "riaperto", passkey: 0 });
    expect((await schedaDiAccesso(prova.db, sara, ID_LUCA))?.stato.tipo).toBe("attivo");
  });

  test("riaprire: Marta entra di nuovo con il codice, le sue passkey si cancellano, il fatto resta", async () => {
    await passkeyPer(ID_MARTA);
    await passkeyPer(ID_MARTA, "Chrome su Android");
    await fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "non-suo" });
    expect((await schedaDiAccesso(prova.db, sara, ID_MARTA))?.passkey).toBe(2);

    expect(await riapriLAccesso(accesso, sara, ID_MARTA, {})).toEqual({ esito: "riaperto", passkey: 2 });

    expect(await quanti("passkey where account_id = $1", [await accountDi(ID_MARTA)])).toBe(0);
    expect((await fattiDi(ID_MARTA)).at(-1)).toEqual(
      expect.objectContaining({ tipo: "riaperto", motivo: "non-suo", passkey_cancellate: 2, da_lavoro_id: ID_SARA }),
    );
    expect((await schedaDiAccesso(prova.db, sara, ID_MARTA))?.stato.tipo).toBe("attivo");
    await entraConIlCodice(MARTA);
    expect(await sessioniDi(ID_MARTA)).toBe(1);
  });

  test("con il telefono rubato la riapertura chiede la scelta: «L'ha ritrovato: riapri»", async () => {
    await fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "perso-o-rubato" });
    expect(await riapriLAccesso(accesso, sara, ID_MARTA, {})).toEqual({ esito: "serve-la-scelta" });
    expect((await schedaDiAccesso(prova.db, sara, ID_MARTA))?.stato.tipo).toBe("fermato");
    expect(await riapriLAccesso(accesso, sara, ID_MARTA, { ritrovato: true })).toEqual({ esito: "riaperto", passkey: 0 });
  });

  test("riaprire chi non è fermo non fa niente; due riaperture insieme scrivono un fatto solo", async () => {
    expect(await riapriLAccesso(accesso, sara, ID_MARTA, {})).toEqual({ esito: "non-fermo" });
    await fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "chiesto" });
    const prima = (await fattiDi(ID_MARTA)).length;
    const esiti = await Promise.all(Array.from({ length: 5 }, () => riapriLAccesso(accesso, sara, ID_MARTA, {})));
    expect(esiti.filter((e) => e.esito === "riaperto")).toHaveLength(1);
    expect(esiti.filter((e) => e.esito === "non-fermo")).toHaveLength(4);
    expect((await fattiDi(ID_MARTA)).length).toBe(prima + 1);
  });

  test("il blocco dopo 10 codici sbagliati: «Fermo da solo», e la riapertura azzera gli errori di fila; le passkey restano", async () => {
    await passkeyPer(ID_LUCA);
    await sbagliaFinoAlFermo(LUCA, LUCA);
    const scheda = await schedaDiAccesso(prova.db, sara, ID_LUCA);
    expect(scheda?.stato).toEqual({ tipo: "fermo-da-solo", il: expect.any(Date) as Date });
    // Chi provava a indovinare ha chiesto anche 10 codici oggi: dopo la riapertura Luca, al telefono con Sara, ne
    // chiede uno subito, senza aspettare domani.
    await prova.pool.query(
      "update limite_di_accesso set codici_chiesti = array_fill(now(), array[10]) where account_id = $1",
      [await accountDi(ID_LUCA)],
    );

    expect(await riapriLAccesso(accesso, sara, ID_LUCA, {})).toEqual({ esito: "riaperto", passkey: 0 });
    expect(await quanti("passkey where account_id = $1", [await accountDi(ID_LUCA)])).toBe(1);
    expect((await fattiDi(ID_LUCA)).at(-1)).toEqual(expect.objectContaining({ tipo: "riaperto", motivo: "fermo-da-solo" }));
    // Gli errori di fila e i codici chiesti ripartono da zero: il primo errore dopo la riapertura non ferma di nuovo.
    expect((await chiediCodice(accesso, richiesta(), LUCA)).esito).toBe("inviato");
    const giusto = codiceIn(ultimo(LUCA, "codice").testo);
    expect(await entra(accesso, richiesta(), LUCA, sbagliato(giusto))).toEqual({ esito: "sbagliato", restano: 2 });
    expect((await entra(accesso, richiesta(), LUCA, giusto)).esito).toBe("entrato");
  });

  test("fermato da ƎE e anche fermo da solo: una riapertura toglie tutti e due", async () => {
    await fermaLAccesso(accesso, sara, ID_LUCA, { motivo: "non-suo" });
    await sbagliaFinoAlFermo(LUCA, LUCA);
    expect((await schedaDiAccesso(prova.db, sara, ID_LUCA))?.stato.tipo).toBe("fermato");
    expect(await riapriLAccesso(accesso, sara, ID_LUCA, {})).toEqual({ esito: "riaperto", passkey: 0 });
    await entraConIlCodice(LUCA);
  });
});

describe("cambio di email e cellulare al banco", () => {
  test("senza il documento spuntato non parte niente", async () => {
    expect(
      await mandaCodiceDelCambio(accesso, sara, ID_MARTA, { canale: "cellulare", scritto: "347 555 0182", documento: false }),
    ).toEqual({ esito: "documento-mancante" });
    expect(messaggiFinti()).toEqual([]);
    expect(await quanti("cambio_di_recapito")).toBe(0);
  });

  test("numeri ed email che non vanno: scritti male, uguali a quelli di ora, già di un altro account", async () => {
    const manda = (canale: "email" | "cellulare", scritto: string) =>
      mandaCodiceDelCambio(accesso, sara, ID_MARTA, { canale, scritto, documento: true });
    expect(await manda("cellulare", "12")).toEqual({ esito: "non-valido" });
    expect(await manda("cellulare", "marta@esempio.it")).toEqual({ esito: "non-valido" });
    expect(await manda("email", "347 555 0182")).toEqual({ esito: "non-valido" });
    expect(await manda("cellulare", "347-555-0101")).toEqual({ esito: "uguale" });
    expect(await manda("email", "Marta.Ferri@Esempio.it")).toEqual({ esito: "uguale" });
    expect(await manda("cellulare", "349 555 0103")).toEqual({ esito: "gia-usato" });
    expect(await manda("email", LUCA)).toEqual({ esito: "gia-usato" });
    expect(await manda("email", "sara.bianchi@ee-esempio.it")).toEqual({ esito: "gia-usato" });
    expect(messaggiFinti()).toEqual([]);
  });

  test("Marta cambia il cellulare: il codice va al numero nuovo, poi il numero cambia, lei esce dappertutto e il vecchio riceve l'avviso", async () => {
    await entraConIlCodice(MARTA);
    await chiediCodice(accesso, richiesta(), "347 555 0101");
    svuotaMessaggiFinti();
    const smsPrima = await smsDiOggi();

    expect(
      await mandaCodiceDelCambio(accesso, sara, ID_MARTA, { canale: "cellulare", scritto: "347 555 0182", documento: true }),
    ).toEqual({ esito: "partito", verso: "347 555 0182" });
    const sms = ultimo(NUOVO_CELLULARE, "codice-cambio");
    expect(sms.canale).toBe("sms");
    // Il codice del cambio passa dal tetto degli SMS del giorno, come ogni SMS.
    expect(await smsDiOggi()).toBe(smsPrima + 1);
    // Finché il codice non è confermato non cambia niente.
    expect((await schedaDiAccesso(prova.db, sara, ID_MARTA))?.cellulare).toBe(CELLULARE_MARTA);
    expect(await sessioniDi(ID_MARTA)).toBe(1);
    // Il cambio in corso si legge sempre, senza il foglio aperto: la pagina della persona dice quando il codice è
    // partito e fino a quando vale (suggerimento dei clienti simulati, 19/12/2026).
    const [inCorso, ...altri] = (await schedaDiAccesso(prova.db, sara, ID_MARTA))?.cambi ?? [];
    expect(altri).toEqual([]);
    expect(inCorso && { canale: inCorso.canale, verso: inCorso.verso, riapre: inCorso.riapre }).toEqual({
      canale: "cellulare",
      verso: "347 555 0182",
      riapre: false,
    });
    expect(inCorso?.partitoIl).toBeInstanceOf(Date);
    expect((inCorso?.scadeIl.getTime() ?? 0) - (inCorso?.partitoIl.getTime() ?? 0)).toBe(10 * 60_000);

    expect(await confermaCambio(accesso, sara, ID_MARTA, { canale: "cellulare", codice: codiceIn(sms.testo) })).toEqual({
      esito: "cambiato",
      avvisoPartito: true,
      riaperto: false,
    });

    const scheda = await schedaDiAccesso(prova.db, sara, ID_MARTA);
    expect(scheda?.cellulare).toBe(NUOVO_CELLULARE);
    expect(scheda?.cambi).toEqual([]);
    expect(await sessioniDi(ID_MARTA)).toBe(0);
    expect((await fattiDi(ID_MARTA)).at(-1)).toEqual(
      expect.objectContaining({
        tipo: "recapito-cambiato",
        canale: "cellulare",
        prima: CELLULARE_MARTA,
        dopo: NUOVO_CELLULARE,
        da_lavoro_id: ID_SARA,
      }),
    );
    // L'avviso al vecchio numero: dice il nuovo coperto, mai il codice.
    const avviso = ultimo(CELLULARE_MARTA, "recapito-cambiato");
    expect(avviso.canale).toBe("sms");
    expect(avviso.testo).toContain("347 •••• 182");
    expect(avviso.testo).not.toContain("555 0182");
    // Il codice chiesto prima verso il vecchio numero non vale più; con il vecchio numero il codice non parte.
    expect(await quanti("verifica where identificativo like $1", [`%${CELLULARE_MARTA}`])).toBe(0);
    svuotaMessaggiFinti();
    expect((await chiediCodice(accesso, richiesta(), "347 555 0101")).esito).toBe("inviato");
    expect(messaggiFinti()).toEqual([]);
    // Marta entra con un codice arrivato al numero nuovo.
    await entraConIlCodice("347 555 0182", NUOVO_CELLULARE);
  });

  test("Marta cambia l'email: l'avviso va alla vecchia email", async () => {
    expect(
      await mandaCodiceDelCambio(accesso, sara, ID_MARTA, { canale: "email", scritto: " Marta.F@Esempio.it ", documento: true }),
    ).toEqual({ esito: "partito", verso: "marta.f@esempio.it" });
    const codice = codiceIn(ultimo("marta.f@esempio.it", "codice-cambio").testo);
    expect(await confermaCambio(accesso, sara, ID_MARTA, { canale: "email", codice })).toEqual({
      esito: "cambiato",
      avvisoPartito: true,
      riaperto: false,
    });
    expect(ultimo(MARTA, "recapito-cambiato").testo).toContain("m•••@esempio.it");
    expect((await fattiDi(ID_MARTA)).at(-1)).toEqual(
      expect.objectContaining({ canale: "email", prima: MARTA, dopo: "marta.f@esempio.it" }),
    );
    await entraConIlCodice("marta.f@esempio.it");
  });

  test("chi aveva solo il cellulare aggiunge l'email: nessun avviso a un'email che non c'era", async () => {
    expect(
      await mandaCodiceDelCambio(accesso, sara, ID_SENZA_EMAIL, { canale: "email", scritto: "gino@esempio.it", documento: true }),
    ).toEqual({ esito: "partito", verso: "gino@esempio.it" });
    const codice = codiceIn(ultimo("gino@esempio.it", "codice-cambio").testo);
    expect(await confermaCambio(accesso, sara, ID_SENZA_EMAIL, { canale: "email", codice })).toEqual({
      esito: "cambiato",
      avvisoPartito: false,
      riaperto: false,
    });
    expect(messaggiFinti().filter((m) => m.tipo === "recapito-cambiato")).toEqual([]);
    expect((await fattiDi(ID_SENZA_EMAIL)).at(-1)).toEqual(expect.objectContaining({ prima: null, dopo: "gino@esempio.it" }));
  });

  test("il codice del cambio: 3 tentativi, 10 minuti, e un codice nuovo sostituisce quello prima", async () => {
    const manda = () =>
      mandaCodiceDelCambio(accesso, sara, ID_MARTA, { canale: "cellulare", scritto: "347 555 0182", documento: true });
    const conferma = (codice: string) => confermaCambio(accesso, sara, ID_MARTA, { canale: "cellulare", codice });
    expect(await conferma("123456")).toEqual({ esito: "nessun-cambio" });
    await manda();
    const giusto = codiceIn(ultimo(NUOVO_CELLULARE, "codice-cambio").testo);
    expect(await conferma("12")).toEqual({ esito: "non-valido" });
    expect(await conferma(sbagliato(giusto))).toEqual({ esito: "sbagliato", restano: 2 });
    expect(await conferma(sbagliato(giusto))).toEqual({ esito: "sbagliato", restano: 1 });
    expect(await conferma(sbagliato(giusto))).toEqual({ esito: "esaurito" });
    expect(await conferma(giusto)).toEqual({ esito: "esaurito" });
    // Un codice esaurito o scaduto non è più «in attesa»: la pagina della persona non lo dice.
    expect((await schedaDiAccesso(prova.db, sara, ID_MARTA))?.cambi).toEqual([]);

    await manda();
    const primo = codiceIn(ultimo(NUOVO_CELLULARE, "codice-cambio").testo);
    await manda();
    const secondo = codiceIn(ultimo(NUOVO_CELLULARE, "codice-cambio").testo);
    if (primo !== secondo) expect(await conferma(primo)).toEqual({ esito: "sbagliato", restano: 2 });
    await prova.pool.query("update cambio_di_recapito set scade_il = now() - interval '1 second'");
    expect(await conferma(secondo)).toEqual({ esito: "scaduto" });
    expect((await schedaDiAccesso(prova.db, sara, ID_MARTA))?.cambi).toEqual([]);
    expect((await schedaDiAccesso(prova.db, sara, ID_MARTA))?.cellulare).toBe(CELLULARE_MARTA);
  });

  test("il codice del cambio per SMS passa dal tetto del giorno: oltre il tetto non parte", async () => {
    await prova.pool.query(
      "insert into sms_del_giorno (giorno, quanti) values ((now() at time zone 'Europe/Rome')::date, 20)",
    );
    expect(
      await mandaCodiceDelCambio(accesso, sara, ID_MARTA, { canale: "cellulare", scritto: "347 555 0182", documento: true }),
    ).toEqual({ esito: "sms-finiti" });
    expect(messaggiFinti()).toEqual([]);
    expect(await quanti("cambio_di_recapito")).toBe(0);
  });

  test("dal foglio di «Riapri», con il telefono rubato: il cambio del numero riapre l'accesso alla fine", async () => {
    await passkeyPer(ID_MARTA);
    await fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "perso-o-rubato" });
    expect(
      await mandaCodiceDelCambio(accesso, sara, ID_MARTA, {
        canale: "cellulare",
        scritto: "347 555 0182",
        documento: true,
        riapre: true,
      }),
    ).toEqual({ esito: "partito", verso: "347 555 0182" });
    // Il codice del cambio arriva anche se l'accesso è fermo: è Sara che lo chiede, al banco.
    const codice = codiceIn(ultimo(NUOVO_CELLULARE, "codice-cambio").testo);
    expect(await confermaCambio(accesso, sara, ID_MARTA, { canale: "cellulare", codice })).toEqual({
      esito: "cambiato",
      avvisoPartito: true,
      riaperto: true,
    });
    const fatti = await fattiDi(ID_MARTA);
    expect(fatti.slice(-2)).toEqual([
      expect.objectContaining({ tipo: "recapito-cambiato", prima: CELLULARE_MARTA, dopo: NUOVO_CELLULARE }),
      expect.objectContaining({ tipo: "riaperto", motivo: "perso-o-rubato", passkey_cancellate: 1 }),
    ]);
    expect((await schedaDiAccesso(prova.db, sara, ID_MARTA))?.stato.tipo).toBe("attivo");
    await entraConIlCodice("347 555 0182", NUOVO_CELLULARE);
  });

  test("due conferme dello stesso cambio insieme: il numero cambia una volta, un fatto, un avviso", async () => {
    await mandaCodiceDelCambio(accesso, sara, ID_MARTA, { canale: "cellulare", scritto: "347 555 0182", documento: true });
    const codice = codiceIn(ultimo(NUOVO_CELLULARE, "codice-cambio").testo);
    const prima = (await fattiDi(ID_MARTA)).length;
    const esiti = await Promise.all(
      Array.from({ length: 3 }, () => confermaCambio(accesso, sara, ID_MARTA, { canale: "cellulare", codice })),
    );
    expect(esiti.filter((e) => e.esito === "cambiato")).toHaveLength(1);
    expect((await fattiDi(ID_MARTA)).length).toBe(prima + 1);
    expect(messaggiFinti().filter((m) => m.tipo === "recapito-cambiato")).toHaveLength(1);
  });

  test("due cambi insieme verso lo stesso numero, per due persone: uno solo riesce", async () => {
    await mandaCodiceDelCambio(accesso, sara, ID_MARTA, { canale: "cellulare", scritto: "347 555 0199", documento: true });
    const codiceMarta = codiceIn(ultimo("+393475550199", "codice-cambio").testo);
    await mandaCodiceDelCambio(accesso, sara, ID_LUCA, { canale: "cellulare", scritto: "347 555 0199", documento: true });
    const codiceLuca = codiceIn(ultimo("+393475550199", "codice-cambio").testo);
    const prima = (await fattiDi(ID_MARTA)).length + (await fattiDi(ID_LUCA)).length;
    const esiti = await Promise.all([
      confermaCambio(accesso, sara, ID_MARTA, { canale: "cellulare", codice: codiceMarta }),
      confermaCambio(accesso, sara, ID_LUCA, { canale: "cellulare", codice: codiceLuca }),
    ]);
    expect(esiti.map((e) => e.esito).sort()).toEqual(["cambiato", "gia-usato"]);
    // Chi non è riuscito tiene il numero di prima, e c'è un fatto solo in più.
    const cellulari = await righe<{ cellulare: string }>(
      "select cellulare from account where persona_id in ($1, $2) order by cellulare",
      [ID_MARTA, ID_LUCA],
    );
    const vincitore = esiti[0].esito === "cambiato" ? CELLULARE_LUCA : CELLULARE_MARTA;
    expect(cellulari.map((r) => r.cellulare).sort()).toEqual(["+393475550199", vincitore].sort());
    expect((await fattiDi(ID_MARTA)).length + (await fattiDi(ID_LUCA)).length).toBe(prima + 1);
  });

  test("due cambi di email e cellulare della stessa persona insieme: tutti e due restano, ciascuno con il suo «prima»", async () => {
    await mandaCodiceDelCambio(accesso, sara, ID_MARTA, { canale: "cellulare", scritto: "347 555 0182", documento: true });
    await mandaCodiceDelCambio(accesso, sara, ID_MARTA, { canale: "email", scritto: "marta.f@esempio.it", documento: true });
    const esiti = await Promise.all([
      confermaCambio(accesso, sara, ID_MARTA, {
        canale: "cellulare",
        codice: codiceIn(ultimo(NUOVO_CELLULARE, "codice-cambio").testo),
      }),
      confermaCambio(accesso, sara, ID_MARTA, {
        canale: "email",
        codice: codiceIn(ultimo("marta.f@esempio.it", "codice-cambio").testo),
      }),
    ]);
    expect(esiti.map((e) => e.esito)).toEqual(["cambiato", "cambiato"]);
    const scheda = await schedaDiAccesso(prova.db, sara, ID_MARTA);
    expect([scheda?.email, scheda?.cellulare]).toEqual(["marta.f@esempio.it", NUOVO_CELLULARE]);
    expect((await fattiDi(ID_MARTA)).slice(-2)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ canale: "cellulare", prima: CELLULARE_MARTA, dopo: NUOVO_CELLULARE }),
        expect.objectContaining({ canale: "email", prima: MARTA, dopo: "marta.f@esempio.it" }),
      ]),
    );
  });
});

describe("i fatti dell'accesso non si cambiano", () => {
  test("il database rifiuta di modificare o cancellare un fatto", async () => {
    await fermaLAccesso(accesso, sara, ID_MARTA, { motivo: "chiesto" });
    await expect(prova.pool.query("update fatto set motivo = 'altro'")).rejects.toThrow(/quaderno/);
    await expect(prova.pool.query("delete from fatto")).rejects.toThrow(/quaderno/);
  });

  test("«Modifiche»: i fatti dell'accesso dal più recente, con chi e quando", async () => {
    await fermaLAccesso(accesso, sara, ID_LUCA, { motivo: "chiesto" });
    await riapriLAccesso(accesso, sara, ID_LUCA, {});
    const modifiche = (await schedaDiAccesso(prova.db, sara, ID_LUCA))?.modifiche ?? [];
    expect(modifiche.slice(0, 2)).toEqual([
      expect.objectContaining({ tipo: "riaperto", da: "Sara Bianchi", il: expect.any(Date) as Date }),
      expect.objectContaining({ tipo: "fermato", motivo: "chiesto", da: "Sara Bianchi" }),
    ]);
  });
});
