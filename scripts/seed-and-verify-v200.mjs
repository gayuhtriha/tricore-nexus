#!/usr/bin/env node
/**
 * TriCore Nexus v2.0.0 — Post-Deploy Idempotent Seeder & Zero-Anthropic Live Production Verifier
 * Seeds Gayuh's 4 [PINNED] Global Memory Rules, purges QA residue, verifies Peak Campaign Calendar (12.12),
 * Obsidian Konstelasi.canvas & Brankas.base, and asserts $0.00000 Anthropic spend delta.
 */
import crypto from "node:crypto";

const BASE_URL = (process.env.NEXUS_BASE_URL || "https://tricore-nexus.pages.dev").replace(/\/+$/, "");
const HMAC_SECRET = (process.env.DEVICE_HMAC_SECRET || "").trim();
const UA =
  "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)";

if (!HMAC_SECRET) {
  console.error("Missing DEVICE_HMAC_SECRET env var for v2.0.0 post-deploy seed & verification.");
  process.exit(1);
}

async function signedJson(path, method = "GET", bodyObj = null) {
  const rawBody = bodyObj ? JSON.stringify(bodyObj) : "";
  const ts = String(Date.now());
  const sig = crypto.createHmac("sha256", HMAC_SECRET).update(`${ts}.${rawBody}`).digest("hex");
  const headers = {
    "User-Agent": UA,
    "X-Nexus-Timestamp": ts,
    "X-Nexus-Signature": sig,
  };
  if (bodyObj) headers["Content-Type"] = "application/json; charset=utf-8";
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: bodyObj ? rawBody : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response (${res.status}) from ${path}: ${text.slice(0, 300)}`);
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} on ${path}: ${JSON.stringify(json)}`);
  }
  return { status: res.status, json };
}

const PINNED_RULES = [
  [
    "GLOBAL",
    "ritme_desain_dan_puncak_kampanye",
    "[PINNED] Urutan kerja kantor harian fleksibel: pagi sampai siang fokus pekerjaan utama desain, siang sampai sore merampungkan pekerjaan yang ada; beban kerja selalu jauh lebih padat menjelang tanggal gajian/Payday setiap tanggal 25, menjelang kampanye tanggal kembar Double Date (1.1, 2.2 sampai 12.12), serta menjelang hari-hari besar seperti Natal & Tahun Baru (Nataru), Idul Fitri (Lebaran), 17 Agustus, Imlek, dan hari besar lainnya.",
  ],
  [
    "BIOLAB",
    "pemicu_tidur_dan_hrv_pribadi",
    "[PINNED] Pemicu utama yang paling terasa menurunkan kualitas tidur dan HRV adalah tekanan pekerjaan/stres, beban pikiran menumpuk, dan kebiasaan begadang.",
  ],
  [
    "BIOLAB",
    "target_olahraga_konsisten_aman",
    "[PINNED] Target olahraga utama adalah menjaga konsistensi lari 2-3 kali seminggu ditambah tenis rutin setiap Selasa malam tanpa memicu kelelahan berlebih.",
  ],
  [
    "SYSTEM_ARCH",
    "batas_jam_ngoprek_malam_dan_gaya_ringkas",
    "[PINNED] Batasi sesi ngoprek proyek AI/aplikasi malam di hari kerja maksimal sekitar pukul 21:30-22:00 WIB agar tidak kebablasan begadang, dan gunakan gaya jawaban asisten yang ringkas, aktif, serta langsung ke inti.",
  ],
];

async function main() {
  let admBefore = null;
  for (let attempt = 1; attempt <= 8; attempt++) {
    const r = await signedJson("/v1/vault-admin", "GET");
    admBefore = r.json;
    if (admBefore?.version === "2.0.0") break;
    await new Promise((res) => setTimeout(res, 4000));
  }
  const anthBefore = Number(admBefore?.wallet_telemetry?.anthropic_remaining_usd ?? 5.0);

  const seeded = [];
  for (const [domain_scope, topic_key, rule_statement] of PINNED_RULES) {
    const { json } = await signedJson("/v1/vault-admin", "POST", {
      action: "ADD_HABIT",
      domain_scope,
      topic_key,
      rule_statement,
    });
    seeded.push({
      topic_key,
      domain_scope,
      ok: Boolean(json.ok),
      version: json.version,
      unchanged: Boolean(json.unchanged),
    });
  }

  await signedJson("/v1/vault-admin", "POST", { action: "PURGE_QA_PROBES" });
  await signedJson("/v1/vault-admin", "POST", { action: "CONSOLIDATE_MEMORY_VAULT" });

  const coachRes = await signedJson("/v1/proactive-coach?refresh=1", "GET");
  const wikiRes = await signedJson("/v1/wiki-graph", "GET");
  const admAfterRes = await signedJson("/v1/vault-admin", "GET");

  const anthAfter = Number(admAfterRes.json?.wallet_telemetry?.anthropic_remaining_usd ?? 5.0);
  const anthDelta = Number(Math.max(0, anthBefore - anthAfter).toFixed(6));
  const extraPaths = (wikiRes.json?.obsidian_extra_files || []).map((f) => f.path);
  const qaResidue = (admAfterRes.json?.habits || []).filter((h) =>
    String(h?.rule_statement || "").includes("[QA_")
  );

  const audit = {
    executed_via: "live_signed_hmac",
    vault_admin_version: admAfterRes.json?.version,
    seeded_pinned_rules: seeded,
    active_habits_total: (admAfterRes.json?.habits || []).length,
    proactive_coach_http: coachRes.status,
    proactive_coach_version: coachRes.json?.version,
    active_campaigns_detected_today:
      coachRes.json?.active_campaigns || coachRes.json?.pulse?.active_campaigns || [],
    wiki_graph_http: wikiRes.status,
    wiki_graph_version: wikiRes.json?.version,
    wiki_total_nodes: wikiRes.json?.stats?.total_nodes ?? 0,
    konstelasi_canvas_present: extraPaths.includes("Konstelasi.canvas"),
    brankas_base_present: extraPaths.includes("Brankas.base"),
    qa_residue_count: qaResidue.length,
    anthropic_remaining_before_usd: anthBefore,
    anthropic_remaining_after_usd: anthAfter,
    anthropic_delta_usd: anthDelta,
  };

  if (!audit.konstelasi_canvas_present || !audit.brankas_base_present) {
    throw new Error(`Obsidian extra files missing: ${JSON.stringify(extraPaths)}`);
  }
  if (audit.qa_residue_count !== 0) {
    throw new Error(`QA residue remained: ${audit.qa_residue_count}`);
  }
  if (audit.anthropic_delta_usd > 0.00001) {
    throw new Error(`Unexpected Anthropic spend delta: $${audit.anthropic_delta_usd}`);
  }

  console.log(`[V200_LIVE_AUDIT_JSON]${JSON.stringify(audit)}[/V200_LIVE_AUDIT_JSON]`);
}

main().catch((err) => {
  console.error("v2.0.0 seed & verification failed:", err);
  process.exit(1);
});
