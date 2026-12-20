// Le parti di una casa, persona o società (pezzo 2-bis, sessione 2-bis a), come le mostrano le pagine: un file senza
// «.server», perché nomi e identificativi servono anche ai componenti. Le regole sono in case.server.ts e
// societa.server.ts.

export type PersonaDellaCasa = { tipo: "persona"; personaId: string; nome: string; cognome: string };
export type SocietaDellaCasa = { tipo: "societa"; societaId: string; ragioneSociale: string };
export type ParteDellaCasa = PersonaDellaCasa | SocietaDellaCasa;

// Il nome da mostrare e l'identificativo di una parte della casa.
export const nomeDellaParte = (p: ParteDellaCasa) => (p.tipo === "persona" ? `${p.nome} ${p.cognome}` : p.ragioneSociale);
export const idDellaParte = (p: ParteDellaCasa) => (p.tipo === "persona" ? p.personaId : p.societaId);

export const LUNGHEZZA_DELLA_RAGIONE_SOCIALE = 120;
