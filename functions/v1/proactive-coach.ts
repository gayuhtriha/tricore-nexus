import {
  composeHolisticProactiveCoach170,
  readBodyAndPromptUniversal142,
  type V142Env,
  type V142ReqData,
} from "../lib/synapse-v142-engine";

export const onRequestGet: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { env, request } = context;
  const url = new URL(request.url);
  const refresh = url.searchParams.get("refresh") === "1";

  if (!refresh) {
    const cached = await env.NEXUS_KV.get("PROACTIVE_COACH_FEED_V17");
    if (cached) {
      try {
        return Response.json({ ok: true, cached: true, ...JSON.parse(cached) });
      } catch {}
    }
  }

  const slotHint = url.searchParams.get("slot") || "auto";
  const fresh = await composeHolisticProactiveCoach170(env, slotHint, false);
  return Response.json({ ok: true, cached: false, ...fresh });
};

export const onRequestPost: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { env, request, data } = context;
  const { body } = await readBodyAndPromptUniversal142(request, data);

  if (body.action === "CONFIGURE_PUSH_CHANNELS") {
    if (data.authMode !== "HMAC") {
      return Response.json(
        { ok: false, error: "FORBIDDEN_AUTH_TIER", reason: "Konfigurasi kanal push membutuhkan HMAC." },
        { status: 403 }
      );
    }
    const prevRaw = await env.NEXUS_KV.get("PUSH_CHANNELS");
    const prev = prevRaw ? JSON.parse(prevRaw) : {};
    const next = {
      ntfy_topic: typeof body.ntfy_topic === "string" ? body.ntfy_topic.trim() : prev.ntfy_topic || "",
      telegram_bot_token:
        typeof body.telegram_bot_token === "string" ? body.telegram_bot_token.trim() : prev.telegram_bot_token || "",
      telegram_chat_id:
        typeof body.telegram_chat_id === "string" ? body.telegram_chat_id.trim() : prev.telegram_chat_id || "",
      webhook_url: typeof body.webhook_url === "string" ? body.webhook_url.trim() : prev.webhook_url || "",
      updated_at: new Date().toISOString(),
    };
    await env.NEXUS_KV.put("PUSH_CHANNELS", JSON.stringify(next));
    return Response.json({
      ok: true,
      version: "1.7.0",
      configured: {
        has_ntfy: Boolean(next.ntfy_topic),
        has_telegram: Boolean(next.telegram_bot_token && next.telegram_chat_id),
        has_webhook: Boolean(next.webhook_url),
      },
    });
  }

  const slot = String(body.slot || "morning");
  const dispatchPush = Boolean(body.dispatch_push);
  const coach = await composeHolisticProactiveCoach170(env, slot, dispatchPush);
  return Response.json({ ok: true, ...coach });
};
