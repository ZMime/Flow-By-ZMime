export type Destination = {
  site: string;
  kind:
    | "page"
    | "post"
    | "collection"
    | "image"
    | "file"
    | "site"
    | "blog"
    | "pages"
    | "media"
    | "themes"
    | "templates"
    | "components"
    | "localization"
    | "collections";
  id: string;
  label: string;
  detail: string;
};
export type Notice = {
  acknowledged?: number | null;
  site: string;
  name: string;
  kind: "forms" | "backup" | "schedule" | "delivery" | "release";
  total: number;
  stamp: number;
};
export const noticeText: Record<Notice["kind"], string> = {
  forms: "Forms received in the last 24 hours",
  backup: "Scheduled backup needs attention",
  schedule: "Scheduled publications that did not go live",
  delivery: "Failed form deliveries",
  release: "Failed publication notifications",
};
