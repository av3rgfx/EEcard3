# Riepilogo della specifica del percorso 3 e conferma

Type: grilling
Status: claimed
Blocked by: 03, 04, 05, 06, 07
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

La specifica del percorso 3, messa insieme dai ticket della specifica, è quella che l'utente vuole? Si scrive come sezione di PRODUCT.md §10 («Specifica del percorso 3: le bollette dell'inquilino»), con la sintesi in §12 e le parole nuove in GLOSSARY.md, come per il percorso 1. Il riepilogo dice anche cosa resta fuori dal pilota e quali pareri servono, e se la [Prova sulle bollette](../../controllo-a/issues/08-prova-bollette.md) è chiusa oppure l'automatismo è ancora «da confermare».

Dopo la conferma si apre il design del percorso 3 (oggi nella nebbia della mappa).

3/12/2026, dal ticket [Specifica: utenze della nuova casa e Cambia fornitore](05-specifica-utenze-cambia-fornitore.md) (PRODUCT.md §10.13): tre decisioni sono «per ora» e vanno riguardate qui, con le risposte del collaboratore di ƎE e il ticket [Ricerca: un'agenzia che fa le pratiche delle utenze solo con alcune compagnie](10-ricerca-agenzia-compagnie.md): dati catastali copiati dall'operatore (C1), pratica fatta da ƎE fuori da Connetto con la sola registrazione (C3), nessuna frase verso ƎE in «Cambia fornitore» (C7).

5/12/2026, dal ticket [Prova: il codice per il tabaccaio sullo schermo](07-prova-codice-tabaccaio.md): la pagina per il tabaccaio si può promettere per il QR pagoPA (si legge su uno schermo), senza promettere che ogni punto la legga; Data Matrix, codici a barre e lettura al banco restano «da verificare».

5/12/2026, dal ticket [Specifica: lo spazio protetto e la fine dei rapporti](06-specifica-spazio-protetto.md) (PRODUCT.md §10.14): la condivisione delle bollette (aggiunta su preferenza dell'utente) è un pezzo in più rispetto a «Connetto non manda mai una bolletta ad altri» (§10.11, §10.13, rimandi già aggiunti): nel riepilogo controllare che tutta la specifica la tenga presente. Sette domande nuove per il parere privacy, nel ticket. Resta da fare prima di questo riepilogo, se possibile, la revisione del caso Libero, Virgilio o Yahoo con un fornitore a email unica (mappa, «Non ancora specificato»).

5/12/2026, **rilettura della specifica** (agente, `grilling` e `domain-modeling`): la [Prova sulle bollette](../../controllo-a/issues/08-prova-bollette.md) è ancora aperta; la pagina per il tabaccaio sta solo in §12 (30/11/2026), non in §10; C1, C3 e C7 ancora «per ora»; caso Libero ancora da rivedere (in più: una casella mai aperta si spegne da sola); parole da correggere: «Connetto non manda mai una bolletta ad altri» rispetto alla condivisione, «recapito» usato per il recapito presso il fornitore e per email e cellulare della persona (§10.14, S1), definizione del recapito presso il fornitore che non comprende quello scritto da ƎE nella voltura.

5/12/2026, **decisione R1 dell'utente: la Prova sulle bollette e il pilota.** La prova non è chiusa: l'automatismo resta «da confermare». Opzioni: A. se la prova manca, il pilota parte in «modo prudente» (QR sicuro, testo sempre «controlla», «registrata da sola» mai proposta, bolletta attesa solo con la data indicata dall'inquilino); la prova si fa appena ci sono i volontari, possibilmente prima dell'architettura del percorso 3, e accende l'automatismo fornitore per fornitore anche a pilota avviato; B. senza prova il percorso 3 non si costruisce; C. misura nel pilota con le bollette vere degli inquilini (dati di clienti, parere prima). Raccomandazione dell'agente: A. **Scelta dell'utente: A.**

5/12/2026, **decisione R2 dell'utente: la pagina per il tabaccaio senza QR** (dalla [prova del codice](07-prova-codice-tabaccaio.md)). Opzioni: A. la stessa pagina per ogni codice stampato (QR, Data Matrix e codice a barre del bollettino, codice a barre della bolletta), almeno alla misura di stampa, con «Mostra la pagina intera» sempre presente; la lettura si promette solo per il QR, gli altri codici e i lettori del banco «da verificare»; prova al banco con codici inventati (con l'autorizzazione dell'utente) o domanda alle reti prima del pilota, senza bloccarlo; B. pagina ritagliata solo per il QR, per gli altri la pagina intera; C. prima la verifica al banco, poi la decisione. Raccomandazione dell'agente: A. **Scelta dell'utente: A.** La pagina entra nella specifica in §10.12.

5/12/2026, **decisione R3 dell'utente: dati catastali, C1 senza «per ora».** Con le risposte del collaboratore (ƎE fa già volture e subentri con le app delle sue compagnie e quei dati li usa). Opzioni: A. confermare C1: l'operatore li copia una volta dalla visura, servono alla sua pratica e a chi fa da sé; resta la domanda all'avvocato su chi risponde dei dati sbagliati firmati dall'inquilino; B. copiati solo su richiesta di chi fa da sé; C. fuori da Connetto. Raccomandazione dell'agente: A. **Scelta dell'utente: A.**

5/12/2026, **decisione R4 dell'utente: la pratica di ƎE fuori da Connetto, C3 senza «per ora».** Con la [ricerca](10-ricerca-agenzia-compagnie.md) (testo neutro non promuove; compagnie, offerte o contatto di chi vende per loro fanno di Connetto un canale di vendita; rapporto agenzia–compagnie all'avvocato). Opzioni: A. confermare C3 fino ai pareri: solo il fatto «voltura della luce fatta da ƎE il …, fornitore …», senza aggettivi, loghi, offerte o contatti; pratica dentro Connetto e «Fallo fare a ƎE» pronte e spente; B. il fatto senza il nome del fornitore; C. pratica subito dentro Connetto. Raccomandazione dell'agente: A. **Scelta dell'utente: A.**
