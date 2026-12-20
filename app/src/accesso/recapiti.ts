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

// Il recapito coperto, per gli avvisi e per «Modifiche» (DESIGN.md, cambio di email e cellulare al banco):
// «347 •••• 182», «m•••@esempio.it». Si riconosce senza poterlo usare.
export function copriRecapito(scritto: string): string {
  if (scritto.includes("@")) {
    const [nome = "", dominio = ""] = scritto.split("@");
    return `${nome.slice(0, 1)}•••@${dominio}`;
  }
  const mostrato = mostraRecapito({ tipo: "cellulare", cellulare: scritto });
  const cifre = mostrato.replace(/\D/g, "");
  // Un numero estero resta con il «+» davanti: senza, «+44 7700 900123» sembrerebbe italiano (revisione della 2c).
  return `${mostrato.startsWith("+") ? "+" : ""}${cifre.slice(0, 3)} •••• ${cifre.slice(-3)}`;
}

// Nel cambio al banco, mentre si scrive il recapito nuovo (suggerimento dei clienti simulati, 19/12/2026): quello di
// prima coperto, «nessuno»/«nessuna» se non c'era, e quello nuovo nella forma con cui si salverà, o com'è scritto
// finché non è un recapito.
export function primaENuovo(canale: "email" | "cellulare", attuale: string | null, scritto: string): string {
  const email = canale === "email";
  const prima = `Prima: ${attuale ? copriRecapito(attuale) : email ? "nessuna" : "nessuno"}`;
  const testo = scritto.trim();
  if (!testo) return prima;
  const letto = leggiRecapito(testo);
  const nuovo = letto && (letto.tipo === "email") === email ? mostraRecapito(letto) : testo;
  return `${prima} → ${email ? "nuova" : "nuovo"}: ${nuovo}`;
}

// Chi ha solo il cellulare ha un'email segnaposto: il dominio .invalid non riceve mai niente (RFC 2606).
export const eSegnaposto = (email: string) => email.endsWith(".invalid");
