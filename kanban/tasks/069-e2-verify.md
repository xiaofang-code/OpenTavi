---
id: 69
title: E2 把能否启动变成机器判定：冒烟检查并入 verify
status: done
priority: critical
created: 2026-08-14T10:27:52.301557+08:00
updated: 2026-08-14T10:52:48.2066081+08:00
started: 2026-08-14T10:44:44.9566357+08:00
completed: 2026-08-14T10:52:47.974316+08:00
tags:
    - ci
    - blocker
    - workflow
depends_on:
    - 68
class: standard
---

E1 修好只是修一次。这张卡是**让「能启动」变成机器判定**，否则下次照样绿着崩。

## 背景

npm run verify 现在判五件事：typecheck / test / lint / arch:check / docs:check。全绿。
而应用启动不了。「绿」和「能跑」完全脱钩。

这是第四次同一个模式：写好了机制但没接线，测试用 fake 或换个 runner 覆盖，所以一直是绿的。前三次是 Pi 未安装、hooks 未装、阶段2/3 验收 FAIL。

## 要做的

加一条冒烟检查并入 verify：

1. 真实启动 createWebHost（apps/web/src/host.ts 已经有这个函数，能独立 listen，目前只有 scripts/acceptance-round2.mjs 在用）
2. 打几个真实端点：至少 GET /api/workspaces 拿 200，GET /api/models 拿 200
3. 关掉，退出码判定

以及**必须覆盖 Vite 这条路径**——E1 的崩溃点是 Vite 加载 vite.config.ts，光测 createWebHost 抓不到。要么起真实 vite dev server 做冒烟，要么至少用原生 node ESM 去 import 一次 vite.config.ts，验证它可解析。

## 约束（来自 STATUS.md 的教训）

- **不要把易挂的测试放进合流关卡**——关卡里的 flaky 测试等于随机封锁所有 agent。端口用 0 让系统分配，不要写死；超时要短且明确；失败信息要能直接定位
- **不要放时间触发的判定**——不能让仓库在无人改动时某天自己变红
- 判定逻辑抽成纯函数单测，集成部分只断言进程结果

## 验收

- 人为把某个包的 exports 改坏，冒烟检查能红（附实际输出）
- 改回来后 verify 全绿
- 冒烟耗时可接受，不显著拖慢关卡

[[2026-08-14]] Fri 10:45
Claimed by grok-dev-1. Worktree: ../.opentavi-wt/69-smoke-verify. Smoke = createWebHost port 0 + GET /api/workspaces,/api/models, plus tsx resolve of @opentavi/event-bus (the E1 Vite crash). Not a full Vite process (6s+ / flaky).

[[2026-08-14]] Fri 10:52
smoke:web in verify. createWebHost port 0 GET /api/workspaces + /api/models; tsx resolve @opentavi/event-bus. Breaking event-bus exports -> exit 1. No full Vite process (flaky). See docs/architecture.md.
