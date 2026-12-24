import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Permit, Output } from "./workflows";
import type { C } from "./service";
import { name } from "../../packages/core";
import { draft, containers } from "../../packages/engine";
import {
  componentTree,
  instance,
  instantiate,
} from "../../packages/engine/design";
import { saveDesign, designFor } from "./design";
import { checkAssets, readPage, savePage, openDraftWrite } from "./content";

export function libraryWorkflows(
  c: C,
  server: McpServer,
  permit: Permit,
  output: Output,
) {
  const site = z.uuid(),
    component = z.uuid(),
    page = z.uuid(),
    version = z.number().int().positive(),
    libraryVersion = z.number().int().nonnegative();
  const dryRun = z.boolean().default(true);
  const shared = {
    site,
    libraryVersion,
    dryRun,
    confirmSharedChange: z.boolean().default(false),
  };
  async function load(site: string, tool: string, version?: number) {
    await permit(site, tool, "library");
    const current = await designFor(c, site);
    if (version !== undefined && version !== current.version)
      throw Error("Reload the current library and review changes.");
    return current;
  }
  server.registerTool(
    "get_design_library",
    {
      description:
        "Read component identifiers, shared style names, colors and the site library version.",
      inputSchema: z.strictObject({ site }),
      annotations: { readOnlyHint: true },
    },
    async ({ site }) => {
      const lib = await load(site, "get_design_library");
      return output({
        version: lib.version,
        components: lib.data.components.map(({ id, name, blocks }) => ({
          id,
          name,
          elements: blocks.length,
        })),
        tokens: lib.data.tokens,
        variables: lib.data.variables,
        styles: lib.data.classes.map(({ id, name }) => ({ id, name })),
      });
    },
  );
  server.registerTool(
    "get_component",
    {
      description:
        "Read a single linked component definition with its site library version.",
      inputSchema: z.strictObject({ site, component }),
      annotations: { readOnlyHint: true },
    },
    async ({ site, component }) => {
      const lib = await load(site, "get_component");
      const item = lib.data.components.find((b) => b.id === component);
      if (!item) throw Error("Component unavailable.");
      return output({ version: lib.version, component: item });
    },
  );
  for (const tool of ["create_component", "update_component"] as const) {
    const create = tool === "create_component";
    server.registerTool(
      tool,
      {
        description:
          "Preview saving a selected draft subtree as a shared component. Supply a new UUID when creating. Saving requires explicit confirmation. Replacement affects all linked drafts.",
        inputSchema: z.strictObject({
          ...shared,
          component,
          page,
          version,
          element: z.uuid(),
          name,
        }),
        annotations: { destructiveHint: !create },
      },
      async ({
        site,
        component,
        page,
        version,
        element,
        name,
        libraryVersion,
        dryRun,
        confirmSharedChange,
      }) => {
        const lib = await load(site, tool, libraryVersion);
        const prev = lib.data.components.find((b) => b.id === component);
        if (create ? !!prev : !prev)
          throw Error("Check the component identifier.");
        const source = await readPage(c, site, page);
        if (source.version !== version || source.archived)
          throw Error("Reload the active draft.");
        const root = source.document.blocks.find((b) => b.id === element);
        if (!root || root.instance)
          throw Error("Select a regular draft element.");
        const next = {
          id: component,
          name,
          blocks: componentTree(source.document.blocks, root),
        };
        const data = {
          ...lib.data,
          components: create
            ? [...lib.data.components, next]
            : lib.data.components.map((v) => (v.id === component ? next : v)),
        };
        if (!dryRun && !confirmSharedChange)
          throw Error(
            "Review the effect on all linked drafts and confirm the shared change.",
          );
        const result = await saveDesign(
          c,
          site,
          { version: lib.version, data },
          dryRun,
          { page, version },
        );
        return output(
          dryRun
            ? { libraryVersion, previous: prev ?? null, next }
            : { libraryVersion: result.version, component },
        );
      },
    );
  }
  server.registerTool(
    "insert_component",
    {
      description:
        "Preview appending a linked instance or independent copy to a draft container. Supply both the draft and library versions. Reuse request UUID on save retries.",
      inputSchema: z.strictObject({
        site,
        page,
        version,
        libraryVersion,
        component,
        request: z.uuid().optional(),
        parent: z.uuid().optional(),
        mode: z.enum(["link", "copy"]).default("link"),
        dryRun,
      }),
      annotations: { destructiveHint: false },
    },
    async (input) => {
      const {
        site,
        page,
        version,
        libraryVersion,
        component,
        parent,
        mode,
        dryRun,
      } = input;
      const { grant } = await permit(site, "insert_component", "library");
      const {
        current: p,
        receipt,
        prior,
      } = await openDraftWrite(c, grant, "insert_component", input);
      if (prior) return output(prior);
      const lib = await designFor(c, site);
      if (libraryVersion !== lib.version)
        throw Error("Reload the current library and review changes.");
      const definition = lib.data.components.find((d) => d.id === component);
      if (!definition) throw Error("Unknown component.");
      if (p.archived || p.version !== version)
        throw Error("Reload the active draft.");
      if (
        parent &&
        !p.document.blocks.some(
          (b) => b.id === parent && containers.includes(b.tag),
        )
      )
        throw Error("Choose a container.");
      const additions =
        mode === "link"
          ? [instance(component, parent ?? null)]
          : instantiate(definition.blocks, parent ?? null);
      const value = draft.parse({
        kind: p.kind,
        title: p.title,
        slug: p.slug,
        document: {
          ...p.document,
          blocks: [...p.document.blocks, ...additions],
        },
      });
      if (dryRun) {
        await checkAssets(c, site, value.document);
        return output({
          page,
          version,
          libraryVersion,
          mode,
          component,
          parent,
          blocks: definition.blocks.length,
        });
      }
      const saved = await savePage(
        c,
        site,
        page,
        { ...value, version, archived: false },
        libraryVersion,
        receipt ? { ...receipt, element: additions[0].id } : undefined,
      );
      return output({ ...saved, element: saved.element ?? additions[0].id });
    },
  );
  server.registerTool(
    "update_design_tokens",
    {
      description:
        "Preview upserting one site color token. Use a fresh token UUID for creation. Confirm every save explicitly.",
      inputSchema: z.strictObject({
        ...shared,
        token: z.uuid(),
        name,
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      }),
      annotations: { destructiveHint: true },
    },
    async ({
      site,
      libraryVersion,
      dryRun,
      confirmSharedChange,
      token,
      name,
      color,
    }) => {
      const lib = await load(site, "update_design_tokens", libraryVersion);
      const previous = lib.data.tokens.find((t) => t.id === token);
      const next = { ...previous, id: token, name, color };
      const data = {
        ...lib.data,
        tokens: previous
          ? lib.data.tokens.map((t) => (t.id === token ? next : t))
          : [...lib.data.tokens, next],
      };
      if (!dryRun && !confirmSharedChange)
        throw Error("Confirm the site-wide color change.");
      const saved = await saveDesign(
        c,
        site,
        { version: lib.version, data },
        dryRun,
      );
      return output(
        dryRun
          ? { libraryVersion, previous: previous ?? null, next }
          : { libraryVersion: saved.version, token },
      );
    },
  );
}
