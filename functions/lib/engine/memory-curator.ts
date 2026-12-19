import { detectAndroidActionIntents180 } from "../native-tools-v180";
import {
  canonicalizeTopicKey150,
  isQaProbeText160,
  normalizeScope150,
  sha256Hex142,
  stripAttachmentsAndHints150,
  type V142Env,
} from "./core-types-crypto";
import { embed1024Str150, sbInsert142, sbRpc142, sbSelect142, sbUpdate142 } from "./supabase-embed";
import { PHONE_TOKEN_SCRUB_RE, getActiveCandidates142, hasKuPossessive } from "./wallet-and-router";
import { parseHabitMeta150 } from "./biolab-distiller";
import { callOneModel142 } from "./provider-calls";
import { encodeToonTable190 } from "./toon-and-compactor";
import { parseStrictJsonObject } from "./council-heuristics";
import { logSwallowed } from "./log-swallowed";

const HYPOTHETICAL_GATE_RE =
  /^\s*(?:misal(?:nya|kan)?|seandainya|andai\s*kata|umpama(?:nya)?|anggap(?:lah)?|contoh(?:nya)?\s+kalau|kalau\s+misalnya|pura-pura)\b/i;

export function isCuratorV2Enabled(env: V142Env): boolean {
  return env.CURATOR_V2 !== "0";
}

function stripRawPinMarker(text: string): string {
  return String(text || "").replace(/\[PINNED\]\s*/gi, "").trim();
}

export async function runEpistemicMemoryLifecycle150(
  env: V142Env,
  rawPrompt: string,
  traceId: string,
  sourceType: "voice" | "text" = "text"
): Promise<{ saved: boolean; opSummary: string[]; facts: string[] }> {
  const { userStatementOnlyForMemory, hasExternalAttachment } = stripAttachmentsAndHints150(rawPrompt);
  const u = stripRawPinMarker(userStatementOnlyForMemory);
  if (hasExternalAttachment && u.length < 9) {
    return { saved: false, opSummary: ["ATTACHMENT_ISOLATED_SKIPPED"], facts: [] };
  }
  if (u.length < 9 || u.split(/\s+/).length < 2) return { saved: false, opSummary: [], facts: [] };

  if (HYPOTHETICAL_GATE_RE.test(u)) {
    return { saved: false, opSummary: ["HYPOTHETICAL_SKIPPED"], facts: [] };
  }

  const isDeleteCmd =
    /\b(lupakan\s+(?:catatan|jadwal|fakta|ingatan|yang\s+tadi|barusan)|hapus\s+(?:catatan|jadwal|memori|ingatan|fakta)|batalkan\s+catatan|jangan\s+simpan\s+yang\s+(?:tadi|barusan))\b/i.test(u);
  const explicitCommit =
    /\b(simpan(?:kan)?|catat(?:kan)?|ingat(?:kan)?|ralat|koreksi|perbarui|sebenarnya|mulai\s+sekarang|ubah\s+jadwal|ganti\s+jadwal|ganti\s+jadi)\b/i.test(u);

  const isPureDeleteLast =
    /\b(lupakan\s+(?:catatan\s+|ingatan\s+)?(?:yang\s+)?(?:tadi|barusan|terakhir)|hapus\s+(?:catatan|ingatan)\s+(?:tadi|barusan|terakhir))\b/i.test(u) &&
    u.split(/\s+/).length <= 8;

  if (isPureDeleteLast) {
    const recentCutoffMs = Date.now() - 15 * 60_000;
    const nowIso = new Date().toISOString();
    const [recentHabits, recentVault] = await Promise.all([
      sbSelect142<{ id: string; rule_statement: string; updated_at: string }>(env, "user_habits", "select=id,rule_statement,updated_at&active=eq.true&order=updated_at.desc&limit=6").catch(() => []),
      sbSelect142<{ id: string; distilled_summary: string; structured_data: any; created_at: string }>(env, "vault_items", "select=id,distilled_summary,structured_data,created_at&is_active=eq.true&category=neq.BIOLAB_REPORT&order=created_at.desc&limit=6").catch(() => []),
    ]);
    const th = recentHabits.find(
      (h) => !String(h.rule_statement || "").includes("[PINNED]") && Date.parse(h.updated_at || "") >= recentCutoffMs
    );
    const tv = recentVault.find(
      (v) => !String(v.distilled_summary || "").includes("[PINNED]") && Date.parse(v.created_at || "") >= recentCutoffMs
    );
    const [hRes, vRes] = await Promise.allSettled([
      th ? sbUpdate142(env, "user_habits", `id=eq.${th.id}`, { active: false, invalid_at: nowIso, updated_at: nowIso }) : Promise.resolve(null),
      tv
        ? sbUpdate142(env, "vault_items", `id=eq.${tv.id}`, {
            is_active: false,
            invalid_at: nowIso,
            structured_data: { ...(tv.structured_data || {}), invalid_at: nowIso },
          })
        : Promise.resolve(null),
      env.NEXUS_KV.delete("OPTIMISTIC_RECENT_FACTS_V15"),
    ]);
    const deletedAny = Boolean((th && hRes.status === "fulfilled") || (tv && vRes.status === "fulfilled"));
    return { saved: deletedAny, opSummary: [deletedAny ? "DELETE_LAST" : "DELETE_LAST_NOOP"], facts: [] };
  }

  const uNoQa = u.replace(/^\[QA_[^\]]+\]\s*/i, "").trim();
  const wordCount = uNoQa.split(/\s+/).filter(Boolean).length;
  const isBareGreetingOrComplaint =
    /^(?:halo|hai|hi|tes|test|ping|oke|ok|sip|siap|mantap|makasih|terima\s*kasih|lanjut|lanjutkan)\W*$/i.test(uNoQa) ||
    /\b(?:kenapa\s+.*\bbodoh\b|masih\s+bodoh|tidak\s+bisa\s+merecall)\b/i.test(uNoQa);
  if (isBareGreetingOrComplaint) return { saved: false, opSummary: [], facts: [] };

  const hasPersonalOrCorrectionSignal =
    explicitCommit ||
    isDeleteCmd ||
    hasKuPossessive(uNoQa) ||
    /\b(aku|saya|gue|gua|gw|kami|kita|diriku|milikku|namanya|ralat|bukan\s+\w+\s+tapi|maksudku|sebenarnya|kalau\s+(?:di\s+rumah|tidur|kerja|malam|pagi|sore|hujan|keluar|baterai)|jam\s+tangan|melepas\s+jam|lepas\s+jam|garmin|jadwal|rutin|biasa(?:nya)?|setiap|tiap|alergi|pantangan|suplemen|target|preferensi|hobi|pacar|pasangan|keluarga|motor|mobil|kantor|domisili|tinggal|proyek|kode\s+proyek|server|repo|akun|anggaran|budget|gaji|cicilan)\b/i.test(uNoQa);

  const startsWithPureQueryVerb =
    /^(?:apa|apakah|adakah|bagaimana|gimana|kenapa|mengapa|berapa|jam\s+berapa|kapan|siapa|dimana|di\s+mana|tolong\s+jelaskan|jelaskan|berikan|rangkum|bandingkan|hitung|sebutkan|tampilkan|coba\s+(?:sebutkan|jelaskan|hitung)|buatkan\s+(?:kode|tabel|grafik|script|contoh|ringkasan))\b/i.test(uNoQa);

  const hasDeclarativeClauseAlongsideQuestion =
    /[,.;]/.test(uNoQa.replace(/\?+$/, "")) &&
    /\b(aku|saya|gue|biasa(?:nya)?|tiap|setiap|rutin|pakai|lepas|melepas|berangkat|pulang|punya|namanya|tinggal|kerja|ralat|maksudku|sebenarnya)\b/i.test(uNoQa);

  const isPureRecallOrGeneralQuestion =
    !explicitCommit &&
    !isDeleteCmd &&
    !hasDeclarativeClauseAlongsideQuestion &&
    (startsWithPureQueryVerb || (/\?\s*$/.test(uNoQa) && !hasPersonalOrCorrectionSignal));

  if (isPureRecallOrGeneralQuestion) return { saved: false, opSummary: [], facts: [] };
  if (!hasPersonalOrCorrectionSignal && wordCount < 5) return { saved: false, opSummary: [], facts: [] };

  if (
    !explicitCommit &&
    detectAndroidActionIntents180(u).length > 0 &&
    !/\b(rutin|setiap\s+hari|selalu|biasanya|jadwal\s+kerja\s+rutin)\b/i.test(u)
  ) {
    return { saved: false, opSummary: [], facts: [] };
  }

  const isTransientOneOff =
    /\b(hari\s+ini\s+(?:aja|saja)|khusus\s+hari\s+ini|cuma\s+hari\s+ini|kebetulan\s+tadi|sementara\s+hari\s+ini)\b/i.test(u) &&
    !explicitCommit;

  const [candidates, existingHabits, existingVaultNotes] = await Promise.all([
    getActiveCandidates142(env),
    sbSelect142<{ id: string; domain_scope: string; rule_statement: string; confidence: number }>(
      env,
      "user_habits",
      "select=id,domain_scope,rule_statement,confidence&active=eq.true&order=updated_at.desc&limit=35"
    ).catch(() => []),
    sbSelect142<{ id: string; title: string; distilled_summary: string; structured_data: any }>(
      env,
      "vault_items",
      "select=id,category,title,distilled_summary,structured_data&is_active=eq.true&category=neq.BIOLAB_REPORT&order=created_at.desc&limit=45"
    ).catch(() => []),
  ]);

  if (isTransientOneOff) {
    const nowIso = new Date().toISOString();
    const dateIso = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const cleanEp = u.replace(PHONE_TOKEN_SCRUB_RE, "").trim();
    const vecStr = await embed1024Str150(env, `Catatan Episodik ${dateIso}. ${cleanEp}`);
    if (vecStr) {
      await sbInsert142(
        env,
        "vault_items",
        {
          trace_id: `${traceId}_ep`,
          entity_id: null,
          source_type: sourceType,
          category: "EVENT_TASK",
          title: `[Episodik ${dateIso}] Catatan Harian Sementara`,
          distilled_summary: cleanEp,
          structured_data: { episodic_date: dateIso, temporary_episode: true, valid_at: nowIso, invalid_at: null, superseded_by: null },
          deliverable_manifest: [],
          r2_source_key: null,
          content_hash: await sha256Hex142(`EP150:${dateIso}:${cleanEp}`),
          is_active: true,
          embedding_version: "bge-m3-v1",
          embedding: vecStr,
        },
        "content_hash"
      ).catch((err) => logSwallowed("memory-curator:L149", err));
    }
    return { saved: true, opSummary: ["EPISODIC_NOTE"], facts: [cleanEp] };
  }

  const fallbackPaidCand = candidates.find((c) => c.model_id === "gpt-6-luna") || null;

  const compactExistingRows = existingHabits.slice(0, 18).map((h) => {
    const m = parseHabitMeta150(h.rule_statement);
    return {
      id: h.id,
      scope: h.domain_scope,
      topic_key: m.topicKey ? canonicalizeTopicKey150(m.topicKey, m.cleanFact) : "-",
      ver: m.version,
      pin: m.pinned ? 1 : 0,
      fact: m.cleanFact,
    };
  });
  const toonExistingHabits = encodeToonTable190(
    "existing_habits",
    ["id", "scope", "topic_key", "ver", "pin", "fact"],
    compactExistingRows
  );

  let ops: any[] = [];
  {
    const sys = [
      "Kamu adalah Mesin Kurasi, Klasifikasi & Validasi Memori Bi-Temporal Otonom v2.0.0.",
      "1. Ekstrak semua fakta kehidupan nyata yang diceritakan langsung oleh PENGGUNA (meski disampaikan santai sambil bertanya tanpa kata simpan/catat): jadwal kerja, rutinitas harian, jadwal berkendara motor/komuter, pasangan/pacar/keluarga, hobi, kebiasaan tidur/ngopi/olahraga, alergi, target belajar/proyek, anggaran, atau perintah hapus. Abaikan murni bagian kalimat tanya, ambil fakta deklaratifnya saja.",
      "2. KLASIFIKASI 6 DOMAIN WAJIB: GLOBAL (jadwal kerja/rutin/keluarga/umum), BIOLAB (kesehatan/tidur/olahraga/alergi), SYSTEM_ARCH (kode/proyek/server), FINANCE (anggaran/gaji/biaya), CONTENT (kreatif/video), VISUAL_CALIBRATION (tema/UI).",
      "3. PARTIAL_UPDATE & KOREKSI/RALAT CERDAS: Jika pengguna meralat/mengoreksi fakta sebelumnya (misal 'ralat, bukan X tapi Y' atau mengubah sebagian jadwal/aturan), gunakan op \"PARTIAL_UPDATE\" dengan \"target_id\" fakta lama yang relevan dan tulis \"fact_text\" bersih yang sudah diperbaiki!",
      "4. CORROBORATE: Jika pengguna menyampaikan fakta yang isinya persis sama tanpa detail baru, gunakan op \"CORROBORATE\" dengan \"target_id\" fakta lama.",
      "5. DELETE_TOPIC: Jika pengguna meminta menghapus/melupakan catatan atau topik tertentu, gunakan op \"DELETE_TOPIC\" dengan \"target_id\" (bila ada di EXISTING_HABITS) dan 1-3 kata kunci spesifik di \"topic_keywords\".",
      "6. Tulis fact_text secara lugas dan alami seperti catatan pribadi sehari-hari (JANGAN memakai awalan kaku laporan pihak ketiga seperti 'Pengguna memiliki kebiasaan...' atau 'Gayuh merupakan...'). Dilarang menyertakan merek/tipe smartphone atau kalimat pengandaian.",
      "Balas HANYA JSON murni: {\"operations\":[{\"op\":\"ADD\",\"topic_key\":\"jadwal_kerja_rutin\",\"domain_scope\":\"GLOBAL\",\"title\":\"Jadwal Kerja Rutin\",\"fact_text\":\"...\",\"target_id\":null,\"topic_keywords\":[],\"confidence\":0.96}]} atau {\"operations\":[{\"op\":\"NOOP\"}]}",
    ].join("\n");

    const usr = `EXISTING_HABITS_TOON:\n${toonExistingHabits}\n\nPESAN PENGGUNA:\n${u}`;
    let rawTxt = "";
    if (env.AI) {
      const aiOut: any = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
        messages: [
          { role: "system", content: sys },
          { role: "user", content: usr },
        ],
        max_tokens: 640,
        temperature: 0.15,
        response_format: { type: "json_object" },
      }).catch(() => null);
      rawTxt = String(aiOut?.response ?? aiOut?.choices?.[0]?.message?.content ?? "").trim();
    }
    if (!rawTxt && fallbackPaidCand) {
      const rawRes = await callOneModel142(fallbackPaidCand, sys, "", usr, 640, "nexus-memory-curator-v190", null, env);
      rawTxt = rawRes?.text || "";
    }
    if (rawTxt) {
      const parsed = parseStrictJsonObject(rawTxt);
      if (parsed && Array.isArray(parsed.operations)) {
        ops = parsed.operations;
      } else {
        logSwallowed("memory-curator:L209", new SyntaxError("NO_VALID_JSON_OBJECT_IN_CURATOR_RESPONSE"));
      }
    }
  }

  if (
    ops.length === 0 &&
    /\b(jadwal\s+kerja(?:ku|\s+saya)|jam\s+kerja(?:ku|\s+saya)|(?:simpan|catat|ingat)\s+(?:bahwa|ke\s+memori))\b/i.test(u)
  ) {
    const isSched = /\b(jadwal|jam\s*kerja|senin|sabtu)\b/i.test(u);
    ops = [
      {
        op: "ADD",
        topic_key: isSched ? "jadwal_kerja_rutin" : "catatan_pribadi",
        domain_scope: normalizeScope150(null, u),
        title: isSched ? "Jadwal Kerja Rutin" : "Catatan Memori Global",
        fact_text: u.replace(PHONE_TOKEN_SCRUB_RE, "").trim(),
        target_id: null,
        confidence: 0.95,
      },
    ];
  }

  const nowIso = new Date().toISOString();
  const savedFacts: string[] = [];
  const opSummary: string[] = [];
  const optimisticBatch: Array<{ topicKey: string; scope: string; fact: string; ts: number }> = [];
  const hasProbeMarker = isQaProbeText160(u);
  const probeTagMatch = u.match(/\[QA_[^\]]+\]/i);
  const probePrefix = hasProbeMarker ? `${probeTagMatch ? probeTagMatch[0] : "[QA_V160]"} ` : "";

  for (let i = 0; i < ops.length; i++) {
    const item = ops[i];
    const op = String(item?.op || "NOOP").toUpperCase();
    if (op === "NOOP") continue;

    if (op === "DELETE_TOPIC") {
      const genericStop = new Set(["project", "proyek", "catatan", "memori", "topik", "data", "info", "aturan", "jadwal", "rutinitas", "kebiasaan"]);
      const rawKwInput = [
        ...(Array.isArray(item?.topic_keywords) ? item.topic_keywords : []),
        ...uNoQa
          .replace(/^(?:tolong|mohon|coba)?\s*(?:hapus|lupakan|buang|bersihkan)\s+(?:dan\s+(?:hapus|lupakan)\s+)?(?:catatan|memori|data|info)?\s*(?:soal|tentang|mengenai)?\s*/i, "")
          .replace(/\b(?:tadi|barusan|dari\s+memori|di\s+memori)\b/gi, " ")
          .split(/[\s\-_/.,;:]+/),
      ];
      const kws = Array.from(
        new Set(
          rawKwInput
            .flatMap((k: any) => String(k).toLowerCase().split(/[\s\-_/.,;:]+/))
            .map((w: string) => w.replace(/[^a-z0-9]/g, "").trim())
            .filter((w: string) => w.length >= 4 && !genericStop.has(w))
        )
      ).slice(0, 5);

      for (const h of existingHabits) {
        const meta = parseHabitMeta150(h.rule_statement);
        if (meta.pinned && !explicitCommit && !isDeleteCmd) continue;
        const matchId = item?.target_id && String(h.id) === String(item.target_id);
        const matchKw = kws.length > 0 && kws.some((kw: string) => meta.cleanFact.toLowerCase().includes(kw));
        if (matchId || matchKw) {
          await sbUpdate142(env, "user_habits", `id=eq.${h.id}`, { active: false, invalid_at: nowIso, updated_at: nowIso }).catch((err) => logSwallowed("memory-curator:L269", err));
        }
      }
      for (const v of existingVaultNotes) {
        const lowV = `${v.title} ${v.distilled_summary}`.toLowerCase();
        if (kws.length > 0 && kws.some((kw: string) => lowV.includes(kw))) {
          await sbUpdate142(env, "vault_items", `id=eq.${v.id}`, {
            is_active: false,
            invalid_at: nowIso,
            structured_data: { ...(v.structured_data || {}), invalid_at: nowIso },
          }).catch((err) => logSwallowed("memory-curator:L278", err));
        }
      }
      if (kws.length > 0) {
        const orClauses = kws.map((kw) => `title.ilike.*${encodeURIComponent(kw)}*,distilled_summary.ilike.*${encodeURIComponent(kw)}*`).join(",");
        await sbUpdate142(env, "vault_items", `is_active=eq.true&category=neq.BIOLAB_REPORT&is_pinned=eq.false&or=(${orClauses})`, { is_active: false, invalid_at: nowIso }).catch((err) => logSwallowed("memory-curator:L283", err));
        try {
          const [optRaw, wbRaw] = await Promise.all([
            env.NEXUS_KV.get("OPTIMISTIC_RECENT_FACTS_V15"),
            env.NEXUS_KV.get("SYNAPSE_WORKING_BUFFER_V15"),
          ]);
          if (optRaw) {
            const optArr = (JSON.parse(optRaw) as Array<any>).filter(
              (o) => !kws.some((kw: string) => String(o?.fact || "").toLowerCase().includes(kw))
            );
            await env.NEXUS_KV.put("OPTIMISTIC_RECENT_FACTS_V15", JSON.stringify(optArr));
          }
          if (wbRaw) {
            const wbArr = (JSON.parse(wbRaw) as Array<any>).filter(
              (t) => !kws.some((kw: string) => String(t?.text || "").toLowerCase().includes(kw))
            );
            await env.NEXUS_KV.put("SYNAPSE_WORKING_BUFFER_V15", JSON.stringify(wbArr));
          }
        } catch (err) { logSwallowed("memory-curator:L301", err); }
      }
      opSummary.push("DELETE_TOPIC");
      continue;
    }

    if (op === "CORROBORATE" && item?.target_id) {
      const targetH = existingHabits.find((h) => String(h.id) === String(item.target_id));
      if (targetH) {
        const meta = parseHabitMeta150(targetH.rule_statement);
        const nextVer = meta.version + 1;
        const nextConf = Math.min(0.99, Math.max(Number(targetH.confidence) || 0.95, 0.95) + 0.02);
        const canonTopic = canonicalizeTopicKey150(meta.topicKey || "fakta_pribadi", meta.cleanFact);
        const prefix = `${meta.pinned ? "[PINNED] " : ""}[topik:${canonTopic}] [v${nextVer}]`;
        await sbUpdate142(env, "user_habits", `id=eq.${targetH.id}`, {
          rule_statement: `${prefix} ${meta.cleanFact}`,
          confidence: nextConf,
          updated_at: nowIso,
        }).catch((err) => logSwallowed("memory-curator:L319", err));
        opSummary.push(`CORROBORATE:${canonTopic}:v${nextVer}`);
        savedFacts.push(meta.cleanFact);
      }
      continue;
    }

    if (op !== "ADD" && op !== "PARTIAL_UPDATE") continue;

    let rawFact = parseHabitMeta150(String(item?.fact_text || "")).cleanFact;
    if (rawFact.length < 8) continue;
    if (probePrefix && !isQaProbeText160(rawFact)) {
      rawFact = `${probePrefix}${rawFact}`;
    }

    const topicKey = canonicalizeTopicKey150(String(item?.topic_key || ""), rawFact);
    const scope = normalizeScope150(item?.domain_scope, rawFact);
    const baseTitle = String(item?.title || `Memori Global: ${topicKey}`).replace(PHONE_TOKEN_SCRUB_RE, "").trim().slice(0, 125);
    const title = probePrefix && !isQaProbeText160(baseTitle) ? `${probePrefix}${baseTitle}` : baseTitle;

    const matchingOldHabits = existingHabits.filter((oldH) => {
      if (hasProbeMarker && !isQaProbeText160(oldH.rule_statement)) return false;
      if (item?.target_id && String(oldH.id) === String(item.target_id)) return true;
      const m = parseHabitMeta150(oldH.rule_statement);
      if (!m.topicKey) return false;
      return canonicalizeTopicKey150(m.topicKey, m.cleanFact) === topicKey;
    });

    const anyOldPinned = matchingOldHabits.some((h) => String(h.rule_statement || "").includes("[PINNED]"));
    const highestOldConf = matchingOldHabits.reduce((mx, h) => Math.max(mx, Number(h.confidence) || 0.9), 0);
    const maxOldVersion = matchingOldHabits.reduce((mx, h) => Math.max(mx, parseHabitMeta150(h.rule_statement).version), 0);

    if (anyOldPinned && !explicitCommit && op !== "PARTIAL_UPDATE") {
      continue;
    }

    const nextVersion = maxOldVersion > 0 ? maxOldVersion + 1 : 1;
    const baseConf = sourceType === "voice" ? 0.88 : 0.95;
    const nextConf = anyOldPinned ? 1.0 : Math.min(0.99, Math.max(baseConf, highestOldConf) + (maxOldVersion > 0 ? 0.02 : 0));
    // Probe C/C2: JANGAN pernah parse [PINNED] dari rawPrompt atau lampiran!
    const preservePin = !hasProbeMarker && anyOldPinned;
    const cleanFactNoPin = stripRawPinMarker(rawFact);
    const vecStr = await embed1024Str150(env, `[${scope}] ${title}. ${cleanFactNoPin}`);

    if (isCuratorV2Enabled(env)) {
      const contentHash = await sha256Hex142(`SOV200:${topicKey}:v${nextVersion}:${cleanFactNoPin}`);
      const rpcRes = await sbRpc142<{
        saved?: boolean;
        action?: string;
        reason?: string;
        version?: number;
      }>(env, "curate_fact", {
        p_topic_key: topicKey,
        p_domain_scope: scope,
        p_rule_statement: cleanFactNoPin,
        p_title: title,
        p_distilled_summary: cleanFactNoPin,
        p_source_type: sourceType,
        p_source_origin: hasExternalAttachment ? "attachment" : "user",
        p_trace_id: `${traceId}_m${i}`,
        p_content_hash: contentHash,
        p_embedding: vecStr,
        p_confidence: nextConf,
        p_explicit_commit: explicitCommit,
        p_is_pinned: false,
        p_requires_review: hasExternalAttachment,
        p_structured_data: {
          topic_key: topicKey,
          domain_scope: scope,
          version: nextVersion,
          global_sovereign_memory: !hasExternalAttachment,
        },
      }).catch((err) => {
        logSwallowed("memory-curator:curate_fact", err);
        return { saved: false, action: "FAILED", reason: "RPC_ERROR", version: undefined };
      });

      if (!rpcRes?.saved) {
        opSummary.push(`${rpcRes?.action || "FAILED"}:${topicKey}:${rpcRes?.reason || "NOT_SAVED"}`);
        continue;
      }

      const persistedVersion = Number(rpcRes.version || nextVersion);
      savedFacts.push(cleanFactNoPin);
      opSummary.push(`${op}:${topicKey}:v${persistedVersion}`);
      if (!hasProbeMarker) {
        optimisticBatch.push({ topicKey, scope, fact: cleanFactNoPin, ts: Date.now() });
      }
      continue;
    }

    // Legacy fallback (hanya aktif bila CURATOR_V2="0"): INSERT dulu baru nonaktifkan baris lama agar Probe B aman
    if (hasExternalAttachment) {
      opSummary.push(`QUARANTINED_SKIPPED:${topicKey}`);
      continue;
    }

    const finalRuleStmt = `${preservePin ? "[PINNED] " : ""}[topik:${topicKey}] [v${nextVersion}] ${cleanFactNoPin}`;
    const insertedHabits = await sbInsert142<{ id: string }>(env, "user_habits", {
      domain_scope: scope,
      rule_statement: finalRuleStmt,
      confidence: nextConf,
      active: true,
      updated_at: nowIso,
    }).catch((err) => {
      logSwallowed("memory-curator:L371", err);
      return [];
    });
    if (!insertedHabits || insertedHabits.length === 0) {
      opSummary.push(`FAILED:${topicKey}:INSERT_HABIT_FAILED`);
      continue;
    }

    const newHabitId = insertedHabits[0]?.id || null;
    for (const oldH of matchingOldHabits) {
      if (newHabitId && oldH.id === newHabitId) continue;
      await sbUpdate142(env, "user_habits", `id=eq.${oldH.id}`, {
        active: false,
        invalid_at: nowIso,
        superseded_by: newHabitId,
        updated_at: nowIso,
      }).catch((err) => logSwallowed("memory-curator:L361", err));
    }

    let newVaultId: string | null = null;
    if (vecStr) {
      const insV = await sbInsert142<{ id: string }>(
        env,
        "vault_items",
        {
          trace_id: `${traceId}_m${i}`,
          entity_id: null,
          source_type: sourceType,
          category: "PERSONAL_NOTE",
          title,
          distilled_summary: cleanFactNoPin,
          structured_data: {
            topic_key: topicKey,
            domain_scope: scope,
            version: nextVersion,
            confidence: nextConf,
            global_sovereign_memory: true,
            valid_at: nowIso,
            invalid_at: null,
            superseded_by: null,
          },
          deliverable_manifest: [],
          r2_source_key: null,
          content_hash: await sha256Hex142(`SOV160:${topicKey}:v${nextVersion}:${cleanFactNoPin}`),
          is_active: true,
          embedding_version: "bge-m3-v1",
          embedding: vecStr,
        },
        "content_hash"
      ).catch(() => []);
      newVaultId = insV?.[0]?.id || null;
    }

    if (newVaultId) {
      for (const oldV of existingVaultNotes) {
        if (oldV.id === newVaultId) continue;
        if (hasProbeMarker && !isQaProbeText160(oldV.distilled_summary) && !isQaProbeText160(oldV.title)) continue;
        if (String(oldV.distilled_summary || "").includes("[PINNED]") && !explicitCommit) continue;
        const oldVTopicRaw = String(oldV.structured_data?.topic_key || "");
        const oldVCanon = oldVTopicRaw ? canonicalizeTopicKey150(oldVTopicRaw, oldV.distilled_summary || "") : "";
        if (oldVCanon === topicKey || (oldV.title && oldV.title.toLowerCase() === title.toLowerCase())) {
          await sbUpdate142(env, "vault_items", `id=eq.${oldV.id}`, {
            is_active: false,
            invalid_at: nowIso,
            superseded_by: newVaultId,
            structured_data: {
              ...(oldV.structured_data || {}),
              valid_at: oldV.structured_data?.valid_at || null,
              invalid_at: nowIso,
              superseded_by: newVaultId,
            },
          }).catch((err) => logSwallowed("memory-curator:L424", err));
        }
      }
    }

    savedFacts.push(cleanFactNoPin);
    opSummary.push(`${op}:${topicKey}:v${nextVersion}`);
    if (!hasProbeMarker) {
      optimisticBatch.push({ topicKey, scope, fact: cleanFactNoPin, ts: Date.now() });
    }
  }

  if (optimisticBatch.length > 0) {
    try {
      const prevRaw = await env.NEXUS_KV.get("OPTIMISTIC_RECENT_FACTS_V15");
      const prev = prevRaw ? (JSON.parse(prevRaw) as Array<{ topicKey: string; scope: string; fact: string; ts: number }>) : [];
      const filteredPrev = prev.filter((p) => Date.now() - p.ts < 600_000 && !optimisticBatch.some((n) => n.topicKey === p.topicKey));
      await env.NEXUS_KV.put("OPTIMISTIC_RECENT_FACTS_V15", JSON.stringify([...optimisticBatch, ...filteredPrev].slice(0, 15)));
    } catch (err) { logSwallowed("memory-curator:L441", err); }
  }

  return { saved: savedFacts.length > 0, opSummary, facts: savedFacts };
}
