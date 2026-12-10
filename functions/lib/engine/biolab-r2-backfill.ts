import { ingestClassifiedBiolabEcosystem182, type ClassifiedBiolabIngestSummary182 } from "../biolab-classified-memory-v182";
import { sha256Hex142, type V142Env } from "./core-types-crypto";
import { embedBatch1024Strings170, sbDelete161, sbInsert142, sbSelect142 } from "./supabase-embed";
import { axisMinToClock181, bedClockToEveningAxisMin181, buildDailyHealthVectorNarrative170, extractSnapshotModulesDigest161, formatWibClockFromIso181, parseClinicalFlagsMeta181 } from "./biolab-narrative";
import { medianNum } from "./biolab-distiller";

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

