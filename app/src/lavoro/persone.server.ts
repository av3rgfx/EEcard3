import { and, eq, sql, type SQL } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import { leggiRecapito } from "../accesso/recapiti.ts";
import type { Database } from "../db.server.ts";
import { accountDiLavoro, fatto as quaderno, persona } from "../db/schema.ts";
import { filtroDellePersone, filtroDelleSocieta, oggiARoma } from "../guardiano/guardiano.server.ts";
import { chiAbita, chiEDove, indirizzoBreve, type Indirizzo, type RapportoConLaCasa, type Rappresentanza } from "./chi-e-dove.ts";
import { codiceDellaTesseraCercato } from "../clienti/tessera.ts";
import { partitaIvaCercata } from "./partita-iva.ts";
import { daCercare, FACOLTATIVE, type ApertoDiRecente, type PersonaInElenco, type Ricerca, type SocietaInElenco } from "./ricerca.ts";

export type { ApertoDiRecente, PersonaInElenco, Ricerca, SocietaInElenco };

// La ricerca dell'operatore, «Aperti di recente» e «Modifica» della persona (DESIGN.md, «Richieste del collaboratore di
// ƎE», «Ricerca dell'operatore» e «Schermate»; scelte dell'agente A, B ed E nel ticket
// .scratch/attivazione-in-ufficio/01-revisione-attivazione.md). Ogni funzione riceve l'operatore già entrato dal
// guardiano e trova persone e case solo della sua agenzia: per le persone la voce «accesso» della tabella
// (filtroDellePersone), scritta dentro la stessa richiesta che le legge; per le case l'agenzia della casa, che è la regola
// del guardiano per l'operatore («stessaAgenzia»). Una casa non ancora attiva la vede solo ƎE (§10.7): qui è sempre ƎE.

const RISULTATI = 10;
const RECENTI = 8;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const comeChi = (operatore: Operatore) => ({ tipo: "lavoro" as const, agenziaId: operatore.agenziaId });

// I rapporti di una persona con le case, come json, per la riga «chi è e dove» e per «Cosa vede»: una richiesta sola
// dentro quella che legge la persona, senza alias: il filtro del guardiano la chiama «persona». Solo le case della sua
// agenzia: dalla sessione 2b il database non lascia legare due agenzie (migrazione 0011); la condizione resta come
// seconda difesa, perché l'indirizzo di un'altra agenzia non deve arrivare a chi lavora qui.
export const rapportiInJson = sql`(
  select coalesce(json_agg(r order by r.dal), '[]') from (
    select 'proprieta' as tipo, c.id as "casaId", c.via, c.civico, c.interno, c.comune, x.dal::text as dal, x.al::text as al,
      null::uuid as "locazioneId", null::text as "locazioneAl", c.attiva_dal::text as "attivaDal"
    from proprieta x join casa c on c.id = x.casa_id where x.persona_id = persona.id and c.agenzia_id = persona.agenzia_id
    union all
    select 'inquilino', c.id, c.via, c.civico, c.interno, c.comune, x.dal::text, x.al::text, l.id, l.al::text, c.attiva_dal::text
    from inquilino x join locazione l on l.id = x.locazione_id join casa c on c.id = l.casa_id
    where x.persona_id = persona.id and c.agenzia_id = persona.agenzia_id
  ) r)`;

// Le società che la persona rappresenta o ha rappresentato, dalla più recente, per la riga «chi è e dove» (sessione
// 2-bis c). Senza alias, come rapportiInJson.
export const rappresentanzeInJson = sql`(
  select coalesce(json_agg(json_build_object('societaId', s.id, 'ragioneSociale', s.ragione_sociale, 'dal', rp.dal, 'al', rp.al)
    order by rp.dal desc, rp.id), '[]')
  from rappresentante rp join societa s on s.id = rp.societa_id
  where rp.persona_id = persona.id and rp.agenzia_id = persona.agenzia_id)`;

// Le stesse, ciascuna con i rapporti della società con le case, come rapportiInJson: per «Cosa vede … in Connetto».
export const rappresentanzeConLeCaseInJson = sql`(
  select coalesce(json_agg(json_build_object('societaId', s.id, 'ragioneSociale', s.ragione_sociale, 'dal', rp.dal, 'al', rp.al,
    'rapporti', (select coalesce(json_agg(r order by r.dal), '[]') from (
      select 'proprieta' as tipo, c.id as "casaId", c.via, c.civico, c.interno, c.comune, x.dal::text as dal, x.al::text as al,
        null::uuid as "locazioneId", null::text as "locazioneAl", c.attiva_dal::text as "attivaDal"
      from proprieta x join casa c on c.id = x.casa_id where x.societa_id = s.id and c.agenzia_id = s.agenzia_id
      union all
      select 'inquilino', c.id, c.via, c.civico, c.interno, c.comune, x.dal::text, x.al::text, l.id, l.al::text, c.attiva_dal::text
      from inquilino x join locazione l on l.id = x.locazione_id join casa c on c.id = l.casa_id
      where x.societa_id = s.id and c.agenzia_id = s.agenzia_id
    ) r)) order by rp.dal desc, rp.id), '[]')
  from rappresentante rp join societa s on s.id = rp.societa_id
  where rp.persona_id = persona.id and rp.agenzia_id = persona.agenzia_id)`;

// I rapporti di una società con le case della sua agenzia, come per la persona: per la pagina della società e per
// «Aperti di recente» (pezzo 2-bis). Senza alias: il filtro del guardiano la chiama «societa».
export const rapportiDellaSocieta = sql`(
  select coalesce(json_agg(r order by r.dal), '[]') from (
    select 'proprieta' as tipo, c.id as "casaId", c.via, c.civico, c.interno, c.comune, x.dal::text as dal, x.al::text as al
    from proprieta x join casa c on c.id = x.casa_id where x.societa_id = societa.id and c.agenzia_id = societa.agenzia_id
    union all
    select 'inquilino', c.id, c.via, c.civico, c.interno, c.comune, x.dal::text, x.al::text
    from inquilino x join locazione l on l.id = x.locazione_id join casa c on c.id = l.casa_id
    where x.societa_id = societa.id and c.agenzia_id = societa.agenzia_id
  ) r)`;

// Il rappresentante di oggi della società, per «rappresentata da …» (sessione 2-bis c). Senza alias: «societa».
export const rappresentataDa = (oggi: string) => sql`(
  select p.nome || ' ' || p.cognome from rappresentante rp join persona p on p.id = rp.persona_id
  where rp.societa_id = societa.id and rp.agenzia_id = societa.agenzia_id
    and rp.dal <= ${oggi}::date and (rp.al is null or rp.al >= ${oggi}::date)
  order by rp.dal desc limit 1)`;

type RigaDellaPersona = { id: string; nome: string; cognome: string; rapporti: RapportoConLaCasa[]; rappresentanze: Rappresentanza[] };
const inElenco = (r: RigaDellaPersona, oggi: string): PersonaInElenco => ({
  id: r.id,
  nome: r.nome,
  cognome: r.cognome,
  riga: chiEDove(r.rapporti, oggi, r.rappresentanze),
});
// Sotto la ragione sociale, nella ricerca e negli «Aperti di recente»: «P. IVA 01234565008 · possiede Via dei Glicini 8,
// Bologna · rappresentata da Andrea Conti».
type RigaDellaSocieta = { id: string; ragioneSociale: string; partitaIva: string; rapporti: RapportoConLaCasa[]; rappresentataDa: string | null };
const societaInElenco = (r: RigaDellaSocieta, oggi: string): SocietaInElenco => ({
  id: r.id,
  ragioneSociale: r.ragioneSociale,
  riga: `P. IVA ${r.partitaIva} · ${chiEDove(r.rapporti, oggi)}${r.rappresentataDa ? ` · rappresentata da ${r.rappresentataDa}` : ""}`,
});

const VUOTA: Ricerca = { persone: [], altrePersone: false, societa: [], altreSocieta: false, case: [], altreCase: false };

// Le parole da cercare, come le spezza il database, senza quelle facoltative.
const scritte = (testo: string) =>
  sql`select w from parole_di_ricerca(${testo}) w where w <> all(${`{${FACOLTATIVE.join(",")}}`}::text[])`;
// Per le società le parole senza la forma («srl», «S.r.l.»), tolta dalla stessa funzione che la toglie dalle parole
// salvate (migrazione 0014). Se scritta da sola, la forma resta una parola: «spa» è anche l'inizio di «Spazio». Le parole
// degli indirizzi («via», «corso», «largo») qui contano: sono nomi di società come gli altri.
const scritteDellaSocieta = (testo: string) => sql`
  select w from parole_di_ricerca(senza_la_forma(${testo})) w
  union
  select w from parole_di_ricerca(${testo}) w where not exists (select from parole_di_ricerca(senza_la_forma(${testo})))`;
// L'inizio di una parola salvata: un intervallo che l'indice legge senza scorrere la tabella («{» viene dopo «z» e «9»).
const comincia = sql`r.parola ~>=~ s.w and r.parola ~<~ (s.w || '{')`;

// Una richiesta sola (il tetto della pagina, prova/tetti-velocita.json): prima le case, per indirizzo, con chi le
// possiede e chi ci abita oggi; poi le persone, per nome e cognome, per email o cellulare scritti per intero, e quelle
// delle prime 10 case trovate. Prima quelle che si cercavano e quelle di oggi, in fondo quelle di prima. Un'email o un
// cellulare non cercano case. Dalla sessione 2-bis b le società allo stesso modo: per le parole della ragione sociale o
// per la partita IVA intera, e quelle delle prime 10 case trovate (come le persone: scelta dell'agente). Una partita IVA
// non cerca né case né persone per nome. Dalla sessione 4b il codice di una tessera, con o senza trattini, trova solo di
// chi è: la persona o la società.
type RigaCasa = Indirizzo & { id: string; proprietari: string[] | null; inquilini: string[] | null; dalProssimo: string | null };

// La persona o la società di un rapporto (una proprietà, un inquilino o un fatto, con le colonne persona_id e
// societa_id), solo se è dell'agenzia: una riga o nessuna (seconda difesa: il database non lega due agenzie). Va dopo
// «cross join lateral» o «left join lateral … on true». Le due letture unite vanno per chiave anche quando le società
// sono poche: con due «left join» il database leggerebbe tutta la tabella delle società (prova/velocita.ts).
export const parteDellAgenzia = (rapporto: "x" | "f", agenziaId: string) => sql`(
  select p.id as persona_id, null::uuid as societa_id, p.nome, p.cognome, null::text as ragione_sociale,
    p.nome || ' ' || p.cognome as chi
  from persona p where p.id = ${sql.raw(rapporto)}.persona_id and p.agenzia_id = ${agenziaId}
  union all
  select null, s.id, null, null, s.ragione_sociale, s.ragione_sociale
  from societa s where s.id = ${sql.raw(rapporto)}.societa_id and s.agenzia_id = ${agenziaId})`;

// Chi possiede la casa e chi ci abita oggi, per la riga sotto l'indirizzo (ricerca e «Aperti di recente»): persone e,
// dal pezzo 2-bis, società, con la ragione sociale. Un ingresso ancora «da inserire» non abita la casa.
const inOrdineDiNome = sql`coalesce(parte.cognome, parte.ragione_sociale), parte.nome`;
const proprietariDiOggi = (casaId: SQL, operatore: Operatore, oggi: string) => sql`(
  select array_agg(parte.chi order by ${inOrdineDiNome}, x.id)
  from proprieta x cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
  where x.casa_id = ${casaId} and x.dal <= ${oggi}::date and (x.al is null or x.al >= ${oggi}::date))`;
const inquiliniDiOggi = (casaId: SQL, operatore: Operatore, oggi: string) => sql`(
  select array_agg(parte.chi order by x.dal, ${inOrdineDiNome}, x.id)
  from inquilino x join locazione l on l.id = x.locazione_id cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
  where l.casa_id = ${casaId} and x.dal <= ${oggi}::date and (x.al is null or x.al >= ${oggi}::date))`;

const dalProssimoInquilino = (casaId: SQL, operatore: Operatore, oggi: string) => sql`(
  select min(x.dal)::text from inquilino x join locazione l on l.id = x.locazione_id
  where l.casa_id = ${casaId} and x.agenzia_id = ${operatore.agenziaId} and x.dal > ${oggi}::date)`;

export async function cerca(db: Database, operatore: Operatore, scritto: string, oggi = oggiARoma()): Promise<Ricerca> {
  const testo = senzaControlli(scritto).trim().replace(/\s+/g, " ").slice(0, 100);
  if (!daCercare(testo)) return VUOTA;
  const recapito = leggiRecapito(testo);
  const partitaIva = partitaIvaCercata(testo);
  const codice = codiceDellaTesseraCercato(testo);
  const perParole = recapito === null && partitaIva === null && codice === null;
  const nessuna = sql`select null::uuid as id where false`;
  const tutteLeParole = sql`count(distinct s.w) = (select count(*) from s) and (select count(*) from s) > 0`;
  // Di chi è la tessera con quel codice: una persona o una società, solo dell'agenzia di chi cerca.
  const dellaTessera = (chi: SQL) => sql`select ${chi} as id, true as oggi from tessera t join adesione a on a.id = t.adesione_id
    where t.codice = ${codice} and a.agenzia_id = ${operatore.agenziaId}`;
  const personeScritte: SQL = recapito
    ? recapito.tipo === "email"
      ? sql`select persona_id as id, true as oggi from account where tipo = 'cliente' and email = ${recapito.email}`
      : sql`select persona_id as id, true as oggi from account where tipo = 'cliente' and cellulare = ${recapito.cellulare}`
    : perParole
      ? sql`select r.persona_id as id, true as oggi from s join parola_di_ricerca r on ${comincia} and r.persona_id is not null
          group by r.persona_id having ${tutteLeParole}`
      : codice
        ? dellaTessera(sql`a.persona_id`)
        : sql`select null::uuid as id, true as oggi where false`;
  const caseScritte: SQL = perParole
    ? sql`select r.casa_id from s join parola_di_ricerca r on ${comincia} and r.casa_id is not null
        group by r.casa_id having ${tutteLeParole}`
    : nessuna;
  const tutteQuelleDellaSocieta = sql`count(distinct s.w) = (select count(*) from s_societa) and (select count(*) from s_societa) > 0`;
  const societaScritte: SQL = partitaIva
    ? sql`select id from societa where agenzia_id = ${operatore.agenziaId} and partita_iva = ${partitaIva}`
    : perParole
      ? sql`select r.societa_id as id from s_societa s join parola_di_ricerca r on ${comincia} and r.societa_id is not null
          group by r.societa_id having ${tutteQuelleDellaSocieta}`
      : codice
        ? dellaTessera(sql`a.societa_id`)
        : nessuna;

  const [trovato] = (
    await db.execute<{ case: RigaCasa[]; persone: (RigaDellaPersona & { oggi: boolean })[]; societa: RigaDellaSocieta[] }>(sql`
      with s as (${scritte(testo)}),
      s_societa as (${scritteDellaSocieta(testo)}),
      case_trovate as (
        select c.id, c.via, c.civico, c.interno, c.comune,
          row_number() over (order by c.via, c.comune, length(c.civico), c.civico, length(coalesce(c.interno, '')),
            c.interno nulls first, c.id) as n
        from casa c
        where c.id = any(array(${caseScritte})) and c.agenzia_id = ${operatore.agenziaId}
        order by n
        limit ${RISULTATI + 1}),
      prime_case as (select id from case_trovate where n <= ${RISULTATI}),
      persone_trovate as (
        select id, bool_or(oggi) as oggi from (
          ${personeScritte}
          union all
          select x.persona_id, x.al is null or x.al >= ${oggi}::date from proprieta x
          where x.casa_id = any(array(select id from prime_case))
          union all
          select x.persona_id, x.al is null or x.al >= ${oggi}::date from inquilino x
          where x.locazione_id = any(array(select l.id from locazione l where l.casa_id = any(array(select id from prime_case))))
        ) t where id is not null group by id),
      persone as (
        select persona.id, persona.nome, persona.cognome, t.oggi, ${rapportiInJson} as rapporti,
          ${rappresentanzeInJson} as rappresentanze,
          row_number() over (order by t.oggi desc, persona.cognome, persona.nome, persona.id) as n
        from persone_trovate t join persona on persona.id = t.id
        where persona.id = any(array(select id from persone_trovate)) and ${filtroDellePersone(comeChi(operatore), "accesso")}
        order by n
        limit ${RISULTATI + 1}),
      societa_trovate as (
        select id, bool_or(oggi) as oggi from (
          select id, true as oggi from (${societaScritte}) scritte
          union all
          select x.societa_id, x.al is null or x.al >= ${oggi}::date from proprieta x
          where x.casa_id = any(array(select id from prime_case))
          union all
          select x.societa_id, x.al is null or x.al >= ${oggi}::date from inquilino x
          where x.locazione_id = any(array(select l.id from locazione l where l.casa_id = any(array(select id from prime_case))))
        ) t where id is not null group by id),
      societa_in_elenco as (
        select societa.id, societa.ragione_sociale as "ragioneSociale", societa.partita_iva as "partitaIva",
          ${rapportiDellaSocieta} as rapporti, ${rappresentataDa(oggi)} as "rappresentataDa",
          row_number() over (order by t.oggi desc, societa.ragione_sociale, societa.id) as n
        from societa_trovate t join societa on societa.id = t.id
        where societa.id = any(array(select id from societa_trovate)) and ${filtroDelleSocieta(comeChi(operatore))}
        order by n
        limit ${RISULTATI + 1})
      select
        (select coalesce(json_agg(json_build_object('id', c.id, 'via', c.via, 'civico', c.civico, 'interno', c.interno,
            'comune', c.comune,
            'proprietari', ${proprietariDiOggi(sql`c.id`, operatore, oggi)},
            'inquilini', ${inquiliniDiOggi(sql`c.id`, operatore, oggi)}, 'dalProssimo', ${dalProssimoInquilino(sql`c.id`, operatore, oggi)}
          ) order by c.n), '[]') from case_trovate c) as "case",
        (select coalesce(json_agg(p order by p.n), '[]') from persone p) as "persone",
        (select coalesce(json_agg(x order by x.n), '[]') from societa_in_elenco x) as "societa"`)
  ).rows;
  const case_ = trovato?.case ?? [];
  const persone = trovato?.persone ?? [];
  const societa = trovato?.societa ?? [];
  return {
    persone: persone.slice(0, RISULTATI).map((r) => inElenco(r, oggi)),
    altrePersone: persone.length > RISULTATI,
    societa: societa.slice(0, RISULTATI).map((r) => societaInElenco(r, oggi)),
    altreSocieta: societa.length > RISULTATI,
    case: case_.slice(0, RISULTATI).map((c) => ({ id: c.id, indirizzo: indirizzoBreve(c), chi: chiAbita(c.proprietari ?? [], c.inquilini ?? [], c.dalProssimo) })),
    altreCase: case_.length > RISULTATI,
  };
}

// --- «Aperti di recente»: le persone, le società e le case aperte con il proprio account di lavoro, dalla più recente
// (la colonna aperti_di_recente dell'account di lavoro, al massimo 8; persone, società e case hanno identificativi
// diversi). Una persona, una società o una casa che il guardiano non lascia più vedere non c'è. La società si legge per
// chiave, una alla volta: con una «left join» e poche società il database leggerebbe tutta la tabella (prova/velocita.ts).
type RigaRecente = Partial<RigaDellaPersona> &
  Partial<RigaCasa> & { personaId: string | null; casaId: string | null; societa: RigaDellaSocieta | null };

export async function apertiDiRecente(db: Database, operatore: Operatore, oggi = oggiARoma()): Promise<ApertoDiRecente[]> {
  const righe = (
    await db.execute<RigaRecente>(sql`
      select persona.id as "personaId", persona.nome, persona.cognome,
        case when persona.id is not null then ${rapportiInJson} end as rapporti,
        case when persona.id is not null then ${rappresentanzeInJson} end as rappresentanze,
        (select json_build_object('id', societa.id, 'ragioneSociale', societa.ragione_sociale,
            'partitaIva', societa.partita_iva, 'rapporti', ${rapportiDellaSocieta}, 'rappresentataDa', ${rappresentataDa(oggi)})
          from societa where societa.id = a.id and ${filtroDelleSocieta(comeChi(operatore))}) as societa,
        c.id as "casaId", c.via, c.civico, c.interno, c.comune,
        case when c.id is not null then ${proprietariDiOggi(sql`c.id`, operatore, oggi)} end as proprietari,
        case when c.id is not null then ${inquiliniDiOggi(sql`c.id`, operatore, oggi)} end as inquilini,
        case when c.id is not null then ${dalProssimoInquilino(sql`c.id`, operatore, oggi)} end as "dalProssimo"
      from account_di_lavoro l
      cross join lateral unnest(l.aperti_di_recente) with ordinality as a(id, n)
      left join persona on persona.id = a.id and ${filtroDellePersone(comeChi(operatore), "accesso")}
      left join casa c on c.id = a.id and c.agenzia_id = ${operatore.agenziaId}
      where l.id = ${operatore.accountDiLavoroId}
      order by a.n`)
  ).rows;
  const aperti = righe.flatMap((r): ApertoDiRecente[] => {
    if (r.personaId) {
      const persona = { id: r.personaId, nome: r.nome ?? "", cognome: r.cognome ?? "", rapporti: r.rapporti ?? [], rappresentanze: r.rappresentanze ?? [] };
      return [{ tipo: "persona", ...inElenco(persona, oggi) }];
    }
    if (r.societa) return [{ tipo: "societa", ...societaInElenco(r.societa, oggi) }];
    if (r.casaId && r.via !== undefined && r.civico !== undefined && r.comune !== undefined) {
      const indirizzo = { via: r.via, civico: r.civico, interno: r.interno ?? null, comune: r.comune };
      return [{ tipo: "casa", id: r.casaId, indirizzo: indirizzoBreve(indirizzo), chi: chiAbita(r.proprietari ?? [], r.inquilini ?? [], r.dalProssimo) }];
    }
    return [];
  });
  return aperti.slice(0, RECENTI);
}

// Mette la persona, la società o la casa in cima agli aperti di recente di chi la apre, solo se il guardiano gliela
// lascia vedere; le più vecchie oltre le 8 escono. Una richiesta sola.
export async function segnaAperta(db: Database, operatore: Operatore, id: string, tipo: "persona" | "societa" | "casa" = "persona") {
  if (!UUID.test(id)) return;
  const aperta =
    tipo === "persona"
      ? sql`select persona.id from persona where persona.id = ${id} and ${filtroDellePersone(comeChi(operatore), "accesso")}`
      : tipo === "societa"
        ? sql`select societa.id from societa where societa.id = ${id} and ${filtroDelleSocieta(comeChi(operatore))}`
        : sql`select c.id from casa c where c.id = ${id} and c.agenzia_id = ${operatore.agenziaId}`;
  await db.execute(sql`
    update account_di_lavoro
    set aperti_di_recente = (array_prepend(t.id, array_remove(aperti_di_recente, t.id)))[1:${RECENTI}]
    from (${aperta}) t
    where account_di_lavoro.id = ${operatore.accountDiLavoroId}`);
}

export async function svuotaRecenti(db: Database, operatore: Operatore) {
  await db.update(accountDiLavoro).set({ apertiDiRecente: null }).where(eq(accountDiLavoro.id, operatore.accountDiLavoroId));
}

// --- «Modifica»: nome, cognome e forma per ruolo e saluti (DESIGN.md, «Ferma l'accesso», «Modifica»; scelta E). Email
// e cellulare no: si cambiano al banco, con il loro foglio. Ogni cambio entra nel quaderno, dal banco.
export type Forma = "femminile" | "maschile";
export type EsitoModifica =
  | { esito: "modificata" }
  | { esito: "nome-mancante" | "cognome-mancante" | "forma-non-valida" | "non-trovata" };
export const LUNGHEZZA_DEL_NOME = 60;
// I caratteri di controllo non sono mai testo scritto da una persona: il carattere nullo farebbe fallire il database, e
// l'errore porterebbe nei registri del server nomi e testo cercato (revisione di sicurezza della 2b, regola «Registri»).
export const senzaControlli = (testo: string) => testo.replace(/\p{Cc}/gu, " ");
export const nomePulito = (testo: string) => senzaControlli(testo).normalize("NFC").trim().replace(/\s+/g, " ").slice(0, LUNGHEZZA_DEL_NOME);

export async function modificaLaPersona(
  db: Database,
  operatore: Operatore,
  personaId: string,
  scritto: { nome: string; cognome: string; forma: string },
): Promise<EsitoModifica> {
  const nome = nomePulito(scritto.nome);
  const cognome = nomePulito(scritto.cognome);
  if (!nome) return { esito: "nome-mancante" };
  if (!cognome) return { esito: "cognome-mancante" };
  if (!["", "femminile", "maschile"].includes(scritto.forma)) return { esito: "forma-non-valida" };
  const forma = scritto.forma === "" ? null : (scritto.forma as Forma);
  if (!UUID.test(personaId)) return { esito: "non-trovata" };
  return db.transaction(async (tx) => {
    const [prima] = await tx
      .select({ nome: persona.nome, cognome: persona.cognome, forma: persona.forma })
      .from(persona)
      .where(and(eq(persona.id, personaId), filtroDellePersone(comeChi(operatore), "accesso")))
      .for("update");
    if (!prima) return { esito: "non-trovata" } as const;
    const fatti: (typeof quaderno.$inferInsert)[] = [];
    const dalBanco = { voce: "accesso", fonte: "banco", daLavoroId: operatore.accountDiLavoroId, personaId } as const;
    if (prima.nome !== nome || prima.cognome !== cognome) {
      fatti.push({ ...dalBanco, tipo: "nome-cambiato", prima: `${prima.nome} ${prima.cognome}`, dopo: `${nome} ${cognome}` });
    }
    if (prima.forma !== forma) fatti.push({ ...dalBanco, tipo: "forma-cambiata", prima: prima.forma, dopo: forma });
    if (fatti.length === 0) return { esito: "modificata" } as const;
    await tx.update(persona).set({ nome, cognome, forma }).where(eq(persona.id, personaId));
    await tx.insert(quaderno).values(fatti);
    return { esito: "modificata" } as const;
  });
}
