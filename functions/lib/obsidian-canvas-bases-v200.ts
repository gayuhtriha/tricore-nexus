import type { ObsidianExtraFile180, WikiClusterId, WikiGraphEdge180, WikiGraphNode180 } from "./karpathy-wiki-graph-v180";

/**
 * Obsidian JSON Canvas 1.0 (`Konstelasi.canvas`) & Obsidian Bases YAML (`Brankas.base`) Generator
 * Follows `kepano/obsidian-skills` open specifications so exported `.zip` vaults render spatial
 * 2D cluster boards and structured database views natively inside Obsidian Desktop & Mobile.
 */

const CANVAS_CLUSTER_LAYOUT: Record<WikiClusterId, { gx: number; gy: number; color: string; label: string }> = {
  PROYEK_ARSITEKTUR: { gx: 0, gy: 0, color: "6", label: "Proyek & Arsitektur" },
  ILMU_TEKNIS: { gx: 1180, gy: 0, color: "5", label: "Ilmu & Riset Teknis" },
  PROFIL_RUTINITAS: { gx: -1180, gy: 0, color: "3", label: "Profil & Rutinitas Kerja" },
  FISIOLOGI_KESEHATAN: { gx: -590, gy: 980, color: "4", label: "Fisiologi & Pemulihan" },
  IDE_STRATEGI: { gx: 640, gy: 980, color: "1", label: "Ide & Strategi" },
};

export function buildObsidianCanvasAndBaseFiles200(
  nodes: WikiGraphNode180[],
  edges: WikiGraphEdge180[]
): ObsidianExtraFile180[] {
  const canvasNodes: Array<Record<string, unknown>> = [];
  const nodeIdSet = new Set<string>();

  const clusterIds = Object.keys(CANVAS_CLUSTER_LAYOUT) as WikiClusterId[];
  for (const cid of clusterIds) {
    const groupNodes = nodes.filter((n) => n.cluster === cid);
    if (groupNodes.length === 0) continue;
    const meta = CANVAS_CLUSTER_LAYOUT[cid];
    const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(groupNodes.length))));
    const rows = Math.ceil(groupNodes.length / cols);
    const cardW = 320;
    const cardH = 180;
    const gapX = 44;
    const gapY = 40;
    const pad = 56;
    const groupW = cols * cardW + (cols - 1) * gapX + pad * 2;
    const groupH = rows * cardH + (rows - 1) * gapY + pad * 2 + 24;

    canvasNodes.push({
      id: `grp_${cid.toLowerCase()}`,
      type: "group",
      label: `${meta.label} (${groupNodes.length})`,
      x: meta.gx,
      y: meta.gy,
      width: groupW,
      height: groupH,
      color: meta.color,
    });

    groupNodes.forEach((n, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      nodeIdSet.add(n.id);
      canvasNodes.push({
        id: n.id,
        type: "file",
        file: n.file_name,
        x: meta.gx + pad + c * (cardW + gapX),
        y: meta.gy + pad + 20 + r * (cardH + gapY),
        width: cardW,
        height: cardH,
        color: meta.color,
      });
    });
  }

  const canvasEdges = edges
    .filter((e) => nodeIdSet.has(e.source) && nodeIdSet.has(e.target))
    .slice(0, 140)
    .map((e, idx) => ({
      id: `edge_${idx}_${e.source.slice(-6)}_${e.target.slice(-6)}`,
      fromNode: e.source,
      toNode: e.target,
      label: e.kind === "wikilink" ? "" : e.label,
      color: e.kind === "wikilink" ? "5" : "4",
    }));

  const konstelasiCanvasJson = JSON.stringify(
    {
      nodes: canvasNodes,
      edges: canvasEdges,
    },
    null,
    2
  );

  // Valid Obsidian Bases 1.9+ YAML specification (`Brankas.base`)
  const brankasBaseYaml = [
    "filters:",
    "  or:",
    '    - file.inFolder("wiki")',
    '    - file.inFolder("kesehatan-harian")',
    "properties:",
    "  title:",
    '    displayName: "Judul Catatan"',
    "  cluster:",
    '    displayName: "Klaster"',
    "  degree:",
    '    displayName: "Koneksi"',
    "  updated:",
    '    displayName: "Diperbarui"',
    "  date:",
    '    displayName: "Tanggal Fisiologi"',
    "views:",
    "  - type: table",
    '    name: "Konstelasi Wiki"',
    "    filters:",
    '      and: [file.inFolder("wiki")]',
    "    order:",
    "      - file.name",
    "      - cluster",
    "      - degree",
    "      - updated",
    "      - tags",
    "  - type: table",
    '    name: "Kronologi Fisiologi Harian"',
    "    filters:",
    '      and: [file.inFolder("kesehatan-harian")]',
    "    order:",
    "      - date",
    "      - file.name",
    "      - tags",
    "",
  ].join("\n");

  return [
    { path: "Konstelasi.canvas", content: konstelasiCanvasJson },
    { path: "Brankas.base", content: brankasBaseYaml },
  ];
}
