import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  createMcpHost,
  customToolName,
  flattenToolResult,
  MCP_PROTOCOL,
  MCP_TRANSPORTS,
  selectTransport,
} from "./index.ts";

test("MCP is locked to 2026-07-28 with two transports", () => {
  assert.equal(MCP_PROTOCOL, "2026-07-28");
  assert.deepEqual([...MCP_TRANSPORTS], ["stdio", "streamable-http"]);
});

test("selects stdio vs streamable-http from config and names tools for the permission gate", () => {
  assert.equal(
    selectTransport({ name: "local", command: "node", args: ["s.js"] }),
    "stdio",
  );
  assert.equal(
    selectTransport({ name: "remote", url: "http://127.0.0.1:9/mcp" }),
    "streamable-http",
  );
  assert.equal(
    customToolName("github", "create_issue"),
    "mcp:github/create_issue",
  );
});

test("flattenToolResult prefers text content parts", () => {
  assert.equal(
    flattenToolResult({ content: [{ type: "text", text: "echo: ping" }] }),
    "echo: ping",
  );
});

test("stdio against the 2026-07-28 spike maps echo to a Pi customTool", async (t) => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const spike = path.resolve(here, "../../../spikes/minimal-mcp-server");
  const stdioEntry = path.join(spike, "src/stdio.ts");
  try {
    await access(path.join(spike, "node_modules"));
    await access(stdioEntry);
  } catch {
    t.skip("spike node_modules not installed");
    return;
  }

  const require = createRequire(path.join(spike, "package.json"));
  const tsxCli = require.resolve("tsx/cli");
  const host = createMcpHost({
    workspace: {
      async mcpConfig() {
        return [
          {
            name: "minimal",
            command: process.execPath,
            args: [tsxCli, stdioEntry],
          },
        ];
      },
    },
    elicit: async () => ({ action: "accept", content: { confirm: true } }),
  });

  try {
    const tools = await host.listTools("ws-1");
    const names = tools.map((tool) => tool.name);
    assert.ok(names.includes("mcp:minimal/echo"));
    assert.ok(names.includes("mcp:minimal/confirm-echo"));
    const echo = tools.find((tool) => tool.name === "mcp:minimal/echo");
    assert.ok(echo);
    const text = await echo.execute({ text: "ping" });
    assert.match(text, /echo: ping/);
    const confirm = tools.find(
      (tool) => tool.name === "mcp:minimal/confirm-echo",
    );
    assert.ok(confirm);
    const confirmed = await confirm.execute({ text: "secret-note" });
    assert.match(confirmed, /confirmed-echo: secret-note/);
  } finally {
    await host.close();
  }
});
