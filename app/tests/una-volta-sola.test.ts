import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ATTESA_MASSIMA, inviaUnaVolta } from "../src/lavoro/una-volta-sola";

// La parte del browser di «una volta sola» (sessione 5b, scelta B): quando non si sa se il server ha registrato, la risposta
// è «incerto», e la pagina controlla da sola invece di far premere di nuovo. Le risposte certe passano come sono.

const INCERTO = { esito: "incerto" };
const erroreDiRotta = (status: number) => ({ status, statusText: "", internal: false, data: "" });

describe("l'invio dal browser", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("la risposta del server passa com'è, anche il rimando a «Incasso registrato» e un indirizzo che non c'è", async () => {
    expect(await inviaUnaVolta(() => Promise.resolve({ esito: "cambiato" }))).toEqual({ esito: "cambiato" });
    const rimando = new Response(null, { status: 302, headers: { Location: "/lavoro" } });
    await expect(inviaUnaVolta(() => Promise.reject(rimando as unknown as Error))).rejects.toBe(rimando);
    const nonTrovata = erroreDiRotta(404);
    await expect(inviaUnaVolta(() => Promise.reject(nonTrovata as unknown as Error))).rejects.toBe(nonTrovata);
  });

  test("la rete che cade, un errore del server o una risposta che non arriva: non si sa", async () => {
    expect(await inviaUnaVolta(() => Promise.reject(new TypeError("Failed to fetch")))).toEqual(INCERTO);
    expect(await inviaUnaVolta(() => Promise.reject(erroreDiRotta(502) as unknown as Error))).toEqual(INCERTO);
    const mai = inviaUnaVolta(() => new Promise(() => undefined));
    await vi.advanceTimersByTimeAsync(ATTESA_MASSIMA);
    expect(await mai).toEqual(INCERTO);
  });

  test("due volte di fila non si sa: sono due risposte diverse, se no la pagina non ricontrolla la seconda", async () => {
    const caduta = () => inviaUnaVolta(() => Promise.reject(new TypeError("Failed to fetch")));
    expect(await caduta()).not.toBe(await caduta());
  });
});
