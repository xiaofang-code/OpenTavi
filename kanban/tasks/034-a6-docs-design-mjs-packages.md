---
id: 34
title: A6 双实现收敛：docs/design mjs 与 packages 定唯一真相源
status: done
priority: high
created: 2026-08-13T16:07:37.3341298+08:00
updated: 2026-08-13T16:24:14.9690427+08:00
started: 2026-08-13T16:21:58.8302216+08:00
completed: 2026-08-13T16:24:14.9802571+08:00
tags:
    - refactor
    - debt
class: standard
---

同一个概念现在有两份代码：

- docs/design/event-bus.mjs (3.9KB) + event-bus.test.mjs  ←→  packages/event-bus/src/ (bus.ts + types.ts)
- docs/design/permission-gate.mjs (6.9KB) + permission-gate.test.mjs  ←→  packages/permission/src/gate.ts

谁是真相不明。设计阶段的 .mjs 原型在 #16/#17 完成后没有退场。

要做的：
- 确定 packages/* 为唯一实现真相源
- docs/design/*.md 保留为设计说明（有价值，写得不错），但 .mjs 实现与 .test.mjs 要么删除，要么明确标注为「规格可执行示例」并纳入 CI（见 A7）
- 核对两份实现的语义是否已经漂移——若 .mjs 里有 packages 没实现的行为，先补进 packages 再删

验收：仓库里不存在语义重复且都可运行的两份实现；docs/design/*.md 顶部注明对应的 package 路径

[[2026-08-13]] Thu 16:22
Claimed by grok-dev-2. Worktree: ../kanban-md-task-34. packages/* is truth. Porting mjs-only remember/restore/getPending, then deleting event-bus/permission-gate .mjs.

[[2026-08-13]] Thu 16:24
Done by grok-dev-2. packages/event-bus + packages/permission are the only impl. Ported remember/restore/getPending + seq reject from mjs; deleted the four prototype files. pairing/push/bridge mjs left for #37. Merged task/34-single-source.
