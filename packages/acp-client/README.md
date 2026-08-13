# @opentavi/acp-client

ACP v1 Client：stdio 驱动外部编码 Agent。第一期不做 ACP Agent 出口，不解析 PTY。

- 官方 SDK `@agentclientprotocol/sdk`，`protocolVersion` 锁 **1**
- `session/update` → EventBus（与 RuntimeAdapter 同一套 message.* / tool.*）
- `session/request_permission` → PermissionGate（不得绕过）
- `session/new` 带 cwd + stdio MCP 配置

**依赖方向：** → event-bus、permission、workspace。
