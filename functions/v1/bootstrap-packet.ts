import { sbSelect } from "../lib/supabase";
import type { Env, NexusRequestData } from "../lib/types";

export const onRequestGet: PagesFunction<Env, any, NexusRequestData> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const format = (url.searchParams.get("format") || "json").toLowerCase();

  const [dnaRows, bioRows, entityRows, axiomRows, habitRows, modelRows, recentVault] =
    await Promise.all([
      sbSelect<{ dna_markdown: string; version: number; updated_at: string }>(
        env,
        "core_dna_capsule",
        "select=dna_markdown,version,updated_at&id=eq.1"
      ),
      sbSelect<Record<string, unknown>>(
        env,
        "biolab_daily_metrics",
        "select=*&order=metric_date.desc&limit=1"
      ),
      sbSelect<{
        entity_slug: string;
        entity_type: string;
        hard_signatures: unknown[];
        architecture_map: string;
        last_touched_at: string;
      }>(
        env,
        "context_entities",
        "select=entity_slug,entity_type,hard_signatures,architecture_map,last_touched_at&order=last_touched_at.desc&limit=12"
      ),
      sbSelect<{
        abstract_pattern_name: string;
        domain_agnostic_rule: string;
        boundary_conditions: string;
        validation_count: number;
      }>(
        env,
        "universal_logic_axioms",
        "select=abstract_pattern_name,domain_agnostic_rule,boundary_conditions,validation_count&promoted_global=eq.true&limit=10"
      ),
      sbSelect<{ domain_scope: string; rule_statement: string; confidence: number }>(
        env,
        "user_habits",
        "select=domain_scope,rule_statement,confidence&active=eq.true&order=confidence.desc&limit=15"
      ),
      sbSelect<{
        model_id: string;
        provider: string;
        personal_elo: number;
        global_reasoning_score: number;
        is_active: boolean;
      }>(
        env,
        "frontier_models",
        "select=model_id,provider,personal_elo,global_reasoning_score,is_active&is_active=eq.true&order=personal_elo.desc"
      ),
      sbSelect<{
        trace_id: string;
        category: string;
        title: string;
        distilled_summary: string;
        created_at: string;
      }>(
        env,
        "vault_items",
        "select=trace_id,category,title,distilled_summary,created_at&is_active=eq.true&order=created_at.desc&limit=10"
      ),
    ]);

  const packet = {
    generated_at: new Date().toISOString(),
    system: "Tri-Core Nexus Sovereign Exocortex v1.0",
    origin: url.origin,
    core_dna: dnaRows[0] ?? null,
    biolab_latest: bioRows[0] ?? null,
    active_models: modelRows,
    context_entities: entityRows,
    promoted_axioms: axiomRows,
    active_habits: habitRows,
    recent_memories: recentVault,
  };

  if (format === "md" || format === "markdown") {
    const md = [
      `# TRI-CORE NEXUS // CROSS-WORKSPACE BOOTSTRAP PACKET`,
      `- Generated At: \`${packet.generated_at}\``,
      `- Endpoint Origin: \`${packet.origin}\``,
      `- DNA Version: \`v${packet.core_dna?.version ?? 1}\``,
      ``,
      `## 1. Core Identity DNA`,
      packet.core_dna?.dna_markdown || "-",
      ``,
      `## 2. Bio-Cognitive Governor State`,
      packet.biolab_latest
        ? `- Date: \`${packet.biolab_latest.metric_date}\` | Readiness: **${packet.biolab_latest.readiness_index}/100** | HRV: \`${packet.biolab_latest.hrv_status}\``
        : `- Default Readiness: 80/100`,
      ``,
      `## 3. Active Project & Domain Entities`,
      ...(entityRows.length
        ? entityRows.map(
            (e) => `- **${e.entity_slug}** (\`${e.entity_type}\`): ${e.architecture_map}`
          )
        : ["- None registered"]),
      ``,
      `## 4. Active Domain Habits`,
      ...(habitRows.length
        ? habitRows.map((h) => `- [${h.domain_scope}] ${h.rule_statement} (conf: ${h.confidence})`)
        : ["- None"]),
      ``,
      `## 5. Promoted Universal Logic Axioms (Validation >= 3)`,
      ...(axiomRows.length
        ? axiomRows.map(
            (a) =>
              `- **${a.abstract_pattern_name}** (n=${a.validation_count}): ${a.domain_agnostic_rule} _[Boundary: ${a.boundary_conditions}]_`
          )
        : ["- Quarantine active (<3 validations)"]),
      ``,
      `## 6. Recent Distilled Episodic Memories`,
      ...(recentVault.length
        ? recentVault.map(
            (m) => `- \`${m.trace_id}\` [${m.category}] **${m.title}** — ${m.distilled_summary}`
          )
        : ["- Empty"]),
    ].join("\n");

    return new Response(md, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="nexus_bootstrap_packet.md"`,
      },
    });
  }

  return new Response(JSON.stringify({ ok: true, packet }, null, 2), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
