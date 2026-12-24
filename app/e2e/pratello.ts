import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { database, togliAdesioniEInformative, togliGliIncarichi, togliGliIncassi } from "./aiuto.ts";
import { PRIMO } from "./giorni.ts";

// Via del Pratello 12, int. 2, delle storie 1 e 2 del pezzo 4: la prova la crea e la toglie, senza toccare Via dei Tigli
// 14. Di Marta Ferri e Paolo Gentile, con l'incarico firmato da tutti e due, l'adesione di Via dei Tigli 14 e la
// locazione di Chiara Monti dal 1° febbraio 2027 (qui il primo del mese prossimo) a 850 €, ancora senza gli oneri (60 €) e
// senza il giorno entro cui si paga.
export const AGENZIA = "00000000-0000-4000-8000-000000000001";
export const MARTA = "00000000-0000-4000-8000-000000000301";
export const PAOLO = "00000000-0000-4000-8000-000000000302";
export const ID_SARA = "00000000-0000-4000-8000-000000000307";
export const CASA = "00000000-0000-4000-8000-0000000004a1";
export const LOCAZIONE = "00000000-0000-4000-8000-0000000004b1";
export const CHIARA = "00000000-0000-4000-8000-0000000004c1";
const INCARICO = "00000000-0000-4000-8000-0000000004d1";
const NOTTE = fileURLToPath(new URL("../comandi/notte.ts", import.meta.url));

// Quando comincia la prova: i mesi, i numeri e i giri nati dopo sono i suoi, anche quelli di Via dei Tigli 14.
let inizio = "";

const CONSERVATE = ["mese_corretto", "versione_del_canone", "riga_del_canone", "canone_del_mese", "numero_del_mese"];

export async function togliIlPratello() {
  await database(async (db) => {
    await togliGliIncassi(db, LOCAZIONE);
    await db.query("begin");
    // I mesi e i numeri non si cancellano: solo qui, nel database di prova e in una transazione.
    for (const tabella of CONSERVATE) await db.query(`alter table ${tabella} disable trigger ${tabella}_conservata`);
    // Lo stato visto da chi possiede (la riga delle misure): nelle storie, dal primo del mese prossimo.
    await db.query("delete from stato_visto where casa_id = $1 or mese >= $2", [CASA, PRIMO]);
    // Le correzioni del canone (sessione 5a), con il loro fatto nel quaderno.
    const versioni = "select id from versione_del_canone where locazione_id = $1";
    await db.query(`delete from mese_corretto where versione_id in (${versioni})`, [LOCAZIONE]);
    await db.query("alter table fatto disable trigger quaderno_fisso");
    await db.query(`delete from fatto where versione_del_canone_id in (${versioni})`, [LOCAZIONE]);
    await db.query("alter table fatto enable trigger quaderno_fisso");
    await db.query("delete from versione_del_canone where locazione_id = $1", [LOCAZIONE]);
    const mesi = "select id from canone_del_mese where locazione_id = $1 or creato_il >= $2::timestamptz";
    await db.query(`delete from riga_del_canone where canone_del_mese_id in (${mesi})`, [LOCAZIONE, inizio]);
    await db.query(`delete from canone_del_mese where id in (${mesi})`, [LOCAZIONE, inizio]);
    await db.query("delete from numero_del_mese where contato_il >= $1::timestamptz", [inizio]);
    await db.query("delete from esito_del_compito where giro_id in (select id from giro_della_notte where iniziato_il >= $1::timestamptz)", [inizio]);
    await db.query("delete from giro_della_notte where iniziato_il >= $1::timestamptz", [inizio]);
    for (const tabella of CONSERVATE) await db.query(`alter table ${tabella} enable trigger ${tabella}_conservata`);
    await db.query("commit");
    await togliGliIncarichi(db, `select '${CASA}'::uuid`);
    await db.query("begin");
    await db.query("alter table fatto disable trigger quaderno_fisso");
    await db.query("delete from fatto where casa_id = $1 or locazione_id = $2 or persona_id = $3 or (tipo = 'uscita-da-tutti' and il >= $4::timestamptz)", [
      CASA,
      LOCAZIONE,
      CHIARA,
      inizio,
    ]);
    await togliAdesioniEInformative(db, `select '${CHIARA}'::uuid`, "select null::uuid where false");
    await db.query("alter table fatto enable trigger quaderno_fisso");
    await db.query("delete from creazione_di_account where persona_id = $1", [CHIARA]);
    await db.query("delete from account where persona_id = $1", [CHIARA]);
    await db.query("delete from sms_del_giorno; delete from limite_richieste");
    await db.query("delete from inquilino where locazione_id = $1", [LOCAZIONE]);
    await db.query("delete from locazione where id = $1", [LOCAZIONE]);
    await db.query("delete from proprieta where casa_id = $1", [CASA]);
    await db.query("delete from casa where id = $1", [CASA]);
    await db.query("delete from persona where id = $1", [CHIARA]);
    await db.query("commit");
  });
}

export async function preparaIlPratello() {
  inizio = await database(async (db) => (await db.query<{ ora: string }>("select now()::text as ora")).rows[0]?.ora ?? "");
  await togliIlPratello();
  await database(async (db) => {
    await db.query("begin");
    await db.query("insert into casa (id, agenzia_id, via, civico, interno, comune) values ($1, $2, 'Via del Pratello', '12', '2', 'Bologna')", [CASA, AGENZIA]);
    await db.query(
      `insert into proprieta (casa_id, persona_id, agenzia_id, dal, regime_fiscale, creato_il)
       values ($1, $3, $2, (now() at time zone 'Europe/Rome')::date, 'cedolare', now()),
         ($1, $4, $2, (now() at time zone 'Europe/Rome')::date, 'ordinario', now() + interval '1 second')`,
      [CASA, AGENZIA, MARTA, PAOLO],
    );
    await db.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Chiara', 'Monti')", [CHIARA, AGENZIA]);
    await db.query(
      "insert into locazione (id, casa_id, agenzia_id, dal, tipo_di_contratto, canone) values ($1, $2, $3, $4, '4+4', 85000)",
      [LOCAZIONE, CASA, AGENZIA, PRIMO],
    );
    await db.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, $4)", [LOCAZIONE, CHIARA, AGENZIA, PRIMO]);
    await db.query(
      `insert into incarico (id, casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, compenso_come, compenso_valore, compenso_iva, dove_paga, indicata_persona_id, salvato_da_lavoro_id)
       values ($1, $2, $3, 1, 10, false, true, 'percentuale-canone-e-spese', 500, 'compresa', 'agenzia', $4, $5)`,
      [INCARICO, CASA, AGENZIA, MARTA, ID_SARA],
    );
    await db.query(
      `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
       select $1, $2, p, p, (now() at time zone 'Europe/Rome')::date, 'banco', $4 from unnest($3::uuid[]) p`,
      [INCARICO, AGENZIA, [MARTA, PAOLO], ID_SARA],
    );
    await db.query("commit");
  });
}

export const laNotte = (oggi: string) =>
  execFileSync(process.execPath, ["--disable-warning=ExperimentalWarning", NOTTE, "--prova", "--oggi", oggi], { encoding: "utf8" });
