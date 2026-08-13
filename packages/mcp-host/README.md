# @opentavi/mcp-host

MCP 2026-07-28 client（stdio + Streamable HTTP），映射为 Pi customTools。无 `Mcp-Session-Id`。参考 `spikes/minimal-mcp-server/`。

**依赖方向：** → workspace。被 runtime 使用。Pi 核心不知道本包。

`createMcpHost({ workspace, elicit })`:

- 从工作区 `mcp.json` 读 server：有 `command` 走 stdio，有 `url` 走 Streamable HTTP。
- Client **pin** `2026-07-28`（禁止默认 legacy `initialize`）。
- 工具名 `mcp:{server}/{tool}`，供权限门按 MCP 写工具分级。
- `execute` 调 `tools/call`；MRTR 走 SDK elicitation handler（不是 PermissionGate）。

