import {
  createHttpRemotePort,
  createRemoteController,
} from "./controller.js";

const DEFAULT_DAEMON = "http://127.0.0.1:8787";

function daemonBaseUrl(): string {
  const fromQuery = new URLSearchParams(location.search).get("daemon");
  return (fromQuery || DEFAULT_DAEMON).replace(/\/$/, "");
}

function decodeBase64Url(value: string): Uint8Array {
  const pad = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = pad + "=".repeat((4 - (pad.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

const appRoot = document.querySelector("#app");
if (appRoot) {
  appRoot.innerHTML = `<header><h1>OpenTavi Remote</h1><p class="meta">connecting…</p></header>`;
}

const baseUrl = daemonBaseUrl();

const boot = (async () => {
  const keyRes = await fetch(`${baseUrl}/key`);
  if (!keyRes.ok) {
    throw new Error(`daemon ${baseUrl} /key → ${keyRes.status}`);
  }
  const material = (await keyRes.json()) as { kid: string; key: string };
  const port = createHttpRemotePort({
    baseUrl,
    key: { kid: material.kid, key: decodeBase64Url(material.key) },
  });
  await port.ready;

  const ui = createRemoteController(port);
  let current = port.listSessions()[0]?.id ?? "";
  if (current) ui.open(current);

  function render(): void {
    const app = document.querySelector("#app");
    if (!app) return;
    const pending = ui.pendingPermission();
    const risk = pending?.risk === "high" ? " danger" : "";
    const sessions = ui.list();
    app.innerHTML = `
    <header>
      <h1>OpenTavi Remote</h1>
      <p class="meta">PWA · ${baseUrl}</p>
    </header>
    <aside>
      ${
        sessions.length
          ? sessions
              .map(
                (s) =>
                  `<button data-sid="${s.id}" class="${s.id === current ? "on" : ""}">${s.title}<span class="meta">${s.status}</span></button>`,
              )
              .join("")
          : `<p class="meta">No daemon sessions. Start the daemon on :8787.</p>`
      }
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

  render();
  setInterval(render, 250);
})().catch((err: unknown) => {
  const app = document.querySelector("#app");
  if (app) {
    app.innerHTML = `<header><h1>OpenTavi Remote</h1><p class="meta">Cannot reach daemon at ${baseUrl}. ${err instanceof Error ? err.message : String(err)}</p></header>`;
  }
});

void boot;

if ("serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js");
}
