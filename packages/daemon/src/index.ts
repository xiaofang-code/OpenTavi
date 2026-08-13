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
import {
  type BridgeEnvelope,
  generateSessionKey,
  open,
  type SessionKey,
  seal,
} from "@opentavi/bridge";
import type { EventBus } from "@opentavi/event-bus";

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
  bus?: EventBus;
  sessionKey?: SessionKey;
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
  const bus = options.bus;
  const sessionKey = options.sessionKey ?? generateSessionKey();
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
    const parsed = new URL(url, "http://127.0.0.1");
    const path = parsed.pathname;
    if (method === "GET" && path === "/status") {
      return { status: 200, json: writeState() };
    }
    if (method === "GET" && path === "/list") {
      return { status: 200, json: { sessions } };
    }
    if (method === "GET" && path === "/key") {
      return {
        status: 200,
        json: {
          kid: sessionKey.kid,
          key: Buffer.from(sessionKey.key).toString("base64url"),
        },
      };
    }
    if (method === "GET" && path === "/events") {
      if (!bus) return { status: 501, json: { error: "no bus" } };
      const sessionId = parsed.searchParams.get("sessionId") ?? "";
      const fromSeq = Number(parsed.searchParams.get("fromSeq") ?? "0");
      const envelopes: BridgeEnvelope[] = [];
      for (let seq = fromSeq + 1; ; seq += 1) {
        const event = bus.get(sessionId, seq);
        if (!event) break;
        envelopes.push(seal(sessionKey, event));
      }
      return { status: 200, json: { envelopes } };
    }
    if (method === "POST" && path === "/inject") {
      if (!bus) return { status: 501, json: { error: "no bus" } };
      try {
        const event = open(sessionKey, body as BridgeEnvelope);
        const published = bus.publish({
          sessionId: event.sessionId,
          type: event.type,
          source: event.source as "user" | "agent" | "environment" | "system",
          payload: event.payload,
          causeSeq: event.causeSeq,
        });
        return { status: 200, json: { seq: published.seq } };
      } catch (err) {
        return {
          status: 400,
          json: { error: err instanceof Error ? err.message : "bad envelope" },
        };
      }
    }
    if (method === "POST" && path === "/spawn-session") {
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
      bus?.publish({
        sessionId: session.id,
        type: "session.started",
        source: "system",
        payload: { reason: "create", workspaceId: session.workspaceId },
      });
      writeState();
      return { status: 201, json: session };
    }
    if (method === "POST" && path === "/stop-session") {
      const id = (body as { id?: string } | null)?.id;
      const idx = sessions.findIndex((s) => s.id === id);
      if (idx < 0) return { status: 404, json: { error: "not found" } };
      const [stopped] = sessions.splice(idx, 1);
      writeState();
      return { status: 200, json: stopped };
    }
    if (method === "POST" && path === "/stop") {
      queueMicrotask(() => void stop());
      return { status: 200, json: { stopping: true } };
    }
    return { status: 404, json: { error: "not found" } };
  }

  async function start(): Promise<DaemonState> {
    acquireLock();
    server = createServer((req, res) => {
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "content-type",
          "access-control-allow-methods": "GET,POST,OPTIONS",
        });
        res.end();
        return;
      }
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
          res.writeHead(result.status, {
            "content-type": "application/json",
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "content-type",
          });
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
