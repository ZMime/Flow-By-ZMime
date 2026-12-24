import { z } from "zod";
const selection = z
  .array(z.uuid())
  .min(1)
  .max(10)
  .refine((ids) => new Set(ids).size === ids.length);
export function selectedSites(ids: unknown) {
  return selection.parse(ids);
}

export function hostingPlan(
  workspace: string,
  sites: string[],
  version: string,
) {
  const ids = selectedSites(sites);
  return {
    format: "flow-hosting-plan" as const,
    schema: 1,
    workspace: z.uuid().parse(workspace),
    current: "shared" as const,
    proposed: "dedicated" as const,
    provisioned: false,
    targets: ids.sort().map((site) => {
      // Encode all UUID bits to keep proposed names unique across workspaces.
      const suffix = BigInt("0x" + site.replaceAll("-", ""))
        .toString(36)
        .padStart(25, "0");
      return {
        site,
        worker: "flow-w-" + suffix,
        d1: {
          binding: "DB",
          name: "flow-d-" + suffix,
          migrations: "migrations",
        },
        r2: { binding: "BUCKET", name: "flow-b-" + suffix },
        assets: { binding: "ASSETS", directory: "dist" },
        deployment: {
          scope: site,
          baseline: version,
          promotion: "manual",
          checkpoint: "per-installation",
          stages: [
            "check-availability",
            "provision",
            "initialize",
            "import-private-copy",
            "verify",
            "approve-cutover",
            "monitor",
          ],
          rollback: "restore-prior-routing",
        },
      };
    }),
  };
}
export type HostingPlan = ReturnType<typeof hostingPlan>;
