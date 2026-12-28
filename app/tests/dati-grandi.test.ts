import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { CASE_DA_ATTIVARE, caricaDatiGrandi, generaDatiGrandi, SEME } from "../prova/dati-grandi";
import { OGGI } from "../prova/via-dei-tigli";
import { applicaMigrazioni } from "../src/db.server";
import { databaseVuoto } from "./aiuto";

// ARCHITECTURE.md, «Velocità con molti utenti»: circa 2.000 case con 5 anni di storia (10 volte ƎE),
// da un programma nostro con un seme fisso che rispetta le regole dell'app. Ogni pezzo aggiunge i suoi dati.
const impronta = (valore: unknown) => createHash("sha256").update(JSON.stringify(valore)).digest("hex");
const dati = generaDatiGrandi(SEME);
const cinqueAnniFa = `${String(Number(OGGI.slice(0, 4)) - 5)}${OGGI.slice(4)}`;

describe("dati grandi inventati", () => {
  test("con lo stesso seme escono sempre gli stessi dati, con un altro seme no", () => {
    expect(impronta(generaDatiGrandi(SEME))).toBe(impronta(dati));
    expect(impronta(generaDatiGrandi(SEME + 1))).not.toBe(impronta(dati));
  });

  test("circa 2.000 case, 3.000 proprietari e 4.000 inquilini fra attuali ed ex", () => {
    // 2.000 seguite da Connetto e, dalla sessione 2c, 60 create in ufficio e non ancora attive.
    expect(dati.case.filter((c) => c.attivaDal !== null)).toHaveLength(2000);
    expect(dati.case.filter((c) => c.attivaDal === null)).toHaveLength(CASE_DA_ATTIVARE);
    const proprietari = new Set(dati.proprieta.map((r) => r.personaId));
    const inquilini = new Set(dati.inquilini.map((r) => r.personaId));
    expect(proprietari.size).toBeGreaterThan(2700);
    expect(proprietari.size).toBeLessThan(3300);
    expect(inquilini.size).toBeGreaterThan(3600);
    expect(inquilini.size).toBeLessThan(4400);
    // Dalla sessione 3c anche le persone aggiunte al banco senza account, che non sono ancora né l'uno né l'altro.
    expect(dati.persone).toHaveLength(proprietari.size + inquilini.size + dati.creazioni.length);
  });

  // Sessione 2-bis c: un rappresentante alla volta per società, i precedenti chiusi prima del nuovo.
  test("i rappresentanti delle società non si sovrappongono e nove società su dieci ne hanno uno oggi", () => {
    for (const rr of Map.groupBy(dati.rappresentanti, (r) => r.societaId).values()) {
      const ordinati = rr.toSorted((a, b) => a.dal.localeCompare(b.dal));
      ordinati.forEach((r, i) => {
        const dopo = ordinati[i + 1];
        expect(r.al === null || r.al >= r.dal).toBe(true);
        if (dopo) expect(r.al !== null && r.al < dopo.dal).toBe(true);
      });
    }
    const conUnoOggi = new Set(dati.rappresentanti.filter((r) => r.al === null && r.dal <= OGGI).map((r) => r.societaId));
    expect(conUnoOggi.size).toBe(dati.societa.length - dati.societa.length / 10);
  });

  test("ogni casa ha oggi almeno un proprietario", () => {
    const conProprietario = new Set(
      dati.proprieta.filter((r) => r.dal <= OGGI && (r.al === null || r.al >= OGGI)).map((r) => r.casaId),
    );
    expect(conProprietario.size).toBe(dati.case.length);
  });

  test("le locazioni della stessa casa non si sovrappongono e stanno nei 5 anni", () => {
    const perCasa = Map.groupBy(dati.locazioni, (l) => l.casaId);
    for (const locazioni of perCasa.values()) {
      const ordinate = locazioni.toSorted((a, b) => a.dal.localeCompare(b.dal));
      ordinate.forEach((l, i) => {
        expect(l.dal >= cinqueAnniFa).toBe(true);
        expect(l.al === null || l.al >= l.dal).toBe(true);
        const dopo = ordinate[i + 1];
        if (dopo) expect(l.al !== null && l.al < dopo.dal).toBe(true);
      });
    }
  });

  test("ogni inquilino sta dentro le date della sua locazione", () => {
    const locazioni = new Map(dati.locazioni.map((l) => [l.id, l]));
    for (const i of dati.inquilini) {
      const l = locazioni.get(i.locazioneId);
      expect(l).toBeDefined();
      if (!l) continue;
      expect(i.dal >= l.dal).toBe(true);
      expect(l.al === null ? i.al === null || i.al >= i.dal : i.al !== null && i.al <= l.al).toBe(true);
    }
  });

  // Il quaderno della casa (sessione 2c): ogni passo del banco è un fatto, una volta sola.
  test("ogni casa creata, proprietario e inquilino aggiunto e locazione salvata ha il suo fatto", () => {
    const quanti = (tipo: string) => dati.fatti.filter((f) => f.tipo === tipo).length;
    expect(quanti("casa-creata")).toBe(dati.case.length);
    // Dal pezzo 2-bis anche le società sono proprietarie e inquiline, con il loro fatto.
    expect(quanti("proprietario-aggiunto")).toBe(dati.proprieta.length + dati.proprietaDelleSocieta.length);
    expect(quanti("inquilino-aggiunto")).toBe(dati.inquilini.length + dati.inquiliniDelleSocieta.length);
    expect(quanti("societa-creata")).toBe(dati.societa.length);
    expect(quanti("locazione-salvata")).toBe(dati.locazioni.length);
  });

  // Sessione 3a (scelta P del pezzo 3): ogni casa attiva ha l'incarico firmato da tutti i proprietari del giorno
  // dell'attivazione, con il suo fatto; una casa da attivare su tre ha i dati, una su sei anche la firma.
  test("ogni casa attiva ha il suo incarico, firmato dai proprietari di quel giorno", () => {
    const incarichi = new Map(dati.incarichi.map((i) => [i.casaId, i]));
    const firmate = new Set(dati.firme.map((f) => `${f.incaricoId}/${f.perPersonaId ?? ""}`));
    for (const k of dati.case.filter((c) => c.attivaDal !== null)) {
      const i = incarichi.get(k.id);
      expect(i?.versione).toBe(1);
      const diQuelGiorno = dati.proprieta.filter((p) => p.casaId === k.id && p.dal <= (k.attivaDal ?? "") && (p.al === null || p.al >= (k.attivaDal ?? "")));
      for (const p of diQuelGiorno) expect(firmate.has(`${i?.id ?? ""}/${p.personaId ?? ""}`)).toBe(true);
    }
    // Anche le società, se quel giorno qualcuno le rappresentava; quella che riceve il canone ha sempre firmato (sessione 7a).
    const delleSocieta = new Set(dati.firme.filter((f) => f.perSocietaId).map((f) => `${f.incaricoId}/${f.perSocietaId ?? ""}`));
    expect(delleSocieta.size).toBeGreaterThan(300);
    for (const i of dati.incarichi.filter((x) => x.indicataSocietaId)) expect(delleSocieta.has(`${i.id}/${i.indicataSocietaId ?? ""}`)).toBe(true);
    const daAttivare = dati.case.filter((c) => c.attivaDal === null);
    expect(daAttivare.filter((k) => incarichi.has(k.id)).length).toBeGreaterThan(CASE_DA_ATTIVARE / 5);
    expect(dati.firme.filter((f) => daAttivare.some((k) => incarichi.get(k.id)?.id === f.incaricoId)).length).toBeGreaterThan(0);
    expect(dati.firme.some((f) => f.delegaDel)).toBe(true);
    expect(dati.fatti.filter((f) => f.tipo === "incarico-firmato")).toHaveLength(dati.firme.length);
  });

  // Sessione 3b (scelta P del pezzo 3): ogni casa attiva con l'incarico ha l'adesione di un proprietario, una per persona,
  // con l'informativa e i fatti; nessuna casa da attivare ha già tutte le firme e un'adesione (le mancherebbero solo i dati del canone).
  test("ogni casa attiva ha l'adesione di un proprietario, e nessuna casa da attivare è già pronta", () => {
    const aderenti = new Set(dati.adesioni.map((a) => a.personaId));
    expect(aderenti.size).toBe(dati.adesioni.length);
    const incarichi = new Map(dati.incarichi.map((i) => [i.casaId, i]));
    const firmatari = Map.groupBy(dati.firme, (f) => f.incaricoId);
    for (const k of dati.case) {
      const i = incarichi.get(k.id);
      if (!i) continue;
      const conAdesione = (firmatari.get(i.id) ?? []).some((f) => aderenti.has(f.perPersonaId ?? null));
      if (k.attivaDal !== null) expect(conAdesione).toBe(true);
      else expect(conAdesione).toBe(false);
    }
    expect(dati.informative).toHaveLength(dati.adesioni.length);
    expect(dati.fatti.filter((f) => f.tipo === "adesione-firmata")).toHaveLength(dati.adesioni.length);
    expect(dati.fatti.filter((f) => f.tipo === "informativa-consegnata")).toHaveLength(dati.informative.length);
  });

  // Sessione 3c (scelta P del pezzo 3, estesa all'inquilino): un inquilino di oggi di una casa attiva ha «Dove si paga»,
  // uno per inquilino e con il fatto, se l'incarico in vigore è firmato da ogni proprietario non ancora uscito quel
  // giorno (come nel database); chi non l'ha ha un proprietario che non ha firmato. Nessuno di una casa da attivare.
  test("gli inquilini di oggi delle case attive hanno «Dove si paga» se l'incarico è firmato da tutti, con il fatto", () => {
    const attive = new Map(dati.case.filter((k) => k.attivaDal !== null).map((k) => [k.id, k.attivaDal ?? ""]));
    const casaDellaLocazione = new Map(dati.locazioni.map((l) => [l.id, l.casaId]));
    const incarichi = new Map(dati.incarichi.map((i) => [i.casaId, i.id]));
    const firmate = new Set(dati.firme.map((f) => `${f.incaricoId}/${f.perPersonaId ?? f.perSocietaId ?? ""}`));
    const proprietari = [...dati.proprieta, ...dati.proprietaDelleSocieta];
    const conDoveSiPaga = new Map(dati.doveSiPaga.map((d) => [d.inquilinoId, d]));
    expect(conDoveSiPaga.size).toBe(dati.doveSiPaga.length);
    const diOggi = dati.inquilini.filter((x) => (x.al === null || x.al >= OGGI) && attive.has(casaDellaLocazione.get(x.locazioneId) ?? ""));
    for (const x of diOggi) {
      const casaId = casaDellaLocazione.get(x.locazioneId) ?? "";
      const attivaDal = attive.get(casaId) ?? "";
      const quel = x.dal > attivaDal ? x.dal : attivaDal;
      const firmatoDaTutti = proprietari
        .filter((p) => p.casaId === casaId && (p.al === null || p.al >= quel))
        .every((p) => firmate.has(`${incarichi.get(casaId) ?? ""}/${p.personaId ?? p.societaId ?? ""}`));
      expect(conDoveSiPaga.get(x.id)?.giorno ?? null).toBe(firmatoDaTutti ? quel : null);
    }
    expect(dati.doveSiPaga.length).toBeGreaterThan(diOggi.length / 3);
    expect(dati.doveSiPaga.length).toBeLessThan(diOggi.length);
    expect(dati.fatti.filter((f) => f.tipo === "dove-si-paga-consegnato")).toHaveLength(dati.doveSiPaga.length);
  });

  // Sessione 4a (scelta M del pezzo 4): ogni locazione ha canone, oneri e giorno entro cui si paga.
  test("ogni locazione ha canone, oneri e giorno entro cui si paga, con chi non ha oneri e chi paga a fine mese", () => {
    for (const l of dati.locazioni) {
      expect(l.canone).toBeGreaterThan(0);
      expect(l.oneri).toBeGreaterThanOrEqual(0);
      expect(l.giornoDiScadenza).toBeGreaterThanOrEqual(1);
      expect(l.giornoDiScadenza).toBeLessThanOrEqual(31);
    }
    expect(dati.locazioni.some((l) => l.oneri === 0)).toBe(true);
    expect(dati.locazioni.some((l) => l.giornoDiScadenza === 31)).toBe(true);
  });

  test("solo recapiti inventati", () => {
    expect(dati.account).toHaveLength(dati.persone.length - dati.creazioni.length);
    for (const a of dati.account) {
      expect(a.email).toMatch(/@esempio\.it$/);
      expect(a.cellulare).toMatch(/^\+393\d\d555\d{4}$/);
    }
    for (const k of dati.creazioni) expect(k.nuovo).toMatch(/^\+393\d\d555\d{4}$/);
  });

  // Sessione 3c: chi ha un «Crea l'account» rimasto a metà non ha l'account, e il codice è scaduto.
  test("i «Crea l'account» rimasti a metà sono di persone senza account, uno a testa, scaduti", () => {
    const conAccount = new Set(dati.account.map((a) => a.personaId));
    expect(dati.creazioni.length).toBeGreaterThanOrEqual(500);
    expect(new Set(dati.creazioni.map((k) => k.personaId)).size).toBe(dati.creazioni.length);
    for (const k of dati.creazioni) {
      expect(conAccount.has(k.personaId)).toBe(false);
      expect(k.scadeIl.getTime()).toBeLessThan(new Date(`${OGGI}T00:00:00Z`).getTime());
    }
  });
});

describe("dati grandi nel database", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  beforeAll(async () => {
    prova = await databaseVuoto();
    await applicaMigrazioni(prova.db);
  });
  afterAll(() => prova.chiudi());

  test("si caricano tutti, in pochi secondi", async () => {
    const inizio = performance.now();
    await caricaDatiGrandi(prova.db, dati);
    const secondi = (performance.now() - inizio) / 1000;
    console.info(`Dati grandi caricati in ${secondi.toFixed(1)} s`);
    const conta = await prova.pool.query<{
      case: string;
      persone: string;
      societa: string;
      inquilini: string;
      account: string;
      sessioni: string;
      passkey: string;
      incarichi: string;
      firme: string;
      adesioni: string;
      informative: string;
    }>(
      `select (select count(*) from casa) as case, (select count(*) from persona) as persone, (select count(*) from societa) as societa,
              (select count(*) from inquilino) as inquilini, (select count(*) from account) as account,
              (select count(*) from sessione) as sessioni, (select count(*) from passkey) as passkey,
              (select count(*) from incarico) as incarichi, (select count(*) from firma_dell_incarico) as firme,
              (select count(*) from adesione) as adesioni, (select count(*) from informativa) as informative`,
    );
    expect(conta.rows[0]).toEqual({
      case: String(dati.case.length),
      persone: String(dati.persone.length),
      societa: String(dati.societa.length),
      inquilini: String(dati.inquilini.length + dati.inquiliniDelleSocieta.length),
      account: String(dati.account.length),
      sessioni: String(dati.sessioni.length),
      passkey: String(dati.passkey.length),
      incarichi: String(dati.incarichi.length),
      firme: String(dati.firme.length),
      adesioni: String(dati.adesioni.length),
      informative: String(dati.informative.length),
    });
    // A nessuna casa da attivare mancano solo i dati del canone (sessione 3b): anche con una locazione completa, scritta
    // qui e poi tolta, nessuna sarebbe già pronta per il database.
    const client = await prova.pool.connect();
    try {
      await client.query("begin");
      const scritte = await client.query(
        `insert into locazione (casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza)
         select id, agenzia_id, current_date, 85000, 0, 5 from casa where attiva_dal is null`,
      );
      expect(scritte.rowCount).toBe(CASE_DA_ATTIVARE);
      const pronte = await client.query<{ n: string }>(
        `select count(*) filter (where mancano_per_il_mese_della_casa(id, current_date) <> '{}') || '/' || count(*) filter (where casa_pronta(id, current_date)) as n
         from casa where attiva_dal is null`,
      );
      expect(pronte.rows[0]?.n).toBe("0/0");
    } finally {
      await client.query("rollback");
      client.release();
    }
    // Sessione 4a: circa 60 mesi per ognuna delle 2.000 case, meno i mesi vuoti fra due affitti; tutti e soli i mesi
    // dovuti, con i numeri dei mesi fino a novembre (il 15 dicembre) e le righe di dicembre ancora da contare.
    const mesi = await prova.pool.query<{ canoni: number; dicembre: number; righe: number; oneri: number; viste: number; numeri: number; visti: number; giri: number; ultimo: string }>(
      `select (select count(*)::int from canone_del_mese) as canoni,
              (select count(*)::int from canone_del_mese where mese = '2026-12-01') as dicembre,
              (select count(*)::int from riga_del_canone where voce = 'canone') as righe,
              (select count(*)::int from riga_del_canone where voce = 'oneri') as oneri,
              (select count(*)::int from stato_visto where mese = '2026-12-01') as viste,
              (select count(*)::int from stato_visto) as visti,
              (select count(*)::int from numero_del_mese) as numeri,
              (select max(mese)::text from numero_del_mese) as ultimo,
              (select count(*)::int from giro_della_notte) as giri`,
    );
    const m = mesi.rows[0];
    expect(m?.canoni).toBeGreaterThan(105_000);
    expect(m?.canoni).toBeLessThan(120_000);
    expect(m?.dicembre).toBeGreaterThan(1_800);
    expect(m?.righe).toBe(m?.canoni);
    expect(m?.oneri).toBeLessThan(m?.righe ?? 0);
    expect(m?.viste).toBeGreaterThan(1_500);
    expect(m?.visti).toBe(m?.viste);
    expect(m?.ultimo).toBe("2026-11-01");
    expect(m?.numeri).toBeGreaterThanOrEqual(59);
    expect(m?.giri).toBeGreaterThan(1_800);
    // Sessione 5a: circa 400 canoni corretti di 2.000, uno su due anche una seconda volta, ciascuno con il suo fatto.
    const corretti = await prova.pool.query<{ versioni: number; fatti: number; mesi: number }>(
      `select (select count(*)::int from versione_del_canone) as versioni, (select count(*)::int from mese_corretto) as mesi,
              (select count(*)::int from fatto where tipo = 'canone-corretto') as fatti`,
    );
    const { versioni = 0, fatti = 0, mesi: mesiCorretti = 0 } = corretti.rows[0] ?? {};
    expect(versioni).toBeGreaterThan(500);
    expect(fatti).toBe(versioni);
    expect(mesiCorretti).toBeGreaterThan(versioni);
    // Sessione 6e: una consegna su tre è con bonifico, con la sua contabile, e quasi tutte sono confermate da chi le ha avute.
    // Scritte senza le regole del database, che qui si guardano: ogni conferma è di chi ha avuto quei soldi.
    const bonifici = await prova.pool.query<{ consegne: number; bonifici: number; contabili: number; conferme: number; rifatte: number; fatti: number; sbagliate: number }>(
      `select (select count(*)::int from consegna) as consegne, (select count(*)::int from consegna where mezzo = 'bonifico') as bonifici,
              (select count(*)::int from contabile_della_consegna b join consegna c on c.id = b.consegna_id and c.casa_id = b.casa_id and c.mezzo = 'bonifico') as contabili,
              (select count(*)::int from conferma_della_consegna) as conferme,
              (select count(*)::int from file_della_ricevuta where tipo = 'confermata') as rifatte, (select count(*)::int from fatto where tipo = 'consegna-ricevuta') as fatti,
              (select count(*)::int from conferma_della_consegna k join consegna c on c.id = k.consegna_id
               where c.persona_id is distinct from k.persona_id and k.rappresentante_id is distinct from c.rappresentante_id) as sbagliate`,
    );
    const b = bonifici.rows[0];
    expect(b?.bonifici).toBeGreaterThan((b?.consegne ?? 0) / 4);
    expect(b?.bonifici).toBeLessThan((b?.consegne ?? 0) / 2);
    expect(b?.contabili).toBe(b?.bonifici);
    expect(b?.conferme).toBeGreaterThan((b?.bonifici ?? 0) * 0.8);
    expect(b?.conferme).toBeLessThan(b?.bonifici ?? 0);
    expect([b?.rifatte, b?.fatti, b?.sbagliate]).toEqual([b?.conferme, b?.conferme, 0]);
    // Sessione 7a: i bonifici, sul conto di ƎE e su quello di chi possiede. Senza, il controllo di velocità era verde senza
    // guardarli. Scritti senza le regole del database, che qui si guardano: nessun mese pagato due volte, le parti fanno il totale,
    // e ogni arrivo è della persona indicata, che ha ancora la casa.
    const arrivi = await prova.pool.query<{ aEE: number; arrivi: number; inDue: number; aMeta: number; daSara: number; diSocieta: number; fatti: number; doppi: number; senzaTotale: number; nonSuoi: number }>(
      `with conti as (
         select k.id, t.dovuto, t.pagato, count(p.arrivo_id)::int as arrivi from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id cross join lateral conto_del_mese(k.id) t
         group by k.id, t.dovuto, t.pagato)
       select (select count(*)::int from incasso where mezzo = 'bonifico') as "aEE", (select count(*)::int from arrivo) as arrivi,
         (select count(*)::int from conti where arrivi = 2) as "inDue", (select count(*)::int from conti where arrivi = 1 and pagato < dovuto) as "aMeta",
         (select count(*)::int from arrivo where fonte <> 'piattaforma') as "daSara",
         (select count(*)::int from arrivo a join rappresentante r on r.id = a.rappresentante_id and r.societa_id = a.societa_id
           and r.dal <= (a.registrato_il at time zone 'Europe/Rome')::date and (r.al is null or r.al >= (a.registrato_il at time zone 'Europe/Rome')::date)) as "diSocieta",
         (select count(*)::int from fatto where tipo = 'arrivo-registrato') as fatti, (select count(*)::int from conti where pagato > dovuto) as doppi,
         (select count(*)::int from arrivo a where a.importo <> (select sum(p.importo) from parte_dell_incasso p where p.arrivo_id = a.id)) as "senzaTotale",
         (select count(*)::int from arrivo a join parte_dell_incasso p on p.arrivo_id = a.id join canone_del_mese k on k.id = p.canone_del_mese_id join locazione l on l.id = k.locazione_id
          where l.id <> a.locazione_id or not puo_ricevere_il_canone(l.casa_id, k.mese, a.persona_id, a.societa_id, (a.registrato_il at time zone 'Europe/Rome')::date)) as "nonSuoi"`,
    );
    const a = arrivi.rows[0];
    expect(a?.aEE).toBeGreaterThan(20_000);
    expect(a?.arrivi).toBeGreaterThan(20_000);
    expect(a?.inDue).toBeGreaterThan(1_500);
    expect(a?.aMeta).toBeGreaterThan(1_500);
    expect(a?.daSara).toBeGreaterThan(5_000);
    // Anche di società, e lo dice chi la rappresentava quel giorno.
    expect(a?.diSocieta).toBeGreaterThan(3_000);
    expect([a?.fatti, a?.doppi, a?.senzaTotale, a?.nonSuoi]).toEqual([a?.arrivi, 0, 0, 0]);
    // Le passkey facoltative dei clienti: una su tre, perché PostgreSQL legga la tabella come quando saranno tante.
    expect(dati.passkey.length).toBeGreaterThan(dati.account.length / 4);
  // Con le consegne (sessione 6b) i dati grandi si caricano in 33 secondi, e di più quando altre prove girano insieme.
  }, 120_000);
});

// Il controllo di velocità li fa arrivare a oggi (prova/ambiente.ts): fermi al giorno delle storie, a marzo le case che riceve i soldi e quelle da
// consegnare sarebbero vuote, e il controllo verde senza guardare niente (sessione 7m).
describe("i dati grandi fino a un altro giorno", () => {
  const poche = generaDatiGrandi(SEME, 150, "2027-03-09");
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  beforeAll(async () => {
    prova = await databaseVuoto();
    await applicaMigrazioni(prova.db);
  });
  afterAll(() => prova.chiudi());

  test("arrivano fino a quel mese, e niente è di dopo", async () => {
    await caricaDatiGrandi(prova.db, poche);
    const { rows } = await prova.pool.query<{ mese: string; incassi: string; arrivi: string; consegne: string; contabili: string; visti: string; daPagare: number; numeri: string; giri: string; dopo: number }>(
      `select (select max(mese)::text from canone_del_mese) as mese, (select max(giorno)::text from incasso) as incassi,
              (select max((registrato_il at time zone 'Europe/Rome')::date)::text from arrivo) as arrivi, (select max(giorno)::text from consegna) as consegne,
              (select max(mese)::text from mese_della_contabile) as contabili, (select max(giorno)::text from stato_visto) as visti,
              (select count(*)::int from canone_del_mese k cross join lateral conto_del_mese(k.id) t where k.mese = '2027-03-01' and t.pagato < t.dovuto) as "daPagare",
              (select max(mese)::text from numero_del_mese) as numeri, (select max(giorno)::text from giro_della_notte) as giri,
              (select count(*)::int from fatto where (il at time zone 'UTC')::date > '2027-03-09') as dopo`,
    );
    expect(rows[0]).toMatchObject({ mese: "2027-03-01", incassi: "2027-03-09", arrivi: "2027-03-09", contabili: "2027-03-01", visti: "2027-03-09", numeri: "2027-01-01", giri: "2027-03-09", dopo: 0 });
    // Le consegne sono di chi consegna ogni settimana: restano da fare quelle degli ultimi giorni.
    expect(rows[0]?.consegne).toBe("2027-03-02");
    expect(rows[0]?.daPagare).toBeGreaterThan(20);
  }, 60_000);

  test("anche dal 29 febbraio, che cinque anni prima non c'era", () => {
    const attivate = generaDatiGrandi(SEME, 150, "2028-02-29").case.flatMap((c) => c.attivaDal ?? []);
    expect(attivate).toHaveLength(150);
    expect(attivate.every((dal) => /^202[3-8]-/.test(dal))).toBe(true);
  });
});
