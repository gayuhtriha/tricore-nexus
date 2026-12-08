import { timingSafeEqualStr, verifyNexusHmac, verifyR2UrlToken } from "../lib/crypto";
import type { Env, NexusRequestData } from "../lib/types";

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Nexus-Timestamp, X-Nexus-Signature, X-Biolab-Token",
  "Access-Control-Expose-Headers": "Content-Type, Content-Length, ETag, X-Nexus-Trace",
  "Access-Control-Max-Age": "86400",
};

function unauthorizedResponse(reason: string): Response {
  return new Response(
    JSON.stringify({
      ok: false,
      error: "UNAUTHORIZED",
      reason,
      hint: "Provide valid X-Nexus-Timestamp + X-Nexus-Signature (HMAC-SHA256) or X-Biolab-Token.",
    }),
    { status: 401, headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" } }
  );
}

function finalizeResponse(resp: Response): Response {
  const maybeWs = (resp as unknown as { webSocket?: unknown }).webSocket;
  if (resp.status === 101 || maybeWs) return resp;
  const nextHeaders = new Headers(resp.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) nextHeaders.set(k, v);
  return new Response(resp.body, { status: resp.status, headers: nextHeaders });
}

export const onRequest: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { request, env } = context;
  if (request.method === "OPTIONS") {
    context.data.authMode = "OPTIONS";
    context.data.rawBody = "";
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const path = url.pathname;
  const isWs = (request.headers.get("Upgrade") || "").toLowerCase() === "websocket";

  if (path.endsWith("/v1/r2-object")) {
    const key = url.searchParams.get("key") || "";
    const exp = url.searchParams.get("exp");
    const sig = url.searchParams.get("sig");
    if (exp && sig) {
      if (!(await verifyR2UrlToken(env.DEVICE_HMAC_SECRET, request.method, key, exp, sig))) {
        return unauthorizedResponse("INVALID_OR_EXPIRED_R2_SIGNED_URL");
      }
      context.data.authMode = "SIGNED_URL";
      context.data.rawBody = "";
      return finalizeResponse(await context.next());
    }
    if (request.method === "PUT") return unauthorizedResponse("PUT_R2_REQUIRES_SIGNED_UPLOAD_URL");
  }

  const tsCand = request.headers.get("X-Nexus-Timestamp");
  const sigCand = request.headers.get("X-Nexus-Signature");
  const isDualRoute =
    path.endsWith("/v1/biolab-sync") ||
    path.endsWith("/v1/biolab-chat") ||
    path.endsWith("/v1/biolab-live") ||
    path.endsWith("/v1/push-notify") ||
    path.endsWith("/v1/vault-admin");

  if (!tsCand && !sigCand && isDualRoute) {
    const bioTok = request.headers.get("X-Biolab-Token") || (path.endsWith("/v1/biolab-live") ? url.searchParams.get("token") : null);
    if (bioTok && env.BIOLAB_SYNC_TOKEN && timingSafeEqualStr(bioTok.trim(), env.BIOLAB_SYNC_TOKEN)) {
      context.data.authMode = "BIOLAB_TOKEN";
      const isBin = url.searchParams.get("mode") === "upload_session";
      context.data.rawBody = request.method === "GET" || isWs || isBin ? "" : await request.text();
      return finalizeResponse(await context.next());
    }
  }

  const rawBody = request.method === "GET" || request.method === "HEAD" || isWs ? "" : await request.text();
  const allowQueryHmac = request.method === "GET" && (path.endsWith("/v1/bootstrap-packet") || path.endsWith("/v1/biolab-live"));
  const tsHeader = tsCand || (allowQueryHmac ? url.searchParams.get("ts") : null);
  const sigHeader = sigCand || (allowQueryHmac ? url.searchParams.get("sig") : null);

  const check = await verifyNexusHmac(env.DEVICE_HMAC_SECRET, tsHeader, sigHeader, rawBody, 300_000);
  if (!check.ok) {
    const bioTok = request.headers.get("X-Biolab-Token") || (path.endsWith("/v1/biolab-live") ? url.searchParams.get("token") : null);
    if (bioTok && env.BIOLAB_SYNC_TOKEN && isDualRoute && timingSafeEqualStr(bioTok.trim(), env.BIOLAB_SYNC_TOKEN)) {
      context.data.authMode = "BIOLAB_TOKEN";
      context.data.rawBody = rawBody;
      return finalizeResponse(await context.next());
    }
    return unauthorizedResponse(check.reason || "INVALID_HMAC");
  }

  context.data.authMode = "HMAC";
  context.data.rawBody = rawBody;
  context.data.verifiedTimestamp = check.timestamp;
  return finalizeResponse(await context.next());
};
