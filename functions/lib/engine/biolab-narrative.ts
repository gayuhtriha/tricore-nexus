import type { V142Env } from "./core-types-crypto";
import { embed1024Str150, sbInsert142 } from "./supabase-embed";
import { sha256Hex142 } from "./core-types-crypto";

export const ID_DAYS_170 = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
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

export function bedClockToEveningAxisMin181(hhmm: string | null | undefined): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return ((h! * 60 + m!) - 18 * 60 + 1440) % 1440;
}

export function axisMinToClock181(axisMin: number | null, anchorHour = 18): string | null {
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

export function formatSleepDetailInline181(opts: {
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

