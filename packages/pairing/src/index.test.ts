import assert from "node:assert/strict";
import { test } from "node:test";
import {
  consumePairingToken,
  issuePairingToken,
  parseQrPayload,
} from "./index.ts";

const base = {
  tokenId: "11111111-1111-1111-1111-111111111111",
  machineId: "22222222-2222-2222-2222-222222222222",
  machinePk: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  now: 1_780_000_000,
};

test("valid token binds once and rejects reuse", () => {
  const { record, qr } = issuePairingToken(base);
  const store = { [record.tokenId]: record };
  const first = consumePairingToken(store, qr, base.now + 10);
  assert.equal(first.ok, true);
  const second = consumePairingToken(store, qr, base.now + 11);
  assert.equal(second.ok, false);
});

test("expired token is rejected and marked expired", () => {
  const { record, qr } = issuePairingToken({ ...base, ttlSec: 30 });
  const store = { [record.tokenId]: record };
  const result = consumePairingToken(store, qr, base.now + 31);
  assert.equal(result.ok, false);
  assert.equal(store[record.tokenId]?.state, "expired");
});

test("wrong token hash is rejected without consuming", () => {
  const { record, qr } = issuePairingToken(base);
  const store = { [record.tokenId]: { ...record } };
  const result = consumePairingToken(
    store,
    { ...qr, token: "not-the-token" },
    base.now + 1,
  );
  assert.equal(result.ok, false);
  assert.equal(store[record.tokenId]?.state, "issued");
});

test("QR must declare kind and v=1", () => {
  assert.throws(
    () => parseQrPayload({ v: 2, kind: "opentavi.pair" } as never),
    /unsupported/,
  );
  assert.throws(
    () => parseQrPayload({ v: 1, kind: "other" } as never),
    /unsupported/,
  );
});
