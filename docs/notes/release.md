# 桌面发布（F3）

流水线：`.github/workflows/release.yml`（**tag `v*`**，与 `ci.yml` 的 push/PR verify 分开）。  
对标 Proma 三 job：`macos-latest` arm64、`macos-15-intel` x64、`windows-latest` x64。每个 runner 只打宿主架构。

分发：GitHub Releases，`publish.provider: github` / `xiaofang-code/OpenTavi`。`GITHUB_TOKEN` 即可；Windows **不签名**。mac 先未签名（`identity: null`、`CSC_IDENTITY_AUTO_DISCOVERY=false`），F4 再填 Apple secrets。

`electronVersion` 写在 `apps/desktop/electron-builder.yml`（CI workspace 测不到版本）。

## 怎么发

1. `#72` 的 `apps/desktop` 主进程与 `package.json` 已在 main
2. `git tag v0.x.y && git push origin v0.x.y`（agent 不擅自 push）
3. Actions → Release：三 job 绿
4. Releases 页应有 nsis + 两个 mac zip/dmg
5. 干净 Windows：SmartScreen →「更多信息」→「仍要运行」是预期（ADR-005）

浅克隆：本流水线 `fetch-depth: 0`，避免 #67 的 docs:check 坑。release job 目前跑 `npm run build` 不跑完整 verify（verify 已在 ci.yml）。
