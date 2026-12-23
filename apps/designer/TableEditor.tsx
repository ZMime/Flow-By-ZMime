export function TableEditor({
  rows,
  change,
}: {
  rows: string[][];
  change: (rows: string[][]) => void;
}) {
  const columns = rows[0].length;
  return (
    <fieldset>
      <legend>Table cells</legend>
      <p>Use the first row for column headings.</p>
      {rows.map((row, i) => (
        <details key={i} open={i < 2}>
          <summary>{i === 0 ? "Headings" : "Row " + i}</summary>
          {row.map((value, j) => (
            <label key={j}>
              {i === 0
                ? "Heading " + (j + 1)
                : rows[0][j] || "Column " + (j + 1)}
              <input
                value={value}
                maxLength={500}
                onChange={(e) => {
                  const next = rows.map((r) => [...r]);
                  next[i][j] = e.target.value;
                  change(next);
                }}
              />
            </label>
          ))}
          {i > 0 && (
            <button
              disabled={rows.length <= 2}
              onClick={() => change(rows.filter((_, n) => i !== n))}
            >
              Remove row {i}
            </button>
          )}
        </details>
      ))}
      <button
        disabled={rows.length >= 31}
        onClick={() => change([...rows, Array<string>(columns).fill("")])}
      >
        Add row
      </button>
      <button
        disabled={columns >= 8}
        onClick={() => change(rows.map((r) => [...r, ""]))}
      >
        Add column
      </button>
      <button
        disabled={columns <= 1}
        onClick={() => {
          if (
            !rows.some((r) => r.at(-1)) ||
            confirm("Remove the last column and its contents?")
          )
            change(rows.map((r) => r.slice(0, -1)));
        }}
      >
        Remove last column
      </button>
    </fieldset>
  );
}
