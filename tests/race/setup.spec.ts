import { test, expect } from "@playwright/test";
test("only one deployment owner can claim, losing transaction leaves no user", async ({
  request,
  baseURL,
}) => {
  const headers = { Origin: baseURL! };
  const claims = ["alpha", "beta"].map((n) => ({
    name: n,
    email: n + "@example.org",
    password: "unique-example-" + n,
    key: process.env.QA_KEY,
    workspace: n,
    site: {
      name: n,
      kind: "Business",
      locale: "en",
      template: "Blank",
      timezone: "UTC",
    },
  }));
  const results = await Promise.all(
    claims.map((data) => request.post("/api/v1/setup", { data, headers })),
  );
  expect(results.map((r) => r.status()).sort()).toEqual([201, 409]);
  const { sites } = await (await request.get("/api/v1/state")).json();
  expect(sites).toHaveLength(1);
  expect(
    (await (await request.get("/api/v1/updates/status")).json()).configured,
  ).toBe(false);
  expect(await (await request.get("/api/v1/authenticator")).json()).toEqual({
    configured: false,
    enabled: false,
  });
  const analytics = "/api/v1/sites/" + sites[0].id + "/analytics";
  expect(await (await request.get(analytics)).json()).toEqual({
    available: false,
  });
  expect(
    (
      await request.post(analytics, {
        headers,
        data: { version: 0, enabled: true },
      })
    ).status(),
  ).toBe(409);
  const { email, password } =
    claims[results.findIndex((r) => r.status() === 409)];
  expect(
    (
      await request.post("/api/v1/login", {
        data: { email, password },
        headers,
      })
    ).status(),
  ).toBe(401);
});
