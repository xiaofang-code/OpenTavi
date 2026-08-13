import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const PAIR_KIND = "opentavi.pair";
export const PAIR_VERSION = 1;
const DEFAULT_TTL_SEC = 120;
const MAX_TTL_SEC = 600;

export type TokenState = "issued" | "consumed" | "expired" | "revoked";

export interface PairingRecord {
  tokenId: string;
  tokenHash: string;
  machineId: string;
  machinePk: string;
  issuedAt: number;
  expiresAt: number;
  state: TokenState;
}

export interface PairingQr {
  v: number;
  kind: string;
  token: string;
  tokenId: string;
  machineId: string;
  machinePk: string;
  issuedAt: number;
  expiresAt: number;
  relayHint: string;
  daemonHint: string;
}

export function sha256Base64Url(value: string): string {
  return createHash("sha256").update(value).digest("base64url");
}

export function issuePairingToken(input: {
  tokenId: string;
  machineId: string;
  machinePk: string;
  ttlSec?: number;
  now?: number;
  relayHint?: string;
  daemonHint?: string;
}): { record: PairingRecord; qr: PairingQr } {
  const ttlSec = input.ttlSec ?? DEFAULT_TTL_SEC;
  if (ttlSec <= 0 || ttlSec > MAX_TTL_SEC) {
    throw new Error(`ttlSec must be 1..${MAX_TTL_SEC}`);
  }
  const now = input.now ?? Math.floor(Date.now() / 1000);
  const token = randomBytes(32).toString("base64url");
  const record: PairingRecord = {
    tokenId: input.tokenId,
    tokenHash: sha256Base64Url(token),
    machineId: input.machineId,
    machinePk: input.machinePk,
    issuedAt: now,
    expiresAt: now + ttlSec,
    state: "issued",
  };
  const qr: PairingQr = {
    v: PAIR_VERSION,
    kind: PAIR_KIND,
    token,
    tokenId: record.tokenId,
    machineId: record.machineId,
    machinePk: record.machinePk,
    issuedAt: record.issuedAt,
    expiresAt: record.expiresAt,
    relayHint: input.relayHint ?? "",
    daemonHint: input.daemonHint ?? "",
  };
  return { record, qr };
}

export function parseQrPayload(raw: string | PairingQr): PairingQr {
  const data = (typeof raw === "string" ? JSON.parse(raw) : raw) as PairingQr;
  if (data.kind !== PAIR_KIND || data.v !== PAIR_VERSION) {
    throw new Error("unsupported pairing payload");
  }
  if (!data.token || !data.tokenId || !data.machineId || !data.machinePk) {
    throw new Error("incomplete pairing payload");
  }
  return data;
}

export function consumePairingToken(
  store: Record<string, PairingRecord>,
  qr: string | PairingQr,
  now = Math.floor(Date.now() / 1000),
):
  | { ok: true; machineId: string; deviceBindable: true }
  | { ok: false; reason: "unknown" } {
  const payload = parseQrPayload(qr);
  const record = store[payload.tokenId];
  if (!record) return { ok: false, reason: "unknown" };
  if (record.state !== "issued") return { ok: false, reason: "unknown" };
  if (now >= record.expiresAt) {
    record.state = "expired";
    return { ok: false, reason: "unknown" };
  }
  const actual = Buffer.from(sha256Base64Url(payload.token));
  const expected = Buffer.from(record.tokenHash);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return { ok: false, reason: "unknown" };
  }
  if (payload.machineId !== record.machineId)
    return { ok: false, reason: "unknown" };
  record.state = "consumed";
  return { ok: true, machineId: record.machineId, deviceBindable: true };
}
