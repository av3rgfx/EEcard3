import { useEffect } from "react";
import { redirect, useSubmit } from "react-router";
import { cancellaCookie, PASSO, PRIMO_ACCESSO, scriviCookie } from "../accesso/cookie.server.ts";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import type { Route } from "./+types/passo";

// Dove porta il collegamento «manca un passo» del messaggio «Adesione attiva» (src/accesso/primo-accesso.server.ts). Il
// codice sta dopo «#», che il browser non manda al server: la pagina lo toglie dall'indirizzo e lo manda nel corpo di un
// invio; il server lo mette in un piccolo cookie e apre l'accesso, che dice «Ciao Chiara, manca un passo» se vale ancora
// o è quello normale se no. Qui non si dice mai quale dei due. Senza JavaScript resta il pulsante per l'accesso normale.
const SECONDI = 60 * 60;

export function meta() {
  return [{ title: "Entra in Connetto" }, { name: "referrer", content: "no-referrer" }];
}

export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const codice = (await request.formData()).get("codice");
  const intestazioni = new Headers();
  // Un codice con un'altra forma non arriva nemmeno al cookie: 22 caratteri (128 bit).
  const valido = typeof codice === "string" && /^[A-Za-z0-9_-]{22}$/.test(codice);
  intestazioni.append("set-cookie", valido ? scriviCookie(request, PRIMO_ACCESSO, codice, SECONDI) : cancellaCookie(request, PRIMO_ACCESSO));
  // Il passo del codice di un accesso cominciato prima, forse di un'altra persona, finisce qui.
  intestazioni.append("set-cookie", cancellaCookie(request, PASSO));
  return redirect("/entra", { headers: intestazioni });
}

export default function Passo() {
  const manda = useSubmit();
  useEffect(() => {
    const codice = window.location.hash.slice(1);
    window.history.replaceState(window.history.state, "", window.location.pathname);
    void manda({ codice }, { method: "post", action: "/passo", replace: true });
  }, [manda]);
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">Connetto</p>
      <h1 className="text-titolo">La tua casa, a portata di mano</h1>
      <p className="text-base text-testo-secondario">Un momento: la pagina d&apos;accesso si apre da sola.</p>
      <a href="/entra" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
        Se non si apre, entra da qui
      </a>
    </main>
  );
}
