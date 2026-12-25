import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { caricaViaDeiTigli, PERSONE, type Tipo } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { aggiungiAllaCasa, aggiungiPersonaNuova, creaCasa, salvaLocazione } from "../src/lavoro/case.server";
import { laCoda } from "../src/lavoro/coda.server";
import { databaseVuoto } from "./aiuto";

// La coda della sessione 2c (DESIGN.md, «Spazio dell'operatore», «Lavoro in coda»; scelta dell'agente H del pezzo 2):
// in cima «voci in coda» e «registrato oggi». «Registrato oggi» conta i fatti di oggi scritti nel quaderno dagli
// operatori dell'agenzia (decisione dell'utente del 20/12/2026): anche casa creata, persone aggiunte e locazione
// salvata, che dalla 2c entrano nel quaderno. Solo dati inventati.

const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const id = (tipo: Tipo) => PERSONE.find((p) => p.tipo === tipo)?.id ?? "";
const MARTA = id("proprietario");
const PRATELLO = { via: "Via del Pratello", civico: "12", interno: "2", comune: "Bologna" };
const NUOVA = "00000000-0000-4000-8000-0000000003c1";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let paola: Operatore;
let pratello = "";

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

const fatti = async (dove: string) =>
  (await prova.pool.query<{ voce: string; tipo: string; casa_id: string | null; locazione_id: string | null; persona_id: string | null }>(
    `select voce, tipo, casa_id, locazione_id, persona_id from fatto where ${dove} order by il, id`,
  )).rows;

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
     insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true);`,
  );
  sara = await operatore(ID_SARA);
  paola = await operatore(ID_PAOLA);
});

afterAll(async () => {
  await prova.chiudi();
});

describe("i numeri in cima alla coda", () => {
  test("con la coda vuota: nessuna voce e niente registrato oggi", async () => {
    const coda = await laCoda(prova.db, sara);
    expect(coda).toMatchObject({ vociInCoda: 0, registratoOggi: 0, consegne: { quante: 0, elenco: [] }, attivazioni: { quante: 0, elenco: [] }, registrati: [], altriRegistrati: 0 });
  });

  test("ogni passo della casa nuova è un fatto nel quaderno, una volta sola", async () => {
    const creata = await creaCasa(prova.db, sara, PRATELLO);
    if (creata.esito !== "creata") throw new Error(creata.esito);
    pratello = creata.id;
    // La stessa casa scritta di nuovo, la stessa proprietaria scelta di nuovo: nessun fatto in più.
    expect((await creaCasa(prova.db, sara, { ...PRATELLO, interno: "int. 2" })).esito).toBe("gia-in-connetto");
    expect(await aggiungiAllaCasa(prova.db, sara, pratello, { ruolo: "proprietario", personaId: MARTA })).toEqual({ esito: "aggiunta" });
    expect(await aggiungiAllaCasa(prova.db, sara, pratello, { ruolo: "proprietario", personaId: MARTA })).toEqual({ esito: "gia-c-e" });
    const chiara = { ruolo: "inquilino" as const, id: NUOVA, nome: "Chiara", cognome: "Monti", altra: false };
    expect((await aggiungiPersonaNuova(prova.db, sara, pratello, chiara)).esito).toBe("aggiunta");
    // Il secondo invio dello stesso modulo non raddoppia né la persona né il fatto.
    expect((await aggiungiPersonaNuova(prova.db, sara, pratello, chiara)).esito).toBe("aggiunta");
    expect((await salvaLocazione(prova.db, sara, pratello, { canone: "850", [`regime-${MARTA}`]: "cedolare" })).esito).toBe("salvata");
    // Salvata uguale: niente cambia, niente si scrive. Un errore nel modulo non scrive niente.
    expect((await salvaLocazione(prova.db, sara, pratello, { canone: "850,00", [`regime-${MARTA}`]: "cedolare" })).esito).toBe("salvata");
    expect((await salvaLocazione(prova.db, sara, pratello, { canone: "otto" })).esito).toBe("errori");

    const scritti = await fatti(`da_lavoro_id = '${ID_SARA}'`);
    const locazione = scritti.at(-1)?.locazione_id ?? null;
    expect(locazione).not.toBeNull();
    expect(scritti).toEqual([
      { voce: "incarico-di-gestione", tipo: "casa-creata", casa_id: pratello, locazione_id: null, persona_id: null },
      { voce: "incarico-di-gestione", tipo: "proprietario-aggiunto", casa_id: pratello, locazione_id: null, persona_id: MARTA },
      { voce: "contratto", tipo: "inquilino-aggiunto", casa_id: null, locazione_id: locazione, persona_id: NUOVA },
      { voce: "contratto", tipo: "locazione-salvata", casa_id: null, locazione_id: locazione, persona_id: null },
    ]);
    // Cambia solo il regime di Marta: anche questo è un salvataggio della locazione.
    expect((await salvaLocazione(prova.db, sara, pratello, { canone: "850", [`regime-${MARTA}`]: "ordinario" })).esito).toBe("salvata");
    expect((await fatti(`da_lavoro_id = '${ID_SARA}'`)).length).toBe(5);
  });

  test("«voci in coda» conta le case da attivare dell'agenzia, non quelle attive né quelle di un'altra agenzia", async () => {
    // Via del Pratello 12 per Sara; per Paola una casa non attiva della sua agenzia, che per Sara non conta.
    expect((await creaCasa(prova.db, paola, { via: "Via Lontana", civico: "3", interno: "", comune: "Modena" })).esito).toBe("creata");
    const diSara = await laCoda(prova.db, sara);
    expect(diSara.vociInCoda).toBe(1);
    expect(diSara.attivazioni.elenco).toEqual([
      { id: pratello, indirizzo: "Via del Pratello 12, int. 2, Bologna", chi: "Marta Ferri", manca: "mancano l'incarico di gestione e i dati del canone" },
    ]);
    const diPaola = await laCoda(prova.db, paola);
    expect(diPaola.vociInCoda).toBe(1);
    expect(diPaola.attivazioni.elenco.map((a) => a.indirizzo)).toEqual(["Via Lontana 3, Modena"]);
  });

  test("«registrato oggi» conta i fatti di oggi dell'agenzia: non quelli di ieri né quelli di un'altra agenzia", async () => {
    // Un fatto di ieri (un accesso fermato) non conta; quello di oggi sì.
    await prova.pool.query(
      `insert into fatto (voce, tipo, fonte, da_lavoro_id, persona_id, motivo, il)
       values ('accesso', 'fermato', 'banco', '${ID_SARA}', '${MARTA}', 'chiesto', now() - interval '1 day'),
              ('accesso', 'riaperto', 'banco', '${ID_SARA}', '${MARTA}', 'chiesto', now())`,
    );
    expect((await laCoda(prova.db, sara)).registratoOggi).toBe(6);
    // Paola ha creato una casa nella sua agenzia: un fatto suo, che Sara non conta.
    expect((await laCoda(prova.db, paola)).registratoOggi).toBe(1);
  });

  // Al massimo 10 righe per gruppo (sessione 6d): il tempo della coda è quasi tutto nel disegnare le righe, e con 20 una
  // macchina lenta arrivava al limite (ARCHITECTURE.md, «Esiti della sessione 6c»).
  test("il numero conta tutte le case da attivare, anche oltre le 10 dell'elenco", async () => {
    await prova.pool.query(
      `insert into casa (agenzia_id, via, civico, comune)
       select '${ID_ALTRA_AGENZIA}', 'Via Lunga', n::text, 'Modena' from generate_series(1, 25) n`,
    );
    const diPaola = await laCoda(prova.db, paola);
    expect(diPaola.vociInCoda).toBe(26);
    expect(diPaola.attivazioni.elenco).toHaveLength(10);
    expect((await laCoda(prova.db, sara)).vociInCoda).toBe(1);
  });
});

describe("il registrato di oggi, con la coda vuota", () => {
  test("una riga per fatto, dal più recente, con cosa, dove, chi e dove si apre", async () => {
    const { registrati } = await laCoda(prova.db, sara);
    const casa = `/lavoro/case/${pratello}`;
    expect(registrati.map(({ cosa, dove, chi, a }) => ({ cosa, dove, chi, a }))).toEqual([
      { cosa: "Accesso riaperto", dove: "Marta Ferri", chi: "Sara Bianchi", a: `/lavoro/persone/${MARTA}` },
      { cosa: "Locazione salvata", dove: "Via del Pratello 12, int. 2, Bologna", chi: "Sara Bianchi", a: casa },
      { cosa: "Locazione salvata", dove: "Via del Pratello 12, int. 2, Bologna", chi: "Sara Bianchi", a: casa },
      { cosa: "Chiara Monti fra gli inquilini", dove: "Via del Pratello 12, int. 2, Bologna", chi: "Sara Bianchi", a: casa },
      { cosa: "Marta Ferri fra i proprietari", dove: "Via del Pratello 12, int. 2, Bologna", chi: "Sara Bianchi", a: casa },
      { cosa: "Scheda della casa creata", dove: "Via del Pratello 12, int. 2, Bologna", chi: "Sara Bianchi", a: casa },
    ]);
    expect(registrati.every((r) => /^\d{2}:\d{2}$/.test(r.ora))).toBe(true);
    // Di Paola solo la sua casa: niente di Sara.
    expect((await laCoda(prova.db, paola)).registrati.map((r) => r.dove)).toEqual(["Via Lontana 3, Modena"]);
  });

  test("al massimo 10 righe, con quante altre ci sono", async () => {
    await prova.pool.query(
      `insert into fatto (voce, tipo, fonte, da_lavoro_id, persona_id, motivo)
       select 'accesso', 'riaperto', 'banco', '${ID_SARA}', '${MARTA}', 'chiesto' from generate_series(1, 20)`,
    );
    const coda = await laCoda(prova.db, sara);
    expect(coda.registratoOggi).toBe(26);
    expect(coda.registrati).toHaveLength(10);
    expect(coda.altriRegistrati).toBe(16);
  });
});

describe("il quaderno della casa nel database", () => {
  test("un fatto della casa senza la casa, o con i dettagli dell'accesso, è rifiutato", async () => {
    const base = `insert into fatto (voce, tipo, fonte, da_lavoro_id`;
    expect(await rifiutata(`${base}) values ('incarico-di-gestione', 'casa-creata', 'banco', '${ID_SARA}')`)).toBe("fatto_voce_e_tipo");
    expect(await rifiutata(`${base}, casa_id) values ('contratto', 'locazione-salvata', 'banco', '${ID_SARA}', '${pratello}')`)).toBe(
      "fatto_voce_e_tipo",
    );
    expect(
      await rifiutata(`${base}, casa_id, persona_id) values ('incarico-di-gestione', 'casa-creata', 'banco', '${ID_SARA}', '${pratello}', '${MARTA}')`),
    ).toBe("fatto_voce_e_tipo");
    expect(await rifiutata(`${base}, casa_id, motivo) values ('incarico-di-gestione', 'casa-creata', 'banco', '${ID_SARA}', '${pratello}', 'altro')`)).toBe(
      "fatto_della_casa_senza_dettagli",
    );
    // Un fatto dell'accesso resta della persona.
    expect(await rifiutata(`${base}, casa_id, persona_id, motivo) values ('accesso', 'riaperto', 'banco', '${ID_SARA}', '${pratello}', '${MARTA}', 'chiesto')`)).toBe(
      "fatto_voce_e_tipo",
    );
    // E non si cambia, come gli altri.
    expect(await rifiutata(`update fatto set tipo = 'casa-creata' where tipo = 'locazione-salvata'`)).toMatch(/non si/);
  });
});
