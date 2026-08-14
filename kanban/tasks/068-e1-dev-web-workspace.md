---
id: 68
title: E1 修 dev:web 启动失败：workspace 包解析策略不统一
status: done
priority: critical
created: 2026-08-14T10:27:52.1271974+08:00
updated: 2026-08-14T10:43:36.4992333+08:00
started: 2026-08-14T10:32:02.6460644+08:00
completed: 2026-08-14T10:43:36.3219891+08:00
tags:
    - fix
    - blocker
    - workbench
class: standard
---

npm run dev:web 启动即崩，这个项目目前**跑不起来**。

## 实测

npm run dev:web
  failed to load config from apps/web/vite.config.ts
  Error [ERR_MODULE_NOT_FOUND]: Cannot find module
    packages/event-bus/src/bus.js
    imported from packages/event-bus/src/index.ts

## 根因

packages/event-bus/package.json 的 exports 指向 ./src/index.ts（TS 源码）。
src/index.ts 里按 NodeNext 约定写 export ... from ./bus.js。
但 packages/event-bus/src/ 下只有 bus.ts，没有 bus.js —— 编译产物在 dist/。

tsc 认这个写法，tsx 也认（会把 .js 解析回 .ts）。但 Vite 加载 vite.config.ts 走的是**原生 Node ESM**，它只找真实文件，于是崩。

所有 workspace 包都是同一种 exports 写法，不是 event-bus 单独的问题。

## 为什么 163 个测试全绿却没发现

测试跑在 tsx 下、typecheck 跑在 tsc 下，两家都能解析。没有任何一条检查真的启动过应用。这是 STATUS.md 里那条「测试可以绕过真实依赖」结构性风险的第四次应验（前三次：Pi 未安装、hooks 未装、阶段2/3 验收 FAIL）。

## 要做的

统一 workspace 包的解析策略，让 tsc / tsx / Vite 三家一致。候选方案，在卡里记录选了哪个及理由：

- A. exports 改成条件导出：development 走 src、default 走 dist/index.js，配合 tsc -b 产出
- B. 给 Vite 配 resolve.alias 或 resolve.conditions 把 @opentavi/* 指到 src
- C. 源码内部 import 去掉 .js 后缀，改 moduleResolution 为 bundler（会影响 Node 侧 host.ts 的运行方式，慎选）

约束：
- 不要为了让 Vite 跑起来而破坏 packages/daemon 等纯 Node 侧的运行（它们是真的要在 Node 里跑的）
- 不要引入构建顺序陷阱：dev 时改了 src 必须立刻生效，不能要求先手动 tsc

## 验收

npm run dev:web 真的起来，浏览器打开 127.0.0.1:5173 能出界面。
附实际启动输出与一张截图或 curl 结果。
npm run verify 仍全绿。

[[2026-08-14]] Fri 10:33
Claimed by grok-dev-1. Worktree: ../.opentavi-wt/68-dev-web-workspace. Choosing Vite-under-tsx (B variant): aliases do not apply to native Node config load; A needs tsc; C breaks Node daemon.

[[2026-08-14]] Fri 10:43
Chose Vite-under-tsx (B variant). A needs tsc; C breaks daemon; Vite alias does not apply to config load. apps/web/scripts/vite.mjs. curl GET / and /api/workspaces 200. Also registered ADR-005 in docs/README.md so docs:check could pass.
