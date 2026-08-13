---
id: 37
title: A7 bridge pairing push 从原型提升为正式 package
status: done
priority: high
created: 2026-08-13T16:08:12.7650138+08:00
updated: 2026-08-13T16:26:57.8314009+08:00
started: 2026-08-13T16:24:16.9418957+08:00
completed: 2026-08-13T16:26:57.8404755+08:00
tags:
    - refactor
    - phase-3
    - remote
depends_on:
    - 34
class: standard
---

阶段 3 有三张卡（#25 配对 / #26 Bridge / #28 推送）标记 done，但产出物全在 docs/design/*.mjs，没有 package。只有 #24 Daemon 是真实 package。

更严重：根 package.json 的 test glob 是
  tsx --test packages/*/src/*.test.ts apps/*/src/*.test.ts
这 5 个文件从来没在 CI 里跑过一次：
  docs/design/bridge-envelope.test.mjs
  docs/design/pairing-token.test.mjs
  docs/design/push.test.mjs
  docs/design/event-bus.test.mjs
  docs/design/permission-gate.test.mjs

要做的：
- 按 ADR-002 §阶段3 表建 packages/pairing、packages/bridge、packages/push（或合并为 packages/remote，在卡里记录理由）
- 把 .mjs 原型的逻辑迁入，测试改写为 TS 并落在 packages/*/src/*.test.ts
- 依赖方向遵守 ADR-002：Bridge → Daemon，不碰工具执行；PWA → Bridge，只讲 EventBus 事件不讲 Pi/ACP
- 保留 docs/design/*.md 作为设计说明（见 A6）

验收：npm test 覆盖这三个模块；npm run typecheck 通过；docs/design 下不再有游离的可执行实现

[[2026-08-13]] Thu 16:24
Claimed by grok-dev-2. Worktree: ../kanban-md-task-37. Three packages (pairing/bridge/push) per ADR-002, not a merged remote package.

[[2026-08-13]] Thu 16:26
Done by grok-dev-2. packages/pairing, packages/bridge, packages/push (not merged remote). Tests 13/13. docs/design now md-only. Merged task/37-remote-packages.
