---
id: 77
title: 'E: CI 首次执行即红：fixture 依赖开发机的 git 身份'
status: in-progress
priority: critical
created: 2026-08-14T15:24:57.4145939+08:00
updated: 2026-08-14T15:25:04.4694573+08:00
started: 2026-08-14T15:25:04.4943031+08:00
tags:
    - ci
    - gate
    - bug
claimed_by: claude-dev-1
claimed_at: 2026-08-14T15:25:04.4694573+08:00
class: standard
---

remote 接上后 CI 首次真正执行，**两次推送都红**（`865a621`、`077d4b2`）。注意 `865a621` 已经包含 #67 的 fetch-depth 修复，所以红的是另一回事。

## 复现

用 `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null` 屏蔽全局配置，精确模拟 runner 状态（GitHub runner 上没有 git 身份，actions/checkout 只配 token 不配 user）：

```
✖ a branch whose verify fails is aborted and main is left untouched
✖ merge-verified proceeds when only kanban/ is dirty
fatal: Committer identity unknown / *** Please tell me who you are.
```

完整 verify 在该条件下 181 tests / 178 pass / **2 fail**，其余（typecheck / lint / arch:check / docs:check / smoke:web）全过。所以 CI 红只有这一个根因。

## 根因

fixture 用 `git -c user.email=... -c user.name=...` 只给**自己**的调用带了身份，但 `merge-verified.mjs` 是被 spawn 出去的独立进程，它自己的 `git merge` / `git commit` 没有身份，只能靠开发机的全局配置。本地绿是因为开发机配了 `xiaofangcode@163.com`。

## 顺带的真实 bug（不只是测试问题）

`merge-verified.mjs` 在 `git commit` 失败时直接 `fail()`，**没有 abort merge**。于是共享的 board home 里会留下一个已暂存的 merge——这正是 #62 记在 STATUS「已知结构性风险」里、当时咬过我一次的那个场景（被另一个 agent 的 chore(board) 提交卷走、绕过 verify 关卡）。当时不知道触发条件，现在知道了：commit 阶段任何失败都会留下它。

## 交付

- fixture 把身份写进仓库自己的 config，使 spawn 出去的进程也继承
- `merge-verified` 在 commit 失败时 abort merge，不留暂存状态
- 覆盖这两点的测试，且测试要在无全局身份的条件下也能过
