---
id: 74
title: F2 修订 ADR-005：remote 已建 mac 账号申请中 Windows 不签名有实证
status: done
priority: critical
created: 2026-08-14T11:50:25.6163883+08:00
updated: 2026-08-14T15:23:39.8978212+08:00
started: 2026-08-14T15:19:19.2643526+08:00
completed: 2026-08-14T15:23:39.9327648+08:00
tags:
    - decision
    - adr
    - desktop
class: standard
---

ADR-005 写于 remote 建立之前，结尾「等用户拍板」的两个问题**用户都已经回答了**，§5/§6/§7 的前提随之过期。

## 已过期的三处

**§6 自动更新**：「仓库 **无 git remote**（docs/STATUS.md 红项），没有发布面。第一期手动换包。」
→ remote 已建：https://github.com/xiaofang-code/OpenTavi ，173 提交已推。GitHub Releases 就是现成发布面。

**§7 跨平台构建**：「没有 remote 就没有 GitHub Actions 的 macOS runner，也就没有可公证的 mac 包。第一期只承诺 Windows x64 本地构建。」以及「建 remote 等用户指定去处，本 ADR 不发明一个 GitHub org」。
→ 用户已指定并建好。macOS runner 现在可用。用户另有一台 Mac 机器。

**§5 签名与公证**：「未确认用户愿付……第一期只出本机可跑的未签名 Windows 包」
→ 用户已答：**Apple 开发者账号申请中**。Windows 签名用户未要求。

## 更重要的是方向要反过来

ADR-005 把「Windows 不签名」当成缺钱的将就。**Proma 的实证说明这是理性取舍，不是妥协。**

对照 ../opentavi-refs/Proma：

| | macOS | Windows |
|---|---|---|
| electron-builder.yml | hardenedRuntime / entitlements / binaries 显式签名清单 | **6 行，零签名字段** |
| CI secrets | MAC_CERTS · MAC_CERTS_PASSWORD · APPLE_ID · APPLE_APP_SPECIFIC_PASSWORD · APPLE_TEAM_ID | **只有 GH_TOKEN（仅用于传 Release）** |

原因是两个平台对未签名包的态度根本不同：
- **Windows 未签名**：SmartScreen 警告 →「更多信息」→「仍要运行」。**能装，多两次点击**
- **macOS 未签名**：直接「已损坏，无法打开」。**普通用户绕不过去**

所以正确的第一期策略不是「只出 Windows」，而是：**Windows 不签名直接发（对标 Proma），macOS 等账号下来后签名+公证再发**。

## 要做的

修订 ADR-005：
1. §5 改写：Windows 第一期不签名是**采纳 Proma 的做法**，附上述对照表作为依据；写明 SmartScreen 行为要进 README。Windows 代码签名证书列为「未来可选」，不是「缺钱待定」
2. §6 自动更新：重新评估。发布面已有（GitHub Releases），electron-updater 是否进第一期由本次修订决定
3. §7 跨平台构建：删掉「无 remote」前提。改为 Windows x64 + macOS arm64/x64 三产物，走 CI 矩阵（实现见 F3 卡）
4. §110「等用户拍板」两条都标记为已解决，记录答案
5. 同步更新 docs/STATUS.md 健康度表里「无 git remote」那条红项

## 不要做

不要顺手扩大范围。ADR-005 §9 的桌面专项不做清单（渲染进程直连 fs/Pi、为桌面重写 IPC、换 Bun）继续有效。

[[2026-08-14]] Fri 15:19
Claimed by grok-dev-2. Worktree: ../kanban-md-task-74. Revising ADR-005: remote exists, Windows unsigned like Proma, mac wait for Apple account.

[[2026-08-14]] Fri 15:23
Done by grok-dev-2. ADR-005: Win unsigned = Proma; mac notarize after Apple account; no electron-updater first period; CI three artifacts (F3). STATUS remote line + leftover 无 remote wording updated. Merged task/74-adr-005-revise.
