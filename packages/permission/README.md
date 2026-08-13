# @opentavi/permission

权限门。挂 Pi `beforeToolCall` 与 ACP `session/request_permission`。MCP elicitation（MRTR）不是本模块。

`createPermissionGate()` 已迁入（#17 设计）。默认 `confirm_risky`；MCP 写工具一律 high。

**依赖方向：** → event-bus。被 runtime / acp-client / UI 调用。
