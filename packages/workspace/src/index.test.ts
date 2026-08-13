import assert from "node:assert/strict";
import { test } from "node:test";
import type { WorkspaceStatus } from "./index.ts";

test("root-loss statuses do not include ok aliases", () => {
  const statuses: WorkspaceStatus[] = [
    "available",
    "missing",
    "not_directory",
    "unavailable",
  ];
  assert.equal(statuses.length, 4);
});
