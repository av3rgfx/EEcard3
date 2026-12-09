import { expect, test } from "@playwright/test";

// DESIGN.md, «Componenti e token»: i token scritti una volta nel tema, in chiaro e in scuro, con Manrope dal nostro sito.
const stile = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const corpo = getComputedStyle(document.body);
    const radice = getComputedStyle(document.documentElement);
    return {
      fondo: corpo.backgroundColor,
      testo: corpo.color,
      carattere: corpo.fontFamily,
      principale: radice.getPropertyValue("--color-principale").trim(),
      angolo: radice.getPropertyValue("--radius-carta").trim(),
      spazio: radice.getPropertyValue("--spacing").trim(),
    };
  });

test("in chiaro la pagina usa i colori del tema e Manrope", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const valori = await stile(page);
  expect(valori.fondo).toBe("rgb(239, 237, 234)");
  expect(valori.testo).toBe("rgb(27, 23, 20)");
  expect(valori.carattere).toMatch(/^Manrope/);
  expect(valori.principale).toBe("#c4460f");
  expect(valori.angolo).toBe("20px");
  expect(valori.spazio).toBe("4px");
  expect(await page.evaluate(async () => (await document.fonts.load("16px Manrope")).length)).toBeGreaterThan(0);
});

test("in scuro la pagina usa i colori scuri del tema", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const valori = await stile(page);
  expect(valori.fondo).toBe("rgb(10, 10, 10)");
  expect(valori.testo).toBe("rgb(244, 244, 244)");
  expect(valori.principale).toBe("#ff7a45");
});

test("il carattere arriva dal nostro sito, non da un servizio esterno", async ({ page }) => {
  const esterne: string[] = [];
  page.on("request", (richiesta) => {
    if (!richiesta.url().startsWith("http://127.0.0.1")) esterne.push(richiesta.url());
  });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  expect(esterne).toEqual([]);
});
