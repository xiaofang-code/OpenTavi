import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import {
  contentSecurityPolicy,
  hostArgs,
  hostNodePath,
  isAllowedNavigation,
  isElectronBinary,
  parseHostReadyLine,
  relinkRequest,
  resolveHostLayout,
  windowWebPreferences,
} from "./host-spawn.ts";

test("parseHostReadyLine reads the url the bin prints", () => {
  assert.equal(
    parseHostReadyLine("OpenTavi http://127.0.0.1:8799\n"),
    "http://127.0.0.1:8799",
  );
  assert.equal(parseHostReadyLine("listening"), null);
});

test("navigation is only the host origin plus devtools", () => {
  const host = "http://127.0.0.1:8787";
  assert.equal(
    isAllowedNavigation("http://127.0.0.1:8787/api/workspaces", host),
    true,
  );
  assert.equal(isAllowedNavigation("http://127.0.0.1:8787/", host), true);
  assert.equal(isAllowedNavigation("https://example.com/", host), false);
  assert.equal(isAllowedNavigation("file:///etc/passwd", host), false);
  assert.equal(
    isAllowedNavigation("devtools://devtools/bundled/index.html", host),
    true,
  );
});

test("window prefs match ADR-005", () => {
  assert.deepEqual(windowWebPreferences(), {
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
  });
});

test("inside Electron we spawn PATH node, not electron.exe", () => {
  const node = hostNodePath(
    "C:\\\\Users\\\\x\\\\electron.exe",
    "C:\\\\nodejs",
    "win32",
    (p) => p === join("C:\\\\nodejs", "node.exe"),
  );
  assert.equal(node, join("C:\\\\nodejs", "node.exe"));
  assert.equal(isElectronBinary("/usr/lib/electron"), true);
  assert.equal(hostNodePath("/usr/bin/node", "", "linux"), "/usr/bin/node");
});

test("packaged layout lives under extraResources/host", () => {
  const packaged = resolveHostLayout({
    packaged: true,
    resourcesPath: "/app/resources",
    repoRoot: "/repo",
  });
  assert.equal(
    packaged.bin.replaceAll("\\", "/"),
    "/app/resources/host/apps/web/bin/opentavi.mjs",
  );
  const dev = resolveHostLayout({
    packaged: false,
    resourcesPath: "/app/resources",
    repoRoot: "/repo",
  });
  assert.equal(dev.staticDir.replaceAll("\\", "/"), "/repo/apps/web/ui");
});

test("relink is a host HTTP POST, not a new IPC event", () => {
  const req = relinkRequest("http://127.0.0.1:9", "ws-1", "C:/proj");
  assert.match(req.url, /\/api\/workspaces\/ws-1\/relink/);
  assert.equal(req.init.method, "POST");
  assert.match(req.init.body, /C:\/proj/);
});

test("hostArgs never passes ELECTRON_RUN_AS_NODE", () => {
  const args = hostArgs({
    bin: "/repo/apps/web/bin/opentavi.mjs",
    port: 0,
    homeDir: "/tmp/ot",
    staticDir: "/repo/apps/web/ui",
  });
  assert.deepEqual(args.slice(1, 3), ["--port", "0"]);
});

test("CSP is locked to the host origin", () => {
  const csp = contentSecurityPolicy("http://127.0.0.1:8787");
  assert.match(csp, /http:\/\/127\.0\.0\.1:8787/);
  assert.doesNotMatch(csp, /\*/);
});
