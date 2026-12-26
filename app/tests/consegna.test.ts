import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { FILE_FINTI } from "../prova/file-finti";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import { schedaDiAccesso, type Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni, type Database } from "../src/db.server";
import { laCoda } from "../src/lavoro/coda.server";
import { ilRiepilogo, type CampiDellaConsegna } from "../src/lavoro/consegna";
import { paginaDellaConsegna, registraLaConsegna, type EsitoConsegna } from "../src/lavoro/consegna.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa as creaCasaIn, GLICINI, incaricoN, incassaIn, locazioneN, type Casa } from "./incassi";

// Una consegna sola (pezzo 6, sessione 6b; docs/storie-di-prova.md, «Pezzo 6», storie 1 e 2; ticket
// .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md, «Prove da scrivere prima del codice»): lo stesso incasso non
// si consegna due volte, i conti tornano al centesimo e restano salvati, i contanti stanno sotto la soglia, una delega vale
// per un ritiro solo. Solo dati inventati: Via del Pratello 1, int. 2, di Marta Ferri, con Chiara Monti che paga 880 € più
// 60 € di oneri; compenso di ƎE il 5% di canone e spese, IVA compresa.

const ADESSO = new Date("2027-02-05T10:12:00Z"); // le 11:12 di venerdì 5 febbraio 2027, a Roma
const OGGI = "2027-02-05";
const DOMANI = new Date("2027-02-06T09:00:00Z");
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ELENA = "00000000-0000-4000-8000-000000000317";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const FEBBRAIO = "2027-02-01";
const MARZO = "2027-03-01";
const PRATELLO = { canone: 88000, oneri: 6000 };

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let elena: Operatore;
let paola: Operatore;

const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const vincolo = (e: unknown) => {
  const errore = e as { constraint?: string; message: string; cause?: { constraint?: string } };
  return errore.constraint ?? errore.cause?.constraint ?? errore.message;
};
const rifiutata = (istruzione: string, valori: unknown[] = []) => prova.pool.query(istruzione, valori).then(() => "accettata", vincolo);
const attesa = (ms: number) => new Promise<"ferma">((poi) => setTimeout(() => { poi("ferma"); }, ms));
const creaCasa = (n: number, c: Casa = {}) => creaCasaIn(prova.pool, n, { ...PRATELLO, ...c });
const notte = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const incassa = (n = 1, i: Parameters<typeof incassaIn>[2] = {}) => incassaIn(prova.pool, n, { parti: [[FEBBRAIO, 94000]], ...i });

async function operatore(idDiLavoro: string): Promise<Operatore> {
  const [chi] = await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDiLavoro],
  );
  if (!chi) throw new Error(`nessun operatore ${idDiLavoro}`);
  return chi;
}

const pagina = (n = 1, { da = sara, modulo = randomUUID(), oggi = OGGI } = {}) => paginaDellaConsegna(prova.db, da, { casaId: casaN(n), modulo }, oggi);
const daConsegnare = async (n = 1, oggi = OGGI) => {
  const letta = await pagina(n, { oggi });
  return letta && !letta.registrata ? letta.daConsegnare : null;
};
// Il modulo come lo manda la pagina: tutto spuntato, e la cifra che la pagina mostra.
const compila = async (n: number, altro: Partial<CampiDellaConsegna> = {}): Promise<CampiDellaConsegna> => {
  const ora = await daConsegnare(n);
  const campi = { incassi: ora?.incassi.map((i) => i.id) ?? [], visto: "", fattura: "12/2027", correzioni: {}, altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo: "contanti" as const, contabile: "", conto: "", preferenza: ora?.preferenza ?? "agenzia", ...altro };
  return { ...campi, visto: altro.visto ?? (ora ? ilRiepilogo(ora, campi).visto : "") };
};
type Modulo = Partial<CampiDellaConsegna> & { casa?: number; modulo?: string; da?: Operatore; adesso?: Date; db?: Database };
const consegna = async ({ casa = 1, modulo = randomUUID(), da = sara, adesso = ADESSO, db = prova.db, ...altro }: Modulo = {}) =>
  registraLaConsegna(db, da, { casaId: casaN(casa), modulo }, await compila(casa, altro), adesso);
const DAVIDE = { altraPersona: true, nome: "Davide Serra", delegaDel: "2027-02-04", controllata: true };

const quante = async () =>
  (
    await righe<{ consegne: number; parti: number; fatti: number; totale: number; consegnati: number }>(
      `select (select count(*)::int from consegna) as consegne, (select count(*)::int from parte_della_consegna) as parti,
        (select count(*)::int from fatto where tipo = 'consegna-registrata') as fatti, (select coalesce(sum(importo), 0)::int from consegna) as totale,
        (select count(*)::int from incasso where consegna_id is not null) as consegnati`,
    )
  )[0];
const UNA_SOLA = { consegne: 1, parti: 1, fatti: 1, totale: 89300, consegnati: 1 };
const NESSUNA = { consegne: 0, parti: 0, fatti: 0, totale: 0, consegnati: 0 };
const esiti = (tutti: EsitoConsegna[]) => tutti.map((e) => e.esito).sort();
const NO = (perche: string, altro: object = {}) => ({ esito: "impedito", impedimento: { perche, ...altro } });

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ADESSO);
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(
    `insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri'), ('${ID_ELENA}', '${ID_AGENZIA}', 'Elena', 'Riva');
     insert into account (tipo, account_di_lavoro_id, email, email_verificata)
       values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true), ('lavoro', '${ID_ELENA}', 'elena.riva@ee-esempio.it', true);`,
  );
  sara = await operatore(ID_SARA);
  elena = await operatore(ID_ELENA);
  paola = await operatore(ID_PAOLA);
});
// Ogni prova riparte da Via del Pratello con febbraio pagato, 940,00 €. Svuotare le tabelle non passa dai trigger delle righe.
beforeEach(async () => {
  await prova.pool.query(`truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, consegna, incasso, serie_delle_ricevute, societa cascade;
    delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%'`);
  await creaCasa(1);
  await notte(FEBBRAIO);
  await incassa();
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("la consegna in contanti (storie 1 e 2)", () => {
  test("la pagina: l'incasso di febbraio da consegnare a Marta, con canone, spese e regola", async () => {
    const letta = await daConsegnare();
    expect(letta).toEqual({
      via: "Via del Pratello",
      civico: "1",
      interno: "2",
      comune: "Bologna",
      chi: "Marta Ferri",
      personaId: ID_MARTA,
      societaId: null,
      rappresentante: null,
      siConsegna: true,
      preferenza: null,
      conto: null,
      trattenuto: true,
      regola: { come: "percentuale-canone-e-spese", valore: 500, iva: "compresa" },
      contantiOggi: 0,
      incassi: [{ id: expect.any(String) as string, giorno: "2027-02-03", chi: "Chiara Monti", carta: null, parti: [{ meseId: letta?.mesi[0]?.id, importo: 94000 }] }],
      mesi: [{ id: expect.any(String) as string, mese: FEBBRAIO, canone: 88000, oneri: 6000, incassato: 94000, prima: { incassato: 0, preso: 0 }, daPrima: false }],
      caricate: [],
      ultima: null,
    });
  });

  // Fine del pezzo 6: due strade per dare due volte gli stessi soldi, che la pagina adesso dice.
  test("di un canone pagato con una ricevuta di carta c'è il numero del foglio; un mese aggiunto dopo si riconosce", async () => {
    const [incasso] = await righe<{ id: string }>("select id from incasso");
    await prova.pool.query(`begin; set local session_replication_role = replica;
      update ricevuta set numero = null, carta = 12 where incasso_id = '${incasso?.id ?? ""}'; update canone_del_mese set aggiunto_il = '2027-02-04'; commit`);
    const letta = await daConsegnare();
    expect(letta?.incassi.map((i) => i.carta)).toEqual([12]);
    expect(letta?.mesi.map((m) => m.daPrima)).toEqual([true]);
  });

  test("Marta ritira: la consegna, il conto del mese, l'incasso consegnato e il fatto nel quaderno", async () => {
    const modulo = randomUUID();
    expect(await consegna({ modulo })).toEqual({ esito: "registrato" });
    expect(await quante()).toEqual(UNA_SOLA);
    expect(
      await righe(
        `select id, casa_id as casa, incarico_id as incarico, persona_id as chi, societa_id as societa, rappresentante_id as rappresentante, giorno::text, importo, mezzo, fattura,
          delegato, delega_del::text as "delegaDel", da_lavoro_id as da, registrata_il as il from consegna`,
      ),
    ).toEqual([
      {
        id: modulo, casa: casaN(1), incarico: incaricoN(1), chi: ID_MARTA, societa: null, rappresentante: null, giorno: OGGI, importo: 89300, mezzo: "contanti", fattura: "12/2027",
        delegato: null, delegaDel: null, da: ID_SARA, il: ADESSO,
      },
    ]);
    expect(await righe("select k.mese::text, p.incassato, p.calcolato, p.compenso, p.motivo from parte_della_consegna p join canone_del_mese k on k.id = p.canone_del_mese_id")).toEqual([
      { mese: FEBBRAIO, incassato: 94000, calcolato: 4700, compenso: 4700, motivo: null },
    ]);
    expect(await righe("select voce, tipo, fonte, da_lavoro_id as da, casa_id as casa, consegna_id as consegna from fatto where tipo = 'consegna-registrata'")).toEqual([
      { voce: "consegna", tipo: "consegna-registrata", fonte: "banco", da: ID_SARA, casa: casaN(1), consegna: modulo },
    ]);
    // La stessa pagina, da qui in poi, è quella della consegna registrata.
    expect((await pagina(1, { modulo }))?.registrata).toEqual({
      via: "Via del Pratello",
      civico: "1",
      interno: "2",
      comune: "Bologna",
      mezzo: "contanti",
      conferma: null,
      chi: "Marta Ferri",
      ritira: "Marta Ferri",
      delegaDel: null,
      rappresentante: null,
      importo: 89300,
      giorno: OGGI,
      il: expect.stringMatching(/^2027-02-05T/) as string,
      da: "Sara Bianchi",
      mia: true,
      trattenuto: true,
      fattura: "12/2027",
      parti: [{ mese: FEBBRAIO, incassato: 94000, calcolato: 4700, compenso: 4700, motivo: null }],
      ricevuta: { id: expect.any(String) as string, numero: 1, anno: 2027 },
    });
    // E un modulo nuovo non trova più niente, e ricorda l'ultima.
    expect(await daConsegnare()).toMatchObject({ incassi: [], mesi: [], ultima: { modulo, giorno: OGGI, importo: 89300, ritira: "Marta Ferri" } });
  });

  test("Davide con la delega, e il compenso corretto a 45,00 € per lo sconto: 895,00 €, con quanto era e perché", async () => {
    const mese = (await daConsegnare())?.mesi[0]?.id ?? "";
    const modulo = randomUUID();
    const corretto = { modulo, ...DAVIDE, correzioni: { [mese]: { compenso: "45,00", motivo: " sconto di febbraio " } } };
    expect(await consegna(corretto)).toEqual({ esito: "registrato" });
    expect((await pagina(1, { modulo }))?.registrata).toMatchObject({
      chi: "Marta Ferri",
      ritira: "Davide Serra",
      delegaDel: "2027-02-04",
      importo: 89500,
      parti: [{ incassato: 94000, calcolato: 4700, compenso: 4500, motivo: "sconto di febbraio" }],
    });
  });

  test("senza la fattura, la delega completa, o il motivo della correzione non si registra", async () => {
    const mese = (await daConsegnare())?.mesi[0]?.id ?? "";
    expect(await consegna({ fattura: "" })).toEqual(NO("fattura", { manca: true }));
    expect(await consegna({ ...DAVIDE, nome: "Davide" })).toEqual(NO("nome"));
    expect(await consegna({ ...DAVIDE, delegaDel: "" })).toEqual(NO("data-della-delega"));
    expect(await consegna({ ...DAVIDE, delegaDel: "2027-02-06" })).toEqual(NO("delega-futura"));
    expect(await consegna({ ...DAVIDE, controllata: false })).toEqual(NO("controllo"));
    expect(await consegna({ correzioni: { [mese]: { compenso: "45", motivo: "" } } })).toEqual(NO("motivo", { meseId: mese, mese: FEBBRAIO }));
    expect(await consegna({ correzioni: { [mese]: { compenso: "940,01", motivo: "sconto" } } })).toEqual(NO("compenso-troppo", { meseId: mese, mese: FEBBRAIO, incassato: 94000 }));
    expect(await quante()).toEqual(NESSUNA);
  });

  test("il compenso non trattenuto: tutto l'incassato, senza fattura; anche se la scrivono", async () => {
    await creaCasa(2, { nonTrattenuto: true });
    await notte(FEBBRAIO);
    await incassa(2);
    expect(await consegna({ casa: 2 })).toEqual({ esito: "registrato" });
    expect(await righe("select c.importo, c.fattura, p.calcolato, p.compenso from consegna c join parte_della_consegna p on p.consegna_id = c.id")).toEqual([
      { importo: 94000, fattura: null, calcolato: 0, compenso: 0 },
    ]);
  });

  test("due mesi in una consegna sola, un mese per riga (scelta B); un incasso senza spunta resta da consegnare", async () => {
    await notte(MARZO);
    const marzo = await incassa(1, { parti: [[MARZO, 94000]], giorno: "2027-02-05" });
    const campi = await compila(1);
    expect(campi.incassi).toHaveLength(2);
    expect(await consegna()).toEqual({ esito: "registrato" });
    expect(await quante()).toEqual({ consegne: 1, parti: 2, fatti: 1, totale: 178600, consegnati: 2 });

    await creaCasa(2);
    await notte(FEBBRAIO);
    const uno = await incassa(2, { parti: [[FEBBRAIO, 50000]] });
    const altro = await incassa(2, { parti: [[FEBBRAIO, 44000]], giorno: OGGI });
    expect(await consegna({ casa: 2, incassi: [uno], fattura: "13/2027" })).toEqual({ esito: "registrato" });
    expect((await daConsegnare(2))?.incassi.map((i) => i.id)).toEqual([altro]);
    expect(marzo).not.toBe(altro);
  });

  test("gli acconti consegnati in due volte fanno insieme il compenso del mese; uno sconto non si riprende dopo", async () => {
    await creaCasa(2);
    await creaCasa(3);
    await notte(FEBBRAIO);
    for (const casa of [2, 3]) await incassa(casa, { parti: [[FEBBRAIO, 50000]] });
    const mese = (await daConsegnare(3))?.mesi[0]?.id ?? "";
    await consegna({ casa: 2 });
    await consegna({ casa: 3, correzioni: { [mese]: { compenso: "20", motivo: "sconto" } } });
    for (const casa of [2, 3]) {
      await incassa(casa, { parti: [[FEBBRAIO, 44000]], giorno: OGGI });
      expect(await daConsegnare(casa)).toMatchObject({ mesi: [{ prima: { incassato: 50000, preso: 2500 } }] });
      expect(await consegna({ casa })).toEqual({ esito: "registrato" });
    }
    const compensi = (casa: number) => righe("select p.compenso from parte_della_consegna p join consegna c on c.id = p.consegna_id where c.casa_id = $1 order by p.incassato desc", [casaN(casa)]);
    expect(await compensi(2)).toEqual([{ compenso: 2500 }, { compenso: 2200 }]);
    expect(await compensi(3)).toEqual([{ compenso: 2000 }, { compenso: 2200 }]);
  });
});

describe("nessuna doppia consegna (scelta A)", () => {
  test("lo stesso modulo inviato due volte, o ricaricato, o tornando indietro: una consegna sola", async () => {
    const modulo = randomUUID();
    const campi = await compila(1);
    const invia = (da = sara) => registraLaConsegna(prova.db, da, { casaId: casaN(1), modulo }, campi, ADESSO);
    expect(await invia()).toEqual({ esito: "registrato" });
    // La risposta al primo invio si è persa: chi prova di nuovo riceve la stessa conferma.
    expect(await invia()).toEqual({ esito: "registrato" });
    expect(await invia(elena)).toEqual({ esito: "registrato" });
    expect(await quante()).toEqual(UNA_SOLA);
  });

  test("dieci invii dello stesso modulo nello stesso istante: una consegna sola", async () => {
    const modulo = randomUUID();
    const campi = await compila(1);
    const tutti = await Promise.all(Array.from({ length: 10 }, () => registraLaConsegna(prova.db, sara, { casaId: casaN(1), modulo }, campi, ADESSO)));
    expect(esiti(tutti)).toEqual(Array.from({ length: 10 }, () => "registrato"));
    expect(await quante()).toEqual(UNA_SOLA);
  });

  test("Sara ed Elena con due moduli per la stessa casa: chi arriva seconda legge chi, a che ora, quanto e a chi", async () => {
    const primo = randomUUID();
    const campi = await compila(1);
    const [prima, seconda] = await Promise.all([
      registraLaConsegna(prova.db, sara, { casaId: casaN(1), modulo: primo }, { ...campi, ...DAVIDE }, ADESSO),
      attesa(20).then(() => registraLaConsegna(prova.db, elena, { casaId: casaN(1), modulo: randomUUID() }, campi, ADESSO)),
    ]);
    expect(prima).toEqual({ esito: "registrato" });
    expect(seconda).toEqual({ esito: "gia-consegnato", consegne: [{ modulo: primo, da: "Sara Bianchi", il: ADESSO.toISOString(), importo: 89300, ritira: "Davide Serra", mezzo: "contanti" }] });
    const insieme = await Promise.all(Array.from({ length: 6 }, () => registraLaConsegna(prova.db, elena, { casaId: casaN(1), modulo: randomUUID() }, campi, ADESSO)));
    expect(esiti(insieme)).toEqual(Array.from({ length: 6 }, () => "gia-consegnato"));
    expect(await quante()).toEqual(UNA_SOLA);
  });

  test("la seconda aspetta la prima, e rilegge che cosa resta davvero", async () => {
    const campi = await compila(1);
    let seconda: Promise<EsitoConsegna> = Promise.resolve({ esito: "non-trovata" });
    await prova.db.transaction(async (tx) => {
      expect(await registraLaConsegna(tx as unknown as Database, sara, { casaId: casaN(1), modulo: randomUUID() }, campi, ADESSO)).toEqual({ esito: "registrato" });
      seconda = registraLaConsegna(prova.db, elena, { casaId: casaN(1), modulo: randomUUID() }, campi, ADESSO);
      expect(await Promise.race([seconda, attesa(300)])).toBe("ferma");
    });
    expect((await seconda).esito).toBe("gia-consegnato");
  });

  test("un incasso che arriva mentre si consegna non ferma la consegna, e resta da consegnare", async () => {
    await creaCasa(2);
    await notte(MARZO);
    await incassa(2);
    const campi = await compila(2);
    const nuovo = await incassa(2, { parti: [[MARZO, 94000]], giorno: OGGI });
    expect(await registraLaConsegna(prova.db, sara, { casaId: casaN(2), modulo: randomUUID() }, campi, ADESSO)).toEqual({ esito: "registrato" });
    expect((await daConsegnare(2))?.incassi.map((i) => i.id)).toEqual([nuovo]);
  });

  test("lo stesso numero di modulo per un'altra casa non registra niente", async () => {
    await creaCasa(2);
    await notte(FEBBRAIO);
    await incassa(2);
    const modulo = randomUUID();
    await consegna({ modulo });
    expect(await consegna({ casa: 2, modulo })).toEqual({ esito: "non-trovata" });
    expect(await pagina(2, { modulo })).toMatchObject({ registrata: null });
    expect(await quante()).toEqual(UNA_SOLA);
  });

  test("se il conto non è più quello della pagina non si registra: si rilegge", async () => {
    expect(await consegna({ visto: "94000/89301" })).toEqual({ esito: "cambiato" });
    // Anche se manca altro: chiedere solo la fattura nasconderebbe la cifra nuova (fine del pezzo 6).
    expect(await consegna({ visto: "94000/94000", fattura: "" })).toEqual({ esito: "cambiato" });
    expect(await consegna({ incassi: [randomUUID()], visto: "94000/89300" })).toEqual({ esito: "cambiato" });
    expect(await consegna({ incassi: ["ieri"], visto: "94000/89300" })).toEqual({ esito: "cambiato" });
    expect(await quante()).toEqual(NESSUNA);
  });
});

// Chi scrive nel database senza passare dall'app.
describe("scritto nel database", () => {
  const TREMILA = { importo: 300000, fattura: null, parti: [[300000, 0, 0, null]] as [number, number, number, null][] };
  type AMano = { id?: string; casa?: number; importo?: number; fattura?: string | null; persona?: string | null; societa?: string; rappresentante?: string; giorno?: string; incassi?: string[]; parti?: [number, number, number, string | null][]; delega?: [string, string] | null; prima?: () => Promise<unknown> };
  const aMano = async (a: AMano = {}) => {
    const { id = randomUUID(), casa = 1, importo = 89300, fattura = "12/2027", persona = a.societa ? null : ID_MARTA, giorno = OGGI, parti = [[94000, 4700, 4700, null]], delega = null } = a;
    const incassi = a.incassi ?? (await righe<{ id: string }>("select id from incasso where locazione_id = $1 and consegna_id is null", [locazioneN(casa)])).map((i) => i.id);
    const c = await prova.pool.connect();
    try {
      await c.query("begin");
      await c.query(
        `insert into consegna (id, casa_id, agenzia_id, incarico_id, persona_id, giorno, importo, mezzo, fattura, delegato, delega_del, da_lavoro_id, societa_id, rappresentante_id)
         values ($1, $2, $3, $4, $5, $6, $7, 'contanti', $8, $9, $10, $11, $12, $13)`,
        [id, casaN(casa), ID_AGENZIA, incaricoN(casa), persona, giorno, importo, fattura, delega?.[0] ?? null, delega?.[1] ?? null, ID_SARA, a.societa ?? null, a.rappresentante ?? null],
      );
      for (const [incassato, calcolato, compenso, motivo] of parti)
        await c.query(
          `insert into parte_della_consegna (consegna_id, canone_del_mese_id, incassato, calcolato, compenso, motivo)
           select $1, id, $3, $4, $5, $6 from canone_del_mese where locazione_id = $2 and mese = '${FEBBRAIO}'`,
          [id, locazioneN(casa), incassato, calcolato, compenso, motivo],
        );
      for (const incasso of incassi) await c.query("update incasso set consegna_id = $1 where id = $2", [id, incasso]);
      // Dalla 6c una consegna nasce con la sua ricevuta e i due file: il numero lo dà il database.
      await c.query("insert into ricevuta (id, consegna_id) values ($1, $1)", [id]);
      await c.query(FILE_FINTI);
      // Con la transazione ancora aperta: che cosa succede agli altri nel frattempo.
      await a.prima?.();
      await c.query("commit");
      return "accettata";
    } catch (e) {
      await c.query("rollback");
      return vincolo(e);
    } finally {
      c.release();
    }
  };

  test("lo stesso incasso in due consegne, anche insieme: una sola passa", async () => {
    const [incasso] = await righe<{ id: string }>("select id from incasso");
    const incassi = [incasso?.id ?? ""];
    expect((await Promise.all([aMano({ incassi }), aMano({ incassi })])).sort()).toEqual(["accettata", "incasso_conservata"]);
    expect(await aMano({ incassi })).toBe("incasso_conservata");
    expect(await rifiutata("update incasso set consegna_id = null")).toBe("incasso_conservata");
    expect(await quante()).toMatchObject({ consegne: 1, consegnati: 1 });
  });

  test("i conti tornano: le parti sono gli incassi consegnati, il netto è la loro differenza, la fattura c'è se e solo se c'è un compenso", async () => {
    expect(await aMano({ importo: 89299 })).toBe("consegna_completa");
    expect(await aMano({ parti: [[93999, 4700, 4700, null]], importo: 89299 })).toBe("consegna_completa");
    expect(await aMano({ incassi: [] })).toBe("consegna_completa");
    expect(await aMano({ parti: [] })).toBe("consegna_completa");
    expect(await aMano({ fattura: null })).toBe("consegna_completa");
    expect(await aMano({ parti: [[94000, 4700, 0, "sconto"]], importo: 94000 })).toBe("consegna_completa");
    expect(await aMano({ parti: [[94000, 4700, 4500, null]], importo: 89500 })).toBe("parte_della_consegna_motivo");
    expect(await aMano({ parti: [[94000, 4700, 94001, "troppo"]], importo: 1 })).toBe("parte_della_consegna_importi");
    expect(await quante()).toEqual(NESSUNA);
    expect(await aMano({ parti: [[94000, 4700, 4500, "sconto"]], importo: 89500 })).toBe("accettata");
  });

  test("solo alla persona indicata nell'incarico, per la sua casa, dal giorno dell'incasso; un compenso non trattenuto resta zero", async () => {
    await creaCasa(2, { nonTrattenuto: true });
    await creaCasa(3, { senzaRegola: true });
    await notte(FEBBRAIO);
    const altro = await incassa(2);
    await incassa(3);
    const [paolo] = await righe<{ id: string }>("select id from persona where nome = 'Paolo'");
    expect(await aMano({ persona: paolo?.id })).toBe("consegna_valida");
    expect(await aMano({ incassi: [altro] })).toBe("incasso_consegnato");
    expect(await aMano({ giorno: "2027-02-02" })).toBe("incasso_consegnato");
    expect(await aMano({ casa: 2 })).toBe("consegna_completa");
    expect(await aMano({ casa: 3 })).toBe("consegna_valida");
    await righe("update proprieta set al = '2027-02-04' where casa_id = $1", [casaN(1)]);
    expect(await aMano()).toBe("consegna_valida");
    expect(await quante()).toEqual(NESSUNA);
  });

  test("la delega: mai nel futuro, mai per un secondo ritiro", async () => {
    expect(await aMano({ delega: ["Davide Serra", "2027-02-06"] })).toBe("consegna_delega");
    expect(await aMano({ delega: ["Davide Serra", "2027-02-04"] })).toBe("accettata");
    await creaCasa(2);
    await notte(FEBBRAIO);
    await incassa(2);
    expect(await aMano({ casa: 2, giorno: "2027-02-06", delega: ["  serra DAVIDE", "2027-02-04"] })).toBe("consegna_delega_usata");
  });

  test("consegne e parti non cambiano e non si cancellano, e un incasso non nasce già consegnato", async () => {
    await consegna();
    for (const tabella of ["consegna", "parte_della_consegna"]) {
      expect(await rifiutata(`update ${tabella} set id = id`)).toBe(`${tabella}_conservata`);
      expect(await rifiutata(`delete from ${tabella}`)).toBe(`${tabella}_conservata`);
    }
    expect(await rifiutata("update incasso set importo = 1")).toBe("incasso_conservata");
    // Mentre si consegna, dell'incasso non cambia altro.
    await notte(MARZO);
    const nuovo = await incassa(1, { parti: [[MARZO, 94000]] });
    expect(await rifiutata("update incasso set importo = 1, consegna_id = (select id from consegna) where id = $1", [nuovo])).toBe("incasso_conservata");
    expect(await rifiutata("delete from incasso")).toBe("incasso_conservata");
    expect(
      await rifiutata(`insert into incasso (id, locazione_id, agenzia_id, persona_id, giorno, importo, mezzo, fonte, da_lavoro_id, consegna_id)
        select gen_random_uuid(), locazione_id, agenzia_id, persona_id, giorno, 100, mezzo, fonte, da_lavoro_id, consegna_id from incasso`),
    ).toBe("incasso_conservata");
    expect(await rifiutata("insert into parte_della_consegna (consegna_id, canone_del_mese_id, incassato, calcolato, compenso) select consegna_id, canone_del_mese_id, 1, 0, 0 from parte_della_consegna")).toBe(
      "parte_della_consegna_una_per_mese",
    );
  });

  test("i contanti della giornata restano sotto la soglia, anche da due case insieme", async () => {
    const grande = { canone: 300000, oneri: 0, nonTrattenuto: true };
    for (const casa of [2, 3]) await creaCasa(casa, grande);
    await notte(FEBBRAIO);
    for (const casa of [2, 3]) await incassa(casa, { parti: [[FEBBRAIO, 300000]] });
    // La seconda aspetta che la prima sia confermata, e la conta.
    let seconda: Promise<string> = Promise.resolve("");
    const prima = async () => {
      seconda = aMano({ casa: 3, ...TREMILA });
      expect(await Promise.race([seconda, attesa(300)])).toBe("ferma");
    };
    expect(await aMano({ casa: 2, ...TREMILA, prima })).toBe("accettata");
    expect(await seconda).toBe("consegna_contanti_del_giorno");
  });

  test("dall'app, la seconda aspetta la prima e dice quanto ha già ricevuto oggi", async () => {
    for (const casa of [2, 3]) await creaCasa(casa, { canone: 300000, oneri: 0, nonTrattenuto: true });
    await notte(FEBBRAIO);
    for (const casa of [2, 3]) await incassa(casa, { parti: [[FEBBRAIO, 300000]] });
    const campi = await compila(3);
    let seconda: Promise<EsitoConsegna> = Promise.resolve({ esito: "non-trovata" });
    const prima = async () => {
      seconda = registraLaConsegna(prova.db, elena, { casaId: casaN(3), modulo: randomUUID() }, campi, ADESSO);
      expect(await Promise.race([seconda, attesa(300)])).toBe("ferma");
    };
    expect(await aMano({ casa: 2, ...TREMILA, prima })).toBe("accettata");
    expect(await seconda).toEqual(NO("contanti", { giaOggi: 300000 }));
  });

  test("per una società solo con chi la rappresenta quel giorno, con una delega sua, e i contanti si contano anche per lei", async () => {
    await creaCasa(2, { canone: 300000, oneri: 0, nonTrattenuto: true, dellaSocieta: true });
    await notte(MARZO);
    await incassa(2, { parti: [[FEBBRAIO, 300000]] });
    const societa = { casa: 2, ...TREMILA, societa: GLICINI };
    const DEL_RAPPRESENTANTE = "consegna_del_rappresentante_di_quel_giorno";
    expect(await aMano({ ...societa, rappresentante: GLICINI, delega: ["Davide Serra", "2018-12-31"] })).toBe(DEL_RAPPRESENTANTE);
    await righe("update rappresentante set al = '2027-02-04' where id = $1", [GLICINI]);
    expect(await aMano({ ...societa, rappresentante: GLICINI })).toBe(DEL_RAPPRESENTANTE);
    const [nuovo] = await righe<{ id: string }>(
      `insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ($1, $2, $3, $4, 'visura-camerale', $4) returning id`,
      [GLICINI, ID_MARTA, ID_AGENZIA, OGGI],
    );
    expect(await aMano({ ...societa, rappresentante: nuovo?.id })).toBe("accettata");
    expect(await righe("select contanti_consegnati(null, $1, $2) as oggi, contanti_consegnati(null, $1, '2027-02-04') as ieri, contanti_consegnati($3, null, $2) as marta", [GLICINI, OGGI, ID_MARTA])).toEqual([
      { oggi: 300000, ieri: 0, marta: 0 },
    ]);
  });
});

describe("contanti da 5.000 € in su, sul netto (scelta C)", () => {
  const grande = (netto: number) => ({ canone: netto, oneri: 0, nonTrattenuto: true });
  const conIncasso = async (casa: number, netto: number, altro: Casa = {}) => {
    await creaCasa(casa, { ...grande(netto), ...altro });
    await notte(FEBBRAIO);
    await incassaInDueGiorni(casa, netto);
  };
  // Un incasso sopra la soglia non c'è: la somma arriva in due giorni.
  const incassaInDueGiorni = async (casa: number, tutto: number) => {
    const primo = Math.min(tutto, 400000);
    await incassa(casa, { parti: [[FEBBRAIO, primo]], giorno: "2027-02-02" });
    if (tutto > primo) await incassa(casa, { parti: [[FEBBRAIO, tutto - primo]] });
  };

  test("4.999,99 € passano, 5.000,00 € no", async () => {
    await conIncasso(2, 500000);
    await conIncasso(3, 499999);
    expect(await consegna({ casa: 2 })).toEqual(NO("contanti", { giaOggi: 0 }));
    expect(await consegna({ casa: 3 })).toEqual({ esito: "registrato" });
  });

  test("due case della stessa persona nello stesso giorno, anche con la delega; il giorno dopo si ricomincia", async () => {
    await conIncasso(2, 300000);
    await conIncasso(3, 200000);
    expect(await consegna({ casa: 2 })).toEqual({ esito: "registrato" });
    expect(await daConsegnare(3)).toMatchObject({ contantiOggi: 300000 });
    expect(await consegna({ casa: 3, ...DAVIDE })).toEqual(NO("contanti", { giaOggi: 300000 }));
    expect(await consegna({ casa: 3, adesso: DOMANI })).toEqual({ esito: "registrato" });
  });

  test("da due computer insieme, per due case della stessa persona: una passa, l'altra no", async () => {
    await conIncasso(2, 300000);
    await conIncasso(3, 200000);
    const insieme = await Promise.all([consegna({ casa: 2 }), consegna({ casa: 3, da: elena })]);
    expect(esiti(insieme)).toEqual(["impedito", "registrato"]);
  });
});

describe("chi ritira (proposta 9)", () => {
  test("una delega vale per un ritiro solo: non un altro giorno, né due volte per la stessa casa; nella stessa visita sì, per un'altra casa", async () => {
    await creaCasa(2);
    await creaCasa(3);
    await notte(MARZO);
    for (const casa of [2, 3]) await incassa(casa);
    expect(await consegna(DAVIDE)).toEqual({ esito: "registrato" });
    expect(await consegna({ casa: 2, ...DAVIDE })).toEqual({ esito: "registrato" });
    expect(await consegna({ casa: 3, ...DAVIDE, nome: "serra  davide", adesso: DOMANI })).toEqual(NO("delega-usata", { giorno: OGGI }));
    await incassa(2, { parti: [[MARZO, 94000]], giorno: OGGI });
    expect(await consegna({ casa: 2, ...DAVIDE })).toEqual(NO("delega-usata", { giorno: OGGI }));
    // Una delega nuova, o un'altra persona.
    expect(await consegna({ casa: 2, ...DAVIDE, delegaDel: OGGI })).toEqual({ esito: "registrato" });
    expect(await consegna({ casa: 3, ...DAVIDE, nome: "Anna Serra", adesso: DOMANI })).toEqual({ esito: "registrato" });
  });

  test("per una società ritira chi la rappresenta quel giorno, o chi ha la sua delega", async () => {
    await creaCasa(2, { dellaSocieta: true });
    await notte(MARZO);
    await incassa(2);
    expect(await daConsegnare(2)).toMatchObject({ chi: "Glicini Immobiliare S.r.l.", personaId: null, societaId: GLICINI, rappresentante: { chi: "Marta Ferri", personaId: ID_MARTA, dal: "2019-01-01" } });
    const modulo = randomUUID();
    expect(await consegna({ casa: 2, modulo })).toEqual({ esito: "registrato" });
    expect((await pagina(2, { modulo }))?.registrata).toMatchObject({ chi: "Glicini Immobiliare S.r.l.", ritira: "Marta Ferri", rappresentante: "Marta Ferri" });
    expect(await righe("select societa_id as societa, rappresentante_id as rappresentante, persona_id as persona from consegna")).toEqual([{ societa: GLICINI, rappresentante: GLICINI, persona: null }]);

    await incassa(2, { parti: [[MARZO, 94000]], giorno: OGGI });
    expect(await consegna({ casa: 2, ...DAVIDE, delegaDel: "2018-12-31" })).toEqual(NO("delega-prima", { dal: "2019-01-01", rappresentante: "Marta Ferri" }));
    await righe("update rappresentante set al = '2027-02-04' where id = $1", [GLICINI]);
    expect(await consegna({ casa: 2 })).toEqual(NO("rappresentante"));
    expect(await consegna({ casa: 2, ...DAVIDE })).toEqual(NO("rappresentante"));
  });
});

describe("chi non può, e che cosa manca", () => {
  test("l'operatrice di un'altra agenzia non trova la casa e non registra niente", async () => {
    const modulo = randomUUID();
    expect(await pagina(1, { da: paola })).toBeNull();
    expect(await consegna({ da: paola })).toEqual({ esito: "non-trovata" });
    await consegna({ modulo });
    expect(await pagina(1, { da: paola, modulo })).toBeNull();
    expect(await consegna({ da: paola, modulo })).toEqual({ esito: "non-trovata" });
    expect(await pagina(99)).toBeNull();
    expect(await registraLaConsegna(prova.db, sara, { casaId: "1", modulo: "2" }, await compila(1), ADESSO)).toEqual({ esito: "non-trovata" });
    expect(await quante()).toEqual(UNA_SOLA);
  });

  test("senza la regola del compenso la consegna non si registra (scelta K)", async () => {
    await creaCasa(2, { senzaRegola: true });
    await notte(FEBBRAIO);
    await incassa(2);
    expect(await daConsegnare(2)).toMatchObject({ trattenuto: true, regola: { come: null, valore: null, iva: null } });
    expect(await consegna({ casa: 2 })).toEqual(NO("regola"));
  });

  test("chi non possiede più la casa non riceve", async () => {
    await righe("update proprieta set al = '2027-02-04' where casa_id = $1", [casaN(1)]);
    expect(await daConsegnare()).toMatchObject({ siConsegna: false });
    expect(await consegna()).toEqual(NO("incarico"));
  });

  test("nemmeno se l'incarico, con il suo nome, l'ha firmato anche chi la possiede adesso", async () => {
    const [paolo] = await righe<{ id: string }>("select id from persona where nome = 'Paolo'");
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2027-02-01')", [casaN(1), paolo?.id, ID_AGENZIA]);
    await righe(
      `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id) values ($1, $2, $3, $3, '2027-02-01', 'banco', $4)`,
      [incaricoN(1), ID_AGENZIA, paolo?.id, ID_SARA],
    );
    expect(await daConsegnare()).toMatchObject({ siConsegna: true });
    await righe("update proprieta set al = '2027-02-04' where casa_id = $1 and persona_id = $2", [casaN(1), ID_MARTA]);
    expect(await righe("select incarico_firmato_da_tutti($1, $2) as firmato", [casaN(1), OGGI])).toEqual([{ firmato: true }]);
    expect(await daConsegnare()).toMatchObject({ siConsegna: false });
    expect(await consegna()).toEqual(NO("incarico"));
  });

  test("niente da consegnare", async () => {
    await creaCasa(2);
    expect(await daConsegnare(2)).toMatchObject({ incassi: [], ultima: null });
    expect(await consegna({ casa: 2 })).toEqual(NO("nessun-incasso"));
  });
});

describe("dove Sara la trova", () => {
  const CASA = { casaId: casaN(1), via: "Via del Pratello", civico: "1", interno: "2", comune: "Bologna" };
  const coda = async (da = sara) => (await laCoda(prova.db, da, OGGI)).consegne;

  test("in coda, un gruppo suo, dalla più vecchia, con chi riceve, da quando e quanto; consegnata, esce (scelta H)", async () => {
    await creaCasa(2, { senzaRegola: true });
    await creaCasa(3, { dellaSocieta: true });
    await creaCasa(4);
    await notte(FEBBRAIO);
    await incassa(2, { giorno: "2027-02-02" });
    await incassa(3, { giorno: OGGI });
    expect(await coda()).toEqual({
      quante: 3,
      elenco: [
        { casaId: casaN(2), indirizzo: "Via del Pratello 2, int. 2, Bologna", chi: "Marta Ferri", dal: "2027-02-02", netto: null, conBonifico: false, mancaLaRegola: true },
        { casaId: casaN(1), indirizzo: "Via del Pratello 1, int. 2, Bologna", chi: "Marta Ferri", dal: "2027-02-03", netto: 89300, conBonifico: false, mancaLaRegola: false },
        { casaId: casaN(3), indirizzo: "Via del Pratello 3, int. 2, Bologna", chi: "Glicini Immobiliare S.r.l.", dal: OGGI, netto: 89300, conBonifico: false, mancaLaRegola: false },
      ],
    });
    expect((await laCoda(prova.db, sara, OGGI)).vociInCoda).toBe(3);
    expect(await coda(paola)).toEqual({ quante: 0, elenco: [] });
    await consegna();
    expect((await coda()).elenco.map((c) => c.casaId)).toEqual([casaN(2), casaN(3)]);
  });

  // Sessione 6e: chi ha chiesto il bonifico aspetta che lo mandi Sara; gli altri passano loro.
  test("dice quali partono con bonifico: per la preferenza, o da 5.000 € in su", async () => {
    await creaCasa(2);
    await creaCasa(3, { canone: 500_000, oneri: 0, nonTrattenuto: true, parziali: true });
    await notte(FEBBRAIO);
    await incassa(2, { giorno: "2027-02-04" });
    await incassa(3, { giorno: "2027-02-04", parti: [[FEBBRAIO, 250_000]] });
    await righe("update casa set consegna_preferita = 'bonifico' where id = $1", [casaN(2)]);
    const conBonifico = async () => (await coda()).elenco.map((c) => [c.casaId, c.conBonifico]);
    expect(await conBonifico()).toEqual([[casaN(1), false], [casaN(2), true], [casaN(3), false]]);
    await incassa(3, { giorno: "2027-02-05", parti: [[FEBBRAIO, 250_000]] });
    expect(await conBonifico()).toEqual([[casaN(1), false], [casaN(2), true], [casaN(3), true]]);
  });

  test("al massimo 10 righe, ma il numero le conta tutte", async () => {
    for (let n = 2; n <= 13; n += 1) await creaCasa(n);
    await notte(FEBBRAIO);
    for (let n = 2; n <= 13; n += 1) await incassa(n);
    const letta = await coda();
    expect(letta.quante).toBe(13);
    expect(letta.elenco).toHaveLength(10);
  });

  test("nel registrato di oggi: quanto e a chi, e si apre la consegna", async () => {
    const modulo = randomUUID();
    await consegna({ modulo, ...DAVIDE });
    const [oggi] = await righe<{ giorno: string }>("select (now() at time zone 'Europe/Rome')::date::text as giorno");
    const { registrati } = await laCoda(prova.db, sara, oggi?.giorno);
    expect(registrati[0]).toMatchObject({
      cosa: "Consegna registrata: 893,00 € a Davide Serra",
      dove: "Via del Pratello 1, int. 2, Bologna",
      a: `/lavoro/case/${casaN(1)}/consegna?modulo=${modulo}`,
    });
  });

  test("in cima ad «Al banco» di chi riceve, anche per la società che rappresenta oggi; non di un altro proprietario", async () => {
    const carte = async (personaId: string) => (await schedaDiAccesso(prova.db, sara, personaId, { oggi: OGGI }))?.perConsegnare;
    expect(await carte(ID_MARTA)).toEqual([{ ...CASA, chi: "Marta Ferri", societa: null, mesi: [FEBBRAIO], dal: "2027-02-03", preferenza: null, incassato: 94000, netto: 89300, conBonifico: false, mancaLaRegola: false }]);
    await creaCasa(2, { dellaSocieta: true, senzaRegola: true });
    await notte(FEBBRAIO);
    await incassa(2, { giorno: OGGI });
    expect((await carte(ID_MARTA))?.map((c) => [c.casaId, c.societa, c.netto, c.mancaLaRegola])).toEqual([
      [casaN(1), null, 89300, false],
      [casaN(2), "Glicini Immobiliare S.r.l.", null, true],
    ]);
    await righe("update rappresentante set al = '2027-02-04' where id = $1", [GLICINI]);
    const [paolo] = await righe<{ id: string }>("select id from persona where nome = 'Paolo'");
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(1), paolo?.id, ID_AGENZIA]);
    await righe(
      `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id) values ($1, $2, $3, $3, '2020-01-02', 'banco', $4)`,
      [incaricoN(1), ID_AGENZIA, paolo?.id, ID_SARA],
    );
    expect((await carte(ID_MARTA))?.map((c) => c.casaId)).toEqual([casaN(1)]);
    expect(await carte(paolo?.id ?? "")).toEqual([]);
    await consegna();
    expect(await carte(ID_MARTA)).toEqual([]);
  });
});
