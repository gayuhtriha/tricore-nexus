import { isAllowedPublicR2Key160 } from "../r2-vision-pdf-v160";
import { PHONE_TOKEN_SCRUB_RE } from "./wallet-and-router";

/**
 * TriCore Nexus v2.0.0 — Peak Campaign Calendar Detector, Garmin Move IQ Motor Reclassifier,
 * 1-Hop Wiki Graph Traversal & Historical Visual R2 Dereferencing (< 600 lines modular engine).
 */

export interface PeakWorkloadWindow200 {
  isPeakWindow: boolean;
  wibDateIso: string;
  activeCampaigns: string[];
  promptNotice: string;
}

const MAJOR_HOLIDAYS_ID_2026_2028: Array<{ date: string; label: string; leadDays: number; postDays?: number }> = [
  // 2026
  { date: "2026-02-17", label: "Tahun Baru Imlek", leadDays: 7 },
  { date: "2026-03-19", label: "Hari Raya Nyepi", leadDays: 6 },
  { date: "2026-03-20", label: "Idul Fitri / Lebaran", leadDays: 10, postDays: 1 },
  { date: "2026-05-27", label: "Idul Adha", leadDays: 7 },
  { date: "2026-05-31", label: "Hari Raya Waisak", leadDays: 6 },
  { date: "2026-08-17", label: "HUT RI 17 Agustus", leadDays: 7 },
  { date: "2026-12-25", label: "Natal & Tahun Baru (Nataru)", leadDays: 8, postDays: 8 },
  // 2027
  { date: "2027-02-06", label: "Tahun Baru Imlek", leadDays: 7 },
  { date: "2027-03-09", label: "Idul Fitri / Lebaran", leadDays: 10, postDays: 2 },
  { date: "2027-03-09", label: "Hari Raya Nyepi", leadDays: 6 },
  { date: "2027-05-16", label: "Idul Adha", leadDays: 7 },
  { date: "2027-05-20", label: "Hari Raya Waisak", leadDays: 6 },
  { date: "2027-08-17", label: "HUT RI 17 Agustus", leadDays: 7 },
  { date: "2027-12-25", label: "Natal & Tahun Baru (Nataru)", leadDays: 8, postDays: 8 },
  // 2028
  { date: "2028-01-26", label: "Tahun Baru Imlek", leadDays: 7 },
  { date: "2028-02-26", label: "Idul Fitri / Lebaran", leadDays: 10, postDays: 2 },
  { date: "2028-03-26", label: "Hari Raya Nyepi", leadDays: 6 },
  { date: "2028-05-05", label: "Idul Adha", leadDays: 7 },
  { date: "2028-05-09", label: "Hari Raya Waisak", leadDays: 6 },
  { date: "2028-08-17", label: "HUT RI 17 Agustus", leadDays: 7 },
  { date: "2028-12-25", label: "Natal & Tahun Baru (Nataru)", leadDays: 8, postDays: 8 },
];

function parseUtcMidnightMs(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
}

export function detectPeakWorkloadWindowWib200(nowMs = Date.now()): PeakWorkloadWindow200 {
  const wib = new Date(nowMs + 7 * 3600_000);
  const wibDateIso = wib.toISOString().slice(0, 10);
  const year = wib.getUTCFullYear();
  const month = wib.getUTCMonth() + 1;
  const day = wib.getUTCDate();
  const todayMidMs = parseUtcMidnightMs(wibDateIso);

  const activeCampaigns: string[] = [];

  // 1. Payday Bulanan (tanggal 25 setiap bulan, H-7 s/d H-0)
  if (day >= 18 && day <= 25) {
    const diff = 25 - day;
    activeCampaigns.push(diff === 0 ? "Puncak Payday Tanggal 25 (Hari H)" : `Menjelang Payday Tanggal 25 (H-${diff})`);
  }

  // 2. Kampanye Tanggal Kembar / Double Date (1.1, 2.2 .. 12.12, H-6 s/d H-0)
  const doubleDateThisMonthIso = `${year}-${String(month).padStart(2, "0")}-${String(month).padStart(2, "0")}`;
  const ddDiffDays = Math.round((parseUtcMidnightMs(doubleDateThisMonthIso) - todayMidMs) / 86_400_000);
  if (ddDiffDays >= 0 && ddDiffDays <= 6) {
    const badge = `${month}.${month}`;
    activeCampaigns.push(ddDiffDays === 0 ? `Puncak Kampanye Double Date ${badge} (Hari H)` : `Menjelang Kampanye Double Date ${badge} (H-${ddDiffDays})`);
  } else if (month === 12 && day >= 26) {
    const next11Ms = parseUtcMidnightMs(`${year + 1}-01-01`);
    const d11 = Math.round((next11Ms - todayMidMs) / 86_400_000);
    if (d11 >= 0 && d11 <= 6) {
      activeCampaigns.push(`Menjelang Tahun Baru & Double Date 1.1 (H-${d11})`);
    }
  }

  // 3. Hari Besar Nasional & Musiman (Nataru, Idul Fitri/Lebaran, 17 Agustus, Imlek, Idul Adha, Nyepi, Waisak)
  for (const h of MAJOR_HOLIDAYS_ID_2026_2028) {
    const hMs = parseUtcMidnightMs(h.date);
    const diffDays = Math.round((hMs - todayMidMs) / 86_400_000);
    const post = h.postDays ?? 0;
    if (diffDays >= -post && diffDays <= h.leadDays) {
      const label =
        diffDays > 0
          ? `Menjelang ${h.label} (H-${diffDays})`
          : diffDays === 0
          ? `Hari H ${h.label}`
          : `Periode ${h.label}`;
      if (!activeCampaigns.includes(label)) activeCampaigns.push(label);
    }
  }

  const isPeakWindow = activeCampaigns.length > 0;
  const promptNotice = isPeakWindow
    ? `[KALENDER MUSIM SIBUK DESAIN KANTOR TERDETEKSI OTOMATIS (${wibDateIso})]: ${activeCampaigns.join(" · ")} — beban desain kantor biasanya lebih padat di periode ini; prioritaskan aset desain utama pagi–siang dan jaga rem ngoprek malam maksimal 21:30–22:00 WIB agar HRV & tidur tidak drop.`
    : "";

  return {
    isPeakWindow,
    wibDateIso,
    activeCampaigns,
    promptNotice,
  };
}

export interface MoveIqRawEvent200 {
  eventType?: string | null;
  activityType?: string | null;
  startTimeLocal?: string | null;
  startTimeGMT?: string | null;
  endTimeLocal?: string | null;
  durationInMilliseconds?: number | null;
  durationSeconds?: number | null;
}

export interface RecordedSportWindow200 {
  date?: string | null;
  start_wib?: string | null;
  duration_min?: number | null;
  type?: string | null;
}

export interface ReclassifiedMotorCommute200 {
  date: string;
  totalMotorMinutes: number;
  tripCount: number;
  windowsWib: string[];
  zeroCardioLoadVerified: true;
  summaryLine: string;
}

function extractClockMinutesWib(rawIsoOrClock: string | null | undefined): { hhmm: string; minOfDay: number } | null {
  if (!rawIsoOrClock) return null;
  const s = String(rawIsoOrClock).trim();
  const mIso = s.match(/T(\d{2}):(\d{2})/);
  const mPlain = s.match(/^(\d{1,2}):(\d{2})/);
  const hh = mIso ? Number(mIso[1]) : mPlain ? Number(mPlain[1]) : NaN;
  const mm = mIso ? Number(mIso[2]) : mPlain ? Number(mPlain[2]) : NaN;
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return {
    hhmm: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
    minOfDay: hh * 60 + mm,
  };
}

function minOfDayToHhmm(totalMin: number): string {
  const norm = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function reclassifyMoveIqMotorEvents200(
  dateIso: string,
  rawEvents: MoveIqRawEvent200[],
  recordedSports: RecordedSportWindow200[] = []
): ReclassifiedMotorCommute200 {
  const sameDaySports = (recordedSports || []).filter((sp) => !sp.date || String(sp.date).slice(0, 10) === dateIso);
  const sportIntervals = sameDaySports
    .map((sp) => {
      const st = extractClockMinutesWib(sp.start_wib);
      if (!st) return null;
      const dur = Math.max(5, Number(sp.duration_min || 30));
      return { startMin: st.minOfDay - 12, endMin: st.minOfDay + dur + 12 };
    })
    .filter((x): x is { startMin: number; endMin: number } => x !== null);

  let totalMotorMinutes = 0;
  const windowsWib: string[] = [];

  for (const ev of rawEvents || []) {
    const kind = `${ev?.activityType || ""} ${ev?.eventType || ""}`.toUpperCase();
    if (!/\b(CYCLING|BIKING|ROAD_BIKING|CYCLING_MOVE_IQ|RIDE)\b/.test(kind)) continue;

    const durMinRaw =
      typeof ev.durationInMilliseconds === "number" && ev.durationInMilliseconds > 0
        ? ev.durationInMilliseconds / 60_000
        : typeof ev.durationSeconds === "number" && ev.durationSeconds > 0
        ? ev.durationSeconds / 60
        : 0;
    const durMin = Math.round(durMinRaw);
    if (durMin < 3 || durMin > 180) continue;

    const st = extractClockMinutesWib(ev.startTimeLocal);
    const enExplicit = extractClockMinutesWib(ev.endTimeLocal);
    const startMin = st ? st.minOfDay : null;
    const endMin = enExplicit ? enExplicit.minOfDay : startMin != null ? startMin + durMin : null;

    if (startMin != null && endMin != null) {
      const overlapsManualSport = sportIntervals.some((sp) => startMin <= sp.endMin && endMin >= sp.startMin);
      if (overlapsManualSport) continue;
      windowsWib.push(`${minOfDayToHhmm(startMin)}–${minOfDayToHhmm(endMin)} WIB (${durMin} mnt)`);
    } else {
      windowsWib.push(`${durMin} mnt`);
    }
    totalMotorMinutes += durMin;
  }

  const tripCount = windowsWib.length;
  const summaryLine =
    tripCount > 0
      ? `Berkendara Motor ${dateIso}: ${tripCount} perjalanan (${totalMotorMinutes} mnt total · ${windowsWib.join(", ")}) — 0 beban latihan kardio/TRIMP (reklasifikasi otomatis Move IQ Cycling).`
      : "";

  return {
    date: dateIso,
    totalMotorMinutes,
    tripCount,
    windowsWib,
    zeroCardioLoadVerified: true,
    summaryLine,
  };
}

function extractInlineWikilinkTitles(text: string): string[] {
  const out: string[] = [];
  const re = /\[\[([^\]|#\n]{2,80})(?:\|[^\]\n]+)?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const clean = String(m[1] || "").trim();
    if (clean.length >= 3 && !out.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      out.push(clean);
    }
  }
  return out;
}

export function expandOneHopWikiNeighbors200(
  seedMemories: Array<{ title?: string; distilled_summary?: string; structured_data?: any }>,
  vaultPool: Array<{ title?: string; distilled_summary?: string; structured_data?: any }>,
  seenLowerSummaries: Set<string>,
  maxNeighbors = 4
): string[] {
  if (!Array.isArray(seedMemories) || seedMemories.length === 0 || !Array.isArray(vaultPool) || vaultPool.length === 0) {
    return [];
  }

  const targetTitles = new Map<string, string>(); // lowerTarget -> sourceTitle
  for (const sm of seedMemories.slice(0, 6)) {
    const srcTitle = String(sm?.structured_data?.wiki_title || sm?.title || "Catatan").trim();
    const md = String(sm?.structured_data?.wiki_markdown || "");
    const sum = String(sm?.distilled_summary || "");
    const rels: string[] = Array.isArray(sm?.structured_data?.related_topics)
      ? sm.structured_data.related_topics.map((x: any) => String(x || "").trim())
      : [];
    const links = [...extractInlineWikilinkTitles(`${sum}\n${md}`), ...rels];
    for (const lnk of links) {
      const low = lnk.toLowerCase();
      if (low.length >= 3 && low !== srcTitle.toLowerCase() && !targetTitles.has(low)) {
        targetTitles.set(low, srcTitle);
      }
    }
  }

  if (targetTitles.size === 0) return [];

  const expanded: string[] = [];
  for (const cand of vaultPool) {
    if (expanded.length >= maxNeighbors) break;
    const candTitle = String(cand?.structured_data?.wiki_title || cand?.title || "").replace(PHONE_TOKEN_SCRUB_RE, "").trim();
    const candSum = String(cand?.distilled_summary || "").replace(PHONE_TOKEN_SCRUB_RE, "").trim();
    if (!candTitle || !candSum || seenLowerSummaries.has(candSum.toLowerCase())) continue;

    const lowCand = candTitle.toLowerCase();
    let viaSource: string | null = null;
    for (const [lowTarget, srcTitle] of targetTitles.entries()) {
      if (lowCand === lowTarget || lowCand.includes(lowTarget) || lowTarget.includes(lowCand)) {
        viaSource = srcTitle;
        break;
      }
    }
    if (!viaSource) continue;

    seenLowerSummaries.add(candSum.toLowerCase());
    expanded.push(`- [Relasi Graf 1-Hop dari ${viaSource}] ${candTitle}: ${candSum}`);
  }

  return expanded;
}

const HISTORICAL_R2_FOLLOWUP_RE =
  /\b(?:foto|gambar|screenshot|tangkapan\s+layar|pdf|dokumen|berkas|file|lampiran|hasil\s+lab|mcu|struk|tabel)\b[\s\S]{0,48}\b(?:tadi|sebelumnya|kemarin|barusan|terakhir|itu|di\s+atas)\b|\b(?:lihat|baca|cek|bedah|ulang)\s+lagi\s+(?:foto|gambar|screenshot|pdf|dokumen|berkas|lampiran|hasil\s+lab)\b/i;

export function dereferenceHistoricalR2Key200(
  prompt: string,
  explicitR2Key: string | null | undefined,
  vaultPool: Array<{ title?: string; distilled_summary?: string; r2_source_key?: string | null; structured_data?: any }>
): string | null {
  if (explicitR2Key && isAllowedPublicR2Key160(explicitR2Key)) return null;
  if (!prompt || !HISTORICAL_R2_FOLLOWUP_RE.test(prompt)) return null;

  for (const item of vaultPool || []) {
    const key = String(item?.r2_source_key || item?.structured_data?.r2_key || "").trim();
    if (key && isAllowedPublicR2Key160(key)) {
      return key;
    }
  }
  return null;
}
