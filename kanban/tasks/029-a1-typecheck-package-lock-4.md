---
id: 29
title: A1 修复 typecheck：同步 package-lock 与 4 个编译错误
status: done
priority: critical
created: 2026-08-13T16:06:49.5771024+08:00
updated: 2026-08-13T16:16:06.9689676+08:00
started: 2026-08-13T16:14:01.21722+08:00
completed: 2026-08-13T16:16:06.9810528+08:00
tags:
    - fix
    - ci
    - blocker
class: standard
---

main 当前 npm run typecheck 退出码 2。四个错误：

1. packages/mcp-host/src/index.ts:4,5 — Cannot find module '@modelcontextprotocol/client'
   根因：依赖已声明在 packages/mcp-host/package.json，但根 package-lock.json 从未同步。node_modules/@modelcontextprotocol 目录不存在。
   已验证：npm install --dry-run 显示只需 add 15 个包（@modelcontextprotocol/client + core + eventsource 等）即可解决。
   重要：CI 用 npm ci，lock 与 package.json 不同步会直接拒绝安装，必须提交更新后的 package-lock.json。

2. packages/mcp-host/src/index.ts:89 — Parameter 'params' implicitly has an 'any' type（上条的连带，装上依赖后复查）

3. apps/pwa/src/index.ts:12 — TS5097 import 路径以 .ts 结尾但未开 allowImportingTsExtensions
   二选一：开启该编译选项，或去掉 ./controller.ts 的后缀。与其他 package 的写法保持一致。

验收：
- npm run typecheck 退出码 0
- npm run build 退出码 0，且 packages/daemon 与 apps/pwa 产出 dist/（此前因 tsc -b 在 mcp-host 断链而缺失）
- package-lock.json 已提交
- 删除 node_modules 后 npm ci 能干净安装

[[2026-08-13]] Thu 16:14
Claimed by grok-dev-1. Worktree: ../kanban-md-task-29.

[[2026-08-13]] Thu 16:16
Done by grok-dev-1. npm install synced lock (MCP SDK). PWA imports use .js. typecheck/build 0; npm ci after rm node_modules ok; daemon+pwa dist exist.
