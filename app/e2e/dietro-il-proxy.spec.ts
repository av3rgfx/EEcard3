import { expect, test } from "@playwright/test";

// Su Scalingo il collegamento https finisce nel proxy d'ingresso, che passa la richiesta all'app in chiaro con
// X-Forwarded-Proto: https; il browser manda Origin https://… (visto all'accensione, 19/12/2026). Se l'app non lo sa
// rifiuta ogni modulo (400, il controllo d'origine di React Router) e i suoi cookie escono senza Secure.
const comeDalProxy = (indirizzo: string) => ({ origin: indirizzo.replace("http://", "https://"), "x-forwarded-proto": "https" });
const cookieDi = (intestazioni: { name: string; value: string }[]) =>
  intestazioni.filter((h) => h.name.toLowerCase() === "set-cookie").map((h) => h.value);

test("dietro il proxy https i moduli passano e i cookie dell'app sono Secure", async ({ request, baseURL }) => {
  const risposta = await request.post("/entra", {
    headers: comeDalProxy(baseURL ?? ""),
    form: { intento: "chiedi", recapito: "proxy-https@esempio.it" },
    maxRedirects: 0,
  });
  expect(risposta.status()).toBe(302);
  const cookie = cookieDi(risposta.headersArray());
  expect(cookie.length).toBeGreaterThan(0);
  for (const riga of cookie) expect(riga).toMatch(/;\s*Secure/i);
});

test("dietro il proxy un modulo mandato da un altro sito resta rifiutato", async ({ request }) => {
  const risposta = await request.post("/entra", {
    headers: { origin: "https://altro-sito.esempio", "x-forwarded-proto": "https" },
    form: { intento: "chiedi", recapito: "proxy-altro@esempio.it" },
    maxRedirects: 0,
  });
  expect(risposta.status()).toBe(400);
});

test("in chiaro, senza proxy, i cookie dell'app restano senza Secure", async ({ request, baseURL }) => {
  const risposta = await request.post("/entra", {
    headers: { origin: baseURL ?? "" },
    form: { intento: "chiedi", recapito: "proxy-chiaro@esempio.it" },
    maxRedirects: 0,
  });
  expect(risposta.status()).toBe(302);
  for (const riga of cookieDi(risposta.headersArray())) expect(riga).not.toMatch(/;\s*Secure/i);
});
