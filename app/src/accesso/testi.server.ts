// Testi di email e SMS dell'accesso. Proposta dell'agente con le regole di DESIGN.md («Testi dell'interfaccia»):
// da rivedere insieme agli altri testi dei messaggi, in attesa del parere (docs/PIANO.md, pezzo 13).
const giorno = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", weekday: "long", day: "numeric", month: "long" });
const ora = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" });

export const quando = (il: Date) => `${giorno.format(il)} alle ${ora.format(il)}`;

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
