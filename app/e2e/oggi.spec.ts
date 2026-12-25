import { expect, test } from "@playwright/test";
import { database, saraEntra, senzaErroriDiAccessibilita } from "./aiuto.ts";

// «Oggi» nel pezzo 2 (ticket «Revisione dell'attivazione in ufficio», scheda 4, scelta H dell'agente): la fascia della
// seconda passkey e «Fermi da soli»; chiamate e messaggi arrivano con i pezzi che li creano. Senza niente da seguire,
// lo stato vuoto al posto della frase provvisoria. Nel browser, sull'app costruita (build-prova) e su Via dei Tigli 14.
const ANNA = "anna.galli@esempio.it";

test.use({ baseURL: "http://localhost:3100" });

// Le entrate ferme lasciate dalle altre storie si tolgono: ogni storia rimette le sue.
const senzaFermi = () => database((db) => db.query("delete from limite_di_accesso where fermo_il is not null"));
test.beforeAll(senzaFermi);
test.afterAll(senzaFermi);

test("«Oggi» senza niente da seguire: la fascia della passkey e lo stato vuoto; con un fermo da solo, solo la sua sezione", async ({
  page,
  context,
}) => {
  await saraEntra(page, context);
  await expect(page.getByText("Hai una sola passkey: se perdi questo computer non entri.")).toBeVisible();
  await expect(page.getByText("Niente da seguire", { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      "Gli incassi e le consegne da fare sono in «Coda». Qui arriveranno le chiamate avviate da Connetto, i messaggi non arrivati e le entrate ferme da sole.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Il lavoro di oggi arriverà qui presto", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Fermi da soli" })).toHaveCount(0);
  await senzaErroriDiAccessibilita(page);

  // L'entrata di Anna si ferma da sola: in «Oggi» la sua riga, e lo stato vuoto non c'è più.
  await database((db) =>
    db.query(
      `insert into limite_di_accesso (account_id, errori_di_fila, fermo_il)
       select id, 10, now() from account where email = $1
       on conflict (account_id) do update set errori_di_fila = 10, fermo_il = now()`,
      [ANNA],
    ),
  );
  await page.reload();
  const fermi = page.getByRole("region", { name: "Fermi da soli" });
  await expect(fermi.getByRole("link", { name: /^Anna Galli / })).toBeVisible();
  await expect(page.getByText("Niente da seguire", { exact: true })).toHaveCount(0);
  await senzaErroriDiAccessibilita(page);
});
