// La ricevuta del canone (pezzo 5, sessione 5c; DESIGN.md, «Ricevute stampate (percorso 1)»; ARCHITECTURE.md, «Esiti della
// sessione 5c»): un modello solo per il foglio da stampare, il PDF da scaricare e l'anteprima. Le parole arrivano da
// src/lavoro/ricevuta.ts; le parti uguali a quelle della ricevuta della consegna sono in comune.typ.
// Cambiare questi file non cambia le ricevute già fatte: i loro file sono nel database.
#import "comune.typ": *

#set document(title: titolo, author: "ƎE", date: auto)
#show: pagina

#testata

// --- La copia di una ricevuta di carta: il perché, e qual è l'originale, prima di tutto il resto (DESIGN.md, «Copia della
// ricevuta di carta»).
#if d.fascia != none {
  block(width: 100%, breakable: false, fill: leggera, stroke: (left: 1.2mm + riga), radius: (right: 2mm), inset: (x: 4mm, y: 3mm), text(weight: 600, d.fascia))
  v(4mm)
}

#intitolata

#terms(
  voce("Chi paga", text(weight: 600, d.chiPaga)),
  // Con ƎE nell'etichetta: «Per conto di», da solo, si leggeva «chi paga lo fa per conto dei proprietari» (24/12/2026).
  voce(
    con-ee(d.ricevutoPer),
    d.perContoDi.map(p => text(weight: 600, p)).join(linebreak()),
    altezza: if d.perContoDi.len() > 1 { 0.7em } else { auto },
  ),
  voce("Casa", d.casa),
)

// --- I mesi.
== Mesi pagati con questa ricevuta
#tabella(("Mese", ..d.colonne), (1fr,) + (auto,) * d.colonne.len(), d.mesi.map(m => (text(weight: 600, m.mese), m.cifre)))

// --- I totali, a destra.
#v(2mm)
#align(right, block(width: 88mm, breakable: false, {
  set align(right)
  for r in d.sopraIlTotale { [#text(fill: secondario, r.etichetta)#h(3mm)#text(weight: 600, r.cifra)#parbreak()] }
  [#text(size: 11pt, fill: secondario)[Pagato]#h(4mm)#text(size: 22pt, weight: 700, tracking: -0.02em, d.pagato)]
  v(-1mm)
  text(size: 9pt, d.inLettere)
}))
#v(3mm)
#terms(voce("Mezzo", text(weight: 600, con-ee(d.mezzo))))
#if d.nonEFattura [#v(1mm)#text(weight: 600)[Questa ricevuta non è una fattura.]]

#posto-del-testo-legale

// --- In fondo: sul foglio la marca da bollo e la firma; nel PDF ciò che è già vero.
#if foglio {
  block(breakable: false, width: 100%, grid(
    columns: (26mm, 1fr, 72mm),
    column-gutter: 8mm,
    if d.bollo {
      block(width: 26mm, height: 30mm, stroke: 0.7pt + riga, radius: 1mm, align(center + horizon, text(size: 8pt, fill: secondario)[
        Marca da bollo#linebreak()2,00 €
      ]))
    },
    [],
    riga-della-firma([Per #ee], d.firma),
  ))
} else { registrato-e-originale }
#registrata(1fr)
