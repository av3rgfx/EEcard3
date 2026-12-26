import { randomUUID } from "node:crypto";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { caricaViaDeiTigli, idDi } from "../prova/via-dei-tigli.ts";
import type { Operatore } from "../src/accesso/banco.server.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { ilRiepilogo, type CampiDellaConsegna } from "../src/lavoro/consegna.ts";
import { paginaDellaConsegna, registraLaConsegna } from "../src/lavoro/consegna.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { casaN, creaCasa, incassaIn, personaN } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, guarda, nonEsceDiLato, schermata, TELEFONO } from "./aiuto.ts";
import { alleOre, ilMese, piuGiorni, PRIMO } from "./giorni.ts";

// «Marta lo sa» con i dati più difficili (pezzo 6, sessione 6d): nomi e indirizzi lunghissimi, sette mesi in una consegna,
// un acconto, un compenso corretto con il motivo più lungo, centinaia di ricevute, una consegna di prima che ci fosse la sua
// ricevuta, i soldi di un mese passato che aspettano ancora. Le storie sono in pezzo-6-consegna.spec.ts. In un database suo, che alla fine sparisce.
const APP = "http://localhost:3112";
const LUNGO = "Wolfeschlegelsteinhausenbergerdorff-Pappenheimerstrassenmeier";
const MOTIVO = `Accordo del ${"3 marzo con la proprietaria per i lavori del bagno, ".repeat(4)}`.slice(0, 199).trim();
const CHI_HA_LA_DELEGA = `Maria Antonietta Guglielmina Castelbarco-Visconti Simonetta Hohenzollern ${LUNGO}`.slice(0, 120).trim();
const mesiPrima = (n: number) => {
  let mese = PRIMO;
  for (let i = 0; i < n; i += 1) mese = `${piuGiorni(mese, -1).slice(0, 7)}-01`;
  return mese;
};
const delMese = (n: number) => piuGiorni(PRIMO, n - 1);
const MESE = ilMese(PRIMO).toLowerCase();
const ANNO = PRIMO.slice(0, 4);

test.use({ baseURL: APP, viewport: TELEFONO });
test.describe("Pezzo 6, «Marta lo sa» con i dati difficili", () => {
  test.describe.configure({ mode: "serial" });
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  const diSolito = process.env.DATABASE_URL;

  test.beforeAll(async () => {
    test.setTimeout(120_000);
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    const { pool, db } = prova;
    await applicaMigrazioni(db);
    await caricaViaDeiTigli(db);
    await pool.query("update account set benvenuto_visto_il = now()");
    const [sara] = (
      await pool.query<Operatore>(
        `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
        [idDi("operatore")],
      )
    ).rows;
    if (!sara) throw new Error("manca Sara");
    const consegna = async (n: number, giorno: string, altro: Partial<CampiDellaConsegna> & { corretto?: string } = {}) => {
      const casaId = casaN(n);
      const letta = await paginaDellaConsegna(db, sara, { casaId, modulo: randomUUID() }, giorno);
      if (!letta || letta.registrata) throw new Error("niente da consegnare");
      const { corretto, ...campiSuoi } = altro;
      const { daConsegnare: ora } = letta;
      const correzioni = corretto ? { [ora.mesi[0]?.id ?? ""]: { compenso: corretto, motivo: MOTIVO } } : {};
      const campi = { incassi: ora.incassi.map((i) => i.id), visto: "", fattura: "FATTPA-0000000000000000000000000000001/B", correzioni, altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo: "contanti" as const, contabile: "", conto: "", preferenza: ora.preferenza ?? "agenzia", ...campiSuoi };
      expect(await registraLaConsegna(db, sara, { casaId, modulo: randomUUID() }, { ...campi, visto: ilRiepilogo(ora, campi).visto }, new Date(alleOre(giorno, "11:20")))).toEqual({ esito: "registrato" });
    };
    // 1: sette mesi in una consegna, l'ultimo è un acconto, con la delega. 2: dieci anni di acconti, due al mese. 3: una
    // consegna senza ricevuta. 4: un acconto che va tutto al compenso. 5: il mese scorso e questo pagati, e non ritirati.
    const sette = [6, 5, 4, 3, 2, 1, 0].map(mesiPrima);
    const dieciAnni = Array.from({ length: 120 }, (_, n) => mesiPrima(119 - n));
    await creaCasa(pool, 1, { canone: 60_000, oneri: 6000, parziali: true, dal: sette[0] ?? PRIMO, attivaDal: sette[0] ?? PRIMO });
    await creaCasa(pool, 2, { parziali: true, dal: dieciAnni[0] ?? PRIMO, attivaDal: dieciAnni[0] ?? PRIMO });
    await creaCasa(pool, 3, { dal: PRIMO, attivaDal: PRIMO });
    await creaCasa(pool, 4, { parziali: true, dal: PRIMO, attivaDal: PRIMO, regola: { come: "fisso", valore: 9000, iva: "compresa" } });
    for (const mese of dieciAnni) await db.transaction((tx) => canoniDelMese.fai(tx, mese));
    await pool.query("update persona set cognome = $2 where id = $1", [idDi("proprietario"), LUNGO]);
    await pool.query("update persona set nome = 'Maria Antonietta Guglielmina', cognome = 'Castelbarco-Visconti Simonetta Hohenzollern' where id = $1", [personaN(1)]);
    await pool.query("update casa set via = 'Strada Provinciale Santa Margherita al Colle di San Luca', civico = '114/bis' where id = $1", [casaN(1)]);
    await incassaIn(pool, 1, { giorno: delMese(2), parti: sette.map((mese, n) => [mese, n === 6 ? 30_000 : 66_000]) });
    await consegna(1, delMese(3), { corretto: "10,00", altraPersona: true, nome: CHI_HA_LA_DELEGA, delegaDel: mesiPrima(1), controllata: true });
    for (const mese of dieciAnni)
      for (const [giorno, importo] of [[2, 50_000], [4, 41_000]] as const) await incassaIn(pool, 2, { giorno: piuGiorni(mese, giorno - 1), parti: [[mese, importo]] });
    // Quelli della casa 2 non li ha mai ritirati nessuno: in «Le mie case» è il numero più lungo di mesi che aspettano.
    await creaCasa(pool, 5, { dal: mesiPrima(1), attivaDal: mesiPrima(1) });
    for (const mese of [mesiPrima(1), PRIMO]) await db.transaction((tx) => canoniDelMese.fai(tx, mese));
    await incassaIn(pool, 5, { giorno: piuGiorni(PRIMO, -3), parti: [[mesiPrima(1), 91_000]] });
    await incassaIn(pool, 5, { giorno: delMese(4), parti: [[PRIMO, 91_000]] });
    await incassaIn(pool, 3, { giorno: delMese(2), parti: [[PRIMO, 91_000]] });
    await consegna(3, delMese(4));
    await pool.query(`begin; set local session_replication_role = replica;
      delete from file_della_ricevuta where ricevuta_id in (select r.id from ricevuta r join consegna u on u.id = r.consegna_id where u.casa_id = '${casaN(3)}');
      delete from ricevuta where consegna_id in (select id from consegna where casa_id = '${casaN(3)}'); commit`);
    await incassaIn(pool, 4, { giorno: delMese(2), parti: [[PRIMO, 5000]] });
    spegni = await accendiAllOra(alleOre(delMese(5), "17:20"), 3112);
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  const marta = async (browser: Browser) => {
    const pagina = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO })).newPage();
    await clienteEntra(pagina, "marta.ferri@esempio.it");
    await expect(pagina).toHaveURL(/\/casa$/);
    return pagina;
  };
  const guardaBene = async (pagina: Page, nome: string) => {
    await guarda(pagina, nome);
    for (const width of [320, 768, 1120]) {
      await pagina.setViewportSize({ width, height: 900 });
      await nonEsceDiLato(pagina);
      await schermata(pagina, `${nome}-${String(width)}`);
    }
    await pagina.setViewportSize(TELEFONO);
  };

  test("sette mesi in una consegna, un acconto, il compenso corretto e una delega dal nome lunghissimo", async ({ browser }) => {
    const pagina = await marta(browser);
    await guardaBene(pagina, "p6-difficile-le-mie-case");
    await pagina.goto(`/casa/${casaN(1)}`);
    const main = pagina.getByRole("main");
    await expect(main).toContainText(`Consegnato in agenzia il 3 ${MESE}: 285,00 €.`);
    await expect(main).toContainText(CHI_HA_LA_DELEGA);
    await guardaBene(pagina, "p6-difficile-casa");
    await pagina.getByRole("link", { name: /^Vedi la ricevuta della consegna/ }).click();
    await expect(pagina.getByRole("heading", { level: 1, name: /^Ricevuta della consegna/ })).toBeVisible();
    await expect(main.getByRole("listitem")).toHaveCount(7);
    await expect(main).toContainText(MOTIVO);
    await guardaBene(pagina, "p6-difficile-ricevuta");
    await pagina.goto(`/ricevute?casa=${casaN(1)}`);
    await expect(pagina.getByRole("heading", { level: 2, name: /^Ricevuta della consegna/ })).toBeVisible();
    await guardaBene(pagina, "p6-difficile-ricevute");
    await pagina.context().close();
  });

  test("centinaia di ricevute: si apre l'anno di oggi, e gli altri si aprono uno per volta; i mesi passati aspettano ancora", async ({ browser }) => {
    const pagina = await marta(browser);
    const main = pagina.getByRole("main");
    // Insieme sono più di 5.000 €: in contanti non si può (sessione 6e).
    await expect(main).toContainText("I soldi di 120 mesi arrivano con bonifico.");
    await pagina.goto(`/casa/${casaN(5)}`);
    await expect(main).toContainText(new RegExp(`${ilMese(mesiPrima(1))}[ \\d]*: 864,50\\s€ ti aspettano in agenzia`));
    await expect(main).toContainText(new RegExp(`${ilMese(PRIMO)}: 864,50\\s€ ti aspettano in agenzia dal 4 ${MESE}\\. Passa quando vuoi`));
    await expect(main.getByText("Passa quando vuoi")).toHaveCount(1);
    await guardaBene(pagina, "p6-difficile-mese-passato");
    await pagina.goto(`/ricevute?casa=${casaN(2)}`);
    const mesi = pagina.getByRole("navigation", { name: "Mesi con una ricevuta" }).getByRole("link");
    await expect(mesi).toHaveCount(Number(PRIMO.slice(5, 7)));
    await guardaBene(pagina, "p6-difficile-centinaia");
    await pagina.getByLabel("Anno").selectOption(String(Number(ANNO) - 3));
    await expect(mesi).toHaveCount(12);
    await expect(pagina.getByRole("region", { name: "Altre ricevute di questo mese" }).getByRole("link")).toHaveCount(1);
    await guarda(pagina, "p6-difficile-centinaia-un-altro-anno");
    await pagina.context().close();
  });

  test("una consegna di prima della ricevuta si legge, senza un file da aprire; un acconto che va tutto al compenso", async ({ browser }) => {
    const pagina = await marta(browser);
    await pagina.goto(`/casa/${casaN(3)}`);
    const main = pagina.getByRole("main");
    await expect(main).toContainText(`Consegnato in agenzia il 4 ${MESE}: 864,50 €.`);
    await expect(main).toContainText("L'hai ritirato tu.");
    await expect(pagina.getByRole("link", { name: /ricevuta della consegna/i })).toHaveCount(0);
    await guardaBene(pagina, "p6-difficile-senza-ricevuta");
    await pagina.goto(`/ricevute?casa=${casaN(3)}`);
    await expect(pagina.getByRole("heading", { level: 2, name: /^Ricevuta n\./ })).toBeVisible();
    await expect(main).toContainText(/Consegnat[oi] in agenzia/);
    await guarda(pagina, "p6-difficile-senza-ricevuta-ricevute");
    await pagina.goto(`/casa/${casaN(4)}`);
    await expect(main).toContainText("50,00 € vanno tutti al compenso di ƎE: da consegnare non resta niente.");
    await guarda(pagina, "p6-difficile-tutto-al-compenso");
    await pagina.context().close();
  });
});
