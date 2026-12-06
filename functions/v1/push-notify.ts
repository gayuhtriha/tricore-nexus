import type { Env, NexusRequestData } from "../lib/types";

export const onRequestGet: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { env } = context;
  const [latestRaw, channelsRaw, bioStateRaw] = await Promise.all([
    env.NEXUS_KV.get("BIOLAB_LATEST_NOTIFICATION"),
    env.NEXUS_KV.get("PUSH_CHANNELS"),
    env.NEXUS_KV.get("BIOLAB_STATE"),
  ]);

  let channels: Record<string, unknown> = {};
  if (channelsRaw) {
    try {
      const parsed = JSON.parse(channelsRaw) as Record<string, string>;
      channels = {
        ntfy_topic: parsed.ntfy_topic || "",
        has_telegram: Boolean(parsed.telegram_bot_token && parsed.telegram_chat_id),
        telegram_chat_id: parsed.telegram_chat_id || "",
        webhook_url: parsed.webhook_url || "",
      };
    } catch {
      channels = {};
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      latest_notification: latestRaw ? JSON.parse(latestRaw) : null,
      biolab_state: bioStateRaw ? JSON.parse(bioStateRaw) : null,
      channels,
    }),
    { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } }
  );
};

export const onRequestPost: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { env, data } = context;
  let body: {
    action?: "CONFIGURE_CHANNELS" | "TEST_PUSH";
    ntfy_topic?: string;
    telegram_bot_token?: string;
    telegram_chat_id?: string;
    webhook_url?: string;
  } = {};
  try {
    body = data.rawBody ? JSON.parse(data.rawBody) : {};
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "INVALID_JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (body.action === "CONFIGURE_CHANNELS") {
    const existingRaw = await env.NEXUS_KV.get("PUSH_CHANNELS");
    const existing = existingRaw ? JSON.parse(existingRaw) : {};
    const nextCfg = {
      ntfy_topic: body.ntfy_topic !== undefined ? body.ntfy_topic.trim() : existing.ntfy_topic || "",
      telegram_bot_token:
        body.telegram_bot_token !== undefined && body.telegram_bot_token.trim()
          ? body.telegram_bot_token.trim()
          : existing.telegram_bot_token || "",
      telegram_chat_id:
        body.telegram_chat_id !== undefined ? body.telegram_chat_id.trim() : existing.telegram_chat_id || "",
      webhook_url:
        body.webhook_url !== undefined ? body.webhook_url.trim() : existing.webhook_url || "",
    };
    await env.NEXUS_KV.put("PUSH_CHANNELS", JSON.stringify(nextCfg));
    return new Response(JSON.stringify({ ok: true, saved: true }), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (body.action === "TEST_PUSH") {
    const latestRaw = await env.NEXUS_KV.get("BIOLAB_LATEST_NOTIFICATION");
    const latest = latestRaw
      ? JSON.parse(latestRaw)
      : {
          title: "Tri-Core Nexus // BioLab Health Insight",
          body: "Jalur push notifikasi kesehatan ke perangkat Anda sudah aktif.",
          dashboard_url: "https://gayuh-biolab.pages.dev",
        };
    const cfgRaw = await env.NEXUS_KV.get("PUSH_CHANNELS");
    const cfg = cfgRaw ? JSON.parse(cfgRaw) : {};
    let delivered = 0;

    if (cfg.ntfy_topic) {
      const r = await fetch(`https://ntfy.sh/${cfg.ntfy_topic.replace(/[^a-zA-Z0-9_-]/g, "")}`, {
        method: "POST",
        headers: {
          Title: latest.title,
          Click: latest.dashboard_url || "https://gayuh-biolab.pages.dev",
        },
        body: latest.body,
      });
      if (r.ok) delivered++;
    }
    if (cfg.telegram_bot_token && cfg.telegram_chat_id) {
      const r = await fetch(
        `https://api.telegram.org/bot${cfg.telegram_bot_token}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: cfg.telegram_chat_id,
            text: `*${latest.title}*\n${latest.body}`,
            parse_mode: "Markdown",
          }),
        }
      );
      if (r.ok) delivered++;
    }

    return new Response(
      JSON.stringify({ ok: true, delivered, preview: latest }),
      { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  return new Response(JSON.stringify({ ok: false, error: "UNKNOWN_ACTION" }), {
    status: 400,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
