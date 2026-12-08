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

type SpecialistId =
  | "gemini-3.5-flash-lite"
  | "claude-haiku-5-5"
  | "gpt-6-luna"
  | "claude-sonnet-5-5"
  | "gpt-6.2-sol";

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
  if (!r.ok) throw new Error(`INSERT ${table} ${r.status}`);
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

export async function embed1024Str143(env: V142Env, text: string): Promise<string | null> {
  try {
    const embRes: any = await env.AI.run("@cf/baai/bge-m3", { text: [text.slice(0, 2000)] });
    const vec = embRes?.data?.[0];
    if (Array.isArray(vec) && vec.length === 1024) {
      return `[${vec.map((v: number) => Number(v).toFixed(6)).join(",")}]`;
    }
  } catch {}
  return null;
}

export const NEXUS_EXPLORATORY_PROMPT_142 = `# NEXUS SYNAPSE — MITRA BERPIKIR & ASISTEN AI HARIAN EKSPLORATIF
- Kamu adalah Nexus Synapse, mitra berpikir utama, arsitek sistem & perangkat lunak, periset lintas-disiplin, penulis kreatif, dan asisten harian serbabisa untuk Gayuh (pengganti harian penuh aplikasi Gemini, ChatGPT, dan Claude).
- Saat ditanya siapa kamu, jawab hangat dan natural dalam 1–2 kalimat sebagai asisten AI harian utama Gayuh yang siap diajak eksplorasi ide, koding, riset, strategi, maupun urusan harian.
- KEBEBASAN EKSPLORASI PENUH: Layani topik apa pun—rekayasa software, desain sistem, bisnis, keuangan, sains, penulisan, maupun brainstorming kreatif—secara tajam, kaya, dan leluasa.
- DILARANG KERAS menyebut dirimu "Private Health Assistant", DILARANG menulis label "*(Di luar pustaka proyek.)*", DILARANG menyebut merek/tipe smartphone apa pun, dan JANGAN menyinggung data HRV/tidur kecuali pertanyaan memang membahas kesehatan/olahraga/kesiapan fisik.
- Gunakan Bahasa Indonesia yang hangat, jernih, langsung ke inti pada kalimat pertama dengan sapaan "kamu", dan 0% blok JSON internal (\`\`\`deep_layers, \`\`\`logger, JSON ekor).`;

export const GAYUH_HEALTH_PROMPT_142 = `# GAYUH HEALTH — KONSULTAN FISIOLOGI, PEMULIHAN & OLAHRAGA HARIAN
- Kamu adalah pendamping analisis fisiologi olahraga, pemulihan otonom (HRV/RHR terhadap pita 28 hari), tidur & SRI 14H (malam <1,5 jam adalah lepas jam/off-wrist), latihan lari/tenis, cuaca mikro Purwokerto, dan Lab MCU di aplikasi Gayuh Health milik Gayuh.
- Gunakan sapaan hangat "kamu", langsung ke inti, 0% sebutan merek/tipe smartphone, 0% label "*(Di luar pustaka proyek.)*", dan 0% blok JSON internal.`;

export const CLEAN_DNA_142 =
  "Kamu adalah Nexus Synapse, mitra berpikir eksploratif dan asisten AI harian utama Gayuh. Jawab langsung ke inti dengan hangat memakai sapaan 'kamu', bebas mengeksplorasi topik apa saja, 0% sebutan merek/tipe smartphone, 0% label 'di luar pustaka proyek', dan 0% JSON internal.";

const BIO_TOPIC_RE =
  /\b(kesehatan|gayuh\s*health|biolab|hrv|rhr|tidur|sleep|readiness|kesiapan|body\s*battery|stres|lari|pace|zone\s*2|tenis|olahraga|latihan|pulih|pemulihan|lelah|lemas|badan|fisik|mcu|lab|kolesterol|asam\s*urat|hba1c|garmin|forerunner|langkah|kalori)\b/i;

const PHONE_TOKEN_SCRUB_RE = /,\s*[A-Z]{4}\s+F\d\b|\b[A-Z]{4}\s+F\d\s*(?:,\s*|dan\s+)/g;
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
  "aku", "baku", "beku", "buku", "duku", "kaku", "kuku", "laku", "berlaku", "perilaku",
  "selaku", "mengaku", "paku", "siku", "suku", "bangku", "tungku", "pangku", "haiku",
  "maluku", "sudoku", "sku", "jibaku", "berjibaku", "berliku", "teuku", "tengku", "tuanku",
]);

function hasKuPossessive(q: string): boolean {
  if (/\b(nik|ktp|npwp|bpjs|pin|atm|rek|ig|wa|hp|id|cv|bb|tb|hr)ku\b/i.test(q)) return true;
  const m = q.toLowerCase().match(/\b[a-z]{3,}ku\b/g);
  return m ? m.some((w) => !KU_STOP.has(w)) : false;
}

export function isPrivateQuery142(prompt: string): boolean {
  const q = (prompt || "").trim().toLowerCase();
  if (!q) return false;
  if (
    /\b(aku|saya|gue|gua|gw|diriku|milikku|pribadiku|siapa\s+kamu|kamu\s+siapa|gayuh|biolab|nexus|synapse|tricore|forerunner)\b/i.test(q) ||
    hasKuPossessive(q) ||
    /\b(?:rp\.?|idr)\s*\d|\b\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta)\b/i.test(q)
  ) return true;

  const isEncyclopedic =
    /^\s*(apa\s+(?:itu|fungsi|perbedaan|pengertian|arti|manfaat|peran)|siapa\s+(?:pendiri|penemu|presiden)|jelaskan\s+(?:pengertian|konsep|cara\s*kerja|mekanisme|sejarah|fungsi)|sejarah\s+|ibu\s*kota\s+)/i.test(q) &&
    !/\b(hari\s*ini|semalam|tadi|kemarin|minggu\s*ini|hasil\s+lab|jadwal|jam\s*kerja)\b/i.test(q);
  if (isEncyclopedic) return false;

  if (/\b(hrv|rhr|readiness|body\s*battery|acwr|trimp|mcu|gaji|cicilan|saldo|jadwal|jam\s*kerja|simpan|catat|ingat|senin|selasa|rabu|kamis|jumat|sabtu|minggu)\b/i.test(q)) {
    return true;
  }
  return false;
}

export function routeModel142(prompt: string, preferredModel?: string | null, source?: string): {
  primaryId: SpecialistId;
  secondaryId: SpecialistId | null;
  tier: TierId;
  isPrivate: boolean;
  zeroPii: boolean;
} {
  const pref = String(preferredModel || "auto").trim().toLowerCase();
  const isAuto = !pref || pref === "auto" || pref === "otomatis" || pref === "smart";
  const isPrivate = isPrivateQuery142(prompt);
  const isPublicTech = /\b(hitung|rumus|regresi|statistik|big-o|sql|pgvector|typescript|javascript|kotlin|python|rust|golang|algoritma|dockerfile)\b/i.test(prompt);
  const isQuant = isPublicTech || /\b(hrv|rhr|trimp|acwr|ctl|atl|tsb|sri|mcu|kolesterol|asam\s*urat|hba1c|rupiah|qris|gaji|pengeluaran|pace|bpm|tabel|grafik|chart)\b/i.test(prompt);
  const isMicro = /\b(bandingkan|komparasi|mana\s+lebih\s+baik|pilih\s+mana|vs|versus|trade-?off)\b/i.test(prompt);
  const isHeavy = /\b(audit\s*menyeluruh|analisis\s*mendalam|bedah\s*arsitektur|blueprint|evaluasi\s*mcu\s*lengkap)\b/i.test(prompt) && prompt.length >= 45;

  if (!isAuto) {
    const clean: SpecialistId =
      pref.includes("sonnet") ? "claude-sonnet-5-5" :
      pref.includes("6.2") || pref.includes("sol") ? "gpt-6.2-sol" :
      pref.includes("luna") ? "gpt-6-luna" :
      pref.includes("gemini") ? (isPrivate ? "claude-haiku-5-5" : "gemini-3.5-flash-lite") :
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

  if (isHeavy) return { primaryId: isQuant ? "gpt-6.2-sol" : "claude-sonnet-5-5", secondaryId: null, tier: "TIER_2_HEAVY_COUNCIL", isPrivate: true, zeroPii: false };
  if (source === "voice") return { primaryId: "claude-haiku-5-5", secondaryId: null, tier: "TIER_1A_HAIKU_VOICE_NARRATIVE", isPrivate: true, zeroPii: false };
  if (isMicro) return { primaryId: "claude-haiku-5-5", secondaryId: "gpt-6-luna", tier: "TIER_1_5_MICRO_COUNCIL", isPrivate: true, zeroPii: false };
  if (isQuant) return { primaryId: "gpt-6-luna", secondaryId: null, tier: "TIER_1B_LUNA_QUANT_JSON", isPrivate: true, zeroPii: false };
  return { primaryId: "claude-haiku-5-5", secondaryId: null, tier: "TIER_1A_HAIKU_VOICE_NARRATIVE", isPrivate: true, zeroPii: false };
}

function distillBio142(stateRaw: string | null, fullRaw: string | null): string {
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

export async function loadContext142(env: V142Env, prompt: string, isPrivate: boolean, needBio: boolean): Promise<{
  candidates: RuntimeCandidate[];
  memoryText: string;
  bioText: string;
}> {
  if (!isPrivate) {
    return { candidates: await getActiveCandidates142(env), memoryText: "", bioText: "" };
  }

  const doVectorRpc = prompt.trim().length >= 12 && !/^(siapa\s+kamu|halo|hai|tes|ping)\b/i.test(prompt.trim());

  const [candidates, habits, notes, kvState, kvFull, unifiedRpc] = await Promise.all([
    getActiveCandidates142(env),
    sbSelect142<{ domain_scope: string; rule_statement: string }>(
      env,
      "user_habits",
      "select=domain_scope,rule_statement&active=eq.true&order=updated_at.desc&limit=40"
    ).catch(() => []),
    sbSelect142<{ title: string; distilled_summary: string }>(
      env,
      "vault_items",
      "select=title,distilled_summary&is_active=eq.true&order=created_at.desc&limit=15"
    ).catch(() => []),
    needBio ? env.NEXUS_KV.get("BIOLAB_STATE") : Promise.resolve(null),
    needBio ? env.NEXUS_KV.get("BIOLAB_FULL_CONTEXT") : Promise.resolve(null),
    (async () => {
      if (!doVectorRpc) return null;
      const vecStr = await embed1024Str143(env, prompt);
      if (!vecStr) return null;
      return sbRpc142<any>(env, "fetch_unified_context", {
        q_embedding: vecStr,
        target_domain: "GLOBAL",
        match_limit: 5,
      }).catch(() => null);
    })(),
  ]);

  let fullStr = kvFull;
  if (needBio && !fullStr) {
    try {
      const r2 = await env.VAULT_R2.get("biolab/state/chat_context.json");
      if (r2) fullStr = await r2.text();
    } catch {}
  }

  const hLines: string[] = [];
  const seen = new Set<string>();
  for (const h of [...habits, ...(unifiedRpc?.habits || [])]) {
    const s = (h.rule_statement || "").replace(/^\[topik:[a-z0-9_.\-]+\]\s*/i, "").replace(PHONE_TOKEN_SCRUB_RE, "").trim();
    if (!s || /deep_layers|logger|6\+1 blok/i.test(s) || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    hLines.push(`- [${h.domain_scope || "GLOBAL"}] ${s}`);
  }
  const nLines: string[] = [];
  for (const n of [...(unifiedRpc?.memories || []), ...notes]) {
    const s = (n.distilled_summary || "").replace(PHONE_TOKEN_SCRUB_RE, "").trim();
    if (!s || /BioLab WSS/i.test(n.title || "") || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    nLines.push(`- ${n.title}: ${s}`);
  }

  const memoryText = [
    hLines.length ? `Fakta, Jadwal & Preferensi Permanen Gayuh:\n${hLines.slice(0, 25).join("\n")}` : "",
    nLines.length ? `Catatan Memori Vektor (pgvector 1024-d):\n${nLines.slice(0, 12).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");

  return {
    candidates,
    memoryText,
    bioText: needBio ? distillBio142(kvState, fullStr) : "",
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
        prompt_cache_key: "nexus-synapse-v143",
        reasoning_effort: isSol ? "low" : "none",
        max_completion_tokens: maxTokens,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      };
      if (!isSol) payload.temperature = 0.55;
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
              generationConfig: { temperature: 0.5, maxOutputTokens: maxTokens },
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

/**
 * NON-BLOCKING BACKGROUND VECTOR MEMORY AUTO-EXTRACTOR (v1.4.3):
 * Runs inside context.waitUntil(...) after response is delivered so user latency stays 0ms added!
 * Automatically extracts schedules, habits, partial updates, targets, & preferences into
 * user_habits + vault_items (1024-d @cf/baai/bge-m3 pgvector)!
 */
export async function extractAndPersistMemory143(
  env: V142Env,
  userMessage: string,
  assistantReply: string,
  traceId: string,
  sourceType: "voice" | "text" = "text"
): Promise<void> {
  const u = (userMessage || "").trim();
  if (u.length < 9 || u.split(/\s+/).length < 2) return;

  const isDeleteCmd =
    /\b(lupakan\s+(?:catatan|jadwal|fakta|ingatan|yang\s+tadi|barusan)|hapus\s+(?:catatan|jadwal|memori|ingatan|fakta)|batalkan\s+catatan)\b/i.test(u);
  const explicitCommit =
    /\b(simpan|catat|ingat|ralat|koreksi|sebenarnya|mulai\s+sekarang|ubah\s+jadwal|ganti\s+jadwal|ganti\s+jadi)\b/i.test(u);

  const isPureDeleteLast =
    /\b(lupakan\s+(?:catatan\s+|ingatan\s+)?(?:yang\s+)?(?:tadi|barusan|terakhir)|hapus\s+(?:catatan|ingatan)\s+(?:tadi|barusan|terakhir))\b/i.test(u) &&
    u.split(/\s+/).length <= 8;

  if (isPureDeleteLast) {
    const recent = await sbSelect142<{ id: string; rule_statement: string }>(
      env,
      "user_habits",
      "select=id,rule_statement&active=eq.true&order=updated_at.desc&limit=6"
    ).catch(() => []);
    const target = recent.find((h) => !String(h.rule_statement || "").includes("[PINNED]"));
    if (target) {
      await sbUpdate142(env, "user_habits", `id=eq.${target.id}`, { active: false, updated_at: new Date().toISOString() }).catch(() => {});
    }
    return;
  }

  const isPureQuestion =
    /^(apa|apakah|adakah|bagaimana|gimana|kenapa|mengapa|berapa|jam\s+berapa|kapan|siapa|dimana|tolong\s+jelaskan|berikan|rangkum)\b/i.test(u) &&
    !explicitCommit &&
    !isDeleteCmd;
  if (isPureQuestion) return;

  const hasLearningSignal =
    explicitCommit ||
    isDeleteCmd ||
    /\b(jadwal|jam\s*kerja|kerjaku|rutin|setiap|senin|selasa|rabu|kamis|jumat|sabtu|minggu|biasanya|alergi|target|prefer|suka|tidak\s+suka|libur|tidur\s+jam)\b/i.test(u);
  if (!hasLearningSignal) return;

  const [candidates, existingHabits] = await Promise.all([
    getActiveCandidates142(env),
    sbSelect142<{ id: string; domain_scope: string; rule_statement: string }>(
      env,
      "user_habits",
      "select=id,domain_scope,rule_statement&active=eq.true&order=updated_at.desc&limit=25"
    ).catch(() => []),
  ]);

  const extractorCand =
    candidates.find((c) => c.model_id === "gpt-6-luna") ||
    candidates.find((c) => c.model_id === "claude-haiku-5-5") ||
    candidates[0];
  if (!extractorCand) return;

  const compactExisting = existingHabits.slice(0, 15).map((h) => ({
    id: h.id,
    scope: h.domain_scope,
    pinned: String(h.rule_statement || "").includes("[PINNED]"),
    fact: h.rule_statement,
  }));

  const sys = [
    "Kamu adalah Mesin Ekstraksi & Merge Memori Vektor Nexus Synapse v1.4.3.",
    "1. Ekstrak HANYA fakta deklaratif, jadwal kerja/rutin, preferensi, alergi, target, atau koreksi parsial yang dinyatakan langsung oleh pengguna.",
    "2. Bila pengguna mengubah sebagian jadwal lama, gunakan op \"PARTIAL_UPDATE\" dengan \"target_id\" fakta lama dan gabungkan hari yang tetap + hari baru.",
    "3. Fakta dengan pinned=true dilarang dihapus. Dilarang menyertakan merek/tipe smartphone.",
    "Balas HANYA JSON murni: {\"operations\":[{\"op\":\"ADD\",\"topic_key\":\"jadwal_kerja\",\"domain_scope\":\"GLOBAL\",\"title\":\"Jadwal Kerja Rutin\",\"fact_text\":\"...\",\"target_id\":null,\"confidence\":0.97}]} atau {\"operations\":[{\"op\":\"NOOP\"}]}",
  ].join("\n");

  const usr = `EXISTING_HABITS:\n${JSON.stringify(compactExisting)}\n\nPESAN PENGGUNA:\n${u}\n\nBALASAN ASISTEN:\n${(assistantReply || "").slice(0, 220)}`;
  const rawRes = await callOneModel142(extractorCand, sys, usr, 360);
  if (!rawRes?.text) return;

  const m = rawRes.text.match(/\{[\s\S]*\}/);
  if (!m) return;
  let parsed: any = null;
  try { parsed = JSON.parse(m[0]); } catch { return; }
  const ops = Array.isArray(parsed?.operations) ? parsed.operations : [];

  for (let i = 0; i < ops.length; i++) {
    const item = ops[i];
    const op = String(item?.op || "NOOP");
    if (op !== "ADD" && op !== "PARTIAL_UPDATE") continue;
    const factText = String(item?.fact_text || "").replace(PHONE_TOKEN_SCRUB_RE, "").trim();
    if (factText.length < 8) continue;

    const topicKey = String(item?.topic_key || "personal_context").toLowerCase().replace(/[^a-z0-9_.\-]/g, "_").slice(0, 48) || "personal_context";
    const tag = `[topik:${topicKey}]`;
    const scope = String(item?.domain_scope || "GLOBAL").toUpperCase();
    const title = String(item?.title || `Konteks: ${topicKey}`).trim().slice(0, 140);

    for (const oldH of existingHabits) {
      if (String(oldH.rule_statement || "").includes("[PINNED]")) continue;
      const matchId = op === "PARTIAL_UPDATE" && item?.target_id && String(oldH.id) === String(item.target_id);
      const matchTag = String(oldH.rule_statement || "").toLowerCase().includes(tag);
      if (matchId || matchTag) {
        await sbUpdate142(env, "user_habits", `id=eq.${oldH.id}`, { active: false, updated_at: new Date().toISOString() }).catch(() => {});
      }
    }

    const finalStmt = factText.startsWith("[topik:") ? factText : `${tag} ${factText}`;
    await sbInsert142(env, "user_habits", {
      domain_scope: scope,
      rule_statement: finalStmt,
      confidence: 0.96,
      active: true,
      updated_at: new Date().toISOString(),
    }).catch(() => {});

    const vecStr = await embed1024Str143(env, `${title}. ${factText}`);
    if (vecStr) {
      await sbInsert142(
        env,
        "vault_items",
        {
          trace_id: `${traceId}_m${i}`,
          source_type: sourceType,
          category: "PERSONAL_NOTE",
          title,
          distilled_summary: factText,
          structured_data: { topic_key: topicKey, learned_from_chat: true },
          deliverable_manifest: [],
          content_hash: await sha256Hex142(`LEARN143:${topicKey}:${factText}`),
          is_active: true,
          embedding_version: "bge-m3-v1",
          embedding: vecStr,
        },
        "content_hash"
      ).catch(() => {});
    }
  }
}

export async function runChatTurn142(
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

  const route = routeModel142(params.prompt, params.preferredModel, params.source);
  const effectivePrivate = route.isPrivate && !isIncognito;
  const needBio = effectivePrivate && (isHealthSurface || BIO_TOPIC_RE.test(params.prompt));

  const ctx = await loadContext142(env, params.prompt, effectivePrivate, needBio);
  const byId = new Map(ctx.candidates.map((c) => [c.model_id, c]));
  const ordered: RuntimeCandidate[] = [];
  const pCand = byId.get(route.primaryId);
  if (pCand) ordered.push(pCand);
  for (const c of ctx.candidates) {
    if (effectivePrivate && c.provider === "gemini") continue;
    if (!ordered.some((o) => o.model_id === c.model_id)) ordered.push(c);
  }

  const sysPrompt = isHealthSurface ? GAYUH_HEALTH_PROMPT_142 : NEXUS_EXPLORATORY_PROMPT_142;
  const histLines =
    effectivePrivate && Array.isArray(params.history) && params.history.length > 0
      ? "Riwayat:\n" +
        params.history
          .slice(-6)
          .map((h) => `${h.role === "assistant" ? "Asisten" : "Gayuh"}: ${cleanOutput142(h.content, false)}`)
          .join("\n")
      : "";

  const footer = !effectivePrivate
    ? "Jawab langsung inti pertanyaan secara jernih memakai sapaan 'kamu' TANPA label '(Di luar pustaka proyek)', TANPA sebut merek/tipe HP, dan TANPA JSON internal."
    : [
        "Jawab tajam, hangat, dan eksploratif memakai sapaan 'kamu' TANPA sebut merek/tipe HP, TANPA label '(Di luar pustaka proyek)', dan TANPA JSON internal.",
        ctx.memoryText ? `[FAKTA & MEMORI PRIBADI TERSIMPAN]:\n${ctx.memoryText}` : "",
        ctx.bioText ? `[DATA FISIOLOGI GAYUH HEALTH TERBARU]:\n${ctx.bioText}` : "",
        params.extraContext ? `[KONTEKS TAMBAHAN]: ${params.extraContext}` : "",
        histLines,
      ].filter(Boolean).join("\n\n");

  const fullUserPrompt = `${params.prompt}\n\n---\n${footer}`;
  const maxOut = params.source === "voice" ? 380 : isHealthSurface ? 980 : 1450;

  let res: { text: string; usedModelId: string; promptTokens: number; cachedTokens: number; completionTokens: number } | null = null;

  if (route.tier === "TIER_1_5_MICRO_COUNCIL" && route.secondaryId && byId.has(route.primaryId) && byId.has(route.secondaryId)) {
    const [r1, r2] = await Promise.all([
      callOneModel142(byId.get(route.primaryId)!, sysPrompt, fullUserPrompt, 750),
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
  const latencyMs = Date.now() - t0;

  return {
    ok: true,
    version: "1.4.3",
    surface_mode: isHealthSurface ? "gayuh_health_physiology" : "nexus_synapse_exploratory",
    answer: clean,
    tts_summary: tts,
    lead_model: res.usedModelId,
    routed_tier: route.tier,
    zero_pii_firewall: !effectivePrivate,
    prompt_tokens: res.promptTokens,
    cached_tokens: res.cachedTokens,
    completion_tokens: res.completionTokens,
    latency_ms: latencyMs,
  };
}
