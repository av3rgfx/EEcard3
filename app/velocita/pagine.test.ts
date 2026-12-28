import { createRequestHandler, type ServerBuild } from "react-router";
import { afterAll, describe, expect, test } from "vitest";
import { creaAutenticatore } from "../prova/autenticatore";
import { RICEVUTA_DI_LUCA } from "../prova/ricevute";
import { giudica, misura, TETTI } from "../prova/velocita";
import { creaAccesso } from "../src/accesso/auth.server";
import { apriInvito, creaInvito, creaPasskeyConInvito } from "../src/accesso/lavoro.server";
import { creaDatabase } from "../src/db.server";
import { preparaIFile, ricevutaDelCanone } from "../src/lavoro/ricevuta.server";
import { messaggiFinti } from "../src/messaggi.server";

// ARCHITECTURE.md, «Velocità con molti utenti»: ogni pagina principale, sui dati grandi, a ogni modifica proposta.
// La risposta del server si misura dentro il processo, senza rete: dalla richiesta all'ultima riga della pagina.
const build = (await import(new URL("../build/server/index.js", import.meta.url).href)) as ServerBuild;
const rispondi = createRequestHandler(build, "production");
const { db, pool, chiudi } = creaDatabase(process.env.DATABASE_URL);
const QUI = "http://127.0.0.1";

// Il cliente del controllo: il primo per email fra chi ha un'adesione, quindi una tessera, che dalla sessione 4b sta in
// ogni pagina dei clienti. Prima era il primo per email, che nei dati grandi non ha aderito.
const CLIENTE = `(select a.email from account a where a.tipo = 'cliente'
  and exists (select from adesione d where d.persona_id = a.persona_id) order by a.email limit 1)`;

// Per le pagine delle ricevute (sessione 5d) chi oggi ne ha di più da leggere: rappresenta una società con molte case.
const CON_PIU_RICEVUTE = `(select a.email from account a
  join (select r.persona_id, count(*) as quante from rappresentante r join proprieta x on x.societa_id = r.societa_id and x.al is null
          join locazione l on l.casa_id = x.casa_id join incasso i on i.locazione_id = l.id
        where r.al is null group by r.persona_id) t on t.persona_id = a.persona_id
  where a.tipo = 'cliente' order by t.quante desc, a.email limit 1)`;

// Per la contabile (sessione 7d) chi ha ricevuto più bonifici per case che possiede ancora: la apre solo lui.
const CON_PIU_BONIFICI = `(select a.email from account a join consegna c on c.persona_id = a.persona_id and c.mezzo = 'bonifico'
    join proprieta x on x.casa_id = c.casa_id and x.persona_id = a.persona_id and x.al is null
  where a.tipo = 'cliente' group by a.email order by count(*) desc, a.email limit 1)`;

// Per il «Ricevuto» sul conto (sessione 7e) chi possiede ancora la casa, ha avuto più soldi sul suo conto e ha dei mesi da confermare.
const CON_PIU_ARRIVI = `(select a.email from account a join arrivo x on x.persona_id = a.persona_id join locazione l on l.id = x.locazione_id
    join proprieta p on p.casa_id = l.casa_id and p.persona_id = a.persona_id and p.al is null
  where a.tipo = 'cliente' and l.al is null and exists (select from canone_del_mese k cross join lateral conto_del_mese(k.id) t where k.locazione_id = l.id and t.pagato < t.dovuto)
  group by a.email order by count(*) desc, a.email limit 1)`;

// Per la contabile di chi abita (sessione 7h) chi ne ha mandate di più per la casa dove abita ancora, con una da confermare. La riceve chi
// possiede ancora la casa: se no non ne può mandare un'altra.
const CON_PIU_CONTABILI = `(select a.email from account a join contabile_di_chi_abita b on b.persona_id = a.persona_id join locazione l on l.id = b.locazione_id
    join inquilino q on q.locazione_id = l.id and q.persona_id = a.persona_id and q.al is null
    join proprieta p on p.casa_id = l.casa_id and coalesce(p.persona_id, p.societa_id) = coalesce(b.a_persona_id, b.a_societa_id) and p.al is null
  where a.tipo = 'cliente' and l.al is null
  group by a.email having bool_or(not exists (select from risposta_alla_contabile r where r.contabile_id = b.id) and not exists (select from contabile_di_chi_abita z where z.sostituisce_id = b.id))
  order by count(*) desc, a.email limit 1)`;

// Entra come un cliente dei dati grandi, dalla pagina d'accesso e con il codice del finto servizio dei messaggi.
async function cookieDiUnCliente(cliente: string) {
  const scelto = await pool.query<{ email: string }>(`select ${cliente} as email`);
  const email = scelto.rows[0]?.email ?? "";
  // Il controllo entra a ogni giro con lo stesso cliente: i suoi limiti ripartono da capo (al massimo 3 codici ogni
  // 15 minuti), come se fosse un altro giorno.
  await pool.query("delete from limite_di_accesso where account_id = (select id from account where email = $1)", [email]);
  const invia = async (campi: Record<string, string>, cookie = "") => {
    const risposta = await rispondi(
      new Request(`${QUI}/entra?torna=%2Fcasa`, {
        method: "POST",
        headers: { origin: QUI, cookie },
        body: new URLSearchParams(campi),
      }),
    );
    expect(risposta.status).toBe(302);
    return risposta.headers.getSetCookie().map((c) => c.split(";")[0] ?? "");
  };
  const passo = await invia({ intento: "chiedi", recapito: email });
  const codice = /\b(\d{6})\b/.exec(messaggiFinti().findLast((m) => m.a === email && m.tipo === "codice")?.testo ?? "")?.[1];
  expect(codice).toBeDefined();
  const dentro = await invia({ intento: "entra", recapito: email, codice: codice ?? "" }, passo.join("; "));
  return dentro.filter((c) => !c.endsWith("=")).join("; ");
}

// Entra come un operatore inventato, aggiunto ai dati grandi se manca: un invito, la passkey dall'autenticatore finto
// (prova/autenticatore.ts), con le stesse funzioni che usa la pagina d'entrata. Ogni giro riparte da una passkey sola.
const OPERATORE = "velocita@ee-esempio.it";
async function cookieDiLavoro() {
  await pool.query(
    `with nuovo as (
       insert into account_di_lavoro (id, agenzia_id, nome, cognome)
       select '00000000-0000-4000-8000-0000000009ff', id, 'Prova', 'Velocità' from agenzia order by id limit 1
       on conflict (id) do nothing returning id)
     insert into account (tipo, account_di_lavoro_id, email, email_verificata)
     select 'lavoro', id, $1, true from nuovo on conflict do nothing`,
    [OPERATORE],
  );
  await pool.query("delete from passkey where account_id = (select id from account where email = $1)", [OPERATORE]);
  const invito = await creaInvito(db, OPERATORE);
  expect(invito.esito).toBe("creato");
  const accesso = creaAccesso(db);
  const cookie = new Map<string, string>();
  const ricevi = (intestazioni: Headers) => {
    for (const riga of intestazioni.getSetCookie()) {
      const [nome = "", ...valore] = (riga.split(";")[0] ?? "").split("=");
      cookie.set(nome, valore.join("="));
    }
  };
  const richiesta = () =>
    new Request(`${QUI}/lavoro/entra`, {
      method: "POST",
      headers: { origin: QUI, cookie: [...cookie].map(([n, v]) => `${n}=${v}`).join("; ") },
    });
  const aperto = await apriInvito(accesso, richiesta(), invito.esito === "creato" ? invito.codice : "");
  if (aperto.esito !== "valido") throw new Error(`invito: ${aperto.esito}`);
  ricevi(aperto.intestazioni);
  const indirizzo = process.env.CONNETTO_INDIRIZZO ?? "";
  const creata = await creaPasskeyConInvito(accesso, richiesta(), creaAutenticatore().crea(aperto.opzioni, indirizzo));
  if (creata.esito !== "creata") throw new Error(`passkey: ${creata.esito}`);
  ricevi(creata.intestazioni);
  return [...cookie].filter(([nome]) => nome.includes("session_token")).map(([n, v]) => `${n}=${v}`).join("; ");
}

// Il benvenuto di nuovo da vedere per il cliente del controllo.
const daVedere = () => pool.query(`update account set benvenuto_visto_il = null where email = ${CLIENTE}`);

// Lo stato del canone di questo mese di nuovo da vedere (la riga delle misure, scelta K del pezzo 4).
const statoDaVedere = () =>
  pool.query(`delete from stato_visto where mese = date_trunc('month', current_date)
    and persona_id = (select persona_id from account where email = ${CLIENTE})`);

// Una giornata piena al banco per la coda (sessione 5d): 80 incassi con la data di oggi, quanti il giorno più pieno di un mese. Dalla
// sessione 6b anche 40 consegne; quelle da fare sono già nei dati grandi. I dati grandi arrivano a oggi (sessione 7m), e tutto ciò che
// cadrebbe dopo sta su oggi: pochi a fine mese, più di mille il primo. Vanno a ieri, se no il tempo dipende dal giorno in cui si misura.
const INCASSI_DI_OGGI = 80;
const CONSEGNE_DI_OGGI = 40;
const unaGiornataPiena = () =>
  pool.query(`begin; set local session_replication_role = replica;
    create temp table di_oggi on commit drop as
      select id from incasso where agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff')
      order by id limit ${String(INCASSI_DI_OGGI)};
    update fatto set il = il - interval '1 day' where il >= (now() at time zone 'Europe/Rome')::date::timestamp at time zone 'Europe/Rome';
    update incasso set giorno = (now() at time zone 'Europe/Rome')::date, registrato_il = now() where id in (select id from di_oggi);
    update fatto set il = now() where incasso_id in (select id from di_oggi)
      or consegna_id in (select id from consegna where agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff')
        order by id limit ${String(CONSEGNE_DI_OGGI)}); commit`);

// «Oggi» mostra i bonifici degli ultimi 60 giorni senza «Ricevuto» (fine del pezzo 6): qui gli ultimi dei dati grandi arrivano fino a
// oggi, anche se i dati sono stati caricati giorni fa.
const bonificiFinoAOggi = async () => {
  const daConfermare = `agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff') and mezzo = 'bonifico'
    and not exists (select from conferma_della_consegna k where k.consegna_id = consegna.id)`;
  await pool.query(`begin; set local session_replication_role = replica;
    update consegna set giorno = giorno + ((now() at time zone 'Europe/Rome')::date - (select max(giorno) from consegna where ${daConfermare}))
      where ${daConfermare} and giorno > (select max(giorno) - 60 from consegna where ${daConfermare}); commit`);
};

// «Registra il bonifico» legge anche i bonifici per le altre case di chi abita con chi paga (sessione 7b), ma nei dati grandi nessuno ha
// due case: qui chi paga divide l'affitto con chi ne ha un'altra, quella con più bonifici.
const conChiHaUnAltraCasa = (casa: string) =>
  pool.query(
    `insert into inquilino (locazione_id, agenzia_id, dal, persona_id)
     select l.id, l.agenzia_id, l.dal, z.persona_id from locazione l cross join lateral (
       select z.persona_id from inquilino z join incasso y on y.locazione_id = z.locazione_id and y.mezzo = 'bonifico'
       where z.agenzia_id = l.agenzia_id and z.locazione_id <> l.id and z.persona_id is not null and z.al is null
       group by z.persona_id order by count(*) desc, z.persona_id limit 1) z
     where l.casa_id = $1 and l.al is null on conflict do nothing`,
    [casa],
  );

// Una ricevuta che quel cliente può leggere: del canone o, con «della=consegna» dopo «?», della consegna (sessione 6d).
const laSuaRicevuta = async (cliente: string, dellaConsegna: boolean) =>
  (
    await pool.query<{ id: string }>(`select v.id from account a join rappresentante r on r.persona_id = a.persona_id and r.al is null
      join proprieta x on x.societa_id = r.societa_id and x.al is null join casa c on c.id = x.casa_id and c.attiva_dal is not null
      join locazione l on l.casa_id = c.id join incasso i on i.locazione_id = l.id join ricevuta v on ${dellaConsegna ? "v.consegna_id = i.consegna_id" : "v.incasso_id = i.id"}
      where a.email = ${cliente} order by i.giorno, v.id limit 1`)
  ).rows[0]?.id;

// Una ricevuta dell'agenzia dell'operatore con i suoi due PDF veri (sessione 5c): nei dati grandi sono finti, e non pesano.
async function unaRicevuta(quale?: string) {
  const [foglio, pdf] = (await preparaIFile(ricevutaDelCanone(RICEVUTA_DI_LUCA), new Date())).map((f) => f.contenuto);
  const collegamento = await pool.connect();
  try {
    await collegamento.query("begin");
    await collegamento.query("set local session_replication_role = replica");
    const { rows } = await collegamento.query<{ id: string }>(
      `update file_della_ricevuta f set contenuto = case f.tipo when 'foglio' then $1::bytea else $2::bytea end
       where f.ricevuta_id = coalesce($3, (select id from ricevuta where agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff')
         and carta is null order by id limit 1)) returning f.ricevuta_id as id`,
      [foglio, pdf, quale ?? null],
    );
    await collegamento.query("commit");
    return rows[0]?.id;
  } finally {
    collegamento.release();
  }
}

// Un bonifico dell'agenzia dell'operatore, o uno che quel cliente ha avuto e può aprire ancora (sessione 6e): la sua contabile
// qui pesa 1 MB, più di quella di una banca, perché nei dati grandi è finta.
async function unBonifico(cliente?: string) {
  const { rows } = await pool.query<{ id: string; consegna: string }>(
    cliente
      ? `select v.id, c.id as consegna from account a join consegna c on c.persona_id = a.persona_id and c.mezzo = 'bonifico'
         join proprieta x on x.casa_id = c.casa_id and x.persona_id = a.persona_id and x.al is null join ricevuta v on v.consegna_id = c.id
         where a.email = ${cliente} order by c.giorno desc, v.id limit 1`
      : `select v.id, c.id as consegna from consegna c join ricevuta v on v.consegna_id = c.id where c.mezzo = 'bonifico'
         and c.agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff') order by v.id limit 1`,
  );
  const collegamento = await pool.connect();
  try {
    await collegamento.query("begin");
    await collegamento.query("set local session_replication_role = replica");
    await collegamento.query("update contabile_della_consegna set contenuto = $1 where consegna_id = $2", [Buffer.alloc(1024 * 1024, "%PDF-"), rows[0]?.consegna]);
    await collegamento.query("commit");
  } finally {
    collegamento.release();
  }
  return rows[0]?.id;
}

// Una contabile di chi abita: l'ultima di quel cliente, o una dell'agenzia dell'operatore (sessione 7h). Pesa 1 MB, come sopra.
async function unaContabile(cliente?: string) {
  const collegamento = await pool.connect();
  try {
    await collegamento.query("begin");
    await collegamento.query("set local session_replication_role = replica");
    const { rows } = await collegamento.query<{ id: string }>(
      `update contabile_di_chi_abita set contenuto = $1 where id = (select b.id from contabile_di_chi_abita b where ${
        cliente ? `b.caricata_da = (select a.persona_id from account a where a.email = ${cliente})` : "b.agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff')"
      } order by b.inviata_il desc, b.id limit 1) returning id`,
      [Buffer.alloc(1024 * 1024, "%PDF-")],
    );
    await collegamento.query("commit");
    return rows[0]?.id;
  } finally {
    collegamento.release();
  }
}

// I campi dell'anteprima della consegna (sessione 6c): quelli che la pagina scrive nel suo modulo, più la fattura.
async function campiDellaConsegna(casa: string, cookie: string) {
  const campi = new URLSearchParams({ fattura: "12/2026" });
  const pagina = await rispondi(new Request(`${QUI}/lavoro/case/${casa}/consegna?modulo=${crypto.randomUUID()}`, { headers: { cookie } }));
  for (const [campo] of (await pagina.text()).matchAll(/<input[^>]* name="(?:incassi|visto)"[^>]*>/g))
    campi.append(/ name="([^"]+)"/.exec(campo)?.[1] ?? "", / value="([^"]*)"/.exec(campo)?.[1] ?? "");
  return campi;
}
// La prima casa su cui la consegna si può registrare davvero: nei dati grandi a più di metà di quelle con un incasso da
// consegnare manca qualcosa nell'incarico, e lì il foglio non c'è. Quale venga prima cambia a ogni giro, perché gli id sono a caso.
async function unaDaConsegnare(cookie: string) {
  const { rows } = await pool.query<{ casa: string }>(
    `select l.casa_id as casa from incasso y join locazione l on l.id = y.locazione_id
     where y.consegna_id is null and y.agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff')
     group by l.casa_id order by count(*) desc, l.casa_id limit 60`,
  );
  for (const { casa } of rows) {
    const campi = await campiDellaConsegna(casa, cookie);
    const anteprima = new Request(`${QUI}/lavoro/case/${casa}/consegna/anteprima`, { method: "POST", headers: { cookie, origin: QUI }, body: campi });
    if ((await rispondi(anteprima)).status === 200) return { casa, campi };
  }
  return undefined;
}

describe("velocità delle pagine sui dati grandi", () => {
  afterAll(chiudi);

  test("i dati grandi ci sono", async () => {
    const conta = await pool.query<{ case: string }>("select count(*) as case from casa");
    expect(Number(conta.rows[0]?.case)).toBeGreaterThanOrEqual(2000);
  });

  test.each(Object.entries(TETTI))("%s resta nei suoi tetti", async (percorso, tetto) => {
    // La pagina «salute» dice sì solo con un giro della notte finito da poco (4a), e i dati grandi possono essere di giorni fa.
    if (percorso === "/salute") await pool.query("insert into giro_della_notte (giorno, finito_il) values (current_date, now())");
    let cookie = "";
    const cliente = tetto.conBonifico ? CON_PIU_BONIFICI : tetto.conArrivi ? CON_PIU_ARRIVI : tetto.conContabili ? CON_PIU_CONTABILI : percorso.startsWith("/ricevute") ? CON_PIU_RICEVUTE : CLIENTE;
    if (tetto.cliente) cookie = await cookieDiUnCliente(cliente);
    if (tetto.lavoro) cookie = await cookieDiLavoro();
    if (percorso === "/lavoro/coda") {
      await unaGiornataPiena();
      // Quanti sono davvero: se il giorno in cui si misura ne ha altri, il controllo esce rosso secondo la data (fine del pezzo 7).
      const oggi = await pool.query<{ incassi: string }>("select count(*) as incassi from fatto where incasso_id is not null and il >= (now() at time zone 'Europe/Rome')::date::timestamp at time zone 'Europe/Rome'");
      expect(Number(oggi.rows[0]?.incassi)).toBe(INCASSI_DI_OGGI);
      // Con le statistiche appena rifatte PostgreSQL sceglieva di leggere tutte le case e tutte le locazioni (fine del pezzo 6): da
      // solo le rifà quando vuole, e il controllo usciva rosso per caso.
      await pool.query("analyze");
    }
    if (percorso === "/lavoro") await bonificiFinoAOggi();
    // L'inquilino al banco (sessione 3c): il foglio «Dove si paga» e l'adesione da inquilino si misurano su un inquilino
    // di oggi dell'agenzia dell'operatore che ha già «Dove si paga», con la sua casa, non su una pagina che non si stampa.
    // «Registra l'incasso» (sessione 5b) su chi paga in agenzia e ha più mesi da pagare; «Registra il bonifico» (sessione 7b)
    // su chi paga sul conto di ƎE e ha più soldi già scritti, che la pagina mostra.
    const paga = percorso.includes("/incasso") ? "agenzia" : percorso.includes("/bonifico") ? "bonifico-ee" : null;
    const daInquilino = paga !== null || percorso.includes("dove-si-paga") || percorso.includes("ruolo=inquilino");
    const [inquilino] = daInquilino
      ? (
          await pool.query<{ persona: string; casa: string }>(
            `select x.persona_id as persona, i.casa_id as casa
             from dove_si_paga d join inquilino x on x.id = d.inquilino_id join incarico i on i.id = d.incarico_id
             where d.agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff')
               and x.persona_id is not null and x.al is null and ($1::text is null or i.dove_paga = $1)
             order by case $1 when 'bonifico-ee' then (select count(*) from incasso y where y.locazione_id = x.locazione_id) when 'agenzia' then (select count(*) from canone_del_mese k cross join lateral conto_del_mese(k.id) t
                 where k.locazione_id = x.locazione_id and t.pagato < t.dovuto) end desc, (select count(*) from fatto f where f.persona_id = x.persona_id) desc, x.persona_id limit 1`,
            [paga],
          )
        ).rows
      : [];
    if (paga === "bonifico-ee" && inquilino) await conChiHaUnAltraCasa(inquilino.casa);
    // «:persona» nel percorso: una persona cliente dei dati grandi, dell'agenzia dell'operatore, fra quelle con più
    // modifiche all'accesso.
    const persona = inquilino
      ? inquilino.persona
      : percorso.includes(":persona")
        ? (
            await pool.query<{ id: string }>(
              `select p.id from persona p join account a on a.persona_id = p.id and a.tipo = 'cliente'
               where p.agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff')
               order by (select count(*) from fatto f where f.persona_id = p.id) desc, p.id limit 1`,
            )
          ).rows[0]?.id
        : undefined;
    // Dove si paga sul conto di chi possiede (sessione 7f), quella dell'agenzia dell'operatore con più soldi arrivati e un mese da pagare.
    const [arrivo] = tetto.lavoro && tetto.conArrivi
      ? (
          await pool.query<{ casa: string; locazione: string; aChi: string }>(
            `select l.casa_id as casa, l.id as locazione, coalesce(x.persona_id, x.societa_id) as "aChi" from arrivo x join locazione l on l.id = x.locazione_id
               join proprieta p on p.casa_id = l.casa_id and coalesce(p.persona_id, p.societa_id) = coalesce(x.persona_id, x.societa_id) and p.al is null
             where x.agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff') and l.al is null
               and exists (select from canone_del_mese k cross join lateral conto_del_mese(k.id) t where k.locazione_id = l.id and t.pagato < t.dovuto)
             group by 1, 2, 3 order by count(*) desc, l.id limit 1`,
          )
        ).rows
      : [];
    const daConsegnare = tetto.delModulo ? await unaDaConsegnare(cookie) : undefined;
    // «:casa» nel percorso: una casa con cui il cliente del controllo ha oggi un rapporto (proprietà o affitto in corso).
    const casa = inquilino
      ? inquilino.casa
      : daConsegnare
      ? daConsegnare.casa
      : arrivo
      ? arrivo.casa
      : percorso.includes("/consegna")
      ? (
          // «Registra la consegna» (sessione 6b) sulla casa dell'agenzia dell'operatore con più incassi da consegnare.
          await pool.query<{ id: string }>(
            `select l.casa_id as id from incasso y join locazione l on l.id = y.locazione_id
             where y.consegna_id is null and y.agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff')
             group by l.casa_id order by count(*) desc, l.casa_id limit 1`,
          )
        ).rows[0]?.id
      : percorso.includes(":casa")
      ? (
          await pool.query<{ id: string }>(
            `select c.id from casa c join account a on a.tipo = 'cliente'
               and a.email = ${cliente}
             where exists (select 1 from proprieta r where r.casa_id = c.id and r.persona_id = a.persona_id and r.al is null)
                or exists (select 1 from inquilino r join locazione l on l.id = r.locazione_id
                           where l.casa_id = c.id and r.persona_id = a.persona_id and r.al is null)
             order by ${tetto.conContabili ? "(select count(*) from contabile_di_chi_abita b join locazione l on l.id = b.locazione_id where l.casa_id = c.id and b.persona_id = a.persona_id) desc, " : tetto.conArrivi ? "(select count(*) from arrivo x join locazione l on l.id = x.locazione_id where l.casa_id = c.id) desc, " : ""}c.id limit 1`,
          )
        ).rows[0]?.id
      : undefined;
    // «:societa» nel percorso (sessione 2-bis a): la società dell'agenzia dell'operatore con più case e più modifiche.
    const societa = percorso.includes(":societa")
      ? (
          await pool.query<{ id: string }>(
            `select s.id from societa s
             where s.agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff')
             order by (select count(*) from proprieta r where r.societa_id = s.id) + (select count(*) from fatto f where f.societa_id = s.id) desc, s.id
             limit 1`,
          )
        ).rows[0]?.id
      : undefined;
    // «:codice» nella ricerca (sessione 4b): il codice di una tessera dell'agenzia dell'operatore, senza trattini.
    const codice = percorso.includes(":codice")
      ? (
          await pool.query<{ codice: string }>(
            `select replace(t.codice, '-', '') as codice from tessera t join adesione a on a.id = t.adesione_id
             where a.agenzia_id = (select agenzia_id from account_di_lavoro where id = '00000000-0000-4000-8000-0000000009ff')
             order by t.codice limit 1`,
          )
        ).rows[0]?.codice
      : undefined;
    // L'anteprima della ricevuta (sessione 5c) con il mese più vecchio ancora da pagare di quell'inquilino, tutto intero.
    const [mese] = percorso.includes(":mese")
      ? (
          await pool.query<{ mese: string; manca: number }>(
            `select k.mese::text as mese, (t.dovuto - t.pagato)::int as manca
             from canone_del_mese k join locazione l on l.id = k.locazione_id join inquilino x on x.locazione_id = l.id cross join lateral conto_del_mese(k.id) t
             where l.casa_id = $1 and x.persona_id = $2 and t.pagato < t.dovuto order by k.mese limit 1`,
            [casa, persona],
          )
        ).rows
      : [];
    const ricevuta = tetto.conBonifico ? await unBonifico(tetto.cliente ? cliente : undefined) : percorso.includes(":ricevuta") ? await unaRicevuta(tetto.cliente ? await laSuaRicevuta(cliente, percorso.endsWith("della=consegna")) : undefined) : undefined;
    const contabile = percorso.includes(":contabile") ? await unaContabile(tetto.cliente ? cliente : undefined) : undefined;
    // Di «:file» si dice quale dopo «?»: «?file=anteprima.png».
    const file = new URLSearchParams(percorso.split("?")[1]).get("file");
    const indirizzo = percorso
      .replace(":mese", mese ? encodeURIComponent(`${mese.mese}/${String(mese.manca)}`) : ":mese")
      .replace(":manca", mese ? (mese.manca / 100).toFixed(2).replace(".", ",") : ":manca")
      .replace(":ricevuta", ricevuta ?? ":ricevuta")
      .replace(":contabile", contabile ?? ":contabile")
      .replace(":file", file ?? ":file")
      .replace(":persona", persona ?? ":persona")
      .replace(/:casa(\?$)?/, casa ?? ":casa")
      .replace(":locazione", arrivo?.locazione ?? ":locazione")
      .replace(":aChi", arrivo?.aChi ?? ":aChi")
      .replace(":societa", societa ?? ":societa")
      .replace(":codice", codice ?? ":codice")
      .replace(":modulo", crypto.randomUUID())
      .replace("*", "non-esiste");
    // Un invio va ai dati della pagina, come lo manda la pagina, con i campi nel corpo.
    const [percorsoDellInvio = "", campi = ""] = indirizzo.split("?");
    const richiesta = () =>
      tetto.invio
        ? new Request(`${QUI}${percorsoDellInvio}.data`, {
            method: "POST",
            headers: { cookie, origin: QUI, "content-type": "application/x-www-form-urlencoded" },
            body: campi,
          })
        : daConsegnare
          ? new Request(`${QUI}${indirizzo}`, { method: "POST", headers: { cookie, origin: QUI }, body: daConsegnare.campi })
          : new Request(`${QUI}${indirizzo}`, { headers: { cookie } });
    const esito = await misura(pool, async () => {
      const risposta = await rispondi(richiesta());
      expect(risposta.status).toBe(tetto.rimanda ? 302 : tetto.nonTrovata ? 404 : 200);
      const testo = await risposta.text();
      if (percorso === "/lavoro") expect(testo).toContain("Bonifici senza «Ricevuto»");
      if (tetto.conArrivi) expect(testo).toMatch(tetto.lavoro ? /Soldi arrivati a/ : percorso.includes(":casa") ? />Ricevuto<|Sono arrivati altri soldi/ : percorso.startsWith("/ricevute") ? /Soldi arrivati a te/ : /conferma/i);
      if (tetto.conContabili) expect(testo).toMatch(percorso.endsWith(".pdf") ? /^%PDF-/ : percorso.includes("/contabile") ? /Scegli il file/ : /Contabile da confermare/);
    }, 5, tetto.daVedere ? daVedere : tetto.statoDaVedere ? statoDaVedere : undefined);
    console.info(
      `${percorso}: ${String(Math.max(...esito.richiestePerGiro))} richieste, ${esito.medianaMs.toFixed(1)} ms ` +
        `(tetto ${String(tetto.richieste)} richieste, riferimento ${String(tetto.riferimentoMs)} ms)`,
    );
    expect(giudica(esito, tetto)).toEqual([]);
  });
});
