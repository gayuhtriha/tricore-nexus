#!/usr/bin/env node
/**
 * Tri-Core Nexus v1.0 — Deterministic Live E2E Production Probe
 * Reads NEXUS_BASE_URL, DEVICE_HMAC_SECRET, and BIOLAB_SYNC_TOKEN strictly from environment variables.
 */
import crypto from "node:crypto";

const BASE_URL = (process.env.NEXUS_BASE_URL || "").replace(/\/+$/, "");
const HMAC_SECRET = process.env.DEVICE_HMAC_SECRET || "";
const BIOLAB_TOKEN = process.env.BIOLAB_SYNC_TOKEN || "";
const UA =
  "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)";

if (!BASE_URL || !HMAC_SECRET || !BIOLAB_TOKEN) {
  console.error("Missing required env vars: NEXUS_BASE_URL, DEVICE_HMAC_SECRET, BIOLAB_SYNC_TOKEN");
  process.exit(1);
}

function signHmac(ts, rawBody) {
  return crypto.createHmac("sha256", HMAC_SECRET).update(`${ts}.${rawBody}`).digest("hex");
}

async function signedRequest(path, method = "GET", bodyObj = null, extraHeaders = {}) {
  const rawBody = bodyObj ? JSON.stringify(bodyObj) : "";
  const ts = String(Date.now());
  const sig = signHmac(ts, rawBody);
  const headers = {
    "User-Agent": UA,
    "X-Nexus-Timestamp": ts,
    "X-Nexus-Signature": sig,
    ...extraHeaders,
  };
  if (bodyObj) headers["Content-Type"] = "application/json";
  return fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: bodyObj ? rawBody : undefined,
  });
}

function countWords(s) {
  return String(s || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

async function main() {
  const report = {
    base_url: BASE_URL,
    tested_at: new Date().toISOString(),
    gates: {},
  };

  console.log("=== GATE 1: Unauthorized HMAC Rejection (HTTP 401) ===");
  const unauthRes = await fetch(`${BASE_URL}/v1/nexus-stream`, {
    method: "POST",
    headers: { "User-Agent": UA, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: "unauthorized probe" }),
  });
  console.log("Unauthenticated HTTP status:", unauthRes.status);
  if (unauthRes.status !== 401) {
    throw new Error(`Gate 1 FAILED: expected 401, got ${unauthRes.status}`);
  }
  report.gates.gate1_hmac_401 = { pass: true, status: unauthRes.status };

  console.log("\n=== GATE 2 & 3: Two-Phase NDJSON + All 4 Asymmetric Synthesis Artifacts ===");
  const streamRes = await signedRequest("/v1/nexus-stream", "POST", {
    prompt:
      "Rancang strategi optimasi arsitektur produksi 200 video Claymation Tier Pro berbasis Supabase + Cloudflare R2 + Colab L4, lalu cetak keempat artefak lengkap (PDF, Storyboard PNG, Diagram SVG, dan Bundel Kode ZIP).",
    force_council: true,
    requested_artifacts: ["PDF_DOC", "IMAGE_VISUAL", "SVG_DIAGRAM", "CODE_ZIP"],
  });
  if (streamRes.status !== 200) {
    const errText = await streamRes.text();
    throw new Error(`Gate 2 FAILED: /v1/nexus-stream returned ${streamRes.status}: ${errText}`);
  }
  const ndjsonRaw = await streamRes.text();
  const lines = ndjsonRaw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length !== 2) {
    throw new Error(`Gate 2 FAILED: expected 2 NDJSON lines, got ${lines.length}: ${ndjsonRaw}`);
  }
  const phase1 = JSON.parse(lines[0]);
  const phase2 = JSON.parse(lines[1]);

  if (phase1.phase !== "FAST_ACK" || phase2.phase !== "FINAL_CARD") {
    throw new Error(`Gate 2 FAILED: unexpected phases ${phase1.phase} -> ${phase2.phase}`);
  }
  const surfaceWords =
    countWords(phase2.surface?.headline) +
    (phase2.surface?.bullets || []).reduce((acc, b) => acc + countWords(b), 0);
  console.log(
    `NDJSON OK: trace=${phase2.trace_id}, lead=${phase2.lead_model}, critic=${phase2.critic_model}, surfaceWords=${surfaceWords}`
  );
  if (surfaceWords >= 60) {
    throw new Error(`Clean Surface Gate FAILED: ${surfaceWords} words >= 60`);
  }
  report.gates.gate2_ndjson_stream = {
    pass: true,
    trace_id: phase2.trace_id,
    lead_model: phase2.lead_model,
    critic_model: phase2.critic_model,
    surface_words: surfaceWords,
  };

  const artifacts = phase2.artifacts || [];
  if (artifacts.length !== 4) {
    throw new Error(`Gate 3 FAILED: expected 4 artifacts, got ${artifacts.length}`);
  }

  const verifiedArtifacts = [];
  for (const art of artifacts) {
    const dlRes = await fetch(art.downloadUrl, { headers: { "User-Agent": UA } });
    const buf = Buffer.from(await dlRes.arrayBuffer());
    console.log(
      ` - Artifact ${art.kind} (${art.fileName}): HTTP ${dlRes.status}, bytes=${buf.length}, ct=${dlRes.headers.get("content-type")}`
    );
    if (dlRes.status !== 200 || buf.length === 0) {
      throw new Error(`Gate 3 FAILED for ${art.kind}: status=${dlRes.status}, bytes=${buf.length}`);
    }
    if (art.kind === "PDF_DOC" && buf.subarray(0, 4).toString("ascii") !== "%PDF") {
      throw new Error("Invalid PDF magic header");
    }
    if (
      art.kind === "IMAGE_VISUAL" &&
      !(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
    ) {
      throw new Error("Invalid PNG magic header");
    }
    if (art.kind === "SVG_DIAGRAM" && !buf.toString("utf8").trim().startsWith("<svg")) {
      throw new Error("Invalid SVG markup");
    }
    if (art.kind === "CODE_ZIP" && !(buf[0] === 0x50 && buf[1] === 0x4b)) {
      throw new Error("Invalid ZIP PK magic header");
    }
    verifiedArtifacts.push({
      kind: art.kind,
      fileName: art.fileName,
      httpStatus: dlRes.status,
      bytes: buf.length,
      contentType: dlRes.headers.get("content-type"),
    });
  }
  report.gates.gate3_artifacts = { pass: true, items: verifiedArtifacts };

  console.log("\n=== GATE 4: BioLab Governor Sync (/v1/biolab-sync) ===");
  const bioRes = await fetch(`${BASE_URL}/v1/biolab-sync`, {
    method: "POST",
    headers: {
      "User-Agent": UA,
      "Content-Type": "application/json",
      "X-Biolab-Token": BIOLAB_TOKEN,
    },
    body: JSON.stringify({
      device_profile: "Forerunner 965",
      hrv_overnight_ms: 66.4,
      hrv_status: "BALANCED",
      rhr_bpm: 50,
      recovery_sleep_score: 86,
      training_load_acwr: 1.05,
      readiness_index: 88,
    }),
  });
  const bioJson = await bioRes.json();
  console.log("BioLab sync HTTP:", bioRes.status, "readiness:", bioJson?.biolab?.readiness_index);
  if (bioRes.status !== 200 || !bioJson.ok) {
    throw new Error(`Gate 4 FAILED: ${JSON.stringify(bioJson)}`);
  }
  report.gates.gate4_biolab_sync = {
    pass: true,
    status: bioRes.status,
    readiness_index: bioJson.biolab.readiness_index,
    interruption_threshold: bioJson.governor.interruption_threshold,
  };

  console.log("\n=== GATE 5: Obsidian Web Vault Console & Audit Ledger ===");
  const webRes = await fetch(`${BASE_URL}/`, { headers: { "User-Agent": UA } });
  const webHtml = await webRes.text();
  if (webRes.status !== 200 || !webHtml.includes("TRI-CORE NEXUS")) {
    throw new Error(`Gate 5 Web Console FAILED: HTTP ${webRes.status}`);
  }
  const admRes = await signedRequest("/v1/vault-admin", "GET");
  const admJson = await admRes.json();
  console.log(
    "Web Console HTTP:",
    webRes.status,
    "| Vault Admin HTTP:",
    admRes.status,
    "| Ledger count:",
    admJson?.system_audit_ledger?.length
  );
  if (admRes.status !== 200 || !Array.isArray(admJson.system_audit_ledger) || admJson.system_audit_ledger.length === 0) {
    throw new Error("Gate 5 Audit Ledger FAILED");
  }
  report.gates.gate5_web_vault_and_ledger = {
    pass: true,
    web_status: webRes.status,
    admin_status: admRes.status,
    ledger_entries: admJson.system_audit_ledger.length,
  };

  console.log("\n=== ALL 5 PRODUCTION E2E GATES PASSED 100%! ===");
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("E2E VERIFICATION FAILED:", err);
  process.exit(1);
});
