import { FILE_FINTI } from "../prova/file-finti.ts";
import { database } from "./aiuto.ts";
import { AGENZIA, ID_SARA } from "./pratello.ts";

// Gli incassi e la seconda operatrice delle storie del pezzo 5 (sessione 5b). Per toglierli: togliGliIncassi, in aiuto.ts.

// L'ultima ricevuta già data in un anno, per cominciare dal numero della storia.
export const ultimaRicevuta = (anno: string, ultimo: number) =>
  database((db) => db.query("insert into serie_delle_ricevute (agenzia_id, anno, ultimo) values ($1, $2, $3)", [AGENZIA, anno, ultimo]));

// Tutti i mesi aperti di una locazione, prima di quello, già pagati in agenzia il giorno in cui scadevano, e consegnati quel
// giorno stesso a chi riceve, meno il compenso del 5%: se no aspetterebbero tutti, e insieme passano i 5.000 € (sessione 6e).
// Dove si paga sul conto di ƎE sono bonifici (sessione 7b).
export async function giaPagati(locazione: string, persona: string, primaDi: string) {
  await database(async (db) => {
    await db.query("begin");
    const { rows } = await db.query<{ id: string }>(
      `insert into incasso (id, locazione_id, agenzia_id, persona_id, giorno, importo, mezzo, fonte, da_lavoro_id, registrato_il)
       select k.id, k.locazione_id, $2, $3, t.scadenza, t.dovuto, case i.dove_paga when 'bonifico-ee' then 'bonifico' else 'contanti' end, 'banco', $4, t.scadenza + interval '10 hours'
       from canone_del_mese k cross join lateral conto_del_mese(k.id) t join locazione l on l.id = k.locazione_id
         join lateral (select dove_paga from incarico where casa_id = l.casa_id order by versione desc limit 1) i on true where k.locazione_id = $1 and k.mese < $5 returning id`,
      [locazione, AGENZIA, persona, ID_SARA, primaDi],
    );
    // L'incasso ha lo stesso identificativo del suo mese.
    const mesi = [rows.map((r) => r.id)];
    await db.query("insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo) select id, id, importo from incasso where id = any($1)", mesi);
    await db.query("insert into ricevuta (incasso_id) select id from incasso where id = any($1) order by giorno", mesi);
    // L'incarico delle prove è firmato oggi, dopo quei giorni: le regole del database qui si sospendono.
    await db.query("set local session_replication_role = replica");
    await db.query(
      `with fatte as (
         insert into consegna (id, casa_id, agenzia_id, incarico_id, persona_id, societa_id, rappresentante_id, giorno, importo, mezzo, fattura, da_lavoro_id, registrata_il)
         select y.id, l.casa_id, y.agenzia_id, i.id, i.indicata_persona_id, i.indicata_societa_id,
           (select r.id from rappresentante r where r.societa_id = i.indicata_societa_id and r.dal <= y.giorno and (r.al is null or r.al >= y.giorno)), y.giorno, y.importo - y.importo / 20, 'contanti', '1/' || extract(year from y.giorno), y.da_lavoro_id, y.registrato_il
         from incasso y join locazione l on l.id = y.locazione_id
           join lateral (select * from incarico i where i.casa_id = l.casa_id order by i.versione desc limit 1) i on true
         where y.id = any($1) returning id, agenzia_id, extract(year from giorno) as anno, giorno
       ), parti as (
         insert into parte_della_consegna (consegna_id, canone_del_mese_id, incassato, calcolato, compenso)
         select id, id, importo, importo / 20, importo / 20 from incasso where id = any($1)
       ), numerate as (
         insert into ricevuta (consegna_id, agenzia_id, anno, numero)
         select id, agenzia_id, anno, row_number() over (partition by anno order by giorno) from fatte returning agenzia_id, anno, numero
       ), serie as (
         insert into serie_delle_ricevute (agenzia_id, di, anno, ultimo) select agenzia_id, 'consegna', anno, max(numero) from numerate group by agenzia_id, anno
       )
       update incasso set consegna_id = id where id = any($1)`,
      mesi,
    );
    await db.query(FILE_FINTI);
    await db.query("commit");
  });
}

// Elena Riva, l'operatrice all'altro computer (storie 2 e 3).
export const ELENA = "elena.riva@ee-esempio.it";
const ID_ELENA = "00000000-0000-4000-8000-000000000317";
export async function preparaElena() {
  await togliElena();
  await database(async (db) => {
    await db.query("insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ($1, $2, 'Elena', 'Riva')", [ID_ELENA, AGENZIA]);
    await db.query("insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', $1, $2, true)", [ID_ELENA, ELENA]);
  });
}
export const togliElena = () =>
  database(async (db) => {
    await db.query("begin");
    await db.query("alter table fatto disable trigger quaderno_fisso");
    await db.query("delete from fatto where da_lavoro_id = $1", [ID_ELENA]);
    await db.query("alter table fatto enable trigger quaderno_fisso");
    for (const tabella of ["passkey", "invito", "sessione"]) await db.query(`delete from ${tabella} where account_id in (select id from account where email = $1)`, [ELENA]);
    await db.query("delete from account where account_di_lavoro_id = $1", [ID_ELENA]);
    await db.query("delete from account_di_lavoro where id = $1", [ID_ELENA]);
    await db.query("commit");
  });
