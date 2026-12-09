import { useLoaderData } from "react-router";
import { messaggiFinti } from "../messaggi.server.ts";

// Solo nella costruzione di prova (CONNETTO_PROVA=1, src/routes.ts): i messaggi arrivati al finto servizio, dove le
// prove nel browser e chi prova a mano leggono i codici (ARCHITECTURE.md, «Ambiente di prova»). In produzione la
// pagina non esiste: lo controlla velocita/produzione.test.ts sulla costruzione vera.
export function meta() {
  return [{ title: "Messaggi della prova · Connetto" }];
}

export function loader() {
  if (process.env.CONNETTO_MESSAGGI !== "finti") throw new Response(null, { status: 404 });
  return {
    messaggi: messaggiFinti()
      .slice(-50)
      .reverse()
      .map((m) => ({ ...m, arrivatoIl: m.arrivatoIl.toISOString() })),
  };
}

export default function ProvaCodici() {
  const { messaggi } = useLoaderData<typeof loader>();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-10">
      <h1 className="text-titolo">Messaggi della prova</h1>
      <p className="text-secondario text-testo-secondario">
        Solo nell'ambiente di prova, con dati inventati: nessuna email né SMS veri. In produzione questa pagina non esiste.
      </p>
      {messaggi.length === 0 ? (
        <p className="text-base">Ancora nessun messaggio.</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {messaggi.map((m) => (
            <li key={`${m.arrivatoIl}-${m.a}-${m.tipo}`} className="rounded-carta bg-carta p-4 shadow-carta" data-a={m.a} data-tipo={m.tipo}>
              <p className="text-occhiello uppercase text-testo-secondario">
                {m.canale === "email" ? "Email" : "SMS"} a {m.a} · {m.tipo} · <time dateTime={m.arrivatoIl}>{m.arrivatoIl}</time>
              </p>
              {m.oggetto && <p className="mt-1 font-forte">{m.oggetto}</p>}
              <p className="mt-1 whitespace-pre-line">{m.testo}</p>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
