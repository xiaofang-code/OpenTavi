---
id: 73
title: F1 Electron 打包：Pi native 模块 asarUnpack 与文件裁剪
status: done
priority: critical
created: 2026-08-14T11:49:35.6732132+08:00
updated: 2026-08-14T15:23:24.009313+08:00
started: 2026-08-14T15:19:08.7269811+08:00
completed: 2026-08-14T15:23:24.042271+08:00
tags:
    - desktop
    - packaging
    - pi
class: standard
---

**#72 正在实现中，这条坑直接影响它。**

Proma 的 electron-builder.yml 专门为 Pi 的 native addon 配了 asarUnpack，注释写着「将 Pi native addon 与其它 native binary 解压到 app.asar.unpacked/ 避免路径问题」：

```yaml
asar: true
asarUnpack:
  - node_modules/@earendil-works/pi-tui/native/**
  - node_modules/@napi-rs/**
  - node_modules/@silvia-odwyer/**
  - node_modules/sharp/**
```

我们同样依赖 @earendil-works/*，打包时同一个坑等着：native 模块塞进 asar 归档后路径解析会失败。

## 从 Proma 抄到的其它打包要点

1. **npmRebuild: false** —— 注释说 npm 不识别 workspace:* 协议。我们是 npm workspaces，同样要注意
2. **排除 workspace 包的 symlink**：`- !node_modules/@proma/**`（我们对应 `@opentavi/**`），因为代码已被打包进 dist
3. **排除构建期大包**：electron / electron-builder / esbuild / @esbuild 等
4. **排除 Pi 的 examples/docs/*.map** 减体积：
   `- !node_modules/@earendil-works/*/examples/**`
   `- !node_modules/@earendil-works/*/docs/**`
   `- !node_modules/@earendil-works/**/*.map`
5. **electronVersion 要显式指定** —— Proma 注释说 CI 环境 workspace 下无法自动检测

## 注意与 ADR-005 的一致性

ADR-005 §4 已经写明：「Pi 运行时在 host 子进程 的 node_modules 里，不要指望 asar 里跑 createAgentSession」。
所以我们的进程模型和 Proma 不同——Proma 是 Pi 跑在 Electron 主进程，我们是 spawn 独立 host 子进程。

**这意味着 asarUnpack 的具体清单要按我们自己的进程边界重新判断，不能照抄。** 但「native 模块不能进 asar」这条原理是通用的。

## 验收

打出的包在一台干净 Windows 机器上能启动，Pi 会话能真实跑起来（不是启动即报模块找不到）。
把踩到的坑记进 docs/notes/packaging.md。

参考：../opentavi-refs/Proma/apps/electron/electron-builder.yml（AGPL-3.0，保留 attribution）

[[2026-08-14]] Fri 15:23
Pi stays in extraResources/host (never asar). asarUnpack is a safety net. Generator + tests in scripts/desktop-packaging.mjs. Notes: docs/notes/packaging.md. Merged task/73-electron-asarunpack.
