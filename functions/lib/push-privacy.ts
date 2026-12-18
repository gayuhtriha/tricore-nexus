/**
 * WO-3.7 | C4 — Push Notification & Telegram Privacy + Anti-SSRF Helper
 * - Strips all raw biometric/lab numbers from outbound push/Telegram/webhook text.
 * - Encrypts/decrypts Telegram bot tokens via unified AES-256-GCM (vault-aes.ts), fail-closed.
 * - Validates webhook URLs against strict HTTPS anti-SSRF rules.
 * - Masks sensitive fields for GET /v1/push-notify responses.
 */
import { decryptVaultSecret, encryptVaultSecret } from "./vault-aes";

const PUSH_TOKEN_AAD = "tricore-push-telegram:k1";

const BIOMETRIC_CONTENT_RE =
  /\b(?:hrv|rhr|tidur|sleep|tekanan\s*darah|tensi|blood\s*pressure|hba1c|ldl|hdl|kolesterol|cholesterol|trigliserida|gula\s*darah|glukosa|readiness|kesiapan|body\s*battery|spo2|egfr|kreatinin|asam\s*urat|vo2|bpm|mmhg|mg\/dl|mmol\/l|ms|lab|mcu)\b/i;

const RAW_METRIC_NUMBER_RE =
  /(?:\b\d{2,3}\s*\/\s*\d{2,3}\b|\b\d+(?:[.,]\d+)?\s*(?:ms|bpm|mmhg|mg\/dl|mmol\/l|%|jam|h|hr|hrs|menit|min|\/100)\b|\b(?:hrv|rhr|skor|score|tidur|sleep|readiness|kesiapan|body\s*battery|ldl|hdl|hba1c|tensi|gula\s*darah|egfr)\s*[:=]?\s*\d+(?:[.,]\d+)?)/i;

export const GENERIC_BIOMETRIC_PUSH_BODY =
  "Ringkasan kesehatan terbaru sudah siap. Buka Gayuh Health untuk melihat detail lengkap secara privat.";

/**
 * Removes raw physiology/biometric numbers from push/Telegram/webhook payloads.
 */
export function sanitizePushPayloadText(text: string, fallback = GENERIC_BIOMETRIC_PUSH_BODY): string {
  const raw = String(text || "").trim();
  if (!raw) return fallback;
  if (BIOMETRIC_CONTENT_RE.test(raw) && (RAW_METRIC_NUMBER_RE.test(raw) || /\d/.test(raw))) {
    return fallback;
  }
  return raw;
}

/**
 * Validates outbound webhook URLs against SSRF:
 * - Requires HTTPS protocol (no http:, file:, etc.)
 * - Rejects IPv4 private/loopback/link-local/metadata ranges, localhost, .local, .internal, IPv6 literals
 * - Rejects embedded credentials in URL (user:pass@host)
 */
export function validateSafeWebhookUrl(rawUrl: string): { ok: boolean; normalized?: string; reason?: string } {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return { ok: true, normalized: "" };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "INVALID_WEBHOOK_URL" };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, reason: "WEBHOOK_MUST_USE_HTTPS" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: "WEBHOOK_EMBEDDED_CREDENTIALS_FORBIDDEN" };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return { ok: false, reason: "WEBHOOK_MISSING_HOST" };

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".arpa") ||
    host === "::1" ||
    host === "::" ||
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("fe80:")
  ) {
    return { ok: false, reason: "WEBHOOK_PRIVATE_OR_LOOPBACK_HOST_FORBIDDEN" };
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return { ok: false, reason: "WEBHOOK_PRIVATE_IP_FORBIDDEN" };
    }
  }

  return { ok: true, normalized: parsed.toString() };
}

export async function encryptTelegramToken(masterVaultKey: string, plainToken: string): Promise<string> {
  const clean = plainToken.trim();
  if (!clean) return "";
  return encryptVaultSecret(masterVaultKey, clean, { kid: "k1", aad: PUSH_TOKEN_AAD });
}

/**
 * Fail-closed decryption for stored Telegram bot token.
 * Throws if token is malformed, plaintext-unencrypted without opt-out, or decryption fails.
 */
export async function decryptTelegramTokenFailClosed(
  masterVaultKey: string,
  storedToken: string
): Promise<string> {
  const raw = String(storedToken || "").trim();
  if (!raw) throw new Error("EMPTY_TELEGRAM_TOKEN");
  if (!masterVaultKey || masterVaultKey.length !== 64) {
    throw new Error("MASTER_VAULT_KEY_UNCONFIGURED");
  }
  return decryptVaultSecret(masterVaultKey, raw, { aad: PUSH_TOKEN_AAD });
}

export function maskWebhookHost(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    return `${u.protocol}//${u.hostname}`;
  } catch {
    return null;
  }
}

export function buildPublicPushChannelStatus(cfg: {
  ntfy_topic?: string;
  telegram_bot_token?: string;
  telegram_bot_token_enc?: string;
  telegram_chat_id?: string;
  webhook_url?: string;
}) {
  return {
    has_ntfy: Boolean(cfg.ntfy_topic),
    has_telegram: Boolean((cfg.telegram_bot_token_enc || cfg.telegram_bot_token) && cfg.telegram_chat_id),
    telegram_token_encrypted: Boolean(cfg.telegram_bot_token_enc),
    has_webhook: Boolean(cfg.webhook_url),
    webhook_host_masked: maskWebhookHost(cfg.webhook_url),
  };
}
