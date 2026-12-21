import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { oggiARoma, permesso, type ChiCliente } from "../src/guardiano/guardiano.server";
import { laCoda } from "../src/lavoro/coda.server";
import { cambiaRappresentante, nonLaRappresentaPiu, type ModuloDelRappresentante } from "../src/lavoro/rappresentante.server";
import { paginaDellaSocieta } from "../src/lavoro/societa.server";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { databaseVuoto } from "./aiuto";

// Il rappresentante di una società e il suo cambio (pezzo 2-bis, sessione 2-bis c; PRODUCT.md §10.2 e §10.7, DESIGN.md,
// «La casa di una società», proposta 2, decisioni dell'utente del 20/12/2026; scelte dell'agente C, D, E, F, G e K del
// ticket .scratch/casa-di-una-societa/01-revisione-societa.md): uno alla volta; «Cambia rappresentante» chiude il
// precedente il giorno prima, in un passo solo, dalla data del documento, mai dopo oggi, con il documento controllato
// obbligatorio; «Non la rappresenta più»; ogni cambio nelle modifiche, con chi e quando; mai fuori dall'agenzia.
// Dati inventati: la partita IVA 01234565008 ha il codice d'ufficio «500», che non esiste.

const OGGI = "2027-01-19";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_GLICINI = "00000000-0000-4000-8000-0000000006a1";
const ID_LONTANA = "00000000-0000-4000-8000-0000000006a2";
const ID_GIULIA = "00000000-0000-4000-8000-0000000006b1";
const ID_ANDREA = "00000000-0000-4000-8000-0000000006b2";
const ID_PIERO_LONTANO = "00000000-0000-4000-8000-0000000006b3";
const ID_ANDREA_NUOVO = "00000000-0000-4000-8000-0000000006b4";
const ID_CARLA_NUOVA = "00000000-0000-4000-8000-0000000006b5";
const ID_CILIEGI = "00000000-0000-4000-8000-0000000006a3";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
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

const conta = async (tabella: string, dove = "true") =>
  Number((await prova.pool.query<{ n: string }>(`select count(*) as n from ${tabella} where ${dove}`)).rows[0]?.n);

const rifiutata = async (istruzione: string) => {
  try {
    await prova.pool.query(istruzione);
  } catch (e) {
    return (e as { constraint?: string; message: string }).constraint ?? (e as Error).message;
  }
  return "accettata";
};

const rappresentanti = async () =>
  (
    await prova.pool.query<{ persona: string; dal: string; al: string | null; documento: string; nota: string | null; del: string }>(
      `select p.nome || ' ' || p.cognome as persona, r.dal::text, r.al::text, r.documento, r.documento_nota as nota, r.documento_del::text as del
       from rappresentante r join persona p on p.id = r.persona_id where r.societa_id = $1 order by r.dal`,
      [ID_GLICINI],
    )
  ).rows;

const visura = (chi: ModuloDelRappresentante["chi"], dal: string, del = dal): ModuloDelRappresentante => ({
  chi,
  dal,
  documento: "visura-camerale",
  nota: "",
  documentoDel: del,
});

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(
    `insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri');
     insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true);
     insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune) values
       ('${ID_GLICINI}', '${ID_AGENZIA}', 'Glicini Immobiliare S.r.l.', '01234565008', 'Via Riva di Reno', '40', 'Bologna'),
       ('${ID_CILIEGI}', '${ID_AGENZIA}', 'Ciliegi Servizi S.r.l.', '01234565016', 'Via dei Ciliegi', '2', 'Bologna'),
       ('${ID_LONTANA}', '${ID_ALTRA_AGENZIA}', 'Lontana S.p.A.', '07431105019', 'Via Lontana', '1', 'Modena');
     insert into persona (id, agenzia_id, nome, cognome) values
       ('${ID_GIULIA}', '${ID_AGENZIA}', 'Giulia', 'Neri'),
       ('${ID_ANDREA}', '${ID_AGENZIA}', 'Andrea', 'Conti'),
       ('${ID_PIERO_LONTANO}', '${ID_ALTRA_AGENZIA}', 'Piero', 'Lontano');`,
  );
  sara = await operatore(ID_SARA);
  paola = await operatore(ID_PAOLA);
});

afterAll(async () => {
  await prova.chiudi();
});

describe("il primo rappresentante e il cambio (proposta 2, scelte C e D)", () => {
  test("senza rappresentante la pagina lo dice", async () => {
    const pagina = await paginaDellaSocieta(prova.db, sara, ID_GLICINI, OGGI);
    expect(pagina?.rappresentante).toBeNull();
  });

  test("senza il documento controllato non si salva niente, e il foglio dice cosa manca", async () => {
    const prima = await conta("fatto", `societa_id = '${ID_GLICINI}'`);
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, { ...visura({ personaId: ID_GIULIA }, "01/03/2026"), documento: "", documentoDel: "" }, OGGI)).toEqual({
      esito: "errori",
      errori: { documento: "manca", documentoDel: "manca" },
    });
    // «Altro documento» chiede quale.
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, { ...visura({ personaId: ID_GIULIA }, "01/03/2026"), documento: "altro", nota: "  " }, OGGI)).toEqual({
      esito: "errori",
      errori: { nota: "manca" },
    });
    // Senza la persona e senza la data.
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura(null, "", "01/03/2026"), OGGI)).toEqual({
      esito: "errori",
      errori: { chi: "manca", dal: "manca" },
    });
    expect(await conta("rappresentante", `societa_id = '${ID_GLICINI}'`)).toBe(0);
    expect(await conta("fatto", `societa_id = '${ID_GLICINI}'`)).toBe(prima);
  });

  test("una data dopo oggi non si salva, né per la rappresentanza né per il documento", async () => {
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura({ personaId: ID_GIULIA }, "20/01/2027", "19/01/2027"), OGGI)).toEqual({
      esito: "errori",
      errori: { dal: "dopo-oggi" },
    });
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura({ personaId: ID_GIULIA }, "01/03/2026", "2027-02-01"), OGGI)).toEqual({
      esito: "errori",
      errori: { documentoDel: "dopo-oggi" },
    });
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura({ personaId: ID_GIULIA }, "31/02/2026"), OGGI)).toEqual({
      esito: "errori",
      errori: { dal: "non-valida", documentoDel: "non-valida" },
    });
    expect(await conta("rappresentante", `societa_id = '${ID_GLICINI}'`)).toBe(0);
  });

  test("il primo: Giulia Neri dal 1° marzo 2026, controllata su visura camerale, nelle modifiche con chi e quando", async () => {
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura({ personaId: ID_GIULIA }, "01/03/2026"), OGGI)).toEqual({ esito: "salvato" });
    const pagina = await paginaDellaSocieta(prova.db, sara, ID_GLICINI, OGGI);
    expect(pagina?.rappresentante).toEqual({
      personaId: ID_GIULIA,
      nome: "Giulia Neri",
      dal: "2026-03-01",
      documento: "visura camerale",
      documentoDel: "2026-03-01",
    });
    expect(pagina?.modifiche.map((m) => [m.tipo, m.da, m.rappresentante])).toEqual([
      ["rappresentante-dal", "Sara Bianchi", { nome: "Giulia Neri", dal: "2026-03-01", al: null }],
    ]);
  });

  test("lo stesso modulo inviato di nuovo non cambia niente; la stessa persona da un altro giorno «la rappresenta già»", async () => {
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura({ personaId: ID_GIULIA }, "01/03/2026"), OGGI)).toEqual({ esito: "salvato" });
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura({ personaId: ID_GIULIA }, "01/04/2026"), OGGI)).toEqual({
      esito: "errori",
      errori: { chi: "gia-lei" },
    });
    expect(await rappresentanti()).toHaveLength(1);
    expect(await conta("fatto", `societa_id = '${ID_GLICINI}' and rappresentante_id is not null`)).toBe(1);
  });

  test("il nuovo non comincia prima del precedente, né lo stesso giorno", async () => {
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura({ personaId: ID_ANDREA }, "01/03/2026"), OGGI)).toEqual({
      esito: "errori",
      errori: { dal: "non-dopo-il-precedente" },
      precedente: { nome: "Giulia Neri", dal: "2026-03-01" },
    });
    expect(await rappresentanti()).toHaveLength(1);
  });

  test("«Cambia rappresentante»: Andrea Conti dal 15/01/2027 su visura del 18/01; Giulia si chiude il 14/01, in un passo solo", async () => {
    svuotaMessaggiFinti();
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura({ personaId: ID_ANDREA }, "15/01/2027", "18/01/2027"), OGGI)).toEqual({
      esito: "salvato",
    });
    expect(await rappresentanti()).toEqual([
      { persona: "Giulia Neri", dal: "2026-03-01", al: "2027-01-14", documento: "visura-camerale", nota: null, del: "2026-03-01" },
      { persona: "Andrea Conti", dal: "2027-01-15", al: null, documento: "visura-camerale", nota: null, del: "2027-01-18" },
    ]);
    const pagina = await paginaDellaSocieta(prova.db, sara, ID_GLICINI, OGGI);
    expect(pagina?.rappresentante).toMatchObject({ nome: "Andrea Conti", dal: "2027-01-15", documento: "visura camerale" });
    // Prima il più recente: Andrea dal 15/01, Giulia chiusa al 14/01, poi Giulia dal 1° marzo.
    expect(pagina?.modifiche.map((m) => [m.tipo, m.rappresentante])).toEqual([
      ["rappresentante-dal", { nome: "Andrea Conti", dal: "2027-01-15", al: null }],
      ["rappresentante-fino-al", { nome: "Giulia Neri", dal: "2026-03-01", al: "2027-01-14" }],
      ["rappresentante-dal", { nome: "Giulia Neri", dal: "2026-03-01", al: "2027-01-14" }],
    ]);
  });

  test("il guardiano lo segue subito: Giulia non vede più i dati della società, Andrea sì; nessun messaggio parte", async () => {
    const chi = (personaId: string): ChiCliente => ({ tipo: "cliente", accountId: "", personaId, nome: "", cognome: "" });
    expect(await permesso(prova.db, chi(ID_GIULIA), { voce: "dati-della-societa", id: ID_GLICINI }, OGGI)).toBeNull();
    expect(await permesso(prova.db, chi(ID_GIULIA), { voce: "dati-della-societa", id: ID_GLICINI }, "2027-01-14")).not.toBeNull();
    expect(await permesso(prova.db, chi(ID_ANDREA), { voce: "dati-della-societa", id: ID_GLICINI }, OGGI)).not.toBeNull();
    expect(messaggiFinti()).toEqual([]);
  });
});

describe("«Non la rappresenta più» (scelta D)", () => {
  test("una data dopo oggi, o non dopo l'inizio, non si salva", async () => {
    expect(await nonLaRappresentaPiu(prova.db, sara, ID_GLICINI, { dal: "20/01/2027" }, OGGI)).toEqual({ esito: "errori", errori: { dal: "dopo-oggi" } });
    expect(await nonLaRappresentaPiu(prova.db, sara, ID_GLICINI, { dal: "15/01/2027" }, OGGI)).toEqual({
      esito: "errori",
      errori: { dal: "non-dopo-il-precedente" },
      precedente: { nome: "Andrea Conti", dal: "2027-01-15" },
    });
    expect(await nonLaRappresentaPiu(prova.db, sara, ID_GLICINI, { dal: "" }, OGGI)).toEqual({ esito: "errori", errori: { dal: "manca" } });
  });

  test("da oggi Andrea non la rappresenta più: si chiude ieri, la pagina dice «Nessun rappresentante», le modifiche lo dicono", async () => {
    expect(await nonLaRappresentaPiu(prova.db, sara, ID_GLICINI, { dal: "19/01/2027" }, OGGI)).toEqual({ esito: "salvato" });
    const pagina = await paginaDellaSocieta(prova.db, sara, ID_GLICINI, OGGI);
    expect(pagina?.rappresentante).toBeNull();
    expect(pagina?.modifiche[0]).toMatchObject({ tipo: "rappresentante-fino-al", da: "Sara Bianchi", rappresentante: { nome: "Andrea Conti", dal: "2027-01-15", al: "2027-01-18" } });
    const chi: ChiCliente = { tipo: "cliente", accountId: "", personaId: ID_ANDREA, nome: "Andrea", cognome: "Conti" };
    expect(await permesso(prova.db, chi, { voce: "dati-della-societa", id: ID_GLICINI }, OGGI)).toBeNull();
    // Di nuovo: non c'è nessuno da chiudere.
    expect(await nonLaRappresentaPiu(prova.db, sara, ID_GLICINI, { dal: "19/01/2027" }, OGGI)).toEqual({ esito: "nessuno" });
  });

  test("dopo un buco, il nuovo comincia dopo la fine del precedente", async () => {
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura({ personaId: ID_GIULIA }, "18/01/2027"), OGGI)).toEqual({
      esito: "errori",
      errori: { dal: "non-dopo-il-precedente" },
      precedente: { nome: "Andrea Conti", dal: "2027-01-15" },
    });
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura({ personaId: ID_ANDREA }, "19/01/2027"), OGGI)).toEqual({ esito: "salvato" });
    expect((await paginaDellaSocieta(prova.db, sara, ID_GLICINI, OGGI))?.rappresentante?.nome).toBe("Andrea Conti");
  });

  test("nella coda, «registrato oggi» dice il rappresentante aggiunto e quello tolto, con la società; Paola non li vede", async () => {
    // I fatti hanno l'ora vera: «oggi» della coda è quello di Roma, non il giorno delle prove.
    const { registrati } = await laCoda(prova.db, sara, oggiARoma());
    const dellaGlicini = registrati.filter((r) => r.a === `/lavoro/societa/${ID_GLICINI}`);
    expect(dellaGlicini.map((r) => r.cosa)).toEqual(
      expect.arrayContaining(["Rappresentante aggiunto", "Rappresentante tolto"]),
    );
    expect(dellaGlicini.every((r) => r.dove === "Glicini Immobiliare S.r.l.")).toBe(true);
    expect((await laCoda(prova.db, paola, oggiARoma())).registrati.some((r) => r.dove.includes("Glicini"))).toBe(false);
  });
});

describe("il rappresentante è una persona dell'agenzia (scelte E e K)", () => {
  test("una persona nuova con nome e cognome di una che c'è già: «È la stessa persona?»; con «No» nasce, al salvataggio", async () => {
    const nuova = (id: string, nome: string, cognome: string, altra = false) => ({ nuova: { id, nome, cognome, altra } });
    const persone = await conta("persona");
    // Per la Ciliegi Servizi, che non ha ancora un rappresentante.
    const chiesta = await cambiaRappresentante(prova.db, sara, ID_CILIEGI, visura(nuova(ID_ANDREA_NUOVO, "andrea", " CONTI "), "19/01/2027"), OGGI);
    expect(chiesta).toMatchObject({ esito: "stessa-persona", uguali: [{ id: ID_ANDREA, nome: "Andrea", cognome: "Conti", riga: "rappresenta Glicini Immobiliare S.r.l." }] });
    expect(await conta("persona")).toBe(persone);
    // Una persona nuova senza nome o cognome.
    expect(await cambiaRappresentante(prova.db, sara, ID_CILIEGI, visura(nuova(ID_CARLA_NUOVA, "", "Rossi"), "19/01/2027"), OGGI)).toEqual({
      esito: "errori",
      errori: { nome: "manca" },
    });
    // Un errore della data non crea la persona.
    expect(await cambiaRappresentante(prova.db, sara, ID_CILIEGI, visura(nuova(ID_CARLA_NUOVA, "Carla", "Rossi"), "21/01/2027"), OGGI)).toMatchObject({
      esito: "errori",
    });
    expect(await conta("persona", `id = '${ID_CARLA_NUOVA}'`)).toBe(0);
    expect(await conta("rappresentante", `societa_id = '${ID_CILIEGI}'`)).toBe(0);
  });

  test("una persona o una società di un'altra agenzia non si trova; Paola non tocca la Glicini", async () => {
    const prima = await rappresentanti();
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura({ personaId: ID_PIERO_LONTANO }, "19/01/2027"), OGGI)).toEqual({ esito: "non-trovata" });
    expect(await cambiaRappresentante(prova.db, sara, ID_LONTANA, visura({ personaId: ID_GIULIA }, "19/01/2027"), OGGI)).toEqual({ esito: "non-trovata" });
    expect(await cambiaRappresentante(prova.db, paola, ID_GLICINI, visura({ personaId: ID_PIERO_LONTANO }, "19/01/2027"), OGGI)).toEqual({ esito: "non-trovata" });
    expect(await nonLaRappresentaPiu(prova.db, paola, ID_GLICINI, { dal: "19/01/2027" }, OGGI)).toEqual({ esito: "non-trovata" });
    expect(await cambiaRappresentante(prova.db, sara, "1 or 1=1", visura({ personaId: ID_GIULIA }, "19/01/2027"), OGGI)).toEqual({ esito: "non-trovata" });
    expect(await cambiaRappresentante(prova.db, sara, ID_GLICINI, visura({ personaId: "1 or 1=1" }, "19/01/2027"), OGGI)).toEqual({ esito: "non-trovata" });
    expect(await paginaDellaSocieta(prova.db, paola, ID_GLICINI, OGGI)).toBeNull();
    expect(await rappresentanti()).toEqual(prima);
  });
});

describe("il database tiene le regole anche senza il modulo", () => {
  test("un rappresentante alla volta: due in corso, o due periodi che si toccano, sono rifiutati", async () => {
    const con = (dal: string, al: string) =>
      rifiutata(
        `insert into rappresentante (societa_id, persona_id, agenzia_id, dal, al, documento, documento_del)
         values ('${ID_GLICINI}', '${ID_GIULIA}', '${ID_AGENZIA}', '${dal}', ${al}, 'visura-camerale', '${dal}')`,
      );
    expect(await con("2027-01-19", "null")).toBe("rappresentante_uno_in_corso");
    expect(await con("2026-06-01", "'2026-07-01'")).toBe("rappresentanti_uno_alla_volta");
    // L'ultimo giorno di Giulia è il 14/01/2027: dal 14 si tocca, prima del 1° marzo 2026 no.
    expect(await con("2027-01-14", "'2027-01-14'")).toBe("rappresentanti_uno_alla_volta");
    expect(await con("2025-01-01", "'2026-02-28'")).toBe("accettata");
  });

  test("la rappresentanza di una persona o di una società di un'altra agenzia è rifiutata", async () => {
    expect(
      await rifiutata(
        `insert into rappresentante (societa_id, persona_id, agenzia_id, dal, al, documento, documento_del)
         values ('${ID_GLICINI}', '${ID_PIERO_LONTANO}', '${ID_AGENZIA}', '2020-01-01', '2020-12-31', 'visura-camerale', '2020-01-01')`,
      ),
    ).toBe("rappresentante_persona_della_stessa_agenzia");
  });

  test("il documento: «altro» con la riga, la visura senza", async () => {
    const con = (documento: string, nota: string) =>
      rifiutata(
        `insert into rappresentante (societa_id, persona_id, agenzia_id, dal, al, documento, documento_nota, documento_del)
         values ('${ID_GLICINI}', '${ID_GIULIA}', '${ID_AGENZIA}', '2020-01-01', '2020-12-31', '${documento}', ${nota}, '2020-01-01')`,
      );
    expect(await con("altro", "null")).toBe("rappresentante_documento");
    expect(await con("altro", "'  '")).toBe("rappresentante_documento");
    expect(await con("visura-camerale", "'nota'")).toBe("rappresentante_documento");
  });

  test("una rappresentanza chiusa non si cambia e nessuna si cancella; quella in corso si chiude soltanto", async () => {
    expect(await rifiutata(`update rappresentante set al = '2027-01-10' where societa_id = '${ID_GLICINI}' and al = '2027-01-14'`)).toBe(
      "rappresentanza_conservata",
    );
    expect(await rifiutata(`delete from rappresentante where societa_id = '${ID_GLICINI}'`)).toBe("rappresentanza_conservata");
    expect(await rifiutata(`update rappresentante set persona_id = '${ID_GIULIA}' where societa_id = '${ID_GLICINI}' and al is null`)).toBe(
      "rappresentanza_conservata",
    );
  });
});

describe("due cambi insieme (scelta D)", () => {
  test("per la Ciliegi, Giulia e Andrea dallo stesso giorno nello stesso momento: uno solo si salva, l'altro trova il primo", async () => {
    const esiti = await Promise.all([
      cambiaRappresentante(prova.db, sara, ID_CILIEGI, visura({ personaId: ID_GIULIA }, "10/01/2027"), OGGI),
      cambiaRappresentante(prova.db, sara, ID_CILIEGI, visura({ personaId: ID_ANDREA }, "10/01/2027"), OGGI),
    ]);
    expect(esiti.map((e) => e.esito).sort()).toEqual(["errori", "salvato"]);
    expect(await conta("rappresentante", `societa_id = '${ID_CILIEGI}'`)).toBe(1);
    const chiusure = await Promise.all([
      nonLaRappresentaPiu(prova.db, sara, ID_CILIEGI, { dal: "19/01/2027" }, OGGI),
      nonLaRappresentaPiu(prova.db, sara, ID_CILIEGI, { dal: "18/01/2027" }, OGGI),
    ]);
    expect(chiusure.map((e) => e.esito).sort()).toEqual(["nessuno", "salvato"]);
    expect(await conta("fatto", `societa_id = '${ID_CILIEGI}' and tipo = 'rappresentante-fino-al'`)).toBe(1);
  });
});
