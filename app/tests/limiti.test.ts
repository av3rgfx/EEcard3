import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli } from "../prova/via-dei-tigli";
import { creaAccesso, type Accesso } from "../src/accesso/auth.server";
import { chiediCodice, entra, type EsitoEntra } from "../src/accesso/entrata.server";
import { FRENO_RICHIESTE, FRENO_TENTATIVI, SMS_AL_GIORNO } from "../src/accesso/limiti.server";
import { applicaMigrazioni } from "../src/db.server";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { databaseVuoto } from "./aiuto";

// I limiti dell'entrata con il codice (ARCHITECTURE.md, «Accesso»; DESIGN.md, «Codice sbagliato», messaggi 1–7;
// storia 1, passo 7). Il tempo che passa si simula spostando indietro le ore salvate nel database.
const LUCA = "luca.benassi@esempio.it";
const CELLULARE_LUCA = "+393495550103";
const SCONOSCIUTA = "nessuno@esempio.it";
const MANUTENZIONE = "manutenzione@esempio.it";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let accesso: Accesso;

const richiesta = (intestazioni: Record<string, string> = {}) =>
  new Request("http://127.0.0.1:5173/entra", {
    method: "POST",
    headers: { "user-agent": "Mozilla/5.0 (iPhone) Safari/605.1.15", origin: "http://127.0.0.1:5173", ...intestazioni },
  });

const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
const quanti = async (tabella: string) => Number((await righe<{ n: string }>(`select count(*) as n from ${tabella}`))[0]?.n);

function ultimoCodice(a: string) {
  const messaggio = messaggiFinti().findLast((m) => m.a === a && m.tipo === "codice");
  const codice = /\b(\d{6})\b/.exec(messaggio?.testo ?? "")?.[1];
  if (!codice) throw new Error(`nessun codice arrivato a ${a}`);
  return codice;
}

// Un codice sicuramente sbagliato: per Luca diverso dall'ultimo arrivato, per un indirizzo sconosciuto uno qualsiasi.
const sbagliatoPer = (a: string | null) => {
  const giusto = a ? ultimoCodice(a) : "123456";
  return giusto === "000000" ? "111111" : "000000";
};

// Passano 16 minuti per i codici chiesti (non per la pausa): si può chiedere un altro codice.
const passanoQuindiciMinuti = () =>
  prova.pool.query(
    "update limite_di_accesso set codici_chiesti = array(select t - interval '16 minutes' from unnest(codici_chiesti) t)",
  );
const finisceLaPausa = () => prova.pool.query("update limite_di_accesso set pausa_fino_al = now() - interval '1 second'");

async function codiceNuovo(scritto: string) {
  await passanoQuindiciMinuti();
  expect((await chiediCodice(accesso, richiesta(), scritto)).esito).toBe("inviato");
}

const oraDelDatabase = async (colonna: "pausa_fino_al") =>
  (await righe<{ ora: Date }>(`select ${colonna} as ora from limite_di_accesso where ${colonna} is not null`))[0]?.ora;

async function nuovoCliente(nome: string, cellulare: string, email?: string) {
  await prova.pool.query(
    `with p as (insert into persona (agenzia_id, nome, cognome) select id, $1, 'Prova' from agenzia limit 1 returning id)
     insert into account (tipo, persona_id, email, email_verificata, cellulare, cellulare_verificato)
     select 'cliente', id, $2, $3, $4, true from p`,
    [nome, email ?? `senza-email-${nome.toLowerCase()}@connetto.invalid`, Boolean(email), cellulare],
  );
}

const smsDiOggi = async () =>
  Number(
    (await righe<{ n: string }>("select quanti as n from sms_del_giorno where giorno = (now() at time zone 'Europe/Rome')::date"))[0]
      ?.n ?? 0,
  );
const fissaSmsDiOggi = (n: number) =>
  prova.pool.query(
    `insert into sms_del_giorno (giorno, quanti) values ((now() at time zone 'Europe/Rome')::date, $1)
     on conflict (giorno) do update set quanti = $1`,
    [n],
  );

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  accesso = creaAccesso(prova.db);
});

afterAll(async () => {
  await prova.chiudi();
});

beforeEach(async () => {
  svuotaMessaggiFinti();
  await prova.pool.query("delete from sessione");
  await prova.pool.query("delete from verifica");
  await prova.pool.query("delete from limite_di_accesso");
  await prova.pool.query("delete from limite_richieste");
  await prova.pool.query("delete from sms_del_giorno");
});

// Dieci errori di fila con il conto onesto (DESIGN.md, messaggio 1): 3 per codice, la pausa al quinto, poi dopo la
// pausa fino al decimo. Uguale per Luca e per un indirizzo sconosciuto (scelta dell'agente E).
const SEQUENZA: EsitoEntra[] = [
  { esito: "sbagliato", restano: 2 },
  { esito: "sbagliato", restano: 1 },
  { esito: "esaurito" },
  { esito: "sbagliato", restano: 2, poi: "pausa" },
  // al quinto: la pausa (l'ora si guarda a parte)
  { esito: "pausa", alle: expect.any(Date) as Date },
  // dopo la pausa, un codice nuovo
  { esito: "sbagliato", restano: 2 },
  { esito: "sbagliato", restano: 1 },
  { esito: "esaurito" },
  { esito: "sbagliato", restano: 2, poi: "fermo" },
  { esito: "fermo" },
];

async function sbagliaDieciVolte(scritto: string, a: string | null) {
  const esiti: EsitoEntra[] = [];
  const sbaglia = async () => esiti.push(await entra(accesso, richiesta(), scritto, sbagliatoPer(a)));
  await codiceNuovo(scritto);
  for (let i = 0; i < 3; i += 1) await sbaglia();
  await codiceNuovo(scritto);
  await sbaglia();
  await sbaglia();
  await finisceLaPausa();
  await codiceNuovo(scritto);
  for (let i = 0; i < 3; i += 1) await sbaglia();
  await codiceNuovo(scritto);
  await sbaglia();
  await sbaglia();
  return esiti;
}

describe("errori di fila su tutti i codici: pausa dopo 5, entrata ferma dopo 10", () => {
  test.each([
    ["Luca, con l'email", LUCA, LUCA],
    ["Luca, con il cellulare", "349 555 0103", CELLULARE_LUCA],
    ["un'email sconosciuta", SCONOSCIUTA, null],
    ["un cellulare sconosciuto", "333 000 0000", null],
  ])("%s: la stessa sequenza di frasi, fino all'entrata ferma", async (_chi, scritto, a) => {
    expect(await sbagliaDieciVolte(scritto, a)).toEqual(SEQUENZA);
    expect(await quanti("sessione")).toBe(0);
  });

  test("la pausa dura 15 minuti dal quinto errore, e intanto nemmeno il codice giusto apre", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    for (let i = 0; i < 3; i += 1) await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA));
    await codiceNuovo(LUCA);
    await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA));
    const prima = Date.now();
    const pausa = await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA));
    expect(pausa.esito).toBe("pausa");
    const fine = await oraDelDatabase("pausa_fino_al");
    expect(pausa).toEqual({ esito: "pausa", alle: fine });
    expect(Math.round(((fine?.getTime() ?? 0) - prima) / 60_000)).toBe(15);
    expect(await entra(accesso, richiesta(), LUCA, ultimoCodice(LUCA))).toEqual({ esito: "pausa", alle: fine });
    expect(await quanti("sessione")).toBe(0);
  });

  test("dopo 10 errori: a Luca arriva l'avviso, il codice giusto non apre e chiederne un altro non manda niente", async () => {
    await sbagliaDieciVolte(LUCA, LUCA);
    const avvisi = messaggiFinti().filter((m) => m.tipo === "accesso-fermo");
    expect(avvisi).toMatchObject([{ canale: "email", a: LUCA }]);
    expect(avvisi[0]?.testo).toContain("10 codici sbagliati di fila");
    expect(avvisi[0]?.testo).not.toMatch(/\b\d{6}\b/);

    await passanoQuindiciMinuti();
    const giusto = ultimoCodice(LUCA);
    expect(await entra(accesso, richiesta(), LUCA, giusto)).toEqual({ esito: "fermo" });
    svuotaMessaggiFinti();
    expect(await chiediCodice(accesso, richiesta(), LUCA)).toEqual({ esito: "fermo" });
    expect(await chiediCodice(accesso, richiesta(), "349 555 0103")).toEqual({ esito: "fermo" });
    expect(messaggiFinti()).toEqual([]);
    expect(await quanti("sessione")).toBe(0);
  });

  test("un indirizzo sconosciuto fermo legge le stesse frasi, ma nessuno riceve avvisi", async () => {
    await sbagliaDieciVolte(SCONOSCIUTA, null);
    expect(messaggiFinti().filter((m) => m.tipo !== "codice")).toEqual([]);
    await passanoQuindiciMinuti();
    expect(await chiediCodice(accesso, richiesta(), SCONOSCIUTA)).toEqual({ esito: "fermo" });
  });

  test("il conto è della persona: gli errori con l'email e con il cellulare di Luca si sommano", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    for (let i = 0; i < 3; i += 1) await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA));
    await codiceNuovo("349 555 0103");
    expect(await entra(accesso, richiesta(), "349 555 0103", sbagliatoPer(CELLULARE_LUCA))).toEqual({
      esito: "sbagliato",
      restano: 2,
      poi: "pausa",
    });
  });

  test("un accesso riuscito azzera il conto", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    for (let i = 0; i < 3; i += 1) await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA));
    await codiceNuovo(LUCA);
    await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA));
    expect((await entra(accesso, richiesta(), LUCA, ultimoCodice(LUCA))).esito).toBe("entrato");
    await codiceNuovo(LUCA);
    expect(await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA))).toEqual({ esito: "sbagliato", restano: 2 });
  });

  // Il tentativo si conta prima del confronto: al decimo il blocco c'è già, ma se il codice è giusto non vale.
  test("con 9 errori il codice giusto entra, e l'entrata non resta ferma per la volta dopo", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    for (let i = 0; i < 3; i += 1) await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA));
    await codiceNuovo(LUCA);
    await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA));
    await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA));
    await finisceLaPausa();
    await codiceNuovo(LUCA);
    for (let i = 0; i < 3; i += 1) await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA));
    await codiceNuovo(LUCA);
    expect(await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA))).toMatchObject({ poi: "fermo" });
    expect((await entra(accesso, richiesta(), LUCA, ultimoCodice(LUCA))).esito).toBe("entrato");
    expect(messaggiFinti().filter((m) => m.tipo === "accesso-fermo")).toEqual([]);
    await codiceNuovo(LUCA);
    expect(await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA))).toEqual({ esito: "sbagliato", restano: 2 });
  });

  test("un codice nuovo sostituisce anche quello partito per l'altra strada", async () => {
    await chiediCodice(accesso, richiesta(), "349 555 0103");
    const sms = ultimoCodice(CELLULARE_LUCA);
    await codiceNuovo(LUCA);
    if (sms !== ultimoCodice(LUCA)) {
      expect((await entra(accesso, richiesta(), "349 555 0103", sms)).esito).toBe("sbagliato");
    }
    expect((await entra(accesso, richiesta(), LUCA, ultimoCodice(LUCA))).esito).toBe("entrato");
  });

  test("gli indirizzi sconosciuti non si salvano in chiaro", async () => {
    await chiediCodice(accesso, richiesta(), SCONOSCIUTA);
    await chiediCodice(accesso, richiesta(), "333 000 0000");
    const tutto = JSON.stringify(await righe("select * from limite_di_accesso"));
    expect(tutto).not.toContain("nessuno");
    expect(tutto).not.toContain("3330000000");
  });
});

describe("codici chiesti: al massimo 3 ogni 15 minuti e 10 al giorno", () => {
  test.each([
    ["Luca", LUCA, 3],
    ["un'email sconosciuta", SCONOSCIUTA, 0],
  ])("%s: al quarto codice in 15 minuti la frase con l'ora, e non parte niente", async (_chi, scritto, arrivati) => {
    const primo = new Date();
    for (let i = 0; i < 3; i += 1) expect((await chiediCodice(accesso, richiesta(), scritto)).esito).toBe("inviato");
    const quarto = await chiediCodice(accesso, richiesta(), scritto);
    expect(quarto.esito).toBe("troppi-codici");
    const alle = quarto.esito === "troppi-codici" ? quarto.alle.getTime() : 0;
    expect(Math.round((alle - primo.getTime()) / 60_000)).toBe(15);
    expect(messaggiFinti().filter((m) => m.tipo === "codice")).toHaveLength(arrivati);
    await passanoQuindiciMinuti();
    expect((await chiediCodice(accesso, richiesta(), scritto)).esito).toBe("inviato");
  });

  test("l'undicesimo codice del giorno non parte: si chiede domani", async (contesto) => {
    // Nei primi 16 minuti del giorno (ora di Roma) i 15 minuti e il giorno si sovrappongono: la prova si salta.
    const [ora] = await righe<{ minuti: number }>(
      "select extract(epoch from (now() at time zone 'Europe/Rome') - date_trunc('day', now() at time zone 'Europe/Rome')) / 60 as minuti",
    );
    if (Number(ora?.minuti) < 16) contesto.skip();
    await chiediCodice(accesso, richiesta(), LUCA);
    await prova.pool.query(
      "update limite_di_accesso set codici_chiesti = array_fill(now() - interval '16 minutes', array[10])",
    );
    expect(await chiediCodice(accesso, richiesta(), LUCA)).toEqual({ esito: "troppi-oggi" });
    expect(await chiediCodice(accesso, richiesta(), SCONOSCIUTA)).toMatchObject({ esito: "inviato" });
  });

  test("10 richieste insieme per lo stesso indirizzo: partono 3 codici", async () => {
    const esiti = await Promise.all(Array.from({ length: 10 }, () => chiediCodice(accesso, richiesta(), LUCA)));
    expect(esiti.filter((e) => e.esito === "inviato")).toHaveLength(3);
    expect(esiti.filter((e) => e.esito === "troppi-codici")).toHaveLength(7);
    expect(messaggiFinti().filter((m) => m.tipo === "codice")).toHaveLength(3);
  });
});

describe("tentativi contemporanei sui limiti", () => {
  test("con 4 errori, 10 codici sbagliati insieme: uno solo arriva al confronto e scatta la pausa", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    for (let i = 0; i < 3; i += 1) await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA));
    await codiceNuovo(LUCA);
    await entra(accesso, richiesta(), LUCA, sbagliatoPer(LUCA));
    const sbagliato = sbagliatoPer(LUCA);
    const esiti = await Promise.all(Array.from({ length: 10 }, () => entra(accesso, richiesta(), LUCA, sbagliato)));
    expect(esiti.every((e) => e.esito === "pausa")).toBe(true);
    expect(await righe("select errori_di_fila, tentativi_sul_codice from limite_di_accesso")).toEqual([
      { errori_di_fila: 5, tentativi_sul_codice: 2 },
    ]);
  });

  test("con 9 errori, 5 codici sbagliati insieme: entrata ferma e un avviso solo", async () => {
    const esiti = await sbagliaDieciVolte(LUCA, LUCA);
    expect(esiti.at(-1)).toEqual({ esito: "fermo" });
    await prova.pool.query("update limite_di_accesso set errori_di_fila = 9, fermo_il = null");
    svuotaMessaggiFinti();
    await codiceNuovo(LUCA);
    const sbagliato = sbagliatoPer(LUCA);
    const insieme = await Promise.all(Array.from({ length: 5 }, () => entra(accesso, richiesta(), LUCA, sbagliato)));
    expect(insieme.every((e) => e.esito === "fermo")).toBe(true);
    expect(messaggiFinti().filter((m) => m.tipo === "accesso-fermo")).toHaveLength(1);
    expect(await righe("select errori_di_fila from limite_di_accesso")).toEqual([{ errori_di_fila: 10 }]);
  });
});

describe("tetto dei 20 SMS d'accesso al giorno, per tutta la piattaforma", () => {
  test("al ventesimo SMS l'ultimo codice parte e chi mantiene riceve un avviso, una volta sola", async () => {
    await fissaSmsDiOggi(SMS_AL_GIORNO - 1);
    expect(await chiediCodice(accesso, richiesta(), "349 555 0103")).toEqual({
      esito: "inviato",
      tipo: "cellulare",
      verso: "349 555 0103",
      smsFiniti: false,
    });
    expect(messaggiFinti().filter((m) => m.canale === "sms")).toHaveLength(1);
    await chiediCodice(accesso, richiesta(), "340 555 0104");
    expect(messaggiFinti().filter((m) => m.canale === "sms")).toHaveLength(1);
    const avvisi = messaggiFinti().filter((m) => m.tipo === "tetto-sms");
    expect(avvisi).toMatchObject([{ canale: "email", a: MANUTENZIONE }]);
    expect(await smsDiOggi()).toBe(SMS_AL_GIORNO);
  });

  test("oltre il tetto il codice di Luca va alla sua email, e con il cellulare scritto entra", async () => {
    await fissaSmsDiOggi(SMS_AL_GIORNO);
    expect(await chiediCodice(accesso, richiesta(), "349 555 0103")).toEqual({
      esito: "inviato",
      tipo: "cellulare",
      verso: "349 555 0103",
      smsFiniti: true,
    });
    expect(messaggiFinti()).toMatchObject([{ canale: "email", a: LUCA, tipo: "codice" }]);
    expect((await entra(accesso, richiesta(), "349 555 0103", ultimoCodice(LUCA))).esito).toBe("entrato");
  });

  test("oltre il tetto chi ha solo il cellulare e un numero sconosciuto leggono la stessa frase, e non parte niente", async () => {
    await nuovoCliente("Ida", "+393385550199");
    await fissaSmsDiOggi(SMS_AL_GIORNO);
    const ida = await chiediCodice(accesso, richiesta(), "338 555 0199");
    const nessuno = await chiediCodice(accesso, richiesta(), "333 000 0000");
    expect(ida).toEqual({ esito: "inviato", tipo: "cellulare", verso: "338 555 0199", smsFiniti: true });
    expect(nessuno).toEqual({ esito: "inviato", tipo: "cellulare", verso: "333 000 0000", smsFiniti: true });
    expect(messaggiFinti()).toEqual([]);
    expect(await entra(accesso, richiesta(), "338 555 0199", "123456")).toEqual({ esito: "sbagliato", restano: 2 });
  });

  test("anche l'avviso dopo l'accesso per SMS conta nel tetto", async () => {
    await nuovoCliente("Ugo", "+393385550198");
    await chiediCodice(accesso, richiesta(), "338 555 0198");
    await entra(accesso, richiesta(), "338 555 0198", ultimoCodice("+393385550198"));
    expect(await smsDiOggi()).toBe(2);
  });

  test("5 codici per SMS chiesti insieme con 18 SMS già partiti: ne partono 2, e un avviso solo", async () => {
    await fissaSmsDiOggi(SMS_AL_GIORNO - 2);
    const numeri = ["347 555 0101", "348 555 0102", "349 555 0103", "340 555 0104", "333 555 0105"];
    const esiti = await Promise.all(numeri.map((n) => chiediCodice(accesso, richiesta(), n)));
    expect(esiti.filter((e) => e.esito === "inviato" && !e.smsFiniti)).toHaveLength(2);
    expect(messaggiFinti().filter((m) => m.canale === "sms")).toHaveLength(2);
    expect(messaggiFinti().filter((m) => m.tipo === "tetto-sms")).toHaveLength(1);
    expect(await smsDiOggi()).toBe(SMS_AL_GIORNO);
  });
});

describe("il servizio dei messaggi non risponde", () => {
  test("il codice non parte: lo si dice, e la richiesta non conta fra i 3 codici", async () => {
    vi.stubEnv("CONNETTO_MESSAGGI", "");
    try {
      expect(await chiediCodice(accesso, richiesta(), LUCA)).toEqual({ esito: "non-partito" });
      expect(await chiediCodice(accesso, richiesta(), "349 555 0103")).toEqual({ esito: "non-partito" });
    } finally {
      vi.unstubAllEnvs();
    }
    expect(await smsDiOggi()).toBe(0);
    for (let i = 0; i < 3; i += 1) expect((await chiediCodice(accesso, richiesta(), LUCA)).esito).toBe("inviato");
  });
});

// Il proxy simulato: davanti all'app, come su Scalingo, il proxy d'ingresso aggiunge in fondo a X-Forwarded-For
// l'indirizzo di chi si collega, e un proxy interno (10.20.0.7) aggiunge il suo. Chi chiede può mandare
// l'intestazione già scritta: resta in testa e non si deve credere.
const PROXY_INTERNO = "10.20.0.7";
// Il valore da scrivere su Scalingo (ARCHITECTURE.md, «Esiti dell'accensione su Scalingo»): le reti interne.
const CONNETTO_PROXY_FIDATI_SU_SCALINGO = "10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,fc00::/7";
const dalProxy = (cliente: string, mandato?: string) =>
  richiesta({ "x-forwarded-for": [mandato, cliente, PROXY_INTERNO].filter(Boolean).join(", ") });

describe("il freno per connessione, con trustedProxies e il proxy simulato", () => {
  let dietroIlProxy: Accesso;
  beforeAll(() => {
    dietroIlProxy = creaAccesso(prova.db, { proxyFidati: ["10.20.0.0/16"] });
  });

  test("ogni connessione ha il suo conto: oltre il freno la frase con l'ora, un'altra connessione no", async () => {
    for (let i = 0; i < FRENO_RICHIESTE.max; i += 1) {
      const esito = await chiediCodice(dietroIlProxy, dalProxy("203.0.113.5", `198.51.100.${String(i)}`), `n${String(i)}@esempio.it`);
      expect(esito.esito).toBe("inviato");
    }
    const oltre = await chiediCodice(dietroIlProxy, dalProxy("203.0.113.5", "198.51.100.200"), "oltre@esempio.it");
    expect(oltre.esito).toBe("connessione");
    if (oltre.esito === "connessione") expect(oltre.alle.getTime()).toBeGreaterThan(Date.now());
    expect((await chiediCodice(dietroIlProxy, dalProxy("203.0.113.6"), "altra@esempio.it")).esito).toBe("inviato");
    const chiavi = await righe<{ chiave: string }>("select chiave from limite_richieste");
    expect(chiavi.map((c) => c.chiave).sort()).toEqual([
      "203.0.113.5|/email-otp/send-verification-otp",
      "203.0.113.6|/email-otp/send-verification-otp",
    ]);
  });

  test("dopo il freno la richiesta fermata non conta fra i 3 codici della persona", async () => {
    for (let i = 0; i < FRENO_RICHIESTE.max; i += 1) {
      await chiediCodice(dietroIlProxy, dalProxy("203.0.113.5"), `n${String(i)}@esempio.it`);
    }
    for (let i = 0; i < 3; i += 1) {
      expect((await chiediCodice(dietroIlProxy, dalProxy("203.0.113.5"), LUCA)).esito).toBe("connessione");
    }
    expect((await chiediCodice(dietroIlProxy, dalProxy("203.0.113.9"), LUCA)).esito).toBe("inviato");
  });

  test("anche i tentativi hanno il freno per connessione, e il tentativo fermato non conta come errore", async () => {
    const indirizzi = Array.from({ length: Math.ceil(FRENO_TENTATIVI.max / 3) }, (_, i) => `t${String(i)}@esempio.it`);
    for (const scritto of indirizzi) await chiediCodice(dietroIlProxy, dalProxy("203.0.113.5"), scritto);
    let fatti = 0;
    for (const scritto of indirizzi) {
      for (let i = 0; i < 3 && fatti < FRENO_TENTATIVI.max; i += 1, fatti += 1) {
        await entra(dietroIlProxy, dalProxy("203.0.113.5"), scritto, "123456");
      }
    }
    await chiediCodice(dietroIlProxy, dalProxy("203.0.113.7"), LUCA);
    expect((await entra(dietroIlProxy, dalProxy("203.0.113.5"), LUCA, sbagliatoPer(LUCA))).esito).toBe("connessione");
    expect(await entra(dietroIlProxy, dalProxy("203.0.113.7"), LUCA, sbagliatoPer(LUCA))).toEqual({
      esito: "sbagliato",
      restano: 2,
    });
  });

  test("25 richieste insieme dalla stessa connessione: passano quelle del freno", async () => {
    const esiti = await Promise.all(
      Array.from({ length: FRENO_RICHIESTE.max + 5 }, (_, i) =>
        chiediCodice(dietroIlProxy, dalProxy("203.0.113.5"), `c${String(i)}@esempio.it`),
      ),
    );
    expect(esiti.filter((e) => e.esito === "inviato")).toHaveLength(FRENO_RICHIESTE.max);
    expect(esiti.filter((e) => e.esito === "connessione")).toHaveLength(5);
  });

  test("la catena vera di Scalingo: con le reti interne fidate conta l'ultimo indirizzo, quello del proxy d'ingresso", async () => {
    // Vista all'accensione (19/12/2026): il proxy d'ingresso aggiunge in fondo l'indirizzo di chi si collega, nessun
    // proxy interno si aggiunge dopo, e ciò che chi chiede scrive da sé resta in testa (ARCHITECTURE.md).
    const suScalingo = creaAccesso(prova.db, { proxyFidati: CONNETTO_PROXY_FIDATI_SU_SCALINGO.split(",").filter(Boolean) });
    const daScalingo = (cliente: string, mandato: string) => richiesta({ "x-forwarded-for": `${mandato}, ${cliente}` });
    for (let i = 0; i < FRENO_RICHIESTE.max; i += 1) {
      const esito = await chiediCodice(suScalingo, daScalingo("203.0.113.5", `198.51.100.${String(i)}`), `sc${String(i)}@esempio.it`);
      expect(esito.esito).toBe("inviato");
    }
    expect((await chiediCodice(suScalingo, daScalingo("203.0.113.5", "10.0.0.1"), "sc-oltre@esempio.it")).esito).toBe("connessione");
    expect((await chiediCodice(suScalingo, daScalingo("203.0.113.6", "203.0.113.5"), "sc-altra@esempio.it")).esito).toBe("inviato");
  });

  test("senza un indirizzo credibile il freno non si usa: mai un conto unico per tutti", async () => {
    // Nessuna intestazione; una catena con un valore che non è un indirizzo; senza proxy fidati, una catena di più
    // indirizzi. Restano i limiti per persona.
    for (let i = 0; i < FRENO_RICHIESTE.max + 2; i += 1) {
      expect((await chiediCodice(dietroIlProxy, richiesta(), `s${String(i)}@esempio.it`)).esito).toBe("inviato");
      const guasta = richiesta({ "x-forwarded-for": `203.0.113.5, sconosciuto, ${PROXY_INTERNO}` });
      expect((await chiediCodice(dietroIlProxy, guasta, `g${String(i)}@esempio.it`)).esito).toBe("inviato");
      const catena = richiesta({ "x-forwarded-for": `203.0.113.5, ${PROXY_INTERNO}` });
      expect((await chiediCodice(accesso, catena, `u${String(i)}@esempio.it`)).esito).toBe("inviato");
    }
    expect(await quanti("limite_richieste")).toBe(0);
  });

  test("i conti delle connessioni più vecchi di un giorno si cancellano: non crescono per sempre", async () => {
    const ieri = Date.now() - 25 * 60 * 60 * 1000;
    await prova.pool.query("insert into limite_richieste (chiave, quante, ultima) values ($1, 3, $2), ($3, 3, $4)", [
      "198.51.100.1|/email-otp/send-verification-otp",
      ieri,
      "198.51.100.2|/email-otp/send-verification-otp",
      Date.now(),
    ]);
    await chiediCodice(dietroIlProxy, dalProxy("203.0.113.5"), LUCA);
    const chiavi = (await righe<{ chiave: string }>("select chiave from limite_richieste order by chiave")).map((r) => r.chiave);
    expect(chiavi).toEqual(["198.51.100.2|/email-otp/send-verification-otp", "203.0.113.5|/email-otp/send-verification-otp"]);
  });

  test("un indirizzo dei proxy scritto male ferma l'avvio", () => {
    expect(() => creaAccesso(prova.db, { proxyFidati: ["10.20.0.0/33"] })).toThrow(/proxy/i);
  });
});
