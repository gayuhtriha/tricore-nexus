const enc = new TextEncoder();
const dec = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  if (clean.length % 2 !== 0 || !/^[0-9a-f]*$/.test(clean)) {
    throw new Error("Invalid hex input");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function importAesKey(masterHexKey: string, usages: Array<"encrypt" | "decrypt">): Promise<CryptoKey> {
  const raw = hexToBytes(masterHexKey);
  if (raw.length !== 32) {
    throw new Error("MASTER_VAULT_KEY must be 32-byte (64 hex chars)");
  }
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, usages);
}

/**
 * Unified AES-256-GCM encryption (WO-2.9) with 32-byte key, kid, and AAD.
 * Output format: `v2:<kid>:<ivHex>:<ctHex>`.
 */
export async function encryptVaultSecret(
  masterHexKey: string,
  plainKey: string,
  options?: { kid?: string; aad?: string }
): Promise<string> {
  const kid = (options?.kid || "k1").replace(/[^a-zA-Z0-9_-]/g, "");
  const aadText = options?.aad || `tricore-vault:${kid}`;
  const key = await importAesKey(masterHexKey, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(aadText) },
    key,
    enc.encode(plainKey.trim())
  );
  return `v2:${kid}:${bytesToHex(iv)}:${bytesToHex(new Uint8Array(cipherBuf))}`;
}

/**
 * Unified AES-256-GCM decryption (WO-2.9).
 * Reads both `v2:<kid>:<ivHex>:<ctHex>` (with AAD) and legacy `<ivHex>:<ctHex>` (no AAD).
 * Never swallows decryption errors.
 */
export async function decryptVaultSecret(
  masterHexKey: string,
  encryptedPayload: string,
  options?: { aad?: string }
): Promise<string> {
  const parts = String(encryptedPayload || "").split(":");
  const key = await importAesKey(masterHexKey, ["decrypt"]);
  if (parts.length === 4 && parts[0] === "v2") {
    const [, kid, ivHex, ctHex] = parts;
    if (!kid || !ivHex || !ctHex) {
      throw new Error("Malformed v2 encrypted_key format");
    }
    const aadText = options?.aad || `tricore-vault:${kid}`;
    const plainBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: hexToBytes(ivHex), additionalData: enc.encode(aadText) },
      key,
      hexToBytes(ctHex)
    );
    return dec.decode(plainBuf);
  }
  if (parts.length === 2 && parts[0] && parts[1]) {
    const plainBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: hexToBytes(parts[0]) },
      key,
      hexToBytes(parts[1])
    );
    return dec.decode(plainBuf);
  }
  throw new Error("Malformed encrypted_key format");
}
