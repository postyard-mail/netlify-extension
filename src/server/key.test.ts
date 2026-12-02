import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { type EnvClient, handleKey, type KeyContext } from "./key.ts";

const SITE = { accountId: "team", siteId: "site" };
const KEY = "py_live_test";

// A stand-in for Postyard's API on this machine: the key says which scopes it has.
let asked = 0;
let baseUrl = "";
const server = createServer((req, res) => {
  asked += 1;
  const scopes: Record<string, string[]> = {
    [KEY]: ["mail.read", "mail.draft"],
    py_live_send: ["mail.read", "mail.draft", "mail.send"],
    py_live_admin: ["mail.read", "credentials.manage"],
    py_live_hooks: ["mail.read", "mail.draft", "webhooks.manage"],
  };
  const found = scopes[req.headers.authorization?.slice("Bearer ".length) ?? ""];
  if (req.headers.authorization?.endsWith("_down")) return void res.writeHead(503).end();
  res.writeHead(found ? 200 : 401, { "content-type": "application/json" });
  const error = { code: "unauthenticated", message: "no", request_id: "r" };
  res.end(JSON.stringify(found ? { scopes: found } : { error }));
});
before(async () => {
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
after(() => server.close());

function netlify(existing: string[] | null, refuses = "") {
  const calls: unknown[][] = [];
  const call = (name: string) => async (argument: unknown) => {
    calls.push([name, argument]);
    if (refuses === name) throw new Error(`secret ${KEY}`);
    const variables = existing ? [{ key: "POSTYARD_API_KEY", values: existing.map((context) => ({ context, value: KEY })) }] : [];
    return [...variables, { key: "OTHER", values: [] }];
  };
  const client = {
    getEnvironmentVariables: call("get"),
    createEnvironmentVariable: call("create"),
    updateEnvironmentVariable: call("update"),
    deleteEnvironmentVariable: call("delete"),
  } as unknown as EnvClient;
  const run = async (method: string, body?: unknown, context: Partial<KeyContext> = {}) => {
    const request = new Request("https://extension.example/api/key", { method, body: body === undefined ? null : JSON.stringify(body) });
    const all = { client, siteId: "site", teamId: "team", netlifyToken: "token", ...context };
    const response = await handleKey(request, all, { baseUrl });
    const text = await response.text();
    assert.ok(!text.includes("py_live_test"), "the key never goes back");
    return { status: response.status, body: JSON.parse(text) };
  };
  return { calls, run };
}

test("saves the key as a secret for functions, in production only", async () => {
  const { calls, run } = netlify(null);
  assert.deepEqual(await run("PUT", { apiKey: ` ${KEY}\n`, previews: "yes" }), {
    status: 200,
    body: { connected: true, contexts: ["production"], previews: false, canSend: false },
  });
  const values = [{ context: "production", value: KEY }];
  assert.deepEqual(calls, [
    ["get", SITE],
    ["create", { ...SITE, key: "POSTYARD_API_KEY", values, isSecret: true, scopes: ["functions"] }],
  ]);
});

test("replaces it, also for previews when chosen, and says when the key can send", async () => {
  const { calls, run } = netlify(["production"]);
  const { body } = await run("PUT", { apiKey: "py_live_send", previews: true });
  const contexts = ["production", "deploy-preview", "branch-deploy"];
  assert.deepEqual(body, { connected: true, contexts, previews: true, canSend: true });
  const [name, variable] = calls[1] as [string, { values: { context: string }[] }];
  assert.equal(name, "update");
  assert.deepEqual(variable.values.map(({ context }) => context), contexts);
});

test("shows and removes it without the key itself", async () => {
  assert.deepEqual((await netlify(null).run("GET")).body, { connected: false, contexts: [], previews: false });
  assert.deepEqual((await netlify(["production"]).run("GET")).body, { connected: true, contexts: ["production"], previews: false });
  assert.deepEqual((await netlify(["all"]).run("GET")).body, { connected: true, contexts: ["all"], previews: true });
  const { calls, run } = netlify(["production"]);
  assert.deepEqual((await run("DELETE")).body, { connected: false, contexts: [], previews: false });
  assert.deepEqual(calls[1], ["delete", { ...SITE, key: "POSTYARD_API_KEY" }]);
});

test("without access to the site nothing is asked of Postyard", async () => {
  const before = asked;
  const { calls, run } = netlify(null);
  for (const context of [{ netlifyToken: null }, { siteId: null }, { teamId: "" }]) {
    assert.equal((await run("PUT", { apiKey: KEY }, context)).status, 401);
  }
  assert.equal(calls.length, 0);
  assert.equal((await netlify(null, "get").run("PUT", { apiKey: KEY })).status, 403);
  assert.equal(asked, before);
});

test("refuses what is not a key, a revoked one and one that manages the account", async () => {
  const { calls, run } = netlify(null);
  for (const apiKey of ["", "sk-secret", "Bearer py_live_x", "py_live_", "py_live_a b", 1, undefined, "py_live_revoked", "py_live_admin"]) {
    assert.equal((await run("PUT", { apiKey })).status, 422, String(apiKey));
  }
  assert.match((await run("PUT", { apiKey: "py_live_admin" })).body.error, /can manage your account/);
  assert.match((await run("PUT", { apiKey: "py_live_hooks" })).body.error, /can manage webhooks/);
  assert.equal((await run("PUT", { apiKey: "py_live_down" })).status, 502);
  assert.equal((await run("POST", {})).status, 405);
  assert.ok(calls.every(([name]) => name === "get"));
});

test("when Netlify refuses the secret, it is not saved in another way", async () => {
  const { calls, run } = netlify(null, "create");
  assert.equal((await run("PUT", { apiKey: KEY })).status, 403);
  assert.deepEqual(calls.map(([name]) => name), ["get", "create"]);
});
