import { describe, expect, test } from "vitest";
import { bonificoInParole, consegnaInRitardo, inAnticipoVanno, leggiLArrivo, mancheranno, paginaDelBonifico, soldiInParole, type SoldiScritti } from "../src/lavoro/bonifico.ts";
import type { MeseDaIncassare } from "../src/lavoro/incasso.ts";

// Le parole di «Registra il bonifico» (sessione 7b; DESIGN.md, «Testi e forme dell'agente nella sessione 7b»). Dati inventati.

const mese = (quale: string, dovuto: number, pagato = 0): MeseDaIncassare => ({ mese: quale, scadenza: `${quale.slice(0, 7)}-05`, dovuto, pagato, aperto: true });
const MARZO = mese("2027-03-01", 80_000);
const APRILE = mese("2027-04-01", 80_000);
const SCRITTO: SoldiScritti = {
  id: "1", come: "bonifico", arrivato: "2027-03-04", scritto: "2027-03-05", importo: 79_000, mesi: ["2027-03-01"], stessoAffitto: true,
  chi: "Davide Russo", da: "Sara Bianchi", altraCasa: null, ricevuta: { numero: 3, anno: 2027, carta: null, blocchetto: null },
};

describe("quanto mancherà", () => {
  test("di meno: si dice quanto manca, e perché si registra lo stesso solo se l'incarico non ammette i parziali", () => {
    expect(mancheranno(79_000, [MARZO], true)).toBe("Mancheranno 10,00 €.");
    expect(mancheranno(79_000, [MARZO], false)).toBe("Mancheranno 10,00 €. L'incarico non ammette i parziali, ma questi soldi sono già arrivati: si registrano così, e il resto resta da pagare.");
  });
  test("con due mesi spuntati si dice di quale", () => {
    expect(mancheranno(159_000, [MARZO, APRILE], true)).toMatch(/aprile/i);
  });
  test("la cifra giusta, o di più, non dice niente", () => {
    expect(mancheranno(80_000, [MARZO], false)).toBeNull();
    expect(mancheranno(81_000, [MARZO], false)).toBeNull();
  });
});

describe("quanto va su un mese che deve ancora venire (sessione 7m)", () => {
  const oggi = "2027-03-05";
  test("marzo e aprile insieme: si dice quanto va su aprile, in anticipo; con un acconto quanto ci arriva davvero", () => {
    expect(inAnticipoVanno(160_000, [MARZO, APRILE], oggi)).toBe("800,00 € vanno su aprile, in anticipo.");
    expect(inAnticipoVanno(102_500, [APRILE, MARZO], oggi)).toBe("225,00 € vanno su aprile, in anticipo.");
    expect(inAnticipoVanno(80_100, [MARZO, APRILE], oggi)).toBe("1,00 € va su aprile, in anticipo.");
  });
  test("se ad aprile non arriva niente, se è di più, o se il mese è uno solo, non si dice niente", () => {
    expect(inAnticipoVanno(80_000, [MARZO, APRILE], oggi)).toBeNull();
    expect(inAnticipoVanno(160_001, [MARZO, APRILE], oggi)).toBeNull();
    expect(inAnticipoVanno(80_000, [APRILE], oggi)).toBeNull();
    expect(inAnticipoVanno(160_000, [MARZO, APRILE], "2027-04-01")).toBeNull();
  });
});

describe("la consegna dopo un bonifico registrato tardi", () => {
  test("il termine parte dal giorno di arrivo: l'ultimo giorno è ancora in tempo, quello dopo no", () => {
    expect(consegnaInRitardo("2027-03-04", 10, "2027-03-14")).toBeNull();
    expect(consegnaInRitardo("2027-03-04", 10, "2027-03-15")).toBe("2027-03-14");
  });
  test("attraversa il mese e l'ora legale; senza un termine non c'è ritardo", () => {
    expect(consegnaInRitardo("2027-03-20", 10, "2027-03-31")).toBe("2027-03-30");
    expect(consegnaInRitardo("2026-12-28", 10, "2027-02-01")).toBe("2027-01-07");
    expect(consegnaInRitardo("2027-01-01", null, "2027-12-31")).toBeNull();
  });
});

describe("l'anno sbagliato", () => {
  // Il giorno giusto con l'anno di prima, per ogni giorno di quattro anni e per ogni bonifico arrivato fino a un mese prima.
  test("l'anno di prima al posto di questo si ferma sempre, anche a gennaio e negli anni bisestili", () => {
    const giorno = (da: string, piu: number) => new Date(Date.parse(da) + piu * 86_400_000).toISOString().slice(0, 10);
    const passati: string[] = [];
    for (let n = 0; n < 4 * 365 + 1; n++) {
      const oggi = giorno("2027-01-01", n);
      for (let fa = 0; fa <= 31; fa++) {
        const giusto = giorno(oggi, -fa);
        expect(leggiLArrivo(giusto, oggi).arrivato).toBe(giusto);
        const sbagliato = `${String(Number(giusto.slice(0, 4)) - 1)}${giusto.slice(4)}`;
        if (leggiLArrivo(sbagliato, oggi).arrivato) passati.push(`${sbagliato} il ${oggi}`);
      }
    }
    expect(passati).toEqual([]);
  });
});

describe("i soldi già scritti", () => {
  const parole = (s: Partial<SoldiScritti>) => soldiInParole({ ...SCRITTO, ...s }, "2027-03-08");
  test("un bonifico: quando è arrivato, per quale mese, da chi, chi l'ha scritto e la sua ricevuta", () => {
    expect(parole({})).toEqual({ cosa: "con un bonifico arrivato il 4 marzo, per marzo 2027", dettaglio: "Da Davide Russo · scritto da Sara Bianchi il 5 marzo · ricevuta n.\u00a03/2027" });
  });
  test("di un altro anno si dice l'anno; di un'altra casa si dice quale", () => {
    expect(parole({ arrivato: "2026-12-31", scritto: "2027-01-04", mesi: ["2026-12-01"], altraCasa: { via: "Via del Pratello", civico: "3", interno: "2", comune: "Bologna" } })).toEqual({
      cosa: "con un bonifico arrivato il 31 dicembre 2026, per dicembre 2026",
      dettaglio: "Da Davide Russo, per Via del Pratello 3, int. 2, Bologna · scritto da Sara Bianchi il 4 gennaio · ricevuta n.\u00a03/2027",
    });
  });
  test("tre mesi di fila si leggono come si dicono", () => {
    expect(parole({ mesi: ["2027-02-01", "2027-03-01", "2027-04-01"] }).cosa).toBe("con un bonifico arrivato il 4 marzo, per i mesi da febbraio ad aprile 2027");
  });
  test("in contanti, confermati da chi possiede, mandati da ƎE", () => {
    expect(parole({ come: "contanti" }).cosa).toBe("in contanti il 4 marzo, per marzo 2027");
    expect(parole({ come: "a-chi-possiede", chi: "Marta Ferri", da: null, arrivato: null, ricevuta: null })).toEqual({ cosa: "arrivati a Marta Ferri, per marzo 2027", dettaglio: "Confermato il 5 marzo" });
    expect(parole({ come: "mandato", chi: "Marta Ferri", ricevuta: null })).toEqual({ cosa: "mandati da ƎE a Marta Ferri con bonifico il 4 marzo, per marzo 2027", dettaglio: "Scritto da Sara Bianchi il 5 marzo" });
  });
});

describe("perché non si registra", () => {
  test("di più: mai «scrivi un'altra cifra»", () => {
    const frase = bonificoInParole({ perche: "troppo", totale: 80_000, inPiu: 1_000 }, "Davide Russo");
    expect(frase).toContain("Sono 10,00 € più di quanto manca: mancano 800,00 €. Non scrivere una cifra diversa da quella della banca.");
    expect(frase).not.toContain("si dà indietro");
  });
  test("ogni altro perché ha la sua frase", () => {
    for (const perche of ["altri-soldi", "importo", "giorno-d-arrivo", "giorno-futuro", "giorno-lontano"] as const) expect(bonificoInParole({ perche }, "Davide Russo")).toMatch(/\.$/);
  });
});

test("l'indirizzo dice da dove si è partiti solo se è la casa", () => {
  const di = { personaId: "p", casaId: "c", locazioneId: null };
  expect(paginaDelBonifico(di)).toBe("/lavoro/persone/p/bonifico?casa=c");
  expect(paginaDelBonifico({ ...di, locazioneId: "l", daCasa: true, modulo: "m" })).toBe("/lavoro/persone/p/bonifico?casa=c&locazione=l&da=casa&modulo=m");
  expect(paginaDelBonifico({ ...di, societaId: "s" })).toBe("/lavoro/persone/p/bonifico?casa=c&societa=s");
});
