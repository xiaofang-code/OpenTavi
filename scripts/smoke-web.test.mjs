import assert from "node:assert/strict";
import test from "node:test";
import {
  failedChecks,
  formatFailures,
  probeHost,
  viteResolveCommand,
  viteResolveResult,
} from "./smoke-web.mjs";

test("failedChecks keeps only unsuccessful rows", () => {
  assert.deepEqual(
    failedChecks([
      { name: "a", ok: true, detail: "ok" },
      { name: "b", ok: false, detail: "status 500" },
    ]),
    [{ name: "b", ok: false, detail: "status 500" }],
  );
});

test("formatFailures is empty when everything is ok", () => {
  assert.equal(
    formatFailures([
      { name: "GET /api/workspaces", ok: true, detail: "status 200" },
    ]),
    "",
  );
});

test("formatFailures names the path and the detail", () => {
  assert.match(
    formatFailures([
      { name: "GET /api/models", ok: false, detail: "status 500" },
    ]),
    /GET \/api\/models: status 500/,
  );
});

test("probeHost records 200 as ok and other statuses as fail", async () => {
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(String(url));
    const pathname = new URL(url).pathname;
    return { status: pathname.endsWith("/models") ? 500 : 200 };
  };
  const results = await probeHost("http://127.0.0.1:9", fetchImpl);
  assert.deepEqual(
    results.map((row) => `${row.name}:${row.ok}`),
    ["GET /api/workspaces:true", "GET /api/models:false"],
  );
  assert.equal(seen.length, 2);
});

test("probeHost records a thrown fetch as fail, not a crash", async () => {
  const results = await probeHost("http://127.0.0.1:9", async () => {
    throw new Error("ECONNREFUSED");
  }, ["/api/workspaces"]);
  assert.equal(results[0].ok, false);
  assert.match(results[0].detail, /ECONNREFUSED/);
});

test("viteResolveCommand uses tsx and the web app cwd", () => {
  const cmd = viteResolveCommand("/repo", "file:///tsx");
  assert.equal(cmd.args[0], "--import");
  assert.equal(cmd.args[1], "file:///tsx");
  assert.match(cmd.args.at(-1), /@opentavi\/event-bus/);
  assert.equal(cmd.cwd.replaceAll("\\", "/"), "/repo/apps/web");
});

test("viteResolveResult fails with the child stderr", () => {
  const row = viteResolveResult({
    status: 1,
    stderr: "Cannot find module './bus.js'",
    stdout: "",
  });
  assert.equal(row.ok, false);
  assert.match(row.detail, /bus\.js/);
});
