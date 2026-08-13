import { createEventBus } from "@opentavi/event-bus";
import { createInProcessPort, createRemoteController } from "./controller.ts";

const bus = createEventBus();
const sessions = [
  { id: "s-demo", title: "demo", status: "running" as const },
  { id: "s-notes", title: "notes", status: "running" as const },
];
for (const session of sessions) {
  bus.publish({
    sessionId: session.id,
    type: "session.started",
    source: "system",
    payload: { reason: "create" },
  });
}

const ui = createRemoteController(createInProcessPort(bus, sessions));
let current = sessions[0].id;
ui.open(current);

function render(): void {
  const app = document.querySelector("#app");
  if (!app) return;
  const pending = ui.pendingPermission();
  const risk = pending?.risk === "high" ? " danger" : "";
  app.innerHTML = `
    <header>
      <h1>OpenTavi Remote</h1>
      <p class="meta">PWA · EventBus only · Bridge later</p>
    </header>
    <aside>
      ${ui
        .list()
        .map(
          (s) =>
            `<button data-sid="${s.id}" class="${s.id === current ? "on" : ""}">${s.title}<span class="meta">${s.status}</span></button>`,
        )
        .join("")}
    </aside>
    <main>
      <div id="log"></div>
      ${
        pending
          ? `<div class="ask${risk}">
              <strong>要决策</strong> ${pending.toolName ?? "tool"} (${pending.risk ?? "risk"})
              <button id="allow">批准</button>
              <button id="deny">拒绝</button>
            </div>`
          : ""
      }
      <form id="composer">
        <input id="draft" autocomplete="off" placeholder="发到本机会话" />
        <button type="submit">发送</button>
      </form>
    </main>
  `;
  const log = app.querySelector("#log");
  if (log) {
    log.innerHTML = ui
      .messages()
      .map((m) => `<p><span class="meta">${m.role}</span> ${m.text}</p>`)
      .join("");
  }
  for (const btn of app.querySelectorAll<HTMLButtonElement>("[data-sid]")) {
    btn.addEventListener("click", () => {
      current = btn.dataset.sid ?? current;
      ui.open(current);
      render();
    });
  }
  app.querySelector("#allow")?.addEventListener("click", () => {
    ui.resolve("allow");
    render();
  });
  app.querySelector("#deny")?.addEventListener("click", () => {
    ui.resolve("deny");
    render();
  });
  app.querySelector("#composer")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const draft = app.querySelector<HTMLInputElement>("#draft");
    ui.send(draft?.value ?? "");
    if (draft) draft.value = "";
    render();
  });
}

bus.subscribe("s-demo", 0, () => render());
bus.subscribe("s-notes", 0, () => render());
render();

if ("serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js");
}
