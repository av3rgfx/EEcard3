import { sql, type SQL } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { apriIMesi, mesiCheMancano } from "../notte/canoni.server.ts";
import { bloccaLaCasa } from "./attivazione.server.ts";
import { UUID, type Esecutore } from "./case.server.ts";
import type { Indirizzo } from "./chi-e-dove.ts";
import { meseDopo } from "./correzione.ts";
import { cosaImpedisce, dividi, manca, type GiaPagato, type Impedimento, type IncassoDiOggi, type MeseDaIncassare } from "./incasso.ts";
import { leggiImporto } from "./importi.ts";
import { parteDellAgenzia } from "./persone.server.ts";
import { unaVoltaSola } from "./una-volta-sola.server.ts";

// «Registra l'incasso» (pezzo 5, sessione 5b; PRODUCT.md §10.3 e §12, 22/12/2026; ARCHITECTURE.md, «Esiti della sessione
// 5b»; scelte dell'agente A–G del ticket .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md). Un incasso, le
// sue parti per mese e la ricevuta numerata nascono nella stessa transazione, con la casa bloccata: chi corregge il canone,
// il lavoro notturno e un altro incasso aspettano. Il foglio e il PDF della 5c entrano lì, prima della conferma.
// Ogni lettura tocca solo l'agenzia di chi lavora; ciò che non c'è e ciò che non è suo danno la stessa risposta.

// Chi paga: l'inquilino di oggi di quella casa, o la società inquilina che rappresenta oggi (scelta G).
const chiPaga = (operatore: Operatore, personaId: string, casaId: string, oggi: string) => sql`
  select x.persona_id, x.societa_id, x.locazione_id, parte.chi
  from locazione l join inquilino x on x.locazione_id = l.id
    cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
  where l.casa_id = ${casaId} and l.agenzia_id = ${operatore.agenziaId}
    and x.dal <= ${oggi}::date and (x.al is null or x.al >= ${oggi}::date)
    and (x.persona_id = ${personaId} or x.societa_id in (
      select r.societa_id from rappresentante r
      where r.persona_id = ${personaId} and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)))
  order by x.persona_id nulls last, x.creato_il, x.id
  limit 1`;

type Situazione = Indirizzo & {
  personaId: string | null;
  societaId: string | null;
  locazioneId: string;
  chi: string;
  // La casa è attiva e il suo incarico in vigore, firmato da tutti, dice «in agenzia».
  inAgenzia: boolean;
  parziali: boolean;
  contantiOggi: number;
  // Gli incassi già registrati oggi per questa locazione, nell'ordine dei numeri.
  incassiDiOggi: IncassoDiOggi[];
  // I mesi che mancano, dal più vecchio: quelli aperti e quelli che l'incasso può aprire, fino al mese che viene.
  mesi: MeseDaIncassare[];
};

const situazione = (operatore: Operatore, personaId: string, casaId: string, oggi: string) => sql`
  with paga as (${chiPaga(operatore, personaId, casaId, oggi)}),
    ${mesiCheMancano(oggi, { fino: meseDopo(oggi), soloDi: sql`(select locazione_id from paga)` })}
  select paga.persona_id as "personaId", paga.societa_id as "societaId", paga.locazione_id as "locazioneId", paga.chi,
    c.via, c.civico, c.interno, c.comune,
    coalesce(c.attiva_dal <= ${oggi}::date and i.dove_paga = 'agenzia' and incarico_firmato_da_tutti(c.id, ${oggi}::date), false) as "inAgenzia",
    coalesce(i.parziali, false) as parziali,
    contanti_del_giorno(paga.persona_id, paga.societa_id, ${oggi}::date) as "contantiOggi",
    (select coalesce(json_agg(json_build_object('importo', x.importo, 'numero', r.numero, 'anno', r.anno) order by r.numero), '[]')
      from incasso x join ricevuta r on r.incasso_id = x.id where x.locazione_id = paga.locazione_id and x.giorno = ${oggi}::date) as "incassiDiOggi",
    (select coalesce(json_agg(m order by m.mese), '[]') from (
      select k.mese, t.scadenza, t.dovuto, t.pagato, true as aperto
      from canone_del_mese k cross join lateral conto_del_mese(k.id) t
      where k.locazione_id = paga.locazione_id and t.pagato < t.dovuto
      union all
      select mese, scadenza, canone + oneri, 0, false from mesi) m) as mesi
  from paga join casa c on c.id = ${casaId}
    left join lateral (select dove_paga, parziali from incarico where casa_id = c.id order by versione desc limit 1) i on true`;

// «Registra l'incasso» in cima ad «Al banco» (DESIGN.md, «Al banco»): una riga per casa in affitto oggi alla persona, o alla
// società che rappresenta oggi, dove si incassa in agenzia; il mese più vecchio che manca e quanti altri ce ne sono. Una
// sottorichiesta della pagina della persona (schedaDiAccesso).
export type DaIncassare = Indirizzo & {
  casaId: string;
  societa: string | null;
  mese: { mese: string; scadenza: string; manca: number; pagato: number } | null;
  altri: number;
};
export const daIncassareInJson = (persona: SQL, agenziaId: string, oggi: string) => sql`(
  select coalesce(json_agg(json_build_object('casaId', c.id, 'via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune,
    'societa', (select s.ragione_sociale from societa s where s.id = a.societa_id), 'mese', m.mese, 'altri', coalesce(m.quanti - 1, 0)) order by c.creata_il, c.id), '[]')
  from (
    select distinct on (l.casa_id) l.casa_id, l.id as locazione_id, x.societa_id
    from (
      -- Due letture, ognuna con il suo indice: con un «o» solo PostgreSQL legge tutte le case dell'agenzia.
      select x.* from inquilino x where x.persona_id = ${persona}
      union all
      select x.* from rappresentante r join inquilino x on x.societa_id = r.societa_id
      where r.persona_id = ${persona} and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)) x
      join locazione l on l.id = x.locazione_id
    where x.agenzia_id = ${agenziaId} and x.dal <= ${oggi}::date and (x.al is null or x.al >= ${oggi}::date)
    order by l.casa_id, x.persona_id nulls last, x.creato_il, x.id) a
    join casa c on c.id = a.casa_id and c.attiva_dal <= ${oggi}::date
    join lateral (select dove_paga from incarico where casa_id = c.id order by versione desc limit 1) i on i.dove_paga = 'agenzia'
    left join lateral (
      select json_build_object('mese', k.mese, 'scadenza', t.scadenza, 'manca', t.dovuto - t.pagato, 'pagato', t.pagato) as mese, count(*) over ()::int as quanti
      from canone_del_mese k cross join lateral conto_del_mese(k.id) t
      where k.locazione_id = a.locazione_id and t.pagato < t.dovuto
      order by k.mese limit 1) m on true
  where incarico_firmato_da_tutti(c.id, ${oggi}::date))`;

// L'incasso già registrato con quel numero di modulo, per questa casa e questa persona (o la società di cui è l'affitto).
const registratoIn = (operatore: Operatore, { personaId, casaId, modulo }: DiChi) => sql`
  from incasso i join locazione l on l.id = i.locazione_id
  where i.id = ${modulo} and i.agenzia_id = ${operatore.agenziaId} and l.casa_id = ${casaId}
    and (i.persona_id = ${personaId} or i.societa_id is not null)`;

export type Registrato = Indirizzo & {
  chi: string;
  importo: number;
  giorno: string;
  il: string;
  da: string;
  numero: number;
  anno: number;
  // Quanto è andato a ogni mese, e quanto gli manca ancora adesso.
  parti: { mese: string; importo: number; manca: number }[];
};

export type DiChi = { personaId: string; casaId: string; modulo: string };
const valido = (di: DiChi) => UUID.test(di.personaId) && UUID.test(di.casaId) && UUID.test(di.modulo);

export type PaginaDellIncasso = Omit<Situazione, "personaId" | "societaId" | "locazioneId">;

// La pagina: i mesi da incassare, o l'incasso già registrato con questo modulo. Una richiesta sola; null se la persona
// oggi non paga l'affitto di questa casa.
export async function paginaDellIncasso(
  db: Database,
  operatore: Operatore,
  di: DiChi,
  oggi = oggiARoma(),
): Promise<{ registrato: Registrato } | { registrato: null; daPagare: PaginaDellIncasso } | null> {
  if (!valido(di)) return null;
  const [riga] = (
    await db.execute<{ registrato: Registrato | null; daPagare: Situazione | null }>(sql`
      select (
        select json_build_object('chi', parte.chi, 'importo', x.importo, 'giorno', x.giorno, 'il', x.registrato_il, 'da', d.nome || ' ' || d.cognome,
          'numero', r.numero, 'anno', r.anno, 'via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune,
          'parti', (select json_agg(json_build_object('mese', k.mese, 'importo', p.importo, 'manca', t.dovuto - t.pagato) order by k.mese)
            from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id cross join lateral conto_del_mese(k.id) t
            where p.incasso_id = x.id))
        from incasso x join ricevuta r on r.incasso_id = x.id join account_di_lavoro d on d.id = x.da_lavoro_id
          join locazione y on y.id = x.locazione_id join casa c on c.id = y.casa_id
          cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
        where x.id = (select i.id ${registratoIn(operatore, di)})) as registrato,
      (select to_json(s) from (${situazione(operatore, di.personaId, di.casaId, oggi)}) s) as "daPagare"`)
  ).rows;
  if (riga?.registrato) return { registrato: riga.registrato };
  if (!riga?.daPagare) return null;
  const { chi, via, civico, interno, comune, inAgenzia, parziali, contantiOggi, incassiDiOggi, mesi } = riga.daPagare;
  return { registrato: null, daPagare: { chi, via, civico, interno, comune, inAgenzia, parziali, contantiOggi, incassiDiOggi, mesi } };
}

// Il modulo: ogni mese con quanto mancava quando la pagina si è aperta («2027-02-01/91000»), e l'importo scritto.
export type CampiDellIncasso = { mesi: string[]; importo: string };
export type EsitoIncasso =
  // Anche lo stesso modulo inviato di nuovo.
  | { esito: "registrato" }
  // Un altro modulo ha già pagato almeno uno dei mesi scelti.
  | { esito: "gia-pagato"; mesi: GiaPagato[] }
  // Quanto manca non è più quello che la pagina diceva: una correzione, un acconto. Si rilegge, e non si registra.
  | { esito: "cambiato" }
  | { esito: "impedito"; impedimento: Impedimento }
  | { esito: "non-si-incassa" }
  | { esito: "non-trovata" };

export async function registraLIncasso(
  db: Database,
  operatore: Operatore,
  di: DiChi,
  campi: CampiDellIncasso,
  adesso = new Date(),
): Promise<EsitoIncasso> {
  if (!valido(di)) return { esito: "non-trovata" };
  const oggi = oggiARoma(adesso);
  return unaVoltaSola<EsitoIncasso>(db, {
    blocca: async (tx) => (await bloccaLaCasa(tx, operatore, di.casaId, oggi)) !== null,
    giaArrivato: async (esecutore) => (await esecutore.execute(sql`select 1 ${registratoIn(operatore, di)}`)).rows.length > 0,
    async registra(tx) {
      const [paga] = (await tx.execute<{ persona_id: string | null; societa_id: string | null }>(chiPaga(operatore, di.personaId, di.casaId, oggi))).rows;
      if (!paga) return { esito: "non-trovata" };
      // Chi paga si blocca dopo la casa e prima di contare i suoi contanti: da due computer, su due sue case, il secondo
      // aspetta e conta anche i primi.
      await tx.execute(
        paga.persona_id
          ? sql`select 1 from persona where id = ${paga.persona_id} for no key update`
          : sql`select 1 from societa where id = ${paga.societa_id} for no key update`,
      );
      const [ora] = (await tx.execute<Situazione>(situazione(operatore, di.personaId, di.casaId, oggi))).rows;
      if (!ora) return { esito: "non-trovata" };
      if (!ora.inAgenzia) return { esito: "non-si-incassa" };

      const scelti = campi.mesi.map((scritto) => scritto.split("/"));
      const mesi = ora.mesi.filter((m) => scelti.some(([mese]) => mese === m.mese));
      const spariti = scelti.flatMap(([mese = ""]) => (mesi.some((m) => m.mese === mese) ? [] : [mese]));
      if (spariti.length > 0) {
        const giaPagati = await chiLiHaPagati(tx, ora.locazioneId, spariti);
        return giaPagati.length > 0 ? { esito: "gia-pagato", mesi: giaPagati } : { esito: "cambiato" };
      }
      if (mesi.length !== scelti.length || !mesi.every((m) => scelti.some(([mese, visto]) => mese === m.mese && visto === String(manca(m))))) {
        return { esito: "cambiato" };
      }
      const letto = leggiImporto(campi.importo.slice(0, 200));
      const importo = "centesimi" in letto ? letto.centesimi : null;
      const impedimento = cosaImpedisce({ mesi, importo, parziali: ora.parziali, contantiOggi: ora.contantiOggi });
      if (impedimento || importo === null) return { esito: "impedito", impedimento: impedimento ?? { perche: "importo" } };

      const ultimo = mesi.at(-1);
      if (ultimo && !ultimo.aperto) {
        await tx.execute(apriIMesi(oggi, { fino: ultimo.mese, soloDi: sql`${ora.locazioneId}::uuid` }, sql`array[${di.casaId}::uuid]`));
      }
      await tx.execute(sql`
        insert into incasso (id, locazione_id, agenzia_id, persona_id, societa_id, giorno, importo, mezzo, fonte, da_lavoro_id, registrato_il)
        values (${di.modulo}, ${ora.locazioneId}, ${operatore.agenziaId}, ${ora.personaId}, ${ora.societaId}, ${oggi}::date, ${importo}, 'contanti',
          'banco', ${operatore.accountDiLavoroId}, ${adesso.toISOString()}::timestamptz)`);
      await tx.execute(sql`
        insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo)
        select ${di.modulo}, k.id, p.importo
        from json_to_recordset(${JSON.stringify(dividi(importo, mesi))}::json) as p(mese date, importo integer)
          join canone_del_mese k on k.locazione_id = ${ora.locazioneId} and k.mese = p.mese`);
      await tx.execute(sql`
        with numerata as (insert into ricevuta (incasso_id) values (${di.modulo}))
        insert into fatto (voce, tipo, fonte, da_lavoro_id, locazione_id, incasso_id)
        values ('canone', 'incasso-registrato', 'banco', ${operatore.accountDiLavoroId}, ${ora.locazioneId}, ${di.modulo})`);
      return { esito: "registrato" };
    },
  });
}

// Per ogni mese già pagato, l'ultimo incasso che l'ha chiuso.
async function chiLiHaPagati(tx: Esecutore, locazioneId: string, mesi: string[]): Promise<GiaPagato[]> {
  const { rows } = await tx.execute<GiaPagato>(sql`
    select distinct on (k.mese) k.mese::text, d.nome || ' ' || d.cognome as chi, to_json(i.registrato_il) as il, r.numero, r.anno, i.id as modulo, i.persona_id as "personaId"
    from canone_del_mese k join parte_dell_incasso p on p.canone_del_mese_id = k.id join incasso i on i.id = p.incasso_id
      join ricevuta r on r.incasso_id = i.id join account_di_lavoro d on d.id = i.da_lavoro_id
    where k.locazione_id = ${locazioneId} and k.mese::text = any(${sql.param(mesi)}::text[])
    order by k.mese, r.anno desc, r.numero desc`);
  return rows.map((r) => ({ ...r, il: new Date(r.il).toISOString() }));
}
