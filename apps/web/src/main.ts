import type { BusEvent, SessionId } from "@opentavi/event-bus";
import { createEventBus } from "@opentavi/event-bus";
import {
  requestDemoPermission,
  sendToPlaceholderRuntime,
} from "./placeholder-runtime";

const STUB_WORKSPACES = [
  { id: "ws-demo", name: "demo", projectRootPath: "/workspace/demo" },
  { id: "ws-notes", name: "notes", projectRootPath: "/workspace/notes" },
];

const bus = createEventBus();
const sessions = new Map<string, SessionId>();
let workspaceId = STUB_WORKSPACES[0].id;
let unsubscribe: (() => void) | undefined;
const events: BusEvent[] = [];

function sessionFor(ws: string): SessionId {
  let id = sessions.get(ws);
  if (!id) {
    id = `sess-${ws}`;
    sessions.set(ws, id);
    bus.publish({
      sessionId: id,
      type: "session.started",
      source: "system",
      payload: { reason: "create", workspaceId: ws },
    });
  }
  return id;
}

function render(): void {
  const app = document.querySelector("#app");
  if (!app) return;
  const sessionId = sessionFor(workspaceId);
  const pending = [...events]
    .reverse()
    .find((e) => e.type === "permission.requested");
  const resolved = pending
    ? events.some(
        (e) =>
          (e.type === "permission.granted" || e.type === "permission.denied") &&
          e.causeSeq === pending.seq,
      )
    : true;

  app.innerHTML = `
    <aside>
      <h1>Workspaces</h1>
      ${STUB_WORKSPACES.map(
        (ws) => `
        <button class="workspace${ws.id === workspaceId ? " active" : ""}" data-ws="${ws.id}">
          ${ws.name}
          <div class="meta">${ws.projectRootPath}</div>
        </button>`,
      ).join("")}
      <div class="perm">
        <h2>Permission</h2>
        <button id="req-perm">请求占位批准</button>
        <button id="grant" ${!pending || resolved ? "disabled" : ""}>批准</button>
        <button id="deny" ${!pending || resolved ? "disabled" : ""}>拒绝</button>
        <p class="meta">#17 状态机未接；按钮只往 EventBus 注入。</p>
      </div>
    </aside>
    <main>
      <h1>Session ${sessionId}</h1>
      <div class="messages" id="messages"></div>
      <div class="composer">
        <textarea id="draft" placeholder="发一条消息到占位 Runtime"></textarea>
        <button id="send">发送</button>
      </div>
    </main>
    <section>
      <h2>Event stream</h2>
      <div id="stream"></div>
    </section>
  `;

  const stream = app.querySelector("#stream");
  if (stream) {
    stream.innerHTML = events
      .map(
        (e) =>
          `<div class="event"><span class="meta">#${e.seq} ${e.type}</span>\n${JSON.stringify(e.payload)}</div>`,
      )
      .join("");
  }
  const messages = app.querySelector("#messages");
  if (messages) {
    messages.innerHTML = events
      .filter((e) => e.type === "message.user" || e.type === "message.agent")
      .map((e) => {
        const text =
          e.payload && typeof e.payload === "object" && "text" in e.payload
            ? String((e.payload as { text: string }).text)
            : "";
        return `<div class="event"><span class="meta">${e.type}</span>\n${text}</div>`;
      })
      .join("");
  }

  for (const btn of Array.from(
    app.querySelectorAll<HTMLButtonElement>("[data-ws]"),
  )) {
    btn.addEventListener("click", () => {
      workspaceId = btn.dataset.ws ?? workspaceId;
      attach();
    });
  }
  app.querySelector("#send")?.addEventListener("click", () => {
    const draft = app.querySelector<HTMLTextAreaElement>("#draft");
    const text = draft?.value.trim() ?? "";
    if (!text) return;
    sendToPlaceholderRuntime(bus, sessionId, text);
    if (draft) draft.value = "";
  });
  app.querySelector("#req-perm")?.addEventListener("click", () => {
    requestDemoPermission(bus, sessionId);
  });
  app.querySelector("#grant")?.addEventListener("click", () => {
    if (!pending || resolved) return;
    bus.publish({
      sessionId,
      type: "permission.granted",
      source: "user",
      causeSeq: pending.seq,
      payload: { decision: "allow" },
    });
  });
  app.querySelector("#deny")?.addEventListener("click", () => {
    if (!pending || resolved) return;
    bus.publish({
      sessionId,
      type: "permission.denied",
      source: "user",
      causeSeq: pending.seq,
      payload: { decision: "deny" },
    });
  });
}

function attach(): void {
  unsubscribe?.();
  events.length = 0;
  const sessionId = sessionFor(workspaceId);
  unsubscribe = bus.subscribe(sessionId, 0, (event) => {
    events.push(event);
    render();
  });
  render();
}

attach();
