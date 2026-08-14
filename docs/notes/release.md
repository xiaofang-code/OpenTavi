# 桌面发布（F3 / F4）

流水线：`.github/workflows/release.yml`（**tag `v*`**，与 `ci.yml` 的 push/PR verify 分开）。  
对标 Proma 三 job：`macos-latest` arm64、`macos-15-intel` x64、`windows-latest` x64。每个 runner 只打宿主架构。mac 走 `scripts/release-mac.sh`。

分发：GitHub Releases，`publish.provider: github` / `xiaofang-code/OpenTavi`。`GITHUB_TOKEN` 即可；Windows **不签名**。

mac：secrets **空**时打未签名包（`--config.mac.identity=null`）。五个 Apple secret 填进 repo 后，同一条流水线签名 + 公证，不用改 workflow。

`electronVersion` 写在 `apps/desktop/electron-builder.yml`（CI workspace 测不到版本）。

## 怎么发

1. `apps/desktop` 主进程与 `package.json` 已在 main（#72）
2. `git tag v0.x.y && git push origin v0.x.y`（agent 不擅自 push）
3. Actions → Release：三 job 绿
4. Releases 页应有 nsis + 两个 mac zip/dmg
5. 干净 Windows：SmartScreen →「更多信息」→「仍要运行」是预期（ADR-005）
6. 干净 Mac（公证后）：`spctl -a -vvv` 通过，双击不报「已损坏」

浅克隆：本流水线 `fetch-depth: 0`，避免 #67 的 docs:check 坑。release job 目前跑 `npm run build` 不跑完整 verify（verify 已在 ci.yml）。

## F4：五个 GitHub repo secret

| secret | 用途 |
|---|---|
| `MAC_CERTS` | Developer ID Application 证书 `.p12` 的 base64 |
| `MAC_CERTS_PASSWORD` | 该 p12 的密码 |
| `APPLE_ID` | Apple ID（公证） |
| `APPLE_APP_SPECIFIC_PASSWORD` | 去 [appleid.apple.com](https://appleid.apple.com) 单独生成，**不是**主密码 |
| `APPLE_TEAM_ID` | Apple Developer Team ID |

账号没下来之前不要填假值。entitlements 在 `apps/desktop/resources/entitlements.mac.plist`：只有 Electron JIT / 本机 host / 用户选中的工作区。**没有**麦克风、日历、提醒事项（Proma 有，我们没有这些功能）。

`binaries:` 由 `scripts/desktop-packaging.mjs` 的 `macSignBinaries()` 从 F1 `asarUnpack` 前缀生成，覆盖 `extraResources/host` 里的 Pi native。
