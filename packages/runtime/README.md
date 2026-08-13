# @opentavi/runtime

Pi `createAgentSession` 适配器 + Skills 目录约定。禁止自研循环、禁止 spawn `pi` CLI。

`createRuntimeAdapter({ bus, gate, createSession })`：
- `beforeToolCall` → `PermissionGate.request`；`deny` 则拦截
- 事件名按 **pi-agent-core 0.84.1** `AgentEvent` 投影：`message_update`（内层 `text_delta`）、`tool_execution_*`。没有顶层 `text_delta` / `tool_error`
- `createPiSessionFactory()` / `loadCreateAgentSession()` 用官方 `@earendil-works/pi-coding-agent`（硬依赖，不是 optional peer）
- 工作区 `extensions/*.ts` 经 `additionalExtensionPaths` 加载（`noExtensions: true` 避免 `~/.pi`）。扩展工具仍走 PermissionGate。见 `docs/extension-guide.md`。

**依赖方向：** → event-bus、permission、workspace、session、Pi SDK。
禁止 spawn `pi` CLI。