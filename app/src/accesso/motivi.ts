// I motivi di «Ferma l'accesso» (DESIGN.md, «Richieste del collaboratore di ƎE», «Ferma l'accesso»): li vede solo ƎE.
// Qui, fuori dai moduli del server, perché li usano anche le pagine nel browser e la descrizione del database.
export const MOTIVI_DEL_FERMO = ["perso-o-rubato", "chiesto", "non-suo", "altro"] as const;
export type Motivo = (typeof MOTIVI_DEL_FERMO)[number];

export const MOTIVI: Record<Motivo, string> = {
  "perso-o-rubato": "telefono o email persi o rubati",
  chiesto: "l'ha chiesto la persona",
  "non-suo": "un accesso che non sembra suo",
  altro: "altro",
};

// La riga di «altro», al massimo.
export const LUNGHEZZA_DELLA_NOTA = 120;
