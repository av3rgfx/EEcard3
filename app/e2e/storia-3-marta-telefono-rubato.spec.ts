import { expect, test } from "@playwright/test";
import {
  apriLaPersona,
  chiediIlCodice,
  database,
  saraEntra,
  senzaErroriDiAccessibilita,
  ultimoCodice,
  ultimoMessaggio,
} from "./aiuto.ts";

// Storia 3 di docs/storie-di-prova.md, nel browser, sull'app costruita (build-prova) e su Via dei Tigli 14: «Ferma
// l'accesso», «Riapri l'accesso» e il cambio del numero al banco. Tre dispositivi: il telefono rubato, il computer del
// banco di Sara e il telefono nuovo di Marta. I codici si leggono nella pagina della prova.
const MARTA = "marta.ferri@esempio.it";
const VECCHIO = "+393475550101";
const NUOVO = "+393475550182";

test.use({ baseURL: "http://localhost:3100" });

test.describe("Storia 3. Il telefono rubato di Marta", () => {
  // Ogni giro parte da Marta con il numero di sempre e l'accesso aperto. I fatti dell'accesso restano (non si
  // cancellano: è la loro regola), quindi la prova guarda solo l'ultimo.
  test.beforeAll(async () => {
    await database(async (db) => {
      await db.query("delete from sms_del_giorno; delete from limite_richieste");
      const marta = "(select id from account where email = $1)";
      for (const tabella of ["sessione", "limite_di_accesso", "cambio_di_recapito", "passkey"]) {
        await db.query(`delete from ${tabella} where account_id = ${marta}`, [MARTA]);
      }
      await db.query("delete from verifica where identificativo in ($1, $2, $3)", [
        `sign-in-otp-${MARTA}`,
        `phone-number-otp-${VECCHIO}`,
        `phone-number-otp-${NUOVO}`,
      ]);
      await db.query("update account set cellulare = $2, cellulare_verificato = true, fermato_il = null where email = $1", [
        MARTA,
        VECCHIO,
      ]);
    });
  });

  test("passi 1–7: Sara ferma l'accesso, il telefono rubato non entra, poi il numero nuovo riapre", async ({ browser }) => {
    const nuovoContesto = () => browser.newContext({ baseURL: "http://localhost:3100" });
    const rubato = await (await nuovoContesto()).newPage();
    const banco = await nuovoContesto();
    const sara = await banco.newPage();
    const posta = await (await nuovoContesto()).newPage();

    // Prima del furto Marta era entrata dal suo telefono.
    await rubato.goto("/entra");
    await chiediIlCodice(rubato, "347 555 0101");
    await rubato.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, VECCHIO));
    await rubato.getByRole("button", { name: "Entra" }).click();
    await expect(rubato).toHaveURL(/\/casa$/);

    // 1–2. Mercoledì alle 18:10 Marta chiama ƎE. Sara apre la sua pagina e preme «Ferma l'accesso».
    await saraEntra(sara, banco);
    await apriLaPersona(sara, "Ferri", "Marta Ferri");
    await expect(sara.getByRole("region", { name: "Accesso" }).getByText("Attivo")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await sara.getByRole("link", { name: "Ferma l'accesso" }).click();
    const ferma = sara.getByRole("dialog", { name: "Fermare l'accesso di Marta Ferri?" });
    await expect(ferma).toBeVisible();
    // Senza motivo il pulsante è spento, con il perché; toccato, il perché si rilegge.
    const pulsanteFerma = ferma.getByRole("button", { name: "Ferma l'accesso" });
    await expect(pulsanteFerma).toHaveAttribute("aria-disabled", "true");
    await expect(pulsanteFerma).toHaveAccessibleDescription("Scegli un motivo per continuare.");
    // Per Playwright un pulsante con aria-disabled è spento e non lo tocca: lo si tocca comunque, come una persona.
    await pulsanteFerma.click({ force: true });
    await expect(ferma.getByRole("status")).toHaveText("Scegli un motivo per continuare.");
    await expect(ferma).toBeVisible();
    // L'anteprima dell'avviso a Marta, senza il motivo.
    await expect(ferma.getByText(`L'avviso che parte all'email ${MARTA}`)).toBeVisible();
    await expect(ferma.getByText(/ƎE ha fermato l'accesso al tuo account Connetto/)).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await ferma.getByRole("radio", { name: "telefono o email persi o rubati" }).check();
    await expect(pulsanteFerma).not.toHaveAttribute("aria-disabled", "true");
    await pulsanteFerma.click();

    // Vede «Accesso fermato» con data, ora, chi e motivo; il fuoco è lì.
    const avviso = sara.getByRole("status").filter({ hasText: "Accesso fermato" });
    await expect(avviso).toBeFocused();
    await expect(avviso).toContainText(/Oggi alle \d{2}:\d{2}, da Sara Bianchi\. Motivo: telefono o email persi o rubati\./);
    await expect(sara.getByRole("region", { name: "Accesso" }).getByText("Fermato", { exact: true })).toBeVisible();
    await expect(sara.getByRole("link", { name: "Riapri l'accesso" })).toBeVisible();
    await expect(sara.getByRole("region", { name: "Modifiche" }).getByRole("listitem").first()).toHaveText(
      /^Accesso fermato da Sara Bianchi, oggi alle \d{2}:\d{2}\. Motivo: telefono o email persi o rubati\.$/,
    );
    await senzaErroriDiAccessibilita(sara);
    // A Marta arriva l'avviso, senza il motivo.
    const avvisoAMarta = await ultimoMessaggio(posta, MARTA, "accesso-fermato");
    expect(avvisoAMarta).toContain("ƎE ha fermato l'accesso al tuo account Connetto");
    expect(avvisoAMarta).not.toMatch(/rubat|pers[oi]/);

    // Sul telefono rubato la sessione è chiusa.
    await rubato.goto("/casa");
    await expect(rubato).toHaveURL(/\/entra\?torna=%2Fcasa$/);

    // 3. Chi ha il telefono chiede il codice e lo scrive giusto: «Il tuo accesso è fermo», senza il motivo.
    await chiediIlCodice(rubato, "347 555 0101");
    await rubato.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, VECCHIO));
    await rubato.getByRole("button", { name: "Entra" }).click();
    await expect(rubato.getByRole("heading", { level: 1, name: "Il tuo accesso è fermo" })).toBeVisible();
    await expect(rubato.getByText(/^L'ha fermato ƎE (il |l')\d{1,2} \w+\. Per riaprirlo chiama ƎE o passa in agenzia\.$/)).toBeVisible();
    await expect(rubato.locator("main")).not.toContainText(/rubat|motivo/i);
    await senzaErroriDiAccessibilita(rubato);
    await rubato.goto("/casa");
    await expect(rubato).toHaveURL(/\/entra\?torna=%2Fcasa$/);

    // 4. Giovedì Marta passa in agenzia con la carta d'identità e un numero nuovo. Sara preme «Riapri l'accesso»: il
    // foglio ricorda il motivo e propone «Cambia il numero».
    await sara.getByRole("link", { name: "Riapri l'accesso" }).click();
    const riapri = sara.getByRole("dialog", { name: "Riaprire l'accesso di Marta Ferri?" });
    await expect(riapri.getByText("Marta può entrare di nuovo con il codice.")).toBeVisible();
    await expect(
      riapri.getByText(
        "Il motivo era: telefono perso o rubato. Se non l'ha ritrovato, cambia prima il numero: il codice arriverebbe ancora a quel telefono.",
      ),
    ).toBeVisible();
    await expect(riapri.getByRole("button", { name: "L'ha ritrovato: riapri" })).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await riapri.getByRole("link", { name: "Cambia il numero" }).click();

    // 5. Sara spunta il documento e scrive 347 555 0182; Marta legge il codice arrivato sul telefono nuovo.
    const cambia = sara.getByRole("dialog", { name: "Cambia il numero di Marta Ferri" });
    const manda = cambia.getByRole("button", { name: "Manda il codice" });
    await expect(manda).toHaveAttribute("aria-disabled", "true");
    await expect(manda).toHaveAccessibleDescription("Spunta il documento d'identità per continuare.");
    await cambia.getByLabel("Numero nuovo").fill("347 555 0182");
    await senzaErroriDiAccessibilita(sara);
    await cambia.getByRole("checkbox", { name: "Ho controllato il documento d'identità di Marta Ferri" }).check();
    await manda.click();
    await expect(cambia.getByText("Il codice è partito verso 347 555 0182.", { exact: false })).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    const codiceDelCambio = await ultimoCodice(posta, NUOVO, "codice-cambio");
    await cambia.getByLabel("Codice di 6 cifre").fill(codiceDelCambio);
    await cambia.getByRole("button", { name: "Conferma il numero" }).click();

    // 6. L'accesso si riapre, al vecchio numero parte un avviso e in «Modifiche» resta il numero di prima.
    const fatto = sara.getByRole("status").filter({ hasText: "Numero cambiato" });
    await expect(fatto).toHaveText(
      "Numero cambiato e accesso riaperto. Connetto si è chiuso su tutti i dispositivi di Marta. Al vecchio numero è partito un avviso.",
    );
    await expect(fatto).toBeFocused();
    const carta = sara.getByRole("region", { name: "Accesso" });
    await expect(carta.getByText("Attivo")).toBeVisible();
    await expect(carta.getByText("347 555 0182")).toBeVisible();
    const modifiche = sara.getByRole("region", { name: "Modifiche" }).getByRole("listitem");
    await expect(modifiche.nth(0)).toHaveText(/^Accesso riaperto da Sara Bianchi, oggi alle \d{2}:\d{2}\.$/);
    await expect(modifiche.nth(1)).toHaveText(/^Cellulare: prima 347 •••• 101, cambiato da Sara Bianchi il \d{1,2} \w+\.$/);
    await senzaErroriDiAccessibilita(sara);
    const avvisoAlVecchio = await ultimoMessaggio(posta, VECCHIO, "recapito-cambiato");
    expect(avvisoAlVecchio).toContain("il numero del tuo account Connetto è stato cambiato: ora è 347 •••• 182");

    // Il telefono rubato non riceve più codici: quel numero non è più di Marta. La frase è quella di sempre.
    await posta.goto("/prova/codici");
    const codiciAlVecchio = posta.locator(`li[data-a="${VECCHIO}"][data-tipo="codice"]`);
    const quantiPrima = await codiciAlVecchio.count();
    await rubato.goto("/entra");
    await chiediIlCodice(rubato, "347 555 0101");
    await expect(rubato.getByText("parte verso 347 555 0101 se è il numero che hai lasciato in agenzia")).toBeVisible();
    await posta.reload();
    expect(await codiciAlVecchio.count()).toBe(quantiPrima);

    // 7. Marta entra con un codice arrivato al numero nuovo.
    const nuovo = await (await nuovoContesto()).newPage();
    await nuovo.goto("/entra");
    await chiediIlCodice(nuovo, "347 555 0182");
    await nuovo.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, NUOVO));
    await nuovo.getByRole("button", { name: "Entra" }).click();
    await expect(nuovo).toHaveURL(/\/casa$/);
    await expect(nuovo.getByRole("main").getByText("Via dei Tigli 14, int. 3, Bologna", { exact: true })).toBeVisible();
  });

  test("dopo la storia: un cliente di un'altra casa, entrato, non apre le pagine di lavoro e non ferma l'accesso di Marta", async ({
    browser,
  }) => {
    // Giorgio Valli, di un'altra casa, è entrato e cambia l'indirizzo della pagina per vedere cosa succede.
    const contesto = await browser.newContext({ baseURL: "http://localhost:3100" });
    const giorgio = await contesto.newPage();
    const posta = await contesto.newPage();
    await giorgio.goto("/entra");
    await chiediIlCodice(giorgio, "giorgio.valli@esempio.it");
    await giorgio.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, "giorgio.valli@esempio.it"));
    await giorgio.getByRole("button", { name: "Entra" }).click();
    await expect(giorgio).toHaveURL(/\/casa$/);
    const idDiMarta = await database(
      async (db) => (await db.query<{ id: string }>("select persona_id as id from account where email = $1", [MARTA])).rows[0]?.id,
    );
    for (const pagina of [`/lavoro/persone/${String(idDiMarta)}`, "/lavoro/cerca"]) {
      await giorgio.goto(pagina);
      await expect(giorgio).toHaveURL(/\/lavoro\/entra\?torna=/);
      await expect(giorgio.getByText("Marta")).toHaveCount(0);
    }
    // Un modulo mandato a mano alla pagina di Marta, con la sessione di Giorgio: niente cambia.
    const risposta = await giorgio.request.post(`/lavoro/persone/${String(idDiMarta)}`, {
      form: { intento: "ferma", motivo: "chiesto" },
      headers: { origin: "http://localhost:3100" },
      maxRedirects: 0,
    });
    expect(risposta.status()).toBe(302);
    expect(risposta.headers().location).toMatch(/^\/lavoro\/entra\?torna=/);
    const fermato = await database(
      async (db) =>
        (await db.query<{ fermato_il: Date | null }>("select fermato_il from account where email = $1", [MARTA])).rows[0]?.fermato_il,
    );
    expect(fermato).toBeNull();
    await contesto.close();
  });
});
