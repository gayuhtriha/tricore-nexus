import type { V142Env } from "./core-types-crypto";

function sbHeaders(env: V142Env, extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: env.SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
    "Content-Type": "application/json",
    ...(extra || {}),
  };
}

export async function sbSelect142<T = any>(env: V142Env, table: string, qs = ""): Promise<T[]> {
  const sep = qs ? (qs.startsWith("?") ? "" : "?") : "";
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}${sep}${qs}`, { headers: sbHeaders(env) });
  if (!r.ok) throw new Error(`SELECT ${table} ${r.status}`);
  return (await r.json()) as T[];
}

export async function sbInsert142<T = any>(env: V142Env, table: string, payload: unknown, onConflict?: string): Promise<T[]> {
  const qs = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : "";
  const prefer = onConflict ? "resolution=merge-duplicates,return=representation" : "return=representation";
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: "POST",
    headers: sbHeaders(env, { Prefer: prefer }),
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`INSERT ${table} ${r.status}: ${await r.text()}`);
  return (await r.json()) as T[];
}

export async function sbUpdate142<T = any>(env: V142Env, table: string, filter: string, payload: unknown): Promise<T[]> {
  const sep = filter.startsWith("?") ? "" : "?";
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}${sep}${filter}`, {
    method: "PATCH",
    headers: sbHeaders(env, { Prefer: "return=representation" }),
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`UPDATE ${table} ${r.status}`);
  return (await r.json()) as T[];
}

export async function sbDelete161(env: V142Env, table: string, filter: string): Promise<number> {
  const sep = filter.startsWith("?") ? "" : "?";
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}${sep}${filter}`, {
    method: "DELETE",
    headers: sbHeaders(env, { Prefer: "return=representation" }),
  });
  if (!r.ok) return 0;
  try {
    const rows = (await r.json()) as unknown[];
    return Array.isArray(rows) ? rows.length : 0;
  } catch {
    return 0;
  }
}

export async function sbRpc142<T = any>(env: V142Env, fn: string, args: unknown): Promise<T> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: sbHeaders(env),
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`RPC ${fn} ${r.status}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}

export async function computeEmbedding1024(env: Pick<V142Env, "AI">, text: string): Promise<number[]> {
  const clean = (text || "nexus").trim().slice(0, 6000);
  const res = (await env.AI.run("@cf/baai/bge-m3" as any, {
    text: [clean],
  })) as { data?: number[][] };
  const vec = res?.data?.[0];
  if (!Array.isArray(vec) || vec.length !== 1024) {
    throw new Error(`Invalid bge-m3 embedding output length: ${vec?.length}`);
  }
  return vec;
}

export function vectorToPgString(vec: number[]): string {
  return `[${vec.map((v) => Number(v).toFixed(6)).join(",")}]`;
}

export async function embed1024Str150(env: Pick<V142Env, "AI">, text: string): Promise<string | null> {
  try {
    const vec = await computeEmbedding1024(env, text.slice(0, 2200));
    return vectorToPgString(vec);
  } catch {}
  return null;
}

export async function embedBatch1024Strings170(env: Pick<V142Env, "AI">, texts: string[]): Promise<Array<string | null>> {
  if (!texts.length) return [];
  try {
    const cleaned = texts.map((t) => String(t || "nexus").trim().slice(0, 4500));
    const res: any = await env.AI.run("@cf/baai/bge-m3", { text: cleaned });
    const arr = res?.data;
    if (!Array.isArray(arr)) return texts.map(() => null);
    return arr.map((v: any) =>
      Array.isArray(v) && v.length === 1024 ? vectorToPgString(v) : null
    );
  } catch {
    return texts.map(() => null);
  }
}
