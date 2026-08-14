---
id: 72
title: E5 Electron 桌面客户端实现 apps/desktop
status: done
priority: high
created: 2026-08-14T10:28:53.0432254+08:00
updated: 2026-08-14T15:43:32.56859+08:00
started: 2026-08-14T11:03:31.6202216+08:00
completed: 2026-08-14T15:43:32.3656624+08:00
tags:
    - desktop
    - packaging
depends_on:
    - 70
    - 71
class: standard
---

按 E4 产出的 ADR-005 实现 Electron 桌面客户端。**ADR 没落地前不要开工**——范围、进程边界、签名、跨平台构建都在那份 ADR 里定。

## 骨架

新增 apps/desktop（ADR-002 的包表要同步登记，否则 docs:check 与 arch:check 会红）。

主进程：
- 启动 createWebHost（E3 的产物），拿到 127.0.0.1 的 url
- BrowserWindow 加载它
- 应用退出时优雅关闭 host 与在途 Pi 会话

渲染进程：
- 复用 apps/web 的前端，不要另写一份 UI
- contextIsolation=true、nodeIntegration=false，按 ADR-005 定的安全基线

## 必须守住的不变量

- 渲染进程**不得**直接摸 fs / Pi / MCP，只能走 host。这和 ADR-002「Pi / ACP Agent 不得 import UI」是同一条不变量的另一面
- 权限门仍是唯一横切：桌面端的批准按钮和远程 PWA 走同一个 PermissionGate.resolve，不另开一套
- arch:check 要把 apps/desktop 的允许边登记进 scripts/arch-model.mjs

## 桌面端才有的能力（本卡范围内先只做必要的）

- 原生菜单与快捷键
- 文件选择对话框（工作区 relink 现在只能填路径）
- 系统托盘 / 后台常驻（与 packages/daemon 的关系要理清，别做出两个常驻进程）

## 不做

- 自动更新（除非 ADR-005 明确列入第一期）
- 移动端（ADR-002 不做清单里的「完整移动 App」仍然有效）
- 把 Web 壳删掉（ADR-005 若定的是并存，Web 壳必须继续可用，它是 CI 里唯一能无头验证的形态）

## 参考

../opentavi-refs/Proma（AGPL-3.0，同协议可读源码，保留 attribution）：主进程服务拆分、窗口管理、打包配置。
注意它是 Bun + Electron 39 + React 18，我们是 npm + Vite + TS，不要为对齐它换包管理器。

## 验收

- 能打出一个可安装包，在一台干净机器上装上并启动
- 建会话、发消息、工具调用触发权限请求、批准后执行 —— 全流程在桌面端跑通
- npm run verify 仍全绿（含 E2 的启动冒烟、arch:check、docs:check）
- Web 壳未被破坏

[[2026-08-14]] Fri 11:03
Claimed by grok-dev-1. Worktree: ../.opentavi-wt/72-electron-desktop. #68/#69/#70 merged this window. Next: read ADR-005 then scaffold apps/desktop around createWebHost.

[[2026-08-14]] Fri 15:43
apps/desktop: Electron main spawns PATH node + opentavi host (port 0). Sandbox/contextIsolation, no preload IPC. File>Bind folder POSTs /api/workspaces/:id/relink. No tray. Pack uses #73 extraResources/host. Installer built locally (~92MB unsigned NSIS). See apps/desktop/README.md.
