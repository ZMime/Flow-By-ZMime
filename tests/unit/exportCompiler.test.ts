import { expect, it } from "vitest";
import { zipSync, strToU8, strFromU8, unzipSync } from "fflate";
import {
  customize,
  pagePaths,
  readProject,
} from "../../apps/admin/exportCompiler";
const html = strToU8(
  "<!doctype html><html><head><title>Garden</title></head><body><main>Page</main></body></html>",
);
const zip = zipSync({
  "index.html": html,
  "blog/one/index.html": html,
  "404.html": html,
  "locked/index.html": strToU8("<p>Protected</p>"),
  "_media/a.png": new Uint8Array([1, 2, 3]),
});
const settings = (...entries: object[]) =>
  JSON.stringify({ schema: 1, entries });
it("compiles separate site and page scopes into a fresh archive with deferred hashed assets", async () => {
  const raw = settings(
    {
      path: "blog/one/index.html",
      body: "<p>$& end</p>",
      css: "p{color:green}",
      javascript: "document.title = 'News';",
    },
    {
      path: "*",
      head: '<meta name="author" content="Test">',
      body: "<footer>End</footer>",
      css: "p{color:green}",
      javascript:
        "// Remove this comment\nthrow Error('Never execute while compiling');",
    },
  );
  const [a, b] = await Promise.all([customize(zip, raw), customize(zip, raw)]);
  for (const compiled of [a, b]) {
    expect(compiled.changed).toBe(2);
    const files = unzipSync(compiled.zip);
    const root = strFromU8(files["index.html"]),
      nested = strFromU8(files["blog/one/index.html"]);
    expect(root).toContain('<meta name="author" content="Test">');
    expect(root).not.toContain("$&amp;");
    expect(nested).toContain("<footer>End</footer><p>$&amp; end</p>");
    expect(
      nested.match(
        /<script defer src="\.\.\/\.\.\/_custom\/[a-f0-9]{64}\.js"><\/script>/g,
      ),
    ).toHaveLength(2);
    const assets = Object.keys(files).filter((k) => k.startsWith("_custom/"));
    expect(assets).toHaveLength(3);
    expect(assets.map((k) => strFromU8(files[k])).join(" ")).not.toContain(
      "Remove this comment",
    );
    for (const key of ["404.html", "locked/index.html", "_media/a.png"])
      expect(files[key]).toEqual(unzipSync(zip)[key]);
  }
  expect(unzipSync(zip)["index.html"]).toEqual(html);
});
it("validates code, size limits and target paths without mutating the original", async () => {
  expect(pagePaths(zip)).toEqual(["blog/one/index.html", "index.html"]);
  for (const entry of [
    { head: "<p>Wrong</p>" },
    { body: "<div>broken" },
    { body: "<script>bad</script>" },
    { body: '<a onclick="run()">Text</a>' },
    { css: "p { color: red" },
    { css: "p{color:;}" },
    { javascript: "const a = ;" },
    { path: "locked/index.html", body: "Private" },
    { path: "*", body: "x".repeat(64001) },
    { path: "*", extra: "unsupported" },
  ]) {
    await expect(
      customize(zip, settings({ path: "*", ...entry })),
    ).rejects.toThrow();
  }
  expect(() => readProject(settings({ path: "*" }, { path: "*" }), [])).toThrow(
    "Duplicate",
  );
  expect(() => readProject("花".repeat(90000), [])).toThrow("256 KB");
  expect(() => readProject(settings({ path: "missing" }), [])).toThrow(
    "Unavailable",
  );
});

it("warns about accessibility and asset size without silently removing features", async () => {
  const result = await customize(
    zip,
    settings({
      path: "*",
      body: '<main><img src="https://example.org/test.png"></main>',
      javascript: 'const text="' + "x".repeat(11000) + '";',
    }),
  );
  expect(result.warnings.join(" ")).toContain("alt text");
  expect(result.warnings.join(" ")).toContain("external URLs");
  expect(result.warnings.join(" ")).toContain("main landmarks");
  expect(result.warnings.join(" ")).toContain("10 KB");
  expect(result.jsBytes).toBeGreaterThan(10000);
});
