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
  "../r2-vision-pdf-v160": { isAllowedPublicR2Key160: () => true },
};

test("1. Modular <600-line discipline on synapse-v142-engine.ts and all engine/* modules", () => {
  const engineBarrel = path.join(ROOT, "functions/lib/synapse-v142-engine.ts");
  const engineDir = path.join(ROOT, "functions/lib/engine");
  const files = [engineBarrel, ...fs.readdirSync(engineDir).filter((f) => f.endsWith(".ts")).map((f) => path.join(engineDir, f))];
  assert.ok(files.length >= 14, "Expected at least 14 modular engine files");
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

  // Long analytical non-private prompt (>200 chars with 'analisis', 'evaluasi', 'arsitektur', 'strategi') -> $0 Tier-0!
  const longTech = "Tolong analisis dan evaluasi secara mendalam strategi arsitektur sistem distributed cache serta perbaiki struktur algoritma pencarian graf supaya latensi di bawah lima puluh milidetik tanpa pemborosan memori server.";
  const rTech = routeModel150(longTech, "auto", "text", [], null, null, false, false, false);
  assert.notEqual(rTech.primaryId, "claude-sonnet-5-5");
  assert.equal(rTech.primaryId, "gemini-3.5-flash-lite");
  assert.equal(rTech.secondaryId, null);

  // Non-private Live Voice query -> $0 Tier-0 (NOT paid Claude Haiku!)
  const rVoicePub = routeModel150("Jelaskan singkat bedanya protokol WebSocket dan Server-Sent Events.", "auto", "voice");
  assert.equal(rVoicePub.primaryId, "gemini-3.5-flash-lite");

  // Private personal health comparison ('bandingkan' / 'vs') -> 1 frugal model (gpt-6-luna), ZERO double-billing secondaryId!
  const rPrivComp = routeModel150("Analisis dan bandingkan kualitas tidurku minggu ini vs minggu lalu beserta HRV-ku.", "auto", "text");
  assert.equal(rPrivComp.primaryId, "gpt-6-luna");
  assert.equal(rPrivComp.secondaryId, null);

  // Visual attachment when daily Anthropic cap is reached -> shifts cleanly to gpt-6-luna!
  const rVisCapped = routeModel150("Baca foto hasil lab ini", "auto", "text", [], null, null, true, true, true);
  assert.equal(rVisCapped.primaryId, "gpt-6-luna");

  // Explicit manual Sonnet 5.5 selection -> still honored 100%!
  const rManualSonnet = routeModel150("Bedah kode ini", "claude-sonnet-5-5", "text");
  assert.equal(rManualSonnet.primaryId, "claude-sonnet-5-5");
});
