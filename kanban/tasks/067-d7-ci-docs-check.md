---
id: 67
title: D7 CI 就绪：浅克隆会让 docs:check 必然红
status: done
priority: medium
created: 2026-08-14T09:44:38.8826268+08:00
updated: 2026-08-14T09:50:12.3368763+08:00
started: 2026-08-14T09:44:39.3703845+08:00
completed: 2026-08-14T09:50:12.1418848+08:00
tags:
    - ci
    - workflow
class: standard
---

`.github/workflows/ci.yml` 跑的命令是对的（`npm run verify`，现已含 arch:check 与 docs:check），但 `actions/checkout@v4` **默认浅克隆**（fetch-depth 1）。

`docs:check` 会用 `git cat-file -e <sha>^{commit}` 验证 `docs/STATUS.md` 里「实测于 \`xxx\`」引用的 commit 真实存在。浅克隆下只有 tip commit，历史里的 sha 一律查不到——**CI 一接上 remote 就必然红**，而且红的原因跟代码无关，极难排查。

至今没暴露是因为这个 workflow 从未在托管端执行过一次（0 个 remote）。

## 交付

- ci.yml 的 checkout 加 `fetch-depth: 0` 并注明原因
- 清理已合流的遗留分支 `task/50-real-pi-default`

## 待用户决定（不在本卡范围）

建 git remote 属于对外动作，需要用户指定去处（GitHub / 自建 / 私有），本卡不擅自推送。remote 一旦接上：
- CI 才会真正跑起来，健康度不再只压在一台机器的本地 hook 上
- 才能有 review 环节——关卡只判「绿」不判「对」，#41 的教训是绿≠对
- 才有备份
