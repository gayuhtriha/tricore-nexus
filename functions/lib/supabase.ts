import type { Env } from "./types";

function sbHeaders(env: Env, extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: env.SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
    "Content-Type": "application/json",
    ...(extra || {}),
  };
}

export async function sbRpc<T>(env: Env, fnName: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: sbHeaders(env),
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    const errTxt = await res.text();
    throw new Error(`Supabase RPC ${fnName} failed (${res.status}): ${errTxt}`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

export async function sbSelect<T>(env: Env, table: string, queryString = ""): Promise<T[]> {
  const sep = queryString ? (queryString.startsWith("?") ? "" : "?") : "";
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}${sep}${queryString}`, {
    method: "GET",
    headers: sbHeaders(env),
  });
  if (!res.ok) {
    const errTxt = await res.text();
    throw new Error(`Supabase SELECT ${table} failed (${res.status}): ${errTxt}`);
  }
  return (await res.json()) as T[];
}

export async function sbInsert<T>(
  env: Env,
  table: string,
  payload: Record<string, unknown> | Array<Record<string, unknown>>,
  onConflict?: string
): Promise<T[]> {
  const qs = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : "";
  const prefer = onConflict
    ? "resolution=merge-duplicates,return=representation"
    : "return=representation";
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: "POST",
    headers: sbHeaders(env, { Prefer: prefer }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errTxt = await res.text();
    throw new Error(`Supabase INSERT ${table} failed (${res.status}): ${errTxt}`);
  }
  return (await res.json()) as T[];
}

export async function sbUpdate<T>(
  env: Env,
  table: string,
  filterQuery: string,
  payload: Record<string, unknown>
): Promise<T[]> {
  const sep = filterQuery.startsWith("?") ? "" : "?";
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}${sep}${filterQuery}`, {
    method: "PATCH",
    headers: sbHeaders(env, { Prefer: "return=representation" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errTxt = await res.text();
    throw new Error(`Supabase UPDATE ${table} failed (${res.status}): ${errTxt}`);
  }
  return (await res.json()) as T[];
}

export async function logAuditLedger(
  env: Env,
  entry: {
    trace_id: string;
    lead_model?: string | null;
    critic_model?: string | null;
    event_status: "OK" | "DEGRADED_FALLBACK" | "QUEUED_DLQ" | "ACTION_PENDING";
    latency_ms?: number;
    summary: string;
    raw_payload?: Record<string, unknown> | null;
    resolved?: boolean;
  }
): Promise<void> {
  try {
    await sbInsert(env, "system_audit_ledger", {
      trace_id: entry.trace_id,
      lead_model: entry.lead_model ?? null,
      critic_model: entry.critic_model ?? null,
      event_status: entry.event_status,
      latency_ms: entry.latency_ms ?? 0,
      summary: entry.summary,
      raw_payload: entry.raw_payload ?? {},
      resolved: entry.resolved ?? (entry.event_status !== "QUEUED_DLQ" && entry.event_status !== "ACTION_PENDING"),
    });
  } catch {
    // Non-fatal telemetry guard
  }
}
