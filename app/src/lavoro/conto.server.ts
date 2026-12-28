import { sql, type SQL } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { filtroDellePersone, filtroDelleSocieta, oggiARoma, VOCE_DELLA_SOCIETA } from "../guardiano/guardiano.server.ts";
import { UUID, type Esecutore } from "./case.server.ts";
import { indirizzoBreve, type Indirizzo } from "./chi-e-dove.ts";
import { CON_CHE_COSA_SI_VERIFICA, LUNGHEZZA_DELL_INTESTATARIO, type ConCheCosaSiVerifica, type ErroriDelConto, type ModuloDelConto } from "./conto.ts";
import type { EsitoDelContoInPagina } from "./conto-per-i-bonifici.tsx";
import { leggiIban } from "./iban.ts";
import { senzaInvisibili } from "./testo.ts";
export type { ModuloDelConto } from "./conto.ts";

// Il conto su cui si paga (pezzo 7, sessione 7d; PRODUCT.md §12, 26/12/2026; ticket
// .scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md, proposta 2). Quello di chi riceve i soldi lo scrive un
// operatore in agenzia, con quella persona davanti: per una società, con chi la rappresenta oggi. Quello di ƎE lo scrive solo il
// comando di chi mantiene Connetto. Un cambio è una riga in più: quelle di prima restano, con data, autore e base della verifica.
// L'IBAN non va nel quaderno, nei registri del server o negli indirizzi delle pagine: solo nella tabella e in chi la legge da qui.

const VOCE = "adesione-e-documento";
const comeChi = (operatore: Operatore) => ({ tipo: "lavoro" as const, agenziaId: operatore.agenziaId });
const pulito = (testo: string) => senzaInvisibili(testo).normalize("NFC").trim().replace(/\s+/g, " ");
export type DiChi = { personaId: string } | { societaId: string };

// Chi può scrivere e cambiare un conto: per ora ogni operatore della sua agenzia. Il controllo sta solo qui, per le pagine e per
// chi scrive: il pezzo 7-bis lo restringe a chi l'agenzia ha scelto.
export const puoCambiareIlConto = (operatore: Operatore, agenziaId: string) => operatore.agenziaId === agenziaId;

// Riceve i soldi di una casa: è la persona, o la società, indicata nell'ultima versione dell'incarico, e la casa è ancora sua. Di chi
// non li riceve l'IBAN non serve, e non si tiene.
export const riceveISoldiInSql = (persona: SQL, societa: SQL, oggi: string) => sql`exists (
  select from proprieta p join lateral (select * from incarico i where i.casa_id = p.casa_id order by i.versione desc limit 1) i on true
  where (p.persona_id = ${persona} or p.societa_id = ${societa}) and (p.al is null or p.al >= ${oggi}::date)
    and (i.indicata_persona_id = ${persona} or i.indicata_societa_id = ${societa}))`;

// --- Il conto nella pagina di chi riceve i soldi, per l'operatore: quello di adesso per intero, quelli di prima con le ultime quattro
// cifre, così nessuno copia un conto vecchio. Null se non riceve i soldi di nessuna casa. Dentro la richiesta della pagina.
type RigaDelConto = { id: string; intestatario: string; iban: string; giorno: string; verificatoCon: ConCheCosaSiVerifica; davanti: string; da: string };
export type ContoPerLaPagina = { adesso: RigaDelConto | null; prima: (Omit<RigaDelConto, "iban"> & { finale: string })[] };
export const contoPerLaPaginaInSql = (agenzia: SQL, persona: SQL, societa: SQL, oggi: string) => sql`case when ${riceveISoldiInSql(persona, societa, oggi)} then (
  select coalesce(json_agg(json_build_object('id', k.id, 'intestatario', k.intestatario, 'iban', k.iban, 'giorno', k.giorno, 'verificatoCon', k.verificato_con,
      'davanti', p.nome || ' ' || p.cognome, 'da', d.nome || ' ' || d.cognome) order by k.numero desc), '[]')
  from conto_bancario k join persona p on p.id = k.davanti_persona_id join account_di_lavoro d on d.id = k.da_lavoro_id
  where k.agenzia_id = ${agenzia} and (k.persona_id = ${persona} or k.societa_id = ${societa})) end`;
export function contoPerLaPagina(righe: RigaDelConto[] | null): ContoPerLaPagina | null {
  if (righe === null) return null;
  const [adesso, ...prima] = righe;
  return { adesso: adesso ?? null, prima: prima.map(({ iban, ...r }) => ({ ...r, finale: iban.slice(-4) })) };
}
// Le società che la persona rappresenta oggi e che ricevono i soldi di una casa: il conto è loro, e si scrive nella loro pagina.
export type ContoDellaSocieta = { societaId: string; ragioneSociale: string; manca: boolean };
export const contiDelleSocietaInSql = (persona: SQL, agenziaId: string, oggi: string) => sql`(
  select coalesce(json_agg(json_build_object('societaId', s.id, 'ragioneSociale', s.ragione_sociale, 'manca', conto_in_vigore(s.agenzia_id, null, s.id) is null) order by s.ragione_sociale), '[]')
  from rappresentante r join societa s on s.id = r.societa_id and s.agenzia_id = ${agenziaId}
  where r.persona_id = ${persona} and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date) and ${riceveISoldiInSql(sql`null::uuid`, sql`s.id`, oggi)})`;

export type EsitoDelConto =
  | { esito: "scritto" | "cambiato" | "uguale" | "cambiato-intanto" | "senza-rappresentante" | "non-indicata" | "non-trovata" }
  | { esito: "errori"; errori: ErroriDelConto };

function leggiIlModulo(modulo: ModuloDelConto) {
  const errori: ErroriDelConto = {};
  const intestatario = pulito(modulo.intestatario);
  // I caratteri come li conta il database: una faccina è uno, e per «length» due. Se no la rifiuta lui, e PostgreSQL scrive nel suo
  // registro la riga intera, con l'IBAN.
  const quanti = Array.from(intestatario).length;
  if (quanti < 2) errori.intestatario = "manca";
  else if (quanti > LUNGHEZZA_DELL_INTESTATARIO) errori.intestatario = "lungo";
  const letto = leggiIban(senzaInvisibili(modulo.iban));
  if ("errore" in letto) errori.iban = letto;
  return { errori, intestatario, iban: "iban" in letto ? letto.iban : "" };
}

// L'ultimo conto e quello nuovo, uno alla volta: chi chiama ha già bloccato di chi è. Senza un cambio non si scrive niente.
type Nuovo = { agenziaId: string; persona: string | null; societa: string | null; intestatario: string; iban: string; giorno: string };
type Base = { con: ConCheCosaSiVerifica; davanti: string; da: string } | { verifica: string; scrittoDa: string };
const inVigore = async (tx: Esecutore, n: Pick<Nuovo, "agenziaId" | "persona" | "societa">) =>
  (
    await tx.execute<{ id: string; numero: number; intestatario: string; iban: string; diPrima: string | null }>(sql`
      select k.id, k.numero, k.intestatario, k.iban,
        (select z.id from conto_bancario z where z.agenzia_id = k.agenzia_id and z.persona_id is not distinct from k.persona_id and z.societa_id is not distinct from k.societa_id and z.numero = k.numero - 1) as "diPrima"
      from conto_bancario k where k.id = conto_in_vigore(${n.agenziaId}, ${n.persona}, ${n.societa})`)
  ).rows[0] ?? null;
const eQuesto = (prima: { iban: string; intestatario: string }, n: Pick<Nuovo, "iban" | "intestatario">) => prima.iban === n.iban && prima.intestatario === n.intestatario;
async function aggiungi(tx: Esecutore, prima: Awaited<ReturnType<typeof inVigore>>, n: Nuovo, base: Base) {
  if (prima && eQuesto(prima, n)) return { esito: "uguale", id: prima.id } as const;
  const [con, davanti, da, verifica, scrittoDa] = "con" in base ? [base.con, base.davanti, base.da, null, null] : [null, null, null, base.verifica, base.scrittoDa];
  const { rows } = await tx.execute<{ id: string }>(sql`
    insert into conto_bancario (agenzia_id, persona_id, societa_id, numero, intestatario, iban, giorno, verificato_con, davanti_persona_id, da_lavoro_id, verifica, scritto_da)
    values (${n.agenziaId}, ${n.persona}, ${n.societa}, ${(prima?.numero ?? 0) + 1}, ${n.intestatario}, ${n.iban}, ${n.giorno}, ${con}, ${davanti}, ${da}, ${verifica}, ${scrittoDa})
    returning id`);
  return { esito: prima ? "cambiato" : "scritto", id: rows[0]?.id ?? "" } as const;
}

export async function scriviIlConto(db: Database, operatore: Operatore, di: DiChi, modulo: ModuloDelConto, oggi = oggiARoma()): Promise<EsitoDelConto> {
  const [persona, societa] = "personaId" in di ? [di.personaId, null] : [null, di.societaId];
  if (!UUID.test("personaId" in di ? di.personaId : di.societaId)) return { esito: "non-trovata" };
  const { errori, intestatario, iban } = leggiIlModulo(modulo);
  const con = CON_CHE_COSA_SI_VERIFICA.find((c) => c === modulo.verificatoCon);
  if (!con) errori.verificatoCon = "manca";
  if (!modulo.documento) errori.documento = "manca";
  return db.transaction(async (tx) => {
    // La persona o la società si blocca: due cambi insieme passano uno alla volta, e chi ne cambia il rappresentante aspetta.
    const { rows } = await tx.execute<{ agenziaId: string; riceve: boolean }>(
      persona !== null
        ? sql`select persona.agenzia_id as "agenziaId", ${riceveISoldiInSql(sql`persona.id`, sql`null::uuid`, oggi)} as riceve from persona
            where persona.id = ${persona} and ${filtroDellePersone(comeChi(operatore), VOCE)} for no key update of persona`
        : sql`select societa.agenzia_id as "agenziaId", ${riceveISoldiInSql(sql`null::uuid`, sql`societa.id`, oggi)} as riceve from societa
            where societa.id = ${societa} and ${filtroDelleSocieta(comeChi(operatore))} for no key update of societa`,
    );
    const riga = rows[0];
    if (!riga || !puoCambiareIlConto(operatore, riga.agenziaId)) return { esito: "non-trovata" } as const;
    if (!riga.riceve) return { esito: "non-indicata" } as const;
    let davanti = persona;
    if (societa !== null) {
      const [rappresenta] = (await tx.execute<{ id: string }>(sql`
        select r.persona_id as id from rappresentante r where r.societa_id = ${societa} and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)`)).rows;
      if (!rappresenta) return { esito: "senza-rappresentante" } as const;
      // Il foglio era aperto con un altro rappresentante: chi c'è davanti non è più chi può portare il conto.
      if (rappresenta.id !== modulo.davanti) return { esito: "cambiato-intanto" } as const;
      davanti = rappresenta.id;
    }
    const nuovo = { agenziaId: riga.agenziaId, persona, societa, intestatario, iban, giorno: oggi };
    const prima = await inVigore(tx, nuovo);
    const base = Object.keys(errori).length === 0 && con && davanti !== null ? { con, davanti, da: operatore.accountDiLavoroId } : null;
    // Chi scrive aveva davanti il conto di prima: se nel frattempo è cambiato, prima lo legge. Ma se è già questo, scritto subito dopo quello
    // che aveva davanti, è lo stesso invio: la risposta si era persa, o è arrivato due volte (sessione 7m).
    if ((prima?.id ?? "") !== modulo.prima) {
      const giaScritto = base !== null && prima !== null && (prima.diPrima ?? "") === modulo.prima && eQuesto(prima, nuovo);
      return { esito: giaScritto ? (modulo.prima ? "cambiato" : "scritto") : "cambiato-intanto" } as const;
    }
    if (!base) return { esito: "errori", errori } as const;
    const { esito } = await aggiungi(tx, prima, nuovo, base);
    if (esito === "uguale") return { esito } as const;
    await tx.execute(sql`
      insert into fatto (voce, tipo, fonte, da_lavoro_id, persona_id, societa_id)
      values (${persona !== null ? VOCE : VOCE_DELLA_SOCIETA}, ${esito === "scritto" ? "conto-scritto" : "conto-cambiato"}, 'banco', ${operatore.accountDiLavoroId}, ${persona}, ${societa})`);
    return { esito } as const;
  });
}

// --- Il conto di ƎE, uno per tutte le case dell'agenzia: solo dal comando (comandi/lavoro.ts), con la verifica scritta.
export type ModuloDelContoDiEE = { agenzia?: string; intestatario: string; iban: string; verifica: string; chi: string };
export type EsitoDelContoDiEE =
  | { esito: "scritto" | "cambiato" | "uguale"; id: string; agenzia: string }
  | { esito: "quale-agenzia"; nomi: string[] }
  | { esito: "errori"; errori: ErroriDelConto };

export async function scriviIlContoDiEE(db: Database, modulo: ModuloDelContoDiEE, oggi = oggiARoma()): Promise<EsitoDelContoDiEE> {
  const { errori, intestatario, iban } = leggiIlModulo({ ...modulo, verificatoCon: "", documento: true, davanti: "", prima: "" });
  const verifica = pulito(modulo.verifica);
  const chi = pulito(modulo.chi);
  if (!verifica) errori.verifica = "manca";
  if (!chi) errori.chi = "manca";
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ id: string; nome: string }>(sql`select id, nome from agenzia order by nome for no key update`);
    const sue = modulo.agenzia ? rows.filter((a) => a.nome === modulo.agenzia) : rows;
    const [agenzia] = sue;
    if (!agenzia || sue.length > 1) return { esito: "quale-agenzia", nomi: rows.map((a) => a.nome) } as const;
    if (Object.keys(errori).length > 0) return { esito: "errori", errori } as const;
    const nuovo = { agenziaId: agenzia.id, persona: null, societa: null, intestatario, iban, giorno: oggi };
    return { ...(await aggiungi(tx, await inVigore(tx, nuovo), nuovo, { verifica, scrittoDa: chi })), agenzia: agenzia.nome } as const;
  });
}

// --- A chi va ridato «Dove si paga» dopo un cambio: le case in cui si paga su quel conto, e chi ci abita e non ha ancora un foglio con
// quel conto. Si ricava ogni volta dalle consegne: resta vero nella scheda di ogni casa finché il foglio non arriva. Una società
// in affitto non ha ancora un foglio suo (pezzo 17-bis), e nella scheda non c'è: lo dice solo la conferma, così la si avvisa.
export async function chiDeveRiavereIlFoglio(db: Database | Esecutore, contoId: string, oggi = oggiARoma()): Promise<CasaDaAvvisare[]> {
  const { rows } = await db.execute<Indirizzo & { casaId: string; inquilini: string[]; societa: string[] }>(sql`
    with il as (select * from conto_bancario where id = ${contoId}),
    sue as (
      select c.id, c.via, c.civico, c.interno, c.comune from il join incarico i on i.agenzia_id = il.agenzia_id
        and (i.indicata_persona_id = il.persona_id or i.indicata_societa_id = il.societa_id or (il.persona_id is null and il.societa_id is null and i.dove_paga = 'bonifico-ee'))
        join casa c on c.id = i.casa_id
      group by c.id having conto_della_casa(c.id, ${oggi}::date) = ${contoId}::uuid and incarico_firmato_da_tutti(c.id, ${oggi}::date))
    select s.id as "casaId", s.via, s.civico, s.interno, s.comune,
      array_remove(array_agg(p.nome || ' ' || p.cognome order by p.cognome, p.nome), null) as inquilini,
      array_remove(array_agg(o.ragione_sociale order by o.ragione_sociale), null) as societa
    from sue s join locazione l on l.casa_id = s.id
      join inquilino x on x.locazione_id = l.id and (x.al is null or x.al >= ${oggi}::date)
      left join persona p on p.id = x.persona_id left join societa o on o.id = x.societa_id
    where not exists (select from dove_si_paga d where d.inquilino_id = x.id and d.conto_id = ${contoId}::uuid)
    group by s.id, s.via, s.civico, s.interno, s.comune order by s.via, s.civico, s.interno, s.id`);
  return rows.map(({ casaId, inquilini, societa, ...dove }) => ({ casaId, indirizzo: indirizzoBreve(dove), inquilini, societa }));
}

// Dopo il salvataggio la pagina lo dice con il suo indirizzo. L'elenco c'è anche se il conto era già questo.
export async function comEAndatoIlConto(db: Database, fatto: string | null, conto: ContoPerLaPagina | null | undefined, oggi = oggiARoma()): Promise<EsitoDelContoInPagina | null> {
  const quale = (["scritto", "cambiato", "uguale"] as const).find((e) => fatto === `conto-${e}`);
  return quale && conto?.adesso ? { fatto: quale, case: await chiDeveRiavereIlFoglio(db, conto.adesso.id, oggi) } : null;
}
export type CasaDaAvvisare = { casaId: string; indirizzo: string; inquilini: string[]; societa: string[] };
