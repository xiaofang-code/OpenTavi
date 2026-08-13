import type { BusEvent, EventBus, SessionId } from "@opentavi/event-bus";

export interface SessionSummary {
  id: SessionId;
  title: string;
  status: "running" | "waiting" | "ended";
}

export interface ChatLine {
  seq: number;
  role: "user" | "agent";
  text: string;
}

export interface PendingPermission {
  seq: number;
  requestId?: string;
  toolName?: string;
  risk?: string;
}

export interface RemotePort {
  listSessions(): SessionSummary[];
  subscribe(
    sessionId: SessionId,
    fromSeq: number,
    cb: (event: BusEvent) => void,
  ): () => void;
  publish(event: Parameters<EventBus["publish"]>[0]): BusEvent;
}

function textOf(event: BusEvent): string {
  const payload = event.payload;
  if (payload && typeof payload === "object" && "text" in payload) {
    return String((payload as { text: unknown }).text);
  }
  return "";
}

function isTerminalPermission(event: BusEvent): boolean {
  return (
    event.type === "permission.granted" ||
    event.type === "permission.denied" ||
    event.type === "permission.timed_out"
  );
}

export function deriveStatus(events: BusEvent[]): SessionSummary["status"] {
  if (events.some((e) => e.type === "session.ended")) return "ended";
  const requested = [...events]
    .reverse()
    .find((e) => e.type === "permission.requested");
  if (requested) {
    const settled = events.some(
      (e) => isTerminalPermission(e) && e.causeSeq === requested.seq,
    );
    if (!settled) return "waiting";
  }
  return "running";
}

export function createRemoteController(port: RemotePort) {
  let sessionId: SessionId | null = null;
  let events: BusEvent[] = [];
  let stop: (() => void) | undefined;

  function pending(): PendingPermission | null {
    const requested = [...events]
      .reverse()
      .find((e) => e.type === "permission.requested");
    if (!requested) return null;
    if (
      events.some(
        (e) => isTerminalPermission(e) && e.causeSeq === requested.seq,
      )
    ) {
      return null;
    }
    const payload =
      requested.payload && typeof requested.payload === "object"
        ? (requested.payload as Record<string, unknown>)
        : {};
    return {
      seq: requested.seq,
      requestId:
        typeof payload.requestId === "string" ? payload.requestId : undefined,
      toolName:
        typeof payload.toolName === "string" ? payload.toolName : undefined,
      risk: typeof payload.risk === "string" ? payload.risk : undefined,
    };
  }

  return {
    list(): SessionSummary[] {
      return port
        .listSessions()
        .map((session) =>
          session.id === sessionId
            ? { ...session, status: deriveStatus(events) }
            : session,
        );
    },

    open(id: SessionId, fromSeq = 0) {
      stop?.();
      sessionId = id;
      events = [];
      stop = port.subscribe(id, fromSeq, (event) => {
        events.push(event);
      });
    },

    messages(): ChatLine[] {
      return events
        .filter((e) => e.type === "message.user" || e.type === "message.agent")
        .map((e) => ({
          seq: e.seq,
          role: e.type === "message.user" ? "user" : "agent",
          text: textOf(e),
        }));
    },

    pendingPermission: pending,

    send(text: string) {
      if (!sessionId) throw new Error("no session open");
      const trimmed = text.trim();
      if (!trimmed) return;
      port.publish({
        sessionId,
        type: "message.user",
        source: "user",
        payload: { text: trimmed },
      });
    },

    resolve(decision: "allow" | "deny") {
      if (!sessionId) throw new Error("no session open");
      const req = pending();
      if (!req) return;
      port.publish({
        sessionId,
        type: decision === "allow" ? "permission.granted" : "permission.denied",
        source: "user",
        causeSeq: req.seq,
        payload: { requestId: req.requestId, decision },
      });
    },

    close() {
      stop?.();
      stop = undefined;
      sessionId = null;
      events = [];
    },
  };
}

/** In-process port for unit tests. Production uses createHttpRemotePort. */
export function createInProcessPort(
  bus: EventBus,
  sessions: SessionSummary[],
): RemotePort {
  return {
    listSessions: () => sessions.map((s) => ({ ...s })),
    subscribe: (sessionId, fromSeq, cb) =>
      bus.subscribe(sessionId, fromSeq, cb),
    publish: (event) => bus.publish(event),
  };
}

export function createHttpRemotePort(input: {
  baseUrl: string;
  key: { kid: string; key: Uint8Array };
  fetch?: typeof fetch;
}): RemotePort & { ready: Promise<void> } {
  const fetchImpl = input.fetch ?? fetch;
  let cached: SessionSummary[] = [];
  const timers = new Set<ReturnType<typeof setInterval>>();

  async function refreshList() {
    const res = await fetchImpl(`${input.baseUrl}/list`);
    const body = (await res.json()) as {
      sessions?: Array<{ id: string; workspaceId?: string }>;
    };
    cached = (body.sessions ?? []).map((s) => ({
      id: s.id,
      title: s.workspaceId ?? s.id,
      status: "running" as const,
    }));
  }

  const ready = refreshList().catch(() => undefined);

  return {
    ready,
    listSessions: () => cached,
    subscribe(sessionId, fromSeq, cb) {
      let cursor = fromSeq;
      const tick = async () => {
        await refreshList();
        const res = await fetchImpl(
          `${input.baseUrl}/events?sessionId=${sessionId}&fromSeq=${cursor}`,
        );
        const body = (await res.json()) as { envelopes?: unknown[] };
        const { open } = await import("@opentavi/bridge");
        for (const raw of body.envelopes ?? []) {
          const event = open(input.key, raw as Parameters<typeof open>[1]);
          cursor = event.seq;
          cb(event as BusEvent);
        }
      };
      void tick();
      const timer = setInterval(() => void tick(), 80);
      timers.add(timer);
      return () => {
        clearInterval(timer);
        timers.delete(timer);
      };
    },
    publish(event) {
      void (async () => {
        const { seal } = await import("@opentavi/bridge");
        const envelope = seal(input.key, {
          seq: event.causeSeq ?? 0,
          id: "pwa",
          ts: new Date().toISOString(),
          sessionId: event.sessionId,
          type: event.type,
          source: event.source,
          payload: event.payload,
          causeSeq: event.causeSeq,
        });
        await fetchImpl(`${input.baseUrl}/inject`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(envelope),
        });
      })();
      return {
        seq: 0,
        id: "pending",
        ts: new Date().toISOString(),
        ...event,
      };
    },
  };
}
