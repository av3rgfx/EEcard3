import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { spedito } from "../src/lavoro/carica-la-contabile.tsx";
import { Fogli, PRIMA_DI_MANDARLA_MS, PRIMA_DI_RIPROVARE_MS, PRIMA_DI_RIUNIRE_MS, UN_LAVORO_LASCIATO_MS, type Risposta, type Strumenti } from "../src/lavoro/fogli.ts";
import { ATTESA_MASSIMA_MS as ATTESA_MASSIMA_DEL_SERVER_MS } from "../src/lavoro/pdf-da-fuori.server.ts";
import { FotoNonVa, giraGliAngoli, sonoUnFoglio, sullaFotoDiPartenza, type Angoli, type Preparata } from "../src/lavoro/prepara-la-foto.ts";

// Le pagine fotografate mentre la pagina è aperta (pezzo 7, sessione 7k): nessuna persa, nessuna doppia, sempre nell'ordine che si vede. Senza
// browser e senza server: chi prepara la foto e chi la manda li fa la prova. Nel browser vero sono in e2e/pezzo-7-controlla-il-foglio.spec.ts.
const ANGOLI: Angoli = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.1, y: 0.9 }];
const jpeg = (scritto: string) => ({ jpeg: new Blob([scritto]), rapporto: 0.7 });
const foto = (nome: string, contenuto = nome) => new File([contenuto], `${nome}.jpg`);
const UN_MOMENTO = PRIMA_DI_MANDARLA_MS + 50;
const TUTTE_LE_PAUSE = PRIMA_DI_RIPROVARE_MS.reduce((a, b) => a + b, UN_MOMENTO);

type Mandata = { testo: string; finisci: (risposta: Risposta) => void; fermata: () => boolean };
function banco(sempre?: (testo: string, volta: number) => Risposta, lento: { raddrizza?: number; gira?: number; giraRotta?: boolean } = {}) {
  const partite: Mandata[] = [];
  const angoliUsati: Angoli[] = [];
  let girate = 0;
  let insieme = 0;
  let massimo = 0;
  const guardate: string[] = [];
  const strumenti: Strumenti = {
    senzaRimedio: "Che cosa fare, lo dice chi manda.",
    async percheNonVa(file) {
      const testo = await file.text();
      guardate.push(testo);
      if (testo === "mai") await new Promise(() => undefined);
      return testo === "heic" || testo === "non-si-apre" ? testo : null;
    },
    async prepara(file): Promise<Preparata> {
      massimo = Math.max(massimo, (insieme += 1));
      await new Promise((r) => setTimeout(r, 100));
      insieme -= 1;
      const testo = await file.text();
      if (testo === "mai") await new Promise(() => undefined);
      if (testo === "heic" || testo === "non-si-apre") throw new FotoNonVa(testo);
      return { intera: jpeg(testo), angoli: testo.startsWith("foglio") ? ANGOLI : null, strumento: !testo.startsWith("senza") };
    },
    async raddrizza(file, _, angoli) {
      angoliUsati.push(angoli);
      if (lento.raddrizza) await new Promise((r) => setTimeout(r, lento.raddrizza));
      return (await file.text()).startsWith("storto") ? null : jpeg(`${await file.text()} a mano`);
    },
    async gira(b, giri) {
      girate += 1;
      if (lento.gira) await new Promise((r) => setTimeout(r, lento.gira));
      if (lento.giraRotta) throw new FotoNonVa("non-si-prepara");
      return jpeg(`${await b.text()} girata ${String(giri)}`);
    },
    async manda(b, segnale) {
      const testo = await b.text();
      return new Promise((finisci) => {
        partite.push({ testo, finisci, fermata: () => segnale.aborted });
        if (sempre) finisci(sempre(testo, partite.filter((p) => p.testo === testo).length));
      });
    },
  };
  const fogli = new Fogli(strumenti);
  return {
    fogli, partite, angoliUsati, guardate, girate: () => girate, massimo: () => massimo,
    testi: () => partite.map((p) => p.testo),
    invii: () => fogli.adesso().pagine.map((p) => (p.invio.stato === "arrivata" ? p.invio.numero : p.invio.stato)),
    chiave: (n: number) => fogli.adesso().pagine[n]?.chiave ?? -1,
  };
}
const numerata = (testo: string): Risposta => ({ id: `n-${testo}` });
const passano = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => void vi.useFakeTimers());
afterEach(async () => {
  // Le foto di tutte le pagine hanno una fila sola: ciò che una prova lascia a metà fermerebbe quella dopo.
  await vi.runOnlyPendingTimersAsync();
  vi.useRealTimers();
});

describe("le foto partono mentre si guarda", () => {
  test("una per volta, nell'ordine scelto, e i numeri si uniscono nell'ordine che si vede", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("a"), foto("b"), foto("c")]);
    await passano(5_000);
    expect(b.testi()).toEqual(["a", "b", "c"]);
    expect(b.massimo()).toBe(1);
    b.fogli.spostaPrima(b.chiave(2));
    expect(await b.fogli.numeri()).toEqual(["n-a", "n-c", "n-b"]);
    // Cambiare l'ordine non le manda di nuovo.
    expect(b.partite).toHaveLength(3);
  });
  test("la rete cade alla terza: le prime due non ripartono, e la terza riparte da sola, sempre la stessa", async () => {
    const b = banco((testo, volta) => (testo === "c" && volta === 1 ? "caduta" : numerata(testo)));
    b.fogli.aggiungi([foto("a"), foto("b"), foto("c")]);
    await passano(3_000);
    expect(b.invii()).toEqual(["n-a", "n-b", "riprovo"]);
    await passano(PRIMA_DI_RIPROVARE_MS[0]);
    expect(b.invii()).toEqual(["n-a", "n-b", "n-c"]);
    expect(b.testi()).toEqual(["a", "b", "c", "c"]);
  });
  test("la rete non torna: riprova solo le volte decise, poi si ferma e lo dice; «Riprova» ricomincia da lì", async () => {
    let senzaRete = true;
    const b = banco((testo) => (senzaRete ? "caduta" : numerata(testo)));
    b.fogli.aggiungi([foto("a"), foto("b")]);
    await passano(10 * TUTTE_LE_PAUSE);
    expect(b.testi()).toEqual(Array(1 + PRIMA_DI_RIPROVARE_MS.length).fill("a"));
    expect(b.fogli.adesso().pagine[0]?.invio).toEqual({ stato: "ferma", siRiprova: true, testo: "Questa foto non è arrivata: la rete si è interrotta, o qui va troppo piano. È ancora qui, non serve rifarla." });
    expect(b.fogli.perche()).toBeNull();
    senzaRete = false;
    b.fogli.riprova();
    await passano(1_000);
    expect(b.invii()).toEqual(["n-a", "n-b"]);
  });
  test("il sito non risponde: non si dà la colpa alla rete", async () => {
    const b = banco(() => "sito");
    b.fogli.aggiungi([foto("a")]);
    await passano(TUTTE_LE_PAUSE + 1_000);
    expect(b.fogli.adesso().pagine[0]?.invio).toMatchObject({ stato: "ferma", testo: expect.not.stringMatching(/rete/) as string });
  });
  test("un no che non cambia riprovando si dice subito; le altre partono lo stesso, ma non si invia senza di lei", async () => {
    const b = banco((testo) => (testo === "a" ? { rifiuto: "Rifalla.", riprova: false } : numerata(testo)));
    b.fogli.aggiungi([foto("a"), foto("b")]);
    await passano(5_000);
    expect(b.testi()).toEqual(["a", "b"]);
    expect(b.fogli.adesso().pagine[0]?.invio).toEqual({ stato: "ferma", testo: "Rifalla.", siRiprova: false });
    expect(b.fogli.perche()).toMatch(/pagina 1/);
    expect(await b.fogli.numeri()).toBeNull();
    expect(b.testi()).toEqual(["a", "b"]);
    b.fogli.togli(b.chiave(0));
    expect(await b.fogli.numeri()).toEqual(["n-b"]);
  });
  test("la fila piena si riprova da sola", async () => {
    const b = banco((testo, volta) => (volta === 1 ? { rifiuto: "Fra poco.", riprova: true } : numerata(testo)));
    b.fogli.aggiungi([foto("a")]);
    await passano(UN_MOMENTO + 200);
    expect(b.invii()).toEqual(["riprovo"]);
    await passano(PRIMA_DI_RIPROVARE_MS[0]);
    expect(b.invii()).toEqual(["n-a"]);
  });
  test("una risposta che non è di questa strada fa rileggere la pagina, e non si riprova", async () => {
    const b = banco(() => "altro");
    b.fogli.aggiungi([foto("a")]);
    await passano(TUTTE_LE_PAUSE);
    expect([b.partite.length, b.fogli.adesso().rileggi]).toEqual([1, 1]);
  });
});

describe("ciò che cambia mentre parte", () => {
  test("tolta in viaggio: si ferma, il suo numero non conta, e quella dopo parte", async () => {
    const b = banco();
    b.fogli.aggiungi([foto("a"), foto("b")]);
    await passano(2_000);
    const [prima] = b.partite;
    b.fogli.togli(b.chiave(0));
    expect(prima?.fermata()).toBe(true);
    prima?.finisci(numerata("a"));
    await passano(2_000);
    expect(b.testi()).toEqual(["a", "b"]);
    b.partite[1]?.finisci(numerata("b"));
    expect(await b.fogli.numeri()).toEqual(["n-b"]);
  });
  test("girata in viaggio: il numero di quella storta non conta, e riparte quella che si vede", async () => {
    const b = banco();
    b.fogli.aggiungi([foto("a")]);
    await passano(2_000);
    b.fogli.ruota(b.chiave(0));
    expect(b.partite[0]?.fermata()).toBe(true);
    b.partite[0]?.finisci(numerata("a"));
    await passano(3_000);
    expect(b.testi()).toEqual(["a", "a girata 1"]);
    b.partite[1]?.finisci(numerata("a girata 1"));
    expect(await b.fogli.numeri()).toEqual(["n-a girata 1"]);
  });
  test("girata tre volte di fila: ne parte una sola, quella che si vede", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("a")]);
    await passano(200);
    for (let n = 0; n < 3; n += 1) {
      b.fogli.ruota(b.chiave(0));
      await passano(300);
    }
    await passano(UN_MOMENTO);
    expect(b.testi()).toEqual(["a girata 3"]);
    expect(await b.fogli.adesso().pagine[0]?.vista?.jpeg.text()).toBe("a girata 3");
  });
  test("girata mentre ne parte un'altra: aspetta il suo momento, e tre tocchi insieme la girano una volta sola", async () => {
    const b = banco();
    b.fogli.aggiungi([foto("a"), foto("b")]);
    await passano(2_000);
    for (let n = 0; n < 3; n += 1) b.fogli.ruota(b.chiave(1));
    await passano(100);
    expect(b.girate()).toBe(1);
    b.partite[0]?.finisci(numerata("a"));
    await passano(100);
    expect(b.testi()).toEqual(["a"]);
    await passano(UN_MOMENTO);
    expect(b.testi()).toEqual(["a", "b girata 3"]);
  });
  test("«Invia» non aspetta il momento, e manda solo ciò che manca", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("a")]);
    await passano(UN_MOMENTO + 200);
    b.fogli.aggiungi([foto("b")]);
    await passano(150);
    expect(b.testi()).toEqual(["a"]);
    expect(await b.fogli.numeri()).toEqual(["n-a", "n-b"]);
    expect(b.testi()).toEqual(["a", "b"]);
  });
  test("«Invia» mentre una sta già partendo: la aspetta, non la manda due volte", async () => {
    const b = banco();
    b.fogli.aggiungi([foto("a")]);
    await passano(2_000);
    const numeri = b.fogli.numeri();
    await passano(1_000);
    b.partite[0]?.finisci(numerata("a"));
    expect(await numeri).toEqual(["n-a"]);
    expect(b.partite).toHaveLength(1);
  });
  test("il server non le ha più: ripartono tutte, le stesse, una volta sola", async () => {
    const b = banco((testo, volta) => ({ id: `${testo}${String(volta)}` }));
    b.fogli.aggiungi([foto("a"), foto("b")]);
    await passano(3_000);
    const unioni: string[][] = [];
    const unisci = (stati: number[]) => b.fogli.unisci((numeri) => { unioni.push(numeri); return Promise.resolve({ testo: "", stato: stati.shift() ?? 0 }); }, new AbortController().signal);
    expect(await unisci([404, 200])).toMatchObject({ stato: 200 });
    expect(unioni).toEqual([["a1", "b1"], ["a2", "b2"]]);
    expect(b.testi()).toEqual(["a", "b", "a", "b"]);
    expect(await unisci([404, 404, 200])).toMatchObject({ stato: 404 });
    expect(unioni).toHaveLength(4);
  });
  test("unire non riesce: si riprova una volta, con gli stessi numeri; se cade la rete no, prima si chiede com'è andata", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("a")]);
    await passano(3_000);
    let volte = 0;
    const unisci = (stati: (number | null)[]) => b.fogli.unisci((numeri) => { volte += 1; expect(numeri).toEqual(["n-a"]); const stato = stati.shift(); return Promise.resolve(stato ? { testo: "", stato } : null); }, new AbortController().signal);
    const prima = unisci([503, 200]);
    await passano(PRIMA_DI_RIUNIRE_MS + 50);
    expect(await prima).toMatchObject({ stato: 200 });
    const seconda = unisci([503, 503, 200]);
    await passano(PRIMA_DI_RIUNIRE_MS + 50);
    expect(await seconda).toMatchObject({ stato: 503 });
    expect(await unisci([null, 200])).toBeNull();
    expect([volte, b.partite.length]).toEqual([5, 1]);
  });
  test("una non arriva: non si unisce niente", async () => {
    const b = banco((testo) => (testo === "b" ? "caduta" : numerata(testo)));
    b.fogli.aggiungi([foto("a"), foto("b"), foto("c")]);
    let unite = 0;
    const fine = b.fogli.unisci(() => { unite += 1; return Promise.resolve(null); }, new AbortController().signal);
    await passano(TUTTE_LE_PAUSE + 1_000);
    // Mentre si preparavano non c'era niente da mandare: chi preme trova il pulsante spento.
    expect([await fine, unite]).toEqual(["ferma", 0]);
    const dopo = b.fogli.unisci(() => { unite += 1; return Promise.resolve(null); }, new AbortController().signal);
    await passano(TUTTE_LE_PAUSE + 1_000);
    expect([await dopo, unite]).toEqual(["ferma", 0]);
  });
  test("chiusa la pagina, ciò che viaggia si ferma e non parte altro", async () => {
    const b = banco();
    b.fogli.aggiungi([foto("a"), foto("b")]);
    await passano(2_000);
    b.fogli.chiudi();
    expect(b.partite[0]?.fermata()).toBe(true);
    await passano(60_000);
    expect(b.partite).toHaveLength(1);
  });
});

test("lasciata la pagina, una foto che finiva di aprirsi non parte più", async () => {
  const b = banco(numerata);
  b.fogli.chiudi();
  b.fogli.aggiungi([foto("tardi")]);
  await passano(5_000);
  expect([b.testi(), b.fogli.adesso().pagine]).toEqual([[], []]);
});
test("si cambia idea mentre una foto si prepara: quella nuova aspetta, e non se ne aprono due insieme", async () => {
  const [prima, dopo] = [banco(numerata), banco(numerata)];
  prima.fogli.aggiungi([foto("a"), foto("b")]);
  await passano(50);
  prima.fogli.chiudi();
  dopo.fogli.aggiungi([foto("c")]);
  await passano(40);
  expect([prima.massimo(), dopo.massimo()]).toEqual([1, 0]);
  await passano(5_000);
  expect([prima.testi(), dopo.testi()]).toEqual([[], ["c"]]);
});

test("una foto che non finisce mai di aprirsi non ferma quelle scelte dopo", async () => {
  const [prima, dopo] = [banco(numerata), banco(numerata)];
  prima.fogli.aggiungi([foto("mai")]);
  await passano(500);
  prima.fogli.chiudi();
  dopo.fogli.aggiungi([foto("c")]);
  await passano(UN_LAVORO_LASCIATO_MS + UN_MOMENTO + 200);
  expect(dopo.testi()).toEqual(["c"]);
});
test("tolta una pagina che non arriva mai, partono quelle già in fila e quelle aggiunte dopo", async () => {
  const b = banco(numerata);
  b.fogli.aggiungi([foto("a"), foto("mai"), foto("b")]);
  await passano(500);
  b.fogli.togli(b.chiave(1));
  b.fogli.aggiungi([foto("c")]);
  // Il telefono può averla ancora aperta: le altre le lasciano un po' di tempo.
  await passano(UN_LAVORO_LASCIATO_MS - 1_000);
  expect(b.testi()).toEqual(["a"]);
  await passano(1_000 + 2 * UN_MOMENTO + 400);
  expect(b.testi()).toEqual(["a", "b", "c"]);
});
test("una che non arriva mai, e intanto se ne scelgono altre e se ne aggiungono: tolta lei, partono tutte", async () => {
  const b = banco(numerata);
  b.fogli.aggiungi([foto("mai"), foto("a")]);
  await passano(500);
  const altre = b.fogli.nessunaVa([foto("heic")]);
  await passano(UN_LAVORO_LASCIATO_MS + 100);
  expect(await altre).toMatch(/iPhone/);
  b.fogli.aggiungi([foto("b")]);
  await passano(500);
  b.fogli.togli(b.chiave(0));
  await passano(UN_LAVORO_LASCIATO_MS + 2 * UN_MOMENTO + 400);
  expect(b.testi().sort()).toEqual(["a", "b"]);
  expect(b.fogli.perche()).toBeNull();
});
test("raddrizzarla non finisce mai: se si cambia idea parte com'è", async () => {
  const b = banco(numerata, { raddrizza: 1e9 });
  b.fogli.aggiungi([foto("foglio")]);
  await passano(500);
  b.fogli.raddrizza(b.chiave(0), ANGOLI);
  await passano(UN_LAVORO_LASCIATO_MS);
  expect(b.fogli.perche()).toBe("Aspetta che la foto sia pronta.");
  b.fogli.usaComE(b.chiave(0));
  await passano(UN_LAVORO_LASCIATO_MS + UN_MOMENTO + 100);
  expect(b.testi()).toEqual(["foglio"]);
});
test("la stessa foto due volte, e la seconda si toglie mentre si prepara: non si dice niente", async () => {
  const b = banco(numerata);
  b.fogli.aggiungi([foto("a"), foto("a")]);
  await passano(150);
  b.fogli.togli(b.chiave(1));
  await passano(500);
  expect(b.fogli.adesso()).toMatchObject({ avviso: null, annuncio: "Pagina 2 tolta." });
});
test("tolta quella ferma, le altre ripartono da sole", async () => {
  let senzaRete = true;
  const b = banco((testo) => (senzaRete ? "caduta" : numerata(testo)));
  b.fogli.aggiungi([foto("a"), foto("b"), foto("c")]);
  await passano(TUTTE_LE_PAUSE + 1_000);
  expect(b.invii()).toEqual(["ferma", "attesa", "attesa"]);
  senzaRete = false;
  b.fogli.togli(b.chiave(0));
  await passano(UN_MOMENTO);
  expect(b.invii()).toEqual(["n-b", "n-c"]);
});
test("finché una scelta si legge non si invia, e quando è letta sì", async () => {
  const b = banco(numerata);
  b.fogli.aggiungi([foto("a")]);
  await passano(2_000);
  const letta = b.fogli.leggendo(new Promise((r) => setTimeout(r, 3_000, "foto")));
  expect(b.fogli.perche()).toBe("Aspetta che la foto sia pronta.");
  await passano(3_000);
  expect([await letta, b.fogli.perche()]).toEqual(["foto", null]);
});

describe("quante e quali", () => {
  test("la sesta si ferma qui, e delle nuove non se ne prende una parte", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi(["a", "b", "c", "d"].map((n) => foto(n)));
    await passano(1_000);
    b.fogli.aggiungi([foto("e"), foto("f")]);
    expect(b.fogli.adesso().pagine).toHaveLength(4);
    expect(b.fogli.adesso().avviso?.testo).toMatch(/^Al massimo 5 foto/);
    b.fogli.aggiungi([foto("e")]);
    expect(b.fogli.adesso()).toMatchObject({ avviso: null, pagine: Array(5).fill(expect.anything()) as unknown[] });
  });
  test("la stessa foto due volte non diventa due pagine, e si dice qual è", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("a"), foto("b"), foto("copia di b", "b")]);
    await passano(5_000);
    expect(b.testi()).toEqual(["a", "b"]);
    expect(b.fogli.adesso().avviso).toMatchObject({ testo: "Questa foto c'è già: è la pagina 2.", nome: "copia di b.jpg" });
    // C'è: non manca niente.
    expect(b.fogli.adesso().mancano).toEqual([]);
  });
  test("ciò che non andava si legge finché serve: togliendo, spostando o inviando se ne va", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("a"), foto("b")]);
    await passano(5_000);
    const nonVa = () => {
      b.fogli.avvisa("Questa foto c'è già: è la pagina 2.");
      expect(b.fogli.adesso().avviso).not.toBeNull();
    };
    nonVa();
    b.fogli.spostaPrima(b.chiave(1));
    expect(b.fogli.adesso().avviso).toBeNull();
    nonVa();
    b.fogli.togli(b.chiave(1));
    expect(b.fogli.adesso().avviso).toBeNull();
    nonVa();
    await b.fogli.unisci(() => Promise.resolve({ testo: "", stato: 409 }), new AbortController().signal);
    expect(b.fogli.adesso().avviso).toBeNull();
  });
  test("una che non si apre si toglie da sola e lo dice; le altre restano", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("a"), foto("IMG_1", "heic"), foto("c")]);
    await passano(5_000);
    expect(b.testi()).toEqual(["a", "c"]);
    expect(b.fogli.adesso().avviso).toMatchObject({ nome: "IMG_1.jpg", testo: expect.stringMatching(/iPhone/) as string });
    // Più di una: di ognuna si dice il nome, e ogni perché una volta sola.
    b.fogli.aggiungi([foto("IMG_2", "heic"), foto("rotta", "non-si-apre"), foto("IMG_3", "heic")]);
    await passano(5_000);
    expect(b.fogli.adesso().avviso?.nome).toBe("IMG_2.jpg, rotta.jpg, IMG_3.jpg");
    expect(b.fogli.adesso().avviso?.testo).toMatch(/^Questa foto è in un formato dell'iPhone(?!.*iPhone.*formato dell'iPhone).*Questa foto non si apre/);
    expect(b.fogli.adesso().pagine).toHaveLength(2);
    b.fogli.aggiungi([foto("IMG_5", "heic")]);
    b.fogli.aggiungi(Array.from({ length: 4 }, (_, n) => foto(`troppa ${String(n)}`, `t${String(n)}`)));
    await passano(5_000);
    expect(b.fogli.adesso().avviso).toMatchObject({ nome: "IMG_5.jpg", testo: expect.stringMatching(/^Al massimo 5 foto.*iPhone/) as string });
    b.fogli.aggiungi([foto("IMG_4", "heic"), foto("ancora", "a")]);
    await passano(5_000);
    expect(b.fogli.adesso().avviso).toMatchObject({ nome: "IMG_4.jpg, ancora.jpg", testo: expect.stringMatching(/iPhone.*Questa foto c'è già: è la pagina 1\.$/) as string });
  });
  test("il nome di una che non si apre resta fino all'invio, finché quella foto non si sceglie di nuovo", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("a"), foto("IMG_1", "heic"), foto("b"), foto("rotta", "non-si-apre")]);
    await passano(5_000);
    const mancano = () => b.fogli.adesso().mancano;
    expect(mancano()).toEqual(["IMG_1.jpg", "rotta.jpg"]);
    // Ciò che fa sparire l'avviso, qui no: può non averlo visto nessuno.
    b.fogli.spostaPrima(b.chiave(1));
    b.fogli.togli(b.chiave(1));
    b.fogli.aggiungi([foto("c")]);
    await passano(5_000);
    await b.fogli.unisci(() => Promise.resolve({ testo: "", stato: 409 }), new AbortController().signal);
    expect([b.fogli.adesso().avviso, mancano()]).toEqual([null, ["IMG_1.jpg", "rotta.jpg"]]);
    b.fogli.aggiungi([foto("IMG_1", "adesso si apre"), foto("rotta", "non-si-apre")]);
    expect(mancano()).toEqual([]);
    await passano(5_000);
    expect([b.invii(), mancano()]).toEqual([["n-b", "n-c", "n-adesso si apre"], ["rotta.jpg"]]);
  });
  test("prima di metterne altre al posto di queste: solo se non ne va nessuna dice perché, e appena una va non guarda le altre", async () => {
    const b = banco(numerata);
    expect(await b.fogli.nessunaVa([foto("1", "heic"), foto("2", "non-si-apre"), foto("3", "heic")])).toMatch(/^Questa foto è in un formato dell'iPhone(?!.*formato dell'iPhone).*Questa foto non si apre/);
    expect(await b.fogli.nessunaVa([foto("4", "heic"), foto("buona"), foto("5", "heic")])).toBeNull();
    expect(b.guardate).toEqual(["heic", "non-si-apre", "heic", "heic", "buona"]);
    // Una foto per volta anche qui: aspetta quella che si prepara. E se una non arriva mai, quelle dopo la aspettano solo un po'.
    b.fogli.aggiungi([foto("a")]);
    void b.fogli.nessunaVa([foto("6", "mai")]);
    await passano(50);
    expect(b.guardate).toHaveLength(5);
    await passano(100);
    expect(b.guardate.at(-1)).toBe("mai");
    b.fogli.aggiungi([foto("b")]);
    await passano(UN_LAVORO_LASCIATO_MS - 1_000);
    expect(b.testi()).toEqual(["a"]);
    await passano(1_000 + UN_MOMENTO + 200);
    expect(b.testi()).toEqual(["a", "b"]);
    // Al contrario: quella che non arriva mai è quella che si vuole cambiare.
    b.fogli.aggiungi([foto("c", "mai")]);
    const altra = b.fogli.nessunaVa([foto("7", "heic")]);
    await passano(UN_LAVORO_LASCIATO_MS + 50);
    expect(await Promise.race([altra, Promise.resolve("ancora niente")])).toMatch(/iPhone/);
  });
});

describe("il foglio", () => {
  test("trovato: si vede la foto intera, e niente parte finché chi guarda non lo raddrizza o la lascia com'è", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("foglio")]);
    await passano(10_000);
    expect([b.partite, b.angoliUsati]).toEqual([[], []]);
    expect(b.fogli.adesso()).toMatchObject({ annuncio: "Foglio trovato: controlla le linee.", pagine: [{ correggi: true, come: "intera", dritta: null }] });
    expect(await b.fogli.adesso().pagine[0]?.vista?.jpeg.text()).toBe("foglio");
    expect(b.fogli.perche()).toBe("Prima raddrizza il foglio, o usa la foto così com'è.");
    expect(await b.fogli.numeri()).toBeNull();
    // Con più pagine dice quale: può essere molto più su del pulsante.
    b.fogli.aggiungi([foto("foglio due")]);
    b.fogli.spostaPrima(b.chiave(1));
    b.fogli.usaComE(b.chiave(0));
    await passano(1_000);
    expect(b.fogli.adesso().annuncio).toBe("Pagina 1 di 2. Foglio trovato: controlla le linee.");
    b.fogli.usaComE(b.chiave(0));
    expect(b.fogli.perche()).toBe("Aspetta che la foto sia pronta.");
    await passano(100);
    expect(b.fogli.perche()).toBe("Prima raddrizza la pagina 2, o usala così com'è.");
    b.fogli.togli(b.chiave(0));
    b.fogli.raddrizza(b.chiave(0), ANGOLI);
    await passano(3_000);
    expect(b.testi()).toEqual(["foglio a mano"]);
    expect(b.fogli.perche()).toBeNull();
    // E chi ci ripensa manda la foto intera.
    b.fogli.usaComE(b.chiave(0));
    await passano(3_000);
    expect(b.testi()).toEqual(["foglio a mano", "foglio"]);
    expect(await b.fogli.numeri()).toEqual(["n-foglio"]);
  });
  test("con gli angoli rimasti ai bordi della foto non c'è niente da raddrizzare: resta com'è, e lo dice", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("a")]);
    await passano(3_000);
    b.fogli.apriGliAngoli(b.chiave(0));
    await passano(100);
    b.fogli.raddrizza(b.chiave(0), [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]);
    await passano(3_000);
    expect(b.angoliUsati).toEqual([]);
    expect(b.fogli.adesso()).toMatchObject({ annuncio: "La foto resta com'è.", pagine: [{ come: "intera", correggi: false, preparo: false }] });
    // Se se ne sposta anche uno solo, invece sì.
    b.fogli.apriGliAngoli(b.chiave(0));
    b.fogli.raddrizza(b.chiave(0), [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0.99 }, { x: 0, y: 1 }]);
    await passano(3_000);
    expect([b.angoliUsati.length, b.fogli.adesso().pagine[0]?.come]).toEqual([1, "dritta"]);
  });
  test("raddrizzarla non riesce: resta com'è, lo si dice, e parte", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("storto")]);
    await passano(3_000);
    b.fogli.raddrizza(b.chiave(0), ANGOLI);
    await passano(3_000);
    expect(b.fogli.adesso().avviso?.testo).toMatch(/resta com'è/);
    expect(b.testi()).toEqual(["storto", "storto"]);
    // Se poi un cambio riesce, non è più vero; se riesce quello di un'altra foto, sì.
    b.fogli.aggiungi([foto("b")]);
    await passano(3_000);
    b.fogli.raddrizza(b.chiave(0), ANGOLI);
    await passano(100);
    b.fogli.ruota(b.chiave(1));
    await passano(100);
    expect(b.fogli.adesso().avviso?.testo).toMatch(/^Non riusciamo a raddrizzare/);
    b.fogli.ruota(b.chiave(0));
    await passano(100);
    expect(b.fogli.adesso().avviso).toBeNull();
  });
  test("raddrizzarla non riesce, e intanto è stata girata o tolta: parte solo quella girata, e di quella tolta non si dice niente", async () => {
    // L'altra foto finisce di partire proprio mentre questa si gira: se passasse per pronta, partirebbe quella che non si vede più.
    const b = banco(undefined, { raddrizza: 1_500, gira: 900 });
    b.fogli.aggiungi([foto("a"), foto("storto")]);
    await passano(300);
    b.fogli.apriGliAngoli(b.chiave(1));
    await passano(UN_MOMENTO);
    b.fogli.raddrizza(b.chiave(1), ANGOLI);
    await passano(800);
    b.fogli.ruota(b.chiave(1));
    await passano(1_000);
    expect(b.fogli.perche()).toBe("Aspetta che la foto sia pronta.");
    b.partite[0]?.finisci(numerata("a"));
    await passano(5_000);
    expect(b.testi()).toEqual(["a", "storto girata 1"]);
    expect(b.fogli.adesso().avviso).toBeNull();
    b.fogli.apriGliAngoli(b.chiave(1));
    await passano(1_000);
    b.fogli.raddrizza(b.chiave(1), ANGOLI);
    await passano(100);
    b.fogli.togli(b.chiave(1));
    await passano(3_000);
    expect(b.fogli.adesso().avviso).toBeNull();
  });
  test("non riesce niente: resta la foto che si vede, pronta, e non si resta chiusi negli angoli", async () => {
    const b = banco(numerata, { giraRotta: true });
    b.fogli.aggiungi([foto("foglio")]);
    await passano(500);
    expect(b.fogli.adesso().pagine[0]?.correggi).toBe(true);
    b.fogli.ruota(b.chiave(0));
    await passano(UN_MOMENTO);
    expect(b.fogli.adesso().pagine[0]).toMatchObject({ correggi: false, come: "intera", preparo: false });
    expect([b.fogli.perche(), b.testi()]).toEqual([null, ["foglio"]]);
  });
  test("girarla non riesce: resta quella che si vedeva, lo si dice, e parte lei", async () => {
    const come = { giraRotta: true };
    const b = banco(numerata, come);
    b.fogli.aggiungi([foto("foglio"), foto("b")]);
    await passano(500);
    b.fogli.raddrizza(b.chiave(0), ANGOLI);
    await passano(4_000);
    b.fogli.ruota(b.chiave(0));
    await passano(UN_MOMENTO + 100);
    expect(b.fogli.adesso().avviso).toMatchObject({ testo: "Questa foto è rimasta com'era: non riusciamo a cambiarla. Se si legge, va bene lo stesso.", nome: null });
    expect(b.fogli.adesso().pagine[0]).toMatchObject({ come: "dritta", giri: { intera: 0, dritta: 0 }, preparo: false });
    expect(b.testi()).toEqual(["foglio a mano", "b", "foglio a mano"]);
    expect(await b.fogli.numeri()).toEqual(["n-foglio a mano", "n-b"]);
    come.giraRotta = false;
    b.fogli.ruota(b.chiave(0));
    await passano(100);
    expect(b.fogli.adesso()).toMatchObject({ avviso: null, pagine: [{ giri: { dritta: 1 } }, {}] });
  });
  test("girata e poi raddrizzata a mano: gli angoli sono quelli della foto di partenza", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("foglio")]);
    await passano(200);
    b.fogli.usaComE(b.chiave(0));
    b.fogli.ruota(b.chiave(0));
    b.fogli.apriGliAngoli(b.chiave(0));
    await passano(100);
    const girati = b.fogli.adesso().pagine[0]?.angoli;
    expect(girati).toEqual(giraGliAngoli(ANGOLI));
    // Un angolo spostato di poco, sulla foto girata: in alto a sinistra, più in basso.
    const spostati: Angoli = [{ x: 0.1, y: 0.3 }, ANGOLI[1], ANGOLI[2], ANGOLI[3]];
    b.fogli.raddrizza(b.chiave(0), spostati);
    await passano(3_000);
    const [primo] = b.angoliUsati[0] ?? [];
    expect([primo?.x.toFixed(2), primo?.y.toFixed(2)]).toEqual(["0.30", "0.90"]);
    // Esce già dritta per chi guarda: non si gira un'altra volta.
    expect(b.testi()).toEqual(["foglio a mano"]);
  });
  test("lo strumento non parte: la foto parte lo stesso", async () => {
    const b = banco(numerata);
    b.fogli.aggiungi([foto("senza strumento")]);
    await passano(3_000);
    expect(b.testi()).toEqual(["senza strumento"]);
    expect(b.fogli.adesso()).toMatchObject({ annuncio: "La foto resta com'è.", pagine: [{ strumento: false }] });
  });
  test("gli angoli restano sulla foto quando la si gira, e tornano al posto di partenza", () => {
    const storti: Angoli = [{ x: 0.2, y: 0.1 }, { x: 0.8, y: 0.15 }, { x: 0.9, y: 0.95 }, { x: 0.1, y: 0.85 }];
    let girati = storti;
    for (let giri = 1; giri <= 4; giri += 1) {
      girati = giraGliAngoli(girati);
      expect(sonoUnFoglio(girati)).toBe(true);
      // Gli stessi quattro punti, a cominciare da quello che adesso è in alto a sinistra.
      const tornati = sullaFotoDiPartenza(girati, giri % 4);
      const dove = (p: { x: number; y: number }) => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`;
      expect(tornati.map(dove).toSorted()).toEqual(storti.map(dove).toSorted());
      expect(dove(tornati[0])).toBe(dove(storti[(4 - (giri % 4)) % 4] ?? storti[0]));
    }
  });
  test("due angoli scambiati, uno sull'altro o rientrati non sono un foglio", () => {
    const [a, b, c, d] = ANGOLI;
    expect(sonoUnFoglio(ANGOLI)).toBe(true);
    for (const no of [[b, a, c, d], [a, a, c, d], [a, b, { x: 0.3, y: 0.3 }, d], [a, d, c, b]] as const) expect(sonoUnFoglio(no)).toBe(false);
  });
});

test("chi ha già fermato l'invio non resta ad aspettare una risposta che non arriva", async () => {
  expect(await spedito(new Blob(["foto"]), "/mai", AbortSignal.abort(), () => undefined)).toBeNull();
});

// Quando la rete tace nei due sensi il telefono può non accorgersene: la pagina restava su «La controllo…» per cinque minuti, anche se il server
// aveva smesso dopo quindici secondi (sessione 7m, voce 55).
describe("un invio che non dà più segni di vita", () => {
  class Finto {
    static ultimo: Finto;
    upload: { onprogress?: (e: { loaded: number; total: number }) => void } = {};
    onload?: () => void;
    onabort?: () => void;
    timeout = 0;
    status = 200;
    responseText = "ok";
    fermato = false;
    constructor() {
      Finto.ultimo = this;
    }
    open() {}
    setRequestHeader() {}
    send() {}
    abort() {
      this.fermato = true;
      this.onabort?.();
    }
    avanza(loaded: number) {
      this.upload.onprogress?.({ loaded, total: 100 });
    }
  }
  beforeEach(() => {
    vi.stubGlobal("XMLHttpRequest", Finto);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const invia = () => {
    let esito: Awaited<ReturnType<typeof spedito>> | undefined;
    void spedito(new Blob(["file"]), "/dove", new AbortController().signal, () => undefined).then((e) => { esito = e; });
    return { esito: () => esito, rete: Finto.ultimo };
  };

  test("se a metà non parte più niente, dopo mezzo minuto è caduta la rete", async () => {
    const { esito, rete } = invia();
    await vi.advanceTimersByTimeAsync(20_000);
    rete.avanza(40);
    await vi.advanceTimersByTimeAsync(29_000);
    expect(esito()).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1_500);
    expect([esito(), rete.fermato]).toEqual([null, true]);
  });
  test("se è partita tutta si aspetta quanto può metterci il server, che tiene in fila quaranta secondi: un minuto e mezzo, non cinque", async () => {
    const { esito, rete } = invia();
    rete.avanza(100);
    await vi.advanceTimersByTimeAsync(ATTESA_MASSIMA_DEL_SERVER_MS + 20_000);
    expect(esito()).toBeUndefined();
    await vi.advanceTimersByTimeAsync(31_000);
    expect([esito(), rete.fermato]).toEqual([null, true]);
  });
  test("lenta ma viva va avanti; e dopo la risposta non si ferma più niente", async () => {
    const { esito, rete } = invia();
    for (let n = 1; n <= 10; n++) {
      await vi.advanceTimersByTimeAsync(25_000);
      rete.avanza(n * 10);
    }
    rete.onload?.();
    await vi.advanceTimersByTimeAsync(200_000);
    expect([esito(), rete.fermato]).toEqual([{ testo: "ok", stato: 200 }, false]);
  });
});
