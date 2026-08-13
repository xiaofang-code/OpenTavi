import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { EventType, PublishInput, SessionId } from "@opentavi/event-bus";

export const BRIDGE_KIND = "opentavi.bridge";
export const BRIDGE_VERSION = 1;
const IV_LEN = 12;
const INJECTABLE = new Set(["message.user", "permission.resolved"]);

export interface SessionKey {
  kid: string;
  key: Uint8Array;
}

export interface BridgeEnvelope {
  v: number;
  kind: string;
  sessionId: SessionId;
  seq: number;
  kid: string;
  iv: string;
  tag: string;
  enc: string;
}

export interface DurableEvent {
  seq: number;
  id: string;
  ts: string;
  sessionId: SessionId;
  type: EventType;
  source: string;
  payload: unknown;
  causeSeq?: number;
}

export function isDurableType(type: string): boolean {
  return type !== "message.delta";
}

function aad(fields: {
  v: number;
  kind: string;
  sessionId: string;
  seq: number;
  kid: string;
}): Buffer {
  return Buffer.from(
    `${fields.v}|${fields.kind}|${fields.sessionId}|${fields.seq}|${fields.kid}`,
    "utf8",
  );
}

export function generateSessionKey(): SessionKey {
  return {
    kid: randomBytes(8).toString("base64url"),
    key: randomBytes(32),
  };
}

export function seal(keyring: SessionKey, event: DurableEvent): BridgeEnvelope {
  if (!event?.sessionId) throw new Error("event required");
  if (!isDurableType(event.type)) {
    throw new Error("refusing to seal non-durable event");
  }
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv("aes-256-gcm", keyring.key, iv);
  const header = {
    v: BRIDGE_VERSION,
    kind: BRIDGE_KIND,
    sessionId: event.sessionId,
    seq: event.seq,
    kid: keyring.kid,
  };
  cipher.setAAD(aad(header));
  const plaintext = Buffer.from(JSON.stringify(event), "utf8");
  const enc = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ...header,
    iv: iv.toString("base64url"),
    tag: tag.toString("base64url"),
    enc: enc.toString("base64url"),
  };
}

export function open(
  keyring: SessionKey,
  envelope: BridgeEnvelope,
): DurableEvent {
  if (
    !envelope ||
    envelope.kind !== BRIDGE_KIND ||
    envelope.v !== BRIDGE_VERSION
  ) {
    throw new Error("unsupported bridge envelope");
  }
  if (envelope.kid !== keyring.kid) throw new Error("unknown kid");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    keyring.key,
    Buffer.from(envelope.iv, "base64url"),
  );
  decipher.setAAD(aad(envelope));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(envelope.enc, "base64url")),
    decipher.final(),
  ]);
  return JSON.parse(plaintext.toString("utf8")) as DurableEvent;
}

export function inboundToPublish(
  sessionId: SessionId,
  intent: {
    intent: string;
    text?: string;
    decision?: string;
    requestId?: string;
    causeSeq?: number;
  },
): PublishInput {
  if (!intent || !INJECTABLE.has(intent.intent)) {
    throw new Error("inbound intent not allowed");
  }
  if (intent.intent === "message.user") {
    if (typeof intent.text !== "string") throw new Error("text required");
    return {
      sessionId,
      type: "message.user",
      source: "user",
      payload: { text: intent.text },
    };
  }
  const decision =
    intent.decision === "allow"
      ? "granted"
      : intent.decision === "deny"
        ? "denied"
        : null;
  if (!decision) throw new Error("decision must be allow or deny");
  return {
    sessionId,
    type: `permission.${decision}`,
    source: "user",
    causeSeq: intent.causeSeq,
    payload: { requestId: intent.requestId, decision: intent.decision },
  };
}
