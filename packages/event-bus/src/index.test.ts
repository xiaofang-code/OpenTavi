import assert from "node:assert/strict";
import { test } from "node:test";
import { createEventBus, isDurable, redactPayload } from "./index.ts";

test("message.delta is not durable", () => {
  assert.equal(isDurable("message.delta"), false);
  assert.equal(isDurable("message.user"), true);
});

test("publish assigns seq and get returns durable events", () => {
  const bus = createEventBus();
  const started = bus.publish({
    sessionId: "s1",
    type: "session.started",
    source: "system",
    payload: { reason: "create" },
  });
  assert.equal(started.seq, 1);
  assert.deepEqual(bus.get("s1", 1), started);
});

test("subscribe replays after fromSeq then follows live", () => {
  const bus = createEventBus();
  bus.publish({
    sessionId: "s1",
    type: "session.started",
    source: "system",
    payload: { reason: "create" },
  });
  bus.publish({
    sessionId: "s1",
    type: "message.user",
    source: "user",
    payload: { text: "hi" },
  });
  const seen: string[] = [];
  const stop = bus.subscribe("s1", 1, (e) => seen.push(e.type));
  bus.publish({
    sessionId: "s1",
    type: "message.agent",
    source: "agent",
    payload: { text: "yo" },
  });
  stop();
  bus.publish({
    sessionId: "s1",
    type: "session.ended",
    source: "system",
    payload: {},
  });
  assert.deepEqual(seen, ["message.user", "message.agent"]);
});

test("message.delta is live-only and does not consume seq", () => {
  const bus = createEventBus();
  bus.publish({
    sessionId: "s1",
    type: "session.started",
    source: "system",
    payload: { reason: "create" },
  });
  const live: string[] = [];
  bus.subscribe("s1", 0, (e) => live.push(e.type));
  const delta = bus.publish({
    sessionId: "s1",
    type: "message.delta",
    source: "agent",
    payload: { text: "Hel" },
  });
  assert.equal(delta.seq, 1);
  assert.equal(bus.get("s1", 1)?.type, "session.started");
  const replay: string[] = [];
  bus.subscribe("s1", 0, (e) => replay.push(e.type));
  assert.deepEqual(replay, ["session.started"]);
});

test("redact hides apiKey but keeps envelope", () => {
  assert.deepEqual(redactPayload({ apiKey: "sk-live", n: 1 }), {
    apiKey: "<secret_hidden>",
    n: 1,
  });
  const env = { enc: "aabb", kid: "k1" };
  assert.equal(redactPayload(env), env);
});

test("caller-supplied seq is rejected", () => {
  const bus = createEventBus();
  assert.throws(
    () =>
      bus.publish({
        sessionId: "s1",
        type: "error",
        source: "system",
        seq: 7,
        payload: {},
      } as Parameters<typeof bus.publish>[0]),
    /seq is assigned/,
  );
});

test("hydrate restores seq so the next publish continues", () => {
  const bus = createEventBus();
  bus.hydrate("s1", [
    {
      seq: 1,
      id: "e1",
      ts: "2026-08-13T00:00:00.000Z",
      sessionId: "s1",
      type: "session.started",
      source: "system",
      payload: { reason: "create" },
    },
    {
      seq: 2,
      id: "e2",
      ts: "2026-08-13T00:00:01.000Z",
      sessionId: "s1",
      type: "message.user",
      source: "user",
      payload: { text: "hi" },
    },
  ]);
  assert.equal(bus.get("s1", 2)?.id, "e2");
  const next = bus.publish({
    sessionId: "s1",
    type: "message.agent",
    source: "agent",
    payload: { text: "yo" },
  });
  assert.equal(next.seq, 3);
});
