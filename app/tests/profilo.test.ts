import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { caricaLeSocieta, ID_GLICINI, idDella } from "../prova/societa-di-prova";
import { caricaViaDeiTigli, ID_AGENZIA, PERSONE } from "../prova/via-dei-tigli";
import { creaAccesso, type Accesso } from "../src/accesso/auth.server";
import { schedaDiAccesso } from "../src/accesso/banco.server";
import { chiediCodice, esci, esciDaTutti } from "../src/accesso/entrata.server";
import { applicaMigrazioni } from "../src/db.server";
import { profiloInPagina } from "../src/clienti/profilo";
import { inPagina } from "../src/clienti/tessera";
import { messaggiFinti } from "../src/messaggi.server";
import { databaseVuoto } from "./aiuto";

// Il profilo e «Esci da tutti i dispositivi» (pezzo 4, sessione 4d; storia 2, passo 4, e storia 3, passo 3): dal modulo
// della pagina, com'è chiamato davvero, con un cookie per dispositivo. Il profilo mostra solo i dati di chi è entrato;
// l'uscita chiude tutte le sue sessioni e nessuna di altri. Solo dati inventati; il database tiene il suo orologio.

const ORIGINE = "http://localhost:5173";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_PAOLO = "00000000-0000-4000-8000-000000000302";
const [MARTA, PAOLO, LUCA, GIORGIO] = ["marta.ferri@esempio.it", "paolo.gentile@esempio.it", "luca.benassi@esempio.it", "giorgio.valli@esempio.it"] as const;
const [ANDREA, GIULIA, TERESA] = ["andrea.conti@esempio.it", "giulia.neri@esempio.it", "teresa.bassi@esempio.it"] as const;
const ID_ANDREA = idDella("rappresentante di oggi");
const ID_TERESA = idDella("senza rapporti");
const SOCIETA = "Glicini Immobiliare S.r.l.";

type Argomenti = { request: Request; params: Record<string, string>; context: unknown };
type Pagina = { loader: (a: Argomenti) => Promise<unknown>; action?: (a: Argomenti) => Promise<unknown> };
type Adesione = { codice: string; firma: string; vale: string; prezzo: string };
type Profilo = {
  nome: string;
  tessere: { codice: string; nome: string }[];
  adesioni: Adesione[];
  recapiti: { email: string | null; cellulare: string | null };
  informativa: string | null;
  forma: string;
  daTutti: boolean;
};
type Risposta = { stato: number; verso: string | null; cookie: string[]; dati: Profilo; testo: string };

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let accesso: Accesso;
const pagine: Record<string, Pagina> = {};

const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
const il = (giorno: string) => vi.setSystemTime(new Date(`${giorno}T09:00:00Z`));

async function risposta(fai: () => Promise<unknown> | undefined): Promise<Risposta> {
  const letta = (stato: number, intestazioni: Headers | null, dati: unknown): Risposta => ({
    stato,
    verso: intestazioni?.get("location") ?? null,
    cookie: intestazioni?.getSetCookie() ?? [],
    dati: dati as Profilo,
    testo: JSON.stringify(dati ?? null),
  });
  try {
    const tornato = await fai();
    return tornato instanceof Response ? letta(tornato.status, tornato.headers, null) : letta(200, null, tornato);
  } catch (lanciato) {
    if (!(lanciato instanceof Response)) throw lanciato;
    return letta(lanciato.status, lanciato.headers, null);
  }
}

// Un dispositivo entrato con il codice: apre una pagina, o le manda un modulo.
async function dispositivo(email: string) {
  await prova.pool.query("delete from limite_di_accesso; delete from limite_richieste");
  const domanda = new Request(`${ORIGINE}/entra`, { method: "POST", headers: { origin: ORIGINE, "user-agent": "Prova" } });
  expect((await chiediCodice(accesso, domanda, email)).esito).toBe("inviato");
  const codice = /\b(\d{6})\b/.exec(messaggiFinti().findLast((m) => m.a === email && m.tipo === "codice")?.testo ?? "")?.[1] ?? "";
  const modulo = new Request(`${ORIGINE}/entra`, { method: "POST", headers: { origin: ORIGINE }, body: new URLSearchParams({ intento: "entra", recapito: email, codice }) });
  const entrato = await risposta(() => pagine["/entra"]?.action?.({ request: modulo, params: {}, context: {} }));
  if (entrato.stato !== 302) throw new Error(`${email}: ${entrato.testo}`);
  const cookie = entrato.cookie.map((c) => c.split(";")[0] ?? "").filter((c) => !c.endsWith("=")).join("; ");
  return {
    apre: (percorso: string) =>
      risposta(() => pagine[percorso.split("?")[0] ?? ""]?.loader({ request: new Request(`${ORIGINE}${percorso}`, { headers: { cookie } }), params: {}, context: {} })),
    manda: (campi: Record<string, string>, origine = ORIGINE, altre: Record<string, string> = {}) =>
      risposta(() =>
        pagine["/profilo"]?.action?.({
          request: new Request(`${ORIGINE}/profilo`, { method: "POST", headers: { cookie, origin: origine, ...altre }, body: new URLSearchParams(campi) }),
          params: {},
          context: {},
        }),
      ),
  };
}
const TUTTI = { intento: "esci-da-tutti" };
const sessioniDi = async (email: string) =>
  Number((await righe<{ n: string }>("select count(*) as n from sessione s join account a on a.id = s.account_id where a.email = $1", [email]))[0]?.n);
// Che cosa dice la pagina d'accesso a un dispositivo dove Connetto era aperto e non lo è più.
const dettoAllEntrata = async (d: Awaited<ReturnType<typeof dispositivo>>) => {
  const { data: detto } = (await d.apre("/entra")).dati as unknown as { data: { scaduta: boolean; uscita: string | null } };
  return { scaduta: detto.scaduta, uscita: detto.uscita };
};
const uscite = () =>
  righe<{ persona: string; voce: string; fonte: string; da: string | null }>(
    "select persona_id as persona, voce, fonte, da_lavoro_id as da from fatto where tipo = 'uscita-da-tutti' order by il",
  );

async function adesione(societa: string, giorno: string, firma: string) {
  const [r] = await righe<{ id: string }>("select id from rappresentante where persona_id = $1 and societa_id = $2", [firma, societa]);
  await prova.pool.query(
    `insert into adesione (societa_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, rappresentante_id, da_lavoro_id)
     values ($1, $2, 'proprietario', $3, $4, $5, $6)`,
    [societa, ID_AGENZIA, giorno, firma, r?.id ?? null, ID_SARA],
  );
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  il("2026-12-15");
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await caricaLeSocieta(prova.db);
  await prova.pool.query("update account set benvenuto_visto_il = now()");
  await prova.pool.query("update persona set forma = 'femminile' where id = $1", [ID_MARTA]);
  // Una seconda casa di Marta, attiva, e una non ancora attiva: nell'adesione conta solo ciò che vede oggi.
  await prova.pool.query(
    `with c as (insert into casa (agenzia_id, via, civico, comune, attiva_dal) values
         ('${ID_AGENZIA}', 'Via Mascarella', '1', 'Bologna', '2026-12-01'), ('${ID_AGENZIA}', 'Via Mascarella', '2', 'Bologna', null) returning id)
     insert into proprieta (casa_id, persona_id, agenzia_id, dal) select id, '${ID_MARTA}', '${ID_AGENZIA}', '2026-12-01' from c`,
  );
  process.env.DATABASE_URL = prova.url;
  accesso = creaAccesso(prova.db);
  pagine["/profilo"] = (await import("../src/routes/profilo")) as unknown as Pagina;
  pagine["/casa"] = (await import("../src/routes/casa")) as unknown as Pagina;
  pagine["/entra"] = (await import("../src/routes/entra")) as unknown as Pagina;
  pagine["/tessera"] = (await import("../src/routes/tessera")) as unknown as Pagina;
});
afterEach(async () => {
  il("2026-12-15");
  await prova.pool.query("delete from sessione");
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("«Esci da tutti i dispositivi»", () => {
  test("chiude le sessioni di Marta su ogni dispositivo e nessuna di altri; un dispositivo chiuso non apre più niente", async () => {
    const [telefono, computer, tablet] = [await dispositivo(MARTA), await dispositivo(MARTA), await dispositivo(MARTA)];
    const [paolo, luca] = [await dispositivo(PAOLO), await dispositivo(LUCA)];
    expect(await sessioniDi(MARTA)).toBe(3);

    const uscita = await telefono.manda(TUTTI);
    expect([uscita.stato, uscita.verso]).toEqual([302, "/entra?uscita=tutti"]);
    // Anche il cookie di questo dispositivo si cancella, e quello che fa dire «ogni 30 giorni».
    expect(uscita.cookie.filter((c) => /session_token=;.*Max-Age=0/i.test(c))).toHaveLength(1);
    expect(uscita.cookie.filter((c) => /era_dentro=;.*Max-Age=0/i.test(c))).toHaveLength(1);

    expect(await sessioniDi(MARTA)).toBe(0);
    for (const chiuso of [telefono, computer, tablet]) {
      for (const pagina of ["/profilo", "/casa", "/tessera"]) {
        expect((await chiuso.apre(pagina)).verso).toBe(`/entra?torna=${encodeURIComponent(pagina)}`);
      }
      // Nemmeno un modulo: niente si chiude due volte.
      expect((await chiuso.manda(TUTTI)).verso).toBe("/entra?torna=%2Fprofilo");
    }
    expect((await paolo.apre("/profilo")).dati.nome).toBe("Paolo Gentile");
    expect((await luca.apre("/profilo")).dati.nome).toBe("Luca Benassi");

    // Con un codice nuovo si rientra.
    expect((await (await dispositivo(MARTA)).apre("/profilo")).dati.nome).toBe("Marta Ferri");
  });

  test("resta nel quaderno, una volta, e Sara lo legge nella scheda di Marta", async () => {
    await prova.pool.query("alter table fatto disable trigger user; delete from fatto where tipo = 'uscita-da-tutti'; alter table fatto enable trigger user");
    await dispositivo(MARTA);
    await dispositivo(MARTA);
    // Due invii insieme, tutti e due già riconosciuti: il secondo trova tutto chiuso e non scrive un altro fatto.
    const [marta] = await righe<{ accountId: string }>('select id as "accountId" from account where email = $1', [MARTA]);
    const chi = { accountId: marta?.accountId ?? "", personaId: ID_MARTA };
    const richiesta = () => new Request(`${ORIGINE}/profilo`, { method: "POST", headers: { origin: ORIGINE } });
    await Promise.all([esciDaTutti(accesso, richiesta(), chi), esciDaTutti(accesso, richiesta(), chi)]);
    expect(await sessioniDi(MARTA)).toBe(0);
    expect(await uscite()).toEqual([{ persona: ID_MARTA, voce: "accesso", fonte: "piattaforma", da: null }]);
    const [sara] = await righe<{ id: string }>("select id from account where account_di_lavoro_id = $1", [ID_SARA]);
    const operatore = { accountId: sara?.id ?? "", accountDiLavoroId: ID_SARA, agenziaId: ID_AGENZIA, nome: "Sara", cognome: "Bianchi" };
    expect((await schedaDiAccesso(prova.db, operatore, ID_MARTA))?.modifiche[0]).toMatchObject({ tipo: "uscita-da-tutti", da: "Marta Ferri", motivo: null, canale: null });
    expect((await schedaDiAccesso(prova.db, operatore, ID_PAOLO))?.modifiche.filter((m) => m.tipo === "uscita-da-tutti")).toEqual([]);
  });

  test("chi è lo dice solo la sessione: un modulo fatto a mano con un'altra persona chiude le proprie e basta", async () => {
    const [marta, paolo] = [await dispositivo(MARTA), await dispositivo(PAOLO)];
    const [altro] = await righe<{ id: string }>("select id from account where email = $1", [MARTA]);
    const id = altro?.id ?? "";
    await paolo.manda({ ...TUTTI, account: id, accountId: id, account_id: id, persona: ID_MARTA, personaId: ID_MARTA });
    expect([await sessioniDi(MARTA), await sessioniDi(PAOLO)]).toEqual([1, 0]);
    expect((await marta.apre("/profilo")).dati.nome).toBe("Marta Ferri");
  });

  test("da un altro sito no, e un intento che non c'è nemmeno: resta tutto aperto", async () => {
    const [telefono, computer] = [await dispositivo(MARTA), await dispositivo(MARTA)];
    const prima = (await uscite()).length;
    expect((await telefono.manda(TUTTI, "https://altro-sito.esempio")).stato).toBe(403);
    expect((await telefono.manda({ intento: "chiudi" })).stato).toBe(400);
    expect(await sessioniDi(MARTA)).toBe(2);
    expect((await computer.apre("/profilo")).stato).toBe(200);
    expect(await uscite()).toHaveLength(prima);
  });

  test("«Esci» resta solo di questo dispositivo, e non è un fatto del quaderno", async () => {
    const [telefono, computer] = [await dispositivo(MARTA), await dispositivo(MARTA)];
    const prima = (await uscite()).length;
    expect((await telefono.manda({ intento: "esci" })).verso).toBe("/entra?uscita=1");
    expect((await telefono.apre("/profilo")).verso).toBe("/entra?torna=%2Fprofilo");
    expect((await computer.apre("/profilo")).stato).toBe(200);
    expect(await uscite()).toHaveLength(prima);
  });

  test("il database: senza chi lavora solo questo fatto, e mai con un dettaglio", async () => {
    const rifiutata = async (istruzione: string) =>
      prova.pool.query(istruzione).then(
        () => "accettata",
        (e: unknown) => (e as { constraint?: string }).constraint ?? "altro",
      );
    const riga = (tipo: string, da: string, altro = "", valore = "") =>
      `insert into fatto (voce, tipo, fonte, persona_id, da_lavoro_id${altro && `, ${altro}`}) values ('accesso', '${tipo}', 'piattaforma', '${ID_PAOLO}', ${da}${valore && `, ${valore}`})`;
    expect(await rifiutata(riga("fermato", "null", "motivo", "'telefono-rubato'"))).toBe("fatto_chi_lo_fa");
    expect(await rifiutata(riga("uscita-da-tutti", `'${ID_SARA}'`))).toBe("fatto_chi_lo_fa");
    expect(await rifiutata(riga("uscita-da-tutti", "null", "nota", "'da casa di Luca'"))).toBe("fatto_accesso_completo");
  });
});

describe("«Esci» da un dispositivo solo", () => {
  test("se la libreria frena l'uscita (60 al minuto per connessione) la pagina non dice «si è chiuso»", async () => {
    const telefono = await dispositivo(MARTA);
    const rete = { "x-forwarded-for": "203.0.113.7" };
    const senzaNessuno = new Request(`${ORIGINE}/profilo`, { method: "POST", headers: { origin: ORIGINE, ...rete } });
    for (let n = 0; n < 60; n += 1) await esci(accesso, senzaNessuno);
    expect((await telefono.manda({ intento: "esci" }, ORIGINE, rete)).stato).toBe(503);
    expect(await sessioniDi(MARTA)).toBe(1);
    // «Esci da tutti» chiude da sé le sessioni: il freno non lo ferma.
    expect((await telefono.manda(TUTTI, ORIGINE, rete)).stato).toBe(302);
    expect(await sessioniDi(MARTA)).toBe(0);
  });
});

describe("sul dispositivo rimasto chiuso la pagina d'accesso dice perché (punto aperto della 4d)", () => {
  test("chiuso da «Esci da tutti» fatto altrove: non dice che sono passati 30 giorni", async () => {
    const [telefono, tablet] = [await dispositivo(MARTA), await dispositivo(MARTA)];
    expect((await telefono.manda(TUTTI)).stato).toBe(302);
    il("2027-01-13"); // 29 giorni dopo l'entrata
    expect(await dettoAllEntrata(tablet)).toEqual({ scaduta: false, uscita: "Connetto si è chiuso su questo dispositivo. Per rientrare serve un codice." });
  });

  test("dopo 30 giorni dall'entrata dice che ogni 30 giorni serve un codice nuovo", async () => {
    const tablet = await dispositivo(MARTA);
    await prova.pool.query("delete from sessione");
    il("2027-01-14");
    expect(await dettoAllEntrata(tablet)).toEqual({ scaduta: true, uscita: null });
  });
});

describe("il profilo mostra solo i dati di chi è entrato", () => {
  test("Marta: la tessera, come entra, l'adesione per le case che vede oggi, l'informativa e la forma", async () => {
    const { dati, testo } = await (await dispositivo(MARTA)).apre("/profilo");
    expect(dati).toMatchObject({
      nome: "Marta Ferri",
      tessere: [{ nome: "Marta Ferri", ruolo: "proprietaria", da: "marzo 2016" }],
      adesioni: [{ firma: "La tua adesione, firmata il 1° marzo 2016.", vale: "Vale per le tue 2 case · una tessera sola", prezzo: "Prezzo e periodo: da definire." }],
      recapiti: { email: MARTA, cellulare: "347 555 0101" },
      informativa: "il 1° marzo 2016",
      forma: "Al femminile",
      daTutti: false,
    });
    // Di nessun altro: né chi possiede con lei, né chi abita, né gli identificativi.
    for (const p of PERSONE.filter((x) => x.id !== ID_MARTA)) {
      expect(testo).not.toContain(p.id);
      expect(testo).not.toContain(p.email);
      expect(testo).not.toContain(p.cognome);
    }
    expect(testo).not.toMatch(/Via |Glicini|canone|account/i);
  });

  test("Luca in affitto: l'adesione è gratuita e vale per la sua casa in affitto; la forma non scelta lo dice", async () => {
    const { dati, testo } = await (await dispositivo(LUCA)).apre("/profilo");
    expect(dati.adesioni).toMatchObject([{ firma: "La tua adesione, firmata il 1° febbraio 2024.", vale: "Vale per la tua casa in affitto", prezzo: "Prezzo: gratuita." }]);
    expect(dati.forma).toBe("Senza maschile né femminile");
    expect(testo).not.toMatch(/Marta|Paolo|Anna|da definire/);
  });

  test("un giorno che comincia per vocale ha l'articolo giusto: «firmata l'11», «ricevuta l'8»", () => {
    // Fine del pezzo 4: usciva «firmata il 11 dicembre». Vale per la tessera, il profilo e l'adesione di una società.
    const t = (giorno: string) =>
      inPagina({ codice: "EE-1111-11", ruolo: "proprietario", giorno, societaId: null, ragioneSociale: null, firmataDaTe: true, rappresenta: null }, { nome: "Marta", cognome: "Ferri", forma: null });
    expect([t("2026-12-11"), t("2026-12-08"), t("2026-12-01"), t("2026-12-18")].map((x) => x.firmataIl)).toEqual([
      "l'11 dicembre 2026",
      "l'8 dicembre 2026",
      "il 1° dicembre 2026",
      "il 18 dicembre 2026",
    ]);
    const detto = profiloInPagina(
      {
        adesioni: [
          { tessera: t("2026-12-11"), ruolo: "proprietario", firmataDaTe: true, case: 1 },
          { tessera: { ...t("2026-12-08"), nome: SOCIETA, societa: true }, ruolo: "proprietario", firmataDaTe: true, case: 1 },
          { tessera: { ...t("2026-12-08"), nome: SOCIETA, societa: true }, ruolo: "proprietario", firmataDaTe: false, case: 1 },
        ],
        email: null,
        cellulare: null,
        informativa: "2026-12-11",
        telefono: null,
      },
      null,
    );
    expect(detto.adesioni.map((a) => a.firma)).toEqual([
      "La tua adesione, firmata l'11 dicembre 2026.",
      `Adesione di ${SOCIETA}, firmata da te l'8 dicembre 2026.`,
      `Adesione di ${SOCIETA}, firmata l'8 dicembre 2026 da chi la rappresentava quel giorno.`,
    ]);
    expect(detto.informativa).toBe("l'11 dicembre 2026");
  });

  test("Giorgio, senza adesione né cellulare di altri: niente tessera né adesione, solo come entra", async () => {
    await prova.pool.query("update account set cellulare = null, cellulare_verificato = false where email = $1", [GIORGIO]);
    const { dati } = await (await dispositivo(GIORGIO)).apre("/profilo");
    expect(dati).toMatchObject({ tessere: [], adesioni: [], recapiti: { email: GIORGIO, cellulare: null }, informativa: null });
  });

  test("accesso fermato: la pagina d'accesso dice il giorno con l'articolo giusto", async () => {
    for (const [giorno, detto] of [["11", "l'11 dicembre"], ["12", "il 12 dicembre"]]) {
      await prova.pool.query("update account set fermato_il = $2 where email = $1", [GIORGIO, `2026-12-${giorno ?? ""}T10:00:00+01:00`]);
      try {
        await expect(dispositivo(GIORGIO)).rejects.toThrow(`"il":"${detto ?? ""}"`);
      } finally {
        await prova.pool.query("update account set fermato_il = null where email = $1", [GIORGIO]);
      }
    }
  });

  test("chi ha solo il cellulare non legge l'email segnaposto", async () => {
    await prova.pool.query("update account set email = 'senza-email-1@connetto.invalid' where email = $1", [LUCA]);
    try {
      const { dati, testo } = await (await dispositivo("+393495550103")).apre("/profilo");
      expect(dati.recapiti).toEqual({ email: null, cellulare: "349 555 0103" });
      expect(testo).not.toContain(".invalid");
    } finally {
      await prova.pool.query("update account set email = $1 where email = 'senza-email-1@connetto.invalid'", [LUCA]);
    }
  });

  test("la tessera e l'adesione della Glicini solo a chi la rappresenta oggi; «da te» solo a chi l'ha firmata", async () => {
    await adesione(ID_GLICINI, "2026-12-14", ID_ANDREA);
    const andrea = await (await dispositivo(ANDREA)).apre("/profilo");
    expect(andrea.dati.tessere).toMatchObject([{ nome: "Glicini Immobiliare S.r.l." }]);
    expect(andrea.dati.adesioni).toMatchObject([
      {
        codice: andrea.dati.tessere[0]?.codice,
        firma: "Adesione di Glicini Immobiliare S.r.l., firmata da te il 14 dicembre 2026.",
        vale: "Vale per la sua casa",
        prezzo: "Prezzo e periodo: da definire.",
      },
    ]);
    // Giulia la rappresentava fino al 10 dicembre: niente della Glicini.
    const giulia = await (await dispositivo(GIULIA)).apre("/profilo");
    expect([giulia.dati.tessere, giulia.dati.adesioni]).toEqual([[], []]);
    expect(giulia.testo).not.toMatch(/Glicini|EE-\d/);

    // Dal 1° gennaio la rappresenta Teresa: vede l'adesione, senza il nome di chi l'ha firmata; Andrea non la vede più.
    await prova.pool.query("update rappresentante set al = '2026-12-31' where persona_id = $1", [ID_ANDREA]);
    await prova.pool.query(
      `insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ($1, $2, $3, '2027-01-01', 'visura-camerale', '2027-01-01')`,
      [ID_GLICINI, ID_TERESA, ID_AGENZIA],
    );
    il("2027-01-02");
    const teresa = await (await dispositivo(TERESA)).apre("/profilo");
    expect(teresa.dati.adesioni).toMatchObject([
      { firma: "Adesione di Glicini Immobiliare S.r.l., firmata il 14 dicembre 2026 da chi la rappresentava quel giorno." },
    ]);
    expect(teresa.testo).not.toMatch(/Andrea|Conti|Giulia|Neri/);
    expect((await (await dispositivo(ANDREA)).apre("/profilo")).testo).not.toMatch(/Glicini|EE-\d/);
  });
});
