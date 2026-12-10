import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";

// Un autenticatore finto per le prove fuori dal browser (prove delle regole e di velocità): crea passkey ES256 e
// firma le entrate come farebbe un telefono o una chiavetta, con l'attestazione «none» che chiede Connetto. Nel
// browser le prove usano invece l'autenticatore virtuale di Chromium. Solo dati inventati, nessun dispositivo vero.
type Credenziale = { id: Buffer; chiave: KeyObject; utente: string; rpId: string; contatore: number };

export type OpzioniDiCreazione = {
  challenge: string;
  rp: { id?: string; name: string };
  user: { id: string; name: string; displayName: string };
  authenticatorSelection?: { userVerification?: string; residentKey?: string };
  excludeCredentials?: { id: string }[];
};
export type OpzioniDiEntrata = { challenge: string; rpId?: string; userVerification?: string; allowCredentials?: { id: string }[] };

const b64 = (dati: Buffer | Uint8Array) => Buffer.from(dati).toString("base64url");
const sha256 = (dati: Buffer | string) => createHash("sha256").update(dati).digest();

// CBOR, solo quel che serve qui (RFC 8949): interi, byte, testo e mappe.
function cbor(valore: number | string | Buffer | Map<number | string, unknown>): Buffer {
  const testa = (tipo: number, n: number) => {
    if (n < 24) return Buffer.from([(tipo << 5) | n]);
    if (n < 256) return Buffer.from([(tipo << 5) | 24, n]);
    const b = Buffer.alloc(3);
    b[0] = (tipo << 5) | 25;
    b.writeUInt16BE(n, 1);
    return b;
  };
  if (typeof valore === "number") return valore >= 0 ? testa(0, valore) : testa(1, -1 - valore);
  if (typeof valore === "string") return Buffer.concat([testa(3, Buffer.byteLength(valore)), Buffer.from(valore)]);
  if (Buffer.isBuffer(valore)) return Buffer.concat([testa(2, valore.length), valore]);
  const parti: Buffer[] = [testa(5, valore.size)];
  for (const [chiave, dentro] of valore) parti.push(cbor(chiave), cbor(dentro as Parameters<typeof cbor>[0]));
  return Buffer.concat(parti);
}

// I segni dell'autenticatore (WebAuthn, «authenticator data»): presenza (UP), verifica dell'utente (UV), dati della
// credenziale (AT).
const PRESENTE = 0x01;
const VERIFICATO = 0x04;
const CON_CREDENZIALE = 0x40;

export function creaAutenticatore({ verificaUtente = true }: { verificaUtente?: boolean } = {}) {
  const credenziali: Credenziale[] = [];
  const segni = (altri = 0) => PRESENTE | (verificaUtente ? VERIFICATO : 0) | altri;
  const datiDelCliente = (tipo: string, challenge: string, origine: string) =>
    Buffer.from(JSON.stringify({ type: tipo, challenge, origin: origine, crossOrigin: false }));

  return {
    credenziali,
    // Cambia il comportamento dell'autenticatore: senza la verifica dell'utente (niente impronta, viso o PIN).
    set verificaUtente(si: boolean) {
      verificaUtente = si;
    },

    crea(opzioni: OpzioniDiCreazione, origine: string, { id = randomBytes(16) }: { id?: Buffer } = {}) {
      const rpId = opzioni.rp.id ?? new URL(origine).hostname;
      const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
      const jwk = publicKey.export({ format: "jwk" });
      const chiavePubblica = cbor(
        new Map<number, unknown>([
          [1, 2], // EC2
          [3, -7], // ES256
          [-1, 1], // P-256
          [-2, Buffer.from(jwk.x ?? "", "base64url")],
          [-3, Buffer.from(jwk.y ?? "", "base64url")],
        ]),
      );
      const lunghezza = Buffer.alloc(2);
      lunghezza.writeUInt16BE(id.length);
      const datiAutenticatore = Buffer.concat([
        sha256(rpId),
        Buffer.from([segni(CON_CREDENZIALE)]),
        Buffer.alloc(4), // contatore 0
        Buffer.alloc(16), // aaguid
        lunghezza,
        id,
        chiavePubblica,
      ]);
      const attestazione = cbor(new Map<string, unknown>([["fmt", "none"], ["attStmt", new Map()], ["authData", datiAutenticatore]]));
      credenziali.push({ id, chiave: privateKey, utente: opzioni.user.id, rpId, contatore: 0 });
      return {
        id: b64(id),
        rawId: b64(id),
        type: "public-key",
        clientExtensionResults: {},
        authenticatorAttachment: "platform",
        response: {
          clientDataJSON: b64(datiDelCliente("webauthn.create", opzioni.challenge, origine)),
          attestationObject: b64(attestazione),
          transports: ["internal"],
        },
      };
    },

    // Entra con una passkey che conosce (la prima, o quella scelta): come una passkey che si trova da sola.
    firma(opzioni: OpzioniDiEntrata, origine: string, scelta?: Credenziale) {
      const rpId = opzioni.rpId ?? new URL(origine).hostname;
      const credenziale = scelta ?? credenziali.find((c) => c.rpId === rpId);
      if (!credenziale) throw new Error("L'autenticatore finto non ha passkey per questo sito");
      credenziale.contatore += 1;
      const contatore = Buffer.alloc(4);
      contatore.writeUInt32BE(credenziale.contatore);
      const datiAutenticatore = Buffer.concat([sha256(rpId), Buffer.from([segni()]), contatore]);
      const cliente = datiDelCliente("webauthn.get", opzioni.challenge, origine);
      const firma = sign("sha256", Buffer.concat([datiAutenticatore, sha256(cliente)]), credenziale.chiave);
      return {
        id: b64(credenziale.id),
        rawId: b64(credenziale.id),
        type: "public-key",
        clientExtensionResults: {},
        authenticatorAttachment: "platform",
        response: {
          clientDataJSON: b64(cliente),
          authenticatorData: b64(datiAutenticatore),
          signature: b64(firma),
          userHandle: credenziale.utente,
        },
      };
    },
  };
}

export type Autenticatore = ReturnType<typeof creaAutenticatore>;
