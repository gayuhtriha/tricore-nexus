import { renderFullScienceSupplement182 } from "../biolab-classified-memory-v182";
import {
  formatSleepDetailInline181,
  formatWibClockFromIso181,
  parseClinicalFlagsMeta181,
} from "./biolab-narrative";
import { PHONE_TOKEN_SCRUB_RE } from "./wallet-and-router";
import { encodeToonTable190 } from "./toon-and-compactor";
import { reclassifyMoveIqMotorEvents200 } from "./calendar-and-graph-rag";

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

    // Garmin Move IQ Cycling -> Berkendara Motor Commute Summary (0 Cardio / TRIMP Load!)
    const motorObj = hsObj?.move_iq_motor_commute;
    if (motorObj?.recent_days && Array.isArray(motorObj.recent_days) && motorObj.recent_days.length > 0) {
      const motorLines = motorObj.recent_days
        .filter((d: any) => Number(d?.total_motor_min || 0) > 0)
        .slice(-5)
        .map((d: any) => `${d.date}: ${d.total_motor_min} mnt (${Array.isArray(d.windows_wib) ? d.windows_wib.join(", ") : `${d.trip_count}x`})`);
      if (motorLines.length > 0) {
        lines.push(`- Mobilitas Komuter Garmin Move IQ (Cycling Otomatis → Berkendara Motor, 0 Beban Kardio/TRIMP): ${motorLines.join(" | ")}`);
      }
    } else if (Array.isArray(p?.dailyEvents)) {
      const recMotor = reclassifyMoveIqMotorEvents200(String(dt), p.dailyEvents, []);
      if (recMotor.summaryLine) lines.push(`- Mobilitas Komuter Garmin Move IQ: ${recMotor.summaryLine}`);
    }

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
        const toonMonths = encodeToonTable190(
          "garmin_bulanan",
          ["bulan", "hari", "hrv_med", "rhr_med", "tidur_j", "skor_tidur", "stres", "langkah", "lari_km", "sesi_or"],
          hsObj.monthly_aggregates.map((m: any) => ({
            bulan: m.month || "-",
            hari: m.daysValid ?? "-",
            hrv_med: m.hrvMedian ?? "-",
            rhr_med: m.rhrMedian ?? "-",
            tidur_j: m.sleepMedian ?? "-",
            skor_tidur: m.sleepScoreMedian ?? "-",
            stres: m.stressMedian ?? "-",
            langkah: m.stepsMedian ?? "-",
            lari_km: m.totalJarakLariKm ?? 0,
            sesi_or: m.frekuensiOlahraga ?? 0,
          }))
        );
        lines.push(`- Rekap Per Bulan Garmin (Format TOON):\n  ${toonMonths}`);
      }
    }

    const mergedRecentRows = new Map<string, Record<string, unknown>>();
    for (const r of recentFromSeries) {
      if (!r?.date) continue;
      mergedRecentRows.set(String(r.date), {
        tgl: String(r.date),
        hrv: r.hrv ?? "-",
        rhr: r.rhr ?? "-",
        tidur_j: r.sleepH ?? "-",
        skor: r.sleepScore ?? "-",
        mulai_wib: r.bedWib ?? "-",
        bangun_wib: r.wakeWib ?? "-",
        deep_m: r.deepMin ?? "-",
        rem_m: r.remMin ?? "-",
        stres: r.stress ?? "-",
        langkah: r.steps ?? "-",
        olahraga: r.sport && r.sport !== "-" ? r.sport : "-",
      });
    }
    for (const d of days.slice(-14)) {
      if (!d?.date) continue;
      const dtKey = String(d.date);
      const prev = mergedRecentRows.get(dtKey);
      const sSec = Number(d.sleepSeconds || 0);
      const sHr = sSec >= 1800 ? Math.round((sSec / 3600) * 10) / 10 : d.sleepHours ?? null;
      const hVal = d.hrvLastNightAvg ?? d.hrvLastNight ?? d.hrv_ms ?? null;
      const rVal = d.restingHeartRate ?? d.restingHr ?? d.rhr_bpm ?? null;
      const bWib = formatWibClockFromIso181(d.sleepStartLocal);
      const wWib = formatWibClockFromIso181(d.sleepEndLocal);
      if ((!prev || (bWib && prev.mulai_wib === "-")) && (hVal != null || rVal != null || sHr != null)) {
        mergedRecentRows.set(dtKey, {
          tgl: dtKey,
          hrv: hVal ?? prev?.hrv ?? "-",
          rhr: rVal ?? prev?.rhr ?? "-",
          tidur_j: sHr ?? prev?.tidur_j ?? "-",
          skor: d.sleepScore ?? prev?.skor ?? "-",
          mulai_wib: bWib ?? prev?.mulai_wib ?? "-",
          bangun_wib: wWib ?? prev?.bangun_wib ?? "-",
          deep_m: secToMinOrNull(d.sleepDeepSeconds) ?? prev?.deep_m ?? "-",
          rem_m: secToMinOrNull(d.sleepRemSeconds) ?? prev?.rem_m ?? "-",
          stres: d.stressAvg ?? prev?.stres ?? "-",
          langkah: d.steps ?? prev?.langkah ?? "-",
          olahraga: prev?.olahraga ?? "-",
        });
      }
    }
    if (st?.metric_date) {
      const dtToday = String(st.metric_date);
      const prev = mergedRecentRows.get(dtToday);
      mergedRecentRows.set(dtToday, {
        tgl: dtToday,
        hrv: hrv ?? prev?.hrv ?? "-",
        rhr: rhr ?? prev?.rhr ?? "-",
        tidur_j: slpHoursRaw >= 1.0 ? slpHoursRaw : (prev?.tidur_j ?? "-"),
        skor: slpScore ?? prev?.skor ?? "-",
        mulai_wib: todayBedWib ?? prev?.mulai_wib ?? "-",
        bangun_wib: todayWakeWib ?? prev?.bangun_wib ?? "-",
        deep_m: todayDeepMin ?? prev?.deep_m ?? "-",
        rem_m: todayRemMin ?? prev?.rem_m ?? "-",
        stres: prev?.stres ?? "-",
        langkah: prev?.langkah ?? "-",
        olahraga: prev?.olahraga ?? "-",
      });
    }
    const sortedRecentKeys = Array.from(mergedRecentRows.keys()).sort().slice(-14);
    if (sortedRecentKeys.length >= 2) {
      const toonRecent = encodeToonTable190(
        "garmin_14h",
        ["tgl", "hrv", "rhr", "tidur_j", "skor", "mulai_wib", "bangun_wib", "deep_m", "rem_m", "stres", "langkah", "olahraga"],
        sortedRecentKeys.map((k) => mergedRecentRows.get(k)!)
      );
      lines.push(`- Rincian Harian Garmin 14 Hari (Format TOON WIB):\n  ${toonRecent}`);
    }

    return lines.join("\n");
  } catch {
    return "";
  }
}

export function medianNum(vals: number[]): number | null {
  if (!vals.length) return null;
  const s = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  const m = s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
  return Math.round(m * 10) / 10;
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
