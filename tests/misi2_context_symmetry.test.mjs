import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const ROOT = process.cwd();
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function loadTsModule(rel, mockRequire = () => ({})) {
  const source = readSrc(rel);
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exportsObj = {};
  const mod = { exports: exportsObj };
  const ctx = vm.createContext({
    exports: exportsObj,
    module: mod,
    require: mockRequire,
    Date,
    RegExp,
    JSON,
    Object,
    Array,
    Math,
    String,
    Number,
  });
  vm.runInContext(outputText, ctx);
  return mod.exports;
}

test("Misi 2: formatCurrentWibContext161 menyertakan jangkar kalender H+1..H+6 (Sabtu 19 Des -> H+3 Selasa 22 Des)", () => {
  const heuristics = loadTsModule("functions/lib/engine/council-heuristics.ts");
  const tsMs = Date.parse("2026-12-19T15:02:00Z"); // 22:02 WIB Sabtu 19 Des 2026
  const out = heuristics.formatCurrentWibContext161(tsMs);
  assert.match(out, /Sabtu, 19 Desember 2026 pukul 22:02 WIB/);
  assert.match(out, /Besok\/H\+1: Minggu, 20 Desember 2026/);
  assert.match(out, /H\+3: Selasa 22 Des/);
});

test("Misi 2: bioText diprioritaskan sebelum memoryText/entities & criticUser tidak memotong di 6.200 karakter", () => {
  const heuristics = loadTsModule("functions/lib/engine/council-heuristics.ts");
  const cards = loadTsModule("functions/lib/engine/nexus-stream-cards.ts", (id) => {
    if (id === "./council-heuristics") return heuristics;
    return {};
  });

  const longMemory = "M".repeat(7000) + " MARKER_AKHIR_MEMORI";
  const built = cards.buildCouncilContextAndLeadPrompts({
    wibNowStr: "Sabtu, 19 Desember 2026 pukul 22:02 WIB",
    isSelfArchQuery: false,
    isIncognito: false,
    bioText: "HRV 72 ms (median 82 ms) | RHR 55 bpm | Target Tidur 22:52 WIB",
    memoryText: longMemory,
    mergedEntities: [{ id: "e1", entity_slug: "nexus", entity_type: "repo", architecture_map: "map", score: 0.9 }],
    readinessIndex: 41,
    clientInlineFooter: "",
    coreDnaText: "DNA",
    shieldedInput: "cek kondisi hari ini",
  });

  const bioIdx = built.contextDigest.indexOf("[DATA KORELASI HOLISTIK & FISIOLOGI GARMIN]");
  const memIdx = built.contextDigest.indexOf("[MEMORI VEKTOR GLOBAL");
  const entIdx = built.contextDigest.indexOf("[PETA ENTITAS PROYEK AKTIF]");
  assert.ok(bioIdx !== -1 && memIdx !== -1 && entIdx !== -1);
  assert.ok(bioIdx < memIdx && memIdx < entIdx, "bioText wajib berada sebelum memoryText dan entities");
  assert.match(built.contextDigest, /Target Tidur.*rekomendasi jadwal tidur malam ini/i);

  const critic = cards.buildCouncilCriticPrompts({
    contextDigest: built.contextDigest,
    shieldedInput: "cek kondisi hari ini",
    leadUsedModelId: "gpt-6-luna",
    rawHeadline: "Headline",
    rawBullets: ["B1"],
    baseDeepMd: "Deep",
  });
  assert.match(critic.criticUser, /HRV 72 ms/);
  assert.match(critic.criticUser, /MARKER_AKHIR_MEMORI/, "criticUser tidak boleh memotong contextDigest di 6.200 karakter");
});

test("Misi 3: memory-curator.ts menggunakan max_tokens 640 dan response_format json_object", () => {
  const src = readSrc("functions/lib/engine/memory-curator.ts");
  assert.match(src, /max_tokens:\s*640/);
  assert.match(src, /response_format:\s*\{\s*type:\s*"json_object"\s*\}/);
});
