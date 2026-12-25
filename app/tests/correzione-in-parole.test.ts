import { describe, expect, test } from "vitest";
import {
  cambiDellaCorrezione,
  cheCosaCambia,
  confermaDellaCorrezione,
  fraseDellaCorrezione,
  fraseNelMese,
  giaCorretto,
  leggiLaCorrezione,
  nomeDeiMesi,
  type LocazioneAttiva,
  type MeseAperto,
} from "../src/lavoro/correzione";

// Le parole della correzione del canone (pezzo 5, sessione 5a; DESIGN.md, «Testi e forme dell'agente nella sessione 5a»):
// ciò che leggono i clienti, l'anteprima prima di salvare e lo storico. Solo dati inventati.

const ADESSO = { canone: 85000, oneri: 6000, giornoDiScadenza: 5 };
const mese = (quale: string, giorno = "05", canone = 85000, oneri = 6000, pagato = 0): MeseAperto => ({ mese: `${quale}-01`, scadenza: `${quale}-${giorno}`, canone, oneri, pagato });

describe("ciò che leggono i clienti", () => {
  const febbraio = mese("2027-02");
  test.each([
    ["la cifra", { ...febbraio, canone: 88000 }, "Corretto da ƎE il 3 febbraio: prima era 910,00 €."],
    ["il giorno", { ...febbraio, scadenza: "2027-02-10" }, "Corretto da ƎE il 3 febbraio: prima era da pagare entro il 5."],
    ["la cifra e il giorno", { ...febbraio, oneri: 0, scadenza: "2027-02-10" }, "Corretto da ƎE il 3 febbraio: prima era 910,00 €, da pagare entro il 5."],
    // Il totale è lo stesso: «prima era 910,00 €» accanto a 910,00 € non direbbe niente.
    ["solo come si divide", { ...febbraio, canone: 86000, oneri: 5000 }, "Corretto da ƎE il 3 febbraio: prima era canone 850,00 € e spese 60,00 €."],
    ["solo come si divide, senza spese prima", { ...febbraio, canone: 86000, oneri: 5000 }, "Corretto da ƎE il 3 febbraio: prima era canone 910,00 €.", { ...febbraio, canone: 91000, oneri: 0 }],
  ])("%s", (_, ora, frase, prima = febbraio) => {
    expect(fraseDellaCorrezione("2027-02-03", prima, ora)).toBe(frase);
  });

  test("le date come si scrivono in italiano: l'8, l'11, il 1°", () => {
    const prima = mese("2027-02", "08");
    expect(fraseDellaCorrezione("2027-02-11", prima, { ...prima, scadenza: "2027-02-20" })).toBe("Corretto da ƎE l'11 febbraio: prima era da pagare entro l'8.");
    expect(fraseDellaCorrezione("2027-02-01", mese("2027-02", "01"), prima)).toBe("Corretto da ƎE il 1° febbraio: prima era da pagare entro il 1°.");
  });
});

describe("che cosa cambia, prima di salvare", () => {
  const casa: LocazioneAttiva = { dal: "2027-02-01", al: null, attivaDal: "2027-01-25" };
  const cambia = (mesi: MeseAperto[], nuovo: Partial<typeof ADESSO>, altro: Partial<LocazioneAttiva> & { oggi?: string } = {}) =>
    cheCosaCambia({ ...casa, oggi: "2027-02-03", mesi, nuovo: { ...ADESSO, ...nuovo }, ...altro });

  test("febbraio da 910,00 € a 940,00 €, e i mesi dopo", () => {
    expect(cambia([mese("2027-02")], { canone: 88000 })).toEqual([
      { quando: "Febbraio 2027", importo: "da 910,00 € a 940,00 €", entro: null },
      { quando: "I mesi dopo", importo: "940,00 €", entro: "entro il 5" },
    ]);
  });

  test("un mese già pagato resta com'era, e lo dice; più mesi pagati uguali stanno in una riga (sessione 5b)", () => {
    const pagato = (quale: string) => mese(quale, "05", 85000, 6000, 91000);
    expect(cambia([pagato("2027-02"), mese("2027-03")], { canone: 88000 }, { oggi: "2027-03-03" })).toEqual([
      { quando: "Febbraio 2027", importo: "già pagato, resta di 910,00 €", entro: null },
      { quando: "Marzo 2027", importo: "da 910,00 € a 940,00 €", entro: null },
      { quando: "I mesi dopo", importo: "940,00 €", entro: "entro il 5" },
    ]);
    // Anche se cambia solo il giorno.
    expect(cambia([pagato("2027-02"), pagato("2027-03")], { giornoDiScadenza: 10 }, { oggi: "2027-03-03" })[0]).toEqual({
      quando: "Febbraio e marzo 2027",
      importo: "già pagati, restano di 910,00 € al mese",
      entro: null,
    });
    expect(fraseNelMese([pagato("2027-02")], { ...ADESSO, canone: 88000 }, "2027-02-03")).toBeNull();
  });

  test("un mese pagato in parte si corregge, salvo che la cifra giusta sia più bassa di quanto è già arrivato (sessione 5b)", () => {
    const acconto = mese("2027-02", "05", 85000, 6000, 50000);
    expect(cambia([acconto], { canone: 88000 })[0]).toEqual({ quando: "Febbraio 2027", importo: "da 910,00 € a 940,00 €, di cui 500,00 € già arrivati", entro: null });
    expect(cambia([acconto], { canone: 42000 })[0]).toEqual({ quando: "Febbraio 2027", importo: "resta di 910,00 €, perché sono già arrivati 500,00 €", entro: null });
    expect(fraseNelMese([acconto], { ...ADESSO, canone: 88000 }, "2027-02-03")).toBe("Corretto da ƎE il 3 febbraio: prima era 910,00 €.");
    expect(fraseNelMese([acconto], { ...ADESSO, canone: 42000 }, "2027-02-03")).toBeNull();
  });

  test("solo il giorno, o solo come si divide; un mese che resta uguale lo dice", () => {
    expect(cambia([mese("2027-02")], { giornoDiScadenza: 10 })[0]).toEqual({ quando: "Febbraio 2027", importo: "910,00 €", entro: "entro il 10, non più il 5" });
    expect(cambia([mese("2027-02")], { canone: 86000, oneri: 5000 })[0]).toEqual({
      quando: "Febbraio 2027",
      importo: "910,00 € come prima: canone 860,00 € e oneri 50,00 €",
      entro: null,
    });
    // Dal 30 al 31: a febbraio è sempre l'ultimo giorno.
    expect(cambia([mese("2027-02", "28")], { giornoDiScadenza: 31 })).toEqual([
      { quando: "Febbraio 2027", importo: "non cambia", entro: null },
      { quando: "I mesi dopo", importo: "910,00 €", entro: "entro la fine del mese" },
    ]);
  });

  test("più mesi uguali stanno in una riga; quelli diversi, ognuno la sua", () => {
    const tanti = ["2026-11", "2026-12", "2027-01", "2027-02"].map((m) => mese(m));
    const dal2026 = { dal: "2026-11-01", attivaDal: "2026-10-20" };
    expect(cambia(tanti, { canone: 88000 }, dal2026)[0]).toEqual({ quando: "Da novembre 2026 a febbraio 2027", importo: "da 910,00 € a 940,00 € al mese", entro: null });
    expect(cambia(tanti.slice(0, 2), { giornoDiScadenza: 10 }, { ...dal2026, oggi: "2026-12-03" })[0]).toEqual({
      quando: "Novembre e dicembre 2026",
      importo: "910,00 € al mese",
      entro: "entro il 10, non più il 5",
    });
    expect(cambia([...tanti.slice(0, 3), mese("2027-02", "05", 90000)], { canone: 88000 }, dal2026).map((r) => [r.quando, r.importo])).toEqual([
      ["Da novembre 2026 a gennaio 2027", "da 910,00 € a 940,00 € al mese"],
      ["Febbraio 2027", "da 960,00 € a 940,00 €"],
      ["I mesi dopo", "940,00 €"],
    ]);
    const primavera = ["2027-02", "2027-03", "2027-04"].map((m) => mese(m));
    expect(cambia(primavera, { canone: 88000 }, { oggi: "2027-04-02" })[0]?.quando).toBe("Da febbraio ad aprile 2027");
  });

  test("con nessun mese aperto vale per i mesi che si apriranno", () => {
    expect(cambia([], { canone: 88000 }, { oggi: "2027-01-28" })).toEqual([{ quando: "I mesi dopo", importo: "940,00 €", entro: "entro il 5" }]);
  });

  test("«I mesi dopo» si legge solo se ce ne saranno: con l'affitto che finisce prima, no", () => {
    const quando = (al: string, giornoDiScadenza = 5) => cambia([mese("2027-02")], { canone: 88000, giornoDiScadenza }, { al }).map((r) => r.quando);
    expect(quando("2027-02-28")).toEqual(["Febbraio 2027"]);
    expect(quando("2027-03-04")).toEqual(["Febbraio 2027"]);
    expect(quando("2027-03-05")).toEqual(["Febbraio 2027", "I mesi dopo"]);
    expect(quando("2027-03-20", 31)).toEqual(["Febbraio 2027"]);
  });

  test("un mese che col giorno giusto era dovuto, e non è aperto, si apre stanotte: l'anteprima lo dice", () => {
    // Attiva dal 6 gennaio: entro il 5 gennaio era già passato, entro il 10 no.
    expect(cambia([mese("2027-02")], { giornoDiScadenza: 10 }, { dal: "2026-06-01", attivaDal: "2027-01-06" })).toEqual([
      { quando: "Gennaio 2027", importo: "si apre stanotte, 910,00 €", entro: "entro il 10" },
      { quando: "Febbraio 2027", importo: "910,00 €", entro: "entro il 10, non più il 5" },
      { quando: "I mesi dopo", importo: "910,00 €", entro: "entro il 10" },
    ]);
  });
});

test("l'operatore legge prima la frase dei clienti, solo per il mese di oggi e se cambia", () => {
  const mesi = [mese("2027-01"), mese("2027-02", "28")];
  expect(fraseNelMese(mesi, { ...ADESSO, canone: 88000, giornoDiScadenza: 31 }, "2027-02-03")).toBe("Corretto da ƎE il 3 febbraio: prima era 910,00 €.");
  expect(fraseNelMese(mesi, { ...ADESSO, giornoDiScadenza: 31 }, "2027-02-03")).toBeNull();
  expect(fraseNelMese(mesi, { ...ADESSO, canone: 88000 }, "2027-03-03")).toBeNull();
});

// Revisione OCR della 6f: una consegna può saltare un mese, e «da gennaio ad aprile» direbbe che c'è anche febbraio.
test("i mesi di una consegna: di fila «da … a …», se no uno per uno", () => {
  const nome = (...mesi: string[]) => nomeDeiMesi(mesi.map((m) => `${m}-01`));
  expect(nome("2026-11", "2026-12", "2027-01")).toBe("Da novembre 2026 a gennaio 2027");
  expect(nome("2027-02", "2027-03", "2027-04")).toBe("Da febbraio ad aprile 2027");
  expect(nome("2027-01", "2027-03", "2027-04")).toBe("Gennaio 2027, marzo 2027 e aprile 2027");
});

describe("lo storico della casa", () => {
  test("solo ciò che è cambiato, con il totale quando ci sono gli oneri", () => {
    expect(cambiDellaCorrezione(ADESSO, { ...ADESSO, canone: 88000 })).toEqual(["Canone da 850,00 € a 880,00 €", "In tutto da 910,00 € a 940,00 € al mese"]);
    expect(cambiDellaCorrezione({ ...ADESSO, oneri: 0 }, { ...ADESSO, oneri: 0, canone: 88000 })).toEqual(["Canone da 850,00 € a 880,00 €"]);
    expect(cambiDellaCorrezione(ADESSO, { canone: 86000, oneri: 5000, giornoDiScadenza: 10 })).toEqual([
      "Canone da 850,00 € a 860,00 €",
      "Oneri accessori da 60,00 € a 50,00 €",
      "Giorno entro cui si paga dal 5 al 10",
    ]);
    expect(cambiDellaCorrezione({ ...ADESSO, giornoDiScadenza: 11 }, { ...ADESSO, giornoDiScadenza: 8 })).toEqual(["Giorno entro cui si paga dall'11 all'8"]);
  });
});

test("il modulo vuole tutti e tre i dati, scritti come capita", () => {
  expect(leggiLaCorrezione({ canone: "€ 1.180", oneri: "0", giornoDiScadenza: " 31 " })).toEqual({ dati: { canone: 118000, oneri: 0, giornoDiScadenza: 31 }, errori: {} });
  expect(leggiLaCorrezione({ canone: "880", oneri: "", giornoDiScadenza: "5" })).toEqual({ dati: null, errori: { oneri: "non-valido" } });
  expect(leggiLaCorrezione({ canone: "880", oneri: "60", giornoDiScadenza: "0" }).dati).toBeNull();
});

describe("dopo aver salvato", () => {
  test("la conferma dice che cosa è diverso", () => {
    expect(confermaDellaCorrezione(ADESSO, { ...ADESSO, canone: 88000 })).toBe("Canone corretto: da 910,00 € a 940,00 € al mese.");
    expect(confermaDellaCorrezione(ADESSO, { ...ADESSO, giornoDiScadenza: 10 })).toBe("Giorno corretto: si paga entro il 10, non più il 5.");
    expect(confermaDellaCorrezione(ADESSO, { ...ADESSO, canone: 88000, giornoDiScadenza: 1 })).toBe(
      "Canone corretto: da 910,00 € a 940,00 € al mese. Si paga entro il 1°, non più il 5.",
    );
    expect(confermaDellaCorrezione(ADESSO, { ...ADESSO, canone: 86000, oneri: 5000 })).toBe(
      "Canone corretto: canone 860,00 € e oneri 50,00 €, in tutto 910,00 € come prima.",
    );
  });

  test("chi arriva secondo legge chi l'ha corretto e quanto vale adesso", () => {
    expect(giaCorretto("Sara Bianchi", "2027-02-03", { ...ADESSO, canone: 88000 })).toBe(
      "Intanto Sara Bianchi ha corretto il canone il 3 febbraio: ora è 940,00 € al mese, entro il 5. Qui sotto ci sono i dati nuovi: se non sono ancora giusti, correggili.",
    );
  });
});
