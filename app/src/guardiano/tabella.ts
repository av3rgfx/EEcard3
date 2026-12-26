// La tabella di PRODUCT.md §10.7 «Cosa vede ciascuno», scritta una volta (ARCHITECTURE.md, «Dati e permessi», «Chi vede
// cosa»), e la decisione del guardiano dalle fonti di accesso con le date. Niente database qui: le fonti le legge
// src/guardiano/guardiano.server.ts e questa parte decide; le pagine la usano anche per dire «cosa vedi».
//
// Il permesso nasce dal rapporto che la persona ha **oggi** con il contenitore, mai da un ruolo o da un'etichetta:
// - proprietario: un rapporto di proprietà della casa valido oggi;
// - inquilino: un rapporto d'inquilino valido oggi, nella sua locazione (non nelle altre della stessa casa);
// - ex inquilino: un rapporto d'inquilino finito, per 5 anni dalla fine, solo nella sua locazione;
// - la persona stessa: i suoi dati;
// - rappresentante (pezzo 2-bis, sessione 2-bis c): chi rappresenta **oggi** una società vede ciò che vedrebbe la
//   società, con la colonna della società (proprietario, inquilino, ex inquilino), e i dati della società. Valgono
//   insieme le date della rappresentanza e quelle del rapporto della società: oggi deve valere la rappresentanza, e il
//   rapporto della società dà ciò che dà oggi (anche l'ex inquilino per 5 anni). Chi non la rappresenta più non vede
//   niente dal giorno dopo la fine, anche se quel giorno è già passato quando l'operatore lo scrive. Chi ha più ruoli
//   (rappresentante e cliente per conto suo) vede l'unione;
// - operatore: un account di lavoro dell'agenzia della radice (casa, persona o società).
// Una casa non ancora attiva la vede solo l'operatore (PRODUCT.md §10.7, «Casa non ancora attiva», 19/12/2026): i
// rapporti dei clienti con quella casa contano dal giorno dell'attivazione, anche per chi ha già un'altra casa. È la riga
// «proprietario o inquilino di una casa non ancora attiva: niente», che vale per tutte le voci della casa.
// Una locazione finita, per i clienti, si legge e basta. Le sfumature della tabella che dipendono dalla singola cosa
// («quelle che lo riguardano», «le sue» contestazioni) si applicano quando le cose esistono, nei pezzi che le creano.

export type Contenitore = "casa" | "locazione" | "incarico" | "persona" | "societa";
export type Rapporto = "proprietario" | "inquilino" | "ex-inquilino" | "la-persona" | "rappresentante" | "operatore";

export const VOCI = [
  "contratto",
  "ape",
  "verbale-e-luogo-del-pagamento",
  "regolamento-di-condominio",
  "recapito-dell-amministratore",
  "planimetria-e-visura",
  "incarico-di-gestione",
  "adesione-e-documento",
  "canone",
  "consegna",
  "chi-fa-cosa",
  "scadenze",
  "contestazioni",
  "dati-per-le-utenze",
  "utenze-intestate",
  "spazio-delle-bollette",
  "accesso",
  "dati-della-societa",
] as const;
export type Voce = (typeof VOCI)[number];

// «riga»: la riga di §10.7 da cui viene la voce, con le stesse parole (lo controlla tests/guardiano.test.ts); due voci
// della stessa riga stanno in contenitori diversi (l'APE nella casa, il verbale nella locazione). «vede»: chi la vede
// e come lo dice la tabella; chi non c'è non la vede. «mai»: chi non la vede mai, scritto apposta.
export type Riga = {
  titolo: string;
  riga: string;
  contenitore: Contenitore;
  vede: Partial<Record<Rapporto, string>>;
  mai?: Rapporto[];
};

const OPERATORE = { operatore: "sì" };

export const TABELLA: Readonly<Record<Voce, Riga>> = {
  contratto: {
    titolo: "Contratto e ricevuta della registrazione",
    riga: "Contratto e ricevuta della registrazione",
    contenitore: "locazione",
    vede: { proprietario: "sì", inquilino: "il suo contratto", "ex-inquilino": "il suo contratto", ...OPERATORE },
  },
  ape: {
    titolo: "APE",
    riga: "APE, verbale di consegna, luogo del pagamento",
    contenitore: "casa",
    vede: { proprietario: "sì", inquilino: "sì", ...OPERATORE },
  },
  "verbale-e-luogo-del-pagamento": {
    titolo: "Verbale di consegna, luogo del pagamento",
    riga: "APE, verbale di consegna, luogo del pagamento",
    contenitore: "locazione",
    vede: { proprietario: "sì", inquilino: "il verbale suo", ...OPERATORE },
  },
  // Righe aggiunte a §10.7 dall'utente il 20/12/2026 (nota del collaboratore di ƎE del 16/12/2026); si costruiscono nel
  // pezzo 12. «Durante la sua locazione»: l'inquilino di oggi, come per l'APE; l'ex inquilino no.
  "regolamento-di-condominio": {
    titolo: "Regolamento di condominio",
    riga: "Regolamento di condominio (dal 20/12/2026)",
    contenitore: "casa",
    vede: { proprietario: "sì", inquilino: "sì, durante la sua locazione", ...OPERATORE },
  },
  "recapito-dell-amministratore": {
    titolo: "Recapito dell'amministratore di condominio",
    riga: "Recapito dell'amministratore di condominio (dal 20/12/2026)",
    contenitore: "casa",
    vede: { proprietario: "sì", inquilino: "sì, durante la sua locazione", ...OPERATORE },
  },
  "planimetria-e-visura": {
    titolo: "Planimetria, visura catastale",
    riga: "Planimetria, visura catastale, incarico di gestione",
    contenitore: "casa",
    vede: { proprietario: "sì", ...OPERATORE },
  },
  "incarico-di-gestione": {
    titolo: "Incarico di gestione",
    riga: "Planimetria, visura catastale, incarico di gestione",
    contenitore: "incarico",
    vede: { proprietario: "sì", ...OPERATORE },
  },
  "adesione-e-documento": {
    titolo: "Foglio dell'adesione, documento d'identità",
    riga: "Foglio dell'adesione, documento d'identità",
    contenitore: "persona",
    vede: { "la-persona": "il suo", ...OPERATORE },
  },
  canone: {
    titolo: "Canone: dovuto, stati, ricevute",
    riga: "Canone: dovuto, stati, ricevute",
    contenitore: "locazione",
    vede: { proprietario: "sì", inquilino: "i suoi", "ex-inquilino": "le sue ricevute", ...OPERATORE },
  },
  consegna: {
    titolo: "Consegna e riepilogo",
    riga: "Consegna e riepilogo",
    contenitore: "incarico",
    vede: { proprietario: "sì", ...OPERATORE },
  },
  // «Chi fa cosa in questa casa» (sessione 4c; scelta dell'agente G del pezzo 4, approvata dall'utente il 21/12/2026):
  // solo nomi. Il termine della consegna e il compenso sono della riga «Consegna e riepilogo», che l'inquilino non vede.
  "chi-fa-cosa": {
    titolo: "Chi fa cosa nella casa",
    riga: "Chi fa cosa nella casa: i nomi di proprietari e inquilini, a chi si consegna il canone e chi conferma (dal 21/12/2026)",
    contenitore: "casa",
    vede: { proprietario: "sì", inquilino: "sì, durante la sua locazione", ...OPERATORE },
  },
  scadenze: {
    titolo: "Scadenze della locazione",
    riga: "Scadenze della locazione",
    contenitore: "locazione",
    vede: { proprietario: "sì", inquilino: "quelle che lo riguardano", ...OPERATORE },
  },
  contestazioni: {
    titolo: "Contestazioni",
    riga: "Contestazioni",
    contenitore: "locazione",
    vede: { proprietario: "le sue case", inquilino: "le sue", ...OPERATORE },
  },
  "dati-per-le-utenze": {
    titolo: "Dati per le utenze (dati catastali, POD, PDR, letture)",
    riga: "Dati per le utenze (dati catastali, POD, PDR, letture con la foto e posto dei contatori dal 20/12/2026; percorso 3)",
    contenitore: "casa",
    vede: { proprietario: "sì", inquilino: "sì, nelle sue utenze", ...OPERATORE },
  },
  "utenze-intestate": {
    titolo: "Utenze intestate all'inquilino",
    riga: "Utenze intestate all'inquilino (percorso 3)",
    contenitore: "locazione",
    vede: { proprietario: "servizio e data", inquilino: "sì, con il fornitore", ...OPERATORE },
  },
  "spazio-delle-bollette": {
    titolo: "Spazio delle bollette",
    riga: "Spazio delle bollette",
    contenitore: "persona",
    // Anche chi riceve una condivisione delle bollette (§10.14): una fonte nuova con le date, nel percorso 3.
    vede: { "la-persona": "sì" },
    mai: ["operatore"],
  },
  // La carta dell'accesso della persona, per lei e per ƎE al banco: riga aggiunta a §10.7 dall'utente il 18/12/2026.
  accesso: {
    titolo: "Accesso: stato, email e cellulare, passkey, modifiche",
    riga: "Accesso: stato, email e cellulare, passkey, modifiche",
    contenitore: "persona",
    vede: { "la-persona": "il suo", ...OPERATORE },
  },
  // I dati della società: riga aggiunta a §10.7 con la sessione 2-bis c (decisione dell'utente del 20/12/2026, proposta
  // 3 della revisione del pezzo 2-bis). Il rappresentante di oggi e ƎE; gli altri proprietari, gli inquilini e chi l'ha
  // rappresentata prima no.
  "dati-della-societa": {
    titolo: "Dati della società: ragione sociale, partita IVA, sede, rappresentanti, documento controllato",
    riga: "Dati della società: ragione sociale, partita IVA, sede, chi la rappresenta e chi l'ha rappresentata prima, documento su cui è stato controllato (dal 20/12/2026)",
    contenitore: "societa",
    vede: { rappresentante: "il suo rappresentante di oggi", ...OPERATORE },
  },
};

// Un periodo di un rapporto, dal giorno al giorno compresi; «al» vuoto vuol dire che dura ancora. Date «AAAA-MM-GG».
// «dal» vuoto: la data è ancora «da inserire» (la casa in preparazione) e il rapporto non dà niente.
export type Periodo = { dal: string | null; al: string | null };

// Una società che la persona rappresenta, o ha rappresentato, con i rapporti della società con il contenitore: la
// rappresentanza con le sue date, le proprietà e gli inquilini della società come per una persona.
export type PerLaSocieta = { rappresentanza: Periodo; proprieta: Periodo[]; inquilino: Periodo[] };

// Le fonti di accesso di chi chiede, sul contenitore chiesto, lette dal database con le loro date.
export type Fonti = {
  // L'operatore: l'account di lavoro è dell'agenzia della radice.
  stessaAgenzia: boolean;
  // Per la persona: è lei.
  laPersona: boolean;
  proprieta: Periodo[];
  // Gli inquilini: nella casa, di una sua locazione qualsiasi; nella locazione, di quella sola.
  inquilino: Periodo[];
  // Il contenitore è una locazione finita prima di oggi.
  locazioneFinita: boolean;
  // La casa del contenitore (o della locazione) è attiva oggi. Per la persona e la società non conta.
  casaAttiva: boolean;
  // Nella casa e nella locazione: le società che la persona rappresenta o ha rappresentato, con i loro rapporti.
  perLeSocieta: PerLaSocieta[];
  // Nella società: i periodi in cui la persona la rappresenta o l'ha rappresentata.
  rappresenta: Periodo[];
};

// Nessuna fonte: da completare con quelle che ci sono.
export const NESSUNA_FONTE: Fonti = {
  stessaAgenzia: false,
  laPersona: false,
  proprieta: [],
  inquilino: [],
  locazioneFinita: false,
  casaAttiva: false,
  perLeSocieta: [],
  rappresenta: [],
};

export type Permesso = {
  voce: Voce;
  rapporto: Rapporto;
  // Come lo dice la tabella: «sì», «il suo contratto»…
  come: string;
  solaLettura: boolean;
  // Fino a quando, se finisce da sé (l'ex inquilino): «AAAA-MM-GG».
  finoAl: string | null;
};

export const ANNI_DELL_EX_INQUILINO = 5;

const vale = (p: Periodo, oggi: string) => p.dal !== null && p.dal <= oggi && (p.al === null || oggi <= p.al);

// Lo stesso giorno, anni dopo; dal 29 febbraio, se l'anno non ce l'ha, il 28.
export function anniDopo(giorno: string, anni: number) {
  const [a, m, g] = giorno.split("-").map(Number);
  const data = new Date(Date.UTC((a ?? 0) + anni, (m ?? 1) - 1, g ?? 1));
  if (data.getUTCMonth() !== (m ?? 1) - 1) data.setUTCDate(0);
  return data.toISOString().slice(0, 10);
}

// I rapporti che le fonti danno oggi sul contenitore, con la data di fine per quelli che finiscono da sé.
// I rapporti della persona con il contenitore, oggi: i suoi e quelli delle società che rappresenta **oggi**, uniti.
// Una rappresentanza finita, o non ancora cominciata, non porta niente.
export const rappresentaOggi = (rappresentanza: Periodo, oggi: string) => vale(rappresentanza, oggi);
function conLeSocieta(fonti: Fonti, oggi: string) {
  const rappresentate = fonti.perLeSocieta.filter((s) => rappresentaOggi(s.rappresentanza, oggi));
  return {
    proprieta: [...fonti.proprieta, ...rappresentate.flatMap((s) => s.proprieta)],
    inquilino: [...fonti.inquilino, ...rappresentate.flatMap((s) => s.inquilino)],
  };
}

export function rapportiDi(fonti: Fonti, contenitore: Contenitore, oggi: string) {
  const rapporti: { rapporto: Rapporto; finoAl: string | null }[] = [];
  if (fonti.stessaAgenzia) rapporti.push({ rapporto: "operatore", finoAl: null });
  if (contenitore === "persona") {
    if (fonti.laPersona) rapporti.push({ rapporto: "la-persona", finoAl: null });
    return rapporti;
  }
  // I dati della società: chi la rappresenta oggi, a prescindere dalle case (sono i dati della società, non della casa).
  if (contenitore === "societa") {
    if (fonti.rappresenta.some((p) => rappresentaOggi(p, oggi))) rapporti.push({ rapporto: "rappresentante", finoAl: null });
    return rapporti;
  }
  if (!fonti.casaAttiva) return rapporti;
  const { proprieta, inquilino } = conLeSocieta(fonti, oggi);
  if (proprieta.some((p) => vale(p, oggi))) rapporti.push({ rapporto: "proprietario", finoAl: null });
  if (inquilino.some((p) => vale(p, oggi))) rapporti.push({ rapporto: "inquilino", finoAl: null });
  // L'ex inquilino solo nella sua locazione: della casa non vede più niente.
  if (contenitore === "locazione") {
    const fini = inquilino
      .flatMap((p) => (p.dal !== null && p.al !== null && p.al < oggi ? [anniDopo(p.al, ANNI_DELL_EX_INQUILINO)] : []))
      .filter((fino) => oggi <= fino)
      .sort();
    const ultimo = fini.at(-1);
    if (ultimo) rapporti.push({ rapporto: "ex-inquilino", finoAl: ultimo });
  }
  return rapporti;
}

// La decisione: il permesso migliore fra i rapporti di oggi, o nessuno.
export function decidi(voce: Voce, fonti: Fonti, oggi: string): Permesso | null {
  const riga = TABELLA[voce];
  const possibili = rapportiDi(fonti, riga.contenitore, oggi).flatMap(({ rapporto, finoAl }) => {
    const come = riga.vede[rapporto];
    if (!come || riga.mai?.includes(rapporto)) return [];
    const solaLettura = rapporto === "ex-inquilino" || (fonti.locazioneFinita && rapporto !== "operatore");
    return [{ voce, rapporto, come, solaLettura, finoAl }];
  });
  return possibili.find((p) => !p.solaLettura) ?? possibili[0] ?? null;
}

// --- La riga «Canone» mese per mese (sessione 5d; PRODUCT.md §10.7 e §10.8; scelta J del pezzo 5): la tabella dice «i suoi»
// e «le sue ricevute», e in un affitto entrano ed escono persone. Chi possiede oggi legge ogni mese; chi abita, dal mese in
// cui è cominciato il suo rapporto e fino a quello in cui finisce; chi abitava lo stesso, per 5 anni dalla fine.
// «mese»: il suo primo giorno.
export function leggeIlMese(fonti: Fonti, mese: string, oggi: string): boolean {
  if (fonti.stessaAgenzia) return true;
  if (!fonti.casaAttiva) return false;
  const { proprieta, inquilino } = conLeSocieta(fonti, oggi);
  if (proprieta.some((p) => vale(p, oggi))) return true;
  return inquilino.some(
    ({ dal, al }) =>
      dal !== null &&
      dal <= oggi &&
      (al === null || oggi <= anniDopo(al, ANNI_DELL_EX_INQUILINO)) &&
      dal.slice(0, 7) <= mese.slice(0, 7) &&
      (al === null || mese <= al),
  );
}

// La contabile di un bonifico di ƎE dice il conto corrente di chi l'ha ricevuto (sessione 6e): oltre alla riga «Consegna e
// riepilogo» serve aver ricevuto quei soldi, o rappresentare oggi la società che li ha ricevuti («haRicevuto»). Gli altri che
// possiedono la casa leggono cifra, giorno, stato e ricevuta (sessione 7d; decisione dell'utente del 26/12/2026 sulle contabili).
// Chi li ha ricevuti e poi ha venduto non la apre più, fino al pezzo 17-bis.
export const leggeLaContabile = (fonti: Fonti, haRicevuto: boolean, oggi: string) => decidi("consegna", fonti, oggi) !== null && (fonti.stessaAgenzia || haRicevuto);

// La contabile di chi abita (pezzo 7, sessione 7h; decisione dell'utente del 26/12/2026: chi l'ha caricata, il destinatario del pagamento e
// chi lavora in ƎE). Una regola sola: la usano la casa, «Ricevute», la scheda di ƎE e il file, che la chiede ogni volta che si apre.
// «chi»: la persona che guarda, o la società per cui guarda; «fonti»: i suoi rapporti per quella, mai mischiati con altri.
// «diId»: chi l'ha caricata, o la società che abita; la apre anche se sostituita, e per 5 anni dopo l'uscita, come il canone.
// «aId»: chi riceveva quei soldi quando è partita, non chi li riceve oggi. La apre finché possiede la casa e solo l'ultima; quando chi l'ha
// caricata non abita più lì, solo se un suo mese non è ancora tutto pagato («mesiAperti»).
export type DiChiELaContabile = { diId: string; aId: string; sostituita: boolean; abitaAncora: boolean; mesiAperti: boolean };
export function apreLaContabileDiChiAbita(fonti: Fonti, chi: string, c: DiChiELaContabile, oggi: string): boolean {
  const rapporti = rapportiDi(fonti, TABELLA.canone.contenitore, oggi).map((r) => r.rapporto);
  if (rapporti.includes("operatore")) return true;
  if (c.diId === chi && (rapporti.includes("inquilino") || rapporti.includes("ex-inquilino"))) return true;
  return c.aId === chi && rapporti.includes("proprietario") && !c.sostituita && (c.abitaAncora || c.mesiAperti);
}

// L'IBAN sta dentro «luogo del pagamento» (sessione 7d; decisione dell'utente del 26/12/2026: solo i soggetti autorizzati). Lo legge chi
// abita oggi, per pagare; chi possiede solo se è il suo, o della società che rappresenta oggi («eSuo»): gli altri proprietari leggono
// il nome. Chi abitava prima, chi rappresentava prima e chi possiede un'altra casa non lo trovano. L'operatore lo legge dalle sue pagine.
export const leggeIlConto = (fonti: Fonti, eSuo: boolean, oggi: string) => {
  const rapporto = decidi("verbale-e-luogo-del-pagamento", fonti, oggi)?.rapporto;
  return rapporto === "inquilino" || rapporto === "operatore" || (rapporto === "proprietario" && eSuo);
};

// Una ricevuta è un foglio solo e può dire più mesi: si apre se sono tutti di chi guarda, o se l'ha pagata lui, o una
// società che rappresenta oggi («haPagato»). Senza mesi non si apre: non si sa di chi è.
export const leggeLaRicevuta = (fonti: Fonti, { mesi, haPagato }: { mesi: readonly string[]; haPagato: boolean }, oggi: string) =>
  mesi.length > 0 && decidi("canone", fonti, oggi) !== null && (haPagato || mesi.every((m) => leggeIlMese(fonti, m, oggi)));
