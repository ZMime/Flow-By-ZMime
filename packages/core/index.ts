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
export type Role = "owner" | "admin" | "viewer" | "editor" | "publisher";
export type Site = SiteInput & {
  id: string;
  workspace: string;
  role: Role;
  archived: number;
  created: number;
};
export type User = { name: string; email: string; id: string };
export type State = {
  installationOwner?: boolean;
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
export function can(role: Role, op: "manage" | "edit" | "publish" | "read") {
  return (
    role === "owner" ||
    role === "admin" ||
    op === "read" ||
    (op === "edit" && role === "editor") ||
    (op === "publish" && role === "publisher")
  );
}
