type Workspace = { id: string; name: string; projectRootPath: string | null };
type Session = { id: string; workspaceId: string; kind: string };
type ChatModel = { id: string; name: string; provider: string };
type BusEvent = {
  seq: number;
  type: string;
  payload: unknown;
};

const events: BusEvent[] = [];
let workspaces: Workspace[] = [];
let workspaceId = "";
let kind: "agent" | "chat" = "agent";
let models: ChatModel[] = [];
let modelId = "";
let session: Session | undefined;
let source: EventSource | undefined;

function chatHint(): string {
  if (models.length === 0) {
    return "Chat 不可用：在 Settings 里保存 OpenAI/Anthropic 密钥，或设置环境变量。";
  }
  return "ChatPath → pi-ai.stream。不经权限门。";
}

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

async function selectWorkspace(
  id: string,
  nextKind: "agent" | "chat" = kind,
): Promise<void> {
  workspaceId = id;
  kind = nextKind;
  const listed = await api(
    `/api/sessions?workspaceId=${encodeURIComponent(id)}`,
  );
  const existing = (listed.sessions as Session[]).find(
    (row) => row.kind === kind,
  );
  const created =
    existing ??
    (await api("/api/sessions", {
      method: "POST",
      body: JSON.stringify({ workspaceId, kind }),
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
        <h2>Project root</h2>
        <input id="root-path" value="${workspaces.find((w) => w.id === workspaceId)?.projectRootPath ?? ""}" placeholder="本仓库绝对路径" />
        <button id="relink" ${workspaceId ? "" : "disabled"}>绑定根目录</button>
        <p class="meta">relink 之后 Agent cwd 用这个目录。</p>
      </div>
      <div class="perm">
        <h2>Mode</h2>
        <button id="mode-agent" class="${kind === "agent" ? "active" : ""}">Agent</button>
        <button id="mode-chat" class="${kind === "chat" ? "active" : ""}">Chat</button>
        <p class="meta">${kind === "chat" ? chatHint() : "RuntimeAdapter + PermissionGate。"}</p>
        ${
          kind === "chat" && models.length
            ? `<select id="model">${models
                .map(
                  (m) =>
                    `<option value="${m.id}" ${m.id === modelId ? "selected" : ""}>${m.provider} / ${m.name}</option>`,
                )
                .join("")}</select>`
            : ""
        }
      </div>
      <div class="perm">
        <h2>Settings</h2>
        <input id="openai-key" type="password" autocomplete="off" placeholder="OpenAI API key" />
        <button id="save-openai">保存 OpenAI</button>
        <input id="anthropic-key" type="password" autocomplete="off" placeholder="Anthropic API key" />
        <button id="save-anthropic">保存 Anthropic</button>
        <p class="meta">密钥进 ~/.opentavi/credentials.json（加密），不进进程环境。</p>
      </div>
      <div class="perm">
        <h2>Permission</h2>
        <button id="grant" ${kind !== "agent" || !pendingId || resolved ? "disabled" : ""}>批准</button>
        <button id="deny" ${kind !== "agent" || !pendingId || resolved ? "disabled" : ""}>拒绝</button>
        <p class="meta">PermissionGate confirm_risky. bash 会挂起等你点。</p>
      </div>
    </aside>
    <main>
      <h1>${kind} ${session?.id ?? "—"}</h1>
      <div class="messages" id="messages"></div>
      <div class="composer">
        <textarea id="draft" placeholder="${kind === "chat" ? "Chat（pi-ai，无工具）" : "Agent（RuntimeAdapter + 权限门）"}"></textarea>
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
      () => void selectWorkspace(btn.dataset.ws ?? "", kind),
    );
  }
  app.querySelector("#relink")?.addEventListener("click", () => {
    const input = app.querySelector<HTMLInputElement>("#root-path");
    const projectRootPath = input?.value.trim() ?? "";
    if (!projectRootPath || !workspaceId) return;
    void api(`/api/workspaces/${encodeURIComponent(workspaceId)}/relink`, {
      method: "POST",
      body: JSON.stringify({ projectRootPath }),
    }).then(async () => {
      const data = await api("/api/workspaces");
      workspaces = data.workspaces as Workspace[];
      render();
    });
  });
  async function saveKey(providerId: string, inputId: string): Promise<void> {
    const input = app.querySelector<HTMLInputElement>(inputId);
    const apiKey = input?.value.trim() ?? "";
    if (!apiKey) return;
    await api("/api/credentials", {
      method: "PUT",
      body: JSON.stringify({ providerId, apiKey }),
    });
    if (input) input.value = "";
    const catalog = await api("/api/models");
    models = catalog.models as ChatModel[];
    if (!modelId) modelId = models[0]?.id ?? "";
    render();
  }
  app.querySelector("#save-openai")?.addEventListener("click", () => {
    void saveKey("openai", "#openai-key");
  });
  app.querySelector("#save-anthropic")?.addEventListener("click", () => {
    void saveKey("anthropic", "#anthropic-key");
  });
  app.querySelector("#mode-agent")?.addEventListener("click", () => {
    if (workspaceId) void selectWorkspace(workspaceId, "agent");
  });
  app.querySelector("#mode-chat")?.addEventListener("click", () => {
    if (workspaceId) void selectWorkspace(workspaceId, "chat");
  });
  app.querySelector("#model")?.addEventListener("change", (event) => {
    modelId = (event.target as HTMLSelectElement).value;
  });
  app.querySelector("#send")?.addEventListener("click", () => {
    const draft = app.querySelector<HTMLTextAreaElement>("#draft");
    const text = draft?.value.trim() ?? "";
    if (!text || !session) return;
    const path = kind === "chat" ? "chat" : "prompt";
    void api(`/api/sessions/${encodeURIComponent(session.id)}/${path}`, {
      method: "POST",
      body: JSON.stringify(
        kind === "chat" ? { text, modelId: modelId || undefined } : { text },
      ),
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
  const catalog = await api("/api/models");
  models = catalog.models as ChatModel[];
  modelId = models[0]?.id ?? "";
  const data = await api("/api/workspaces");
  workspaces = data.workspaces as Workspace[];
  if (workspaces[0]) await selectWorkspace(workspaces[0].id);
  else render();
}

void boot();
