# @opentavi/runtime

Pi `createAgentSession` 适配器 + Skills 目录约定。禁止自研循环、禁止 spawn `pi` CLI。

`createRuntimeAdapter({ bus, gate, createSession })`：
- `beforeToolCall` → `PermissionGate.request`；`deny` 则拦截
- Pi 事件名投影到 EventBus（`tool_execution_*` / `text_delta` / …）
- `loadCreateAgentSession()` 动态加载 `@earendil-works/pi-coding-agent`

**依赖方向：** → event-bus、permission、workspace、session。
