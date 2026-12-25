import { z } from "zod";
export const name = z.string().trim().min(1).max(80);
export const email = z.email().max(254).toLowerCase();
export const password = z.string().min(12).max(256);
export const identity = z.strictObject({ name, email, password });
export const kinds = [
  "Business",
  "Portfolio",
  "Blog",
  "Landing page",
  "Publication",
] as const;
export const templates = [
  "Studio",
  "Journal",
  "Blank",
  "Business",
  "Agency",
  "SaaS",
  "Blog",
  "News",
  "Portfolio",
  "Local",
  "Services",
  "Product",
  "Soon",
] as const;
export const siteInput = z.strictObject({
  name,
  kind: z.enum(kinds),
  template: z.enum(templates),
  locale: z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/),
  timezone: z
    .string()
    .max(64)
    .refine((t) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: t });
        return true;
      } catch {
        return false;
      }
    }),
});
export const setup = identity.extend({
  key: z.string().min(32).max(256),
  workspace: name,
  site: siteInput,
});
export type SiteInput = z.infer<typeof siteInput>;
export const textTags: string[] = [
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "a",
  "button",
  "blockquote",
  "li",
  "span",
];
export const collaborator = z.enum([
  "viewer",
  "editor",
  "publisher",
  "site_admin",
  "designer",
  "content",
  "seo",
  "client",
]);
export type Collaborator = z.infer<typeof collaborator>;
export const roleNames: Record<Collaborator, string> = {
  viewer: "Viewer",
  editor: "Editor",
  publisher: "Publisher",
  site_admin: "Site Admin",
  designer: "Designer",
  content: "Content Editor",
  seo: "SEO Manager",
  client: "Client",
};
export type Role = "owner" | "admin" | Collaborator;
export function legacyRole(role: Collaborator) {
  return role === "editor" || role === "publisher" ? role : "viewer";
}
export type Site = SiteInput & {
  id: string;
  workspace: string;
  role: Role;
  archived: number;
  created: number;
};
export type User = { name: string; email: string; id: string };
export type State = {
  account?: {
    lastLogin: number | null;
    method: string | null;
    announcement: string;
  } | null;
  installationOwner?: boolean;
  superAdmin?: boolean;
  accountEmail?: boolean;
  federated?: boolean;
  brand?: string;
  verifiedEmail?: boolean;
  challengeKey?: string;
  installed: boolean;
  host: string;
  database: boolean;
  ready: boolean;
  storage: boolean;
  user: User | null;
  workspaces: { id: string; name: string; role?: Role }[];
  sites: Site[];
};
export function can(
  role: Role,
  op:
    | "manage"
    | "edit"
    | "publish"
    | "read"
    | "records"
    | "team"
    | "review"
    | "metadata"
    | "copy",
) {
  return (
    role === "owner" ||
    role === "admin" ||
    op === "read" ||
    (role === "site_admin" && op !== "manage") ||
    (role === "editor" &&
      ["edit", "records", "review", "metadata", "copy"].includes(op)) ||
    (role === "designer" && (op === "edit" || op === "review")) ||
    (role === "content" && (op === "records" || op === "copy")) ||
    (role === "seo" && op === "metadata") ||
    (role === "client" && op === "review") ||
    (op === "publish" && role === "publisher")
  );
}
