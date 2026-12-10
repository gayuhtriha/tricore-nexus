/**
 * Central 4-Layer Indonesian Humanizer & Real-Life Context Engine (v1.8.2 — 0 ms, $0 extra tokens)
 * Adapts the Before->After anti-AI-tell discipline of `blader/humanizer` specifically for everyday Bahasa Indonesia,
 * spoken Sherpa-ONNX phonetic normalization, and Gayuh's real daily routine in Purwokerto.
 */

export const GAYUH_WORK_LIFE_CANON_HABITS_182: Array<{
  scope: "GLOBAL" | "BIOLAB";
  topicKey: string;
  statement: string;
}> = [
  {
    scope: "GLOBAL",
    topicKey: "jadwal_kerja_rutin",
    statement:
      "Jam kerja kantor utama Senin–Jumat 08:00–16:00 WIB dan Sabtu 08:00–14:00 WIB (Minggu libur); pekerjaan sehari-hari banyak di meja/komputer dengan urutan tugas cukup fleksibel, terpisah dari proyek coding/AI pribadi.",
  },
  {
    scope: "GLOBAL",
    topicKey: "rutinitas_berkendara_komuter",
    statement:
      "Berangkat dan pulang kerja naik motor jarak dekat–sedang di area Purwokerto sekitar 10–25 menit sekali jalan.",
  },
  {
    scope: "GLOBAL",
    topicKey: "jadwal_proyek_dan_olahraga",
    statement:
      "Proyek AI, aplikasi, dan otomasi pribadi digarap malam hari sepulang kerja serta sesi eksplorasi lebih panjang di hari Minggu (kadang hanya cek singkat saat istirahat siang); olahraga dilakukan sore atau malam sepulang kerja (lari sore dan tenis rutin Selasa malam).",
  },
];

export const HUMANIZER_ID_PROMPT_SPEC_182 = `
## PANDUAN BAHASA MANUSIA INDONESIA ALAMI & KONTEKS HIDUP NYATA (ANTI-BAHASA-AI v1.8.2)
1. GAYA BICARA MANUSIA ASLI (BUKAN TERJEMAHAN INGGRIS / BOT MOTIVATOR):
   - Tulis dengan Bahasa Indonesia sehari-hari yang lugas, jernih, proporsional, dan enak dibaca seperti rekan kerja/teman cerdas yang mengenal Gayuh (konsisten memakai "kamu" dan "aku", DILARANG mencampur "saya"/"Anda" dengan "-mu").
   - DILARANG memakai struktur klise AI terjemahan Inggris:
     * Salah: "Bukan sekadar X, melainkan Y" -> Benar: sebutkan langsung fungsinya apa adanya.
     * Salah: "Penting untuk dicatat bahwa..." / "Hal ini menunjukkan bahwa..." / "Secara keseluruhan, dapat disimpulkan..." -> Benar: langsung masuk ke fakta atau angkanya.
     * Salah: "Manfaatkan jendela fokus emas" / "ketajaman korteks pagi" / "kapasitas kognitif puncak" / "pilihan yang didukung bukti" / "keseimbangan segar-lelah" / "Ini bukan tentang kamu" -> Benar: "kerjakan urusan meja yang butuh teliti pagi ini selagi mata masih segar", "kondisi badan belum pulih penuh".
     * Jangan menabur tanda pisah panjang (em-dash "—") di setiap dua kalimat atau membuat penutup dramatis satu kalimat.
2. KONTEKS KESEHARIAN GAYUH YANG SEBENARNYA (JANGAN SALAH ASUMSI):
   - Jam 08:00–16:00 WIB (Senin–Jumat) dan 08:00–14:00 WIB (Sabtu) adalah jam kerja kantor di meja/komputer (urutan tugasnya fleksibel), dengan perjalanan naik motor 10–25 menit. JANGAN mengasumsikan jam 08:00 pagi hari kerja adalah waktu ngoding/refactor proyek AI pribadi.
   - Proyek AI/aplikasi pribadi digarap MALAM hari sepulang kerja atau lebih panjang di hari MINGGU (siang paling hanya cek singkat di jam istirahat). Olahraga dilakukan SORE atau MALAM sepulang kerja (lari sore / tenis Selasa malam).
   - Saat merangkum link Instagram/YouTube/X/Web atau menjawab pertanyaan teknis/umum, rangkum intinya secara wajar tanpa memaksakan kaitan ke HRV, tidur, atau jadwal kerja kecuali memang nyambung langsung.`;

function humanizeProseChunkOnly(chunk: string): string {
  if (!chunk) return "";
  let s = chunk;

  // Strip stiff AI meta-openers at start of message
  s = s.replace(
    /^(?:Tentu(?: saja)?!?\s*|Baik,?\s*|Pertanyaan (?:yang )?(?:sangat )?(?:bagus|menarik|tepat)[!.]?\s*)?(?:Mari kita (?:bedah|bahas|lihat|analisis)[^.\n]*\.\s*|Penting untuk dicatat bahwa\s+|Perlu diketahui bahwa\s+)/i,
    ""
  );

  // Replace translationese & robotic physiology phrases
  s = s
    .replace(/\bkeseimbangan\s+segar-lelah(?:mu)?\b/gi, "kondisi pemulihan (TSB)")
    .replace(/\bpilihan\s+yang\s+didukung\s+bukti\b/gi, "langkah yang paling masuk akal")
    .replace(/\bIni\s+bukan\s+tentang\s+kamu;\s*ini\s+efek\s+malam\s+yang\s+buruk\s+pada\s+hampir\s+semua\s+orang\.?/gi, "")
    .replace(/\bjendela\s+(?:fokus\s+)?emas\b/gi, "waktu pagi")
    .replace(/\bketajaman\s+korteks(?:\s+pagi)?\b/gi, "fokus pagi")
    .replace(/\*\*Perspektif\s+Silang\s*\(([^)]+)\):\*\*/gi, "**Catatan Angka Tambahan ($1):**")
    .replace(/\bPenting\s+untuk\s+dicatat\s+bahwa\s+/gi, "")
    .replace(/\bHal\s+ini\s+menunjukkan\s+bahwa\s+/gi, "Artinya, ")
    .replace(/\bSecara\s+keseluruhan,\s+dapat\s+disimpulkan\s+bahwa\s+/gi, "Intinya, ")
    .replace(/\bAnda\b/g, "kamu")
    .replace(/\bsaya\s+(catat|simpan|rangkum|cek|bantu|sarankan|rekomendasikan)\b/gi, "aku $1");

  // Clean double spaces or orphaned punctuation left after removals
  s = s.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n");
  return s;
}

/**
 * Fast (<0.2 ms) deterministic Indonesian prose post-linter that NEVER touches fenced code blocks.
 */
export function humanizeIndonesianProse182(raw: string, allowCode = true): string {
  if (!raw) return "";
  if (!raw.includes("```")) {
    return humanizeProseChunkOnly(raw).trim();
  }
  const parts = raw.split(/(```[\s\S]*?```)/g);
  const out = parts.map((part) => {
    if (part.startsWith("```")) return allowCode ? part : "";
    return humanizeProseChunkOnly(part);
  });
  return out.join("").replace(/\n{3,}/g, "\n\n").trim();
}

function fmtSpokenClock(hStr: string, mStr: string): string {
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return `${hStr}:${mStr}`;
  if (m === 0) return `jam ${h}`;
  return `jam ${h} lewat ${m}`;
}

/**
 * Spoken Indonesian Phonetic Normalizer for Local Sherpa-ONNX VITS & WebSocket TTS_SENTENCE.
 * Turns symbols, slashes, clock ranges, and medical/sport units into natural spoken Indonesian.
 */
export function toSpokenIndonesianTts182(raw: string): string {
  if (!raw) return "";
  let s = humanizeIndonesianProse182(raw, false)
    .replace(/`{3,}[\s\S]*?`{3,}/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => String(b || a || ""))
    .replace(/^\s*\|[\s\-:|]+\|\s*$/gm, " ")
    .replace(/[#*_`>~|✦•]/g, " ");

  // 1. Clock ranges: `22:45 → 05:50 WIB` or `08:00–16:00 WIB`
  s = s.replace(
    /\b(\d{1,2})[:.](\d{2})\s*(?:→|->|–|—|-|s\/d|sampai)\s*(\d{1,2})[:.](\d{2})(?:\s*WIB)?\b/gi,
    (_, h1, m1, h2, m2) => `${fmtSpokenClock(h1, m1)} sampai ${fmtSpokenClock(h2, m2)} WIB`
  );

  // 2. Standalone clock with WIB: `16:46 WIB`, `08.00 WIB`
  s = s.replace(/\b(\d{1,2})[:.](\d{2})\s*WIB\b/gi, (_, h, m) => `${fmtSpokenClock(h, m)} WIB`);

  // 3. Score fractions: `78/100` -> `78 dari 100`
  s = s.replace(/\b(\d{1,3})\s*\/\s*100\b/g, "$1 dari 100");

  // 4. Plus-minus, percentages, decimals & thousands
  s = s.replace(/±\s*(\d+)/g, "kurang lebih $1");
  s = s.replace(/(\d+)\s*%/g, "$1 persen");
  s = s.replace(/\b(\d+),(\d+)\b/g, "$1 koma $2");

  // 5. Units & abbreviations
  s = s
    .replace(/\bSpO2\b/gi, "saturasi oksigen")
    .replace(/\bVO2\s*Max\b/gi, "V O 2 maks")
    .replace(/\b(\d+(?:\s+koma\s+\d+)?)\s*mnt\b/gi, "$1 menit")
    .replace(/\b(\d+(?:\s+koma\s+\d+)?)\s*dtk\b/gi, "$1 detik")
    .replace(/\b(\d+(?:\s+koma\s+\d+)?)\s*ms\b/gi, "$1 milidetik")
    .replace(/\b(\d+(?:\s+koma\s+\d+)?)\s*bpm\b/gi, "$1 detak per menit")
    .replace(/\bkm\/j\b/gi, "kilometer per jam")
    .replace(/\bs\/d\b/gi, "sampai")
    .replace(/\bdll\.?\b/gi, "dan lain-lain")
    .replace(/\byg\b/gi, "yang")
    .replace(/\b(?:→|->)\b/g, " menjadi ")
    .replace(/\s+[–—]\s+/g, ", ")
    .replace(/\s+/g, " ")
    .trim();

  return s;
}

/**
 * Realistic, delta-driven Indonesian Morning / Midday / Evening / Night Brief composer
 * grounded in Gayuh's real office desk routine (08:00-16:00, Sat 08:00-14:00), 10-25m motorbike commute,
 * evening/Sunday AI/app side-projects, and afternoon/evening sports.
 */
export function composeRealisticIndonesianBrief182(opts: {
  slot: "morning_focus" | "midday_pacing" | "evening_wrap" | "night_recovery";
  dowIdx: number; // 0 = Minggu .. 6 = Sabtu
  dowName: string;
  readiness: number;
  avgSleep3d: number | null;
  todaySleepH: number | null;
  bedWib: string | null;
  wakeWib: string | null;
  deepMin: number | null;
  hrvToday: number | null;
  hrvMedian: number | null;
  sleepDebt7d: number | null;
  batasKopiWib: string;
  targetTidurWib: string;
  isUnfit: boolean;
  isTuesdayTennisDay: boolean;
}): {
  title: string;
  body: string;
  focusWindow: string;
  recommendedPrompt: string;
} {
  const {
    slot,
    dowIdx,
    dowName,
    readiness,
    avgSleep3d,
    todaySleepH,
    bedWib,
    wakeWib,
    deepMin,
    hrvToday,
    hrvMedian,
    sleepDebt7d,
    batasKopiWib,
    targetTidurWib,
    isUnfit,
    isTuesdayTennisDay,
  } = opts;

  const isSunday = dowIdx === 0;
  const isSaturday = dowIdx === 6;
  const slpH = todaySleepH ?? avgSleep3d;
  const slpHStr = slpH != null ? `${String(Math.round(slpH * 10) / 10).replace(".", ",")} jam` : null;
  const winTxt =
    bedWib && wakeWib
      ? `${bedWib}–${wakeWib} WIB${slpHStr ? ` (${slpHStr}${deepMin != null ? `, Deep ${deepMin} mnt` : ""})` : ""}`
      : slpHStr
      ? slpHStr
      : "belum tercatat penuh";

  const hrvTxt =
    hrvToday != null
      ? hrvMedian != null
        ? `, HRV ${Math.round(hrvToday)} ms (biasanya ${Math.round(hrvMedian)} ms)`
        : `, HRV ${Math.round(hrvToday)} ms`
      : "";

  if (slot === "morning_focus") {
    if (isSunday) {
      return {
        title: isUnfit
          ? `Minggu Santai · Kesiapan ${readiness}/100 (Bayar Tidur Dulu)`
          : `Minggu Segar · Kesiapan ${readiness}/100`,
        body: isUnfit
          ? `Tidur semalam ${winTxt}${hrvTxt}. Mumpung hari Minggu libur kantor, santai dulu pagi ini biar utang tidur berangsur lunas — sesi ngulik proyek AI/aplikasinya geser ke siang atau sore secukupnya.`
          : `Tidur semalam ${winTxt}${hrvTxt}. Badan segar di hari libur — enak buat santai pagi lalu lanjut eksplorasi proyek AI atau olahraga ringan tanpa dikejar jam kantor.`,
        focusWindow: "Minggu fleksibel (tanpa jam kantor)",
        recommendedPrompt:
          "Lihat kondisi pemulihanku pagi ini dan bantu atur pembagian waktu santai, olahraga, serta ngulik proyek AI di hari Minggu ini.",
      };
    }

    const endWork = isSaturday ? "14:00" : "16:00";
    const veryShort = slpH != null && slpH < 4.6;
    if (isUnfit) {
      return {
        title: `Pagi ${dowName} · Kesiapan ${readiness}/100 (Atur Ritme Kantor)`,
        body: `Tidur semalam ${winTxt}${hrvTxt}. Mumpung urutan kerjaan meja di kantor fleksibel, bereskan yang paling butuh ketelitian pagi ini selagi mata masih segar, sisanya cicil santai sampai jam ${endWork}${veryShort ? " — bawa motornya juga santai saja" : ""}.`,
        focusWindow: `08:00–11:00 WIB (kerjaan kantor yang butuh teliti)`,
        recommendedPrompt:
          "Kondisi tidurku lagi agak kurang, bantu atur ritme kerja meja di kantor hari ini dan saran apakah malam nanti sebaiknya istirahat penuh atau masih aman ngulik singkat.",
      };
    }

    return {
      title: `Pagi ${dowName} · Kesiapan ${readiness}/100 (Badan Stabil)`,
      body: `Tidur semalam cukup (${winTxt})${hrvTxt}. Badan enak buat jalani kerja kantor sampai jam ${endWork} — kerjaan meja yang agak rumit bisa kamu bereskan duluan sebelum makan siang.`,
      focusWindow: `08:00–11:30 WIB (kerjaan utama kantor)`,
      recommendedPrompt:
        "Cek ringkasan tidur dan kesiapan tubuhku pagi ini, plus gambaran energi buat olahraga sore atau lanjut proyek malam nanti.",
    };
  }

  if (slot === "midday_pacing") {
    if (isSunday) {
      return {
        title: `Siang Minggu · Kesiapan ${readiness}/100`,
        body: isUnfit
          ? `Kalau siang ini lagi ngulik proyek AI/aplikasi, kasih jeda istirahat mata dan jangan lupa tidur siang sebentar kalau ngantuk. Malam nanti usahakan tidur lebih awal.`
          : `Siang Minggu masih leluasa buat eksplorasi proyek. Kalau sore mau lari atau gerak badan, jaga minum air dan batasi kopi lewat jam ${batasKopiWib} WIB.`,
        focusWindow: "Eksplorasi santai Minggu siang",
        recommendedPrompt: "Bantu evaluasi sisa hari Minggu ini supaya besok Senin masuk kantor dalam kondisi segar.",
      };
    }

    if (isSaturday) {
      return {
        title: `Sabtu Siang · Sebentar Lagi Pulang Kantor (14:00 WIB)`,
        body: `Tinggal bereskan sisa kerjaan meja sebentar lagi sebelum pulang jam 14:00. Sore sampai malam nanti waktunya lebih longgar buat istirahat, olahraga sore, atau lanjut proyek.`,
        focusWindow: "12:30–14:00 WIB (penutup kantor Sabtu)",
        recommendedPrompt: "Bantu rencanakan sore dan malam Sabtu ini sesuai kondisi energiku hari ini.",
      };
    }

    return {
      title: `Siang ${dowName} · Istirahat & Paruh Kedua Kantor`,
      body: isUnfit
        ? `Istirahat makan siang dulu. Kalau mau cek singkat proyek di HP sebentar saja biar mata nggak makin lelah buat lanjut kerja kantor sampai jam 16:00 — kopi terakhir sebaiknya sebelum ${batasKopiWib} WIB.`
        : `Istirahat siang dulu; kalau mau cek singkat proyek masih aman, lalu tinggal tuntaskan sisa kerjaan meja sampai jam 16:00. Usahakan ngopi terakhir sebelum ${batasKopiWib} WIB.`,
      focusWindow: "13:00–16:00 WIB (paruh sore kantor)",
      recommendedPrompt: "Cek sisa energiku siang ini untuk sampai pulang kantor jam 16:00 dan rencana sore-malam nanti.",
    };
  }

  if (slot === "evening_wrap") {
    if (isTuesdayTennisDay) {
      return {
        title: `Selasa Sore · Lepas Jam Kantor & Jadwal Tenis`,
        body: `Kerjaan kantor hari ini beres. Kalau malam ini jadi main tenis, usahakan jangan selesai terlalu larut dan sempatkan pendinginan — dari rekaman Garmin-mu, tidur malam sehabis tenis Selasa sering di bawah 5 jam.`,
        focusWindow: `Sore–Malam (Tenis & wind-down ${targetTidurWib} WIB)`,
        recommendedPrompt: "Lihat kesiapan otot dan HRV-ku hari ini: seberapa kencang aman main tenis malam ini dan jam berapa sebaiknya mulai pendinginan?",
      };
    }

    if (isUnfit) {
      const debtStr = sleepDebt7d != null ? ` (utang tidur 7 hari sekitar ${String(sleepDebt7d).replace(".", ",")} jam)` : "";
      return {
        title: `Sore ${dowName} · Malam Ini Jangan Begadang`,
        body: `Sudah lepas jam kantor. Berhubung badan lagi kurang tidur${debtStr}, sore ini gerak ringan saja dan malam nanti ngulik proyek AI/aplikasinya tipis-tipis — usahakan mulai istirahat sekitar ${targetTidurWib} WIB.`,
        focusWindow: `Malam ringan · Target tidur ${targetTidurWib} WIB`,
        recommendedPrompt: "Badanku lagi agak utang tidur, bantu pilihkan 1 hal ringan saja kalau mau cek proyek malam ini supaya jam 22:30 sudah bisa istirahat.",
      };
    }

    return {
      title: `Sore ${dowName} · Waktu Lari Sore atau Ngulik Malam`,
      body: `Jam kantor selesai dan kondisi badan masih cukup oke (Kesiapan ${readiness}/100). Aman kalau mau lari sore dulu atau lanjut garap proyek AI/aplikasi malam nanti, asal mulai lepas layar mendekati ${targetTidurWib} WIB.`,
      focusWindow: `19:00–22:15 WIB (waktu proyek / olahraga)`,
      recommendedPrompt: "Kondisiku sore ini lebih pas dipakai lari sore dulu atau langsung fokus ngulik proyek malam ini?",
    };
  }

  // night_recovery (23:30 WIB)
  return {
    title: `Malam ${dowName} · Waktunya Tutup Layar`,
    body: `Sudah lewat jam setengah dua belas malam — simpan dulu kerjaan proyeknya biar otak turun tegangannya dan besok pagi bangun nggak berat${hrvToday != null ? ` (HRV terakhir ${Math.round(hrvToday)} ms)` : ""}.`,
    focusWindow: `Istirahat malam`,
    recommendedPrompt: "Catat singkat progres malam ini biar aku bisa langsung tidur tenang.",
  };
}
