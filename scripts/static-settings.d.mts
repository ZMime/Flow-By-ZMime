export type Entry = {
  path: string;
  head: string;
  body: string;
  css: string;
  javascript: string;
};
export function parseProject(raw: string, paths?: string[]): Entry[];
