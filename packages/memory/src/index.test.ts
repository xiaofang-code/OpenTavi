import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createWorkspaceService } from "@opentavi/workspace";
import { createMemoryService, scrubMemoryText } from "./index.ts";

test("scrub hides key assignments", () => {
  assert.match(scrubMemoryText("api_key=sk-live"), /secret_hidden/);
});

test("append survives a new service and does not touch AGENTS.md", async () => {
  const home = mkdtempSync(join(tmpdir(), "opentavi-memory-"));
  const workspace = createWorkspaceService({ homeDir: home });
  const created = await workspace.create({ name: "Demo" });
  const mem = createMemoryService({ workspace });
  await mem.append(created.id, "prefers biome over prettier");
  await mem.append(created.id, "OPENAI_API_KEY=sk-secret");

  const again = createMemoryService({ workspace });
  const text = await again.read(created.id);
  assert.match(text, /prefers biome/);
  assert.match(text, /OPENAI_API_KEY=<secret_hidden>/);
  assert.equal(await workspace.agentsMd(created.id), null);
  const skill = await again.skillPath(created.id);
  assert.ok(skill.endsWith(join("memory")));
});
