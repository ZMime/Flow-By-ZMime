import { digest } from "../../packages/auth";
import { login, query, fail, type C } from "./service";

type Target = { id: string; workspace: string };
type Mutation = ReturnType<typeof query>;

// The grant and workspace can change between tool dispatch and the D1 batch.
export function collectionWriter(
  c: C,
  site: Target,
  grant?: string,
  receipt?: Mutation,
) {
  const actor = login(c).id;
  return {
    guard: grant
      ? ` AND EXISTS (
      SELECT 1 FROM mcp_collection_grants g JOIN mcp_connections m ON m.id=g.connection
      JOIN sites s ON s.id=m.site JOIN workspace_members w ON w.workspace=s.workspace AND w.user=m.user
      WHERE m.id=? AND m.user=? AND s.id=? AND s.workspace=? AND s.archived=0 AND w.role IN ('owner','admin')
    )`
      : "",
    args: grant ? [grant, actor, site.id, site.workspace] : [],
    async commit(mutation: Mutation, action: string, count = 1) {
      // changes() excludes history triggers. A failed version guard creates
      // neither the audit entry nor the receipt, even for an overlapping batch.
      const [saved] = await c.env.DB.batch([
        mutation,
        query(
          c,
          "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,?,?,? WHERE changes()=?",
          actor,
          action,
          site.workspace,
          site.id,
          Date.now(),
          count,
        ),
        ...(receipt ? [receipt] : []),
      ]);
      if (saved.results.length !== count)
        fail(
          409,
          "The collection or your access changed. Reload and review the selection again.",
        );
    },
  };
}

export type CollectionWriter = ReturnType<typeof collectionWriter>;

// Share the site/actor receipt ledger with imports, keeping edit keys in
// a separate namespace. No field values or tool responses need to be stored.
export async function collectionEdit(
  c: C,
  site: Target & { grant: string },
  collection: string,
  request: string | undefined,
  payload: unknown[],
  ids: string[],
  result: unknown,
  apply: (writer: CollectionWriter) => Promise<unknown>,
) {
  if (!request) return apply(collectionWriter(c, site, site.grant));
  const key = "edit:" + site.grant + ":" + request;
  const actor = login(c).id;
  const fingerprint = digest(JSON.stringify([collection, ...payload]));
  const replay = async () => {
    const prior = await query(
      c,
      "SELECT fingerprint FROM collection_imports WHERE site=? AND actor=? AND request=?",
      site.id,
      actor,
      key,
    ).first<string>("fingerprint");
    if (prior === null) return false;
    if (prior !== fingerprint)
      fail(409, "Use a fresh request UUID for a different collection change.");
    return true;
  };
  if (await replay()) return result;
  // The preceding statement inserts exactly one audit row on success.
  // A competing insert for this key rolls the entire D1 batch back.
  const receipt = query(
    c,
    "INSERT INTO collection_imports(site,actor,request,collection,fingerprint,ids) SELECT ?,?,?,?,?,? WHERE changes()=1",
    site.id,
    actor,
    key,
    collection,
    fingerprint,
    JSON.stringify(ids),
  );
  try {
    return await apply(collectionWriter(c, site, site.grant, receipt));
  } catch (error) {
    if (await replay()) return result;
    throw error;
  }
}
