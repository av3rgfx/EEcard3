import type pg from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI } from "../prova/via-dei-tigli";
import { schedaDiAccesso, type Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { consegnaInformativa, firmaAdesione, foglioDellAdesione } from "../src/lavoro/adesione.server";
import { aggiungiAllaCasa, salvaLocazione, schedaDellaCasa } from "../src/lavoro/case.server";
import { laCoda } from "../src/lavoro/coda.server";
import { DATI_DEL_CANONE } from "../src/lavoro/incarico";
import { firmaIncarico, incaricoDellaCasa, salvaIncarico, type ModuloDellaFirma, type ModuloDellIncarico } from "../src/lavoro/incarico.server";
import { cambiaRappresentante } from "../src/lavoro/rappresentante.server";
import { paginaDellaSocieta } from "../src/lavoro/societa.server";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { ANNO, databaseVuoto } from "./aiuto";

// Adesione, informativa e attivazione al banco (pezzo 3, sessione 3b; PRODUCT.md §10.2, punto 3, §10.5 e §12,
// 21/12/2026; DESIGN.md, «Al banco»; scelte dell'agente B, E, F, G, I e K del ticket
// .scratch/in-agenzia-con-la-proprietaria/01-revisione-incarico-adesione.md): un'adesione per persona, o società, e per
// ruolo; l'informativa una volta per persona; la casa si attiva nella stessa transazione dell'ultima cosa che manca
// (una firma, l'adesione o, dalla sessione 4a, un dato del canone), con la casa bloccata, e mai con un proprietario che non ha firmato. Solo dati inventati.

const OGGI = `${ANNO}-01-21`;
const DOMANI = `${ANNO}-01-22`;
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
const ID_LONTANA_1 = "00000000-0000-4000-8000-000000000706";
const ID_PRATELLO_18 = "00000000-0000-4000-8000-000000000707";
const ID_PRATELLO_20 = "00000000-0000-4000-8000-000000000708";
const ID_SAVENA_5 = "00000000-0000-4000-8000-000000000709";
const ID_BELLE_ARTI_3 = "00000000-0000-4000-8000-000000000710";
const ID_CASTIGLIONE_7 = "00000000-0000-4000-8000-000000000714";
const ID_GLICINI = "00000000-0000-4000-8000-000000000711";
const ID_MIMOSE = "00000000-0000-4000-8000-000000000712";
const ID_GIULIA = "00000000-0000-4000-8000-000000000721";
const ID_ANDREA = "00000000-0000-4000-8000-000000000722";
const ID_CHIARA = "00000000-0000-4000-8000-000000000723";
const ID_ESTERNA = "00000000-0000-4000-8000-000000000724";
const ID_ROBERTA = "00000000-0000-4000-8000-000000000725";
const ID_RAPPR_GIULIA = "00000000-0000-4000-8000-000000000731";
const ID_RAPPR_ANDREA = "00000000-0000-4000-8000-000000000732";
const ID_RAPPR_GIULIA_MIMOSE = "00000000-0000-4000-8000-000000000733";
const CASE_DELLA_PROVA = [ID_PRATELLO, ID_PRATELLO_16, ID_PRATELLO_18, ID_PRATELLO_20, ID_GLICINI_8, ID_MIMOSE_2, ID_SAVENA_5, ID_BELLE_ARTI_3, ID_CASTIGLIONE_7];
// Le case delle prove sui dati del canone (sessione 4a), che nascono senza, o senza il giorno.
const ID_SAN_FELICE_9 = "00000000-0000-4000-8000-000000000761";
const ID_SAN_FELICE_11 = "00000000-0000-4000-8000-000000000762";
const ID_SAN_FELICE_13 = "00000000-0000-4000-8000-000000000763";
const ID_SAN_FELICE_15 = "00000000-0000-4000-8000-000000000764";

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
const DATI_DELLA_SOCIETA = (societaId: string): ModuloDellIncarico => ({ ...DATI_DI_MARTA, dove: "bonifico-ee", indicata: `societa:${societaId}`, preferenza: "bonifico" });

const firma = async (casaId: string, chi: Partial<ModuloDellaFirma> & { personaId: string }): Promise<ModuloDellaFirma> => ({
  societaId: "",
  deleghe: [],
  riportato: false,
  giorno: "",
  portatoDa: "",
  salvatoIl: (await incaricoDellaCasa(prova.db, sara, casaId, OGGI))?.salvatoIl ?? "",
  ...chi,
});
const aderisce = (casaId: string, personaId: string, societaId = "", chi = sara) =>
  firmaAdesione(prova.db, chi, casaId, { personaId, societaId }, OGGI);
const attivaDal = async (casaId: string) =>
  (await prova.pool.query<{ giorno: string | null }>("select attiva_dal::text as giorno from casa where id = $1", [casaId])).rows[0]?.giorno ?? null;

// Le case attive della prova con un proprietario di oggi che non ha firmato la versione in vigore dell'incarico, né lui
// né un altro per delega: devono essere sempre zero.
const attiveConUnaFirmaMancante = () =>
  conta(
    "casa c join proprieta p on p.casa_id = c.id and (p.al is null or p.al >= c.attiva_dal)",
    `c.attiva_dal is not null and c.id in (${CASE_DELLA_PROVA.map((id) => `'${id}'`).join(", ")})
      and not exists (
        select 1 from firma_dell_incarico f join incarico i on i.id = f.incarico_id
        where i.casa_id = c.id and i.versione = (select max(x.versione) from incarico x where x.casa_id = c.id)
          and (f.per_persona_id = p.persona_id or f.per_societa_id = p.societa_id))`,
  );

// Aspetta che una richiesta sia ferma ad aspettare un blocco nel database (al più un secondo): così il secondo passo di
// una prova «nello stesso istante» parte davvero mentre il primo tiene la casa.
async function qualcunoAspetta() {
  for (let i = 0; i < 20; i++) {
    const { rows } = await prova.pool.query<{ n: string }>(
      "select count(*) as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'",
    );
    if (Number(rows[0]?.n) > 0) return true;
    await new Promise((fatto) => setTimeout(fatto, 50));
  }
  return false;
}

async function inUnaTransazioneAperta(passi: (client: pg.PoolClient) => Promise<void>, intanto: () => Promise<unknown>) {
  const client = await prova.pool.connect();
  try {
    await client.query("begin");
    await passi(client);
    const risposta = intanto();
    await qualcunoAspetta();
    await client.query("commit");
    return await risposta;
  } finally {
    client.release();
  }
}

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
       ('${ID_PRATELLO_20}', '${ID_AGENZIA}', 'Via del Pratello', '20', null, 'Bologna'),
       ('${ID_GLICINI_8}', '${ID_AGENZIA}', 'Via dei Glicini', '8', null, 'Bologna'),
       ('${ID_MIMOSE_2}', '${ID_AGENZIA}', 'Via delle Mimose', '2', null, 'Bologna'),
       ('${ID_SAVENA_5}', '${ID_AGENZIA}', 'Via Savena', '5', null, 'Bologna'),
       ('${ID_BELLE_ARTI_3}', '${ID_AGENZIA}', 'Via delle Belle Arti', '3', null, 'Bologna'),
       ('${ID_CASTIGLIONE_7}', '${ID_AGENZIA}', 'Via Castiglione', '7', null, 'Bologna'),
       ('${ID_LONTANA_1}', '${ID_ALTRA_AGENZIA}', 'Via Lontana', '1', null, 'Modena');
     insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune) values
       ('${ID_GLICINI}', '${ID_AGENZIA}', 'Glicini Immobiliare S.r.l.', '01234565008', 'Via Riva di Reno', '40', 'Bologna'),
       ('${ID_MIMOSE}', '${ID_AGENZIA}', 'Mimose S.r.l.', '01234565016', 'Via delle Mimose', '1', 'Bologna');
     insert into persona (id, agenzia_id, nome, cognome) values
       ('${ID_GIULIA}', '${ID_AGENZIA}', 'Giulia', 'Neri'),
       ('${ID_ANDREA}', '${ID_AGENZIA}', 'Andrea', 'Conti'),
       ('${ID_CHIARA}', '${ID_AGENZIA}', 'Chiara', 'Esposito'),
       ('${ID_ROBERTA}', '${ID_AGENZIA}', 'Roberta', 'Sala'),
       ('${ID_ESTERNA}', '${ID_ALTRA_AGENZIA}', 'Elisa', 'Moro');
     insert into account (tipo, persona_id, email, email_verificata, cellulare, cellulare_verificato)
       values ('cliente', '${ID_ROBERTA}', 'roberta-sala@cellulare.invalid', false, '+393475550199', true);
     insert into rappresentante (id, societa_id, persona_id, agenzia_id, dal, al, documento, documento_del) values
       ('${ID_RAPPR_GIULIA}', '${ID_GLICINI}', '${ID_GIULIA}', '${ID_AGENZIA}', '2026-03-01', '${ANNO}-01-14', 'visura-camerale', '2026-03-01'),
       ('${ID_RAPPR_ANDREA}', '${ID_GLICINI}', '${ID_ANDREA}', '${ID_AGENZIA}', '${ANNO}-01-15', null, 'visura-camerale', '${ANNO}-01-18'),
       ('${ID_RAPPR_GIULIA_MIMOSE}', '${ID_MIMOSE}', '${ID_GIULIA}', '${ID_AGENZIA}', '2026-03-01', null, 'visura-camerale', '2026-03-01');
     insert into proprieta (casa_id, persona_id, societa_id, agenzia_id, dal, regime_fiscale, creato_il) values
       ('${ID_PRATELLO}', '${ID_MARTA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now()),
       ('${ID_PRATELLO}', '${ID_PAOLO}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now() + interval '1 second'),
       ('${ID_PRATELLO_16}', '${ID_MARTA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now()),
       ('${ID_PRATELLO_16}', '${ID_PAOLO}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now() + interval '1 second'),
       ('${ID_PRATELLO_18}', '${ID_MARTA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now()),
       ('${ID_PRATELLO_20}', '${ID_MARTA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now()),
       ('${ID_SAVENA_5}', '${ID_CHIARA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now()),
       ('${ID_BELLE_ARTI_3}', '${ID_LUCA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now()),
       ('${ID_CASTIGLIONE_7}', '${ID_ROBERTA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare', now()),
       ('${ID_LONTANA_1}', '${ID_ESTERNA}', null, '${ID_ALTRA_AGENZIA}', '${ANNO}-01-18', 'cedolare', now());
     insert into proprieta (casa_id, persona_id, societa_id, agenzia_id, dal, regime_fiscale) values
       ('${ID_GLICINI_8}', null, '${ID_GLICINI}', '${ID_AGENZIA}', '${ANNO}-01-18', 'societa'),
       ('${ID_MIMOSE_2}', null, '${ID_MIMOSE}', '${ID_AGENZIA}', '${ANNO}-01-18', 'societa');
     -- La locazione con i dati del canone: dalla sessione 4a servono per attivare la casa.
     insert into locazione (casa_id, agenzia_id, dal, giorno_di_scadenza, canone, oneri)
       select id, agenzia_id, '${ANNO}-02-01', 5, 85000, 6000 from casa where id in (${CASE_DELLA_PROVA.map((id) => `'${id}'`).join(", ")});`,
  );
  sara = await operatore(ID_SARA);
  paola = await operatore(ID_PAOLA);
  svuotaMessaggiFinti();
});

afterAll(async () => {
  await prova.chiudi();
});

describe("Via del Pratello 12 si attiva con l'ultima firma (storia 1; scelta E)", () => {
  test("Marta ha già l'adesione da proprietaria di Via dei Tigli 14, e l'informativa: valgono anche qui", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    const stato = await incaricoDellaCasa(prova.db, sara, ID_PRATELLO, OGGI);
    expect(stato?.firmatari.map((f) => f.adesione?.giorno ?? null)).toEqual(["2016-03-01", "2016-03-01"]);
    const marta = await schedaDiAccesso(prova.db, sara, ID_MARTA, { oggi: OGGI });
    expect(marta?.informativa).toBe("2016-03-01");
    expect(marta?.alBanco.find((c) => c.casaId === ID_PRATELLO)?.stato.firmatari.map((f) => f.adesione?.giorno ?? null)).toEqual(["2016-03-01", "2016-03-01"]);
    // Con l'adesione già firmata manca solo l'incarico.
    expect((await laCoda(prova.db, sara)).attivazioni.elenco.find((a) => a.id === ID_PRATELLO)?.manca).toBe("manca l'incarico di gestione");
  });

  test("il database non attiva a mano una casa con un proprietario che non ha firmato", async () => {
    expect(await firmaIncarico(prova.db, sara, ID_PRATELLO, await firma(ID_PRATELLO, { personaId: ID_MARTA }), OGGI)).toEqual({
      esito: "firmato",
      nuove: 1,
      attivata: false,
    });
    expect(await attivaDal(ID_PRATELLO)).toBeNull();
    expect(await rifiutata(`update casa set attiva_dal = '${OGGI}' where id = '${ID_PRATELLO}'`)).toBe("casa_attivata_con_firme_e_adesione");
    // Nemmeno una casa senza incarico.
    expect(await rifiutata(`update casa set attiva_dal = '${OGGI}' where id = '${ID_PRATELLO_20}'`)).toBe("casa_attivata_con_firme_e_adesione");
    expect((await laCoda(prova.db, sara)).attivazioni.elenco.find((a) => a.id === ID_PRATELLO)?.manca).toBe("manca la firma di Paolo Gentile");
  });

  test("Paolo firma: la casa si attiva da oggi nella stessa transazione, esce dalla coda e «Casa attivata» va nel quaderno", async () => {
    expect(await firmaIncarico(prova.db, sara, ID_PRATELLO, await firma(ID_PRATELLO, { personaId: ID_PAOLO }), OGGI)).toEqual({
      esito: "firmato",
      nuove: 1,
      attivata: true,
    });
    expect(await attivaDal(ID_PRATELLO)).toBe(OGGI);
    expect(await conta("fatto", `tipo = 'casa-attivata' and voce = 'incarico-di-gestione' and casa_id = '${ID_PRATELLO}'`)).toBe(1);
    const coda = await laCoda(prova.db, sara);
    expect(coda.attivazioni.elenco.find((a) => a.id === ID_PRATELLO)).toBeUndefined();
    expect(coda.registrati.filter((r) => r.dove === "Via del Pratello 12, int. 2, Bologna").map((r) => r.cosa)).toEqual(
      expect.arrayContaining(["Incarico firmato", "Casa attivata"]),
    );
    // «Da chiudere» resta per oggi, con la casa attiva (la visita continua con informativa e accesso); domani non c'è più.
    expect((await schedaDiAccesso(prova.db, sara, ID_MARTA, { oggi: OGGI }))?.alBanco.find((c) => c.casaId === ID_PRATELLO)?.attiva).toBe(true);
    expect((await schedaDiAccesso(prova.db, sara, ID_MARTA, { oggi: DOMANI }))?.alBanco.find((c) => c.casaId === ID_PRATELLO)).toBeUndefined();
    // Un secondo «Firmato» (un doppio tocco) trova la firma già fatta e non scrive un secondo fatto; la casa attiva non
    // prende altre adesioni da qui.
    expect(await firmaIncarico(prova.db, sara, ID_PRATELLO, await firma(ID_PRATELLO, { personaId: ID_PAOLO }), OGGI)).toEqual({ esito: "gia-firmato" });
    expect(await aderisce(ID_PRATELLO, ID_MARTA)).toEqual({ esito: "casa-attiva" });
    expect(await conta("fatto", `tipo = 'casa-attivata' and casa_id = '${ID_PRATELLO}'`)).toBe(1);
  });

  test("Marta firma anche per Paolo con la delega scritta, e la casa si attiva", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO_16, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    const conDelega = await firma(ID_PRATELLO_16, { personaId: ID_MARTA, deleghe: [{ personaId: ID_PAOLO, del: `18/01/${ANNO}`, controllata: true }] });
    expect(await firmaIncarico(prova.db, sara, ID_PRATELLO_16, conDelega, OGGI)).toEqual({ esito: "firmato", nuove: 2, attivata: true });
    expect(await attivaDal(ID_PRATELLO_16)).toBe(OGGI);
    expect(await attiveConUnaFirmaMancante()).toBe(0);
  });
});

describe("un proprietario aggiunto nello stesso istante dell'ultima firma (scelta E)", () => {
  test("mentre l'ultima firma attiva la casa, l'aggiunta aspetta e trova la casa attiva", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO_18, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    const aggiunta = await inUnaTransazioneAperta(
      async (client) => {
        // L'ultima firma, come la scrive «Firmato»: la casa bloccata, la firma di Marta, l'attivazione; non ancora confermata.
        await client.query("select 1 from casa where id = $1 for no key update", [ID_PRATELLO_18]);
        await client.query(
          `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
           select id, agenzia_id, $2, $2, $3, 'banco', $4 from incarico where casa_id = $1`,
          [ID_PRATELLO_18, ID_MARTA, OGGI, ID_SARA],
        );
        await client.query("update casa set attiva_dal = $2 where id = $1", [ID_PRATELLO_18, OGGI]);
      },
      () => aggiungiAllaCasa(prova.db, sara, ID_PRATELLO_18, { ruolo: "proprietario", personaId: ID_LUCA }, OGGI),
    );
    expect(aggiunta).toEqual({ esito: "casa-attiva" });
    expect(await conta("proprieta", `casa_id = '${ID_PRATELLO_18}' and persona_id = '${ID_LUCA}'`)).toBe(0);
    expect(await attiveConUnaFirmaMancante()).toBe(0);
  });

  test("mentre un proprietario viene aggiunto, l'ultima firma aspetta e la casa non si attiva", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_PRATELLO_20, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    const diMarta = await firma(ID_PRATELLO_20, { personaId: ID_MARTA });
    const firmata = await inUnaTransazioneAperta(
      async (client) => {
        // L'aggiunta di Luca come proprietario, con la casa bloccata; non ancora confermata.
        await client.query("select 1 from casa where id = $1 for no key update", [ID_PRATELLO_20]);
        await client.query(
          "insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, $4)",
          [ID_PRATELLO_20, ID_LUCA, ID_AGENZIA, OGGI],
        );
      },
      () => firmaIncarico(prova.db, sara, ID_PRATELLO_20, diMarta, OGGI),
    );
    expect(firmata).toEqual({ esito: "firmato", nuove: 1, attivata: false });
    expect(await attivaDal(ID_PRATELLO_20)).toBeNull();
    expect((await laCoda(prova.db, sara)).attivazioni.elenco.find((a) => a.id === ID_PRATELLO_20)?.manca).toBe("manca la firma di Luca Benassi");
    expect(await attiveConUnaFirmaMancante()).toBe(0);
  });
});

describe("l'adesione della società la firma il rappresentante di oggi (storia 2; scelte B e F)", () => {
  test("Via dei Glicini 8 con l'incarico firmato aspetta l'adesione della società", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_GLICINI_8, DATI_DELLA_SOCIETA(ID_GLICINI), OGGI)).toEqual({ esito: "salvato" });
    const diAndrea = await firma(ID_GLICINI_8, { personaId: ID_ANDREA, societaId: ID_GLICINI });
    expect(await firmaIncarico(prova.db, sara, ID_GLICINI_8, diAndrea, OGGI)).toEqual({ esito: "firmato", nuove: 1, attivata: false });
    expect((await laCoda(prova.db, sara)).attivazioni.elenco.find((a) => a.id === ID_GLICINI_8)?.manca).toBe("manca l'adesione della proprietà");
    expect(await rifiutata(`update casa set attiva_dal = '${OGGI}' where id = '${ID_GLICINI_8}'`)).toBe("casa_attivata_con_firme_e_adesione");
  });

  test("il foglio dell'adesione è intestato alla società, con prezzo e periodo da definire", async () => {
    const foglio = await foglioDellAdesione(prova.db, sara, ID_ANDREA, ID_GLICINI, OGGI);
    expect(foglio).toMatchObject({ esito: "foglio", intestata: "Glicini Immobiliare S.r.l., P. IVA 01234565008, rappresentata da Andrea Conti", ruolo: "proprietario" });
    // Giulia non la rappresenta più: niente foglio per lei, e nemmeno per l'operatrice di un'altra agenzia.
    expect(await foglioDellAdesione(prova.db, sara, ID_GIULIA, ID_GLICINI, OGGI)).toEqual({ esito: "non-rappresenta" });
    expect(await foglioDellAdesione(prova.db, paola, ID_ANDREA, ID_GLICINI, OGGI)).toEqual({ esito: "non-trovata" });
  });

  test("Giulia Neri, che non la rappresenta più, non firma l'adesione, nemmeno scritta a mano nel database", async () => {
    expect(await aderisce(ID_GLICINI_8, ID_GIULIA, ID_GLICINI)).toEqual({ esito: "non-rappresenta" });
    expect(await aderisce(ID_GLICINI_8, ID_MARTA, ID_GLICINI)).toEqual({ esito: "non-rappresenta" });
    expect(
      await rifiutata(`insert into adesione (societa_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, rappresentante_id, da_lavoro_id)
        values ('${ID_GLICINI}', '${ID_AGENZIA}', 'proprietario', '${OGGI}', '${ID_GIULIA}', '${ID_RAPPR_GIULIA}', '${ID_SARA}')`),
    ).toBe("adesione_del_rappresentante_di_quel_giorno");
    expect(await conta("adesione", `societa_id = '${ID_GLICINI}'`)).toBe(0);
  });

  test("Andrea firma per la società: l'adesione e il fatto sono della società, e Via dei Glicini 8 si attiva", async () => {
    expect(await aderisce(ID_GLICINI_8, ID_ANDREA, ID_GLICINI)).toEqual({ esito: "firmata", attivata: true, avviso: "senza-account" });
    expect(
      await conta(
        "adesione",
        `societa_id = '${ID_GLICINI}' and persona_id is null and firmata_da_persona_id = '${ID_ANDREA}' and rappresentante_id = '${ID_RAPPR_ANDREA}' and giorno = '${OGGI}' and ruolo = 'proprietario'`,
      ),
    ).toBe(1);
    expect(await conta("fatto", `tipo = 'adesione-firmata' and voce = 'dati-della-societa' and societa_id = '${ID_GLICINI}' and adesione_id is not null`)).toBe(1);
    expect(await attivaDal(ID_GLICINI_8)).toBe(OGGI);
    expect(await conta("fatto", `tipo = 'casa-attivata' and casa_id = '${ID_GLICINI_8}'`)).toBe(1);
    // Un secondo «Firmata» (un doppio tocco) trova l'adesione già scritta, anche con la casa ormai attiva.
    expect(await aderisce(ID_GLICINI_8, ID_ANDREA, ID_GLICINI)).toEqual({ esito: "gia-firmata" });
    expect(await conta("adesione", `societa_id = '${ID_GLICINI}'`)).toBe(1);
    // Andrea non ha ancora l'account: nessun messaggio, parte quando lo crea (sessione 3c).
    expect(messaggiFinti().filter((m) => m.tipo === "adesione-attiva")).toEqual([]);
    const registrati = (await laCoda(prova.db, sara)).registrati;
    expect(registrati.find((r) => r.cosa === "Adesione firmata" && r.dove === "Glicini Immobiliare S.r.l.")).toBeDefined();
  });

  test("la pagina della società: «Adesione: attiva dal … · firmata da …», anche dopo il cambio di rappresentante", async () => {
    const prima = await paginaDellaSocieta(prova.db, sara, ID_GLICINI, OGGI);
    expect(prima?.adesione).toEqual({ giorno: OGGI, firmataDa: "Andrea Conti" });
    const DOPO = `${ANNO}-01-22`;
    const cambio = await cambiaRappresentante(
      prova.db,
      sara,
      ID_GLICINI,
      { chi: { personaId: ID_GIULIA }, dal: `22/01/${ANNO}`, documento: "visura-camerale", nota: "", documentoDel: `22/01/${ANNO}` },
      DOPO,
    );
    expect(cambio).toEqual({ esito: "salvato" });
    expect((await paginaDellaSocieta(prova.db, sara, ID_GLICINI, DOPO))?.adesione).toEqual({ giorno: OGGI, firmataDa: "Andrea Conti" });
    expect(await conta("adesione", `societa_id = '${ID_GLICINI}'`)).toBe(1);
  });

  test("il cambio di rappresentante non lascia un'adesione fuori dalla rappresentanza con cui è stata firmata", async () => {
    // Giulia firma per la Mimose oggi; un cambio da prima di oggi la lascerebbe fuori.
    expect(await aderisce(ID_MIMOSE_2, ID_GIULIA, ID_MIMOSE)).toEqual({ esito: "firmata", attivata: false, avviso: "senza-account" });
    const cambio = await cambiaRappresentante(
      prova.db,
      sara,
      ID_MIMOSE,
      { chi: { personaId: ID_ANDREA }, dal: `15/01/${ANNO}`, documento: "visura-camerale", nota: "", documentoDel: `18/01/${ANNO}` },
      OGGI,
    );
    expect(cambio).toEqual({ esito: "errori", errori: { dal: "prima-di-una-firma" }, firma: { nome: "Giulia Neri", giorno: OGGI, cosa: "adesione" } });
    expect(await rifiutata(`update rappresentante set al = '${ANNO}-01-14' where id = '${ID_RAPPR_GIULIA_MIMOSE}'`)).toBe("firme_dentro_la_rappresentanza");
  });
});

describe("una adesione per persona e per ruolo, conservata (scelta F)", () => {
  test("una seconda adesione nello stesso ruolo la rifiuta il database", async () => {
    expect(
      await rifiutata(`insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
        values ('${ID_MARTA}', '${ID_AGENZIA}', 'proprietario', '${OGGI}', '${ID_MARTA}', '${ID_SARA}')`),
    ).toBe("adesione_una_per_persona_e_ruolo");
    expect(await conta("adesione", `persona_id = '${ID_MARTA}'`)).toBe(1);
  });

  test("tre «Firmato» insieme danno un'adesione sola, con un fatto solo", async () => {
    const esiti = await Promise.all([1, 2, 3].map(() => aderisce(ID_SAVENA_5, ID_CHIARA)));
    expect(esiti.filter((e) => e.esito === "firmata")).toHaveLength(1);
    expect(esiti.filter((e) => e.esito === "gia-firmata")).toHaveLength(2);
    expect(await conta("adesione", `persona_id = '${ID_CHIARA}' and ruolo = 'proprietario' and giorno = '${OGGI}'`)).toBe(1);
    expect(await conta("fatto", `tipo = 'adesione-firmata' and voce = 'adesione-e-documento' and persona_id = '${ID_CHIARA}'`)).toBe(1);
    // Senza incarico la casa non si attiva, e la coda dice che manca l'incarico.
    expect(await attivaDal(ID_SAVENA_5)).toBeNull();
    expect((await laCoda(prova.db, sara)).attivazioni.elenco.find((a) => a.id === ID_SAVENA_5)?.manca).toBe("manca l'incarico di gestione");
  });

  test("chi ha aderito da inquilino aderisce anche da proprietario: un ruolo nuovo è un'adesione nuova", async () => {
    expect(await conta("adesione", `persona_id = '${ID_LUCA}' and ruolo = 'inquilino'`)).toBe(1);
    expect(await aderisce(ID_BELLE_ARTI_3, ID_LUCA)).toMatchObject({ esito: "firmata" });
    expect(await conta("adesione", `persona_id = '${ID_LUCA}'`)).toBe(2);
  });

  test("chi non è proprietario della casa non firma l'adesione da proprietario, nemmeno a mano nel database", async () => {
    expect(await aderisce(ID_SAVENA_5, ID_ANDREA)).toEqual({ esito: "non-proprietario" });
    expect(
      await rifiutata(`insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
        values ('${ID_ANDREA}', '${ID_AGENZIA}', 'proprietario', '${OGGI}', '${ID_ANDREA}', '${ID_SARA}')`),
    ).toBe("adesione_valida");
  });

  test("un'adesione e un'informativa non cambiano e non si cancellano", async () => {
    expect(await rifiutata(`update adesione set giorno = '${ANNO}-01-20' where persona_id = '${ID_CHIARA}'`)).toBe("adesione_conservata");
    expect(await rifiutata(`delete from adesione where persona_id = '${ID_CHIARA}'`)).toBe("adesione_conservata");
    expect(await rifiutata(`update informativa set giorno = '${ANNO}-01-20' where persona_id = '${ID_MARTA}'`)).toBe("informativa_conservata");
    expect(await rifiutata(`delete from informativa where persona_id = '${ID_MARTA}'`)).toBe("informativa_conservata");
  });
});

describe("l'informativa, una volta per persona (scelta G)", () => {
  test("«Informativa consegnata» due volte ne scrive una, con il fatto nel quaderno e in «Registrato oggi»", async () => {
    expect(await consegnaInformativa(prova.db, sara, ID_CHIARA, OGGI)).toEqual({ esito: "consegnata" });
    expect(await consegnaInformativa(prova.db, sara, ID_CHIARA, OGGI)).toEqual({ esito: "gia-consegnata" });
    expect(await conta("informativa", `persona_id = '${ID_CHIARA}' and giorno = '${OGGI}'`)).toBe(1);
    expect(await conta("fatto", `tipo = 'informativa-consegnata' and voce = 'adesione-e-documento' and persona_id = '${ID_CHIARA}'`)).toBe(1);
    expect(
      await rifiutata(`insert into informativa (persona_id, agenzia_id, come, giorno, da_lavoro_id) values ('${ID_CHIARA}', '${ID_AGENZIA}', 'in-agenzia', '${OGGI}', '${ID_SARA}')`),
    ).toBe("informativa_una_per_persona");
    const chiara = await schedaDiAccesso(prova.db, sara, ID_CHIARA, { oggi: OGGI });
    expect(chiara?.informativa).toBe(OGGI);
    expect(chiara?.modifiche.map((m) => m.tipo)).toEqual(expect.arrayContaining(["adesione-firmata", "informativa-consegnata"]));
    const registrati = (await laCoda(prova.db, sara)).registrati;
    expect(registrati.find((r) => r.cosa === "Informativa consegnata" && r.dove === "Chiara Esposito")).toBeDefined();
    expect(registrati.find((r) => r.cosa === "Adesione firmata" && r.dove === "Chiara Esposito")).toBeDefined();
  });
});

describe("«Adesione attiva» al finto servizio (scelta I; PRODUCT.md §10.5)", () => {
  test("con l'email verificata parte l'email: il fatto, il mese e la casa, senza importi", () => {
    const luca = messaggiFinti().filter((m) => m.tipo === "adesione-attiva" && m.a === "luca.benassi@esempio.it");
    expect(luca).toHaveLength(1);
    expect(luca[0]?.canale).toBe("email");
    expect(luca[0]?.oggetto).toBe("Adesione attiva");
    expect(luca[0]?.testo).toContain(`gennaio ${ANNO}`);
    expect(luca[0]?.testo).toContain("Via delle Belle Arti 3, Bologna");
    expect(luca[0]?.testo).not.toMatch(/€|\d+,\d{2}/);
  });

  test("con il solo cellulare parte l'SMS; senza account nessun messaggio", async () => {
    expect(await aderisce(ID_CASTIGLIONE_7, ID_ROBERTA)).toEqual({ esito: "firmata", attivata: false, avviso: "sms" });
    const roberta = messaggiFinti().filter((m) => m.tipo === "adesione-attiva" && m.a === "+393475550199");
    expect(roberta.map((m) => m.canale)).toEqual(["sms"]);
    expect(roberta[0]?.testo).toContain("Via Castiglione 7, Bologna");
    // Chiara non ha l'account: nessun messaggio per lei.
    expect(messaggiFinti().filter((m) => m.tipo === "adesione-attiva")).toHaveLength(2);
  });

  // Fine del pezzo 3 (revisione di sicurezza sul pezzo intero): con l'accesso fermato, per esempio per un telefono
  // rubato, «Adesione attiva» non parte: l'indirizzo della casa arriverebbe a chi ha il telefono. La conferma lo dice.
  test("con l'accesso fermato non parte niente, e la conferma lo dice", async () => {
    const ID_RITA = "00000000-0000-4000-8000-000000000726";
    const ID_CASTIGLIONE_9 = "00000000-0000-4000-8000-000000000715";
    await prova.pool.query(
      `insert into casa (id, agenzia_id, via, civico, comune) values ($1, $3, 'Via Castiglione', '9', 'Bologna');
       insert into persona (id, agenzia_id, nome, cognome) values ($2, $3, 'Rita', 'Fermi');
       insert into account (tipo, persona_id, email, email_verificata, cellulare, cellulare_verificato, fermato_il)
         values ('cliente', $2, 'rita.fermi@esempio.it', true, '+393475550198', true, now());
       insert into proprieta (casa_id, persona_id, agenzia_id, dal, regime_fiscale) values ($1, $2, $3, '${ANNO}-01-18', 'cedolare');`.replace(
        /\$(\d)/g,
        (_, n: string) => `'${[ID_CASTIGLIONE_9, ID_RITA, ID_AGENZIA][Number(n) - 1] ?? ""}'`,
      ),
    );
    const prima = messaggiFinti().length;
    expect(await aderisce(ID_CASTIGLIONE_9, ID_RITA)).toEqual({ esito: "firmata", attivata: false, avviso: "accesso-fermo" });
    expect(messaggiFinti()).toHaveLength(prima);
  });
});

describe("senza i dati del canone la casa non si attiva (pezzo 4, sessione 4a; decisioni dell'utente del 21/12/2026)", () => {
  const MANCA_IL_GIORNO = "manca il giorno entro cui si paga";
  const nellaCoda = async (casaId: string) => (await laCoda(prova.db, sara)).attivazioni.elenco.find((a) => a.id === casaId)?.manca;
  const alBancoDiMarta = async (casaId: string) => (await schedaDiAccesso(prova.db, sara, ID_MARTA, { oggi: OGGI }))?.alBanco.find((c) => c.casaId === casaId);
  const LOCAZIONE = { decorrenza: `01/02/${ANNO}`, canone: "850", oneri: "60" };
  // Il canone della casa, per il conto del compenso «Al banco» (sessione 6a).
  const MESE = { canone: 85_000, oneri: 6_000 };
  beforeAll(async () => {
    await prova.pool.query(
      `insert into casa (id, agenzia_id, via, civico, comune) values
         ('${ID_SAN_FELICE_9}', '${ID_AGENZIA}', 'Via San Felice', '9', 'Bologna'),
         ('${ID_SAN_FELICE_11}', '${ID_AGENZIA}', 'Via San Felice', '11', 'Bologna'),
         ('${ID_SAN_FELICE_13}', '${ID_AGENZIA}', 'Via San Felice', '13', 'Bologna'),
         ('${ID_SAN_FELICE_15}', '${ID_AGENZIA}', 'Via San Felice', '15', 'Bologna');
       insert into proprieta (casa_id, persona_id, agenzia_id, dal, regime_fiscale)
         select id, '${ID_MARTA}', agenzia_id, '${ANNO}-01-18', 'cedolare' from casa where via = 'Via San Felice';
       insert into locazione (casa_id, agenzia_id, dal, canone, oneri) values ('${ID_SAN_FELICE_9}', '${ID_AGENZIA}', '${ANNO}-02-01', 85000, 6000)`,
    );
  });

  test("Marta firma tutto, ma la locazione non ha il giorno: la casa resta ferma, e coda, «Da chiudere» e scheda dicono che cosa manca", async () => {
    expect(await nellaCoda(ID_SAN_FELICE_9)).toBe("mancano l'incarico di gestione e il giorno entro cui si paga");
    expect(await salvaIncarico(prova.db, sara, ID_SAN_FELICE_9, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    expect(await firmaIncarico(prova.db, sara, ID_SAN_FELICE_9, await firma(ID_SAN_FELICE_9, { personaId: ID_MARTA }), OGGI)).toEqual({
      esito: "firmato",
      nuove: 1,
      attivata: false,
    });
    expect(await attivaDal(ID_SAN_FELICE_9)).toBeNull();
    expect(await rifiutata(`update casa set attiva_dal = '${OGGI}' where id = '${ID_SAN_FELICE_9}'`)).toBe("casa_attivata_con_firme_e_adesione");
    expect(await nellaCoda(ID_SAN_FELICE_9)).toBe(MANCA_IL_GIORNO);
    expect(await alBancoDiMarta(ID_SAN_FELICE_9)).toMatchObject({ attiva: false, datiMancanti: ["giornoDiScadenza"], mese: MESE });
    expect((await schedaDellaCasa(prova.db, sara, ID_SAN_FELICE_9, OGGI))?.locazione?.giornoDiScadenza).toBeNull();
  });

  test("un giorno che non è del mese non si salva, e il modulo lo dice", async () => {
    for (const giorno of ["0", "32", "cinque", "5/2"]) {
      expect(await salvaLocazione(prova.db, sara, ID_SAN_FELICE_9, { ...LOCAZIONE, giornoDiScadenza: giorno }, OGGI), giorno).toEqual({
        esito: "errori",
        errori: { giornoDiScadenza: "non-valido" },
      });
    }
    expect(await rifiutata(`update locazione set giorno_di_scadenza = 32 where casa_id = '${ID_SAN_FELICE_9}'`)).toBe("locazione_giorno_di_scadenza");
  });

  test("scritto il giorno, che era l'ultima cosa, la casa si attiva nella stessa transazione, una volta sola", async () => {
    // Salvata senza il giorno, resta ferma.
    expect(await salvaLocazione(prova.db, sara, ID_SAN_FELICE_9, { ...LOCAZIONE, canone: "900" }, OGGI)).toEqual({ esito: "salvata", attivata: false });
    expect(await salvaLocazione(prova.db, sara, ID_SAN_FELICE_9, { ...LOCAZIONE, giornoDiScadenza: " 5 " }, OGGI)).toEqual({ esito: "salvata", attivata: true });
    expect(await attivaDal(ID_SAN_FELICE_9)).toBe(OGGI);
    expect((await schedaDellaCasa(prova.db, sara, ID_SAN_FELICE_9, OGGI))?.locazione?.giornoDiScadenza).toBe(5);
    expect(await alBancoDiMarta(ID_SAN_FELICE_9)).toMatchObject({ attiva: true, datiMancanti: [] });
    expect(await conta("fatto", `tipo = 'casa-attivata' and casa_id = '${ID_SAN_FELICE_9}'`)).toBe(1);
    expect(await conta("fatto", `tipo = 'locazione-salvata' and locazione_id = (select id from locazione where casa_id = '${ID_SAN_FELICE_9}')`)).toBe(2);
    expect(await salvaLocazione(prova.db, sara, ID_SAN_FELICE_9, { ...LOCAZIONE, giornoDiScadenza: "7" }, OGGI)).toEqual({ esito: "completata", scritto: false, giaScritto: true });
  });

  // Scelta A dell'utente, 21/12/2026: servono tutti e quattro, perché senza il mese non si apre mai.
  test("con tutte le firme, finché manca la decorrenza, il canone, gli oneri o il giorno la casa resta ferma, e tutti dicono quale", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_SAN_FELICE_15, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    expect(await firmaIncarico(prova.db, sara, ID_SAN_FELICE_15, await firma(ID_SAN_FELICE_15, { personaId: ID_MARTA }), OGGI)).toMatchObject({ attivata: false });
    const completa = { ...LOCAZIONE, oneri: "0", giornoDiScadenza: "5" };
    for (const [dato, inCoda] of [
      ["decorrenza", "manca la decorrenza"],
      ["canone", "manca il canone"],
      ["oneri", "mancano gli oneri accessori"],
      ["giornoDiScadenza", MANCA_IL_GIORNO],
    ] as const) {
      expect(await salvaLocazione(prova.db, sara, ID_SAN_FELICE_15, { ...completa, [dato]: "" }, OGGI), dato).toEqual({ esito: "salvata", attivata: false });
      expect(await rifiutata(`update casa set attiva_dal = '${OGGI}' where id = '${ID_SAN_FELICE_15}'`), dato).toBe("casa_attivata_con_firme_e_adesione");
      expect(await nellaCoda(ID_SAN_FELICE_15)).toBe(inCoda);
      expect(await alBancoDiMarta(ID_SAN_FELICE_15)).toMatchObject({ attiva: false, datiMancanti: [dato] });
      const scheda = await schedaDellaCasa(prova.db, sara, ID_SAN_FELICE_15, OGGI);
      expect(DATI_DEL_CANONE.filter((d) => scheda?.mancanti.includes(d))).toEqual([dato]);
    }
    expect(await attivaDal(ID_SAN_FELICE_15)).toBeNull();
    // «0» è un dato: gli oneri non ci sono, e il contratto lo dice.
    expect(await salvaLocazione(prova.db, sara, ID_SAN_FELICE_15, completa, OGGI)).toEqual({ esito: "salvata", attivata: true });
    expect(await attivaDal(ID_SAN_FELICE_15)).toBe(OGGI);
  });

  test("una casa senza nessuna locazione non si attiva: mancano tutti i dati del canone", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_SAN_FELICE_11, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    expect(await firmaIncarico(prova.db, sara, ID_SAN_FELICE_11, await firma(ID_SAN_FELICE_11, { personaId: ID_MARTA }), OGGI)).toMatchObject({ attivata: false });
    expect(await nellaCoda(ID_SAN_FELICE_11)).toBe("mancano i dati del canone");
    expect(await alBancoDiMarta(ID_SAN_FELICE_11)).toMatchObject({ datiMancanti: DATI_DEL_CANONE, mese: null });
  });

  // Oggi l'app non scrive una seconda locazione né la fine della prima (pezzo 17-bis): qui sono scritte a mano, perché
  // attivazione e scheda, che scelgono la locazione in due posti, scelgano sempre la stessa.
  test("con due locazioni decide quella in corso quel giorno, la stessa della scheda", async () => {
    const [DUE_AFFITTI, SENZA_INIZIO] = ["00000000-0000-4000-8000-000000000765", "00000000-0000-4000-8000-000000000766"] as const;
    await prova.pool.query(
      `insert into casa (id, agenzia_id, via, civico, comune) values
         ('${DUE_AFFITTI}', '${ID_AGENZIA}', 'Via San Felice', '17', 'Bologna'), ('${SENZA_INIZIO}', '${ID_AGENZIA}', 'Via San Felice', '19', 'Bologna');
       insert into proprieta (casa_id, persona_id, agenzia_id, dal, regime_fiscale)
         select id, '${ID_MARTA}', agenzia_id, '${ANNO}-01-18', 'cedolare' from casa where id in ('${DUE_AFFITTI}', '${SENZA_INIZIO}');
       insert into locazione (casa_id, agenzia_id, dal, al, canone, oneri, giorno_di_scadenza) values
         ('${DUE_AFFITTI}', '${ID_AGENZIA}', '2025-01-01', '${OGGI}', 85000, 6000, 5),
         ('${DUE_AFFITTI}', '${ID_AGENZIA}', '${DOMANI}', null, 90000, null, null),
         ('${SENZA_INIZIO}', '${ID_AGENZIA}', '2025-01-01', null, 85000, 6000, 5),
         ('${SENZA_INIZIO}', '${ID_AGENZIA}', null, null, 90000, 0, 5)`,
    );
    for (const [casaId, giorno, attesi] of [
      // L'ultimo giorno del vecchio affitto conta ancora lui, completo; dal giorno dopo il nuovo, a cui manca qualcosa.
      [DUE_AFFITTI, OGGI, []],
      [DUE_AFFITTI, DOMANI, ["oneri", "giornoDiScadenza"]],
      [SENZA_INIZIO, OGGI, ["decorrenza"]],
    ] as const) {
      const { rows } = await prova.pool.query<{ mancano: string[] }>("select mancano_per_il_mese_della_casa($1, $2) as mancano", [casaId, giorno]);
      expect(rows[0]?.mancano, `${casaId} ${giorno}`).toEqual(attesi);
      const scheda = await schedaDellaCasa(prova.db, sara, casaId, giorno);
      expect(DATI_DEL_CANONE.filter((d) => scheda?.mancanti.includes(d)), `scheda ${casaId} ${giorno}`).toEqual(attesi);
    }
    expect(await salvaIncarico(prova.db, sara, DUE_AFFITTI, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    expect(await firmaIncarico(prova.db, sara, DUE_AFFITTI, await firma(DUE_AFFITTI, { personaId: ID_MARTA }), DOMANI)).toMatchObject({ attivata: false });
    expect(await attivaDal(DUE_AFFITTI)).toBeNull();
  });

  test("l'ultima firma e il giorno salvati nello stesso istante attivano la casa una volta", async () => {
    expect(await salvaIncarico(prova.db, sara, ID_SAN_FELICE_13, DATI_DI_MARTA, OGGI)).toEqual({ esito: "salvato" });
    const diMarta = await firma(ID_SAN_FELICE_13, { personaId: ID_MARTA });
    const [firmata, salvata] = await Promise.all([
      firmaIncarico(prova.db, sara, ID_SAN_FELICE_13, diMarta, OGGI),
      salvaLocazione(prova.db, sara, ID_SAN_FELICE_13, { ...LOCAZIONE, giornoDiScadenza: "5" }, OGGI),
    ]);
    expect([firmata, salvata].filter((e) => "attivata" in e && e.attivata)).toHaveLength(1);
    expect(await attivaDal(ID_SAN_FELICE_13)).toBe(OGGI);
    expect(await conta("fatto", `tipo = 'casa-attivata' and casa_id = '${ID_SAN_FELICE_13}'`)).toBe(1);
  });
});

// L'adesione è una per persona, o società, e vale per tutte le sue case: quando arriva attiva tutte quelle a cui mancava
// solo lei, non soltanto la casa da cui si firma (difetto della sessione 3b, corretto nella 4a).
describe("un'adesione sola attiva tutte le case già pronte di chi l'ha firmata", () => {
  const MIRTA = "00000000-0000-4000-8000-000000000741";
  const NADIA = "00000000-0000-4000-8000-000000000742";
  const TULIPANI = "00000000-0000-4000-8000-000000000743";
  const casa = (n: number) => `00000000-0000-4000-8000-00000000078${String(n)}`;
  const [MIRTA_1, MIRTA_2, MIRTA_SENZA_FIRMA, NADIA_1, NADIA_2, TULIPANI_1, TULIPANI_2] = [1, 2, 3, 4, 5, 6, 7].map(casa) as [
    string, string, string, string, string, string, string,
  ];
  const attivate = (casaId: string) => conta("fatto", `tipo = 'casa-attivata' and casa_id = '${casaId}'`);
  const incaricoDi = async (casaId: string, personaId: string, societaId = "") => {
    const dati = societaId ? DATI_DELLA_SOCIETA(societaId) : { ...DATI_DI_MARTA, indicata: `persona:${personaId}` };
    expect(await salvaIncarico(prova.db, sara, casaId, dati, OGGI)).toEqual({ esito: "salvato" });
    return firma(casaId, { personaId, societaId });
  };
  beforeAll(async () => {
    await prova.pool.query(
      `insert into persona (id, agenzia_id, nome, cognome) values ('${MIRTA}', '${ID_AGENZIA}', 'Mirta', 'Galli'), ('${NADIA}', '${ID_AGENZIA}', 'Nadia', 'Riva');
       insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
         values ('${TULIPANI}', '${ID_AGENZIA}', 'Tulipani S.r.l.', '01234565024', 'Via Saragozza', '1', 'Bologna');
       insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del)
         values ('${TULIPANI}', '${ID_ANDREA}', '${ID_AGENZIA}', '2026-03-01', 'visura-camerale', '2026-03-01');
       insert into casa (id, agenzia_id, via, civico, comune)
         select ('00000000-0000-4000-8000-00000000078' || n)::uuid, '${ID_AGENZIA}', 'Via Saragozza', (n * 10)::text, 'Bologna' from generate_series(1, 7) n;
       insert into proprieta (casa_id, persona_id, societa_id, agenzia_id, dal, regime_fiscale) values
         ('${MIRTA_1}', '${MIRTA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare'),
         ('${MIRTA_2}', '${MIRTA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare'),
         ('${MIRTA_SENZA_FIRMA}', '${MIRTA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare'),
         ('${NADIA_1}', '${NADIA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare'),
         ('${NADIA_2}', '${NADIA}', null, '${ID_AGENZIA}', '${ANNO}-01-18', 'cedolare'),
         ('${TULIPANI_1}', null, '${TULIPANI}', '${ID_AGENZIA}', '${ANNO}-01-18', 'societa'),
         ('${TULIPANI_2}', null, '${TULIPANI}', '${ID_AGENZIA}', '${ANNO}-01-18', 'societa');
       insert into locazione (casa_id, agenzia_id, dal, giorno_di_scadenza, canone, oneri)
         select id, agenzia_id, '${ANNO}-02-01', 5, 85000, 6000 from casa where via = 'Via Saragozza';`,
    );
  });

  test("Mirta firma i due incarichi e poi l'adesione: si attivano tutte e due le case, e quella senza incarico resta ferma", async () => {
    for (const id of [MIRTA_1, MIRTA_2])
      expect(await firmaIncarico(prova.db, sara, id, await incaricoDi(id, MIRTA), OGGI)).toMatchObject({ esito: "firmato", attivata: false });
    expect(await aderisce(MIRTA_2, MIRTA)).toMatchObject({ esito: "firmata", attivata: true });
    expect(await Promise.all([MIRTA_1, MIRTA_2, MIRTA_SENZA_FIRMA].map(attivaDal))).toEqual([OGGI, OGGI, null]);
    expect(await Promise.all([MIRTA_1, MIRTA_2, MIRTA_SENZA_FIRMA].map(attivate))).toEqual([1, 1, 0]);
    const inCoda = (await laCoda(prova.db, sara)).attivazioni.elenco;
    expect(inCoda.filter((a) => [MIRTA_1, MIRTA_2, MIRTA_SENZA_FIRMA].includes(a.id)).map((a) => a.manca)).toEqual(["manca l'incarico di gestione"]);
  });

  test("lo stesso per una società, con il suo rappresentante di oggi", async () => {
    for (const id of [TULIPANI_1, TULIPANI_2])
      expect(await firmaIncarico(prova.db, sara, id, await incaricoDi(id, ID_ANDREA, TULIPANI), OGGI)).toMatchObject({ esito: "firmato", attivata: false });
    expect(await aderisce(TULIPANI_1, ID_ANDREA, TULIPANI)).toMatchObject({ esito: "firmata", attivata: true });
    expect(await Promise.all([TULIPANI_1, TULIPANI_2].map(attivaDal))).toEqual([OGGI, OGGI]);
  });

  test("due adesioni e un'ultima firma insieme, da due case: un'adesione sola, le due case attive una volta, nessuna resta ferma", async () => {
    expect(await firmaIncarico(prova.db, sara, NADIA_1, await incaricoDi(NADIA_1, NADIA), OGGI)).toMatchObject({ esito: "firmato" });
    const ultima = await incaricoDi(NADIA_2, NADIA);
    const [una, altra, firmato] = await Promise.all([
      aderisce(NADIA_2, NADIA),
      aderisce(NADIA_1, NADIA),
      firmaIncarico(prova.db, sara, NADIA_2, ultima, OGGI),
    ]);
    expect([una.esito, altra.esito].sort()).toEqual(["firmata", "gia-firmata"]);
    expect(firmato.esito).toBe("firmato");
    expect(await conta("adesione", `persona_id = '${NADIA}'`)).toBe(1);
    expect(await Promise.all([NADIA_1, NADIA_2].map(attivaDal))).toEqual([OGGI, OGGI]);
    expect(await Promise.all([NADIA_1, NADIA_2].map(attivate))).toEqual([1, 1]);
  });
});

describe("mai fuori dall'agenzia", () => {
  test("una persona, una casa o un'operatrice di un'altra agenzia: niente adesione e niente informativa", async () => {
    expect(await aderisce(ID_PRATELLO_20, ID_MARTA, "", paola)).toEqual({ esito: "non-trovata" });
    expect(await aderisce(ID_PRATELLO_20, ID_ESTERNA)).toEqual({ esito: "non-trovata" });
    expect(await aderisce(ID_LONTANA_1, ID_MARTA)).toEqual({ esito: "non-trovata" });
    expect(await consegnaInformativa(prova.db, paola, ID_CHIARA, OGGI)).toEqual({ esito: "non-trovata" });
    expect(await consegnaInformativa(prova.db, sara, ID_ESTERNA, OGGI)).toEqual({ esito: "non-trovata" });
    expect(await foglioDellAdesione(prova.db, sara, ID_ESTERNA, "", OGGI)).toEqual({ esito: "non-trovata" });
    // Il database non lega un'adesione o un'informativa a un'altra agenzia, anche quando Elisa possiede una casa nella sua.
    expect(
      await rifiutata(`insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
        values ('${ID_ESTERNA}', '${ID_AGENZIA}', 'proprietario', '${OGGI}', '${ID_ESTERNA}', '${ID_SARA}')`),
    ).toMatch(/della_stessa_agenzia/);
    expect(
      await rifiutata(`insert into informativa (persona_id, agenzia_id, come, giorno, da_lavoro_id) values ('${ID_ESTERNA}', '${ID_AGENZIA}', 'in-agenzia', '${OGGI}', '${ID_SARA}')`),
    ).toMatch(/della_stessa_agenzia/);
    expect(await conta("informativa", `persona_id = '${ID_ESTERNA}'`)).toBe(0);
  });

  test("una casa già attiva non prende adesioni da qui", async () => {
    expect(await aderisce(ID_TIGLI, ID_MARTA)).toEqual({ esito: "casa-attiva" });
  });
});
