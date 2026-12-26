import { articolato } from "../guardiano/parole.ts";

// I giorni e i mesi nelle pagine dei clienti, come si dicono: «venerdì 5», «il 1° aprile», «marzo 2026».
export const nomeDelMese = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", month: "long" });
const nomeDelGiorno = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", weekday: "long" });
export const aMezzogiorno = (giorno: string) => new Date(`${giorno}T12:00:00Z`);
export const maiuscola = (testo: string) => testo.charAt(0).toUpperCase() + testo.slice(1);
// Una frase che finisce con «S.r.l.» ha già il suo punto.
export const conIlPunto = (frase: string) => (frase.endsWith(".") ? frase : `${frase}.`);
export const meseDi = (giorno: string) => maiuscola(nomeDelMese.format(aMezzogiorno(giorno)));
export const meseEAnno = (giorno: string) => `${meseDi(giorno)} ${giorno.slice(0, 4)}`;
// «venerdì 5», «lunedì 1°»; «il 5», «il 1°», «l'8», «l'11».
const numero = (giorno: string) => (giorno.endsWith("-01") ? "1°" : String(Number(giorno.slice(8))));
export const conIlNome = (giorno: string) => `${nomeDelGiorno.format(aMezzogiorno(giorno))} ${numero(giorno)}`;
export const conArticolo = (giorno: string) => (/-(08|11)$/.test(giorno) ? `l'${numero(giorno)}` : `il ${numero(giorno)}`);

export const nudo = (giorno: string) => `${numero(giorno)} ${nomeDelMese.format(aMezzogiorno(giorno))}`;
export const ilGiornoDelMese = (giorno: string) => articolato("il", nudo(giorno));
export const conIlMese = (giorno: string) => `${conIlNome(giorno)} ${nomeDelMese.format(aMezzogiorno(giorno))}`;
// L'anno si dice solo se non è quello di oggi.
export const meseConLAnno = (mese: string, oggi: string) => (mese.slice(0, 4) === oggi.slice(0, 4) ? meseDi(mese) : meseEAnno(mese));
