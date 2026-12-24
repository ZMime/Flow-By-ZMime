import { challenge, provesControl } from "../packages/core/domainProof.ts";
import { Resolver } from "node:dns/promises";
import { mkdir, rmdir } from "node:fs/promises";
import { cloudflare, ProviderError } from "../packages/core/cloudflare.ts";
import {
  routing,
  reviewHosts,
  host as hostname,
} from "../apps/worker/routing.ts";
import { z } from "zod";
import { pathToFileURL } from "node:url";

const help = `pnpm domains validate
pnpm domains zones
pnpm domains check HOST
pnpm domains challenge HOST SITE_ID
pnpm domains prove HOST SITE_ID
pnpm domains attach HOST SITE_ID CONFIRMATION
pnpm domains detach HOST SITE_ID CONFIRMATION
pnpm domains map HOST CURRENT_SITE_ID NEW_SITE_ID
Use "-" for an absent site ID when adding or removing a mapping. Map only prints the proposed JSON.`;
function fail(text) {
  throw new ProviderError(text);
}
async function verifyDNS(report, dns) {
  const names = (values) =>
    [...new Set(values.map((v) => v.toLowerCase().replace(/\.$/, "")))].sort();
  const servers = await dns.resolveNs(report.zone).then(names, () => []);
  const expected = names(report.nameservers);
  const delegated =
    expected.length > 0 && JSON.stringify(servers) === JSON.stringify(expected);
  const results = await Promise.allSettled([
    dns.resolve4(report.host),
    dns.resolve6(report.host),
  ]);
  const resolves = results.some(
    (x) => x.status === "fulfilled" && x.value.length > 0,
  );
  const uncertain = results.some(
    (x) =>
      x.status === "rejected" &&
      !["ENODATA", "ENOTFOUND"].includes(x.reason?.code),
  );
  const problems = [];
  if (!delegated)
    problems.push(
      "DNS delegation is unavailable or differs from the assigned nameservers.",
    );
  if (uncertain)
    problems.push("DNS lookup was inconclusive. Check the resolver and retry.");
  if (resolves && report.binding === "missing")
    problems.push(
      "This hostname already resolves. Check existing traffic before attaching.",
    );
  if (!resolves && report.binding === "matched")
    problems.push(
      "This binding has no visible address yet. Check propagation.",
    );
  return { servers, delegated, resolves, problems };
}
async function verifyTXT(identity, dns) {
  const { name } = challenge(identity);
  try {
    const aliases = await dns.resolveCname(name).catch((e) => {
      if (e.code === "ENODATA" || e.code === "ENOTFOUND") return [];
      throw e;
    });
    if (aliases.length)
      fail("Use a direct TXT record for domain verification.");
    const values = await dns.resolveTxt(name);
    if (
      provesControl(
        identity,
        values.map((parts) => parts.join("")),
      )
    )
      return { host: identity.host, site: identity.site, verified: true };
  } catch (e) {
    if (e instanceof ProviderError) throw e;
  }
  fail("No current DNS proof. Check the TXT record and retry.");
}
export async function run(
  args,
  env,
  send = fetch,
  dir = ".wrangler",
  dns = new Resolver({ timeout: 3000, tries: 2 }),
) {
  const [action, host, site, value] = args;
  const identity = { admin: env.FLOW_ADMIN_HOST, site, host };
  if (action === "challenge" || action === "prove") {
    if (
      args.length !== 3 ||
      !hostname.safeParse(identity.admin).success ||
      !hostname.safeParse(host).success ||
      !z.uuid().safeParse(site).success ||
      !env.FLOW_DOMAINS
    )
      fail(
        "Provide the admin hostname, current domain map, custom hostname and site ID.",
      );
    const map = routing(env.FLOW_DOMAINS, identity.admin);
    if (map[host] && map[host] !== site)
      fail("The hostname is already assigned to another website.");
    let proof;
    try {
      proof = challenge(identity);
    } catch {
      fail("Use a valid custom hostname for DNS verification.");
    }
    if (action === "challenge") return proof;
    return verifyTXT(identity, dns);
  }
  if (action === "validate" && args.length === 1) {
    if (!hostname.safeParse(env.FLOW_ADMIN_HOST).success || !env.FLOW_DOMAINS)
      fail("Set FLOW_ADMIN_HOST and FLOW_DOMAINS.");
    const map = routing(env.FLOW_DOMAINS, env.FLOW_ADMIN_HOST);
    return { map, review: reviewHosts(env.FLOW_REVIEW_HOSTS, map) };
  }
  if (action === "map" || action === "attach" || action === "detach") {
    if (
      args.length !== 4 ||
      !hostname.safeParse(host).success ||
      !hostname.safeParse(env.FLOW_ADMIN_HOST).success ||
      !env.FLOW_DOMAINS
    )
      fail("Set FLOW_ADMIN_HOST and the current FLOW_DOMAINS. " + help);
    const map = routing(env.FLOW_DOMAINS, env.FLOW_ADMIN_HOST);
    if (
      host === env.FLOW_ADMIN_HOST ||
      host.endsWith(".workers.dev") ||
      (map[host] ?? "-") !== site
    )
      fail(
        "Protected hostname or stale mapping. Review the current configuration.",
      );
    if (action === "map") {
      if (
        value === site ||
        (value !== "-" && !z.uuid().safeParse(value).success)
      )
        fail("Provide a different destination site ID or -.");
      if (value === "-") delete map[host];
      else {
        delete map[host];
        map[host] = value;
      }
      return map;
    }
    reviewHosts(env.FLOW_REVIEW_HOSTS, map);
    if (!map[host]) fail("This operation requires an existing Flow mapping.");
  } else if (!(
    (action === "zones" && args.length === 1) ||
    (action === "check" && args.length === 2)
  ))
    fail(help);
  const account = env.FLOW_DOMAIN_ACCOUNT,
    script = env.FLOW_DOMAIN_SCRIPT;
  const api = cloudflare(
    { account, script, token: env.FLOW_DOMAIN_TOKEN },
    send,
  );
  if (action === "zones") return api.zones();
  if (action === "check") {
    const report = await api.inspect(host);
    const verification = await verifyDNS(report, dns);
    return {
      ...report,
      verification,
      confirmation: report.bindingId
        ? ["detach", account, script, host, report.bindingId].join("/")
        : report.binding === "missing" &&
            !report.conflicts.length &&
            !verification.problems.length
          ? ["attach", account, script, host, report.zoneId].join("/")
          : null,
    };
  }
  await mkdir(dir, { recursive: true });
  const lock = dir + "/flow-domain-" + host + ".lock";
  try {
    await mkdir(lock);
  } catch {
    fail(
      "Hostname is locked. Verify no operation is running before clearing a stale lock.",
    );
  }
  try {
    return await api.change(host, action, value, async (report) => {
      const { problems } = await verifyDNS(report, dns);
      if (problems.length) fail(problems.join(" "));
      if (action === "attach" && env.FLOW_REQUIRE_DOMAIN_PROOF !== undefined) {
        if (!["true", "false"].includes(env.FLOW_REQUIRE_DOMAIN_PROOF))
          fail("Set FLOW_REQUIRE_DOMAIN_PROOF to true or false.");
        if (env.FLOW_REQUIRE_DOMAIN_PROOF === "true")
          await verifyTXT(identity, dns);
      }
    });
  } finally {
    await rmdir(lock);
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    console.log(
      JSON.stringify(await run(process.argv.slice(2), process.env), null, 2),
    );
  } catch (e) {
    console.error(
      e instanceof ProviderError
        ? e.message
        : "Check FLOW_DOMAINS and the local lock directory.",
    );
    process.exitCode = 1;
  }
}
