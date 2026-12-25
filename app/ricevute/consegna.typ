// La ricevuta della consegna (pezzo 6, sessione 6c; DESIGN.md, «Campi della ricevuta della consegna»; ARCHITECTURE.md,
// «Esiti della sessione 6c»): un modello solo per il foglio da stampare, il PDF da scaricare e l'anteprima. Le parole arrivano
// da src/lavoro/ricevuta-della-consegna.ts; le parti uguali a quelle della ricevuta del canone sono in comune.typ.
// Cambiare questi file non cambia le ricevute già fatte: i loro file sono nel database.
#import "comune.typ": *

#set document(title: titolo, author: "ƎE", date: auto)
#show: pagina

// Il parere fiscale non ha ancora deciso se la consegna vuole il bollo (DESIGN.md, «Bollo»).
#let bollo = block(width: 26mm, height: 30mm, fill: da-inserire-fondo, stroke: (paint: riga, thickness: 0.6pt, dash: "dashed"), radius: 1mm, inset: 2mm, align(center + horizon, text(size: 8pt)[
  #text(size: 10pt, weight: 600)[Bollo?]#linebreak()in attesa del parere fiscale
]))

#let ricevuta(copia) = {
  testata
  // Le due copie sono uguali: di chi è, si legge prima del titolo.
  copia-di.update(copia)
  if copia != none {
    block(below: 3mm, box(stroke: 0.7pt + riga, radius: 1mm, inset: (x: 2.2mm, y: 1.4mm), text(size: 8.5pt, weight: 600, copia)))
  }
  intitolata

  terms(..d.voci.enumerate().map(((n, v)) => voce(
    v.etichetta,
    // In grande solo chi prende la somma.
    v.valori.enumerate().map(((i, valore)) => text(weight: if n + i == 0 { 600 } else { 400 }, valore)).join(linebreak()),
  )))

  // --- I mesi.
  [== Canoni consegnati con questa ricevuta]
  tabella(
    d.colonne,
    (auto, 1fr, auto, auto, auto),
    a-sinistra: 2,
    in-alto: true,
    d.mesi.map(m => (
      {
        text(weight: 600, m.mese)
        if m.parte != none { linebreak(); text(size: 8.5pt, fill: secondario, m.parte) }
      },
      (m.ricevute.join(linebreak()), ..m.cifre),
    )),
  )
  for c in d.correzioni { block(above: 2.5mm, below: 0mm, text(size: 8.5pt, c)) }

  // --- I totali, a destra. Restano insieme al resto: chi firma ha la cifra sulla pagina che firma, anche con molti mesi.
  v(4mm)
  block(breakable: false, width: 100%, {
    align(right, block(width: 110mm, breakable: false, {
      set align(right)
      for r in d.sopraIlTotale { [#text(fill: secondario, con-ee(r.etichetta))#h(3mm)#text(weight: 600, r.cifra)#parbreak()] }
      [#text(size: 11pt, fill: secondario)[Consegnato]#h(4mm)#text(size: 22pt, weight: 700, tracking: -0.02em, d.consegnato)]
      v(-1mm)
      text(size: 9pt, d.inLettere)
    }))
    v(3mm)
    terms(voce("Mezzo", text(weight: 600, con-ee(d.mezzo))))

    posto-del-testo-legale

    // --- In fondo: sul foglio il posto del bollo e le due firme; nel PDF ciò che è già vero. Con un bonifico (sessione 6e) non
    // firma nessuno: il foglio dice come si conferma, il PDF a che punto è.
    if foglio and d.conferma != none {
      block(breakable: false, width: 100%, grid(columns: (26mm, 1fr), column-gutter: 8mm, bollo, {
        v(2mm)
        text(weight: 600, d.conferma.titolo)
        parbreak()
        d.conferma.testo
      }))
    } else if foglio {
      let (per-ee, per-ricevuta) = d.firme.map(f => riga-della-firma(con-ee(f.per), f.nome))
      block(breakable: false, width: 100%, grid(
        columns: (26mm, 1fr, 1fr),
        column-gutter: 8mm,
        bollo,
        per-ee,
        {
          per-ricevuta
          parbreak()
          text(size: 8.5pt)[La firma vale come conferma della consegna.]
        },
      ))
    } else {
      if d.conferma == none { registrato-e-originale } else {
        riquadro(if d.conferma.arrivata { spunta } else { attesa }, {
          par(text(weight: 600, d.conferma.testo))
          par({ con-ee(d.registrato); [ ]; d.originale })
        })
      }
      block(above: 3mm, box(fill: da-inserire-fondo, inset: (x: 2pt), outset: (y: 2pt), radius: 1pt, text(size: 8.5pt)[Bollo? · in attesa del parere fiscale]))
    }
    // Insieme alle firme: da sola, in fondo, a volte finiva su un foglio in più.
    registrata(4mm)
  })
}

#for (n, copia) in d.copie.enumerate() {
  // Ogni copia comincia su una pagina sua e conta le sue pagine.
  if n > 0 {
    pagebreak()
    counter(page).update(1)
  }
  ricevuta(copia)
}
