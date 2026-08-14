/**
 * Round-2 acceptance walk. Same HTTP the Web UI uses. Not a unit test.
 * Prints labeled evidence lines for the reports.
 */
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWebHost } from "../apps/web/src/host.ts";
import { open, seal } from "../packages/bridge/src/index.ts";
import { createDaemon } from "../packages/daemon/src/index.ts";
import { createEventBus } from "../packages/event-bus/src/index.ts";

function log(label, value) {
  console.log(
    `EVIDENCE ${label} ${typeof value === "string" ? value : JSON.stringify(value)}`,
  );
}

async function readSseUntil(url, pred, ms = 8000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  const res = await fetch(url, {
    headers: { accept: "text/event-stream" },
    signal: ac.signal,
  });
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  const types = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      while (buf.includes("\n\n")) {
        const idx = buf.indexOf("\n\n");
        const raw = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        const line = raw.split("\n").find((l) => l.startsWith("data: "));
        if (!line) continue;
        const event = JSON.parse(line.slice(6));
        types.push(event.type);
        if (pred(event, types)) return { event, types };
      }
    }
  } finally {
    clearTimeout(timer);
    ac.abort();
  }
  throw new Error(`sse ended types=${types.join(",")}`);
}

const home = mkdtempSync(join(tmpdir(), "ot-acc2-"));
const host = await createWebHost({ homeDir: home });
log("host.url", host.url);

try {
  const ws = await fetch(`${host.url}/api/workspaces`).then((r) => r.json());
  log("workspaces.count", ws.workspaces.length);
  log("workspaces.sample", ws.workspaces[0]);

  const agent = await fetch(`${host.url}/api/sessions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ workspaceId: ws.workspaces[0].id, kind: "agent" }),
  }).then((r) => r.json());
  log("agent.session", { id: agent.id, kind: agent.kind });

  const promptP = fetch(`${host.url}/api/sessions/${agent.id}/prompt`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "hello-agent" }),
  });
  const asked = await readSseUntil(
    `${host.url}/api/sessions/${agent.id}/events?fromSeq=0`,
    (e) => e.type === "permission.requested",
  );
  log("agent.permission.requested", asked.event.payload);
  const deny = await fetch(`${host.url}/api/sessions/${agent.id}/permission`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      requestId: asked.event.payload.requestId,
      decision: "deny",
    }),
  });
  log("agent.permission.deny.status", deny.status);
  const promptRes = await promptP;
  log("agent.prompt.afterDeny.status", promptRes.status);
  log("agent.sse.types", asked.types);

  const chat = await fetch(`${host.url}/api/sessions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ workspaceId: ws.workspaces[0].id, kind: "chat" }),
  }).then((r) => r.json());
  const refused = await fetch(`${host.url}/api/sessions/${agent.id}/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "nope" }),
  }).then(async (r) => ({ status: r.status, body: await r.json() }));
  log("chat.onAgent.refused", refused);
  const chatRes = await fetch(`${host.url}/api/sessions/${chat.id}/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "hi" }),
  }).then(async (r) => ({ status: r.status, body: await r.json() }));
  log("chat.ok", chatRes);

  const host2 = await createWebHost({ homeDir: home });
  const listed = await fetch(
    `${host2.url}/api/sessions?workspaceId=${encodeURIComponent(ws.workspaces[0].id)}`,
  ).then((r) => r.json());
  log(
    "resume.sessionIds",
    listed.sessions.map((s) => ({ id: s.id, kind: s.kind })),
  );
  await host2.close();

  const keys = {
    openai: Boolean(process.env.OPENAI_API_KEY),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
  };
  log("chat.env.keysPresent", keys);
} finally {
  await host.close();
}

const bus = createEventBus();
const daemon = createDaemon({ homeDir: join(home, "daemon"), port: 0, bus });
const state = await daemon.start();
const base = `http://127.0.0.1:${state.port}`;
try {
  const spawned = await fetch(`${base}/spawn-session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ workspaceId: "demo", kind: "chat" }),
  }).then((r) => r.json());
  const keyBody = await fetch(`${base}/key`).then((r) => r.json());
  const key = { kid: keyBody.kid, key: Buffer.from(keyBody.key, "base64url") };
  const envelope = seal(key, {
    seq: 0,
    id: "c1",
    ts: new Date().toISOString(),
    sessionId: spawned.id,
    type: "message.user",
    source: "user",
    payload: { text: "from-client-a" },
  });
  log(
    "daemon.inject.wireHasPlaintext",
    JSON.stringify(envelope).includes("from-client-a"),
  );
  await fetch(`${base}/inject`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(envelope),
  });
  const polled = await fetch(
    `${base}/events?sessionId=${spawned.id}&fromSeq=0`,
  ).then((r) => r.json());
  log("daemon.poll.envelopeCount", polled.envelopes.length);
  log(
    "daemon.poll.wireHasPlaintext",
    JSON.stringify(polled).includes("from-client-a"),
  );
  const opened = polled.envelopes.map((e) => open(key, e));
  log(
    "daemon.poll.types",
    opened.map((e) => e.type),
  );
} finally {
  await daemon.stop();
}

const pwaMain = readFileSync(
  new URL("../apps/pwa/src/main.ts", import.meta.url),
  "utf8",
);
log("pwa.usesInProcessPort", pwaMain.includes("createInProcessPort"));
log("pwa.usesHttpRemotePort", pwaMain.includes("createHttpRemotePort"));
const vite = readFileSync(
  new URL("../apps/web/vite.config.ts", import.meta.url),
  "utf8",
);
log("vite.passesPiFactory", vite.includes("createPiSessionFactory"));
const hostSrc = readFileSync(
  new URL("../apps/web/src/host.ts", import.meta.url),
  "utf8",
);
log("host.defaultDemoFactory", hostSrc.includes("createDemoPiFactory"));
