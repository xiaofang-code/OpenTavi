# @opentavi/workspace

工作区服务：项目根、Skills 目录、MCP 配置、`AGENTS.md`。不执行工具。根丢失只报告状态。

**依赖方向：** 无出站。被 session / runtime / mcp-host / acp-client / UI 使用。

布局（学 Proma，根在 `~/.opentavi` 或注入的 `homeDir`）：

```
workspaces.json                         # 索引：id / name / slug / projectRootPath
workspaces/{slug}/
  AGENTS.md
  mcp.json
  skills/                               # 启用 = 在这个目录
  skills-inactive/
  extensions/*.ts                       # 启用的 Pi Extension
  extensions-inactive/
```

`createWorkspaceService({ homeDir })` 实现 ADR-002 `WorkspaceService`。`status()` 只读，不写回索引。默认工作区 `slug=default` 在空索引时自动创建。
