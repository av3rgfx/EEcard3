# La casa intestata a una società

Type: grilling
Status: resolved
Blocked by: —
Mappa: [Registrazione 25 del collaboratore di ƎE](../map.md)

## Domanda (Question)

Riguarda il punto 1 della [restituzione](../restituzione.md). Il collaboratore dice che molti immobili sono intestati a ditte, società e immobiliari, anche se la maggior parte dei proprietari sono persone fisiche. Oggi Connetto conosce solo persone con nome e cognome, e la specifica del percorso 1 non dice cosa succede se il proprietario, o l'inquilino, è una società. Nel pilota queste case entrano, restano fuori, o si decide quando si sa quante sono?

**Tocca il pezzo 2**, in costruzione: la scheda della persona ha nome, cognome e forma (DESIGN.md, «Modifica»). Con l'opzione consigliata il pezzo 2 non cambia; con C e D cambia.

## Fatti (Facts)

- *Nei documenti:* l'operatore crea la scheda della casa con tutti i proprietari e gli inquilini del contratto e il regime fiscale di ciascun locatore (§10.2). La ricevuta del canone la prepara la piattaforma e la firma ƎE per conto del proprietario (§10.3). L'ISTAT semi-automatico vale solo se il locatore non è in cedolare (§10.4). Nel pilota entrano solo locazioni di abitazioni; uffici, capannoni e terreni restano fuori, con il fatto chiesto al collaboratore (§10.2, §10.10, 11/12/2026). L'adesione la vende, la incassa e la fattura ƎE (§12, 20/10/2026).
- *Deduce l'agente:* per una società firma l'incarico e agisce un rappresentante, che non è il proprietario. Registrarlo come proprietario sarebbe un dato falso (§7.8). La cedolare è solo dei locatori persone fisiche ([ricerca sugli adempimenti](../../../docs/ricerca/adempimenti-locazione.md), 19/10/2026). Per una società l'affitto è un ricavo d'impresa: probabilmente la società emette una fattura e la ricevuta di ƎE non è il documento giusto. È **da verificare con un commercialista**. Lo stesso vale, in parte, per un inquilino società.
- *Manca:* quante case gestite da ƎE hanno un proprietario società, e quante un inquilino società.

## Bisogno e alternative

**Bisogno vero.** È di ƎE e dell'operatore: sapere, al momento dell'attivazione, se una casa di una società si può mettere in Connetto, senza scoprirlo al banco. Ed è del proprietario società: avere ricevute e scadenze giuste per le sue regole fiscali, non per quelle di una persona.

- **A. Nulla:** non si scrive niente. L'operatore che incontra una casa di una società non sa cosa fare: potrebbe mettere il rappresentante come proprietario, con cedolare, ISTAT e ricevute sbagliate.
- **B. Forma minima:** nel pilota entrano solo case con proprietari e inquilini persone fisiche; le case di società restano gestite come oggi, fuori da Connetto. Al collaboratore si chiede quante sono (§10.10). Se sono molte, dopo il pilota si studiano le loro regole con un commercialista prima di allargare. Il pezzo 2 non cambia.
- **C. La proposta, presa alla lettera:** le società entrano subito come proprietari e inquilini, con ragione sociale, partita IVA e un rappresentante che firma ed entra. Cambia il pezzo 2 mentre è in costruzione, poi i pezzi 3 (incarico) e 5 (ricevuta). Servono una ricerca fiscale e un parere prima di costruire.
- **D. Diversa, più leggera di C:** il rappresentante entra come persona e sul suo rapporto con la casa c'è «per conto di» con il nome e la partita IVA della società; il regime fiscale «società» toglie cedolare e ISTAT semi-automatico. Cambia il pezzo 2 meno di C, ma la ricevuta resta un dubbio fiscale da chiarire prima del pezzo 5.

**Raccomandazione dell'agente: B.** Segue la stessa strada già scelta per uffici e capannoni l'11/12/2026. Il pezzo 2 non cambia e non si promette ciò che non è studiato. Se il collaboratore risponde che le case di società sono molte, la decisione si può riaprire prima del pezzo 3.

**Esito proposto:** da rimandare, con il fatto da chiedere.

**Dove cade:** PRODUCT.md §10.2 (una frase accanto alle locazioni di abitazioni), §10.10 (il fatto) e §12. Nessun pezzo costruito cambia; il pezzo 2 non cambia.

## Risposta (Answer)

20/12/2026, **scelta C dell'utente** (la raccomandazione era B), in chat; poi, per il dove, **scelta B** (raccomandazione dell'agente). Registrata in PRODUCT.md §4, §10.2, §10.7, §10.10 e §12 e in GLOSSARY.md («Rapporto con la casa», «Rappresentante della società»).

- Nel pilota proprietario o inquilino può essere una **società** (ditta, società, immobiliare), con ragione sociale, partita IVA e sede.
- Agisce il suo **rappresentante**, che l'operatore controlla su un documento (per esempio la visura camerale): firma per la società, entra con il suo accesso e vede ciò che vedrebbe la società, finché la rappresenta. Il cambio di rappresentante resta nello storico.
- Regime fiscale «società», senza cedolare. ƎE fattura la quota alla società, come già deciso il 20/10/2026.
- Documento del canone (ricevuta di ƎE o fattura della società) e registrazione: ricerca sulle fonti ufficiali e parere di un commercialista prima del pezzo della ricevuta.
- **Dove:** un pezzo a sé subito dopo il pezzo 2 e prima del pezzo 3, con revisione, storie di prova e `sentry-security-review` sul guardiano esteso. Il pezzo 2 finisce com'è. La riga del piano la scrive la sessione di revisione del nuovo pezzo; docs/PIANO.md non si tocca da qui.
- **Tocca parti già costruite:** il guardiano con la tabella di §10.7 (sessione 1.5) e la pagina della persona (sessione 2a), che si estendono nel nuovo pezzo. L'utente lo ha saputo prima della registrazione.
- **Da riprendere** nelle revisioni dei pezzi che lo toccano: incarico e adesione firmati dal rappresentante (pezzo 3); tessera e forma con cui Connetto scrive a una società (pezzo 4); documento del canone (pezzo 5); fine della locazione (pezzo 17); per il percorso 3, utenze e spazio delle bollette di un inquilino società.

*Scartate:* A, niente; B, solo case di persone nel pilota; D, il rappresentante come persona con «per conto di». Per il dove: dentro il pezzo 2; un po' per volta nei pezzi 3, 5 e 17.

## Commenti (Comments)

- 20/12/2026, opzioni portate in chat con un esempio inventato (casa di via dei Glicini 8 intestata a «Glicini Immobiliare S.r.l.», firma per la società l'amministratrice Giulia Neri, inquilino Paolo a 800 € al mese): A, niente; B, solo case di persone nel pilota; C, società subito; D, il rappresentante come persona con «per conto di». Risposta dell'utente: «C».
- 20/12/2026, domanda successiva in chat: dove si costruisce C. A, dentro il pezzo 2; B, un pezzo a sé subito dopo il pezzo 2 e prima del pezzo 3 (raccomandazione); C, un po' per volta nei pezzi che lo toccano. Prima della domanda l'agente ha detto che C tocca anche il guardiano (1.5) e la pagina della persona (2a), già costruiti. Risposta dell'utente: «b».
- 20/12/2026, revisione del pezzo 2-bis «La casa di una società»: cinque proposte e due storie decise dall'utente nel ticket [Revisione della casa di una società](../../casa-di-una-societa/01-revisione-societa.md); riga del pezzo in [docs/PIANO.md](../../../docs/PIANO.md).
