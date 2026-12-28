# Provenienza delle skill

Snapshot: 18 ottobre 2026.
Le skill upstream sono incluse con i riferimenti disponibili e le licenze del rispettivo repository.
Le sole differenze di trasporto possono riguardare le terminazioni di riga.

- emilkowalski/skills — 2d228630ba1446365f614a108cb8252f1feda202
  https://github.com/emilkowalski/skills/tree/2d228630ba1446365f614a108cb8252f1feda202
- cuellarfr/design-skills — 7e25e66e87f64f9d3dea22198f9e29937e7c48f5
  https://github.com/cuellarfr/design-skills/tree/7e25e66e87f64f9d3dea22198f9e29937e7c48f5
- mattpocock/skills — 49dd158d1076134a641b33efb035946536778336
  https://github.com/mattpocock/skills/tree/49dd158d1076134a641b33efb035946536778336
- alibaba/open-code-review — c445fb4e377d7ece749468c0c80870deb60fe473 (aggiornata il 9/12/2026, prima 8eb8334; è il commit di OCR 1.14.7, la versione fissata in `app/package.json`)
  https://github.com/alibaba/open-code-review/tree/c445fb4e377d7ece749468c0c80870deb60fe473
  Modificata: in `SKILL.md` i consigli `npm install -g` sono sostituiti dallo script del progetto con `OCR_NO_UPDATE=1`, con la nota delle modifiche (Apache-2.0).
- getsentry/skills — 6d20de492725c78e805aa0741507bb90d1982cc7 (aggiunta il 9/12/2026, ultimo commit che tocca le due cartelle)
  https://github.com/getsentry/skills/tree/6d20de492725c78e805aa0741507bb90d1982cc7
  `security-review` copiata come `sentry-security-review`, modificata (nome, nota e regola «utente entrato, ma di un'altra casa»), licenza CC BY-SA 4.0 nel suo `LICENSE`; `gha-security-review` identica alla fonte, Apache-2.0 del repository.
- imskyleen/animate-ui — 0d68eb0f59e6e15f872bc21ea4bdd5b195ea7bb9
  https://github.com/imskyleen/animate-ui/tree/0d68eb0f59e6e15f872bc21ea4bdd5b195ea7bb9
- microsoft/playwright-cli — b85c7a736bb473bf55b584e54a09ffa698d6d871
  https://github.com/microsoft/playwright-cli/tree/b85c7a736bb473bf55b584e54a09ffa698d6d871
- user-provided Ponytail skill — MIT as declared in its SKILL.md
- user-provided `ui-ux-breccia` skill — versione 1.0 del 22/12/2026, nessuna licenza dichiarata: è dell'utente
  Principi UI/UX rielaborati dai video pubblici del canale YouTube BRECCIA, con il collegamento a video e minuto; non ufficiale, senza trascrizioni né affiliazione con l'autore.

Ponytail è la copia fornita dall’utente nel suo ambiente, con licenza MIT dichiarata nel manifesto. Non è stata attribuita a un repository pubblico non verificato.

Le regole Apple del template sono una sintesi originale con collegamenti alle fonti, separata dalle skill upstream. Nessun asset grafico Apple viene redistribuito.

## Nell'app: ciò che il telefono scarica
Le licenze delle librerie dentro i file che il browser scarica stanno in un file fatto dalla costruzione, `/licenze.md` (`build.license` in `app/vite.config.ts`): si aggiorna da solo.
- scanic 1.8.0, MIT, versione fissa (27/12/2026): trova e raddrizza il foglio fotografato. Il suo rilevatore «intelligente», che scaricherebbe un modello da un altro sito, resta fuori dalla costruzione (`app/src/lavoro/scanic-senza-rilevatore.ts`).
  https://github.com/marquaye/scanic
  Nel suo WebAssembly ci sono tre librerie Rust, tutte con licenza a scelta MIT o Apache-2.0 (lette su crates.io il 27/12/2026):
  dlmalloc 0.2.10, once_cell 1.21.3 e wasm-bindgen 0.2.100.
- pdfjs-dist 6.5.438, Apache-2.0, versione fissa (28/12/2026): legge il testo dei PDF e disegna le pagine senza testo.
  https://github.com/mozilla/pdf.js
- tesseract.js 7.0.0 e tesseract.js-core 7.0.0, Apache-2.0, versione fissa (28/12/2026): leggono le foto. Di tesseract.js si usa solo il Worker.
  https://github.com/naptha/tesseract.js · https://github.com/naptha/tesseract.js-core
- @tesseract.js-data/ita 1.0.0, versione fissa (28/12/2026): i dati per l'italiano. Il pacchetto dichiara MIT senza il testo; i dati vengono da tesseract-ocr/tessdata_best, Apache-2.0.
  https://github.com/naptha/tessdata

Questi quattro si servono come sono, fuori dai file fatti dalla costruzione: le loro licenze, e quelle di ciò che hanno dentro (testi in `app/licenze-degli-strumenti.md`), le aggiunge `app/strumenti-del-telefono.ts` allo stesso `/licenze.md`.
