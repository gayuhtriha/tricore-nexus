import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !specifier.endsWith(".ts") &&
      !specifier.endsWith(".mjs") &&
      !specifier.endsWith(".js") &&
      context.parentURL
    ) {
      const parentPath = fileURLToPath(context.parentURL);
      const candidate = path.resolve(path.dirname(parentPath), specifier + ".ts");
      if (existsSync(candidate)) {
        return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});

const {
  classifyDataServerSide,
  evaluatePrivacyPolicy,
  resolveProviderTier,
} = await import("../functions/lib/privacy-policy.ts");
const {
  assertProviderAllowed,
  getPrivacyGateMode,
  PrivacyGateError,
  safeWorkersAiRun,
} = await import("../functions/lib/provider-gate.ts");
const {
  buildPublicPushChannelStatus,
  decryptTelegramTokenFailClosed,
  encryptTelegramToken,
  GENERIC_BIOMETRIC_PUSH_BODY,
  sanitizePushPayloadText,
  validateSafeWebhookUrl,
} = await import("../functions/lib/push-privacy.ts");

const REPO_ROOT = process.cwd();
const TEST_VAULT_KEY = "ab".repeat(32);

function listSourceFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listSourceFiles(full));
    } else if (/\.(ts|js|mjs)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

// =========================================================================
// WO-3.5: Static Anti-Bypass Scan across functions/ and cron-worker/
// =========================================================================
test("WO-3.5: zero direct AI provider API URLs or fetches outside functions/lib/provider-gate.ts", () => {
  const files = [
    ...listSourceFiles(path.join(REPO_ROOT, "functions")),
    ...listSourceFiles(path.join(REPO_ROOT, "cron-worker")),
  ];
  const forbiddenRe = /generativelanguage\.googleapis|api\.openai\.com|api\.anthropic\.com|openrouter\.ai/;
  const offenders = [];
  for (const f of files) {
    const rel = path.relative(REPO_ROOT, f).replace(/\\/g, "/");
    if (rel === "functions/lib/provider-gate.ts") continue;
    const content = fs.readFileSync(f, "utf8");
    if (forbiddenRe.test(content)) offenders.push(rel);
  }
  assert.deepEqual(offenders, [], `Direct AI endpoint reference found outside provider-gate.ts: ${offenders.join(", ")}`);
});

// =========================================================================
// WO-3.1 & WO-3.2: Privacy Policy & Fail-Closed Provider Gate
// =========================================================================
test("WO-3.1: resolveProviderTier is fail-closed (only explicit PAID is paid)", () => {
  assert.equal(resolveProviderTier("PAID"), "paid");
  assert.equal(resolveProviderTier(" paid "), "paid");
  assert.equal(resolveProviderTier("FREE"), "free");
  assert.equal(resolveProviderTier("PRO_SCALE"), "free");
  assert.equal(resolveProviderTier("UNKNOWN"), "free");
  assert.equal(resolveProviderTier(""), "free");
  assert.equal(resolveProviderTier(null), "free");
  assert.equal(resolveProviderTier(undefined), "free");
});

test("WO-3.1: data class matrix blocks free tier for pribadi, lampiran, kesehatan; allows umum", () => {
  assert.equal(evaluatePrivacyPolicy({ dataClass: "umum", provider: "gemini", explicitTier: "FREE" }).allowed, true);
  assert.equal(evaluatePrivacyPolicy({ dataClass: "pribadi", provider: "gemini", explicitTier: "FREE" }).allowed, false);
  assert.equal(evaluatePrivacyPolicy({ dataClass: "lampiran", provider: "gemini", explicitTier: "" }).allowed, false);
  assert.equal(evaluatePrivacyPolicy({ dataClass: "kesehatan", provider: "openai", explicitTier: "UNKNOWN" }).allowed, false);
  assert.equal(evaluatePrivacyPolicy({ dataClass: "kesehatan", provider: "claude", explicitTier: "PAID" }).allowed, true);
  assert.equal(evaluatePrivacyPolicy({ dataClass: "kesehatan", provider: "workers_ai", explicitTier: "" }).allowed, true);
});

test("WO-3.3: clientSurface cannot relax server-side health classification", () => {
  const cls = classifyDataServerSide({
    prompt: "HbA1c 6.4 dan eGFR 78 ml/min itu normal?",
    clientSurface: "incognito_zero_pii",
  });
  assert.equal(cls, "kesehatan");
});

test("WO-3.2: PRIVACY_GATE_MODE defaults to enforce (throws) and supports log-only (never logs prompt)", () => {
  assert.equal(getPrivacyGateMode({}), "enforce");
  assert.equal(getPrivacyGateMode({ PRIVACY_GATE_MODE: "log-only" }), "log-only");

  assert.throws(
    () =>
      assertProviderAllowed(
        { dataClass: "kesehatan", provider: "gemini", explicitTier: "FREE", purpose: "unit-test" },
        "gemini",
        { PRIVACY_GATE_MODE: "enforce" }
      ),
    (err) => err instanceof PrivacyGateError
  );

  const logs = [];
  const origWarn = console.warn;
  console.warn = (msg) => logs.push(String(msg));
  try {
    const decision = assertProviderAllowed(
      { dataClass: "kesehatan", provider: "gemini", explicitTier: "FREE", purpose: "shadow-test" },
      "gemini",
      { PRIVACY_GATE_MODE: "log-only" }
    );
    assert.equal(decision.allowed, false);
  } finally {
    console.warn = origWarn;
  }
  assert.equal(logs.length, 1);
  const parsed = JSON.parse(logs[0]);
  assert.equal(parsed.event, "privacy_gate_violation");
  assert.equal(parsed.mode, "log-only");
  assert.equal(parsed.data_class, "kesehatan");
  assert.equal(parsed.provider, "gemini");
});

test("WO-3.6: safeWorkersAiRun handles thrown edge errors gracefully", async () => {
  const res = await safeWorkersAiRun(
    {
      AI: {
        run: async () => {
          throw new Error("Simulated Workers AI 503");
        },
      },
    },
    { messages: [] },
    "unit-test"
  );
  assert.equal(res.ok, false);
  assert.equal(res.error, "WORKERS_AI_FAILED");
});

// =========================================================================
// WO-3.7: Push Notification & Telegram Privacy + Anti-SSRF
// =========================================================================
test("WO-3.7: sanitizePushPayloadText strips raw biometric numbers", () => {
  assert.equal(
    sanitizePushPayloadText("HRV 48 ms, RHR 54 bpm, tidur 5.5 jam, readiness 62/100"),
    GENERIC_BIOMETRIC_PUSH_BODY
  );
  assert.equal(
    sanitizePushPayloadText("Tekanan darah 150/95 mmHg terdeteksi"),
    GENERIC_BIOMETRIC_PUSH_BODY
  );
  assert.equal(
    sanitizePushPayloadText("Ringkasan harian Anda sudah siap dibuka."),
    "Ringkasan harian Anda sudah siap dibuka."
  );
});

test("WO-3.7: Telegram token encrypts with AES-256-GCM and decrypts fail-closed", async () => {
  const dummyToken = "000000000:TEST_ONLY_DUMMY_BOT_TOKEN_DO_NOT_USE";
  const enc = await encryptTelegramToken(TEST_VAULT_KEY, dummyToken);
  assert.ok(enc.startsWith("v2:k1:"), "encrypted token must use v2 AES-GCM format");
  assert.ok(!enc.includes(dummyToken), "encrypted payload must not contain plaintext token");

  const dec = await decryptTelegramTokenFailClosed(TEST_VAULT_KEY, enc);
  assert.equal(dec, dummyToken);

  const wrongKey = "cd".repeat(32);
  await assert.rejects(() => decryptTelegramTokenFailClosed(wrongKey, enc));
  await assert.rejects(() => decryptTelegramTokenFailClosed(TEST_VAULT_KEY, "corrupted:payload"));
});

test("WO-3.7: validateSafeWebhookUrl blocks SSRF targets and non-HTTPS", () => {
  assert.equal(validateSafeWebhookUrl("https://hooks.example.com/notify").ok, true);
  assert.equal(validateSafeWebhookUrl("").ok, true);
  assert.equal(validateSafeWebhookUrl("http://hooks.example.com/notify").ok, false);
  assert.equal(validateSafeWebhookUrl("https://localhost/hook").ok, false);
  assert.equal(validateSafeWebhookUrl("https://127.0.0.1/hook").ok, false);
  assert.equal(validateSafeWebhookUrl("https://169.254.169.254/latest/meta-data").ok, false);
  assert.equal(validateSafeWebhookUrl("https://10.0.0.5/hook").ok, false);
  assert.equal(validateSafeWebhookUrl("https://172.16.0.1/hook").ok, false);
  assert.equal(validateSafeWebhookUrl("https://192.168.1.10/hook").ok, false);
  assert.equal(validateSafeWebhookUrl("https://[::1]/hook").ok, false);
  assert.equal(validateSafeWebhookUrl("https://user:pass@hooks.example.com/hook").ok, false);
});

test("WO-3.7: buildPublicPushChannelStatus never exposes secrets or raw webhook_url", () => {
  const status = buildPublicPushChannelStatus({
    ntfy_topic: "secret-topic-name",
    telegram_bot_token_enc: "v2:k1:aa:bb",
    telegram_chat_id: "123456",
    webhook_url: "https://hooks.example.com/secret-path-token",
  });
  const serialized = JSON.stringify(status);
  assert.ok(!serialized.includes("secret-topic-name"));
  assert.ok(!serialized.includes("v2:k1:aa:bb"));
  assert.ok(!serialized.includes("123456"));
  assert.ok(!serialized.includes("secret-path-token"));
  assert.equal(status.has_ntfy, true);
  assert.equal(status.has_telegram, true);
  assert.equal(status.telegram_token_encrypted, true);
  assert.equal(status.has_webhook, true);
  assert.equal(status.webhook_host_masked, "https://hooks.example.com");
});
