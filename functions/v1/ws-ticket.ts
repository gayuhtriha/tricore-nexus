import { bytesToHex, sha256Hex } from "../lib/crypto";
import { sbInsert } from "../lib/supabase";
import { logSwallowed } from "../lib/engine/log-swallowed";
import type { Env, NexusRequestData } from "../lib/types";

const TICKET_TTL_SECONDS = 60;

/**
 * POST /v1/ws-ticket (WO-2.4a | B2)
 * Issues a short-lived single-use ticket for WebSocket upgrades (/v1/biolab-live).
 * Only SHA-256(ticket) is persisted in Supabase `public.ws_tickets`.
 */
export const onRequestPost: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { env, data } = context;

  const rawBytes = crypto.getRandomValues(new Uint8Array(24));
  const ticket = bytesToHex(rawBytes);
  const ticketHash = await sha256Hex(ticket);
  const expiresAtIso = new Date(Date.now() + TICKET_TTL_SECONDS * 1000).toISOString();

  const subject = String(data.authSubject || data.authMode || "device");
  const scopes = Array.isArray(data.tokenScopes) && data.tokenScopes.length > 0
    ? (data.tokenScopes as string[])
    : ["read"];

  try {
    await sbInsert(env, "ws_tickets", {
      ticket_hash: ticketHash,
      subject,
      scopes,
      expires_at: expiresAtIso,
    });
  } catch (err) {
    logSwallowed("ws-ticket:insert", err);
    return new Response(
      JSON.stringify({ ok: false, error: "WS_TICKET_STORAGE_FAILED" }),
      { status: 503, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  return new Response(
    JSON.stringify({
      ok: true,
      ticket,
      expires_in_seconds: TICKET_TTL_SECONDS,
      expires_at: expiresAtIso,
    }),
    { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } }
  );
};
