import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("la pagina iniziale si apre in italiano, con il suo titolo e senza errori di accessibilità", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Connetto");
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(page.getByRole("heading", { level: 1, name: "Connetto" })).toBeVisible();

  const esito = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(esito.violations).toEqual([]);
});
