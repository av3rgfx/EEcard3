import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { contoInventato, ibanInventato } from "../prova/iban-inventati";
import { caricaLeSocieta, ID_GLICINI, ID_GLICINI_8, ID_STUDIO_VERDI, idDella } from "../prova/societa-di-prova";
import { caricaViaDeiTigli, ID_AGENZIA, ID_LOCAZIONE_IN_CORSO, ID_TIGLI, idDi } from "../prova/via-dei-tigli";
import type { CasaInPagina, LeCaseInPagina } from "../src/clienti/casa";
import { applicaMigrazioni } from "../src/db.server";
import { paginaDellaConsegna } from "../src/lavoro/consegna.server";
import { databaseVuoto } from "./aiuto";
import { iDispositivi, type RispostaDellaPagina } from "./pagine-dei-clienti";

// Chi legge l'IBAN nelle pagine dei clienti (pezzo 7, sessione 7d; PRODUCT.md §10.7 e §12, 26/12/2026: solo i soggetti autorizzati).
// Luca e Anna quello su cui pagano, Marta il suo; Paolo, che possiede la casa con lei, solo il nome. Per una società, solo chi la
// rappresenta oggi. Si cerca in tutto ciò che la pagina manda al browser. Solo IBAN inventati, di una banca che non esiste.
const [MARTA, PAOLO, LUCA, ANNA, MARCO, GIORGIO] = ["marta.ferri", "paolo.gentile", "luca.benassi", "anna.galli", "marco.rinaldi", "giorgio.valli"].map((n) => `${n}@esempio.it`) as [string, string, string, string, string, string];
const [ANDREA, GIULIA, ELENA, DAVIDE, TERESA] = ["andrea.conti", "giulia.neri", "elena.fabbri", "davide.russo", "teresa.bassi"].map((n) => `${n}@esempio.it`) as [string, string, string, string, string];
const TUTTI = [MARTA, PAOLO, LUCA, ANNA, MARCO, GIORGIO, ANDREA, GIULIA, ELENA, DAVIDE, TERESA];
const DI_MARTA = ibanInventato("MARTA 1");
const DI_MARTA_NUOVO = ibanInventato("MARTA 2");
const DI_PAOLO = ibanInventato("PAOLO 1");
const DELLA_GLICINI = ibanInventato("GLICINI 1");
const DI_EE = ibanInventato("EE 1");
const OGGI = "2026-12-03";

type Risposta = RispostaDellaPagina<LeCaseInPagina & { casa: CasaInPagina | null }>;
let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let dispositivo: (email: string) => Promise<(indirizzo: string) => Promise<Risposta>>;
const il = (giorno: string) => vi.setSystemTime(new Date(`${giorno}T09:00:00Z`));
const chi = new Map<string, (indirizzo: string) => Promise<Risposta>>();
const apre = async (email: string, casa = ID_TIGLI) => {
  const lui = chi.get(email);
  if (!lui) throw new Error(`manca ${email}`);
  const [elenco, daVicino] = [await lui("/casa"), await lui(`/casa/${casa}`)];
  return { casa: (daVicino.dati as { casa?: CasaInPagina }).casa ?? null, testo: `${elenco.testo} ${daVicino.testo}`.replaceAll(/\s/g, "") };
};
const chiTrova = async (iban: string, casa = ID_TIGLI) => {
  const trovato: string[] = [];
  for (const email of TUTTI) if ((await apre(email, casa)).testo.includes(iban)) trovato.push(email);
  return trovato;
};
const voci = (casa: CasaInPagina | null) => casa?.dove?.conto?.voci.map((v) => [v.nome, v.mostra, v.copia]);
const suo = (casa: CasaInPagina | null) => casa?.chiFaCosa.find((f) => f.nome === "Il conto per i bonifici")?.righe;
const senzaRegole = (istruzione: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${istruzione}; commit`);
const siPaga = (dove: string, casa = ID_TIGLI) =>
  senzaRegole(`update incarico set dove_paga = '${dove}', ${dove === "bonifico-proprietario" ? "termine_giorni = null, compenso_trattenuto = null, compenso_come = null, compenso_valore = null, compenso_iva = null, numero_visibile = false" : "termine_giorni = 10, compenso_trattenuto = false, compenso_come = null, compenso_valore = null, compenso_iva = null, numero_visibile = null"} where casa_id = '${casa}'`);
const scrivi = (di: Parameters<typeof contoInventato>[2], iban: string, intestatario: string, giorno = OGGI) => contoInventato(prova.pool, ID_AGENZIA, di, { iban, intestatario, giorno, da: idDi("operatore") });
const diMarta = (iban = DI_MARTA, giorno = OGGI) => scrivi({ persona: idDi("proprietario") }, iban, "Marta Ferri e Rosa Ferri", giorno);

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  il(OGGI);
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await caricaLeSocieta(prova.db);
  await prova.pool.query("update account set benvenuto_visto_il = now()");
  process.env.DATABASE_URL = prova.url;
  dispositivo = await iDispositivi(prova);
  for (const email of TUTTI) chi.set(email, await dispositivo(email));
}, 60_000);
beforeEach(async () => {
  il(OGGI);
  await prova.pool.query("truncate conto_bancario, dove_si_paga cascade");
  await senzaRegole(`delete from incarico where versione > 1; update proprieta set al = null where casa_id = '${ID_TIGLI}'; delete from proprieta where casa_id = '${ID_TIGLI}' and persona_id = '${idDella("senza rapporti")}'`);
  await siPaga("bonifico-proprietario");
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("chi legge l'IBAN", () => {
  test("di Marta: Luca e Anna, che pagano lì, e Marta perché è il suo; Paolo solo il nome, gli altri niente", async () => {
    await diMarta();
    expect(await chiTrova(DI_MARTA)).toEqual([MARTA, LUCA, ANNA]);
    const paolo = await apre(PAOLO);
    expect(paolo.casa?.chiFaCosa).toContainEqual({ nome: "Il bonifico va a", righe: ["Marta Ferri"] });
    // Nemmeno l'intestatario com'è in banca, che può avere un secondo nome.
    expect(paolo.testo).not.toContain("RosaFerri");
    expect(paolo.testo).not.toContain("99999");
    expect(suo((await apre(MARTA)).casa)).toEqual(["Marta Ferri e Rosa Ferri", DI_MARTA.replace(/(.{4})(?=.)/g, "$1 "), "Scritto il 3 dicembre 2026. Per cambiarlo vieni in agenzia con un documento."]);
  });

  test("dove si paga in agenzia, o a ƎE, chi abita non legge quello di Marta; lei sì, qualunque sia la strada dei soldi", async () => {
    await diMarta();
    await scrivi("ƎE", DI_EE, "ƎE Gestioni");
    // Davide sta in un'altra casa, dove si paga a ƎE.
    for (const [dove, diEE] of [["agenzia", [DAVIDE]], ["bonifico-ee", [LUCA, ANNA, DAVIDE]]] as const) {
      await siPaga(dove);
      expect([dove, await chiTrova(DI_MARTA), await chiTrova(DI_EE)]).toEqual([dove, [MARTA], diEE]);
    }
  });

  test("di una società lo legge solo chi la rappresenta oggi: Giulia, che la rappresentava prima, no", async () => {
    il("2026-12-15");
    await scrivi({ societa: ID_GLICINI, davanti: idDella("rappresentante di oggi") }, DELLA_GLICINI, "Glicini Immobiliare S.r.l.", "2026-12-15");
    await scrivi("ƎE", DI_EE, "ƎE Gestioni");
    // Davide paga a ƎE: legge quello, e non quello della società.
    expect(await chiTrova(DELLA_GLICINI, ID_GLICINI_8)).toEqual([ANDREA]);
    expect(await chiTrova(DI_EE, ID_GLICINI_8)).toEqual([DAVIDE]);
    // Il giorno in cui la rappresentava Giulia lo leggeva lei.
    il("2026-12-09");
    expect(await chiTrova(DELLA_GLICINI, ID_GLICINI_8)).toEqual([GIULIA]);
  });

  // Le righe in più valgono solo per queste due prove.
  const inAffitto = async (chi: { persona?: string; societa?: string }, dal: string, prova_: () => Promise<void>) => {
    const suoi = `locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and ${chi.persona ? `persona_id = '${chi.persona}'` : `societa_id = '${chi.societa ?? ""}'`}`;
    await senzaRegole(`insert into inquilino (locazione_id, persona_id, societa_id, agenzia_id, dal) values ('${ID_LOCAZIONE_IN_CORSO}', ${chi.persona ? `'${chi.persona}'` : "null"}, ${chi.societa ? `'${chi.societa}'` : "null"}, '${ID_AGENZIA}', '${dal}')`);
    try {
      await prova_();
    } finally {
      await senzaRegole(`delete from inquilino where ${suoi}`);
    }
  };
  test("chi deve ancora entrare lo legge dal giorno in cui entra", async () => {
    await diMarta();
    await inAffitto({ persona: idDella("senza rapporti") }, "2026-12-08", async () => {
      expect(await chiTrova(DI_MARTA)).toEqual([MARTA, LUCA, ANNA]);
      il("2026-12-08");
      expect(await chiTrova(DI_MARTA)).toEqual([MARTA, LUCA, ANNA, TERESA]);
    });
  });
  test("chi è uscito non lo legge più, anche se l'affitto continua", async () => {
    await diMarta();
    const esce = (il: string) => senzaRegole(`update inquilino set al = ${il} where locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and persona_id = '${idDi("inquilino")}'`);
    await esce(`'${OGGI}'`);
    try {
      expect(await chiTrova(DI_MARTA)).toEqual([MARTA, LUCA, ANNA]);
      il("2026-12-04");
      expect(await chiTrova(DI_MARTA)).toEqual([MARTA, ANNA]);
    } finally {
      await esce("null");
    }
  });
  test("se in affitto c'è una società lo legge solo chi la rappresenta quel giorno: né chi la rappresentava prima, né chi comincia domani", async () => {
    await diMarta();
    const passaA = (dal: string) =>
      senzaRegole(`update rappresentante set al = '${dal}'::date - 1 where societa_id = '${ID_STUDIO_VERDI}' and persona_id = '${idDella("rappresentante della società ex inquilina")}';
        insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ('${ID_STUDIO_VERDI}', '${idDella("senza rapporti")}', '${ID_AGENZIA}', '${dal}', 'visura-camerale', '${dal}')`);
    try {
      await inAffitto({ societa: ID_STUDIO_VERDI }, "2026-12-01", async () => {
        await passaA("2026-12-04");
        expect(await chiTrova(DI_MARTA)).toEqual([MARTA, LUCA, ANNA, ELENA]);
        il("2026-12-04");
        expect(await chiTrova(DI_MARTA)).toEqual([MARTA, LUCA, ANNA, TERESA]);
      });
    } finally {
      await senzaRegole(`delete from rappresentante where societa_id = '${ID_STUDIO_VERDI}' and persona_id = '${idDella("senza rapporti")}'; update rappresentante set al = null where societa_id = '${ID_STUDIO_VERDI}' and persona_id = '${idDella("rappresentante della società ex inquilina")}'`);
    }
  });

  test("cambia la persona indicata: quello di prima non si mostra più, e si legge «chiama ƎE» finché manca quello nuovo", async () => {
    const conto = await diMarta();
    await senzaRegole(`insert into dove_si_paga (inquilino_id, incarico_id, agenzia_id, conto_id, come, giorno, da_lavoro_id)
      select x.id, (select i.id from incarico i where i.casa_id = '${ID_TIGLI}'), x.agenzia_id, '${conto}', 'in-agenzia', '${OGGI}', '${idDi("operatore")}' from inquilino x where x.locazione_id = '${ID_LOCAZIONE_IN_CORSO}'`);
    await senzaRegole(`insert into incarico (casa_id, agenzia_id, versione, parziali, dove_paga, indicata_persona_id, numero_visibile, salvato_il, salvato_da_lavoro_id)
      select casa_id, agenzia_id, 2, false, 'bonifico-proprietario', '${idDi("coproprietario")}', false, now(), salvato_da_lavoro_id from incarico where casa_id = '${ID_TIGLI}'`);
    expect(await chiTrova(DI_MARTA)).toEqual([]);
    const { casa } = await apre(LUCA);
    expect(casa?.dove).toMatchObject({ conto: null, testo: "Con bonifico sul conto di Paolo Gentile. Il foglio «Dove si paga» che hai è di prima: per i dati di adesso chiama ƎE." });

    await scrivi({ persona: idDi("coproprietario") }, DI_PAOLO, "Paolo Gentile");
    expect(await chiTrova(DI_PAOLO)).toEqual([PAOLO, LUCA, ANNA]);
    expect(await chiTrova(DI_MARTA)).toEqual([]);
  });

  test("Marta vende: chi ha comprato non legge il suo IBAN, e nemmeno chi paga", async () => {
    await diMarta();
    await senzaRegole(`update proprieta set al = '2026-12-02' where casa_id = '${ID_TIGLI}' and persona_id = '${idDi("proprietario")}';
      insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${ID_TIGLI}', '${idDella("senza rapporti")}', '${ID_AGENZIA}', '2026-12-03')`);
    expect((await apre(TERESA)).casa?.ruolo).toBe("proprietario");
    expect(await chiTrova(DI_MARTA)).toEqual([]);
  });

  test("un cambio si vede subito, e quello di prima non resta da nessuna parte", async () => {
    await diMarta();
    il("2026-12-04");
    await diMarta(DI_MARTA_NUOVO, "2026-12-04");
    expect([await chiTrova(DI_MARTA), await chiTrova(DI_MARTA_NUOVO)]).toEqual([[], [MARTA, LUCA, ANNA]]);
  });
});

describe("«Dove pagare»", () => {
  test("intestatario, IBAN e causale da copiare: l'IBAN si copia senza spazi, e la causale dice il mese e la casa", async () => {
    await diMarta();
    const { casa } = await apre(LUCA);
    expect(casa?.dove).toMatchObject({ titolo: "Dove pagare: con bonifico a Marta Ferri", testo: null, inAgenzia: false, ricevuta: "Se hai già fatto il bonifico non devi fare altro: Marta Ferri lo conferma quando vede i soldi sul conto, e lo leggi qui." });
    // Qui sono aperti anche i mesi di prima: ogni causale dice il suo (sessione 7m).
    expect(voci(casa)?.slice(0, 2)).toEqual([
      ["Intestato a", "Marta Ferri e Rosa Ferri", "Marta Ferri e Rosa Ferri"],
      ["IBAN", DI_MARTA.replace(/(.{4})(?=.)/g, "$1 "), DI_MARTA],
    ]);
    expect(voci(casa)?.slice(-1)).toEqual([
      ["Causale per dicembre", "Affitto dicembre 2026, Via dei Tigli 14 int. 3", "Affitto dicembre 2026, Via dei Tigli 14 int. 3"],
    ]);
    // La prima volta che si scrive non è un cambio.
    expect(casa?.dove?.conto?.cambiato).toBeNull();
  });

  test("«conto cambiato il …» a chi c'era già; di un cambio prima dell'affitto non si parla", async () => {
    await diMarta(DI_MARTA, "2026-01-10");
    await diMarta(DI_MARTA_NUOVO, "2026-12-01");
    expect((await apre(LUCA)).casa?.dove?.conto?.cambiato).toBe("Conto cambiato il 1° dicembre 2026: se in banca hai salvato quello di prima, cambialo.");
    await prova.pool.query("truncate conto_bancario cascade");
    await diMarta(DI_MARTA, "2020-01-10");
    await diMarta(DI_MARTA_NUOVO, "2020-02-10");
    expect((await apre(LUCA)).casa?.dove?.conto?.cambiato).toBeNull();
  });

  // Il foglio si dà anche prima dell'inizio dell'affitto: chi ha in mano il conto di prima deve saperlo, anche se è cambiato prima.
  describe("l'affitto comincia dopo il cambio", () => {
    const daIlFoglio = (conto: string | null, giorno: string) =>
      senzaRegole(`insert into dove_si_paga (inquilino_id, incarico_id, agenzia_id, conto_id, come, giorno, da_lavoro_id)
        select q.id, i.id, '${ID_AGENZIA}', ${conto === null ? "null" : `'${conto}'`}, 'in-agenzia', '${giorno}', '${idDi("operatore")}' from inquilino q, incarico i
        where q.locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and q.persona_id = '${idDi("inquilino")}' and i.casa_id = '${ID_TIGLI}'`);
    const cambiato = async () => (await apre(LUCA)).casa?.dove?.conto?.cambiato;
    test("chi ha avuto il foglio con il conto di prima legge che è cambiato", async () => {
      const primo = await diMarta(DI_MARTA, "2020-01-10");
      await daIlFoglio(primo, "2020-01-12");
      expect(await cambiato()).toBeNull();
      await diMarta(DI_MARTA_NUOVO, "2020-01-20");
      expect(await cambiato()).toBe("Conto cambiato il 20 gennaio 2020: se in banca hai salvato quello di prima, cambialo.");
    });
    test("anche se sul foglio l'IBAN era scritto a mano, prima che fosse in Connetto", async () => {
      await daIlFoglio(null, "2020-01-08");
      await diMarta(DI_MARTA, "2020-01-10");
      await diMarta(DI_MARTA_NUOVO, "2020-01-20");
      expect(await cambiato()).toContain("Conto cambiato il 20 gennaio 2020");
    });
    test("chi ha avuto solo il foglio con il conto nuovo no", async () => {
      await diMarta(DI_MARTA, "2020-01-10");
      await daIlFoglio(await diMarta(DI_MARTA_NUOVO, "2020-01-20"), "2020-01-21");
      expect(await cambiato()).toBeNull();
    });
    // Rilettura delle correzioni: senza il filtro sull'affitto, un foglio qualunque faceva comparire l'avviso a tutti, e nessuna prova se ne accorgeva.
    test("il foglio dato in un'altra casa non conta", async () => {
      await diMarta(DI_MARTA, "2020-01-10");
      await diMarta(DI_MARTA_NUOVO, "2020-01-20");
      await senzaRegole(`insert into dove_si_paga (inquilino_id, incarico_id, agenzia_id, come, giorno, da_lavoro_id)
        select q.id, i.id, q.agenzia_id, 'in-agenzia', '2020-01-12', '${idDi("operatore")}' from incarico i join locazione l on l.casa_id = i.casa_id join inquilino q on q.locazione_id = l.id where i.casa_id = '${ID_GLICINI_8}' limit 1`);
      expect((await prova.pool.query("select from dove_si_paga")).rowCount).toBe(1);
      expect(await cambiato()).toBeNull();
    });
  });

  test("finché l'IBAN manca resta la frase di prima", async () => {
    expect((await apre(LUCA)).casa?.dove).toMatchObject({ titolo: "Dove pagare", conto: null, testo: "Con bonifico sul conto di Marta Ferri: i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia." });
    await siPaga("bonifico-ee");
    expect((await apre(LUCA)).casa?.dove).toMatchObject({
      conto: null,
      testo: "Con bonifico sul conto di ƎE: i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia.",
      ricevuta: "Se hai già fatto il bonifico non devi fare altro: ƎE lo segna quando arriva, di solito entro due giorni lavorativi.",
    });
    // Con l'IBAN di ƎE la frase accanto resta.
    await scrivi("ƎE", DI_EE, "ƎE Gestioni");
    expect((await apre(LUCA)).casa?.dove).toMatchObject({
      titolo: "Dove pagare: con bonifico a ƎE",
      testo: null,
      ricevuta: "Se hai già fatto il bonifico non devi fare altro: ƎE lo segna quando arriva, di solito entro due giorni lavorativi.",
    });
  });

  test("a chi riceve si dice di dare l'IBAN solo quando manca", async () => {
    await siPaga("agenzia");
    expect((await apre(MARTA)).casa).toMatchObject({ preferenza: "agenzia", ibanManca: true });
    await diMarta();
    expect((await apre(MARTA)).casa).toMatchObject({ preferenza: "agenzia", ibanManca: false });
    // Di Paolo non si dice niente, nemmeno così.
    expect((await apre(PAOLO)).casa).toMatchObject({ preferenza: null, ibanManca: false });
  });
});

// Sara legge dove mandare il bonifico proprio dove lo registra (punto 5 della sessione 7d): il conto di chi riceve, mai quello di ƎE.
test("«Registra la consegna» ha il conto di chi riceve, l'ultimo; finché manca niente, nemmeno quello di ƎE", async () => {
  const sara = { accountId: idDi("operatore"), accountDiLavoroId: idDi("operatore"), agenziaId: ID_AGENZIA, nome: "Sara", cognome: "Bianchi" };
  const conto = async (casaId: string, chi = sara) => {
    const pagina = await paginaDellaConsegna(prova.db, chi, { casaId, modulo: "00000000-0000-4000-8000-0000000000aa" }, "2026-12-15");
    return pagina && pagina.registrata === null ? pagina.daConsegnare.conto : "niente";
  };
  await siPaga("agenzia");
  await scrivi("ƎE", DI_EE, "ƎE Gestioni");
  expect([await conto(ID_TIGLI), await conto(ID_GLICINI_8)]).toEqual([null, null]);
  // Se l'incarico non dice a chi vanno i soldi non c'è niente da mandare, e nemmeno la pagina.
  await senzaRegole(`update incarico set indicata_persona_id = null where casa_id = '${ID_TIGLI}'`);
  expect(await conto(ID_TIGLI)).toBe("niente");
  await senzaRegole(`update incarico set indicata_persona_id = '${idDi("proprietario")}' where casa_id = '${ID_TIGLI}'`);
  await diMarta();
  const nuovo = await diMarta(DI_MARTA_NUOVO);
  await scrivi({ persona: idDi("coproprietario") }, DI_PAOLO, "Paolo Gentile");
  await scrivi({ societa: ID_GLICINI, davanti: idDella("rappresentante di oggi") }, DELLA_GLICINI, "Glicini Immobiliare S.r.l.", "2026-12-15");
  expect(await conto(ID_TIGLI)).toEqual({ id: nuovo, intestatario: "Marta Ferri e Rosa Ferri", iban: DI_MARTA_NUOVO, giorno: OGGI });
  expect(await conto(ID_GLICINI_8)).toMatchObject({ iban: DELLA_GLICINI });
  expect(await conto(ID_TIGLI, { ...sara, agenziaId: "00000000-0000-4000-8000-0000000000bb" })).toBe("niente");
});
