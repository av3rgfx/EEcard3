import type pg from "pg";
import { expect } from "vitest";
import { creaAccesso } from "../src/accesso/auth.server";
import { chiediCodice, entra } from "../src/accesso/entrata.server";
import type { Database } from "../src/db.server";
import { messaggiFinti } from "../src/messaggi.server";

// Le pagine dei clienti aperte come da un dispositivo vero: si entra con il codice, poi si guarda che cosa risponde ogni
// pagina e tutto ciò che manda al browser. DATABASE_URL deve già dire il database della prova.
const ORIGINE = "http://localhost:5173";
type Argomenti = { request: Request; params: Record<string, string>; context: unknown };
type Pagina = { loader: (a: Argomenti) => Promise<unknown>; action?: (a: Argomenti) => Promise<unknown> };
// «invia»: i campi di un modulo, da un sito; «file»: un file che parte da solo (sessione 7h); senza, la pagina si apre.
type Come = { invia?: Record<string, string>; file?: ReadableStream<Uint8Array>; peso?: number | null; metodo?: "HEAD"; origine?: string };
export type RispostaDellaPagina<Dati> = { stato: number; verso: string | null; dati: Dati; testo: string; cache?: string | null };

export async function iDispositivi<Dati>({ db, pool }: { db: Database; pool: pg.Pool }) {
  const accesso = creaAccesso(db);
  const casa = (await import("../src/routes/casa")) as unknown as Pagina;
  const casaDaVicino = (await import("../src/routes/casa-da-vicino")) as unknown as Pagina;
  const cosaVedi = (await import("../src/routes/cosa-vedi")) as unknown as Pagina;
  const ricevute = (await import("../src/routes/ricevute")) as unknown as Pagina;
  const ricevuta = (await import("../src/routes/ricevuta")) as unknown as Pagina;
  const file = (await import("../src/routes/ricevuta-file")) as unknown as Pagina;
  const contabile = (await import("../src/routes/contabile-file")) as unknown as Pagina;
  const mandaLaContabile = (await import("../src/routes/contabile")) as unknown as Pagina;
  const contabileCheParte = (await import("../src/routes/contabile-che-parte")) as unknown as Pagina;
  const fotoDellaContabile = (await import("../src/routes/contabile-foto")) as unknown as Pagina;
  const contabileDiChiAbita = (await import("../src/routes/contabile-di-chi-abita-file")) as unknown as Pagina;
  const PAGINE: [RegExp, Pagina][] = [
    [/^\/contabili\/(?<contabile>[^/]+)\/contabile\.pdf$/, contabileDiChiAbita],
    [/^\/casa\/(?<casa>[^/]+)\/contabile$/, mandaLaContabile],
    [/^\/casa\/(?<casa>[^/]+)\/contabile\/file$/, contabileCheParte],
    [/^\/casa\/(?<casa>[^/]+)\/contabile\/foto$/, fotoDellaContabile],
    [/^\/ricevute\/(?<ricevuta>[^/]+)\/contabile\.pdf$/, contabile],
    [/^\/casa$/, casa],
    [/^\/casa\/(?<casa>[^/]+)$/, casaDaVicino],
    [/^\/cosa-vedi(?:\/(?<casa>[^/]+))?$/, cosaVedi],
    [/^\/ricevute$/, ricevute],
    [/^\/ricevute\/(?<ricevuta>[^/]+)$/, ricevuta],
    [/^\/ricevute\/(?<ricevuta>[^/]+)\/ricevuta\.pdf$/, file],
  ];

  return async function dispositivo(email: string) {
    await pool.query("delete from limite_di_accesso; delete from limite_richieste");
    const domanda = new Request(`${ORIGINE}/entra`, { method: "POST", headers: { origin: ORIGINE, "user-agent": "Prova" } });
    expect((await chiediCodice(accesso, domanda, email)).esito).toBe("inviato");
    const codice = /\b(\d{6})\b/.exec(messaggiFinti().findLast((m) => m.a === email && m.tipo === "codice")?.testo ?? "")?.[1] ?? "";
    const esito = await entra(accesso, domanda, email, codice);
    if (esito.esito !== "entrato") throw new Error(`${email}: ${esito.esito}`);
    const cookie = esito.intestazioni.getSetCookie().map((c) => c.split(";")[0] ?? "").join("; ");
    // «/casa», «/casa/<id>», «/ricevute/<id>/ricevuta.pdf»…: che cosa risponde la pagina a questo dispositivo.
    return async (indirizzo: string, { invia, file, peso, metodo, origine = ORIGINE }: Come = {}): Promise<RispostaDellaPagina<Dati>> => {
      const percorso = new URL(indirizzo, ORIGINE).pathname;
      const [forma, pagina] = PAGINE.find(([f]) => f.test(percorso)) ?? [];
      if (!forma || !pagina) throw new Error(`manca la pagina ${indirizzo}`);
      const params = Object.entries(forma.exec(percorso)?.groups ?? {}).flatMap(([nome, valore]) =>
        (valore as string | undefined) === undefined ? [] : [[nome, decodeURIComponent(valore)] as const],
      );
      try {
        const fai = invia || file ? pagina.action : pagina.loader;
        if (!fai) throw new Error(`${indirizzo} non riceve moduli`);
        const modulo = { method: "POST", headers: { cookie, origin: origine } };
        const domandaDellaPagina = file
          ? { ...modulo, headers: { ...modulo.headers, "content-type": "application/pdf", ...(typeof peso === "number" && { "content-length": String(peso) }), ...(peso === null && { "transfer-encoding": "chunked" }) }, body: file, duplex: "half" }
          : invia
            ? { ...modulo, body: new URLSearchParams(invia) }
            : { method: metodo ?? "GET", headers: { cookie } };
        const tornato = await fai({ request: new Request(`${ORIGINE}${indirizzo}`, domandaDellaPagina), params: Object.fromEntries(params), context: {} });
        // Un file, o la risposta a un file: è già tutta la risposta.
        if (tornato instanceof Response) {
          const json = tornato.headers.get("content-type")?.startsWith("application/json");
          const testo = Buffer.from(await tornato.clone().arrayBuffer()).toString(json ? "utf8" : "latin1");
          return { stato: tornato.status, verso: null, dati: (json ? JSON.parse(testo) : tornato) as Dati, testo, cache: tornato.headers.get("cache-control") };
        }
        const dati = (tornato as { type?: string }).type === "DataWithResponseInit" ? (tornato as { data: unknown }).data : tornato;
        return { stato: (tornato as { init?: ResponseInit | null }).init?.status ?? 200, verso: null, dati: dati as Dati, testo: JSON.stringify(dati) };
      } catch (lanciato) {
        if (!(lanciato instanceof Response)) throw lanciato;
        return { stato: lanciato.status, verso: lanciato.headers.get("location"), dati: {} as Dati, testo: await lanciato.text() };
      }
    };
  };
}
