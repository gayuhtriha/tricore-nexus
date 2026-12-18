export interface SwallowedErrorMeta {
  [key: string]: unknown;
}

const SECRET_VALUE_RE = /(Bearer\s+|sk-[a-zA-Z0-9_-]{8,}|ghp_[a-zA-Z0-9]{10,}|github_pat_[a-zA-Z0-9_]{10,}|cfut_[a-zA-Z0-9_]{10,}|sb_secret_[a-zA-Z0-9_]{10,}|eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,})/gi;

function safeErrorMessage(err: unknown): string {
  const raw =
    err instanceof Error
      ? `${err.name}: ${err.message}`
      : typeof err === "string"
        ? err
        : String(err);
  return raw.replace(SECRET_VALUE_RE, "[REDACTED]").slice(0, 300);
}

/**
 * Structured JSON logger for intentionally non-fatal / swallowed errors (WO-1.4 / G1, A2).
 * Never throws and never emits raw secret tokens.
 */
export function logSwallowed(
  context: string,
  err: unknown,
  meta?: SwallowedErrorMeta
): void {
  try {
    const payload = {
      level: "warn",
      event: "swallowed_error",
      context,
      error: safeErrorMessage(err),
      ts: new Date().toISOString(),
      ...(meta ? { meta } : {}),
    };
    console.warn(JSON.stringify(payload));
  } catch {
    // Logging itself must never break caller execution
  }
}
