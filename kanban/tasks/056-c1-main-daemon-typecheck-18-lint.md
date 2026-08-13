---
id: 56
title: C1 修复 main：daemon typecheck 错与 18 个 lint
status: done
priority: critical
created: 2026-08-13T17:52:48.6336514+08:00
updated: 2026-08-13T18:01:35.3140941+08:00
started: 2026-08-13T17:56:03.7650234+08:00
completed: 2026-08-13T18:01:35.3311051+08:00
tags:
    - fix
    - ci
    - blocker
class: standard
---

main 又红了。

## typecheck（退出码 2）

packages/daemon/src/index.ts(124,40): error TS2554: Expected 0 arguments, but got 1.

第 124 行是 GET /key 分支里的：
  key: sessionKey.key.toString(...base64url...)

根因：sessionKey.key 的类型不是 Buffer。Uint8Array.prototype.toString() 不接受参数，只有 Buffer 的 toString 接受编码参数。

修法二选一，别用 as any 糊过去：
- 用 Buffer.from(sessionKey.key) 再 toString 编码
- 或把 sessionKey.key 的声明改成 Buffer

注意这是 tsc 项目引用链（build 模式），daemon 断了下游全部不产出 dist。

## lint（退出码 1）

Found 18 errors，checked 51 files。#46 清过一轮从 22 降到 18，说明新合入的代码又带进来一批。先跑 biome 的自动修复，再看剩下的。

## 验收

npm run verify 退出码 0（typecheck + test + lint 三条全绿）。
测试当前 77 个、76 通过、0 失败、1 跳过，不要弄坏。

本卡只修红，不要顺手重构。合流关卡为什么没挡住是 C2 的事。

[[2026-08-13]] Thu 18:01
Buffer.from(sessionKey.key).toString(base64url). biome --write on pwa main + host.test. npm run verify green: typecheck + 76 pass / 1 skip + lint 0. Merged task/56-fix-main-verify.
