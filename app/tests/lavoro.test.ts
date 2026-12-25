import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { creaAutenticatore } from "../prova/autenticatore";
import { caricaViaDeiTigli } from "../prova/via-dei-tigli";
import { creaAccesso, registroDellaLibreria, type Accesso } from "../src/accesso/auth.server";
import { chiediCodice, entra } from "../src/accesso/entrata.server";
import {
  aggiungiPasskey,
  apriInvito,
  controllaVerificaDellUtente,
  creaInvito,
  creaPasskeyConInvito,
  entraConLaPasskey,
  lavoroEntrato,
  leggiInvito,
  mostraInvito,
  opzioniPerAggiungere,
  opzioniPerEntrare,
  passkeyDi,
  percorsoDiLavoro,
  richiediLavoro,
  togliPasskey,
} from "../src/accesso/lavoro.server";
import { applicaMigrazioni } from "../src/db.server";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { databaseVuoto } from "./aiuto";

// Regole dell'account di lavoro (ARCHITECTURE.md, «Accesso», «Sessioni» e «Account di lavoro»; storia 2 in
// docs/storie-di-prova.md). Le passkey le crea un autenticatore finto (prova/autenticatore.ts); i messaggi arrivano
// al finto servizio. Solo dati inventati.
const SARA = "sara.bianchi@ee-esempio.it";
const PAOLA = "paola.neri@ee-esempio.it";
const LUCA = "luca.benassi@esempio.it";
const MANUTENZIONE = "manutenzione@esempio.it";
const ORIGINE = "http://localhost:5173";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let accesso: Accesso;

const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
const quanti = async (testo: string, valori: unknown[] = []) =>
  Number((await righe<{ n: string }>(`select count(*) as n from ${testo}`, valori))[0]?.n);
const idDi = async (email: string) => (await righe<{ id: string }>("select id from account where email = $1", [email]))[0]?.id ?? "";

// Un browser: tiene i suoi cookie, come quello della sfida della passkey e quello della sessione.
function browser(intestazioni: Record<string, string> = {}) {
  const cookie = new Map<string, string>();
  return {
    richiesta: () =>
      new Request(`${ORIGINE}/lavoro/entra`, {
        method: "POST",
        headers: {
          origin: ORIGINE,
          "user-agent": WINDOWS,
          cookie: [...cookie].map(([nome, valore]) => `${nome}=${valore}`).join("; "),
          ...intestazioni,
        },
      }),
    ricevi(risposta: Headers) {
      for (const riga of risposta.getSetCookie()) {
        const [coppia = "", ...attributi] = riga.split(";");
        const [nome = "", ...valore] = coppia.split("=");
        if (attributi.some((a) => /max-age=0\b/i.test(a.trim())) || valore.join("=") === "") cookie.delete(nome.trim());
        else cookie.set(nome.trim(), valore.join("="));
      }
    },
    cookie,
  };
}
type Browser = ReturnType<typeof browser>;

const avvisi = (tipo: string) => messaggiFinti().filter((m) => m.tipo === tipo);

async function invitoPer(email = SARA) {
  const creato = await creaInvito(prova.db, email);
  if (creato.esito !== "creato") throw new Error(`nessun invito per ${email}`);
  return creato;
}

// Il primo passo dell'invito: il codice scritto, poi le opzioni per il computer.
async function apri(b: Browser, codice: string) {
  const esito = await apriInvito(accesso, b.richiesta(), codice);
  if (esito.esito !== "valido") throw new Error(`invito non valido: ${esito.esito}`);
  b.ricevi(esito.intestazioni);
  return esito;
}

async function primaPasskey(b: Browser, codice: string, autenticatore = creaAutenticatore()) {
  const { opzioni } = await apri(b, codice);
  const esito = await creaPasskeyConInvito(accesso, b.richiesta(), autenticatore.crea(opzioni, ORIGINE));
  if (esito.esito === "creata") b.ricevi(esito.intestazioni);
  return esito;
}

async function entraCon(b: Browser, autenticatore: ReturnType<typeof creaAutenticatore>) {
  const opzioni = await opzioniPerEntrare(accesso, b.richiesta());
  if (opzioni.esito !== "pronte") throw new Error(opzioni.esito);
  b.ricevi(opzioni.intestazioni);
  const esito = await entraConLaPasskey(accesso, b.richiesta(), autenticatore.firma(opzioni.opzioni, ORIGINE));
  if (esito.esito === "entrato") b.ricevi(esito.intestazioni);
  return esito;
}

async function saraConUnaPasskey() {
  const b = browser();
  const autenticatore = creaAutenticatore();
  const { codice } = await invitoPer();
  expect((await primaPasskey(b, codice, autenticatore)).esito).toBe("creata");
  return { b, autenticatore };
}

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  // Una seconda operatrice, per vedere che l'invito è legato al suo account.
  await prova.pool.query(
    `insert into account_di_lavoro (id, agenzia_id, nome, cognome)
       select '00000000-0000-4000-8000-000000000308', agenzia_id, 'Paola', 'Neri' from account_di_lavoro limit 1;
     insert into account (tipo, account_di_lavoro_id, email, email_verificata)
       values ('lavoro', '00000000-0000-4000-8000-000000000308', '${PAOLA}', true)`,
  );
  accesso = creaAccesso(prova.db);
});

afterAll(async () => {
  await prova.chiudi();
});

beforeEach(async () => {
  svuotaMessaggiFinti();
  await prova.pool.query(
    "delete from sessione; delete from verifica; delete from passkey; delete from invito; delete from limite_richieste; delete from limite_di_accesso",
  );
});

describe("l'invito di chi mantiene", () => {
  test("8 caratteri da dettare, senza quelli che si confondono; vale un'ora; nel database solo l'impronta", async () => {
    const invito = await invitoPer();
    expect(invito.codice).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    expect(invito.nome).toBe("Sara Bianchi");
    expect(Math.abs(invito.scadeIl.getTime() - Date.now() - 60 * 60_000)).toBeLessThan(5_000);
    const salvati = await righe<Record<string, unknown>>("select * from invito");
    expect(salvati).toHaveLength(1);
    const scritto = JSON.stringify(salvati);
    expect(scritto).not.toContain(invito.codice);
    expect(scritto).not.toContain(invito.codice.replace("-", ""));
  });

  test("solo per un account di lavoro: per un cliente o un'email sconosciuta niente invito", async () => {
    expect(await creaInvito(prova.db, LUCA)).toEqual({ esito: "nessun-account" });
    expect(await creaInvito(prova.db, "nessuno@ee-esempio.it")).toEqual({ esito: "nessun-account" });
    expect(await quanti("invito")).toBe(0);
  });

  test("un invito nuovo toglie quello di prima non ancora usato", async () => {
    const primo = await invitoPer();
    const secondo = await invitoPer();
    expect((await apriInvito(accesso, browser().richiesta(), primo.codice)).esito).toBe("non-vale-piu");
    expect((await apriInvito(accesso, browser().richiesta(), secondo.codice)).esito).toBe("valido");
  });

  test.each(["k7p4 9qxm", "K7P4-9QXM", " k7p4-9QXM ", "K7P49QXM"])("«%s» si legge come K7P4-9QXM", (scritto) => {
    expect(leggiInvito(scritto)).toBe("K7P49QXM");
    expect(mostraInvito("K7P49QXM")).toBe("K7P4-9QXM");
  });

  test.each(["K7P4-9QX0", "K7P4-9QXI", "K7P4-9QX", "K7P4-9QXMM", "", "K7P4_9QXM"])("«%s» non è un invito", (scritto) => {
    expect(leggiInvito(scritto)).toBeNull();
  });
});

describe("la prima passkey dall'invito", () => {
  test("il codice giusto: «Ciao Sara Bianchi», le opzioni chiedono la verifica dell'utente, nessuna sessione ancora", async () => {
    const invito = await invitoPer();
    const b = browser();
    const esito = await apri(b, "  " + invito.codice.toLowerCase());
    expect(esito.nome).toBe("Sara Bianchi");
    expect(esito.scadeIl.getTime()).toBe(invito.scadeIl.getTime());
    expect(esito.opzioni.authenticatorSelection?.userVerification).toBe("required");
    expect(esito.opzioni.rp.id).toBe("localhost");
    expect(esito.opzioni.user.displayName).toBe("Sara Bianchi");
    expect(await quanti("sessione")).toBe(0);
  });

  test("un codice che non c'è non corrisponde; uno scaduto o già usato non vale più", async () => {
    expect((await apriInvito(accesso, browser().richiesta(), "AAAA-BBBB")).esito).toBe("non-corrisponde");
    expect((await apriInvito(accesso, browser().richiesta(), "non è un codice")).esito).toBe("non-corrisponde");
    const scaduto = await invitoPer(PAOLA);
    await prova.pool.query("update invito set scade_il = now() - interval '1 second'");
    expect((await apriInvito(accesso, browser().richiesta(), scaduto.codice)).esito).toBe("non-vale-piu");
    const usato = await invitoPer();
    expect((await primaPasskey(browser(), usato.codice)).esito).toBe("creata");
    expect((await apriInvito(accesso, browser().richiesta(), usato.codice)).esito).toBe("non-vale-piu");
  });

  test("Sara crea la passkey: entra, l'invito è usato, e l'avviso arriva a lei e a chi mantiene", async () => {
    const invito = await invitoPer();
    const b = browser();
    expect((await primaPasskey(b, invito.codice)).esito).toBe("creata");
    const sara = await idDi(SARA);
    expect(await quanti("passkey where account_id = $1", [sara])).toBe(1);
    expect(await quanti("sessione where account_id = $1", [sara])).toBe(1);
    expect(await quanti("invito where usato_il is not null")).toBe(1);
    const dentro = await lavoroEntrato(accesso, b.richiesta());
    expect(dentro).toMatchObject({ esito: "dentro", nome: "Sara", cognome: "Bianchi", passkey: 1 });
    const arrivati = avvisi("invito-usato");
    expect(arrivati.map((m) => m.a).sort()).toEqual([MANUTENZIONE, SARA]);
    for (const m of arrivati) {
      expect(m.canale).toBe("email");
      expect(m.testo).toContain("Chrome su Windows");
      expect(m.testo).not.toContain(invito.codice);
      expect(m.testo).not.toContain(invito.codice.replace("-", ""));
    }
  });

  test("finestra chiusa: le opzioni chieste non consumano l'invito, che vale ancora", async () => {
    const invito = await invitoPer();
    await apri(browser(), invito.codice);
    await apri(browser(), invito.codice);
    expect(await quanti("invito where usato_il is null")).toBe(1);
    expect((await primaPasskey(browser(), invito.codice)).esito).toBe("creata");
  });

  test("senza la verifica dell'utente (impronta, viso o PIN) la passkey non nasce e l'invito vale ancora", async () => {
    const invito = await invitoPer();
    const b = browser();
    expect((await primaPasskey(b, invito.codice, creaAutenticatore({ verificaUtente: false }))).esito).toBe("non-creata");
    expect(await quanti("passkey")).toBe(0);
    expect(await quanti("sessione")).toBe(0);
    expect(await quanti("invito where usato_il is null")).toBe(1);
    expect((await primaPasskey(b, invito.codice)).esito).toBe("creata");
  });

  test("una passkey creata per un altro sito non vale, e l'invito resta", async () => {
    const invito = await invitoPer();
    const b = browser();
    const { opzioni } = await apri(b, invito.codice);
    const altroSito = creaAutenticatore().crea(opzioni, "https://connetto-falso.esempio");
    expect((await creaPasskeyConInvito(accesso, b.richiesta(), altroSito)).esito).toBe("non-creata");
    expect(await quanti("passkey")).toBe(0);
    expect(await quanti("invito where usato_il is null")).toBe(1);
  });

  test("se la passkey non si salva, l'invito torna valido", async () => {
    const { autenticatore } = await saraConUnaPasskey();
    const giaUsata = autenticatore.credenziali[0]?.id;
    const invito = await invitoPer(PAOLA);
    const b = browser();
    const { opzioni } = await apri(b, invito.codice);
    // Una credenziale con lo stesso identificativo di una già salvata: il database la rifiuta.
    const doppia = creaAutenticatore().crea(opzioni, ORIGINE, { id: giaUsata });
    expect((await creaPasskeyConInvito(accesso, b.richiesta(), doppia)).esito).toBe("non-creata");
    expect(await quanti("passkey where account_id = $1", [await idDi(PAOLA)])).toBe(0);
    expect((await primaPasskey(b, invito.codice)).esito).toBe("creata");
  });

  test("se la passkey si salva ma la sessione no, l'invito resta usato e l'avviso parte lo stesso", async () => {
    const invito = await invitoPer();
    const b = browser();
    const { opzioni } = await apri(b, invito.codice);
    // Un guasto del database proprio quando nasce la sessione, dopo che la passkey è salvata.
    await prova.pool.query(`
      create function guasto() returns trigger language plpgsql as $$ begin raise exception 'guasto di prova'; end $$;
      create trigger guasto before insert on sessione for each row execute function guasto();`);
    const registro: string[] = [];
    const scrivi = (...parti: unknown[]) => {
      registro.push(parti.map((p) => (p instanceof Error ? `${p.message} ${String(p.cause)}` : String(p))).join(" "));
    };
    const spie = (["error", "warn", "log", "info"] as const).map((livello) => vi.spyOn(console, livello).mockImplementation(scrivi));
    try {
      const esito = await creaPasskeyConInvito(accesso, b.richiesta(), creaAutenticatore().crea(opzioni, ORIGINE));
      expect(esito.esito).not.toBe("creata");
    } finally {
      for (const spia of spie) spia.mockRestore();
      await prova.pool.query("drop trigger guasto on sessione; drop function guasto()");
    }
    // Nel registro il guasto c'è, ma mai i valori: né il token della sessione, né chi, né da dove (ARCHITECTURE.md, «Registri»).
    expect(registro.join("\n")).toContain("Failed to verify registration");
    expect(registro.join("\n")).not.toMatch(/params|Mozilla|127\.0\.0\.1|insert into|ee-esempio/);
    expect(registro.join("\n")).not.toContain(await idDi(SARA));
    expect(await quanti("passkey")).toBe(1);
    expect(await quanti("invito where usato_il is not null")).toBe(1);
    expect(avvisi("invito-usato").map((m) => m.a).sort()).toEqual([MANUTENZIONE, SARA]);
  });

  test("lo stesso codice su un altro computer, dopo l'uso, non vale più", async () => {
    const invito = await invitoPer();
    const primo = browser();
    const secondo = browser();
    const { opzioni } = await apri(secondo, invito.codice); // opzioni prese prima che il primo la crei
    expect((await primaPasskey(primo, invito.codice)).esito).toBe("creata");
    const tardi = await creaPasskeyConInvito(accesso, secondo.richiesta(), creaAutenticatore().crea(opzioni, ORIGINE));
    expect(tardi.esito).toBe("non-vale-piu");
    expect(await quanti("passkey")).toBe(1);
    expect(await quanti("sessione")).toBe(1);
  });

  test("lo stesso invito usato due volte insieme: una passkey sola, una sessione sola, un avviso solo", async () => {
    const invito = await invitoPer();
    const browsers = Array.from({ length: 6 }, () => browser());
    const pronte = [];
    for (const b of browsers) pronte.push({ b, opzioni: (await apri(b, invito.codice)).opzioni });
    const esiti = await Promise.all(
      pronte.map(({ b, opzioni }) => creaPasskeyConInvito(accesso, b.richiesta(), creaAutenticatore().crea(opzioni, ORIGINE))),
    );
    expect(esiti.filter((e) => e.esito === "creata")).toHaveLength(1);
    expect(esiti.filter((e) => e.esito === "non-vale-piu")).toHaveLength(5);
    expect(await quanti("passkey")).toBe(1);
    expect(await quanti("sessione")).toBe(1);
    expect(avvisi("invito-usato").filter((m) => m.a === SARA)).toHaveLength(1);
  });

  test("scaduto fra le opzioni e la creazione: non vale più, nessuna passkey", async () => {
    const invito = await invitoPer();
    const b = browser();
    const { opzioni } = await apri(b, invito.codice);
    await prova.pool.query("update invito set scade_il = now() - interval '1 second'");
    const esito = await creaPasskeyConInvito(accesso, b.richiesta(), creaAutenticatore().crea(opzioni, ORIGINE));
    expect(esito.esito).toBe("non-vale-piu");
    expect(await quanti("passkey")).toBe(0);
  });

  test("legato all'account: con Luca entrato nello stesso browser, la passkey è di Sara, non di Luca", async () => {
    const b = browser();
    await chiediCodice(accesso, b.richiesta(), LUCA);
    const codice = /\b(\d{6})\b/.exec(messaggiFinti().findLast((m) => m.a === LUCA)?.testo ?? "")?.[1] ?? "";
    const dentro = await entra(accesso, b.richiesta(), LUCA, codice);
    if (dentro.esito !== "entrato") throw new Error(dentro.esito);
    b.ricevi(dentro.intestazioni);
    const invito = await invitoPer();
    const { opzioni } = await apri(b, invito.codice);
    expect(opzioni.user.displayName).toBe("Sara Bianchi");
    expect((await creaPasskeyConInvito(accesso, b.richiesta(), creaAutenticatore().crea(opzioni, ORIGINE))).esito).toBe("creata");
    expect(await quanti("passkey where account_id = $1", [await idDi(SARA)])).toBe(1);
    expect(await quanti("passkey where account_id = $1", [await idDi(LUCA)])).toBe(0);
  });

  test("le opzioni di un invito valgono solo per il suo account: quelle di Paola fanno una passkey di Paola", async () => {
    const sara = await invitoPer();
    const paola = await invitoPer(PAOLA);
    const b = browser();
    await apri(b, sara.codice);
    const { opzioni } = await apri(b, paola.codice); // l'ultima sfida vince
    expect((await creaPasskeyConInvito(accesso, b.richiesta(), creaAutenticatore().crea(opzioni, ORIGINE))).esito).toBe("creata");
    expect(await quanti("passkey where account_id = $1", [await idDi(PAOLA)])).toBe(1);
    expect(await quanti("invito where usato_il is null")).toBe(1);
    expect((await apriInvito(accesso, browser().richiesta(), sara.codice)).esito).toBe("valido");
  });
});

describe("la verifica dell'utente, controllata da noi", () => {
  test("senza verifica dell'utente si ferma, anche se la libreria la lasciasse passare", () => {
    expect(() => {
      controllaVerificaDellUtente(false);
    }).toThrow();
    expect(() => {
      controllaVerificaDellUtente(true);
    }).not.toThrow();
  });
});

describe("il registro della libreria", () => {
  test("solo la parte fissa del messaggio e il tipo dell'errore, con il codice di PostgreSQL", () => {
    const righe: unknown[] = [];
    const spie = (["error", "warn"] as const).map((livello) =>
      vi.spyOn(console, livello).mockImplementation((riga: unknown) => {
        righe.push(riga);
      }),
    );
    try {
      registroDellaLibreria("error", "Invalid origin: https://altro.esempio/?email=sara.bianchi@ee-esempio.it");
      const guasto = new Error("Failed query: insert ... params: token-segreto", { cause: Object.assign(new Error("x"), { code: "P0001" }) });
      guasto.name = "DrizzleQueryError";
      registroDellaLibreria("error", "Failed to verify registration", guasto);
      registroDellaLibreria("warn", 'Provider "x" skipped');
      registroDellaLibreria("info", "solo per chi sviluppa");
    } finally {
      for (const spia of spie) spia.mockRestore();
    }
    expect(righe).toEqual([
      "[Better Auth] Invalid origin",
      "[Better Auth] Failed to verify registration (DrizzleQueryError P0001)",
      "[Better Auth] Provider",
    ]);
  });
});

describe("entrare con la passkey", () => {
  test("Sara entra: sessione di lavoro di al massimo 12 ore", async () => {
    const { autenticatore } = await saraConUnaPasskey();
    await prova.pool.query("delete from sessione");
    const b = browser();
    expect((await entraCon(b, autenticatore)).esito).toBe("entrato");
    const [sessione] = await righe<{ durata: number }>(
      "select extract(epoch from scade_il - creata_il)::int as durata from sessione",
    );
    expect(sessione?.durata).toBeGreaterThanOrEqual(12 * 3600 - 5);
    expect(sessione?.durata).toBeLessThanOrEqual(12 * 3600 + 5);
    expect(await lavoroEntrato(accesso, b.richiesta())).toMatchObject({ esito: "dentro", nome: "Sara" });
    // Usarla non la allunga.
    const [dopo] = await righe<{ durata: number }>("select extract(epoch from scade_il - creata_il)::int as durata from sessione");
    expect(dopo?.durata).toBeLessThanOrEqual(12 * 3600 + 5);
  });

  test("anche la prima sessione, nata dall'invito, dura al massimo 12 ore", async () => {
    await saraConUnaPasskey();
    const [sessione] = await righe<{ durata: number }>("select extract(epoch from scade_il - creata_il)::int as durata from sessione");
    expect(sessione?.durata).toBeLessThanOrEqual(12 * 3600 + 5);
  });

  test("un dispositivo con il contatore delle entrate oltre 2^31 entra lo stesso", async () => {
    const { autenticatore } = await saraConUnaPasskey();
    const credenziale = autenticatore.credenziali[0];
    if (!credenziale) throw new Error("nessuna passkey");
    credenziale.contatore = 3_000_000_000;
    expect((await entraCon(browser(), autenticatore)).esito).toBe("entrato");
  });

  test("senza la verifica dell'utente non entra", async () => {
    const { autenticatore } = await saraConUnaPasskey();
    await prova.pool.query("delete from sessione");
    autenticatore.verificaUtente = false;
    expect((await entraCon(browser(), autenticatore)).esito).toBe("non-riuscita");
    expect(await quanti("sessione")).toBe(0);
  });

  test("una passkey che Connetto non conosce non entra", async () => {
    const sconosciuto = creaAutenticatore();
    sconosciuto.crea({ challenge: "x", rp: { id: "localhost", name: "Connetto" }, user: { id: "eA", name: "x", displayName: "x" } }, ORIGINE);
    expect((await entraCon(browser(), sconosciuto)).esito).toBe("non-riuscita");
    expect(await quanti("sessione")).toBe(0);
  });

  test("la passkey di un cliente non apre lo spazio di lavoro", async () => {
    const { autenticatore } = await saraConUnaPasskey();
    await prova.pool.query("delete from sessione");
    await prova.pool.query("update passkey set account_id = $1", [await idDi(LUCA)]);
    expect((await entraCon(browser(), autenticatore)).esito).toBe("non-riuscita");
    expect(await quanti("sessione")).toBe(0);
  });
});

describe("la seconda passkey", () => {
  test("da dentro, subito: Sara ne ha due, e l'avviso arriva a lei e a chi mantiene", async () => {
    const { b } = await saraConUnaPasskey();
    svuotaMessaggiFinti();
    const opzioni = await opzioniPerAggiungere(accesso, b.richiesta());
    if (opzioni.esito !== "pronte") throw new Error(opzioni.esito);
    b.ricevi(opzioni.intestazioni);
    expect(opzioni.opzioni.excludeCredentials).toHaveLength(1);
    const telefono = creaAutenticatore();
    const esito = await aggiungiPasskey(accesso, b.richiesta(), telefono.crea(opzioni.opzioni, ORIGINE));
    expect(esito.esito).toBe("creata");
    expect(await quanti("passkey where account_id = $1", [await idDi(SARA)])).toBe(2);
    expect(await lavoroEntrato(accesso, b.richiesta())).toMatchObject({ esito: "dentro", passkey: 2 });
    expect(avvisi("passkey-aggiunta").map((m) => m.a).sort()).toEqual([MANUTENZIONE, SARA]);
    // Con la seconda Sara entra anche da un altro dispositivo.
    expect((await entraCon(browser(), telefono)).esito).toBe("entrato");
  });

  test("senza verifica dell'utente la seconda non nasce", async () => {
    const { b } = await saraConUnaPasskey();
    const opzioni = await opzioniPerAggiungere(accesso, b.richiesta());
    if (opzioni.esito !== "pronte") throw new Error(opzioni.esito);
    b.ricevi(opzioni.intestazioni);
    const senza = creaAutenticatore({ verificaUtente: false }).crea(opzioni.opzioni, ORIGINE);
    expect((await aggiungiPasskey(accesso, b.richiesta(), senza)).esito).toBe("non-creata");
    expect(await quanti("passkey")).toBe(1);
  });

  test("senza essere entrati, o entrati come cliente, non si aggiunge niente", async () => {
    expect((await opzioniPerAggiungere(accesso, browser().richiesta())).esito).toBe("non-permesso");
    const b = browser();
    await chiediCodice(accesso, b.richiesta(), LUCA);
    const codice = /\b(\d{6})\b/.exec(messaggiFinti().findLast((m) => m.a === LUCA)?.testo ?? "")?.[1] ?? "";
    const dentro = await entra(accesso, b.richiesta(), LUCA, codice);
    if (dentro.esito !== "entrato") throw new Error(dentro.esito);
    b.ricevi(dentro.intestazioni);
    expect((await opzioniPerAggiungere(accesso, b.richiesta())).esito).toBe("non-permesso");
    expect(await quanti("passkey")).toBe(0);
  });
});

describe("togliere una passkey", () => {
  test("chi mantiene la toglie con il comando: l'avviso arriva a Sara e a chi mantiene, le sessioni si chiudono e quella passkey non entra più", async () => {
    const { autenticatore } = await saraConUnaPasskey();
    const elenco = await passkeyDi(prova.db, SARA);
    expect(elenco).toHaveLength(1);
    expect(elenco[0]?.nome).toContain("Chrome su Windows");
    svuotaMessaggiFinti();
    expect(await quanti("sessione")).toBe(1);
    expect(await togliPasskey(prova.db, SARA, 1)).toEqual({ esito: "tolta" });
    expect(await quanti("passkey")).toBe(0);
    // Un computer perso con la sessione aperta non resta dentro.
    expect(await quanti("sessione")).toBe(0);
    expect(avvisi("passkey-tolta").map((m) => m.a).sort()).toEqual([MANUTENZIONE, SARA]);
    expect((await entraCon(browser(), autenticatore)).esito).toBe("non-riuscita");
    expect(await togliPasskey(prova.db, SARA, 1)).toEqual({ esito: "non-trovata" });
    expect(await togliPasskey(prova.db, LUCA, 1)).toEqual({ esito: "non-trovata" });
  });
});

describe("la sessione di lavoro", () => {
  test("dopo 59 minuti senza uso è ancora dentro, e il conto riparte", async () => {
    const { b } = await saraConUnaPasskey();
    await prova.pool.query("update sessione set ultimo_uso = now() - interval '59 minutes'");
    expect((await lavoroEntrato(accesso, b.richiesta())).esito).toBe("dentro");
    const [sessione] = await righe<{ fa: number }>("select extract(epoch from now() - ultimo_uso)::int as fa from sessione");
    expect(sessione?.fa).toBeLessThan(5);
  });

  test("dopo un'ora senza uso deve rientrare, e la sessione non c'è più", async () => {
    const { b } = await saraConUnaPasskey();
    await prova.pool.query("update sessione set ultimo_uso = now() - interval '61 minutes'");
    expect(await lavoroEntrato(accesso, b.richiesta())).toEqual({ esito: "scaduta" });
    expect(await quanti("sessione")).toBe(0);
    expect(await lavoroEntrato(accesso, b.richiesta())).toEqual({ esito: "fuori" });
  });

  test("le opzioni della seconda passkey, rinnovate da sole dalla pagina aperta, non contano come uso", async () => {
    const { b } = await saraConUnaPasskey();
    await prova.pool.query("update sessione set ultimo_uso = now() - interval '57 minutes'");
    expect((await opzioniPerAggiungere(accesso, b.richiesta())).esito).toBe("pronte");
    const [sessione] = await righe<{ fa: number }>("select extract(epoch from now() - ultimo_uso)::int as fa from sessione");
    expect(sessione?.fa).toBeGreaterThanOrEqual(57 * 60);
    // Passata l'ora, il rinnovo lo dice: la pagina porta all'entrata con la spiegazione.
    await prova.pool.query("update sessione set ultimo_uso = now() - interval '61 minutes'");
    expect(await opzioniPerAggiungere(accesso, b.richiesta())).toEqual({ esito: "scaduta" });
    expect(await quanti("sessione")).toBe(0);
  });

  test("anche aggiungere la passkey, dopo un'ora senza uso, chiede di rientrare", async () => {
    const { b } = await saraConUnaPasskey();
    const opzioni = await opzioniPerAggiungere(accesso, b.richiesta());
    if (opzioni.esito !== "pronte") throw new Error(opzioni.esito);
    b.ricevi(opzioni.intestazioni);
    await prova.pool.query("update sessione set ultimo_uso = now() - interval '61 minutes'");
    const telefono = creaAutenticatore().crea(opzioni.opzioni, ORIGINE);
    expect(await aggiungiPasskey(accesso, b.richiesta(), telefono)).toEqual({ esito: "scaduta" });
    expect(await quanti("passkey")).toBe(1);
  });

  test("oltre le 12 ore deve rientrare anche se l'ha usata un minuto fa", async () => {
    const { b } = await saraConUnaPasskey();
    await prova.pool.query("update sessione set creata_il = now() - interval '12 hours 1 minute', scade_il = now() - interval '1 minute'");
    expect((await lavoroEntrato(accesso, b.richiesta())).esito).not.toBe("dentro");
  });

  test("la sessione di un cliente non apre lo spazio di lavoro", async () => {
    const b = browser();
    await chiediCodice(accesso, b.richiesta(), LUCA);
    const codice = /\b(\d{6})\b/.exec(messaggiFinti().findLast((m) => m.a === LUCA)?.testo ?? "")?.[1] ?? "";
    const dentro = await entra(accesso, b.richiesta(), LUCA, codice);
    if (dentro.esito !== "entrato") throw new Error(dentro.esito);
    b.ricevi(dentro.intestazioni);
    expect(await lavoroEntrato(accesso, b.richiesta())).toEqual({ esito: "fuori" });
  });

  test("passata l'ora durante una navigazione senza ricaricare, dopo l'entrata si torna alla pagina, non ai suoi dati", async () => {
    const { b } = await saraConUnaPasskey();
    await prova.pool.query("update sessione set ultimo_uso = now() - interval '61 minutes'");
    const richiesta = new Request("http://localhost:5173/lavoro/passkey.data?torna=%2Flavoro&_routes=routes%2Flavoro-passkey", {
      headers: b.richiesta().headers,
    });
    const rinvio = await richiediLavoro(accesso, richiesta).then(
      () => null,
      (errore: unknown) => errore,
    );
    if (!(rinvio instanceof Response)) throw new Error("nessun rinvio all'entrata");
    expect(rinvio.headers.get("location")).toBe("/lavoro/entra?torna=%2Flavoro%2Fpasskey%3Ftorna%3D%252Flavoro&uscita=1");
  });

  test("passata l'ora, il foglio che la pagina chiede da sola non si prende la spiegazione: la legge chi registra", async () => {
    const { b } = await saraConUnaPasskey();
    await prova.pool.query("update sessione set ultimo_uso = now() - interval '61 minutes'");
    const esito = (percorso: string, opzioni?: { daSola: true }) =>
      richiediLavoro(accesso, new Request(`http://localhost:5173${percorso}`, { headers: b.richiesta().headers }), opzioni).then(
        () => "dentro",
        (errore: unknown) => (errore instanceof Response ? (errore.headers.get("location") ?? errore.status) : String(errore)),
      );
    // Senza rinvio: il browser lo seguirebbe da solo, e la pagina d'entrata chiude la sessione scaduta.
    expect(await esito("/lavoro/case/x/consegna/anteprima", { daSola: true })).toBe(401);
    expect(await esito("/lavoro/case/x/consegna")).toBe("/lavoro/entra?torna=%2Flavoro%2Fcase%2Fx%2Fconsegna&uscita=1");
    // E adesso è chiusa davvero.
    expect(await esito("/lavoro/case/x/consegna")).toBe("/lavoro/entra?torna=%2Flavoro%2Fcase%2Fx%2Fconsegna");
    expect(await esito("/lavoro/case/x/consegna/anteprima", { daSola: true })).toBe(401);
  });

  test("si torna solo alle pagine di lavoro, mai di nuovo all'entrata", () => {
    expect(percorsoDiLavoro("/lavoro/passkey")).toBe("/lavoro/passkey");
    expect(percorsoDiLavoro("/lavoro?giorno=2026-12-15")).toBe("/lavoro?giorno=2026-12-15");
    for (const altro of [null, "", "/lavoro/entra", "/lavoro/entra?torna=%2Flavoro", "/casa", "//altro.esempio", "/lavorox", "https://altro.esempio/lavoro"]) {
      expect(percorsoDiLavoro(altro)).toBe("/lavoro");
    }
  });
});

describe("il freno per connessione sugli inviti", () => {
  test("da una connessione al massimo 20 codici d'invito ogni 15 minuti", async () => {
    const dietroIlProxy = creaAccesso(prova.db, { proxyFidati: ["10.20.0.0/16"] });
    const b = browser({ "x-forwarded-for": "203.0.113.7, 10.20.0.5" });
    const esiti = [];
    for (let n = 0; n < 21; n += 1) esiti.push((await apriInvito(dietroIlProxy, b.richiesta(), "AAAA-BBBB")).esito);
    expect(esiti.slice(0, 20).every((e) => e === "non-corrisponde")).toBe(true);
    expect(esiti[20]).toBe("connessione");
  });
});
