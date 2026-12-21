import { beforeAll, describe, expect, test } from "vitest";
import { pagineDa, pagineSenzaGuardiano, problemiDellaPagina, type Pagina } from "../prova/guardiano-pagine";
import { PAGINE_APERTE } from "../src/guardiano/guardiano.server";

// La prima rete del guardiano: nessuna pagina senza guardiano (ARCHITECTURE.md, «Dati e permessi», «Guardiano» e
// «Da provare all'inizio della costruzione»; prova/guardiano-pagine.ts dice cosa vuol dire «passare»).

let pagine: Pagina[];
beforeAll(async () => {
  // Anche le pagine della costruzione di prova (la pagina dei codici).
  process.env.CONNETTO_PROVA = "1";
  const elenco = (await import("../src/routes")).default;
  pagine = pagineDa(elenco);
});

describe("ogni pagina passa dal guardiano", () => {
  test("ogni pagina dell'elenco chiede al guardiano, o è fra quelle aperte con il suo perché", () => {
    expect(pagineSenzaGuardiano(pagine, PAGINE_APERTE, new URL("../src/", import.meta.url))).toEqual([]);
  });

  test("le pagine aperte esistono e hanno ciascuna il suo perché", () => {
    const percorsi = pagine.map((p) => p.percorso);
    for (const [percorso, perche] of Object.entries(PAGINE_APERTE)) {
      expect(percorsi, percorso).toContain(percorso);
      expect(perche.length, percorso).toBeGreaterThan(20);
    }
  });

  test("solo l'accesso, il collegamento «manca un passo», la pagina iniziale, «salute» e quella dei codici della prova sono aperte", () => {
    expect(Object.keys(PAGINE_APERTE).sort()).toEqual(["/", "/entra", "/lavoro/entra", "/passo", "/prova/codici", "/salute"]);
  });
});

describe("il controllo diventa rosso per una pagina che non passa dal guardiano", () => {
  const conGuardiano = 'import { cliente, lavoro } from "../guardiano/guardiano.server.ts";\n';

  test("una pagina che chiede al guardiano passa", () => {
    expect(
      problemiDellaPagina(`${conGuardiano}
        export async function loader({ request }) { const { chi } = await cliente(request); return { chi }; }
        export async function action({ request }) {
          if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
          const { chi } = await lavoro(request);
          const modulo = await request.formData();
          return null;
        }`),
    ).toEqual([]);
    expect(
      problemiDellaPagina(`import * as guardiano from "../guardiano/guardiano.server.ts";
        export const loader = async ({ request }) => { await guardiano.cliente(request); return null; };`),
    ).toEqual([]);
  });

  test.each([
    ["senza guardiano", `export async function loader() { return { case: await tutteLeCase() }; }`],
    ["che legge il modulo prima del guardiano", `${conGuardiano}export async function action({ request }) { const m = await request.formData(); await lavoro(request); }`],
    ["che legge il database prima del guardiano", `${conGuardiano}export async function loader({ request }) { await db.select(); await cliente(request); }`],
    ["con una funzione che non aspetta niente", `${conGuardiano}export function loader() { return { tutto: true }; }`],
    ["che importa il collegamento al database", `${conGuardiano}import { accesso } from "../servizi.server.ts";\nexport async function loader({ request }) { await cliente(request); }`],
    ["che importa le tabelle", `${conGuardiano}import { persona } from "../db/schema.ts";\nexport async function loader({ request }) { await cliente(request); }`],
    ["che prende il loader da un altro file", `export { loader } from "./altra.tsx";`],
    ["con il guardiano solo nel loader", `${conGuardiano}export async function loader({ request }) { await cliente(request); }\nexport async function action() { await salva(); }`],
    ["con un nome solo uguale a quello del guardiano", `import { cliente } from "./altro.ts";\nexport async function loader({ request }) { await cliente(request); }`],
  ])("una pagina %s", (_come, testo) => {
    expect(problemiDellaPagina(testo).length).toBeGreaterThan(0);
  });
});
