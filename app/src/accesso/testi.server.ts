import { articolato } from "../guardiano/parole.ts";

// Testi di email e SMS dell'accesso. Proposta dell'agente con le regole di DESIGN.md («Testi dell'interfaccia»):
// da rivedere insieme agli altri testi dei messaggi, in attesa del parere (docs/PIANO.md, pezzo 13).
const giorno = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", weekday: "long", day: "numeric", month: "long" });
const ora = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" });

// «09:12», l'ora a Roma.
export const oraDi = (il: Date) => ora.format(il);
export const quando = (il: Date) => `${giorno.format(il)} alle ${ora.format(il)}`;
const breve = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", day: "numeric", month: "short", year: "numeric" });
export const giornoBreve = (il: Date) => breve.format(il);
const giornoMese = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", day: "numeric", month: "long" });
// «16 dicembre» (DESIGN.md, messaggio 8: «L'ha fermato ƎE il 16 dicembre»).
export const giornoEMese = (il: Date) => giornoMese.format(il);
// «il 16 dicembre», «l'11 dicembre».
export const ilGiornoEMese = (il: Date) => articolato("il", giornoEMese(il));
const soloGiorno = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" });
// Nelle pagine di lavoro: «oggi alle 10:42», altrimenti «16 dicembre alle 18:12».
export const quandoDaOggi = (il: Date, adesso = new Date()) =>
  `${soloGiorno.format(il) === soloGiorno.format(adesso) ? "oggi" : giornoMese.format(il)} alle ${ora.format(il)}`;

export function testoDelCodice(codice: string) {
  const avvertenza = "Non darlo a nessuno, nemmeno a chi dice di essere di ƎE.";
  return {
    oggetto: `Il tuo codice per Connetto: ${codice}`,
    email: `Il tuo codice per entrare in Connetto è ${codice}.\nVale 10 minuti e si usa una volta. ${avvertenza}`,
    sms: `Connetto: il tuo codice è ${codice}. Vale 10 minuti. ${avvertenza}`,
  };
}

// Da cosa si è entrati, in parole semplici: «Chrome su Android», «Safari su iPhone». Solo nome del programma e del
// sistema, mai la riga intera.
export function daCosa(programma: string) {
  const browser = (
    [
      [/Edg\//, "Edge"],
      [/SamsungBrowser\//, "Samsung Internet"],
      [/Firefox\/|FxiOS\//, "Firefox"],
      [/Chrome\/|CriOS\//, "Chrome"],
      [/Safari\//, "Safari"],
    ] as const
  ).find(([segno]) => segno.test(programma))?.[1];
  const sistema = (
    [
      [/iPhone/, "iPhone"],
      [/iPad/, "iPad"],
      [/Android/, "Android"],
      [/Windows/, "Windows"],
      [/Mac OS X|Macintosh/, "Mac"],
      [/Linux/, "Linux"],
    ] as const
  ).find(([segno]) => segno.test(programma))?.[1];
  if (browser && sistema) return `${browser} su ${sistema}`;
  return browser ?? sistema ?? "un programma che Connetto non riconosce";
}

export function avvisoDiAccesso(il: Date, programma: string) {
  const fatto = `Nuovo accesso al tuo account Connetto: ${quando(il)}, da ${daCosa(programma)}.`;
  return {
    oggetto: "Nuovo accesso al tuo account Connetto",
    email: `${fatto}\nSe sei tu, non serve fare nulla. Non sei tu? Chiama ƎE.`,
    sms: `Connetto: ${fatto} Non sei tu? Chiama ƎE.`,
  };
}

// Dopo 10 codici sbagliati di fila l'entrata con il codice si ferma: l'avviso alla persona, senza il codice.
export function avvisoDiFermo(il: Date) {
  const fatto = `per sicurezza l'entrata con il codice nel tuo account Connetto è ferma, dopo 10 codici sbagliati di fila (${quando(il)}).`;
  return {
    oggetto: "Entrata con il codice ferma nel tuo account Connetto",
    email: `Ciao, ${fatto}\nLa riapre ƎE: chiama o passa in agenzia.`,
    sms: `Connetto: ${fatto} La riapre ƎE: chiama o passa in agenzia.`,
  };
}

// «Ferma l'accesso» (1.4d): l'avviso alla persona, senza il motivo, che resta a ƎE. Testo provvisorio
// (DESIGN.md, «Richieste del collaboratore di ƎE», «Testi provvisori»).
export function avvisoDelFermoDaEE(il: Date) {
  const fatto = `ƎE ha fermato l'accesso al tuo account Connetto, ${quando(il)}.`;
  const riapri = "Per riaprirlo passa in agenzia con un documento d'identità, o chiama ƎE.";
  return {
    oggetto: "Accesso fermato al tuo account Connetto",
    email: `${fatto} Da ora non si entra, nemmeno con un codice.\n${riapri}`,
    sms: `Connetto: ${fatto} ${riapri}`,
  };
}

// Il codice del cambio di email o cellulare al banco, al recapito nuovo: la persona lo legge all'operatore.
export function testoDelCodiceDelCambio(codice: string) {
  const leggilo = "Leggilo all'operatore di ƎE che hai davanti, al banco, e a nessun altro. Vale 10 minuti.";
  return {
    oggetto: `Il codice per la tua nuova email in Connetto: ${codice}`,
    email: `Il codice per confermare questa email in Connetto è ${codice}.\n${leggilo}`,
    sms: `Connetto: il codice per confermare questo numero è ${codice}. ${leggilo}`,
  };
}

// Il codice per creare l'account al banco, al recapito nuovo: la persona lo legge all'operatore (sessione 3c).
export function testoDelCodiceDellAccount(codice: string) {
  const leggilo = "Leggilo all'operatore di ƎE che hai davanti, al banco, e a nessun altro. Vale 10 minuti.";
  return {
    oggetto: `Il codice per il tuo account Connetto: ${codice}`,
    email: `Il codice per creare il tuo account Connetto con questa email è ${codice}.\n${leggilo}`,
    sms: `Connetto: il codice per creare il tuo account con questo numero è ${codice}. ${leggilo}`,
  };
}

// L'avviso al vecchio recapito dopo il cambio, con il nuovo coperto. Senza le bollette (percorso 3) non c'è il codice.
export function avvisoDelCambio(canale: "email" | "cellulare", il: Date, nuovoCoperto: string) {
  const cosa = canale === "email" ? "l'email del tuo account Connetto è stata cambiata" : "il numero del tuo account Connetto è stato cambiato";
  const fatto = `${quando(il)}, in agenzia, ${cosa}: ora è ${nuovoCoperto}.`;
  const seNonTu = "Se non l'hai chiesto tu, chiama subito ƎE.";
  return {
    oggetto: canale === "email" ? "L'email del tuo account Connetto è cambiata" : "Il numero del tuo account Connetto è cambiato",
    email: `${fatto.charAt(0).toUpperCase()}${fatto.slice(1)}\nSe l'hai chiesto tu, non serve fare nulla. ${seNonTu}`,
    sms: `Connetto: ${fatto} ${seNonTu}`,
  };
}

// A chi tiene in funzione Connetto, quando gli SMS d'accesso del giorno arrivano al tetto.
export function avvisoDelTettoSms(tetto: number) {
  return {
    oggetto: "Connetto: tetto degli SMS d'accesso raggiunto",
    email:
      `Oggi sono partiti ${String(tetto)} SMS d'accesso, il tetto del giorno. Fino a domani i codici vanno solo via email, ` +
      "a chi l'ha lasciata in agenzia. Tanti codici chiesti per SMS possono essere un tentativo di far partire messaggi a pagamento.",
  };
}

// L'ora delle frasi dei limiti, «alle 10:57»: arrotondata al minuto dopo, così a quell'ora si può davvero.
const oraDelleFrasi = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "numeric", minute: "2-digit" });
export const alle = (il: Date) => oraDelleFrasi.format(new Date(Math.ceil(il.getTime() / 60_000) * 60_000));

// Account di lavoro: gli avvisi all'operatore e a chi mantiene quando si usa un invito o si aggiunge o toglie una
// passkey (ARCHITECTURE.md, «Accesso», «Avvisi»). Mai il codice dell'invito.
export type AvvisoDiLavoro = "invito-usato" | "passkey-aggiunta" | "passkey-tolta";

const togliLaPasskey = (chi: string) =>
  `Se non te lo aspettavi, chiama ${chi} al numero dell'agenzia e togli la passkey: «npm run lavoro -- passkey <email>» ` +
  "le elenca, «npm run lavoro -- togli <email> <numero>» la toglie.";

export function avvisoDiLavoro(
  tipo: AvvisoDiLavoro,
  { chi, il, programma = "", passkey = "" }: { chi: string; il: Date; programma?: string; passkey?: string },
) {
  const daDove = `${quando(il)}, da ${daCosa(programma)}`;
  const nonSeiTu = "Se sei tu, non serve fare nulla. Non sei tu? Avvisa subito chi gestisce Connetto, di persona o al numero dell'agenzia.";
  switch (tipo) {
    case "invito-usato":
      return {
        oggetto: "Nuova passkey per entrare in Connetto",
        operatore: `Con il tuo invito è stata creata una passkey per entrare in Connetto: ${daDove}.\n${nonSeiTu}`,
        manutenzione:
          `${chi} ha usato l'invito e ha creato una passkey: ${daDove}.\n` +
          togliLaPasskey(chi),
      };
    case "passkey-aggiunta":
      return {
        oggetto: "Passkey aggiunta al tuo account di Connetto",
        operatore: `Al tuo account di Connetto è stata aggiunta una passkey: ${daDove}.\n${nonSeiTu}`,
        manutenzione:
          `${chi} ha aggiunto una passkey: ${daDove}.\n` +
          togliLaPasskey(chi),
      };
    case "passkey-tolta":
      return {
        oggetto: "Passkey tolta dal tuo account di Connetto",
        operatore: `Dal tuo account di Connetto è stata tolta la passkey «${passkey}»: ${quando(il)}. Con quella non si entra più.\n` +
          "Se non te lo aspettavi, avvisa subito chi gestisce Connetto, di persona o al numero dell'agenzia.",
        manutenzione: `È stata tolta la passkey «${passkey}» di ${chi}: ${quando(il)}.`,
      };
  }
}
