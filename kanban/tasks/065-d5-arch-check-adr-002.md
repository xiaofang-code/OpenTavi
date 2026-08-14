---
id: 65
title: D5 arch:check 把 ADR-002 的依赖方向变成机器判定
status: done
priority: critical
created: 2026-08-14T09:23:55.5233323+08:00
updated: 2026-08-14T09:50:13.0132687+08:00
started: 2026-08-14T09:24:00.7247862+08:00
completed: 2026-08-14T09:50:12.8005047+08:00
tags:
    - arch
    - workflow
    - lint
class: standard
---

ADR-002 的「禁止反向」与 architecture.md 的「四条不变量（违反即架构失效）」目前**零机器约束**。

## 实证

写一个探针让内核 `event-bus` 反向 import 控制面 `daemon`：typecheck 通过，lint「Checked 57 files. No fixes applied.」，**全绿放行**。

根因：npm workspaces 把所有包提升进根 `node_modules`，`import "@opentavi/x"` 从任何位置都能解析，package.json 声明与否都一样。tsc project references 也拦不住。

这是 #62/#64 在文档上刚犯过的同一个错的代码版。区别在于：文档腐烂几小时可见，**架构腐烂几个月后才显形且不可逆**——等 UI 和内核缠在一起，「换 Runtime 不动 UI、加远程不动 Runtime」这条立身之本就没了。

## 现状盘点（实际 import 图 vs ADR-002 声明）

好消息：当前实现基本干净，没有真正的层级倒挂。两处与 ADR 声明不符，都不是 bug：

1. `runtime → session` 是 `import type { SessionRecord }`，**类型层反向边**。ADR-002 声明的方向是 session → RuntimeAdapter。类型-only 耦合弱，但会长大。
2. `apps/web` import 了 8 个包，ADR-002 说 UI「只调 Session/Workspace/EventBus/PermissionGate」。实际是 `host.ts` 这个**组装根**在 import 全部，而真正的 UI（`index.ts` `main.ts`）**一个包都不 import**——比 ADR 更严。ADR-002 描述的是 UI 模块，没区分组装根。

## 交付

- `scripts/arch-check.mjs` + 测试，`npm run arch:check`，接进 `verify`
- 规则源自 ADR-002 各模块的「依赖：」行 + ADR-004，不是发明的
- 四条硬不变量：event-bus 不 import 任何东西；packages 不得 import apps；非控制面不得 import 控制面；workspace 不 import 任何东西
- 区分 `import type` 与值 import：反向边只允许类型-only，且必须显式登记
- 组装根（`host.ts`）显式豁免，豁免范围写死不可扩散

## 需要 ADR 跟进（本卡不擅自改契约）

上面两处不符要么改代码要么改 ADR-002。本卡先把检查立起来并把现状显式登记为「已知例外」，ADR 的修订另开卡走流程。

[[2026-08-14]] Fri 09:50
完成，合流 f36b566。三个探针实测拦下：内核→控制面、类型-only 例外升级成值 import、packages→apps。22 单测全部亚毫秒。现有实现零违规通过。两处与 ADR-002 措辞不符已显式登记（runtime→session 是 import type；apps/web 的 import 属于组装根 host.ts，真 UI 一个包都不 import），ADR 修订另开卡。
