import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import {
  type ChatStream,
  createChatPath,
  createEnvPiChatStream,
  createFileCredentialStore,
  listEnvPiModels,
  readSettings,
  saveProviderApiKey,
  writeSettings,
} from "@opentavi/chat";
import { createEventBus, type EventBus } from "@opentavi/event-bus";
import { createMcpHost } from "@opentavi/mcp-host";
import { createMemoryService } from "@opentavi/memory";
import {
  createPermissionGate,
  type PermissionDecision,
} from "@opentavi/permission";
import {
  createExtensionsDirs,
  createPiSessionFactory,
  createRuntimeAdapter,
  createSkillsDirs,
  type PiAgentEvent,
  type PiSessionFactory,
} from "@opentavi/runtime";
import {
  createJsonlSessionService,
  type SessionService,
} from "@opentavi/session";
import {
  createWorkspaceService,
  type WorkspaceService,
} from "@opentavi/workspace";
import { serveStatic } from "./static.js";

export function createDemoPiFactory(): PiSessionFactory {
  return async (input) => {
    let emit: ((event: PiAgentEvent) => void) | undefined;
    return {
      async prompt(text) {
        const allowed = await input.beforeToolCall("bash", {
          command: `echo ${text}`,
        });
        emit?.({
          type: "tool_execution_start",
          toolName: "bash",
          args: { command: `echo ${text}` },
        });
        if (!allowed) {
          emit?.({
            type: "tool_execution_end",
            toolName: "bash",
            isError: true,
            error: "permission denied",
          });
          emit?.({ type: "message_end", text: "blocked by permission gate" });
          return;
        }
        emit?.({ type: "tool_execution_end", toolName: "bash" });
        emit?.({ type: "message_end", text: `ran in workspace: ${text}` });
      },
      subscribe(listener) {
        emit = listener;
        return () => {
          emit = undefined;
        };
      },
    };
  };
}

export interface WebApp {
  handle(req: IncomingMessage, res: ServerResponse): Promise<boolean>;
}

export interface WebHost {
  url: string;
  close(): Promise<void>;
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export async function createWebApp(options: {
  homeDir: string;
  createSession?: PiSessionFactory;
  chatStream?: ChatStream;
}): Promise<WebApp> {
  const bus: EventBus = createEventBus();
  const workspace: WorkspaceService = createWorkspaceService({
    homeDir: options.homeDir,
  });
  await workspace.list();
  const sessions: SessionService = createJsonlSessionService({
    configDir: options.homeDir,
    bus,
  });
  const gate = createPermissionGate({ policy: "confirm_risky", bus });
  const factory = options.createSession ?? createPiSessionFactory();
  const runtime = createRuntimeAdapter({
    bus,
    gate,
    createSession: async (input) => {
      const record = await workspace.get(input.session.workspaceId);
      return factory({
        ...input,
        cwd: record.projectRootPath ?? undefined,
      });
    },
    skillsDirs: createSkillsDirs(workspace),
    extensionsDirs: createExtensionsDirs(workspace),
    mcpHost: createMcpHost({ workspace }),
    memory: createMemoryService({ workspace }),
  });

  const started = new Set<string>();

  async function handle(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<boolean> {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (!url.pathname.startsWith("/api/")) return false;
    try {
      if (req.method === "GET" && url.pathname === "/api/models") {
        json(res, 200, { models: await listEnvPiModels(options.homeDir) });
        return true;
      }
      if (req.method === "GET" && url.pathname === "/api/settings") {
        const settings = readSettings(options.homeDir);
        const store = createFileCredentialStore(options.homeDir);
        json(res, 200, {
          defaultModel: settings.defaultModel ?? null,
          providers: await store.list(),
        });
        return true;
      }
      if (req.method === "PUT" && url.pathname === "/api/settings") {
        const body = (await readBody(req)) as { defaultModel?: string };
        writeSettings(
          { version: 1, defaultModel: body.defaultModel },
          options.homeDir,
        );
        json(res, 200, readSettings(options.homeDir));
        return true;
      }
      if (req.method === "PUT" && url.pathname === "/api/credentials") {
        const body = (await readBody(req)) as {
          providerId?: string;
          apiKey?: string;
        };
        if (!body.providerId || !body.apiKey) {
          json(res, 400, { error: "providerId and apiKey required" });
          return true;
        }
        await saveProviderApiKey(
          createFileCredentialStore(options.homeDir),
          body.providerId,
          body.apiKey,
        );
        json(res, 200, { ok: true, providerId: body.providerId });
        return true;
      }
      if (req.method === "GET" && url.pathname === "/api/workspaces") {
        json(res, 200, { workspaces: await workspace.list() });
        return true;
      }
      const relinkMatch = url.pathname.match(
        /^\/api\/workspaces\/([^/]+)\/relink$/,
      );
      if (req.method === "POST" && relinkMatch) {
        const id = decodeURIComponent(relinkMatch[1] ?? "");
        const body = (await readBody(req)) as { projectRootPath?: string };
        if (!body.projectRootPath) {
          json(res, 400, { error: "projectRootPath required" });
          return true;
        }
        await workspace.relink(id, body.projectRootPath);
        const record = await workspace.get(id);
        json(res, 200, {
          workspace: record,
          status: await workspace.status(id),
        });
        return true;
      }
      if (req.method === "GET" && url.pathname === "/api/sessions") {
        const workspaceId = url.searchParams.get("workspaceId") ?? undefined;
        json(res, 200, { sessions: await sessions.list({ workspaceId }) });
        return true;
      }
      if (req.method === "POST" && url.pathname === "/api/sessions") {
        const body = (await readBody(req)) as {
          workspaceId?: string;
          kind?: "agent" | "chat";
        };
        if (!body.workspaceId) {
          json(res, 400, { error: "workspaceId required" });
          return true;
        }
        const record = await sessions.create({
          kind: body.kind ?? "agent",
          workspaceId: body.workspaceId,
        });
        json(res, 201, record);
        return true;
      }
      const promptMatch = url.pathname.match(
        /^\/api\/sessions\/([^/]+)\/prompt$/,
      );
      if (req.method === "POST" && promptMatch) {
        const id = decodeURIComponent(promptMatch[1] ?? "");
        const body = (await readBody(req)) as { text?: string };
        const record = await sessions.get(id);
        if (record.kind === "chat") {
          json(res, 400, { error: "use /chat for chat sessions" });
          return true;
        }
        if (!started.has(id)) {
          await runtime.start(record);
          started.add(id);
        }
        await runtime.prompt(id, body.text ?? "");
        json(res, 200, { ok: true });
        return true;
      }
      const chatMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/chat$/);
      if (req.method === "POST" && chatMatch) {
        const id = decodeURIComponent(chatMatch[1] ?? "");
        const body = (await readBody(req)) as {
          text?: string;
          modelId?: string;
        };
        let stream = options.chatStream;
        if (!stream) {
          try {
            stream = await createEnvPiChatStream(body.modelId, options.homeDir);
          } catch (err) {
            json(res, 400, {
              error: err instanceof Error ? err.message : String(err),
            });
            return true;
          }
        }
        const chat = createChatPath({
          bus,
          session: sessions,
          configDir: options.homeDir,
          stream,
        });
        await chat.chat(id, body.text ?? "");
        json(res, 200, { ok: true });
        return true;
      }
      const permMatch = url.pathname.match(
        /^\/api\/sessions\/([^/]+)\/permission$/,
      );
      if (req.method === "POST" && permMatch) {
        const body = (await readBody(req)) as {
          requestId?: string;
          decision?: PermissionDecision;
        };
        if (!body.requestId || !body.decision) {
          json(res, 400, { error: "requestId and decision required" });
          return true;
        }
        gate.resolve(body.requestId, body.decision);
        json(res, 200, { ok: true });
        return true;
      }
      const eventsMatch = url.pathname.match(
        /^\/api\/sessions\/([^/]+)\/events$/,
      );
      if (req.method === "GET" && eventsMatch) {
        const id = decodeURIComponent(eventsMatch[1] ?? "");
        const fromSeq = Number(url.searchParams.get("fromSeq") ?? "0");
        res.writeHead(200, {
          "content-type": "text/event-stream",
          "cache-control": "no-cache",
          connection: "keep-alive",
        });
        res.write(":\n\n");
        const stop = bus.subscribe(id, fromSeq, (event) => {
          res.write(`data: ${JSON.stringify(event)}\n\n`);
        });
        req.on("close", stop);
        return true;
      }
      json(res, 404, { error: "not found" });
      return true;
    } catch (err) {
      if (!res.headersSent) {
        json(res, 500, {
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return true;
    }
  }

  return { handle };
}

export async function createWebHost(options: {
  port?: number;
  homeDir: string;
  createSession?: PiSessionFactory;
  chatStream?: ChatStream;
  /** Vite `dist/` for the packaged process. Vite middleware serves the UI in dev. */
  staticDir?: string;
}): Promise<WebHost> {
  const app = await createWebApp(options);
  const http = createServer((req, res) => {
    void app.handle(req, res).then((ok) => {
      if (ok) return;
      if (options.staticDir && serveStatic(options.staticDir, req, res)) return;
      json(res, 404, { error: "not found" });
    });
  });

  const port = options.port ?? 0;
  await new Promise<void>((resolve, reject) => {
    http.listen(port, "127.0.0.1", () => resolve());
    http.on("error", reject);
  });
  const addr = http.address();
  if (!addr || typeof addr === "string") throw new Error("listen failed");

  return {
    url: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise((resolve, reject) => {
        http.closeAllConnections();
        http.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
