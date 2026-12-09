import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli } from "../prova/via-dei-tigli";
import { creaAccesso, TENTATIVI_PER_CODICE, type Accesso } from "../src/accesso/auth.server";
import { chiediCodice, entra } from "../src/accesso/entrata.server";
import { applicaMigrazioni } from "../src/db.server";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { databaseVuoto } from "./aiuto";

// Regole dell'entrata con il codice (ARCHITECTURE.md, «Accesso»; storia 1 in docs/storie-di-prova.md).
// I messaggi arrivano al finto servizio: nessuna email né SMS veri.
const LUCA = "luca.benassi@esempio.it";
const CELLULARE_LUCA = "+393495550103";
const SARA = "sara.bianchi@ee-esempio.it";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let accesso: Accesso;

const richiesta = (programma = ANDROID) =>
  new Request("http://127.0.0.1:5173/entra", {
    method: "POST",
    headers: { "user-agent": programma, origin: "http://127.0.0.1:5173" },
  });

const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
const quanti = async (tabella: string) => Number((await righe<{ n: string }>(`select count(*) as n from ${tabella}`))[0]?.n);

function ultimoCodice(a: string) {
  const messaggio = messaggiFinti().findLast((m) => m.a === a && m.tipo === "codice");
  const codice = /\b(\d{6})\b/.exec(messaggio?.testo ?? "")?.[1];
  if (!codice) throw new Error(`nessun codice arrivato a ${a}`);
  return codice;
}

const sbagliato = (giusto: string) => (giusto === "000000" ? "111111" : "000000");

async function entrato(scritto: string, codice: string) {
  const esito = await entra(accesso, richiesta(), scritto, codice);
  if (esito.esito !== "entrato") throw new Error(`non è entrato: ${esito.esito}`);
  return esito;
}

const cookieDellaSessione = (intestazioni: Headers) =>
  intestazioni.getSetCookie().find((c) => c.includes("session_token=")) ?? "";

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

describe("chiedere il codice", () => {
  test("Luca chiede il codice: arriva un'email con 6 cifre, e la risposta dice dove è partito", async () => {
    const esito = await chiediCodice(accesso, richiesta(), LUCA);
    expect(esito).toEqual({ esito: "inviato", tipo: "email", verso: LUCA, smsFiniti: false });
    const arrivati = messaggiFinti();
    expect(arrivati).toHaveLength(1);
    expect(arrivati[0]).toMatchObject({ canale: "email", a: LUCA, tipo: "codice" });
    expect(ultimoCodice(LUCA)).toMatch(/^\d{6}$/);
  });

  test("con maiuscole e spazi l'email di Luca vale lo stesso", async () => {
    const esito = await chiediCodice(accesso, richiesta(), "  Luca.Benassi@Esempio.IT ");
    expect(esito).toEqual({ esito: "inviato", tipo: "email", verso: LUCA, smsFiniti: false });
    expect(messaggiFinti().map((m) => m.a)).toEqual([LUCA]);
  });

  test("un'email sconosciuta riceve la stessa risposta, ma non parte niente e non nasce nessun account", async () => {
    const prima = await quanti("account");
    const esito = await chiediCodice(accesso, richiesta(), "nessuno@esempio.it");
    expect(esito).toEqual({ esito: "inviato", tipo: "email", verso: "nessuno@esempio.it", smsFiniti: false });
    expect(messaggiFinti()).toEqual([]);
    expect(await quanti("account")).toBe(prima);
    expect(await quanti("verifica")).toBe(0);
  });

  test("l'email di lavoro di Sara nella pagina dei clienti: stessa risposta, il codice non parte", async () => {
    const esito = await chiediCodice(accesso, richiesta(), SARA);
    expect(esito).toEqual({ esito: "inviato", tipo: "email", verso: SARA, smsFiniti: false });
    expect(messaggiFinti()).toEqual([]);
  });

  test("con il cellulare il codice arriva per SMS al numero verificato", async () => {
    const esito = await chiediCodice(accesso, richiesta(), "349 555 0103");
    expect(esito).toEqual({ esito: "inviato", tipo: "cellulare", verso: "349 555 0103", smsFiniti: false });
    expect(messaggiFinti()).toMatchObject([{ canale: "sms", a: CELLULARE_LUCA, tipo: "codice" }]);
  });

  test("un cellulare sconosciuto riceve la stessa risposta e non parte nessun SMS", async () => {
    const esito = await chiediCodice(accesso, richiesta(), "333 000 0000");
    expect(esito).toEqual({ esito: "inviato", tipo: "cellulare", verso: "333 000 0000", smsFiniti: false });
    expect(messaggiFinti()).toEqual([]);
    expect(await quanti("verifica")).toBe(0);
  });

  test("un testo che non è né email né cellulare non manda niente", async () => {
    expect(await chiediCodice(accesso, richiesta(), "luca")).toEqual({ esito: "non-valido" });
    expect(messaggiFinti()).toEqual([]);
  });

  test("il codice email si salva come impronta, mai com'è", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    const codice = ultimoCodice(LUCA);
    const valori = await righe<{ valore: string }>("select valore from verifica");
    expect(valori).toHaveLength(1);
    expect(valori[0]?.valore).not.toContain(codice);
  });

  test("chiedendo un codice si cancellano i codici scaduti, anche di altri", async () => {
    await chiediCodice(accesso, richiesta(), "349 555 0103");
    await prova.pool.query("update verifica set scade_il = now() - interval '1 minute'");
    await chiediCodice(accesso, richiesta(), LUCA);
    const rimasti = await righe<{ scaduto: boolean }>("select scade_il < now() as scaduto from verifica");
    expect(rimasti).toEqual([{ scaduto: false }]);
  });
});

describe("entrare con il codice", () => {
  test("con il codice giusto Luca entra: sessione di 30 giorni, cookie HttpOnly e SameSite=Lax", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    const esito = await entrato(LUCA, ultimoCodice(LUCA));
    const cookie = cookieDellaSessione(esito.intestazioni);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Max-Age=2592000/);
    const [sessione] = await righe<{ giorni: number }>(
      "select round(extract(epoch from scade_il - creata_il) / 86400) as giorni from sessione",
    );
    expect(Number(sessione?.giorni)).toBe(30);
  });

  test("la sessione non si allunga usandola, e dopo 30 giorni non vale più", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    const cookie = cookieDellaSessione((await entrato(LUCA, ultimoCodice(LUCA))).intestazioni).split(";")[0] ?? "";
    await prova.pool.query(
      "update sessione set creata_il = now() - interval '29 days', aggiornata_il = now() - interval '29 days', scade_il = now() + interval '1 day'",
    );
    const prima = await righe<{ scade_il: Date }>("select scade_il from sessione");
    const letta = await accesso.auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(letta?.user.id).toBeTruthy();
    expect(await righe<{ scade_il: Date }>("select scade_il from sessione")).toEqual(prima);

    await prova.pool.query("update sessione set scade_il = now() - interval '1 second'");
    expect(await accesso.auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
  });

  test("con il cellulare e il codice dell'SMS entra, e il codice usato sparisce", async () => {
    await chiediCodice(accesso, richiesta(), "349 555 0103");
    await entrato("+39 349-555-0103", ultimoCodice(CELLULARE_LUCA));
    expect(await quanti("sessione")).toBe(1);
    expect(await quanti("verifica")).toBe(0);
  });

  test("codice sbagliato: restano 2 tentativi, poi 1, poi il codice non vale più, nemmeno quello giusto", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    const giusto = ultimoCodice(LUCA);
    expect(await entra(accesso, richiesta(), LUCA, sbagliato(giusto))).toEqual({ esito: "sbagliato", restano: 2 });
    expect(await entra(accesso, richiesta(), LUCA, sbagliato(giusto))).toEqual({ esito: "sbagliato", restano: 1 });
    expect(await entra(accesso, richiesta(), LUCA, sbagliato(giusto))).toEqual({ esito: "esaurito" });
    expect(await entra(accesso, richiesta(), LUCA, giusto)).toEqual({ esito: "esaurito" });
    expect(await quanti("sessione")).toBe(0);
  });

  test("anche per SMS 3 errori sullo stesso codice lo fermano", async () => {
    await chiediCodice(accesso, richiesta(), "349 555 0103");
    const giusto = ultimoCodice(CELLULARE_LUCA);
    for (const restano of [2, 1]) {
      expect(await entra(accesso, richiesta(), "349 555 0103", sbagliato(giusto))).toEqual({ esito: "sbagliato", restano });
    }
    expect(await entra(accesso, richiesta(), "349 555 0103", sbagliato(giusto))).toEqual({ esito: "esaurito" });
    expect(await entra(accesso, richiesta(), "349 555 0103", giusto)).toEqual({ esito: "esaurito" });
  });

  // Chi prova a indovinare manda i tentativi tutti insieme. La libreria confronta un tentativo alla volta: chi arriva
  // mentre il codice è in mano a un altro tentativo è respinto senza confronto. In tutto, al massimo 3 confronti.
  test.each([
    ["email", LUCA, LUCA, `sign-in-otp-${LUCA}`],
    ["SMS", "349 555 0103", CELLULARE_LUCA, `phone-number-otp-${CELLULARE_LUCA}`],
  ])("%s: con 10 codici sbagliati mandati insieme il codice regge al massimo 3 confronti in tutto", async (_canale, scritto, a, chiave) => {
    await chiediCodice(accesso, richiesta(), scritto);
    const giusto = ultimoCodice(a);
    const esiti = await Promise.all(Array.from({ length: 10 }, () => entra(accesso, richiesta(), scritto, sbagliato(giusto))));
    expect(esiti.every((e) => e.esito === "sbagliato" || e.esito === "esaurito")).toBe(true);
    // Confronti già fatti dal gruppo: li conta la libreria dopo i due punti; senza la riga, il codice è già fermo.
    const [riga] = await righe<{ valore: string }>("select valore from verifica where identificativo = $1", [chiave]);
    const fatti = riga ? Number(riga.valore.split(":")[1]) : TENTATIVI_PER_CODICE;
    expect(fatti).toBeGreaterThanOrEqual(1);
    expect(fatti).toBeLessThanOrEqual(TENTATIVI_PER_CODICE);
    for (let n = fatti; n < TENTATIVI_PER_CODICE; n += 1) {
      expect(["sbagliato", "esaurito"]).toContain((await entra(accesso, richiesta(), scritto, sbagliato(giusto))).esito);
    }
    expect((await entra(accesso, richiesta(), scritto, giusto)).esito).not.toBe("entrato");
    expect(await quanti("sessione")).toBe(0);
  });

  test.each([
    ["email", LUCA, LUCA],
    ["SMS", "349 555 0103", CELLULARE_LUCA],
  ])("%s: lo stesso codice giusto mandato 5 volte insieme apre una sola sessione", async (_canale, scritto, a) => {
    await chiediCodice(accesso, richiesta(), scritto);
    const giusto = ultimoCodice(a);
    const esiti = await Promise.all(Array.from({ length: 5 }, () => entra(accesso, richiesta(), scritto, giusto)));
    expect(esiti.filter((e) => e.esito === "entrato")).toHaveLength(1);
    expect(await quanti("sessione")).toBe(1);
  });

  test("dopo 10 minuti il codice è scaduto", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    const giusto = ultimoCodice(LUCA);
    const [durata] = await righe<{ minuti: number }>(
      "select round(extract(epoch from scade_il - creata_il) / 60) as minuti from verifica",
    );
    expect(Number(durata?.minuti)).toBe(10);
    await prova.pool.query("update verifica set scade_il = now() - interval '1 second'");
    expect(await entra(accesso, richiesta(), LUCA, giusto)).toEqual({ esito: "scaduto" });
  });

  test("ogni codice nuovo sostituisce quello prima", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    const vecchio = ultimoCodice(LUCA);
    await chiediCodice(accesso, richiesta(), LUCA);
    const nuovo = ultimoCodice(LUCA);
    if (vecchio !== nuovo) {
      expect((await entra(accesso, richiesta(), LUCA, vecchio)).esito).toBe("sbagliato");
    }
    await entrato(LUCA, nuovo);
  });

  test("un codice che non sono 6 cifre non si prova nemmeno", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    expect(await entra(accesso, richiesta(), LUCA, "12345")).toEqual({ esito: "non-valido" });
    expect(await entra(accesso, richiesta(), LUCA, "abcdef")).toEqual({ esito: "non-valido" });
    expect(await entra(accesso, richiesta(), LUCA, ultimoCodice(LUCA).split("").join(" "))).toMatchObject({ esito: "entrato" });
  });

  test("con un'email sconosciuta il codice non corrisponde mai", async () => {
    await chiediCodice(accesso, richiesta(), "nessuno@esempio.it");
    expect((await entra(accesso, richiesta(), "nessuno@esempio.it", "123456")).esito).toBe("sbagliato");
    expect(await quanti("sessione")).toBe(0);
  });
});

describe("le porte chiuse della libreria", () => {
  const allaLibreria = (percorso: string, corpo: unknown) =>
    accesso.auth.handler(
      new Request(`http://127.0.0.1:5173/api/auth${percorso}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://127.0.0.1:5173" },
        body: JSON.stringify(corpo),
      }),
    );

  test("l'account di lavoro non entra con il codice email, nemmeno con un codice valido", async () => {
    const otp = await accesso.auth.api.createVerificationOTP({ body: { email: SARA, type: "sign-in" } });
    const risposta = await allaLibreria("/sign-in/email-otp", { email: SARA, otp });
    expect(risposta.status).toBe(403);
    expect(await quanti("sessione")).toBe(0);
  });

  test("con un codice valido per un'email sconosciuta non nasce nessun account (iscrizioni chiuse)", async () => {
    const prima = await quanti("account");
    const otp = await accesso.auth.api.createVerificationOTP({ body: { email: "nuovo@esempio.it", type: "sign-in" } });
    const risposta = await allaLibreria("/sign-in/email-otp", { email: "nuovo@esempio.it", otp });
    // Le iscrizioni chiuse nella libreria rispondono «codice non valido»; anche aperte, la descrizione dei dati
    // non accetterebbe un account senza tipo: due protezioni, la prova guarda la prima.
    expect(await risposta.json()).toMatchObject({ code: "INVALID_OTP" });
    expect(await quanti("account")).toBe(prima);
    expect(await quanti("sessione")).toBe(0);
  });

  test("anche chiamando la libreria, i codici partono solo verso i recapiti verificati dei clienti", async () => {
    await allaLibreria("/phone-number/send-otp", { phoneNumber: "+393330000000" });
    await allaLibreria("/email-otp/send-verification-otp", { email: SARA, type: "sign-in" });
    await allaLibreria("/email-otp/send-verification-otp", { email: LUCA, type: "forget-password" });
    expect(messaggiFinti()).toEqual([]);
  });

  test("con un codice SMS per un numero sconosciuto non nasce nessun account (registrazione via SMS spenta)", async () => {
    const prima = await quanti("account");
    const contesto = await accesso.auth.$context;
    await contesto.internalAdapter.createVerificationValue({
      identifier: "phone-number-otp-+393330000000",
      value: "123456:0",
      expiresAt: new Date(Date.now() + 60_000),
    });
    const risposta = await allaLibreria("/phone-number/verify", { phoneNumber: "+393330000000", code: "123456" });
    expect(risposta.ok).toBe(false);
    expect(await quanti("account")).toBe(prima);
    expect(await quanti("sessione")).toBe(0);
  });
});

describe("avviso dopo l'accesso", () => {
  test("dopo l'accesso a Luca arriva un'email con quando, da cosa e «Non sei tu? Chiama ƎE», senza il codice", async () => {
    await chiediCodice(accesso, richiesta(), LUCA);
    const codice = ultimoCodice(LUCA);
    await entrato(LUCA, codice);
    const avviso = messaggiFinti().find((m) => m.tipo === "avviso-accesso");
    expect(avviso).toMatchObject({ canale: "email", a: LUCA });
    expect(avviso?.testo).toContain("Non sei tu? Chiama ƎE");
    expect(avviso?.testo).toContain("Chrome su Android");
    expect(avviso?.testo).toMatch(/\d{1,2}:\d{2}/);
    expect(avviso?.testo).not.toContain(codice);
  });

  test("chi ha solo il cellulare riceve l'avviso per SMS", async () => {
    await prova.pool.query(
      `with p as (insert into persona (agenzia_id, nome, cognome) select id, 'Ida', 'Solosms' from agenzia returning id)
       insert into account (tipo, persona_id, email, cellulare, cellulare_verificato)
       select 'cliente', id, 'senza-email-ida@connetto.invalid', '+393385550199', true from p`,
    );
    await chiediCodice(accesso, richiesta(), "338 555 0199");
    await entrato("338 555 0199", ultimoCodice("+393385550199"));
    const avviso = messaggiFinti().find((m) => m.tipo === "avviso-accesso");
    expect(avviso).toMatchObject({ canale: "sms", a: "+393385550199" });
    expect(messaggiFinti().some((m) => m.a.endsWith(".invalid"))).toBe(false);
  });

  test("all'email segnaposto in .invalid non parte mai niente, nemmeno se qualcuno la scrive", async () => {
    await chiediCodice(accesso, richiesta(), "senza-email-ida@connetto.invalid");
    expect(messaggiFinti()).toEqual([]);
  });
});

describe("registri", () => {
  test("codici, email e numeri non finiscono nei registri", async () => {
    const scritti: string[] = [];
    const spie = (["log", "info", "warn", "error", "debug"] as const).map((livello) =>
      vi.spyOn(console, livello).mockImplementation((...parti: unknown[]) => {
        scritti.push(parti.map(String).join(" "));
      }),
    );
    try {
      await chiediCodice(accesso, richiesta(), LUCA);
      const codice = ultimoCodice(LUCA);
      await entra(accesso, richiesta(), LUCA, sbagliato(codice));
      await entrato(LUCA, codice);
      await chiediCodice(accesso, richiesta(), "349 555 0103");
      await entrato("349 555 0103", ultimoCodice(CELLULARE_LUCA));
      const tutto = scritti.join("\n");
      expect(tutto).not.toContain(codice);
      expect(tutto).not.toContain(LUCA);
      expect(tutto).not.toContain(CELLULARE_LUCA);
    } finally {
      for (const spia of spie) spia.mockRestore();
    }
  });
});
