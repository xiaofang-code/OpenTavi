import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createDemoPiFactory, createWebHost } from "./host.ts";

interface SseReader {
  nextEvent(): Promise<Record<string, unknown>>;
  close(): void;
}

async function openSse(url: string): Promise<SseReader> {
  const ac = new AbortController();
  const res = await fetch(url, {
    headers: { accept: "text/event-stream" },
    signal: ac.signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(`sse ${res.status}`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  return {
    async nextEvent() {
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const idx = buf.indexOf("\n\n");
        if (idx >= 0) {
          const raw = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const dataLine = raw
            .split("\n")
            .find((line) => line.startsWith("data: "));
          if (!dataLine) continue;
          return JSON.parse(dataLine.slice(6)) as Record<string, unknown>;
        }
        const { value, done } = await reader.read();
        if (done) throw new Error("sse closed");
        buf += dec.decode(value, { stream: true });
      }
      throw new Error("sse timeout");
    },
    close() {
      ac.abort();
    },
  };
}

test("host lists real workspaces, prompts through the gate, and streams events", async () => {
  const home = mkdtempSync(join(tmpdir(), "opentavi-webhost-"));
  const host = await createWebHost({
    homeDir: home,
    createSession: createDemoPiFactory(),
  });
  const seen: string[] = [];
  let sse: SseReader | undefined;
  try {
    const workspaces = await fetch(`${host.url}/api/workspaces`).then((r) =>
      r.json(),
    );
    assert.ok(workspaces.workspaces.length >= 1);
    const ws = workspaces.workspaces[0];

    const session = await fetch(`${host.url}/api/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workspaceId: ws.id, kind: "agent" }),
    }).then((r) => r.json());
    assert.equal(session.workspaceId, ws.id);

    sse = await openSse(
      `${host.url}/api/sessions/${session.id}/events?fromSeq=0`,
    );

    const prompt = fetch(`${host.url}/api/sessions/${session.id}/prompt`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "hello" }),
    });

    let requestId: string | undefined;
    while (!requestId) {
      const event = await sse.nextEvent();
      seen.push(String(event.type));
      const payload = event.payload as { requestId?: string } | undefined;
      if (event.type === "permission.requested" && payload?.requestId) {
        requestId = payload.requestId;
      }
    }

    await fetch(`${host.url}/api/sessions/${session.id}/permission`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ requestId, decision: "allow" }),
    });
    const prompted = await prompt;
    assert.equal(prompted.status, 200);
    while (!seen.includes("tool.completed")) {
      const event = await sse.nextEvent();
      seen.push(String(event.type));
    }
    assert.ok(seen.includes("message.user"));
    assert.ok(seen.includes("permission.requested"));
    assert.ok(seen.includes("permission.granted"));
    assert.ok(seen.includes("tool.completed"));
  } finally {
    sse?.close();
    await host.close();
  }
});

test("workspaces and sessions persist across host restarts", async () => {
  const home = mkdtempSync(join(tmpdir(), "opentavi-webhost-persist-"));
  const host1 = await createWebHost({ homeDir: home });
  const first = await fetch(`${host1.url}/api/workspaces`).then((r) =>
    r.json(),
  );
  const ws = first.workspaces[0];
  const session = await fetch(`${host1.url}/api/sessions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ workspaceId: ws.id, kind: "agent" }),
  }).then((r) => r.json());
  await host1.close();

  const host2 = await createWebHost({ homeDir: home });
  try {
    const listed = await fetch(
      `${host2.url}/api/sessions?workspaceId=${encodeURIComponent(ws.id)}`,
    ).then((r) => r.json());
    assert.ok(
      listed.sessions.some((row: { id: string }) => row.id === session.id),
    );
    const again = await fetch(`${host2.url}/api/workspaces`).then((r) =>
      r.json(),
    );
    assert.equal(again.workspaces[0].id, ws.id);
  } finally {
    await host2.close();
  }
});

test("relink sets project root and host passes it as cwd", async () => {
  const home = mkdtempSync(join(tmpdir(), "opentavi-webhost-relink-"));
  const root = mkdtempSync(join(tmpdir(), "opentavi-project-"));
  let seenCwd: string | undefined;
  const host = await createWebHost({
    homeDir: home,
    createSession: async (input) => {
      seenCwd = input.cwd;
      return {
        async prompt() {},
        subscribe() {
          return () => undefined;
        },
      };
    },
  });
  try {
    const listed = await fetch(`${host.url}/api/workspaces`).then((r) =>
      r.json(),
    );
    const ws = listed.workspaces[0];
    assert.equal(ws.projectRootPath, null);
    const relinked = await fetch(`${host.url}/api/workspaces/${ws.id}/relink`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ projectRootPath: root }),
    }).then((r) => r.json());
    assert.equal(relinked.workspace.projectRootPath, root);
    assert.equal(relinked.status, "available");

    const session = await fetch(`${host.url}/api/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workspaceId: ws.id, kind: "agent" }),
    }).then((r) => r.json());
    await fetch(`${host.url}/api/sessions/${session.id}/prompt`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "hi" }),
    });
    assert.equal(seenCwd, root);
  } finally {
    await host.close();
  }
});

test("chat path streams via injected pi-ai adapter and refuses agent sessions", async () => {
  const home = mkdtempSync(join(tmpdir(), "opentavi-webhost-chat-"));
  const host = await createWebHost({
    homeDir: home,
    chatStream: async function* () {
      yield { type: "text_delta", text: "from " };
      yield { type: "text_delta", text: "pi-ai" };
      yield { type: "done", text: "from pi-ai" };
    },
  });
  let sse: Awaited<ReturnType<typeof openSse>> | undefined;
  try {
    const workspaces = await fetch(`${host.url}/api/workspaces`).then((r) =>
      r.json(),
    );
    const ws = workspaces.workspaces[0];
    const chatSession = await fetch(`${host.url}/api/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workspaceId: ws.id, kind: "chat" }),
    }).then((r) => r.json());
    sse = await openSse(
      `${host.url}/api/sessions/${chatSession.id}/events?fromSeq=0`,
    );
    const seen: string[] = [];
    const chat = fetch(`${host.url}/api/sessions/${chatSession.id}/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "hi" }),
    });
    while (!seen.includes("message.agent")) {
      const event = await sse.nextEvent();
      seen.push(String(event.type));
    }
    assert.equal((await chat).status, 200);
    assert.ok(seen.includes("message.user"));
    assert.ok(seen.includes("message.delta"));

    const agent = await fetch(`${host.url}/api/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workspaceId: ws.id, kind: "agent" }),
    }).then((r) => r.json());
    const refused = await fetch(`${host.url}/api/sessions/${agent.id}/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "nope" }),
    });
    assert.equal(refused.status, 500);
    const body = await refused.json();
    assert.match(String(body.error), /kind agent/);
  } finally {
    sse?.close();
    await host.close();
  }
});

test("missing chat provider is a 400 and /api/models lists what env has", async () => {
  const home = mkdtempSync(join(tmpdir(), "opentavi-webhost-models-"));
  const host = await createWebHost({ homeDir: home });
  try {
    const models = await fetch(`${host.url}/api/models`).then((r) => r.json());
    assert.ok(Array.isArray(models.models));
    const workspaces = await fetch(`${host.url}/api/workspaces`).then((r) =>
      r.json(),
    );
    const chatSession = await fetch(`${host.url}/api/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        workspaceId: workspaces.workspaces[0].id,
        kind: "chat",
      }),
    }).then((r) => r.json());
    const res = await fetch(`${host.url}/api/sessions/${chatSession.id}/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "hi" }),
    });
    if (models.models.length === 0) {
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.match(
        String(body.error),
        /OPENAI_API_KEY|ANTHROPIC_API_KEY|settings/,
      );
    } else {
      assert.equal(res.status, 200);
    }
  } finally {
    await host.close();
  }
});

test("PUT /api/credentials stores a key without echoing it", async () => {
  const home = mkdtempSync(join(tmpdir(), "opentavi-webhost-creds-"));
  const host = await createWebHost({
    homeDir: home,
    createSession: createDemoPiFactory(),
  });
  try {
    const saved = await fetch(`${host.url}/api/credentials`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ providerId: "openai", apiKey: "sk-file-only" }),
    });
    assert.equal(saved.status, 200);
    const settings = await fetch(`${host.url}/api/settings`).then((r) =>
      r.json(),
    );
    assert.ok(
      (settings.providers as Array<{ providerId: string }>).some(
        (row) => row.providerId === "openai",
      ),
    );
    assert.doesNotMatch(JSON.stringify(settings), /sk-file-only/);
  } finally {
    await host.close();
  }
});
