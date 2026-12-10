import {
  callOneModel142,
  canonicalizeTopicKey150,
  computeHolisticTrendAndWorkCoach170,
  embed1024Str150,
  formatIndonesianDateLabel170,
  getActiveCandidates142,
  isQaProbeText160,
  normalizeScope150,
  parseHabitMeta150,
  sbInsert142,
  sbSelect142,
  sbUpdate142,
  sha256Hex142,
  type V142Env,
} from "./synapse-v142-engine";

export type WikiClusterId =
  | "ILMU_TEKNIS"
  | "PROYEK_ARSITEKTUR"
  | "PROFIL_RUTINITAS"
  | "FISIOLOGI_KESEHATAN"
  | "IDE_STRATEGI";

export interface WikiGraphNode180 {
  id: string;
  vault_id: string | null;
  slug: string;
  file_name: string;
  title: string;
  cluster: WikiClusterId;
  cluster_label: string;
  tags: string[];
  summary: string;
  markdown: string;
  obsidian_markdown: string;
  updated_at: string;
  pinned: boolean;
  editable: boolean;
  outbound_links: string[];
  inbound_links: string[];
  degree: number;
}

export interface WikiGraphEdge180 {
  source: string;
  target: string;
  kind: "wikilink" | "semantic" | "concept";
  weight: number;
  label: string;
}

export interface ObsidianExtraFile180 {
  path: string;
  content: string;
}

const PHONE_SCRUB_LOCAL_RE = /\b(?:iqoo|vivo\s*iqoo|z9x|iqoo\s*z9\w*)\b/gi;

const CLUSTER_META: Record<WikiClusterId, { label: string; tag: string; obsidianRgb: number }> = {
  ILMU_TEKNIS: { label: "Ilmu & Riset Teknis", tag: "ilmu-teknis", obsidianRgb: 3718648 }, // #38BDF8
  PROYEK_ARSITEKTUR: { label: "Proyek & Arsitektur", tag: "proyek-arsitektur", obsidianRgb: 10979578 }, // #A78BFA
  PROFIL_RUTINITAS: { label: "Profil & Rutinitas Kerja", tag: "profil-rutinitas", obsidianRgb: 16564004 }, // #FBBF24
  FISIOLOGI_KESEHATAN: { label: "Fisiologi & Pemulihan", tag: "fisiologi-kesehatan", obsidianRgb: 3462553 }, // #34D399
  IDE_STRATEGI: { label: "Ide & Strategi", tag: "ide-strategi", obsidianRgb: 16478597 }, // #FB7185
};

function sanitizeObsidianTitle(raw: string): string {
  return raw
    .replace(PHONE_SCRUB_LOCAL_RE, "")
    .replace(/\[QA_[^\]]+\]\s*/gi, "")
    .replace(/^Memori\s+Episodik\s*\(\d{4}-\d{2}-\d{2}\)\s*:\s*/i, "")
    .replace(/^Memori\s+Global\s*(?:\([^)]+\))?\s*:\s*/i, "")
    .replace(/[\\/:*?"<>|#^\[\]]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 76);
}

function slugifyWiki(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 56) || "catatan-wiki"
  );
}

function parsePgVector1024(raw: unknown): number[] | null {
  if (!raw) return null;
  if (Array.isArray(raw) && raw.length >= 64) {
    return raw.map((x) => Number(x) || 0);
  }
  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s.startsWith("[") || !s.endsWith("]")) return null;
    const parts = s.slice(1, -1).split(",");
    if (parts.length < 64) return null;
    const out = new Array<number>(parts.length);
    for (let i = 0; i < parts.length; i++) out[i] = Number(parts[i]) || 0;
    return out;
  }
  return null;
}

function cosineSim(a: number[] | null, b: number[] | null): number {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i]!;
    const vb = b[i]!;
    dot += va * vb;
    na += va * va;
    nb += vb * vb;
  }
  if (na <= 1e-9 || nb <= 1e-9) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function extractExplicitWikilinks(md: string): string[] {
  const out: string[] = [];
  const re = /\[\[([^\]|#\n]{2,80})(?:\|[^\]\n]+)?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md)) !== null) {
    const t = sanitizeObsidianTitle(m[1] || "");
    if (t.length >= 2 && !out.some((x) => x.toLowerCase() === t.toLowerCase())) {
      out.push(t);
    }
  }
  return out;
}

function mapHabitTopicToTitle(topicKey: string, scope: string, cleanFact: string): { title: string; cluster: WikiClusterId; tags: string[] } {
  const low = `${topicKey} ${cleanFact}`.toLowerCase();
  if (topicKey === "jadwal_kerja_rutin" || /\bjadwal\s+kerja\b/.test(low)) {
    return {
      title: "Jadwal Kerja dan Jendela Fokus Pagi",
      cluster: "PROFIL_RUTINITAS",
      tags: ["jadwal-kerja", "deep-work", "rutinitas"],
    };
  }
  if (topicKey === "kebiasaan_lepas_jam_sensor" || /\b(lepas\s+jam|off-wrist|peringatan\s+baterai)\b/.test(low)) {
    return {
      title: "Pola Sensor Jam dan Kebiasaan Off-Wrist",
      cluster: "FISIOLOGI_KESEHATAN",
      tags: ["sensor-detak", "off-wrist", "validasi-data"],
    };
  }
  if (topicKey === "rutinitas_berkendara_komuter" || /\b(pulang\s+kerja|keluar\s+rumah|kontinuitas\s+data)\b/.test(low)) {
    return {
      title: "Rutinitas Mobilitas dan Kontinuitas Heart Rate",
      cluster: "PROFIL_RUTINITAS",
      tags: ["mobilitas", "heart-rate", "rutinitas-harian"],
    };
  }
  if (/\b(serverless|cloudflare|supabase|free-tier|vendor\s+lock-in|r2|pgvector)\b/.test(low) || scope === "SYSTEM_ARCH") {
    return {
      title: "Prinsip Arsitektur Serverless Free-Tier",
      cluster: "PROYEK_ARSITEKTUR",
      tags: ["serverless", "cloudflare-edge", "supabase-pgvector"],
    };
  }
  if (scope === "BIOLAB") {
    return {
      title: sanitizeObsidianTitle(topicKey.replace(/_/g, " ")) || "Kebiasaan Fisiologi Pribadi",
      cluster: "FISIOLOGI_KESEHATAN",
      tags: ["fisiologi", "kebiasaan"],
    };
  }
  const readable = topicKey
    ? topicKey
        .split("_")
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ")
    : cleanFact.split(/[.,;:]/)[0]?.trim().slice(0, 52) || "Catatan Kanon Pribadi";
  return {
    title: sanitizeObsidianTitle(readable),
    cluster: scope === "CONTENT" || scope === "FINANCE" ? "IDE_STRATEGI" : "PROFIL_RUTINITAS",
    tags: [scope.toLowerCase(), "memori-kanon"],
  };
}

function mapCategoryToCluster(category: string, title: string, summary: string): WikiClusterId {
  const c = String(category || "").toUpperCase();
  const low = `${title} ${summary}`.toLowerCase();
  if (c === "BIOLAB_REPORT" || /\b(hrv|rhr|tidur|readiness|kesiapan|elektrolit|vo2|lari|tenis)\b/.test(low)) {
    return "FISIOLOGI_KESEHATAN";
  }
  if (/\b(tricore|nexus\s+synapse|gayuh\s+health|wa\s+content|claystudio|cloudflare|supabase|arsitektur\s+serverless)\b/.test(low)) {
    return "PROYEK_ARSITEKTUR";
  }
  if (c === "IDEA_SPARK" || /\b(strategi|roadmap|ide|produk|monetisasi|konten)\b/.test(low)) {
    return "IDE_STRATEGI";
  }
  if (c === "PERSONAL_NOTE" && /\b(jadwal|rutin|rumah|kerja|hobi)\b/.test(low)) {
    return "PROFIL_RUTINITAS";
  }
  return "ILMU_TEKNIS";
}

function distinctConceptTokens(text: string): Set<string> {
  const stop = new Set([
    "yang", "untuk", "dengan", "dalam", "dari", "pada", "atau", "juga", "bisa", "saat",
    "ketika", "karena", "agar", "sehingga", "sebagai", "adalah", "akan", "sudah", "belum",
    "lebih", "paling", "hanya", "tidak", "bukan", "secara", "antara", "setiap", "biasa",
    "gayuh", "memori", "catatan", "halaman", "topik", "konteks", "sistem", "data",
  ]);
  return new Set(
    text
      .toLowerCase()
      .replace(/\[\[|\]\]/g, " ")
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/[\s-]+/)
      .filter((w) => w.length >= 4 && !stop.has(w))
  );
}

export async function buildKarpathyWikiGraph180(
  env: V142Env,
  includeQaProbes = false
): Promise<{
  ok: boolean;
  version: string;
  generated_at: string;
  stats: {
    total_nodes: number;
    total_edges: number;
    wikilink_edges: number;
    semantic_edges: number;
    daily_health_files: number;
  };
  clusters: Array<{ id: WikiClusterId; label: string; count: number }>;
  nodes: WikiGraphNode180[];
  edges: WikiGraphEdge180[];
  index_markdown: string;
  log_markdown: string;
  agents_markdown: string;
  obsidian_graph_json: string;
  obsidian_extra_files: ObsidianExtraFile180[];
}> {
  const [habitsRaw, vaultRaw, bioVecRows, kvState, kvHist] = await Promise.all([
    sbSelect142<{ id: string; domain_scope: string; rule_statement: string; confidence: number; updated_at: string }>(
      env,
      "user_habits",
      "select=id,domain_scope,rule_statement,confidence,updated_at&active=eq.true&order=updated_at.desc&limit=60"
    ).catch(() => []),
    sbSelect142<{
      id: string;
      trace_id: string;
      category: string;
      title: string;
      distilled_summary: string;
      structured_data: any;
      created_at: string;
      embedding?: string;
    }>(
      env,
      "vault_items",
      "select=id,trace_id,category,title,distilled_summary,structured_data,created_at,embedding&is_active=eq.true&category=neq.BIOLAB_REPORT&order=created_at.desc&limit=80"
    ).catch(() => []),
    sbSelect142<{
      id: string;
      trace_id: string;
      title: string;
      distilled_summary: string;
      structured_data: any;
      created_at: string;
    }>(
      env,
      "vault_items",
      "select=id,trace_id,title,distilled_summary,structured_data,created_at&is_active=eq.true&category=eq.BIOLAB_REPORT&order=trace_id.desc&limit=90"
    ).catch(() => []),
    env.NEXUS_KV.get("BIOLAB_STATE").catch(() => null),
    env.NEXUS_KV.get("BIOLAB_HISTORY_SERIES").catch(() => null),
  ]);

  const nowIso = new Date().toISOString();
  const wibDate = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const coach = computeHolisticTrendAndWorkCoach170(kvState, kvHist, []);

  interface InternalNodeDraft {
    node: WikiGraphNode180;
    vec: number[] | null;
    tokens: Set<string>;
    rawLinks: string[];
  }

  const drafts: InternalNodeDraft[] = [];
  const titleToId = new Map<string, string>();
  const slugSet = new Set<string>();

  const registerDraft = (
    titleRaw: string,
    cluster: WikiClusterId,
    tags: string[],
    summary: string,
    bodyMd: string,
    updatedAt: string,
    opts?: { vaultId?: string | null; pinned?: boolean; editable?: boolean; vec?: number[] | null; forceId?: string }
  ) => {
    const cleanTitle = sanitizeObsidianTitle(titleRaw);
    if (!cleanTitle || cleanTitle.length < 3) return;
    const keyLow = cleanTitle.toLowerCase();
    if (titleToId.has(keyLow)) return;

    let baseSlug = slugifyWiki(opts?.forceId || cleanTitle);
    if (slugSet.has(baseSlug)) baseSlug = `${baseSlug}-${slugSet.size + 1}`;
    slugSet.add(baseSlug);

    const nodeId = `wiki_${baseSlug}`;
    titleToId.set(keyLow, nodeId);

    const uniqueTags = Array.from(new Set([CLUSTER_META[cluster].tag, ...tags.map((t) => slugifyWiki(t))])).slice(0, 6);
    const cleanBody = bodyMd.replace(PHONE_SCRUB_LOCAL_RE, "").trim();
    const cleanSum = summary.replace(PHONE_SCRUB_LOCAL_RE, "").replace(/\s+/g, " ").trim().slice(0, 260);

    drafts.push({
      node: {
        id: nodeId,
        vault_id: opts?.vaultId ?? null,
        slug: baseSlug,
        file_name: `wiki/${cleanTitle}.md`,
        title: cleanTitle,
        cluster,
        cluster_label: CLUSTER_META[cluster].label,
        tags: uniqueTags,
        summary: cleanSum,
        markdown: cleanBody,
        obsidian_markdown: cleanBody,
        updated_at: updatedAt || nowIso,
        pinned: Boolean(opts?.pinned),
        editable: opts?.editable ?? true,
        outbound_links: [],
        inbound_links: [],
        degree: 0,
      },
      vec: opts?.vec ?? null,
      tokens: distinctConceptTokens(`${cleanTitle} ${cleanSum} ${cleanBody}`),
      rawLinks: extractExplicitWikilinks(cleanBody),
    });
  };

  // 1. Central Sovereign Hub Node (Karpathy LLM Wiki MOC Anchor)
  registerDraft(
    "Ekosistem Sovereign AI dan Second Brain",
    "PROYEK_ARSITEKTUR",
    ["second-brain", "karpathy-wiki", "multi-agent", "nexus-synapse"],
    "Peta induk arsitektur memori bersama lintas-model (Claude 5.5, GPT-6, Gemini 2.5), pembelajaran teknis, dan korelasi fisiologi harian.",
    [
      "# Ekosistem Sovereign AI dan Second Brain",
      "",
      "Halaman ini merupakan simpul pusat (*Map of Content*) dari **Brankas Memori Hibrida & Karpathy LLM Wiki** yang menyatukan seluruh pengetahuan teknis, keputusan proyek, rutinitas kerja, dan sinyal fisiologi harian secara lintas-model.",
      "",
      "## Pilar Arsitektur Inti",
      "- **Otak Multi-Agent Asimetris**: Menggabungkan penalaran mendalam, kurator memori otomatis, serta mesin suara neural lokal bebas biaya token.",
      "- ** Fondasi Infrastruktur**: Berdiri di atas [[Prinsip Arsitektur Serverless Free-Tier]] menggunakan Cloudflare Pages, Workers AI `bge-m3`, R2, KV, dan Supabase `pgvector`.",
      "- **Sinkronisasi Kinerja & Tubuh**: Mengorelasikan [[Jadwal Kerja dan Jendela Fokus Pagi]] dengan [[Tren Fisiologi dan Pemulihan Tidur]] serta validasi [[Pola Sensor Jam dan Kebiasaan Off-Wrist]].",
    ].join("\n"),
    nowIso,
    { pinned: true, editable: false, forceId: "ekosistem-sovereign-ai" }
  );

  // 2. Canonical Profile & Habit Wiki Pages
  for (const h of habitsRaw) {
    const raw = String(h.rule_statement || "");
    if (!includeQaProbes && isQaProbeText160(raw)) continue;
    const meta = parseHabitMeta150(raw);
    if (!meta.cleanFact) continue;
    const mapped = mapHabitTopicToTitle(meta.topicKey || "", h.domain_scope, meta.cleanFact);

    const relatedHints: string[] = ["[[Ekosistem Sovereign AI dan Second Brain]]"];
    if (mapped.cluster === "PROFIL_RUTINITAS") {
      relatedHints.push("[[Tren Fisiologi dan Pemulihan Tidur]]");
    } else if (mapped.cluster === "FISIOLOGI_KESEHATAN") {
      relatedHints.push("[[Tren Fisiologi dan Pemulihan Tidur]]", "[[Jadwal Kerja dan Jendela Fokus Pagi]]");
    }

    const md = [
      `# ${mapped.title}`,
      "",
      "## Aturan & Konteks Kanon Tervalidasi",
      meta.cleanFact,
      "",
      "## Sintesis & Implikasi Operasional",
      `- **Domain Memori**: \`${h.domain_scope}\` · Versi Kanon \`v${meta.version}\`${meta.pinned ? " · Terkunci (*Pinned*)" : ""}`,
      `- Dipakai secara konsisten oleh seluruh agen AI saat menyusun prioritas tugas, analisis teknis, maupun rekomendasi pemulihan harian.`,
      `- Terhubung erat dengan ${relatedHints.join(" serta ")}.`,
    ].join("\n");

    registerDraft(mapped.title, mapped.cluster, mapped.tags, meta.cleanFact, md, h.updated_at || nowIso, {
      pinned: meta.pinned,
      editable: false,
    });
  }

  // 3. Synthesized Physiology & Cognitive Pacing Wiki Node (Summarizing 83+ Vectorized Days)
  if (coach || bioVecRows.length > 0) {
    const rScore = coach?.readinessToday ?? 70;
    const zona = coach?.zonaToday ?? "Kuning";
    const avgSleep3d = coach?.avgSleep3d ?? 6.2;
    const debt7d = coach?.sleepDebt7d ?? 5.0;
    const hrvToday = coach?.hrvToday ?? 55;
    const hrvBase = coach?.hrvMedian ?? 75;
    const focusWin = coach?.focusWindowRecommendation ?? "08.00–11.00 WIB";

    let stParsed: any = null;
    let hsParsed: any = null;
    try { stParsed = kvState ? JSON.parse(kvState) : null; } catch {}
    try { hsParsed = kvHist ? JSON.parse(kvHist) : null; } catch {}
    const recentArr = Array.isArray(hsParsed?.recent_days) ? hsParsed.recent_days : [];
    const latestWithWin = [...recentArr].reverse().find((x: any) => x?.bedWib && x?.wakeWib) || null;
    const latestBed = stParsed?.summary?.sleep_start_wib || latestWithWin?.bedWib || null;
    const latestWake = stParsed?.summary?.sleep_end_wib || latestWithWin?.wakeWib || null;
    const latestDeep = stParsed?.summary?.sleep_deep_min ?? latestWithWin?.deepMin ?? null;
    const latestRem = stParsed?.summary?.sleep_rem_min ?? latestWithWin?.remMin ?? null;
    const medBed = hsParsed?.median_bed_wib || null;
    const medWake = hsParsed?.median_wake_wib || null;
    const sirkMod = hsParsed?.snapshot_modules?.keteraturan_sirkadian || null;
    const vo2Latest = hsParsed?.science_master_inline?.vo2max || null;

    const bioMd = [
      "# Tren Fisiologi dan Pemulihan Tidur",
      "",
      "## Ringkasan Biometrik & Kesiapan Kognitif Terkini",
      `- **Indeks Kesiapan Hari Ini (${wibDate})**: **${rScore}/100** (Zona ${zona}) · Status: *${coach?.trendBadge || "Pemantauan Aktif"}*`,
      `- **HRV Malam vs Baseline Pribadi**: **${hrvToday} ms** dibanding median pribadi **${hrvBase} ms**${vo2Latest ? ` · **VO2 Max FR965**: **${vo2Latest} ml/kg/mnt**` : ""}`,
      `- **Rata-rata Tidur 3 Hari & Utang Tidur 7 Hari**: **${avgSleep3d} jam/malam** (akumulasi utang tidur **${debt7d} jam**)`,
      ...(latestBed && latestWake
        ? [`- **Jendela Tidur & Tahapan Malam Terakhir**: Mulai **${latestBed} WIB** → Bangun **${latestWake} WIB**${latestDeep != null || latestRem != null ? ` (Deep **${latestDeep ?? "-"} mnt**, REM **${latestRem ?? "-"} mnt**)` : ""}`]
        : []),
      ...(medBed && medWake
        ? [`- **Kebiasaan Jam Tidur Longitudinal**: Median tidur **${medBed} WIB** → bangun **${medWake} WIB**${hsParsed?.median_deep_min != null ? ` · Median Deep **${hsParsed.median_deep_min} mnt**, REM **${hsParsed.median_rem_min ?? "-"} mnt**` : ""}`]
        : []),
      ...(sirkMod?.sri_14h != null
        ? [`- **Keteraturan Sirkadian (FP-01)**: SRI 14H **${sirkMod.sri_14h}**, titik tengah tidur **${sirkMod.midpoint_median_wib || "-"} WIB**, social jetlag **${sirkMod.social_jetlag_menit ?? "-"} menit**`]
        : []),
      `- **Rekam Vektor Harian Terindeks**: **${bioVecRows.length} hari** riwayat biometrik tersimpan di brankas vektor, tertaut ke [[Arsitektur Tidur dan Tebing Sirkadian]], [[Profil Performa Atletik dan Biomekanika FR965]], dan [[Pola Korelasi Fisiologi Terbukti]]`,
      "",
      "## Korelasi terhadap Strategi Kerja",
      `- Jendela kerja kognitif berat (*deep architecture & coding*) diprioritaskan pada **${focusWin}** mengikuti [[Jadwal Kerja dan Jendela Fokus Pagi]].`,
      `- Pembacaan sensor yang kosong pada sore atau malam hari diverifikasi terhadap [[Pola Sensor Jam dan Kebiasaan Off-Wrist]] dan [[Rutinitas Mobilitas dan Kontinuitas Heart Rate]] agar tidak salah ditafsirkan sebagai anomali fisiologis.`,
    ].join("\n");

    registerDraft(
      "Tren Fisiologi dan Pemulihan Tidur",
      "FISIOLOGI_KESEHATAN",
      ["kesiapan-tubuh", "hrv", "utang-tidur", "biolab-83h"],
      `Sintesis ${bioVecRows.length} hari metrik fisiologi: Kesiapan ${rScore}/100 (Zona ${zona}), HRV ${hrvToday} ms, rata-rata tidur 3 hari ${avgSleep3d} jam.`,
      bioMd,
      nowIso,
      { pinned: true, editable: false, forceId: "tren-fisiologi-dan-pemulihan-tidur" }
    );
  }

  // 4. Knowledge, Research, Engineering & User-Authored Wiki Nodes from vault_items
  for (const v of vaultRaw) {
    const rawTitle = String(v.title || "");
    const rawSum = String(v.distilled_summary || "");
    if (!includeQaProbes && (isQaProbeText160(rawTitle) || isQaProbeText160(rawSum))) continue;
    // Skip duplicate raw habit mirrors if canonical habit node already covers the exact topic_key
    if (v.structured_data?.global_sovereign_memory && !v.structured_data?.wiki_page) continue;
    if (v.structured_data?.memory_taxonomy === "BIOLAB_SPORT_BIOMECHANICS" && !v.structured_data?.wiki_page) continue;

    const sd = v.structured_data || {};
    const cleanTitle = sanitizeObsidianTitle(sd.wiki_title || rawTitle);
    if (!cleanTitle || /^halo\s+gayuh/i.test(cleanTitle)) continue;

    const cluster: WikiClusterId =
      sd.wiki_cluster && CLUSTER_META[sd.wiki_cluster as WikiClusterId]
        ? (sd.wiki_cluster as WikiClusterId)
        : mapCategoryToCluster(v.category, cleanTitle, rawSum);

    const customTags: string[] = Array.isArray(sd.wiki_tags)
      ? sd.wiki_tags.map((t: any) => String(t))
      : [String(v.category || "ilmu").toLowerCase()];

    const relatedArr: string[] = Array.isArray(sd.related_topics)
      ? sd.related_topics.map((r: any) => sanitizeObsidianTitle(String(r))).filter((r: string) => r.length >= 3)
      : [];

    const storedWikiMd = typeof sd.wiki_markdown === "string" ? sd.wiki_markdown.trim() : "";
    const cleanSummaryPlain = rawSum.replace(/\s*\[Konteks saat diskusi[^\]]*\]\s*$/i, "").trim();
    const contextStampMatch = rawSum.match(/\[Konteks saat diskusi([^\]]+)\]/i);

    const md = storedWikiMd
      ? storedWikiMd.startsWith("# ")
        ? storedWikiMd
        : `# ${cleanTitle}\n\n${storedWikiMd}`
      : [
          `# ${cleanTitle}`,
          "",
          "## Intisari Pengetahuan & Diskusi",
          cleanSummaryPlain,
          ...(Array.isArray(sd.key_points) && sd.key_points.length > 0
            ? ["", "## Poin Kunci & Mekanisme", ...sd.key_points.map((kp: any) => `- ${String(kp).trim()}`)]
            : []),
          ...(contextStampMatch ? ["", `## Konteks Sesi`, `- Tercatat pada kondisi${contextStampMatch[1]}`] : []),
          ...(relatedArr.length > 0
            ? ["", "## Konsep Terkait", `- ${relatedArr.map((rt) => `[[${rt}]]`).join(" · ")}`]
            : ["", "## Konsep Terkait", "- [[Ekosistem Sovereign AI dan Second Brain]]"]),
        ].join("\n");

    registerDraft(cleanTitle, cluster, customTags, cleanSummaryPlain || rawSum, md, (v.created_at || nowIso).slice(0, 19), {
      vaultId: v.id,
      editable: true,
      vec: parsePgVector1024(v.embedding),
    });
  }

  // 5. Build 3-Signal Constellation Edges (Explicit [[Wikilinks]] + 1024-d Vector Cosine + Concept Bridges)
  const edgeMap = new Map<string, WikiGraphEdge180>();
  const addEdge = (aId: string, bId: string, kind: "wikilink" | "semantic" | "concept", weight: number, label: string) => {
    if (!aId || !bId || aId === bId) return;
    const [u, v] = aId < bId ? [aId, bId] : [bId, aId];
    const key = `${u}::${v}`;
    const existing = edgeMap.get(key);
    if (!existing || (existing.kind !== "wikilink" && kind === "wikilink") || weight > existing.weight) {
      edgeMap.set(key, { source: aId, target: bId, kind, weight: Math.round(weight * 100) / 100, label });
    }
  };

  // Signal A: Explicit [[Wikilinks]] inside Markdown
  for (const d of drafts) {
    for (const targetTitle of d.rawLinks) {
      const lowT = targetTitle.toLowerCase();
      let targetId = titleToId.get(lowT) || null;
      if (!targetId) {
        // Fuzzy title containment match
        const fuzzy = drafts.find(
          (cand) =>
            cand.node.id !== d.node.id &&
            (cand.node.title.toLowerCase().includes(lowT) || lowT.includes(cand.node.title.toLowerCase()))
        );
        if (fuzzy) targetId = fuzzy.node.id;
      }
      if (targetId) {
        addEdge(d.node.id, targetId, "wikilink", 1.0, "wikilink");
      }
    }
  }

  // Signal B: 1024-d bge-m3 Semantic Cosine Similarity (top-2 strongest neighbors >= 0.60)
  for (let i = 0; i < drafts.length; i++) {
    const di = drafts[i]!;
    if (!di.vec) continue;
    const scored: Array<{ id: string; sim: number }> = [];
    for (let j = 0; j < drafts.length; j++) {
      if (i === j) continue;
      const dj = drafts[j]!;
      if (!dj.vec) continue;
      const sim = cosineSim(di.vec, dj.vec);
      if (sim >= 0.60) scored.push({ id: dj.node.id, sim });
    }
    scored
      .sort((a, b) => b.sim - a.sim)
      .slice(0, 2)
      .forEach((m) => addEdge(di.node.id, m.id, "semantic", m.sim, `vektor ${Math.round(m.sim * 100)}%`));
  }

  // Signal C: Concept Token Overlap & Orphan Prevention to Cluster Anchor / Sovereign Hub
  const hubId = drafts[0]?.node.id || "";
  const clusterAnchor = new Map<WikiClusterId, string>();
  for (const d of drafts) {
    if (!clusterAnchor.has(d.node.cluster)) clusterAnchor.set(d.node.cluster, d.node.id);
  }

  for (let i = 0; i < drafts.length; i++) {
    const di = drafts[i]!;
    let bestOverlapId = "";
    let bestOverlapScore = 0;
    for (let j = 0; j < drafts.length; j++) {
      if (i === j) continue;
      const dj = drafts[j]!;
      let shared = 0;
      for (const tok of di.tokens) {
        if (dj.tokens.has(tok)) shared++;
      }
      if (shared >= 2) {
        const union = di.tokens.size + dj.tokens.size - shared;
        const jacc = union > 0 ? shared / union : 0;
        const score = Math.min(0.88, 0.54 + shared * 0.08 + jacc * 0.25);
        if (score > bestOverlapScore) {
          bestOverlapScore = score;
          bestOverlapId = dj.node.id;
        }
      }
    }
    if (bestOverlapId) {
      addEdge(di.node.id, bestOverlapId, "concept", bestOverlapScore, "konsep terkait");
    }
  }

  // Ensure every node has at least 1 edge into its cluster anchor or central hub
  for (const d of drafts) {
    const hasAny = Array.from(edgeMap.values()).some((e) => e.source === d.node.id || e.target === d.node.id);
    if (!hasAny && d.node.id !== hubId) {
      const anchor = clusterAnchor.get(d.node.cluster);
      const fallbackTarget = anchor && anchor !== d.node.id ? anchor : hubId;
      if (fallbackTarget) addEdge(d.node.id, fallbackTarget, "concept", 0.62, "klaster");
    }
  }

  const edges = Array.from(edgeMap.values());
  const byId = new Map<string, WikiGraphNode180>(drafts.map((d) => [d.node.id, d.node]));

  for (const e of edges) {
    const sNode = byId.get(e.source);
    const tNode = byId.get(e.target);
    if (!sNode || !tNode) continue;
    if (!sNode.outbound_links.includes(tNode.title)) sNode.outbound_links.push(tNode.title);
    if (!tNode.inbound_links.includes(sNode.title)) tNode.inbound_links.push(sNode.title);
  }

  for (const d of drafts) {
    const n = d.node;
    const allConnectedTitles = Array.from(new Set([...n.outbound_links, ...n.inbound_links]));
    n.degree = allConnectedTitles.length;

    // Ensure Obsidian export file has YAML frontmatter + clickable [[Wikilinks]] matching exact vault filenames!
    const existingInlineLinks = extractExplicitWikilinks(n.markdown).map((x) => x.toLowerCase());
    const missingWikiFooterLinks = allConnectedTitles.filter((t) => !existingInlineLinks.includes(t.toLowerCase()));
    const footerBlock =
      missingWikiFooterLinks.length > 0
        ? `\n\n## Jaringan Peta Ilmu Terkait\n${missingWikiFooterLinks.map((t) => `- [[${t}]]`).join("\n")}`
        : "";

    const yamlFrontmatter = [
      "---",
      `title: "${n.title.replace(/"/g, '\\"')}"`,
      `slug: "${n.slug}"`,
      `cluster: "${n.cluster}"`,
      `tags: [${n.tags.map((t) => `"${t}"`).join(", ")}]`,
      `degree: ${n.degree}`,
      `updated: "${n.updated_at.slice(0, 10)}"`,
      "---",
      "",
    ].join("\n");

    n.markdown = `${n.markdown}${footerBlock}`.trim();
    n.obsidian_markdown = `${yamlFrontmatter}${n.markdown}\n`;
  }

  // 6. Generate Karpathy Spec Root Files: index.md, log.md, AGENTS.md, .obsidian/graph.json & Daily Health Logs
  const clusterSummary = (Object.keys(CLUSTER_META) as WikiClusterId[]).map((cid) => ({
    id: cid,
    label: CLUSTER_META[cid].label,
    count: drafts.filter((d) => d.node.cluster === cid).length,
  }));

  const indexSections = (Object.keys(CLUSTER_META) as WikiClusterId[])
    .map((cid) => {
      const items = drafts.filter((d) => d.node.cluster === cid).map((d) => d.node);
      if (items.length === 0) return "";
      return [
        `## ${CLUSTER_META[cid].label} (${items.length})`,
        ...items.map((it) => `- [[${it.title}]] — ${it.summary.slice(0, 140)}`),
      ].join("\n");
    })
    .filter(Boolean)
    .join("\n\n");

  const indexMarkdown = [
    "# Index Peta Konstelasi Ilmu — Nexus Synapse",
    "",
    `Terakhir dikompilasi: **${wibDate}** · Total Simpul Ilmu: **${drafts.length}** · Relasi Tautan: **${edges.length}** · Riwayat Fisiologi: **${bioVecRows.length} hari**`,
    "",
    indexSections,
    "",
  ].join("\n");

  const logMarkdown = [
    "# Log Audit Kompilasi LLM Wiki (Karpathy Pattern)",
    "",
    ...drafts
      .slice()
      .sort((a, b) => b.node.updated_at.localeCompare(a.node.updated_at))
      .slice(0, 40)
      .map((d) => `- **${d.node.updated_at.slice(0, 10)}** · [${d.node.cluster_label}] [[${d.node.title}]] (${d.node.degree} koneksi)`),
    "",
  ].join("\n");

  const agentsMarkdown = [
    "# AGENTS.md — Konvensi Karpathy LLM Wiki (Nexus Synapse Sovereign Vault)",
    "",
    "Brankas Markdown ini disinkronkan otomatis dari **TriCore Nexus v1.8.0** dan **Nexus Synapse Android v1.3.0**.",
    "",
    "## Struktur Direktori",
    "- `index.md` — Katalog utama (*Map of Content*) seluruh klaster pengetahuan, proyek, dan fisiologi.",
    "- `log.md` — Jejak kronologis pembaruan dan kompilasi halaman pengetahuan.",
    "- `wiki/` — Halaman-halaman konsep, riset teknis, arsitektur proyek, dan aturan kanon yang saling tertaut via `[[Judul Halaman]]`.",
    "- `kesehatan-harian/` — Arsip metrik biometrik harian terindeks yang tertaut ke [[Tren Fisiologi dan Pemulihan Tidur]].",
    "",
    "## Aturan Pemeliharaan Agen AI (Claude Code / Cursor / Obsidian)",
    "1. Pertahankan format tautan internal `[[Judul Halaman]]` agar peta konstelasi tetap utuh.",
    "2. Saat memperbarui fakta yang berubah, revisi halaman kanon terkait alih-alih menumpuk duplikat mentah.",
    "",
  ].join("\n");

  const obsidianGraphJson = JSON.stringify(
    {
      "collapse-filter": false,
      search: "",
      showTags: false,
      showAttachments: false,
      hideUnresolved: false,
      showOrphans: true,
      "collapse-color-groups": false,
      colorGroups: (Object.keys(CLUSTER_META) as WikiClusterId[]).map((cid) => ({
        query: `tag:#${CLUSTER_META[cid].tag}`,
        color: { a: 1, rgb: CLUSTER_META[cid].obsidianRgb },
      })),
      "collapse-display": false,
      showArrow: true,
      textFadeMultiplier: -0.5,
      nodeSizeMultiplier: 1.18,
      lineSizeMultiplier: 1.05,
      "collapse-forces": false,
      centerStrength: 0.48,
      repelStrength: 11.5,
      linkStrength: 0.88,
      linkDistance: 220,
    },
    null,
    2
  );

  const extraFiles: ObsidianExtraFile180[] = bioVecRows.slice(0, 45).map((bv) => {
    const mDate = String(bv.structured_data?.metric_date || bv.trace_id.replace("biovec_", "")).slice(0, 10);
    return {
      path: `kesehatan-harian/${mDate}.md`,
      content: [
        "---",
        `title: "Fisiologi Harian ${mDate}"`,
        `date: "${mDate}"`,
        `tags: ["fisiologi-harian", "biolab"]`,
        "---",
        `# Fisiologi Harian ${mDate}`,
        "",
        String(bv.distilled_summary || "").trim(),
        "",
        "## Tautan Konstelasi",
        "- [[Tren Fisiologi dan Pemulihan Tidur]]",
        "- [[Jadwal Kerja dan Jendela Fokus Pagi]]",
        "- [[Pola Sensor Jam dan Kebiasaan Off-Wrist]]",
        "",
      ].join("\n"),
    };
  });

  const wikilinkEdgesCount = edges.filter((e) => e.kind === "wikilink").length;
  const semanticEdgesCount = edges.filter((e) => e.kind !== "wikilink").length;

  return {
    ok: true,
    version: "1.8.2",
    generated_at: nowIso,
    stats: {
      total_nodes: drafts.length,
      total_edges: edges.length,
      wikilink_edges: wikilinkEdgesCount,
      semantic_edges: semanticEdgesCount,
      daily_health_files: extraFiles.length,
    },
    clusters: clusterSummary,
    nodes: drafts.map((d) => d.node),
    edges,
    index_markdown: indexMarkdown,
    log_markdown: logMarkdown,
    agents_markdown: agentsMarkdown,
    obsidian_graph_json: obsidianGraphJson,
    obsidian_extra_files: extraFiles,
  };
}

export async function compileOrSaveWikiPage180(
  env: V142Env,
  params: {
    action: "COMPILE_TOPIC" | "SAVE_MARKDOWN";
    vault_id?: string | null;
    topic_or_title: string;
    context_notes?: string | null;
    markdown?: string | null;
    cluster?: WikiClusterId | null;
    tags?: string[] | null;
  }
): Promise<{ ok: boolean; vault_id: string | null; title: string; cluster: WikiClusterId; summary: string; markdown: string }> {
  const rawInputTitle = String(params.topic_or_title || "").trim();
  const hasQa = isQaProbeText160(rawInputTitle) || isQaProbeText160(params.context_notes) || isQaProbeText160(params.markdown);
  const qaMatch = `${rawInputTitle} ${params.context_notes || ""} ${params.markdown || ""}`.match(/\[QA_[^\]]+\]/i);
  const qaPrefix = hasQa ? `${qaMatch ? qaMatch[0] : "[QA_V180]"} ` : "";

  const cleanTopic = sanitizeObsidianTitle(rawInputTitle);
  if (cleanTopic.length < 2) {
    throw new Error("Judul halaman Wiki terlalu pendek.");
  }

  const wibDate = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

  if (params.action === "SAVE_MARKDOWN" && params.markdown && params.markdown.trim().length >= 12) {
    const rawMd = params.markdown.replace(PHONE_SCRUB_LOCAL_RE, "").trim();
    const chosenCluster: WikiClusterId =
      params.cluster && CLUSTER_META[params.cluster]
        ? params.cluster
        : mapCategoryToCluster("TECH_RESEARCH", cleanTopic, rawMd);
    const extractedLinks = extractExplicitWikilinks(rawMd);
    const plainLines = rawMd
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => !l.startsWith("#") && !l.startsWith("---") && l.length >= 14)
      .map((l) => l.replace(/^[-*]\s*/, "").trim());
    const baseBodySum = plainLines.slice(0, 3).join(" ").slice(0, 260) || cleanTopic;
    const linksTail =
      extractedLinks.length > 0 && !extractedLinks.every((lnk) => baseBodySum.toLowerCase().includes(lnk.toLowerCase()))
        ? ` (Terhubung dengan: ${extractedLinks.map((x) => `[[${x}]]`).join(", ")})`
        : "";
    const summary = `${baseBodySum}${linksTail}`.slice(0, 340);
    const storedTitle = `${qaPrefix}${cleanTopic}`;
    const storedSum = `${qaPrefix}${summary}`;
    const slug = slugifyWiki(cleanTopic);
    const vecStr = await embed1024Str150(env, `${cleanTopic}. ${summary}. ${rawMd.slice(0, 900)}`);

    const sd = {
      wiki_page: true,
      wiki_title: cleanTopic,
      wiki_cluster: chosenCluster,
      wiki_tags: Array.isArray(params.tags) && params.tags.length > 0 ? params.tags : [CLUSTER_META[chosenCluster].tag],
      wiki_markdown: rawMd,
      related_topics: extractedLinks,
      topic_key: `wiki_${slug.replace(/-/g, "_")}`,
      topic_slug: slug,
      wib_date: wibDate,
      version: "1.8.2",
    };

    if (params.vault_id) {
      await sbUpdate142(env, "vault_items", `id=eq.${encodeURIComponent(params.vault_id)}`, {
        title: storedTitle,
        distilled_summary: storedSum,
        structured_data: sd,
        ...(vecStr ? { embedding: vecStr } : {}),
        is_active: true,
      });
      return { ok: true, vault_id: params.vault_id, title: cleanTopic, cluster: chosenCluster, summary, markdown: rawMd };
    }

    const traceId = hasQa ? `wiki_qa_${Date.now()}_${slug.slice(0, 18)}` : `wiki_${slug}`;
    const ins = await sbInsert142<{ id: string }>(
      env,
      "vault_items",
      {
        trace_id: traceId,
        entity_id: null,
        source_type: "text",
        category: chosenCluster === "IDE_STRATEGI" ? "IDEA_SPARK" : "TECH_RESEARCH",
        title: storedTitle,
        distilled_summary: storedSum,
        structured_data: sd,
        deliverable_manifest: [],
        r2_source_key: null,
        content_hash: await sha256Hex142(`WIKI180:${traceId}:${rawMd.slice(0, 200)}`),
        is_active: true,
        embedding_version: "bge-m3-v1",
        ...(vecStr ? { embedding: vecStr } : {}),
      },
      "trace_id"
    );
    return { ok: true, vault_id: ins?.[0]?.id || null, title: cleanTopic, cluster: chosenCluster, summary, markdown: rawMd };
  }

  // action === "COMPILE_TOPIC": AI Karpathy LLM Wiki Page Compiler!
  const existingGraph = await buildKarpathyWikiGraph180(env, hasQa);
  const existingTitles = existingGraph.nodes.map((n) => n.title).slice(0, 28);

  const sysPrompt =
    "Kamu penyusun catatan Second Brain (Karpathy Wiki) berbahasa Indonesia alami untuk brankas ilmu pribadi Gayuh. " +
    "Tulis 1 halaman Markdown yang jernih, langsung pada daging ilmunya, memakai subjudul yang luwes sesuai topiknya (jangan kaku seperti makalah template, hindari klise 'Bukan sekadar X melainkan Y' atau 'Penting untuk dicatat'), dan selipkan minimal 2 tautan [[Judul Halaman]] secara alami di dalam kalimat. " +
    "Kembalikan HANYA 1 objek JSON valid tanpa teks pengantar:\n" +
    '{"title":"Judul Bersih <=65 Karakter","cluster":"ILMU_TEKNIS|PROYEK_ARSITEKTUR|PROFIL_RUTINITAS|FISIOLOGI_KESEHATAN|IDE_STRATEGI","tags":["tag1","tag2","tag3"],"summary":"1-2 kalimat ringkas bahasa manusia sehari-hari","markdown":"# Judul\\n\\n...isi catatan..."}\n' +
    "DILARANG menyebut merek smartphone.";

  const userPrompt =
    `TOPIK YANG HARUS DIKOMPILASI: ${cleanTopic}\n` +
    (params.context_notes ? `CATATAN TAMBAHAN: ${params.context_notes}\n` : "") +
    `DAFTAR HALAMAN WIKI YANG SUDAH ADA DI BRANKAS (gunakan [[Judul Persis]] bila relevan, dan boleh menambah 1-2 [[Konsep Baru]]):\n` +
    existingTitles.map((t) => `- [[${t}]]`).join("\n");

  // $0 Cloudflare Workers AI Llama 3.3 70B FIRST for Karpathy Wiki Compilation (0 Anthropic background drain!)
  let parsed: any = null;
  if (env.AI) {
    const aiRes: any = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
      messages: [
        { role: "system", content: sysPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: 900,
      temperature: 0.2,
    }).catch(() => null);
    const rawTxt = String(aiRes?.response ?? aiRes?.choices?.[0]?.message?.content ?? "");
    const m = rawTxt.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        parsed = JSON.parse(m[0]);
      } catch {}
    }
  }

  if (!parsed?.markdown) {
    const candidates = await getActiveCandidates142(env);
    const lunaFallback = candidates.find((c) => c.model_id === "gpt-6-luna");
    if (lunaFallback) {
      const res = await callOneModel142(lunaFallback, sysPrompt, "", userPrompt, 900).catch(() => null);
      if (res?.text) {
        const m = res.text.match(/\{[\s\S]*\}/);
        if (m) {
          try {
            parsed = JSON.parse(m[0]);
          } catch {}
        }
      }
    }
  }

  const finalTitle = sanitizeObsidianTitle(parsed?.title || cleanTopic) || cleanTopic;
  const finalCluster: WikiClusterId =
    parsed?.cluster && CLUSTER_META[parsed.cluster as WikiClusterId]
      ? (parsed.cluster as WikiClusterId)
      : mapCategoryToCluster("TECH_RESEARCH", finalTitle, params.context_notes || "");
  const anchorFallback = existingTitles[0] || "Ekosistem Sovereign AI dan Second Brain";
  const finalMd = String(
    parsed?.markdown ||
      `# ${finalTitle}\n\n## Intisari Konsep\n${params.context_notes || finalTitle}\n\n## Keterkaitan Konstelasi\n- Terhubung dengan [[${anchorFallback}]]`
  )
    .replace(PHONE_SCRUB_LOCAL_RE, "")
    .trim();
  const finalSummary = String(parsed?.summary || finalMd.split(/\r?\n/).find((l: string) => l.length > 25 && !l.startsWith("#")) || finalTitle)
    .replace(PHONE_SCRUB_LOCAL_RE, "")
    .trim()
    .slice(0, 240);
  const finalTags: string[] = Array.isArray(parsed?.tags) ? parsed.tags.map((t: any) => String(t)) : [CLUSTER_META[finalCluster].tag];

  return compileOrSaveWikiPage180(env, {
    action: "SAVE_MARKDOWN",
    vault_id: params.vault_id,
    topic_or_title: `${qaPrefix}${finalTitle}`,
    markdown: finalMd,
    cluster: finalCluster,
    tags: finalTags,
  });
}
