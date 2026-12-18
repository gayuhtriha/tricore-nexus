import { AwsClient } from "aws4fetch";
import { signR2UrlToken } from "../lib/crypto";
import type { Env, NexusRequestData } from "../lib/types";

interface PresignInput {
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  prefix?: "uploads" | "artifacts";
  forceProxy?: boolean;
  expiresInSeconds?: number;
}

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MiB hard cap (WO-2.7 | B7)
const MAX_PRESIGN_TTL_SEC = 900; // 15 min max presign TTL
const DEFAULT_PRESIGN_TTL_SEC = 300; // 5 min default

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/json",
  "application/octet-stream",
  "application/zip",
  "text/plain",
  "text/markdown",
  "text/csv",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "audio/mpeg",
  "audio/mp4",
  "audio/wav",
  "audio/ogg",
  "audio/webm",
]);

function normalizeMime(raw: string | undefined): string {
  return String(raw || "application/octet-stream").split(";")[0].trim().toLowerCase();
}

export const onRequestPost: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { request, env, data } = context;
  const origin = new URL(request.url).origin;

  let body: PresignInput = {};
  try {
    body = data.rawBody ? (JSON.parse(data.rawBody) as PresignInput) : {};
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "INVALID_JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  // WO-2.7: Enforce strict file size limit
  if (typeof body.sizeBytes === "number" && (!Number.isFinite(body.sizeBytes) || body.sizeBytes < 0 || body.sizeBytes > MAX_UPLOAD_BYTES)) {
    return new Response(
      JSON.stringify({ ok: false, error: "UPLOAD_SIZE_EXCEEDED", max_bytes: MAX_UPLOAD_BYTES }),
      { status: 413, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  // WO-2.7: Enforce strict MIME allowlist (blocks HTML/SVG/JS active content)
  const contentType = normalizeMime(body.mimeType);
  if (!ALLOWED_MIME_TYPES.has(contentType)) {
    return new Response(
      JSON.stringify({ ok: false, error: "DISALLOWED_MIME_TYPE", mime_type: contentType }),
      { status: 415, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  const cleanName = (body.fileName || `upload_${Date.now()}.bin`)
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120);
  const folder = body.prefix === "artifacts" ? "artifacts" : "uploads";
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(4)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const r2Key = `${folder}/${Date.now()}_${nonce}_${cleanName}`;
  const ttl = Math.max(60, Math.min(MAX_PRESIGN_TTL_SEC, Number(body.expiresInSeconds) || DEFAULT_PRESIGN_TTL_SEC));
  const exp = Math.floor(Date.now() / 1000) + ttl;

  // Always build HMAC-signed Worker R2 streaming proxy URLs as universal baseline
  const putSig = await signR2UrlToken(env.DEVICE_HMAC_SECRET, "PUT", r2Key, exp);
  const getSig = await signR2UrlToken(env.DEVICE_HMAC_SECRET, "GET", r2Key, exp + 3600);
  const proxyUploadUrl = `${origin}/v1/r2-object?key=${encodeURIComponent(r2Key)}&type=${encodeURIComponent(contentType)}&exp=${exp}&sig=${putSig}`;
  const downloadUrl = `${origin}/v1/r2-object?key=${encodeURIComponent(r2Key)}&exp=${exp + 3600}&sig=${getSig}`;

  const hasS3Creds = Boolean(
    !body.forceProxy &&
      env.CLOUDFLARE_ACCOUNT_ID &&
      env.R2_ACCESS_KEY_ID &&
      env.R2_SECRET_ACCESS_KEY
  );

  if (hasS3Creds) {
    try {
      const bucket = env.R2_BUCKET_NAME || "tricore-nexus-vault";
      const aws = new AwsClient({
        accessKeyId: env.R2_ACCESS_KEY_ID!,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
        service: "s3",
        region: "auto",
      });
      const s3Target = new URL(
        `https://${env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com/${bucket}/${r2Key}?X-Amz-Expires=${ttl}`
      );
      const signedReq = await aws.sign(
        new Request(s3Target.toString(), {
          method: "PUT",
          headers: { "Content-Type": contentType },
        }),
        { aws: { signQuery: true } }
      );

      return new Response(
        JSON.stringify({
          ok: true,
          mode: "S3_PRESIGNED",
          r2Key,
          method: "PUT",
          contentType,
          maxSizeBytes: MAX_UPLOAD_BYTES,
          expiresAtEpoch: exp,
          uploadUrl: signedReq.url,
          fallbackProxyUploadUrl: proxyUploadUrl,
          downloadUrl,
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        }
      );
    } catch {
      // Automatic seamless fallback to HMAC R2 Proxy below
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      mode: "HMAC_R2_PROXY",
      r2Key,
      method: "PUT",
      contentType,
      maxSizeBytes: MAX_UPLOAD_BYTES,
      expiresAtEpoch: exp,
      uploadUrl: proxyUploadUrl,
      downloadUrl,
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    }
  );
};
