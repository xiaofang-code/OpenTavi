import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  session as electronSession,
} from "electron";
import {
  contentSecurityPolicy,
  hostArgs,
  hostNodePath,
  isAllowedNavigation,
  parseHostReadyLine,
  relinkRequest,
  resolveHostLayout,
  windowWebPreferences,
} from "../dist/host-spawn.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

let hostProcess;
let hostUrl = "";

function layout() {
  return resolveHostLayout({
    packaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    repoRoot,
  });
}

function spawnHost() {
  const node = hostNodePath(
    process.execPath,
    process.env.PATH ?? "",
    process.platform,
  );
  if (!node) {
    throw new Error(
      "OpenTavi desktop needs Node.js ≥ 22.19 on PATH (ADR-005: host is a Node child, not Electron's Node).",
    );
  }
  const paths = layout();
  const args = hostArgs({
    bin: paths.bin,
    port: 0,
    homeDir: process.env.OPENTAVI_HOME ?? join(homedir(), ".opentavi"),
    staticDir: paths.staticDir,
  });
  const child = spawn(node, args, {
    cwd: paths.cwd,
    env: { ...process.env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  hostProcess = child;
  return new Promise((resolve, reject) => {
    let ready = false;
    const timer = setTimeout(() => {
      reject(new Error("host did not print a listen url within 30s"));
    }, 30_000);
    let buf = "";
    const onData = (chunk) => {
      buf += chunk.toString("utf8");
      for (const line of buf.split(/\r?\n/)) {
        const url = parseHostReadyLine(line);
        if (url) {
          ready = true;
          clearTimeout(timer);
          child.stdout?.off("data", onData);
          resolve(url);
          return;
        }
      }
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", (chunk) => {
      process.stderr.write(chunk);
    });
    child.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.once("exit", (code) => {
      if (ready) {
        app.quit();
        return;
      }
      clearTimeout(timer);
      reject(new Error(`host exited before ready (code ${code})`));
    });
  });
}

async function bindWorkspace(win) {
  if (!hostUrl) return;
  const picked = await dialog.showOpenDialog(win, {
    properties: ["openDirectory"],
    title: "Bind project folder",
  });
  if (picked.canceled || !picked.filePaths[0]) return;
  const listed = await fetch(`${hostUrl}/api/workspaces`).then((r) => r.json());
  const ws = listed.workspaces[0];
  if (!ws) return;
  const req = relinkRequest(hostUrl, ws.id, picked.filePaths[0]);
  await fetch(req.url, req.init);
  win.reload();
}

function installMenu(win) {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "File",
        submenu: [
          {
            label: "Bind project folder…",
            click: () => {
              void bindWorkspace(win);
            },
          },
          { type: "separator" },
          { role: "quit" },
        ],
      },
      {
        label: "View",
        submenu: [{ role: "reload" }, { role: "toggleDevTools" }],
      },
    ]),
  );
}

function lockNavigation(win, origin) {
  win.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedNavigation(url, origin)) event.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedNavigation(url, origin)) return { action: "allow" };
    return { action: "deny" };
  });
  electronSession.defaultSession.webRequest.onHeadersReceived((details, cb) => {
    const headers = { ...details.responseHeaders };
    headers["Content-Security-Policy"] = [contentSecurityPolicy(origin)];
    cb({ responseHeaders: headers });
  });
}

async function createWindow() {
  hostUrl = await spawnHost();
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    webPreferences: windowWebPreferences(),
  });
  installMenu(win);
  lockNavigation(win, hostUrl);
  win.once("ready-to-show", () => win.show());
  await win.loadURL(hostUrl);
}

function stopHost() {
  if (!hostProcess || hostProcess.killed) return;
  hostProcess.kill();
  hostProcess = undefined;
}

app.whenReady().then(async () => {
  try {
    await createWindow();
  } catch (err) {
    await dialog.showErrorBox(
      "OpenTavi failed to start",
      err instanceof Error ? err.message : String(err),
    );
    app.quit();
  }
});

app.on("window-all-closed", () => {
  stopHost();
  app.quit();
});

app.on("before-quit", () => {
  stopHost();
});
