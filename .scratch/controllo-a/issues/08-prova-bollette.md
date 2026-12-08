# Prova sulle bollette

Type: task
Status: open
Blocked by: —
Mappa: [Dalla specifica del percorso 1 al design](../map.md)

## Domanda (Question)

Prima di promettere l'automatismo delle bollette dell'inquilino ([PRODUCT.md](../../../PRODUCT.md) §12; [ricerca sulle bollette](../../../docs/ricerca/bollette.md) §4): quante bollette arrivano per email con il PDF allegato e quante con un link o solo nell'area clienti, quante hanno il codice QR pagoPA, e quanto è affidabile la lettura automatica di importo e scadenza?

Schema autorizzato dall'utente il 19/10/2026 (PRODUCT.md §12):

1. **Conteggio dei volontari.** L'agente prepara un elenco da compilare per ogni bolletta dell'ultimo anno: servizio, fornitore, come arriva, QR sì o no. Lo compilano fondatori e personale di ƎE che si offrono volontari, senza condividere documenti.
2. ~~**Domanda agli inquilini** nei colloqui, senza mostrare le bollette.~~ Tolta il 22/10/2026: i colloqui non si fanno ([PRODUCT.md](../../../PRODUCT.md) §12).
3. **Misura della lettura.** Alcune bollette dei volontari, con i dati personali oscurati, si caricano nella sessione di lavoro; una prova usa e getta (skill `prototype`) le legge senza servizi esterni e confronta il risultato con i valori veri.

Cosa vuol dire «oscurati», dalla [Ricerca: titolarità e privacy dei dati](03-titolarita-privacy-dati.md): oltre a nome e indirizzo anche codice cliente, codici POD o PDR, IBAN e il QR, che contiene il codice dell'avviso. Proposta da confermare con l'utente all'inizio del ticket: si oscura anche il QR e la sua lettura si misura su avvisi inventati (il formato è pubblico); i volontari danno un consenso informato scritto, sapendo che il caricamento affida le bollette al fornitore della sessione di lavoro.

Le bollette dei clienti sono escluse. Nel repository entrano solo i conteggi e il metodo, in una sezione nuova di `docs/ricerca/bollette.md`; i file delle bollette non si salvano. Il ticket si chiude con le parti 1 e 3.

Non blocca la specifica né il design del percorso 1 (decisione dell'utente del 22/10/2026): serve quando si lavora sulle bollette dell'inquilino.

## Commenti (Comments)

2/12/2026, dalla specifica del percorso 3 ([PRODUCT.md](../../../PRODUCT.md) §10.11): finché questa prova non è chiusa, ogni lettura automatica è scritta «da confermare con la prova». Oltre a PDF, link e QR, alla specifica servirebbe sapere: quanti fornitori hanno un'email della bolletta separata da quella d'accesso; quanto spesso la lettura del testo azzecca importo, scadenza, numero, periodo, indirizzo e intestatario; quante email dei fornitori sono pubblicità. Lo schema autorizzato il 19/10/2026 non cambia.

8/12/2026, dalla [revisione del caso Libero](../../percorso-3-bollette/issues/12-revisione-caso-libero.md) (PRODUCT.md §10.11, L6–L8; proposta e dell'agente, approvata dall'utente): nell'elenco dei volontari due colonne in più, «l'email della bolletta ha importo e scadenza scritti?» e «mittente e oggetto sono diversi da quelli delle email per entrare o cambiare la password?». Ne dipendono la bolletta ricavata dall'email con il solo link e l'email del telefono per un fornitore a email unica. Le email di avviso, oscurate come le bollette, entrano nella misura della lettura solo se l'utente lo autorizza; per il resto lo schema del 19/10/2026 non cambia.
