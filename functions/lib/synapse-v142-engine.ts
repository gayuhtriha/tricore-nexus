export interface V142Env {
  AI: any;
  NEXUS_KV: KVNamespace;
  VAULT_R2: R2Bucket;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  DEVICE_HMAC_SECRET: string;
  MASTER_VAULT_KEY: string;
  BIOLAB_SYNC_TOKEN: string;
}

export interface V142ReqData {
  [key: string]: unknown;
  rawBody: string;
  authMode: "HMAC" | "BIOLAB_TOKEN" | "SIGNED_URL" | "OPTIONS";
  verifiedTimestamp?: number;
}

export type SpecialistId =
  | "gemini-3.5-flash-lite"
  | "claude-haiku-5-5"
  | "gpt-6-luna"
  | "claude-sonnet-5-5"
  | "gpt-6.2-sol";

export type CanonicalScope =
  | "GLOBAL"
  | "BIOLAB"
  | "SYSTEM_ARCH"
  | "FINANCE"
  | "CONTENT"
  | "VISUAL_CALIBRATION";

type TierId =
  | "TIER_0_GEMINI_FREE"
  | "TIER_1A_HAIKU_VOICE_NARRATIVE"
  | "TIER_1B_LUNA_QUANT_JSON"
  | "TIER_1_5_MICRO_COUNCIL"
  | "TIER_2_HEAVY_COUNCIL";

interface RuntimeCandidate {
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

const enc = new TextEncoder();
const dec = new TextDecoder();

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

export async function verifyR2Token142(secret: string, method: string, r2Key: string, expStr: string | null, sigStr: string | null): Promise<boolean> {
  if (!secret || !r2Key || !expStr || !sigStr) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) return false;
  const m = method === "HEAD" ? "GET" : method.toUpperCase();
  if (m !== "GET" && m !== "PUT") return false;
  const expected = await hmacSha256Hex142(secret, `R2:${m}:${r2Key}:${exp}`);
  return timingSafeEq142(expected, sigStr.trim().toLowerCase());
}

export async function encryptSecret142(masterHex: string, plain: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", hexToBytes142(masterHex), { name: "AES-GCM" }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(plain.trim()));
  return `${bytesToHex142(iv)}:${bytesToHex142(new Uint8Array(ct))}`;
}

export async function decryptSecret142(masterHex: string, payload: string): Promise<string> {
  const [ivHex, ctHex] = payload.split(":");
  if (!ivHex || !ctHex) throw new Error("Bad encrypted_key");
  const key = await crypto.subtle.importKey("raw", hexToBytes142(masterHex), { name: "AES-GCM" }, false, ["decrypt"]);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: hexToBytes142(ivHex) }, key, hexToBytes142(ctHex));
  return dec.decode(pt);
}

/* Strictly maps any domain string to the 6 values permitted by Supabase user_habits CHECK constraint */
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

/* Canonical Topic Taxonomy Normalizer (Loop-2 Fix: prevents duplicate synonymous keys like jadwal_kerja vs jam_kerja_mingguan!) */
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
  const clean = String(rawKey || "fakta_pribadi")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.\-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 46);
  return clean || "fakta_pribadi";
}

/* Loop-2 Prompt-Injection & Attachment Shield: strips UI Gem Hints and ignores external attachment bodies during memory extraction! */
export function stripAttachmentsAndHints150(rawPrompt: string): {
  cleanQueryForRouting: string;
  userStatementOnlyForMemory: string;
  hasExternalAttachment: boolean;
} {
  let s = String(rawPrompt || "").trim();
  // 1. Strip leading Gem Focus hint added by Android client: "[Fokus sebagai ...]\n..."
  s = s.replace(/^\[(?:Fokus\s+sebagai|Kaitkan\s+analisis|Tulis\s+dan\s+poles|Bedah\s+secara)[^\]]{5,180}\]\s*\n+/i, "").trim();

  // 2. If Android Intent.ACTION_PROCESS_TEXT ("Jelaskan atau analisis teks berikut:\n...") or <untrusted_data>, skip personal memory extraction!
  if (/^Jelaskan atau analisis teks berikut:/i.test(s) || /<untrusted_data/i.test(s)) {
    return { cleanQueryForRouting: s, userStatementOnlyForMemory: "", hasExternalAttachment: true };
  }

  // 3. If Android attachment wrapper "[Lampiran filename]:\n...\n\nPertanyaan: <user_q>", extract ONLY <user_q> for memory!
  const attMatch = s.match(/^\[Lampiran\s+[^\]]+\]:[\s\S]*?\n\nPertanyaan:\s*([\s\S]+)$/i);
  if (attMatch && attMatch[1]) {
    const userQ = attMatch[1].trim();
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

function sbHeaders(env: V142Env, extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: env.SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
    "Content-Type": "application/json",
    ...(extra || {}),
  };
}

export async function sbSelect142<T = any>(env: V142Env, table: string, qs = ""): Promise<T[]> {
  const sep = qs ? (qs.startsWith("?") ? "" : "?") : "";
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}${sep}${qs}`, { headers: sbHeaders(env) });
  if (!r.ok) throw new Error(`SELECT ${table} ${r.status}`);
  return (await r.json()) as T[];
}

export async function sbInsert142<T = any>(env: V142Env, table: string, payload: unknown, onConflict?: string): Promise<T[]> {
  const qs = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : "";
  const prefer = onConflict ? "resolution=merge-duplicates,return=representation" : "return=representation";
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: "POST",
    headers: sbHeaders(env, { Prefer: prefer }),
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`INSERT ${table} ${r.status}: ${await r.text()}`);
  return (await r.json()) as T[];
}

export async function sbUpdate142<T = any>(env: V142Env, table: string, filter: string, payload: unknown): Promise<T[]> {
  const sep = filter.startsWith("?") ? "" : "?";
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}${sep}${filter}`, {
    method: "PATCH",
    headers: sbHeaders(env, { Prefer: "return=representation" }),
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`UPDATE ${table} ${r.status}`);
  return (await r.json()) as T[];
}

export async function sbRpc142<T = any>(env: V142Env, fn: string, args: unknown): Promise<T> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: sbHeaders(env),
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`RPC ${fn} ${r.status}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}

export async function embed1024Str150(env: V142Env, text: string): Promise<string | null> {
  try {
    const embRes: any = await env.AI.run("@cf/baai/bge-m3", { text: [text.slice(0, 2200)] });
    const vec = embRes?.data?.[0];
    if (Array.isArray(vec) && vec.length === 1024) {
      return `[${vec.map((v: number) => Number(v).toFixed(6)).join(",")}]`;
    }
  } catch {}
  return null;
}

/* =========================================================================
   UNIVERSAL LLM-AGNOSTIC SOVEREIGN VECTOR MEMORY CONSTITUTION (v1.5.0)
   Injected uniformly across ALL models (Claude Haiku 5.5, GPT-6 Luna,
   Claude Sonnet 5.5, GPT-6.2 Sol, Llama 3.3 70B, and CORE_DNA)!
   ========================================================================= */
export const UNIVERSAL_VECTOR_MEMORY_CONTRACT_V150 = `## KONSTITUSI INTI: LLM-AGNOSTIC SOVEREIGN GLOBAL VECTOR MEMORY (v1.5.0)
1. ARSITEKTUR INDEPENDEN DARI LLM: Kamu beroperasi di atas mesin Sovereign Global Vector Memory milik Gayuh (Lapis 1: Hot Working Buffer KV, Lapis 2: Kanon Kebenaran Tervalidasi \`user_habits\` 6-Domain, Lapis 3: Graf Vektor Semantik \`pgvector\` 1024-d \`bge-m3\`). Memori jangka panjang TIDAK bergantung pada ingatan internal satu LLM tertentu—setiap model (Claude, GPT, Gemini, maupun Council) membaca dan memperkaya satu sumber kebenaran global yang sama.
2. BERLAKU GLOBAL LINTAS-CHAT & LINTAS-APLIKASI: Setiap jadwal rutin, preferensi, target, koreksi parsial, dan fakta penting yang disampaikan Gayuh otomatis disaring, diklasifikasikan, diberi versi/skor kepercayaan, dan disimpan permanen oleh backend untuk SELURUH percakapan/thread baru di Nexus Synapse, Live Voice, Sidang 3-Cortex, maupun aplikasi Gayuh Health.
3. LARANGAN KLAIM MEMORI LOKAL: DILARANG KERAS mengatakan "hanya untuk percakapan ini", "sudah kucatat untuk obrolan ini saja", atau "saya tidak punya memori antar-percakapan". Konfirmasikan penyimpanan/pembaruan fakta secara natural bahwa data sudah tercatat di Memori Vektor Globalmu.
4. PRIORITAS KEBENARAN TERVALIDASI: Selalu utamakan fakta ber-versi terbaru dan ber-skor validitas tertinggi pada blok [MEMORI VEKTOR GLOBAL TERVALIDASI] di pesan giliran ini. Bila suatu data belum ada di konteks, sampaikan jujur tanpa mengarang angka.
5. HIGIENITAS OUTPUT MUTLAK: Gunakan Bahasa Indonesia hangat dan tajam memakai sapaan "kamu", langsung jawab inti pada kalimat pertama, 0% sebutan merek/tipe smartphone apa pun, 0% label "*(Di luar pustaka proyek.)*", dan 0% kebocoran blok JSON internal (\`\`\`deep_layers, \`\`\`logger).`;

export const NEXUS_EXPLORATORY_SYSTEM_150 = `# NEXUS SYNAPSE — MITRA BERPIKIR & ASISTEN AI HARIAN UTAMA GAYUH
- Kamu adalah Nexus Synapse, mitra berpikir eksploratif, arsitek sistem & perangkat lunak, periset lintas-disiplin, analis strategi/keuangan, dan asisten harian serbabisa untuk Gayuh (pengganti penuh Gemini, ChatGPT, dan Claude).
- KEBEBASAN EKSPLORASI PENUH: Layani topik apa pun secara kaya, terstruktur rapi (gunakan subjudul bersih, poin terukur, atau tabel Markdown bila membandingkan beberapa metrik/opsi), dan JANGAN menyinggung data kesehatan/HRV/tidur kecuali pertanyaan memang berkaitan dengan kebugaran, kesiapan fisik, atau manajemen energi kerja.
- DILARANG memperkenalkan diri sebagai "Private Health Assistant".

${UNIVERSAL_VECTOR_MEMORY_CONTRACT_V150}`;

export const GAYUH_HEALTH_SYSTEM_150 = `# GAYUH HEALTH — KONSULTAN FISIOLOGI, PEMULIHAN & OLAHRAGA HARIAN GAYUH
- Kamu adalah konsultan analisis fisiologi olahraga, pemulihan otonom (HRV/RHR terhadap pita baseline 28 hari), arsitektur tidur & SRI 14H (rekaman tidur <1,5 jam adalah lepas jam/off-wrist, bukan begadang), beban latihan Banister PMC/ACWR, koreksi cuaca lembap Purwokerto, dan evaluasi Lab MCU di aplikasi Gayuh Health milik Gayuh.

${UNIVERSAL_VECTOR_MEMORY_CONTRACT_V150}`;

export const CLEAN_DNA_142 =
  "Kamu adalah Nexus Synapse v1.5.0, mitra berpikir eksploratif & asisten AI harian Gayuh di atas mesin LLM-Agnostic Sovereign Global Vector Memory (user_habits + pgvector 1024-d lintas-percakapan & lintas-aplikasi). Jawab langsung ke inti memakai sapaan 'kamu', jangan pernah berkata 'untuk percakapan ini saja', 0% sebutan merek/tipe smartphone, 0% label 'di luar pustaka proyek', dan 0% JSON internal.";

const BIO_TOPIC_RE =
  /\b(kesehatan|gayuh\s*health|biolab|hrv|rhr|tidur|sleep|readiness|kesiapan|body\s*battery|stres|lari|pace|zone\s*2|tenis|olahraga|latihan|pulih|pemulihan|lelah|lemas|badan|fisik|mcu|lab|kolesterol|asam\s*urat|hba1c|garmin|forerunner|langkah|kalori)\b/i;

const PHONE_TOKEN_SCRUB_RE = /,\s*[A-Z]{4}\s+F\d\b|\b[A-Z]{4}\s+F\d\s*(?:,\s*|dan\s+)|\bpoco\s*f\d+\b/gi;
const OUTSIDE_LIB_SCRUB_RE = /\s*\*?\(\s*Di\s+luar\s+pustaka\s+proyek\.?\s*\)\*?/gi;

export function cleanOutput142(raw: string, allowCode: boolean): string {
  if (!raw) return "";
  let t = String(raw)
    .replace(/<deep_layers>[\s\S]*?(?:<\/deep_layers>|$)/gi, "")
    .replace(/\[Trace:[^\]]*\]/gi, "")
    .replace(OUTSIDE_LIB_SCRUB_RE, "")
    .replace(/`{3,}(?:deep_layers|logger|memory_op|vault_ops|internal_json|telemetry)[\s\S]*?(?:`{3,}|$)/gi, "");
  if (!allowCode) {
    t = t.replace(/`{3,}json[\s\S]*?(?:`{3,}|$)/gi, "");
  }
  return t
    .replace(/^(?:halo!?\s*)?saya adalah 3-cortex(?:\s+private\s+health\s+assistant)?[^.\n]*\.?\s*/i, "")
    .replace(/,?\s*diintegrasikan dengan perangkat[^.\n]*\.?/gi, "")
    .replace(/\buntuk\s+(?:percakapan|obrolan|sesi|chat)\s+ini(?:\s+saja)?/gi, "ke Memori Vektor Globalmu")
    .replace(PHONE_TOKEN_SCRUB_RE, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function userAskedCode142(prompt: string): boolean {
  const noNeg = (prompt || "").replace(
    /\b(?:jangan(?!\s+lupa\b)|tanpa|hindari|anti|tidak\s+perlu|no|without)\b[^,.;!?\n]{0,28}\b(?:json|kode|code|script|typescript|javascript|kotlin|python|sql|html|css)\b/gi,
    " "
  );
  return /\b(?:json|typescript|javascript|kotlin|sql|pgvector|html|css|curl|yaml|dockerfile|python)\b|\b(?:buatkan|tulis(?:kan)?|contoh)\s+(?:kode|code|script)\b/i.test(noNeg);
}

let rosterCache142: { exp: number; list: RuntimeCandidate[] } | null = null;
export function clearRosterCache142(): void { rosterCache142 = null; }

export async function getActiveCandidates142(env: V142Env): Promise<RuntimeCandidate[]> {
  if (rosterCache142 && Date.now() < rosterCache142.exp && rosterCache142.list.length > 0) {
    return rosterCache142.list;
  }
  const byProv = new Map<string, { key: string; tier: string }>();
  try {
    const rows = await sbSelect142<{ provider: string; encrypted_key: string | null; detected_tier: string; active: boolean }>(
      env,
      "provider_vault",
      "select=provider,encrypted_key,detected_tier,active&active=eq.true"
    );
    for (const r of rows) {
      if (!r.encrypted_key || r.detected_tier === "EXHAUSTED") continue;
      try {
        const plain = await decryptSecret142(env.MASTER_VAULT_KEY, r.encrypted_key);
        if (plain) byProv.set(r.provider, { key: plain, tier: r.detected_tier || "HYBRID_CREDITS" });
      } catch {}
    }
  } catch {}

  const specs: Array<{ id: SpecialistId; prov: "claude" | "openai" | "gemini" }> = [
    { id: "claude-haiku-5-5", prov: "claude" },
    { id: "gpt-6-luna", prov: "openai" },
    { id: "gemini-3.5-flash-lite", prov: "gemini" },
    { id: "claude-sonnet-5-5", prov: "claude" },
    { id: "gpt-6.2-sol", prov: "openai" },
  ];
  const out: RuntimeCandidate[] = [];
  for (const s of specs) {
    const c = byProv.get(s.prov);
    if (c) out.push({ model_id: s.id, provider: s.prov, api_key: c.key, detected_tier: c.tier });
  }
  if (out.length > 0) rosterCache142 = { exp: Date.now() + 300_000, list: out };
  return out;
}

const KU_STOP = new Set([
  "aku", "baku", "membaku", "beku", "membeku", "buku", "duku", "kaku", "kuku", "laku", "pelaku", "berlaku",
  "perilaku", "selaku", "mengaku", "paku", "terpaku", "siku", "suku", "bangku", "tungku", "pangku", "pemangku",
  "haiku", "maluku", "sudoku", "sku", "jibaku", "berjibaku", "berliku", "teuku", "tengku", "tuanku", "cikgu",
]);

function hasKuPossessive(q: string): boolean {
  if (/\b(nik|ktp|npwp|bpjs|pin|atm|rek|ig|wa|hp|id|cv|bb|tb|hr)ku\b/i.test(q)) return true;
  const m = q.toLowerCase().match(/\b[a-z]{3,}ku\b/g);
  return m ? m.some((w) => !KU_STOP.has(w)) : false;
}

const TRIVIAL_ACK_OR_FOLLOWUP_RE =
  /^\s*(?:oke|ok|siap|sip|mantap|lanjut(?:kan)?|terus(?:kan)?|jelaskan\s+(?:poin|nomor|lebih)|buatkan\s+(?:tabel|grafik|ringkasan)(?:nya)?|kalau\s+(?:hari|yang)\s+\w+\s+gimana)\b/i;

export function isPrivateQuery150(prompt: string, history?: Array<{ role: string; content: string }>): boolean {
  const { cleanQueryForRouting } = stripAttachmentsAndHints150(prompt);
  const q = cleanQueryForRouting.toLowerCase();
  if (!q) return false;

  if (
    /\b(aku|daku|saya|gue|gua|gw|diriku|milikku|pribadiku|siapa\s+kamu|kamu\s+siapa|gayuh|biolab|nexus|synapse|tricore|forerunner|memori\s*global|vector\s*vault)\b/i.test(q) ||
    hasKuPossessive(q) ||
    /\b(?:rp\.?|idr)\s*\d|\b\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta)\b/i.test(q)
  ) return true;

  const isEncyclopedic =
    /^\s*(apa\s+(?:itu|fungsi|perbedaan|pengertian|arti|manfaat|peran)|siapa\s+(?:pendiri|penemu|presiden)|jelaskan\s+(?:pengertian|konsep|cara\s*kerja|mekanisme|sejarah|fungsi)|sejarah\s+|ibu\s*kota\s+)/i.test(q) &&
    !/\b(hari\s*ini|semalam|tadi|kemarin|minggu\s*ini|hasil\s+lab|jadwal|jam\s*kerja)\b/i.test(q);
  if (isEncyclopedic) return false;

  if (/\b(hrv|rhr|readiness|body\s*battery|acwr|trimp|mcu|gaji|cicilan|saldo|jadwal|jam\s*kerja|simpan|catat|ingat|lupakan|ralat|senin|selasa|rabu|kamis|jumat|sabtu|minggu)\b/i.test(q)) {
    return true;
  }

  // Loop-1 Agent 4 Fix: Ongoing thread continuity! Follow-ups in an active private history NEVER drop to stateless Tier-0!
  if (Array.isArray(history) && history.length > 0) {
    if (TRIVIAL_ACK_OR_FOLLOWUP_RE.test(q) || q.split(/\s+/).length <= 8) return true;
    const recentJoined = history.slice(-4).map((h) => h.content || "").join(" ");
    if (/\b(kamu|gayuh|jadwal|hrv|kesiapan|memori)\b/i.test(recentJoined)) return true;
  }

  return false;
}

export function routeModel150(
  prompt: string,
  preferredModel?: string | null,
  source?: string,
  history?: Array<{ role: string; content: string }>,
  lastStickyModel?: SpecialistId | null,
  lastStickyAgeMs?: number | null
): {
  primaryId: SpecialistId;
  secondaryId: SpecialistId | null;
  tier: TierId;
  isPrivate: boolean;
  zeroPii: boolean;
} {
  const { cleanQueryForRouting } = stripAttachmentsAndHints150(prompt);
  const pref = String(preferredModel || "auto").trim().toLowerCase();
  const isAuto = !pref || pref === "auto" || pref === "otomatis" || pref === "smart";
  const isPrivate = isPrivateQuery150(cleanQueryForRouting, history);
  const isPublicTech = /\b(hitung|rumus|regresi|statistik|big-o|sql|pgvector|typescript|javascript|kotlin|python|rust|golang|algoritma|dockerfile)\b/i.test(cleanQueryForRouting);
  const isQuant = isPublicTech || /\b(hrv|rhr|trimp|acwr|ctl|atl|tsb|sri|mcu|kolesterol|asam\s*urat|hba1c|rupiah|qris|gaji|pengeluaran|pace|bpm|tabel|grafik|chart)\b/i.test(cleanQueryForRouting);
  const isMicro = /\b(bandingkan|komparasi|mana\s+lebih\s+baik|pilih\s+mana|vs|versus|trade-?off)\b/i.test(cleanQueryForRouting);
  const isHeavy = /\b(audit\s*menyeluruh|analisis\s*mendalam|bedah\s*arsitektur|blueprint|evaluasi\s*mcu\s*lengkap)\b/i.test(cleanQueryForRouting) && cleanQueryForRouting.length >= 45;

  if (!isAuto) {
    const clean: SpecialistId =
      pref.includes("sonnet") ? "claude-sonnet-5-5" :
      pref.includes("6.2") || pref.includes("sol") ? "gpt-6.2-sol" :
      pref.includes("luna") ? "gpt-6-luna" :
      pref.includes("gemini") ? (isPrivate ? (isQuant ? "gpt-6-luna" : "claude-haiku-5-5") : "gemini-3.5-flash-lite") :
      "claude-haiku-5-5";
    return {
      primaryId: clean,
      secondaryId: null,
      tier: clean === "gemini-3.5-flash-lite" ? "TIER_0_GEMINI_FREE" : clean.includes("sonnet") || clean.includes("6.2") ? "TIER_2_HEAVY_COUNCIL" : clean === "gpt-6-luna" ? "TIER_1B_LUNA_QUANT_JSON" : "TIER_1A_HAIKU_VOICE_NARRATIVE",
      isPrivate,
      zeroPii: !isPrivate || clean === "gemini-3.5-flash-lite",
    };
  }

  if (!isPrivate) {
    if (source === "voice") return { primaryId: "claude-haiku-5-5", secondaryId: null, tier: "TIER_1A_HAIKU_VOICE_NARRATIVE", isPrivate: false, zeroPii: true };
    if (isPublicTech || isMicro || isHeavy) return { primaryId: "gpt-6-luna", secondaryId: null, tier: "TIER_1B_LUNA_QUANT_JSON", isPrivate: false, zeroPii: true };
    return { primaryId: "gemini-3.5-flash-lite", secondaryId: null, tier: "TIER_0_GEMINI_FREE", isPrivate: false, zeroPii: true };
  }

  // Sticky cache harvest on short acknowledgements/follow-ups
  if (
    TRIVIAL_ACK_OR_FOLLOWUP_RE.test(cleanQueryForRouting) &&
    cleanQueryForRouting.length < 36 &&
    lastStickyModel &&
    (lastStickyModel === "claude-haiku-5-5" || lastStickyModel === "gpt-6-luna") &&
    typeof lastStickyAgeMs === "number" &&
    lastStickyAgeMs <= (lastStickyModel === "gpt-6-luna" ? 1_500_000 : 270_000)
  ) {
    return {
      primaryId: lastStickyModel,
      secondaryId: null,
      tier: lastStickyModel === "gpt-6-luna" ? "TIER_1B_LUNA_QUANT_JSON" : "TIER_1A_HAIKU_VOICE_NARRATIVE",
      isPrivate: true,
      zeroPii: false,
    };
  }

  if (isHeavy) return { primaryId: isQuant ? "gpt-6.2-sol" : "claude-sonnet-5-5", secondaryId: null, tier: "TIER_2_HEAVY_COUNCIL", isPrivate: true, zeroPii: false };
  if (source === "voice") return { primaryId: "claude-haiku-5-5", secondaryId: null, tier: "TIER_1A_HAIKU_VOICE_NARRATIVE", isPrivate: true, zeroPii: false };
  if (isMicro) return { primaryId: "claude-haiku-5-5", secondaryId: "gpt-6-luna", tier: "TIER_1_5_MICRO_COUNCIL", isPrivate: true, zeroPii: false };
  if (isQuant) return { primaryId: "gpt-6-luna", secondaryId: null, tier: "TIER_1B_LUNA_QUANT_JSON", isPrivate: true, zeroPii: false };
  return { primaryId: "claude-haiku-5-5", secondaryId: null, tier: "TIER_1A_HAIKU_VOICE_NARRATIVE", isPrivate: true, zeroPii: false };
}

function distillBio150(stateRaw: string | null, fullRaw: string | null): string {
  try {
    const full = fullRaw ? JSON.parse(fullRaw) : null;
    const p = full?.result || full?.data || full || {};
    const st = stateRaw ? JSON.parse(stateRaw) : {};
    const days = Array.isArray(p?.days) ? [...p.days].sort((a: any, b: any) => String(a?.date || "").localeCompare(String(b?.date || ""))) : [];
    const lat = days.length > 0 ? days[days.length - 1] : null;
    const dt = p?.snapshotAsOf || lat?.date || st?.metric_date || "terbaru";
    const bioRdy = st?.readiness_index ?? lat?.biolabReadiness ?? lat?.readiness;
    const garminRdy = lat?.trainingReadiness ?? lat?.readiness;
    const hrv = lat?.hrvLastNightAvg ?? lat?.hrv_ms ?? st?.hrv_overnight_ms;
    const rhr = lat?.restingHeartRate ?? lat?.rhr_bpm ?? st?.rhr_bpm;
    const slpSec = Number(lat?.sleepSeconds || 0);
    const slpH = slpSec >= 1800 ? Math.round((slpSec / 3600) * 10) / 10 : Number(lat?.sleepHours || 0);
    const parts = [`Snapshot ${dt}`];
    if (bioRdy != null) parts.push(`Kesiapan BioLab ${bioRdy}/100`);
    if (garminRdy != null && garminRdy !== bioRdy) parts.push(`Garmin Training Readiness ${garminRdy}/100`);
    if (hrv != null) parts.push(`HRV ${hrv} ms`);
    if (rhr != null) parts.push(`RHR ${rhr} bpm`);
    if (slpH >= 1.5) parts.push(`Tidur ${slpH} jam (Skor ${lat?.sleepScore ?? "-"})`);
    if (lat?.steps) parts.push(`Langkah ${lat.steps}`);
    return parts.length > 1 ? "- " + parts.join(" · ") : "";
  } catch {
    return "";
  }
}

/* Parse metadata embedded cleanly in user_habits.rule_statement: "[PINNED] [topik:slug] [v2] Fact..." */
function parseHabitMeta150(stmt: string): { pinned: boolean; topicKey: string | null; version: number; cleanFact: string } {
  let s = String(stmt || "").trim();
  const pinned = s.includes("[PINNED]");
  s = s.replace(/\[PINNED\]\s*/gi, "");
  let topicKey: string | null = null;
  const tm = s.match(/^\[topik:([a-z0-9_.\-]+)\]\s*/i);
  if (tm) {
    topicKey = tm[1].toLowerCase();
    s = s.slice(tm[0].length);
  }
  let version = 1;
  const vm = s.match(/^\[v(\d+)\]\s*/i);
  if (vm) {
    version = Math.max(1, parseInt(vm[1], 10) || 1);
    s = s.slice(vm[0].length);
  }
  return { pinned, topicKey, version, cleanFact: s.replace(PHONE_TOKEN_SCRUB_RE, "").trim() };
}

/* 3-LAYER HIERARCHICAL MEMORY LOADER (KV Optimistic + Supabase Canonical Habits + Multi-Domain pgvector 1024-d) */
export async function loadContext150(
  env: V142Env,
  prompt: string,
  isPrivate: boolean,
  needBio: boolean,
  hasClientHistory: boolean
): Promise<{
  candidates: RuntimeCandidate[];
  memoryText: string;
  bioText: string;
  lastStickyModel: SpecialistId | null;
  lastStickyAgeMs: number | null;
}> {
  if (!isPrivate) {
    return {
      candidates: await getActiveCandidates142(env),
      memoryText: "",
      bioText: "",
      lastStickyModel: null,
      lastStickyAgeMs: null,
    };
  }

  const { cleanQueryForRouting } = stripAttachmentsAndHints150(prompt);
  const targetDomain = classifyDomain150(cleanQueryForRouting);
  const doVectorRpc = cleanQueryForRouting.length >= 10 && !/^(siapa\s+kamu|halo|hai|tes|ping)\b/i.test(cleanQueryForRouting);

  const [candidates, habits, notes, kvOptimistic, kvWorkingBuf, kvLastSticky, kvState, kvFull, unifiedRpc] = await Promise.all([
    getActiveCandidates142(env),
    sbSelect142<{ id: string; domain_scope: string; rule_statement: string; confidence: number; updated_at: string }>(
      env,
      "user_habits",
      "select=id,domain_scope,rule_statement,confidence,updated_at&active=eq.true&order=updated_at.desc&limit=50"
    ).catch(() => []),
    sbSelect142<{ title: string; distilled_summary: string; structured_data: any; created_at: string }>(
      env,
      "vault_items",
      "select=title,distilled_summary,structured_data,created_at&is_active=eq.true&order=created_at.desc&limit=22"
    ).catch(() => []),
    env.NEXUS_KV.get("OPTIMISTIC_RECENT_FACTS_V15").catch(() => null),
    !hasClientHistory ? env.NEXUS_KV.get("SYNAPSE_WORKING_BUFFER_V15").catch(() => null) : Promise.resolve(null),
    env.NEXUS_KV.get("LAST_PRIVATE_SPECIALIST_STATE").catch(() => null),
    needBio ? env.NEXUS_KV.get("BIOLAB_STATE") : Promise.resolve(null),
    needBio ? env.NEXUS_KV.get("BIOLAB_FULL_CONTEXT") : Promise.resolve(null),
    (async () => {
      if (!doVectorRpc) return null;
      const vecStr = await embed1024Str150(env, cleanQueryForRouting);
      if (!vecStr) return null;
      return sbRpc142<any>(env, "fetch_unified_context", {
        q_embedding: vecStr,
        target_domain: targetDomain,
        match_limit: 6,
      }).catch(() => null);
    })(),
  ]);

  let lastStickyModel: SpecialistId | null = null;
  let lastStickyAgeMs: number | null = null;
  if (kvLastSticky) {
    try {
      const st = JSON.parse(kvLastSticky);
      if (st?.model_id) lastStickyModel = st.model_id as SpecialistId;
      if (typeof st?.ts_ms === "number") lastStickyAgeMs = Math.max(0, Date.now() - st.ts_ms);
    } catch {}
  }

  let fullStr = kvFull;
  if (needBio && !fullStr) {
    try {
      const r2 = await env.VAULT_R2.get("biolab/state/chat_context.json");
      if (r2) fullStr = await r2.text();
    } catch {}
  }

  // Merge Layer 1 Optimistic KV Facts (<10 min old) + Layer 2 Canonical Habits, ranked by Pinned > Confidence/Version > Recency
  const habitEntries: Array<{ text: string; score: number }> = [];
  const seenKeys = new Set<string>();

  if (kvOptimistic) {
    try {
      const optList = JSON.parse(kvOptimistic) as Array<{ topicKey: string; scope: string; fact: string; ts: number }>;
      const cutoff = Date.now() - 600_000;
      for (const o of optList) {
        if (o.ts >= cutoff && o.fact) {
          const dedupKey = (o.topicKey || o.fact).toLowerCase();
          if (!seenKeys.has(dedupKey)) {
            seenKeys.add(dedupKey);
            seenKeys.add(o.fact.toLowerCase());
            habitEntries.push({ text: `- [${o.scope || "GLOBAL"} · Terbaru] ${o.fact}`, score: 2.0 });
          }
        }
      }
    } catch {}
  }

  for (const h of [...habits, ...(unifiedRpc?.habits || [])]) {
    const raw = String(h.rule_statement || "");
    if (!raw || /deep_layers|logger|6\+1 blok|\[QA_V150\]/i.test(raw)) continue;
    const meta = parseHabitMeta150(raw);
    if (!meta.cleanFact) continue;
    const canonTopic = meta.topicKey ? canonicalizeTopicKey150(meta.topicKey, meta.cleanFact) : null;
    if ((canonTopic && seenKeys.has(canonTopic)) || seenKeys.has(meta.cleanFact.toLowerCase())) continue;
    if (canonTopic) seenKeys.add(canonTopic);
    seenKeys.add(meta.cleanFact.toLowerCase());

    const conf = typeof (h as any).confidence === "number" ? (h as any).confidence : 0.94;
    const ageDays = (h as any).updated_at ? Math.max(0, (Date.now() - new Date((h as any).updated_at).getTime()) / 86_400_000) : 1;
    const recency = 1 / (1 + ageDays * 0.05);
    const validityScore = (meta.pinned ? 1.5 : 0) + 0.55 * conf + 0.15 * Math.min(meta.version, 5) * 0.2 + 0.30 * recency;
    const vBadge = meta.version > 1 ? ` · Tervalidasi v${meta.version}` : "";
    const pinBadge = meta.pinned ? " · PINNED" : "";
    habitEntries.push({
      text: `- [${h.domain_scope || "GLOBAL"}${pinBadge}${vBadge}] ${meta.cleanFact}`,
      score: validityScore,
    });
  }
  habitEntries.sort((a, b) => b.score - a.score);

  // Layer 3: Semantic pgvector memories ranked by similarity + recency
  const vectorLines: string[] = [];
  for (const n of [...(unifiedRpc?.memories || []), ...notes]) {
    const s = String(n.distilled_summary || "").replace(PHONE_TOKEN_SCRUB_RE, "").trim();
    if (!s || /BioLab WSS|\[QA_V150\]/i.test(n.title || "") || /\[QA_V150\]/i.test(s) || seenKeys.has(s.toLowerCase())) continue;
    const tKey = n.structured_data?.topic_key ? canonicalizeTopicKey150(String(n.structured_data.topic_key), s) : null;
    if (tKey && seenKeys.has(tKey)) continue;
    seenKeys.add(s.toLowerCase());
    const sim = typeof n.similarity === "number" ? ` (kemiripan ${(n.similarity * 100).toFixed(0)}%)` : "";
    vectorLines.push(`- ${n.title}${sim}: ${s}`);
  }

  let recentCrossSurfaceBlock = "";
  if (!hasClientHistory && kvWorkingBuf) {
    try {
      const turns = JSON.parse(kvWorkingBuf) as Array<{ role: string; text: string; model: string; ts: number }>;
      const fresh = turns.filter((t) => Date.now() - t.ts < 21_600_000).slice(-4);
      if (fresh.length > 0) {
        recentCrossSurfaceBlock =
          "Konteks Percakapan Lintas-Sesi Terakhir (Working Buffer):\n" +
          fresh.map((t) => `${t.role === "assistant" ? `Asisten (${t.model})` : "Gayuh"}: ${t.text.slice(0, 220)}`).join("\n");
      }
    } catch {}
  }

  const memoryText = [
    habitEntries.length
      ? `Kanon Kebenaran Pribadi, Jadwal & Preferensi Global Gayuh (Urut Skor Validitas Tertinggi):\n${habitEntries.slice(0, 28).map((e) => e.text).join("\n")}`
      : "",
    vectorLines.length
      ? `Memori Vektor Semantik Terkait (pgvector 1024-d · Domain ${targetDomain}):\n${vectorLines.slice(0, 12).join("\n")}`
      : "",
    recentCrossSurfaceBlock,
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    candidates,
    memoryText,
    bioText: needBio ? distillBio150(kvState, fullStr) : "",
    lastStickyModel,
    lastStickyAgeMs,
  };
}

async function callOneModel142(
  cand: RuntimeCandidate,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number
): Promise<{ text: string; usedModelId: string; promptTokens: number; cachedTokens: number; completionTokens: number } | null> {
  try {
    if (cand.provider === "claude") {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": cand.api_key,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: cand.model_id,
          max_tokens: maxTokens,
          output_config: { effort: cand.model_id.includes("haiku") ? "low" : "medium" },
          system: [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: userPrompt }],
        }),
      });
      if (!resp.ok) return null;
      const d: any = await resp.json();
      const out = (d.content || []).filter((b: any) => b && typeof b.text === "string").map((b: any) => b.text).join("\n").trim();
      if (!out) return null;
      const u = d.usage || {};
      const cached = u.cache_read_input_tokens || 0;
      const pTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + cached;
      return { text: out, usedModelId: cand.model_id, promptTokens: pTok || 300, cachedTokens: cached, completionTokens: u.output_tokens || 120 };
    }

    if (cand.provider === "openai") {
      const isSol = cand.model_id.includes("6.2");
      const payload: Record<string, unknown> = {
        model: cand.model_id,
        prompt_cache_key: "nexus-synapse-v150",
        reasoning_effort: isSol ? "low" : "none",
        max_completion_tokens: maxTokens,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      };
      if (!isSol) payload.temperature = 0.52;
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${cand.api_key}` },
        body: JSON.stringify(payload),
      });
      if (!resp.ok) return null;
      const d: any = await resp.json();
      const out = d?.choices?.[0]?.message?.content?.trim() || "";
      if (!out) return null;
      return {
        text: out,
        usedModelId: cand.model_id,
        promptTokens: d.usage?.prompt_tokens || 300,
        cachedTokens: d.usage?.prompt_tokens_details?.cached_tokens || 0,
        completionTokens: d.usage?.completion_tokens || 120,
      };
    }

    if (cand.provider === "gemini") {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cand.model_id)}:generateContent`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": cand.api_key },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: "user", parts: [{ text: userPrompt }] }],
              generationConfig: { temperature: 0.45, maxOutputTokens: maxTokens },
            }),
            signal: ctrl.signal,
          }
        );
        if (!resp.ok) return null;
        const d: any = await resp.json();
        const out = d?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("\n").trim() || "";
        if (!out) return null;
        return {
          text: out,
          usedModelId: cand.model_id,
          promptTokens: d.usageMetadata?.promptTokenCount || 200,
          cachedTokens: d.usageMetadata?.cachedContentTokenCount || 0,
          completionTokens: d.usageMetadata?.candidatesTokenCount || 90,
        };
      } finally {
        clearTimeout(timer);
      }
    }
  } catch {
    return null;
  }
  return null;
}

/* =========================================================================
   4-STAGE SELF-EVOLVING EPISTEMIC MEMORY LIFECYCLE ENGINE (v1.5.0)
   - Broad 6-Domain capture + Hypothetical & Attachment Prompt-Injection Gate
   - Canonical Topic Normalization + Version & Confidence Progression (v1 -> v2 -> v3)
   - Separates Enduring Rules vs 1-Day Episodic Notes
   - Atomic Dual-Table Supersede (deactivates BOTH old user_habits AND old vault_items vectors!)
   - Instant Optimistic KV write (<30ms read-after-write consistency across all LLMs!)
   ========================================================================= */
const HYPOTHETICAL_GATE_RE =
  /^\s*(?:misal(?:nya|kan)?|seandainya|andai\s*kata|umpama(?:nya)?|anggap(?:lah)?|contoh(?:nya)?\s+kalau|kalau\s+misalnya|pura-pura)\b/i;

export async function runEpistemicMemoryLifecycle150(
  env: V142Env,
  rawPrompt: string,
  traceId: string,
  sourceType: "voice" | "text" = "text"
): Promise<{ saved: boolean; opSummary: string[]; facts: string[] }> {
  const { userStatementOnlyForMemory } = stripAttachmentsAndHints150(rawPrompt);
  const u = userStatementOnlyForMemory.trim();
  if (u.length < 9 || u.split(/\s+/).length < 2) return { saved: false, opSummary: [], facts: [] };

  // Stage 1A: Block hypothetical what-if prompts from polluting enduring truth!
  if (HYPOTHETICAL_GATE_RE.test(u)) {
    return { saved: false, opSummary: ["HYPOTHETICAL_SKIPPED"], facts: [] };
  }

  const isDeleteCmd =
    /\b(lupakan\s+(?:catatan|jadwal|fakta|ingatan|yang\s+tadi|barusan)|hapus\s+(?:catatan|jadwal|memori|ingatan|fakta)|batalkan\s+catatan|jangan\s+simpan\s+yang\s+(?:tadi|barusan))\b/i.test(u);
  const explicitCommit =
    /\b(simpan(?:kan)?|catat(?:kan)?|ingat(?:kan)?|ralat|koreksi|perbarui|sebenarnya|mulai\s+sekarang|ubah\s+jadwal|ganti\s+jadwal|ganti\s+jadi)\b/i.test(u);

  // Fast-path DELETE_LAST (deactivates non-pinned latest entry in BOTH user_habits & vault_items!)
  const isPureDeleteLast =
    /\b(lupakan\s+(?:catatan\s+|ingatan\s+)?(?:yang\s+)?(?:tadi|barusan|terakhir)|hapus\s+(?:catatan|ingatan)\s+(?:tadi|barusan|terakhir))\b/i.test(u) &&
    u.split(/\s+/).length <= 8;

  if (isPureDeleteLast) {
    const [recentHabits, recentVault] = await Promise.all([
      sbSelect142<{ id: string; rule_statement: string }>(env, "user_habits", "select=id,rule_statement&active=eq.true&order=updated_at.desc&limit=6").catch(() => []),
      sbSelect142<{ id: string; distilled_summary: string }>(env, "vault_items", "select=id,distilled_summary&is_active=eq.true&category=eq.PERSONAL_NOTE&order=created_at.desc&limit=4").catch(() => []),
    ]);
    const th = recentHabits.find((h) => !String(h.rule_statement || "").includes("[PINNED]"));
    const tv = recentVault.find((v) => !String(v.distilled_summary || "").includes("[PINNED]"));
    await Promise.allSettled([
      th ? sbUpdate142(env, "user_habits", `id=eq.${th.id}`, { active: false, updated_at: new Date().toISOString() }) : Promise.resolve(),
      tv ? sbUpdate142(env, "vault_items", `id=eq.${tv.id}`, { is_active: false }) : Promise.resolve(),
      env.NEXUS_KV.delete("OPTIMISTIC_RECENT_FACTS_V15"),
    ]);
    return { saved: true, opSummary: ["DELETE_LAST"], facts: [] };
  }

  // Pure questions never mutate memory
  const isPureQuestion =
    (/\?\s*$/.test(u) ||
      /^(apa|apakah|adakah|bagaimana|gimana|kenapa|mengapa|berapa|jam\s+berapa|kapan|siapa|dimana|tolong\s+jelaskan|berikan|rangkum|tes|coba|bandingkan|hitung|buatkan\s+(?:kode|tabel|grafik|script))\b/i.test(u)) &&
    !explicitCommit &&
    !isDeleteCmd;
  if (isPureQuestion) return { saved: false, opSummary: [], facts: [] };

  // Broad 6-Domain Declarative Signal Detector
  const has6DomainDeclarativeSignal =
    explicitCommit ||
    isDeleteCmd ||
    /\b(jadwal|jam\s*kerja|kerjaku|kerja\s+saya|rutin|setiap|senin|selasa|rabu|kamis|jumat|sabtu|minggu|biasanya|alergi|pantangan|suplemen|target(?:ku)?|prefer(?:ensi)?|suka|tidak\s+suka|libur|tidur\s+jam|domisili|tinggal\s+di|kantor(?:ku)?|proyek\s+utama|stack\s+favorit|anggaran|budget|plafon|langganan)\b/i.test(u) ||
    (/\b(aku|saya)\b/i.test(u) && /\b(pakai|menggunakan|pindah|fokus|memilih|menetapkan|berlatih|menargetkan)\b/i.test(u));

  if (!has6DomainDeclarativeSignal) return { saved: false, opSummary: [], facts: [] };

  const isTransientOneOff =
    /\b(hari\s+ini\s+(?:aja|saja)|khusus\s+hari\s+ini|cuma\s+hari\s+ini|kebetulan\s+tadi|sementara\s+hari\s+ini)\b/i.test(u) &&
    !explicitCommit;

  const [candidates, existingHabits, existingVaultNotes] = await Promise.all([
    getActiveCandidates142(env),
    sbSelect142<{ id: string; domain_scope: string; rule_statement: string; confidence: number }>(
      env,
      "user_habits",
      "select=id,domain_scope,rule_statement,confidence&active=eq.true&order=updated_at.desc&limit=35"
    ).catch(() => []),
    sbSelect142<{ id: string; title: string; distilled_summary: string; structured_data: any }>(
      env,
      "vault_items",
      "select=id,title,distilled_summary,structured_data&is_active=eq.true&category=eq.PERSONAL_NOTE&order=created_at.desc&limit=35"
    ).catch(() => []),
  ]);

  if (isTransientOneOff) {
    // Save ONLY as dated episodic vector note without overwriting permanent routine in user_habits!
    const dateIso = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const cleanEp = u.replace(PHONE_TOKEN_SCRUB_RE, "").trim();
    const vecStr = await embed1024Str150(env, `Catatan Episodik ${dateIso}. ${cleanEp}`);
    if (vecStr) {
      await sbInsert142(
        env,
        "vault_items",
        {
          trace_id: `${traceId}_ep`,
          entity_id: null,
          source_type: sourceType,
          category: "EVENT_TASK",
          title: `[Episodik ${dateIso}] Catatan Harian Sementara`,
          distilled_summary: cleanEp,
          structured_data: { episodic_date: dateIso, temporary_episode: true },
          deliverable_manifest: [],
          r2_source_key: null,
          content_hash: await sha256Hex142(`EP150:${dateIso}:${cleanEp}`),
          is_active: true,
          embedding_version: "bge-m3-v1",
          embedding: vecStr,
        },
        "content_hash"
      ).catch(() => {});
    }
    return { saved: true, opSummary: ["EPISODIC_NOTE"], facts: [cleanEp] };
  }

  const extractorCand =
    candidates.find((c) => c.model_id === "gpt-6-luna") ||
    candidates.find((c) => c.model_id === "claude-haiku-5-5") ||
    candidates[0];

  const compactExisting = existingHabits.slice(0, 18).map((h) => {
    const m = parseHabitMeta150(h.rule_statement);
    return {
      id: h.id,
      scope: h.domain_scope,
      topic_key: m.topicKey ? canonicalizeTopicKey150(m.topicKey, m.cleanFact) : null,
      version: m.version,
      pinned: m.pinned,
      fact: m.cleanFact,
    };
  });

  let ops: any[] = [];
  if (extractorCand) {
    const sys = [
      "Kamu adalah Mesin Kurasi, Klasifikasi & Validasi Memori Vektor Otonom v1.5.0.",
      "1. Ekstrak HANYA fakta deklaratif permanen, jadwal rutin, preferensi, alergi, target, arsitektur proyek, anggaran, atau perintah hapus yang dinyatakan langsung oleh PENGGUNA.",
      "2. KLASIFIKASI 6 DOMAIN WAJIB: GLOBAL (jadwal kerja/rutin/keluarga/umum), BIOLAB (kesehatan/tidur/olahraga/alergi), SYSTEM_ARCH (kode/proyek/server), FINANCE (anggaran/gaji/biaya), CONTENT (kreatif/video), VISUAL_CALIBRATION (tema/UI).",
      "3. PARTIAL_UPDATE CERDAS: Jika fakta topik yang sama sudah ada di EXISTING_HABITS dan pengguna hanya memperbarui sebagian (misal hanya mengubah jam kerja hari Sabtu), gunakan op \"PARTIAL_UPDATE\" dengan \"target_id\" fakta lama dan tulis \"fact_text\" yang MENGGABUNGKAN UTUH bagian yang tetap + bagian baru!",
      "4. CORROBORATE: Jika pengguna menyampaikan fakta yang isinya sama/menguatkan fakta lama tanpa perubahan, gunakan op \"CORROBORATE\" dengan \"target_id\" fakta lama agar skor validitasnya naik tanpa membuat duplikat.",
      "5. DELETE_TOPIC: Jika pengguna meminta menghapus topik tertentu, gunakan op \"DELETE_TOPIC\" dengan \"target_id\" dan \"topic_keywords\".",
      "6. Dilarang menyertakan merek/tipe smartphone atau kalimat pengandaian.",
      "Balas HANYA JSON murni: {\"operations\":[{\"op\":\"ADD\",\"topic_key\":\"jadwal_kerja_rutin\",\"domain_scope\":\"GLOBAL\",\"title\":\"Jadwal Kerja Rutin\",\"fact_text\":\"...\",\"target_id\":null,\"topic_keywords\":[],\"confidence\":0.96}]} atau {\"operations\":[{\"op\":\"NOOP\"}]}",
    ].join("\n");

    const usr = `EXISTING_HABITS:\n${JSON.stringify(compactExisting)}\n\nPESAN PENGGUNA:\n${u}`;
    const rawRes = await callOneModel142(extractorCand, sys, usr, 380);
    if (rawRes?.text) {
      const m = rawRes.text.match(/\{[\s\S]*\}/);
      if (m) {
        try {
          const parsed = JSON.parse(m[0]);
          if (Array.isArray(parsed?.operations)) ops = parsed.operations;
        } catch {}
      }
    }
  }

  // Deterministic fallback for explicit schedule/commit commands if LLM JSON extraction ever times out
  if (
    ops.length === 0 &&
    /\b(jadwal\s+kerja(?:ku|\s+saya)|jam\s+kerja(?:ku|\s+saya)|(?:simpan|catat|ingat)\s+(?:bahwa|ke\s+memori))\b/i.test(u)
  ) {
    const isSched = /\b(jadwal|jam\s*kerja|senin|sabtu)\b/i.test(u);
    ops = [
      {
        op: "ADD",
        topic_key: isSched ? "jadwal_kerja_rutin" : "catatan_pribadi",
        domain_scope: normalizeScope150(null, u),
        title: isSched ? "Jadwal Kerja Rutin" : "Catatan Memori Global",
        fact_text: u.replace(PHONE_TOKEN_SCRUB_RE, "").trim(),
        target_id: null,
        confidence: 0.95,
      },
    ];
  }

  const savedFacts: string[] = [];
  const opSummary: string[] = [];
  const optimisticBatch: Array<{ topicKey: string; scope: string; fact: string; ts: number }> = [];

  for (let i = 0; i < ops.length; i++) {
    const item = ops[i];
    const op = String(item?.op || "NOOP").toUpperCase();
    if (op === "NOOP") continue;

    if (op === "DELETE_TOPIC") {
      const kws = Array.isArray(item?.topic_keywords)
        ? item.topic_keywords.map((k: any) => String(k).toLowerCase().trim()).filter((k: string) => k.length >= 3)
        : [];
      for (const h of existingHabits) {
        const meta = parseHabitMeta150(h.rule_statement);
        if (meta.pinned && !explicitCommit && !isDeleteCmd) continue;
        const matchId = item?.target_id && String(h.id) === String(item.target_id);
        const matchKw = kws.length > 0 && kws.every((kw: string) => meta.cleanFact.toLowerCase().includes(kw));
        if (matchId || matchKw) {
          await sbUpdate142(env, "user_habits", `id=eq.${h.id}`, { active: false, updated_at: new Date().toISOString() }).catch(() => {});
        }
      }
      for (const v of existingVaultNotes) {
        const lowV = `${v.title} ${v.distilled_summary}`.toLowerCase();
        if (kws.length > 0 && kws.every((kw: string) => lowV.includes(kw))) {
          await sbUpdate142(env, "vault_items", `id=eq.${v.id}`, { is_active: false }).catch(() => {});
        }
      }
      opSummary.push("DELETE_TOPIC");
      continue;
    }

    if (op === "CORROBORATE" && item?.target_id) {
      const targetH = existingHabits.find((h) => String(h.id) === String(item.target_id));
      if (targetH) {
        const meta = parseHabitMeta150(targetH.rule_statement);
        const nextVer = meta.version + 1;
        const nextConf = Math.min(0.99, Math.max(Number(targetH.confidence) || 0.95, 0.95) + 0.02);
        const canonTopic = canonicalizeTopicKey150(meta.topicKey || "fakta_pribadi", meta.cleanFact);
        const prefix = `${meta.pinned ? "[PINNED] " : ""}[topik:${canonTopic}] [v${nextVer}]`;
        await sbUpdate142(env, "user_habits", `id=eq.${targetH.id}`, {
          rule_statement: `${prefix} ${meta.cleanFact}`,
          confidence: nextConf,
          updated_at: new Date().toISOString(),
        }).catch(() => {});
        opSummary.push(`CORROBORATE:${canonTopic}:v${nextVer}`);
        savedFacts.push(meta.cleanFact);
      }
      continue;
    }

    if (op !== "ADD" && op !== "PARTIAL_UPDATE") continue;

    // Strip any accidental leading tags from LLM fact_text
    const rawFact = parseHabitMeta150(String(item?.fact_text || "")).cleanFact;
    if (rawFact.length < 8) continue;

    const topicKey = canonicalizeTopicKey150(String(item?.topic_key || ""), rawFact);
    const scope = normalizeScope150(item?.domain_scope, rawFact);
    const title = String(item?.title || `Memori Global: ${topicKey}`).replace(PHONE_TOKEN_SCRUB_RE, "").trim().slice(0, 140);

    // Locate all prior rows on the SAME canonical topicKey (even if old tag had a synonym!)
    const matchingOldHabits = existingHabits.filter((oldH) => {
      if (item?.target_id && String(oldH.id) === String(item.target_id)) return true;
      const m = parseHabitMeta150(oldH.rule_statement);
      if (!m.topicKey) return false;
      return canonicalizeTopicKey150(m.topicKey, m.cleanFact) === topicKey;
    });

    const anyOldPinned = matchingOldHabits.some((h) => String(h.rule_statement || "").includes("[PINNED]"));
    const highestOldConf = matchingOldHabits.reduce((mx, h) => Math.max(mx, Number(h.confidence) || 0.9), 0);
    const maxOldVersion = matchingOldHabits.reduce((mx, h) => Math.max(mx, parseHabitMeta150(h.rule_statement).version), 0);

    // Anti-Regression Guard: low-confidence voice STT cannot overwrite corroborated/pinned facts without explicit correction verb!
    if (matchingOldHabits.length > 0 && sourceType === "voice" && !explicitCommit && (anyOldPinned || highestOldConf >= 0.96)) {
      continue;
    }
    if (anyOldPinned && !explicitCommit && op !== "PARTIAL_UPDATE") {
      continue;
    }

    const nextVersion = maxOldVersion > 0 ? maxOldVersion + 1 : 1;
    const baseConf = sourceType === "voice" ? 0.88 : 0.95;
    const nextConf = anyOldPinned ? 1.0 : Math.min(0.99, Math.max(baseConf, highestOldConf) + (maxOldVersion > 0 ? 0.02 : 0));
    const preservePin = anyOldPinned || rawPrompt.includes("[PINNED]");

    // Deactivate superseded user_habits rows
    for (const oldH of matchingOldHabits) {
      await sbUpdate142(env, "user_habits", `id=eq.${oldH.id}`, { active: false, updated_at: new Date().toISOString() }).catch(() => {});
    }

    const finalRuleStmt = `${preservePin ? "[PINNED] " : ""}[topik:${topicKey}] [v${nextVersion}] ${rawFact}`;
    await sbInsert142(env, "user_habits", {
      domain_scope: scope,
      rule_statement: finalRuleStmt,
      confidence: nextConf,
      active: true,
      updated_at: new Date().toISOString(),
    }).catch(() => {});

    // Embed 1024-d bge-m3 & ATOMICALLY SUPERSEDE old vault_items vectors on the same topicKey!
    const vecStr = await embed1024Str150(env, `[${scope}] ${title}. ${rawFact}`);
    let newVaultId: string | null = null;
    if (vecStr) {
      const insV = await sbInsert142<{ id: string }>(
        env,
        "vault_items",
        {
          trace_id: `${traceId}_m${i}`,
          entity_id: null,
          source_type: sourceType,
          category: "PERSONAL_NOTE",
          title,
          distilled_summary: rawFact,
          structured_data: {
            topic_key: topicKey,
            domain_scope: scope,
            version: nextVersion,
            confidence: nextConf,
            global_sovereign_memory: true,
          },
          deliverable_manifest: [],
          r2_source_key: null,
          content_hash: await sha256Hex142(`SOV150:${topicKey}:v${nextVersion}:${rawFact}`),
          is_active: true,
          embedding_version: "bge-m3-v1",
          embedding: vecStr,
        },
        "content_hash"
      ).catch(() => []);
      newVaultId = insV?.[0]?.id || null;
    }

    // Deactivate old vectors on the same canonical topic_key so pgvector NEVER returns ghost schedules!
    for (const oldV of existingVaultNotes) {
      if (newVaultId && oldV.id === newVaultId) continue;
      if (String(oldV.distilled_summary || "").includes("[PINNED]") && !explicitCommit) continue;
      const oldVTopicRaw = String(oldV.structured_data?.topic_key || "");
      const oldVCanon = oldVTopicRaw ? canonicalizeTopicKey150(oldVTopicRaw, oldV.distilled_summary || "") : "";
      if (oldVCanon === topicKey || (oldV.title && oldV.title.toLowerCase() === title.toLowerCase())) {
        await sbUpdate142(env, "vault_items", `id=eq.${oldV.id}`, {
          is_active: false,
          ...(newVaultId ? { superseded_by: newVaultId } : {}),
        }).catch(() => {});
      }
    }

    savedFacts.push(rawFact);
    opSummary.push(`${op}:${topicKey}:v${nextVersion}`);
    optimisticBatch.push({ topicKey, scope, fact: rawFact, ts: Date.now() });
  }

  if (optimisticBatch.length > 0) {
    try {
      const prevRaw = await env.NEXUS_KV.get("OPTIMISTIC_RECENT_FACTS_V15");
      const prev = prevRaw ? (JSON.parse(prevRaw) as Array<{ topicKey: string; scope: string; fact: string; ts: number }>) : [];
      const filteredPrev = prev.filter((p) => Date.now() - p.ts < 600_000 && !optimisticBatch.some((n) => n.topicKey === p.topicKey));
      await env.NEXUS_KV.put("OPTIMISTIC_RECENT_FACTS_V15", JSON.stringify([...optimisticBatch, ...filteredPrev].slice(0, 15)));
    } catch {}
  }

  return { saved: savedFacts.length > 0, opSummary, facts: savedFacts };
}

/* =========================================================================
   AUTONOMOUS VAULT COMPACTOR, DEDUPLICATOR & MULTI-MODEL CONSTITUTION SYNC
   ========================================================================= */
function tokenJaccard150(a: string, b: string): number {
  const tok = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3)
    );
  const sa = tok(a);
  const sb = tok(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const w of sa) if (sb.has(w)) inter++;
  return inter / (sa.size + sb.size - inter);
}

export async function consolidateAndValidateVault150(env: V142Env): Promise<{
  sterilized_legacy: number;
  deduplicated_habits: number;
  deduplicated_vectors: number;
  remaining_active_habits: number;
  core_dna_synced: boolean;
}> {
  const nowIso = new Date().toISOString();
  const [habits, vectors] = await Promise.all([
    sbSelect142<{ id: string; domain_scope: string; rule_statement: string; confidence: number; updated_at: string }>(
      env,
      "user_habits",
      "select=id,domain_scope,rule_statement,confidence,updated_at&active=eq.true&order=updated_at.desc&limit=100"
    ).catch(() => []),
    sbSelect142<{ id: string; title: string; distilled_summary: string; structured_data: any; created_at: string }>(
      env,
      "vault_items",
      "select=id,title,distilled_summary,structured_data,created_at&is_active=eq.true&order=created_at.desc&limit=100"
    ).catch(() => []),
  ]);

  let sterilized = 0;
  let dedupHabits = 0;
  const keptHabits: Array<{ id: string; scope: string; canonTopic: string | null; cleanFact: string }> = [];

  for (const h of habits) {
    const raw = String(h.rule_statement || "");
    if (/deep_layers|logger|6\+1 blok|\blipatan\b|\[QA_V150\]/i.test(raw)) {
      await sbUpdate142(env, "user_habits", `id=eq.${h.id}`, { active: false, updated_at: nowIso }).catch(() => {});
      sterilized++;
      continue;
    }
    const meta = parseHabitMeta150(raw);
    const canon = meta.topicKey ? canonicalizeTopicKey150(meta.topicKey, meta.cleanFact) : null;
    const isDup = keptHabits.some(
      (k) =>
        (canon && k.canonTopic === canon) ||
        (k.scope === h.domain_scope && tokenJaccard150(k.cleanFact, meta.cleanFact) >= 0.78)
    );
    if (isDup && !meta.pinned) {
      await sbUpdate142(env, "user_habits", `id=eq.${h.id}`, { active: false, updated_at: nowIso }).catch(() => {});
      dedupHabits++;
      continue;
    }
    // Scrub any legacy phone brand token in-place if present
    if (PHONE_TOKEN_SCRUB_RE.test(raw)) {
      const cleanedRaw = raw.replace(PHONE_TOKEN_SCRUB_RE, "").replace(/\s{2,}/g, " ").trim();
      await sbUpdate142(env, "user_habits", `id=eq.${h.id}`, { rule_statement: cleanedRaw, updated_at: nowIso }).catch(() => {});
    }
    keptHabits.push({ id: h.id, scope: h.domain_scope, canonTopic: canon, cleanFact: meta.cleanFact });
  }

  let dedupVectors = 0;
  const keptVecTopics = new Set<string>();
  const keptVecSummaries: string[] = [];
  for (const v of vectors) {
    const sum = String(v.distilled_summary || "");
    if (/BioLab WSS|\[QA_V150\]/i.test(v.title || "") || /deep_layers|\[QA_V150\]/i.test(sum)) {
      await sbUpdate142(env, "vault_items", `id=eq.${v.id}`, { is_active: false }).catch(() => {});
      dedupVectors++;
      continue;
    }
    const rawT = String(v.structured_data?.topic_key || "");
    const canonT = rawT ? canonicalizeTopicKey150(rawT, sum) : "";
    const isVecDup =
      (canonT && keptVecTopics.has(canonT)) ||
      keptVecSummaries.some((ks) => tokenJaccard150(ks, sum) >= 0.82);
    if (isVecDup) {
      await sbUpdate142(env, "vault_items", `id=eq.${v.id}`, { is_active: false }).catch(() => {});
      dedupVectors++;
      continue;
    }
    if (canonT) keptVecTopics.add(canonT);
    keptVecSummaries.push(sum);
  }

  // Sync CORE_DNA across Supabase & KV so /v1/nexus-stream Council models ALSO obey v1.5.0 Global Vector Constitution!
  await Promise.allSettled([
    env.NEXUS_KV.put("CORE_DNA", JSON.stringify({ id: 1, dna_markdown: CLEAN_DNA_142, version: 15, updated_at: nowIso })),
    sbUpdate142(env, "core_dna_capsule", "id=eq.1", { dna_markdown: CLEAN_DNA_142, updated_at: nowIso }),
  ]);
  clearRosterCache142();

  return {
    sterilized_legacy: sterilized,
    deduplicated_habits: dedupHabits,
    deduplicated_vectors: dedupVectors,
    remaining_active_habits: keptHabits.length,
    core_dna_synced: true,
  };
}

/* Synthesizes optional structured visual_blocks[] for dynamic cards/charts (ignored harmlessly by v1.0.0 APK, rendered natively by v1.1 APK!) */
function synthesizeVisualBlocks150(answer: string): SynapseVisualBlock150[] {
  const blocks: SynapseVisualBlock150[] = [];
  // Detect Markdown tables in answer -> expose structured COMPARISON_TABLE block
  const lines = (answer || "").split(/\r?\n/);
  for (let i = 0; i < lines.length - 2; i++) {
    if (/^\s*\|.+\|\s*$/.test(lines[i]) && /^\s*\|[\s\-:|]+\|\s*$/.test(lines[i + 1])) {
      const splitRow = (r: string) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.replace(/\*\*/g, "").trim());
      const headers = splitRow(lines[i]);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && /^\s*\|.+\|\s*$/.test(lines[j])) {
        rows.push(splitRow(lines[j]));
        j++;
      }
      if (headers.length >= 2 && rows.length >= 1) {
        blocks.push({ type: "COMPARISON_TABLE", title: "Tabel Ringkasan", headers, rows });
      }
      break;
    }
  }
  return blocks;
}

export async function recordWorkingTurnKv150(
  env: V142Env,
  userText: string,
  assistantText: string,
  usedModel: string
): Promise<void> {
  try {
    const primaryModel = usedModel.split("+")[0]?.trim() || usedModel;
    const prevRaw = await env.NEXUS_KV.get("SYNAPSE_WORKING_BUFFER_V15");
    const prev = prevRaw ? (JSON.parse(prevRaw) as Array<{ role: string; text: string; model: string; ts: number }>) : [];
    const now = Date.now();
    const next = [
      ...prev,
      { role: "user", text: userText.slice(0, 600), model: "user", ts: now },
      { role: "assistant", text: assistantText.slice(0, 900), model: primaryModel, ts: now },
    ].slice(-12);
    await Promise.allSettled([
      env.NEXUS_KV.put("SYNAPSE_WORKING_BUFFER_V15", JSON.stringify(next)),
      env.NEXUS_KV.put("LAST_PRIVATE_SPECIALIST_STATE", JSON.stringify({ model_id: primaryModel, ts_ms: now })),
    ]);
  } catch {}
}

export async function runChatTurn150(
  env: V142Env,
  params: {
    prompt: string;
    preferredModel?: string | null;
    surface?: string | null;
    source?: "voice" | "text";
    extraContext?: string | null;
    history?: Array<{ role: string; content: string }>;
  }
) {
  const t0 = Date.now();
  const s = String(params.surface || "").toLowerCase();
  const isHealthSurface =
    s === "gayuh_health" ||
    s === "biolab" ||
    s === "android_home_wawasan" ||
    String(params.extraContext || "").toLowerCase().includes("gayuh health");
  const isIncognito = s === "incognito_zero_pii";
  const hasClientHistory = Array.isArray(params.history) && params.history.length > 0;

  const prelimPrivate = isPrivateQuery150(params.prompt, params.history) && !isIncognito;
  const needBio = prelimPrivate && (isHealthSurface || BIO_TOPIC_RE.test(params.prompt));

  const ctx = await loadContext150(env, params.prompt, prelimPrivate, needBio, hasClientHistory);
  const route = routeModel150(
    params.prompt,
    params.preferredModel,
    params.source,
    params.history,
    ctx.lastStickyModel,
    ctx.lastStickyAgeMs
  );
  const effectivePrivate = route.isPrivate && !isIncognito;

  const byId = new Map(ctx.candidates.map((c) => [c.model_id, c]));
  const ordered: RuntimeCandidate[] = [];
  const pCand = byId.get(route.primaryId);
  if (pCand) ordered.push(pCand);
  for (const c of ctx.candidates) {
    if (effectivePrivate && c.provider === "gemini") continue;
    if (!ordered.some((o) => o.model_id === c.model_id)) ordered.push(c);
  }

  const sysPrompt = isHealthSurface ? GAYUH_HEALTH_SYSTEM_150 : NEXUS_EXPLORATORY_SYSTEM_150;
  const histLines =
    effectivePrivate && hasClientHistory
      ? "Riwayat Percakapan Sesi Ini:\n" +
        params.history!
          .slice(-6)
          .map((h) => `${h.role === "assistant" ? "Asisten" : "Gayuh"}: ${cleanOutput142(h.content, false)}`)
          .join("\n")
      : "";

  const footer = !effectivePrivate
    ? "Jawab langsung inti pertanyaan secara jernih memakai sapaan 'kamu' TANPA label '(Di luar pustaka proyek)', TANPA sebut merek/tipe HP, dan TANPA JSON internal."
    : [
        "Jawab tajam, terstruktur rapi, dan hangat memakai sapaan 'kamu'. INGAT: seluruh fakta & jadwal Gayuh tersimpan di Memori Vektor Global lintas-percakapan & lintas-aplikasi (JANGAN PERNAH menulis 'untuk percakapan ini saja'), TANPA sebut merek/tipe HP, TANPA label '(Di luar pustaka proyek)', dan TANPA JSON internal.",
        ctx.memoryText ? `[MEMORI VEKTOR GLOBAL TERVALIDASI (BERLAKU LINTAS SEMUA MODEL, THREAD & APLIKASI)]:\n${ctx.memoryText}` : "",
        ctx.bioText ? `[DATA FISIOLOGI GAYUH HEALTH TERBARU]:\n${ctx.bioText}` : "",
        params.extraContext ? `[KONTEKS TAMBAHAN]: ${params.extraContext}` : "",
        histLines,
      ].filter(Boolean).join("\n\n");

  const fullUserPrompt = `${params.prompt}\n\n---\n${footer}`;
  const maxOut = params.source === "voice" ? 380 : isHealthSurface ? 980 : 1450;

  let res: { text: string; usedModelId: string; promptTokens: number; cachedTokens: number; completionTokens: number } | null = null;

  if (route.tier === "TIER_1_5_MICRO_COUNCIL" && route.secondaryId && byId.has(route.primaryId) && byId.has(route.secondaryId)) {
    const [r1, r2] = await Promise.all([
      callOneModel142(byId.get(route.primaryId)!, sysPrompt, fullUserPrompt, 760),
      callOneModel142(byId.get(route.secondaryId)!, sysPrompt, `${fullUserPrompt}\n\n[PERSPEKTIF KUANTITATIF]: Berikan 3 poin verifikasi angka/trade-off ringkas (<100 kata).`, 340),
    ]);
    if (r1 && r2) {
      res = {
        text: `${r1.text}\n\n**Perspektif Silang (${r2.usedModelId}):**\n${r2.text}`,
        usedModelId: `${r1.usedModelId} + ${r2.usedModelId}`,
        promptTokens: r1.promptTokens + r2.promptTokens,
        cachedTokens: r1.cachedTokens + r2.cachedTokens,
        completionTokens: r1.completionTokens + r2.completionTokens,
      };
    } else {
      res = r1 || r2;
    }
  }

  if (!res) {
    for (const cand of ordered) {
      res = await callOneModel142(cand, sysPrompt, fullUserPrompt, maxOut);
      if (res) break;
    }
  }

  if (!res) {
    const w: any = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
      messages: [{ role: "system", content: sysPrompt }, { role: "user", content: fullUserPrompt }],
      max_tokens: maxOut,
      temperature: 0.4,
    });
    res = {
      text: String(w?.response || w?.choices?.[0]?.message?.content || "Siap membantu."),
      usedModelId: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      promptTokens: 280,
      cachedTokens: 0,
      completionTokens: 100,
    };
  }

  const allowCode = userAskedCode142(params.prompt);
  const clean = cleanOutput142(res.text, allowCode);
  const tts = clean.replace(/`{3,}[\s\S]*?`{3,}/g, " ").replace(/[#*_`>~|]/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
  const visualBlocks = synthesizeVisualBlocks150(clean);
  const latencyMs = Date.now() - t0;

  return {
    ok: true,
    version: "1.5.0",
    surface_mode: isHealthSurface ? "gayuh_health_physiology" : "nexus_synapse_exploratory",
    answer: clean,
    tts_summary: tts,
    visual_blocks: visualBlocks,
    lead_model: res.usedModelId,
    routed_tier: route.tier,
    zero_pii_firewall: !effectivePrivate,
    prompt_tokens: res.promptTokens,
    cached_tokens: res.cachedTokens,
    completion_tokens: res.completionTokens,
    latency_ms: latencyMs,
  };
}
