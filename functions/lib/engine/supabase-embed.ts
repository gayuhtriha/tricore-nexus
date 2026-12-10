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

export async function embed1024Str150(env: V142Env, text: string): Promise<string | null> {
  try {
    const embRes: any = await env.AI.run("@cf/baai/bge-m3", { text: [text.slice(0, 2200)] });
    const vec = embRes?.data?.[0];
    if (Array.isArray(vec) && vec.length === 1024) {
      return `[${vec.map((v: number) => Number(v).toFixed(6)).join(",")}]`;
    }
  } catch {}
  return null;
}


export async function embedBatch1024Strings170(env: V142Env, texts: string[]): Promise<Array<string | null>> {
  if (!texts.length) return [];
  try {
    const cleaned = texts.map((t) => String(t || "nexus").trim().slice(0, 4500));
    const res: any = await env.AI.run("@cf/baai/bge-m3", { text: cleaned });
    const arr = res?.data;
    if (!Array.isArray(arr)) return texts.map(() => null);
    return arr.map((v: any) =>
      Array.isArray(v) && v.length === 1024 ? `[${v.map((x: number) => Number(x).toFixed(6)).join(",")}]` : null
    );
  } catch {
    return texts.map(() => null);
  }
}

