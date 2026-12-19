import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("Fase 6: functions/lib/cognitive.ts telah dihapus dan 0 impor tersisa", () => {
  assert.equal(
    fs.existsSync(path.join(ROOT, "functions/lib/cognitive.ts")),
    false,
    "functions/lib/cognitive.ts harus sudah dihapus"
  );

  const scanDirs = ["functions", "cron-worker", "tests"];
  const importRe = /from\s+["'][^"']*\/cognitive["']/;
  const hits = [];

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|tsx|js|mjs|cjs)$/.test(entry.name)) {
        const content = fs.readFileSync(full, "utf8");
        if (importRe.test(content)) {
          hits.push(path.relative(ROOT, full));
        }
      }
    }
  }

  for (const d of scanDirs) walk(path.join(ROOT, d));
  assert.deepEqual(hits, [], `Masih ada impor tersisa ke cognitive.ts: ${hits.join(", ")}`);
});

test("Fase 6: semua modul di functions/lib/engine/*.ts berukuran < 600 baris", () => {
  const engineDir = path.join(ROOT, "functions/lib/engine");
  const files = fs.readdirSync(engineDir).filter((f) => f.endsWith(".ts"));
  assert.ok(files.length >= 15, "Diharapkan modul engine lengkap");
  for (const f of files) {
    const lines = fs.readFileSync(path.join(engineDir, f), "utf8").split("\n").length;
    assert.ok(lines < 600, `${f} melebihi batas 600 baris (${lines} baris)`);
  }
});

test("Fase 6: enforceSurfaceWordCap tidak memotong bullet di tengah kata atau menambahkan '...'", () => {
  const src = readSrc("functions/lib/engine/council-heuristics.ts");
  assert.doesNotMatch(
    src,
    /bw\.slice\(0,\s*remaining\s*-\s*1\)\.join\(" "\)\s*\+\s*"\.\.\."/,
    "enforceSurfaceWordCap tidak boleh memotong bullet dengan '...'"
  );
  assert.match(src, /overflowParts\.push\(cleanB\)/, "Bullet berlebih harus dipindah utuh ke overflowNote");
  assert.match(src, /sentenceMatch/, "Headline panjang harus diprioritaskan potong di batas kalimat");
});

test("Fase 6: chat-stream-engine.ts melakukan flush TextDecoder dan sisa sseBuf di Claude, OpenAI, Gemini", () => {
  const src = readSrc("functions/lib/engine/chat-stream-engine.ts");
  const decoderCount = (src.match(/new TextDecoder\("utf-8"\)/g) || []).length;
  const flushCount = (src.match(/sseBuf \+= sseDec\.decode\(\);/g) || []).length;
  const tailHandleCount = (src.match(/if \(sseBuf\.trim\(\)\) handleLine\(sseBuf\);/g) || []).length;

  assert.equal(decoderCount, 3, `Diharapkan 3 per-stream TextDecoder (Claude/OpenAI/Gemini), ditemukan ${decoderCount}`);
  assert.equal(flushCount, 3, `Diharapkan 3 flush sseDec.decode(), ditemukan ${flushCount}`);
  assert.equal(tailHandleCount, 3, `Diharapkan 3 flush sisa sseBuf saat done, ditemukan ${tailHandleCount}`);
});

test("Fase 6: council-calls.ts mempertahankan console.warn aman untuk Claude & OpenAI tanpa URL AI langsung", () => {
  const src = readSrc("functions/lib/engine/council-calls.ts");
  assert.match(src, /function logHttpErrorSafely\(/, "Harus memakai helper logHttpErrorSafely bersama");
  assert.match(src, /logHttpErrorSafely\("claude"/, "Claude wajib memakai safe console.warn");
  assert.match(src, /logHttpErrorSafely\(model\.provider/, "OpenAI/provider lain wajib memakai safe console.warn");
  assert.match(src, /output_config:\s*\{\s*effort:\s*(?:"low"|effectiveEffort)\s*\}/, "Claude thinking effort low harus dipertahankan");
  assert.match(src, /Math\.max\(maxTokens,\s*1024\)/, "Claude floor 1024 token harus dipertahankan");
  assert.doesNotMatch(src, /api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com/);
});

test("Fase 6: criticOut memiliki plafon >= 2048 dengan claudeEffort low & log truncasi", () => {
  const nsSrc = fs.readFileSync(path.join(ROOT, "functions/v1/nexus-stream.ts"), "utf8");
  const callsSrc = fs.readFileSync(path.join(ROOT, "functions/lib/engine/council-calls.ts"), "utf8");
  const nsNorm = nsSrc.replace(/\s+/g, " ");
  assert.ok(
    nsNorm.includes('2048, r2Attachment, { jsonMode: false, fallbackModels: roster.criticFallbacks, dataClass: councilDataClass, claudeEffort: "low" }'),
    "criticOut harus memakai maxTokens 2048 dan claudeEffort: low"
  );
  assert.ok(
    callsSrc.includes('stop_reason === "max_tokens"'),
    "council-calls.ts harus mencatat warning saat Claude stop_reason === max_tokens"
  );
  assert.ok(
    callsSrc.includes('finish_reason || "") === "length"'),
    "council-calls.ts harus mencatat warning saat OpenAI finish_reason === length"
  );
});
