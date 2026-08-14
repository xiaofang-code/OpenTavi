---
id: 64
title: D4 docs:check 把文档一致性变成机器判定
status: done
priority: high
created: 2026-08-14T08:47:38.243714+08:00
updated: 2026-08-14T08:57:28.7731815+08:00
started: 2026-08-14T08:47:42.4721756+08:00
completed: 2026-08-14T08:57:28.5760592+08:00
tags:
    - docs
    - workflow
    - lint
class: standard
---

#62 建好了知识库结构与规则，但规则全是「应该」，唯一的自动检查只覆盖「改了代码没改 docs」。结果知识库在几小时内就失真了。

## 已实测的腐烂（2026-08-13 当天）

1. `docs/README.md` 索引漏了 `docs/adr/004-memory.md`（一整份新 ADR）与 `docs/extension-guide.md`
2. ADR-002 被声明为模块契约唯一真相源，却 0 处提到 Memory、0 处指向 ADR-004；ADR-004 单向引用了 002，反向链没建
3. `docs/architecture.md` 0 处提到 memory
4. 根 README 包表列 9 个包，实际 13 个（缺 bridge / pairing / push / memory）
5. 根 README 第 42 行「阶段 3（daemon / pairing / bridge / PWA）未建包」是错的，四个全建了

结论：文档缺 lint，跟代码一样。

## 交付

- `scripts/docs-check.mjs` + 测试，`npm run docs:check`，接进 `npm run verify`
- 检查项（全部机器可判）：
  1. 索引完整：`docs/**/*.md` 每份都在 `docs/README.md` 出现（README/STATUS 自身除外）
  2. 包表完整：`packages/*` 与 `apps/*` 每个都在根 README 的表里
  3. ADR 反向链：ADR 正文声明「修订：ADR-00X」时，X 那份必须回指
  4. 相对链接不断
  5. STATUS 结构与所引 sha 有效
- 顺带修掉上面五处腐烂，否则新检查一上来就把所有人挡红

## 不做

时间衰减类硬判定（「STATUS 超过 N 天没更新就红」）不做成 fail。那会让仓库在没人改动的情况下某天自己变红，属于合流关卡里的定时炸弹——与 #62 记下的「别把易挂的东西放进合流关卡」同类。做成 warning，`--strict` 才升级为红。

[[2026-08-14]] Fri 08:57
完成。合流 `d1248c1`。verify: 125 tests / 124 pass / 0 fail，lint 干净，docs:check ok。

`scripts/docs-check.mjs` 五项检查已并入 `npm run verify`，判定逻辑纯函数化，21 个单测全部亚毫秒。

**证据**：对修复前的树跑，抓到 8 处不一致——手工审计找到的 5 处，外加 `apps/pwa` 也不在 README 表里（手工漏了）。三个负向场景实测会红：新增未登记文档、表里列不存在的包、文档断链。

**已修**：docs/README.md 补登 ADR-004 与 extension-guide.md；ADR-002 加「被修订」回指 ADR-004；architecture.md 补 Memory 进编排层与前置；根 README 包表 9 → 15 行（含 apps/pwa 与 bridge/pairing/push/memory），删掉「阶段 3 未建包」这句错话。

**刻意不做**：STATUS 过期不做成 fail，只 warn，`--strict` 才升级；且过期天数比的是**最后一次提交日期**而非墙上时钟。按日期判红会让仓库在无人改动时某天自己变红，与 #62 记下的「别把易挂的东西放进合流关卡」同类。

交付：`scripts/docs-check.mjs`、`scripts/docs-check.test.mjs`、AGENTS.md「哪些是机器守着的」表、docs/README.md、docs/adr/002-modules.md、docs/architecture.md、README.md、package.json。
