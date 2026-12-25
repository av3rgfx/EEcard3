// Ciò che scrive un operatore, senza i segni che non si vedono (sessione 6c). I caratteri di controllo non sono mai testo
// scritto da una persona: il carattere nullo farebbe fallire il database, e l'errore porterebbe nei registri del server nomi e
// testo cercato (revisione di sicurezza della 2b, regola «Registri»). Gli altri, copiati insieme al testo, possono rovesciare la
// cifra accanto sulla ricevuta, che poi non si cambia più, o far sembrare nuova una casa che c'è già. Nel modulo della consegna
// si tolgono anche mentre si scrive, così la pagina e il server leggono le stesse parole.
export const senzaInvisibili = (scritto: string) => scritto.replace(/\p{Cc}/gu, " ").replace(/[\p{Cf}\p{DI}]/gu, "");
