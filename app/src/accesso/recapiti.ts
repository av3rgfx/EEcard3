// Email e cellulare scritti nel campo d'accesso, nella forma con cui si salvano e si cercano (scelta dell'agente C,
// revisione delle pagine d'accesso): email minuscola senza spazi; cellulare internazionale, con +39 se manca.
export type Recapito = { tipo: "email"; email: string } | { tipo: "cellulare"; cellulare: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INTERNAZIONALE = /^\+[1-9]\d{7,14}$/;
// Un cellulare italiano scritto senza prefisso: 3 seguito da 8 o 9 cifre.
const ITALIANO = /^3\d{8,9}$/;

export function leggiRecapito(scritto: string): Recapito | null {
  const testo = scritto.trim();
  if (testo.includes("@")) {
    const email = testo.toLowerCase();
    return email.length <= 254 && EMAIL.test(email) ? { tipo: "email", email } : null;
  }
  let numero = testo.replace(/[\s.\-/()]/g, "");
  if (numero.startsWith("00")) numero = `+${numero.slice(2)}`;
  if (ITALIANO.test(numero)) numero = `+39${numero}`;
  return INTERNAZIONALE.test(numero) ? { tipo: "cellulare", cellulare: numero } : null;
}

// Come si mostra nella frase «Il codice di 6 cifre parte verso …»: il numero italiano senza +39, a gruppi.
export function mostraRecapito(recapito: Recapito): string {
  if (recapito.tipo === "email") return recapito.email;
  const italiano = /^\+39(3\d{2})(\d{3})(\d{3,4})$/.exec(recapito.cellulare);
  return italiano ? italiano.slice(1).join(" ") : recapito.cellulare;
}

// Chi ha solo il cellulare ha un'email segnaposto: il dominio .invalid non riceve mai niente (RFC 2606).
export const eSegnaposto = (email: string) => email.endsWith(".invalid");
