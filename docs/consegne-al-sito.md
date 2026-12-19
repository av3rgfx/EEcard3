# Consegne da Connetto al sito di ƎE

Registro delle decisioni di Connetto che toccano il sito di ƎE (repository separato `av3rgfx/Conneto-Sito`), da leggere a inizio sessione da chi lavora sul sito, con Claude Code o Codex. Lo scrivono solo le sessioni di Connetto, una voce per consegna, la più recente in cima; il sito non si modifica da qui. Il contratto tecnico è in [integrazione-sito.md](integrazione-sito.md), che prevale su questo registro; le consegne arrivate *dal* sito sono annotate nel ticket [Integrazione con il sito di ƎE](../.scratch/proposte-collaboratore-4-novembre/issues/13-integrazione-sito.md).

Ogni voce segue la [§10 del contratto](integrazione-sito.md#10-aggiornamenti-fra-i-due-progetti): decisione e fonte, cosa cambia per il sito, compatibilità, disponibilità effettiva, prove, azione richiesta al sito. Mai segreti, chiavi, indirizzi inventati o dati reali.

---

## 19/12/2026: come servire la pagina d'errore fissa (prova su Scalingo)

**Decisione e fonte.** Esito dell'accensione dell'app di prova su Scalingo del 19/12/2026 ([ARCHITECTURE.md](../ARCHITECTURE.md), «Esiti dell'accensione su Scalingo»). Completa la voce del 17/12/2026 qui sotto; il file non cambia.

**Cosa cambia per il sito.** Tre condizioni per l'indirizzo del file:
- servirlo come **`Content-Type: text/html; charset=utf-8`**. Scalingo ripete il tipo dichiarato da chi ospita il file: servito come testo semplice, il browser dei clienti mostrerebbe il codice della pagina invece della pagina;
- indirizzo **https**, **sempre raggiungibile**, senza reindirizzamenti, senza cookie né accesso. Scalingo scarica il file solo quando l'app di Connetto riparte; se in quel momento non lo raggiunge, ai clienti mostra la sua pagina in inglese;
- dopo ogni cambio del file sul sito, **Connetto deve far ripartire l'app** perché Scalingo prenda la versione nuova: il sito lo dice all'utente, con una voce o di persona.

**Compatibilità.** Nessun cambio al contratto tecnico né agli elenchi (versione 1).

**Disponibilità effettiva.** Da subito; vale anche per la seconda versione, quella con il numero.

**Prove.** Sull'app di prova, con il file messo a disposizione dall'app stessa come `text/html`: app ferma, nessun contenitore web, connessione interrotta e lentezza oltre 60 secondi mostrano la pagina giusta come pagina; con il file grezzo di GitHub il testo arrivava come testo semplice; con un indirizzo che non esiste, la pagina di Scalingo. Da rifare una volta con l'indirizzo del sito.

**Azione richiesta al sito.** Quando pubblica il file, controllare il tipo con cui il server lo serve e scrivere qui l'indirizzo; resta la domanda della voce del 28/11/2026 su dove gira il sito.

---

## 17/12/2026: il file della pagina d'errore fissa, da pubblicare

**Decisione e fonte.** Testo confermato dall'utente il 17/12/2026 ([DESIGN.md](../DESIGN.md), «Stati comuni», «Pagina fissa»), che completa la voce del 28/11/2026 qui sotto. Il file è [`app/pagine-fisse/connetto-non-risponde.html`](../app/pagine-fisse/connetto-non-risponde.html) in questo repository.

**Cosa cambia per il sito.** Il sito pubblica quel file **così com'è**, senza cambiarne il testo, a un indirizzo fisso, senza reindirizzamenti né pagine intermedie. È un file solo (circa 2,5 KB): stile dentro, nessuno script, nessun carattere scaricato, in chiaro e in scuro. «Riprova» ricarica l'indirizzo di Connetto, perché è Scalingo a mostrare la pagina al posto dell'app.

**Compatibilità.** Nessun cambio al contratto tecnico né agli elenchi (versione 1).

**Disponibilità effettiva.** Il file c'è da oggi. **Arriverà una seconda versione** quando ƎE decide il numero da chiamare: la frase diventerà «…chiama ƎE allo [numero] o passa in agenzia.», con il numero che si tocca e chiama; la consegna avrà una voce nuova qui. Finché il sito non lo pubblica, le prove di Connetto usano il file di questo repository.

**Prove.** Nell'accensione dell'app di prova su Scalingo (sessione 1.6) con il file di questo repository; l'esito è in [ARCHITECTURE.md](../ARCHITECTURE.md), «Esiti dell'accensione su Scalingo». Da rifare una volta con l'indirizzo del sito, quando c'è.

**Azione richiesta al sito.** Pubblicare il file a un indirizzo fisso e scrivere qui (o dire all'utente) quell'indirizzo; resta la domanda della voce del 28/11/2026 su dove gira il sito (se gira su Scalingo, la scelta torna a Connetto).

---

## 28/11/2026: pagina d'errore fissa di Connetto ospitata sul sito

**Decisione e fonte.** Decisione dell'utente del 28/11/2026 ([ARCHITECTURE.md](../ARCHITECTURE.md), «Verifiche su Scalingo»; [ticket](../.scratch/costruzione-percorso-1/issues/07-verifiche-su-scalingo.md)). Quando Connetto è ferma, bloccata o lenta, Scalingo mostra ai clienti una pagina fissa («Connetto non risponde, i tuoi dati sono al sicuro…», testo in [ARCHITECTURE.md](../ARCHITECTURE.md), «Piano carta», da rivedere con DESIGN.md). Quella pagina deve stare a un indirizzo pubblico fuori da Connetto: si è scelto il sito di ƎE.

**Cosa cambia per il sito.** Il sito pubblica **un file HTML statico**, con stile e immagini già dentro, al massimo 10 MB, a un **indirizzo fisso** che non cambia. Scalingo lo scarica e lo tiene in memoria: i clienti non vedono l'indirizzo e non navigano sul sito da lì.

**Compatibilità.** Nessun cambio al contratto tecnico né agli elenchi (versione 1).

**Disponibilità effettiva.** Il file lo scrive Connetto nelle fondamenta e lo consegna con una voce nuova; prima di allora non c'è niente da pubblicare.

**Prove.** Nella prima accensione dell'app di prova su Scalingo, alla fine delle fondamenta: app ferma, bloccata e lenta mostrano la pagina giusta, e una volta con il file non raggiungibile.

**Azione richiesta al sito.** Verificare e scrivere qui (o dire all'utente) dove gira il sito: **se gira anch'esso su Scalingo**, la scelta torna a Connetto (archivio compatibile S3), perché le due cose si fermerebbero insieme. Altrimenti prevedere il percorso fisso per il file, senza reindirizzamenti né pagine intermedie.

---

## 27/11/2026: controllo B superato, limiti e rotazione della chiave

**Decisione e fonte.** Controllo B del percorso 1 confermato dall'utente il 27/11/2026 ([PRODUCT.md](../PRODUCT.md) §12; [ARCHITECTURE.md](../ARCHITECTURE.md), «Richieste del collaboratore di ƎE»).

**Cosa cambia per il sito.** Le proposte tecniche del contratto diventano decise: **60 richieste al minuto** per chiave (oltre, `429` con `Retry-After`); la chiave del sito si cambia **una volta l'anno** e subito se può essere uscita, con due chiavi attive durante il cambio; formato della **versione 1** con i due elenchi, valutazioni e professionisti ([integrazione-sito.md](integrazione-sito.md) §4–§6).

**Compatibilità.** Nessun campo cambia (versione 1).

**Disponibilità effettiva.** Nessun indirizzo né chiave: arrivano con la costruzione e dopo il parere sul nome.

**Prove.** Quelle di [integrazione-sito.md](integrazione-sito.md) §8, da fare quando gli elenchi esistono.

**Azione richiesta al sito.** Leggere al massimo una volta ogni pochi minuti (intervallo più cache entro 15 minuti) e prevedere il cambio annuale della chiave.

---

## 26/11/2026: commercialista nella Rete ƎE, aste rimandate

**Decisione e fonte.** Decisioni dell'utente del 26/11/2026 nel ticket [Audio del collaboratore su aste, commercialisti e pubblicità](../.scratch/proposte-collaboratore-4-novembre/issues/15-audio-aste-commercialisti.md) ([PRODUCT.md](../PRODUCT.md) §12, 26/11/2026).

**Cosa cambia per il sito.** Il **commercialista** entra fra i mestieri iniziali della Rete ƎE per la compravendita, accanto a geometra, ingegnere e notaio: il campo `professione` lo comprende. L'assistenza a chi partecipa alle **aste** passa da esclusa a rimandata, solo come mestiere della rete nel percorso per chi vende dopo il pilota: oggi sul sito non cambia nulla, niente sezione, catalogo o testi sulle aste. Se un professionista ha un rapporto con ƎE (per esempio lo studio che ne segue la contabilità), arriva con `nota_rapporto_economico`, come già previsto.

**Compatibilità.** Nessun campo nuovo (versione 1); un valore in più nell'elenco di `professione`, ancora da chiudere con il collaboratore.

**Disponibilità effettiva.** Nessuna: l'elenco dei professionisti resta vuoto finché la rete è spenta (24/11/2026).

**Prove.** Nessuna.

**Azione richiesta al sito.** Nessuna; se il sito presenta i mestieri della rete, può citare anche il commercialista, senza nomi.

---

## 26/11/2026: aspetto della tessera fisica di chi possiede una casa

**Decisione e fonte.** Decisioni dell'utente del 26/11/2026 nel ticket [Colore della tessera fisica di chi possiede una casa](../.scratch/design-percorso-1/issues/26-colore-tessera-chi-possiede.md) ([DESIGN.md](../DESIGN.md), «Tessera fisica di chi possiede una casa (percorso 1)»).

**Cosa cambia per il sito.** Si chiude il punto lasciato aperto il 7/11/2026 («il colore non è scelto»): la tessera fisica di chi possiede una casa è **verde bosco con lamina rame**, quella dell'inquilino resta **arancione con lamina arancione**, tutte e due opache e **alla pari**. Se il sito presenta le tessere: nessuna è «premium», «superiore» o «più ricca», e nessuna dà vantaggi; il verde dice solo che la persona possiede una casa. I colori pensati all'inizio per livelli (bianco, rosso, argento, oro, diamante, arcobaleno) non si usano.

**Compatibilità.** Nessun campo cambia (versione 1).

**Disponibilità effettiva.** Nessuna tessera è ordinata: tonalità e lamine si fissano sul campione del fornitore.

**Prove.** Nessuna.

**Azione richiesta al sito.** Nessuna; se il sito mostra già una tessera di un altro colore, non pubblicarla come definitiva.

---

## 24/11/2026: testi accanto alla rete senza prima persona

**Decisione e fonte.** Decisione dell'utente del 24/11/2026 nel ticket [Rete ƎE e chi vende nel percorso 1](../.scratch/design-percorso-1/issues/25-rete-ee-chi-vende.md) ([DESIGN.md](../DESIGN.md), «Rete ƎE (percorso 1)»): le bozze accanto alla rete non parlano più in prima persona, come il resto di Connetto.

**Cosa cambia per il sito.** Le bozze in [integrazione-sito.md](integrazione-sito.md) §6 diventano «Professionisti che ƎE conosce perché lavora in questa zona…» e «Prima di indicarli ƎE controlla… e lo ricontrolla ogni anno»; la bozza «chi fa cosa» (domanda F14) usa il «tu» e «persone che ƎE conosce». Restano bozze, da non pubblicare prima del controllo dell'avvocato.

**Compatibilità.** Nessun campo cambia (versione 1).

**Disponibilità effettiva.** Solo testi in bozza.

**Prove.** Nessuna.

**Azione richiesta al sito.** Se il sito tiene già copia delle bozze, aggiornarla; nulla da pubblicare.

---

## 24/11/2026: elenco dei professionisti vuoto all'avvio del pilota

**Decisione e fonte.** Decisioni dell'utente del 23 e del 24/11/2026 nel ticket [Sostenibilità e ordine dei percorsi: la chiusura dello studio](../.scratch/proposte-collaboratore-4-novembre/issues/12-sostenibilita-ordine.md) ([PRODUCT.md](../PRODUCT.md) §12, 24/11/2026), che chiude la mappa delle proposte del collaboratore di ƎE.

**Cosa cambia per il sito.**
1. Il pilota di Connetto può partire con la **Rete ƎE spenta**, finché mancano i pareri dell'avvocato e privacy sulla rete e i testi definitivi ([integrazione-sito.md](integrazione-sito.md) §6). In quel periodo l'elenco dei professionisti è **vuoto**; poi la rete si accende senza cambiare il contratto.
2. **Fascicolo per la vendita e altri servizi per chi vende** passano a dopo il pilota, nel percorso per chi vende: per ora non c'è nulla da presentare sul sito.
3. Ordine dei percorsi di Connetto dopo il pilota: prima il percorso per chi vende, poi le altre agenzie. Nulla cambia oggi per il sito.

**Compatibilità.** Nessun campo cambia (versione 1): un elenco vuoto è una risposta valida.

**Disponibilità effettiva.** Solo decisioni; nessun endpoint esiste.

**Prove.** Nessuna: non ci sono codice né dati. Da aggiungere alle verifiche condivise (§8), quando esisteranno: con l'elenco vuoto il sito non mostra la sezione dei professionisti né segnaposto.

**Azione richiesta al sito.**
- Prevedere che l'elenco dei professionisti possa restare vuoto anche a lungo, all'avvio: niente sezione vuota, niente «presto disponibile», niente nomi presi altrove.
- Non presentare sul sito un fascicolo per la vendita o servizi per chi vende diversi dalla valutazione.

---

## 23/11/2026: tessera di chi possiede una casa

**Decisione e fonte.** Decisioni dell'utente del 23/11/2026 nel ticket [Quale tessera ha chi affitta e vende insieme](../.scratch/proposte-collaboratore-4-novembre/issues/14-tessera-affitta-e-vende.md) ([PRODUCT.md](../PRODUCT.md) §12, 23/11/2026), sulla risposta del collaboratore di ƎE dell'8/11/2026. Cambia in parte il punto 4 della voce del 7/11/2026.

**Cosa cambia per il sito.**
1. La seconda tessera fisica, di un altro colore, non è più «di chi vende» ma **di chi possiede una casa** con ƎE, affittata, gestita o in vendita. L'arancione resta all'inquilino. Chi affitta e vende insieme ha una tessera sola.
2. La tessera resta un segno consegnato **solo in agenzia**: niente vantaggi, sconti, servizi in più, livelli o prezzi. Il «gradino più alto» di cui parla il collaboratore riguarda solo l'aspetto.
3. Il colore **non è ancora scelto**: si sceglie nella mappa del design di Connetto.

**Compatibilità.** Nessun cambiamento al contratto (versione 1): il sito non legge dati sulla tessera.

**Disponibilità effettiva.** Solo una decisione; nulla di nuovo esiste. Il controllo B di Connetto non aspetta più i ticket delle proposte del collaboratore.

**Prove.** Nessuna: non c'è nulla da provare.

**Azione richiesta al sito.**
- Se il sito parla della tessera, non chiamarla più «tessera di chi vende»: è la tessera di chi possiede una casa con ƎE, consegnata in agenzia, senza vantaggi né prezzi.
- Non mostrarla con un colore o un disegno finché il colore non è scelto.

---

## 22/11/2026: nessuna ricerca in zona accanto alla rete

**Decisione e fonte.** Decisioni dell'utente del 22/11/2026 nel ticket [Ricerca dei professionisti in zona](../.scratch/proposte-collaboratore-4-novembre/issues/10-ricerca-in-zona.md) ([PRODUCT.md](../PRODUCT.md) §12, 22/11/2026). La proposta 9 del collaboratore di ƎE («trovare professionisti in zona, anche con Google») è **rimandata**: torna solo se nel pilota mancano spesso mestieri o zone.

**Cosa cambia per il sito.** Accanto alla Rete ƎE **non va aggiunta** nessuna ricerca in zona, nessun riquadro di Google e nessun collegamento a Google Maps. Al contatto vale la stessa regola di Connetto: l'agenzia indica solo chi conosce; se un visitatore chiede un mestiere che la rete non ha, gli dice che non conosce nessuno e non passa nomi trovati online.

**Compatibilità.** Nessun campo del contratto cambia ([integrazione-sito.md](integrazione-sito.md) §6).

**Disponibilità effettiva.** Solo una decisione; nulla di nuovo esiste.

**Prove.** Nessuna: non ci sono codice né dati.

**Azione richiesta al sito.** Nessuna, se il sito non ha già una ricerca o un collegamento a Google accanto alla rete; se li ha, toglierli o segnalarlo a Connetto.

---

## 13/11/2026: regole del marchio di Connetto (colori, icone, scritta provvisoria)

**Decisione e fonte.** Decisioni dell'utente del 13/11/2026, prese con la skill `logo-design` ([DESIGN.md](../DESIGN.md), «Identità»; regole e file in [assets/marchio/](../assets/marchio/README.md), «Guida d'uso»). C–Legame resta il simbolo, con forma e file invariati.

**Cosa cambia per il sito** (solo per la copia dei valori visivi `docs/brand/CONNETTO.md`):
1. **Colori del simbolo.** Di regola il colore del testo; anche arancio (#c4460f sul chiaro, #ff7a45 sullo scuro) solo per icona dell'app, icona del browser e copertina delle email. Nessun token cambia valore: sono i colori dei pulsanti già noti.
2. **Icone.** Due file nuovi in Connetto: `icona-app.svg` (simbolo bianco su piastra arancio) e `favicon.svg` (simbolo arancio, versione piccola). Sono le icone di Connetto, **non** del sito di ƎE.
3. **Scritta «Connetto».** C'è solo una preferenza provvisoria (le due «t» con una stanghetta sola); decade se il parere cambia il nome. Non va copiata come definitiva.
4. **Misure.** Spazio libero intorno a simbolo e scritta pari a metà dell'altezza del simbolo; minimi in «Guida d'uso».

**Compatibilità.** Nessun campo del contratto cambia; nessun valore già copiato cambia.

**Disponibilità effettiva.** Solo regole e file nel repository di Connetto; nessuna pagina pubblica.

**Prove.** Pagine di prova con dati inventati, verificate nel browser a 16 px su chiaro e scuro; nessuna prova con persone.

**Azione richiesta al sito.** Aggiornare la copia dei valori, segnando questa versione. **Nulla da pubblicare**: vale ancora il punto 7 della voce del 12/11/2026, niente nome e simbolo di Connetto sul sito prima del parere sul marchio.

---

## 12/11/2026: contratto con il sito (ritiri, casa venduta, campi dei professionisti, nome Connetto)

**Decisione e fonte.** Otto decisioni dell'utente del 12/11/2026 ([PRODUCT.md](../PRODUCT.md) §12, 12/11/2026, «Integrazione con il sito di ƎE»; ticket [Integrazione con il sito di ƎE](../.scratch/proposte-collaboratore-4-novembre/issues/13-integrazione-sito.md)), senza risposte del collaboratore di ƎE, dell'avvocato o dell'esperto privacy. Precisa le voci del 12/11 (trasparenza) e dell'8/11/2026; contratto aggiornato in [integrazione-sito.md](integrazione-sito.md) §1, §4, §5, §6, §7, §8 e §9.

**Cosa cambia per il sito.**
1. **Ritiri entro 15 minuti (T_ritiro).** Una voce che non c'è più nell'elenco di Connetto deve sparire da tutte le pagine e copie del sito, cache pubblica compresa, entro 15 minuti; vale per valutazioni e professionisti. Regola pratica: intervallo di lettura più durata della cache non oltre 15 minuti (per esempio lettura ogni 5 minuti, cache di 10 al massimo).
2. **Connetto non risponde.** Dopo 15 minuti senza una lettura valida il sito toglie le voci di quella sezione, mostra un messaggio neutro con il contatto dell'agenzia e avvisa chi mantiene il sito. Nessuna eccezione e nessun «aggiornato alle …» oltre i 15 minuti. Le scadenze delle valutazioni il sito le applica comunque da solo.
3. **Casa venduta.** Una valutazione esce dall'elenco anche quando l'operatore registra la vendita: per il sito è un ritiro come gli altri, senza campi nuovi.
4. **Zona, tipo, metri quadri** (§5): zona mai più piccola di un quartiere o di una frazione (il comune intero se piccolo), mai via, civico o CAP, la stessa lista per valutazioni e professionisti; tipo da un elenco chiuso di al massimo 6 parole; metri quadri interi, con il nome della misura accanto. Gli elenchi veri li dà ƎE: la bozza dei tipi (appartamento, attico, casa indipendente, villa, villetta a schiera) **non è approvata** e non va pubblicata come definitiva.
5. **Professionisti, campi chiusi** (§6): solo nome pubblico, mestiere, zona, presentazione e nota sul rapporto economico. Il sito non aggiunge foto, link al sito del professionista o telefono dello studio, neanche presi da altre fonti.
6. **Campi sui soldi, nomi definitivi** (§6): per voce `nota_rapporto_economico` (fino a 160 caratteri o `null`: `null` vuol dire solo «niente da mostrare», mai «nessun rapporto»); nell'involucro `frase_rapporti_economici` (fino a 200 caratteri o `null`), che contiene **il testo stesso** della frase da mostrare, approvato, e arriva solo se vero per tutti. Il sito mostra il testo così com'è, non ne tiene una copia propria e, con `null`, non mostra frasi sui soldi. I candidati `rapporto_economico` e `senza_rapporti_economici` della voce precedente **non si usano**.
7. **Nome e simbolo di Connetto.** La sezione della landing che presenta Connetto **non si pubblica con nome e simbolo di Connetto** finché non arriva il parere sul marchio: nell'attesa, se il sito ne parla, usa una descrizione senza nome (per esempio «l'app per i clienti di ƎE») con il logo di ƎE. Valutazioni e professionisti si pubblicano senza bisogno del nome.
8. **Copia dei valori visivi di Connetto** (`docs/brand/CONNETTO.md` del sito): resta come riferimento solo per la sezione su Connetto, con scritto da quale versione di Connetto è presa; la fonte resta DESIGN.md di Connetto. I cambiamenti che la toccano arriveranno con una voce di questo registro.
9. **Dati dei visitatori:** come già deciso il 12/11, ƎE non li manda ai professionisti; il sito non lo prevede.

**Compatibilità.** Versione 1 invariata nei campi obbligatori. I due campi del punto 6 sono aggiunte facoltative; nessun campo esistente cambia nome o significato.

**Disponibilità effettiva.** Nessun endpoint, nessun codice, nessuna chiave, nessun indirizzo, nessun professionista o elenco reale. Limite di richieste, rotazione delle chiavi e formato si confermano al controllo B, che aspetta ora solo il ticket sulla tessera di chi affitta e vende.

**Prove.** Nessuna: non c'è nulla da provare.

**Azione richiesta al sito.**
- Se il sito prepara la lettura degli elenchi, usare i 15 minuti dei punti 1 e 2 e i nomi del punto 6.
- Non pubblicare la sezione su Connetto con nome e simbolo prima del parere sul marchio (punto 7).
- Annotare in `docs/brand/CONNETTO.md` del sito la versione di Connetto da cui sono presi i valori (punto 8).

---

## 12/11/2026: trasparenza della Rete ƎE (scelta, ordine, rapporti economici)

**Decisione e fonte.** Decisioni dell'utente del 9 e del 12/11/2026 ([PRODUCT.md](../PRODUCT.md) §12, 12/11/2026; ticket [Visibilità gratuita, trasparenza e confini del lavoro dell'agenzia](../.scratch/proposte-collaboratore-4-novembre/issues/09-visibilita-trasparenza.md)). Precisa la voce dell'8/11/2026; contratto in [integrazione-sito.md](integrazione-sito.md) §4 e §6.

**Cosa cambia per il sito.**
1. **Ordine:** i professionisti si mostrano raggruppati per mestiere, poi in ordine alfabetico del nome pubblico, come in Connetto, con una riga che lo dice («In ordine alfabetico, per mestiere»). Niente rotazione, niente ordine scelto a mano, niente «in evidenza».
2. **Testi accanto all'elenco:** chi sono (professionisti che ƎE conosce perché lavora nella zona e che hanno accettato di comparire), che il visitatore può rivolgersi a chi preferisce, che l'iscrizione all'albo si controlla all'ingresso e ogni anno. Sono **bozze** in attesa dell'avvocato: il testo da pubblicare arriverà con una voce nuova di questo registro.
3. **Soldi:** nessuna frase sui rapporti economici, né «gratis» né «nessun compenso», finché Connetto non la consegna. Quando arriverà, la frase generale si mostra solo se l'elenco dice che vale per tutti (campo candidato `senza_rapporti_economici`), e un eventuale rapporto si mostra accanto al nome (campo candidato `rapporto_economico`).
4. **Parole da evitare** sul sito, oltre a quelle dell'8/11: «sponsor», «certificati», «garantiti», «i migliori», «di fiducia», «selezionati per te».
5. **Niente recensioni o giudizi** sui professionisti, e nessun cellulare, email personale o numero d'albo.
6. **Cosa ƎE non fa con la rete:** il lavoro dei professionisti, incarichi o preventivi al posto del cliente, controlli o garanzie sul loro lavoro, invio dei dati del visitatore. Consulenze a pagamento e visibilità venduta ad attività della zona **non sono approvate** (rimandate al parere dell'avvocato).

**Compatibilità.** Due campi facoltativi candidati (`rapporto_economico` per voce, `senza_rapporti_economici` nell'involucro): aggiunta compatibile con la versione 1, nomi da confermare nel ticket 13. Nessun campo esistente cambia.

**Disponibilità effettiva.** Nessun endpoint, nessun codice, nessuna chiave, nessun indirizzo, nessun professionista reale. Il controllo B aspetta ora i ticket 13 e 14.

**Prove.** Nessuna: non c'è nulla da provare.

**Azione richiesta al sito.**
- Se il sito prepara la pagina della rete, usare l'ordine del punto 1 e lasciare gli spazi per i testi dei punti 2 e 3 senza riempirli con testi propri.
- Togliere dalla landing, se ci sono, parole del punto 4 e qualunque «gratis» o «nessun compenso» riferito ai professionisti.

---

## 8/11/2026: professionisti della compravendita e «chi fa cosa»

**Decisione e fonte.** Decisioni dell'utente del 7 e dell'8/11/2026 ([PRODUCT.md](../PRODUCT.md) §12, 8/11/2026; ticket [Professionisti della compravendita: in che forma, e chi fa cosa](../.scratch/proposte-collaboratore-4-novembre/issues/08-professionisti-compravendita-aste.md); parole in [GLOSSARY.md](../GLOSSARY.md)). Precisa la rete del 5/11 e del 6/11/2026; contratto in [integrazione-sito.md](integrazione-sito.md) §6.

**Cosa cambia per il sito.**
1. **Forma:** ƎE **indica** i professionisti della Rete ƎE. Il visitatore sceglie, affida il lavoro e lo paga direttamente al professionista; il contatto passa dall'agenzia, come già deciso (§7 del contratto). ƎE non fa consulenza nelle pratiche e non dà incarichi al posto del cliente: il sito non deve dire il contrario (per esempio «ci pensiamo noi», «ti assegniamo un professionista»).
2. **Parole:** «professionista» per tutti; «Rete ƎE» per quelli che l'agenzia indica; un notaio o un geometra non sono «tecnici». Da evitare, come nel glossario: «partner» (fa pensare a un accordo commerciale) e, per l'indicazione, «segnalazione», «raccomandazione» e «consiglio di fiducia» (fanno pensare a una garanzia sul lavoro altrui).
3. **Quali mestieri:** nella prima versione la rete comprende la **compravendita**. Gli altri servizi della landing (progettare e rinnovare, traslochi, caldaia e idraulica) restano **presentazione con il contatto dell'agenzia, senza nomi**; potranno entrare nella rete solo con una nuova decisione. **Utenze e bollette** non entrano nella rete. **Mutuo e assistenza legale** non si indicano con nomi finché le loro regole non sono verificate.
4. **«Chi fa cosa»:** ci sarà un testo breve, uguale sul sito e in Connetto, accanto all'elenco dei professionisti. Esiste solo una bozza in attesa del controllo dell'avvocato.

**Compatibilità.** Nessun cambiamento ai campi del contratto (versione 1); il campo `professione` resta un elenco chiuso da decidere, all'inizio solo professioni della compravendita.

**Disponibilità effettiva.** Nessun endpoint, nessun codice, nessuna chiave, nessun indirizzo, nessun professionista reale. Il controllo B aspetta ora i ticket 09, 13 e 14.

**Prove.** Nessuna: non c'è nulla da provare.

**Azione richiesta al sito.**
- Controllare i testi della landing e del gruppo «comprare e vendere» con i punti 1–3: niente promesse di consulenza, di incarichi gestiti dall'agenzia o di garanzia sul lavoro dei professionisti; niente nomi di professionisti, neanche d'esempio presentati come reali.
- **Non pubblicare** una spiegazione «chi fa cosa» scritta sul sito: arriverà da Connetto con il testo controllato dall'avvocato.

---

## 7/11/2026: tessera per chi vende

**Decisione e fonte.** Decisioni dell'utente del 7/11/2026 ([PRODUCT.md](../PRODUCT.md) §12; ticket [Una tessera per chi vende e un'app sola](../.scratch/proposte-collaboratore-4-novembre/issues/07-tessera-e-app.md)). Precisa il punto 4 della voce del 6/11/2026.

**Cosa cambia per il sito.**
1. **Cosa è la tessera di chi vende:** un segno per farsi riconoscere in agenzia. Non apre nulla, non dà servizi o sconti e non paga. Il servizio di chi vende in Connetto è la parte base: la casa, i suoi documenti, la valutazione (la prima gratuita) e la rete.
2. **A chi va:** a chi ha una casa in vendita in Connetto, dal giorno della valutazione o dell'incarico di vendita. Si consegna **solo in agenzia**: il sito non la vende, non la spedisce e non la richiede.
3. **Prezzo:** per ora l'adesione di chi ha solo case in vendita è **gratuita**; le valutazioni dopo la prima si pagano al prezzo di ƎE (3/11/2026). Un prezzo per chi vende arriverà solo se lo propone il collaboratore di ƎE e lo decide l'utente.
4. **Aspetto:** ci sarà una seconda tessera fisica di un altro colore, accanto all'arancione. **Il colore non è scelto** (il verde dell'audio era un esempio); quale tessera ha chi affitta e vende insieme è aperto (ticket [Quale tessera ha chi affitta e vende insieme](../.scratch/proposte-collaboratore-4-novembre/issues/14-tessera-affitta-e-vende.md)).
5. **Un'app sola:** chi vende usa la stessa Connetto degli altri clienti; nessuna app a parte.

**Compatibilità.** Nessun cambiamento al contratto (versione 1): il sito non legge dati sulla tessera.

**Disponibilità effettiva.** Nessun endpoint, nessun codice, nessuna chiave, nessun indirizzo. Il controllo B aspetta ora i ticket 08, 09, 13 e 14.

**Prove.** Nessuna: non c'è nulla da provare.

**Azione richiesta al sito.**
- Se il sito parla della tessera di chi vende, dirla com'è: un segno consegnato in agenzia a chi vende con ƎE, oggi senza costi; niente vantaggi, sconti, servizi in più o prezzi.
- Non mostrare la tessera di chi vende con un colore o un disegno finché il colore non è scelto; niente verde come se fosse deciso.

---

## 7/11/2026: chi vende in Connetto

**Decisione e fonte.** Decisioni dell'utente del 7/11/2026 ([PRODUCT.md](../PRODUCT.md) §12 e §10.8; ticket [Chi vende, chi compra e chi ha una sola casa](../.scratch/proposte-collaboratore-4-novembre/issues/06-chi-vende-chi-compra.md)).

**Cosa cambia per il sito.**
1. **Chi vende è nel pilota**, con casa senza gestione, documenti, valutazione con la pubblicazione sul sito, tessera e rete. Le valutazioni delle case in vendita arrivano quindi al sito fin dal pilota, con i campi e le regole del 3/11/2026 ([integrazione-sito.md](integrazione-sito.md) §5), invariati.
2. **Chi compra non ha nulla in Connetto** nella prima versione: contatta l'agenzia dal sito, senza account, come già deciso il 5/11/2026.
3. **Casa venduta:** il rapporto del proprietario con la casa finisce alla data della vendita. Se la sua valutazione pubblicata debba uscire dal sito con la vendita è **aperto** ([integrazione-sito.md](integrazione-sito.md) §9): oggi esce alla scadenza o al ritiro del sì.
4. **Fascicolo per la vendita e altri servizi per chi vende:** restano «forse»; se a fine studio mancano le risposte del collaboratore e il parere dell'avvocato, passano a dopo il pilota. Nessun collegamento fra fascicolo e annunci è deciso.

**Compatibilità.** Nessun cambiamento al formato proposto (versione 1 del contratto).

**Disponibilità effettiva.** Nessun endpoint, nessun codice, nessuna chiave, nessun indirizzo. Il controllo B aspetta ora i ticket 07, 08, 09 e 13.

**Prove.** Nessuna: non c'è nulla da provare.

**Azione richiesta al sito.**
- Leggere [integrazione-sito.md](integrazione-sito.md) §1 e §9 aggiornati.
- Non presentare servizi per chi vende oltre alla valutazione, né vantaggi o prezzi della tessera, finché non sono decisi.

---

## 6/11/2026: cosa entra nel percorso 1 di Connetto

**Decisione e fonte.** Decisioni dell'utente del 6/11/2026 ([PRODUCT.md](../PRODUCT.md) §12; ticket [Cosa, fra le proposte, può toccare il percorso 1](../.scratch/proposte-collaboratore-4-novembre/issues/05-cosa-tocca-percorso-1.md)).

**Cosa cambia per il sito.**
1. **Professionisti della rete.** L'elenco dei professionisti con il loro sì scritto e revocabile a comparire sul sito entra nella prima versione di Connetto (percorso 1). Il sito lo leggerà da Connetto, accanto alle valutazioni, con il contratto proposto in [integrazione-sito.md](integrazione-sito.md) §6 (percorso proposto `/api/sito/v1/professionisti`, permesso `professionisti:lettura`). Cambia la decisione del 3/11/2026 secondo cui il sito legge «solo» le valutazioni. Il sito **non tiene un proprio elenco** di professionisti con nomi: la rete si gestisce una volta sola, in Connetto.
2. **Testi accanto all'elenco.** Sia sul sito sia in Connetto vanno: cosa si dice su come sono scelti i professionisti, sull'ordine e sui rapporti economici (ticket 09), e una breve spiegazione «chi fa cosa» fra agenzia, notaio e tecnico (ticket 08). **I testi non sono ancora scritti** e passano dall'avvocato: il sito può prevedere il posto, ma non deve inventarli.
3. **Cosa comprende la rete.** All'inizio è la rete della compravendita. I servizi presentati sulla landing (progettare e rinnovare, traslochi, utenze e bollette, caldaia e idraulica) restano **solo presentazione**: se entrano nello stesso elenco si decide nel ticket 08.
4. **Tessera per chi vende.** Entra nel percorso 1 di Connetto, ma cosa dà, a chi e a quali condizioni non è deciso (ticket 06 e 07). Il sito non la presenta con vantaggi o prezzi finché non sono decisi.
5. **Fascicolo per la vendita e servizi per chi vende:** «forse», in attesa delle risposte del collaboratore di ƎE e del parere dell'avvocato. Nessun collegamento fra fascicolo e annunci del sito è deciso.
6. **Nome Connetto.** È un nome di lavoro in attesa del parere sul marchio, e la landing del sito lo promuove già: la pubblicazione di quella sezione dipende dal parere, che diventa urgente.
7. **Invariati:** valutazioni pubblicate (campi e regole del 3/11/2026), annunci gestiti solo sul sito, contatti dal sito gestiti sul sito senza seconda coda in Connetto, aste escluse.

**Compatibilità.** Nessun cambiamento al formato proposto (versione 1 del contratto); cambia solo lo stato dell'elenco dei professionisti, da «da confermare» a «deciso». I campi del professionista restano candidati, da approvare con il parere privacy.

**Disponibilità effettiva.** Nessun endpoint, nessun codice, nessuna chiave, nessun indirizzo. Connetto è ancora in studio: il controllo B aspetta i ticket 06, 07, 08, 09 e 13, e la costruzione viene dopo.

**Prove.** Nessuna: non c'è nulla da provare.

**Azione richiesta al sito.**
- Leggere [integrazione-sito.md](integrazione-sito.md) §1, §3, §4, §6 e §9 aggiornati.
- Nell'attesa, presentare i servizi e il contatto dell'agenzia **senza nomi di professionisti** e senza un elenco proprio; niente nomi d'esempio presentati come reali.
- Non pubblicare testi su scelta, ordine, rapporti economici o «chi fa cosa» finché Connetto non li consegna.
- Non pubblicare la sezione che promuove Connetto prima del parere sul marchio.
- Annotare nel proprio registro (`AGGIORNAMENTI-CONNETTO.md`) che questa consegna è stata letta.
