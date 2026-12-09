import { isAllowedPublicR2Key160 } from "../../lib/r2-vision-pdf-v160";
import type { Env, NexusRequestData } from "../../lib/types";

export const onRequestGet: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const url = new URL(context.request.url);
  const key = (url.searchParams.get("key") || url.searchParams.get("r2_key") || "").trim();
  if (!key || key.includes("..")) {
    return new Response(JSON.stringify({ ok: false, error: "INVALID_KEY", version: "1.7.0" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
  if (!isAllowedPublicR2Key160(key)) {
    return new Response(JSON.stringify({ ok: false, error: "FORBIDDEN_R2_PREFIX", version: "1.7.0" }), {
      status: 403,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const obj = await context.env.VAULT_R2.get(key);
  if (!obj) {
    return new Response(JSON.stringify({ ok: false, error: "OBJECT_NOT_FOUND", key, version: "1.7.0" }), {
      status: 404,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const fileName = key.split("/").pop() || "nexus_vault_document.pdf";
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  if (!headers.get("Content-Type")) {
    headers.set("Content-Type", fileName.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream");
  }
  if (!headers.get("Content-Disposition")) {
    headers.set("Content-Disposition", `attachment; filename="${fileName.replace(/[^A-Za-z0-9._-]/g, "_")}"`);
  }
  headers.set("Content-Length", String(obj.size));
  headers.set("ETag", obj.httpEtag);
  headers.set("Cache-Control", "private, max-age=3600");

  return new Response(obj.body, { status: 200, headers });
};
