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

  const cleanName = (body.fileName || `upload_${Date.now()}.bin`)
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120);
  const folder = body.prefix === "artifacts" ? "artifacts" : "uploads";
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(4)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const r2Key = `${folder}/${Date.now()}_${nonce}_${cleanName}`;
  const contentType = body.mimeType || "application/octet-stream";
  const ttl = Math.max(60, Math.min(86_400, Number(body.expiresInSeconds) || 900));
  const exp = Math.floor(Date.now() / 1000) + ttl;

  // Always build HMAC-signed Worker R2 streaming proxy URLs as universal baseline
  const putSig = await signR2UrlToken(env.DEVICE_HMAC_SECRET, "PUT", r2Key, exp);
  const getSig = await signR2UrlToken(env.DEVICE_HMAC_SECRET, "GET", r2Key, exp + 604_800);
  const proxyUploadUrl = `${origin}/v1/r2-object?key=${encodeURIComponent(r2Key)}&type=${encodeURIComponent(contentType)}&exp=${exp}&sig=${putSig}`;
  const downloadUrl = `${origin}/v1/r2-object?key=${encodeURIComponent(r2Key)}&exp=${exp + 604_800}&sig=${getSig}`;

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
