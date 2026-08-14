---
id: 75
title: F3 release CI：对标 Proma 三 job 矩阵发 GitHub Releases
status: done
priority: high
created: 2026-08-14T11:50:25.8106043+08:00
updated: 2026-08-14T15:40:32.8246414+08:00
started: 2026-08-14T15:23:43.1860699+08:00
completed: 2026-08-14T15:40:32.8572911+08:00
tags:
    - ci
    - desktop
    - packaging
depends_on:
    - 74
class: standard
---

对标 Proma 的 .github/workflows/release.yml 建发布流水线。依赖 F2 先把 ADR-005 §7 修订到位。

## Proma 的三 job 矩阵（实测读出来的）

| job | runs-on | 命令 |
|---|---|---|
| mac arm64 | `macos-latest` | `npx electron-builder --mac --arm64 --publish always` |
| mac x64 | `macos-15-intel` | `npx electron-builder --mac --x64 --publish always` |
| win x64 | `windows-latest` | `npx electron-builder --win --x64 --publish always` |

**每个 runner 只构建自己宿主架构的产物**，不做交叉编译。

## 分发：GitHub Releases，免费

```yaml
publish:
  provider: github
  owner: xiaofang-code
  repo: OpenTavi
```

配 `--publish always`，electron-builder 自动创建/复用 Release，并在多架构并行上传时**自动合并 latest-mac.yml**。不需要自建分发服务器。

## 第一期范围

- **Windows x64**：不签名，只需 GH_TOKEN（对标 Proma，见 F2 的依据）
- **macOS arm64 + x64**：先出**未签名**产物验证流水线通，签名与公证等 Apple 账号下来后由 F4 接上

这样 CI 骨架先立住，账号到了只是往 secrets 里填值，不用重做流水线。

## 注意

- 现有 `.github/workflows/ci.yml` 是 verify 流水线（push/PR 触发），本卡是 **release 流水线**（tag 触发），两者分开，不要合并
- ci.yml 在 #67 修过浅克隆陷阱，release 流水线别再踩一遍
- 与 F1 的 electron-builder 配置对齐，`electronVersion` 要显式指定（Proma 注释说 CI 的 workspace 环境下无法自动检测）

## 验收

打一个 tag，三个 job 全绿，GitHub Releases 上出现三个产物。
Windows 包在干净机器上能装能启动（SmartScreen 警告是预期的）。

[[2026-08-14]] Fri 15:24
Claimed by grok-dev-2. Worktree: ../kanban-md-task-75. Adding tag-triggered 3-job release.yml (npm, fetch-depth 0). Mac unsigned until F4.

[[2026-08-14]] Fri 15:28
Generator now emits mac+publish; release.yml + docs/notes/release.md indexed. Next: verify then merge. Tag/3-job green still needs #72 + user push v*.

[[2026-08-14]] Fri 15:40
Merged to main as 5b3113a (ci: tag-triggered 3-job GitHub Release pipeline). Landed: .github/workflows/release.yml (v* tag, macos-latest arm64 / macos-15-intel x64 / windows-latest x64, fetch-depth 0, CSC_IDENTITY_AUTO_DISCOVERY=false), electron-builder publish+mac identity null, docs/notes/release.md. verify green. Cannot fire a real Release from here: needs #72 apps/desktop package.json+main on main, then user git push origin v*. Windows SmartScreen is expected. F4 still owns Apple signing.
