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
  /** Load durable events after restart. Does not emit to live subscribers. */
  hydrate(sessionId: SessionId, events: BusEvent[]): void;
}

/** Durable types only. `message.delta` is UX and must not be persisted. */
export function isDurable(type: EventType): boolean {
  return type !== "message.delta";
}
