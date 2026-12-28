import { sql } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import { leCaseDelCliente, leCaseInSql, type CasaDelCliente, type LeCaseDelCliente } from "../guardiano/case-del-cliente.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import type { Indirizzo } from "./chi-e-dove.ts";
import { avvisoDellaContabile } from "./avvisi-del-canone.ts";
import { avvisaChiPuo, chiRappresenta, recapitoInJson, type Recapito } from "./avvisi-del-canone.server.ts";
import { UUID, type Esecutore } from "./case.server.ts";
import type { Rifiuto } from "./contabile.ts";
import { CONTABILI_AL_GIORNO, type PercheNonSiSalva } from "./contabile-di-chi-abita.ts";
import { daLePagine, riceviUnaFoto, type EsitoDellaFoto } from "./foto.server.ts";
import { chiLiHaPagati } from "./incasso.server.ts";
import { conIlPdf, IL_CONTENUTO } from "./pdf-da-fuori.server.ts";
import { mentreSiRegistra, registratoAdesso, unaVoltaSola } from "./una-volta-sola.server.ts";

// La contabile di chi abita (pezzo 7, sessione 7h; ARCHITECTURE.md, «Esiti della sessione 7h»): chi paga con bonifico sul conto di chi
// possiede può mandare il PDF della banca. È una prova, non un incasso: qui non si tocca nessuna tabella dei soldi, e nessun passaggio la
// aspetta. Chi la può mandare, a chi e per quali mesi lo dicono le case del guardiano («daMandare»): la stessa regola prima di ricevere il
// file e poi, con la casa bloccata, prima di salvarlo. Il database controlla di nuovo (migrazione 0038).

// «per»: la società per cui guarda, se è sua. «aId»: chi riceve quei soldi, e «mesi», com'erano nella pagina. «modulo»: il numero nato con
// la pagina, che è anche quello della contabile: lo stesso file mandato due volte si salva una volta sola.
// «foto»: le pagine già mandate, al posto del file.
export type ContabileMandata = { casaId: string; per: string; modulo: string; aId: string; mesi: string[]; sostituisce: string | null; foto: string[] | null };
export type EsitoDellInvio = { esito: "registrato" } | { esito: "non-trovata" } | { esito: "rifiutata"; perche: Rifiuto } | PercheNonSiSalva;

type SiManda = { locazioneId: string; aId: string; mesi: string[] };
const laCasa = (viste: LeCaseDelCliente, { casaId, per }: Pick<ContabileMandata, "casaId" | "per">) => viste.case.find((c) => c.casaId === casaId && c.ruolo === "inquilino" && (c.perLa?.id ?? "") === per);
// Che cosa si salva: a chi e per quali mesi. O perché no, con i mesi di cui si parla. Null: niente di suo.
function cosaSiManda(casa: CasaDelCliente, m: ContabileMandata): SiManda | Exclude<PercheNonSiSalva, { esito: "gia-pagato" }> | null {
  const sue = casa.contabili.filter((c) => c.sua);
  if (m.sostituisce !== null) {
    const prima = sue.find((c) => c.siApre?.id === m.sostituisce);
    if (!prima?.siApre) return null;
    if (prima.sostituita) return { esito: "gia-mandata", mesi: prima.mesi };
    if (prima.siApre.risposta) return { esito: "gia-risposta", mesi: prima.mesi, chi: prima.a };
    // La nuova prende il posto di quella di prima: stessa persona, e i suoi mesi ancora da confermare.
    return prima.aspettano.length > 0 ? { locazioneId: prima.locazioneId, aId: prima.siApre.aId, mesi: prima.aspettano } : { esito: "cambiato", mesi: prima.mesi };
  }
  if (sue.some((c) => c.aspettano.some((mese) => m.mesi.includes(mese)))) return { esito: "gia-mandata", mesi: m.mesi };
  const a = casa.daMandare.find((d) => d.aId === m.aId);
  if (!casa.affitto || !a || m.mesi.some((mese, n) => a.mesi[n]?.mese !== mese)) return { esito: "cambiato", mesi: m.mesi };
  // La stessa pagina in un'altra scheda ne ha già mandata una, che non aspetta più: di solito chi riceve i soldi le ha risposto.
  const questa = sue.find((c) => c.siApre?.id === m.modulo);
  if (questa) return questa.siApre?.risposta ? { esito: "gia-risposta", mesi: questa.mesi, chi: questa.a } : { esito: "cambiato", mesi: questa.mesi };
  return { locazioneId: casa.affitto.locazioneId, aId: a.aId, mesi: m.mesi };
}
// Se intanto quei mesi sono stati pagati si dice chi l'ha confermato e quando: è la prima cosa che chi ha mandato il file vuole sapere. Solo dei
// mesi che legge: li dice l'indirizzo, e uno di prima che entrasse è di altri.
async function perchePagato(db: Esecutore, casa: CasaDelCliente, { sostituisce, modulo }: ContabileMandata, no: Exclude<PercheNonSiSalva, { esito: "gia-pagato" }>): Promise<PercheNonSiSalva> {
  const locazioneId = casa.affitto?.locazioneId;
  if (!locazioneId || no.esito === "gia-mandata") return no;
  const { rows } = await db.execute<{ mese: string }>(sql`
    select k.mese::text from canone_del_mese k cross join lateral conto_del_mese(k.id) t
    where k.locazione_id = ${locazioneId} and k.mese::text = any(${sql.param(no.mesi.filter(casa.leggeIlMese))}::text[]) and t.pagato >= t.dovuto`);
  if (rows.length === 0) return no;
  const [g] = await chiLiHaPagati(db, locazioneId, rows.map((r) => r.mese));
  // Dove la pagina dice già «Inviata», o sostituisce, non c'è un canone da scegliere.
  const siSceglie = sostituisce === null && !casa.contabili.some((c) => c.siApre?.id === modulo);
  const daMandare = new Set(siSceglie ? casa.daMandare.flatMap((d) => d.mesi.map((m) => m.mese)) : []);
  // A un cliente chi lavora in agenzia è «ƎE».
  return g ? { esito: "gia-pagato", mesi: [g.mese], restano: no.mesi.filter((mese) => daMandare.has(mese)), scritto: { il: g.il, importo: g.importo, aChi: g.aChi ?? null, chi: g.chi ? "ƎE" : null } } : no;
}

// Le case di chi manda, lette di nuovo con la casa già bloccata: ciò che un altro ha scritto intanto si vede.
async function rilette(tx: Esecutore, personaId: string, oggi: string): Promise<LeCaseDelCliente | null> {
  const { rows } = await tx.execute<{ lette: Parameters<typeof leCaseDelCliente>[0] }>(sql`select ${leCaseInSql(oggi)} as lette from persona where id = ${personaId}`);
  return rows[0] ? leCaseDelCliente(rows[0].lette, personaId, oggi) : null;
}

const UN_MESE = /^20\d\d-(0[1-9]|1[0-2])-01$/;
// «viste»: le case di chi manda, appena lette dal guardiano. Chi non c'entra, o arriva tardi, ha la sua risposta prima che il file si legga.
export async function riceviLaContabileDiChiAbita(
  db: Database,
  personaId: string,
  viste: LeCaseDelCliente,
  mandata: ContabileMandata,
  corpo: ReadableStream<Uint8Array> | null,
  dichiarati: number | null,
  adesso = new Date(),
): Promise<EsitoDellInvio> {
  const { modulo, casaId, per, aId, sostituisce } = mandata;
  if (![modulo, casaId, ...(sostituisce === null ? [aId] : [sostituisce]), ...(per ? [per] : [])].every((id) => UUID.test(id))) return { esito: "non-trovata" };
  // Chi ne sostituisce una non dice i mesi: sono i suoi.
  if (sostituisce === null && !(mandata.mesi.length > 0 && mandata.mesi.every((mese) => UN_MESE.test(mese)))) return { esito: "non-trovata" };
  const oggi = oggiARoma(adesso);
  const prima = laCasa(viste, mandata);
  if (!prima) return { esito: "non-trovata" };
  const adessoNo = cosaSiManda(prima, mandata);
  if (!adessoNo) return { esito: "non-trovata" };
  // Se il numero c'è già può essere lo stesso file mandato di nuovo dopo una rete caduta: lo dice il confronto, con il file in mano.
  const { rows: [sue] } = await db.execute<{ questa: boolean; oggi: number }>(sql`
    select coalesce(bool_or(b.id = ${modulo}), false) as questa, count(*) filter (where (b.inviata_il at time zone 'Europe/Rome')::date = ${oggi}::date)::integer as oggi
    from contabile_di_chi_abita b where b.caricata_da = ${personaId}`);
  if (!sue?.questa) {
    if ("esito" in adessoNo) return perchePagato(db, prima, mandata, adessoNo);
    if (sue && sue.oggi >= CONTABILI_AL_GIORNO) return { esito: "troppe", mesi: adessoNo.mesi };
  }

  const esito = await mentreSiRegistra(modulo, () =>
    conIlPdf<EsitoDellInvio>({ chi: { id: personaId, banco: false }, corpo, dichiarati, daFoto: daLePagine(db, { personaId }, casaId, mandata.foto) }, ({ impronta, aPezzi }) =>
      unaVoltaSola<EsitoDellInvio>(db, {
        async blocca(tx) {
          await aPezzi(tx);
          return (await tx.execute(sql`select 1 from casa where id = ${casaId} for no key update`)).rows.length > 0;
        },
        giaArrivato: async (esecutore) => {
          // Fuori dalla transazione il numero era di un'altra cosa.
          if (esecutore === db) return false;
          return (await esecutore.execute(sql`select 1 from contabile_di_chi_abita b where b.id = ${modulo} and b.caricata_da = ${personaId} and b.impronta = ${impronta}`)).rows.length > 0;
        },
        async registra(tx) {
          const ora = await rilette(tx, personaId, oggi);
          const casa = ora && laCasa(ora, mandata);
          const siManda = casa && cosaSiManda(casa, mandata);
          if (!siManda) return { esito: "non-trovata" };
          if ("esito" in siManda) return perchePagato(tx, casa, mandata, siManda);
          const { locazioneId, mesi } = siManda;
          const il = sql`${adesso.toISOString()}::timestamptz`;
          await tx.execute(sql`
            insert into contabile_di_chi_abita (id, locazione_id, agenzia_id, persona_id, societa_id, caricata_da, rappresentante_id, a_persona_id, a_societa_id, sostituisce_id, contenuto, impronta, inviata_il)
            select ${modulo}, l.id, l.agenzia_id, ${per ? null : personaId}::uuid, ${per || null}::uuid, ${personaId}, ${per ? sql`(select r.id from rappresentante r where r.societa_id = ${per} and r.persona_id = ${personaId} and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date) limit 1)` : sql`null::uuid`},
              (select p.id from persona p where p.id = ${siManda.aId}), (select s.id from societa s where s.id = ${siManda.aId}), ${sostituisce}::uuid, ${IL_CONTENUTO}, ${impronta}, ${il}
            from locazione l where l.id = ${locazioneId}`);
          await tx.execute(sql`insert into mese_della_contabile (contabile_id, mese) values ${sql.join(mesi.map((mese) => sql`(${modulo}, ${mese}::date)`), sql`, `)}`);
          return { esito: "registrato" };
        },
      }),
    ),
  );
  // Una che ne sostituisce un'altra non manda niente: chi conferma ha già il suo messaggio.
  if (registratoAdesso(esito) && sostituisce === null) await avvisaDellaContabile(db, modulo, oggi);
  return esito;
}

// Una foto della contabile, che aspetta le altre. Solo da chi abita e ha una contabile da mandare, o una già mandata da sostituire. Se quei mesi
// intanto sono pagati si dice quando le foto diventano una contabile, con chi l'ha scritto.
export async function riceviLaFotoDiChiAbita(db: Database, personaId: string, viste: LeCaseDelCliente, casaId: string, corpo: ReadableStream<Uint8Array> | null, dichiarati: number | null): Promise<EsitoDellaFoto> {
  if (!viste.case.some((c) => c.casaId === casaId && c.ruolo === "inquilino" && (c.daMandare.length > 0 || c.contabili.some((b) => b.sua)))) return { esito: "non-trovata" };
  return riceviUnaFoto(db, { personaId }, casaId, { corpo, dichiarati });
}

// «Una contabile da confermare» (scelta L; PRODUCT.md §10.5): solo a chi riceve quei soldi, o a chi rappresenta oggi la società. Senza
// cifre, e uno solo anche se è per più mesi.
async function avvisaDellaContabile(db: Database, id: string, oggi: string) {
  await avvisaChiPuo("contabile-da-confermare", async () => {
    const { rows } = await db.execute<Pick<Indirizzo, "via" | "civico" | "interno"> & { a: Recapito | null; mesi: string[] }>(sql`
      select c.via, c.civico, c.interno, ${recapitoInJson(sql`coalesce(b.a_persona_id, ${chiRappresenta(sql`b.a_societa_id`, oggi)})`)} as a,
        array(select m.mese::text from mese_della_contabile m where m.contabile_id = b.id order by m.mese) as mesi
      from contabile_di_chi_abita b join locazione l on l.id = b.locazione_id join casa c on c.id = l.casa_id where b.id = ${id}`);
    return rows.map(({ a, ...di }) => ({ a, avviso: avvisoDellaContabile({ ...di, mesi: di.mesi.map((mese) => ({ mese, intero: true })), oggi }) }));
  });
}

// --- Le risposte. Quelle con i soldi nascono insieme all'arrivo (arrivo.server.ts), con la casa già bloccata: chi conferma tutto chiude ogni
// contabile che non ha più niente da aspettare, anche una arrivata dopo che la pagina si era aperta. «Di meno» chiude solo quelle di cui
// sono i soldi («viste»), e lo dice solo chi li riceve: se scrive ƎE la contabile resta da confermare (scelta C).
export async function rispondiConIlDenaro(tx: Esecutore, a: { arrivoId: string; viste: readonly string[]; adesso: Date }) {
  await tx.execute(sql`
    insert into risposta_alla_contabile (contabile_id, risposta, arrivo_id, il)
    select b.id, case when tutti.pagati then 'arrivato' else 'di-meno' end, a.id, ${a.adesso.toISOString()}::timestamptz
    from arrivo a join contabile_di_chi_abita b on b.locazione_id = a.locazione_id and (b.a_persona_id = a.persona_id or b.a_societa_id = a.societa_id)
      cross join lateral (select bool_and(k.id is not null and exists (select from conto_del_mese(k.id) t where t.pagato >= t.dovuto)) as pagati
        from mese_della_contabile m left join canone_del_mese k on k.locazione_id = b.locazione_id and k.mese = m.mese where m.contabile_id = b.id) tutti
    where a.id = ${a.arrivoId} and (tutti.pagati or b.id = any(${sql.param(a.viste)}::uuid[]))
      and exists (select from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id join mese_della_contabile m on m.contabile_id = b.id and m.mese = k.mese where p.arrivo_id = a.id)
      and not exists (select from contabile_di_chi_abita z where z.sostituisce_id = b.id) and not exists (select from risposta_alla_contabile r where r.contabile_id = b.id)`);
}

// «È quello che ho già confermato» (scelta C): chiude la contabile e non aggiunge soldi. «visti»: i soldi già confermati che la pagina ha
// mostrato; se uno di questi non c'è, o la contabile non aspetta più, si rilegge e non si scrive niente.
export type GiaConfermato = { contabileId: string; per: string; visti: string[] };
export async function rispondiGiaConfermato(db: Database, personaId: string, { contabileId, per, visti }: GiaConfermato, adesso = new Date()): Promise<{ esito: "registrato" | "non-trovata" | "cambiato" }> {
  const aId = per || personaId;
  if (![contabileId, aId, personaId, ...visti].every((id) => UUID.test(id)) || visti.length === 0) return { esito: "non-trovata" };
  const oggi = oggiARoma(adesso);
  const valido = (r: "r" | "p") => sql`${sql.raw(r)}.dal <= ${oggi}::date and (${sql.raw(r)}.al is null or ${sql.raw(r)}.al >= ${oggi}::date)`;
  // Chi riceve quei soldi, o chi rappresenta oggi la società, finché possiede la casa: come per «Ricevuto».
  const rappresentante = sql`(select r.id from rappresentante r where r.societa_id = b.a_societa_id and r.persona_id = ${personaId} and ${valido("r")} limit 1)`;
  const sua = sql`from contabile_di_chi_abita b join locazione l on l.id = b.locazione_id join casa c on c.id = l.casa_id
    where b.id = ${contabileId} and coalesce(b.a_persona_id, b.a_societa_id) = ${aId} and (b.a_persona_id = ${personaId} or ${rappresentante} is not null)
      and exists (select from proprieta p where p.casa_id = c.id and (p.persona_id = b.a_persona_id or p.societa_id = b.a_societa_id) and ${valido("p")})`;
  return mentreSiRegistra(contabileId, () => unaVoltaSola<{ esito: "registrato" | "non-trovata" | "cambiato" }>(db, {
    blocca: async (tx) => (await tx.execute(sql`select 1 ${sua} for no key update of c`)).rows.length > 0,
    giaArrivato: async (esecutore) => (await esecutore.execute(sql`select 1 from risposta_alla_contabile r where r.contabile_id = ${contabileId} and r.risposta = 'gia-confermato' and exists (select 1 ${sua})`)).rows.length > 0,
    async registra(tx) {
      const { rows } = await tx.execute(sql`
        insert into risposta_alla_contabile (contabile_id, risposta, arrivo_id, persona_id, rappresentante_id, il)
        select b.id, 'gia-confermato', ${visti.length === 1 ? (visti[0] ?? null) : null}::uuid, ${personaId}, ${rappresentante}, ${adesso.toISOString()}::timestamptz ${sua}
          and not exists (select from contabile_di_chi_abita z where z.sostituisce_id = b.id) and not exists (select from risposta_alla_contabile r where r.contabile_id = b.id)
          and (select count(*) from arrivo a where a.id = any(${sql.param(visti)}::uuid[]) and a.locazione_id = b.locazione_id and (a.persona_id = b.a_persona_id or a.societa_id = b.a_societa_id)) = ${new Set(visti).size}
        returning 1`);
      return { esito: rows.length > 0 ? "registrato" : "cambiato" };
    },
  }));
}
