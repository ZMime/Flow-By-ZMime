type Field = {
  whenChecked?: number;
  initial?: unknown;
  options?: string[];
  type: string;
  label: string;
  required: boolean;
};
export function readRecords(text: string, fields: Field[]) {
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false,
    closed = false;
  const error = () =>
    new Error(
      "Check CSV row " + (rows.length + 1) + " for quotes and column count.",
    );
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i <= input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === undefined) throw error();
      if (ch !== '"') value += ch;
      else if (input[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
      continue;
    }
    if (ch === "," || ch === "\n" || ch === "\r" || ch === undefined) {
      if (ch === undefined && !row.length && !value && !closed) break;
      row.push(value);
      value = "";
      closed = false;
      if (row.length > fields.length) throw error();
      if (ch !== ",") {
        if (row.length !== fields.length) throw error();
        rows.push(row);
        row = [];
        if (rows.length > 41) throw Error("Import up to 40 records at a time.");
        if (ch === "\r" && input[i + 1] === "\n") i++;
      }
    } else if (closed) throw error();
    else if (ch === '"') {
      if (value) throw error();
      quoted = true;
    } else value += ch;
  }
  if (rows.length < 2 || fields.some((f, i) => rows[0][i] !== f.label))
    throw Error(
      "Include a header matching every field in order and at least one record.",
    );
  return rows.slice(1).map((r, index) =>
    r.map((raw, i) => {
      const v = raw.trim(),
        f = fields[i];
      if (
        !v &&
        (!f.required || f.initial !== undefined || f.whenChecked !== undefined)
      )
        return null;
      if (f.type === "number") {
        if (
          /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v) &&
          Number.isFinite(Number(v))
        )
          return Number(v);
      } else if (f.type === "boolean") {
        if (/^(true|false)$/i.test(v)) return v.toLowerCase() === "true";
      } else if (f.type !== "choice" || f.options?.includes(v)) return v;
      throw Error("Check " + f.label + " in CSV row " + (index + 2) + ".");
    }),
  );
}
