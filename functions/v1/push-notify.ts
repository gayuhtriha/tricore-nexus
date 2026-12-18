import { logSwallowed } from "../lib/engine/log-swallowed";
import {
  buildPublicPushChannelStatus,
  decryptTelegramTokenFailClosed,
  encryptTelegramToken,
  GENERIC_BIOMETRIC_PUSH_BODY,
  sanitizePushPayloadText,
  validateSafeWebhookUrl,
} from "../lib/push-privacy";
import type { Env, NexusRequestData } from "../lib/types";

interface StoredPushChannels {
  ntfy_topic?: string;
  telegram_bot_token_enc?: string;
  telegram_bot_token?: string;
  telegram_chat_id?: string;
  webhook_url?: string;
}

export const onRequestGet: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { env } = context;
  const [latestRaw, channelsRaw, bioStateRaw] = await Promise.all([
    env.NEXUS_KV.get("BIOLAB_LATEST_NOTIFICATION"),
    env.NEXUS_KV.get("PUSH_CHANNELS"),
    env.NEXUS_KV.get("BIOLAB_STATE"),
  ]);

  let channels: Record<string, unknown> = buildPublicPushChannelStatus({});
  if (channelsRaw) {
    try {
      const parsed = JSON.parse(channelsRaw) as StoredPushChannels;
      // WO-3.7: Never expose telegram_bot_token, secrets, or raw webhook_url in GET response
      channels = buildPublicPushChannelStatus(parsed);
    } catch (err) {
      logSwallowed("push-notify:parse_channels_get", err);
      channels = buildPublicPushChannelStatus({});
    }
  }

  let latestNotification: Record<string, unknown> | null = null;
  if (latestRaw) {
    try {
      const parsedLatest = JSON.parse(latestRaw) as {
        title?: string;
        body?: string;
        dashboard_url?: string;
        ts?: number | string;
      };
      latestNotification = {
        title: parsedLatest.title || "Tri-Core Nexus // BioLab Health Insight",
        body: sanitizePushPayloadText(parsedLatest.body || ""),
        dashboard_url: parsedLatest.dashboard_url || "https://gayuh-biolab.pages.dev",
        ts: parsedLatest.ts ?? null,
      };
    } catch (err) {
      logSwallowed("push-notify:parse_latest_get", err);
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      latest_notification: latestNotification,
      has_biolab_state: Boolean(bioStateRaw),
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
    let existing: StoredPushChannels = {};
    if (existingRaw) {
      try {
        existing = JSON.parse(existingRaw) as StoredPushChannels;
      } catch (err) {
        logSwallowed("push-notify:parse_existing_post", err);
      }
    }

    let webhookUrl = existing.webhook_url || "";
    if (body.webhook_url !== undefined) {
      const check = validateSafeWebhookUrl(body.webhook_url);
      if (!check.ok) {
        return new Response(
          JSON.stringify({ ok: false, error: check.reason || "INVALID_WEBHOOK_URL" }),
          { status: 400, headers: { "Content-Type": "application/json; charset=utf-8" } }
        );
      }
      webhookUrl = check.normalized || "";
    }

    let telegramTokenEnc = existing.telegram_bot_token_enc || "";
    if (body.telegram_bot_token !== undefined && body.telegram_bot_token.trim()) {
      if (!env.MASTER_VAULT_KEY || env.MASTER_VAULT_KEY.length !== 64) {
        return new Response(
          JSON.stringify({ ok: false, error: "MASTER_VAULT_KEY_UNCONFIGURED" }),
          { status: 500, headers: { "Content-Type": "application/json; charset=utf-8" } }
        );
      }
      telegramTokenEnc = await encryptTelegramToken(env.MASTER_VAULT_KEY, body.telegram_bot_token);
    }

    const nextCfg: StoredPushChannels = {
      ntfy_topic: body.ntfy_topic !== undefined ? body.ntfy_topic.trim() : existing.ntfy_topic || "",
      telegram_bot_token_enc: telegramTokenEnc,
      telegram_chat_id:
        body.telegram_chat_id !== undefined ? body.telegram_chat_id.trim() : existing.telegram_chat_id || "",
      webhook_url: webhookUrl,
    };
    await env.NEXUS_KV.put("PUSH_CHANNELS", JSON.stringify(nextCfg));
    return new Response(
      JSON.stringify({ ok: true, saved: true, channels: buildPublicPushChannelStatus(nextCfg) }),
      { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  if (body.action === "TEST_PUSH") {
    const latestRaw = await env.NEXUS_KV.get("BIOLAB_LATEST_NOTIFICATION");
    let latest = {
      title: "Tri-Core Nexus // BioLab Health Insight",
      body: GENERIC_BIOMETRIC_PUSH_BODY,
      dashboard_url: "https://gayuh-biolab.pages.dev",
    };
    if (latestRaw) {
      try {
        const parsed = JSON.parse(latestRaw) as { title?: string; body?: string; dashboard_url?: string };
        latest = {
          title: parsed.title || latest.title,
          body: sanitizePushPayloadText(parsed.body || ""),
          dashboard_url: parsed.dashboard_url || latest.dashboard_url,
        };
      } catch (err) {
        logSwallowed("push-notify:parse_latest_test", err);
      }
    }

    const cfgRaw = await env.NEXUS_KV.get("PUSH_CHANNELS");
    let cfg: StoredPushChannels = {};
    if (cfgRaw) {
      try {
        cfg = JSON.parse(cfgRaw) as StoredPushChannels;
      } catch (err) {
        logSwallowed("push-notify:parse_cfg_test", err);
      }
    }

    let delivered = 0;

    if (cfg.ntfy_topic) {
      const topicClean = cfg.ntfy_topic.replace(/[^a-zA-Z0-9_-]/g, "");
      if (topicClean) {
        const r = await fetch(`https://ntfy.sh/${topicClean}`, {
          method: "POST",
          headers: {
            Title: latest.title,
            Click: latest.dashboard_url || "https://gayuh-biolab.pages.dev",
          },
          body: latest.body,
        });
        if (r.ok) delivered++;
      }
    }

    if (cfg.telegram_bot_token_enc && cfg.telegram_chat_id) {
      try {
        const botToken = await decryptTelegramTokenFailClosed(
          env.MASTER_VAULT_KEY,
          cfg.telegram_bot_token_enc
        );
        const r = await fetch(
          `https://api.telegram.org/bot${botToken}/sendMessage`,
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
      } catch (err) {
        logSwallowed("push-notify:telegram_decrypt_or_send", err);
      }
    }

    if (cfg.webhook_url) {
      const check = validateSafeWebhookUrl(cfg.webhook_url);
      if (check.ok && check.normalized) {
        const r = await fetch(check.normalized, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: latest.title, body: latest.body, url: latest.dashboard_url, ts: Date.now() }),
        });
        if (r.ok) delivered++;
      }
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
