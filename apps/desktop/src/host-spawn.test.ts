import assert from "node:assert/strict";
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

// Every case below fixes the platform explicitly and expects the same answer
// whatever machine runs the test. The previous version leaned on the host's
// path separator, so a Windows PATH was shredded on Linux and CI stayed red
// from the day the remote went up (#80).

test("inside Electron we spawn PATH node, not electron.exe", () => {
  const node = hostNodePath(
    "C:\\Users\\x\\electron.exe",
    "C:\\nodejs",
    "win32",
    (p) => p === "C:\\nodejs\\node.exe",
  );
  assert.equal(node, "C:\\nodejs\\node.exe");
  assert.equal(isElectronBinary("/usr/lib/electron"), true);
  assert.equal(hostNodePath("/usr/bin/node", "", "linux"), "/usr/bin/node");
});

test("a windows PATH is split on ';' even when the host is posix", () => {
  const node = hostNodePath(
    "C:\\Users\\x\\electron.exe",
    "C:\\other;C:\\nodejs",
    "win32",
    (p) => p === "C:\\nodejs\\node.exe",
  );
  assert.equal(
    node,
    "C:\\nodejs\\node.exe",
    "':' would have shredded the drive letters",
  );
});

test("a posix PATH is split on ':' even when the host is windows", () => {
  const node = hostNodePath(
    "/usr/lib/electron",
    "/usr/local/bin:/usr/bin",
    "linux",
    (p) => p === "/usr/bin/node",
  );
  assert.equal(node, "/usr/bin/node", "';' would have made one unusable entry");
});

test("the binary name follows the platform argument, not the host", () => {
  const seen = [];
  hostNodePath("/x/electron", "/usr/bin", "win32", (p) => {
    seen.push(p);
    return false;
  });
  // win32 semantics all the way through: node.exe, and backslash separators
  // even though the input was written with forward slashes.
  assert.deepEqual(seen, ["\\usr\\bin\\node.exe"]);
});

test("no node on PATH is null, not a guess", () => {
  assert.equal(
    hostNodePath("/usr/lib/electron", "/nowhere", "linux", () => false),
    null,
  );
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
