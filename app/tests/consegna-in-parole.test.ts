import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { ibanInventato } from "../prova/iban-inventati";
import { compensoDaTrattenere } from "../src/lavoro/compenso";
import {
  appenaRegistrata,
  cambiatoIntanto,
  campiDalModulo,
  campoDi,
  chiHaRitirato,
  consegnatoAMano,
  contabileInSospeso,
  cosaImpedisce,
  giaConsegnato,
  ilCompenso,
  ilRiepilogo,
  inParole,
  mezzoDaUsare,
  statoDelBonifico,
  vaControllatoIlCompenso,
  type CampiDellaConsegna,
  type DaConsegnare,
  type Impedimento,
} from "../src/lavoro/consegna";

// La consegna in contanti (pezzo 6, sessione 6b; ticket .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md, scelte B,
// C, J, K e L): il conto per mese con le correzioni, che cosa impedisce di registrarla e le parole per dirlo. Niente
// database: le stesse funzioni nella pagina e sul server. Solo dati inventati: la storia 2, Via del Pratello 12.

const OGGI = "2027-02-05";
const FEBBRAIO = { id: "febbraio", mese: "2027-02-01", canone: 88_000, oneri: 6_000, incassato: 94_000, prima: { incassato: 0, preso: 0 }, daPrima: false };
const MARZO = { ...FEBBRAIO, id: "marzo", mese: "2027-03-01" };
const PRATELLO: DaConsegnare = {
  via: "Via del Pratello",
  civico: "12",
  interno: "2",
  comune: "Bologna",
  chi: "Marta Ferri",
  personaId: "marta",
  societaId: null,
  rappresentante: null,
  siConsegna: true,
  preferenza: "agenzia",
  conto: null,
  trattenuto: true,
  regola: { come: "percentuale-canone-e-spese", valore: 500, iva: "compresa" },
  contantiOggi: 0,
  incassi: [{ id: "i1", giorno: "2027-02-03", chi: "Chiara Monti", carta: null, parti: [{ meseId: "febbraio", importo: 94_000 }] }],
  mesi: [FEBBRAIO],
  caricate: [],
  ultima: null,
};
const campi = (altro: Partial<CampiDellaConsegna> = {}): CampiDellaConsegna => ({
  incassi: ["i1"],
  visto: "",
  fattura: "12/2027",
  correzioni: {},
  altraPersona: false,
  nome: "",
  delegaDel: "",
  controllata: false,
  mezzo: "contanti",
  contabile: "",
  preferenza: "agenzia",
  conto: "",
  ...altro,
});
const BONIFICO = { mezzo: "bonifico", contabile: "00000000-0000-4000-8000-00000000c0b1" } as const;
const DAVIDE = { altraPersona: true, nome: "Davide Serra", delegaDel: "2027-02-04", controllata: true };
const perche = (altro: Partial<CampiDellaConsegna> = {}, ora: Partial<DaConsegnare> = {}) => cosaImpedisce({ ...PRATELLO, ...ora }, campi(altro), OGGI);
const dice = (i: Impedimento | null) => (i ? inParole(i, PRATELLO.chi) : null);

describe("il conto per mese", () => {
  test("incassato, compenso e netto (storia 2, passo 1)", () => {
    expect(ilRiepilogo(PRATELLO, campi())).toEqual({
      righe: [{ id: "febbraio", mese: "2027-02-01", incassato: 94_000, calcolato: 4_700, compenso: 4_700, motivo: null, errore: null }],
      incassato: 94_000,
      compenso: 4_700,
      netto: 89_300,
      visto: "94000/89300",
    });
  });

  test("più incassi: un mese per riga, anche se un incasso ne paga due", () => {
    const due = {
      ...PRATELLO,
      mesi: [FEBBRAIO, MARZO],
      incassi: [
        { id: "i1", giorno: "2027-02-03", chi: "Chiara Monti", carta: null, parti: [{ meseId: "febbraio", importo: 50_000 }] },
        { id: "i2", giorno: "2027-02-05", chi: "Chiara Monti", carta: null, parti: [{ meseId: "febbraio", importo: 44_000 }, { meseId: "marzo", importo: 94_000 }] },
      ],
    };
    expect(ilRiepilogo(due, campi({ incassi: ["i1", "i2"] })).righe.map((r) => [r.mese, r.incassato, r.compenso])).toEqual([
      ["2027-02-01", 94_000, 4_700],
      ["2027-03-01", 94_000, 4_700],
    ]);
    expect(ilRiepilogo(due, campi({ incassi: ["i1"] }))).toMatchObject({ incassato: 50_000, compenso: 2_500, netto: 47_500 });
  });

  test("con un acconto già consegnato si trattiene solo il resto", () => {
    const resto = { mesi: [{ ...FEBBRAIO, prima: { incassato: 50_000, preso: 2_500 } }], incassi: [{ id: "i1", giorno: "2027-02-05", chi: "Chiara Monti", carta: null, parti: [{ meseId: "febbraio", importo: 44_000 }] }] };
    expect(ilRiepilogo({ ...PRATELLO, ...resto }, campi())).toMatchObject({ incassato: 44_000, compenso: 2_200, netto: 41_800 });
  });

  test("il compenso non trattenuto: niente compenso, e il numero della fattura non serve (scelta L)", () => {
    const nonTrattenuto = { trattenuto: false, regola: { come: null, valore: null, iva: null } };
    expect(ilRiepilogo({ ...PRATELLO, ...nonTrattenuto }, campi())).toMatchObject({ compenso: 0, netto: 94_000 });
    expect(perche({ fattura: "" }, nonTrattenuto)).toBeNull();
  });

  test("senza la regola il compenso non si sa (scelta K)", () => {
    const senza = { regola: { come: null, valore: null, iva: null } };
    expect(ilRiepilogo({ ...PRATELLO, ...senza }, campi())).toMatchObject({ incassato: 94_000, compenso: null, netto: null });
    expect(perche({}, senza)).toEqual({ perche: "regola" });
    expect(dice({ perche: "regola" })).toBe("Manca la regola del compenso: senza, non si sa quanto consegnare.");
  });

  test("incassato, compenso e netto tornano sempre al centesimo, anche corretti", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 3_000_000 }), fc.integer({ min: 0, max: 3_000_000 }), fc.integer({ min: 1, max: 10_000 }), (arrivato, scritto, valore) => {
        const ora: DaConsegnare = {
          ...PRATELLO,
          regola: { come: "percentuale-canone-e-spese", valore, iva: "da-aggiungere" },
          mesi: [{ ...FEBBRAIO, canone: arrivato, oneri: 0 }],
          incassi: [{ id: "i1", giorno: "2027-02-03", chi: "Chiara Monti", carta: null, parti: [{ meseId: "febbraio", importo: arrivato }] }],
        };
        const conto = ilRiepilogo(ora, campi({ correzioni: { febbraio: { compenso: (scritto / 100).toFixed(2).replace(".", ","), motivo: "sconto" } } }));
        if (scritto > arrivato) expect(conto).toMatchObject({ netto: null, righe: [{ errore: "troppo" }] });
        else expect(conto).toMatchObject({ compenso: scritto, netto: arrivato - scritto });
      }),
      { numRuns: 1_000 },
    );
  });
});

describe("il compenso corretto per quel mese (storia 2, passo 3)", () => {
  const corretto = (compenso: string, motivo = "sconto di febbraio") => ({ correzioni: { febbraio: { compenso, motivo } } });
  test("45,00 € con il motivo: a chi ritira vanno 895,00 €, e resta scritto quanto era", () => {
    expect(ilRiepilogo(PRATELLO, campi(corretto("45")))).toMatchObject({
      righe: [{ calcolato: 4_700, compenso: 4_500, motivo: "sconto di febbraio", errore: null }],
      netto: 89_500,
    });
    expect(perche(corretto("45"))).toBeNull();
  });
  test("senza motivo non si registra; con la stessa cifra il motivo non serve", () => {
    expect(perche(corretto("45", "  "))).toEqual({ perche: "motivo", meseId: "febbraio", mese: "2027-02-01" });
    expect(dice(perche(corretto("45", "")))).toBe("Scrivi perché il compenso di febbraio cambia.");
    expect(perche(corretto("47,00", ""))).toBeNull();
    expect(ilRiepilogo(PRATELLO, campi(corretto("47,00", "per sbaglio"))).righe[0]?.motivo).toBeNull();
  });
  test("mai più di quanto è arrivato, e una cifra che si legge", () => {
    expect(dice(perche(corretto("940,01")))).toBe("Il compenso di febbraio non può superare quanto è arrivato, 940,00 €.");
    for (const scritto of ["", "quaranta", "-45"]) expect(dice(perche(corretto(scritto))), scritto).toBe("Scrivi il compenso di febbraio, per esempio 47,00.");
  });
  test("a zero il compenso si toglie e la fattura non serve; tutto per il compenso, non resta niente da consegnare", () => {
    expect(perche({ ...corretto("0"), fattura: "" })).toBeNull();
    expect(dice(perche(corretto("940")))).toBe("Il compenso prende tutta la somma: non resta niente da consegnare. Si consegna con il prossimo incasso.");
  });
  test("vale solo per quel mese", () => {
    const due = { mesi: [FEBBRAIO, MARZO], incassi: [{ id: "i1", giorno: "2027-02-03", chi: "Chiara Monti", carta: null, parti: [{ meseId: "febbraio", importo: 94_000 }, { meseId: "marzo", importo: 94_000 }] }] };
    expect(ilRiepilogo({ ...PRATELLO, ...due }, campi(corretto("45"))).righe.map((r) => r.compenso)).toEqual([4_500, 4_700]);
  });
});

describe("che cosa impedisce di registrare, nell'ordine della pagina", () => {
  test("la fattura, obbligatoria se il compenso si trattiene (scelta L)", () => {
    expect(dice(perche({ fattura: " " }))).toBe("Scrivi il numero della fattura del compenso.");
    expect(dice(perche({ fattura: "boh" }))).toBe("Il numero della fattura ha almeno una cifra, per esempio 12/2027.");
    expect(perche({ fattura: "FPR 12/27" })).toBeNull();
  });
  test("niente spuntato, o l'incarico che non basta", () => {
    expect(dice(perche({ incassi: [] }))).toBe("Spunta che cosa consegni.");
    expect(perche({}, { siConsegna: false })).toEqual({ perche: "incarico" });
  });
  test("i contanti: 4.999,99 € passano, 5.000,00 € no, contando ciò che ha già ritirato oggi (scelta C)", () => {
    const grande = (netto: number, contantiOggi = 0) => ({
      trattenuto: false,
      contantiOggi,
      mesi: [{ ...FEBBRAIO, canone: netto, oneri: 0 }],
      incassi: [{ id: "i1", giorno: "2027-02-03", chi: "Chiara Monti", carta: null, parti: [{ meseId: "febbraio", importo: netto }] }],
    });
    expect(perche({}, grande(499_999))).toBeNull();
    expect(dice(perche({}, grande(500_000)))).toBe("In contanti si arriva al massimo a 4.999,99 € al giorno per persona. Per questa somma serve un bonifico.");
    expect(dice(perche({}, grande(200_000, 300_000)))).toBe(
      "In contanti si arriva al massimo a 4.999,99 € al giorno per persona, e oggi Marta Ferri ha già ricevuto 3.000,00 €. Per questa somma serve un bonifico.",
    );
    // Il conto è sul netto: con il compenso trattenuto 5.200 € incassati ne consegnano 4.940.
    expect(perche({}, { ...grande(520_000), trattenuto: true })).toBeNull();
  });
  test("chi ritira con la delega: nome e cognome, data, spunta (storia 2, passo 2)", () => {
    expect(perche(DAVIDE)).toBeNull();
    expect(dice(perche({ ...DAVIDE, nome: "Davide" }))).toBe("Scrivi nome e cognome di chi ritira.");
    expect(dice(perche({ ...DAVIDE, delegaDel: "" }))).toBe("Scrivi la data della delega.");
    expect(dice(perche({ ...DAVIDE, delegaDel: "2027-02-06" }))).toBe("La delega ha una data che deve ancora venire: ricontrollala sul foglio.");
    expect(dice(perche({ ...DAVIDE, controllata: false }))).toBe("Spunta che hai controllato la delega e il documento d'identità.");
    // Senza «Ritira un'altra persona» i suoi campi non contano.
    expect(perche({ ...DAVIDE, altraPersona: false, nome: "" })).toBeNull();
  });
  test("una società: la rappresenta qualcuno oggi, e la delega è sua", () => {
    const glicini = { chi: "Glicini Immobiliare S.r.l.", personaId: null, societaId: "glicini", rappresentante: null };
    const andrea = { id: "rappresentante", chi: "Andrea Conti", personaId: "andrea", dal: "2027-01-15" };
    expect(inParole(perche({}, glicini) ?? { perche: "regola" }, glicini.chi)).toBe("Glicini Immobiliare S.r.l. non ha un rappresentante oggi: senza, nessuno può ritirare.");
    expect(perche(DAVIDE, glicini)).toEqual({ perche: "rappresentante" });
    expect(perche({}, { ...glicini, rappresentante: andrea })).toBeNull();
    expect(inParole(perche({ ...DAVIDE, delegaDel: "2027-01-14" }, { ...glicini, rappresentante: andrea }) ?? { perche: "regola" }, glicini.chi)).toBe(
      "La delega è di prima del 15 gennaio 2027, quando Andrea Conti ha cominciato a rappresentare Glicini Immobiliare S.r.l.: ne serve una nuova.",
    );
  });
  test("un carattere che la ricevuta non può stampare: la pagina dice quale togliere, prima di registrare", () => {
    const corretto = (motivo: string) => ({ correzioni: { febbraio: { compenso: "45", motivo } } });
    expect(dice(perche(corretto("sconto 👍🏽 di febbraio")))).toBe("Togli «👍🏽» da «Perché»: sulla ricevuta non si può stampare.");
    expect(dice(perche({ fattura: "12/2027 ✔" }))).toBe("Togli «✔» dal numero della fattura: sulla ricevuta non si può stampare.");
    expect(dice(perche({ ...DAVIDE, nome: "李 娜" }))).toBe("Scrivi il nome in lettere latine: «李» sulla ricevuta non si può stampare.");
    expect(campoDi(perche(corretto("👍")) ?? { perche: "regola" })).toBe("motivo-febbraio");
    expect(campoDi(perche({ fattura: "12/2027 ✔" }) ?? { perche: "regola" })).toBe("fattura");
    // Ciò che si scrive davvero passa, anche con le lettere di un'altra lingua europea.
    expect(perche({ ...DAVIDE, nome: "Ștefan Đorđević-Müller", ...corretto("10 € – «caldaia», n° 3 … ½") })).toBeNull();
    // Dove non finisce sulla ricevuta non conta.
    expect(perche({ correzioni: { febbraio: { compenso: "0", motivo: "sconto" } }, fattura: "✔" })).toBeNull();
    expect(perche({ ...corretto("sconto"), nome: "李" })).toBeNull();
  });
  test("una delega già usata (la dice il server)", () => {
    expect(inParole({ perche: "delega-usata", giorno: "2027-02-05" }, "Marta Ferri")).toBe("Questa delega è già servita il 5 febbraio 2027. Vale per un ritiro solo: ne serve una nuova.");
  });
});

// Sessione 6e: il mezzo si trova già scelto, e con il bonifico serve la contabile (PRODUCT.md §10.3; DESIGN.md, «Consegna»).
describe("con un bonifico", () => {
  const grande = (netto: number, contantiOggi = 0): Partial<DaConsegnare> => ({
    trattenuto: false,
    contantiOggi,
    mesi: [{ ...FEBBRAIO, canone: netto, oneri: 0, incassato: netto }],
    incassi: [{ id: "i1", giorno: "2027-02-03", chi: "Chiara Monti", carta: null, parti: [{ meseId: "febbraio", importo: netto }] }],
  });
  const usa = (ora: Partial<DaConsegnare>, scelto: "contanti" | "bonifico" | null = null) => {
    const tutto = { ...PRATELLO, ...ora };
    return mezzoDaUsare(tutto, ilRiepilogo(tutto, campi()).netto, scelto);
  };
  test("è già scelto se chi riceve lo preferisce; si può cambiare per questa volta", () => {
    expect(usa({})).toEqual({ mezzo: "contanti", soloBonifico: false });
    expect(usa({ preferenza: null })).toEqual({ mezzo: "contanti", soloBonifico: false });
    expect(usa({ preferenza: "bonifico" })).toEqual({ mezzo: "bonifico", soloBonifico: false });
    expect(usa({ preferenza: "bonifico" }, "contanti")).toEqual({ mezzo: "contanti", soloBonifico: false });
    expect(usa({}, "bonifico")).toEqual({ mezzo: "bonifico", soloBonifico: false });
  });
  test("da 5.000 € in su, anche contando i contanti di oggi, resta solo lui", () => {
    expect(usa(grande(499_999))).toEqual({ mezzo: "contanti", soloBonifico: false });
    expect(usa(grande(500_000))).toEqual({ mezzo: "bonifico", soloBonifico: true });
    expect(usa(grande(200_000, 300_000), "contanti")).toEqual({ mezzo: "bonifico", soloBonifico: true });
    // Senza la regola la cifra non si sa: vale la preferenza.
    expect(usa({ regola: { come: null, valore: null, iva: null } })).toEqual({ mezzo: "contanti", soloBonifico: false });
  });
  test("senza la contabile non si registra, e si dice che cosa serve; dopo la fattura, nell'ordine della pagina", () => {
    expect(perche(BONIFICO)).toBeNull();
    expect(dice(perche({ mezzo: "bonifico" }))).toBe("Carica la contabile del bonifico: il PDF della banca, una schermata o una foto del foglio.");
    expect(perche({ mezzo: "bonifico", fattura: "" })).toEqual({ perche: "fattura", manca: true });
    expect(campoDi({ perche: "contabile" })).toBe("contabile");
    expect(inParole({ perche: "contabile", sparita: true }, "Marta Ferri")).toBe("La contabile non c'è più: caricala di nuovo.");
  });
  test("il limite dei contanti non vale, la delega nemmeno: i soldi arrivano a chi li riceve", () => {
    expect(perche(BONIFICO, grande(900_000, 300_000))).toBeNull();
    expect(perche({ ...BONIFICO, altraPersona: true })).toBeNull();
    // In contanti la contabile non serve.
    expect(perche({ contabile: "" })).toBeNull();
  });
  test("una società senza rappresentante: nessuno potrebbe premere «Ricevuto»", () => {
    const glicini = { chi: "Glicini Immobiliare S.r.l.", personaId: null, societaId: "glicini", rappresentante: null };
    expect(inParole(perche(BONIFICO, glicini) ?? { perche: "regola" }, glicini.chi)).toBe("Glicini Immobiliare S.r.l. non ha un rappresentante oggi: senza, nessuno può confermare il bonifico.");
  });
  test("dal modulo: il mezzo, la contabile, la preferenza e il conto in banca che la pagina mostrava", () => {
    const modulo = new FormData();
    expect(campiDalModulo(modulo)).toMatchObject({ mezzo: "contanti", contabile: "", preferenza: "agenzia", conto: "" });
    for (const [nome, valore] of Object.entries({ mezzo: "bonifico", contabile: BONIFICO.contabile, preferenza: "bonifico", conto: "k1" })) modulo.append(nome, valore);
    expect(campiDalModulo(modulo)).toMatchObject({ ...BONIFICO, preferenza: "bonifico", conto: "k1" });
  });
  test("dopo: a chi è andato, e se è stato confermato", () => {
    const c = { chi: "Marta Ferri", ritira: "Marta Ferri", delegaDel: null, rappresentante: null, mezzo: "bonifico" as const };
    expect(chiHaRitirato(c)).toBe("Inviata con bonifico a Marta Ferri.");
    expect(chiHaRitirato(c, true)).toBe("Inviata con bonifico a Marta Ferri.");
    expect(chiHaRitirato({ ...c, chi: "Glicini Immobiliare S.r.l.", rappresentante: "Andrea Conti" })).toBe("Inviata con bonifico a Glicini Immobiliare S.r.l.");
    expect(statoDelBonifico({ ...c, conferma: null }, OGGI)).toBe("Manca il «Ricevuto» di Marta Ferri.");
    expect(statoDelBonifico({ ...c, chi: "Glicini Immobiliare S.r.l.", rappresentante: "Andrea Conti", conferma: null }, OGGI)).toBe("Manca il «Ricevuto» di chi rappresenta Glicini Immobiliare S.r.l.");
    expect(statoDelBonifico({ ...c, conferma: { da: "Marta Ferri", il: "2027-02-05T08:42:00Z" } }, OGGI)).toBe("«Ricevuto» di Marta Ferri alle 9:42.");
    expect(statoDelBonifico({ ...c, conferma: { da: "Marta Ferri", il: "2027-02-05T08:42:00Z" } }, "2027-02-08")).toBe("«Ricevuto» di Marta Ferri il 5 febbraio alle 9:42.");
  });
  test("chi arriva secondo legge che è partito un bonifico", () => {
    const gia = { da: "Sara Bianchi", il: "2027-02-05T10:12:00Z", importo: 89_500, ritira: "Marta Ferri", mezzo: "bonifico" as const };
    expect(giaConsegnato(gia, OGGI)).toBe("Già consegnato con bonifico: 895,00 € a Marta Ferri. L'ha registrato Sara Bianchi alle 11:12.");
  });
});

describe("prima di mandare altri soldi (fine del pezzo 6)", () => {
  // Le 11:12 dell'8 febbraio 2027, a Roma.
  const elena = { id: "c1", da: "Elena Riva", mia: false, il: "2027-02-08T10:12:00Z" };

  test("una contabile caricata e mai registrata: il bonifico può essere già partito", () => {
    expect(contabileInSospeso([elena], "2027-02-08")).toBe(
      "Elena Riva ha caricato una contabile per questa casa alle 11:12, e non è in nessuna consegna registrata. Prima di mandare altri soldi controlla se il bonifico è già partito.",
    );
    expect(contabileInSospeso([elena, { ...elena, mia: true, il: "2027-02-08T11:00:00Z" }], "2027-02-09")).toBe(
      "Hai caricato una contabile per questa casa l'8 febbraio alle 12:00, e non è in nessuna consegna registrata. Prima di mandare altri soldi controlla se il bonifico è già partito.",
    );
    expect(contabileInSospeso([], "2027-02-08")).toBeNull();
  });

  test("un canone segnato da una ricevuta di carta può essere già stato consegnato, a mano", () => {
    const [diCarta, normale] = [{ carta: 12 }, { carta: null }];
    expect(consegnatoAMano([normale])).toBeNull();
    expect(consegnatoAMano([normale, diCarta])).toBe("Pagato con la ricevuta di carta n.\u00a012: controlla che non sia già stato consegnato a mano.");
    expect(consegnatoAMano([diCarta, { carta: 15 }])).toBe("Pagati con le ricevute di carta n.\u00a012 e 15: controlla che non siano già stati consegnati a mano.");
  });

  test("un mese da prima di Connetto con la cifra fissa: il compenso può essere già stato preso", () => {
    const fisso = { trattenuto: true, regola: { come: "fisso", valore: 5_000, iva: "compresa" } } as const;
    const daPrima = { ...FEBBRAIO, daPrima: true };
    expect(vaControllatoIlCompenso(fisso, daPrima, 5_000)).toBe(true);
    expect(vaControllatoIlCompenso(fisso, FEBBRAIO, 5_000)).toBe(false);
    // Una percentuale segue ciò che è arrivato in Connetto.
    expect(vaControllatoIlCompenso(PRATELLO, daPrima, 4_700)).toBe(false);
    expect(vaControllatoIlCompenso({ ...fisso, trattenuto: false }, daPrima, 0)).toBe(false);
    // Una parte del mese è già consegnata: se la cifra fissa è già tutta contata non c'è niente da controllare; se il primo
    // acconto era più basso, quello che manca si propone adesso, e il dubbio torna.
    const dopo = (incassato: number, preso: number) => ({ ...daPrima, prima: { incassato, preso } });
    const propone = (mese: typeof daPrima) => compensoDaTrattenere(fisso.regola, mese, mese.prima, 40_000);
    expect(vaControllatoIlCompenso(fisso, dopo(40_000, 5_000), propone(dopo(40_000, 5_000)))).toBe(false);
    expect(propone(dopo(3_000, 3_000))).toBe(2_000);
    expect(vaControllatoIlCompenso(fisso, dopo(3_000, 3_000), propone(dopo(3_000, 3_000)))).toBe(true);
  });
});

// Fine del pezzo 6: un invio non è arrivato, o è stato rifiutato per un altro motivo, e la pagina riletta non è più quella.
describe("che cosa è cambiato intanto", () => {
  const inviati = campi({ visto: ilRiepilogo(PRATELLO, campi()).visto });
  const DI_MARZO = { id: "i2", giorno: "2027-03-03", chi: "Chiara Monti", carta: null, parti: [{ meseId: "marzo", importo: 94_000 }] };

  test("niente, anche se intanto c'è un altro mese da consegnare o è cambiato ciò che non riguarda questi soldi", () => {
    expect(cambiatoIntanto(PRATELLO, inviati)).toBe("");
    expect(cambiatoIntanto({ ...PRATELLO, mesi: [FEBBRAIO, MARZO], incassi: [...PRATELLO.incassi, DI_MARZO] }, inviati)).toBe("");
    expect(cambiatoIntanto({ ...PRATELLO, contantiOggi: 100_000 }, inviati)).toBe("");
    // Mai scelta o «in agenzia» è lo stesso.
    expect(cambiatoIntanto({ ...PRATELLO, preferenza: null }, inviati)).toBe("");
  });

  test("il conto, come chi riceve vuole i soldi, o il mezzo che non si può più usare", () => {
    expect(cambiatoIntanto({ ...PRATELLO, regola: { come: "percentuale-canone-e-spese", valore: 600, iva: "compresa" } }, inviati)).toBe("il conto");
    expect(cambiatoIntanto({ ...PRATELLO, preferenza: "bonifico" }, inviati)).toBe("come Marta Ferri riceve i soldi");
    // Elena le ha dato altri contanti per un'altra casa: questi possono andare solo con bonifico.
    expect(cambiatoIntanto({ ...PRATELLO, contantiOggi: 450_000 }, inviati)).toBe("il mezzo");
    expect(cambiatoIntanto({ ...PRATELLO, incassi: [], preferenza: "bonifico" }, inviati)).toBe("il conto e come Marta Ferri riceve i soldi");
  });

  // Sessione 7d: senza dirlo, dopo la rete caduta «Riprova» registrava un bonifico mandato sull'IBAN di prima.
  test("il conto in banca di chi riceve, solo con un bonifico", () => {
    const conto = { id: "k2", intestatario: "Marta Ferri", iban: ibanInventato("MARTA 2"), giorno: OGGI };
    const conBonifico = { ...inviati, ...BONIFICO };
    expect(cambiatoIntanto({ ...PRATELLO, conto }, { ...conBonifico, conto: "k2" })).toBe("");
    expect(cambiatoIntanto({ ...PRATELLO, conto }, { ...conBonifico, conto: "k1" })).toBe("il conto in banca di Marta Ferri");
    // Anche se prima non c'era, o se adesso non c'è più.
    expect(cambiatoIntanto({ ...PRATELLO, conto }, conBonifico)).toBe("il conto in banca di Marta Ferri");
    expect(cambiatoIntanto(PRATELLO, { ...conBonifico, conto: "k1" })).toBe("il conto in banca di Marta Ferri");
    expect(cambiatoIntanto({ ...PRATELLO, conto }, { ...inviati, conto: "k1" })).toBe("");
  });
});

describe("il modulo e chi arriva secondo", () => {
  test("dal modulo: la correzione conta solo se è aperta, e il testo troppo lungo si taglia", () => {
    const modulo = new FormData();
    for (const [nome, valore] of [
      ["incassi", "i1"],
      ["incassi", "i2"],
      ["visto", "94000/89500"],
      ["fattura", "12/2027"],
      ["correggi", "febbraio"],
      ["compenso-febbraio", "45"],
      ["motivo-febbraio", "sconto di febbraio"],
      ["compenso-marzo", "1"],
      ["altra-persona", "si"],
      ["nome", "D".repeat(5_000)],
      ["delega-del", "2027-02-04"],
      ["controllata", "si"],
    ] as const)
      modulo.append(nome, valore);
    const letto = campiDalModulo(modulo);
    expect(letto).toMatchObject({
      incassi: ["i1", "i2"],
      visto: "94000/89500",
      fattura: "12/2027",
      correzioni: { febbraio: { compenso: "45", motivo: "sconto di febbraio" } },
      altraPersona: true,
      delegaDel: "2027-02-04",
      controllata: true,
    });
    expect(Object.keys(letto.correzioni)).toEqual(["febbraio"]);
    expect(letto.nome.length).toBeLessThan(200);
  });
  test("chi arriva secondo legge chi, a che ora, quanto e a chi (storia 2, passo 5)", () => {
    const gia = { da: "Sara Bianchi", il: "2027-02-05T10:12:00Z", importo: 89_500, ritira: "Davide Serra", mezzo: "contanti" as const };
    expect(giaConsegnato(gia, OGGI)).toBe("Già consegnato: 895,00 € a Davide Serra. L'ha registrato Sara Bianchi alle 11:12.");
    expect(giaConsegnato(gia, "2027-02-08")).toBe("Già consegnato: 895,00 € a Davide Serra. L'ha registrato Sara Bianchi il 5 febbraio alle 11:12.");
  });

  test("i caratteri che non si vedono non entrano: uno, copiato con il numero della fattura, rovescia la cifra sulla ricevuta", () => {
    const modulo = new FormData();
    modulo.append("correggi", "gennaio");
    modulo.append("fattura", "12/2027\u202E");
    modulo.append("nome", "Davide\u2066 Serra\u200B");
    modulo.append("motivo-gennaio", "sconto\u200F di\tgennaio");
    const letto = campiDalModulo(modulo);
    expect([letto.fattura, letto.nome, letto.correzioni.gennaio?.motivo]).toEqual(["12/2027", "Davide Serra", "sconto di gennaio"]);
    modulo.set("fattura", "\u200B\u2069");
    expect(campiDalModulo(modulo).fattura).toBe("");
    // Il segno che la tastiera delle emoji mette dopo «®»: non si vede, e il messaggio direbbe di togliere «».
    modulo.set("motivo-gennaio", "sconto Vaillant\u00AE\uFE0F");
    expect(campiDalModulo(modulo).correzioni.gennaio?.motivo).toBe("sconto Vaillant\u00AE");
  });
});

describe("la consegna registrata", () => {
  const marta = { chi: "Marta Ferri", ritira: "Marta Ferri", delegaDel: null, rappresentante: null, mezzo: "contanti" as const };
  test("«adesso» solo per chi l'ha appena registrata: riaperta dopo, o da un altro computer, non dice di dare i soldi", () => {
    const c = { mia: true, il: "2027-02-05T10:12:00Z" };
    expect(appenaRegistrata(c, new Date("2027-02-05T10:12:01Z"))).toBe(true);
    expect(appenaRegistrata(c, new Date("2027-02-05T10:41:59Z"))).toBe(true);
    expect(appenaRegistrata(c, new Date("2027-02-05T10:42:00Z"))).toBe(false);
    expect(appenaRegistrata({ ...c, mia: false }, new Date("2027-02-05T10:12:01Z"))).toBe(false);
    const davide = { ...marta, ritira: "Davide Serra", delegaDel: "2027-02-04" };
    expect(chiHaRitirato(davide, true)).toBe("Ritira Davide Serra, per delega di Marta Ferri del 4 febbraio 2027.");
  });
  test("il compenso, come sul foglio: «nessuno» se non si trattiene, e mai un meno davanti allo zero", () => {
    expect([ilCompenso(false, 0), ilCompenso(true, 0), ilCompenso(true, 4_700)]).toEqual(["nessuno", "0,00 €", "− 47,00 €"]);
  });
  test("chi ha ritirato, e per chi", () => {
    expect(chiHaRitirato(marta)).toBe("Ritirata da Marta Ferri.");
    expect(chiHaRitirato({ ...marta, ritira: "Davide Serra", delegaDel: "2027-02-04" })).toBe("Ritirata da Davide Serra, per delega di Marta Ferri del 4 febbraio 2027.");
    const glicini = { chi: "Glicini Immobiliare S.r.l.", ritira: "Andrea Conti", delegaDel: null, rappresentante: "Andrea Conti", mezzo: "contanti" as const };
    expect(chiHaRitirato(glicini)).toBe("Ritirata da Andrea Conti, per Glicini Immobiliare S.r.l.");
    expect(chiHaRitirato({ ...glicini, ritira: "Davide Serra", delegaDel: "2027-02-08" })).toBe("Ritirata da Davide Serra, per Glicini Immobiliare S.r.l., per delega di Andrea Conti dell'8 febbraio 2027.");
  });
});
