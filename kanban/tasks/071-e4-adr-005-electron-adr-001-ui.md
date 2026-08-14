---
id: 71
title: E4 ADR-005 桌面客户端决策：Electron 推翻 ADR-001 UI 条款
status: done
priority: critical
created: 2026-08-14T10:28:31.3402005+08:00
updated: 2026-08-14T10:36:41.8544488+08:00
started: 2026-08-14T10:32:33.3133637+08:00
completed: 2026-08-14T10:36:41.8855213+08:00
tags:
    - decision
    - adr
    - desktop
class: standard
---

用户已明确要求做 Electron 桌面客户端，对标 Proma。本卡先出 ADR，因为这**推翻 ADR-001 的 UI 条款**。

## 为什么需要 ADR

ADR-001 原文：「工作台 | 自研：对话、工作区、文件、设置、本机权限 UI。**第一期 Web 壳即可，不绑死 Electron**。」

改这条要走和 ADR-004 补 Memory 一样的路径，不能私自扩范围。用户的决定是输入，ADR 的作用是把代价写清楚、把边界定死，不是拦着不让做。

## ADR 必须回答

1. **范围**：Electron 是替代 Web 壳，还是并存（同一份前端两种壳）？建议并存——Web 壳是远程/调试入口，也是 CI 里唯一能无头验证的形态
2. **进程边界**：host.ts 挪进主进程，还是主进程 spawn 一个 Node 子进程跑 host？前者省一个进程，后者崩了不会带走整个 app。ADR-002 的依赖方向不能因此被破坏
3. **安全**：contextIsolation=true、nodeIntegration=false、sandbox、CSP。渲染进程不得直接摸 fs/Pi，只能走 host 的 HTTP 或 IPC —— 这条和 ADR-002「Pi/ACP 不得 import UI」是同一条不变量
4. **打包**：electron-builder 还是 forge
5. **签名与公证**：Windows 需要证书，macOS 需要 Apple Developer 账号 + notarization。**这两样都要花钱和等待，必须现在就确认用户愿不愿意付**，否则做出来的包用户装不了
6. **自动更新**：electron-updater 需要一个分发服务器。做不做，第一期
7. **跨平台构建**：**这条是硬阻塞**。STATUS.md 已把「无 git remote」列为红——没有 remote 就没有 CI，没有 CI 就没法做 macOS 构建与签名（Windows 机器构建不了签名的 mac 包）。ADR 必须写明：要么先建 remote，要么第一期只出 Windows
8. **体积**：Electron 包约 150MB 起，用户是否接受
9. **推翻条件**：什么情况下退回纯 Web 壳

## 参考

Proma 同为 AGPL-3.0，可自由读它的 Electron 打包配置（保留 attribution）。已 clone 在 ../opentavi-refs/Proma。
它的栈是 Bun + Electron 39 + React 18。注意我们的栈是 npm + Vite + TS，不要为了对齐 Proma 去换包管理器。

## 交付

docs/adr/005-desktop-client.md，格式对齐 ADR-001/002/004（决定 / 选项与放弃理由 / 第一期范围 / 推翻条件）。
同步修订 ADR-001 的 UI 条款，标注被本 ADR 取代，并更新 docs/architecture.md 的前置声明。

## 注意

第 5 条和第 7 条需要用户决策（花钱、建 remote），遇到就停下来问，不要替用户决定。

[[2026-08-14]] Fri 10:36
ADR-005: Web+Electron coexist. Host stays a Node child. First period: unsigned Windows only, no updater, no mac until remote. Signing/remote left for the user. Merged task/71-adr-005-desktop.
