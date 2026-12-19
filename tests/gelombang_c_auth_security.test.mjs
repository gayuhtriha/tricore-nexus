import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = process.cwd();
const readSrc = (relPath) => fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
const vectorsDoc = JSON.parse(readSrc("tests/fixtures/hmac_v2_vectors.json"));

function sha256Hex(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

function hmacV2Hex(secret, method, pathWithQuery, ts, nonce, rawBody) {
  const canonical = `v2\n${method.toUpperCase()}\n${pathWithQuery}\n${ts}\n${nonce}\n${sha256Hex(rawBody)}`;
  return crypto.createHmac("sha256", secret).update(canonical, "utf8").digest("hex");
}

test("WO-2.1: shared HMAC v2 vectors match byte-for-byte (GET query, POST '', POST '{}', POST JSON)", () => {
  assert.ok(Array.isArray(vectorsDoc.vectors) && vectorsDoc.vectors.length >= 4);
  for (const v of vectorsDoc.vectors) {
    assert.equal(sha256Hex(v.rawBody), v.bodySha256, `bodySha256 mismatch for ${v.id}`);
    const sig = hmacV2Hex(vectorsDoc.secret, v.method, v.pathWithQuery, v.timestamp, v.nonce, v.rawBody);
    assert.equal(sig, v.signature, `signature mismatch for ${v.id}`);
  }
});

test("WO-2.1: auth-v2.ts rejects NaN/non-numeric timestamps strictly and exposes scopeAllows", () => {
  const src = readSrc("functions/lib/auth-v2.ts");
  assert.match(src, /\/\^\\d\+\$\/\.test\(tsRaw\)/);
  assert.match(src, /!Number\.isFinite\(ts\)\s*\|\|\s*ts\s*<=\s*0/);
  assert.match(src, /export function scopeAllows/);
  assert.match(src, /export function requiredScopeForPath/);
});

test("WO-2.3: GET signature bound to pathWithQuery fails if path or query differs", () => {
  const v = vectorsDoc.vectors.find((x) => x.id === "get_with_query");
  assert.ok(v);
  const tamperedSig = hmacV2Hex(vectorsDoc.secret, v.method, "/v1/wiki-graph?limit=999", v.timestamp, v.nonce, v.rawBody);
  assert.notEqual(tamperedSig, v.signature);
});

test("WO-2.3/2.4/2.4a: _middleware.ts wires claim_nonce, consume_ws_ticket (no KV.get+delete), device_tokens & scopeAllows", () => {
  const mw = readSrc("functions/v1/_middleware.ts");
  assert.match(mw, /sbRpc[\s\S]{0,80}"claim_nonce"/);
  assert.match(mw, /sbRpc[\s\S]{0,120}"consume_ws_ticket"/);
  assert.doesNotMatch(mw, /NEXUS_KV\.get\([\s\S]{0,120}NEXUS_KV\.delete/);
  assert.match(mw, /"device_tokens"/);
  assert.match(mw, /scopeAllows\(row\.scopes,\s*required\)/);
  assert.match(mw, /INSUFFICIENT_SCOPE/);
  assert.match(mw, /status:\s*403/);
  assert.doesNotMatch(mw, /legacy_auth_used/, "legacy_auth_used removed in WO-2.6 CONTRACT mode");
});

test("WO-2.4a: ws-ticket.ts stores only SHA-256 hash in ws_tickets with 60s TTL", () => {
  const ws = readSrc("functions/v1/ws-ticket.ts");
  assert.match(ws, /sha256Hex\(ticket\)/);
  assert.match(ws, /sbInsert\(env,\s*"ws_tickets"/);
  assert.match(ws, /TICKET_TTL_SECONDS\s*=\s*60/);
});

test("WO-2.7: presign-upload.ts enforces 25 MiB limit, MIME allowlist, and <=900s TTL", () => {
  const src = readSrc("functions/v1/presign-upload.ts");
  assert.match(src, /MAX_UPLOAD_BYTES\s*=\s*25\s*\*\s*1024\s*\*\s*1024/);
  assert.match(src, /ALLOWED_MIME_TYPES/);
  assert.match(src, /status:\s*413/);
  assert.match(src, /status:\s*415/);
  assert.match(src, /MAX_PRESIGN_TTL_SEC\s*=\s*900/);
});

test("WO-2.8: execute-action.ts enforces single-use action_token via claim_nonce & strict webhook allowlist", () => {
  const src = readSrc("functions/v1/execute-action.ts");
  assert.match(src, /sbRpc<boolean>\(env,\s*"claim_nonce"/);
  assert.match(src, /ACTION_TOKEN_ALREADY_CONSUMED/);
  assert.match(src, /ALLOWED_WEBHOOK_HOSTS/);
  assert.match(src, /DISALLOWED_WEBHOOK_URL/);
});

test("WO-2.9: crypto.ts AES-256-GCM uses v2:kid:iv:ct with AAD and core-types-crypto.ts delegates to it", () => {
  const cryptoSrc = readSrc("functions/lib/vault-aes.ts");
  const coreSrc = readSrc("functions/lib/engine/core-types-crypto.ts");
  assert.match(cryptoSrc, /additionalData:\s*enc\.encode\(aadText\)/);
  assert.match(cryptoSrc, /v2:\$\{kid\}:/);
  assert.match(cryptoSrc, /parts\.length === 2/);
  assert.match(coreSrc, /return encryptVaultSecret\(masterHex, plain\);/);
  assert.match(coreSrc, /return decryptVaultSecret\(masterHex, payload\);/);
});
