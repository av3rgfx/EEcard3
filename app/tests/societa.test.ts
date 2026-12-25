import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { partitaIvaInventata } from "../prova/dati-grandi";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI, PERSONE, type Tipo } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { aggiungiAllaCasa, aggiungiPersonaNuova, creaCasa, salvaLocazione, schedaDellaCasa } from "../src/lavoro/case.server";
import { laCoda } from "../src/lavoro/coda.server";
import { leggiPartitaIva } from "../src/lavoro/partita-iva";
import { apertiDiRecente, cerca, segnaAperta } from "../src/lavoro/persone.server";
import { nuovaCasaDallaRicerca } from "../src/lavoro/ricerca";
import { aggiungiSocietaNuova, modificaLaSocieta, paginaDellaSocieta } from "../src/lavoro/societa.server";
import { databaseVuoto } from "./aiuto";

// La casa di una società (pezzo 2-bis, sessione 2-bis a; PRODUCT.md §10.2 e DESIGN.md, «La casa di una società»,
// decisioni dell'utente del 20/12/2026; scelte dell'agente A, B, G, H, I, K e N del ticket
// .scratch/casa-di-una-societa/01-revisione-societa.md): la società fra i proprietari o gli inquilini, senza doppioni per
// partita IVA, con la cifra di controllo; il regime «società» fisso; rapporti solo nella stessa agenzia; una casa attiva
// che la rifiuta; la sua pagina, il quaderno, la coda e gli «Aperti di recente». Solo dati inventati: la partita IVA
// 01234565008 ha il codice d'ufficio «500», che non esiste; le altre i codici da 501 a 503, che non esistono nemmeno.

const OGGI = "2027-01-18";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_CASA_LONTANA = "00000000-0000-4000-8000-0000000001f1";
const ID_SOCIETA_LONTANA = "00000000-0000-4000-8000-0000000004f1";
const PIVA = "01234565008";
const id = (tipo: Tipo) => PERSONE.find((p) => p.tipo === tipo)?.id ?? "";
const MARTA = id("proprietario");
const GLICINI = { ragioneSociale: "Glicini Immobiliare S.r.l.", partitaIva: PIVA, via: "Via Riva di Reno", civico: "40", comune: "Bologna" };

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let paola: Operatore;
let glicini8: string;
let glicini10: string;
let glicini: string;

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

// Il nome del vincolo che rifiuta un'istruzione, o «accettata».
const rifiutata = async (istruzione: string) => {
  try {
    await prova.pool.query(istruzione);
  } catch (e) {
    return (e as { constraint?: string; message: string }).constraint ?? (e as Error).message;
  }
  return "accettata";
};

const nuovaCasa = async (via: string, civico: string) => {
  const creata = await creaCasa(prova.db, sara, { via, civico, interno: "", comune: "Bologna" });
  if (creata.esito !== "creata") throw new Error(creata.esito);
  return creata.id;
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
     insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
       values ('${ID_SOCIETA_LONTANA}', '${ID_ALTRA_AGENZIA}', 'Lontana S.p.A.', '07431105019', 'Via Lontana', '1', 'Modena');`,
  );
  sara = await operatore(ID_SARA);
  paola = await operatore(ID_PAOLA);
  glicini8 = await nuovaCasa("Via dei Glicini", "8");
  glicini10 = await nuovaCasa("Via dei Glicini", "10");
});

afterAll(async () => {
  await prova.chiudi();
});

describe("la partita IVA (scelta A)", () => {
  test("11 cifre con la cifra di controllo, scritta con o senza «IT» e spazi", () => {
    expect(leggiPartitaIva("01234565008")).toEqual({ partitaIva: PIVA });
    expect(leggiPartitaIva("IT 01234565008")).toEqual({ partitaIva: PIVA });
    expect(leggiPartitaIva(" it01234565008 ")).toEqual({ partitaIva: PIVA });
    expect(leggiPartitaIva("012 345 650 08")).toEqual({ partitaIva: PIVA });
    expect(leggiPartitaIva("07431105019")).toEqual({ partitaIva: "07431105019" });
  });

  test("una cifra sbagliata, troppe o poche cifre, lettere o niente: non si legge, e dice perché", () => {
    expect(leggiPartitaIva("01234565003")).toEqual({ errore: "controllo" });
    expect(leggiPartitaIva("01234565080")).toEqual({ errore: "controllo" });
    expect(leggiPartitaIva("0123456500")).toEqual({ errore: "cifre" });
    expect(leggiPartitaIva("012345650088")).toEqual({ errore: "cifre" });
    expect(leggiPartitaIva("0123456500A")).toEqual({ errore: "cifre" });
    expect(leggiPartitaIva("DE 123456789")).toEqual({ errore: "cifre" });
    expect(leggiPartitaIva("   ")).toEqual({ errore: "manca" });
  });

  test("il database rifiuta una partita IVA senza la cifra di controllo giusta, anche senza il modulo", async () => {
    expect(
      await rifiutata(
        `insert into societa (agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
         values ('${ID_AGENZIA}', 'Sbagliata S.r.l.', '01234565003', 'Via Uno', '1', 'Bologna')`,
      ),
    ).toBe("societa_partita_iva_valida");
    expect(
      await rifiutata(
        `insert into societa (agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
         values ('${ID_AGENZIA}', 'Con IT S.r.l.', 'IT01234565008', 'Via Uno', '1', 'Bologna')`,
      ),
    ).toBe("societa_partita_iva_valida");
  });

  test("dal foglio: con una cifra sbagliata non si crea niente, e il foglio dice quale campo correggere", async () => {
    const prima = await conta("societa");
    expect(
      await aggiungiSocietaNuova(prova.db, sara, glicini8, { ruolo: "proprietario", id: crypto.randomUUID(), ...GLICINI, partitaIva: "01234565003" }, OGGI),
    ).toEqual({ esito: "errori", errori: { partitaIva: "controllo" } });
    expect(
      await aggiungiSocietaNuova(
        prova.db,
        sara,
        glicini8,
        { ruolo: "proprietario", id: crypto.randomUUID(), ragioneSociale: " ", partitaIva: "", via: "", civico: "", comune: "" },
        OGGI,
      ),
    ).toEqual({ esito: "errori", errori: { ragioneSociale: "manca", partitaIva: "manca", via: "manca", civico: "manca", comune: "manca" } });
    expect(await conta("societa")).toBe(prima);
    expect(await conta("proprieta", `casa_id = '${glicini8}'`)).toBe(0);
  });
});

describe("nessuna società doppia", () => {
  test("Glicini Immobiliare, società nuova, è fra i proprietari di Via dei Glicini 8 con «Regime: Società (senza cedolare)»", async () => {
    const id = crypto.randomUUID();
    const esito = await aggiungiSocietaNuova(prova.db, sara, glicini8, { ruolo: "proprietario", id, ...GLICINI }, OGGI);
    expect(esito).toEqual({ esito: "aggiunta", societaId: id });
    glicini = id;
    const scheda = await schedaDellaCasa(prova.db, sara, glicini8, OGGI);
    expect(scheda?.proprietari).toEqual([
      { tipo: "societa", societaId: glicini, ragioneSociale: "Glicini Immobiliare S.r.l.", regime: "societa", dal: OGGI },
    ]);
    expect(scheda?.mancanti).not.toContain("regime");
  });

  test("lo stesso modulo inviato di nuovo non raddoppia né la società né la proprietà", async () => {
    expect(await aggiungiSocietaNuova(prova.db, sara, glicini8, { ruolo: "proprietario", id: glicini, ...GLICINI }, OGGI)).toEqual({
      esito: "aggiunta",
      societaId: glicini,
    });
    expect(await conta("societa", `partita_iva = '${PIVA}'`)).toBe(1);
    expect(await conta("proprieta", `casa_id = '${glicini8}'`)).toBe(1);
  });

  test("«GLICINI IMMOBILIARE SRL» con «IT 01234565008» per Via dei Glicini 10: è già in Connetto, e si usa quella", async () => {
    const esito = await aggiungiSocietaNuova(
      prova.db,
      sara,
      glicini10,
      { ruolo: "proprietario", id: crypto.randomUUID(), ...GLICINI, ragioneSociale: "GLICINI IMMOBILIARE SRL", partitaIva: "IT 01234565008" },
      OGGI,
    );
    expect(esito).toEqual({ esito: "gia-in-connetto", societa: { id: glicini, ragioneSociale: "Glicini Immobiliare S.r.l.", partitaIva: PIVA } });
    expect(await conta("societa", `partita_iva = '${PIVA}'`)).toBe(1);
    expect(await conta("proprieta", `casa_id = '${glicini10}'`)).toBe(0);
    expect(await aggiungiAllaCasa(prova.db, sara, glicini10, { ruolo: "proprietario", societaId: glicini }, OGGI)).toEqual({ esito: "aggiunta" });
    expect(await aggiungiAllaCasa(prova.db, sara, glicini10, { ruolo: "proprietario", societaId: glicini }, OGGI)).toEqual({ esito: "gia-c-e" });
    expect(await conta("proprieta", `casa_id = '${glicini10}' and societa_id = '${glicini}' and regime_fiscale = 'societa'`)).toBe(1);
  });

  test("di fretta, solo ragione sociale e una partita IVA che c'è già: è già in Connetto, senza chiedere la sede", async () => {
    const diFretta = { via: "", civico: "", comune: "" };
    const esito = await aggiungiSocietaNuova(
      prova.db,
      sara,
      glicini10,
      { ruolo: "inquilino", id: crypto.randomUUID(), ...diFretta, ragioneSociale: "GLICINI IMMOBILIARE SRL", partitaIva: "IT 01234565008" },
      OGGI,
    );
    expect(esito).toEqual({ esito: "gia-in-connetto", societa: { id: glicini, ragioneSociale: "Glicini Immobiliare S.r.l.", partitaIva: PIVA } });
    // La partita IVA di una società di un'altra agenzia non si rivela: restano i campi da scrivere.
    const lontana = await aggiungiSocietaNuova(
      prova.db,
      sara,
      glicini10,
      { ruolo: "inquilino", id: crypto.randomUUID(), ...diFretta, ragioneSociale: "Lontana", partitaIva: "07431105019" },
      OGGI,
    );
    expect(lontana).toEqual({ esito: "errori", errori: { via: "manca", civico: "manca", comune: "manca" } });
    expect(await conta("societa")).toBe(2);
  });

  test("due richieste insieme con la stessa partita IVA: una società sola, e l'altra «è già in Connetto»", async () => {
    const casa = await nuovaCasa("Via dei Glicini", "12");
    const altra = { ...GLICINI, ragioneSociale: "Tigli Gestioni S.r.l.", partitaIva: "07431105019" };
    const esiti = await Promise.all(
      [0, 1, 2].map(() => aggiungiSocietaNuova(prova.db, sara, casa, { ruolo: "proprietario", id: crypto.randomUUID(), ...altra }, OGGI)),
    );
    expect(esiti.filter((e) => e.esito === "aggiunta")).toHaveLength(1);
    expect(esiti.filter((e) => e.esito === "gia-in-connetto")).toHaveLength(2);
    expect(await conta("societa", `agenzia_id = '${ID_AGENZIA}' and partita_iva = '07431105019'`)).toBe(1);
    expect(await conta("proprieta", `casa_id = '${casa}'`)).toBe(1);
  });

  test("il database rifiuta la stessa partita IVA due volte nella stessa agenzia; un'altra agenzia può averla", async () => {
    expect(
      await rifiutata(
        `insert into societa (agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
         values ('${ID_AGENZIA}', 'Glicini bis', '${PIVA}', 'Via Due', '2', 'Bologna')`,
      ),
    ).toBe("societa_partita_iva_unica");
    expect(
      await rifiutata(
        `insert into societa (agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
         values ('${ID_ALTRA_AGENZIA}', 'Glicini di Modena', '${PIVA}', 'Via Due', '2', 'Modena')`,
      ),
    ).toBe("accettata");
  });

  test("una società inquilina: fra gli inquilini della locazione in corso, senza regime", async () => {
    const casa = await nuovaCasa("Via dei Glicini", "14");
    const id = crypto.randomUUID();
    const esito = await aggiungiSocietaNuova(
      prova.db,
      sara,
      casa,
      { ruolo: "inquilino", id, ragioneSociale: "Uffici Russo S.n.c.", partitaIva: "02345675025", via: "Via Saragozza", civico: "3", comune: "Bologna" },
      OGGI,
    );
    expect(esito).toEqual({ esito: "aggiunta", societaId: id });
    const scheda = await schedaDellaCasa(prova.db, sara, casa, OGGI);
    expect(scheda?.inquilini).toEqual([{ tipo: "societa", societaId: id, ragioneSociale: "Uffici Russo S.n.c.", dal: null, al: null }]);
    expect(scheda?.proprietari).toEqual([]);
  });
});

describe("il regime «società» è fisso (proposta 5)", () => {
  test("«cedolare» inviato a mano per la società nel foglio della locazione non cambia niente", async () => {
    expect(await salvaLocazione(prova.db, sara, glicini8, { [`regime-${glicini}`]: "cedolare", canone: "800" }, OGGI)).toEqual({ esito: "salvata", attivata: false });
    expect(await conta("proprieta", `casa_id = '${glicini8}' and regime_fiscale = 'societa'`)).toBe(1);
    expect(await conta("proprieta", `casa_id = '${glicini8}' and regime_fiscale is distinct from 'societa'`)).toBe(0);
  });

  test("il database rifiuta la cedolare, l'ordinario o il vuoto per una società, e «società» per una persona", async () => {
    expect(await rifiutata(`update proprieta set regime_fiscale = 'cedolare' where societa_id = '${glicini}'`)).toBe("proprieta_regime_fiscale");
    expect(await rifiutata(`update proprieta set regime_fiscale = 'ordinario' where societa_id = '${glicini}'`)).toBe("proprieta_regime_fiscale");
    expect(await rifiutata(`update proprieta set regime_fiscale = null where societa_id = '${glicini}'`)).toBe("proprieta_regime_fiscale");
    expect(await rifiutata(`update proprieta set regime_fiscale = 'societa' where persona_id = '${MARTA}'`)).toBe("proprieta_regime_fiscale");
  });
});

describe("rapporti solo nella stessa agenzia (scelta K)", () => {
  test("il database rifiuta una società di un'altra agenzia fra i proprietari o gli inquilini", async () => {
    expect(
      await rifiutata(
        `insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale)
         values ('${glicini8}', '${ID_SOCIETA_LONTANA}', '${ID_AGENZIA}', '2027-01-18', 'societa')`,
      ),
    ).toBe("proprieta_societa_della_stessa_agenzia");
    expect(
      await rifiutata(
        `insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale)
         values ('${glicini8}', '${ID_SOCIETA_LONTANA}', '${ID_ALTRA_AGENZIA}', '2027-01-18', 'societa')`,
      ),
    ).toBe("proprieta_casa_della_stessa_agenzia");
    expect(
      await rifiutata(
        `insert into inquilino (locazione_id, societa_id, agenzia_id)
         select id, '${ID_SOCIETA_LONTANA}', agenzia_id from locazione where casa_id = '${glicini8}' limit 1`,
      ),
    ).toBe("inquilino_societa_della_stessa_agenzia");
  });

  test("un rapporto è di una persona o di una società: mai di tutte e due, mai di nessuno", async () => {
    expect(
      await rifiutata(
        `insert into proprieta (casa_id, persona_id, societa_id, agenzia_id, dal, regime_fiscale)
         values ('${glicini8}', '${MARTA}', '${glicini}', '${ID_AGENZIA}', '2027-01-18', 'societa')`,
      ),
    ).toBe("proprieta_di_una_persona_o_di_una_societa");
    expect(
      await rifiutata(`insert into proprieta (casa_id, agenzia_id, dal) values ('${glicini8}', '${ID_AGENZIA}', '2027-01-18')`),
    ).toBe("proprieta_di_una_persona_o_di_una_societa");
    expect(
      await rifiutata(
        `insert into inquilino (locazione_id, agenzia_id) select id, agenzia_id from locazione where casa_id = '${glicini8}' limit 1`,
      ),
    ).toBe("inquilino_di_una_persona_o_di_una_societa");
  });

  test("una società non cambia agenzia sotto ai suoi rapporti", async () => {
    // Con una partita IVA che l'altra agenzia non ha: altrimenti si ferma prima, sulla partita IVA doppia.
    expect(await rifiutata(`update societa set agenzia_id = '${ID_ALTRA_AGENZIA}', partita_iva = '03456785033' where id = '${glicini}'`)).toBe(
      "proprieta_societa_della_stessa_agenzia",
    );
  });

  test("dalla scheda: Sara non aggiunge una società di un'altra agenzia, Paola non aggiunge la Glicini", async () => {
    expect(await aggiungiAllaCasa(prova.db, sara, glicini8, { ruolo: "inquilino", societaId: ID_SOCIETA_LONTANA }, OGGI)).toEqual({
      esito: "non-trovata",
    });
    expect(await aggiungiAllaCasa(prova.db, paola, ID_CASA_LONTANA, { ruolo: "proprietario", societaId: glicini }, OGGI)).toEqual({
      esito: "non-trovata",
    });
    // Un modulo con l'identificativo di una società di un'altra agenzia non la tocca e non la lega.
    expect(
      await aggiungiSocietaNuova(
        prova.db,
        sara,
        glicini8,
        { ruolo: "inquilino", id: ID_SOCIETA_LONTANA, ...GLICINI, ragioneSociale: "Lontana S.p.A.", partitaIva: "07431105019" },
        OGGI,
      ),
    ).toEqual({ esito: "non-trovata" });
    expect(await conta("inquilino", `societa_id = '${ID_SOCIETA_LONTANA}'`)).toBe(0);
    expect(await conta("proprieta", `casa_id = '${ID_CASA_LONTANA}'`)).toBe(0);
  });

  // Revisione di sicurezza della 2-bis d (bassa, integrità dei dati): l'identificativo scelto dal modulo non può essere
  // già di una persona o di una casa, e quello di una persona nuova non può essere già di una società.
  test("un modulo con l'identificativo di una persona o di una casa non crea una società, né il contrario", async () => {
    for (const giaUsato of [id("proprietario"), ID_TIGLI]) {
      expect(
        await aggiungiSocietaNuova(prova.db, sara, glicini8, { ruolo: "inquilino", id: giaUsato, ...GLICINI, partitaIva: "01111115000" }, OGGI),
      ).toEqual({ esito: "non-trovata" });
      expect(await conta("societa", `id = '${giaUsato}'`)).toBe(0);
    }
    expect(
      await aggiungiPersonaNuova(prova.db, sara, glicini8, { ruolo: "inquilino", id: glicini, nome: "Uno", cognome: "Doppio", altra: true }, OGGI),
    ).toEqual({ esito: "non-trovata" });
    expect(await conta("persona", `id = '${glicini}'`)).toBe(0);
  });
});

describe("una casa attiva rifiuta la società (scelta N)", () => {
  test("Via dei Tigli 14: né una società nuova né la Glicini fra i proprietari o gli inquilini", async () => {
    const prima = { societa: await conta("societa"), proprieta: await conta("proprieta"), inquilini: await conta("inquilino") };
    for (const ruolo of ["proprietario", "inquilino"] as const) {
      expect(await aggiungiAllaCasa(prova.db, sara, ID_TIGLI, { ruolo, societaId: glicini }, OGGI)).toEqual({ esito: "casa-attiva" });
      expect(
        await aggiungiSocietaNuova(
          prova.db,
          sara,
          ID_TIGLI,
          { ruolo, id: crypto.randomUUID(), ...GLICINI, ragioneSociale: "Nuova S.r.l.", partitaIva: "03456785033" },
          OGGI,
        ),
      ).toEqual({ esito: "casa-attiva" });
    }
    expect({ societa: await conta("societa"), proprieta: await conta("proprieta"), inquilini: await conta("inquilino") }).toEqual(prima);
  });
});

describe("la pagina della società (proposta 1, scelta B)", () => {
  test("i dati, le case e le modifiche, per l'operatore della sua agenzia", async () => {
    const pagina = await paginaDellaSocieta(prova.db, sara, glicini, OGGI);
    expect(pagina).toMatchObject({
      id: glicini,
      ragioneSociale: "Glicini Immobiliare S.r.l.",
      partitaIva: PIVA,
      via: "Via Riva di Reno",
      civico: "40",
      comune: "Bologna",
    });
    // Due proprietà dello stesso giorno: l'ordine fra loro non conta.
    expect(pagina?.case.map((c) => ({ casaId: c.casaId, indirizzo: c.indirizzo, rapporto: c.rapporto }))).toEqual(
      expect.arrayContaining([
        { casaId: glicini8, indirizzo: "Via dei Glicini 8, Bologna", rapporto: "proprietà" },
        { casaId: glicini10, indirizzo: "Via dei Glicini 10, Bologna", rapporto: "proprietà" },
      ]),
    );
    expect(pagina?.case).toHaveLength(2);
    expect(pagina?.modifiche.map((m) => [m.tipo, m.da])).toEqual([["societa-creata", "Sara Bianchi"]]);
  });

  test("per l'operatrice di un'altra agenzia la società non c'è, come una che non esiste", async () => {
    expect(await paginaDellaSocieta(prova.db, paola, glicini, OGGI)).toBeNull();
    expect(await paginaDellaSocieta(prova.db, sara, ID_SOCIETA_LONTANA, OGGI)).toBeNull();
    expect(await paginaDellaSocieta(prova.db, sara, "1 or 1=1", OGGI)).toBeNull();
  });

  test("«Modifica»: ogni dato cambiato entra nelle modifiche con com'era prima; un salvataggio senza cambi non scrive niente", async () => {
    const fatti = () => conta("fatto", `societa_id = '${glicini}'`);
    const prima = await fatti();
    expect(await modificaLaSocieta(prova.db, sara, glicini, { ...GLICINI })).toEqual({ esito: "modificata" });
    expect(await fatti()).toBe(prima);
    expect(
      await modificaLaSocieta(prova.db, sara, glicini, { ...GLICINI, ragioneSociale: "Glicini Immobiliare S.r.l. ", civico: "40/A" }),
    ).toEqual({ esito: "modificata" });
    const pagina = await paginaDellaSocieta(prova.db, sara, glicini, OGGI);
    expect(pagina?.civico).toBe("40/A");
    expect(pagina?.modifiche.map((m) => [m.tipo, m.prima])).toEqual([
      ["sede-cambiata", "Via Riva di Reno 40, Bologna"],
      ["societa-creata", null],
    ]);
  });

  // Basso aperto dalla 2-bis a, corretto nella 2-bis d: una parola spostata fra via e civico lascia uguale il testo
  // intero della sede, ma il dato salvato cambia, e il cambio entra nelle modifiche.
  test("«Modifica»: una parola spostata fra via e civico della sede entra nelle modifiche", async () => {
    const fatti = () => conta("fatto", `societa_id = '${glicini}' and tipo = 'sede-cambiata'`);
    expect(await modificaLaSocieta(prova.db, sara, glicini, { ...GLICINI })).toEqual({ esito: "modificata" });
    const prima = await fatti();
    expect(await modificaLaSocieta(prova.db, sara, glicini, { ...GLICINI, via: "Via Riva", civico: "di Reno 40" })).toEqual({ esito: "modificata" });
    expect(await fatti()).toBe(prima + 1);
    const pagina = await paginaDellaSocieta(prova.db, sara, glicini, OGGI);
    expect(pagina?.modifiche[0]).toMatchObject({ tipo: "sede-cambiata", prima: "Via Riva di Reno, civico 40, Bologna" });
    expect(await modificaLaSocieta(prova.db, sara, glicini, { ...GLICINI })).toEqual({ esito: "modificata" });
    expect(await fatti()).toBe(prima + 2);
  });

  test("«Modifica» con una partita IVA sbagliata o già di un'altra società non salva", async () => {
    expect(await modificaLaSocieta(prova.db, sara, glicini, { ...GLICINI, partitaIva: "01234565003" })).toEqual({
      esito: "errori",
      errori: { partitaIva: "controllo" },
    });
    expect(await modificaLaSocieta(prova.db, sara, glicini, { ...GLICINI, partitaIva: "07431105019" })).toEqual({
      esito: "gia-in-connetto",
      societa: { id: expect.any(String) as string, ragioneSociale: "Tigli Gestioni S.r.l.", partitaIva: "07431105019" },
    });
    expect(await modificaLaSocieta(prova.db, paola, glicini, { ...GLICINI, ragioneSociale: "Presa S.r.l." })).toEqual({ esito: "non-trovata" });
    expect((await paginaDellaSocieta(prova.db, sara, glicini, OGGI))?.partitaIva).toBe(PIVA);
  });
});

describe("quaderno, coda e «Aperti di recente» (scelte G, H, I)", () => {
  test("nella coda la casa nomina la società", async () => {
    const voci = (await laCoda(prova.db, sara)).attivazioni.elenco;
    expect(voci.find((v) => v.id === glicini8)).toMatchObject({ chi: "Glicini Immobiliare S.r.l.", manca: "mancano incarico, adesione e dati del canone" });
  });

  test("società creata e aggiunta fra i proprietari sono fatti del quaderno, e contano in «registrato oggi»", async () => {
    // La coda mostra gli ultimi dieci fatti di oggi (sessione 6d): qui restano solo quelli della società e della sua casa.
    await prova.pool.query(
      `begin; set local session_replication_role = replica;
       update fatto set il = il - interval '2 days' where societa_id is distinct from '${glicini}' and casa_id is distinct from '${glicini8}'; commit`,
    );
    const { registrati } = await laCoda(prova.db, sara);
    expect(registrati).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ cosa: "Società creata", dove: "Glicini Immobiliare S.r.l.", a: `/lavoro/societa/${glicini}` }),
        expect.objectContaining({ cosa: "Glicini Immobiliare S.r.l. fra i proprietari", dove: "Via dei Glicini 8, Bologna", a: `/lavoro/case/${glicini8}` }),
        expect.objectContaining({ cosa: "Sede cambiata", dove: "Glicini Immobiliare S.r.l.", a: `/lavoro/societa/${glicini}` }),
      ]),
    );
    expect((await laCoda(prova.db, paola)).registrati.some((r) => r.dove.includes("Glicini"))).toBe(false);
  });

  test("il database rifiuta un fatto con una persona e una società insieme, o una società senza la sua voce", async () => {
    expect(
      await rifiutata(
        `insert into fatto (voce, tipo, fonte, da_lavoro_id, casa_id, persona_id, societa_id)
         values ('incarico-di-gestione', 'proprietario-aggiunto', 'banco', '${ID_SARA}', '${glicini8}', '${MARTA}', '${glicini}')`,
      ),
    ).toBe("fatto_voce_e_tipo");
    expect(
      await rifiutata(
        `insert into fatto (voce, tipo, fonte, da_lavoro_id, persona_id, societa_id, prima, dopo)
         values ('accesso', 'nome-cambiato', 'banco', '${ID_SARA}', '${MARTA}', '${glicini}', 'Marta Ferri', 'Marta Ferri Rossi')`,
      ),
    ).toBe("fatto_voce_e_tipo");
    expect(
      await rifiutata(
        `insert into fatto (voce, tipo, fonte, da_lavoro_id, societa_id)
         values ('dati-della-societa', 'sede-cambiata', 'banco', '${ID_SARA}', '${glicini}')`,
      ),
    ).toBe("fatto_della_societa_completo");
  });

  test("una società aperta entra fra gli «Aperti di recente», con la partita IVA e le case; non per un'altra agenzia", async () => {
    await prova.pool.query("update account_di_lavoro set aperti_di_recente = null");
    await segnaAperta(prova.db, sara, glicini8, "casa");
    await segnaAperta(prova.db, sara, glicini, "societa");
    await segnaAperta(prova.db, paola, glicini, "societa");
    expect(await apertiDiRecente(prova.db, sara, OGGI)).toEqual([
      {
        tipo: "societa",
        id: glicini,
        ragioneSociale: "Glicini Immobiliare S.r.l.",
        riga: expect.stringMatching(/^P\. IVA 01234565008 · possiede Via dei Glicini (8|10), Bologna e un'altra$/) as string,
      },
      { tipo: "casa", id: glicini8, indirizzo: "Via dei Glicini 8, Bologna", chi: "di Glicini Immobiliare S.r.l. · nessuno in affitto" },
    ]);
    expect(await apertiDiRecente(prova.db, paola, OGGI)).toEqual([]);
  });
});

// La società nella ricerca (pezzo 2-bis, sessione 2-bis b; proposta 4 del ticket, DESIGN.md, «La casa di una società»,
// «Ricerca»): un gruppo «Società» fra «Persone» e «Case». Si trova con una parola della ragione sociale, scritta con o
// senza la forma («srl», «S.r.l.»), o con la partita IVA intera, con o senza «IT» e gli spazi; la riga dice la partita IVA
// e le case. Una società di un'altra agenzia non si trova, nemmeno con la sua partita IVA. Nel foglio «Aggiungi un
// proprietario» e «Aggiungi un inquilino» la stessa ricerca, e «Scegli» con le regole di «Aggiungi una società nuova».
// In fondo al file: la scelta aggiunge la Glicini a una casa, e la sua riga cambia.
describe("la società nella ricerca (proposta 4, sessione 2-bis b)", () => {
  const RIGA_DELLA_GLICINI = /^P\. IVA 01234565008 · possiede Via dei Glicini (8|10), Bologna e un'altra$/;
  const trovate = async (chi: Operatore, scritto: string) => (await cerca(prova.db, chi, scritto, OGGI)).societa;
  const nomi = async (chi: Operatore, scritto: string) => (await trovate(chi, scritto)).map((s) => s.ragioneSociale);
  const idDi = async (partitaIva: string) =>
    (await prova.pool.query<{ id: string }>(`select id from societa where agenzia_id = $1 and partita_iva = $2`, [ID_AGENZIA, partitaIva])).rows[0]?.id ?? "";

  test.each([
    "immobiliare",
    "IMMOBILIARE",
    "immob",
    "glicini immobiliare",
    "GLICINI IMMOBILIARE SRL",
    "Glicini Immobiliare S.r.l.",
    "Glicini Immobiliare S.R.L",
    "glicini immobiliare s. r. l.",
    "srl immob glic",
  ])("«%s» trova la Glicini nel gruppo «Società», con la partita IVA e le sue case", async (scritto) => {
    expect(await trovate(sara, scritto)).toEqual([
      { id: glicini, ragioneSociale: "Glicini Immobiliare S.r.l.", riga: expect.stringMatching(RIGA_DELLA_GLICINI) as string },
    ]);
  });

  test("un'altra forma, «S.n.c.», si scrive o no; la forma da sola non trova le società che la hanno", async () => {
    for (const scritto of ["uffici russo", "uffici snc", "Russo S.n.c.", "UFFICI RUSSO SNC"]) {
      expect(await nomi(sara, scritto), scritto).toEqual(["Uffici Russo S.n.c."]);
    }
    // «spa» è anche l'inizio di «Spazio»: da sola resta una parola da cercare, accanto a un'altra è la forma.
    await prova.pool.query(
      `insert into societa (agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
       values ('${ID_AGENZIA}', 'Spazio Abitare S.r.l.', '${partitaIvaInventata(950)}', 'Via Serie', '2', 'Bologna')`,
    );
    for (const scritto of ["spa", "spazio srl", "SPAZIO ABITARE S.R.L."]) expect(await nomi(sara, scritto), scritto).toEqual(["Spazio Abitare S.r.l."]);
    for (const scritto of ["srl", "snc", "glicini spa abitare"]) expect(await trovate(sara, scritto), scritto).toEqual([]);
  });

  test.each(["01234565008", "IT01234565008", "it01234565008", "IT 01234565008", "IT 0123 4565 008", "  01234 565 008 "])(
    "la partita IVA «%s» trova la Glicini, e solo lei",
    async (scritto) => {
      const esito = await cerca(prova.db, sara, scritto, OGGI);
      expect(esito.societa).toEqual([
        { id: glicini, ragioneSociale: "Glicini Immobiliare S.r.l.", riga: expect.stringMatching(RIGA_DELLA_GLICINI) as string },
      ]);
      expect({ persone: esito.persone, case: esito.case }).toEqual({ persone: [], case: [] });
    },
  );

  test("solo la partita IVA intera: un pezzo o una cifra sbagliata non trovano niente, e non propongono «Nuova casa»", async () => {
    for (const scritto of ["0123456500", "IT 0123456", "01234565003", "IT 01234565003"]) {
      const esito = await cerca(prova.db, sara, scritto, OGGI);
      expect(esito.societa, scritto).toEqual([]);
      expect(nuovaCasaDallaRicerca({ ...esito, scritto }), scritto).toBe(scritto.replace(/\D/g, "").length < 11);
    }
  });

  test("con l'indirizzo di una casa, anche le società di quella casa, come le persone", async () => {
    expect(await nomi(sara, "via dei glicini 8")).toEqual(["Glicini Immobiliare S.r.l."]);
    expect(await nomi(sara, "glicini 14")).toEqual(["Uffici Russo S.n.c."]);
    // «glicini» è una parola della Glicini e della via: le tre società delle case di Via dei Glicini, in ordine.
    expect(await nomi(sara, "glicini")).toEqual(["Glicini Immobiliare S.r.l.", "Tigli Gestioni S.r.l.", "Uffici Russo S.n.c."]);
  });

  test("sotto la casa trovata la società resta con la sua ragione sociale: «di …» e, entrata, «ci abita …»", async () => {
    const case_ = async (scritto: string) => (await cerca(prova.db, sara, scritto, OGGI)).case.map((c) => c.chi);
    expect(await case_("via dei glicini 8")).toEqual(["di Glicini Immobiliare S.r.l. · nessuno in affitto"]);
    expect(await case_("glicini 14")).toEqual(["nessun proprietario ancora · nessuno in affitto"]);
    const ingresso = `inquilino set dal = '2027-01-10' where societa_id = (select id from societa where ragione_sociale = 'Uffici Russo S.n.c.')`;
    await prova.pool.query(`update ${ingresso}`);
    try {
      expect(await case_("glicini 14")).toEqual(["nessun proprietario ancora · ci abita Uffici Russo S.n.c."]);
      // Chi entra più avanti: la casa e la persona dicono la stessa cosa (Sara simulata, sessione 4e).
      await prova.pool.query(`update ${ingresso.replace("2027-01-10", "2027-03-01")}`);
      expect(await case_("glicini 14")).toEqual(["nessun proprietario ancora · in affitto dal 01/03/2027"]);
    } finally {
      await prova.pool.query(`update ${ingresso.replace("'2027-01-10'", "null")}`);
    }
  });

  test("una società di un'altra agenzia non si trova, nemmeno con la sua partita IVA; ognuna trova la sua", async () => {
    // La Lontana S.p.A. ha la stessa partita IVA della Tigli Gestioni di Sara; la «Glicini di Modena» di Paola la stessa
    // della Glicini di Sara.
    expect(await nomi(sara, "lontana")).toEqual([]);
    expect(await nomi(sara, "modena")).toEqual([]);
    expect(await nomi(sara, "IT 07431105019")).toEqual(["Tigli Gestioni S.r.l."]);
    expect(await nomi(paola, "07431105019")).toEqual(["Lontana S.p.A."]);
    expect(await nomi(paola, "01234565008")).toEqual(["Glicini di Modena"]);
    expect(await nomi(paola, "glicini")).toEqual(["Glicini di Modena"]);
    expect(await nomi(paola, "tigli gestioni")).toEqual([]);
    expect(await nomi(paola, "uffici")).toEqual([]);
  });

  test("le parole seguono la ragione sociale: dopo «Modifica» si trova con quella nuova", async () => {
    const uffici = await idDi("02345675025");
    const sede = { partitaIva: "02345675025", via: "Via Saragozza", civico: "3", comune: "Bologna" };
    expect(await modificaLaSocieta(prova.db, sara, uffici, { ...sede, ragioneSociale: "Uffici Bruni S.n.c." })).toEqual({ esito: "modificata" });
    expect(await nomi(sara, "bruni")).toEqual(["Uffici Bruni S.n.c."]);
    expect(await nomi(sara, "russo")).toEqual([]);
  });

  test("oltre 10 società, le prime 10 e «ce ne sono altre»", async () => {
    const valori = Array.from(
      { length: 11 },
      (_, n) => `('${ID_AGENZIA}', 'Serie ${String(n + 10)} S.r.l.', '${partitaIvaInventata(900 + n)}', 'Via Serie', '1', 'Bologna')`,
    );
    await prova.pool.query(`insert into societa (agenzia_id, ragione_sociale, partita_iva, via, civico, comune) values ${valori.join(", ")}`);
    const esito = await cerca(prova.db, sara, "serie", OGGI);
    expect(esito.societa.map((s) => s.ragioneSociale)).toEqual(Array.from({ length: 10 }, (_, n) => `Serie ${String(n + 10)} S.r.l.`));
    expect(esito.altreSocieta).toBe(true);
    expect((await cerca(prova.db, sara, "serie 20", OGGI)).altreSocieta).toBe(false);
  });

  test("nel foglio si sceglie una società trovata: fra i proprietari con il regime fisso, fra gli inquilini senza; la casa attiva rifiuta", async () => {
    const casa = await nuovaCasa("Via dei Glicini", "16");
    const [tigli] = await trovate(sara, "IT 07431105019");
    const [lei] = await trovate(sara, "glicini immobiliare srl");
    if (!tigli || !lei) throw new Error("le società non si trovano");
    expect(await aggiungiAllaCasa(prova.db, sara, casa, { ruolo: "proprietario", societaId: tigli.id }, OGGI)).toEqual({ esito: "aggiunta" });
    expect(await aggiungiAllaCasa(prova.db, sara, casa, { ruolo: "inquilino", societaId: lei.id }, OGGI)).toEqual({ esito: "aggiunta" });
    const scheda = await schedaDellaCasa(prova.db, sara, casa, OGGI);
    expect(scheda?.proprietari).toEqual([{ tipo: "societa", societaId: tigli.id, ragioneSociale: "Tigli Gestioni S.r.l.", regime: "societa", dal: OGGI }]);
    expect(scheda?.inquilini).toEqual([{ tipo: "societa", societaId: lei.id, ragioneSociale: "Glicini Immobiliare S.r.l.", dal: null, al: null }]);
    const prima = { proprieta: await conta("proprieta"), inquilini: await conta("inquilino") };
    for (const ruolo of ["proprietario", "inquilino"] as const) {
      expect(await aggiungiAllaCasa(prova.db, sara, ID_TIGLI, { ruolo, societaId: lei.id }, OGGI)).toEqual({ esito: "casa-attiva" });
    }
    expect({ proprieta: await conta("proprieta"), inquilini: await conta("inquilino") }).toEqual(prima);
    // La riga della Glicini ora dice anche l'affitto che comincerà: «e altre 2».
    expect((await trovate(sara, "01234565008"))[0]?.riga).toMatch(/^P\. IVA 01234565008 · possiede Via dei Glicini (8|10), Bologna e altre 2$/);
  });
});
