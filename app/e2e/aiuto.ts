import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Locator, type Page } from "@playwright/test";
import pg from "pg";
import { AMBIENTE_DELLA_PROVA } from "../prova/ambiente-app.ts";

// Aiuti comuni delle storie nel browser che arrivano dopo la 1.4c. Dati inventati di Via dei Tigli 14; i messaggi
// arrivano al finto servizio e si leggono nella pagina della prova.
export const SARA = "sara.bianchi@ee-esempio.it";
const COMANDO = fileURLToPath(new URL("../comandi/lavoro.ts", import.meta.url));

export async function database<T>(fai: (client: pg.Client) => Promise<T>) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await fai(client);
  } finally {
    await client.end();
  }
}

// Le schermate dei passi di una storia per il resoconto di fine pezzo (docs/PIANO.md, «Regole di ogni pezzo», punto 5):
// solo con CONNETTO_SCHERMATE, la cartella dove salvarle. Senza, non fa niente: i controlli non cambiano.
export async function schermata(pagina: Page, nome: string) {
  const cartella = process.env.CONNETTO_SCHERMATE;
  if (!cartella) return;
  await pagina.screenshot({ path: `${cartella}/${nome}.png`, fullPage: true });
}

export async function senzaErroriDiAccessibilita(pagina: Page) {
  const esito = await new AxeBuilder({ page: pagina })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(esito.violations).toEqual([]);
}

// L'ultimo messaggio di quel tipo arrivato a quell'indirizzo («a» com'è salvato: +39… per i cellulari): oggetto e testo, come lo legge chi lo
// riceve. Non la riga intera della pagina di prova, che porta anche l'ora dell'invio: una volta su mille «10:05:19.895Z» sembrava una cifra.
export async function ultimoMessaggio(pagina: Page, a: string, tipo: string) {
  await pagina.goto("/prova/codici");
  const riga = pagina.locator(`li[data-a="${a}"][data-tipo="${tipo}"]`).first();
  await expect(riga).toBeVisible();
  return (await riga.locator("p:not(:has(time))").allTextContents()).join("\n");
}

export async function ultimoCodice(pagina: Page, a: string, tipo = "codice") {
  const codice = /\b(\d{6})\b/.exec(await ultimoMessaggio(pagina, a, tipo))?.[1];
  if (!codice) throw new Error(`nessun codice arrivato a ${a}`);
  return codice;
}

// Chiede il codice dalla pagina dei clienti e aspetta la risposta: solo dopo il codice è arrivato.
export async function chiediIlCodice(pagina: Page, scritto: string) {
  await pagina.getByLabel("Email o numero di cellulare").fill(scritto);
  await pagina.getByRole("button", { name: "Chiedi il codice" }).click();
  await expect(pagina.getByText(/^Il codice di 6 cifre parte verso/)).toBeVisible();
}

// Un cliente entra con il codice, dalla sua pagina d'accesso; la posta è un'altra scheda dello stesso dispositivo. «a» è
// il recapito com'è salvato, quando non è quello che scrive.
export async function clienteEntra(pagina: Page, scritto: string, a = scritto) {
  const posta = await pagina.context().newPage();
  await pagina.goto("/entra");
  await chiediIlCodice(pagina, scritto);
  await pagina.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, a));
  await posta.close();
  await pagina.getByRole("button", { name: "Entra" }).click();
}

// Chi entra con una tessera e non ha ancora visto il benvenuto ci passa, una volta (pezzo 4, sessione 4b).
export async function passaIlBenvenuto(pagina: Page) {
  await expect(pagina).toHaveURL(/\/benvenuto$/);
  await pagina.getByRole("button", { name: "Entra nella tua casa" }).click();
  await expect(pagina).toHaveURL(/\/casa$/);
}

// Il benvenuto già visto o ancora da vedere, per le persone con quelle email.
export const benvenutoVisto = (email: string[], visto: boolean) =>
  database((db) => db.query("update account set benvenuto_visto_il = case when $2 then now() end where email = any($1)", [email, visto]));

// La pagina non scorre di lato: al telefono e con il testo ingrandito.
export async function nonEsceDiLato(pagina: Page) {
  expect(await pagina.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(pagina.viewportSize()?.width ?? 0);
}

// Il 5% di canone e spese, IVA compresa, nei campi dell'incarico: la regola inventata delle storie del pezzo 6 (sessione 6a).
export const REGOLA = "5% di canone e spese, IVA compresa";
export async function scriviLaRegola(modulo: Locator) {
  await modulo.getByRole("group", { name: "Come si calcola il compenso" }).getByLabel("Percentuale di canone e spese", { exact: true }).check();
  await modulo.getByLabel("Percentuale", { exact: true }).fill("5");
  await modulo.getByRole("group", { name: "IVA" }).getByLabel("Compresa", { exact: true }).check();
}

// Ciò che è appena comparso non risponde finché non si è avuto il tempo di vederlo (useTuttoDaVedere, 700 ms).
export const dopoAverGuardato = (pagina: Page) => pagina.waitForTimeout(900);

// Più tocchi nello stesso punto dello schermo, con quei millisecondi in mezzo, e che cosa c'era sotto il dito ogni volta. Partono dalla pagina,
// con il suo orologio: contati da qui, con la macchina lenta, l'intervallo non sarebbe quello.
export const toccaLiStesso = (pagina: Page, punto: { x: number; y: number }, attese: readonly number[] = [150]) =>
  pagina.evaluate(
    async ({ x, y, attese }) => {
      const tocca = () => {
        const li = document.elementFromPoint(x, y);
        li?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: x, clientY: y }));
        return li?.closest("button, a, summary")?.textContent ?? "";
      };
      const toccati = [tocca()];
      for (const attesa of attese) {
        await new Promise((fatto) => setTimeout(fatto, attesa));
        toccati.push(tocca());
      }
      return toccati;
    },
    { ...punto, attese: [...attese] },
  );

export const TELEFONO = { width: 390, height: 844 };
export const COMPUTER = { width: 1440, height: 900 };

// La pagina com'è: al telefono e al computer, in chiaro e in scuro, senza errori di accessibilità e senza uscire di lato;
// poi con il testo al 200% sul telefono piccolo.
export async function guarda(pagina: Page, nome: string) {
  for (const [dove, misure] of [["telefono", TELEFONO], ["computer", COMPUTER]] as const) {
    await pagina.setViewportSize(misure);
    for (const tema of ["light", "dark"] as const) {
      await pagina.emulateMedia({ colorScheme: tema });
      await senzaErroriDiAccessibilita(pagina);
      await nonEsceDiLato(pagina);
      await schermata(pagina, `${nome}-${dove}-${tema === "light" ? "chiaro" : "scuro"}`);
    }
  }
  await pagina.emulateMedia({ colorScheme: "light" });
  await pagina.setViewportSize({ width: 360, height: 780 });
  const grande = await pagina.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await nonEsceDiLato(pagina);
  // Il testo ingrandito resta dentro il suo pulsante.
  expect(
    await pagina.locator("main button:visible, main a.rounded-full:visible, dialog[open] button:visible").evaluateAll((pulsanti) =>
      pulsanti.filter((p) => p.scrollWidth > p.clientWidth + 1).map((p) => p.textContent),
    ),
  ).toEqual([]);
  await senzaErroriDiAccessibilita(pagina);
  await schermata(pagina, `${nome}-testo-200`);
  await grande.evaluate((stile) => {
    (stile as HTMLStyleElement).remove();
  });
  await pagina.setViewportSize(TELEFONO);
}

// La stessa app di prova accesa a parte, con l'orologio fermato all'ora di una storia («2027-02-01T08:15:00+01:00») che poi
// va avanti da sé (e2e/orologio.ts): stesso database, un'altra porta. Restituisce come spegnerla. I limiti degli ingressi
// e le sessioni nate con quell'ora stanno nel futuro: allo spegnimento se ne vanno, per non fermare le prove dopo.
export async function accendiAllOra(ora: string, porta: number) {
  const indirizzo = `http://localhost:${String(porta)}`;
  const app = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "--import", "./e2e/orologio.ts", "server.js", "./build-prova/server/index.js"], {
    env: { ...process.env, ...AMBIENTE_DELLA_PROVA, HOST: "127.0.0.1", PORT: String(porta), CONNETTO_INDIRIZZO: indirizzo, OROLOGIO: ora },
    stdio: ["ignore", "ignore", "inherit"],
  });
  await expect.poll(() => fetch(`http://127.0.0.1:${String(porta)}/entra`).then((r) => r.status, () => 0), { timeout: 20_000 }).toBe(200);
  return async () => {
    app.kill();
    await database((db) =>
      db.query("delete from sessione where scade_il > now() + interval '30 days'; delete from limite_richieste; delete from limite_di_accesso; delete from sms_del_giorno"),
    );
  };
}

// Sara entra nello spazio di lavoro sul computer del banco: un invito nuovo dal comando di chi gestisce Connetto e la
// passkey con il PIN, nell'autenticatore virtuale di Chromium (come nella storia 2, che ne prova ogni passo).
// «chi» è un'altra operatrice, all'altro computer.
export async function saraEntra(pagina: Page, contesto: BrowserContext, chi = SARA) {
  await database(async (db) => {
    for (const tabella of ["passkey", "invito", "sessione"]) {
      await db.query(`delete from ${tabella} where account_id in (select id from account where email = $1)`, [chi]);
    }
  });
  // Senza «--prova», che scrive sempre in eecard_prova: vale il database della storia (le ricevute difficili hanno il loro).
  const uscita = execFileSync(process.execPath, ["--disable-warning=ExperimentalWarning", COMANDO, "invito", chi], {
    encoding: "utf8",
    env: { ...process.env, ...AMBIENTE_DELLA_PROVA },
  });
  const invito = /: ([A-Z0-9]{4}-[A-Z0-9]{4})$/m.exec(uscita)?.[1];
  if (!invito) throw new Error(`il comando non ha dato un invito: ${uscita}`);
  const cdp = await contesto.newCDPSession(pagina);
  await cdp.send("WebAuthn.enable", { enableUI: false });
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await pagina.goto("/lavoro/entra");
  await pagina.getByRole("button", { name: "Primo accesso o dispositivo nuovo? Scrivi il codice d'invito" }).click();
  await pagina.getByLabel("Codice d'invito").fill(invito);
  await pagina.getByRole("button", { name: "Continua" }).click();
  await pagina.getByRole("button", { name: "Crea la passkey" }).click();
  await expect(pagina.getByRole("heading", { level: 1, name: "La passkey è pronta" })).toBeVisible();
  await pagina.getByRole("link", { name: "Più tardi" }).click();
  await expect(pagina.getByRole("heading", { level: 1, name: "Oggi" })).toBeVisible();
}

// Da «Oggi», con «Trova cliente o casa» in cima, fino alla sua pagina.
export async function apriLaPersona(pagina: Page, cerca: string, nome: string) {
  await pagina.goto("/lavoro");
  await pagina.getByRole("searchbox", { name: "Trova cliente o casa" }).fill(cerca);
  const risultati = pagina.getByRole("region", { name: "Risultati della ricerca" });
  await risultati.getByRole("link", { name: new RegExp(`^${nome}`) }).click();
  await expect(pagina.getByRole("heading", { level: 1, name: nome })).toBeVisible();
}

// Gli incarichi delle case di una prova (sessione 3a), con le loro firme e i fatti delle firme: non si cancellano;
// solo qui, nel database di prova e dentro una transazione, i blocchi si sospendono. «case» è una richiesta che dà gli
// identificativi delle case.
export async function togliGliIncarichi(db: pg.Client, case_: string) {
  const firme = `select f.id from firma_dell_incarico f join incarico i on i.id = f.incarico_id where i.casa_id in (${case_})`;
  await db.query("begin");
  await db.query("alter table fatto disable trigger quaderno_fisso");
  await db.query("alter table firma_dell_incarico disable trigger firma_conservata");
  // Dalla 3c «Dove si paga» consegnato viene da un incarico: va tolto prima. I suoi fatti sono del contratto.
  await db.query("alter table dove_si_paga disable trigger dove_si_paga_conservata");
  await db.query(`delete from dove_si_paga where incarico_id in (select id from incarico where casa_id in (${case_}))`);
  await db.query("alter table dove_si_paga enable trigger dove_si_paga_conservata");
  await db.query(`delete from fatto where firma_id in (${firme})`);
  await db.query(`delete from firma_dell_incarico where id in (${firme})`);
  await db.query(`delete from incarico where casa_id in (${case_})`);
  await db.query("alter table firma_dell_incarico enable trigger firma_conservata");
  await db.query("alter table fatto enable trigger quaderno_fisso");
  await db.query("commit");
}

// Gli incassi di una locazione (sessione 5b), con parti, ricevute, file (5c) e fatti: non cambiano e non si cancellano; solo
// qui, nel database di prova e in una transazione, i blocchi si sospendono.
const DEGLI_INCASSI = ["incasso", "parte_dell_incasso", "ricevuta", "file_della_ricevuta"];

export async function togliGliIncassi(db: pg.Client, locazione: string) {
  const suoi = "select id from incasso where locazione_id = $1";
  await db.query("begin");
  for (const tabella of DEGLI_INCASSI) await db.query(`alter table ${tabella} disable trigger ${tabella}_conservata`);
  await db.query("alter table fatto disable trigger quaderno_fisso");
  await db.query(`delete from fatto where incasso_id in (${suoi})`, [locazione]);
  await db.query(`delete from file_della_ricevuta where ricevuta_id in (select id from ricevuta where incasso_id in (${suoi}))`, [locazione]);
  await db.query(`delete from ricevuta where incasso_id in (${suoi})`, [locazione]);
  await db.query(`delete from parte_dell_incasso where incasso_id in (${suoi})`, [locazione]);
  await db.query("delete from incasso where locazione_id = $1", [locazione]);
  // Le consegne di quella casa (giaPagati, sessione 6e): anche queste non si cancellano, e hanno le loro regole.
  const consegne = "select c.id from consegna c join locazione l on l.casa_id = c.casa_id where l.id = $1";
  await db.query("set local session_replication_role = replica");
  await db.query(`delete from file_della_ricevuta where ricevuta_id in (select id from ricevuta where consegna_id in (${consegne}))`, [locazione]);
  for (const tabella of ["ricevuta", "parte_della_consegna"]) await db.query(`delete from ${tabella} where consegna_id in (${consegne})`, [locazione]);
  await db.query("delete from consegna where casa_id = (select casa_id from locazione where id = $1)", [locazione]);
  await db.query("delete from serie_delle_ricevute s where s.di = 'consegna' and not exists (select 1 from ricevuta r where r.consegna_id is not null and r.agenzia_id = s.agenzia_id and r.anno = s.anno)");
  await db.query("set local session_replication_role = default");
  await db.query("delete from serie_delle_ricevute s where s.di = 'canone' and not exists (select 1 from ricevuta r where r.incasso_id is not null and r.agenzia_id = s.agenzia_id and r.anno = s.anno)");
  await db.query("alter table fatto enable trigger quaderno_fisso");
  for (const tabella of DEGLI_INCASSI) await db.query(`alter table ${tabella} enable trigger ${tabella}_conservata`);
  await db.query("commit");
}

// Le adesioni e le informative di una prova (sessione 3b), delle persone e delle società date (richieste che danno gli
// identificativi): non si cancellano; solo qui, nel database di prova e in una transazione già aperta da chi chiama, i
// blocchi si sospendono. I fatti che le citano vanno tolti prima.
export async function togliAdesioniEInformative(db: pg.Client, persone: string, societa: string) {
  await db.query("alter table adesione disable trigger adesione_conservata");
  await db.query("alter table informativa disable trigger informativa_conservata");
  await db.query(`delete from fatto where adesione_id in (select id from adesione where persona_id in (${persone}) or societa_id in (${societa}))`);
  // Dalla 4b ogni adesione ha la sua tessera, che non si cancella: qui se ne va con lei.
  await db.query("alter table tessera disable trigger tessera_conservata");
  await db.query(
    `delete from tessera where adesione_id in (select id from adesione where persona_id in (${persone}) or societa_id in (${societa}) or firmata_da_persona_id in (${persone}))`,
  );
  await db.query("alter table tessera enable trigger tessera_conservata");
  await db.query(`delete from adesione where persona_id in (${persone}) or societa_id in (${societa}) or firmata_da_persona_id in (${persone})`);
  await db.query(`delete from informativa where persona_id in (${persone})`);
  await db.query("alter table informativa enable trigger informativa_conservata");
  await db.query("alter table adesione enable trigger adesione_conservata");
}

// Via dei Glicini e la Glicini Immobiliare delle storie del pezzo 2-bis: le storie 1 e 2 le creano e le tolgono, prima e
// dopo, senza toccare Via dei Tigli 14. I fatti del quaderno e le rappresentanze non si cancellano: solo qui, nel
// database di prova e dentro una transazione, i blocchi si sospendono per togliere quelli della prova. Le persone delle
// storie (Davide Russo, Giulia Neri, Andrea Conti) se ne vanno con i loro account.
export const VIA_DEI_GLICINI = "Via dei Glicini";
export const PIVA_DELLA_GLICINI = "01234565008";
export async function togliLaGlicini() {
  await database(async (db) => {
    const glicini = `select id from casa where via = '${VIA_DEI_GLICINI}'`;
    const societa = `select id from societa where partita_iva = '${PIVA_DELLA_GLICINI}'`;
    const persone = `select id from persona where (nome, cognome) in (('Davide', 'Russo'), ('Giulia', 'Neri'), ('Andrea', 'Conti'))`;
    // Dalla 3a la Glicini può avere l'incarico firmato da Andrea: prima delle sue rappresentanze.
    await togliGliIncarichi(db, glicini);
    await db.query("begin");
    await db.query("alter table fatto disable trigger quaderno_fisso");
    await db.query("alter table rappresentante disable trigger rappresentanza_conservata");
    await db.query(
      `delete from fatto where casa_id in (${glicini}) or societa_id in (${societa}) or persona_id in (${persone})
         or locazione_id in (select id from locazione where casa_id in (${glicini}))`,
    );
    // Dalla 3b l'adesione della Glicini, firmata da Andrea con la sua rappresentanza, e la sua informativa.
    await togliAdesioniEInformative(db, persone, societa);
    await db.query(`delete from rappresentante where societa_id in (${societa}) or persona_id in (${persone})`);
    await db.query("alter table rappresentante enable trigger rappresentanza_conservata");
    await db.query("alter table fatto enable trigger quaderno_fisso");
    await db.query("commit");
    await db.query(`delete from inquilino where locazione_id in (select id from locazione where casa_id in (${glicini})) or persona_id in (${persone})`);
    await db.query(`delete from locazione where casa_id in (${glicini})`);
    await db.query(`delete from proprieta where casa_id in (${glicini}) or persona_id in (${persone})`);
    await db.query(`delete from casa where via = '${VIA_DEI_GLICINI}'`);
    await db.query(`delete from societa where partita_iva = '${PIVA_DELLA_GLICINI}'`);
    // Dalla 3c l'account nasce al banco: con i codici di «Crea l'account» rimasti a metà.
    await db.query(`delete from creazione_di_account where persona_id in (${persone})`);
    await db.query(`delete from account where persona_id in (${persone})`);
    await db.query(`delete from persona where id in (${persone})`);
    await db.query("delete from sms_del_giorno; delete from limite_richieste; delete from limite_di_accesso; update account_di_lavoro set aperti_di_recente = null");
  });
}

// Tutto ciò che è arrivato al browser, dati nascosti compresi, tranne i nomi dei file del programma: li sceglie la costruzione
// dai nomi del codice («/assets/compenso-….js»), sono uguali per tutti e non dicono niente della casa.
export const laPaginaIntera = async (pagina: Page) => (await pagina.content()).replaceAll(/\/assets\/[\w.-]+\.(?:js|css)/g, "");
// Senza i numeri a caso, dove una cifra cercata può comparire da sé: gli identificativi e gli istanti al millesimo.
export const senzaNumeriACaso = (testo: string) =>
  testo.replaceAll(/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, "").replaceAll(/\b\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z/g, "");

// Come se nel documento ci fosse sempre l'importo: per le prove che guardano come le foto si preparano e partono. Il controllo vero ha le sue, in
// pezzo-7-e-il-file-giusto.spec.ts (sessione 7l).
export const conLImportoSempre = (pagina: Page) =>
  pagina.route("**/assets/leggi-il-documento-*.js", (strada) =>
    strada.fulfill({
      contentType: "text/javascript",
      body: `const letto = { cifre: { has: () => true }, leggibile: true };
        export const conIlLettore = (_, lavoro) => lavoro(() => Promise.resolve(letto));
        export const conIlPdf = (_, __, lavoro) => lavoro([{ testo: () => Promise.resolve(letto) }]);`,
    }),
  );

// Dove si sceglie la contabile in «Registra la consegna».
export const campoDellaContabile = (pagina: Page) => pagina.getByRole("region", { name: "Contabile del bonifico" }).locator("input[type=file]").first();
