import { GAYUH_WORK_LIFE_CANON_HABITS_182 } from "./humanizer-id-v182";
import {
  embed1024Str150,
  embedBatch1024Strings170,
  sbInsert142,
  sbSelect142,
  sbUpdate142,
  sha256Hex142,
  type V142Env,
} from "./synapse-v142-engine";

export interface ClassifiedBiolabIngestSummary182 {
  sport_sessions_vectorized: number;
  wiki_taxonomy_pages_upserted: number;
  canonical_habits_upserted: number;
  vo2max_latest: number | null;
  sri_14h: number | null;
  social_jetlag_min: number | null;
  modules_ingested_count: number;
}

export async function upsertCanonicalHabit182(
  env: V142Env,
  domainScope: string,
  topicKey: string,
  cleanStatement: string
): Promise<boolean> {
  try {
    const existing = await sbSelect142<{ id: string; rule_statement: string }>(
      env,
      "user_habits",
      `select=id,rule_statement&active=eq.true&rule_statement=ilike.*${encodeURIComponent(`[topik:${topicKey}]`)}*&limit=5`
    ).catch(() => []);

    const fullStmt = `[PINNED] [topik:${topicKey}] [v3] ${cleanStatement.trim()}`;
    if (existing.length > 0 && existing[0]?.id) {
      await sbUpdate142(env, "user_habits", `id=eq.${existing[0].id}`, {
        domain_scope: domainScope,
        rule_statement: fullStmt,
        confidence: 0.99,
        active: true,
        updated_at: new Date().toISOString(),
      });
      for (const dup of existing.slice(1)) {
        await sbUpdate142(env, "user_habits", `id=eq.${dup.id}`, { active: false }).catch(() => {});
      }
      return true;
    }

    await sbInsert142(env, "user_habits", {
      domain_scope: domainScope,
      rule_statement: fullStmt,
      confidence: 0.99,
      active: true,
    });
    return true;
  } catch {
    return false;
  }
}

async function upsertWikiTaxonomyNode182(
  env: V142Env,
  opts: {
    traceId: string;
    taxonomy: string;
    title: string;
    summary: string;
    markdown: string;
    tags: string[];
    relatedTopics: string[];
    extraStructured?: Record<string, unknown>;
  }
): Promise<boolean> {
  try {
    const vecStr = await embed1024Str150(env, `${opts.title}. ${opts.summary}\n${opts.markdown.slice(0, 3200)}`);
    if (!vecStr) return false;
    const cHash = await sha256Hex142(`WIKITAX182:${opts.traceId}`);
    await sbInsert142(
      env,
      "vault_items",
      {
        trace_id: opts.traceId,
        entity_id: null,
        source_type: "webhook",
        category: "PERSONAL_NOTE",
        title: opts.title,
        distilled_summary: opts.summary.slice(0, 1800),
        structured_data: {
          wiki_page: true,
          wiki_title: opts.title,
          wiki_cluster: "FISIOLOGI_KESEHATAN",
          wiki_tags: opts.tags,
          wiki_markdown: opts.markdown,
          related_topics: opts.relatedTopics,
          memory_taxonomy: opts.taxonomy,
          auto_biolab_taxonomy: true,
          version: "1.8.2",
          ...(opts.extraStructured || {}),
        },
        deliverable_manifest: [],
        r2_source_key: "biolab/state/garmin_fr965_telemetry.json",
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

export async function ingestClassifiedBiolabEcosystem182(
  env: V142Env,
  snap: Record<string, any>,
  sleepChrono: Record<string, any> | null,
  sportBio: Record<string, any> | null,
  fr965Tel: Record<string, any> | null
): Promise<ClassifiedBiolabIngestSummary182> {
  const fullSci = fr965Tel?.biolab_full_science || snap || {};
  const sessions: Array<Record<string, any>> = Array.isArray(sportBio?.sessions)
    ? sportBio!.sessions
    : Array.isArray(snap?.activities)
    ? snap.activities
    : [];

  // -------------------------------------------------------------------------
  // TAXONOMY 2: BIOLAB_SPORT_BIOMECHANICS (`sportvec_<activity_id>`)
  // -------------------------------------------------------------------------
  let sportVectorized = 0;
  const recentSportSessions = sessions.slice(-60);
  const SPORT_BATCH = 20;
  for (let i = 0; i < recentSportSessions.length; i += SPORT_BATCH) {
    const chunk = recentSportSessions.slice(i, i + SPORT_BATCH);
    const built = chunk
      .map((s) => {
        const aid = String(s.activity_id || s.id || "").trim();
        const dt = String(s.date || String(s.startLocal || "").slice(0, 10) || "").trim();
        if (!aid || !dt) return null;
        const tLabel = String(s.category_label || s.type || "Olahraga");
        const name = String(s.name || tLabel);
        const startWib = s.start_wib || (typeof s.startLocal === "string" && s.startLocal.length >= 16 ? s.startLocal.slice(11, 16) : null);
        const durMin = s.duration_min ?? (typeof s.durationSeconds === "number" ? Math.round((s.durationSeconds / 60) * 10) / 10 : null);
        const distKm = s.distance_km ?? (typeof s.distanceMeters === "number" && s.distanceMeters >= 50 ? Math.round((s.distanceMeters / 1000) * 100) / 100 : null);

        const parts: string[] = [
          `${name} (${tLabel}) pada ${dt}${startWib ? ` jam ${startWib} WIB` : ""}`,
        ];
        if (durMin != null) parts.push(`durasi ${durMin} menit`);
        if (distKm != null) parts.push(`jarak ${distKm} km`);
        if (s.pace_or_speed) parts.push(`pace ${s.pace_or_speed}`);
        if (s.avg_hr != null || s.max_hr != null) parts.push(`HR rata-rata ${s.avg_hr ?? "-"} bpm (puncak ${s.max_hr ?? "-"} bpm)`);
        if (s.hr_zones_pct && typeof s.hr_zones_pct === "object") {
          const zTxt = Object.entries(s.hr_zones_pct)
            .map(([zk, zv]) => `${zk} ${zv}%`)
            .join(", ");
          if (zTxt) parts.push(`zona detak [${zTxt}]${s.dominant_zone ? `, dominan ${s.dominant_zone}` : ""}`);
        }
        const loadBits: string[] = [];
        if (s.trimp_banister != null) loadBits.push(`TRIMP ${s.trimp_banister}`);
        if (s.garmin_training_load != null) loadBits.push(`Training Load Garmin ${s.garmin_training_load}`);
        if (s.aerobic_te != null) loadBits.push(`Aerobic TE ${s.aerobic_te}`);
        if (s.anaerobic_te != null) loadBits.push(`Anaerobic TE ${s.anaerobic_te}`);
        if (s.te_label) loadBits.push(`efek ${s.te_label}`);
        if (s.vo2max_session != null) loadBits.push(`VO2Max ${s.vo2max_session} ml/kg/mnt`);
        if (loadBits.length) parts.push(loadBits.join(", "));

        const bioBits: string[] = [];
        if (s.avg_power_w != null) bioBits.push(`Power ${s.avg_power_w} W${s.norm_power_w ? ` (NP ${s.norm_power_w} W, maks ${s.max_power_w ?? "-"} W)` : ""}`);
        if (s.avg_cadence_spm != null) bioBits.push(`Cadence ${s.avg_cadence_spm} spm`);
        if (s.gct_ms != null) bioBits.push(`GCT ${s.gct_ms} ms`);
        if (s.stride_cm != null) bioBits.push(`Langkah ${s.stride_cm} cm`);
        if (s.vertical_osc_cm != null) bioBits.push(`Osilasi vertikal ${s.vertical_osc_cm} cm`);
        if (s.vertical_ratio_pct != null) bioBits.push(`Rasio vertikal ${s.vertical_ratio_pct}%`);
        if (s.elevation_gain_m != null) bioBits.push(`Naik elevasi +${s.elevation_gain_m} m`);
        if (s.efficiency_factor_ef != null) bioBits.push(`EF ${Math.round(Number(s.efficiency_factor_ef) * 100) / 100}`);
        if (s.aerobic_decoupling_pct != null) bioBits.push(`Decoupling ${Math.round(Number(s.aerobic_decoupling_pct) * 10) / 10}%`);
        if (s.sweat_loss_ml != null) bioBits.push(`Keringat ~${s.sweat_loss_ml} ml`);
        if (bioBits.length) parts.push(`Biomekanika: ${bioBits.join(", ")}`);

        if (s.intensity_vs_habit) parts.push(`intensitas ${s.intensity_vs_habit} dibanding biasanya`);
        if (s.distance_spike_label) parts.push(`catatan jarak 30H: ${s.distance_spike_label}`);
        if (s.next_night_sleep_h != null || s.next_night_hrv_ms != null) {
          parts.push(`malam sesudahnya tidur ${s.next_night_sleep_h ?? "-"} jam dengan HRV ${s.next_night_hrv_ms ?? "-"} ms`);
        }

        const title = `${name} (${dt}${distKm ? ` · ${distKm} km` : durMin ? ` · ${durMin} mnt` : ""})`.slice(0, 138);
        const summary = parts.join(" · ") + ".";
        return { aid, dt, title, summary, raw: s };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (!built.length) continue;
    const vecs = await embedBatch1024Strings170(
      env,
      built.map((b) => `${b.title}. ${b.summary}`)
    );
    const rowsToUpsert: Array<Record<string, unknown>> = [];
    for (let k = 0; k < built.length; k++) {
      const vec = vecs[k];
      if (!vec) continue;
      const b = built[k]!;
      rowsToUpsert.push({
        trace_id: `sportvec_${b.aid}`,
        entity_id: null,
        source_type: "webhook",
        category: "TECHNICAL_LOG",
        title: b.title,
        distilled_summary: b.summary,
        structured_data: {
          memory_taxonomy: "BIOLAB_SPORT_BIOMECHANICS",
          activity_id: b.aid,
          metric_date: b.dt,
          ...b.raw,
          version: "1.8.2",
        },
        deliverable_manifest: [],
        r2_source_key: "biolab/state/sport_biomechanics.json",
        content_hash: await sha256Hex142(`SPORTVEC182:${b.aid}`),
        is_active: true,
        embedding_version: "bge-m3-v1",
        embedding: vec,
      });
    }
    if (rowsToUpsert.length > 0) {
      await sbInsert142(env, "vault_items", rowsToUpsert, "trace_id").catch(() => {});
      sportVectorized += rowsToUpsert.length;
    }
  }

  // -------------------------------------------------------------------------
  // EXTRACT ALL 29 BIOLAB MODULES + FR965 PERFORMANCE TELEMETRY
  // -------------------------------------------------------------------------
  const vo2LatestObj = fr965Tel?.vo2max_latest_from_activities || null;
  const vo2Hist: Array<{ date: string; vo2max: number }> = Array.isArray(fr965Tel?.vo2max_history) ? fr965Tel!.vo2max_history : [];
  const frLive = fr965Tel?.fr965_live_endpoints || {};
  const vo2Val: number | null =
    vo2LatestObj?.vo2max ??
    frLive?.max_metrics_vo2?.[0]?.generic?.vo2MaxPreciseValue ??
    frLive?.max_metrics_vo2?.generic?.vo2MaxPreciseValue ??
    null;
  const fitnessAge = frLive?.fitness_age?.fitnessAge ?? null;
  const garminTr = Array.isArray(frLive?.training_readiness) ? frLive.training_readiness[0] : frLive?.training_readiness;
  const garminTrScore = garminTr?.score ?? null;
  const garminRecoveryHrs = garminTr?.recoveryTime ? Math.round(Number(garminTr.recoveryTime) / 60) : null;
  const garminTs = frLive?.training_status?.mostRecentTrainingStatus?.latestTrainingStatusData || null;
  const racePred = fr965Tel?.race_predictions_formatted || null;
  const endurScore = frLive?.endurance_score?.overallScore ?? null;
  const hillScore = frLive?.hill_score?.overallScore ?? null;
  const ltSpeed = frLive?.lactate_threshold?.speed_and_heart_rate?.heartRate ?? null;

  const beb = fullSci?.bebanLatihan || snap?.bebanLatihan || {};
  const lari = fullSci?.kecerdasanLari || snap?.kecerdasanLari || {};
  const inter = fullSci?.kecerdasanIntermiten || snap?.kecerdasanIntermiten || {};
  const termal = fullSci?.efisiensiTermalAqi || snap?.efisiensiTermalAqi || {};
  const psnr = fullSci?.physicalStrainNeuralRecovery || snap?.physicalStrainNeuralRecovery || {};
  const mono = fullSci?.kerataanMinggu || snap?.kerataanMinggu || {};
  const sp7 = fullSci?.sportsSummary7d || snap?.sportsSummary7d || {};
  const rekorList: Array<Record<string, any>> = Array.isArray(fullSci?.allTimeRecords)
    ? fullSci.allTimeRecords
    : Array.isArray(snap?.layers?.allTimeRecords)
    ? snap.layers.allTimeRecords
    : [];

  const sirk = fullSci?.keteraturanSirkadian || snap?.keteraturanSirkadian || {};
  const hrMalam = fullSci?.hrMalam || snap?.hrMalam || {};
  const tid = fullSci?.pelatihTidur || snap?.pelatihTidur || {};
  const hspan = fullSci?.healthspan || snap?.healthspan || {};
  const sres = fullSci?.stresResiliensi || snap?.stresResiliensi || {};
  const f1 = fullSci?.fiturGelombang1 || snap?.fiturGelombang1 || {};

  const polaW = Array.isArray(fullSci?.polaWawasan?.pola) ? fullSci.polaWawasan.pola : Array.isArray(snap?.polaWawasan?.pola) ? snap.polaWawasan.pola : [];
  const polaP = Array.isArray(fullSci?.penghubungKejadian?.pola) ? fullSci.penghubungKejadian.pola : Array.isArray(snap?.penghubungKejadian?.pola) ? snap.penghubungKejadian.pola : [];
  const radar = fullSci?.radarAnomali || snap?.radarAnomali || {};
  const over = fullSci?.detektorOverreaching || snap?.detektorOverreaching || {};
  const sim = fullSci?.simulatorKeputusan || snap?.simulatorKeputusan || {};
  const adapt = fullSci?.rencanaAdaptif || snap?.rencanaAdaptif || {};
  const brief = fullSci?.briefMalam || snap?.briefMalam || {};
  const n1 = fullSci?.eksperimenMandiri || snap?.eksperimenMandiri || {};
  const mcu = fullSci?.trajektoriKlinisMcu || snap?.trajektoriKlinisMcu || {};

  const runSessions = sessions.filter((s) => String(s.type || "").includes("run"));
  const medOf = (arr: number[]) => {
    if (!arr.length) return null;
    const s = [...arr].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return Math.round(((s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2)) * 10) / 10;
  };
  const medRunPower = medOf(runSessions.map((s) => Number(s.avg_power_w)).filter((n) => Number.isFinite(n) && n > 50));
  const medRunCad = medOf(runSessions.map((s) => Number(s.avg_cadence_spm)).filter((n) => Number.isFinite(n) && n > 100));
  const medRunGct = medOf(runSessions.map((s) => Number(s.gct_ms)).filter((n) => Number.isFinite(n) && n > 120));
  const medRunStride = medOf(runSessions.map((s) => Number(s.stride_cm)).filter((n) => Number.isFinite(n) && n > 40));
  const medRunEf = medOf(runSessions.map((s) => Number(s.efficiency_factor_ef)).filter((n) => Number.isFinite(n) && n > 0.4));
  const medRunDec = medOf(runSessions.map((s) => Number(s.aerobic_decoupling_pct)).filter((n) => Number.isFinite(n)));

  let wikiUpserted = 0;
  let habitsUpserted = 0;

  // Lock Gayuh's real-life work, commute, side-project & sport schedule into PINNED canonical habits!
  for (const wh of GAYUH_WORK_LIFE_CANON_HABITS_182) {
    if (await upsertCanonicalHabit182(env, wh.scope, wh.topicKey, wh.statement)) {
      habitsUpserted++;
    }
  }

  // -------------------------------------------------------------------------
  // TAXONOMY 3: BIOLAB_ATHLETIC_BENCHMARK (Wiki + Canonical Habit)
  // -------------------------------------------------------------------------
  const riegel10k = lari?.prediksiRiegel10km?.perkiraanMenit
    ? `${lari.prediksiRiegel10km.perkiraanMenit} menit (dari sesi ${lari.prediksiRiegel10km.dasarJarakM ?? "-"} m tanggal ${lari.prediksiRiegel10km.dasarTanggal ?? "-"})`
    : "menunggu sesi lari 4,5–5,5 km dalam 28 hari terakhir";

  const athleticMd = [
    "# Profil Performa Atletik dan Biomekanika FR965",
    "",
    "Catatan kapasitas aerobik, biomekanika lari sore, pola tenis Selasa malam dari **Garmin Forerunner 965**, beban latihan Banister PMC, dan rekor pribadi sepanjang waktu.",
    "",
    "## Kapasitas Aerobik, VO2 Max & Estimasi Waktu Lomba",
    `- **VO2 Max FR965**: **${vo2Val ?? "-"} ml/kg/mnt**${vo2LatestObj?.date ? ` (sesi ${vo2LatestObj.date}, ${vo2Hist.length} titik rekaman)` : ""}${fitnessAge != null ? ` · Fitness Age **${fitnessAge} tahun**` : ""}`,
    `- **Estimasi 10K Riegel (BioLab)**: **${riegel10k}**`,
    ...(racePred
      ? [`- **Estimasi Lomba Garmin**: 5K **${racePred["5k"] || "-"}** · 10K **${racePred["10k"] || "-"}** · Half Marathon **${racePred.half_marathon || "-"}** · Marathon **${racePred.marathon || "-"}**`]
      : []),
    ...(garminTrScore != null || endurScore != null || hillScore != null || ltSpeed != null
      ? [`- **Metrik Jam FR965**: Training Readiness **${garminTrScore ?? "-"}/100**${garminRecoveryHrs != null ? ` (butuh pulih ~${garminRecoveryHrs} jam)` : ""}${ltSpeed != null ? ` · HR Ambang Laktat **${ltSpeed} bpm**` : ""}${endurScore != null ? ` · Endurance Score **${endurScore}**` : ""}${hillScore != null ? ` · Hill Score **${hillScore}**` : ""}`]
      : []),
    "",
    "## Biomekanika Lari & Pola Tenis Malam",
    `- **Nilai Tengah Biomekanika Lari (${runSessions.length} sesi)**: Power **${medRunPower ?? "-"} W** · Cadence **${medRunCad ?? "-"} spm** · Ground Contact Time **${medRunGct ?? "-"} ms** · Langkah **${medRunStride ?? "-"} cm** · Efficiency Factor **${medRunEf ?? "-"}** · Decoupling **${medRunDec ?? "-"}%**`,
    `- **Pola Tenis Malam (FP-02)**: Waktu pendinginan saraf otonom sekitar **${inter?.data?.sesiTerakhir?.lagPendinginanJam ?? inter?.data?.ringkasanJendela?.medianLagPendinginanJam ?? "-"} jam**, lonjakan detak sesi terakhir **${inter?.data?.sesiTerakhir?.lonjakanEpisode ?? "-"} kali** di atas ${inter?.data?.sesiTerakhir?.ambangLonjakanBpm ?? 165.8} bpm, penurunan detak 60 detik (HRR) **${inter?.data?.sesiTerakhir?.hrr?.hrr60DetikBpm ?? "-"} bpm**`,
    `- **Cuaca & Suhu Latihan Purwokerto (FP-03)**: ${termal?.ringkasan1Baris || `Heat Index sesi luar ruang terakhir ${termal?.data?.sesiTerakhir?.heatIndexC ?? "-"}°C (suhu ${termal?.data?.sesiTerakhir?.cuaca?.suhuC ?? "-"}°C, kelembapan ${termal?.data?.sesiTerakhir?.cuaca?.kelembapanPersen ?? "-"}%)`}`,
    "",
    "## Beban Latihan Mingguan & Pemulihan",
    `- **Beban Latihan PMC**: Kebugaran dasar (CTL) **${beb?.ctl ?? "-"}** · Kelelahan 7 hari (ATL) **${beb?.atl ?? "-"}** · Cadangan segar (TSB) **${beb?.tsb ?? "-"}** · Rasio beban ACWR **${beb?.acwr ?? "-"}** (${beb?.acwrLabel || "aman"})`,
    `- **Posisi Beban vs Pemulihan 7 Hari**: Kuadran **${psnr?.kuadran || psnr?.labelKuadran || "-"}** · Aktivitas 7 hari terakhir: **${sp7?.jumlahSesi ?? "-"} sesi** (${sp7?.totalMenit ?? "-"} menit) · Variasi beban mingguan (Monotony) **${mono?.kerataan ?? mono?.nilai ?? "-"}**`,
    "",
    "## Rekor Pribadi Tercatat",
    ...(rekorList.length > 0
      ? rekorList.map((rk) => `- **${rk.label}**: **${rk.value} ${rk.unit || ""}** (\`${rk.date}\`)`)
      : ["- Menunggu tanggal berstatus final."]),
    "",
    "Berkaitan langsung dengan [[Tren Fisiologi dan Pemulihan Tidur]], [[Arsitektur Tidur dan Tebing Sirkadian]], dan [[Pola Korelasi Fisiologi Terbukti]].",
  ].join("\n");

  const athSummary = `Performa Garmin FR965 (${sessions.length} sesi olahraga): VO2Max ${vo2Val ?? "-"} ml/kg/mnt, estimasi 10K Riegel ${lari?.prediksiRiegel10km?.perkiraanMenit ?? "-"} menit, median lari Power ${medRunPower ?? "-"} W / GCT ${medRunGct ?? "-"} ms / Cadence ${medRunCad ?? "-"} spm / EF ${medRunEf ?? "-"}, jeda pendinginan tenis ${inter?.data?.sesiTerakhir?.lagPendinginanJam ?? "-"} jam, beban CTL ${beb?.ctl ?? "-"} / ATL ${beb?.atl ?? "-"} / TSB ${beb?.tsb ?? "-"} / ACWR ${beb?.acwr ?? "-"}.`;

  if (
    await upsertWikiTaxonomyNode182(env, {
      traceId: "wiki_profil_performa_atletik_fr965",
      taxonomy: "BIOLAB_ATHLETIC_BENCHMARK",
      title: "Profil Performa Atletik dan Biomekanika FR965",
      summary: athSummary,
      markdown: athleticMd,
      tags: ["vo2max", "biomekanika-lari", "tenis-selasa", "pmc-trimp", "fr965"],
      relatedTopics: [
        "Tren Fisiologi dan Pemulihan Tidur",
        "Arsitektur Tidur dan Tebing Sirkadian",
        "Pola Korelasi Fisiologi Terbukti",
      ],
      extraStructured: { vo2max: vo2Val, med_run_power_w: medRunPower, med_gct_ms: medRunGct, total_sport_sessions: sessions.length },
    })
  ) {
    wikiUpserted++;
  }
  if (await upsertCanonicalHabit182(env, "BIOLAB", "profil_performa_atletik_garmin", athSummary)) {
    habitsUpserted++;
  }

  // -------------------------------------------------------------------------
  // TAXONOMY 4: BIOLAB_CIRCADIAN_CLIFF_PROFILE (Wiki + Canonical Habit)
  // -------------------------------------------------------------------------
  const medBed = sleepChrono?.median_bed_wib || "-";
  const medWake = sleepChrono?.median_wake_wib || "-";
  const medDeep = sleepChrono?.median_deep_min ?? "-";
  const medRem = sleepChrono?.median_rem_min ?? "-";
  const sri14 = sirk?.data?.sri14Hari ?? null;
  const sri28 = sirk?.data?.sri28Hari ?? null;
  const midSleep = sirk?.data?.titikTengahTidurTeks || tid?.midpoint?.jam || "-";
  const socJetlag = sirk?.data?.socialJetlagMenit ?? null;

  const slpCliffBins: Array<Record<string, any>> = Array.isArray(hspan?.petaTebingTidur?.kelompok)
    ? hspan.petaTebingTidur.kelompok
    : Array.isArray(hspan?.tebingTidur?.bins)
    ? hspan.tebingTidur.bins
    : Array.isArray(hspan?.tidur?.kelompok)
    ? hspan.tidur.kelompok
    : [];
  const cliffAmbang =
    hspan?.petaTebingTidur?.ambangTerdeteksi ||
    hspan?.tebingTidur?.ambang ||
    hspan?.tidur?.ambang ||
    null;

  const hrMalamTarget = hrMalam?.malamTarget || {};
  const f03 = f1?.f03HutangTidurPeluruhan || {};

  const circadianMd = [
    "# Arsitektur Tidur dan Tebing Sirkadian",
    "",
    "Rekap kebiasaan jam tidur-bangun WIB, pembagian fase Deep/REM, detak jantung malam, keteraturan sirkadian, serta batas durasi tidur di mana HRV besok paginya mulai turun drastis.",
    "",
    "## Kebiasaan Jam Tidur, Bangun & Fase Tidur (WIB)",
    `- **Median Jam Tidur (${sleepChrono?.days_with_sleep_window ?? "-"} malam tercatat)**: Mulai tidur **${medBed} WIB** sampai bangun **${medWake} WIB** (titik tengah tidur **${midSleep} WIB**)`,
    `- **Median Fase Tidur**: Deep **${medDeep} menit** · REM **${medRem} menit** · Skor keteraturan jam tidur 14 hari: **${tid?.konsistensi?.skor ?? "-"}/100** (geseran jam mulai ±${tid?.konsistensi?.sdMulaiMenit ?? "-"} mnt, bangun ±${tid?.konsistensi?.sdBangunMenit ?? "-"} mnt)`,
    `- **Indeks Sirkadian (FP-01)**: Status **${sirk?.status || "-"}** · SRI 14 Hari **${sri14 ?? "-"}** · SRI 28 Hari **${sri28 ?? "-"}** · Selisih jam tidur hari libur vs hari kerja (Social Jetlag) **${socJetlag ?? "-"} menit**`,
    `- **Detak Jantung Selama Tidur**: Nilai tengah malam terakhir **${hrMalamTarget?.medianBpm ?? "-"} bpm**, titik terendah 5 menit **${hrMalamTarget?.minimumBergulirBpm ?? "-"} bpm** · Titik terendah (HR Nadir) **${tid?.hrNadir?.bpm ?? "-"} bpm** jam **${tid?.hrNadir?.jam ?? "-"} WIB**`,
    `- **Utang Tidur Aktif**: Akumulasi 7 hari **${tid?.utang7Hari?.jam ?? "-"} jam** (rentang model peluruhan **${f03?.rentangHutangJam?.bawahJam ?? "-"}–${f03?.rentangHutangJam?.atasJam ?? "-"} jam**, kebutuhan tidur malam ini **${tid?.kebutuhanMalamIni?.totalJam ?? "-"} jam**, anjuran mulai tidur **${tid?.jamTidurTarget ?? "22:46"} WIB**)`,
    "",
    "## Peta Tebing Tidur Pribadi (Efek Durasi Tidur ke HRV Besok Pagi)",
    ...(slpCliffBins.length > 0
      ? slpCliffBins.map(
          (b: any) =>
            `- Tidur **${b.label || b.kunci}**: HRV besok pagi rata-rata **${b.medianHrvBerikut ?? b.hrvMedian ?? "-"} ms**, RHR **${b.medianRhrEsok ?? b.rhrMedian ?? "-"} bpm** (${b.n ?? b.jumlahPasangan ?? 0} malam)`
        )
      : ["- Kelompok durasi tidur dihitung otomatis dari riwayat harian."]),
    ...(cliffAmbang ? [`- **Batas Tebing Tidur**: ${typeof cliffAmbang === "string" ? cliffAmbang : JSON.stringify(cliffAmbang)}`] : []),
    "",
    "## Beban Harian Jam Kantor vs Malam",
    `- **Sumber Beban Hari Ini**: **${sres?.hariTarget?.kelas || sres?.klasifikasiHariIni || "-"}** — membedakan kelelahan sehabis olahraga dari beban duduk/pikiran di jam kerja kantor (08:00–16:00 WIB), terhubung dengan [[Jadwal Kerja dan Jendela Fokus Pagi]] dan [[Pola Sensor Jam dan Kebiasaan Off-Wrist]].`,
  ].join("\n");

  const circSummary = `Kebiasaan tidur Garmin: median mulai tidur ${medBed} WIB sampai bangun ${medWake} WIB (titik tengah ${midSleep} WIB), Deep ${medDeep} mnt & REM ${medRem} mnt, SRI 14H ${sri14 ?? "-"}, social jetlag ${socJetlag ?? "-"} mnt, konsistensi 14H ${tid?.konsistensi?.skor ?? "-"}/100, utang tidur 7H ${tid?.utang7Hari?.jam ?? "-"} jam.`;

  if (
    await upsertWikiTaxonomyNode182(env, {
      traceId: "wiki_arsitektur_tidur_dan_sirkadian",
      taxonomy: "BIOLAB_CIRCADIAN_CLIFF_PROFILE",
      title: "Arsitektur Tidur dan Tebing Sirkadian",
      summary: circSummary,
      markdown: circadianMd,
      tags: ["jam-tidur-wib", "deep-rem", "sirkadian-sri", "tebing-tidur"],
      relatedTopics: [
        "Tren Fisiologi dan Pemulihan Tidur",
        "Jadwal Kerja dan Jendela Fokus Pagi",
        "Pola Sensor Jam dan Kebiasaan Off-Wrist",
        "Profil Performa Atletik dan Biomekanika FR965",
      ],
      extraStructured: { median_bed_wib: medBed, median_wake_wib: medWake, sri_14h: sri14, social_jetlag_min: socJetlag },
    })
  ) {
    wikiUpserted++;
  }
  if (await upsertCanonicalHabit182(env, "BIOLAB", "profil_tidur_dan_tebing_sirkadian", circSummary)) {
    habitsUpserted++;
  }

  // -------------------------------------------------------------------------
  // TAXONOMY 5: BIOLAB_PROVEN_INSIGHTS (FDR W-Series + Pingouin P-Series + Radar + Simulator)
  // -------------------------------------------------------------------------
  const simMatrix: Array<Record<string, any>> = Array.isArray(sim?.data?.matriks) ? sim.data.matriks : [];
  const adaptDays: Array<Record<string, any>> = Array.isArray(adapt?.hari) ? adapt.hari : [];

  const insightsMd = [
    "# Pola Korelasi Fisiologi Terbukti dan Simulator Keputusan",
    "",
    "Daftar pola dari rekaman Garmin-mu sendiri yang sudah melewati saringan statistik ketat (uji FDR keluarga `W` dan Pingouin keluarga `P`), ditambah status Radar Anomali dan simulasi kondisi besok pagi.",
    "",
    `## Pola Kebiasaan yang Terbukti di Datamu (Keluarga W — ${polaW.length} Pola)`,
    ...(polaW.length > 0
      ? polaW.slice(0, 12).map((pw: any) => `- **[${pw.id}] ${pw.label}** (rho=${pw.kekuatan}, ${pw.jumlahPasangan} hari): ${pw.kalimat}`)
      : ["- Belum ada pola W yang melewati batas signifikansi."]),
    "",
    `## Efek Aktivitas ke Keesokan Harinya (Keluarga P — ${polaP.length} Pola)`,
    ...(polaP.length > 0
      ? polaP.slice(0, 10).map((pp: any) => `- **[${pp.id}]** (${pp.jumlahPasangan} pasangan kejadian, beda nilai tengah ${pp.selisihNilaiTengah ?? "-"} ${pp.satuanHasil || ""}): ${pp.kutipan}`)
      : ["- Menunggu tambahan pasangan kejadian."]),
    "",
    "## Radar Anomali Harian & Kejenuhan Latihan",
    `- **Radar Sinyal Tubuh**: **${radar?.status || "tenang"}** (${radar?.jumlahSinyalAktif ?? 0} sinyal bergeser jauh dari kebiasaan)${radar?.konformal?.status === "aktif" ? `, frekuensi anomali 30 hari terakhir: ${radar.konformal.hariAnomali30Hari ?? 0}/30 hari` : ""}`,
    `- **Pantauan Overreaching**: ${over?.ringkasan1Baris || "Aman, tidak ada tanda kelelahan berlebih"} (${over?.data?.jumlahSyaratTerpenuhi ?? 0}/3 tanda)`,
    "",
    "## Simulasi Kondisi Besok Pagi (Beban Hari Ini × Tidur Malam Ini)",
    ...(simMatrix.length > 0
      ? simMatrix.slice(0, 6).map(
          (m: any) =>
            `- **${m.bebanLabel || m.beban}** + tidur **${m.tidurMalamIniJam} jam** → TSB besok **${m.tsbBesok}**, ACWR **${m.acwrEwmaBesok}**, perkiraan kesiapan besok maks **${m.batasKesiapanBesok}/100** (Zona ${m.zonaKesiapanBesok})`
        )
      : ["- Tabel simulasi dihitung ulang setiap kali sinkron."]),
    ...(adaptDays.length > 0
      ? ["", "### Susunan Rencana Gerak 7 Hari ke Depan", ...adaptDays.slice(0, 7).map((d: any) => `- **${d.namaHari || d.tanggal}**: ${d.fokus || d.rekomendasi || "-"}`)]
      : []),
    "",
    `- **Uji Mandiri N=1**: ${n1?.data?.jumlahUjiAktif ?? 0} eksperimen aktif · **Riwayat Lab MCU**: ${mcu?.data?.jumlahPemeriksaan ?? 0} pemeriksaan tersimpan.`,
    "- Terhubung dengan [[Tren Fisiologi dan Pemulihan Tidur]], [[Arsitektur Tidur dan Tebing Sirkadian]], dan [[Profil Performa Atletik dan Biomekanika FR965]].",
  ].join("\n");

  const insSummary = `Pola statistik pribadi terbukti (${polaW.length} pola W lolos FDR + ${polaP.length} pola P lolos Pingouin), status Radar Anomali ${radar?.status || "tenang"}, pantauan overreaching ${over?.data?.sinyalSaturasiParasimpatik ? "aktif" : "aman"}, dan ${simMatrix.length} skenario simulator kesiapan besok.`;

  if (
    await upsertWikiTaxonomyNode182(env, {
      traceId: "wiki_pola_korelasi_fisiologi_terbukti",
      taxonomy: "BIOLAB_PROVEN_INSIGHTS",
      title: "Pola Korelasi Fisiologi Terbukti dan Simulator Keputusan",
      summary: insSummary,
      markdown: insightsMd,
      tags: ["korelasi-fdr", "pingouin", "radar-anomali", "simulator-keputusan"],
      relatedTopics: [
        "Tren Fisiologi dan Pemulihan Tidur",
        "Arsitektur Tidur dan Tebing Sirkadian",
        "Profil Performa Atletik dan Biomekanika FR965",
        "Jadwal Kerja dan Jendela Fokus Pagi",
      ],
      extraStructured: { pola_w_count: polaW.length, pola_p_count: polaP.length, radar_status: radar?.status || "tenang" },
    })
  ) {
    wikiUpserted++;
  }

  // -------------------------------------------------------------------------
  // SAVE COMPACT `BIOLAB_SCIENCE_MASTER` IN NEXUS_KV FOR ZERO-LATENCY LIVE PROMPT DISTILLATION
  // -------------------------------------------------------------------------
  const scienceMaster = {
    version: "1.8.2",
    updated_at: new Date().toISOString(),
    vo2max: vo2Val,
    vo2max_date: vo2LatestObj?.date || null,
    fitness_age: fitnessAge,
    garmin_training_readiness: garminTrScore,
    garmin_recovery_hours: garminRecoveryHrs,
    garmin_training_status: garminTs,
    race_predictions: racePred,
    endurance_score: endurScore,
    hill_score: hillScore,
    lactate_threshold_hr: ltSpeed,
    run_medians: {
      sessions_count: runSessions.length,
      power_w: medRunPower,
      cadence_spm: medRunCad,
      gct_ms: medRunGct,
      stride_cm: medRunStride,
      ef: medRunEf,
      decoupling_pct: medRunDec,
    },
    hr_malam: {
      status: hrMalam?.statusData || null,
      median_bpm: hrMalamTarget?.medianBpm ?? null,
      min_rolling_5m_bpm: hrMalamTarget?.minimumBergulirBpm ?? null,
      baseline_median_bpm: hrMalam?.baseline28Hari?.medianBpm ?? null,
    },
    strain_recovery_7d: {
      quadrant: psnr?.kuadran || psnr?.labelKuadran || null,
      monotony: mono?.kerataan ?? mono?.nilai ?? null,
      monotony_label: mono?.label || null,
      sport_7d_sessions: sp7?.jumlahSesi ?? null,
      sport_7d_minutes: sp7?.totalMenit ?? null,
    },
    stress_resilience_m7: {
      today_class: sres?.hariTarget?.kelas || sres?.klasifikasiHariIni || null,
      high_stress_days_4w: sres?.resiliensi4Minggu?.totalHariStresTinggi ?? null,
    },
    radar_anomali_m8: {
      status: radar?.status || "tenang",
      active_signals: radar?.jumlahSinyalAktif ?? 0,
      conformal_30d_anomalies: radar?.konformal?.hariAnomali30Hari ?? null,
    },
    sleep_cliff_m9: slpCliffBins.slice(0, 5).map((b: any) => ({
      bin: b.label || b.kunci,
      next_hrv_ms: b.medianHrvBerikut ?? b.hrvMedian ?? null,
      next_rhr_bpm: b.medianRhrEsok ?? b.rhrMedian ?? null,
      n: b.n ?? b.jumlahPasangan ?? 0,
    })),
    pola_p_top4: polaP.slice(0, 4).map((pp: any) => ({
      id: pp.id,
      quote: pp.kutipan,
      n: pp.jumlahPasangan,
    })),
    simulator_fp04: simMatrix.slice(0, 6).map((m: any) => ({
      load: m.bebanLabel || m.beban,
      sleep_h: m.tidurMalamIniJam,
      tsb_tmr: m.tsbBesok,
      rdy_cap_tmr: m.batasKesiapanBesok,
      zone_tmr: m.zonaKesiapanBesok,
    })),
    adaptive_plan_m11: adaptDays.slice(0, 5).map((d: any) => `${d.namaHari || d.tanggal}: ${d.fokus || d.rekomendasi || "-"}`),
    evening_brief_m10: Array.isArray(brief?.baris) ? brief.baris.slice(0, 2).map((b: any) => b?.teks).filter(Boolean) : [],
    all_time_records: rekorList.slice(0, 10).map((rk: any) => `${rk.label}: ${rk.value} ${rk.unit || ""} (${rk.date})`),
    latest_sport_sessions: recentSportSessions.slice(-6).reverse().map((s) => ({
      date: s.date,
      start_wib: s.start_wib,
      name: s.name,
      type: s.category_label || s.type,
      dur_min: s.duration_min,
      dist_km: s.distance_km,
      pace: s.pace_or_speed,
      avg_hr: s.avg_hr,
      max_hr: s.max_hr,
      trimp: s.trimp_banister,
      garmin_load: s.garmin_training_load,
      aer_te: s.aerobic_te,
      ana_te: s.anaerobic_te,
      vo2max: s.vo2max_session,
      power_w: s.avg_power_w,
      cad_spm: s.avg_cadence_spm,
      gct_ms: s.gct_ms,
      stride_cm: s.stride_cm,
      ef: s.efficiency_factor_ef,
      dec_pct: s.aerobic_decoupling_pct,
      next_sleep_h: s.next_night_sleep_h,
      next_hrv_ms: s.next_night_hrv_ms,
    })),
  };
  await env.NEXUS_KV.put("BIOLAB_SCIENCE_MASTER", JSON.stringify(scienceMaster));

  const modulesCount = Object.keys(fullSci).filter((k) => fullSci[k] != null).length;
  return {
    sport_sessions_vectorized: sportVectorized,
    wiki_taxonomy_pages_upserted: wikiUpserted,
    canonical_habits_upserted: habitsUpserted,
    vo2max_latest: vo2Val,
    sri_14h: sri14,
    social_jetlag_min: socJetlag,
    modules_ingested_count: modulesCount,
  };
}

export function renderFullScienceSupplement182(scienceMasterRaw: string | null | undefined): string {
  if (!scienceMasterRaw) return "";
  try {
    const sm = JSON.parse(scienceMasterRaw) as Record<string, any>;
    const lines: string[] = [];

    const perfBits: string[] = [];
    if (sm.vo2max != null) perfBits.push(`VO2Max FR965 ${sm.vo2max} ml/kg/mnt${sm.vo2max_date ? ` (${sm.vo2max_date})` : ""}`);
    if (sm.fitness_age != null) perfBits.push(`Fitness Age ${sm.fitness_age} thn`);
    if (sm.garmin_training_readiness != null) perfBits.push(`Training Readiness Jam FR965 ${sm.garmin_training_readiness}/100${sm.garmin_recovery_hours != null ? ` (pulih ~${sm.garmin_recovery_hours}j)` : ""}`);
    if (sm.lactate_threshold_hr != null) perfBits.push(`Lactate Threshold HR ${sm.lactate_threshold_hr} bpm`);
    if (sm.endurance_score != null) perfBits.push(`Endurance Score ${sm.endurance_score}`);
    if (sm.hill_score != null) perfBits.push(`Hill Score ${sm.hill_score}`);
    if (sm.race_predictions?.["10k"]) perfBits.push(`Prediksi Garmin 5K ${sm.race_predictions["5k"] || "-"} / 10K ${sm.race_predictions["10k"]} / HM ${sm.race_predictions.half_marathon || "-"}`);
    const rm = sm.run_medians || {};
    if (rm.power_w != null || rm.gct_ms != null || rm.ef != null) {
      perfBits.push(`Median Biomekanika Lari (${rm.sessions_count || "-"} sesi): Power ${rm.power_w ?? "-"} W, Cadence ${rm.cadence_spm ?? "-"} spm, GCT ${rm.gct_ms ?? "-"} ms, Stride ${rm.stride_cm ?? "-"} cm, EF ${rm.ef ?? "-"}, Decoupling ${rm.decoupling_pct ?? "-"}%`);
    }
    if (perfBits.length > 0) {
      lines.push(`- Performa Atletik & Biomekanika FR965: ${perfBits.join(" · ")}`);
    }

    const deepModBits: string[] = [];
    if (sm.hr_malam?.median_bpm != null) {
      deepModBits.push(`HR Malam: median ${sm.hr_malam.median_bpm} bpm, terendah 5-mnt ${sm.hr_malam.min_rolling_5m_bpm ?? "-"} bpm (kebiasaan 28H ${sm.hr_malam.baseline_median_bpm ?? "-"} bpm)`);
    }
    if (sm.stress_resilience_m7?.today_class) {
      deepModBits.push(`Sumber Beban Hari Ini: ${sm.stress_resilience_m7.today_class}`);
    }
    if (sm.strain_recovery_7d?.quadrant || sm.strain_recovery_7d?.monotony != null) {
      deepModBits.push(`Posisi Beban×Pemulihan 7H: ${sm.strain_recovery_7d.quadrant || "-"}, Monotony ${sm.strain_recovery_7d.monotony ?? "-"} (${sm.strain_recovery_7d.sport_7d_sessions ?? "-"} sesi / ${sm.strain_recovery_7d.sport_7d_minutes ?? "-"} mnt 7H)`);
    }
    if (sm.radar_anomali_m8?.status) {
      deepModBits.push(`Radar Anomali: ${sm.radar_anomali_m8.status} (${sm.radar_anomali_m8.active_signals ?? 0} sinyal bergeser)`);
    }
    if (deepModBits.length > 0) {
      lines.push(`- Pantauan Detak Malam, Beban & Radar: ${deepModBits.join(" · ")}`);
    }

    if (Array.isArray(sm.sleep_cliff_m9) && sm.sleep_cliff_m9.length > 0) {
      const cliffStr = sm.sleep_cliff_m9
        .filter((b: any) => b.n > 0)
        .map((b: any) => `${b.bin} → HRV besok ${b.next_hrv_ms ?? "-"} ms, RHR ${b.next_rhr_bpm ?? "-"} bpm (${b.n} malam)`)
        .join("; ");
      if (cliffStr) lines.push(`- Peta Tebing Tidur Pribadi: ${cliffStr}`);
    }

    if (Array.isArray(sm.pola_p_top4) && sm.pola_p_top4.length > 0) {
      lines.push(
        `- Pola Efek Antarhari Terbukti (Pingouin P):\n  * ` +
          sm.pola_p_top4.map((p: any) => `[${p.id}] (n=${p.n}): ${p.quote}`).join("\n  * ")
      );
    }

    if (Array.isArray(sm.simulator_fp04) && sm.simulator_fp04.length > 0) {
      const simStr = sm.simulator_fp04
        .slice(0, 4)
        .map((m: any) => `${m.load} + tidur ${m.sleep_h}j → TSB besok ${m.tsb_tmr}, kesiapan maks ${m.rdy_cap_tmr}/100 (${m.zone_tmr})`)
        .join(" | ");
      lines.push(`- Simulasi Besok Pagi (FP-04): ${simStr}`);
    }

    if (Array.isArray(sm.adaptive_plan_m11) && sm.adaptive_plan_m11.length > 0) {
      lines.push(`- Rencana Gerak 7 Hari: ${sm.adaptive_plan_m11.join(" · ")}`);
    }

    if (Array.isArray(sm.latest_sport_sessions) && sm.latest_sport_sessions.length > 0) {
      const sLines = sm.latest_sport_sessions.map((s: any) => {
        const b: string[] = [`${s.date}${s.start_wib ? ` ${s.start_wib} WIB` : ""} [${s.type}] ${s.name}`];
        if (s.dur_min != null) b.push(`${s.dur_min} mnt`);
        if (s.dist_km != null) b.push(`${s.dist_km} km`);
        if (s.pace) b.push(s.pace);
        if (s.avg_hr != null) b.push(`HR ${s.avg_hr}/${s.max_hr ?? "-"} bpm`);
        if (s.trimp != null) b.push(`TRIMP ${s.trimp}`);
        if (s.aer_te != null) b.push(`TE ${s.aer_te}/${s.ana_te ?? "-"}`);
        if (s.vo2max != null) b.push(`VO2Max ${s.vo2max}`);
        if (s.power_w != null) b.push(`${s.power_w} W`);
        if (s.gct_ms != null) b.push(`GCT ${s.gct_ms} ms`);
        if (s.cad_spm != null) b.push(`Cad ${s.cad_spm} spm`);
        if (s.ef != null) b.push(`EF ${Math.round(Number(s.ef) * 100) / 100}`);
        if (s.dec_pct != null) b.push(`Decoupling ${Math.round(Number(s.dec_pct) * 10) / 10}%`);
        if (s.next_hrv_ms != null || s.next_sleep_h != null) b.push(`Malam esok: tidur ${s.next_sleep_h ?? "-"}j, HRV ${s.next_hrv_ms ?? "-"} ms`);
        return b.join(", ");
      });
      lines.push(`- 6 Sesi Olahraga Terakhir (Biomekanika FR965 & Pemulihan Malam Esok):\n  * ` + sLines.join("\n  * "));
    }

    if (Array.isArray(sm.all_time_records) && sm.all_time_records.length > 0) {
      lines.push(`- Rekor Pribadi Garmin: ${sm.all_time_records.join(" · ")}`);
    }

    return lines.join("\n");
  } catch {
    return "";
  }
}
