import { isAllowedPublicR2Key160 } from "./r2-vision-pdf-v160";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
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

export function timingSafeEqualStr(a: string, b: string): boolean {
  const ba = encoder.encode(a);
  const bb = encoder.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const data = typeof input === "string" ? encoder.encode(input) : input;
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

export async function verifyNexusHmac(
  secret: string,
  timestampHeader: string | null,
  signatureHeader: string | null,
  rawBody: string,
  maxSkewMs = 300_000
): Promise<{ ok: boolean; reason?: string; timestamp?: number }> {
  if (!secret) {
    return { ok: false, reason: "SERVER_SECRET_UNCONFIGURED" };
  }
  if (!timestampHeader || !signatureHeader) {
    return { ok: false, reason: "MISSING_HMAC_HEADERS" };
  }
  const ts = Number(timestampHeader.trim());
  if (!Number.isFinite(ts) || ts <= 0) {
    return { ok: false, reason: "INVALID_TIMESTAMP" };
  }
  const skew = Math.abs(Date.now() - ts);
  if (skew > maxSkewMs) {
    return { ok: false, reason: "TIMESTAMP_EXPIRED_OR_SKEWED" };
  }
  const expected = await hmacSha256Hex(secret, `${timestampHeader.trim()}.${rawBody}`);
  const provided = signatureHeader.trim().toLowerCase().replace(/^sha256=/, "");
  if (!timingSafeEqualStr(expected, provided)) {
    return { ok: false, reason: "SIGNATURE_MISMATCH" };
  }
  return { ok: true, timestamp: ts };
}

export async function signR2UrlToken(
  secret: string,
  method: "GET" | "PUT" | "DELETE",
  r2Key: string,
  expEpochSec: number
): Promise<string> {
  return hmacSha256Hex(secret, `R2:${method}:${r2Key}:${expEpochSec}`);
}

export async function verifyR2UrlToken(
  secret: string,
  method: string,
  r2Key: string,
  expStr: string | null,
  sigStr: string | null
): Promise<boolean> {
  if (!secret || !r2Key || !expStr || !sigStr) return false;
  if (!isAllowedPublicR2Key160(r2Key)) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) return false;
  const normalizedMethod = method === "HEAD" ? "GET" : method.toUpperCase();
  if (normalizedMethod !== "GET" && normalizedMethod !== "PUT" && normalizedMethod !== "DELETE") return false;
  const expected = await signR2UrlToken(secret, normalizedMethod, r2Key, exp);
  return timingSafeEqualStr(expected, sigStr.trim().toLowerCase());
}

export interface SignedActionPayload {
  trace_id: string;
  action_type: "SAVE_HABIT" | "PROMOTE_AXIOM" | "UPDATE_ENTITY" | "WEBHOOK_DISPATCH";
  lead_model: string;
  data: Record<string, unknown>;
  exp: number;
}

export async function createActionToken(secret: string, payload: SignedActionPayload): Promise<string> {
  const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload))))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const sig = await hmacSha256Hex(secret, `ACT:${b64}`);
  return `${b64}.${sig}`;
}

export async function verifyActionToken(secret: string, token: string): Promise<SignedActionPayload | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [b64, sig] = parts;
  const expected = await hmacSha256Hex(secret, `ACT:${b64}`);
  if (!timingSafeEqualStr(expected, sig.toLowerCase())) return null;
  try {
    const padded = b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4);
    const jsonStr = decodeURIComponent(escape(atob(padded)));
    const parsed = JSON.parse(jsonStr) as SignedActionPayload;
    if (!parsed.exp || Math.floor(Date.now() / 1000) > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function importAesKey(masterHexKey: string, usages: Array<"encrypt" | "decrypt">): Promise<CryptoKey> {
  const raw = hexToBytes(masterHexKey);
  if (raw.length !== 32) {
    throw new Error("MASTER_VAULT_KEY must be 32-byte (64 hex chars)");
  }
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, usages);
}

export async function encryptVaultSecret(masterHexKey: string, plainKey: string): Promise<string> {
  const key = await importAesKey(masterHexKey, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(plainKey.trim())
  );
  return `${bytesToHex(iv)}:${bytesToHex(new Uint8Array(cipherBuf))}`;
}

export async function decryptVaultSecret(masterHexKey: string, encryptedPayload: string): Promise<string> {
  const [ivHex, ctHex] = encryptedPayload.split(":");
  if (!ivHex || !ctHex) {
    throw new Error("Malformed encrypted_key format");
  }
  const key = await importAesKey(masterHexKey, ["decrypt"]);
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: hexToBytes(ivHex) },
    key,
    hexToBytes(ctHex)
  );
  return decoder.decode(plainBuf);
}
