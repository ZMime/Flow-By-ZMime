export function csvCell(input: string) {
  const safe =
    /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(input) || /^[\t\r\n]/.test(input)
      ? "'" + input
      : input;
  return '"' + safe.replaceAll('"', '""') + '"';
}
