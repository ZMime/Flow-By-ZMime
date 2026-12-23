import { resolveSiteDocument } from "../../packages/engine/design";
import { searchAudit } from "../../packages/engine/seo";
import { designFor } from "./design";
import { decode } from "./content";
import { protectedPages } from "./pageAccess";
import { query, fail, type C } from "./service";
export async function draftSearchAudit(c: C, site: string) {
  const rows = (
    await query(
      c,
      "SELECT id,title,slug,kind,version,archived,updated,document FROM pages WHERE site=? AND archived=0 ORDER BY slug LIMIT 26",
      site,
    ).all<Parameters<typeof decode>[0]>()
  ).results;
  if (rows.length > 25) fail(400, "This check supports up to 25 active pages.");
  const design = await designFor(c, site);
  const protectedIds = await protectedPages(c.env, site);
  const pages = rows.map(decode);
  const layout = new Map<string, string[]>();
  const errors: string[] = [];
  for (const p of pages) {
    try {
      const resolved = resolveSiteDocument(p.document, design.data);
      p.document = resolved.document;
      layout.set(p.id, Object.values(resolved.landmarks));
    } catch {
      errors.push(
        "/" +
          p.slug +
          " · Check linked components. Some links may be missing from this report.",
      );
    }
    if (protectedIds.has(p.id) || p.document.notFound)
      p.document.noindex = true;
  }
  const result = searchAudit(pages, layout);
  result.site.push(...errors);
  return result;
}
