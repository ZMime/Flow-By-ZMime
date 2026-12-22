import type { Draft, Page } from "../engine";
export type DraftChange = {
  draft: Draft;
  target?: { id: string; version: number };
};
export type ListOptions = {
  kind?: "page" | "post";
  sort?: "recent" | "slug";
  limit?: number;
  offset?: number;
};
export type PageList = {
  items: Omit<Page, "document" | "archived">[];
  next: number | null;
};
export type SiteUsage = {
  pages: number;
  media: number;
  releases: number;
  backups: number;
  latest: number | null;
};
export class FlowError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "FlowError";
  }
}
function identifier(value: string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value))
    throw Error("Expected a UUID");
  return value;
}
// Server-side SDK. Keep the secret out of client bundles and URL parameters.
export function flowClient(
  origin: string,
  site: string,
  key: string,
  transport: typeof fetch = fetch,
) {
  const url = new URL(origin);
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname))
    )
  )
    throw Error("Supply an HTTPS origin or local development origin");
  const base = url.origin + "/api/v1/integrations/" + identifier(site);
  async function get<T>(
    path: string,
    write?: { change: DraftChange; request?: string },
  ): Promise<T> {
    const response = await transport(base + path, {
      headers: {
        Authorization: "Bearer " + key,
        ...(write ? { "Content-Type": "application/json" } : {}),
        ...(write?.request ? { "Idempotency-Key": write.request } : {}),
      },
      ...(write
        ? {
            method: "POST",
            body: JSON.stringify({ ...write.change, preview: !write.request }),
          }
        : {}),
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
    });
    if (!response.ok)
      throw new FlowError(
        response.status,
        ((await response.json().catch(() => null)) as { error?: string } | null)
          ?.error ?? "Flow request failed",
      );
    return (await response.json()) as T;
  }
  return {
    previewDraft: (change: DraftChange) =>
      get<{ saved: false; version: number }>("/drafts", { change }),
    saveDraft: (change: DraftChange, request: string) =>
      get<{ saved: true; id: string; version: number }>("/drafts", {
        change,
        request: identifier(request),
      }),
    analytics: (days = 7, slug?: string) =>
      get<import("../core/analytics").Report>(
        "/analytics?" +
          new URLSearchParams({
            days: String(days),
            ...(slug === undefined ? {} : { slug }),
          }),
      ),
    usage: () => get<SiteUsage>("/usage"),
    page: (id: string) => get<Page>("/pages/" + identifier(id)),
    pages: (options: ListOptions = {}) => {
      const query = new URLSearchParams();
      for (const [k, v] of Object.entries(options))
        if (v !== undefined) query.set(k, String(v));
      return get<PageList>("/pages?" + query);
    },
  };
}
