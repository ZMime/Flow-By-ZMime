import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { run } from "../../scripts/domains.mjs";
import { cloudflare, monitor } from "../../packages/core/cloudflare.ts";

const host = "shop.example.org",
  account = "1".repeat(32),
  zone = "2".repeat(32),
  binding = "3".repeat(32),
  site = randomUUID(),
  other = randomUUID();
const config = { account, script: "flow", token: "private-sample" };
const env = {
  FLOW_DOMAIN_ACCOUNT: account,
  FLOW_DOMAIN_SCRIPT: "flow",
  FLOW_DOMAIN_TOKEN: config.token,
  FLOW_ADMIN_HOST: "admin.example.org",
  FLOW_DOMAINS: JSON.stringify({ [host]: site, "other.example.org": other }),
};
const attached = {
  id: binding,
  zone_id: zone,
  service: "flow",
  environment: "production",
  hostname: host,
};
const active = {
  id: zone,
  name: "example.org",
  name_servers: ["one.example.net", "two.example.net"],
  status: "active",
  account: { id: account },
};
async function setup(t, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), "flow-check-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const calls = [],
    writes = [];
  let current = options.current;
  const send = async (url, init) => {
    const { origin, pathname, searchParams: q } = new URL(url);
    assert.equal(origin, "https://api.cloudflare.com");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.Authorization, "Bearer " + config.token);
    calls.push(pathname);
    const page = Number(q.get("page") || 1);
    const result = (result, total_pages = 1) =>
      Response.json({
        success: true,
        result,
        result_info: { page, total_pages },
      });
    const domains = "/client/v4/accounts/" + account + "/workers/domains";
    if (init.method !== "GET") {
      writes.push(init.method);
      if (init.method === "PUT") {
        assert.equal(pathname, domains);
        assert.deepEqual(JSON.parse(init.body), {
          zone_id: zone,
          service: "flow",
          environment: "production",
          hostname: host,
          enabled: true,
          previews_enabled: false,
        });
        if (!options.stale) current = attached;
        return result(attached);
      }
      assert.equal(init.method, "DELETE");
      assert.equal(pathname, domains + "/" + binding);
      current = undefined;
      return new Response(null, { status: 204 });
    }
    if (pathname === domains) return result(current ? [current] : []);
    if (pathname === "/client/v4/zones") {
      assert.equal(q.get("account.id"), account);
      if (options.pause) await options.pause();
      return page === 1
        ? result([{ ...active, name: "unrelated.org" }], 2)
        : result([options.zone || active], 2);
    }
    const base = "/client/v4/zones/" + zone;
    if (pathname === base + "/dns_records") {
      const name = q.get("name");
      if (options.partial) return result([], 2);
      return result((options.records || []).filter((x) => x.name === name));
    }
    if (pathname === base + "/workers/routes")
      return result(options.routes || []);
    if (pathname === base + "/ssl/certificate_packs") {
      assert.equal(q.get("status"), "all");
      return result([
        {
          hosts: ["*.example.org"],
          status: "active",
          certificates: [{ expires_on: "2027-01-01T00:00:00Z" }],
        },
        { hosts: ["*.org"], status: "pending" },
      ]);
    }
    throw Error("unexpected URL");
  };
  const resolver = {
    resolveNs: async () =>
      options.ns ?? ["two.example.NET.", "one.example.net"],
    resolve4: async () => {
      if (options.timeout) throw Error();
      return options.address ? ["192.0.2.1"] : [];
    },
    resolve6: async () => {
      throw Object.assign(Error(), { code: "ENODATA" });
    },
  };
  return {
    calls,
    writes,
    call: (...args) => run(args, env, send, dir, resolver),
  };
}
test("zone discovery pages, certificate wildcard scope and redaction", async (t) => {
  const { call, writes } = await setup(t, {
    records: [{ type: "TXT", name: host, content: "private-sample" }],
  });
  assert.equal((await call("zones")).length, 2);
  const info = await call("check", host);
  assert.deepEqual(info.certificates, [
    { status: "active", expires: ["2027-01-01T00:00:00Z"] },
  ]);
  assert.equal(JSON.stringify(info).includes(config.token), false);
  assert.deepEqual(writes, []);
});
test("attach only on exact approval, verify and detach only by matching ID", async (t) => {
  const { call, writes } = await setup(t, {
    records: ["MX", "TXT", "CAA"].map((type) => ({ type, name: host })),
  });
  const approval = (await call("check", host)).confirmation;
  await assert.rejects(call("attach", host, site, approval + "0"), /mismatch/);
  assert.equal((await call("attach", host, site, approval)).binding, "matched");
  const detach = (await call("check", host)).confirmation;
  await assert.rejects(call("detach", host, site, approval), /mismatch/);
  assert.equal((await call("detach", host, site, detach)).binding, "missing");
  assert.deepEqual(writes, ["PUT", "DELETE"]);
});
test("reject conflicts, incomplete records and unauthorized zones without changes", async (t) => {
  for (const options of [
    { records: [{ name: host, type: "A" }] },
    { records: [{ name: "*.example.org", type: "CNAME" }] },
    { routes: [{ pattern: "https://*.example.org/assets/*" }] },
    { current: { ...attached, service: "another" } },
    { current: { ...attached, environment: "staging" } },
    { zone: { ...active, status: "pending" } },
    { zone: { ...active, account: { id: zone } } },
    { partial: true },
  ]) {
    const { call, writes } = await setup(t, options);
    await assert.rejects(
      call(
        "attach",
        host,
        site,
        ["attach", account, "flow", host, zone].join("/"),
      ),
      /conflict|account|Incomplete/,
    );
    await assert.rejects(
      call(
        "detach",
        host,
        site,
        ["detach", account, "flow", host, binding].join("/"),
      ),
      /mismatch|account|Incomplete/,
    );
    assert.deepEqual(writes, []);
  }
});
test("same-directory concurrent changes serialize by hostname", async (t) => {
  const gate = Promise.withResolvers(),
    entered = Promise.withResolvers();
  const { call, writes } = await setup(t, {
    pause: () => {
      entered.resolve();
      return gate.promise;
    },
  });
  const attach = () =>
    call(
      "attach",
      host,
      site,
      ["attach", account, "flow", host, zone].join("/"),
    );
  const a = attach();
  await entered.promise;
  try {
    await assert.rejects(attach(), /locked/);
  } finally {
    gate.resolve();
  }
  await a;
  assert.deepEqual(writes, ["PUT"]);
});
test("post-change state must confirm the request", async (t) => {
  const { call } = await setup(t, { stale: true });
  await assert.rejects(
    call("attach", host, site, (await call("check", host)).confirmation),
    /not confirmed/,
  );
});
test("mapping previews preserve unrelated sites and reject stale or protected inputs", async (t) => {
  const { call, calls } = await setup(t);
  assert.deepEqual(await call("map", host, site, "-"), {
    "other.example.org": other,
  });
  const map = await call("map", host, site, other);
  assert.deepEqual(Object.keys(map), ["other.example.org", host]);
  assert.equal(map[host], other);
  await assert.rejects(call("map", host, other, "-"), /stale/);
  await assert.rejects(
    call("map", env.FLOW_ADMIN_HOST, "-", site),
    /Protected/,
  );
  await assert.rejects(call("detach", host, other, "approval"), /stale/);
  assert.deepEqual(calls, []);
});
test("deployment history sorts versions and drops author and annotations", async () => {
  const make = (year) => ({
    id: randomUUID(),
    created_on: year + "-01-01T00:00:00Z",
    author_email: "private",
    annotations: { secret: "private" },
    versions: [{ version_id: randomUUID(), percentage: 100 }],
  });
  const rows = [make(2024), make(2026)];
  const result = await cloudflare(config, async (url) => {
    assert.ok(url.endsWith("/workers/scripts/flow/deployments"));
    return Response.json({ success: true, result: { deployments: rows } });
  }).history();
  assert.equal(result[0].id, rows[1].id);
  assert.ok(!JSON.stringify(result).includes("private"));
});
test("expired, rate limited, malformed and offline provider checks fail closed", async () => {
  for (const status of [401, 403, 429, 500, 200]) {
    const result = await monitor(
      JSON.stringify(config),
      (api) => api.history(),
      async () => new Response(config.token, { status }),
    );
    assert.equal(result.state, "error");
    assert.ok(!JSON.stringify(result).includes(config.token));
    if (status === 403) assert.match(result.message, /permissions/);
  }
  assert.equal(
    (await monitor(undefined, (api) => api.history())).state,
    "disabled",
  );
  assert.equal(
    (
      await monitor(
        JSON.stringify(config),
        (api) => api.history(),
        async () => {
          throw Error(config.token);
        },
      )
    ).state,
    "error",
  );
});

test("mismatched delegation, existing traffic and DNS timeouts block attachment even with an earlier approval", async (t) => {
  for (const options of [
    { ns: ["other.example.org"] },
    { address: true },
    { timeout: true },
  ]) {
    const { call, writes } = await setup(t, options);
    assert.equal((await call("check", host)).confirmation, null);
    await assert.rejects(
      call(
        "attach",
        host,
        site,
        ["attach", account, "flow", host, zone].join("/"),
      ),
      /DNS|already resolves/,
    );
    assert.deepEqual(writes, []);
  }
});

test("review mode validation does not require a provider token or allow unlisted hosts", async () => {
  const local = {
    FLOW_DOMAINS: env.FLOW_DOMAINS,
    FLOW_ADMIN_HOST: env.FLOW_ADMIN_HOST,
    FLOW_REVIEW_HOSTS: JSON.stringify({ [host]: "staging" }),
  };
  assert.equal((await run(["validate"], local)).review[host], "staging");
  await assert.rejects(
    run(["validate"], { ...local, FLOW_DOMAINS: "{}" }),
    /missing/,
  );
});
