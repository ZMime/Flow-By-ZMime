type LocaleRow = {
  kind: "page" | "post";
  archived: number;
  language: string | null;
  translationKey: string | null;
};
export function translationStatus(
  p: LocaleRow,
  pages: LocaleRow[],
  fallback: string,
) {
  if (p.archived) return "Archived";
  const code = p.language ?? fallback;
  if (!p.translationKey) return code + " · Standalone";
  const live = pages.filter((x) => !x.archived);
  const locales = new Set([
    fallback,
    ...live.map((x) => x.language ?? fallback),
  ]);
  const members = live.filter(
    (x) => x.kind === p.kind && x.translationKey === p.translationKey,
  );
  const present = members.map((x) => x.language ?? fallback);
  const missing = [...locales].filter((lang) => !present.includes(lang));
  const duplicates = [...locales].filter(
    (lang) => present.filter((x) => x === lang).length > 1,
  );
  const issues = [
    ...(duplicates.length ? ["Duplicate " + duplicates.join(", ")] : []),
    ...(missing.length ? ["Missing " + missing.join(", ")] : []),
  ];
  return [
    code,
    p.translationKey,
    ...(issues.length ? issues : ["Complete for " + locales.size + " locales"]),
  ].join(" · ");
}
