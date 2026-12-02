# Specifica: scadenze, promemoria e pagamento

Type: grilling
Status: claimed
Blocked by: 03
Mappa: [Percorso 3: le bollette dell'inquilino](../map.md)

## Domanda (Question)

Una volta nello spazio, come vive una bolletta fino a «pagata» o «addebitata»? Cosa vede l'inquilino nella home e quando riceve un promemoria?

Già deciso: la home mostra ciò che richiede attenzione, per esempio una bolletta da pagare; vedere l'avviso non vuol dire averla pagata (PRODUCT.md §5.3); niente pagamento nell'app, solo il [canale di pagamento](../../../GLOSSARY.md) esistente (§7.6); le [bollette domiciliate](../../../GLOSSARY.md) si segnano una volta; il **codice per il tabaccaio** con il codice originale ritagliato, gli avvisi su commissione e scontrino e «segna come pagata» (§12, 30/11/2026); mostrare il codice non cambia lo stato (§7.4).

Da decidere, almeno:
- quali stati ha una bolletta e quali si ricavano dai fatti, come per il canone (stati ricavati, mai scritti a mano);
- «segna come pagata»: con quale prova (foto dello scontrino, ricevuta della banca, niente) e come si annulla un errore;
- promemoria: quando, quanti, su quale canale (email, SMS, solo nell'app), cosa dicono senza mostrare il contenuto fuori dallo spazio;
- la bolletta domiciliata il cui addebito non va a buon fine (oggi la piattaforma non può saperlo);
- importi al centesimo e separatore delle migliaia, come per il canone.

## Commenti (Comments)

Dal ticket [Specifica: come arriva una bolletta](03-specifica-arrivo.md) (2/12/2026, PRODUCT.md §10.11): qui si decidono anche il canale e la frequenza degli avvisi «è arrivata una bolletta» e «la bolletta attesa non è arrivata», e cosa succede a una bolletta da confermare che l'inquilino non conferma. Una bolletta entra nelle scadenze solo dopo la conferma; un doppione in attesa di risposta non entra; la bolletta sostituita non si paga.

Discussione del 2/12/2026, una decisione alla volta in chat. Prova sulle bollette non chiusa: ogni automatismo è «da confermare con la prova». Vincoli: le otto strade di «Cosa chiede il percorso 3 alle fondamenta» (PR #86, non ancora unita; voci 5 e 8 sul lavoro notturno e sui messaggi di più tipi) e il percorso 1 finito.

**B1. Stati della bolletta** (confermata dall'utente, opzione consigliata). Ricavati dai fatti, mai scritti a mano: *da confermare* (arrivata, dati proposti); *da pagare* (confermata, scadenza non passata); *scaduta* (scadenza passata, non segnata come pagata); *segnata come pagata* (l'inquilino l'ha detto; si vede quando e se c'è lo scontrino, che resta un dettaglio e non uno stato); per la domiciliata *addebito previsto* il giorno dell'addebito e poi *addebito passato*, dedotto dalla data e non confermato da nessuno; *sostituita*. Parole sullo schermo al design. Esempio usato: Maria Rossi, luce «Lumen Energia» 84,30 € con scadenza 15/3/2027, gas «GasNord» domiciliato il 20/3/2027 (inventati). *Scartate:* solo «da pagare» e «pagata» («pagata» fa credere che Connetto lo sappia, contro §7.4; la scaduta sembra uguale a quella che scade fra un mese); due stati di pagata, con o senza scontrino (più parole e un senso di colpa per chi paga dall'app della banca senza ricevuta). *Motivo:* Connetto non sa mai se il fornitore ha incassato (§7.4): la parola dice solo ciò che sa.
