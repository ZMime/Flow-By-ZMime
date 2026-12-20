import { Buffer } from "node:buffer";
import { Hono } from "hono";
import { z } from "zod";
import { version } from "../../package.json";
import { authenticate, discover } from "../../scripts/release-checks.mjs";
import {
  audit,
  fail,
  query,
  login,
  throttle,
  type App,
  type Bindings,
} from "./service";

const file = "installation/update-notice.json";
const pair = z.strictObject({
  data: z.base64().max(5464),
  signature: z.base64().max(88),
});
const cache = z.strictObject({
  checked: z.number().int(),
  release: pair.nullable(),
  installed: z.string(),
  channel: z.string(),
  source: z.enum(["local", "github"]),
});
const mode = (env: Bindings) =>
  env.FLOW_RELEASE_CHECKS === "daily" || env.FLOW_RELEASE_CHECKS === "manual"
    ? env.FLOW_RELEASE_CHECKS
    : "offline";
const track = (env: Bindings) => env.FLOW_CHANNEL || "stable";
function verifyNotice(env: Bindings, files: z.infer<typeof pair>) {
  const m = authenticate(
    Buffer.from(files.data, "base64"),
    Buffer.from(files.signature, "base64"),
    env.FLOW_RELEASE_PUBLIC_KEY!,
  );
  if (m.channel !== track(env) || m.from !== version)
    throw Error("No matching upgrade");
  return {
    version: m.version,
    security: m.security,
    expires: m.expires,
    sha256: m.sha256,
  };
}
async function store(
  env: Bindings,
  release: z.infer<typeof pair> | null,
  source: "local" | "github",
) {
  const checked = Date.now(),
    installed = version,
    channel = track(env);
  if (release) verifyNotice(env, release);
  await env.BUCKET.put(
    file,
    JSON.stringify({ checked, installed, release, channel, source }),
  );
}
async function check(env: Bindings) {
  const found = await discover(
    version,
    env.FLOW_RELEASE_PUBLIC_KEY!,
    track(env),
    undefined,
    undefined,
    true,
  );
  await store(
    env,
    found
      ? {
          data: found.data.toString("base64"),
          signature: found.signature.toString("base64"),
        }
      : null,
    "github",
  );
}
export async function dailyCheck(env: Bindings, time: number) {
  if (
    !env.FLOW_RELEASE_PUBLIC_KEY ||
    mode(env) !== "daily" ||
    Math.floor(time / 60000) % 1440 !== 240
  )
    return;
  if (
    !(await env.DB.prepare(
      "SELECT owner FROM installations WHERE singleton=1",
    ).first())
  )
    return;
  try {
    await check(env);
  } catch {
    console.warn("Flow release check failed. Last verified notice retained.");
  }
}
export const notices = new Hono<App>();
notices.use("/updates/*", async (c, next) => {
  if (
    !(await query(
      c,
      "SELECT 1 FROM installations WHERE owner=?",
      login(c).id,
    ).first())
  )
    fail(404, "Owner access required.");
  c.header("Cache-Control", "private, no-store");
  await next();
});
notices.get("/updates/status", async (c) => {
  const env = c.env;
  const status = {
    configured: !!env.FLOW_RELEASE_PUBLIC_KEY,
    version,
    channel: track(env),
    mode: mode(env),
  };
  if (!status.configured) return c.json(status);
  const object = await env.BUCKET.get(file);
  if (!object) return c.json(status);
  try {
    const item = cache.parse(await object.json());
    if (item.installed !== version || item.channel !== status.channel)
      return c.json(status);
    return c.json({
      ...status,
      checked: item.checked,
      source: item.source,
      release: item.release ? verifyNotice(env, item.release) : null,
    });
  } catch {
    return c.json({ ...status, invalid: true });
  }
});
notices.post("/updates/inspect", async (c) => {
  if (!c.env.FLOW_RELEASE_PUBLIC_KEY)
    fail(409, "Configure the pinned release key first.");
  const input = pair.parse(await c.req.json());
  try {
    verifyNotice(c.env, input);
  } catch {
    fail(
      400,
      "Check the signing key, release channel, installed version, signature and expiry date.",
    );
  }
  await store(c.env, input, "local");
  await audit(c, "updates.inspected").run();
  return c.json({ ok: true });
});
notices.post("/updates/check", async (c) => {
  if (!c.env.FLOW_RELEASE_PUBLIC_KEY || mode(c.env) === "offline")
    fail(409, "Network checks are off.");
  await throttle(c, "release-check", 4);
  try {
    await check(c.env);
  } catch {
    fail(503, "Release check failed. Last verified notice retained.");
  }
  await audit(c, "updates.checked").run();
  return c.json({ ok: true });
});
