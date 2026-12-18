import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const ENGINE_FILES = [
  "functions/lib/engine/chat-stream-engine.ts",
  "functions/lib/engine/chat-run.ts",
];

const ROUTE_FILES = [
  "functions/v1/chat-stream.ts",
  "functions/v1/biolab-chat.ts",
  "functions/v1/biolab-live.ts",
];

for (const file of ENGINE_FILES) {
  test(`WO-3.3 regresi: ${file} memisahkan anti-free-tier dari incognito`, () => {
    const src = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(
      src,
      /effectivePrivate\s*=\s*\([^)]*\)\s*&&\s*!?isIncognito/,
      "clientSurface incognito dilarang melonggarkan/menimpa effectivePrivate"
    );
    assert.match(
      src,
      /const effectivePrivate\s*=\s*route\.isPrivate\s*\|\|\s*dataClass\s*!==\s*"umum";/,
      "effectivePrivate wajib strict (route.isPrivate || dataClass !== 'umum')"
    );
    const classifyIdx = src.indexOf("classifyDataServerSide(");
    const routeIdx = src.indexOf("routeModel150(");
    assert.ok(classifyIdx > 0 && routeIdx > 0 && classifyIdx < routeIdx, "classifyDataServerSide wajib berjalan sebelum routeModel150");
    assert.match(
      src,
      /prelimPrivate\s*\|\|\s*dataClass\s*!==\s*"umum"/,
      "routeModel150 wajib menerima forcePrivate = prelimPrivate || dataClass !== 'umum'"
    );
    assert.match(
      src,
      /effectivePrivate:\s*effectivePrivate\s*&&\s*!isIncognito/,
      "assembleCacheAlignedPrompts160 wajib tetap mengosongkan memori/bio/history saat incognito"
    );
    assert.match(
      src,
      /if\s*\(pCand\s*&&\s*!\(effectivePrivate\s*&&\s*pCand\.provider\s*===\s*"gemini"\)\)\s*ordered\.push\(pCand\);/,
      "primary candidate gemini wajib ikut disaring saat effectivePrivate true"
    );
  });
}

for (const file of ROUTE_FILES) {
  test(`WO-3.3 regresi: ${file} melarang penulisan KV working turn saat incognito`, () => {
    const src = fs.readFileSync(file, "utf8");
    assert.match(
      src,
      /surf\s*!==\s*"incognito_zero_pii"\s*&&\s*!out\.zero_pii_firewall\s*&&\s*!isDelOp\s*\?\s*recordWorkingTurnKv150/,
      "recordWorkingTurnKv150 wajib dijaga surf !== 'incognito_zero_pii'"
    );
  });
}
