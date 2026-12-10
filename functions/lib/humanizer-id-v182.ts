/**
 * Central 4-Layer Indonesian Humanizer & Real-Life Context Engine (v2.0.0 — 0 ms, $0 extra tokens)
 * Adapts the Before->After anti-AI-tell discipline of `blader/humanizer` specifically for everyday Bahasa Indonesia,
 * spoken Sherpa-ONNX phonetic normalization, and Gayuh's real daily design routine in Purwokerto.
 */

export const GAYUH_WORK_LIFE_CANON_HABITS_182: Array<{
  scope: "GLOBAL" | "BIOLAB" | "SYSTEM_ARCH";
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
    topicKey: "ritme_desain_dan_puncak_kampanye",
    statement:
      "Urutan kerja kantor harian fleksibel: pagi sampai siang fokus pekerjaan utama desain, siang sampai sore merampungkan pekerjaan yang ada; beban kerja selalu jauh lebih padat menjelang tanggal gajian/Payday setiap tanggal 25, menjelang kampanye tanggal kembar Double Date (1.1, 2.2 sampai 12.12), serta menjelang hari-hari besar seperti Natal & Tahun Baru (Nataru), Idul Fitri (Lebaran), 17 Agustus, Imlek, dan hari besar lainnya.",
  },
  {
    scope: "GLOBAL",
    topicKey: "rutinitas_berkendara_komuter",
    statement:
      "Berangkat dan pulang kerja naik motor jarak dekat–sedang di area Purwokerto sekitar 10–25 menit sekali jalan (event Garmin Move IQ Cycling otomatis tanpa sesi olahraga manual adalah Berkendara Motor dengan 0 beban kardio).",
  },
  {
    scope: "GLOBAL",
    topicKey: "jadwal_proyek_dan_olahraga",
    statement:
      "Proyek AI, aplikasi, dan otomasi pribadi digarap malam hari sepulang kerja serta sesi eksplorasi lebih panjang di hari Minggu (kadang hanya cek singkat saat istirahat siang); olahraga dilakukan sore atau malam sepulang kerja (lari sore dan tenis rutin Selasa malam).",
  },
  {
    scope: "BIOLAB",
    topicKey: "pemicu_tidur_dan_hrv_pribadi",
    statement:
      "Pemicu utama yang paling terasa menurunkan kualitas tidur dan HRV adalah tekanan pekerjaan/stres, beban pikiran menumpuk, dan kebiasaan begadang.",
  },
  {
    scope: "BIOLAB",
    topicKey: "target_olahraga_konsisten_aman",
    statement:
      "Target olahraga utama adalah menjaga konsistensi lari 2-3 kali seminggu ditambah tenis rutin setiap Selasa malam tanpa memicu kelelahan berlebih.",
  },
  {
    scope: "SYSTEM_ARCH",
    topicKey: "batas_jam_ngoprek_malam_dan_gaya_ringkas",
    statement:
      "Batasi sesi ngoprek proyek AI/aplikasi malam di hari kerja maksimal sekitar pukul 21:30-22:00 WIB agar tidak kebablasan begadang, dan gunakan gaya jawaban asisten yang ringkas, aktif, serta langsung ke inti.",
  },
];

export const HUMANIZER_ID_PROMPT_SPEC_182 = `
## PANDUAN BAHASA MANUSIA INDONESIA ALAMI & KONTEKS HIDUP NYATA (ANTI-BAHASA-AI v2.0.0)
1. GAYA BICARA MANUSIA ASLI & LANGSUNG KE INTI:
   - Tulis dengan Bahasa Indonesia sehari-hari yang ringkas, aktif, jernih, dan langsung ke inti seperti rekan cerdas yang mengenal Gayuh (konsisten memakai "kamu" dan "aku", DILARANG mencampur "saya"/"Anda" dengan "-mu").
   - DILARANG memakai struktur klise AI terjemahan Inggris:
     * Salah: "Bukan sekadar X, melainkan Y" -> Benar: sebutkan langsung fungsinya apa adanya.
     * Salah: "Penting untuk dicatat bahwa..." / "Hal ini menunjukkan bahwa..." / "Secara keseluruhan, dapat disimpulkan..." -> Benar: langsung masuk ke fakta atau angkanya.
     * Salah: "Manfaatkan jendela fokus emas" / "ketajaman korteks pagi" / "kapasitas kognitif puncak" / "pilihan yang didukung bukti" / "keseimbangan segar-lelah" / "Ini bukan tentang kamu" -> Benar: "garap kerjaan desain utama pagi ini selagi mata masih segar", "kondisi badan belum pulih penuh".
     * Jangan menabur tanda pisah panjang (em-dash "—") berlebihan atau membuat penutup motivasi klise.
2. KONTEKS KESEHARIAN GAYUH YANG SEBENARNYA (JANGAN SALAH ASUMSI):
   - Jam 08:00–16:00 WIB (Senin–Jumat) dan 08:00–14:00 WIB (Sabtu) adalah jam kerja kantor desain (pagi–siang fokus desain utama, siang–sore merampungkan tugas berjalan, dan jauh lebih padat menjelang Payday tgl 25, Double Date 1.1–12.12, Nataru, Lebaran, dan hari besar), dengan komuter naik motor 10–25 menit (Move IQ Cycling otomatis = Berkendara Motor, 0 beban kardio).
   - Proyek AI/aplikasi pribadi digarap MALAM hari sepulang kerja (dengan rem berhenti hari kerja maksimal pukul 21:30–22:00 WIB agar tidak kebablasan begadang) atau lebih panjang di hari MINGGU. Olahraga dilakukan SORE/MALAM (lari 2–3x seminggu + tenis Selasa malam tanpa kelelahan berlebih).
   - Saat merangkum link Instagram/YouTube/X/Web atau menjawab pertanyaan teknis/umum, jawab intinya secara ringkas tanpa memaksakan kaitan ke HRV, tidur, atau jadwal kerja kecuali memang relevan langsung.`;

function humanizeProseChunkOnly(chunk: string): string {
  if (!chunk) return "";
  let s = chunk;

  s = s.replace(
    /^(?:Tentu(?: saja)?!?\s*|Baik,?\s*|Pertanyaan (?:yang )?(?:sangat )?(?:bagus|menarik|tepat)[!.]?\s*)?(?:Mari kita (?:bedah|bahas|lihat|analisis)[^.\n]*\.\s*|Penting untuk dicatat bahwa\s+|Perlu diketahui bahwa\s+)/i,
    ""
  );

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

  s = s.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n");
  return s;
}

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

export function toSpokenIndonesianTts182(raw: string): string {
  if (!raw) return "";
  let s = humanizeIndonesianProse182(raw, false)
    .replace(/`{3,}[\s\S]*?`{3,}/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => String(b || a || ""))
    .replace(/^\s*\|[\s\-:|]+\|\s*$/gm, " ")
    .replace(/[#*_`>~|✦•]/g, " ");

  s = s.replace(
    /\b(\d{1,2})[:.](\d{2})\s*(?:→|->|–|—|-|s\/d|sampai)\s*(\d{1,2})[:.](\d{2})(?:\s*WIB)?\b/gi,
    (_, h1, m1, h2, m2) => `${fmtSpokenClock(h1, m1)} sampai ${fmtSpokenClock(h2, m2)} WIB`
  );
  s = s.replace(/\b(\d{1,2})[:.](\d{2})\s*WIB\b/gi, (_, h, m) => `${fmtSpokenClock(h, m)} WIB`);
  s = s.replace(/\b(\d{1,3})\s*\/\s*100\b/g, "$1 dari 100");
  s = s.replace(/±\s*(\d+)/g, "kurang lebih $1");
  s = s.replace(/(\d+)\s*%/g, "$1 persen");
  s = s.replace(/\b(\d+),(\d+)\b/g, "$1 koma $2");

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

export function composeRealisticIndonesianBrief182(opts: {
  slot: "morning_focus" | "midday_pacing" | "evening_wrap" | "night_recovery";
  dowIdx: number;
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
  activeCampaignLabel?: string | null;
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
    activeCampaignLabel,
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
        ? `, HRV ${Math.round(hrvToday)} ms (median ${Math.round(hrvMedian)} ms)`
        : `, HRV ${Math.round(hrvToday)} ms`
      : "";
  const campNote = activeCampaignLabel ? ` Periode ${activeCampaignLabel} biasanya padat aset desain —` : "";

  if (slot === "morning_focus") {
    if (isSunday) {
      return {
        title: isUnfit
          ? `Minggu Santai · Kesiapan ${readiness}/100 (Bayar Tidur Dulu)`
          : `Minggu Segar · Kesiapan ${readiness}/100`,
        body: isUnfit
          ? `Tidur semalam ${winTxt}${hrvTxt}. Mumpung hari Minggu libur kantor, santai dulu pagi ini biar utang tidur berangsur lunas — sesi ngulik proyek AI/aplikasinya geser ke siang atau sore secukupnya.`
          : `Tidur semalam ${winTxt}${hrvTxt}. Badan segar di hari libur — enak buat santai pagi lalu lanjut eksplorasi proyek AI atau lari ringan tanpa dikejar jam kantor.`,
        focusWindow: "Minggu fleksibel (tanpa jam kantor)",
        recommendedPrompt:
          "Lihat kondisi pemulihanku pagi ini dan bantu atur pembagian waktu santai, olahraga, serta ngulik proyek AI di hari Minggu ini.",
      };
    }

    const endWork = isSaturday ? "14:00" : "16:00";
    if (isUnfit) {
      return {
        title: `Pagi ${dowName} · Kesiapan ${readiness}/100 (Atur Ritme Desain)`,
        body: `Tidur semalam ${winTxt}${hrvTxt}.${campNote} Garap desain utama yang paling butuh ketelitian pagi ini selagi mata masih segar, sisanya rapikan bertahap sampai jam ${endWork}.`,
        focusWindow: `08:00–11:30 WIB (fokus desain utama)`,
        recommendedPrompt:
          "Kondisi tidurku lagi agak kurang, bantu atur ritme kerja desain di kantor hari ini dan saran apakah malam nanti sebaiknya istirahat penuh sebelum 21:30 WIB.",
      };
    }

    return {
      title: `Pagi ${dowName} · Kesiapan ${readiness}/100 (Badan Stabil)`,
      body: `Tidur semalam cukup (${winTxt})${hrvTxt}.${campNote} Badan enak buat fokus desain utama pagi–siang lalu merampungkan sisa antrean kerjaan sampai jam ${endWork}.`,
      focusWindow: `08:00–12:00 WIB (fokus desain utama)`,
      recommendedPrompt:
        "Cek ringkasan tidur dan kesiapan tubuhku pagi ini, plus gambaran energi buat lari sore atau lanjut proyek malam sebelum 21:30 WIB.",
    };
  }

  if (slot === "midday_pacing") {
    if (isSunday) {
      return {
        title: `Siang Minggu · Kesiapan ${readiness}/100`,
        body: isUnfit
          ? `Kalau siang ini lagi ngulik proyek AI/aplikasi, kasih jeda istirahat mata dan tidur siang sebentar kalau ngantuk. Malam nanti tidur lebih awal.`
          : `Siang Minggu masih leluasa buat eksplorasi proyek. Kalau sore mau lari, jaga hidrasi dan batasi kopi lewat jam ${batasKopiWib} WIB.`,
        focusWindow: "Eksplorasi santai Minggu siang",
        recommendedPrompt: "Bantu evaluasi sisa hari Minggu ini supaya besok Senin masuk kantor dalam kondisi segar.",
      };
    }

    if (isSaturday) {
      return {
        title: `Sabtu Siang · Sebentar Lagi Pulang Kantor (14:00 WIB)`,
        body: `Tinggal merampungkan sisa kerjaan sebentar lagi sebelum pulang jam 14:00. Sore sampai malam nanti lebih longgar buat istirahat, lari sore, atau lanjut proyek.`,
        focusWindow: "12:30–14:00 WIB (penutup kantor Sabtu)",
        recommendedPrompt: "Bantu rencanakan sore dan malam Sabtu ini sesuai kondisi energiku hari ini.",
      };
    }

    return {
      title: `Siang ${dowName} · Istirahat & Paruh Sore Kantor`,
      body: isUnfit
        ? `Istirahat makan siang dulu. Cek singkat proyek di HP sebentar saja, lanjut rampungkan pekerjaan yang ada sampai jam 16:00 — kopi terakhir sebaiknya sebelum ${batasKopiWib} WIB.`
        : `Istirahat siang dulu; siang sampai sore jam 16:00 tinggal merampungkan pekerjaan desain yang berjalan. Ngopi terakhir usahakan sebelum ${batasKopiWib} WIB.`,
      focusWindow: "13:00–16:00 WIB (merampungkan pekerjaan kantor)",
      recommendedPrompt: "Cek sisa energiku siang ini untuk sampai pulang kantor jam 16:00 dan rencana sore-malam nanti.",
    };
  }

  if (slot === "evening_wrap") {
    if (isTuesdayTennisDay) {
      return {
        title: `Selasa Sore · Lepas Jam Kantor & Jadwal Tenis`,
        body: `Kerjaan kantor hari ini beres. Kalau malam ini main tenis, jaga intensitas tetap aman tanpa kelelahan berlebih dan sempatkan pendinginan agar tidur malam tidak kepotong di bawah 5 jam.`,
        focusWindow: `Sore–Malam (Tenis rutin & wind-down ${targetTidurWib} WIB)`,
        recommendedPrompt: "Lihat kesiapan otot dan HRV-ku hari ini: seberapa kencang aman main tenis malam ini dan jam berapa sebaiknya mulai pendinginan?",
      };
    }

    if (isUnfit) {
      const debtStr = sleepDebt7d != null ? ` (utang tidur 7 hari sekitar ${String(sleepDebt7d).replace(".", ",")} jam)` : "";
      return {
        title: `Sore ${dowName} · Rem Ngoprek Maks 21:30 WIB`,
        body: `Sudah lepas jam kantor. Berhubung badan lagi kurang tidur${debtStr}, sore ini gerak ringan saja dan batasi ngoprek proyek maksimal jam 21:30 WIB supaya bisa tidur sekitar ${targetTidurWib} WIB.`,
        focusWindow: `Malam ringan · Rem ngoprek 21:30 WIB`,
        recommendedPrompt: "Badanku lagi agak utang tidur, bantu pilihkan 1 hal ringan saja kalau mau cek proyek malam ini supaya jam 21:30 sudah tutup layar.",
      };
    }

    return {
      title: `Sore ${dowName} · Lari Sore atau Ngoprek s/d 21:45 WIB`,
      body: `Jam kantor selesai dan kondisi badan cukup oke (Kesiapan ${readiness}/100). Aman buat lari sore atau lanjut garap proyek malam ini, dengan rem berhenti ngoprek sekitar 21:30–22:00 WIB.`,
      focusWindow: `19:00–21:45 WIB (waktu proyek / olahraga)`,
      recommendedPrompt: "Kondisiku sore ini lebih pas dipakai lari sore dulu atau langsung fokus ngoprek proyek sampai jam 21:45 WIB?",
    };
  }

  return {
    title: `Malam ${dowName} · Lewat Batas Ngoprek Malam`,
    body: `Sudah lewat batas ngoprek malam — tutup layar dulu supaya beban pikiran turun dan HRV besok pagi pulih${hrvToday != null ? ` (HRV terakhir ${Math.round(hrvToday)} ms)` : ""}.`,
    focusWindow: `Istirahat malam`,
    recommendedPrompt: "Catat singkat progres malam ini biar aku bisa langsung tidur tenang.",
  };
}
