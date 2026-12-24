// This entry point is loaded only by the isolated local website suite.
// Fault injection stays out of the actual Worker and deployment template.
import worker from "../../apps/worker";
import type { Bindings } from "../../apps/worker/service";
export { SiteInsights } from "../../apps/worker";
function override<T extends object>(
  resource: T,
  method: keyof T,
  handler: unknown,
): T {
  return new Proxy(resource, {
    get(target, k) {
      if (k === method) return handler;
      const value = Reflect.get(target, k);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
export default {
  async fetch(request: Request, env: Bindings, ctx: ExecutionContext) {
    const url = new URL(request.url);
    if (url.hostname !== "127.0.0.1")
      return new Response(null, { status: 404 });
    const fault = request.headers.get("X-Flow-QA-Fault");
    let count = 0;
    const fail = () => {
      throw Error("simulated private diagnostic");
    };
    if (fault === "db-lost" || fault === "db-full") {
      const db = env.DB;
      env = {
        ...env,
        DB: override(db, "batch", async (statements: D1PreparedStatement[]) => {
          if (fault === "db-lost") await db.batch(statements);
          fail();
        }),
      };
    } else if (fault) {
      const bucket = env.BUCKET;
      env = {
        ...env,
        BUCKET: override(
          bucket,
          "put",
          async (key: string, value: string, options?: R2PutOptions) => {
            if (
              fault === "files" &&
              key.includes("/releases/") &&
              ++count === 2
            )
              fail();
            if (fault === "pointer" && key.endsWith("/active.json")) fail();
            const result = await bucket.put(key, value, options);
            if (fault === "receipt" && key.endsWith("/active.json")) fail();
            return result;
          },
        ),
      };
    }
    return worker.fetch(request, env, ctx);
  },
};
