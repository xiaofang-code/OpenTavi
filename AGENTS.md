# 项目强制规则（Claude Code / Codex / Grok 全部遵守）

## 启动协议（任何新窗口必须先执行）
1. 读取本文件和 CLAUDE.md
2. 运行命令：`kanban-md list --compact`
3. 只允许通过以下命令认领任务：
   `kanban-md pick --claim <你的agent-id> --move in-progress`
4. 认领后必须创建独立 git worktree，禁止直接在主目录修改代码
5. 严格只完成当前认领的任务，禁止扩展范围

## 核心原则
- Think Before Coding
- Simplicity First
- Surgical Changes
- Goal-Driven Execution

## Agent ID 命名规范
- PM 窗口：claude-pm / grok-pm
- 开发窗口：claude-dev-1、claude-dev-2、codex-dev-1、grok-dev-1 等
