// Il segreto dell'app: firma i cookie della libreria e fa le impronte (indirizzi sconosciuti, inviti).
export function segreto() {
  const valore = process.env.BETTER_AUTH_SECRET;
  if (!valore || valore.length < 32) {
    throw new Error("BETTER_AUTH_SECRET non è impostata o è più corta di 32 caratteri");
  }
  return valore;
}
