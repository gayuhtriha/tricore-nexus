import { hmacSha256Hex, sha256Hex, timingSafeEqualStr } from "./crypto";

export type TokenScope = "read" | "write" | "admin";

export interface HmacV2VerifyResult {
  ok: boolean;
  reason?: string;
  timestamp?: number;
  nonce?: string;
}

export async function buildHmacV2Canonical(params: {
  method: string;
  pathWithQuery: string;
  timestamp: string;
  nonce: string;
  rawBody: string;
}): Promise<string> {
  const method = params.method.trim().toUpperCase();
  const pathWithQuery = params.pathWithQuery.trim() || "/";
  const ts = params.timestamp.trim();
  const nonce = params.nonce.trim();
  const bodyHash = await sha256Hex(params.rawBody ?? "");
  return `v2\n${method}\n${pathWithQuery}\n${ts}\n${nonce}\n${bodyHash}`;
}

export async function hmacV2Hex(params: {
  secret: string;
  method: string;
  pathWithQuery: string;
  timestamp: string;
  nonce: string;
  rawBody: string;
}): Promise<string> {
  const canonical = await buildHmacV2Canonical(params);
  return hmacSha256Hex(params.secret, canonical);
}

/**
 * Verifies HMAC v2 signature with strict numeric timestamp validation
 * (rejects NaN, non-numeric, <= 0, and > maxSkewMs clock skew).
 */
export async function verifyHmacV2(params: {
  secret: string;
  method: string;
  pathWithQuery: string;
  timestampHeader: string | null;
  nonceHeader: string | null;
  signatureHeader: string | null;
  rawBody: string;
  maxSkewMs?: number;
  nowMs?: number;
}): Promise<HmacV2VerifyResult> {
  const maxSkewMs = params.maxSkewMs ?? 300_000;
  const nowMs = params.nowMs ?? Date.now();
  if (!params.secret) {
    return { ok: false, reason: "SERVER_SECRET_UNCONFIGURED" };
  }
  const tsRaw = (params.timestampHeader ?? "").trim();
  const nonce = (params.nonceHeader ?? "").trim();
  const sigRaw = (params.signatureHeader ?? "").trim().toLowerCase().replace(/^sha256=/, "");

  if (!tsRaw || !nonce || !sigRaw) {
    return { ok: false, reason: "MISSING_HMAC_V2_HEADERS" };
  }
  if (!/^\d+$/.test(tsRaw)) {
    return { ok: false, reason: "INVALID_TIMESTAMP_FORMAT" };
  }
  const ts = Number(tsRaw);
  if (!Number.isFinite(ts) || ts <= 0) {
    return { ok: false, reason: "INVALID_TIMESTAMP_NUMBER" };
  }
  if (Math.abs(nowMs - ts) > maxSkewMs) {
    return { ok: false, reason: "TIMESTAMP_EXPIRED_OR_SKEWED" };
  }
  if (nonce.length < 8 || nonce.length > 128) {
    return { ok: false, reason: "INVALID_NONCE_LENGTH" };
  }

  const expected = await hmacV2Hex({
    secret: params.secret,
    method: params.method,
    pathWithQuery: params.pathWithQuery,
    timestamp: tsRaw,
    nonce,
    rawBody: params.rawBody,
  });
  if (!timingSafeEqualStr(expected, sigRaw)) {
    return { ok: false, reason: "SIGNATURE_MISMATCH" };
  }
  return { ok: true, timestamp: ts, nonce };
}

/**
 * Checks whether a token's scope list satisfies a required scope.
 * "admin" implies "write" and "read"; "write" implies "read".
 */
export function scopeAllows(
  scopes: string[] | null | undefined,
  required: TokenScope
): boolean {
  if (!Array.isArray(scopes) || scopes.length === 0) return false;
  const set = new Set(scopes.map((s) => String(s).trim().toLowerCase()));
  if (set.has("admin") || set.has("*")) return true;
  if (required === "read") return set.has("read") || set.has("write");
  if (required === "write") return set.has("write");
  return false;
}

export function requiredScopeForPath(pathname: string, method: string): TokenScope {
  const p = pathname.toLowerCase();
  const m = method.toUpperCase();
  if (p.endsWith("/v1/vault-admin") || p.endsWith("/v1/admin")) return "admin";
  if (p.endsWith("/v1/biolab-sync") || p.endsWith("/v1/execute-action") || p.endsWith("/v1/presign-upload")) {
    return "write";
  }
  if (p.endsWith("/v1/wiki-graph") || p.endsWith("/v1/proactive-coach")) {
    return m === "GET" || m === "HEAD" ? "read" : "write";
  }
  return m === "GET" || m === "HEAD" ? "read" : "write";
}
