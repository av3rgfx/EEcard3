import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { nomeDi } from "../guardiano/case-del-cliente.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { mesiCheMancano } from "../notte/canoni.server.ts";
import { forseGiaConfermati, type SoldiGiaScritti } from "./arrivo.ts";
import { avvisoDellArrivo, type Avviso, type MeseNelMessaggio } from "./avvisi-del-canone.ts";
import { avvisaChiPuo, chiRappresenta, recapitoInJson, type Recapito } from "./avvisi-del-canone.server.ts";
import { UUID, type Esecutore } from "./case.server.ts";
import type { Indirizzo } from "./chi-e-dove.ts";
import { meseDopo } from "./correzione.ts";
import { cosaImpedisce, dividi, manca, type Impedimento, type MeseDaIncassare } from "./incasso.ts";
import type { DovePaga } from "./incarico.ts";
import { chiLiHaPagati, importoScritto, mesiScelti, scriviLeParti } from "./incasso.server.ts";
import { aLui, SOLDI_DI_CHI_RICEVE, SOLDI_DI_QUEI_MESI, type SoldiLetti } from "./soldi-gia-scritti.server.ts";
import { mentreSiRegistra, registratoAdesso, unaVoltaSola } from "./una-volta-sola.server.ts";

// I soldi arrivati a chi possiede (pezzo 7, sessione 7a; ticket .scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md,
// scelte A, B e G; ARCHITECTURE.md, «Esiti della sessione 7a»): dove il canone va sul conto di chi possiede, chi lo riceve dice che
// è arrivato, oppure ƎE lo scrive dopo averlo sentito. Ha le parti per mese dell'incasso, e lo stesso conto; non ha ricevuta,
// consegna né cassa, perché da ƎE quei soldi non passano.
// Le tre difese sono quelle dell'incasso, con lo stesso ordine dei blocchi per chi lavora e per chi possiede: la casa, la società
// che riceve, i mesi dal più vecchio (parte_dell_incasso_valida, migrazione 0033). Dalla sessione 7e la chiama la pagina di chi possiede
// (src/clienti/azioni-della-casa.server.ts), e prima di scrivere si guarda anche se quei soldi sono già stati contati (scelta C).

// Chi lo dice: chi ha avuto i soldi, dal suo account, o chi lavora in agenzia, che scrive come l'ha saputo.
export type ChiLoDice = { personaId: string } | { operatore: Operatore; fonte: "banco" | "telefono" | "email" };
// «aChiId»: la persona o la società che ha avuto i soldi. «modulo»: il numero nato quando la pagina si è aperta.
export type DiArrivo = { locazioneId: string; aChiId: string; modulo: string };
// Ogni mese con quanto mancava quando la pagina si è aperta («2027-02-01/127500»). Senza importo è arrivato tutto; con
// l'importo, quello che c'è scritto. «visti»: i soldi già scritti per cui ha risposto «Sono altri soldi». «incarico»: la versione che
// diceva dove va il bonifico.
export type CampiDellArrivo = { mesi: string[]; importo?: string; visti: string[]; incarico: string };

// Che cosa è già scritto di un mese, l'ultima volta. «aChi»: chi ha avuto i soldi, null se sono arrivati a ƎE. «chi»: chi l'ha scritto,
// null se è chi li ha avuti. A un cliente non si dice il nome di chi lavora in agenzia: «ƎE».
export type GiaScritto = { mese: string; il: string; importo: number; aChi: string | null; chi: string | null };
export type EsitoArrivo =
  // Anche lo stesso modulo inviato di nuovo, magari con un'altra cifra: vale quella scritta la prima volta. Quanto e per quali
  // mesi, la pagina lo rilegge dal database, mai da ciò che ha inviato (sessione 7e).
  | { esito: "registrato" }
  | { esito: "gia-pagato"; mesi: GiaScritto[] }
  // Quanto manca non è più quello che la pagina diceva: si rilegge, e non si registra. «mesi»: di quelli cambiati, l'ultima cosa
  // scritta, se c'è; può essere anche solo il canone corretto.
  | { esito: "cambiato"; mesi: GiaScritto[] }
  // Dove va il bonifico, o chi lo riceve, non è più ciò che la pagina diceva: si rilegge prima di confermare.
  | { esito: "incarico-cambiato"; dove: DovePaga | null; aChi: string | null }
  // Potrebbero essere soldi già scritti: serve la risposta per ognuno di questi.
  | { esito: "altri-soldi"; scritti: SoldiGiaScritti[] }
  | { esito: "impedito"; impedimento: Impedimento }
  // Solo per chi lavora in agenzia: oggi nessuno rappresenta la società che ha avuto i soldi, e senza non si scrive.
  | { esito: "senza-rappresentante" }
  // Anche per chi non c'entra: non deve sapere che la casa esiste.
  | { esito: "non-trovata" };

// La casa attiva di questa locazione, se chi lo dice può dirlo oggi: chi ha avuto i soldi, o chi rappresenta oggi la società che
// li ha avuti, oppure la sua agenzia; e chi li ha avuti possiede ancora la casa ed è, o è stato, la persona indicata per il conto. Per
// quali mesi lo dice puo_ricevere_il_canone.
const DI_OGGI = (r: "r" | "p", oggi: string) => sql`${sql.raw(r)}.dal <= ${oggi}::date and (${sql.raw(r)}.al is null or ${sql.raw(r)}.al >= ${oggi}::date)`;
const puoDirlo = (da: ChiLoDice, { locazioneId, aChiId }: DiArrivo, oggi: string) => sql`
  from locazione l join casa c on c.id = l.casa_id
  where l.id = ${locazioneId} and c.attiva_dal <= ${oggi}::date
    and ${
      "operatore" in da
        ? sql`c.agenzia_id = ${da.operatore.agenziaId}`
        : sql`(${aChiId}::uuid = ${da.personaId}::uuid or exists (
            select from rappresentante r where r.societa_id = ${aChiId} and r.persona_id = ${da.personaId} and ${DI_OGGI("r", oggi)}))`
    }
    and exists (select from proprieta p where p.casa_id = c.id and (p.persona_id = ${aChiId} or p.societa_id = ${aChiId}) and ${DI_OGGI("p", oggi)})
    and exists (select from incarico i where i.casa_id = c.id and i.dove_paga = 'bonifico-proprietario'
      and (i.indicata_persona_id = ${aChiId} or i.indicata_societa_id = ${aChiId}))`;

type Situazione = {
  casaId: string;
  agenziaId: string;
  dellaSocieta: boolean;
  // Chi rappresenta la società il giorno in cui si scrive.
  rappresentanteId: string | null;
  incarico: { versione: string; dove: DovePaga | null; aChi: string | null };
  // I soldi già andati a chi conferma, per questa casa, e quelli dei mesi che ha scelto.
  suoi: SoldiLetti[];
  diQueiMesi: SoldiLetti[];
  // I mesi il cui canone può essere arrivato a questa persona, anche quelli già pagati, e quello che viene.
  mesi: MeseDaIncassare[];
};
const situazione = (da: ChiLoDice, di: DiArrivo, scelti: string[], oggi: string) => sql`
  with ${mesiCheMancano(oggi, { fino: meseDopo(oggi), soloDi: sql`${di.locazioneId}::uuid` })}
  select c.id as "casaId", c.agenzia_id as "agenziaId", s.id is not null as "dellaSocieta",
    (select r.id from rappresentante r where r.societa_id = s.id and ${DI_OGGI("r", oggi)} order by r.dal limit 1) as "rappresentanteId",
    (select json_build_object('versione', i.versione::text, 'dove', i.dove_paga, 'aChi', ${nomeDi(sql`i.indicata_persona_id`, sql`i.indicata_societa_id`)}) from incarico i where i.casa_id = c.id order by i.versione desc limit 1) as incarico,
    ${SOLDI_DI_CHI_RICEVE(sql`c.id`, oggi, sql`${di.aChiId}::uuid`)} as suoi, ${SOLDI_DI_QUEI_MESI(di.locazioneId, scelti)} as "diQueiMesi",
    (select coalesce(json_agg(m order by m.mese), '[]') from (
      select k.mese, t.scadenza, t.dovuto, t.pagato, true as aperto from canone_del_mese k cross join lateral conto_del_mese(k.id) t
      where k.locazione_id = q.id ${"operatore" in da ? sql`` : sql`and k.aggiunto_il is null`}
      union all
      select mese, scadenza, canone + oneri, 0, false from mesi) m
      where puo_ricevere_il_canone(c.id, m.mese, case when s.id is null then ${di.aChiId}::uuid end, s.id, ${oggi}::date)) as mesi
  from (select l.id, l.casa_id ${puoDirlo(da, di, oggi)}) q join casa c on c.id = q.casa_id left join societa s on s.id = ${di.aChiId}`;

// «2027-02-01/127500»: un indirizzo o un modulo scritto a mano non deve arrivare al database.
const MESE_VISTO = /^\d{4}-(0[1-9]|1[0-2])-01\/\d{1,12}$/;

export async function registraLArrivo(db: Database, da: ChiLoDice, di: DiArrivo, campi: CampiDellArrivo, adesso = new Date()): Promise<EsitoArrivo> {
  const daEE = "operatore" in da ? da : null;
  if (!campi.mesi.every((m) => MESE_VISTO.test(m))) return { esito: "non-trovata" };
  if (![di.locazioneId, di.aChiId, di.modulo, ...("personaId" in da ? [da.personaId] : [])].every((id) => UUID.test(id))) return { esito: "non-trovata" };
  const oggi = oggiARoma(adesso);
  const giaScritti = async (tx: Esecutore, mesi: string[]): Promise<GiaScritto[]> =>
    (await chiLiHaPagati(tx, di.locazioneId, mesi)).map(({ mese, il, importo, aChi = null, chi }) => ({ mese, il, importo, aChi, chi: chi && !daEE ? "ƎE" : chi }));

  const registra = () =>
    unaVoltaSola<EsitoArrivo>(db, {
      // Chi non c'entra ha subito la sua risposta e non ferma la casa di nessuno. Chi ha aspettato rilegge se può ancora.
      async blocca(tx) {
        if ((await tx.execute(sql`select 1 ${puoDirlo(da, di, oggi)} for no key update of c`)).rows.length === 0) return false;
        await tx.execute(sql`select 1 from societa where id = ${di.aChiId} for no key update`);
        return true;
      },
      giaArrivato: async (esecutore) =>
        (
          await esecutore.execute(sql`
            select 1 from arrivo a where a.id = ${di.modulo} and a.locazione_id = ${di.locazioneId} and coalesce(a.persona_id, a.societa_id) = ${di.aChiId}
              and (a.da_lavoro_id is null) = ${!daEE} and exists (select 1 ${puoDirlo(da, di, oggi)})`)
        ).rows.length > 0,
      async registra(tx) {
        const [ora] = (await tx.execute<Situazione>(situazione(da, di, campi.mesi.map((m) => m.slice(0, 10)), oggi))).rows;
        if (!ora) return { esito: "non-trovata" };
        // Prima dei mesi: se il canone adesso va a un altro, il suo mese può non esserci più, e deve leggere perché.
        const { versione, dove, aChi } = ora.incarico;
        if (campi.incarico !== versione) return { esito: "incarico-cambiato", dove, aChi };
        // Un mese che non è suo, o che non c'è, non si distingue da una casa che non è sua.
        if (campi.mesi.some((scritto) => !ora.mesi.some((m) => m.mese === scritto.split("/")[0]))) return { esito: "non-trovata" };
        const { mesi, spariti, cambiati } = mesiScelti({ mesi: ora.mesi.filter((m) => manca(m) > 0) }, campi.mesi);
        if (spariti.length > 0) {
          const pagati = await giaScritti(tx, spariti);
          return pagati.length > 0 ? { esito: "gia-pagato", mesi: pagati } : { esito: "cambiato", mesi: [] };
        }
        if (cambiati.length > 0) return { esito: "cambiato", mesi: await giaScritti(tx, cambiati) };
        if (ora.dellaSocieta && !ora.rappresentanteId) return { esito: "senza-rappresentante" };
        // Che sia arrivato di meno non lo decide l'incarico: è un fatto, e si scrive. Contanti non ce ne sono.
        const importo = campi.importo === undefined ? mesi.reduce((somma, m) => somma + manca(m), 0) : importoScritto(campi.importo);
        const impedimento = cosaImpedisce({ mesi, importo, parziali: true, contantiOggi: null });
        // Prima di «è troppo»: chi trova più di quanto manca spesso sta riscrivendo soldi già scritti (come in bonifico.ts).
        const giaScritte = [...new Map(aLui([...ora.suoi, ...ora.diQueiMesi], di.aChiId).map((s) => [s.id, s])).values()];
        const forse = forseGiaConfermati(giaScritte, { locazioneId: di.locazioneId, mesi: mesi.map((m) => m.mese), importo, oggi });
        if ((!impedimento || impedimento.perche === "troppo") && forse.some((s) => !campi.visti.includes(s.id))) return { esito: "altri-soldi", scritti: forse };
        if (impedimento || importo === null) return { esito: "impedito", impedimento: impedimento ?? { perche: "importo" } };

        const il = sql`${adesso.toISOString()}::timestamptz`;
        const fonte = daEE?.fonte ?? "piattaforma";
        const daLavoro = daEE?.operatore.accountDiLavoroId ?? null;
        await tx.execute(sql`
          insert into arrivo (id, locazione_id, agenzia_id, persona_id, societa_id, rappresentante_id, importo, fonte, da_lavoro_id, altri_soldi, registrato_il)
          values (${di.modulo}, ${di.locazioneId}, ${ora.agenziaId}, ${ora.dellaSocieta ? null : di.aChiId}, ${ora.dellaSocieta ? di.aChiId : null}, ${ora.rappresentanteId},
            ${importo}, ${fonte}, ${daLavoro}, ${forse.length > 0}, ${il})`);
        await scriviLeParti(tx, { arrivoId: di.modulo }, { casaId: ora.casaId, locazioneId: di.locazioneId, mesi, parti: dividi(importo, mesi), oggi });
        await tx.execute(sql`
          insert into fatto (voce, tipo, fonte, da_lavoro_id, locazione_id, arrivo_id, il)
          values ('canone', 'arrivo-registrato', ${fonte}, ${daLavoro}, ${di.locazioneId}, ${di.modulo}, ${il})`);
        return { esito: "registrato" };
      },
    });
  // La pagina di chi possiede non ha il numero nel suo indirizzo: chiede com'è andata per l'affitto (richiediFraPoco).
  const esito = await mentreSiRegistra(di.modulo, () => mentreSiRegistra(di.locazioneId, registra));
  if (registratoAdesso(esito)) await avvisaDellArrivo(db, di.modulo, oggi);
  return esito;
}

// «Canone pagato» o «acconto pagato» (scelta L; PRODUCT.md §10.5): chi ha mandato i soldi qui non si sa, perciò a tutti quelli che
// abitavano lì in quei mesi, e a chi riceve. Per una società, a chi la rappresenta oggi. A ogni persona uno solo: prima viene chi abita lì ancora.
async function avvisaDellArrivo(db: Database, modulo: string, oggi: string) {
  await avvisaChiPuo("canone-pagato", async () => {
    const [a] = (
      await db.execute<Pick<Indirizzo, "via" | "civico" | "interno"> & { mesi: MeseNelMessaggio[]; riceve: Recapito | null; abitavano: { a: Recapito | null; ancora: boolean }[] }>(sql`
        select c.via, c.civico, c.interno, m.mesi, ${recapitoInJson(sql`coalesce(a.persona_id, ${chiRappresenta(sql`a.societa_id`, oggi)})`)} as riceve,
          (select coalesce(json_agg(json_build_object('a', ${recapitoInJson(sql`coalesce(q.persona_id, ${chiRappresenta(sql`q.societa_id`, oggi)})`)},
              'ancora', q.al is null or q.al >= ${oggi}::date) order by (q.al is null or q.al >= ${oggi}::date) desc, q.dal, q.creato_il, q.id), '[]')
            from inquilino q where q.locazione_id = a.locazione_id and q.dal < m.ultimo + interval '1 month' and (q.al is null or q.al >= m.primo)) as abitavano
        from arrivo a join locazione l on l.id = a.locazione_id join casa c on c.id = l.casa_id
          cross join lateral (select min(k.mese) as primo, max(k.mese) as ultimo, json_agg(json_build_object('mese', k.mese, 'intero', conto.pagato >= conto.dovuto) order by k.mese) as mesi
            from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id cross join lateral conto_del_mese(k.id) conto where p.arrivo_id = a.id) m
        where a.id = ${modulo}`)
    ).rows;
    if (!a) return [];
    const persone = new Map<string, { a: Recapito; avviso: Avviso }>();
    for (const { a: chi, loLegge } of [{ a: a.riceve, loLegge: true }, ...a.abitavano.map((q) => ({ a: q.a, loLegge: q.ancora }))])
      if (chi && !persone.has(chi.personaId)) persone.set(chi.personaId, { a: chi, avviso: avvisoDellArrivo({ ...a, oggi, loLegge }) });
    return [...persone.values()];
  });
}
