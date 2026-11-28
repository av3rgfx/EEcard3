# Servizi esterni durante la costruzione: finti o veri

Type: grilling
Status: claimed
Blocked by: 01, 03
Mappa: [Costruzione del percorso 1: il piano](../map.md)

## Domanda (Question)

Nei controlli e nell'ambiente di prova un'unica **finta** sostituisce SES e Skebby e non parte niente di vero (ARCHITECTURE.md, «Servizi esterni»). Restano da collocare nel piano le verifiche che chiedono il servizio vero, ciascuna solo con l'autorizzazione dell'utente:

1. **Amazon SES:** gli esiti con gli indirizzi simulati, che chiedono un account AWS; e la firma degli esiti via SNS.
2. **Skebby:** la modalità di prova e la lettura del contratto sui dati prima di aprire l'account.
3. **IstatData:** il calcolo provato su una lettura salvata; quando si legge davvero dal servizio pubblico.

Per ciascuno: durante la costruzione, alla tappa che lo usa, oppure solo prima del pilota; e cosa si prova intanto con la finta. Dipende dalla [ricerca](01-ricerca-piattaforma-servizi.md) e dalla forma decisa in [Come si divide la costruzione](03-come-si-divide.md).

## Risposta (Answer)

## Commenti (Comments)

- 28/11/2026, dal ticket [Verifiche su Scalingo](07-verifiche-su-scalingo.md): la prima accensione dell'app di prova su Scalingo è alla fine delle fondamenta (sesta sessione breve), nella prova gratuita dell'account di ƎE, con l'agente che usa una chiave a tempo. Se le verifiche di SES o di Skebby chiedono l'app vera, possono stare nella stessa accensione; restano da decidere qui, con i loro account.
- 28/11/2026, **decisione 1, Amazon SES: B, alla seconda accensione prima del pilota** (scelta dell'utente, sulla raccomandazione). Pagina della decisione: https://claude.ai/artifact/ThXD3oEKXr4BJaFLA1xmzD (linea dei pezzi con le tre opzioni, cosa serve, un esempio inventato di prova riuscita e di prova con un problema, tabella di ciò che copre la finta). Account AWS di ƎE con Milano accesa, righe del sottodominio d'invio nel dominio di ƎE, uscita dalla «sandbox» e prova con gli indirizzi simulati (`success@`, `bounce@`, `suppressionlist@`, `complaint@`, `ooto@`) si fanno **insieme, alla seconda accensione**, quando servono comunque per il pilota; l'agente lavora con una chiave a tempo limitata a SES e SNS a Milano, creata e poi cancellata dall'utente. Nel piano **almeno 5 giorni** prima del pilota per l'attesa di Amazon (fino a 96 ore) e delle righe del dominio. *Intanto*, nei controlli automatici, la finta copre i quattro esiti, il rifiuto temporaneo, il ritardo e l'esito non noto dopo 24 ore; la firma SNS si prova con una chiave di prova nostra (un esito con la firma sbagliata si scarta). Costo della prova: meno di 1 centesimo. *Scartate:* A, alla prima accensione (la caricherebbe di account AWS e dominio di ƎE, che non dipendono da noi, senza salvare lavoro: tutto sta in un punto solo del codice); C, nessuna prova prima del pilota (il primo errore sarebbe su una persona vera).
- 28/11/2026, **decisione 2, Skebby: tutto alla seconda accensione, prima del pilota** (scelta dell'utente, sulla raccomandazione, domanda diretta). Motivo: gli SMS veri devono partire con l'alias di ƎE iscritto nel Registro AGCOM, il cui testo aspetta il parere sul nome; prima la prova vera non si può fare con il mittente giusto. In quel momento: l'utente rilegge con l'agente il **contratto sui dati in vigore quel giorno** (quello letto il 27/11/2026 può cambiare) prima di aprire l'account; l'agente prepara una **domanda scritta** a Skebby su come si attiva la modalità di prova e se chiama l'indirizzo dello stato finale, e la manda l'**utente**, da ƎE, all'apertura; se la modalità non c'è o non manda lo stato finale, **2–3 SMS veri al numero dell'utente**, solo con il suo sì di quel giorno (pochi centesimi). *Intanto* la finta copre recapitato, non recapitato con il motivo, esito non noto e il codice segreto nel percorso dello stato finale. *Scartate:* la domanda a Skebby subito (si saprebbe prima, ma il piano non cambia); l'account già nelle fondamenta (senza alias iscritto la prova vera non si fa comunque).
