type Workspace = { id: string; name: string; projectRootPath: string | null };
type Session = { id: string; workspaceId: string; kind: string };
type BusEvent = {
  seq: number;
  type: string;
  payload: unknown;
};

const events: BusEvent[] = [];
let workspaces: Workspace[] = [];
let workspaceId = "";
let session: Session | undefined;
let source: EventSource | undefined;

async function api(path: string, init?: RequestInit) {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? res.statusText);
  return body;
}

function requestIdOf(event: BusEvent): string | undefined {
  const payload = event.payload;
  if (payload && typeof payload === "object" && "requestId" in payload) {
    return String((payload as { requestId: unknown }).requestId);
  }
  return undefined;
}

async function selectWorkspace(id: string): Promise<void> {
  workspaceId = id;
  const listed = await api(
    `/api/sessions?workspaceId=${encodeURIComponent(id)}`,
  );
  const existing = (listed.sessions as Session[])[0];
  const created =
    existing ??
    (await api("/api/sessions", {
      method: "POST",
      body: JSON.stringify({ workspaceId, kind: "agent" }),
    }));
  session = created;
  events.length = 0;
  source?.close();
  source = new EventSource(
    `/api/sessions/${encodeURIComponent(created.id)}/events?fromSeq=0`,
  );
  source.onmessage = (msg) => {
    events.push(JSON.parse(msg.data) as BusEvent);
    render();
  };
  render();
}

function render(): void {
  const app = document.querySelector("#app");
  if (!app) return;
  const pending = [...events]
    .reverse()
    .find((e) => e.type === "permission.requested");
  const pendingId = pending ? requestIdOf(pending) : undefined;
  const resolved = pending
    ? events.some(
        (e) =>
          (e.type === "permission.granted" || e.type === "permission.denied") &&
          e.seq > pending.seq,
      )
    : true;

  app.innerHTML = `
    <aside>
      <h1>Workspaces</h1>
      ${workspaces
        .map(
          (ws) =>
            `<button class="workspace${ws.id === workspaceId ? " active" : ""}" data-ws="${ws.id}">
          ${ws.name}
          <div class="meta">${ws.projectRootPath ?? "(hosted)"}</div>
        </button>`,
        )
        .join("")}
      <div class="perm">
        <h2>Permission</h2>
        <button id="grant" ${!pendingId || resolved ? "disabled" : ""}>批准</button>
        <button id="deny" ${!pendingId || resolved ? "disabled" : ""}>拒绝</button>
        <p class="meta">PermissionGate confirm_risky. bash 会挂起等你点。</p>
      </div>
    </aside>
    <main>
      <h1>Session ${session?.id ?? "—"}</h1>
      <div class="messages" id="messages"></div>
      <div class="composer">
        <textarea id="draft" placeholder="发一条消息（会走 RuntimeAdapter + 权限门）"></textarea>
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
    btn.addEventListener(
      "click",
      () => void selectWorkspace(btn.dataset.ws ?? ""),
    );
  }
  app.querySelector("#send")?.addEventListener("click", () => {
    const draft = app.querySelector<HTMLTextAreaElement>("#draft");
    const text = draft?.value.trim() ?? "";
    if (!text || !session) return;
    void api(`/api/sessions/${encodeURIComponent(session.id)}/prompt`, {
      method: "POST",
      body: JSON.stringify({ text }),
    });
    if (draft) draft.value = "";
  });
  app.querySelector("#grant")?.addEventListener("click", () => {
    if (!session || !pendingId) return;
    void api(`/api/sessions/${encodeURIComponent(session.id)}/permission`, {
      method: "POST",
      body: JSON.stringify({ requestId: pendingId, decision: "allow" }),
    });
  });
  app.querySelector("#deny")?.addEventListener("click", () => {
    if (!session || !pendingId) return;
    void api(`/api/sessions/${encodeURIComponent(session.id)}/permission`, {
      method: "POST",
      body: JSON.stringify({ requestId: pendingId, decision: "deny" }),
    });
  });
}

async function boot(): Promise<void> {
  const data = await api("/api/workspaces");
  workspaces = data.workspaces as Workspace[];
  if (workspaces[0]) await selectWorkspace(workspaces[0].id);
  else render();
}

void boot();
