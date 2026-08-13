#!/usr/bin/env node
/**
 * Minimal ACP v1 agent over stdio. Used as the e2e fixture for @opentavi/acp-client.
 */
import { createInterface } from "node:readline";

let nextId = 1;
const pending = new Map();

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

function respond(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function request(method, params) {
  const id = `a${nextId++}`;
  const promise = new Promise((resolve) => pending.set(id, resolve));
  send({ jsonrpc: "2.0", id, method, params });
  return promise;
}

function notify(method, params) {
  send({ jsonrpc: "2.0", method, params });
}

const rl = createInterface({ input: process.stdin });
rl.on("line", async (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.id != null && (msg.result !== undefined || msg.error)) {
    pending.get(msg.id)?.(msg.result);
    pending.delete(msg.id);
    return;
  }
  if (msg.method === "initialize") {
    respond(msg.id, {
      protocolVersion: 1,
      agentCapabilities: { loadSession: false },
      agentInfo: { name: "opentavi-fixture", version: "0.0.0" },
      authMethods: [],
    });
    return;
  }
  if (msg.method === "session/new") {
    respond(msg.id, { sessionId: "fixture-session" });
    return;
  }
  if (msg.method === "session/cancel") return;
  if (msg.method !== "session/prompt") return;

  const sessionId = msg.params.sessionId;
  const text =
    msg.params.prompt?.[0]?.text ??
    msg.params.prompt?.find?.((b) => b.type === "text")?.text ??
    "";

  notify("session/update", {
    sessionId,
    update: {
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: "working" },
    },
  });
  notify("session/update", {
    sessionId,
    update: {
      sessionUpdate: "tool_call",
      toolCallId: "call-1",
      title: "bash",
      name: "bash",
      status: "pending",
      rawInput: { command: "echo hi" },
    },
  });

  const perm = await request("session/request_permission", {
    sessionId,
    toolCall: {
      toolCallId: "call-1",
      title: "bash",
      name: "bash",
      rawInput: { command: "echo hi" },
    },
    options: [
      { optionId: "allow", name: "Allow", kind: "allow_once" },
      { optionId: "reject", name: "Reject", kind: "reject_once" },
    ],
  });

  const allowed = perm?.outcome?.outcome === "selected";
  notify("session/update", {
    sessionId,
    update: {
      sessionUpdate: "tool_call_update",
      toolCallId: "call-1",
      status: allowed ? "completed" : "failed",
    },
  });
  notify("session/update", {
    sessionId,
    update: {
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: allowed ? `ok:${text}` : "denied" },
    },
  });
  respond(msg.id, { stopReason: "end_turn" });
});
