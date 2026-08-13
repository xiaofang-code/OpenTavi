export type EventSource = "user" | "agent" | "environment" | "system";

export type EventType =
  | "session.started"
  | "session.ended"
  | "message.user"
  | "message.agent"
  | "message.delta"
  | "tool.started"
  | "tool.updated"
  | "tool.completed"
  | "tool.failed"
  | "permission.requested"
  | "permission.granted"
  | "permission.denied"
  | "permission.timed_out"
  | "session.cancel"
  | "error";

export type SessionId = string;

export interface BusEvent {
  seq: number;
  id: string;
  ts: string;
  sessionId: SessionId;
  type: EventType;
  source: EventSource;
  causeSeq?: number;
  payload: unknown;
}

export type PublishInput = Omit<BusEvent, "seq" | "id" | "ts"> &
  Partial<Pick<BusEvent, "id">>;

export interface EventBus {
  publish(event: PublishInput): BusEvent;
  subscribe(
    sessionId: SessionId,
    fromSeq: number,
    cb: (event: BusEvent) => void,
  ): () => void;
  get(sessionId: SessionId, seq: number): BusEvent | undefined;
}

const TYPE_SET = new Set<EventType>([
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

export function isDurable(type: EventType): boolean {
  return type !== "message.delta";
}

export function isEnvelope(value: unknown): boolean {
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

function newId(): string {
  return globalThis.crypto.randomUUID();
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
    return log[log.length - 1].seq;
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
    publish(input) {
      if (!input || typeof input !== "object")
        throw new Error("event required");
      if (!input.sessionId) throw new Error("sessionId required");
      if (!TYPE_SET.has(input.type)) {
        throw new Error(`unknown event type: ${input.type}`);
      }
      if (!SOURCES.has(input.source)) {
        throw new Error(`unknown event source: ${input.source}`);
      }

      const event: BusEvent = {
        seq: isDurable(input.type)
          ? lastSeq(input.sessionId) + 1
          : lastSeq(input.sessionId),
        id: input.id ?? newId(),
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
  };
}
