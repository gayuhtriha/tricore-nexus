import { wrapUntrustedDocument161 } from "./cognitive";
import type { V142Env } from "./synapse-v142-engine";

export interface ClientLinkPreview180 {
  url: string;
  platform?: string;
  title?: string;
  author?: string;
  caption_or_body?: string;
  extra_meta?: string;
}

export interface ExtractedLinkSummary180 {
  url: string;
  platform: "INSTAGRAM" | "YOUTUBE" | "X_TWITTER" | "GITHUB" | "REDDIT" | "TIKTOK" | "WEB";
  title: string;
  author?: string;
  content: string;
  source_method: string;
}

export interface AndroidActionCard180 {
  id: string;
  type: "SET_ALARM" | "SET_TIMER" | "ADD_CALENDAR";
  title: string;
  subtitle: string;
  hour?: number;
  minute?: number;
  duration_seconds?: number;
  start_epoch_ms?: number;
  end_epoch_ms?: number;
  notes?: string;
}

const URL_EXTRACT_RE = /https?:\/\/[^\s<>"{}|\\^`\[\]]+/gi;
const EDGE_UA =
  "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)";

export function extractUrlsFromText180(text: string): string[] {
  const matches = String(text || "").match(URL_EXTRACT_RE) || [];
  const out: string[] = [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;:!?)'"\]]+$/, "").trim();
    if (!cleaned.startsWith("http")) continue;
    try {
      const u = new URL(cleaned);
      if (u.hostname === "localhost" || u.hostname.startsWith("127.") || u.hostname.endsWith(".internal")) continue;
      if (!out.includes(cleaned)) out.push(cleaned);
    } catch {}
    if (out.length >= 3) break;
  }
  return out;
}

function detectPlatform180(urlStr: string): ExtractedLinkSummary180["platform"] {
  const low = urlStr.toLowerCase();
  if (low.includes("instagram.com/") || low.includes("instagr.am/")) return "INSTAGRAM";
  if (low.includes("youtube.com/") || low.includes("youtu.be/")) return "YOUTUBE";
  if (low.includes("x.com/") || low.includes("twitter.com/")) return "X_TWITTER";
  if (low.includes("github.com/") || low.includes("gist.github.com/") || low.includes("raw.githubusercontent.com/")) return "GITHUB";
  if (low.includes("reddit.com/") || low.includes("redd.it/")) return "REDDIT";
  if (low.includes("tiktok.com/")) return "TIKTOK";
  return "WEB";
}

function decodeHtmlEntities180(s: string): string {
  return String(s || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    });
}

function extractHtmlMetaAndText180(html: string): { title: string; description: string; bodyText: string } {
  const titleMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i) ||
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch =
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i) ||
    html.match(/<meta[^>]+name=["'](?:twitter:description|description)["'][^>]+content=["']([^"']+)["']/i);

  const igEmbedCaption =
    html.match(/class=["']Caption["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] ||
    html.match(/"caption"\s*:\s*"((?:\\.|[^"\\]){12,2500})"/i)?.[1] ||
    "";

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const decodedCaption = igEmbedCaption
    ? decodeHtmlEntities180(
        igEmbedCaption
          .replace(/<br\s*\/?>/gi, "\n")
          .replace(/<[^>]+>/g, " ")
          .replace(/\\n/g, "\n")
          .replace(/\\"/g, '"')
      ).trim()
    : "";

  return {
    title: decodeHtmlEntities180(titleMatch?.[1] || "").trim().slice(0, 200),
    description: decodeHtmlEntities180(descMatch?.[1] || "").trim().slice(0, 1200),
    bodyText: [decodedCaption, decodeHtmlEntities180(stripped).slice(0, 4200)].filter(Boolean).join("\n\n"),
  };
}

async function fetchWithTimeout180(url: string, init: RequestInit = {}, timeoutMs = 4400): Promise<Response | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      headers: {
        "User-Agent": EDGE_UA,
        ...(init.headers || {}),
      },
      signal: ctrl.signal,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchViaJinaReader180(targetUrl: string, timeoutMs = 4600): Promise<string> {
  const r = await fetchWithTimeout180(
    `https://r.jina.ai/${targetUrl}`,
    {
      headers: {
        Accept: "text/plain",
        "X-No-Cache": "false",
      },
    },
    timeoutMs
  );
  if (!r || !r.ok) return "";
  const txt = (await r.text()).trim();
  if (txt.length < 35 || /403 Forbidden|Robot Check|enable JavaScript to continue/i.test(txt.slice(0, 260))) {
    return "";
  }
  return txt.slice(0, 6500);
}

async function extractSingleUrl180(
  urlStr: string,
  clientPreview?: ClientLinkPreview180
): Promise<ExtractedLinkSummary180 | null> {
  const platform = detectPlatform180(urlStr);
  const clientBody = String(clientPreview?.caption_or_body || "").trim();
  const clientTitle = String(clientPreview?.title || "").trim();
  const clientAuthor = String(clientPreview?.author || "").trim();

  // 1. X / Twitter via FxTwitter Public JSON API
  if (platform === "X_TWITTER") {
    const m = urlStr.match(/(?:x\.com|twitter\.com)\/([^/?#]+)\/status\/(\d+)/i);
    if (m) {
      const fxResp = await fetchWithTimeout180(`https://api.fxtwitter.com/${m[1]}/status/${m[2]}`, {
        headers: { Accept: "application/json" },
      });
      if (fxResp && fxResp.ok) {
        try {
          const d: any = await fxResp.json();
          const tw = d?.tweet;
          if (tw && (tw.text || tw.article)) {
            const articleTxt = tw.article?.content?.blocks?.map((b: any) => b?.text || "").join("\n") || "";
            const quoteTxt = tw.quote?.text ? `\nKutipan (@${tw.quote.author?.screen_name || ""}): ${tw.quote.text}` : "";
            const combined = [tw.text || "", articleTxt, quoteTxt, clientBody].filter(Boolean).join("\n\n").slice(0, 5500);
            return {
              url: urlStr,
              platform,
              title: `Postingan X oleh @${tw.author?.screen_name || m[1]} (${tw.author?.name || m[1]})`,
              author: tw.author?.screen_name ? `@${tw.author.screen_name}` : m[1],
              content: combined,
              source_method: "fxtwitter_json",
            };
          }
        } catch {}
      }
    }
  }

  // 2. GitHub Repo / Gist / Blob via GitHub REST API & Raw Content
  if (platform === "GITHUB") {
    const gistM = urlStr.match(/gist\.github\.com\/(?:[^/?#]+\/)?([0-9a-f]{12,40})/i);
    if (gistM) {
      const gr = await fetchWithTimeout180(`https://api.github.com/gists/${gistM[1]}`, {
        headers: { Accept: "application/vnd.github+json" },
      });
      if (gr && gr.ok) {
        try {
          const gd: any = await gr.json();
          const filesObj = gd?.files || {};
          const fileSnips = Object.values(filesObj)
            .slice(0, 3)
            .map((f: any) => `### ${f?.filename || "file"}\n${String(f?.content || "").slice(0, 3800)}`)
            .join("\n\n");
          return {
            url: urlStr,
            platform,
            title: gd?.description || `GitHub Gist ${gistM[1].slice(0, 10)}`,
            author: gd?.owner?.login || "",
            content: fileSnips || gd?.description || clientBody,
            source_method: "github_gist_api",
          };
        } catch {}
      }
    }

    const repoM = urlStr.match(/github\.com\/([^/?#]+)\/([^/?#]+)(?:\/(blob|tree)\/([^/?#]+)\/(.+))?/i);
    if (repoM) {
      const owner = repoM[1]!;
      const repo = repoM[2]!.replace(/\.git$/i, "");
      const mode = repoM[3];
      const branch = repoM[4];
      const subPath = repoM[5];

      if (mode === "blob" && branch && subPath) {
        const rawResp = await fetchWithTimeout180(`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${subPath}`);
        if (rawResp && rawResp.ok) {
          const rawTxt = (await rawResp.text()).slice(0, 6000);
          return {
            url: urlStr,
            platform,
            title: `${owner}/${repo} — ${subPath}`,
            author: owner,
            content: rawTxt,
            source_method: "github_raw_blob",
          };
        }
      }

      const [metaResp, readmeResp] = await Promise.all([
        fetchWithTimeout180(`https://api.github.com/repos/${owner}/${repo}`, {
          headers: { Accept: "application/vnd.github+json" },
        }),
        fetchWithTimeout180(`https://api.github.com/repos/${owner}/${repo}/readme`, {
          headers: { Accept: "application/vnd.github.raw+json" },
        }),
      ]);
      if (metaResp && metaResp.ok) {
        try {
          const md: any = await metaResp.json();
          const readmeTxt = readmeResp && readmeResp.ok ? (await readmeResp.text()).slice(0, 4800) : "";
          const headerInfo = [
            `Repositori: ${md.full_name || `${owner}/${repo}`}`,
            md.description ? `Deskripsi: ${md.description}` : "",
            `Bahasa Utama: ${md.language || "-"} | Stars: ${md.stargazers_count ?? 0} | Topics: ${(md.topics || []).join(", ")}`,
          ]
            .filter(Boolean)
            .join("\n");
          return {
            url: urlStr,
            platform,
            title: `${md.full_name || `${owner}/${repo}`}${md.description ? ` — ${md.description}` : ""}`.slice(0, 180),
            author: owner,
            content: [headerInfo, readmeTxt, clientBody].filter(Boolean).join("\n\n").slice(0, 6200),
            source_method: "github_rest_api",
          };
        } catch {}
      }
    }
  }

  // 3. Reddit Post & Top Comments via .json
  if (platform === "REDDIT") {
    const cleanReddit = urlStr.split("?")[0]!.replace(/\/+$/, "");
    const rr = await fetchWithTimeout180(`${cleanReddit}.json?limit=6&raw_json=1`, {
      headers: { Accept: "application/json" },
    });
    if (rr && rr.ok) {
      try {
        const rd: any = await rr.json();
        const post = Array.isArray(rd) ? rd[0]?.data?.children?.[0]?.data : rd?.data?.children?.[0]?.data;
        const comments = Array.isArray(rd)
          ? (rd[1]?.data?.children || [])
              .slice(0, 5)
              .map((c: any) => c?.data?.body)
              .filter(Boolean)
          : [];
        if (post?.title) {
          return {
            url: urlStr,
            platform,
            title: `r/${post.subreddit || "reddit"}: ${post.title}`,
            author: post.author ? `u/${post.author}` : "",
            content: [
              post.selftext || "",
              comments.length ? `Komentar Teratas:\n- ${comments.map((c: string) => c.slice(0, 500)).join("\n- ")}` : "",
              clientBody,
            ]
              .filter(Boolean)
              .join("\n\n")
              .slice(0, 5800),
            source_method: "reddit_json",
          };
        }
      } catch {}
    }
  }

  // 4. YouTube via oEmbed + Client TimedText / Jina Reader
  if (platform === "YOUTUBE") {
    const oeResp = await fetchWithTimeout180(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(urlStr)}&format=json`
    );
    let ytTitle = clientTitle;
    let ytAuthor = clientAuthor;
    if (oeResp && oeResp.ok) {
      try {
        const oe: any = await oeResp.json();
        ytTitle = oe?.title || ytTitle;
        ytAuthor = oe?.author_name || ytAuthor;
      } catch {}
    }
    const jinaYt = clientBody.length >= 160 ? "" : await fetchViaJinaReader180(urlStr, 4000);
    const combinedYt = [
      ytTitle ? `Judul Video: ${ytTitle}` : "",
      ytAuthor ? `Kanal: ${ytAuthor}` : "",
      clientBody ? `Transkrip / Deskripsi dari Perangkat:\n${clientBody}` : "",
      jinaYt ? `Ekstraksi Halaman:\n${jinaYt}` : "",
    ]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 6000);

    if (combinedYt.length >= 25) {
      return {
        url: urlStr,
        platform,
        title: ytTitle || "Video YouTube",
        author: ytAuthor,
        content: combinedYt,
        source_method: clientBody ? "client_residential+oembed" : "youtube_oembed+jina",
      };
    }
  }

  // 5. Instagram Reel / Post (Prioritize Phone Residential Prefetch + /embed/captioned/ + Jina Fallback)
  if (platform === "INSTAGRAM") {
    if (clientBody.length >= 24) {
      return {
        url: urlStr,
        platform,
        title: clientTitle || `Konten Instagram${clientAuthor ? ` (${clientAuthor})` : ""}`,
        author: clientAuthor,
        content: [
          clientAuthor ? `Kreator: ${clientAuthor}` : "",
          clientPreview?.extra_meta || "",
          `Isi Caption / Transkrip Konten:\n${clientBody}`,
        ]
          .filter(Boolean)
          .join("\n")
          .slice(0, 5800),
        source_method: "client_residential_instagram_embed",
      };
    }

    const codeMatch = urlStr.match(/instagram\.com\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
    const embedUrl = codeMatch ? `https://www.instagram.com/p/${codeMatch[1]}/embed/captioned/` : urlStr;
    const [embResp, jinaIg] = await Promise.all([
      fetchWithTimeout180(embedUrl, { headers: { Accept: "text/html,application/xhtml+xml" } }, 4000),
      fetchViaJinaReader180(urlStr, 4200),
    ]);

    let htmlMeta = { title: "", description: "", bodyText: "" };
    if (embResp && embResp.ok) {
      htmlMeta = extractHtmlMetaAndText180(await embResp.text());
    }
    const bestIgBody = [htmlMeta.description, htmlMeta.bodyText, jinaIg, clientBody].filter(Boolean).join("\n\n").trim();
    if (bestIgBody.length >= 24) {
      return {
        url: urlStr,
        platform,
        title: clientTitle || htmlMeta.title || `Instagram Reel/Post ${codeMatch?.[1] || ""}`.trim(),
        author: clientAuthor,
        content: bestIgBody.slice(0, 5600),
        source_method: jinaIg ? "instagram_embed+jina" : "instagram_embed_html",
      };
    }
  }

  // 6. Universal Web / Docs / News / Blog via Jina Reader (r.jina.ai) + Direct HTML Fallback + Client Preview
  const jinaMd = await fetchViaJinaReader180(urlStr, 4600);
  if (jinaMd.length >= 45) {
    const firstTitle =
      jinaMd.match(/^Title:\s*(.+)$/m)?.[1]?.trim() ||
      jinaMd.match(/^#\s+(.+)$/m)?.[1]?.trim() ||
      clientTitle ||
      urlStr;
    return {
      url: urlStr,
      platform,
      title: firstTitle.slice(0, 180),
      author: clientAuthor,
      content: [jinaMd, clientBody ? `Catatan Pratinjau Klien:\n${clientBody}` : ""].filter(Boolean).join("\n\n").slice(0, 6400),
      source_method: "jina_reader_markdown",
    };
  }

  const directResp = await fetchWithTimeout180(urlStr, { headers: { Accept: "text/html,text/plain,*/*" } }, 4000);
  if (directResp && directResp.ok) {
    const cType = (directResp.headers.get("Content-Type") || "").toLowerCase();
    const raw = await directResp.text();
    if (cType.includes("json") || cType.includes("text/plain") || cType.includes("markdown")) {
      return {
        url: urlStr,
        platform,
        title: clientTitle || urlStr.slice(0, 140),
        content: raw.slice(0, 6000),
        source_method: "direct_text_fetch",
      };
    }
    const parsed = extractHtmlMetaAndText180(raw);
    const combinedHtml = [parsed.description, parsed.bodyText, clientBody].filter(Boolean).join("\n\n").trim();
    if (combinedHtml.length >= 25) {
      return {
        url: urlStr,
        platform,
        title: parsed.title || clientTitle || urlStr.slice(0, 140),
        content: combinedHtml.slice(0, 5800),
        source_method: "direct_html_meta",
      };
    }
  }

  if (clientBody || clientTitle) {
    return {
      url: urlStr,
      platform,
      title: clientTitle || urlStr,
      author: clientAuthor,
      content: [clientTitle, clientBody, clientPreview?.extra_meta || ""].filter(Boolean).join("\n"),
      source_method: "client_residential_fallback",
    };
  }

  return null;
}

export async function readExternalLinksMultiPlatform180(
  prompt: string,
  rawClientPreviews?: unknown
): Promise<{ contextBlock: string; links: ExtractedLinkSummary180[] }> {
  const clientPreviews: ClientLinkPreview180[] = Array.isArray(rawClientPreviews)
    ? rawClientPreviews
        .filter((x) => x && typeof x === "object" && typeof (x as any).url === "string")
        .map((x: any) => ({
          url: String(x.url).trim(),
          platform: x.platform ? String(x.platform) : undefined,
          title: x.title ? String(x.title) : undefined,
          author: x.author ? String(x.author) : undefined,
          caption_or_body: x.caption_or_body ? String(x.caption_or_body) : undefined,
          extra_meta: x.extra_meta ? String(x.extra_meta) : undefined,
        }))
    : [];

  const urls = extractUrlsFromText180(prompt);
  for (const cp of clientPreviews) {
    if (cp.url.startsWith("http") && !urls.includes(cp.url) && urls.length < 3) {
      urls.push(cp.url);
    }
  }
  if (urls.length === 0) return { contextBlock: "", links: [] };

  const settled = await Promise.all(
    urls.map((u) => {
      const matchedPreview = clientPreviews.find(
        (cp) => cp.url === u || cp.url.split("?")[0] === u.split("?")[0]
      );
      return extractSingleUrl180(u, matchedPreview);
    })
  );

  const links = settled.filter((x): x is ExtractedLinkSummary180 => x !== null && x.content.trim().length > 0);
  if (links.length === 0) return { contextBlock: "", links: [] };

  const blocks = links.map((lnk, idx) =>
    wrapUntrustedDocument161(
      `link_${idx + 1}_${lnk.platform.toLowerCase()}`,
      `URL: ${lnk.url}\nPlatform: ${lnk.platform}\nJudul: ${lnk.title}${lnk.author ? `\nPenulis/Kreator: ${lnk.author}` : ""}\nMetode Baca: ${lnk.source_method}\n\n${lnk.content}`,
      `Ekstraksi Otomatis Link ${lnk.platform}`
    )
  );

  return {
    contextBlock: `[HASIL PEMBACAAN LINK EKSTERNAL OTOMATIS (GUNAKAN ISI ASLI DI BAWAH INI UNTUK MENJAWAB & MENGANALISIS — JANGAN MENGATAKAN TIDAK BISA MEMBACA LINK)]:\n${blocks.join("\n\n")}`,
    links,
  };
}

/** Cloudflare Workers AI $0 Neural Cross-Encoder Memory Reranker (@cf/baai/bge-reranker-base) */
export async function rerankDynamicMemoriesBge180(
  env: V142Env,
  query: string,
  candidateLines: string[]
): Promise<string[]> {
  if (!env?.AI || candidateLines.length <= 3 || query.trim().length < 8) {
    return candidateLines;
  }
  try {
    const capped = candidateLines.slice(0, 10);
    const contexts = capped.map((line) => ({ text: line.slice(0, 480) }));
    const raced: any = await Promise.race([
      env.AI.run("@cf/baai/bge-reranker-base", { query: query.slice(0, 320), contexts }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
    ]);
    const respArr: Array<{ id?: number; score?: number }> | null = Array.isArray(raced?.response)
      ? raced.response
      : Array.isArray(raced)
      ? raced
      : null;
    if (!respArr || respArr.length === 0) return candidateLines;

    const scored = respArr
      .filter((r) => typeof r?.id === "number" && r.id >= 0 && r.id < capped.length)
      .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
    if (scored.length === 0) return candidateLines;

    const ordered: string[] = [];
    const usedIdx = new Set<number>();
    for (const s of scored) {
      const idx = s.id!;
      if (!usedIdx.has(idx)) {
        usedIdx.add(idx);
        ordered.push(capped[idx]!);
      }
    }
    for (let i = 0; i < candidateLines.length; i++) {
      if (!usedIdx.has(i)) ordered.push(candidateLines[i]!);
    }
    return ordered;
  } catch {
    return candidateLines;
  }
}

/** Pure V8-safe Shunting-Yard Deterministic Arithmetic & Percentage Evaluator (Zero eval/Function) */
function evalPureArithmeticAst180(exprRaw: string): number | null {
  let expr = exprRaw
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/\^/g, "**")
    .replace(/(\d)\.(\d{3})(?=\D|$)/g, "$1$2")
    .replace(/,/g, ".")
    .trim();

  if (!/^[\d+\-*/().%\s]+$/.test(expr) || !/[+\-*/%]/.test(expr) || !/\d/.test(expr)) return null;
  expr = expr.replace(/(\d+(?:\.\d+)?)\s*%/g, "($1/100)");

  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (expr.slice(i, i + 2) === "**") {
      tokens.push("**");
      i += 2;
      continue;
    }
    if ("+-*/()".includes(ch)) {
      if (
        (ch === "-" || ch === "+") &&
        (tokens.length === 0 || ["(", "+", "-", "*", "/", "**"].includes(tokens[tokens.length - 1]!))
      ) {
        let num = ch;
        i++;
        while (i < expr.length && /[\d.]/.test(expr[i]!)) {
          num += expr[i]!;
          i++;
        }
        if (num === "-" || num === "+") return null;
        tokens.push(num);
        continue;
      }
      tokens.push(ch);
      i++;
      continue;
    }
    if (/[\d.]/.test(ch)) {
      let num = "";
      while (i < expr.length && /[\d.]/.test(expr[i]!)) {
        num += expr[i]!;
        i++;
      }
      tokens.push(num);
      continue;
    }
    return null;
  }

  if (tokens.length < 3) return null;
  const prec: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "**": 3 };
  const rightAssoc = new Set(["**"]);
  const outQueue: string[] = [];
  const opStack: string[] = [];

  for (const tok of tokens) {
    if (/^[+-]?\d+(?:\.\d+)?$/.test(tok)) {
      outQueue.push(tok);
    } else if (tok in prec) {
      while (opStack.length > 0) {
        const top = opStack[opStack.length - 1]!;
        if (
          top in prec &&
          ((rightAssoc.has(tok) && prec[tok]! < prec[top]!) || (!rightAssoc.has(tok) && prec[tok]! <= prec[top]!))
        ) {
          outQueue.push(opStack.pop()!);
        } else break;
      }
      opStack.push(tok);
    } else if (tok === "(") {
      opStack.push(tok);
    } else if (tok === ")") {
      while (opStack.length > 0 && opStack[opStack.length - 1] !== "(") {
        outQueue.push(opStack.pop()!);
      }
      if (opStack.pop() !== "(") return null;
    }
  }
  while (opStack.length > 0) {
    const op = opStack.pop()!;
    if (op === "(" || op === ")") return null;
    outQueue.push(op);
  }

  const st: number[] = [];
  for (const t of outQueue) {
    if (/^[+-]?\d+(?:\.\d+)?$/.test(t)) {
      st.push(Number(t));
    } else {
      const b = st.pop();
      const a = st.pop();
      if (a === undefined || b === undefined) return null;
      let v = 0;
      if (t === "+") v = a + b;
      else if (t === "-") v = a - b;
      else if (t === "*") v = a * b;
      else if (t === "/") {
        if (Math.abs(b) < 1e-12) return null;
        v = a / b;
      } else if (t === "**") {
        if (Math.abs(b) > 100) return null;
        v = Math.pow(a, b);
      }
      if (!Number.isFinite(v)) return null;
      st.push(v);
    }
  }
  return st.length === 1 && Number.isFinite(st[0]!) ? st[0]! : null;
}

export function evaluateDeterministicMath180(prompt: string): string | null {
  const candidates = String(prompt || "").match(/(?:\(?\s*\d[\d.,\s]*[+\-*/×÷^]\s*[\d.,%\s()+\-*/×÷^]+\d%?\s*\)?)/g);
  if (!candidates) return null;
  const results: string[] = [];
  for (const raw of candidates.slice(0, 3)) {
    const clean = raw.trim();
    // Skip date or time patterns like 2026-12-09 or 08:00-11:00
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean) || /^\d{1,2}-\d{1,2}$/.test(clean)) continue;
    const val = evalPureArithmeticAst180(clean);
    if (val !== null) {
      const formatted = Number.isInteger(val) ? String(val) : Number(val.toFixed(6)).toString();
      results.push(`${clean} = ${formatted}`);
    }
  }
  return results.length > 0
    ? `[VERIFIKASI KALKULATOR DETERMINISTIK EDGE ($0)]: ${results.join(" | ")}`
    : null;
}

/** Bilingual Indonesian-English Native Android Action Intent Parser (Alarm, Timer, Calendar) */
export function detectAndroidActionIntents180(rawPrompt: string, nowEpochMs = Date.now()): AndroidActionCard180[] {
  const text = String(rawPrompt || "")
    .replace(/\[QA_V1\d+\]/gi, "")
    .replace(/^\[[^\]\n]{8,260}\]\s*\n+/, "")
    .trim();
  const low = text.toLowerCase();
  const actions: AndroidActionCard180[] = [];

  // 1. SET_ALARM detection
  if (/\b(pasang\s+alarm|set\s+alarm|buat\s+alarm|nyalakan\s+alarm|alarm\s+(?:jam|pukul)|bangunkan\s+(?:aku|saya)\s+(?:jam|pukul))\b/i.test(low)) {
    const timeM =
      text.match(/(?:alarm[^0-9]{0,28}|jam\s+|pukul\s+)(\d{1,2})(?:[:.](\d{2}))?\s*(pagi|siang|sore|malam|am|pm)?/i) ||
      text.match(/\b(\d{1,2})[:.](\d{2})\s*(pagi|siang|sore|malam|am|pm)?\b/i);
    if (timeM) {
      let hr = parseInt(timeM[1]!, 10);
      const min = timeM[2] ? parseInt(timeM[2], 10) : 0;
      const mer = (timeM[3] || "").toLowerCase();
      if ((mer === "sore" || mer === "malam" || mer === "pm") && hr < 12) hr += 12;
      if (mer === "siang" && hr >= 1 && hr <= 4) hr += 12;
      if ((mer === "pagi" || mer === "am") && hr === 12) hr = 0;
      hr = Math.max(0, Math.min(23, hr));
      const safeMin = Math.max(0, Math.min(59, min));

      const labelM = text.match(/\b(?:untuk|buat|label|judul)\s+([A-Za-z0-9\s\-_]{3,42})/i);
      const cleanLabel = (labelM?.[1] || "Alarm Nexus Synapse")
        .replace(/\b(?:dan|lalu|serta)\s+(?:timer|jadwal|kalender).*$/i, "")
        .trim();
      const hh = String(hr).padStart(2, "0");
      const mm = String(safeMin).padStart(2, "0");

      actions.push({
        id: `act_alarm_${hh}${mm}`,
        type: "SET_ALARM",
        title: `Pasang Alarm ${hh}:${mm} WIB`,
        subtitle: cleanLabel,
        hour: hr,
        minute: safeMin,
        notes: cleanLabel,
      });
    }
  }

  // 2. SET_TIMER detection
  if (/\b(pasang\s+timer|set\s+timer|buat\s+timer|mulai\s+timer|timer\s+(?:fokus\s+|belajar\s+|coding\s+|istirahat\s+)?\d+|hitung\s+mundur)\b/i.test(low)) {
    let totalSec = 0;
    const hrM = low.match(/(\d+)\s*(?:jam|hour|hours|hr)\b/);
    const minM = low.match(/(\d+)\s*(?:menit|mnt|minute|minutes|min)\b/);
    const secM = low.match(/(\d+)\s*(?:detik|dtk|second|seconds|sec)\b/);
    if (hrM) totalSec += parseInt(hrM[1]!, 10) * 3600;
    if (minM) totalSec += parseInt(minM[1]!, 10) * 60;
    if (secM) totalSec += parseInt(secM[1]!, 10);

    if (totalSec > 0 && totalSec <= 86400) {
      const labelM =
        text.match(/timer\s+([A-Za-z][A-Za-z0-9\s\-]{2,32}?)\s+\d+/i) ||
        text.match(/\b(?:untuk|buat)\s+([A-Za-z0-9\s\-]{3,36})/i);
      const timerLabel = (labelM?.[1] || "Fokus Nexus Synapse").trim();
      const durParts: string[] = [];
      if (hrM) durParts.push(`${hrM[1]} jam`);
      if (minM) durParts.push(`${minM[1]} menit`);
      if (secM) durParts.push(`${secM[1]} detik`);

      actions.push({
        id: `act_timer_${totalSec}`,
        type: "SET_TIMER",
        title: `Mulai Timer ${durParts.join(" ")}`,
        subtitle: timerLabel,
        duration_seconds: totalSec,
        notes: timerLabel,
      });
    }
  }

  // 3. ADD_CALENDAR detection
  if (
    /\b(kalender|calendar|jadwalkan|buat\s+jadwal|tambah\s+jadwal|agenda\s+rapat|simpan\s+jadwal|blok\s+waktu)\b/i.test(low) &&
    !/\b(apa\s+jadwal|lihat\s+jadwal|cek\s+jadwal|jadwal\s+kerja\s+rutinku)\b/i.test(low)
  ) {
    // Compute current WIB date components (UTC+7)
    const wibOffsetMs = 7 * 3600 * 1000;
    const wibDate = new Date(nowEpochMs + wibOffsetMs);
    let dayOffset = 0;
    if (/\blusa\b/i.test(low)) dayOffset = 2;
    else if (/\bbesok\b|\btomorrow\b/i.test(low)) dayOffset = 1;

    const rangeM = text.match(/(?:jam|pukul)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(?:sampai|hingga|s\/d|-|to)\s*(\d{1,2})(?:[:.](\d{2}))?/i);
    const singleM = !rangeM ? text.match(/(?:jam|pukul)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(pagi|siang|sore|malam)?/i) : null;

    let startHr = 9;
    let startMin = 0;
    let endHr = 10;
    let endMin = 0;

    if (rangeM) {
      startHr = Math.min(23, parseInt(rangeM[1]!, 10));
      startMin = rangeM[2] ? Math.min(59, parseInt(rangeM[2], 10)) : 0;
      endHr = Math.min(23, parseInt(rangeM[3]!, 10));
      endMin = rangeM[4] ? Math.min(59, parseInt(rangeM[4], 10)) : 0;
      if (endHr < startHr) endHr = Math.min(23, startHr + 1);
    } else if (singleM) {
      startHr = parseInt(singleM[1]!, 10);
      startMin = singleM[2] ? parseInt(singleM[2], 10) : 0;
      const mer = (singleM[3] || "").toLowerCase();
      if ((mer === "sore" || mer === "malam") && startHr < 12) startHr += 12;
      startHr = Math.min(23, startHr);
      endHr = Math.min(23, startHr + 1);
      endMin = startMin;
    }

    const targetWib = new Date(
      Date.UTC(
        wibDate.getUTCFullYear(),
        wibDate.getUTCMonth(),
        wibDate.getUTCDate() + dayOffset,
        startHr,
        startMin,
        0
      )
    );
    const endWib = new Date(
      Date.UTC(
        wibDate.getUTCFullYear(),
        wibDate.getUTCMonth(),
        wibDate.getUTCDate() + dayOffset,
        endHr,
        endMin,
        0
      )
    );
    const startEpoch = targetWib.getTime() - wibOffsetMs;
    const endEpoch = Math.max(startEpoch + 1800_000, endWib.getTime() - wibOffsetMs);

    const calClause =
      text.match(/\b(?:jadwalkan|buat\s+jadwal|tambah(?:kan)?\s+(?:jadwal|ke\s+kalender)|simpan\s+ke\s+kalender|blok\s+waktu)\s+([\s\S]+)$/i)?.[1] || text;
    const cleanedEventTitle = calClause
      .replace(/\b(?:di\s+kalender|ke\s+kalender|hari\s+ini|besok|lusa)\b/gi, " ")
      .replace(/(?:jam|pukul)\s*\d{1,2}(?:[:.]\d{2})?(?:\s*(?:sampai|hingga|s\/d|-)\s*\d{1,2}(?:[:.]\d{2})?)?(?:\s*(?:pagi|siang|sore|malam|wib))?/gi, " ")
      .replace(/\s{2,}/g, " ")
      .trim()
      .slice(0, 64) || "Agenda Fokus Nexus Synapse";

    const dayLabel = dayOffset === 0 ? "Hari Ini" : dayOffset === 1 ? "Besok" : "Lusa";
    const timeStr = `${String(startHr).padStart(2, "0")}:${String(startMin).padStart(2, "0")}–${String(endHr).padStart(2, "0")}:${String(endMin).padStart(2, "0")} WIB`;

    actions.push({
      id: `act_cal_${startEpoch}`,
      type: "ADD_CALENDAR",
      title: cleanedEventTitle,
      subtitle: `${dayLabel} · ${timeStr}`,
      start_epoch_ms: startEpoch,
      end_epoch_ms: endEpoch,
      notes: `Dijadwalkan dari Nexus Synapse: ${text.slice(0, 180)}`,
    });
  }

  return actions;
}
