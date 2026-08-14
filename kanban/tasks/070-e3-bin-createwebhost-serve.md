---
id: 70
title: E3 独立进程入口：bin 启动 createWebHost 并 serve 前端产物
status: done
priority: high
created: 2026-08-14T10:28:31.1385508+08:00
updated: 2026-08-14T11:03:28.1573666+08:00
started: 2026-08-14T10:52:55.3496246+08:00
completed: 2026-08-14T11:03:27.9811954+08:00
tags:
    - workbench
    - packaging
depends_on:
    - 68
class: standard
---

让 OpenTavi 能作为独立进程跑起来，不再只活在 vite dev 里。

## 现状

- 后端 host.ts 挂在 Vite 的 configureServer 里，是 **dev-only 中间件**
- vite build 产出纯静态包，**没有后端**，装上也不能用
- 全仓库**没有任何 bin 入口**
- host.ts 里已有 createWebHost()，能独立 listen 并返回 url —— 但只有 scripts/acceptance-round2.mjs 调用它，没有面向用户的入口

## 要做的

1. 加一个 bin 入口（例如 opentavi），启动流程：createWebHost → 打印 url → 可选自动开浏览器
2. 前端产物用 vite build 打包，由 createWebHost 作为静态资源一起 serve（现在只 serve /api/*，见 host.ts:136 的 startsWith(/api/) 早退）
3. 处理端口：默认固定端口 + 被占用时的行为要明确
4. 优雅退出：Ctrl+C 要能关掉 host 和 Pi 会话
5. README 写清楚普通用户怎么启动（现在 README 只有开发命令）

## 这不是为 Electron 白做的工

E5 的 Electron 主进程就是 Node，它启动的正是同一个 createWebHost，然后 BrowserWindow 加载它。所以本卡是 E5 的地基，不是替代品。先把「独立进程能跑」立住，Electron 只是换一个壳去加载它。

## 约束

- 不引入 Electron（那是 E4/E5 的事，且需要 ADR 先推翻 ADR-001 的 UI 条款）
- 保持 ADR-002 的依赖方向：UI 只调 Session / Workspace / EventBus / PermissionGate

## 验收

从干净 clone：npm install → npm run build → 一条命令启动 → 浏览器能用（建会话、发消息、看到权限请求）。
附实际操作记录。

[[2026-08-14]] Fri 10:53
Claimed by grok-dev-1. Worktree: ../.opentavi-wt/70-bin-createwebhost. Plan: createWebHost serves vite dist; bin opentavi on port 8787; EADDRINUSE exits 1; SIGINT closes.

[[2026-08-14]] Fri 11:03
opentavi bin + npm start. createWebHost serves apps/web/ui (Vite outDir, not tsc dist). Default 8787, EADDRINUSE exits, Ctrl+C closes. GET / and /api/workspaces 200. See README and docs/architecture.md.
