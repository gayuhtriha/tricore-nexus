export const onRequestGet: PagesFunction<any> = async (context) => {
  const head = await context.env.VAULT_R2.head("nexus_manifest.json");
  return Response.json({
    ok: true,
    service: "gayuh-biolab-sovereign",
    manifest_present: Boolean(head),
    manifest_bytes: head?.size ?? 0,
    auth_gated: true,
  });
};
