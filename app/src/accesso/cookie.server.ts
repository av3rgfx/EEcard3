// I piccoli cookie della pagina d'accesso, a parte da quelli della libreria. Nessuno fa entrare.
// - «passo»: per 10 minuti, tornando dalla posta si ritrova il passo del codice con l'indirizzo (scelta dell'agente A).
//   Percorso «/», non «/entra»: il browser non manderebbe il cookie alle richieste dei dati di React Router (/entra.data).
// - «era dentro»: quando si è entrati, in millisecondi. Dopo i 30 giorni la pagina dice perché serve un codice nuovo
//   (storia 1, passo 9); prima, che Connetto si è chiuso su questo dispositivo («Esci da tutti i dispositivi» fatto
//   altrove, o l'accesso cambiato in agenzia).
// - «primo accesso»: per un'ora, il codice del collegamento «manca un passo» (src/accesso/primo-accesso.server.ts).
// - «dal benvenuto»: per un minuto, chi arriva alla casa dal benvenuto, per la riga «Metti Connetto sulla schermata Home»
//   (src/routes/casa.tsx).
export const PASSO = "connetto.passo_codice";
export const ERA_DENTRO = "connetto.era_dentro";
export const PRIMO_ACCESSO = "connetto.primo_accesso";
export const DAL_BENVENUTO = "connetto.benvenuto";

export function leggiCookie(richiesta: Request, nome: string): string | null {
  for (const parte of (richiesta.headers.get("cookie") ?? "").split(";")) {
    const [chiave, ...valore] = parte.trim().split("=");
    if (chiave === nome) {
      try {
        return decodeURIComponent(valore.join("="));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function scriviCookie(richiesta: Request, nome: string, valore: string, secondi: number, percorso = "/") {
  const sicuro = new URL(richiesta.url).protocol === "https:" ? "; Secure" : "";
  return `${nome}=${encodeURIComponent(valore)}; Max-Age=${String(secondi)}; Path=${percorso}; HttpOnly; SameSite=Lax${sicuro}`;
}

export const cancellaCookie = (richiesta: Request, nome: string, percorso = "/") =>
  scriviCookie(richiesta, nome, "", 0, percorso);
