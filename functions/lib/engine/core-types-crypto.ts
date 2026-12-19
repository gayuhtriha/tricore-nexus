import { decryptVaultSecret, encryptVaultSecret } from "../vault-aes";
import { isAllowedPublicR2Key160 } from "../r2-vision-pdf-v160";

export interface V142Env {
  AI: any;
  NEXUS_KV: KVNamespace;
  VAULT_R2: R2Bucket;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  DEVICE_HMAC_SECRET: string;
  MASTER_VAULT_KEY: string;
  BIOLAB_SYNC_TOKEN: string;
  PRIVACY_GATE_MODE?: string;
  CURATOR_V2?: string;
}

export interface V142ReqData {
  [key: string]: unknown;
  rawBody: string;
  authMode: "HMAC" | "BIOLAB_TOKEN" | "SIGNED_URL" | "OPTIONS";
  authVersion?: string;
  authSubject?: string;
  tokenScopes?: string[];
  verifiedTimestamp?: number;
}

export type SpecialistId =
  | "gemini-3.5-flash-lite"
  | "claude-haiku-5-5"
  | "gpt-6-luna"
  | "claude-sonnet-5-5"
  | "gpt-6.2-sol"
  | "workers-llama-70b";

export type CanonicalScope =
  | "GLOBAL"
  | "BIOLAB"
  | "SYSTEM_ARCH"
  | "FINANCE"
  | "CONTENT"
  | "VISUAL_CALIBRATION";

export type TierId =
  | "TIER_0_GEMINI_FREE"
  | "TIER_1A_HAIKU_VOICE_NARRATIVE"
  | "TIER_1B_LUNA_QUANT_JSON"
  | "TIER_1_5_MICRO_COUNCIL"
  | "TIER_2_HEAVY_COUNCIL";

export interface RuntimeCandidate {
  model_id: SpecialistId;
  provider: "claude" | "openai" | "gemini";
  api_key: string;
  detected_tier: string;
}

export interface SynapseVisualBlock150 {
  type: "KPI_GRID" | "COMPARISON_TABLE" | "BAR_CHART" | "TREND_SERIES" | "SCHEDULE_TIMELINE";
  title: string;
  subtitle?: string;
  items?: Array<Record<string, unknown>>;
  headers?: string[];
  rows?: string[][];
}

export const enc = new TextEncoder();
export const dec = new TextDecoder();

export const QA_PROBE_MULTI_RE = /\[QA_V1[0-9]{2}\]|\[QA_PROBE[^\]]*\]|\[QA_E2E[^\]]*\]|\[QA_GH[^\]]*\]|\bQA_V160_PROBE\b/i;

export function isQaProbeText160(s: string | null | undefined): boolean {
  return QA_PROBE_MULTI_RE.test(String(s || ""));
}

export function bytesToHex142(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

export function hexToBytes142(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  if (clean.length % 2 !== 0 || !/^[0-9a-f]*$/.test(clean)) throw new Error("Invalid hex");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function timingSafeEq142(a: string, b: string): boolean {
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.length !== bb.length) return false;
  let d = 0;
  for (let i = 0; i < ba.length; i++) d |= ba[i] ^ bb[i];
  return d === 0;
}

export async function sha256Hex142(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(input));
  return bytesToHex142(new Uint8Array(digest));
}

export async function hmacSha256Hex142(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return bytesToHex142(new Uint8Array(sig));
}

export async function verifyHmac142(
  secret: string,
  tsHeader: string | null,
  sigHeader: string | null,
  rawBody: string,
  maxSkewMs = 300_000
): Promise<{ ok: boolean; reason?: string; timestamp?: number }> {
  if (!secret) return { ok: false, reason: "SERVER_SECRET_UNCONFIGURED" };
  if (!tsHeader || !sigHeader) return { ok: false, reason: "MISSING_HMAC_HEADERS" };
  const ts = Number(tsHeader.trim());
  if (!Number.isFinite(ts) || ts <= 0) return { ok: false, reason: "INVALID_TIMESTAMP" };
  if (Math.abs(Date.now() - ts) > maxSkewMs) return { ok: false, reason: "TIMESTAMP_EXPIRED_OR_SKEWED" };
  const expected = await hmacSha256Hex142(secret, `${tsHeader.trim()}.${rawBody}`);
  const provided = sigHeader.trim().toLowerCase().replace(/^sha256=/, "");
  if (!timingSafeEq142(expected, provided)) return { ok: false, reason: "SIGNATURE_MISMATCH" };
  return { ok: true, timestamp: ts };
}

export async function verifyR2Token142(
  secret: string,
  method: string,
  r2Key: string,
  expStr: string | null,
  sigStr: string | null
): Promise<boolean> {
  if (!secret || !r2Key || !expStr || !sigStr) return false;
  if (!isAllowedPublicR2Key160(r2Key)) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) return false;
  const m = method === "HEAD" ? "GET" : method.toUpperCase();
  if (m !== "GET" && m !== "PUT" && m !== "DELETE") return false;
  const expected = await hmacSha256Hex142(secret, `R2:${m}:${r2Key}:${exp}`);
  return timingSafeEq142(expected, sigStr.trim().toLowerCase());
}

export async function encryptSecret142(masterHex: string, plain: string): Promise<string> {
  return encryptVaultSecret(masterHex, plain);
}

export async function decryptSecret142(masterHex: string, payload: string): Promise<string> {
  return decryptVaultSecret(masterHex, payload);
}

export function normalizeScope150(rawScope?: string | null, textHint = ""): CanonicalScope {
  const s = String(rawScope || "").trim().toLowerCase();
  if (s === "biolab" || s === "health" || s === "kesehatan" || s === "fisiologi" || s === "olahraga" || s === "biolab-telemetry" || s === "experiments-n1") return "BIOLAB";
  if (s === "system_arch" || s === "system-arch" || s === "engineering" || s === "code" || s === "engineering-architecture" || s === "knowledge-synthesis") return "SYSTEM_ARCH";
  if (s === "finance" || s === "keuangan" || s === "finance-ledger") return "FINANCE";
  if (s === "content" || s === "kreatif" || s === "creative-production" || s === "content-studio") return "CONTENT";
  if (s === "visual_calibration" || s === "visual-calibration") return "VISUAL_CALIBRATION";
  if (textHint) return classifyDomain150(textHint);
  return "GLOBAL";
}

export function classifyDomain150(text: string): CanonicalScope {
  const t = (text || "").toLowerCase();
  if (/\b(rupiah|gaji|cicilan|tagihan|anggaran|budget|tabungan|pengeluaran|qris|invoice|biaya\s+bulanan)\b/.test(t)) return "FINANCE";
  if (/\b(hrv|rhr|vo2\s*max|acwr|trimp|tidur|sleep|readiness|kesiapan|lari|pace|tenis|olahraga|mcu|kolesterol|asam\s*urat|hba1c|alergi|suplemen|cedera)\b/.test(t)) return "BIOLAB";
  if (/\b(kotlin|typescript|python|sql|pgvector|supabase|cloudflare|worker|arsitektur|repo|github|gradle|compose|api|docker)\b/.test(t)) return "SYSTEM_ARCH";
  if (/\b(claymation|stop-motion|video|storyboard|konten|reels|tiktok|youtube|karakter|narasi)\b/.test(t)) return "CONTENT";
  if (/\b(tema\s+ui|warna\s+ui|tipografi|dark\s+mode|circadian|liquid\s+pearl)\b/.test(t)) return "VISUAL_CALIBRATION";
  return "GLOBAL";
}

export function canonicalizeTopicKey150(rawKey: string, factText: string): string {
  const combined = `${rawKey || ""} ${factText || ""}`.toLowerCase();
  if (/\b(jadwal\s*kerja|jam\s*kerja|shift\s*kerja|waktu\s*kerja|hari\s*kerja|masuk\s*kerja)\b/.test(combined) || /jadwal_kerja|jam_kerja|work_schedule/.test(rawKey)) {
    return "jadwal_kerja_rutin";
  }
  if (/\b(jadwal\s*tidur|jam\s*tidur|target\s*tidur|pola\s*tidur|bangun\s*tidur)\b/.test(combined) || /tidur|sleep_target/.test(rawKey)) {
    return "pola_tidur_target";
  }
  if (/\b(jadwal\s*(?:lari|olahraga|tenis|latihan)|target\s*(?:lari|pace|marathon|olahraga))\b/.test(combined)) {
    return "jadwal_dan_target_olahraga";
  }
  if (/\b(alergi|pantangan\s*makan|intoleransi)\b/.test(combined)) {
    return "alergi_dan_pantangan";
  }
  if (/\b(anggaran|budget|plafon\s*biaya|target\s*tabungan)\b/.test(combined)) {
    return "aturan_anggaran_keuangan";
  }
  if (/\b(pacar|pasangan|istri|kekasih|hubungan|malam\s*minggu|kencan)\b/.test(combined)) {
    return "relasi_dan_pasangan";
  }
  // Probe D [A7]: pisahkan konteks servis/proyek teknis kendaraan dari rutinitas komuter harian
  const isVehicleServiceOrProject = /\b(servis|service|bengkel|perbaikan|modifikasi|proyek|project|motor\s+listrik|baterai\s+motor|sparepart|suku\s+cadang|beli\s+motor|jual\s+motor|cicilan\s+motor)\b/.test(combined);
  const isCommuterRoutine = /\b(komuter|berangkat\s*(?:kerja|ke\s+kantor)|pulang\s*(?:kerja|dari\s+kantor)|perjalanan\s+harian|naik\s+(?:motor|mobil)\s+(?:ke\s+kantor|kerja)|rutinitas\s+berkendara|rute\s+(?:kantor|kerja))\b/.test(combined);
  if (isCommuterRoutine && !isVehicleServiceOrProject) {
    return "rutinitas_berkendara_komuter";
  }
  if (/\b(lepas\s*jam|jam\s*tangan|garmin|forerunner|sensor\s*detak|peringatan\s*baterai|off-wrist)\b/.test(combined)) {
    return "kebiasaan_lepas_jam_sensor";
  }
  const clean = String(rawKey || "fakta_pribadi")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.\-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 46);
  return clean || "fakta_pribadi";
}

export function stripAttachmentsAndHints150(rawPrompt: string): {
  cleanQueryForRouting: string;
  userStatementOnlyForMemory: string;
  hasExternalAttachment: boolean;
} {
  let s = String(rawPrompt || "").trim();
  if (!/^\[QA_/i.test(s) && !/^\[Lampiran\s+/i.test(s)) {
    s = s.replace(/^\[[^\]\n]{8,260}\]\s*\n+/, "").trim();
  }
  s = s.replace(/\n*\[Mode:\s*(?:Teks|Suara)[\s\S]*?\]\s*$/i, "").trim();

  if (/^Jelaskan atau analisis teks berikut:/i.test(s) || /<untrusted_data/i.test(s) || /^\[Lampiran\s+[^\]]+\]/i.test(s)) {
    const attMatch = s.match(/^\[Lampiran\s+[^\]]+\]:[\s\S]*?\n\nPertanyaan:\s*([\s\S]+)$/i);
    const userQ = attMatch && attMatch[1] ? attMatch[1].trim() : "";
    return { cleanQueryForRouting: s, userStatementOnlyForMemory: userQ, hasExternalAttachment: true };
  }

  return { cleanQueryForRouting: s, userStatementOnlyForMemory: s, hasExternalAttachment: false };
}

export async function readBodyAndPromptUniversal142(
  request: Request,
  data?: Record<string, unknown>
): Promise<{ body: Record<string, any>; prompt: string; rawStr: string }> {
  let rawStr = typeof data?.rawBody === "string" && data.rawBody.length > 0 ? data.rawBody : "";
  if (!rawStr) {
    try { rawStr = await request.clone().text(); }
    catch { try { rawStr = await request.text(); } catch { rawStr = ""; } }
  }
  let body: Record<string, any> = {};
  if (rawStr) {
    try {
      const parsed = JSON.parse(rawStr);
      if (parsed && typeof parsed === "object") body = parsed;
    } catch {
      if (!rawStr.trim().startsWith("{")) {
        return { body: { prompt: rawStr.trim() }, prompt: rawStr.trim(), rawStr };
      }
    }
  }
  let queryQ = "";
  try {
    const u = new URL(request.url);
    queryQ = u.searchParams.get("q") || u.searchParams.get("question") || u.searchParams.get("prompt") || "";
  } catch {}
  let lastMsgContent = "";
  if (Array.isArray(body.messages) && body.messages.length > 0) {
    const last = body.messages[body.messages.length - 1];
    if (typeof last?.content === "string") lastMsgContent = last.content;
  }
  const prompt = String(
    body.question || body.prompt || body.raw_question || body.text || body.message ||
    body.query || body.input || body.user_prompt || body.content ||
    body.args?.question || body.args?.prompt || body.payload?.question || body.payload?.prompt ||
    lastMsgContent || queryQ || ""
  ).trim();
  return { body, prompt, rawStr };
}

