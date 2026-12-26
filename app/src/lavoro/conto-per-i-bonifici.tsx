import { useState } from "react";
import { Form, Link } from "react-router";
import { AnnullaNelFoglio, CampiDaCorreggere, campoDiTesto, Conferma, filaDelFoglio, Foglio, pallino, principaleNelFoglio, Riquadro, scelta } from "../componenti.tsx";
import { ilGiorno } from "../guardiano/parole.ts";
import { Icona } from "../icone.tsx";
import { Scelte } from "./campi-dell-incarico.tsx";
import type { CasaDaAvvisare, ContoPerLaPagina } from "./conto.server.ts";
import { LUNGHEZZA_DELL_INTESTATARIO, type ConCheCosaSiVerifica, type ErroriDelConto, type ModuloDelConto } from "./conto.ts";
import { aGruppi, CARATTERI_DELL_IBAN } from "./iban.ts";

// Il conto su cui arrivano i bonifici, nella pagina di chi riceve i soldi: la persona o la società (sessione 7d; DESIGN.md, «Testi e
// forme dell'agente nella sessione 7d»). La carta con il conto di adesso, il foglio per scriverlo o cambiarlo con quella persona davanti,
// e dopo il salvataggio a chi ridare «Dove si paga». Le regole sono in conto.server.ts: qui solo la forma e le parole.

const CONTROLLATO_CON: Record<ConCheCosaSiVerifica, string> = { "foglio-della-banca": "un foglio della banca", "app-della-banca": "l'app della banca" };

export type RispostaDelConto = {
  esito: "errori" | "non-indicata" | "senza-rappresentante";
  errori: ErroriDelConto;
  campi: ModuloDelConto;
};

const erroreDellIban = (e: NonNullable<ErroriDelConto["iban"]>) => {
  switch (e.errore) {
    case "manca":
      return "Scrivi l'IBAN.";
    case "forma":
      return "Così non è un IBAN: quello italiano comincia con IT, poi due cifre e una lettera.";
    case "lunghezza":
      return `Hai scritto ${String(e.quanti)} caratteri: l'IBAN italiano ne ha ${String(CARATTERI_DELL_IBAN)}.`;
    case "controllo":
      return "C'è una cifra o una lettera sbagliata: rileggilo un gruppo alla volta.";
  }
};

// La conferma al suo posto, dopo il salvataggio, e a chi va ridato il foglio: resta scritto anche nella scheda della casa, tranne per
// una società in affitto (il suo foglio arriva con il pezzo 17-bis).
export type EsitoDelContoInPagina = { fatto: "scritto" | "cambiato" | "uguale"; case: CasaDaAvvisare[] };
export function ConfermaDelConto({ esito: { fatto, case: tutte } }: { esito: EsitoDelContoInPagina }) {
  if (fatto === "uguale") return <Conferma testo="È già questo il conto: non è cambiato niente." />;
  const conIlFoglio = tutte.filter((c) => c.inquilini.length > 0);
  const societa = tutte.filter((c) => c.societa.length > 0);
  return (
    <>
      <Conferma testo={`Conto ${fatto}. Rileggilo qui sotto insieme, un gruppo alla volta.`} />
      {tutte.length > 0 && (
        <section aria-labelledby="da-ridare" className="flex flex-col gap-3 rounded-carta bg-ambra-fondo p-6">
          <h2 id="da-ridare" className="text-sezione text-ambra">
            {conIlFoglio.length === 0 ? "Chi paga su questo conto va avvisato" : `«Dove si paga» con questo conto va ${fatto === "cambiato" ? "ridato" : "dato"} a chi paga qui`}
          </h2>
          <ul className="flex flex-col">
            {conIlFoglio.map((c) => (
              <li key={c.casaId} className="border-b border-linea-leggera last:border-b-0">
                <Link to={`/lavoro/case/${c.casaId}`} className="flex min-h-11 flex-col justify-center py-2">
                  <span className="text-base font-forte text-testo wrap-anywhere">{c.inquilini.join(", ")}</span>
                  <span className="text-base text-rame underline underline-offset-4 wrap-anywhere">{c.indirizzo}</span>
                </Link>
              </li>
            ))}
            {societa.map((c) => (
              <li key={`${c.casaId}-societa`} className="border-b border-linea-leggera last:border-b-0">
                <Link to={`/lavoro/case/${c.casaId}`} className="flex min-h-11 flex-col justify-center py-2">
                  <span className="text-base font-forte text-testo wrap-anywhere">{c.societa.join(", ")}: da avvisare tu, il foglio per una società non c&apos;è ancora</span>
                  <span className="text-base text-rame underline underline-offset-4 wrap-anywhere">{c.indirizzo}</span>
                </Link>
              </li>
            ))}
          </ul>
          {conIlFoglio.length > 0 && (
            <p className="text-secondario text-testo">In agenzia, con raccomandata o a mano: mai per email o SMS. Finché non è fatto resta scritto nella scheda della casa.</p>
          )}
          {/* A mese pagato «Dove pagare» non c'è, e con lui il conto nuovo: chi ha un bonifico automatico va avvisato adesso. */}
          <p className="text-secondario text-testo">
            In Connetto questo conto lo legge chi ha l&apos;account, è già in affitto e deve ancora pagare. Chi ha già pagato lo trova dal primo mese da pagare: se ha un bonifico automatico,
            avvisalo tu.
          </p>
          {societa.length > 0 && <p className="text-secondario text-testo">Per una società non resta scritto da nessuna parte: segnatela adesso.</p>}
        </section>
      )}
    </>
  );
}

// La carta nella pagina: intestatario e IBAN di adesso, con che cosa è stato controllato, e i conti di prima.
export function ContoPerIBonifici({ qui, conto, manca }: { qui: string; conto: ContoPerLaPagina; manca: string | null }) {
  const { adesso, prima } = conto;
  return (
    <section aria-labelledby="conto" className="flex flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta">
      <h2 id="conto" className="text-sezione">
        Conto per i bonifici
      </h2>
      {adesso ? (
        <>
          <dl className="flex flex-col gap-3">
            <div className="flex flex-col">
              <dt className="text-secondario text-testo-secondario">Intestato a</dt>
              <dd className="text-base font-forte wrap-anywhere">{adesso.intestatario}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-secondario text-testo-secondario">IBAN</dt>
              <dd className="text-sezione tabular-nums">{aGruppi(adesso.iban)}</dd>
            </div>
          </dl>
          <p className="text-secondario text-testo-secondario wrap-anywhere">
            {prima.length > 0 ? "Cambiato" : "Scritto"} {ilGiorno(adesso.giorno)} da {adesso.da} con {adesso.davanti} in agenzia, controllato su {CONTROLLATO_CON[adesso.verificatoCon]}.
          </p>
        </>
      ) : (
        <p className="text-base">Non c&apos;è ancora: chi paga con bonifico non trova l&apos;IBAN in Connetto.</p>
      )}
      {manca ? (
        <p className="text-base text-ambra">{manca}</p>
      ) : (
        <Link
          to={`${qui}?foglio=conto`}
          preventScrollReset
          data-apre="conto"
          className="flex min-h-12 items-center justify-center self-start rounded-interno bg-pulsante-secondario px-5 text-base font-forte text-testo"
        >
          {adesso ? "Cambia il conto" : "Scrivi il conto"}
        </Link>
      )}
      {prima.length > 0 && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-forte text-rame underline-offset-4 hover:underline">
            <Icona nome="avanti" className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
            {prima.length === 1 ? "Il conto di prima" : `I ${String(prima.length)} conti di prima`}
          </summary>
          <ul className="flex flex-col">
            {prima.map((c) => (
              <li key={c.id} className="flex flex-col border-t border-linea-leggera py-2">
                <span className="text-base wrap-anywhere">
                  {c.intestatario}, IBAN che finisce con <span className="tabular-nums">{c.finale}</span>
                </span>
                <span className="text-secondario text-testo-secondario wrap-anywhere">
                  Scritto {ilGiorno(c.giorno)} da {c.da} con {c.davanti}, controllato su {CONTROLLATO_CON[c.verificatoCon]}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

// «Scrivi il conto» o «Cambia il conto»: con chi riceve i soldi davanti, il suo documento, e un foglio o l'app della banca su cui
// leggere nome e IBAN. «chi»: chi c'è davanti; «di»: la società, se il conto è suo. Il conto di prima va con il modulo: se nel
// frattempo lo cambia un'altra persona, non si scrive sopra.
export function FoglioDelConto({
  chi,
  di,
  davanti,
  adesso,
  cambiatoIntanto,
  risposta,
  chiudi,
  occupato,
}: {
  chi: string;
  di: string | null;
  davanti: string;
  adesso: ContoPerLaPagina["adesso"];
  cambiatoIntanto: boolean;
  risposta: RispostaDelConto | null;
  chiudi: () => void;
  occupato: boolean;
}) {
  const errori = risposta?.errori ?? {};
  const campi = risposta?.campi;
  // Quanti caratteri: chi copia da un foglio si accorge subito di un gruppo saltato.
  const [scritti, setScritti] = useState(0);
  const italiano = scritti > 0 && scritti !== CARATTERI_DELL_IBAN;
  const erroreIntestatario = errori.intestatario === "lungo" ? `È troppo lungo: al massimo ${String(LUNGHEZZA_DELL_INTESTATARIO)} caratteri.` : errori.intestatario ? "Scrivi a chi è intestato il conto." : null;
  const erroreIban = errori.iban ? erroreDellIban(errori.iban) : null;
  return (
    <Foglio id="foglio-conto" titolo={`${adesso ? "Cambia" : "Scrivi"} il conto di ${di ?? chi}`} chiudi={chiudi}>
      <Form method="post" className="flex flex-col gap-5" autoComplete="off">
        <input type="hidden" name="intento" value="conto" />
        <input type="hidden" name="prima" value={adesso?.id ?? ""} />
        <input type="hidden" name="davanti" value={davanti} />
        {cambiatoIntanto && !risposta && (
          <Riquadro id="conto-cambiato-intanto" testo={`Mentre scrivevi è cambiato qualcosa: il conto, o chi rappresenta la società. Non è stato salvato niente: ${adesso ? "rileggi il conto di adesso, qui sotto" : "ricomincia da qui"}.`} />
        )}
        {risposta && risposta.esito !== "errori" ? (
          <Riquadro
            id="conto-esito"
            testo={risposta.esito === "non-indicata" ? `${di ?? chi} non riceve più i soldi di nessuna casa: il conto non è stato salvato. Ricarica la pagina.` : `${di ?? chi} non ha un rappresentante oggi: il conto non è stato salvato. Ricarica la pagina.`}
          />
        ) : (
          <CampiDaCorreggere quanti={Object.keys(errori).length} risposta={risposta} />
        )}
        <p className="text-base">
          {di ? `Con ${chi} davanti: oggi rappresenta ${di}.` : `Con ${chi} davanti, mai al telefono o per email.`}
          {adesso && ` Il conto di adesso finisce con ${adesso.iban.slice(-4)}.`}
        </p>
        <div className="flex flex-col gap-2">
          <label className={scelta}>
            <input type="checkbox" name="documento" value="si" defaultChecked={campi?.documento ?? false} aria-invalid={errori.documento ? true : undefined} aria-describedby={errori.documento ? "conto-documento-errore" : undefined} className={pallino} />
            <span className="wrap-anywhere">Ho controllato il documento d&apos;identità di {chi}</span>
          </label>
          {errori.documento && (
            <p id="conto-documento-errore" className="text-secondario font-forte text-ambra">
              Controlla il documento e spunta la casella.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="conto-intestatario" className="text-base font-forte">
            Intestato a
          </label>
          <input
            id="conto-intestatario"
            name="intestatario"
            defaultValue={campi?.intestatario ?? adesso?.intestatario ?? di ?? chi}
            maxLength={LUNGHEZZA_DELL_INTESTATARIO}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={erroreIntestatario ? true : undefined}
            aria-describedby={`conto-intestatario-aiuto${erroreIntestatario ? " conto-intestatario-errore" : ""}`}
            className={campoDiTesto}
          />
          <p id="conto-intestatario-aiuto" className="text-secondario text-testo-secondario">
            Com&apos;è scritto in banca: chi paga lo confronta.
          </p>
          {erroreIntestatario && (
            <p id="conto-intestatario-errore" className="text-secondario font-forte text-ambra">
              {erroreIntestatario}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="conto-iban" className="text-base font-forte">
            IBAN {adesso && "nuovo"}
          </label>
          <input
            id="conto-iban"
            name="iban"
            defaultValue={campi?.iban ?? ""}
            onChange={(e) => {
              setScritti(e.target.value.replace(/[\s.\-–]+/g, "").length);
            }}
            maxLength={60}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={erroreIban ? true : undefined}
            aria-describedby={`conto-iban-aiuto${erroreIban ? " conto-iban-errore" : ""}`}
            className={`${campoDiTesto} uppercase tabular-nums`}
          />
          <p id="conto-iban-aiuto" className="text-secondario text-testo-secondario">
            Copialo dal foglio o dall&apos;app della banca, anche con gli spazi: quello italiano ha {CARATTERI_DELL_IBAN} caratteri
            {italiano ? `, ne hai scritti ${String(scritti)}` : ""}.
          </p>
          {erroreIban && (
            <p id="conto-iban-errore" className="text-secondario font-forte text-ambra">
              {erroreIban}
            </p>
          )}
        </div>
        <Scelte
          nome="verificatoCon"
          legenda="Dove hai letto nome e IBAN"
          scelte={[
            ["foglio-della-banca", "Su un foglio della banca"],
            ["app-della-banca", "Nell'app della banca, sul suo telefono"],
          ]}
          scelto={campi?.verificatoCon ?? ""}
          errore={errori.verificatoCon ? "Scegli dove li hai letti: resta scritto accanto al conto." : null}
          aiuto="Se non ha né l'uno né l'altra, il conto si scrive un'altra volta."
          prefisso="conto"
        />
        {/* Qui non si sa se qualche casa paga su questo conto: può servire solo per le consegne. L'elenco arriva dopo il salvataggio. */}
        {adesso && (
          <p className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-ambra">
            Se qualcuno paga su questo conto, appena salvi trovi a chi ridare «Dove si paga» e chi avvisare. Chi ha l&apos;account legge il conto nuovo quando deve pagare.
          </p>
        )}
        <div className={filaDelFoglio}>
          <button type="submit" disabled={occupato} className={principaleNelFoglio}>
            {adesso ? "Cambia il conto" : "Salva il conto"}
          </button>
          <AnnullaNelFoglio />
        </div>
      </Form>
    </Foglio>
  );
}
