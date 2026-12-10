import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const ROOT = process.cwd();

function loadTsModule(relPath, extraMocks = {}) {
  const fullPath = path.join(ROOT, relPath);
  const src = fs.readFileSync(fullPath, "utf8");
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const mod = { exports: {} };
  const customRequire = (spec) => {
    if (spec in extraMocks) return extraMocks[spec];
    if (spec.startsWith(".")) {
      const base = path.resolve(path.dirname(fullPath), spec);
      const tsCandidate = fs.existsSync(base + ".ts") ? base + ".ts" : path.join(base, "index.ts");
      return loadTsModule(path.relative(ROOT, tsCandidate), extraMocks);
    }
    throw new Error("Unexpected external import in hermetic test: " + spec);
  };
  const fn = new Function("exports", "require", "module", "__filename", "__dirname", transpiled);
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const mocks = {
  "../humanizer-id-v182": { HUMANIZER_ID_PROMPT_SPEC_182: "", humanizeIndonesianProse182: (s) => s },
  "../r2-vision-pdf-v160": {
    isAllowedPublicR2Key160: (k) => typeof k === "string" && (k.startsWith("uploads/") || k.startsWith("artifacts/")),
  },
};

test("1. Modular <600-line discipline on synapse-v142-engine.ts and all engine/* modules", () => {
  const engineBarrel = path.join(ROOT, "functions/lib/synapse-v142-engine.ts");
  const engineDir = path.join(ROOT, "functions/lib/engine");
  const files = [engineBarrel, ...fs.readdirSync(engineDir).filter((f) => f.endsWith(".ts")).map((f) => path.join(engineDir, f))];
  assert.ok(files.length >= 15, "Expected at least 15 modular engine files");
  for (const fp of files) {
    const lines = fs.readFileSync(fp, "utf8").split(/\r?\n/).length;
    assert.ok(lines < 600, `${path.relative(ROOT, fp)} exceeded 600 lines (${lines})`);
  }
});

test("2. TOON serializer achieves >=35% token/char reduction vs JSON while preserving values", () => {
  const { encodeToonTable190 } = loadTsModule("functions/lib/engine/toon-and-compactor.ts", mocks);
  const sampleDays = Array.from({ length: 14 }, (_, i) => ({
    tgl: `2026-12-${String(i + 1).padStart(2, "0")}`,
    hrv: 58 + (i % 7),
    rhr: 51 - (i % 3),
    tidur_j: 7.2,
    skor: 82,
    mulai_wib: "22:40",
    bangun_wib: "05:52",
    deep_m: 84,
    rem_m: 96,
    stres: 26,
  }));
  const jsonStr = JSON.stringify(sampleDays);
  const toonStr = encodeToonTable190(
    "garmin_14h",
    ["tgl", "hrv", "rhr", "tidur_j", "skor", "mulai_wib", "bangun_wib", "deep_m", "rem_m", "stres"],
    sampleDays
  );
  const savingsPct = ((jsonStr.length - toonStr.length) / jsonStr.length) * 100;
  assert.ok(savingsPct >= 35, `Expected >=35% savings, got ${savingsPct.toFixed(1)}%`);
  assert.ok(toonStr.includes("garmin_14h[14]{tgl,hrv,rhr"), "Header missing");
  assert.ok(toonStr.includes("2026-12-01,58,51,7.2,82,22:40,05:52,84,96,26"), "Row data altered");
});

test("3. SimHash dynamic deduplicator strips near-duplicate RAG snippets without mutating unique facts", () => {
  const { dedupDynamicLinesSimHash190 } = loadTsModule("functions/lib/engine/toon-and-compactor.ts", mocks);
  const input = [
    "- Jadwal Kerja (kemiripan 91%): Gayuh bekerja di kantor jam 08:00 sampai 16:00 WIB dengan urutan fleksibel.",
    "- Jadwal Kerja (kemiripan 88%): Gayuh bekerja di kantor jam 08:00 sampai 16:00 WIB dengan urutan cukup fleksibel.",
    "- Olahraga Selasa: Rutin bermain tenis setiap hari Selasa sore atau malam.",
  ];
  const out = dedupDynamicLinesSimHash190(input, 10, 8);
  assert.equal(out.length, 2);
  assert.ok(out[1].includes("tenis"));
});

test("4. Defuddle HTML-to-Markdown strips nav/footer/cookie clutter and keeps code + tables intact", () => {
  const { defuddleHtmlToMarkdown190 } = loadTsModule("functions/lib/engine/defuddle-web.ts", mocks);
  const noisyHtml = `
    <html><head><title>Panduan Optimasi Edge</title></head>
    <body>
      <nav><a href="/a">Home</a> <a href="/b">Pricing</a> <a href="/c">Login</a></nav>
      <div class="cookie-banner">Accept all cookies to continue browsing</div>
      <article>
        <h1>Arsitektur Frugal</h1>
        <p>Gunakan format ringkas untuk memangkas biaya token harian.</p>
        <pre><code class="language-ts">const hemat = true;</code></pre>
        <table><tr><th>Format</th><th>Hemat</th></tr><tr><td>TOON</td><td>42%</td></tr></table>
      </article>
      <footer>All rights reserved 2026</footer>
    </body></html>`;
  const res = defuddleHtmlToMarkdown190(noisyHtml);
  assert.equal(res.title, "Panduan Optimasi Edge");
  assert.ok(!res.markdown.includes("Accept all cookies"));
  assert.ok(!res.markdown.includes("Pricing"));
  assert.ok(res.markdown.includes("```ts\nconst hemat = true;\n```"));
  assert.ok(res.markdown.includes("| Format | Hemat |"));
});

test("5. Frugal Router NEVER auto-triggers claude-sonnet-5-5 or 2-model double-billing, and honors manual Sonnet selection", () => {
  const { routeModel150 } = loadTsModule("functions/lib/engine/wallet-and-router.ts", mocks);
  const longTech = "Tolong analisis dan evaluasi secara mendalam strategi arsitektur sistem distributed cache serta perbaiki struktur algoritma pencarian graf supaya latensi di bawah lima puluh milidetik tanpa pemborosan memori server.";
  const rTech = routeModel150(longTech, "auto", "text", [], null, null, false, false, false);
  assert.notEqual(rTech.primaryId, "claude-sonnet-5-5");
  assert.equal(rTech.primaryId, "gemini-3.5-flash-lite");
  assert.equal(rTech.secondaryId, null);

  const rVoicePub = routeModel150("Jelaskan singkat bedanya protokol WebSocket dan Server-Sent Events.", "auto", "voice");
  assert.equal(rVoicePub.primaryId, "gemini-3.5-flash-lite");

  const rPrivComp = routeModel150("Analisis dan bandingkan kualitas tidurku minggu ini vs minggu lalu beserta HRV-ku.", "auto", "text");
  assert.equal(rPrivComp.primaryId, "gpt-6-luna");
  assert.equal(rPrivComp.secondaryId, null);

  const rVisCapped = routeModel150("Baca foto hasil lab ini", "auto", "text", [], null, null, true, true, true);
  assert.equal(rVisCapped.primaryId, "gpt-6-luna");

  const rManualSonnet = routeModel150("Bedah kode ini", "claude-sonnet-5-5", "text");
  assert.equal(rManualSonnet.primaryId, "claude-sonnet-5-5");
});

test("6. Automatic WIB Peak Campaign Calendar detects Double Date 12.12, Payday 25th, and Nataru accurately", () => {
  const { detectPeakWorkloadWindowWib200 } = loadTsModule("functions/lib/engine/calendar-and-graph-rag.ts", mocks);
  // 2026-12-10 WIB -> H-2 Double Date 12.12
  const dec10 = detectPeakWorkloadWindowWib200(Date.parse("2026-12-10T04:00:00Z"));
  assert.equal(dec10.isPeakWindow, true);
  assert.ok(dec10.activeCampaigns.some((c) => c.includes("12.12")));

  // 2026-12-22 WIB -> Payday 25th + Nataru overlap
  const dec22 = detectPeakWorkloadWindowWib200(Date.parse("2026-12-22T04:00:00Z"));
  assert.equal(dec22.isPeakWindow, true);
  assert.ok(dec22.activeCampaigns.some((c) => c.includes("Payday")));
  assert.ok(dec22.activeCampaigns.some((c) => c.includes("Nataru")));
});

test("7. Garmin Move IQ CYCLING reclassifies non-sport rides into Berkendara Motor with 0 cardio load", () => {
  const { reclassifyMoveIqMotorEvents200 } = loadTsModule("functions/lib/engine/calendar-and-graph-rag.ts", mocks);
  const res = reclassifyMoveIqMotorEvents200(
    "2026-12-10",
    [
      { activityType: "CYCLING", startTimeLocal: "2026-12-10T07:38:00", durationInMilliseconds: 18 * 60_000 },
      { activityType: "CYCLING", startTimeLocal: "2026-12-10T16:12:00", durationInMilliseconds: 21 * 60_000 },
      { activityType: "CYCLING", startTimeLocal: "2026-12-10T17:30:00", durationInMilliseconds: 45 * 60_000 }, // overlaps manual sport!
    ],
    [{ date: "2026-12-10", start_wib: "17:28", duration_min: 48, type: "cycling" }]
  );
  assert.equal(res.tripCount, 2);
  assert.equal(res.totalMotorMinutes, 39);
  assert.equal(res.zeroCardioLoadVerified, true);
  assert.ok(res.summaryLine.includes("Berkendara Motor"));
});

test("8. 1-Hop Wiki Graph Traversal & Historical R2 Dereferencing resolve neighbors and prior attachments", () => {
  const { expandOneHopWikiNeighbors200, dereferenceHistoricalR2Key200 } = loadTsModule(
    "functions/lib/engine/calendar-and-graph-rag.ts",
    mocks
  );
  const seeds = [
    {
      title: "Jadwal Kerja dan Jendela Fokus Pagi",
      distilled_summary: "Fokus desain utama pagi hari terhubung ke [[Tren Fisiologi dan Pemulihan Tidur]].",
      structured_data: { related_topics: ["Pola Sensor Jam dan Kebiasaan Off-Wrist"] },
    },
  ];
  const pool = [
    {
      title: "Tren Fisiologi dan Pemulihan Tidur",
      distilled_summary: "HRV median 75 ms dan kesiapan harian dikorelasikan ke ritme desain.",
      r2_source_key: "uploads/mcu_lab_2026.pdf",
    },
  ];
  const hop = expandOneHopWikiNeighbors200(seeds, pool, new Set(), 4);
  assert.equal(hop.length, 1);
  assert.ok(hop[0].includes("Relasi Graf 1-Hop"));

  const r2Key = dereferenceHistoricalR2Key200("Coba baca lagi file PDF hasil lab tadi di atas", null, pool);
  assert.equal(r2Key, "uploads/mcu_lab_2026.pdf");
});

test("9. Obsidian Konstelasi.canvas & Brankas.base generator emits valid JSON Canvas 1.0 and Bases YAML", () => {
  const { buildObsidianCanvasAndBaseFiles200 } = loadTsModule("functions/lib/obsidian-canvas-bases-v200.ts", mocks);
  const files = buildObsidianCanvasAndBaseFiles200(
    [
      {
        id: "wiki_hub",
        slug: "hub",
        file_name: "wiki/Hub.md",
        title: "Hub",
        cluster: "PROYEK_ARSITEKTUR",
      },
      {
        id: "wiki_bio",
        slug: "bio",
        file_name: "wiki/Bio.md",
        title: "Bio",
        cluster: "FISIOLOGI_KESEHATAN",
      },
    ],
    [{ source: "wiki_hub", target: "wiki_bio", kind: "wikilink", weight: 1, label: "wikilink" }]
  );
  assert.equal(files.length, 2);
  assert.equal(files[0].path, "Konstelasi.canvas");
  const canvasObj = JSON.parse(files[0].content);
  assert.ok(canvasObj.nodes.length >= 4); // 2 cluster groups + 2 file cards
  assert.equal(canvasObj.edges.length, 1);
  assert.equal(files[1].path, "Brankas.base");
  assert.ok(files[1].content.includes("views:"));
});
