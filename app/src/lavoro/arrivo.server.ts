import { sql, type SQL } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { nomeDi } from "../guardiano/case-del-cliente.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { finoAlPrimoMese, mesiCheMancano } from "../notte/canoni.server.ts";
import { cosaImpedisceLArrivo, forseGiaConfermati, leggiLaVerifica, type Base, type FonteDellArrivo, type ImpedimentoDellArrivo, type SoldiGiaScritti, type VerificaScritta } from "./arrivo.ts";
import { avvisoDellArrivo, type MeseNelMessaggio } from "./avvisi-del-canone.ts";
import { avvisaChiPuo, chiRappresenta, recapitoInJson, type Recapito } from "./avvisi-del-canone.server.ts";
import { UUID, type Esecutore } from "./case.server.ts";
import type { Indirizzo } from "./chi-e-dove.ts";
import { meseDopo } from "./correzione.ts";
import { dividi, manca, type MeseDaIncassare, type NumeroDellaRicevuta } from "./incasso.ts";
import { rispondiConIlDenaro } from "./contabile-di-chi-abita.server.ts";
import type { DovePaga } from "./incarico.ts";
import { chiLiHaPagati, importoScritto, mesiScelti, scriviLeParti } from "./incasso.server.ts";
import { aLui, SOLDI_DI_CHI_RICEVE, SOLDI_DI_QUEI_MESI, type SoldiLetti, ULTIMI_GIORNI } from "./soldi-gia-scritti.server.ts";
import { mentreSiRegistra, registratoAdesso, unaVoltaSola } from "./una-volta-sola.server.ts";

// I soldi arrivati a chi possiede (pezzo 7, sessione 7a; ticket .scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md,
// scelte A, B e G; ARCHITECTURE.md, «Esiti della sessione 7a»): dove il canone va sul conto di chi possiede, chi lo riceve dice che
// è arrivato, oppure ƎE lo scrive dopo averlo sentito. Ha le parti per mese dell'incasso, e lo stesso conto; non ha ricevuta,
// consegna né cassa, perché da ƎE quei soldi non passano.
// Le tre difese sono quelle dell'incasso, con lo stesso ordine dei blocchi per chi lavora e per chi possiede: la casa, la società
// che riceve, i mesi dal più vecchio (parte_dell_incasso_valida, migrazione 0033). Dalla sessione 7e la chiama la pagina di chi possiede
// (src/clienti/azioni-della-casa.server.ts), e prima di scrivere si guarda anche se quei soldi sono già stati contati (scelta C). Dalla 7f
// la chiama anche «Soldi arrivati a Marta Ferri» (src/routes/lavoro-arrivo.tsx): chi lavora in agenzia dice su che cosa si è basato.

// Chi lo dice: chi ha avuto i soldi, dal suo account, o chi lavora in agenzia, con la base della verifica com'è scritta nel modulo.
export type ChiLoDice = { personaId: string } | { operatore: Operatore; verifica: VerificaScritta };
// «aChiId»: la persona o la società che ha avuto i soldi. «modulo»: il numero nato quando la pagina si è aperta.
export type DiArrivo = { locazioneId: string; aChiId: string; modulo: string };
// Ogni mese con quanto mancava quando la pagina si è aperta («2027-02-01/127500»). Senza importo è arrivato tutto; con
// l'importo, quello che c'è scritto. «visti»: i soldi già scritti per cui ha risposto «Sono altri soldi». «incarico»: la versione che
// diceva dove va il bonifico. «rappresentante»: chi, per la pagina di ƎE, rappresentava la società e gliel'ha detto. «contabili»: di un
// arrivo di meno, le contabili di chi abita di cui sono i soldi (sessione 7h); chi lavora in agenzia non ne risponde nessuna.
export type CampiDellArrivo = { mesi: string[]; importo?: string; visti: string[]; incarico: string; rappresentante?: string; contabili?: string[] };

// Che cosa è già scritto di un mese, l'ultima volta. «aChi»: chi ha avuto i soldi, null se sono arrivati a ƎE. «chi»: chi l'ha scritto,
// null se è chi li ha avuti. A un cliente non si dice il nome di chi lavora in agenzia: «ƎE». Solo per chi ci lavora: la base di chi l'ha
// scritto, e la ricevuta se sono arrivati a ƎE.
export type GiaScritto = { mese: string; il: string; importo: number; aChi: string | null; chi: string | null; base?: Base; ricevuta?: NumeroDellaRicevuta };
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
  | { esito: "impedito"; impedimento: ImpedimentoDellArrivo }
  // Solo per chi lavora in agenzia: oggi nessuno rappresenta la società che ha avuto i soldi, e nessuno può averlo detto per lei; con
  // l'estratto conto si scrive lo stesso. O la rappresenta un altro da quando la pagina si è aperta: «chi».
  | { esito: "senza-rappresentante" }
  | { esito: "rappresentante-cambiato"; chi: string }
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
  rappresentante: { id: string; nome: string } | null;
  incarico: { versione: string; dove: DovePaga | null; aChi: string | null };
  // I soldi già andati a chi conferma, per questa casa o per un'altra dello stesso inquilino, e quelli dei mesi che ha scelto.
  suoi: SoldiLetti[];
  diQueiMesi: SoldiLetti[];
  // I mesi il cui canone può essere arrivato a questa persona, anche quelli già pagati, e quello che viene.
  mesi: MeseDaIncassare[];
};
// Chi lavora in agenzia può scrivere anche il primo mese di un affitto che deve ancora cominciare, pagato alla firma (sessione 7f), come
// per il bonifico a ƎE. Chi possiede arriva fino al mese che viene.
const finoA = (da: ChiLoDice, { locazioneId }: DiArrivo, oggi: string) => ("operatore" in da ? finoAlPrimoMese(oggi, sql`${locazioneId}::uuid`) : meseDopo(oggi));
const situazione = (da: ChiLoDice, di: DiArrivo, scelti: string[] | SQL, oggi: string) => {
  const perEE = "operatore" in da;
  return sql`
  with ${mesiCheMancano(oggi, { fino: finoA(da, di, oggi), soloDi: sql`${di.locazioneId}::uuid` })}
  select c.id as "casaId", c.agenzia_id as "agenziaId", s.id is not null as "dellaSocieta",
    (select json_build_object('id', r.id, 'nome', n.nome || ' ' || n.cognome) from rappresentante r join persona n on n.id = r.persona_id where r.societa_id = s.id and ${DI_OGGI("r", oggi)} order by r.dal limit 1) as rappresentante,
    (select json_build_object('versione', i.versione::text, 'dove', i.dove_paga, 'aChi', ${nomeDi(sql`i.indicata_persona_id`, sql`i.indicata_societa_id`)}) from incarico i where i.casa_id = c.id order by i.versione desc limit 1) as incarico,
    ${SOLDI_DI_CHI_RICEVE(sql`c.id`, oggi, { chi: sql`${di.aChiId}::uuid`, diChi: sql`select ${di.aChiId}::uuid`, perEE })} as suoi, ${SOLDI_DI_QUEI_MESI(di.locazioneId, scelti, { perEE })} as "diQueiMesi",
    (select coalesce(json_agg(m order by m.mese), '[]') from (
      select k.mese, t.scadenza, t.dovuto, t.pagato, true as aperto, k.aggiunto_il as "daPrima" from canone_del_mese k cross join lateral conto_del_mese(k.id) t
      where k.locazione_id = q.id ${perEE ? sql`` : sql`and k.aggiunto_il is null`}
      union all
      select mese, scadenza, canone + oneri, 0, false, null from mesi) m
      where puo_ricevere_il_canone(c.id, m.mese, case when s.id is null then ${di.aChiId}::uuid end, s.id, ${oggi}::date)) as mesi
  from (select l.id, l.casa_id ${puoDirlo(da, di, oggi)}) q join casa c on c.id = q.casa_id left join societa s on s.id = ${di.aChiId}`;
};
// Ciò che la domanda «Sono altri soldi?» guarda, ognuno una volta: la stessa lettura per la pagina di chi lavora e per il server.
const giaScritte = ({ suoi, diQueiMesi }: Pick<Situazione, "suoi" | "diQueiMesi">, aChiId: string) => [...new Map(aLui([...suoi, ...diQueiMesi], aChiId).map((s) => [s.id, s])).values()];

// «2027-02-01/127500»: un indirizzo o un modulo scritto a mano non deve arrivare al database.
const MESE_VISTO = /^\d{4}-(0[1-9]|1[0-2])-01\/\d{1,12}$/;

export async function registraLArrivo(db: Database, da: ChiLoDice, di: DiArrivo, campi: CampiDellArrivo, adesso = new Date()): Promise<EsitoArrivo> {
  const daEE = "operatore" in da ? da : null;
  if (!campi.mesi.every((m) => MESE_VISTO.test(m))) return { esito: "non-trovata" };
  const contabili = daEE ? [] : (campi.contabili ?? []);
  if (![di.locazioneId, di.aChiId, di.modulo, ...("personaId" in da ? [da.personaId] : []), ...contabili].every((id) => UUID.test(id))) return { esito: "non-trovata" };
  const oggi = oggiARoma(adesso);
  const giaScritti = async (tx: Esecutore, mesi: string[]): Promise<GiaScritto[]> =>
    (await chiLiHaPagati(tx, di.locazioneId, mesi)).map((g) => {
      const { mese, il, importo, chi } = g;
      const comune = { mese, il, importo, aChi: g.aChi ?? null, chi: chi && !daEE ? "ƎE" : chi };
      if (!daEE) return comune;
      if (g.aChi !== undefined) return { ...comune, ...(g.base && { base: g.base }) };
      return { ...comune, ricevuta: { numero: g.numero, anno: g.anno, carta: g.carta ?? null, blocchetto: g.blocchetto ?? null } };
    });

  const registra = () =>
    unaVoltaSola<EsitoArrivo>(db, {
      // Chi non c'entra ha subito la sua risposta e non ferma la casa di nessuno. Chi ha aspettato rilegge se può ancora.
      async blocca(tx) {
        if ((await tx.execute(sql`select 1 ${puoDirlo(da, di, oggi)} for no key update of c`)).rows.length === 0) return false;
        // Chi ha avuto i soldi: la società, o la persona. Così due operatrici che nello stesso istante scrivono lo stesso bonifico per due case
        // dello stesso inquilino passano una alla volta, e la seconda trova la domanda.
        await tx.execute(sql`select 1 from societa where id = ${di.aChiId} for no key update`);
        await tx.execute(sql`select 1 from persona where id = ${di.aChiId} for no key update`);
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
        // Con l'estratto conto non l'ha detto nessuno: vale anche se oggi nessuno rappresenta la società.
        const detto = !daEE || daEE.verifica.base === "detto";
        if (ora.dellaSocieta && detto) {
          if (!ora.rappresentante) return { esito: "senza-rappresentante" };
          if (daEE && campi.rappresentante !== ora.rappresentante.id) return { esito: "rappresentante-cambiato", chi: ora.rappresentante.nome };
        }
        // Che sia arrivato di meno non lo decide l'incarico: è un fatto, e si scrive. Contanti non ce ne sono.
        const importo = campi.importo === undefined ? mesi.reduce((somma, m) => somma + manca(m), 0) : importoScritto(campi.importo);
        // La base della verifica: solo quella scelta, mai una di partenza (sessione 7f).
        const letta = daEE && leggiLaVerifica(daEE.verifica, oggi);
        const verifica = letta?.verifica ?? null;
        const forse = forseGiaConfermati(giaScritte(ora, di.aChiId), { locazioneId: di.locazioneId, mesi: mesi.map((m) => m.mese), importo, accreditato: verifica?.accreditato ?? null, oggi });
        const impedimento = cosaImpedisceLArrivo({ mesi, importo, verifica: letta, daGuardare: forse.some((s) => !campi.visti.includes(s.id)) });
        if (impedimento?.perche === "altri-soldi") return { esito: "altri-soldi", scritti: forse };
        if (impedimento || importo === null) return { esito: "impedito", impedimento: impedimento ?? { perche: "importo" } };

        const il = sql`${adesso.toISOString()}::timestamptz`;
        const fonte = verifica?.fonte ?? "piattaforma";
        const daLavoro = daEE?.operatore.accountDiLavoroId ?? null;
        await tx.execute(sql`
          insert into arrivo (id, locazione_id, agenzia_id, persona_id, societa_id, rappresentante_id, importo, fonte, da_lavoro_id, base, accreditato_il, altri_soldi, registrato_il)
          values (${di.modulo}, ${di.locazioneId}, ${ora.agenziaId}, ${ora.dellaSocieta ? null : di.aChiId}, ${ora.dellaSocieta ? di.aChiId : null}, ${detto ? (ora.rappresentante?.id ?? null) : null},
            ${importo}, ${fonte}, ${daLavoro}, ${verifica?.base ?? null}, ${verifica?.accreditato ?? null}::date, ${forse.length > 0}, ${il})`);
        await scriviLeParti(tx, { arrivoId: di.modulo }, { casaId: ora.casaId, locazioneId: di.locazioneId, mesi, parti: dividi(importo, mesi), oggi });
        await rispondiConIlDenaro(tx, { arrivoId: di.modulo, viste: contabili, adesso });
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

// --- La pagina di chi lavora in agenzia, «Soldi arrivati a Marta Ferri» (sessione 7f). Una richiesta sola: ciò che c'è da scrivere, o ciò
// che è già scritto con questo modulo, sempre dal database. Null se la casa non è dell'agenzia, o se il suo canone non va a quella persona.
export type ArrivoScrittoDaEE = Indirizzo & {
  aChi: string;
  importo: number;
  // Per ogni mese quanto è arrivato, e quanto manca ancora adesso.
  parti: { mese: string; importo: number; manca: number }[];
  base: Base | null;
  fonte: FonteDellArrivo;
  accreditato: string | null;
  // Chi l'ha detto per la società.
  rappresentante: string | null;
  scritto: string;
  il: string;
  da: string;
};
export type PaginaDellArrivo = Indirizzo & {
  aChi: string;
  societa: boolean;
  rappresentante: { id: string; nome: string } | null;
  incarico: { versione: string; dove: DovePaga | null; aChi: string | null };
  dal: string | null;
  al: string | null;
  inquilini: string[];
  mesi: (MeseDaIncassare & { daPrima: string | null })[];
  // Un mese che può essere arrivato a questa persona c'è, o c'è stato.
  haMesi: boolean;
  scritti: SoldiGiaScritti[];
};
const NOME_DI = (persona: string, societa: string) => nomeDi(sql.raw(persona), sql.raw(societa));
export async function arrivoDaScrivere(db: Database, operatore: Operatore, di: DiArrivo & { casaId: string }, oggi = oggiARoma()): Promise<{ registrato: ArrivoScrittoDaEE } | { registrato: null; daScrivere: PaginaDellArrivo } | null> {
  if (![di.casaId, di.locazioneId, di.aChiId, di.modulo].every((id) => UUID.test(id))) return null;
  // Chi guarda la pagina non ha ancora scelto niente.
  const da: ChiLoDice = { operatore, verifica: { base: "", come: "", accreditato: "" } };
  const aperti = sql`array(select k.mese::text from canone_del_mese k cross join lateral conto_del_mese(k.id) t where k.locazione_id = ${di.locazioneId} and t.pagato < t.dovuto)`;
  type Letta = Omit<PaginaDellArrivo, "societa" | "haMesi" | "scritti"> & Pick<Situazione, "dellaSocieta" | "suoi" | "diQueiMesi">;
  const [riga] = (
    await db.execute<{ registrato: ArrivoScrittoDaEE | null; daScrivere: Letta | null }>(sql`
      select (select json_build_object('via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune, 'aChi', ${NOME_DI("a.persona_id", "a.societa_id")}, 'importo', a.importo,
            'parti', (select json_agg(json_build_object('mese', k.mese, 'importo', p.importo, 'manca', t.dovuto - t.pagato) order by k.mese)
              from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id cross join lateral conto_del_mese(k.id) t where p.arrivo_id = a.id),
            'base', a.base, 'fonte', a.fonte, 'accreditato', a.accreditato_il, 'scritto', (a.registrato_il at time zone 'Europe/Rome')::date, 'il', a.registrato_il, 'da', d.nome || ' ' || d.cognome,
            'rappresentante', (select n.nome || ' ' || n.cognome from rappresentante r join persona n on n.id = r.persona_id where r.id = a.rappresentante_id))
          from arrivo a join locazione l on l.id = a.locazione_id join casa c on c.id = l.casa_id join account_di_lavoro d on d.id = a.da_lavoro_id
          where a.id = ${di.modulo} and a.locazione_id = ${di.locazioneId} and c.id = ${di.casaId} and c.agenzia_id = ${operatore.agenziaId} and coalesce(a.persona_id, a.societa_id) = ${di.aChiId}) as registrato,
        (select to_json(x) from (select s.*, c.via, c.civico, c.interno, c.comune, ${NOME_DI("p.id", "z.id")} as "aChi", l.dal, l.al,
            (select coalesce(json_agg(${NOME_DI("q.persona_id", "q.societa_id")} order by q.dal, q.creato_il, q.id), '[]') from inquilino q where q.locazione_id = l.id and (q.al is null or q.al >= least(${oggi}::date, coalesce(l.al, ${oggi}::date)))) as inquilini
          from (${situazione(da, di, aperti, oggi)}) s join casa c on c.id = s."casaId" join locazione l on l.id = ${di.locazioneId}
            left join persona p on p.id = ${di.aChiId} left join societa z on z.id = ${di.aChiId}
          where c.id = ${di.casaId}) x) as "daScrivere"`)
  ).rows;
  if (riga?.registrato) return { registrato: { ...riga.registrato, il: new Date(riga.registrato.il).toISOString() } };
  if (!riga?.daScrivere) return null;
  const { via, civico, interno, comune, aChi, dellaSocieta, rappresentante, incarico, dal, al, inquilini, mesi, suoi, diQueiMesi } = riga.daScrivere;
  return {
    registrato: null,
    daScrivere: { via, civico, interno, comune, aChi, societa: dellaSocieta, rappresentante, incarico, dal, al, inquilini, mesi: mesi.filter((m) => manca(m) > 0), haMesi: mesi.length > 0, scritti: giaScritte({ suoi, diQueiMesi }, di.aChiId).sort((a, b) => b.giorno.localeCompare(a.giorno)) },
  };
}

// Nella scheda della casa, dove il canone va sul conto di chi possiede (sessione 7f): quanto manca di ogni affitto e l'ultimo arrivo scritto,
// da chiunque. Una riga per affitto e per chi l'incarico indica, o indicava quando il mese non era ancora pagato. Non serve che ci sia un
// inquilino in Connetto. «adesso»: è chi l'incarico indica oggi. Pagato tutto, un arrivo resta in vista per un mese anche dove adesso si paga
// in un altro modo: a chi l'ha appena confermato la sua pagina dice «Lo vede anche ƎE».
export type AffittoDaRicevere = {
  locazioneId: string;
  aChiId: string;
  aChi: string;
  adesso: boolean;
  dal: string;
  al: string | null;
  inquilini: string[];
  mese: { mese: string; scadenza: string; manca: number; pagato: number } | null;
  altri: number;
  ultimo: SoldiGiaScritti | null;
};
export const affittiDaRicevereInJson = (casa: SQL, oggi: string) => sql`(
  select coalesce(json_agg(json_build_object('locazioneId', l.id, 'aChiId', r.id, 'aChi', ${NOME_DI("r.persona", "r.societa")}, 'adesso', r.adesso, 'dal', l.dal, 'al', l.al,
      'inquilini', (select coalesce(json_agg(${NOME_DI("q.persona_id", "q.societa_id")} order by q.dal, q.creato_il, q.id), '[]') from inquilino q
        where q.locazione_id = l.id and (q.al is null or q.al >= least(${oggi}::date, coalesce(l.al, ${oggi}::date)))),
      'mese', m.mese, 'altri', coalesce(m.quanti - 1, 0), 'ultimo', u.ultimo) order by r.adesso desc, l.dal desc, l.id, r.id), '[]')
  from (select coalesce(i.indicata_persona_id, i.indicata_societa_id) as id, i.indicata_persona_id as persona, i.indicata_societa_id as societa,
        bool_or(i.versione = (select max(x.versione) from incarico x where x.casa_id = i.casa_id)) as adesso
      from incarico i where i.casa_id = ${casa} and i.dove_paga = 'bonifico-proprietario'
        and exists (select from casa attiva where attiva.id = i.casa_id and attiva.attiva_dal <= ${oggi}::date) group by i.indicata_persona_id, i.indicata_societa_id) r
    join locazione l on l.casa_id = ${casa} and l.dal is not null
    left join lateral (
      select json_build_object('mese', k.mese, 'scadenza', t.scadenza, 'manca', t.dovuto - t.pagato, 'pagato', t.pagato) as mese, count(*) over ()::int as quanti
      from canone_del_mese k cross join lateral conto_del_mese(k.id) t
      where k.locazione_id = l.id and t.pagato < t.dovuto and puo_ricevere_il_canone(${casa}, k.mese, r.persona, r.societa, ${oggi}::date)
      order by k.mese limit 1) m on true
    left join lateral (
      select json_build_object('id', a.id, 'come', 'confermati', 'giorno', (a.registrato_il at time zone 'Europe/Rome')::date, 'scritto', (a.registrato_il at time zone 'Europe/Rome')::date, 'importo', a.importo,
          'mesi', (select json_agg(k.mese order by k.mese) from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id where p.arrivo_id = a.id),
          'locazioneId', a.locazione_id, 'aLui', true, 'daEE', a.da_lavoro_id is not null, 'base', a.base, 'fonte', a.fonte, 'accreditato', a.accreditato_il,
          'da', (select d.nome || ' ' || d.cognome from account_di_lavoro d where d.id = a.da_lavoro_id)) as ultimo
      from arrivo a where a.locazione_id = l.id and coalesce(a.persona_id, a.societa_id) = r.id order by a.registrato_il desc, a.id limit 1) u on true
  where exists (select from proprieta p where p.casa_id = ${casa} and (p.persona_id = r.persona or p.societa_id = r.societa) and ${DI_OGGI("p", oggi)})
    and (m.mese is not null or (r.adesso and (l.al is null or l.al >= ${oggi}::date) and incarico_firmato_da_tutti(${casa}, ${oggi}::date))
      or (u.ultimo ->> 'scritto')::date > ${oggi}::date - ${ULTIMI_GIORNI}::integer))`;

// «Canone pagato» o «acconto pagato» (scelta L; PRODUCT.md §10.5): chi ha mandato i soldi qui non si sa, perciò a tutti quelli che
// abitavano lì in quei mesi, e a chi riceve. Per una società, a chi la rappresenta oggi. A ogni persona uno solo. Un arrivo può essere di più
// mesi: a chi abitava si dicono solo i suoi, e un arrivo che è anche di un mese non suo, passato il mese, in Connetto non lo trova (sessione 7f). Finché
// l'affitto non comincia, chi riceve può non leggerlo ancora nella sua casa (lo legge solo se ce n'è un altro in corso): nemmeno a lui il
// messaggio dice di guardarci.
async function avvisaDellArrivo(db: Database, modulo: string, oggi: string) {
  await avvisaChiPuo("canone-pagato", async () => {
    const [a] = (
      await db.execute<Pick<Indirizzo, "via" | "civico" | "interno"> & { mesi: MeseNelMessaggio[]; riceve: Recapito | null; cominciato: boolean; abitavano: { a: Recapito | null; dal: string; al: string | null; laVede: boolean }[] }>(sql`
        select c.via, c.civico, c.interno, m.mesi, ${recapitoInJson(sql`coalesce(a.persona_id, ${chiRappresenta(sql`a.societa_id`, oggi)})`)} as riceve, l.dal <= ${oggi}::date as cominciato,
          (select coalesce(json_agg(json_build_object('a', ${recapitoInJson(sql`coalesce(q.persona_id, ${chiRappresenta(sql`q.societa_id`, oggi)})`)}, 'dal', date_trunc('month', q.dal)::date, 'al', q.al,
              'laVede', q.dal <= ${oggi}::date and (q.al is null or q.al >= ${oggi}::date)) order by q.dal, q.creato_il, q.id), '[]')
            from inquilino q where q.locazione_id = a.locazione_id and q.dal < m.ultimo + interval '1 month' and (q.al is null or q.al >= m.primo)) as abitavano
        from arrivo a join locazione l on l.id = a.locazione_id join casa c on c.id = l.casa_id
          cross join lateral (select min(k.mese) as primo, max(k.mese) as ultimo, json_agg(json_build_object('mese', k.mese, 'intero', conto.pagato >= conto.dovuto) order by k.mese) as mesi
            from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id cross join lateral conto_del_mese(k.id) conto where p.arrivo_id = a.id) m
        where a.id = ${modulo}`)
    ).rows;
    if (!a) return [];
    const persone = new Map<string, { a: Recapito; mesi: Set<MeseNelMessaggio>; loLegge: boolean }>();
    const loSa = (chi: Recapito | null, mesi: MeseNelMessaggio[], laVede: boolean) => {
      if (!chi || mesi.length === 0) return;
      const gia = persone.get(chi.personaId);
      persone.set(chi.personaId, { a: chi, mesi: new Set([...(gia?.mesi ?? []), ...mesi]), loLegge: (gia?.loLegge ?? false) || (laVede && mesi.length === a.mesi.length) });
    };
    loSa(a.riceve, a.mesi, a.cominciato);
    for (const q of a.abitavano) loSa(q.a, a.mesi.filter(({ mese }) => q.dal <= mese && (q.al === null || q.al >= mese)), q.laVede);
    return [...persone.values()].map(({ a: chi, mesi, loLegge }) => ({ a: chi, avviso: avvisoDellArrivo({ ...a, mesi: a.mesi.filter((m) => mesi.has(m)), oggi, loLegge }) }));
  });
}
