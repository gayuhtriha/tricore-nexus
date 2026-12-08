import { inflateSync } from "fflate";
import { PDFDocument } from "pdf-lib";

export const ALLOWED_PUBLIC_R2_PREFIX_RE = /^(uploads|artifacts)\/[A-Za-z0-9._\-\/]+$/;

export function isAllowedPublicR2Key160(key: string | null | undefined): boolean {
  const k = String(key || "").trim();
  if (!k || k.length > 260) return false;
  if (k.includes("..") || k.includes("//") || k.startsWith("/")) return false;
  return ALLOWED_PUBLIC_R2_PREFIX_RE.test(k);
}

export function bytesToBase64Chunked160(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const sub = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    let part = "";
    for (let j = 0; j < sub.length; j++) {
      part += String.fromCharCode(sub[j]!);
    }
    binary += part;
  }
  return btoa(binary);
}

export function detectMimeFromBytesAndKey160(
  bytes: Uint8Array,
  declaredMime?: string | null,
  r2Key?: string | null
): "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "application/pdf" | "text/plain" | "application/octet-stream" {
  if (bytes.length >= 4) {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "image/gif";
    if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "application/pdf";
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return "image/webp";
    }
  }
  const m = String(declaredMime || "").toLowerCase().split(";")[0]!.trim();
  if (m === "image/jpg" || m === "image/jpeg") return "image/jpeg";
  if (m === "image/png") return "image/png";
  if (m === "image/webp") return "image/webp";
  if (m === "image/gif") return "image/gif";
  if (m === "application/pdf") return "application/pdf";
  if (m.startsWith("text/") || m === "application/json" || m === "application/csv") return "text/plain";

  const lowKey = String(r2Key || "").toLowerCase();
  if (/\.(jpe?g)$/.test(lowKey)) return "image/jpeg";
  if (/\.png$/.test(lowKey)) return "image/png";
  if (/\.webp$/.test(lowKey)) return "image/webp";
  if (/\.gif$/.test(lowKey)) return "image/gif";
  if (/\.pdf$/.test(lowKey)) return "application/pdf";
  if (/\.(txt|md|csv|tsv|json|log|xml|yaml|yml)$/.test(lowKey)) return "text/plain";
  return "application/octet-stream";
}

function decodePdfLiteralString(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    i++;
    if (i >= raw.length) break;
    const nxt = raw[i]!;
    if (nxt === "n") out += "\n";
    else if (nxt === "r") out += "\r";
    else if (nxt === "t") out += "\t";
    else if (nxt === "b" || nxt === "f") out += " ";
    else if (nxt === "(" || nxt === ")" || nxt === "\\") out += nxt;
    else if (nxt >= "0" && nxt <= "7") {
      let oct = nxt;
      if (i + 1 < raw.length && raw[i + 1]! >= "0" && raw[i + 1]! <= "7") oct += raw[++i]!;
      if (i + 1 < raw.length && raw[i + 1]! >= "0" && raw[i + 1]! <= "7") oct += raw[++i]!;
      const code = parseInt(oct, 8);
      if (code >= 32 || code === 10 || code === 9) out += String.fromCharCode(code);
    } else {
      out += nxt;
    }
  }
  return out;
}

function decodePdfHexString(hexRaw: string): string {
  const clean = hexRaw.replace(/[^0-9A-Fa-f]/g, "");
  if (!clean) return "";
  const padded = clean.length % 2 === 1 ? clean + "0" : clean;
  const bytes = new Uint8Array(padded.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(padded.slice(i * 2, i * 2 + 2), 16);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let u16 = "";
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      const cp = (bytes[i]! << 8) | bytes[i + 1]!;
      if (cp >= 32 || cp === 10 || cp === 9) u16 += String.fromCharCode(cp);
    }
    return u16;
  }
  let latin = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]!;
    if (b >= 32 || b === 10 || b === 9) latin += String.fromCharCode(b);
  }
  return latin;
}

function extractTextOperatorsFromStream(contentAscii: string): string {
  const chunks: string[] = [];
  const btBlocks = contentAscii.match(/BT[\s\S]*?ET/g) || [contentAscii];
  for (const blk of btBlocks) {
    const lineParts: string[] = [];
    const tokenRe = /\((?:\\.|[^\\()])*\)\s*(?:Tj|'|")|\[((?:\\.|[^\]])*)\]\s*TJ|<([0-9A-Fa-f\s]+)>\s*Tj|\b(T\*|TD|Td)\b/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRe.exec(blk)) !== null) {
      const full = m[0];
      if (m[3]) {
        if (lineParts.length > 0) lineParts.push("\n");
        continue;
      }
      if (m[2] !== undefined) {
        const dec = decodePdfHexString(m[2]);
        if (dec) lineParts.push(dec);
        continue;
      }
      if (m[1] !== undefined) {
        const arrBody = m[1];
        const subRe = /\((?:\\.|[^\\()])*\)|<([0-9A-Fa-f\s]+)>|(-?\d+(?:\.\d+)?)/g;
        let sm: RegExpExecArray | null;
        let tjStr = "";
        while ((sm = subRe.exec(arrBody)) !== null) {
          if (sm[0].startsWith("(")) {
            tjStr += decodePdfLiteralString(sm[0].slice(1, -1));
          } else if (sm[1] !== undefined) {
            tjStr += decodePdfHexString(sm[1]);
          } else if (sm[2] !== undefined) {
            const kern = Number(sm[2]);
            if (kern < -180 && !tjStr.endsWith(" ")) tjStr += " ";
          }
        }
        if (tjStr) lineParts.push(tjStr);
        continue;
      }
      const closeIdx = full.lastIndexOf(")");
      if (full.startsWith("(") && closeIdx > 0) {
        const dec = decodePdfLiteralString(full.slice(1, closeIdx));
        if (dec) lineParts.push(dec);
      }
    }
    const joined = lineParts.join(" ").replace(/[ \t]{2,}/g, " ").replace(/\s*\n\s*/g, "\n").trim();
    if (joined) chunks.push(joined);
  }
  return chunks.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function tryInflatePdfStream(rawStream: Uint8Array): Uint8Array | null {
  try {
    // Strip zlib 2-byte header (0x78 0x01 / 0x78 0x9C / 0x78 0xDA) + 4-byte Adler32 trailer for raw deflate
    if (rawStream.length > 6 && rawStream[0] === 0x78) {
      return inflateSync(rawStream.subarray(2, rawStream.length - 4));
    }
    return inflateSync(rawStream);
  } catch {
    try {
      if (rawStream.length > 2 && rawStream[0] === 0x78) {
        return inflateSync(rawStream.subarray(2));
      }
    } catch {}
    return null;
  }
}

export async function extractPdfTextAndMeta160(bytes: Uint8Array): Promise<{
  pageCount: number;
  title: string | null;
  extractedText: string;
}> {
  let pageCount = 1;
  let title: string | null = null;
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    pageCount = doc.getPageCount();
    title = doc.getTitle() || null;
  } catch {}

  const latin1 = new TextDecoder("latin1").decode(bytes);
  const extractedSegments: string[] = [];
  let cursor = 0;

  while (cursor < latin1.length && extractedSegments.join("\n").length < 24_000) {
    const sIdx = latin1.indexOf("stream", cursor);
    if (sIdx === -1) break;
    // Ensure not "endstream"
    if (sIdx >= 3 && latin1.slice(sIdx - 3, sIdx) === "end") {
      cursor = sIdx + 6;
      continue;
    }
    let dataStart = sIdx + 6;
    if (latin1[dataStart] === "\r" && latin1[dataStart + 1] === "\n") dataStart += 2;
    else if (latin1[dataStart] === "\n" || latin1[dataStart] === "\r") dataStart += 1;
    else {
      cursor = sIdx + 6;
      continue;
    }

    const eIdx = latin1.indexOf("endstream", dataStart);
    if (eIdx === -1) break;
    let dataEnd = eIdx;
    while (dataEnd > dataStart && (latin1[dataEnd - 1] === "\n" || latin1[dataEnd - 1] === "\r")) {
      dataEnd--;
    }

    const dictHeader = latin1.slice(Math.max(0, sIdx - 320), sIdx);
    const isImage = /\/Subtype\s*\/Image\b/.test(dictHeader);
    if (!isImage && dataEnd > dataStart && dataEnd - dataStart <= 2_500_000) {
      const rawSlice = bytes.subarray(dataStart, dataEnd);
      const isFlate = /\/FlateDecode\b/.test(dictHeader);
      let decodedAscii = "";
      if (isFlate) {
        const inflated = tryInflatePdfStream(rawSlice);
        if (inflated) decodedAscii = new TextDecoder("latin1").decode(inflated);
      } else {
        decodedAscii = latin1.slice(dataStart, dataEnd);
      }
      if (decodedAscii && (decodedAscii.includes("Tj") || decodedAscii.includes("TJ"))) {
        const txt = extractTextOperatorsFromStream(decodedAscii);
        if (txt && /[A-Za-z0-9]{2,}/.test(txt)) {
          extractedSegments.push(txt);
        }
      }
    }
    cursor = eIdx + 9;
  }

  return {
    pageCount,
    title,
    extractedText: extractedSegments.join("\n\n").slice(0, 20_000).trim(),
  };
}

export interface R2Attachment160 {
  found: true;
  r2Key: string;
  kind: "image" | "pdf" | "text";
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "application/pdf" | "text/plain";
  sizeBytes: number;
  base64?: string;
  extractedText?: string;
  pageCount?: number;
  title?: string | null;
}

export function detectR2KeyFromInputs160(inputs: {
  r2Key?: string | null;
  extraContext?: string | null;
  prompt?: string | null;
}): string | null {
  if (inputs.r2Key && isAllowedPublicR2Key160(inputs.r2Key)) {
    return String(inputs.r2Key).trim();
  }
  const combined = `${inputs.extraContext || ""}\n${inputs.prompt || ""}`;
  const m = combined.match(/(?:R2_OBJECT_KEY=|r2_object_key=|r2_source_key=|r2_key=|\[R2:)\s*((?:uploads|artifacts)\/[A-Za-z0-9._\-\/]+)/i);
  if (m?.[1] && isAllowedPublicR2Key160(m[1])) {
    return m[1].trim();
  }
  return null;
}

export async function resolveR2Attachment160(
  r2: R2Bucket,
  inputs: { r2Key?: string | null; extraContext?: string | null; prompt?: string | null }
): Promise<R2Attachment160 | null> {
  const key = detectR2KeyFromInputs160(inputs);
  if (!key) return null;

  const obj = await r2.get(key);
  if (!obj) return null;
  if (obj.size > 10 * 1024 * 1024) return null; // Cap inline Worker RAM at 10 MB

  const bytes = new Uint8Array(await obj.arrayBuffer());
  const mime = detectMimeFromBytesAndKey160(bytes, obj.httpMetadata?.contentType, key);

  if (mime === "image/jpeg" || mime === "image/png" || mime === "image/webp" || mime === "image/gif") {
    return {
      found: true,
      r2Key: key,
      kind: "image",
      mimeType: mime,
      sizeBytes: bytes.byteLength,
      base64: bytesToBase64Chunked160(bytes),
    };
  }

  if (mime === "application/pdf") {
    const pdfMeta = await extractPdfTextAndMeta160(bytes);
    return {
      found: true,
      r2Key: key,
      kind: "pdf",
      mimeType: "application/pdf",
      sizeBytes: bytes.byteLength,
      // Include base64 PDF block up to 4.5 MB so Claude natively inspects scanned tables/charts too
      base64: bytes.byteLength <= 4_500_000 ? bytesToBase64Chunked160(bytes) : undefined,
      extractedText: pdfMeta.extractedText,
      pageCount: pdfMeta.pageCount,
      title: pdfMeta.title,
    };
  }

  if (mime === "text/plain") {
    const textContent = new TextDecoder("utf-8").decode(bytes).slice(0, 20_000).trim();
    return {
      found: true,
      r2Key: key,
      kind: "text",
      mimeType: "text/plain",
      sizeBytes: bytes.byteLength,
      extractedText: textContent,
    };
  }

  return null;
}
