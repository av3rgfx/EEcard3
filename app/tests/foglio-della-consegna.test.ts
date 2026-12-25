import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { CONSEGNA_A_DAVIDE, CONSEGNA_A_MARTA, CONSEGNA_CON_BONIFICO, CONSEGNA_CONFERMATA, CONSEGNE_DI_PROVA } from "../prova/ricevute";
import type { FileDellaRicevuta } from "../src/lavoro/ricevuta";
import { inParole, type DatiDellaConsegna } from "../src/lavoro/ricevuta-della-consegna";
import { COMUNI, TYPST } from "../src/typst.server";

// Che cosa c'è davvero scritto sul foglio della consegna, pagina per pagina (pezzo 6, sessione 6c; DESIGN.md, «Campi della
// ricevuta della consegna»). Il file si salva una volta e non si rifà: se dal modello sparisse la firma o la cifra in lettere,
// nessuno se ne accorgerebbe da veraPDF, che guarda il formato. Il testo lo dice Typst: ogni pezzo con la pagina dov'è.

const LEGGE = `#show text: t => [#context [#metadata((here().page(), t.text))<letto>]#t]
#include "/ricevute/consegna.typ"`;
function pagine(dati: DatiDellaConsegna, uso: FileDellaRicevuta): string[] {
  const { stdout, status } = spawnSync(
    process.env.CONNETTO_TYPST ?? path.resolve(TYPST.programma),
    // Gli stessi caratteri dell'app; la radice è quella dell'app, perché qui il modello è incluso.
    ["query", "--root", ".", ...COMUNI.slice(3).filter((o, n, tutte) => o !== "--jobs" && tutte[n - 1] !== "--jobs"), "--input", `dati=${JSON.stringify(inParole(dati, uso))}`, "--field", "value", "-", "<letto>"],
    { input: LEGGE, encoding: "utf8" },
  );
  if (status !== 0) throw new Error("Typst non ha letto il foglio");
  const fogli: string[] = [];
  for (const [pagina, testo] of JSON.parse(stdout) as [number, string][]) fogli[pagina - 1] = `${fogli[pagina - 1] ?? ""} ${testo}`;
  return fogli.map((f) => f.replace(/\s+/g, " "));
}
const DA_FIRMARE = ["Consegnato", "Per ricevuta", "La firma vale come conferma della consegna.", "Posto del testo legale · in attesa del parere legale", "Bollo?", "in attesa del parere fiscale", "Registrata da"];

describe("il foglio della consegna", () => {
  test("due copie uguali, una pagina l'una: chi ritira, il conto, la cifra in lettere, le firme e ciò che manca", () => {
    const [una = "", altra = "", ...altre] = pagine(CONSEGNA_A_DAVIDE, "foglio");
    expect(altre).toEqual([]);
    expect(una).toContain("Copia per chi ritira");
    expect(altra).toContain("Copia per l'agenzia");
    for (const copia of [una, altra]) {
      for (const cosa of [
        ...DA_FIRMARE,
        "ragione sociale da inserire",
        "partita IVA da inserire",
        "sede da inserire",
        ...inParole(CONSEGNA_A_DAVIDE, "foglio").correzioni,
        inParole(CONSEGNA_A_DAVIDE, "foglio").consegnato,
        inParole(CONSEGNA_A_DAVIDE, "foglio").inLettere,
        ...inParole(CONSEGNA_A_DAVIDE, "foglio").firme.map((f) => f.nome),
      ])
        expect(copia).toContain(cosa.replace(/\s+/g, " "));
      expect(copia).toMatch(/pagina 1 di 1/);
    }
    expect(una.replaceAll("Copia per chi ritira", "")).toBe(altra.replaceAll("Copia per l'agenzia", ""));
  });

  test("il PDF da scaricare: chi l'ha registrata, dov'è l'originale, e nessuna riga da firmare", () => {
    const [pdf = "", ...altre] = pagine(CONSEGNA_A_MARTA, "pdf");
    expect(altre).toEqual([]);
    for (const cosa of ["Consegna registrata da Sara Bianchi", "L'originale è il foglio firmato", "Bollo? · in attesa del parere fiscale", "Posto del testo legale"]) expect(pdf).toContain(cosa);
    expect(pdf).not.toMatch(/Per ricevuta|Copia per/);
  });

  // Con un bonifico (sessione 6e): una copia, nessuna riga da firmare, e la conferma al suo posto.
  test("con un bonifico: come si conferma sul foglio, a che punto è nel PDF", () => {
    const scritto = (dati: DatiDellaConsegna, uso: FileDellaRicevuta) => {
      const fogli = pagine(dati, uso);
      expect(fogli).toHaveLength(1);
      expect(fogli[0]).not.toMatch(/Per ricevuta|Copia per|La firma vale|foglio firmato/);
      for (const cosa of ["Bonifico di", "Bollo?", "Posto del testo legale"]) expect(fogli[0]).toContain(cosa);
      return fogli[0] ?? "";
    };
    expect(scritto(CONSEGNA_CON_BONIFICO, "foglio")).toMatch(/Conferma della proprietaria Marta Ferri conferma in Connetto con «Ricevuto», quando il bonifico è arrivato\./);
    expect(scritto(CONSEGNA_CON_BONIFICO, "pdf")).toMatch(/Consegna inviata, in attesa del «Ricevuto» di Marta Ferri\. .*La contabile del bonifico è in Connetto\./);
    expect(scritto(CONSEGNA_CONFERMATA, "confermata")).toContain("Consegna confermata da Marta Ferri il 16 gennaio 2027 con «Ricevuto».");
  });

  // Otto mesi, uno in parte: tabella, cifra e firme arrivano in fondo alla pagina.
  const mese = CONSEGNA_A_MARTA.mesi[0];
  const mesi = (quanti: number, inParte = 0) => ({
    ...CONSEGNA_A_MARTA,
    mesi: Array.from({ length: quanti }, (_, n) => (mese ? { ...mese, mese: `2026-${String(n + 1).padStart(2, "0")}-01`, dovuto: mese.dovuto + (n < inParte ? 1 : 0) } : [])).flat(),
  });
  test.each([
    ...Object.entries(CONSEGNE_DI_PROVA).filter(([, dati]) => dati.mezzo === "contanti"),
    ...Array.from({ length: 12 }, (_, n) => [`${String(n + 1)} mesi`, mesi(n + 1)] as const),
    ...Array.from({ length: 12 }, (_, n) => [`${String(n + 1)} mesi, uno in parte`, mesi(n + 1, 1)] as const),
    ["7 mesi, tre in parte", mesi(7, 3)] as const,
  ])("%s: la cifra, le firme e chi l'ha registrata sono sulla stessa pagina", (_, dati) => {
    const fogli = pagine(dati, "foglio");
    const firmate = fogli.filter((f) => f.includes("Per ricevuta"));
    expect(firmate).toHaveLength(2);
    for (const f of firmate) for (const cosa of DA_FIRMARE) expect(f).toContain(cosa);
    // Nessun foglio in più con una riga sola: ogni pagina ha i mesi o le firme.
    for (const f of fogli) expect(f).toMatch(/Per ricevuta|Ricevuta del canone/);
  });
});
