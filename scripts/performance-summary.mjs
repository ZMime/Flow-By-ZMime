// Summarize the local Lighthouse collection without altering its pass criteria.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
const directory = ".lighthouseci";
const reports = new Map();
const runs = JSON.parse(readFileSync("lighthouserc.json", "utf8")).ci.collect
  .numberOfRuns;
const fixtures = readdirSync("output/performance")
  .filter((file) => file.endsWith(".html"))
  .sort();
assert(fixtures.length, "Build the performance fixtures first.");
for (const file of readdirSync(directory).filter((file) =>
  /^lhr-.*\.json$/.test(file),
)) {
  const report = JSON.parse(readFileSync(join(directory, file), "utf8"));
  const path = new URL(report.requestedUrl).pathname.slice(1);
  assert(
    !report.runtimeError && fixtures.includes(path),
    "Unexpected Lighthouse input for " + path,
  );
  const values = [
    report.categories.performance.score * 100,
    ...[
      "first-contentful-paint",
      "largest-contentful-paint",
      "cumulative-layout-shift",
      "total-blocking-time",
    ].map((key) => report.audits[key].numericValue),
  ];
  assert(values.every(Number.isFinite), "Missing measurements for " + path);
  const group = reports.get(path) || [];
  group.push(values);
  reports.set(path, group);
}
console.log("|Starter|Performance|FCP (ms)|LCP (ms)|CLS|TBT (ms)|");
console.log("|---|---:|---:|---:|---:|---:|");
for (const name of fixtures) {
  const rows = reports.get(name) || [];
  assert.equal(rows.length, runs, "Run count for " + name);
  const medians = rows[0].map((_, index) => {
    const values = rows.map((row) => row[index]).sort((a, b) => a - b);
    const median =
      (values[Math.floor((runs - 1) / 2)] + values[Math.floor(runs / 2)]) / 2;
    return Number(median.toFixed(index === 3 ? 5 : 2));
  });
  console.log("|" + [name.slice(0, -5), ...medians].join("|") + "|");
}
