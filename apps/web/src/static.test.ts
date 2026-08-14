import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createWebHost } from "./host.ts";
import { resolveStaticPath } from "./static.ts";

test("resolveStaticPath serves index and blocks traversal", () => {
  const dist = mkdtempSync(join(tmpdir(), "ot-dist-"));
  writeFileSync(join(dist, "index.html"), "<title>OpenTavi</title>");
  mkdirSync(join(dist, "assets"));
  writeFileSync(join(dist, "assets", "app.js"), "console.log(1)");
  assert.equal(resolveStaticPath(dist, "/"), join(dist, "index.html"));
  assert.equal(
    resolveStaticPath(dist, "/assets/app.js"),
    join(dist, "assets", "app.js"),
  );
  assert.equal(
    resolveStaticPath(dist, "/workspace/abc"),
    join(dist, "index.html"),
  );
  assert.equal(resolveStaticPath(dist, "/../secret"), null);
});

test("createWebHost serves the Vite bundle next to /api", async () => {
  const home = mkdtempSync(join(tmpdir(), "ot-bin-home-"));
  const dist = mkdtempSync(join(tmpdir(), "ot-bin-dist-"));
  writeFileSync(
    join(dist, "index.html"),
    "<!doctype html><title>OpenTavi</title>",
  );
  const host = await createWebHost({ homeDir: home, staticDir: dist });
  try {
    const page = await fetch(host.url);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /OpenTavi/);
    const api = await fetch(`${host.url}/api/workspaces`);
    assert.equal(api.status, 200);
  } finally {
    await host.close();
  }
});
