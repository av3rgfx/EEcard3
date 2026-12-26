import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { caricaViaDeiTigli, ID_LOCAZIONE_FINITA, ID_TIGLI, PERSONE, type Tipo } from "../prova/via-dei-tigli";
import { daSeguire, schedaDiAccesso, type Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { apertiDiRecente, cerca, modificaLaPersona, segnaAperta, svuotaRecenti } from "../src/lavoro/persone.server";
import { nuovaCasaDallaRicerca, paroleScritte, pezziTrovati } from "../src/lavoro/ricerca";
import { databaseVuoto } from "./aiuto";

// La ricerca dell'operatore (DESIGN.md, «Richieste del collaboratore di ƎE», «Ricerca dell'operatore» e «Schermate»;
// scelte dell'agente A e B nel ticket .scratch/attivazione-in-ufficio/01-revisione-attivazione.md): per nome,
// indirizzo, email o cellulare, con la riga «chi è e dove»; «Aperti di recente» sul server, per account di lavoro.
// Solo dati inventati: Via dei Tigli 14 e, creati qui, gli omonimi di Marco Rinaldi della storia 2 del pezzo 2.

const OGGI = "2027-01-12";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_TERESA = "00000000-0000-4000-8000-000000000308";
const ID_SAN_FELICE = "00000000-0000-4000-8000-000000000103";
const ID_MARCO_SAN_FELICE = "00000000-0000-4000-8000-000000000311";
const ID_MARCO_SENZA_CASA = "00000000-0000-4000-8000-000000000312";
const id = (tipo: Tipo) => PERSONE.find((p) => p.tipo === tipo)?.id ?? "";
const MARTA = id("proprietario");
const LUCA = id("inquilino");
const MARCO = id("ex inquilino");

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let teresa: Operatore;
let paola: Operatore;

async function operatore(idDiLavoro: string): Promise<Operatore> {
  const { rows } = await prova.pool.query<{ accountId: string; agenziaId: string; nome: string; cognome: string }>(
    `select a.id as "accountId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDiLavoro],
  );
  const [chi] = rows;
  if (!chi) throw new Error(`nessun operatore ${idDiLavoro}`);
  return { ...chi, accountDiLavoroId: idDiLavoro };
}

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(
    `-- Un'altra operatrice di ƎE e un'altra agenzia con la sua.
     insert into account_di_lavoro (id, agenzia_id, nome, cognome)
       select '${ID_TERESA}', agenzia_id, 'Teresa', 'Lodi' from account_di_lavoro where id = '${ID_SARA}';
     insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '${ID_TERESA}', 'teresa.lodi@ee-esempio.it', true);
     insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri');
     insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true);
     -- Gli omonimi della storia 2: un Marco Rinaldi che possiede Via San Felice 8 e uno senza case.
     insert into casa (id, agenzia_id, via, civico, comune) select '${ID_SAN_FELICE}', agenzia_id, 'Via San Felice', '8', 'Bologna' from casa where id = '${ID_TIGLI}';
     insert into persona (id, agenzia_id, nome, cognome)
       select '${ID_MARCO_SAN_FELICE}'::uuid, agenzia_id, 'Marco', 'Rinaldi' from persona where id = '${MARCO}'
       union all select '${ID_MARCO_SENZA_CASA}'::uuid, agenzia_id, 'Marco', 'Rinaldi' from persona where id = '${MARCO}';
     insert into account (tipo, persona_id, email, email_verificata) values
       ('cliente', '${ID_MARCO_SAN_FELICE}', 'm.rinaldi@esempio.it', true),
       ('cliente', '${ID_MARCO_SENZA_CASA}', 'marco.r@esempio.it', true);
     insert into proprieta (casa_id, persona_id, agenzia_id, dal) select '${ID_SAN_FELICE}', '${ID_MARCO_SAN_FELICE}', agenzia_id, '2021-04-01' from casa where id = '${ID_SAN_FELICE}';
     -- Una persona con l'accento, per la ricerca senza accenti.
     insert into persona (agenzia_id, nome, cognome) select agenzia_id, 'Niccolò', 'Pàstori' from persona where id = '${MARCO}';`,
  );
  sara = await operatore(ID_SARA);
  teresa = await operatore(ID_TERESA);
  paola = await operatore(ID_PAOLA);
});

afterAll(async () => {
  await prova.chiudi();
});

beforeEach(async () => {
  await prova.pool.query("update account_di_lavoro set aperti_di_recente = null; update account set fermato_il = null; delete from limite_di_accesso");
});

const persone = async (scritto: string, chi = sara) => (await cerca(prova.db, chi, scritto, OGGI)).persone.map((p) => `${p.nome} ${p.cognome} · ${p.riga}`);
const case_ = async (scritto: string, chi = sara) => (await cerca(prova.db, chi, scritto, OGGI)).case.map((c) => c.indirizzo);

describe("omonimi distinti", () => {
  const TRE_MARCO = [
    "Marco Rinaldi · in affitto fino al 31/12/2023 · Via dei Tigli 14, int. 3, Bologna",
    "Marco Rinaldi · nessuna casa ancora",
    "Marco Rinaldi · possiede Via San Felice 8, Bologna",
  ];

  test("nella ricerca tre Marco Rinaldi sono tre righe diverse", async () => {
    expect((await persone("rinaldi marco")).sort()).toEqual(TRE_MARCO);
  });

  test("nella pagina della persona e nei suoi fogli la stessa riga dice quale Marco è", async () => {
    const righe = await Promise.all(
      [MARCO, ID_MARCO_SAN_FELICE, ID_MARCO_SENZA_CASA].map(async (p) => {
        const scheda = await schedaDiAccesso(prova.db, sara, p, { oggi: OGGI });
        return `${scheda?.nome ?? ""} ${scheda?.cognome ?? ""} · ${scheda?.riga ?? ""}`;
      }),
    );
    expect(righe.sort()).toEqual(TRE_MARCO);
  });

  test("in «Fermi da soli» i due Marco fermi si distinguono", async () => {
    await prova.pool.query(
      `insert into limite_di_accesso (account_id, errori_di_fila, fermo_il)
       select id, 10, now() from account where persona_id in ('${MARCO}', '${ID_MARCO_SAN_FELICE}')`,
    );
    const { fermi } = await daSeguire(prova.db, sara, OGGI);
    expect(fermi.map((f) => `${f.nome} ${f.cognome} · ${f.riga}`).sort()).toEqual([TRE_MARCO[0], TRE_MARCO[2]]);
  });
});

describe("ricerca per nome, indirizzo, email e cellulare (scelta A)", () => {
  test.each([
    "tigli 14",
    "Tigli 14",
    "14 tigli",
    "via tigli",
    "Via dei Tigli 14 int 3",
    "Via dei Tigli 14, int. 3, Bologna",
    "via dei tìgli 14 interno 3",
    "TIGLI",
  ])("«%s» trova Via dei Tigli 14", async (scritto) => {
    expect(await case_(scritto)).toEqual(["Via dei Tigli 14, int. 3, Bologna"]);
  });

  test("sotto la casa chi la possiede e chi ci abita oggi", async () => {
    const { case: trovate } = await cerca(prova.db, sara, "tigli 14", OGGI);
    expect(trovate[0]?.chi).toBe("di Marta Ferri e Paolo Gentile · ci abitano Luca Benassi e Anna Galli");
  });

  test("con un indirizzo, in «Persone» le persone della casa: prima quelle di oggi, in fondo quelle di prima", async () => {
    expect(await persone("tigli 14")).toEqual([
      "Luca Benassi · in affitto · Via dei Tigli 14, int. 3, Bologna",
      "Marta Ferri · possiede Via dei Tigli 14, int. 3, Bologna",
      "Anna Galli · in affitto · Via dei Tigli 14, int. 3, Bologna",
      "Paolo Gentile · possiede Via dei Tigli 14, int. 3, Bologna",
      "Marco Rinaldi · in affitto fino al 31/12/2023 · Via dei Tigli 14, int. 3, Bologna",
    ]);
  });

  test("nome e cognome in qualsiasi ordine, dall'inizio di ogni parola, senza maiuscole né accenti", async () => {
    for (const scritto of ["ferri", "Marta Ferri", "ferri marta", "FER MAR", "marta.ferri@"]) {
      expect(await persone(scritto), scritto).toEqual(["Marta Ferri · possiede Via dei Tigli 14, int. 3, Bologna"]);
    }
    expect(await persone("niccolo pastori")).toEqual(["Niccolò Pàstori · nessuna casa ancora"]);
    expect(await persone("erri")).toEqual([]);
  });

  test("nomi di altre lingue senza i loro segni, e cognomi con l'apostrofo anche scritti uniti", async () => {
    // Chi è al banco scrive spesso senza i segni delle lettere: «kovacevic» per «Kovačević», «lukasz» per «Łukasz».
    // Il nome scritto con i suoi segni si trova lo stesso.
    const { rows } = await prova.pool.query<{ id: string }>(
      `insert into persona (agenzia_id, nome, cognome)
       select persona.agenzia_id, nuove.nome, nuove.cognome from persona,
         (values ('Ana', 'Kovačević'), ('Ștefan', 'Ionescu-Dragă'), ('Łukasz', 'Øster'), ('Ayşe', 'Yılmaz'), ('Rosa', 'D''Angelo'))
           as nuove(nome, cognome)
       where persona.id = '${MARCO}' returning id`,
    );
    try {
      const trova = async (scritto: string) => (await persone(scritto)).map((r) => r.split(" · ")[0]);
      expect(await trova("kovacevic")).toEqual(["Ana Kovačević"]);
      expect(await trova("Kovačević ana")).toEqual(["Ana Kovačević"]);
      expect(await trova("stefan draga")).toEqual(["Ștefan Ionescu-Dragă"]);
      expect(await trova("lukasz oster")).toEqual(["Łukasz Øster"]);
      expect(await trova("ayse yilmaz")).toEqual(["Ayşe Yılmaz"]);
      for (const scritto of ["d'angelo", "dangelo", "angelo rosa", "D Angelo"]) {
        expect(await trova(scritto), scritto).toEqual(["Rosa D'Angelo"]);
      }
    } finally {
      await prova.pool.query("delete from persona where id = any($1::uuid[])", [rows.map((r) => r.id)]);
    }
  });

  test("email e cellulare scritti per intero", async () => {
    expect(await persone("marco.rinaldi@esempio.it")).toEqual([
      "Marco Rinaldi · in affitto fino al 31/12/2023 · Via dei Tigli 14, int. 3, Bologna",
    ]);
    expect(await persone("333 555 0105")).toEqual(["Marco Rinaldi · in affitto fino al 31/12/2023 · Via dei Tigli 14, int. 3, Bologna"]);
    expect(await persone("+39 349 555 0103")).toEqual(["Luca Benassi · in affitto · Via dei Tigli 14, int. 3, Bologna"]);
    expect(await persone("347 555 0101")).toEqual(["Marta Ferri · possiede Via dei Tigli 14, int. 3, Bologna"]);
  });

  test("oltre 10 persone, si vedono le prime 10 e si sa che ce ne sono altre", async () => {
    await prova.pool.query(
      `insert into persona (agenzia_id, nome, cognome) select agenzia_id, 'Omonimo', 'Rossi ' || n from persona, generate_series(1, 12) n
       where id = '${MARTA}'`,
    );
    const esito = await cerca(prova.db, sara, "rossi", OGGI);
    expect(esito.persone).toHaveLength(10);
    expect(esito.altrePersone).toBe(true);
    await prova.pool.query("delete from persona where nome = 'Omonimo'");
  });

  test("solo fra le persone e le case dell'agenzia di chi cerca; chi lavora non è un cliente", async () => {
    expect(await persone("bianchi")).toEqual([]);
    expect(await persone("ferri", paola)).toEqual([]);
    expect(await case_("tigli", paola)).toEqual([]);
  });

  test("un rapporto con la casa di un'altra agenzia non porta qui né il suo indirizzo né i suoi nomi", async () => {
    // Dalla sessione 2b il database lo vieta (tests/casa.test.ts); qui lo si forza con i controlli delle chiavi spenti,
    // per provare la seconda difesa: Marta legata a una casa dell'altra agenzia, e una persona dell'altra agenzia
    // proprietaria in Via dei Tigli 14.
    await prova.pool.query(
      `insert into casa (id, agenzia_id, via, civico, comune) values ('00000000-0000-4000-8000-0000000001f1', '${ID_ALTRA_AGENZIA}', 'Via Lontana', '3', 'Modena');
       insert into persona (id, agenzia_id, nome, cognome) values ('00000000-0000-4000-8000-0000000003f1', '${ID_ALTRA_AGENZIA}', 'Bruno', 'Esterni');
       set session_replication_role = replica;
       insert into proprieta (casa_id, persona_id, agenzia_id, dal) values
         ('00000000-0000-4000-8000-0000000001f1', '${MARTA}', '${ID_ALTRA_AGENZIA}', '2020-01-01'),
         ('${ID_TIGLI}', '00000000-0000-4000-8000-0000000003f1', '${ID_ALTRA_AGENZIA}', '2020-01-01');
       set session_replication_role = origin;`,
    );
    try {
      expect(await persone("ferri")).toEqual(["Marta Ferri · possiede Via dei Tigli 14, int. 3, Bologna"]);
      const tigli = (await cerca(prova.db, sara, "tigli 14", OGGI)).case.map((c) => c.chi).join(" ");
      expect(tigli).toContain("Marta Ferri");
      expect(tigli).not.toContain("Bruno");
      const scheda = await schedaDiAccesso(prova.db, sara, MARTA, { oggi: OGGI });
      expect(scheda?.rapporti.map((r) => r.via)).toEqual(["Via dei Tigli"]);
    } finally {
      await prova.pool.query(
        `delete from proprieta where persona_id = '00000000-0000-4000-8000-0000000003f1' or casa_id = '00000000-0000-4000-8000-0000000001f1';
         delete from persona where id = '00000000-0000-4000-8000-0000000003f1';
         delete from casa where id = '00000000-0000-4000-8000-0000000001f1';`,
      );
    }
  });

  test("troppo poco, o solo caratteri speciali: niente", async () => {
    for (const scritto of ["a", "%%", "__", "  ", "via", "int."]) {
      const esito = await cerca(prova.db, sara, scritto, OGGI);
      expect([esito.persone, esito.case], scritto).toEqual([[], []]);
    }
  });

  test("oltre 10 case, si vedono le prime 10 e il suggerimento", async () => {
    await prova.pool.query(
      `insert into casa (agenzia_id, via, civico, interno, comune)
       select agenzia_id, 'Via dei Tigli', '20', n::text, 'Bologna' from casa, generate_series(1, 12) n where id = '${ID_TIGLI}'`,
    );
    const esito = await cerca(prova.db, sara, "tigli", OGGI);
    expect(esito.case).toHaveLength(10);
    expect(esito.altreCase).toBe(true);
    expect((await cerca(prova.db, sara, "tigli 20 7", OGGI)).case.map((c) => c.indirizzo)).toEqual(["Via dei Tigli 20, int. 7, Bologna"]);
    await prova.pool.query("delete from casa where via = 'Via dei Tigli' and civico = '20'");
  });

  test("la persona cambiata in «Modifica» si trova con il nome nuovo, non più con quello vecchio", async () => {
    const esito = await modificaLaPersona(prova.db, sara, ID_MARCO_SENZA_CASA, { nome: "Marco", cognome: "Rinaldini", forma: "maschile" });
    expect(esito.esito).toBe("modificata");
    expect(await persone("rinaldini")).toEqual(["Marco Rinaldini · nessuna casa ancora"]);
    expect((await persone("rinaldi marco")).filter((r) => r.includes("nessuna casa"))).toEqual(["Marco Rinaldini · nessuna casa ancora"]);
    await modificaLaPersona(prova.db, sara, ID_MARCO_SENZA_CASA, { nome: "Marco", cognome: "Rinaldi", forma: "" });
  });
});

// «Nessuna casa per «…». Nuova casa» solo in fondo a una ricerca senza risultati, e non per un'email o un cellulare
// (DESIGN.md, «Attivazione», «come nasce una casa»; revisione della 2b).
describe("ricerca per codice della tessera (pezzo 4, sessione 4b, scelta A)", () => {
  const codiceDi = async (persona: string) =>
    (await prova.pool.query<{ codice: string }>("select t.codice from tessera t join adesione a on a.id = t.adesione_id where a.persona_id = $1", [persona])).rows[0]?.codice ?? "";

  test("con e senza trattini, con gli spazi, senza «EE» e in minuscolo: trova la persona, e solo lei", async () => {
    const codice = await codiceDi(MARTA);
    expect(codice).toMatch(/^EE-\d{4}-\d{2}$/);
    const cifre = codice.replace(/\D/g, "");
    for (const scritto of [codice, codice.replaceAll("-", ""), codice.toLowerCase(), codice.replaceAll("-", " "), cifre, `${cifre.slice(0, 4)}-${cifre.slice(4)}`, `ƎE-${cifre}`]) {
      const trovati = await cerca(prova.db, sara, scritto, OGGI);
      expect(trovati.persone.map((p) => p.id), scritto).toEqual([MARTA]);
      expect([trovati.societa, trovati.case], scritto).toEqual([[], []]);
    }
  });

  test("il codice di una tessera di un'altra agenzia non si trova, e chi lavora lì trova solo i suoi", async () => {
    const [ID_IVO, ID_CASA_DI_IVO] = ["00000000-0000-4000-8000-000000000321", "00000000-0000-4000-8000-000000000121"];
    await prova.pool.query(
      `insert into persona (id, agenzia_id, nome, cognome) values ('${ID_IVO}', '${ID_ALTRA_AGENZIA}', 'Ivo', 'Sarti');
       insert into casa (id, agenzia_id, via, civico, comune) values ('${ID_CASA_DI_IVO}', '${ID_ALTRA_AGENZIA}', 'Via Ferrara', '2', 'Imola');
       insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${ID_CASA_DI_IVO}', '${ID_IVO}', '${ID_ALTRA_AGENZIA}', '2026-01-01');
       insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
         values ('${ID_IVO}', '${ID_ALTRA_AGENZIA}', 'proprietario', '2026-01-01', '${ID_IVO}', '${ID_PAOLA}');`,
    );
    const [suo, diMarta] = [await codiceDi(ID_IVO), await codiceDi(MARTA)];
    expect((await cerca(prova.db, paola, suo, OGGI)).persone.map((p) => p.id)).toEqual([ID_IVO]);
    expect(await cerca(prova.db, sara, suo, OGGI)).toMatchObject({ persone: [], societa: [], case: [] });
    expect(await cerca(prova.db, paola, diMarta, OGGI)).toMatchObject({ persone: [], societa: [], case: [] });
  });

  test("un codice che nessuno ha non trova niente, non propone «Nuova casa» e non evidenzia pezzi d'indirizzo", async () => {
    const [libero] = (
      await prova.pool.query<{ codice: string }>(
        "select c as codice from generate_series(0, 99) n, lateral (select 'EE-0000-' || lpad(n::text, 2, '0') as c) x where not exists (select from tessera where codice = c) limit 1",
      )
    ).rows;
    const trovati = await cerca(prova.db, sara, libero?.codice ?? "", OGGI);
    expect(trovati).toMatchObject({ persone: [], societa: [], case: [] });
    expect(nuovaCasaDallaRicerca({ ...trovati, scritto: libero?.codice ?? "" })).toBe(false);
    expect(paroleScritte("ee-1400-15")).toEqual([]);
  });
});

describe("«Nuova casa» in fondo alla ricerca", () => {
  const nessuno = { persone: [], altrePersone: false, societa: [], altreSocieta: false, case: [], altreCase: false };
  const marta = { id: "x", nome: "Marta", cognome: "Ferri", riga: "possiede Via dei Tigli 14, int. 3" };
  test("senza risultati per un indirizzo o un nome sì", () => {
    expect(nuovaCasaDallaRicerca({ scritto: "pratello 12", ...nessuno })).toBe(true);
  });
  test("con una persona trovata, o per un'email o un cellulare, no", () => {
    expect(nuovaCasaDallaRicerca({ scritto: "ferri", ...nessuno, persone: [marta] })).toBe(false);
    expect(nuovaCasaDallaRicerca({ scritto: "nessuno@esempio.it", ...nessuno })).toBe(false);
    expect(nuovaCasaDallaRicerca({ scritto: "347 123 4567", ...nessuno })).toBe(false);
  });
  test("con una società trovata, o per una partita IVA, no (sessione 2-bis b)", () => {
    const glicini = { id: "y", ragioneSociale: "Glicini Immobiliare S.r.l.", riga: "P. IVA 01234565008 · nessuna casa ancora" };
    expect(nuovaCasaDallaRicerca({ scritto: "immobiliare", ...nessuno, societa: [glicini] })).toBe(false);
    expect(nuovaCasaDallaRicerca({ scritto: "IT 01234565008", ...nessuno })).toBe(false);
  });
});

describe("«Aperti di recente»", () => {
  const nomi = async (chi: Operatore) =>
    (await apertiDiRecente(prova.db, chi, OGGI)).map((p) =>
      p.tipo === "persona" ? `${p.nome} ${p.cognome} · ${p.riga}` : p.tipo === "casa" ? p.indirizzo : p.ragioneSociale,
    );

  test("le persone aperte con il proprio account, dalla più recente, con la riga «chi è e dove»", async () => {
    await segnaAperta(prova.db, sara, MARTA);
    await segnaAperta(prova.db, sara, MARCO);
    await segnaAperta(prova.db, sara, MARTA);
    expect(await nomi(sara)).toEqual([
      "Marta Ferri · possiede Via dei Tigli 14, int. 3, Bologna",
      "Marco Rinaldi · in affitto fino al 31/12/2023 · Via dei Tigli 14, int. 3, Bologna",
    ]);
    // Non quelli di un'altra persona che lavora, nemmeno della stessa agenzia.
    expect(await nomi(teresa)).toEqual([]);
  });

  test("mai il testo scritto: cercare non lascia niente, e i recenti hanno posto solo per gli identificativi", async () => {
    const parole = async () => (await prova.pool.query("select 1 from parola_di_ricerca")).rowCount;
    const prima = await parole();
    await cerca(prova.db, sara, "rinaldi marco", OGGI);
    await cerca(prova.db, sara, "marco.rinaldi@esempio.it", OGGI);
    expect(await nomi(sara)).toEqual([]);
    // Le parole della ricerca sono quelle di nomi e indirizzi: cercare non ne aggiunge.
    expect(await parole()).toBe(prima);
    const colonna = await prova.pool.query<{ udt_name: string }>(
      "select udt_name from information_schema.columns where table_name = 'account_di_lavoro' and column_name = 'aperti_di_recente'",
    );
    expect(colonna.rows.map((c) => c.udt_name)).toEqual(["_uuid"]);
    // Nessun'altra tabella o colonna con «recent» o «scritt» nel nome dove il testo potrebbe finire.
    const altre = await prova.pool.query<{ nome: string }>(
      `select table_name || '.' || column_name as nome from information_schema.columns
       where table_schema = 'public' and (column_name ~ 'recent|scritt' or table_name ~ 'recent|scritt')`,
    );
    // Dalla sessione 7d c'è anche chi ha scritto il conto di ƎE: un nome, dal comando di chi mantiene Connetto.
    expect(altre.rows.map((r) => r.nome).sort()).toEqual(["account_di_lavoro.aperti_di_recente", "conto_bancario.scritto_da"]);
  });

  test("al massimo 8, e «Svuota» li cancella davvero", async () => {
    const altre = await prova.pool.query<{ id: string }>(
      `insert into persona (agenzia_id, nome, cognome) select agenzia_id, 'Recente', 'Numero ' || n from persona, generate_series(1, 10) n
       where id = '${MARTA}' returning id`,
    );
    for (const { id: p } of altre.rows) await segnaAperta(prova.db, sara, p);
    expect(await nomi(sara)).toHaveLength(8);
    const quanti = async (id: string) =>
      Number((await prova.pool.query<{ n: number }>("select cardinality(aperti_di_recente) as n from account_di_lavoro where id = $1", [id])).rows[0]?.n);
    expect(await quanti(ID_SARA)).toBe(8);
    await segnaAperta(prova.db, teresa, LUCA);
    await svuotaRecenti(prova.db, sara);
    expect(await nomi(sara)).toEqual([]);
    expect(await quanti(ID_SARA)).toBe(0);
    expect(await nomi(teresa)).toHaveLength(1);
    await prova.pool.query("update account_di_lavoro set aperti_di_recente = null; delete from persona where nome = 'Recente'");
  });

  test("una persona di un'altra agenzia non entra fra i recenti", async () => {
    await segnaAperta(prova.db, paola, MARTA);
    expect(await nomi(paola)).toEqual([]);
    expect((await prova.pool.query("select 1 from account_di_lavoro where cardinality(aperti_di_recente) > 0")).rowCount).toBe(0);
  });
});

describe("«Modifica»: nome, cognome e forma per ruolo e saluti", () => {
  test("cambia i dati, scrive le modifiche nel quaderno e la forma arriva nella scheda", async () => {
    expect(await modificaLaPersona(prova.db, sara, LUCA, { nome: " Luca ", cognome: "Benassi", forma: "maschile" })).toEqual({ esito: "modificata" });
    const scheda = await schedaDiAccesso(prova.db, sara, LUCA, { oggi: OGGI });
    expect(scheda?.forma).toBe("maschile");
    expect(scheda?.modifiche[0]).toEqual(expect.objectContaining({ tipo: "forma-cambiata", prima: null, dopo: "maschile", da: "Sara Bianchi" }));
    // Niente cambiato: nessuna riga nuova.
    await modificaLaPersona(prova.db, sara, LUCA, { nome: "Luca", cognome: "Benassi", forma: "maschile" });
    expect((await schedaDiAccesso(prova.db, sara, LUCA, { oggi: OGGI }))?.modifiche).toHaveLength(scheda?.modifiche.length ?? 0);
  });

  test("nome e cognome servono; la forma è una delle due o nessuna; un'altra agenzia non la trova", async () => {
    expect(await modificaLaPersona(prova.db, sara, LUCA, { nome: " ", cognome: "Benassi", forma: "" })).toEqual({ esito: "nome-mancante" });
    expect(await modificaLaPersona(prova.db, sara, LUCA, { nome: "Luca", cognome: "", forma: "" })).toEqual({ esito: "cognome-mancante" });
    expect(await modificaLaPersona(prova.db, sara, LUCA, { nome: "Luca", cognome: "Benassi", forma: "neutra" })).toEqual({ esito: "forma-non-valida" });
    expect(await modificaLaPersona(prova.db, paola, LUCA, { nome: "Luca", cognome: "Rossi", forma: "" })).toEqual({ esito: "non-trovata" });
    expect(await modificaLaPersona(prova.db, sara, ID_LOCAZIONE_FINITA, { nome: "Luca", cognome: "Rossi", forma: "" })).toEqual({ esito: "non-trovata" });
  });
});

// Basso aperto dalla 2-bis b, corretto nella 2-bis d: con una partita IVA scritta a pezzi («IT 01234 565008») si
// evidenzia la partita IVA intera, non l'inizio «01234» né «it» all'inizio di una parola.
describe("l'evidenziato con una partita IVA", () => {
  test("scritta a pezzi, si evidenzia solo la partita IVA intera", () => {
    expect(paroleScritte("IT 01234 565008")).toEqual(["01234565008"]);
    const riga = "Italo Investimenti S.r.l. · P. IVA 01234565008 · possiede Via Ugo Bassi 3, Bologna";
    const trovati = pezziTrovati(riga, paroleScritte("IT 01234 565008")).filter((p) => p.trovato).map((p) => p.testo);
    expect(trovati).toEqual(["01234565008"]);
    expect(pezziTrovati("P. IVA 01234565009", paroleScritte("IT 01234 565008")).some((p) => p.trovato)).toBe(false);
  });
});
