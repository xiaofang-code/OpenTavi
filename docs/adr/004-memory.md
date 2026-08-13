# ADR-004 Memory 模块（补 ADR-002 遗漏）

- 状态：**已采纳**
- 日期：2026-08-13
- 前置：ADR-002（10+Chat 模块）、#57 `docs/notes/reference-harvest.md`、Proma `~/.proma` / `.memory/`
- 修订：ADR-002 未列 Memory。建设手册 §0 把它当 P0。本 ADR 补第 12 个模块，不改那 8 条不做清单

## 决定

Memory 是 **按工作区落盘的事实文件**，不是新 Agent 循环，不是 Proma Island。

| | AGENTS.md | Memory |
|---|---|---|
| 是什么 | 项目怎么干活（指令） | 跨会话仍成立的事实 |
| 谁写 | 人 | 人，或 Agent 经权限门 `append` |
| 怎么进模型 | 工作区根上的约定文件 | `memory/` 当成一条 Skill，Pi `read` `MEMORY.md` |

粒度：只按 **工作区**。不按会话、不做跨工作区全局脑。会话历史仍是 JSONL。

注入：不塞进 system prompt 全文。`ensure` 后把 `memory/` 目录交给 `additionalSkillPaths`，加载语义仍是 Pi ResourceLoader。

依赖：Workspace（目录）→ Memory → RuntimeAdapter。禁止 import UI。BusEvent 照旧禁止明文密钥；`append` 会打码 `api_key` / `token` / `password` / `secret` 赋值。

## 第一期接口

```ts
interface MemoryService {
  skillPath(workspaceId: string): Promise<string>;
  read(workspaceId: string): Promise<string>;
  append(workspaceId: string, note: string): Promise<void>;
}
```

落盘：`~/.opentavi/workspaces/<slug>/memory/{SKILL.md,MEMORY.md}`。  
不做：日更 cron、向量检索、跨工作区同步、自研摘要循环。

## 推翻

- dogfood 证明「只靠 Skill 文件」模型读不到记忆，再考虑塞 system prompt。
- 需要跨工作区人格档案时另开 ADR，不要把 MEMORY.md 提成全局。
