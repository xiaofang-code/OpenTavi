import { randomUUID } from "node:crypto";
import {
  type BusEvent,
  type EventBus,
  type EventSource,
  type EventType,
  isDurable,
  type PublishInput,
  type SessionId,
} from "./types.js";

const EVENT_TYPES = new Set<EventType>([
  "session.started",
  "session.ended",
  "message.user",
  "message.agent",
  "message.delta",
  "tool.started",
  "tool.updated",
  "tool.completed",
  "tool.failed",
  "permission.requested",
  "permission.granted",
  "permission.denied",
  "permission.timed_out",
  "session.cancel",
  "error",
]);

const SOURCES = new Set<EventSource>([
  "user",
  "agent",
  "environment",
  "system",
]);

const SECRET_KEYS = new Set([
  "token",
  "apikey",
  "api_key",
  "password",
  "secret",
  "authorization",
  "privatekey",
  "private_key",
  "accesskey",
  "access_key",
]);

export function isEnvelope(
  value: unknown,
): value is { enc: string; kid: string } {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    typeof (value as { enc?: unknown }).enc === "string" &&
    typeof (value as { kid?: unknown }).kid === "string"
  );
}

export function redactPayload(value: unknown): unknown {
  if (isEnvelope(value)) return value;
  if (Array.isArray(value)) return value.map(redactPayload);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      out[key] = SECRET_KEYS.has(key.toLowerCase())
        ? "<secret_hidden>"
        : redactPayload(child);
    }
    return out;
  }
  return value;
}

export function createEventBus(): EventBus {
  const logs = new Map<SessionId, BusEvent[]>();
  const listeners = new Map<SessionId, Set<(event: BusEvent) => void>>();

  function logOf(sessionId: SessionId): BusEvent[] {
    let log = logs.get(sessionId);
    if (!log) {
      log = [];
      logs.set(sessionId, log);
    }
    return log;
  }

  function lastSeq(sessionId: SessionId): number {
    const log = logs.get(sessionId);
    if (!log || log.length === 0) return 0;
    return log[log.length - 1]?.seq ?? 0;
  }

  function emit(sessionId: SessionId, event: BusEvent): void {
    const set = listeners.get(sessionId);
    if (!set) return;
    for (const cb of set) {
      try {
        cb(event);
      } catch {
        // one subscriber must not break the bus
      }
    }
  }

  return {
    publish(input: PublishInput): BusEvent {
      if (!input.sessionId) throw new Error("sessionId required");
      if (!EVENT_TYPES.has(input.type)) {
        throw new Error(`unknown event type: ${input.type}`);
      }
      if (!SOURCES.has(input.source)) {
        throw new Error(`unknown event source: ${input.source}`);
      }
      if ("seq" in input && input.seq != null) {
        throw new Error("seq is assigned by the bus");
      }

      const event: BusEvent = {
        seq: isDurable(input.type)
          ? lastSeq(input.sessionId) + 1
          : lastSeq(input.sessionId),
        id: input.id ?? randomUUID(),
        ts: new Date().toISOString(),
        sessionId: input.sessionId,
        type: input.type,
        source: input.source,
        payload: redactPayload(input.payload),
      };
      if (input.causeSeq != null) event.causeSeq = input.causeSeq;

      if (isDurable(input.type)) logOf(input.sessionId).push(event);
      emit(input.sessionId, event);
      return event;
    },

    subscribe(sessionId, fromSeq, cb) {
      const cursor = fromSeq < 0 ? 0 : fromSeq;
      for (const event of logOf(sessionId)) {
        if (event.seq > cursor) cb(event);
      }
      let set = listeners.get(sessionId);
      if (!set) {
        set = new Set();
        listeners.set(sessionId, set);
      }
      set.add(cb);
      return () => {
        set.delete(cb);
        if (set.size === 0) listeners.delete(sessionId);
      };
    },

    get(sessionId, seq) {
      return logOf(sessionId).find((event) => event.seq === seq);
    },

    hydrate(sessionId, events) {
      const durable = events
        .filter(
          (event) => event.sessionId === sessionId && isDurable(event.type),
        )
        .slice()
        .sort((a, b) => a.seq - b.seq);
      logs.set(sessionId, durable);
    },
  };
}
