import { isAllowedPublicR2Key160, resolveR2Attachment160 } from "../lib/r2-vision-pdf-v160";
import {
  readBodyAndPromptUniversal142,
  runChatTurn150,
  type V142Env,
  type V142ReqData,
} from "../lib/synapse-v142-engine";

export const onRequestPost: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const startedAt = Date.now();
  const { request, env, data } = context;
  const { body, prompt } = await readBodyAndPromptUniversal142(request, data);

  const r2Key = String(body.r2_key || body.r2_source_key || body.r2_object_key || "").trim();
  if (!r2Key) {
    return Response.json(
      { ok: false, error: "MISSING_R2_KEY", reason: "Sertakan r2_key pada prefix uploads/ atau artifacts/.", version: "1.6.1" },
      { status: 400 }
    );
  }
  if (!isAllowedPublicR2Key160(r2Key)) {
    return Response.json(
      { ok: false, error: "FORBIDDEN_R2_PREFIX", reason: "Hanya prefix uploads/ dan artifacts/ yang diizinkan.", version: "1.6.1" },
      { status: 403 }
    );
  }

  const attachment = await resolveR2Attachment160(env.VAULT_R2, { r2Key });
  if (!attachment) {
    return Response.json(
      { ok: false, error: "R2_OBJECT_NOT_FOUND_OR_UNSUPPORTED", r2_key: r2Key, version: "1.6.1" },
      { status: 404 }
    );
  }

  const parseOnly = Boolean(body.parse_only);
  if (parseOnly) {
    return Response.json({
      ok: true,
      version: "1.6.1",
      r2_key: attachment.r2Key,
      kind: attachment.kind,
      mime_type: attachment.mimeType,
      size_bytes: attachment.sizeBytes,
      page_count: attachment.pageCount ?? null,
      title: attachment.title ?? null,
      extracted_text: attachment.extractedText ?? "",
      latency_ms: Date.now() - startedAt,
    });
  }

  const effectivePrompt =
    prompt ||
    (attachment.kind === "pdf"
      ? "Ekstrak dan rangkum seluruh angka penting, tanggal, parameter abnormal/penting, serta kesimpulan utama dari dokumen PDF ini secara terstruktur."
      : "Analisis isi gambar ini secara presisi: ekstrak seluruh angka, teks penting, parameter utama, dan kesimpulan praktisnya.");

  const chatOut = await runChatTurn150(env, {
    prompt: effectivePrompt,
    preferredModel: body.preferred_model || "claude-haiku-5-5",
    surface: body.surface || "nexus_synapse",
    source: "text",
    extraContext: body.extra_context || null,
    r2Key,
  });

  return Response.json({
    ok: true,
    version: "1.6.1",
    r2_key: attachment.r2Key,
    kind: attachment.kind,
    mime_type: attachment.mimeType,
    size_bytes: attachment.sizeBytes,
    page_count: attachment.pageCount ?? null,
    title: attachment.title ?? null,
    extracted_text: attachment.extractedText ?? "",
    analysis: chatOut.answer,
    answer: chatOut.answer,
    visual_blocks: chatOut.visual_blocks,
    lead_model: chatOut.lead_model,
    prompt_tokens: chatOut.prompt_tokens,
    cached_tokens: chatOut.cached_tokens,
    completion_tokens: chatOut.completion_tokens,
    latency_ms: Date.now() - startedAt,
  });
};
