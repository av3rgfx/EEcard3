// Le variabili con cui l'app gira nell'ambiente di prova: comando unico, prove delle regole, velocità e browser.
// Il segreto della libreria vale solo qui, con dati inventati: in produzione BETTER_AUTH_SECRET è un'altra cosa,
// impostata su Scalingo e mai scritta nel repository (ARCHITECTURE.md, «Verifica operativa», «Repository pubblico»).
export const AMBIENTE_DELLA_PROVA = {
  CONNETTO_MESSAGGI: "finti",
  // Chi tiene in funzione Connetto riceve gli avvisi (qui al finto servizio, con un indirizzo inventato).
  CONNETTO_EMAIL_MANUTENZIONE: "manutenzione@esempio.it",
  BETTER_AUTH_SECRET: "solo-prova-segreto-della-libreria-di-accesso",
  // L'indirizzo dell'app del comando unico: le passkey vogliono un nome, non 127.0.0.1. Le prove nel browser, su
  // un'altra porta, hanno il loro (playwright.config.ts).
  CONNETTO_INDIRIZZO: "http://localhost:5173",
} as const;
