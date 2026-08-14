---
id: 80
title: 'E: hostNodePath 用宿主平台分隔符，Linux 上必挂（CI 红的根因）'
status: done
priority: critical
created: 2026-08-14T16:10:08.5723053+08:00
updated: 2026-08-14T16:18:25.2192641+08:00
started: 2026-08-14T16:10:09.2360384+08:00
completed: 2026-08-14T16:18:24.6123036+08:00
tags:
    - bug
    - desktop
    - ci
class: standard
---

CI 从接上 remote 起就一直红。#78 拆阶段定位到 `npm run test`，#79 把失败原文写进 annotation，终于看到：

```
not ok 4 - inside Electron we spawn PATH node, not electron.exe
name: 'AssertionError'
```

`apps/desktop/src/host-spawn.test.ts`（#72）。

## 根因

`hostNodePath(execPath, pathEnv, platform, exists)` **显式接收 `platform` 参数**，却用 `node:path` 的 `delimiter` 与 `join`——那是**宿主平台**的，不是参数指定的平台。

- Windows 宿主：`delimiter=";"`，`"C:\nodejs"` 整体保留 → 命中 `C:\nodejs\node.exe`
- Linux 宿主：`delimiter=":"`，被切成 `["C", "\nodejs"]` → 全部落空 → 返回 `null` → 断言失败

所以 `platform` 参数形同虚设：函数行为取决于跑它的机器，而不是它被告知的平台。这不是测试写错，是实现 bug——只是恰好只在 Linux 上暴露。

## 交付

`hostNodePath` 按 `platform` 参数选择分隔符与 path 语义（`;`/`path.win32` vs `:`/`path.posix`），使其在任何宿主上行为一致。补跨平台测试：同一组输入在两种 platform 下各自正确。

`resolveHostLayout` 不改——它没有 platform 参数，处理的是真实运行时路径，用宿主 `join` 是对的。

[[2026-08-14]] Fri 16:18
完成，合流 1f5f4c2。**CI 首次全绿**：六个阶段（typecheck/test/lint/arch:check/docs:check/smoke:web）全部通过。从接上 remote 到绿，一共三层原因：#77 fixture 依赖开发机 git 身份、#78 看不见哪段失败、#79 看不见失败原文、#80 hostNodePath 用宿主平台分隔符。
