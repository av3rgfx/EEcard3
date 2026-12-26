import type { ErroreDellIban } from "./iban.ts";
import { leggiData } from "./importi.ts";

// Le parole e le scelte del conto su cui si paga (sessione 7d), senza database: servono alle pagine, al server e alla descrizione
// delle tabelle. L'IBAN non sta qui: lo dà il server solo a chi lo può leggere.

// Con che cosa l'operatore ha controllato nome e IBAN, con la persona davanti (da confermare, PRODUCT.md §12).
export const CON_CHE_COSA_SI_VERIFICA = ["foglio-della-banca", "app-della-banca"] as const;
export type ConCheCosaSiVerifica = (typeof CON_CHE_COSA_SI_VERIFICA)[number];

// Come arriva a chi abita il foglio «Dove si paga»: mai per email o SMS, perché chi manda un IBAN falso scrive proprio così.
export const COME_ARRIVA_IL_FOGLIO = ["in-agenzia", "raccomandata", "a-mano"] as const;
export type ComeArrivaIlFoglio = (typeof COME_ARRIVA_IL_FOGLIO)[number];
// L'informativa non ha numeri da copiare: può andare anche per email.
export const COME_ARRIVA_L_INFORMATIVA = [...COME_ARRIVA_IL_FOGLIO, "email"] as const;
export type ComeArrivaLInformativa = (typeof COME_ARRIVA_L_INFORMATIVA)[number];

// Il foglio con cui Sara scrive o cambia un conto. «prima»: l'identificativo del conto che aveva davanti, o niente; «davanti»: per
// una società, chi la rappresentava quando il foglio si è aperto. Se nel frattempo sono cambiati, non si scrive sopra.
export type ModuloDelConto = { intestatario: string; iban: string; verificatoCon: string; documento: boolean; davanti: string; prima: string };
export type ErroriDelConto = {
  intestatario?: "manca" | "lungo";
  iban?: ErroreDellIban;
  verificatoCon?: "manca";
  documento?: "manca";
  // Solo per il conto di ƎE, dal comando.
  verifica?: "manca";
  chi?: "manca";
};
export const LUNGHEZZA_DELL_INTESTATARIO = 100;

// La causale del bonifico: il mese da pagare e la casa, con le sole lettere che ogni banca accetta (140 al massimo). La stessa nella
// casa di chi paga e sul foglio.
export const causaleDi = (mese: string, { via, civico, interno }: { via: string; civico: string; interno: string | null }) =>
  `Affitto ${mese.toLowerCase()}, ${via} ${civico}${interno ? ` int. ${interno}` : ""}`.replace(/[‘’]/g, "'").normalize("NFD").replace(/[^A-Za-z0-9 /?:().,'+-]/g, "").slice(0, 140);

// Come e quando è arrivato un foglio: in agenzia è oggi, davanti all'operatore; in un altro modo il giorno si scrive, ed è quello in
// cui è partito, o in cui è stato dato a mano. Mai dopo oggi.
export type ModuloDiComeArriva = { come: string; giorno: string };
export type ErroriDiComeArriva = { come?: "manca"; giorno?: "manca" | "non-valida" | "dopo-oggi" | "prima-del-conto" };
export const IN_AGENZIA: ModuloDiComeArriva = { come: "in-agenzia", giorno: "" };
// La fonte del fatto nel quaderno: «banco» solo se è successo in agenzia.
export const fonteDiComeArriva = <C extends string>(come: C) => (come === "in-agenzia" ? "banco" : come);
export function leggiComeArriva<C extends string>(modi: readonly C[], scritto: ModuloDiComeArriva, oggi: string): { come: C; giorno: string } | { errori: ErroriDiComeArriva } {
  const errori: ErroriDiComeArriva = {};
  const come = modi.find((m) => m === scritto.come);
  if (!come) errori.come = "manca";
  if (come === "in-agenzia") return { come, giorno: oggi };
  const letta = leggiData(scritto.giorno.slice(0, 40));
  if ("vuoto" in letta) errori.giorno = "manca";
  else if ("errore" in letta) errori.giorno = "non-valida";
  else if (letta.giorno > oggi) errori.giorno = "dopo-oggi";
  else if (come) return { come, giorno: letta.giorno };
  // Senza dire come, il giorno di una consegna in agenzia non si sbaglia: si chiede prima il come.
  return { errori: errori.come && errori.giorno === "manca" ? { come: "manca" } : errori };
}
