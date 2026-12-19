import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// L'indirizzo base porta all'entrata dei clienti (DESIGN.md, «Indirizzo base di Connetto», 18/12/2026): si apre in
// italiano, con il suo titolo e senza errori di accessibilità.
test("l'indirizzo base apre l'entrata in italiano, con il suo titolo e senza errori di accessibilità", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Entra in Connetto");
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(page.getByRole("heading", { level: 1, name: "La tua casa, a portata di mano" })).toBeVisible();

  const esito = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(esito.violations).toEqual([]);
});
