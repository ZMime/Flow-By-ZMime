import { audit, login, query, type C } from "./service";
import type { Site } from "../../packages/core";
import type { Capability } from "./workflows";
export function grantStatements(
  c: C,
  s: Site,
  id: string,
  url: string,
  data: { client: string; subject: string; permission: Capability },
) {
  return [
    query(
      c,
      "INSERT INTO mcp_connections VALUES(?,?,?,?,?,?,?)",
      id,
      s.id,
      login(c).id,
      url,
      data.subject,
      data.client,
      data.permission === "edit" ? "edit" : "read",
    ),
    ...(data.permission === "provision"
      ? [query(c, "INSERT INTO mcp_provision_grants VALUES(?)", id)]
      : []),
    ...(data.permission === "export"
      ? [query(c, "INSERT INTO mcp_export_grants VALUES(?)", id)]
      : []),
    ...(data.permission === "publication"
      ? [query(c, "INSERT INTO mcp_publication_grants VALUES(?)", id)]
      : []),
    ...(data.permission === "editorial"
      ? [query(c, "INSERT INTO mcp_editorial_grants VALUES(?)", id)]
      : []),
    ...(data.permission === "collections"
      ? [query(c, "INSERT INTO mcp_collection_grants VALUES(?)", id)]
      : []),
    ...(data.permission === "library"
      ? [query(c, "INSERT INTO mcp_library_grants VALUES(?)", id)]
      : []),
    ...(data.permission === "design"
      ? [query(c, "INSERT INTO mcp_design_grants VALUES(?)", id)]
      : []),
    ...(["analytics", "author"].includes(data.permission)
      ? [
          query(
            c,
            "INSERT INTO mcp_workflow_grants VALUES(?,?)",
            id,
            data.permission,
          ),
        ]
      : []),
    audit(c, "mcp.granted." + id, s.workspace, s.id),
  ];
}
