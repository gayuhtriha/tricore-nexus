import { requiredScopeForPath, scopeAllows, verifyHmacV2 } from "../lib/auth-v2";
import { sha256Hex } from "../lib/crypto";
import { logSwallowed } from "../lib/engine/log-swallowed";
import { isAllowedPublicR2Key160 } from "../lib/r2-vision-pdf-v160";
import { sbRpc, sbSelect, sbUpdate } from "../lib/supabase";
import { timingSafeEq142, verifyR2Token142, type V142Env, type V142ReqData } from "../lib/synapse-v142-engine";

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Nexus-Timestamp, X-Nexus-Signature, X-Nexus-Nonce, X-Biolab-Token",
  "Access-Control-Expose-Headers": "Content-Type, Content-Length, ETag, X-Nexus-Trace",
  "Access-Control-Max-Age": "86400",
};

// WO-2.6 (CONTRACT): X-Biolab-Token is strictly limited to these routes only.
const BIOLAB_TOKEN_ALLOWED_SUFFIXES = ["/v1/biolab-sync", "/v1/biolab-chat"] as const;

export function isBiolabTokenRouteAllowed(pathname: string): boolean {
  const p = pathname.toLowerCase().replace(/\/+$/, "");
  return BIOLAB_TOKEN_ALLOWED_SUFFIXES.some((s) => p.endsWith(s));
}

function unauthorized(reason: string): Response {
  return new Response(
    JSON.stringify({ ok: false, error: "UNAUTHORIZED", reason, version: "2.0.0" }),
    { status: 401, headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" } }
  );
}

function forbidden(error: string, extra: Record<string, unknown> = {}): Response {
  return new Response(
    JSON.stringify({ ok: false, error, ...extra, version: "2.0.0" }),
    { status: 403, headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" } }
  );
}

function forbiddenPrefix(method: string): Response {
  if (method === "HEAD") {
    return new Response(null, { status: 403, headers: CORS_HEADERS });
  }
  return forbidden("FORBIDDEN_R2_PREFIX", {
    reason: "Endpoint /v1/r2-object hanya mengizinkan prefix uploads/ dan artifacts/.",
  });
}

function finalize(resp: Response): Response {
  const maybeWs = (resp as unknown as { webSocket?: unknown }).webSocket;
  if (resp.status === 101 || maybeWs) return resp;
  const h = new Headers(resp.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) h.set(k, v);
  return new Response(resp.body, { status: resp.status, headers: h });
}

interface DeviceTokenRow {
  id: string;
  device_label: string;
  scopes: string[];
  is_active: boolean;
  expires_at?: string | null;
}

export const onRequest: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { request, env } = context;
  if (request.method === "OPTIONS") {
    context.data.authMode = "OPTIONS";
    context.data.rawBody = "";
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const path = url.pathname;
  const pathWithQuery = `${url.pathname}${url.search}`;
  const isWs = (request.headers.get("Upgrade") || "").toLowerCase() === "websocket";

  // Safe zero-PII protocol/version ping for non-WebSocket GET /v1/biolab-live
  if (request.method === "GET" && !isWs && path.endsWith("/v1/biolab-live")) {
    return new Response(
      JSON.stringify({ ok: true, endpoint: "/v1/biolab-live", protocol: "wss-nexus-synapse-v2.0.0", version: "2.0.0" }),
      { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  // WO-2.6 (CONTRACT): Hard-reject legacy query-string credentials (?token= and ?ts=&sig=) on HTTP & WebSocket.
  // Signed R2 object downloads use ?key=&exp=&sig= which is handled separately below.
  if (url.searchParams.has("token")) {
    return unauthorized("QUERY_TOKEN_REMOVED_USE_HEADERS_OR_WS_TICKET");
  }
  if (!path.endsWith("/v1/r2-object") && (url.searchParams.has("ts") || url.searchParams.has("sig"))) {
    return unauthorized("QUERY_HMAC_REMOVED_USE_HMAC_V2_HEADERS");
  }

  // WO-2.4a: Single-use WebSocket ticket verification (atomic RPC, no KV race)
  const wsTicket = isWs ? url.searchParams.get("ticket") : null;
  if (wsTicket) {
    try {
      const ticketHash = await sha256Hex(wsTicket.trim());
      const result = await sbRpc<{ ok: boolean; subject?: string; scopes?: string[]; reason?: string }>(
        env as any,
        "consume_ws_ticket",
        { p_ticket_hash: ticketHash }
      );
      if (!result || !result.ok) {
        return unauthorized(result?.reason || "WS_TICKET_INVALID_OR_CONSUMED");
      }
      context.data.authMode = "HMAC";
      context.data.authVersion = "ws_ticket";
      context.data.authSubject = result.subject || "ws_ticket";
      context.data.tokenScopes = Array.isArray(result.scopes) ? result.scopes : ["read"];
      context.data.rawBody = "";
      return finalize(await context.next());
    } catch (err) {
      logSwallowed("middleware:consume_ws_ticket", err);
      return unauthorized("WS_TICKET_CHECK_FAILED");
    }
  }

  if (path.endsWith("/v1/r2-object")) {
    const key = url.searchParams.get("key") || "";
    const exp = url.searchParams.get("exp");
    const sig = url.searchParams.get("sig");

    if (exp && sig) {
      if (!isAllowedPublicR2Key160(key)) {
        return forbiddenPrefix(request.method);
      }
      if (!(await verifyR2Token142(env.DEVICE_HMAC_SECRET, request.method, key, exp, sig))) {
        return unauthorized("INVALID_OR_EXPIRED_R2_SIGNED_URL");
      }
      context.data.authMode = "SIGNED_URL";
      context.data.rawBody = "";
      return finalize(await context.next());
    }
    if (request.method === "PUT") return unauthorized("PUT_R2_REQUIRES_SIGNED_UPLOAD_URL");
  }

  // Non-draining body clone so downstream request.json() / request.text() never fails.
  const isBinUpload = url.searchParams.get("mode") === "upload_session";
  const rawBody =
    request.method === "GET" || request.method === "HEAD" || isWs || isBinUpload
      ? ""
      : await request.clone().text();

  const headerTs = request.headers.get("X-Nexus-Timestamp");
  const headerSig = request.headers.get("X-Nexus-Signature");
  const headerNonce = request.headers.get("X-Nexus-Nonce");

  // WO-2.6 (CONTRACT): HMAC v2 ONLY (X-Nexus-Timestamp + X-Nexus-Nonce + X-Nexus-Signature + atomic claim_nonce).
  if (headerTs !== null || headerSig !== null || headerNonce !== null) {
    if (headerNonce === null || !headerNonce.trim()) {
      return unauthorized("HMAC_V1_REMOVED_NONCE_REQUIRED");
    }
    const checkV2 = await verifyHmacV2({
      secret: env.DEVICE_HMAC_SECRET,
      method: request.method,
      pathWithQuery,
      timestampHeader: headerTs,
      nonceHeader: headerNonce,
      signatureHeader: headerSig,
      rawBody,
      maxSkewMs: 300_000,
    });
    if (!checkV2.ok) {
      return unauthorized(checkV2.reason || "INVALID_HMAC_V2");
    }
    try {
      const claimed = await sbRpc<boolean>(env as any, "claim_nonce", {
        p_nonce: checkV2.nonce!,
        p_ttl_seconds: 600,
      });
      if (!claimed) {
        return unauthorized("NONCE_REPLAYED");
      }
    } catch (err) {
      logSwallowed("middleware:claim_nonce", err);
      return unauthorized("NONCE_CHECK_FAILED");
    }
    context.data.authMode = "HMAC";
    context.data.authVersion = "v2";
    context.data.authSubject = "device_hmac_v2";
    context.data.tokenScopes = ["admin", "write", "read"];
    context.data.rawBody = rawBody;
    context.data.verifiedTimestamp = checkV2.timestamp;
    if (path.endsWith("/v1/r2-object") && !isAllowedPublicR2Key160(url.searchParams.get("key"))) {
      return forbiddenPrefix(request.method);
    }
    return finalize(await context.next());
  }

  // WO-2.6 (CONTRACT): Scoped X-Biolab-Token strictly on /v1/biolab-sync and /v1/biolab-chat only.
  const biolabHeader = request.headers.get("X-Biolab-Token");
  if (biolabHeader) {
    if (!env.BIOLAB_SYNC_TOKEN || !timingSafeEq142(biolabHeader.trim(), env.BIOLAB_SYNC_TOKEN)) {
      return unauthorized("INVALID_BIOLAB_TOKEN");
    }
    if (!isBiolabTokenRouteAllowed(path)) {
      return forbidden("FORBIDDEN_BIOLAB_TOKEN_ROUTE", {
        reason: "X-Biolab-Token hanya diizinkan pada /v1/biolab-sync dan /v1/biolab-chat.",
      });
    }
    context.data.authMode = "BIOLAB_TOKEN";
    context.data.authVersion = "biolab_scoped";
    context.data.authSubject = "biolab_pipeline";
    context.data.tokenScopes = ["biolab_sync", "biolab_chat"];
    context.data.rawBody = rawBody;
    return finalize(await context.next());
  }

  // WO-2.4: Per-device scoped tokens stored as SHA-256 hashes in `device_tokens`
  // (Raw DEVICE_HMAC_SECRET bearer fallback is completely removed in CONTRACT mode.)
  const authBearer = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (authBearer) {
    try {
      const tokenHash = await sha256Hex(authBearer);
      const rows = await sbSelect<DeviceTokenRow>(
        env as any,
        "device_tokens",
        `select=id,device_label,scopes,is_active,expires_at&token_hash=eq.${tokenHash}&is_active=eq.true&limit=1`
      );
      const row = rows[0];
      if (row) {
        if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) {
          return unauthorized("DEVICE_TOKEN_EXPIRED");
        }
        const required = requiredScopeForPath(path, request.method);
        if (!scopeAllows(row.scopes, required)) {
          return forbidden("INSUFFICIENT_SCOPE", { required_scope: required });
        }
        sbUpdate(env as any, "device_tokens", `id=eq.${encodeURIComponent(row.id)}`, {
          last_used_at: new Date().toISOString(),
        }).catch((err) => logSwallowed("middleware:device_token_touch", err));
        context.data.authMode = "HMAC";
        context.data.authVersion = "device_token";
        context.data.authSubject = row.device_label;
        context.data.tokenScopes = row.scopes;
        context.data.rawBody = rawBody;
        if (path.endsWith("/v1/r2-object") && !isAllowedPublicR2Key160(url.searchParams.get("key"))) {
          return forbiddenPrefix(request.method);
        }
        return finalize(await context.next());
      }
    } catch (err) {
      logSwallowed("middleware:device_tokens_lookup", err);
    }
    return unauthorized("INVALID_DEVICE_TOKEN");
  }

  return unauthorized("INVALID_OR_MISSING_AUTH");
};
