import { isAllowedPublicR2Key160 } from "../lib/r2-vision-pdf-v160";
import type { Env, NexusRequestData } from "../lib/types";

function validateObjectKey(key: string): { ok: true } | { ok: false; status: number; code: string } {
  if (!key || key.includes("..")) {
    return { ok: false, status: 400, code: "INVALID_KEY" };
  }
  if (!isAllowedPublicR2Key160(key)) {
    return { ok: false, status: 403, code: "FORBIDDEN_R2_PREFIX" };
  }
  return { ok: true };
}

export const onRequestGet: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const url = new URL(context.request.url);
  const key = url.searchParams.get("key") || "";
  const check = validateObjectKey(key);
  if (!check.ok) {
    return new Response(JSON.stringify({ ok: false, error: check.code }), {
      status: check.status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const obj = await context.env.VAULT_R2.get(key);
  if (!obj) {
    return new Response(JSON.stringify({ ok: false, error: "OBJECT_NOT_FOUND", key }), {
      status: 404,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  if (!headers.get("Content-Type")) {
    headers.set("Content-Type", "application/octet-stream");
  }
  headers.set("Content-Length", String(obj.size));
  headers.set("ETag", obj.httpEtag);
  headers.set("Cache-Control", "private, max-age=3600");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Disposition", "attachment");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");

  return new Response(obj.body, { status: 200, headers });
};

export const onRequestHead: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const url = new URL(context.request.url);
  const key = url.searchParams.get("key") || "";
  const check = validateObjectKey(key);
  if (!check.ok) {
    return new Response(null, { status: check.status });
  }
  const head = await context.env.VAULT_R2.head(key);
  if (!head) {
    return new Response(null, { status: 404 });
  }
  const headers = new Headers();
  head.writeHttpMetadata(headers);
  headers.set("Content-Length", String(head.size));
  headers.set("ETag", head.httpEtag);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Disposition", "attachment");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  return new Response(null, { status: 200, headers });
};

export const onRequestPut: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const url = new URL(context.request.url);
  const key = url.searchParams.get("key") || "";
  const check = validateObjectKey(key);
  if (!check.ok) {
    return new Response(JSON.stringify({ ok: false, error: check.code }), {
      status: check.status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const contentType =
    context.request.headers.get("Content-Type") ||
    url.searchParams.get("type") ||
    "application/octet-stream";

  const stored = await context.env.VAULT_R2.put(key, context.request.body, {
    httpMetadata: { contentType },
  });

  return new Response(
    JSON.stringify({
      ok: true,
      key,
      sizeBytes: stored?.size ?? 0,
      etag: stored?.httpEtag ?? "",
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    }
  );
};

export const onRequestDelete: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const url = new URL(context.request.url);
  const key = url.searchParams.get("key") || "";
  const check = validateObjectKey(key);
  if (!check.ok) {
    return new Response(JSON.stringify({ ok: false, error: check.code }), {
      status: check.status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  await context.env.VAULT_R2.delete(key);
  return new Response(
    JSON.stringify({
      ok: true,
      deleted: true,
      key,
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    }
  );
};
