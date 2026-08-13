export const PUSH_KIND = "opentavi.push";
export const PUSH_VERSION = 1;

export type PushCategory = "decision" | "error" | "completed";

export interface PushEnvelope {
  v: number;
  kind: string;
  category: PushCategory;
  sessionId: string;
  eventId: number;
  title: string;
  body: string;
  deepLink: string;
}

export interface PushItem {
  id: number;
  deviceId: string;
  createdAt: number;
  envelope: PushEnvelope;
}

const TRIGGERS: Record<string, PushCategory> = {
  "permission.requested": "decision",
  error: "error",
  "session.ended": "completed",
};

const COPY: Record<
  PushCategory,
  { title: string; body: string; focus: string }
> = {
  decision: {
    title: "OpenTavi needs a decision",
    body: "A session is waiting for permission.",
    focus: "permission",
  },
  error: {
    title: "OpenTavi ran into an error",
    body: "A session reported an error.",
    focus: "session",
  },
  completed: {
    title: "OpenTavi session finished",
    body: "A session has ended.",
    focus: "session",
  },
};

export function buildEnvelope(
  category: PushCategory,
  sessionId: string,
  eventId: number,
): PushEnvelope {
  const copy = COPY[category];
  return {
    v: PUSH_VERSION,
    kind: PUSH_KIND,
    category,
    sessionId,
    eventId,
    title: copy.title,
    body: copy.body,
    deepLink: `opentavi://session/${sessionId}?focus=${copy.focus}`,
  };
}

export function createPushPlanner() {
  const seen = new Set<string>();
  return {
    observe(event: {
      type?: string;
      eventId?: number;
      sessionId?: string;
    }): PushEnvelope | null {
      if (!event || typeof event !== "object") return null;
      const category = event.type ? TRIGGERS[event.type] : undefined;
      if (!category) return null;
      if (event.eventId == null || !event.sessionId) return null;
      const key = String(event.eventId);
      if (seen.has(key)) return null;
      seen.add(key);
      return buildEnvelope(category, event.sessionId, event.eventId);
    },
  };
}

export function createPushInbox() {
  const items: Array<PushItem & { acked: boolean }> = [];
  let nextId = 1;
  return {
    enqueue(deviceId: string, envelope: PushEnvelope): PushItem {
      const item = {
        id: nextId++,
        deviceId,
        createdAt: Date.now(),
        envelope,
        acked: false,
      };
      items.push(item);
      return {
        id: item.id,
        deviceId: item.deviceId,
        createdAt: item.createdAt,
        envelope: item.envelope,
      };
    },
    poll(deviceId: string, sinceId = 0) {
      const matched = items.filter(
        (item) =>
          item.deviceId === deviceId && !item.acked && item.id > sinceId,
      );
      const last = matched[matched.length - 1];
      return {
        items: matched.map(({ id, deviceId: did, createdAt, envelope }) => ({
          id,
          deviceId: did,
          createdAt,
          envelope,
        })),
        nextId: last ? last.id : sinceId,
      };
    },
    ack(deviceId: string, ids: number[]): number {
      const wanted = new Set(ids);
      let count = 0;
      for (const item of items) {
        if (item.deviceId === deviceId && wanted.has(item.id) && !item.acked) {
          item.acked = true;
          count += 1;
        }
      }
      return count;
    },
  };
}

export function fanOut(
  inbox: ReturnType<typeof createPushInbox>,
  devices: Array<{
    deviceId: string;
    revokedAt?: number | null;
    webPush?: { endpoint?: string };
  }>,
  envelope: PushEnvelope,
): Array<{ deviceId: string; transports: string[] }> {
  const deliveries: Array<{ deviceId: string; transports: string[] }> = [];
  for (const device of devices) {
    if (!device || device.revokedAt) continue;
    inbox.enqueue(device.deviceId, envelope);
    const transports = ["inbox"];
    if (device.webPush?.endpoint) transports.push("web-push");
    deliveries.push({ deviceId: device.deviceId, transports });
  }
  return deliveries;
}
