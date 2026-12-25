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
    if (init.method === "POST" && options.operation) {
      writes.push(init.method);
      return options.operation(pathname, init);
    }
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
    resolveCname: async () => options.aliases ?? [],
    resolveTxt: async (name) => options.txt?.(name) ?? [],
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
    call: (...args) =>
      run(args, { ...env, ...options.vars }, send, dir, resolver),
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

test("independent TXT proof requires the exact target, direct DNS record and a fresh lookup during attachment", async (t) => {
  let text = [];
  const { call, writes } = await setup(t, {
    vars: { FLOW_REQUIRE_DOMAIN_PROOF: "true" },
    txt: (name) => {
      assert.equal(name, "_flow-verification." + host);
      return text;
    },
  });
  const a = await call("challenge", host, site);
  await assert.rejects(call("challenge", host, other), /already assigned/);
  await assert.rejects(
    call("challenge", env.FLOW_ADMIN_HOST, site),
    /custom hostname/,
  );
  await assert.rejects(call("prove", host, site), /DNS proof/);
  text = [[a.value.slice(0, 10), a.value.slice(10)]];
  assert.equal((await call("prove", host, site)).verified, true);
  const approval = (await call("check", host)).confirmation;
  text = [["unrelated"]];
  await assert.rejects(call("attach", host, site, approval), /DNS proof/);
  assert.deepEqual(writes, []);
  text = [[a.value]];
  assert.equal((await call("attach", host, site, approval)).binding, "matched");
  assert.deepEqual(writes, ["PUT"]);
  const alias = await setup(t, {
    aliases: ["other.example.org"],
    txt: () => text,
  });
  await assert.rejects(alias.call("prove", host, site), /direct TXT/);
});

test("owner monitoring limits build results to UUID, time, state and outcome", async () => {
  const tag = "b".repeat(32);
  const build = (year, outcome) => ({
    build_uuid: randomUUID(),
    build_outcome: outcome,
    created_on: year + "-01-01T00:00:00Z",
    status: "stopped",
    build_trigger_metadata: {
      author: "private",
      environment_variables: { SECRET: "private" },
      deploy_command: "private",
    },
  });
  const rows = [build(2024, "success"), build(2025, "fail")];
  const send = async (url, options) => {
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    assert.equal(
      url,
      "https://api.cloudflare.com/client/v4/accounts/" +
        account +
        "/builds/workers/" +
        tag +
        "/builds?page=1&per_page=10",
    );
    return Response.json({ success: true, result: rows });
  };
  const data = await cloudflare(config, send).builds(tag);
  assert.equal(data[0].build_outcome, "fail");
  assert.equal(JSON.stringify(data).includes("private"), false);
  await assert.rejects(
    cloudflare(config, send).builds("../scripts"),
    /script tag/,
  );
  for (const response of [
    new Response("private", { status: 403 }),
    Response.json({ success: true, result: [build(2025, "private")] }),
  ]) {
    const status = await monitor(
      JSON.stringify(config),
      (api) => api.builds(tag),
      async () => response,
    );
    assert.equal(status.state, "error");
    assert.ok(!JSON.stringify(status).includes("private"));
  }
});

const zones = {
  FLOW_DOMAIN_ZONE: zone,
  FLOW_DOMAIN_TXT_TOKEN: "dedicated-txt",
  FLOW_CACHE_PURGE_TOKEN: "dedicated-purge",
};
const id = "a".repeat(32);
test("verification only creates the reviewed TXT and never replaces an existing record", async (t) => {
  const records = [];
  const { call, writes } = await setup(t, {
    vars: zones,
    records,
    operation: (path, init) => {
      assert.equal(path, "/client/v4/zones/" + zone + "/dns_records");
      assert.equal(init.headers.Authorization, "Bearer dedicated-txt");
      records.push({ ...JSON.parse(init.body), id, proxied: false });
      return Response.json({ success: true, result: records[0] });
    },
  });
  const args = ["txt", host, site];
  const preview = await call(...args);
  const { name, value } = await call("challenge", host, site);
  assert.deepEqual(preview.target, {
    name,
    type: "TXT",
    ttl: 300,
    content: JSON.stringify(value),
  });
  assert.deepEqual(writes, []);
  await assert.rejects(call(...args, "bad"), /confirmation/);
  assert.equal((await call(...args, preview.confirmation)).id, id);
  assert.equal((await call(...args, preview.confirmation)).unchanged, true);
  records.push({ name, type: "CNAME", content: "other.org" });
  await assert.rejects(call(...args, preview.confirmation), /manual review/);
  assert.deepEqual(writes, ["POST"]);
});
test("single page purges require an active binding and a fresh matching preview", async (t) => {
  const opts = { vars: zones, current: attached, address: true };
  const { call, writes } = await setup(t, {
    ...opts,
    operation: (path, init) => {
      assert.equal(path, "/client/v4/zones/" + zone + "/purge_cache");
      assert.equal(init.headers.Authorization, "Bearer dedicated-purge");
      assert.deepEqual(JSON.parse(init.body), {
        files: ["https://" + host + "/news/"],
      });
      return Response.json({ success: true, result: { id } });
    },
  });
  const args = ["purge", host, site];
  for (const bad of ["//other.org", "/../", "/%2e/", "/?x", "/*/", ""])
    await assert.rejects(call(...args, bad), /page path/);
  const { confirmation } = await call(...args, "/news/");
  await assert.rejects(call(...args, "/", confirmation), /confirmation/);
  await assert.rejects(
    call(...args, "/news/", "0." + confirmation.split(".")[1]),
    /confirmation/,
  );
  const changed = await setup(t, { ...opts, current: { ...attached, id } });
  await assert.rejects(
    changed.call(...args, "/news/", confirmation),
    /confirmation/,
  );
  await assert.rejects(
    (await setup(t, { vars: zones })).call(...args, "/"),
    /binding/,
  );
  assert.deepEqual(writes, []);
  assert.equal((await call(...args, "/news/", confirmation)).id, id);
  assert.deepEqual(writes, ["POST"]);
});
for (const args of [
  ["txt", host, site],
  ["purge", host, site, "/"],
]) {
  test(
    args[0] +
      " refuses stale mappings, wrong zone, insufficient credentials and conflicting writes",
    async (t) => {
      const common = { current: attached, address: true, vars: zones };
      const { confirmation } = await (await setup(t, common)).call(...args);
      const write = [...args, confirmation];
      for (const delta of [
        { vars: {} },
        { vars: { FLOW_DOMAIN_ZONE: zone } },
        { vars: { ...zones, FLOW_DOMAIN_ZONE: account } },
        {
          vars: {
            ...zones,
            FLOW_DOMAIN_TXT_TOKEN: config.token,
            FLOW_CACHE_PURGE_TOKEN: config.token,
          },
        },
        { ns: [] },
        { routes: [{ pattern: host + "/*" }] },
      ]) {
        const { call, writes } = await setup(t, { ...common, ...delta });
        await assert.rejects(call(...write));
        assert.deepEqual(writes, []);
      }
      const { call, writes } = await setup(t, {
        ...common,
        operation: () => new Response("dedicated-txt", { status: 403 }),
      });
      await assert.rejects(
        call(args[0], host, other, ...write.slice(3)),
        /mapping/,
      );
      const results = await Promise.allSettled([
        call(...write),
        call(...write),
      ]);
      assert.ok(results.every((x) => x.status === "rejected"));
      assert.ok(results.some((x) => /locked/.test(x.reason.message)));
      assert.ok(results.some((x) => /permissions/.test(x.reason.message)));
      assert.ok(results.every((x) => !x.reason.message.includes("dedicated-")));
      assert.deepEqual(writes, ["POST"]);
    },
  );
}
