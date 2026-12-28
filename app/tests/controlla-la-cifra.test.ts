import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { controllaLaCifra, QUANTO_SI_ASPETTA_MS, type DaLeggere, type GiaLetti, type Strumenti } from "../src/lavoro/controlla-la-cifra.ts";
import { daTsv, type Letto } from "../src/lavoro/leggi-il-documento.ts";

// «È il file giusto?» senza il browser (pezzo 7, sessione 7l): in che ordine si legge, quando si smette, e che cosa si dice. Gli strumenti veri li
// provano le prove nel browser.
const letto = (leggibile: boolean, ...cifre: number[]): Letto => ({ cifre: new Set(cifre), leggibile });
const immagine = (nome: string) => new Blob([nome]);
const mai = () => new Promise<never>(() => undefined);

// Uno strumento finto: che cosa si legge di ogni immagine, com'è e contando le ombre; di un PDF, il testo di ogni pagina, o null.
function finti(foto: Record<string, [Letto, Letto]> = {}, pdf: (Letto | null)[] = []) {
  const fatto: string[] = [];
  const strumenti: Strumenti = {
    async conIlLettore(_segnale, lavoro) {
      fatto.push("lettore");
      return lavoro(async (blob, ombre) => {
        const nome = await blob.text();
        fatto.push(`${nome}${ombre ? " ombre" : ""}`);
        return foto[nome]?.[ombre ? 1 : 0] ?? letto(false);
      });
    },
    conIlPdf: (_file, _segnale, lavoro) => lavoro(pdf.map((testo, n) => ({ testo: () => (fatto.push(`testo ${String(n + 1)}`), Promise.resolve(testo)), immagine: () => Promise.resolve(immagine(`pagina ${String(n + 1)}`)) }))),
  };
  return { fatto, strumenti: () => Promise.resolve(strumenti) };
}
const prova = (cosa: DaLeggere, f: ReturnType<typeof finti>, attese = [127_500], gia: GiaLetti = new WeakMap(), segnale = new AbortController().signal) => controllaLaCifra(cosa, attese, gia, f.strumenti, segnale);
const NIENTE = letto(false);

describe("le foto", () => {
  test("ci si ferma alla prima pagina che ha la cifra", async () => {
    const f = finti({ a: [letto(true, 5), NIENTE], b: [letto(true, 5, 127_500), NIENTE], c: [NIENTE, NIENTE] });
    expect(await prova({ tipo: "foto", pagine: ["a", "b", "c"].map(immagine) }, f)).toEqual({ esito: "trovata", cifra: 127_500 });
    expect(f.fatto).toEqual(["lettore", "a", "b"]);
  });

  test("se non c'è in nessuna si guarda una seconda volta contando le ombre, e mai una terza", async () => {
    const f = finti({ a: [NIENTE, letto(true, 127_500)], b: [NIENTE, NIENTE] });
    expect(await prova({ tipo: "foto", pagine: ["a", "b"].map(immagine) }, f)).toEqual({ esito: "trovata", cifra: 127_500 });
    expect(f.fatto).toEqual(["lettore", "a", "b", "a ombre"]);
    const g = finti({ a: [letto(true, 6_240), NIENTE] });
    expect(await prova({ tipo: "foto", pagine: [immagine("a")] }, g)).toEqual({ esito: "manca" });
    expect(g.fatto).toEqual(["lettore", "a", "a ombre"]);
  });

  test("«non si legge» solo se non si legge nessuna pagina", async () => {
    expect(await prova({ tipo: "foto", pagine: ["a", "b"].map(immagine) }, finti())).toEqual({ esito: "non-si-legge" });
    expect(await prova({ tipo: "foto", pagine: ["a", "b"].map(immagine) }, finti({ b: [NIENTE, letto(true, 1)] }))).toEqual({ esito: "manca" });
  });

  test("se cambiano i mesi si confronta di nuovo senza rileggere; un'altra immagine si legge", async () => {
    const gia: GiaLetti = new WeakMap();
    const [a, b] = [immagine("a"), immagine("b")];
    const f = finti({ a: [letto(true, 127_500), letto(true)], b: [letto(true, 255_000), letto(true)] });
    expect(await prova({ tipo: "foto", pagine: [a, b] }, f, [127_500], gia)).toEqual({ esito: "trovata", cifra: 127_500 });
    expect(await prova({ tipo: "foto", pagine: [a] }, f, [255_000], gia)).toEqual({ esito: "manca" });
    // Della prima si era letto solo com'è: si legge ciò che manca.
    expect(f.fatto).toEqual(["lettore", "a", "lettore", "a ombre"]);
    expect(await prova({ tipo: "foto", pagine: [a] }, f, [255_000], gia)).toEqual({ esito: "manca" });
    expect(await prova({ tipo: "foto", pagine: [a] }, f, [1, 127_500], gia)).toEqual({ esito: "trovata", cifra: 127_500 });
    expect(f.fatto).toHaveLength(4);
    expect(await prova({ tipo: "foto", pagine: [a, b] }, f, [255_000], gia)).toEqual({ esito: "trovata", cifra: 255_000 });
    expect(f.fatto.slice(4)).toEqual(["lettore", "b"]);
  });
});

describe("i PDF", () => {
  const file = immagine("pdf");
  test("con il testo, lo strumento delle foto non parte", async () => {
    const f = finti({}, [letto(true, 150), letto(true, 127_500), letto(true)]);
    expect(await prova({ tipo: "pdf", file }, f)).toEqual({ esito: "trovata", cifra: 127_500 });
    expect(f.fatto).toEqual(["testo 1", "testo 2"]);
    const g = finti({}, [letto(true, 150)]);
    expect(await prova({ tipo: "pdf", file }, g)).toEqual({ esito: "manca" });
    expect(g.fatto).toEqual(["testo 1"]);
  });

  test("di sole immagini, si leggono come foto; solo le pagine senza testo, e solo se la cifra non era nelle altre", async () => {
    const f = finti({ "pagina 2": [letto(true, 127_500), NIENTE] }, [letto(true, 150), null]);
    expect(await prova({ tipo: "pdf", file }, f)).toEqual({ esito: "trovata", cifra: 127_500 });
    expect(f.fatto).toEqual(["testo 1", "testo 2", "lettore", "pagina 2"]);
    expect(await prova({ tipo: "pdf", file }, finti({}, [null]))).toEqual({ esito: "non-si-legge" });
    const g = finti({}, [null, letto(true, 127_500)]);
    expect(await prova({ tipo: "pdf", file }, g)).toEqual({ esito: "trovata", cifra: 127_500 });
    expect(g.fatto).not.toContain("lettore");
  });

  test("non più delle venti pagine che il server prende", async () => {
    const f = finti({}, Array.from({ length: 300 }, () => letto(true)));
    expect(await prova({ tipo: "pdf", file }, f)).toEqual({ esito: "manca" });
    expect(f.fatto).toHaveLength(20);
  });
});

describe("il controllo che non parte", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const foto: DaLeggere = { tipo: "foto", pagine: [immagine("a")] };
  const conSegnali = (cosa: Partial<Strumenti>) => () => Promise.resolve({ ...cosa } as Strumenti);

  test("uno strumento che si rompe, o che non arriva", async () => {
    for (const strumenti of [() => Promise.reject(new Error("rete")), conSegnali({ conIlLettore: () => Promise.reject(new Error("memoria")) })]) expect(await controllaLaCifra(foto, [1], new WeakMap(), strumenti, new AbortController().signal)).toEqual({ esito: "non-parte" });
  });

  test("un PDF che il server rifiuta, con la password o scaricato a metà: non c'è niente da controllare, e lo dice lui", async () => {
    const conErrore = (name: string) => conSegnali({ conIlPdf: () => Promise.reject(Object.assign(new Error("no"), { name })) });
    const [INTERO, A_META] = ["%PDF-1.7 rovinato dentro\n%%EOF\n", "%PDF-1.7 scaricato a met"];
    // Rovinato dentro ma intero il server lo prende: che l'importo non è controllato va detto.
    for (const [nome, dentro, esito] of [
      ["PasswordException", INTERO, "non-si-apre"], ["InvalidPDFException", A_META, "non-si-apre"], ["InvalidPDFException", INTERO, "non-parte"],
      ["UnknownErrorException", A_META, "non-parte"], ["Error", A_META, "non-parte"],
    ] as const)
      expect([nome, dentro, await controllaLaCifra({ tipo: "pdf", file: new Blob([dentro]) }, [1], new WeakMap(), conErrore(nome), new AbortController().signal)]).toEqual([nome, dentro, { esito }]);
  });

  test("uno che non risponde mai: dopo il tempo massimo si smette, e gli si dice di chiudere", async () => {
    let suo: AbortSignal | undefined;
    for (const strumenti of [mai, conSegnali({ conIlLettore: (segnale) => ((suo = segnale), mai()) })]) {
      let esito: unknown = "ancora niente";
      void controllaLaCifra(foto, [1], new WeakMap(), strumenti, new AbortController().signal).then((e) => (esito = e));
      await vi.advanceTimersByTimeAsync(QUANTO_SI_ASPETTA_MS - 1);
      expect(esito).toBe("ancora niente");
      await vi.advanceTimersByTimeAsync(1);
      expect(esito).toEqual({ esito: "non-parte" });
    }
    expect(suo?.aborted).toBe(true);
  });

  test("se intanto si cambia file si smette subito, anche se lo strumento sta ancora arrivando", async () => {
    let suo: AbortSignal | undefined;
    const cambia = new AbortController();
    const fine = controllaLaCifra(foto, [1], new WeakMap(), conSegnali({ conIlLettore: (segnale) => ((suo = segnale), mai()) }), cambia.signal);
    await vi.advanceTimersByTimeAsync(10);
    expect(suo?.aborted).toBe(false);
    cambia.abort();
    await fine;
    expect([suo?.aborted, vi.getTimerCount()]).toEqual([true, 0]);
  });

  test("alla fine lo strumento si chiude sempre, anche se la cifra c'è", async () => {
    let suo: AbortSignal | undefined;
    const strumenti = conSegnali({ conIlLettore: (segnale, lavoro) => ((suo = segnale), lavoro(() => Promise.resolve(letto(true, 1)))) });
    expect(await controllaLaCifra(foto, [1], new WeakMap(), strumenti, new AbortController().signal)).toEqual({ esito: "trovata", cifra: 1 });
    expect([suo?.aborted, vi.getTimerCount()]).toEqual([true, 0]);
  });
});

describe("ciò che dice il lettore", () => {
  const riga = (linea: number, fiducia: number, parola: string) => `5\t1\t1\t1\t${String(linea)}\t1\t0\t0\t0\t0\t${String(fiducia)}\t${parola}`;
  test("le parole di una riga stanno insieme, quelle di righe diverse no", () => {
    expect([...daTsv(["1\t1\t0\t0\t0\t0\t0\t0\t9\t9\t-1\t", riga(1, 90, "Importo"), riga(1, 90, "1.275,"), riga(1, 90, "00"), riga(2, 90, "EUR")].join("\n")).cifre]).toEqual([127_500]);
    expect([...daTsv([riga(1, 90, "1."), riga(2, 90, "275,00")].join("\n")).cifre]).toEqual([27_500]);
  });

  test("si legge se ci sono abbastanza parole di cui è sicuro", () => {
    const parole = (quante: number, fiducia: number, parola = "bonifico") => daTsv(Array.from({ length: quante }, () => riga(1, fiducia, parola)).join("\n")).leggibile;
    expect([parole(8, 60), parole(7, 95), parole(40, 59), parole(40, 95, "|_"), daTsv("").leggibile]).toEqual([true, false, false, false, false]);
  });
});
