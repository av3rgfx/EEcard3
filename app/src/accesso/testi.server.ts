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
