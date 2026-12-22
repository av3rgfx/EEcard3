import type { ReactNode } from "react";
import { Link } from "react-router";
import { pulsantePrincipale } from "../componenti.tsx";
import { Icona } from "../icone.tsx";
import { DisegnoDellaCasa } from "../lavoro/disegno-della-casa.tsx";
import type { CasaInPagina, GruppoDiCase, LeCaseInPagina, SocietaInPagina } from "./casa.ts";

// La casa dei clienti a inizio mese (sessione 4c; DESIGN.md, «Rifinitura delle schermate interne»): un solo riquadro in
// cima, con il disegno, il fatto del mese, gli importi e dove pagare; sotto, elenchi puliti. Le parole arrivano già
// scritte dal server (casa.ts).

const collegamento = "inline-flex min-h-11 items-center self-start text-base font-forte text-rame underline underline-offset-4";

const CHIAMA = "chiama ƎE";
// «chiama ƎE» con il numero, che si tocca e chiama, da quando ƎE lo dà (scelta dell'agente D del pezzo 4).
export function ConIlNumero({ testo, telefono }: { testo: string; telefono: string | null }) {
  const dove = testo.indexOf(CHIAMA) + CHIAMA.length;
  if (!telefono || !testo.includes(CHIAMA)) return testo;
  return (
    <>
      {testo.slice(0, dove)} al{" "}
      <a href={`tel:${telefono.replace(/[^+\d]/g, "")}`} className="font-forte whitespace-nowrap text-rame underline underline-offset-4">
        {telefono}
      </a>
      {testo.slice(dove)}
    </>
  );
}

// L'importo non va mai a capo e non si taglia: se non ci sta si rimpicciolisce, fino a 30 px (DESIGN.md, «Dati limite»).
function Importo({ testo }: { testo: string }) {
  return (
    <p className="@container">
      <span
        className="block text-importo leading-tight whitespace-nowrap tabular-nums"
        style={{ fontSize: `clamp(30px, ${String(Math.floor(180 / testo.length))}cqi, var(--text-importo))` }}
      >
        {testo}
      </span>
    </p>
  );
}

// «canone 850,00 €» → «canone» e «850,00 €», per incolonnare gli importi.
const VOCE = /^(.*?)\s(\d.*)$/;

export function LaCasa({ casa, telefono, conLaTessera }: { casa: CasaInPagina; telefono: string | null; conLaTessera: boolean }) {
  return (
    <>
      <div className="flex flex-col rounded-riquadro bg-carta p-3 shadow-carta due-colonne:flex-row">
        {/* L'immagine come la foto di un annuncio, con l'indirizzo in un'etichetta. Sul telefono è una fascia bassa: il fatto
            del mese viene prima. L'etichetta sta nel flusso: col testo ingrandito cresce invece di coprire il disegno. */}
        <div className="flex shrink-0 flex-row-reverse items-end justify-between gap-2 rounded-interno bg-accento-fondo p-3 due-colonne:w-60 due-colonne:flex-col due-colonne:items-center">
          <DisegnoDellaCasa className="-my-2 size-22 shrink-0 due-colonne:my-auto due-colonne:size-48" />
          <p className="min-w-0 self-end rounded-carta bg-carta px-3 py-1 text-secondario font-forte wrap-anywhere due-colonne:self-start">{casa.indirizzo}</p>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4 px-2 pt-4 pb-2 laterale:p-5">
          {casa.perLa && <p className="text-secondario text-testo-secondario wrap-anywhere">per {casa.perLa}</p>}
          {/* Il fatto del mese e quanto: una cosa sola, letta insieme. */}
          <div className="flex flex-col gap-2">
            {casa.occhiello && (
              <p className="flex items-center gap-2 text-secondario font-forte text-rame">
                <span aria-hidden="true" className="h-0.5 w-5 shrink-0 rounded-full bg-rame" />
                {casa.occhiello}
              </p>
            )}
            <h1 className="text-titolo text-balance wrap-anywhere">{casa.titolo}</h1>
            {casa.calma && (
              <p className="text-base">
                <ConIlNumero testo={casa.calma} telefono={telefono} />
              </p>
            )}
            {casa.totale && <Importo testo={casa.totale} />}
          </div>
          {casa.importi.length > 0 &&
            (casa.totale && casa.importi.length > 1 ? (
              // Righe, non pastiglie: non si toccano, e in colonna si vede come si arriva al totale. Con una voce sola
              // l'importo è lo stesso del totale: resta la frase, senza ripetere la cifra in colonna.
              <ul className="flex flex-col border-y border-linea">
                {casa.importi.map((voce) => {
                  const [, nome = voce, quanto = ""] = VOCE.exec(voce) ?? [];
                  return (
                    <li key={voce} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-linea-leggera py-2 text-base last:border-b-0">
                      <span className="text-testo-secondario">{nome}</span> <span className="whitespace-nowrap tabular-nums">{quanto}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={`text-base tabular-nums ${casa.totale ? "text-testo-secondario" : ""}`}>{casa.importi.join(" e ")}</p>
            ))}
          {/* Subito sotto le cifre che ha cambiato (sessione 5a). */}
          {casa.corretto && <p className="text-base wrap-anywhere">{casa.corretto}</p>}
          {casa.nota && <p className="text-secondario text-testo-secondario">{casa.nota}</p>}
          {casa.consegna && <p className="text-base wrap-anywhere">{casa.consegna}</p>}
          {casa.dove && (
            <section aria-labelledby="dove" className="flex flex-col gap-3 rounded-interno border border-linea bg-tenue p-4">
              <h2 id="dove" className="text-sezione">
                Dove pagare
              </h2>
              <p className="text-base wrap-anywhere">{casa.dove.testo}</p>
              {casa.dove.orari && <p className="text-secondario text-testo-secondario wrap-anywhere">Orari: {casa.dove.orari}</p>}
              {casa.dove.inAgenzia && conLaTessera && (
                <>
                  <p className="text-base">Mostra la tessera: ti trovano subito.</p>
                  <Link to="/tessera" className={`${pulsantePrincipale} text-center laterale:w-auto laterale:self-start laterale:px-8`}>
                    Apri la tessera
                  </Link>
                </>
              )}
            </section>
          )}
          {casa.giaPagato && (
            <section aria-labelledby="gia-pagato" className="flex flex-col gap-1">
              <h2 id="gia-pagato" className="text-base font-forte">
                Hai già pagato?
              </h2>
              <p className="text-base">
                <ConIlNumero testo={casa.giaPagato} telefono={telefono} />
              </p>
            </section>
          )}
        </div>
      </div>
      {casa.chiFaCosa.length > 0 && (
        <Sezione id="chi-fa-cosa" titolo="Chi fa cosa in questa casa">
          <dl className="flex flex-col">
            {casa.chiFaCosa.map((f) => (
              <Dato key={f.nome} nome={f.nome}>
                {f.righe.length === 1 ? (
                  f.righe[0]
                ) : (
                  <ul>
                    {f.righe.map((riga, n) => (
                      <li key={`${String(n)}-${riga}`}>{riga}</li>
                    ))}
                  </ul>
                )}
              </Dato>
            ))}
          </dl>
        </Sezione>
      )}
    </>
  );
}

// Un titolo con una riga sottile, poi righe semplici, senza riquadri.
function Sezione({ id, titolo, children }: { id: string; titolo: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <h2 id={id} className="border-b border-linea pb-2 text-sezione max-laterale:border-contorno/35 wrap-anywhere">
        {titolo}
      </h2>
      {children}
    </section>
  );
}

// «Le mie case» (scelta P): i gruppi, e in ognuno le case a schede, con il disegno grande, l'indirizzo e lo stato del mese.
export function LeMieCase({ gruppi }: { gruppi: GruppoDiCase[] }) {
  return gruppi.map((g) => (
    <section key={g.chiave} aria-labelledby={`gruppo-${g.chiave}`} className="flex flex-col gap-3">
      <h2 id={`gruppo-${g.chiave}`} className="text-sezione wrap-anywhere">
        {g.titolo}
      </h2>
      <ul className="grid gap-3 due-colonne:grid-cols-2">
        {g.case.map((c) => (
          <li key={c.href}>
            <Link to={c.href} className="flex h-full flex-col rounded-carta bg-carta p-3 shadow-carta hover:bg-tenue">
              <span className="grid place-items-center rounded-interno bg-accento-fondo p-2">
                <DisegnoDellaCasa className="size-24" />
              </span>
              <span className="flex flex-1 items-center gap-4 p-1 pt-3">
                <span className="flex min-w-0 flex-1 flex-col gap-1 self-start">
                  <span className="text-base font-forte wrap-anywhere">{c.indirizzo}</span>
                  <span className="text-secondario text-testo-secondario wrap-anywhere">{c.stato}</span>
                </span>
                <Icona nome="avanti" className="size-4 text-testo-secondario" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ));
}

// Chi non vede ancora la casa, o non la vede più: in cima, prima di tutto il resto.
export function RigheInCima({ righe, telefono }: { righe: string[]; telefono: string | null }) {
  return righe.map((riga) => (
    <p key={riga} className="max-w-2xl rounded-interno border border-linea bg-carta px-4 py-3 text-base wrap-anywhere">
      <ConIlNumero testo={riga} telefono={telefono} />
    </p>
  ));
}

export function CaseDovAbitavi({ abitate }: { abitate: LeCaseInPagina["abitate"] }) {
  if (abitate.length === 0) return null;
  return (
    <Sezione id="abitate" titolo="Case dove abitavi">
      <ul>
        {abitate.map((c, n) => (
          <li key={`${String(n)}-${c.indirizzo}`} className="flex flex-col gap-1 border-b border-linea py-3 last:border-b-0">
            <span className="text-base font-forte wrap-anywhere">{c.indirizzo}</span>
            <span className="text-secondario text-testo-secondario wrap-anywhere">{c.testo}.</span>
          </li>
        ))}
      </ul>
    </Sezione>
  );
}

// I dati della società per chi la rappresenta oggi (DESIGN.md, «La casa di una società»).
export function DatiDellaSocieta({ societa }: { societa: SocietaInPagina }) {
  const id = `societa-${societa.id}`;
  return (
    <Sezione id={id} titolo={societa.ragioneSociale}>
      <p className="pt-3 text-secondario text-testo-secondario">La rappresenti tu: vedi i suoi dati.</p>
      <dl className="flex flex-col">
        <Dato nome="Partita IVA">{societa.partitaIva}</Dato>
        <Dato nome="Sede">{societa.sede}</Dato>
        <Dato nome="Chi la rappresenta e chi l'ha rappresentata prima">
          <ul className="flex flex-col gap-2">
            {societa.rappresentanti.map((r) => (
              <li key={`${r.nome}-${r.quando}`} className="flex flex-col">
                <span>
                  {r.nome}, {r.quando}
                </span>
                <span className="text-secondario text-testo-secondario">{r.documento}</span>
              </li>
            ))}
          </ul>
        </Dato>
      </dl>
    </Sezione>
  );
}

// Nome a sinistra e risposta a destra già sul telefono: si scorre una colonna sola. Con il testo ingrandito, o se non ci
// stanno, vanno una sotto l'altra.
const Dato = ({ nome, children }: { nome: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-linea py-3 last:border-b-0 max-laterale:border-contorno/35 laterale:gap-x-6">
    <dt className="flex-[1_1_8rem] text-secondario text-testo-secondario laterale:max-w-60">{nome}</dt>
    <dd className="min-w-0 flex-[1_1_8rem] text-base wrap-anywhere">{children}</dd>
  </div>
);

export const TornaAlleCase = () => (
  <Link to="/casa" className={`${collegamento} gap-2`}>
    <Icona nome="avanti" className="size-4 rotate-180" />
    Le mie case
  </Link>
);
