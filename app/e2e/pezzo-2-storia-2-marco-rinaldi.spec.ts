import { expect, test } from "@playwright/test";
import { chiediIlCodice, database, saraEntra, schermata, senzaErroriDiAccessibilita, ultimoCodice } from "./aiuto.ts";

// Storia 2 del pezzo 2 in docs/storie-di-prova.md, «Chi chiama è il Marco Rinaldi giusto?», nel browser, sull'app
// costruita (build-prova) e su Via dei Tigli 14. Il secondo Marco Rinaldi, con Via San Felice 8 già attiva, lo crea la prova
// stessa; i fermi da soli li scrive la prova, come dopo 10 codici sbagliati di fila. Più il tasto «/» (prova normale).
const MARCO = "marco.rinaldi@esempio.it";
const ID_MARCO = "00000000-0000-4000-8000-000000000305";
const ID_SAN_FELICE = "00000000-0000-4000-8000-000000000103";
const ID_ALTRO_MARCO = "00000000-0000-4000-8000-000000000311";
const RIGA_DI_MARCO = "in affitto fino al 31/12/2023 · Via dei Tigli 14, int. 3, Bologna";
const RIGA_DELL_ALTRO = "possiede Via San Felice 8, Bologna";

test.use({ baseURL: "http://localhost:3100" });

test.describe("Pezzo 2, storia 2. Chi chiama è il Marco Rinaldi giusto?", () => {
  test.beforeAll(async () => {
    await database(async (db) => {
      await db.query(
        "insert into casa (id, agenzia_id, via, civico, comune, attiva_dal) select $1, agenzia_id, 'Via San Felice', '8', 'Bologna', '2021-04-01' from persona where id = $2 on conflict do nothing",
        [ID_SAN_FELICE, ID_MARCO],
      );
      await db.query(
        "insert into persona (id, agenzia_id, nome, cognome) select $1, agenzia_id, 'Marco', 'Rinaldi' from persona where id = $2 on conflict do nothing",
        [ID_ALTRO_MARCO, ID_MARCO],
      );
      await db.query(
        "insert into account (tipo, persona_id, email, email_verificata) values ('cliente', $1, 'm.rinaldi@esempio.it', true) on conflict do nothing",
        [ID_ALTRO_MARCO],
      );
      await db.query(
        "insert into proprieta (casa_id, persona_id, agenzia_id, dal) select $1, $2, agenzia_id, '2021-04-01' from casa where id = $1 and not exists (select 1 from proprieta where persona_id = $2)",
        [ID_SAN_FELICE, ID_ALTRO_MARCO],
      );
      // Tutti e due fermi da soli, dopo 10 codici sbagliati di fila; nessun recente di Sara.
      await db.query("delete from sms_del_giorno; delete from limite_richieste; update account_di_lavoro set aperti_di_recente = null");
      for (const persona of [ID_MARCO, ID_ALTRO_MARCO]) {
        await db.query("update account set fermato_il = null where persona_id = $1", [persona]);
        await db.query("delete from sessione where account_id = (select id from account where persona_id = $1)", [persona]);
        await db.query("delete from limite_di_accesso where account_id = (select id from account where persona_id = $1)", [persona]);
        await db.query(
          `insert into limite_di_accesso (account_id, errori_di_fila, fermo_il)
           select id, 10, now() - interval '20 minutes' from account where persona_id = $1`,
          [persona],
        );
      }
      await db.query("delete from verifica where identificativo = $1", [`sign-in-otp-${MARCO}`]);
    });
  });

  // L'altro Marco non resta fermo per le storie dopo.
  test.afterAll(async () => {
    await database((db) => db.query("delete from limite_di_accesso where account_id = (select id from account where persona_id = $1)", [ID_ALTRO_MARCO]));
  });

  test("passi 1–6: Sara trova il Marco giusto dall'indirizzo, riapre il suo accesso e poi svuota i recenti", async ({ browser }) => {
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    const telefono = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();
    const posta = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();

    // 1. In «Oggi», fra i «Fermi da soli», due Marco Rinaldi, ciascuno con la sua riga.
    await saraEntra(sara, banco);
    const fermi = sara.getByRole("region", { name: "Fermi da soli" });
    await expect(fermi.getByRole("link", { name: new RegExp(`Marco Rinaldi.*${RIGA_DI_MARCO}`) })).toBeVisible();
    await expect(fermi.getByRole("link", { name: new RegExp(`Marco Rinaldi.*${RIGA_DELL_ALTRO}`) })).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s2-1-oggi-due-marco");

    // 2. Marco non ricorda l'email e dice «abitavo in via dei Tigli»: Sara scrive «tigli 14». Il testo scritto non va
    // mai nell'indirizzo di una richiesta, che i registri del server e del router scrivono (ARCHITECTURE.md, «Registri»).
    const indirizzi: string[] = [];
    sara.on("request", (richiesta) => indirizzi.push(richiesta.url()));
    const ricerca = sara.getByRole("searchbox", { name: "Trova cliente o casa" });
    await ricerca.fill("tigli 14");
    const risultati = sara.getByRole("region", { name: "Risultati della ricerca" });
    const caseTrovate = risultati.getByRole("list", { name: "Case" });
    await expect(caseTrovate.getByText("Via dei Tigli 14, int. 3, Bologna")).toBeVisible();
    expect(indirizzi.some((indirizzo) => indirizzo.includes("/lavoro/cerca"))).toBe(true);
    expect(indirizzi.filter((indirizzo) => /tigli/i.test(decodeURIComponent(indirizzo)))).toEqual([]);
    await expect(caseTrovate.getByText("di Marta Ferri e Paolo Gentile · ci abitano Luca Benassi e Anna Galli")).toBeVisible();
    const personeTrovate = risultati.getByRole("list", { name: "Persone" }).getByRole("link");
    await expect(personeTrovate.last()).toHaveAccessibleName(`Marco Rinaldi ${RIGA_DI_MARCO}`);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s2-2-ricerca-tigli");

    // 3. Apre la sua pagina: sotto il titolo la stessa riga; in «Cosa vede Marco in Connetto» il suo contratto e le
    // sue ricevute, senza poter cambiare niente, fino al 31/12/2028.
    await personeTrovate.last().click();
    await expect(sara.getByRole("heading", { level: 1, name: "Marco Rinaldi" })).toBeVisible();
    await expect(sara.getByTestId("chi-e-dove")).toHaveText(RIGA_DI_MARCO);
    // La scheda «Persone» è quella di questa pagina, anche per chi usa uno screen reader.
    await expect(sara.getByRole("navigation", { name: "Spazio di lavoro" }).getByRole("link", { name: "Persone" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    const cosaVede = sara.getByRole("region", { name: "Cosa vede Marco in Connetto" });
    await expect(cosaVede.getByText("Vede, senza poter cambiare niente, fino al 31/12/2028: il suo contratto e le sue ricevute.")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s2-3-pagina-di-marco");

    // 4. Sara lo richiama al numero che ha in Connetto e preme «Riapri l'accesso»: il foglio dice quale Marco Rinaldi.
    await sara.getByRole("link", { name: "Riapri l'accesso" }).click();
    const foglio = sara.getByRole("dialog", { name: "Riaprire l'accesso di Marco Rinaldi?" });
    await expect(foglio.getByText(RIGA_DI_MARCO)).toBeVisible();
    await expect(foglio.getByText("Prima di riaprire, controlla che sia davvero Marco")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s2-4-riapri-marco");
    await foglio.getByRole("button", { name: "Riapri l'accesso" }).click();
    await expect(sara.getByText("Accesso riaperto. Marco può entrare di nuovo con il codice.")).toBeVisible();
    // L'altro Marco Rinaldi resta fra i «Fermi da soli».
    await sara.getByRole("link", { name: "Oggi" }).first().click();
    await expect(fermi.getByRole("link", { name: new RegExp(RIGA_DELL_ALTRO) })).toBeVisible();
    await expect(fermi.getByRole("link", { name: new RegExp(RIGA_DI_MARCO) })).toHaveCount(0);

    // 5. Marco entra con un codice nuovo.
    await telefono.goto("/entra");
    await chiediIlCodice(telefono, MARCO);
    await telefono.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, MARCO));
    await telefono.getByRole("button", { name: "Entra" }).click();
    await expect(telefono).toHaveURL(/\/casa$/);

    // 6. Il giorno dopo Sara tocca la ricerca: fra «Aperti di recente» c'è Marco con la sua casa. «Svuota» li cancella.
    await sara.reload();
    await sara.getByRole("searchbox", { name: "Trova cliente o casa" }).click();
    const recenti = sara.getByRole("region", { name: "Aperti di recente" });
    await expect(recenti.getByRole("link", { name: `Marco Rinaldi ${RIGA_DI_MARCO}` })).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s2-6-aperti-di-recente");
    await recenti.getByRole("button", { name: "Svuota" }).click();
    await expect(recenti.getByRole("link")).toHaveCount(0);
    await expect(recenti.getByText("Le persone e le case che apri compaiono qui.")).toBeVisible();
    // Svuotati davvero, non solo nascosti: anche ricaricando la pagina.
    await sara.reload();
    await sara.getByRole("searchbox", { name: "Trova cliente o casa" }).click();
    await expect(sara.getByRole("region", { name: "Aperti di recente" }).getByText("Le persone e le case che apri compaiono qui.")).toBeVisible();
  });

  test("il tasto «/» apre la ricerca solo quando il fuoco non è in un campo", async ({ page, context }) => {
    await saraEntra(page, context);
    const ricerca = page.getByRole("searchbox", { name: "Trova cliente o casa" });
    await page.getByRole("heading", { level: 1, name: "Oggi" }).click();
    await page.keyboard.press("/");
    await expect(ricerca).toBeFocused();
    await expect(ricerca).toHaveValue("");
    // Dentro un campo «/» si scrive: nella ricerca stessa, e nel campo del nome in «Modifica».
    await page.keyboard.type("tigli/14");
    await expect(ricerca).toHaveValue("tigli/14");
    await page.goto(`/lavoro/persone/${ID_MARCO}?foglio=modifica`);
    const nome = page.getByRole("dialog", { name: "Modifica Marco Rinaldi" }).getByLabel("Nome", { exact: true });
    await nome.focus();
    await page.keyboard.press("End");
    await page.keyboard.press("/");
    await expect(nome).toHaveValue("Marco/");
    await expect(ricerca).not.toBeFocused();
  });
});
