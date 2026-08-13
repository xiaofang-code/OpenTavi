import assert from "node:assert/strict";
import { test } from "node:test";
import { createPushInbox, createPushPlanner, fanOut } from "./index.ts";

function secretEvent(type: string, eventId = 1) {
  return {
    type,
    eventId,
    sessionId: "sess-1",
    payload: {
      token: "sk-super-secret",
      path: "C:\\\\Users\\\\me\\\\.ssh\\\\id_rsa",
      tool: "bash",
      args: { command: "cat /etc/shadow" },
    },
  };
}

function assertNoLeak(envelope: unknown) {
  const raw = JSON.stringify(envelope);
  assert.equal(raw.includes("sk-super-secret"), false);
  assert.equal(raw.includes("id_rsa"), false);
  assert.equal(raw.includes("/etc/shadow"), false);
  assert.equal(raw.includes("bash"), false);
}

test("three trigger events map to decision / error / completed without leaking payload", () => {
  const planner = createPushPlanner();
  const decision = planner.observe(secretEvent("permission.requested", 1));
  const error = planner.observe(secretEvent("error", 2));
  const done = planner.observe(secretEvent("session.ended", 3));
  assert.equal(decision?.category, "decision");
  assert.equal(
    decision?.deepLink,
    "opentavi://session/sess-1?focus=permission",
  );
  assert.equal(error?.category, "error");
  assert.equal(done?.category, "completed");
  assert.equal(done?.title, "OpenTavi session finished");
  for (const env of [decision, error, done]) assertNoLeak(env);
});

test("non-trigger events produce nothing", () => {
  const planner = createPushPlanner();
  assert.equal(planner.observe(secretEvent("message.delta", 1)), null);
  assert.equal(planner.observe(secretEvent("tool.started", 2)), null);
  assert.equal(planner.observe(secretEvent("permission.resolved", 3)), null);
  assert.equal(planner.observe(secretEvent("session.started", 4)), null);
});

test("same eventId is dispatched once", () => {
  const planner = createPushPlanner();
  const first = planner.observe(secretEvent("error", 9));
  const second = planner.observe(secretEvent("error", 9));
  assert.ok(first);
  assert.equal(second, null);
});

test("inbox polls incrementally, acks, and isolates devices", () => {
  const inbox = createPushInbox();
  const planner = createPushPlanner();
  const a = planner.observe(secretEvent("permission.requested", 1));
  const b = planner.observe(secretEvent("session.ended", 2));
  assert.ok(a && b);
  inbox.enqueue("phone", a);
  inbox.enqueue("laptop", a);
  inbox.enqueue("phone", b);
  const first = inbox.poll("phone", 0);
  assert.equal(first.items.length, 2);
  assert.equal(first.nextId, 3);
  assert.equal(inbox.poll("laptop", 0).items.length, 1);
  inbox.ack("phone", [first.items[0]?.id ?? 0]);
  const again = inbox.poll("phone", 0);
  assert.equal(again.items.length, 1);
  assert.equal(again.items[0]?.envelope.category, "completed");
});

test("fan-out writes inbox for every live device and web-push only when subscribed", () => {
  const inbox = createPushInbox();
  const planner = createPushPlanner();
  const envelope = planner.observe(secretEvent("error", 1));
  assert.ok(envelope);
  const deliveries = fanOut(
    inbox,
    [
      { deviceId: "phone", webPush: { endpoint: "https://push.example/x" } },
      { deviceId: "tablet" },
      { deviceId: "old-phone", revokedAt: 1_780_000_000 },
    ],
    envelope,
  );
  assert.deepEqual(deliveries, [
    { deviceId: "phone", transports: ["inbox", "web-push"] },
    { deviceId: "tablet", transports: ["inbox"] },
  ]);
  assert.equal(inbox.poll("phone", 0).items.length, 1);
  assert.equal(inbox.poll("tablet", 0).items.length, 1);
  assert.equal(inbox.poll("old-phone", 0).items.length, 0);
});
