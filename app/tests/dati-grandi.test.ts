import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { caricaDatiGrandi, generaDatiGrandi, SEME } from "../prova/dati-grandi";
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
    expect(dati.case).toHaveLength(2000);
    const proprietari = new Set(dati.proprieta.map((r) => r.personaId));
    const inquilini = new Set(dati.inquilini.map((r) => r.personaId));
    expect(proprietari.size).toBeGreaterThan(2700);
    expect(proprietari.size).toBeLessThan(3300);
    expect(inquilini.size).toBeGreaterThan(3600);
    expect(inquilini.size).toBeLessThan(4400);
    expect(dati.persone).toHaveLength(proprietari.size + inquilini.size);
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

  test("solo recapiti inventati", () => {
    expect(dati.account).toHaveLength(dati.persone.length);
    for (const a of dati.account) {
      expect(a.email).toMatch(/@esempio\.it$/);
      expect(a.cellulare).toMatch(/^\+393\d\d555\d{4}$/);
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
    const conta = await prova.pool.query<{ case: string; persone: string; inquilini: string; account: string; sessioni: string; passkey: string }>(
      `select (select count(*) from casa) as case, (select count(*) from persona) as persone,
              (select count(*) from inquilino) as inquilini, (select count(*) from account) as account,
              (select count(*) from sessione) as sessioni, (select count(*) from passkey) as passkey`,
    );
    expect(conta.rows[0]).toEqual({
      case: String(dati.case.length),
      persone: String(dati.persone.length),
      inquilini: String(dati.inquilini.length),
      account: String(dati.account.length),
      sessioni: String(dati.sessioni.length),
      passkey: String(dati.passkey.length),
    });
    // Le passkey facoltative dei clienti: una su tre, perché PostgreSQL legga la tabella come quando saranno tante.
    expect(dati.passkey.length).toBeGreaterThan(dati.account.length / 4);
  }, 60_000);
});
