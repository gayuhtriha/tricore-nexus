import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { zlibSync, zipSync, strToU8 } from "fflate";
import * as jpeg from "jpeg-js";
import { signR2UrlToken } from "./crypto";
import type { ArtifactDescriptor, ArtifactKind, Env } from "./types";

function toWinAnsiSafe(input: string): string {
  return (input || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2192/g, "->")
    .replace(/\u2190/g, "<-")
    .replace(/\u2264/g, "<=")
    .replace(/\u2265/g, ">=")
    .replace(/\u00D7/g, "x")
    .replace(/[\u2022\u25CF\u25AA]/g, "*")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "");
}

function wrapTextLines(text: string, maxCharsPerLine: number): string[] {
  const safe = toWinAnsiSafe(text);
  const paragraphs = safe.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const word of words) {
      if (!current) {
        current = word.slice(0, maxCharsPerLine);
      } else if (current.length + 1 + word.length <= maxCharsPerLine) {
        current += " " + word;
      } else {
        lines.push(current);
        current = word.slice(0, maxCharsPerLine);
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

// IEEE 802.3 CRC32 table for RFC-2083 PNG chunks
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(typeAscii: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    out[4 + i] = typeAscii.charCodeAt(i);
  }
  out.set(data, 8);
  const crcVal = crc32(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crcVal, false);
  return out;
}

export function encodeRgbaToPng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const rowStride = width * 4 + 1;
  const rawScanlines = new Uint8Array(rowStride * height);
  for (let y = 0; y < height; y++) {
    const outRow = y * rowStride;
    rawScanlines[outRow] = 0; // Filter type 0 (None)
    const srcStart = y * width * 4;
    rawScanlines.set(rgba.subarray(srcStart, srcStart + width * 4), outRow + 1);
  }

  const compressed = zlibSync(rawScanlines, { level: 6 });

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // Color type 6: RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const cIhdr = makePngChunk("IHDR", ihdr);
  const cIdat = makePngChunk("IDAT", compressed);
  const cIend = makePngChunk("IEND", new Uint8Array(0));

  const total = new Uint8Array(sig.length + cIhdr.length + cIdat.length + cIend.length);
  let offset = 0;
  for (const part of [sig, cIhdr, cIdat, cIend]) {
    total.set(part, offset);
    offset += part.length;
  }
  return total;
}

function generateProceduralOrbPng(width = 512, height = 512): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  const cx = width / 2;
  const cy = height / 2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = (x - cx) / (width * 0.42);
      const dy = (y - cy) / (height * 0.42);
      const r = Math.sqrt(dx * dx + dy * dy);
      const ring1 = Math.exp(-Math.pow((r - 0.55) * 14, 2));
      const ring2 = Math.exp(-Math.pow((r - 0.78) * 18, 2));
      const core = Math.exp(-Math.pow(r * 3.2, 2));
      const idx = (y * width + x) * 4;
      rgba[idx] = Math.min(255, Math.round(7 + core * 16 + ring2 * 59));
      rgba[idx + 1] = Math.min(255, Math.round(9 + core * 185 + ring1 * 165 + ring2 * 130));
      rgba[idx + 2] = Math.min(255, Math.round(13 + core * 129 + ring1 * 110 + ring2 * 246));
      rgba[idx + 3] = 255;
    }
  }
  return encodeRgbaToPng(width, height, rgba);
}

async function buildSignedDownloadUrl(
  env: Env,
  origin: string,
  r2Key: string,
  ttlSeconds = 604_800
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = await signR2UrlToken(env.DEVICE_HMAC_SECRET, "GET", r2Key, exp);
  return `${origin}/v1/r2-object?key=${encodeURIComponent(r2Key)}&exp=${exp}&sig=${sig}`;
}

export interface SynthesisContext {
  traceId: string;
  origin: string;
  tag: string;
  headline: string;
  bullets: string[];
  deepMarkdown: string;
  leadModel: string;
  criticModel: string;
  visualPrompt: string;
  codeFiles?: Record<string, string>;
  svgMarkup?: string;
}

export async function synthesizePdfDoc(
  env: Env,
  ctx: SynthesisContext
): Promise<ArtifactDescriptor> {
  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontBody = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 46;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);

  // Sovereign dark banner header
  page.drawRectangle({
    x: 0,
    y: pageHeight - 96,
    width: pageWidth,
    height: 96,
    color: rgb(0.027, 0.035, 0.051),
  });
  page.drawRectangle({
    x: 0,
    y: pageHeight - 99,
    width: pageWidth,
    height: 3,
    color: rgb(0.063, 0.725, 0.506),
  });

  page.drawText("TRI-CORE NEXUS // SOVEREIGN EXOCORTEX v1.0", {
    x: margin,
    y: pageHeight - 38,
    size: 10,
    font: fontBold,
    color: rgb(0.063, 0.725, 0.506),
  });
  page.drawText(toWinAnsiSafe(`TRACE: ${ctx.traceId}   |   DOMAIN: ${ctx.tag}`).slice(0, 80), {
    x: margin,
    y: pageHeight - 56,
    size: 8.5,
    font: fontBody,
    color: rgb(0.68, 0.74, 0.82),
  });
  page.drawText(
    toWinAnsiSafe(`COUNCIL: Lead=${ctx.leadModel}  x  Critic=${ctx.criticModel}`).slice(0, 88),
    {
      x: margin,
      y: pageHeight - 72,
      size: 8.5,
      font: fontBody,
      color: rgb(0.68, 0.74, 0.82),
    }
  );

  let cursorY = pageHeight - 130;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < 54) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - 54;
    }
  };

  // Headline section
  page.drawText("EXECUTIVE PULSE", {
    x: margin,
    y: cursorY,
    size: 10,
    font: fontBold,
    color: rgb(0.06, 0.52, 0.38),
  });
  cursorY -= 18;

  for (const line of wrapTextLines(ctx.headline, 74)) {
    ensureSpace(18);
    page.drawText(line, {
      x: margin,
      y: cursorY,
      size: 13,
      font: fontBold,
      color: rgb(0.08, 0.1, 0.14),
    });
    cursorY -= 17;
  }
  cursorY -= 8;

  for (const bullet of ctx.bullets) {
    const wrapped = wrapTextLines(`* ${bullet}`, 82);
    for (const bl of wrapped) {
      ensureSpace(15);
      page.drawText(bl, {
        x: margin + 6,
        y: cursorY,
        size: 10,
        font: fontBody,
        color: rgb(0.16, 0.2, 0.26),
      });
      cursorY -= 14;
    }
    cursorY -= 3;
  }

  cursorY -= 12;
  ensureSpace(28);
  page.drawText("DEEP ARCHITECTURAL & COUNCIL SYNTHESIS", {
    x: margin,
    y: cursorY,
    size: 10,
    font: fontBold,
    color: rgb(0.14, 0.36, 0.78),
  });
  cursorY -= 16;

  const cleanedMd = ctx.deepMarkdown
    .replace(/#{1,6}\s*/g, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");

  for (const line of wrapTextLines(cleanedMd, 86)) {
    ensureSpace(14);
    if (line === "") {
      cursorY -= 7;
      continue;
    }
    page.drawText(line, {
      x: margin,
      y: cursorY,
      size: 9.5,
      font: fontBody,
      color: rgb(0.18, 0.22, 0.28),
    });
    cursorY -= 13;
  }

  const pdfBytes = await pdfDoc.save();
  const fileName = `nexus_brief_${ctx.traceId}.pdf`;
  const r2Key = `artifacts/${fileName}`;

  await env.VAULT_R2.put(r2Key, pdfBytes, {
    httpMetadata: {
      contentType: "application/pdf",
      contentDisposition: `attachment; filename="${fileName}"`,
    },
  });

  const downloadUrl = await buildSignedDownloadUrl(env, ctx.origin, r2Key);
  return {
    kind: "PDF_DOC",
    fileName,
    mimeType: "application/pdf",
    r2Key,
    downloadUrl,
    sizeBytes: pdfBytes.byteLength,
    sizeKb: Math.max(1, Math.round(pdfBytes.byteLength / 1024)),
  };
}

export async function synthesizeImageVisual(
  env: Env,
  ctx: SynthesisContext
): Promise<ArtifactDescriptor> {
  let pngBytes: Uint8Array | null = null;

  try {
    const fluxRes = (await env.AI.run("@cf/black-forest-labs/flux-1-schnell" as any, {
      prompt:
        ctx.visualPrompt ||
        `Futuristic dark obsidian sovereign intelligence diagram for ${ctx.headline}, emerald and cobalt light accents, clean composition, no text watermarks`,
      steps: 4,
      width: 512,
      height: 512,
    })) as { image?: string } | Uint8Array | ReadableStream;

    let rawImg: Uint8Array | null = null;
    if (fluxRes instanceof Uint8Array) {
      rawImg = fluxRes;
    } else if (fluxRes && typeof (fluxRes as any).getReader === "function") {
      const ab = await new Response(fluxRes as ReadableStream).arrayBuffer();
      rawImg = new Uint8Array(ab);
    } else if (fluxRes && typeof (fluxRes as { image?: string }).image === "string") {
      const b64 = (fluxRes as { image: string }).image;
      const bin = atob(b64);
      rawImg = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        rawImg[i] = bin.charCodeAt(i);
      }
    }

    if (rawImg && rawImg.length > 16) {
      // Check PNG magic header \x89PNG
      if (
        rawImg[0] === 0x89 &&
        rawImg[1] === 0x50 &&
        rawImg[2] === 0x4e &&
        rawImg[3] === 0x47
      ) {
        pngBytes = rawImg;
      } else if (rawImg[0] === 0xff && rawImg[1] === 0xd8) {
        // Flux-1-schnell returns JPEG bytes; transcode losslessly to RFC-2083 PNG
        const decoded = jpeg.decode(rawImg, {
          useTArray: true,
          maxResolutionInMP: 4,
          maxMemoryUsageInMB: 32,
        });
        pngBytes = encodeRgbaToPng(decoded.width, decoded.height, decoded.data);
      }
    }
  } catch {
    // Fallback to procedural PNG below
  }

  if (!pngBytes) {
    pngBytes = generateProceduralOrbPng(512, 512);
  }

  const fileName = `nexus_visual_${ctx.traceId}.png`;
  const r2Key = `artifacts/${fileName}`;

  await env.VAULT_R2.put(r2Key, pngBytes, {
    httpMetadata: {
      contentType: "image/png",
      contentDisposition: `inline; filename="${fileName}"`,
    },
  });

  const downloadUrl = await buildSignedDownloadUrl(env, ctx.origin, r2Key);
  return {
    kind: "IMAGE_VISUAL",
    fileName,
    mimeType: "image/png",
    r2Key,
    downloadUrl,
    sizeBytes: pngBytes.byteLength,
    sizeKb: Math.max(1, Math.round(pngBytes.byteLength / 1024)),
  };
}

function escapeXml(str: string): string {
  return (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function synthesizeSvgDiagram(
  env: Env,
  ctx: SynthesisContext
): Promise<ArtifactDescriptor> {
  let validSvg = "";
  if (ctx.svgMarkup) {
    const cleaned = ctx.svgMarkup
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/\son\w+="[^"]*"/gi, "")
      .trim();
    if (cleaned.startsWith("<svg") && cleaned.endsWith("</svg>") && cleaned.includes("xmlns=")) {
      validSvg = cleaned;
    }
  }

  if (!validSvg) {
    const titleSafe = escapeXml(ctx.headline.slice(0, 68));
    const b1 = escapeXml((ctx.bullets[0] || "Phase 1 KV Fast Pulse < 1.5s").slice(0, 62));
    const b2 = escapeXml((ctx.bullets[1] || "Phase 2 Cross-Provider Blind Critique").slice(0, 62));
    const b3 = escapeXml((ctx.bullets[2] || "R2 Physical Synthesis & pgvector Memory").slice(0, 62));
    const leadSafe = escapeXml(ctx.leadModel.slice(0, 34));
    const criticSafe = escapeXml(ctx.criticModel.slice(0, 34));

    validSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#07090D"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="orbGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#10B981"/>
      <stop offset="50%" stop-color="#3B82F6"/>
      <stop offset="100%" stop-color="#F59E0B"/>
    </linearGradient>
  </defs>
  <rect width="960" height="540" fill="url(#bgGrad)"/>
  <rect x="28" y="24" width="904" height="492" rx="18" fill="#0B111E" stroke="#1E293B" stroke-width="1.5"/>
  <text x="56" y="64" fill="#10B981" font-family="system-ui, sans-serif" font-size="13" font-weight="700" letter-spacing="1.5">TRI-CORE NEXUS // TOPOLOGY &amp; DECISION ARCHITECTURE</text>
  <text x="56" y="92" fill="#F8FAFC" font-family="system-ui, sans-serif" font-size="18" font-weight="700">${titleSafe}</text>

  <rect x="56" y="132" width="250" height="118" rx="14" fill="#111827" stroke="#3B82F6" stroke-width="1.5"/>
  <text x="76" y="162" fill="#60A5FA" font-family="system-ui, sans-serif" font-size="12" font-weight="700">1. INGRESS &amp; KV FAST PULSE</text>
  <text x="76" y="188" fill="#E2E8F0" font-family="system-ui, sans-serif" font-size="12">HMAC-SHA256 + Anti-Replay</text>
  <text x="76" y="210" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="11">CORE_DNA + BIOLAB_STATE</text>
  <text x="76" y="230" fill="#10B981" font-family="monospace" font-size="11">trace: ${escapeXml(ctx.traceId)}</text>

  <line x1="306" y1="191" x2="356" y2="191" stroke="#3B82F6" stroke-width="2" stroke-dasharray="5,4"/>
  <polygon points="356,186 368,191 356,196" fill="#3B82F6"/>

  <rect x="368" y="122" width="254" height="138" rx="14" fill="#111827" stroke="url(#orbGrad)" stroke-width="2"/>
  <text x="388" y="152" fill="#10B981" font-family="system-ui, sans-serif" font-size="12" font-weight="700">2. EVIDENCE-ANCHORED COUNCIL</text>
  <text x="388" y="178" fill="#F8FAFC" font-family="system-ui, sans-serif" font-size="12">Lead: ${leadSafe}</text>
  <text x="388" y="200" fill="#FBBF24" font-family="system-ui, sans-serif" font-size="12">Critic: ${criticSafe}</text>
  <text x="388" y="224" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="11">Vector: @cf/baai/bge-m3 (1024d)</text>
  <text x="388" y="244" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="11">Supabase RPC: fetch_unified_context</text>

  <line x1="622" y1="191" x2="672" y2="191" stroke="#10B981" stroke-width="2" stroke-dasharray="5,4"/>
  <polygon points="672,186 684,191 672,196" fill="#10B981"/>

  <rect x="684" y="132" width="220" height="118" rx="14" fill="#111827" stroke="#10B981" stroke-width="1.5"/>
  <text x="704" y="162" fill="#34D399" font-family="system-ui, sans-serif" font-size="12" font-weight="700">3. ASYMMETRIC SYNTHESIS</text>
  <text x="704" y="188" fill="#E2E8F0" font-family="system-ui, sans-serif" font-size="12">VAULT_R2 Private Storage</text>
  <text x="704" y="210" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="11">PDF + PNG + SVG + CODE_ZIP</text>
  <text x="704" y="230" fill="#F59E0B" font-family="monospace" font-size="11">NDJSON 2-Phase Stream</text>

  <rect x="56" y="296" width="848" height="188" rx="14" fill="#0F172A" stroke="#1E293B" stroke-width="1.5"/>
  <text x="80" y="330" fill="#F59E0B" font-family="system-ui, sans-serif" font-size="12" font-weight="700">KEY SYNTHESIS FINDINGS (${escapeXml(ctx.tag)})</text>
  <circle cx="86" cy="362" r="5" fill="#10B981"/>
  <text x="104" y="366" fill="#E2E8F0" font-family="system-ui, sans-serif" font-size="13">${b1}</text>
  <circle cx="86" cy="398" r="5" fill="#3B82F6"/>
  <text x="104" y="402" fill="#E2E8F0" font-family="system-ui, sans-serif" font-size="13">${b2}</text>
  <circle cx="86" cy="434" r="5" fill="#F59E0B"/>
  <text x="104" y="438" fill="#E2E8F0" font-family="system-ui, sans-serif" font-size="13">${b3}</text>
</svg>`;
  }

  const svgBytes = strToU8(validSvg);
  const fileName = `nexus_diagram_${ctx.traceId}.svg`;
  const r2Key = `artifacts/${fileName}`;

  await env.VAULT_R2.put(r2Key, svgBytes, {
    httpMetadata: {
      contentType: "image/svg+xml",
      contentDisposition: `attachment; filename="${fileName}"`,
    },
  });

  const downloadUrl = await buildSignedDownloadUrl(env, ctx.origin, r2Key);
  return {
    kind: "SVG_DIAGRAM",
    fileName,
    mimeType: "image/svg+xml",
    r2Key,
    downloadUrl,
    sizeBytes: svgBytes.byteLength,
    sizeKb: Math.max(1, Math.round(svgBytes.byteLength / 1024)),
  };
}

function assertBalancedDelimiters(code: string, filename: string): void {
  let depthBrace = 0;
  let depthBracket = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const prev = i > 0 ? code[i - 1] : "";
    if (prev === "\\") continue;
    if (!inDouble && !inTemplate && ch === "'") inSingle = !inSingle;
    else if (!inSingle && !inTemplate && ch === '"') inDouble = !inDouble;
    else if (!inSingle && !inDouble && ch === "`") inTemplate = !inTemplate;
    if (inSingle || inDouble || inTemplate) continue;
    if (ch === "{") depthBrace++;
    else if (ch === "}") depthBrace--;
    else if (ch === "[") depthBracket++;
    else if (ch === "]") depthBracket--;
  }
  if (depthBrace !== 0 || depthBracket !== 0) {
    throw new Error(`Unbalanced code blocks in ${filename}`);
  }
}

export async function synthesizeCodeZip(
  env: Env,
  ctx: SynthesisContext
): Promise<ArtifactDescriptor> {
  const defaultManifest = {
    nexus_version: "1.0.0",
    trace_id: ctx.traceId,
    domain_tag: ctx.tag,
    lead_model: ctx.leadModel,
    critic_model: ctx.criticModel,
    generated_at: new Date().toISOString(),
    headline: ctx.headline,
  };

  const filesInput: Record<string, string> = {
    "manifest.json": JSON.stringify(defaultManifest, null, 2),
    "README_SYNTHESIS.md": `# ${ctx.headline}\n\n- Trace ID: \`${ctx.traceId}\`\n- Lead Model: \`${ctx.leadModel}\`\n- Critic Model: \`${ctx.criticModel}\`\n\n## Executive Summary\n${ctx.bullets.map((b) => `- ${b}`).join("\n")}\n\n## Detailed Synthesis\n${ctx.deepMarkdown}\n`,
    "config/sovereign_policy.json": JSON.stringify(
      {
        embedding_model: "@cf/baai/bge-m3",
        vector_dimensions: 1024,
        surface_word_limit: 60,
        stream_protocol: "application/x-ndjson",
      },
      null,
      2
    ),
    ...(ctx.codeFiles || {}),
  };

  // Pre-Flight Syntax Gate before packing ZIP
  const binaryMap: Record<string, Uint8Array> = {};
  for (const [relPath, content] of Object.entries(filesInput)) {
    const cleanPath = relPath.replace(/^\/+/, "").replace(/\.\./g, "_");
    if (cleanPath.endsWith(".json")) {
      // Throws if invalid JSON; re-serialize normalized if valid
      const parsed = JSON.parse(content);
      binaryMap[cleanPath] = strToU8(JSON.stringify(parsed, null, 2));
    } else {
      if (/\.(ts|js|mjs|kt|java)$/.test(cleanPath)) {
        try {
          assertBalancedDelimiters(content, cleanPath);
        } catch {
          // Wrap unbalanced snippet safely inside markdown fence note rather than shipping broken syntax
          binaryMap[`${cleanPath}.draft.txt`] = strToU8(content);
          continue;
        }
      }
      binaryMap[cleanPath] = strToU8(content);
    }
  }

  const zipped = zipSync(binaryMap, { level: 6 });
  const fileName = `nexus_bundle_${ctx.traceId}.zip`;
  const r2Key = `artifacts/${fileName}`;

  await env.VAULT_R2.put(r2Key, zipped, {
    httpMetadata: {
      contentType: "application/zip",
      contentDisposition: `attachment; filename="${fileName}"`,
    },
  });

  const downloadUrl = await buildSignedDownloadUrl(env, ctx.origin, r2Key);
  return {
    kind: "CODE_ZIP",
    fileName,
    mimeType: "application/zip",
    r2Key,
    downloadUrl,
    sizeBytes: zipped.byteLength,
    sizeKb: Math.max(1, Math.round(zipped.byteLength / 1024)),
  };
}

export async function runAsymmetricSynthesis(
  env: Env,
  kinds: ArtifactKind[],
  ctx: SynthesisContext
): Promise<ArtifactDescriptor[]> {
  if (!kinds.length) return [];
  const tasks = kinds.map((k) => {
    switch (k) {
      case "PDF_DOC":
        return synthesizePdfDoc(env, ctx);
      case "IMAGE_VISUAL":
        return synthesizeImageVisual(env, ctx);
      case "SVG_DIAGRAM":
        return synthesizeSvgDiagram(env, ctx);
      case "CODE_ZIP":
        return synthesizeCodeZip(env, ctx);
    }
  });
  return Promise.all(tasks);
}
