import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const ROOT = process.cwd();
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function loadCouncilHeuristics() {
  const source = readSrc("functions/lib/engine/council-heuristics.ts");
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
    require: () => ({}),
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

test("Gelombang H: nexus-stream.ts & semua modul engine/* berukuran < 600 baris dan mempertahankan plafon Kritikus 2048", () => {
  const nsSrc = readSrc("functions/v1/nexus-stream.ts");
  const nsLines = nsSrc.split("\n").length;
  assert.ok(nsLines < 600, `nexus-stream.ts harus < 600 baris, saat ini ${nsLines}`);

  const engineDir = path.join(ROOT, "functions/lib/engine");
  const files = fs.readdirSync(engineDir).filter((f) => f.endsWith(".ts"));
  for (const f of files) {
    const lines = fs.readFileSync(path.join(engineDir, f), "utf8").split("\n").length;
    assert.ok(lines < 600, `${f} melebihi batas 600 baris (${lines} baris)`);
  }

  assert.match(nsSrc, /nexus-stream-cards/, "nexus-stream.ts harus mendelegasikan ke nexus-stream-cards.ts");
  assert.match(nsSrc, /2048,\s*r2Attachment,\s*\{[^}]*claudeEffort:\s*"low"/, "Plafon Kritikus 2048 + claudeEffort low wajib terjaga");
  assert.match(
    readSrc("functions/lib/engine/nexus-stream-cards.ts"),
    /deepLayers\.unshift\(\{\s*type:\s*"DEEP_ACCORDION"/,
    "DEEP_ACCORDION wajib tetap di indeks 0"
  );
  assert.match(
    readSrc("functions/lib/engine/nexus-stream-cards.ts"),
    /### Poin Eksekutif Lanjutan/,
    "overflowNote wajib tetap masuk ke DEEP_ACCORDION"
  );
});

test("Gelombang H: parseStrictJsonObject tahan teks ekor, kurung kurawal tambahan, markdown fence, dan fail-closed pada input rusak", () => {
  const { parseStrictJsonObject } = loadCouncilHeuristics();

  // 1. JSON valid dengan teks ekor + kurung kurawal tambahan (kasus nyata memory-curator:L209)
  const withTrailingBraces =
    '{"operations":[{"op":"ADD","topic_key":"kopi_pagi","fact_text":"Minum kopi hitam jam {07:30}"}]}\n\nCatatan tambahan: {format ok}';
  const parsed1 = parseStrictJsonObject(withTrailingBraces);
  assert.ok(parsed1 && Array.isArray(parsed1.operations));
  assert.equal(parsed1.operations.length, 1);
  assert.equal(parsed1.operations[0].topic_key, "kopi_pagi");

  // 2. JSON valid dalam markdown fence + teks penutup
  const fenced =
    'Berikut hasilnya:\n```json\n{"operations":[{"op":"NOOP"}]}\n```\nSemoga membantu!';
  const parsed2 = parseStrictJsonObject(fenced);
  assert.deepEqual(parsed2, { operations: [{ op: "NOOP" }] });

  // 3. JSON array atau teks korup/terpotong -> wajib null (fail-closed)
  assert.equal(parseStrictJsonObject('[{"op":"ADD"}]'), null);
  assert.equal(parseStrictJsonObject('{"operations":[{"op":"ADD"'), null);
  assert.equal(parseStrictJsonObject("Maaf tidak ada fakta baru di pesan ini."), null);
});

test("Gelombang H: memory-curator.ts memakai parseStrictJsonObject (bebas greedy regex raw JSON.parse) dan fail-closed logSwallowed", () => {
  const src = readSrc("functions/lib/engine/memory-curator.ts");
  assert.match(src, /import\s+\{\s*parseStrictJsonObject\s*\}\s+from\s+"\.\/council-heuristics"/);
  assert.match(src, /parseStrictJsonObject\(rawTxt\)/);
  assert.match(src, /logSwallowed\("memory-curator:L209"/);
  assert.doesNotMatch(src, /rawTxt\.match\(\/\\\{\[\\s\\S\]\*\\\}\/\)/);
});
