# 扩展指南：新能力往哪挂

实现：`packages/runtime` 的 `createExtensionsDirs` + `createPiSessionFactory({ additionalExtensionPaths })`。  
Pi 文档：`export default function (pi: ExtensionAPI)`。

工作区启用约定（与 Skills 同构）：

```
~/.opentavi/workspaces/{slug}/
  skills/                 # 目录 = 启用的 Skill
  skills-inactive/
  extensions/*.ts         # 文件 = 启用的 Extension
  extensions-inactive/
```

`noExtensions: true` 仍然打开，这样**不会**加载 `~/.pi/agent/extensions`。只加载工作区 `extensions/`。

## 先问这四个（建设手册 §4）

| 问 | 选 | 不要用它做 |
|---|---|---|
| 只是告诉模型按什么流程做？ | **Skill**（`SKILL.md`） | 改代码行为 |
| 要碰到外部系统？ | **MCP**（2026-07-28） | 改 Agent 循环 |
| 换一家模型 / 兼容端点？ | **pi-ai Provider** | 新抽象层 |
| 人在另一台设备上看 / 批？ | **EventBus + Daemon** | 改循环 |

## 第五问：必须进进程改 Runtime？

才用 **Pi TypeScript Extension**：

- `pi.registerTool`：加工具（**仍走 PermissionGate / beforeToolCall**）
- `pi.on("tool_call")`：拦工具（可 `{ block }`；不要用来绕过权限门）
- `transformContext` / 注入上下文

禁止：扩展 import UI；扩展里直接执行危险副作用而不注册成 tool。

## 不要用 Extension 做的

- 远程遥控、配对、推送（控制面）
- 包第三方 TUI / PTY
- 自研 Agent 循环

## 最小示例

`examples/extensions/ping.ts` 注册 `opentavi_ping`。复制进工作区 `extensions/` 即启用。
