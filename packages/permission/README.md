# @opentavi/permission

权限门。挂 Pi `beforeToolCall` 与 ACP `session/request_permission`。MCP elicitation（MRTR）不是本模块。

`createPermissionGate()` 是唯一实现（#34 收敛后删除了 `docs/design/permission-gate.mjs`）。默认 `confirm_risky`；MCP 写工具一律 high。支持 `remember` / `restore` / `getPending`。

**依赖方向：** → event-bus。被 runtime / acp-client / UI 调用。
