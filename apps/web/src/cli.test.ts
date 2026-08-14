import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  DEFAULT_PORT,
  missingDistMessage,
  parseCli,
  startWorkbench,
} from "./cli.ts";

test("parseCli reads port, open, home, and static flags", () => {
  const parsed = parseCli(
    [
      "--port",
      "9001",
      "--open",
      "--home",
      "C:/tmp/ot",
      "--static",
      "C:/tmp/dist",
    ],
    {},
  );
  assert.equal(parsed.port, 9001);
  assert.equal(parsed.open, true);
  assert.equal(parsed.homeDir, "C:/tmp/ot");
  assert.equal(parsed.staticDir, "C:/tmp/dist");
});

test("parseCli allows port 0 so the desktop shell can ask the OS", () => {
  assert.equal(parseCli(["--port", "0"], {}).port, 0);
});

test("parseCli defaults port 8787 and env overrides", () => {
  const parsed = parseCli([], {
    OPENTAVI_PORT: "8800",
    OPENTAVI_OPEN: "1",
    OPENTAVI_HOME: "/home/ot",
  });
  assert.equal(DEFAULT_PORT, 8787);
  assert.equal(parsed.port, 8800);
  assert.equal(parsed.open, true);
  assert.equal(parsed.homeDir, "/home/ot");
});

test("startWorkbench refuses a missing frontend bundle", async () => {
  const missing = join(tmpdir(), "ot-no-dist-does-not-exist");
  await assert.rejects(
    () =>
      startWorkbench({
        port: 0,
        open: false,
        homeDir: mkdtempSync(join(tmpdir(), "ot-cli-home-")),
        staticDir: missing,
      }),
    (err: Error) => {
      assert.match(err.message, /npm run build/);
      assert.equal(err.message, missingDistMessage(missing));
      return true;
    },
  );
});

test("startWorkbench maps EADDRINUSE to a port message", async () => {
  const dist = mkdtempSync(join(tmpdir(), "ot-cli-dist-"));
  writeFileSync(join(dist, "index.html"), "<title>OpenTavi</title>");
  const first = await startWorkbench({
    port: 0,
    open: false,
    homeDir: mkdtempSync(join(tmpdir(), "ot-cli-a-")),
    staticDir: dist,
  });
  const port = Number(new URL(first.url).port);
  try {
    await assert.rejects(
      () =>
        startWorkbench({
          port,
          open: false,
          homeDir: mkdtempSync(join(tmpdir(), "ot-cli-b-")),
          staticDir: dist,
        }),
      /port \d+ is in use/,
    );
  } finally {
    await first.close();
  }
});
