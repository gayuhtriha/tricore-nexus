import { HUMANIZER_ID_PROMPT_SPEC_182, humanizeIndonesianProse182 } from "../humanizer-id-v182";
import {
  decryptSecret142,
  stripAttachmentsAndHints150,
  type RuntimeCandidate,
  type SpecialistId,
  type TierId,
  type V142Env,
} from "./core-types-crypto";
import { sbSelect142, sbUpdate142 } from "./supabase-embed";
import { logSwallowed } from "./log-swallowed";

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

export const BIO_TOPIC_RE =
  /\b(kesehatan|gayuh\s*health|biolab|hrv|rhr|tidur|sleep|readiness|kesiapan|body\s*battery|stres|lari|pace|zone\s*2|tenis|olahraga|latihan|pulih|pemulihan|recovery|overreaching|cooldown|pendinginan|intermiten|riegel|10k|termal|aqi|pm2\.?5|fdr|polawawasan|pola\s+statistik|tebing\s+tidur|jurnal|life\s*events?|rekam\s+medis|lelah|lemas|capek|pegal|nyeri|cedera|badan|fisik|mcu|lab|kolesterol|asam\s*urat|hba1c|garmin|forerunner|langkah|kalori|kopi|kafein|caffeine|espresso|americano|matcha|lembur|begadang|ngantuk|kantuk|energi|fokus|hidrasi|elektrolit|minum\s+air|suplemen|istirahat|sirkadian)\b/i;

export const PHONE_TOKEN_SCRUB_RE = /,\s*[A-Z]{4}\s+F\d\b|\b[A-Z]{4}\s+F\d\s*(?:,\s*|dan\s+)|\bpoco\s*f\d+\b/gi;
export const OUTSIDE_LIB_SCRUB_RE = /\s*\*?\(\s*Di\s+luar\s+pustaka\s+proyek\.?\s*\)\*?/gi;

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
      if (r.cooldown_until && Date.parse(r.cooldown_until) > Date.now()) {
        continue;
      }
      if (r.cooldown_until && Date.parse(r.cooldown_until) <= Date.now()) {
        // Auto-clear expired cooldown asynchronously
        sbUpdate142(env, "provider_vault", `provider=eq.${encodeURIComponent(r.provider)}`, {
          cooldown_until: null,
          updated_at: new Date().toISOString(),
        }).catch((err) => logSwallowed("wallet-and-router:L137", err));
      }
      try {
        const plain = await decryptSecret142(env.MASTER_VAULT_KEY, r.encrypted_key);
        if (plain) byProv.set(r.provider, { key: plain, tier: r.detected_tier || "HYBRID_CREDITS" });
      } catch (err) { logSwallowed("wallet-and-router:L142", err); }
    }
  } catch (err) { logSwallowed("wallet-and-router:L144", err); }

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
  out.push({ model_id: "workers-llama-70b", provider: "workers_ai" as any, api_key: "workers_ai_binding", detected_tier: "FREE" });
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
  "workers-llama-70b": { inUsd: 0.0, cachedInUsd: 0.0, outUsd: 0.0, prov: "other" },
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": { inUsd: 0.0, cachedInUsd: 0.0, outUsd: 0.0, prov: "other" },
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
    const wibDay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const prevDailyAnth = prev.daily_wib_date === wibDay ? (Number(prev.daily_anthropic_spent_usd) || 0) : 0;
    const dailyAnthSpent = prevDailyAnth + (rate.prov === "anthropic" ? turnCost : 0);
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
      daily_wib_date: wibDay,
      daily_anthropic_spent_usd: Math.round(dailyAnthSpent * 100000) / 100000,
      daily_anthropic_auto_cap_usd: 0.25,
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
  } catch (err) { logSwallowed("wallet-and-router:L265", err); }
}

const KU_STOP = new Set([
  "aku", "baku", "membaku", "beku", "membeku", "buku", "duku", "kaku", "kuku", "laku", "pelaku", "berlaku",
  "perilaku", "selaku", "mengaku", "paku", "terpaku", "siku", "suku", "bangku", "tungku", "pangku", "pemangku",
  "haiku", "maluku", "sudoku", "sku", "jibaku", "berjibaku", "berliku", "teuku", "tengku", "tuanku", "cikgu",
]);

export function hasKuPossessive(q: string): boolean {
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


export const ANTHROPIC_DAILY_AUTO_CAP_USD_190 = 0.25;

export async function isAnthropicDailyAutoCapReached190(env: V142Env): Promise<boolean> {
  try {
    const raw = await env.NEXUS_KV.get("WALLET_TELEMETRY_V14");
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    const wibDay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    if (parsed?.daily_wib_date !== wibDay) return false;
    const cap = typeof parsed?.daily_anthropic_auto_cap_usd === "number" ? parsed.daily_anthropic_auto_cap_usd : ANTHROPIC_DAILY_AUTO_CAP_USD_190;
    return (Number(parsed?.daily_anthropic_spent_usd) || 0) >= cap;
  } catch {
    return false;
  }
}

/**
 * Frugal Wallet-Protected Specialist Router v1.9.0:
 * 1. HARD LOCK on `claude-sonnet-5-5`: NEVER auto-triggered in `auto` mode (only runs when user explicitly selects Sonnet 5.5).
 * 2. ZERO double-billing: `TIER_1_5_MICRO_COUNCIL` parallel 2-model calls eliminated in `auto` mode.
 * 3. Non-private queries (`!isPrivate`, including general voice Q&A, coding, general research, link reading) route to `$0` Tier-0 (`gemini-3.5-flash-lite` / `workers-llama-70b`).
 * 4. Private personal/BioLab text queries route to ultra-frugal `gpt-6-luna` ($0.40/$1.60 + prompt cache), reserving auto `claude-haiku-5-5` strictly for visual/scanned PDF attachments when under the daily Anthropic auto-spend cap.
 */
export function routeModel150(
  prompt: string,
  preferredModel?: string | null,
  source?: string,
  history?: Array<{ role: string; content: string }>,
  lastStickyModel?: SpecialistId | null,
  lastStickyAgeMs?: number | null,
  hasVisualAttachment = false,
  forcePrivate = false,
  anthropicDailyCapReached = false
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
  const isQuant = /\b(hitung|rumus|regresi|statistik|big-o|sql|pgvector|typescript|javascript|kotlin|python|rust|golang|algoritma|dockerfile|arsitektur|sistem|debug|error|bug|optimasi|refactor|hrv|rhr|trimp|acwr|ctl|atl|tsb|sri|mcu|kolesterol|asam\s*urat|hba1c|rupiah|qris|gaji|pengeluaran|pace|bpm|tabel|grafik|chart)\b/i.test(cleanQueryForRouting);

  // Explicit manual model choice by user is always honored
  if (!isAuto) {
    const clean: SpecialistId =
      pref.includes("sonnet") || pref.includes("opus") ? "claude-sonnet-5-5" :
      pref.includes("6.2") || pref.includes("sol") || (pref.includes("gpt-4") && !pref.includes("mini")) ? "gpt-6.2-sol" :
      pref.includes("luna") || pref.includes("gpt-") ? "gpt-6-luna" :
      pref.includes("workers") || pref.includes("llama") ? "workers-llama-70b" :
      pref.includes("gemini") ? (isPrivate ? "gpt-6-luna" : "gemini-3.5-flash-lite") :
      "claude-haiku-5-5";
    return {
      primaryId: clean,
      secondaryId: null,
      tier:
        clean === "gemini-3.5-flash-lite" || clean === "workers-llama-70b"
          ? "TIER_0_GEMINI_FREE"
          : clean.includes("sonnet") || clean.includes("6.2")
          ? "TIER_2_HEAVY_COUNCIL"
          : clean === "gpt-6-luna"
          ? "TIER_1B_LUNA_QUANT_JSON"
          : "TIER_1A_HAIKU_VOICE_NARRATIVE",
      isPrivate,
      zeroPii: !isPrivate || clean === "gemini-3.5-flash-lite",
    };
  }

  // Non-private queries (including general voice, tech/coding, web link summaries without private health/R2 attachments) -> $0 Tier-0!
  if (!isPrivate && !hasVisualAttachment) {
    return {
      primaryId: "gemini-3.5-flash-lite",
      secondaryId: null,
      tier: "TIER_0_GEMINI_FREE",
      isPrivate: false,
      zeroPii: true,
    };
  }

  // Private visual / scanned PDF attachment -> Claude Haiku 5.5 unless daily Anthropic auto-cap is reached (then GPT-6 Luna)
  if (hasVisualAttachment) {
    const visModel: SpecialistId = anthropicDailyCapReached ? "gpt-6-luna" : "claude-haiku-5-5";
    return {
      primaryId: visModel,
      secondaryId: null,
      tier: visModel === "gpt-6-luna" ? "TIER_1B_LUNA_QUANT_JSON" : "TIER_1A_HAIKU_VOICE_NARRATIVE",
      isPrivate: true,
      zeroPii: false,
    };
  }

  // Keep sticky OpenAI cache warm on short follow-up turns
  if (
    TRIVIAL_ACK_OR_FOLLOWUP_RE.test(cleanQueryForRouting) &&
    cleanQueryForRouting.length < 36 &&
    lastStickyModel === "gpt-6-luna" &&
    typeof lastStickyAgeMs === "number" &&
    lastStickyAgeMs <= 1_500_000
  ) {
    return {
      primaryId: "gpt-6-luna",
      secondaryId: null,
      tier: "TIER_1B_LUNA_QUANT_JSON",
      isPrivate: true,
      zeroPii: false,
    };
  }

  // Private personal / BioLab / voice narrative or quant turns -> frugal GPT-6 Luna ($0.40/$1.60, 0 Anthropic auto-drain!)
  void source;
  void isQuant;
  return {
    primaryId: "gpt-6-luna",
    secondaryId: null,
    tier: "TIER_1B_LUNA_QUANT_JSON",
    isPrivate: true,
    zeroPii: false,
  };
}
