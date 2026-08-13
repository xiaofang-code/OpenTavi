import { randomUUID } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  type BusEvent,
  type EventBus,
  isDurable,
  type SessionId,
} from "@opentavi/event-bus";
import type { SessionRecord, SessionService } from "./types.js";

const INDEX_VERSION = 1;

interface SessionIndex {
  version: number;
  sessions: SessionRecord[];
}

export interface JsonlSessionOptions {
  /** Defaults to ~/.opentavi */
  configDir?: string;
  bus: EventBus;
}

export function defaultConfigDir(): string {
  return join(homedir(), ".opentavi");
}

export function createJsonlSessionService(
  options: JsonlSessionOptions,
): SessionService {
  const root = options.configDir ?? defaultConfigDir();
  const bus = options.bus;
  const sessionsDir = join(root, "sessions");
  const indexPath = join(root, "sessions.json");

  function ensureDirs(): void {
    mkdirSync(sessionsDir, { recursive: true });
  }

  function jsonlPath(id: SessionId): string {
    return join(sessionsDir, `${id}.jsonl`);
  }

  function readIndex(): SessionIndex {
    if (!existsSync(indexPath)) return { version: INDEX_VERSION, sessions: [] };
    const raw = readFileSync(indexPath, "utf8");
    const parsed = JSON.parse(raw) as SessionIndex;
    return {
      version: INDEX_VERSION,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  }

  function writeIndex(index: SessionIndex): void {
    ensureDirs();
    const tmp = `${indexPath}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(index, null, 2)}\n`, "utf8");
    renameSync(tmp, indexPath);
  }

  function persistEvent(event: BusEvent): void {
    if (!isDurable(event.type)) return;
    ensureDirs();
    appendFileSync(
      jsonlPath(event.sessionId),
      `${JSON.stringify(event)}\n`,
      "utf8",
    );
  }

  function readEvents(id: SessionId): BusEvent[] {
    const path = jsonlPath(id);
    if (!existsSync(path)) return [];
    const lines = readFileSync(path, "utf8").split(/\n/);
    const events: BusEvent[] = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const event = JSON.parse(trimmed) as BusEvent;
        if (event.sessionId === id && isDurable(event.type)) events.push(event);
      } catch {
        // skip corrupt line so a single bad append cannot block resume
      }
    }
    return events.sort((a, b) => a.seq - b.seq);
  }

  function requireRecord(id: SessionId): SessionRecord {
    const found = readIndex().sessions.find((session) => session.id === id);
    if (!found) throw new Error(`session not found: ${id}`);
    return found;
  }

  return {
    async create(input) {
      ensureDirs();
      const record: SessionRecord = {
        id: randomUUID(),
        kind: input.kind,
        workspaceId: input.workspaceId,
        createdAt: new Date().toISOString(),
        ...(input.parentId ? { parentId: input.parentId } : {}),
      };
      const index = readIndex();
      index.sessions.unshift(record);
      writeIndex(index);
      writeFileSync(jsonlPath(record.id), "", "utf8");
      const started = bus.publish({
        sessionId: record.id,
        type: "session.started",
        source: "system",
        payload: {
          reason: input.parentId ? "fork" : "create",
          kind: record.kind,
          workspaceId: record.workspaceId,
          ...(input.parentId ? { parentId: input.parentId } : {}),
        },
      });
      persistEvent(started);
      return record;
    },

    async get(id) {
      return requireRecord(id);
    },

    async list(filter) {
      const sessions = readIndex().sessions;
      if (!filter?.workspaceId) return sessions;
      return sessions.filter(
        (session) => session.workspaceId === filter.workspaceId,
      );
    },

    async appendUserMessage(id, text) {
      requireRecord(id);
      const event = bus.publish({
        sessionId: id,
        type: "message.user",
        source: "user",
        payload: { text },
      });
      persistEvent(event);
    },

    async cancel(id) {
      requireRecord(id);
      const event = bus.publish({
        sessionId: id,
        type: "session.cancel",
        source: "user",
        payload: {},
      });
      persistEvent(event);
    },

    async resume(id) {
      requireRecord(id);
      const events = readEvents(id);
      bus.hydrate(id, events);
      const started = bus.publish({
        sessionId: id,
        type: "session.started",
        source: "system",
        payload: { reason: "resume" },
      });
      persistEvent(started);
    },
  };
}
