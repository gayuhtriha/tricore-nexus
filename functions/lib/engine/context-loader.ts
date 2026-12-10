import { rerankDynamicMemoriesBge180 } from "../native-tools-v180";
import {
  canonicalizeTopicKey150,
  classifyDomain150,
  isQaProbeText160,
  stripAttachmentsAndHints150,
  type RuntimeCandidate,
  type SpecialistId,
  type V142Env,
} from "./core-types-crypto";
import { embed1024Str150, sbRpc142, sbSelect142 } from "./supabase-embed";
import { PHONE_TOKEN_SCRUB_RE, getActiveCandidates142 } from "./wallet-and-router";
import { ID_DAYS_170 } from "./biolab-narrative";
import { distillBio150, parseHabitMeta150 } from "./biolab-distiller";
import { dedupDynamicLinesSimHash190 } from "./toon-and-compactor";
import {
  dereferenceHistoricalR2Key200,
  detectPeakWorkloadWindowWib200,
  expandOneHopWikiNeighbors200,
} from "./calendar-and-graph-rag";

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
  activeCampaigns: string[];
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

  const peakCal = detectPeakWorkloadWindowWib200(nowMs);
  const wibNow = new Date(nowMs + 7 * 3600_000);
  const dow = wibNow.getUTCDay();
  const isTuesdayTennisDay = dow === 2;
  const workScheduleToday =
    dow >= 1 && dow <= 5
      ? `${ID_DAYS_170[dow]} (Jam Kerja Desain Kantor 08.00–16.00 WIB · Rem Ngoprek Malam 21.30–22.00 WIB)`
      : dow === 6
      ? "Sabtu (Jam Kerja Pendek 08.00–14.00 WIB)"
      : "Minggu (Libur Kerja · Pemulihan & Eksplorasi Proyek)";

  const isUnfitTrend =
    readinessToday < 55 ||
    (avgSleep3d !== null && avgSleep3d < 5.2) ||
    (sleepDebt7d !== null && sleepDebt7d >= 10) ||
    (hrvToday !== null && hrvMedian !== null && hrvToday < hrvMedian * 0.88);

  let trendCode: HolisticTrendCoach170["trendCode"] = "TREN_MODERAT_TERKENDALI";
  let trendBadge = "Stabil Moderat";
  if (isUnfitTrend) {
    trendCode = "TREN_KURANG_FIT_UTANG_TIDUR";
    trendBadge = `Waspada Kurang Fit (rata-rata tidur 3H ${avgSleep3d ?? todaySleep ?? "-"} jam${sleepDebt7d ? `, utang 7H ${sleepDebt7d} jam` : ""})`;
  } else if (readinessToday >= 70 && (avgSleep3d === null || avgSleep3d >= 6.0)) {
    trendCode = "TREN_FIT_PRIMA";
    trendBadge = "Bugar Prima (Siap Fokus & Olahraga)";
  }

  const focusWindowRecommendation = isUnfitTrend
    ? dow === 0
      ? "Minggu libur kantor: santai dulu pagi ini buat bayar utang tidur; ngulik proyek AI/aplikasinya geser ke siang atau sore secukupnya."
      : "Pagi–Siang di kantor (08:00–11:30 WIB): garap desain utama yang paling butuh ketelitian pagi ini selagi mata segar, siang–sore tinggal merampungkan pekerjaan berjalan."
    : dow === 0
    ? "Minggu libur kantor: badan segar buat santai pagi lalu eksplorasi proyek AI/aplikasi lebih leluasa atau lari sore."
    : "Pagi–Siang di kantor (08:00–12:00 WIB): badan stabil buat fokus pekerjaan utama desain sebelum siang–sore merampungkan sisa tugas.";

  const afternoonStrategy = isUnfitTrend
    ? `Siang–Malam: istirahat siang cek proyek sebentar saja, pulang naik motor santai (10–25 mnt), malam ini rem ngoprek maksimal 21:30 WIB dan tidur sekitar ${targetTidurWib} WIB (kopi terakhir ${batasKopiWib} WIB).`
    : `Siang–Malam: selesaikan sisa kerjaan kantor sampai sore, lanjut olahraga sore (lari 2–3x/mgg atau tenis Selasa malam) atau garap proyek malam dengan rem berhenti 21:30–22:00 WIB (kopi terakhir ${batasKopiWib} WIB, target tidur ${targetTidurWib} WIB).`;

  const recentTopics: string[] = [];
  for (const n of recentNotes) {
    const t = String(n?.title || "").replace(/^Memori\s+(?:Episodik|Global)[^:]*:\s*/i, "").trim();
    if (t && !t.includes("[object Object]") && !isQaProbeText160(t) && !/Fisiologi Harian/i.test(t) && recentTopics.length < 4) {
      if (!recentTopics.includes(t)) recentTopics.push(t);
    }
  }

  const compactPromptBlock = [
    `[DENYUT KORELASI HOLISTIK HARI INI (FISIOLOGI × JADWAL DESAIN × KALENDER KAMPANYE)]:`,
    `- Status & Tren Multi-Hari (${metricDate}): Kesiapan ${readinessToday}/100 (Zona ${zonaToday}) · Status Tren: ${trendBadge} · HRV ${hrvToday ?? "-"} ms (median ${hrvMedian ?? "-"} ms) · RHR ${rhrToday ?? "-"} bpm.`,
    `- Jadwal Hari Ini & Batas Sirkadian: ${workScheduleToday} · Batas Kopi Terakhir ${batasKopiWib} WIB · Target Tidur ${targetTidurWib} WIB${isTuesdayTennisDay ? " · Hari Tenis Selasa (jaga beban aman agar tidur tidak <5 jam)" : ""}.`,
    peakCal.promptNotice,
    `- Panduan Kerja & Proyek Hari Ini: ${focusWindowRecommendation} ${afternoonStrategy}`,
    recentTopics.length > 0 ? `- Konteks Diskusi Aktif Terakhir: ${recentTopics.join(" | ")}` : "",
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
    activeCampaigns: peakCal.activeCampaigns,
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
  hasClientHistory: boolean,
  explicitR2Key?: string | null
): Promise<{
  candidates: RuntimeCandidate[];
  memoryText: string;
  staticMemoryText: string;
  dynamicMemoryText: string;
  bioText: string;
  lastStickyModel: SpecialistId | null;
  lastStickyAgeMs: number | null;
  dereferencedR2Key: string | null;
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
      dereferencedR2Key: null,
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
      sbSelect142<{ title: string; distilled_summary: string; structured_data: any; r2_source_key?: string | null; created_at: string; category?: string }>(
        env,
        "vault_items",
        "select=category,title,distilled_summary,structured_data,r2_source_key,created_at&is_active=eq.true&category=neq.BIOLAB_REPORT&order=created_at.desc&limit=32"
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
          /\b(oktober|november|desember|2026-\d{2}-\d{2}|tenis|lari|motor|komuter|tebing\s*tidur|kurang\s*fit|minggu\s*lalu|korelasi|fisiologi\s*harian)\b/i.test(cleanQueryForRouting)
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
            ? sbSelect142<{ title: string; distilled_summary: string; structured_data: any; r2_source_key?: string | null }>(
                env,
                "vault_items",
                `select=title,distilled_summary,structured_data,r2_source_key&is_active=eq.true&category=neq.BIOLAB_REPORT&${kwOrFilter}&order=created_at.desc&limit=6`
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
  const rpcMemories: Array<any> = Array.isArray(unifiedRpc?.memories) ? unifiedRpc.memories : [];
  for (const n of rpcMemories) {
    const s = String(n.distilled_summary || "").replace(PHONE_TOKEN_SCRUB_RE, "").trim();
    if (!s || (!promptIsQa && (isQaProbeText160(n.title) || isQaProbeText160(s))) || seenKeys.has(s.toLowerCase())) continue;
    seenKeys.add(s.toLowerCase());
    const sim = typeof n.similarity === "number" ? ` (kemiripan ${(n.similarity * 100).toFixed(0)}%)` : "";
    dynamicLines.push(`- ${n.title}${sim}: ${s}`);
  }

  // Hybrid Vector + 1-Hop Wiki Graph Traversal before SimHash dedup & BGE Cross-Encoder Reranker
  const oneHopLines = expandOneHopWikiNeighbors200(rpcMemories, notes, seenKeys, 4);
  dynamicLines.push(...oneHopLines);

  // Automatic Peak Campaign Calendar Notice on non-bio work/planning turns too
  const peakCal = detectPeakWorkloadWindowWib200();
  if (peakCal.isPeakWindow && !needBio && /\b(kerja|kantor|desain|jadwal|sibuk|lembur|deadline|kampanye|rencana|hari\s+ini|minggu\s+ini)\b/i.test(cleanQueryForRouting)) {
    dynamicLines.push(`- ${peakCal.promptNotice}`);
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

  const dedupedDynamicLines = dedupDynamicLinesSimHash190(dynamicLines, 18, 6);
  const rerankedDynamicLines =
    dedupedDynamicLines.length > 3 ? await rerankDynamicMemoriesBge180(env, prompt, dedupedDynamicLines) : dedupedDynamicLines;

  const dynamicMemoryText = [
    rerankedDynamicLines.length ? `Konteks Semantik & Graf 1-Hop Pertanyaan Ini ( Terurut BGE Neural Reranker ):\n${rerankedDynamicLines.join("\n")}` : "",
    recentCrossSurfaceBlock,
  ]
    .filter(Boolean)
    .join("\n\n");

  const holisticCoach = computeHolisticTrendAndWorkCoach170(kvState, kvHistSeries, notes);
  const rawBio = needBio ? distillBio150(kvState, fullStr, kvHistSeries) : "";
  const bioText = [holisticCoach?.compactPromptBlock || "", rawBio].filter(Boolean).join("\n\n");
  const memoryText = [staticMemoryText, dynamicMemoryText].filter(Boolean).join("\n\n");
  const dereferencedR2Key = dereferenceHistoricalR2Key200(prompt, explicitR2Key, [...rpcMemories, ...notes]);

  return {
    candidates,
    memoryText,
    staticMemoryText,
    dynamicMemoryText,
    bioText,
    lastStickyModel,
    lastStickyAgeMs,
    dereferencedR2Key,
  };
}
