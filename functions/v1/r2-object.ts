import type { Env, NexusRequestData } from "../lib/types";

export const onRequestGet: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const url = new URL(context.request.url);
  const key = url.searchParams.get("key") || "";
  if (!key || key.includes("..")) {
    return new Response(JSON.stringify({ ok: false, error: "INVALID_KEY" }), {
      status: 400,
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

  return new Response(obj.body, { status: 200, headers });
};

export const onRequestHead: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const url = new URL(context.request.url);
  const key = url.searchParams.get("key") || "";
  if (!key || key.includes("..")) {
    return new Response(null, { status: 400 });
  }
  const head = await context.env.VAULT_R2.head(key);
  if (!head) {
    return new Response(null, { status: 404 });
  }
  const headers = new Headers();
  head.writeHttpMetadata(headers);
  headers.set("Content-Length", String(head.size));
  headers.set("ETag", head.httpEtag);
  return new Response(null, { status: 200, headers });
};

export const onRequestPut: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const url = new URL(context.request.url);
  const key = url.searchParams.get("key") || "";
  if (!key || key.includes("..")) {
    return new Response(JSON.stringify({ ok: false, error: "INVALID_KEY" }), {
      status: 400,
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
