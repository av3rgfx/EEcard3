import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { expect, test } from "vitest";
import type { CasaDaAvvisare } from "../src/lavoro/conto.server";
import { ConfermaDelConto } from "../src/lavoro/conto-per-i-bonifici";

// Che cosa legge Sara dopo aver cambiato un conto (sessione 7d): solo cose vere. Chi ha già pagato il mese non vede ancora il conto
// nuovo nella sua casa; di una società in affitto non resta scritto niente nella scheda della casa.
const dice = (...case_: CasaDaAvvisare[]) => {
  const Stub = createRoutesStub([{ path: "/", Component: () => createElement(ConfermaDelConto, { esito: { fatto: "cambiato", case: case_ } }) }]);
  return renderToString(createElement(Stub))
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
};
const TIGLI: CasaDaAvvisare = { casaId: "a", indirizzo: "Via dei Tigli 14, int. 3, Bologna", inquilini: ["Luca Benassi"], societa: [] };
const PRATELLO: CasaDaAvvisare = { casaId: "b", indirizzo: "Via del Pratello 3, Bologna", inquilini: [], societa: ["Studio Verdi S.a.s."] };
const NELLA_SCHEDA = "resta scritto nella scheda della casa";
const NON_RESTA = "Per una società non resta scritto da nessuna parte: segnatela adesso.";

test("chi abita: resta scritto nella scheda della casa, e chi ha già pagato il mese va avvisato", () => {
  const testo = dice(TIGLI);
  expect(testo).toContain(NELLA_SCHEDA);
  expect(testo).toContain("Chi ha già pagato questo mese legge questo conto, in Connetto, dal mese prossimo");
  expect(testo).not.toContain(NON_RESTA);
});
test("una società in affitto: non resta scritto da nessuna parte, e lo dice", () => {
  expect(dice(PRATELLO)).toContain(NON_RESTA);
  expect(dice(PRATELLO)).not.toContain(NELLA_SCHEDA);
  const insieme = dice(TIGLI, PRATELLO);
  expect(insieme).toContain(NELLA_SCHEDA);
  expect(insieme).toContain(NON_RESTA);
});
