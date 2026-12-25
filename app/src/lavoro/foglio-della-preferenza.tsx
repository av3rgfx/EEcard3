import { Form, Link } from "react-router";
import { AnnullaNelFoglio, CampiDaCorreggere, filaDelFoglio, Foglio, principaleNelFoglio } from "../componenti.tsx";
import { Scelte } from "./campi-dell-incarico.tsx";
import type { Preferenza } from "./consegna.ts";
import type { FonteDellaPreferenza } from "./preferenza.server.ts";

// «Cambia» di chi sta al banco (sessione 6e, scelta E; DESIGN.md, «Testi e forme dell'agente nella sessione 6e»): come chi
// riceve vuole i soldi. Dalla scheda della casa si dice anche come l'ha detto; da «Al banco» è lì di persona. Le regole sono in
// preferenza.server.ts: qui solo la forma e le parole.
export type RispostaDellaPreferenza = { tipo: "preferenza"; scelta: string };

export const IN_CHE_MODO = { agenzia: "in agenzia", bonifico: "con bonifico" } as const satisfies Record<Preferenza, string>;
const COME_L_HA_DETTO: [FonteDellaPreferenza, string][] = [
  ["banco", "Di persona, in agenzia"],
  ["telefono", "Al telefono"],
  ["email", "Per email"],
];
// Nello storico della casa.
export const DA_DOVE: Record<FonteDellaPreferenza | "piattaforma", string> = {
  piattaforma: "Scelto dalla sua casa in Connetto.",
  banco: "Detto di persona, in agenzia.",
  telefono: "Detto al telefono.",
  email: "Scritto per email.",
};
// Dopo il salvataggio, al suo posto: «?fatto=preferenza» o «?fatto=preferenza-uguale». «di»: la casa, dove non è già il titolo.
export const confermaDellaPreferenza = (fatto: string | null, preferenza: Preferenza | null, di = "") => {
  const come = IN_CHE_MODO[preferenza ?? "agenzia"];
  if (fatto === "preferenza") return `Consegna del canone${di}: adesso ${come}.`;
  if (fatto === "preferenza-uguale") return `Consegna del canone${di}: era già ${come}. Non è cambiato niente.`;
  return null;
};

export const CambiaLaPreferenza = ({ a, casa }: { a: string; casa: string }) => (
  <Link to={a} preventScrollReset data-apre="preferenza" className="-my-2 inline-flex min-h-11 items-center font-forte text-rame underline underline-offset-4">
    Cambia<span className="sr-only"> come si consegna il canone di {casa}</span>
  </Link>
);

export function FoglioDellaPreferenza({
  casaId,
  chi,
  preferenza,
  chiediLaFonte,
  risposta = null,
  chiudi,
  occupato,
}: {
  casaId: string;
  chi: string;
  preferenza: Preferenza | null;
  chiediLaFonte: boolean;
  risposta?: RispostaDellaPreferenza | null;
  chiudi: () => void;
  occupato: boolean;
}) {
  return (
    <Foglio id="preferenza" titolo={`Come consegnare il canone a ${chi}`} chiudi={chiudi}>
      <Form method="post" className="flex flex-col gap-5">
        <input type="hidden" name="intento" value="preferenza" />
        <input type="hidden" name="casa" value={casaId} />
        <CampiDaCorreggere quanti={risposta ? 1 : 0} risposta={risposta} />
        <Scelte
          nome="preferenza"
          legenda="Come preferisce"
          scelte={[
            ["agenzia", "In agenzia, in contanti"],
            ["bonifico", "Con bonifico"],
          ]}
          scelto={risposta?.scelta ?? preferenza ?? "agenzia"}
          errore={null}
          aiuto={"Vale per i soldi non ancora consegnati. Da 5.000,00\u00a0€ in su si consegna comunque con bonifico."}
          prefisso="preferenza"
        />
        {chiediLaFonte && (
          <Scelte nome="fonte" legenda="Come l'ha detto" scelte={COME_L_HA_DETTO} scelto="" errore={risposta ? "Scegli come l'ha detto: resta nello storico." : null} prefisso="preferenza" />
        )}
        <div className={filaDelFoglio}>
          <button type="submit" disabled={occupato} className={principaleNelFoglio}>
            Salva
          </button>
          <AnnullaNelFoglio />
        </div>
      </Form>
    </Foglio>
  );
}
