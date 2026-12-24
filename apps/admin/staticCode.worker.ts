import { customize, pagePaths, readProject } from "./exportCompiler";
self.onmessage = async ({
  data,
}: {
  data: { zip: Uint8Array; raw?: string; settings?: string };
}) => {
  try {
    const result =
      data.settings !== undefined
        ? { entries: readProject(data.settings, pagePaths(data.zip)) }
        : data.raw === undefined
          ? { paths: pagePaths(data.zip) }
          : await customize(data.zip, data.raw);
    self.postMessage(result);
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error ? error.message : "Check the release and code.",
    });
  }
};
