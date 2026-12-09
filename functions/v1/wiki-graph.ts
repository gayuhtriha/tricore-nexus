import { buildKarpathyWikiGraph180, compileOrSaveWikiPage180, type WikiClusterId } from "../lib/karpathy-wiki-graph-v180";
import { readBodyAndPromptUniversal142, type V142Env, type V142ReqData } from "../lib/synapse-v142-engine";

export const onRequestGet: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { env, request } = context;
  const url = new URL(request.url);
  const includeQa = url.searchParams.get("include_qa") === "1";
  const graph = await buildKarpathyWikiGraph180(env, includeQa);
  return Response.json(graph);
};

export const onRequestPost: PagesFunction<V142Env, any, V142ReqData> = async (context) => {
  const { request, env, data } = context;
  const { body } = await readBodyAndPromptUniversal142(request, data);
  const action = String(body?.action || "COMPILE_TOPIC").toUpperCase();

  try {
    if (action === "SAVE_MARKDOWN") {
      const saved = await compileOrSaveWikiPage180(env, {
        action: "SAVE_MARKDOWN",
        vault_id: body?.vault_id || null,
        topic_or_title: String(body?.title || body?.topic || ""),
        markdown: String(body?.markdown || ""),
        cluster: (body?.cluster as WikiClusterId) || null,
        tags: Array.isArray(body?.tags) ? body.tags : null,
      });
      const graph = await buildKarpathyWikiGraph180(env, Boolean(body?.include_qa));
      return Response.json({ ...saved, version: "1.8.0", graph });
    }

    const compiled = await compileOrSaveWikiPage180(env, {
      action: "COMPILE_TOPIC",
      vault_id: body?.vault_id || null,
      topic_or_title: String(body?.topic || body?.title || ""),
      context_notes: body?.notes || body?.context_notes || null,
      cluster: (body?.cluster as WikiClusterId) || null,
    });
    const graph = await buildKarpathyWikiGraph180(env, Boolean(body?.include_qa));
    return Response.json({ ...compiled, version: "1.8.0", graph });
  } catch (err: any) {
    return Response.json(
      { ok: false, version: "1.8.0", error: err?.message || "Gagal memproses halaman Wiki." },
      { status: 400 }
    );
  }
};
