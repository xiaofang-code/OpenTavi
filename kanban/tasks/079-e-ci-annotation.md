---
id: 79
title: 'E: CI 失败原文写进 annotation，摆脱日志权限依赖'
status: done
priority: critical
created: 2026-08-14T16:00:45.7848986+08:00
updated: 2026-08-14T16:18:24.3616965+08:00
started: 2026-08-14T16:00:46.4445857+08:00
completed: 2026-08-14T16:18:23.6011867+08:00
tags:
    - ci
    - workflow
class: standard
---

#78 把 verify 拆成独立 step 后，CI 已能指出**是 `npm run test` 挂**（其余全部 skipped）。但再往下就看不见了：

- Actions 日志端点对匿名请求一律 403（run logs、job logs 都试过）
- annotations 只有 `Process completed with exit code 1`
- 本机无 gh、无 token、WSL 无发行版

已排除的假设：
- **不是 Node 版本**：用 `npx node@22` 拉到 v22.23.2 在本机跑全套，204 tests / 203 pass / 0 fail
- **不是 git 身份**：`GIT_CONFIG_GLOBAL=/dev/null` 模拟 runner，全绿
- 测试里没有 `win32` / `.cmd` / chmod / 对真实仓库跑 git 之类的平台假设

所以是 Linux 特有差异，且看不见。

## 交付

`scripts/ci-run.mjs <stage>`：跑 `npm run <stage>`，透传输出；失败时把关键行以 `::error::` 前缀再打一遍。GitHub 会把 `::error::` 收集成 annotation，而 **annotations API 是公开可读的**。

ci.yml 各阶段改用它。#78 的漂移守卫要同步认这个形式。

这不是为本次排障搭的临时脚手架——CI 失败原因应当在无日志权限时也可见，这是长期能力。
