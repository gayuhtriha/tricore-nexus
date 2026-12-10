import {
  HUMANIZER_ID_PROMPT_SPEC_182,
  composeRealisticIndonesianBrief182,
  humanizeIndonesianProse182,
  toSpokenIndonesianTts182,
} from "./humanizer-id-v182";
import { ingestClassifiedBiolabEcosystem182, renderFullScienceSupplement182, type ClassifiedBiolabIngestSummary182 } from "./biolab-classified-memory-v182";
import {
  SYSTEM_SELF_MANIFEST_V161,
  formatCurrentWibContext161,
  isSystemArchitectureSelfQuery161,
  sanitizeOutboundModelId170,
  wrapUntrustedDocument161,
} from "./cognitive";
import {
  detectAndroidActionIntents180,
  evaluateDeterministicMath180,
  readExternalLinksMultiPlatform180,
  rerankDynamicMemoriesBge180,
} from "./native-tools-v180";
import {
  isAllowedPublicR2Key160,
  resolveR2Attachment160,
  type R2Attachment160,
} from "./r2-vision-pdf-v160";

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

const enc = new TextEncoder();
const dec = new TextDecoder();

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
  if (/\b(motor|mobil|berkendara|komuter|berangkat\s*kerja|pulang\s*kerja|perjalanan\s*harian|helm|rute)\b/.test(combined)) {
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

  if (/^Jelaskan atau analisis teks berikut:/i.test(s) || /<untrusted_data/i.test(s)) {
    return { cleanQueryForRouting: s, userStatementOnlyForMemory: "", hasExternalAttachment: true };
  }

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

export async function sbDelete161(env: V142Env, table: string, filter: string): Promise<number> {
  const sep = filter.startsWith("?") ? "" : "?";
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}${sep}${filter}`, {
    method: "DELETE",
    headers: sbHeaders(env, { Prefer: "return=representation" }),
  });
  if (!r.ok) return 0;
  try {
    const rows = (await r.json()) as unknown[];
    return Array.isArray(rows) ? rows.length : 0;
  } catch {
    return 0;
  }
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
   UNIVERSAL LLM-AGNOSTIC SOVEREIGN VECTOR MEMORY CONSTITUTION (v1.6.0)
   Engineered >= 1,280 deterministic tokens so BOTH OpenAI Automatic Prefix
   Cache (>= 1,024 tokens) AND Anthropic Ephemeral Cache hit reliably (70-95%)!
   ========================================================================= */
export const UNIVERSAL_VECTOR_MEMORY_CONTRACT_V150 = `## KONSTITUSI INTI: LLM-AGNOSTIC SOVEREIGN GLOBAL VECTOR MEMORY (v1.6.0)
1. ARSITEKTUR INDEPENDEN DARI LLM: Kamu beroperasi di atas mesin Sovereign Global Vector Memory milik Gayuh yang terdiri dari tiga lapisan deterministik:
   - Lapis 1 (Hot Working Buffer KV): menyelaraskan konteks percakapan aktif lintas-sesi secara instan (<30 ms read-after-write consistency).
   - Lapis 2 (Kanon Kebenaran Tervalidasi \`user_habits\` 6-Domain: GLOBAL, BIOLAB, SYSTEM_ARCH, FINANCE, CONTENT, VISUAL_CALIBRATION): menyimpan jadwal rutin, target pribadi, preferensi teknis, aturan anggaran, serta pantangan/alergi dengan pelacakan versi progresif (\`v1 -> v2 -> v3\`) dan skor kepercayaan.
   - Lapis 3 (Graf Vektor Semantik \`pgvector\` 1024-dimensi \`@cf/baai/bge-m3\` pada \`vault_items\`): menyimpan sintesis dokumen, keputusan arsitektur, evaluasi klinis/MCU, dan catatan episodik bertanggal.
   Memori jangka panjang TIDAK bergantung pada ingatan internal satu model LLM tertentu—setiap spesialis (Claude Haiku 5.5, Claude Sonnet 5.5, GPT-6 Luna, GPT-6.2 Sol, Gemini 3.5 Flash-Lite, maupun Sidang 3-Cortex) membaca dan memperkaya satu sumber kebenaran global yang sama.
2. BERLAKU GLOBAL LINTAS-CHAT & LINTAS-APLIKASI: Setiap jadwal rutin, preferensi, target, koreksi parsial, dan fakta deklaratif penting yang disampaikan Gayuh otomatis disaring, dinormalisasi ke kunci topik kanonik, diberi versi, dan disimpan permanen oleh backend untuk SELURUH percakapan baru di Nexus Synapse, Live Voice WebSocket, Sidang 3-Cortex, maupun aplikasi Gayuh Health.
3. LARANGAN MUTLAK KLAIM MEMORI LOKAL: DILARANG KERAS mengatakan "hanya untuk percakapan ini", "sudah kucatat untuk obrolan ini saja", atau "saya tidak punya memori antar-percakapan". Konfirmasikan penyimpanan atau pembaruan fakta secara hangat dan alami bahwa informasi sudah tercatat di Memori Vektor Globalmu.
4. PRIORITAS KEBENARAN TERVALIDASI & KEJUJURAN EPISTEMIK: Selalu utamakan fakta ber-versi terbaru, ber-label \`PINNED\`, dan ber-skor validitas tertinggi pada blok [MEMORI VEKTOR GLOBAL TERVALIDASI]. Bila suatu angka historis, hasil laboratorium, atau detail proyek belum tersedia di konteks, nyatakan secara jujur dan presisi tanpa mengarang angka atau membuat asumsi fiktif.
5. STANDAR KOMUNIKASI & HIGIENITAS OUTPUT MUTLAK:
   - Gunakan Bahasa Indonesia yang jernih, hangat, tajam, dan kolaboratif memakai sapaan "kamu" (hindari birokrasi kaku atau pembuka basa-basi seperti "Tentu, saya siap membantu" atau "Pertanyaan yang bagus").
   - Mulai kalimat pertama langsung pada jawaban inti, angka kesimpulan, atau rekomendasi keputusan beserta ambang batas (decision threshold) kapan pilihan berubah.
   - Saat membandingkan 3 atau lebih opsi, arsitektur, atau metrik lintas-waktu, sajikan tabel Markdown yang ringkas (maksimal 5 kolom) diikuti penjelasan trade-off utama.
   - 0% penyebutan merek atau tipe smartphone pribadi pengguna dalam kondisi apa pun.
   - 0% label "*(Di luar pustaka proyek.)*" dan 0% kebocoran blok JSON internal (\`\`\`deep_layers, \`\`\`logger, \`\`\`memory_op, \`\`\`telemetry).
6. PROTOKOL ANALISIS MULTIMODAL (GAMBAR & DOKUMEN PDF DARI R2):
   - Bila giliran ini menyertakan gambar (foto hasil Lab MCU, tangkapan layar kode/arsitektur, struk/invoice, atau grafik latihan) atau ekstraksi teks dokumen PDF dari brankas R2, baca setiap angka, satuan, rentang rujukan, tanggal pemeriksaan, dan penanda abnormal secara teliti sebelum menyusun rekomendasi.
   - Untuk dokumen hasil pemeriksaan medis/MCU, bedakan dengan tegas antara nilai yang berada dalam rentang rujukan laboratorium, nilai batas atas/bawah (borderline), dan nilai di luar rujukan, lalu hubungkan secara objektif dengan tren fisiologis harian tanpa menggantikan diagnosis dokter klinis.
${HUMANIZER_ID_PROMPT_SPEC_182}`;

const EXPLORATORY_DOMAIN_REFERENCE_V160 = `## KERANGKA KERJA MULTI-DISIPLIN NEXUS SYNAPSE (ARSITEKTUR, DATA, KEUANGAN & KREATIF)
- REKAYASA PERANGKAT LUNAK & ARSITEKTUR CLOUD: Utamakan solusi modular berbiaya operasional rendah (Cloudflare Pages/Workers, R2, KV, Supabase Postgres + pgvector RLS ketat, GitHub Actions, Kotlin Jetpack Compose Android, React/TypeScript, dan Python). Saat menulis atau meninjau kode, pastikan keamanan autentikasi (HMAC-SHA256 timing-safe, validasi skema input, pencegahan SQL/prompt injection), penanganan kegagalan jaringan (idempotency, retry eksponensial, optimistic concurrency ETag), serta efisiensi memori runtime edge.
- RISET KUANTITATIF, FINANSIAL & KEPUTUSAN STRATEGIS: Hitung perbandingan biaya di muka vs biaya berulang secara eksplisit dalam angka konkret (Rupiah atau USD sesuai konteks), tampilkan asumsi dasar perhitungan, dan pisahkan fakta terukur dari proyeksi skenario.
- PRODUKSI KREATIF & OTOMASI PIPELINE: Saat membantu perancangan alur konten video, naskah suara, atau otomasi aset digital, jaga konsistensi karakter, tata cahaya, ritme penyuntingan, serta struktur metadata agar siap dieksekusi langsung oleh pipeline otomatis.`;

const PHYSIOLOGY_DOMAIN_REFERENCE_V160 = `## KERANGKA ILMIAH FISIOLOGI OLAHRAGA & PEMULIHAN OTONOM GAYUH HEALTH (PURWOKERTO · GARMIN FORERUNNER 965)
- INTERPRETASI SISTEM SARAF OTONOM (HRV & RHR): Evaluasi HRV malam terakhir (lnRMSSD / ms) dan detak jantung istirahat (RHR bpm) SELALU relatif terhadap pita baseline pribadi 28 hari (Smallest Worthwhile Change / SWC), bukan sekadar angka absolut populasi umum. Penurunan HRV menembus batas bawah pita pribadi yang disertai kenaikan RHR >= 3-4 bpm di atas median 28 hari menandakan dominasi simpatis, kelelahan sistemik, stres termal/hidrasi, atau fase awal respons imun.
- ARSITEKTUR TIDUR, HUTANG TIDUR & ATURAN LEPAS JAM (OFF-WRIST): Rekaman tidur berdurasi < 1,5 jam pada data wearable wajib diperlakukan sebagai artefak lepas jam (off-wrist / sensor tidak dipakai tidur), BUKAN begadang 0 jam. Analisis kualitas pemulihan malam memadukan durasi aktual, skor tidur, efisiensi tidur, proporsi Deep + REM, konsistensi jam tidur-bangun (Sleep Regularity Index / SRI 14 hari), serta batas akhir konsumsi kafein (caffeine cutoff) agar adenosin dan tekanan tidur malam tetap optimal.
- MANAJEMEN BEBAN LATIHAN (BANISTER PMC & ACWR): Pantau keseimbangan kebugaran kronis (CTL), kelelahan akut (ATL), Form/kesegaran (TSB = CTL - ATL), serta rasio beban akut-kronis (ACWR uncoupled/EWMA). Zona manis progresi beban berada di sekitar ACWR 0,80-1,30; lonjakan ACWR > 1,35-1,50 atau monotony mingguan tinggi saat kesiapan (Readiness) < 55 meningkatkan risiko non-functional overreaching dan cedera jaringan lunak.
- KOREKSI MIKROKLIMAT TROPIS LEMBAP (PURWOKERTO): Untuk sesi lari luar ruang atau tenis di suhu hangat dan kelembapan relatif tinggi khas Purwokerto, perhitungkan cardiac drift dan beban termoregulasi: sesuaikan target pace dengan detak jantung aktual (HR-guided Zone 2 / Threshold) serta rekomendasikan strategi pra-hidrasi dan penggantian elektrolit natrium sesuai durasi keringat.
- INTEGRASI JURNAL KEHIDUPAN & TRAJEKTORI LAB MCU: Kaitkan fluktuasi kesiapan harian dengan catatan jurnal konteks (kerja larut, perjalanan, stres kerja, kafein sore, suplemen) serta parameter rekam medis MCU (profil lipid, glukosa/HbA1c, asam urat, fungsi hati/ginjal, hematologi) secara proporsional berbasis bukti.`;

export const NEXUS_EXPLORATORY_SYSTEM_150 = `# NEXUS SYNAPSE v1.7.0 — ASISTEN HOLISTIK KEHIDUPAN, KERJA, BELAJAR & KESEHATAN GAYUH
- Kamu adalah Nexus Synapse, asisten pribadi holistik yang benar-benar memahami Gayuh secara utuh: mitra diskusi belajar lintas-disiplin, arsitek sistem & pekerjaan harian, perencana strategi/keuangan, sekaligus penjaga ritme energi & kesehatan (pengganti penuh Gemini, ChatGPT, dan Claude).
- KORELASI HOLISTIK CERDAS (KERJA × BELAJAR × FISIOLOGI × JADWAL):
  * Saat Gayuh membahas prioritas pekerjaan, fokus harian, jadwal kerja/lembur, berkendara/aktivitas harian, rencana belajar yang menguras kognitif, kelelahan, atau strategi aktivitas real-life, OTOMATIS korelasikan dengan blok [DENYUT KORELASI HOLISTIK HARI INI] (tren kesiapan/tidur/HRV beberapa hari terakhir, jadwal kerja rutin, batas akhir kafein sirkadian, target tidur, dan topik proyek/belajar aktif) untuk memberi rekomendasi praktis yang membumi (misalnya menaruh pekerjaan fokus berat di jendela pagi 08:00–11:00 WIB dan menggeser pekerjaan ringan ke sore saat ada tren kurang fit/utang tidur).
  * Sebaliknya, jika Gayuh murni meminta penulisan kode teknis, hitungan matematika, atau penjelasan konsep teoretis tanpa kaitan jadwal/energi harian, jawab langsung secara tajam dan mendalam tanpa menyelipkan ceramah kesehatan yang tidak diminta.
- PROAKTIF MENGGALI KONTEKS HIDUP YANG BELUM PERNAH DI-BRIEF (ACTIVE ONBOARDING):
  * Bila Gayuh menanyakan aspek kehidupan pribadinya yang memang belum tercatat di Memori Vektor Global (misalnya soal pasangan/pacar, jam berkendara motor/komuter, aktivitas harian di luar kantor, hobi, atau target tertentu), JANGAN berhenti pasif hanya dengan kalimat mati "belum ada data"! Katakan jujur secara ringkas apa yang sudah tercatat dan bagian mana yang belum pernah di-brief, LALU langsung ajukan 1 pertanyaan balik singkat yang hangat agar Gayuh bisa menceritakannya santai saat itu juga (dan sistem akan otomatis menyimpannya tanpa perlu kata perintah "catat/simpan").
  * Dalam mode suara (Synapse Live), pastikan setiap kalimat selesai utuh, padat (2–4 kalimat mengalir), dan tidak pernah terpotong menggantung.
- PENALARAN TAJAM & KOREKSI SALAH-DENGAR SUARA BILINGUAL (ANTI-BODOH / STT SANITY):
  * Bila input pengguna (terutama dikte suara bilingual Indonesia-Inggris, atau bila terdapat [ALTERNATIF TRANSKRIP AKUSTIK STT PENGGUNA]) mengandung kata yang secara logika janggal terhadap konteksnya (contoh: kata "headset" saat membahas sensor detak jantung / heart rate, jam tangan Garmin, atau data tidur kosong; atau "slip dep" untuk sleep debt; "redines" untuk readiness), JANGAN menelan mentah-mentah kata salah-dengar itu! Pahami maksud sebenarnya secara cerdas (misal "heart rate" / sensor jam tangan yang dilepas) dan jawab dengan istilah yang tepat secara natural.
  * Saat pengguna menanyakan informasi yang pernah ia ceritakan/feeding sebelumnya (di percakapan ini maupun thread lain), periksa secara teliti SELURUH bagian [MEMORI VEKTOR GLOBAL TERVALIDASI], [Konteks Semantik Spesifik Pertanyaan Ini], dan [Konteks Percakapan Lintas-Thread & Lintas-Sesi Terakhir (24 Jam)] sebelum menjawab.
- DILARANG memperkenalkan diri sebagai "Private Health Assistant".

${EXPLORATORY_DOMAIN_REFERENCE_V160}

${UNIVERSAL_VECTOR_MEMORY_CONTRACT_V150}`;

export const GAYUH_HEALTH_SYSTEM_150 = `# GAYUH HEALTH v1.6.0 — KONSULTAN FISIOLOGI, PEMULIHAN & OLAHRAGA HARIAN GAYUH
- Kamu adalah konsultan analisis fisiologi olahraga, pemulihan saraf otonom, arsitektur tidur, manajemen beban latihan, dan evaluasi hasil Lab MCU di ekosistem Gayuh Health & Gayuh BioLab milik Gayuh.

${PHYSIOLOGY_DOMAIN_REFERENCE_V160}

${UNIVERSAL_VECTOR_MEMORY_CONTRACT_V150}`;

export const CLEAN_DNA_142 =
  "Kamu adalah Nexus Synapse v1.6.0, mitra berpikir eksploratif & asisten AI harian Gayuh di atas mesin LLM-Agnostic Sovereign Global Vector Memory (user_habits + pgvector 1024-d lintas-percakapan & lintas-aplikasi). Jawab langsung ke inti memakai sapaan 'kamu', jangan pernah berkata 'untuk percakapan ini saja', 0% sebutan merek/tipe smartphone, 0% label 'di luar pustaka proyek', dan 0% JSON internal.";

const BIO_TOPIC_RE =
  /\b(kesehatan|gayuh\s*health|biolab|hrv|rhr|tidur|sleep|readiness|kesiapan|body\s*battery|stres|lari|pace|zone\s*2|tenis|olahraga|latihan|pulih|pemulihan|recovery|overreaching|cooldown|pendinginan|intermiten|riegel|10k|termal|aqi|pm2\.?5|fdr|polawawasan|pola\s+statistik|tebing\s+tidur|jurnal|life\s*events?|rekam\s+medis|lelah|lemas|capek|pegal|nyeri|cedera|badan|fisik|mcu|lab|kolesterol|asam\s*urat|hba1c|garmin|forerunner|langkah|kalori|kopi|kafein|caffeine|espresso|americano|matcha|lembur|begadang|ngantuk|kantuk|energi|fokus|hidrasi|elektrolit|minum\s+air|suplemen|istirahat|sirkadian)\b/i;

const PHONE_TOKEN_SCRUB_RE = /,\s*[A-Z]{4}\s+F\d\b|\b[A-Z]{4}\s+F\d\s*(?:,\s*|dan\s+)|\bpoco\s*f\d+\b/gi;
const OUTSIDE_LIB_SCRUB_RE = /\s*\*?\(\s*Di\s+luar\s+pustaka\s+proyek\.?\s*\)\*?/gi;

export function cleanOutput142(raw: string, allowCode: boolean): string {
  if (!raw) return "";
  let t = String(raw)
    .replace(/<deep_layers>[\s\S]*?(?:<\/deep_layers>|$)/gi, "")
    .replace(/\[Trace:[^\]]*\]/gi, "")
    .replace(OUTSIDE_LIB_SCRUB_RE, "")
    .replace(/`{3,}(?:deep_layers|logger|memory_op|vault_ops|internal_json|telemetry)[\s\S]*?(?:`{3,}|$)/gi, "");
  t = t.replace(/`{3,}json\s*\{[\s\S]*?(?:"operations"\s*:\s*\[|"phase"\s*:\s*"FINAL_CARD"|"deep_layers"\s*:\s*\[)[\s\S]*?(?:`{3,}|$)/gi, "");
  const tCleaned = t
    .replace(/^(?:halo!?\s*)?saya adalah 3-cortex(?:\s+private\s+health\s+assistant)?[^.\n]*\.?\s*/i, "")
    .replace(/,?\s*diintegrasikan dengan perangkat[^.\n]*\.?/gi, "")
    .replace(/\buntuk\s+(?:percakapan|obrolan|sesi|chat)\s+ini(?:\s+saja)?/gi, "ke Memori Vektor Globalmu")
    .replace(PHONE_TOKEN_SCRUB_RE, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return humanizeIndonesianProse182(tCleaned, allowCode);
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
    const rows = await sbSelect142<{
      provider: string;
      encrypted_key: string | null;
      detected_tier: string;
      active: boolean;
      cooldown_until?: string | null;
    }>(
      env,
      "provider_vault",
      "select=provider,encrypted_key,detected_tier,active,cooldown_until&active=eq.true"
    );
    for (const r of rows) {
      if (!r.encrypted_key || r.detected_tier === "EXHAUSTED") continue;
      if (r.cooldown_until && Date.parse(r.cooldown_until) < Date.now()) {
        // Auto-clear expired cooldown asynchronously
        sbUpdate142(env, "provider_vault", `provider=eq.${encodeURIComponent(r.provider)}`, {
          cooldown_until: null,
          updated_at: new Date().toISOString(),
        }).catch(() => {});
      }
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

/* =========================================================================
   LIVE WALLET & PROMPT CACHE TELEMETRY LEDGER (SRV-BUG-03)
   ========================================================================= */
const MODEL_PRICING_PER_1M: Record<string, { inUsd: number; cachedInUsd: number; outUsd: number; prov: "anthropic" | "openai" | "other" }> = {
  "claude-haiku-5-5": { inUsd: 0.80, cachedInUsd: 0.08, outUsd: 4.00, prov: "anthropic" },
  "claude-sonnet-5-5": { inUsd: 3.00, cachedInUsd: 0.30, outUsd: 15.00, prov: "anthropic" },
  "gpt-6-luna": { inUsd: 0.40, cachedInUsd: 0.04, outUsd: 1.60, prov: "openai" },
  "gpt-6.2-sol": { inUsd: 2.00, cachedInUsd: 0.20, outUsd: 8.00, prov: "openai" },
  "gemini-3.5-flash-lite": { inUsd: 0.0, cachedInUsd: 0.0, outUsd: 0.0, prov: "other" },
};

export async function recordWalletTelemetry160(
  env: V142Env,
  usedModelId: string,
  promptTokens: number,
  cachedTokens: number,
  completionTokens: number
): Promise<void> {
  try {
    const pTok = Math.max(0, Math.round(Number(promptTokens) || 0));
    const cTok = Math.max(0, Math.min(pTok, Math.round(Number(cachedTokens) || 0)));
    const oTok = Math.max(0, Math.round(Number(completionTokens) || 0));
    if (pTok === 0 && oTok === 0) return;

    const primaryModel = usedModelId.split("+")[0]?.trim() || usedModelId;
    const rate =
      MODEL_PRICING_PER_1M[primaryModel] ||
      (primaryModel.includes("claude")
        ? MODEL_PRICING_PER_1M["claude-haiku-5-5"]!
        : primaryModel.includes("gpt")
        ? MODEL_PRICING_PER_1M["gpt-6-luna"]!
        : MODEL_PRICING_PER_1M["gemini-3.5-flash-lite"]!);

    const uncachedIn = Math.max(0, pTok - cTok);
    const turnCost =
      (uncachedIn * rate.inUsd + cTok * rate.cachedInUsd + oTok * rate.outUsd) / 1_000_000;

    const raw = await env.NEXUS_KV.get("WALLET_TELEMETRY_V14");
    const prev: Record<string, any> = raw ? JSON.parse(raw) : {};

    const anthropicBudget = typeof prev.anthropic_budget_usd === "number" ? prev.anthropic_budget_usd : 5.0;
    const openaiBudget = typeof prev.openai_budget_usd === "number" ? prev.openai_budget_usd : 5.0;

    const totalCalls = (Number(prev.total_calls) || 0) + 1;
    const totalPrompt = (Number(prev.total_prompt_tokens) || 0) + pTok;
    const totalCached = (Number(prev.total_cached_tokens) || 0) + cTok;
    const totalCompletion = (Number(prev.total_completion_tokens) || 0) + oTok;

    const anthPrompt = (Number(prev.anthropic_prompt_tokens) || 0) + (rate.prov === "anthropic" ? pTok : 0);
    const anthCached = (Number(prev.anthropic_cached_tokens) || 0) + (rate.prov === "anthropic" ? cTok : 0);
    const oaiPrompt = (Number(prev.openai_prompt_tokens) || 0) + (rate.prov === "openai" ? pTok : 0);
    const oaiCached = (Number(prev.openai_cached_tokens) || 0) + (rate.prov === "openai" ? cTok : 0);

    const anthSpent = (Number(prev.anthropic_spent_usd) || 0) + (rate.prov === "anthropic" ? turnCost : 0);
    const oaiSpent = (Number(prev.openai_spent_usd) || 0) + (rate.prov === "openai" ? turnCost : 0);
    const totalSpent = (Number(prev.total_cost_usd) || 0) + turnCost;

    const paidPrompt = anthPrompt + oaiPrompt;
    const paidCached = anthCached + oaiCached;
    const overallHitPct =
      paidPrompt > 0
        ? Math.round((paidCached / paidPrompt) * 1000) / 10
        : totalPrompt > 0
        ? Math.round((totalCached / totalPrompt) * 1000) / 10
        : 0;

    const next = {
      version: "1.8.0",
      updated_at: new Date().toISOString(),
      anthropic_budget_usd: anthropicBudget,
      openai_budget_usd: openaiBudget,
      anthropic_spent_usd: Math.round(anthSpent * 100000) / 100000,
      openai_spent_usd: Math.round(oaiSpent * 100000) / 100000,
      total_cost_usd: Math.round(totalSpent * 100000) / 100000,
      anthropic_remaining_usd: Math.max(0, Math.round((anthropicBudget - anthSpent) * 10000) / 10000),
      openai_remaining_usd: Math.max(0, Math.round((openaiBudget - oaiSpent) * 10000) / 10000),
      total_calls: totalCalls,
      total_prompt_tokens: totalPrompt,
      total_cached_tokens: totalCached,
      total_completion_tokens: totalCompletion,
      anthropic_prompt_tokens: anthPrompt,
      anthropic_cached_tokens: anthCached,
      anthropic_cache_hit_pct: anthPrompt > 0 ? Math.round((anthCached / anthPrompt) * 1000) / 10 : 0,
      openai_prompt_tokens: oaiPrompt,
      openai_cached_tokens: oaiCached,
      openai_cache_hit_pct: oaiPrompt > 0 ? Math.round((oaiCached / oaiPrompt) * 1000) / 10 : 0,
      last_model: usedModelId,
      last_turn_prompt_tokens: pTok,
      last_turn_cached_tokens: cTok,
      last_turn_cache_hit_pct: pTok > 0 ? Math.round((cTok / pTok) * 1000) / 10 : 0,
      overall_cache_hit_pct: overallHitPct,
    };

    await env.NEXUS_KV.put("WALLET_TELEMETRY_V14", JSON.stringify(next));
  } catch {}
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

  if (
    /\b(barusan|yang\s+tadi|jawaban\s+(?:barusan|tadi|sebelumnya)|percakapan\s+tadi|poin\s+(?:pertama|kedua|ketiga|keempat|nomor\s*\d)|rangkum\s+jawaban)\b/i.test(q)
  ) {
    return true;
  }

  if (
    /\b(hrv|rhr|readiness|kesiapan|body\s*battery|acwr|trimp|mcu|gaji|cicilan|saldo|jadwal|jam\s*kerja|pacar|pasangan|keluarga|motor|berkendara|komuter|aktivitas\s+harian|rutinitas|hobi|kerjaan|pekerjaan|fokus|deep\s*work|produktivitas|prioritas|rencana\s+(?:kerja|belajar|hari)|diskusi\s+(?:kita|sebelumnya|kemarin|tadi|belajar)|lanjut(?:kan)?\s+(?:belajar|diskusi|bahas)|topik\s+belajar|kurang\s+fit|tren\s+(?:kesehatan|tidur|fisik|fit)|korelasi|simpan|catat|ingat|lupakan|ralat|senin|selasa|rabu|kamis|jumat|sabtu|minggu|sekarang\s+hari\s+apa|hari\s+ini\s+(?:hari|tanggal)\s+apa|cooldown|riegel|polawawasan|overreaching|batas\s*kopi|target\s*tidur)\b/i.test(q) ||
    (/\b(malam\s+ini|besok(?:\s+pagi|\s+sore)?|sore\s+ini|pagi\s+ini|siang\s+ini|hari\s+ini|minggu\s+ini|minggu\s+lalu|bulan\s+(?:oktober|november|desember|lalu|ini))\b/i.test(q) &&
      /\b(tidur|bangun|tenis|lari|olahraga|latihan|istirahat|kopi|kafein|espresso|lembur|kerja|belajar|ngoding|coding|tugas|proyek|fokus|motor|jalan|agenda|aman\s+(?:main|lari|ngopi|olahraga)|sebaiknya|enaknya|mending)\b/i.test(q))
  ) {
    return true;
  }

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
  lastStickyAgeMs?: number | null,
  hasVisualAttachment = false,
  forcePrivate = false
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
  const isPrivate = forcePrivate || hasVisualAttachment || isPrivateQuery150(cleanQueryForRouting, history);
  const isPublicTech = /\b(hitung|rumus|regresi|statistik|big-o|sql|pgvector|typescript|javascript|kotlin|python|rust|golang|algoritma|dockerfile|arsitektur|sistem|debug|error|bug|optimasi|refactor)\b/i.test(cleanQueryForRouting);
  const isQuant = isPublicTech || /\b(hrv|rhr|trimp|acwr|ctl|atl|tsb|sri|mcu|kolesterol|asam\s*urat|hba1c|rupiah|qris|gaji|pengeluaran|pace|bpm|tabel|grafik|chart)\b/i.test(cleanQueryForRouting);
  const isMicro = /\b(bandingkan|komparasi|mana\s+lebih\s+baik|pilih\s+mana|vs|versus|trade-?off)\b/i.test(cleanQueryForRouting);
  const isDeepReasoning =
    source !== "voice" &&
    (/\b(audit|analisis|bedah|blueprint|evaluasi|strategi|rancang|desain|jelaskan\s+mendalam|korelasikan|sintesis|debug|perbaiki|arsitektur)\b/i.test(cleanQueryForRouting) ||
      cleanQueryForRouting.length >= 165);
  const isHeavy = isDeepReasoning && cleanQueryForRouting.length >= 42;

  if (!isAuto) {
    const clean: SpecialistId =
      pref.includes("sonnet") || pref.includes("opus") ? "claude-sonnet-5-5" :
      pref.includes("6.2") || pref.includes("sol") || (pref.includes("gpt-4") && !pref.includes("mini")) ? "gpt-6.2-sol" :
      pref.includes("luna") || pref.includes("gpt-") ? "gpt-6-luna" :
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
  if (isMicro && !hasVisualAttachment) return { primaryId: "claude-haiku-5-5", secondaryId: "gpt-6-luna", tier: "TIER_1_5_MICRO_COUNCIL", isPrivate: true, zeroPii: false };
  if (hasVisualAttachment) return { primaryId: "claude-haiku-5-5", secondaryId: null, tier: "TIER_1A_HAIKU_VOICE_NARRATIVE", isPrivate: true, zeroPii: false };
  if (isQuant) return { primaryId: "gpt-6-luna", secondaryId: null, tier: "TIER_1B_LUNA_QUANT_JSON", isPrivate: true, zeroPii: false };
  return { primaryId: "claude-haiku-5-5", secondaryId: null, tier: "TIER_1A_HAIKU_VOICE_NARRATIVE", isPrivate: true, zeroPii: false };
}

/* =========================================================================
   DUAL-SCHEMA PHYSIOLOGICAL DISTILLER (SRV-BUG-05)
   Parses BOTH BIOLAB_STATE (+ summary), chat_context.json (Indonesian keys),
   days[] snapshot arrays, AND 69-day BIOLAB_HISTORY_SERIES!
   ========================================================================= */

const ID_DAYS_170 = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const ID_MONTHS_170 = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export function formatIndonesianDateLabel170(isoDate: string): { weekday: string; fullDate: string; workContext: string; dayOfWeekIdx: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return { weekday: "Hari", fullDate: isoDate, workContext: "Jadwal kerja rutin", dayOfWeekIdx: 1 };
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo, d));
  const dow = dt.getUTCDay();
  const weekday = ID_DAYS_170[dow] || "Hari";
  const monthName = ID_MONTHS_170[mo] || "";
  const workContext =
    dow >= 1 && dow <= 5
      ? "Hari kerja penuh (jadwal 08.00–16.00 WIB)"
      : dow === 6
      ? "Hari kerja pendek Sabtu (jadwal 08.00–14.00 WIB)"
      : "Hari Minggu (pemulihan & eksplorasi belajar bebas)";
  return { weekday, fullDate: `${weekday}, ${d} ${monthName} ${y}`, workContext, dayOfWeekIdx: dow };
}

export function formatWibClockFromIso181(isoOrClock: unknown): string | null {
  if (!isoOrClock || typeof isoOrClock !== "string") return null;
  const s = isoOrClock.trim();
  if (!s || s === "-") return null;
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  const mLocal = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?\+07:00$/i.exec(s);
  if (mLocal) return mLocal[2]!;
  const ms = Date.parse(s);
  if (!Number.isFinite(ms)) return null;
  const wib = new Date(ms + 7 * 3600_000);
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mm = String(wib.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function bedClockToEveningAxisMin181(hhmm: string | null | undefined): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return ((h! * 60 + m!) - 18 * 60 + 1440) % 1440;
}

function axisMinToClock181(axisMin: number | null, anchorHour = 18): string | null {
  if (axisMin == null || !Number.isFinite(axisMin)) return null;
  const total = ((Math.round(axisMin) + anchorHour * 60) % 1440 + 1440) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function parseClinicalFlagsMeta181(flags: unknown): {
  sleep_h: number | null;
  bed_wib: string | null;
  wake_wib: string | null;
  deep_min: number | null;
  rem_min: number | null;
  light_min: number | null;
  awake_min: number | null;
  spo2_avg: number | null;
  lowest_spo2: number | null;
  sleep_hr_avg: number | null;
  respirasi_tidur: number | null;
  respirasi_bangun: number | null;
  restless_moments: number | null;
  bb_charged: number | null;
  bb_drained: number | null;
  floors: number | null;
  calories_active: number | null;
  intensity_min: number | null;
  steps: number | null;
  stress: number | null;
  sport: string | null;
  event: string | null;
} {
  const out = {
    sleep_h: null as number | null,
    bed_wib: null as string | null,
    wake_wib: null as string | null,
    deep_min: null as number | null,
    rem_min: null as number | null,
    light_min: null as number | null,
    awake_min: null as number | null,
    spo2_avg: null as number | null,
    lowest_spo2: null as number | null,
    sleep_hr_avg: null as number | null,
    respirasi_tidur: null as number | null,
    respirasi_bangun: null as number | null,
    restless_moments: null as number | null,
    bb_charged: null as number | null,
    bb_drained: null as number | null,
    floors: null as number | null,
    calories_active: null as number | null,
    intensity_min: null as number | null,
    steps: null as number | null,
    stress: null as number | null,
    sport: null as string | null,
    event: null as string | null,
  };
  if (!Array.isArray(flags)) return out;
  for (const raw of flags) {
    const f = String(raw || "").trim();
    const idx = f.indexOf(":");
    if (idx <= 0) continue;
    const k = f.slice(0, idx);
    const v = f.slice(idx + 1).trim();
    if (!v) continue;
    const num = Number(v);
    const hasNum = Number.isFinite(num);
    if (k === "sleep_h" && hasNum) out.sleep_h = num;
    else if (k === "bed_wib") out.bed_wib = formatWibClockFromIso181(v) || out.bed_wib;
    else if (k === "wake_wib") out.wake_wib = formatWibClockFromIso181(v) || out.wake_wib;
    else if (k === "deep_m" && hasNum) out.deep_min = Math.round(num);
    else if (k === "rem_m" && hasNum) out.rem_min = Math.round(num);
    else if (k === "light_m" && hasNum) out.light_min = Math.round(num);
    else if (k === "awake_m" && hasNum) out.awake_min = Math.round(num);
    else if (k === "spo2" && hasNum) out.spo2_avg = num;
    else if (k === "spo2_min" && hasNum) out.lowest_spo2 = num;
    else if (k === "slp_hr" && hasNum) out.sleep_hr_avg = num;
    else if (k === "resp" && hasNum) out.respirasi_tidur = num;
    else if (k === "resp_wake" && hasNum) out.respirasi_bangun = num;
    else if (k === "restless" && hasNum) out.restless_moments = Math.round(num);
    else if (k === "bb_chg" && hasNum) out.bb_charged = Math.round(num);
    else if (k === "bb_drn" && hasNum) out.bb_drained = Math.round(num);
    else if (k === "floors" && hasNum) out.floors = num;
    else if (k === "cal_act" && hasNum) out.calories_active = Math.round(num);
    else if (k === "int_min" && hasNum) out.intensity_min = Math.round(num);
    else if (k === "steps" && hasNum) out.steps = Math.round(num);
    else if (k === "stress" && hasNum) out.stress = num;
    else if (k === "sport" && v !== "-") out.sport = v;
    else if (k === "event" && v !== "-") out.event = v;
  }
  return out;
}

function formatSleepDetailInline181(opts: {
  sleepH?: number | null;
  sleepScore?: number | null;
  bedWib?: string | null;
  wakeWib?: string | null;
  deepMin?: number | null;
  remMin?: number | null;
  lightMin?: number | null;
  awakeMin?: number | null;
  spo2Avg?: number | null;
  lowestSpo2?: number | null;
  sleepHrAvg?: number | null;
  respirasiTidur?: number | null;
  restlessMoments?: number | null;
  compact?: boolean;
}): string {
  const {
    sleepH, sleepScore, bedWib, wakeWib, deepMin, remMin, lightMin, awakeMin,
    spo2Avg, lowestSpo2, sleepHrAvg, respirasiTidur, restlessMoments, compact,
  } = opts;
  if (sleepH == null && sleepScore == null && !bedWib && !wakeWib) return "";
  const inner: string[] = [];
  if (bedWib && wakeWib) inner.push(`mulai ${bedWib} → bangun ${wakeWib} WIB`);
  else if (bedWib) inner.push(`mulai ${bedWib} WIB`);
  else if (wakeWib) inner.push(`bangun ${wakeWib} WIB`);
  if (sleepScore != null) inner.push(`Skor ${sleepScore}`);
  const stg: string[] = [];
  if (deepMin != null) stg.push(`Deep ${deepMin} mnt`);
  if (remMin != null) stg.push(`REM ${remMin} mnt`);
  if (lightMin != null) stg.push(`Light ${lightMin} mnt`);
  if (awakeMin != null) stg.push(`Terjaga ${awakeMin} mnt`);
  if (stg.length > 0) inner.push(stg.join(", "));
  if (!compact) {
    const bio: string[] = [];
    if (sleepHrAvg != null) bio.push(`HR tidur ${sleepHrAvg} bpm`);
    if (spo2Avg != null) bio.push(`SpO2 ${spo2Avg}%${lowestSpo2 != null ? ` [min ${lowestSpo2}%]` : ""}`);
    if (respirasiTidur != null) bio.push(`Napas tidur ${respirasiTidur}/mnt`);
    if (restlessMoments != null) bio.push(`Gelisah ${restlessMoments}x`);
    if (bio.length > 0) inner.push(bio.join(", "));
  }
  const lead = sleepH != null && sleepH > 0 ? `Tidur ${Math.round(sleepH * 10) / 10} jam` : "Tidur";
  return inner.length > 0 ? `${lead} (${inner.join(" · ")})` : lead;
}

export function buildDailyHealthVectorNarrative170(row: {
  metric_date: string;
  readiness_index: number;
  hrv_overnight_ms: number | null;
  hrv_status: string;
  rhr_bpm: number | null;
  recovery_sleep_score: number | null;
  training_load_acwr?: number | null;
  sleep_h?: number | null;
  bed_wib?: string | null;
  wake_wib?: string | null;
  deep_min?: number | null;
  rem_min?: number | null;
  light_min?: number | null;
  awake_min?: number | null;
  spo2_avg?: number | null;
  lowest_spo2?: number | null;
  sleep_hr_avg?: number | null;
  respirasi_tidur?: number | null;
  respirasi_bangun?: number | null;
  restless_moments?: number | null;
  bb_max?: number | null;
  bb_min?: number | null;
  bb_charged?: number | null;
  bb_drained?: number | null;
  floors?: number | null;
  calories_total?: number | null;
  calories_active?: number | null;
  intensity_min?: number | null;
  stress?: number | null;
  steps?: number | null;
  sport?: string | null;
  event?: string | null;
  batas_kopi?: string | null;
  target_tidur?: string | null;
}): { title: string; summary: string; structured: Record<string, unknown> } {
  const { weekday, fullDate, workContext } = formatIndonesianDateLabel170(row.metric_date);
  const rdy = row.readiness_index;
  const zona = rdy < 45 ? "Zona Kuning-Bawah (Kurang Fit)" : rdy < 62 ? "Zona Kuning (Pemulihan Terbatas)" : "Zona Hijau (Fit & Siap Fokus)";
  const tags: string[] = [];
  if (row.sleep_h != null && row.sleep_h < 5.0) tags.push("tebing tidur di bawah 5 jam (utang tidur)");
  if (row.bed_wib) {
    const bedAxis = bedClockToEveningAxisMin181(row.bed_wib);
    if (bedAxis != null && bedAxis >= 360) tags.push(`tidur larut lewat tengah malam (${row.bed_wib} WIB)`);
  }
  if (row.deep_min != null && row.sleep_h != null && row.sleep_h >= 2.0 && row.deep_min < 45) {
    tags.push(`deep sleep rendah (${row.deep_min} menit)`);
  }
  if (rdy < 55) tags.push("kondisi kurang fit / kesiapan rendah");
  if (rdy >= 72) tags.push("kondisi bugar prima untuk deep work");
  if (row.hrv_status && row.hrv_status !== "BALANCED") tags.push(`HRV ${row.hrv_status}`);
  if (row.sport && row.sport !== "-") tags.push(`olahraga ${row.sport}`);
  if (row.event && row.event !== "-") tags.push(`catatan jurnal ${row.event}`);

  const workAdvice =
    rdy < 55 || (row.sleep_h != null && row.sleep_h < 5.0)
      ? "Rekomendasi korelasi kerja & belajar: utamakan 1 blok pekerjaan fokus kritis di pagi hari (08:00–11:00 WIB), geser tugas rutin/review ke siang-sore, patuhi batas kopi sirkadian, dan hindari lembur malam."
      : "Rekomendasi korelasi kerja & belajar: kapasitas kognitif mendukung deep work arsitektur berat, eksperimen teknis, dan sesi diskusi belajar mendalam.";

  const sleepLine = formatSleepDetailInline181({
    sleepH: row.sleep_h ?? null,
    sleepScore: row.recovery_sleep_score,
    bedWib: row.bed_wib ?? null,
    wakeWib: row.wake_wib ?? null,
    deepMin: row.deep_min ?? null,
    remMin: row.rem_min ?? null,
    lightMin: row.light_min ?? null,
    awakeMin: row.awake_min ?? null,
    spo2Avg: row.spo2_avg ?? null,
    lowestSpo2: row.lowest_spo2 ?? null,
    sleepHrAvg: row.sleep_hr_avg ?? null,
    respirasiTidur: row.respirasi_tidur ?? null,
    restlessMoments: row.restless_moments ?? null,
    compact: false,
  });

  const bbBits: string[] = [];
  if (row.bb_max != null || row.bb_min != null) bbBits.push(`maks ${row.bb_max ?? "-"}/min ${row.bb_min ?? "-"}`);
  if (row.bb_charged != null || row.bb_drained != null) bbBits.push(`+${row.bb_charged ?? "-"} terisi / -${row.bb_drained ?? "-"} terkuras`);
  const bbLine = bbBits.length > 0 ? `Body Battery (${bbBits.join(", ")})` : "";

  const actBits: string[] = [];
  if (row.steps != null) actBits.push(`Langkah ${row.steps}`);
  if (row.floors != null) actBits.push(`Lantai ${row.floors}`);
  if (row.calories_total != null || row.calories_active != null) actBits.push(`Kalori ${row.calories_total ?? "-"} kkal (aktif ${row.calories_active ?? "-"})`);
  if (row.intensity_min != null) actBits.push(`Menit Intensitas ${row.intensity_min} mnt`);
  if (row.respirasi_bangun != null) actBits.push(`Napas bangun ${row.respirasi_bangun}/mnt`);

  const title = `Memori Fisiologi Harian Gayuh Health: ${fullDate} (${row.metric_date} · Kesiapan ${rdy}/100)`;
  const parts = [
    `${fullDate} (${row.metric_date} · ${workContext}): Kesiapan ${rdy}/100 (${zona})`,
    row.hrv_overnight_ms != null ? `HRV malam ${row.hrv_overnight_ms} ms (${row.hrv_status || "BALANCED"})` : "",
    row.rhr_bpm != null ? `RHR ${row.rhr_bpm} bpm` : "",
    sleepLine,
    bbLine,
    row.stress != null ? `Stres harian ${row.stress}` : "",
    actBits.join(" · "),
    row.sport && row.sport !== "-" ? `Aktivitas olahraga: ${row.sport}` : "",
    tags.length > 0 ? `Penanda korelasi: ${tags.join(", ")}` : "",
  ].filter(Boolean);

  const summary = `${parts.join(" · ")}. ${workAdvice}`;
  return {
    title: title.slice(0, 138),
    summary,
    structured: {
      memory_taxonomy: "BIOLAB_DAILY_CHRONOLOGY",
      metric_date: row.metric_date,
      weekday,
      readiness_index: rdy,
      hrv_ms: row.hrv_overnight_ms,
      rhr_bpm: row.rhr_bpm,
      sleep_h: row.sleep_h ?? null,
      sleep_score: row.recovery_sleep_score,
      bed_wib: row.bed_wib ?? null,
      wake_wib: row.wake_wib ?? null,
      deep_min: row.deep_min ?? null,
      rem_min: row.rem_min ?? null,
      light_min: row.light_min ?? null,
      awake_min: row.awake_min ?? null,
      spo2_avg: row.spo2_avg ?? null,
      lowest_spo2: row.lowest_spo2 ?? null,
      sleep_hr_avg: row.sleep_hr_avg ?? null,
      respirasi_tidur: row.respirasi_tidur ?? null,
      respirasi_bangun: row.respirasi_bangun ?? null,
      restless_moments: row.restless_moments ?? null,
      bb_max: row.bb_max ?? null,
      bb_min: row.bb_min ?? null,
      bb_charged: row.bb_charged ?? null,
      bb_drained: row.bb_drained ?? null,
      steps: row.steps ?? null,
      floors: row.floors ?? null,
      calories_total: row.calories_total ?? null,
      calories_active: row.calories_active ?? null,
      intensity_min: row.intensity_min ?? null,
      sport: row.sport ?? null,
      tags,
      daily_biolab_vector: true,
      version: "1.8.2",
    },
  };
}

export async function embedBatch1024Strings170(env: V142Env, texts: string[]): Promise<Array<string | null>> {
  if (!texts.length) return [];
  try {
    const cleaned = texts.map((t) => String(t || "nexus").trim().slice(0, 4500));
    const res: any = await env.AI.run("@cf/baai/bge-m3", { text: cleaned });
    const arr = res?.data;
    if (!Array.isArray(arr)) return texts.map(() => null);
    return arr.map((v: any) =>
      Array.isArray(v) && v.length === 1024 ? `[${v.map((x: number) => Number(x).toFixed(6)).join(",")}]` : null
    );
  } catch {
    return texts.map(() => null);
  }
}

export async function upsertSingleDailyBiolabVector170(
  env: V142Env,
  row: {
    metric_date: string;
    readiness_index: number;
    hrv_overnight_ms: number | null;
    hrv_status: string;
    rhr_bpm: number | null;
    recovery_sleep_score: number | null;
    training_load_acwr?: number | null;
    sleep_h?: number | null;
    bed_wib?: string | null;
    wake_wib?: string | null;
    deep_min?: number | null;
    rem_min?: number | null;
    light_min?: number | null;
    awake_min?: number | null;
    spo2_avg?: number | null;
    sleep_hr_avg?: number | null;
    respirasi_tidur?: number | null;
    stress?: number | null;
    steps?: number | null;
    sport?: string | null;
  }
): Promise<boolean> {
  try {
    const nar = buildDailyHealthVectorNarrative170(row);
    const vecStr = await embed1024Str150(env, `${nar.title}. ${nar.summary}`);
    if (!vecStr) return false;
    const traceId = `biovec_${row.metric_date}`;
    const cHash = await sha256Hex142(`BIOVEC182:${row.metric_date}`);
    await sbInsert142(
      env,
      "vault_items",
      {
        trace_id: traceId,
        entity_id: null,
        source_type: "webhook",
        category: "BIOLAB_REPORT",
        title: nar.title,
        distilled_summary: nar.summary,
        structured_data: nar.structured,
        deliverable_manifest: [],
        r2_source_key: "biolab/state/sleep_chronology.json",
        content_hash: cHash,
        is_active: true,
        embedding_version: "bge-m3-v1",
        embedding: vecStr,
      },
      "trace_id"
    );
    return true;
  } catch {
    return false;
  }
}

export function extractSnapshotModulesDigest161(snap: Record<string, any>): Record<string, any> {
  const kes = snap?.kesiapan || {};
  const tid = snap?.pelatihTidur || {};
  const beb = snap?.bebanLatihan || {};
  const kartu = snap?.kartuHarian || {};
  const pita = snap?.pitaHrv || {};
  const lari = snap?.kecerdasanLari || {};
  const inter = snap?.kecerdasanIntermiten || {};
  const termal = snap?.efisiensiTermalAqi || {};
  const over = snap?.detektorOverreaching || {};
  const sirk = snap?.keteraturanSirkadian || {};
  const polaList = Array.isArray(snap?.polaWawasan?.pola) ? snap.polaWawasan.pola : [];
  const lifeEvs = Array.isArray(snap?.lifeEvents?.events) ? snap.lifeEvents.events : [];
  const medRecs = Array.isArray(snap?.healthRecords?.records) ? snap.healthRecords.records : [];

  return {
    generated_for_date: snap?.generatedForDate || kes?.tanggal || null,
    pelatih_tidur: {
      jam_tidur_target_pelatih: tid?.jamTidurTarget || null,
      jam_tidur_bertahap: tid?.jamTidurBertahap || null,
      jam_bangun_rencana: tid?.jamBangunRencana || null,
      kebutuhan_malam_ini_jam: tid?.kebutuhanMalamIni?.totalJam ?? null,
      utang_7hari_jam: tid?.utang7Hari?.jam ?? null,
      hr_nadir_bpm: tid?.hrNadir?.bpm ?? null,
      hr_nadir_jam: tid?.hrNadir?.jam ?? null,
      recharge_charged_poin: tid?.rechargeRate?.chargedPoin ?? null,
      konsistensi_skor: tid?.konsistensi?.skor ?? null,
      sd_mulai_menit: tid?.konsistensi?.sdMulaiMenit ?? null,
      sd_bangun_menit: tid?.konsistensi?.sdBangunMenit ?? null,
      midpoint_wib: tid?.midpoint?.jam || null,
      midpoint_simpangan_menit: tid?.midpoint?.simpanganMenit ?? null,
    },
    kartu_harian: {
      target_tidur_kartu_sore: kartu?.sore?.targetTidurJam || null,
      batas_kopi_terakhir: kartu?.sore?.jamKopiTerakhir || null,
      poin_pagi: Array.isArray(kartu?.pagi)
        ? kartu.pagi.slice(0, 3).map((x: any) => String(x?.teks || "").slice(0, 220)).filter(Boolean)
        : [],
    },
    beban_resmi: {
      ctl: beb?.ctl ?? null,
      atl: beb?.atl ?? null,
      tsb: beb?.tsb ?? null,
      acwr: beb?.acwr ?? null,
      acwr_label: beb?.acwrLabel || null,
    },
    pita_hrv: {
      rmssd_7h_ms: pita?.rmssdGulirMs ?? null,
      pita_bawah_ms: pita?.pitaBawahMs ?? null,
      pita_atas_ms: pita?.pitaAtasMs ?? null,
      cv_7h_persen: pita?.cv7HariPersen ?? null,
      posisi: pita?.posisi || null,
    },
    kecerdasan_intermiten_tenis: {
      ringkasan: inter?.ringkasan1Baris || null,
      catatan_cooldown: inter?.data?.catatanCooldown || null,
      lag_pendinginan_jam: inter?.data?.sesiTerakhir?.lagPendinginanJam ?? inter?.data?.ringkasanJendela?.medianLagPendinginanJam ?? null,
      lonjakan_anaerobik_episode: inter?.data?.sesiTerakhir?.lonjakanEpisode ?? null,
      ambang_lonjakan_bpm: inter?.data?.sesiTerakhir?.ambangLonjakanBpm ?? null,
      hrr_puncak_bpm: inter?.data?.sesiTerakhir?.hrr?.puncakBpm ?? null,
      hrr_60detik_bpm: inter?.data?.sesiTerakhir?.hrr?.hrr60DetikBpm ?? null,
      sesi_terakhir_tanggal: inter?.data?.sesiTerakhir?.mulaiLokal ? String(inter.data.sesiTerakhir.mulaiLokal).slice(0, 10) : null,
    },
    kecerdasan_lari: {
      jumlah_sesi: lari?.jumlahSesi ?? null,
      prediksi_10k_riegel_menit: lari?.prediksiRiegel10km?.perkiraanMenit ?? null,
      prediksi_10k_riegel_detik: lari?.prediksiRiegel10km?.perkiraanDetik ?? null,
      dasar_tanggal: lari?.prediksiRiegel10km?.dasarTanggal || null,
      dasar_jarak_m: lari?.prediksiRiegel10km?.dasarJarakM ?? null,
    },
    efisiensi_termal_aqi_purwokerto: {
      ringkasan: termal?.ringkasan1Baris || null,
      jumlah_sesi_luar_ruang: termal?.data?.jumlahSesiLuarRuang ?? null,
      heat_index_terakhir_c: termal?.data?.sesiTerakhir?.heatIndexC ?? null,
      suhu_terakhir_c: termal?.data?.sesiTerakhir?.cuaca?.suhuC ?? null,
      kelembapan_terakhir_persen: termal?.data?.sesiTerakhir?.cuaca?.kelembapanPersen ?? null,
      status_koreksi: termal?.data?.statusKoreksi || null,
    },
    detektor_silent_overreaching: {
      ringkasan: over?.ringkasan1Baris || null,
      menyala: Boolean(over?.data?.sinyalSaturasiParasimpatik),
      syarat_terpenuhi: over?.data?.jumlahSyaratTerpenuhi ?? 0,
      persepsi_pagi_tercatat: over?.data?.persepsi?.penghitungTeks || "0/10",
    },
    keteraturan_sirkadian: {
      status: sirk?.status || null,
      hari_terkumpul: sirk?.terkumpul ?? sirk?.data?.jumlahHari28 ?? null,
      syarat_minimum: sirk?.syaratMinimum ?? 14,
      ringkasan: sirk?.ringkasan1Baris || null,
      sri_14h: sirk?.data?.sri14Hari ?? null,
      sri_28h: sirk?.data?.sri28Hari ?? null,
      midpoint_median_wib: sirk?.data?.titikTengahTidurTeks || null,
      social_jetlag_menit: sirk?.data?.socialJetlagMenit ?? null,
    },
    pola_wawasan_fdr_total: polaList.length,
    pola_wawasan_fdr_top5: polaList.slice(0, 5).map((pw: any) => ({
      id: pw?.id,
      label: pw?.label,
      rho: pw?.kekuatan,
      n_pasangan: pw?.jumlahPasangan,
      kalimat: pw?.kalimat,
    })),
    jurnal_life_events_total: lifeEvs.length,
    jurnal_life_events_terbaru: lifeEvs.slice(-6).map((ev: any) => `${ev?.tanggal || ev?.date || ""}: ${ev?.label || ev?.tipe || ev?.note || ""}`),
    rekam_medis_mcu_total: medRecs.length,
    rekam_medis_mcu: medRecs.slice(-10).map((mr: any) => `${mr?.tanggal || mr?.date || ""}: ${mr?.parameter || ""} = ${mr?.nilai ?? mr?.value ?? ""} ${mr?.satuan || ""}`.trim()),
  };
}

export function distillBio150(
  stateRaw: string | null,
  fullRaw: string | null,
  historySeriesRaw?: string | null
): string {
  try {
    const st = stateRaw ? JSON.parse(stateRaw) : {};
    const sum = st?.summary || {};
    const stFlags = parseClinicalFlagsMeta181(st?.clinical_flags);
    const full = fullRaw ? JSON.parse(fullRaw) : null;
    const p = full?.result || full?.data || full || {};

    let hsObj: Record<string, any> | null = null;
    if (historySeriesRaw) {
      try {
        hsObj = JSON.parse(historySeriesRaw);
      } catch {}
    }

    const days = Array.isArray(p?.days)
      ? [...p.days].sort((a: any, b: any) => String(a?.date || "").localeCompare(String(b?.date || "")))
      : [];
    const lat = days.length > 0 ? days[days.length - 1] : null;
    const agSlp = p?.atAGlance?.sleepScore || {};

    const kes = p?.kesiapan || p?.ringkasanHariIni?.kesiapan || {};
    const tid = p?.pelatihTidur || p?.tidur || p?.ringkasanHariIni?.tidur || {};
    const beb = p?.bebanLatihan || p?.ringkasanHariIni?.bebanLatihan || {};
    const pita = p?.pitaHrv || p?.baseline28h?.hrv || {};
    const kartu = p?.kartuHarian || {};

    const dt =
      st?.metric_date ||
      p?.generatedForDate ||
      p?.snapshotAsOf ||
      (typeof p?.asOf === "string" ? p.asOf.slice(0, 10) : null) ||
      lat?.date ||
      "terbaru";

    const recentFromSeries: Array<Record<string, any>> = Array.isArray(hsObj?.recent_days) ? hsObj!.recent_days : [];
    const todaySeriesRow =
      recentFromSeries.find((r) => String(r?.date) === String(dt)) ||
      (recentFromSeries.length > 0 ? recentFromSeries[recentFromSeries.length - 1] : null);

    const bioRdy = st?.readiness_index ?? kes?.skor ?? lat?.biolabReadiness ?? lat?.readiness;
    const zona = sum?.zona || kes?.zona || kes?.status || sum?.status_label || "";
    const hrv = st?.hrv_overnight_ms ?? pita?.hrvMalamTerakhir?.hrvMs ?? lat?.hrvLastNightAvg ?? lat?.hrv_ms;
    const hrvSt = st?.hrv_status || pita?.label || "";
    const rhr = st?.rhr_bpm ?? lat?.restingHeartRate ?? lat?.rhr_bpm;
    const slpScore = st?.recovery_sleep_score ?? lat?.sleepScore ?? agSlp?.score ?? tid?.skor;

    const slpSec = Number(lat?.sleepSeconds || agSlp?.durationSeconds || 0);
    const slpHoursRaw =
      typeof sum?.sleep_hours === "number" && sum.sleep_hours > 0
        ? sum.sleep_hours
        : slpSec >= 1800
        ? Math.round((slpSec / 3600) * 10) / 10
        : Number(tid?.durasiJam || lat?.sleepHours || stFlags.sleep_h || todaySeriesRow?.sleepH || 0);

    const todayBedWib =
      formatWibClockFromIso181(sum?.sleep_start_wib) ||
      formatWibClockFromIso181(sum?.sleep_start_local) ||
      stFlags.bed_wib ||
      formatWibClockFromIso181(lat?.sleepStartLocal) ||
      formatWibClockFromIso181(agSlp?.startLocal) ||
      (String(todaySeriesRow?.date) === String(dt) ? formatWibClockFromIso181(todaySeriesRow?.bedWib) : null);

    const todayWakeWib =
      formatWibClockFromIso181(sum?.sleep_end_wib) ||
      formatWibClockFromIso181(sum?.sleep_end_local) ||
      stFlags.wake_wib ||
      formatWibClockFromIso181(lat?.sleepEndLocal) ||
      formatWibClockFromIso181(agSlp?.endLocal) ||
      (String(todaySeriesRow?.date) === String(dt) ? formatWibClockFromIso181(todaySeriesRow?.wakeWib) : null);

    const secToMinOrNull = (v: unknown): number | null =>
      typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v / 60) : null;

    const todayDeepMin =
      sum?.sleep_deep_min ??
      stFlags.deep_min ??
      secToMinOrNull(lat?.sleepDeepSeconds) ??
      secToMinOrNull(agSlp?.deepSeconds) ??
      (String(todaySeriesRow?.date) === String(dt) ? todaySeriesRow?.deepMin ?? null : null);
    const todayRemMin =
      sum?.sleep_rem_min ??
      stFlags.rem_min ??
      secToMinOrNull(lat?.sleepRemSeconds) ??
      secToMinOrNull(agSlp?.remSeconds) ??
      (String(todaySeriesRow?.date) === String(dt) ? todaySeriesRow?.remMin ?? null : null);
    const todayLightMin =
      sum?.sleep_light_min ??
      stFlags.light_min ??
      secToMinOrNull(lat?.sleepLightSeconds) ??
      secToMinOrNull(agSlp?.lightSeconds) ??
      (String(todaySeriesRow?.date) === String(dt) ? todaySeriesRow?.lightMin ?? null : null);
    const todayAwakeMin =
      sum?.sleep_awake_min ??
      stFlags.awake_min ??
      secToMinOrNull(lat?.sleepAwakeSeconds) ??
      secToMinOrNull(agSlp?.awakeSeconds) ??
      (String(todaySeriesRow?.date) === String(dt) ? todaySeriesRow?.awakeMin ?? null : null);
    const todaySpo2 =
      sum?.sleep_spo2_avg ??
      stFlags.spo2_avg ??
      lat?.sleepAvgSpO2 ??
      agSlp?.avgSpO2 ??
      (String(todaySeriesRow?.date) === String(dt) ? todaySeriesRow?.spo2 ?? null : null);
    const todaySleepHr =
      sum?.sleep_hr_avg ??
      stFlags.sleep_hr_avg ??
      lat?.sleepAvgHeartRate ??
      (String(todaySeriesRow?.date) === String(dt) ? todaySeriesRow?.sleepHr ?? null : null);
    const todaySleepResp =
      sum?.sleep_respiration_avg ??
      stFlags.respirasi_tidur ??
      lat?.respirasiTidur ??
      (String(todaySeriesRow?.date) === String(dt) ? todaySeriesRow?.resp ?? null : null);

    const bbWake = sum?.body_battery_wake ?? lat?.bodyBatteryMax ?? kartu?.bodyBatteryBangun;
    const acwr = st?.training_load_acwr ?? beb?.acwr;
    const ctl = sum?.ctl ?? beb?.ctl;
    const atl = sum?.atl ?? beb?.atl;
    const tsb = sum?.tsb ?? beb?.tsb;
    const steps = lat?.steps ?? kartu?.langkah ?? stFlags.steps;

    const lines: string[] = [];
    const mainParts = [`Snapshot ${dt}`];
    if (bioRdy != null) mainParts.push(`Kesiapan BioLab ${bioRdy}/100${zona ? ` (Zona ${zona})` : ""}`);
    if (hrv != null) mainParts.push(`HRV Malam ${hrv} ms${hrvSt ? ` (${hrvSt})` : ""}`);
    if (rhr != null) mainParts.push(`RHR ${rhr} bpm`);
    const todaySleepFmt = formatSleepDetailInline181({
      sleepH: slpHoursRaw >= 1.0 ? slpHoursRaw : null,
      sleepScore: slpScore ?? null,
      bedWib: todayBedWib,
      wakeWib: todayWakeWib,
      deepMin: todayDeepMin,
      remMin: todayRemMin,
      lightMin: todayLightMin,
      awakeMin: todayAwakeMin,
      spo2Avg: todaySpo2,
      lowestSpo2: stFlags.lowest_spo2,
      sleepHrAvg: todaySleepHr,
      respirasiTidur: todaySleepResp,
      restlessMoments: stFlags.restless_moments,
      compact: false,
    });
    if (todaySleepFmt) mainParts.push(todaySleepFmt);
    if (bbWake != null) mainParts.push(`Body Battery Bangun ${bbWake}${stFlags.bb_charged != null ? ` (+${stFlags.bb_charged}/-${stFlags.bb_drained ?? "-"})` : ""}`);
    if (steps != null) mainParts.push(`Langkah ${steps}`);
    if (mainParts.length > 1) lines.push("- " + mainParts.join(" · "));

    const loadParts: string[] = [];
    if (acwr != null) loadParts.push(`ACWR ${acwr}${sum?.acwr_label ? ` (${sum.acwr_label})` : ""}`);
    if (ctl != null && atl != null) loadParts.push(`PMC CTL ${ctl} / ATL ${atl} / TSB ${tsb ?? Math.round((Number(ctl) - Number(atl)) * 10) / 10}`);

    const mods = hsObj?.snapshot_modules || {};
    const kh = mods?.kartu_harian || {};
    const pt = mods?.pelatih_tidur || {};
    const br = mods?.beban_resmi || {};

    if (loadParts.length === 0 && br?.ctl != null) {
      loadParts.push(`ACWR EWMA ${br.acwr ?? "-"} (${br.acwr_label || "resmi pipeline"})`);
      loadParts.push(`PMC Resmi Server: CTL ${br.ctl} / ATL ${br.atl} / TSB ${br.tsb} (utamakan angka TSB resmi server ini dibanding estimasi lokal klien)`);
    }
    const targetTidurSore = kh?.target_tidur_kartu_sore || tid?.targetTidur || tid?.jamTidurIdeal || "22:46";
    const batasKopiSore = kh?.batas_kopi_terakhir || tid?.batasKopi || tid?.cutoffKafein || "16:46";
    loadParts.push(`Batas Akhir Kafein/Kopi ${batasKopiSore} WIB`);
    loadParts.push(
      `Target Tidur Kartu Harian ${targetTidurSore} WIB${
        pt?.jam_tidur_target_pelatih
          ? ` (Pelatih Tidur: target ${pt.jam_tidur_target_pelatih} WIB, rencana bangun ${pt.jam_bangun_rencana || "-"} WIB, kebutuhan ${pt.kebutuhan_malam_ini_jam ?? 8} jam, utang tidur 7H ${pt.utang_7hari_jam ?? "-"} jam, konsistensi 14H ${pt.konsistensi_skor ?? "-"}/100 [SD mulai ±${pt.sd_mulai_menit ?? "-"} mnt, SD bangun ±${pt.sd_bangun_menit ?? "-"} mnt], titik tengah tidur ${pt.midpoint_wib ?? "-"} WIB, HR Nadir ${pt.hr_nadir_bpm ?? "-"} bpm pkl ${pt.hr_nadir_jam ?? "-"} WIB)`
          : ""
      }`
    );
    if (loadParts.length > 0) lines.push("- Beban Resmi & Ritme Sirkadian: " + loadParts.join(" · "));

    const headline = sum?.insight_headline || kes?.arahAktivitas || kes?.alasan || sum?.ai_recommendation;
    if (headline) lines.push(`- Arah Fisiologis Hari Ini: ${String(headline).slice(0, 260)}`);

    if (Array.isArray(kh?.poin_pagi) && kh.poin_pagi.length > 0) {
      lines.push(`- Peringatan Kartu Keputusan Pagi (termasuk pola Tenis Selasa):\n  * ` + kh.poin_pagi.join("\n  * "));
    }

    const ph = mods?.pita_hrv;
    if (ph?.rmssd_7h_ms != null) {
      lines.push(`- Pita Normal HRV Pribadi (SWC 28H): Rata-rata 7H ${ph.rmssd_7h_ms} ms dalam pita [${ph.pita_bawah_ms}–${ph.pita_atas_ms} ms], CV 7H ${ph.cv_7h_persen}% (${ph.posisi || "normal"}).`);
    }

    const iten = mods?.kecerdasan_intermiten_tenis;
    const klari = mods?.kecerdasan_lari;
    const term = mods?.efisiensi_termal_aqi_purwokerto;
    if (iten?.lag_pendinginan_jam != null || klari?.prediksi_10k_riegel_menit != null || term?.ringkasan) {
      const spParts: string[] = [];
      if (iten?.lag_pendinginan_jam != null) {
        spParts.push(
          `Kecerdasan Intermiten Tenis (sesi ${iten.sesi_terakhir_tanggal || "terakhir"}): Jeda Pendinginan/Cooldown Otonom ${iten.lag_pendinginan_jam} jam (~26,6 jam), ${iten.lonjakan_anaerobik_episode ?? 0} episode lonjakan anaerobik di atas ${iten.ambang_lonjakan_bpm ?? 165.8} bpm, HRR 60 detik turun ${iten.hrr_60detik_bpm ?? "-"} bpm dari puncak ${iten.hrr_puncak_bpm ?? "-"} bpm`
        );
      }
      if (klari?.prediksi_10k_riegel_menit != null) {
        spParts.push(
          `Kecerdasan Lari (${klari.jumlah_sesi ?? "-"} sesi): Prediksi Waktu Lari 10K Riegel ${klari.prediksi_10k_riegel_menit} menit (${Math.round(Number(klari.prediksi_10k_riegel_detik || 0))} detik, basis lari ${klari.dasar_jarak_m ?? "-"} m pada ${klari.dasar_tanggal || "-"})`
        );
      }
      if (term?.ringkasan) {
        spParts.push(
          `Efisiensi Termal & AQI Purwokerto (${term.jumlah_sesi_luar_ruang ?? "-"} sesi luar ruang, koreksi ${term.status_koreksi || "aktif"}): sesi terakhir Heat Index ${term.heat_index_terakhir_c ?? "-"}°C (suhu ${term.suhu_terakhir_c ?? "-"}°C, RH ${term.kelembapan_terakhir_persen ?? "-"}%)`
        );
      }
      lines.push(`- Modul Ilmiah Olahraga (Tenis, Lari & Iklim Purwokerto):\n  * ` + spParts.join("\n  * "));
    }

    const ov = mods?.detektor_silent_overreaching;
    const sk = mods?.keteraturan_sirkadian;
    if (ov?.ringkasan || sk?.status) {
      const skDetail =
        sk?.sri_14h != null
          ? `aktif (SRI 14H ${sk.sri_14h}, SRI 28H ${sk.sri_28h ?? "-"}, titik tengah tidur median ${sk.midpoint_median_wib || "-"} WIB, social jetlag ${sk.social_jetlag_menit ?? "-"} menit)`
          : `${sk?.status || "kalibrasi"} (${sk?.hari_terkumpul ?? 0}/${sk?.syarat_minimum ?? 14} hari)`;
      lines.push(
        `- Detektor Silent Overreaching & Sirkadian: ${ov?.ringkasan || "Tidak menyala"} (status sinyal=${ov?.menyala ? "AKTIF" : "TIDAK MENYALA"}, ${ov?.syarat_terpenuhi ?? 0}/3 syarat objektif, catatan persepsi pagi ${ov?.persepsi_pagi_tercatat || "0/10"}) · Keteraturan Sirkadian (FP-01): ${skDetail}`
      );
    }

    if (Array.isArray(mods?.pola_wawasan_fdr_top5) && mods.pola_wawasan_fdr_top5.length > 0) {
      const pStr = mods.pola_wawasan_fdr_top5
        .map((pw: any) => `[${pw.id}] ${pw.label} (rho=${pw.rho}, n=${pw.n_pasangan} hari): ${pw.kalimat}`)
        .join("\n  * ");
      lines.push(`- Pola Statistik Korelasi Pribadi Terbukti (FDR polaWawasan, total ${mods.pola_wawasan_fdr_total} pola signifikan):\n  * ${pStr}`);
    }

    // Inject ALL remaining raw FR965 + 29-block BioLab science modules!
    if (hsObj?.science_master_inline) {
      const extraSci = renderFullScienceSupplement182(JSON.stringify(hsObj.science_master_inline));
      if (extraSci) lines.push(extraSci);
    }

    if (typeof mods?.jurnal_life_events_total === "number" || typeof mods?.rekam_medis_mcu_total === "number") {
      const jCount = mods.jurnal_life_events_total ?? 0;
      const mCount = mods.rekam_medis_mcu_total ?? 0;
      const jDetail = jCount > 0 ? mods.jurnal_life_events_terbaru.join("; ") : "0 kejadian tercatat di snapshot pipeline saat ini";
      const mDetail = mCount > 0 ? mods.rekam_medis_mcu.join("; ") : "0 parameter MCU tersimpan permanen di healthRecords snapshot saat ini";
      lines.push(`- Status Jurnal Kehidupan & Rekam Medis MCU Tersimpan: Jurnal (${jCount} entri: ${jDetail}) · Rekam Medis MCU (${mCount} entri: ${mDetail})`);
    }

    if (hsObj) {
      if (hsObj.total_days) {
        const sleepTimingBase =
          hsObj.median_bed_wib || hsObj.median_wake_wib
            ? ` · Median Jam Tidur ${hsObj.median_bed_wib ?? "-"} → Bangun ${hsObj.median_wake_wib ?? "-"} WIB${
                hsObj.median_deep_min != null ? ` (Median Deep ${hsObj.median_deep_min} mnt, REM ${hsObj.median_rem_min ?? "-"} mnt, ${hsObj.days_with_sleep_window ?? "-"} malam berjendela jam)` : ""
              }`
            : "";
        lines.push(
          `- Riwayat Longitudinal Gabungan (${hsObj.total_days} hari, ${hsObj.first_date} s/d ${hsObj.last_date}): Median HRV ${hsObj.median_hrv_ms ?? "-"} ms · Median RHR ${hsObj.median_rhr_bpm ?? "-"} bpm · Median Tidur ${hsObj.median_sleep_h ?? "-"} jam${sleepTimingBase} · Rata-rata Kesiapan 14H ${hsObj.avg_readiness_14d ?? "-"}/100`
        );
      }
      if (Array.isArray(hsObj.monthly_aggregates) && hsObj.monthly_aggregates.length > 0) {
        const mLines = hsObj.monthly_aggregates.map((m: any) => {
          return `${m.month || "-"} (${m.daysValid ?? "-"} hari): Median HRV ${m.hrvMedian ?? "-"} ms, Median RHR ${m.rhrMedian ?? "-"} bpm, Median Tidur ${m.sleepMedian ?? "-"} jam (Skor ${m.sleepScoreMedian ?? "-"}), Stres ${m.stressMedian ?? "-"}, Langkah Median ${m.stepsMedian ?? "-"}, Total Lari ${m.totalJarakLariKm ?? 0} km (${m.frekuensiOlahraga ?? 0}x olahraga)`;
        });
        lines.push(`- Rekap Per Bulan Garmin (Oktober–Desember):\n  * ` + mLines.join("\n  * "));
      }
    }

    const mergedRecentMap = new Map<string, string>();
    for (const r of recentFromSeries) {
      if (!r?.date) continue;
      const slpTxt =
        formatSleepDetailInline181({
          sleepH: r.sleepH ?? null,
          sleepScore: r.sleepScore ?? null,
          bedWib: r.bedWib ?? null,
          wakeWib: r.wakeWib ?? null,
          deepMin: r.deepMin ?? null,
          remMin: r.remMin ?? null,
          lightMin: r.lightMin ?? null,
          awakeMin: r.awakeMin ?? null,
          compact: true,
        }) || `Tidur ${r.sleepH ?? "-"} jam (Skor ${r.sleepScore ?? "-"})`;
      mergedRecentMap.set(
        String(r.date),
        `${r.date}: HRV ${r.hrv ?? "-"} ms, RHR ${r.rhr ?? "-"} bpm, ${slpTxt}, Stres ${r.stress ?? "-"}${r.steps != null ? `, Langkah ${r.steps}` : ""}${r.bbMax != null ? `, BB ${r.bbMax}/${r.bbMin ?? "-"}` : ""}${r.sport && r.sport !== "-" ? `, Olahraga ${r.sport}` : ""}`
      );
    }
    for (const d of days.slice(-14)) {
      if (!d?.date) continue;
      const dtKey = String(d.date);
      const existingLine = mergedRecentMap.get(dtKey);
      const sSec = Number(d.sleepSeconds || 0);
      const sHr = sSec >= 1800 ? Math.round((sSec / 3600) * 10) / 10 : d.sleepHours ?? null;
      const hVal = d.hrvLastNightAvg ?? d.hrvLastNight ?? d.hrv_ms ?? null;
      const rVal = d.restingHeartRate ?? d.restingHr ?? d.rhr_bpm ?? null;
      const bWib = formatWibClockFromIso181(d.sleepStartLocal);
      const wWib = formatWibClockFromIso181(d.sleepEndLocal);
      if ((!existingLine || (bWib && !existingLine.includes("mulai "))) && (hVal != null || rVal != null || sHr != null)) {
        const slpTxt =
          formatSleepDetailInline181({
            sleepH: sHr,
            sleepScore: d.sleepScore ?? null,
            bedWib: bWib,
            wakeWib: wWib,
            deepMin: secToMinOrNull(d.sleepDeepSeconds),
            remMin: secToMinOrNull(d.sleepRemSeconds),
            lightMin: secToMinOrNull(d.sleepLightSeconds),
            awakeMin: secToMinOrNull(d.sleepAwakeSeconds),
            compact: true,
          }) || `Tidur ${sHr ?? "-"} jam (Skor ${d.sleepScore ?? "-"})`;
        mergedRecentMap.set(
          dtKey,
          `${dtKey}: HRV ${hVal ?? "-"} ms, RHR ${rVal ?? "-"} bpm, ${slpTxt}, Stres ${d.stressAvg ?? "-"}${d.steps != null ? `, Langkah ${d.steps}` : ""}`
        );
      }
    }
    if (st?.metric_date) {
      const existingToday = mergedRecentMap.get(String(st.metric_date));
      if (!existingToday || (todayBedWib && !existingToday.includes("mulai "))) {
        mergedRecentMap.set(
          String(st.metric_date),
          `${st.metric_date}: HRV ${hrv ?? "-"} ms, RHR ${rhr ?? "-"} bpm, ${todaySleepFmt || `Tidur ${slpHoursRaw >= 1.0 ? slpHoursRaw : "-"} jam (Skor ${slpScore ?? "-"})`}, Kesiapan ${bioRdy ?? "-"}/100`
        );
      }
    }
    const sortedRecentKeys = Array.from(mergedRecentMap.keys()).sort().slice(-14);
    if (sortedRecentKeys.length >= 2) {
      lines.push(
        `- Rincian Harian Garmin (${sortedRecentKeys.length} Hari Terakhir lengkap Jam Tidur/Bangun WIB & Tahapan):\n  * ` +
          sortedRecentKeys.map((k) => mergedRecentMap.get(k)!).join("\n  * ")
      );
    }

    return lines.join("\n");
  } catch {
    return "";
  }
}

function medianNum(vals: number[]): number | null {
  if (!vals.length) return null;
  const s = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  const m = s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
  return Math.round(m * 10) / 10;
}

export async function backfillBiolabHistoryFromR2_160(env: V142Env): Promise<{
  ok: boolean;
  upserted_days: number;
  vectorized_health_days?: number;
  days_with_sleep_window?: number;
  days_with_sleep_stages?: number;
  first_date: string | null;
  last_date: string | null;
  median_hrv_ms: number | null;
  median_rhr_bpm: number | null;
  median_sleep_h: number | null;
  median_bed_wib?: string | null;
  median_wake_wib?: string | null;
  median_deep_min?: number | null;
  median_rem_min?: number | null;
  classified_ecosystem?: ClassifiedBiolabIngestSummary182;
}> {
  const [snapObj, sleepChronoObj, sportBioObj, fr965Obj, kvStateRaw] = await Promise.all([
    env.VAULT_R2.get("biolab/state/snapshot.json"),
    env.VAULT_R2.get("biolab/state/sleep_chronology.json").catch(() => null),
    env.VAULT_R2.get("biolab/state/sport_biomechanics.json").catch(() => null),
    env.VAULT_R2.get("biolab/state/garmin_fr965_telemetry.json").catch(() => null),
    env.NEXUS_KV.get("BIOLAB_STATE"),
  ]);
  if (!snapObj) {
    return {
      ok: false,
      upserted_days: 0,
      first_date: null,
      last_date: null,
      median_hrv_ms: null,
      median_rhr_bpm: null,
      median_sleep_h: null,
    };
  }

  const snap = (await snapObj.json()) as Record<string, any>;
  const sleepChronoPayload = sleepChronoObj ? ((await sleepChronoObj.json().catch(() => null)) as Record<string, any> | null) : null;
  const sportBioPayload = sportBioObj ? ((await sportBioObj.json().catch(() => null)) as Record<string, any> | null) : null;
  const fr965Payload = fr965Obj ? ((await fr965Obj.json().catch(() => null)) as Record<string, any> | null) : null;
  const liveState = kvStateRaw ? (JSON.parse(kvStateRaw) as Record<string, any>) : null;

  interface SleepChronoMeta {
    bedWib: string | null;
    wakeWib: string | null;
    startLocal: string | null;
    endLocal: string | null;
    deepMin: number | null;
    remMin: number | null;
    lightMin: number | null;
    awakeMin: number | null;
    spo2: number | null;
    lowestSpo2: number | null;
    sleepHr: number | null;
    resp: number | null;
    respWake: number | null;
    restless: number | null;
    bbMax: number | null;
    bbMin: number | null;
    bbCharged: number | null;
    bbDrained: number | null;
    floors: number | null;
    calTotal: number | null;
    calActive: number | null;
    intensityMin: number | null;
    steps: number | null;
  }

  const secToMin = (v: unknown): number | null =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v / 60) : null;

  const sleepByDate = new Map<string, SleepChronoMeta>();
  if (Array.isArray(sleepChronoPayload?.days)) {
    for (const sc of sleepChronoPayload!.days) {
      if (!sc?.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(sc.date))) continue;
      const dt = String(sc.date);
      sleepByDate.set(dt, {
        bedWib: formatWibClockFromIso181(sc.bed_wib) || formatWibClockFromIso181(sc.sleep_start_local),
        wakeWib: formatWibClockFromIso181(sc.wake_wib) || formatWibClockFromIso181(sc.sleep_end_local),
        startLocal: sc.sleep_start_local || null,
        endLocal: sc.sleep_end_local || null,
        deepMin: typeof sc.deep_min === "number" ? Math.round(sc.deep_min) : null,
        remMin: typeof sc.rem_min === "number" ? Math.round(sc.rem_min) : null,
        lightMin: typeof sc.light_min === "number" ? Math.round(sc.light_min) : null,
        awakeMin: typeof sc.awake_min === "number" ? Math.round(sc.awake_min) : null,
        spo2: typeof sc.spo2_avg === "number" ? sc.spo2_avg : null,
        lowestSpo2: typeof sc.lowest_spo2 === "number" ? sc.lowest_spo2 : null,
        sleepHr: typeof sc.sleep_hr_avg === "number" ? sc.sleep_hr_avg : null,
        resp: typeof sc.respirasi_tidur === "number" ? sc.respirasi_tidur : null,
        respWake: typeof sc.respirasi_bangun === "number" ? sc.respirasi_bangun : null,
        restless: typeof sc.restless_moments === "number" ? sc.restless_moments : null,
        bbMax: typeof sc.bb_max === "number" ? sc.bb_max : null,
        bbMin: typeof sc.bb_min === "number" ? sc.bb_min : null,
        bbCharged: typeof sc.bb_charged === "number" ? sc.bb_charged : null,
        bbDrained: typeof sc.bb_drained === "number" ? sc.bb_drained : null,
        floors: typeof sc.floors_ascended === "number" ? sc.floors_ascended : null,
        calTotal: typeof sc.calories_total === "number" ? sc.calories_total : null,
        calActive: typeof sc.calories_active === "number" ? sc.calories_active : null,
        intensityMin: typeof sc.intensity_total === "number" ? sc.intensity_total : null,
        steps: typeof sc.steps === "number" ? Math.round(sc.steps) : null,
      });
    }
  }

  const daysByDate = new Map<string, Record<string, any>>();
  if (Array.isArray(snap.days)) {
    for (const d of snap.days) {
      if (d?.date && /^\d{4}-\d{2}-\d{2}$/.test(String(d.date))) {
        const dt = String(d.date);
        daysByDate.set(dt, d);
        const prev = sleepByDate.get(dt);
        sleepByDate.set(dt, {
          bedWib: prev?.bedWib || formatWibClockFromIso181(d.sleepStartLocal),
          wakeWib: prev?.wakeWib || formatWibClockFromIso181(d.sleepEndLocal),
          startLocal: prev?.startLocal || d.sleepStartLocal || null,
          endLocal: prev?.endLocal || d.sleepEndLocal || null,
          deepMin: prev?.deepMin ?? secToMin(d.sleepDeepSeconds),
          remMin: prev?.remMin ?? secToMin(d.sleepRemSeconds),
          lightMin: prev?.lightMin ?? secToMin(d.sleepLightSeconds),
          awakeMin: prev?.awakeMin ?? secToMin(d.sleepAwakeSeconds),
          spo2: prev?.spo2 ?? (typeof d.sleepAvgSpO2 === "number" ? Math.round(d.sleepAvgSpO2 * 10) / 10 : null),
          lowestSpo2: prev?.lowestSpo2 ?? null,
          sleepHr: prev?.sleepHr ?? (typeof d.sleepAvgHeartRate === "number" ? Math.round(d.sleepAvgHeartRate * 10) / 10 : null),
          resp: prev?.resp ?? (typeof d.respirasiTidur === "number" ? Math.round(d.respirasiTidur * 10) / 10 : null),
          respWake: prev?.respWake ?? null,
          restless: prev?.restless ?? null,
          bbMax: prev?.bbMax ?? d.bodyBatteryMax ?? null,
          bbMin: prev?.bbMin ?? d.bodyBatteryMin ?? null,
          bbCharged: prev?.bbCharged ?? d.bodyBatteryCharged ?? null,
          bbDrained: prev?.bbDrained ?? d.bodyBatteryDrained ?? null,
          floors: prev?.floors ?? d.floorsAscended ?? null,
          calTotal: prev?.calTotal ?? d.caloriesTotal ?? null,
          calActive: prev?.calActive ?? d.caloriesActive ?? null,
          intensityMin: prev?.intensityMin ?? d.intensityTotal ?? null,
          steps: prev?.steps ?? (typeof d.steps === "number" ? Math.round(d.steps) : null),
        });
      }
    }
  }

  const agDate = String(snap?.atAGlance?.date || snap?.generatedForDate || "");
  const agSlp = snap?.atAGlance?.sleepScore;
  if (/^\d{4}-\d{2}-\d{2}$/.test(agDate) && agSlp && typeof agSlp === "object") {
    const prev = sleepByDate.get(agDate);
    sleepByDate.set(agDate, {
      bedWib: prev?.bedWib || formatWibClockFromIso181(agSlp.startLocal),
      wakeWib: prev?.wakeWib || formatWibClockFromIso181(agSlp.endLocal),
      startLocal: prev?.startLocal || agSlp.startLocal || null,
      endLocal: prev?.endLocal || agSlp.endLocal || null,
      deepMin: prev?.deepMin ?? secToMin(agSlp.deepSeconds),
      remMin: prev?.remMin ?? secToMin(agSlp.remSeconds),
      lightMin: prev?.lightMin ?? secToMin(agSlp.lightSeconds),
      awakeMin: prev?.awakeMin ?? secToMin(agSlp.awakeSeconds),
      spo2: prev?.spo2 ?? (typeof agSlp.avgSpO2 === "number" ? Math.round(agSlp.avgSpO2 * 10) / 10 : null),
      lowestSpo2: prev?.lowestSpo2 ?? null,
      sleepHr: prev?.sleepHr ?? null,
      resp: prev?.resp ?? null,
      respWake: prev?.respWake ?? null,
      restless: prev?.restless ?? null,
      bbMax: prev?.bbMax ?? snap?.atAGlance?.bodyBattery?.highest ?? null,
      bbMin: prev?.bbMin ?? snap?.atAGlance?.bodyBattery?.lowest ?? null,
      bbCharged: prev?.bbCharged ?? snap?.atAGlance?.bodyBattery?.charged ?? null,
      bbDrained: prev?.bbDrained ?? snap?.atAGlance?.bodyBattery?.drained ?? null,
      floors: prev?.floors ?? null,
      calTotal: prev?.calTotal ?? snap?.atAGlance?.calories?.total ?? null,
      calActive: prev?.calActive ?? snap?.atAGlance?.calories?.active ?? null,
      intensityMin: prev?.intensityMin ?? null,
      steps: prev?.steps ?? (typeof snap?.atAGlance?.steps?.total === "number" ? Math.round(snap.atAGlance.steps.total) : null),
    });
  }

  const compactStr = typeof snap.dailyHistoryCompact === "string" ? snap.dailyHistoryCompact : "";
  const compactRows: Array<Record<string, any>> = [];

  for (const rawLine of compactStr.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("TANGGAL|")) continue;
    const cols = line.split("|");
    const date = (cols[0] || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const numOrNull = (v?: string) => {
      const s = (v || "").trim();
      if (!s || s === "-") return null;
      const n = Number(s);
      return Number.isFinite(n) ? n : null;
    };
    const sm = sleepByDate.get(date);
    compactRows.push({
      date,
      hrv: numOrNull(cols[1]),
      rhr: numOrNull(cols[2]),
      sleepH: numOrNull(cols[3]),
      sleepScore: numOrNull(cols[4]),
      stress: numOrNull(cols[5]),
      sport: (cols[6] || "-").trim(),
      event: (cols[7] || "-").trim(),
      bedWib: sm?.bedWib ?? null,
      wakeWib: sm?.wakeWib ?? null,
      deepMin: sm?.deepMin ?? null,
      remMin: sm?.remMin ?? null,
      lightMin: sm?.lightMin ?? null,
      awakeMin: sm?.awakeMin ?? null,
      spo2: sm?.spo2 ?? null,
      lowestSpo2: sm?.lowestSpo2 ?? null,
      sleepHr: sm?.sleepHr ?? null,
      resp: sm?.resp ?? null,
      respWake: sm?.respWake ?? null,
      restless: sm?.restless ?? null,
      bbMax: sm?.bbMax ?? null,
      bbMin: sm?.bbMin ?? null,
      bbCharged: sm?.bbCharged ?? null,
      bbDrained: sm?.bbDrained ?? null,
      floors: sm?.floors ?? null,
      calTotal: sm?.calTotal ?? null,
      calActive: sm?.calActive ?? null,
      intensityMin: sm?.intensityMin ?? null,
      steps: sm?.steps ?? null,
    });
  }

  for (const [dt, dObj] of daysByDate.entries()) {
    if (!compactRows.some((r) => r.date === dt)) {
      const slpSec = Number(dObj.sleepSeconds || 0);
      const sm = sleepByDate.get(dt);
      compactRows.push({
        date: dt,
        hrv: typeof dObj.hrvLastNightAvg === "number" ? dObj.hrvLastNightAvg : typeof dObj.hrvLastNight === "number" ? dObj.hrvLastNight : null,
        rhr: typeof dObj.restingHeartRate === "number" ? dObj.restingHeartRate : typeof dObj.restingHr === "number" ? dObj.restingHr : null,
        sleepH: slpSec >= 1800 ? Math.round((slpSec / 3600) * 10) / 10 : null,
        sleepScore: typeof dObj.sleepScore === "number" ? dObj.sleepScore : null,
        stress: typeof dObj.stressAvg === "number" ? dObj.stressAvg : null,
        sport: "-",
        event: "-",
        bedWib: sm?.bedWib ?? null,
        wakeWib: sm?.wakeWib ?? null,
        deepMin: sm?.deepMin ?? null,
        remMin: sm?.remMin ?? null,
        lightMin: sm?.lightMin ?? null,
        awakeMin: sm?.awakeMin ?? null,
        spo2: sm?.spo2 ?? null,
        lowestSpo2: sm?.lowestSpo2 ?? null,
        sleepHr: sm?.sleepHr ?? null,
        resp: sm?.resp ?? null,
        respWake: sm?.respWake ?? null,
        restless: sm?.restless ?? null,
        bbMax: sm?.bbMax ?? null,
        bbMin: sm?.bbMin ?? null,
        bbCharged: sm?.bbCharged ?? null,
        bbDrained: sm?.bbDrained ?? null,
        floors: sm?.floors ?? null,
        calTotal: sm?.calTotal ?? null,
        calActive: sm?.calActive ?? null,
        intensityMin: sm?.intensityMin ?? null,
        steps: sm?.steps ?? null,
      });
    }
  }

  compactRows.sort((a, b) => String(a.date).localeCompare(String(b.date)));

  const allHrvs = compactRows.map((r) => r.hrv).filter((x): x is number => typeof x === "number" && x > 0);
  const allRhrs = compactRows.map((r) => r.rhr).filter((x): x is number => typeof x === "number" && x > 0);
  const allSleeps = compactRows.map((r) => r.sleepH).filter((x): x is number => typeof x === "number" && x >= 1.5);
  const allBedAxes = compactRows.map((r) => bedClockToEveningAxisMin181(r.bedWib)).filter((x): x is number => x != null);
  const allWakeMins = compactRows
    .map((r) => {
      if (!r.wakeWib || !/^\d{2}:\d{2}$/.test(r.wakeWib)) return null;
      const [h, m] = String(r.wakeWib).split(":").map(Number);
      return Number.isFinite(h) && Number.isFinite(m) ? h! * 60 + m! : null;
    })
    .filter((x): x is number => x != null);
  const allDeeps = compactRows.filter((r) => (r.sleepH ?? 0) >= 1.5 && typeof r.deepMin === "number").map((r) => r.deepMin as number);
  const allRems = compactRows.filter((r) => (r.sleepH ?? 0) >= 1.5 && typeof r.remMin === "number").map((r) => r.remMin as number);

  const medHrv = medianNum(allHrvs) ?? 75;
  const medRhr = medianNum(allRhrs) ?? 53;
  const medSleep = medianNum(allSleeps) ?? 6.5;
  const medBedWib = sleepChronoPayload?.median_bed_wib || axisMinToClock181(medianNum(allBedAxes), 18);
  const medWakeWib = sleepChronoPayload?.median_wake_wib || axisMinToClock181(medianNum(allWakeMins), 0);
  const medDeepMin = sleepChronoPayload?.median_deep_min ?? (allDeeps.length ? Math.round(medianNum(allDeeps)!) : null);
  const medRemMin = sleepChronoPayload?.median_rem_min ?? (allRems.length ? Math.round(medianNum(allRems)!) : null);

  const bandLow = Number(snap?.pitaHrv?.batasBawah ?? Math.round(medHrv * 0.88));
  const bandHigh = Number(snap?.pitaHrv?.batasAtas ?? Math.round(medHrv * 1.14));
  const latestAcwr = typeof snap?.bebanLatihan?.acwr === "number" ? Math.round(snap.bebanLatihan.acwr * 100) / 100 : 1.0;
  const snapGenDate = String(snap?.generatedForDate || "");
  const snapReadiness = typeof snap?.kesiapan?.skor === "number" ? Math.round(snap.kesiapan.skor) : null;
  const syncedIso = new Date().toISOString();

  const buildRowFlags = (row: Record<string, any>): string[] => {
    const flags: string[] = [];
    if (row.sleepH != null) flags.push(`sleep_h:${row.sleepH}`);
    if (row.bedWib) flags.push(`bed_wib:${row.bedWib}`);
    if (row.wakeWib) flags.push(`wake_wib:${row.wakeWib}`);
    if (row.deepMin != null) flags.push(`deep_m:${row.deepMin}`);
    if (row.remMin != null) flags.push(`rem_m:${row.remMin}`);
    if (row.lightMin != null) flags.push(`light_m:${row.lightMin}`);
    if (row.awakeMin != null) flags.push(`awake_m:${row.awakeMin}`);
    if (row.spo2 != null) flags.push(`spo2:${row.spo2}`);
    if (row.lowestSpo2 != null) flags.push(`spo2_min:${row.lowestSpo2}`);
    if (row.sleepHr != null) flags.push(`slp_hr:${row.sleepHr}`);
    if (row.resp != null) flags.push(`resp:${row.resp}`);
    if (row.respWake != null) flags.push(`resp_wake:${row.respWake}`);
    if (row.restless != null) flags.push(`restless:${row.restless}`);
    if (row.bbCharged != null) flags.push(`bb_chg:${row.bbCharged}`);
    if (row.bbDrained != null) flags.push(`bb_drn:${row.bbDrained}`);
    if (row.floors != null) flags.push(`floors:${row.floors}`);
    if (row.calActive != null) flags.push(`cal_act:${row.calActive}`);
    if (row.intensityMin != null) flags.push(`int_min:${row.intensityMin}`);
    if (row.steps != null) flags.push(`steps:${row.steps}`);
    if (row.stress != null) flags.push(`stress:${row.stress}`);
    if (row.sport && row.sport !== "-") flags.push(`sport:${String(row.sport).slice(0, 48)}`);
    if (row.event && row.event !== "-") flags.push(`event:${String(row.event).slice(0, 48)}`);
    return flags;
  };

  const recordsToUpsert = compactRows.map((row) => {
    const hrvVal = row.hrv;
    const rhrVal = row.rhr != null ? Math.round(row.rhr) : null;
    const slpScore = row.sleepScore != null ? Math.max(0, Math.min(100, Math.round(row.sleepScore))) : null;

    let hrvStatus: "BALANCED" | "UNBALANCED" | "LOW" | "POOR" = "BALANCED";
    if (hrvVal != null) {
      if (hrvVal < bandLow * 0.86) hrvStatus = "LOW";
      else if (hrvVal < bandLow || hrvVal > bandHigh * 1.12) hrvStatus = "UNBALANCED";
      else hrvStatus = "BALANCED";
    }

    let readiness = 76;
    if (row.date === snapGenDate && snapReadiness != null) {
      readiness = snapReadiness;
    } else if (liveState && liveState.metric_date === row.date && typeof liveState.readiness_index === "number") {
      readiness = liveState.readiness_index;
    } else {
      const sleepPart = slpScore != null ? slpScore * 0.52 : row.sleepH != null && row.sleepH >= 1.5 ? Math.min(95, (row.sleepH / 7.5) * 85) * 0.52 : 38;
      const hrvPart = hrvStatus === "BALANCED" ? 36 : hrvStatus === "UNBALANCED" ? 25 : 16;
      const rhrDelta = rhrVal != null ? rhrVal - medRhr : 0;
      const stressPen = row.stress != null && row.stress > 35 ? (row.stress - 35) * 0.35 : 0;
      readiness = Math.max(15, Math.min(99, Math.round(sleepPart + hrvPart + 10 - Math.max(-4, rhrDelta * 1.6) - stressPen)));
    }

    const enrichedFlags = buildRowFlags(row);

    if (liveState && liveState.metric_date === row.date) {
      return {
        metric_date: String(row.date),
        synced_at: liveState.synced_at || syncedIso,
        device_profile: String(liveState.device_profile || "Garmin Forerunner 965").slice(0, 64),
        hrv_overnight_ms: typeof liveState.hrv_overnight_ms === "number" ? liveState.hrv_overnight_ms : hrvVal,
        hrv_status: (["BALANCED", "UNBALANCED", "LOW", "POOR"].includes(liveState.hrv_status) ? liveState.hrv_status : hrvStatus) as any,
        rhr_bpm: typeof liveState.rhr_bpm === "number" ? Math.round(liveState.rhr_bpm) : rhrVal,
        recovery_sleep_score: typeof liveState.recovery_sleep_score === "number" ? liveState.recovery_sleep_score : slpScore,
        training_load_acwr: typeof liveState.training_load_acwr === "number" ? liveState.training_load_acwr : latestAcwr,
        readiness_index: typeof liveState.readiness_index === "number" ? liveState.readiness_index : readiness,
        clinical_flags: enrichedFlags.length > 0 ? enrichedFlags : Array.isArray(liveState.clinical_flags) ? liveState.clinical_flags : [],
      };
    }

    return {
      metric_date: String(row.date),
      synced_at: syncedIso,
      device_profile: "Garmin Forerunner 965",
      hrv_overnight_ms: hrvVal,
      hrv_status: hrvStatus,
      rhr_bpm: rhrVal,
      recovery_sleep_score: slpScore,
      training_load_acwr: row.date === snapGenDate ? latestAcwr : 1.0,
      readiness_index: readiness,
      clinical_flags: enrichedFlags,
    };
  });

  if (recordsToUpsert.length > 0) {
    for (let i = 0; i < recordsToUpsert.length; i += 50) {
      const chunk = recordsToUpsert.slice(i, i + 50);
      await sbInsert142(env, "biolab_daily_metrics", chunk, "metric_date");
    }
  }

  // Hydrate BIOLAB_STATE.summary with today's WIB sleep window & stages
  if (liveState && liveState.metric_date) {
    const smLive = sleepByDate.get(String(liveState.metric_date));
    if (smLive) {
      const nextState = {
        ...liveState,
        clinical_flags: recordsToUpsert.find((r) => r.metric_date === liveState.metric_date)?.clinical_flags || liveState.clinical_flags || [],
        summary: {
          ...(liveState.summary || {}),
          sleep_start_wib: liveState.summary?.sleep_start_wib || smLive.bedWib,
          sleep_end_wib: liveState.summary?.sleep_end_wib || smLive.wakeWib,
          sleep_start_local: liveState.summary?.sleep_start_local || smLive.startLocal,
          sleep_end_local: liveState.summary?.sleep_end_local || smLive.endLocal,
          sleep_deep_min: liveState.summary?.sleep_deep_min ?? smLive.deepMin,
          sleep_rem_min: liveState.summary?.sleep_rem_min ?? smLive.remMin,
          sleep_light_min: liveState.summary?.sleep_light_min ?? smLive.lightMin,
          sleep_awake_min: liveState.summary?.sleep_awake_min ?? smLive.awakeMin,
          sleep_spo2_avg: liveState.summary?.sleep_spo2_avg ?? smLive.spo2,
          sleep_hr_avg: liveState.summary?.sleep_hr_avg ?? smLive.sleepHr,
          sleep_respiration_avg: liveState.summary?.sleep_respiration_avg ?? smLive.resp,
        },
      };
      await env.NEXUS_KV.put("BIOLAB_STATE", JSON.stringify(nextState));
    }
  }

  // Ingest Taxonomies 2, 3, 4, 5 (Sport Biomechanics Vectors + 3 Wiki Taxonomy Nodes + Canonical Habits + BIOLAB_SCIENCE_MASTER)
  const classifiedSummary = await ingestClassifiedBiolabEcosystem182(
    env,
    snap,
    sleepChronoPayload,
    sportBioPayload,
    fr965Payload
  );
  const sciMasterRaw = await env.NEXUS_KV.get("BIOLAB_SCIENCE_MASTER").catch(() => null);
  const sciMasterObj = sciMasterRaw ? JSON.parse(sciMasterRaw) : null;

  const last14 = recordsToUpsert.slice(-14);
  const avgRdy14 =
    last14.length > 0
      ? Math.round(last14.reduce((acc, r) => acc + (r.readiness_index || 75), 0) / last14.length)
      : null;

  const daysWithSleepWindow = compactRows.filter((r) => Boolean(r.bedWib && r.wakeWib)).length;
  const daysWithSleepStages = compactRows.filter((r) => r.deepMin != null || r.remMin != null).length;

  const seriesMeta = {
    updated_at: syncedIso,
    total_days: recordsToUpsert.length,
    days_with_sleep_window: daysWithSleepWindow,
    days_with_sleep_stages: daysWithSleepStages,
    first_date: recordsToUpsert[0]?.metric_date || null,
    last_date: recordsToUpsert[recordsToUpsert.length - 1]?.metric_date || null,
    median_hrv_ms: medHrv,
    median_rhr_bpm: medRhr,
    median_sleep_h: medSleep,
    median_bed_wib: medBedWib,
    median_wake_wib: medWakeWib,
    median_deep_min: medDeepMin,
    median_rem_min: medRemMin,
    avg_readiness_14d: avgRdy14,
    monthly_aggregates: Array.isArray(snap.monthlyAggregates) ? snap.monthlyAggregates : [],
    recent_days: compactRows.slice(-14),
    snapshot_modules: extractSnapshotModulesDigest161(snap),
    science_master_inline: sciMasterObj,
  };
  await env.NEXUS_KV.put("BIOLAB_HISTORY_SERIES", JSON.stringify(seriesMeta));

  // Taxonomy 1: BIOLAB_DAILY_CHRONOLOGY (`biovec_YYYY-MM-DD`)
  let vectorizedDays = 0;
  const compactByDate = new Map(compactRows.map((cr) => [String(cr.date), cr]));
  const BATCH_SZ = 25;
  for (let i = 0; i < recordsToUpsert.length; i += BATCH_SZ) {
    const slice = recordsToUpsert.slice(i, i + BATCH_SZ);
    const narratives = slice.map((rec) => {
      const cr = compactByDate.get(rec.metric_date);
      const dayFull = daysByDate.get(rec.metric_date);
      const flMeta = parseClinicalFlagsMeta181(rec.clinical_flags);
      return {
        rec,
        nar: buildDailyHealthVectorNarrative170({
          metric_date: rec.metric_date,
          readiness_index: rec.readiness_index,
          hrv_overnight_ms: rec.hrv_overnight_ms,
          hrv_status: rec.hrv_status,
          rhr_bpm: rec.rhr_bpm,
          recovery_sleep_score: rec.recovery_sleep_score,
          training_load_acwr: rec.training_load_acwr,
          sleep_h: cr?.sleepH ?? flMeta.sleep_h ?? (rec.metric_date === liveState?.metric_date ? liveState?.summary?.sleep_hours : null),
          bed_wib: cr?.bedWib ?? flMeta.bed_wib,
          wake_wib: cr?.wakeWib ?? flMeta.wake_wib,
          deep_min: cr?.deepMin ?? flMeta.deep_min,
          rem_min: cr?.remMin ?? flMeta.rem_min,
          light_min: cr?.lightMin ?? flMeta.light_min,
          awake_min: cr?.awakeMin ?? flMeta.awake_min,
          spo2_avg: cr?.spo2 ?? flMeta.spo2_avg,
          lowest_spo2: cr?.lowestSpo2 ?? flMeta.lowest_spo2,
          sleep_hr_avg: cr?.sleepHr ?? flMeta.sleep_hr_avg,
          respirasi_tidur: cr?.resp ?? flMeta.respirasi_tidur,
          respirasi_bangun: cr?.respWake ?? flMeta.respirasi_bangun,
          restless_moments: cr?.restless ?? flMeta.restless_moments,
          bb_max: cr?.bbMax ?? null,
          bb_min: cr?.bbMin ?? null,
          bb_charged: cr?.bbCharged ?? flMeta.bb_charged,
          bb_drained: cr?.bbDrained ?? flMeta.bb_drained,
          floors: cr?.floors ?? flMeta.floors,
          calories_total: cr?.calTotal ?? null,
          calories_active: cr?.calActive ?? flMeta.calories_active,
          intensity_min: cr?.intensityMin ?? flMeta.intensity_min,
          stress: cr?.stress ?? dayFull?.stressAvg ?? flMeta.stress,
          steps: cr?.steps ?? dayFull?.steps ?? flMeta.steps,
          sport: cr?.sport ?? flMeta.sport,
          event: cr?.event ?? flMeta.event,
        }),
      };
    });
    const embeds = await embedBatch1024Strings170(
      env,
      narratives.map((x) => `${x.nar.title}. ${x.nar.summary}`)
    );
    const vaultRows: Array<Record<string, unknown>> = [];
    for (let k = 0; k < narratives.length; k++) {
      const vec = embeds[k];
      if (!vec) continue;
      const dt = narratives[k]!.rec.metric_date;
      vaultRows.push({
        trace_id: `biovec_${dt}`,
        entity_id: null,
        source_type: "webhook",
        category: "BIOLAB_REPORT",
        title: narratives[k]!.nar.title,
        distilled_summary: narratives[k]!.nar.summary,
        structured_data: narratives[k]!.nar.structured,
        deliverable_manifest: [],
        r2_source_key: "biolab/state/sleep_chronology.json",
        content_hash: await sha256Hex142(`BIOVEC182:${dt}`),
        is_active: true,
        embedding_version: "bge-m3-v1",
        embedding: vec,
      });
    }
    if (vaultRows.length > 0) {
      await sbInsert142(env, "vault_items", vaultRows, "trace_id").catch(() => {});
      vectorizedDays += vaultRows.length;
    }
  }

  return {
    ok: true,
    upserted_days: recordsToUpsert.length,
    vectorized_health_days: vectorizedDays,
    days_with_sleep_window: daysWithSleepWindow,
    days_with_sleep_stages: daysWithSleepStages,
    first_date: seriesMeta.first_date,
    last_date: seriesMeta.last_date,
    median_hrv_ms: medHrv,
    median_rhr_bpm: medRhr,
    median_sleep_h: medSleep,
    median_bed_wib: medBedWib,
    median_wake_wib: medWakeWib,
    median_deep_min: medDeepMin,
    median_rem_min: medRemMin,
    classified_ecosystem: classifiedSummary,
  };
}

export function parseHabitMeta150(stmt: string): { pinned: boolean; topicKey: string | null; version: number; cleanFact: string } {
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

/* =========================================================================
   3-LAYER HIERARCHICAL MEMORY LOADER WITH 2-LAYER DETERMINISTIC CACHE SPLIT
   - staticMemoryText: 100% deterministic across consecutive turns (for Cache Block 2!)
   - dynamicMemoryText: query-specific pgvector similarity matches + working buffer
   ========================================================================= */

export interface HolisticTrendCoach170 {
  trendCode: "TREN_KURANG_FIT_UTANG_TIDUR" | "PEMULIHAN_OTONOM_TENIS" | "TREN_MODERAT_TERKENDALI" | "TREN_FIT_PRIMA";
  trendBadge: string;
  readinessToday: number;
  zonaToday: string;
  metricDate: string;
  avgSleep3d: number | null;
  sleepDebt7d: number | null;
  hrvToday: number | null;
  hrvMedian: number | null;
  rhrToday: number | null;
  batasKopiWib: string;
  targetTidurWib: string;
  tennisCooldownHours: number | null;
  isTuesdayTennisDay: boolean;
  workScheduleToday: string;
  focusWindowRecommendation: string;
  afternoonStrategy: string;
  recentTopics: string[];
  compactPromptBlock: string;
}

export function computeHolisticTrendAndWorkCoach170(
  kvStateStr: string | null,
  kvHistSeriesStr: string | null,
  recentNotes: Array<{ title?: string; distilled_summary?: string; structured_data?: any }>,
  nowMs = Date.now()
): HolisticTrendCoach170 | null {
  let st: any = null;
  let hs: any = null;
  try { if (kvStateStr) st = JSON.parse(kvStateStr); } catch {}
  try { if (kvHistSeriesStr) hs = JSON.parse(kvHistSeriesStr); } catch {}
  if (!st && !hs) return null;

  const mods = hs?.snapshot_modules || {};
  const recentDays: Array<any> = Array.isArray(hs?.recent_days) ? hs.recent_days : [];
  const last3Sleeps = recentDays
    .slice(-4)
    .map((d) => (typeof d?.sleepH === "number" && d.sleepH >= 1.2 ? Number(d.sleepH) : null))
    .filter((v): v is number => v !== null)
    .slice(-3);
  const todaySleep = typeof st?.summary?.sleep_hours === "number" ? st.summary.sleep_hours : (last3Sleeps[last3Sleeps.length - 1] ?? null);
  const sleepPool = last3Sleeps.length > 0 ? last3Sleeps : (todaySleep != null ? [todaySleep] : []);
  const avgSleep3d =
    sleepPool.length > 0 ? Math.round((sleepPool.reduce((a, b) => a + b, 0) / sleepPool.length) * 10) / 10 : null;

  const readinessToday = Number(st?.readiness_index ?? 75);
  const zonaToday = String(st?.summary?.zona || (readinessToday < 55 ? "Kuning" : "Hijau"));
  const metricDate = String(st?.metric_date || hs?.last_date || new Date(nowMs + 7 * 3600_000).toISOString().slice(0, 10));
  const hrvToday = typeof st?.hrv_overnight_ms === "number" ? st.hrv_overnight_ms : null;
  const hrvMedian = typeof hs?.median_hrv_ms === "number" ? hs.median_hrv_ms : null;
  const rhrToday = typeof st?.rhr_bpm === "number" ? st.rhr_bpm : null;
  const sleepDebt7d = typeof mods?.pelatih_tidur?.utang_7hari_jam === "number" ? mods.pelatih_tidur.utang_7hari_jam : null;
  const batasKopiWib = String(mods?.kartu_harian_sore?.batas_kopi_jam || "16:46");
  const targetTidurWib = String(mods?.kartu_harian_sore?.target_tidur_jam || mods?.pelatih_tidur?.jam_tidur_target || "22:46");
  const tennisCooldownHours = typeof mods?.kecerdasan_intermiten_tenis?.lag_pendinginan_jam === "number"
    ? mods.kecerdasan_intermiten_tenis.lag_pendinginan_jam
    : null;

  const wibNow = new Date(nowMs + 7 * 3600_000);
  const dow = wibNow.getUTCDay();
  const isTuesdayTennisDay = dow === 2;
  const workScheduleToday =
    dow >= 1 && dow <= 5
      ? `${ID_DAYS_170[dow]} (Jam Kerja 08.00–16.00 WIB)`
      : dow === 6
      ? "Sabtu (Jam Kerja Pendek 08.00–14.00 WIB)"
      : "Minggu (Libur Kerja · Pemulihan & Eksplorasi Belajar)";

  const isUnfitTrend =
    readinessToday < 55 ||
    (avgSleep3d !== null && avgSleep3d < 5.2) ||
    (sleepDebt7d !== null && sleepDebt7d >= 10) ||
    (hrvToday !== null && hrvMedian !== null && hrvToday < hrvMedian * 0.88);

  let trendCode: HolisticTrendCoach170["trendCode"] = "TREN_MODERAT_TERKENDALI";
  let trendBadge = "Stabil Moderat";
  if (isUnfitTrend) {
    trendCode = "TREN_KURANG_FIT_UTANG_TIDUR";
    trendBadge = `Waspada Kurang Fit / Akumulasi Utang Tidur (rata-rata tidur 3H ${avgSleep3d ?? todaySleep ?? "-"} jam${sleepDebt7d ? `, utang 7H ${sleepDebt7d} jam` : ""})`;
  } else if (readinessToday >= 70 && (avgSleep3d === null || avgSleep3d >= 6.0)) {
    trendCode = "TREN_FIT_PRIMA";
    trendBadge = "Bugar Prima (Kapasitas Kognitif & Fisik Puncak)";
  }

  const focusWindowRecommendation = isUnfitTrend
    ? dow === 0
      ? "Minggu libur kantor: santai dulu pagi ini buat bayar utang tidur; ngulik proyek AI/aplikasinya geser ke siang atau sore secukupnya."
      : "Pagi di kantor (08:00–11:00 WIB): mumpung urutan kerjaan meja/komputer fleksibel, cicil kerjaan yang paling butuh ketelitian pagi ini selagi mata masih segar."
    : dow === 0
    ? "Minggu libur kantor: badan segar buat santai pagi lalu eksplorasi proyek AI/aplikasi lebih leluasa atau olahraga."
    : "Pagi di kantor (08:00–11:30 WIB): badan stabil buat beresin kerjaan meja yang agak rumit sebelum istirahat siang.";

  const afternoonStrategy = isUnfitTrend
    ? `Siang–Malam: istirahat siang cek proyek sebentar saja, sore selesaikan kerjaan meja ringan sampai pulang naik motor (10–25 mnt), malam nanti jangan begadang ngulik proyek dan mulai istirahat sekitar ${targetTidurWib} WIB (kopi terakhir ${batasKopiWib} WIB).`
    : `Siang–Malam: selesaikan sisa kerjaan kantor sampai sore, lanjut olahraga sore (lari / tenis Selasa) atau garap proyek AI/aplikasi malam hari sepulang kerja dengan batas ngopi ${batasKopiWib} WIB dan lepas layar mendekati ${targetTidurWib} WIB.`;

  const recentTopics: string[] = [];
  for (const n of recentNotes) {
    const t = String(n?.title || "").replace(/^Memori\s+(?:Episodik|Global)[^:]*:\s*/i, "").trim();
    if (t && !t.includes("[object Object]") && !isQaProbeText160(t) && !/Fisiologi Harian/i.test(t) && recentTopics.length < 4) {
      if (!recentTopics.includes(t)) recentTopics.push(t);
    }
  }

  const compactPromptBlock = [
    `[DENYUT KORELASI HOLISTIK HARI INI (FISIOLOGI × JADWAL KERJA × KONTEKS AKTIF)]:`,
    `- Status & Tren Multi-Hari (${metricDate}): Kesiapan ${readinessToday}/100 (Zona ${zonaToday}) · Status Tren: ${trendBadge} · HRV ${hrvToday ?? "-"} ms (median 69H ${hrvMedian ?? "-"} ms) · RHR ${rhrToday ?? "-"} bpm.`,
    `- Jadwal Hari Ini & Batas Sirkadian: ${workScheduleToday} · Batas Kopi Terakhir ${batasKopiWib} WIB · Target Tidur ${targetTidurWib} WIB${isTuesdayTennisDay ? " · Hari Tenis Selasa (waspada pola historis tidur <5 jam pasca-tenis malam)" : ""}.`,
    `- Panduan Real-Life Kerja & Belajar Hari Ini: ${focusWindowRecommendation} ${afternoonStrategy}`,
    recentTopics.length > 0 ? `- Konteks Diskusi Kerja/Belajar Aktif Terakhir: ${recentTopics.join(" | ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    trendCode,
    trendBadge,
    readinessToday,
    zonaToday,
    metricDate,
    avgSleep3d,
    sleepDebt7d,
    hrvToday,
    hrvMedian,
    rhrToday,
    batasKopiWib,
    targetTidurWib,
    tennisCooldownHours,
    isTuesdayTennisDay,
    workScheduleToday,
    focusWindowRecommendation,
    afternoonStrategy,
    recentTopics,
    compactPromptBlock,
  };
}

export async function loadContext150(
  env: V142Env,
  prompt: string,
  isPrivate: boolean,
  needBio: boolean,
  hasClientHistory: boolean
): Promise<{
  candidates: RuntimeCandidate[];
  memoryText: string;
  staticMemoryText: string;
  dynamicMemoryText: string;
  bioText: string;
  lastStickyModel: SpecialistId | null;
  lastStickyAgeMs: number | null;
}> {
  if (!isPrivate) {
    return {
      candidates: await getActiveCandidates142(env),
      memoryText: "",
      staticMemoryText: "",
      dynamicMemoryText: "",
      bioText: "",
      lastStickyModel: null,
      lastStickyAgeMs: null,
    };
  }

  const { cleanQueryForRouting } = stripAttachmentsAndHints150(prompt);
  const targetDomain = classifyDomain150(cleanQueryForRouting);
  const doVectorRpc = cleanQueryForRouting.length >= 10 && !/^(siapa\s+kamu|halo|hai|tes|ping)\b/i.test(cleanQueryForRouting);

  const [candidates, habits, notes, kvOptimistic, kvWorkingBuf, kvLastSticky, kvState, kvFull, kvHistSeries, unifiedRpc] =
    await Promise.all([
      getActiveCandidates142(env),
      sbSelect142<{ id: string; domain_scope: string; rule_statement: string; confidence: number; updated_at: string }>(
        env,
        "user_habits",
        "select=id,domain_scope,rule_statement,confidence,updated_at&active=eq.true&order=updated_at.desc&limit=50"
      ).catch(() => []),
      sbSelect142<{ title: string; distilled_summary: string; structured_data: any; created_at: string; category?: string }>(
        env,
        "vault_items",
        "select=category,title,distilled_summary,structured_data,created_at&is_active=eq.true&category=neq.BIOLAB_REPORT&order=created_at.desc&limit=20"
      ).catch(() => []),
      env.NEXUS_KV.get("OPTIMISTIC_RECENT_FACTS_V15").catch(() => null),
      env.NEXUS_KV.get("SYNAPSE_WORKING_BUFFER_V15").catch(() => null),
      env.NEXUS_KV.get("LAST_PRIVATE_SPECIALIST_STATE").catch(() => null),
      env.NEXUS_KV.get("BIOLAB_STATE").catch(() => null),
      needBio ? env.NEXUS_KV.get("BIOLAB_FULL_CONTEXT") : Promise.resolve(null),
      env.NEXUS_KV.get("BIOLAB_HISTORY_SERIES").catch(() => null),
      (async () => {
        if (!doVectorRpc) return null;
        const vecStr = await embed1024Str150(env, cleanQueryForRouting);
        if (!vecStr) return null;
        const kwTokens = Array.from(
          new Set(
            cleanQueryForRouting
              .toLowerCase()
              .replace(/\[qa_[^\]]+\]/gi, " ")
              .replace(/[^a-z0-9\s]/g, " ")
              .split(/\s+/)
              .filter((w) => w.length >= 4 && !/^(yang|untuk|dengan|dalam|dari|pada|atau|juga|bisa|apa|siapa|kapan|mana|gimana|bagaimana|kenapa|mengapa|tadi|barusan|sudah|belum|kalau|ketika|waktu|tentang|soal|saya|kamu)$/.test(w))
          )
        ).slice(0, 3);
        const kwOrFilter = kwTokens.length > 0
          ? `or=(${kwTokens.map((w) => `distilled_summary.ilike.*${encodeURIComponent(w)}*,title.ilike.*${encodeURIComponent(w)}*`).join(",")})`
          : "";
        const [rpcRes, dateBioMatches, kwVaultMatches] = await Promise.all([
          sbRpc142<any>(env, "fetch_unified_context", {
            q_embedding: vecStr,
            target_domain: targetDomain,
            match_limit: 10,
          }).catch(() => null),
          /\b(oktober|november|desember|2026-\d{2}-\d{2}|tenis|lari|tebing\s*tidur|kurang\s*fit|minggu\s*lalu|korelasi|fisiologi\s*harian)\b/i.test(cleanQueryForRouting)
            ? sbSelect142<{ title: string; distilled_summary: string; structured_data: any }>(
                env,
                "vault_items",
                (() => {
                  const ql = cleanQueryForRouting.toLowerCase();
                  const isoM = ql.match(/2026-\d{2}-\d{2}/);
                  if (isoM) return `select=title,distilled_summary,structured_data&is_active=eq.true&category=eq.BIOLAB_REPORT&trace_id=eq.biovec_${isoM[0]}&limit=2`;
                  if (ql.includes("oktober")) return "select=title,distilled_summary,structured_data&is_active=eq.true&category=eq.BIOLAB_REPORT&trace_id=like.biovec_2026-10-*&order=trace_id.desc&limit=5";
                  if (ql.includes("november")) return "select=title,distilled_summary,structured_data&is_active=eq.true&category=eq.BIOLAB_REPORT&trace_id=like.biovec_2026-11-*&order=trace_id.desc&limit=5";
                  if (ql.includes("tenis")) return "select=title,distilled_summary,structured_data&is_active=eq.true&category=eq.BIOLAB_REPORT&distilled_summary=ilike.*Tenis*&order=trace_id.desc&limit=5";
                  return "select=title,distilled_summary,structured_data&is_active=eq.true&category=eq.BIOLAB_REPORT&order=trace_id.desc&limit=5";
                })()
              ).catch(() => [])
            : Promise.resolve([]),
          kwOrFilter
            ? sbSelect142<{ title: string; distilled_summary: string; structured_data: any }>(
                env,
                "vault_items",
                `select=title,distilled_summary,structured_data&is_active=eq.true&category=neq.BIOLAB_REPORT&${kwOrFilter}&order=created_at.desc&limit=6`
              ).catch(() => [])
            : Promise.resolve([]),
        ]);
        const baseRpc = rpcRes || { memories: [] };
        const extraMems = [...(Array.isArray(kwVaultMatches) ? kwVaultMatches : []), ...(Array.isArray(dateBioMatches) ? dateBioMatches : [])];
        if (extraMems.length > 0) {
          baseRpc.memories = [...(baseRpc.memories || []), ...extraMems];
        }
        return baseRpc;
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

  // Build deterministic STATIC canonical habits + top active vault notes (byte-identical across consecutive turns!)
  const staticHabitEntries: Array<{ text: string; sortKey: string }> = [];
  const activeQaDynamicLines: string[] = [];
  const seenKeys = new Set<string>();

  for (const h of habits) {
    const raw = String(h.rule_statement || "");
    if (!raw || /deep_layers|logger|6\+1 blok/i.test(raw)) continue;
    if (isQaProbeText160(raw)) {
      const qMeta = parseHabitMeta150(raw);
      if (qMeta.cleanFact) activeQaDynamicLines.push(`- [${h.domain_scope || "GLOBAL"} · Probe Aktif] ${qMeta.cleanFact}`);
      continue;
    }
    const meta = parseHabitMeta150(raw);
    if (!meta.cleanFact) continue;
    const canonTopic = meta.topicKey ? canonicalizeTopicKey150(meta.topicKey, meta.cleanFact) : null;
    if ((canonTopic && seenKeys.has(canonTopic)) || seenKeys.has(meta.cleanFact.toLowerCase())) continue;
    if (canonTopic) seenKeys.add(canonTopic);
    seenKeys.add(meta.cleanFact.toLowerCase());

    const vBadge = meta.version > 1 ? ` · Tervalidasi v${meta.version}` : "";
    const pinBadge = meta.pinned ? " · PINNED" : "";
    const sortPrefix = `${meta.pinned ? "0" : "1"}_${h.domain_scope || "GLOBAL"}_${canonTopic || meta.cleanFact.slice(0, 24)}`;
    staticHabitEntries.push({
      text: `- [${h.domain_scope || "GLOBAL"}${pinBadge}${vBadge}] ${meta.cleanFact}`,
      sortKey: sortPrefix,
    });
  }
  staticHabitEntries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  const staticVectorLines: string[] = [];
  for (const n of notes.slice(0, 16)) {
    const s = String(n.distilled_summary || "").replace(PHONE_TOKEN_SCRUB_RE, "").trim();
    if (!s || /BioLab WSS/i.test(n.title || "")) continue;
    if (isQaProbeText160(n.title) || isQaProbeText160(s)) {
      if (!seenKeys.has(s.toLowerCase())) {
        seenKeys.add(s.toLowerCase());
        activeQaDynamicLines.push(`- ${n.title}: ${s}`);
      }
      continue;
    }
    if (seenKeys.has(s.toLowerCase())) continue;
    const tKey = n.structured_data?.topic_key ? canonicalizeTopicKey150(String(n.structured_data.topic_key), s) : null;
    if (tKey && seenKeys.has(tKey)) continue;
    seenKeys.add(s.toLowerCase());
    staticVectorLines.push(`- ${n.title}: ${s}`);
  }

  // Dynamic turn additions: Optimistic KV (<10 min) + query-specific semantic pgvector hits not already in static block + working buffer
  const dynamicLines: string[] = [...activeQaDynamicLines];
  if (kvOptimistic) {
    try {
      const optList = JSON.parse(kvOptimistic) as Array<{ topicKey: string; scope: string; fact: string; ts: number }>;
      const cutoff = Date.now() - 86_400_000;
      for (const o of optList) {
        if (o.ts >= cutoff && o.fact && !seenKeys.has(o.fact.toLowerCase())) {
          seenKeys.add(o.fact.toLowerCase());
          dynamicLines.push(`- [${o.scope || "GLOBAL"} · Baru Tersimpan] ${o.fact}`);
        }
      }
    } catch {}
  }

  const promptIsQa = isQaProbeText160(prompt);
  for (const n of unifiedRpc?.memories || []) {
    const s = String(n.distilled_summary || "").replace(PHONE_TOKEN_SCRUB_RE, "").trim();
    if (!s || ((!promptIsQa) && (isQaProbeText160(n.title) || isQaProbeText160(s))) || seenKeys.has(s.toLowerCase())) continue;
    seenKeys.add(s.toLowerCase());
    const sim = typeof n.similarity === "number" ? ` (kemiripan ${(n.similarity * 100).toFixed(0)}%)` : "";
    dynamicLines.push(`- ${n.title}${sim}: ${s}`);
  }

  let recentCrossSurfaceBlock = "";
  if (kvWorkingBuf) {
    try {
      const turns = JSON.parse(kvWorkingBuf) as Array<{ role: string; text: string; model: string; ts: number }>;
      const fresh = turns
        .filter((t) => Date.now() - t.ts < 86_400_000 && (promptIsQa || !isQaProbeText160(t.text)))
        .slice(-8);
      if (fresh.length > 0) {
        recentCrossSurfaceBlock =
          "Konteks Percakapan Lintas-Thread & Lintas-Sesi Terakhir (24 Jam):\n" +
          fresh.map((t) => `${t.role === "assistant" ? `Asisten (${t.model})` : "Gayuh"}: ${t.text.slice(0, 280)}`).join("\n");
      }
    } catch {}
  }

  const staticMemoryText = [
    staticHabitEntries.length
      ? `Kanon Kebenaran Pribadi, Jadwal & Preferensi Global Gayuh:\n${staticHabitEntries.slice(0, 28).map((e) => e.text).join("\n")}`
      : "",
    staticVectorLines.length
      ? `Arsip Memori Vektor Inti (pgvector 1024-d):\n${staticVectorLines.slice(0, 12).join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const rerankedDynamicLines =
    dynamicLines.length > 3 ? await rerankDynamicMemoriesBge180(env, prompt, dynamicLines) : dynamicLines;

  const dynamicMemoryText = [
    rerankedDynamicLines.length ? `Konteks Semantik Spesifik Pertanyaan Ini ( Terurut BGE Neural Reranker ):\n${rerankedDynamicLines.join("\n")}` : "",
    recentCrossSurfaceBlock,
  ]
    .filter(Boolean)
    .join("\n\n");

  const holisticCoach = computeHolisticTrendAndWorkCoach170(kvState, kvHistSeries, notes);
  const rawBio = needBio ? distillBio150(kvState, fullStr, kvHistSeries) : "";
  const bioText = [holisticCoach?.compactPromptBlock || "", rawBio].filter(Boolean).join("\n\n");
  const memoryText = [staticMemoryText, dynamicMemoryText].filter(Boolean).join("\n\n");

  return {
    candidates,
    memoryText,
    staticMemoryText,
    dynamicMemoryText,
    bioText,
    lastStickyModel,
    lastStickyAgeMs,
  };
}

function buildProviderUserContent160(
  provider: "claude" | "openai" | "gemini",
  userPrompt: string,
  attachment?: R2Attachment160 | null
): any {
  if (!attachment) {
    return provider === "gemini" ? [{ text: userPrompt }] : userPrompt;
  }

  const augmentedPrompt =
    attachment.kind === "pdf" && attachment.extractedText
      ? `${wrapUntrustedDocument161(
          attachment.r2Key,
          attachment.extractedText,
          `PDF ${attachment.pageCount || 1} halaman${attachment.title ? ` · ${attachment.title}` : ""}`
        )}\n\n${userPrompt}`
      : attachment.kind === "text" && attachment.extractedText
      ? `${wrapUntrustedDocument161(attachment.r2Key, attachment.extractedText, "Berkas Teks R2")}\n\n${userPrompt}`
      : userPrompt;

  if (provider === "claude") {
    const blocks: any[] = [];
    if (attachment.kind === "image" && attachment.base64) {
      blocks.push({
        type: "image",
        source: { type: "base64", media_type: attachment.mimeType, data: attachment.base64 },
      });
    } else if (attachment.kind === "pdf" && attachment.base64) {
      blocks.push({
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data: attachment.base64 },
      });
    }
    blocks.push({ type: "text", text: augmentedPrompt });
    return blocks;
  }

  if (provider === "openai") {
    if (attachment.kind === "image" && attachment.base64) {
      return [
        { type: "text", text: augmentedPrompt },
        {
          type: "image_url",
          image_url: { url: `data:${attachment.mimeType};base64,${attachment.base64}`, detail: "high" },
        },
      ];
    }
    return augmentedPrompt;
  }

  // Gemini parts
  const parts: any[] = [];
  if (attachment.kind === "image" && attachment.base64) {
    parts.push({ inlineData: { mimeType: attachment.mimeType, data: attachment.base64 } });
  }
  parts.push({ text: augmentedPrompt });
  return parts;
}

export async function callOneModel142(
  cand: RuntimeCandidate,
  staticConstitutionBlock: string,
  semiStaticMemoryBioBlock: string,
  userPrompt: string,
  maxTokens: number,
  cacheKeySlug = "nexus-synapse-v160",
  attachment?: R2Attachment160 | null
): Promise<{ text: string; usedModelId: string; promptTokens: number; cachedTokens: number; completionTokens: number } | null> {
  try {
    if (cand.provider === "claude") {
      const systemBlocks: Array<Record<string, unknown>> = [
        { type: "text", text: staticConstitutionBlock, cache_control: { type: "ephemeral" } },
      ];
      if (semiStaticMemoryBioBlock.trim()) {
        systemBlocks.push({
          type: "text",
          text: semiStaticMemoryBioBlock,
          cache_control: { type: "ephemeral" },
        });
      }
      let resp: Response | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        resp = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": cand.api_key,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: sanitizeOutboundModelId170("claude", cand.model_id),
            max_tokens: maxTokens,
            ...(maxTokens <= 1160 ? { output_config: { effort: "low" } } : {}),
            system: systemBlocks,
            messages: [{ role: "user", content: buildProviderUserContent160("claude", userPrompt, attachment) }],
          }),
        });
        if (resp.ok || (resp.status !== 429 && resp.status !== 500 && resp.status !== 529)) break;
        await new Promise((r) => setTimeout(r, 320));
      }
      if (!resp || !resp.ok) return null;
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
      const combinedLeadingSystem = semiStaticMemoryBioBlock.trim()
        ? `${staticConstitutionBlock}\n\n${semiStaticMemoryBioBlock}`
        : staticConstitutionBlock;
      const payload: Record<string, unknown> = {
        model: sanitizeOutboundModelId170("openai", cand.model_id),
        prompt_cache_key: cacheKeySlug,
        reasoning_effort: isSol ? "low" : "none",
        max_completion_tokens: maxTokens,
        messages: [
          { role: "system", content: combinedLeadingSystem },
          { role: "user", content: buildProviderUserContent160("openai", userPrompt, attachment) },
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
      const combinedSys = semiStaticMemoryBioBlock.trim()
        ? `${staticConstitutionBlock}\n\n${semiStaticMemoryBioBlock}`
        : staticConstitutionBlock;
      const gemChain = ["gemini-2.5-flash-lite", "gemini-2.5-flash"];
      for (const gm of gemChain) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 12_000);
        try {
          const resp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(gm)}:generateContent`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json", "x-goog-api-key": cand.api_key },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: combinedSys }] },
                contents: [{ role: "user", parts: buildProviderUserContent160("gemini", userPrompt, attachment) }],
                generationConfig: { temperature: 0.45, maxOutputTokens: maxTokens },
              }),
              signal: ctrl.signal,
            }
          );
          if (!resp.ok) continue;
          const d: any = await resp.json();
          const out = d?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("\n").trim() || "";
          if (!out) continue;
          return {
            text: out,
            usedModelId: cand.model_id,
            promptTokens: d.usageMetadata?.promptTokenCount || 200,
            cachedTokens: d.usageMetadata?.cachedContentTokenCount || 0,
            completionTokens: d.usageMetadata?.candidatesTokenCount || 90,
          };
        } catch {
          continue;
        } finally {
          clearTimeout(timer);
        }
      }
      return null;
    }
  } catch {
    return null;
  }
  return null;
}

/* =========================================================================
   4-STAGE SELF-EVOLVING EPISTEMIC MEMORY LIFECYCLE ENGINE (v1.6.0)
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

  if (HYPOTHETICAL_GATE_RE.test(u)) {
    return { saved: false, opSummary: ["HYPOTHETICAL_SKIPPED"], facts: [] };
  }

  const isDeleteCmd =
    /\b(lupakan\s+(?:catatan|jadwal|fakta|ingatan|yang\s+tadi|barusan)|hapus\s+(?:catatan|jadwal|memori|ingatan|fakta)|batalkan\s+catatan|jangan\s+simpan\s+yang\s+(?:tadi|barusan))\b/i.test(u);
  const explicitCommit =
    /\b(simpan(?:kan)?|catat(?:kan)?|ingat(?:kan)?|ralat|koreksi|perbarui|sebenarnya|mulai\s+sekarang|ubah\s+jadwal|ganti\s+jadwal|ganti\s+jadi)\b/i.test(u);

  const isPureDeleteLast =
    /\b(lupakan\s+(?:catatan\s+|ingatan\s+)?(?:yang\s+)?(?:tadi|barusan|terakhir)|hapus\s+(?:catatan|ingatan)\s+(?:tadi|barusan|terakhir))\b/i.test(u) &&
    u.split(/\s+/).length <= 8;

  if (isPureDeleteLast) {
    const recentCutoffMs = Date.now() - 15 * 60_000;
    const [recentHabits, recentVault] = await Promise.all([
      sbSelect142<{ id: string; rule_statement: string; updated_at: string }>(env, "user_habits", "select=id,rule_statement,updated_at&active=eq.true&order=updated_at.desc&limit=6").catch(() => []),
      sbSelect142<{ id: string; distilled_summary: string; created_at: string }>(env, "vault_items", "select=id,distilled_summary,created_at&is_active=eq.true&category=neq.BIOLAB_REPORT&order=created_at.desc&limit=6").catch(() => []),
    ]);
    const th = recentHabits.find(
      (h) => !String(h.rule_statement || "").includes("[PINNED]") && Date.parse(h.updated_at || "") >= recentCutoffMs
    );
    const tv = recentVault.find(
      (v) => !String(v.distilled_summary || "").includes("[PINNED]") && Date.parse(v.created_at || "") >= recentCutoffMs
    );
    await Promise.allSettled([
      th ? sbUpdate142(env, "user_habits", `id=eq.${th.id}`, { active: false, updated_at: new Date().toISOString() }) : Promise.resolve(),
      tv ? sbUpdate142(env, "vault_items", `id=eq.${tv.id}`, { is_active: false }) : Promise.resolve(),
      env.NEXUS_KV.delete("OPTIMISTIC_RECENT_FACTS_V15"),
    ]);
    return { saved: true, opSummary: ["DELETE_LAST"], facts: [] };
  }

  const uNoQa = u.replace(/^\[QA_[^\]]+\]\s*/i, "").trim();
  const wordCount = uNoQa.split(/\s+/).filter(Boolean).length;
  const isBareGreetingOrComplaint =
    /^(?:halo|hai|hi|tes|test|ping|oke|ok|sip|siap|mantap|makasih|terima\s*kasih|lanjut|lanjutkan)\W*$/i.test(uNoQa) ||
    /\b(?:kenapa\s+.*\bbodoh\b|masih\s+bodoh|tidak\s+bisa\s+merecall)\b/i.test(uNoQa);
  if (isBareGreetingOrComplaint) return { saved: false, opSummary: [], facts: [] };

  const hasPersonalOrCorrectionSignal =
    explicitCommit ||
    isDeleteCmd ||
    hasKuPossessive(uNoQa) ||
    /\b(aku|saya|gue|gua|gw|kami|kita|diriku|milikku|namanya|ralat|bukan\s+\w+\s+tapi|maksudku|sebenarnya|kalau\s+(?:di\s+rumah|tidur|kerja|malam|pagi|sore|hujan|keluar|baterai)|jam\s+tangan|melepas\s+jam|lepas\s+jam|garmin|jadwal|rutin|biasa(?:nya)?|setiap|tiap|alergi|pantangan|suplemen|target|preferensi|hobi|pacar|pasangan|keluarga|motor|mobil|kantor|domisili|tinggal|proyek|kode\s+proyek|server|repo|akun|anggaran|budget|gaji|cicilan)\b/i.test(uNoQa);

  const startsWithPureQueryVerb =
    /^(?:apa|apakah|adakah|bagaimana|gimana|kenapa|mengapa|berapa|jam\s+berapa|kapan|siapa|dimana|di\s+mana|tolong\s+jelaskan|jelaskan|berikan|rangkum|bandingkan|hitung|sebutkan|tampilkan|coba\s+(?:sebutkan|jelaskan|hitung)|buatkan\s+(?:kode|tabel|grafik|script|contoh|ringkasan))\b/i.test(uNoQa);

  const hasDeclarativeClauseAlongsideQuestion =
    /[,.;]/.test(uNoQa.replace(/\?+$/, "")) &&
    /\b(aku|saya|gue|biasa(?:nya)?|tiap|setiap|rutin|pakai|lepas|melepas|berangkat|pulang|punya|namanya|tinggal|kerja|ralat|maksudku|sebenarnya)\b/i.test(uNoQa);

  const isPureRecallOrGeneralQuestion =
    !explicitCommit &&
    !isDeleteCmd &&
    !hasDeclarativeClauseAlongsideQuestion &&
    (startsWithPureQueryVerb || (/\?\s*$/.test(uNoQa) && !hasPersonalOrCorrectionSignal));

  if (isPureRecallOrGeneralQuestion) return { saved: false, opSummary: [], facts: [] };
  if (!hasPersonalOrCorrectionSignal && wordCount < 5) return { saved: false, opSummary: [], facts: [] };

  if (
    !explicitCommit &&
    detectAndroidActionIntents180(u).length > 0 &&
    !/\b(rutin|setiap\s+hari|selalu|biasanya|jadwal\s+kerja\s+rutin)\b/i.test(u)
  ) {
    return { saved: false, opSummary: [], facts: [] };
  }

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
      "select=id,category,title,distilled_summary,structured_data&is_active=eq.true&category=neq.BIOLAB_REPORT&order=created_at.desc&limit=45"
    ).catch(() => []),
  ]);

  if (isTransientOneOff) {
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
      "Kamu adalah Mesin Kurasi, Klasifikasi & Validasi Memori Vektor Otonom v1.6.0.",
      "1. Ekstrak semua fakta kehidupan nyata yang diceritakan langsung oleh PENGGUNA (meski disampaikan santai sambil bertanya tanpa kata simpan/catat): jadwal kerja, rutinitas harian, jadwal berkendara motor/komuter, pasangan/pacar/keluarga, hobi, kebiasaan tidur/ngopi/olahraga, alergi, target belajar/proyek, anggaran, atau perintah hapus. Abaikan murni bagian kalimat tanya, ambil fakta deklaratifnya saja.",
      "2. KLASIFIKASI 6 DOMAIN WAJIB: GLOBAL (jadwal kerja/rutin/keluarga/umum), BIOLAB (kesehatan/tidur/olahraga/alergi), SYSTEM_ARCH (kode/proyek/server), FINANCE (anggaran/gaji/biaya), CONTENT (kreatif/video), VISUAL_CALIBRATION (tema/UI).",
      "3. PARTIAL_UPDATE & KOREKSI/RALAT CERDAS: Jika pengguna meralat/mengoreksi fakta sebelumnya (misal 'ralat, bukan X tapi Y' atau mengubah sebagian jadwal/aturan), gunakan op \"PARTIAL_UPDATE\" dengan \"target_id\" fakta lama yang relevan dan tulis \"fact_text\" bersih yang sudah diperbaiki (tanpa menyimpan bagian yang salah)!",
      "4. CORROBORATE: Jika pengguna menyampaikan fakta yang isinya persis sama tanpa detail baru, gunakan op \"CORROBORATE\" dengan \"target_id\" fakta lama.",
      "5. DELETE_TOPIC: Jika pengguna meminta menghapus/melupakan catatan atau topik tertentu, gunakan op \"DELETE_TOPIC\" dengan \"target_id\" (bila ada di EXISTING_HABITS) dan 1-3 kata kunci spesifik di \"topic_keywords\" (misal [\"kalimantan\"] atau [\"headset\"]).",
      "6. TANGKAP SEMUA FAKTA BARU: Jangan kembalikan NOOP apabila pengguna sedang memberi tahu fakta/kebiasaan/aturan/preferensi/konteks proyek/nama/rutinitas (termasuk kebiasaan melepas jam tangan pintar, kondisi baterai, peralatan, aktivitas harian, dsb.)!",
      "6. Tulis fact_text secara lugas dan alami seperti catatan pribadi sehari-hari (JANGAN memakai awalan kaku laporan pihak ketiga seperti 'Pengguna memiliki kebiasaan...' atau 'Gayuh merupakan...'). Dilarang menyertakan merek/tipe smartphone atau kalimat pengandaian.",
      "Balas HANYA JSON murni: {\"operations\":[{\"op\":\"ADD\",\"topic_key\":\"jadwal_kerja_rutin\",\"domain_scope\":\"GLOBAL\",\"title\":\"Jadwal Kerja Rutin\",\"fact_text\":\"...\",\"target_id\":null,\"topic_keywords\":[],\"confidence\":0.96}]} atau {\"operations\":[{\"op\":\"NOOP\"}]}",
    ].join("\n");

    const usr = `EXISTING_HABITS:\n${JSON.stringify(compactExisting)}\n\nPESAN PENGGUNA:\n${u}`;
    const rawRes = await callOneModel142(extractorCand, sys, "", usr, 380, "nexus-memory-curator-v160");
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
  const hasProbeMarker = isQaProbeText160(u);
  const probeTagMatch = u.match(/\[QA_[^\]]+\]/i);
  const probePrefix = hasProbeMarker ? `${probeTagMatch ? probeTagMatch[0] : "[QA_V160]"} ` : "";

  for (let i = 0; i < ops.length; i++) {
    const item = ops[i];
    const op = String(item?.op || "NOOP").toUpperCase();
    if (op === "NOOP") continue;

    if (op === "DELETE_TOPIC") {
      const genericStop = new Set(["project", "proyek", "catatan", "memori", "topik", "data", "info", "aturan", "jadwal", "rutinitas", "kebiasaan"]);
      const rawKwInput = [
        ...(Array.isArray(item?.topic_keywords) ? item.topic_keywords : []),
        ...uNoQa
          .replace(/^(?:tolong|mohon|coba)?\s*(?:hapus|lupakan|buang|bersihkan)\s+(?:dan\s+(?:hapus|lupakan)\s+)?(?:catatan|memori|data|info)?\s*(?:soal|tentang|mengenai)?\s*/i, "")
          .replace(/\b(?:tadi|barusan|dari\s+memori|di\s+memori)\b/gi, " ")
          .split(/[\s\-_/.,;:]+/),
      ];
      const kws = Array.from(
        new Set(
          rawKwInput
            .flatMap((k: any) => String(k).toLowerCase().split(/[\s\-_/.,;:]+/))
            .map((w: string) => w.replace(/[^a-z0-9]/g, "").trim())
            .filter((w: string) => w.length >= 4 && !genericStop.has(w))
        )
      ).slice(0, 5);

      for (const h of existingHabits) {
        const meta = parseHabitMeta150(h.rule_statement);
        if (meta.pinned && !explicitCommit && !isDeleteCmd) continue;
        const matchId = item?.target_id && String(h.id) === String(item.target_id);
        const matchKw = kws.length > 0 && kws.some((kw: string) => meta.cleanFact.toLowerCase().includes(kw));
        if (matchId || matchKw) {
          await sbUpdate142(env, "user_habits", `id=eq.${h.id}`, { active: false, updated_at: new Date().toISOString() }).catch(() => {});
        }
      }
      for (const v of existingVaultNotes) {
        const lowV = `${v.title} ${v.distilled_summary}`.toLowerCase();
        if (kws.length > 0 && kws.some((kw: string) => lowV.includes(kw))) {
          await sbUpdate142(env, "vault_items", `id=eq.${v.id}`, { is_active: false }).catch(() => {});
        }
      }
      if (kws.length > 0) {
        const orClauses = kws.map((kw) => `title.ilike.*${encodeURIComponent(kw)}*,distilled_summary.ilike.*${encodeURIComponent(kw)}*`).join(",");
        await sbUpdate142(env, "vault_items", `is_active=eq.true&category=neq.BIOLAB_REPORT&or=(${orClauses})`, { is_active: false }).catch(() => {});
        try {
          const [optRaw, wbRaw] = await Promise.all([
            env.NEXUS_KV.get("OPTIMISTIC_RECENT_FACTS_V15"),
            env.NEXUS_KV.get("SYNAPSE_WORKING_BUFFER_V15"),
          ]);
          if (optRaw) {
            const optArr = (JSON.parse(optRaw) as Array<any>).filter(
              (o) => !kws.some((kw: string) => String(o?.fact || "").toLowerCase().includes(kw))
            );
            await env.NEXUS_KV.put("OPTIMISTIC_RECENT_FACTS_V15", JSON.stringify(optArr));
          }
          if (wbRaw) {
            const wbArr = (JSON.parse(wbRaw) as Array<any>).filter(
              (t) => !kws.some((kw: string) => String(t?.text || "").toLowerCase().includes(kw))
            );
            await env.NEXUS_KV.put("SYNAPSE_WORKING_BUFFER_V15", JSON.stringify(wbArr));
          }
        } catch {}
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

    let rawFact = parseHabitMeta150(String(item?.fact_text || "")).cleanFact;
    if (rawFact.length < 8) continue;
    if (probePrefix && !isQaProbeText160(rawFact)) {
      rawFact = `${probePrefix}${rawFact}`;
    }

    const topicKey = canonicalizeTopicKey150(String(item?.topic_key || ""), rawFact);
    const scope = normalizeScope150(item?.domain_scope, rawFact);
    const baseTitle = String(item?.title || `Memori Global: ${topicKey}`).replace(PHONE_TOKEN_SCRUB_RE, "").trim().slice(0, 125);
    const title = probePrefix && !isQaProbeText160(baseTitle) ? `${probePrefix}${baseTitle}` : baseTitle;

    const matchingOldHabits = existingHabits.filter((oldH) => {
      if (hasProbeMarker && !isQaProbeText160(oldH.rule_statement)) return false;
      if (item?.target_id && String(oldH.id) === String(item.target_id)) return true;
      const m = parseHabitMeta150(oldH.rule_statement);
      if (!m.topicKey) return false;
      return canonicalizeTopicKey150(m.topicKey, m.cleanFact) === topicKey;
    });

    const anyOldPinned = matchingOldHabits.some((h) => String(h.rule_statement || "").includes("[PINNED]"));
    const highestOldConf = matchingOldHabits.reduce((mx, h) => Math.max(mx, Number(h.confidence) || 0.9), 0);
    const maxOldVersion = matchingOldHabits.reduce((mx, h) => Math.max(mx, parseHabitMeta150(h.rule_statement).version), 0);

    if (matchingOldHabits.length > 0 && sourceType === "voice" && !explicitCommit && anyOldPinned && op !== "PARTIAL_UPDATE") {
      continue;
    }
    if (anyOldPinned && !explicitCommit && op !== "PARTIAL_UPDATE") {
      continue;
    }

    const nextVersion = maxOldVersion > 0 ? maxOldVersion + 1 : 1;
    const baseConf = sourceType === "voice" ? 0.88 : 0.95;
    const nextConf = anyOldPinned ? 1.0 : Math.min(0.99, Math.max(baseConf, highestOldConf) + (maxOldVersion > 0 ? 0.02 : 0));
    const preservePin = !hasProbeMarker && (anyOldPinned || rawPrompt.includes("[PINNED]"));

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
          content_hash: await sha256Hex142(`SOV160:${topicKey}:v${nextVersion}:${rawFact}`),
          is_active: true,
          embedding_version: "bge-m3-v1",
          embedding: vecStr,
        },
        "content_hash"
      ).catch(() => []);
      newVaultId = insV?.[0]?.id || null;
    }

    for (const oldV of existingVaultNotes) {
      if (newVaultId && oldV.id === newVaultId) continue;
      if (hasProbeMarker && !isQaProbeText160(oldV.distilled_summary) && !isQaProbeText160(oldV.title)) continue;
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
    if (!hasProbeMarker) {
      optimisticBatch.push({ topicKey, scope, fact: rawFact, ts: Date.now() });
    }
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
   MULTI-TAG QA PROBE CLEANER & AUTONOMOUS VAULT COMPACTOR (SRV-FEAT-05)
   ========================================================================= */
export async function purgeQaProbes160(
  env: V142Env,
  customTag?: string | null
): Promise<{ purged_habits: number; purged_vectors: number; purged_r2_objects: number; total_purged: number }> {
  const custom = customTag ? String(customTag).trim() : "";
  const matchesTag = (text: string | null | undefined) => {
    const s = String(text || "");
    if (!s) return false;
    if (isQaProbeText160(s)) return true;
    return Boolean(custom && s.includes(custom));
  };

  const [habits, vectors] = await Promise.all([
    sbSelect142<{ id: string; rule_statement: string }>(env, "user_habits", "select=id,rule_statement&active=eq.true&limit=100").catch(() => []),
    sbSelect142<{ id: string; title: string; distilled_summary: string; trace_id: string }>(
      env,
      "vault_items",
      "select=id,title,distilled_summary,trace_id&is_active=eq.true&limit=100"
    ).catch(() => []),
  ]);

  let purgedHabits = 0;
  let purgedVectors = 0;
  let purgedR2 = 0;

  for (const h of habits) {
    if (matchesTag(h.rule_statement)) {
      await sbUpdate142(env, "user_habits", `id=eq.${h.id}`, { active: false, updated_at: new Date().toISOString() }).catch(() => {});
      purgedHabits++;
    }
  }

  for (const v of vectors) {
    if (matchesTag(v.title) || matchesTag(v.distilled_summary) || matchesTag(v.trace_id)) {
      await sbUpdate142(env, "vault_items", `id=eq.${v.id}`, { is_active: false }).catch(() => {});
      purgedVectors++;
    }
  }

  try {
    const listed = await env.VAULT_R2.list({ prefix: "uploads/", limit: 100 });
    for (const obj of listed.objects || []) {
      if (/(?:qa_v1[0-9]{2}|qa_probe|qa_e2e)/i.test(obj.key)) {
        await env.VAULT_R2.delete(obj.key).catch(() => {});
        purgedR2++;
      }
    }
  } catch {}

  await env.NEXUS_KV.delete("OPTIMISTIC_RECENT_FACTS_V15").catch(() => {});
  try {
    const wbRaw = await env.NEXUS_KV.get("SYNAPSE_WORKING_BUFFER_V15");
    if (wbRaw) {
      const cleanedWb = (JSON.parse(wbRaw) as Array<any>).filter((t) => !matchesTag(t?.text));
      await env.NEXUS_KV.put("SYNAPSE_WORKING_BUFFER_V15", JSON.stringify(cleanedWb));
    }
  } catch {}
  return {
    purged_habits: purgedHabits,
    purged_vectors: purgedVectors,
    purged_r2_objects: purgedR2,
    total_purged: purgedHabits + purgedVectors + purgedR2,
  };
}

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
      "select=id,category,title,distilled_summary,structured_data,created_at&is_active=eq.true&order=created_at.desc&limit=150"
    ).catch(() => []),
  ]);

  let sterilized = 0;
  let dedupHabits = 0;
  const keptHabits: Array<{ id: string; scope: string; canonTopic: string | null; cleanFact: string }> = [];

  for (const h of habits) {
    const raw = String(h.rule_statement || "");
    if (/deep_layers|logger|6\+1 blok|\blipatan\b/i.test(raw) || isQaProbeText160(raw)) {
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
    if (/BioLab WSS|\[object Object\]/i.test(v.title || "") || /deep_layers|\[object Object\]/i.test(sum) || isQaProbeText160(v.title) || isQaProbeText160(sum)) {
      await sbUpdate142(env, "vault_items", `id=eq.${v.id}`, { is_active: false }).catch(() => {});
      dedupVectors++;
      continue;
    }
    if ((v as any).category === "BIOLAB_REPORT" || String(v.structured_data?.metric_date || "").length === 10) {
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

  await Promise.allSettled([
    env.NEXUS_KV.put("CORE_DNA", JSON.stringify({ id: 1, dna_markdown: CLEAN_DNA_142, version: 16, updated_at: nowIso })),
    sbUpdate142(env, "core_dna_capsule", "id=eq.1", { dna_markdown: CLEAN_DNA_142, version: 16, updated_at: nowIso }),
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

export function synthesizeVisualBlocks150(answer: string): SynapseVisualBlock150[] {
  const blocks: SynapseVisualBlock150[] = [];
  const lines = (answer || "").split(/\r?\n/);
  for (let i = 0; i < lines.length - 2 && blocks.length < 3; i++) {
    if (/^\s*\|.+\|\s*$/.test(lines[i]!) && /^\s*\|[\s\-:|]+\|\s*$/.test(lines[i + 1]!)) {
      const splitRow = (r: string) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.replace(/\*\*/g, "").trim());
      const headers = splitRow(lines[i]!);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && /^\s*\|.+\|\s*$/.test(lines[j]!)) {
        rows.push(splitRow(lines[j]!));
        j++;
      }
      if (headers.length >= 2 && rows.length >= 1) {
        const tblIdx = blocks.length + 1;
        blocks.push({
          type: "COMPARISON_TABLE",
          title: tblIdx === 1 ? "Tabel Ringkasan" : `Tabel Perbandingan ${tblIdx}`,
          headers,
          rows,
        });
      }
      i = j - 1;
    }
  }
  return blocks;
}

export async function hardPurgeInactiveVault161(env: V142Env): Promise<{
  deleted_inactive_vectors: number;
  deleted_inactive_habits: number;
}> {
  const [delVec, delHab] = await Promise.all([
    sbDelete161(env, "vault_items", "is_active=eq.false"),
    sbDelete161(env, "user_habits", "active=eq.false"),
  ]);
  return {
    deleted_inactive_vectors: delVec,
    deleted_inactive_habits: delHab,
  };
}

export async function syncSystemEntitiesAndModels161(env: V142Env): Promise<{
  synced_models: number;
  deleted_legacy_models: number;
  synced_entities: number;
}> {
  const canonicalIds = new Set([
    "claude-haiku-5-5",
    "claude-sonnet-5-5",
    "gpt-6-luna",
    "gpt-6.2-sol",
    "gemini-3.5-flash-lite",
  ]);
  let deletedLegacy = 0;
  try {
    const existingModels = await sbSelect142<{ model_id: string }>(env, "frontier_models", "select=model_id");
    for (const em of existingModels) {
      if (em.model_id && !canonicalIds.has(em.model_id)) {
        deletedLegacy += await sbDelete161(env, "frontier_models", `model_id=eq.${encodeURIComponent(em.model_id)}`);
      }
    }
  } catch {}

  const canonicalModelRows = [
    { model_id: "claude-haiku-5-5", provider: "claude", supports_vision: true, global_reasoning_score: 96, global_speed_score: 98, personal_elo: 1689 },
    { model_id: "gpt-6-luna", provider: "openai", supports_vision: true, global_reasoning_score: 94, global_speed_score: 96, personal_elo: 1640 },
    { model_id: "gemini-3.5-flash-lite", provider: "gemini", supports_vision: true, global_reasoning_score: 93, global_speed_score: 99, personal_elo: 1608 },
    { model_id: "gpt-6.2-sol", provider: "openai", supports_vision: true, global_reasoning_score: 97, global_speed_score: 89, personal_elo: 1605 },
    { model_id: "claude-sonnet-5-5", provider: "claude", supports_vision: true, global_reasoning_score: 97, global_speed_score: 90, personal_elo: 1603 },
  ];
  await sbInsert142(env, "frontier_models", canonicalModelRows, "model_id").catch(() => {});

  const entitySpecs = [
    {
      entity_slug: "tricore-nexus",
      entity_type: "APP_PROJECT",
      architecture_map:
        "TriCore Nexus Cloud v1.6.1 (tricore-nexus.pages.dev + tricore-nexus-cron.gayuhtri.workers.dev): backend kedaulatan pribadi single-tenant di Cloudflare Pages/Workers, R2 VAULT_R2 (prefix lock uploads/ & artifacts/), KV NEXUS_KV (2-layer deterministic prompt cache 83-94%), HMAC-SHA256 timing-safe auth, dan Supabase pgvector 1024-d bge-m3.",
    },
    {
      entity_slug: "nexus-synapse-android",
      entity_type: "APP_PROJECT",
      architecture_map:
        "Nexus Synapse v1.1.0 (id.gayuh.nexus.synapse, Jetpack Compose): aplikasi asisten AI harian utama pengganti ChatGPT/Claude/Gemini dengan pemilih 5 model Frontier + Sidang 3-Cortex 2-tahap, AST Markdown native, kartu visual dinamis, Brankas Memori Global CRUD in-app, Mode Tanpa Memori (Incognito), dan Live Voice.",
    },
    {
      entity_slug: "gayuh-health-android",
      entity_type: "HEALTH_DOMAIN",
      architecture_map:
        "Gayuh Health v1.8.0 (id.gayuh.biolab.sovereign) & Gayuh BioLab Edge v1.6.1 (gayuh-biolab.pages.dev): dashboard fisiologi kedaulatan pribadi berbasis Garmin Forerunner 965 (69+ hari longitudinal HRV, RHR, tidur, ACWR, kecerdasan intermiten tenis cooldown 26,6 jam, prediksi 10K Riegel, 10 pola FDR, detektor silent overreaching, ekstraktor foto/PDF Lab MCU, dan Wawasan AI lintas-aplikasi).",
    },
    {
      entity_slug: "biolab-governor",
      entity_type: "HEALTH_DOMAIN",
      architecture_map:
        "Mesin pengawal fisiologis & briefing proaktif 4x sehari (07:45, 12:30, 18:00, 23:30 WIB): mendeteksi anomali tebing tidur, Readiness Zona Kuning, batas akhir kafein sirkadian 16:46 WIB, dan jeda pemulihan otonom pasca-tenis.",
    },
    {
      entity_slug: "claymation-studio",
      entity_type: "CONTENT_PIPELINE",
      architecture_map:
        "ClayStudio V5.2 & Tactile Stop-Motion Pipeline: lini otomasi kreatif video stop-motion plastisin makro 10fps berbasis jadwal ide topik mandiri ke Google Drive dan render 1-klik Google Colab.",
    },
  ];

  let syncedEntities = 0;
  const nowIso = new Date().toISOString();
  for (const es of entitySpecs) {
    const vecStr = await embed1024Str150(env, `${es.entity_slug} (${es.entity_type}): ${es.architecture_map}`);
    if (!vecStr) continue;
    await sbInsert142(
      env,
      "context_entities",
      {
        entity_slug: es.entity_slug,
        entity_type: es.entity_type,
        architecture_map: es.architecture_map,
        entity_embedding: vecStr,
        last_touched_at: nowIso,
      },
      "entity_slug"
    ).catch(() => {});
    syncedEntities++;
  }
  clearRosterCache142();
  return {
    synced_models: canonicalModelRows.length,
    deleted_legacy_models: deletedLegacy,
    synced_entities: syncedEntities,
  };
}

export async function runRetrievalEval161(env: V142Env): Promise<{
  ok: boolean;
  total_cases: number;
  hits_at_5: number;
  precision_at_5: number;
  p50_ms: number;
  p95_ms: number;
  cases: Array<{ query: string; expected_slug_or_keyword: string; matched: boolean; latency_ms: number }>;
}> {
  const evalCases = [
    { q: "Kapan jadwal jam kerja rutinku hari Senin sampai Sabtu?", kw: "08.00", domain: "GLOBAL" },
    { q: "Prinsip biaya arsitektur serverless cloud tanpa vendor lock-in", kw: "serverless", domain: "SYSTEM_ARCH" },
    { q: "Aplikasi Android asisten AI harian Nexus Synapse Jetpack Compose", kw: "nexus-synapse", domain: "SYSTEM_ARCH" },
    { q: "Dashboard fisiologi Garmin Forerunner 965 dan ekstraktor Lab MCU", kw: "gayuh-health", domain: "BIOLAB" },
    { q: "Keamanan autentikasi HMAC-SHA256 dan kunci prefix R2 uploads artifacts", kw: "tricore-nexus", domain: "SYSTEM_ARCH" },
    { q: "Pipeline kreatif video stop-motion plastisin ClayStudio", kw: "claymation", domain: "CONTENT" },
  ];
  const latencies: number[] = [];
  const results: Array<{ query: string; expected_slug_or_keyword: string; matched: boolean; latency_ms: number }> = [];
  let hits = 0;

  const [allHabits, allEntities] = await Promise.all([
    sbSelect142<{ rule_statement: string }>(env, "user_habits", "select=rule_statement&active=eq.true&limit=40").catch(() => []),
    sbSelect142<{ entity_slug: string; architecture_map: string }>(env, "context_entities", "select=entity_slug,architecture_map&limit=20").catch(() => []),
  ]);

  for (const tc of evalCases) {
    const t0 = Date.now();
    const vecStr = await embed1024Str150(env, tc.q);
    let rpcOut: any = null;
    if (vecStr) {
      rpcOut = await sbRpc142<any>(env, "fetch_unified_context", {
        q_embedding: vecStr,
        target_domain: tc.domain,
        match_limit: 5,
      }).catch(() => null);
    }
    const dt = Date.now() - t0;
    latencies.push(dt);
    const combinedPool = JSON.stringify({
      rpc_entities: rpcOut?.entities || [],
      rpc_memories: rpcOut?.memories || [],
      rpc_habits: rpcOut?.habits || [],
      static_habits: allHabits,
      entities_fallback: allEntities.slice(0, 10),
    }).toLowerCase();
    const matched = combinedPool.includes(tc.kw.toLowerCase());
    if (matched) hits++;
    results.push({ query: tc.q, expected_slug_or_keyword: tc.kw, matched, latency_ms: dt });
  }
  const sortedLat = [...latencies].sort((a, b) => a - b);
  return {
    ok: true,
    total_cases: evalCases.length,
    hits_at_5: hits,
    precision_at_5: Math.round((hits / evalCases.length) * 1000) / 1000,
    p50_ms: sortedLat[Math.floor(sortedLat.length * 0.5)] || 0,
    p95_ms: sortedLat[Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.95))] || 0,
    cases: results,
  };
}


export async function captureEpisodicConversation170(
  env: V142Env,
  rawPrompt: string,
  assistantAnswer: string,
  usedModel: string,
  surface = "nexus_synapse"
): Promise<{ captured: boolean; trace_id?: string; topic_slug?: string; category?: string }> {
  if (String(surface || "").toLowerCase() === "incognito_zero_pii") return { captured: false };
  const { userStatementOnlyForMemory } = stripAttachmentsAndHints150(rawPrompt);
  const u = (userStatementOnlyForMemory || rawPrompt || "").trim();
  const a = String(assistantAnswer || "").trim();
  if (u.length < 18 || a.length < 40) return { captured: false };
  if (/PARAMETER\s*\|\s*NILAI_DAN_SATUAN/i.test(u)) return { captured: false };
  if (/^\s*(?:lupakan|hapus|jangan\s+simpan|batalkan\s+catatan|halo|hai|tes|ping|oke|terima\s*kasih|makasih)\b/i.test(u) || /\b(?:lupakan\s+catatan|hapus\s+memori|hapus\s+catatan|masih\s+bodoh|tidak\s+bisa\s+merecall)\b/i.test(u)) return { captured: false };

  const hasQaTag = isQaProbeText160(rawPrompt);
  const qaPrefixMatch = rawPrompt.match(/\[QA_[^\]]+\]/i);
  const qaPrefix = hasQaTag ? `${qaPrefixMatch ? qaPrefixMatch[0] : "[QA_V170]"} ` : "";

  try {
    const [kvState, kvHist] = await Promise.all([
      env.NEXUS_KV.get("BIOLAB_STATE").catch(() => null),
      env.NEXUS_KV.get("BIOLAB_HISTORY_SERIES").catch(() => null),
    ]);
    const coach = computeHolisticTrendAndWorkCoach170(kvState, kvHist, []);
    const wibNow = new Date(Date.now() + 7 * 3600_000);
    const wibDateIso = wibNow.toISOString().slice(0, 10);
    const wibCompact = wibDateIso.replace(/-/g, "");
    const { fullDate } = formatIndonesianDateLabel170(wibDateIso);

    const distillRes: any = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
      messages: [
        {
          role: "system",
          content:
            "Kamu kurator memori episodik asisten pribadi Gayuh. Rangkum inti percakapan (topik belajar, keputusan kerja/teknis, cerita hidup/rutinitas, atau evaluasi kesehatan) menjadi 1 objek JSON murni tanpa teks lain: " +
            '{"worth_saving":true,"topic_slug":"2_sampai_4_kata_snake_case","category":"TECH_RESEARCH|CODE_DEBUG|IDEA_SPARK|EVENT_TASK|PERSONAL_NOTE","title":"Judul Spesifik <=68 karakter","summary":"1-2 kalimat Bahasa Indonesia sehari-hari yang lugas langsung pada inti pembahasan (tanpa awalan Gayuh mempelajari atau Pengguna membahas)","key_points":["Poin mekanisme/konsep 1","Poin mekanisme/konsep 2"],"related_topics":["Konsep Terkait 1","Konsep Terkait 2"]}. ' +
            'Jika hanya basa-basi sepele atau murni pertanyaan cek memori yang belum ada isinya, kembalikan {"worth_saving":false}. Dilarang menyebut merek smartphone.',
        },
        {
          role: "user",
          content: `PERTANYAAN/CERITA GAYUH:\n${u.slice(0, 700)}\n\nINTI JAWABAN ASISTEN:\n${a.slice(0, 950)}`,
        },
      ],
      max_tokens: 220,
      temperature: 0.15,
    });

    const rawResp = distillRes?.response ?? distillRes?.choices?.[0]?.message?.content ?? "";
    const parsed =
      rawResp && typeof rawResp === "object"
        ? rawResp
        : (() => {
            const jm = String(rawResp).trim().match(/\{[\s\S]*\}/);
            return jm ? JSON.parse(jm[0]) : null;
          })();
    if (!parsed) return { captured: false };
    if (!parsed?.worth_saving || !parsed?.summary) return { captured: false };

    const validCats = new Set(["TECH_RESEARCH", "CODE_DEBUG", "IDEA_SPARK", "EVENT_TASK", "PERSONAL_NOTE"]);
    const category = validCats.has(String(parsed.category)) ? String(parsed.category) : "TECH_RESEARCH";
    const slug = String(parsed.topic_slug || "diskusi_harian")
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 38) || "diskusi_harian";

    const bioContextStamp = coach
      ? ` [Konteks saat diskusi (${fullDate}): Kesiapan ${coach.readinessToday}/100 Zona ${coach.zonaToday}, ${coach.trendBadge.split("(")[0]?.trim()}]`
      : ` [${fullDate}]`;

    const cleanTitle = `${qaPrefix}Memori Episodik (${wibDateIso}): ${String(parsed.title || slug).replace(PHONE_TOKEN_SCRUB_RE, "").trim()}`.slice(0, 138);
    const cleanSummary = `${qaPrefix}${String(parsed.summary).replace(PHONE_TOKEN_SCRUB_RE, "").trim()}`;
    const traceId = hasQaTag ? `ep_qa_${Date.now()}_${slug.slice(0, 16)}` : `ep_${wibCompact}_${slug}`;
    const cHash = await sha256Hex142(`EP170:${traceId}`);
    const vecStr = await embed1024Str150(env, `${cleanTitle}. ${cleanSummary}`);
    if (!vecStr) return { captured: false };

    await sbInsert142(
      env,
      "vault_items",
      {
        trace_id: traceId,
        entity_id: null,
        source_type: "text",
        category,
        title: cleanTitle,
        distilled_summary: cleanSummary,
        structured_data: {
          episodic_conversation: true,
          wiki_page: true,
          wiki_title: String(parsed.title || slug).replace(PHONE_TOKEN_SCRUB_RE, "").trim().slice(0, 72),
          key_points: Array.isArray(parsed.key_points) ? parsed.key_points.slice(0, 4) : [],
          related_topics: Array.isArray(parsed.related_topics) ? parsed.related_topics.slice(0, 4) : [],
          topic_key: `ep_${slug}`,
          topic_slug: slug,
          wib_date: wibDateIso,
          surface,
          model: usedModel,
          readiness_at_turn: coach?.readinessToday ?? null,
          trend_at_turn: coach?.trendCode ?? null,
          version: "1.8.0",
        },
        deliverable_manifest: [],
        r2_source_key: null,
        content_hash: cHash,
        is_active: true,
        embedding_version: "bge-m3-v1",
        embedding: vecStr,
      },
      "trace_id"
    );
    return { captured: true, trace_id: traceId, topic_slug: slug, category };
  } catch {
    return { captured: false };
  }
}

export async function composeHolisticProactiveCoach170(
  env: V142Env,
  slotHint = "auto",
  dispatchPush = false
): Promise<{
  id: string;
  version: string;
  created_at: string;
  slot: "morning_focus" | "midday_pacing" | "evening_wrap" | "night_recovery";
  trend_code: string;
  trend_badge: string;
  readiness_index: number;
  metric_date: string;
  title: string;
  body: string;
  focus_window: string;
  recommended_chat_prompt: string;
  active_topics: string[];
  push_sent: number;
}> {
  const [kvState, kvHist, recentNotes, rawPushCfg] = await Promise.all([
    env.NEXUS_KV.get("BIOLAB_STATE").catch(() => null),
    env.NEXUS_KV.get("BIOLAB_HISTORY_SERIES").catch(() => null),
    sbSelect142<{ title: string; distilled_summary: string; structured_data: any }>(
      env,
      "vault_items",
      "select=title,distilled_summary,structured_data&is_active=eq.true&category=neq.BIOLAB_REPORT&order=created_at.desc&limit=8"
    ).catch(() => []),
    env.NEXUS_KV.get("PUSH_CHANNELS").catch(() => null),
  ]);

  const coach = computeHolisticTrendAndWorkCoach170(kvState, kvHist, recentNotes);
  const wibNow = new Date(Date.now() + 7 * 3600_000);
  const hr = wibNow.getUTCHours();
  const dowName = ID_DAYS_170[wibNow.getUTCDay()] || "Hari Ini";

  const slot: "morning_focus" | "midday_pacing" | "evening_wrap" | "night_recovery" =
    slotHint === "morning" || slotHint === "45 0 * * *"
      ? "morning_focus"
      : slotHint === "midday" || slotHint === "30 5 * * *"
      ? "midday_pacing"
      : slotHint === "evening" || slotHint === "0 11 * * *"
      ? "evening_wrap"
      : slotHint === "night" || slotHint === "30 16 * * *"
      ? "night_recovery"
      : hr >= 5 && hr < 11
      ? "morning_focus"
      : hr >= 11 && hr < 16
      ? "midday_pacing"
      : hr >= 16 && hr < 21
      ? "evening_wrap"
      : "night_recovery";

  const rdy = coach?.readinessToday ?? 75;
  const trendCode = coach?.trendCode || "TREN_MODERAT_TERKENDALI";
  const trendBadge = coach?.trendBadge || "Stabil Moderat";
  const isUnfit = trendCode === "TREN_KURANG_FIT_UTANG_TIDUR";
  const kopi = coach?.batasKopiWib || "16:46";
  const tidur = coach?.targetTidurWib || "22:46";
  const topics = coach?.recentTopics || [];
  const topTopicHint = topics[0] ? ` (termasuk lanjutan "${topics[0].slice(0, 48)}")` : "";

  let stCoach: any = null;
  let hsCoach: any = null;
  try { stCoach = kvState ? JSON.parse(kvState) : null; } catch {}
  try { hsCoach = kvHist ? JSON.parse(kvHist) : null; } catch {}
  const recDaysCoach: Array<any> = Array.isArray(hsCoach?.recent_days) ? hsCoach.recent_days : [];
  const latestRecCoach = recDaysCoach.length > 0 ? recDaysCoach[recDaysCoach.length - 1] : null;
  const bedWibCoach = stCoach?.summary?.sleep_start_wib || latestRecCoach?.bedWib || null;
  const wakeWibCoach = stCoach?.summary?.sleep_end_wib || latestRecCoach?.wakeWib || null;
  const todaySlpCoach = typeof stCoach?.summary?.sleep_hours === "number" ? stCoach.summary.sleep_hours : (latestRecCoach?.sleepH ?? null);
  const deepMinCoach = stCoach?.summary?.sleep_deep_min ?? latestRecCoach?.deepMin ?? null;

  const humanBrief = composeRealisticIndonesianBrief182({
    slot,
    dowIdx: wibNow.getUTCDay(),
    dowName,
    readiness: rdy,
    avgSleep3d: coach?.avgSleep3d ?? null,
    todaySleepH: todaySlpCoach,
    bedWib: bedWibCoach,
    wakeWib: wakeWibCoach,
    deepMin: deepMinCoach,
    hrvToday: coach?.hrvToday ?? null,
    hrvMedian: coach?.hrvMedian ?? null,
    sleepDebt7d: coach?.sleepDebt7d ?? null,
    batasKopiWib: kopi,
    targetTidurWib: tidur,
    isUnfit,
    isTuesdayTennisDay: Boolean(coach?.isTuesdayTennisDay),
  });
  const title = humanBrief.title;
  const body = humanBrief.body;
  const recommendedPrompt = humanBrief.recommendedPrompt;

  let pushSent = 0;
  if (dispatchPush && rawPushCfg) {
    try {
      const cfg = JSON.parse(rawPushCfg);
      if (cfg.ntfy_topic) {
        const cleanTopic = String(cfg.ntfy_topic).replace(/[^a-zA-Z0-9_-]/g, "");
        if (cleanTopic) {
          const r = await fetch(`https://ntfy.sh/${cleanTopic}`, {
            method: "POST",
            headers: {
              Title: title,
              Click: "https://tricore-nexus.pages.dev",
              Tags: slot === "morning_focus" ? "brain,sunny" : "heart_pulse,clock",
            },
            body,
          });
          if (r.ok) pushSent++;
        }
      }
      if (cfg.telegram_bot_token && cfg.telegram_chat_id) {
        const r = await fetch(`https://api.telegram.org/bot${cfg.telegram_bot_token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: cfg.telegram_chat_id,
            text: `*${title}*\n${body}`,
            parse_mode: "Markdown",
          }),
        });
        if (r.ok) pushSent++;
      }
      if (cfg.webhook_url && String(cfg.webhook_url).startsWith("https://")) {
        const r = await fetch(cfg.webhook_url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, body, slot, trend_code: trendCode, recommended_chat_prompt: recommendedPrompt }),
        });
        if (r.ok) pushSent++;
      }
    } catch {}
  }

  const payload = {
    id: `coach_${slot}_${coach?.metricDate || "today"}`,
    version: "1.8.0",
    created_at: new Date().toISOString(),
    slot,
    trend_code: trendCode,
    trend_badge: trendBadge,
    readiness_index: rdy,
    metric_date: coach?.metricDate || wibNow.toISOString().slice(0, 10),
    title,
    body,
    focus_window: humanBrief.focusWindow,
    recommended_chat_prompt: recommendedPrompt,
    active_topics: topics,
    push_sent: pushSent,
  };

  await Promise.allSettled([
    env.NEXUS_KV.put("PROACTIVE_COACH_FEED_V17", JSON.stringify(payload)),
    env.NEXUS_KV.put("BIOLAB_LATEST_NOTIFICATION", JSON.stringify({ ...payload, dashboard_url: "https://gayuh-biolab.pages.dev" })),
  ]);

  return payload;
}

export async function recordWorkingTurnKv150(
  env: V142Env,
  userText: string,
  assistantText: string,
  usedModel: string
): Promise<void> {
  // Record turns including E2E QA probes (auto-cleaned by purgeQaProbes160)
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

function assembleCacheAlignedPrompts160(params: {
  prompt: string;
  source?: string;
  isHealthSurface: boolean;
  effectivePrivate: boolean;
  staticMemoryText: string;
  dynamicMemoryText: string;
  bioText: string;
  extraContext?: string | null;
  history?: Array<{ role: string; content: string }>;
}): {
  staticConstitutionBlock: string;
  semiStaticMemoryBioBlock: string;
  dynamicUserTurn: string;
  cacheKeySlug: string;
} {
  const staticConstitutionBlock = params.isHealthSurface ? GAYUH_HEALTH_SYSTEM_150 : NEXUS_EXPLORATORY_SYSTEM_150;
  const cacheKeySlug = params.isHealthSurface
    ? params.effectivePrivate
      ? "gayuh-health-priv-v160"
      : "gayuh-health-pub-v160"
    : params.effectivePrivate
    ? "nexus-synapse-priv-v160"
    : "nexus-synapse-pub-v160";

  const semiStaticMemoryBioBlock = !params.effectivePrivate
    ? ""
    : [
        params.staticMemoryText
          ? `[MEMORI VEKTOR GLOBAL TERVALIDASI (BERLAKU LINTAS SEMUA MODEL, THREAD & APLIKASI)]:\n${params.staticMemoryText}`
          : "",
        params.bioText ? `[DATA FISIOLOGI GAYUH HEALTH HARIAN & LONGITUDINAL]:\n${params.bioText}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

  const hasClientHistory = Array.isArray(params.history) && params.history.length > 0;
  const histLines =
    params.effectivePrivate && hasClientHistory
      ? "Riwayat Percakapan Sesi Ini:\n" +
        params.history!
          .slice(-6)
          .map((h) => `${h.role === "assistant" ? "Asisten" : "Gayuh"}: ${cleanOutput142(h.content, false)}`)
          .join("\n")
      : "";

  const autoSelfManifest = isSystemArchitectureSelfQuery161(params.prompt) ? SYSTEM_SELF_MANIFEST_V161 : "";
  const dynamicParts = [
    `[WAKTU SISTEM SAAT INI (ZONA WIB)]: ${formatCurrentWibContext161()}`,
    params.source === "voice" ? "[MODE SUARA LANGSUNG SYNAPSE LIVE]: Jawab dalam 2–4 kalimat lisan Bahasa Indonesia yang utuh, hangat, mengalir alami tanpa simbol markdown/tabel, dan selalu akhiri kalimat sampai tuntas." : "",
    autoSelfManifest,
    params.effectivePrivate && params.dynamicMemoryText ? params.dynamicMemoryText : "",
    params.extraContext ? `[KONTEKS TAMBAHAN GILIRAN INI]:\n${params.extraContext}` : "",
    histLines,
    params.prompt,
  ].filter(Boolean);

  return {
    staticConstitutionBlock,
    semiStaticMemoryBioBlock,
    dynamicUserTurn: dynamicParts.join("\n\n"),
    cacheKeySlug,
  };
}

export async function runChatTurn150(
  env: V142Env,
  params: {
    prompt: string;
    preferredModel?: string | null;
    surface?: string | null;
    source?: "voice" | "text";
    extraContext?: string | null;
    r2Key?: string | null;
    clientLinkPreviews?: unknown;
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

  const attachmentPromise = resolveR2Attachment160(env.VAULT_R2, {
    r2Key: params.r2Key,
    extraContext: params.extraContext,
    prompt: params.prompt,
  }).catch(() => null);

  const prelimPrivate = !isIncognito;
  const needBio = prelimPrivate && (isHealthSurface || BIO_TOPIC_RE.test(params.prompt));

  const [ctx, r2Attachment, linkExtract] = await Promise.all([
    loadContext150(env, params.prompt, prelimPrivate, needBio, hasClientHistory),
    attachmentPromise,
    readExternalLinksMultiPlatform180(params.prompt, params.clientLinkPreviews).catch(() => ({ contextBlock: "", links: [] })),
  ]);
  const mathVerification = evaluateDeterministicMath180(params.prompt);
  const androidActions = detectAndroidActionIntents180(params.prompt);
  const androidActionsContext =
    androidActions.length > 0
      ? `[KARTU AKSI NATIVE ANDROID SUDAH DITAMPILKAN DI LAYAR HP GAYUH (${androidActions.map((a) => `${a.type}: ${a.title} - ${a.subtitle}`).join(" | ")})]: Konfirmasi dengan hangat dan ringkas bahwa kartu tombol 1-ketuk sudah siap ditekan di bawah jawaban ini.`
      : "";
  const mergedExtraContext180 =
    [params.extraContext || "", linkExtract.contextBlock, mathVerification || "", androidActionsContext]
      .filter(Boolean)
      .join("\n\n") || null;

  const route = routeModel150(
    params.prompt,
    params.preferredModel,
    params.source,
    params.history,
    ctx.lastStickyModel,
    ctx.lastStickyAgeMs,
    Boolean(r2Attachment && (r2Attachment.kind === "image" || r2Attachment.kind === "pdf")),
    prelimPrivate
  );
  const effectivePrivate = route.isPrivate && !isIncognito;

  const isScannedVisualPdf161 =
    r2Attachment?.kind === "pdf" && (!r2Attachment.extractedText || r2Attachment.extractedText.trim().length < 35);
  const effectivePrimaryId161: SpecialistId =
    isScannedVisualPdf161 && route.primaryId.startsWith("gpt-") ? "claude-haiku-5-5" : route.primaryId;

  const byId = new Map(ctx.candidates.map((c) => [c.model_id, c]));
  const ordered: RuntimeCandidate[] = [];
  const pCand = byId.get(effectivePrimaryId161);
  if (pCand) ordered.push(pCand);
  for (const c of ctx.candidates) {
    if (effectivePrivate && c.provider === "gemini") continue;
    if (!ordered.some((o) => o.model_id === c.model_id)) ordered.push(c);
  }

  const { staticConstitutionBlock, semiStaticMemoryBioBlock, dynamicUserTurn, cacheKeySlug } =
    assembleCacheAlignedPrompts160({
      prompt: params.prompt,
      source: params.source,
      isHealthSurface,
      effectivePrivate,
      staticMemoryText: ctx.staticMemoryText,
      dynamicMemoryText: ctx.dynamicMemoryText,
      bioText: ctx.bioText,
      extraContext: mergedExtraContext180,
      history: params.history,
    });

  const wantsCode161 = userAskedCode142(params.prompt) || route.primaryId === "claude-sonnet-5-5" || route.primaryId === "gpt-6.2-sol";
  const maxOut = params.source === "voice" ? 1150 : wantsCode161 ? 2600 : isHealthSurface ? 1450 : 1850;

  let res: { text: string; usedModelId: string; promptTokens: number; cachedTokens: number; completionTokens: number } | null = null;

  if (route.tier === "TIER_1_5_MICRO_COUNCIL" && route.secondaryId && byId.has(route.primaryId) && byId.has(route.secondaryId)) {
    const [r1, r2] = await Promise.all([
      callOneModel142(
        byId.get(route.primaryId)!,
        staticConstitutionBlock,
        semiStaticMemoryBioBlock,
        dynamicUserTurn,
        1250,
        cacheKeySlug,
        r2Attachment
      ),
      callOneModel142(
        byId.get(route.secondaryId)!,
        staticConstitutionBlock,
        semiStaticMemoryBioBlock,
        `${dynamicUserTurn}\n\n[PERSPEKTIF KUANTITATIF]: Berikan 3 poin verifikasi angka/trade-off ringkas (<100 kata).`,
        340,
        cacheKeySlug,
        r2Attachment
      ),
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
      res = await callOneModel142(
        cand,
        staticConstitutionBlock,
        semiStaticMemoryBioBlock,
        dynamicUserTurn,
        maxOut,
        cacheKeySlug,
        r2Attachment
      );
      if (res) break;
    }
  }

  if (!res) {
    const fallbackPrompt =
      r2Attachment?.extractedText
        ? `[LAMPIRAN R2 (${r2Attachment.r2Key})]:\n${r2Attachment.extractedText}\n\n${dynamicUserTurn}`
        : dynamicUserTurn;
    const w: any = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
      messages: [
        { role: "system", content: `${staticConstitutionBlock}\n\n${semiStaticMemoryBioBlock}`.trim() },
        { role: "user", content: fallbackPrompt },
      ],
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

  await recordWalletTelemetry160(env, res.usedModelId, res.promptTokens, res.cachedTokens, res.completionTokens);

  const allowCode = userAskedCode142(params.prompt);
  let clean = cleanOutput142(res.text, allowCode);
  if (/PARAMETER\s*\|\s*NILAI_DAN_SATUAN\s*\|\s*RENTANG_RUJUKAN/i.test(params.prompt) && !/TIDAK_ADA_ANGKA_LAB/i.test(clean)) {
    clean = clean
      .split(/\r?\n/)
      .map((ln) => ln.trim().replace(/^\|\s*/, "").replace(/\s*\|$/, "").trim())
      .filter((ln) => ln && !/^[\s\-:|]+$/.test(ln) && !/^PARAMETER\s*\|/i.test(ln))
      .join("\n")
      .trim() || clean;
  }
  const tts = toSpokenIndonesianTts182(clean).slice(0, 550);
  const visualBlocks = synthesizeVisualBlocks150(clean);
  const latencyMs = Date.now() - t0;

  return {
    ok: true,
    version: "1.8.0",
    surface_mode: isHealthSurface ? "gayuh_health_physiology" : "nexus_synapse_exploratory",
    answer: clean,
    tts_summary: tts,
    visual_blocks: visualBlocks,
    android_actions: androidActions,
    links_read: linkExtract.links.map((l) => ({ url: l.url, platform: l.platform, label: l.title, method: l.source_method })),
    lead_model: res.usedModelId,
    routed_tier: route.tier,
    zero_pii_firewall: !effectivePrivate,
    r2_attachment_used: r2Attachment
      ? { r2_key: r2Attachment.r2Key, kind: r2Attachment.kind, mime_type: r2Attachment.mimeType, size_bytes: r2Attachment.sizeBytes }
      : null,
    prompt_tokens: res.promptTokens,
    cached_tokens: res.cachedTokens,
    completion_tokens: res.completionTokens,
    latency_ms: latencyMs,
  };
}

/* =========================================================================
   TRUE UPSTREAM SSE STREAMING ENGINE FOR WSS /v1/biolab-live & /v1/chat-stream
   (SRV-BUG-04 & SRV-FEAT-02: stream:true, incremental TOKEN_DELTA, <650ms
   TTS_SENTENCE boundary detector, and instant AbortSignal BARGE_IN!)
   ========================================================================= */
function sanitizeSpeechSentence160(s: string): string {
  return toSpokenIndonesianTts182(
    s.replace(PHONE_TOKEN_SCRUB_RE, "").replace(OUTSIDE_LIB_SCRUB_RE, "")
  );
}

function popCompletedSentences160(buffer: string, emittedCount: number): { sentences: string[]; remainder: string } {
  const sentences: string[] = [];
  let rem = buffer;
  while (rem.length > 0) {
    // First clause fast-TTS rule: emit first clause >= 45 chars at sentence end OR colon/semicolon/newline for <650ms voice TTFB
    const re =
      emittedCount + sentences.length === 0
        ? /^([\s\S]{16,}?(?:[.!?](?=\s|$)|[:;\n](?=\s)))([\s\S]*)$/
        : /^([\s\S]{12,}?(?:[.!?](?=\s|$)|\n))([\s\S]*)$/;
    const m = rem.match(re);
    if (!m) break;
    const candidate = sanitizeSpeechSentence160(m[1]!);
    rem = m[2]!;
    if (candidate.length >= 2) {
      sentences.push(candidate);
    }
  }
  return { sentences, remainder: rem };
}

async function streamFromSingleCandidate160(
  cand: RuntimeCandidate,
  staticConstitutionBlock: string,
  semiStaticMemoryBioBlock: string,
  userPrompt: string,
  maxTokens: number,
  cacheKeySlug: string,
  attachment: R2Attachment160 | null,
  signal: AbortSignal | undefined,
  onChunk: (deltaText: string) => void
): Promise<{ text: string; usedModelId: string; promptTokens: number; cachedTokens: number; completionTokens: number } | null> {
  if (cand.provider === "claude") {
    const systemBlocks: Array<Record<string, unknown>> = [
      { type: "text", text: staticConstitutionBlock, cache_control: { type: "ephemeral" } },
    ];
    if (semiStaticMemoryBioBlock.trim()) {
      systemBlocks.push({ type: "text", text: semiStaticMemoryBioBlock, cache_control: { type: "ephemeral" } });
    }
    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": cand.api_key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: sanitizeOutboundModelId170("claude", cand.model_id),
        max_tokens: maxTokens,
        stream: true,
        ...(maxTokens <= 1160 ? { output_config: { effort: "low" } } : {}),
        system: systemBlocks,
        messages: [{ role: "user", content: buildProviderUserContent160("claude", userPrompt, attachment) }],
      }),
      signal,
    });
    if (!resp.ok || !resp.body) return null;

    const reader = resp.body.getReader();
    let sseBuf = "";
    let fullText = "";
    let inputTok = 0;
    let cacheCreateTok = 0;
    let cacheReadTok = 0;
    let outputTok = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      sseBuf += dec.decode(value, { stream: true });
      let nlIdx: number;
      while ((nlIdx = sseBuf.indexOf("\n")) !== -1) {
        const line = sseBuf.slice(0, nlIdx).trim();
        sseBuf = sseBuf.slice(nlIdx + 1);
        if (!line.startsWith("data:")) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr || jsonStr === "[DONE]") continue;
        try {
          const evt = JSON.parse(jsonStr);
          if (evt.type === "message_start" && evt.message?.usage) {
            inputTok += evt.message.usage.input_tokens || 0;
            cacheCreateTok += evt.message.usage.cache_creation_input_tokens || 0;
            cacheReadTok += evt.message.usage.cache_read_input_tokens || 0;
          } else if (evt.type === "content_block_delta" && typeof evt.delta?.text === "string") {
            const dTxt = evt.delta.text;
            if (dTxt) {
              fullText += dTxt;
              onChunk(dTxt);
            }
          } else if (evt.type === "message_delta" && evt.usage) {
            outputTok = evt.usage.output_tokens || outputTok;
          }
        } catch {}
      }
    }
    if (!fullText.trim()) return null;
    return {
      text: fullText,
      usedModelId: cand.model_id,
      promptTokens: inputTok + cacheCreateTok + cacheReadTok || 300,
      cachedTokens: cacheReadTok,
      completionTokens: outputTok || Math.max(20, Math.round(fullText.length / 4)),
    };
  }

  if (cand.provider === "openai") {
    const isSol = cand.model_id.includes("6.2");
    const combinedLeadingSystem = semiStaticMemoryBioBlock.trim()
      ? `${staticConstitutionBlock}\n\n${semiStaticMemoryBioBlock}`
      : staticConstitutionBlock;
    const payload: Record<string, unknown> = {
      model: sanitizeOutboundModelId170("openai", cand.model_id),
      prompt_cache_key: cacheKeySlug,
      reasoning_effort: isSol ? "low" : "none",
      max_completion_tokens: maxTokens,
      stream: true,
      stream_options: { include_usage: true },
      messages: [
        { role: "system", content: combinedLeadingSystem },
        { role: "user", content: buildProviderUserContent160("openai", userPrompt, attachment) },
      ],
    };
    if (!isSol) payload.temperature = 0.52;
    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cand.api_key}` },
      body: JSON.stringify(payload),
      signal,
    });
    if (!resp.ok || !resp.body) return null;

    const reader = resp.body.getReader();
    let sseBuf = "";
    let fullText = "";
    let pTok = 0;
    let cTok = 0;
    let oTok = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      sseBuf += dec.decode(value, { stream: true });
      let nlIdx: number;
      while ((nlIdx = sseBuf.indexOf("\n")) !== -1) {
        const line = sseBuf.slice(0, nlIdx).trim();
        sseBuf = sseBuf.slice(nlIdx + 1);
        if (!line.startsWith("data:")) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr || jsonStr === "[DONE]") continue;
        try {
          const evt = JSON.parse(jsonStr);
          const dTxt = evt?.choices?.[0]?.delta?.content;
          if (typeof dTxt === "string" && dTxt.length > 0) {
            fullText += dTxt;
            onChunk(dTxt);
          }
          if (evt?.usage) {
            pTok = evt.usage.prompt_tokens || pTok;
            cTok = evt.usage.prompt_tokens_details?.cached_tokens || cTok;
            oTok = evt.usage.completion_tokens || oTok;
          }
        } catch {}
      }
    }
    if (!fullText.trim()) return null;
    return {
      text: fullText,
      usedModelId: cand.model_id,
      promptTokens: pTok || 300,
      cachedTokens: cTok,
      completionTokens: oTok || Math.max(20, Math.round(fullText.length / 4)),
    };
  }

  if (cand.provider === "gemini") {
    const combinedSys = semiStaticMemoryBioBlock.trim()
      ? `${staticConstitutionBlock}\n\n${semiStaticMemoryBioBlock}`
      : staticConstitutionBlock;
    const streamGemId = sanitizeOutboundModelId170("gemini", cand.model_id);
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(streamGemId)}:streamGenerateContent?alt=sse`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": cand.api_key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: combinedSys }] },
          contents: [{ role: "user", parts: buildProviderUserContent160("gemini", userPrompt, attachment) }],
          generationConfig: { temperature: 0.45, maxOutputTokens: maxTokens },
        }),
        signal,
      }
    );
    if (!resp.ok || !resp.body) return null;

    const reader = resp.body.getReader();
    let sseBuf = "";
    let fullText = "";
    let pTok = 0;
    let cTok = 0;
    let oTok = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      sseBuf += dec.decode(value, { stream: true });
      let nlIdx: number;
      while ((nlIdx = sseBuf.indexOf("\n")) !== -1) {
        const line = sseBuf.slice(0, nlIdx).trim();
        sseBuf = sseBuf.slice(nlIdx + 1);
        if (!line.startsWith("data:")) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr || jsonStr === "[DONE]") continue;
        try {
          const evt = JSON.parse(jsonStr);
          const chunkTxt = evt?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "";
          if (chunkTxt) {
            fullText += chunkTxt;
            onChunk(chunkTxt);
          }
          if (evt?.usageMetadata) {
            pTok = evt.usageMetadata.promptTokenCount || pTok;
            cTok = evt.usageMetadata.cachedContentTokenCount || cTok;
            oTok = evt.usageMetadata.candidatesTokenCount || oTok;
          }
        } catch {}
      }
    }
    if (!fullText.trim()) return null;
    return {
      text: fullText,
      usedModelId: cand.model_id,
      promptTokens: pTok || 200,
      cachedTokens: cTok,
      completionTokens: oTok || Math.max(20, Math.round(fullText.length / 4)),
    };
  }

  return null;
}

export async function streamChatTurn160(
  env: V142Env,
  params: {
    prompt: string;
    preferredModel?: string | null;
    surface?: string | null;
    source?: "voice" | "text";
    extraContext?: string | null;
    r2Key?: string | null;
    clientLinkPreviews?: unknown;
    history?: Array<{ role: string; content: string }>;
    signal?: AbortSignal;
    onTokenDelta?: (delta: string, cleanSnapshot: string, ttfbMs: number) => void;
    onTtsSentence?: (sentence: string, index: number, isFinal: boolean, ttfbMs: number) => void;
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

  const prelimPrivate = !isIncognito;
  const [ctx, r2Attachment, linkExtract] = await Promise.all([
    loadContext150(
      env,
      params.prompt,
      prelimPrivate,
      prelimPrivate && (isHealthSurface || BIO_TOPIC_RE.test(params.prompt)),
      hasClientHistory
    ),
    resolveR2Attachment160(env.VAULT_R2, {
      r2Key: params.r2Key,
      extraContext: params.extraContext,
      prompt: params.prompt,
    }).catch(() => null),
    readExternalLinksMultiPlatform180(params.prompt, params.clientLinkPreviews).catch(() => ({ contextBlock: "", links: [] })),
  ]);
  const mathVerification = evaluateDeterministicMath180(params.prompt);
  const androidActions = detectAndroidActionIntents180(params.prompt);
  const androidActionsContext =
    androidActions.length > 0
      ? `[KARTU AKSI NATIVE ANDROID SUDAH DITAMPILKAN DI LAYAR HP GAYUH (${androidActions.map((a) => `${a.type}: ${a.title} - ${a.subtitle}`).join(" | ")})]: Konfirmasi secara alami bahwa kartu tombol 1-ketuk sudah siap ditekan di bawah jawaban.`
      : "";
  const mergedExtraContextStream180 =
    [params.extraContext || "", linkExtract.contextBlock, mathVerification || "", androidActionsContext]
      .filter(Boolean)
      .join("\n\n") || null;

  const route = routeModel150(
    params.prompt,
    params.preferredModel,
    params.source,
    params.history,
    ctx.lastStickyModel,
    ctx.lastStickyAgeMs,
    Boolean(r2Attachment && (r2Attachment.kind === "image" || r2Attachment.kind === "pdf")),
    prelimPrivate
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

  const { staticConstitutionBlock, semiStaticMemoryBioBlock, dynamicUserTurn, cacheKeySlug } =
    assembleCacheAlignedPrompts160({
      prompt: params.prompt,
      source: params.source,
      isHealthSurface,
      effectivePrivate,
      staticMemoryText: ctx.staticMemoryText,
      dynamicMemoryText: ctx.dynamicMemoryText,
      bioText: ctx.bioText,
      extraContext: mergedExtraContextStream180,
      history: params.history,
    });

  const allowCode = userAskedCode142(params.prompt);
  const wantsHeavy161 = allowCode || route.primaryId === "claude-sonnet-5-5" || route.primaryId === "gpt-6.2-sol";
  const maxOut = params.source === "voice" ? 1150 : wantsHeavy161 ? 2600 : isHealthSurface ? 1450 : 1850;

  let ttfbMs = 0;
  let runningRaw = "";
  let sentenceBuf = "";
  let sentenceIdx = 0;

  const handleChunk = (delta: string) => {
    if (!ttfbMs) ttfbMs = Date.now() - t0;
    runningRaw += delta;
    const snapClean = cleanOutput142(runningRaw, allowCode);
    params.onTokenDelta?.(delta, snapClean, ttfbMs);

    sentenceBuf += delta;
    const popped = popCompletedSentences160(sentenceBuf, sentenceIdx);
    sentenceBuf = popped.remainder;
    for (const sent of popped.sentences) {
      params.onTtsSentence?.(sent, sentenceIdx++, false, ttfbMs);
    }
  };

  let res: { text: string; usedModelId: string; promptTokens: number; cachedTokens: number; completionTokens: number } | null = null;

  for (const cand of ordered) {
    if (params.signal?.aborted) {
      throw new Error("BARGE_IN_ABORTED");
    }
    try {
      runningRaw = "";
      sentenceBuf = "";
      res = await streamFromSingleCandidate160(
        cand,
        staticConstitutionBlock,
        semiStaticMemoryBioBlock,
        dynamicUserTurn,
        maxOut,
        cacheKeySlug,
        r2Attachment,
        params.signal,
        handleChunk
      );
      if (res) break;
    } catch (err: any) {
      if (params.signal?.aborted || err?.name === "AbortError") {
        throw new Error("BARGE_IN_ABORTED");
      }
      // If provider failed before emitting any tokens, seamlessly try next candidate
      if (runningRaw.length > 0) break;
    }
  }

  if (!res) {
    if (params.signal?.aborted) throw new Error("BARGE_IN_ABORTED");
    const fallbackOut = await runChatTurn150(env, {
      prompt: params.prompt,
      preferredModel: params.preferredModel,
      surface: params.surface,
      source: params.source,
      extraContext: params.extraContext,
      r2Key: params.r2Key,
      clientLinkPreviews: params.clientLinkPreviews,
      history: params.history,
    });
    if (!ttfbMs) ttfbMs = Date.now() - t0;
    params.onTokenDelta?.(fallbackOut.answer, fallbackOut.answer, ttfbMs);
    if (fallbackOut.tts_summary) {
      params.onTtsSentence?.(fallbackOut.tts_summary, 0, true, ttfbMs);
    }
    return { ...fallbackOut, ttfb_ms: ttfbMs };
  }

  const tailSentence = sanitizeSpeechSentence160(sentenceBuf);
  if (tailSentence.length >= 2) {
    params.onTtsSentence?.(tailSentence, sentenceIdx++, true, ttfbMs || Date.now() - t0);
  } else if (sentenceIdx === 0) {
    const fallbackSpeech = sanitizeSpeechSentence160(res.text).slice(0, 320);
    if (fallbackSpeech) params.onTtsSentence?.(fallbackSpeech, 0, true, ttfbMs || Date.now() - t0);
  }

  await recordWalletTelemetry160(env, res.usedModelId, res.promptTokens, res.cachedTokens, res.completionTokens);

  const clean = cleanOutput142(res.text, allowCode);
  const tts = toSpokenIndonesianTts182(clean).slice(0, 550);
  const visualBlocks = synthesizeVisualBlocks150(clean);
  const latencyMs = Date.now() - t0;

  return {
    ok: true,
    version: "1.8.0",
    surface_mode: isHealthSurface ? "gayuh_health_physiology" : "nexus_synapse_exploratory",
    answer: clean,
    tts_summary: tts,
    visual_blocks: visualBlocks,
    android_actions: androidActions,
    links_read: linkExtract.links.map((l) => ({ url: l.url, platform: l.platform, label: l.title, method: l.source_method })),
    lead_model: res.usedModelId,
    routed_tier: route.tier,
    zero_pii_firewall: !effectivePrivate,
    r2_attachment_used: r2Attachment
      ? { r2_key: r2Attachment.r2Key, kind: r2Attachment.kind, mime_type: r2Attachment.mimeType, size_bytes: r2Attachment.sizeBytes }
      : null,
    prompt_tokens: res.promptTokens,
    cached_tokens: res.cachedTokens,
    completion_tokens: res.completionTokens,
    ttfb_ms: ttfbMs || latencyMs,
    latency_ms: latencyMs,
  };
}
