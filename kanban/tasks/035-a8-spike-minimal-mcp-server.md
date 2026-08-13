---
id: 35
title: A8 spike 可复现：minimal-mcp-server 依赖锁定
status: done
priority: medium
created: 2026-08-13T16:07:37.4825256+08:00
updated: 2026-08-13T16:28:09.5339485+08:00
started: 2026-08-13T16:26:34.8589087+08:00
completed: 2026-08-13T16:28:09.5444963+08:00
tags:
    - debt
    - mcp
class: standard
---

spikes/minimal-mcp-server/node_modules 不存在，从新 clone 无法复现 NOTES.md 里的结论。

NOTES.md 的内容是真实测出来的（MRTR 报文形状、Mcp-Method 强制头、ttlMs 挂在 list 结果根上而非每个 tool 上、stdio 下 console.log 会毁掉 JSON-RPC 通道），这些结论后续 McpHost 要反复对照，必须保证能重跑。

要做的（二选一并记录理由）：
- 纳入 npm workspaces，与主仓共用 lock
- 保持独立但提交 spikes/minimal-mcp-server/package-lock.json 并在 README 写明 npm ci 步骤

附带核对：spike 的 devDependencies 写的是 typescript ^7.0.2 与 @types/node ^26.2.0，安装时确认这两个版本真实可解析，若不可解析说明当时是手写而非实测装出来的，要订正。

验收：从干净 clone 执行两条命令能重跑 npm run smoke 并得到 NOTES.md 记录的同样输出

[[2026-08-13]] Thu 16:26
Claimed by grok-dev-1. Independent lockfile + README npm ci.

[[2026-08-13]] Thu 16:28
Done by grok-dev-1. Keep spike independent (TS 7 / MCP v2 must not pollute root lock). typescript@7.0.2 and @types/node@26.2.0 resolve. README: npm ci && npm run smoke. Verified clean node_modules + npm ci + smoke all checks passed.
