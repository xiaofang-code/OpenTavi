import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { open, seal } from "@opentavi/bridge";
import { createEventBus } from "@opentavi/event-bus";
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

test("two HTTP clients share a sealed EventBus session", async () => {
  const homeDir = mkdtempSync(join(tmpdir(), "ot-daemon-"));
  const bus = createEventBus();
  const daemon = createDaemon({ homeDir, port: 0, bus });
  const state = await daemon.start();
  const base = `http://127.0.0.1:${state.port}`;
  try {
    const spawned = await json(`${base}/spawn-session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workspaceId: "demo", kind: "chat" }),
    });
    const sessionId = String(spawned.body.id);
    const keyRes = await json(`${base}/key`);
    const key = {
      kid: String(keyRes.body.kid),
      key: Buffer.from(String(keyRes.body.key), "base64url"),
    };

    const sealed = seal(key, {
      seq: 0,
      id: "inj",
      ts: new Date().toISOString(),
      sessionId,
      type: "message.user",
      source: "user",
      payload: { text: "from-client-a" },
    });
    const injected = await json(`${base}/inject`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(sealed),
    });
    assert.equal(injected.status, 200);

    const polled = await json(
      `${base}/events?sessionId=${sessionId}&fromSeq=0`,
    );
    assert.equal(polled.status, 200);
    const envelopes = polled.body.envelopes as Array<
      Parameters<typeof open>[1]
    >;
    const opened = envelopes.map((env) => open(key, env));
    assert.ok(opened.some((e) => e.type === "session.started"));
    const user = opened.find((e) => e.type === "message.user");
    assert.equal((user?.payload as { text?: string })?.text, "from-client-a");
    assert.equal(JSON.stringify(polled.body).includes("from-client-a"), false);
  } finally {
    await daemon.stop();
  }
});
