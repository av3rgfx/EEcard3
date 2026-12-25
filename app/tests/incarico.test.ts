import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI } from "../prova/via-dei-tigli";
import { schedaDiAccesso, type Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { laCoda } from "../src/lavoro/coda.server";
import { firmaIncarico, foglioDellIncarico, incaricoDellaCasa, salvaIncarico, type ModuloDellaFirma, type ModuloDellIncarico } from "../src/lavoro/incarico.server";
import { cosaMancaPerAttivare, DATI_DEL_CANONE, datiDelCanoneInParole, datiInParole, type Firmatario, percheSpento } from "../src/lavoro/incarico";
import { cambiaRappresentante } from "../src/lavoro/rappresentante.server";
import { ANNO, databaseVuoto } from "./aiuto";

// L'incarico di gestione al banco (pezzo 3, sessione 3a; PRODUCT.md §10.2 e §12, 21/12/2026; DESIGN.md, «Al banco»;
// scelte dell'agente A, C, D, J, K e M del ticket .scratch/in-agenzia-con-la-proprietaria/01-revisione-incarico-adesione.md):
// i dati, «Stampa l'incarico» spento con un dato mancante, «Firmato» per ogni firmatario (delega e rappresentante
// compresi), i dati bloccati dalla prima firma, due «Firmato» insieme, mai un'altra agenzia. La casa non si attiva
// ancora con l'ultima firma: l'attivazione arriva con la 3b. Solo dati inventati.

const OGGI = `${ANNO}-01-21`;
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_PAOLO = "00000000-0000-4000-8000-000000000302";
const ID_LUCA = "00000000-0000-4000-8000-000000000303";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_PRATELLO = "00000000-0000-4000-8000-000000000701";
const ID_PRATELLO_16 = "00000000-0000-4000-8000-000000000702";
const ID_GLICINI_8 = "00000000-0000-4000-8000-000000000703";
const ID_MIMOSE_2 = "00000000-0000-4000-8000-000000000704";
const ID_CILIEGI_3 = "00000000-0000-4000-8000-000000000705";
const ID_LONTANA_1 = "00000000-0000-4000-8000-000000000706";
const ID_PRATELLO_18 = "00000000-0000-4000-8000-000000000707";
const ID_GLICINI = "00000000-0000-4000-8000-000000000711";
const ID_MIMOSE = "00000000-0000-4000-8000-000000000712";
const ID_CILIEGI = "00000000-0000-4000-8000-000000000713";
const ID_GIULIA = "00000000-0000-4000-8000-000000000721";
const ID_ANDREA = "00000000-0000-4000-8000-000000000722";
const ID_RAPPR_GIULIA = "00000000-0000-4000-8000-000000000731";
const ID_RAPPR_ANDREA = "00000000-0000-4000-8000-000000000732";
const ID_RAPPR_GIULIA_MIMOSE = "00000000-0000-4000-8000-000000000733";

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

// I dati della storia 1: consegna entro 10 giorni, niente parziali, compenso trattenuto, l'inquilina paga in agenzia, il
// canone si consegna a Marta, che lo ritira in agenzia. Dalla sessione 6a, con la regola del compenso della storia 1 del
// pezzo 6: il 5% di canone e spese, IVA compresa.
const DATI_DI_MARTA: ModuloDellIncarico = {
  termine: "10",
  parziali: "no",
  compenso: "si",
  come: "percentuale-canone-e-spese",
  valore: "5",
  iva: "compresa",
  dove: "agenzia",
  indicata: `persona:${ID_MARTA}`,
  numero: "",
  preferenza: "agenzia",
};

const salvatoIl = async (casaId: string) => (await incaricoDellaCasa(prova.db, sara, casaId, OGGI))?.salvatoIl ?? "";
const firma = async (casaId: string, chi: Partial<ModuloDellaFirma> & { personaId: string }): Promise<ModuloDellaFirma> => ({
  societaId: "",
  deleghe: [],
  riportato: false,
  giorno: "",
  portatoDa: "",
  salvatoIl: await salvatoIl(casaId),
  ...chi,
});

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(
    `insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri');
     insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true);
     insert into casa (id, agenzia_id, via, civico, interno, comune) values
       ('${ID_PRATELLO}', '${ID_AGENZIA}', 'Via del Pratello', '12', '2', 'Bologna'),
       ('${ID_PRATELLO_16}', '${ID_AGENZIA}', 'Via del Pratello', '16', null, 'Bologna'),
       ('${ID_PRATELLO_18}', '${ID_AGENZIA}', 'Via del Pratello', '18', null, 'Bologna'),
       ('${ID_GLICINI_8}', '${ID_AGENZIA}', 'Via dei Glicini', '8', null, 'Bologna'),
       ('${ID_MIMOSE_2}', '${ID_AGENZIA}', 'Via delle Mimose', '2', null, 'Bologna'),
       ('${ID_CILIEGI_3}', '${ID_AGENZIA}', 'Via dei Ciliegi', '3', null, 'Bologna'),
       ('${ID_LONTANA_1}', '${ID_ALTRA_AGENZIA}', 'Via Lontana', '1', null, 'Modena');
     insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune) values
       ('${ID_GLICINI}', '${ID_AGENZIA}', 'Glicini Immobiliare S.r.l.', '01234565008', 'Via Riva di Reno', '40', 'Bologna'),
       ('${ID_MIMOSE}', '${ID_AGENZIA}', 'Mimose S.r.l.', '01234565016', 'Via delle Mimose', '1', 'Bologna'),
       ('${ID_CILIEGI}', '${ID_AGENZIA}', 'Ciliegi Servizi S.r.l.', '01234565024', 'Via dei Ciliegi', '2', 'Bologna');
     insert into persona (id, agenzia_id, nome, cognome) values
       ('${ID_GIULIA}', '${ID_AGENZIA}', 'Giulia', 'Neri'),
       ('${ID_ANDREA}', '${ID_AGENZIA}', 'Andrea', 'Conti');
     insert into rappresentante (id, societa_id, persona_id, agenzia_id, dal, al, documento, documento_del) values
       ('${ID_RAPPR_GIULIA}', '${ID_GLICINI}', '${ID_GIULIA}', '${ID_AGENZIA}', '2026-03-01', '${ANNO}-01-14', 'visura-camerale', '2026-03-01'),
       ('${ID_RAPPR_ANDREA}', '${ID_GLICINI}', '${ID_ANDREA}', '${ID_AGENZIA}', '${ANNO}-01-15', null, 'visura-camerale', '${ANNO}-01-18'),
       ('${ID_RAPPR_GIULIA_MIMOSE}', '${ID_MIMOSE}', '${ID_GIULIA}', '${ID_AGENZIA}', '2026-03-01', null, 'visura-camerale', '2026-03-01');
     -- Paolo aggiunto dopo Marta, come nella scheda: le righe di firma seguono quest'ordine.
     insert into proprieta (casa_id, persona_id, societa_id, agenzia_id, dal, regime_fiscale, creato_il) values
       ('${ID_PRATELLO}', '${ID_MARTA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now()),
       ('${ID_PRATELLO}', '${ID_PAOLO}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now() + interval '1 second'),
       ('${ID_PRATELLO_16}', '${ID_MARTA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now()),
       ('${ID_PRATELLO_16}', '${ID_PAOLO}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now() + interval '1 second'),
       ('${ID_PRATELLO_18}', '${ID_MARTA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now());
     insert into proprieta (casa_id, persona_id, societa_id, agenzia_id, dal, regime_fiscale) values
       ('${ID_GLICINI_8}', null, '${ID_GLICINI}', '${ID_AGENZIA}', '${ANNO}-01-18', 'societa'),
       ('${ID_MIMOSE_2}', null, '${ID_MIMOSE}', '${ID_AGENZIA}', '${ANNO}-01-18', 'societa'),
       ('${ID_CILIEGI_3}', null, '${ID_CILIEGI}', '${ID_AGENZIA}', '${ANNO}-01-18', 'societa');
     -- La locazione con i dati del canone: dalla sessione 4a servono per attivare la casa.
     insert into locazione (casa_id, agenzia_id, dal, giorno_di_scadenza, canone, oneri)
       select id, agenzia_id, '${ANNO}-02-01', 5, 85000, 6000 from casa where attiva_dal is null;`,
  );
  sara = await operatore(ID_SARA);
  paola = await operatore(ID_PAOLA);
});

afterAll(async () => {
  await prova.chiudi();
});

describe("i dati dell'incarico e «Stampa l'incarico» (scelte A e B)", () => {
  test("con un dato mancante i dati si salvano, ma il foglio non si stampa e non si firma", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO, { ...DATI_DI_MARTA, indicata: "" }, OGGI)).toEqual({ esito: "salvato" });
    const stato = await incaricoDellaCasa(prova.db, sara, ID_PRATELLO, OGGI);
    expect(stato?.versione).toBe(1);
    expect(stato?.mancano).toEqual(["indicata"]);
    // Il perché sotto «Stampa l'incarico» spento: uno o più dati, al singolare o al plurale.
    expect(percheSpento(stato?.mancano ?? [])).toBe("Manca a chi si consegna il canone: scrivilo e salva i dati.");
    expect(percheSpento(["parziali", "indicata"])).toBe("Mancano se si accettano pagamenti parziali e a chi si consegna il canone: scrivili e salva i dati.");
    expect(await foglioDellIncarico(prova.db, sara, ID_PRATELLO, {}, OGGI)).toEqual({ esito: "dati-mancanti", mancano: ["indicata"] });
    expect(await firmaIncarico(prova.db, sara, ID_PRATELLO, await firma(ID_PRATELLO, { personaId: ID_MARTA }), OGGI)).toEqual({
      esito: "dati-mancanti",
    });
    // Nemmeno scritta a mano nel database.
    const { rows } = await prova.pool.query<{ id: string }>(`select id from incarico where casa_id = '${ID_PRATELLO}'`);
    expect(
      await rifiutata(`insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
        values ('${rows[0]?.id ?? ""}', '${ID_AGENZIA}', '${ID_MARTA}', '${ID_MARTA}', '${OGGI}', 'banco', '${ID_SARA}')`),
    ).toBe("firma_valida");
    expect(await conta("firma_dell_incarico", `incarico_id in (select id from incarico where casa_id = '${ID_PRATELLO}')`)).toBe(0);
  });

  test("un valore che non è fra le scelte non si salva, e il modulo dice quale", async () => {
    expect(
      await salvaIncarico(prova.db, sara, ID_PRATELLO, { ...DATI_DI_MARTA, termine: "dieci", dove: "assegno", indicata: `persona:${ID_LUCA}` }, OGGI),
    ).toEqual({ esito: "errori", errori: { termine: "non-valido", dove: "non-valido", indicata: "non-valido" } });
    expect((await incaricoDellaCasa(prova.db, sara, ID_PRATELLO, OGGI))?.dati.termineGiorni).toBe(10);
  });

  test("con tutti i dati il foglio ha una riga di firma per ogni proprietario", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    const foglio = await foglioDellIncarico(prova.db, sara, ID_PRATELLO, {}, OGGI);
    expect(foglio.esito).toBe("foglio");
    if (foglio.esito !== "foglio") return;
    expect(foglio.righe.map((r) => r.nome)).toEqual(["Marta Ferri", "Paolo Gentile"]);
    expect(foglio.versione).toBe(1);
    expect((await incaricoDellaCasa(prova.db, sara, ID_PRATELLO, OGGI))?.preferenza).toBe("agenzia");
  });
});

// Pezzo 6, sessione 6a: il compenso si trattiene solo con la sua regola, scritta nell'incarico che si firma.
describe("la regola del compenso nell'incarico (sessione 6a)", () => {
  const dati = async () => (await incaricoDellaCasa(prova.db, sara, ID_PRATELLO, OGGI))?.dati;

  test("se il compenso si trattiene, senza la regola intera il foglio non si stampa e non si firma", async () => {
    for (const aMeta of [{ come: "", valore: "", iva: "" }, { valore: "" }, { iva: "" }]) {
      expect(await salvaIncarico(prova.db, sara, ID_PRATELLO, { ...DATI_DI_MARTA, ...aMeta }, OGGI)).toEqual({ esito: "salvato" });
      expect(await foglioDellIncarico(prova.db, sara, ID_PRATELLO, {}, OGGI)).toEqual({ esito: "dati-mancanti", mancano: ["regola"] });
      expect(await firmaIncarico(prova.db, sara, ID_PRATELLO, await firma(ID_PRATELLO, { personaId: ID_MARTA }), OGGI)).toEqual({ esito: "dati-mancanti" });
    }
    expect(percheSpento(["regola"])).toBe("Manca come si calcola il compenso di ƎE: scrivilo e salva i dati.");
    // Nemmeno scritta a mano nel database.
    expect(
      await rifiutata(`insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
        select id, agenzia_id, '${ID_MARTA}', '${ID_MARTA}', '${OGGI}', 'banco', '${ID_SARA}' from incarico where casa_id = '${ID_PRATELLO}'`),
    ).toBe("firma_valida");
  });

  test("un valore che non vuol dire niente non si salva, e il modulo dice quale", async () => {
    const salva = (cambia: Partial<ModuloDellIncarico>) => salvaIncarico(prova.db, sara, ID_PRATELLO, { ...DATI_DI_MARTA, ...cambia }, OGGI);
    expect(await salva({ valore: "105" })).toEqual({ esito: "errori", errori: { valore: "non-valido" } });
    expect(await salva({ come: "fisso", valore: "0" })).toEqual({ esito: "errori", errori: { valore: "non-valido" } });
    expect(await salva({ come: "" })).toEqual({ esito: "errori", errori: { come: "non-valido" } });
    expect(await salva({ iva: "esente" })).toEqual({ esito: "errori", errori: { iva: "non-valido" } });
  });

  test("la regola si salva con il compenso trattenuto, e solo con quello", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO, { ...DATI_DI_MARTA, come: "fisso", valore: "50,00", iva: "da-aggiungere" }, OGGI)).toEqual({ esito: "salvato" });
    expect((await dati())?.regola).toEqual({ come: "fisso", valore: 5000, iva: "da-aggiungere" });
    // Non trattenuto, o con il bonifico alla proprietà: ciò che resta scritto nel modulo non si salva e non dà errori.
    for (const senza of [{ compenso: "no", valore: "boh" }, { dove: "bonifico-proprietario", numero: "si" }]) {
      expect(await salvaIncarico(prova.db, sara, ID_PRATELLO, { ...DATI_DI_MARTA, ...senza }, OGGI)).toEqual({ esito: "salvato" });
      expect((await dati())?.regola).toEqual({ come: null, valore: null, iva: null });
      expect((await foglioDellIncarico(prova.db, sara, ID_PRATELLO, {}, OGGI)).esito).toBe("foglio");
    }
  });

  test("il database rifiuta una regola senza compenso trattenuto o fuori misura", async () => {
    const scrivi = (cosa: string) => rifiutata(`update incarico set ${cosa} where casa_id = '${ID_PRATELLO}'`);
    expect(await scrivi("dove_paga = 'agenzia', numero_visibile = null, termine_giorni = 10, compenso_trattenuto = false, compenso_come = 'fisso'")).toBe("incarico_regola_del_compenso");
    expect(await scrivi("dove_paga = 'agenzia', numero_visibile = null, compenso_trattenuto = true, compenso_come = 'percentuale-canone', compenso_valore = 10001")).toBe("incarico_regola_del_compenso");
    expect(await scrivi("dove_paga = 'agenzia', numero_visibile = null, compenso_trattenuto = true, compenso_valore = 500")).toBe("incarico_regola_del_compenso");
    expect(await scrivi("dove_paga = 'agenzia', numero_visibile = null, compenso_trattenuto = true, compenso_come = 'a-occhio'")).toBe("incarico_compenso_come");
  });

  test("sul foglio che si firma la regola è scritta, con la data da cui vale", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    const foglio = await foglioDellIncarico(prova.db, sara, ID_PRATELLO, {}, OGGI);
    if (foglio.esito !== "foglio") throw new Error(foglio.esito);
    const righe = Object.fromEntries(datiInParole(foglio.stato.dati, foglio.stato.firmatari, { sulFoglio: true }).map((r) => [r.etichetta, r.valore]));
    expect(righe["Compenso di ƎE"]).toBe("trattenuto dal canone: 5% di canone e spese, IVA compresa");
    expect(righe["Il compenso vale"]).toBe("dal giorno in cui firmano tutti, per i canoni non ancora consegnati");
  });
});

describe("«Firmato» e i dati bloccati dalla prima firma (scelte C e D)", () => {
  test("un foglio stampato prima di un cambio dei dati non si firma", async () => {
    const vecchio = await firma(ID_PRATELLO, { personaId: ID_MARTA });
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO, { ...DATI_DI_MARTA, termine: "15" }, OGGI)).toEqual({ esito: "salvato" });
    expect(await firmaIncarico(prova.db, sara, ID_PRATELLO, vecchio, OGGI)).toEqual({ esito: "dati-cambiati" });
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
  });

  test("chi non è proprietario non firma per sé", async () => {
    expect(await firmaIncarico(prova.db, sara, ID_PRATELLO, await firma(ID_PRATELLO, { personaId: ID_LUCA }), OGGI)).toEqual({
      esito: "non-proprietario",
    });
  });

  test("Marta firma: la firma resta con il giorno e la fonte, e il fatto va nel quaderno", async () => {
    expect(await firmaIncarico(prova.db, sara, ID_PRATELLO, await firma(ID_PRATELLO, { personaId: ID_MARTA }), OGGI)).toEqual({
      esito: "firmato",
      nuove: 1,
      attivata: false,
    });
    const stato = await incaricoDellaCasa(prova.db, sara, ID_PRATELLO, OGGI);
    expect(stato?.bloccato).toBe(true);
    expect(stato?.firmatari.map((f) => [f.tipo === "persona" ? f.nome : "", f.firma?.giorno ?? null, f.firma?.fonte ?? null])).toEqual([
      ["Marta Ferri", OGGI, "banco"],
      ["Paolo Gentile", null, null],
    ]);
    expect(await conta("fatto", `tipo = 'incarico-firmato' and casa_id = '${ID_PRATELLO}' and persona_id = '${ID_MARTA}' and firma_id is not null`)).toBe(1);
    // La casa resta non attiva: manca la firma di Paolo (l'adesione di Marta c'è già, sessione 3b).
    expect(await conta("casa", `id = '${ID_PRATELLO}' and attiva_dal is null`)).toBe(1);
  });

  test("la coda dice «manca la firma di Paolo Gentile», e in «Registrato oggi» c'è «Incarico firmato»", async () => {
    const coda = await laCoda(prova.db, sara);
    expect(coda.attivazioni.elenco.find((a) => a.id === ID_PRATELLO)?.manca).toBe("manca la firma di Paolo Gentile");
    expect(coda.registrati.find((r) => r.cosa === "Incarico firmato")?.dove).toBe("Via del Pratello 12, int. 2, Bologna");
  });

  test("dopo la prima firma i dati non cambiano più, nemmeno inviati a mano", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO, { ...DATI_DI_MARTA, termine: "15" }, OGGI)).toEqual({ esito: "bloccato" });
    expect(await rifiutata(`update incarico set termine_giorni = 15 where casa_id = '${ID_PRATELLO}'`)).toBe("incarico_bloccato_dalla_prima_firma");
    expect(await rifiutata(`update incarico set indicata_persona_id = '${ID_PAOLO}' where casa_id = '${ID_PRATELLO}'`)).toBe(
      "incarico_bloccato_dalla_prima_firma",
    );
    expect(await rifiutata(`delete from incarico where casa_id = '${ID_PRATELLO}'`)).toBe("incarico_bloccato_dalla_prima_firma");
    expect(await rifiutata(`update firma_dell_incarico set giorno = '${ANNO}-01-20'`)).toBe("firma_conservata");
    expect(await rifiutata(`delete from firma_dell_incarico`)).toBe("firma_conservata");
    expect((await incaricoDellaCasa(prova.db, sara, ID_PRATELLO, OGGI))?.dati.termineGiorni).toBe(10);
  });

  test("due «Firmato» di Paolo nello stesso istante danno una firma sola", async () => {
    const modulo = await firma(ID_PRATELLO, { personaId: ID_PAOLO });
    const esiti = await Promise.all([1, 2, 3].map(() => firmaIncarico(prova.db, sara, ID_PRATELLO, modulo, OGGI)));
    expect(esiti.filter((e) => e.esito === "firmato")).toHaveLength(1);
    expect(esiti.filter((e) => e.esito === "gia-firmato")).toHaveLength(2);
    expect(await conta("firma_dell_incarico", `per_persona_id = '${ID_PAOLO}' and incarico_id in (select id from incarico where casa_id = '${ID_PRATELLO}')`)).toBe(1);
    expect(await conta("fatto", `tipo = 'incarico-firmato' and persona_id = '${ID_PAOLO}'`)).toBe(1);
    // Con l'ultima firma, e l'adesione di Marta già firmata, la casa si attiva una volta sola (sessione 3b).
    expect(esiti.filter((e) => e.esito === "firmato")).toEqual([{ esito: "firmato", nuove: 1, attivata: true }]);
    expect((await laCoda(prova.db, sara)).attivazioni.elenco.find((a) => a.id === ID_PRATELLO)).toBeUndefined();
    expect(await conta("casa", `id = '${ID_PRATELLO}' and attiva_dal = '${OGGI}'`)).toBe(1);
    expect(await conta("fatto", `tipo = 'casa-attivata' and casa_id = '${ID_PRATELLO}'`)).toBe(1);
  });
});

describe("Marta firma anche per Paolo con la delega scritta (proposta 1)", () => {
  test("la delega va controllata, con la data, e non dopo la firma", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO_16, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    const senza = await firma(ID_PRATELLO_16, { personaId: ID_MARTA, deleghe: [{ personaId: ID_PAOLO, del: `18/01/${ANNO}`, controllata: false }] });
    expect(await firmaIncarico(prova.db, sara, ID_PRATELLO_16, senza, OGGI)).toEqual({ esito: "errori", errori: { delega: "non-controllata" } });
    const dopo = await firma(ID_PRATELLO_16, { personaId: ID_MARTA, deleghe: [{ personaId: ID_PAOLO, del: `22/01/${ANNO}`, controllata: true }] });
    expect(await firmaIncarico(prova.db, sara, ID_PRATELLO_16, dopo, OGGI)).toEqual({ esito: "errori", errori: { delega: "dopo-la-firma" } });
    // Luca non è un proprietario: nessuna delega per lui.
    const diLuca = await firma(ID_PRATELLO_16, { personaId: ID_MARTA, deleghe: [{ personaId: ID_LUCA, del: `18/01/${ANNO}`, controllata: true }] });
    expect(await firmaIncarico(prova.db, sara, ID_PRATELLO_16, diLuca, OGGI)).toEqual({ esito: "non-proprietario" });
    expect(await conta("firma_dell_incarico", `incarico_id in (select id from incarico where casa_id = '${ID_PRATELLO_16}')`)).toBe(0);
  });

  test("il foglio stampato prima della firma scrive già la delega", async () => {
    const conDelega = { da: ID_MARTA, deleghe: [{ personaId: ID_PAOLO, del: `18/01/${ANNO}` }] };
    const foglio = await foglioDellIncarico(prova.db, sara, ID_PRATELLO_16, conDelega, OGGI);
    expect(foglio.esito === "foglio" ? foglio.righe.map((r) => r.nome) : []).toEqual([
      "Marta Ferri",
      `Paolo Gentile, per delega a Marta Ferri del 18/01/${ANNO}`,
    ]);
    expect(await foglioDellIncarico(prova.db, paola, ID_PRATELLO_16, conDelega, OGGI)).toEqual({ esito: "non-trovata" });
  });
  test("con la delega la firma di Marta vale per tutti e due, in un passo", async () => {
    const modulo = await firma(ID_PRATELLO_16, { personaId: ID_MARTA, deleghe: [{ personaId: ID_PAOLO, del: `18/01/${ANNO}`, controllata: true }] });
    expect(await firmaIncarico(prova.db, sara, ID_PRATELLO_16, modulo, OGGI)).toEqual({ esito: "firmato", nuove: 2, attivata: true });
    const stato = await incaricoDellaCasa(prova.db, sara, ID_PRATELLO_16, OGGI);
    expect(stato?.firmatari.map((f) => [f.firma?.firmataDa ?? null, f.firma?.delegaDel ?? null])).toEqual([
      ["Marta Ferri", null],
      ["Marta Ferri", `${ANNO}-01-18`],
    ]);
    expect(await conta("fatto", `tipo = 'incarico-firmato' and casa_id = '${ID_PRATELLO_16}'`)).toBe(2);
    const foglio = await foglioDellIncarico(prova.db, sara, ID_PRATELLO_16, {}, OGGI);
    expect(foglio.esito === "foglio" ? foglio.righe.map((r) => r.nome) : []).toEqual([
      "Marta Ferri",
      `Paolo Gentile, per delega a Marta Ferri del 18/01/${ANNO}`,
    ]);
  });

});

describe("per una società firma solo il rappresentante di oggi (proposta 2, scelta M)", () => {
  const DATI_DELLA_GLICINI: ModuloDellIncarico = {
    termine: "10",
    parziali: "no",
    compenso: "si",
    come: "fisso",
    valore: "50,00",
    iva: "da-aggiungere",
    dove: "bonifico-ee",
    indicata: `societa:${ID_GLICINI}`,
    numero: "",
    preferenza: "bonifico",
  };

  test("il foglio è intestato alla società, con la partita IVA e «rappresentata da Andrea Conti»", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_GLICINI_8, DATI_DELLA_GLICINI, OGGI)).toEqual({ esito: "salvato" });
    const foglio = await foglioDellIncarico(prova.db, sara, ID_GLICINI_8, {}, OGGI);
    expect(foglio.esito === "foglio" ? foglio.righe.map((r) => r.nome) : []).toEqual([
      "Glicini Immobiliare S.r.l., P. IVA 01234565008, rappresentata da Andrea Conti",
    ]);
  });

  test("Giulia Neri, che non la rappresenta più, non firma, nemmeno scritta a mano nel database", async () => {
    const diGiulia = await firma(ID_GLICINI_8, { personaId: ID_GIULIA, societaId: ID_GLICINI });
    expect(await firmaIncarico(prova.db, sara, ID_GLICINI_8, diGiulia, OGGI)).toEqual({ esito: "non-rappresenta" });
    // Marta non la rappresenta mai.
    expect(await firmaIncarico(prova.db, sara, ID_GLICINI_8, await firma(ID_GLICINI_8, { personaId: ID_MARTA, societaId: ID_GLICINI }), OGGI)).toEqual({
      esito: "non-rappresenta",
    });
    // Andrea, con un foglio firmato il 14 gennaio, quando non la rappresentava ancora.
    const primaDiAndrea = await firma(ID_GLICINI_8, { personaId: ID_ANDREA, societaId: ID_GLICINI, riportato: true, giorno: `14/01/${ANNO}` });
    expect(await firmaIncarico(prova.db, sara, ID_GLICINI_8, primaDiAndrea, OGGI)).toEqual({ esito: "non-rappresenta" });
    const { rows } = await prova.pool.query<{ id: string }>(`select id from incarico where casa_id = '${ID_GLICINI_8}'`);
    expect(
      await rifiutata(`insert into firma_dell_incarico (incarico_id, agenzia_id, per_societa_id, firmata_da_persona_id, rappresentante_id, giorno, fonte, da_lavoro_id)
        values ('${rows[0]?.id ?? ""}', '${ID_AGENZIA}', '${ID_GLICINI}', '${ID_GIULIA}', '${ID_RAPPR_GIULIA}', '${OGGI}', 'banco', '${ID_SARA}')`),
    ).toBe("firma_del_rappresentante_di_quel_giorno");
    expect(await conta("firma_dell_incarico", `per_societa_id = '${ID_GLICINI}'`)).toBe(0);
  });

  test("Andrea firma per la società: la firma e il fatto sono della società", async () => {
    const diAndrea = await firma(ID_GLICINI_8, { personaId: ID_ANDREA, societaId: ID_GLICINI });
    expect(await firmaIncarico(prova.db, sara, ID_GLICINI_8, diAndrea, OGGI)).toEqual({ esito: "firmato", nuove: 1, attivata: false });
    expect(await conta("firma_dell_incarico", `per_societa_id = '${ID_GLICINI}' and firmata_da_persona_id = '${ID_ANDREA}' and rappresentante_id = '${ID_RAPPR_ANDREA}'`)).toBe(1);
    expect(await conta("fatto", `tipo = 'incarico-firmato' and societa_id = '${ID_GLICINI}' and persona_id is null`)).toBe(1);
  });

  test("una società senza rappresentante oggi non firma, e la scheda lo sa", async () => {
    await salvaIncarico(prova.db, sara, ID_CILIEGI_3, { ...DATI_DELLA_GLICINI, indicata: `societa:${ID_CILIEGI}` }, OGGI);
    const stato = await incaricoDellaCasa(prova.db, sara, ID_CILIEGI_3, OGGI);
    const ciliegi = stato?.firmatari[0];
    expect(ciliegi?.tipo === "societa" ? ciliegi.rappresentante : "persona").toBeNull();
    expect(
      await firmaIncarico(prova.db, sara, ID_CILIEGI_3, await firma(ID_CILIEGI_3, { personaId: ID_ANDREA, societaId: ID_CILIEGI }), OGGI),
    ).toEqual({ esito: "non-rappresenta" });
  });

  test("il cambio di rappresentante nello stesso istante della firma: o l'uno o l'altra, mai una firma fuori dalla rappresentanza", async () => {
    await salvaIncarico(prova.db, sara, ID_MIMOSE_2, { ...DATI_DELLA_GLICINI, indicata: `societa:${ID_MIMOSE}` }, OGGI);
    const diGiulia = await firma(ID_MIMOSE_2, { personaId: ID_GIULIA, societaId: ID_MIMOSE });
    const [cambio, firmata] = await Promise.all([
      cambiaRappresentante(
        prova.db,
        sara,
        ID_MIMOSE,
        { chi: { personaId: ID_ANDREA }, dal: `15/01/${ANNO}`, documento: "visura-camerale", nota: "", documentoDel: `18/01/${ANNO}` },
        OGGI,
      ),
      firmaIncarico(prova.db, sara, ID_MIMOSE_2, diGiulia, OGGI),
    ]);
    // Uno dei due passa e l'altro no.
    expect([cambio.esito === "salvato", firmata.esito === "firmato"].filter(Boolean)).toHaveLength(1);
    // Nessuna firma fuori dalla rappresentanza con cui è stata fatta.
    expect(
      await conta(
        "firma_dell_incarico f join rappresentante r on r.id = f.rappresentante_id",
        "not (daterange(r.dal, r.al, '[]') @> f.giorno)",
      ),
    ).toBe(0);
    // Il secondo tentativo finisce come il primo, in qualunque ordine: se la firma è passata, il cambio dice perché no.
    if (firmata.esito === "firmato") {
      expect(cambio).toEqual({ esito: "errori", errori: { dal: "prima-di-una-firma" }, firma: { nome: "Giulia Neri", giorno: OGGI, cosa: "incarico" } });
    } else {
      expect(firmata).toEqual({ esito: "non-rappresenta" });
    }
  });

  // Revisione OCR della 3a: il cambio rifiutato per la firma lasciava nata la persona nuova, contro la regola «la persona
  // nuova nasce solo quando il cambio si salva» (rappresentante.server.ts).
  test("un cambio rifiutato per una firma già fatta non fa nascere la persona nuova", async () => {
    const ID_TULIPANI = "00000000-0000-4000-8000-000000000714";
    const ID_TULIPANI_5 = "00000000-0000-4000-8000-000000000708";
    const ID_NUOVA = "00000000-0000-4000-8000-000000000741";
    await prova.pool.query(
      `insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune) values
         ('${ID_TULIPANI}', '${ID_AGENZIA}', 'Tulipani S.r.l.', '01234565032', 'Via dei Tulipani', '1', 'Bologna');
       insert into casa (id, agenzia_id, via, civico, comune) values ('${ID_TULIPANI_5}', '${ID_AGENZIA}', 'Via dei Tulipani', '5', 'Bologna');
       insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) values ('${ID_TULIPANI_5}', '${ID_TULIPANI}', '${ID_AGENZIA}', '${ANNO}-01-18', 'societa');
       insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del)
         values ('${ID_TULIPANI}', '${ID_GIULIA}', '${ID_AGENZIA}', '2026-03-01', 'visura-camerale', '2026-03-01');`,
    );
    await salvaIncarico(prova.db, sara, ID_TULIPANI_5, { ...DATI_DELLA_GLICINI, indicata: `societa:${ID_TULIPANI}` }, OGGI);
    const diGiulia = await firma(ID_TULIPANI_5, { personaId: ID_GIULIA, societaId: ID_TULIPANI });
    expect(await firmaIncarico(prova.db, sara, ID_TULIPANI_5, diGiulia, OGGI)).toEqual({ esito: "firmato", nuove: 1, attivata: false });
    const cambio = await cambiaRappresentante(
      prova.db,
      sara,
      ID_TULIPANI,
      { chi: { nuova: { id: ID_NUOVA, nome: "Luca", cognome: "Verdi", altra: true } }, dal: `21/01/${ANNO}`, documento: "visura-camerale", nota: "", documentoDel: `21/01/${ANNO}` },
      OGGI,
    );
    expect(cambio).toEqual({ esito: "errori", errori: { dal: "prima-di-una-firma" }, firma: { nome: "Giulia Neri", giorno: OGGI, cosa: "incarico" } });
    expect(await conta("persona", `id = '${ID_NUOVA}'`)).toBe(0);
  });
});

// Coda e conferme al banco (scelta K del pezzo 3; dalla sessione 4a anche i dati del canone: uno solo con il suo nome, di
// più «i dati del canone»). La scheda e «Da chiudere» li nominano tutti (l'ultima prova qui sotto).
describe("cosa manca per attivare la casa, in parole", () => {
  const firmatario = (nome: string, conFirma: boolean, conAdesione: boolean) =>
    ({ tipo: "persona", personaId: nome, nome, forma: null, firma: conFirma ? {} : null, adesione: conAdesione ? {} : null }) as Firmatario;
  const nessuno = [firmatario("Marta Ferri", false, false), firmatario("Paolo Gentile", false, false)];
  const soloMarta = [firmatario("Marta Ferri", true, true), firmatario("Paolo Gentile", false, false)];
  const tutti = [firmatario("Marta Ferri", true, true), firmatario("Paolo Gentile", true, false)];
  const TUTTI_I_DATI = [...DATI_DEL_CANONE];
  test.each([
    ["appena creata, con tutti i dati", [], [], "mancano incarico e adesione"],
    ["appena creata", [], TUTTI_I_DATI, "mancano incarico, adesione e dati del canone"],
    ["nessuno ha firmato, senza il giorno", nessuno, ["giornoDiScadenza"], "mancano incarico, adesione e giorno entro cui si paga"],
    ["una firma su due", soloMarta, [], "manca la firma di Paolo Gentile"],
    ["una firma su due, senza il giorno", soloMarta, ["giornoDiScadenza"], "mancano la firma di Paolo Gentile e il giorno entro cui si paga"],
    ["una firma su due, senza canone e oneri", soloMarta, ["canone", "oneri"], "mancano la firma di Paolo Gentile e i dati del canone"],
    ["tutti, senza il giorno", tutti, ["giornoDiScadenza"], "manca il giorno entro cui si paga"],
    ["tutti, senza la decorrenza", tutti, ["decorrenza"], "manca la decorrenza"],
    ["tutti, senza il canone", tutti, ["canone"], "manca il canone"],
    ["tutti, senza gli oneri", tutti, ["oneri"], "mancano gli oneri accessori"],
    ["tutti, senza dati", tutti, TUTTI_I_DATI, "mancano i dati del canone"],
    ["firme sì, adesione e giorno no", [firmatario("Marta Ferri", true, false)], ["giornoDiScadenza"], "mancano l'adesione della proprietà e il giorno entro cui si paga"],
    ["adesione sì, incarico e dati no", [firmatario("Marta Ferri", false, true)], TUTTI_I_DATI, "mancano l'incarico di gestione e i dati del canone"],
    ["tutto", tutti, [], "non manca niente"],
  ] as const)("%s", (_, firmatari, datiMancanti, parole) => {
    expect(cosaMancaPerAttivare(firmatari, datiMancanti)).toBe(parole);
  });

  // La scheda e «Da chiudere» li dicono tutti per nome.
  test.each([
    [["giornoDiScadenza"], "manca il giorno entro cui si paga"],
    [["oneri"], "mancano gli oneri accessori"],
    [["canone", "oneri"], "mancano il canone e gli oneri accessori"],
    [TUTTI_I_DATI, "mancano la decorrenza, il canone, gli oneri accessori e il giorno entro cui si paga"],
  ] as const)("i dati del canone che mancano: %j", (datiMancanti, parole) => {
    expect(datiDelCanoneInParole(datiMancanti)).toBe(parole);
    // Con una firma o l'adesione ancora da fare: «mancano anche …».
    expect(datiDelCanoneInParole(datiMancanti, true)).toBe(parole.replace(/^manca(no)?/, "$& anche"));
  });
});

describe("mai fuori dall'agenzia e mai su una casa attiva", () => {
  test("l'operatrice di un'altra agenzia non legge, non salva e non firma", async () => {
    expect(await incaricoDellaCasa(prova.db, paola, ID_PRATELLO, OGGI)).toBeNull();
    expect(await salvaIncarico(prova.db, paola, ID_PRATELLO_16, DATI_DI_MARTA, OGGI)).toEqual({ esito: "non-trovata" });
    expect(await firmaIncarico(prova.db, paola, ID_PRATELLO, await firma(ID_PRATELLO, { personaId: ID_PAOLO }), OGGI)).toEqual({
      esito: "non-trovata",
    });
    expect(await foglioDellIncarico(prova.db, paola, ID_PRATELLO, {}, OGGI)).toEqual({ esito: "non-trovata" });
    // E Sara non tocca la casa dell'altra agenzia.
    expect(await salvaIncarico(prova.db, sara, ID_LONTANA_1, DATI_DI_MARTA, OGGI)).toEqual({ esito: "non-trovata" });
    expect(await conta("incarico", `casa_id = '${ID_LONTANA_1}'`)).toBe(0);
    // Il database non lega una firma a un incarico di un'altra agenzia, anche quando tutto il resto torna.
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO_18, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    const { rows } = await prova.pool.query<{ id: string }>(`select id from incarico where casa_id = '${ID_PRATELLO_18}'`);
    expect(
      await rifiutata(`insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
        values ('${rows[0]?.id ?? ""}', '${ID_ALTRA_AGENZIA}', '${ID_MARTA}', '${ID_MARTA}', '${OGGI}', 'banco', '${ID_PAOLA}')`),
    ).toMatch(/della_stessa_agenzia/);
  });

  test("una casa già attiva non si cambia da qui: incarico e firme arrivano con i cambi di una casa attiva (17-bis)", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_TIGLI, DATI_DI_MARTA, OGGI)).toEqual({ esito: "casa-attiva" });
    expect(await firmaIncarico(prova.db, sara, ID_TIGLI, await firma(ID_TIGLI, { personaId: ID_MARTA }), OGGI)).toEqual({ esito: "casa-attiva" });
  });
});

describe("«Da chiudere con …» nella pagina della persona (scelta J)", () => {
  test("Andrea ha la casa della Glicini nel gruppo della società; Giulia no", async () => {
    const andrea = await schedaDiAccesso(prova.db, sara, ID_ANDREA, { oggi: OGGI });
    expect(andrea?.alBanco.find((c) => c.casaId === ID_GLICINI_8)?.perLaSocieta?.ragioneSociale).toBe("Glicini Immobiliare S.r.l.");
    const giulia = await schedaDiAccesso(prova.db, sara, ID_GIULIA, { oggi: OGGI });
    expect(giulia?.alBanco.some((c) => c.indirizzo === "Via dei Glicini 8, Bologna")).toBe(false);
  });

  test("Marta ha le case da attivare e quelle attivate oggi, non Via dei Tigli 14, già attiva", async () => {
    const marta = await schedaDiAccesso(prova.db, sara, ID_MARTA, { oggi: OGGI });
    expect(marta?.alBanco.map((c) => [c.indirizzo, c.attiva])).toEqual([
      ["Via del Pratello 12, int. 2, Bologna", true],
      ["Via del Pratello 16, Bologna", true],
      ["Via del Pratello 18, Bologna", false],
    ]);
  });
});
