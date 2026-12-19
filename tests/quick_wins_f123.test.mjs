import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = process.cwd();
const readSrc = (relPath) => fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");

test("F1: wallet-and-router.ts melewati provider saat cooldown_until > Date.now()", () => {
  const src = readSrc("functions/lib/engine/wallet-and-router.ts");
  assert.match(src, /Date\.parse\(r\.cooldown_until\)\s*>\s*Date\.now\(\)\)\s*\{\s*continue;/);
});

test("F1: council-router.ts melewati provider saat cooldown_until > Date.now()", () => {
  const src = readSrc("functions/lib/engine/council-router.ts");
  assert.match(src, /Date\.parse\(vr\.cooldown_until\)\s*>\s*Date\.now\(\)\)\s*\{\s*continue;/);
});

test("F2: chat-run.ts menghormati anthCapReached pada override Haiku untuk PDF pindai", () => {
  const src = readSrc("functions/lib/engine/chat-run.ts");
  assert.match(src, /isScannedVisualPdf161\s*&&\s*route\.primaryId\.startsWith\("gpt-"\)\s*&&\s*!anthCapReached/);
});

test("F3: chat-run.ts mengecualikan claude-sonnet-5-5 dan gpt-6.2-sol dari fallback otomatis", () => {
  const src = readSrc("functions/lib/engine/chat-run.ts");
  assert.match(src, /c\.model_id === "claude-sonnet-5-5" \|\| c\.model_id === "gpt-6\.2-sol"/);
  assert.match(src, /c\.model_id !== effectivePrimaryId161\)\s*continue;/);
});

test("F3: chat-stream-engine.ts mengecualikan claude-sonnet-5-5 dan gpt-6.2-sol dari fallback otomatis", () => {
  const src = readSrc("functions/lib/engine/chat-stream-engine.ts");
  assert.match(src, /c\.model_id === "claude-sonnet-5-5" \|\| c\.model_id === "gpt-6\.2-sol"/);
  assert.match(src, /c\.model_id !== route\.primaryId\)\s*continue;/);
});

test("F3: council-router.ts mengecualikan TIER_2 dari leadFallbacks dan criticFallbacks otomatis", () => {
  const src = readSrc("functions/lib/engine/council-router.ts");
  assert.match(src, /const isTier2Model = \(id: string\) => id === "claude-sonnet-5-5" \|\| id === "gpt-6\.2-sol";/);
  const matches = src.match(/!isTier2Model\(c\.model_id\)/g) || [];
  assert.ok(matches.length >= 4, `Expected >=4 !isTier2Model guards in council-router.ts, found ${matches.length}`);
});
