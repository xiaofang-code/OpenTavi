import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createDaemon } from "./index.ts";

async function json(
  url: string,
  init?: RequestInit,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(url, init);
  return {
    status: res.status,
    body: (await res.json()) as Record<string, unknown>,
  };
}

test("single instance lock refuses a second daemon", async () => {
  const homeDir = mkdtempSync(join(tmpdir(), "ot-daemon-"));
  const a = createDaemon({ homeDir, port: 0 });
  const first = await a.start();
  await assert.rejects(
    () => createDaemon({ homeDir, port: 0 }).start(),
    /already running/,
  );
  await a.stop();
  assert.equal(first.host, "127.0.0.1");
  assert.match(first.startedFrom, /interactive-shell|unknown/);
});

test("localhost control plane lists and spawns sessions", async () => {
  const homeDir = mkdtempSync(join(tmpdir(), "ot-daemon-"));
  const daemon = createDaemon({ homeDir, port: 0 });
  const state = await daemon.start();
  const base = `http://127.0.0.1:${state.port}`;
  try {
    const status = await json(`${base}/status`);
    assert.equal(status.status, 200);
    assert.equal(status.body.pid, process.pid);

    const spawned = await json(`${base}/spawn-session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workspaceId: "demo", kind: "agent" }),
    });
    assert.equal(spawned.status, 201);
    const list = await json(`${base}/list`);
    const sessions = list.body.sessions as Array<{ workspaceId: string }>;
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0].workspaceId, "demo");

    const stopped = await json(`${base}/stop-session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: spawned.body.id }),
    });
    assert.equal(stopped.status, 200);
    const empty = await json(`${base}/list`);
    assert.equal((empty.body.sessions as unknown[]).length, 0);
  } finally {
    await daemon.stop();
  }
});
