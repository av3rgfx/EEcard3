# Ricerca: inoltrare le bollette dalle caselle email più usate

Type: research
Status: resolved
Blocked by: —
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

All'attivazione l'inquilino imposta l'inoltro automatico dei soli fornitori scelti verso il suo [indirizzo per le bollette](../../../GLOSSARY.md), con un aiuto passo passo o al banco ([PRODUCT.md](../../../PRODUCT.md) §12, 19/10/2026). Cosa chiede davvero ciascuna casella usata in Italia, sulle fonti ufficiali aggiornate dei fornitori della casella?

Caselle: Gmail, Outlook.com (Hotmail, Live), Libero, Virgilio, iCloud Mail, Yahoo Mail; se una fonte affidabile lo indica, la casella dell'operatore telefonico più diffusa (per esempio TIM o Tiscali). Per ciascuna:

1. Si può inoltrare **solo** le email di certi mittenti (filtro o regola)? Con quale condizione (mittente, oggetto, dominio)?
2. Serve una **conferma** dell'indirizzo di destinazione (codice o link mandato a quell'indirizzo)? Ne segue che la piattaforma deve mostrare quel messaggio all'inquilino?
3. Si fa **dal telefono** (app o sito mobile) o solo dal computer?
4. Limiti: numero di regole o di inoltri, inoltro dell'allegato intatto, servizi a pagamento, blocchi dell'inoltro automatico verso domini esterni.
5. Cosa succede al messaggio inoltrato per chi lo riceve (mittente originale visibile, allegato PDF conservato, controlli SPF, DKIM, DMARC e ARC), quanto basta a capire se la piattaforma riconosce il fornitore vero.

Serve alla specifica di [Come arriva una bolletta](03-specifica-arrivo.md) e all'aiuto al banco. Non serve al ticket [Cosa chiede il percorso 3 alle fondamenta](01-cosa-chiede-alle-fondamenta.md).

Vincoli: solo lettura di pagine pubbliche; nessun account creato, nessuna email inviata, nessun servizio provato. Risultati in `docs/ricerca/inoltro-bollette.md`, con la data di lettura e il link a ogni fonte primaria, e la distinzione fra fonte, inferenza e da verificare (come in [docs/ricerca/bollette.md](../../../docs/ricerca/bollette.md), che ha già un cenno su Gmail).

## Risposta (Answer)

Chiusa il 30/11/2026. Ricerca in [docs/ricerca/inoltro-bollette.md](../../../docs/ricerca/inoltro-bollette.md), su pagine pubbliche lette lo stesso giorno, senza account né prove. In breve:

- **Il piano regge su Gmail, Outlook.com, iCloud Mail e TIM Mail.** Inoltrano in automatico solo le email di certi mittenti, con un filtro o una regola.
- **Non regge su Libero, Virgilio e Yahoo.** I filtri spostano o scartano soltanto. L'inoltro verso un indirizzo esterno c'è solo con l'abbonamento a pagamento e manda **tutta** la posta. Per queste caselle serve un'altra strada, da decidere nel ticket [Specifica: come arriva una bolletta](03-specifica-arrivo.md): inoltro a mano, caricamento del PDF o indirizzo per le bollette dato come recapito al fornitore.
- **Conferma della destinazione.** Gmail e Yahoo mandano un messaggio di verifica all'indirizzo per le bollette, e la piattaforma deve mostrarlo all'inquilino. Outlook.com chiede invece la verifica in due passaggi del titolare.
- **Computer più che telefono.** Le guide ufficiali descrivono quasi tutte la procedura dal browser del computer; nell'app Outlook le regole non si raggiungono. Al banco l'inquilino entra da sé nella sua casella, senza dare la password all'operatore.
- **Il mittente non basta a riconoscere il fornitore.** L'inoltro di solito fa fallire il controllo SPF, e DKIM regge solo se il messaggio non cambia. Con «Inoltra» di Outlook.com il messaggio sembra mandato dall'inquilino. Il fornitore lo conferma la persona, come già deciso per importo e scadenza.
- **Da verificare:** se mittente originale e PDF arrivano intatti. Si può provare solo su caselle di prova con dati inventati, e serve l'autorizzazione dell'utente.
