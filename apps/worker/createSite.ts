import { insertPage } from "./content";
import { starter } from "../../packages/engine";
import type { SiteInput } from "../../packages/core";
import { audit, query, type C } from "./service";
export function site(c: C, w: string, id: string, s: SiteInput, user: string) {
  return [
    query(
      c,
      "INSERT INTO sites(id,workspace,name,kind,template,locale,timezone,created) VALUES(?,?,?,?,?,?,?,?)",
      id,
      w,
      s.name,
      s.kind,
      s.template,
      s.locale,
      s.timezone,
      Date.now(),
    ),
    audit(c, "site.created", w, id, user),
    insertPage(c, id, starter(s), user),
  ];
}
