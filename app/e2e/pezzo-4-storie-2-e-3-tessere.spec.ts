import { expect, test } from "@playwright/test";
import {
  benvenutoVisto,
  clienteEntra,
  database,
  passaIlBenvenuto,
  PIVA_DELLA_GLICINI,
  saraEntra,
  schermata,
  senzaErroriDiAccessibilita,
  togliLaGlicini,
  VIA_DEI_GLICINI,
} from "./aiuto.ts";

// Il pezzo 4 in docs/storie-di-prova.md, sessione 4b: la storia 2, passo 5 (Paolo entra per la prima volta), e la storia 3,
// passi 1 e 6 (Andrea entra per la Glicini, e Sara trova la società dal codice della tessera). Gli altri passi arrivano con
// la 4c e la 4d. L'orologio è quello vero: Andrea rappresenta la Glicini da sei giorni invece che dal 15 gennaio 2027, e
// firma l'adesione oggi invece che il 22; Giulia l'ha rappresentata fino al giorno prima. Paolo ha l'adesione di Via dei
// Tigli 14 (1° marzo 2016), non quella di ottobre 2026 della storia.
const PAOLO = "paolo.gentile@esempio.it";
const SOCIETA = "Glicini Immobiliare S.r.l.";
const ANDREA = "andrea.conti@esempio.it";
const GIULIA = "giulia.neri@esempio.it";
const OGGI = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
const giorniFa = (n: number) => new Date(Date.parse(`${OGGI}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const QUESTO_MESE = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${OGGI}T00:00:00Z`));

test.use({ baseURL: "http://localhost:3100" });

test.describe("Pezzo 4, storia 2, passo 5. Paolo entra per la prima volta", () => {
  const forma = (quale: string | null) => database((db) => db.query("update persona set forma = $1 where nome = 'Paolo' and cognome = 'Gentile'", [quale]));
  const prima = async () => {
    await database((db) => db.query("delete from limite_di_accesso where account_id = (select id from account where email = $1); ".replace("$1", `'${PAOLO}'`)));
    await benvenutoVisto([PAOLO], false);
  };
  test.beforeAll(async () => {
    await prima();
    await forma("maschile");
  });
  test.afterAll(async () => {
    await prima();
    await forma(null);
  });

  test("sul computer, con la sola tastiera: il benvenuto, poi la casa con la tessera nella barra laterale", async ({ page }) => {
    await clienteEntra(page, PAOLO);
    await expect(page.getByRole("heading", { level: 1, name: "Benvenuto in Connetto" })).toBeFocused();
    await expect(page.getByText("Ciao Paolo, ecco la tua tessera")).toBeVisible();
    await expect(page.getByText(/^Paolo Gentile · proprietario · EE-\d{4}-\d{2} · da marzo 2016$/)).toBeVisible();
    await page.waitForTimeout(2200);
    await senzaErroriDiAccessibilita(page);
    await schermata(page, "p4-s2-5-benvenuto");
    // Il primo Tab va al pulsante, non alla tessera: per la tastiera è una cosa sola.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Entra nella tua casa" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/casa$/);
    // La riga della schermata Home sul computer non serve.
    await expect(page.getByRole("link", { name: "Metti Connetto sulla schermata Home" })).toBeHidden();
    const barra = page.getByRole("complementary");
    await expect(barra.getByRole("link", { name: /^La tua tessera, EE-\d{4}-\d{2}$/ })).toBeVisible();
    await expect(barra.getByText("Paolo Gentile", { exact: true })).toBeVisible();
    await senzaErroriDiAccessibilita(page);
    await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0); // la tessera è arrivata
    await schermata(page, "p4-s2-5-casa");
    // Il primo Tab salta la barra.
    await page.reload();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Vai al contenuto" })).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Cosa vedi in Connetto" })).toBeFocused();
    await barra.getByRole("link", { name: /^La tua tessera, / }).press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "La tua tessera" })).toBeVisible();
  });
});

test.describe("Pezzo 4, storia 3, passi 1 e 6. Andrea entra per la Glicini", () => {
  test.beforeAll(async () => {
    await togliLaGlicini();
    await database((db) =>
      db.query(
        `with a as (select l.agenzia_id as agenzia, l.id as sara from account_di_lavoro l join account x on x.account_di_lavoro_id = l.id where x.email = 'sara.bianchi@ee-esempio.it'),
          s as (insert into societa (agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
            select agenzia, '${SOCIETA}', '${PIVA_DELLA_GLICINI}', 'Via Riva di Reno', '40', 'Bologna' from a returning id, agenzia_id),
          c as (insert into casa (agenzia_id, via, civico, comune, attiva_dal) select agenzia, '${VIA_DEI_GLICINI}', '8', 'Bologna', '${OGGI}' from a returning id, agenzia_id),
          p as (insert into persona (agenzia_id, nome, cognome) select agenzia, n, c from a, (values ('Giulia', 'Neri'), ('Andrea', 'Conti')) v(n, c) returning id, agenzia_id, nome),
          k as (insert into account (tipo, persona_id, email, email_verificata)
            select 'cliente', id, case nome when 'Andrea' then '${ANDREA}' else '${GIULIA}' end, true from p),
          r as (insert into rappresentante (societa_id, persona_id, agenzia_id, dal, al, documento, documento_del)
            select s.id, p.id, s.agenzia_id, case p.nome when 'Andrea' then '${giorniFa(6)}'::date else '2026-03-01' end,
              case p.nome when 'Andrea' then null else '${giorniFa(7)}'::date end, 'visura-camerale', '${giorniFa(3)}' from s, p returning id)
        insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) select c.id, s.id, s.agenzia_id, '2026-03-01', 'societa' from c, s`,
      ),
    );
    await database((db) =>
      db.query(
        `insert into adesione (societa_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, rappresentante_id, da_lavoro_id)
         select r.societa_id, r.agenzia_id, 'proprietario', '${OGGI}', r.persona_id, r.id,
           (select account_di_lavoro_id from account where email = 'sara.bianchi@ee-esempio.it')
         from rappresentante r join societa s on s.id = r.societa_id where s.partita_iva = '${PIVA_DELLA_GLICINI}' and r.al is null`,
      ),
    );
  });
  test.afterAll(togliLaGlicini);

  test("la tessera è della Glicini, e il suo codice porta Sara alla società; Giulia non la vede", async ({ browser }) => {
    const telefono = await (await browser.newContext({ baseURL: "http://localhost:3100", viewport: { width: 390, height: 844 }, colorScheme: "dark" })).newPage();
    await clienteEntra(telefono, ANDREA);
    // Andrea non ha detto la forma: il titolo saluta senza genere.
    await expect(telefono.getByRole("heading", { level: 1, name: `Ciao Andrea, ecco la tessera di ${SOCIETA}` })).toBeVisible();
    const riga = telefono.getByText(new RegExp(`^${SOCIETA} · proprietaria · EE-\\d{4}-\\d{2} · da ${QUESTO_MESE}$`));
    await expect(riga).toBeVisible();
    const codice = /EE-\d{4}-\d{2}/.exec((await riga.textContent()) ?? "")?.[0] ?? "";
    await telefono.waitForTimeout(2200);
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p4-s3-1-benvenuto");
    await passaIlBenvenuto(telefono);
    await telefono.goto("/tessera");
    await expect(telefono.getByText(new RegExp(`^Adesione di ${SOCIETA}, firmata il `))).toBeVisible();
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p4-s3-1-tessera");

    const giulia = await (await browser.newContext({ baseURL: "http://localhost:3100", viewport: { width: 390, height: 844 } })).newPage();
    await clienteEntra(giulia, GIULIA);
    await expect(giulia).toHaveURL(/\/casa$/);
    await giulia.goto("/tessera");
    await expect(giulia.getByText("Per ora non ne hai una.", { exact: false })).toBeVisible();
    expect(await giulia.content()).not.toMatch(/Glicini|EE-\d/);
    await senzaErroriDiAccessibilita(giulia);
    await schermata(giulia, "p4-s3-senza-tessera");

    // 6. Sara scrive il codice della tessera.
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    await saraEntra(sara, banco);
    await sara.getByRole("searchbox", { name: "Trova cliente o casa" }).click();
    await expect(sara.getByText("Scrivi un nome, un indirizzo, il codice della tessera, un'email, un cellulare o una partita IVA.")).toBeVisible();
    await sara.getByRole("searchbox", { name: "Trova cliente o casa" }).fill(codice);
    const trovata = sara.getByRole("region", { name: "Risultati della ricerca" }).getByRole("link");
    await expect(trovata).toHaveCount(1);
    await expect(trovata).toContainText(SOCIETA);
    await schermata(sara, "p4-s3-6-ricerca");
    // Un codice di nessuno: niente risultati, e nessun invito ad aggiungere una casa.
    await sara.getByRole("searchbox", { name: "Trova cliente o casa" }).fill(codice === "EE-0000-00" ? "EE-0000-01" : "EE-0000-00");
    await expect(sara.getByText(/^Nessun risultato per «EE-0000-0/)).toBeVisible();
    await expect(sara.getByRole("link", { name: "Nuova casa" })).toHaveCount(0);
  });

  // Prova normale: chi ha due tessere le distingue anche con lo screen reader, e ne gira una sola.
  test("Andrea ha anche una casa sua: due tessere, ciascuna con il suo codice", async ({ page }) => {
    await database((db) =>
      db.query(
        `with c as (insert into casa (agenzia_id, via, civico, comune) select agenzia_id, via, '10', comune from casa where via = '${VIA_DEI_GLICINI}' returning id, agenzia_id)
         insert into proprieta (casa_id, persona_id, agenzia_id, dal, regime_fiscale)
         select c.id, x.persona_id, c.agenzia_id, '2026-03-01', 'cedolare' from c, account x where x.email = '${ANDREA}'`,
      ),
    );
    await database((db) =>
      db.query(
        `insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
         select x.persona_id, p.agenzia_id, 'proprietario', '${OGGI}', x.persona_id,
           (select account_di_lavoro_id from account where email = 'sara.bianchi@ee-esempio.it')
         from account x join persona p on p.id = x.persona_id where x.email = '${ANDREA}'`,
      ),
    );
    await benvenutoVisto([ANDREA], true);
    await database((db) => db.query("delete from limite_richieste"));
    await clienteEntra(page, ANDREA);
    await expect(page).toHaveURL(/\/casa$/);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/tessera");
    await expect(page.getByRole("heading", { level: 1, name: "Le tue tessere" })).toBeVisible();
    const gira = page.getByRole("checkbox", { name: /^Gira la tessera EE-\d{4}-\d{2}$/ });
    await expect(gira).toHaveCount(2);
    await gira.first().press("Space");
    await expect(gira.first()).toBeChecked();
    await expect(gira.last()).not.toBeChecked();
    await senzaErroriDiAccessibilita(page);
    await schermata(page, "p4-s3-due-tessere");
  });
});
