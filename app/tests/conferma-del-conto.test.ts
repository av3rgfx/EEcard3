import { createElement, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { expect, test } from "vitest";
import { ibanInventato } from "../prova/iban-inventati";
import type { CasaDaAvvisare } from "../src/lavoro/conto.server";
import { ConfermaDelConto, FoglioDelConto } from "../src/lavoro/conto-per-i-bonifici";

// Che cosa legge Sara dopo aver cambiato un conto (sessione 7d): solo cose vere. Chi ha già pagato il mese non vede ancora il conto
// nuovo nella sua casa; di una società in affitto non resta scritto niente nella scheda della casa.
const inParole = (pagina: ReactNode) => {
  const Stub = createRoutesStub([{ path: "/", Component: () => pagina }]);
  return renderToString(createElement(Stub))
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
};
const giaQuesto = (...case_: CasaDaAvvisare[]) => inParole(createElement(ConfermaDelConto, { esito: { fatto: "uguale", case: case_ } }));
const dice = (...case_: CasaDaAvvisare[]) => inParole(createElement(ConfermaDelConto, { esito: { fatto: "cambiato", case: case_ } }));
const TIGLI: CasaDaAvvisare = { casaId: "a", indirizzo: "Via dei Tigli 14, int. 3, Bologna", inquilini: ["Luca Benassi"], societa: [] };
const PRATELLO: CasaDaAvvisare = { casaId: "b", indirizzo: "Via del Pratello 3, Bologna", inquilini: [], societa: ["Studio Verdi S.a.s."] };
const NELLA_SCHEDA = "resta scritto nella scheda della casa";
const NON_RESTA = "Per una società non resta scritto da nessuna parte: segnatela adesso.";

test("chi abita: resta scritto nella scheda della casa, e chi ha già pagato il mese va avvisato", () => {
  const testo = dice(TIGLI);
  expect(testo).toContain(NELLA_SCHEDA);
  // Anche chi ha pagato in anticipo il mese che viene, e chi deve ancora entrare.
  expect(testo).toContain("In Connetto questo conto lo legge chi ha l'account, è già in affitto e deve ancora pagare. Chi ha già pagato lo trova dal primo mese da pagare");
  expect(testo).not.toContain(NON_RESTA);
});
test("una società in affitto: non resta scritto da nessuna parte, e lo dice", () => {
  expect(dice(PRATELLO)).toContain(NON_RESTA);
  expect(dice(PRATELLO)).not.toContain(NELLA_SCHEDA);
  const insieme = dice(TIGLI, PRATELLO);
  expect(insieme).toContain(NELLA_SCHEDA);
  expect(insieme).toContain(NON_RESTA);
});
// Dopo una risposta persa Sara riscrive lo stesso conto: chi va avvisato lo deve leggere anche allora (sessione 7m).
test("«È già questo il conto»: chi non ha ancora il foglio c'è lo stesso", () => {
  expect(giaQuesto(TIGLI)).toMatch(/È già questo il conto: non è cambiato niente\. .*«Dove si paga» con questo conto va dato a chi paga qui .*Luca Benassi/);
  expect(giaQuesto().trim()).toBe("È già questo il conto: non è cambiato niente.");
});
// Un conto può servire solo per le consegne, con la casa che paga in agenzia: prima di salvare non si promette niente a nessuno.
test("prima di cambiarlo: «se qualcuno paga su questo conto»", () => {
  const adesso = { id: "c", intestatario: "Marta Ferri", iban: ibanInventato("MARTA1"), giorno: "2027-03-03", verificatoCon: "foglio-della-banca" as const, davanti: "Marta Ferri", da: "Sara Bianchi" };
  const testo = inParole(createElement(FoglioDelConto, { chi: "Marta Ferri", di: null, davanti: "m", adesso, cambiatoIntanto: false, risposta: null, chiudi: () => undefined, occupato: false }));
  expect(testo).toContain("Se qualcuno paga su questo conto, appena salvi trovi a chi ridare «Dove si paga» e chi avvisare.");
  expect(testo).not.toContain("torna da consegnare");
});
