import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import { filtroDellePersone, oggiARoma } from "../guardiano/guardiano.server.ts";
import { avvisoDellAdesione, conAdesioneInSql, meseDi, type Avviso } from "../lavoro/adesione.server.ts";
import { indirizzoBreve, type Indirizzo } from "../lavoro/chi-e-dove.ts";
import { inElenco } from "../lavoro/incarico.ts";
import { invia } from "../messaggi.server.ts";
import { avvisa, emailVera, giaUsato, TENTATIVI_DELL_ACCOUNT, type Canale, type Operatore } from "./banco.server.ts";
import { prenotaUnSms, restituisciUnSms, seEraLUltimoSms } from "./limiti.server.ts";
import { creaIlCollegamento } from "./primo-accesso.server.ts";
import { eSegnaposto, leggiRecapito, mostraRecapito } from "./recapiti.ts";
import { segreto } from "./segreto.server.ts";
import { testoDelCodiceDellAccount } from "./testi.server.ts";

// «Crea l'account» al banco (pezzo 3, sessione 3c; scelta dell'agente H del ticket
// .scratch/in-agenzia-con-la-proprietaria/01-revisione-incarico-adesione.md; ARCHITECTURE.md, «Accesso», e «Esiti della
// sessione 3c»; DESIGN.md, «Al banco»): come il cambio di recapito della 1.4d, il documento d'identità controllato,
// l'email o il cellulare, e un codice al recapito nuovo che la persona legge all'operatore. L'account nasce solo con il
// codice giusto, solo per una persona dell'agenzia di chi lavora (la voce «accesso» della persona, scritta nella stessa
// richiesta che la legge) e solo con un'adesione: la sua, o quella della società che rappresenta oggi (PRODUCT.md §10.2
// e §12, 21/12/2026: senza adesione nessun account). Mai due account per la stessa persona o lo stesso recapito: lo
// garantiscono gli indici unici dell'account. Con l'account parte «Adesione attiva» per le adesioni che la persona ha
// firmato prima, senza account (scelta I): una volta sola, perché un account nasce una volta sola.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const comeChi = (operatore: Operatore) => ({ tipo: "lavoro" as const, agenziaId: operatore.agenziaId });
export const MINUTI_DEL_CODICE_DELL_ACCOUNT = 10;

type Transazione = Parameters<Parameters<Database["transaction"]>[0]>[0];

async function personaAlBanco(db: Database | Transazione, operatore: Operatore, personaId: string, oggi: string) {
  const { rows } = await db.execute<{ conAccount: boolean; conAdesione: boolean }>(sql`
    select exists (select 1 from account a where a.persona_id = persona.id) as "conAccount",
      ${conAdesioneInSql(sql`persona.id`, oggi)} as "conAdesione"
    from persona where persona.id = ${personaId} and ${filtroDellePersone(comeChi(operatore), "accesso")}`);
  return rows[0] ?? null;
}

// L'impronta lega il codice alla persona, alla strada e al recapito: con un recapito diverso non vale.
const improntaDellAccount = (personaId: string, canale: Canale, nuovo: string, codice: string) =>
  createHmac("sha256", segreto()).update(`account:${personaId}:${canale}:${nuovo}:${codice}`).digest();

export type EsitoDelCodiceDellAccount =
  | { esito: "partito"; verso: string }
  | { esito: "documento-mancante" }
  | { esito: "non-valido" }
  | { esito: "gia-usato" }
  | { esito: "con-account" }
  | { esito: "senza-adesione" }
  | { esito: "sms-finiti" }
  | { esito: "non-partito" }
  | { esito: "non-trovata" };

export async function mandaCodiceDellAccount(
  db: Database,
  operatore: Operatore,
  personaId: string,
  { scritto, documento }: { scritto: string; documento: boolean },
  oggi = oggiARoma(),
): Promise<EsitoDelCodiceDellAccount> {
  if (!UUID.test(personaId)) return { esito: "non-trovata" };
  const chi = await personaAlBanco(db, operatore, personaId, oggi);
  if (!chi) return { esito: "non-trovata" };
  if (chi.conAccount) return { esito: "con-account" };
  if (!chi.conAdesione) return { esito: "senza-adesione" };
  if (!documento) return { esito: "documento-mancante" };
  const letto = leggiRecapito(scritto);
  if (!letto || (letto.tipo === "email" && eSegnaposto(letto.email))) return { esito: "non-valido" };
  const canale: Canale = letto.tipo === "email" ? "email" : "cellulare";
  const nuovo = letto.tipo === "email" ? letto.email : letto.cellulare;
  if (await giaUsato(db, canale, nuovo)) return { esito: "gia-usato" };

  // Per SMS il codice passa dal tetto del giorno, come i codici d'accesso e del cambio.
  const numeroSms = canale === "cellulare" ? await prenotaUnSms(db) : null;
  if (canale === "cellulare" && numeroSms === null) return { esito: "sms-finiti" };

  const codice = String(randomInt(1_000_000)).padStart(6, "0");
  const impronta = improntaDellAccount(personaId, canale, nuovo, codice).toString("base64url");
  // Un codice nuovo sostituisce quello prima, anche verso un altro recapito: vale solo l'ultimo.
  await db.execute(sql`
    insert into creazione_di_account (persona_id, agenzia_id, canale, nuovo, impronta, scade_il, tentativi, da_lavoro_id)
    values (${personaId}, ${operatore.agenziaId}, ${canale}, ${nuovo}, ${impronta},
      now() + make_interval(mins => ${MINUTI_DEL_CODICE_DELL_ACCOUNT}), 0, ${operatore.accountDiLavoroId})
    on conflict (persona_id) do update set canale = excluded.canale, nuovo = excluded.nuovo, impronta = excluded.impronta,
      scade_il = excluded.scade_il, tentativi = 0, da_lavoro_id = excluded.da_lavoro_id, creato_il = now()`);

  const testo = testoDelCodiceDellAccount(codice);
  try {
    await (canale === "email"
      ? invia({ canale: "email", a: nuovo, tipo: "codice-account", oggetto: testo.oggetto, testo: testo.email })
      : invia({ canale: "sms", a: nuovo, tipo: "codice-account", testo: testo.sms }));
  } catch (errore) {
    if (numeroSms !== null) await restituisciUnSms(db);
    await db.execute(sql`delete from creazione_di_account where persona_id = ${personaId} and impronta = ${impronta}`);
    console.error(`Codice dell'account non partito: ${errore instanceof Error ? errore.name : "errore"}`);
    return { esito: "non-partito" };
  }
  await seEraLUltimoSms(numeroSms);
  return { esito: "partito", verso: mostraRecapito(letto) };
}

export type EsitoDellAccount =
  | { esito: "creato"; canale: Canale; verso: string; avviso: Exclude<Avviso, "senza-account"> | null }
  | { esito: "sbagliato"; restano: number }
  | { esito: "esaurito" }
  | { esito: "scaduto" }
  | { esito: "nessun-codice" }
  | { esito: "gia-usato" }
  | { esito: "con-account" }
  | { esito: "senza-adesione" }
  | { esito: "non-valido" }
  | { esito: "non-trovata" };

const vincoloDi = (e: unknown): string | undefined => {
  const errore = e as { constraint?: string; cause?: { constraint?: string } } | null;
  return errore?.constraint ?? errore?.cause?.constraint;
};

export async function creaLAccount(
  db: Database,
  operatore: Operatore,
  personaId: string,
  { codice }: { codice: string },
  oggi = oggiARoma(),
): Promise<EsitoDellAccount> {
  if (!UUID.test(personaId)) return { esito: "non-trovata" };
  const chi = await personaAlBanco(db, operatore, personaId, oggi);
  if (!chi) return { esito: "non-trovata" };
  if (chi.conAccount) return { esito: "con-account" };
  const cifre = codice.replace(/\s/g, "");
  if (!/^\d{6}$/.test(cifre)) return { esito: "non-valido" };

  // Un tentativo in più, contato prima del confronto, con una sola istruzione: al massimo 3 per codice.
  const { rows: tentati } = await db.execute<{ id: string; impronta: string; canale: Canale; nuovo: string; tentativi: number }>(sql`
    update creazione_di_account set tentativi = tentativi + 1
    where persona_id = ${personaId} and scade_il > now() and tentativi < ${TENTATIVI_DELL_ACCOUNT}
    returning id, impronta, canale, nuovo, tentativi`);
  const tentato = tentati[0];
  if (!tentato) {
    const { rows } = await db.execute<{ scaduto: boolean; tentativi: number }>(sql`
      select scade_il <= now() as scaduto, tentativi from creazione_di_account where persona_id = ${personaId}`);
    const perche = rows[0];
    if (!perche) return { esito: "nessun-codice" };
    return perche.tentativi >= TENTATIVI_DELL_ACCOUNT ? { esito: "esaurito" } : { esito: "scaduto" };
  }
  const atteso = Buffer.from(tentato.impronta, "base64url");
  const scritta = improntaDellAccount(personaId, tentato.canale, tentato.nuovo, cifre);
  if (atteso.length !== scritta.length || !timingSafeEqual(atteso, scritta)) {
    const restano = TENTATIVI_DELL_ACCOUNT - tentato.tentativi;
    return restano > 0 ? { esito: "sbagliato", restano } : { esito: "esaurito" };
  }

  let creato: "creato" | "nessun-codice" | "senza-adesione";
  try {
    creato = await db.transaction(async (tx) => {
      // Il codice si prende una volta sola: con due conferme insieme, la seconda non lo trova più.
      const { rows: presi } = await tx.execute(sql`
        delete from creazione_di_account where id = ${tentato.id} and impronta = ${tentato.impronta} returning id`);
      if (presi.length === 0) return "nessun-codice";
      // L'adesione si rilegge qui: la rappresentanza della società può essere finita nel frattempo.
      const ora = await personaAlBanco(tx, operatore, personaId, oggi);
      if (!ora?.conAdesione) return "senza-adesione";
      // Chi ha solo il cellulare ha l'email segnaposto in «.invalid», che non riceve mai niente: la libreria la vuole.
      const email = tentato.canale === "email" ? tentato.nuovo : `${personaId}@connetto.invalid`;
      await tx.execute(sql`
        insert into account (tipo, persona_id, email, email_verificata, cellulare, cellulare_verificato)
        values ('cliente', ${personaId}, ${email}, ${tentato.canale === "email"},
          ${tentato.canale === "cellulare" ? tentato.nuovo : null}, ${tentato.canale === "cellulare"})`);
      await tx.execute(sql`
        insert into fatto (voce, tipo, fonte, da_lavoro_id, persona_id, canale, dopo)
        values ('accesso', 'account-creato', 'banco', ${operatore.accountDiLavoroId}, ${personaId}, ${tentato.canale}, ${tentato.nuovo})`);
      return "creato";
    });
  } catch (errore) {
    // Un account per persona e un recapito per account: lo dice il database, anche con due conferme nello stesso istante.
    const vincolo = vincoloDi(errore);
    if (vincolo === "account_persona_id_unico") return { esito: "con-account" };
    if (vincolo === "account_email_unica" || vincolo === "account_cellulare_unico") return { esito: "gia-usato" };
    throw errore;
  }
  if (creato !== "creato") return { esito: creato };
  const verso = mostraRecapito(tentato.canale === "email" ? { tipo: "email", email: tentato.nuovo } : { tipo: "cellulare", cellulare: tentato.nuovo });
  const recapito = tentato.canale === "email" ? { email: emailVera(tentato.nuovo), cellulare: null } : { email: null, cellulare: tentato.nuovo };
  return { esito: "creato", canale: tentato.canale, verso, avviso: await adesioneAttivaConLAccount(db, personaId, recapito, oggi) };
}

// «Adesione attiva» per ogni adesione che la persona ha firmato prima di avere l'account e che vale per lei oggi: la sua, o
// quella di una società che rappresenta oggi (una società che non rappresenta più non le dice niente, PRODUCT.md §7;
// revisione di sicurezza della 3c). Con le case di oggi in quel ruolo e il mese della firma; il testo è quello della 3b.
// Un'adesione che oggi non copre più nessuna casa (l'affitto è finito) non manda niente. Dice com'è partito; null se
// non ce n'erano.
async function adesioneAttivaConLAccount(
  db: Database,
  personaId: string,
  recapito: { email: string | null; cellulare: string | null },
  oggi: string,
): Promise<Exclude<Avviso, "senza-account"> | null> {
  const { rows: adesioni } = await db.execute<{ giorno: string; agenzia: string; ragioneSociale: string | null; case: Indirizzo[] }>(sql`
    select ad.giorno::text as giorno, ag.nome as agenzia, s.ragione_sociale as "ragioneSociale",
      case when ad.ruolo = 'proprietario' then (
        select coalesce(json_agg(json_build_object('via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune)
          order by c.creata_il, c.id), '[]')
        from proprieta x join casa c on c.id = x.casa_id
        where (x.persona_id = ad.persona_id or x.societa_id = ad.societa_id) and (x.al is null or x.al >= ${oggi}::date))
      else (
        select coalesce(json_agg(json_build_object('via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune)
          order by c.creata_il, c.id), '[]')
        from inquilino x join locazione l on l.id = x.locazione_id join casa c on c.id = l.casa_id
        where (x.persona_id = ad.persona_id or x.societa_id = ad.societa_id) and (x.al is null or x.al >= ${oggi}::date))
      end as case
    from adesione ad join agenzia ag on ag.id = ad.agenzia_id left join societa s on s.id = ad.societa_id
    where ad.firmata_da_persona_id = ${personaId}
      and (ad.persona_id = ${personaId} or exists (
        select 1 from rappresentante rp
        where rp.societa_id = ad.societa_id and rp.persona_id = ${personaId}
          and rp.dal <= ${oggi}::date and (rp.al is null or rp.al >= ${oggi}::date)))
    order by ad.creata_il, ad.id`);
  const conCase = adesioni.filter((a) => a.case.length > 0);
  if (conCase.length === 0) return null;
  // Un collegamento «manca un passo» solo, uguale in tutti i messaggi (sessione 4b).
  const passo = await creaIlCollegamento(db, personaId);
  let partiti = true;
  for (const a of conCase) {
    const adesione = { casa: inElenco(a.case.map(indirizzoBreve)), agenzia: a.agenzia, mese: meseDi(a.giorno), ragioneSociale: a.ragioneSociale };
    const testo = avvisoDellAdesione(adesione, passo);
    partiti = (await avvisa(db, recapito, "adesione-attiva", testo)) && partiti;
  }
  if (!partiti) return "non-partito";
  return recapito.email ? "email" : "sms";
}
