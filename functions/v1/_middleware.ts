import { isAllowedPublicR2Key160 } from "../lib/r2-vision-pdf-v160";
import { timingSafeEq142, verifyHmac142, verifyR2Token142, type V142Env, type V142ReqData } from "../lib/synapse-v142-engine";

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Nexus-Timestamp, X-Nexus-Signature, X-Biolab-Token",
  "Access-Control-Expose-Headers": "Content-Type, Content-Length, ETag, X-Nexus-Trace",
  "Access-Control-Max-Age": "86400",
};

function unauthorized(reason: string): Response {
  return new Response(
    JSON.stringify({ ok: false, error: "UNAUTHORIZED", reason, version: "1.7.1" }),
    { status: 401, headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" } }
  );
}

function forbiddenPrefix(method: string): Response {
  if (method === "HEAD") {
    return new Response(null, { status: 403, headers: CORS_HEADERS });
  }
  return new Response(
    JSON.stringify({
      ok: false,
      error: "FORBIDDEN_R2_PREFIX",
      reason: "Endpoint /v1/r2-object hanya mengizinkan prefix uploads/ dan artifacts/.",
      version: "1.7.1",
    }),
    { status: 403, headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" } }
  );
}

function finalize(resp: Response): Response {
  const maybeWs = (resp as unknown as { webSocket?: unknown }).webSocket;
  if (resp.status === 101 || maybeWs) return resp;
  const h = new Headers(resp.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) h.set(k, v);
  return new Response(resp.body, { status: resp.status, headers: h });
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
  const isWs = (request.headers.get("Upgrade") || "").toLowerCase() === "websocket";

  // Safe zero-PII protocol/version ping for non-WebSocket GET /v1/biolab-live
  if (request.method === "GET" && !isWs && path.endsWith("/v1/biolab-live")) {
    return new Response(
      JSON.stringify({ ok: true, endpoint: "/v1/biolab-live", protocol: "wss-nexus-synapse-v1.7.1", version: "1.7.1" }),
      { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" } }
    );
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

  // Non-draining body clone so downstream request.json() / request.text() never fails!
  const isBinUpload = url.searchParams.get("mode") === "upload_session";
  const rawBody =
    request.method === "GET" || request.method === "HEAD" || isWs || isBinUpload
      ? ""
      : await request.clone().text();

  const headerTs = request.headers.get("X-Nexus-Timestamp");
  const headerSig = request.headers.get("X-Nexus-Signature");
  const queryTs = request.method === "GET" && !path.endsWith("/v1/r2-object") ? url.searchParams.get("ts") : null;
  const querySig = request.method === "GET" && !path.endsWith("/v1/r2-object") ? url.searchParams.get("sig") : null;

  const hasExplicitHmacHeader = headerTs !== null || headerSig !== null;
  const tsCand = headerTs || queryTs;
  const sigCand = headerSig || querySig;

  if (hasExplicitHmacHeader || (tsCand && sigCand)) {
    const check = await verifyHmac142(env.DEVICE_HMAC_SECRET, tsCand, sigCand, rawBody, 300_000);
    if (!check.ok) {
      // SRV-BUG-01: Never silently fall through to X-Biolab-Token when HMAC headers are forged or expired!
      return unauthorized(check.reason || "INVALID_OR_EXPIRED_HMAC");
    }
    context.data.authMode = "HMAC";
    context.data.rawBody = rawBody;
    context.data.verifiedTimestamp = check.timestamp;
    if (path.endsWith("/v1/r2-object") && !isAllowedPublicR2Key160(url.searchParams.get("key"))) {
      return forbiddenPrefix(request.method);
    }
    return finalize(await context.next());
  }

  const authBearer = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const bioCand = request.headers.get("X-Biolab-Token") || url.searchParams.get("token") || authBearer;
  if (bioCand && env.BIOLAB_SYNC_TOKEN && timingSafeEq142(bioCand.trim(), env.BIOLAB_SYNC_TOKEN)) {
    context.data.authMode = "BIOLAB_TOKEN";
    context.data.rawBody = rawBody;
    if (path.endsWith("/v1/r2-object") && !isAllowedPublicR2Key160(url.searchParams.get("key"))) {
      return forbiddenPrefix(request.method);
    }
    return finalize(await context.next());
  }
  if (bioCand && env.DEVICE_HMAC_SECRET && timingSafeEq142(bioCand.trim(), env.DEVICE_HMAC_SECRET)) {
    context.data.authMode = "HMAC";
    context.data.rawBody = rawBody;
    if (path.endsWith("/v1/r2-object") && !isAllowedPublicR2Key160(url.searchParams.get("key"))) {
      return forbiddenPrefix(request.method);
    }
    return finalize(await context.next());
  }

  return unauthorized("INVALID_OR_MISSING_AUTH");
};
