import { readFileSync, statSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { senzaErroriDiAccessibilita } from "./aiuto.ts";

// La pagina fissa «Connetto non risponde» (pagine-fisse/), che il sito di ƎE ospita e Scalingo mostra quando Connetto
// è ferma: un file solo sotto i 10 MB, senza niente da fuori, leggibile in chiaro e in scuro.
const FILE = new URL("../pagine-fisse/connetto-non-risponde.html", import.meta.url);

test("un file solo, sotto i 10 MB, senza script né indirizzi esterni", () => {
  expect(statSync(FILE).size).toBeLessThan(10 * 1024 * 1024);
  const testo = readFileSync(FILE, "utf8");
  expect(testo).not.toMatch(/<script|<link|<img|@import|url\(|https?:\/\//i);
});

for (const tema of ["light", "dark"] as const) {
  test(`si legge in ${tema === "light" ? "chiaro" : "scuro"}, senza errori di accessibilità`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.setContent(readFileSync(FILE, "utf8"));
    await expect(page.getByRole("heading", { level: 1, name: "Connetto non risponde" })).toBeVisible();
    await expect(page.getByText("Non dipende da te, e i tuoi dati sono al sicuro.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Riprova" })).toBeVisible();
    await senzaErroriDiAccessibilita(page);
  });
}
