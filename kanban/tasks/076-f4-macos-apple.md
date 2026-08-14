---
id: 76
title: F4 macOS 签名与公证：等 Apple 开发者账号
status: backlog
priority: high
created: 2026-08-14T11:50:49.084942+08:00
updated: 2026-08-14T11:50:49.415648+08:00
tags:
    - desktop
    - packaging
    - signing
depends_on:
    - 75
class: standard
---

Apple 开发者账号用户正在申请中。**账号下来之前不要开工**，但配置可以先按 Proma 的形状准备好。

## Proma 用的五个 secret（实测读出来的）

```yaml
# 构建期签名
MAC_CERTS:                    ${{ secrets.MAC_CERTS }}
MAC_CERTS_PASSWORD:           ${{ secrets.MAC_CERTS_PASSWORD }}
# 公证
APPLE_ID:                     ${{ secrets.APPLE_ID }}
APPLE_APP_SPECIFIC_PASSWORD:  ${{ secrets.APPLE_APP_SPECIFIC_PASSWORD }}
APPLE_TEAM_ID:                ${{ secrets.APPLE_TEAM_ID }}
```

注意 `APPLE_APP_SPECIFIC_PASSWORD` 是 App-Specific 密码，不是 Apple ID 主密码——要去 appleid.apple.com 单独生成。

## electron-builder 的 mac 段（Proma 的形状）

```yaml
mac:
  category: public.app-category.developer-tools
  icon: resources/icon.icns
  hardenedRuntime: true          # 公证的前置条件
  gatekeeperAssess: false
  entitlements: resources/entitlements.mac.plist
  entitlementsInherit: resources/entitlements.mac.plist
  binaries:                       # 额外 native 二进制必须显式列出才会被签
    - ...
  target: [dmg, zip]
```

**`binaries:` 那条是坑**——Proma 的注释写着「须显式标记为需签名的额外二进制」。任何不在 app bundle 主体里的 native 文件（我们的情况是 Pi 的 native addon，见 F1）如果漏签，公证会失败。

## 要做的

1. 账号下来后生成证书与 App-Specific 密码，填进 GitHub repo secrets
2. 写 entitlements.mac.plist —— **按我们真实需要的权限写，不要照抄 Proma**。Proma 申请了麦克风、日历、提醒事项（它有语音和日程功能），我们没有这些功能就不要申请，多余的权限会让公证审查变复杂
3. 打开 hardenedRuntime + 公证，接到 F3 的 mac 两个 job 上
4. 核对 `binaries:` 清单覆盖 F1 里 asarUnpack 出来的所有 native 文件
5. 在一台**没有开发者证书的干净 Mac** 上验证：下载 dmg → 双击 → 能正常打开，不报「已损坏」

## 验收

macOS arm64 与 x64 两个包都通过公证（`spctl -a -vvv` 检查通过），在干净 Mac 上双击即开。

## 不做

Windows 代码签名。见 F2 的依据：Proma 的 Windows 包完全不签名，SmartScreen 警告可绕过，EV 证书年费不值得为省两次点击而付。用户未来若有真实用户抱怨再开卡。
