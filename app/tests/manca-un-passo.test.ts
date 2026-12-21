import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import { creaAccesso, type Accesso } from "../src/accesso/auth.server";
import { fermaLAccesso } from "../src/accesso/banco.server";
import { chiediCodice, entra } from "../src/accesso/entrata.server";
import { applicaMigrazioni } from "../src/db.server";
import { avvisaDellAdesione } from "../src/lavoro/adesione.server";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { databaseVuoto } from "./aiuto";

// «Adesione attiva» con «manca un passo» (pezzo 4, sessione 4b; scelta dell'agente J del ticket
// .scratch/benvenuto-tessera-casa/01-revisione-benvenuto-tessera-casa.md; ARCHITECTURE.md, «Esiti della sessione 4b»):
// il collegamento porta un codice casuale, senza nome né recapito nell'indirizzo; vale 30 giorni e fino al primo accesso
// riuscito; mostra solo il nome e il recapito coperto; il codice d'accesso serve comunque, con tutti i suoi limiti.
// Scaduto, già usato o inventato: l'accesso normale, senza dire niente della persona. I messaggi arrivano al finto servizio.

const ORIGINE = "http://localhost:5173";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const CHIARA = { id: "00000000-0000-4000-8000-0000000004c1", nome: "Chiara", cognome: "Monti", email: null, cellulare: "+393475550182" };
const ANDREA = { id: "00000000-0000-4000-8000-0000000004c2", nome: "Andrea", cognome: "Conti", email: "andrea.conti@esempio.it", cellulare: "+393485550166" };
const TUTTO_DI_CHIARA = /Monti|3475550182|347 ?555|segnaposto|invalid/i;

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let accesso: Accesso;
type Argomenti = { request: Request; params: Record<string, string>; context: unknown };
type Pagina = { loader?: (a: Argomenti) => Promise<unknown>; action?: (a: Argomenti) => Promise<unknown> };
let paginaEntra: Pagina;
let paginaPasso: Pagina;

const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
const quanti = async (tabella: string) => Number((await righe<{ n: string }>(`select count(*) as n from ${tabella}`))[0]?.n);

// Un browser senza JavaScript: tiene i cookie e segue la pagina.
function browser() {
  const barattolo = new Map<string, string>();
  const chiedi = (dove: string, modulo?: Record<string, string>) =>
    new Request(`${ORIGINE}${dove}`, {
      method: modulo ? "POST" : "GET",
      headers: { cookie: [...barattolo].map(([n, v]) => `${n}=${v}`).join("; "), origin: ORIGINE, "user-agent": "Mozilla/5.0 (Linux; Android 15)" },
      body: modulo ? new URLSearchParams(modulo) : undefined,
    });
  const ricevi = (intestazioni: Headers) => {
    for (const riga of intestazioni.getSetCookie()) {
      const [nome = "", ...valore] = (riga.split(";")[0] ?? "").split("=");
      if (/Max-Age=0(;|$)/i.test(riga)) barattolo.delete(nome);
      else barattolo.set(nome, valore.join("="));
    }
  };
  // Il risultato di un loader o di un'action: i dati, o dove rimanda. I cookie si tengono come nel browser.
  const esito = async (chiama: () => Promise<unknown> | undefined) => {
    let tornato: unknown;
    try {
      tornato = await chiama();
    } catch (lanciato) {
      if (!(lanciato instanceof Response)) throw lanciato;
      tornato = lanciato;
    }
    if (tornato instanceof Response) {
      ricevi(tornato.headers);
      return { verso: tornato.headers.get("location"), dati: null as Record<string, unknown> | null };
    }
    const conIntestazioni = tornato as { data?: unknown; init?: { headers?: HeadersInit } | null; type?: string };
    if (conIntestazioni.type === "DataWithResponseInit") {
      ricevi(new Headers(conIntestazioni.init?.headers));
      return { verso: null, dati: conIntestazioni.data as Record<string, unknown> };
    }
    return { verso: null, dati: tornato as Record<string, unknown> };
  };
  return {
    barattolo,
    passo: (codice: string) => esito(() => paginaPasso.action?.({ request: chiedi("/passo", { codice }), params: {}, context: {} })),
    apri: () => esito(() => paginaEntra.loader?.({ request: chiedi("/entra"), params: {}, context: {} })),
    manda: (modulo: Record<string, string>) => esito(() => paginaEntra.action?.({ request: chiedi("/entra", modulo), params: {}, context: {} })),
  };
}

const ADESIONE = { casa: "Via del Pratello 12, int. 2, Bologna", agenzia: "ƎE", mese: "gennaio 2027", ragioneSociale: null };
const ultimo = (a: string, tipo: string) => messaggiFinti().findLast((m) => m.a === a && m.tipo === tipo)?.testo ?? "";
const collegamentoIn = (testo: string) => /https?:\/\/\S+/.exec(testo)?.[0] ?? "";
const codiceDelCollegamento = (testo: string) => collegamentoIn(testo).split("#")[1] ?? "";
const codiceArrivato = (a: string) => /\b(\d{6})\b/.exec(ultimo(a, "codice"))?.[1] ?? "";
async function messaggioPerChiara() {
  expect(await avvisaDellAdesione(prova.db, CHIARA.id, ADESIONE)).toBe("sms");
  return ultimo(CHIARA.cellulare, "adesione-attiva");
}

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  for (const p of [CHIARA, ANDREA]) {
    await prova.pool.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, $3, $4)", [p.id, ID_AGENZIA, p.nome, p.cognome]);
  }
  process.env.DATABASE_URL = prova.url;
  accesso = creaAccesso(prova.db);
  paginaEntra = (await import("../src/routes/entra")) as unknown as Pagina;
  paginaPasso = (await import("../src/routes/passo")) as unknown as Pagina;
});
afterAll(() => prova.chiudi());

beforeEach(async () => {
  svuotaMessaggiFinti();
  await prova.pool.query("delete from account where persona_id = any($1)", [[CHIARA.id, ANDREA.id]]);
  await prova.pool.query("delete from verifica; delete from limite_di_accesso; delete from limite_richieste; delete from sms_del_giorno");
  for (const p of [CHIARA, ANDREA]) {
    await prova.pool.query(
      `insert into account (tipo, persona_id, email, email_verificata, cellulare, cellulare_verificato)
       values ('cliente', $1, coalesce($2, 'segnaposto-chiara@connetto.invalid'), $2 is not null, $3, true)`,
      [p.id, p.email, p.cellulare],
    );
  }
});

describe("il messaggio «Adesione attiva» con «manca un passo»", () => {
  test("a chi non è mai entrato porta un collegamento; nell'indirizzo solo un codice casuale, senza nome né recapito", async () => {
    const testo = await messaggioPerChiara();
    expect(testo).toContain("la tua adesione a ƎE è attiva, per Via del Pratello 12, int. 2, Bologna.");
    expect(testo).toContain("Manca un passo");
    expect(collegamentoIn(testo)).toMatch(/^http:\/\/localhost:5173\/passo#[A-Za-z0-9_-]{22}$/);
    // Il codice sta dopo «#»: il browser non lo manda al server, quindi non finisce in nessun registro.
    const indirizzo = new URL(collegamentoIn(testo));
    expect(indirizzo.pathname + indirizzo.search).toBe("/passo");
    const altro = await messaggioPerChiara();
    expect(codiceDelCollegamento(altro)).not.toBe(codiceDelCollegamento(testo));
  });

  test("a chi ha l'email arriva lì, con lo stesso collegamento", async () => {
    expect(await avvisaDellAdesione(prova.db, ANDREA.id, { ...ADESIONE, ragioneSociale: "Glicini Immobiliare S.r.l." })).toBe("email");
    expect(collegamentoIn(ultimo(ANDREA.email, "adesione-attiva"))).toMatch(/\/passo#[A-Za-z0-9_-]{22}$/);
  });

  test("a chi è già entrato nessun collegamento: solo l'adesione", async () => {
    await prova.pool.query("update account set ultimo_accesso = now() where persona_id = $1", [CHIARA.id]);
    const testo = await messaggioPerChiara();
    expect(testo).not.toMatch(/https?:|Manca un passo/);
    expect(await quanti("collegamento_di_primo_accesso")).toBe(0);
  });

  test("nel database solo l'impronta del codice, mai il codice, con 30 giorni di tempo", async () => {
    const codice = codiceDelCollegamento(await messaggioPerChiara());
    const [riga] = await righe<{ tutto: string; giorni: string }>(
      "select row_to_json(c)::text as tutto, round(extract(epoch from scade_il - now()) / 86400) as giorni from collegamento_di_primo_accesso c",
    );
    expect(riga?.tutto).not.toContain(codice);
    expect(Number(riga?.giorni)).toBe(30);
  });
});

describe("la pagina del collegamento", () => {
  test("Chiara lo apre: «Ciao Chiara», il recapito coperto, e nella pagina nessun cognome né numero in chiaro", async () => {
    const suo = browser();
    expect((await suo.passo(codiceDelCollegamento(await messaggioPerChiara()))).verso).toBe("/entra");
    const { dati } = await suo.apri();
    expect(dati?.primo).toEqual({ nome: "Chiara", tipo: "cellulare", verso: "347 •••• 182" });
    expect(JSON.stringify(dati)).not.toMatch(TUTTO_DI_CHIARA);
  });

  test("il codice d'accesso serve comunque; chiesto da lì parte, si entra, e in nessun passo la pagina porta il numero", async () => {
    const suo = browser();
    await suo.passo(codiceDelCollegamento(await messaggioPerChiara()));
    expect((await suo.manda({ intento: "chiedi" })).verso).toMatch(/^\/entra/);
    const alCodice = await suo.apri();
    expect(alCodice.dati?.passo).toMatchObject({ recapito: null, verso: "347 •••• 182" });
    expect(JSON.stringify(alCodice.dati)).not.toMatch(TUTTO_DI_CHIARA);
    // Nemmeno il cookie del passo, che resta sul telefono, porta il numero.
    expect(decodeURIComponent([...suo.barattolo.values()].join(" "))).not.toMatch(TUTTO_DI_CHIARA);
    const sbagliato = await suo.manda({ intento: "entra", codice: codiceArrivato(CHIARA.cellulare) === "000000" ? "111111" : "000000" });
    expect(sbagliato.dati).toMatchObject({ errore: { esito: "sbagliato", restano: 2 } });
    expect(JSON.stringify(sbagliato.dati)).not.toMatch(TUTTO_DI_CHIARA);
    expect((await suo.manda({ intento: "entra", codice: codiceArrivato(CHIARA.cellulare) })).verso).toBe("/casa");
    expect([...suo.barattolo.keys()].some((n) => n.includes("session_token"))).toBe(true);
    expect([...suo.barattolo.keys()].some((n) => n.includes("primo_accesso"))).toBe(false);
  });

  test("valgono i limiti dell'accesso: il quarto codice in 15 minuti non parte, anche metà dalla pagina normale", async () => {
    const suo = browser();
    await suo.passo(codiceDelCollegamento(await messaggioPerChiara()));
    await suo.manda({ intento: "chiedi" });
    const domanda = new Request(`${ORIGINE}/entra`, { method: "POST", headers: { origin: ORIGINE, "user-agent": "Prova" } });
    expect((await chiediCodice(accesso, domanda, CHIARA.cellulare)).esito).toBe("inviato");
    await suo.manda({ intento: "chiedi" });
    const { dati } = await suo.manda({ intento: "chiedi" });
    expect(dati).toMatchObject({ errore: { esito: "troppi-codici" } });
    expect(JSON.stringify(dati)).not.toMatch(TUTTO_DI_CHIARA);
    expect(messaggiFinti().filter((m) => m.tipo === "codice")).toHaveLength(3);
  });

  test("«Cambia email o cellulare» lascia il collegamento e torna all'accesso normale", async () => {
    const suo = browser();
    await suo.passo(codiceDelCollegamento(await messaggioPerChiara()));
    await suo.manda({ intento: "cambia" });
    const { dati } = await suo.apri();
    expect(dati?.primo).toBeNull();
    expect(dati?.passo).toBeNull();
  });
});

describe("un collegamento che non vale più apre l'accesso normale e non dice niente della persona", () => {
  // Quello che vede chi arriva a /entra senza nessun collegamento: deve essere identico.
  const normale = async () => (await browser().apri()).dati;
  const comeSempre = async (codice: string) => {
    const suo = browser();
    expect((await suo.passo(codice)).verso).toBe("/entra");
    expect((await suo.apri()).dati).toEqual(await normale());
    expect([...suo.barattolo.keys()].some((n) => n.includes("primo_accesso")), "il cookie del collegamento sparisce").toBe(false);
    // Nemmeno provando a mandare il modulo parte un codice o si capisce qualcosa.
    svuotaMessaggiFinti();
    const conIlCookie = browser();
    await conIlCookie.passo(codice);
    await conIlCookie.manda({ intento: "chiedi" });
    expect(messaggiFinti()).toEqual([]);
  };

  test("scaduto", async () => {
    const codice = codiceDelCollegamento(await messaggioPerChiara());
    await prova.pool.query("update collegamento_di_primo_accesso set scade_il = now() - interval '1 second'");
    await comeSempre(codice);
  });

  test("già usato: dopo il primo accesso riuscito si spegne, anche se l'accesso è stato dalla pagina normale", async () => {
    const primo = codiceDelCollegamento(await messaggioPerChiara());
    const secondo = codiceDelCollegamento(await messaggioPerChiara());
    const domanda = new Request(`${ORIGINE}/entra`, { method: "POST", headers: { origin: ORIGINE, "user-agent": "Prova" } });
    await chiediCodice(accesso, domanda, CHIARA.cellulare);
    expect((await entra(accesso, domanda, CHIARA.cellulare, codiceArrivato(CHIARA.cellulare))).esito).toBe("entrato");
    expect(await quanti("collegamento_di_primo_accesso")).toBe(0);
    await comeSempre(primo);
    await comeSempre(secondo);
  });

  test.each([
    ["inventato", "AbCdEfGhIjKlMnOpQrStUw"],
    ["vuoto", ""],
    ["lunghissimo", "a".repeat(5000)],
    ["con dentro altro", "x' or 1=1 --"],
  ])("%s", async (_nome, codice) => {
    await messaggioPerChiara();
    await comeSempre(codice);
  });

  test("con l'accesso fermato da ƎE, anche dopo la riapertura: ci vuole un messaggio nuovo", async () => {
    const codice = codiceDelCollegamento(await messaggioPerChiara());
    const sara = { accountId: "", accountDiLavoroId: ID_SARA, agenziaId: ID_AGENZIA, nome: "Sara", cognome: "Bianchi" };
    expect((await fermaLAccesso(accesso, sara, CHIARA.id, { motivo: "perso-o-rubato" })).esito).toBe("fermato");
    await comeSempre(codice);
    await prova.pool.query("update account set fermato_il = null where persona_id = $1", [CHIARA.id]);
    await comeSempre(codice);
  });

  test("se nel frattempo il recapito è cambiato in agenzia: chi ha il vecchio numero non vede quello nuovo", async () => {
    const codice = codiceDelCollegamento(await messaggioPerChiara());
    await prova.pool.query("update account set cellulare = '+393405550999' where persona_id = $1", [CHIARA.id]);
    await comeSempre(codice);
  });

  test("scade mentre la pagina è aperta: «Entra» riporta all'accesso normale, senza provare il codice", async () => {
    const suo = browser();
    await suo.passo(codiceDelCollegamento(await messaggioPerChiara()));
    await suo.manda({ intento: "chiedi" });
    await prova.pool.query("update collegamento_di_primo_accesso set scade_il = now() - interval '1 second'");
    const { verso } = await suo.manda({ intento: "entra", codice: codiceArrivato(CHIARA.cellulare) });
    expect(verso).toMatch(/^\/entra/);
    expect((await suo.apri()).dati).toEqual(await normale());
    expect(await quanti("sessione")).toBe(0);
  });
});

describe("i registri", () => {
  test("il codice, il nome e il numero non finiscono nel registro, nemmeno se il messaggio non parte", async () => {
    const scritte: string[] = [];
    const spie = (["log", "info", "warn", "error"] as const).map((come) =>
      vi.spyOn(console, come).mockImplementation((...parti: unknown[]) => {
        scritte.push(parti.map(String).join(" "));
      }),
    );
    const primaDelleProve = process.env.CONNETTO_MESSAGGI;
    try {
      const codice = codiceDelCollegamento(await messaggioPerChiara());
      const suo = browser();
      await suo.passo(codice);
      await suo.apri();
      await suo.manda({ intento: "chiedi" });
      process.env.CONNETTO_MESSAGGI = "";
      expect(await avvisaDellAdesione(prova.db, CHIARA.id, ADESIONE)).toBe("non-partito");
      expect(scritte.join("\n")).not.toContain(codice);
      expect(scritte.join("\n")).not.toMatch(/passo#/);
      expect(scritte.join("\n")).not.toMatch(TUTTO_DI_CHIARA);
    } finally {
      process.env.CONNETTO_MESSAGGI = primaDelleProve;
      for (const spia of spie) spia.mockRestore();
    }
  });
});

