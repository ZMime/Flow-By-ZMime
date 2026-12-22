export function budget(bytes: number | undefined, raw?: string) {
  const limit =
    raw &&
    /^\d+$/.test(raw) &&
    Number.isSafeInteger(Number(raw)) &&
    Number(raw) > 0
      ? Number(raw)
      : null;
  const used =
    typeof bytes === "number" && Number.isFinite(bytes) && bytes >= 0
      ? bytes
      : null;
  const percent =
    used !== null && limit ? Math.floor((100 * used) / limit) : null;
  return {
    bytes: used,
    limit,
    percent,
    warning: percent !== null && percent >= 80,
    invalid: !!raw && !limit,
  };
}
