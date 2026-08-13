import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";

export interface DaemonState {
  pid: number;
  host: string;
  port: number;
  version: string;
  startedAt: string;
  startedFrom: "interactive-shell" | "unknown";
  sessions: DaemonSession[];
}

export interface DaemonSession {
  id: string;
  workspaceId: string;
  kind: "agent" | "chat" | "acp";
  spawnedAt: string;
}

export interface DaemonOptions {
  homeDir?: string;
  host?: string;
  port?: number;
  version?: string;
}

const VERSION = "0.0.0";

export function defaultHomeDir(): string {
  return join(homedir(), ".opentavi");
}

function readPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function createDaemon(options: DaemonOptions = {}) {
  const homeDir = options.homeDir ?? defaultHomeDir();
  const host = options.host ?? "127.0.0.1";
  const version = options.version ?? VERSION;
  const lockPath = join(homeDir, "daemon.lock");
  const statePath = join(homeDir, "daemon.state.json");
  const sessions: DaemonSession[] = [];
  let server: Server | undefined;
  let port = options.port ?? 0;

  function writeState(): DaemonState {
    const state: DaemonState = {
      pid: process.pid,
      host,
      port,
      version,
      startedAt: new Date().toISOString(),
      startedFrom: process.stdin.isTTY ? "interactive-shell" : "unknown",
      sessions: [...sessions],
    };
    writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
    return state;
  }

  function acquireLock(): void {
    mkdirSync(homeDir, { recursive: true });
    if (existsSync(lockPath)) {
      const raw = readFileSync(lockPath, "utf8").trim();
      const oldPid = Number(raw);
      if (Number.isFinite(oldPid) && readPidAlive(oldPid)) {
        throw new Error(
          `daemon already running (pid ${oldPid}). start from an interactive shell, not launchd`,
        );
      }
      rmSync(lockPath, { force: true });
    }
    writeFileSync(lockPath, `${process.pid}\n`);
  }

  function releaseLock(): void {
    rmSync(lockPath, { force: true });
  }

  async function handle(
    method: string,
    url: string,
    body: unknown,
  ): Promise<{ status: number; json: unknown }> {
    if (method === "GET" && url === "/status") {
      return { status: 200, json: writeState() };
    }
    if (method === "GET" && url === "/list") {
      return { status: 200, json: { sessions } };
    }
    if (method === "POST" && url === "/spawn-session") {
      const input = (body ?? {}) as {
        workspaceId?: string;
        kind?: DaemonSession["kind"];
      };
      const session: DaemonSession = {
        id: `sess-${Date.now().toString(36)}`,
        workspaceId: input.workspaceId ?? "default",
        kind: input.kind ?? "agent",
        spawnedAt: new Date().toISOString(),
      };
      sessions.push(session);
      writeState();
      return { status: 201, json: session };
    }
    if (method === "POST" && url === "/stop-session") {
      const id = (body as { id?: string } | null)?.id;
      const idx = sessions.findIndex((s) => s.id === id);
      if (idx < 0) return { status: 404, json: { error: "not found" } };
      const [stopped] = sessions.splice(idx, 1);
      writeState();
      return { status: 200, json: stopped };
    }
    if (method === "POST" && url === "/stop") {
      queueMicrotask(() => void stop());
      return { status: 200, json: { stopping: true } };
    }
    return { status: 404, json: { error: "not found" } };
  }

  async function start(): Promise<DaemonState> {
    acquireLock();
    server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        void (async () => {
          let body: unknown = null;
          if (chunks.length) {
            try {
              body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            } catch {
              res.writeHead(400, { "content-type": "application/json" });
              res.end(JSON.stringify({ error: "invalid json" }));
              return;
            }
          }
          const result = await handle(
            req.method ?? "GET",
            req.url ?? "/",
            body,
          );
          res.writeHead(result.status, { "content-type": "application/json" });
          res.end(JSON.stringify(result.json));
        })();
      });
    });
    await new Promise<void>((resolve, reject) => {
      server?.listen(options.port ?? 0, host, () => resolve());
      server?.on("error", reject);
    });
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("listen failed");
    port = addr.port;
    return writeState();
  }

  async function stop(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      if (!server) {
        resolve();
        return;
      }
      server.close((err) => (err ? reject(err) : resolve()));
    });
    server = undefined;
    releaseLock();
  }

  return { start, stop, lockPath, statePath };
}
