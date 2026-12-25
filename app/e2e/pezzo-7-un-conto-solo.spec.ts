import { expect, test } from "@playwright/test";
import { caricaViaDeiTigli } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { arrivaIn, cambiaDovePaga, casaN, creaCasa, incassaIn, personaN } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, COMPUTER, guarda, saraEntra, TELEFONO } from "./aiuto.ts";

// Un conto del mese solo (pezzo 7, sessione 7a), nelle pagine di oggi: i soldi arrivati a chi possiede contano come quelli
// arrivati a ƎE. Nessuna pagina li registra ancora: qui sono scritti nel database. Mercoledì 10 febbraio 2027, in un
// database suo. Le stesse cose senza browser sono in tests/un-conto-solo.test.ts e tests/arrivo.test.ts.
const APP = "http://localhost:3116";
const FEBBRAIO = "2027-02-01";
const CHIARA = "chiara.monti@esempio.it";
const COSTA = { canone: 120000, oneri: 7500, dovePaga: "bonifico-proprietario" } as const;

test.use({ baseURL: APP });

test.describe("Un conto del mese solo", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  const diSolito = process.env.DATABASE_URL;
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    const { pool, db } = prova;
    await applicaMigrazioni(db);
    await caricaViaDeiTigli(db);
    // Si pagava sul conto di Marta, e dal 2 febbraio in agenzia: per quel mese i soldi possono arrivare in due posti.
    for (const n of [1, 2]) await creaCasa(pool, n, COSTA);
    await db.transaction((tx) => canoniDelMese.fai(tx, "2027-02-02"));
    for (const n of [1, 2]) await cambiaDovePaga(pool, n, "agenzia", "2027-02-02");
    await pool.query("insert into account (tipo, persona_id, email, email_verificata) values ('cliente', $1, $2, true)", [personaN(1), CHIARA]);
    await pool.query("update account set benvenuto_visto_il = now()");
    await incassaIn(pool, 1, { parti: [[FEBBRAIO, 50000]], giorno: "2027-02-03" });
    await arrivaIn(pool, 1, { parti: [[FEBBRAIO, 77500]], il: "2027-02-04T09:00:00Z" });
    spegni = await accendiAllOra("2027-02-10T09:30:00+01:00", 3116);
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  test("Chiara: 500 € in agenzia e 775 € sul conto di Marta sono tutto febbraio, nella casa e nelle ricevute", async ({ page }) => {
    await page.setViewportSize(TELEFONO);
    await clienteEntra(page, CHIARA);
    await expect(page.getByRole("heading", { name: "Febbraio è pagato" })).toBeVisible();
    await expect(page.getByText("500,00 € pagati in contanti, in agenzia, mercoledì 3 febbraio.")).toBeVisible();
    await guarda(page, "p7-un-conto-solo-casa");
    await page.goto("/ricevute");
    const fatti = page.locator("dl");
    await expect(fatti).toContainText("Arrivati a ƎE500,00 €");
    await expect(fatti).toContainText("Arrivati a chi possiede775,00 €");
    await guarda(page, "p7-un-conto-solo-ricevute");
  });

  test("Sara ha il modulo aperto mentre Marta conferma: legge chi, quanto e a che ora, senza una ricevuta da aprire", async ({ page, context }) => {
    await page.setViewportSize(COMPUTER);
    await saraEntra(page, context);
    await page.goto(`/lavoro/persone/${personaN(2)}/incasso?casa=${casaN(2)}`);
    await expect(page.getByLabel("Quanto ricevi in contanti")).toHaveValue("1.275,00");
    await arrivaIn(prova.pool, 2, { parti: [[FEBBRAIO, 127500]], il: "2027-02-10T08:20:00Z" });
    await page.getByRole("button", { name: "Registra e prepara la ricevuta" }).click();
    const avviso = page.getByRole("alert").filter({ hasText: "già pagato" });
    await expect(avviso).toHaveText("Febbraio è già pagato: Marta Ferri ha confermato 1.275,00 € alle 9:20.");
    await expect(avviso.getByRole("link")).toHaveCount(0);
    await expect(avviso).toBeFocused();
    await guarda(page, "p7-un-conto-solo-gia-pagato");
    expect((await prova.pool.query("select 1 from incasso where persona_id = $1", [personaN(2)])).rowCount).toBe(0);
  });
});
