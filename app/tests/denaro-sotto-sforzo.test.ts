import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { registraLArrivo, type ChiLoDice } from "../src/lavoro/arrivo.server";
import { registraIlBonifico } from "../src/lavoro/bonifico.server";
import { registraLIncasso } from "../src/lavoro/incasso.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { arrivaIn, cambiaDovePaga, casaN, creaCasa, incassaIn, locazioneN, personaN } from "./incassi";

// Il denaro sotto sforzo (pezzo 7, sessione 7m, controlli di fine pezzo; ticket .scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md). Le
// prove di ogni strada da sola sono in arrivo, bonifico, incasso e sara-scrive-per-marta: qui le strade si mescolano, nello stesso istante e a giorni di
// distanza. Via del Pratello 1, int. 2, di Marta: Chiara Monti e Davide Russo in affitto dal 1° febbraio 2027, 1.200 € più 75 € entro il 5. A febbraio
// l'incarico cambia: per quel mese i soldi possono arrivare in contanti, sul conto di ƎE e su quello di Marta. Solo dati inventati.
const [FEBBRAIO, VENERDI, LUNEDI] = ["2027-02-01", "2027-02-05", "2027-02-08"] as const;
const [DOVUTO, META] = [127_500, 63_750];
const alle = (giorno: string, ora = "10:00") => new Date(`${giorno}T${ora}:00+01:00`);
const [ID_SARA, ID_ELENA, ID_MARTA] = ["00000000-0000-4000-8000-000000000307", "00000000-0000-4000-8000-000000000317", idDi("proprietario")];
const [CHIARA, DAVIDE] = [1, 2];

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let elena: Operatore;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const vincolo = (e: unknown) => (e as { constraint?: string }).constraint ?? (e as Error).message;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(alle(VENERDI));
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query("insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ($1, $2, 'Elena', 'Riva')", [ID_ELENA, ID_AGENZIA]);
  sara = { accountId: "", accountDiLavoroId: ID_SARA, agenziaId: ID_AGENZIA, nome: "Sara", cognome: "Bianchi" };
  elena = { ...sara, accountDiLavoroId: ID_ELENA, nome: "Elena", cognome: "Riva" };
  await creaCasa(prova.pool, 1, { canone: 120_000, oneri: 7_500, parziali: true, dovePaga: "bonifico-proprietario" });
  await prova.pool.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Davide', 'Russo')", [personaN(DAVIDE), ID_AGENZIA]);
  await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, $4)", [locazioneN(1), personaN(DAVIDE), ID_AGENZIA, FEBBRAIO]);
  await prova.db.transaction((tx) => canoniDelMese.fai(tx, FEBBRAIO));
  await cambiaDovePaga(prova.pool, 1, "agenzia", "2027-02-02");
});
beforeEach(() => prova.pool.query("truncate arrivo, incasso, serie_delle_ricevute cascade"));
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

const pagato = async () => (await righe<{ n: number }>("select t.pagato::int as n from canone_del_mese k cross join lateral conto_del_mese(k.id) t where k.locazione_id = $1 and k.mese = $2", [locazioneN(1), FEBBRAIO]))[0]?.n ?? -1;
const scritte = async () => (await righe<{ importo: number }>("select importo::int as importo from (select importo, registrato_il from arrivo union all select importo, registrato_il from incasso) s order by registrato_il, importo")).map((r) => r.importo);
const conLaVirgola = (centesimi: number) => (centesimi / 100).toFixed(2).replace(".", ",");
// Ciò che la pagina mostrava quando si è aperta: quanto mancava, l'incarico, e i soldi già scritti.
type Vista = { manca: number; versione: string; soldi: string[] };
const apre = async (): Promise<Vista> => {
  const [v] = await righe<Vista>(
    `select $1 - t.pagato::int as manca, (select max(versione)::text from incarico where casa_id = $2) as versione,
      array(select id::text from arrivo union all select id::text from incasso) as soldi
     from canone_del_mese k cross join lateral conto_del_mese(k.id) t where k.locazione_id = $3 and k.mese = $4`,
    [DOVUTO, casaN(1), locazioneN(1), FEBBRAIO],
  );
  if (!v) throw new Error("manca febbraio");
  return v;
};
// Le strade: chi scrive, dove, e in che modo. «altri»: ha risposto «Sono altri soldi» per ciò che vedeva.
type Scrittura = { vista: Vista; importo: number; modulo?: string; altri?: boolean; arrivato?: string; adesso?: Date; chi?: number };
const soldiAMarta = (da: ChiLoDice) => ({ vista, importo, modulo = randomUUID(), altri = false, adesso = alle(VENERDI) }: Scrittura) =>
  registraLArrivo(prova.db, da, { locazioneId: locazioneN(1), aChiId: ID_MARTA, modulo }, { mesi: [`${FEBBRAIO}/${String(vista.manca)}`], incarico: vista.versione, visti: altri ? vista.soldi : [], ...(importo !== vista.manca && { importo: conLaVirgola(importo) }) }, adesso);
const suEE = (chi: () => Operatore) => ({ vista, importo, modulo = randomUUID(), altri = false, adesso = alle(VENERDI), arrivato = VENERDI, chi: paga = CHIARA }: Scrittura) =>
  registraIlBonifico(prova.db, chi(), { personaId: personaN(paga), casaId: casaN(1), locazioneId: null, societaId: null, modulo }, { mesi: [`${FEBBRAIO}/${String(vista.manca)}`], importo: conLaVirgola(importo), arrivato, visti: altri ? vista.soldi : [] }, adesso);
const inContanti = ({ vista, importo, modulo = randomUUID(), adesso = alle(VENERDI), chi: paga = CHIARA }: Scrittura) =>
  registraLIncasso(prova.db, sara, { personaId: personaN(paga), casaId: casaN(1), modulo }, { mesi: [`${FEBBRAIO}/${String(vista.manca)}`], importo: conLaVirgola(importo) }, adesso);
const STRADE = {
  "«Ricevuto» di Marta": soldiAMarta({ personaId: ID_MARTA }),
  "Sara, che ha sentito Marta": (s: Scrittura) => soldiAMarta({ operatore: sara, verifica: { base: "detto", come: "telefono", accreditato: "" } })(s),
  "Elena, dall'estratto conto di Marta": (s: Scrittura) => soldiAMarta({ operatore: elena, verifica: { base: "estratto-conto", come: "", accreditato: s.arrivato ?? VENERDI } })(s),
  "Sara, sul conto di ƎE": suEE(() => sara),
  "Elena, sul conto di ƎE": suEE(() => elena),
  "in contanti al banco": inContanti,
};
type Strada = keyof typeof STRADE;
const TUTTE = Object.keys(STRADE) as Strada[];
const senzaContanti = TUTTE.filter((s) => s !== "in contanti al banco");

describe("lo stesso mese, da tutte le strade nello stesso istante", () => {
  test("il mese intero, scritto insieme da sei strade: ne resta uno, e tutte le altre lo leggono; dodici volte di fila", async () => {
    for (let giro = 0; giro < 12; giro += 1) {
      await prova.pool.query("truncate arrivo, incasso, serie_delle_ricevute cascade");
      const vista = await apre();
      // L'ordine di partenza cambia a ogni giro.
      const strade = [...TUTTE.slice(giro % TUTTE.length), ...TUTTE.slice(0, giro % TUTTE.length)];
      const esiti = await Promise.all(strade.map((s) => STRADE[s]({ vista, importo: DOVUTO })));
      expect(esiti.map((e) => e.esito).toSorted(), `giro ${String(giro)}`).toEqual([...Array<string>(5).fill("gia-pagato"), "registrato"]);
      expect([await pagato(), await scritte()]).toEqual([DOVUTO, [DOVUTO]]);
    }
  });

  test("a pezzi, con cifre diverse e pagine aperte da un po': mai più del dovuto, mai uno perso, e niente resta fermo", async () => {
    // Numeri «a caso» sempre uguali: se la prova si rompe, si rompe allo stesso modo.
    let seme = 20_261_228;
    const caso = (fino: number) => {
      seme = (seme * 1_103_515_245 + 12_345) % 2_147_483_648;
      return Math.floor((seme / 2_147_483_648) * fino);
    };
    for (let giro = 0; giro < 6; giro += 1) {
      await prova.pool.query("truncate arrivo, incasso, serie_delle_ricevute cascade");
      const registrati = new Map<string, number>();
      let vecchia = await apre();
      for (let onda = 0; onda < 5; onda += 1) {
        const adesso = await apre();
        if (adesso.manca === 0) break;
        const invii = Array.from({ length: 10 }, () => {
          const strada = TUTTE[caso(TUTTE.length)] ?? "in contanti al banco";
          // Una su quattro parte da una pagina aperta prima.
          const vista = caso(4) === 0 ? vecchia : adesso;
          // Tutto il resto solo dalla terza volta: prima il mese si chiuderebbe subito.
          const importo = [META, 40_000, 9_500, onda < 2 ? 21_300 : vista.manca][caso(4)] ?? vista.manca;
          return { strada, vista, importo: Math.min(importo, vista.manca), modulo: randomUUID(), altri: caso(5) > 0, chi: caso(2) ? CHIARA : DAVIDE };
        });
        // Due su dieci premono due volte.
        const tutti = [...invii, ...invii.slice(0, 2)];
        const esiti = await Promise.all(tutti.map(async (i) => ({ ...i, esito: (await STRADE[i.strada](i)).esito })));
        for (const e of esiti) if (e.esito === "registrato") registrati.set(e.modulo, e.importo);
        expect(await pagato()).toBeLessThanOrEqual(DOVUTO);
        vecchia = adesso;
      }
      const totale = [...registrati.values()].reduce((somma, i) => somma + i, 0);
      // Chi ha letto «registrato» c'è, una volta sola, con la sua cifra; e nient'altro.
      expect([await pagato(), (await scritte()).toSorted((a, b) => a - b)], `giro ${String(giro)}`).toEqual([totale, [...registrati.values()].toSorted((a, b) => a - b)]);
      expect(registrati.size).toBeGreaterThan(1);
    }
  });
});

describe("gli stessi soldi in due giorni diversi", () => {
  // Venerdì una strada, lunedì un'altra, con la stessa metà: il mese è ancora aperto, perciò solo la domanda può fermarli.
  test.each(senzaContanti.flatMap((prima) => senzaContanti.map((dopo) => ({ prima, dopo }))))("$prima, poi $dopo: senza «Sono altri soldi» il server si ferma; dicendolo, si scrivono", async ({ prima, dopo }) => {
    expect((await STRADE[prima]({ vista: await apre(), importo: META })).esito).toBe("registrato");
    const lunedi = { importo: META, adesso: alle(LUNEDI), arrivato: VENERDI };
    const vista = await apre();
    expect(vista.manca).toBe(META);
    expect((await STRADE[dopo]({ ...lunedi, vista })).esito).toBe("altri-soldi");
    expect([await pagato(), await scritte()]).toEqual([META, [META]]);
    expect((await STRADE[dopo]({ ...lunedi, vista, altri: true })).esito).toBe("registrato");
    expect([await pagato(), await scritte()]).toEqual([DOVUTO, [META, META]]);
    // E il mese chiuso non ne prende altri.
    expect((await STRADE[dopo]({ ...lunedi, vista, altri: true })).esito).toBe("gia-pagato");
  });

  test("la risposta «Sono altri soldi» vale solo per ciò che si leggeva: se intanto ne arrivano altri, si chiede di nuovo", async () => {
    await STRADE["«Ricevuto» di Marta"]({ vista: await apre(), importo: 40_000 });
    const vista = await apre();
    await STRADE["Sara, sul conto di ƎE"]({ vista, importo: 9_500, altri: true });
    expect((await STRADE["«Ricevuto» di Marta"]({ vista, importo: 40_000, altri: true })).esito).toBe("cambiato");
    // Riletta la cifra, ma non i soldi arrivati intanto: la risposta di prima non basta.
    const nuova = await apre();
    expect((await STRADE["«Ricevuto» di Marta"]({ vista: { ...nuova, soldi: vista.soldi }, importo: 40_000, altri: true })).esito).toBe("altri-soldi");
    expect(await scritte()).toEqual([9_500, 40_000]);
  });
});

describe("due inquilini, metà ciascuno", () => {
  test.each(["Sara, sul conto di ƎE", "«Ricevuto» di Marta", "in contanti al banco"] as const)("%s: la seconda metà, uguale alla prima, si registra; una terza no", async (strada) => {
    const [prima, seconda] = [{ importo: META, chi: CHIARA }, { importo: META, chi: DAVIDE, altri: true, adesso: alle(LUNEDI) }];
    expect((await STRADE[strada]({ ...prima, vista: await apre() })).esito).toBe("registrato");
    expect(await pagato()).toBe(META);
    const vista = await apre();
    expect((await STRADE[strada]({ ...seconda, vista })).esito).toBe("registrato");
    expect((await STRADE[strada]({ ...seconda, vista })).esito).toBe("gia-pagato");
    expect([await pagato(), await scritte()]).toEqual([DOVUTO, [META, META]]);
  });

  test("le due metà nello stesso istante, scritte da due persone: una sola, perché la seconda non ha ancora visto la prima; poi si registra anche l'altra", async () => {
    const vista = await apre();
    const esiti = await Promise.all([
      STRADE["Sara, sul conto di ƎE"]({ vista, importo: META, chi: CHIARA }),
      STRADE["Elena, sul conto di ƎE"]({ vista, importo: META, chi: DAVIDE }),
    ]);
    expect(esiti.map((e) => e.esito).toSorted()).toEqual(["cambiato", "registrato"]);
    expect((await STRADE["Elena, sul conto di ƎE"]({ vista: await apre(), importo: META, chi: DAVIDE, altri: true })).esito).toBe("registrato");
    expect(await pagato()).toBe(DOVUTO);
  });
});

describe("i rifiuti provvisori: chi paga di più, e il conto sbagliato (fino al pezzo 7-bis)", () => {
  test.each(senzaContanti)("%s: un euro di più non si scrive, e non si scrive nemmeno la parte che basterebbe", async (strada) => {
    const vista = await apre();
    expect(await STRADE[strada]({ vista, importo: DOVUTO + 100, altri: true })).toMatchObject({ esito: "impedito", impedimento: { perche: "troppo", totale: DOVUTO } });
    expect(await scritte()).toEqual([]);
  });

  test("scritti nel database senza passare dall'app: di più, su un mese già pagato, o un pezzo alla volta, sempre rifiutati", async () => {
    const nelDatabase = {
      aEE: (importo: number) => incassaIn(prova.pool, 1, { giorno: VENERDI, mezzo: "bonifico", parti: [[FEBBRAIO, importo]] }).then(() => "accettata", vincolo),
      aMarta: (importo: number) => arrivaIn(prova.pool, 1, { il: "2027-02-05T09:00:00Z", parti: [[FEBBRAIO, importo]] }).then(() => "accettata", vincolo),
    };
    for (const scrivi of Object.values(nelDatabase)) {
      await prova.pool.query("truncate arrivo, incasso, serie_delle_ricevute cascade");
      expect(await scrivi(DOVUTO + 1)).toBe("parte_dell_incasso_entro_il_dovuto");
      expect(await scrivi(META)).toBe("accettata");
      expect(await scrivi(META + 1)).toBe("parte_dell_incasso_entro_il_dovuto");
      expect(await scrivi(META)).toBe("accettata");
      for (const dopo of Object.values(nelDatabase)) expect(await dopo(1)).toBe("parte_dell_incasso_entro_il_dovuto");
      expect(await pagato()).toBe(DOVUTO);
    }
  });

  test("il conto sbagliato: dove si paga a ƎE i soldi non arrivano a Marta, dove si paga a Marta non arrivano a ƎE, dalla pagina e nel database", async () => {
    for (const [n, dove] of [[3, "bonifico-ee"], [4, "bonifico-proprietario"], [5, "agenzia"]] as const) await creaCasa(prova.pool, n, { inquilino: CHIARA, dovePaga: dove, parziali: true });
    await prova.db.transaction((tx) => canoniDelMese.fai(tx, FEBBRAIO));
    const mesi = [`${FEBBRAIO}/91000`];
    const aMarta = async (n: number) => {
      const [i] = await righe<{ v: string }>("select max(versione)::text as v from incarico where casa_id = $1", [casaN(n)]);
      return (await registraLArrivo(prova.db, { operatore: sara, verifica: { base: "estratto-conto", come: "", accreditato: VENERDI } }, { locazioneId: locazioneN(n), aChiId: ID_MARTA, modulo: randomUUID() }, { mesi, incarico: i?.v ?? "", visti: [] }, alle(VENERDI))).esito;
    };
    const suQuelloDiEE = async (n: number) => (await registraIlBonifico(prova.db, sara, { personaId: personaN(CHIARA), casaId: casaN(n), locazioneId: null, societaId: null, modulo: randomUUID() }, { mesi, importo: "910,00", arrivato: VENERDI, visti: [] }, alle(VENERDI))).esito;
    const banco = async (n: number) => (await registraLIncasso(prova.db, sara, { personaId: personaN(CHIARA), casaId: casaN(n), modulo: randomUUID() }, { mesi, importo: "910,00" }, alle(VENERDI))).esito;
    expect(await aMarta(3)).toBe("non-trovata");
    expect(await aMarta(5)).toBe("non-trovata");
    expect(await suQuelloDiEE(4)).toBe("non-si-registra");
    expect(await banco(3)).toBe("non-si-incassa");
    expect(await banco(4)).toBe("non-si-incassa");
    expect(await scritte()).toEqual([]);

    const nelDatabase = (n: number, mezzo: "contanti" | "bonifico" | "a-marta") =>
      (mezzo === "a-marta" ? arrivaIn(prova.pool, n, { il: "2027-02-05T09:00:00Z" }) : incassaIn(prova.pool, n, { giorno: VENERDI, mezzo, chi: CHIARA })).then(() => "accettata", vincolo);
    expect([await nelDatabase(3, "a-marta"), await nelDatabase(5, "a-marta"), await nelDatabase(4, "bonifico"), await nelDatabase(4, "contanti")]).toEqual(["arrivo_a_chi_riceve_il_canone", "arrivo_a_chi_riceve_il_canone", "incasso_valido", "incasso_valido"]);
    expect(await scritte()).toEqual([]);
    // Dove si paga in agenzia un bonifico a ƎE invece si registra: i soldi li ha ƎE lo stesso (sessione 7b).
    expect(await suQuelloDiEE(5)).toBe("registrato");
  });
});
