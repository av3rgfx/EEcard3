# Velocità con molti utenti

Type: grilling
Status: claimed
Blocked by: 05
Mappa: [Costruzione del percorso 1: il piano](../map.md)

## Domanda (Question)

Il principio è deciso nel ticket [Strumenti di lavoro](05-strumenti-di-lavoro.md) (27/11/2026): controlli automatici leggeri della velocità **a ogni pezzo** e una **prova di carico prima del pilota**. Restano i numeri e gli strumenti, che chiedono una piccola ricerca prima della discussione:

1. **Dati inventati grandi:** quanto grandi (proposta di partenza: circa 10 volte ƎE, che l'utente stima in 100–200 case, cioè circa 2.000 case con 5 anni di canoni) e come si generano, accanto ai pochi dati inventati di sempre (ARCHITECTURE.md, «Ambiente di prova»).
2. **Tempi massimi** delle pagine principali e del server (per esempio aprire la casa, il canone del mese, la ricevuta), misurati in modo stabile nel cloud, su Arch e nei controlli di GitHub, senza controlli che falliscono a caso.
3. **Revisione delle richieste al database:** come si scoprono quelle fatte una riga alla volta e gli indici mancanti (test, regola per gli agenti, OCR).
4. **Prova di carico prima del pilota:** con quale programma, quanti utenti simulati e in che scena (per esempio tutti gli inquilini che pagano la mattina del 1° del mese), sull'app temporanea di Scalingo, con l'autorizzazione dell'utente; da collocare insieme alle [verifiche su Scalingo](07-verifiche-su-scalingo.md), in una sola accensione se possibile.

## Risposta (Answer)

## Commenti (Comments)

- 28/11/2026, dal ticket [Ordine delle tappe](06-ordine-delle-tappe.md) (scelta dell'utente): il programma dei dati inventati grandi **nasce nelle fondamenta**, nella sessione dell'ambiente di prova, con case, persone e rapporti; ogni pezzo aggiunge i suoi dati. I tempi massimi contano dall'attivazione; la regola contro le letture del database una riga alla volta vale dalle fondamenta. Restano a questo ticket grandezze, tempi e strumenti.

- 28/11/2026, dal ticket [Verifiche su Scalingo](07-verifiche-su-scalingo.md): la prova di carico sta nella seconda accensione, prima del pilota, **fuori dalla prova gratuita** (già usata a fine fondamenta): app M e PostgreSQL Starter circa 0,72 € al giorno, circa 5 € a settimana (IVA esclusa). La memoria si misura intanto a ogni fine pezzo in un contenitore con tetto di 256 e 512 MB.

- 29/11/2026, ticket rivendicato. Prima la piccola ricerca con la skill `research` (un sub-agente in background, solo fonti primarie): programmi per la prova di carico, Scalingo e la prova di carico, misure stabili dei tempi, letture una riga alla volta e indici mancanti, generazione dei dati grandi; risultato in [docs/ricerca/velocita-molti-utenti.md](../../../docs/ricerca/velocita-molti-utenti.md). Poi le quattro decisioni, una alla volta.
- 30/11/2026, ricerca chiusa e riletta ([docs/ricerca/velocita-molti-utenti.md](../../../docs/ricerca/velocita-molti-utenti.md)); la pagina di Scalingo sulla prova di carico è stata riletta dalla sessione principale: serve la richiesta al supporto con IP di partenza, richieste al minuto e fascia oraria, solo in orario d'ufficio, risposta entro 7 giorni lavorativi. Prova locale con PostgreSQL non fatta (Docker spento). Posta la decisione 1 (grandezza dei dati grandi; raccomandazione A, circa 2.000 case con 5 anni di storia). In attesa della risposta dell'utente.
