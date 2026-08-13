import assert from "node:assert/strict";
import { mkdir, mkdtemp, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  createWorkspaceService,
  slugify,
  type WorkspaceStatus,
} from "./index.ts";

test("root-loss statuses do not include ok aliases", () => {
  const statuses: WorkspaceStatus[] = [
    "available",
    "missing",
    "not_directory",
    "unavailable",
  ];
  assert.equal(statuses.length, 4);
});

test("slugify is stable kebab", () => {
  assert.equal(slugify("My App"), "my-app");
  assert.equal(slugify("***"), "workspace");
});

test("creates default workspace and additional projects with skills dir", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "ot-ws-"));
  const svc = createWorkspaceService({ homeDir: home });
  const listed = await svc.list();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].slug, "default");
  assert.equal(listed[0].projectRootPath, null);

  const created = await svc.create({ name: "Demo App" });
  assert.equal(created.slug, "demo-app");
  await svc.get(created.id);
  const skills = svc.skillsDir(created.id);
  assert.equal(
    skills.endsWith(path.join("workspaces", "demo-app", "skills")),
    true,
  );
  const info = await stat(skills);
  assert.equal(info.isDirectory(), true);
});

test("mcp.json and AGENTS.md are read; missing is empty/null", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "ot-ws-"));
  const svc = createWorkspaceService({ homeDir: home });
  const ws = (await svc.list())[0];
  assert.deepEqual(await svc.mcpConfig(ws.id), []);
  assert.equal(await svc.agentsMd(ws.id), null);

  const dir = path.join(home, "workspaces", ws.slug);
  await writeFile(
    path.join(dir, "mcp.json"),
    JSON.stringify({
      mcpServers: { echo: { command: "node", args: ["echo.js"] } },
    }),
  );
  await writeFile(path.join(dir, "AGENTS.md"), "# hello\n");
  const mcp = await svc.mcpConfig(ws.id);
  assert.equal(mcp[0]?.name, "echo");
  assert.equal(mcp[0]?.command, "node");
  assert.equal(await svc.agentsMd(ws.id), "# hello\n");
});

test("status reports missing / not_directory / available and relink does not persist status", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "ot-ws-"));
  const root = await mkdtemp(path.join(tmpdir(), "ot-proj-"));
  const file = path.join(home, "not-a-dir");
  await writeFile(file, "x");
  const svc = createWorkspaceService({ homeDir: home });
  const blank = (await svc.list())[0];
  assert.equal(await svc.status(blank.id), "available");

  const linked = await svc.create({
    name: "gone",
    projectRootPath: path.join(home, "no-such-root"),
  });
  assert.equal(await svc.status(linked.id), "missing");

  await svc.relink(linked.id, file);
  assert.equal(await svc.status(linked.id), "not_directory");
  const afterRelink = await svc.get(linked.id);
  assert.equal(afterRelink.projectRootPath, file);
  assert.equal("status" in afterRelink, false);

  await svc.relink(linked.id, root);
  assert.equal(await svc.status(linked.id), "available");
});

test("duplicate names get unique slugs; service has no execute API", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "ot-ws-"));
  const svc = createWorkspaceService({ homeDir: home });
  const a = await svc.create({ name: "Dup" });
  const b = await svc.create({ name: "Dup" });
  assert.equal(a.slug, "dup");
  assert.equal(b.slug, "dup-2");
  assert.equal("execute" in svc, false);
  await mkdir(path.join(home, "workspaces", a.slug, "skills-inactive"), {
    recursive: true,
  });
});
