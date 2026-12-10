/**
 * TOON (Token-Oriented Object Notation) Tabular Serializer & Zero-LLM-Cost SimHash Deduplicator (v1.9.0)
 * Cuts ~40-50% dynamic tokens on multi-day BioLab series & habit lists while preserving 100% 2-Layer Prefix Cache alignment.
 */

function sanitizeToonCell(val: unknown): string {
  if (val === null || val === undefined || val === "") return "-";
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "-";
    return Number.isInteger(val) ? String(val) : String(Math.round(val * 100) / 100);
  }
  if (typeof val === "boolean") return val ? "1" : "0";
  const s = String(val)
    .replace(/\r?\n+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!s) return "-";
  if (s.includes(",") || s.includes("\"")) {
    return `"${s.replace(/"/g, "'")}"`;
  }
  return s;
}

export function encodeToonTable190<T extends Record<string, unknown>>(
  tableName: string,
  fields: readonly (keyof T & string)[],
  rows: readonly T[]
): string {
  if (!rows.length || !fields.length) return `${tableName}[0]{${fields.join(",")}}:`;
  const header = `${tableName}[${rows.length}]{${fields.join(",")}}:`;
  const bodyLines = rows.map((row) => fields.map((f) => sanitizeToonCell(row[f])).join(","));
  return `${header}\n  ${bodyLines.join("\n  ")}`;
}

function normalizeForSimHash(raw: string): string[] {
  const clean = raw
    .toLowerCase()
    .replace(/\(kemiripan\s+\d+%\)/gi, " ")
    .replace(/\[[^\]]{1,36}\]/g, " ")
    .replace(/[^a-z0-9\u00c0-\u024f\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return [];
  const words = clean.split(" ").filter((w) => w.length >= 2);
  if (words.length <= 2) return words;
  const shingles: string[] = [...words];
  for (let i = 0; i < words.length - 1; i++) {
    shingles.push(`${words[i]}_${words[i + 1]}`);
  }
  return shingles;
}

function fnv1a64Pair(token: string): [number, number] {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < token.length; i++) {
    const c = token.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + i * 31;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return [h1 >>> 0, h2 >>> 0];
}

export function computeSimHash64Pair190(text: string): [number, number] {
  const feats = normalizeForSimHash(text);
  if (!feats.length) return [0, 0];
  const acc = new Int32Array(64);
  for (const f of feats) {
    const [lo, hi] = fnv1a64Pair(f);
    for (let b = 0; b < 32; b++) {
      acc[b] += (lo >>> b) & 1 ? 1 : -1;
      acc[b + 32] += (hi >>> b) & 1 ? 1 : -1;
    }
  }
  let outLo = 0;
  let outHi = 0;
  for (let b = 0; b < 32; b++) {
    if (acc[b]! > 0) outLo = (outLo | (1 << b)) >>> 0;
    if (acc[b + 32]! > 0) outHi = (outHi | (1 << b)) >>> 0;
  }
  return [outLo >>> 0, outHi >>> 0];
}

function popcount32(x: number): number {
  let v = x >>> 0;
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

export function simHashHamming64_190(a: [number, number], b: [number, number]): number {
  return popcount32((a[0] ^ b[0]) >>> 0) + popcount32((a[1] ^ b[1]) >>> 0);
}

function tokenOverlapRatio(a: string, b: string): number {
  const sa = new Set(normalizeForSimHash(a));
  const sb = new Set(normalizeForSimHash(b));
  if (!sa.size || !sb.size) return 0;
  let inter = 0;
  for (const t of sa) if (sb.has(t)) inter++;
  return inter / Math.min(sa.size, sb.size);
}

/**
 * QuantumLock-safe dynamic deduplicator: ONLY runs on dynamic turn context (`dynamicLines`),
 * leaving Layer-1 Static System Prefix & Layer-2 Static Vault Prefix 100% byte-identical.
 */
export function dedupDynamicLinesSimHash190(
  lines: readonly string[],
  maxLines = 18,
  maxHamming = 6
): string[] {
  const kept: Array<{ raw: string; hash: [number, number] }> = [];
  for (const rawLine of lines) {
    const trimmed = String(rawLine || "").trim();
    if (!trimmed) continue;
    const isProbe = /\[QA_/i.test(trimmed) || /Probe Aktif/i.test(trimmed);
    const h = computeSimHash64Pair190(trimmed);
    let duplicate = false;
    if (!isProbe) {
      for (const prev of kept) {
        if (prev.raw.toLowerCase() === trimmed.toLowerCase()) {
          duplicate = true;
          break;
        }
        const dist = simHashHamming64_190(h, prev.hash);
        if (dist <= maxHamming && tokenOverlapRatio(trimmed, prev.raw) >= 0.78) {
          duplicate = true;
          break;
        }
      }
    }
    if (!duplicate) {
      kept.push({ raw: trimmed, hash: h });
      if (kept.length >= maxLines) break;
    }
  }
  return kept.map((k) => k.raw);
}
