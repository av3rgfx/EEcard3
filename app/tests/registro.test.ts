import { DrizzleQueryError } from "drizzle-orm";
import { UNSAFE_ErrorResponseImpl as ErrorResponseImpl } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handleError } from "../src/entry.server.tsx";

// Il registro del server con un errore (ARCHITECTURE.md, «Registri»: solo identificativi e il tipo di evento). Punto
// aperto dalla sessione 2a, chiuso nella 2d: senza un handleError React Router scrive l'errore intero, e quello di
// Drizzle porta la richiesta e i suoi parametri (il testo cercato, un'email, un nome); quello di PostgreSQL il dettaglio
// con i valori. Scalingo tiene i registri un anno.

afterEach(() => {
  vi.restoreAllMocks();
});

function scritto(errore: unknown, richiesta: Request) {
  const righe: string[] = [];
  vi.spyOn(console, "error").mockImplementation((...parti: unknown[]) => {
    righe.push(parti.map((p) => (typeof p === "string" ? p : JSON.stringify(p))).join(" "));
  });
  handleError(errore, { request: richiesta, params: {}, context: undefined as never });
  return righe.join("\n");
}

const doppio = () =>
  Object.assign(new Error('duplicate key value violates unique constraint "account_email_unico"'), {
    name: "error",
    code: "23505",
    severity: "ERROR",
    constraint: "account_email_unico",
    table: "account",
    detail: "Key (email)=(marta.ferri@esempio.it) already exists.",
  });

describe("registro del server con un errore", () => {
  it("un errore del database: niente richiesta, parametri, messaggio o dettaglio, sì il tipo, il codice e il vincolo", () => {
    const errore = new DrizzleQueryError(
      'select "id" from "persona" where "email" = $1 and "nome" = $2',
      ["marta.ferri@esempio.it", "Marta\n    at Ferri (segreto)"],
      doppio(),
    );
    const riga = scritto(errore, new Request("http://127.0.0.1/lavoro/cerca?q=marta.ferri%40esempio.it", { method: "POST" }));
    expect(riga).not.toMatch(/marta|ferri|esempio|segreto|Key \(|select|params/i);
    expect(riga).toContain("POST /lavoro/cerca");
    expect(riga).toContain("DrizzleQueryError");
    expect(riga).toContain("23505");
    expect(riga).toContain("account_email_unico");
    // Dove è successo: le righe della pila, senza il messaggio.
    expect(riga).toMatch(/at .*registro\.test\.ts/);
  });

  it("il database che non risponde: il codice della connessione, nient'altro", () => {
    const giu = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), { code: "ECONNREFUSED" });
    const riga = scritto(new DrizzleQueryError('delete from "verifica" where "email" = $1', ["luca.benassi@esempio.it"], giu), new Request("http://127.0.0.1/entra"));
    expect(riga).not.toMatch(/luca|esempio|verifica|127\.0\.0\.1:5432/);
    expect(riga).toContain("GET /entra");
    expect(riga).toContain("ECONNREFUSED");
  });

  it("un errore qualsiasi: il tipo e dove, mai il messaggio", () => {
    const riga = scritto(new TypeError("Cannot read properties of anna.galli@esempio.it"), new Request("http://127.0.0.1/casa"));
    expect(riga).not.toContain("anna.galli");
    expect(riga).toContain("TypeError");
    expect(riga).toContain("GET /casa");
  });

  it("una pagina che non c'è (4xx) non è un guasto: niente riga, basta quella di morgan", () => {
    const nonCe = new ErrorResponseImpl(404, "Not Found", null, true);
    expect(scritto(nonCe, new Request("http://127.0.0.1/lavoro/marta.ferri@esempio.it"))).toBe("");
  });

  it("una richiesta interrotta da chi chiede non si scrive", () => {
    const fermata = new AbortController();
    fermata.abort();
    expect(scritto(new Error("x"), new Request("http://127.0.0.1/casa", { signal: fermata.signal }))).toBe("");
  });
});
