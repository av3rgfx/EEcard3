import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA, ID_LOCAZIONE_IN_CORSO, ID_TIGLI, PERSONE, type Tipo } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import {
  aggiungiAllaCasa,
  aggiungiPersonaNuova,
  creaCasa,
  nomeDellaParte,
  salvaLocazione,
  schedaDellaCasa,
} from "../src/lavoro/case.server";
import { laCoda } from "../src/lavoro/coda.server";
import { apertiDiRecente, segnaAperta } from "../src/lavoro/persone.server";
import { databaseVuoto } from "./aiuto";

// La casa nuova con le sue persone (DESIGN.md, «Spazio dell'operatore», «Attivazione», «come nasce una casa», decisione
// dell'utente del 19/12/2026; storia 1 del pezzo 2): nessuna casa o persona doppia, rapporti solo dentro l'agenzia,
// più proprietari con il loro regime fiscale, la locazione in corso con importi e date (scelte dell'agente D, F, G, L).
// Solo dati inventati: Via dei Tigli 14 e, creati qui, Via del Pratello 12 e Chiara Monti.

const OGGI = "2027-01-11";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_CASA_LONTANA = "00000000-0000-4000-8000-0000000001f1";
const ID_BRUNO = "00000000-0000-4000-8000-0000000003f1";
const id = (tipo: Tipo) => PERSONE.find((p) => p.tipo === tipo)?.id ?? "";
const MARTA = id("proprietario");
const PAOLO = id("coproprietario");
const PRATELLO = { via: "Via del Pratello", civico: "12", interno: "2", comune: "Bologna" };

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

// Il messaggio d'errore del database per un'istruzione che deve essere rifiutata.
const rifiutata = async (istruzione: string) => {
  try {
    await prova.pool.query(istruzione);
  } catch (e) {
    return (e as { constraint?: string; message: string }).constraint ?? (e as Error).message;
  }
  return "accettata";
};

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(
    `insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri');
     insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true);
     insert into casa (id, agenzia_id, via, civico, comune) values ('${ID_CASA_LONTANA}', '${ID_ALTRA_AGENZIA}', 'Via Lontana', '3', 'Modena');
     insert into persona (id, agenzia_id, nome, cognome) values ('${ID_BRUNO}', '${ID_ALTRA_AGENZIA}', 'Bruno', 'Esterni');`,
  );
  sara = await operatore(ID_SARA);
  paola = await operatore(ID_PAOLA);
});

afterAll(async () => {
  await prova.chiudi();
});

describe("un rapporto solo fra una persona e una casa della stessa agenzia", () => {
  test("il database rifiuta la proprietà di una casa di un'altra agenzia, e di una persona di un'altra agenzia", async () => {
    // Marta (ƎE) e la casa dell'altra agenzia; Bruno (altra agenzia) e Via dei Tigli 14 (ƎE). Con l'agenzia di una delle
    // due, o di nessuna delle due, non entra.
    for (const agenzia of [ID_AGENZIA, ID_ALTRA_AGENZIA]) {
      expect(
        await rifiutata(`insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${ID_CASA_LONTANA}', '${MARTA}', '${agenzia}', '2020-01-01')`),
      ).not.toBe("accettata");
      expect(
        await rifiutata(`insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${ID_TIGLI}', '${ID_BRUNO}', '${agenzia}', '2020-01-01')`),
      ).not.toBe("accettata");
    }
    expect(await conta("proprieta", `persona_id = '${ID_BRUNO}' or casa_id = '${ID_CASA_LONTANA}'`)).toBe(0);
  });

  test("il database rifiuta un inquilino di un'altra agenzia, e una locazione di una casa di un'altra agenzia", async () => {
    for (const agenzia of [ID_AGENZIA, ID_ALTRA_AGENZIA]) {
      expect(
        await rifiutata(
          `insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ('${ID_LOCAZIONE_IN_CORSO}', '${ID_BRUNO}', '${agenzia}', '2025-01-01')`,
        ),
      ).not.toBe("accettata");
    }
    expect(
      await rifiutata(`insert into locazione (casa_id, agenzia_id, dal) values ('${ID_CASA_LONTANA}', '${ID_AGENZIA}', '2025-01-01')`),
    ).not.toBe("accettata");
  });

  test("una casa o una persona non cambiano agenzia sotto ai loro rapporti", async () => {
    expect(await rifiutata(`update casa set agenzia_id = '${ID_ALTRA_AGENZIA}' where id = '${ID_TIGLI}'`)).not.toBe("accettata");
    expect(await rifiutata(`update persona set agenzia_id = '${ID_ALTRA_AGENZIA}' where id = '${MARTA}'`)).not.toBe("accettata");
  });

  test("dalla scheda: l'operatrice di un'altra agenzia non aggiunge Marta, e Sara non aggiunge Bruno", async () => {
    const nuova = await creaCasa(prova.db, sara, { via: "Via Saragozza", civico: "40", interno: "", comune: "Bologna" });
    if (nuova.esito !== "creata") throw new Error(nuova.esito);
    expect(await aggiungiAllaCasa(prova.db, sara, nuova.id, { ruolo: "proprietario", personaId: ID_BRUNO }, OGGI)).toEqual({
      esito: "non-trovata",
    });
    expect(await aggiungiAllaCasa(prova.db, paola, nuova.id, { ruolo: "proprietario", personaId: MARTA }, OGGI)).toEqual({
      esito: "non-trovata",
    });
    expect(await schedaDellaCasa(prova.db, paola, nuova.id, OGGI)).toBeNull();
    expect(await conta("proprieta", `casa_id = '${nuova.id}'`)).toBe(0);
  });
});

describe("nessuna casa doppia", () => {
  // Sessione 5c, scelta I del pezzo 5: lo scrive la ricevuta. Facoltativo, e non conta per riconoscere la stessa casa.
  test("il CAP è facoltativo: cinque cifre, o niente", async () => {
    const con = (cap: string, civico: string) => creaCasa(prova.db, sara, { via: "Via Broccaindosso", civico, interno: "", comune: "Bologna", cap });
    for (const cap of ["4012", "401222", "BO122", "40 122"]) expect(await con(cap, "1"), cap).toEqual({ esito: "manca", campo: "cap" });
    const prima = await con(" 40125 ", "1");
    expect(prima).toMatchObject({ esito: "creata" });
    expect(await con("", "2")).toMatchObject({ esito: "creata" });
    expect((await prova.pool.query("select civico, cap from casa where via = 'Via Broccaindosso' order by civico")).rows).toEqual([
      { civico: "1", cap: "40125" },
      { civico: "2", cap: null },
    ]);
    expect(await con("40126", "1")).toMatchObject({ esito: "gia-in-connetto", id: prima.esito === "creata" ? prima.id : "" });
  });

  test("lo stesso indirizzo, scritto in un altro modo, è già in Connetto", async () => {
    for (const scritto of [
      { via: "Via dei Tigli", civico: "14", interno: "3", comune: "Bologna" },
      { via: "via dei tigli", civico: " 14 ", interno: "int. 3", comune: "BOLOGNA" },
      { via: "Via Dei  Tigli", civico: "14", interno: "interno 3", comune: "bologna" },
    ]) {
      expect(await creaCasa(prova.db, sara, scritto)).toEqual({
        esito: "gia-in-connetto",
        id: ID_TIGLI,
        indirizzo: "Via dei Tigli 14, int. 3, Bologna",
      });
    }
    expect(await conta("casa", `via ilike '%tigli%'`)).toBe(1);
  });

  // L'indirizzo di una casa non si cambia ancora da nessuna pagina, e va su ogni ricevuta (sessione 6c).
  test("un carattere che le ricevute non sanno stampare si ferma qui, e dice qual è", async () => {
    const con = { via: "Via dell'Indipendenza", civico: "7", interno: "", comune: "Bologna" };
    const nonSiStampa = { via: ["Via dell\u02BCIndipendenza", "\u02BC"], civico: ["7\u2032", "\u2032"], interno: ["scala ✔", "✔"], comune: ["Reggio\u2010Emilia", "\u2010"] } as const;
    for (const [campo, [scritto, cosa]] of Object.entries(nonSiStampa))
      expect(await creaCasa(prova.db, sara, { ...con, [campo]: scritto }), campo).toEqual({ esito: "non-si-stampa", campo, cosa });
    // L'apostrofo tipografico e gli accenti sì.
    expect(await creaCasa(prova.db, sara, { ...con, via: "Via dell\u2019Unit\u00e0" })).toMatchObject({ esito: "creata" });
    // Un segno che non si vede non si può nemmeno indicare: si toglie. Dentro una parola farebbe nascere una seconda casa.
    const prima = await creaCasa(prova.db, sara, { ...con, via: "Via dell'Indi\u00ADpendenza\uFE0F", civico: "7\u202E" });
    expect(prima).toMatchObject({ esito: "creata" });
    expect(await creaCasa(prova.db, sara, con)).toEqual({ esito: "gia-in-connetto", id: "id" in prima ? prima.id : "", indirizzo: "Via dell'Indipendenza 7, Bologna" });
  });

  test("un altro interno o un altro civico è un'altra casa; senza via, civico o comune non si crea", async () => {
    const altroInterno = await creaCasa(prova.db, sara, { via: "Via dei Tigli", civico: "14", interno: "4", comune: "Bologna" });
    expect(altroInterno.esito).toBe("creata");
    expect(await creaCasa(prova.db, sara, { via: "", civico: "14", interno: "", comune: "Bologna" })).toEqual({ esito: "manca", campo: "via" });
    expect(await creaCasa(prova.db, sara, { via: "Via dei Tigli", civico: " ", interno: "", comune: "Bologna" })).toEqual({
      esito: "manca",
      campo: "civico",
    });
    expect(await creaCasa(prova.db, sara, { via: "Via dei Tigli", civico: "14", interno: "", comune: "" })).toEqual({ esito: "manca", campo: "comune" });
  });

  test("il database rifiuta la stessa casa due volte nella stessa agenzia, anche scritta in un altro modo; un'altra agenzia può averla", async () => {
    expect(
      await rifiutata(`insert into casa (agenzia_id, via, civico, interno, comune) values ('${ID_AGENZIA}', 'VIA DEI TIGLI', '14', '3', 'Bologna')`),
    ).toBe("casa_indirizzo_unico");
    const altra = await creaCasa(prova.db, paola, { via: "Via dei Tigli", civico: "14", interno: "3", comune: "Bologna" });
    expect(altra.esito).toBe("creata");
  });

  test("due richieste insieme per la stessa casa nuova: una casa sola", async () => {
    const esiti = await Promise.all(
      Array.from({ length: 5 }, () => creaCasa(prova.db, sara, { via: "Via Castiglione", civico: "7", interno: "", comune: "Bologna" })),
    );
    expect(esiti.filter((e) => e.esito === "creata")).toHaveLength(1);
    expect(new Set(esiti.map((e) => ("id" in e ? e.id : "")))).toHaveProperty("size", 1);
  });

  // Revisione OCR della 2b: la chiave toglieva anche la barra fra due cifre, e «18/2» diventava «182».
  test("«18/2» e «182» sono due civici diversi; «14/A» e «14 a» lo stesso", async () => {
    const via = { via: "Via San Felice", interno: "", comune: "Bologna" };
    expect((await creaCasa(prova.db, sara, { ...via, civico: "18/2" })).esito).toBe("creata");
    expect((await creaCasa(prova.db, sara, { ...via, civico: "182" })).esito).toBe("creata");
    expect((await creaCasa(prova.db, sara, { ...via, civico: "18 / 2" })).esito).toBe("gia-in-connetto");
    expect((await creaCasa(prova.db, sara, { ...via, civico: "14/A" })).esito).toBe("creata");
    expect((await creaCasa(prova.db, sara, { ...via, civico: "14 a" })).esito).toBe("gia-in-connetto");
  });

  // Revisione OCR della 2b: pg_dump e pg_restore lavorano con il search_path vuoto, e la colonna calcolata della chiave si
  // ricalcola mentre le case si ricaricano. Senza lo schema scritto nella funzione la tabella delle case restava vuota.
  // I trigger, invece, pg_restore li crea dopo i dati: qui si spengono dentro la transazione, che poi si annulla.
  test("la chiave dell'indirizzo si calcola anche con il search_path vuoto, come in un ripristino da una copia", async () => {
    const client = await prova.pool.connect();
    try {
      await client.query("begin");
      await client.query("alter table public.casa disable trigger user");
      await client.query("set local search_path = ''");
      const { rows } = await client.query<{ chiave: string }>(
        `insert into public.casa (agenzia_id, via, civico, comune) values ('${ID_AGENZIA}', 'Via del Ripristino', '1', 'Bologna')
         returning chiave_dell_indirizzo as chiave`,
      );
      expect(rows[0]?.chiave).toBe("via del ripristino|1||bologna");
    } finally {
      await client.query("rollback");
      client.release();
    }
  });
});

describe("persone della casa senza doppioni", () => {
  let pratello: string;
  beforeAll(async () => {
    const creata = await creaCasa(prova.db, sara, PRATELLO);
    if (creata.esito !== "creata") throw new Error(creata.esito);
    pratello = creata.id;
  });

  test("Marta, scelta fra le persone dell'agenzia, diventa proprietaria; una seconda volta no", async () => {
    expect(await aggiungiAllaCasa(prova.db, sara, pratello, { ruolo: "proprietario", personaId: MARTA }, OGGI)).toEqual({ esito: "aggiunta" });
    expect(await aggiungiAllaCasa(prova.db, sara, pratello, { ruolo: "proprietario", personaId: MARTA }, OGGI)).toEqual({ esito: "gia-c-e" });
    expect(await conta("proprieta", `casa_id = '${pratello}' and persona_id = '${MARTA}'`)).toBe(1);
  });

  test("Paolo Gentile come persona nuova: Connetto chiede se è la stessa persona, e non la crea", async () => {
    const prima = await conta("persona");
    const esito = await aggiungiPersonaNuova(
      prova.db,
      sara,
      pratello,
      { ruolo: "proprietario", id: crypto.randomUUID(), nome: " paolo ", cognome: "GENTILE", altra: false },
      OGGI,
    );
    expect(esito).toEqual({
      esito: "stessa-persona",
      uguali: [{ id: PAOLO, nome: "Paolo", cognome: "Gentile", riga: "possiede Via dei Tigli 14, int. 3, Bologna" }],
      altre: false,
    });
    expect(await conta("persona")).toBe(prima);
    // «Sì, usa questa».
    expect(await aggiungiAllaCasa(prova.db, sara, pratello, { ruolo: "proprietario", personaId: PAOLO }, OGGI)).toEqual({ esito: "aggiunta" });
    expect(await conta("persona")).toBe(prima);
  });

  test("anche senza accenti o con lettere diverse nelle maiuscole è la stessa persona da chiedere", async () => {
    await prova.pool.query(`insert into persona (agenzia_id, nome, cognome) values ('${ID_AGENZIA}', 'Niccolò', 'Pàstori')`);
    const esito = await aggiungiPersonaNuova(
      prova.db,
      sara,
      pratello,
      { ruolo: "inquilino", id: crypto.randomUUID(), nome: "niccolo", cognome: "pastori", altra: false },
      OGGI,
    );
    expect(esito.esito).toBe("stessa-persona");
  });

  test("Chiara Monti, persona nuova, diventa inquilina con nome e cognome; il secondo invio dello stesso modulo non la raddoppia", async () => {
    const modulo = { ruolo: "inquilino" as const, id: crypto.randomUUID(), nome: "Chiara", cognome: "Monti", altra: false };
    expect(await aggiungiPersonaNuova(prova.db, sara, pratello, modulo, OGGI)).toEqual({ esito: "aggiunta", personaId: modulo.id });
    expect(await aggiungiPersonaNuova(prova.db, sara, pratello, modulo, OGGI)).toEqual({ esito: "aggiunta", personaId: modulo.id });
    expect(await conta("persona", `nome = 'Chiara' and cognome = 'Monti'`)).toBe(1);
    expect(await conta("inquilino", `persona_id = '${modulo.id}'`)).toBe(1);
    // Nessun account: email e cellulare si scrivono al banco (scelta dell'agente D).
    expect(await conta("account", `persona_id = '${modulo.id}'`)).toBe(0);
  });

  test("«No, è un'altra persona» crea l'omonimo; senza nome o cognome no", async () => {
    const modulo = { ruolo: "inquilino" as const, id: crypto.randomUUID(), nome: "Chiara", cognome: "Monti", altra: false };
    expect((await aggiungiPersonaNuova(prova.db, sara, pratello, modulo, OGGI)).esito).toBe("stessa-persona");
    expect(await aggiungiPersonaNuova(prova.db, sara, pratello, { ...modulo, altra: true }, OGGI)).toEqual({ esito: "aggiunta", personaId: modulo.id });
    expect(await conta("persona", `nome = 'Chiara' and cognome = 'Monti'`)).toBe(2);
    expect((await aggiungiPersonaNuova(prova.db, sara, pratello, { ...modulo, id: crypto.randomUUID(), nome: " " }, OGGI)).esito).toBe("nome-mancante");
    expect((await aggiungiPersonaNuova(prova.db, sara, pratello, { ...modulo, id: crypto.randomUUID(), cognome: "" }, OGGI)).esito).toBe(
      "cognome-mancante",
    );
  });

  test("un identificativo già di un'altra persona non la cambia né la lega alla casa", async () => {
    const esito = await aggiungiPersonaNuova(
      prova.db,
      sara,
      pratello,
      { ruolo: "inquilino", id: ID_BRUNO, nome: "Bruno", cognome: "Esterni", altra: true },
      OGGI,
    );
    expect(esito).toEqual({ esito: "non-trovata" });
    expect(await conta("inquilino", `persona_id = '${ID_BRUNO}'`)).toBe(0);
  });

  test("la scheda: più proprietari, ciascuno con il suo regime, e la locazione in corso con i mancanti", async () => {
    const scheda = await schedaDellaCasa(prova.db, sara, pratello, OGGI);
    expect(scheda?.indirizzo).toBe("Via del Pratello 12, int. 2, Bologna");
    expect(scheda?.attiva).toBe(false);
    expect(scheda?.proprietari.map(nomeDellaParte)).toEqual(["Marta Ferri", "Paolo Gentile"]);
    expect(scheda?.inquilini.map(nomeDellaParte)).toEqual(["Chiara Monti", "Chiara Monti"]);
    expect(scheda?.mancanti).toContain("decorrenza");
    expect(scheda?.mancanti).toContain("canone");
  });
});

describe("la locazione in corso: importi e date", () => {
  let casaId: string;
  let chiara: string;
  beforeAll(async () => {
    const creata = await creaCasa(prova.db, sara, { via: "Via Galliera", civico: "5", interno: "1", comune: "Bologna" });
    if (creata.esito !== "creata") throw new Error(creata.esito);
    casaId = creata.id;
    await aggiungiAllaCasa(prova.db, sara, casaId, { ruolo: "proprietario", personaId: MARTA }, OGGI);
    await aggiungiAllaCasa(prova.db, sara, casaId, { ruolo: "proprietario", personaId: PAOLO }, OGGI);
    chiara = crypto.randomUUID();
    await aggiungiPersonaNuova(prova.db, sara, casaId, { ruolo: "inquilino", id: chiara, nome: "Chiara", cognome: "Galliera", altra: true }, OGGI);
  });

  const campi = (altri: Record<string, string> = {}) => ({
    tipo: "4+4",
    stipula: "",
    decorrenza: "2027-02-01",
    durata: "4 anni",
    canone: "850",
    oneri: "60,00",
    giornoDiScadenza: "5",
    [`regime-${MARTA}`]: "cedolare",
    [`regime-${PAOLO}`]: "ordinario",
    [`ingresso-${chiara}`]: "2027-02-01",
    registro: "",
    registrazione: "",
    istat: "",
    deposito: "1.700",
    depositoPresso: "proprietario",
    assicurazione: "",
    assicurazioneMese: "",
    ...altri,
  });

  test("canone «850» e oneri «60,00» diventano i centesimi esatti; i vuoti restano da inserire", async () => {
    expect(await salvaLocazione(prova.db, sara, casaId, campi())).toEqual({ esito: "salvata", attivata: false });
    const scheda = await schedaDellaCasa(prova.db, sara, casaId, OGGI);
    expect(scheda?.locazione).toMatchObject({ dal: "2027-02-01", canone: 85000, oneri: 6000, giornoDiScadenza: 5, durataMesi: 48, deposito: 170000 });
    expect(scheda?.proprietari.map((p) => p.regime)).toEqual(["cedolare", "ordinario"]);
    expect(scheda?.inquilini.map((p) => p.dal)).toEqual(["2027-02-01"]);
    expect(scheda?.mancanti).toEqual(["stipula", "registro", "registrazione", "istat"]);
  });

  test("l'ingresso dell'inquilina prima della decorrenza: il modulo lo dice e non salva niente", async () => {
    const esito = await salvaLocazione(prova.db, sara, casaId, campi({ canone: "900", [`ingresso-${chiara}`]: "01/01/2027" }));
    expect(esito).toEqual({ esito: "errori", errori: { [`ingresso-${chiara}`]: "prima-della-decorrenza" } });
    const scheda = await schedaDellaCasa(prova.db, sara, casaId, OGGI);
    expect(scheda?.locazione?.canone).toBe(85000);
  });

  test("un importo o una data che non si leggono: il modulo dice quali", async () => {
    const esito = await salvaLocazione(prova.db, sara, casaId, campi({ canone: "ottocento", decorrenza: "31/02/2027", durata: "tanti" }));
    expect(esito).toEqual({ esito: "errori", errori: { canone: "non-valido", decorrenza: "non-valida", durata: "non-valida" } });
  });

  test("il database rifiuta un inquilino fuori dalle date della locazione, anche senza il modulo", async () => {
    const locazione = (await prova.pool.query<{ id: string }>(`select id from locazione where casa_id = '${casaId}'`)).rows[0]?.id;
    expect(await rifiutata(`update inquilino set dal = '2027-01-01' where persona_id = '${chiara}'`)).toBe("inquilino_dentro_la_locazione");
    expect(await rifiutata(`update locazione set dal = '2027-03-01' where id = '${locazione ?? ""}'`)).toBe("inquilino_dentro_la_locazione");
    expect(await rifiutata(`update locazione set al = '2026-12-31' where id = '${locazione ?? ""}'`)).not.toBe("accettata");
  });

  // Revisione OCR della 2b: con l'importo vuoto il controllo dava «sconosciuto», e il database lo lasciava passare.
  test("il database rifiuta «presso» senza l'importo del deposito", async () => {
    expect(await rifiutata(`update locazione set deposito = null, deposito_presso = 'agenzia' where casa_id = '${casaId}'`)).toBe(
      "locazione_deposito_presso",
    );
  });

  test("il database rifiuta due locazioni della stessa casa che si sovrappongono", async () => {
    expect(
      await rifiutata(`insert into locazione (casa_id, agenzia_id, dal, al) values ('${ID_TIGLI}', '${ID_AGENZIA}', '2023-06-01', '2024-03-31')`),
    ).toBe("locazioni_della_casa_separate");
    expect(await rifiutata(`insert into locazione (casa_id, agenzia_id, dal) values ('${ID_TIGLI}', '${ID_AGENZIA}', '2030-01-01')`)).toBe(
      "locazioni_della_casa_separate",
    );
    expect(
      await rifiutata(`insert into locazione (casa_id, agenzia_id, dal, al) values ('${ID_TIGLI}', '${ID_AGENZIA}', '2024-01-01', '2024-01-31')`),
    ).toBe("accettata");
  });
});

// Revisione OCR della 2b: senza versioni né fatti nel quaderno (PRODUCT.md §7), un cambio sulla casa attiva cancellava
// il dato di prima, e un proprietario aggiunto per sbaglio vedeva subito la casa. Finché non ci sono, la scheda di una
// casa attiva non cambia persone né locazione (ARCHITECTURE.md, «Esiti della sessione 2b»).
describe("una casa attiva non si cambia ancora dalla scheda: persone, e ciò che è già scritto", () => {
  test("Via dei Tigli: nessun proprietario o inquilino in più, la locazione resta com'è", async () => {
    const prima = {
      proprieta: await conta("proprieta", `casa_id = '${ID_TIGLI}'`),
      inquilini: await conta("inquilino", `locazione_id = '${ID_LOCAZIONE_IN_CORSO}'`),
      persone: await conta("persona"),
      locazione: (await prova.pool.query(`select * from locazione where id = '${ID_LOCAZIONE_IN_CORSO}'`)).rows,
    };
    const giorgio = id("proprietario di un'altra casa");
    expect(await aggiungiAllaCasa(prova.db, sara, ID_TIGLI, { ruolo: "proprietario", personaId: giorgio }, OGGI)).toEqual({ esito: "casa-attiva" });
    expect(await aggiungiAllaCasa(prova.db, sara, ID_TIGLI, { ruolo: "inquilino", personaId: giorgio }, OGGI)).toEqual({ esito: "casa-attiva" });
    expect(
      await aggiungiPersonaNuova(
        prova.db,
        sara,
        ID_TIGLI,
        { ruolo: "inquilino", id: crypto.randomUUID(), nome: "Nuova", cognome: "Inquilina", altra: true },
        OGGI,
      ),
    ).toEqual({ esito: "casa-attiva" });
    // Della locazione si riempie solo ciò che manca (4d, tests/locazione-dopo-l-attivazione.test.ts): il canone c'è già.
    expect(await salvaLocazione(prova.db, sara, ID_TIGLI, { canone: "1", decorrenza: "" }, OGGI)).toEqual({ esito: "completata", scritto: false, giaScritto: true });
    expect({
      proprieta: await conta("proprieta", `casa_id = '${ID_TIGLI}'`),
      inquilini: await conta("inquilino", `locazione_id = '${ID_LOCAZIONE_IN_CORSO}'`),
      persone: await conta("persona"),
      locazione: (await prova.pool.query(`select * from locazione where id = '${ID_LOCAZIONE_IN_CORSO}'`)).rows,
    }).toEqual(prima);
  });
});

describe("coda e «Aperti di recente»", () => {
  test("le case non ancora attive sono «Attivazioni da completare», con il primo proprietario e cosa manca", async () => {
    // La coda mostra le dieci case che aspettano da più tempo (sessione 6d), e le prove qui sopra ne hanno create di più.
    await prova.pool.query("update casa set creata_il = creata_il - interval '1 day' where via = 'Via del Pratello' and civico = '12'");
    const voci = (await laCoda(prova.db, sara)).attivazioni.elenco;
    const pratello = voci.find((v) => v.indirizzo === "Via del Pratello 12, int. 2, Bologna");
    expect(pratello).toMatchObject({ chi: "Marta Ferri", manca: "mancano l'incarico di gestione e i dati del canone" });
    expect(voci.some((v) => v.indirizzo.startsWith("Via dei Tigli 14, int. 3"))).toBe(false);
    expect((await laCoda(prova.db, paola)).attivazioni.elenco.some((v) => v.indirizzo.startsWith("Via del Pratello"))).toBe(false);
  });

  test("una casa aperta entra fra gli «Aperti di recente», con chi la possiede e chi ci abita", async () => {
    await prova.pool.query("update account_di_lavoro set aperti_di_recente = null");
    await segnaAperta(prova.db, sara, ID_TIGLI, "casa");
    await segnaAperta(prova.db, sara, MARTA, "persona");
    await segnaAperta(prova.db, paola, ID_TIGLI, "casa");
    expect(await apertiDiRecente(prova.db, sara, OGGI)).toEqual([
      { tipo: "persona", id: MARTA, nome: "Marta", cognome: "Ferri", riga: expect.stringContaining("possiede Via dei Tigli 14") as string },
      {
        tipo: "casa",
        id: ID_TIGLI,
        indirizzo: "Via dei Tigli 14, int. 3, Bologna",
        chi: "di Marta Ferri e Paolo Gentile · ci abitano Luca Benassi e Anna Galli",
      },
    ]);
    expect(await apertiDiRecente(prova.db, paola, OGGI)).toEqual([]);
  });
});
