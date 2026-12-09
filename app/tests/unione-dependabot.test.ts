import { describe, expect, test } from "vitest";
import { decidi, leggiAggiornamenti, type Decisione, type Proposta } from "../../.github/scripts/unione-dependabot.ts";

// Regola delle proposte di Dependabot (ARCHITECTURE.md, «Verifica operativa», «Aggiornamenti»):
// entrano da sole solo le versioni piccole e medie, mai le grandi né le librerie «0.x»,
// e solo se la proposta è davvero di Dependabot e cambia soltanto le librerie dell'app.

function messaggio(voci: { nome: string; versione: string; tipo: string }[]): string {
  const righe = voci.flatMap((v) => [
    `- dependency-name: ${v.nome.startsWith("@") ? `"${v.nome}"` : v.nome}`,
    `  dependency-version: ${v.versione}`,
    "  dependency-type: direct:production",
    `  update-type: version-update:semver-${v.tipo}`,
    "  dependency-group: settimana",
  ]);
  return [
    "Bump the settimana group in /app with 2 updates",
    "",
    "Updates `react` from 19.3.1 to 19.4.0",
    "",
    "---",
    "updated-dependencies:",
    ...righe,
    "...",
    "",
    "Signed-off-by: dependabot[bot] <support@github.com>",
  ].join("\n");
}

function motivo(esito: Decisione): string {
  return esito.unisci ? "" : esito.motivo;
}

function proposta(cambi: Partial<Proposta> = {}): Proposta {
  return {
    autore: "dependabot[bot]",
    repository: "av3rgfx/EEcard3",
    repositoryTesta: "av3rgfx/EEcard3",
    ramoBase: "main",
    aperta: true,
    commit: [
      {
        autore: "dependabot[bot]",
        verificato: true,
        messaggio: messaggio([
          { nome: "react", versione: "19.4.0", tipo: "minor" },
          { nome: "@types/react", versione: "19.3.4", tipo: "patch" },
        ]),
      },
    ],
    file: ["app/package.json", "app/package-lock.json"],
    ...cambi,
  };
}

// Il messaggio vero della proposta #110 (9/12/2026): due versioni grandi.
const messaggio110 = `Bump the settimana group in /app with 2 updates

Bumps the settimana group in /app with 2 updates: [@types/node](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/HEAD/types/node) and [typescript](https://github.com/microsoft/TypeScript).


Updates \`@types/node\` from 22.20.7 to 26.6.11
- [Release notes](https://github.com/DefinitelyTyped/DefinitelyTyped/releases)

Updates \`typescript\` from 6.0.3 to 7.0.2
- [Release notes](https://github.com/microsoft/TypeScript/releases)

---
updated-dependencies:
- dependency-name: "@types/node"
  dependency-version: 26.6.11
  dependency-type: direct:development
  update-type: version-update:semver-major
  dependency-group: settimana
- dependency-name: typescript
  dependency-version: 7.0.2
  dependency-type: direct:development
  update-type: version-update:semver-major
  dependency-group: settimana
...

Signed-off-by: dependabot[bot] <support@github.com>`;

describe("lettura delle versioni dal messaggio di Dependabot", () => {
  test("legge nome, versione e tipo di ogni libreria", () => {
    expect(leggiAggiornamenti(messaggio110)).toEqual([
      { nome: "@types/node", versione: "26.6.11", tipo: "version-update:semver-major" },
      { nome: "typescript", versione: "7.0.2", tipo: "version-update:semver-major" },
    ]);
  });

  test("senza il blocco delle versioni non legge niente", () => {
    expect(leggiAggiornamenti("Bump react from 19.3.1 to 19.4.0")).toBeNull();
  });

  test("una riga che non conosce rende illeggibile tutto il blocco", () => {
    const strano = messaggio([{ nome: "react", versione: "19.4.0", tipo: "minor" }]).replace(
      "  dependency-group: settimana",
      "  dependency-group: settimana\nrighe: strane",
    );
    expect(leggiAggiornamenti(strano)).toBeNull();
  });

  test("una libreria senza il tipo di aggiornamento rende illeggibile il blocco", () => {
    const senzaTipo = messaggio([{ nome: "react", versione: "19.4.0", tipo: "minor" }]).replace(
      "  update-type: version-update:semver-minor\n",
      "",
    );
    expect(leggiAggiornamenti(senzaTipo)).toBeNull();
  });
});

describe("quali proposte entrano da sole", () => {
  test("versioni piccole e medie delle librerie dell'app: entra da sola", () => {
    expect(decidi(proposta())).toEqual({ unisci: true });
  });

  test("una correzione di sicurezza piccola, da sola: entra da sola", () => {
    const commit = [
      {
        autore: "dependabot[bot]",
        verificato: true,
        messaggio: messaggio([{ nome: "isbot", versione: "5.2.6", tipo: "patch" }]),
      },
    ];
    expect(decidi(proposta({ commit }))).toEqual({ unisci: true });
  });

  test("la proposta #110 con TypeScript 7 e @types/node 26 aspetta", () => {
    const commit = [{ autore: "dependabot[bot]", verificato: true, messaggio: messaggio110 }];
    const esito = decidi(proposta({ commit }));
    expect(esito.unisci).toBe(false);
    expect(motivo(esito)).toContain("versione grande");
  });

  test("basta una versione grande nel gruppo per far aspettare tutto", () => {
    const commit = [
      {
        autore: "dependabot[bot]",
        verificato: true,
        messaggio: messaggio([
          { nome: "react", versione: "19.4.0", tipo: "minor" },
          { nome: "vite", versione: "9.0.0", tipo: "major" },
        ]),
      },
    ];
    expect(decidi(proposta({ commit })).unisci).toBe(false);
  });

  test.each([
    ["media", "0.46.0", "minor"],
    ["piccola", "0.45.5", "patch"],
  ])("Drizzle «0.x», versione %s: aspetta", (_nome, versione, tipo) => {
    const commit = [
      {
        autore: "dependabot[bot]",
        verificato: true,
        messaggio: messaggio([{ nome: "drizzle-orm", versione, tipo }]),
      },
    ];
    const esito = decidi(proposta({ commit }));
    expect(esito.unisci).toBe(false);
    expect(motivo(esito)).toContain("0.x");
  });

  test("una versione scritta in un modo che non conosce: aspetta", () => {
    const commit = [
      {
        autore: "dependabot[bot]",
        verificato: true,
        messaggio: messaggio([{ nome: "react", versione: "latest", tipo: "minor" }]),
      },
    ];
    expect(decidi(proposta({ commit })).unisci).toBe(false);
  });

  test("proposta aperta da una persona, anche con il titolo di Dependabot: aspetta", () => {
    expect(decidi(proposta({ autore: "qualcuno" })).unisci).toBe(false);
  });

  test("proposta da una copia del repository: aspetta", () => {
    expect(decidi(proposta({ repositoryTesta: "qualcuno/EEcard3" })).unisci).toBe(false);
    expect(decidi(proposta({ repositoryTesta: null })).unisci).toBe(false);
  });

  test("un commit aggiunto da una persona: aspetta", () => {
    const base = proposta();
    const commit = [...base.commit, { autore: "qualcuno", verificato: true, messaggio: "ritocco" }];
    expect(decidi(proposta({ commit })).unisci).toBe(false);
  });

  test("un commit di Dependabot senza la firma verificata: aspetta", () => {
    const commit = proposta().commit.map((c) => ({ ...c, verificato: false }));
    expect(decidi(proposta({ commit })).unisci).toBe(false);
  });

  test("nessun commit: aspetta", () => {
    expect(decidi(proposta({ commit: [] })).unisci).toBe(false);
  });

  test("cambia un file dei controlli (le azioni di GitHub): aspetta", () => {
    const esito = decidi(proposta({ file: ["app/package.json", ".github/workflows/controlli.yml"] }));
    expect(esito.unisci).toBe(false);
    expect(motivo(esito)).toContain(".github/workflows/controlli.yml");
  });

  test("nessun file cambiato: aspetta", () => {
    expect(decidi(proposta({ file: [] })).unisci).toBe(false);
  });

  test("verso un ramo che non è quello principale: aspetta", () => {
    expect(decidi(proposta({ ramoBase: "prova" })).unisci).toBe(false);
  });

  test("proposta già chiusa: aspetta", () => {
    expect(decidi(proposta({ aperta: false })).unisci).toBe(false);
  });

  test("messaggio senza il blocco delle versioni: aspetta", () => {
    const commit = [{ autore: "dependabot[bot]", verificato: true, messaggio: "Bump react from 19.3.1 to 19.4.0" }];
    expect(decidi(proposta({ commit })).unisci).toBe(false);
  });
});
